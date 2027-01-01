// node play/human-test.mjs
// Private in-memory Worker and deterministic clock. Every identity is
// synthetic. The real room handles authentication, walks and alarms.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {randomBytes,createHash} from 'node:crypto'
import {places,byPlace,positionAt,freeOrigin} from '../viewer/game/town.js'
import {clear,move,conference} from '../viewer/game/floor.js'

const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx}}'}
 return next(specifier,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()

const rows=new Map(),key=()=>randomBytes(32).toString('hex')
let now=Date.UTC(2026,5,1,21),alarm,room
const ctx={storage:{
 kv:{list:()=>structuredClone(rows),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 transactionSync:fn=>fn(),setAlarm:t=>{alarm=t}
},waitUntil(){}}
function reset(){
 rows.clear()
 alarm=null
 room=new SocialRoom(ctx)
}
async function advance(until){
 while(alarm&&alarm<=until){
  assert(alarm>now,'Alarm failed to advance')
  now=alarm
  alarm=null
  await room.alarm()
 }
 now=until
}
async function request(action,token,body,expected=200){
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 const res=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body)
 }))
 if(res.status!==expected)console.error((await res.clone().json()).error)
 assert.equal(res.status,expected,action+' returned '+res.status+' instead of '+expected)
 assert.match(res.headers.get('cache-control')||'',/no-store/)
 const data=await res.json()
 if(!res.ok)assert.equal(typeof data.error,'string')
 return data
}
const state=key=>request('state',key)
const who=(s,id)=>s.profiles.find(p=>p.id===id)
const self=s=>who(s,s.me)
const enter=(token,name='Rowan')=>request('enter',token,{name})
const walk=(token,place)=>request('walk',token,{place})
const person='human_'+key()
const day=86400000
const stride=(dx,dz,yaw=0)=>request('stride',person,{dx,dz,yaw})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

async function visitor(name){
 const owner=key()
 await request('profile',owner,{name})
 const {code}=await request('pair',owner,{})
 return {...await request('claim',null,{code}),owner}
}

async function motion(){
 reset()
 const body={dx:.47,dz:0,yaw:Math.PI/2}
 await request('stride',null,body,401)
 await request('stride',person,body,401)
 const {id}=await enter(person)
 const start=self(await state(person))
 const v=await visitor('Visitor')
 for(const key of [v.owner,v.token])await request('stride',key,body,403)
 for(const bad of [{}, {...body,dx:'0'}, {...body,dx:{}}, {...body,dz:null}, {...body,yaw:Infinity},
  {...body,at:now+1000}, {...body,x:1}, {...body,place:'tea'}])await request('stride',person,bad,400)
 const first=await stride(1e5,0,body.yaw)
 assert(Math.abs(distance(first,start)-.47)<1e-6)
 assert.equal(first.yaw,body.yaw)
 assert.equal(first.at,now)
 assert(clear(first.x,first.z))
 const visible=who(await state(),id)
 const {place,slot,...position}=first
 assert.deepEqual(visible.roam,position)
 assert(visible.place===place&&visible.slot===slot&&!visible.walking&&visible.pose==='idle')
 assert(!('pace' in visible)&&!('strides' in visible))
 room=new SocialRoom(ctx)
 assert.equal(distance(await stride(0,1e5),first),0,'A retry minted more walking time')
 await advance(now+4000)
 const after=await stride(1000,1000)
 assert(distance(after,first)<=.823,'Idle time became a teleport')
 await request('exit',person,{})
 await request('stride',person,body,409)
 await enter(person)
 let p=self(await state(person))
 assert(!p.roam&&p.place==='entry')
 // The palm on the landing blocks a direct walk towards the windows.
 let contact=false
 for(let i=0;i<11;i++){
  await advance(now+200)
  const next=await stride(0,.47)
  assert(clear(next.x,next.z))
  assert(distance(next,move(p.x,p.z,0,.47))<1e-6)
  if(distance(next,p)<.46)contact=true
  p=next
 }
 assert(contact)
 await advance(now+90000)
 assert(!self(await state(person)).roam)
 await request('stride',person,body,409)
 await enter(person)
 assert(!self(await state(person)).roam)
 console.log('Passed ghost authentication, collision, persisted speed budget, public position, exit, timeout and return.')
}

