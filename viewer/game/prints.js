// The gallery and the printer use the same models. Work in millimetres, then
// bake to metres with the first course at Y=0 and the display face toward +Z.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {spiral,layers,winding} from '../../atelier/viewer/filament.js'

const {PI,sin,cos,max,min,abs,hypot}=Math,tau=PI*2
const V=(...v)=>new T.Vector3(...v),Y=V(0,1,0)
const gold=0xe4a64c,bronze=0x82502b,onyx=0x182336,jade=0x23968f,silver=0xcceef0
function studio(root){
 const buckets=[[],[],[]]
 function add(g,c,p=[0,0,0],rot=[],m=0){
  const plain=g.index?g.toNonIndexed():g
  plain.deleteAttribute('uv')
  plain.applyQuaternion(rot.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot)))
  plain.translate(...p)
  const pos=plain.attributes.position,a=new Float32Array(pos.count*3)
  const color=new T.Color(c)
  for(let i=0;i<pos.count;i++){
   color.toArray(a,i*3)
   if(m===2&&g.type==='SphereGeometry'){
    // The hollows in the lunar surface scatter less light than the rims.
    const elevation=hypot(pos.getX(i),pos.getY(i)-p[1],pos.getZ(i))-48
    const shade=T.MathUtils.clamp(.81+.25*elevation,.24,1.18)
    a[i*3]*=shade;a[i*3+1]*=shade;a[i*3+2]*=shade
   }
  }
  plain.setAttribute('color',new T.BufferAttribute(a,3))
  buckets[m].push(plain)
 }
 const gem=(p,size,c,rot=[],m=0,n=0)=>add(new T.IcosahedronGeometry(1,n).scale(...size),c,p,rot,m)
 const lathe=(rows,c,m=0,n=64)=>add(new T.LatheGeometry(rows.map(t=>new T.Vector2(...t)),n),c,undefined,[],m)
 const ring=(p,r,d,c,rot=[],m=1)=>add(new T.TorusGeometry(r,d,8,80),c,p,rot,m)
 function rod(a,b,r,s,c,m=0,n=7){
  const end=V(...b),dir=V(...a).sub(end)
  add(new T.CylinderGeometry(r,s,dir.length(),n),c,end.addScaledVector(dir,.5).toArray(),new T.Quaternion().setFromUnitVectors(Y,dir.normalize()),m)
 }
 function base(r){
  lathe([[0,0],[r-1,0],[r,1],[r,3],[r-1,4],[r-1,7],[r-3,9],[0,9]],onyx)
  ring([0,4.1,0],r-1,.72,gold,[PI/2,0,0])
  ring([0,9,0],r-5,.53,gold,[PI/2,0,0])
 }
 function finish(){
  for(const [i,parts] of buckets.entries())if(parts.length){
   const g=mergeGeometries(parts,false).scale(.001,.001,.001)
   const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:[.21,.69,.07][i],
    roughness:[.36,.284,.58][i],side:T.DoubleSide,emissive:i===2?0xffab52:0,emissiveIntensity:.42})
   const mesh=new T.Mesh(g,mat)
   mesh.name=root.name+[' · body',' · inlay',' · glow'][i]
   root.add(mesh)
  }
 }
 return {add,base,gem,lathe,ring,rod,finish}
}

