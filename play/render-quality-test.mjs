// The moving picture's two judgements, away from a GPU: what a wall hides,
// and when a device has earned more or fewer pixels.
import assert from 'node:assert/strict'
import {quality,levels} from '../viewer/game/quality.js'
import {graphicsProfiles,normalizeGraphics,graphicsQuality} from '../viewer/game/graphics-quality.js'
import {occluder} from '../viewer/game/occlusion.js'
import * as T from '../atelier/viewer/node_modules/three/build/three.module.js'

{
 assert.deepEqual(graphicsProfiles,['auto','performance','high','ultra'])
 for(const stale of [null,42,undefined,'constructor','cinema',{}])assert.equal(normalizeGraphics(stale),'auto')
 const profiles=['performance','auto','high','ultra']
 for(const [w,h,dpr,phone] of [[1440,900,2,false],[1920,1080,1,false],[390,844,3,true],[844,390,3,true]]){
  const preset=id=>graphicsQuality(id,w,h,dpr,phone,8192)
  const {ratio,ceiling}=preset('auto')
  assert.equal(ratio,Math.min(dpr,2,Math.sqrt((phone?1450000:2540000)/(w*h))),'Auto preserves the original pixel budget')
  assert.equal(ceiling,3)
  let last=0
  for(const id of profiles){
   const p=preset(id)
   assert.ok(p.ratio>last,id+' sharpens common displays')
   last=p.ratio
   assert.equal(p.detail,id==='ultra')
   const adaptive=quality(null,{ceiling:p.ceiling})
   assert.ok(adaptive.level<=p.ceiling,'respect '+id+' on frame one')
   // Keep moving past the nine-second cooldown between increases.
   for(let t=0;t<800;t++)adaptive.note(5,16,t*16)
   assert.equal(adaptive.level,p.ceiling,'fast GPUs can reach '+id)
   for(let t=800;t<900;t++)adaptive.note(90,90,t*90)
   assert.ok(adaptive.level<p.ceiling,'even '+id+' backs off on a slow GPU')
  }
 }
 assert.equal(graphicsQuality('ultra',1440,900,2,false,8192).ratio,2,'full 2x on a Retina laptop')
 for(const id of profiles){
  const max=graphicsQuality(id,7680,100,2,false,4096)
  assert.ok(max.ratio*7680<=4096,'ultrawide stays within the GPU side limit')
  const {ratio}=graphicsQuality(id,1024,1366,3,true,8192)
  assert.ok(Math.floor(1024*ratio)*Math.floor(1366*ratio)<=2600000,'tablet holds to a mobile budget')
 }
}

{
 // Replay a device: GPU cost follows pixels. Count changes of level.
 const run=(base,seconds,extra=()=>0,ceiling=5)=>{
  const q=quality(null,{ceiling}),seen=[]
  for(let t=0,last=-1;t<seconds*1000;t+=33){
   const cost=base*(.35+.65*q.share)+extra(t)
   q.note(cost,Math.max(33,cost),t+10000)
   if(q.level!==last)seen.push(last=q.level)
  }
  return {q,seen}
 }
 const quick=run(5,60)
 assert.equal(quick.q.level,levels.length-1,'a fast computer climbs to the best picture')
 assert.equal(run(5,60,undefined,3).q.level,3,'a phone never passes its ceiling')
 const slow=run(80,20)
 assert.ok(slow.q.level<=1,'a slow phone gives up pixels')
 assert.ok(slow.seen.every((v,i,a)=>!i||v<a[i-1]),'and does so in one direction')
 // On the edge between two levels, every failed climb waits longer.
 const edge=run(12.2,600,t=>t%9000>8000?28:0)
 assert.ok(edge.seen.length<12,'an uneven device settles: '+edge.seen)
 const blip=run(9,30,t=>t>9000&&t<9200?90:0,3)
 assert.deepEqual(blip.seen,[3],'one stutter changes nothing')
}
{
 const camera=new T.PerspectiveCamera(56,1.6,.035,15000)
 const aim=(x,y,z,u,v,w)=>{camera.position.set(x,y,z);camera.lookAt(u,v,w);camera.updateMatrixWorld()}
 const view=occluder()
 // A wall 4 m wide and 3 m high at z=-5, with a doorway-sized gap beside it.
 view.set([-2,0,-5,2,0,-5,2,3,-5, -2,0,-5,2,3,-5,-2,3,-5, 3,0,-5,9,0,-5,9,3,-5, 3,0,-5,9,3,-5,3,3,-5])
 const cube=(x,y,z,r=.2)=>view.sees(x-r,y-r,z-r,x+r,y+r,z+r)
 aim(0,1.6,0,0,1.6,-5);view.draw(camera)
 assert.equal(cube(0,1.5,-7),false,'behind the wall')
 assert.equal(cube(0,1.5,-3),true,'in front of it')
 assert.equal(cube(0,1.5,-5),true,'hanging on it')
 assert.equal(cube(3.6,1.5,-7),true,'through the gap')
 assert.equal(cube(2.75,1.5,-7),true,'showing at its edge')
 assert.equal(cube(0,1.5,4),false,'behind the camera')
 assert.equal(cube(0,1.6,0),true,'around the camera')
 assert.equal(view.sees(-30,-1,-40,30,20,-30),true,'taller than the wall')
 // Compare with exact rays over many boxes: nothing visible may be dropped.
 const ray=new T.Raycaster(),wall=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-2,0,-5,2,0,-5,2,3,-5,-2,0,-5,2,3,-5,-2,3,-5,3,0,-5,9,0,-5,9,3,-5,3,0,-5,9,3,-5,3,3,-5],3)),new T.MeshBasicMaterial({side:T.DoubleSide}))
 let seed=5,hidden=0
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<3000;i++){
  aim(rnd()*6-3,.4+rnd()*2.4,-rnd()*4,rnd()*8-4,rnd()*3,-9);view.draw(camera)
  const c=new T.Vector3(rnd()*14-5,rnd()*3,-5.6-rnd()*8),r=.05+rnd()*.5
  if(cube(c.x,c.y,c.z,r)){continue}
  hidden++
  for(let j=0;j<12;j++){
   const p=new T.Vector3(c.x+(rnd()*2-1)*r,c.y+(rnd()*2-1)*r,c.z+(rnd()*2-1)*r),q=p.clone().project(camera)
   if(Math.abs(q.x)>1||Math.abs(q.y)>1||q.z>1)continue
   const d=p.clone().sub(camera.position);ray.set(camera.position,d.clone().normalize());ray.far=d.length()
   assert.ok(ray.intersectObject(wall).length,'a hidden box has no clear line to the camera')
  }
 }
 assert.ok(hidden>300)
}
console.log('render quality ok')