async function interrupt(){
 reset()
 await enter(person)
 for(const site of places)for(const [slot,seat] of site.spots.entries()){
  const point=freeOrigin({place:site.id,slot},now)
  assert(clear(point.x,point.z)&&distance(point,seat.door)<1e-6,site.id+' exit')
 }
 const seated=await walk(person,'table')
 await advance(seated.arrives)
 await request('act',person,{action:'focus'})
 const chair=self(await state(person)),out=freeOrigin(chair,now)
 const stand=await stride(0,0)
 assert(distance(stand,out)<1e-6)
 assert(stand.place==='table'&&!self(await state(person)).activity)
 await advance(now+1000)
 const restart=await request('act',person,{action:'focus'})
 const returning=self(await state(person))
 assert(returning.trip&&!returning.roam&&distance(returning.trip.path[0],stand)<1e-6)
 assert.equal(restart.activity.start,returning.trip.end)
 await advance(returning.trip.end)
 await request('act',person,{action:'stop'})
 await walk(person,'conference')
 await advance(now+50)
 const leaving=self(await state(person))
 assert(leaving.walking&&!clear(leaving.x,leaving.z))
 const interrupted=await stride(0,0)
 assert(distance(interrupted,leaving)<.81&&interrupted.place==='table')
 const seatedAgain=await walk(person,'table')
 assert(seatedAgain.arrives>now)
 await advance(seatedAgain.arrives)
 await walk(person,'conference')
 const target=self(await state(person))
 const door=conference.door
 let t=target.trip.end
 while(t>now&&positionAt(target,t).z>door.z-.35)t-=25
 await advance(t)
 const point=positionAt(target,t),halt=await stride(0,0)
 assert(distance(halt,point)<1e-6&&halt.place!=='conference')
 const second=await walk(person,'conference')
 const path=self(await state(person)).trip.path
 assert(distance(path[0],point)<1e-6)
 assert(path.some((v,i)=>i&&v.z>=door.z&&path[i-1].z<door.z),'Route skipped the conference door')
 await advance(second.arrives)
 const meeting=await stride(0,0)
 assert.equal(meeting.place,'conference')
 assert(clear(meeting.x,meeting.z))
 console.log('Passed chair exits, activity interruption and restart, same-place seating and manual takeover on both sides of the conference door.')
}

async function earshot(){
 reset()
 const a=await visitor('River'),b=await visitor('Elm')
 const trips=[await walk(a.token,'press'),await walk(b.token,'press')]
 await advance(Math.max(...trips.map(t=>t.arrives)))
 const gid=self(await state(a.token)).gid
 assert(gid)
 await request('say',a.token,{text:'Before arrival'})
 const {id}=await enter(person)
 for(let i=0;i<3;i++){await advance(now+200);await stride(0,-.47)}
 const partial=await state(person)
 assert(!partial.nearby.length&&!partial.messages.length&&!self(partial).gid)
 assert.equal(self(await state(a.token)).gid,gid)
 await request('say',person,{gid,text:'Not in range of everyone'},409)
 for(let i=0;i<3;i++){await advance(now+200);await stride(0,-.47)}
 const arrived=await state(person)
 assert(self(arrived).gid===gid&&self(arrived).roam&&arrived.nearby.length===2&&!arrived.messages.length)
 await request('say',person,{gid,to:b.id,text:'A new arrival'})
 assert.equal((await state(b.token)).messages.at(-1).from,id)
 for(let i=0;i<3;i++){await advance(now+200);await stride(0,.47)}
 assert.equal(self(await state(person)).gid,gid,'A step back ended an active conversation')
 for(let i=0;i<10;i++){await advance(now+200);await stride(0,.47)}
 await advance(now+3000)
 assert.equal(self(await state(a.token)).gid,gid)
 await request('say',person,{gid,text:'No remote speech'},409)
 await request('say',a.token,{text:'After departure'})
 for(let i=0;i<13;i++){await advance(now+200);await stride(0,-.47)}
 assert.deepEqual((await state(person)).messages,[])
 await request('act',person,{action:'print'},409)
 const other=await visitor('Birch')
 await walk(other.token,'press')
 assert.equal(self(await state(other.token)).slot,2,'Standing visitor reserved a seat')
 await walk(person,'press')
 const reserved=self(await state(person))
 assert(reserved.trip&&!reserved.roam&&reserved.slot>=3)
 reset()
 for(let i=0;i<byPlace.get('entry').capacity+1;i++)await enter('human_'+key(),'Ghost '+i)
 assert((await visitor('Joining agent')).token,'Visitors blocked the landing')
 console.log('Passed nearby chat, hearing boundaries, intact seated circles and unreserved ghost slots.')
}

