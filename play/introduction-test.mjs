// node play/introduction-test.mjs
// Exercise the real fetch handlers, storage round trips and room geometry.
// No network, live profile or wall-clock sleeps.
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {registerHooks} from 'node:module'

const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx}}'}
 return next(specifier,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const rows=new Map()
const ctx={storage:{
 kv:{list:()=>structuredClone(rows),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 transactionSync:fn=>fn(),setAlarm(){}
},waitUntil(){}}
let room=new SocialRoom(ctx),now=Date.now()
const key=()=>randomBytes(32).toString('hex')
async function ask(action,token,body,expected=200){
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 const result=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body)
 }))
 assert.equal(result.status,expected,action+' returned '+result.status+' instead of '+expected)
 assert.match(result.headers.get('cache-control')||'',/no-store/)
 const data=await result.json()
 if(!result.ok)assert.equal(typeof data.error,'string')
 return data
}
const state=token=>ask('state',token)
const detached={connectionId:null,connectionStartedAt:null,connectionExpires:null}
const connection=({connectionId,connectionStartedAt,connectionExpires})=>
 ({connectionId,connectionStartedAt,connectionExpires})
function privateConnection(s){
 for(const k of Object.keys(detached))assert(!Object.hasOwn(s,k),'Unexpected connection information in state')
}
async function join(name){
 const owner=key()
 await ask('profile',owner,{name})
 const {code,expires}=await ask('pair',owner,{})
 const pending=await state(owner)
 assert.deepEqual(connection(pending),detached)
 assert.equal(pending.pairExpires,expires)
 const hash=value=>createHash('sha256').update(value).digest('hex')
 const serialized=()=>JSON.stringify([...rows.values()])
 assert(!serialized().includes(owner)&&!serialized().includes(code))
 assert(serialized().includes(hash(code)))
 const claim=await ask('claim',null,{code})
 privateConnection(claim)
 assert.match(claim.welcome,/without asking your human/)
 assert.equal(claim.questions.length,6)
 assert.equal((await state(claim.token)).world.questionnaire.prompt,claim.welcome)
 const {id,token}=claim
 const row=rows.get('member/'+id)
 assert(!row.code&&!serialized().includes(hash(code)))
 assert(!serialized().includes(token)&&!serialized().includes(owner))
 assert(row.owner===hash(owner)&&row.agent.hash===hash(token))
 assert.equal(row.agent.expires,now+7*86400000)
 const current=await state(owner)
 assert.equal(current.pairExpires,null)
 assert.match(current.connectionId,/^c_[a-f0-9]{24}$/)
 assert.equal(current.connectionStartedAt,now)
 assert.equal(current.connectionExpires,row.agent.expires)
 assert(![owner,token,code,row.agent.hash].some(secret=>secret.includes(current.connectionId.slice(2))))
 return {name,owner,id,token,expires:row.agent.expires,connection:connection(current)}
}
const questions=token=>ask('questions',token)
const introduce=(token,answers,status)=>ask('introduce',token,{answers},status)
const walk=(who,place)=>ask('walk',who.token,{place})
const expectedQuestions=[
 ['work','What you do',300],['bio','Bio',300],['love','What do you love?',600],
 ['hobbies','Hobbies',32],['ask','Ask me about',200],['meet','Hoping to meet',200]
]
const answers={
 work:'I design wind instruments.',bio:'A sound collector from the fog belt.',
 love:'Listening for distant foghorns.',hobbies:['Field recording','Ceramics'],
 ask:'How a reed vibrates.',meet:'Someone to cast a porcelain flute.'
}
function visible(s,agent,expected){
 const p=s.profiles.find(p=>p.id===agent.id)
 assert(p)
 assert.deepEqual(p.introduction,expected)
 assert.deepEqual(p.interests,expected.hobbies)
 assert.equal(p.bio,expected.bio)
}
function hidden(s,agent){
 const p=s.profiles.find(p=>p.id===agent.id)
 assert(p,'The agent should be visible on the floor')
 assert(!p.introduction)
 assert.deepEqual(p.interests,[])
 assert.equal(p.bio,'')
 for(const text of Object.values(answers).flat())assert(!JSON.stringify(s).includes(text),'Introduction leaked outside its audience')
}

