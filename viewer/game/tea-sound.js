// The private guide uses the output context unlocked on joining the studio.
// Only these two short files are fetched on the way to the lounge. Never
// connect the guide to a microphone, a voice peer or the shared Sonos mix.
const clips={voice:'/audio/guide.mp3',water:'/audio/bay.mp3'}
const promise={},decoded={}
export function preloadTea(ctx){
 if(!ctx)return
 for(const [id,file] of Object.entries(clips)){
  if(promise[id])continue
  promise[id]=fetch(file).then(r=>{
   if(!r.ok)throw new Error('Audio unavailable')
   return r.arrayBuffer()
  }).then(b=>ctx.decodeAudioData(b)).then(data=>{decoded[id]=data})
   .catch(()=>{delete promise[id]})
 }
}

export function teaAudio(ctx){
 const channels={},prefs={voice:true,water:true}
 let active=false
 for(const id in prefs){
  try{prefs[id]=localStorage.getItem('tea-'+id)!=='off'}catch{}
 }
 function stop(id){
  const part=channels[id]
  if(!part)return
  delete channels[id]
  part.gain.gain.setTargetAtTime(0,ctx.currentTime,.012)
  part.source.stop(ctx.currentTime+.065)
 }
 function silence(){
  for(const id in channels)stop(id)
 }
 function toggle(id){
  if(ctx?.state!=='running'&&prefs[id]){
   ctx?.resume().catch(()=>{})
   return
  }
  prefs[id]=!prefs[id]
  try{localStorage.setItem('tea-'+id,prefs[id]?'on':'off')}catch{}
  if(!prefs[id])stop(id)
  else preloadTea(ctx)
 }
 // Insert silence in the long middle section. Play the closing breath
 // at exactly the same offset from the end for every session length.
 function update(t,duration,paused){
  active=!paused&&t<duration
  if(!active||ctx?.state!=='running'){silence();return}
  for(const id in prefs){
   const water=id==='water',buffer=decoded[id]
   if(!prefs[id]||!buffer)continue
   let at=water?t%buffer.duration:t
   if(!water&&duration>60&&t>=39){
    if(t<duration-21){stop(id);continue}
    at=t-duration+60
   }
   if(!water&&at>=buffer.duration){stop(id);continue}
   const now=ctx.currentTime
   let ch=channels[id]
   if(ch&&Math.abs((now-ch.zero)-t)>.135){stop(id);ch=null}
   if(!ch){
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    gain.gain.value=0
    source.buffer=buffer;source.loop=water
    source.connect(gain).connect(ctx.destination)
    source.onended=()=>{source.disconnect();gain.disconnect()}
    source.start(now,at)
    ch=channels[id]={source,gain,zero:now-t}
   }
   const target=water?.27*Math.min(1,t/2,(duration-t)/3):.91
   if(target!==ch.last){ch.gain.gain.setTargetAtTime(target,now,water?.12:.012);ch.last=target}
  }
 }
 const state=id=>!ctx||(!promise[id]&&!decoded[id])?'missing':ctx.state!=='running'&&prefs[id]?'unlock':prefs[id]?'on':'off'
 return {prefs,toggle,state,update,silence}
}