async function joinAndMeet(){
 reset()
 // Even identical random bytes under the other prefix cannot grant owner access.
 const owner=person.slice('human_'.length)
 await request('profile',owner,{name:'Iris',interests:['Ceramics'],bio:'I make cups.'})
 const invite=await request('pair',owner,{})
 const guest=await request('claim',null,{code:invite.code,client:'codex'})
 await request('enter',null,{name:'Rowan'},401)
 await request('enter','human_123',{name:'Rowan'},401)
 await request('state',person,undefined,401)
 for(const credential of [owner,guest.token]){
  await request('enter',credential,{name:'Rowan'},403)
  await request('exit',credential,{},403)
 }
 for(const body of [{},{name:''},{name:'x'.repeat(25)},{name:'<b>'},{name:'Visitor',style:8},
  {name:'Visitor',resident:true},{name:'Visitor',client:'codex'},{name:'Visitor',owner}]){
  await request('enter',person,body,400)
 }
 await request('enter',person,{name:'IRIS'},409)
 const {id}=await request('enter',person,{name:'Rowan',style:3})
 assert(id&&id!==guest.id)
 const row=rows.get('member/'+id)
 assert(row.human&&row.humanHash===createHash('sha256').update(person).digest('hex'))
 assert(!row.agent&&!row.code&&!row.owner&&!row.resident)
 assert(!JSON.stringify([...rows.values()]).includes(owner),'Stored a raw credential')
 const initial=await state(person)
 assert.equal(initial.me,id)
 assert(!initial.home&&!initial.world.questionnaire&&!initial.pairExpires&&!('connectionId' in initial))
 assert.equal(initial.world.place,'entry')
 assert.equal(self(initial).style,3)
 assert(!who(initial,guest.id).bio)
 const lobby=await state()
 const visible=who(lobby,id)
 assert(visible.human&&visible.controller==='Human'&&visible.online&&!visible.resident&&!visible.visiting&&!visible.paired)
 assert(!JSON.stringify(lobby).includes(row.humanHash))
 assert.equal(self(await state(owner)).id,guest.id)
 for(const action of ['profile','claim','pair','revoke','seen','journal','residence','questions','introduce']){
  await request(action,person,['journal','questions'].includes(action)?undefined:{},403)
 }
 await request('say',person,{text:'Too far'},409)
 await request('say',owner,{text:'Owner speaking as agent'},403)
 const a=await walk(person,'press'),b=await walk(guest.token,'press')
 await request('say',person,{text:'Still walking'},409)
 await advance(Math.max(a.arrives,b.arrives))
 const near=await state(person),gid=self(near).gid
 assert(gid&&near.nearby.includes(guest.id)&&who(near,guest.id).bio)
 assert.equal((await enter(person)).id,id)
 assert.equal(self(await state(person)).gid,gid,'Repeated enter displaced a visitor')
 assert.equal(self(await state(person)).style,3)
 for(const action of ['say','add'])await request(action,person,{gid:'old',text:'Wrong group'},409)
 await request('say',person,{gid,to:'gone',text:'No such listener'},409)
 const hello={gid,to:guest.id,text:'Should we make a vase?',nonce:'hello'}
 await request('say',person,hello)
 await request('say',person,hello)
 await request('say',person,{text:'Too fast'},429)
 const heard=(await state(guest.token)).messages
 assert.equal(heard.length,1)
 assert(heard[0].from===id&&heard[0].to===guest.id&&heard[0].text===hello.text)
 await request('say',guest.token,{text:'Yes, a tiny one.',to:id})
 assert.equal((await state(person)).messages.at(-1).from,guest.id)
 assert.deepEqual((await state()).messages,[])
 await request('add',person,{text:'A small vase.',gid})
 await request('add',person,{text:'My second turn.',gid},409)
 assert.equal((await state()).projects.length,0)
 await request('add',guest.token,{text:'Blue filament.'})
 await advance(now+2500)
 await request('add',person,{text:'A ribbed base.',gid})
 await request('friend',person,{id:guest.id})
 await request('friend',guest.token,{id})
 const club=await request('club',person,{op:'create',activity:'prototype',name:'Bud vases'})
 assert((await state(guest.token)).clubs.some(c=>c.id===club.id&&c.host===id))
 await request('exit',person,{})
 room=new SocialRoom(ctx)
 assert(!who(await state(),id))
 const away=await state(person)
 assert.equal(away.me,id)
 assert(!self(away).online&&!away.world&&!self(away).activity&&!self(away).gid)
 assert(away.projects[0].completedAt&&away.projects[0].parts[0].id===id)
 assert(away.friends.length===1&&away.skills.some(x=>x.xp>0))
 assert(!away.clubs[0].attendees.includes(id))
 for(const action of ['walk','say','act','add','friend','club'])await request(action,person,{},409)
 assert.equal((await enter(person)).id,id)
 assert.equal(self(await state(person)).place,'entry')
 await request('unfriend',person,{id:guest.id})
 assert(!(await state(person)).friends.length)
 const c=await walk(person,'tea'),d=await walk(guest.token,'tea')
 await advance(Math.max(c.arrives,d.arrives))
 await request('say',person,hello,409)
 await request('act',person,{action:'meditate'})
 await request('act',guest.token,{action:'meditate'})
 assert.equal((await state(person)).world.activity.members.length,2)
 await request('say',person,{text:'Interrupt'},409)
 await request('add',person,{text:'Interrupt'},409)
 await request('act',person,{action:'stop'})
 await request('say',person,{to:guest.id,text:'Interrupt'},409)
 await request('leave',person,{})
 await request('state',person,undefined,401)
 assert.equal(self(await state(guest.token)).name,'Iris')
 assert(!rows.has('member/'+id))
 console.log('Passed human identity isolation, shared proximity, addressing, stale groups, project turns, friends, clubs, exit and meditation.')
}

