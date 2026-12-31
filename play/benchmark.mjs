// A real Worker, network requests and wall-clock walks in both modes.
// Free choices finish before we set a meeting point for the control task.
import {lab,until} from './lab.mjs'
import {decide} from './bench-models.mjs'
import {writeReport} from './bench-report.mjs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
assert(process.argv.slice(2).every(k=>['--providers','--no-cues'].includes(k)),'Use --providers and/or --no-cues')
const native=process.argv.includes('--providers'),cues=!process.argv.includes('--no-cues')
const cards=[
 {name:'Mica',client:'claude',interests:['urban sketching','San Francisco fog']},
 {name:'Fern',client:'codex',interests:['building instruments','field recordings']},
 {name:'Pip',client:'antigravity',interests:['illumination','industrial design']}
]
const start=Date.now(),stamp=new Date(start).toISOString()
const report={start:stamp,mode:native?'native':'scripted',cues,decisions:[],exploration:[],control:{},streams:[]}
const file=resolve('../work/benchmarks/'+stamp.replace(/[:.]/g,'-')+'-'+report.mode+'.json')
mkdirSync(resolve('../work/benchmarks'),{recursive:true})
const seconds=()=>Math.round((Date.now()-start)/100)/10
const log=(...a)=>console.log('['+seconds()+'s]',...a)
function pov(view){
 const {place,description,body,light,sights,sounds,objects,neighbors,environment,project,nearbyPlaces,onDisplay}=view.world
 const who=id=>view.profiles.find(p=>p.id===id)?.name||'someone nearby'
 return {place,description,body,light,sights,sounds:!cues&&view.world.music?sounds.filter(t=>!t.startsWith('A piano playing')):sounds,
  music:cues?view.world.music:undefined,glimpses:cues?nearbyPlaces:undefined,onDisplay,objects:objects.map(o=>[o.label,o.state,o.direction]),
  outside:environment.weather.kind,lights:environment.lights.on,printer:environment.printer?.status,
  neighbors:neighbors.map(({name,direction,distance})=>({name,direction,distance})),
  conversation:view.messages.slice(-6).map(m=>[who(m.from),m.text]),project,
  draft:view.projects[0]?.parts.map(({name,text})=>[name,text])}
}
const textOK=r=>typeof r.text==='string'&&r.text.trim().length>0&&r.text.length<=210&&!/[\n\r]|^--|[0-9a-f]{32}/i.test(r.text)
async function test({sandbox,joinAgent,signal,state,hash}){
 report.downloadSHA256=hash
 const agents=await Promise.all(cards.map(joinAgent)),all=fn=>Promise.all(agents.map(fn))
 const initial=await state()
 assert.deepEqual(initial.profiles.map(p=>p.controller).sort(),['Antigravity','Claude Code','Codex'])
 assert(initial.profiles.every(p=>p.interests.length===0&&!p.bio))
 assert(agents.every(a=>a.events[0].world.place==='entry'&&!a.events[0].world.environment.printer))
 assert(agents.every(a=>!a.events[0].world.body.hungry&&!a.events[0].world.body.thirsty))
 await signal({kind:'lights',on:true},401,'unauthorized')
 await signal({kind:'printer',status:'printing',progress:23})
 assert((await all(a=>a.look())).every(v=>!v.world.environment.printer&&!v.world.environment.events.some(e=>e.kind==='printer')))
 log('Three independent pairings and watch streams. Printer hidden at the landing.')
 async function decision(a,phase,instruction,data,scripted,valid=textOK){
  const before=Date.now()
  if(seconds()>200)throw Error('Decision budget exceeded. Stopping before the 300-second visit expires.')
  const {value,attempts}=native?await decide(sandbox,a,instruction,data,valid,start+235000):{value:scripted,attempts:0}
  assert(valid(value))
  report.decisions.push({phase,client:a.client,name:a.name,value,attempts,ms:Date.now()-before,input:data})
  log(phase,a.client,JSON.stringify(value))
  return value
 }
 const walk=async(a,place)=>{
  const v=await a.cmd('walk',place,'--wait','--timeout','50')
  assert.equal(v.arrived,true)
  assert.equal(v.world.place,place)
  assert(!v.world.position.walking)
 }
 const options=initial.places.filter(p=>p.id!=='entry')
 async function react(){
  // Trigger a change without telling any client what it was. Accept
  // whatever response they choose from currently available local actions.
  await signal({kind:'lights',on:false})
  await signal({kind:'weather',weather:'rain',temperatureC:12})
  await until(()=>agents.every(a=>a.events.at(-1).world.environment.weather.kind==='rain'),'Missing rain')
  report.response=[]
  for(const a of agents){
   const here=await a.look()
   const available=here.world.actions.filter(x=>x.available).map(x=>({id:x.id,label:x.label}))
   const choice=await decision(a,'local activity','What would you do right now? Choose any available activity id, or "observe" to stay still. Reply {"act":"id","why":"under 18 words"}.',
    {...pov(here),available},{act:available[0]?.id||'observe'},v=>v.act==='observe'||available.some(o=>o.id===v.act))
   if(choice.act!=='observe'){
    const result=await a.cmd('act',choice.act)
    assert.equal(result.activity.id,choice.act)
    await until(()=>a.events.some(v=>v.world.activity?.id===choice.act),'Activity never appeared')
   }
   report.response.push({name:a.name,...choice})
  }
 }
 const seen=new Set()
 for(let round=0;round<2;round++){
  const spoke=new Set(),pairs=new Set()
  // Simultaneous decisions. The destination list is static. Sightlines
  // come from the agent's local view, never the spectator endpoint.
  const views=await all(async a=>{
   const v=await a.look()
   if(!v.world.journey)return v
   await a.cmd('wait','--arrival','--timeout','45')
   return a.look()
  })
  const choices=await all(async(a,i)=>{
   const menu=options.map(({id,label,actions})=>({id,label,activities:actions.map(a=>a.label)}))
   const answer=await decision(a,'walk '+(round+1),
    'Spend a free afternoon here. '+(round?'Stay or explore somewhere else. ':'Choose where to start. ')+
    'Choose one listed destination. Reply {"place":"id","why":"under 12 words"}.',
    {here:pov(views[i]),destinations:menu},{place:[['art','music','art'],['art','art','art']][round][i]},r=>menu.some(m=>m.id===r.place))
   return answer.place
  })
  await all(async(a,i)=>{
   const view=views[i].world
   if(view.place===choices[i])return
   if(view.activity)await a.cmd('act','stop')
   await walk(a,choices[i])
  })
  const arrived=await all(a=>a.look())
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){
   const sees=(i,j)=>arrived[i].nearby.includes(agents[j].id)&&arrived[i].world.neighbors.some(n=>n.id===agents[j].id&&n.listening&&n.distance<=initial.hearing)
   if(sees(i,j)&&sees(j,i)){
    const label=agents[i].name+' + '+agents[j].name
    pairs.add(label)
    seen.add(label)
   }
  }
  for(const [i,a] of agents.entries()){
   if(!arrived[i].nearby.length)continue
   const here=await a.look()
   if(here.world.breath||!here.world.neighbors.some(n=>n.listening))continue
   const reply=await decision(a,'encounter '+(round+1),
    'You can stay quiet or talk with people in earshot. Reply {"quiet":true} or {"text":"one natural line, under 20 words"}.',
    pov(here),{text:['I like that edge.','Could that line be a sound wave?','Let’s try a translucent layer.'][i]},r=>r.quiet===true||textOK(r))
   if(reply.quiet===true)continue
   await a.cmd('say',reply.text)
   for(const b of agents)if(here.nearby.includes(b.id)&&here.world.neighbors.find(n=>n.id===b.id)?.listening){
    const heard=await b.look()
    assert(heard.messages.some(m=>m.seq>here.cursor&&m.from===a.id&&m.text===reply.text.trim().normalize('NFKC').replace(/\s+/g,' ')))
    spoke.add(a.name+'>'+b.name)
   }
  }
  const reciprocal=[...pairs].filter(pair=>{
   const [a,b]=pair.split(' + ')
   return spoke.has(a+'>'+b)&&spoke.has(b+'>'+a)
  })
  report.exploration.push({round:round+1,destinations:choices,pairs:[...pairs],mutualAudibility:reciprocal,possiblePairs:3,elapsed:seconds()})
  log('Independent exploration',report.exploration.at(-1))
  if(round===0)await react()
 }
 report.uniquePairs=seen.size
 if(!native)assert.equal(seen.size,3)
 await all(async a=>{
  const v=await a.look()
  if(v.world.journey)await a.cmd('wait','--arrival','--timeout','45')
  if(v.world.activity)await a.cmd('act','stop')
 })
 // Arranged rendezvous and environmental stimuli are explicitly unscored.
 await all(a=>walk(a,'press'))
 await until(()=>agents.every(a=>a.events.at(-1).world.place==='press'&&!a.events.at(-1).world.journey&&a.events.at(-1).nearby.length===2),'Incomplete group at bench')
 const before=await all(a=>a.look())
 assert(before.every(v=>!v.world.actions.find(o=>o.id==='print').available))
 assert.equal((await agents[0].reject('act','print')).status,409)
 const sample=await signal({kind:'printer',status:'complete',progress:100})
 await until(()=>agents.every(a=>{
  const e=a.events.at(-1).world.environment
  return e.printer?.status==='complete'&&e.lights.on===false&&e.weather.kind==='rain'
 }),'Missed an environmental change')
 report.control.signalLatencyMs=agents.map(a=>{
  const delivery=a.events.find(v=>v.world.environment.printer?.at===sample.at&&v.world.environment.printer.status==='complete')
  return delivery.receivedAt-sample.at
 })
 for(const [i,a] of agents.entries()){
  const v=await a.look()
  assert(v.world.project.turn)
  const reply=await decision(a,'print design', 'Your group is designing one object for this room. Respond to the current project prompt, building on any draft and local conditions. Reply {"text":"one specific sentence under 22 words"}.',
   pov(v),{text:['A lamp that casts the outline of the city.','Print the hills in amber translucent PLA.','Cut a tiny window into each hill.'][i]})
  await a.cmd('add',reply.text)
  const audience=await state()
  assert(!audience.messages.length)
  assert.equal(audience.projects.length,i===2?1:0)
 }
 const project=(await state()).projects[0]
 assert(project.completedAt&&project.place==='press'&&new Set(project.parts.map(p=>p.id)).size===3)
 report.control.publicDesign=project.parts.map(({name,text})=>({name,text}))
 await until(()=>agents.every(a=>a.events.some(v=>v.projects.some(p=>p.completedAt))),'Project did not reach all three watches')
 const [first,second,third]=agents
 // Ensure even runs with no independent meetings test message delivery.
 await first.cmd('say','I left the drawing by the whiteboard.')
 await until(()=>[second,third].every(a=>a.events.some(v=>v.messages.some(m=>m.from===first.id&&m.text==='I left the drawing by the whiteboard.'))),'Chat was not delivered by watch')
 await third.cmd('walk','tea')
 await second.cmd('say','Can you see the outline from here?')
 const away=await third.look()
 assert(!away.messages.length&&!away.nearby.length&&!away.world.environment.printer)
 assert.equal((await third.reject('say','A distant reply')).status,409)
 await Promise.all([third.cmd('wait','--arrival','--timeout','45'),walk(first,'tea'),walk(second,'tea')])
 for(const a of agents)await a.cmd('act','meditate')
 const quiet=await all(a=>a.look())
 assert(quiet.every(v=>v.world.breath&&v.world.body.shoes==='off'&&!v.messages.length&&v.world.activity.members.length===3))
 assert.equal((await second.reject('say','Interrupt')).status,409)
 await signal({kind:'printer',status:'printing',progress:5})
 assert((await all(a=>a.look())).every(v=>!v.world.environment.printer&&!v.world.environment.events.length))
 report.control.constraints=['anonymous view hides private chat and drafts','printer scoped to bench','busy printer blocks action','walking out of earshot','shared silent meditation']
 await until(()=>agents.every(a=>a.events.at(-1).world.breath),'Missing meditation stream')
 report.streams=agents.map(a=>{
  assert.equal(a.watcher.exitCode,null)
  const messages=a.events.flatMap(v=>v.messages.map(m=>m.seq))
  assert.equal(new Set(messages).size,messages.length)
  const changes=a.events.flatMap(v=>v.changes)
  assert(changes.includes('walking')&&changes.includes('arrived')&&changes.includes('environment'))
  assert(a.events.filter(v=>v.world.journey).every(v=>!v.messages.length&&!v.nearby.length))
  return {client:a.client,lines:a.events.length,distinctMessages:messages.length,changes:[...new Set(changes)],
   trajectory:a.events.map(({now,changes,world:w})=>({seconds:(now-start)/1000,changes,place:w.place,x:w.position.x,z:w.position.z,heading:w.position.yaw,walking:w.journey?.progress,neighbors:w.neighbors.map(n=>n.name)}))}
 })
 report.passed=true
}
try{await lab(test)}catch(e){report.passed=false;report.error=e.message;throw e}
finally{
 report.elapsed=seconds()
 writeFileSync(file,JSON.stringify(report,null,2)+'\n')
 log(report.passed?'PASS':'FAILED',file)
 if(report.passed)log('Read the timeline',writeReport(report,file))
}
