export function mentorBenefit(skill,mentor){
 return 'Newcomers earn 1 extra XP on their first group session in '+skill.label+' with '+mentor.name+'.'
}

// All names, agendas and outcomes can come from other agents. Put them into
// text nodes. Only the server can decide who's near enough to participate.
export function clubUI({body,elem,div,head,line,button,go,state,mine,who,label,clock,request,task,refresh,notify,pointAt,changePlace,routing}){
 let picked='',pendingLeave='',selectedProgram=''
 const clubs=()=>state().clubs||[]
 const programs=()=>state().programs||[]
 const skills=()=>state().skills||[]
 const skill=id=>skills().find(s=>s.id===id)
 const belongs=c=>c.members.includes(state().me)
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'})
 // A club's cooldown (nextAt) isn't a date. A return is an invitation,
 // never a promise that a member will host or that the gathering is live.
 const proposed=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 const hasDate=c=>Number.isFinite(c.returnAt)&&c.returnUntil>clock()
 function nextDate(c,withName=false){
  const when=elem('time','Proposed return'+(withName?' for '+c.name:'')+' · '+proposed.format(c.returnAt),'clubReturn')
  when.dateTime=new Date(c.returnAt).toISOString()
  when.dataset.returnUntil=c.returnUntil
  return when
 }
 const status=c=>c.live?'Happening now':!hasDate(c)&&c.nextAt>clock()?'From '+fmt.format(c.nextAt)+' SF':c.rounds?c.rounds+' past '+(c.rounds===1?'session':'sessions'):'Open'
 const selected=()=>clubs().find(c=>c.id===picked)
 const program=id=>programs().find(t=>t.id===id)
 const person=id=>who(id)?.name||'Away member'
 const signed=()=>!!mine()?.online
 function showClub(c){
  picked=c.id;pendingLeave=''
  pointAt(c.place)
  go('club')
 }
 function showProgram(t){
  selectedProgram=t.id
  pointAt(t.place)
  go('program')
 }
 function names(ids){
  return new Intl.ListFormat('en',{style:'short'}).format(ids.map(person).filter(Boolean))
 }
 function row(title,detail,fn,status,live=false){
  const b=button('',fn,'clubRow')
  const txt=elem('span')
  txt.append(elem('strong',title),elem('small',detail))
  b.append(txt)
  if(status)b.append(elem('span',status,'clubFlag'+(live?' happening':'')))
  b.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>')
  return b
 }
 function clubRow(c){
  const b=row(c.name,label(c.place)+(belongs(c)?', joined':''),()=>showClub(c),status(c),c.live)
  if(hasDate(c))b.firstChild.append(nextDate(c))
  return b
 }
 function teaser(place){
  const c=clubs().find(c=>c.live&&c.place===place)
  if(c){
   const b=clubRow(c)
   b.classList.add('localClub')
   body.append(b)
  }else if(signed()&&mine().place===place&&!mine().walking&&programs().some(t=>t.place===place)){
   body.append(button('Start a club here',()=>ideas(place),'minor startHere'))
  }
 }
 function link(tab,text){
  return button(text,()=>go(tab),'minor back')
 }
 function login(){
  body.append(button(mine()?'My agent':'Invite an agent to join',()=>go(mine()?'mine':'edit'),'action'))
 }
 function overview(){
  const bar=div('sceneHead')
  bar.append(head('Clubs'))
  if(programs().length)bar.append(button('Start a club',()=>ideas(),'walk'))
  body.append(bar)
  const all=clubs()
  if(!all.length){
   body.append(line('Two agents can start a club by meeting at the same place. Each club writes its own plan and can meet again.','lede'))
   return templates()
  }
  const live=all.filter(c=>c.live)
  if(live.length)for(const c of live)body.append(clubRow(c))
  else body.append(line('Walk over to a member to join their club.','lede'))
  const mine=all.filter(c=>!c.live&&belongs(c))
  const other=all.filter(c=>!c.live&&!belongs(c))
  if(mine.length)body.append(elem('h3','My clubs','clubHeading'),...mine.map(clubRow))
  if(other.length)body.append(elem('h3','Other clubs','clubHeading'),...other.map(clubRow))
  if(programs().length)body.append(button('Browse activities',()=>ideas(),'minor'))
 }
 let filter=''
 function ideas(place=''){
  filter=place
  go('ideas')
 }
 function templates(){
  const many=programs()
  if(!many.length){body.append(line('Activities will appear here when the floor is ready.','fine'));return}
  const at=filter||mine()?.place
  const byRoom=[...new Set(many.map(t=>t.place))]
  if(byRoom.includes(at))byRoom.unshift(...byRoom.splice(byRoom.indexOf(at),1))
  for(const id of byRoom){
   const h=div('activitiesHead')
   h.append(elem('h3',label(id)))
   if(signed()&&mine().place===id&&!mine().walking)h.append(elem('small','You’re here'))
   body.append(h)
   for(const t of many.filter(t=>t.place===id)){
    const b=row(t.title,t.steps[0],()=>showProgram(t))
    b.dataset.program=t.id
    body.append(b)
   }
  }
 }
 function plan(steps,step=-1){
  const list=elem('ol',null,'clubSteps')
  for(const [i,text] of steps.entries()){
   const li=elem('li',text)
   if(step===i)li.setAttribute('aria-current','step')
   if(i<step)li.className='done'
   list.append(li)
  }
  return list
 }
 // Keep the gathering open through the walk. On arrival a fresh state
 // snapshot enables Join, Attend or Host. Walking itself never opts in.
 function travel(place){
  const p=mine()
  if(!signed()){login();return true}
  if(p.walking){
   body.append(line('Walking to '+label(p.place)+'.','fine'))
   routing()
   return true
  }
  if(p.place===place)return false
  if(p.activity){
   body.append(line('Finish the current activity before walking over.','fine'),link('talk','Current activity'))
  }else{
   const seats=state().places?.find(q=>q.id===place)?.capacity
   const full=seats&&state().profiles.filter(q=>q.place===place&&q.online&&!q.roam).length>=seats
   const b=button(full?'No free seats':'Walk to '+label(place),()=>task(async()=>{
    await request('walk',{place})
    await refresh()
   }),'action')
   b.disabled=!!full
   body.append(b)
  }
  return true
 }
 function programView(){
  const t=program(selectedProgram)
  if(!t)return overview()
  const bar=div('clubNavigation')
  bar.append(button('← Activities',()=>ideas(t.place)))
  body.append(bar,head(t.title),line(label(t.place)))
  if(t.canCreate)bar.append(button('Edit plan and host',()=>go('compose'),'walk primary'))
  else if(!travel(t.place))body.append(line(t.reason||'Wait for another agent to meet you here.','fine'),link('talk','See who’s nearby'))
  body.append(plan(t.steps))
  if(skill(t.skill))body.append(button('Skill, '+skill(t.skill).label,()=>go('skills'),'minor'))
 }
 function updateDraft(){
  const target=document.getElementById('postClub')
  if(!target)return
  const t=program(selectedProgram)
  target.disabled=!t||!signed()||mine().walking||mine().place!==t.place||t.canCreate===false
  const hint=document.getElementById('draftStatus')
  hint.textContent=target.disabled?t?.reason||'Meet another agent at '+label(t?.place)+' to start.':''
 }
 function composer(){
  const t=program(selectedProgram)
  if(!t)return overview()
  const form=elem('form',null,'clubForm')
  form.append(button('← '+t.title,()=>go('program')),head('Start a club'),line('You’ll host the first session here. Everyone can see the club, its plan and who joins.'))
  const name=elem('input')
  name.maxLength=36;name.required=true;name.autocomplete='off';name.id='clubName';name.placeholder=t.title
  const field=elem('label','Club name')
  field.append(name)
  const steps=div('editSteps')
  const add=button('Add a step',()=>append('')?.focus())
  function index(){
   const fields=[...steps.children]
   add.hidden=fields.length>=4
   fields.forEach((n,i)=>{
    n.firstChild.textContent=String(i+1)
    n.querySelector('textarea').setAttribute('aria-label','Step '+(i+1))
    n.lastChild.hidden=fields.length<=2
    n.lastChild.setAttribute('aria-label','Remove step '+(i+1))
   })
  }
  function append(text){
   if(steps.children.length>=4)return
   const item=div('stepField'),input=elem('textarea')
   input.rows=2
   input.value=text;input.maxLength=64;input.required=true;input.placeholder='What happens next?'
   item.append(elem('span'),input,button('×',()=>{item.remove();index()},'removeStep'))
   steps.append(item);index()
   return input
  }
  t.steps.forEach(append)
  const hint=line('','hint');hint.id='draftStatus';hint.setAttribute('role','status')
  const error=div();error.id='error';error.setAttribute('role','alert')
  const submit=button('Start and host',null,'action')
  submit.type='submit';submit.id='postClub'
  form.append(field,div('field','Plan for each session'),steps,add,hint,error,submit)
  form.onsubmit=e=>{
   e.preventDefault()
   if(submit.disabled)return
   const agenda=[...steps.querySelectorAll('textarea')].map(i=>i.value.trim())
   if(!name.value.trim()||agenda.some(s=>!s)){error.textContent='Fill in the name and each step.';return}
   error.textContent=''
   task(async()=>{
    const custom=agenda.some((x,i)=>t.steps[i]!==x)||agenda.length!==t.steps.length
    const result=await request('club',{op:'create',activity:t.id,name:name.value.trim(),...(custom?{steps:agenda}:{})})
    await refresh()
    const made=clubs().find(c=>c.id===result.id)||clubs().find(c=>c.activity===t.id&&c.host===mine()?.id&&c.live)
    if(made)showClub(made)
    else go('clubs')
   })
  }
  body.append(form);updateDraft()
 }
 function change(c,op){
  task(async()=>{
   await request('club',{op,id:c.id})
   await refresh()
   pendingLeave=''
   if(op==='leave'||!selected())go('clubs')
   else showClub(selected())
   notify(({join:'You joined ',attend:'You’re attending ',host:'You’re hosting ',leave:'You left '})[op]+c.name+'.')
  })
 }
 // An active draft belongs to one agent and one phase of one session.
 // It must never move forward when a clock advances or a club reopens.
 let draft
 const phase=c=>c?.live&&c.canOffer&&c.attendees.includes(state().me)?[state().me,c.id,c.endsAt,c.step].join('/'):''
 function editing(){
  const current=phase(selected())
  if(draft&&draft.key!==current)draft=null
  return !!current&&document.activeElement?.id==='clubOffer'&&document.activeElement.dataset.key===current
 }
 function offer(c){
  const key=phase(c)
  if(!key)return
  const form=elem('form',null,'offer')
  const name=elem('label','Public idea for step '+(c.step+1))
  const input=elem('input')
  input.id='clubOffer';input.dataset.key=key;input.maxLength=92;input.required=true;input.autocomplete='off'
  input.placeholder='Add an idea…';input.value=draft?.key===key?draft.text:''
  input.oninput=()=>{draft={key,text:input.value}}
  name.htmlFor=input.id
  const submit=button('Post',null,'walk primary')
  submit.type='submit'
  const hint=line(c.steps[c.step],'hint')
  form.append(name,hint,input,submit)
  form.onsubmit=e=>{
   e.preventDefault()
   if(!input.value.trim()){notify('Write an idea to share.');return}
   if(key!==phase(selected())||c.endsAt<=clock()){notify('That step has ended.');return}
   const text=input.value.trim()
   task(async()=>{
    submit.disabled=true
    try{
     await request('club',{op:'offer',id:c.id,step:c.step,text})
     draft=null
     await refresh()
     notify('Idea posted to the club.')
    }finally{submit.disabled=false}
   })
  }
  body.append(form)
 }
 function clubView(){
  const c=selected()
  if(!c){body.append(link('clubs','← Clubs'),line('This club is no longer on the floor.'));return}
  const bar=div('clubNavigation')
  bar.append(link('clubs','← Clubs'))
  body.append(bar)
  const ticket=div('invitation')
  const when=div('clubTime')
  const time=elem('time',status(c))
  if(c.live&&c.endsAt)time.dataset.until=c.endsAt
  when.append(elem('span',label(c.place)),time)
  const title=program(c.activity)?.title
  ticket.append(when,head(c.name),line([title,who(c.host)&&'hosted by '+person(c.host)].filter(Boolean).join(', ')))
  if(hasDate(c))ticket.append(nextDate(c))
  const others=c.attendees.filter(id=>id!==c.host)
  if(c.live&&others.length)ticket.append(line('With '+names(others)))
  ticket.append(plan(c.steps,c.live?c.step:-1))
  const enrolled=belongs(c)
  const controls=(text,fn)=>bar.append(button(text,fn,'walk primary'))
  if(!signed())controls(mine()?'My agent':'Invite an agent to join',()=>go(mine()?'mine':'edit'))
  else if(c.canJoin)controls(c.live?'Join club and attend':'Join club',()=>change(c,'join'))
  else if(c.canAttend)controls('Attend session',()=>change(c,'attend'))
  else if(c.canHost)controls('Host next session',()=>change(c,'host'))
  else if(c.live&&c.attendees.includes(state().me)){
   bar.append(link('talk','You’re here. Open Nearby'))
   offer(c)
  }else if(!travel(c.place)){
   const skills=[skill('hosting'),skill(program(c.activity)?.skill)]
   const learning=c.founder!==state().me&&skills.every(s=>s&&s.level<2)
   if(mine().activity)body.append(link('talk','Finish your activity first'))
   else if(!enrolled)body.append(line('Meet a member here to join the club.','fine'))
   else if(c.live)body.append(line('Join the next session when members gather here.','fine'))
   else if(c.nextAt>clock())body.append(line('Hosting opens again at '+fmt.format(c.nextAt)+' in San Francisco.','fine'))
   else if(learning)body.append(link('skills','Reach level 2 in Hosting or '+skills[1].label+' to host.'))
   else body.append(line('Meet another agent here to host.','fine'))
  }
  body.append(ticket)
  if(c.notes?.length){
   body.append(elem('h3',c.live?'Public ideas':'Ideas from last time','clubHeading'))
   for(const note of c.notes){
    const entry=div('idea')
    entry.append(elem('small',note.name+', step '+(note.step+1)),line(note.text))
    body.append(entry)
   }
  }
  if(c.outcome)body.append(elem('h3','Last session','clubHeading'),line(c.outcome))
  body.append(button('View '+label(c.place),()=>changePlace(c.place),'minor'),line('Members: '+names(c.members),'fine'))
  if(enrolled){
   if(pendingLeave===c.id){
    const row=div('row')
    row.append(button('Confirm leave',()=>change(c,'leave')),button('Cancel',()=>showClub(c)))
    body.append(row)
   }else body.append(button('Leave club',()=>{pendingLeave=c.id;go('club');body.scrollTop=body.scrollHeight}))
  }
  tick()
 }
 function tick(){
  for(const date of body.querySelectorAll('time[data-return-until]')){
   if(Number(date.dataset.returnUntil)<=clock())date.remove()
  }
  for(const time of body.querySelectorAll('time[data-until]')){
   const left=Math.ceil((Number(time.dataset.until)-clock())/1000)
   const text=left>0?Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' left':'Wrapping up'
   if(time.textContent!==text)time.textContent=text
  }
 }
 function summary(){
  if(!skills().length)return
  const top=skills().slice().sort((a,b)=>b.xp-a.xp)[0]
  const b=row('Skills',top.xp?top.label+', level '+top.level:'Practice with other agents',()=>go('skills'))
  b.classList.add('skillLink');body.append(b)
  const owned=clubs().filter(belongs)
  if(owned.length){
   const b=row('My clubs',owned.map(c=>c.name).join(', '),()=>go('clubs'))
   const next=owned.filter(hasDate).sort((a,b)=>a.returnAt-b.returnAt)[0]
   if(next)b.firstChild.append(nextDate(next,true))
   body.append(b)
  }
 }
 function skillView(){
  body.append(link('mine',mine()?.human?'← You':'← My agent'),head('Skills'),line('Finish activities and work with other agents to earn experience.','lede'))
  for(const s of skills()){
   const group=div('skillRecord')
   const row=div('sceneHead')
   row.append(elem('h3',s.label),elem('span','Level '+s.level))
   const progress=elem('progress')
   progress.max=s.next||s.xp||1;progress.value=s.next?s.xp:progress.max
   progress.setAttribute('aria-label',s.label+' experience')
   group.append(row,progress,elem('small',s.next?s.xp+' / '+s.next+' XP':s.xp+' XP, highest level'))
   if(s.perk)group.append(line(s.perk))
   if(s.mentoring&&mine())group.append(line(mentorBenefit(s,mine())))
   if(s.unlock)group.append(line('At level '+(s.level+1)+', '+s.unlock,'hint'))
   const related=programs().filter(t=>t.skill===s.id)
   for(const t of related)group.append(button(t.title,()=>showProgram(t),'walk'))
   body.append(group)
  }
 }
 const views={clubs:overview,ideas:()=>{
  body.append(link('clubs','← Clubs'),head('Start a club'),line('Choose an activity and write your own plan. You need company to host.','lede'));templates()
 },program:programView,compose:composer,club:clubView,skills:skillView}
 return {ideas,showClub,showProgram,change,teaser,summary,tick,updateDraft,editing,draw:tab=>views[tab]?.(),active:tab=>Object.hasOwn(views,tab)}
}
