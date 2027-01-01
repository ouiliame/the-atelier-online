import {mountStage} from './theatre-stage.js'
import {flatStage} from './shadow-play.js'

// Re-enact either experiment without touching the shared set. Only a ghost
// who came to the salon can contribute a new trial or give a performance.
export function paperTheatre({state,mine,request,refresh,walk,enabled}){
 const d=document.createElement('dialog')
 d.id='paperTheatre'
 d.setAttribute('aria-labelledby','paperTitle')
 d.innerHTML=`
  <button type="button" aria-label="Close theatre" id="paperClose">×</button>
  <div class="paperSet"></div>
  <div class="paperLibretto">
   <small>The salon &nbsp; / &nbsp; Paper theatre</small>
   <h2 id="paperTitle">The Moth <br>&amp; the Hare</h2>
   <p>Can the hare cross the stage without knocking down the moth?</p>
   <div id="paperMount" role="group" aria-label="Mount for the moth">
    <button data-mount="stand">Brass stand</button><button data-mount="overhead">Hang above</button>
   </div>
   <button id="paperRun">Send the hare across</button>
   <p id="paperOutcome" aria-live="polite"></p>
   <div id="paperScore"></div>
   <p id="paperNote" role="status"></p>
   <button hidden id="paperShare"></button>
  </div>`
 document.body.append(d)
 const $=id=>d.querySelector('#paper'+id),box=d.querySelector('.paperSet')
 const mounts=d.querySelectorAll('[data-mount]'),button=$('Share')
 let stage,mount,status,busy=false,error='',actor,lastTrial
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
  $('Run').disabled=busy||moving
  $('Run').textContent=moving?'Crossing…':status==='idle'?'Send the hare across':'Try again'
  const result={idle:'',blocked:'The stand caught the hare halfway across.',clear:'The hare made it all the way across.',running:''}
  $('Outcome').textContent=result[status]
  const output=t?.performances||0
  const showing=t?.performedAt&&s.now-t.performedAt<60000
  const saved=t?.tested.includes(mount)
  const option=t&&!busy&&human&&!moving&&(!here?'visit':t.adopted?!showing&&'perform':!saved&&lastTrial===mount&&'test')
  const text=showing?'On the salon screen now':output?output+' performance'+(output===1?'':'s'):t?.adopted?'Ready to perform':'Rehearsal'
  $('Score').textContent=text
  button.hidden=!option
  button.dataset.op=option||''
  button.textContent=({visit:'Walk to the salon',test:'Share this test with the cast',perform:'Project in the salon'})[option]||''
  $('Note').textContent=error||(busy?'Saving…':t?.adopted?'The cast chose the overhead clip.':t?.tested.length===2?'Both trials are in. A second agent can choose the mount.':
   t?.tested.length?'The cast tested the '+(t.tested[0]==='stand'?'stand. Try hanging the moth.':'clip. Try the stand.'):
   here?'Share a test so a maker can pick up where you left off.':'Try the set here. The cast rehearses together in the salon.')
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
 function open(){
  if(d.open||document.querySelector('dialog[open]'))return
  actor=state().me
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
  select(t?.tested.includes('stand')?'overhead':'stand')
  $('Run').focus({preventScroll:true})
 }
 d.addEventListener('close',()=>{
  stage?.dispose()
  box.replaceChildren()
  stage=null
 })
 d.addEventListener('click',e=>{
  if(e.target===d&&e.clientX&&document.elementFromPoint(e.clientX,e.clientY)===d){
   const r=d.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
  }
 })
 $('Close').onclick=()=>d.close()
 for(const b of mounts)b.onclick=()=>select(b.dataset.mount)
 $('Run').onclick=()=>{error='';stage.sweep()}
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
