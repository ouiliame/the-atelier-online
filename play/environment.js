// Only typed observations cross this boundary. The Worker never dials a
// printer, accepts commands or stores upstream payloads, job names or IDs.
import {record as publicEvent} from './world-log.js'
const SECOND=1000,MINUTE=60*SECOND,HOUR=60*MINUTE
const sky=['clear','cloudy','fog','rain','storm','snow']
const printerStates=['idle','printing','paused','complete','error']
const temperature=n=>Number.isFinite(n)&&n>=-50&&n<=60
const quiet=p=>p?.doing?.id==='meditate'
const atPrinter=p=>p?.place==='press'&&!p.trip&&!quiet(p)
const active=(value,now)=>value?.expires>now
const response=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const error=(status,message)=>response(status,{error:message})

function weatherAt(e,now){
 if(active(e.weather,now)){
  const {weather:kind,temperatureC,at,expires}=e.weather
  return {kind,temperatureC,at,expires,source:'bridge',stale:false}
 }
 const live=e.live
 if(live&&now-live.at<2*HOUR)
  return {...live,stale:now-live.at>30*MINUTE||now>=live.forecastUntil}
 return {kind:'unknown',temperatureC:null,source:null,at:null,stale:true}
}

// Keep the physical bench scoped on *both* sides of the event. A visitor
// walking in can see the current print, but cannot replay a prior encounter.
export function environmentView(s,now,p){
 const e=s.environment||{},bench=!p||atPrinter(p)
 const lights=active(e.lights,now)?e.lights:{on:null,at:null,expires:null}
 const out={weather:weatherAt(e,now),lights:{on:lights.on,at:lights.at,expires:lights.expires}}
 if(bench){
  const printer=active(e.printer,now)?e.printer:{status:'unknown',progress:null,at:null,expires:null}
  out.printer={status:printer.status,progress:printer.progress,at:printer.at,expires:printer.expires}
 }
 const events=quiet(p)?[]:(e.events||[]).filter(v=>now-v.at<5*MINUTE&&
   (!p||v.seq>(p.environmentQuiet||0)&&(v.kind!=='printer'||bench&&p.printerNotices?.includes(v.seq))))
 return {...out,events,cursor:events.at(-1)?.seq||0}
}

const skyText={clear:'The sky is clear.',cloudy:'Clouds cover the city.',fog:'Fog hangs over the city.',
 rain:'Rain is falling outside.',storm:'There is a storm outside.',snow:'It is snowing outside.'}
function event(s,now,kind,text){
 const e=s.environment,seq=Math.max(now,(e.seq||0)+1)
 e.seq=seq
 e.events=[...(e.events||[]).filter(v=>now-v.at<5*MINUTE).slice(-11),{seq,at:now,kind,text}]
 for(const p of s.profiles||[]){
  if(quiet(p))p.environmentQuiet=seq
  if(kind==='printer'&&atPrinter(p))p.printerNotices=[...(p.printerNotices||[]).slice(-11),seq]
 }
}

// Announce changes, not every heartbeat or tick of progress. Expiry never
// means a disconnected device is now on, a print completed or skies cleared.
function changes(s,now){
 const e=s.environment
 if(!e)return
 const weather=weatherAt(e,now)
 const current={
  weather:weather.stale?null:weather.kind,
  lights:active(e.lights,now)?e.lights.on:null,
  printer:active(e.printer,now)?e.printer.status:null
 }
 const before=e.last||{}
 const changed=k=>current[k]!== (before[k]??null)
 if(changed('weather')&&current.weather)publicEvent(s,'weather-changed',{ref:current.weather})
 if(changed('lights')&&current.lights!==null)publicEvent(s,'lights-changed',{ref:current.lights?'on':'off'})
 if(changed('weather'))event(s,now,'weather',skyText[current.weather]||'Waiting for a fresh weather report.')
 if(changed('lights'))event(s,now,'lights',current.lights===null?'The lighting signal has expired.':
   current.lights?'The studio lights came on.':'The studio lights went out.')
 if(changed('printer'))event(s,now,'printer',current.printer===null?'The printer signal has expired.':
   ({idle:'The printer is idle.',printing:'The printer is running.',paused:'The print is paused.',
    complete:'A print just finished.',error:'The printer needs attention.'})[current.printer])
 e.last=current
}

