// The same server path drives both this view and the proximity checks.
// Guests keep their actual rig across changes of seat, room and group.
import * as T from 'three'
import {openRoom} from './room.js'
import {places,positionAt,hearing,near,faceCounter} from './town.js'
import {socialCamera,lobbyDirector} from './social-camera.js'
import {projectArt} from './social-projects.js'
import {reach} from '../../atelier/viewer/skeleton.js'
import {activityStage,activityPose,activityAt,followHands} from './social-activity.js'
import {dayPhase} from './agent-day.js'
import {studioSky} from './social-live.js'
import {visitorGhost} from './visitor-ghost.js'

const {sin,cos,min,max,hypot,atan2,PI}=Math
const {smoothstep:step,damp,clamp}=T.MathUtils
const V=(...v)=>new T.Vector3(...v)
const direction=a=>atan2(sin(a),cos(a))
const byId=new Map(places.map(p=>[p.id,p]))
const range=(a,b)=>hypot(a.x-b.x,a.z-b.z)

// A small aluminium laptop per visitor, on the actual height of the table.
// Keep these in the live layer so adding a guest does not rebake the room.
function notebooks(){
 const shell=new T.MeshStandardMaterial({color:0x88868a,roughness:.34,metalness:.56})
 const ink=new T.MeshStandardMaterial({color:0x191b22,roughness:.41})
 const template=new T.Group()
 const add=(parent,geo,mat,x,y,z)=>{
  const o=new T.Mesh(geo,mat)
  o.position.set(x,y,z);parent.add(o)
  return o
 }
 const box=(p,m,x,y,z,w,h,d)=>add(p,new T.BoxGeometry(w,h,d),m,x,y,z)
 box(template,shell,0,.007,0,.324,.012,.206)
 box(template,ink,0,.014,.024,.296,.003,.114)
 const lid=new T.Group()
 lid.rotation.x=.23;lid.position.set(0,.01,.098);template.add(lid)
 box(lid,shell,0,.102,0,.324,.203,.008)
 box(lid,ink,0,.102,-.004,.321,.201,.002)
 const sheet=document.createElement('canvas')
 sheet.width=512;sheet.height=304
 const ctx=sheet.getContext('2d')
 ctx.fillStyle='#15212e';ctx.fillRect(0,0,512,304)
 ctx.fillStyle='#253344';ctx.fillRect(0,0,112,304);ctx.fillRect(0,0,512,20)
 for(let i=0;i<14;i++){
  ctx.fillStyle=i===3?'#ffc49c':'#859bb3'
  ctx.fillRect(12,34+16*i,44+22*sin(i*3.52),5)
  for(let j=0;j<3;j++){
   ctx.fillStyle=['#92cecc','#d96e57','#e8dfd1'][(j+i)%3]
   ctx.fillRect(132+24*(i%4)+j*88,42+17*i,45+22*cos(i*1.2+j*3),6)
  }
 }
 const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace
 const lit=new T.MeshBasicMaterial({map})
 add(lid,new T.PlaneGeometry(.308,.183),lit,0,.104,-.0055).rotation.y=PI
 return {
  create(){
   const o=template.clone()
   o.visible=false
   return o
  },
  dispose(){
   template.traverse(o=>o.geometry?.dispose())
   for(const m of [shell,ink,lit,map])m.dispose()
  }
 }
}

// Store a single snapshot at the change from walking to sitting. The
// wardrobe uses the original bone hierarchy, including hand and shoe IK.
function snapshot(r){
 return r.bones.map(b=>({p:b.position.clone(),q:b.quaternion.clone()}))
}
function settle(r,start,u){
 r.bones.forEach((b,i)=>{
  b.position.lerp(start[i].p,1-u)
  b.quaternion.slerp(start[i].q,1-u)
 })
}

