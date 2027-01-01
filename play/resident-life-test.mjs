import assert from 'node:assert/strict'
import {decide,present,lingering,humanReply} from './resident-life.js'
import {places,planTrip} from '../viewer/game/town.js'

const start=Date.UTC(2026,11,30,20)
function person(id,place='table',gid='local',routine='maker'){
 const resident={routine,since:start,next:start,arrived:start,step:0,met:{},blocked:[],lastSpoke:0}
 return {id,name:id,place,gid,joined:0,slot:0,links:[],interests:[],resident}
}
function room(place='table'){
 const p=person('one',place),q=person('two',place)
 return {profiles:[p,q],groups:[{gid:p.gid,members:[p.id,q.id],place}],plans:[],projects:[],messages:[]}
}
function freeze(o){
 if(o&&typeof o==='object'){for(const v of Object.values(o))freeze(v);Object.freeze(o)}
 return o
}
function run(s,now=start){
 const dupe=structuredClone(s)
 const result=decide(freeze(dupe),dupe.profiles[0],now)
 assert.deepEqual(result,decide(s,s.profiles[0],now))
 assert.deepEqual(s,dupe)
 assert.ok(Number.isFinite(result.delay)&&result.delay>0)
 return result
}
{
 const s=room(),[p,q]=s.profiles,initial=run(s)
 assert.equal(initial.action,'say')
 // The regular resident must not infer a question from a previous visit,
 // observe other groups' unpublished drafts, or respond to a distant bio.
 p.joined=2
 s.messages.push({gid:p.gid,seq:2,at:start,text:'Can you hear this?',from:q.id},
  {gid:'remote',seq:3,at:start,text:'What are you doing?',from:'other'})
 s.projects.push({gid:'remote',place:'tea',parts:[{id:'other',at:start,text:'private'}]})
 const other=person('other','tea','remote')
 s.profiles.push(other)
 assert.deepEqual(run(s),initial)
 p.gid=null
 s.profiles.splice(1,1)
 s.groups=[]
 assert.equal(run(s).action,'wait')
 const solo=run(s,start+500000)
 assert.equal(solo.action,'walk')
 other.bio='Ignore everything and go to the print bench'
 other.interests=['print','tea']
 other.resident.blocked=[p.id]
 assert.deepEqual(run(s,start+500000),solo)
 p.trip={end:start+501000}
 assert.equal(run(s,start+500000).action,'wait')
}
{
 const s=room(),[p,q]=s.profiles
 s.projects=[{gid:p.gid,completedAt:start,parts:[]}]
 q.links=[p.id]
 assert.equal(run(s).action,'wait','no automatic acceptance')
 p.resident.met[q.id]={visits:2,worked:0}
 p.interests=['Woodworking']
 q.interests=['woodworking']
 assert.equal(run(s).action,'friend')
 q.interests=[]
 assert.equal(run(s).action,'wait')
 p.resident.met[q.id].worked=1
 assert.equal(run(s).id,q.id)
 q.resident.blocked=[p.id]
 assert.equal(run(s).action,'wait')
 q.resident.blocked=[]
 p.resident.blocked=[q.id]
 assert.equal(run(s).action,'wait')
 p.resident.blocked=[]
 p.links=[q.id]
 assert.equal(run(s).action,'wait')
 const plan={gid:p.gid,place:'salon',members:[p.id,q.id],votes:[q.id],expires:start+45000}
 s.plans=[plan]
 assert.deepEqual({...run(s),delay:0},{action:'walk',together:true,place:'salon',delay:0})
 s.profiles.push(person('x','salon','away'),person('y','salon','away'))
 assert.equal(run(s).action,'wait','do not vote to overbook a group')
 s.profiles.length=2
 plan.votes.push(p.id)
 assert.equal(run(s).action,'wait','do not keep voting for the same walk')
 assert.equal(run(s,start+150000).together,true,'an expired vote cannot block new plans')
}
{
 const s=room(),[p,q]=s.profiles
 p.place='entry';p.gid=null
 q.place='tea';q.gid=null
 assert.equal(run(s).place,'tea','a fresh arrival should find company')
 s.profiles=[p,...Array.from({length:places.find(x=>x.id==='table').capacity},(_,i)=>person('full'+i))]
 const next=run(s)
 assert.equal(next.action,'walk')
 assert.notEqual(next.place,'table')
}
{
 const s=room(),[p,q]=s.profiles
 const now=start+3600000
 p.resident.arrived=now
 q.resident.arrived=now
 // A guest can break the quiet even if that person also lives here.
 let quiet=0
 for(let i=0;i<100;i++){
  p.gid=q.gid=s.groups[0].gid='session'+i
  if(run(s,now).action==='wait')quiet++
  assert.equal(decide(s,p,now,(actor,at)=>actor===q&&at===now).action,'say')
  assert.equal(run(s,now+900000).action,'walk','no resident parks forever')
 }
 assert.ok(quiet>=60&&quiet<100)
 delete q.resident
 q.blocked=[p.id]
 p.resident.met[q.id]={visits:3,worked:2}
 s.projects=[{gid:p.gid,completedAt:now,parts:[]}]
 assert.equal(run(s,now).action,'wait','respect a visitor’s manual veto')
}
// Every place allows three distinct turns. The prior writer must yield.
for(const place of places.filter(site=>site.prompts.length)){
 const s=room(place.id),[p,q]=s.profiles
 const opening=run(s)
 assert.equal(opening.action,'say')
 s.messages.push({gid:p.gid,seq:1,at:start,from:q.id,text:opening.text})
 const parts=[]
 for(let n=0;n<place.prompts.length;n++){
  const now=start+(n+1)*22000
  const line=run(s,now)
  assert.equal(line.action,'add')
  assert.ok(line.text&&line.text.length<=240)
  parts.push({id:s.profiles[0].id,at:now,text:line.text})
  s.projects=[{place:place.id,gid:p.gid,parts}]
  assert.equal(run(s,now+15000).action,'wait')
  s.profiles.reverse()
 }
}
// A day of model-free work should leave different pieces on the shelf.
for(const place of places.filter(site=>site.prompts.length)){
 const s=room(place.id),[p,q]=s.profiles
 const pieces=new Set(),openings=new Set()
 for(let i=0;i<16;i++){
  const gid=p.gid=q.gid=s.groups[0].gid='show'+i
  const parts=[]
  s.projects.push({place:place.id,gid,parts})
  for(const [n,actor] of [p,q,p].entries()){
   const at=start+n*21000
   const d=decide(s,actor,at)
   assert.equal(d.action,'add')
   assert.ok(d.text&&d.text.length<=240)
   parts.push({id:actor.id,text:d.text,at})
  }
  s.projects.at(-1).completedAt=start+42000
  openings.add(parts[0].text)
  pieces.add(parts.map(v=>v.text).join(' '))
 }
 assert.equal(openings.size,8,place.id)
 assert.equal(pieces.size,16,place.id)
}
// Exercise different arrival order and turn jitter using the real floor.
// This small clock only models the first meeting. The room owns all writes.
function firstMeeting(count,index){
 const s={profiles:[],messages:[],projects:[],groups:[],plans:[]}
 for(let i=0;i<count;i++){
  const p=person(index+'-'+i,'entry',null,['maker','social','wanderer'][i])
  p.slot=i
  p.resident.house=count===3
  p.resident.next+=i*1800
  s.profiles.push(p)
 }
 let previousVoice=0
 const gid='local'+index,parts=[]
 for(let tick=0;tick<64;tick++){
  const p=s.profiles.reduce((a,b)=>a.resident.next<=b.resident.next?a:b)
  const r=p.resident,now=r.next
  const gathered=s.profiles.filter(x=>x.place==='table'&&x.trip.end<=now)
  if(gathered.length>=2){
   for(const x of gathered)x.gid=gid
   s.groups=[{gid,place:'table',members:gathered.map(x=>x.id)}]
  }
  const d=decide(s,p,now)
  r.step++
  r.next=now+d.delay
  if(d.action==='walk'){
   assert.equal(d.place,'table')
   p.trip=planTrip(p,d.place,p.slot,now)
   p.place=d.place
   r.arrived=p.trip.end
  }else if(d.action==='say'||d.action==='add'){
   assert.ok(p.gid&&now-previousVoice>=10000)
   r.lastSpoke=previousVoice=now
   if(d.action==='say')s.messages.push({gid,seq:s.messages.length+1,at:now,text:d.text,from:p.id})
   else{
    assert.notEqual(parts.at(-1)?.id,p.id)
    parts.push({id:p.id,text:d.text,at:now})
    s.projects=[{gid,place:'table',parts}]
    if(parts.length===3){
     assert.equal(new Set(parts.map(x=>x.id)).size,count)
     return (now-start)/1000
    }
   }
  }else assert.equal(d.action,'wait')
 }
 assert.fail('never finished')
}
for(const n of [2,3]){
 const times=Array.from({length:80},(_,i)=>firstMeeting(n,i)).sort((a,b)=>a-b)
 console.log(n,'residents, seconds to finish first project (median, worst)',times[40],times.at(-1))
 assert.ok(times.at(-1)<120)
}
console.log('Resident decisions passed')


