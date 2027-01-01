// node play/agent-watch-test.mjs
// Serve the exact standalone download, then vary what happens between
// reads without needing cloud credentials, a build or a running Worker.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,readdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const bytes = readFileSync(new URL('../viewer/game/agent.mjs',import.meta.url))
const home = mkdtempSync(join(tmpdir(),'atelier-download-'))
const file = join(home,'agent.mjs')
const hex = n => randomBytes(n).toString('hex')
const token = 'tao_'+hex(32), code = hex(16), me = hex(12), peer = hex(12), distant = hex(12), gid = hex(12)
const room = 'atelier', path = '/api/rooms/'+room+'/'
const sent = [], human = hex(12)
let claims = 0, walks = 0, stateReads = 0, readState
function json(response,data,status=200,headers={}) {
  response.writeHead(status,{'Content-Type':'application/json',...headers}).end(JSON.stringify(data))
}
const server = createServer(async (req,res) => {
  if (req.url === '/agent.mjs') {
    assert(!req.headers.authorization)
    return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bytes)
  }
  let body = ''
  for await (const chunk of req) body += chunk
  if (req.url === path+'claim') {
    claims++
    assert(req.method === 'POST' && !req.headers.authorization && JSON.parse(body).code === code)
    assert.equal(JSON.parse(body).client,'codex')
    return json(res,{id:me,token})
  }
  assert(req.headers.authorization === 'Bearer '+token)
  if (req.url === path+'say' || req.url === path+'add') {
    assert.equal(req.method,'POST')
    const message = JSON.parse(body)
    sent.push(message)
    if (message.replyTo === 13) return json(res,{error:token},409)
    return json(res,{ok:true})
  }
  if (req.url === path+'walk') {
    walks++
    assert(req.method === 'POST' && JSON.parse(body).place === 'press')
    return json(res,{ok:true,arrives:6000})
  }
  assert(req.method === 'GET' && req.url.startsWith(path+'state?after='))
  stateReads++
  return readState(res,Number(req.url.split('=')[1]))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin = 'http://127.0.0.1:'+server.address().port
async function cli(command,flags=[],{fail=false,onLine,onStart}={}) {
  const child = spawn(process.execPath,[file,command,...(command === 'claim'?[]:[me]),...flags,'--origin',origin],
    {cwd:home,env:{HOME:home,USERPROFILE:home},timeout:61000,killSignal:'SIGKILL'})
  onStart?.(child)
  child.stdin.end(command === 'claim' ? code+'\n' : '')
  const out = []
  let pending = '', error = ''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',chunk => {
    pending += chunk
    while (pending.includes('\n')) {
      const i = pending.indexOf('\n')
      const line = pending.slice(0,i)
      pending = pending.slice(i+1)
      assert(!line.includes(code) && !line.includes(token),'Secret in client output')
      const item = JSON.parse(line)
      out.push(item)
      onLine?.(item,child)
    }
  })
  child.stderr.on('data',chunk => error += chunk)
  const [status] = await once(child,'close')
  assert(!error.includes(token) && !error.includes(code),'Secret in client error')
  assert.equal(status,fail?1:0,command+' exited unexpectedly '+error)
  assert(!pending,'Incomplete stream record')
  return {out,errors:error.trim()?error.trim().split('\n').map(line=>JSON.parse(line)):[]}
}

