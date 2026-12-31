import {conference} from './floor.js'
import {rollerShades} from './shades.js'
import {lamplight,exhibits} from './placed.js'
import {propModels} from './prop-models.js'
import {sharedEvents} from './events.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {loadRoom,refineRoom} from '../../atelier/viewer/web-loader.js'
import {fixtures} from '../../atelier/viewer/fixtures.js'
import {drapery} from '../../atelier/viewer/drapery.js'
import {skies,solarSettings,defaultDate,presetTime} from '../../atelier/viewer/solar.js'
import {conditions} from '../../atelier/viewer/weather.js'
import {transom} from '../../atelier/viewer/mission.js'
import {projection} from '../../atelier/viewer/projection.js'
import {life} from '../../atelier/viewer/life.js'
import {botany} from '../../atelier/viewer/botany.js'
import {decor} from '../../atelier/viewer/decor.js'
import {finishes} from '../../atelier/viewer/finishes.js'
import {spatial} from '../../atelier/viewer/spatial.js'
import {rooms} from '../../atelier/viewer/rooms.js'
import {contactMap} from '../../atelier/viewer/contact.js'
import {daylight} from '../../atelier/viewer/daylight.js'
import {atmosphere} from '../../atelier/viewer/atmosphere.js'
import {printJobs} from './prints.js'
import {avatar} from './avatar.js'
import {chairModels} from './chair-models.js'
import {quality} from './quality.js'
import {blocks,carve,present} from './batches.js'

const coarse=matchMedia('(pointer:coarse)').matches
export const sound=spatial()

// The base tour keeps the conference door shut. Open just the first oak
// leaf and its hardware in the shared partition mesh, then tuck the four
// rolling chairs by the same offset used to clear the aisles in floor.js.
// This runs once before static shadows, geometry batching and light baking.
function openConference(model){
 const {door,table,tuck}=conference
 const walls=model.children.find(o=>/^07/.test(o.name))
 if(!walls)return
 const chairs=walls.getObjectByName('Brick conference room')
 function translate(o,delta){
  const p=o.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const d=delta(p.getX(i),p.getY(i),p.getZ(i))
   if(d){p.setX(i,p.getX(i)+d.x);p.setZ(i,p.getZ(i)+d.z)}
  }
  p.needsUpdate=true
  o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere()
 }
 const slide={x:door.dx,z:door.dz}
 walls.traverse(o=>{
  if(o.isMesh&&['oak','chrome','steel'].includes(o.material.name))
   translate(o,(x,y,z)=>Math.abs(x-door.x)<door.width/2+.003&&Math.abs(z-door.z)<.105&&y<2.265?slide:null)
 })
 const near={x:0,z:-tuck},far={x:0,z:tuck}
 chairs?.traverse(o=>{
  if(!o.isMesh||!o.material.vertexColors)return
  translate(o,(x,y,z)=>{
   if(Math.abs(Math.abs(x-table.x)-.596)>.4||Math.abs(z-table.z)<.41)return
   return z>table.z?near:far
  })
 })
}

