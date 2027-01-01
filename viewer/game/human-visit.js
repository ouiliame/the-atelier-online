import {nearChat} from './near-chat.js'
// A human session never acts as the owner's agent. Only a deliberate entry
// creates presence. An ordinary observer tab never reaches this module.
const session='tao.inside.atelier'
const identity='tao.human.atelier'
const display='tao.humanName.atelier'
export function lastSession(){
 try{return sessionStorage.getItem(session)==='yes'&&localStorage.getItem(identity)||''}catch{return ''}
}
export function humanVisit({$,random,request,task,refresh,mine,state,who,notify,switchIdentity}){
 const modal=$('humanDoor'),entry=$('humanForm'),error=$('entryError'),name=$('humanName')
 const chat=nearChat({$,random,request,task,refresh,mine,state,who,notify})
 $('enterHuman').onclick=()=>{
  error.textContent=''
  try{name.value=localStorage.getItem(display)||''}catch{}
  modal.showModal()
  name.focus()
 }
 $('closeHuman').onclick=()=>modal.close()
 entry.onsubmit=e=>{
  e.preventDefault()
  if(!name.value.trim()){error.textContent='Choose a name to use here.';return}
  task(async()=>{
   error.textContent=''
   entry.querySelector('.action').disabled=true
   try{
    let key=localStorage.getItem(identity)
    if(!/^human_[0-9a-f]{64}$/.test(key||'')){
     key='human_'+random(32)
     localStorage.setItem(identity,key)
    }
    await request('enter',{name:name.value},key)
    try{
     sessionStorage.setItem(session,'yes')
     localStorage.setItem(display,name.value.trim())
    }catch{}
    modal.close()
    await switchIdentity(key)
   }catch(err){if(modal.open)error.textContent=err.message;else throw err}
   finally{entry.querySelector('.action').disabled=false}
  })
 }
 function reset(){
  try{sessionStorage.removeItem(session)}catch{}
  chat.reset()
 }
 $('humanExit').onclick=()=>task(async()=>{
  await request('exit',{})
  reset()
  await switchIdentity('')
  notify('You’ve left the floor.')
 })
 return {...chat,reset}
}

export function lookAround(canvas,pan){
 let drag
 canvas.onpointerdown=e=>{
  // A second thumb can steer the camera while the first holds the stick.
  if(drag||e.button!==0)return
  if(document.activeElement?.matches('input,textarea,select'))document.activeElement.blur()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  canvas.setPointerCapture(drag.id)
 }
 canvas.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return
  pan(e.clientX-drag.x,e.clientY-drag.y,e.pointerType==='touch')
  drag.x=e.clientX;drag.y=e.clientY
 }
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
  if(e.pointerId===drag?.id)drag=null
 }
}
