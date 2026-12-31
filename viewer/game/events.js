import {whiteboards} from './boards.js'
import * as T from 'three'
import {drawPlan} from './routes.js'
// The host's slide is part of shared room state. Keep the original slide
// resident and update a single texture on the retractable projection screen.
function slideDeck(model,changed){
 const screen=model.getObjectByName('Projection · Fluorescence').material
 const first=screen.emissiveMap
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=576
 const g=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace
 const brand=new Image();brand.src='/atelier.svg'
 let showing=-1
 brand.onload=()=>{if(showing===3)showing=-1}
 return i=>{
  if(i===showing)return
  showing=i
  g.fillStyle='#200b15';g.fillRect(0,0,1024,576)
  g.save()
  if(i===1){
   g.translate(22,119);drawPlan(g)
   g.fillStyle='#f4e4cd';g.font='48px Atelier';g.fillText('The Atelier Online     /     TAO',0,-35)
  }else if(i===2){
   g.translate(512,288)
   for(let n=0;n<130;n++){
    g.strokeStyle='hsl('+(183+n*.88)+' 88% '+(52+n*.19)+'%)';g.lineWidth=1.6
    g.rotate(.038);g.beginPath();g.ellipse(12*Math.sin(n*.28),14*Math.cos(n*.33),55+n*1.6,45+n*.68,0,0,Math.PI*2);g.stroke()
   }
  }else if(i===3&&brand.naturalWidth)g.drawImage(brand,185,194,654,187)
  g.restore()
  tex.needsUpdate=true
  screen.emissiveMap=i?tex:first
  changed()
 }
}
export function sharedEvents(model,sound,changed){
 const slides=slideDeck(model,changed),board=whiteboards(model,changed)
 let current=0,song,request=0,when=0,sourcePiano,stage=false
 const buffers=new Map()
 function load(id,ctx){
  if(!buffers.has(id)){
   const data=fetch('/audio/'+id+'.m4a').then(r=>r.arrayBuffer()).then(bytes=>ctx.decodeAudioData(bytes))
   buffers.set(id,data);data.catch(()=>buffers.delete(id))
  }
  return buffers.get(id)
 }
 function piano(p){
  if(!sound.enabled)return
  const {ctx,keyboard}=sound.studio()
  const start=p.at
  load('piano',ctx).then(buffer=>{
   sourcePiano?.stop()
   const node=ctx.createBufferSource();node.buffer=buffer;node.connect(keyboard)
   const offset=Math.max(0,(Date.now()-start)/1000)
   if(offset<buffer.duration){node.start(0,offset);sourcePiano=node}
  }).catch(()=>{})
 }
 function events(w,now){
  slides(w.slide||0);board(w.sketch)
  const party=!!(w.party&&now-w.party<180000)
  const id=sound.enabled?(w.track|| (party?3:0)):0
  if(id===current)return
  current=id
  if(song){song.stop();song=null}
  const generation=++request
  if(!id)return
  const {ctx,bus}=sound.studio()
  const begin=ctx.currentTime
  load(id,ctx).then(buffer=>{
   if(generation!==request)return
   const player=ctx.createBufferSource()
   player.buffer=buffer;player.loop=true
   const volume=ctx.createGain()
   volume.gain.value=.64
   player.connect(volume).connect(bus)
   player.start(0,(now/1000+ctx.currentTime-begin)%buffer.duration)
   song=player
  }).catch(()=>{})
 }
 return {piano,events}
}
