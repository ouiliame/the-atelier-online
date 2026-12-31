// Run node play/duel-test.mjs [local port] against an empty local Worker.
// All combat and timing decisions come from the live WebSocket room.
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {moves} from '../viewer/game/combat.js'
import {level} from '../viewer/game/skills.js'

const port=Number(process.argv[2]||8876)
assert.ok(Number.isInteger(port)&&port>0&&port<65536)
const origin='http://127.0.0.1:'+port
const sockets=new Set()
async function status(){
 const res=await fetch(origin+'/status',{signal:AbortSignal.timeout(6000)})
 assert.equal(res.status,200)
 return {...await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]}
}
async function join(name,cookie){
 assert.ok(cookie)
 const ws=new WebSocket(origin.replace('http:','ws:')+'/live?name='+encodeURIComponent(name),{headers:{Origin:origin,Cookie:cookie}})
 sockets.add(ws)
 const inbox=[]
 let failure
 ws.onmessage=e=>inbox.push(JSON.parse(e.data))
 ws.onerror=e=>{failure=e.error||Error(e.message)}
 const closed=new Promise(resolve=>ws.onclose=e=>{
  sockets.delete(ws)
  failure=Error(name+' disconnected ('+e.code+')')
  resolve(e.code)
 })
 async function next(type,predicate=()=>true){
  const end=Date.now()+6500
  while(Date.now()<end){
   const i=inbox.findIndex(m=>m.type===type&&predicate(m))
   if(i>=0)return inbox.splice(i,1)[0]
   if(failure)throw failure
   await sleep(8)
  }
  throw Error(name+' timed out waiting for '+type+' with '+JSON.stringify(inbox.slice(-2)))
 }
 function send(type,props={}){ws.send(JSON.stringify({type,...props}))}
 async function leave(){
  ws.close(1000,'Finished')
  assert.equal(await closed,1000)
 }
 const hello=await next('welcome'),id=hello.id
 return {name,hello,id,inbox,next,send,leave,self:hello.players.find(p=>p.id===id)}
}
async function untilServer(c,deadline){
 c.send('sync')
 const {now}=await c.next('sync')
 await sleep(Math.max(0,deadline-now)+75)
}
async function invite(a,b){
 a.send('challenge',{to:b.id})
 const offer=await b.next('challenge')
 assert.equal(offer.from,a.id)
 assert.equal(offer.to,b.id)
 await a.next('notice',m=>m.text.includes(b.name))
}
async function accept(a,b,witness){
 b.send('answer',{from:a.id,accept:true})
 const {arena}=await witness.next('arena')
 assert.equal(arena.a,a.id)
 assert.equal(arena.b,b.id)
 assert.deepEqual(arena.fighters.map(f=>f.hp),[100,100])
 assert.deepEqual(arena.score,[0,0])
 return arena
}
async function test(){
 const initial=await status()
 assert.equal(initial.online,0,'Choose an empty local room')
 const a=await join('Ash',initial.cookie)
 const b=await join('Birch',(await status()).cookie)
 const watcher=await join('Willow',(await status()).cookie)
 const alt=await join('AshTab',initial.cookie)
 const hit=()=>watcher.next('arena',m=>m.damage!==undefined)
 const pose=(id,action)=>watcher.next('player',m=>m.player.id===id&&m.player.action===action).then(m=>m.player)
 assert.equal(a.self.sword,1)
 assert.equal(b.self.sword,1)

 // A challenge grants its recipient one opportunity to answer. Neither an
 // uninvited spectator nor a second tab can enroll another player.
 alt.send('challenge',{to:a.id})
 await alt.next('notice',m=>m.text.includes('another player'))
 b.send('answer',{from:a.id,accept:true})
 await b.next('notice',m=>m.text.includes('expired'))
 await sleep(125)
 await invite(b,a)
 a.send('answer',{from:b.id,accept:false})
 await b.next('notice',m=>m.text.includes('declined'))
 await sleep(125)
 a.send('answer',{from:b.id,accept:true})
 await a.next('notice',m=>m.text.includes('expired'))
 await sleep(125)
 await invite(a,b)
 watcher.send('answer',{from:a.id,accept:true})
 await watcher.next('notice',m=>m.text.includes('expired'))
 assert.ok(!watcher.inbox.some(m=>m.type==='arena'||m.player?.action==='guard'))
 const first=await accept(a,b,watcher)
 await pose(a.id,'guard')
 await pose(b.id,'guard')
 console.log('Passed addressed consent, decline, replay, unrelated answer and same-guest rejection')

 // Queuing and cancelling an attack during the countdown must leave both
 // fighters unharmed. Exercise a real block against the first live strike.
 b.send('auto')
 await watcher.next('fight',m=>m.fighters[1].auto)
 b.send('hold')
 await watcher.next('fight',m=>!m.fighters[1].auto)
 a.send('auto')
 await watcher.next('fight',m=>m.fighters[0].auto)
 await sleep(125)
 a.send('hold')
 await watcher.next('fight',m=>!m.fighters[0].auto)
 await untilServer(watcher,first.start)
 assert.ok(!watcher.inbox.some(m=>m.type==='arena'||m.player?.action==='strike'))
 a.send('lunge')
 await a.next('notice',m=>m.text.includes('Swordplay level 2'))
 await sleep(120)
 b.send('block')
 const parry=await pose(b.id,'block')
 a.send('strike')
 const stopped=await hit()
 assert.equal(stopped.hit,'Parried')
 assert.equal(stopped.target,b.id)
 assert.equal(stopped.damage,0)
 assert.deepEqual(stopped.arena.score,[0,0])
 assert.equal(stopped.arena.fighters[1].hp,100)
 assert.equal(stopped.arena.fighters[1].stamina,100)
 assert.ok(stopped.arena.fighters[1].counter>parry.until)
 console.log('Passed countdown hold, level-one lockout, timed parry, stamina recovery and counter window')

 a.send('auto')
 await watcher.next('fight',m=>m.fighters[0].auto)
 const damage=moves.strike.hits[0][1]
 let previous=0
 for(let i=1;i<=5;i++){
  const blow=await hit()
  assert.equal(blow.target,b.id)
  assert.equal(blow.damage,damage)
  assert.equal(blow.arena.fighters[1].hp,100-damage*i)
  assert.deepEqual(blow.arena.score,[i,0])
  const at=blow.arena.fighters[0].at
  if(previous)assert.ok(at-previous>=1750,'Auto attacks arrived too early')
  previous=at
  if(i===2){
   a.send('hold')
   await watcher.next('fight',m=>m.fighters[0].auto===false&&m.fighters[1].hp===60)
   await untilServer(watcher,at+2450)
   assert.ok(!watcher.inbox.some(m=>m.type==='arena'),'Hold did not stop automatic damage')
   a.send('auto')
  }
 }
 const end=await watcher.next('arena')
 assert.equal(end.arena,null)
 assert.match(end.hit,/Ash wins/)
 const win=await a.next('score')
 assert.equal(win.wins,1)
 assert.equal(win.pts,15)
 assert.equal(level(win.skills.swordplay),2)
 assert.equal(win.inventory['Fencing ribbon'],1)
 const winner=await pose(a.id,'idle')
 assert.equal(winner.sword,2)
 await pose(b.id,'idle')
 assert.ok(!b.inbox.some(m=>m.type==='score'))
 console.log('Passed auto attack cadence, hold, resume, 100 HP defeat and level-two reward')

 await a.leave()
 await watcher.next('left',m=>m.id===a.id)
 const returning=await join('Ash',initial.cookie)
 assert.equal(returning.self.sword,2)
 await invite(returning,b)
 const second=await accept(returning,b,watcher)
 assert.notEqual(first.token,second.token)
 await untilServer(watcher,second.start)
 returning.send('lunge')
 const firstLunge=await pose(returning.id,'lunge')
 const blow=await hit()
 const fighter=blow.arena.fighters[0]
 assert.equal(blow.damage,moves.lunge.hits[0][1])
 assert.equal(fighter.stamina,100-moves.lunge.cost)
 assert.equal(fighter.ready.lunge,firstLunge.at+moves.lunge.cool)
 // The action lock is shorter than this move's own cooldown.
 await untilServer(watcher,fighter.lock)
 returning.send('lunge')
 await sleep(moves.lunge.hits[0][0]+140)
 assert.ok(!watcher.inbox.some(m=>m.player?.action==='lunge'||m.type==='arena'),'Lunge ignored its cooldown')
 await untilServer(watcher,fighter.ready.lunge)
 returning.send('lunge')
 await pose(returning.id,'lunge')
 await b.leave()
 const interrupted=await watcher.next('arena')
 assert.equal(interrupted.arena,null)
 assert.match(interrupted.hit,/left/i)
 const restored=await pose(returning.id,'idle')
 assert.equal(restored.x,returning.self.x)
 assert.equal(restored.z,returning.self.z)
 await sleep(moves.lunge.hits[0][0]+140)
 assert.ok(!watcher.inbox.some(m=>m.type==='arena'),'A delayed strike landed after disconnect')
 assert.ok(!returning.inbox.some(m=>m.type==='score'))
 console.log('Passed persisted lunge, cooldown, disconnect during wind-up and cancelled damage')
}
try{await test()}finally{
 for(const ws of sockets)if(ws.readyState===WebSocket.OPEN)ws.close(1000,'Finished')
}
for(let i=0;i<20&&(await status()).online;i++)await sleep(60)
assert.equal((await status()).online,0)
