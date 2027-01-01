import {icon} from './game-icons.js'
import {during} from './world-ui.js'

// Only a ghost can ask an agent to go somewhere. The server owns consent
// and routes. A public client logo never indicates who may accept a walk.
export function invitations(s,p,q){
 if(!p?.human||!q?.online||q.human||q.id===p.id)return null
 const paired=s.companion===q.id
 const quiet=p.activity?.id==='meditate'?'Finish meditating':q.activity?.id==='meditate'?'Meditating':null
 let busy=quiet
 if(!paired&&!busy){
  if(s.companion)busy='Already walking with someone'
  else if(q.activity)busy=during(q.activity,s.now)
  else if(q.trip||q.walking)busy='Walking to another spot'
  else if(s.clubs?.some(c=>c.live&&c.attendees?.includes(q.id)))busy='At a gathering'
  else if(s.objects?.some(o=>o.hands?.includes(q.id)))busy='Making a piece'
  else if(q.canPair===false)busy='Unavailable for outings'
  else if(p.activity&&p.activity.id!=='sit')busy='Finish your activity first'
 }
 return {quiet,busy,paired,join:!!q.gid&&q.gid!==p.gid}
}

// Keep the target and menu position stable as an agent starts or ends
// an activity. Update actions in place, including on touch devices.
export function gestureMenu(menu,add,gesture,id){
 const panel=document.createElement('div')
 panel.className='gestures'
 menu.append(panel)
 const button=(kind,label,action)=>{
  const b=add(label,()=>gesture(kind,id),null,action,panel)
  b.dataset.gesture=kind
  return b
 }
 const talk=button('talk','Talk','talk'),wave=button('wave','Wave','wave')
 const stop=button('stop','Stop walking together','unpair')
 const walk=button('walk','Walk together','together')
 const coffee=button('coffee','Invite for coffee','coffee')
 const join=button('join','Join group','join')
 const status=document.createElement('small')
 status.id='outingStatus'
 panel.append(status)
 let previous
 return next=>{
  if(previous&&Object.keys(next).every(k=>next[k]===previous[k]))return
  previous=next
  const {quiet,busy,paired,join:canJoin}=next
  const disabled=(b,reason)=>{
   b.disabled=!!reason
   if(reason)b.setAttribute('aria-describedby',status.id)
   else b.removeAttribute('aria-describedby')
  }
  for(const b of [talk,wave,join])disabled(b,quiet)
  join.hidden=!canJoin
  stop.hidden=!paired
  for(const b of [walk,coffee]){
   b.hidden=paired
   disabled(b,busy)
  }
  status.hidden=!busy
  status.textContent=busy||''
 }
}

// Append inside the button. The anchor's second child is reserved for
// spoken text, and rebuilding the name would reset its provider artwork.
// Return true only when the caller needs to remeasure the nameplate.
export function signalTag(el,id,s){
 const next=s.waving?.includes(id)?'wave':s.typing?.includes(id)?'typing':null
 const last=el.lastElementChild
 const cue=last?.dataset.cue?last:null
 // A profile repaint can replace all button children before the signal clears.
 if(!next&&!cue){
  if(el.hasAttribute('aria-description'))el.removeAttribute('aria-description')
  return false
 }
 if(cue?.dataset.cue===next)return false
 if(cue)cue.remove()
 if(!next){el.removeAttribute('aria-description');return true}
 const badge=document.createElement('em')
 badge.dataset.cue=next
 badge.setAttribute('aria-hidden','true')
 if(next==='wave')badge.append(icon('wave'))
 else for(let i=0;i<3;i++)badge.append(document.createElement('i'))
 el.setAttribute('aria-description',next==='wave'?'Waving':'Typing')
 el.append(badge)
 return true
}
