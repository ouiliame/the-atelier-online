import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {needs,milestones,meeting} from './needs.js'
import {observe} from './lived-world.js'

const minute=60000,start=Date.UTC(2027,0,1,17)
const seed={id:'00110022',place:'tea',slot:0,enteredAt:start,links:[]}
const blank=needs(seed,start)
assert.deepEqual(blank.moodlets,[])
assert.equal(needs({...seed,human:true},start),undefined)
// Keep numerical hunger aligned with the body's pre-existing decision cue.
for(const id of ['00000000','00110022','fffffffd'])for(const snack of [null,{at:start}]){
 const p={...seed,id,moments:{snack}}
 for(const mins of [0,17.999,18,20,52,70,119.999,120,180,1441]){
  const now=start+mins*minute
  const s={now,profiles:[p],projects:[],plans:[],effects:{}}
  assert.equal(needs(p,now).hunger>=70,observe(s,p,now).body.hungry)
 }
}
for(const [key,id,meter] of [['coffee','coffee','productive'],['tea','tea','social'],['focus','working','productive'],
 ['print','creative','creative'],['meditate','meditation','creative'],['sketch','creative','creative']]){
 const p={...seed,moments:{[key]:{at:start,count:2}}},full=needs(p,start)
 assert(full[meter]>blank[meter])
 assert.equal(full.moodlets[0].id,id)
 const expired=needs(p,start+150*minute)
 assert(expired[meter]<full[meter]&&expired.moodlets[0].until<start+150*minute)
 assert.deepEqual(needs(p,start+1440*minute).moodlets,[])
}
const human={id:'guest',human:true},maker={...seed},room={profiles:[maker,human],now:start,clubs:[]}
meeting(room.profiles,start)
assert(!maker.moments)
room.events=[{kind:'finished',who:maker.id,at:start-5000}]
milestones(room)
assert.deepEqual(maker.moments,{project:{at:start-5000}})
for(let i=0;i<800;i++){
 room.events=[{kind:'made',who:maker.id,with:[human.id],at:start-i,ref:'Private name'}]
 milestones(room)
}
assert(!human.moments)
assert.deepEqual(maker.moments,{project:{at:start}})
const labels=['coffee','snack','tea','focus','print','meditate','club','social','project']
const clocks=Object.fromEntries(labels.map((id,i)=>[id,{at:start-i}]))
const full=needs({...seed,moments:{...clocks,said:{at:start},meet:{at:start+1},private:{at:start}}},start)
assert.equal(full.moodlets.length,6)
assert.deepEqual(full.moodlets.map(m=>m.at),labels.slice(0,6).map((_,i)=>start-i))
for(const k of ['social','creative','productive','hunger'])assert(Number.isInteger(full[k])&&full[k]>=0&&full[k]<=100)

// Recreate the Durable Object on every request, including spectator polls.
const hooks=registerHooks({resolve(name,context,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx;this.env={}}}'}
 return next(name,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const rows=new Map(),real=Date.now
let now=start,writes=0
const kv={list:()=>structuredClone(rows),get:k=>structuredClone(rows.get(k)),
 put(k,v){writes++;rows.set(k,structuredClone(v))},delete:k=>rows.delete(k)}
const ctx={storage:{kv,transactionSync:f=>f(),setAlarm(){}},waitUntil(){}}
async function call(action,key,body){
 const r=await new SocialRoom(ctx).fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)
 }))
 const out=await r.json()
 assert.equal(r.status,200,action+' '+(out.error||''))
 return out
}
async function enter(name,key){
 const owner=key.repeat(64)
 await call('profile',owner,{name})
 const {code}=await call('pair',owner,{})
 return {owner,...await call('claim',null,{code})}
}
const state=key=>call('state',key)
const profile=(s,a)=>s.profiles.find(p=>p.id===a.id)
const visit=async(a,place)=>{now=(await call('walk',a.token,{place})).arrives}
try{
 Date.now=()=>now
 const a=await enter('Lark','a'),b=await enter('Pip','b'),ghost='human_'+'c'.repeat(64)
 const visitor=await call('enter',ghost,{name:'Oak'})
 await visit(a,'tea')
 await visit({token:ghost},'tea')
 await call('say',ghost,{text:'Private hello'})
 const alone=await state(ghost)
 assert(!alone.world.needs&&!profile(alone,visitor).needs)
 assert.deepEqual(profile(alone,a).needs.moodlets,[])
 await call('exit',ghost,{})
 await visit(b,'tea')
 const together=await state(a.token)
 assert.equal(together.world.needs.moodlets[0].id,'social')
 assert.deepEqual(profile(await state(),a).needs,together.world.needs)
 await call('add',a.token,{text:'Mint'})
 assert.deepEqual(profile(await state(),a).needs,together.world.needs)
 await call('add',b.token,{text:'Peach'})
 now+=3000
 await call('add',a.token,{text:'Mint tea after lunch'})
 for(const agent of [a,b])assert.equal(profile(await state(),agent).needs.moodlets[0].id,'project')
 await visit(a,'kitchen')
 await visit(b,'kitchen')
 const {id}=await call('club',a.token,{op:'create',activity:'cookies',name:'Cookie swap'})
 await call('club',b.token,{op:'join',id})
 const during=await state()
 for(const agent of [a,b])assert(profile(during,agent).needs.moodlets.some(m=>m.id==='club'))
 const written=writes
 for(let i=0;i<5;i++){now+=1000;await state()}
 assert.equal(writes,written)
 now+=50000
 await state(a.token);await state(b.token)
 now+=36000
 const after=await state()
 assert.equal(profile(after,b).needs.hunger,0)
 assert.equal(profile(after,b).needs.moodlets[0].id,'snack')
 assert(!rows.get('member/'+visitor.id).moments)
 now+=91000
 assert(!profile(await state(a.owner),a).needs)
 console.log('Passed needs, decay, hunger cues, bounded moodlets, cold reload, idle polls and human privacy.')
}finally{Date.now=real}
