import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {shades} from './windows.js'
export {shades}

const {PI,sin,cos,abs,max,min}=Math
const clamp=x=>min(1,max(0,x))
const ease=x=>x*x*(3-2*x)

// decor.js supplies two half-drawn kitchen blinds in shared material meshes.
// Leave the original drums and wall fixtures in place. Remove only the cloth,
// hem weights and thin pull loops we replace with the working assemblies.
function kitchenBlinds(model){
 const kitchen=model.getObjectByName('Kitchen')
 for(const mesh of kitchen?.children||[]){
  if(!mesh.isMesh||!/^Atelier (satin|cloth)$/.test(mesh.material.name))continue
  const g=mesh.geometry,p=g.attributes.position,ix=g.index
  const keep=[]
  for(let j=0;j<ix.count;j+=3){
   const i=ix.getX(j),x=p.getX(i),y=p.getY(i),z=-p.getZ(i)
   const center=z<2.59?1.36:3.82,base=center===1.36?2.97:1.983
   if(x>.074&&x<.151&&abs(z-center)<1.073&&y>1.91&&(
    mesh.material.name==='Atelier cloth'||abs(y-base)<.03||
    (x>.121&&x<.135&&z<center-.932&&y>2.41&&y<4.03)
   ))continue
   keep.push(i,ix.getX(j+1),ix.getX(j+2))
  }
  if(keep.length!==ix.count)g.setIndex(keep)
 }
}

// Fixed-size threads. Feed the fabric off the roller without stretching the
// weave as the hem travels. Mipmaps average the fine pattern at a distance.
function linen(){
 const n=128,a=new Uint8Array(n*n*4)
 let seed=716
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
 const warp=Array.from({length:n},()=>rnd()-.5)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const v=216+warp[x]*17+warp[y]*12+12*rnd()+11*cos(x*PI)+8*cos(y*PI)
  const i=(y*n+x)*4
  a[i]=a[i+1]=a[i+2]=min(255,v);a[i+3]=255
 }
 const map=new T.DataTexture(a,n,n)
 map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true
 return new T.MeshStandardMaterial({name:'Woven solar screen',map,roughness:.96,side:T.DoubleSide,vertexColors:true})
}

function painted(geo,color){
 const n=geo.attributes.position.count,c=new T.Color(color),a=new Float32Array(n*3)
 for(let i=0;i<n;i++)c.toArray(a,3*i)
 geo.setAttribute('color',new T.BufferAttribute(a,3))
 geo.deleteAttribute('uv')
 return geo
}

