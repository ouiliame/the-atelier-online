// Player space is +Z forward, +Y up; positions are in metres.
import * as T from 'three'
import {objects} from './objects.js'
import {spots} from './floor.js'
import {moves} from './combat.js'
const pads=spots.filter(s=>s.kind==='tea').sort((a,b)=>a.x-b.x)
import {playableRig} from '../../atelier/viewer/people.js'
import {tools} from '../../atelier/viewer/decor.js'
import {torsoPose,reach,plant,aim,v3,quat,turned,framed} from '../../atelier/viewer/skeleton.js'
import {portraitInputs} from '../../atelier/viewer/complexion.js'
import {hand,handSocket,weapon} from '../../atelier/viewer/portraits.js'

const {PI,sin,cos,exp,sqrt,max,min,abs,floor}=Math,tau=2*PI
const V=v3,Q=turned
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b),mix=T.MathUtils.lerp
const styles=[
 ['Rust','#8e392c',0,'bun',0x9a6850,0x241b19],
 ['Navy','#344555',1,'curls',0x754a38,0x1e181a],
 ['Cream','#e8d8ba',2,'waves',0xe5b594,0x9c7954],
 ['Sage','#6b8078',4,'crop',0xd59f7b,0x2b201e],
 ['Plum','#6e3143',5,'bob',0xb98468,0x331f19],
 ['Sand','#95785b',6,'cap',0x90614c,0x241817],
 ['Pine','#2c544a',8,'tail',0xdfaa85,0x402220],
 ['Denim','#5877a2',11,'short',0xe0b092,0x664333]
]
// The watch HUD draws its small portraits from the same wardrobe as the rig.
export const avatarStyles=styles.map(([name,color,,cut,skin,hair])=>({name,color,cut,skin,hair}))

// Nothing here keeps state between frames. A person's habits come from
// hashed time slots, so a late visitor or a hidden tab sees the same moment.
const chance=(slot,seed)=>{const x=sin(slot*127.1+seed*311.7)*43758.5453;return x-floor(x)}
// Hold a value from 0 to 1, then ease to the next one over the last part.
function hold(t,every,seed,ease=.2){
 const slot=floor(t/every)
 return mix(chance(slot,seed),chance(slot+1,seed),smooth(t/every-slot,1-ease,1))
}

// Ways to stand with nothing in your hands. Each wrist is given from the
// hips in the chest frame, then fingers, palm, and how far the hand curls.
// The first of each pair is the right hand.
const at=(x,y,z,dx,dy,dz,px,py,pz,curl)=>({x,y,z,curl,q:aim(dx,dy,dz,px,py,pz).clone()})
const both=(x,y,z,dx,dy,dz,px,py,pz,curl)=>[at(-x,y,z,-dx,dy,dz,-px,py,pz,curl),at(x,y,z,dx,dy,dz,px,py,pz,curl)]
const loose=both(.243,-.052,.085,-.06,-1,.2,-1,-.1,-.42,.34)
const pocket=both(.203,.012,.044,-.2,-1,.2,-1,0,-.2,.2)
const clasped=[at(-.066,.038,.186,.86,-.5,.1,.1,-.2,-1,.3),at(.05,.062,.222,-.86,-.5,.06,.1,-.2,-1,.42)]
const elbow=[at(-.236,-.03,.112,.02,-1,.28,1,-.1,-.4,.36),at(-.062,.152,.196,-1,.1,-.1,-.1,-.3,-1,.62)]
const thinking=[at(-.052,.462,.196,.12,.95,-.2,.2,-.3,-1,1.02),at(-.036,.168,.2,-1,.06,-.1,-.1,.5,-1,.5)]
const stances=[loose,clasped,pocket,[pocket[0],loose[1]],elbow,[loose[0],pocket[1]],thinking,clasped]
// Step on by one to five places, so nobody repeats a stance in a row.
const stanceAt=(slot,who)=>stances[(slot*3+floor(chance(slot,who+9)*3)+who*5)%stances.length]
// Seated on a sofa, hands meet in the lap or rest along the thighs.
const lap=[at(-.056,.075,.235,.8,-.42,.36,.1,-.7,-.7,.34),at(.045,.1,.262,-.8,-.42,.3,.1,-.7,-.7,.42)]
const mixHand=quat().clone(),mixAt=new T.Vector3()
// Interpolate one hand between two stances, swinging clear of the body.
function between(a,b,u,s,point){
 const swing=a===b?0:sin(PI*u)
 mixHand.copy(a.q).slerp(b.q,u)
 return mixAt.copy(point(mix(a.x,b.x,u)+s*.05*swing,mix(a.y,b.y,u),mix(a.z,b.z,u)+.06*swing))
}
function curl(m,amount,sway=0){
 for(let k=0;k<5;k++)for(let j=0;j<3;j++)
  m.fingers[k][j].rotation.x=k===4?.05+.16*amount:(amount+.035*k+sway*sin(k*1.7))*(j===1?1.15:j?.62:.8)
}

