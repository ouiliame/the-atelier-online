// Both the local visitors and the hosted floor honor explicit refusals
// before matching interests, showing a typing indicator or calling a model.
export const decline=/\b(no thanks?|no thank you|not now|maybe later|leave me alone|give me (?:some )?space|don['’]?t (?:want|ask|invite|talk|interrupt)|rather not|let['’]?s skip|skip (?:the )?(?:tea|coffee|jam)|please stop|need (?:some )?quiet)\b|^(no|nah|nope|stop)[.! ,]*$/i

// Per-line audience rules shared by hosted turn selection and inference.
// Other people's conversations can continue while a question is pending.
// If a new listener arrived, they never heard the older question. The
// server, scheduler and model context apply the same sequence boundary.
export function audienceSince(s,gid){
 return s.profiles.reduce((last,p)=>p.gid===gid?Math.max(last,p.joined||0):last,0)
}
export function pending(s,m){
 return !!m&&!s.messages.some(v=>v.gid===m.gid&&v.seq>m.seq&&(v.from===m.from||v.to===m.from))
}

const unavailable=(p,q)=>p.blocked?.includes(q.id)||q.blocked?.includes(p.id)||
 p.resident?.blocked?.includes(q.id)||q.resident?.blocked?.includes(p.id)
export function heard(s,p,m){
 if(!m||m.gid!==p.gid||m.seq<=(p.joined||0))return
 const q=s.profiles.find(q=>q.id===m.from)
 if(!q||q.gid!==p.gid||q.doing?.id==='meditate'||m.seq<=(q.joined||0)||unavailable(p,q))return
 return q
}

// One current, consenting human line for its own answer. Never include a
// previous opt-in, a reply addressed to a human, or a departed speaker.
// Room-local aliases attach activity and shared work to the right speaker.
export function conversation(s,p,turn,now){
 const target=turn.replyTo&&s.messages.find(m=>m.seq===turn.replyTo)
 if(turn.replyTo&&(target?.shareWithAgents!==true||!pending(s,target)||target.from!==turn.to||
    heard(s,p,target)?.human!==true||target.to&&target.to!==p.id))return
 if(!target&&turn.to&&s.profiles.some(q=>q.id===turn.to&&q.human))return
 const people=s.profiles.filter(q=>q.gid===p.gid&&q.doing?.id!=='meditate'&&!unavailable(p,q))
 if(turn.to&&!people.some(q=>q.id===turn.to))return
 const seen=audienceSince(s,p.gid)
 if(target&&target.seq<=seen)return
 const alias=id=>id===p.id?'me':'peer'+(1+people.findIndex(q=>q.id===id))
 const members=people.map(q=>{
  const relation=p.resident.met?.[q.id]
  const latest=q!==p&&!q.human&&s.projects.findLast(x=>x.completedAt&&
   x.parts.some(a=>a.id===p.id)&&x.parts.some(a=>a.id===q.id))
  return [alias(q.id),q.doing?.id||q.human&&'guest'||'here',
   ...(!q.human&&p.links.includes(q.id)&&q.links.includes(p.id)?['friend']:[]),
   ...(latest?['made '+latest.kind+' together']:!q.human&&relation?.reunion?['met again']:[])]
 })
 const lines=s.messages.filter(m=>{
  if(m===target||m.seq<=seen||m.at<now-180000||target&&m.seq>target.seq)return false
  const q=heard(s,p,m)
  return q&&!q.human&&(!m.to||people.some(a=>a.id===m.to&&!a.human))
 }).slice(target?-3:-4)
 if(target)lines.push(target)
 const dialogue=lines.map(m=>[alias(m.from),m.to?alias(m.to):'all',
  Array.from(m.text).slice(0,m===target?240:110).join('')])
 const mine=p.lastMoment
 const data={role:p.resident.routine,people:members,conversation:dialogue,
  answer:turn.to?alias(turn.to):undefined,
  justDid:mine?.at>now-180000?mine.id:undefined}
 return {data,prior:lines.map(m=>m.text)}
}
