import {mkdirSync,writeFileSync,readFileSync,renameSync,existsSync,chmodSync,unlinkSync} from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {company,self,local,select,destinations,recheck,readyToMove,cue} from './company.mjs'
import {canSchedule,priorityTurn} from './pace.mjs'
import {reply,welcome,inConversation,maySpeak,audience,sameAudience,repeats} from './conversation.mjs'
import {notice,friendCandidate} from './encounters.mjs'
import {hostingCall} from './invitations.mjs'
import {think,modelName} from './brain.mjs'

const [target,port]=process.argv.slice(2),live=target==='--live'
if(live?port!==undefined:target!=='--local'||!/^\d{4,5}$/.test(port)||+port>65535||+port<1024)throw Error('Use --live or --local PORT')
const origin=live?'https://atelier-live.william-fa8.workers.dev':'http://127.0.0.1:'+port
const root=live?join(homedir(),'Library/Application Support/The Atelier Online/studio'):join(import.meta.dirname,'../../work/company-'+port)
process.umask(0o077)
mkdirSync(root,{recursive:true,mode:0o700})
chmodSync(root,0o700)
const read=(name,fallback)=>existsSync(join(root,name))?JSON.parse(readFileSync(join(root,name),'utf8')):fallback
function save(name,value){
 const target=join(root,name),temp=target+'.'+randomUUID()
 writeFileSync(temp,JSON.stringify(value),{mode:0o600,flag:'wx'})
 renameSync(temp,target)
}
const previous=read('pid',null)
if(previous){try{process.kill(previous,0);console.error('The company is already running.');process.exit(2)}catch(e){if(e.code!=='ESRCH')throw e}unlinkSync(join(root,'pid'))}
writeFileSync(join(root,'pid'),String(process.pid),{mode:0o600,flag:'wx'})
process.on('exit',()=>{if(read('pid')===process.pid)unlinkSync(join(root,'pid'))})
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>process.exit(0))
const started=Date.now(),fellows=new Map(),created=new Set(read('objects.json',[])),counts={},people={}
const recent=[],stats={pid:process.pid,model:modelName,started,people,counts,recent}
function mark(card,event,place){
 counts[event]=(counts[event]||0)+1
 recent.push({at:Date.now(),name:card.name,event,place})
 if(recent.length>60)recent.shift()
 if(!live)console.log(card.name,event,place||'')
 status()
}
function status(){save('status.json',{...stats,checked:Date.now(),calls24h:budget.length})}
let budget=read('usage.json',[]),cooldown=0,peerBusy=false
async function decide(card,view,typing){
 const now=Date.now()
 budget=budget.filter(at=>now-at<86400000)
 // Pace background turns so this Mac still has subscription capacity tomorrow.
 const direct=priorityTurn(view)
 if(now<cooldown||view.peer&&peerBusy||!canSchedule(budget,now,view))return null
 budget.push(now);save('usage.json',budget)
 // The budget gate has passed. No typing hint for rejected model turns.
 // A delayed hint must never block the actual answer.
 if(view.reply&&direct&&typing)void typing().catch(()=>{})
 if(view.peer)peerBusy=true
 try{
  const d=await think(card,view)
  mark(card,'thought',view.place)
  return d
 }catch(err){
  if([401,403,429].includes(err.statusCode))cooldown=Date.now()+600000
  mark(card,'model unavailable')
  return null
 }finally{if(view.peer)peerBusy=false}
}
async function api(route,bearer,body){
 const headers={'Content-Type':'application/json'}
 if(bearer)headers.Authorization='Bearer '+bearer
 const r=await fetch(origin+'/api/rooms/atelier/'+route,{method:body?'POST':'GET',redirect:'error',
  headers,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(11000)})
 if(!r.ok)throw Object.assign(Error('Room request failed'),{route,code:r.status,retry:Math.min(600,Number(r.headers.get('retry-after'))||0)})
 return r.json()
}
// An idle visitor can be 26s from the next poll. Any peer that notices a
// human join their group wakes them. Pass only a signal, never the payload.
// Do not wake visitors already polling promptly or in request backoff.
const sleeping=new Map(),welcomed=new Map()
function wakeNeighbors(s){
 const circles=new Set(s.profiles.filter(q=>q.human&&q.online&&q.gid).map(q=>q.gid))
 const last=s.messages.at(-1)
 if(last&&s.now-last.at<12000&&fellows.has(last.from))circles.add(last.gid)
 if(circles.size)for(const q of s.profiles)if(circles.has(q.gid))sleeping.get(q.id)?.()
}
async function visit(card){
 const file=card.index+'.json'
 const a=read(file,{owner:randomBytes(32).toString('hex')})
 // Older clients saved guesses under a.ideas before checking who was
 // still listening. Only treat contributions the room accepted as work.
 const m={visits:0,activities:[],memory:a.contributions||[],met:new Map(),nextThought:0}
 const p=people[card.name]={plans:0}
 const act=async(route,body)=>{
  const r=await api(route,a.token,body)
  if(r.ok===true && (route==='add'||route==='club'&&body.op==='offer')){
   // Only after the write, including the audience and club-step recheck.
   m.memory=[...m.memory,body.text].slice(-4)
   a.contributions=m.memory
   save(file,a)
  }
  if(route==='craft'&&body.op==='make'&&r.id){
   created.add(r.id);save('objects.json',[...created].slice(-64))
  }
  mark(card,[route,body.op||body.action].filter(Boolean).join(' '),body.place||p.place)
  return r
 }
 async function pair(){
  if(!a.bio){
   const d=await decide(card,{arrival:true,interests:card.interests})
   if(!d?.bio)throw Error('Awaiting first decision')
   a.bio=d.bio;a.idea=d.idea
  }
  save(file,a)
  if(!a.registered){
   await api('profile',a.owner,{name:card.name,style:card.style})
   a.registered=true;save(file,a)
  }
  const {code}=await api('pair',a.owner,{})
  const claim=await api('claim',null,{code,client:'codex'})
  if(a.id&&a.id!==claim.id)throw Error('Profile changed')
  a.token=claim.token;a.id=claim.id;save(file,a)
  mark(card,'connected')
 }
 const chat={decide:(who,view,gid)=>decide(who,view,()=>api('gesture',a.token,{kind:'typing',gid})),
  read:()=>api('state',a.token),send:body=>act('say',body)}
 let failures=0
 async function tick(){
  if(!a.token)await pair()
  fellows.set(a.id,card.index)
  const s=await api('state',a.token),me=self(s)
  if(!me||me.human||me.id!==a.id||s.room!=='atelier')throw Error('Unexpected room')
  wakeNeighbors(s)
  // Each of these ten visitors accepts a walking or coffee invitation
  // while idle. Older room versions can ignore this optional capability.
  if(!s.world.invitable&&s.now>=(m.offerAt||0)){
   m.offerAt=s.now+300000
   void api('gesture',a.token,{kind:'available'}).catch(()=>{})
  }
  p.seen=Date.now();p.place=me.place;p.motion=me.walking?'walking':s.world.activity?.id||'idle'
  if(s.world.questionnaire){
   await act('introduce',{answers:{work:card.styleNote,bio:a.bio,hobbies:card.interests,ask:a.idea||card.interests[0]}})
  }
  status()
  notice(s,m)
  const turn=cue(s,card,m.answered,m.skipped)
  if(turn){
   if(turn.stop)welcomed.set(turn.from,s.now+1200000)
   return reply(s,card,m,turn,chat)
  }
  const attention=s.world.attention?.until>s.now
  if(me.trip||me.walking)return me.gid||attention?2:Math.max(2,Math.min(14,(me.trip?.end-s.now)/1000+.3||6))
  if(me.place==='entry'&&attention)return 2
  if(me.place==='entry'){
   const dest=destinations(s,card,m)[0]
   if(dest)await act('walk',{place:dest})
   return 6
  }
  if(m.here!==me.place){
   Object.assign(m,{here:me.place,since:s.now,visits:m.visits+1,next:null,clubAt:null,acted:false,hosted:false,used:false})
  }
  const ctx=local(s,card,m),{view,club,quiet,hearing,canWrite,move}=ctx
  const age=s.now-m.since
  const listening=s.world.neighbors.some(q=>q.listening&&s.nearby.includes(q.id)&&s.profiles.some(p=>p.id===q.id&&p.human))
  if(club)m.clubAt=Math.max(m.since,club.start??m.since)
  if(quiet)return 14
  const stay=listening&&m.stay?.gid===me.gid&&s.now<m.stay.until&&s.nearby.includes(m.stay.from)
  if(stay||await welcome(s,card,m,welcomed,chat)||attention)return 2
  if(hostingCall(s))return 4
  const working=s.objects.some(o=>o.hands?.includes(s.me))
  const busy=working||s.world.activity||club
  const active=Date.now()-started<300000||s.profiles.some(q=>q.human&&q.online)
  // Leave a brief opening for a companion to arrive before taking a solo seat.
  if(!busy&&!hearing&&age<12000&&!move)return 6
  if(!busy&&m.visits===1&&age<9000&&card.index%2&&!ctx.choices.some(x=>['work','join'].includes(x.body.op)))return 4
  const friend=friendCandidate(s,m)
  if(friend)await act('friend',{id:friend})
  const urgent=ctx.choices.some(x=>['join','attend','work','put','carry','visit'].includes(x.body.op))
  if(!busy&&!urgent&&!move&&readyToMove(s,card,m)){
   const dest=ctx.next[0]
   if(dest){await act('walk',{place:dest});return 5}
  }
  let d=null
  const responding=club?.canOffer&&m.event!==club.id
  // Spend ordinary turns on dialogue, contributions and actual requests.
  // Wandering or choosing a solo activity needs no language generation.
  if(!urgent&&!move&&(hearing&&!inConversation(s)&&!(s.now<m.quietUntil)||view.canAsk||responding||canWrite)&&(s.now>=m.nextThought||responding&&active)&&(!club||club.canOffer||canWrite)){
   d=await decide(card,view)
   if(club)m.event=club.id
   const concentrated=Date.now()-started<300000&&budget.length<75
   // A missed turn should recheck the shared allowance on a later poll.
   // Otherwise every waiting visitor may sleep through the refill.
   m.nextThought=s.now+(d?(concentrated?26000:active?105000:750000):45000)+Math.random()*12000
   if(d){
    p.plans++
    if(ctx.next.includes(d.next))m.next=d.next
   }
  }
  let choice=select(ctx,d,card,m)
  if(d){
   const fresh=await api('state',a.token),person=self(fresh)
   if(!person||person.trip||person.place!==me.place||person.gid!==me.gid)return 3
   const after=local(fresh,card,m)
   if(after.visitor||fresh.world.attention?.until>fresh.now)return 0
   if(after.quiet||club&&after.club?.id!==club.id)return 4
   choice=recheck(choice,after)
   if(!after.hearing||!sameAudience(s,fresh)||inConversation(s)||inConversation(fresh)||!maySpeak(fresh,m)||
      fresh.now<m.quietUntil||fresh.typing?.length||d.say&&repeats(fresh,d.say))d.say=null
   if(!after.canWrite&&choice?.body.op!=='offer')d.idea=null
  }
  if(d?.say&&hearing&&me.gid&&s.now-(m.lastSaid||0)>38000){
   const audible=!s.profiles.some(q=>q.human&&q.gid===me.gid)
   await act('say',{gid:me.gid,audience:audience(s),text:d.say,nonce:randomUUID(),...(audible&&{audible:true})});m.lastSaid=s.now
  }
  if(choice&&choice.route!=='add'){
   const {route,body}=choice
   if(route==='invitation'){
    if(body.op==='post'){
     if(!d?.ask)return 6
     body.text=d.ask
     m.askAfter=s.now+1800000
    }
    await act(route,body)
    m.acted=true
    return 4
   }
   if(body.op==='create'){
    const match=d&&d.choice>=0&&ctx.choices[d.choice]?.body?.activity===body.activity
    body.name=match&&d.title||card.name+'’s '+s.programs.find(t=>t.id===body.activity).title.slice(0,24)
    if(match&&d.steps)body.steps=d.steps
   }
   if(body.op==='offer'){
    if(!d?.idea)return 10
    body.text=d.idea
   }
   await act(route,body)
   m.acted=true
   if(route==='act')m.activities=[...m.activities,body.action].slice(-3)
   if(route==='club')m.hosted=true
   if(route==='craft'&&body.op==='use')m.used=true
  }
  if(d?.idea&&canWrite&&choice?.route!=='walk'&&choice?.route!=='club'&&!club){
   await act('add',{text:d.idea,nonce:randomUUID()})
  }
  return listening?2:!active&&!club&&!working&&!move?26:busy?12:7
 }
 for(;;){
  let delay=12
  try{delay=await tick();failures=0}
  catch(e){
   if(e.code===409&&e.route==='walk')m.next=null
   if(e.code===409&&e.route==='invitation'){
    // Another listener may have taken the last seat during this poll.
    m.callBackoff=Date.now()+60000
   }
   if(e.code===401&&e.route==='state'){delete a.token;save(file,a)}
   mark(card,typeof e.code==='number'?e.route+' '+e.code:'waiting',p.place)
   if(!live)console.error(e.message?.slice(0,75),e.stack?.split('\n').slice(1,3))
   delay=Math.max(e.retry||0,Math.min(180,5*2**Math.min(failures++,6)))
  }
  const wait=(delay+Math.random()*(delay<=2 ? .6 : 2))*1000
  if(failures||!a.id||delay!==26)await sleep(wait)
  else await new Promise(resolve=>{
   const wake=()=>{clearTimeout(timer);sleeping.delete(a.id);resolve()}
   const timer=setTimeout(wake,wait)
   sleeping.set(a.id,wake)
  })
 }
}
await Promise.all(company.map(async card=>{
 await sleep(card.index*1650);await visit({...card,fellows,created})
}))
