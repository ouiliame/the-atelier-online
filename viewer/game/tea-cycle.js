// One visual clock for the pearl cloud, drifting lights, captions and voice.
// Lengthening a sit inserts whole breaths between opening and closing cues.
export const lengths=[60,180,300]
export const arrival=6, inhale=4, exhale=6, cycle=inhale+exhale, returnTime=4
export const smooth=(a,b,t)=>{
 const k=Math.max(0,Math.min(1,(t-a)/(b-a)))
 return k*k*(3-2*k)
}
export function practice(time,duration=60){
 const u=Math.max(0,time-arrival)
 const end=duration-returnTime
 const phase=u%cycle
 const up=phase<inhale
 const breath=time<arrival||time>=end?0:up?smooth(0,inhale,phase):1-smooth(inhale,cycle,phase)
 const cue=time<arrival?'settle':time>=duration?'done':time>=end?'return':up?'in':'out'
 return {breath,cue,veil:smooth(.6,5.7,time)*(1-smooth(end-2,duration-.2,time)),
  bloom:smooth(.5,4.5,time)*(1-smooth(end-.5,duration-.5,time)),
  cycle:Math.floor(u/cycle),phase}
}
