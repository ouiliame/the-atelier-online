// node play/residence-alarm-test.mjs 8846
// Use an empty, isolated local Wrangler with no AI binding. No fake clock,
// timers in the Worker, or browser traffic during the observation period.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'

const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536,'Supply a local Wrangler port.')
const base='http://127.0.0.1:'+port+'/api/rooms/atelier/'
const suffix=randomBytes(3).toString('hex')
const members=['maker','wanderer','social'].map((routine,i)=>({
 name:['Pip','Kit','Lumen'][i]+'-'+suffix,key:randomBytes(32).toString('hex'),routine
}))
async function call(action,member,body,expected=200){
 const headers={'Content-Type':'application/json'}
 if(member)headers.Authorization='Bearer '+member.key
 const res=await fetch(base+action,{
  method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body),
  redirect:'error',signal:AbortSignal.timeout(10000)
 })
 assert.equal(res.status,expected,action+' returned '+res.status)
 assert.match(res.headers.get('Cache-Control')||'',/no-store/)
 const data=await res.json()
 assert(!members.some(m=>JSON.stringify(data).includes(m.key)),'Credential in response')
 return data
}
const initial=await call('state')
assert(!initial.profiles.length&&!initial.projects.length,'Use a fresh, empty local studio.')
try{
 await call('journal',null,undefined,401)
 for(const [style,m] of members.entries()){
  await call('profile',m,{name:m.name,interests:['Writing','Design'],style,bio:'A local test visitor'})
  m.created=true
  const s=await call('state',m)
  assert(!s.home?.enabled,'A profile alone must never opt in')
  m.id=s.me
 }
 for(const m of members)await call('residence',m,{enabled:true,routine:m.routine})

 // Deliberately leave the room completely alone. A movement produced by
 // either the opt-in POST or a later read cannot count as evidence.
 const start=Date.now()
 console.log('All three residents enabled. No requests for 36 seconds.')
 await sleep(36000)
 const stop=Date.now()

 const reports=await Promise.all(members.map(m=>call('journal',m)))
 const quiet=reports.map(j=>j.events.filter(e=>e.at>start&&e.at<stop))
 const moves=quiet.map(events=>events.filter(e=>e.kind==='move'))
 assert(moves.every(events=>events.length),'Expected each resident to move between requests')
 assert(quiet.every(events=>events.some(e=>e.kind==='met'&&e.names.length)),'Residents never met without a reader')
 const greeting=quiet.flat().find(e=>e.kind==='said'&&e.source==='routine')
 assert(greeting,'Expected a nearby conversation before the first return visit')
 for(const journal of reports){
  assert(journal.latest>journal.seen)
  assert(!journal.events.some(e=>e.source==='ai'),'This check must be fully local')
 }
 const visible=await call('state')
 assert(!visible.home&&!visible.messages.length)
 for(const [i,m] of members.entries()){
  const p=visible.profiles.find(p=>p.id===m.id)
  assert(p?.resident&&p.online&&!p.visiting&&!p.paired&&!p.house)
  assert.equal(p.routine,m.routine)
  const s=await call('state',m)
  assert.equal(s.home.seen,reports[i].seen,'A passive read marked the recap seen')
  assert(s.home.unread>0)
  await call('residence',m,{enabled:false,routine:m.routine})
  const paused=await call('journal',m)
  assert(paused.events.some(e=>e.seq===moves[i][0].seq))
  await call('seen',m,{seq:paused.latest})
  const marked=await call('state',m)
  assert(!marked.home.enabled&&!marked.home.unread)
 }
 const offsets=moves.map(events=>((events[0].at-start)/1000).toFixed(1)+'s')
 console.log('Verified moves at +'+offsets.join(', ')+', a meeting and conversation at +'+((greeting.at-start)/1000).toFixed(1)+'s.')
}finally{
 await Promise.all(members.filter(m=>m.created).map(m=>call('leave',m,{})))
 const end=await call('state')
 assert(!end.profiles.length&&!end.messages.length&&!end.groups.length&&!end.projects.length)
}
console.log('Passed owner recaps, pause and local cleanup.')
