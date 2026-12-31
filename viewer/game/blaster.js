// Atelier optical tag kit. Parts are built in millimetres in camera space,
// with the axis running down -Z. The view and wearable share the same shell,
// optical axis, two wrist sockets and muzzle datum.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {grasp} from '../../atelier/viewer/trailer/grip.js'
import {reach} from '../../atelier/viewer/skeleton.js'

const {PI,sin,cos,exp,min,max,abs}=Math,TWO=2*PI
const V=(...p)=>new T.Vector3(...p)
const clamp=t=>max(0,min(1,t)),smooth=T.MathUtils.smoothstep
const lerp=T.MathUtils.lerp
const ivory=0xefdfbe,enamel=0x85293c,ruby=0x5c182a,
 gold=0xf6c276,copper=0xb57041,coal=0x221f29,steel=0x575765,
 seal=0x121622,teal=0x44ebda,hot=0xc0fff1
function child(parent,name){
 const node=new T.Group();node.name=name;parent.add(node)
 return node
}
function dispose(root){
 const collected=new Set()
 root.traverse(o=>{
  if(o.geometry&&!o.isSprite)collected.add(o.geometry)
  if(o.material){
   if(o.material.map)collected.add(o.material.map)
   collected.add(o.material)
  }
 })
 collected.forEach(item=>item.dispose())
 root.removeFromParent()
}

// A shared vertex palette keeps each rigid assembly down to a handful of
// draws. Remote variants deliberately use simpler radii and silhouettes.
function forge(parent,low=false){
 const bins=new Map()
 function add(g,c,m,x,y,z,a=0,b=0,d=0){
  if(low&&m!=='light')m='shell'
  if(g.index)g=g.toNonIndexed()
  g.deleteAttribute('uv')
  if(a||b||d)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(a,b,d,'YXZ')))
  g.translate(x,y,z)
  const col=new T.Color(c),tint=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<tint.length;i+=3)col.toArray(tint,i)
  g.setAttribute('color',new T.BufferAttribute(tint,3))
  if(!bins.has(m))bins.set(m,[])
  bins.get(m).push(g)
 }
 const box=(c,m,x,y,z,u,v,w,r=0,...rot)=>add(
  r&&(!low||r>=6)?new RoundedBoxGeometry(u,v,w,low||r<2.4?1:2,r):new T.BoxGeometry(u,v,w),c,m,x,y,z,...rot)
 const barrel=(c,m,x,y,z,r,d,r2=r,n=low?12:44,a=PI/2,b=0)=>add(new T.CylinderGeometry(r,r2,d,n),c,m,x,y,z,a,b)
 const ring=(c,m,x,y,z,r,t,start=0,arc=TWO)=>add(
  new T.TorusGeometry(r,t,low?5:10,low?18:max(12,Math.round(70*arc/TWO)),arc).rotateZ(start),c,m,x,y,z)
 const pipe=(c,m,r,points,n=20)=>add(new T.TubeGeometry(
  new T.CatmullRomCurve3(points.map(p=>V(...p))),n,r,low?5:9),c,m,0,0,0)
 // Stamped side plates with consistently rounded highlights on their edges.
 const side=(c,m,x,outline,t,r=1.3)=>{
  const shape=new T.Shape(outline.map(([z,y])=>new T.Vector2(-z,y)))
  const g=new T.ExtrudeGeometry(shape,{depth:t,bevelEnabled:!low,bevelSize:r,bevelThickness:r,bevelSegments:2})
  add(g.translate(0,0,-t/2),c,m,x,0,0,0,PI/2)
 }
 function finish(){
  for(const [name,pieces] of bins){
   const [metalness,roughness]=({metal:[.71,.269],shell:[.23,.32],cloth:[0,.83],rubber:[.08,.59]})[name]||[.17,.43]
   const mat=name==='light'?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
    new T.MeshStandardMaterial({vertexColors:true,roughness,metalness})
   const mesh=new T.Mesh(mergeGeometries(pieces),mat)
   mesh.name=parent.name+' · '+name
   parent.add(mesh)
  }
 }
 return {box,barrel,ring,pipe,side,add,finish}
}

