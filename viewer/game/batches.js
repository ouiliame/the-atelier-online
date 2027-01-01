// Draw the fixed room as compact blocks: one material, one patch of floor.
// The authored meshes run the length of a 49 m layer, so the frustum could
// never reject them. They stay in the tree, unseen by the camera, for picking,
// names and every module that moves or hides one of them.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {occluder} from './occlusion.js'

const readers=['getX','getY','getZ','getW']
// A camera pass sees the blocks; a raycaster sees the authored meshes.
let drawing=false
const unseen=new T.Layers()
unseen.test=()=>!drawing

const shown=(o,root)=>{
 for(;o&&o!==root;o=o.parent)if(!o.visible)return false
 return true
}
const solid=m=>m.side===T.DoubleSide&&!m.alphaTest&&!m.alphaMap&&m.colorWrite
// Square metres. Smaller faces hide too little to pay for themselves.
const broad=.6,middle=new T.Vector3(24.5,1.6,-10.2)
const within=(o,layer)=>{
 for(;o;o=o.parent)if(o===layer)return true
 return false
}
const plain=T.Object3D.prototype
function fixed(o){
 const m=o.material,g=o.geometry
 return o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.isBatchedMesh&&!o.morphTargetInfluences&&
  !Array.isArray(m)&&!m.transparent&&m.visible&&o.frustumCulled&&!o.renderOrder&&!o.customDepthMaterial&&
  o.onBeforeRender===plain.onBeforeRender&&!Object.keys(g.morphAttributes).length&&
  g.drawRange.start===0&&g.drawRange.count===Infinity&&o.matrixWorld.determinant()>0
}
// Most of the room is plain paint, plastic and metal: one shader, a colour,
// a roughness and a grain. Draw a whole family together and look those up per
// vertex. A finish with a photograph or a glow keeps its own material.
const slots=24,textures=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','bumpMap','displacementMap','alphaMap','lightMap','envMap']
function grain(m,renderer){
 const shader={uniforms:{},vertexShader:'',fragmentShader:''}
 m.onBeforeCompile(shader,renderer)
 return shader.uniforms
}
function family(m,renderer){
 if(m.type!=='MeshStandardMaterial'||m.emissive.getHex()||m.wireframe||m.flatShading||m.alphaTest||textures.some(k=>m[k]))return null
 const u=grain(m,renderer)
 return {recipe:u.atelierFinish?.value,key:[JSON.stringify(m.defines),m.customProgramCacheKey(),u.atelierDetail?.value.uuid,m.side,m.shadowSide,m.vertexColors,m.envMapIntensity,m.opacity,m.toneMapped,m.fog,m.dithering,m.polygonOffset,m.depthTest,m.depthWrite,m.colorWrite,m.blending].join()}
}
function pigments(first){
 const palette=Array.from({length:slots*3},()=>new T.Vector4()),m=first.clone()
 m.name='Painted finishes'
 m.defines={...first.defines}
 m.color.set(0xffffff);m.roughness=m.metalness=1
 m.customProgramCacheKey=()=>first.customProgramCacheKey()+'|palette'
 m.onBeforeCompile=(shader,context)=>{
  first.onBeforeCompile(shader,context)
  shader.uniforms.palette={value:palette}
  shader.vertexShader='attribute float pigment;uniform vec4 palette['+slots*3+'];varying vec4 paint,atelierFinish;varying float metal;\n'+
   shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nint at=int(pigment+.5)*3;paint=palette[at];metal=palette[at+1].x;atelierFinish=palette[at+2];')
  shader.fragmentShader='varying vec4 paint;varying float metal;\n'+(shader.fragmentShader.includes('uniform vec4 atelierFinish;')?'':'varying vec4 atelierFinish;\n')+
   shader.fragmentShader.replace('uniform vec4 atelierFinish;','varying vec4 atelierFinish;')
    .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=paint.rgb;')
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=paint.a;')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=metal;')
 }
 return {material:m,palette,finishes:[]}
}

