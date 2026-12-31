import {createRemoteBlaster} from './blaster.js'
import {createArena} from './fps.js'
import {rules} from './pulse.js'
import {meditation} from './tea.js'
import {preloadTea} from './tea-sound.js'
import {studioActions,printable} from './actions.js'
import {chairAtDesk} from './chairs.js'
import {cabinet,clearModel,icon} from './cabinet.js'
import {moves,energy} from './combat.js'
import * as T from 'three'
import {openRoom,sound} from './room.js'
import {voice} from './voice.js'
import {avatarStyles} from './avatar.js'
import {spots,seats,spawns} from './floor.js'
import * as floor from './floor.js'
import {controls,dist,angle} from './control.js'
import {drawPlan} from './routes.js'
import {skills,threshold,level,quests} from './skills.js'
const $=i=>document.getElementById(i)
const {min,max,exp,sin,cos,PI}=Math
const placed=(p,list)=>list.reduce((a,b)=>!a||dist(p,b)<dist(p,a)?b:a,null)
const text=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s}
const visible=(id,on)=>$(id).hidden=!on
function el(tag,words='',cls=''){
 const node=document.createElement(tag);node.textContent=words;node.className=cls;return node
}
const roster=new Map(),muted=new Set(),looks=$('styles')
let scene,preview,style=0,me,ws,arena,world={},inventory={},completed=[],boost=null,totals={},skew=0,attempt=0,taskTimer,toastTimer,closed=false,opened=false
let lastTime=0,voiceAt=0,pingAt=0,menu='',ready=false,prompt=null,lastPrompt='',joinPending=false,heartbeat=null
const clock=()=>Date.now()+skew
const fighters=()=>!!(me&&arena&&(arena.a===me.id||arena.b===me.id))
const party=()=>world.party>0&&clock()-world.party<180000
const people=()=>[...roster.values()].filter(p=>p.id!=='coach')
const send=obj=>{if(ws?.readyState===1)ws.send(JSON.stringify(obj))}
const printer=spots.find(s=>s.kind==='printer')
let watching=false,mine=[]
function setWatch(on){
 watching=on
 control.reset();control.cancel();dismiss()
 text('watch',on?'Back to studio':'Watch print')
 document.body.classList.toggle('watching',!!on)
}
$('watch').onclick=()=>setWatch(!watching)
$('room').addEventListener('pointerdown',e=>{
 if(watching&&(!watching.special||e.button===0&&!e.ctrlKey)){e.stopImmediatePropagation();setWatch(false)}
},true)

const cabinetKeys=['printer','path','bag','give','item','recipient','confirm']
const spotLabel=s=>s.kind==='printer'?'Use 3D printer':verb(s)
const playerLabel=p=>fighters()?p.id===foe()?.id?'Attack '+p.name:'Watch '+p.name:(dist(me,p)<1.25?'Inspect ':'Walk to ')+p.name
const describe=s=>s.id?playerLabel(s):fighters()?'':s.special?studio.hover(s):occupied(s)?'Occupied':spotLabel(s)
function dismiss(){visible('context',false);$('context').replaceChildren()}
function foe(){return fighters()?roster.get(arena.a===me.id?arena.b:arena.a):null}
function primaryPlayer(p){
 if(fighters()){if(p===foe())hit('auto');return}
 if(dist(me,p)<1.25)return show('person',p)
 const d=dist(me,p),t=(d-1.04)/d
 click({x:me.x+(p.x-me.x)*t,z:me.z+(p.z-me.z)*t})
}
function toggleMute(p){
 if(muted.has(p.id))muted.delete(p.id);else muted.add(p.id)
 talk.mute(p.id,muted.has(p.id))
}
function social(p,action){
 if(roster.get(p.id)!==p)return notice('That player has left')
 if(dist(me,p)>4)return notice('Walk closer to '+p.name+' first.')
 if(action==='gift')show('give',{player:p})
 else send({type:'challenge',to:p.id})
}
function contextMenu(s,x,y,ground,others=[]){
 dismiss()
 if(!me||menu&&!s.item)return
 const pane=$('context')
 pane.append(el('b',s.item||s.name||(seats.includes(s)?studio.label(s):s.label)||'Studio floor'))
 const commands=new Set()
 function entry(title,on,suffix=''){
  const command=title+' '+suffix
  if(commands.has(command))return
  commands.add(command)
  const b=el('button',title)
  if(suffix)b.append(el('small',suffix))
  b.onclick=()=>{dismiss();on()}
  pane.append(b)
 }
 if(s.item){
  if(printable(s.item))entry('Place in studio',()=>show('place',{design:s.item}))
  entry('Inspect',()=>show('item',s))
  if(s.effect&&!boost)entry('Use',()=>{closeSheet();send({type:'consume',item:s.item})},'+5 '+skills[s.effect])
  entry('Give to a player',()=>show('recipient',s))
 }else if(fighters()){
  if(s===foe()){
   entry(playerLabel(s),()=>hit('auto'))
   for(const [id,m] of Object.entries(moves))if(id!=='strike'&&level(totals.swordplay)>=m.level)entry(m.name,()=>hit(id),m.key)
  }
  entry('Stop attacking',()=>hit('hold'))
 }else if(s.id){
  entry(playerLabel(s),()=>primaryPlayer(s))
  if(s.id!=='coach'){
   entry('Give an item',()=>social(s,'gift'))
   if(!arena)entry('Challenge to a duel',()=>social(s,'duel'),'Lv '+(s.sword||1))
   else if(!arena.b&&arena.a===s.id)entry('Accept open duel',()=>send({type:'arena'}))
   if(dist(me,s)>=1.25)entry('Inspect player',()=>show('person',s))
   entry(muted.has(s.id)?'Unmute':'Mute',()=>toggleMute(s))
  }
 }else if(s.label){
  if(!s.special&&!occupied(s))entry(spotLabel(s),()=>click(s))
  studio.actions(s,entry)
  const seen=new Set([s.label])
  for(const o of others){
   if(!o.label||seen.has(o.label)||occupied(o)||(o.kind===s.kind&&o.kind&&s.special==='link'))continue
   seen.add(o.label)
   if(o.special)entry(o.label,()=>show('object',o),'More ›')
   else entry(spotLabel(o),()=>click(o))
   if(seen.size===4)break
  }
  if(!s.special)entry('Examine',()=>show('examine',s))
  if(s.special==='piece')entry('About this print',()=>show('object',s))
 }
 if(ground&&!fighters())entry('Walk here',()=>click({x:ground.x,z:ground.z}))
 if(!s.id&&!s.label&&!s.item&&!fighters()){
  entry('Look around',()=>show('near'))
  for(const action of ['meditate','dance'])entry((action==='dance'?'Dance':'Meditate')+' here',()=>approach(ground,()=>send({type:'act',action}),.1,true))
  entry('Open map',()=>show('map'))
 }
 entry('Cancel',dismiss)
 visible('context',true)
 pane.scrollTop=0
 pane.style.left=Math.max(8,min(innerWidth-pane.offsetWidth-8,x-14))+'px'
 pane.style.top=Math.max(8,min(innerHeight-pane.offsetHeight-8,y-16))+'px'
}
$('context').oncontextmenu=e=>e.preventDefault()
window.addEventListener('resize',dismiss)
document.addEventListener('pointerdown',e=>{if(!$('context').hidden&&!$('context').contains(e.target))dismiss()},true)
const control=controls($('room'),send,click,notice,describe,{
 players:()=>[...roster.values()].filter(p=>p!==me),context:contextMenu,player:primaryPlayer,
 scene:()=>scene?.guests,model:()=>scene?.model,dismiss,
 extra:(ray,limit,hits,context,activate)=>studio.registry.pick(ray,limit,hits,scene,context,activate),
 primary:s=>studio.primary(s),moving:()=>studio.moving(),move:(p,mode)=>studio.move(p,mode)
})
const studio=studioActions({get:()=>({world,me,mine,scene,inventory,clock,totals,party:party()}),
 send,click,notice,show,occupied,watch:setWatch,people,activity,approach,verb,
 audio:()=>{if(!sound.enabled)$('audio').click()}
})
function approach(s,then,range=1.8,stand=false){
 if(!me||fighters())return
 if(dist(me,s)<=range&&(!stand||me.seat==null)){control.cancel();return then()}
 click({x:s.x,z:s.z},then)
}
function activity(skill){
 if(skill==='focus')return placed(me,seats.filter((s,i)=>chairAtDesk(i,world.chairs)&&!occupied(s)))||seats[16]
 const kind=({making:'printer',music:'piano',art:'easel',botany:'plant',hosting:'salon',meditation:'tea',swordplay:'sword'})[skill]
 return placed(me,spots.filter(s=>s.kind===kind&&!occupied(s)))||spots.find(s=>s.kind===kind)
}
function balance(m){
 inventory=m.inventory||Object.fromEntries((m.items||[]).map(name=>[name,1]))
 completed=m.completed||m.items||[]
 boost=m.boost;totals=m.skills||totals
 if(me){me.xp=m.xp;me.wins=m.wins}
 const n=Object.values(inventory).reduce((sum,q)=>sum+q,0)
 text('quantity',n>99?'99+':String(n));visible('quantity',n>0)
}