function housing(parent,low){
 const casing=child(parent,'Atelier • optical chassis')
 const {box,barrel,ring,pipe,side,finish}=forge(casing,low)
 // Chamber. Long split fairings expose a spinning lattice of light.
 barrel(coal,'metal',0,0,11,39,198,41)
 barrel(ruby,'shell',0,0,12,42,153,42)
 box(coal,'metal',0,-29,-120,48,36,277,7)
 box(ruby,'shell',0,-38,-146,57,22,198,6)
 barrel(steel,'metal',0,0,-142,26,143)
 barrel(teal,'light',0,0,-148,27,111)
 for(const [z,r,d,c] of [[-91,42,18,coal],[-102,38,6,gold],[-109,32,6,ruby],[-191,32,6,ruby],[-199,37,7,gold],[-209,40,13,coal]]){
  barrel(c,'metal',0,0,z,r,d)
 }
 for(const s of [-1,1]){
  side(ivory,'shell',s*35,[[-92,18],[-74,35],[61,35],[91,14],[91,-14],[64,-29],[-51,-29],[-92,-12]],12,2.6)
  side(enamel,'shell',s*42,[[-69,19],[-54,28],[52,28],[72,15],[72,-3],[50,-21],[-51,-21],[-69,-8]],4)
  side(coal,'rubber',s*45,[[-55,6],[-45,15],[38,15],[51,6],[39,-6],[-43,-6]],1.3)
  box(teal,'light',s*46,4,-7,2.5,3,66,1)
  box(ivory,'shell',s*27,26,-143,13,12,131,4)
  box(coal,'metal',s*26,-21,-148,14,13,117,4)
  if(!low){
   box(gold,'metal',s*33.35,26,-143,1.6,2.4,110,.65)
   for(const z of [-86,-71,62,82]){
    barrel(copper,'metal',s*43,8,z,4.2,4,4.2,12,PI/2,PI/2)
    barrel(gold,'metal',s*45.2,8,z,3.2,1.2,3.2,6,PI/2,PI/2)
    barrel(coal,'rubber',s*46,8,z,1.6,.6,1.6,6,PI/2,PI/2)
   }
   for(let j=0;j<5;j++)box(copper,'metal',s*45,-14,1+9*j,1,8,4,.5,-.45)
   pipe(copper,'metal',2.8,[[s*31,-17,-70],[s*37,-16,-103],[s*38,-11,-137],[s*38,-16,-198],[s*30,-22,-231]])
   for(const z of [-90,-108,-192])box(steel,'metal',s*34,-17,z,12,12,6,2)
  }
 }
 // Muzzle collar and fluted heat sink. Optical glass sits behind the outer lip.
 barrel(enamel,'shell',0,0,-240,40,58,37)
 barrel(ivory,'shell',0,0,-265,40,29,40)
 barrel(gold,'metal',0,0,-281,38,5)
 barrel(coal,'metal',0,0,-298,35,31,31)
 barrel(teal,'light',0,0,-302,35.5,5)
 barrel(steel,'metal',0,0,-316,32,11)
 barrel(seal,'rubber',0,0,-322,26,5)
 barrel(hot,'light',0,0,-325,15,3)
 ring(gold,'metal',0,0,-324,25,1.7)
 if(!low)for(let j=0;j<14;j++){
  const a=j*TWO/14
  box(coal,'metal',38*cos(a),38*sin(a),-231,6,8,32,1.5,0,0,a)
  box(steel,'metal',34*cos(a),34*sin(a),-293,5,6,14,1.4,0,0,a)
 }
 // Rear ceramic receiver, stepped brass shoulder and the instrument bezel.
 box(ivory,'shell',0,32,8,64,23,153,9)
 box(enamel,'shell',0,43,4,34,10,152,4)
 barrel(coal,'rubber',0,0,83,43.2,14)
 barrel(gold,'metal',0,0,93,44,7)
 barrel(enamel,'shell',0,0,102,42.7,12,41)
 barrel(ivory,'shell',0,0,112,42,12,38)
 barrel(seal,'rubber',0,0,120,34.9,6,32.8)
 barrel(steel,'metal',0,0,124,31,4)
 barrel(coal,'rubber',0,0,126,29.4,3)
 if(!low){
  ring(copper,'metal',0,0,123.4,32.6,1.29)
  ring(gold,'metal',0,0,127,28.7,.84)
  for(let j=0;j<12;j++){
   const a=j*PI/6+PI/12
   barrel(gold,'metal',37*cos(a),37*sin(a),118,2,2,2,8)
   box(coal,'rubber',37*cos(a),37*sin(a),119.2,2.2,.68,.42,0,0,0,a)
  }
  for(let j=0;j<6;j++){
   box(coal,'metal',0,47,-64+j*10,42,4,6,1)
   box(copper,'metal',0,49.1,-64+j*10,21,1,1.2)
  }
  // Dovetail, tactile safety slider and a raised three-arch maker's mark.
  for(const s of [-1,1]){
   box(gold,'metal',22*s,43,-8,2.5,2,118,.5)
   for(let j=0;j<4;j++)box(coal,'rubber',s*31,40,3+12*j,3,4,4,.8)
   barrel(coal,'rubber',s*45,13,65,9,12,9,18,PI/2,PI/2)
   barrel(gold,'metal',s*52,13,65,6,2,6,12,PI/2,PI/2)
  }
 }
 // The rear ghost ring frames the front bead on the same 78 mm axis.
 box(steel,'metal',0,47,52,52,11,23,4)
 box(coal,'rubber',0,52,52,41,11,19,3)
 ring(coal,'metal',0,78,52,21.5,4.4)
 ring(gold,'metal',0,78,55.6,21.7,1.1)
 for(const s of [-1,1]){
  box(ivory,'shell',s*19,59,52,8,20,17,3,0,0,s*.215)
  box(teal,'light',s*20,78,56,7.6,2.8,2,1)
  box(coal,'metal',s*12,49,-250,5,25,12,1,0,0,-s*.38)
 }
 box(coal,'metal',0,59,-250,5.5,35,9,2)
 box(hot,'light',0,76.5,-250,4,3.2,9,1)
 box(copper,'metal',0,54,-250,16,6,12,2)
 // Angled grip with a pressure paddle, closed power loop and wrist bumper.
 box(coal,'rubber',0,-95,33,35,130,42,8,-.085)
 box(ruby,'shell',0,-154,38,42,16,54,5,-.085)
 box(gold,'metal',0,-148,38,41,3,52,1,-.085)
 box(seal,'rubber',0,-61,-51,22,20,104,5)
 pipe(copper,'metal',3.6,[[0,-37,-54],[0,-68,-45],[0,-78,-16],[0,-86,23]])
 finish()
}