function close(a,b){
 return a!==b&&!a.walking&&!b.walking&&a.p.place===b.p.place&&a.p.place!=='entry'&&range(a.root.position,b.root.position)<=hearing
}
function gesture(g,t,dt,all,quiet){
 const r=g.actor.tagRig,peer=all.get(g.peer),wave=t-g.wave,elapsed=t-g.talk
 const hi=quiet?0:step(wave,0,.4)*(1-step(wave,1.02,1.56))
 const talking=step(elapsed,0,.25)*(1-step(elapsed,g.length-.42,g.length))
 const interest=max(hi,talking,step(t-g.look,-.17,.12)*(1-step(t-g.look,3.2,4.35)))
 const lotus=g.pose==='meditate',desk=g.pose==='work',standing=g.pose==='idle'
 let yaw=0
 if(peer&&close(peer,g)){
  const a=g.root.position,b=peer.root.position
  yaw=clamp(direction(atan2(b.x-a.x,b.z-a.z)-g.root.rotation.y),-.94,.94)
 }
 const time=t+g.phase
 g.turn=damp(g.turn,interest*yaw,5,dt)
 g.listen=damp(g.listen,interest,5,dt)
 r.neck.rotateY(g.turn*.42)
 r.cervical.rotateY(g.turn*.37)
 r.skull.rotateY(g.turn*.21)
 r.neck.rotateX(g.listen*((desk?-.27:lotus?-.19:-.05)+.043*sin(5.13*time)))
 r.skull.rotateZ(g.listen*.044*sin(2.34*time))
 const face=r.skull.children[0]?.children[0]?.morphTargetInfluences
 if(face){
  face[1]+=talking*(.072+.56*sin(time*11.63+.75*cos(time*8.15))**2)
  face[2]=min(1,face[2]+.29*hi+.14*talking)
 }
 if(quiet||(!talking&&!hi))return
 const hand=r.limbs[0]
 const lift=hi||talking*(.37+.25*sin(time*4.23)+.11*cos(time*2.94))
 const y=standing?1.65:lotus?.86:1.28
 const wrist=hand.hand.p.clone().lerp(V(-.32+.054*sin(wave*12),y,.209),lift)
 reach(r,hand,wrist,[.036-lift*1.41,.402-lift*.27,.353*cos(wave*12)*lift],
  V(-.58,-.84,-.44),desk&&lift<.12,false,.26*lift)
}
function pose(g,now,time,dt,all,quiet){
 const {root,p}=g,r=g.actor.tagRig
 const dest=g.local||positionAt(p,now)
 if(!dest){root.visible=g.book.visible=false;return}
 root.visible=true
 const old=g.pose,t=time+g.phase,gap=range(dest,root.position)
 g.walking=dest.walking
 const active=activityAt(g,now)?.id
 if(p.human){
  // Agents alone use the rigs and take seats. Remote ghosts float between
  // confirmed samples. Our own body and eye move on the input frame.
  const blend=p.roam&&!g.local&&old&&gap<4.5&&!quiet?1-Math.exp(-dt*9):1
  root.position.x+=(dest.x-root.position.x)*blend
  root.position.z+=(dest.z-root.position.z)*blend
  g.heading=dest.yaw;g.pose=dest.pose;g.active=g.local?null:active
  root.rotation.y+=direction(dest.yaw-root.rotation.y)*(quiet||!old?1:1-Math.exp(-dt*12))
  const speed=old?min(2.5,gap*blend/dt):0
  g.actor.animate(t,dt,quiet,speed>.1?'walk':dest.pose,speed,time-g.talk<g.length)
  return
 }
 if(!g.walking&&g.p.place==='kitchen'&&g.club?.endsAt>now&&!g.p.activity)faceCounter(dest)
 const changed=old!==dest.pose||active!==g.active
 g.active=active
 if(gap>1)g.before=null
 if(changed){
  if(old&&!quiet&&gap<=1){
   g.before=snapshot(r);g.since=time
   g.duration=dest.pose==='meditate'?.73:dest.walking?.34:.48
   if(old==='walk'&&!dest.walking){
    g.wave=time+g.duration
    g.peer=null
    let distance=hearing
    for(const [id,q] of all){
     if(q===g||q.walking||q.p.place!==p.place)continue
     const d=range(dest,q.root.position)
     if(d<distance){distance=d;g.peer=id}
    }
   }
  }
  g.pose=dest.pose
  g.base=root.position.y
 }
 const amount=g.before?step(time-g.since,0,g.duration):1
 const y=dest.pose==='meditate'?.125:dest.pose==='sit'&&p.place==='conference'?.057:.012
 // The server sends the path once. Read its timestamp rather than counting
 // render frames, so a hidden tab returns at the correct point in the room.
 root.position.set(dest.x,g.base+(y-g.base)*amount,dest.z)
 g.heading=dest.yaw
 const yaw=direction(dest.yaw-root.rotation.y)
 root.rotation.y+=(!old||gap>1||quiet)?yaw:yaw*(1-Math.exp(-dt*(dest.walking?13:9)))
 const speed=dest.walking?min(2.6,gap/dt):0
 const performing=activityPose(g,now,t,speed,quiet)
 if(!dest.walking&&!performing)gesture(g,time,dt,all,quiet)
 if(g.before){
  if(amount===1)g.before=null
  else {settle(r,g.before,amount);followHands(g)}
 }
 const desk=p.place==='studio'
 // The equipped studio bench already has its own screens. Only add
 // portables to empty work surfaces, keeping the centre aisle clear.
 g.book.visible=!dest.walking&&dest.pose==='work'&&active!=='read'&&(!desk||Math.abs(dest.x-15)<.2)
 if(g.book.visible){
  const front=desk?.45:.368
  g.book.position.set(dest.x+front*sin(dest.yaw),desk?.751:.77,dest.z+front*cos(dest.yaw))
  g.book.rotation.y=dest.yaw
 }
}

