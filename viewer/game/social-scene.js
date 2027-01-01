// The same server path drives both this view and the proximity checks.
// Guests keep their actual rig across changes of seat, room and group.
import * as T from 'three'
import {openRoom} from './room.js'
import {graphicsQuality,normalizeGraphics} from './graphics-quality.js'
import {places,positionAt,hearing,conversationRange,near,faceCounter} from './town.js'
import {socialCamera,journalCamera,lobbyDirector} from './social-camera.js'
import {forProjector} from './live-show.js'
import {projectArt} from './social-projects.js'
import {reach,aim,held,v3} from '../../atelier/viewer/skeleton.js'
import {activityStage,activityPose,activityAt,followHands} from './social-activity.js'
import {dayPhase} from './agent-day.js'
import {studioSky} from './social-live.js'
import {visitorGhost} from './visitor-ghost.js'
import {craftedStage,anchors,benches} from './crafted.js'
import {pickWorld} from './pick-world.js'
import {home,furnishings} from './furnishings.js'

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
 return a!==b&&!a.walking&&!b.walking&&a.p.place===b.p.place&&a.p.place!=='entry'&&range(a.root.position,b.root.position)<=(a.p.gid&&a.p.gid===b.p.gid?conversationRange:hearing)
}
const chance=(slot,seed)=>{const x=sin(slot*127.1+seed*311.7)*43758.5453;return x-Math.floor(x)}
const eyeLine={idle:1.6,work:1.22,sit:1.22,meditate:.78}
// Without a conversation, notice whoever is closest every now and then.
function neighbour(g,all){
 let best=null,d=hearing
 for(const q of all.values())if(close(q,g)){
  const gap=range(g.root.position,q.root.position)
  if(gap<d){d=gap;best=q}
 }
 return best
}
// Where a hand goes while its owner speaks, waves, or touches their heart.
function move(r,m,x,y,z,turn,amount,desk){
 const wrist=v3(x,y,z).lerp(m.hand.p,1-amount)
 reach(r,m,wrist,held(m).slerp(turn,amount),v3(m.s*.58,-.9,-.4),desk&&amount<.12,false,.24*amount)
}
// Everything a person does because of somebody else. While their hands are
// busy with an activity, only the face and the turn of the head answer.
function gesture(g,t,dt,all,quiet,busy=false,watching=false){
 const r=g.actor.tagRig,time=t+g.phase,wave=t-g.wave,elapsed=t-g.talk
 const lotus=g.pose==='meditate',desk=g.pose==='work',standing=g.pose==='idle'
 const talking=step(elapsed,0,.25)*(1-step(elapsed,g.length-.42,g.length))
 // Friends wave for longer, then rest the hand on the heart.
 const length=g.warm?2.15:1.5
 const hi=step(wave,0,.42)*(1-step(wave,length-.35,length+.3))
 const heart=g.warm&&!quiet?step(wave,length-.3,length+.4)*(1-step(wave,4.1,5)):0
 let peer=all.get(g.peer),interest=0
 if(peer&&close(peer,g)){
  const said=t-peer.talk<peer.length+.7?peer.length+.6:3.2
  interest=max(hi,heart,talking,step(t-g.look,-.17,.2)*(1-step(t-g.look,said,said+1.2)))
 }
 if(!watching&&interest<.02){
  const slot=Math.floor(time/5.3),u=time/5.3-slot
  peer=neighbour(g,all)
  if(peer&&chance(slot,g.phase+3)<(desk?.2:.55))interest=.8*step(u,.05,.16)*(1-step(u,.72,.86))
 }
 let yaw=0,pitch=0
 if(peer){
  const a=g.root.position,b=peer.root.position
  yaw=clamp(direction(atan2(b.x-a.x,b.z-a.z)-g.root.rotation.y),-1.42,1.42)
  pitch=atan2(eyeLine[g.pose]-(eyeLine[peer.pose]||1.5),max(.5,range(a,b)))
 }
 if(watching&&!busy&&interest<.02){
  const a=g.root.position
  yaw=clamp(direction(atan2(33.43-a.x,-3.15-a.z)-g.root.rotation.y),-1,1)
  pitch=-.22
  interest=.88
 }
 const goal=interest*yaw
 g.turn=quiet?goal:damp(g.turn,goal,5,dt)
 g.listen=quiet?interest:damp(g.listen,interest,5,dt)
 // A standing body follows part of the way. Hands on a keyboard stay put.
 const free=standing&&!busy?1:0,head=(busy?.55:1)-.24*free
 r.spine.rotateY(g.turn*.1*free);r.ribs.rotateY(g.turn*.14*free)
 const neck=clamp(g.turn*head,-1.02,1.02)
 r.neck.rotateY(neck*.42)
 r.cervical.rotateY(neck*.37)
 r.skull.rotateY(neck*.21)
 // Agree in short runs of two nods with a pause, never on a metronome.
 const beat=Math.floor(time/2.7),u=(time/2.7-beat)/.46
 const nods=quiet||talking>.1||u>1||chance(beat,g.phase)<.38?0:sin(PI*u)*(.5-.5*cos(4*PI*u))
 const emphasis=quiet?0:talking*(.05*sin(time*3.1)+.034*sin(time*5.3))
 r.neck.rotateX(g.listen*((desk?-.3:lotus?-.1:0)+pitch*.8+.12*nods)+emphasis)
 r.skull.rotateZ(g.listen*(quiet?.03:.075*Math.tanh(3*sin(.61*time))))
 const face=r.skull.children[0]?.children[0]?.morphTargetInfluences
 if(face){
  face[1]+=quiet?.12*talking:talking*(.072+.56*sin(time*11.63+.75*cos(time*8.15))**2)
  face[2]=min(1,face[2]+.34*max(hi,heart)+(g.warm?.3*max(hi,heart):0)+.14*talking+.13*g.listen)
  face[3]+=.5*hi+.22*nods+.25*talking*max(0,sin(time*2.3))
 }
 if(r.eyes&&peer){
  // The eyes arrive before the head does, then rest on the other person.
  r.eyes.x+=(clamp((goal-neck-g.turn*.24*free)*9,-3.3,3.3)+.18*r.eyes.x-r.eyes.x)*g.listen
  r.eyes.y+=(.18*r.eyes.y-r.eyes.y)*g.listen
 }
 if(quiet||busy)return
 const [right,left]=r.limbs,h=r.h
 const shoulder=standing?1.42*h:lotus?.64:1.08
 if(hi>.01){
  // Elbow low, palm to the friend, hand rocking from the forearm.
  const rock=sin(wave*(g.warm?10.4:11.6)),lift=g.warm?.1:.03
  const a=.5*g.turn,c=cos(a),s=sin(a)
  move(r,right,-.41*c-.05*rock+.15*s,shoulder+lift,.41*s*.6+.24*c,aim(-.1-.42*rock,1,.06,s,0,c),hi,desk)
  // A palm held half open. Fully upturned it wrings the wrist.
  if(g.warm&&!desk)move(r,left,.35,shoulder-.33,.29,aim(.55,-.02,.8,-.74,.5,.42),.85*hi,desk)
 }
 if(heart>.01){
  move(r,right,.03,shoulder-.13,.185,aim(.93,.32,.1,0,-.1,-1),heart,desk)
  r.neck.rotateX(.13*heart)
 }
 // Words take the hands over only as fast as a greeting lets go of them.
 const words=talking*(1-max(hi,heart))
 if(words<.01)return
 // Open palms that rise on the stressed words. The hands take turns.
 for(let i=0;i<2;i++){
  if(desk&&i)break
  const m=r.limbs[i],s=m.s
  const share=.5+.5*Math.tanh(2.6*sin(time*.83+(i?PI:0)))
  const lift=words*(.3+.62*share)*(.78+.22*sin(time*3.7+i))
  const pulse=.035*sin(time*4.6+i*1.3)
  move(r,m,s*(.2+.07*share),shoulder-.33+.13*share+pulse,.31+.05*share,aim(-s*.28,.3+.2*share,.9,-s*.5,.72,-.2),lift,desk)
 }
}
const absorbed=new Set(['meditate','tea','coffee','cookie','snack','read','sketch'])
function pose(g,now,time,dt,all,quiet){
 const {root,p}=g,r=g.actor.tagRig
 const dest=g.local||positionAt(p,now)
 if(dest&&!p.human&&p.roam&&!p.trip&&!quiet&&g.pose&&range(dest,root.position)<4){
  const gap=range(dest,root.position),u=1-Math.exp(-dt*8)
  dest.x=root.position.x+(dest.x-root.position.x)*u
  dest.z=root.position.z+(dest.z-root.position.z)*u
  if(gap>.09){dest.walking=true;dest.pose='walk'}
 }
 if(!dest){root.visible=g.book.visible=false;return}
 root.visible=true
 const old=g.pose,t=time+g.phase,gap=range(dest,root.position)
 g.walking=dest.walking
 // Sitting has no timer. A predicted stride stands the visitor up before
 // the next room snapshot, just as it already interrupts a timed action.
 const seated=p.human&&!g.local&&!g.walking&&p.activity?.id==='sit'
 const session=seated?p.activity:activityAt(g,now),active=session?.id
 if(p.human){
  // Remote ghosts float between confirmed samples. Our own body and eye
  // move on the input frame.
  const blend=p.roam&&!g.local&&old&&gap<4.5&&!quiet?1-Math.exp(-dt*9):1
  root.position.x+=(dest.x-root.position.x)*blend
  root.position.z+=(dest.z-root.position.z)*blend
  g.heading=dest.yaw;g.pose=seated?'sit':dest.pose;g.active=g.local?null:active
  root.rotation.y+=direction(dest.yaw-root.rotation.y)*(quiet||!old?1:1-Math.exp(-dt*12))
  const speed=old?min(2.5,gap*blend/dt):0
  g.actor.animate(t,dt,quiet,speed>.1&&!seated?'walk':g.pose,speed,time-g.talk<g.length,g.local?null:session,now)
  return
 }
 if(!g.walking&&g.p.engaged&&!active&&dest.pose==='idle'){
  const listener=all.get(g.p.engaged)
  if(listener&&range(listener.root.position,dest)<6)
   dest.yaw=atan2(listener.root.position.x-dest.x,listener.root.position.z-dest.z)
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
    // Whoever is closest looks up, and a friend waves back.
    const q=all.get(g.peer)
    g.warm=!!g.kin?.has(g.peer)
    if(q&&time-q.talk>q.length){
     q.peer=p.id;q.look=g.wave+.1
     if(g.warm){q.wave=g.wave+.35;q.warm=true}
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
 // Focused desk work can be interrupted. A sip or a bite cannot, and
 // meditation is left alone.
 if(!dest.walking&&(!performing||!absorbed.has(active)))gesture(g,time,dt,all,quiet,performing&&active!=='focus',g.projection>now)
 if(g.before){
  if(amount===1)g.before=null
  else {settle(r,g.before,amount);followHands(g)}
 }
 const desk=p.place==='studio'
 // The equipped studio bench already has its own screens. Only add
 // portables to empty work surfaces, keeping the centre aisle clear.
 g.book.visible=!dest.walking&&dest.pose==='work'&&active!=='read'&&active!=='wine'&&(!desk||Math.abs(dest.x-15)<.2)
 if(g.book.visible){
  const front=desk?.45:.368
  g.book.position.set(dest.x+front*sin(dest.yaw),desk?.751:.77,dest.z+front*cos(dest.yaw))
  g.book.rotation.y=dest.yaw
 }
}

export async function openSocial(canvas,{progress=()=>{},anchor=()=>{},sign,thing,graphics='auto'}={}){
 const room=await openRoom(canvas,progress,{autoResize:false})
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
 const journalLens=journalCamera(camera)
 let preview=null
 const still=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer:coarse)')
 let self=null,selected=null,viewpoint=null,place='table',raf=0,dead=false,ready=false,relations=new Set(),shown=new Set()
 let width=0,height=0,last=0,time=0,travelling=false,unobstructed=false
 let previousShot='',dissolve=-Infinity
 let origin=Date.now()-performance.now()
 const point=V()
 let standing=[],carried=[]
 // Reserve revision zero for the initial offsets. The first shared edit
 // must still advance the model binder even when it starts at revision 1.
 const defaults=Object.fromEntries(['bench4-book','bench4-cup'].map(id=>[id,home(furnishings.get(id))]))
 const world={chairs:{},props:defaults,placed:{},shades:{}}
 const art=projectArt(room,world),activities=activityStage(room),crafted=craftedStage(room,{world})
 const made=room.model.children.find(o=>o.name==='Made in the Atelier')
 function pick(clientX,clientY){
  if(dead||!ready||opening||observing||!members.get(self)?.p.human)return null
  return pickWorld({canvas,camera,visible:lens.visible,members,self,standing,carried,made,propsState:world.props},clientX,clientY)
 }
 const gl=renderer.getContext()
 const maxSide=min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS))
 let profile=normalizeGraphics(graphics),output,frames=0,redraw=false
 function journal(q){
  if(dead||opening||observing||!q&&!preview)return
  preview=q&&byId.has(q.place)?q:null
  art.journal(preview?.place==='salon'&&preview.focus==='theatre'?(preview.mount||'overhead'):null)
  if(!preview)journalLens.restore()
  redraw=true
  return !!preview
 }
 function reframe(){
  journalLens.restore()
  lens.resize(width,height,ownerView,opening||unobstructed)
 }
 function size(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(dead||!w||!h)return
  const resized=w!==width||h!==height
  const next=graphicsQuality(profile,w,h,devicePixelRatio,coarse.matches,maxSide)
  if(!resized&&output?.ratio===next.ratio&&output.ceiling===next.ceiling)return
  room.setOutput(w,h,next)
  output=next;redraw=true
  // A quality switch should never interrupt a pan or reset a follow shot.
  if(resized){
   width=w;height=h
   reframe()
  }
 }
 function graphicsInfo(){
  return {profile,width:canvas.width,height:canvas.height,frames}
 }
 function setGraphics(id){
  profile=normalizeGraphics(id)
  size()
  return graphicsInfo()
 }
 function openView(hide){
  if(!!hide===unobstructed)return
  unobstructed=!!hide
  if(width&&height)reframe()
 }
 function predict(id,local){
  const g=members.get(id)
  if(g?.p.human)g.local=local
 }
 function watching(on){
  if(observing||ownerView===!!on)return
  ownerView=!!on
  if(width&&height)reframe()
 }
 function lobby(on){
  if(observing||opening===!!on)return
  if(on&&preview)journal(null)
  opening=!!on
  if(opening)overview.reset(time)
  if(width&&height)reframe()
 }
 function nextShot(){return opening?overview.next(members,time):place}
 function shotProgress(){return opening&&!still.matches?min(1,overview.elapsed(time)/overview.duration()):null}
 const resize=new ResizeObserver(size)
 resize.observe(canvas)
 window.addEventListener('resize',size)
 coarse.addEventListener('change',size)
 size()
 function forget(id,g){
  if(id===viewpoint)viewpoint=null
  anchor(id,0,0,false)
  g.plate?.traverse(o=>o.material?.dispose())
  g.actor.dispose();g.book.removeFromParent()
  members.delete(id)
 }
 function sync(profiles=[],messages=[],friends=[],me,serverNow=Date.now(),projects=[],replay=false,clubs=[],environment,objects=[],propsState={},theatre){
  if(dead)return
  self=me
  world.props={...defaults,...propsState}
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
   if(p.waved&&p.waved!==g.p?.waved){g.wave=time;g.warm=true;g.look=time;g.peer=me}
   if(p.engaged&&g.p?.engaged!==p.engaged){g.peer=p.engaged;g.look=time}
   g.p=p
   g.projection=p.place==='salon'&&theatre?.performedAt?theatre.performedAt+60000:0
   g.club=clubs.find(c=>c.live&&c.place===p.place&&c.attendees.includes(p.id))
  }
  const links=new Set()
  for(const [a,b] of friends){
   const key=JSON.stringify([a,b].sort())
   links.add(key)
   if(ready&&!relations.has(key)){
    for(const [id,to] of [[a,b],[b,a]]){
     const g=members.get(id)
     if(g){g.wave=time+(id===a?0:.4);g.peer=to;g.look=g.wave;g.warm=true}
    }
   }
  }
  for(const [id,g] of members){
   g.kin=new Set()
   for(const [a,b] of friends)if(a===id)g.kin.add(b);else if(b===id)g.kin.add(a)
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
  const display=forProjector(projects,clubs,serverNow)
  art.sync(display,live,clubs,serverNow,theatre)
  activities.sync(live,display,serverNow,replay)
  // Someone finished making something. People close by look up, and one waves.
  for(const id of crafted.sync(replay?[]:objects,environment?.lights?.on)){
   const maker=members.get(id)
   if(maker)for(const [other,g] of members)if(close(g,maker)){
    g.peer=id;g.look=time+.25+.35*(g.phase%1);maker.peer=other;maker.look=maker.wave=time+1.1
   }
  }
  // Where the page may hang a label. Same furniture, same order as the stage.
  const bench={}
  carried=replay?[]:objects.filter(o=>o.where.at==='hands'||o.where.at==='worn')
  standing=replay?[]:objects.flatMap(o=>{
   if(o.where.at==='spot'){const s=anchors.get(o.where.spot);return s?[{id:o.id,...s}]:[]}
   if(o.where.at!=='bench')return []
   const n=bench[o.where.place]=(bench[o.where.place]??-1)+1,b=benches[o.where.place]?.[n]
   return b?[{id:o.id,place:o.where.place,x:b[0],y:b[1],z:b[2]}]:[]
  })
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
  const target=opening||preview?null:members.get(selected)
  const driving=!!target?.p.human&&target.p.id===self&&!observing
  // Give direct steering the display's next frame, up to 60 Hz. Preserve
  // the room's lower idle rate for the menu, observers and a still view.
  const steering=driving&&(target.local||target.walking||lens.changed()||travelling)
  // A freshly allocated canvas is blank. Paint it at the next opportunity
  // even if the previous frame was an instant ago on a resting camera.
  if(!redraw&&t-last<(steering?15:travelling?24:still.matches?66:32))return
  redraw=false
  const dt=last?min(.115,(t-last)/1000):.016
  last=t;time+=dt
  const now=t+origin
  if(target)place=target.p.place
  const location=opening?overview.tick(members,time,still.matches):preview?.place||place
  const group=[]
  for(const g of members.values()){
   pose(g,now,time,dt,members,still.matches)
   if(g.p.place===location&&!g.walking)group.push(g)
  }
  activities.update(group,location,now,still.matches)
  crafted.update(members,dt)
  const elapsed=art.update(now,time)
  const printing=!preview&&!target&&place==='press'&&elapsed>=3&&elapsed<world.printMs/1000
  const shot=printing?'nozzle':place
  // Keep posing the selected actor for the eye anchor. Only hide the body
  // after positioning, so stepping back restores the live gesture and the
  // separate desk laptop stays visible from either side of the camera.
  const firstPerson=!!target&&viewpoint===selected
  if(firstPerson){
   // Keep the coffee cup in view when looking through a visitor's eyes.
   if(target.p.human)target.actor.fade(0)
   else target.root.visible=false
  }
  if(preview){
   journalLens.frame(preview,group,width,height)
   travelling=false
  }else if(opening)travelling=lens.backdrop(location,overview.elapsed(time),still.matches,overview.focus(),overview.take())
  else{
   travelling=lens.compose(shot,group,target,time,dt,still.matches,world.exhibit||world.placed['side-0'],firstPerson,driving)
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
  frames++
  if(opening||preview)return
  for(const [id,g] of members){
   point.setFromMatrixPosition(g.actor.tagRig.skull.matrixWorld);point.y+=.255
   const visible=!printing&&!(firstPerson&&target===g)&&place!=='exhibit'&&g.root.visible&&lens.visible(point)
   point.project(camera)
   const x=(1+point.x)*width/2,y=(1-point.y)*height/2
   const show=visible&&point.z>0&&point.z<1&&x>0&&x<width&&y>0&&y<height
   anchor(id,x,y,show)
  }
  if(thing)for(const o of standing){
   point.set(o.x,o.y,o.z)
   const seen=o.place===place&&!printing&&lens.visible(point)&&range(point,camera.position)<9
   const by=target?.root.position,close=!!by&&hypot(by.x-o.x,by.z-o.z)<1.9
   point.project(camera)
   thing(o.id,(1+point.x)*width/2,(1-point.y)*height/2+12,seen&&point.z>0&&point.z<1,close)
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
  coarse.removeEventListener('change',size)
  for(const [id,g] of members)forget(id,g)
  books.dispose();art.dispose();activities.dispose();crafted.dispose()
  renderer.dispose()
 }
 return {sync,focus,eyes,view,watching,journal,lobby,lobbyShot:overview.place,shotProgress,nextShot,dispose,pan:lens.pan,turn:lens.turn,facing:lens.facing,predict,openView,pickWorld:pick,setGraphics,graphicsInfo,
  ghostPosition:()=>members.get(self)?.local||members.get(self)?.root.position}
}