function battery(parent,low){
 const unit=child(parent,'Induction cell and foregrip')
 const {box,barrel,finish}=forge(unit,low)
 box(coal,'rubber',0,0,0,41,131,46,9)
 box(steel,'metal',0,57,0,54,22,58,5)
 box(coal,'rubber',0,68,0,41,5,47,2)
 barrel(teal,'light',0,72,0,15,6,15,18,0,0)
 if(!low){
  barrel(coal,'metal',0,77,0,13,5,15,24,0,0)
  barrel(hot,'light',0,80,0,7,2,7,18,0,0)
  for(const s of [-1,1]){
   box(gold,'metal',s*18,71,0,4,7,33,1)
   for(let i=-1;i<2;i++)box(copper,'metal',s*25,58,i*12,8,9,5,1)
  }
 }
 box(ivory,'shell',0,-63,0,53,26,57,6)
 box(enamel,'shell',0,-77,0,52,11,56,4)
 box(teal,'light',0,-69,0,54,3,58,1)
 for(const s of [-1,1]){
  box(teal,'light',0,54,s*24,12,27,5,2)
  box(enamel,'shell',s*21,5,0,6,89,25,2)
  if(!low)for(let i=0;i<5;i++)box(steel,'metal',0,26-i*12,s*22,34,4,4,1)
 }
 finish()
 return unit
}

function induction(parent,low){
 const spindle=child(parent,'Luminous helix')
 const {pipe,ring,finish}=forge(spindle,low)
 if(!low){
  for(let k=0;k<4;k++){
   const p=[]
   for(let j=0;j<=18;j++){
    const a=k*PI/2+j*.385
    p.push([28*cos(a),28*sin(a),-105-j*4.83])
   }
   pipe(k%2?hot:coal,k%2?'light':'metal',1.85,p,52)
  }
  for(const z of [-128,-149,-170])ring(gold,'metal',0,0,z,29,1.42)
 }
 finish()
 return spindle
}

