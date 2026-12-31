import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {props} from './props.js'

const {sin,cos,abs,PI}=Math
const vector=(x,y,z)=>new T.Vector3(x,y,z)
const square=(x)=>x*x
const dimensions=p=>vector(p.sx,p.sy,p.sz)
const centre=p=>vector(p.x,p.y,p.z)

// The room is stored in material batches. Weld the topology for classification
// only, so UV seams and hard normals remain intact. Test WHOLE connected parts
// against a prop envelope to leave supporting shelves and counters untouched.
function bind(mesh,items){
 if(mesh.material?.name==='Woody growth'||!mesh.isMesh||mesh.isInstancedMesh||mesh.isSkinnedMesh||!items.length)return
 const src=mesh.geometry,p=src.attributes.position,n=src.attributes.normal
 const bounds=new T.Box3().setFromBufferAttribute(p).applyMatrix4(mesh.matrixWorld)
 const possible=items.filter(o=>o.bounds.intersectsBox(bounds))
 if(!possible.length)return
 const index=src.index?.array,roots=new Uint32Array(p.count),same=new Map()
 function root(i){
  while(i!==roots[i]){roots[i]=roots[roots[i]];i=roots[i]}
  return i
 }
 // Integer keys avoid string allocations. Coordinates are local to the
 // authoring module (maximum 20 m), with a 50 μm weld tolerance.
 for(let i=0;i<p.count;i++){
  const key=(Math.round(p.getX(i)*10000)*262144+Math.round(p.getY(i)*10000))*262144+Math.round(p.getZ(i)*10000)
  roots[i]=same.get(key)??i
  if(roots[i]===i)same.set(key,i)
 }
 const used=new Uint8Array(p.count)
 for(let j=0;j<(index?index.length:p.count);j+=3){
  const a=index?index[j]:j,b=index?index[j+1]:j+1,c=index?index[j+2]:j+2
  used[a]=used[b]=used[c]=1
  const r=root(a)
  roots[root(b)]=r;roots[root(c)]=r
 }
 const components=new Map(),v=vector()
 for(let i=0;i<p.count;i++)if(used[i]){
  const id=root(i)
  let part=components.get(id)
  if(!part){part={box:new T.Box3(),ids:[]};components.set(id,part)}
  part.box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld))
  part.ids.push(i)
 }
 const picked=new Map()
 for(const {box,ids} of components.values()){
  box.getCenter(v)
  let dist=Infinity,which=null
  for(const o of possible){
   if(!o.bounds.containsBox(box))continue
   const a=o.p,d=square((v.x-a.x)/a.sx)+square((v.y-a.y)/a.sy)+square((v.z-a.z)/a.sz)
   if(d<dist){dist=d;which=o}
  }
  if(!which)continue
  if(!picked.has(which))picked.set(which,[])
  const indices=picked.get(which)
  for(const i of ids)indices.push(i)
 }
 if(!picked.size)return
 // Split shared geometry once per bench, retaining one draw per material.
 // UVs, colors and indices can still be shared. Animation always reads from
 // immutable rest vertices, never from a previous tween.
 const g=mesh.geometry=new T.BufferGeometry()
 g.setIndex(src.index)
 for(const [key,attr] of Object.entries(src.attributes)){
  if(key==='position'||key==='normal'){
   const a=new T.Float32BufferAttribute(new Float32Array(attr.count*3),3)
   for(let i=0;i<attr.count;i++)a.setXYZ(i,attr.getX(i),attr.getY(i),attr.getZ(i))
   g.setAttribute(key,a.setUsage(T.DynamicDrawUsage))
  }else g.setAttribute(key,attr)
 }
 const world=mesh.matrixWorld.clone(),inverse=world.clone().invert(),local=new T.Matrix4()
 const out=g.attributes.position,normal=g.attributes.normal
 for(const [o,ids] of picked){
  o.vertices+=ids.length
  o.apply.push(m=>{
   local.multiplyMatrices(inverse,m).multiply(world)
   for(const i of ids){
    v.fromBufferAttribute(p,i).applyMatrix4(local);out.setXYZ(i,v.x,v.y,v.z)
    if(n){v.fromBufferAttribute(n,i).transformDirection(local);normal.setXYZ(i,v.x,v.y,v.z)}
   }
   out.needsUpdate=true
   if(n)normal.needsUpdate=true
   g.boundingBox=g.boundingSphere=null
  })
 }
}

