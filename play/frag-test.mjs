// Run against a fresh local Worker, never a shared or public match.
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {FragRoom} from './frag-room.js'
import {EYE,RUN,clear,rules,trace} from '../viewer/game/pulse.js'

function simulation(){
 // Keep the real timer callbacks out of this synchronous virtual-clock test.
 const room=new FragRoom(),sockets=[],clock=Date.now
 let now=clock()
 Date.now=()=>now
 const tick=ms=>room.tick(now+=ms)
 const send=(type,data={},index=0)=>room.receive(sockets[index],JSON.stringify({type,...data}))
 const trigger=(on,pitch=.04,yaw=0)=>send('fire',{on,pitch,yaw})
 try{
  for(let i=0;i<4;i++){
   const ws={frames:[],send(data){this.frames.push(JSON.parse(data))}}
   sockets.push(ws)
   room.enter(ws,{id:String(i),name:'Test '+i,bot:false,style:i})
  }
  assert.equal(room.bots.length,0)
  const [a,b,c,d]=room.players
  const aisle=()=>{
   Object.assign(a,{x:18.52,z:-15.08})
   Object.assign(b,{x:18.52,z:-8.08})
   Object.assign(c,{x:44.74,z:-12.81})
   Object.assign(d,{x:42.7,z:-17.15})
  }
  aisle()
  trigger(true);trigger(false)
  assert.equal(a.shield,0)
  assert.equal(b.hp,rules.hp,'protected opponent')
  trigger(true);trigger(false)
  assert.equal(a.ammo,rules.mag-1,'spamming clicks cannot bypass cadence')
  tick(rules.shield+1)
  trigger(true)
  assert.equal(b.hp,rules.hp-rules.damage)
  tick(rules.cadence-1)
  assert.equal(b.hp,rules.hp-rules.damage)
  tick(1)
  trigger(false)
  assert.equal(b.hp,rules.hp-2*rules.damage)
  tick(rules.cadence)
  trigger(true,0);trigger(false)
  assert.equal(b.hp,rules.hp-2*rules.damage-rules.head)
  tick(rules.cadence)
  trigger(true,0,Math.atan2(c.x-a.x,c.z-a.z));trigger(false)
  assert.equal(c.hp,rules.hp,'wall blocks light')
  tick(rules.cadence)
  const pulses=ws=>ws.frames.flatMap(f=>f.shots)
  assert.deepEqual(pulses(sockets[0]),pulses(sockets[3]))
  assert.deepEqual(pulses(sockets[0]).map(s=>s.damage),[undefined,rules.damage,rules.damage,rules.head,undefined])
  assert.ok(pulses(sockets[0]).every(s=>s.y===EYE))
  send('reload')
  tick(rules.reload-1)
  trigger(true)
  assert.equal(a.ammo,rules.mag-5)
  tick(1)
  assert.equal(a.ammo,rules.mag-1)
  trigger(false)
  tick(rules.cadence)
  a.ammo=1
  b.hp=1
  trigger(true);trigger(false)
  assert.equal(a.reload,now+rules.reload)
  assert.equal(a.frags,1)
  assert.equal(b.deaths,1)
  assert.equal(b.respawn,now+rules.respawn)
  send('fire',{on:true,pitch:0,yaw:0},1)
  assert.ok(!b.held)
  tick(rules.respawn-1)
  assert.equal(b.hp,0)
  assert.equal(a.ammo,rules.mag)
  assert.ok(pulses(sockets[0]).at(-1).frag)
  tick(1)
  assert.equal(b.hp,rules.hp)
  assert.equal(b.shield,now+rules.shield)
  assert.equal(b.respawn,0)
  tick(rules.shield)
  aisle()
  a.frags=rules.limit-1
  b.hp=1
  trigger(true);tick(1)
  assert.equal(room.winner,a.id)
  assert.ok(room.intermission)
  assert.ok(!a.held)
  assert.equal(room.round,1)
  tick(rules.intermission)
  assert.equal(room.round,2)
  assert.equal(room.winner,undefined)
  assert.ok(room.players.every(p=>p.hp===rules.hp&&p.ammo===rules.mag&&!p.deaths&&!p.frags&&!p.held))
  aisle()
  const start=a.z
  const move=seq=>send('move',{seq,x:a.x,z:1000,yaw:0,pitch:0,hp:1})
  for(let seq=1;seq<=8;seq++)move(seq)
  assert.ok(a.z>start&&a.z<=start+.1*RUN+1e-7,'same timestamp cannot buy more speed')
  assert.equal(a.hp,rules.hp)
  assert.equal(a.seq,8)
  tick(100)
  const stopped=a.z
  move(4)
  assert.equal(a.z,stopped)
  move(9)
  assert.ok(a.z<=stopped+.1*RUN+1e-7&&clear(a.x,a.z))
  tick(room.end-now)
  assert.ok(room.intermission)
  tick(rules.intermission)
  assert.equal(room.round,3)
  aisle()
  tick(rules.shield+1)
  const seen=now
  tick(96)
  b.x+=.48
  assert.equal(trace({...a,yaw:0,pitch:.04},room.players).target,null)
  send('fire',{on:true,yaw:0,pitch:.04,seen,age:70})
  trigger(false)
  assert.equal(b.hp,rules.hp-rules.damage,'use the visible snapshot for a crossing player')
  tick(rules.cadence)
  send('fire',{on:true,yaw:0,pitch:.04,seen,age:5})
  trigger(false)
  assert.equal(b.hp,rules.hp-rules.damage,'reject stale positions')
 }finally{
  Date.now=clock
  for(const ws of sockets)room.leave(ws)
 }
 assert.equal(room.timer,null)
 assert.equal(room.players.length,0)
}

