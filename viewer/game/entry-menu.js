import {during} from './world-ui.js'
import {the} from './moments.js'

// Navigation shares the existing renderer and polling loop. Entering the menu
// never joins the world, claims an invitation or moves anyone on the floor.
export function entryMenu({$,scene,label,agent,observe,back}){
 const menu=$('lobby'),agentButton=$('lobbyAgent'),angle=$('lobbyAngle')
 const put=(el,text)=>{if(el.textContent!==text)el.textContent=text}
 const badge=$('occupancy'),progress=$('shotProgress')
 let shown=false,onFloor=[],currentShot,connection,snapshot,serverTime,presence,wasLive
 $('toLobby').onclick=back
 $('openFloor').onclick=observe
 agentButton.onclick=agent
 $('lobbyObserve').onclick=observe
 $('lobbyHuman').onclick=()=>$('enterHuman').click()
 angle.onclick=()=>{scene()?.nextShot?.();tick()}
 menu.addEventListener('keydown',e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  const options=[...menu.querySelectorAll('nav button:not(:disabled)')]
  const i=options.indexOf(e.target)
  if(i<0)return
  e.preventDefault()
  options[(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus()
 })
 function tick(){
  if(!shown)return
  // The quiet floor polls every 6.5 seconds. Leave room for a slow
  // response, but expire the tally even if a request never settles.
  const age=Date.now()-snapshot
  const fresh=connection===true&&age>=0&&age<10000
  if(fresh!==wasLive){
   wasLive=fresh
   currentShot=null
   badge.firstElementChild.hidden=!fresh
   badge.classList.toggle('connected',fresh)
  }
  put(badge.lastElementChild,fresh?presence:connection==null?'Connecting…':'Reconnecting…')
  const camera=scene(),place=camera?.lobbyShot?.()
  angle.hidden=!place
  if(!place)return
  const fraction=camera.shotProgress()
  progress.style.strokeDashoffset=String(1-(fraction??0))
  if(place===currentShot)return
  currentShot=place
  put(angle.querySelector('span'),label(place))
  // Only describe public arrivals and active gestures. Someone on the
  // way to the bench has reserved a place but isn't printing there yet.
  const now=serverTime+age
  const people=fresh?onFloor.filter(p=>!p.walking&&!p.roam&&p.place===place):[]
  const active=people.find(p=>p.activity?.start<=now&&p.activity.end>now)?.activity
  const names=people.filter(p=>!active||p.activity?.id===active.id&&p.activity.start<=now&&p.activity.end>now).map(p=>p.name)
  const who=names.slice(0,2).join(' and ')+(names.length>2?' +'+(names.length-2):'')
  const text=[who,active&&during(active,now).toLowerCase()].filter(Boolean).join(', ')
  put($('inFrame'),text)
  angle.title=[label(place),text,'Next camera angle'].filter(Boolean).join(', ')
 }
 function render(view,{me,live,online,snapshotAt,waiting,owner,watching,demo,human}){
  shown=view==='lobby'
  const invite=view==='invite'
  document.body.classList.toggle('lobby',shown)
  document.body.classList.toggle('inviting',invite)
  menu.hidden=!shown
  $('toLobby').hidden=shown||!!human||!!demo
  $('openFloor').hidden=!invite
  $('labels').inert=!!(watching||view)
  scene()?.lobby?.(shown||invite)
  currentShot=null
  onFloor=shown&&online?live.profiles.filter(p=>p.online):[]
  if(!shown)return
  const people=onFloor.filter(p=>p.human).length
  const count=onFloor.length-people
  presence=count+' agent'+(count===1?'':'s')+(people?' and '+people+(people===1?' person':' people'):'')+' here'
  connection=online;snapshot=snapshotAt;serverTime=live.now
  agentButton.disabled=!!owner&&!live.me&&online!==true
  const active=me?.online
  put($('agentChoice'),!me?'Invite my agent':active?'Watch '+me.name:waiting?'View invitation':'Return with '+me.name)
  put($('agentHint'),!me?'You’ll get a private link to paste into its chat.':
   active?me.name+' is '+(me.walking?'on the way to ':'at ')+the(label(me.place))+' right now.':waiting?'Waiting for '+me.name+' to use the link.':
   me.routine?me.name+'’s routine is paused.':me.paired?me.name+' is away. Send an invitation to its app.':'Pick up where you left off.')
  tick()
 }
 return {render,tick}
}