function spire({add,lathe,ring}){
 // Eight folded vanes transition from the foot into a closed finial.
 lathe([[0,0],[36,0],[39,2],[39,5],[36,8],[0,8]],0x184259)
 ring([0,4,0],39,.84,gold,[PI/2,0,0])
 const colors=[0x24878c,0x49bfb6,0x65d4c5,0x174458]
 const section=[[.032,0],[.35,.44],[.625,1],[.749,.97],[1.032,0]]
 for(let i=0;i<4;i++){
  const p=[],indices=[]
  for(let j=0;j<=88;j++){
   const t=j/88,q=PI*t,w=1-t
   const radius=34*w**.44-12*sin(q*2)+2.3*(1-t)
   for(let f=0;f<8;f++)for(let k=0;k<=1;k++){
    const [u,v]=section[i+k],r=(radius-10.3*(1-v)*sin(q)**.43)*.96
    const a=tau*(f+u)/8+3.34*t+.61*sin(q-.3)
    const id=p.length/3
    p.push(r*cos(a),7+t*144,r*sin(a))
    if(k&&j)indices.push(id-17,id-1,id-16,id-16,id-1,id)
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals()
  add(g,i===2?gold:colors[i],undefined,[],i===2?1:0)
 }
}
function moon({add,base,ring,rod}){
 base(35)
 rod([0,8,0],[0,32,0],18,12,bronze,1,32)
 for(const y of [12,16,20,24])ring([0,y,0],18-(y-8)/4,.7,gold,[PI/2,0,0])
 const g=new T.SphereGeometry(1,108,72),p=g.attributes.position
 const craters=[]
 for(let i=1;i<=76;i++){
  const y=1-2*(i-.5)/76,r=Math.sqrt(1-y*y)
  craters.push([r*cos(i*2.4),y,r*sin(i*2.4),.049+.178*(.5+.5*sin(i*13.293))**4])
 }
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  let depth=.22*cos(43*x-19*y)*sin(55*z)+.28*cos(11*x+21*z)*cos(24*y)
  for(const [a,b,c,r] of craters){
   const d2=2*(1-x*a-y*b-z*c)
   if(d2>2*r*r)continue
   const d=Math.sqrt(max(0,d2))/r
   depth+=r*(4.6*Math.exp(-26*(d-1)**2)-10*max(0,1-d*d))
  }
  p.setXYZ(i,x*(48+depth),y*(48+depth),z*(48+depth))
 }
 g.computeVertexNormals()
 add(g,0xd9bc8e,[0,76,0],[],2)
 ring([0,76,0],59,1.58,gold,[.14,-.49,.11])
 ring([0,76,0],54,.98,gold,[.19,.41,.07])
 rod([0,9,0],[0,22,0],4,3,gold,1)
}
function orbit({base,gem,ring,rod}){
 base(35)
 rod([0,9,0],[0,27,0],10,4,gold,1,24)
 rod([0,12,0],[0,71,0],2.4,1.3,bronze,1)
 const p=[0,73,0]
 for(let i=0;i<4;i++){
  const tilt=[.12,.34+.63*i,-.61+i*.31],radius=56-7*i
  ring(p,radius,i?1.66:2.28,i%2?jade:gold,tilt)
  // Pin the gimbals to the central axle at their lower seats.
  const lower=V(0,-radius,0).applyEuler(new T.Euler(tilt[0],tilt[1],0)).add(V(...p))
  rod([0,lower.y,0],lower.toArray(),1.7,1.7,bronze,1,9)
  gem(lower.toArray(),[2.8,2.8,2.8],gold,[],1,1)
  const a=2.54*i+.56
  const v=V(radius*cos(a),radius*sin(a),0).applyEuler(new T.Euler(...tilt)).add(V(...p))
  gem(v.toArray(),[7,7,7],i%2?gold:silver,[],1,2)
 }
 gem(p,[21,21,21],jade,[],0,2)
 for(const y of [-9,-4,1,6])ring([0,73+y,0],Math.sqrt(441-y*y),.74,gold,[PI/2,0,0])
}

function dragon({add,base,gem,rod}){
 const teal=0x178c9c,azure=0x26649c,mint=0x64eed8,iris=0x7248b6
 base(45)
 // Curled tail, seated haunches, arched neck, crest and plated chest.
 const axis=[[36,13,27,1],[21,14,35,4],[0,16,37,7],[-22,18,32,9],[-34,21,15,11],[-33,25,-8,12],[-18,29,-21,16],[0,32,-15,21],[0,46,-8,25],[0,64,-4,21],[0,79,4,16],[0,94,9,14],[0,108,11,14],[0,119,16,16]]
 axis.forEach(([x,y,z,r],i)=>{
  const p=[x,y,z]
  if(i)rod(axis[i-1].slice(0,3),p,axis[i-1][3],r,i<6?azure:teal,0,11)
  gem(p,[r,r*.99,r],i<6?azure:teal,[],0,1)
  if(i>=6){
   rod([x,y,z-r*.76],[x,y+12,z-r-11],5,.16,i%2?mint:iris,0,5)
   if(i>=8)gem([x,y,z+r*.77],[r*.65,r*.58,r*.35],i%2?0xf0bc60:gold,[.2,0,0],1)
  }
 })
 for(const s of [-1,1]){
  const point=(x,y,z)=>[s*x,y,z]
  gem(point(19,32,-3),[15,20,17],azure,[.49,.23*s,0],0,1)
  gem(point(21,19,13),[12,9,17],teal,[],0,1)
  rod(point(13,62,7),point(21,39,21),7,5,teal)
  gem(point(21,37,22),[8,5,8],mint)
  for(const j of [-1,0,1])for(const [h,z] of [[18,23],[37,25]])
   rod(point(21+j*4.8,h,z),point(21+j*6.1,h-3,z+9),2.8,.3,gold,1)
  // A fan of translucent-looking facets forms each folded bat wing.
  const shoulder=point(10,65,-11),spar=point(39,111,-19),tip=point(76,129,-18)
  rod(shoulder,spar,6,4,teal);rod(spar,tip,4,.2,mint)
  const rays=[tip,point(71,92,-11),point(64,65,-6),point(45,40,-8),point(20,26,-14),shoulder]
  for(let i=1;i<rays.length;i++){
   const a=rays[i-1],b=rays[i],m=V(...a).lerp(V(...b),.5).lerp(V(...spar),.21)
   m.z+=4
   for(const [p,q,c] of [[a,m.toArray(),iris],[m.toArray(),b,0x4c77be]]){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([...spar,...p,...q],3));g.computeVertexNormals()
    add(g,c)
   }
   rod(spar,b,2.3,.6,i%2?mint:teal)
  }
 }
 gem([0,118,21],[21,17,21],teal,[.1,0,0],0,1)
 gem([0,112,37],[14,9,16],mint,[.09,0,0],0,1)
 gem([0,106,36],[12,4,14],azure)
 for(const s of [-1,1]){
  gem([s*12,121,35],[5.7,4.7,4.7],onyx,[0,s*.5,0],0,1)
  gem([s*12.7,121.4,38.3],[2.6,3.2,2],0xffd46f,[],2,1)
  gem([s*11,126,33],[11,3.2,5],mint,[0,s*.36,s*.42])
  gem([s*6,116,49],[2,1.7,1.9],onyx)
  rod([s*11,126,15],[s*23,141,5],7,4,gold,1)
  rod([s*23,141,5],[s*24,157,-7],4,.2,0xffdf98,1)
  rod([s*12,120,13],[s*36,129,4],9,.15,azure)
  for(let i=0;i<4;i++)rod([s*13,91+i*6,8],[s*(25+i*2),93+i*7,-5],5,.1,i%2?teal:mint)
 }
 rod([0,130,25],[0,144,16],6,.28,mint)
}