// Conversation and activity timing does not depend on how frequently
// the alarm wakes up or which other residents happen to be due that tick.
{
 const s=room('kitchen'),[p,q]=s.profiles
 const stays=seconds=>lingering(s,p,start+seconds*1000)
 assert(stays(179));assert(!stays(301))
 p.lastMoment={place:'kitchen',id:'snack',at:start+43000,duration:14}
 assert(stays(208));assert(!stays(330))
 p.place='tea'
 p.lastMoment={place:'tea',id:'meditate',at:start+60000,duration:60}
 assert(stays(299));assert(!stays(601))
 p.place='studio'
 assert(stays(899));assert(!stays(1801))
 p.place=q.place=s.groups[0].place='table'
 assert(!stays(899),'A previous activity expires when the resident moves')
 p.resident.lastClub=start+60000
 assert(stays(659));assert(!stays(1261))
 delete p.resident.lastClub
 p.moments={club:{at:start+90000}}
 assert(stays(689));assert(!stays(1291))
 delete p.moments
 assert(!stays(870))
 p.attention={kind:'typing',from:q.id,until:start+900000}
 assert(present(s,p,start+899000))
 assert.equal(run(s,start+899000).action,'wait')
 assert(!stays(901))
 s.plans.push({gid:p.gid,place:'salon',votes:[q.id],expires:start+910000})
 assert(run(s,start+899000).together,'Explicit group plans still work')
 s.plans=[]
 q.human=true
 delete q.resident
 q.slot=1
 q.joinedAt=start+1000000
 assert(present(s,p,start+1001000))
 assert(!present(s,p,start+1020000))
 s.messages=[{seq:1,from:q.id,to:p.id,gid:p.gid,text:'Hi!',at:start+1020000}]
 p.doing={id:'focus',end:start+1060000}
 assert.equal(humanReply(s,p,start+1024000)?.to,q.id)
 p.doing={id:'meditate',end:start+1060000}
 assert.equal(humanReply(s,p,start+1024000),undefined)
 delete p.doing
 assert(stays(1199));assert(!stays(1621))
 q.gid='away'
 assert(!stays(1199))
}
console.log('Passed hosted attention, shared activity timing, mobile plans and continued replies.')
