// Studio light tag. Everything here runs in metres, with +Z forward at
// yaw zero and positive pitch looking down. The browser and room use the
// same immutable plan, even when /live shares an isolate and moves chairs.
import {footprint} from './floor.js'
import {chairHomes} from './chairs.js'

export const EYE=1.56, WALK=3.8, RUN=5.5
export const rules=Object.freeze({
 hp:100,damage:18,head:29,mag:24,cadence:130,reload:1450,respawn:3000,shield:2000,
 duration:180000,limit:15,intermission:6000
})
const {sin,cos,abs,min,max,hypot,sqrt,atan2,floor,ceil}=Math
const W=49,D=20.45,H=5.44,R=.25,cell=2,nx=ceil(W/cell),nz=ceil(D/cell)
const cells=Array.from({length:nx*nz},()=>[]),cover=[],tall=[]
const col=x=>min(nx-1,max(0,floor(x/cell)))
const row=z=>min(nz-1,max(0,floor(-z/cell)))
const nearby=(x,z)=>cells[col(x)+nx*row(z)]
const clamp=(x,r)=>max(-r,min(x,r))

// Movement uses the furniture footprint. Light can travel over desktops,
// chair backs, planters and counters, and under the mobile writing boards.
// The structural shell in floor.js ends at the first six-place workbench.
const firstBench=footprint.findIndex(o=>o.u===3.45/2&&o.v===1.52/2)
function height(o,i){
 if(i<firstBench)return H
 if(o.r===.31)return 1.01
 if(o.r===.27)return .48
 if(o.r===.43)return 1.11
 if(o.r)return o.r>.5?.61:.81
 if(o.x===18.28||o.x===17.34)return 1.833
 if(o.x===8.88)return 1.86 // easel
 if(o.x===13.62&&o.z===-3.62)return 1.18
 if(o.x>20.46&&o.x<21.55&&o.z<-16)return 1.31
 if(o.x>21.55&&o.x<27.10&&o.z<-9.32)return o.z>-11.59&&o.x>26.19?2.04:.96
 if(o.x===21.62||o.x===48.16)return 1.84
 if(o.x===30.37||o.x===45.902)return .43
 return .78
}
for(const [i,o] of footprint.entries()){
 const a={...o,...chairHomes[o.seat]},h=height(a,i)
 const dx=abs(a.c)*a.u+abs(a.s)*a.v+a.r+1,dz=abs(a.s)*a.u+abs(a.c)*a.v+a.r+1
 for(let j=row(a.z+dz);j<=row(a.z-dz);j++)
  for(let k=col(a.x-dx);k<=col(a.x+dx);k++)cells[k+nx*j].push(a)
 const board=h===1.833
 const item={...a,h,lo:board?.503:0,u:board?.505:a.u,v:board?.017:a.v}
 cover.push(item)
 if(h>=EYE)tall.push(item)
}

// A rounded rectangle also represents a disc with zero half-extents.
// For sliding, project the step onto the separating plane at the start
// point. Using the endpoint normal instead lets steps penetrate corners.
function contact(o,x,z,r,out,sx,sz){
 const dx=x-o.x,dz=z-o.z,d=o.r+r
 const u=max(0,abs(dx*o.c-dz*o.s)-o.u),v=max(0,abs(dx*o.s+dz*o.c)-o.v)
 if(u*u+v*v>d*d)return false
 if(!out)return true
 const m=(sx-o.x)*o.c-(sz-o.z)*o.s,n=(sx-o.x)*o.s+(sz-o.z)*o.c
 const p=m-clamp(m,o.u),q=n-clamp(n,o.v),length=sqrt(p*p+q*q)
 if(length){
  const nx=(p*o.c+q*o.s)/length,nz=(q*o.c-p*o.s)/length
  const push=max(0,(sx-x)*nx+(sz-z)*nz-max(0,length-d-1e-6))
  out.x+=nx*push;out.z+=nz*push
 }
 return true
}
export function clear(x,z,r=R){
 if(!(r>=0&&r<=1&&x>=r&&x<=W-r&&z<=-r&&z>=r-D))return false
 for(const a of nearby(x,z))if(contact(a,x,z,r))return false
 return true
}
export function move(x,z,dx,dz){
 const out={x,z},d=hypot(dx,dz)
 if(!d||!Number.isFinite(d)||!clear(x,z))return out
 const count=ceil(min(d,54)/.15),scale=min(1,54/d)/count
 for(let step=0;step<count;step++){
  out.x=x+dx*scale;out.z=z+dz*scale
  let free=false
  for(let pass=0;pass<4;pass++){
   out.x=max(R,min(W-R,out.x));out.z=max(R-D,min(-R,out.z))
   let hit=false
   for(const a of nearby(out.x,out.z))if(contact(a,out.x,out.z,R,out,x,z))hit=true
   if(!hit){free=true;break}
  }
  if(!free&&!clear(out.x,out.z))return {x,z}
  x=out.x;z=out.z
 }
 return out
}

