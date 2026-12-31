// Countertops, seats, and rugs are all walk obstacles. Only objects tall
// enough to hide someone's face are obstructions for a tracking camera.
import * as T from 'three'
import {footprint,teaTable,conference} from './floor.js'
import {bakery} from './town.js'
import {herbAt} from './agent-day.js'
import {slotById,surfaces} from './surfaces.js'
const drinksTable=surfaces.find(s=>s.id==='side')
const {sin,cos,min,max,abs,atan2,hypot,PI}=Math
const {lerp,clamp,smoothstep}=T.MathUtils
const V=(...p)=>new T.Vector3(...p)
const arc=x=>atan2(sin(x),cos(x))
const blocks=footprint.filter(o=>!o.r&&(o.partition||min(o.u,o.v)>=1||o.u>=1.5&&o.v>.8||
 (o.u>=.325&&o.u<=.33&&o.v===o.u)||o.x===33.495||o.v===.195||o.x===21.62))
 .map(o=>({...o,h:o.v===.195||o.x===21.62?1.88:5.4}))
// The kitchen window recess is a true outer wall at camera height.
// The floor collider for the countertop below is deliberately low.
for(const [x,z,u,v,h] of [[24.325,-13.73,2.775,.085,5.4],[21.06,-16.56,.22,.23,1.58],[26.55,-10.7,.5,1.31,2.16],
 [0,-10.2,.15,10.3,5],[49,-10.2,.15,10.3,5],[24.5,0,24.5,.15,5],[24.5,-20.45,24.5,.15,5]])
 blocks.push({x,z,u,v,h,c:1,s:0})
// Liang-Barsky clipping against the tall oriented boxes. Return the
// fraction of the line segment visible from the first point.
function clearLine(a,b,pad=0){
 let result=1
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
 for(const o of blocks){
  const x=a.x-o.x,z=a.z-o.z,u=o.u+pad,v=o.v+pad
  if(a.y>o.h+pad&&b.y>o.h+pad||abs(x)>abs(dx)+u+v||abs(z)>abs(dz)+u+v)continue
  const ax=x*o.c-z*o.s,az=x*o.s+z*o.c
  const vx=dx*o.c-dz*o.s||1e-9,vz=dx*o.s+dz*o.c||1e-9
  const xl=(-u-ax)/vx,xr=(u-ax)/vx,zl=(-v-az)/vz,zr=(v-az)/vz
  const near=max(min(xl,xr),min(zl,zr),0),far=min(max(xl,xr),max(zl,zr),result)
  if(near<=far&&a.y+dy*near<=o.h+pad&&near>.00001)result=near
 }
 return result
}

