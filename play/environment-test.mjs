// No network or external accounts. The CLI exercises an isolated HTTP listener
// with an ephemeral credential. Pass --live for a read-only NWS smoke check.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {environmentView,environmentSignal,refreshWeather,readSFWeather} from './environment.js'
const token=randomBytes(32).toString('hex')
const path='/api/rooms/atelier/environment'
const min=60000
const minuteStart=Math.floor(Date.now()/min)*min
const makeRoom=()=>{
 const room={
  data:{profiles:[{id:'p',place:'press'},{id:'q',place:'tea'},{id:'r',place:'press',trip:{end:Infinity}}]},
  writes:0,env:{ATELIER_BRIDGE_TOKEN:token},jobs:[],
  ctx:{waitUntil(task){room.jobs.push(task)}},
  read(){return structuredClone(this.data)},
  save(s){this.writes++;this.data=structuredClone(s)}
 }
 return room
}
const req=(origin,key)=>new Request(origin+path,{method:'POST',headers:key?{Authorization:'Bearer '+key}:{}})
async function post(room,body,status=200,key=token){
 const result=await environmentSignal(room,req('http://127.0.0.1',key),body)
 assert.equal(result.status,status)
 assert.equal(result.headers.get('cache-control'),'no-store')
 const data=await result.json()
 assert.ok(!JSON.stringify(data).includes(token))
 return data
}
const oldNow=Date.now
let now=minuteStart
const view=(room,i)=>environmentView(room.data,now,i===undefined?undefined:room.data.profiles[i])
const sky=(description,probability=0)=>({periods:[{
 startTime:new Date(minuteStart).toISOString(),endTime:new Date(minuteStart+60*min).toISOString(),
 shortForecast:description,temperature:12,temperatureUnit:'C',probabilityOfPrecipitation:{value:probability}
}]})
const observation={timestamp:new Date(minuteStart-10*min).toISOString(),temperature:{unitCode:'wmoUnit:degC',value:10.12}}
const forecast=(text,prob=0,reading=observation)=>async url=>{
 const properties=url.includes('stations/')?reading:sky(text,prob)
 return Response.json({properties})
}
try{
 Date.now=()=>now
 const room=makeRoom()
 assert.equal(view(room).weather.kind,'unknown')
 assert.equal(view(room).lights.on,null)
 assert.equal(view(room).printer.status,'unknown')
 const off={kind:'lights',at:now,on:false,ttl:5}
 for(const key of ['',randomBytes(32).toString('hex'),'tao_'+randomBytes(32).toString('hex')])await post(room,off,401,key)
 const disabled=makeRoom()
 delete disabled.env.ATELIER_BRIDGE_TOKEN
 await post(disabled,off,503)
 for(const bad of [null,{},[],{kind:'__proto__',at:now},{...off,on:0},{...off,ttl:1},{...off,ttl:3601},
  {...off,at:now-5000},{...off,at:now-121000,ttl:3600},{...off,at:now+11000},{...off,at:'0'},
  {...off,url:'https://invalid.example'},{kind:'printer',at:now,status:'printing',progress:101},
  {kind:'printer',at:now,status:'complete',progress:0},{kind:'printer',at:now,status:'printing',job:'private'},
  {kind:'weather',at:now,weather:'unknown'},{kind:'weather',at:now,weather:'rain',temperatureC:'10'}])await post(room,bad,400)
 assert.equal(room.writes,0)
 room.data.profiles[1].doing={id:'meditate'}
 await post(room,off)
 assert.equal(view(room,0).lights.on,false)
 assert.deepEqual(view(room,1).events,[])
 delete room.data.profiles[1].doing
 assert.deepEqual(view(room,1).events,[],'Meditation must not queue old interruptions')
 assert.equal((await post(room,off)).duplicate,true)
 assert.equal(room.writes,1)
 await post(room,{...off,on:true},409)
 await post(room,{...off,on:true,at:now-1},409)
 const cursor=view(room,1).cursor
 await post(room,{kind:'printer',at:now,status:'printing',progress:25})
 assert.equal(view(room).printer.progress,25)
 assert.equal(view(room,0).events.at(-1).kind,'printer')
 for(const i of [1,2]){
  assert.ok(!Object.hasOwn(view(room,i),'printer'))
  assert.ok(!JSON.stringify(view(room,i)).includes('printer'))
 }
 assert.equal(view(room,1).cursor,cursor)
 room.data.profiles[2].trip=null
 assert.equal(view(room,2).printer.progress,25)
 assert.ok(view(room,2).events.every(e=>e.kind!=='printer'),'No replay for a late arrival')
 now++
 await post(room,{kind:'printer',at:now,status:'printing',progress:50})
 assert.equal(view(room,0).events.filter(e=>e.kind==='printer').length,1)
 now++
 await post(room,{kind:'printer',at:now,status:'complete'})
 assert.equal(view(room,2).printer.progress,100)
 assert.match(view(room,2).events.at(-1).text,/finished/)
 now+=6000
 assert.equal(view(room).lights.on,null)
 refreshWeather(room,room.data,now)
 assert.equal(room.jobs.length,0)
 assert.match(view(room).events.at(-1).text,/lighting signal/)
 assert.equal(view(room,0).printer.status,'complete')
 now+=5*min
 assert.equal(view(room).printer.status,'unknown')
 assert.equal(view(room).events.length,0)
 assert.ok(!JSON.stringify(room.data).includes(token))

 const burst=makeRoom()
 for(let i=0;i<60;i++){
  await post(burst,{kind:'lights',at:now++,on:!!(i%2)})
 }
 await post(burst,{kind:'lights',at:now,on:true},429)
 assert.equal(view(burst).events.length,12)
 assert.equal(new Set(view(burst).events.map(e=>e.seq)).size,12)
 now+=min
 await post(burst,{kind:'lights',at:now,on:false})
 for(const [text,prob,kind] of [['Mostly Sunny',10,'clear'],['Slight Chance Light Rain',15,'cloudy'],['Fog',0,'fog'],
  ['Rain Likely',85,'rain'],['Chance Thunderstorms',70,'storm'],['Light Snow',100,'snow']]){
  const reading=await readSFWeather(now,forecast(text,prob))
  assert.equal(reading.kind,kind)
  assert.equal(reading.temperatureC,10.1)
  assert.equal(reading.observedAt,Date.parse(observation.timestamp))
 }
 for(const [text,broken] of [['Mostly Cloudy',true],['Partly Sunny',true],['Slight Chance Light Rain',true],['Cloudy',undefined],['Fog',undefined],['Sunny',undefined]])
  assert.equal((await readSFWeather(now,forecast(text,20))).broken,broken,text)
 const missing=await readSFWeather(now,forecast('Mostly Cloudy',20,{}))
 assert.equal(missing.temperatureC,12)
 assert.equal(missing.observedAt,null)
 await assert.rejects(readSFWeather(now+90*min,forecast('Clear')))
 const synced=makeRoom()
 synced.env.ATELIER_WEATHER='live'
 let attempts=0,release
 const pending=new Promise(resolve=>release=resolve)
 const slow=async (url,init)=>{
  // The configured workerd rejects redirect:'error' even though Node accepts it.
  assert.equal(init.redirect,'manual')
  attempts++
  await pending
  return forecast('Cloudy')(url)
 }
 const start=(fetcher)=>{
  const s=synced.read()
  refreshWeather(synced,s,now,fetcher)
  synced.save(s)
 }
 start(slow)
 start(slow)
 assert.equal(synced.jobs.length,1)
 assert.equal(attempts,2,'One request per upstream endpoint, even during concurrent polls')
 await post(synced,{kind:'weather',weather:'fog',temperatureC:14,at:now,ttl:30})
 await post(synced,{kind:'lights',on:true,at:now})
 release()
 await Promise.all(synced.jobs)
 assert.equal(view(synced).lights.on,true)
 assert.equal(view(synced).weather.source,'bridge')
 assert.equal(view(synced).weather.kind,'fog')
 now+=31000
 start(slow)
 assert.equal(view(synced).weather.kind,'cloudy')
 assert.equal(view(synced).weather.source,'nws')
 assert.equal(view(synced).weather.stale,false)
 assert.equal(view(synced).events.at(-1).kind,'weather')
 now+=11*min
 const fail=async()=>new Response('down',{status:503})
 for(const backoff of [2,4,8,15,15]){
  start(fail)
  await Promise.all(synced.jobs)
  assert.equal(synced.data.environment.nextWeather,now+backoff*min)
  now+=backoff*min
 }
 assert.equal(view(synced).weather.stale,true)
 now+=2*60*min
 assert.equal(view(synced).weather.kind,'unknown')
}finally{
 Date.now=oldNow
 now=Date.now()
}

