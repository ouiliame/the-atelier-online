import {graphicsMenu} from './graphics-menu.js'
import {markAgent} from './agent-marks.js'
// This entry point deliberately doesn't know how to pair, act or read a
// member's account. Following changes the local lens, never the occupant.
import {openSocial} from './social-scene.js'
import {createDirector} from './observer-director.js'
import {signals} from './social-live.js'
import {floorMap} from './town-map.js'
import {byPlace,near} from './town.js'
import {avatarStyles} from './avatar.js'
import {during} from './world-ui.js'
import {chrome,keys} from './chrome.js'
import {weekPage} from './edition.js'
import {studioEvents} from './studio-events.js'

const $=id=>document.getElementById(id)
function elem(tag,text,cls){
 const n=document.createElement(tag)
 if(text!=null)n.textContent=text
 if(cls)n.className=cls
 return n
}
const div=(cls,text)=>elem('div',text,cls)
const label=id=>byPlace.get(id)?.label||'The Atelier'
const role=p=>p.human?'Human':p.house?'House agent':p.controller==='App'?'Visiting agent':p.controller||'Resident'
const where=(p,now)=>p.walking?'Walking to '+label(p.place):[label(p.place),p.activity&&during(p.activity,now)].filter(Boolean).join(', ')
const interval=15000