function instrument(root){
 // A glass-backed analogue gauge, printed on the flat face of the rear drum.
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=320
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const material=new T.MeshBasicMaterial({map,toneMapped:false})
 const face=new T.Mesh(new T.CircleGeometry(27.7,64),material)
 face.position.z=127.8
 face.name='Charge dial'
 root.add(face)
 let last=''
 return (count,capacity,loading)=>{
  const charging=loading>0&&loading<1
  const n=charging?Math.round(24*loading):Math.ceil(24*count/capacity)
  const key=[count,n,charging].join(',')
  if(last===key)return
  last=key
  const color=charging?'#ffd68b':n<6?'#ff866c':'#52ffeb'
  const gradient=ctx.createLinearGradient(0,0,90,320)
  gradient.addColorStop(0,'#2b4651');gradient.addColorStop(1,'#101322')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,320,320)
  ctx.save();ctx.translate(160,160)
  for(let j=0;j<24;j++){
   const start=PI*(.71+1.58*j/24)
   ctx.strokeStyle=j<n?color:'#3a464c'
   ctx.lineWidth=j%6===0?21:17
   ctx.beginPath();ctx.arc(0,0,135,start,start+PI*.048);ctx.stroke()
   if(j%6===0){
    ctx.lineWidth=2;ctx.strokeStyle='#dae9d7'
    ctx.beginPath();ctx.arc(0,0,112,start,start+.15);ctx.stroke()
   }
  }
  ctx.font='bold 131px monospace';ctx.textAlign='center'
  ctx.fillStyle=color;ctx.shadowColor=color;ctx.shadowBlur=12
  ctx.fillText(charging?'↻':String(count).padStart(2,'0'),0,44)
  ctx.shadowBlur=0;ctx.fillStyle='#ecd1a2'
  for(const x of [-21,0,21]){
   ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x-7,113);ctx.lineTo(x-7,92)
   ctx.arc(x,92,7,PI,TWO);ctx.lineTo(x+7,113);ctx.stroke()
  }
  ctx.restore();map.needsUpdate=true
 }
}

function glove(parent,right,low){
 const side=right?1:-1
 const wrist=child(parent,right?'Trigger hand':'Support hand')
 // Reuse the studio's sculpted grasp, with the fingers around the cell axis.
 const {root,pose}=grasp(0x453e42)
 pose(.866)
 // The reused sculpt includes 60 mm of unposed forearm. Close the sleeve
 // opening inside the gauntlet so the rig can turn the wrist independently.
 const p=root.geometry.attributes.position
 for(let i=0;i<p.count;i++){
  const z=p.getZ(i)
  if(z<=0)continue
  const f=1-smooth(z,0,.037)
  p.setXYZ(i,p.getX(i)*f,p.getY(i)*f,z*.105)
 }
 root.geometry.computeVertexNormals()
 root.scale.set(side*1060,1100,1010)
 root.rotation.z=-side*PI/2
 wrist.add(root)
 const {box,barrel,ring,finish,add}=forge(wrist,low)
 barrel(coal,'rubber',0,0,1,32,27,34)
 const cap=new T.SphereGeometry(1,low?10:22,low?6:16)
 add(cap.scale(31,33,31),0x302831,'rubber',-4*side,0,-1)
 if(low)ring(teal,'light',0,0,0,34,2.2)
 if(!low){
  box(ruby,'shell',side*26,0,-32,12,48,49,5,0,-side*.135)
  for(const k of [-1,0,1])box(steel,'rubber',side*31,12*k,-35,7,9,30,3,0,-side*.135)
  ring(copper,'metal',0,0,12,33,2)
  ring(steel,'rubber',0,0,2,32,2)
  for(let j=0;j<22;j++){
   const a=TWO*j/22
   box(0x817168,'cloth',34*cos(a),34*sin(a),4,2,5,2,0,0,0,a)
  }
 }
 finish()
 return wrist
}

