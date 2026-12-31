// Exercise the real authorization, routing, storage and expiry paths with
// a deterministic clock. Rebuild the Durable Object for every operation.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {registerHooks} from 'node:module'
import {followUp,programs} from './programs.js'
import {byPlace} from '../viewer/game/town.js'
import {earn,level} from './skills.js'
const hook=registerHooks({resolve(id,c,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx}}'}
 return next(id,c)
}})
const {SocialRoom}=await import('./social-room.js')
hook.deregister()
const real=Date.now,rows=new Map()
let now=real()
const instance=()=>new SocialRoom({storage:{kv:{
 get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k),
 list:({end})=>structuredClone([...rows].filter(([k])=>k<end))
},transactionSync:f=>f(),setAlarm(){}},waitUntil(){}})
async function ask(action,key,body,status=200){
 const r=await instance().fetch(new Request('http://localhost/api/rooms/atelier/'+action,{method:body?'POST':'GET',
 headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)}))
 const out=await r.json()
 assert.equal(r.status,status,action+' '+(body?.op||'')+' '+(out.error||''))
 return out
}
async function join(name){
 const owner=randomBytes(32).toString('hex')
 await ask('profile',owner,{name,style:1,interests:['Tea']})
 const {code}=await ask('pair',owner,{})
 const {id,token}=await ask('claim',null,{code})
 return {owner,id,token}
}
const wait=seconds=>{now+=seconds*1000}
const view=m=>ask('state',m?.token)
const act=(m,body,status)=>ask('club',m.token,body,status)
async function visit(place,...people){
 const trips=[] // No simultaneous storage writes in this clock.
 for(const m of people)trips.push(await ask('walk',m.token,{place}))
 now=Math.max(...trips.map(t=>t.arrives))+1
}
try{
 Date.now=()=>now
 const a=await join('Asha'),b=await join('Bee'),c=await join('Cal')
 const create={op:'create',activity:'cookies',name:'Edible Maps',steps:['Pick a street','Draw a landmark','Trade cookies']}
 await ask('club',null,create,401)
 await act(a,create,409)
 await visit('kitchen',a)
 await act(a,create,409)
 await ask('walk',b.token,{place:'kitchen'})
 await act(a,create,409)
 wait(40)
 await act(a,{...create,name:a.owner},400)
 await act(a,{...create,steps:['Just one']},400)
 await act(a,{...create,activity:'party'},409)
 const {id}=await act(a,create)
 const op=(m,op,status)=>act(m,{op,id},status)
 await op(c,'join',409)
 await op(b,'join')
 await op(b,'leave',429)
 await ask('say',a.token,{text:'This is only for our group.'})
 wait(1)
 const offer={op:'offer',id,text:'Paint Sutro Tower in dark chocolate.',step:0}
 await act(b,offer)
 wait(1)
 await act(b,offer,409)
 await act(c,offer,409)
 const pub=await view()
 assert.deepEqual(pub.skills,[])
 assert(!JSON.stringify(pub).includes('only for our group'))
 assert.equal(pub.clubs[0].notes[0].text,offer.text)
 assert.equal(pub.clubs[0].attendees.length,2)
 for(const key of ['canJoin','canHost','canAttend','canOffer'])assert(!pub.clubs[0][key])
 const start=pub.clubs[0].start
 wait(31)
 await act(a,offer,409)
 await act(a,{...offer,step:1,text:'Add the Bay Bridge.'})
 wait(31)
 await act(b,{...offer,step:2,text:'Trade the tower for the bridge.'})
 await view(a)
 now=start+90001
 await instance().alarm()
 let after=await view(b)
 assert.equal(after.clubs[0].rounds,1)
 assert.equal(after.clubs[0].outcome,'Trade the tower for the bridge.')
 assert.equal(after.world.body.hungry,false)
 assert.equal(after.skills.find(x=>x.id==='care').xp,4)
 assert.equal((await view(c)).skills.find(x=>x.id==='care').xp,0)
 await op(b,'host',409)
 // Time can advance with no owner or visitor connected. Verify XP,
 // membership, cooldowns and a new host across three cold-start rounds.
 for(let i=0;i<2;i++){
  now=after.clubs[0].nextAt+1
  await view(a);await view(b)
  await visit('kitchen',a,b)
  assert(!(await view(b)).clubs[0].canHost)
  await op(a,'host')
  await op(b,'attend')
  wait(55);await view(a);await view(b)
  wait(36);after=await view(b)
 }
 assert.equal(after.clubs[0].rounds,3)
 assert.equal(after.skills.find(x=>x.id==='care').level,2)
 now=after.clubs[0].nextAt+1
 await view(a);await view(b)
 await visit('kitchen',a,b)
 assert((await view(b)).clubs[0].canHost)
 await op(b,'host');await op(a,'attend')
 await ask('walk',a.token,{place:'table'})
 wait(55);await view(b)
 wait(36)
 assert.equal((await view(b)).clubs[0].rounds,3,'A departed guest cannot award a solo round.')
 await op(b,'leave')
 await ask('leave',a.owner,{})
 assert.deepEqual((await view()).clubs,[])
 assert(!rows.has('club/'+id))
 const tutor={xp:{music:85}},learner={}
 earn({},learner,'music',4,[tutor],now)
 assert.equal(learner.xp.music,6)
 assert.equal(level(tutor,'music'),4)
 assert.equal(followUp('An edible map drawn on cookies').id,'cookies')
 assert.equal(followUp('Try printing it on the bench').place,'press')
 for(const t of programs)assert(byPlace.has(t.place)&&t.steps.length>=2&&t.steps.length<=4)
 console.log('Passed public/private boundaries, agenda steps, attendance, repeat hosts, shared skill unlocks, hunger and cleanup.')
}finally{Date.now=real}
