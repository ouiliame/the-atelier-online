// Pull the original chair triangles out of shared GLB material batches once.
// Both desk types use the same swivel, including its chrome spring, castors,
// armrest pads and fabric UVs. The ten resident seats stay in the same
// instance buffer with no selectable seat number.
import * as T from 'three'
import {desks} from '../../atelier/viewer/desks.js'
import {applyChairs,chairHomes,chairIndices} from './chairs.js'
import {seats,floorRevision} from './floor.js'

const deskMaterials=new Set(['black','caster tread','chrome','mesh','polyamide','rubber','seat twill','steel'])
const diningMaterials=new Set(['black','brass','rose'])
const poseMatrix=({x,z,yaw},m=new T.Matrix4())=>m.makeRotationY(yaw).setPosition(x,0,z)

function subset(g,triangles){
 if(!triangles.length)return null
 const ids=new Map(),indices=[]
 for(const i of triangles){
  if(!ids.has(i))ids.set(i,ids.size)
  indices.push(ids.get(i))
 }
 const part=new T.BufferGeometry()
 for(const [name,a] of Object.entries(g.attributes)){
  const b=new T.Float32BufferAttribute(new Float32Array(ids.size*a.itemSize),a.itemSize)
  for(const [i,j] of ids)for(let k=0;k<a.itemSize;k++)b.setComponent(j,k,a.getComponent(i,k))
  part.setAttribute(name,b)
 }
 part.setIndex(indices)
 return part
}

// Build in table coordinates. Require the three vertices to agree, so a
// long apron, power cable or tabletop can never become part of the chair.
function partition(part,centers,dining,solo,needSample){
 const g=part.geometry,p=g.attributes.position,m=part.material.name
 const mask=new Int8Array(p.count).fill(-1),v=new T.Vector3()
 const edge=solo?.42:.79,low=m==='rubber'?.664:.651
 const bound=dining?.354**2:.43**2
 for(let i=0;i<p.count;i++){
  if(dining?p.getY(i)>.85:p.getY(i)>=low&&Math.abs(p.getZ(i))<=edge)continue
  v.fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld)
  for(let j=0;j<centers.length;j++){
   const c=centers[j]
   if((c.x-v.x)**2+(c.z-v.z)**2<bound){mask[i]=j;break}
  }
 }
 const fixed=[],chair=[]
 for(let j=0;j<g.index.count;j+=3){
  const a=g.index.getX(j),b=g.index.getX(j+1),c=g.index.getX(j+2)
  if(mask[a]<0||mask[b]!==mask[a]||mask[c]!==mask[a])fixed.push(a,b,c)
  else if(needSample&&mask[a]===0)chair.push(a,b,c)
 }
 if(fixed.length===g.index.count)return {fixed:g}
 const sample=subset(g,chair)
 if(sample)sample.applyMatrix4(poseMatrix(centers[0]).invert().multiply(part.matrixWorld))
 return {fixed:subset(g,fixed),sample}
}

