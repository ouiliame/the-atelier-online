// Deterministic render benchmark. Drives the real social scene with a manual
// clock, so every branch renders the same agents, routes and camera views.
// Built only when BENCH=1. See play/render-bench.mjs.
import * as T from 'three'
import {openSocial} from './social-scene.js'
import {planTrip} from './town.js'
import {conditions} from '../../atelier/viewer/weather.js'
import {starters} from '../../play/starters.js'
import {readSpec} from '../../play/objects.js'
import {anchors,benches} from './crafted.js'

const queue=[]
window.requestAnimationFrame=f=>queue.push(f)
window.cancelAnimationFrame=()=>{}
const query=new URLSearchParams(location.search)
// Fixed noon-ish clock: 2026-12-31 14:00 PST. Bodies and light repeat exactly.
// ?hour=17.4 moves it, and ?air=clear opens the sky, for checks of the light.
let clock=Date.UTC(2026,11,31,8,0,0)+(+query.get('hour')||14)*3600000
const epoch=clock,realNow=performance.now.bind(performance)
let tick=0
performance.now=()=>tick
Date.now=()=>epoch+tick
document.body.className=query.get('body')||'observing'
const canvas=document.querySelector('canvas')

// Plan metres. x runs along the loft, z is negative toward the light well.
const views={
 kitchen:[[19.6,1.62,-8.2],[25.4,1.15,-13.2],56],
 sink:[[22.9,1.6,-11.9],[22.95,1.65,-13.7],56],
 salon:[[28.6,1.6,-5.3],[33.4,1.35,-2.4],62],
 table:[[19.2,1.75,-6.6],[24.4,.95,-1.4],56],
 desks:[[19.3,1.65,-10.1],[4,1.0,-11.6],58],
 tea:[[41.3,1.6,-15.6],[47.6,.75,-17.6],58],
 press:[[17.2,1.75,-13.9],[21.1,.95,-17.1],56],
 agents:[[21.05,1.5,-14.75],[19.6,1.2,-16.7],46],
 hands:[[23.4,1.5,-4.6],[23.3,.95,-2.9],50],
 face:[[21,1.62,-16],[19.9,1.5,-16.2],30],
 // Close views of the smaller corners.
 piano:[[15.6,1.6,-6.1],[13.2,1.15,-3.4],58],
 easel:[[10.6,1.6,-6.4],[8.7,1.25,-3.8],54],
 conference:[[4.1,1.6,-2.75],[1.6,1.05,-.9],62],
 bench:[[19.4,1.6,-15.2],[21.4,.95,-17.3],52],
 lounge:[[44.2,1.35,-15.7],[46.4,.35,-18.2],54]
}
// ?look=sky frames the sky itself: toward the evening sun, away from it, and
// through the sink, tea and west windows. ?sky=layered pins one of its recipes.
if(query.get('look')==='sky'){
 for(const k of Object.keys(views))if(k!=='sink'&&k!=='tea')delete views[k]
 Object.assign(views,{
  sunward:[[24.5,14,-60],[21,29,-110],60],
  away:[[24.5,60,60],[24.5,76,110],60],
  basin:[[22.8,1.62,-12.5],[22.7,1.86,-13.9],58],
  west:[[1.6,1.6,-14.6],[-1,1.86,-15],56]
 })
}
// Close views of handmade things. ?crafted fills the room with the starters.
const crafted=new URLSearchParams(location.search).has('crafted')
const spots8=['dining1-0','dining1-1','solo2-0','salon-0','island-1','tea-0','dining1-2','bench7-4']
const made=starters.map((spec,i)=>({id:'s'+i,look:'1',on:spec.use==='glow',where:{at:'spot',spot:spots8[i]},
 design:{...readSpec(spec),quality:[3,2,3,2,3,2,2,3][i]}}))
