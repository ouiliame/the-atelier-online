// node play/crafted-test.mjs. Bake specs the way the viewer does, without a GPU.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
const three=new URL('../atelier/viewer/node_modules/three/',import.meta.url)
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='three')return next(new URL('build/three.module.js',three).href,ctx)
 if(id.startsWith('three/addons/'))return next(new URL('examples/jsm/'+id.slice(13),three).href,ctx)
 return next(id,ctx)
}})
const T=await import('three'),{anchors,bake,benches,craftedStage}=await import('../viewer/game/crafted.js')
hooks.deregister()
const {spots,workshops,caps}=await import('./crafting.js'),{readSpec}=await import('./objects.js'),{starters}=await import('./starters.js')
assert.deepEqual([...anchors.keys()],spots.map(s=>s.id));assert([...anchors.values()].every(a=>[a.x,a.y,a.z,a.yaw].every(Number.isFinite)))
for(const place of Object.keys(workshops))assert.equal(benches[place].length,caps.bench)
const pen=()=>({position:[],normal:[],color:[],kind:[],own:[],up:[],tint:[],index:[]})
for(const s of starters){
 const {spec,facts}=readSpec(s),a=pen(),b=pen(),r=bake({spec,facts,quality:0,on:true},{x:2,y:1,z:-3,yaw:1},a,b)
 assert.equal(r.tris,facts.tris);const n=a.position.length/3
 for(const [key,k] of [['normal',3],['color',3],['kind',4],['own',4],['up',1]])assert.equal(a[key].length,n*k,key)
 for(const p of [a,b]){assert(Object.values(p).every(l=>l.every(Number.isFinite)));assert(p.index.every(i=>i<p.position.length/3))}
 assert.equal(r.bulbs.length,facts.bulbs)
}
const model=new T.Group(),guests=new T.Group(),world={};let touched=0,asked=[],flaky=true
const load=async id=>{asked.push(id);if(flaky){flaky=false;return undefined}const s=starters[id.length%8];return id==='gone'?null:{...readSpec(s),quality:2}}
const stage=craftedStage({model,guests,touch(){touched++}},{world,load}),rest=()=>new Promise(r=>setTimeout(r,5))
const item=(id,where,on=false)=>({id,look:'1',where,on}),list=[item('gone',{at:'spot',spot:'tea-0'}),item('oooooooo',{at:'spot',spot:'salon-0'},true),item('ooooooo',{at:'spot',spot:'salon-1'}),item('oo',{at:'hands',who:'p'})]
stage.sync(list,true);await rest();stage.sync(list,true);await rest()
const drawn=()=>model.children[0].children
assert.equal(drawn().length,1,'One group for each table');assert(drawn()[0].children.length<=2,'At most two draws for each table');assert.equal(world.bulbs.length,1);assert(touched>=1)
const count=asked.length,at=touched;for(let k=0;k<5;k++)stage.sync(list,true);assert.equal(asked.length,count);assert.equal(touched,at,'Quiet polls must not rebake the room')
stage.sync(list,false);assert.equal(world.bulbs.length,0,'Lamps go out with the room');stage.sync(list,true);assert.equal(world.bulbs.length,1)
const root=new T.Group();stage.update(new Map([['p',{root,actor:{}}]]));assert.equal(root.children.length,1)
stage.sync([],true);assert.equal(drawn().length,0);assert.equal(root.children.length,0)
stage.sync(Array.from({length:90},(_,k)=>item('ooooooo',{at:'spot',spot:spots[k%spots.length].id})),true);assert(stage.tris<=66000)
stage.sync([null,{},{id:1,where:{at:'spot',spot:'__proto__'}},{id:2,where:{at:'bench',place:'constructor'}}],true);await rest()
// A finish is announced once, and never replayed to someone who just arrived.
const live=(state,more)=>[{...item('ooooooo',{at:'bench',place:'press'}),state,maker:'p',...more}]
stage.sync([],true);assert.deepEqual(stage.sync(live('making'),true),[]);assert.deepEqual(stage.sync(live('finished',{tone:440,rang:5}),true),['p']);assert.deepEqual(stage.sync(live('finished'),true),[])
stage.dispose();assert.equal(model.children.length,0)
console.log('Crafted: 8 designs baked, '+anchors.size+' spots on furniture, two draws a table, nothing rebuilt on a quiet poll.')
