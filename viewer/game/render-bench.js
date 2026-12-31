// Deterministic render benchmark. Drives the real social scene with a manual
// clock, so every branch renders the same agents, routes and camera views.
// Built only when BENCH=1. See play/render-bench.mjs.
import * as T from 'three'
import {openSocial} from './social-scene.js'
import {planTrip} from './town.js'

const queue=[]
window.requestAnimationFrame=f=>queue.push(f)
window.cancelAnimationFrame=()=>{}
// Fixed noon-ish clock: 2026-12-31 14:00 PST. Bodies and light repeat exactly.
let clock=Date.UTC(2026,11,31,22,0,0)
const epoch=clock,realNow=performance.now.bind(performance)
let tick=0
performance.now=()=>tick
Date.now=()=>epoch+tick
const query=new URLSearchParams(location.search)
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
 agents:[[21.05,1.5,-14.75],[19.6,1.2,-16.7],46]
}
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
let world=null
const add=T.Object3D.prototype.add
T.Object3D.prototype.add=function(...a){if(this.isScene&&a[0]?.isDirectionalLight)world=this;return add.apply(this,a)}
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
const weather={weather:{condition:'cloudy',weather:'cloudy',source:'bridge',temperatureC:13},lights:{on:true}}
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
const sync=()=>scene.sync(people,[],[],undefined,Date.now(),[],false,[],weather)
sync()
const settle=ms=>new Promise(r=>setTimeout(r,ms))
async function warm(n){for(let i=0;i<n;i++){frame();if(i%8===0)await settle(0)}}
window.bench={
 loaded,views:Object.keys(views),
 async ready(){await warm(20);await settle(2500);await warm(30);return true},
 world:()=>world,THREE:T,
 // Any camera, for looking at a corner that has no fixed view.
 async at(...v){override=v;await warm(12);frame();return stats([frame()])},
 // Put the cast to work, to see hands and props beside the furniture.
 busy(rows){for(const [i,[place,slot,id]] of rows.entries())Object.assign(people[i],{place,slot,activity:{id,start:Date.now()-4000,end:Date.now()+6e4}});sync()},
 async view(name){override=views[name];await warm(12);frame();return stats([frame()])},
 // One cold plate per view: what a cut or the first frame of a move costs.
 async still(){
  const rows=[]
  for(const v of Object.values(views)){override=v;rows.push(frame());for(let i=0;i<3;i++)frame()}
  return {...stats(rows),each:rows.map(r=>[+r.ms.toFixed(1),+r.cpu.toFixed(1)])}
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
