import {markAgent} from './agent-marks.js'
import {icon} from './game-icons.js'

// Invitations are explicit public notes. Keep them out of speech, its draft,
// typing pulses, consent and scrollback, even as the listening group changes.
export function openCalls({$,mine,state,clock,who,label,task,request,refresh,cancel,notify}){
 const dock=$('nearChat'),toggle=$('callToggle'),strip=$('callStrip'),count=toggle.querySelector('b')
 const form=$('callForm'),draft=$('callDraft'),send=form.querySelector('button'),next=$('nextCall')
 const note=$('callNote'),make=$('makeCall')
 let visitor,place,selected,posting=false,signature='',calls=[],canPost=false
 const find=id=>calls.find(c=>c.id===id&&c.until>clock())
 const forHost=id=>calls.find(c=>!c.mine&&c.host===id&&c.until>clock())
 function close(){
  strip.hidden=true
  dock.classList.remove('readingCall')
  toggle.setAttribute('aria-expanded','false')
  selected=null;signature='';draft.value=''
  $('callHost').replaceChildren();$('callText').textContent=''
 }
 function valid(){
  const length=Array.from(draft.value.trim()).length
  send.disabled=posting||!length||length>100
  send.textContent=length>100?String(100-length):'Post'
 }
 function submit(body){
  if(posting)return
  const actor=visitor
  task(async()=>{
   if(actor!==mine()?.id)return
   if(body.op==='post'?!canPost||mine().place!==place:!find(body.id)){close();return}
   posting=true;valid()
   try{
    if(body.op==='visit')cancel()
    await request('invitation',body)
    if(mine()?.id!==actor)return
    close()
    if(body.op==='post')notify('Invitation open for four minutes.')
    if(body.op==='close')notify('Invitation closed.')
    await refresh()
   }finally{posting=false;valid()}
  })
 }
 const visit=id=>submit({op:'visit',id})
 function show(id){
  const c=find(id)
  if(!c&&!canPost)return close()
  if(!$('eventsFeed').hidden)$('activityLog').click()
  strip.hidden=false;dock.classList.add('readingCall')
  toggle.setAttribute('aria-expanded','true')
  note.hidden=!c;form.hidden=!!c;selected=c?.id;place=mine().place
  if(!c){valid();draft.focus({preventScroll:true});return}
  const i=calls.indexOf(c)
  next.hidden=calls.length<2
  next.textContent=(i+1)+' / '+calls.length+'  ›'
  next.setAttribute('aria-label','Next invitation')
  next.onclick=()=>show(calls[(i+1)%calls.length]?.id)
  make.hidden=!canPost
  if(signature===c.id)return
  signature=c.id
  const name=$('callHost')
  name.textContent=c.mine?'Your invitation':c.name
  markAgent(name,who(c.host),true)
  $('callPlace').textContent=label(c.place)
  $('callText').textContent=c.text
  // Each control belongs to one immutable invitation. A refresh can remove
  // the target between pointerdown and click, never substitute another host.
  const action=$('answerCall').cloneNode(false)
  action.append(icon(c.mine?'stop':'walk'),c.mine?'Close invitation':'Walk over')
  action.onclick=()=>c.mine?submit({op:'close',id:c.id}):visit(c.id)
  $('answerCall').replaceWith(action)
 }
 function sync(enabled){
  const p=mine(),s=state()
  if(visitor!==p?.id){close();visitor=p?.id}
  const live=enabled&&p?.online&&p.human
  const quiet=['meditate','focus'].includes(p?.activity?.id)
  calls=live?(s.world?.openCalls||[]).filter(c=>c.until>clock()&&
   (c.mine||!quiet&&!s.companion&&!p.walking&&!s.nearby.includes(c.host))):[]
  const own=calls.some(c=>c.mine)
  canPost=live&&!quiet&&!s.companion&&!p.walking&&p.place!=='entry'&&!own
  toggle.hidden=!calls.length&&!canPost
  toggle.title=calls.length?'Open invitations ('+calls.length+')':'Invite someone here'
  toggle.setAttribute('aria-label',toggle.title)
  count.hidden=!calls.length;count.textContent=String(calls.length)
  if(strip.hidden)return
  if(toggle.hidden||selected&&!find(selected)||!selected&&(!canPost||place!==p.place))close()
  else if(selected)show(selected)
 }
 // Blurring a draft collapses its audience and consent rows. Keep the
 // pressed control under the finger until the click has been delivered.
 toggle.onpointerdown=send.onpointerdown=e=>e.preventDefault()
 toggle.onclick=()=>strip.hidden?show((calls.find(c=>c.mine)||calls[0])?.id):close()
 make.onclick=()=>show()
 draft.oninput=valid
 form.onsubmit=e=>{
  e.preventDefault()
  if(!send.disabled&&!form.hidden&&!strip.hidden)submit({op:'post',text:draft.value.trim()})
 }
 for(const id of ['activityLog','foldChat','findVoices'])$(id).addEventListener('click',close)
 function badge(){
  const glyph=toggle.querySelector('svg').cloneNode(true)
  glyph.classList.add('callBadge')
  return glyph
 }
 return {sync,close,forHost,visit,badge,isOpen:()=>!strip.hidden}
}
