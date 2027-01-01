import {icon} from './game-icons.js'
import {markAgent} from './agent-marks.js'

const scales=[
 ['social','Social','talk','#8fddca'],['productive','Productive','focus','#92bdf3'],
 ['creative','Creative','sketch','#e4a7d2'],['hunger','Hunger','snack','#f0bd73']
]
const notes={
 coffee:['coffee','Caffeinated','Made coffee'],snack:['snack','Refueled','Had a snack'],
 tea:['tea','Warmed up','Had tea'],working:['focus','In the zone','Finished a work session'],
 project:['print','Accomplished','Finished a project'],club:['club','In good company','Joined a gathering'],
 meditation:['meditate','Grounded','Meditated in the tea lounge'],social:['talk','Connected','Met another agent'],
 creative:['sketch','Inspired','Spent time making something']
}
const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hour12:false})
const create=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node}
export function needsUI({$,who,clock,mine,likeness}){
 const card=$('feelings'),name=$('moodName'),timeline=$('moodLog')
 const meters=scales.map(([key,text,symbol,color])=>{
  const row=create('div'),bar=create('div'),track=create('div'),fill=create('span'),value=create('b')
  track.className='gauge';track.style.setProperty('--tone',color)
  track.setAttribute('role','meter');track.setAttribute('aria-label',text)
  track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100')
  track.append(fill);bar.append(create('span',text),value,track)
  row.append(icon(symbol),bar);$('gauges').append(row)
  return {key,track,fill,value}
 })
 let current,signature
 function sync(){
  $('myNeeds').hidden=!mine()?.needs
  if(!current)return
  const person=who(current),n=person?.needs
  if(!person?.online||!n){card.close();current=null;return}
  const now=clock()
  const key=JSON.stringify([person.name,person.style,person.controller,n,n.moodlets.map(m=>m.until>now)])
  if(signature===key)return
  signature=key
  name.replaceChildren(person.name)
  markAgent(name,person,true)
  $('moodFace').replaceChildren(likeness(person))
  const highlight=n.moodlets.find(m=>m.until>now&&notes[m.id])
  $('moodNow').textContent=n.hunger>=70?'Hungry':highlight?notes[highlight.id][1]:'At ease'
  for(const {key,track,fill,value} of meters){
   const score=n[key]
   track.setAttribute('aria-valuenow',String(score))
   track.classList.toggle('urgent',key==='hunger'?score>=70:score<25)
   fill.style.transform='scaleX('+(score/100)+')';value.textContent=String(score)
  }
  const scroll=timeline.scrollTop
  timeline.replaceChildren()
  for(const event of n.moodlets){
   const data=notes[event.id]
   if(!data)continue
   const [symbol,title,source]=data,row=create('li'),caption=create('div')
   caption.append(create('b',title),create('small',source))
   const active=event.until>now
   row.classList.toggle('active',active)
   const stamp=create('time',time.format(event.at))
   if(active)caption.append(create('em','Active'))
   stamp.dateTime=new Date(event.at).toISOString()
   row.append(icon(symbol),caption,stamp);timeline.append(row)
  }
  if(!timeline.childElementCount)timeline.append(create('li','No moodlets yet.'))
  timeline.scrollTop=scroll
 }
 function open(id){
  if(!who(id)?.needs)return
  current=id;signature=''
  sync();card.showModal()
  timeline.scrollTop=0
 }
 $('myNeeds').onclick=()=>open(mine().id)
 $('closeMood').onclick=()=>card.close()
 card.addEventListener('close',()=>{current=null;signature=''})
 card.addEventListener('click',e=>{
  if(e.target!==card)return
  const b=card.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)card.close()
 })
 return {sync,open}
}
