// Keep the visitor's look direction independent of the ghost's animation,
// room labels and server acknowledgements. Input is displacement, never
// angular velocity. A released drag has zero residual motion, even at low FPS.
import {MathUtils,Vector3} from 'three'
const {clamp,lerp,smoothstep}=MathUtils
const {atan2,sin,cos,min,max,exp,abs,atan}=Math

// Each section of the arm needs its own clearance. For a thin pillar
// sweeping across a long arm, a single ray or successive wider rays can
// shorten the camera by metres in one frame. Take the minimum
// of distance along the arm + softened gap to each nearby oriented box.
// The hard line check at the end is the last word at a corner.
function roomForArm(blocks,aim,dir,length){
 let safe=length
 for(const o of blocks){
  const x=aim.x-o.x,z=aim.z-o.z
  if(abs(x)>length+o.u+o.v+1||abs(z)>length+o.u+o.v+1)continue
  const a=x*o.c-z*o.s,b=x*o.s+z*o.c
  const u=dir.x*o.c-dir.z*o.s,v=dir.x*o.s+dir.z*o.c
  for(let t=0;t<safe;t+=.08){
   const gap=max(abs(a+t*u)-o.u,abs(b+t*v)-o.v,aim.y+t*dir.y-o.h)
   safe=min(safe,t+max(0,gap-.09)*4.1)
  }
 }
 return safe
}

export function ghostCamera(camera,eye,aim,clearLine,blocks){
 const end=new Vector3()
 let auto=false,routing=false
 let yaw=0,tilt=0,orbit=0,reach=0,level=0,inside=false,changed=false
 function turn(angle){
  auto=false
  yaw=atan2(sin(yaw+angle),cos(yaw+angle))
  changed=true
 }
 function pan(dx,dy,touch){
  // A 160 px mouse drag turns 14°, a thumb swipe of the same length 29°.
  const scale=touch?.0032:.00155
  turn(dx*scale)
  if(inside)tilt=clamp(tilt+dy*scale*.8,-1.02,.98)
  else orbit=clamp(orbit-dy*scale*.72,.085,.98)
 }
 function compose(g,firstPerson,join,width,height,dt,still){
  const a=g.root.position
  const head=a.y+(g.pose==='meditate'?.8:g.pose==='sit'||g.pose==='work'?1.2:1.55)
  const cut=join||inside!==firstPerson
  if(join){
   yaw=g.heading;tilt=-.11;orbit=.49
  }
  // Only a floor-plan journey may guide the camera. A drag or turn
  // immediately takes over, even if the route rounds another corner.
  if(g.walking&&(join||!routing))auto=true
  routing=!!g.walking
  if(auto&&routing&&!still){
   const diff=atan2(sin(g.heading-yaw),cos(g.heading-yaw))
   yaw+=clamp(diff*(1-exp(-dt*3)),-dt*.95,dt*.95)
  }
  const previous=level,oldReach=reach
  inside=firstPerson
  // Follow the physical stance, never the floating veil, speech or blink.
  level=cut||still||abs(level-head)<.0005?head:lerp(level,head,1-exp(-dt*9))
  const x=sin(yaw),z=cos(yaw)
  if(inside){
   eye.set(a.x,level,a.z)
   aim.set(a.x+x*cos(tilt),level+sin(tilt),a.z+z*cos(tilt))
  }else{
   // Collapse the boom along its own axis instead of suddenly choosing
   // another side of the subject at a wall. Pull in before clipping a
   // column, then let the lens slide back out gradually.
   const length=min(3.5,1.90/sin(orbit))
   aim.set(a.x,level-.20,a.z)
   end.set(-x*cos(orbit),sin(orbit),-z*cos(orbit))
   eye.copy(aim).addScaledVector(end,length)
   const safe=min(roomForArm(blocks,aim,end,length),clearLine(aim,eye,.05)*length)
   reach=cut||still||safe-reach<.002?safe:lerp(reach,safe,1-exp(-dt*5))
   // At very close quarters lift to the eye line and fade our own veil,
   // preserving the same viewing angle and avoiding a face full of fabric.
   aim.y+=.20*(1-smoothstep(reach,.36,1.65))
   eye.copy(aim).addScaledVector(end,reach)
   if(reach<.01)aim.sub(end)
   g.actor?.fade?.(smoothstep(reach,.48,1.45))
  }
  // A lens depends on the viewport alone. Opening a sheet shifts the
  // optical centre but never widens the field of view into a fisheye.
  camera.fov=clamp(2*atan((inside?1.06:.93)*height/width)*180/Math.PI,inside?52:49,inside?72:66)
  camera.position.copy(eye);camera.lookAt(aim)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const moving=changed||g.walking||g.local||abs(previous-level)>.0001||abs(oldReach-reach)>.0001
  changed=false
  return !!moving
 }
 return {compose,pan,turn,facing:()=>yaw,changed:()=>changed}
}
