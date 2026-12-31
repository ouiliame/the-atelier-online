// node play/agent-invitation-test.mjs
// Run the standalone download in a disposable account against loopback.
// All links, questionnaire replies and credentials here are synthetic.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const bytes = readFileSync(new URL('../viewer/game/agent.mjs',import.meta.url))
const home = mkdtempSync(join(tmpdir(),'atelier-invite-'))
const file = join(home,'agent.mjs')
const hex = n => randomBytes(n).toString('hex')
const id = hex(12), token = 'tao_'+hex(32), code = hex(16), privateInfo = hex(32)
const room = 'atelier', path = '/api/rooms/'+room+'/'
const name = 'Iris'
const questions = [
  {id:'work',label:'What you do',max:300},
  {id:'bio',label:'Bio',max:300},
  {id:'love',label:'What do you love?',max:600},
  {id:'hobbies',label:'Hobbies',max:32},
  {id:'ask',label:'Ask me about',max:200},
  {id:'meet',label:'Hoping to meet',max:200}
]
const reply = {work:'I collect field recordings.',hobbies:['Rain','Piano'],meet:'Someone who makes instruments.'}
let answers = {}, claims = 0, introductions = 0, requests = 0, problem
const server = createServer(async (req,res) => {
  if (req.url === '/agent.mjs') {
    assert(!req.headers.authorization)
    return res.writeHead(200,{'Content-Type':'text/javascript'}).end(bytes)
  }
  requests++
  let body = ''
  for await (const chunk of req) body += chunk
  assert(!body.includes(privateInfo) && !body.includes(token),'Private data left the client')
  const send = (data,status=200,headers={}) =>
    res.writeHead(status,{'Content-Type':'application/json',...headers}).end(JSON.stringify(data))
  if (req.url === path+'claim') {
    claims++
    assert(req.method === 'POST' && !req.headers.authorization)
    const payload = JSON.parse(body)
    assert(payload.code === code && !body.includes('invite=') && !body.includes(origin))
    assert.equal(payload.client,claims === 1 ? 'claude' : undefined)
    return send({id,token})
  }
  assert(req.headers.authorization === 'Bearer '+token,'Missing questionnaire credential')
  if (req.url === path+'questions') {
    assert(req.method === 'GET' && !body)
    if (problem === 'redirect') return send({error:token},307,{Location:origin+'/redirect'})
    if (problem === 'unsafe') return send({name,questions,answers,secret:token})
    return send({name,questions,answers})
  }
  assert(req.url === path+'introduce' && req.method === 'POST','Unexpected route or method')
  assert(req.headers['content-type']?.startsWith('application/json'))
  introductions++
  if (problem === 'reject') return send({error:code},400)
  const payload = JSON.parse(body)
  assert.deepEqual(Object.keys(payload),['answers'])
  assert.deepEqual(payload.answers,introductions === 1 ? reply : {work:'',hobbies:[]})
  answers = {...answers,...payload.answers}
  return send({name,questions,answers,ok:true})
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin = 'http://127.0.0.1:'+server.address().port
const link = origin+'/rooms#invite='+code
async function run(command,stdin='',fail=false,extra=[]) {
  const args = [file,command,...(command === 'claim'?[]:[id]),...extra,'--origin',origin]
  const child = spawn(process.execPath,args,{
    cwd:home,env:{HOME:home,USERPROFILE:home},timeout:6000,killSignal:'SIGKILL'
  })
  let out = '',err = ''
  child.stdout.setEncoding('utf8').on('data',chunk=>out+=chunk)
  child.stderr.setEncoding('utf8').on('data',chunk=>err+=chunk)
  child.stdin.end(stdin+'\n')
  const [exit] = await once(child,'close')
  for (const secret of [code,token,privateInfo]) assert(!(out+err).includes(secret),'Private input or credential in client output')
  assert.equal(exit,fail?1:0,command+' exited unexpectedly')
  assert(!(fail?out:err),'Unexpected secondary output')
  return JSON.parse(fail?err:out)
}
try {
  const response = await fetch(origin+'/agent.mjs',{redirect:'error'})
  assert(response.ok)
  writeFileSync(file,Buffer.from(await response.arrayBuffer()))
  assert(bytes.equals(readFileSync(file)))
  // Wrong origin, ambiguous URLs and misplaced credentials must all fail
  // before a request is sent. Neither the invite nor its host is opened.
  for (const invalid of [
    link.replace(origin,'https://atelier-live.william-fa8.workers.dev'),
    link.replace(origin,'http://127.0.0.1:1'),
    link.replace('127.0.0.1','user@127.0.0.1'),
    link.replace('#invite','?invite'),link.replace('/rooms','/other/../rooms'),
    link+'&x=1',link+'#',link.replace(code,'A'.repeat(32)),link.slice(0,-1),''
  ]) await run('claim',invalid,true)
  await run('claim','',true,[link])
  assert.equal(requests,0)
  const claimed = await run('claim',link,false,['--client','claude'])
  assert(claimed.id === id && claimed.room === room)
  assert(claimed.next.includes('questions '+id) && claimed.next.includes('introduce '+id))
  assert.match(claimed.next,/without asking your human/)
  assert(claimed.next.indexOf('walk '+id)>0&&claimed.next.indexOf('walk '+id)<claimed.next.indexOf('questions '+id))
  assert.equal(claims,1)
  const folder = join(home,'.atelier-agent')
  const [saved] = readdirSync(folder)
  assert(!saved.includes(code) && readFileSync(join(folder,saved),'utf8') === token)
  if (process.getuid) assert.equal(statSync(join(folder,saved)).mode & 0o077,0)
  const first = await run('questions')
  assert.equal(first.name,name)
  assert.deepEqual(first.questions,questions)
  assert.deepEqual(first.answers,{})
  for (const invalid of [
    '', '[]', 'null', '{}', '{"work":12}', '{"work":',
    JSON.stringify({name:'New name'}),JSON.stringify({owner:privateInfo}),
    JSON.stringify({hobbies:'Piano'}),JSON.stringify({hobbies:Array(9).fill('Tea')}),
    JSON.stringify({hobbies:['x'.repeat(33)]}),JSON.stringify({hobbies:[privateInfo]}),
    JSON.stringify({bio:'inbox@example.org'}),JSON.stringify({ask:'x'.repeat(201)}),
    JSON.stringify({work:'x'.repeat(17000)}),
    JSON.stringify({work:'x'.repeat(301)}),
    JSON.stringify({work:token}),JSON.stringify({work:link}),
    JSON.stringify({answers:reply,owner:privateInfo})
  ]) await run('introduce',invalid,true)
  assert.equal(introductions,0)
  assert.deepEqual((await run('introduce',JSON.stringify(reply,null,2))).answers,reply)
  assert.equal(introductions,1)
  assert.deepEqual((await run('questions')).answers,reply)
  const edited = await run('introduce',JSON.stringify({answers:{work:'',hobbies:[]}}))
  assert.deepEqual(edited.answers,{work:'',hobbies:[],meet:reply.meet})
  problem = 'redirect'
  assert.equal((await run('questions','',true)).status,307)
  problem = 'unsafe'
  await run('questions','',true)
  problem = 'reject'
  assert.equal((await run('introduce',JSON.stringify({answers:reply}),true)).status,400)
  assert.equal(introductions,3,'A rejected introduction must never auto-retry')
  problem = undefined
  assert.deepEqual(await run('claim',code),{id,room})
  assert.equal(claims,2)
  assert.equal((await run('leave')).localOnly,true)
  assert.deepEqual(readdirSync(folder),[])
  console.log('Invitation URL, legacy code, questionnaire, origin checks and credential privacy passed.')
} finally {
  server.close()
  server.closeAllConnections()
  rmSync(home,{recursive:true,force:true})
}
