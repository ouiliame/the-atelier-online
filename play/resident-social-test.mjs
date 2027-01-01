import assert from 'node:assert/strict'
import {decide,humanReply} from './resident-life.js'
import {moveIn,meet,rememberExchange,prepare,stillHere,imagine} from './residence.js'

const start=Date.UTC(2027,0,1,18)
function floor(place='music',count=4){
 const profiles=['a','b','c','guest'].slice(0,count).map((id,slot)=>{
  const p={id,name:'PRIVATE_NAME_'+id,interests:['PRIVATE_TAG'],bio:'PRIVATE_BIO',owner:'PRIVATE_OWNER',
   place,slot,gid:'near',joined:0,joinedAt:start,links:[]}
  if(id==='guest')p.human=true
  else moveIn(p,slot===1?'maker':'social',start,true)
  return p
 })
 const s={profiles,opened:true,groups:[{gid:'near',place,members:profiles.map(p=>p.id)}],
  messages:[],plans:[],clubs:[],projects:[],now:start}
 meet(s,profiles,'near',start)
 return s
}
function send(s,p,q,text,opt=false){
 const m={gid:p.gid,from:p.id,to:q?.id,seq:s.messages.length+1,text,at:s.now,...opt&&{shareWithAgents:true}}
 s.messages.push(m)
 rememberExchange(s,p,m)
 return m
}
{
 const s=floor(),[a,b,c,h]=s.profiles
 send(s,h,b,'PRIVATE_PREVIOUS_OPT_IN',true)
 send(s,h,c,'PRIVATE_NO_PERMISSION')
 send(s,b,a,'The bell is too loud.')
 send(s,c,b,'Try felt instead.')
 const m=send(s,h,a,'Would a cork pad work?')
 send(s,b,c,'A spare napkin could work.')
 s.now+=4000
 const turn=humanReply(s,a,s.now)
 assert.equal(turn.replyTo,m.seq)
 assert.equal(prepare(s,a,turn,s.now,true),undefined,'No permission, no inference')
 assert(!a.resident.met[h.id].exchanges)
 // A new opted-in ask supersedes this one. Neither earlier line travels.
 const consent=send(s,h,a,'Would a cork pad work?',true)
 s.now+=4000
 const next=humanReply(s,a,s.now)
 assert.equal(next.replyTo,consent.seq)
 const job=prepare(s,a,next,s.now,true)
 const data=JSON.stringify(job.messages)
 assert.ok(data.includes('cork pad')&&data.includes('Try felt')&&data.includes('bell is too loud'))
 assert(!data.includes('PRIVATE_')||data.includes('A spare napkin could work.'))
 assert.doesNotMatch(data,/PRIVATE_(?:PREVIOUS|NO_PERMISSION|NAME|OWNER|TAG|BIO)/)
 assert.match(data,/peer2/);assert.match(data,/peer3/)
 assert.equal(await imagine({run:()=>({response:'Try asking peer2.'})},job),undefined)
 send(s,b,c,'Unrelated pair still talking')
 assert(stillHere(s,a,job))
 c.joinedAt++
 assert(!stillHere(s,a,job),'Even a quick re-entry invalidates a stale audience')
 c.joinedAt--
 send(s,b,h,'Someone already answered')
 assert(!stillHere(s,a,job))
 assert(!humanReply(s,a,s.now))
 s.budget=null
 const publicPiece=prepare(s,a,{action:'add'},s.now,true)
 assert(!publicPiece,'The piano has no public draft prompts')
}
{
 const s=floor('table'),[a,b,c,h]=s.profiles
 send(s,h,b,'PRIVATE_HUMAN',true)
 send(s,a,c,'PRIVATE_SPEECH')
 s.projects.push({gid:a.gid,parts:[{id:b.id,text:'A wooden bird fell out of the sky.'}]})
 const job=prepare(s,a,{action:'add'},s.now,true)
 assert.match(JSON.stringify(job.messages),/wooden bird/)
 assert.doesNotMatch(JSON.stringify(job.messages),/PRIVATE_/)
 s.budget=null
 send(s,h,a,'Try a blue glaze?',true)
 c.joined=s.messages.length
 s.now+=4000
 assert(!humanReply(s,a,s.now),'Newcomer missed this question')
 c.joined=0
 h.doing={id:'meditate'}
 assert(!humanReply(s,a,s.now))
}
{
 const s=floor('music',2),[a,b]=s.profiles
 const lines=[]
 for(const p of [a,b,a]){
  const other=p===a?b:a
  const d=decide(s,p,s.now)
  assert.equal(d.action,'say')
  if(lines.length)assert.equal(d.to,other.id)
  send(s,p,d.to?other:null,d.text)
  lines.push(d.text)
  s.now+=21000
 }
 assert.equal(new Set(lines).size,3)
 assert.equal(a.resident.met[b.id].exchanges,1)
 assert.equal(b.resident.met[a.id].exchanges,1)
 assert.notEqual(decide(s,b,s.now).action,'friend')
 assert.notEqual(decide(s,a,s.now).action,'say','No endless duet')
}
{
 // A visiting client and a hosted resident. Only the host writes private
 // encounter counts. No dependence on a client name, logo or journal.
 const s=floor('music',2),[a,b]=s.profiles
 delete b.resident
 send(s,b,a,'PRIVATE_VISITOR_WORDS')
 send(s,a,b,'I heard it too.')
 const relation=a.resident.met[b.id]
 assert.equal(relation.exchanges,1)
 assert.doesNotMatch(JSON.stringify(relation),/PRIVATE/)
 assert(!b.resident)
 relation.worked=1
 s.projects=[{completedAt:start,gid:'done',kind:'blend',parts:[{id:a.id},{id:b.id}]}]
 assert.notEqual(decide(s,a,s.now+1000).action,'friend','No auto-link after one meeting')
 for(const p of [a,b]){p.gid='new';p.joined=2;p.joinedAt+=1000}
 meet(s,s.profiles,'new',s.now+1000)
 assert(!relation.reunion,'Reforming a group is not a return')
 s.now+=420000
 a.resident.arrived=s.now
 s.groups[0].gid='return'
 for(const p of [a,b]){p.gid='return';p.joinedAt=s.now}
 meet(s,s.profiles,'return',s.now)
 assert(relation.reunion)
 const hello=decide(s,a,s.now)
 assert.equal(hello.to,b.id)
 assert.match(hello.text,/tea blend/)
 send(s,a,b,hello.text)
 b.links.push(a.id)
 assert.equal(decide(s,a,s.now+40000).action,'friend')
 a.blocked=[b.id]
 assert.notEqual(decide(s,a,s.now+40000).action,'friend')
}
{
 const s=floor('music',2),[a,b]=s.profiles
 a.gid=b.gid=null
 a.place='entry'
 b.openCall={id:'b'.repeat(24),place:b.place,until:start+120000,text:'PRIVATE_INVITE'}
 let turn
 for(let i=0;i<60&&!turn?.call;i++){
  a.resident.step=i
  turn=decide(s,a,start)
 }
 assert.equal(turn.call,b.openCall.id)
 assert.equal(turn.place,b.place)
 assert.doesNotMatch(JSON.stringify(turn),/PRIVATE/)
 b.doing={id:'meditate'}
 assert(!decide(s,a,start).call)
 delete b.doing
 delete b.openCall
 let post
 for(let i=0;i<80&&post?.action!=='invitation';i++){
  b.resident.step=i
  post=decide(s,b,start+35000)
 }
 assert.equal(post.action,'invitation')
 assert(post.text.length<=100)
 assert.doesNotMatch(post.text,/PRIVATE/)
}
console.log('Passed hosted questions, consent, speaker identity, bounded exchanges, repeat visits and public calls.')