// Clipping a ray to a finite vertical cylinder gives an exact contact
// point even at steep downward angles and when standing very close.
function cylinder(x,z,dx,dy,dz,r,lo,hi){
 const a=dx*dx+dz*dz,b=x*dx+z*dz,c=x*x+z*z-r*r
 const disc=b*b-a*c
 if(disc<0||(a<1e-12&&c>0))return Infinity
 let near=0,far=Infinity
 if(a>=1e-12){
  const s=sqrt(disc)
  near=max(near,(-b-s)/a);far=(-b+s)/a
 }
 if(abs(dy)>1e-9){
  const y0=(lo-EYE)/dy,y1=(hi-EYE)/dy
  near=max(near,min(y0,y1));far=min(far,max(y0,y1))
 }else if(EYE<lo||EYE>hi)return Infinity
 return near<=far?near:Infinity
}
function barrier(p,dx,dy,dz,limit){
 // Outer windows and floor stop the pulse. Horizontal sight checks can
 // skip all the low furniture, including the 60+ task and dining chairs.
 let end=min(limit,dx>0?(W-p.x)/dx:dx<0?-p.x/dx:Infinity,
  dz>0?-p.z/dz:dz<0?(-D-p.z)/dz:Infinity,
  dy>0?(H-EYE)/dy:dy<0?-EYE/dy:Infinity)
 for(const o of dy>=0?tall:cover){
  if(dy<0&&o.h<EYE+dy*end)continue
  const x=p.x-o.x,z=p.z-o.z
  if(o.r){
   end=min(end,cylinder(x,z,dx,dy,dz,o.r,o.lo,o.h))
   continue
  }
  let near=0,far=end
  const u=x*o.c-z*o.s,du=dx*o.c-dz*o.s
  if(abs(du)<1e-9){if(abs(u)>o.u)continue}
  else{
   const a=(-o.u-u)/du,b=(o.u-u)/du
   near=max(near,min(a,b));far=min(far,max(a,b))
   if(near>far)continue
  }
  const v=x*o.s+z*o.c,dv=dx*o.s+dz*o.c
  if(abs(dv)<1e-9){if(abs(v)>o.v)continue}
  else{
   const a=(-o.v-v)/dv,b=(o.v-v)/dv
   near=max(near,min(a,b));far=min(far,max(a,b))
   if(near>far)continue
  }
  if(abs(dy)>1e-9){
   const a=(o.lo-EYE)/dy,b=(o.h-EYE)/dy
   near=max(near,min(a,b));far=min(far,max(a,b))
  }else if(o.h<EYE)continue
  if(near<=far)end=near
 }
 return end
}
export function visible(p,q){
 // A non-normalized direction makes the target exactly t=1.
 return barrier(p,q.x-p.x,0,q.z-p.z,1)>=1
}
export function trace(p,players){
 const pitch=p.pitch||0,dx=sin(p.yaw)*cos(pitch),dz=cos(p.yaw)*cos(pitch),dy=-sin(pitch)
 let distance=barrier(p,dx,dy,dz,60),target=null,head=false
 for(const q of players){
  if(q===p||q.id===p.id||q.hp<=0)continue
  const x=p.x-q.x,z=p.z-q.z
  if(x*x+z*z>(distance+.31)**2)continue
  const body=cylinder(x,z,dx,dy,dz,.294,.025,1.477)
  const crown=cylinder(x,z,dx,dy,dz,.183,1.477,1.785)
  const t=min(body,crown)
  if(t>=distance)continue
  distance=t;target=q;head=crown<body
 }
 return {x:p.x+distance*dx,y:EYE+distance*dy,z:p.z+distance*dz,distance,target,head}
}

// Open on a seven-metre view down the broad aisle, then favour flanking
// routes with a nearby opponent but space to get oriented after a tag.
const pads=[
 [18.52,-15.08],[18.52,-8.08],[10.1,-12.43],[24.61,-6.66],
 [13.9,-14.54],[19.3,-4.8],[10.1,-8.11],[17.67,-12.27],[14.3,-8.32],
 [7.2,-13.3],[6,-5.39],[2.3,-8.03],[2.43,-13.16],[14,-18.92],[21.23,-9.49],
 [25.4,-8.3],[28.81,-8.1],[30.68,-5.68],[19.62,-18.36],[31.32,-2.09],
 [5.07,-18.95],[38.43,-12.03],[40.69,-14.66],[44.74,-12.81],[42.7,-17.15],
 [33.89,-9.18],[37.1,-12.97],[45.66,-14.52]
].map(([x,z])=>({x,z})).filter(p=>clear(p.x,p.z,.32))
function facing(p,q){
 const dx=q.x-p.x,dz=q.z-p.z
 return {...p,yaw:atan2(dx,dz),pitch:atan2(.25,hypot(dx,dz))}
}
export function spawn(players,id,opener=false){
 const active=Array.from(players).filter(p=>p.id!==id&&p.hp>0&&Number.isFinite(p.x)&&Number.isFinite(p.z))
 if(!active.length)return facing(pads[0],pads[1])
 if(active.length===1&&hypot(active[0].x-pads[0].x,active[0].z-pads[0].z)<1.5)return facing(pads[1],active[0])
 let best=-Infinity,result
 for(const pad of pads){
  let nearest=Infinity,range=Infinity,other,sights=0,closest
  for(const q of active){
   const d=hypot(q.x-pad.x,q.z-pad.z)
   if(d<nearest){nearest=d;closest=q}
   if(d<19&&visible(pad,q)){
    sights++
    if(d<range){range=d;other=q}
   }
  }
  const score=Math.random()*2.3-abs(nearest-7)*.71-max(0,4.5-nearest)*6+
   (sights?(opener?6:2.2)-.55*abs(sights-2)-abs(range-7)*.26:-3)
  if(score>best){best=score;result=facing(pad,other||closest)}
 }
 return result
}