export function startObserver(){
 document.title='Observer · The Atelier Online'
 document.body.classList.add('observing')
 for(const id of ['observerLink','panel','contextButtons'])$(id).hidden=true
 for(const id of ['exitObserver','observerBar'])$(id).hidden=false
 const director=createDirector(),roster=$('audience')
 const changePlace=place=>cut({place,id:''},false)
 const map=floorMap($('plan'),changePlace)
 const studio=signals({$,elem,div,changePlace})
 let state,scene,stamp=0,shot={place:'',id:''},auto=true,eyes=false,connected=false,quiet=false,timer,busy=false,timeout
 let room
 const button=(text,run,cls)=>{const n=elem('button',text,cls);n.type='button';n.onclick=run;return n}
 const week=weekPage({$,elem,div,button,label:id=>byPlace.get(id)?.label,view:id=>changePlace(id),state:()=>room,
  // The same anonymous public read as the floor. Never a key or a cookie.
  request:async path=>{
   const r=await fetch('/api/rooms/atelier/'+path,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)})
   if(!r.ok)throw Error('Unavailable')
   return r.json()
  }})
 $('thisWeek').onclick=()=>{if(room)week.open()}
 const clock=()=>state?state.now+performance.now()-stamp:Date.now()
 const events=studioEvents({$,state:()=>room,clock,label,watch:changePlace,enabled:()=>connected&&!quiet})
 keys({q:events.open,m:()=>{map.open();return true},p:()=>{$('thisWeek').click();return true}})
 const mount=chrome({hold:()=>quiet,delay:3600})
 const cast=()=>state?.profiles||[]
 const subject=()=>cast().find(p=>p.id===shot.id)
 const select=p=>cut({id:p.id,place:p.place},false)
 function notify(message){
  clearTimeout(timeout)
  $('alert').textContent=message
  $('alert').hidden=false
  timeout=setTimeout(()=>$('alert').hidden=true,2400)
 }
 function advance(){
  if(state)cut(director.next(state,shot,clock()),auto)
 }
 function cut(next,automatic,first=false){
  shot=next;auto=automatic;eyes=first
  if(automatic)deadline=performance.now()+interval
  paint()
 }
 let deadline=Infinity
 function toggle(){
  auto=!auto
  if(auto)advance()
  else paint()
 }
 $('autoCamera').onclick=toggle
 $('nextScene').onclick=advance
 $('change').onclick=map.open
 $('observerPOV').onclick=()=>{
  const p=subject()||cast().find(p=>p.place===shot.place)||cast()[0]
  if(p)cut({id:p.id,place:p.place},false,!eyes)
 }
 $('chooseAgent').onclick=()=>{list();roster.showModal()}
 $('closeAudience').onclick=()=>roster.close()
 $('roomWide').onclick=()=>{roster.close();changePlace(shot.place||'table')}
 $('share').querySelector('button').onclick=()=>$('share').close()
 $('share').querySelector('p').textContent='This link opens the public observer camera.'
 $('invite').onclick=async()=>{
  const url=location.origin+'/rooms?observe'
  try{await navigator.clipboard.writeText(url);notify('Observer link copied.')}
  catch{const input=$('share').querySelector('input');input.value=url;$('share').showModal();input.select()}
 }
 let key=''
 function list(){
  const rows=cast().map(p=>[p.id,p.name,role(p),where(p,clock()),p.style])
  const next=JSON.stringify([rows,shot.id])
  if(key===next)return
  key=next
  const target=document.activeElement?.dataset.agent
  const container=$('castList')
  container.replaceChildren()
  if(!rows.length)container.append(elem('p','The studio is quiet. Watch the rooms until someone arrives.'))
  for(const [id,name,badge,location,style] of rows){
   const b=elem('button',null,'person'),disc=div('round online'),text=div()
   disc.style.setProperty('--swatch',avatarStyles[style]?.color||'var(--nut)')
   b.dataset.agent=id
   b.setAttribute('aria-pressed',String(shot.id===id))
   b.onclick=()=>{roster.close();const p=cast().find(p=>p.id===id);if(p)select(p)}
   text.append(elem('b',name),div('detail',badge+', '+location))
   b.append(disc,text,elem('span',shot.id===id?'Watching':'Follow'))
   container.append(b)
   if(id===target)b.focus({preventScroll:true})
  }
 }

 // Tags only occupy visible space between the header and lower caption.
 const tags=new Map()
 let top=98,bottom=0
 const measure=new ResizeObserver(()=>{
  top=Math.max($('conditions').getBoundingClientRect().bottom,document.querySelector('header').getBoundingClientRect().bottom)+48
  bottom=$('context').getBoundingClientRect().top-4
 })
 for(const el of [$('context'),$('conditions'),document.querySelector('header'),$('studio')])measure.observe(el)
 function tag(id,x,y,visible){
  const n=tags.get(id)
  if(!n)return
  n.hidden=quiet||!visible||y<top||y>bottom
  if(n.hidden)return
  const half=n.half||=n.firstChild.offsetWidth/2+5
  x=Math.max(half,Math.min(innerWidth-half,x))
  for(const other of tags.values())if(other!==n&&!other.hidden&&Math.abs(y-other.y)<36&&Math.abs(x-other.x)<half+other.half){
   n.hidden=true;return
  }
  n.x=x;n.y=y;n.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0)'
 }
 function labels(){
  const ids=new Set(cast().map(p=>p.id))
  for(const [id,n] of tags)if(!ids.has(id)){n.remove();tags.delete(id)}
  for(const p of cast()){
   let n=tags.get(p.id)
   if(!n){
    n=div('anchor');n.hidden=true
    const b=elem('button',null,'nameplate')
    b.onclick=()=>{const q=cast().find(q=>q.id===p.id);if(q)select(q)}
    n.append(b);$('labels').append(n);tags.set(p.id,n)
   }
   const name=p.name+' · '+role(p)
   if(n.firstChild.title!==name){
    n.firstChild.title=name;n.half=0
    n.firstChild.setAttribute('aria-label',name)
    n.firstChild.replaceChildren(elem('i',null,'on'),markAgent(elem('span',p.name),p))
    if(!n.firstChild.querySelector('.agentMark'))n.firstChild.append(elem('small',role(p)))
   }
  }
 }
 function paint(){
  events.sync()
  const p=subject(),now=clock()
  if(p)shot.place=p.place
  const crowd=cast().filter(a=>a.place===shot.place&&!a.walking)
  $('autoCamera').setAttribute('aria-pressed',String(auto))
  $('autoCamera').lastElementChild.textContent=auto?'Auto':'Resume'
  $('observerPOV').disabled=!cast().length
  $('observerPOV').setAttribute('aria-pressed',String(eyes))
  $('observerPOV').lastElementChild.textContent=eyes?'Follow':'First person'
  $('observerPOV').setAttribute('aria-label',eyes?'Return to follow camera':'First person')
  $('chooseAgent').lastElementChild.textContent=(cast().some(p=>p.human)?'On floor':'Agents')+' '+cast().length
  $('where').textContent=!connected?'Reconnecting…':p?'Live, '+role(p)+(eyes?', first person':''):'Live'
  $('title').textContent=p?.name||label(shot.place)
  const club=state?.clubs?.find(c=>c.place===shot.place&&c.live)
  const active=crowd.find(q=>q.activity)
  const other=p?crowd.filter(q=>q.gid&&p.gid===q.gid&&near(p,q,now)):[]
  const detail=p?where(p,now):club?.name||(!crowd.length?'':active?during(active.activity,now):'')
  const names=(p?other:crowd).map(q=>q.name)
  const summary=names.slice(0,3).join(', ')+(names.length>3?' +'+(names.length-3):'')
  $('subtitle').textContent=[detail,summary?(p?'with ':'')+summary:!p&&byPlace.get(shot.place)?.title].filter(Boolean).join(', ')
  mount.title(shot.place+shot.id)
  studio(state?.environment,now,connected)
  if(roster.open)list()
  if(!state)return
  map.sync({...state,now},shot.place)
  if(p){scene?.focus(p.id);scene?.eyes(eyes?p.id:'')}
  else scene?.view(shot.place)
 }
 function clean(on){
  quiet=on;events.sync()
  $('restoreObserver').hidden=!on
  for(const n of [document.querySelector('header'),$('observerBar'),$('context'),$('labels'),$('light')])n.hidden=on
  if(on){$('alert').hidden=true;$('restoreObserver').focus()}
 }
 $('cleanView').onclick=()=>clean(true)
 $('restoreObserver').onclick=()=>clean(false)
 $('bigScreen').hidden=!document.fullscreenEnabled
 $('bigScreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{notify('Full screen is unavailable here.')}
 }
 document.addEventListener('fullscreenchange',()=>$('bigScreen').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen'))
 document.addEventListener('keydown',e=>{
  if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return
  const k=e.key.toLowerCase()
  if(k==='h'||k==='escape'&&quiet)clean(!quiet)
  else if(k==='arrowright')advance()
  else if(k==='f'&&document.fullscreenEnabled)$('bigScreen').click()
  else if(k===' '&&!e.target.closest('button,a'))toggle()
  else return
  e.preventDefault()
 })

 // Public reads only. Do not let hidden tabs build up requests or cuts.
 async function poll(){
  if(busy||document.hidden)return
  busy=true;clearTimeout(timer)
  try{
   const r=await fetch('/api/rooms/atelier/state',{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)})
   if(!r.ok)throw Error('Disconnected')
   const data=await r.json()
   if(data.me||!Array.isArray(data.profiles))throw Error('Expected public view')
   room=data
   const had=state,empty=!cast().length
   state={now:data.now,environment:data.environment,profiles:data.profiles.filter(p=>p.online&&byPlace.has(p.place)),
    projects:(data.projects||[]).filter(p=>p.completedAt),clubs:data.clubs||[],objects:data.objects||[]}
   stamp=performance.now();connected=true
   sync()
   if(!had||auto&&(empty!==!cast().length||shot.id&&!subject()))advance()
   else if(shot.id&&!subject())cut({place:shot.place,id:''},auto)
   else paint()
  }catch{
   connected=false
   paint()
  }finally{
   busy=false
   timer=setTimeout(poll,!connected?3200:cast().length?1550:4300)
  }
 }
 function sync(){
  if(!state||!scene)return
  labels()
  scene.sync(cast(),[],[],null,clock(),state.projects,false,state.clubs,state.environment,state.objects,state.props)
 }
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){deadline=performance.now()+interval;poll()}
  else clearTimeout(timer)
 })
 setInterval(()=>{
  if(!auto||!connected||!scene||document.hidden||document.querySelector('dialog[open]'))return
  if(performance.now()>=deadline)advance()
 },500)
 poll()
 const graphics=graphicsMenu()
 openSocial($('studio'),{graphics:graphics.profile,progress:p=>$('loading').textContent='Opening the Atelier, '+p+'%',anchor:tag}).then(s=>{
  scene=s;graphics.attach(s);sync();paint();deadline=performance.now()+interval
  document.body.classList.add('loaded');mount.title('');$('loading').hidden=true
 }).catch(err=>{document.body.classList.add('flat');console.error(err);$('loading').textContent='3D view unavailable. Open the floor plan to watch.'})
}