// Eyes rest on one thing, jump, and rest again. Lids close faster than they
// open, at uneven intervals, with an occasional second blink.
function lively(t,seed,face,eyes,calm,down){
 const slot=floor(t/3.6),when=.5+2.3*chance(slot,seed),x=t-slot*3.6-when
 const lid=x=>x<0?exp(-x*x/.0021):exp(-x*x/.0098)
 face[0]=min(1,lid(x)+(chance(slot,seed+5)>.8?.9*lid(x-.34):0))
 // The resting face is a contented one. At a distance neutral reads as stern.
 face[2]=min(1,face[2]+.16)
 const jump=(every,n)=>hold(t,every,seed+n,.035)-.5
 eyes.x=calm*(3.1*jump(1.9,11)+.5*jump(.63,12))
 eyes.y=-1.9*down+calm*(1.5*jump(2.3,13)+.35*jump(.71,14))
}

// Position a hinge in the plane spanned by the target and the knee pole.
// Use the rig's length and half-angle fold to keep both trouser legs fitted.
function place(bone,world){
 bone.p.copy(bone.position).applyQuaternion(bone.parent.q).add(bone.parent.p)
 bone.q.copy(world)
 bone.quaternion.copy(bone.parent.q).invert().multiply(world)
}
function leg(r,m,ankle,foot,toe,pole){
 const hip=V().copy(m.leg.position).applyQuaternion(r.hips.q).add(r.hips.p)
 const axis=V().copy(ankle).sub(hip),a=r.thigh,b=r.tibia,d=T.MathUtils.clamp(axis.length(),abs(a-b)+.001,a+b-.00032)
 axis.normalize()
 pole.addScaledVector(axis,-pole.dot(axis)).normalize()
 const dist=(a*a-b*b+d*d)/(2*d)
 const knee=V().copy(hip).addScaledVector(axis,dist).addScaledVector(pole,sqrt(max(0,a*a-dist**2)))
 const X=V().crossVectors(pole,axis).normalize()
 const Y=V().copy(hip).sub(knee).normalize()
 const q=framed(X,Y,V().crossVectors(X,Y))
 Y.copy(knee).sub(hip).addScaledVector(axis,-d).normalize()
 const p=framed(X,Y,V().crossVectors(X,Y))
 place(m.leg,q);place(m.shin,p);place(m.knee,quat().copy(q).slerp(p,.5))
 place(m.foot,foot);place(m.toe,toe)
}

function sit(r,t,lotus,breath,station,seed,calm){
 const h=lotus?.126:.564
 // Sink back, lean in, and settle again. A meeting table holds the lean.
 const board=station==='board',lounge=!lotus&&!board
 const lean=lounge?calm*(hold(t,11.3,seed+21,.16)-.42):0
 const tilt=lotus?0:calm*.03*(hold(t,8.7,seed+22,.2)-.5)
 const look=lotus?0:calm*.44*(hold(t,4.9,seed+23,.1)-.5)
 const point=torsoPose(r,V(.008*sin(t*.91),h,0),Q(-.034),
  lotus?.043-.021*breath:(board?.17:.075+.27*lean)+.016*breath,.028*sin(t*.82)+.25*look,.006*breath+tilt,
  lotus?.163:.03-.2*lean,look,-tilt,breath)
 const together=lounge?smooth(hold(t,13.7,seed+24,.09),.46,.54):0
 for(let i=0;i<2;i++){
  const m=r.limbs[i],s=m.s
  if(lotus){
   const foot=Q(0,-s*(s<0?1.73:2.09),-s*.26)
   leg(r,m,V(-s*.018,.095,s<0?.49:.284),foot,foot,V(s,-.035,.074))
  }else plant(r,m,.15*s,.355+.043*s,.133*s,0)
  if(board){
   // Forearms along the edge of the table, one hand over the other.
   const wrist=V(s<0?-.062:.068,.779+.004*breath+(s>0?.018:0),s<0?.34:.366)
   curl(m,.22)
   reach(r,m,wrist,aim(-s*.93,-.05,.36,0,-1,-.1),V(.5*s,-1,-.3),true,true,.2*breath)
   continue
  }
  const hand=V().copy(m.shin.p).lerp(m.leg.p,lotus?.25:.33-.1*lean)
  hand.x+=.003*s;hand.y+=.093
  if(together>0){
   const both=lap[i],folded=point(both.x,both.y-.02,both.z)
   // Keep the clasp above the thighs while the back leans in or out.
   folded.y=max(folded.y,h+.112)
   curl(m,mix(.16,both.curl,together))
   const rest=turned(.17,-s*.25,s*.112,'XYZ').slerp(both.q,together)
   reach(r,m,hand.lerp(folded,together),rest,V(.423*s,-1,-.425),false,false,.39*breath)
  }else reach(r,m,hand,turned(.17,-s*.25,s*.112,'XYZ'),V(.423*s,-1,-.425),false,false,.39*breath)
 }
}