const builds={'Twisted spire':spire,'Moon lamp':moon,'Orbit sculpture':orbit,'Crystal dragon':dragon}
export function makePrint(name='Copper vase'){
 const root=new T.Group()
 root.name=name
 if(!Object.hasOwn(builds,name)){
  root.name='Copper vase'
  const vase=spiral(root)
  vase.deposit(layers)
  for(const o of vase.group.children.slice())if(o.material.isMeshBasicMaterial||o.geometry.type==='TorusGeometry')o.removeFromParent()
 }else{
  const kit=studio(root);builds[name](kit);kit.finish()
 }
 return root
}

// Bin the triangle edges by height. A ray turns around the plate as it
// descends. Its outermost intersection with the current cross-section is
// the commanded position of the tip, including the tips of the wings.
function slice(item){
 const limit=new T.Box3().setFromObject(item).max.y
 const bins=Array.from({length:128},()=>[])
 const cutoff={value:0}
 const row=y=>max(0,min(bins.length-1,Math.floor(bins.length*y/limit)))
 item.traverse(mesh=>{
  if(!mesh.isMesh)return
  const {position}=mesh.geometry.attributes
  const edge=(a,b)=>{
   if(a.y===b.y)return
   if(a.y>b.y)[a,b]=[b,a]
   const e={x:a.x,z:a.z,lo:a.y,hi:b.y,dx:(b.x-a.x)/(b.y-a.y),dz:(b.z-a.z)/(b.y-a.y)}
   for(let j=row(a.y);j<=row(b.y);j++)bins[j].push(e)
  }
  for(let i=0;i<position.count;i+=3){
   const a=V().fromBufferAttribute(position,i),b=V().fromBufferAttribute(position,i+1),c=V().fromBufferAttribute(position,i+2)
   edge(a,b);edge(b,c);edge(c,a)
  }
  const mat=mesh.material
  mat.customProgramCacheKey=()=>'atelier-toolpath-1'
  mat.onBeforeCompile=shader=>{
   shader.uniforms.courseY=cutoff
   shader.vertexShader='varying float objectY;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nobjectY=position.y;')
   shader.fragmentShader='varying float objectY;uniform float courseY;\n'+shader.fragmentShader
    .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(objectY>courseY)discard;')
    .replace('#include <color_fragment>',`#include <color_fragment>
     float fil=objectY/.00026,band=1.-smoothstep(.17,.73,fwidth(fil));
     diffuseColor.rgb*=.99-.107*band*pow(.5+.5*cos(6.283185*fil),4.);
     diffuseColor.rgb+=.21*exp(-1450.*max(0.,courseY-objectY));`)
    .replace('#include <opaque_fragment>',`vec3 bedNormal=transpose(mat3(viewMatrix))*normal;
     outgoingLight+=diffuseColor.rgb*(.22+.56*max(0.,dot(bedNormal,normalize(vec3(-.6,.9,.25)))));
     #include <opaque_fragment>`)
  }
 })
 const p=V()
 return u=>{
  const y=max(.00024,u*limit),angle=tau*u*limit/.00026
  cutoff.value=y+.000005
  const dx=cos(angle),dz=sin(angle)
  let best=-Infinity
  p.set(0,y,0)
  for(const e of bins[row(y)]){
   if(e.lo>y||e.hi<y)continue
   const x=e.x+e.dx*(y-e.lo),z=e.z+e.dz*(y-e.lo)
   // A directional maximum gives a continuous perimeter on convex shells.
   const score=dx*x+dz*z-.41*abs(dx*z-dz*x)
   if(score>best){p.set(x,y,z);best=score}
  }
  return p
 }
}