const room=makeRoom()
const server=createServer(async(reqIn,res)=>{
 let text=''
 for await(const chunk of reqIn)text+=chunk
 if(reqIn.url!==path||reqIn.method!=='POST'||reqIn.headers['content-type']!=='application/json'){
  res.writeHead(400);res.end();return
 }
 const request=new Request('http://127.0.0.1'+path,{method:'POST',headers:reqIn.headers})
 const r=await environmentSignal(room,request,JSON.parse(text))
 res.writeHead(r.status);res.end(await r.text())
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const origin='http://127.0.0.1:'+server.address().port
const file=fileURLToPath(new URL('signal.mjs',import.meta.url))
const run=(args,host=origin,stdin)=>{
 const env={ATELIER_ORIGIN:host}
 if(stdin===undefined)env.ATELIER_BRIDGE_TOKEN=token
 const pending=promisify(execFile)(process.execPath,[file,...args.split(' ')],{env})
 pending.child.stdin.end(stdin)
 return pending
}
try{
 for(const line of ['lights off --ttl 120','printer printing 25','weather rain 12']){
  const {stdout}=await run(line)
  assert.equal(JSON.parse(stdout).ok,true)
  assert.ok(!stdout.includes(token))
 }
 assert.equal(view(room).lights.on,false)
 assert.equal(view(room).printer.progress,25)
 assert.equal(view(room).weather.kind,'rain')
 await assert.rejects(run('lights off',origin+'@invalid.example'),/Set ATELIER_ORIGIN/)
 await assert.rejects(run('weather rain 600'),/Set ATELIER_ORIGIN/)
 await assert.rejects(run('lights on --token-stdin',origin,'bad'),/Use ATELIER_BRIDGE_TOKEN/)
 assert.equal(room.writes,3)
 const piped=await run('lights on --token-stdin',origin,token+'\n')
 assert.ok(!JSON.stringify(piped).includes(token))
 assert.equal(view(room).lights.on,true)
}finally{
 await new Promise(ok=>server.close(ok))
}
console.log('Passed local telemetry CLI, replay and credential checks, scoped perception, NWS cache, error backoff and concurrent writes.')
if(process.argv.includes('--live'))console.log('San Francisco',await readSFWeather(Date.now()))
