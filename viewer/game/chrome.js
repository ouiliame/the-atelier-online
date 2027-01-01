// The room is the interface. Controls wait in the mount around the picture
// and leave while someone is only watching. Everything here changes a class,
// so a quiet screen costs the renderer nothing.
const faded='header,#tabs,#contextButtons,.lensButtons,#lensStats,#observerBar,#signs'
const steering=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
export function chrome({hold=()=>false,delay=4600}={}){
 const {body}=document,still=matchMedia('(prefers-reduced-motion: reduce)')
 let timer,titled,swallow=false,looking=false
 function sleep(){
  // Never take a control away from someone reading, typing, choosing with
  // the keyboard, or who asked their system for less movement.
  if(still.matches||hold()||document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea,select')||
   document.activeElement?.closest(faded)&&document.activeElement.matches(':focus-visible')){
   timer=setTimeout(sleep,delay);return
  }
  body.classList.add('quiet')
 }
 function wake(){
  clearTimeout(timer)
  if(body.classList.contains('quiet'))body.classList.remove('quiet')
  timer=setTimeout(sleep,delay)
 }
 document.addEventListener('pointerdown',e=>{
  looking=e.target.id==='studio'
  // The first touch on an empty edge of the picture brings the controls
  // back. It must not also press one that nobody could see.
  swallow=e.pointerType==='touch'&&body.classList.contains('quiet')&&!!e.target.closest(faded)
  if(!looking||e.pointerType==='touch')wake()
 },true)
 document.addEventListener('pointerup',()=>{looking=false},true)
 document.addEventListener('click',e=>{
  if(!swallow)return
  swallow=false;e.preventDefault();e.stopPropagation()
 },true)
 document.addEventListener('pointermove',()=>{if(!looking)wake()},{passive:true})
 document.addEventListener('focusin',wake)
 document.addEventListener('keydown',e=>{if(!steering.has(e.code))wake()},true)
 wake()
 // A change of shot names itself for a moment, even on a quiet screen.
 let card=''
 function title(key){
  if(key===card)return
  card=key
  clearTimeout(titled)
  body.classList.add('titled')
  titled=setTimeout(()=>body.classList.remove('titled'),5200)
 }
 return {wake,title}
}

// Single keys for the few verbs. A held modifier, an open page or a text
// field always wins.
export function keys(map){
 document.addEventListener('keydown',e=>{
  if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]')||
   e.target.closest?.('input,textarea,select,[contenteditable=true]'))return
  if(map[e.key.toLowerCase()]?.()){e.preventDefault()}
 })
}

// Names painted over the room. The scene supplies projected positions, and
// this only writes a transform. A sign gives way to a name or a face.
export function signs({root,places,choose,read}){
 const nodes=new Map(),note=document.createElement('button')
 note.id='note';note.hidden=true;note.onclick=()=>read(note.dataset.place);root.append(note)
 for(const p of places){
  if(p.id==='entry')continue
  const b=document.createElement('button')
  b.dataset.destination=p.id;b.append(p.label);b.hidden=true;b.onclick=()=>choose(p.id)
  root.append(b);nodes.set(p.id,b)
 }
 let limits={top:90,bottom:200,right:0}
 function place(id,x,y,visible,taken){
  const n=nodes.get(id)
  if(!n)return
  const half=n.half||60
  let hide=!visible||x<half+8||x>innerWidth-limits.right-half-8||y<limits.top||y>innerHeight-limits.bottom
  if(!hide)for(const q of nodes.values())if(q!==n&&!q.hidden&&Math.abs(q.y-y)<44&&Math.abs(q.x-x)<half+(q.half||60)){hide=true;break}
  if(!hide)for(const q of taken)if(y>q.y-46&&y<q.y+130&&Math.abs(q.x-x)<half+q.w/2){hide=true;break}
  if(n.hidden!==hide){
   n.hidden=hide
   if(!hide&&!n.half)n.half=n.offsetWidth/2
  }
  if(hide)return
  n.x=x;n.y=y
  n.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)'
 }
 // A paper slip where something was left, and a tally on every other sign.
 function leave(tally){
  for(const [id,n] of nodes){
   const text=tally.get(id)?.short||''
   if((n.dataset.left||'')===text)continue
   if(text)n.dataset.left=text;else delete n.dataset.left
   n.half=n.hidden?0:n.offsetWidth/2
  }
  for(const [id,{long}] of tally)notes.set(id,long)
  for(const id of [...notes.keys()])if(!tally.has(id))notes.delete(id)
 }
 const notes=new Map()
 function pin(id,x,y,visible){
  const text=notes.get(id)
  const hide=!text||!visible||x<120||x>innerWidth-limits.right-120||y<limits.top||y>innerHeight-limits.bottom
  if(note.hidden!==hide)note.hidden=hide
  if(hide)return
  if(note.textContent!==text){note.textContent=text;note.dataset.place=id}
  note.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)'
 }
 return {place,leave,pin,limit:next=>{limits={...limits,...next}}}
}