function parseSignal(body,now){
 if(!body||typeof body!=='object'||Array.isArray(body))return
 const {kind,at,ttl=300}=body
 if(!Number.isSafeInteger(at)||at<now-2*MINUTE||at>now+10*SECOND||
    !Number.isInteger(ttl)||ttl<5||ttl>3600||at+ttl*SECOND<=now)return
 const only=(...keys)=>Object.keys(body).every(key=>['kind','at','ttl',...keys].includes(key))
 const sample={at,expires:at+ttl*SECOND}
 if(kind==='lights'&&only('on')&&typeof body.on==='boolean')return {...sample,on:body.on}
 if(kind==='printer'&&only('status','progress')&&printerStates.includes(body.status)){
  const {status,progress=null}=body
  if(progress!==null&&(!Number.isFinite(progress)||progress<0||progress>100))return
  if(status==='complete'&&progress!==null&&progress!==100)return
  if(status==='idle'&&progress!==null&&progress!==0)return
  return {...sample,status,progress:status==='complete'?100:progress}
 }
 if(kind==='weather'&&only('weather','temperatureC')&&sky.includes(body.weather)&&
     (body.temperatureC==null||temperature(body.temperatureC)))
  return {...sample,weather:body.weather,temperatureC:body.temperatureC??null}
}

// Use a dedicated Worker secret. A room invite, profile key or agent
// credential never authenticates a bridge. Keep awaits before the KV read.
export async function environmentSignal(room,request,body){
 if(request.method!=='POST')return error(405,'POST required.')
 const secret=room.env?.ATELIER_BRIDGE_TOKEN
 if(typeof secret!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(secret))
  return error(503,'The room bridge is disabled.')
 const auth=request.headers.get('Authorization')||''
 if(!/^Bearer [A-Za-z0-9_-]{32,128}$/.test(auth))return error(401,'Invalid bridge credential.')
 const digest=v=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))
 const [expected,provided]=await Promise.all([digest(secret),digest(auth.slice(7))])
 // Workers exposes timingSafeEqual on SubtleCrypto. Local Node tests compare
 // digests since Node's Web Crypto API omits that method.
 const verified=crypto.subtle.timingSafeEqual?crypto.subtle.timingSafeEqual(expected,provided):
   new Uint8Array(expected).every((v,i)=>v===new Uint8Array(provided)[i])
 if(!verified)return error(401,'Invalid bridge credential.')
 const now=Date.now(),sample=parseSignal(body,now)
 if(!sample)return error(400,'Invalid or expired observation. Check the fields, timestamp and TTL.')
 const s=room.read(now),e=s.environment??={},kind=body.kind
 const old=e[kind]
 if(old&&sample.at<=old.at){
  if(JSON.stringify(sample)===JSON.stringify(old))return response(200,{ok:true,duplicate:true})
  return error(409,'Observation superseded. Send a newer timestamp.')
 }
 // Keep one high-water timestamp per topic even after the reading expires.
 const recent=(e.received||[]).filter(t=>now-t<MINUTE)
 if(recent.length>=60)return Response.json({error:'Slow down the room bridge.'},
  {status:429,headers:{'Cache-Control':'no-store','Retry-After':String(Math.ceil((recent[0]+MINUTE-now)/SECOND))}})
 e.received=[...recent,now]
 e[kind]=sample
 changes(s,now)
 room.save(s,now)
 return response(200,{ok:true,kind,at:sample.at,expires:sample.expires})
}