export async function openRoom(canvas,progress){
 const payload=loadRoom(progress)
 const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false})
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,1,.035,15500)
 camera.rotation.order='YXZ'
 scene.background=new T.Color(0xe3e1db)
 const pm=new T.PMREMGenerator(renderer),env=new RoomEnvironment()
 scene.environment=pm.fromScene(env,.045).texture;env.dispose();pm.dispose()
 const {asset}=await payload
 const light=daylight({scene,renderer,coarse})
 const lamps=lamplight(light)
 const post=(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'))?atmosphere(renderer,camera,light,coarse):null
 const gltf=await new GLTFLoader().parseAsync(asset,'')
 const model=gltf.scene
 scene.add(model);model.updateMatrixWorld(true)
 botany(model);decor(model);rooms(model);projection(model);transom(model);fixtures(model)
 openConference(model)
 const blinds=rollerShades(model)
 const water=drapery(model)
 model.children.find(o=>/^06/.test(o.name))?.add(sound.root)
 model.updateMatrixWorld(true)
 const materials=new Set(),prepared=new WeakSet(),layers=[]
 const prep=group=>group.traverse(o=>{
  if(!o.isMesh)return
  o.receiveShadow=true;o.castShadow=false
  for(const m of [o.material].flat())if(!prepared.has(m)){
   prepared.add(m);light.prepare(m)
  }
 })
 // Split the movable seats before life() records the party layout and
 // before material batching. Both need the remaining, fixed furniture.
 const chairLayer={visible:true}
 const chairs=chairModels(model,()=>{
  chairLayer.visible=!chairLayer.visible
  renderer.shadowMap.needsUpdate=true
  revision++
 })
 const pieces=propModels(model)
 const cast=life(model,prep)
 for(const group of cast.groups){prep(group);scene.add(group)}
 cast.active({},true)
 const tree=model.children.length===1&&!/^\d\d/.test(model.children[0].name)?model.children[0]:model
 tree.children.slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(obj=>{
  layers.push({obj})
  obj.traverse(o=>{
   if(!o.isMesh)return
   const list=[o.material].flat()
   o.receiveShadow=true;o.castShadow=!list.some(m=>m.transparent||/glass|frost|bulb|light/.test(m.name))
   for(const m of list){
    if(materials.has(m))continue
    materials.add(m);finishes(m,renderer);light.prepare(m)
    if(m.transparent){m.depthWrite=false;m.side=T.DoubleSide}
    if(m.map)m.map.anisotropy=Math.max(m.map.anisotropy,Math.min(4,renderer.capabilities.getMaxAnisotropy()))
   }
  })
 })
 water.attach(scene)
 const guests=new T.Group()
 scene.add(guests)
 guests.add(chairs.ghost)
 const dummy=new T.Group();dummy.visible=false
 // City pieces are only ever seen through a window, and the hills arrive as
 // one 12 km mesh. Cut that up so a wall can hide it.
 // The survey groups buildings by bearing, so each wedge spans near and far.
 const beyond=[],hills=[],facades=[]
 light.sky.traverse(o=>{if(o.isMesh&&o!==light.sky)(o.name==='San Francisco hills'?hills:/facades/.test(o.name)?facades:beyond).push(o)})
 const outside=[...beyond,...carve(hills,2600),...carve(facades,4000)]
 const solid=blocks(model,renderer,{floor:tree.children.find(o=>/^01/.test(o.name)),outside})
 const ground=contactMap(renderer,model,[...layers,{obj:chairLayer}],{root:dummy},materials,coarse)
 let revision=0,settings,weather='',refined=false
 let party=false
 // Keep the game presets and the recorded visit independent of the live
 // floor. Only a changed minute, air mass or circuit invalidates its bake.
 const fixturesOn=new Map()
 for(const m of materials)if(m.isMeshStandardMaterial&&/^(bulb|light)$|shade/.test(m.name))fixturesOn.set(m,m.emissiveIntensity)
 function sky(key,open=false,studio=null){
  const exposure=studio?[key,studio.date,studio.minute,studio.air,studio.off].join('/'):key
  if(weather===exposure&&open===party)return
  if(party!==open){
   party=open
   cast.active({party},true)
   cast.day.visible=true
   cast.machine.activate(true)
  }
  weather=exposure
  const id=key==='rain'?'dusk':key
  const air=conditions[studio?.air||key]
  settings=solarSettings({...skies[id],rain:0,...air,minute:studio?.minute??presetTime(id,defaultDate),date:studio?.date||defaultDate,party,counter:0})
  light.set(settings,false)
  // The bulbs and the pools of light they cast are separate. Switch both
  // while preserving the sky, projector, monitors and individual moon lamps.
  light.u.lamps.value=studio?.off?0:1
  for(const [m,gain] of fixturesOn)m.emissiveIntensity=studio?.off?0:gain
  revision++
 }
 sky('amber')
 const actors={model,groups:[...cast.groups,water.group,guests],duel:dummy,residents:cast.residents}
 function make(style){
  const actor=avatar(style)
  prep(actor.root);guests.add(actor.root);actors.residents.push(actor.root)
  const dispose=actor.dispose
  actor.dispose=()=>{
   const i=actors.residents.indexOf(actor.root)
   if(i>=0)actors.residents.splice(i,1)
   dispose()
  }
  return actor
 }
 // The plate and its mirror cull the room; the live pass culls the cast.
 // A settled plate is kept and studied, so it draws everything in frame. The
 // shortcut behind walls, good to a few pixels, is for a moving camera.
 let studied=true
 const show=(lens,mirror)=>{solid.cull(lens,mirror,studied);annex?.cull(lens,mirror)}
 const away=[],machinery=[],ball=new T.Sphere()
 for(const group of cast.groups)group.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||!o.frustumCulled||o.geometry.attributes.position.usage===T.DynamicDrawUsage)return
  o.geometry.boundingSphere||o.geometry.computeBoundingSphere()
  machinery.push(o)
 })
 // The room's own transforms change with its revision. Refreshing 1,400 of
 // them on every pass of a walk is wasted; catch any stragglers in passing.
 let known=-1,stale=0
 const settle=model.updateMatrixWorld
 model.updateMatrixWorld=function(force){if(force)settle.call(this,force)}
 // Things made by residents are few triangles in many small parts. Gather all
 // of them into two or three draws, once per change rather than per frame.
 const workshop=new T.Group(),made=new Map()
 workshop.name='Made here';model.add(workshop)
 let annex=null,remade=false
 // Meshes in room metres, or null to take a piece away. To move one, change
 // its transform and pass it again. Several calls before a frame cost one.
 function craft(id,object){
  if(made.has(id))made.get(id).removeFromParent()
  made.delete(id)
  if(object){
   prep(object)
   object.traverse(o=>{if(o.isMesh)o.castShadow=![o.material].flat().some(m=>m.transparent)})
   made.set(id,object);workshop.add(object)
  }
  remade=true;revision++
 }
 function refresh(){
  if(remade){
   remade=false
   const old=annex
   old?.dispose()
   settle.call(model)
   annex=made.size?blocks(workshop,renderer,{view:solid.view}):null
   renderer.shadowMap.needsUpdate=true
  }
  if(known===revision&&++stale<20)return
  known=revision;stale=0
  settle.call(model);solid.sync();annex?.sync();show(null);solid.prune()
 }
 present(renderer,(world,lens)=>{
  if(world!==scene)return
  if(model.visible){show(renderer.shadowMap.needsUpdate?null:lens,lens!==camera);solid.rest(true)}
  else if(lens===camera){
   solid.look(camera,false,false)
   for(const o of actors.residents){
    if(!o.visible||!o.parent?.visible)continue
    const {x,y,z}=o.position
    if(o.parent===guests&&!solid.sees(x-1,y-.3,z-1,x+1,y+2.4,z+1)){o.visible=false;away.push(o)}
   }
   for(const o of machinery){
    if(!o.visible)continue
    const {center:c,radius:r}=ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)
    if(!solid.sees(c.x-r,c.y-r,c.z-r,c.x+r,c.y+r,c.z+r)){o.visible=false;away.push(o)}
   }
  }
 },world=>{
  if(world!==scene)return
  for(const o of away.splice(0))o.visible=true
  if(model.visible)solid.rest(false)
 })
 function resize(){
  const w=canvas.clientWidth||1,h=canvas.clientHeight||1
  renderer.setPixelRatio(Math.min(2,Math.max(1,devicePixelRatio),Math.sqrt((coarse?1510000:3290000)/(w*h))))
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();revision++
 }
 window.addEventListener('resize',resize);resize()
 const collection=exhibits(model,prep,lamps,()=>revision++)
 let sparring=false,afterHours=false,quiet=false
 const residents=cast.residents.slice()
 function arenaView(on){
  if(afterHours===on)return
  afterHours=on
  if(on)for(const o of residents)o.visible=false
  sky(on?'sunset':'amber')
  revision++
 }
 const print=cast.machine.unit&&printJobs(cast.machine.unit,prep)
 // Only ever give pixels up, and win them back. The two finer levels are
 // there for fast computers once they have been tried on real ones.
 const tempo=quality(renderer.getContext(),{ceiling:3}),stance=new T.Matrix4()
 let gliding=false
 function draw(seconds,moving,dueling,printed,world,blend=1){
  if(dueling!==sparring){sparring=dueling;light.stage(sparring);revision++}
  camera.updateMatrixWorld();water.update(seconds,camera);if(!afterHours)cast.pose(seconds,camera)
  collection(world?.placed,camera)
  print?.(seconds,printed,world,camera)
  const shading=blinds(world?.shades,seconds)
  if(pieces.sync(world?.props,seconds)||shading){renderer.shadowMap.needsUpdate=true;revision++}
  refresh()
  ground.update(true)
  sound.update(camera,{id:'Studio',party},!quiet,true,seconds)
  if(post){
   // A cinematic drift moves the lens a little on every frame. A cut moves
   // it once, and should land on a complete plate.
   const moved=!stance.equals(camera.matrixWorld),drifting=moved&&gliding&&!moving
   gliding=moved;stance.copy(camera.matrixWorld)
   studied=!moving&&!drifting
   post.economy(moving);post.pace(tempo.share,drifting);post.detail(false)
   actors.token=revision+','+camera.matrixWorld.elements.join(',')+','+camera.fov
   post.frame(scene,settings,moving,seconds,actors);post.show(blend,seconds)
   if(moving||drifting)tempo.sample()
  }else renderer.render(scene,camera)
  if(!refined){refined=true;refineRoom(model,scene,materials,renderer,()=>revision++)}
 }
 // Link every shader while the loading screen is up. Left to the first cut
 // that shows a new surface, each one stops the picture for a few frames.
 const understudy=avatar(0),linear=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
 prep(understudy.root);guests.add(understudy.root)
 if(post)renderer.setRenderTarget(linear)
 try{await Promise.race([renderer.compileAsync(scene,camera),new Promise(r=>setTimeout(r,6000))])}catch{}
 renderer.setRenderTarget(null)
 understudy.root.removeFromParent();linear.dispose()
 return {craft,hold:post?.hold,hush(on){quiet=on;sound.update(camera,{id:'Studio',party},!quiet,true,performance.now()/1000)},make,scene,model,guests,camera,draw,sky,chairs,renderer,arenaView,pickPlant:pieces.pickPlant,...sharedEvents(model,sound,()=>revision++)}
}