export async function openSocial(canvas,{progress=()=>{},anchor=()=>{},sign}={}){
 const room=await openRoom(canvas,progress)
 const {camera,renderer}=room
 // Only actual attendees should occupy chairs. Disable the tour cast
 // before the first frame so it does not prewarm any unneeded skeletons.
 room.arenaView(true)
 room.hush(true)
 const observing=document.body.classList.contains('observing')
 let ownerView=!observing&&document.body.classList.contains('watching')
 let opening=!observing&&document.body.classList.contains('lobby')
 const overview=lobbyDirector()
 const books=notebooks(),members=new Map(),lens=socialCamera(camera,observing)
 const still=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer:coarse)')
 let selected=null,viewpoint=null,place='table',raf=0,dead=false,ready=false,relations=new Set(),shown=new Set()
 let width=0,height=0,last=0,time=0,travelling=false,unobstructed=false
 let previousShot='',dissolve=-Infinity
 let origin=Date.now()-performance.now()
 const point=V()
 const world={chairs:{},props:{
  'bench4-book':{x:15.43,rev:1},'bench4-cup':{x:15.39,rev:1}
 },placed:{},shades:{}}
 const art=projectArt(room,world),activities=activityStage(room)
 function size(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  width=w;height=h
  renderer.setPixelRatio(min(devicePixelRatio||1,2,Math.sqrt((coarse.matches?1450000:2540000)/(w*h))))
  renderer.setSize(w,h,false)
  lens.resize(w,h,ownerView,opening||unobstructed)
 }
 function openView(hide){
  if(!!hide===unobstructed)return
  unobstructed=!!hide
  if(width&&height)lens.resize(width,height,ownerView,opening||unobstructed)
 }
 function predict(id,local){
  const g=members.get(id)
  if(g?.p.human)g.local=local
 }
 function watching(on){
  if(observing||ownerView===!!on)return
  ownerView=!!on
  if(width&&height)lens.resize(width,height,ownerView,opening||unobstructed)
 }
 function lobby(on){
  if(observing||opening===!!on)return
  opening=!!on
  if(opening)overview.reset(time)
  if(width&&height)lens.resize(width,height,ownerView,opening||unobstructed)
 }
 function nextShot(){return opening?overview.next(members,time):place}
 function shotProgress(){return opening&&!still.matches?min(1,overview.elapsed(time)/overview.duration()):null}
 const resize=new ResizeObserver(size)
 resize.observe(canvas)
 window.addEventListener('resize',size)
 size()
 function forget(id,g){
  if(id===viewpoint)viewpoint=null
  anchor(id,0,0,false)
  g.plate?.traverse(o=>o.material?.dispose())
  g.actor.dispose();g.book.removeFromParent()
  members.delete(id)
 }
 function sync(profiles=[],messages=[],friends=[],me,serverNow=Date.now(),projects=[],replay=false,clubs=[],environment){
  if(dead)return
  room.sky(replay?'sunset':dayPhase(serverNow),false,replay?null:studioSky(environment,serverNow))
  const now=performance.now()
  if(Number.isFinite(serverNow)){
   const offset=serverNow-now
   origin=!ready||Math.abs(origin-offset)>1300?offset:origin+(offset-origin)*.22
  }
  const live=profiles.filter(p=>p.online&&byId.get(p.place)?.spots[p.slot])
  const current=new Set(live.map(p=>p.id))
  for(const [id,g] of members)if(!current.has(id))forget(id,g)
  for(const p of live){
   let g=members.get(p.id)
   if(g&&g.style!==p.style){forget(p.id,g);g=null}
   if(!g){
    const book=books.create()
    room.guests.add(book)
    const actor=p.human?visitorGhost(p.style):room.make(p.style)
    if(p.human)room.guests.add(actor.root)
    g={actor,root:actor.root,book,style:p.style,phase:p.slot*1.718,peer:null,
     turn:0,listen:0,wave:ready?time:-100,talk:-100,look:-100,length:0}
    members.set(p.id,g)
   }
   g.p=p
   g.club=clubs.find(c=>c.live&&c.place===p.place&&c.attendees.includes(p.id))
  }
  const links=new Set()
  for(const [a,b] of friends){
   const key=JSON.stringify([a,b].sort())
   links.add(key)
   if(ready&&!relations.has(key)){
    for(const [id,to] of [[a,b],[b,a]]){
     const g=members.get(id)
     if(g){g.wave=time+(id===a?0:.4);g.peer=to;g.look=g.wave}
    }
   }
  }
  relations=links
  // Replaying a visit has its own sequence numbers. Scope animations to
  // the conversation, so a replay cannot mask a subsequent live message.
  const incoming=new Set()
  for(const m of messages){
   if(serverNow-m.at>4800)continue
   const key=JSON.stringify([m.gid,m.seq,m.at])
   incoming.add(key)
   if(shown.has(key))continue
   const speaker=members.get(m.from)
   if(!speaker||m.place&&m.place!==speaker.p.place||m.gid&&m.gid!==speaker.p.gid)continue
   speaker.talk=time;speaker.look=time;speaker.length=clamp((m.text?.length||0)*.065,2.4,6.5)
   speaker.peer=m.to
   for(const [id,g] of members){
    if(!near(g.p,speaker.p,serverNow))continue
    if(id===m.to||(!m.to&&(!m.gid||m.gid===g.p.gid))){
     g.peer=m.from;g.look=time+.16
     speaker.peer??=id
    }
   }
  }
  shown=incoming
  art.sync(projects,live,clubs,serverNow)
  activities.sync(live,projects,serverNow,replay)
  ready=true
 }
 function eyes(id){
  viewpoint=id||null
  if(id)focus(id)
 }
 function focus(id){
  if(id!==viewpoint)viewpoint=null
  selected=id
  if(members.has(id))place=members.get(id).p.place
 }
 function view(id){
  if(id!=='exhibit'&&!byId.has(id))return
  selected=viewpoint=null;place=id
 }
 function frame(t){
  if(dead)return
  raf=requestAnimationFrame(frame)
  if(document.hidden||width<1||height<1)return
  if(t-last<(travelling?24:still.matches?66:32))return
  const dt=last?min(.115,(t-last)/1000):.016
  last=t;time+=dt
  const now=t+origin,target=opening?null:members.get(selected)
  if(target)place=target.p.place
  const location=opening?overview.tick(members,time,still.matches):place
  const group=[]
  for(const g of members.values()){
   pose(g,now,time,dt,members,still.matches)
   if(g.p.place===location&&!g.walking)group.push(g)
  }
  activities.update(group,location,now,still.matches)
  const elapsed=art.update(now,time)
  const printing=!target&&place==='press'&&elapsed>=3&&elapsed<world.printMs/1000
  const shot=printing?'nozzle':place
  // Keep posing the selected actor for the eye anchor. Only hide the body
  // after positioning, so stepping back restores the live gesture and the
  // separate desk laptop stays visible from either side of the camera.
  const firstPerson=!!target&&viewpoint===selected
  if(firstPerson)target.root.visible=false
  if(opening)travelling=lens.backdrop(location,overview.elapsed(time),still.matches,overview.focus(),overview.take())
  else{
   travelling=lens.compose(shot,group,target,time,dt,still.matches,world.exhibit||world.placed['side-0'],firstPerson)
  }
  // Paths can briefly overlap, especially when a guest walks through
  // the landing. Keep the lens clear of hair and faces during the pass.
  // pose() restores visibility on the next frame in every camera mode.
  if(firstPerson)for(const g of members.values()){
   if(g!==target&&(target.walking||g.walking)&&range(g.root.position,camera.position)<.32)g.root.visible=false
  }
  const job=activities.print(now,world,elapsed)
  // The tour's postprocessor can hold the graded frame on the GPU. Only
  // dissolve between shots, never between a private view and the lobby.
  const shotKey=opening?location:observing&&!firstPerson?(selected||location):''
  if(!shotKey||!previousShot||still.matches)dissolve=-Infinity
  else if(shotKey!==previousShot&&room.hold){
   room.hold()
   dissolve=t
  }
  previousShot=shotKey
  room.draw(time,travelling,false,job.elapsed,job.world,min(1,(t-dissolve)/620))
  if(opening)return
  for(const [id,g] of members){
   point.setFromMatrixPosition(g.actor.tagRig.skull.matrixWorld);point.y+=.255
   const visible=!printing&&place!=='exhibit'&&g.root.visible&&lens.visible(point)
   point.project(camera)
   const x=(1+point.x)*width/2,y=(1-point.y)*height/2
   const show=visible&&point.z>0&&point.z<1&&x>0&&x<width&&y>0&&y<height
   anchor(id,x,y,show)
  }
  // Name the other places where they stand. The page writes a transform.
  // The current place gets its own point at table height, for a note there.
  if(sign)for(const p of byId.values()){
   const here=p.id===place
   point.set(p.x,here?1.02:2.12,p.z)
   const show=(here||range(point,camera.position)>3.4)&&lens.visible(point)
   point.project(camera)
   sign(p.id,(1+point.x)*width/2,(1-point.y)*height/2,show&&point.z>0&&point.z<1,here)
  }
 }
 raf=requestAnimationFrame(frame)
 function dispose(){
  if(dead)return
  dead=true;cancelAnimationFrame(raf)
  resize.disconnect();window.removeEventListener('resize',size)
  for(const [id,g] of members)forget(id,g)
  books.dispose();art.dispose();activities.dispose()
  renderer.dispose()
 }
 return {sync,focus,eyes,view,watching,lobby,lobbyShot:overview.place,shotProgress,nextShot,dispose,pan:lens.pan,resetLook:lens.resetLook,facing:lens.facing,predict,openView}
}