function display(){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=300
 const g=canvas.getContext('2d'),gradient=g.createLinearGradient(0,15,200,250)
 gradient.addColorStop(0,'#2356ad');gradient.addColorStop(.5,'#71cab6');gradient.addColorStop(1,'#fddb92')
 g.fillStyle=gradient;g.fillRect(0,0,512,300)
 for(let i=0;i<5;i++){
  g.fillStyle=['#96c2ad','#55959c','#245367','#282b47','#142637'][i]
  g.beginPath();g.moveTo(0,300)
  for(let x=0;x<=512;x+=2)g.lineTo(x,144+26*i+23*sin(.015*x+i*3)+8*sin(.043*x+.5*i)+4*cos(.091*x+i))
  g.lineTo(512,300);g.fill()
 }
 g.fillStyle='#ffeac4';g.beginPath();g.arc(329,76,28,0,PI*2);g.fill()
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map:texture})
}

// Only the fronts of the fitted cabinets are present in the room asset.
// Build a shallow insert in local cabinet coordinates. The case and all of
// its contents render as one colored mesh when its door swings out.
function cupboard(g,p,mat){
 const side=p.sx<p.sz,w=(side?p.sz:p.sx)-.025,h=p.sy-.021
 const parts=[]
 const add=(geo,c,x,y,z)=>{
  geo.translate(x,y,z)
  const rgb=new T.Color(c),n=geo.attributes.position.count
  const colors=new Float32Array(3*n)
  for(let j=0;j<n;j++)rgb.toArray(colors,j*3)
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  parts.push(geo)
 }
 const box=(c,x,y,z,a,b,d)=>add(new T.BoxGeometry(a,b,d),c,x,y,z)
 const tin=(c,x,y,z,r,l,r2=r)=>add(new T.CylinderGeometry(r2,r,l,12),c,x,y+l*.5,z)
 const chilled=p.cold,depth=chilled?.097:.057,edge=chilled?0x97a4a8:0x966241
 box(chilled?0x637880:0x342822,0,0,0,w,h,.005)
 for(const t of [-1,1]){
  box(edge,t*w*.492,0,depth*.44,.012,h,depth)
  box(edge,0,t*h*.493,depth*.44,w,.011,depth)
 }
 const palette=[0x346d6d,0xc9843b,0x98493e,0x547455,0xf8e5ac,0x263a4b]
 const count=chilled?5:h>1?4:3
 for(let j=0;j<count;j++){
  const y=(-.46+.93*j/count)*h
  box(chilled?0xafe4e7:0xad8a67,0,y,depth*.47,w,.011,depth)
  box(chilled?0xd3dce0:0xaa7949,0,y,depth*.95,w,.016,.009)
  const cols=chilled?6:3
  for(let n=0;n<cols;n++){
   const x=(n+.5-cols/2)*w*.88/cols
   const r=chilled?.035:.028,z=depth*.53
   const c=palette[(j*3+Math.floor(n/2)+(p.id.endsWith('b')?2:0))%6]
   const l=chilled?.115+(j%3)*.024:.069+(n%2)*.027
   if(!chilled&&(j+n)%3===1){
    for(let k=0;k<4;k++)tin(0xf6ead4,x,y+.008+k*.013,z,.026,.015,.038)
   }else{
    tin(c,x,y+.008,z,r,l)
    tin(0xefdebd,x,y+.011+l*.22,z,r+.0006,.37*l)
    tin(c,x,y+.009+l*.33,z,r+.001,.008)
    if(chilled&&(j+n)%3){
     tin(c,x,y+.008+l,z,r,.032,.016)
     tin(c,x,y+.04+l,z,.016,.026)
     tin(0xf7e3ba,x,y+.066+l,z,.017,.012)
    }else tin(chilled?0xe7eced:0x735138,x,y+.008+l,z,r+.001,.009)
   }
  }
 }
 const mesh=new T.Mesh(mergeGeometries(parts),mat)
 const plane=p.cold?.065:p.id==='locker'?.034:.027
 mesh.rotation.y=side?-PI/2:0
 mesh.position.set(p.x+(side?plane:0),p.y,p.z-(side?0:plane))
 g.add(mesh)
}
function extras(node,items){
 const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.09})
 const lit=display(),flame=new T.MeshBasicMaterial({color:0xffae42}),wax=new T.MeshBasicMaterial({color:0xffead2})
 const cold=new T.MeshStandardMaterial({color:0xd0dfe1,emissive:0x667578}),trim=new T.MeshStandardMaterial({color:0x453d39})
 const plank=new T.MeshStandardMaterial({color:0xb99875,roughness:.63})
 const unit=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,10,8)
 const attach=(g,geo,mat,x,y,z,w,h,d)=>{
  const a=new T.Mesh(geo,mat)
  a.position.set(x,y,z);a.scale.set(w,h,d)
  g.add(a);return a
 }
 for(const o of items){
  const {p}=o
  if(!(p.flame||p.screen||p.slide||p.cold||p.hinge))continue
  const g=new T.Group()
  g.name=p.label+' · '+p.id;g.visible=false
  node.add(g)
  const box=(...a)=>attach(g,unit,...a)
  if(p.flame){
   const a=attach(g,sphere,flame,p.x,p.flame+.018,p.z,.012,.024,.012)
   a.rotation.z=-.21
   attach(g,sphere,wax,p.x,p.flame+.012,p.z,.0126,.016,.0126)
   const pool=attach(g,sphere,new T.MeshBasicMaterial({color:0xff9d39,blending:T.AdditiveBlending,transparent:true,opacity:.16,depthWrite:false}),p.x,p.flame+.015,p.z,.025,.04,.025)
   pool.renderOrder=3
  }else if(p.screen){
   const s=p.face||1
   if(p.screen==='monitor')box(lit,p.x,p.y+.004,p.z+.025*s,.566,.313,.001).rotation.y=s>0?0:PI
   if(p.screen==='laptop')box(lit,p.x,.873,p.z-.127*s,.338,.204,.001).rotation.set(-.236,s===1?0:PI,0,'YXZ')
   if(p.screen==='editor')box(lit,p.x+.0176,1.010,p.z-.095,.314,.19,.001).rotation.set(-.29,-.14,0,'YXZ')
  }else if(p.slide){
   // The original drawers are just faces. Sleeve a full open-sided tray
   // behind them, positioned relative to the moving fronts.
   const across=p.slide[0]!==0,length=abs(p.slide[across?0:1])+.03
   const w=(across?p.sz:p.sx)-.039,h=p.sy*.71
   const insert=(m,x,y,z,a,b,c)=>{
    const r=box(m,x,y,z,a,b,c)
    r.position.applyAxisAngle(vector(0,1,0),Math.atan2(...p.slide)).add(centre(p))
    r.rotation.y=Math.atan2(...p.slide)
   }
   const bin=p.id.startsWith('sort')
   insert(trim,0,-h/2,-length/2,w,.014,length)
   for(const s of [-1,1])insert(bin?trim:plank,s*w/2,0,-length/2,.012,h,length)
   insert(trim,0,0,-length,w,h,.012)
   if(!bin){
    insert(plank,0,-h*.47,-length/2,w*.98,.012,length*.97)
    insert(cold,-w*.17,-h*.35,-length*.46,w*.47,.012,length*.51)
    insert(trim,w*.17,-h*.33,-length*.4,.016,.013,length*.57)
   }
  }else{
   // A recessed liner behind a door stays fixed while its hinge moves.
   if(p.id==='cooler')continue
   cupboard(g,p,enamel)
   o.apply.push((_,open)=>{g.visible=open>.24})
   continue
  }
  o.apply.push((m,open,on)=>{
   g.visible=p.slide?open>.004:on
   if(g.visible){g.matrixAutoUpdate=false;g.matrix.copy(m);g.matrixWorldNeedsUpdate=true}
  })
 }
}