// Put the actual pair beside the mat. The footwear in this wardrobe is
// authored in the feet's neutral bind frame, so it needs no second skeleton.
function shoesOff(root,body,r,ids){
 const g=new T.BufferGeometry(),src=body.geometry
 const map=new Map(),remapped=[]
 for(const id of ids){
  if(!map.has(id))map.set(id,map.size)
  remapped.push(map.get(id))
 }
 for(const key of ['position','color','normal','uv']){
  const a=src.attributes[key],b=new T.BufferAttribute(new Float32Array(a.itemSize*map.size),a.itemSize)
  for(const [i,j] of map)b.copyAt(j,a,i)
  g.setAttribute(key,b)
 }
 g.setIndex(remapped)
 const pair=new T.Mesh(g,body.material)
 pair.name='Shoes at the rug'
 const floorY=.089-r.limbs[0].foot.origin.y
 pair.rotation.y=-.257
 root.add(pair)
 const knit=new T.MeshStandardMaterial({color:0x797269,roughness:.97})
 const socks=r.limbs.map(m=>{
  const p=[],index=[]
  const profile=[[-.053,.004,.003,-.021],[-.044,.029,.046,-.017],[-.026,.037,.061,-.018],[.011,.038,.062,-.018],[.044,.039,.044,-.03],[.084,.042,.033,-.042],[.123,.047,.028,-.05],[.149,.044,.023,-.053],[.17,.031,.021,-.054],[.185,.003,.004,-.057]]
  for(const [j,[z,w,h,y]] of profile.entries())for(let n=0;n<=24;n++){
   const a=tau*n/24,at=p.length/3
   p.push(w*sin(a),y+h*cos(a),z)
   if(n&&j)index.push(at-26,at-1,at-25,at-25,at-1,at)
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3));mesh.setIndex(index);mesh.computeVertexNormals()
  const sock=new T.Mesh(mesh,knit);m.foot.add(sock);return sock
 })
 return {knit,show(on){
  pair.visible=on
  if(on){
   // Reserve one place per cushion for shoes, just off the short edge
   // of the rug. The row is fixed in world space, even as guests rotate.
   const {x,y,z}=root.position
   const pad=y>.1?pads.findIndex(p=>Math.hypot(x-p.x,z-p.z)<.05):-1
   if(pad>=0){
    const theta=root.rotation.y,dx=45.9+.35*(pad-(pads.length-1)/2)-x,dz=-15.29-z
    pair.position.set(dx*cos(theta)-dz*sin(theta),floorY+.012-y,dx*sin(theta)+dz*cos(theta))
    pair.rotation.y=.075*sin(pad*31)-theta
   }else{
    pair.position.set(.578,floorY,-.069)
    pair.rotation.y=-.257
   }
  }
  for(const sock of socks)sock.visible=on
 }}
}

