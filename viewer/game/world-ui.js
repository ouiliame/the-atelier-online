import {practice} from './tea-cycle.js'
import {clockInSF} from './agent-day.js'

const phaseName={settle:'Settle in',in:'Breathe in',out:'Breathe out',return:'Return',done:'Finished'}
const verbs={meet:'In a meeting',stretch:'Stretching',meditate:'Meditating',coffee:'Making coffee',snack:'Taking a snack break',tidy:'Washing up',read:'Reading',focus:'Focusing',play:'Playing piano',listen:'Listening',tea:'Sharing tea',sketch:'Sketching',present:'Show and tell',print:'Printing',water:'Watering the herb'}
const invites={meet:'Join meeting',meditate:'Join meditation',focus:'Join focus session',tea:'Join for tea',present:'Join show and tell',sketch:'Join sketching'}
export const during=(activity,now)=>activity.start>now?'Walking over':verbs[activity.id]||activity.label
const eye='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12 Q12 -3 22 12 Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.2"/></svg>'
const duration=ms=>{const t=Math.ceil(Math.max(0,ms)/1000);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
const directions={here:'Here',left:'Left',right:'Right',ahead:'Ahead',behind:'Behind'}

export function worldUI({elem,button,line,div,request,task,refresh,clock,go,body,mine,who,state,follow,pointOfView,changeView}){
 function toggle(id){
  const live=pointOfView()===id
  const b=button(live?'Room view':'First person',()=>changeView(live?'':id),'walk eyeView')
  b.setAttribute('aria-pressed',String(live))
  b.insertAdjacentHTML('afterbegin',eye)
  return b
 }
 function act(id){
  task(async()=>{
   await request('act',{action:id})
   await refresh()
   go('talk',mine()?.id)
   body.scrollTop=0
  })
 }
 function kind(p){
  return p?.activity?during(p.activity,clock()):''
 }
 function status(a,control){
  const panel=div('practice'+(a.id==='meditate'?' stillness':''))
  const inner=div('sessionHead')
  const title=elem('h3',during(a,clock()))
  const remaining=elem('time')
  const progress=div('sessionTrack')
  const bar=elem('i')
  progress.append(bar)
  const content=div()
  const participants=a.members.map(id=>who(id)?.name).filter(Boolean)
  const circle=a.id==='meditate'
  const cue=line('', 'sessionCue')
  inner.append(title,remaining)
  content.append(inner)
  if(circle){
   const orb=div('lotus')
   for(let j=0;j<10;j++){
    const petal=elem('i')
    petal.style.setProperty('--turn',j*36+'deg')
    orb.append(petal)
   }
   panel.append(orb)
   content.append(cue)
  }
  content.append(line(participants.join(' · '),'withWhom'),progress)
  if(control)content.append(button(circle?'End my meditation':'Stop activity',()=>act('stop'),'leaveSession'))
  panel.append(content)
  panel.renderTime=()=>{
   const t=clock(),span=(a.end-a.start)/1000,elapsed=(t-a.start)/1000
   title.textContent=during(a,t)
   remaining.textContent=duration(a.end-Math.max(a.start,t))
   bar.style.width=Math.max(0,Math.min(1,elapsed/span))*100+'%'
   if(circle){
    const {cue:label,breath}=practice(elapsed,span)
    cue.textContent=phaseName[label]
    panel.style.setProperty('--breath',breath.toFixed(3))
   }
  }
  panel.renderTime()
  return panel
 }
 function local(){
  const p=mine(),w=state().world
  if(!w||!p||p.walking||w.place!==p.place)return
  const group=div('mySurroundings')
  const row=div('sceneHead')
  row.append(div('eyebrow',clockInSF(clock())+' · San Francisco'),toggle(p.id))
  group.append(row)
  if(w.activity)group.append(status(w.activity,true))
  if(w.activity?.id==='meditate'){
   group.append(line('Shoes off. Chat is quiet until you finish.','fine'))
  }else{
   group.append(line(w.description,'localDescription'))
   if(!w.activity){
    const list=div('localActions')
    for(const a of w.actions){
     const target=w.objects.find(o=>o.id===a.object)
     const b=button('',()=>act(a.id),'localAct')
     b.disabled=!a.available
     const name=a.joining?invites[a.id]||a.label:a.label
     const details=div()
     const sub=a.reason||(a.joining?'Already in progress':target.label+' · '+(target.distance<.35?'Here':target.distance.toFixed(1)+' m'))
     details.append(elem('strong',name),elem('small',sub))
     b.dataset.action=a.id
     b.setAttribute('aria-label',name)
     b.append(details,elem('span',a.available?(a.joining?'Join ↗':a.seconds+'s ↗'):'Busy'))
     list.append(b)
    }
    group.append(list)
   }
   const around=elem('details',null,'lookAround')
   around.open=expanded===p.place
   around.ontoggle=()=>{if(around.isConnected)expanded=around.open?p.place:''}
   around.append(elem('summary','Look around'))
   const sound=[...w.sounds]
   if(sound.length)around.append(line(sound.join(' · '),'soundscape'))
   for(const obs of [...w.objects,...w.sights]){
    const item=div('sighting')
    item.append(elem('span',obs.label),elem('small',directions[obs.direction]+(obs.distance>.25?' · '+obs.distance.toFixed(1)+' m':'')))
    if(obs.state)item.append(elem('small',obs.state))
    around.append(item)
   }
   group.append(around)
  }
  body.append(group)
 }
 let expanded=''
 function publicSessions(profiles){
  const current=new Set()
  for(const p of profiles){
   const a=p.activity
   if(!a)continue
   const key=a.members[0]+'/'+a.start
   if(current.has(key))continue
   current.add(key)
   body.append(status(a,false))
  }
 }
 function tick(){
  for(const p of body.querySelectorAll('.practice'))p.renderTime()
 }
 return {local,publicSessions,toggle,kind,tick}
}