export function printJobs(unit,prepare){
 const vessel=unit.bed.getObjectByName('FDM • spiral wall')
 const original=unit.live
 let name='',item,trace,printing=false
 // Stop the tour's autonomous spool when a shared print is in progress.
 // Keep its visibility test for the default, pre-job workshop.
 const bound=new T.Sphere(unit.root.position,.62)
 unit.live=(t,frustum,camera)=>{
  if(printing)unit.root.visible=frustum.intersectsSphere(bound)
  else original(t,frustum,camera)
 }
 return (seconds,elapsed,world,camera)=>{
  printing=elapsed>=0
  const next=printing&&(Object.hasOwn(builds,world?.recipe)||typeof world?.printFactory==='function')?world.recipe:''
  if(name!==next){
   item?.removeFromParent()
   item?.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   item=trace=null;name=next
   vessel.visible=!name
  }
  if(!printing||!unit.root.visible||camera.position.distanceToSquared(unit.root.position)>64)return
  const duration=(world?.printMs||40000)*.001,parkTime=min(duration*.16,2)
  const u=T.MathUtils.clamp(elapsed/(duration-parkTime),0,1)
  const finish=2*(elapsed-duration+parkTime)/parkTime
  const lift=.0034*T.MathUtils.smoothstep(finish,0,.2)+.018*T.MathUtils.smoothstep(finish,.76,1.9)
  const park=T.MathUtils.smoothstep(finish,.25,.88)
  if(!name){
   unit.pose(6+(layers-6)*u,seconds,lift,park)
   return
  }
  if(!item){
   item=typeof world?.printFactory==='function'?world.printFactory():makePrint(name)
   item.rotation.y=-PI/2
   trace=slice(item)
   prepare(item);unit.bed.add(item)
  }
  const tip=trace(u)
  unit.bed.position.y=.03-tip.y-lift
  unit.slider.position.x=T.MathUtils.lerp(-tip.z,.088,park)
  unit.head.position.z=T.MathUtils.lerp(tip.x,-.099,park)
  unit.reel.rotation.z=winding(layers*u)
  if(unit.melt)unit.melt.visible=lift<.00015
  unit.progress?.(layers*u)
  unit.update?.(seconds)
 }
}
