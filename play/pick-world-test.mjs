// node play/pick-world-test.mjs — project real anchors without a browser or GPU.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {starters} from './starters.js'
import {readSpec} from './objects.js'
import {byPlace,positionAt} from '../viewer/game/town.js'
import {seats} from '../viewer/game/floor.js'
import {changeProp,furnishings} from '../viewer/game/furnishings.js'
import {seatPlace,seatTarget} from '../viewer/game/seating.js'
import {hints} from './lived-world.js'

const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='three')return next(new URL('../atelier/viewer/node_modules/three/build/three.module.js',import.meta.url).href,ctx)
 if(id.startsWith('three/addons/'))return next(new URL('../atelier/viewer/node_modules/three/examples/jsm/'+id.slice(13),import.meta.url).href,ctx)
 return next(id,ctx)
}})
const T=await import('three')
const {socialCamera}=await import('../viewer/game/social-camera.js')
const {visitorGhost}=await import('../viewer/game/visitor-ghost.js')
const {pickWorld}=await import('../viewer/game/pick-world.js')
const {anchors,craftedStage}=await import('../viewer/game/crafted.js')
hooks.deregister()
const rect={left:57,top:38,width:900,height:600}
const camera=new T.PerspectiveCamera(60,rect.width/rect.height,.035,100)
const lens=socialCamera(camera,true)
lens.resize(rect.width,rect.height)
camera.setViewOffset(900,600,105,-22,900,600)
const model=new T.Group(),guests=new T.Group(),craft=craftedStage({model,guests})
const members=new Map(),state={canvas:{getBoundingClientRect:()=>rect},camera,visible:lens.visible,members,
 self:'me',standing:[],carried:[],made:model.children[0]}
function aim(origin,point){
 const follow={root:{position:new T.Vector3(origin[0],origin[1]-1.55,origin[2])},heading:0,p:{id:'me',human:true}}
 lens.compose('entry',[],follow,1,.016,true,null,true,true)
 camera.position.set(...origin);camera.lookAt(...point);camera.updateMatrixWorld()
}
function hit(...xyz){
 const p=new T.Vector3(...xyz).project(camera)
 return pickWorld(state,rect.left+rect.width*(p.x+1)/2,rect.top+rect.height*(1-p.y)/2)
}
for(const [place,station,origin,point] of [
 ['music','piano',[13,1.6,-5.1],[13.65,.79,-3.66]],
 ['kitchen','coffee',[22,1.6,-11.95],[22,1.2,-13.27]],
 ['kitchen','snacks',[25,1.6,-12.1],[25.86,1.08,-13.37]],
 ['kitchen','sink',[24.1,1.6,-12],[23.96,.96,-13.31]],
 ['tea','teapot',[45.3,1.6,-15.1],[45.9,.39,-17.6]],
 ['tea','cushion',[45.4,1.4,-15.1],[46.35,.14,-16.346]],
 ['art','canvas',[9.74,1.6,-5.7],[8.88,1.42,-4.37]],
 ['salon','projector',[30,1.5,-3.1],[33.4,2.29,-3.11]],
 ['conference','agenda',[2.3,1.6,-2.6],[2.31,1.926,-.104]],
 ['press','board',[18.2,1.6,-17],[18.28,1.2,-18.916]],
 ['press','printer',[19,1.6,-16.1],[21.06,1.33,-16.56]],
 ['table','book',[22,1.6,-2.6],[23.26,.778,-2.65]],
 ['studio','desk',[15,1.63,-8],[15,.751,-10.24]],
 ['studio','desk',[16,1.6,-8],[16.254,1.09,-9.888]],
 ['kitchen','snacks',[25.45,1.55,-10.9],[26.21,1.4,-10.53]]
]){
 aim(origin,point)
 const picked=hit(...point)
 assert.equal(picked?.place,place,place+' '+station)
 assert.equal(picked?.station,station,place+' '+station)
 if(station==='cushion')assert.equal(picked.seat,undefined)
 assert(hints(byPlace.get(place)).some(a=>a.object===station))
}
// Pick the carafe, rather than the broad coffee station behind it.
aim([22.43,1.5,-12],[22.428,1.12,-13.271])
assert.deepEqual(hit(22.428,1.12,-13.271),{place:'kitchen',prop:'urn0',station:'coffee'})
// A prop moved by someone else must no longer respond at its old location.
state.propsState={}
const mug=furnishings.get('mug0')
assert(changeProp(state.propsState,mug,{prop:mug.id,op:'move',rev:0}).ok)
const moved=state.propsState[mug.id]
aim([moved.x,1.8,moved.z-.5],[moved.x,moved.y,moved.z])
assert.deepEqual(hit(moved.x,moved.y,moved.z),{place:'kitchen',prop:mug.id,station:'coffee'})
aim([26.27,1.65,-13.39],[mug.x,mug.y,mug.z])
assert.notEqual(hit(mug.x,mug.y,mug.z)?.prop,mug.id)
state.propsState={}