// NWS /points/37.7814,-122.4076 (965 Mission) resolves to MTR 85,105.
// Downtown SFOC1 reports temperature but generally lacks sky observations.
// Use the current *local* hourly outlook for sky, never the airport across
// the peninsula. A slight chance of rain should not start a downpour.
const station='https://api.weather.gov/stations/SFOC1/observations/latest'
const hourly='https://api.weather.gov/gridpoints/MTR/85,105/forecast/hourly?units=si'
async function getNWS(url,fetcher){
 const r=await fetcher(url,{
  headers:{'User-Agent':'The Atelier Online (https://atelier-live.william-fa8.workers.dev)','Accept':'application/geo+json'},
  // Wrangler's compatibility date only supports manual or follow. Treat
  // 3xx responses as upstream failures without changing the Worker flags.
  redirect:'manual',signal:AbortSignal.timeout(4500)
 })
 if(!r.ok||Number(r.headers.get('Content-Length'))>512*1024)throw Error('NWS unavailable')
 return (await r.json()).properties
}
function skyAt(period){
 const forecast=period.shortForecast
 if(typeof forecast!=='string'||!forecast.trim())return
 const probability=period.probabilityOfPrecipitation?.value
 const wet=Number.isFinite(probability)?probability>=50:!/(chance|possible|isolated|scattered)/i.test(forecast)
 if(wet&&/thunder/i.test(forecast))return 'storm'
 if(wet&&/snow|sleet|ice pellets/i.test(forecast))return 'snow'
 if(wet&&/rain|showers?|drizzle/i.test(forecast))return 'rain'
 if(/fog|mist|haze/i.test(forecast))return 'fog'
 if(/clear|sunny|fair/i.test(forecast))return 'clear'
 if(/cloud|overcast|rain|showers?|drizzle|snow|storm/i.test(forecast))return 'cloudy'
}
export async function readSFWeather(now,fetcher=fetch){
 const [forecast,observation]=await Promise.all([getNWS(hourly,fetcher),getNWS(station,fetcher).catch(()=>null)])
 const f=forecast?.periods?.find(p=>Date.parse(p.startTime)<=now&&now<Date.parse(p.endTime))
 const kind=f&&skyAt(f)
 if(!kind)throw Error('Missing current NWS sky')
 const at=Date.parse(observation?.timestamp),sensor=observation?.temperature
 const measured=at<=now+MINUTE&&at>=now-90*MINUTE&&sensor?.unitCode==='wmoUnit:degC'&&
  sensor.qualityControl!=='X'&&temperature(sensor.value)
 const temp=measured?sensor.value:f.temperatureUnit==='C'?f.temperature:null
 // Most San Francisco cloud has gaps. Say so, and the sky can show them.
 const gaps=/partly|mostly cloudy|chance/i.test(f.shortForecast)&&kind!=='fog'
 return {source:'nws',kind,...(gaps&&{broken:true}),temperatureC:temperature(temp)?Math.round(temp*10)/10:null,at:now,
  observedAt:measured?at:null,forecastAt:Date.parse(f.startTime),forecastUntil:Date.parse(f.endTime)}
}

// Use the floor's existing reads and alarms. Never wake an empty room or
// block a poll. Persist the lease with the caller's synchronous room.save.
// A late response must not overwrite a newer command or another room edit.
export function refreshWeather(room,s,now,fetcher=fetch){
 changes(s,now)
 if(room.env?.ATELIER_WEATHER!=='live'||s.environment?.nextWeather>now)return
 const e=s.environment??={}
 const lease=e.nextWeather=now+2*MINUTE
 room.ctx.waitUntil((async()=>{
  const reading=await readSFWeather(now,fetcher).catch(()=>null)
  const time=Date.now(),fresh=room.read(time),state=fresh.environment
  if(state?.nextWeather!==lease)return
  if(reading){
   state.live=reading
   state.failures=0
   state.nextWeather=Math.min(time+10*MINUTE,Math.max(time+MINUTE,reading.forecastUntil))
  }else{
   state.failures=Math.min((state.failures||0)+1,4)
   state.nextWeather=time+Math.min(15,2**state.failures)*MINUTE
  }
  changes(fresh,time)
  room.save(fresh,time)
 })())
}
