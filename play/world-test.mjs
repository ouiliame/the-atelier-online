// Local-only fixtures. Run node play/world-test.mjs to exercise actual room
// handlers, shared geometry and storage across disposable room instances.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {shades} from '../viewer/game/windows.js'
import {slots} from '../viewer/game/surfaces.js'
import {props,placeProp} from '../viewer/game/props.js'
import {route} from '../viewer/game/routes.js'
import {seats,spots,clear,spawns} from '../viewer/game/floor.js'
import {chairHomes,chairIndices,pullChair,applyChairs,chairAtDesk} from '../viewer/game/chairs.js'
import {recipes,consumables,stackLimit} from '../viewer/game/skills.js'

registerHooks({resolve(name,ctx,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx}}'}
 return next(name,ctx)
}})
globalThis.WebSocketRequestResponsePair=class{}
const {AtelierRoom,AfterHours}=await import('./worker.js')
const data=new Map(),clock=Date.now
let now=clock()
Date.now=()=>now
const kv={
 get:key=>structuredClone(data.get(key)),put:(key,value)=>data.set(key,structuredClone(value)),
 delete:key=>data.delete(key),list:()=>[]
}
const create=()=>new AtelierRoom({storage:{kv,transactionSync:fn=>fn()},getWebSockets:()=>[],acceptWebSocket(){},setWebSocketAutoResponse(){}})
// A status request must never fall through to a socket upgrade or
// read the studio storage while an arena instance is cold.
const cold=new AfterHours({})
const lobby=await cold.fetch(new Request('https://example.test/frag-status'))
assert.equal(lobby.status,200)
assert.equal((await lobby.json()).online,0)
assert.equal((await cold.fetch(new Request('https://example.test/unknown'))).status,404)
let room=create()
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const wire=[]
function reachable(){
 assert.ok(slots.length)
 assert.equal(new Set(slots.map(s=>s.id)).size,slots.length)
 assert.equal(new Set(props.map(p=>p.id)).size,props.length)
 let farthest=0
 for(const slot of slots){
  const end=route(spawns[0],slot).at(-1)
  assert.ok(end&&clear(end.x,end.z),'Unreachable floor at '+slot.id)
  const reach=dist(slot,end)
  assert.ok(reach<=4.2,slot.id+' is '+reach+' m from its approach')
  farthest=Math.max(reach,farthest)
 }
 console.log('Reached '+slots.length+' slots. Farthest approach '+farthest.toFixed(2)+' m.')
}
// Use the real welcome payload, replacing only the Workers upgrade objects.
function rejoin(cookie){
 const request=new Request('http://localhost/live',{headers:{Cookie:'atelier_guest='+cookie}})
 const saved=globalThis.Response
 let attachment
 const events=[]
 const ws={readyState:WebSocket.OPEN,send:s=>{wire.push(s);events.push(JSON.parse(s))},
  serializeAttachment:p=>{attachment=structuredClone(p)},deserializeAttachment:()=>attachment}
 globalThis.WebSocketPair=class{constructor(){return [{},ws]}}
 globalThis.Response=class{}
 try{
  room.fetch(request)
  room.leave(ws)
  return events.find(e=>e.type==='welcome')
 }finally{
  globalThis.Response=saved
  delete globalThis.WebSocketPair
 }
}
function guest(id,key){
 const events=[]
 const p={id,key,name:id,x:0,z:0,yaw:0,skills:{},seat:null,action:'idle',refill:now,tokens:100}
 const ws={readyState:WebSocket.OPEN,send:s=>{
  wire.push(s)
  events.push(JSON.parse(s))
 },deserializeAttachment:()=>({id}),serializeAttachment(){}}
 room.players.set(id,{p,ws})
 const send=m=>{now+=350;room.webSocketMessage(ws,JSON.stringify(m))}
 const at=q=>{p.x=q.x;p.z=q.z}
 return {p,ws,events,at,send,read:()=>room.profile(key)}
}
function disconnect(){for(const {ws} of room.players.values())room.leave(ws)}
const [s,t]=slots.flatMap(s=>slots.filter(t=>s!==t&&dist(s,t)<3).map(t=>[s,t]))[0]
const lamp='Moon lamp',cookie=crypto.randomUUID(),owner='guest/'+cookie
function prints(){
 const a=guest('Maker',owner),tab=guest('Other tab',owner),b=guest('Visitor','guest/visitor')
 const place={type:'place',slot:s.id,item:lamp}
 const mutate=(action,rev,extra={})=>({type:'piece',slot:s.id,action,rev,...extra})
 kv.put(owner,{xp:300,inventory:{[lamp]:1}})
 a.at({x:s.x+8,z:s.z})
 a.send(place)
 assert.equal(a.read().inventory[lamp],1)
 a.at(s);tab.at(s);b.at(s)
 for(const item of ['constructor','__proto__','Practice token',{},null])a.send({...place,item})
 assert.equal(room.world.placed[s.id],undefined)
 a.send(place)
 tab.send(place)
 assert.ok(!a.read().inventory[lamp])
 const initial=room.world.placed[s.id]
 for(const bad of [null,{},123,'__proto__','constructor'])a.send({...place,slot:bad})
 for(const rev of [undefined,null,'1',-1,{},initial.rev+1])a.send(mutate('take',rev))
 a.send(mutate('move',initial.rev,{to:slots.find(u=>dist(s,u)>5).id}))
 assert.deepEqual(Object.keys(room.world.placed),[s.id])
 assert.equal(initial.by,'Maker')
 assert.deepEqual(tab.events.findLast(e=>e.type==='mine').slots,[s.id])
 assert.ok(!b.events.find(e=>e.type==='mine'))
 assert.equal(room.world.placed[s.id].on,true)
 b.send(mutate('take',initial.rev))
 b.send(mutate('move',initial.rev,{to:t.id}))
 assert.deepEqual(room.world.placed[s.id],initial)
 b.send(mutate('switch',initial.rev))
 assert.ok(!room.world.placed[s.id].on)
 b.send(mutate('switch',initial.rev))
 assert.ok(!room.world.placed[s.id].on,'Stale click was applied')
 b.send(mutate('turn',room.world.placed[s.id].rev))
 const turned=room.world.placed[s.id]
 assert.notEqual(turned.yaw,initial.yaw)
 tab.send(mutate('move',turned.rev,{to:t.id}))
 assert.deepEqual(room.mine(owner),[t.id])
 assert.ok(!room.world.placed[s.id])
 assert.equal(room.world.placed[t.id].yaw,turned.yaw)
 assert.equal(room.world.placed[t.id].on,false)
 assert.ok(!JSON.stringify(room.world).includes(owner))

 disconnect()
 room=create()
 const welcome=rejoin(cookie)
 assert.deepEqual(welcome.mine,[t.id])
 assert.deepEqual(welcome.world.placed[t.id],room.world.placed[t.id])
 assert.ok(!welcome.inventory[lamp])
 const previous=rejoin(crypto.randomUUID())
 assert.deepEqual(previous.mine,[])
 assert.deepEqual(previous.world.placed,welcome.world.placed)
 const again=guest('Returning owner',owner)
 again.at(t)
 assert.deepEqual(room.mine(owner),[t.id])
 const collect={type:'piece',slot:t.id,action:'take',rev:room.world.placed[t.id].rev}
 const account=again.read()
 account.inventory[lamp]=stackLimit
 room.write(owner,account)
 again.send(collect)
 assert.ok(room.world.placed[t.id])
 account.inventory[lamp]=stackLimit-1
 room.write(owner,account)
 kv.put('print-job',{key:owner,recipe:lamp})
 again.send(collect)
 assert.ok(room.world.placed[t.id])
 kv.delete('print-job')
 again.send(collect)
 again.send(collect)
 assert.equal(again.read().inventory[lamp],stackLimit)
 assert.deepEqual(room.mine(owner),[])
 assert.deepEqual(rejoin(cookie).mine,[])
 assert.ok(!room.world.placed[t.id])
 again.send(place)
 assert.ok(room.world.placed[s.id].rev>initial.rev)
 again.send(mutate('take',initial.rev))
 assert.equal(again.read().inventory[lamp],stackLimit-1)
 for(const {name} of recipes){
  const profile=again.read()
  profile.inventory[name]=1
  room.write(owner,profile)
  again.send({...place,slot:t.id,item:name})
  const obj=room.world.placed[t.id]
  assert.equal(obj.item,name)
  if(name!==lamp){
   again.send({...collect,action:'switch',rev:obj.rev})
   assert.equal(room.world.placed[t.id].on,false)
  }
  again.send({...collect,rev:obj.rev})
  assert.equal(again.read().inventory[name],1)
 }
 disconnect()
}
function chairs(){
 const a=guest('Reader','guest/a'),b=guest('Guest','guest/b')
 const index=chairIndices.find(i=>chairAtDesk(i,{})&&pullChair(i,{})),home=chairHomes[index]
 const q=pullChair(index,{})
 a.at({x:home.x+1,z:home.z});b.at({x:home.x-1,z:home.z})
 const change={type:'chair',index,...q,rev:0}
 a.send({...change,x:NaN})
 a.send({...change,x:1000})
 a.send({...change,index:'0'})
 a.send({...change,rev:1})
 a.send({...change,yaw:[]})
 b.at(q)
 a.send(change)
 b.at({x:home.x-1,z:home.z})
 assert.equal(room.world.chairs[index],undefined)
 a.send({type:'sit',index})
 assert.equal(a.p.action,'work')
 b.send(change)
 assert.equal(room.world.chairs[index],undefined)
 a.send({type:'stand'})
 b.send(change)
 assert.equal(room.world.chairs[index].rev,1)
 assert.ok(dist(seats[index],q)<1e-6)
 assert.equal(clear(q.x,q.z),false)
 b.send({type:'chair',index,reset:true,rev:0})
 assert.equal(room.world.chairs[index].rev,1)
 a.send({type:'sit',index})
 assert.equal(a.p.action,'sit')
 a.send({type:'stand'})
 disconnect()
 applyChairs({})
 room=create()
 assert.ok(dist(seats[index],q)<1e-6)
 const c=guest('Later','guest/c')
 c.at({x:home.x+1,z:home.z})
 c.send({type:'chair',index,reset:true,rev:1})
 assert.ok(dist(seats[index],home)<1e-6)
 assert.equal(room.world.chairs[index].rev,2)
 assert.ok(chairAtDesk(index,room.world.chairs))
 disconnect()
}
function decor(){
 const a=guest('Visitor','guest/visitor')
 for(const action of ['move','open','turn','switch','reset']){
  const obj=props.find(p=>p.actions.includes(action)&&
   (action!=='move'||placeProp(p,{x:p.x,y:p.y,z:p.z,yaw:0,on:false,open:false,rev:0})))
  assert.ok(obj,'No '+action+' prop')
  const current=room.world.props[obj.id]||{...obj,rev:0}
  const req={type:'prop',id:obj.id,action,rev:current.rev}
  a.at({x:current.x+10,z:current.z})
  a.send(req)
  assert.equal(room.world.props[obj.id]?.rev||0,current.rev)
  a.at(current)
  if(action==='move'){
   a.send({...req,x:0,y:0,z:0})
   assert.equal(room.world.props[obj.id]?.rev||0,current.rev)
  }
  a.send(req)
  a.send(req)
  const changed=room.world.props[obj.id]
  assert.equal(changed.rev,current.rev+1)
  if(action==='move')assert.ok(dist(changed,current)>.001)
  if(action==='switch')assert.ok(changed.on)
  if(action==='open')assert.ok(changed.open)
  if(action==='turn')assert.ok(changed.yaw)
  if(action==='reset')assert.equal(dist(changed,obj),0)
 }
 const propsBefore=structuredClone(room.world.props)
 disconnect()
 room=create()
 assert.deepEqual(room.world.props,propsBefore)
}
function propRegistry(){
 const actor=guest('Decorator','guest/decorator')
 let count=0
 for(const prop of props){
  // A reset still has a revision. Try every action in the same room to
  // detect presets made unusable by a neighboring object's prior reset.
  for(const action of prop.actions){
   const before=room.world.props[prop.id]||{...prop,rev:0}
   actor.at(before)
   actor.send({type:'prop',id:prop.id,action,rev:before.rev})
   assert.equal(room.world.props[prop.id]?.rev,before.rev+1,prop.id+' '+action)
   count++
  }
  assert.equal(dist(prop,room.world.props[prop.id]),0,'Reset position of '+prop.id)
 }
 console.log('Passed '+count+' actions on '+props.length+' props.')
 disconnect()
}
function windows(){
 const a=guest('Visitor','guest/window-a'),b=guest('Other visitor','guest/window-b')
 const id=shades[0].id
 assert.equal(new Set(shades.map(shade=>shade.id)).size,shades.length)
 a.at({x:shades[0].x+4.3,z:shades[0].z})
 a.send({type:'shade',id,rev:0})
 a.at(shades[0])
 for(const rev of [null,undefined,1,-1,'0',{}])a.send({type:'shade',id,rev})
 for(const invalid of [null,'__proto__',{},[]])a.send({type:'shade',id:invalid,rev:0})
 assert.deepEqual(room.world.shades,{})
 for(const window of shades){
  const approach=route(spawns[0],window).at(-1)
  assert.ok(approach&&dist(approach,window)<=4.2,'Window outside reach: '+window.id)
  a.at(approach)
  b.at(approach)
  a.send({type:'shade',id:window.id,rev:0})
  b.send({type:'shade',id:window.id,rev:0})
  const update=b.events.findLast(e=>e.type==='world')
  assert.deepEqual(update.world.shades[window.id],{closed:true,rev:1})
  assert.deepEqual(room.world.shades[window.id],{closed:true,rev:1},'A stale toggle was applied')
 }
 disconnect()
 room=create()
 assert.deepEqual(rejoin(cookie).world.shades,room.world.shades)
 assert.equal(Object.keys(room.world.shades).length,shades.length)
 const c=guest('Returning','guest/window-a')
 c.at(shades[0])
 c.send({type:'shade',id,rev:1})
 assert.deepEqual(room.world.shades[id],{closed:false,rev:2})
 disconnect()
 console.log('Passed reach, revision, replication and persistence for '+shades.length+' window shades.')
}
function controls(){
 const a=guest('Cook','guest/kitchen')
 function use(kind,extras={}){
  const index=spots.findIndex(s=>s.kind===kind)
  a.at(spots[index])
  a.send({type:'use',index,...extras})
  if(a.p.seat!==null){
   now+=10000
   clearTimeout(room.players.get(a.p.id).timer)
   room.players.get(a.p.id).due=0
   room.schedule(a.p)
  }
 }
 assert.equal(room.world.sketch,null)
 for(const [kind,field] of [['board','sketch'],['projector','slide'],['speaker','track'],['sound','track']]){
  use(kind,{[field]:3})
  assert.equal(room.world[field],3)
  use(kind,{[field]:-1})
  assert.equal(room.world[field],3)
  use(kind,{[field]:0})
  assert.equal(room.world[field],0)
 }
 for(const [kind,item] of Object.entries({fruit:'Orange',fridge:'Iced tea',microwave:'Warm lunch',toaster:'Toast',taps:'Sparkling water'})){
  use(kind)
  assert.equal(a.read().inventory[item],1)
  assert.ok(consumables[item])
 }
}
try{
 reachable()
 prints()
 chairs()
 decor()
 controls()
 propRegistry()
 windows()
 assert.ok(wire.every(s=>!s.includes('guest/')&&!s.includes(cookie)),'Private account key exposed')
 console.log('Passed persistence, ownership, stack safety, chair occupancy and collisions, prop edits, shared controls and kitchen items.')
}finally{
 disconnect()
 applyChairs({})
 Date.now=clock
}