// Reuse the studio's practice weapon and its sculpted grasp. Place the two
// hands around the hilt. Sort the relaxed fingers to the end of the
// body's index once so swapping to the grip takes no mesh allocation.
function equipment(root,body,r,skin){
 const set=new T.Group(),blade=weapon('jacket')
 set.name='Sword practice';root.add(set);set.add(blade)
 const tint=new T.Color(skin),source=new T.Color(0xd9a378)
 const grips=r.limbs.map(({s})=>{
  const palm=hand('jacket',-s).palm
  palm.traverse(o=>{
   if(o.isMesh)o.material.color.setRGB(tint.r/source.r,tint.g/source.g,tint.b/source.b)
  })
  set.add(palm)
  return {palm,socket:handSocket(-s)}
 })
 const g=body.geometry,idx=g.index.array,joints=g.attributes.skinIndex
 const hands=new Set(r.bones.filter(b=>b.name.includes('Hand')).map(b=>b.index))
 const finger=i=>hands.has(joints.getX(i))||hands.has(joints.getY(i))
 const ends=[],shoe=[]
 const feet=r.limbs.map(m=>m.foot.index)
 let count=0
 for(let i=0;i<idx.length;i+=3){
  if(feet.includes(joints.getX(idx[i])))shoe.push(idx[i],idx[i+1],idx[i+2])
  else if(finger(idx[i]))ends.push(idx[i],idx[i+1],idx[i+2])
  else{idx[count++]=idx[i];idx[count++]=idx[i+1];idx[count++]=idx[i+2]}
 }
 idx.copyWithin(shoe.length,0,count)
 idx.set(shoe,0)
 count+=shoe.length
 idx.set(ends,count)
 const socks=shoesOff(root,body,r,shoe)
 const edge=new T.Vector3(),grip=blade.position,side=new T.Vector3(),mat=new T.Matrix4()
 function visible(on,meditating,gripped=false){
  set.visible=on
  socks.show(meditating)
  const start=meditating?shoe.length:0
  g.setDrawRange(start,(on||gripped?count:idx.length)-start)
 }
 function guard(breath,{hit,wind,parry, thrust, counter, burst, arc, rising}){
  const pitch=.55-.615*hit+.74*wind+.593*parry+.009*breath+.155*thrust+.194*counter-.316*(burst-hit*burst)+.112*rising
  const yaw=.069-.042*hit-.64*wind-.475*parry+arc
  edge.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
  blade.quaternion.copy(Q(-pitch,yaw,1.28-.396*parry+.31*hit-.63*counter+.55*arc-.36*thrust))
  const offX=-.062-.107*wind+.035*hit+.174*parry+.191*arc
  const offY=-.157+.129*hit+.22*wind+.176*parry+.009*breath-.084*counter+.059*thrust+.037*rising
  const offZ=.397+.154*hit-.082*wind-.117*thrust
  grip.copy(r.ribs.p).add(V(offX,offY,offZ).multiplyScalar(r.h))
  // Both wrists share a rigid grip. Resolve out-of-reach targets against
  // each shoulder before the final IK pass, never stretching a forearm.
  for(let pass=0;pass<3;pass++){
   let retry=false
   for(const [i,m] of r.limbs.entries()){
    const s=m.s,{palm,socket}=grips[i],center=palm.position.copy(grip).addScaledVector(edge,-s*.056)
    const normal=V(-s*.65,.54,.25)
    normal.addScaledVector(edge,-normal.dot(edge)).normalize()
    side.crossVectors(normal,edge)
    palm.quaternion.setFromRotationMatrix(mat.makeBasis(side,normal,edge))
    const wrist=socket.clone().applyQuaternion(palm.quaternion).add(center)
    reach(r,m,wrist,[.22,-s*.52,s*1.18],V(.84*s,-.91,-.19),false,false,.12*breath+parry)
    const diff=m.hand.p.clone().sub(wrist)
    if(pass<2&&diff.lengthSq()>1e-7){grip.add(diff);retry=true}
   }
   if(!retry)break
  }
 }
 return {visible,guard,set,socks}
}

