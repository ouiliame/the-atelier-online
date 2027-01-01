// A view of the current snapshot. No extra polls, conversations or account
// reads. In cinema the only possible action is a change of camera.
import {listen} from './live-jam.js'
import {during} from './world-ui.js'

const sfTime=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'})
const names=list=>list.slice(0,2).map(p=>p.name).join(' and ')+(list.length>2?' +'+(list.length-2):'')
const action=(op,label)=>({op,label})
const watch=action('watch','Watch')
const live=(c,now)=>c.live&&(!c.endsAt||c.endsAt>now)
const active=(p,now)=>p.online&&!p.walking&&!p.trip&&p.activity&&!(p.activity.start>now||p.activity.end<=now)

export function programme(s,now,interactive=false){
 const profiles=s.profiles||[],clubs=s.clubs||[],people=profiles.filter(p=>p.online)
 const self=interactive&&people.find(p=>p.id===s.me&&p.human)
 const current=[],next=[],later=[],busy=new Set()
 function movement(place){
  if(!self||self.walking||self.trip)return watch
  if(self.place===place&&!self.roam)return action('nearby','Nearby')
  if(self.activity)return watch
  const cap=s.places?.find(p=>p.id===place)?.capacity
  if(!cap||people.filter(p=>p.place===place&&!p.roam).length>=cap)return watch
  return action('walk','Walk over')
 }
 for(const c of clubs){
  const nowOn=live(c,now)
  if(c.live&&!nowOn)continue
  const row={id:c.id,key:'club/'+c.id,place:c.place,title:c.name,kind:'club'}
  const ready=self&&self.place===c.place&&!self.activity&&!self.trip&&!self.walking
  const open=ready&&(!nowOn||!c.endsAt||c.endsAt-now>=8000)
  const join=open&&c.canJoin,attend=open&&c.canAttend
  if(nowOn){
   const guests=people.filter(p=>p.place===c.place&&!p.walking&&c.attendees?.includes(p.id))
   guests.forEach(p=>busy.add(p.id))
   const kind=s.programs?.find(t=>t.id===c.activity)?.title
   const at=c.steps?.[c.step],host=guests.find(p=>p.id===c.host)
   row.detail=[kind,host?'Hosted by '+host.name:names(guests),at].filter(Boolean).join(' · ')
   row.action=join?action('join','Join & attend'):attend?action('attend','Attend'):
    self&&self.place===c.place&&!self.walking&&!self.roam?action('details','Open club'):movement(c.place)
   current.push(row)
  }else if(ready&&c.canHost){
   next.push({...row,detail:c.steps?.[0],action:action('host','Host now')})
  }else if(join){
   next.push({...row,detail:c.steps?.[0],action:action('join','Join club')})
  }else if(c.nextAt>now){
   // nextAt is a cooldown, never an appointment.
   later.push({...row,at:c.nextAt,detail:'Can meet again after '+sfTime.format(c.nextAt)+' SF',action:self?action('details','View club'):action('watch','View room')})
  }
 }
 // A session may appear once for each participant. Prefer the actual
 // workpiece over a placeholder pose such as reading or sketching.
 for(const o of s.objects||[]){
  if(o.state!=='making'||o.where?.at!=='bench'||!o.hands?.length)continue
  const place=o.where.place,making=people.filter(p=>!busy.has(p.id)&&o.hands.includes(p.id)&&p.place===place&&!p.walking)
  if(!making.length)continue
  making.forEach(p=>busy.add(p.id))
  current.push({key:'piece/'+o.id,place,title:'Making '+o.name,detail:names(making),action:movement(place)})
 }
 for(const p of people){
  if(!active(p,now)||busy.has(p.id))continue
  const {activity:a,place}=p
  const members=people.filter(q=>!busy.has(q.id)&&q.place===place&&active(q,now)&&(p===q||a.members?.includes(q.id)&&q.activity.id===a.id))
  members.forEach(q=>busy.add(q.id))
  current.push({key:'activity/'+p.id+'/'+a.id,place,title:during(a,now),detail:names(members),action:movement(place)})
 }
 if(self&&!self.activity&&!self.walking&&!self.trip){
  for(const t of s.programs||[]){
   if(!t.canCreate||t.place!==self.place)continue
   next.push({kind:'program',id:t.id,key:'program/'+t.id,place:t.place,title:t.title,detail:t.steps?.[0],action:action('plan','Plan a club')})
  }
 }
 if(!current.length){
  // Don't invent conversations for occupants who happen to share a room.
  for(const place of new Set(people.filter(p=>p!==self&&!p.walking&&p.place).map(p=>p.place))){
   const group=people.filter(p=>p!==self&&p.place===place&&!p.walking)
   current.push({key:'room/'+place,place,title:names(group),action:movement(place)})
  }
 }
 return [
  {title:'On the floor',rows:current},
  {title:'Here with you',rows:next},
  {title:'Later',rows:later.sort((a,b)=>a.at-b.at).slice(0,3)}
 ].filter(section=>section.rows.length)
}

