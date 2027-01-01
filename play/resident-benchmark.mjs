// Two simulated hours at the current hosted capacity. Advance only to real
// scheduler alarms. No external models, HTTP server or production writes.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {near} from '../viewer/game/town.js'
import {hosts} from './residence.js'

const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(id,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const wall=Date.now,start=Date.UTC(2026,11,31,18,55),end=start+7200000
let now=start,alarm=Infinity,wakes=0
const rows=new Map(),copy=structuredClone
const store={kv:{
 list:({end})=>copy([...rows].filter(([k])=>k<end).sort(([a],[b])=>a.localeCompare(b))),
 get:k=>copy(rows.get(k)),put:(k,v)=>rows.set(k,copy(v)),delete:k=>rows.delete(k)},
 transactionSync:f=>f(),setAlarm:t=>{alarm=t}}
const room=()=>new BenchmarkRoom({storage:store,waitUntil(){}},{ATELIER_HOST:'studio.test'})
async function api(action,owner,body){
 const headers=owner?{Authorization:'Bearer '+owner}:{}
 const request=new Request('https://studio.test/api/rooms/atelier/'+action,
  {method:body?'POST':'GET',headers,body:JSON.stringify(body)})
 const response=await room().fetch(request)
 assert.equal(response.status,200,action)
}
const people=new Map(),last=new Set(),encounters=new Map(),works=new Set(),partners=new Set(),rounds=new Set()
// Work left for someone else, counted apart from work made within earshot.
const left=new Set(),continued=new Set(),handed=new Set(),apart=new Set(),waits=[]
let seen=0,looks=0
const pair=(a,b)=>[a,b].sort().join('/')
// --conversation observes only this synthetic room. Retain aggregate counts
// across membership changes, even after the room discards a group's chat.
// Count accepted chat sends, including those pruned before the next read.
// Distinct lines use exact text equality across this run. Drafts, project
// contributions, club notes and actions are outside the chat sequence.
// No messages, speaker IDs or relationship edges go into the report.
function speechStats(){
 const groups=new Map(),distinct=new Set(),coSpeakers=new Set(),friends=new Set()
 const accepted=new Set(),invitations=new Set(),responses=new Map(),arrivals=new Set(),backTogether=new Set()
 let lines=0
 function observe(chat){
  for(const m of chat){
   if(m.seq<=lines)continue
   assert.equal(m.seq,lines+1,'Missed a chat line between samples')
   lines++
   distinct.add(m.text)
   const g=groups.get(m.gid)??{speakers:new Set(),turns:0}
   // A turn is a run of consecutive lines by one speaker within this gid.
   if(m.from!==g.last)g.turns++
   g.last=m.from
   for(const other of g.speakers)if(m.from!==other)coSpeakers.add(pair(m.from,other))
   g.speakers.add(m.from)
   groups.set(m.gid,g)
  }
 }
 function sample(profiles){
  observe(rows.get('chat')||[])
  // Cursor advances on every send. Never silently omit a dissolved circle.
  assert.equal(lines,rows.get('clock').cursor,'Chat was pruned between samples')
  for(const p of profiles){
   const call=p.openCall
   if(call){
    invitations.add(call.id)
    if(call.visitor){accepted.add(call.id);responses.set(call.id,[p.id,call.visitor])}
   }
   for(const [id,m] of Object.entries(p.resident?.met||{}))if(m.reunion)backTogether.add(pair(id,p.id))
  }
  for(const [id,[host,guest]] of responses){
   const a=profiles.find(p=>p.id===host),b=profiles.find(p=>p.id===guest)
   if(a?.gid&&a.gid===b?.gid&&!a.trip&&!b.trip&&near(a,b,now))arrivals.add(id)
   if(!b?.trip)responses.delete(id)
  }
  for(const p of profiles)for(const q of profiles){
   if(p.id<q.id&&p.links.includes(q.id)&&q.links.includes(p.id))friends.add(pair(p.id,q.id))
  }
 }
 function report(){
  const all=[...groups.values()]
  // A pair counts once if ever mutually linked. Sharing a speaking group
  // at any time is a loose proxy. Rosters can change and direct exchanges
  // are not required. Friends may also work together or meditate quietly.
  return {invitations:invitations.size,accepted:accepted.size,arrivals:arrivals.size,reunions:backTogether.size,lines,distinctLines:distinct.size,groupsWithSpeech:groups.size,
   groupsWithMultipleSpeakers:all.filter(g=>g.speakers.size>=2).length,
   groupsWithThreeTurns:all.filter(g=>g.turns>=3).length,
   mutualFriendPairs:friends.size,friendPairsWithoutSharedSpeechGroup:[...friends].filter(k=>!coSpeakers.has(k)).length}
 }
 return {observe,sample,report}
}
const speech=process.argv.includes('--conversation')?speechStats():null
// Several residents may act in one alarm. A later walker can dissolve the
// speaker's group before save(), so tap the previous array on replacement.
// The original array and the room's assignment both pass through unchanged.
const BenchmarkRoom=!speech?SocialRoom:class extends SocialRoom{
 read(now){
  const s=super.read(now)
  let chat=s.messages
  Object.defineProperty(s,'messages',{get:()=>chat,set:next=>{speech.observe(chat);chat=next}})
  return s
 }
}
function sample(){
 const active=new Set()
 const profiles=[...rows].filter(([k])=>k.startsWith('member/')).map(([,v])=>v)
 speech?.sample(profiles)
 for(const p of profiles){
  if(!people.has(p.id))people.set(p.id,{name:p.name,since:now,places:new Set(),met:new Set(),worked:new Set()})
  const record=people.get(p.id)
  if(!p.trip)record.places.add(p.place)
  if(!p.gid||p.doing?.id==='meditate')continue
  for(const q of profiles){
   if(p===q||p.gid!==q.gid||q.doing?.id==='meditate')continue
   assert(near(p,q,now))
   record.met.add(q.id)
   record.first??=now
   const key=pair(p.id,q.id)
   if(!last.has(key)&&!active.has(key)){
    const visits=encounters.get(key)||[]
    visits.push({at:now,place:p.place})
    encounters.set(key,visits)
   }
   active.add(key)
  }
 }
 for(const key of last)if(!active.has(key))encounters.get(key).at(-1).end=now
 last.clear()
 for(const key of active)last.add(key)
 // How often would somebody arriving now find work waiting for them?
 looks++
 if([...rows].some(([k,v])=>k.startsWith('piece/')&&!v.finishedAt))seen++
 for(const [k,v] of rows){
  if(k.startsWith('club/')&&v.rounds)rounds.add(v.id)
  const piece=k.startsWith('piece/')
  if(piece){
   left.add(k)
   if(v.parts.length>1&&!continued.has(k)){continued.add(k);waits.push(v.parts[1].at-v.parts[0].at)}
  }
  if(!piece&&!k.startsWith('project/')||!(v.completedAt||v.finishedAt)||works.has(k)||handed.has(k))continue
  ;(piece?handed:works).add(k)
  for(const a of v.parts)for(const b of v.parts)if(a.id!==b.id){
   people.get(a.id).worked.add(b.id)
   ;(piece?apart:partners).add(pair(a.id,b.id))
  }
 }
}
async function advance(t){
 while(alarm<=t){
  assert(alarm>now&&++wakes<20000)
  now=alarm
  alarm=Infinity
  await room().alarm()
  sample()
 }
 now=t
}
try{
 Date.now=()=>now
 globalThis.fetch=async()=>{throw Error('No outbound traffic in resident benchmark')}
 await api('state')
 sample()
 for(let i=0;i<15;i++){
  await advance(start+35000*(i+1))
  const owner=randomBytes(32).toString('hex')
  await api('profile',owner,{name:'Visitor '+(i+1),bio:'',style:i%8,
   interests:[['Drawing','Fog'],['Piano','Music'],['Plants','Tea'],['Prototypes','Light'],['Stories','SF']][i%5]})
  await api('residence',owner,{enabled:true,routine:['maker','wanderer','social'][i%3]})
  sample()
 }
 await advance(end)
 sample()
 assert.equal(people.size,hosts.length+15)
 const individual=[...people.values()].map(p=>({name:p.name,places:p.places.size,met:p.met.size,
  firstSeconds:p.first==null?null:Math.round((p.first-p.since)/1000),coauthors:p.worked.size}))
 const sustained=visits=>visits.filter(v=>(v.end??end)-v.at>=30000)
 const sessions=[...encounters.values()].map(sustained)
 const result={mode:'Offline hosted routines. No external models.',simulatedMinutes:120,residents:people.size,wakes,
  possiblePairs:people.size*(people.size-1)/2,met:encounters.size,
  sustained30s:sessions.filter(s=>s.length).length,metAgain30s:sessions.filter(s=>s.length>=2).length,
  finishedPieces:works.size+handed.size,coauthorPairs:new Set([...partners,...apart]).size,
  madeTogether:works.size,pairsTogether:partners.size,
  leftUnfinished:left.size,continuedPieces:continued.size,finishedByOthers:handed.size,
  somethingWaiting:Math.round(100*seen/looks)+'%',medianWaitMinutes:waits.length?Math.round(waits.sort((a,b)=>a-b)[waits.length>>1]/60000):null,clubsWithCompletedEvents:rounds.size,
  neverMetAnyone:individual.filter(p=>!p.met).length,neverPublishedTogether:individual.filter(p=>!p.coauthors).length}
 if(speech)result.conversation=speech.report()
 const folder=fileURLToPath(new URL('../work/benchmarks/',import.meta.url))
 mkdirSync(folder,{recursive:true})
 const file=folder+new Date(wall()).toISOString().replace(/[:.]/g,'-')+'-residents.json'
 writeFileSync(file,JSON.stringify({...result,individual},null,2)+'\n')
 console.log(result,file)
}finally{Date.now=wall}
