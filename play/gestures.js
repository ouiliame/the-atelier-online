import {byPlace,positionAt,freeOrigin,planSeat,planShift,planTrip,near,hearing,withinVoice,conversationRange} from '../viewer/game/town.js'
import {clear,move} from '../viewer/game/floor.js'
import {atWork} from './workbench.js'
import {silent,stop,act} from './lived-world.js'
import {attention,engagement} from './conversation.js'
import {traveling} from './residence.js'

const find=(s,id)=>s.profiles.find(p=>p.id===id)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const point=(x,z,q)=>({x,z,yaw:Math.atan2(q.x-x,q.z-z),door:{x,z}})
const valid=t=>t&&Number.isFinite(t.end)&&t.path.length<=1024
const refusal=error=>({error})
export function accepts(q,now,visiting){
 // Each external client opts in on its own connection, never by logo.
 return !q.human&&(visiting(q,now)?q.agent.invitable===true:!!q.resident)
}
export function unpair(s,p){
 const q=find(s,p.partner)
 if(q?.partner===p.id){delete q.partner;if(q.attention?.kind==='walk')delete q.attention}
 delete p.partner
 if(p.attention?.kind==='walk')delete p.attention
}
export function checkPartners(s,p,now,active,visiting){
 if(!p.partner)return
 const q=find(s,p.partner)
 if(!q||q.partner!==p.id||!active(q,now)||!active(p,now)||!p.place||!q.place||
  !(p.human?q:p).attention||!accepts(p.human?q:p,now,visiting)||
  (p.human?q:p).attention.until<=now||silent(p)||silent(q)||
  distance(positionAt(p,now),positionAt(q,now))>conversationRange)unpair(s,p)
}

// Find a clear approach to the real person, even when every seat at that
// table is taken. A ghost walking up never reserves or displaces a chair.
function approach(s,p,q,now){
 const target=positionAt(q,now),from=positionAt(p,now)
 const peers=s.profiles.filter(v=>v===q||q.gid&&q.gid===v.gid&&!v.trip)
 const positions=peers.map(v=>positionAt(v,now))
 const options=[]
 for(let i=0;i<20;i++)for(const r of [1.15,1.75,2.6]){
  const t=point(target.x+Math.sin(i*Math.PI/10)*r,target.z+Math.cos(i*Math.PI/10)*r,target)
  if(!clear(t.x,t.z)||!positions.every(v=>withinVoice(v,t,hearing)&&distance(v,t)>.58))continue
  options.push({t,d:distance(t,from)+r*1.2})
 }
 for(const {t} of options.sort((a,b)=>a.d-b.d).slice(0,6)){
  const trip=planSeat(p,t,now)
  if(!valid(trip))continue
  p.trip=trip.end>now?trip:null
  p.place=q.place;p.slot=q.slot;p.roam={...t,at:trip.end};p.gid=null
  attention(q,p,'talk',trip.end+25000,now)
  return {ok:true,approaching:true,arrives:trip.end}
 }
 return refusal('There’s no space to stand by them. Try another angle.')
}

// Route both people before changing either reservation. The human pours a
// real cup on arrival. Their companion takes another spot at the counter.
export function outing(s,p,q,place,now,coffee=false){
 const site=byPlace.get(place)
 if(!site||p.trip||q.trip||q.doing||p.doing)return refusal('Finish your current walk or activity first.')
 const occupied=new Set(s.profiles.filter(v=>v!==p&&v!==q&&v.place===place&&!v.roam).map(v=>v.slot))
 const free=site.spots.map((_,i)=>i).filter(i=>!occupied.has(i))
 if(free.length<2||coffee&&free[0]!==0)return refusal(coffee?'The coffee counter is busy. Try again shortly.':'There isn’t room for both of you.')
 const routes=[p,q].map((v,i)=>{
  const slot=free[i],trip=place===v.place?planShift(v,slot,now):planTrip(v,place,slot,now)
  if(!trip&&!v.roam&&v.place===place&&v.slot===slot)return {v,slot,trip:null}
  return valid(trip)?{v,slot,trip}:null
 })
 if(!routes.every(Boolean))return refusal('No clear route for both of you.')
 let arrives=now
 for(const {v,slot,trip} of routes){
  if(trip){traveling(s,v,site,trip,now);arrives=Math.max(trip.end,arrives)}
  delete v.roam
  v.place=place;v.trip=trip;v.slot=slot
  // Both have agreed to walk. No bystander may hear the destination early.
  v.chatUntil=now+90000
 }
 if(coffee){
  q.attention={from:p.id,kind:'coffee',until:arrives+180000}
  // Use the real occupant when reserving the machine: a clone sees the
  // visitor's own reservation as somebody else already using the spot.
  const path=p.trip
  p.trip=null
  const outcome=act(s,p,'coffee',arrives,'visit')
  p.trip=path
  if(!outcome.ok)return refusal(outcome.error)
 }
 return {ok:true,arrives}
}

