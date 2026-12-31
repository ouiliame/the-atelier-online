// Node 26, no test dependencies. Run in an empty test room.
//   node room-test.mjs [http://127.0.0.1:8876] [--stations]
// --stations exercises real 40s printing and plant cooldowns in a fresh room.
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {skills,quests,level,threshold} from '../viewer/game/skills.js'
import {route} from '../viewer/game/routes.js'
import {seats, clear, duelPads, spots} from '../viewer/game/floor.js'

const base = new URL(process.argv.slice(2).find(s=>!s.startsWith('--')) || 'http://127.0.0.1:8876')
if (base.protocol === 'ws:') base.protocol = 'http:'
if (base.protocol === 'wss:') base.protocol = 'https:'
const clients = new Set()
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const samePose = (a,b) => {
  assert.ok(distance(a,b) < .001, 'Unexpected player coordinates')
  assert.equal(a.yaw,b.yaw)
}
async function status() {
  const r = await fetch(new URL('/status',base),{signal:AbortSignal.timeout(8000)})
  assert.equal(r.status,200)
  const cookie = r.headers.get('set-cookie')?.split(';')[0]
  return {...await r.json(),cookie}
}

// Buffer events, including bursts like the final strike, score and arena exit.
// Every expectation consumes one message. Waiting for a later message must not
// discard earlier broadcasts that another assertion still needs.
function connect(name, cookie, style=1) {
  const url = new URL('/live',base)
  url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:'
  url.search = new URLSearchParams({name,style})
  const headers = {Origin:base.origin}
  if (cookie) headers.Cookie = cookie
  const ws = new WebSocket(url,{headers})
  const inbox = []
  let closeCode, error
  ws.onmessage = event => inbox.push(event.data==='pong' ? {type:'pong'} : JSON.parse(event.data))
  ws.onerror = event => {error = event.error || Error(event.message)}
  ws.onclose = event => {closeCode=event.code}
  async function until(f,description) {
    const end = Date.now()+8000
    do {
      const value = f()
      if (value) return value
      if (error) throw error
      if (closeCode) throw Error(name+' closed with '+closeCode+' before '+description)
      await wait(10)
    } while (Date.now()<end)
    throw Error(name+' timed out waiting for '+description+' with '+JSON.stringify(inbox.slice(-4)))
  }
  const next = (type,when=()=>true) => until(()=>{
    const index = inbox.findIndex(m=>m.type===type && when(m))
    return index<0 ? undefined : inbox.splice(index,1)[0]
  },type)
  const send = (type,data={}) => ws.send(JSON.stringify({type,...data}))
  const player = (id,when) => next('player',m=>m.player.id===id && when(m.player)).then(m=>m.player)
  const exit = async (expected=1000) => {
    if (expected===1000 && ws.readyState===WebSocket.OPEN) ws.close(1000,'Test complete')
    assert.equal(await until(()=>closeCode,'close'),expected)
    clients.delete(client)
  }
  const client = {ws,send,next,player,inbox,exit}
  clients.add(client)
  return client
}

async function join(name,cookie,style) {
  const c = connect(name,cookie,style)
  const hello = await c.next('welcome')
  const me = hello.players.find(p=>p.id===hello.id)
  assert.ok(me && clear(me.x,me.z))
  for(const key of Object.keys(skills)){
    assert.ok(Number.isSafeInteger(hello.skills[key])&&hello.skills[key]>=0)
    const xp=hello.skills[key]
    assert.ok(xp>=threshold(level(xp))&&xp<threshold(level(xp)+1))
  }
  assert.equal(me.mic,false)
  assert.equal(me.seat,null)
  assert.equal(me.action,'idle')
  return Object.assign(c,{id:me.id,me,hello})
}