// Recursively halve the longer side of the floor until a block is small
// enough to reject, or its triangles are too few to be worth another draw.
function divide(order,center,lo,hi,limit,out){
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
 for(let i=lo;i<hi;i++){
  const x=center[order[i]*2],z=center[order[i]*2+1]
  if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z
 }
 if(hi-lo<=limit||Math.max(x1-x0,z1-z0)<2.4){out.push([lo,hi]);return}
 const axis=x1-x0>z1-z0?0:1,middle=axis?(z0+z1)/2:(x0+x1)/2
 // Stable, so each block keeps the authored order and its vertex locality.
 const late=new Uint32Array(hi-lo)
 let a=lo,n=0
 for(let i=lo;i<hi;i++){
  const t=order[i]
  if(center[t*2+axis]<middle)order[a++]=t;else late[n++]=t
 }
 order.set(late.subarray(0,n),a)
 divide(order,center,lo,a,limit,out);divide(order,center,a,hi,limit,out)
}

// Recut meshes of one material into compact pieces that share vertices.
export function carve(meshes,limit){
 if(!meshes.length)return []
 const mesh=meshes[0],g=meshes.length>1?mergeGeometries(meshes.map(m=>m.geometry)):mesh.geometry
 if(!g)return meshes
 const P=g.attributes.position,index=g.index.array,tris=index.length/3
 const order=new Uint32Array(tris).map((_,i)=>i),center=new Float32Array(tris*2),ranges=[]
 for(let i=0;i<tris*2;i++)for(let j=0;j<3;j++)center[i]+=(i&1?P.getZ(index[(i>>1)*3+j]):P.getX(index[(i>>1)*3+j]))/3
 divide(order,center,0,tris,limit,ranges)
 const v=new T.Vector3()
 const pieces=ranges.map(([lo,hi])=>{
  const list=order.subarray(lo,hi),out=new index.constructor(list.length*3),box=new T.Box3()
  for(let i=0;i<out.length;i++)box.expandByPoint(v.fromBufferAttribute(P,out[i]=index[list[Math.floor(i/3)]*3+i%3]))
  const part=new T.BufferGeometry()
  for(const [k,a] of Object.entries(g.attributes))part.setAttribute(k,a)
  part.setIndex(new T.BufferAttribute(out,1));part.boundingBox=box;part.boundingSphere=box.getBoundingSphere(new T.Sphere())
  const piece=new T.Mesh(part,mesh.material)
  piece.name=mesh.name;piece.renderOrder=mesh.renderOrder;piece.raycast=()=>{}
  mesh.parent.add(piece)
  return piece
 })
 for(const m of meshes)m.visible=false
 return pieces
}

