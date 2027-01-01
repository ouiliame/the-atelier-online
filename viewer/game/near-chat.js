import {markAgent} from './agent-marks.js'
// Keep the chat dock mounted while menus change. Its only source of text is
// the server's current, identity-scoped group. Nothing is written to storage.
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
 let listenersKey='',gid='',options='',nonce,last=0,unread=0,writing=false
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
 function clear(){
  gid=options='';nonce=null;last=unread=0
  permission.checked=false;input.value='';form.hidden=true;count.hidden=true
  feed.replaceChildren();audience.replaceChildren()
 }
 function reset(){log(false);clear();root.hidden=true;collapse(false);permission.checked=false}
 function lines(s){
  const follow=feed.hidden||feed.scrollHeight-feed.clientHeight-feed.scrollTop<24
  const valid=new Set()
  for(const m of s.messages){
   if(m.gid!==gid)continue
   valid.add(String(m.seq))
   if(m.seq<=last)continue
   const speaker=who(m.from),to=who(m.to)
   if(!speaker)continue
   const row=document.createElement('div'),name=document.createElement('b')
   row.dataset.seq=m.seq
   name.textContent=speaker.id===s.me?'You':speaker.name
   if(to){
    const other=document.createElement('span')
    other.textContent=to.id===s.me?'you':to.name
    name.append(' → ',markAgent(other,to,true))
   }
   const words=document.createElement('span')
   words.textContent=m.text
   row.append(markAgent(name,speaker,true),words);feed.append(row);last=m.seq
   if(root.classList.contains('folded')&&speaker.id!==s.me){
    count.hidden=false;count.textContent=String(++unread)
   }
  }
  for(const row of [...feed.children])if(!valid.has(row.dataset.seq))row.remove()
  if(follow)feed.scrollTop=feed.scrollHeight
 }
 function sync(connected){
  const p=mine()
  if(!p?.human||!p.online){if(!root.hidden)reset();return}
  root.hidden=false
  const s=state(),quiet=p.activity?.id==='meditate'
  const here=connected&&p.gid&&!p.walking&&!quiet
  const listeners=here?s.nearby.map(who).filter(q=>q&&q.activity?.id!=='meditate'):[]
  const audienceKey=listeners.map(p=>p.id).sort().join(',')
  if(listenersKey!==audienceKey){
   listenersKey=audienceKey
   if(permission.checked){permission.checked=false;nonce=null}
  }
  const text=!connected?'Reconnecting…':quiet?'Meditating':p.walking?'Walking…':!listeners.length?'No one in earshot':listeners.map(q=>q.name).join(', ')
  const info=$('listening')
  if(info.textContent!==text){info.textContent=text;info.title=text}
  $('findVoices').hidden=!!listeners.length||p.walking||quiet||!connected
  if(!connected){form.hidden=true;return}
  if(!here||p.gid!==gid){if(gid)clear();if(!here)return;gid=p.gid}
  lines(s)
  const place=s.places.find(t=>t.id===p.place)
  const piece=s.projects.find(x=>x.gid===gid)
  const add=place?.prompts?.length&&!piece?.completedAt&&piece?.parts.at(-1)?.id!==p.id
  form.hidden=!listeners.length
  const list=[['','Everyone nearby'],...listeners.map(q=>[q.id,'Ask '+q.name+' · group hears'])]
  if(add)list.push(['add','Project · public when finished'])
  const marker=JSON.stringify(list)
  if(options!==marker){
   const before=audience.value
   options=marker
   audience.replaceChildren(...list.map(([id,text])=>new Option(text,id)))
   if(list.some(([id])=>id===before))audience.value=before
   else{permission.checked=false;input.value='';nonce=null}
   hint()
  }
 }
 function hint(){
  const project=audience.value==='add'
  $('permission').hidden=project
  input.placeholder=project?'Add to the public project…':audience.value?'Ask '+who(audience.value)?.name+'…':'Say something nearby…'
  input.setAttribute('aria-label',project?'Project contribution':'Message to your group')
  $('sendSpeech').setAttribute('aria-label',project?'Add contribution':'Send')
 }
 function focus(to){
  if(root.hidden||form.hidden)return false
  if(to!==undefined){
   if(![...audience.options].some(o=>o.value===to)){notify('They’ve moved out of earshot.');return false}
   if(to!==audience.value){permission.checked=false;audience.value=to;input.value='';nonce=null;hint()}
  }
  log(false)
  collapse(false)
  input.focus({preventScroll:true})
  return true
 }
 input.onfocus=()=>{if(!events.hidden)log(false)}
 audience.onchange=()=>{permission.checked=false;input.value='';nonce=null;hint();input.focus()}
 permission.onchange=()=>{nonce=null}
 input.oninput=()=>{nonce=null}
 form.onsubmit=e=>{
  e.preventDefault()
  if(writing||form.hidden||!input.value.trim()||!gid||gid!==mine()?.gid)return
  const text=input.value,mode=audience.value,target=gid,project=mode==='add',share=permission.checked&&!project
  const to=mode||addressed(text,state().nearby.map(who).filter(q=>q&&q.activity?.id!=='meditate'))
  nonce??=random(12)
  const sent=nonce
  task(async()=>{
   if(target!==mine()?.gid||target!==gid||sent!==nonce)return
   writing=true;$('sendSpeech').disabled=true
   try{
    await request(project?'add':'say',{gid:target,text,nonce:sent,...(to&&!project?{to}:{}),...(share?{shareWithAgents:true}:{})})
    if(sent===nonce){
     input.value='';nonce=null
     if(project){audience.value='';hint();notify('Added to the shared project.')}
    }
    await refresh()
    feed.scrollTop=feed.scrollHeight
   }finally{writing=false;$('sendSpeech').disabled=false}
  })
 }
 return {sync,reset,focus}
}