$('bag').prepend(icon('bag'))
const talk=voice({send,notice,change:on=>{$('mic').setAttribute('aria-pressed',String(on))}})
function notice(msg,duration=2700){
 clearTimeout(toastTimer);text('toast',msg);visible('toast',!!msg)
 if(msg)toastTimer=setTimeout(()=>visible('toast',false),duration)
}
function feed(name,words){
 const line=el('div')
 if(name)line.append(el('strong',name+'  '))
 line.append(document.createTextNode(words));$('feed').append(line)
 if($('feed').childElementCount>4)$('feed').firstChild.remove()
 setTimeout(()=>line.remove(),7800)
}
function count(){
 const n=people().length
 text('count',n+' inside');if(menu==='people')show('people')
}
const entryMode=new URLSearchParams(location.search).get('mode')
let afterHours=entryMode==='frag',teaEntry=entryMode==='tea',walkToTea=false,match,propGun,session
function stopTea(stand=false){
 if(!session)return
 session.dispose();session=null
 control.reset();control.cancel()
 scene.hush(false);talk.hush(false)
 if(stand)send({type:'stand'})
}
function startTea(){
 if(session||!me||!floor.isTeaSeat(me.seat))return
 control.reset();control.cancel();studio.endMove();dismiss();closeSheet()
 if(!$('chatForm').hidden)chat(false)
 if(watching)setWatch(false)
 scene.hush(true);talk.hush(true)
 if(!talk.outputContext)talk.enableAudio()
 session=meditation({ctx:talk.outputContext,leave:()=>stopTea(true),rest:()=>stopTea(false)})
}
function findTea(){
 const pads=spots.filter(s=>s.kind==='tea'&&!occupied(s))
 const dest=placed(me,pads)||placed(me,seats.filter((s,i)=>floor.isTeaSeat(i)&&!occupied(s)))
 if(dest)click(dest)
 else notice('Every seat in the tea lounge is taken.')
}
function pick(n){
 style=n
 for(const [k,b] of Array.from(looks.children).entries())b.setAttribute('aria-pressed',String(k===style))
 text('styleName',avatarStyles[n].name)
 if(scene&&!me&&!match){
  propGun?.dispose();propGun=null
  preview?.dispose()
  preview=scene.make(n)
  if(afterHours)propGun=createRemoteBlaster(preview)
 }
}
for(const [i,s] of avatarStyles.entries()){
 const b=el('button');b.type='button';b.title=s.name;b.setAttribute('aria-label',s.name);b.style.setProperty('--swatch',s.color)
 b.onclick=()=>pick(i);looks.append(b)
}
try{
 $('name').value=localStorage.getItem('studio-name')||''
 style=Number(localStorage.getItem('studio-style'))||0
}catch{}
pick(avatarStyles[style]?style:0)
const status=async()=>{
 const mode=afterHours
 try{
  const res=await fetch(mode?'/frag-status':'/status',{cache:'no-store',signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error()
  const s=await res.json()
  if(mode!==afterHours)return
  document.body.classList.add('online')
  text('inside',mode?(s.online?s.online+' playing':'Arena open'):s.online+' / '+s.capacity+' inside')
 }catch{text('inside','San Francisco')}
}
function mode(on,tea=false){
 if(joinPending||match||me)return
 afterHours=on;teaEntry=tea
 document.body.classList.toggle('teaEntry',tea)
 $('teaMode').setAttribute('aria-pressed',String(tea))
 $('socialMode').setAttribute('aria-pressed',String(!on&&!tea))
 $('fragMode').setAttribute('aria-pressed',String(on))
 $('join').querySelector('h1').innerHTML=on?'After <em>Hours</em>':'The Atelier <em>Online</em>'
 $('join').querySelector('.address').textContent=on?'Free-for-all · '+rules.limit+' frags · '+rules.duration/60000+' minutes':'965 Mission Street · San Francisco'
 $('name').required=!on&&!tea
 $('name').placeholder=on||tea?'Choose a name or play as a guest':'Choose a name'
 $('enter').firstChild.nodeValue=on?'Join arena ':'Enter the studio '
 text('joining',on?'Live players and AI coworkers. Respawn in '+rules.respawn/1000+' seconds.':'Public room · Mic off · Nearby voice is peer-to-peer.')
 if(tea){
  $('join').querySelector('h1').textContent='Tea lounge'
  $('join').querySelector('.address').textContent='Guided meditation · 1, 3 or 5 minutes'
  $('enter').firstChild.nodeValue='Walk to the tea circle '
  text('joining','Take a seat in the studio. Only you hear the guide.')
 }
 document.body.classList.toggle('after-hours',on)
 scene?.arenaView(on);scene?.sky(tea||on?'sunset':'amber')
 if(scene)pick(style)
}
function switchMode(on,tea=false){
 if(joinPending||match||on===afterHours&&tea===teaEntry)return
 history.replaceState({},'',on?'/play?mode=frag':tea?'/?mode=tea':'/')
 mode(on,tea);statusCheck=status()
}
$('teaMode').onclick=()=>switchMode(false,true)
$('socialMode').onclick=()=>switchMode(false)
$('fragMode').onclick=()=>switchMode(true)
$('fpsLink').onclick=()=>location.assign('/play?mode=frag')
mode(afterHours,teaEntry)
let statusCheck=status()
const presence=setInterval(()=>{if(!me&&!match&&!document.hidden)status()},20000)
function remove(id){
 const p=roster.get(id)
 if(!p)return
 p.tag?.remove();p.rig.dispose();roster.delete(id)
}
let afterStand=null
function player(state,snap=false){
 let p=roster.get(state.id)
 if(!p){
  p={rig:scene.make(state.style),tag:el('div','','tag'),rx:state.x,rz:state.z,heading:state.yaw}
  p.tag.hidden=true;$('labels').append(p.tag);roster.set(state.id,p)
 }
 const station=state.seat!==p.seat
 const changed=state.action!==p.action
 if(p===me&&!station&&!snap&&!fighters()&&state.action!=='guard'&&!Object.hasOwn(moves,state.action)){
  state.x=p.x;state.z=p.z
 }
 Object.assign(p,state)
 if(station||snap||dist(p,{x:p.rx,z:p.rz})>1.6){
  p.rx=p.x;p.rz=p.z;p.heading=p.yaw
  if(p===me){control.cancel()}
 }
 if(p===me&&station&&p.seat==null&&afterStand){
  const next=afterStand
  afterStand=null
  if(performance.now()<next.deadline)setTimeout(()=>{if(p===me&&me.seat==null)click(next.dest,next.recipe)},110)
 }
 if(p===me&&station){
  if(floor.isTeaSeat(p.seat))startTea()
  else stopTea()
 }
 if(changed&&state.action==='play'&&state.until>clock())scene.piano?.(state)
 return p
}
function arenaState(a){
 const was=fighters()
 if(a)visible('offer',false)
 arena=a
 if(a?.coach)player(a.coach)
 else remove('coach')
 const active=fighters()
 if(active&&!was){studio.endMove();if(watching)setWatch(false);visible('toast',false);control.cancel();control.reset();closeSheet();dismiss();chat(false)}
 if(was&&!active)control.reset()
 document.body.classList.toggle('inBout',active)
 visible('combat',active);visible('challenge',active);visible('actions',!active)
 visible('objective',!active);visible('stick',!active)
 if(a&&!a.b&&!active)feed('',(roster.get(a.a)?.name||'Someone')+' is looking for a fencing partner.')
}
function syncVoice(){
 if(!me)return
 talk.sync(me,people());voiceAt=performance.now()
}
function handle(m){
 switch(m.type){
 case 'welcome':
  skew=m.now-Date.now();attempt=0;joinPending=false;opened=true
  for(const id of roster.keys())remove(id)
  preview?.dispose();preview=null
  world=m.world;mine=m.mine||[];studio.endMove();studio.sync();balance(m)
  for(const u of m.players)player(u,true)
  afterStand=null;me=roster.get(m.id);control.spawn(me);arenaState(m.arena);count()
  $('entry').classList.add('fade');visible('game',true);visible('statusLine',false)
  document.body.classList.add('online');setTimeout(()=>visible('entry',false),400)
  $('name').blur();document.activeElement?.blur()
  syncVoice()
  if(walkToTea){
   walkToTea=false;findTea()
  }else feed('',matchMedia('(pointer:coarse)').matches?'Tap to walk. Hold a player or object for options.':'Click to walk. Right-click players and objects for options.')
  break
 case 'join':player(m.player,true);feed('',m.player.name+' arrived');count();syncVoice();break
 case 'left':remove(m.id);count();syncVoice();break
 case 'move':{const p=roster.get(m.id);if(p){p.x=m.x;p.z=m.z;p.yaw=m.yaw;p.action=m.action}break}
 case 'fix':if(me)control.fix(me,m);break
 case 'player':player(m.player);syncVoice();break
 case 'chat':{
  const p=roster.get(m.id)
  if(muted.has(m.id)||!p)break
  feed(m.name,m.text);p.said=m.text;p.saidAt=clock()
  break
 }
 case 'inventory':
 case 'score':{
  const rewards=Object.keys(m.inventory||{}).filter(i=>m.inventory[i]>(inventory[i]||0))
  const prev=level(totals[m.skill])
  balance(m)
  if(m.type==='score'){
   const rank=level(totals[m.skill]),name=skillName(m.skill)
   feed('+'+m.pts+' XP',name+(rank>prev?' · Level '+rank:'')+(rewards.length?' · '+rewards.join(', '):''))
   if(rank>prev)levelUp(name,rank)
  }
  if(['journal','quests','bag'].includes(menu))show(menu)
  break
 }
 case 'challenge':challenge(m);break
 case 'fight':if(arena)arena.fighters=m.fighters;break
 case 'notice':notice(m.text);break
 case 'signal':talk.receive(m);break
 case 'arena':
  if(m.target)damage(m)
  if(m.hit&&!m.arena){if(fighters())notice(m.hit);else feed('',m.hit)}
  arenaState(m.arena);break
 case 'mine':mine=m.slots;if(menu==='bag')show('bag');break
 case 'world':
  if(world.track!==m.world.track)feed('Sonos',(['Off','Felt piano','Studio beat','Cello set'][m.world.track])+(sound.enabled?'':' · Room sound is off'))
  world=m.world;studio.sync()
  if(watching?.special==='piece'&&!world.placed?.[watching.slot])setWatch(false)
  if(watching?.special==='prop')watching=studio.registry.all.find(s=>s.prop===watching.prop)||watching
  if(['printer','bag','collection','near'].includes(menu))show(menu)
  break
 case 'sync':skew=m.now-Date.now();break
 }
}
function connect(){
 if(closed)return
 const url=new URL('/live',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:'
 url.search=new URLSearchParams({name:$('name').value.trim(),style})
 if(walkToTea)url.searchParams.set('arrival','tea')
 const socket=ws=new WebSocket(url)
 let alive=Date.now()
 clearInterval(heartbeat)
 heartbeat=setInterval(()=>{
  if(socket.readyState!==1)return
  if(!document.hidden&&Date.now()-alive>75000){socket.close(4000,'Reconnect');return}
  socket.send('ping')
 },24000)
 socket.onmessage=e=>{
  if(socket!==ws)return
  alive=Date.now()
  if(e.data!=='pong')handle(JSON.parse(e.data))
 }
 socket.onclose=e=>{
  if(closed||socket!==ws)return
  stopTea();clearInterval(heartbeat);talk.stop();document.body.classList.remove('online')
  if(e.code===4001||!opened&&attempt>=3){
   if(opened){location.reload();return}
   text('joining',e.code===4001?'All 12 places are taken. Try again shortly.':'Connection interrupted. Please try again.')
   $('enter').disabled=false;joinPending=false;attempt=0;return
  }
  const message='Reconnecting to the studio…'
  if(opened){visible('statusLine',true);text('statusLine',message)}
  else text('joining',message)
  setTimeout(connect,min(15000,650*2**attempt++)+Math.random()*410)
 }
}
function leave(){
 closed=true;talk.stop();clearInterval(heartbeat);ws?.close(1000,'Left');location.reload()
}
window.addEventListener('pagehide',()=>{closed=true;talk.stop();ws?.close(1000,'Left')})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden){send({type:'sync'});lastTime=0}})
$('join').onsubmit=async e=>{
 e.preventDefault();if(joinPending||!afterHours&&!teaEntry&&!$('name').value.trim())return
 if((afterHours||teaEntry)&&!$('name').value.trim())$('name').value='Guest '+(100+Math.floor(Math.random()*900))
 joinPending=true;ws=null;$('enter').disabled=true
 try{localStorage.setItem('studio-name',$('name').value.trim());localStorage.setItem('studio-style',String(style))}catch{}
 if(afterHours){
  text('joining',ready?'Connecting to the arena…':'Preparing the arena…')
  match=createArena($('room'),$('name').value.trim(),style)
  if(ready)launchMatch()
  return
 }
 talk.enableAudio()
 walkToTea=teaEntry
 if(walkToTea)preloadTea(talk.outputContext)
 text('joining',ready?'Joining the studio…':'Joining as soon as the room is ready…')
 await statusCheck
 if(ready&&!ws)connect()
}
$('mic').onclick=()=>talk.toggle()
$('audio').onclick=()=>{$('audio').setAttribute('aria-pressed',String(sound.toggle()))}
$('invite').onclick=async()=>{
 try{await navigator.clipboard.writeText(location.origin+'/play');notice('Invite link copied')}
 catch{show('invite')}
}
function chat(open){
 visible('chatForm',open);visible('chat',!open);control.reset()
 if(open)$('message').focus()
 else $('message').blur()
}
$('chat').onclick=()=>chat(true)
$('chatForm').onsubmit=e=>{
 e.preventDefault()
 const message=$('message').value.trim()
 if(message)send({type:'chat',text:message})
 $('message').value='';chat(false)
}
const skillName=k=>skills[k]||'Studio'
function levelUp(name,rank){
 const b=el('div',name+' · Level '+rank,'rankup')
 $('labels').append(b);setTimeout(()=>b.remove(),3300)
}
function click(dest,recipe){
 if(!me||fighters()||menu)return
 if(me.seat!=null){
  afterStand={dest,recipe,deadline:performance.now()+2500}
  send({type:'stand'});return
 }
 if(watching)setWatch(false)
 if(dest.kind==='tea'||dest.label==='Tea lounge')preloadTea(talk.outputContext)
 if(typeof recipe==='function')return control.seek(me,dest,recipe)
 const object=seats.includes(dest)||spots.includes(dest)
 if(object&&dist(me,dest)<1.28){control.cancel();return use(dest,recipe)}
 control.seek(me,dest,object?()=>use(dest,recipe):null)
}
function use(dest,recipe){
 if(fighters())return
 if(me.seat!=null||['dance','meditate'].includes(me.action))return send({type:'stand'})
 if(!dest)return
 if(recipe&&typeof recipe==='object'&&spots.includes(dest))return send({type:'use',index:spots.indexOf(dest),...recipe})
 if(dest.kind==='printer')return show('printer',{item:recipe})
 if(dest.kind==='sword')return show('fence')
 if(['lamp','window'].includes(dest.kind))return show('sky',dest)
 if(['speaker','sound','piano','salon','welcome'].includes(dest.kind)&&!sound.enabled)$('audio').click()
 if(seats.includes(dest))send({type:'sit',index:seats.indexOf(dest)})
 else send({type:'use',index:spots.indexOf(dest)})
}
$('use').onclick=()=>use(prompt)
let invite,expiry
function challenge(m){
 if(muted.has(m.from)||!roster.has(m.from)||arena)return
 invite=m;clearTimeout(expiry)
 text('opponent',roster.get(m.from).name+' challenges you')
 visible('offer',true)
 expiry=setTimeout(()=>visible('offer',false),Math.max(0,m.until-clock()))
}
for(const id of ['accept','decline'])$(id).onclick=()=>{
 visible('offer',false)
 if(invite)send({type:'answer',from:invite.from,accept:id==='accept'})
}
function hit(k){
 if(!fighters()||!arena.b)return
 const f=arena.fighters[Number(arena.b===me.id)]
 if(k==='strike')k=f.auto?'hold':'auto'
 if(moves[k]&&level(totals.swordplay)<moves[k].level)return notice('Reach Swordplay '+moves[k].level+' to unlock '+moves[k].name+'.')
 send({type:k})
}
for(const [id,m] of Object.entries(moves)){
 const button=el('button')
 button.id=id;button.title=m.tip;button.setAttribute('aria-label',m.name)
 button.append(el('kbd',m.key),el('span',m.name),el('small'))
 button.onclick=()=>hit(id)
 $('combat').insertBefore(button,$('stop'))
}
$('stop').onclick=()=>send({type:'leaveArena'})
function fightUI(){
 const now=clock(),idx=Number(arena.b===me.id)
 const state=arena.fighters
 if(!state)return
 const f=state[idx]
 const start=Math.ceil((arena.start-now)/1000)
 const info=!arena.b?'Waiting for a partner…':start>0?'Ready in '+start:f.counter>now&&level(totals.swordplay)>=4?'Riposte ready':f.auto?'Auto attack · '+Math.ceil((arena.end-now)/1000)+'s':'Click your rival to attack'
 text('counter',info)
 const names=[me,foe()]
 for(const side of [0,1]){
  const stats=state[side?1-idx:idx],panel=$('fighter'+side),person=names[side]
  const name=person?.name||'Open slot'
  // Looking down positive Z puts the higher-X duelist on screen left.
  panel.style.order=side?idx:1-idx
  panel.querySelector('b').textContent=name
  panel.querySelector('small').textContent=stats.hp+' HP'
  panel.style.setProperty('--health',stats.hp+'%')
  panel.style.setProperty('--stamina',energy(stats,now)+'%')
 }
 for(const [id,m] of Object.entries(moves)){
  const b=$(id),locked=level(totals.swordplay)<m.level
  const wait=Math.max(0,(f.ready[id]||0)-now,f.lock-now)
  const tired=energy(f,now)<m.cost
  const waitParry=id==='riposte'&&now>f.counter
  b.hidden=!arena.b
  b.classList.toggle('cooling',locked||id!=='strike'&&(wait>0||tired||waitParry||start>0))
  b.setAttribute('aria-pressed',String(id==='strike'&&f.auto))
  b.querySelector('small').textContent=locked?'Lv '+m.level:id==='strike'?f.auto?'On':'Auto':wait>0?(Math.ceil(wait/100)/10).toFixed(1)+'s':waitParry?'Parry first':m.cost+' STA'
 }
}
function damage(m){
 const p=roster.get(m.target)
 if(!p||dist(me,p)>14)return
 const q=new T.Vector3(p.rx,1.65,p.rz).project(scene.camera)
 if(q.z<0||q.z>=1)return
 const pop=el('div',m.damage?'−'+m.damage:'Parry','damage'+(!m.damage?' saved':''))
 pop.style.left=(q.x+1)*50+'%';pop.style.top=(1-q.y)*50+'%'
 $('labels').append(pop);setTimeout(()=>pop.remove(),880)
}
function closeSheet(){
 dismiss();clearModel();menu='';visible('backdrop',false);$('content').replaceChildren()
}
$('close').onclick=closeSheet
$('backdrop').onclick=e=>{if(e.target===$('backdrop'))closeSheet()}
for(const key of ['who','wave','fence','map','help','journal','bag'])$(key).onclick=()=>show(key==='who'?'people':key)
function show(key,selected){
 if(!me)return
 if(watching)setWatch(false)
 if(!$('chatForm').hidden)chat(false)
 studio.endMove();dismiss();clearModel();control.reset();menu=key;visible('backdrop',true)
 const content=$('content');content.replaceChildren()
 $('sheet').classList.toggle('wide',['map','printer','bag','give','journal'].includes(key))
 text('title',({people:'In the studio',printer:'3D printer',bag:'Inventory',give:'Give an item',recipient:'Choose a player',confirm:'Send gift',examine:selected?.label,person:selected?.name,item:'Item details',path:skillName(selected?.skill),wave:'Gestures',fence:'Swordplay',map:'Studio map',help:'How to play',journal:'Your skills',quests:'Optional quests',sky:'Light & weather',invite:'Invite a friend',near:'Around you',object:selected?.label,collection:'My prints in the studio',place:'Place '+(selected?.design||'print'),conversation:selected?.label})[key])
 const note=s=>content.append(el('p',s))
 function button(s,callback,suffix='',cls=''){
  const b=el('button',s,cls);if(suffix)b.append(el('span',suffix))
  b.onclick=()=>{closeSheet();callback()};content.append(b);return b
 }
 function row(a,b){const r=el('div','','item');r.append(el('b',a),el('span',b));content.append(r);return r}
 if(['place','object','collection','conversation'].includes(key)){
  studio.sheet(key,selected,{note,button,row})
 }else if(cabinetKeys.includes(key)){
  cabinet(key,selected,{content,el,row,note,show,button,send,me,people:people(),dist,inventory,totals,boost,clock,world,printer,printerIndex:spots.indexOf(printer),snacks:spots.find(s=>s.kind==='snacks'),travel:click,click,activity,notice,contextMenu,mine})
 }else if(key==='person'){
  const p=selected
  row('Swordplay','Level '+(p.sword||1))
  row('3D Printing','Level '+(p.making||1))
  row('Duels won',String(p.wins||0))
  row('Distance',dist(me,p).toFixed(1)+' m')
  if(!fighters()){
   button('Give an item',()=>social(p,'gift'))
   if(!arena)button('Challenge to a duel',()=>social(p,'duel'))
   if(dist(me,p)>1.25)button('Walk to player',()=>primaryPlayer(p))
  }
  button(muted.has(p.id)?'Unmute':'Mute',()=>toggleMute(p))
 }else if(key==='examine'){
  const s=selected
  const info={printer:'The filament printer builds a design one layer at a time. The job keeps running when you leave.',sword:'The practice floor is open for two players or a lesson with the instructor.',tea:'Take a cushion or an armchair for a guided meditation. The circle is shared and the voice is private.',plant:'Water the soil to gain Botany XP. At level 2 you can harvest mint for tea.',piano:'Play a short piece for anyone listening nearby.',snacks:'A vegan snack adds five XP to your next Focus session.',speaker:'Changes the track on the studio speakers for everyone.',lamp:'Changes the lighting for everyone in the studio.',window:'Set the weather and light above Mission Street.'}
  note(info[s.label==='Tea lounge'?'tea':s.kind]||(!s.kind?(/desk/i.test(s.label)?'Sit down to start a Focus session.':'A place to sit and chat.'):'Walk over to '+verb(s).toLowerCase()+'.'))
  row('Distance',dist(me,s).toFixed(1)+' m')
  if(!occupied(s))button(spotLabel(s),()=>click(s),'','primary')
 }else if(key==='wave'){
  for(const [action,word] of Object.entries({wave:'Wave',bow:'Bow',dance:'Dance',meditate:'Meditate'}))button(word,()=>send({type:'act',action}))
  if(me.seat!=null)note('Stand up to use a gesture.')
 }else if(key==='fence'){
  note('Click your opponent once to keep attacking. Parry as their sword rises. Take their health to zero to win a ribbon and 15 XP.')
  row('Swordplay · Level '+level(totals.swordplay),(me.wins||0)+' wins')
  if(!arena){
   button('Find a partner',()=>send({type:'arena'}),'','primary')
   button('Practice with the instructor',()=>send({type:'arena',solo:true}))
   note('An open duel lasts 45 seconds while you wait. Right-click a player nearby for a private challenge.')
   for(const p of people())if(p!==me&&dist(me,p)<=4)button('Challenge '+p.name,()=>social(p,'duel'),'Lv '+(p.sword||1))
   for(const m of Object.values(moves).slice(2)){row(m.name,'Level '+m.level+' · '+m.cost+' stamina');note(m.tip)}
  }else if(!arena.b)button('Spar with '+roster.get(arena.a)?.name,()=>send({type:'arena'}),'','primary')
  else note('There’s a bout in progress. You can watch it by the studio desks.')
 }else if(key==='sky'){
  note('Everyone on the floor will see the change.')
  for(const [light,label] of Object.entries({morning:'Morning',amber:'Golden hour',sunset:'Sunset',dusk:'Dusk',rain:'Rain on Mission'}))
   button(label,()=>send({type:'use',index:spots.indexOf(selected),light}),world.light===light?'Now':'')
 }else if(key==='people'){
  for(const p of people()){
   const r=row(p.name+(p===me?' (you)':''),p.mic?'Mic on':'Mic off')
   if(p!==me){
    const b=el('button','Options')
    b.onclick=()=>show('person',p)
    r.append(b)
   }
  }
  note('Voice uses a direct connection to guests nearby. Mute someone here to hide their messages and silence their voice.')
  button('Copy invite link',()=>$('invite').click())
  button('Leave studio',leave)
 }else if(key==='help'){
  note('Click the floor to walk. Click an object to use it. Right-click or press and hold a player or object for more actions.')
  for(const [a,b] of [['Walk or run','WASD · Shift'],['Look around','Drag'],['Zoom','Scroll'],['First or third person','V'],['Use or stand','E'],['Nearby actions','R'],['Map','M'],['Skills','K'],['Inventory','I'],['Duel','F'],['Chat','Enter'],['Auto attack or parry','Space · Q'],['Sword techniques','1 · 2 · 3']])row(a,b)
  note('Open your inventory to put a print on a table. Right-click a chair to move it. Press R to find small objects nearby.')
  note('On a phone, walk with the stick and drag elsewhere to look. Voice starts muted. Progress stays in this browser for up to 30 days.')
  button('Leave studio',leave)
 }else if(key==='journal'){
  const grid=el('div','','skillGrid')
  const boosted=boost?'   ·   +5 '+skillName(boost)+' bonus active':''
  note('Choose a skill to see what it unlocks.'+boosted)
  content.append(grid)
  for(const k of ['making','swordplay','botany','music','art','hosting','focus','meditation']){
   const points=totals[k]||0,rank=level(points),next=threshold(rank+1)
   const r=el('button','','skill')
   r.prepend(icon(k));r.append(el('b',skillName(k)),el('span','Lv '+rank),el('small',points+' / '+next+' XP'))
   r.onclick=()=>show('path',{skill:k})
   const bar=el('progress');bar.max=next-threshold(rank);bar.value=points-threshold(rank);r.append(bar);grid.append(r)
  }
  button('Optional quests',()=>show('quests'),'View')
 }else if(key==='quests'){
  note('Earn the XP shown to collect each reward. The activities below are suggestions.')
  for(const q of quests){
   row(q.name,completed.includes(q.reward)?'Complete':q.reward)
   note(q.description)
   if(!completed.includes(q.reward)){
    const goals=Object.entries(q.requires).map(([k,n])=>skillName(k)+' '+Math.min(n,totals[k]||0)+'/'+n+' XP')
    content.append(el('small',goals.join('  ·  '),'questProgress'))
   }
  }
  button('Back to skills',()=>show('journal'))
 }else if(key==='invite'){
  const i=el('input');i.value=location.origin+'/play';i.readOnly=true;content.append(i);i.select()
 }else if(key==='near'){
  for(const p of people())if(p!==me&&dist(me,p)<4)button(p.name,()=>show('person',p),'Player')
  const items=studio.nearby()
  for(const s of items.filter(s=>s.special==='piece'))button(studio.label(s),()=>show('object',s),'3D print')
  for(const s of nearby())button(studio.label(s),()=>show('object',s),spotLabel(s))
  // Standing up restores the approach position. Keep both armchairs
  // discoverable from the circle, including the two far-side cushions.
  const atCircle=spots.some(s=>s.kind==='tea'&&dist(s,me)<1.89)
  for(const s of seats.filter((s,i)=>(dist(s,me)<3.2||atCircle&&floor.isTeaSeat(i))&&!occupied(s)&&dist(s,me)>=1.47))button(studio.label(s),()=>show('object',s),dist(me,s).toFixed(1)+' m')
  for(const s of items.filter(s=>s.special!=='piece'))button(studio.label(s),()=>show('object',s),dist(me,s).toFixed(1)+' m')
  if(me.seat!=null&&typeof me.seat==='number')button('Stand up',()=>send({type:'stand'}))
  if(!content.childElementCount)button('Open studio map',()=>show('map'))
 }else if(key==='map'){
  const c=el('canvas');c.width=980;c.height=409;c.id='plan'
  const g=c.getContext('2d');drawPlan(g)
  for(const s of spots){g.fillStyle='#833644';g.beginPath();g.arc(s.x*20,-s.z*20,5.8,0,2*PI);g.fill()}
  for(const p of [...people().filter(p=>p!==me),me]){
   g.fillStyle=p===me?'#20775e':'#363245';g.strokeStyle='#fff9ef';g.lineWidth=3
   g.beginPath();g.arc(p.x*20,-p.z*20,p===me?10:7,0,2*PI);g.fill();g.stroke()
  }
  const pointOnPlan=e=>{
   const r=c.getBoundingClientRect(),v={x:(e.clientX-r.left)*49/r.width,z:-(e.clientY-r.top)*20.45/r.height}
   const s=placed(v,spots)
   return dist(v,s)<.72?s:v
  }
  c.onmousemove=e=>{const s=pointOnPlan(e);c.title=s.label?verb(s):'Walk here'}
  c.onclick=e=>{
   const dest=pointOnPlan(e)
   closeSheet();click(dest)
  }
  content.append(c);note('You’re the green dot. Choose a destination to walk there.')
  const grid=el('div');grid.id='destinations'
  const listed=new Set()
  const dests=[...spots,seats[16],seats.find(s=>s.label==='Velvet sofa')].filter(Boolean)
  for(const s of dests){
   const k=s.kind||s.label;if(listed.has(k))continue
   listed.add(k)
   const dest=placed(me,dests.filter(o=>(o.kind||o.label)===k&&!occupied(o)))||s
   grid.append(button(({plant:'Water a plant',speaker:'Sonos',lamp:'Lighting',window:'Weather',salon:'Host a party',tea:'Tea circle'})[k]||dest.label,k==='tea'?findTea:()=>click(dest)))
  }
  content.append(grid)
 }
 $('sheet').scrollTop=0
}
function occupied(s){
 if(s.kind==='tea')return people().some(p=>p.seat==='tea'&&dist(p,s)<.15)
 return !s.kind&&people().some(p=>p.seat===seats.indexOf(s))
}
function nearby(){
 return [...spots.filter(s=>dist(s,me)<1.89&&!occupied(s)),...seats.filter(s=>dist(s,me)<1.47&&!occupied(s))].sort((a,b)=>dist(a,me)-dist(b,me))
}
function verb(s){
 if(!s.kind){
  if(s.label==='Tea lounge')return 'Sit for guided meditation'
  if(/desk/i.test(s.label)&&!chairAtDesk(seats.indexOf(s),world.chairs))return 'Sit in chair'
  return (/desk/i.test(s.label)?'Sit at ':'Sit on ')+s.label.toLowerCase()
 }
 if(['salon','welcome'].includes(s.kind)&&party())return world.host===me.id?'End the party':'Dance'
 if(s.kind==='printer')return clock()-world.print<(world.printMs||40000)?'Check print':'Use 3D printer'
 if(s.kind==='sword'&&arena&&!arena.b)return 'Join the duel'
 return s.kind==='salon'?'Host a party':floor.verbs?.[s.kind]||s.label
}
$('more').onclick=()=>show('near')
function prompts(){
 const fighting=fighters(),list=nearby()
 const standing=me.seat!=null||['dance','meditate'].includes(me.action)
 prompt=list[0]
 const msg=fighting||control.walking?'':standing?(me.seat!=null||me.action==='meditate'?'Stand up':'Stop dancing'):prompt?verb(prompt):''
 if(lastPrompt!==msg){
  $('use').replaceChildren(el('kbd','E'),document.createTextNode(msg));lastPrompt=msg
 }
 visible('use',!!msg);visible('more',!fighting&&!control.walking&&(list.length>1||studio.nearby().length>0||standing))
 if(fighting){
  fightUI()
 }else{
  const id=me.x<17?'Worktables':me.x>40?'Tea lounge':me.x>33?'Event space':me.x>=27?'Salon':me.z< -14?'Workshop':me.x>=21&&me.z< -8?'Kitchen':me.z> -6?'Dining room':'Commons'
  text('where',id)
  const elapsed=clock()-world.print
  text('task',elapsed<(world.printMs||40000)?(world.recipe||'Printing')+' · '+Math.floor(100*elapsed/(world.printMs||40000))+'%':party()?'Opening night':'')
 }
}
document.addEventListener('keydown',e=>{
 if($('game').hidden||e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return
 if(studio.moving()){studio.endMove();if(e.key==='Escape')return}
 if(!$('context').hidden){dismiss();if(e.key==='Escape')return}
 if(watching&&e.target.tagName!=='INPUT'){
  setWatch(false)
  if(e.key==='Escape')return
 }
 if(e.key==='Escape'){
  if(menu)closeSheet()
  else if(!$('chatForm').hidden)chat(false)
  else if(control.walking)control.cancel()
  else if(fighters())send({type:'leaveArena'})
  else if(me.seat!=null)send({type:'stand'})
  else show('help')
  return
 }
 if(menu||e.target.tagName==='INPUT'||e.repeat)return
 if(e.key==='Enter'){e.preventDefault();chat(true);return}
 const k=e.key.toLowerCase()
 if(fighters()){
  const action=({' ':'strike',q:'block',1:'lunge',2:'riposte',3:'flurry'})[k]
  if(action){e.preventDefault();hit(action)}
  return
 }
 if(k==='e'&&!$('use').hidden)$('use').click()
 if(k==='r')show('near')
 if(k==='m')show('map')
 if(k==='i'||k==='b')show('bag')
 if(k==='k')show('journal')
 if(k==='f')show('fence')
})
const pos=new T.Vector3()
function pose(p,dt,now,local,speed,hide){
 const fighter=arena&&(arena.a===p.id||arena.b===p.id)
 const w=local||p.seat!=null||fighter?1:1-exp(-dt*15)
 const gap=dist({x:p.rx,z:p.rz},p)
 p.rx+=(p.x-p.rx)*w;p.rz+=(p.z-p.rz)*w
 p.heading+=angle(p.yaw,p.heading)*(fighter||p.seat!=null?1:1-exp(-dt*19))
 const v=local?speed:gap>.012&&gap<1.5?min(4.1,gap*w/dt):0
 const {root}=p.rig
 root.visible=!hide
 if(hide){p.tag.hidden=true;return}
 root.position.set(p.rx,p.seat==='tea'?.125:.012+(seats[p.seat]?.lift||0),p.rz);root.rotation.y=p.heading
 const age=max(0,(now-p.at)/1000)
 const act=p.until&&p.until<now?(fighter?'guard':'idle'):p.action
 p.rig.pose(now/1000%86400,v,act,age,typeof p.seat==='string'?p.seat:act==='idle'?null:placed(p,spots)?.kind)
 const speaking=now-p.saidAt<5500
 const showTag=(!local||speaking)&&dist(me,p)<16
 if(showTag){
  const y=act==='meditate'?1.3:typeof p.seat==='number'||p.seat==='piano'?1.67+(seats[p.seat]?.lift||0):1.98
  pos.set(p.rx,y,p.rz).project(scene.camera)
  p.tag.hidden=pos.z<0||pos.z>=1||Math.abs(pos.x)>1||Math.abs(pos.y)>1
  if(!p.tag.hidden){
   const tag=(p.mic?'● ':'')+p.name,words=speaking?p.said:''
   if(p.caption!==tag+words){
    p.tag.replaceChildren(document.createTextNode(tag))
    if(words)p.tag.append(el('span',words))
    p.caption=tag+words
   }
   p.tag.style.transform='translate('+Math.round((1+pos.x)*innerWidth*.5)+'px,'+Math.round((1-pos.y)*innerHeight*.5)+'px) translate(-50%,-100%)'
  }
 }else p.tag.hidden=true
}
function launchMatch(){
 propGun?.dispose();propGun=null
 preview?.dispose();preview=null
 clearInterval(presence)
 match.start(scene)
}
function lobby(t){
 const c=scene.camera,small=c.aspect<.94
 if(teaEntry){
  const pad=spots.find(s=>s.kind==='tea'&&s.x>47&&s.z< -18)
  c.position.set(43.44,1.34,-15.38)
  c.lookAt(small?46.55:45.1,small?.32:.86,-18.12)
  c.fov=small?62:48;c.updateProjectionMatrix()
  preview.root.position.set(pad.x,.125,pad.z);preview.root.rotation.y=pad.yaw
  preview.pose(t,0,'meditate',1,'tea')
  return
 }
 const theta=afterHours?.86:.74,d=small?2.34:afterHours?2.27:3.32
 const centerX=19.35,centerZ=-11.35
 const az=theta+(small?0:Math.atan(.47*c.aspect*Math.tan(.36652)))
 c.position.set(centerX-d*sin(theta),1.39,centerZ-d*cos(theta))
 c.rotation.set(small?-.205:afterHours?-.095:-.139,az+PI,0,'YXZ')
 c.fov=small?62:42
 c.updateProjectionMatrix()
 preview.root.position.set(centerX,.012,centerZ)
 preview.root.rotation.y=theta+PI+(afterHours?-.83+.045*sin(t*.63):.19)
 preview.pose(t,0,'idle',1)
 propGun?.pose(-.28+.017*cos(t*1.39))
}
let lastMove=true,infoAt=0
function loop(t){
 requestAnimationFrame(loop)
 if(document.hidden||!scene)return
 if(match){match.frame(t);return}
 if(t-lastTime<(session?session.cadence:me?lastMove?0:30:48))return
 const dt=min(.083,max(.001,(t-lastTime)/1000||.016));lastTime=t
 const sit=session?.tick(t)
 if(sit&&!sit.roomVisible){
  sit.draw(scene.renderer)
  return
 }
 let active=false
 const now=clock(),seconds=now/1000
 if(me){
  const duel=fighters(),v=duel?0:control.step(me,dt)
  const mayWatch=!duel&&world.print>0&&dist(me,printer)<3.2
  if(watching&&(v>.001||(!watching.special&&!mayWatch)))setWatch(false)
  visible('watch',mayWatch||!!watching)
  studio.registry.sync(world,party())
  const {moving,hidden}=control.camera(scene.camera,me,dt,duel,watching)
  if(sit){
   const c=scene.camera
   c.position.set(me.x,me.seat==='tea'?.945:1.22,me.z)
   c.lookAt(floor.teaTable.x,.81,floor.teaTable.z)
   c.fov=c.aspect<1?77:62;c.updateProjectionMatrix();c.updateMatrixWorld()
  }
  active=moving||v>.001
  for(const p of roster.values())pose(p,dt,now,p===me,v,p===me&&(hidden||!!sit))
  if(t-infoAt>110){prompts();infoAt=t}
  if(t-voiceAt>105)syncVoice()
  scene.sky(party()?'dusk':world.light||'amber',party())
  scene.events?.(world,now)
 }else lobby(t/1000)
 scene.draw(seconds%86400,active,!!arena,world.print?(now-world.print)/1000:-1,world)
 if(sit)sit.draw(scene.renderer)
 lastMove=active
}
function failure(err){
 console.error(err);text('load','The 3D room couldn’t load.')
 text('joining','Use a browser with WebGL 2 enabled and try again.')
 $('enter').disabled=false;$('enter').textContent='Reload studio'
 $('join').onsubmit=e=>{e.preventDefault();location.reload()}
 $('name').required=false
}
$('room').addEventListener('webglcontextlost',e=>{e.preventDefault();notice('Graphics paused. Reload to return to the room.',30000);ws?.close(1000,'Graphics paused')})
openRoom($('room'),pct=>{
 text('load',pct>=100?'Lighting the studio…':'Opening the studio · '+pct+'%')
 $('progress').style.width=pct*.88+'%'
}).then(r=>{
 scene=r;scene.arenaView(afterHours);if(teaEntry)scene.sky('sunset')
 if(!match){pick(style);lobby(0);scene.draw(0,false,false,-1)}
 document.body.classList.add('ready')
 ready=true
 $('progress').style.width='100%';text('load','TAO · San Francisco, CA')
 setTimeout(()=>visible('progress',false),300)
 if(match)launchMatch()
 else if(joinPending&&!ws)connect()
 requestAnimationFrame(loop)
}).catch(failure)