export function propModels(model){
 model.updateMatrixWorld(true)
 const items=props.map(p=>({
  p,apply:[],vertices:0,current:{x:p.x,y:p.y,z:p.z,yaw:0,open:0,on:false},
  bounds:new T.Box3().setFromCenterAndSize(centre(p),dimensions(p)).expandByScalar(.002)
 }))
 const perLayer=items.filter(o=>!o.p.screen&&!o.p.plant)
 for(const layer of model.children){
  if(/^13/.test(layer.name)){
   for(const node of layer.children){
    const loc=node.getWorldPosition(vector())
    const o=items.find(({p})=>p.plant&&Math.hypot(loc.x-p.x,loc.z-p.z)<.02)
    if(!o)continue
    o.plant=node
    const original=node.rotation.y
    o.apply.push((m,open,on,yaw)=>{node.rotation.y=original+yaw;node.updateMatrixWorld(true)})
    // The renderer batches identical geometry across objects. Each planter
    // retains its own transform, including its separate pot and soil meshes.
    node.traverse(m=>{if(m.isMesh)m.userData.rigidProp=true})
   }
  }
  if(!/^(08|09|10|11|12)/.test(layer.name))continue
  for(const anchor of layer.children){
   if(!/^(Bench[_ ]0[4678]|Kitchen|Print[_ ]workshop|Salon|Tea[_ ]lounge|Cocktail[_ ]table|Welcome[_ ]desk)/.test(anchor.name))continue
   for(const part of anchor.children){
    if(part.isMesh)bind(part,perLayer)
    else if(!part.name)for(const o of part.children)bind(o,perLayer)
   }
  }
 }
 const details=new T.Group()
 details.name='Action details';model.add(details)
 extras(details,items)
 const m=new T.Matrix4(),pivot=new T.Matrix4()
 let initialized=false
 function sync(states,time){
  let dirty=false
  for(const o of items){
   const {p,current:c}=o,s=states?.[p.id]
   const code=s?.rev??-1
   if(o.code!==code){
    o.code=code
    const x=s?.x??p.x,y=s?.y??p.y,z=s?.z??p.z,yaw=s?.yaw||0
    const turn=Math.atan2(sin(yaw-c.yaw),cos(yaw-c.yaw))
    const dest={x,y,z,yaw:c.yaw+turn,open:+!!s?.open,on:!!s?.on}
    if(dest.open===c.open&&dest.on===c.on&&Math.abs(turn)<1e-5&&Math.hypot(x-c.x,z-c.z,y-c.y)<1e-5){o.tween=null;continue}
    const travel=Math.hypot(x-c.x,z-c.z)
    o.tween={from:{...c},dest,start:time,duration:initialized?Math.min(.82,.32+travel*.16):0,lift:Math.min(.18,travel*.22)}
   }
   if(!o.tween)continue
   const {from,dest,start,duration,lift}=o.tween
   const u=duration&&time>=start?Math.min(1,Math.max(0,(time-start)/duration)):1,t=u*u*(3-2*u)
   const mix=k=>from[k]+(dest[k]-from[k])*t
   c.x=mix('x');c.y=mix('y')+4*lift*t*(1-t);c.z=mix('z');c.yaw=mix('yaw');c.open=mix('open');c.on=dest.on
   let dx=c.x-p.x,dz=c.z-p.z
   if(p.slide){dx+=c.open*p.slide[0];dz+=c.open*p.slide[1]}
   const [x,z,a]=p.hinge||[p.x,p.z,0]
   m.makeRotationY(c.yaw+a*c.open).setPosition(x+dx,c.y-p.y,z+dz).multiply(pivot.makeTranslation(-x,0,-z))
   for(const apply of o.apply)apply(m,c.open,c.on,c.yaw)
   if(u===1||p.screen)o.tween=null
   dirty=true
  }
  initialized=true
  return dirty
 }
 const plants=new Map(items.filter(o=>o.plant).map(o=>[o.p.id,o.plant]))
 function pickPlant(id,ray){
  const group=plants.get(id)
  return !group||!!ray.intersectObject(group,true)[0]
 }
 return {sync,items,pickPlant}
}