const port=Number(process.argv[2]||8876)
assert.ok(Number.isInteger(port)&&port>0&&port<65536)
const base='http://127.0.0.1:'+port
const status=async(path='/frag-status')=>(await fetch(base+path)).json()
const clients=[]
async function until(test,label,ms=5000){
 const deadline=Date.now()+ms
 do{
  const found=await test()
  if(found)return found
  await wait(15)
 }while(Date.now()<deadline)
 assert.fail('Timeout waiting for '+label)
}
function connect(name,style){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/frag?'+new URLSearchParams({name,style}),{headers:{Origin:base}})
 const client={ws,frames:[],shots:[],send:m=>ws.send(JSON.stringify(m)),
  get self(){return this.frames.at(-1)?.players.find(p=>p.id===this.id)}}
 clients.push(client)
 ws.onmessage=({data})=>{
  const m=JSON.parse(data)
  if(m.type==='pong'){client.pong=m;return}
  if(m.type==='welcome')client.id=m.id
  client.frames.push(m)
  client.shots.push(...m.shots)
 }
 ws.onclose=e=>client.closed=e.code
 return client
}
// Pick two stationary, unshielded humans in line of sight, with the bots
// already gone. No test-only commands or privileged positions on the wire.
async function humanTag(){
 const watch=clients[0]
 const {shooter,target,yaw}=await until(()=>{
  const {now,players}=watch.frames.at(-1)
  if(players.some(p=>p.bot)||players.length!==clients.length)return
  for(const p of players){
   if(!p.hp||p.reload||p.ammo<6)continue
   for(const q of players){
    if(q.id===p.id||!q.hp||q.shield>now)continue
    const yaw=Math.atan2(q.x-p.x,q.z-p.z)
    if(trace({...p,yaw,pitch:0},players).target===q)
     return {shooter:clients.find(c=>c.id===p.id),target:clients.find(c=>c.id===q.id),yaw}
   }
  }
 },'visible pair of players')
 const before=shooter.self.frags,losses=target.self.deaths
 const frag=c=>c.shots.find(s=>s.frag&&s.id===shooter.id&&s.target===target.id)
 shooter.send({type:'fire',on:true,yaw,pitch:0})
 await until(()=>frag(shooter)&&frag(target)&&frag(watch),'shared player tag')
 shooter.send({type:'fire',on:false})
 assert.equal(shooter.self.frags,before+1)
 assert.equal(target.self.deaths,losses+1)
 assert.equal(target.self.hp,0)
 assert.ok(target.self.respawn>target.frames.at(-1).now)
 assert.deepEqual(frag(shooter),frag(watch))
}
async function sockets(){
 assert.equal((await fetch(base+'/frag')).status,426)
 assert.equal((await fetch(base+'/frag-status',{method:'POST'})).status,405)
 const empty=await status()
 assert.equal(empty.online,0)
 assert.equal(empty.bots,0)
 assert.equal((await fetch(base+'/frag-status')).headers.get('set-cookie'),null)
 const social=await status('/status')
 try{
  const a=connect(' Test\u0000   One ',7)
  await until(()=>a.id,'welcome')
  const initial=a.frames[0]
  assert.equal(initial.type,'welcome')
  assert.equal(initial.end-initial.now,rules.duration)
  assert.equal(initial.players.filter(p=>p.bot).length,3)
  assert.equal(a.self.name,'Test One')
  assert.equal(a.self.style,7)
  assert.equal(a.self.hp,rules.hp)
  assert.equal(a.self.ammo,rules.mag)
  assert.ok(a.self.shield>initial.now)
  assert.ok(initial.players.every(p=>clear(p.x,p.z)))
  assert.equal(initial.players.find(p=>p.bot).shield,0)
  a.ws.send('{')
  a.send({type:'move',seq:999,x:null,z:50,yaw:0,pitch:0})
  a.send({type:'ping'})
  a.send({type:'fire',on:true,yaw:0,pitch:.04})
  a.send({type:'fire',on:false})
  a.send({type:'reload'})
  await until(()=>a.pong&&a.self.reload&&a.shots.find(s=>s.id===a.id),'tap and reload')
  assert.equal(a.shots.filter(s=>s.id===a.id).length,1)
  assert.equal(a.self.seq,0)
  await until(()=>a.self.ammo===rules.mag&&!a.self.reload,'refilled magazine')
  await until(()=>a.shots.some(s=>s.id.startsWith('bot-')),'bots firing',8500)
  assert.ok(initial.players.some(p=>p.bot&&a.frames.at(-1).players.some(q=>q.id===p.id&&Math.hypot(q.x-p.x,q.z-p.z)>.05)))
  const b=connect('Second',90)
  await until(()=>b.id,'second player')
  assert.equal(b.self.style,0)
  assert.equal((await status()).bots,2)
  assert.deepEqual(await status('/status'),social)
  b.send({type:'move',x:b.self.x,z:b.self.z,yaw:1,pitch:.2,seq:1})
  await until(()=>a.frames.at(-1).players.some(p=>p.id===b.id&&p.seq===1),'shared movement')
  b.send({type:'fire',on:true,yaw:0,pitch:1})
  await until(()=>a.shots.filter(s=>s.id===b.id).length>=3,'replicated held trigger')
  b.send({type:'fire',on:false})
  assert.deepEqual(a.shots.filter(s=>s.id===b.id).slice(0,2),b.shots.filter(s=>s.id===b.id).slice(0,2))
  for(let i=2;i<empty.capacity;i++)connect('Arena '+i,i%8)
  await until(()=>clients.every(c=>c.id),'capacity')
  assert.equal((await status()).bots,0)
  await humanTag()
  const overflow=connect('Overflow',0)
  await until(()=>overflow.closed,'capacity close')
  assert.equal(overflow.closed,4001)
  b.ws.send('x'.repeat(1025))
  await until(()=>b.closed,'invalid packet close')
  assert.equal(b.closed,1009)
  assert.equal((await status()).online,empty.capacity-1)
 }finally{
  for(const {ws} of clients)if(ws.readyState===WebSocket.OPEN)ws.close(1000,'Done')
 }
 await until(async()=>(await status()).online===0,'final disconnect')
 assert.deepEqual(await status(),empty)
}
simulation()
await sockets()
console.log('Passed arena shots, cover, timing, health, respawn, scoring, rematch, live WebSockets, bots, capacity and room isolation.')