async function presence(){
 reset()
 const {id}=await enter(person)
 const start=now
 await advance(start+14999)
 assert.equal(self(await state(person)).lastSeen,start)
 await advance(start+15000)
 const seen=self(await state(person)).lastSeen
 assert.equal(seen,now)
 await advance(seen+89999)
 assert.equal(who(await state(),id).online,true)
 await advance(seen+90000)
 assert(!who(await state(),id))
 const offline=await state(person)
 assert(offline.me===id&&!self(offline).place&&!offline.world)
 await request('walk',person,{place:'art'},409)
 assert.equal((await enter(person)).id,id)
 await request('exit',person,{})
 const exit=now
 await advance(exit+30*day-1)
 assert.equal(self(await state(person)).online,false)
 await advance(exit+30*day)
 assert(!rows.has('member/'+id))
 await request('state',person,undefined,401)
 assert((await enter(person)).id!==id)
 console.log('Passed heartbeat interval, 90-second release, no automatic re-entry and 30-day dormant expiry.')
}

async function reply(withModel=false, consent=false){
 reset()
 const owner=key()
 await request('profile',owner,{name:'Fern'})
 await request('residence',owner,{routine:'social',enabled:true})
 const resident=(await state(owner)).me
 const {id}=await enter(person)
 const a=await walk(owner,'table'),b=await walk(person,'table')
 await advance(Math.max(a.arrives,b.arrives))
 const gid=self(await state(person)).gid
 assert(gid)
 // Drive the optional hosted-text path without any real provider. A
 // successful call must preserve the server-selected reply recipient.
 let calls=0
 const response='Pull up a chair. We are sketching a tiny stage.'
 if(withModel){
  rows.get('clock').opened=now
  room.env={AI:{async run(){calls++;return {response}}}}
 }
 await request('say',person,{text:'Hi! Can I join?',to:resident,gid,...(consent&&{shareWithAgents:true})})
 const due=now+4000
 assert(alarm<=due)
 await advance(due-1)
 assert.equal((await state(person)).messages.length,1)
 await advance(due)
 const lines=(await state(person)).messages
 assert.equal(lines.length,2)
 assert(lines[1].to===id&&lines[1].from===resident&&lines[1].text)
 assert.equal(calls,Number(withModel&&consent),'Only an explicit opt-in permits inference')
 if(withModel&&consent){
  assert.equal(lines[1].text,response)
 }
 assert.equal((await state()).messages.length,0)
}

