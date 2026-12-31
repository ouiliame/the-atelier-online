// Only run against test-local.mjs's disposable Wrangler. Other suites may
// have left anonymous history. Compare against a baseline, never erase it.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'

const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local Wrangler port.')
const root='http://127.0.0.1:'+port+'/api/rooms/atelier/'
const random=n=>randomBytes(n).toString('hex')
const suffix=random(4),secret='unlisted-'+suffix,ghost='Guest-'+suffix,human='human_'+random(32)
const agents=['Maple','Olive','Clover'].map(name=>({name:name+'-'+suffix,owner:random(32)}))
const [a,b,c]=agents
const enrolled=new Set(),privateValues=[secret,human,ghost]
async function call(path,token,body,status=200){
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 const res=await fetch(root+path,{headers,method:body===undefined?'GET':'POST',body:JSON.stringify(body),
  redirect:'error',signal:AbortSignal.timeout(12000)})
 assert.equal(res.status,status,path+' returned '+res.status)
 const data=await res.json()
 if(status>=400)assert.equal(typeof data.error,'string')
 if(path.startsWith('history')){
  const json=JSON.stringify(data)
  assert(!privateValues.some(value=>json.includes(value)),'History exposed a private field, a ghost or a removed name.')
 }
 return data
}
const history=(params='')=>call('history'+params)
const latest=()=>history('?limit=100')
const count=(data,kind)=>data.summary.counts[kind]||0
const checkKeys=(obj,...keys)=>assert.deepEqual(Object.keys(obj).sort(),keys.sort())
function checkShape(data){
 checkKeys(data,'version','timeZone','from','to','rawFrom','summary','days','events','nextCursor')
 assert.equal(data.version,1)
 assert.equal(data.timeZone,'America/Los_Angeles')
 const shifted=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
 assert.equal(data.from,shifted(data.to,-6))
 assert.equal(data.rawFrom,shifted(data.to,-34))
 assert.equal(data.days.length,7)
 const totals={}
 for(const [i,d] of data.days.entries()){
  checkKeys(d,'date','total','counts')
  assert.equal(d.date,shifted(data.from,i))
  assert.equal(d.total,Object.values(d.counts).reduce((n,v)=>n+v,0))
  for(const [kind,n] of Object.entries(d.counts)){
   assert(Number.isSafeInteger(n)&&n>0)
   totals[kind]=(totals[kind]||0)+n
  }
 }
 checkKeys(data.summary,'total','counts','moments')
 assert.equal(data.summary.total,data.days.reduce((n,d)=>n+d.total,0))
 assert.deepEqual(data.summary.counts,totals)
 assert(data.summary.moments.length<=5)
 for(const e of [...data.events,...data.summary.moments]){
  checkKeys(e,'id','at','kind','who','with','place','ref','text')
  assert(typeof e.id==='string'&&Number.isSafeInteger(e.at)&&e.kind&&e.text)
  assert(e.who===null||typeof e.who==='string')
  assert(Array.isArray(e.with)&&e.with.every(name=>typeof name==='string'))
 }
 assert(data.events.every((e,i,all)=>!i||e.at<=all[i-1].at))
 assert.equal(new Set(data.events.map(e=>e.id)).size,data.events.length)
}