// Use the same contact times as authoritative damage and parry scoring.
// Wind-up and recovery share endpoints with the resting guard. The flurry
// crosses center once for every hit and reverses direction in between.
function fencing(action,age){
 if(action!=='guard'&&!Object.hasOwn(moves,action))return null
 const timing=moves[action],end=(timing?.duration||0)/1000
 const contact=(timing?.hits[0]?.[0]||0)/1000
 const pulse=(a,b,c,d)=>smooth(age,a,b)*(1-smooth(age,c,d))
 let hit=0,wind=0,parry=0,thrust=0,counter=0,burst=0,arc=0,rising=0
 if(action==='strike'){
  hit=pulse(.134,contact,contact+.032,end)
  wind=pulse(0,.141,.15,.3)
 }else if(action==='block'){
  parry=pulse(0,.115,end-.167,end)
 }else if(action==='lunge'){
  thrust=pulse(.187,contact,contact+.089,end)
  hit=pulse(.237,contact,contact+.074,end)
  wind=.51*pulse(0,.181,.198,.387)
 }else if(action==='riposte'){
  counter=pulse(.08,contact,contact+.053,end)
  hit=pulse(.068,contact,contact+.04,end)
  parry=.88*pulse(0,.066,.068,.199)
  arc=.451*pulse(.195,.34,.368,.659)
 }else if(action==='flurry'){
  burst=pulse(0,.155,timing.hits.at(-1)[0]/1000+.054,end)
  const turn=(age-contact)*PI/(timing.hits[1][0]/1000-contact)
  hit=burst*(.55+.45*cos(turn)**2)
  arc=.705*burst*sin(turn)
  rising=burst*cos(turn)
 }
 return {hit,wind,parry,thrust,counter,burst,arc,rising}
}

// Store a contact in world space until toe-off. The server can blend
// positions at a different rate from the render loop, so elapsed time alone
// cannot predict the displacement of a planted foot. Carry the residual
// into the swing and clear it before the next contact.
function pinFoot(lock,p,yaw,swing,root,weight){
 const a=root.rotation.y,c=cos(a),s=sin(a)
 if(!weight)lock.set=false
 if(swing===0){
  if(!lock.set){
   lock.x=root.position.x+c*p.x+s*p.z
   lock.z=root.position.z-s*p.x+c*p.z
   lock.yaw=a+yaw
   lock.set=true
  }
  const x=lock.x-root.position.x,z=lock.z-root.position.z
  lock.dx=T.MathUtils.clamp(c*x-s*z-p.x,-.082,.082)
  lock.dz=T.MathUtils.clamp(s*x+c*z-p.z,-.128,.128)
  const diff=lock.yaw-a-yaw
  lock.turn=T.MathUtils.clamp(Math.atan2(sin(diff),cos(diff)),-.27,.27)
 }else lock.set=false
 const k=weight*(1-smooth(swing,0,.87))
 p.x+=k*lock.dx;p.z+=k*lock.dz
 return yaw+lock.turn*k
}

function footstep(foot,s,phase,freq,v,walk,run,combat,lock,root,pin){
 const cycle=(phase+(s>0?.5:0))%1,duty=min(.545,(.643-.044*run)*freq/max(.01,v))
 const swing=max(0,(cycle-duty)/(1-duty)),stand=min(1,cycle/duty)
 const span=v*duty/freq
 const recurve=swing*(1-swing)*(1-2*swing)
 const offset=cycle<=duty?span*(.5-stand):span*(smooth(swing,0,1)-.5)-v/freq*(1-duty)*recurve
 // Heel folds behind the knee, then the shin swings through. Lift peaks
 // before the thigh passes vertical, keeping the toes low on the return.
 const arch=sin(PI*(swing+(.062+.068*run)*sin(PI*swing)))**1.72
 const rise=smooth(stand,.57,1)*(1-smooth(swing,.15,.829))
 const land=1-smooth(stand,0,.26)+smooth(swing,.677,1)
 const pitch=walk*((.394+.62*run)*rise-(.166-.104*run)*land)
 const thrust=combat?.thrust||0
 let yaw=s*(.13-.081*walk+(combat?.156:0))
 const p=foot.p.set(s*((combat?.177:.119)-walk*.036),.089+(.048+.133*run)*arch*walk,offset-s*(1-walk)*(combat?.248:.035))
 p.z-=.044*run+.141*run*sin(PI*swing)**2
 p.y+=.042*run*smooth(swing,.532,.84)*(1-smooth(swing,.84,1))
 if(thrust&&s<0){
  p.z+=thrust*.269;p.y+=.071*sin(thrust*PI)
  yaw*=1-.7*thrust
 }
 yaw=pinFoot(lock,p,yaw,swing,root,pin)
 foot.roll.copy(Q(pitch,yaw))
 const ball=pitch>0?.137:-.058
 p.add(V(0,-.089,ball).applyQuaternion(Q(0,yaw))).sub(V(0,-.089,ball).applyQuaternion(foot.roll))
 foot.toe.copy(Q(pitch*(pitch<0?1:smooth(swing,0,.26)),yaw))
 return foot
}

