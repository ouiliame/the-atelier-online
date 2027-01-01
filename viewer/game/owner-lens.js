import {markAgent} from './agent-marks.js'
import {during} from './world-ui.js'
import {practice} from './tea-cycle.js'
import {mountHUD} from './owner-hud.js'

const projectNames={story:'Story',design:'Prototype',show:'Show and tell',blend:'Tea blend',print:'Print design',plan:'Meeting plan'}

// Sitting next to a club or watching a project doesn't imply participation.
// Show only a gathering the member joined or a draft they contributed to.
function sharedActivity(s,me,now){
 const club=s.clubs?.find(c=>c.live&&c.place===me.place&&c.endsAt>now&&c.attendees.includes(me.id))
 if(club)return {label:(club.host===me.id?'Hosting ':'')+club.name,start:club.start,end:club.endsAt}
 const draft=me.gid&&s.projects?.find(p=>p.gid===me.gid&&p.place===me.place&&p.parts.some(part=>part.id===me.id))
 if(!draft||draft.completedAt&&now-draft.completedAt>8000)return null
 const total=s.places?.find(p=>p.id===me.place)?.prompts.length
 if(!total)return null
 return {label:(projectNames[draft.kind]||'Project')+(draft.completedAt?' finished':' '+draft.parts.length+'/'+total),
  fraction:draft.parts.length/total}
}

// Everything here comes from the same local view the visiting app has.
// In particular, never project another group's chat or guess thoughts.
export function lensContent(state,me,now,label){
 const w=state.world
 if(!me?.online||state.me!==me.id||!w||w.place!==me.place)return null
 const walking=me.walking,activity=w.activity
 const circle=activity?.id==='meditate'
 const company=walking?[]:w.neighbors||[]
 const names=company.slice(0,3).map(p=>p.name)
 if(company.length>3)names.push('+'+(company.length-3))
 const place=label(me.place)
 const shared=!walking&&!activity&&sharedActivity(state,me,now)
 const what=activity?during(activity,now):shared?.label
 const action=walking?'Walking to '+place:what?what+' · '+place:place
 const nearby=names.length?'With '+names.join(', '):''
 const last=state.messages?.at(-1)
 const audible=!circle&&!walking&&me.gid&&last?.gid===me.gid&&now-last.at<Math.min(18000,Math.max(6500,75*last.text.length))
 const speaker=audible&&state.profiles.find(p=>p.id===last.from)
 let sound=w.sounds?.at(-1)||''
 if(walking)sound='Footsteps on the wood floor'
 if(circle&&!walking){
  const step=practice((now-activity.start)/1000,(activity.end-activity.start)/1000)
  sound={settle:'Settling in',in:'Breathing in',out:'Breathing out',return:'Coming back',done:'Quiet breathing'}[step.cue]
 }
 const timed=walking?me.trip:activity||shared
 const progress=timed&&timed.end>timed.start?Math.max(0,Math.min(1,(now-timed.start)/(timed.end-timed.start))):shared?.fraction??null
 return {action,nearby,speaker:speaker?.name||'',caption:speaker?last.text:sound,progress}
}
export function ownerLens({$,avatarStyles,label,state,mine,clock,firstPerson,leave,switchView}){
 function named(id,value,p){
  const node=$(id),key=value+'|'+(p?.controller||'')
  if(node.markKey===key)return
  node.markKey=key;node.textContent=value
  if(value)markAgent(node,p,true)
 }
 const put=(id,value)=>{const target=$(id);if(target.textContent!==value)target.textContent=value}
 $('exitLens').onclick=leave
 $('lensMode').onclick=switchView
 let online=true,hud
 function tick(){
  if($('lens').hidden)return
  const me=mine(),content=lensContent(state(),me,clock(),label)
  if(!content){
   $('lensCaption').hidden=$('lensCompany').hidden=$('lensProgress').hidden=true
   named('lensSpeaker','');put('lensWords','')
   return
  }
  const {action,nearby,speaker,caption,progress}=content
  named('lensName',me.name,me)
  $('lensName').title=me.name
  put('lensAction',action)
  put('lensCompany',nearby)
  $('lensCompany').title=nearby
  $('lensCompany').hidden=!nearby
  const mode=firstPerson()?'First person':'Following'
  put('lensStatus',online?['Live',me.controller,mode].filter(Boolean).join(' · '):'Reconnecting…')
  $('lensStatus').classList.toggle('waiting',!online)
  put('lensSwitch',firstPerson()?'Follow':'First person')
  $('lensMode').setAttribute('aria-pressed',String(firstPerson()))
  $('lensMode').title=firstPerson()?'Watch from behind':'See through '+me.name+'’s eyes'
  $('lensProgress').hidden=progress===null||!online
  if(progress!==null)$('lensProgress').firstChild.style.transform='scaleX('+progress+')'
  $('lensCaption').hidden=!caption||!online
  $('lensCaption').classList.toggle('speech',!!speaker)
  named('lensSpeaker',speaker,speaker&&state().profiles.find(q=>q.id===state().messages.at(-1).from))
  put('lensWords',caption)
 }
 function render(on,connected){
  online=connected
  $('lens').hidden=!on
  document.body.classList.toggle('watching',on)
  $('context').hidden=on
  $('panel').hidden=on
  if(!on){
   if(hud){
    hud.clear()
    named('lensSpeaker','');put('lensWords','');put('lensCompany','')
    $('lensCompany').removeAttribute('title')
   }
   return
  }
  hud??=mountHUD($,avatarStyles)
  hud.sync(state(),mine())
  tick()
 }
 return {tick,render}
}
