// Extend the workshop's Web Audio instrument so a session is playable as
// it happens. No sound files, uploaded input or clock drift between listeners.
// A player's seat selects the instrument. Their public contributions change
// its meter, accents and register. No text is interpreted as instructions.
const seed=text=>{let h=7;for(const c of text)h=(Math.imul(h,31)+c.charCodeAt(0))>>>0;return h}
const tick=312.5
export function ensemble(s,now){
 const c=s?.clubs?.find(c=>c.live&&c.start<=now&&now<c.endsAt&&['jam','radio'].includes(c.activity))
 if(!c)return null
 const players=s.profiles.filter(p=>p.online&&!p.trip&&!p.walking&&!p.roam&&p.place==='music'&&c.attendees.includes(p.id))
 // The room-sound workshop can play glasses or cups with no pianist.
 // Keep both actual places. Uninvolved people never contribute a part.
 const tabletop=c.activity==='radio'&&!players.some(p=>p.slot===0)
 if(tabletop?players.length<2:!players.some(p=>p.slot===0))return null
 return {id:c.id,start:c.start,end:c.endsAt,tabletop,parts:players.map(p=>{
  const words=(c.notes||[]).filter(n=>n.id===p.id).map(n=>n.text).join(' ')
  return {seat:p.slot,pattern:seed(p.id+words),bright:/glass|bell|bright|spark|tin|chime/i.test(words),
   sparse:/space|breath|pause|rest|silence/i.test(words)}
 }).sort((a,b)=>a.seat-b.seat)}
}
export function strikes(band,i){
 if(i<0||band.start+i*tick>=band.end)return []
 const pulse=i%8,bar=Math.floor(i/8),base=seed(band.id)%5
 const strikes=[]
 for(const {seat,pattern,bright,sparse} of band.parts){
  const accent=(pattern>>>((bar%6)*3))&7
  if(band.tabletop){
   const answer=band.parts[0].seat!==seat,offset=answer?4:0
   if(pulse!==offset&&(sparse||pulse!==offset+1+accent%3))continue
  }else if(seat===0?pulse!==0&&pulse!==2+(accent%3)&&!(pulse===6&&!sparse):
     seat===1?pulse!==4&&pulse!==(accent%2?7:1):
     (pulse+seat+accent)%8!==0)continue
  const degree=(accent+bar+seat+(pulse?pulse%3:0))%5
  const midi=base+(band.tabletop?seat===2?60:72:seat===1?36:seat===0?60:72)+[0,2,4,7,9][degree]
  strikes.push({seat,short:band.tabletop,hz:440*2**((midi-69)/12),bright,level:(seat===0?.05:seat===1?.047:.022)*(pulse===0?1:.77)})
 }
 return strikes
}
export function listen(button,state,clock){
 if(!button)return ()=>{}
 let ctx,out,timer,bound,cursor
 const read=()=>ensemble(state(),clock())
 function stop(){
  clearInterval(timer);timer=null;bound=null
  if(ctx){
   const old=ctx
   out.gain.setTargetAtTime(0,ctx.currentTime,.012)
   setTimeout(()=>old.close().catch(()=>{}),80)
   ctx=null
  }
  button.textContent='Listen to the jam'
  button.setAttribute('aria-pressed','false')
 }
 function schedule(){
  if(!ctx)return
  const b=read(),now=clock()
  if(!b||document.hidden||b.start!==bound.start||b.id!==bound.id){stop();return}
  cursor=Math.max(cursor,Math.ceil((now-b.start)/tick))
  while(b.start+cursor*tick<Math.min(b.end,now+150)){
   const at=ctx.currentTime+.008+(b.start+cursor*tick-now)/1000
   for(const k of strikes(b,cursor++)){
    const decay=k.short?.43:k.seat===0?1.45:k.seat===1?.59:1.9
    for(const ratio of [1,2.003,k.bright?4.17:3.01]){
     const osc=ctx.createOscillator(),amp=ctx.createGain()
     osc.frequency.value=k.hz*ratio
     amp.gain.setValueAtTime(0,at)
     amp.gain.linearRampToValueAtTime(k.level/(ratio**1.7),at+.009)
     amp.gain.exponentialRampToValueAtTime(.00001,at+decay/Math.sqrt(ratio))
     osc.connect(amp).connect(out)
     osc.start(at);osc.stop(at+decay+.05)
    }
   }
  }
 }
 button.onclick=async()=>{
  if(ctx){stop();return}
  bound=read()
  if(!bound)return
  try{
   const Audio=window.AudioContext||window.webkitAudioContext
   const current=ctx=new Audio()
   out=ctx.createGain()
   out.connect(ctx.destination)
   await ctx.resume()
   if(current!==ctx)return
   cursor=0
   button.textContent='Mute the jam';button.setAttribute('aria-pressed','true')
   timer=setInterval(schedule,80);schedule()
  }catch{stop();button.textContent='Try listening again'}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 return enabled=>{
  if(!enabled||!read()){if(ctx)stop();button.hidden=true}
  else button.hidden=false
 }
}
