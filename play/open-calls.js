// A call is a voluntary, public request at a real spot. Chat and the private
// introduction never populate it. Only one visitor can be on the way.
import {byPlace,near,positionAt,withinVoice,hearing} from '../viewer/game/town.js'

const quiet=p=>p.doing?.id==='meditate'||p.doing?.id==='focus'
const blocked=(p,q)=>p.blocked?.includes(q.id)||p.resident?.blocked?.includes(q.id)
export const canHost=p=>p?.place&&p.place!=='entry'&&!p.trip&&!quiet(p)&&!p.partner
const available=(p,now)=>p.openCall?.until>now&&p.openCall.place===p.place&&canHost(p)
const compatible=(a,b)=>!blocked(a,b)&&!blocked(b,a)
export function openCalls(s,p,now){
 if(!p?.place)return []
 const calls=[]
 for(const host of s.profiles){
  if(!available(host,now))continue
  const {id,place,text,until,visitor}=host.openCall,mine=host.id===p.id
  if(!mine&&(quiet(p)||visitor||!compatible(host,p)))continue
  calls.push({id,host:host.id,name:host.name,human:!!host.human,place,text,until,mine})
 }
 return calls.sort((a,b)=>Number(b.mine)-Number(a.mine)||b.until-a.until)
}

// Only suggest a seat that will actually be within reach of the host.
// This also covers a roaming ghost near the edge of a seated circle.
export function callSlot(s,p,host,now){
 const site=byPlace.get(host.place)
 if(!site)return -1
 const origin=positionAt(host,now)
 if(!origin)return -1
 let best=Infinity,index=-1
 for(const [i] of site.spots.entries()){
  if(s.profiles.some(q=>q!==p&&!q.roam&&q.place===site.id&&q.slot===i))continue
  const spot=positionAt({place:site.id,slot:i},now)
  if(!spot||!withinVoice(spot,origin,hearing))continue
  const distance=Math.hypot(spot.x-origin.x,spot.z-origin.z)
  if(distance<best){best=distance;index=i}
 }
 return index
}

// Runs after gather, even on a cold start. A change of audience, including
// somebody already seated, cannot disclose the visitor's prior messages.
export function refreshCalls(s,now){
 for(const host of s.profiles){
  const call=host.openCall
  if(!call)continue
  if(!available(host,now)){delete host.openCall;continue}
  if(!call.visitor)continue
  const visitor=s.profiles.find(p=>p.id===call.visitor)
  if(visitor?.place===call.place&&compatible(host,visitor)&&!quiet(visitor)){
   if(visitor.trip)continue
   if(host.gid&&host.gid===visitor.gid&&near(host,visitor,now)){
    delete host.openCall
    continue
   }
  }
  delete call.visitor
 }
}