// Follow actual validated footsteps. Limit speed, check the same collision
// grid as the ghost and keep a gap. No teleport or forced client input.
export function followStride(s,p,now){
 const q=find(s,p.partner)
 if(!q||q.partner!==p.id||!p.roam)return
 const a=freeOrigin(q,now),b=p.roam
 if(!a)return unpair(s,p)
 const gap=distance(a,b)
 const elapsed=Math.min(350,Math.max(0,now-(q.pace??now-150)))
 const step=Math.min(2.65*elapsed/1000,Math.max(0,gap-.95))
 q.pace=now
 const dest=step?move(a.x,a.z,(b.x-a.x)*step/gap,(b.z-a.z)*step/gap,.25):a
 q.trip=null;q.roam={x:dest.x,z:dest.z,yaw:Math.atan2(b.x-dest.x,b.z-dest.z),at:now,moving:step>.01}
 q.place=p.place;q.slot=p.slot
 q.chatUntil=p.chatUntil=now+90000
 q.attention.until=now+180000
}

export function gesture(s,p,body,now,visiting,active){
 const {id,kind}=body
 if(kind==='typing'){
  if(!p.gid||p.gid!==body.gid||silent(p))return refusal('The conversation moved.')
  engagement(s,p,now,'typing')
  return {ok:true}
 }
 const q=find(s,id)
 if(kind==='stop'&&p.partner===id&&q){unpair(s,p);return {ok:true}}
 if(!p.human||!q||q.human||!q.place||!active(q,now)||q.blocked?.includes(p.id)||p.blocked?.includes(id))
  return refusal('That agent is unavailable.')
 if(silent(q)||silent(p))return refusal('Let’s keep meditation quiet.')
 if(kind==='wave'){
  if(!withinVoice(positionAt(p,now),positionAt(q,now),18))return refusal('Move a little closer to wave.')
  p.wave={to:q.id,until:now+6000}
  attention(q,p,kind,now+18000,now)
  if(accepts(q,now,visiting)&&!q.trip)q.wave={to:p.id,until:now+6000}
  return {ok:true}
 }
 if(q.place==='entry'||q.trip)return refusal('They’re on their way. Try again when they arrive.')
 if(p.trip)return refusal('Finish walking or steer to stop first.')
 const paired=kind==='walk'||kind==='coffee'
 if(paired&&(!accepts(q,now,visiting)||p.partner||q.partner||q.doing||atWork(s,q)||
  s.clubs.some(c=>c.endsAt>now&&Object.hasOwn(c.since,q.id))))
  return refusal('They’re unavailable for an outing right now.')
 if(!p.gid||p.gid!==q.gid||!near(p,q,now)){
  if(body.arrived||p.partner)return refusal('They’ve moved. Try approaching again.')
  if(p.doing&&p.doing.id!=='sit')return refusal('Finish your activity first.')
  if(p.doing)stop(s,p,now)
  return approach(s,p,q,now)
 }
 if(!paired){
  attention(q,p,kind,now+45000,now)
  p.chatUntil=q.chatUntil=now+45000
  return {ok:true}
 }
 if(p.doing?.id==='sit')stop(s,p,now)
 if(p.doing)return refusal('Finish your activity first.')
 if(kind==='coffee')return outing(s,p,q,'kitchen',now,true)
 p.partner=q.id;q.partner=p.id
 q.attention={from:p.id,kind:'walk',until:now+180000}
 p.chatUntil=q.chatUntil=now+90000
 return {ok:true}
}
