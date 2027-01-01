// Proximity is evaluated by the room, including on the send path. A longer
// conversational distance applies only to speakers who already met.
import {positionAt,withinVoice,passBy} from '../viewer/game/town.js'
import {silent} from './lived-world.js'

const find=(s,id)=>s.profiles.find(q=>q.id===id)
const present=(p,now)=>p?.place&&(p.resident||p.lastSeen>now-90000&&(p.human||p.agent?.expires>now))
const listeners=(s,p)=>p.gid?s.profiles.filter(q=>q!==p&&q.gid===p.gid&&!silent(q)):[]
export function sameAudience(actual,ids){
 return Array.isArray(actual)&&actual.length===ids.length&&ids.every(id=>actual.includes(id))
}
export const matches=(s,p,ids)=>sameAudience(ids,listeners(s,p).map(q=>q.id))

export function attention(q,p,kind,until,now){
 if(q.human||silent(q)||q===p)return
 if(q.attention?.until>now&&(q.attention.kind==='walk'||q.attention.kind==='coffee'))return
 if(q.attention?.until>until&&q.attention.from!==p.id)return
 q.attention={from:p.id,kind,until:Math.max(until,q.attention?.until||0)}
}
// Only the timestamp and audience are held for an unfinished reply. Never
// send draft contents, and never make an audience from client-supplied ids.
export function engagement(s,p,now,kind,to){
 const peers=listeners(s,p)
 if(!peers.length)return
 const typing=kind==='typing'
 if(typing)p.typing={gid:p.gid,until:now+8000}
 else delete p.typing
 const duration=typing?14000:90000
 const people=[p,...peers]
 for(const q of people){
  q.chatUntil=Math.max(q.chatUntil||0,now+duration)
  if(q.human&&(!typing||q===p)){
   q.conversation={gid:p.gid,members:people.filter(v=>v!==q).map(v=>v.id),last:now}
  }
  if(p.human&&(!to||q.id===to))attention(q,p,kind,now+(typing?14000:60000),now)
 }
}
export function updateConversation(p,now){
 if(p.typing&&(p.gid!==p.typing.gid||p.typing.until<=now||silent(p)))delete p.typing
 const c=p.conversation
 if(c){
  if(p.gid!==c.gid){
   if(!p.gid&&p.place&&now-c.last<90000&&!silent(p))p.grace={gid:c.gid,members:c.members,until:now+30000}
   delete p.conversation
  }else if(now-c.last>=90000||silent(p))delete p.conversation
 }
 if(p.grace&&(p.gid||!p.place||silent(p)||p.grace.until<=now))delete p.grace
 if(!p.gid||p.chatUntil<=now)delete p.chatUntil
 if(p.attention?.until<=now)delete p.attention
}
export function finalAudience(s,p,now){
 if(!p?.human||!p.grace||p.gid||p.grace.until<=now||silent(p))return null
 const members=p.grace.members.filter(id=>{
  const q=find(s,id)
  return present(q,now)&&!silent(q)&&!q.blocked?.includes(p.id)&&!p.blocked?.includes(id)
 })
 return members.length?{...p.grace,members}:null
}
// Capture who could hear an expressly ambient line at the instant it was
// spoken. A late arrival or a silent observer cannot replay it.
export function overhearers(s,p,now){
 if(p.human||s.profiles.some(q=>q.gid===p.gid&&q.human))return []
 const origin=positionAt(p,now)
 return s.profiles.filter(q=>q.human&&q.gid!==p.gid&&present(q,now)&&(q.place!=='entry'||q.roam||q.trip)&&!silent(q)&&
  withinVoice(positionAt(q,now),origin,passBy)).map(q=>q.id)
}
export function signals(s,me,after,now){
 if(!me?.place)return {}
 const typing=[],waving=[],overheard=[],parting=[]
 for(const q of s.profiles){
  if(q!==me&&me.gid&&q.gid===me.gid&&q.typing?.until>now&&!silent(me))typing.push(q.id)
  if(q.wave?.until>now&&q.wave.to===me.id)waving.push(q.id)
 }
 if(!silent(me))for(const m of s.messages){
  if(m.seq<=after||m.at<me.enteredAt||m.at+30000<=now)continue
  const {seq,from,text,at}=m
  if(m.final?.includes(me.id))parting.push({seq,from,text,at})
  if(m.heard?.includes(me.id))overheard.push({seq,from,text,at})
 }
 return {typing,waving,overheard,parting,grace:finalAudience(s,me,now),companion:me.partner||null}
}