export function rollerShades(model){
 kitchenBlinds(model)
 const facade=model.children.find(o=>/^02/.test(o.name))||model
 const group=new T.Group()
 group.name='Roller blinds'
 facade.add(group)
 const parts=[],hems=[],webs=[],records=[]
 const graphite=0x302e2c,coal=0x1c1b1d,bronze=0xaa865a
 const cols=24,rows=13
 const push=(list,g,color,m)=>{
  const h=painted(g,color)
  list.push((h.index?h.toNonIndexed():h).applyMatrix4(m))
 }
 let cursor=0
 for(const p of shades){
  const kitchen=p.zone==='kitchen',maker=p.zone==='maker'
  const c=cos(p.yaw),s=sin(p.yaw),w=p.width+(kitchen?.082:p.id==='east3'?.016:.047)
  const top=kitchen?4.39:maker?3.51:p.crown+.105
  const depth=kitchen?(p.id==='kitchen1'?.167:.116):maker?.107:.121
  // Stop above the tilted transom catch and the tall sink mixer, above
  // the snack display, or just above the original projecting stone sill.
  const end=kitchen?(p.id==='kitchen1'?1.524:1.277):p.sill+.086
  const rest=kitchen?(p.id==='kitchen1'?2.97:1.983):maker?3.414:p.crown-.006
  const matrix=new T.Matrix4().makeRotationY(p.yaw).setPosition(p.wallX,0,p.wallZ)
  const box=(list,color,x,y,z,u,v,d,r=.002)=>push(list,
   (r>.002?new RoundedBoxGeometry(u,v,d,1,r):new T.BoxGeometry(u,v,d)).translate(x,y,z),color,matrix)
  const pole=(color,x,y,z,r,length)=>push(parts,
   new T.CylinderGeometry(r,r,length,20).rotateZ(PI/2).translate(x,y,z),color,matrix)
  const roll=depth-.046
  if(!kitchen)pole(graphite,0,top,roll,.05,w+.01)
  if(!maker&&!kitchen)box(parts,graphite,0,top+.044,.065,w+.054,.015,.132)
  const shaft=kitchen?.116:roll
  for(const k of [-1,1]){
   const x=k*(w/2+.013)
   box(parts,graphite,x,top,.067,.021,.124,.134)
   pole(bronze,x+k*.012,top,shaft,.021,.009)
   box(hems,coal,k*(w/2-.002),0,depth,.014,.043,.033)
  }
  // Continuous-loop chain tensioner on the room side of the jamb.
  const side=p.id==='east3'||p.id==='east1'||p.id==='south1'?-1:1
  const x=side*(w/2+.01),y=kitchen?1.67:1.295
  const path=[[top,shaft-.018],[y+.06,.086],[y,.086],[y-.012,.089],[y-.018,.104],[y-.012,.12],[y,.122],[y+.06,.122],[top,shaft+.019]]
  const curve=new T.CatmullRomCurve3(path.map(([a,b])=>new T.Vector3(x,a,b)))
  push(parts,new T.TubeGeometry(curve,46,.0027,6,false),0x807468,matrix)
  box(parts,graphite,x,y+.007,.051,.016,.054,.104)
  pole(bronze,x,y,.104,.014,.021)
  const start=cursor,first=hems.length-2
  box(hems,graphite,0,0,depth,w,.041,.029,.005)
  box(hems,0x504d46,0,-.014,depth+.014,w-.02,.0028,.003)
  box(hems,bronze,side*(w/2-.042),0,depth+.016,.039,.013,.003)
  for(let i=first;i<hems.length;i++)cursor+=hems[i].attributes.position.count
  const web=new T.PlaneGeometry(w,1,cols,rows)
  const color=new T.Color(kitchen||maker?0x393635:0xada08b)
  const colors=[]
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
   const edge=col===0||col===cols?.78:1
   const tint=edge*(row===0?.54:row===rows?.76:.993+.018*sin(col*3.19))
   colors.push(color.r*tint,color.g*tint,color.b*tint)
  }
  web.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  webs.push(web)
  records.push({p,c,s,w,top,depth,end,rest,start,last:cursor,y:rest,target:rest})
 }
 const metal=new T.MeshStandardMaterial({name:'Blackened roller fittings',vertexColors:true,metalness:.47,roughness:.39})
 function batch(name,list,material){
  const g=mergeGeometries(list),mesh=new T.Mesh(g,material)
  mesh.name=name;mesh.receiveShadow=mesh.castShadow=true
  group.add(mesh)
  return g
 }
 batch('Rollers and chain guides',parts,metal)
 const rail=batch('Weighted hems',hems,metal),cloth=batch('Woven roller panels',webs,linen())
 const hem=rail.attributes.position,base=hem.array.slice(),pos=cloth.attributes.position,uv=cloth.attributes.uv
 for(const a of [hem,pos,uv])a.setUsage(T.DynamicDrawUsage)
 function shape(r,index){
  const {p,c,s,w,top,y,depth,start,last}=r
  for(let i=start;i<last;i++)hem.setY(i,base[3*i+1]+y)
  let i=index*(cols+1)*(rows+1)
  for(let row=0;row<=rows;row++){
   const v=row/rows,h=top-v*(top-y)
   for(let col=0;col<=cols;col++,i++){
    const u=col/cols,x=(u-.5)*w
    const z=depth+.0037*sin(v*PI)*(sin(28*u+v*.6)+.5*sin(64*u))
    pos.setXYZ(i,p.wallX+c*x+s*z,h,p.wallZ-s*x+c*z)
    uv.setXY(i,w*u*6,(h-y)*6)
   }
  }
 }
 function refresh(){
  pos.needsUpdate=uv.needsUpdate=hem.needsUpdate=true
  cloth.computeVertexNormals()
  rail.boundingBox=rail.boundingSphere=cloth.boundingBox=cloth.boundingSphere=null
 }
 records.forEach(shape);refresh()
 let initial=true
 return (states,seconds)=>{
  let changed=false
  for(let i=0;i<records.length;i++){
   const r=records[i],target=states?.[r.p.id]?.closed?r.end:r.rest
   if(target!==r.target){
    r.from=r.y;r.target=target;r.at=seconds
    r.duration=initial?0:min(1.52,.23+.535*abs(r.from-r.target))
   }
   if(r.y===target)continue
   const t=r.duration&&seconds>=r.at?clamp((seconds-r.at)/r.duration):1
   r.y=t===1?target:r.from+(target-r.from)*ease(t)
   shape(r,i);changed=true
  }
  initial=false
  if(changed)refresh()
  return changed
 }
}
