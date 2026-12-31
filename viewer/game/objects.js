// Props are authored once per player so the room's lighting pass can prepare
// even the hidden materials. The actor owns all meshes and disposes them.
import * as T from 'three'
import {tools} from '../../atelier/viewer/decor.js'
import {torsoPose,plant,reach} from '../../atelier/viewer/skeleton.js'

const {PI,sin,cos}=Math
const V=(...p)=>new T.Vector3(...p)
const turn=(...v)=>new T.Quaternion().setFromEuler(new T.Euler(...v))
const smooth=T.MathUtils.smoothstep,blend=T.MathUtils.lerp
const pulse=(x,a,b,c,d)=>smooth(x,a,b)*(1-smooth(x,c,d))
const satin='satin',cream=0xf4e5c9,ink=0x23303e,brass=0xd5a462

function vessel(k,toast){
 const celadon=toast?0xb44837:0x387772
 const r=toast?.038:.044,h=toast?.069:.048
 k.lathe([0,0,0],[[0,-h],[.03,-h],[.031,-h+.005],[r-.003,-h+.018],[r,h-.004],[r-.001,h],[r-.004,h],[r-.005,h-.003],[r-.008,-h+.011],[0,-h+.011]],celadon,satin,24)
 k.band([0,0,h-.001],r-.002,.0021,cream,satin)
 k.band([0,0,-h+.009],.033,.0014,brass,satin)
 k.cylinder([0,0,h-.013],r-.004,.003,toast?0x964e2d:0x5b3324,satin,24)
 if(toast){
  k.cylinder([.032,0,h],.019,.004,0xffbf55,satin,16,[0,PI/2,0])
  for(const s of [-1,1])k.ball([s*.015,-s*.012,h-.009],[.012,.009,.008],0xf9d5a2,satin,[0,.3,.83],7)
 }else{
  k.cord([[.037,0,.027],[.068,0,.025],[.074,0,.003],[.062,0,-.019],[.036,0,-.028]],.0057,celadon,satin)
  k.band([0,0,h-.012],.034,.0018,0xbd8a51,satin)
  for(let i=0;i<4;i++){
   const y=.021-.011*i
   for(const s of [-1,1])k.ball([.009*s,y,h-.011],[.011-.0014*i,.004,.001],cream,satin,[0,0,.5*s],7)
  }
 }
}

function book(k){
 const cover=0x284965
 // Pages face the reader at -Z. A pair of endpapers, thread and gilded
 // strips mark the spine, with a slight dihedral between the two leaves.
 for(const s of [-1,1])k.at([0,0,0],s*.216,()=>{
  k.box([s*.069,-.012,0],[.142,.006,.203],cover,satin,.002)
  k.box([s*.069,0,0],[.132,.021,.195],0xd8c39d,satin,.001)
  k.box([s*.069,.011,0],[.131,.0018,.195],cream,satin)
  k.box([s*.069,-.0156,0],[.115,.001,.173],brass,satin)
  k.box([s*.069,-.0164,0],[.112,.001,.17],cover,satin)
  k.box([s*.069,-.0172,.037],[.071,.001,.005],brass,satin)
  k.box([s*.069,-.0172,.025],[.046,.001,.002],brass,satin)
  k.ball([s*.069,-.0176,-.016],[.013,.0006,.013],brass,satin,undefined,10)
  for(let j=0;j<15;j++){
   const w=(j%6===5?.052:.083)+.01*sin(j*111)
   k.box([s*.067,.0122,.07-.01*j],[w,.0009,j?.0015:.003],j?0x8d826e:ink,satin)
  }
 })
 k.box([0,0,0],[.018,.027,.205],0x273b4b,satin,.003)
 for(const y of [-.078,-.07,.07,.078])k.box([0,-.014,y],[.017,.001,.003],brass,satin)
 k.box([.018,0,-.103],[.008,.002,.029],0xc54431,satin,0,[0,.14,0])
}

