// No network or renderer. Use the real studio furniture and shared movement
// model for every seat-to-seat route, including both directions of travel.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
import {clear,move,seats,spots,spawns,conference} from '../viewer/game/floor.js'
import {places,byPlace,near,hearing,positionAt,planTrip,planShift} from '../viewer/game/town.js'
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const same=(a,b)=>dist(a,b)<1e-6
const clock=1800000000000
const all=places.flatMap(site=>site.spots.map((spot,slot)=>({place:site.id,slot,spot})))
const names={conference:seats.filter(s=>s.label==='Conference chair'),entry:spawns,table:seats,studio:seats,salon:seats,tea:spots.filter(s=>s.kind==='tea')}
const label=p=>p.place+'['+p.slot+']'
// Cross-check the measured pivots used by the human avatar animations.
// These positions are inside the stationary machine operator colliders.
const operators={music:{x:13.62,z:-4.18,yaw:0,pose:'sit'},art:{x:9.17,z:-4.82,yaw:-.57,pose:'idle'}}
for(const [place,pivot] of Object.entries(operators)){
 const spot=byPlace.get(place).spots[0]
 assert.ok(same(spot,pivot)&&spot.yaw===pivot.yaw&&spot.pose===pivot.pose)
}
for(const [kind,place,slot] of [['coffee','kitchen',0],['snacks','kitchen',1],['fruit','kitchen',2],['sink','kitchen',3],['sound','music',1]]){
 const anchor=spots.find(s=>s.kind===kind),spot=byPlace.get(place).spots[slot]
 assert.ok(dist(anchor,spot)<.13&&Math.cos(anchor.yaw-spot.yaw)>.98,kind+' is out of reach')
}
let trips=0,shifts=0
assert.equal(byPlace.size,places.length)
for(const a of all){
 const {spot}=a,here=positionAt(a,clock)
 if(names[a.place])assert.ok(names[a.place].some(s=>same(s,spot)),label(a)+' lost its real floor anchor')
 assert.ok(same(spot,here)&&!here.walking&&here.pose===spot.pose&&here.yaw===spot.yaw)
 assert.ok(clear(spot.door.x,spot.door.z),label(a)+' needs a clear approach')
 if(!same(spot,spot.door)){
  const pivot=operators[a.place]
  const reserved=seats.some(s=>same(s,spot))||pivot&&same(pivot,spot)
  assert.ok(reserved&&dist(spot,spot.door)<=.81,'Only short chair or operator approaches can leave the walking grid')
 }
 assert.ok(!near(a,a,clock))
 assert.equal(planShift(a,a.slot,clock),null)
 for(const b of all){
  if(a===b)continue
  const desc=label(a)+' → '+label(b)
  assert.ok(dist(spot,b.spot)>.49,desc+' shared a seat')
  const local=a.place===b.place
  if(local){
   assert.ok(a.place==='entry'||dist(spot,b.spot)<=hearing,desc+' outside the group')
   assert.equal(near(a,b,clock),a.place!=='entry',desc)
   assert.equal(planTrip(a,b.place,b.slot,clock),null)
  }else assert.ok(!near(a,b,clock),desc)
  const trip=local?planShift(a,b.slot,clock):planTrip(a,b.place,b.slot,clock)
  assert.ok(trip,desc+' unreachable')
  const {path,start,end}=trip,walker={place:b.place,slot:b.slot,trip}
  assert.ok(start===clock&&end>start&&trip.from===a.place&&trip.slot===a.slot,desc)
  assert.ok(same(path[0],spot)&&same(path.at(-1),b.spot),desc)
  if(!local&&(a.place==='conference'||b.place==='conference')){
   const {door}=conference
   const crossings=path.slice(1).flatMap((v,j)=>{
    const u=path[j]
    if((v.z>door.z)===(u.z>door.z))return []
    const x=u.x+(v.x-u.x)*(door.z-u.z)/(v.z-u.z)
    return x<4.52?[x]:[]
   })
   assert.equal(crossings.length,1,desc+' must cross the conference threshold exactly once')
   assert.ok(Math.abs(crossings[0]-door.x)<door.width/2-.25,desc+' must pass between the jambs')
  }
  const begin=same(spot,spot.door)?0:1
  const finish=path.length-(same(b.spot,b.spot.door)?1:2)
  assert.ok(same(path[begin],spot.door)&&same(path[finish],b.spot.door),desc)
  for(let i=begin;i<finish;i++){
   const u=path[i],v=path[i+1],dx=v.x-u.x,dz=v.z-u.z
   assert.ok(same(move(u.x,u.z,dx,dz),v),desc+' motion correction at '+i)
   // A narrow graze can occur between the movement model's substeps.
   const n=Math.ceil(dist(u,v)/.009)
   for(let j=0;j<=n;j++){
    if(!clear(u.x+j*dx/n,u.z+j*dz/n))assert.fail(desc+' clips furniture along segment '+i)
   }
  }
  const at=t=>positionAt(walker,t),total=path.slice(1).reduce((sum,v,i)=>sum+dist(path[i],v),0)
  if(local&&['kitchen','art','music','conference'].includes(a.place)){
   const others=byPlace.get(a.place).spots.filter(s=>s!==spot&&s!==b.spot)
   for(let t=start;t<end;t+=10)for(const other of others)
    assert.ok(dist(at(t),other)>.41,desc+' crosses another operator')
  }
  const first=at(start),last=at(end)
  assert.ok(first.walking&&same(first,spot)&&same(last,b.spot)&&!last.walking,desc)
  assert.deepEqual(last,positionAt(b,end))
  assert.equal(planTrip(walker,a.place,a.slot,end-1),null)
  const listener={place:b.place,slot:b.slot===0?1:0}
  for(const t of [start,(start+end)/2,end-1]){
   assert.ok(at(t).walking&&!near(walker,listener,t)&&!near(listener,walker,t),desc+' heard while walking')
  }
  assert.equal(near(walker,listener,end),b.place!=='entry',desc)
  let walked=0
  for(let i=1;i<path.length;i++){
   const u=path[i-1],v=path[i],step=dist(u,v)
   const pos=at(start+(end-start)*(walked+step/2)/total)
   assert.ok(step>0&&Number.isFinite(pos.yaw)&&same(pos,{x:(u.x+v.x)/2,z:(u.z+v.z)/2}),desc+' off path at '+i)
   walked+=step
  }
  if(local)shifts++
  else trips++
 }
}
assert.equal(trips,all.length**2-places.reduce((sum,p)=>sum+p.spots.length**2,0))
assert.equal(trips+shifts,all.length*(all.length-1))
console.log('Passed '+trips+' routes and '+shifts+' station changes across '+all.length+' places to sit or stand, floor clearance, interpolation, hearing and exact arrival.')

