import {graphicsProfiles,normalizeGraphics} from './graphics-quality.js'
import {keys} from './chrome.js'

// Graphics belong to this screen. Even the anonymous cinema can use them
// without loading a visitor identity or sending a setting to the floor.
const storageKey='tao.graphics.v1'
const options={
 auto:['Auto','Balance detail and motion on this screen.'],
 performance:['Performance','Draw fewer pixels to lighten the load.'],
 high:['High','Sharper textures and edges as you explore.'],
 ultra:['Ultra','Finest detail for close views. Uses the most GPU.']
}

export function graphicsMenu(){
 const dialog=document.getElementById('graphics'),choices=dialog.querySelector('fieldset')
 const size=dialog.querySelector('output'),rate=dialog.querySelector('.frameRate')
 const remember=dialog.querySelector('#showRate'),notice=dialog.querySelector('p')
 const buttons=[...document.querySelectorAll('[data-graphics]')]
 let scene,timer,first,started,profile='auto'
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey))
  profile=normalizeGraphics(saved?.profile)
  remember.checked=saved?.counter===true
 }catch{}
 for(const id of graphicsProfiles){
  const [title,hint]=options[id]
  const label=document.createElement('label')
  label.innerHTML='<input type="radio" name="detail" value="'+id+'"><span><b>'+title+'</b><small>'+hint+'</small></span>'
  const radio=label.firstChild
  radio.checked=id===profile
  radio.onchange=()=>{
   profile=id
   scene?.setGraphics(id)
   save();resetMeter()
  }
  choices.append(label)
 }
 function save(){
  try{localStorage.setItem(storageKey,JSON.stringify({profile,counter:remember.checked}))}
  catch{notice.textContent='Browser storage is off. Changes last until you reload.'}
 }
 function resolution(){
  if(!scene)return
  const {width,height}=scene.graphicsInfo()
  size.textContent=width+' × '+height
 }
 function measure(){
  if(document.hidden||!scene)return
  const now=performance.now(),{frames}=scene.graphicsInfo()
  const value=Math.round((frames-first)*1000/(now-started))
  first=frames;started=now
  rate.textContent=value+' fps'
  for(const button of buttons)button.querySelector('small').textContent=value
  resolution()
 }
 function resetMeter(){
  clearInterval(timer)
  first=scene?.graphicsInfo().frames||0;started=performance.now()
  rate.textContent='– fps'
  for(const button of buttons){
   const counter=button.querySelector('small')
   counter.hidden=!remember.checked
   counter.textContent='–'
  }
  if(scene&&(dialog.open||remember.checked)&&!document.hidden){
   resolution()
   timer=setInterval(measure,1000)
  }
 }
 function open(){
  if(document.querySelector('dialog[open]'))return false
  dialog.showModal()
  choices.querySelector(':checked').focus({preventScroll:true})
  resetMeter()
  return true
 }
 for(const button of buttons)button.onclick=open
 keys({g:open})
 remember.onchange=()=>{save();resetMeter()}
 document.addEventListener('visibilitychange',resetMeter)
 dialog.onclose=resetMeter
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.onclick=e=>{
  if(e.target!==dialog)return
  const rect=dialog.getBoundingClientRect()
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close()
 }
 return {
  profile,
  attach(s){
   scene=s
   // A player may have changed the preset while the model was streaming.
   if(scene.graphicsInfo().profile!==profile)scene.setGraphics(profile)
   resetMeter()
  }
 }
}