function sleeve(scene,right){
 const node=child(scene,right?'Right sleeve':'Left sleeve')
 const kit=forge(node),q=kit.barrel
 // The knitted cuff and gathered sleeve share a continuously rolled profile.
 const rows=[[15,29],[22,31],[33,33],[51,35],[58,34],[65,39],[67,44],[83,46],[88,45],
  [94,48],[110,50],[127,50],[139,53],[145,52],[164,56],[186,58],[195,56],[201,58],[244,62],[315,63],[450,68]]
 const p=[],ix=[]
 for(const [k,[z,r]] of rows.entries())for(let j=0;j<44;j++){
  const a=j*TWO/44,n=p.length/3
  const wrinkle=k<5?.47*cos(22*a):(sin(13*a+.34*k)+.63*sin(19*a+z*.063))*1.89
  p.push((r+wrinkle)*cos(a),(r+wrinkle)*sin(a),z+(k<5?0:3.2*sin(a*4+k)))
  if(k){
   const b=j===43?n-43:n+1
   ix.push(n-44,b-44,n,b-44,b,n)
  }
 }
 const cloth=new T.BufferGeometry()
 cloth.setAttribute('position',new T.Float32BufferAttribute(p,3))
 cloth.setIndex(ix);cloth.computeVertexNormals()
 kit.add(cloth,0x4f2130,'cloth',0,0,0)
 for(const [z,r,w,c] of [[26,34,5,coal],[54,38,7,coal],[45,36,19,steel],[48,36.5,2,gold],[31,35,2,copper],[83,50,19,coal],[85,50.3,3,ivory],[125,55,14,ruby],[128,55.3,2,copper]]){
  q(c,c===gold||c===copper?'metal':'rubber',0,0,z,r,w)
 }
 if(!right){
  kit.box(coal,'rubber',-32,33,85,53,18,38,5,0,0,.786)
  kit.box(ivory,'shell',-38,39,85,47,11,35,4,0,0,.786)
  kit.box(seal,'rubber',-42,43,85,39,7,25,3,0,0,.786)
  for(let i=-1;i<2;i++)kit.box(teal,'light',-45+i*5,46+i*5,85,4,2,14,.7,0,0,.786)
 }
 kit.finish()
 node.scale.setScalar(.001)
 return node
}

function bloomTexture(){
 const n=96,p=new Uint8Array(n*n*4)
 for(let i=0;i<n*n;i++){
  const r=Math.hypot(i%n-47.5,Math.floor(i/n)-47.5)/48
  p.set([255,255,255,Math.round(255*max(0,1-r)**3)],i*4)
 }
 const tex=new T.DataTexture(p,n,n)
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}
function build(parent,low=false){
 const root=child(parent,'Atelier light tag')
 root.scale.setScalar(.001)
 housing(root,low)
 const cell=battery(root,low),coil=induction(root,low)
 const right=glove(root,true,low),left=glove(cell,false,low)
 right.rotation.set(.371,.257,0,'YXZ')
 left.rotation.set(.312,-.262,0,'YXZ')
 right.position.set(28,0,78).applyQuaternion(right.quaternion).add(V(0,-94,33))
 left.position.set(-28,0,78).applyQuaternion(left.quaternion)
 const muzzle=child(root,'Optical exit')
 muzzle.position.z=-329
 const glow=bloomTexture()
 const light=(parent,x,y,z,color,size,opacity)=>{
  const m=new T.SpriteMaterial({map:glow,color,transparent:true,depthWrite:false,opacity,blending:T.AdditiveBlending,toneMapped:false})
  const s=new T.Sprite(m);s.position.set(x,y,z);s.scale.setScalar(size);parent.add(s)
  return s
 }
 const flash=child(muzzle,'Photon discharge')
 const pop=light(flash,0,0,-21,0x35ffe6,269,.93)
 light(flash,0,0,-43,0xe5fff5,130,1)
 const burst=forge(flash,low)
 burst.barrel(hot,'light',0,0,-43,22,84,1,12)
 if(!low){
  for(let i=0;i<8;i++){
   const a=i*PI/4
   const tip=V(cos(a)*55,sin(a)*55,-46-i%3*18)
   const ray=new T.ConeGeometry(7,tip.length(),7).translate(0,tip.length()*.5,0)
   ray.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),tip.normalize()))
   burst.add(ray,i%2?teal:hot,'light',0,0,-3)
  }
  light(root,0,78,-246,teal,32,.84)
  light(root,-28,7,-142,0x48ffe8,151,.36)
  light(root,0,1,128,teal,106,.104)
 }else light(root,0,15,-137,teal,267,.61)
 burst.finish()
 flash.visible=false
 let age=100,shot=0
 function fire(){age=0;shot++}
 function animate(dt,reload){
  const kick=age<.34?exp(-age*22)*(1+.22*sin(46*age)):0
  const swap=smooth(reload,.13,.444)*(1-smooth(reload,.545,.773))
  const latch=sin(PI*smooth(reload,.76,.86))
  const palm=smooth(reload,.305,.496)*(1-smooth(reload,.55,.717))
  cell.position.set(-92*palm,-98-148*swap+29*palm+3*latch,-146+37*swap)
  cell.rotation.set(.48*palm,.43*palm,.12*swap)
  coil.rotation.z+=dt*(1.6+kick*36+swap*9)
  flash.visible=age<.084
  if(flash.visible){
   flash.rotation.z=shot*2.24+age*8
   flash.scale.setScalar((1-smooth(age,.01,.084))*(1+.1*sin(89*shot)))
   pop.material.opacity=1-smooth(age,.017,.079)
  }
  age+=dt
  return kick
 }
 animate(0,0)
 return {root,muzzle,right,left,animate,fire}
}