// Small differences in what each station hands to the player help make
// the action readable even from across the room.
function extras(prop){
 const fruit=prop('Mandarin',k=>{
  k.ball([0,0,0],[.042,.041,.038],0xf69522,satin,undefined,18)
  k.cylinder([0,0,.037],.004,.01,0x7b7132,satin,8)
  k.ball([.013,0,.04],[.018,.007,.002],0x588447,satin,[.1,-.17,.4],8)
 })
 const bread=prop('Buttered toast',k=>{
  for(const [size,depth,c] of [[.05,.016,0x934b21],[.045,.017,0xe2a95e]]){
   k.box([0,-.008,0],[size*2,size*1.62,depth],c,satin,.005)
   for(const s of [-1,1])k.ball([.024*s,.027,0],[size*.63,size*.53,depth*.54],c,satin)
  }
  k.box([0,.016,.011],[.032,.025,.005],0xffdc85,satin,.002,[0,0,.36])
 })
 const water=prop('Frosted tumbler',k=>{
  k.lathe([0,0,0],[[.001,-.054],[.032,-.054],[.035,-.044],[.041,.048],[.037,.048],[.036,.031],[.001,.031]],0x89b6c4,satin)
  k.band([0,0,.047],.039,.0018,0xdaeee9,satin)
  k.band([0,0,-.05],.033,.0024,0xc6e3df,satin)
  for(let i=0;i<3;i++)k.box([.014*cos(i*2),.014*sin(i*2),.034],[.022,.024,.017],0xd8e9e5,satin,.002,[.23,.17,i])
 })
 const soda=prop('Citrus seltzer',k=>{
  k.lathe([0,0,0],[[.001,-.059],[.025,-.059],[.032,-.052],[.032,.048],[.026,.057],[.001,.057]],0xe5aa46,satin)
  for(const s of [-1,1])k.band([0,0,s*.058],.026,.0019,0xb9b9b4,satin)
  for(let i=0;i<4;i++)k.band([0,0,-.022+i*.009],.032,.0013,cream,satin)
  k.cylinder([0,0,.058],.026,.001,0xb4bdbb,satin)
  k.ball([0,.016,.059],[.009,.007,.0008],ink,satin)
  k.ball([0,-.007,.059],[.006,.012,.001],0xeff2ef,satin)
 })
 return {fruit,bread,water,soda}
}

function cookie(k){
 k.lathe([0,0,0],[[0,-.008],[.038,-.008],[.043,-.004],[.042,.004],[.036,.008],[.022,.009],[0,.009]],0xc58447,satin,19)
 for(let i=0;i<21;i++){
  const a=2.4*i,d=.036*Math.sqrt((i+.5)/21)
  k.ball([d*cos(a),d*sin(a),.007],[.004,.0045,.0037],i%3===0?0xf6d080:0x5e321d,satin,[0,0,a],6)
 }
}

function phones(k){
 const band=[[-.096,.01,-.013],[-.102,.011,.048],[-.071,.012,.114],[0,.015,.138],[.071,.012,.114],[.102,.011,.048],[.096,.01,-.013]]
 k.cord(band,.01,ink,satin,24)
 for(const s of [-1,1]){
  k.ball([s*.089,.007,-.012],[.023,.043,.051],0x1b1b1e,satin)
  k.ball([s*.106,.007,-.012],[.014,.035,.044],0xb9a484,satin)
  k.ball([s*.116,.007,-.012],[.007,.027,.034],ink,satin)
 }
}

function palette(k){
 k.ball([0,0,0],[.125,.091,.007],0xb47843,satin,undefined,22)
 const colors=[0x143954,0x3f7a82,0xb03c30,0xf0ac39,cream]
 colors.forEach((c,i)=>{
  const a=i*.684-1.3
  k.ball([.094*cos(a),.066*sin(a),.006],[.015,.01,.005],c,satin,[0,0,a],9)
 })
 k.ball([-.014,.011,.007],[.027,.019,.002],0xad6240,satin)
}