export function blocks(model,renderer,{limit=4500,floor=null,outside=[]}={}){
 const root=new T.Group()
 root.name='Room blocks'
 const groups=new Map(),kinds=new Map(),watched=[],leaves=[],crowds=[]
 const view=occluder()
 model.updateMatrixWorld(true)
 model.traverseVisible(o=>{
  if(!o.isMesh||within(o,floor)||o.material.name==='rug')return
  if(o.isInstancedMesh){gather(o);return}
  if(!fixed(o))return
  const g=o.geometry
  const list=Object.keys(g.attributes).sort().map(k=>k+g.attributes[k].itemSize)
  if(!kinds.has(o.material))kinds.set(o.material,family(o.material,renderer))
  const kind=kinds.get(o.material)
  let key=[kind?kind.key:o.material.uuid,list,o.castShadow,o.receiveShadow].join('|')
  while(groups.get(key)?.paint?.finishes.length===slots&&!groups.get(key).paint.finishes.includes(o.material))key+='+'
  if(!groups.has(key))groups.set(key,{sources:[],leaves:[],paint:kind&&pigments(o.material)})
  const group=groups.get(key),{paint}=group
  if(paint&&!paint.finishes.includes(o.material))paint.finishes.push(o.material)
  const source={o,group,layers:o.layers,movable:!!o.userData.rigidProp||g.attributes.position.usage===T.DynamicDrawUsage}
  group.sources.push(source);watched.push(source)
 })
 // Chairs and lamps repeat one shape across the floor. Keep the instancing,
 // but hand the GPU only those in view. Parts of one chair share a test.
 function gather(o){
  if(Array.isArray(o.material)||o.material.transparent||o.instanceColor||o.morphTexture||o.renderOrder)return
  const mesh=new T.InstancedMesh(o.geometry,o.material,o.instanceMatrix.count)
  mesh.name=o.name;mesh.castShadow=o.castShadow;mesh.receiveShadow=o.receiveShadow
  mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;mesh.raycast=()=>{}
  o.geometry.computeBoundingBox()
  const a=o.instanceMatrix.array
  let crowd=crowds.find(c=>c.parts[0].o.parent===o.parent&&c.parts[0].o.count===o.count&&c.parts[0].o.instanceMatrix.array.every((v,i)=>v===a[i]))
  if(!crowd)crowds.push(crowd={parts:[],shape:new T.Box3(),boxes:[],version:-1,world:new T.Matrix4(),last:''})
  crowd.parts.push({o,mesh});crowd.shape.union(o.geometry.boundingBox)
  o.layers=unseen
  root.add(mesh)
 }
 function place(crowd){
  const {o}=crowd.parts[0]
  if(crowd.version===o.instanceMatrix.version&&crowd.world.equals(o.matrixWorld))return
  crowd.version=o.instanceMatrix.version;crowd.world.copy(o.matrixWorld);crowd.last=''
  crowd.boxes=Array.from({length:o.count},(_,i)=>{const m=new T.Matrix4();o.getMatrixAt(i,m);return crowd.shape.clone().applyMatrix4(m.premultiply(o.matrixWorld))})
 }
 const normal=new T.Matrix3(),v=new T.Vector3()
 // World coordinates of one authored mesh, as flat arrays.
 function expand({o},name){
  const a=o.geometry.attributes[name],size=a.itemSize,n=a.count,out=new Float32Array(n*size)
  if(a.array instanceof Float32Array&&!a.isInterleavedBufferAttribute)out.set(a.array.length===out.length?a.array:a.array.subarray(0,out.length))
  else for(let k=0;k<size;k++){const read=readers[k];for(let i=0;i<n;i++)out[i*size+k]=a[read](i)}
  if(!['position','normal','tangent'].includes(name))return out
  const direction=name!=='position',e=direction&&name==='normal'?normal.getNormalMatrix(o.matrixWorld).elements:null,w=o.matrixWorld.elements
  const [a0,a1,a2,b0,b1,b2,c0,c1,c2]=e||[w[0],w[1],w[2],w[4],w[5],w[6],w[8],w[9],w[10]]
  const tx=direction?0:w[12],ty=direction?0:w[13],tz=direction?0:w[14]
  for(let i=0;i<out.length;i+=size){
   const x=out[i],y=out[i+1],z=out[i+2]
   let p=a0*x+b0*y+c0*z+tx,q=a1*x+b1*y+c1*z+ty,r=a2*x+b2*y+c2*z+tz
   if(direction){const l=1/(Math.sqrt(p*p+q*q+r*r)||1);p*=l;q*=l;r*=l}
   out[i]=p;out[i+1]=q;out[i+2]=r
  }
  return out
 }
 const note=s=>{
  s.matrix=s.o.matrixWorld.elements.slice()
  s.attributes=Object.values(s.o.geometry.attributes)
  s.versions=s.attributes.map(a=>a.version)
  s.index=s.o.geometry.index?.version
 }
 function build(group){
  for(const leaf of group.leaves){leaf.mesh.removeFromParent();leaf.mesh.geometry.dispose();leaves.splice(leaves.indexOf(leaf),1)}
  group.leaves=[]
  const {sources}=group
  if(!sources.length){group.faces=null;return}
  const keys=Object.keys(sources[0].o.geometry.attributes),data={},starts=[]
  let verts=0,count=0
  for(const s of sources){
   const g=s.o.geometry
   starts.push(verts);verts+=g.attributes.position.count;count+=(g.index?g.index.count:g.attributes.position.count)
   s.places=s.movable?[]:null;note(s)
  }
  for(const k of keys){
   const size=sources[0].o.geometry.attributes[k].itemSize,all=data[k]={size,array:new Float32Array(verts*size)}
   sources.forEach((s,i)=>all.array.set(expand(s,k),starts[i]*size))
  }
  if(group.paint){
   const {finishes}=group.paint,ids=data.pigment={size:1,array:new Float32Array(verts)}
   sources.forEach((s,i)=>ids.array.fill(finishes.indexOf(s.o.material),starts[i],starts[i+1]))
   keys.push('pigment')
  }
  const index=new Uint32Array(count),owner=new Uint32Array(verts)
  let at=0
  sources.forEach((s,i)=>{
   const g=s.o.geometry,base=starts[i],n=g.attributes.position.count
   owner.fill(i,base,base+n)
   if(g.index){const a=g.index.array;for(let j=0;j<a.length;j++)index[at++]=a[j]+base}
   else for(let j=0;j<n;j++)index[at++]=j+base
  })
  const P=data.position.array,tris=count/3,order=new Uint32Array(tris),center=new Float32Array(tris*2)
  for(let i=0;i<tris;i++){
   order[i]=i
   const a=index[i*3]*3,b=index[i*3+1]*3,c=index[i*3+2]*3
   center[i*2]=(P[a]+P[b]+P[c])/3;center[i*2+1]=(P[a+2]+P[b+2]+P[c+2])/3
  }
  group.faces=[]
  const big=new Uint8Array(tris)
  const wall=solid(sources[0].o.material)
  for(let i=0;i<tris;i++){
   const a=index[i*3]*3,b=index[i*3+1]*3,c=index[i*3+2]*3
   const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2]
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
   if(nx*nx+ny*ny+nz*nz<4*broad*broad)continue
   big[i]=1
   if(!wall||sources[owner[a/3]].movable)continue
   for(const k of [a,b,c])group.faces.push(P[k],P[k+1],P[k+2])
  }
  const ranges=[]
  divide(order,center,0,tris,group.paint?limit*2:limit,ranges)
  const slot=new Int32Array(verts).fill(-1),used=new Uint32Array(verts)
  for(const [lo,hi] of ranges){
   const list=order.subarray(lo,hi)
   let fill=0
   const out=new Uint32Array(list.length*3)
   for(let i=0,k=0;i<list.length;i++)for(let j=0;j<3;j++){
    const old=index[list[i]*3+j]
    if(slot[old]<0){slot[old]=fill;used[fill++]=old}
    out[k++]=slot[old]
   }
   const g=new T.BufferGeometry()
   for(const k of keys){
    const {size,array}=data[k],a=new Float32Array(fill*size)
    for(let i=0,n=0;i<fill;i++)for(let j=0,from=used[i]*size;j<size;j++)a[n++]=array[from+j]
    g.setAttribute(k,new T.BufferAttribute(a,size))
   }
   g.setIndex(new T.BufferAttribute(fill<65535?new Uint16Array(out):out,1))
   const first=sources[0].o,mesh=new T.Mesh(g,group.paint?.material||first.material)
   mesh.name=mesh.material.name+' · block'
   mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow
   mesh.matrixAutoUpdate=false;mesh.raycast=()=>{}
   const {material:m}=mesh,leaf={mesh,matters:!m.emissive||m.emissive.getHex()>0||list.some(t=>big[t]),box:new T.Box3().setFromBufferAttribute(g.attributes.position)}
   g.boundingBox=leaf.box;g.boundingSphere=leaf.box.getBoundingSphere(new T.Sphere())
   for(let i=0;i<fill;i++){
    const old=used[i]
    slot[old]=-1
    const s=sources[owner[old]]
    if(!s.places)continue
    let place=s.places.at(-1)
    if(place?.leaf!==leaf)s.places.push(place={leaf,from:[],to:[]})
    place.from.push(old-starts[owner[old]]);place.to.push(i)
   }
   root.add(mesh);group.leaves.push(leaf);leaves.push(leaf)
  }
 }
 // A prop slides or a plant turns: rewrite only its own vertices.
 function move(s){
  note(s)
  for(const k of Object.keys(s.o.geometry.attributes)){
   const a=expand(s,k),size=s.o.geometry.attributes[k].itemSize
   for(const {leaf,from,to} of s.places){
    const target=leaf.mesh.geometry.attributes[k],out=target.array
    for(let i=0;i<to.length;i++)for(let j=0;j<size;j++)out[to[i]*size+j]=a[from[i]*size+j]
    target.needsUpdate=true
   }
  }
  for(const {leaf} of s.places){leaf.box.setFromBufferAttribute(leaf.mesh.geometry.attributes.position);leaf.box.getBoundingSphere(leaf.mesh.geometry.boundingSphere)}
 }
 // Anything else that turns out to change goes back to being drawn itself.
 function sync(){
  let gone
  for(const {paint} of groups.values())paint?.finishes.forEach((m,i)=>{
   const [a,b,c]=paint.palette.slice(i*3),{recipe}=kinds.get(m)
   a.set(m.color.r,m.color.g,m.color.b,m.roughness);b.x=m.metalness
   if(recipe)c.copy(recipe)
  })
  for(const s of watched){
   const {o}=s,e=o.matrixWorld.elements,g=o.geometry
   let changed=false
   for(let i=0;i<16;i++)if(e[i]!==s.matrix[i]){changed=true;break}
   for(let i=0;!changed&&i<s.versions.length;i++)changed=s.attributes[i].version!==s.versions[i]
   const swapped=s.geometry!==g||s.material!==o.material||s.code!==o.material.version||g.index?.version!==s.index||!shown(o,model)
   if(swapped||changed&&!s.movable)(gone??=[]).push(s)
   else if(changed)move(s)
  }
  if(!gone)return
  for(const s of gone){
   s.o.layers=s.layers
   s.group.sources.splice(s.group.sources.indexOf(s),1)
   watched.splice(watched.indexOf(s),1)
  }
  for(const group of new Set(gone.map(s=>s.group)))build(group)
  walls();last=null
  root.updateMatrixWorld(true)
 }
 for(const s of watched){s.geometry=s.o.geometry;s.material=s.o.material;s.code=s.o.material.version;s.o.layers=unseen}
 for(const group of groups.values())build(group)
 const ground=[]
 floor?.traverse(o=>{
  if(!o.isMesh||!solid(o.material))return
  const g=o.geometry,P=g.attributes.position,n=g.index?.count??P.count,t=[0,1,2].map(()=>new T.Vector3())
  for(let i=0;i<n;i+=3){
   t.forEach((p,j)=>p.fromBufferAttribute(P,g.index?g.index.getX(i+j):i+j).applyMatrix4(o.matrixWorld))
   if(new T.Triangle(...t).getArea()>broad)for(const p of t)ground.push(p.x,p.y,p.z)
  }
 })
 // The blocks across the street hide the hills and most of the city.
 for(const {name,geometry:g,matrixWorld} of outside){
  if(!/facades|tower/.test(name))continue
  const P=g.attributes.position,n=g.index?.count??P.count,t=[0,1,2].map(()=>new T.Vector3()),c=new T.Vector3()
  for(let i=0;i<n;i+=3){
   t.forEach((p,j)=>p.fromBufferAttribute(P,g.index?g.index.getX(i+j):i+j).applyMatrix4(matrixWorld))
   const face=new T.Triangle(...t)
   if(face.getArea()>.008*face.getMidpoint(c).distanceToSquared(middle))for(const p of t)ground.push(p.x,p.y,p.z)
  }
 }
 const walls=()=>view.set([...ground,...Array.from(groups.values()).flatMap(g=>g.faces||[])])
 walls()
 model.add(root);root.updateMatrixWorld(true)
 const beyond=outside.map(mesh=>{
  mesh.geometry.boundingBox||mesh.geometry.computeBoundingBox()
  return {mesh,box:mesh.geometry.boundingBox}
 })
 const pose=new T.Matrix4()
 let last=null
 const sees=({min,max},grow)=>view.sees(min.x,min.y,min.z,max.x,max.y,max.z,grow)
 function look(camera,mirror,open){
  const key=[...camera.matrixWorld.elements,...camera.projectionMatrix.elements,mirror,open,view.faces].join()
  if(key===last)return
  last=key;view.draw(camera,mirror,open)
 }
 // Null shows everything, for the sun's shadow and the contact map.
 function cull(camera,mirror=false,open=false,hurry=false){
  if(camera)look(camera,mirror,open)
  // The floor blurs what it reflects. On the move its mirror keeps walls,
  // lamps, windows and whatever stands close, and lets small things go.
  const brief=camera&&mirror&&hurry,eye=camera?.position
  const far=(b,d)=>brief&&b.distanceToPoint(eye)>d
  for(const o of leaves)o.mesh.visible=!camera||!(!o.matters&&far(o.box,5))&&sees(o.box)
  // Daylight in a one-pixel gap beside a window frame is easy to notice.
  for(const o of beyond)o.mesh.visible=!camera||!(brief&&/hills/.test(o.mesh.name))&&sees(o.box,4)
  for(const crowd of crowds){
   const {parts}=crowd,first=parts[0].o,on=shown(first,model)
   place(crowd)
   const ids=[]
   if(on)for(let i=0;i<first.count;i++)if(!camera||!far(crowd.boxes[i],5)&&sees(crowd.boxes[i]))ids.push(i)
   const pick=ids.join()
   for(const {o,mesh} of parts){
    mesh.visible=!!ids.length&&o.visible
    if(pick===crowd.last)continue
    mesh.count=ids.length
    ids.forEach((i,n)=>{o.getMatrixAt(i,pose);mesh.setMatrixAt(n,pose.premultiply(o.matrixWorld))})
    mesh.instanceMatrix.needsUpdate=true
   }
   crowd.last=pick
  }
 }
 // Branches of the tree with nothing left to draw. Hiding them for the
 // length of a pass saves the renderer a visit to a thousand empty nodes.
 const bare=[]
 function prune(){
  bare.length=0
  const empty=o=>{
   if(o===root||!o.visible)return false
   const own=o.type==='Group'||o.type==='Object3D'||o.isMesh&&o.layers===unseen
   const kids=o.children.map(empty)
   if(own&&kids.every(Boolean))return true
   o.children.forEach((c,i)=>{if(kids[i])bare.push(c)})
   return false
  }
  empty(model)
 }
 const rest=on=>{for(const o of bare)o.visible=!on}
 return {root,leaves,sync,cull,look,sees:view.sees,prune,rest}
}

// Wrap the renderer once, so shadow, mirror and contact passes agree on
// which copy of the room they draw. The hook runs around each outer pass.
export function present(renderer,before,after){
 const render=renderer.render
 renderer.render=function(scene,camera){
  const outer=drawing
  drawing=true
  if(!outer)before(scene,camera)
  try{return render.call(this,scene,camera)}finally{
   drawing=outer
   if(!outer)after(scene,camera)
  }
 }
}
