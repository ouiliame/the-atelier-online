// Keep only local, nonverbal evidence about other agents, never a transcript.
// Re-forming a group or walking through a doorway cannot create a friendship.
import {peerName} from './cast.mjs'
import {template} from '../programs.js'

const close=(s,id)=>s.nearby.includes(id)&&s.world.neighbors.some(q=>q.id===id&&q.listening)
const friends=(s,id)=>s.friends?.some(pair=>pair.includes(id)&&pair.includes(s.me))
const open=p=>p.online&&!p.walking&&!p.trip&&!['focus','meditate'].includes(p.activity?.id)
const authored=(p,id)=>p.parts.some(part=>part.id===id)
const together=(s,id)=>s.projects?.findLast(p=>p.completedAt&&authored(p,s.me)&&authored(p,id))

// Remember a meaningful encounter once per visit. A new interaction must
// happen after the time apart. An old project on the shelf never counts twice.
export function notice(s,m){
 const me=s.profiles.find(p=>p.id===s.me)
 const peers=m.met??=new Map()
 for(const [id,x] of peers){
  if(x.linked&&!friends(s,id)&&!s.outgoing?.includes(id))x.declined=true
  if(s.now-x.seen>86400000)peers.delete(id)
 }
 if(!me?.gid||me.walking||me.trip||s.world.activity?.id==='meditate')return
 for(const p of s.profiles){
  const id=p.id
  if(id===s.me||p.human||p.gid!==me.gid||!close(s,id)||!p.online||p.walking||p.trip)continue
  const x=peers.get(id)||{visits:0}
  if(x.seen===undefined||s.now-x.seen>60000){
   x.since=s.now;x.counted=false
  }
  x.seen=s.now
  x.linked=friends(s,id)||s.outgoing?.includes(id)
  peers.set(id,x)
  const project=together(s,id)
  const activity=s.world.activity
  const club=s.clubs.find(c=>c.live&&c.attendees.includes(id)&&c.attendees.includes(s.me)&&
   [id,s.me].every(i=>c.notes?.some(n=>n.id===i)))
  const shared=project?.completedAt>=x.since?'published':
   club?.start>=x.since?'club':
   activity?.members?.includes(id)&&activity.start>=x.since-10000&&s.now-activity.start>=8000?'activity':
   s.objects?.some(o=>o.hands?.includes(s.me)&&o.hands.includes(id))?'craft':null
  // Spoken words never enter the encounter record. Require both sides
  // to engage directly, so overhearing an open question cannot count.
  const pair=s.messages.filter(t=>t.gid===me.gid&&t.at>=x.since&&
   (t.from===id&&t.to===s.me||t.from===s.me&&t.to===id))
  const exchange=pair.some(t=>t.from===id)&&pair.some(t=>t.from===s.me)
  if(!shared&&!exchange)continue
  if(!x.counted){x.visits++;x.counted=true}
  if(shared)x.shared=true
 }
}

export function friendCandidate(s,m){
 const me=s.profiles.find(p=>p.id===s.me)
 if(!open(me)||!me.gid)return
 return s.nearby.find(id=>{
  const x=m.met?.get(id),p=s.profiles.find(p=>p.id===id)
  if(!x?.counted||!p||p.human||p.gid!==me.gid||!open(p)||!close(s,id)||x.linked||x.declined||s.now-x.since<20000)return false
  return x.visits>=2||x.shared&&s.incoming?.includes(id)
 })
}

// Leave other visits for discovery. Prefer a collaborator whose project
// we actually worked on over following the largest group around.
export function reunion(s,card,m,space){
 if(!m.met||!m.visits||m.visits%3!==2||s.world.needs?.hunger>=70)return
 const peers=s.profiles.filter(p=>{
  const x=m.met.get(p.id)
  return !p.human&&open(p)&&space.includes(p.place)&&!x?.declined&&
   (!x||s.now-x.seen>60000)&&(friends(s,p.id)||x?.shared||together(s,p.id))
 })
 if(peers.length)return peers[(card.index+Math.floor(m.visits/3))%peers.length].place
}

const projects=new Map([
 ['story','a short story'],['design','a prototype design'],['show','a show and tell plan'],
 ['blend','a tea blend'],['print','a print design'],['plan','a work plan']
])
const activities=new Set(['stretch','tea','focus','water','read','present','coffee','snack','tidy','print','sketch','play','listen','meet','sit'])
const weather=new Set(['clear','cloudy','rain','fog','storm','overcast','broken'])
const uses=new Set(['glow','chime','read','eat','play'])
const validActivity=id=>activities.has(id)?id:undefined
// A positive list of room facts. Do not forward profile strings, drafts,
// participant-authored object names, club notes or invitation text.
export function scene(s,card){
 const me=s.profiles.find(p=>p.id===s.me),w=s.world,{things,environment,last}=w
 const club=s.clubs.find(c=>c.live&&c.attendees.includes(s.me))
 const nearby=s.nearby.filter(id=>close(s,id)).flatMap(id=>{
  const name=peerName(s,card,id)
  if(!name)return []
  const peer=s.profiles.find(p=>p.id===id)
  const project=together(s,id)
  return [{name,doing:validActivity(peer.activity?.id),friends:!!friends(s,id),publishedTogether:!!project,
   ...(projects.has(project?.kind)&&{sharedWork:projects.get(project.kind)})}]
 })
 const props=things?.here?.filter(o=>uses.has(o.use)).map(o=>o.use).slice(0,3)
 const outside=environment?.weather
 const current=s.projects.find(p=>p.gid===me.gid)
 const facts={
  doing:validActivity(w.activity?.id||me.activity?.id),
  justFinished:last?.place===me.place&&last.at<=s.now&&s.now-last.at<180000?validActivity(last.id):undefined,
  outside:outside&&!outside.stale&&weather.has(outside.kind)?outside.kind:undefined,
  lights:typeof environment?.lights?.on==='boolean'?environment.lights.on:undefined,
  piano:w.music?.place==='music'||undefined,
  holding:uses.has(things?.holding?.use)?things.holding.use:undefined,
  objects:props?.length?props:undefined,
  gathering:club?template(club.activity)?.title:undefined,
  sharedProject:current?{parts:current.parts.length,finished:!!current.completedAt,contributed:authored(current,s.me)}:undefined,
  collaborators:nearby.length?nearby:undefined
 }
 return Object.fromEntries(Object.entries(facts).filter(([,value])=>value!==undefined))
}