// Every accessible chair matches its protocol id, including id "0" and
// neighbouring counter stools. Tea armchairs still invite meditation.
let chairs=0
for(const [index,s] of seats.entries()){
 const seat=String(index),place=seatPlace(seat),y=.45+(s.lift||0)
 aim([s.x+.03,2.1,s.z-.03],[s.x,y,s.z])
 const picked=hit(s.x,y,s.z)
 assert.equal(picked?.place,place,s.label+' '+seat)
 if(!seatTarget(seat)){
  assert.equal(picked.seat,undefined)
  continue
 }
 assert.equal(picked.seat,seat,s.label+' '+seat)
 assert(hints(byPlace.get(place)).some(a=>a.object===picked.station),s.label)
 chairs++
}
assert.equal(chairs,seats.filter(s=>s.label!=='Tea lounge').length)

// Start from a server profile. The stool lift must affect the eyes and
// camera together, even though sitting has no automatic end time.
const actor=visitorGhost(0)
const seat=String(seats.findIndex(s=>s.label==='Walnut stool'))
const activity={id:'sit',seat,start:0,end:null}
const p={id:'guest',human:true,place:'kitchen',slot:0,activity}
const dest=positionAt(p,20000)
assert.equal(dest.pose,'sit')
assert.equal(dest.x,seats[seat].x)
actor.root.position.set(dest.x,0,dest.z)
actor.animate(20,.016,true,dest.pose,0,false,activity,20000)
const guest={root:actor.root,actor,p,pose:dest.pose,heading:dest.yaw}
lens.compose('kitchen',[],guest,20,.016,true,null,true,true)
assert(Math.abs(camera.position.y-1.4)<1e-6)
assert(Math.abs(actor.tagRig.skull.getWorldPosition(new T.Vector3()).y-camera.position.y)<1e-6)
const drink={id:'coffee',start:21000,end:41000}
actor.animate(22,.016,true,'idle',0,false,drink,22000)
assert.equal(actor.root.position.y,0)
const cup=actor.root.getObjectByName('Coffee cup')
assert(cup?.visible)
const low=cup.position.y
actor.animate(23,.016,false,'idle',0,false,drink,23000)
assert(cup.position.y>low&&cup.rotation.x<0)
actor.fade(0)
assert(cup.visible,'The cup stays visible in first person')
actor.animate(42,.016,true,'idle',0,false,drink,42000)
assert.equal(cup.visible,false)
actor.dispose()
const ghost=(id,z)=>{
 const root=new T.Group(),skull=new T.Object3D()
 root.add(skull);root.position.set(18,0,z);skull.position.y=1.5
 root.updateMatrixWorld()
 members.set(id,{p:{human:true,place:'entry',id},root,actor:{tagRig:{skull}}})
}
ghost('me',-8);ghost('visitor',-9)
aim([18,1.55,-7],[18,1.55,-9])
assert.deepEqual(hit(18,1.55,-9),{agent:'visitor',place:'entry'})
members.get('visitor').root.visible=false
const bone=(x,y)=>({matrixWorld:new T.Matrix4().makeTranslation(x,y,-9.8)})
const rig={hips:bone(18,.45),ribs:bone(18,.91),neck:bone(18.12,1.1),skull:bone(18.18,1.2),limbs:[]}
members.set('seated',{p:{place:'studio'},root:new T.Group(),actor:{tagRig:rig}})
assert.deepEqual(hit(18.18,1.26,-9.8),{agent:'seated',place:'studio'})
state.visible=()=>false
assert.equal(hit(18.18,1.26,-9.8),null)
state.visible=lens.visible
assert.equal(pickWorld(state,rect.left-1,rect.top+30),null)
members.clear()
const items=['salon-0','salon-1'].map((spot,i)=>({id:'item'+i,look:'1',where:{at:'spot',spot},design:readSpec(starters[0])}))
craft.sync(items);model.updateMatrixWorld(true)
state.standing=items.map(o=>({id:o.id,...anchors.get(o.where.spot)}))
aim([30.42,1.6,-4.75],[30.37,.48,-3.01])
for(const {x,y,z,id} of state.standing)assert.deepEqual(hit(x,y+.2,z),{object:id,place:'salon'})
// A held object is attached directly to a rig and has no tabletop label.
const held={...items[0],name:starters[0].name,where:{at:'hands',who:'maker'}}
ghost('maker',-9.5)
const maker=members.get('maker')
craft.sync([held]);craft.update(new Map([['maker',{root:maker.root,actor:{}}]]))
maker.root.updateMatrixWorld(true)
state.standing=[];state.carried=[held]
aim([18,1.52,-8],[18,1.21,-9.16])
assert.deepEqual(hit(18,1.21,-9.16),{object:held.id,place:'entry'})
craft.dispose()
members.clear();state.carried=[]
// Use the human camera's own line of sight. A 0.66 m concrete column
// blocks the same person when viewed from the other side of the aisle.
state.visible=lens.visible
ghost('peer',-8.5)
members.get('peer').root.position.x=16.2
members.get('peer').root.updateMatrixWorld(true)
for(const [z,visible] of [[-5.6,false],[-7.68,true]]){
 aim([16.2,1.55,z],[16.2,1.42,-8.5])
 assert.equal(hit(16.2,1.42,-8.5)?.agent,visible?'peer':undefined)
}

console.log('Picking passed for '+chairs+' seats, stool camera, coffee cup, moved props, 15 station targets, offset canvas, visitors, seated agents, occlusion, a carried object and two items in one mesh.')