// Render after grading, into the existing back buffer. An independent lens
// keeps the sights stable as the world FOV, near clip and resolution change.
export function createBlaster(renderer){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.012,2.5)
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
 const ibl=pm.fromScene(room,.045)
 room.dispose();pm.dispose()
 scene.environment=ibl.texture;scene.environmentIntensity=.76
 scene.add(new T.HemisphereLight(0xfff3da,0x9d7384,.73))
 const key=new T.DirectionalLight(0xfff2d8,1.86),rim=new T.DirectionalLight(0xb4e8ff,2.17)
 key.position.set(-2,4,1);rim.position.set(3,1,-3)
 const pulse=new T.PointLight(0x4effe2,0,.52)
 scene.add(key,rim,pulse)
 const arm=build(scene),dial=instrument(arm.root),sleeves=[sleeve(scene,true),sleeve(scene,false)]
 const viewport=new T.Vector2(),zz=V(0,0,1),pos=V(),dir=V()
 let stride=0,ads=0,jog=0,yaw=0,pitch=0,first=true
 function draw({time=0,dt=1/60,speed=0,aim=false,reload=0,ammo=24,maxAmmo=24,turnX=0,turnY=0}={}){
  dt=min(.09,max(0,dt))
  const {x:w,y:h}=renderer.getDrawingBufferSize(viewport)
  const aspect=w/max(1,h)
  if(aspect!==camera.aspect){
   camera.aspect=aspect
   camera.fov=57+max(0,1-aspect)*28;camera.updateProjectionMatrix()
  }
  const swap=smooth(reload,0,.238)*(1-smooth(reload,.744,1))
  const bolt=sin(PI*smooth(reload,.72,.87))
  const target=aim&&!swap?1:0
  ads=first?target:lerp(ads,target,1-exp(-dt*19))
  first=false
  const hip=1-ads,move=clamp(speed/5.5)
  jog=lerp(jog,move,1-exp(-dt*11))
  stride+=dt*(7+5.82*jog)*smooth(jog,0,.25)
  const kick=arm.animate(dt,reload)
  yaw=T.MathUtils.clamp(yaw*exp(-dt*10)+turnX,-.18,.18)
  pitch=T.MathUtils.clamp(pitch*exp(-dt*10)+turnY,-.18,.18)
  const xz=clamp((aspect-.191)/.83)
  const breathe=sin(time*1.83)
  arm.root.position.set(
   hip*(.151*xz+.012*jog*sin(stride)+.0014*breathe)-swap*.014+hip*yaw*.065,
   -.078-hip*(.038+.007*jog*cos(2*stride)+.002*breathe)+kick*.002+swap*.028-bolt*.012,
   -.423-.018*ads+.028*kick+.012*jog*sin(stride)-swap*.032)
  arm.root.rotation.set(
   .038*hip+kick*(.039+.067*hip)+.006*jog*hip*sin(stride)+swap*.155-bolt*.033-pitch*.32*hip,
   hip*(.224*xz+.011*jog*sin(stride)+yaw*.33)+swap*.244,
   hip*(-.102+.022*jog*sin(stride)-yaw*.24)-kick*.021+swap*-.566,'YXZ')
  arm.root.updateMatrixWorld(true)
  pulse.position.copy(arm.muzzle.getWorldPosition(pos));pulse.intensity=kick*.52
  for(const [j,m] of sleeves.entries()){
   const wrist=j?arm.left:arm.right
   wrist.getWorldPosition(m.position)
   dir.set(j?-.236:.245,-.326,j?-.145:-.081).sub(m.position)
   m.quaternion.setFromUnitVectors(zz,dir.normalize())
  }
  dial(ammo,maxAmmo,reload)
  const old=renderer.autoClear,rt=renderer.getRenderTarget(),exposure=renderer.toneMappingExposure
  try{
   if(rt)renderer.setRenderTarget(null)
   renderer.autoClear=false;renderer.toneMappingExposure=1.06
   renderer.clearDepth()
   renderer.render(scene,camera)
  }finally{
   renderer.autoClear=old;renderer.toneMappingExposure=exposure
   if(rt)renderer.setRenderTarget(rt)
  }
 }
 function muzzleNDC(){
  arm.muzzle.getWorldPosition(pos).project(camera)
  return {x:pos.x,y:pos.y}
 }
 return {draw,fire:arm.fire,muzzleNDC,dispose(){dispose(scene);ibl.dispose()}}
}