export function socialCamera(camera){
 const eye=V(),aim=V(),nextEye=V(),nextAim=V(),candidate=V()
 let heading=null,turn=0,first=true,key='',right=0
 let width=1,height=1,aspect=1,available=1
 function resize(w,h){
  width=w;height=h
  const phone=w<760
  const panel=document.getElementById('panel')?.getBoundingClientRect()
  right=phone?0:panel?.width?w-panel.left:clamp(w*.3,344,402)+clamp(w*.0305,20,56)
  const top=min(90,h*.15),bottom=phone?h*.505:0
  available=h-top-bottom
  aspect=(w-right)/available
  camera.setViewOffset(w,h,right*.5,(bottom-top)*.5,w,h)
  first=true
 }
 function tracking(p,dt){
  // Keep a trailing three-quarter view without copying each small turn
  // around chairs. When the aisle narrows, swing to the nearest clear side.
  const forward=p.root.rotation.y+PI+.27
  if(heading==null)heading=forward
  heading+=clamp(arc(forward-heading),-1.65*dt,1.65*dt)
  const position=p.root.position
  nextAim.copy(position);nextAim.y=1.17
  const boom=3.02
  let score=-Infinity,preferred=turn
  for(const offset of [turn,0,.48,-.48,1,-1,1.62,-1.62,2.28,-2.28,PI]){
   const a=heading+offset
   candidate.set(position.x+sin(a)*boom,2.32,position.z+cos(a)*boom)
   const clear=clearLine(nextAim,candidate,.24)
   const quality=clear-.109*abs(offset)-.061*abs(arc(turn-offset))
   if(quality>score){score=quality;preferred=offset}
  }
  turn=preferred
  nextEye.set(position.x+sin(heading+turn)*boom,2.32,position.z+cos(heading+turn)*boom)
  const f=clearLine(nextAim,nextEye,.18)
  if(f<1)nextEye.lerp(nextAim,1-f)
  return max(2.36,2.12/aspect)
 }
 // A world-space view from the portrait's eye plane. Keep the horizon
 // level and let the neck turn deliberately when someone speaks. Copying
 // the full head quaternion would send every blink and nod to the viewer.
 let gaze=0,pitch=0
 function throughEyes(place,group,g,dt,still){
  const id='eyes:'+g.p.id,cut=first||key!==id
  const {position:a,rotation}=g.root,walk=g.walking
  const yaw=walk?rotation.y:g.heading
  const portrait=g.actor?.tagRig?.skull?.children[0]
  const heightAtRest=g.pose==='meditate'?.82:g.pose==='work'||g.pose==='sit'?1.25:1.62
  if(portrait&&!still)portrait.localToWorld(nextEye.set(0,0,.075))
  else nextEye.set(a.x,a.y+heightAtRest,a.z)
  // Stay inside the walk capsule at corners. The height still comes from
  // the rig, including its transition from the floor to a cushion or seat.
  // At arm's length the performing rig leans into the work. Keep the
  // lens over the bench or feet so the outer keys and canvas still fit.
  const keys=!walk&&place==='music'&&g.p.slot===0,canvas=!walk&&place==='art'&&g.p.slot===0
  const nose=walk?.075:keys||canvas?.032:clamp((nextEye.x-a.x)*sin(yaw)+(nextEye.z-a.z)*cos(yaw),.06,.145)
  nextEye.x=a.x+nose*sin(yaw)
  nextEye.z=a.z+nose*cos(yaw)
  const previousY=eye.y
  eye.copy(nextEye)
  if(!cut&&!still)eye.y=lerp(previousY,eye.y,1-Math.exp(-dt*8))
  nextAim.set(a.x+sin(yaw)*3.5,eye.y-.47,a.z+cos(yaw)*3.5)
  if(!walk){
   const peer=!g.active&&g.listen>.12&&group.find(other=>other.p.id===g.peer)
   if(peer){
    const p=peer.root.position
    nextAim.set(p.x,p.y+(peer.pose==='idle'?1.59:peer.pose==='meditate'?.8:1.2),p.z)
   }else if(place==='tea')nextAim.set(teaTable.x,.745,teaTable.z)
   else if(place==='conference'){
    if(g.active==='meet'&&a.z<conference.table.z){
     const board=conference.board
     nextAim.set(board.x,board.y,board.z)
    }else nextAim.set(conference.table.x,1.118,conference.table.z)
   }
   else if(place==='music')nextAim.set(g.p.slot===1?12.93:13.62,.86,-3.72)
   else if(place==='art')nextAim.set(8.911,canvas?1.445:1.35,-4.416)
   else if(place==='press')nextAim.set(21.056,1.08,-16.56)
   else if(place==='salon')nextAim.set(33.43,1.99,-3.15)
   else if(place==='kitchen'){
    if(g.club&&!g.p.activity)nextAim.set(bakery.x,1.052,bakery.z)
    else if(g.p.slot===0)nextAim.set(21.85,1.18,-13.404)
    else if(g.p.slot===1)nextAim.set(25.902,1.11,-13.4)
    else if(g.p.slot===2)nextAim.set(24.314,1.08,-10.825)
    else nextAim.set(23.96,1.05,-13.37)
   }else if(g.active==='water'){
    const herb=herbAt({x:a.x,z:a.z,yaw})
    nextAim.set(herb.x,.928,herb.z)
   }else if(g.pose==='work'){
    nextAim.set(a.x+sin(yaw)*.87,.929,a.z+cos(yaw)*.87)
   }
  }
  const dx=nextAim.x-eye.x,dz=nextAim.z-eye.z
  const goal=atan2(dx,dz),tilt=atan2(nextAim.y-eye.y,hypot(dx,dz))
  if(cut||still){gaze=goal;pitch=tilt}
  else{
   const k=1-Math.exp(-dt*(walk?10:6))
   gaze+=clamp(arc(goal-gaze)*k,-4.2*dt,4.2*dt)
   pitch=lerp(pitch,tilt,k)
  }
  aim.set(eye.x+sin(gaze)*cos(pitch),eye.y+sin(pitch),eye.z+cos(gaze)*cos(pitch))
  camera.position.copy(eye);camera.lookAt(aim)
  // Field of view is defined on the portion outside the panel. Keep a
  // full keyboard visible when the mobile sheet covers the lower half.
  const side=keys?1.29:canvas?1.1:.955
  const target=min(157,2*Math.atan(max(canvas?.97:.68,side/aspect)*height/available)*180/PI)
  camera.fov=lerp(camera.fov,target,cut||still?1:1-Math.exp(-dt*7))
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  first=false;key=id;heading=null
  return walk||!still&&(abs(arc(goal-gaze))>.013||abs(tilt-pitch)>.013||abs(eye.y-nextEye.y)>.022)
 }
 function compose(place,group,follow,t,dt,still,exhibit,firstPerson=false){
  if(firstPerson&&follow)return throughEyes(place,group,follow,dt,still)
  const phase=t%40
  const d=still?0:phase<20?smoothstep(phase,0,7):1-smoothstep(phase,20,27)
  const walking=follow?.walking
  const code=walking?'track':follow?'focus:'+follow.p.id+':'+place:place
  const change=key!==code
  const miniature=code==='exhibit'||code==='nozzle'
  const switchLens=change&&(miniature||key==='exhibit'||key==='nozzle'||key.startsWith('eyes:'))
  key=code
  let span
  const shot=(x,y,z,u,v,w,h,b)=>{
   nextEye.set(x,y,z);nextAim.set(u,v,w);span=max(h,b/aspect)
  }
  if(walking){
   span=tracking(follow,dt)
  }else if(follow){
   heading=null;turn=0
   const a=follow.root.position,angle=follow.heading
   const height=follow.pose==='idle'?1.32:follow.pose==='meditate'?.76:1.07
   nextAim.set(a.x,height,a.z)
   // A foreground shoulder works as a frame. Stay clear of the display
   // and other heads by shooting across, rather than along, the seat row.
   if(place==='music'&&follow.p.slot===0){
    // Keep both hands, the keyboard and the profile of the performer in
    // the shot, even with a listener at either end of the instrument.
    shot(15.27+.12*d,1.86,-5.38,13.635,1.02,-3.985,1.51,2.06)
   }else if(place==='art'&&follow.p.slot===0){
    shot(8.34+.075*d,1.86,-6.42,9.03,1.34,-4.606,1.89,1.96)
   }else if(place==='kitchen'&&follow.club&&!follow.p.activity){
    shot(25.594+.075*d,2.19,-9.834,(a.x+bakery.x)/2,1.252,(a.z+bakery.z)/2,1.914,Math.max(2.81,Math.abs(bakery.x-a.x)+1.52))
   }else if(place==='kitchen'&&follow.p.slot===0){
    shot(20.57+.095*d,1.89,-11.04,22.07,1.26,-12.89,1.94,2.15)
   }else if(place==='kitchen'&&follow.p.slot===1){
    shot(25.59+.12*d,1.81,-10.17,25.57,1.28,-12.87,1.91,2.12)
   }else if(place==='kitchen'&&follow.p.slot===3){
    shot(22.63+.09*d,1.91,-10.69,23.98,1.27,-12.79,1.86,2.16)
   }else if(place==='conference'){
    const nearWall=a.z>conference.table.z
    shot(a.x<2.31?.458:4.21,1.807+d*.08,nearWall?-2.624:-.529,a.x,1.111,a.z,1.85,2.26)
   }else if(place==='table'){
    nextEye.set(a.x+sin(angle)*1.45+d*.08,a.z>-2.5?2.04:1.75,min(-4.92,a.z-2.1)-.07*d)
   }else{
    let best=-Infinity
    for(const offset of [.83,-.83,.47,-.47,1.28,-1.28,0,1.65,-1.65]){
     const yaw=angle+offset+d*.047
     candidate.set(a.x+sin(yaw)*2.33,height+.89,a.z+cos(yaw)*2.33)
     const ratio=clearLine(nextAim,candidate,.2)
     let cost=abs(abs(offset)-.83)*.23
     for(const other of group){
      if(other===follow)continue
      const b=other.root.position
      const gap=hypot(b.x-a.x,b.z-a.z)
      if(gap<2.72)cost+=max(0,.47-abs(arc(atan2(b.x-a.x,b.z-a.z)-yaw)))*1.8
     }
     if(ratio-cost>best){
      best=ratio-cost;nextEye.copy(candidate).lerp(nextAim,1-ratio)
     }
    }
   }
   span??=max(follow.pose==='idle'?2.06:1.68,1.84/aspect)
  }else{
   heading=null;turn=0
   switch(place){
    case 'nozzle':shot(20.669,1.131,-16.51-.058*d,21.056,1.081,-16.563,.315,.414);break
    case 'exhibit':{
     // The sofa's tall arm is just north of the drinks table. Approach
     // from the opposite (aisle) side and keep the whole piece in frame.
     const car=exhibit?.item==='Streetcar'
     const slot=car?drinksTable:slotById.get('side-0')
     const a=PI+(car?0:exhibit?.yaw||0)+.075*(d-.5)
     const x=slot.x,y=slot.y+.077,z=slot.z
     shot(x+.23*cos(a)+.43*sin(a),y+.11,z+.43*cos(a)-.23*sin(a),
      x,y,z,car?.317:.22,car?.449:.26)
     break
    }
    case 'tea':shot(45.5+d*.31,2.04,-13.62,45.8,.73,-17.45,2.57,4.39);break
    case 'studio':shot(18.86,2.29,-11.13+d*.22,14.98,1.02,-10.31,2.9,4.31);break
    case 'conference':shot(4.226-.11*d,2.029,-2.95,2.39,1.39,-1.031,2.74,4.1);break
    case 'salon':shot(26.90+d*.16,2.08,-5.71,30.55,1.42,-3.03,3.42,5.2);break
    case 'press':shot(18.45+d*.16,2.83,-13.73,19.97,1.22,-16.6,3.15,4.6);break
    // Watch across the keyboard from the open end of the writing desk.
    // The offset at the easel keeps the painter beside the canvas in frame.
    case 'music':shot(16.18+.16*d,2.18,-6.16+.13*d,13.54,1.14,-4.35,2.44,3.96);break
    case 'art':shot(7.86+.18*d,2.14,-7.78,9.02,1.13,-4.92,2.55,4.42);break
    case 'kitchen':
     if(group.some(g=>g.club))shot(26.033-.16*d,2.635,-9.795,23.92,1.262,-11.984,2.46,4.31)
     else shot(23.07+.29*d,2.15,-8.25,23.82,1.19,-12.63,2.81,5.24)
     break
    case 'entry':
     if(group.length>5)shot(20.99+d*.1,2.92,-4.7,18.84,1.14,-9.86,4.75,6.86)
     else shot(20.44+d*.14,2.18,-7.5,19,1.11,-10.9,3.12,4.93)
     break
    default:{
     // Preserve the window shot while the room is empty.
     const empty=!group.length,few=group.every(g=>g.root.position.z>-3.53)
     shot(empty?21.83+.26*d:23.42+.14*d,empty?1.69:few?2.12:2.98,
      (empty?-5.66:few?-5.24:-5.97)+.087*d,empty?23.94:23.26,empty?1.23:1.016,-2.77,
      empty?2.96:few?2.03:2.67,empty?3.66:few?2.64:3.29)
    }
   }
  }
  // Cut between distant rooms. Interpolate within a gathering, clipping
  // the moving boom too so it cannot pass behind a column at a corner.
  // At arrival the portrait can be directly across the guest from the
  // trailing camera. A cut avoids flying through the back of their head.
  const reverse=(eye.x-aim.x)*(nextEye.x-nextAim.x)+(eye.z-aim.z)*(nextEye.z-nextAim.z)<-.3
  const cut=first||still||switchLens||change&&(reverse||aim.distanceToSquared(nextAim)>11)
  const close=eye.distanceToSquared(nextEye)+aim.distanceToSquared(nextAim)<.0000004
  const k=cut||close?1:1-Math.exp(-(walking?5:3.6)*dt)
  eye.lerp(nextEye,k);aim.lerp(nextAim,walking?1-Math.exp(-14*dt):k)
  if(cut)aim.copy(nextAim)
  if(walking||k<1){
   const f=clearLine(aim,eye,.14)
   if(f<1)eye.lerp(aim,1-f)
   if(eye.distanceToSquared(aim)<.71)eye.copy(nextEye)
  }
  camera.position.copy(eye)
  camera.lookAt(aim)
  const range=walking?max(1.45,eye.distanceTo(aim)):max(miniature?.25:1,nextEye.distanceTo(nextAim))
  const lens=2*Math.atan(span*height/(2*available*range))*180/PI
  camera.fov=lerp(camera.fov,min(116,lens),k)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  first=false
  return !!walking||eye.distanceToSquared(nextEye)+aim.distanceToSquared(nextAim)>.0025
 }
 function visible(p){return clearLine(eye,p)>.997}
 return {resize,compose,visible}
}
