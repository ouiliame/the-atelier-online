// Check the actual floor and lens math without loading a WebGL renderer.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {places,planTrip,positionAt} from '../viewer/game/town.js'

const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='three')return {shortCircuit:true,url:new URL('../atelier/viewer/node_modules/three/build/three.module.js',import.meta.url).href}
 return next(id,ctx)
}})
const {socialCamera,lobbyDirector}=await import('../viewer/game/social-camera.js')
const {Vector3,PerspectiveCamera}=await import('three')
hooks.deregister()

const [landing,...rooms]=places
function guest(id,slot,t=0,trip=null){
 const p={id:'visitor-'+slot,place:id,slot,trip},a=positionAt(p,t)
 return {p,walking:a.walking,pose:a.pose,heading:a.yaw,
  root:{position:new Vector3(a.x,0,a.z),rotation:{y:a.yaw}}}
}
// The opening shot gets a full interval even with guests already present.
// The next shot prioritizes people at an activity, never a reserved seat.
const director=lobbyDirector(),participant=guest('tea',2)
participant.active='meditate'
const members=new Map([[1,guest('studio',0)],[2,participant],[3,{...guest('studio',1),walking:true}]])
assert.equal(director.duration(),6)
assert.equal(director.tick(members,5,false),'salon')
assert.equal(director.tick(members,6,false),'tea')
assert.equal(director.duration(),14)
assert.equal(director.take(),0)
const locked=director.focus().slice()
participant.root.position.set(0,0,0)
members.delete(2)
assert.equal(director.tick(members,19,false),'tea')
assert.deepEqual(director.focus(),locked)
assert.equal(director.tick(members,52,true),'tea')
assert.equal(director.next(members,53),'studio')
members.clear()
director.reset(54)
assert(!director.focus())
const tour=new Set([director.place()])
for(let i=1;i<places.length;i++)tour.add(director.next(members,54+i))
assert.deepEqual([...tour].sort(),places.map(p=>p.id).sort())

const solo=new Map([[1,guest('tea',1)]])
assert.equal(director.next(solo,65),'tea')
assert.equal(director.take(),1)
director.reset(66)
assert.equal(director.next(solo,67),'tea')
assert.equal(director.take(),0)