async function test() {
  const initial = await status()
  assert.equal(initial.capacity,12)
  assert.equal(initial.online,0,'Use an empty test room to avoid interrupting players')
  assert.match(initial.cookie || '',/^atelier_guest=/)
  const a = await join('  River   Test  ',initial.cookie)
  const b = await join('Juniper',undefined,99)
  assert.equal(a.me.name,'River Test')
  assert.equal(b.me.style,0)
  assert.equal(a.hello.players.length,1)
  assert.deepEqual(b.hello.players,[a.me,b.me])
  assert.deepEqual((await a.next('join')).player,b.me)
  assert.ok(distance(a.me,b.me)>.74)
  assert.equal((await status()).online,2)
  a.ws.send('ping')
  await a.next('pong')

  // A valid move following rejected input is a FIFO barrier at the observer.
  a.ws.send('{')
  a.ws.send('null')
  a.send('move',{seq:1,x:'bad',z:a.me.z,yaw:0})
  a.send('move',{seq:2,x:a.me.x,z:null,yaw:0})
  a.send('move',{seq:-1,x:a.me.x,z:a.me.z,yaw:0})
  a.send('signal',{to:b.id,data:{blocked:true}})
  a.send('chat',{text:'   '})
  await wait(270)
  const chair = seats.map((s,index)=>({...s,index})).filter(s=>distance(s,b.me)<2.6)
    .sort((s,t)=>distance(s,a.me)-distance(t,a.me))[0]
  assert.ok(chair,'No chair near the second spawn')
  const yaw = Math.atan2(chair.x-a.me.x,chair.z-a.me.z)
  const step = Math.max(.3,distance(a.me,chair)-2.25)
  const start = {x:a.me.x+Math.sin(yaw)*step,z:a.me.z+Math.cos(yaw)*step,yaw}
  assert.ok(clear(start.x,start.z) && distance(start,chair)<2.6)
  a.send('move',{seq:1,...start})
  samePose(await b.next('move',m=>m.id===a.id),start)
  a.send('move',{seq:1,x:a.me.x,z:a.me.z,yaw:0})
  a.send('chat',{text:'  Hi    from\u0000   the studio   '})
  const chat = await b.next('chat')
  assert.deepEqual(chat,{type:'chat',id:a.id,name:a.me.name,text:'Hi from the studio'})
  assert.deepEqual(await a.next('chat'),chat)
  assert.ok(!b.inbox.some(m=>m.type==='move'||m.type==='signal'))
  a.send('act',{action:'wave'})
  const wave = await b.player(a.id,p=>p.action==='wave')
  assert.ok(wave.until>wave.at)
  console.log('Passed welcome, malformed input, motion, chat and wave')

  const observer = await join('Observer')
  a.send('mic',{on:true})
  await b.player(a.id,p=>p.mic)
  const signal = {key:'check',ready:true}
  b.send('signal',{to:a.id,from:'ignored',data:signal})
  assert.deepEqual(await a.next('signal'),{type:'signal',from:b.id,data:signal})
  a.send('signal',{to:b.id,data:signal})
  assert.deepEqual(await b.next('signal'),{type:'signal',from:a.id,data:signal})
  a.send('mic',{on:false})
  await observer.player(a.id,p=>!p.mic)
  assert.ok(!observer.inbox.some(m=>m.type==='signal'))
  console.log('Passed opt-in, addressed signaling and sender identity')

  await wait(130)
  a.send('sit',{index:chair.index})
  b.send('sit',{index:chair.index})
  const sat = (await observer.next('player',m=>m.player.seat===chair.index)).player
  const [first,second] = sat.id===a.id?[a,b]:[b,a]
  samePose(sat,chair)
  assert.equal(sat.action,'work')
  first.send('move',{seq:2,x:start.x,z:start.z,yaw:start.yaw})
  assert.match((await second.next('notice')).text,/sitting|occupied/i)
  await wait(120)
  first.send('stand')
  samePose(await observer.player(first.id,p=>p.seat===null && p.action==='idle'),first===a?start:b.me)
  assert.ok(!observer.inbox.some(m=>m.type==='move'&&m.id===first.id),'A seated player moved')
  second.send('sit',{index:chair.index})
  samePose(await observer.player(second.id,p=>p.seat===chair.index),chair)
  await wait(120)
  second.send('stand')
  samePose(await observer.player(second.id,p=>p.seat===null && p.action==='idle'),second===a?start:b.me)
  console.log('Passed competing seat claims, release and return positions')

  await wait(120)
  a.send('arena')
  const waiting = (await observer.next('arena')).arena
  assert.equal(waiting.a,a.id)
  assert.equal(waiting.b,null)
  b.send('arena')
  const match = (await observer.next('arena')).arena
  assert.equal(match.b,b.id)
  assert.deepEqual(match.score,[0,0])
  samePose(await observer.player(a.id,p=>p.action==='guard'),duelPads[0])
  samePose(await observer.player(b.id,p=>p.action==='guard'),duelPads[1])
  observer.send('arena')
  assert.match((await observer.next('notice')).text,/occupied/i)
  observer.send('sync')
  const {now} = await observer.next('sync')
  assert.ok(now<match.start,'Missing countdown')
  a.send('strike')
  await wait(Math.max(0,match.start-now)+130)
  assert.ok(!observer.inbox.some(m=>m.type==='arena'||m.player?.action==='strike'),'Early strike')
  b.send('block')
  a.send('strike')
  const parry = await observer.next('arena')
  assert.match(parry.hit,/parried/i)
  assert.deepEqual(parry.arena.score,[0,0])
  for(let i=1;i<=5;i++){
    await wait(940) // 320 ms to resolve a hit + 940 ms exceeds strike cooldown
    a.send('strike')
    const hit = await observer.next('arena')
    assert.deepEqual(hit.arena.score,[i,0])
    assert.equal(hit.arena.fighters[1].hp,100-i*20)
  }
  const reward = await a.next('score')
  assert.equal(reward.skill,'swordplay')
  assert.equal(reward.skills.swordplay,15)
  assert.equal(reward.skills.focus,0,'Short desk visit should not earn Focus')
  assert.equal(reward.xp,a.me.xp+15)
  assert.equal(reward.wins,a.me.wins+1)
  assert.ok(reward.items.includes('Fencing ribbon'))
  const end = await observer.next('arena')
  assert.equal(end.arena,null)
  assert.match(end.hit,/River Test wins/)
  samePose(await observer.player(a.id,p=>p.action==='idle'),start)
  samePose(await observer.player(b.id,p=>p.action==='idle'),b.me)
  console.log('Passed countdown, parry, health and five hits, winner reward and reset')

  a.send('arena')
  await observer.next('arena',m=>m.arena?.a===a.id)
  await wait(135)
  a.send('leaveArena')
  await observer.next('arena',m=>m.arena===null)
  await wait(135)
  a.send('arena')
  await observer.next('arena',m=>m.arena?.a===a.id)
  b.send('arena')
  await observer.next('arena',m=>m.arena?.b===b.id)
  await a.exit()
  assert.equal((await observer.next('arena')).arena,null)
  await b.next('left',m=>m.id===a.id)
  const returning = await join(a.me.name,initial.cookie)
  assert.equal(returning.me.xp,reward.xp)
  assert.equal(returning.me.wins,reward.wins)
  assert.deepEqual(returning.hello.items,reward.items)
  assert.equal(returning.hello.arena,null)
  assert.deepEqual(returning.hello.skills,reward.skills)
  console.log('Passed voluntary exit, opponent disconnect and returning guest score')

  const more = await Promise.all(Array.from({length:initial.capacity-clients.size},(_,i)=>join('Guest '+i)))
  assert.equal((await status()).online,initial.capacity)
  await connect('Overflow').exit(4001)
  const oversized = more.pop()
  oversized.ws.send('x'.repeat(16385))
  await oversized.exit(1009)
  await b.next('left',m=>m.id===oversized.id)
  const last = await join('Replacement')
  assert.equal((await status()).online,initial.capacity)
  last.ws.close()
  await last.exit()
  await b.next('left',m=>m.id===last.id)
  console.log('Passed capacity limit, oversized input, vacancy reuse and default close')
}

