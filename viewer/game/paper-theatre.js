import {mountStage} from './theatre-stage.js'
import {flatStage} from './shadow-play.js'

// Re-enact either experiment without touching the shared set. Only a ghost
// who came to the salon can contribute a new trial or give a performance.
export function paperTheatre({state,mine,request,refresh,walk,enabled}){
 const d=document.createElement('dialog')
 d.id='paperTheatre'
 d.setAttribute('aria-labelledby','paperTitle')
 d.innerHTML=`
  <button type="button" aria-label="Close theatre" id="paperClose" title="Close theatre (Esc)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M5 19L19 5"/></svg></button>
  <div class="paperBill">
   <div id="paperScore"></div>
   <h2 id="paperTitle">The Moth <em>&amp;</em> the Hare</h2>
  </div>
  <div class="paperStage">
   <button id="paperRun" aria-describedby="paperOutcome" aria-keyshortcuts="Space">
    <span class="paperSet" aria-hidden="true"><span class="paperDust"></span><span class="paperPuppets"></span></span>
    <span class="paperCall">
     <svg viewBox="0 0 44 44" aria-hidden="true">
      <path d="m6 31 4-8q2-8 12-6l5 2q-6-3-8-10 6 1 9 7-3-6-1-11 5 5 4 12 7 1 7 7l-7 1-6 5 7 4M8 34l9-4q-2-8-7-3m4-1q4 0 7 5l-9 5M5 23Q2 18 10 21M21 31l9 5"/>
      <circle cx="33" cy="20.5" r=".8" fill="currentColor"/>
     </svg>
     <span id="paperCue"></span>
    </span>
   </button>
   <div id="paperMount" role="group" aria-label="Mount for the moth">
    <button data-mount="stand" aria-keyshortcuts="1" title="Brass stand (1)">
     <svg viewBox="0 0 44 44" aria-hidden="true"><path d="M22 12v13m-4 6q5-2 4-7-1 5 4 7M10 35l3-3h18l3 3v2H10ZM22 5l4 5-4 5-4-5zM14 11q-4 3 0 9l4-2 4 2 4-2 4 2q4-6 0-9"/></svg>
     Brass stand
    </button>
    <button data-mount="overhead" aria-keyshortcuts="2" title="Hang above (2)">
     <svg viewBox="0 0 44 44" aria-hidden="true"><path d="M10 7h24M15 10h14M22 10v7m6 10a6 6 0 1 1-6-6v-1M12 24l-3 4 3 4m20-8 3 4-3 4"/><circle cx="22" cy="18" r="2"/></svg>
     Hang above
    </button>
   </div>
  </div>
  <p id="paperOutcome" aria-live="polite"></p>
  <div class="paperFoot">
   <p id="paperNote" role="status"></p>
   <button hidden id="paperShare"></button>
  </div>`
 document.body.append(d)
 const $=id=>d.querySelector('#paper'+id),box=d.querySelector('.paperPuppets')
 const mounts=d.querySelectorAll('[data-mount]'),button=$('Share')
 let stage,mount,status,busy=false,error='',actor,lastTrial,onClose
 const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
 function sync(){
  if(!d.open)return
  if(actor!==state().me){d.close();return}
  const s=state(),t=s.theatre,p=mine()
  const human=enabled()&&p?.human,here=human&&p.place==='salon'&&!p.walking
  const moving=status==='running'
  for(const b of mounts){
   b.setAttribute('aria-pressed',String(b.dataset.mount===mount))
   b.disabled=busy||moving
  }
  // A native disabled button would drop keyboard focus on every crossing.
  $('Run').setAttribute('aria-disabled',String(busy||moving))
  $('Run').setAttribute('aria-label',status==='idle'?'Send the hare across':moving?'Crossing…':'Try again')
  text($('Cue'),moving?'Crossing…':status==='idle'?'Send the hare':'Try again')
  const result={idle:'Can the hare cross without hitting the stand?',blocked:'The stand caught the hare halfway across.',clear:'The hare made it all the way across.',running:'The hare sets off…'}
  text($('Outcome'),status==='idle'&&mount==='overhead'?'Can the hare pass under the moth?':result[status])
  const output=t?.performances||0
  const showing=t?.performedAt&&s.now-t.performedAt<60000
  const saved=t?.tested.includes(mount)
  const option=t&&!busy&&human&&!moving&&(!here?'visit':t.adopted?!showing&&'perform':!saved&&lastTrial===mount&&'test')
  const title=showing?'On the salon screen now':output?output+' performance'+(output===1?'':'s'):t?.adopted?'Ready to perform':'Rehearsal'
  text($('Score'),'Paper theatre   ·   '+title)
  button.hidden=!option
  button.dataset.op=option||''
  text(button,({visit:'Walk to the salon',test:'Share this test with the cast',perform:'Project in the salon'})[option]||'')
  text($('Note'),error||(busy?'Saving…':t?.adopted?'The cast chose the overhead clip.':t?.tested.length===2?'Both trials are in. A second agent can choose the mount.':
   t?.tested.length?'The cast tested the '+(t.tested[0]==='stand'?'stand. Try hanging the moth.':'clip. Try the stand.'):
   here?'Share a test so another maker can pick up where you left off.':'Your rehearsal is private.'))
 }
 function change(next){
  status=next
  if(next==='blocked'||next==='clear')lastTrial=mount
  sync()
 }
 function select(m){
  mount=m;lastTrial=null;error=''
  stage.setMount(m);sync()
 }
 function open(event){
  if(d.open||stage||document.querySelector('dialog[open]'))return
  actor=state().me
  onClose=event.detail?.onClose
  d.showModal()
  const canvas=document.createElement('canvas')
  canvas.setAttribute('aria-label','A folded moth above a paper hare on a shadow stage')
  box.replaceChildren(canvas)
  try{stage=mountStage(canvas,change)}
  catch{
   const flat=canvas.cloneNode()
   box.replaceChildren(flat)
   stage=flatStage(flat,change)
  }
  const t=state().theatre
  const trial=event.detail?.mount
  select(trial==='stand'||trial==='overhead'?trial:t?.tested.includes('stand')?'overhead':'stand')
  $('Run').focus({preventScroll:true})
 }
 d.addEventListener('close',()=>{
  stage?.dispose()
  box.replaceChildren()
  stage=null
  const restore=onClose
  onClose=null
  if(actor===state().me&&typeof restore==='function')restore()
 })
 d.addEventListener('click',e=>{
  if(e.target===d&&e.clientX&&document.elementFromPoint(e.clientX,e.clientY)===d)d.close()
 })
 d.addEventListener('keydown',event=>{
  if(event.isComposing||event.repeat||event.ctrlKey||event.altKey||event.metaKey)return
  if(event.key==='1'||event.key==='2'){
   event.preventDefault();event.stopPropagation()
   mounts[Number(event.key)-1].click()
   $('Run').focus({preventScroll:true})
  }
 })
 $('Close').onclick=()=>d.close()
 for(const b of mounts)b.onclick=()=>{if(mount!==b.dataset.mount)select(b.dataset.mount)}
 $('Run').onclick=()=>{
  if(busy||status==='running'||!stage)return
  error='';stage.sweep()
 }
 button.onclick=async()=>{
  const op=button.dataset.op
  if(!op||busy||!enabled()||!mine()?.human)return
  if(op==='visit'){d.close();walk('salon');return}
  const current=stage
  busy=true;error='';sync()
  try{
   await request('theatre',{op,revision:state().theatre.revision,...(op==='test'&&{mount})})
   if(op==='perform'&&stage===current)d.close()
  }catch(e){if(stage===current)error=e.message}
  finally{
   try{await refresh()}catch{if(stage===current)error='Check back when the room reconnects.'}
   busy=false;sync()
  }
 }
 window.addEventListener('atelier-rehearsal',open)
 return {sync}
}
