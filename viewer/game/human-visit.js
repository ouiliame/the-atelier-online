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
 const form=$('chatForm'),input=$('speech'),audience=$('audienceMode')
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
    notify(matchMedia('(pointer:coarse)').matches?'Drag the joystick to move. Swipe to look around.':'Use WASD to move. Drag to look around.')
   }catch(err){if(modal.open)error.textContent=err.message;else throw err}
   finally{entry.querySelector('.action').disabled=false}
  })
 }
 function reset(){
  try{sessionStorage.removeItem(session)}catch{}
  clear()
 }
 $('humanExit').onclick=()=>task(async()=>{
  await request('exit',{})
  reset()
  await switchIdentity('')
  notify('You’ve left the floor.')
 })
 // Keep input mounted across scene updates. A draft belongs to one
 // group and must never follow the author across the floor.
 let gid='',options='',nonce
 function clear(){
  gid=options=''
  nonce=null
  input.value=''
  form.hidden=true
 }
 function sync(tab){
  const p=mine()
  if(!p?.human||!p.online||!p.gid||p.walking||p.activity?.id==='meditate'){clear();return}
  if(p.gid!==gid){clear();gid=p.gid}
  const s=state(),listeners=s.nearby.map(who).filter(q=>q&&q.activity?.id!=='meditate')
  const place=s.places.find(t=>t.id===p.place)
  const piece=s.projects.find(x=>x.gid===gid)
  const add=place?.prompts?.length&&!piece?.completedAt&&piece?.parts.at(-1)?.id!==p.id
  form.hidden=tab!=='talk'||!listeners.length
  const list=[['','Talk to everyone here'],...listeners.map(q=>[q.id,'Ask '+q.name+' · group can hear'])]
  if(add)list.push(['add','Add to project · public when finished'])
  const marker=JSON.stringify(list)
  if(options!==marker){
   const before=audience.value
   options=marker
   audience.replaceChildren(...list.map(([id,text])=>new Option(text,id)))
   if(list.some(([id])=>id===before))audience.value=before
   else{input.value='';nonce=null}
   hint()
  }
 }
 function hint(){
  const project=audience.value==='add'
  input.placeholder=project?'Contribute to this project…':'Say something nearby…'
  input.setAttribute('aria-label',project?'Project contribution':'Message to your group')
  $('sendSpeech').setAttribute('aria-label',project?'Add contribution':'Send')
 }
 audience.onchange=()=>{input.value='';nonce=null;hint();input.focus()}
 input.oninput=()=>{nonce=null}
 form.onsubmit=e=>{
  e.preventDefault()
  if(form.hidden||!input.value.trim()||!gid||gid!==mine()?.gid)return
  task(async()=>{
   const text=input.value,mode=audience.value
   nonce??=random(12)
   $('sendSpeech').disabled=true
   try{
    await request(mode==='add'?'add':'say',{gid,text,nonce,...(mode&&mode!=='add'?{to:mode}:{})})
    if(input.value===text)input.value=''
    nonce=null
    if(mode==='add'){audience.value='';hint()}
    await refresh()
    $('body').scrollTop=$('body').scrollHeight
   }finally{$('sendSpeech').disabled=false}
  })
 }
 return {sync,reset}
}

export function lookAround(canvas,getScene,pan){
 let drag
 canvas.onpointerdown=e=>{
  // A second thumb can steer the camera while the first holds the stick.
  if(drag!=null||e.button!==0)return
  if(document.activeElement?.matches('input,textarea,select'))document.activeElement.blur()
  drag=e.pointerId
  canvas.setPointerCapture(drag)
  canvas.dataset.x=e.clientX
  canvas.dataset.y=e.clientY
 }
 canvas.onpointermove=e=>{
  if(drag!==e.pointerId)return
  pan(e.clientX-Number(canvas.dataset.x),e.clientY-Number(canvas.dataset.y))
  canvas.dataset.x=e.clientX
  canvas.dataset.y=e.clientY
 }
 canvas.onlostpointercapture=e=>{if(e.pointerId===drag)drag=undefined}
 canvas.ondblclick=()=>getScene()?.resetLook()
}
