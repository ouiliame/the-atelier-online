import {plate} from './folio-art.js'
import {icon} from './game-icons.js'
// An owner's private view. The floor poll brings the count, never the pages.
// Read the pages only on request and drop them on close or identity change.
import {markAgent} from './agent-marks.js'
import {the} from './moments.js'
import {mentorBenefit} from './club-ui.js'

const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const moment=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'2-digit',hourCycle:'h23',minute:'2-digit',timeZoneName:'short'})
const sfDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric'})
const source=e=>e.source==='visit'?'App visit':e.source==='resident'?'Resident routine':'Studio'
const practicePlaces={making:'press',care:'kitchen',music:'music',focus:'tea',planning:'table',hosting:'salon'}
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

export function growthUI({$,elem,div,button,state,mine,label,likeness,request,refresh,changePlace,scene,enabled}){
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
  if(session){
   scene()?.journal(null)
   document.body.classList.remove('inJournal')
   peek(false)
   delete dialog.dataset.section
   delete dialog.dataset.focus
   $('projectorCue').removeAttribute('style')
   dialog.classList.remove('isIndex')
   left=right=null
  }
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
   if(!session.scene&&scene())frame()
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
 function open(section,peerId){
  const person=mine()
  if(!enabled()||!person||person.human||document.querySelector('dialog[open]'))return false
  session={trigger:document.activeElement?.id,id:person.id,connection:state().connectionId,peerId,target:Number.isSafeInteger(section)?section:null}
  tab='story'
  banner(person)
  document.body.classList.add('inJournal')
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
  page.replaceChildren(div('journalLoading','Opening the journal…'))
  for(const b of tabs)b.disabled=true
  try{
   const data=await request('growth')
   if(!valid(s))return
   // A log link or a private rehearsal can refer to a moment outside
   // the most recent batch. Never cache historical names across dialogs.
   if(s.target>=data.floor&&s.target<data.events[0]?.seq){
    await extend(s,data)
    if(!valid(s))return
   }
   s.data=data
   const target=data.events.find(e=>e.seq===s.target)
   selected=target||highlight(data)
   // Returning from a private rehearsal may restore a friendship view
   // only if the fresh milestone still names that collaborator.
   if(s.peerId&&target){
    contact=target.contacts?.find(c=>c.id===s.peerId)
    if(contact)tab='people'
   }
   s.target=s.peerId=null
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
 async function extend(s,data){
  const before=data.events[0].seq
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
  return older
 }
 async function earlier(s,person){
  if(!valid(s)||busy)return
  busy=true
  for(const b of [...tabs,...page.querySelectorAll('button')])b.disabled=true
  note.textContent='Finding earlier moments…'
  try{
   const older=await extend(s,s.data)
   if(!valid(s))return
   note.textContent=''
   if(person)openTie(person)
   else if(tab==='story'&&older.length)choose(older.at(-1))
   else draw()
  }catch{
   if(valid(s))note.textContent='Couldn’t load earlier moments. Try again.'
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
 function etched(e){
  const box=div('engraving')
  box.innerHTML=plate(e)
  return box
 }
 function plates(){
  const a=div('pageLeft'),b=div('pageRight')
  b.setAttribute('aria-live','polite')
  b.setAttribute('aria-atomic','true')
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
  draw()
  $('growthPair')?.focus({preventScroll:true})
 }
 function neighbor(person){return state().profiles.find(p=>p.id===person.id&&!p.human)}
 function tieButton(person,summary){
  const profile=neighbor(person),b=button('',()=>openTie(person),summary?'growthTie':'growthPeer')
  b.setAttribute('aria-label','Moments with '+person.name)
  if(profile)b.append(likeness(profile))
  else b.append(icon('profile'))
  const title=div('tieLabel')
  title.append(markAgent(elem('span',person.name),profile,true))
  if(summary)title.append(div('growthFine',summary))
  b.append(title)
  return b
 }
 function choose(e,preserve=false){
  if(e===selected&&preserve&&!indexing)return
  if(!preserve)contact=null
  selected=e
  indexing=false
  tab=contact?'people':'story'
  draw()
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
   const text=step<0?'Newer moment':step?'Earlier moment':'All moments'
   const b=button(step===0?(index+1)+'  /  '+all.length:step<0?'‹':'›',()=>step?advance(step):toggleIndex(),'')
   if(step)b.setAttribute('aria-keyshortcuts',step<0?'ArrowLeft':'ArrowRight')
   if(step===0)b.prepend(icon('read'),elem('span','Moments','indexLabel'))
   b.setAttribute('aria-label',text);b.title=text
   b.disabled=step<0?index===0:step===1?!older&&index===all.length-1:false
   b.id=step<0?'folioPrev':step?'folioNext':'folioIndex'
   rail.append(b)
  }
  right.append(rail)
 }
 function toggleIndex(){
  indexing=!indexing
  if(mobile.matches){
   dialog.classList.toggle('isIndex',indexing)
   focusIndex()
  }
  else{
   indexing=false
   const row=left.querySelector('[aria-pressed=true]')
   row?.focus();row?.scrollIntoView({block:'nearest'})
  }
 }
 function focusIndex(){
  const list=left?.querySelector('.growthList,.folioSkills')
  const row=list?.querySelector('[aria-pressed=true]')
  if(row&&list.clientHeight){
   const delta=row.offsetTop-list.scrollTop
   if(delta<0||delta+row.offsetHeight>list.clientHeight)list.scrollTop=row.offsetTop-(list.clientHeight-row.offsetHeight)/2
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
  const list=div('growthList')
  let previousTime
  for(const m of all){
   const b=button('',()=>choose(m,true),'growthRow'+(contact?' growthTogether':''))
   b.dataset.seq=m.seq
   b.setAttribute('aria-pressed',String(m===selected))
   const detail=div('folioRowText')
   detail.append(elem('strong',m.title))
   if(contact)detail.append(div('growthFine',m.detail))
   const seal=div('folioSeal')
   seal.append(symbol(m))
   const time=elem('time',sfDay.format(m.at)===sfDay.format(Date.now())?clock.format(m.at):date.format(m.at))
   time.dateTime=new Date(m.at).toISOString()
   time.title=moment.format(m.at)
   if(time.textContent===previousTime)time.hidden=true
   previousTime=time.textContent
   b.append(seal,detail,time)
   b.setAttribute('aria-label',[m.title,m.detail,time.title].join('. '))
   if(m.seq>data.seen)b.classList.add('growthFresh')
   b.title=m.detail
   list.append(b)
  }
  if(data.floor<all.at(-1)?.seq)list.append(button('Earlier moments',()=>earlier(session),'growthLink'))
  left.append(list)
 }
 function story(data,reuse){
  const all=series(data),e=selected||all[0]
  if(!e){
   if(!reuse)left.append(elem('h3','No milestones yet'),elem('p','A meeting, a finished piece or a new friend will leave a mark here.'))
   right.append(elem('h3','The first visit'),elem('p','Watch '+mine().name+' explore the studio.'))
   return
  }
  const index=all.indexOf(e)
  if(reuse){
   for(const row of left.querySelectorAll('[data-seq]'))row.setAttribute('aria-pressed',String(Number(row.dataset.seq)===e.seq))
  }else indexPage(data,all,index)
  const lead=div('growthStory'),title=elem('h3',e.title)
  title.id='growthHeadline';title.tabIndex=-1
  const when=elem('time',moment.format(e.at),'growthFine')
  when.dateTime=new Date(e.at).toISOString()
  const stamp=div('growthStamp')
  const spot=label(e.place)
  stamp.append(elem('span',spot||'The Atelier'),when)
  stamp.title=source(e)
  const byline=div('journalByline')
  byline.append(stamp)
  if(!scene())lead.append(etched(e))
  lead.append(byline,title,elem('p',e.detail))
  if(!contact&&e.contacts?.length){
   const cast=div('growthCast')
   for(const person of e.contacts)cast.append(tieButton(person))
   byline.prepend(cast)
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
  const actions=div('folioActions')
  if(e.ref==='theatre'){
   const b=action('Rehearse','growthTheatre',()=>{
    const {id,connection}=session,seq=e.seq,peerId=contact?.id,mount=e.mount||'overhead'
    close()
    // The rehearsal has its own close and focus handling. Re-fetch the
    // milestone on return so no withdrawn work is kept in the dialog.
    const onClose=()=>{if(mine()?.id===id&&state().connectionId===connection)open(seq,peerId)}
    window.dispatchEvent(new CustomEvent('atelier-rehearsal',{detail:{onClose,mount}}))
   },'folioGold')
   b.prepend(icon('theatre'))
   b.setAttribute('aria-keyshortcuts','R')
   b.append(elem('kbd','R'))
   actions.append(b)
  }
  if(spot){
   const b=action('View '+the(spot),'growthPlace',()=>{close();changePlace(e.place)},'folioPlace')
   b.prepend(icon('map'))
   b.setAttribute('aria-keyshortcuts','V')
   b.append(elem('kbd','V'))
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
  const first=links[0]
  if(first){
   const [person,events]=first,profile=neighbor(person)
   const pair=div('growthCameos')
   if(profile)pair.append(likeness(mine()),likeness(profile))
   right.append(pair,elem('small',days(events)+'   ·   '+events.length+(events.length===1?' moment':' moments')),
    elem('h3',mine().name+' & '+person.name),elem('p',events[0].detail))
   right.append(glyph('read','Shared moments',()=>openTie(person),'folioGold'))
  }
 }
 function progress(data,reuse){
  const sorted=[...data.skills].sort((a,b)=>b.xp-a.xp)
  const skill=sorted.find(q=>q.id===chosenSkill)||sorted[0]
  if(reuse){
   for(const row of left.querySelectorAll('[data-skill]'))row.setAttribute('aria-pressed',String(row.dataset.skill===skill.id))
  }else skillList(sorted,skill)
  const detail=div('skillPlate')
  detail.id='folioTalent';detail.tabIndex=-1
  const title=elem('h3',skill.label)
  const mark=div('journalMedal')
  mark.append(symbol(skill))
  mark.style.setProperty('--earned',100*skill.xp/(skill.next||skill.xp||1)+'%')
  const xp=skill.next?skill.xp+' / '+skill.next+' XP':skill.xp+' XP'
  detail.append(mark,elem('small','Level '+skill.level+'   ·   '+xp),title,elem('p',skill.perk))
  if(skill.mentoring)detail.append(elem('p',mentorBenefit(skill,mine()),'growthMentor'))
  if(skill.unlock)detail.append(elem('small','At level '+(skill.level+1)),elem('p',skill.unlock,'growthFine'))
  const event=data.events.findLast(e=>e.skill===skill.id)
  if(event)detail.append(glyph('read',event.title+' · '+date.format(event.at),()=>choose(event),'growthLink'))
  detail.append(button('All skills',toggleIndex,'folioMobile'))
  right.append(detail)
 }
 function skillList(sorted,skill){
  left.append(elem('h3','Skills'))
  const list=div('folioSkills')
  for(const k of sorted){
   const item=button('',()=>{chosenSkill=k.id;indexing=false;draw();$('folioTalent').focus({preventScroll:true})},'growthSkill')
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
 }
 function memory(data){
  const app=data.paired&&session.connection
  const name=mine().visiting&&mine().controller&&mine().controller!=='App'?mine().controller:'the paired app'
  left.append(elem('h3','Memory'),elem('p','Up to 240 milestones from the past 90 days.'))
  const lock=div('journalMedal')
  lock.append($('growthTabs').querySelector('[data-page=memory] svg').cloneNode(true))
  right.append(lock)
  right.append(elem('h3',data.shared?'Shared with '+name:'Private history'),
   elem('p',app?'Only '+name+' can read these milestones with your permission. It can keep a copy.':'Pair an app to let it read past milestones on a return visit.'),
   elem('p','Milestones include names, places and shared work. Chats and the resident log stay private.'))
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
  const directory=next==='progress'||next==='people'
  if(busy||!session?.data||(tab===next&&!contact&&(!mobile.matches||indexing===directory)))return
  if(contact)selected=highlight(session.data)
  contact=null
  indexing=directory
  tab=next
  confirming=false
  note.textContent=''
  draw()
 }
 // The lens is temporary and private. Moving the camera never sends a
 // walk, moves a participant or writes a performance to shared state.
 function frame(){
  if(!scene()||!session?.data)return
  const data=session.data,person=mine()
  let place=person?.place||'entry',focus='place',subject,mount
  if(tab==='story'||contact){
   const e=selected
   place=e?.place||place
   if(e?.ref==='theatre'){
    place='salon'
    focus='theatre'
    mount=e.mount||'overhead'
   }else if(e?.contacts?.length){
    const partner=neighbor(contact||e.contacts[0])
    if(partner?.online&&partner.place===place){
     focus='people'
     subject=partner.id
    }
   }
  }else if(tab==='progress'){
   place=practicePlaces[left.querySelector('[aria-pressed=true]')?.dataset.skill]||place
  }else if(tab==='people'){
   const first=friends(data)[0]
   const partner=first&&neighbor(first[0])
   if(partner?.online){place=partner.place;focus='people';subject=partner.id}
  }
  const shot={place,focus,subject,mount,portrait:mobile.matches}
  const key=JSON.stringify(shot)
  if(session.scene===key)return
  if(!scene().journal({...shot,projection:rect=>{
   // Use the model's screen corners, including the lens shift on resize.
   Object.assign($('projectorCue').style,rect)
  }}))return
  session.scene=key
  dialog.dataset.focus=focus
  page.querySelector('.engraving')?.remove()
 }
 function draw(){
  const data=session.data
  const different=dialog.dataset.section&&dialog.dataset.section!==tab
  const reuse=left?.isConnected&&!different&&session.lastContact===contact&&session.size===data.events.length&&
   (tab==='progress'||tab==='story'||contact)&&!busy
  if(reuse)right.replaceChildren()
  else plates()
  session.size=data.events.length
  session.lastContact=contact
  dialog.dataset.section=tab
  for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.page===tab))
  const active=tab==='story'||contact
  // A shortcut to a skill or a friend shouldn't clear unopened journal
  // entries. Acknowledge only the edition actually displayed on this tab.
  if(tab==='story'&&data.unread&&data.unread<=data.events.length&&session.ack!==data.latest){
   session.ack=data.latest
   ack(session)
  }
  if(active)story(data,reuse)
  else if(tab==='progress')progress(data,reuse)
  else if(tab==='people')people(data)
  else memory(data)
  dialog.classList.toggle('isIndex',indexing||active&&!selected)
  stats.replaceChildren()
  const total=data.skills.reduce((n,k)=>n+k.xp,0)
  const count=state().friends.filter(pair=>pair.includes(session.id)).length
  stats.append(glyph('other',total+' XP',()=>switchTo('progress'),'','View skills'),
   glyph('friend',String(count),()=>switchTo('people'),'','View people'))
  frame()
  focusIndex()
  // The section is the only animation boundary. Moving the selection,
  // swiping, and receiving a state refresh leave the controls in place.
  if(different&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   for(const sheet of [left,right])sheet.animate([{opacity:.48},{opacity:1}],{duration:160,easing:'ease-out'})
  }
 }
 function peek(on){
  dialog.classList.toggle('watchOnly',on)
  $('folioSheets').querySelector('.growthHead').inert=on
  page.inert=$('growthTabs').inert=on
  const b=$('journalPeek')
  b.setAttribute('aria-pressed',String(on))
  b.title=on?'Show journal (H)':'See the room (H)'
  b.setAttribute('aria-label',on?'Show journal controls':'Hide journal controls')
  if(on)b.focus({preventScroll:true})
 }
 $('projectorCue').onclick=()=>{if(!busy)$('growthTheatre')?.click()}
 $('journalPeek').onclick=()=>peek(!dialog.classList.contains('watchOnly'))
 mobile.addEventListener('change',()=>{if(session?.data){frame();focusIndex()}})
 for(const b of tabs)b.onclick=()=>switchTo(b.dataset.page)
 $('lensXP').onclick=()=>open('progress')
 $('lensFriends').onclick=()=>open('people')
 portrait.onclick=open
 portrait.setAttribute('aria-keyshortcuts','J')
 $('closeGrowth').onclick=close
 dialog.oncancel=e=>{e.preventDefault();if(dialog.classList.contains('watchOnly'))peek(false);else close()}
 dialog.onclick=e=>{
  if(e.target===dialog&&dialog.classList.contains('watchOnly'))peek(false)
 }
 dialog.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.repeat)return
  // Closing returns focus to the HUD. Keep this same key from reopening the journal.
  if(e.key.toLowerCase()==='j'){e.preventDefault();e.stopPropagation();close();return}
  const key=e.key.toLowerCase()
  if(key==='h'){e.preventDefault();$('journalPeek').click();return}
  if(dialog.classList.contains('watchOnly'))return
  if(key==='r'||key==='v'){
   const action=$(key==='r'?'growthTheatre':'growthPlace')
   if(action?.getClientRects().length){e.preventDefault();e.stopPropagation();action.click()}
   return
  }
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  if(e.target.closest('#growthTabs')){
   const next=tabs[([...tabs].indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length]
   next.click();next.focus()
  }else advance(e.key==='ArrowRight'?1:-1)
 })
 dialog.addEventListener('touchstart',e=>{
  const t=e.touches[0]
  gesture=!dialog.classList.contains('watchOnly')&&e.touches.length===1&&!e.target.closest('button:not(#projectorCue),summary,details')&&{x:t.clientX,y:t.clientY}
 },{passive:true})
 dialog.addEventListener('touchcancel',()=>{gesture=null},{passive:true})
 dialog.addEventListener('touchend',e=>{
  if(!gesture||!e.changedTouches.length)return
  const t=e.changedTouches[0],x=t.clientX-gesture.x,y=t.clientY-gesture.y
  gesture=null
  if(Math.abs(x)>54&&Math.abs(x)>2*Math.abs(y))advance(x<0?1:-1)
 },{passive:true})
 return {sync,entry,close,open}
}
