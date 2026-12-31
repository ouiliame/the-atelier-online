import {teaView} from './tea-view.js'
import {practice,lengths} from './tea-cycle.js'
import {teaAudio,preloadTea} from './tea-sound.js'

const $=id=>document.getElementById(id)
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const labels={settle:'Settle in',in:'Breathe in',out:'Breathe out',return:'Return to the room',done:'Practice complete'}
const messages=[
 [0,5.9,'Let your hands rest. Feel their weight.'],
 [6,10,'Breathe in as the petals open.'],
 [10,15.8,'As you breathe out, let your shoulders soften.'],
 [16,20,'Feel the air at the tip of your nose.'],
 [20.8,25.3,'Notice how it feels on the way out.'],
 [29.9,35.7,'If your mind wanders, come back to the next breath.'],
 [46,50,'One more easy breath in.'],
 [50,53.5,'And let it go.'],
 [54.9,59.7,'Bring your attention back to the room.']
]
function guide(t,duration){
 const at=t<39?t:t>=duration-21?t-duration+60:-1
 return messages.find(([start,end])=>at>=start&&at<end)?.[2]||''
}
const svg=body=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+body+'</svg>'
const icons={
 pause:svg('<path d="M9 6v12M15 6v12" stroke-width="3.8"/>'),
 resume:svg('<path d="M7 5.4v13.2L18 12z" fill="currentColor"/>'),
 water:svg('<path d="M2 8q2.5 2.7 5 0t5 0 5 0 5 0M2 13q2.5 2.7 5 0t5 0 5 0 5 0M2 18q2.5 2.7 5 0t5 0 5 0 5 0"/>'),
 voice:svg('<path d="M3 10v4m4.5-8v12M12 3v18m4.5-14v10M21 10v4"/>'),
 lounge:svg('<path d="M3 18V7.5q0-2 2-2h14q2 0 2 2V18M1.5 18.5h21M12 6v12M3 11.5h18"/>'),
 bay:svg('<path d="M2 16l6-10 4 6 3-4 7 8zM3 20h18"/><circle cx="17" cy="4" r="1.5"/>')
}
export function meditation({ctx,leave,rest}){
 const el=$('teaSession')
 const view=teaView()
 preloadTea(ctx)
 const audio=teaAudio(ctx)
 let duration=lengths[0],start=performance.now(),t=0,paused=false,done=false,room=false
 let cue='',ended=false,sleep=false,previous='',cadence=matchMedia('(pointer:coarse)').matches?30:15
 const icon=Array.from({length:10},(_,i)=>'<ellipse cx="12" cy="7.5" rx="3" ry="5.8" transform="rotate('+i*36+' 12 12)"/>').join('')
 el.innerHTML=`
  <div class="teaTop">
   <h2>${svg(icon)}Tea lounge</h2>
   <div class="teaChoices">
    <button id="teaWorld" aria-label="View lounge" title="View lounge">${icons.lounge}<span>View lounge</span></button>
    <button id="teaLeave" title="Stand up (Esc)"><span>Stand up</span>${svg('<use href="#i-back"/>')}</button>
   </div>
  </div>
  <div class="teaWords">
   <h2 id="teaCue" aria-live="polite"></h2>
   <p id="teaPrompt"></p>
  </div>
  <div id="teaDock">
   <button id="teaVoice">${icons.voice}<span>Guide</span></button>
   <button id="teaPause" aria-pressed="false">
    <svg class="teaRing" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28" pathLength="100"/></svg>
    <span>${icons.pause}</span>
   </button>
   <button id="teaWater">${icons.water}<span>Water</span></button>
  </div>
  <div id="teaTimer">
   <button id="teaClock" aria-label="Change duration" title="Change duration" aria-expanded="false">
    ${svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')}<span id="teaTime"></span>${svg('<path d="m7 14 5-5 5 5"/>')}
   </button>
   <div id="teaLengths" role="group" aria-label="Practice length" hidden></div>
  </div>
  <div id="teaClosing" hidden>
   <button id="teaAgain">Begin again</button>
   <button id="teaStay">Stay seated</button>
  </div>`
 const pause=$('teaPause'),choices=$('teaLengths')
 const state=(button,pressed)=>button.setAttribute('aria-pressed',String(pressed))
 function options(show){
  choices.hidden=!show
  $('teaClock').setAttribute('aria-expanded',String(show))
  if(show)for(const [i,b] of [...choices.children].entries())state(b,duration===lengths[i])
 }
 function soundUI(){
  const status=audio.state('voice')+audio.state('water')
  if(previous===status)return
  previous=status
  for(const [id,button,name] of [['voice',$('teaVoice'),'Guide'],['water',$('teaWater'),'Water']]){
   const mode=audio.state(id)
   state(button,mode==='on')
   button.disabled=mode==='missing'
   button.title=(mode==='missing'?'Unavailable':mode==='on'?'Mute':'Enable')+' '+(id==='voice'?'spoken guide':'water sounds')
   button.setAttribute('aria-label',button.title)
   button.querySelector('span').textContent=mode==='unlock'?'Enable '+name.toLowerCase():name
  }
 }
 function showPause(){
  state(pause,paused)
  pause.title=paused?'Resume':'Pause';pause.setAttribute('aria-label',pause.title)
  pause.querySelector('span').innerHTML=paused?icons.resume:icons.pause
 }
 function hold(on){
  if(done)return
  paused=on
  if(on)audio.silence()
  else{start=performance.now()-t*1000;ctx?.resume().catch(()=>{})}
  showPause()
 }
 function length(n){
  options(false)
  if(duration===n)return
  if(t>=n-21||t>=duration-21){t=0;start=performance.now()}
  duration=n;text('teaTime',clock(Math.ceil(duration-t)));audio.silence()
 }
 for(const n of lengths){
  const b=document.createElement('button')
  b.textContent=n/60+(n===60?' minute':' minutes')
  b.onclick=()=>length(n);choices.append(b)
 }
 function finish(value){
  done=value
  for(const id of ['teaTimer','teaDock','teaWorld'])$(id).hidden=done
  $('teaClosing').hidden=!done
  el.classList.toggle('finished',done)
  if(done){audio.silence();options(false);$('teaAgain').focus({preventScroll:true})}
 }
 $('teaAgain').onclick=()=>{
  t=0;start=performance.now();finish(false);hold(false);el.focus({preventScroll:true})
 }
 $('teaStay').onclick=rest
 $('teaClock').onclick=()=>options(choices.hidden)
 $('teaLeave').onclick=leave
 $('teaVoice').onclick=()=>{audio.toggle('voice');soundUI()}
 $('teaWater').onclick=()=>{audio.toggle('water');soundUI()}
 $('teaWorld').onclick=()=>{
  room=!room
  const node=$('teaWorld'),title=room?'View bay':'View lounge'
  node.title=title;node.setAttribute('aria-label',title)
  node.innerHTML=(room?icons.bay:icons.lounge)+'<span>'+title+'</span>'
 }
 pause.onclick=()=>hold(!paused)
 function keys(e){
  if(e.ctrlKey||e.metaKey||e.altKey)return
  e.stopImmediatePropagation()
  if(e.repeat)return
  if(e.key==='Escape'){
   if(!choices.hidden)options(false)
   else leave()
  }else if(e.code==='Space'&&e.target.tagName!=='BUTTON'){
   e.preventDefault();hold(!paused)
  }
 }
 function hidden(){
  if(document.hidden){sleep=!paused&&!done;if(sleep)hold(true)}
  else if(sleep){sleep=false;hold(false)}
 }
 el.onpointerdown=e=>{if(!e.target.closest('#teaTimer'))options(false)}
 el.onpointermove=e=>{if(!paused&&!done)view.point(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)}
 el.onpointerleave=()=>view.point(0,0)
 window.addEventListener('keydown',keys,true)
 document.addEventListener('visibilitychange',hidden)
 document.body.classList.add('practising')
 $('game').inert=true
 el.hidden=false;el.focus({preventScroll:true});showPause();soundUI()
 function tick(now){
  if(!paused&&!done)t=Math.max(0,Math.min(duration,(now-start)/1000))
  if(t>=duration&&!done)finish(true)
  const frame=practice(t,duration)
  const next=paused?'Paused':labels[frame.cue]
  if(cue!==next){
   cue=next;text('teaCue',cue)
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('teaCue').animate([{opacity:.4},{opacity:1}],420)
  }
  text('teaPrompt',paused?'Resume when you’re ready.':done?'':guide(t,duration))
  text('teaTime',clock(Math.ceil(duration-t)))
  pause.style.setProperty('--left',100-t/duration*100)
  soundUI();audio.update(t,duration,paused||done)
  const roomVisible=view.needsRoom(frame,room)
  return {roomVisible,draw:renderer=>{if(!done)view.draw(renderer,frame,t,room)}}
 }
 function dispose(){
  if(ended)return
  ended=true;audio.silence();view.dispose()
  window.removeEventListener('keydown',keys,true)
  document.removeEventListener('visibilitychange',hidden)
  el.onpointerdown=el.onpointermove=el.onpointerleave=null
  el.hidden=true;el.classList.remove('finished');el.replaceChildren()
  document.body.classList.remove('practising')
  $('game').inert=false
 }
 return {tick,dispose,get cadence(){return paused?80:done?40:cadence}}
}
