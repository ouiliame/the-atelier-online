import * as T from 'three'
import {createBlaster,createRemoteBlaster} from './blaster.js'
import {move,EYE,WALK,RUN,rules} from './pulse.js'
import {effects,soundKit} from './frag-effects.js'
import {hud} from './frag-hud.js'

const $=id=>document.getElementById(id)
const {max,min,hypot,exp,sin,cos,PI,atan2}=Math
const lerp=(a,b,k)=>a+(b-a)*k
const delta=(a,b)=>atan2(sin(a-b),cos(a-b))
const clamp=T.MathUtils.clamp
const reloadProgress=(p,now)=>p.reload>now?clamp(1-(p.reload-now)/rules.reload,.001,1):0
const touch=matchMedia('(pointer:coarse)').matches
const clock=()=>performance.now()

// The FPS never subscribes to the social room. Predictions live only as
// long as this socket and are reconciled with the room's accepted poses.
export function createArena(canvas,username,style){
 const ui=hud(),sounds=soundKit()
 sounds.start()
 const down=new Set(),players=new Map(),batch=new Map()
 const p={x:0,z:0,yaw:0,pitch:0}
 let scene,gun,vfx,state,me,socket,connected=false,closing=false,menu=false,board=false
 let receivedAt=0,skew=0,last=0,sent=null,seq=0,tx=0,fire=false,aim=false,ads=0,kick=0,shotAt=-1000
 let joystick=null,lookTouch=null,moveX=0,moveZ=0,turnX=0,turnY=0,pace=0,sensitivity=1,lockAttempt=0
 let capture=true,driftX=0,driftZ=0
 const muzzle=new T.Vector3(),end=new T.Vector3()
 const send=m=>{if(socket?.readyState===1)socket.send(JSON.stringify(m))}
 const playing=()=>connected&&me?.hp>0&&!menu&&!state?.intermission&&!document.hidden
 const captured=()=>document.pointerLockElement===canvas
 const lockable=()=>!touch&&typeof canvas.requestPointerLock==='function'
 const soundButton=$('sfx'),resume=$('backIn')
 function tips(){
  $('keyTips').textContent=touch?'Drag to look  ·  Hold Fire to shoot':captured()?'WASD  Move   /   Click  Fire   /   Right click  Aim   /   R  Reload   /   Esc  Menu':'Drag to look   /   Space  Fire   /   R  Reload   /   Esc  Menu'
  $('lookLock').hidden=!lockable()
 }
 function lock(){
  sounds.start()
  if(!lockable()||!capture||captured())return
  lockAttempt=clock()
  try{canvas.requestPointerLock()?.catch(tips)}catch{tips()}
 }
 tips();lock()
 function stop(){
  if(fire)send({type:'fire',on:false})
  fire=false
 }
 function reset(){
  down.clear();aim=board=false;stop()
  joystick=lookTouch=null;moveX=moveZ=turnX=turnY=0
  $('pStick').firstChild.style.transform=''
  $('touchAim').classList.remove('held')
 }
 function pause(on){
  if(!connected)return
  reset();menu=on
  if(on){
   if(captured())document.exitPointerLock()
   $('menuCopy').textContent=touch?'Use the stick to move. Drag to look. Hold Fire and slide to track a target. The match stays live.':'WASD to move, Shift to run. Click to fire, hold right click to aim. R reloads. Hold Tab for scores. The match stays live.'
  }else lock()
  $('gameMenu').hidden=!on
 }
 function leave(){
  closing=true
  if(captured())document.exitPointerLock()
  socket?.close(1000,'Left match')
 }
 $('pauseGame').onclick=()=>pause(true)
 $('exitArena').onclick=()=>{leave();location.assign('/play')}
 $('roundBar').onclick=()=>board=!board
 resume.onclick=()=>pause(false)
 $('lookLock').onclick=()=>{capture=!capture;$('lookLock').textContent='Mouse capture '+(capture?'on':'off')}
 $('sens').oninput=e=>{sensitivity=Number(e.target.value)}
 soundButton.onclick=()=>soundButton.textContent=sounds.toggle()?'Sound on':'Sound off'
 $('copyArena').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.origin+'/play?mode=frag');$('copyArena').textContent='Copied'}
  catch{$('copyArena').textContent=location.host+'/play?mode=frag'}
 }
 document.addEventListener('pointerlockchange',()=>{
  if(captured()&&(closing||menu))document.exitPointerLock()
  else if(!captured()&&!closing&&connected&&!menu)pause(true)
  tips()
 })
 document.addEventListener('pointerlockerror',tips)
 window.addEventListener('pagehide',leave)
 window.addEventListener('blur',reset)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})
 function look(dx,dy,scale){
  if(!playing())return
  const speed=scale*sensitivity*(aim?.58:1)
  const x=dx*speed,y=dy*speed
  p.yaw=delta(p.yaw-x,0);p.pitch=clamp(p.pitch+y,-1.37,1.37)
  turnX+=x;turnY+=y
 }
 // Echo the actual server frame under the reticle. No opponent positions
 // or damage values are sent by the browser.
 function view(t){return {seen:state.now,age:Math.max(0,Math.round(t-receivedAt))}}
 function syncMove(force){
  if(!me||!me.hp||state.intermission)return
  const t=clock()
  if(!force&&t-tx<49)return
  if(sent&&(!fire||sent.seen===state.now)&&hypot(p.x-sent.x,p.z-sent.z)<.00001&&Math.abs(sent.yaw-p.yaw)<.00001&&Math.abs(sent.pitch-p.pitch)<.00001)return
  tx=t;sent={...p,...view(t),type:'move',seq:++seq}
  batch.set(seq,sent);batch.delete(seq-48)
  send(sent)
 }
 function blast(t){
  if(!me||!me.ammo||me.reload>t+skew||t-shotAt<rules.cadence-1)return
  gun.fire();sounds.pulse(p);kick=1;shotAt=t
 }
 function trigger(){
  if(!playing()||fire)return
  sounds.start();fire=true
  syncMove(true)
  send({type:'fire',on:true,yaw:p.yaw,pitch:p.pitch,...view(clock())})
  blast(clock())
 }
 function reload(){if(playing()&&me.ammo<rules.mag)send({type:'reload'})}
 document.addEventListener('keydown',e=>{
  if(!connected||e.metaKey||e.altKey||e.ctrlKey)return
  if(e.code==='Escape'&&!e.repeat){if(!captured())pause(!menu);return}
  if(menu)return
  if(!['KeyW','KeyA','KeyS','KeyD','KeyR','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Tab','Space'].includes(e.code))return
  e.preventDefault()
  if(e.repeat)return
  down.add(e.code)
  if(e.code==='Tab')board=true
  if(e.code==='KeyR')reload()
  if(e.code==='Space')trigger()
 })
 document.addEventListener('keyup',e=>{
  down.delete(e.code)
  if(e.code==='Tab')board=false
  if(e.code==='Space')stop()
 })
 document.addEventListener('mousemove',e=>{
  if(captured()||e.target===canvas&&e.buttons&&!touch)look(e.movementX,e.movementY,.00235)
 })
 canvas.addEventListener('mousedown',e=>{
  if(!playing()||touch)return
  if(e.button===2)aim=true
  else if(e.button===0){
   if(capture&&!captured()&&clock()-lockAttempt>1250)lock()
   trigger()
  }
 })
 window.addEventListener('mouseup',e=>{if(e.button===0)stop();if(e.button===2)aim=false})
 function thumb(e){
  const b=$('pStick').getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2
  const d=hypot(x,y),gain=clamp((d-3)/(b.width*.32),0,1)/max(1,d)
  moveX=x*gain;moveZ=-y*gain
  $('pStick').firstChild.style.transform='translate('+moveX*b.width*.3+'px,'+-moveZ*b.width*.3+'px)'
 }
 $('pStick').onpointerdown=e=>{joystick=e.pointerId;e.currentTarget.setPointerCapture(joystick);thumb(e)}
 $('pStick').onpointermove=e=>{if(joystick===e.pointerId)thumb(e)}
 $('pStick').onlostpointercapture=()=>{moveX=moveZ=0;joystick=null;$('pStick').firstChild.style.transform=''}
 $('touchAim').onclick=()=>{aim=!aim;$('touchAim').classList.toggle('held',aim)}
 $('touchReload').onclick=reload
 for(const node of [canvas,$('touchFire')]){
  node.addEventListener('pointerdown',e=>{
   if(e.pointerType==='mouse'||!playing())return
   e.preventDefault();node.setPointerCapture(e.pointerId)
   if(node!==canvas)trigger()
   if(!lookTouch)lookTouch={id:e.pointerId,x:e.clientX,y:e.clientY}
  })
  node.addEventListener('pointermove',e=>{
   if(e.pointerId!==lookTouch?.id)return
   look(e.clientX-lookTouch.x,e.clientY-lookTouch.y,.005)
   lookTouch.x=e.clientX;lookTouch.y=e.clientY
  })
  node.addEventListener('lostpointercapture',e=>{
   if(e.pointerId===lookTouch?.id)lookTouch=null
   if(node!==canvas)stop()
  })
 }
 function movement(t,dt){
  const held=(...codes)=>codes.some(k=>down.has(k))?1:0
  const enabled=playing()
  look(held('ArrowRight')-held('ArrowLeft'),held('ArrowDown')-held('ArrowUp'),dt*1.95)
  const f=enabled?held('KeyW')-held('KeyS')+moveZ:0,r=enabled?held('KeyD')-held('KeyA')+moveX:0
  const mag=hypot(f,r),run=held('ShiftLeft','ShiftRight')||hypot(moveX,moveZ)>.9
  const speed=aim?2.33:run?RUN:WALK
  const k=dt*speed/max(1,mag),s=sin(p.yaw),c=cos(p.yaw)
  const a=1-exp(-20*dt)
  const q=move(p.x,p.z,k*(s*f-c*r)+a*driftX,k*(c*f+s*r)+a*driftZ)
  driftX*=1-a;driftZ*=1-a
  const v=hypot(q.x-p.x,q.z-p.z)/max(dt,.001)
  pace=lerp(pace,min(speed,v),1-exp(-18*dt))
  p.x=q.x;p.z=q.z
  if(playing()&&fire)blast(t)
  if(mag)sounds.step(pace,dt)
  syncMove(false)
 }
 function reconcile(q,resetPose){
  if(resetPose){
   reset();pace=kick=ads=driftX=driftZ=0;batch.clear();sent=null
   Object.assign(p,{x:q.x,z:q.z,yaw:q.yaw,pitch:q.pitch})
  }else if(batch.has(q.seq)){
   const sent=batch.get(q.seq)
   const correction=hypot(q.x-sent.x,q.z-sent.z)
   if(correction>.5){p.x=q.x;p.z=q.z;driftX=driftZ=0}
   else if(correction>.022){driftX=q.x-sent.x;driftZ=q.z-sent.z}
   for(const index of batch.keys())if(index<=q.seq)batch.delete(index)
  }
 }
 function actor(packet){
  const rig=scene.make(packet.style)
  const weapon=createRemoteBlaster(rig)
  return {rig,weapon,rx:packet.x,rz:packet.z,heading:packet.yaw,tilt:packet.pitch,lastFire:-5000,v:0}
 }
 const pending=[]
 function snapshot(data){
  const t=clock(),welcome=data.type==='welcome',fresh=welcome||state?.round!==data.round
  if(welcome){me={id:data.id};connected=true;skew=data.now-t}
  if(!me)return
  if(fresh)ui.reset()
  if(!state?.intermission&&data.intermission)reset()
  state=data;receivedAt=t
  const now=data.now
  skew=lerp(skew,now-t,.065)
  for(const packet of data.players){
   if(packet.id===me.id){
    if(packet.reload>now&&packet.reload!==me.reload)sounds.charge()
    if(!packet.hp&&me.hp)reset()
    reconcile(packet,fresh||!me.hp&&packet.hp||packet.deaths!==me.deaths&&packet.hp>0)
    Object.assign(me,packet)
    continue
   }
   let remote=players.get(packet.id)
   if(!remote){remote=actor(packet);players.set(packet.id,remote)}
   if(fresh||!remote.hp||hypot(remote.rx-packet.x,remote.rz-packet.z)>2.3){
    Object.assign(remote,{rx:packet.x,rz:packet.z,heading:packet.yaw,tilt:packet.pitch,v:0})
   }
   Object.assign(remote,packet)
  }
  for(const [id,r] of players)if(!data.players.some(q=>q.id===id)){
   r.tag?.remove();r.weapon.dispose();r.rig.dispose();players.delete(id)
  }
  for(const shot of data.shots){
   const shooter=shot.id===me.id?me:players.get(shot.id)
   const victim=shot.target===me.id?me:players.get(shot.target)
   if(shooter&&shooter!==me){shooter.lastFire=t;shooter.weapon.fire();sounds.pulse(p,shooter)}
   if(victim===me)sounds.hurt()
   if(shooter===me&&shot.damage)sounds.hit(shot.frag)
   ui.register(shot,shooter,victim,me)
   if(!document.hidden&&pending.length<60)pending.push(shot)
  }
  if(welcome){
   $('entry').hidden=true;$('arenaHUD').hidden=false
   document.activeElement?.blur()
   document.body.classList.add('inArena')
   tips()
  }
 }
 function actorFrame(r,t,dt,now){
  const root=r.rig.root
  root.visible=r.hp>0
  if(!root.visible)return
  const k=1-exp(-25*dt)
  const vel=min(RUN,hypot(r.x-r.rx,r.z-r.rz)*10)
  r.v=lerp(r.v,vel,1-exp(-10*dt))
  r.rx=lerp(r.rx,r.x,k);r.rz=lerp(r.rz,r.z,k)
  r.heading+=delta(r.yaw,r.heading)*k;r.tilt=lerp(r.tilt,r.pitch,k)
  root.position.set(r.rx,.012,r.rz);root.rotation.y=r.heading
  r.rig.pose(t/1000,r.v,'idle',0,'')
  r.weapon.pose(-r.tilt,false,reloadProgress(r,now))
 }
 function beams(camera){
  for(const shot of pending){
   const own=shot.id===me.id,r=players.get(shot.id)
   if(own){
    const m=gun.muzzleNDC()
    if(Number.isFinite(m.x)&&Number.isFinite(m.y)&&Math.abs(m.x)<1.2&&Math.abs(m.y)<1.2){
     muzzle.set(m.x,m.y,.86).unproject(camera)
    }else muzzle.set(.2,-.24,.86).unproject(camera)
   }else if(r)r.weapon.muzzle.getWorldPosition(muzzle)
   else muzzle.set(shot.x,shot.y,shot.z)
   end.set(shot.tx,shot.ty,shot.tz)
   vfx.shot(muzzle,end,own,shot.frag)
  }
  pending.length=0
 }
 function frame(t){
  if(!state||!scene)return
  const dt=last?clamp((t-last)/1000,.0001,.08):.016
  last=t
  const now=t+skew
  if(playing())movement(t,dt)
  else pace=0
  kick*=exp(-20*dt)
  ads=lerp(ads,aim?1:0,1-exp(-21*dt))
  const c=scene.camera
  c.position.set(p.x,EYE,p.z)
  c.rotation.set(-p.pitch+kick*.007,p.yaw+PI,0,'YXZ')
  const fov=(c.aspect<1?82:70)-ads*21
  if(Math.abs(c.fov-fov)>.02){c.fov=fov;c.updateProjectionMatrix()}
  c.updateMatrixWorld()
  const others=Array.from(players.values())
  for(const r of others)actorFrame(r,t,dt,now)
  vfx.update(dt);beams(c)
  scene.draw(now/1000%86400,true,false,-1,{})
  const reload=reloadProgress(me,now),ammo=me.ammo
  if(me.hp&&!state.intermission)gun.draw({time:t/1000,dt,speed:pace,aim,reload,ammo,maxAmmo:rules.mag,turnX,turnY})
  turnX=turnY=0
  ui.draw({t,now,me:{...me,...p},others,camera:c,state,aim,board,kick,ammo,reload,menu})
 }
 function offline(reason){
  if(closing)return
  reset();menu=true;connected=false
  if(captured())document.exitPointerLock()
  $('arenaHUD').hidden=false;$('entry').hidden=true
  $('gameTitle').textContent='Match disconnected'
  $('menuCopy').textContent=reason||'The arena connection closed. Join again to start playing.'
  resume.textContent='Rejoin arena';resume.onclick=()=>location.reload()
  for(const id of ['lookLock','sfx','sensitivity'])$(id).hidden=true
  $('gameMenu').hidden=false
 }
 function start(room){
  scene=room;scene.arenaView(true)
  vfx=effects(scene.guests)
  gun=createBlaster(scene.renderer)
  const url=new URL('/frag',location.href)
  url.protocol=url.protocol==='https:'?'wss:':'ws:'
  url.search=new URLSearchParams({name:username,style})
  socket=new WebSocket(url)
  socket.onmessage=e=>{
   if(e.data==='pong')return
   const data=JSON.parse(e.data)
   if(data.type==='welcome'||data.type==='frame')snapshot(data)
  }
  socket.onclose=e=>offline(e.code===4001?'The match is full. Try again shortly.':'')
  canvas.addEventListener('webglcontextlost',()=>socket.close(1000,'Graphics paused'))
 }
 return {frame,start}
}