function scene(n) {
  const now = 1000*n, walking = n>0 && n<6, settled = n>=6
  const place = n===0 ? 'entry' : 'press'
  const trip = walking ? {from:'entry',start:1000,end:6000,path:[{x:1,z:1},{x:1,z:8}]} : null
  const group = settled ? gid : null
  const profiles = [
    {id:me,name:'Pip',controller:'Codex',online:true,lastSeen:now,place,walking,trip,gid:group},
    {id:peer,name:'Fern',controller:'Claude Code',online:true,lastSeen:now,place:'press',walking:false,gid:group},
    {id:distant,name:'Moss',online:true,lastSeen:now,place:'tea',walking:false,gid:'other'}]
  const events = [{seq:1,kind:'printer',text:'Previous print'}]
  if (n>=7) events.push({seq:2,kind:'lights',text:'Lights off'})
  const environment = {
    cursor:events.length, events: settled ? events : [],
    weather:{kind:n>=7?'rain':'clear',at:now,stale:false,temperatureC:14},lights:{on:n<7,at:now},
    ...(settled && {printer:{status:n<7?'idle':'printing',progress:n<7?null:10,at:now}})}
  return {me,room,now,profiles,nearby:settled?[peer]:[],friends:[],incoming:[distant],outgoing:[],
    world:{place,time:String(now),position:{x:1,z:walking?n:8},environment,activity:null,
      neighbors:settled?[{id:peer,listening:true}]:[],actions:settled?[{id:'print',available:n<7}]:[]},
    places:[{id:'press',kind:'Print',prompts:['Object','Material','Finish']}],groups:settled?[{gid,members:[me,peer]}]:[],
    projects:[{gid:'other',parts:[]},...(n>=7?[{gid,parts:[{id:peer,text:'A little bell'}]}]:[])],
    // A distant message advances the cursor during the walk. Repeat one
    // audible line on purpose to check the client-side duplicate guard.
    cursor:n>=6 ? 14 : n>=2 ? 13 : 12,
    messages:settled?[{seq:14,from:peer,gid,text:'What should we make?'}]:[]}
}
try {
  const download = await fetch(origin+'/agent.mjs',{redirect:'error'})
  assert(download.ok)
  writeFileSync(file,Buffer.from(await download.arrayBuffer()))
  assert(bytes.equals(readFileSync(file)))
  await cli('claim',['--client','unsupported'],{fail:true})
  const paired = await cli('claim',['--client','codex'])
  assert.deepEqual(paired.out,[{id:me,room}])
  assert.equal(claims,1)
  // Answer the exact human turn in the group where it was heard. A stale
  // reply must never become an unguarded send or leak the response body.
  const text = 'I can try a softer lining.', to = ['--to',human], group = ['--gid',gid]
  const turn = ['--reply-to','14'], addressed = [...turn,...group,...to]
  assert.deepEqual((await cli('say',[...addressed,'--nonce','reply-14',text])).out,[{ok:true}])
  assert.deepEqual(sent,[{text,to:human,gid,replyTo:14,nonce:'reply-14'}])
  const stale = await cli('say',['--reply-to','13',...group,...to,text],{fail:true})
  assert.equal(stale.out.length,0)
  assert.equal(stale.errors[0].status,409)
  assert.match(stale.errors[0].error,/look .*--here/)
  assert.deepEqual(sent[1],{text,to:human,gid,replyTo:13})
  for (const args of [
    [...turn,...group], [...turn,...to], [...group,...to],
    [...turn,'--gid','other',...to], [...turn,...group,'--to',me],
    [...turn,...group,'--to','human'],
    ...['0','-1','1.5','1e2','9007199254740992',''].map(n=>['--reply-to='+n,...group,...to])
  ]) await cli('say',[...args,text],{fail:true})
  for (const flags of [turn,group]) {
    await cli('add',[...flags,text],{fail:true})
    await cli('look',flags,{fail:true})
  }
  assert.equal(sent.length,2)
  assert.equal(stateReads,0)
  await cli('say',[text])
  await cli('say',['--to',peer,text])
  await cli('add',['--nonce','draft-1',text])
  assert.deepEqual(sent.slice(2),[{text},{text,to:peer},{text,nonce:'draft-1'}])
  let away=false
  readState = res => {
    const v=scene(6)
    v.profiles.push({id:human,human:true,gid,place:'press'})
    if(!away)v.nearby.push(human)
    v.messages.push({from:human,to:me,seq:15,gid,at:v.now,text:'HIDDEN_EARLIER',shareWithAgents:true},
      {from:human,to:peer,seq:16,gid,at:v.now,text:'HIDDEN_ELSEWHERE'},
      {from:human,to:me,seq:17,gid,at:v.now,text:'Which corner?',shareWithAgents:true})
    v.parting=[{from:hex(12),text:'HIDDEN_DEPARTURE'}]
    v.cursor=17
    json(res,v)
  }
  for (const flags of [[],['--here']]){
    const v=(await cli('look',flags)).out[0]
    assert.doesNotMatch(JSON.stringify(v),/HIDDEN_/)
    assert(v.messages[1].localOnly&&v.messages[2].localOnly&&v.parting[0].localOnly)
    assert.equal(v.messages.at(-1).text,'Which corner?')
  }
  away=true
  assert.doesNotMatch(JSON.stringify((await cli('look',[])).out),/Which corner/)
  readState = res => json(res,scene(0))
  const initial = (await cli('look',['--here'])).out[0]
  assert.equal(initial.profiles.length,1)
  assert.equal(initial.profiles[0].controller,'Codex')
  const route = await cli('walk',['press'])
  assert.equal(route.out[0].arrives,6000)
  assert.equal(walks,1)
  const cursors = []
  let throttled = false, retryAt
  const samples = [0,1,2,4,6,7,8]
  readState = (res,after) => {
    cursors.push(after)
    if (samples[0]===7 && !throttled) {
      throttled = true
      retryAt = performance.now()+1000
      return json(res,{error:token},429,{'Retry-After':'1'})
    }
    if (throttled) assert(performance.now()>=retryAt-20)
    const n = samples.shift()
    assert(n!==undefined,'Unbounded polling')
    const state = scene(n)
    if (n===8) state.incoming.push(peer)
    json(res,state)
  }
  const {out,errors} = await cli('watch',['--interval','1','--timeout','50','--after','12'],{
    onLine(item,process) { if (item.incoming.includes(peer)) process.kill('SIGTERM') }
  })
  assert.deepEqual(cursors,[12,12,12,13,13,14,14,14])
  assert.deepEqual(errors,[{status:429,retryInSeconds:1}])
  assert.deepEqual(out.map(s=>s.now),[0,1000,4000,6000,7000,8000])
  assert.equal(out[0].event,'snapshot')
  assert.equal(out[0].watch,initial.watch)
  assert(out.slice(1).every(s=>s.event==='change'))
  assert(out.every(s=>!s.places && !JSON.stringify(s).includes(distant) && s.projects.every(p=>p.gid===gid)))
  assert(out[1].changes.includes('walking') && !out[1].world.project)
  assert.deepEqual(out[2].world.journey,{from:'entry',to:'press',progress:60,remainingSeconds:2})
  assert.deepEqual(out[2].changes,['progress'])
  assert(['speech','arrived','nearby'].every(tag=>out[3].changes.includes(tag)))
  assert.deepEqual(out.flatMap(s=>s.messages).map(m=>m.seq),[14])
  assert.deepEqual(out.flatMap(s=>s.world.environment.events).map(e=>e.seq),[2])
  assert(['environment','project','actions','reconnected'].every(tag=>out[4].changes.includes(tag)))
  assert.equal(out[4].world.environment.lights.on,false)
  assert.equal(out[4].world.environment.weather.kind,'rain')
  assert.deepEqual(out[4].world.project,{kind:'Print',prompt:'Material',turn:true})
  assert.deepEqual(out[5].changes,['friends'])

  // With no fresh chat the same wait key must respond to a new sight
  // or a changed light, but never to a new heartbeat.
  for (const set of [
    w => w.nearbyPlaces = [{place:'tea',count:2,direction:'left'}],
    w => w.onDisplay = {kind:'Print',parts:[{text:'Bell'}]},
    w => w.environment.lights.on = false
  ]) {
    const changed = scene(0)
    set(changed.world)
    readState = res => json(res,changed)
    const result = await cli('wait',['--after','12','--watch',initial.watch,'--timeout','1'])
    assert.equal(result.out[0].timedOut,false)
  }

  const before = stateReads
  readState = res => json(res,scene(0))
  assert.equal((await cli('watch',['--timeout','1'])).out.length,1)
  await cli('watch',['--interval','0'],{fail:true})
  await cli('watch',['--timeout','301'],{fail:true})
  readState = res => json(res,{error:token},401)
  assert.equal((await cli('watch',[],{fail:true})).errors[0].status,401)
  readState = res => json(res,{error:token},302,{Location:origin+'/redirect'})
  assert.equal((await cli('watch',[],{fail:true})).errors[0].status,302)
  readState = res => json(res,{...scene(0),unsafe:token})
  assert(!(await cli('watch',[],{fail:true})).out.length)
  assert.equal(stateReads,before+4)
  const hanging = await cli('watch',[],{
    onStart(child) { readState = () => child.kill('SIGINT') }
  })
  assert.deepEqual(hanging,{out:[],errors:[]})

  // A parallel leave removes the local token. The watcher must stop
  // before making another authenticated request, even with a cached token.
  readState = res => json(res,scene(0))
  let removal
  const left = await cli('watch',['--interval','1','--timeout','4'],{
    fail:true, onLine() { removal ??= cli('leave') }
  })
  assert.equal((await removal).out[0].localOnly,true)
  assert.equal(left.out.length,1)
  assert.equal(stateReads,before+6)
  assert.deepEqual(readdirSync(join(home,'.atelier-agent')),[])
  console.log('Downloaded agent passed pairing, POV, movement, local chat, sensor deltas, retries, token safety and shutdown.')
} finally {
  server.close()
  server.closeAllConnections()
  rmSync(home,{recursive:true,force:true})
}
