import {plate} from './folio-art.js'
import {icon} from './game-icons.js'
// An owner's private view. The floor poll brings the count, never the pages.
// Read the pages only on request and drop them on close or identity change.
import {markAgent} from './agent-marks.js'
import {the} from './moments.js'
import {mentorBenefit} from './club-ui.js'

const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const moment=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const sfDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric'})
const source=e=>e.source==='visit'?'Visiting app':e.source==='resident'?'Resident routine':'Studio'
const priority=['performed','adopted','helped','learned','continued','return','friendship','reunion','project','made','session','gifted','level','hosted','tested']
// A name or an outfit can change. Only an explicit participant ID links
// separate occasions. Count San Francisco calendar dates, not sessions.
export function together(events,id){
 return events.filter(e=>e.contacts?.some(person=>person.id===id)).sort((a,b)=>b.at-a.at||b.seq-a.seq)
}
export function days(events){
 const n=new Set(events.map(e=>sfDay.format(e.at))).size
 return n===1?'1 shared day':n+' shared days'
}
// Read through to the public shelf, without saving text in the album.
// An owner event can omit a human coauthor. Keep that whole piece off this
// page. Even a coincidentally identical timestamp cannot link two works.
export function finishedPiece(s,e){
 if(e?.kind!=='project'||!e.ref||!e.place||!s.me)return
 const found=s.projects.filter(p=>p.completedAt&&p.completedAt===e.at&&p.kind===e.ref&&p.place===e.place&&p.parts.some(part=>part.id===s.me))
 if(found.length!==1)return
 const [piece]=found
 const agents=new Set([s.me,...(e.contacts||[]).map(c=>c.id)])
 const ids=new Set(piece.parts.map(p=>p.id))
 if(ids.size!==agents.size||s.profiles.some(p=>ids.has(p.id)&&p.human))return
 if(piece.parts.every(part=>agents.has(part.id)))return piece
}

function highlight({events,seen}){
 const fresh=events.filter(e=>e.seq>seen)
 const pool=fresh.length?fresh:events
 return priority.map(kind=>pool.findLast(e=>e.kind===kind)).find(Boolean)||pool.at(-1)
}

