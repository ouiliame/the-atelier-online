// node play/journal-camera-test.mjs — exercise real lens math, no DOM or GPU.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {places,positionAt} from '../viewer/game/town.js'

const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='three')return {shortCircuit:true,url:new URL('../atelier/viewer/node_modules/three/build/three.module.js',import.meta.url).href}
 return next(id,ctx)
}})
const {socialCamera,journalCamera}=await import('../viewer/game/social-camera.js')
const {Vector3,PerspectiveCamera}=await import('three')
hooks.deregister()

const optics=c=>[c.fov,c.aspect,c.view&&{...c.view},...c.matrixWorld.elements,...c.projectionMatrix.elements]
for(const [w,h] of [[320,568],[390,844],[1440,900],[844,390],[920,768]]){
 const portrait=w<h,axis=portrait?.5:.61
 const camera=new PerspectiveCamera(56,w/h,.035,15500)
 const live=socialCamera(camera),journal=journalCamera(camera)
 live.resize(w,h,true)
 const p={id:'test',slot:0,place:'salon'},a=positionAt(p,0)
 const g={p,heading:a.yaw,pose:a.pose,root:{position:new Vector3(a.x,0,a.z),rotation:{y:a.yaw}}}
 const project=(x,y,z)=>{
  const v=new Vector3(x,y,z).project(camera)
  return [(1+v.x)/2,(1-v.y)/2]
 }
 for(const eyes of [false,true]){
  const compose=()=>live.compose('salon',[g],g,0,1/60,true,null,eyes)
  compose()
  const before=optics(camera),pose=camera.matrixWorld.clone(),stage={place:'salon',focus:'theatre',portrait}
  let hit
  journal.frame({...stage,projection:rect=>{hit=rect}},[g],w,h)
  const [left,top,width,height]=['left','top','width','height'].map(k=>parseFloat(hit[k])/100)
  const [x,y]=project(33.432,2.302,-3.15)
  assert(Math.abs(x-axis)<.001&&Math.abs(y-.38)<.001)
  const us=[],vs=[]
  for(const dz of [-1.632,1.632])for(const dy of [-.918,.918]){
   const [u,v]=project(33.432,2.302+dy,-3.15+dz)
   us.push(u);vs.push(v)
   assert(u>(portrait?.02:.27)&&u<.98&&v>.12&&v<.7,'Stage under HUD at '+w+' × '+h)
  }
  // The oblique shot is a trapezoid. Its four outer bounds, rather
  // than every corner, should line up with the rectangular tap target.
  for(const delta of [Math.min(...us)-left,Math.max(...us)-left-width,Math.min(...vs)-top,Math.max(...vs)-top-height]){
   assert(Math.abs(delta)<.001,'Projected screen and tap bounds differ')
  }
  const locked=optics(camera)
  journal.frame({...stage,mount:'stand'},[],w,h)
  assert.deepEqual(optics(camera),locked)
  for(const {id:place} of places){
   journal.frame({place,portrait},[],w,h)
   assert(camera.matrixWorld.elements.every(Number.isFinite))
  }
  journal.frame({place:'salon',focus:'people',subject:p.id,portrait},[g],w,h)
  // The frozen room is keyed on world pose and FOV, excluding view offset.
  assert(!camera.matrixWorld.equals(pose))
  const [u,v]=project(a.x,1.23,a.z)
  assert(Math.abs(u-axis)<.05&&v>.12&&v<.7,'Subject under HUD')
  journal.restore()
  assert.deepEqual(optics(camera),before)
  compose()
  assert.deepEqual(optics(camera),before)
 }
}
console.log('Journal camera framing, stable mount changes, eye and follow restoration passed.')