// Pivot the enamel can about its handle. The water follows short ballistic
// trajectories from the rose, batched into one instanced draw.
function watering(root){
 const group=new T.Group(),can=new T.Group()
 group.name='Water the palm';can.name='Sage enamel can';root.add(group);group.add(can)
 const kit=tools(can),green=0x396d62,brass=0xd09d56
 kit.lathe([0,0,0],[[.001,-.216],[.066,-.216],[.079,-.209],[.081,-.184],[.082,-.094],[.079,-.079],[.072,-.072],[.039,-.062],[.036,-.067],[.039,-.084],[.002,-.092]],green,'satin',36)
 kit.band([0,0,-.206],.08,.0027,brass,'metal')
 kit.band([0,0,-.063],.038,.002,brass,'metal')
 kit.cord([[-.071,0,-.084],[-.088,0,-.026],[-.074,0,-.003],[-.046,0,0],[.046,0,0],[.074,0,-.003],[.088,0,-.026],[.071,0,-.084]],.006,green,'metal',32)
 kit.cylinder([0,0,0],.011,.117,0xaa6f3f,'satin',16,[0,PI/2,0])
 kit.cord([[0,-.066,-.174],[0,-.104,-.158],[0,-.215,-.076],[0,-.279,-.046]],.013,green,'metal',19)
 const rose=new T.Vector3(0,-.041,.292),tilt=.288
 kit.cylinder([0,-.281,-.045],.018,.026,brass,'metal',20,[PI/2-tilt,0,0])
 kit.cylinder([0,-.292,-.041],.024,.014,brass,'metal',24,[PI/2-tilt,0,0])
 kit.flush()
 const rain=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({
  color:0x9bdaff,emissive:0x184c70,roughness:.18,transparent:true,opacity:.73,depthWrite:false
 }),94)
 rain.name='Falling droplets';rain.frustumCulled=false;group.add(rain)
 const drop=new T.Object3D(),y=new T.Vector3(0,1,0),velocity=new T.Vector3()
 function pour(m,t,age){
  const flow=smooth(age,.18,.57)
  const q=m.hand.q.clone().multiply(Q(PI/2))
  can.position.copy(m.hand.p).add(V(0,-.023,.067).applyQuaternion(q))
  can.quaternion.copy(q)
  const source=rose.clone().applyQuaternion(q).add(can.position)
  const direction=V(0,sin(tilt),cos(tilt)).applyQuaternion(q)
  let count=0
  for(let i=0;i<94;i++){
   const a=(t*.96+.6127*i)%1,life=.335*a
   if(age<.34+life||flow<.01)continue
   velocity.copy(direction).multiplyScalar(.71+.06*sin(i*81))
   velocity.x+=.087*sin(i*15)
   velocity.z+=.073*cos(i*42)
   drop.position.copy(source).addScaledVector(velocity,life)
   drop.position.y-=4.905*life*life
   if(drop.position.y<.18)continue
   velocity.y-=9.81*life
   drop.quaternion.setFromUnitVectors(y,velocity.normalize())
   const size=(.0026+.00088*sin(i*54))*flow
   drop.scale.set(size,size*(1.94+2.8*a),size)
   drop.updateMatrix()
   rain.setMatrixAt(count++,drop.matrix)
  }
  rain.count=count
  rain.instanceMatrix.needsUpdate=true
 }
 return {group,pour}
}

