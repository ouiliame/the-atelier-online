import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {clear,seats} from '../viewer/game/floor.js'
import {byPlace,positionAt,freeOrigin} from '../viewer/game/town.js'
import {seatPlace,seatTarget} from '../viewer/game/seating.js'
import {act} from './lived-world.js'

const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx;this.env={}}}'}
 return next(specifier,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const rows=new Map()
const ctx={storage:{
 kv:{list:()=>structuredClone(rows),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 transactionSync:fn=>fn(),setAlarm(){}
},waitUntil(){}}
let room=new SocialRoom(ctx),now=Date.UTC(2027,0,1,18)
const real=Date.now
const a='human_'+'a'.repeat(64),b='human_'+'b'.repeat(64),owner='c'.repeat(64)
const seatId=label=>String(seats.findIndex(s=>s.label===label))
const stool=seatId('Walnut stool'),desk=seatId('Studio desk')
const self=s=>s.profiles.find(p=>p.id===s.me)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
async function call(action,key,body,status=200){
 const result=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)
 }))
 const data=await result.json()
 assert.equal(result.status,status,action+' '+(data.error||''))
 return data
}
const state=key=>call('state',key)
const sit=(key,seat,status)=>call('act',key,{action:'sit',seat},status)
const stand=key=>call('act',key,{action:'stop'})

// Exhaust the actual floor, including extra benches outside the named
// activity layouts. Every seat needs a clear and reachable exit.
let checked=0
for(const [i,seat] of seats.entries()){
 const id=String(i)
 assert(byPlace.has(seatPlace(id)))
 if(seat.label==='Tea lounge'){assert(!seatTarget(id));continue}
 const p={id:'ghost',human:true,place:'entry',slot:0},s={profiles:[p]}
 const start=positionAt(p,now)
 const {ok,arrives}=act(s,p,'sit',now,'visit',id)
 assert(ok&&arrives>now&&distance(positionAt(p,now),start)<.001,id)
 for(let at=now;at<arrives;at+=73){
  assert(positionAt(p,at).walking)
  const exit=freeOrigin(p,at)
  assert(exit&&clear(exit.x,exit.z),id)
 }
 const landed=positionAt(p,arrives)
 assert.equal(landed.pose,'sit')
 assert.equal(landed.yaw,seat.yaw)
 assert.equal(distance(landed,seat),0)
 act(s,p,'stop',arrives,'visit')
 const exit=positionAt(p,arrives)
 assert(clear(exit.x,exit.z)&&distance(landed,exit)<.81&&exit.pose==='idle')
 checked++
}

try{
 Date.now=()=>now
 const {id}=await call('enter',a,{name:'Oak'})
 await call('enter',b,{name:'Ash'})
 await call('profile',owner,{name:'Pine'})
 const {code}=await call('pair',owner,{})
 const {token}=await call('claim',null,{code})
 for(const bad of [undefined,null,60,'60.0','060','-1','__proto__','9999',{},[],seatId('Tea lounge')])await sit(a,bad,400)
 await call('act',a,{action:'sit',seat:stool,x:22,z:0},400)
 for(const key of [owner,token])await sit(key,stool,403)
 const first=await sit(a,stool)
 await sit(b,stool,409)
 assert.deepEqual(await sit(a,stool),first)
 const trip=await call('walk',token,{place:'kitchen'})
 assert(!self(await state(a)).gid)
 now=Math.max(first.arrives,trip.arrives)
 room=new SocialRoom(ctx)
 const seated=await state(a)
 assert.equal(seated.world.body.posture,'seated')
 assert.equal(seated.world.activity.end,null)
 assert.equal(self(seated).activity.seat,stool)
 assert(seated.nearby.includes(self(await state(token)).id))
 const visible=(await state()).profiles.find(p=>p.id===id)
 assert.equal(visible.pose,'sit')
 assert.equal(visible.yaw,seats[stool].yaw)
 assert.equal(distance(visible,seats[stool]),0)
 assert.deepEqual(positionAt(visible,now),seated.world.position)
 await call('say',a,{gid:visible.gid,text:'Coffee?'})
 assert.equal((await state(token)).messages.at(-1).text,'Coffee?')
 await sit(b,stool,409)
 await stand(a)
 const out=self(await state(a))
 assert(clear(out.x,out.z)&&!out.activity)
 const next=await sit(b,stool)
 now=next.arrives
 const stepped=await call('stride',b,{dx:.1,dz:0,yaw:0})
 assert(clear(stepped.x,stepped.z)&&!self(await state(b)).activity)
 const toStudio=await call('walk',token,{place:'studio'})
 now=toStudio.arrives
 const studio=self(await state(token))
 const occupied=String(seats.findIndex(q=>distance(q,studio)===0))
 assert.notEqual(occupied,'-1')
 await sit(a,occupied,409)
 const bench=await sit(a,desk)
 const adjacent=await sit(b,String(Number(desk)+1))
 now=Math.max(bench.arrives,adjacent.arrives)
 const talk=await state(a)
 assert.deepEqual(talk.nearby,[self(await state(b)).id])
 await call('say',a,{gid:self(talk).gid,text:'Can you hear me?'})
 assert.equal((await state(b)).messages.length,1)
 assert.equal((await state(token)).messages.length,0)
 const walk=await call('walk',a,{place:'tea'})
 assert(walk.arrives>now&&!self(await state(a)).activity)
 const change=await sit(b,seatId('Entry bench'))
 now+=1300
 const transit=self(await state(b))
 assert(transit.walking&&now<change.arrives)
 await stand(b)
 const stopped=self(await state(b))
 assert(!stopped.walking&&clear(stopped.x,stopped.z)&&distance(transit,stopped)<.81)
 now=(await sit(b,stool)).arrives
 assert.equal(self(await state(b)).activity.seat,stool)
 now+=90000
 assert(!self(await state(b)).activity)
 await call('enter',a,{name:'Oak'})
 assert((await sit(a,stool)).ok)
 console.log('Passed '+checked+' exact seat routes and exits, reservations, chat isolation, movement, reload and expiry.')
}finally{Date.now=real}