async function testStations(){
  const {cookie}=await status()
  const maker=await join('Potter',cookie)
  const guest=await join('Visitor')
  const watch=await join('Witness')
  async function walk(c,kind){
    const target=typeof kind==='number'?spots[kind]:spots.find(s=>s.kind===kind)
    let from=c.pose||c.me
    const path=route(from,target)
    assert.ok(path.length,'Missing path to '+kind)
    for(const to of path){
      const n=Math.ceil(distance(from,to)/.91)
      const origin=from
      for(let step=1;step<=n;step++){
        const x=origin.x+(to.x-origin.x)*step/n
        const z=origin.z+(to.z-origin.z)*step/n
        await wait(213)
        c.seq=(c.seq||0)+1
        c.send('move',{seq:c.seq,x,z,yaw:.27})
        from=await watch.next('move',m=>m.id===c.id)
        samePose(from,{x,z,yaw:.27})
      }
    }
    c.pose=from
    assert.ok(distance(c.pose,target)<.3,'Missed '+target.label)
  }
  const use=(c,kind)=>c.send('use',{index:spots.findIndex(s=>s.kind===kind)})
  const restored=async c=>samePose(await watch.player(c.id,p=>p.seat===null&&p.action==='idle'&&distance(c.pose,p)<.001),c.pose)
  const check=async (c,kind,action,expected)=>{
    use(c,kind)
    const station=await watch.player(c.id,p=>p.seat===kind)
    assert.equal(station.action,action)
    samePose(station,expected||spots.find(s=>s.kind===kind))
    assert.equal(station.until===0,kind==='tea')
    return station
  }
  await Promise.all([walk(maker,'printer'),walk(guest,'plant')])
  await check(maker,'printer','print',{x:20.27,z:-16.61,yaw:Math.PI/2})
  const began=(await watch.next('world')).world.print
  assert.ok(began>maker.hello.now)
  await check(guest,'plant','water')
  assert.ok((await watch.next('world')).world.water>began)
  const writer=await join('Writer')
  await walk(writer,'note')
  const index=seats.findIndex(s=>/desk/i.test(s.label)&&distance(s,writer.pose)<2.45)
  assert.ok(index>=0)
  writer.send('sit',{index})
  const working=await watch.player(writer.id,p=>p.action==='work')
  assert.equal(working.seat,index)
  await Promise.all([restored(guest),restored(maker)])
  const garden=await guest.next('score')
  assert.equal(garden.skill,'botany')
  assert.equal(garden.skills.botany,5)
  assert.ok(!maker.inbox.some(m=>m.type==='score'),'Vase issued before printing finished')
  use(maker,'printer')
  await maker.next('notice',m=>/already printing/.test(m.text))
  use(guest,'plant')
  await guest.next('notice',m=>/damp/.test(m.text))
  console.log('Passed station poses, timed release, printer and water cooldowns')

  await Promise.all([walk(maker,'piano'),walk(guest,'piano')])
  await check(maker,'piano','play',{x:13.62,z:-4.18,yaw:0})
  use(guest,'piano')
  await guest.next('notice',m=>/using this station/.test(m.text))
  await Promise.all([
    restored(maker),
    (async()=>{
      await walk(guest,'easel')
      await check(guest,'easel','paint',{x:9.17,z:-4.82,yaw:-.57})
      await restored(guest)
    })()
  ])
  assert.equal((await maker.next('score')).skill,'music')
  assert.equal((await guest.next('score')).skill,'art')
  // Cover the replicated world state while the printer and Focus timers run.
  const companion=await join('Tea guest')
  await Promise.all([walk(guest,'tea'),walk(companion,'tea'),walk(maker,'lamp')])
  const firstPad=await check(guest,'tea','meditate')
  use(companion,'tea')
  const secondPad=await watch.player(companion.id,p=>p.seat==='tea')
  assert.equal(secondPad.action,'meditate')
  assert.equal(secondPad.until,0)
  const separation=distance(firstPad,secondPad)
  assert.ok(separation>=.45&&separation<3.5,'Two guests should take distinct nearby tea cushions')
  maker.send('use',{index:spots.findIndex(s=>s.kind==='lamp'),light:'rain'})
  await watch.next('world',m=>m.world.light==='rain')
  await walk(maker,'salon')
  use(maker,'salon')
  const party=(await watch.next('world',m=>m.world.party>0)).world
  assert.equal(party.host,maker.id)
  const hosting=await maker.next('score',m=>m.skill==='hosting')
  assert.ok(hosting.items.includes(quests.find(q=>q.requires.hosting).reward))
  await wait(140)
  use(maker,'salon')
  await watch.next('world',m=>!m.world.party&&!m.world.host)
  await watch.player(maker.id,p=>p.action==='idle'&&p.seat===null)
  await walk(maker,'projector')
  use(maker,'projector')
  await watch.next('world',m=>m.world.slide===1)
  await restored(maker)
  const speaker=spots.filter(s=>s.kind==='speaker').sort((a,b)=>distance(a,maker.pose)-distance(b,maker.pose))[0]
  await walk(maker,spots.indexOf(speaker))
  maker.send('use',{index:spots.indexOf(speaker)})
  await watch.next('world',m=>m.world.track===1)
  console.log('Passed party start and stop, shared lighting, speakers and projector')

  maker.send('sync')
  const {now}=await maker.next('sync')
  await wait(Math.max(0,began+40000-now))
  const prize=await maker.next('score',m=>m.items.includes('Copper vase'))
  assert.equal(prize.pts,10)
  assert.equal(prize.skill,'making')
  const focus=await writer.next('score')
  assert.equal(focus.skill,'focus')
  assert.equal(focus.skills.focus,5)
  const tea=await guest.next('score',m=>m.skill==='meditation')
  assert.equal(tea.skills.meditation,5)
  assert.ok(tea.items.includes(quests.find(q=>q.requires.botany).reward))
  guest.send('stand')
  companion.send('stand')
  await Promise.all([restored(guest),restored(companion)])
  console.log('Passed timed Focus and Meditation, piano, art and automatic quest rewards')
  await maker.next('notice',m=>/print complete/i.test(m.text))
  await maker.exit()
  const owner=await join('Potter',cookie)
  assert.ok(owner.hello.items.includes('Copper vase'))
  const latest=maker.inbox.filter(m=>m.type==='score').reduce((a,b)=>a.xp>b.xp?a:b,prize)
  assert.equal(owner.me.xp,latest.xp)
  assert.deepEqual(owner.hello.skills,latest.skills)
  assert.equal(owner.hello.world.light,'rain')
  console.log('Passed 40-second completion, notice and persistent Copper vase')
}

try {
  await test()
  if(process.argv.includes('--stations')){
    await Promise.all([...clients].map(c=>c.exit()))
    await testStations()
  }
} finally {
  await Promise.allSettled([...clients].map(c=>c.exit()))
}
assert.equal((await status()).online,0)
console.log('All WebSocket checks passed. Room empty.')
