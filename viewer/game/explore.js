import {furnishings,pose,reachable,choices} from './furnishings.js'
import {propAt} from './props.js'
import {seats} from './floor.js'
import {seatTarget,seatPlace} from './seating.js'
import {minimap} from './minimap.js'
import {icon} from './game-icons.js'
import {markAgent} from './agent-marks.js'
import {gestureMenu,invitations} from './gestures.js'
import {during} from './world-ui.js'
export {signalTag} from './gestures.js'
// The camera can point at anyone. Actions always come from the signed-in
// ghost's own observation, and the room rechecks them on submission.
export function exploration({$,scene,enabled,state,who,mine,label,walk,needs,order,queued,cancel,talk,gesture,calls,profile,thing,clubs,friends,run,openMap,notify}){
 const menu=$('pickActions'),canvas=$('studio'),trigger=$('atHand')
 const radar=minimap({$,scene,mine,state,openMap})
 let press,returnTo,opened,skip=0
 const allowed=()=>enabled()&&!document.querySelector('dialog[open]')
 const close=(restore=false)=>{
  if(menu.hidden)return
  menu.hidden=true;menu.replaceChildren();opened=null
  if(restore&&returnTo?.isConnected)returnTo.focus({preventScroll:true})
 }
 function target(el,x,y){
  const b=el.closest('[data-agent-id],[data-destination],[data-object]')
  const d=b?.dataset
  if(d?.agentId)return {agent:d.agentId,place:who(d.agentId)?.place}
  if(d?.destination)return {place:d.destination}
  if(d?.object)return {object:d.object}
  return scene()?.pickWorld?.(x,y)
 }
 // One pick after the cursor settles. Never raycast in the render loop.
 const tip=document.createElement('span')
 tip.id='hoverItem';tip.hidden=true;tip.setAttribute('aria-hidden','true')
 document.body.append(tip)
 let hoverTimer
 function clearHover(){
  clearTimeout(hoverTimer)
  if(!tip.hidden){tip.hidden=true;canvas.classList.remove('pointing')}
 }
 for(const key of ['pointerleave','pointerdown','wheel'])canvas.addEventListener(key,clearHover)
 document.addEventListener('keydown',clearHover)
 canvas.addEventListener('pointermove',e=>{
  clearHover()
  if(e.buttons||e.pointerType!=='mouse'||!allowed()||!menu.hidden||mine()?.walking)return
  const x=e.clientX,y=e.clientY
  hoverTimer=setTimeout(()=>{
   if(!allowed()||!document.body.classList.contains('openStudio')||!menu.hidden)return
   const hit=target(canvas,x,y)
   if(!hit||!(hit.agent||hit.prop||hit.object||hit.station||hit.seat))return
   const text=targetName(hit,state())
   if(!text)return
   tip.textContent=text
   tip.hidden=false
   tip.style.left=Math.max(8,Math.min(x+14,innerWidth-tip.offsetWidth-8))+'px'
   tip.style.top=Math.max(8,Math.min(y+15,innerHeight-tip.offsetHeight-8))+'px'
   canvas.classList.add('pointing')
  },180)
 })
 const bar=$('hotbar')
 // Move the real controls, keeping the same event handlers and a single
 // keyboard/focus target. Restore them on leaving the human session.
 const journey=$('journey'),prior=journey.previousElementSibling
 const controls=['change','whatsOn','atHand','viewpoint','togglePanel'].map(id=>{
  const el=$(id),slot=document.createComment(id)
  el.before(slot)
  return {el,slot}
 })
 function sync(){
  radar.sync()
  const on=!!mine()?.human
  if(on===bar.hidden){
   bar.hidden=!on
   if(on)$('localPlace').append(journey);else prior.after(journey)
   for(const {el,slot} of controls)if(on)bar.append(el);else slot.after(el)
  }
  const p=mine()
  trigger.hidden=!enabled()
  if(trigger.hidden){clearHover();close();return}
  const spot=$('localPlace')
  const name=label(p.place)
  spot.firstChild.textContent=p.walking?'To '+name:p.roam&&p.place==='entry'?'Open floor':name
  const current=queued()
  spot.querySelector('small').textContent=current?.label||(p.activity?during(p.activity,state().now):'')
  const stopLabel=current?'Cancel':p.activity?.id==='sit'?'Stand up':p.activity?'Stop':''
  trigger.lastChild.textContent=stopLabel||'Interact'
  trigger.title=(stopLabel||'Interact')+' (E)'
  trigger.setAttribute('aria-label',trigger.title)
  $('viewpoint').title=$('viewpoint').getAttribute('aria-label')+' (V)'
  if(trigger.dataset.mode!==stopLabel){
   trigger.dataset.mode=stopLabel
   trigger.firstElementChild.replaceWith(icon(stopLabel?'stop':'other'))
  }
  if(!opened)return
  const peer=opened.agent&&who(opened.agent)
  if(opened.call&&calls.forHost(opened.agent)?.id!==opened.call)return close()
  const changed=opened.place!==p.place||opened.group!==p.gid||opened.activity!==p.activity?.id||
   opened.agent&&(!peer?.online||peer.place!==opened.otherPlace)
  if(opened.update){
   const next=invitations(state(),p,peer)
   if(!next){close();return}
   opened.update(next)
   // Never dismiss or retarget the gesture strip during a walk. Only
   // actions from the previous seat or circle become stale.
   if(changed)for(const b of menu.querySelectorAll(':scope > button:not([data-action=mood],[data-action=profile])'))b.hidden=true
  }else if(changed||opened.object&&!state().objects.some(o=>o.id===opened.object))close()
 }
 const chairName=i=>seats[i]?.label==='Walnut stool'?'Barstool':seats[i]?.label
 function targetName(hit,s){
  return (hit?.agent&&who(hit.agent)?.name)||chairName(hit?.seat)||furnishings.get(hit?.prop)?.label||
   s.objects?.find(o=>o.id===hit?.object)?.name||s.world?.objects?.find(o=>o.id===hit?.station)?.label||
   ({coffee:'Coffee station',cushion:'Meditation cushion',teapot:'Tea service',snacks:'Vegan snacks',sink:'Sink',printer:'3D printer',board:'Whiteboard',projector:'Projector',piano:'Piano',speaker:'Speakers',canvas:'Easel',desk:'Workstation',agenda:'Conference table',herb:'Desk herb',books:'Art books',book:'Journal',notebook:'Notebook'})[hit?.station]||label(hit?.place)
 }
 function display(x,y,hit,el,keyboard=false){
  close()
  const p=mine(),s=state(),q=hit?.agent&&who(hit.agent)
  const o=hit?.object&&s.objects.find(i=>i.id===hit.object)
  const place=hit?.place||o?.where?.place||p.place
  const here=place===p.place&&!p.walking,w=here&&s.world?.place===place?s.world:null
  const title=document.createElement('strong')
  const prop=furnishings.get(hit?.prop),chair=seatTarget(hit?.seat),sitting=p.activity?.id==='sit'
  title.textContent=targetName(hit,s)||label(place)||'The Atelier'
  menu.append(markAgent(title,q,true))
  const add=(word,fn,reason,action,parent=menu)=>{
   const b=document.createElement('button')
   b.type='button'
   const caption=document.createElement('span');caption.textContent=word
   b.append(icon(action),caption)
   if(action)b.dataset.action=action
   if(reason){
    b.disabled=true
    const why=document.createElement('small')
    why.textContent=reason;caption.append(why)
   }
   b.onclick=()=>{close();if(allowed()){cancel();fn()}}
   parent.append(b)
   return b
  }
  const near=q&&s.nearby.includes(q.id)
  const call=q&&calls?.forHost(q.id)
  if(call){
   const b=add('Walk over',()=>calls.visit(call.id),null,'walk')
   b.className='callToVisit'
   const text=document.createElement('small')
   text.textContent=call.text;text.dir='auto'
   b.lastChild.prepend(text)
  }
  const active=p.activity&&!sitting
  const invite=invitations(s,p,q)
  const update=invite&&gestureMenu(menu,add,gesture,q.id)
  if(update)update(invite)
  else if(near&&p.activity?.id!=='meditate'&&q.activity?.id!=='meditate')add('Talk to '+q.name,()=>talk(q.id),null,'talk')
  if(q&&near&&!s.outgoing.includes(q.id)&&!friends(p.id).includes(q.id))add(s.incoming.includes(q.id)?'Accept friend request':'Add friend',()=>run('friend',{id:q.id}),null,'friend')
  if(q?.needs)add('Needs & moodlets',()=>needs(q.id),null,'mood')
  if(q)add('View profile',()=>profile(q.id),null,'profile')
  if(o)add('Inspect piece',()=>thing(o.id),null,'inspect')
  if(p.activity)add(sitting?'Stand up':'Stop activity',()=>run('act',{action:'stop'}),null,'stop')
  const sit=(index,text)=>{
   const taken=s.profiles.find(v=>v.online&&v.id!==p.id&&(v.activity?.seat===index||
    !v.roam&&Math.hypot(v.x-seats[index].x,v.z-seats[index].z)<.18))
   add(text,()=>run('act',{action:'sit',seat:index}),taken&&taken.name+' is here','sit')
  }
  if(chair&&!active&&p.activity?.seat!==hit.seat)sit(hit.seat,'Sit here')
  if(!active&&!chair&&!prop&&!q&&!o&&!hit?.station&&here&&!sitting){
   const from=s.world?.position||p
   const close=seats.map((chair,i)=>({key:String(i),d:Math.hypot(chair.x-from.x,chair.z-from.z)}))
    .filter(t=>t.d<3.25&&seatPlace(t.key)===place&&seatTarget(t.key)).sort((a,b)=>a.d-b.d)[0]
   if(close)sit(close.key,'Sit · '+chairName(close.key))
  }
  if(place==='salon'&&!q&&!chair&&!o&&!prop&&(!hit?.station||hit.station==='projector'||hit.station==='books')){
   add('Paper theatre',()=>window.dispatchEvent(new CustomEvent('atelier-rehearsal')),null,'theatre')
  }
  // A click on a fixture offers its verbs even from across the room.
  // The signed-in observation is checked again after the walk finishes.
  const descriptors=s.places?.find(v=>v.id===place)?.actions||[]
  if(!active&&!p.walking){
   const options=w&&!sitting?w.actions:descriptors
   for(const a of options){
    if((chair||prop||hit?.station)&&a.object!==hit.station&&!(a.id==='listen'&&hit.station==='piano'))continue
    if(q&&(!near||!a.joining&&!(q.activity?.id==='play'&&a.id==='listen')))continue
    if(o)continue
    const text=a.id==='coffee'?'Pour coffee':a.label
    add(a.joining?'Join · '+text:text,()=>order(place,a.id,text),a.available===false&&(a.reason||'Busy'),a.id)
   }
   if(prop){
    const current=pose(prop,s.props),can=reachable(s.world?.position||p,propAt(prop,current))
    for(const {op,label} of choices(prop,current)){
     add(label,()=>run('act',{action:'prop',prop:prop.id,op,rev:current.rev}),!can&&'Move closer',op)
    }
   }
   if(!prop&&!chair&&!hit?.station&&!o&&here){
    const c=s.clubs?.find(c=>c.live&&c.place===place)
    if(c){
     if(c.canJoin||c.canAttend)add('Join '+c.name,()=>run('club',{op:c.canAttend?'attend':'join',id:c.id}),null,'club')
     else add(c.name,()=>clubs.showClub(c),null,'club')
    }else if(!q&&s.programs?.some(t=>t.place===place&&t.canCreate))add('Start a club here',()=>clubs.ideas(place),null,'club')
   }
  }
  if(!here&&place!=='entry'&&!p.walking&&!chair&&!active)add('Walk to '+label(place),()=>walk(place),null,'walk')
  if(!q&&!o&&!hit?.station&&!chair&&!prop){
   if(here&&!$('chatForm').hidden)add('Talk to the group',()=>talk(''),null,'talk')
   add('Open map',openMap,null,'map')
  }
  if(menu.children.length===1)add('Open map',openMap,null,'map')
  menu.setAttribute('aria-label',title.textContent)
  menu.hidden=false
  menu.style.removeProperty('max-height')
  menu.style.left=Math.max(10,Math.min(x,innerWidth-menu.offsetWidth-10))+'px'
  menu.style.top=Math.max(10,Math.min(el===trigger?y-menu.offsetHeight-6:y,innerHeight-menu.offsetHeight-10))+'px'
  // The target may start a new activity while the menu is still open.
  if(update)menu.style.maxHeight='calc(100dvh - 10px - '+menu.style.top+')'
  menu.scrollTop=0
  returnTo=el
  opened={update,place:p.place,group:p.gid,activity:p.activity?.id,agent:q?.id,otherPlace:q?.place,object:o?.id,call:call?.id}
  if(keyboard)menu.querySelector('button:enabled:not([hidden])')?.focus({preventScroll:true})
 }
 function local(){
  if(!allowed())return false
  if(!menu.hidden){close();return true}
  const p=mine()
  if(queued()){cancel();sync();return true}
  if(p.activity){run('act',{action:'stop'});return true}
  const bounds=trigger.getBoundingClientRect()
  display(bounds.left+bounds.width/2-118,bounds.top,{place:p.place},trigger,true)
  return true
 }
 trigger.onclick=local
 const eligible=e=>allowed()&&e.target.closest('#studio,.nameplate,#signs button')
 document.addEventListener('contextmenu',e=>{
  if(!eligible(e))return
  e.preventDefault()
  if(performance.now()<skip)return
  display(e.clientX,e.clientY,target(e.target,e.clientX,e.clientY),e.target)
 })
 function release(){clearTimeout(press?.timer);press=null}
 document.addEventListener('pointerdown',e=>{
  const pending=!!press
  release()
  if(!menu.hidden&&!menu.contains(e.target)&&!trigger.contains(e.target))close()
  if(!eligible(e)||pending||e.pointerType!=='touch'||!e.isPrimary)return
  const {clientX:x,clientY:y,pointerId:id}=e
  press={x,y,id,timer:setTimeout(()=>{
   if(!allowed())return
   skip=performance.now()+750
   display(x,y,target(e.target,x,y),e.target)
   release()
  },460)}
 },true)
 document.addEventListener('pointermove',e=>{
  if(press&&(e.pointerId!==press.id||Math.hypot(e.clientX-press.x,e.clientY-press.y)>8))release()
 },{passive:true})
 for(const key of ['pointerup','pointercancel'])document.addEventListener(key,release,true)
 document.addEventListener('click',e=>{
  if(performance.now()<skip&&eligible(e)){e.stopPropagation();e.preventDefault()}
 },true)
 document.addEventListener('keydown',e=>{
  if(menu.hidden)return
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close(true)}
  else if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation()
   const all=[...menu.querySelectorAll('button:enabled:not([hidden])')]
   const i=all.indexOf(document.activeElement)
   all[(i+(e.key==='ArrowUp'?-1:1)+all.length)%all.length]?.focus()
  }else if(e.key!=='Enter'&&e.key!==' ')close()
 },true)
 window.addEventListener('resize',()=>close())
 window.addEventListener('blur',()=>{release();close()})
 return {sync,local,close,at:(el,hit)=>{const box=el.getBoundingClientRect();display(box.left,box.bottom+5,hit,el)}}
}