globalThis.document={getElementById:()=>({getBoundingClientRect:()=>({left:912,width:380})})}
for(const [w,h] of [[390,844],[320,568],[1440,900],[844,390]]){
 const camera=new PerspectiveCamera(54,1,.035,15500)
 const lens=socialCamera(camera)
 lens.resize(w,h)
 const normal={...camera.view}
 lens.resize(w,h,true)
 assert.equal(camera.view.offsetX,0)
 assert.equal(camera.view.offsetY,(Math.min(h<500?86:w<760?170:140,h*.31)-Math.min(90,h*.15))/2)
 const agent={root:{position:new Vector3(),rotation:{}},p:{id:'visitor'}}
 function frame(place,slot,t=0,trip=null){
  agent.p={id:'visitor',place,slot,trip}
  const a=positionAt(agent.p,t)
  agent.root.position.set(a.x,0,a.z)
  agent.heading=agent.root.rotation.y=a.yaw
  agent.pose=a.pose
  agent.walking=a.walking
  lens.compose(place,[agent],agent,t/1000,.04,false,null,true)
  assert(camera.matrixWorld.elements.every(Number.isFinite))
  assert(camera.fov>0&&camera.fov<=112)
  assert(Math.hypot(camera.position.x-a.x,camera.position.z-a.z)<.15)
 }
 // Returning to a tab after a missed trip should immediately give the
 // current view, even when the same person was sitting across the floor.
 for(const [slot,spot] of landing.spots.entries()){
  frame('tea',0)
  frame(landing.id,slot)
  const dir=camera.getWorldDirection(new Vector3())
  assert(Math.abs(Math.atan2(dir.x,dir.z)-spot.yaw)<.95,'Looking over shoulder at landing '+slot)
  assert(lens.visible(camera.position.clone().addScaledVector(dir,3.8)),'Obstructed landing '+slot)
  assert(camera.position.y>1.5)
 }
 for(const room of rooms){
  const trip=planTrip({place:landing.id,slot:0},room.id,0,0)
  for(let t=0;t<trip.end+500;t+=40){
   const prior=camera.position.clone()
   frame(room.id,0,t,trip)
   if(t)assert(camera.position.distanceTo(prior)<.35,room.id+' jump at '+t)
  }
  lens.resize(w,h,true)
  for(let t=0;t<trip.end;t+=40){
   const actor=guest(room.id,0,t,trip)
   lens.compose(room.id,[],actor,t/1000,.04,false,null,false)
   const head=actor.root.position.clone();head.y=1.7
   assert(lens.visible(head),room.id+' blocked at '+t)
   head.project(camera)
   assert(Math.abs(head.x)<.8&&head.y<.84&&head.y>-.65,room.id+' lost its subject at '+t)
  }
 }
 for(const room of places){
  const group=room.spots.map((_,slot)=>guest(room.id,slot))
  for(const subject of group){
   lens.compose(room.id,group,subject,1,.04,true)
   const head=subject.root.position.clone(),feet=head.clone()
   head.y={idle:1.84,work:1.47,sit:1.47,meditate:1.09}[subject.pose]
   assert(lens.visible(head),room.id+' blocked at '+subject.p.slot)
   head.project(camera);feet.project(camera)
   assert(Math.abs(head.x)<.85&&head.y<.84&&feet.y>-.68,room.id+' outside HUD at '+subject.p.slot)
  }
 }
 lens.resize(w,h,false,true)
 assert(!lens.backdrop('salon',0,true))
 const first=camera.position.clone()
 assert(!lens.backdrop('salon',8,true))
 assert.deepEqual(first,camera.position)
 assert(lens.backdrop('salon',5,false))
 assert(camera.position.distanceTo(first)>.17)
 assert(!lens.backdrop('salon',11,false))
 for(const room of places){
  for(const [slot,seat] of room.spots.entries()){
   const focus=[seat.x,seat.pose==='idle'?1.51:seat.pose==='meditate'?.81:1.18,seat.z]
   const views=[]
   for(const take of [0,1]){
    let previous=null
    for(let t=0;t<14;t+=.25){
     lens.backdrop(room.id,t,false,focus,take)
     const point=new Vector3(...focus),label=room.id+' seat '+slot+' take '+take+' at '+t
     assert(lens.visible(point),label+' blocked by wall or pillar')
     assert(camera.position.distanceTo(point)>1.5,label+' crowding agent')
     if(!t)views.push(camera.position.clone())
     if(previous)assert(previous.distanceTo(camera.position)<.14,label+' camera jump')
     previous=camera.position.clone()
     if(room.id==='tea'&&take===1){
      // The canopy crosses the lounge above the cushions.
      assert(camera.position.y<3.12,label+' inside the canopy')
      assert(camera.getWorldDirection(new Vector3()).y<-.88,label+' lost the overhead')
     }
     point.project(camera)
     assert(w/h<.98?point.y>.59:Math.abs(point.x)>.51,label+' hidden by menu')
     assert(Math.abs(point.x)<.8&&Math.abs(point.y)<.8,label+' outside frame')
    }
   }
   assert(views[0].distanceTo(views[1])>1,room.id+' repeated angle')
  }
 }
 lens.resize(w,h,false)
 assert.deepEqual(camera.view,normal)
 const broadcast=socialCamera(camera,true)
 broadcast.resize(w,h)
 const full={...camera.view}
 broadcast.resize(w,h,true)
 assert.deepEqual(camera.view,full)
}
// Drive our own ghost. Observers and owners continue to use the film
// camera above, even when they are following a visiting human.
for(const [w,h] of [[2560,1234],[390,844]]){
 const camera=new PerspectiveCamera(54,1,.035,15500),lens=socialCamera(camera)
 const g=guest(landing.id,0)
 g.p.human=true
 const frame=(first=false,still=false)=>lens.compose('entry',[g],g,0,1/60,still,null,first,true)
 lens.resize(w,h,false,true)
 frame()
 assert(camera.position.y>2.4)
 const head=g.root.position.clone().setY(1.55)
 assert(lens.visible(head)&&camera.position.distanceTo(head)>2.5)
 assert(Math.abs(head.clone().project(camera).y)<.6)
 for(const first of [false,true]){
  frame(first)
  const {fov}=camera,initial=lens.facing()
  const touch=w<760
  lens.pan(160,-10,touch)
  frame(first)
  const drag=lens.facing()-initial
  assert(drag>.2&&drag<(touch?.55:.3),'Over-sensitive drag')
  assert.equal(lens.changed(),false)
  const yaw=lens.facing(),dir=camera.getWorldDirection(new Vector3())
  // No spin after the last drag event. Pose updates and panel resizes
  // must not cause a recenter, fisheye effect or first-person head bob.
  g.heading=-2.4
  g.p.roam={}
  lens.resize(w,h)
  for(let i=0;i<60;i++){
   frame(first,i>30)
   assert.equal(lens.facing(),yaw)
   assert(camera.getWorldDirection(new Vector3()).distanceTo(dir)<1e-6)
   assert.equal(camera.fov,fov)
   if(first)assert.equal(camera.position.y,1.55)
  }
  assert(fov<=72)
  frame(!first)
  assert.equal(lens.facing(),yaw,'Switching views lost heading')
 }
 lens.compose('entry',[g],g,0,.016,false,null,false,false)
 assert.equal(lens.facing(),null,'An observer cannot steer another ghost')
}

// Exercise the whole route, especially the pillars by the kitchen. A
// binary line-of-sight boom can retract by over two metres in one frame.
for(const room of rooms){
 const camera=new PerspectiveCamera(54,1,.035,15500),lens=socialCamera(camera)
 lens.resize(2560,1234,false,true)
 const trip=planTrip({place:landing.id,slot:0},room.id,0,0)
 const frame=g=>{
  g.p.human=true
  lens.compose(g.p.place,[g],g,0,1/60,false,null,false,true)
 }
 frame(guest('entry',0))
 for(let t=0;t<trip.end;t+=1000/60){
  const prior=camera.position.clone(),g=guest(room.id,0,t,trip)
  frame(g)
  assert(camera.position.distanceTo(prior)<.22,room.id+' orbit jump at '+t)
  assert(lens.visible(g.root.position.clone().setY(1.55)),room.id+' ghost behind wall at '+t)
 }
 const g=guest(room.id,0,100,trip)
 frame(g)
 lens.pan(30,3)
 const manual=lens.facing()
 frame(guest(room.id,0,trip.end-100,trip))
 assert.equal(lens.facing(),manual,'Auto route overrode a manual turn')
}
console.log('Camera checks passed for ghost orbit, first person, drag, both lobby takes, live shot selection, reduced motion, walks, all seats, resumed visits and full-window framing.')
