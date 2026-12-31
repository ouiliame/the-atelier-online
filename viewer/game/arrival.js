// The invite can time out while an older agent is still connected. A new
// connection revision proves a claim. A heartbeat alone can only indicate
// a returning visitor. Never infer success from a missing code.
export function transition(previous,next,expected){
 const me=next.profiles.find(p=>p.id===next.me)
 if(!me)return ''
 const before=previous.me===me.id&&previous.profiles.find(p=>p.id===me.id)
 const pending=expected?.member===me.id
 const changed=next.connectionId&&(
  pending?next.connectionId!==expected.before:
  before&&next.connectionId!==previous.connectionId)
 if(changed)return me.visiting?'arrived':'missed'
 if(before&&!before.visiting&&me.visiting&&!pending)return 'returned'
 return ''
}

// Reload protection for the tab that made the invitation. Persist only
// a public member id, the previous revision, and a deadline. Never the URL.
export function arrivalUI({$,button,notify,watch}){
 const key='tao.waiting.atelier',alerts='tao.arrivalAlerts.atelier'
 const standard=document.title
 let expected,enabled=false,note,hide,headline='',waiting=''
 try{
  expected=JSON.parse(sessionStorage.getItem(key))
  enabled=localStorage.getItem(alerts)==='yes'
 }catch{}
 function save(value){
  expected=value
  try{
   if(value)sessionStorage.setItem(key,JSON.stringify(value))
   else sessionStorage.removeItem(key)
  }catch{}
 }
 function title(){
  document.title=headline?headline+' · '+standard:waiting?waiting+' · '+standard:standard
 }
 function wait(state,expires){
  save({member:state.me,before:state.connectionId??null,expires})
  waiting='Waiting for '+state.profiles.find(p=>p.id===state.me).name+'…'
  title()
 }
 function clear(){
  waiting=''
  save(null)
  title()
 }
 function check(previous,next){
  const result=transition(previous,next,expected)
  if(next.me&&next.pairExpires>next.now){
   if(expected?.member!==next.me||expected.expires!==next.pairExpires)wait(next,next.pairExpires)
   else if(!waiting){
    waiting='Waiting for '+next.profiles.find(p=>p.id===next.me).name+'…'
    title()
   }
  }else if(expected)clear()
  return result
 }
 function dismiss(){
  clearTimeout(hide)
  $('arrival').hidden=true
  headline=''
  title()
  note?.close?.()
  note=null
 }
 function visible(){
  if(document.hidden||!headline)return
  clearTimeout(hide)
  hide=setTimeout(dismiss,6800)
 }
 document.addEventListener('visibilitychange',visible)
 function notice(me,kind,automatic){
  dismiss()
  const text=me.name+(kind==='missed'?' visited while you were away':kind==='returned'?' is back':' has arrived')
  headline=text
  title()
  $('arrivalText').textContent=text
  $('seeArrival').hidden=automatic||!me.online
  $('arrival').hidden=false
  visible()
  if(!enabled||!document.hidden||kind==='missed')return
  try{
   if(Notification.permission==='granted'){
    note=new Notification(text,{body:'Watch live at The Atelier.',tag:'atelier-arrival',icon:'/touch.png'})
    note.onclick=()=>{window.focus();dismiss()}
   }
  }catch{} // The on-page alert remains until the owner comes back.
 }
 $('seeArrival').onclick=()=>{dismiss();watch()}
 function preference(){
  if(!('Notification' in window)||!window.isSecureContext||Notification.permission==='denied')return null
  const toggle=button('',async()=>{
   if(!enabled){
    let permission=Notification.permission
    if(permission==='default')try{permission=await Notification.requestPermission()}catch{}
    if(permission!=='granted'){
     notify('Keep this tab open to see the arrival here.')
     return
    }
   }
   enabled=!enabled
   try{localStorage.setItem(alerts,enabled?'yes':'no')}catch{}
   draw()
  },'minor')
  toggle.id='notifyArrival'
  function draw(){
   const on=enabled&&Notification.permission==='granted'
   toggle.textContent=on?'Alerts on':'Notify me'
   toggle.setAttribute('aria-pressed',String(on))
   toggle.title='Browser alerts while this tab stays open'
  }
  draw()
  return toggle
 }
 return {wait,clear,check,notice,dismiss,preference,pending:()=>expected?.expires}
}