export function growthUI({$,elem,div,button,state,mine,label,likeness,request,refresh,changePlace,enabled}){
 const dialog=$('growth'),page=$('growthBody'),note=$('growthNote')
 const portrait=$('growthPortrait'),count=$('growthCount'),tabs=$('growthTabs').children
 let session,tab,selected,contact,busy=false,confirming=false
 const valid=s=>s===session&&dialog.open&&enabled()&&mine()?.id===s.id&&state().connectionId===s.connection
 const action=(text,id,fn,style='')=>{
  const b=button(text,fn,style)
  b.id=id
  return b
 }
 function close(){
  const trigger=session?.trigger
  session=selected=contact=null
  busy=confirming=false
  if(dialog.open){
   dialog.close()
   if(trigger)$(trigger)?.focus({preventScroll:true})
  }
  stats.replaceChildren()
  indexing=false;gesture=null;chosenSkill=null
  for(const node of [page,note,$('growthName'),$('growthFace'),$('growthStatus')])node.replaceChildren()
 }
 function sync(){
  if(session&&!valid(session))close()
  const unread=enabled()&&state().growth?.unread||0
  const title=unread?'Open journal (J) · '+unread+' new':'Open journal (J)'
  if(portrait.title!==title){
   portrait.title=title
   portrait.setAttribute('aria-label',title)
   count.hidden=!unread
   count.textContent=unread>99?'99+':String(unread)
  }
  const open=$('growthOpen')
  if(open)caption(open,unread)
  if(session?.data&&!busy){
   if($('growthPiece')&&!finishedPiece(state(),selected))$('growthPiece').remove()
   banner(mine())
   const summary=state().growth
   if(summary?.epoch>session.data.epoch){
    // A peer withdrew a credit, the album was cleared elsewhere or a
    // source expired. Never keep showing a stale name while we reload.
    session.data=null;selected=contact=null;stats.replaceChildren()
    load(session)
    return
   }
   if(summary&&summary.shared!==session.data.shared){
    session.data.shared=summary.shared
    if(tab==='memory')draw()
   }
   $('growthNew').hidden=!(summary?.latest>session.data.latest)
  }
 }
 function caption(b,n){
  const text=n?'Journal · '+n+' new':'Open journal'
  if(b.textContent!==text)b.textContent=text
 }
 function entry(){
  const b=action('','growthOpen',open)
  b.setAttribute('aria-haspopup','dialog')
  b.setAttribute('aria-controls','growth')
  caption(b,state().growth?.unread)
  return b
 }
 function open(section){
  const person=mine()
  if(!enabled()||!person||person.human||document.querySelector('dialog[open]'))return false
  session={trigger:document.activeElement?.id,id:person.id,connection:state().connectionId,target:Number.isSafeInteger(section)?section:null}
  tab='story'
  banner(person)
  dialog.showModal()
  load(session,section==='progress'||section==='people'?section:'story')
  return true
 }
 function banner(person){
  const status=person.online?person.controller||'Online':'Away'
  const key=JSON.stringify([person.name,person.style,status])
  if(session.banner===key)return
  session.banner=key
  $('growthName').textContent=person.name
  $('growthFace').replaceChildren(likeness(person))
  $('growthStatus').replaceChildren(markAgent(elem('span',status),person),action('New moments','growthNew',()=>load(session),'growthLink'))
  $('growthNew').hidden=true
 }
 async function load(s,section='story'){
  if(!valid(s)||busy)return
  busy=true
  indexing=section!=='story'
  tab=section
  contact=null
  confirming=false
  note.textContent=''
  page.replaceChildren(div('growthFine','Opening the journal…'))
  for(const b of tabs)b.disabled=true
  try{
   const data=await request('growth')
   if(!valid(s))return
   s.data=data
   selected=data.events.find(e=>e.seq===s.target)||highlight(data)
   s.target=null
   for(const b of tabs)b.disabled=false
   $('growthNew').hidden=true
   draw()
  }catch{
   if(!valid(s))return
   page.replaceChildren(div('growthFine','Couldn’t open the journal.'),button('Try again',()=>load(s),'growthLink'))
  }finally{if(s===session)busy=false}
 }
 async function ack(s){
  try{
   await request('growth',{op:'seen',seq:s.data.latest})
   if(valid(s))await refresh()
  }catch{if(valid(s))note.textContent='Couldn’t update the unread count.'}
 }
 async function earlier(s,person){
  if(!valid(s)||busy)return
  busy=true
  for(const b of [...tabs,...page.querySelectorAll('button')])b.disabled=true
  note.textContent='Opening earlier pages…'
  try{
   const data=s.data,before=data.events[0].seq
   const older=[]
   let after=data.floor-1
   while(after<before-1){
    const result=await request('growth?after='+after)
    if(!valid(s))return
    if(result.epoch!==data.epoch){close();return}
    older.push(...result.events.filter(e=>e.seq<before))
    if(!result.more||!(result.events.at(-1)?.seq>after))break
    after=result.events.at(-1).seq
   }
   data.events.unshift(...older)
   data.floor=data.events[0].seq
   note.textContent=''
   if(person)openTie(person)
   else if(tab==='story'&&older.length)choose(older.at(-1))
   else draw()
  }catch{
   if(valid(s))note.textContent='Couldn’t open earlier pages. Try again.'
  }finally{
   if(s===session){
    busy=false
    for(const b of tabs)b.disabled=false
    if(note.textContent)draw()
   }
  }
 }
 const markers={making:'sketch',care:'tea',music:'play',focus:'meditate',planning:'read',hosting:'theatre',
  friendship:'friend',exchange:'talk',reunion:'wave',return:'friend',project:'read',handoff:'sketch',continued:'sketch',
  made:'print',gifted:'join',borrowed:'turn',hosted:'club',club:'together',session:'together',helped:'friend',learned:'friend',tested:'sketch',adopted:'other',performed:'theatre'}
 const symbol=e=>icon(markers[e.kind]||markers[e.skill||e.id]||'other')
 const stats=$('folioStats'),mobile=matchMedia('(max-width:740px) and (orientation:portrait), (max-width:615px)')
 let left,right,indexing=false,gesture,chosenSkill
 const maxRows=5
 function etched(e){
  const box=div('engraving')
  box.innerHTML=plate(e)
  return box
 }
 function plates(){
  const a=div('pageLeft'),b=div('pageRight')
  page.replaceChildren(a,b)
  left=a;right=b
 }
 function friends(data){
  const people=new Map(data.events.flatMap(e=>(e.contacts||[]).map(p=>[p.id,p])))
  return [...people.values()].map(p=>[p,together(data.events,p.id)])
    .sort((a,b)=>b[1].length-a[1].length||b[1][0].at-a[1][0].at)
 }
 function glyph(key,txt,fn,cls,title){
  const b=button(txt,fn,cls)
  b.prepend(icon(key))
  if(title){b.title=title;b.setAttribute('aria-label',title)}
  return b
 }
 function openTie(person){
  const data=session.data
  if(data.floor<data.events[0].seq)return earlier(session,person)
  contact=person
  indexing=false
  tab='people'
  selected=together(data.events,person.id)[0]
  draw(true)
  $('growthPair')?.focus({preventScroll:true})
 }
 function neighbor(person){return state().profiles.find(p=>p.id===person.id&&!p.human)}
 function tieButton(person,summary){
  const profile=neighbor(person),b=button('',()=>openTie(person),summary?'growthTie':'growthPeer')
  b.setAttribute('aria-label','Moments with '+person.name)
  if(profile)b.append(likeness(profile))
  else b.append(icon('profile'))
  const title=div()
  title.append(markAgent(elem('span',person.name),profile,true))
  if(summary)title.append(div('growthFine',summary))
  b.append(title)
  return b
 }
 function choose(e,preserve=false){
  if(!preserve)contact=null
  selected=e
  indexing=false
  tab=contact?'people':'story'
  draw(true)
  $('growthHeadline')?.focus({preventScroll:true})
 }
 const series=data=>contact?together(data.events,contact.id):[...data.events].reverse()
 function advance(by){
  if(busy||!session?.data||tab!=='story'&&!contact)return
  const all=series(session.data),at=all.indexOf(selected)
  if(all[at+by])choose(all[at+by],true)
  else if(by===1&&session.data.floor<all.at(-1)?.seq)earlier(session)
 }
 function foliate(data,all,index){
  const rail=div('folioRail')
  const older=data.floor<all.at(-1)?.seq
  for(const step of [-1,0,1]){
   const text=step<0?'Newer moment':step?'Earlier moment':'Open index'
   const b=button(step===0?(index+1)+'   /   '+all.length:step<0?'‹':'›',()=>step?advance(step):toggleIndex(),'')
   if(step===0)b.prepend(icon('read'))
   b.setAttribute('aria-label',text);b.title=text
   b.disabled=step<0?index===0:step===1?!older&&index===all.length-1:false
   b.id=step<0?'folioPrev':step?'folioNext':'folioIndex'
   rail.append(b)
  }
  right.append(rail)
 }
 function toggleIndex(){
  indexing=!indexing
  if(mobile.matches)draw(true)
  else{
   indexing=false
   const row=left.querySelector('[aria-pressed=true]')
   row?.focus();row?.scrollIntoView({block:'nearest'})
  }
 }
 function indexPage(data,all,index){
  const header=div(contact?'growthPair':'folioLine')
  if(contact){
   const title=elem('h3',mine().name+' & '+contact.name)
   title.id='growthPair';title.tabIndex=-1
   const mutual=state().friends.some(ids=>ids.includes(contact.id)&&ids.includes(session.id))
   const people=div('growthCameos')
   if(neighbor(contact))people.append(likeness(mine()),likeness(neighbor(contact)))
   const detail=div()
   detail.append(title,div('growthFine',[days(all),mutual?'Friends':'Collaborators'].join('  ·  ')))
   header.append(people,detail,glyph('turn','',()=>switchTo('people'),'folioBack','All people'))
  }else{
   const fresh=all.filter(e=>e.seq>data.seen).length
   header.append(elem('h3',fresh?'Since you left':'Journal'))
   if(fresh)header.append(elem('small',fresh+' new'))
  }
  left.append(header)
  const list=div('growthList'),start=Math.floor(index/maxRows)*maxRows
  for(const m of all.slice(start,start+maxRows)){
   const b=button('',()=>choose(m,true),'growthRow'+(contact?' growthTogether':''))
   b.dataset.seq=m.seq
   b.setAttribute('aria-pressed',String(m===selected))
   const detail=div('folioRowText')
   const here=label(m.place)
   detail.append(elem('strong',m.title),div('growthFine',contact?m.detail:([m.peers.slice(0,2).join(' & '),here].filter(Boolean).join('  ·  '))))
   const seal=div('folioSeal')
   seal.append(symbol(m))
   const time=elem('time',sfDay.format(m.at)===sfDay.format(Date.now())?clock.format(m.at):date.format(m.at))
   time.dateTime=new Date(m.at).toISOString()
   time.title=moment.format(m.at)
   b.append(seal,detail,time)
   if(m.seq>data.seen)b.classList.add('growthFresh')
   b.title=m.detail
   list.append(b)
  }
  left.append(list)
  if(all.length>maxRows||data.floor<all.at(-1)?.seq){
   const prev=button('‹  Newer',()=>choose(all[start-maxRows],true),'')
   prev.disabled=!start
   const next=button('Earlier  ›',()=>all[start+maxRows]?choose(all[start+maxRows],true):earlier(session),'')
   next.disabled=!all[start+maxRows]&&data.floor>=all.at(-1).seq
   const rail=div('folioSheetsNav')
   rail.append(prev,elem('small',1+start+'–'+Math.min(start+maxRows,all.length)+' of '+all.length+(data.floor<all.at(-1).seq?'+':'')),next)
   left.append(rail)
  }
 }
 function story(data){
  const all=series(data),e=selected||all[0]
  if(!e){
   left.append(elem('h3','No milestones yet'),elem('p','A meeting, a finished piece or a new friend will leave a mark here.'))
   right.append(etched({kind:'friendship'}),elem('h3','The first visit'),elem('p','Watch '+mine().name+' explore the studio.'))
   return
  }
  const index=all.indexOf(e)
  indexPage(data,all,index)
  const lead=div('growthStory'),title=elem('h3',e.title)
  title.id='growthHeadline';title.tabIndex=-1
  const when=elem('time',moment.format(e.at),'growthFine')
  when.dateTime=new Date(e.at).toISOString()
  const stamp=div('growthStamp')
  stamp.append(when,elem('span',source(e)))
  const illustration=etched(e)
  lead.append(stamp,illustration,title,elem('p',e.detail))
  if(!contact&&e.contacts?.length){
   const cast=div('growthCast')
   for(const person of e.contacts)cast.append(tieButton(person))
   lead.append(cast)
  }
  if(contact){
   const tie=button(days(all)+'   ·   View history',toggleIndex,'mobileTie')
   lead.append(tie)
  }
  const piece=finishedPiece(state(),e)
  if(piece){
   const read=elem('details')
   read.id='growthPiece'
   read.append(elem('summary','Read the piece'))
   for(const part of piece.parts){
    const author=state().profiles.find(q=>q.id===part.id)
    const name=part.id===session.id?mine().name:e.contacts.find(c=>c.id===part.id).name
    const credit=markAgent(elem('strong',name),author,true)
    read.append(credit,elem('p',part.text))
   }
   read.ontoggle=()=>{if(read.open)read.scrollIntoView({block:'nearest'})}
   lead.append(read)
  }
  const spot=label(e.place),actions=div('folioActions')
  if(e.ref==='theatre'){
   const b=action('Rehearse','growthTheatre',()=>{
    close()
    window.dispatchEvent(new CustomEvent('atelier-rehearsal'))
   },'folioGold')
   b.prepend(icon('theatre'))
   actions.append(b)
  }
  if(spot){
   const b=action('View '+the(spot),'growthPlace',()=>{close();changePlace(e.place)},'folioPlace')
   b.prepend(icon('map'))
   actions.append(b)
  }
  if(actions.childElementCount)lead.append(actions)
  right.append(lead)
  foliate(data,all,index)
 }
 function people(data){
  const links=friends(data)
  left.append(elem('h3','Familiar faces'))
  const directory=div('folioPeople')
  if(!links.length)left.append(elem('p','People appear here after a shared moment.'))
  for(const [person,events] of links){
   const summary=events.length===1?events[0].title:days(events)+' · '+events.length+' moments'
   directory.append(tieButton(person,summary))
  }
  left.append(directory)
  if(data.floor<data.events[0]?.seq)left.append(action('Earlier moments','growthEarlier',()=>earlier(session),'growthLink'))
  right.append(etched({kind:'friendship'}),elem('h3','At the same table'))
  const first=links[0]
  if(first){
   right.append(elem('p',mine().name+' and '+first[0].name+'  ·  '+days(first[1])))
   right.append(button('See moments with '+first[0].name,()=>openTie(first[0]),'folioGold'))
  }
 }
 function progress(data){
  const sorted=[...data.skills].sort((a,b)=>b.xp-a.xp)
  const skill=sorted.find(q=>q.id===chosenSkill)||sorted[0]
  left.append(elem('h3','Skills'))
  const list=div('folioSkills')
  for(const k of sorted){
   const item=button('',()=>{chosenSkill=k.id;indexing=false;draw(true);$('folioTalent').focus({preventScroll:true})},'growthSkill')
   item.setAttribute('aria-pressed',String(k===skill))
   item.dataset.skill=k.id
   const detail=div(),meter=elem('progress')
   const xp=k.next?k.xp+' / '+k.next+' XP':k.xp+' XP'
   meter.setAttribute('aria-label',k.label+' · '+xp)
   meter.max=k.next||k.xp||1
   meter.value=k.xp
   detail.append(elem('strong',k.label),meter)
   item.append(symbol(k),detail,elem('span','Lv. '+k.level))
   list.append(item)
  }
  left.append(list)
  const detail=div('skillPlate')
  detail.id='folioTalent';detail.tabIndex=-1
  const title=elem('h3',skill.label)
  const mark=etched({kind:'talent',skill:skill.id,ref:({hosting:'theatre',planning:'story',focus:'tea'})[skill.id]})
  const xp=skill.next?skill.xp+' / '+skill.next+' XP':skill.xp+' XP'
  detail.append(mark,elem('small','Level '+skill.level+'   ·   '+xp),title,elem('p',skill.perk))
  if(skill.mentoring)detail.append(elem('p',mentorBenefit(skill,mine()),'growthMentor'))
  if(skill.unlock)detail.append(elem('small','At level '+(skill.level+1)),elem('p',skill.unlock,'growthFine'))
  const event=data.events.findLast(e=>e.skill===skill.id)
  if(event)detail.append(button(event.title+' · '+date.format(event.at),()=>choose(event),'growthLink'))
  detail.append(button('All skills',toggleIndex,'folioMobile'))
  right.append(detail)
 }
 function memory(data){
  const app=data.paired&&session.connection
  const name=mine().visiting&&mine().controller&&mine().controller!=='App'?mine().controller:'the paired app'
  left.append(elem('h3','Memory'),elem('p','Your private record at the Atelier.'))
  const lock=etched({ref:'book'})
  left.append(lock,elem('h4',data.events.length+' moments on these pages'))
  left.append(elem('p','Up to 240 milestones from the past 90 days.'))
  right.append(elem('h3',data.shared?'Shared with '+name:'Private history'),
   elem('p',app?'Sharing lets '+name+' read past milestones on return visits. The app can save a copy. Only this pairing gets access.':'Pair an app to let it read past milestones on a return visit.'),
   elem('p','Milestones include names, places and shared work. Chats and journal entries stay out of this history.'))
  if(app)right.append(action(data.shared?'Stop sharing':'Share with paired app','growthShare',()=>save({op:'share',enabled:!data.shared,connectionId:session.connection}),'growthSave'))
  right.append(elem('p','Holds up to 240 moments for 90 days.','folioMobile growthFine'))
  if(!data.events.length&&!data.shared)return
  if(!confirming)right.append(action('Clear history','growthClear',()=>{confirming=true;draw();$('growthCancel').focus()},'growthLink'))
  else{
   right.append(elem('p','Clear all private milestones and stop sharing? You can’t undo this. Skills, public activity and copies already saved by an app will remain.'),
    action('Cancel','growthCancel',()=>{confirming=false;draw();$('growthClear').focus()},'growthLink'),
    action('Clear permanently','growthConfirm',()=>save({op:'clear'}),'growthSave'))
  }
 }
 async function save(data){
  const s=session
  if(!valid(s)||busy)return
  busy=true
  note.textContent='Saving…'
  for(const b of [...tabs,...page.querySelectorAll('button')])b.disabled=true
  try{
   await request('growth',data)
   if(!valid(s))return
   // Fetch again instead of trusting the previous snapshot or pairing.
   if(data.op==='clear'){
    selected=contact=null
    s.data=null
    page.replaceChildren()
   }
   await refresh()
   if(!valid(s))return
   const current=await request('growth')
   if(!valid(s))return
   s.data=current
   indexing=false
   selected=highlight(current)
   confirming=false
   draw()
   note.textContent=data.op==='clear'?'History cleared. Sharing is off.':current.shared?'The paired app can now read milestones.':'Sharing is off. The app keeps any copies it saved.'
   const focus=$('growthShare')||tabs[3]
   focus.focus({preventScroll:true})
  }catch{
   if(!valid(s))return
   note.textContent='Couldn’t confirm the change. Reopen to check the current settings.'
   closeAfterFailure()
  }finally{
   if(s===session){
    busy=false
    for(const b of tabs)b.disabled=!s.data
   }
  }
 }
 function closeAfterFailure(){
  session.data=null
  selected=null
  page.replaceChildren(button('Reload',()=>load(session),'growthLink'))
 }
 function switchTo(next){
  if(busy||!session?.data)return
  if(contact)selected=highlight(session.data)
  contact=null
  indexing=next==='progress'||next==='people'
  tab=next
  confirming=false
  note.textContent=''
  draw(true)
 }
 function draw(flip=false){
  const data=session.data
  plates()
  dialog.dataset.section=tab
  for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.page===tab))
  const active=tab==='story'||contact
  // A shortcut to a skill or a friend shouldn't clear unopened journal
  // entries. Acknowledge only the edition actually displayed on this tab.
  if(tab==='story'&&data.unread&&data.unread<=data.events.length&&session.ack!==data.latest){
   session.ack=data.latest
   ack(session)
  }
  if(active)story(data)
  else if(tab==='progress')progress(data)
  else if(tab==='people')people(data)
  else memory(data)
  dialog.classList.toggle('isIndex',indexing||active&&!selected)
  stats.replaceChildren()
  const total=data.skills.reduce((n,k)=>n+k.xp,0)
  const count=state().friends.filter(pair=>pair.includes(session.id)).length
  stats.append(glyph('other',total+' XP',()=>switchTo('progress'),'','View skills'),
   glyph('friend',String(count),()=>switchTo('people'),'','View people'))
  if(flip&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   const leaf=dialog.querySelector('.folioFlip')
   leaf.getAnimations().forEach(t=>t.cancel())
   leaf.animate([{transform:'rotateY(-4deg)',opacity:.74},{transform:'rotateY(-80deg)',opacity:.45,offset:.48},{transform:'rotateY(-165deg)',opacity:0}],
    {duration:315,easing:'cubic-bezier(.28,.57,.3,1)'})
  }
 }
 for(const b of tabs)b.onclick=()=>switchTo(b.dataset.page)
 $('lensXP').onclick=()=>open('progress')
 $('lensFriends').onclick=()=>open('people')
 portrait.onclick=open
 portrait.setAttribute('aria-keyshortcuts','J')
 $('closeGrowth').onclick=close
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.onclick=e=>{
  if(e.target!==dialog)return
  const b=dialog.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()
 }
 dialog.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.repeat)return
  // Closing returns focus to the HUD. Keep this same key from reopening the book.
  if(e.key.toLowerCase()==='j'){e.preventDefault();e.stopPropagation();close();return}
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  if(e.target.closest('#growthTabs')){
   const next=tabs[([...tabs].indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length]
   next.click();next.focus()
  }else advance(e.key==='ArrowRight'?1:-1)
 })
 page.addEventListener('touchstart',e=>{
  const t=e.touches[0]
  gesture=e.touches.length===1&&!e.target.closest('button,summary,details')&&{x:t.clientX,y:t.clientY}
 },{passive:true})
 page.addEventListener('touchcancel',()=>{gesture=null},{passive:true})
 page.addEventListener('touchend',e=>{
  if(!gesture||!e.changedTouches.length)return
  const t=e.changedTouches[0],x=t.clientX-gesture.x,y=t.clientY-gesture.y
  gesture=null
  if(Math.abs(x)>54&&Math.abs(x)>2*Math.abs(y))advance(x<0?1:-1)
 },{passive:true})
 return {sync,entry,close,open}
}
