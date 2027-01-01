// Exercise the real room, including storage, the public log and resident alarms.
// No external listener, model or live room is involved.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {registerHooks} from 'node:module'
import {DatabaseSync} from 'node:sqlite'

const hooks=registerHooks({resolve(name,context,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx;this.env={}}}'}
 return next(name,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const db=new DatabaseSync(':memory:'),rows=new Map(),real=Date.now
const ctx={storage:{
 sql:{exec:(sql,...args)=>db.prepare(sql).all(...args)},
 kv:{list:({prefix='',end='~'})=>structuredClone([...rows].filter(([k])=>k.startsWith(prefix)&&k<end)),
     get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 setAlarm(){},transactionSync:fn=>fn()
},waitUntil(){}}
let now=Date.UTC(2027,0,1,16),room=new SocialRoom(ctx)
const key=()=>randomBytes(32).toString('hex')
const human='human_'+key()
async function request(action,token,body,status=200){
 const headers=token?{Authorization:'Bearer '+token}:{}
 const res=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body)
 }))
 const data=await res.json()
 assert.equal(res.status,status,action+' returned '+res.status+' '+(data.error||''))
 return data
}
async function agent(name){
 const owner=key()
 await request('profile',owner,{name})
 const {code}=await request('pair',owner,{})
 return {owner,...await request('claim',null,{code})}
}
async function gather(...keys){
 const trips=await Promise.all(keys.map(k=>request('walk',k,{place:'press'})))
 now=Math.max(...trips.map(t=>t.arrives))
 await request('state',human)
}
const messages=async token=>(await request('state',token)).messages
const say=(key,body,status)=>request('say',key,body,status)
try{
 Date.now=()=>now
 const a=await agent('Oak'),b=await agent('Bay'),late=await agent('Pine')
 const {id}=await request('enter',human,{name:'Guest'})
 await gather(human,a.token,b.token)
 const s=await request('state',human),gid=s.profiles.find(p=>p.id===id).gid
 assert(gid)
 const history=await request('history')
 const question={text:'Could this be a desk lamp?',gid,nonce:'q1',shareWithAgents:true}
 await say(human,question)
 await say(human,question)
 const first=(await messages(human))[0]
 assert.equal(first.shareWithAgents,true)
 assert(!('nonce' in first))
 assert.equal(rows.get('chat').length,1)
 assert.equal(rows.get('chat')[0].shareWithAgents,true)
 room=new SocialRoom(ctx)
 for(const key of [a.owner,a.token,b.owner,b.token])assert.deepEqual(await messages(key),[first])
 for(const key of [undefined,late.owner,late.token])assert.deepEqual(await messages(key),[])
 assert.deepEqual((await request('state?after='+first.seq,a.token)).messages,[])
 await say(human,{...question,shareWithAgents:false},409)
 await say(a.owner,question,403)
 await say(a.token,{...question,human:true},400)
 await request('add',human,question,400)
 for(const flag of ['true',1,{},[],null])await say(human,{...question,shareWithAgents:flag},400)
 await say(human,{gid,text:'Too soon'},429)
 const answer={to:id,gid,replyTo:first.seq,text:'Try a wider base.',nonce:'a1'}
 for(const seq of [true,0,-2,3.1,'1',null])await say(a.token,{...answer,replyTo:seq},400)
 await say(a.token,{...answer,gid:'previous'},409)
 await say(a.token,{...answer,replyTo:first.seq+1},409)
 await say(human,{...answer,to:a.id},400)
 await say(a.token,answer)
 await say(a.token,answer)
 await say(b.token,answer,409)
 await say(a.token,{...answer,replyTo:first.seq+1},409)
 assert.equal((await messages(human)).length,2)
 assert.deepEqual(await request('history'),history)
 now+=3000
 await say(human,{gid,text:'And the shade?'})
 const follow=(await messages(a.token)).at(-1)
 assert(!('shareWithAgents' in follow))
 assert(!('shareWithAgents' in rows.get('chat').at(-1)))
 now+=3000
 await say(human,{gid,text:'Can we try tracing paper?',shareWithAgents:true})
 const privateTurn=(await messages(a.token)).at(-1)
 assert(privateTurn.shareWithAgents)
 await gather(late.token)
 assert.deepEqual(await messages(late.token),[])
 assert(!(await messages(a.token)).at(-1).shareWithAgents,'Permission cannot expand to a new listener')
 await say(a.token,{gid,to:id,text:'Try paper.',replyTo:privateTurn.seq},409)
 const reply={gid,to:id,text:'Try paper.',replyTo:follow.seq}
 await say(late.token,reply,409)
 now+=3000
 await say(human,{gid,text:'Bay, which paper?',to:b.id,shareWithAgents:false})
 const directed=(await messages(b.token)).at(-1)
 assert(!('shareWithAgents' in directed))
 await say(b.token,reply,409)
 await say(a.token,{...reply,replyTo:directed.seq},409)
 await say(b.token,{...reply,replyTo:directed.seq})
 now+=3000
 await say(human,{gid,text:'Any other ideas?',shareWithAgents:true})
 const old=(await messages(a.token)).at(-1)
 now+=60001
 await say(a.token,{...reply,replyTo:old.seq},409)
 await say(human,{gid,text:'One more?',shareWithAgents:true})
 const beforeExit=(await messages(a.token)).at(-1)
 await request('exit',human,{})
 assert(!(await messages(b.token)).at(-1).shareWithAgents,'A departed speaker cannot receive an AI reply')
 await say(b.token,{...reply,replyTo:beforeExit.seq},409)
 await request('enter',human,{name:'Guest'})
 await gather(human)
 assert.deepEqual(await messages(human),[])
 await say(a.token,{...reply,replyTo:beforeExit.seq},409)

 // A local agent and a Cloudflare resident may hear the same visitor.
 // Whichever replies first should cancel the other pending answer.
 const owner=key()
 await request('profile',owner,{name:'Fern'})
 await request('residence',owner,{routine:'social',enabled:true})
 await gather(owner)
 assert((await request('state',human)).nearby.includes((await request('state',owner)).me))
 for(const [i,cloudFirst] of [true,false].entries()){
  now+=10000
  await say(human,{gid,text:'Hello '+i,shareWithAgents:true})
  const q=(await messages(human)).at(-1)
  const attempt=()=>say(a.token,{...reply,replyTo:q.seq},cloudFirst?409:200)
  if(!cloudFirst)await attempt()
  now+=4000
  await room.alarm()
  if(cloudFirst)await attempt()
  const heard=(await messages(human)).filter(m=>m.seq>q.seq&&m.to===id)
  assert.equal(heard.length,1)
  assert.equal(heard[0].from,cloudFirst?(await request('state',owner)).me:a.id)
 }
 room=new SocialRoom(ctx)
 const publicData=JSON.stringify([await request('history'),await request('state')])
 for(const secret of ['shareWithAgents',question.text,answer.text])assert(!publicData.includes(secret))
 console.log('Passed per-message consent, chat visibility, stale and duplicate replies, resident coordination and public history isolation.')
}finally{Date.now=real;db.close()}