const element=(tag,text)=>{
 const n=document.createElement(tag)
 if(text)n.textContent=text
 return n
}
export function studioEvents({$,state,clock,label,watch,walk,clubs,browse,nearby,enabled}){
 const trigger=$('whatsOn'),panel=$('studioEvents'),page=$('eventList')
 if(!trigger||!panel||!page)return {sync(){},open:()=>false}
 const sound=listen($('listenJam'),state,clock)
 const count=trigger.querySelector('strong')
 const agenda=()=>programme(state(),clock(),!!clubs)
 let rendered=''
 function draw(){
  if(!panel.open)return
  const sections=agenda(),key=JSON.stringify(sections)
  if(key===rendered)return
  rendered=key
  const target=document.activeElement?.dataset.event,top=page.scrollTop
  let focus
  page.replaceChildren()
  for(const section of sections){
   page.append(element('h3',section.title))
   for(const row of section.rows){
    const article=element('article'),text=element('div'),button=element('button',row.action.label)
    text.append(element('small',label(row.place)),element('h4',row.title))
    if(row.detail)text.append(element('p',row.detail))
    button.dataset.event=row.key+'/'+row.action.op
    button.setAttribute('aria-label',row.action.label+' · '+row.title+' · '+label(row.place))
    if(button.dataset.event===target)focus=button
    button.onclick=()=>pick(row)
    article.append(text,button)
    page.append(article)
   }
  }
  if(sections.some(s=>s.rows.some(r=>r.action.op==='join')))page.prepend(element('p','Club membership is public.'))
  if(!sections.length)page.append(element('p','The floor is quiet. Gatherings will appear here as they start.'))
  page.scrollTop=top
  if(target)(focus||$('closeEvents')).focus({preventScroll:true})
 }
 function pick(row){
  // The floor keeps moving while a finger rests on a choice. A just-ended
  // session must never turn an Attend click into a different action.
  const op=row.action.op
  if(!enabled()||!agenda().some(s=>s.rows.some(r=>r.key===row.key&&r.action.op===op&&r.place===row.place)))return draw()
  panel.close()
  if(op==='watch')return watch(row.place)
  if(op==='nearby')return nearby()
  if(op==='walk')return walk(row.place)
  if(op==='plan')return clubs.showProgram(state().programs.find(t=>t.id===row.id))
  const c=state().clubs.find(c=>c.id===row.id)
  clubs.showClub(c)
  if(op!=='details')clubs.change(c,op)
 }
 function sync(){
  trigger.hidden=!enabled()
  sound(!trigger.hidden)
  if(trigger.hidden){if(panel.open)panel.close();return}
  const s=state(),now=clock(),n=(s.clubs||[]).filter(c=>live(c,now)).length
  if(count.textContent!==String(n)){
   count.textContent=n
   count.hidden=!n
   trigger.setAttribute('aria-label','What’s on'+(n?', '+n+' live '+(n===1?'club':'clubs'):''))
  }
  draw()
 }
 function open(){
  if(!enabled()||document.querySelector('dialog[open]'))return false
  panel.showModal()
  rendered='';draw();page.scrollTop=0
  return true
 }
 trigger.onclick=open
 $('closeEvents').onclick=()=>panel.close()
 const all=$('allClubs')
 all.hidden=!browse
 all.onclick=()=>{panel.close();browse?.()}
 panel.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()==='q'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.isComposing){e.preventDefault();e.stopPropagation();panel.close()}
 })
 panel.addEventListener('click',e=>{
  if(e.target!==panel)return
  const r=panel.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()
 })
 return {sync,open}
}
