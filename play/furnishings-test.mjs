// Real Durable Object requests and renderer, isolated KV, SQLite and clock.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {DatabaseSync} from 'node:sqlite'
import {seats} from '../viewer/game/floor.js'
import {props,propAt} from '../viewer/game/props.js'
import {home,furnishings,reachable} from '../viewer/game/furnishings.js'

const hooks=registerHooks({resolve(name,context,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx;this.env={}}}'}
 if(name==='three')return next(new URL('../atelier/viewer/node_modules/three/build/three.module.js',import.meta.url).href,context)
 if(name.startsWith('three/addons/'))return next(new URL('../atelier/viewer/node_modules/three/examples/jsm/'+name.slice(13),import.meta.url).href,context)
 return next(name,context)
}})
const {SocialRoom}=await import('./social-room.js')
const {propModels}=await import('../viewer/game/prop-models.js')
const {Group}=await import('three')
hooks.deregister()

const db=new DatabaseSync(':memory:'),rows=new Map(),real=Date.now
const ctx={storage:{
 sql:{exec:(sql,...args)=>db.prepare(sql).all(...args)},
 kv:{list:({prefix='',end='~'})=>structuredClone([...rows].filter(([k])=>k.startsWith(prefix)&&k<end)),
     get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 setAlarm(){},transactionSync:fn=>fn()
},waitUntil(){}}
let room=new SocialRoom(ctx),now=Date.UTC(2027,0,1,16)
const oak='human_'+'a'.repeat(64),ash='human_'+'b'.repeat(64)
async function call(endpoint,key,body,status=200){
 const res=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+endpoint,{
  method:body?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)
 }))
 const data=await res.json()
 assert.equal(res.status,status,[endpoint,body?.prop,body?.op,data.error].join(' '))
 return data
}
const state=key=>call('state',key)
const sit=(key,seat)=>call('act',key,{action:'sit',seat:String(seat)})
const use=(key,prop,op,rev,status)=>call('act',key,{action:'prop',prop,op,rev},status)
const advance=()=>now+=500
// Only the laptop wallpaper needs a canvas. Test the actual Three.js draw
// groups and transforms without requiring a WebGL context or a room asset.
function renderer(){
 const model=new Group()
 const noop=()=>{}
 const brush={createLinearGradient:()=>({addColorStop:noop}),fillRect:noop,beginPath:noop,moveTo:noop,lineTo:noop,fill:noop,arc:noop}
 globalThis.document={createElement:()=>({getContext:()=>brush})}
 try{
  const {sync}=propModels(model)
  const detail=id=>model.getObjectByName(furnishings.get(id).label+' · '+id)
  return {sync,detail}
 }finally{delete globalThis.document}
}
try{
 Date.now=()=>now
 assert.equal(furnishings.size,props.length)
 assert(reachable({x:0,z:0},{x:3.25,z:0}))
 assert(!reachable({x:0,z:0},{x:3.251,z:0}))
 const history=await call('history')
 const {id}=await call('enter',oak,{name:'Oak'})
 await call('enter',ash,{name:'Ash'})
 assert.deepEqual((await state()).props,{})
 const drawer='cutlery0',p=furnishings.get(drawer)
 await use(null,drawer,'open',0,401)
 await use(oak,'teak0','open',0,409) // across the floor in the tea lounge
 advance()
 const seat=seats.findIndex(s=>s.label==='Walnut stool')
 const a=await sit(oak,seat),b=await sit(ash,seat+1)
 await use(oak,drawer,'open',0,409) // walking
 now=Math.max(a.arrives,b.arrives)
 const edit={action:'prop',prop:drawer,op:'open',rev:0}
 for(const extra of [{x:0,z:0},{text:oak},{actor:id},{seat:'60'}]){
  await call('act',oak,{...edit,...extra},400)
 }
 for(const bad of [{prop:oak},{prop:'__proto__'},{prop:[drawer]},{op:'switch'},{op:['open']},{rev:'0'},{rev:null},{rev:undefined}]){
  await call('act',oak,{...edit,...bad},409)
  advance()
 }
 assert.deepEqual((await state()).props,{})
 await use(oak,drawer,'reset',0,409)
 await use(oak,drawer,'open',0,429)
 advance()
 assert.deepEqual(await use(oak,drawer,'open',0),{ok:true,prop:drawer,rev:1})
 await use(oak,drawer,'open',1,429)
 await use(ash,drawer,'open',0,409) // a different visitor saw the old revision
 const opened={[drawer]:{...home(p),open:true,rev:1}}
 const spectator=await state()
 assert.deepEqual(spectator.props,opened)
 assert.equal(spectator.profiles.find(q=>q.id===id).activity.seat,String(seat))
 assert.deepEqual((await state(ash)).props,opened)
 const draw=renderer()
 draw.sync(spectator.props,0)
 const tray=draw.detail(drawer)
 assert(tray.visible)
 assert.equal(tray.matrix.elements[14],propAt(p,opened[drawer]).z-p.z)
 advance()
 await use(ash,drawer,'open',1)
 advance()
 await use(oak,'fruitbowl','move',0)
 advance()
 await use(oak,'fruitbowl','turn',1)
 const bowl=furnishings.get('fruitbowl')
 assert.deepEqual((await state()).props.fruitbowl,{...home(bowl),x:bowl.to[0],z:bowl.to[1],yaw:Math.PI/4,rev:2})
 advance()
 await use(oak,'fruitbowl','reset',2)
 const monitor='bench4-monitor',m=furnishings.get(monitor)
 await use(ash,monitor,'switch',0,409)
 const desk=seats.findIndex(s=>s.label==='Studio desk'&&reachable(s,m))
 now=(await sit(oak,desk)).arrives
 await use(oak,monitor,'switch',0)
 const final={[drawer]:{...home(p),rev:2},fruitbowl:{...home(bowl),rev:3},[monitor]:{...home(m),on:true,rev:1}}
 assert.deepEqual(rows.get('furnishings'),final) // no actor ID, name, supplied text or key
 room=new SocialRoom(ctx)
 const reloaded=await state()
 assert.deepEqual(reloaded.props,final)
 draw.sync(reloaded.props,1)
 draw.sync(reloaded.props,2)
 assert(!tray.visible)
 assert(draw.detail(monitor).visible)
 assert.deepEqual(await call('history'),history)
 await call('exit',ash,{})
 await use(ash,drawer,'open',2,409)
 now+=90000
 await room.alarm()
 await use(oak,monitor,'switch',1,409)
 now+=31*86400000
 await room.alarm()
 room=new SocialRoom(ctx)
 assert.deepEqual((await state()).profiles,[])
 assert.deepEqual((await state()).props,final)
 assert(![...rows.keys()].some(k=>k.startsWith('member/')))
 assert.equal((await call('history')).summary.total,0)
 console.log('Passed shared furniture, public drawing, reach, revisions, input validation, persistence and visitor privacy.')
}finally{Date.now=real;db.close()}