// Local fixture, using the real vote and slot assignment code. The participants
// are intentionally not stored in seat order. Existing reservations must hold.
const hooks=registerHooks({resolve(name,ctx,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx}}'}
 return next(name,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
async function tableWalk(order,reserved=[]){
 const now=Date.now(),rows=new Map(),keys=[]
 for(const [i,slot] of [...order,...reserved].entries()){
  const id=i.toString().padStart(24,'0'),key=(i+1).toString().padStart(64,'0')
  const owner=createHash('sha256').update(key).digest('hex')
  const p={id,slot,owner,links:[],place:i<order.length?'table':'press',agent:{expires:now+90000},touched:now,lastSeen:now}
  rows.set('member/'+id,p)
  keys.push(key)
 }
 const storage={kv:{list:()=>structuredClone(rows),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},transactionSync:fn=>fn(),setAlarm(){}}
 const room=new SocialRoom({storage,waitUntil(){}})
 for(let i=0;i<order.length;i++){
  const r=await room.fetch(new Request('http://localhost/api/rooms/atelier/walk',{
   method:'POST',headers:{Authorization:'Bearer '+keys[i]},body:JSON.stringify({place:'press',together:true})
  }))
  assert.equal(r.status,200)
  assert.equal(!!(await r.json()).pending,i+1<order.length)
 }
 const people=[...rows.entries()].filter(([k])=>k.startsWith('member/')).map(([,p])=>p)
 assert.equal(new Set(people.map(p=>p.slot)).size,people.length)
 const walkers=people.slice(0,order.length)
 assert.deepEqual(walkers.map(p=>p.trip.slot),order)
 assert.deepEqual(people.slice(order.length).map(p=>p.slot),reserved)
 assert.ok(walkers.every(p=>p.place==='press'&&p.trip.start===walkers[0].trip.start))
 const end=Math.max(...walkers.map(p=>p.trip.end))
 let closest=Infinity
 for(let t=walkers[0].trip.start;t<=end+10;t+=10){
  const points=people.map(p=>positionAt(p,t))
  for(const [i,p] of points.entries())for(const q of points.slice(i+1))closest=Math.min(closest,dist(p,q))
 }
 return {closest,destinations:walkers.map(p=>p.slot)}
}
const rehearsal=await tableWalk([0,2,1])
assert.ok(rehearsal.closest>=.5,'Rehearsal walkers collide')
assert.deepEqual((await tableWalk([0,1,2])).destinations,[0,2,1].map(i=>rehearsal.destinations[i]))
for(let n=2;n<=Math.min(byPlace.get('press').capacity,byPlace.get('table').capacity);n++){
 const order=Array.from({length:n},(_,i)=>i)
 assert.ok((await tableWalk(order)).closest>=.5,'Crossing paths for '+n+' guests leaving the table')
}
await tableWalk([0,2,1],[1,3])
console.log('Passed group vote, unique reservations and identity. Table [0,2,1] → press ['+rehearsal.destinations+'] with '+rehearsal.closest.toFixed(3)+' m minimum separation.')

// A visitor can see the whiteboard, hear their table and join a meeting
// late, but the kitchen stays outside the conversation and participation.
{
 const {act,observe,finishActivities}=await import('./lived-world.js')
 const guest=(id,slot,place='conference')=>({id,name:id,slot,place,links:[]})
 const a=guest('host',0),b=guest('late',1),c=guest('outside',0,'kitchen')
 const s={profiles:[a,b,c],effects:{},clubs:[]}
 const site=byPlace.get('conference')
 assert.equal(site.kind,'plan')
 assert.equal(site.prompts.length,3)
 assert.equal(site.capacity,4)
 assert.ok(!act(s,c,'meet',clock,'visit').ok)
 const start=act(s,a,'meet',clock,'visit').activity
 assert.deepEqual(start.target,{x:conference.board.x,z:conference.board.z})
 const before=observe(s,b,clock+19999)
 assert.equal(before.body.posture,'seated')
 assert.equal(before.actions.find(i=>i.id==='meet').joining,true)
 assert.deepEqual(before.neighbors.map(p=>p.id),[a.id])
 const joined=act(s,b,'meet',clock+20000,'visit').activity
 assert.equal(joined.end,start.end)
 assert.equal(joined.start,start.start)
 assert.deepEqual(joined.members,[a.id,b.id])
 finishActivities(s,start.end,()=>true)
 assert.equal(a.lastMoment.duration,60)
 assert.equal(b.lastMoment.duration,40)
 assert.ok(a.xp.planning>0&&b.xp.planning>0&&!c.xp)
 s.clubs=[{name:'Kitchen table',place:'kitchen',activity:'cake',endsAt:start.end+30000,since:{[c.id]:start.end}}]
 const dessert=observe(s,c,start.end).objects.find(o=>o.id==='cake')
 assert.equal(dessert.direction,'ahead')
 assert.equal(observe(s,c,start.end+30000).objects.some(o=>o.id==='cake'),false)
 console.log('Passed the shared conference clock, local planning XP, and the kitchen serving window.')
}