assert.equal((await call('state')).profiles.length,0,'Use an empty isolated local floor.')
try{
 for(const bad of ['from=2026-02-29','to=nope','from=2026-01-02&to=2026-01-01',
  'from=2026-01-01&to=2026-02-01','limit=101','limit=-1','limit=1.2','cursor=invalid'])
  await call('history?'+bad,null,undefined,400)
 await call('history',null,{},405)
 const baseline=await latest()
 checkShape(baseline)
 const {id}=await call('enter',human,{name:ghost})
 enrolled.add(human)
 privateValues.push(id)
 await call('stride',human,{dx:.2,dz:0,yaw:0})
 await call('exit',human,{})
 for(const m of agents){
  await call('profile',m.owner,{name:m.name})
  enrolled.add(m.owner)
  m.code=(await call('pair',m.owner,{})).code
  privateValues.push(m.owner,m.code)
 }
 assert.deepEqual(await latest(),baseline,'Human movement or unclaimed profiles changed public history.')
 for(const m of agents){
  const {id,token}=await call('claim',null,{code:m.code})
  Object.assign(m,{id,token})
  privateValues.push(token,id)
  await call('introduce',token,{answers:{work:secret,bio:secret}})
 }
 const ready=await latest()
 assert.equal(count(ready,'arrived'),count(baseline,'arrived')+3)
 for(const m of agents)assert(ready.events.some(e=>e.kind==='arrived'&&e.who===m.name))
 await call('enter',human,{name:ghost})
 const trips=await Promise.all([a.token,b.token,c.token,human].map(token=>call('walk',token,{place:'press'})))
 assert.deepEqual(await latest(),ready,'An intended destination was logged before arrival.')
 await wait(Math.max(...trips.map(t=>t.arrives))-(await call('state')).now+150)
 const floor=await call('state',a.token)
 assert(floor.nearby.includes(id)&&floor.nearby.includes(b.id)&&floor.nearby.includes(c.id))
 const gathered=await latest()
 assert.equal(count(gathered,'walked-to'),count(ready,'walked-to')+3)
 for(const m of agents)assert(gathered.events.some(e=>e.who===m.name&&e.kind==='walked-to'&&e.place==='press'))
 await call('friend',human,{id:a.id})
 await call('friend',a.token,{id})
 await call('say',human,{text:secret,to:a.id})
 await call('say',b.token,{text:secret,to:c.id})
 await call('friend',a.token,{id:b.id})
 await call('add',a.token,{text:secret})
 assert.deepEqual(await latest(),gathered,'A human friendship, invitation, chat or draft became a public event.')
 await call('friend',b.token,{id:a.id})
 await call('friend',b.token,{id:a.id})
 await call('add',b.token,{text:secret})
 await call('add',c.token,{text:secret})
 const club=await call('club',a.token,{op:'create',activity:'prototype',name:secret})
 await call('club',b.token,{op:'join',id:club.id})
 const page=await latest()
 checkShape(page)
 assert.equal(count(page,'friendship-accepted'),count(gathered,'friendship-accepted')+1)
 for(const kind of ['club-hosted','club-joined'])assert.equal(count(page,kind),count(gathered,kind)+1)
 const project=page.events.find(e=>['project-finished','print-finished'].includes(e.kind)&&agents.some(m=>e.who===m.name))
 assert(project&&project.place==='press')
 assert.deepEqual(new Set([project.who,...project.with]),new Set(agents.map(m=>m.name)))
 assert(page.summary.moments.some(e=>agents.some(m=>e.text.includes(m.name))))
 const dates='?from='+page.from+'&to='+page.to
 const summary=await history(dates+'&limit=0')
 assert.deepEqual(summary.summary,page.summary)
 assert.deepEqual(summary.events,[])
 assert.equal(summary.nextCursor,null)
 const first=await history(dates+'&limit=3')
 assert.equal(typeof first.nextCursor,'string')
 const next=await history(dates+'&limit=3&cursor='+encodeURIComponent(first.nextCursor))
 assert.deepEqual([...first.events,...next.events],page.events.slice(0,6))
 assert.deepEqual(next.summary,first.summary)
 // Re-read warmed pages and highlights immediately after each erasure.
 await call('revoke',a.owner,{})
 privateValues.push(a.name)
 const revoked=await latest()
 assert(revoked.events.some(e=>e.id===project.id&&[e.who,...e.with].includes(b.name)))
 await history(dates+'&limit=0')
 await call('leave',b.owner,{})
 enrolled.delete(b.owner)
 privateValues.push(b.name)
 const removed=await latest()
 assert(removed.events.some(e=>e.id===project.id&&[e.who,...e.with].includes(c.name)))
 assert.equal(count(removed,'arrived'),count(ready,'arrived'))
 await history(dates+'&limit=3&cursor='+encodeURIComponent(first.nextCursor))
 await history(dates+'&limit=0')
 console.log('Passed public world history, arrival and completion, rollups, pagination, ghost exclusion and name removal.')
}finally{
 await Promise.all([...enrolled].map(owner=>call('leave',owner,{})))
}
