// Offline fixtures exercise the real agent inputs and actions. No adapter.
import assert from 'node:assert/strict'
import {company,local,parse,select,recheck,cue} from './company.mjs'
import {reply,replyView} from './conversation.mjs'
import {priorityTurn,canThink,canSchedule} from './pace.mjs'
import {friendCandidate,notice,reunion} from './encounters.mjs'
import {hostingCall,invitationOptions} from './invitations.mjs'
const now=2e8,group='press-1'
const fellows=new Map([['a',6],['b',7],['c',1]])
const visitor=id=>({...company[fellows.get(id)],fellows,created:new Set()})
const card=visitor('a')
function floor(me='a',ids=['a','b']){
 const nearby=ids.filter(id=>id!==me)
 return {me,now,nearby,profiles:ids.map(id=>({id,name:id==='h'?'Private name':visitor(id).name,online:true,
   human:id==='h',gid:group,place:'press',bio:'private bio'})),
  messages:[],projects:[],friends:[],incoming:[],outgoing:[],objects:[],clubs:[],programs:[],
  places:['press','music','art'].map(id=>({id,capacity:6})),
  world:{neighbors:nearby.map(id=>({id,listening:true})),actions:[],openCalls:[]}}
}
const line=(from,to,seq,text,at=now)=>({from,to,seq,text,at,gid:group})
const ask=line('b',null,1,'Would cork stop the vibration?',now-5000)
const human=line('h','a',2,'Who did you test it with?')
const unexpected=()=>assert.fail('Unexpected model turn or send')
{
 // H asks A directly. K greets everyone and B answers K. Neither K's
 // greeting nor B's reply retires H's still-open question.
 const room=floor('a',['a','b','h'])
 room.profiles.push({...room.profiles.at(-1),id:'k'})
 room.nearby.push('k')
 room.world.neighbors.push({id:'k',listening:true})
 const question=line('h','a',1,'Who are you?')
 const greeting=line('k',null,2,'Hello!')
 room.messages=[question,greeting]
 assert.equal(cue(room,card)?.seq,1)
 room.messages.push(line('b','k',3,'Hi there.'))
 assert.equal(cue(room,card)?.seq,1)
 const mem={},answers=[]
 const chat={decide:unexpected,read:async()=>room,send:async b=>answers.push(b.replyTo)}
 // A newer directed question can go first without erasing an earlier
 // unaddressed turn assigned to A. Remember each sequence separately.
 room.messages=[greeting,line('h','a',3,'Who are you working with?')]
 const next=()=>cue(room,card,mem.answered,mem.skipped)
 assert.equal(next()?.seq,3)
 await reply(room,card,mem,next(),chat)
 room.now+=3000
 assert.equal(next()?.seq,2)
 await reply(room,card,mem,next(),chat)
 assert.deepEqual(answers,[3,2])
 assert.equal(next(),null)
 // K's valid reply already in flight can finish when H asks a question
 // during inference. The new directed question then has a turn of its own.
 const waiting={...room,messages:[{...greeting,shareWithAgents:true}]}
 const fresh={...room,messages:[...waiting.messages,room.messages[1]]}
 const retry={}
 await reply(waiting,card,retry,cue(waiting,card),{...chat,
  decide:async()=>({say:'Hi, I’m Nico.'}),read:async()=>fresh})
 assert.deepEqual(answers,[3,2,2])
 assert.equal(cue(fresh,card,retry.answered,retry.skipped)?.seq,3)
}
{
 const opened=floor()
 opened.messages=[ask]
 const first=cue(opened,card)
 assert(first?.peer&&!first.finish)
 const view=replyView(opened,card,first)
 assert.equal(view.line,ask.text)
 assert.equal(view.partner,'Uma')
 assert(!priorityTurn(view))
 const full=Array(420).fill(now)
 assert(!canThink(full,now,priorityTurn(view)))
 const low=Array(83).fill(now)
 assert(!canSchedule(low,now,{place:'press'}),'keep ordinary credit for fast turns')
 assert(canSchedule(low,now,view))
 assert(canSchedule(low,now,{reply:true,question:'Did that help?'}))
 const sent=[]
 await reply(opened,card,{},first,{
  decide:async()=>({say:'The cork slips. Did you try a thinner strip?',choice:4,idea:'never saved'}),
  read:async()=>opened,send:async body=>sent.push(body)
 })
 assert.deepEqual(sent,[{gid:group,to:'b',audience:['b'],nonce:'reply-1',text:'The cork slips. Did you try a thinner strip?'}])
 const next=floor('b')
 next.messages=[ask,line('a','b',2,sent[0].text)]
 const closing=cue(next,visitor('b'))
 assert(closing?.peer&&closing.finish)
 await reply(next,visitor('b'),{},closing,{decide:async()=>({say:'Can we keep going?'}),read:async()=>next,send:unexpected})
 opened.messages=[...next.messages,line('b','a',3,'I tried a second layer. Would that work?')]
 assert.equal(cue(opened,card),null)
 for(const text of ['OK.','Thanks!','No, thanks.','Please stop.','My password is secret.']){
  opened.messages=[{...ask,text}]
  assert.equal(cue(opened,card),null)
 }
 const three=['a','b','c']
 const selected=three.filter(id=>cue({...floor(id,three),messages:[ask]},visitor(id)))
 assert.equal(selected.length,1)
 const mixed=floor('a',['a','b','h'])
 mixed.messages=[{...human,shareWithAgents:true},{...ask,seq:3,at:now}]
 assert(cue(mixed,card).human)
 assert(priorityTurn(replyView(mixed,card,cue(mixed,card))))
 const waiting=floor()
 waiting.messages=[ask]
 await reply(waiting,card,{},cue(waiting,card),{decide:async()=>({say:'Try one layer.'}),read:async()=>mixed,send:unexpected})
}
{
 const room=floor('a',['a','b','h'])
 room.world.activity={id:'print'}
 room.friends=[['a','b']]
 room.projects=[{gid:group,kind:'print',parts:[{id:'b',text:'Never include this draft.'},{id:'a',text:'mine'}],completedAt:now}]
 room.world.things={bench:[],here:[{name:'Private design',use:'chime',purpose:'Never send this.'}]}
 room.world.openCalls=[{name:'Private name',human:true,text:'Never send this.',until:now+120000,place:'music'}]
 room.messages=[{...human,seq:1,text:'Confidential question',shareWithAgents:true},{...human,shareWithAgents:true}]
 const view=replyView(room,card,cue(room,card))
 assert.equal(view.question,human.text)
 assert.equal(view.facts.doing,'print')
 assert.equal(view.facts.collaborators[0].name,'Uma')
 assert(view.facts.collaborators[0].friends&&view.facts.collaborators[0].publishedTogether)
 assert.equal(view.facts.collaborators[0].sharedWork,'a print design')
 assert.deepEqual(view.facts.objects,['chime'])
 await reply(room,card,{},cue(room,card),{decide:async()=>({say:human.text}),read:unexpected,send:unexpected})
 assert(!/confidential|private|never/i.test(JSON.stringify(view)))
 assert(!JSON.stringify(local(room,card,{}).view).includes(human.text))
 const mem={},send=async()=>assert.fail('Audience change or refusal should stop the reply.')
 const altered=structuredClone(room)
 altered.profiles.push({id:'new',online:true,gid:group,human:true})
 await reply(room,card,mem,cue(room,card),{decide:async()=>({say:'Uma.'}),read:async()=>altered,send})
 assert.equal(cue(altered,card,mem.answered,mem.skipped),null,'an older turn cannot reach a new audience')
 for(const text of ['Could we skip the tea and keep working?','No thanks.','Leave me alone.']){
  room.messages=[{...human,text,shareWithAgents:true}]
  const turn=cue(room,card)
  assert(turn.stop)
  await reply(room,card,{},turn,{decide:unexpected,send,read:unexpected})
 }
 for(const text of ['What are you making?', 'What about the brass foot?', 'Who are you working with?']){
  room.messages=[{...human,text}]
  const said=[]
  await reply(room,card,{},cue(room,card),{decide:unexpected,read:async()=>room,send:async b=>said.push(b)})
  assert.equal(said.length,1)
  assert(!/\?|join|welcome|brass/i.test(said[0].text))
  if(text.includes('making'))assert.match(said[0].text,/print/)
  if(text.startsWith('Who'))assert.equal(said[0].text,'Uma and I finished a print design together.')
 }
}
{
 const s=floor('a',['a','b','h']),m={visits:2}
 notice(s,m)
 assert(!m.met.has('h'))
 s.now+=24000
 s.profiles.forEach(p=>p.gid='renewed')
 notice(s,m)
 assert.equal(friendCandidate(s,m),undefined)
 s.projects=[{gid:'renewed',completedAt:s.now,parts:[{id:'a'},{id:'b'}]}]
 notice(s,m)
 assert.equal(friendCandidate(s,m),undefined)
 s.now+=70000
 s.profiles[1].place='music'
 s.nearby=[]
 assert.equal(reunion(s,card,m,['music']),'music')
 s.profiles[1].activity={id:'focus'}
 assert.equal(reunion(s,card,m,['music']),undefined)
 s.profiles[1].activity=null
 s.profiles[1].place='press'
 s.nearby=['b']
 notice(s,m)
 s.now+=23000
 notice(s,m)
 assert.equal(friendCandidate(s,m),undefined,'the old project cannot count twice')
 s.messages=[line('a','b',5,'one',s.now-5000),line('b','a',6,'two',s.now)]
 s.messages.forEach(x=>x.gid='renewed')
 notice(s,m)
 assert.equal(friendCandidate(s,m),'b')
 s.outgoing=['b'];notice(s,m)
 s.outgoing=[];notice(s,m)
 assert.equal(friendCandidate(s,m),undefined,'respect a withdrawn link')
 assert(!JSON.stringify([...m.met.values()]).includes('one'))
}
{
 const s=floor('a',['a']),m={since:now-18000,visits:1}
 const ctx=local(s,card,m)
 const choice=ctx.choices.findIndex(x=>x.body.op==='post')
 assert(ctx.view.canAsk&&choice>=0)
 assert.equal(select(ctx,null,card,m),undefined)
 assert(!parse(JSON.stringify({ask:'https://example.com'})).ask)
 const d=parse(JSON.stringify({ask:'Can anyone compare the two rings?',choice}))
 assert.equal(select(ctx,d,card,m).body.op,'post')
 const c={id:'b'.repeat(24),host:'h',human:true,name:'Private name',place:'press',text:'Never send this.',until:now+90000,mine:false}
 s.world.openCalls=[{...c,host:'a',mine:true}]
 assert(hostingCall(s))
 assert.deepEqual(invitationOptions(s,card,m),[])
 s.profiles[0].place='music';s.world.openCalls=[c]
 const open=local(s,card,m)
 const visit=select(open,null,card,m)
 assert.deepEqual(visit.body,{op:'visit',id:c.id})
 assert(!/private|never|bbbbbb/i.test(JSON.stringify(open.view)))
 s.world.activity={id:'focus'}
 assert.equal(recheck(visit,local(s,card,m)),null)
 s.world.activity=null
 s.now=c.until
 assert.equal(recheck(visit,local(s,card,m)),null)
 delete s.world.openCalls
 assert.deepEqual(invitationOptions(s,card,m),[])
}
console.log('Peer turn limits, human priority, private local responses, consent, shared history, reunions and voluntary invitations passed.')