export function chairModels(model,changed){
 // desks() caches chrome spring positions for the resident actors. Read them
 // before removing the shared source triangles, even on six-seat re-exports.
 const tables=desks(model)
 model.updateMatrixWorld(true)
 const office=model.children.find(o=>o.name.startsWith('08'))
 const salon=model.children.find(o=>o.name.startsWith('10'))
 const list=label=>chairIndices.filter(i=>seats[i].label===label)
 const deskIds=[...list('Studio desk'),...list('Writing desk')]
 const solo=list('Writing desk').map(i=>chairHomes[i])
 const diningIds=list('Dining chair')
 const occupied=[],swivel=new Map(),rose=new Map(),cache=new Map()
 function take(parent,centers,dining=false,solo=false){
  if(!centers?.length)return
  const allowed=dining?diningMaterials:deskMaterials
  const template=dining?rose:swivel
  for(const part of parent.children.slice()){
   if(!part.isMesh||!part.geometry.index||part.material.vertexColors||!allowed.has(part.material.name))continue
   const key=part.material.name
   let cut=cache.get(part.geometry)
   if(!cut){
    cut=partition(part,centers,dining,solo,!template.has(key))
    cache.set(part.geometry,cut)
    if(cut.sample)template.set(key,{geometry:cut.sample,material:part.material})
   }
   if(cut.fixed)part.geometry=cut.fixed
   else part.removeFromParent()
  }
 }
 for(const table of office?.children||[]){
  const id=table.name.match(/^Bench[_ ](\d+)$/)
  if(id){
   const pivots=tables.get(Number(id[1]))
   if(!pivots)continue
   for(const c of pivots){
    if(!deskIds.some(i=>Math.hypot(chairHomes[i].x-c.x,chairHomes[i].z-c.z)<.015))occupied.push(c)
   }
   // Earlier four-chair exports have already been separated by desks().
   const detached=table.children.filter(o=>/^Swivel[_ ]0/.test(o.name))
   if(detached.length){
    for(const o of detached[0].children)if(o.isMesh&&!swivel.has(o.material.name)){
     const local=poseMatrix(pivots[0]).invert().multiply(o.matrixWorld)
     swivel.set(o.material.name,{geometry:o.geometry.clone().applyMatrix4(local),material:o.material})
    }
    table.remove(...detached)
   }else take(table,pivots)
  }else if(/^Solo[_ ]bench/.test(table.name)){
   const x=new T.Vector3().setFromMatrixPosition(table.matrixWorld).x
   take(table,solo.filter(c=>Math.abs(c.x-x)<1),false,true)
  }
 }
 const hall=salon?.children.find(o=>o.name==='Salon')
 if(hall)take(hall,diningIds.map(i=>chairHomes[i]),true)

 const ghost=new T.Group(),fade=new T.MeshBasicMaterial({
  color:0x69f5c0,transparent:true,opacity:.47,depthWrite:false,side:T.DoubleSide,toneMapped:false
 })
 ghost.name='Chair placement';ghost.visible=false
 const sets=[],meshes=[],slots=new Map()
 function instances(layer,parts,ids,fixed=[]){
  if(!layer||!parts.size)return
  const inverse=layer.matrixWorld.clone().invert(),pose=new T.Matrix4()
  const positions=[...ids.map(i=>seats[i]),...fixed]
  const preview=new T.Group()
  ghost.add(preview)
  const objects=[]
  for(const [name,{geometry,material}] of parts){
   const o=new T.InstancedMesh(geometry,material,positions.length)
   o.name='Chair · '+name
   o.userData.chairIndices=ids
   o.instanceMatrix.setUsage(T.DynamicDrawUsage)
   layer.add(o);objects.push(o);meshes.push(o)
   preview.add(new T.Mesh(geometry,fade))
  }
  for(const i of ids)slots.set(i,preview)
  sets.push(()=>{
   for(let j=0;j<positions.length;j++){
    poseMatrix(positions[j],pose).premultiply(inverse)
    for(const o of objects)o.setMatrixAt(j,pose)
   }
   for(const o of objects){
    o.instanceMatrix.needsUpdate=true
    o.boundingBox=null
    o.computeBoundingSphere()
   }
  })
 }
 instances(office,swivel,deskIds,occupied)
 instances(salon,rose,diningIds)
 let version=floorRevision
 for(const update of sets)update()
 const sync=state=>{
  applyChairs(state)
  if(version===floorRevision)return false
  version=floorRevision
  for(const update of sets)update()
  changed?.()
  return true
 }
 function pick(raycaster){
  const first=raycaster.intersectObjects(meshes,false)[0]
  if(!first)return null
  const index=first.object.userData.chairIndices[first.instanceId]
  if(index===undefined)return null
  return {index,distance:first.distance,point:first.point}
 }
 function preview(index,pose,valid=true){
  const selected=slots.get(index)
  ghost.visible=!!(selected&&pose)
  if(!ghost.visible)return
  ghost.position.set(pose.x,.006,pose.z)
  ghost.rotation.y=pose.yaw
  for(const group of ghost.children)group.visible=group===selected
  fade.color.set(valid?0x62ebbd:0xff5546)
 }
 return {sync,pick,preview,ghost,meshes}
}
