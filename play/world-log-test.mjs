// Real SQLite with an isolated deterministic clock. Exercise the long
// retention window, cold starts, atomic writes and privacy at rest.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {record,recordPiece,append,committed} from './world-log.js'
import {dayAt,shiftDay} from './history-format.js'

const hook=registerHooks({resolve(name,c,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(name,c)
}})
const {SocialRoom}=await import('./social-room.js')
hook.deregister()
const db=new DatabaseSync(':memory:'),real=Date.now,secret=randomBytes(32).toString('hex')
const first=Date.parse('2026-12-30T04:00:00Z')
let now=first,rows=new Map(),alarm,statements=0,returned=0,fail=false
const list=({prefix='',end='~'})=>structuredClone([...rows].filter(([key])=>key.startsWith(prefix)&&key<end))
const storage={
 sql:{exec(sql,...values){
  statements++
  assert(values.length<=100)
  const result=db.prepare(sql).all(...values)
  returned+=result.length
  return result
 }},
 kv:{list,get:k=>structuredClone(rows.get(k)),delete:k=>rows.delete(k),put:(k,v)=>{
  if(fail)throw Error('Test rollback')
  rows.set(k,structuredClone(v))
 }},
 transactionSync:fn=>{
  const before=structuredClone(rows)
  db.exec('BEGIN')
  try{const result=fn();db.exec('COMMIT');return result}
  catch(error){db.exec('ROLLBACK');rows=before;throw error}
 },
 setAlarm:time=>{alarm=time}
}
const restart=()=>new SocialRoom({storage,waitUntil(){}},{ATELIER_BRIDGE_TOKEN:secret})
let room=restart()
async function call(path,key,body){
 const response=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+path,{
  method:body?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)}))
 const data=await response.json()
 assert.equal(response.status,200,path+' '+(data.error||''))
 return data
}
async function join(name){
 const owner=randomBytes(32).toString('hex')
 await call('profile',owner,{name})
 const {code}=await call('pair',owner,{})
 return {owner,...await call('claim',null,{code})}
}
const history=(args='')=>call('history'+args)
const count=()=>db.prepare('SELECT count(*) n FROM world_events').get().n
try{
 Date.now=()=>now
 const a=await join('Moss'),b=await join('Luna')
 assert.equal(count(),2)
 const initial=await history(),reads=statements
 assert.deepEqual(await history(),initial)
 assert.equal(statements,reads,'A repeated page hit SQLite')
 await call('state',a.token)
 assert.equal(statements,reads,'A heartbeat touched history')
 const trip=await call('walk',a.token,{place:'press'})
 const second=await call('walk',b.token,{place:'press'})
 assert.equal(alarm,Math.min(trip.arrives,second.arrives))
 now=Math.max(trip.arrives,second.arrives)
 await room.alarm()
 assert.equal((await history()).summary.counts['walked-to'],2)
 const print=await call('act',a.token,{action:'print'})
 now=print.activity.end
 await room.alarm()
 assert.equal((await history()).summary.counts['print-finished'],1)
 await call('state',b.token)
 const club=await call('club',a.token,{op:'create',activity:'prototype',name:'Secret club title'})
 await call('club',b.token,{op:'join',id:club.id})
 now+=50000
 await call('state',a.token)
 await call('state',b.token)
 now+=41000
 await room.alarm()
 assert.equal((await history()).summary.counts['club-completed'],1)
 await call('environment',secret,{kind:'weather',weather:'fog',at:now})
 await call('environment',secret,{kind:'lights',on:false,at:now})
 now+=500
 await call('environment',secret,{kind:'lights',on:false,at:now})
 await call('environment',secret,{kind:'weather',weather:'fog',at:now})
 const sky=await history()
 assert.equal(sky.summary.counts['weather-changed'],1)
 assert.equal(sky.summary.counts['lights-changed'],1)
 assert(sky.events.find(e=>e.ref==='off'&&!e.who&&!e.place))
 const raw=count()
 const work={who:a.id,with:[b.id,b.id,a.id],place:'press',ref:'lamp'}
 let s=room.read(now)
 // A failure after the INSERT must roll back both the batch and its totals.
 s.profiles[0].style=7
 record(s,'made',work)
 fail=true
 assert.throws(()=>room.save(s,now),/Test rollback/)
 fail=false
 assert.equal(count(),raw)
 room=restart()
 assert.deepEqual(await history(),sky)
 s=room.read(now)
 const ghost={id:'secret-ghost',name:'Private human',human:true,place:'press'}
 s.profiles.push(ghost)
 for(const kind of ['arrived','skill-level','gave','made','walked-to','print-finished'])
  assert.equal(record(s,kind,{...work,who:ghost.id}),false)
 assert.equal(record(s,'gave',{...work,with:[ghost.id]}),false)
 assert.equal(record(s,'chat',work),false)
 assert.equal(recordPiece(s,{...work,kind:'left'},{kind:'story'}),false)
 record(s,'skill-level',{...work,xp:25,ref:'hosting'})
 assert(!ghost.historyTag)
 s.profiles.pop()
 s.pieces=[{id:secret,kind:'story',text:secret}]
 s.events=['left','continued','finished'].map(kind=>({...work,kind,ref:secret}))
 s.events.push({...work,kind:'made',with:[ghost.id,b.id],ref:'uncatalogued',text:secret},
  {...work,kind:'gave'},{...work,kind:'picked-up'})
 for(let i=0;i<95;i++)s.events.push({...work,kind:'made'})
 const start=statements
 room.save(s,now)
 assert(statements-start<=8,'Expected at most seven bulk inserts and one rollup upsert')
 assert.equal(count(),raw+100)
 const dump=JSON.stringify(db.prepare('SELECT * FROM world_events').all())
 for(const value of [secret,ghost.id,ghost.name,'Moss','Luna',a.id,b.id,a.token,a.owner,'skill-level','Secret club title'])
  assert(!dump.includes(value),'Private or free-form data in SQLite')
 const page=await history('?limit=100')
 assert(!page.summary.counts['skill-level'])
 assert.equal(page.summary.counts.made,96)
 assert.equal(page.summary.counts.continued,1)
 assert.equal(page.events.at(-1).kind,'continued')
 assert.equal(page.events.at(-3).ref,null)
 assert.deepEqual(page.events.at(-3).with,['Luna'])
 assert.equal(page.events[0].text,'Moss and Luna made a lamp on Tuesday night.')
 // Every row in this batch shares a timestamp. A concurrent new event
 // must not change the traversal of the previous results.
 const small=await history('?limit=5')
 s=room.read(now)
 record(s,'made',work)
 room.save(s,now)
 const more=await history('?limit=5&cursor='+small.nextCursor)
 assert.deepEqual(more.events,page.events.slice(5,10))
 await call('residence',a.owner,{enabled:true,routine:'maker'})
 await call('revoke',a.owner,{})
 room=restart()
 const erased=await history('?limit=100')
 assert(!JSON.stringify(erased).includes('Moss'))
 assert(erased.events[0].with.includes('Luna'))
 s=room.read(now)
 record(s,'made',work)
 room.save(s,now)
 const back=await history()
 assert.equal(back.events[0].who,'Moss')
 assert.equal(back.events[1].who,null)
 await call('leave',a.owner,{})
 await call('leave',b.owner,{})
 const total=(await history()).summary.total
 const date=dayAt(now),dates='?from='+date+'&to='+date
 now=Date.parse(shiftDay(date,1)+'T08:00Z')
 const closed=await history(dates)
 assert.equal(closed.summary.counts['skill-level'],1)
 assert.equal(closed.summary.total,total+1)
 assert.equal((await history('?from=2026-12-01&to=2026-12-31')).days.length,31)
 // Simulate an idle floor through the retention deadline, including the
 // case where a viewer arrives after local midnight but before the alarm.
 now=Date.parse(shiftDay(date,35)+'T08:00Z')
 const expired=await history(dates)
 assert.equal(expired.events.length,0)
 assert.deepEqual(expired.summary.moments,[])
 assert.deepEqual(expired.summary.counts,closed.summary.counts)
 assert.equal(rows.get('clock').historyDue,now)
 assert(alarm<=now)
 room=restart()
 await room.alarm()
 assert.equal(count(),0)
 assert.equal(rows.get('clock').historyDue,undefined)
 assert.deepEqual(await history(dates),expired)
 console.log('Passed actual SQLite batching, rollback, time pagination, privacy, reconnect, cache, retention and daily counts.')

 // The alarm wakes 20 seconds after a lamp was finished, across SF midnight.
 // Simulate the two producers at the point where read() settles their work.
 now=Date.parse('2027-02-04T08:00:05Z')
 const maker=await join('Rowan'),at=now-20000
 const lamp={kind:'made',who:maker.id,place:'studio',ref:'glow',at}
 const piece={kind:'finished',who:maker.id,place:'table',ref:'draft',at:at+1000}
 const invalid=[null,'bad',NaN,at+.5,Number.MIN_SAFE_INTEGER,-1,0,Math.floor(at/1000),now+1]
 const totals=()=>db.prepare('SELECT sum(n) n FROM world_days').get().n
 const prior=totals()
 const delayed=new class extends SocialRoom{
  read(t){
   const turn=super.read(t)
   turn.pieces=[{id:'draft',kind:'story'}]
   turn.events=[lamp,piece,{...piece,kind:'continued',at:at-1000},
    ...invalid.flatMap(at=>[{...lamp,at},{...piece,at}])]
   return turn
  }
 }({storage,waitUntil(){}},{})
 await delayed.alarm()
 room=restart()
 const yesterday=await history('?from=2027-02-03&to=2027-02-03')
 assert.deepEqual(yesterday.events.map(e=>[e.kind,e.at]),[
  ['project-finished',at+1000],['made',at],['continued',at-1000]])
 assert.equal(yesterday.events[1].text,'Rowan made a lamp on Wednesday night.')
 assert.deepEqual(yesterday.summary.counts,{'project-finished':1,made:1,continued:1})
 assert.deepEqual((await history('?from=2027-02-04&to=2027-02-04')).summary.counts,{arrived:1})
 assert.equal(totals(),prior+3,'An invalid timestamp changed a daily count')
 assert.equal(rows.get('clock').historyDue,Date.parse('2027-03-10T08:00Z'))
 console.log('Passed delayed craft and piece events across SF midnight, timestamp validation and earlier expiry.')

 // A whole month across the spring clock change. There are two types
 // per day, so even with 31,000 details the summary needs only 62 daily
 // rows plus two selected moments. Identical reads should not touch SQL.
 const month={profiles:Array.from({length:24},(_,i)=>({name:'Maker '+i,id:'m'+i,place:'press'}))}
 for(let day=0;day<31;day++){
  for(let i=0;i<1000;i++){
   now=month.now=Date.parse('2027-03-01T12:00Z')+day*86400000+i*50000
   record(month,i%50?'walked-to':'made',{who:month.profiles[i%24].id,place:'press',ref:'lamp'})
   if(i%20===19){
    storage.transactionSync(()=>append(storage.sql,month,now))
    committed(month)
   }
  }
 }
 for(const p of month.profiles)rows.set('member/'+p.id,p)
 room=restart()
 await history('?limit=1')
 statements=returned=0
 const query='?from=2027-03-01&to=2027-03-31&limit=0'
 const report=await history(query)
 assert.equal(report.summary.total,31000)
 assert.equal(report.summary.counts.made,620)
 assert.equal(report.summary.moments.length,2)
 assert.equal(statements,2)
 assert.equal(returned,64)
 assert.deepEqual(await history(query),report)
 assert.equal(statements,2)
 storage.transactionSync(()=>append(storage.sql,month,Date.parse('2027-04-05T07:00Z')))
 assert.equal(count(),30000)
 assert.equal(month.historyDue,Date.parse('2027-04-06T07:00Z'))
 console.log('Passed 31,000 events across 31 days, two summary queries, cached repeat and summer retention.')
}finally{Date.now=real;db.close()}
