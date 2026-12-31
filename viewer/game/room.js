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
import {dressing} from './dressing.js'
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

function batch(layer){
 const byKey=new Map()
 layer.traverseVisible(o=>{
  if(!o.isMesh||o.userData.rigidProp||o.isInstancedMesh||o.isSkinnedMesh||o.children.length||o.morphTargetInfluences||Array.isArray(o.material)||o.material.transparent||o.matrixWorld.determinant()<=0)return
  const key=o.geometry.id+'|'+o.material.id
  if(!byKey.has(key))byKey.set(key,[])
  byKey.get(key).push(o)
 })
 const local=layer.matrixWorld.clone().invert()
 for(const parts of byKey.values()){
  if(parts.length<4)continue
  const first=parts[0],mesh=new T.InstancedMesh(first.geometry,first.material,parts.length)
  mesh.name=first.name
  parts.forEach((o,i)=>{mesh.setMatrixAt(i,new T.Matrix4().multiplyMatrices(local,o.matrixWorld));o.removeFromParent()})
  layer.add(mesh)
 }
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
 dressing(model)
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
  if(!/^(02|03)/.test(obj.name))batch(obj)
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
 function draw(seconds,moving,dueling,printed,world,blend=1){
  if(dueling!==sparring){sparring=dueling;light.stage(sparring);revision++}
  camera.updateMatrixWorld();water.update(seconds,camera);if(!afterHours)cast.pose(seconds,camera)
  collection(world?.placed,camera,world?.bulbs)
  print?.(seconds,printed,world,camera)
  const shading=blinds(world?.shades,seconds)
  if(pieces.sync(world?.props,seconds)||shading){renderer.shadowMap.needsUpdate=true;revision++}
  ground.update(true)
  sound.update(camera,{id:'Studio',party},!quiet,true,seconds)
  if(post){
   post.economy(moving);post.detail(false)
   actors.token=revision+','+camera.matrixWorld.elements.join(',')+','+camera.fov
   post.frame(scene,settings,moving,seconds,actors);post.show(blend,seconds)
  }else renderer.render(scene,camera)
  if(!refined){refined=true;refineRoom(model,scene,materials,()=>revision++)}
 }
 return {prep,touch(){renderer.shadowMap.needsUpdate=true;revision++},hold:post?.hold,hush(on){quiet=on;sound.update(camera,{id:'Studio',party},!quiet,true,performance.now()/1000)},make,scene,model,guests,camera,draw,sky,chairs,renderer,arenaView,pickPlant:pieces.pickPlant,...sharedEvents(model,sound,()=>revision++)}
}