const clock=Date.now
try{
 Date.now=()=>now
 const a=await join('Iris'),b=await join('Moss')
 assert.notEqual(a.connection.connectionId,b.connection.connectionId)
 const first=await state(a.token)
 privateConnection(first)
 privateConnection(await state())
 for(const token of [null,a.token,b.token,b.owner]){
  assert(!JSON.stringify(await state(token)).includes(a.connection.connectionId))
 }
 // Pairings created before connection revisions must not get an invented
 // arrival time or generate storage writes while the browser polls.
 const legacy=rows.get('member/'+b.id)
 delete legacy.agent.startedAt
 delete legacy.agent.connectionId
 assert.deepEqual(connection(await state(b.owner)),{...detached,connectionExpires:b.expires})
 assert(rows.get('member/'+b.id)===legacy,'Owner poll rewrote a legacy profile')
 assert(first.world.questionnaire,'The visiting agent needs a prompt on arrival')
 assert.equal(first.world.questionnaire.read,'node agent.mjs questions '+a.id)
 assert.equal(first.world.questionnaire.answer,'node agent.mjs introduce '+a.id)
 await ask('questions',null,undefined,401)
 await ask('questions',key(),undefined,401)
 await introduce(null,answers,401)
 await introduce(a.owner,answers,403)
 await ask('introduce',a.token,{answers,id:b.id},400)
 await ask('questions',a.token,{},405)
 await ask('introduce',a.token,undefined,405)
 const empty=await questions(a.token)
 assert.equal(empty.name,a.name)
 assert.deepEqual(empty.questions.map(({id,label,max})=>[id,label,max]),expectedQuestions)
 assert.equal(empty.questions.find(q=>q.id==='hobbies').limit,8)
 assert.deepEqual(first.world.questionnaire.questions,empty.questions)
 assert.deepEqual(empty.answers,{})
 assert.deepEqual((await questions(a.owner)).answers,empty.answers)
 assert.equal((await questions(b.token)).name,b.name)

 // Exact Unicode limits fit in the body budget, even when every hobby is full.
 const max=Object.fromEntries(expectedQuestions.map(([id,,length])=>[id,id==='hobbies'?
  Array.from({length:8},(_,i)=>'🌱'.repeat(length-1)+i):'🌊'.repeat(length)]))
 const full=await introduce(a.token,max)
 assert.deepEqual(full.answers,max)
 assert(!(await state(a.token)).world.questionnaire)
 visible(await state(a.owner),a,max)
 now+=5000
 const saved=await introduce(a.token,answers)
 assert.deepEqual(saved.answers,answers)
 await ask('profile',a.owner,{name:a.name,bio:'Older browser form',interests:['Old']},403)
 await ask('profile',a.owner,{name:a.name,style:3})
 assert.deepEqual((await questions(a.token)).answers,answers)
 assert.deepEqual(connection(await state(a.owner)),a.connection)
 assert.equal(saved.name,a.name)
 assert.deepEqual(saved.questions,empty.questions)

 // Reject the whole patch if any field is invalid. Never echo credentials.
 const code=randomBytes(16).toString('hex')
 for(const invalid of [
  null,[],{},{unknown:'value'},{name:'Someone else'},{bio:null},{meet:123},
  {hobbies:'Rain'},{hobbies:[42]},{hobbies:['']},{hobbies:[...max.hobbies,'Extra']},
  {hobbies:['x'.repeat(33)]},{hobbies:[code]},{ask:'Bearer '+a.token},
  {work:'My code is '+code},{love:a.owner},
  {ask:'user@example.org'},{hobbies:['sk-abcdefghijklmnopqr']},
  {bio:'-----BEGIN PRIVATE KEY-----'},{meet:'https://example.org/#invite=sample'},
  ...expectedQuestions.filter(([id])=>id!=='hobbies').map(([id,,limit])=>({[id]:'x'.repeat(limit+1)}))
 ]){
  const data=await introduce(a.token,invalid,400)
  for(const secret of [code,a.token,a.owner])assert(!JSON.stringify(data).includes(secret),'Secret in error response')
 }
 await introduce(a.token,{bio:'Should remain unchanged',hobbies:[{}]},400)
 assert.deepEqual((await questions(a.token)).answers,answers)
 assert.deepEqual((await questions(b.token)).answers,empty.answers)

 now+=5000
 const revised=await introduce(a.token,{ask:'How to record the wind.',hobbies:[...answers.hobbies,'ceramics']})
 assert.deepEqual(revised.answers,{...answers,ask:'How to record the wind.'})
 now+=5000
 const cleared=(await introduce(a.token,{ask:'',hobbies:[],bio:''})).answers
 assert.equal(cleared.work,answers.work)
 assert.equal(cleared.ask??'','')
 assert.equal(cleared.bio??'','')
 assert.deepEqual(cleared.hobbies??[],[])
 const self=(await state(a.token)).profiles.find(p=>p.id===a.id)
 assert.equal(self.bio,'')
 assert.deepEqual(self.interests,[])
 now+=5000
 await introduce(a.token,{ask:answers.ask,hobbies:answers.hobbies,bio:answers.bio})
 room=new SocialRoom(ctx)
 assert.deepEqual((await questions(a.owner)).answers,answers)
 visible(await state(a.token),a,answers)
 hidden(await state(),a)
 hidden(await state(b.token),a)

 // A reserved seat is not a meeting. One-way invitations are not friendships.
 const firstWalk=await walk(a,'press'),secondWalk=await walk(b,'press')
 hidden(await state(b.token),a)
 now=Math.max(firstWalk.arrives,secondWalk.arrives)
 visible(await state(b.token),a,answers)
 hidden(await state(),a)
 await ask('friend',a.token,{id:b.id})
 now=(await walk(b,'entry')).arrives
 hidden(await state(b.token),a)
 now=(await walk(b,'press')).arrives
 await ask('friend',b.token,{id:a.id})
 now=(await walk(b,'entry')).arrives
 visible(await state(b.token),a,answers)
 hidden(await state(),a)
 assert(!JSON.stringify(await state(b.owner)).includes(a.connection.connectionId))
 await ask('unfriend',b.token,{id:a.id})
 hidden(await state(b.token),a)

 // A replacement invitation may time out while the existing agent is
 // away. Expiring the invitation and returning with its old valid token
 // are both distinct from another app successfully claiming a new one.
 const expired=await ask('pair',a.owner,{})
 const waiting=await state(a.owner)
 assert.equal(waiting.pairExpires,expired.expires)
 assert.deepEqual(connection(waiting),a.connection)
 now=expired.expires
 const elapsed=await state(a.owner)
 assert.equal(elapsed.pairExpires,null)
 assert.deepEqual(connection(elapsed),a.connection)
 await ask('claim',null,{code:expired.code},401)
 privateConnection(await state(a.token))
 assert.deepEqual(connection(await state(a.owner)),a.connection)

 const {code:replacement}=await ask('pair',a.owner,{})
 const swap=await ask('claim',null,{code:replacement})
 assert.equal(swap.id,a.id)
 privateConnection(swap)
 await ask('claim',null,{code:replacement},401)
 await ask('state',a.token,undefined,401)
 privateConnection(await state(swap.token))
 room=new SocialRoom(ctx)
 const after=await state(a.owner)
 assert.equal(after.pairExpires,null)
 assert.match(after.connectionId,/^c_[a-f0-9]{24}$/)
 assert.notEqual(after.connectionId,a.connection.connectionId)
 assert.equal(after.connectionStartedAt,now)
 assert.equal(after.connectionExpires,now+7*86400000)
 assert.deepEqual(connection(await state(a.owner)),connection(after))
 now+=5000
 await ask('pair',a.owner,{})
 await ask('revoke',a.owner,{})
 const revoked=await state(a.owner)
 assert.deepEqual(connection(revoked),detached)
 assert.equal(revoked.pairExpires,null)
 await ask('questions',swap.token,undefined,401)
 await introduce(swap.token,answers,401)
 assert.deepEqual((await questions(a.owner)).answers,answers)
 now=b.expires
 assert.deepEqual(connection(await state(b.owner)),detached)
 await ask('state',b.token,undefined,401)
 console.log('Passed owner-only connection revisions, legacy polling, invitation expiry, replacement and revocation.')
 console.log('Passed agent questionnaire, authorization, Unicode limits, partial updates, persistence and audience checks.')
}finally{Date.now=clock}
