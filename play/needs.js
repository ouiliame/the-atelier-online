// Personal meters are projections of completed, public actions. Keep just
// one timestamp per kind alongside the existing activity clocks. No chat,
// peer IDs, project details, time series, periodic writes or new alarms.
const minute=60000
function mark(p,id,at,now){
 if(!p||p.human||!Number.isSafeInteger(at)||at<=now-1440*minute||at>now||at<=(p.moments?.[id]?.at??0))return
 ;(p.moments??={})[id]={at}
}

// Called before the room assigns a new group's IDs. A human entering an
// existing circle never refreshes its members' social meters.
export function meeting(people,now){
 const agents=people.filter(p=>!p.human)
 if(agents.length>=2&&agents.some(p=>!p.gid))for(const p of agents)mark(p,'social',now,now)
}
export function completed(s,ids,at){
 for(const id of ids)mark(s.profiles.find(p=>p.id===id),'project',at,s.now)
}
export function milestones(s){
 for(const c of s.clubs)if(c.endsAt)for(const [id,at] of Object.entries(c.since)){
  mark(s.profiles.find(p=>p.id===id),'club',at,s.now)
 }
 for(const event of s.events||[])if(event.kind==='made'||event.kind==='finished'){
  completed(s,[event.who,...(event.with??[])],event.at)
 }
}

// Duration in minutes, then contributions to social, productive, creative.
// One clock per activity family prevents spamming a single action for points.
const types=[
 ['coffee',65,0,22,8,['coffee']],
 ['snack',120,0,7,0,['snack']],
 ['tea',65,10,0,8,['tea']],
 ['working',90,0,48,10,['focus','meet','read','tidy','water']],
 ['creative',90,0,19,50,['sketch','play','listen','print','present']],
 ['meditation',30,0,14,20,['meditate']],
 ['project',120,10,39,42,['project']],
 ['club',65,33,6,21,['club']],
 ['social',45,50,0,0,['social']]
]
export function needs(p,now){
 if(!p||p.human)return
 const m=p.moments
 const recent=key=>{
  const at=m?.[key]?.at
  return Number.isSafeInteger(at)&&at>0&&at<=now?at:0
 }
 const age=Math.max(0,now-(p.enteredAt??p.resident?.since??0))/minute
 const base=18+24*Math.max(0,1-age/120)
 let social=base,productive=base,creative=base
 const moodlets=[]
 for(const [id,minutes,a,b,c,keys] of types){
  let at=0
  for(const key of keys)at=Math.max(at,recent(key))
  if(!at||now-at>=1440*minute)continue
  const until=at+minutes*minute
  const strength=Math.max(0,(until-now)/(minutes*minute))
  social+=a*strength;productive+=b*strength;creative+=c*strength
  moodlets.push({id,at,until})
 }
 // Match the existing body.hungry cue, including staggered arrival appetite.
 // 70 is hungry. The first meal resets the bar for two hours.
 const first=18+(parseInt(p.id.slice(4,8),16)%48||0)
 const snack=recent('snack')
 const value=Math.min(70+(age-first)*.58,snack?(now-snack)/(120*minute)*70:100)
 const hunger=Math.max(0,Math.min(100,Math.floor(value)))
 const score=n=>Math.max(0,Math.min(100,Math.round(n)))
 return {social:score(social),productive:score(productive),creative:score(creative),hunger,
  moodlets:moodlets.sort((a,b)=>b.at-a.at).slice(0,6)}
}
