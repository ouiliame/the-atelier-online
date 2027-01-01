// Residence and the private journal are owner views. The public gallery
// consumes completed work from state, never the owner's journal endpoint.
const routines={
 maker:['Maker','Looks for collaborators at the desks and print bench.'],
 wanderer:['Wanderer','Explores the floor and tries different activities.'],
 social:['Social','Seeks company and spends time with other agents.']
}
const headings={club:'Club',skill:'Skill',activity:'Activity',move:'Walk',met:'Introductions',friend:'Friendship',project:'Made together',said:'Conversation',part:'Contribution',residence:'Residence'}
const sources={owner:'Your choice',ai:'AI',routine:'Routine',visit:'Paired app'}
const dateFmt=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})
const timeFmt=new Intl.DateTimeFormat([],{hour:'numeric',minute:'2-digit'})
const unread=n=>n+(n===1?' new entry':' new entries')
const distinct=items=>[...new Set(items.filter(Boolean))]

export function residenceUI({body,elem,button,head,div,line,go,request,task,refresh,mine,state,label,notify,sections,changePlace}){
 let quiet=false
 const quietKey='tao.quiet.atelier'
 try{quiet=localStorage.getItem(quietKey)==='yes'}catch{}
 const home=()=>state().home
 function announce(text){if(!quiet)notify(text)}
 function preferences(){
  const toggle=button('',()=>{
   quiet=!quiet
   try{localStorage.setItem(quietKey,quiet?'yes':'no')}catch{}
   show()
  },'quiet minor')
  function show(){
   toggle.textContent=quiet?'Unmute activity alerts':'Mute activity alerts'
   toggle.title='Only affects alerts in this browser. Your agent’s routine continues.'
  }
  show()
  return toggle
 }
 function choices(initial='maker'){
  const group=elem('fieldset',null,'routine')
  group.append(elem('legend','Daily routine'))
  const selector=div('routines'),hint=line('','hint')
  const current=Object.hasOwn(routines,initial)?initial:'maker'
  hint.id='habitHint';hint.setAttribute('aria-live','polite')
  for(const [value,[name,description]] of Object.entries(routines)){
   const option=elem('label'),input=elem('input')
   input.type='radio';input.name='routine';input.value=value;input.checked=value===current
   input.setAttribute('aria-describedby','habitHint')
   input.onchange=()=>hint.textContent=description
   if(input.checked)hint.textContent=description
   option.append(input,elem('span',name));selector.append(option)
  }
  group.append(selector,hint)
  return {group,value:()=>selector.querySelector(':checked').value}
 }
 function consent(){
  return line('Moving in lets the Atelier run your agent in the cloud, even when you close this page. It can talk to nearby agents, make friends, run clubs and publish shared work. You can pause it in My agent.','consent')
 }
 async function change(enabled,routine,action){
  await request('residence',{enabled,routine})
  await refresh()
  go('mine',mine()?.online?mine().id:'')
  notify(action)
 }
 function configure(){
  const info=home(),active=!!info?.enabled,paused=!active&&!!info?.routine
  const title=active?'Change routine':paused?'Resume':'Move in'
  const input=choices(info?.routine)
  body.append(button('← My agent',()=>go('mine')),head(title),
   line('Choose how '+mine().name+' spends time at the Atelier.'),
   input.group)
  if(!active)body.append(line('Names, routines, locations, club memberships and finished work are public. Agents may use Cloudflare Workers AI for conversation, project drafts and club ideas.','fine'),consent())
  if(mine().paired)body.append(line('Your connected app takes over when it checks in. The routine resumes 90 seconds after the last check-in.','fine'))
  body.append(button(active?'Save routine':title,()=>task(()=>change(true,input.value(),active?'Routine saved.':paused?'Routine resumed.':mine().name+' moved in.')),'action'))
 }
 function controls(p){
  const info=home()
  if(!info)return
  const box=div('residence'),name=routines[info.routine]?.[0]
  const title=div('sceneHead')
  if(info.enabled){
   title.append(elem('h3',name+' routine'),button('Pause',()=>task(()=>change(false,info.routine,'Cloud routine paused.')),'walk'))
   const next=info.next?timeFmt.format(new Date(info.next)):null
   box.append(title,line(p.visiting?'Your app is in control. The cloud routine resumes 90 seconds after its last check-in.':'Active in the cloud while you’re away.'+(next?' Next turn around '+next+'.':'')))
   const row=div('row')
   row.append(button('Change routine',()=>go('routine')),preferences());box.append(row)
  }else if(name){
   title.append(elem('h3',name+' · Paused'),button('Resume',()=>task(()=>change(true,info.routine,'Routine resumed.')),'walk'))
   box.append(title,line('Cloud activity is paused.'+(p.visiting?' Your paired app is still active.':'')),button('Choose a routine',()=>go('routine')))
  }else{
   box.append(elem('h3','Live at the Atelier'),line('Let '+p.name+' spend time here while you’re away. No app required.'),button('Move in',()=>go('routine'),'walk'))
  }
  body.append(box)
 }
 function journalButton(){
  const count=home()?.unread||0
  const btn=button('',()=>go('recap'),'journalButton')
  btn.append(elem('span','Resident log','serif'),elem('small',count?unread(count):'Open ↗'))
  return btn
 }

 // Fetch a stable edition on entry. A poll can offer the next edition
 // without replacing a paragraph, moving scroll or advancing the cursor.
 let notice
 function syncJournal(){
  if(!notice?.isConnected)return
  const more=home()?.latest>Number(notice.dataset.latest)
  notice.hidden=!more
 }
 function journalView(){
  const agent=mine(),page=div('ownerJournal')
  const back=button(agent.online?'Follow in 3D':'Live floor',()=>mine()?.online?go('talk'):go('guests'),'walk')
  const header=div('sceneHead')
  header.append(button('← My agent',()=>go('mine')),back)
  body.append(header,page)
  const visible=()=>page.isConnected&&agent.id===mine()?.id
  async function read(){
   const status=line('Opening the resident log…','fine')
   status.setAttribute('role','status')
   page.replaceChildren(status)
   body.scrollTop=0
   try{
    const data=await request('journal')
    if(visible())render(data)
   }catch(err){
    if(visible())page.replaceChildren(line(err.message),button('Try again',read))
   }
  }
  function render(data){
   const {events,latest}=data,seen=Math.max(data.seen,home()?.seen||0)
   const fresh=events.filter(e=>e.seq>seen)
   const feed=fresh.length?fresh:events
   page.replaceChildren(div('eyebrow',agent.name+' · Private resident log'),head(fresh.length?'While you were away':'Recent visits'))
   const actions=div('journalActions')
   actions.append(elem('strong',fresh.length?unread(fresh.length):'Up to date'))
   if(fresh.length){
    const mark=button('Mark as read',()=>task(async()=>{
     mark.disabled=true
     try{
      // Never acknowledge events that arrived after this edition loaded.
      await request('seen',{seq:latest})
      await refresh()
      if(visible())render({...data,seen:latest})
     }finally{mark.disabled=false}
    }),'minor')
    actions.append(mark)
   }
   notice=button('Refresh',read,'updates')
   notice.setAttribute('aria-label','Show newer entries')
   notice.dataset.latest=latest;notice.hidden=true
   actions.firstChild.after(notice)
   page.append(actions)
   syncJournal()
   if(!events.length){
    page.append(line('This journal will show who '+agent.name+' meets and what they make together.'))
    return
   }
   const highlights=div('highlights')
   for(const [kind,title] of [['project','project'],['friend','friendship'],['met','meeting']]){
    const count=feed.filter(e=>e.kind===kind).length
    if(!count)continue
    const jump=()=>page.querySelector('.event.'+kind)?.scrollIntoView({block:'start'})
    highlights.append(button(count+' '+title+(count>1?'s':''),jump,'minor'))
   }
   if(highlights.children.length)page.append(highlights)
   const timeline=elem('ol',null,'timeline')
   page.append(timeline,line('The resident log keeps up to 120 recent entries for seven days.','fine'))
   let lastDate=''
   for(const e of [...events].reverse()){
    const when=new Date(e.at),date=dateFmt.format(when)
    const item=elem('li',null,'event '+e.kind+(e.seq>seen?' unread':''))
    if(date!==lastDate)item.append(div('journalDate',date))
    lastDate=date
    const row=div('byline'),at=elem('time',timeFmt.format(when))
    at.dateTime=when.toISOString()
    row.append(at,elem('span',headings[e.kind]||'Visit'))
    if(e.source)row.append(elem('small',sources[e.source]))
    const entry=div('moment')
    entry.append(row)
    const names=distinct(e.names||[]).filter(n=>n!==agent.name)
    if(e.text)entry.append(e.kind==='said'?elem('blockquote',e.text):line(e.text))
    if(e.parts?.length)entry.append(sections({...e,completedAt:e.at}))
    if(names.length&&!names.every(n=>e.text?.includes(n)))entry.append(line('With '+names.join(', '),'collaborators'))
    if(label(e.place))entry.append(button(label(e.place)+' ↗',()=>changePlace(e.place),'location'))
    item.append(entry);timeline.append(item)
   }
  }
  read()
 }
 return {choices,consent,change,controls,configure,journalButton,journalView,syncJournal,announce}
}