// The remote actor already has a fitted skeleton. Drive both of its wrists
// from the same physical sockets on the chassis and on the removable cell.
export function createRemoteBlaster(rig){
 const r=rig.tagRig
 const joint=child(rig.root,'Light tag stance')
 const arm=build(joint,true),now=()=>performance.now()*.001
 // A luminous receiver band stays readable from behind. Its diameter
 // follows the shoulder span of the selected wardrobe.
 const sleeve=r.limbs[1].upper
 const band=child(sleeve,'Tag receiver')
 const fit=Math.sqrt(abs(sleeve.origin.x)/.188)
 band.scale.set(.001*fit,.001,.001*fit)
 band.position.set(0,-.119*r.h,0)
 const k=forge(band,true)
 k.barrel(coal,'rubber',0,0,0,66,49,63,22,0)
 k.barrel(copper,'metal',0,19,0,67,4,67,22,0)
 k.barrel(teal,'light',0,-1,0,66,18,65,22,0)
 k.finish()
 const work=new T.Matrix4(),wrist=V(),target=new T.Quaternion(),across=V(1,0,0)
 let previous=now(),fired=-1
 function fire(){fired=now();arm.fire()}
 function pose(pitch=0,firing=false,reload=0,aim=false){
  const t=now(),dt=min(t-previous,.09);previous=t
  if(firing&&t-fired>.118)fire()
  const kick=arm.animate(dt,reload)
  const swap=smooth(reload,0,.229)*(1-smooth(reload,.754,1))
  rig.tagGrip(true)
  // Look along the optic rather than inheriting the social idle glance.
  // Distribute neck extension across the three cervical joints and push
  // the receiver clear of the face when tracking a high target.
  const angle=T.MathUtils.clamp(pitch,-1.37,1.37)
  const elevation=angle*(1-.69*swap)-.175*swap
  target.setFromAxisAngle(across,-angle*.68+.145*swap)
  for(const b of [r.neck,r.cervical,r.skull]){
   b.p.copy(b.position).applyQuaternion(b.parent.q).add(b.parent.p)
   b.q.copy(r.ribs.q).slerp(target,b===r.neck?.32:b===r.cervical?.71:1)
   b.quaternion.copy(b.parent.q).invert().multiply(b.q)
  }
  const extend=.103+.094*smooth(abs(elevation),.41,1.24)
  joint.position.copy(r.ribs.p).add(V(aim?-.046:-.094,.121+.042*Number(!!aim),extend))
  joint.rotation.x=-elevation
  arm.root.position.set(0,0,.248-.025*kick)
  arm.root.rotation.set(.057*kick,PI,.342*swap,'YXZ')
  joint.updateMatrix()
  arm.root.updateMatrix()
  arm.left.parent.updateMatrix()
  for(const m of r.limbs){
   const hand=m.s<0?arm.right:arm.left
   hand.updateMatrix()
   work.multiplyMatrices(joint.matrix,arm.root.matrix)
   if(m.s>0)work.multiply(arm.left.parent.matrix)
   wrist.setFromMatrixPosition(work.multiply(hand.matrix))
   reach(r,m,wrist,[-elevation,0,-m.s*1.42],V(.75*m.s,-1,-.47),false,false,.15)
  }
 }
 return {pose,fire,muzzle:arm.muzzle,dispose(){rig.tagGrip(false);dispose(band);dispose(joint)}}
}