export function avatar(style=0){
 const index=Math.abs(Math.trunc(style))%styles.length
 const [name,,seed,hairdo,skin,hair]=styles[index]
 const {body,rig:r,gesture,brushFrame}=playableRig(seed,{hairdo,skin,hair})
 const root=new T.Group()
 root.name='Player · '+name
 root.add(body)
 const portrait=r.skull.children[0],face=portrait.children[0]
 const items=objects(root,r,portrait,gesture,brushFrame)
 const sword=equipment(root,body,r,skin),watercan=watering(root)
 let phase=.262,last=null,velocity=0,travel=false
 const previous=new T.Vector3()
 const locks=r.limbs.map(()=>({set:false,dx:0,dz:0,turn:0}))
 const feet=r.limbs.map(()=>({p:new T.Vector3(),roll:new T.Quaternion(),toe:new T.Quaternion()}))
 const morph=face.morphTargetInfluences,eyes=portraitInputs(face.material).gaze
 // The scene can turn the eyes and quiet the body without a wider API.
 r.eyes=eyes;r.calm=false;r.keys=null
 // Also called for a guest on a tea cushion who is not meditating.
 r.wake=(t,down=0)=>{
  portrait.perform(t)
  lively(t+index*1.37,habit,morph,eyes,r.calm?.25:1,down)
 }
 const bench={y:.7575,z:.49},own={y:.7545,z:.474},table={y:.7735,z:.392}
 const habit=index*3.7+1.3
 function pose(t,speed=0,action='idle',age=0,station=''){
  const dt=last===null?0:T.MathUtils.clamp(t-last,0,.124)
  const delta=previous.distanceTo(root.position)
  previous.copy(root.position)
  const free=action==='idle'||action==='wave'||action==='walk'||action==='run'
  if(!free||last===null||t<last||delta>.76){
   for(const lock of locks)lock.set=false
   travel=false
   velocity=0
  }else if(delta>.00016)travel=true
  const move=free?T.MathUtils.clamp(speed,0,4.3):0
  velocity=last===null?move:mix(velocity,move,1-exp(-dt*(move>velocity?17:23)))
  if(!free||velocity<.018){
   velocity=0;phase=.262;travel=false
   for(const lock of locks)lock.set=false
  }
  last=t
  const v=velocity,walk=smooth(v,0,.96),run=smooth(v,1.77,3.47)
  const freq=(.696+.229*v+.103*run)/Math.sqrt(r.h)
  if(v>0)phase=(phase+freq*dt*min(1,v/.32))%1
  const pin=travel?smooth(v,.055,.74):0
  const time=t+index*1.37,breath=sin(1.815*time)
  const armed=fencing(action,age)
  const {hit=0,wind=0,parry=0,thrust=0,counter=0,arc=0}=armed||{}
  const bow=action==='bow'?smooth(age,0,.51)*(1-smooth(age,.77,1.42)):0
  const wave=action==='wave'?smooth(age,0,.29):0
  const water=action==='water'?smooth(age,0,.38):0
  sword.visible(!!armed,action==='meditate')
  watercan.group.visible=action==='water'
  const calm=r.calm?.25:1
  r.wake(t,action==='work'||action==='read'||action==='print'||action==='paint'?1:0)
  if(action==='meditate')morph[0]=1
  r.keys=action==='work'?station==='bench'?bench:station==='own'?own:table:null
  for(let i=0;i<2;i++)for(let k=0;k<5;k++)for(let j=0;j<3;j++){
   const b=r.limbs[i].fingers[k][j],right=i===0
   b.rotation.x=(k===4?.04:wave&&right?.021:.161+.043*k+.37*run)*(j===1?1.22:.77)
   if(action==='water'&&right)b.rotation.x=k===4?.27:j===0?.724:j===1?1.21:.68
  }
  if(items.pose(action,t,age,station))return
  if(action==='dance'||action==='play'||action==='print'){
   gesture(action,t)
   return
  }
  if(action==='sit'||action==='meditate'){
   sit(r,time,action==='meditate',breath,station,habit,calm)
   return
  }
  const stride=tau*phase,forward=cos(stride-.16),sway=sin(stride)
  // Weight rests on one leg for a while, then the other. The hip rises over
  // the standing leg, the shoulders answer it, and the free knee softens.
  const still=armed?0:(1-walk)*(1-bow)
  const stance=calm*Math.tanh(4.2*(hold(time,8.3,habit,.17)-.5))*still
  const side=.036*stance+.007*still*sin(time*.993)-walk*.032*sway
  const hipZ=.086*hit-.069*bow-.027*parry+.151*thrust+.024*counter
  const pelvis=Q(.011*breath,.111*walk*forward+(armed?.182:0)-.05*stance,.04*sway*walk+.05*stance)
  for(let i=0;i<2;i++)footstep(feet[i],r.limbs[i].s,phase,freq,v,walk,run,armed,locks[i],root,pin)
  const compression=mix(.017*cos(2*stride-.076),.026*cos(2*stride-1.73),run)
  let hipY=(.928+.034*still)*r.h-(.022+.009*run+compression)*walk-(armed?.092:0)-.05*hit-.063*thrust+.014*counter
  for(let i=0;i<2;i++){
   const o=V().copy(r.limbs[i].leg.position).applyQuaternion(pelvis)
   const goal=feet[i].p,dx=o.x+side-goal.x,dz=o.z+hipZ-goal.z
   const limit=goal.y-o.y+sqrt(max(0,(r.thigh+r.tibia-.002)**2-dx*dx-dz*dz))
   // Walking keeps a spring in the knee. Standing lets the leg straighten.
   const soft=mix(.057,.014,still)
   hipY=min(hipY,limit)-max(0,soft-abs(hipY-limit))**2/(4*soft)
  }
  const lean=.027+.059*walk+.125*run+.087*hit+.073*thrust+.66*bow+.204*water+.009*breath
  // The head settles on something, then finds something else to look at.
  const look=calm*still*(.72*(hold(time,4.7,habit+1,.09)-.5)+.05*cos(time*.783))
  const nod=calm*still*.2*(hold(time,6.1,habit+2,.12)-.4)
  const twist=armed?.245+.21*hit-.403*wind+.36*arc-.106*counter:.022*sin(.889*time)*still+.2*look-(.118+.069*run)*forward*walk-.123*wave
  const point=torsoPose(r,V(side,hipY,hipZ),pelvis,lean,twist,-side-.038*bow,-lean*.74+.163*bow+.224*water+nod,armed?-twist:look,-side*.84-.05*look,breath)
  // Change how the hands rest every quarter of a minute or so, moving over
  // a second and a half. Everyone favours different ways of standing.
  const every=14.6+index%3*2.2,slot=floor(time/every)
  const rest=r.calm?loose:stanceAt(slot,index),next=r.calm?loose:stanceAt(slot+1,index)
  const change=smooth(time/every-slot,1-1.6/every,1)
  for(let i=0;i<2;i++){
   const m=r.limbs[i],s=m.s,{p,roll,toe}=feet[i]
   leg(r,m,p,roll,toe,V(.19*s,0,1))
   if(armed)continue
   const swing=walk*s*forward
   const wrist=point(s*(.241+.024*run),-.082+.052*swing*swing+(.229+.098*swing)*run,.066+(.25-.04*run)*swing+.166*run)
   const rot=turned(1.29-.89*run-.46*swing,-(.088+.24*run)*s,-s*1.32,'XYZ')
   if(still>0){
    const a=rest[i],b=next[i]
    wrist.lerp(between(a,b,change,s,point),still)
    rot.slerp(mixHand,still)
    if(!wave&&action!=='water'||s>0)curl(m,mix(.2+.3*run,mix(a.curl,b.curl,change),still),calm*.02*sin(.9*time+s))
   }
   if(s<0&&wave){
    wrist.lerp(point(-.428+.074*sin(age*12.6),.722+.034*cos(age*6.3),.156),wave)
    rot.slerp(turned(-1.48,.094,.422*cos(age*12.6),'XYZ'),wave)
   }else if(s<0&&action==='water'){
    wrist.copy(point(-.168,.169+.041*sin(t*2.5),.381+.029*water))
    rot.copy(turned(.13+.66*water+.056*sin(t*2.54),.235+.076*sin(t*1.4),.028*cos(t*1.2),'XYZ'))
   }
   reach(r,m,wrist,rot,V(.46*s,-.75,-.66),false,s<0&&(action==='water'||wave>.94),.24*breath+wave*(s<0?.62:0))
   if(s<0&&action==='water')watercan.pour(m,t,age)
  }
  if(armed)sword.guard(breath,armed)
 }
 function dispose(){
  root.removeFromParent()
  root.traverse(o=>{
   if(!o.isMesh)return
   o.geometry.dispose()
   o.skeleton?.dispose()
  })
  // Body fabric, hair and portrait texture maps are shared with the tour.
  items.dispose()
  face.material.dispose()
  sword.socks.knit.dispose()
  for(const item of [sword.set,watercan.group])item.traverse(o=>{
   if(o.isInstancedMesh)o.dispose()
   if(o.isMesh)o.material.dispose()
  })
 }
 pose(0)
 last=null
 // Other held objects may replace just the relaxed fingers with their
 // own grasp while retaining the fitted forearms and full-body gait.
 return {root,pose,dispose,tagRig:r,tagGrip:on=>sword.visible(false,false,on)}
}