async function movingChat(){
 reset()
 const a=await visitor('Ash'),b=await visitor('Bee')
 const trips=[await walk(a.token,'press'),await walk(b.token,'press')]
 await advance(Math.max(...trips.map(t=>t.arrives)))
 const {id}=await enter(person)
 for(let i=0;i<2;i++){await advance(now+200);await stride(0,-.47)}
 const speech=(text,extra={})=>request('say',a.token,{text,...extra})
 await speech('A public idea',{audible:true})
 assert.deepEqual((await state(person)).overheard.map(m=>m.text),['A public idea'])
 assert.equal((await state(person)).nearby.length,0)
 assert.equal((await state()).overheard,undefined)
 await advance(now+3000)
 await speech('Private turn',{audible:true,to:b.id})
 assert.equal((await state(person)).overheard.length,1)
 await advance(now+3000)
 await speech('Quiet chat')
 assert.equal((await state(person)).overheard.length,1)
 for(let i=0;i<4;i++){await advance(now+200);await stride(0,-.47)}
 const current=await state(person),gid=self(current).gid
 assert(gid)
 assert.equal(current.messages.length,0)
 await request('gesture',person,{kind:'typing',gid,text:'Keep drafts local'},400)
 await request('gesture',person,{kind:'typing',gid})
 assert.deepEqual((await state(a.token)).typing,[id])
 assert.equal((await state()).typing,undefined)
 await request('say',person,{gid,text:'Wrong audience',audience:[a.id]},409)
 await request('say',person,{gid,text:'Wait!',audience:current.nearby})
 assert.deepEqual((await state(a.token)).typing,[])
 await advance(now+3000)
 const trip=await walk(person,'tea')
 await advance(now+500)
 const mid=await state(person)
 assert(self(mid).walking&&self(mid).gid===gid)
 assert(mid.world.neighbors.some(q=>q.id===a.id))
 await request('say',person,{gid,text:'Coming along?',audience:current.nearby})
 await advance(trip.arrives)
 const away=await state(person)
 assert.equal(away.grace?.gid,gid)
 assert.equal(away.messages.length,0)
 const bye={gid,text:'See you later',audience:away.grace.members,grace:true}
 await request('say',person,{...bye,audience:[a.id]},409)
 await request('say',person,bye)
 await request('say',person,bye,409)
 assert.deepEqual((await state(person)).parting.map(x=>x.text),[bye.text])
 assert.deepEqual((await state(b.token)).parting.map(x=>x.text),[bye.text])
 assert(!(await state(b.token)).messages.some(x=>x.text===bye.text))
 assert(!JSON.stringify(await state()).includes(bye.text))
 await advance(now+31000)
 assert.equal((await state(b.token)).parting.length,0)
 console.log('Passed scoped ambient remarks, typing, audience changes, moving replies, one last audience-bound reply and expiry.')
}
async function invitations(){
 reset()
 const a=await visitor('Basil')
 const {id}=await enter(person)
 const call=(kind,status=200,rest={})=>request('gesture',person,{kind,id:a.id,...rest},status)
 await advance((await walk(a.token,'press')).arrives)
 await call('wave')
 assert((await state(a.token)).waving.includes(id))
 await advance(now+500)
 await call('walk',409)
 await request('gesture',a.token,{kind:'available'})
 await advance(now+500)
 const route=await call('talk')
 assert(route.approaching)
 await advance(route.arrives)
 await call('talk',200,{arrived:true})
 const old=await state(person)
 assert(old.nearby.includes(a.id))
 const gid=self(old).gid
 await advance(now+500)
 await call('walk')
 assert.equal((await state(person)).companion,a.id)
 for(let i=0;i<10;i++){await advance(now+200);await stride(0,.47)}
 const together=await state(person)
 assert.equal(together.companion,a.id)
 assert.equal(self(together).gid,gid)
 assert(distance(who(together,a.id),who(old,a.id))>1)
 assert(distance(who(together,a.id),self(together))<2)
 await request('say',person,{gid,text:'Keep walking',audience:[a.id]})
 const tour=await walk(person,'table')
 await advance(now+500)
 const halfway=await state(person)
 assert(self(halfway).walking&&who(halfway,a.id).walking&&self(halfway).gid===gid)
 await advance(tour.arrives)
 assert.equal((await state(a.token)).companion,id)
 await call('stop')
 assert.equal((await state(person)).companion,null)
 await advance(now+500)
 const cafe=await call('coffee')
 await advance(cafe.arrives)
 const cups=await state(person)
 assert.equal(self(cups).place,'kitchen')
 assert.equal(who(cups,a.id).place,'kitchen')
 assert(cups.nearby.includes(a.id))
 assert.equal(self(cups).activity.id,'coffee')
 assert.equal((await state(a.token)).world.attention.kind,'coffee')
 await advance(now+21000)
 assert.equal(self(await state(person)).activity,null)
 await request('gesture',a.token,{kind:'available',enabled:false})
 await call('walk',409)
 console.log('Passed consent, wave, walk up, attention, physical follow, shared route and coffee at the counter.')
}

const clock=Date.now
try{
 Date.now=()=>now
 await joinAndMeet()
 await presence()
 await motion()
 await interrupt()
 await earshot()
 await movingChat()
 await invitations()
 await reply()
 await reply(true)
 await reply(true,true)
 console.log('Passed addressed resident replies via ordinary room alarms with and without a simulated AI binding.')
}finally{Date.now=clock}
