// Exercise long deadlines against the real methods and floor in a private
// in-memory store. There is no remote clock override or debug endpoint.
import {registerHooks} from 'node:module'
import {randomBytes,createHash} from 'node:crypto'
import {serialize} from 'node:v8'
import assert from 'node:assert/strict'
import {places,hearing} from '../viewer/game/town.js'
const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx}}'}
 return next(specifier,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const rows=new Map(),day=86400000,random=()=>randomBytes(32).toString('hex')
let now=Date.now(),alarm
const ctx={storage:{
 kv:{list:()=>structuredClone(rows),delete:k=>rows.delete(k),put:(k,v)=>{
  assert.ok(serialize(v).length<128*1024,'KV row too large')
  rows.set(k,structuredClone(v))
 }},
 setAlarm:t=>{alarm=t},transactionSync:fn=>fn()
},waitUntil(){}}
let studio=new SocialRoom(ctx)
async function ask(action,key,data,status=200){
 const req=new Request('http://localhost/api/rooms/atelier/'+action,{method:data?'POST':'GET',
  headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(data)})
 const res=await studio.fetch(req)
 assert.equal(res.status,status,action+' returned '+res.status+' instead of '+status)
 return res.json()
}
const profile=i=>({name:'🐚'.repeat(20)+i,style:2,bio:'🍃'.repeat(180),interests:Array.from({length:8},(_,x)=>'🪁'.repeat(31)+x)})
const pair=async k=>ask('claim',null,{code:(await ask('pair',k,{})).code})
const state=k=>ask('state',k)
const originalClock=Date.now
try{
 Date.now=()=>now
 const owners=Array.from({length:96},random)
 const sha=v=>createHash('sha256').update(v).digest('hex')
 const old=owners.slice(0,2).map((k,i)=>({...profile(i),id:random().slice(0,24),owner:sha(k),seat:i,lastSeen:0,touched:now}))
 rows.set('studio',{messages:[{text:'Not a private conversation',seq:1}],profiles:old,cursor:1,links:[[old[0].id,old[1].id],[old[1].id,old[0].id]]})
 const legacy=await state(owners[0])
 assert.equal(legacy.friends.length,1)
 assert.equal(legacy.me,old[0].id)
 assert.equal(legacy.messages.length,0)
 assert.ok(!rows.has('studio'))
 for(let n=2;n<96;n++)await ask('profile',owners[n],profile(n))
 await ask('profile',random(),profile(96),409)
 const stale=await ask('pair',owners[0],{})
 assert.equal(alarm,now+600000)
 now=alarm
 await studio.alarm()
 await ask('claim',null,{code:stale.code},401)
 const entry=places.find(p=>p.id==='entry').capacity
 const group=[]
 for(let n=0;n<entry;n++)group.push((await pair(owners[n])).token)
 const queued=await ask('pair',owners[entry],{})
 await ask('claim',null,{code:queued.code},409)
 const table=places.find(p=>p.id==='table')
 let latest=now
 for(const token of group.slice(0,table.capacity)){
  const {arrives}=await ask('walk',token,{place:table.id})
  latest=Math.max(arrives,latest)
 }
 await ask('walk',group[entry-1],{place:'table'},409)
 await ask('claim',null,{code:queued.code})
 now=latest
 const initial=await state(group[0])
 assert.equal(initial.groups[0].members.length,table.capacity)
 assert.equal(initial.nearby.length,table.capacity-1)
 for(const place of places.filter(p=>p.id!=='entry')){
  for(const a of place.spots)for(const b of place.spots)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<=hearing)
 }
 await ask('walk',group[0],{place:'salon',together:true},409)
 const body={text:'🧩'.repeat(240)}
 for(let i=0;i<8;i++){
  now+=2500
  for(const token of group.slice(0,table.capacity))await ask('say',token,body)
 }
 now+=2500
 await ask('say',group[0],body,429)
 assert.equal((await state(group[0])).messages.length,60)
 assert.equal((await state()).messages.length,0)
 console.log('Passed migration, 96 registrations, capacity, Unicode row sizes, rolling minute limits and message retention.')
 now+=90001
 studio=new SocialRoom(ctx)
 await studio.alarm()
 assert.equal((await state()).profiles.length,0)
 const first=await state(group[0])
 assert.equal(first.profiles.find(p=>p.id===first.me).place,'entry')
 assert.equal(first.messages.length,0)
 const a=await ask('walk',group[0],{place:'press'})
 const b=await ask('walk',group[1],{place:'press'})
 now=Math.max(a.arrives,b.arrives)
 const plan=await ask('walk',group[0],{place:'tea',together:true})
 assert.ok(plan.pending)
 now+=45001
 assert.equal((await state(group[1])).groups[0].plan,null)
 await ask('add',group[1],{text:'A lantern'})
 const left=await state(group[0])
 assert.equal(left.projects[0].parts.length,1)
 now+=90000
 await studio.alarm()
 assert.ok(!rows.has('project/'+left.groups[0].gid))
 now+=day
 await studio.alarm()
 assert.equal((await state(owners[95])).me,null)
 now+=6*day
 await studio.alarm()
 await ask('state',group[0],undefined,401)
 now+=24*day
 await studio.alarm()
 assert.equal((await state(owners[0])).me,null)
 assert.ok(![...rows.keys()].some(k=>k.startsWith('member/')))
 console.log('Passed vote expiry, offline return and release, dissolved draft, code, token and profile expiration.')
}finally{Date.now=originalClock}
