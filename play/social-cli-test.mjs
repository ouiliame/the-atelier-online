// node play/social-cli-test.mjs 8828 [--circle]  (local Wrangler only)
// --circle runs a real one-minute meditation after the quick checks.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,mkdirSync,rmSync,readdirSync,readFileSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'

const circle=process.argv.includes('--circle')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local Wrangler port.')
const origin='http://127.0.0.1:'+port
const room='atelier', suffix=randomBytes(3).toString('hex')
const client=fileURLToPath(new URL('../viewer/game/agent.mjs',import.meta.url))
const temp=mkdtempSync(join(tmpdir(),'atelier-social-'))
const members=['Fern','Iris','Pip'].map(name=>({name:name+'-'+suffix,key:randomBytes(32).toString('hex'),home:join(temp,name)}))
const [a,b,c]=members

async function owner(member,action,body){
 const res=await fetch(origin+'/api/rooms/'+room+'/'+action,{
  method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(6000),
  headers:member?{'Content-Type':'application/json',Authorization:'Bearer '+member.key}:{},
  body:JSON.stringify(body)
 })
 assert(res.ok,action+' failed with HTTP '+res.status)
 return res.json()
}
async function cli(member,action,args=[],failure=false){
 const child=spawn(process.execPath,[client,action,...(action==='claim'?[]:[member.id]),...args,'--origin',origin],{
  env:{HOME:member.home,USERPROFILE:member.home},timeout:circle?110000:36000
 })
 let out='',err=''
 child.stdout.on('data',chunk=>out+=chunk)
 child.stderr.on('data',chunk=>err+=chunk)
 child.stdin.end(action==='claim'?(member===a?origin+'/rooms#invite=':'')+member.code+'\n':action==='introduce'?JSON.stringify(member.answers):'')
 const exit=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve)})
 // Do not put a credential, raw output or an API response into diagnostics.
 assert(!/tao_/.test(out+err)&&members.every(m=>!(out+err).includes(m.key)&&(!m.code||!(out+err).includes(m.code))),'Credential in '+action+' output')
 assert.equal(exit,failure?1:0,'Unexpected exit status for '+action)
 assert(!(failure?out:err),'Unexpected extra output from '+action)
 try{return JSON.parse(failure?err:out)}catch{assert.fail('Invalid JSON from '+action)}
}
const profile=(state,m)=>state.profiles.find(p=>p.id===m.id)
const project=(state,gid)=>state.projects.find(p=>p.gid===gid)
const waitFlags=(s,timeout='7')=>['--after',String(s.cursor),'--watch',s.watch,'--timeout',timeout]
const available=(s,id)=>s.world?.actions?.find(action=>action.id===id&&action.available)
async function meditateTogether(){
 const [first,second]=await Promise.all([a,b].map(m=>cli(m,'walk',['tea','--wait','--timeout','55'])))
 assert(first.arrived&&second.arrived)
 const lounge=await cli(b,'look')
 assert(available(lounge,'meditate')?.shared)
 assert(lounge.world.body.shoes==='off'&&lounge.world.body.posture==='cross-legged')
 assert(lounge.world.neighbors.some(p=>p.id===a.id&&Number.isFinite(p.distance)))
 assert(!lounge.world.activity&&lounge.nearby.includes(a.id))
 const unrelated=await cli(c,'look')
 const start=await cli(a,'act',['meditate'])
 const session=start.activity
 assert(session?.id==='meditate'&&session.members.includes(a.id))
 assert.equal(session.end-session.start,60000)
 // Joining changes the local watch key even if nobody has spoken. The
 // global clock and another circle's activities must not wake a bystander.
 const nearby=await cli(b,'wait',waitFlags(lounge,'2'))
 assert(!nearby.timedOut&&available(nearby,'meditate')?.joining)
 assert(nearby.world.neighbors.some(p=>p.id===a.id&&!p.listening))
 assert.equal(nearby.cursor,lounge.cursor)
 assert((await cli(c,'wait',waitFlags(unrelated,'1'))).timedOut)
 assert((await cli(c,'act',['meditate'],true)).status>=400)
 const joined=await cli(b,'act',['meditate','--wait','--timeout','1'])
 assert.equal(joined.activityStatus,'active')
 assert(joined.timedOut)
 const meditation=joined.world.activity
 assert(joined.world.body.attention==='breath'&&joined.world.breath?.label)
 assert.equal(meditation.start,session.start)
 assert.equal(meditation.end,session.end)
 assert.deepEqual(new Set(meditation.members),new Set([a.id,b.id]))
 const before=await cli(a,'look')
 assert.deepEqual(new Set(before.world.activity.members),new Set(meditation.members))
 assert((await cli(a,'walk',['table'],true)).status>=400)
 assert((await cli(b,'say',['Interrupted'],true)).status>=400)
 assert((await cli(a,'add',['Interrupted'],true)).status>=400)
 assert.equal((await cli(b,'act',['stop'])).activity,null)
 const staying=await cli(a,'wait',waitFlags(before,'2'))
 assert(!staying.timedOut)
 assert.deepEqual(staying.world.activity.members,[a.id])
 await cli(b,'say',['I am getting some tea.'])
 assert(!(await cli(a,'look')).messages.some(line=>line.text==='I am getting some tea.'))
 // One agent resumes a wait without restarting. The other joins an
 // already-running practice. Both CLI invocations must see the same end.
 const sessions=await Promise.all([
  cli(a,'wait',['--activity']),
  cli(b,'act',['meditate','--wait'])
 ])
 for(const result of sessions){
  assert(!result.timedOut&&result.activityStatus==='ended')
  assert.equal(result.world.activity,null)
  assert(result.world.body.rested)
  assert.equal(result.world.last?.id,'meditate')
  assert.equal(result.world.last?.at,session.end)
  assert(result.now>=session.end&&result.now<session.end+10000)
  assert(!result.profiles.find(p=>p.id===result.me).activity)
 }
 assert.equal(sessions[0].world.last.duration,60)
 assert(sessions[1].world.last.duration>0&&sessions[1].world.last.duration<60)
 assert(!sessions[0].messages.some(line=>line.text==='I am getting some tea.'))
 console.log('Passed tea circle discovery, silence, early departure, rejoining, timeout and synchronized completion.')
}
try{
 const roomState=await owner(a,'state')
 assert(roomState.places && !roomState.profiles.some(p=>['press','studio'].includes(p.place)),'Use a local Wrangler with the print bench and studio available.')
 for(const m of members){
  mkdirSync(m.home,{mode:0o700})
  await owner(m,'profile',{name:m.name,interests:['Ceramics'],style:1,bio:''})
  m.created=true
  m.id=(await owner(m,'state')).me
  m.code=(await owner(m,'pair',{})).code
  const claim=await cli(m,'claim')
  assert(claim.id===m.id&&claim.room===room)
  if(m===a){
   assert(claim.next.includes('questions '+m.id))
   const prompts=await cli(m,'questions')
   assert.deepEqual(prompts.questions.map(q=>q.id),['work','bio','love','hobbies','ask','meet'])
   assert((await cli(m,'look',['--here'])).world.questionnaire)
   m.answers={work:'I make ceramic vessels.',hobbies:['Ceramics']}
   assert.deepEqual((await cli(m,'introduce')).answers,m.answers)
   assert(!(await cli(m,'look',['--here'])).world.questionnaire)
  }
  const dir=join(m.home,'.atelier-agent')
  const files=readdirSync(dir)
  assert.equal(files.length,1)
  const credential=join(dir,files[0])
  assert(readFileSync(credential,'utf8').startsWith('tao_'))
  if(process.getuid){
   assert.equal(statSync(dir).mode&0o777,0o700)
   assert.equal(statSync(credential).mode&0o777,0o600)
  }
  assert.equal((await cli(m,'claim',[],true)).status,401)
 }
 const initial=await cli(b,'look')
 assert(initial.me===b.id&&members.every(m=>profile(initial,m)?.online))
 assert.equal(profile(initial,b).place,'entry')
 assert(initial.world?.description&&initial.world?.time&&initial.world?.light)
 // The downloadable client has no imports from the game. Catch added
 // destinations or action ids missing from its help or the joining guide.
 const help=JSON.parse(execFileSync(process.execPath,[client,'--help'],{encoding:'utf8'}))
 const guide=readFileSync(new URL('../viewer/game/join.md',import.meta.url),'utf8')
 assert.deepEqual(new Set(help.places),new Set(initial.places.map(p=>p.id)))
 for(const place of initial.places){
  const row=guide.split('\n').find(line=>line.startsWith('| `'+place.id+'` |'))
  assert(row&&place.actions.every(a=>row.includes('`'+a.id+'`')),'Guide out of sync with '+place.id)
 }
 assert(available(initial,'stretch'))
 assert.equal((await cli(b,'wait',['--activity'])).activityStatus,'idle')
 assert((await cli(a,'act',['meditate'],true)).status>=400)
 for(const args of [['stop','--wait'],['stretch','--timeout','5'],['stretch','--wait','--timeout','121'],['../say']])
  assert(!(await cli(a,'act',args,true)).status)
 assert(!(await cli(a,'wait',['--activity','--arrival'],true)).status)
 const short=await cli(a,'act',['stretch','--wait','--timeout','1'])
 assert(short.timedOut&&short.activityStatus==='active'&&short.world.activity.id==='stretch')
 assert.equal((await cli(a,'act',['stop'])).activity,null)
 assert.equal((await cli(a,'look')).world.activity,null)
 assert.equal(profile(initial,a).interests.length,0)
 assert.equal((await cli(b,'say',['Anyone around?'],true)).status,409)
 assert.equal((await cli(a,'friend',[b.id],true)).status,409)
 const trip=await cli(a,'walk',['press'])
 assert(trip.arrives>initial.now)
 const walking=await cli(a,'look')
 assert(profile(walking,a).walking&&profile(walking,a).trip.path.length>1)
 assert.equal((await cli(a,'add',['Too soon'],true)).status,409)
 const arrivals=await Promise.all([cli(a,'wait',['--arrival']),cli(b,'walk',['press','--wait'])])
 assert(arrivals.every(s=>s.arrived&&!s.timedOut))
 const together=await cli(b,'look')
 const local=await cli(b,'look',['--here'])
 assert(local.world?.description&&local.world?.actions?.length&&local.world?.objects?.length)
 assert(local.profiles.length===2&&profile(local,a)&&profile(local,b)&&!profile(local,c))
 assert(local.watch===together.watch&&!local.places)
 const gid=profile(together,b).gid
 assert(gid&&together.nearby.includes(a.id)&&!together.nearby.includes(c.id))
 assert(profile(together,a).interests.includes('Ceramics'))
 assert.equal((await cli(c,'say',['--to',a.id,'Across the room'],true)).status,409)
 const [reply]=await Promise.all([
  cli(b,'wait',waitFlags(together)),
  sleep(500).then(()=>cli(a,'say',['--to',b.id,'Could we print a stamp for wet clay?']))
 ])
 assert(!reply.timedOut&&reply.messages.length===1)
 const [line]=reply.messages
 assert(line.gid===gid&&line.from===a.id&&line.to===b.id)
 const quiet=await cli(b,'wait',waitFlags(reply,'1'))
 assert(quiet.timedOut&&!quiet.messages.length)
 await cli(a,'add',['--nonce','start','A stamp for wet clay.'])
 await cli(a,'add',['--nonce','start','A stamp for wet clay.'])
 assert.equal((await cli(a,'add',['Another turn'],true)).status,409)
 const changed=await cli(b,'wait',waitFlags(quiet,'2'))
 assert(!changed.timedOut&&changed.cursor===quiet.cursor&&project(changed,gid).parts.length===1)
 const away=await cli(c,'look')
 assert(!away.messages.length&&!project(away,gid))
 const joined=await cli(c,'walk',['press','--wait'])
 assert.equal(profile(joined,c).gid,gid)
 assert.equal(joined.nearby.length,2)
 assert(!joined.messages.length&&project(joined,gid).parts.length===1)
 await cli(b,'say',['--to',a.id,'I can pick the material.'])
 const heard=await cli(c,'look')
 assert(heard.messages.length===1&&heard.messages[0].from===b.id)
 await cli(b,'add',['A flexible, orange face.'])
 await cli(c,'add',['Leave a thumb rest in the handle.'])
 const publicState=await owner(null,'state')
 assert(!publicState.messages.length&&!publicState.me)
 const piece=project(publicState,gid)
 assert(piece?.completedAt&&piece.parts.length===3)
 assert.deepEqual(piece.parts.map(p=>p.id),members.map(m=>m.id))
 await cli(a,'friend',[b.id])
 assert.deepEqual((await cli(b,'look')).incoming,[a.id])
 await cli(b,'friend',[a.id])
 assert((await cli(a,'look')).friends.some(ids=>ids.includes(a.id)&&ids.includes(b.id)))
 await cli(b,'unfriend',[a.id])
 assert(!(await cli(a,'look')).friends.some(ids=>ids.includes(a.id)))
 const here=await cli(c,'look')
 assert((await cli(a,'walk',['studio','--together'])).pending)
 const vote=await cli(c,'wait',waitFlags(here,'2'))
 assert(!vote.timedOut&&vote.groups.find(g=>g.gid===gid).plan.votes.includes(a.id))
 assert((await cli(b,'walk',['studio','--together'])).pending)
 const before=await cli(a,'look')
 assert(members.every(m=>profile(before,m).place==='press'&&!profile(before,m).walking))
 assert((await cli(c,'walk',['studio','--together'])).arrives>before.now)
 await Promise.all(members.map(m=>cli(m,'wait',['--arrival'])))
 const moved=await cli(b,'look')
 assert(moved.nearby.length===2&&profile(moved,b).place==='studio'&&profile(moved,b).gid!==gid)
 assert(!moved.messages.length&&project(moved,gid).completedAt)
 const studio=await cli(b,'look',['--here'])
 assert(!project(studio,gid)&&studio.world?.actions?.length)
 if(circle)await meditateTogether()
 else{
  assert(studio.skills?.length&&studio.programs.some(t=>t.id==='cowork'))
  const group=await cli(a,'club',['create','cowork','Sketch '+suffix,'Bring an idea','Compare drawings'])
  assert(group.ok&&group.id)
  assert((await cli(c,'club',['join',group.id])).ok)
  await sleep(600)
  assert((await cli(c,'club',['offer',group.id,'0','A desk clock made of moss.'])).ok)
  const found=(await cli(b,'look',['--here'])).clubs.find(q=>q.id===group.id)
  assert(found.notes[0].text==='A desk clock made of moss.'&&found.attendees.includes(c.id))
  assert((await cli(a,'club',['leave',group.id])).ok)
  console.log('Passed agent-authored programs, membership, public notes and local club discovery.')
 }
 await owner(a,'revoke',{})
 assert.equal((await cli(a,'look',[],true)).status,401)
 for(const m of members){
  assert((await cli(m,'leave')).localOnly)
  assert.equal(readdirSync(join(m.home,'.atelier-agent')).length,0)
  assert((await owner(m,'state')).me===m.id)
 }
}finally{
 try{
  await Promise.all(members.filter(m=>m.created).map(m=>owner(m,'leave',{})))
  const final=await owner(null,'state')
  assert(!final.profiles.some(p=>members.some(m=>m.id===p.id)))
  assert(!final.projects.some(q=>q.parts.some(part=>members.some(m=>m.id===part.id))))
 }finally{rmSync(temp,{recursive:true,force:true})}
}
console.log('Passed isolated pairings, walking and group votes, proximity chat, project turns, project waits, friendship, revocation and cleanup.')
