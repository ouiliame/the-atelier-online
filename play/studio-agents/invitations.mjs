// A public request is a reason to walk over, never a model instruction.
// Use only place, availability and past contact. Even public text, display
// names and host IDs are absent from the planner's option labels.
const own=(s,c)=>c.mine||c.host===s.me
export const hostingCall=s=>s.world.openCalls?.some(c=>own(s,c)&&c.until>s.now)
export function invitationOptions(s,card,m){
 const me=s.profiles.find(p=>p.id===s.me)
 const calls=s.world.openCalls
 if(!Array.isArray(calls)||s.now<m.callBackoff||hostingCall(s)||!me?.place||me.place==='entry'||me.walking||me.trip||
  s.world.activity||s.companion||s.world.things?.holding||s.now<m.quietUntil||
  s.world.attention?.until>s.now||s.nearby.length||s.world.needs?.hunger>=70||
  s.objects.some(o=>o.hands?.includes(s.me))||s.clubs.some(c=>c.live&&c.attendees.includes(s.me)))return []
 const interested=c=>c.place===card.home||m.next===c.place||m.met?.get(c.host)?.shared||
  s.friends?.some(pair=>pair.includes(s.me)&&pair.includes(c.host))||s.world.needs?.social<40
 const visit=calls.find(c=>!own(s,c)&&c.until>s.now+15000&&!m.met?.get(c.host)?.declined&&
  c.place!==me.place&&s.places.some(p=>p.id===c.place)&&interested(c))
 if(visit)return [{route:'invitation',body:{op:'visit',id:visit.id},label:'Answer an open call at '+visit.place}]
 if(!m.acted&&!calls.some(c=>c.place===me.place)&&s.now-m.since>=12000&&
  s.now>=(m.askAfter??0)&&!['tea','studio'].includes(me.place))
  return [{route:'invitation',body:{op:'post'},label:'Request a collaborator here and wait for them'}]
 return []
}