export function objects(root,r,portrait,gesture,brushFrame){
 const assets=[],morph=portrait.children[0].morphTargetInfluences
 function prop(name,build,parent=root){
  const group=new T.Group()
  group.name=name
  const k=tools(group)
  build(k);k.flush()
  parent.add(group)
  group.visible=false;assets.push(group)
  return group
 }
 const {fruit,bread,water,soda}=extras(prop)
 const coffee=prop('Celadon stoneware',k=>vessel(k,false))
 const glass=prop('Citrus highball',k=>vessel(k,true))
 const bite=prop('Chocolate chip cookie',cookie)
 const pages=prop('Clothbound book',book)
 const cans=prop('Monitor headphones',phones,portrait)
 const board=prop('Oil palette',palette)
 const nib=(k,marker)=>{
  // Convert from the artist's brush frame to decor's z-up modelling space.
  const tip=brushFrame(0,.004,.192)
  const axis=V(.015,-.005,.102).sub(tip).normalize()
  const at=u=>{
   const {x,y,z}=tip.clone().addScaledVector(axis,u)
   return [x,-z,y]
  }
  if(marker){
   k.cord([at(0),at(.012)],.0034,ink,satin,2)
   k.cord([at(.012),at(.157)],.008,cream,satin,2)
   k.cord([at(.157),at(.188)],.0085,ink,satin,2)
   return
  }
  k.cord([at(0),at(.018)],.0052,0xa7432a,satin,2)
  k.cord([at(.018),at(.047)],.0068,0xbaa68a,satin,2)
  k.cord([at(.047),at(.241)],.005,0x734832,satin,3)
 }
 const brush=prop('Sable brush',k=>nib(k,false))
 const marker=prop('Studio marker',k=>nib(k,true))
 const [right,left]=r.limbs
 // Each head has different depth. Use its lip surface for the rim target.
 const face=portrait.children[0].geometry.attributes.position
 let lipZ=.088
 for(let i=0;i<face.count;i++)
  if(Math.abs(face.getX(i))<.008&&Math.abs(face.getY(i)+.061)<.005)
   lipZ=Math.max(lipZ,face.getZ(i))

 function fingers(m,amount,thumb=.3){
  for(const [i,chain] of m.fingers.entries())for(const [j,b] of chain.entries())
   b.rotation.x=i===4?thumb:amount*[.76,1,.58][j]+i*.026
 }
 function wrist(m,p,rotation,grip,thumb){
  fingers(m,grip,thumb)
  reach(r,m,p,rotation,V(m.s*.62,-1,-.47),false,true,0)
 }
 function toolsPose(action,t,station){
  gesture(action,t)
  if(action==='work')return
  if(action==='paint'){
   const onPaper=station==='note'
   const pen=station==='board'||onPaper?marker:brush
   if(onPaper){
    const breath=sin(t*2.16)
    torsoPose(r,V(0,.895*r.h,-.066),turn(.12,0,0),.71+.014*breath,.039,.012,.19,0,.044,breath)
    for(const m of r.limbs)plant(r,m,.14*m.s,.087*m.s,.12*m.s,0)
    const rot=[.877+.043*sin(t*3),.355,.11]
    const target=V(-.038+.051*sin(3.81*t),.757,.563+.023*cos(t*7.47))
    const grip=target.sub(brushFrame(0,.004,.192).applyEuler(new T.Euler(...rot)))
    wrist(right,grip,rot,.6)
   }
   pen.visible=true
   pen.position.copy(right.hand.p)
   pen.quaternion.copy(right.hand.q).multiply(turn(PI/2,0,0))
   fingers(right,.81,.7)
   right.fingers[0].forEach((b,j)=>b.rotation.x=[-.224,.7,.72][j])
   right.fingers[4][0].rotation.y=-.65
   if(onPaper){
    wrist(left,V(.159,.784,.398),[.02,-.22,-.02],.04)
    return
   }
   if(pen===marker)return
   board.visible=true
   wrist(left,r.ribs.p.clone().add(V(.175,-.193,.241)),[.06,-.35,PI-.17],.14)
   board.position.copy(left.hand.p).add(V(-.009,.034,.059))
   board.rotation.set(.096,-.35,-.114)
  }else if(action==='mix'){
   cans.visible=true
   const onDeck=station==='sound'
   if(onDeck){
    const beat=sin(t*6.2)
    torsoPose(r,V(0,.874*r.h,-.061),turn(.16,0,0),.648+.014*beat,.041,.012,.16,.059,.044,beat)
    for(const m of r.limbs)plant(r,m,.136*m.s,.085*m.s,.161*m.s,0)
    wrist(left,V(.136,.834,.318),[.132,-.16+.125*sin(t*4),.05*sin(t*3)],.159)
   }
   const m=onDeck?right:left
   const p=V(.163*m.s,-.103,.085).add(portrait.position).applyQuaternion(r.skull.q).add(r.skull.p)
   fingers(m,.147)
   reach(r,m,p,[-2.02,-.24*m.s,-1.43*m.s],V(.83*m.s,-.89,.78),false,true,0)
  }else if(station==='sink'){
   for(const m of r.limbs){
    const s=m.s
    wrist(m,V(.064*s,1.041+.016*sin(t*6)*s,.314+.045*s*cos(t*6)),[.23,-.65*s,-s*1.31],.24)
   }
  }else{
   if(station==='lamp'||station==='window')wrist(right,V(-.105,1.202+.017*cos(t*7),.381),[-.16,.103,.09],.73)
   fingers(right,.92)
   for(const b of right.fingers[0])b.rotation.x=0
  }
 }
 function pose(action,t,age,station){
  for(const asset of assets)asset.visible=false
  right.fingers[4][0].rotation.y=0
  if(action==='paint'||action==='work'||action==='mix'||action==='tune'){
   toolsPose(action,t,station)
   return true
  }
  const read=action==='read',toast=action==='host',eat=action==='snack'
  if(!read&&!toast&&!eat&&action!=='coffee')return false
  const breath=sin(1.76*t),rock=.021*sin(.91*t)
  const clock=age%(eat?4.3:5.4)
  const lift=pulse(clock,.28,1.04,1.81,2.82)
  const sip=toast?0:pulse(clock,1.04,1.31,1.61,1.89)
  const yaw=read?.04*sin(3*t):toast?.164*sin(1.49*t):-.093
  const h=.928*r.h
  const point=torsoPose(r,V(rock,h,0),turn(0,.021*breath,0),.036+.014*breath,yaw,-rock,
    read?.49+.022*breath:toast?-.046+.047*cos(t*4.1):.113-.152*lift-.049*sip,0,-.026*breath,breath)
  for(const m of r.limbs)plant(r,m,m.s*.127,m.s*.064,m.s*.119,0)
  if(read){
   pages.visible=true
   pages.position.copy(point(.013,.32+.012*breath,.378))
   pages.rotation.set(.642+.041*breath,yaw,-.04+.02*sin(t*1.1))
   for(const m of r.limbs){
    const p=V(m.s*.185,-.058,-.031).applyQuaternion(pages.quaternion).add(pages.position)
    const q=pages.quaternion.clone().multiply(turn(0,-m.s*.809,-m.s*PI/2))
    const {x,y,z}=new T.Euler().setFromQuaternion(q)
    wrist(m,p,[x,y,z],.473,.63)
   }
   return true
  }
  const obj=toast?glass:eat?(station==='fruit'?fruit:station==='toaster'?bread:bite):
   station==='fridge'?soda:station==='taps'?water:coffee
  const round=obj===fruit
  const mouth=V(0,-.061,lipZ-.0012).add(portrait.position).applyQuaternion(r.skull.q).add(r.skull.p)
  obj.visible=true
  obj.rotation.set(eat&&!round?blend(.885,-.17,lift):toast?-.032:-.19*lift-.24*sip,0,eat?.18:0)
  const rim=V(0,eat?.002:obj===soda?.059:.047,obj===bread?-.049:obj===soda?-.024:-.042).applyQuaternion(obj.quaternion)
  obj.position.copy(point(-.121,.276+.015*breath,.32))
  obj.position.lerp(toast?point(-.182,.535+.026*breath,.521):mouth.sub(rim),lift)
  const y=blend(.36,eat?1.19:1.04,lift),x=(eat?-.48:-.38)*lift
  const rot=[x,y,eat&&!round?2.85:PI/2],orient=turn(...rot)
  const anchor=V(0,eat&&!round?-.042:obj===soda?-.051:-.058,eat?.076:.054).applyQuaternion(orient)
  wrist(right,obj.position.clone().sub(anchor),rot,eat&&!round?.32:.74,eat?.39:.79)
  // Preserve grip even when an extreme shoulder proportion clips a target.
  obj.position.copy(right.hand.p).add(anchor)
  const gest=toast?(.5+.5*cos(3.16*t))**2:0
  fingers(left,.19)
  reach(r,left,point(.25+.077*gest,-.051+.31*gest,.104+.21*gest),[1.19-1.57*gest,-.07,-1.28-.86*gest],
    V(.46,-.75,-.66),false,false,.24*breath)
  if(eat)morph[1]=.75*sip+.31*pulse(clock,1.63,1.91,3.12,3.53)*(.5+.5*cos(t*15.6))
  if(toast)morph[1]=.36*(.5+.5*cos(t*14.7))
  return true
 }
 return {pose,dispose(){for(const asset of assets)asset.traverse(o=>o.material?.dispose())}}
}
