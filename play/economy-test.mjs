// Node 26. Isolated room with synthetic guests and a controllable clock.
// This exercises the actual message handlers without seeding a live account.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {level,threshold,recipes,printMs,stackLimit,quests,focusMs,meditationMs} from '../viewer/game/skills.js'
import {spots} from '../viewer/game/floor.js'

registerHooks({resolve(name,context,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject {constructor(ctx){this.ctx=ctx}}'}
 return next(name,context)
}})
globalThis.WebSocketRequestResponsePair=class{}
const {AtelierRoom}=await import('./worker.js')
const data=new Map(), clock=Date.now
let now=clock()
Date.now=()=>now
const kv={
 get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v)),delete:k=>data.delete(k),
 list:({prefix,limit,startAfter=''})=>[...data].filter(([k])=>k.startsWith(prefix)&&k>startAfter).sort().slice(0,limit)
}
const storage={kv,transactionSync:fn=>fn(),setAlarm:async at=>{storage.at=at}}
const makeRoom=()=>new AtelierRoom({storage,getWebSockets:()=>[],setWebSocketAutoResponse(){},waitUntil(){}})
const room=makeRoom()
const seat=spots.findIndex(s=>s.kind==='printer')
function player(id,key){
 const events=[]
 const p={id,key,name:id,...spots[seat],skills:room.profile(key).skills,seat:null,action:'idle',refill:now,tokens:100}
 const ws={readyState:WebSocket.OPEN,send:s=>events.push(JSON.parse(s)),deserializeAttachment:()=>({id}),serializeAttachment(){}}
 room.players.set(id,{p,ws})
 const send=m=>{now+=120;room.webSocketMessage(ws,JSON.stringify(m))}
 return {p,ws,events,send,profile:()=>room.profile(key)}
}
const recipe=recipes[0],reward=quests[0].reward
kv.put('guest/a',{xp:20,wins:0,skills:{botany:5,meditation:5},items:[recipe.name,reward,'Vegan snack']})
const a=player('A','guest/a'),alt=player('A2','guest/a'),b=player('B','guest/b'),other=player('B2','guest/b')
const give=(to,item=reward,amount=1)=>a.send({type:'give',to,item,amount})
const print=name=>a.send({type:'use',index:seat,recipe:name})

try{
 assert.equal(a.profile().inventory[reward],1)
 for(const bad of [0,2,-1,1.5,null,'1',false,{},[]])give('B',reward,bad)
 for(const bad of ['constructor','toString','__proto__','Unknown',null,{},[]])give('B',bad)
 give('A');give('A2');give('absent')
 b.p.x+=4.1
 give('B')
 b.p.x=a.p.x
 assert.equal(a.profile().inventory[reward],1)
 assert.ok(!b.profile().inventory[reward])
 give('B');give('B')
 assert.equal(b.profile().inventory[reward],1)
 assert.ok(!a.profile().inventory[reward])
 assert.ok(a.profile().completed.includes(reward))
 assert.ok(!b.profile().completed.includes(reward))
 assert.equal(other.events.findLast(m=>m.type==='inventory').inventory[reward],1)
 assert.ok(!alt.events.findLast(m=>m.type==='inventory').inventory[reward])
 a.send({type:'consume',item:'Vegan snack'})
 assert.equal(alt.events.findLast(m=>m.type==='inventory').boost,'focus')
 assert.equal(a.profile().xp,20)
 room.credit(alt.p,'work','focus')
 room.credit(a.p,'work','focus')
 assert.equal(a.profile().skills.focus,10)
 assert.ok(!a.profile().inventory[reward])
 assert.equal(a.profile().boost,null)
 assert.ok(!a.profile().inventory['Vegan snack'])
 now+=focusMs(2)
 room.credit(a.p,'work','focus')
 assert.equal(a.profile().skills.focus,15,'Newly shortened sessions must count')
 assert.equal(a.profile().inventory['Sketch pencil'],1)
 room.score(a.p,'swordplay',15,'Fencing ribbon',true)
 assert.equal(a.profile().inventory['Fencing glove'],1)
 give('B','Fencing glove')
 room.score(alt.p,'swordplay',5)
 assert.ok(!a.profile().inventory['Fencing glove'])
 assert.equal(b.profile().inventory['Fencing glove'],1)

 // A running print reserves the last slot. Reject gifts in both directions
 // when a recipient is full. A blocked transfer must never debit the sender.
 const r=b.profile()
 r.inventory[recipe.name]=stackLimit
 room.write(b.p.key,r)
 give('B',recipe.name)
 assert.equal(a.profile().inventory[recipe.name],1)
 for(const name of ['Unknown',null,{},recipes.at(-1).name])print(name)
 assert.equal(kv.get('print-job'),undefined)
 const before=a.profile()
 before.inventory[recipe.name]=stackLimit-1
 room.write(a.p.key,before)
 print(undefined)
 assert.equal(room.world.printMs,40000)
 assert.equal(storage.at,room.world.print+40000)
 assert.equal(room.world.printedBy,a.p.name)
 b.send({type:'give',to:'A',item:recipe.name,amount:1})
 assert.equal(b.profile().inventory[recipe.name],stackLimit)
 assert.equal(a.profile().inventory[recipe.name],stackLimit-1)
 room.leave(a.ws);room.leave(alt.ws)
 clearTimeout(room.printTimer)
 now=storage.at
 const restart=makeRoom()
 restart.alarm()
 room.alarm()
 assert.equal(a.profile().skills.making,recipe.xp)
 assert.equal(a.profile().inventory[recipe.name],stackLimit)
 assert.equal(kv.get('print-job'),undefined)
 const back=player('A','guest/a')
 back.send({type:'use',index:seat,recipe:recipe.name})
 assert.equal(kv.get('print-job'),undefined)
 assert.equal(level(a.profile().skills.making),2)
 for(const spec of recipes){
  const r=back.profile()
  r.skills.making=threshold(spec.level)
  delete r.inventory[spec.name]
  room.write(back.p.key,r)
  back.send({type:'use',index:seat,recipe:spec.name})
  assert.equal(room.world.recipe,spec.name)
  assert.equal(room.world.printMs,printMs(spec.level))
  now=storage.at
  room.alarm()
  assert.equal(back.profile().inventory[spec.name],1)
  assert.equal(back.profile().skills.making,threshold(spec.level)+spec.xp)
  back.send({type:'stand'})
 }
 assert.ok(printMs(8)<printMs(1)&&focusMs(4)<focusMs(1)&&meditationMs(4)<meditationMs(1))
 console.log('Passed legacy inventory, single gifts, multi-tab balances, consumables, stack limits, offline completion and all recipes.')
}finally{
 clearTimeout(room.printTimer)
 for(const {ws} of room.players.values())room.leave(ws)
 Date.now=clock
}
