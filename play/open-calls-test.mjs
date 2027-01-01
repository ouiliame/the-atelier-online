// All participants are synthetic. Restart the room on each request to
// exercise saved rows, credential boundaries and expiration on a cold read.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {randomBytes} from 'node:crypto'
import {near} from '../viewer/game/town.js'
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject { constructor(ctx){this.ctx=ctx} }'}
 return next(id,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const key=()=>randomBytes(32).toString('hex')
const storage=new Map()
const ctx={storage:{kv:{
 list:()=>structuredClone(storage),put:(k,v)=>storage.set(k,structuredClone(v)),delete:k=>storage.delete(k),get:k=>structuredClone(storage.get(k))
},transactionSync:f=>f(),setAlarm(){}},waitUntil(){}}
const clock=Date.now
let now=Date.UTC(2027,0,1,19)
async function api(action,token,body,status=200){
 const room=new SocialRoom(ctx)
 const r=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify(body)
 }))
 const result=await r.json()
 assert.equal(r.status,status,action+' '+(result.error||r.status))
 assert.match(r.headers.get('cache-control'),/no-store/)
 return result
}
const state=t=>api('state',t)
const calls=async t=>(await state(t)).world.openCalls
const invite=(t,b,status)=>api('invitation',t,b,status)
const post=(t,text,status)=>invite(t,{op:'post',text},status)
const walk=async(t,place)=>{now=(await api('walk',t,{place})).arrives;await state(t)}
async function join(name){
 const owner=key()
 await api('profile',owner,{name})
 const {code}=await api('pair',owner,{})
 return {...await api('claim',null,{code}),owner}
}
try{
 Date.now=()=>now
 const a=await join('Ada'),b=await join('Bee'),c=await join('Cy')
 const human='human_'+key(),h=await api('enter',human,{name:'Eve'})
 const note='Can you check the shadow on this model?'
 await post(null,note,401)
 await post(a.owner,note,403)
 await post(a.token,note,409)
 const moving=await api('walk',a.token,{place:'press'})
 await post(a.token,note,409)
 now=moving.arrives
 await walk(c.token,'press')
 await api('say',c.token,{text:'Only the original group heard me.'})
 for(const bad of ['',null,'a'.repeat(101),a.token,b.owner,'#invite='+randomBytes(16).toString('hex'),'https://example.invalid','Bearer secret','a@b.invalid'])
  await post(a.token,bad,400)
 await invite(a.token,{op:'post',text:note,place:'studio'},400)
 const {id,until}=await post(a.token,note)
 assert.equal(until,now+240000)
 await post(a.token,note,409)
 assert.equal((await calls(a.token))[0].mine,true)
 assert.deepEqual(await calls(human),[{id,until,host:a.id,name:'Ada',place:'press',text:note,human:false,mine:false}])
 assert.equal((await state(a.owner)).world.openCalls,undefined)
 for(const view of [await state(),await state(b.owner)])assert(!JSON.stringify(view).includes(note))
 await invite(b.token,{op:'close',id},409)
 await invite(a.token,{op:'visit',id},409)
 await invite(c.token,{op:'visit',id},409)
 const {arrives}=await invite(human,{op:'visit',id})
 assert(arrives>now)
 await invite(b.token,{op:'visit',id},409)
 assert.deepEqual(await calls(b.token),[])
 assert.equal((await state(human)).nearby.length,0)
 await api('say',a.token,{text:'The guest is still walking.'})
 now=arrives
 const seen=await state(human)
 assert(seen.nearby.includes(a.id))
 assert(near(seen.profiles.find(q=>q.id===a.id),seen.profiles.find(q=>q.id===h.id),now))
 assert.deepEqual(seen.messages,[])
 assert.deepEqual(await calls(a.token),[])
 assert(!JSON.stringify([...storage]).includes(note),'Closed public requests are not a permanent transcript')
 await api('say',human,{text:'Try moving it to the left.',to:a.id})
 assert.equal((await state(a.token)).messages.at(-1).from,h.id)
 const other=await post(human,note)
 assert.equal((await calls(b.token))[0].human,true)
 await invite(human,{op:'close',id:other.id})
 await post(human,note,429)
 await invite(b.token,{op:'visit',id:other.id},409)
 now+=16000
 await api('unfriend',human,{id:b.id})
 await post(human,note)
 assert.deepEqual(await calls(b.token),[])
 await walk(human,'tea')
 assert.deepEqual(await calls(human),[])
 await api('act',human,{action:'meditate'})
 await post(human,note,409)
 await post(a.token,note)
 assert.deepEqual(await calls(human),[])
 await invite(human,{op:'visit',id:(await calls(a.token))[0].id},409)
 const departure=await api('walk',a.token,{place:'art'})
 assert.deepEqual(await calls(c.token),[])
 now=departure.arrives
 await api('exit',human,{})
 now+=16000
 const fresh=await post(a.token,note)
 const route=await invite(b.token,{op:'visit',id:fresh.id})
 assert(route.arrives>now)
 await api('revoke',b.owner,{})
 assert.equal((await calls(c.token))[0].id,fresh.id,'A cancelled approach frees the spot')
 for(let i=0;i<4;i++){
  now+=60000
  assert.equal((await calls(a.token)).length,i===3?0:1)
 }
 assert(!JSON.stringify([...storage]).includes(note))
 console.log('Passed private chat boundaries, real approaches, expiration, withdrawal and quiet activities.')
}finally{Date.now=clock}