if(crafted){
 for(const k of Object.keys(views))delete views[k]
 const look=(name,{x,y,z},[dx,dy,dz],h=.1,fov=34)=>{views[name]=[[x+dx,y+dy,z+dz],[x,y+h,z],fov]}
 const from=[[-.55,.28,-.5],[-.6,.3,.42],[.1,.2,-.62],[-.38,.42,.48],[-.1,.32,.62],[-.42,.34,.5],[-.45,.42,.3],[-.12,.3,-.58]]
 made.forEach((o,i)=>look('o'+(i+1),anchors.get(o.where.spot),from[i],[.14,.15,.08,.02,.07,.06,.02,.1][i]))
 const extra=[...anchors.keys()].filter(id=>!spots8.includes(id))
 extra.forEach((id,i)=>made.push({...made[[5,3,6][i%3]],id:'x'+i,where:{at:'spot',spot:id}}))
 made.push({...made[1],id:'h1',where:{at:'hands',who:'d'}},{...made[4],id:'h2',where:{at:'hands',who:'a'}},{...made[6],id:'h3',where:{at:'hands',who:'h'}})
 views.island=[[23.48,3,-10.95],[23.48,.95,-10.9],70];views.longtable=[[23.26,3,-2.7],[23.26,.8,-2.6],80];views.teatop=[[45.9,1.9,-17.6],[45.9,.3,-17.55],60]
 Object.assign(made[0],{state:'making',maker:'f'});views.finish=views.o1
 views.hold=[[23.4,1.45,-10.9],[24.2,1.25,-12.2],50];views.hold2=[[21,1.5,-16.9],[19.95,1.15,-16.1],56];views.hold3=[[29.9,1.2,-3.9],[28.5,.95,-3.4],46]
 views.table=[[19.9,1.75,-6.2],[24.9,.95,-1.8],50];views.salon=[[28.4,1.5,-4.6],[30.6,.6,-2.8],54]
 views.desks=[[17.8,1.6,-8.8],[14.6,.75,-10.6],50];views.solo=[[15,1.7,-9.2],[11,.8,-6.4],56]
 views.press=[[18.6,1.8,-15.4],[20.9,.85,-17],50];views.bench7=[[12.6,1.7,-14.7],[15,.8,-16.8],50]
 views.kitchen=[[22.2,1.7,-8.6],[23.8,.95,-11.2],50];views.tea=[[44,1.2,-15.8],[45.9,.4,-17.6],50];views.oak=[[.6,1.8,-3.1],[1.8,.8,-1.5],54]
}
// The two portraits are for looking at. Keep the timed cuts comparable.
const rooms=Object.values(views).slice(0,8)
let override=null
const update=T.PerspectiveCamera.prototype.updateMatrixWorld
T.PerspectiveCamera.prototype.updateMatrixWorld=function(...a){
 if(override&&this.far>15000){
  const [p,t,fov]=override
  this.position.set(...p);this.up.set(0,1,0);this.lookAt(...t)
  this.clearViewOffset?.()
  this.fov=fov;this.updateProjectionMatrix()
 }
 return update.apply(this,a)
}
let sceneRoot
const add=T.Object3D.prototype.add
T.Object3D.prototype.add=function(...a){if(this.isScene)sceneRoot=this;return add.apply(this,a)}
const gl=()=>canvas.getContext('webgl2')
const count={draws:0,tris:0}
for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
 const o=WebGL2RenderingContext.prototype[k]
 WebGL2RenderingContext.prototype[k]=function(...a){
  count.draws++
  if(a[0]===4)count.tris+=(k.startsWith('drawElements')?a[1]:a[2])/3*(k.endsWith('Instanced')?a.at(-1):1)
  return o.apply(this,a)
 }
}
const px=new Uint8Array(4)
function frame(step=1000/30){
 tick+=step
 count.draws=count.tris=0
 const t0=realNow()
 for(const f of queue.splice(0))f(tick)
 const cpu=realNow()-t0
 gl().readPixels(0,0,1,1,6408,5121,px) // wait for the GPU
 return {ms:realNow()-t0,cpu,draws:count.draws,tris:Math.round(count.tris)}
}
const person=(id,name,style,place,slot,more={})=>({id,name,style,place,slot,online:true,agent:'Claude Code',interests:[],...more})
const cast=[
 person('a','Pip',3,'press',0),person('b','Lark',2,'press',1),person('c','Alba',0,'kitchen',0),
 person('d','Moss',5,'kitchen',2),person('e','Luna',4,'table',0),person('f','Mica',1,'table',1),
 person('g','Wren',6,'tea',0),person('h','Sol',7,'salon',0)
]
const air=query.get('air')||'cloudy'
if(query.get('sky'))for(const c of Object.values(conditions))c.sky=query.get('sky')
const weather={weather:{...(query.get('air')&&{kind:air}),condition:air,weather:air,source:'bridge',temperatureC:13},lights:{on:true}}
const stats=rows=>{
 const q=(k,x)=>rows.map(r=>r[k]).sort((a,b)=>a-b)[Math.min(rows.length-1,Math.floor(rows.length*x))]
 return {frames:rows.length,p50:+q('ms',.5).toFixed(2),p95:+q('ms',.95).toFixed(2),max:+q('ms',1).toFixed(2),
  cpu50:+q('cpu',.5).toFixed(2),draws50:q('draws',.5),draws95:q('draws',.95),tris50:q('tris',.5),tris95:q('tris',.95)}
}
async function start(){
const t0=realNow()
const scene=await openSocial(canvas,{})
const loaded=realNow()-t0
const people=cast.map(p=>({...p}))
const sync=()=>scene.sync(people,[],[],undefined,Date.now(),[],false,[],weather,crafted?made:[])
sync()
const settle=ms=>new Promise(r=>setTimeout(r,ms))
async function warm(n){for(let i=0;i<n;i++){frame();if(i%8===0)await settle(0)}}
window.bench={
 // Height of the furniture under a point, for placing anchors.
 probe(){
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),out={}
  let root=sceneRoot;root.updateMatrixWorld(true)
  const test=(x,z)=>{ray.set(new T.Vector3(x,1.35,z),down);const h=ray.intersectObjects(root.children.filter(o=>o.type==='Group'),true).filter(h=>h.object.visible&&!/Handmade/.test(h.object.material?.name));return h[0]?+h[0].point.y.toFixed(3):null}
  const five=(x,z,r=.09)=>[[0,0],[r,r],[-r,r],[r,-r],[-r,-r]].map(([a,b])=>test(x+a,z+b)).join(' ')
  for(const [k,s] of anchors)out[k]=s.y.toFixed(3)+' : '+five(s.x,s.z)
  for(const [k,l] of Object.entries(benches))l.forEach((b,i)=>out['bench '+k+i]=b[1]+' : '+five(b[0],b[2]))
  for(let x=20.5;x<21.5;x+=.15)out['g '+x.toFixed(2)]=Array.from({length:17},(_,k)=>test(x,-16.3-k*.15)).join(' ')
  return out
 },
 loaded,views:Object.keys(views),
 async ready(){await warm(20);await settle(2500);await warm(query.get('look')?700:30);return true},
 world:()=>sceneRoot,THREE:T,anchors,benches,
 // Put the cast to work, to see hands and props beside the furniture.
 busy(rows){for(const [i,[place,slot,id]] of rows.entries())Object.assign(people[i],{place,slot,activity:{id,start:Date.now()-4000,end:Date.now()+6e4}});sync()},
 async view(name){override=views[name]||name;if(name==='finish'){made[0].state='finished';sync();await warm(20)}await warm(12);frame();return stats([frame()])},
 // One cold plate per view: what a cut or the first frame of a move costs.
 async still(){
  const rows=[]
  for(const v of rooms){override=v;rows.push(frame());for(let i=0;i<3;i++)frame()}
  return stats(rows)
 },
 async idle(n=90){override=views.kitchen;await warm(6);const r=[];for(let i=0;i<n;i++)r.push(frame());return stats(r)},
 // The product's own first-person path along real routes through the loft.
 async walk(max=240){
  override=null
  const me=people.find(p=>p.id==='h'),rows=[]
  for(const [place,slot] of [['kitchen',1],['tea',2],['studio',0]]){
   const trip=planTrip(me,place,slot,Date.now())
   if(!trip)throw Error('No route to '+place)
   Object.assign(me,{place,slot,trip});sync();scene.eyes('h')
   for(let i=0;i<max/3&&Date.now()<trip.end;i++){rows.push(frame());if(i%10===0)await settle(0)}
   tick=trip.end-epoch+50;sync();await warm(3)
  }
  return stats(rows.slice(4))
 }
}
document.title='ready'
}
start().catch(e=>{console.error(e);document.title="failed"})
