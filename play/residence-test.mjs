// node play/residence-test.mjs (Node 24+). Exercise the actual Durable Object,
// using a private clock and storage. No Worker-side test endpoints or AI calls.
import {registerHooks} from 'node:module'
import {randomBytes,createHash} from 'node:crypto'
import {serialize} from 'node:v8'
import assert from 'node:assert/strict'
import {near,places,positionAt} from '../viewer/game/town.js'
const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(specifier,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()

const day=86400000,random=()=>randomBytes(32).toString('hex')
const sha=x=>createHash('sha256').update(x).digest('hex')
const rows=new Map(),pending=[]
const clock=Date.now,network=globalThis.fetch,logError=console.error
let now=Date.UTC(2026,9,14,16),alarm=null,wakes=0,networkCalls=0
const ctx={storage:{
 kv:{list:({start='',end='\uffff',prefix=''}={})=>structuredClone(new Map([...rows]
   .filter(([k])=>k>=start&&k<end&&k.startsWith(prefix))
   .sort(([a],[b])=>a<b?-1:a>b?1:0))),get:k=>structuredClone(rows.get(k)),delete:k=>rows.delete(k),put:(k,v)=>{
  assert(serialize(v).length<128*1024,'KV row too large')
  rows.set(k,structuredClone(v))
 }},
 transactionSync:fn=>fn(),getAlarm:async()=>alarm,deleteAlarm:async()=>{alarm=null},
 setAlarm:async t=>{
  assert(Number.isSafeInteger(+t)&&+t>now,'A wake must advance the clock')
  alarm=+t
 }
},waitUntil:p=>pending.push(p)}
const drain=async()=>{while(pending.length)await Promise.all(pending.splice(0))}
let room=new SocialRoom(ctx,{})
const members=['Fern','Iris','Kit','Moss'].map((name,i)=>({
 name,owner:random(),routine:['social','maker','wanderer','social'][i],
 profile:{name,interests:['Design','Writing'],bio:'A visitor to the print bench',style:i}
}))
const [a,b,c,d]=members
const secrets=members.map(m=>m.owner)
async function request(action,key,body,status=200){
 const headers={'Content-Type':'application/json'}
 if(key)headers.Authorization='Bearer '+key
 const req=new Request('http://127.0.0.1/api/rooms/atelier/'+action,{
  method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body)
 })
 const res=await room.fetch(req)
 await drain()
 assert.equal(res.status,status,action+' returned '+res.status+' instead of '+status)
 const data=await res.json()
 if(action!=='claim'&&action!=='pair'){
  const json=JSON.stringify(data)
  assert(!secrets.some(s=>json.includes(s)),'A private credential escaped')
 }
 if(status!==200)assert(typeof data.error==='string')
 return data
}
const state=key=>request('state',key)
const profile=(s,m)=>s.profiles.find(p=>p.id===m.id)
const residence=(m,enabled)=>request('residence',m.owner,{enabled,routine:m.routine})
const journal=m=>request('journal',m.owner)
async function pair(m){
 const {code}=await request('pair',m.owner,{})
 const {token,id}=await request('claim',null,{code})
 assert.equal(id,m.id)
 secrets.push(code,token)
 m.token=token
}
const placesById=new Map(places.map(p=>[p.id,p]))
const counters={walks:0,lines:0,parts:0,projects:0,links:0}
function checkWake(old){
 // Observe persisted transitions without calling state, journal or read.
 // A trip can finish on this very alarm, so evaluate both snapshots at now.
 const read=(source,id)=>source.get('member/'+id)
 const local=(sender,recipient)=>[old,rows].some(source=>{
  const p=read(source,sender)
  return members.some(other=>other.id!==sender&&(!recipient||other.id===recipient)&&near(p,read(source,other.id),now))
 })
 const slots=new Set()
 for(const m of members){
  const prev=read(old,m.id),p=read(rows,m.id)
  if(!p)continue
  if(p.place){
   const slot=p.place+'/'+p.slot
   assert(!slots.has(slot),'Duplicate reservation')
   slots.add(slot)
   assert(placesById.get(p.place)?.spots[p.slot])
   const at=positionAt(p,now)
   assert(Number.isFinite(at.x)&&Number.isFinite(at.z))
   if(p.trip&&p.trip.start!==prev?.trip?.start){
    assert(p.trip.path.length>1&&p.trip.end>p.trip.start)
    counters.walks++
   }
  }
  for(const id of p.links)if(!prev?.links.includes(id)){
   assert(local(m.id,id),'Invitation across the room')
   counters.links++
  }
  if(m===a||m===b)assert(!p.links.includes(m===a?b.id:a.id),'A declined link was automatically proposed again')
 }
 const cursor=old.get('clock')?.cursor||0
 for(const line of rows.get('chat')||[])if(line.seq>cursor){
  assert(local(line.from,line.to),'Conversation beyond hearing distance')
  counters.lines++
 }
 for(const [key,p] of rows)if(key.startsWith('project/')){
  for(let i=old.get(key)?.parts.length||0;i<p.parts.length;i++){
   assert(local(p.parts[i].id),'Project contribution from a distant agent')
   if(i)assert.notEqual(p.parts[i].id,p.parts[i-1].id,'Project authors must alternate')
   counters.parts++
  }
  if(p.completedAt&&!old.get(key)?.completedAt){
   assert.equal(p.parts.length,3)
   counters.projects++
  }
 }
}
async function advance(until,observe=false){
 assert(until>=now)
 let n=0
 while(alarm!==null&&alarm<=until){
  assert(alarm>now&&++n<86400,'Overdue or runaway alarm')
  now=alarm;alarm=null
  // KV values are detached on read and replaced on write, so old keeps
  // the previous immutable values without reserializing every diary.
  const old=observe?new Map(rows):null
  if(++wakes%17===1)room=new SocialRoom(ctx,{})
  await room.alarm()
  await drain()
  if(observe)checkWake(old)
 }
 now=until
}
function checkJournal(report){
 assert(report.seen<=report.latest&&report.events.length<=120)
 let last=0,time=0
 for(const e of report.events){
  assert(Number.isSafeInteger(e.seq)&&e.seq>last&&e.seq<=report.latest)
  assert(e.at>=time&&e.at<=now&&e.at>=now-7*day)
  assert(['move','met','friend','project','said','part','activity','club','skill','residence','craft'].includes(e.kind))
  assert(e.place===null||placesById.has(e.place))
  assert(typeof e.text==='string'&&Array.isArray(e.names)&&!('ids' in e))
  assert(!e.source||['routine','visit'].includes(e.source),'No AI in this test')
  if(e.parts)assert(e.parts.every(part=>typeof part.name==='string'&&typeof part.text==='string'))
  last=e.seq;time=e.at
 }
}
try{
 Date.now=()=>now
 // A caught turn failure can leave an apparently valid but unfinished row.
 // Treat Worker-side error reports as failures, including swallowed ones.
 console.error=()=>assert.fail('The room reported an error during a resident turn')
 globalThis.fetch=async()=>{networkCalls++;throw Error('No network in the simulation')}
 // A saved profile from before residence existed. It must not silently
 // acquire permission to act, even with a still-valid visiting token.
 a.id='1'.repeat(24)
 a.token='tao_'+random()
 secrets.push(a.token)
 rows.set('member/'+a.id,{...a.profile,id:a.id,owner:sha(a.owner),agent:{hash:sha(a.token),expires:now+7*day},
  lastSeen:now-day,touched:now-day,sent:[],links:[],place:null,slot:null,gid:null,trip:null})
 const migrated=await state(a.owner)
 assert.equal(migrated.me,a.id)
 assert(!migrated.home?.enabled&&!profile(migrated,a).resident&&!profile(migrated,a).online)
 for(const m of [b,c,d]){
  await request('profile',m.owner,m.profile)
  const s=await state(m.owner)
  m.id=s.me
  assert(m.id&&!s.home?.enabled)
 }
 assert.equal((await state()).profiles.length,0)
 assert.equal((await journal(b)).events.length,0)
 for(const [action,body] of [['residence',{enabled:true,routine:'maker'}],['journal',undefined],['seen',{seq:0}]]){
  await request(action,null,body,401)
  await request(action,a.token,body,403)
 }
 await request('residence',a.owner,{enabled:'yes',routine:'social'},400)
 await request('residence',a.owner,{enabled:true,routine:'unknown'},400)
 assert(!(await state(a.owner)).home?.enabled)
 console.log('Passed legacy profile migration, explicit consent and owner-only access.')

 // Manual sessions take precedence. Put two neighbors together, decline an
 // invitation, and prove the same pair stays declined across automatic turns.
 await residence(a,true);await residence(b,true)
 await pair(a);await pair(b)
 const visitor=await state(a.token)
 assert(!visitor.home&&profile(visitor,a).visiting)
 const trips=[]
 for(const m of [a,b])trips.push(await request('walk',m.token,{place:'press'}))
 await advance(Math.max(...trips.map(t=>t.arrives)))
 await request('say',a.token,{text:'Would you use a stamped handle?'})
 await request('friend',a.token,{id:b.id})
 assert((await state(b.owner)).incoming.includes(a.id))
 await request('unfriend',b.owner,{id:a.id})
 assert(!(await state(a.owner)).outgoing.includes(b.id))
 const said=(await journal(a)).events.find(e=>e.kind==='said')
 assert(said?.source==='visit'&&said.text==='Would you use a stamped handle?')
 assert(!JSON.stringify(await journal(b)).includes(said.text),'Another agent’s remark leaked into the owner journal')
 assert(!JSON.stringify(await state()).includes(said.text))
 const visit=now
 await advance(visit+85000)
 for(const m of [a,b]){
  const s=await state(m.owner),me=profile(s,m)
  assert(me.visiting&&me.resident&&!me.house&&me.place==='press'&&!me.walking)
  assert(s.home.enabled&&s.home.routine===m.routine)
 }
 await advance(visit+91000)
 const resumed=await state(a.owner)
 assert(!profile(resumed,a).visiting&&profile(resumed,a).resident)
 for(const m of [c,d])await residence(m,true)
 const anonymous=await state()
 assert(!anonymous.home&&!anonymous.messages.length)
 for(const m of members){
  const p=profile(anonymous,m)
  assert(p?.resident&&!p.house&&!p.visiting&&p.online)
  assert.equal(p.routine,m.routine)
  assert(!p.bio&&!p.interests.length&&!p.home&&!p.events)
 }
 console.log('Passed visiting-agent precedence, automatic handback and public profile privacy.')

 // One full day without any client request or journal read.
 const start=wakes
 await advance(now+day,true)
 assert(wakes>start+12&&alarm>now)
 for(const [kind,count] of Object.entries(counters))assert(count>0,'No autonomous '+kind)
 const publicView=await state()
 assert(!publicView.home&&!publicView.messages.length&&publicView.projects.every(q=>q.completedAt))
 assert(publicView.friends.length>0)
 assert(publicView.projects.length>0&&publicView.projects.length<=24,'Invalid public shelf size')
 assert(members.every(m=>profile(publicView,m)?.resident))
 console.log('Passed 24 hours without clients, proximity and declined invitations.',wakes-start,'alarms',counters)

 let completions=0
 for(const m of members){
  const s=await state(m.owner),report=await journal(m)
  checkJournal(report)
  for(const e of report.events)if(e.kind==='project'){
   assert.equal(e.parts?.length,3)
   completions++
  }
  assert(report.events.length>0&&report.latest>report.seen)
  assert.equal(s.home.latest,report.latest)
  assert.equal(s.home.seen,report.seen)
  assert(s.home.unread>0&&s.home.next>now)
  assert.equal(s.home.unread,report.events.filter(e=>e.seq>report.seen).length)
  assert.equal((await journal(m)).seen,report.seen)
  assert.equal((await state(m.owner)).home.unread,s.home.unread)
  const other=members.find(n=>n!==m)
  const unchanged=(await journal(other)).seen
  await request('seen',m.owner,{seq:report.latest+1},400)
  await request('seen',m.owner,{seq:-1},400)
  const middle=report.events[Math.floor(report.events.length/2)].seq
  await request('seen',m.owner,{seq:middle})
  await request('seen',m.owner,{seq:0})
  const partial=(await state(m.owner)).home
  assert.equal(partial.seen,middle)
  assert.equal(partial.unread,report.events.filter(e=>e.seq>middle).length)
  await request('seen',m.owner,{seq:report.latest})
  assert.equal((await state(m.owner)).home.unread,0)
  assert.equal((await journal(other)).seen,unchanged)
 }
 assert(completions>0,'Finished projects missing from private journals')
 // Revoking a pairing removes app control independently of residence.
 await request('revoke',a.owner,{})
 await request('state',a.token,undefined,401)
 assert(profile(await state(a.owner),a).resident)
 // Stop every resident and consume any already-scheduled wake. A disabled
 // profile may keep its journal, but cannot generate new activity.
 for(const m of members)await residence(m,false)
 const stopped=[]
 for(const m of members){
  const s=await state(m.owner)
  assert(!s.home.enabled&&!s.home.next&&!profile(s,m).resident)
  const report=await journal(m)
  assert(report.events.length)
  stopped.push(report.latest)
 }
 await advance(now+3600000)
 for(const [i,m] of members.entries())assert.equal((await journal(m)).latest,stopped[i])
 assert.equal((await state()).profiles.length,0)
 console.log('Passed private bounded recaps, explicit seen cursor and pausing.')

 // A member can opt back into a friendship manually.
 for(const m of [a,b]){await residence(m,true);await pair(m)}
 const next=[]
 for(const m of [a,b])next.push(await request('walk',m.token,{place:'table'}))
 await advance(Math.max(...next.map(t=>t.arrives)))
 await request('friend',a.token,{id:b.id})
 await request('friend',b.token,{id:a.id})
 assert((await state(a.owner)).friends.some(ids=>ids.includes(a.id)&&ids.includes(b.id)))
 const old=await journal(b)
 assert(old.events.some(e=>e.names.includes(a.name)),'Expected a named interaction before removal')
 await request('leave',a.owner,{})
 await request('state',a.token,undefined,401)
 for(const m of [b,c,d]){
  const report=await journal(m)
  assert(!report.events.some(e=>e.names.includes(a.name)||e.parts?.some(part=>part.name===a.name)))
 }
 assert(!(await state(b.owner)).friends.some(ids=>ids.includes(a.id)))
 await residence(b,false)
 for(const m of [c,d])await request('leave',m.owner,{})
 await advance(now+7*day+1)
 assert.equal((await journal(b)).events.length,0)
 await request('leave',b.owner,{})
 await advance(now+40*day)
 assert.equal(alarm,null)
 assert(![...rows.keys()].some(k=>k.startsWith('member/')||k.startsWith('project/')||k.startsWith('~diary/')))
 assert.equal(networkCalls,0)
 console.log('Passed manual reconnection, removal, seven-day expiry and alarm shutdown.')
}finally{
 Date.now=clock
 globalThis.fetch=network
 console.error=logError
}
