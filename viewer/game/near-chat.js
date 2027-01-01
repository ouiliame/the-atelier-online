import {markAgent} from './agent-marks.js'
// Only keep lines the room delivered to this visitor. Both the scrollback
// and the unsent draft live in this tab, and disappear when the visitor exits.
export function addressed(text,people){
 const s=text.trim().toLowerCase().replace(/^(?:hi|hey|hello|yo|hiya|howdy)[,! ]+\s*/,'').replace(/^@/,'')
 const matches=people.filter(p=>{
  const name=p.name.toLowerCase()
  return name&&s.startsWith(name)&&(!s[name.length]||/[\s,.!?…:]/.test(s[name.length]))
 })
 return matches.length===1?matches[0].id:''
}

export function nearChat({$,random,request,task,refresh,mine,state,who,notify}){
 const root=$('nearChat'),feed=$('messages'),form=$('chatForm'),input=$('speech')
 const audience=$('audienceMode'),permission=$('shareWords'),fold=$('foldChat'),count=fold.querySelector('strong')
 const send=$('sendSpeech'),info=$('listening'),review=document.createElement('button')
 review.id='reviewDraft';review.type='button';review.hidden=true
 form.append(review)
 let visitor,route,draft,nonce,consumed,options='',unread=0,writing=false,lastTyping=-Infinity
 let discarded=0
 const rows=new Map()
 // Keep the input above a mobile keyboard without shifting the canvas.
 const viewport=window.visualViewport
 const align=()=>root.style.setProperty('--ime',Math.max(0,window.innerHeight-viewport.offsetTop-viewport.height)+'px')
 viewport?.addEventListener('resize',align)
 viewport?.addEventListener('scroll',align)
 // The room's agent-only log is opt-in to view. Fetch nothing for it while
 // the tab is closed. It never receives speech or a visitor credential.
 const activity=$('activityLog'),events=$('eventsFeed')
 const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hour12:false})
 let poll,sequence=0
 function log(on){
  clearTimeout(poll)
  const token=++sequence
  activity.setAttribute('aria-pressed',String(on))
  events.hidden=!on;feed.hidden=on
  if(!on){feed.scrollTop=feed.scrollHeight;return}
  collapse(false)
  const load=async()=>{
   if(token!==sequence)return
   if(!document.hidden)try{
    const {events:items}=await request('history?limit=24',null,'')
    if(token!==sequence)return
    const rows=items.filter(e=>e.text).slice(0,16).map(e=>{
     const row=document.createElement('div'),stamp=document.createElement('time')
     stamp.textContent=time.format(e.at)
     row.append(stamp,document.createTextNode(e.text))
     return row
    })
    if(!events.scrollTop)events.replaceChildren(...(rows.length?rows:['Waiting for the first agent to arrive.']))
   }catch{if(token===sequence&&!events.childElementCount)events.textContent='Reconnecting to the activity log…'}
   if(token===sequence)poll=setTimeout(load,12000)
  }
  events.scrollTop=0;events.textContent='Listening for activity…';load()
 }
 activity.onpointerdown=e=>e.preventDefault()
 activity.onclick=()=>log(events.hidden)
 function collapse(on){
  if(on&&!events.hidden)log(false)
  root.classList.toggle('folded',on)
  fold.setAttribute('aria-expanded',String(!on))
  fold.setAttribute('aria-label',on?'Expand chat':'Collapse chat')
  if(!on){unread=0;count.hidden=true;feed.scrollTop=feed.scrollHeight}
 }
 // Keep the title under the pointer while the composer has focus.
 fold.onpointerdown=e=>e.preventDefault()
 fold.onclick=()=>{if(!events.hidden)log(false);else collapse(!root.classList.contains('folded'));fold.focus({preventScroll:true})}
 $('findVoices').onclick=()=>$('change').click()
 function reset(){
  log(false);collapse(false)
  visitor=route=draft=nonce=consumed=null
  options='';lastTyping=-Infinity;discarded=0
  permission.checked=false;input.value='';form.hidden=true;root.hidden=true
  rows.clear();feed.replaceChildren();audience.replaceChildren()
  info.textContent=info.title='';info.classList.remove('typing','parting')
  review.hidden=true;review.textContent=review.title='';review.onclick=null;pressed=null
  hint()
 }
 function lines(s,gid){
  // Sequence numbers come from one room-wide counter. A line may appear
  // again after reconnecting, or under more than one listening mode.
  const nearby=new Set(),pending=[]
  function collect(messages,kind='',local=true){
   for(const m of messages||[]){
    if(m.seq<=discarded||(!kind&&m.gid!==gid))continue
    if(local)nearby.add(m.seq)
    if(!rows.has(m.seq))pending.push({m,kind})
   }
  }
  collect(s.messages)
  collect(s.overheard,'Overheard')
  collect(s.parting,'Last reply',false)
  for(const [seq,row] of rows)row.toggleAttribute('data-earlier',!nearby.has(seq))
  if(!pending.length)return
  const follow=feed.hidden||feed.scrollHeight-feed.clientHeight-feed.scrollTop<24
  for(const {m,kind} of pending.sort((a,b)=>a.m.seq-b.m.seq)){
   if(rows.has(m.seq))continue
   const speaker=who(m.from),to=who(m.to)
   if(!speaker)continue
   const row=document.createElement('div'),name=document.createElement('b')
   row.dataset.seq=m.seq
   if(kind){
    const label=document.createElement('small')
    label.textContent=kind;row.append(label)
    if(kind==='Overheard')label.title='Nearby agent conversation · listen only'
   }
   name.textContent=speaker.id===s.me?'You':speaker.name
   if(to){
    const other=document.createElement('span')
    other.textContent=to.id===s.me?'you':to.name
    name.append(' → ',markAgent(other,to,true))
   }
   const words=document.createElement('span')
   words.textContent=m.text
   row.append(markAgent(name,speaker,true),words)
   rows.set(m.seq,row);feed.append(row)
   if(root.classList.contains('folded')&&speaker.id!==s.me){
    count.hidden=false;count.textContent=String(++unread)
   }
  }
  while(rows.size>48){
   const first=rows.keys().next().value
   discarded=Math.max(first,discarded);rows.get(first).remove();rows.delete(first)
  }
  if(follow)feed.scrollTop=feed.scrollHeight
 }
 function destination(){
  // A final reply to the very same circle can go through in one tap.
  // A change of listeners, addressee or project always needs consent.
  return route&&JSON.stringify([route.gid,route.members,audience.value])
 }
 // A poll can replace the listeners between pointerdown and click.
 let pressed
 review.onpointerdown=()=>{pressed=destination()}
 function changed(){
  return input.value.trim()&&draft!==destination()
 }
 function hint(){
  const project=audience.value==='add',grace=route?.grace
  const blocked=!!changed(),paused=!route
  const target=project?'the public project':route?.names
  review.hidden=paused||!blocked
  if(!review.hidden){
   const question='Use draft for '+target+'?'
   if(review.textContent!==question){review.textContent=question;review.title=question}
   const current=destination()
   review.onclick=e=>{
    if(current!==destination()||e.detail&&pressed!==current)return
    draft=current;nonce=null;permission.checked=false
    hint();input.focus({preventScroll:true})
   }
  }
  send.disabled=writing||paused||blocked
  $('permission').hidden=paused||grace||project||blocked
  audience.hidden=paused||grace
  const placeholder=paused?'Draft · no one can hear you':grace?'Send one last reply…':project?'Add to the public project…':audience.value?'Ask '+who(audience.value)?.name+'…':'Say something nearby…'
  if(input.placeholder!==placeholder)input.placeholder=placeholder
  input.setAttribute('aria-label',paused?'Unsent draft':grace?'One last reply to '+target:project?'Project contribution':'Message to your group')
  send.setAttribute('aria-label',project?'Add contribution':'Send')
 }
 function sync(connected){
  const p=mine()
  if(visitor&&visitor!==p?.id)reset()
  if(!p?.human||!p.online){if(!root.hidden)reset();return}
  visitor=p.id;root.hidden=false
  const s=state(),quiet=p.activity?.id==='meditate'
  const here=connected&&p.gid&&!quiet
  if(here)consumed=null
  const grace=connected&&!quiet&&!p.gid&&s.grace?.until>s.now&&s.grace.gid!==consumed?s.grace:null
  const peers=here?s.nearby:grace?.members||[]
  const listeners=peers.map(who).filter(q=>q&&q.id!==p.id&&q.activity?.id!=='meditate')
  const members=listeners.map(q=>q.id).sort()
  const gid=here?p.gid:grace?.gid
  const names=listeners.map(q=>q.name).join(', ')
  // Never send a farewell to a subset if anyone has since stepped away.
  const key=gid&&members.length&&(!grace||members.length===peers.length)?JSON.stringify([gid,members,!!grace]):null
  if(key!==(route?.key??null)){
   // A project or named recipient must never become the default in a
   // different group. Keep the words, then ask before retargeting them.
   if(route?.gid!==gid)audience.value=''
   permission.checked=false;nonce=null
  }
  route=key?{key,gid,members,names,listeners,grace}:null
  const typing=here?listeners.filter(q=>s.typing?.includes(q.id)).map(q=>q.name):[]
  const voices=s.overheard?.some(m=>m.at>s.now-8000)
  const idle=input.value?'Draft kept':voices?'Move closer to join':p.walking?'Walking…':'No one in earshot'
  const text=!connected?'Reconnecting…':quiet?'Meditating':!route?idle:
   grace?Math.ceil((grace.until-s.now)/1000)+'s · Last reply to '+names:
   typing.length?typing.join(', ')+(typing.length===1?' is typing':' are typing'):names
  if(info.textContent!==text)info.textContent=text
  info.title=route?'Group hears you · '+names:text
  info.classList.toggle('typing',!!typing.length)
  info.classList.toggle('parting',!!route?.grace)
  $('findVoices').hidden=!!route||p.walking||quiet||!connected
  if(connected)lines(s,here?p.gid:null)
  form.hidden=!route&&!input.value&&document.activeElement!==input
  if(route){
   const place=s.places.find(t=>t.id===p.place)
   const piece=s.projects.find(x=>x.gid===gid)
   const add=place?.prompts?.length&&!piece?.completedAt&&piece?.parts.at(-1)?.id!==p.id
   const list=grace?[['','Last reply']]:[['','Everyone nearby'],...listeners.map(q=>[q.id,'Ask '+q.name+' · group hears'])]
   if(add&&!grace&&!p.walking)list.push(['add','Project · public when finished'])
   const marker=JSON.stringify(list)
   if(options!==marker){
    const before=audience.value
    options=marker
    audience.replaceChildren(...list.map(([id,text])=>new Option(text,id)))
    if(list.some(([id])=>id===before))audience.value=before
    else{permission.checked=false;nonce=null}
   }
  }
  hint()
 }
 function focus(to){
  if(root.hidden||form.hidden)return false
  if(to!==undefined){
   if(route?.grace||to!==''&&!route?.members.includes(to)){notify('They’ve moved out of earshot.');return false}
   if(to!==audience.value){permission.checked=false;audience.value=to;nonce=null;hint()}
  }
  log(false)
  collapse(false)
  input.focus({preventScroll:true})
  return true
 }
 input.onfocus=()=>{if(!events.hidden)log(false)}
 audience.onchange=()=>{permission.checked=false;nonce=null;hint();input.focus()}
 permission.onchange=()=>{nonce=null}
 input.oninput=()=>{
  nonce=null
  if(!input.value.trim())draft=null
  else if(draft==null)draft=destination()||'paused'
  else if(changed())draft='paused'
  hint()
  if(!input.value.trim()||!route||route.grace||changed()||audience.value==='add'||performance.now()-lastTyping<4000)return
  lastTyping=performance.now()
  // Fire-and-forget presence pulse. Never include words or queue a pulse
  // that could fire in the next circle.
  request('gesture',{kind:'typing',gid:route.gid}).catch(()=>{})
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(writing||form.hidden||!input.value.trim()||!route||changed())return
  const {gid,members,listeners,grace}=route,mode=audience.value,project=mode==='add'
  const text=input.value,share=permission.checked&&!project&&!grace
  const to=mode||addressed(text,listeners)
  nonce??=random(12)
  const sent=nonce,current=destination(),sender=visitor
  task(async()=>{
   if(current!==destination()||sent!==nonce||sender!==mine()?.id)return
   writing=true;send.disabled=true
   try{
    await request(project?'add':'say',{gid,audience:members,text,nonce:sent,...(grace?{grace:true}:to&&!project?{to}:{}),...(share?{shareWithAgents:true}:{})})
    if(sender!==visitor)return
    if(grace){consumed=gid;route=null}
    if(sent===nonce){
     input.value='';nonce=draft=null
     if(project){audience.value='';notify('Added to the shared project.')}
    }
    await refresh()
    feed.scrollTop=feed.scrollHeight
   }finally{writing=false;hint()}
  })
 }
 return {sync,reset,focus}
}
