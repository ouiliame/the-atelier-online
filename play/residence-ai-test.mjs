// Inference is optional, bounded, and cannot bypass a changed group or lease.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {prepare,imagine,stillHere,moveIn} from './residence.js'
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(id,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const real=Date.now
let now=real()
Date.now=()=>now
const rows=new Map()
let next,launch
const host='floor.local'
const ctx={storage:{kv:{
 get:k=>structuredClone(rows.get(k)),
 list:({end})=>structuredClone([...rows].filter(([k])=>k<end)),
 put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 transactionSync:f=>f(),setAlarm:t=>{next=t}},waitUntil(){}}
const AI={run:(name,body)=>launch(name,body)}
const mk=()=>new SocialRoom(ctx,{ATELIER_HOST:host,AI})
const state=async()=> (await mk().fetch(new Request('https://'+host+'/api/rooms/atelier/state'))).json()
async function wake(){
 assert(next>now)
 now=next
 await mk().alarm()
}
try{
 const s=await state()
 assert.equal(s.profiles.length,3)
 assert(s.profiles.every(p=>p.resident&&p.house&&!p.paired))
 assert.deepEqual((await state()).profiles,s.profiles)
 let called=0
 launch=async(name,body)=>{
  called++
  assert(body.max_tokens<=64&&JSON.stringify(body.messages).length<1800)
  assert(!JSON.stringify(body).includes('bearer'))
  assert(rows.get('clock').budget.count===called&&next>now)
  return {response:'What details would you save from this morning’s walk?'}
 }
 for(let i=0;i<25&&!called;i++)await wake()
 assert.equal(called,1)
 assert.equal((await state()).ambient.modelAt,now)
 assert.equal(rows.get('chat')[0].text,'What details would you save from this morning’s walk?')
 const original=rows.get('clock').modelAt
 launch=async()=>{called++;throw Error('No model available')}
 for(let i=0;i<30&&called<2;i++)await wake()
 assert.equal(called,2)
 assert.equal(rows.get('clock').modelAt,original)
 assert([...rows].some(([key])=>key.startsWith('project/'))||rows.get('chat').length>1)
 // A real foreground change while run() is unresolved must win.
 const losing='This line is stale.'
 launch=async()=>{
  called++
  const room=mk(),s=room.read(now)
  for(const p of s.profiles)p.resident.step++
  room.save(s,now)
  return {response:losing}
 }
 for(let i=0;i<40&&called<3;i++)await wake()
 assert.equal(called,3)
 assert(!JSON.stringify([...rows]).includes(losing))
 const floor=mk().read(now)
 const p=floor.profiles.find(p=>p.gid)
 p.private='SECRET';p.bio='SECRET';p.owner='SECRET'
 floor.messages.push({gid:'other',text:'SECRET',seq:1000},{gid:p.gid,text:'SECRET',seq:p.joined})
 floor.budget=null
 const turn={action:'say'}
 const job=prepare(floor,p,turn,now,true)
 assert(!JSON.stringify(job.messages).includes('SECRET'))
 assert(stillHere(floor,p,job))
 const c={id:'cookie',name:'Edible Maps',steps:['Find a landmark','Pipe it in icing'],start:now,endsAt:now+90000,
  since:{[p.id]:now},notes:[],outcome:'A cookie shaped like Coit Tower.'}
 const open={...floor,clubs:[c],budget:null,projects:[{gid:p.gid,parts:[{text:'SECRET'}]}],
  messages:[...floor.messages,{gid:p.gid,text:'SECRET',seq:2000}]}
 const note=prepare(open,p,{action:'club',op:'offer',id:c.id,step:0},now,true)
 assert(note&&JSON.stringify(note.messages).includes('Coit Tower')&&!JSON.stringify(note.messages).includes('SECRET'))
 assert(stillHere(open,p,note))
 c.notes.push({step:0,text:'Try the Sutro Tower.'})
 assert(!stillHere(open,p,note),'A stale answer must not overwrite another participant.')
 const first='A lost glove rode the tram all the way to the beach.'
 const add=prepare({...floor,budget:null,projects:[{gid:p.gid,parts:[{text:first}]}]},p,{action:'add'},now,true)
 assert(!JSON.stringify(add.messages).includes('What details'))
 assert(JSON.stringify(add.messages).includes(first))
 const echo={run:async()=>({response:first.replace('beach','pier')})}
 assert.equal(await imagine(echo,add),undefined)
 const peer=floor.profiles.find(q=>q!==p&&q.gid===p.gid)
 peer.gid=null
 assert(!stillHere(floor,p,job))
 peer.gid=p.gid
 floor.messages.push({gid:p.gid,seq:2000,text:'Another topic'})
 assert(!stillHere(floor,p,job))
 floor.budget=null
 let eligible=0
 const midnight=now-now%86400000
 for(let i=0;i<86400;i+=10)if(prepare(floor,p,turn,midnight+i*1000,true))eligible++
 assert.equal(eligible,300)
 assert(prepare(floor,p,turn,midnight+86400000,true))
 // A new resident finds a finished table. They can work immediately,
 // and a public exhibit is never hidden by its successor.
 const test=mk(),table=test.read(now)
 const house=table.profiles.filter(p=>p.gid)
 const before=house[0].gid
 assert(house.length>=2)
 table.projects=[{gid:before,kind:'story',place:'table',completedAt:now,
  parts:[house[0],house[1],house.at(-1)].map(p=>({id:p.id,name:p.name,text:'Sample'}))}]
 const member={id:'new',owner:'private',name:'Late arrival',style:1,bio:'',interests:[],links:[],
  lastSeen:0,touched:now,place:'table',gid:null,slot:5,trip:null}
 moveIn(member,'maker',now)
 member.resident.lastPlace='entry'
 table.profiles.push(member)
 test.save(table,now)
 const after=await state()
 assert.notEqual(after.groups[0].gid,before)
 assert(after.groups[0].members.includes(member.id))
 assert(after.projects.some(q=>q.gid===before&&q.completedAt))
 assert(!after.messages.length)
 assert.equal(test.read(now).book(member).filter(e=>e.kind==='met').length,1)
 console.log('Passed late resident arrival at a completed table and preserved the prior exhibit.')
 console.log('Passed house startup, blank-slate reload, inference, isolation, concurrent change, outage fallback and shared daily quota.')
}finally{Date.now=real}
