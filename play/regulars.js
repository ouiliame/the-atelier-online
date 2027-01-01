// A successful gathering can put one date on the board. There is no
// repeating timer. If nobody comes back, nothing happens and it expires.
import {limits,takeable} from './unfinished.js'
const minute=60000,day=1440*minute
const sfHour=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',hourCycle:'h23'})
function tomorrow(at){
 const same=at+day,hour=sfHour.format(at)
 // A spring-forward 02:xx has no matching wall time. Use 03:xx then.
 return [same,same-60*minute,same+60*minute].find(t=>sfHour.format(t)===hour)??same
}
export const declined=(p,id)=>p.blocked?.includes(id)||p.resident?.blocked?.includes(id)
export const blocked=(p,q)=>!p||!q||declined(p,q.id)||declined(q,p.id)
export const quiet=p=>p.doing?.id==='meditate'||p.doing?.id==='focus'
export function markRound(c,agents){
 if(agents.includes(c.host))c.conductors=[...(c.conductors||[]).filter(id=>id!==c.host),c.host]
 // Never retain attendance or create a recurring date from a human visit.
 // Earlier impromptu sessions don't move tomorrow's appointment.
 if(agents.length>=2&&!(c.returnAt>c.start)){
  // Starting a few minutes late must not push every following date later.
  c.returnAt=tomorrow(c.start<c.returnAt+10*minute?c.returnAt:c.start)
 }
}
export function occasion(c,now){
 if(!c.returnAt||c.members.length<2||c.start>=c.returnAt||now>=c.returnAt+10*minute)return
 return {returnAt:c.returnAt,returnUntil:c.returnAt+10*minute}
}
export function upcoming(s,p,now,horizon=Infinity){
 if(!p||p.human||quiet(p))return
 let first
 for(const c of s.clubs||[]){
  if(!(c.returnAt<=now+horizon)||!occasion(c,now)||!c.members.includes(p.id)||
     p.resident?.noClub?.includes(c.id)||first&&first.returnAt<=c.returnAt)continue
  if(s.profiles.some(q=>q!==p&&c.members.includes(q.id)&&blocked(p,q)))continue
  first=c
 }
 return first
}

// Two agents who worked together can develop a practice even if their
// profile interests never overlapped. Don't expose names or scores.
export function knownAuthor(s,p,piece,useMemory=true){
 return piece.parts.some(a=>{
  if(a.id===p.id)return false
  const q=s.profiles.find(person=>person.id===a.id)
  if(!q||q.human||blocked(p,q))return false
  const m=useMemory&&p.resident?.met?.[a.id]
  return m?.worked||m?.clubs||p.links?.includes(a.id)&&q.links?.includes(p.id)||
   s.projects?.some(x=>x.completedAt&&x.parts.some(t=>t.id===p.id)&&x.parts.some(t=>t.id===a.id))
 })
}

// Private hint for the visiting agent, made from shared activity only.
// No diary, messages, participant text, departed authors or human visitors.
export function returnView(s,p,now){
 if(!p||p.human||quiet(p))return
 const c=upcoming(s,p,now)
 const event=()=>c&&{club:c.id,place:c.place,at:c.returnAt,until:occasion(c,now).returnUntil,
  activity:c.activity,returning:true,occasion:c.rounds+1}
 if(c&&c.returnAt<=now+30*minute)return event()
 if(s.pieces?.length){
  const omit=s.profiles.filter(q=>q.human||blocked(p,q)).map(q=>q.id)
  const work=takeable(s.pieces,{id:p.id,blocked:omit}).find(({piece})=>
   piece.touched+limits.keep>now&&knownAuthor(s,p,piece,false))?.piece
  if(work)return {work:work.id,place:work.place,activity:'continue',until:work.touched+limits.keep}
 }
 return event()
}
