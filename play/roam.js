import {move,conference} from '../viewer/game/floor.js'
import {places,freeOrigin,hearing,conversationRange,withinVoice,positionAt,roamSpeed} from '../viewer/game/town.js'

// A ghost has a location for the activity menu but occupies no chair.
// Keep the nearest seat as a hint only. Choosing an activity rechecks
// availability, reserves a real spot and routes there from the live point.
export function availableSlot(s,p,site,required){
 const occupied=new Set(s.profiles.filter(q=>q!==p&&!q.roam&&q.place===site.id).map(q=>q.slot))
 if(required!==undefined)return occupied.has(required)?-1:required
 let slot=-1,best=Infinity
 for(const [i,spot] of site.spots.entries()){
  if(occupied.has(i))continue
  if(!p.roam)return i
  const d=distance(spot.door,p.roam)
  if(d<best){best=d;slot=i}
 }
 return slot
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const sites=places.filter(site=>site.id!=='entry')
const landing=places.find(site=>site.id==='entry')
function location(s,p,point,now){
 // Do not put someone in a meeting while they are still outside the
 // glass wall. In the open studio prefer people within earshot over
 // nearby empty seats. A small hysteresis keeps ties stable.
 const {door}=conference
 const inside=point.x<door.x+door.width/2&&point.z>door.z
 // Moving the ghost a few steps should not switch to the closest empty desk
 // or to a different audience in the middle of a sentence.
 if(p.gid&&p.chatUntil>now&&inside===(p.place==='conference')){
  const peers=s.profiles.filter(q=>q!==p&&q.id!==p.partner&&p.gid===q.gid&&q.chatUntil>now)
  if(peers.length&&peers.every(q=>withinVoice(point,positionAt(q,now),conversationRange)))
   return {place:p.place,slot:p.slot}
 }
 let best=Infinity,place='entry',slot=0
 for(const site of sites){
  if((site.id==='conference')!==inside)continue
  let nearest=Infinity,index=0
  for(const [i,seat] of site.spots.entries()){
   const d=distance(point,seat)
   if(d<nearest){nearest=d;index=i}
  }
  const group=s.profiles.filter(q=>q!==p&&q.id!==p.partner&&!q.trip&&q.place===site.id)
  const peers=group.map(q=>distance(point,positionAt(q,now)))
  const closest=Math.min(...peers)
  const canHear=closest<=hearing&&group.every((q,i)=>q.roam||peers[i]<=hearing)
  if(!inside&&nearest>hearing&&!canHear)continue
  const score=(canHear?closest-hearing:nearest)-(p.place===site.id ? .18 : 0)
  if(score<best){best=score;place=site.id;slot=index}
 }
 if(place==='entry')for(const [i,seat] of landing.spots.entries()){
  if(distance(point,seat)<distance(point,landing.spots[slot]))slot=i
 }
 return {place,slot}
}

// Spend a server-clock movement budget. Preserve at most 350 ms of credit
// for a late packet, and never grant more travel for duplicate requests,
// a route change, a closed tab or a client-supplied timestamp.
const speed=roamSpeed/1000
export function stride(s,p,{dx,dz,yaw},now){
 const origin=freeOrigin(p,now)
 if(!origin)return null
 const length=Math.hypot(dx,dz)
 const elapsed=Math.max(0,Math.min(350,now-(p.pace??now-200)))
 const travel=Math.min(elapsed*speed,length)
 const scale=length?travel/length:0
 const point=move(origin.x,origin.z,dx*scale,dz*scale,.25)
 p.pace=now-(elapsed-travel/speed)
 const {place,slot}=location(s,p,point,now)
 if(place!==p.place&&!p.partner)p.gid=null
 p.roam={...point,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),at:now}
 p.place=place;p.slot=slot;p.trip=null
 return {...p.roam,place,slot}
}
