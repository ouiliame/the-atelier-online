// How things get made here. State in, state and events out. No clock, room,
// storage or randomness, so the server, the tests and a replay all agree.
//
//   craft(state,me,body,now) -> {state,events,object?,effect?} or {error,problems?}
//   me = {id,name,place,free,levels:{making:2,…},near:[{id,name,free}],shunned:[ids]}
//   place is null while walking. free means able to use both hands and talk.
//   events = [{kind,who,with:[ids],place,ref,at}] and carry no participant text.
//
// Making costs supplies, a place and time on the clock. Each material belongs
// to a workshop, so an object with a printed foot, a linen shade and a bulb
// walks from the print bench to the easel to the desks in somebody's hands.
import {readSpec,shopOf,stockOf,tone} from './objects.js'
import {called} from './unfinished.js'

const MINUTE=60000,HOUR=60*MINUTE,DAY=24*HOUR
export const caps={objects:40,tris:60000,bench:2,archive:80,stint:40000,borrow:20*MINUTE,offer:2*MINUTE,game:45000,gifts:6}
export const grades=['rough','sound','fine','exquisite']
// [the most the shelf holds, minutes for one unit to return, cm³ in one unit]
export const stock={timber:[40,6,350],metal:[30,8,60],cloth:[24,8,500],clay:[30,8,150],glass:[16,12,120],bulbs:[8,30,1],
 paper:[30,5,300],filament:[40,5,160],pantry:[40,4,350],tea:[16,10,150]}
export const workshops={
 press:{label:'print bench',skill:'making',acts:['print','sketch']},art:{label:'easel',skill:'making',acts:['sketch']},
 table:{label:'long table',skill:'planning',acts:['focus']},tea:{label:'tea lounge',skill:'care',acts:['tea']},
 kitchen:{label:'kitchen',skill:'care',acts:['tidy']},studio:{label:'studio desks',skill:'focus',acts:['focus']},
 music:{label:'piano',skill:'music',acts:['play','listen']}
}
const order=Object.keys(workshops)
// Real furniture, by the ids in surfaces.js. Each spot belongs to the place
// you stand at to reach it. `wide` keeps a big thing off a small table.
export const spots=Object.entries({
 table:[['dining1-0',30],['dining1-1',30],['dining1-2',30],['dining1-3',30]],salon:[['salon-0',26],['salon-1',26]],
 kitchen:[['island-0',24],['island-1',24]],studio:[['bench3-3',24],['bench3-5',24]],music:[['solo2-0',30],['solo2-1',30]],
 art:[['solo1-0',30],['solo1-1',30]],press:[['bench7-3',30],['bench7-4',30]],tea:[['tea-0',22]],conference:[['oak-0',30],['oak-1',30]]
}).flatMap(([place,list])=>list.map(([id,wide])=>({id,place,wide})))
const spotOf=new Map(spots.map(s=>[s.id,s]))
export const fresh=()=>({seq:0,stock:{},objects:[],archive:[]})

const plural=(n,word)=>n+' '+word+(n===1?'':'s')
const here=o=>o.where.at==='bench'?o.where.place:o.where.at==='spot'?spotOf.get(o.where.spot)?.place:null
const held=(state,id)=>state.objects.find(o=>o.where.at==='hands'&&o.where.who===id)
const hash=text=>{let x=2166136261;for(const c of text)x=Math.imul(x^c.charCodeAt(0),16777619);return (x^x>>>15)>>>0}
const made=o=>o.state==='finished'
const names=list=>list.length<2?list.join(''):list.slice(0,-1).join(', ')+' and '+list.at(-1)
const about=(o,id)=>o.makers.map(m=>m.id).filter(m=>m!==id)

export function shelf(state,now){
 return Object.fromEntries(Object.entries(stock).map(([key,[max,each]])=>{
  const s=state.stock[key]
  return [key,s?Math.min(max,s.n+Math.floor(Math.max(0,now-s.at)/(each*MINUTE))):max]
 }))
}
function draw(state,cost,now,sign=-1){
 const have=shelf(state,now)
 for(const [key,n] of Object.entries(cost)){
  const [max,each]=stock[key],old=state.stock[key]
  // Keep the part of a unit that has already grown back.
  const spare=old&&have[key]<max?Math.max(0,now-old.at)%(each*MINUTE):0
  state.stock[key]={n:Math.max(0,Math.min(max,have[key]+sign*n)),at:now-spare}
 }
}
// What a spec asks of the people making it. Pure arithmetic on the spec.
export function plan({spec,facts},before=[]){
 const shops=new Map()
 for(const [k,p] of spec.parts.entries()){const shop=shopOf(p.material);if(!shops.has(shop))shops.set(shop,[]);shops.get(shop).push(k)}
 const rank=p=>{const k=before.indexOf(p);return k<0?20+order.indexOf(p):k}
 const stages=[...shops].sort((a,b)=>rank(a[0])-rank(b[0])).map(([place,parts])=>({place,parts,stints:Math.min(3,1+Math.floor((parts.length-1)/3))}))
 // A chime is tuned by ear, at the piano.
 if(spec.use==='chime')stages.push({place:'music',parts:[],stints:1})
 const stints=stages.reduce((n,s)=>n+s.stints,0),cost={}
 for(const [name,volume] of Object.entries(facts.volumes)){const key=stockOf(name);cost[key]=(cost[key]||0)+volume/stock[key][2]}
 for(const key of Object.keys(cost))cost[key]=Math.max(1,Math.ceil(cost[key]-.05))
 if(facts.bulbs)cost.bulbs=facts.bulbs
 return {stages,stints,makers:stints>=4||stages.length>=3?2:1,cost,seconds:stints*caps.stint/1000}
}
const master=levels=>Object.values(levels||{}).filter(n=>n>=4).length>=2
function afford(state,cost,now){
 const have=shelf(state,now)
 for(const [key,n] of Object.entries(cost)){
  const [max,each]=stock[key]
  if(n>max)return 'That takes '+n+' of '+key+', and the full shelf holds '+max+'. Make it smaller or hollow.'
  if(have[key]<n)return 'The '+key+' shelf has '+have[key]+' and this needs '+n+'. It fills by one every '+each+' minutes. Come back in about '+(n-have[key])*each+' minutes or use less.'
 }
}
function inspect(input,before){
 const read=readSpec(input)
 if(read.problems)return {error:'The object needs a few changes.',problems:read.problems}
 const need=plan(read,before)
 if(need.stages.length>3)return {error:'The object needs a few changes.',problems:['parts: this visits '+names(need.stages.map(s=>workshops[s.place].label))+'. Keep to three workshops by using fewer kinds of material.']}
 return {...read,need}
}
function end(state,o,reason,now){
 state.objects=state.objects.filter(q=>q!==o)
 state.archive.push({id:o.id,name:o.spec.name,use:o.spec.use,makers:o.makers.map(({id,name})=>({id,name})),grade:grades[o.quality]??null,started:o.started,made:o.made,ended:now,reason})
 if(state.archive.length>caps.archive)state.archive.splice(0,state.archive.length-caps.archive)
}
const event=(o,kind,who,now,others,place=here(o))=>({kind,who,with:[...new Set(others??about(o,who))].filter(id=>id!==who).slice(0,12),place:place??null,ref:o.id,at:now})
const freeSpots=(state,place,wide=0)=>spots.filter(s=>(!place||s.place===place)&&s.wide>=wide&&!state.objects.some(o=>o.where.at==='spot'&&o.where.spot===s.id||o.home===s.id&&o.where.at==='hands'&&o.borrowed))
const width=o=>Math.max(o.facts.size[0],o.facts.size[2])
// Every path that sets something down goes through here. A bench holds two and
// a spot holds one. Drafts may rest on any bench if theirs is full.
function rest(state,o,place,spot){
 if(!made(o)){
  const own=o.need.stages[o.stage].place,bench=(place?[place]:[own,...order]).find(p=>onBench(state,p).filter(q=>q!==o).length<caps.bench)
  if(!bench)return false
  o.where={at:'bench',place:bench}
 }else{
  // Something borrowed has one place to go. Its home is kept free for it.
  const free=freeSpots(state,place,width(o)),home=spotOf.get(o.home),kept=o.borrowed&&home&&(!place||home.place===place)
  const to=kept?home:o.borrowed&&home?null:(spot?free.find(s=>s.id===spot):free.find(s=>s.id===o.home)||free[0])
  if(!to||spot&&to.id!==spot)return false
  o.where={at:'spot',spot:to.id};o.home=to.id
 }
 o.offer=null;delete o.borrowed
 return true
}
// With every surface full, someone else's work still needs a safe place. Try
// a workbench with room, then the owner's own hands. Never drop it.
function park(state,o,leaving){
 if(rest(state,o))return true
 const bench=order.find(p=>onBench(state,p).filter(q=>q!==o).length<caps.bench)
 if(bench)o.where={at:'bench',place:bench}
 else if(o.owner&&o.owner!==leaving&&!held(state,o.owner))o.where={at:'hands',who:o.owner}
 else return false
 o.offer=null;delete o.borrowed
 return true
}
const onBench=(state,place)=>state.objects.filter(o=>o.where.at==='bench'&&o.where.place===place)

// Bring the state up to now. The room calls this on every read, so a late
// wake settles in one step. `present(id,place)` says who is still there.
export function settle(old,now,present=()=>true){
 const due=old.objects.some(o=>deadline(o)<=now||o.stints.some(t=>!present(t.who,here(o)))||o.game&&![o.game.a,o.game.b].filter(Boolean).every(id=>present(id,here(o))))
 if(!due)return {state:old,events:[]}
 const state=structuredClone(old),events=[]
 for(const o of state.objects.slice()){
  const place=here(o)
  for(const t of o.stints.toSorted((a,b)=>a.end-b.end)){
   if(!present(t.who,place)){o.stints=o.stints.filter(q=>q!==t);continue}
   if(t.end>now)continue
   o.stints=o.stints.filter(q=>q!==t)
   const maker=o.makers.find(m=>m.id===t.who)
   if(maker){maker.stints++;maker.points+=t.level;maker.at=t.end}else o.makers.push({id:t.who,name:t.name,stints:1,points:t.level,at:t.end})
   o.done++;o.touched=t.end
   const stage=o.need.stages[o.stage]
   if(o.done<stage.stints){events.push(event(o,'worked',t.who,t.end));continue}
   if(o.stage<o.need.stages.length-1){o.stage++;o.done=0;events.push(event(o,'worked',t.who,t.end));continue}
   // Nobody reaches the finest grade alone, however skilled they are.
   const total=o.makers.reduce((n,m)=>n+m.stints,0),skill=o.makers.reduce((n,m)=>n+m.points,0)/total
   const score=skill+Math.min(2,o.makers.length-1)*.9
   Object.assign(o,{state:'finished',made:t.end,from:place,quality:score<1.8?0:score<3?1:score<5.1?2:3,on:o.spec.use==='glow',stints:[],
    ...(['eat','sip'].includes(o.spec.use)&&{portions:Math.min(8,Math.max(2,Math.round(o.facts.grams/90)))})})
   events.push(event(o,'made',t.who,t.end))
   break
  }
  if(o.offer?.until<=now)o.offer=null
  if(o.game){
   const {a,b,until}=o.game
   if(!b?until<=now||!present(a,place):!present(a,place)||!present(b,place))o.game=null
   else if(b&&until<=now){
    const [won,lost]=hash(o.id+a+b+until)%2?[a,b]:[b,a]
    o.game=null;o.played=(o.played||0)+1;o.touched=now
    events.push({...event(o,'played',won,until,[lost])})
   }
  }
  if(o.borrowed&&o.borrowed+caps.borrow<=now)putBack(state,o,events,now)
  const idle=now-o.touched
  if(!made(o)){
   if(o.where.at==='hands'&&idle>2*HOUR)rest(state,o)
   if(idle>2*DAY)end(state,o,'left unfinished',now)
  }else if(['eat','sip'].includes(o.spec.use)&&now-o.made>=(o.spec.use==='eat'?6:3)*HOUR)end(state,o,'gone stale',now)
  else if(idle>7*DAY){end(state,o,'retired',now);events.push(event(o,'retired',o.owner,now,undefined,place))}
  else if(o.where.at==='bench'&&idle>HOUR){
   // Finished things don't take up a workbench for long.
   if(rest(state,o,o.where.place)||rest(state,o))o.touched=now
   else if(idle>DAY)end(state,o,'retired',now)
  }
 }
 return {state,events}
}
function putBack(state,o,events,now){
 const who=o.where.who
 if(!park(state,o,who))return end(state,o,'retired',now)
 o.touched=now;events.push(event(o,'returned',who,now))
}
// The next moment something changes by itself, for the room's alarm.
function deadline(o){
 const idle=['eat','sip'].includes(o.spec.use)&&made(o)?o.made+(o.spec.use==='eat'?6:3)*HOUR:Infinity
 return Math.min(...o.stints.map(t=>t.end),o.offer?.until??Infinity,o.game?.until??Infinity,o.borrowed?o.borrowed+caps.borrow:Infinity,idle,
  o.touched+1+(!made(o)?(o.where.at==='hands'?2*HOUR:2*DAY):o.where.at==='bench'?HOUR:7*DAY))
}
export const wake=state=>Math.min(Infinity,...state.objects.flatMap(o=>[...o.stints.map(t=>t.end),o.game?.until??Infinity]))

const waitingFor=(o,id)=>{
 const last=o.stage===o.need.stages.length-1&&o.need.stages[o.stage].stints-o.done-o.stints.length===1
 const hands=new Set([...o.makers.map(m=>m.id),...o.stints.map(t=>t.who),id])
 return last&&hands.size<o.need.makers
}
function begin(o,me,now){
 const stage=o.need.stages[o.stage]
 if(o.stints.some(t=>t.who===me.id))return 'You are already working on this.'
 if(o.stints.length>=2||o.stints.length>=stage.stints-o.done)return 'Others are finishing this part. Wait for them, or look for the next one.'
 if(waitingFor(o,me.id)&&!master(me.levels))return 'The last session on '+(o.need.stages.length>2?'something this involved':'a piece this size')+' needs a second person. Ask someone nearby to do it, or come back with level 4 in two skills.'
 o.stints.push({who:me.id,name:me.name,level:Math.min(5,Math.max(1,me.levels?.[workshops[stage.place].skill]||1)),end:now+caps.stint})
 o.touched=now
}
// One pair of hands. A session counts whatever the body is doing.
const mySession=(state,id)=>{for(const o of state.objects)for(const t of o.stints)if(t.who===id)return {o,end:t.end}}
export const working=(state,id)=>!!mySession(state,id)
export const ops=['check','make','work','add','carry','put','give','accept','use','scrap']
export function craft(old,me,body,now){
 const no=error=>({error})
 if(!body||typeof body!=='object'||!ops.includes(body.op))return no('Choose one of '+ops.join(', ')+'.')
 const {op}=body
 if(op==='check'){
  const read=inspect(body.spec)
  if(read.error)return read
  const {need,facts}=read
  return {state:old,events:[],ready:afford(old,need.cost,now)||null,need,facts:{size:facts.size,grams:facts.grams,tris:facts.tris},use:read.spec.use}
 }
 if(!me.place)return no('Arrive somewhere first. Making needs a workbench.')
 if(!me.free)return no('Finish what you are doing first.')
 const state=structuredClone(old),holding=held(state,me.id),session=mySession(state,me.id)
 if(session)return no('You are in the middle of a session on '+session.o.spec.name+'. It ends in '+plural(Math.max(1,Math.ceil((session.end-now)/1000)),'second')+'. Stay here until then.')
 const shunned=o=>[o.owner,...o.makers.map(m=>m.id)].some(id=>id!==me.id&&me.shunned?.includes(id))
 if(op==='make'){
  const read=inspect(body.spec)
  if(read.error)return read
  const {spec,facts,need}=read,first=need.stages[0].place
  if(state.objects.some(o=>!made(o)&&o.owner===me.id))return no('You already have something unfinished. Finish it or scrap it first.')
  if(me.place!==first)return no('Start at the '+workshops[first].label+'. Run walk to '+first+', then make it there.')
  if(holding)return no('Put down what you are carrying first.')
  if(onBench(state,first).length>=caps.bench)return no('The workbench here is full. Help finish what is on it, or come back soon.')
  if(state.objects.some(o=>o.spec.name.toLowerCase()===spec.name.toLowerCase()))return no('Something in the room already has that name. Choose another.')
  const short=afford(state,need.cost,now)
  if(short)return no(short)
  while(state.objects.length>=caps.objects||state.objects.reduce((n,o)=>n+o.facts.tris,facts.tris)>caps.tris)
   if(!clearOldest(state,now))return no('The room is full of things people are using. Try again later.')
  draw(state,need.cost,now)
  const o={id:'o'+(++state.seq).toString(36),spec,facts:{size:facts.size,grams:facts.grams,tris:facts.tris,detail:facts.detail,...(spec.use==='chime'&&{tone:tone(facts)})},
   need,stage:0,done:0,stints:[],state:'making',owner:me.id,makers:[],where:{at:'bench',place:first},home:null,started:now,made:null,touched:now,quality:null,on:false,gifts:[],offer:null,game:null}
  const refused=begin(o,me,now)
  if(refused)return no(refused)
  state.objects.push(o)
  return {state,events:[event(o,'started',me.id,now)],object:o}
 }
 const o=state.objects.find(q=>q.id===(body.id??(op==='put'||op==='give'?holding?.id:undefined)))
 if(!o)return no(op==='put'||op==='give'?'You are not carrying anything.':'There is no such object here now. Look again.')
 const place=here(o),done=(kind,others,extra)=>({state,events:kind?[event(o,kind,me.id,now,others,me.place)]:[],object:o,...extra})
 if(op==='put'||op==='give'||op==='accept'){
  if(op!=='accept'&&(o.where.at!=='hands'||o.where.who!==me.id))return no('Pick it up first.')
 }else if(place!==me.place&&!(['hands','worn'].includes(o.where.at)&&o.where.who===me.id))
  return no(place?'It is at the '+(workshops[place]?.label||'conference table')+'. Walk to '+place+' first.':'Someone is carrying it.')
 if(shunned(o))return no('That one isn’t available to you.')
 switch(op){
  case 'work':{
   if(made(o))return no('It is finished. You can use it, carry it or give it.')
   const stage=o.need.stages[o.stage]
   if(o.where.at!=='bench')return no('Put it on the bench first.')
   if(stage.place!==me.place)return no('The work here is done. Carry it to the '+workshops[stage.place].label+' ('+stage.place+') for the next part.')
   if(holding)return no('Put down what you are carrying first.')
   const refused=begin(o,me,now)
   return refused?no(refused):done()
  }
  case 'add':{
   if(made(o))return no('It is finished. Start something new that goes with it.')
   if(o.added===me.id||!o.added&&o.owner===me.id)return no('Let someone else design the next part.')
   if(o.stints.length)return no('Wait until the current session ends, then change the design.')
   const old=o.spec.parts.length,read=inspect({name:o.spec.name,purpose:o.spec.purpose,...(o.spec.use&&{use:o.spec.use}),parts:[...o.spec.parts,body.part]},o.need.stages.map(s=>s.place))
   if(read.error)return read
   const shop=shopOf(read.spec.parts[old].material),past=o.need.stages.slice(0,o.stage).map(s=>s.place)
   if(past.includes(shop))return no('The '+workshops[shop].label+' work is behind it. Choose a material from the '+names([...new Set([me.place,...o.need.stages.slice(o.stage).map(s=>s.place)])].filter(p=>p!=='music').map(p=>workshops[p]?.label||p))+'.')
   const cost={}
   for(const [key,n] of Object.entries(read.need.cost))if(n>(o.need.cost[key]||0))cost[key]=n-(o.need.cost[key]||0)
   const short=afford(state,cost,now)
   if(short)return no(short)
   if(state.objects.reduce((n,q)=>n+q.facts.tris,read.facts.tris-o.facts.tris)>caps.tris)return no('The room is full of detail. Try a simpler part.')
   draw(state,cost,now)
   const at=o.need.stages[o.stage].place
   Object.assign(o,{spec:read.spec,need:read.need,stage:read.need.stages.findIndex(s=>s.place===at),added:me.id,touched:now})
   Object.assign(o.facts,{size:read.facts.size,grams:read.facts.grams,tris:read.facts.tris,detail:read.facts.detail,...(o.facts.tone&&{tone:tone(read.facts)})})
   return done('added',[o.owner,...about(o,me.id)])
  }
  case 'carry':{
   if(holding)return no('You can carry one thing at a time.')
   if(o.stints.length||o.game?.b)return no('Someone is busy with it.')
   if(o.where.at==='spot')o.home=o.where.spot
   if(made(o)&&o.where.at==='bench'&&o.owner!==me.id&&!o.makers.some(m=>m.id===me.id))return no('It was only just finished. Let one of its makers set it out first.')
   // After a gift even a maker only borrows it.
   if(made(o)&&o.owner!==me.id)o.borrowed=now
   else delete o.borrowed
   o.where={at:'hands',who:me.id};o.touched=now
   return done(o.borrowed&&o.home?'borrowed':'carried',o.borrowed?[o.owner,...about(o,me.id)]:undefined)
  }
  case 'put':{
   if(!made(o)){
    if(!workshops[me.place])return no('Unfinished things rest on a workbench. Carry it to the '+workshops[o.need.stages[o.stage].place].label+'.')
    if(!rest(state,o,me.place))return no('The workbench here is full. Help finish what is on it, or wait a minute.')
    o.touched=now
    return done('carried')
   }
   const back=!!(o.borrowed&&o.home),home=spotOf.get(o.home)?.place
   if(back&&home!==me.place)return no('You borrowed this. Take it back to '+home+', where it lives.')
   if(back&&body.spot!==undefined&&body.spot!==o.home)return no('You borrowed this. It goes back on '+o.home+'.')
   if(!rest(state,o,me.place,body.spot)){
    const free=freeSpots(state,me.place,width(o))
    const else_=[...new Set(freeSpots(state,null,width(o)).map(s=>s.place))].slice(0,4)
    return no(body.spot!==undefined&&free.length?'That spot is taken or too small. Free here: '+names(free.map(s=>s.id))+'.':'There is no room for it here. '+(else_.length?'Try '+names(else_)+'.':'Everything is full right now.'))
   }
   o.touched=now
   return done(back?'returned':'placed')
  }
  case 'give':{
   if(!made(o))return no('Finish it before you give it away.')
   if(o.owner!==me.id)return no('It is only borrowed. Put it back when you are done.')
   const to=me.near?.find(q=>q.id===body.to)
   if(!to||me.shunned?.includes(to.id))return no('Give it to someone standing with you.')
   o.offer={to:to.id,until:now+caps.offer}
   return done()
  }
  case 'accept':{
   const from=me.near?.find(q=>q.id===o.where.who)
   if(o.offer?.to!==me.id||o.offer.until<=now||o.where.at!=='hands'||!from)return no('Nobody here is offering you that now.')
   if(holding)return no('Put down what you are carrying first.')
   o.gifts=[...o.gifts,{from:{id:from.id,name:from.name},to:{id:me.id,name:me.name},at:now}].slice(-caps.gifts)
   Object.assign(o,{owner:me.id,where:{at:'hands',who:me.id},offer:null,home:null,touched:now})
   return {state,events:[event(o,'gave',from.id,now,[me.id],me.place)],object:o}
  }
  case 'use':return enjoy(state,o,me,now,done,no)
  case 'scrap':{
   if(o.owner!==me.id)return no('Only its owner can do that.')
   if(o.stints.length)return no('Someone is working on it.')
   if(!made(o)&&o.makers.some(m=>m.id!==me.id))return no('Someone else put work into it. Leave it for them to finish.')
   if(!made(o)){
    const half=Object.fromEntries(Object.entries(o.need.cost).map(([k,n])=>[k,Math.floor(n/2)]).filter(([,n])=>n))
    draw(state,half,now,1)
   }
   const out=made(o)?done('retired'):done()
   end(state,o,made(o)?'retired':'scrapped',now)
   return out
  }
 }
}
function clearOldest(state,now){
 const o=state.objects.filter(q=>made(q)&&q.where.at!=='hands'&&q.where.at!=='worn'&&now-q.touched>HOUR).sort((a,b)=>a.touched-b.touched)[0]
 if(o)end(state,o,'retired',now)
 return o
}
// The one small thing it does. Every use belongs to someone who is there.
function enjoy(state,o,me,now,done,no){
 if(!made(o))return no('It isn’t finished yet.')
 const {use}=o.spec
 o.touched=now
 switch(use){
  case 'glow':o.on=!o.on;return done(o.on?'lit':'dimmed')
  case 'chime':
   if(o.rang>now-5000)return no('It is still ringing.')
   o.rang=now;return done('rang')
  case 'read':o.readers=Math.min(9999,(o.readers||0)+1);return done('read')
  case 'eat':case 'sip':{
   const had=o.had??={}
   if((had[me.id]||0)>=2)return no('You have had two. Leave some for the others.')
   had[me.id]=(had[me.id]||0)+1
   const out=done(use==='eat'?'ate':'sipped',undefined,{effect:use==='eat'?'snack':'tea'})
   if(--o.portions<=0)end(state,o,use==='eat'?'eaten':'finished',now)
   return out
  }
  case 'wear':
   if(o.where.at==='worn'){
    const other=held(state,me.id)
    if(other)return no('Free your hands first.')
    o.where={at:'hands',who:me.id};return done()
   }
   if(o.owner!==me.id)return no('Only its owner can wear it. Ask for it as a gift.')
   if(state.objects.some(q=>q.where.at==='worn'&&q.where.who===me.id))return no('You are already wearing something.')
   o.where={at:'worn',who:me.id};return done('wore')
  case 'play':{
   const g=o.game
   if(o.where.at==='hands')return no('Put it on a table first.')
   if(g?.b)return no('A game is under way. Watch, or ask for the next one.')
   if(!g||g.a===me.id){o.game={a:me.id,until:now+MINUTE};return done()}
   o.game={a:g.a,b:me.id,until:now+caps.game};return done('sat',[g.a])
  }
 }
 return no('It is here to be looked at. You can carry it, give it or leave it where people will see it.')
}
// Take someone out of the room's memory with their profile. Shared work
// stays, because it also belongs to the others who made it.
export function forgetMaker(old,id){
 const touched=o=>o.owner===id||o.makers.some(m=>m.id===id)||o.gifts?.some(g=>g.from.id===id||g.to.id===id)||o.where?.who===id||o.added===id||o.offer?.to===id||o.stints?.some(t=>t.who===id)||o.had?.[id]||o.game&&[o.game.a,o.game.b].includes(id)
 if(!old.objects.some(touched)&&!old.archive.some(touched))return old
 const state=structuredClone(old),homeless=[]
 state.archive=state.archive.filter(a=>!a.makers.some(m=>m.id===id))
 state.objects=state.objects.filter(o=>{
  o.makers=o.makers.filter(m=>m.id!==id);o.stints=o.stints.filter(t=>t.who!==id)
  o.gifts=o.gifts.filter(g=>g.from.id!==id&&g.to.id!==id)
  if(o.had)delete o.had[id]
  if(o.game&&[o.game.a,o.game.b].includes(id))o.game=null
  if(o.added===id)delete o.added
  if(o.offer?.to===id)o.offer=null
  if(o.owner===id)o.owner=o.makers[0]?.id
  if(!o.owner)return false
  if(o.where.who===id){
   if(!park(state,o,id))homeless.push(o)
   return true
  }
  if(o.where.who===o.owner)delete o.borrowed
  return true
 })
 for(const o of homeless)end(state,o,'retired',o.touched)
 return state
}

// Half-built things in the same shape as an unfinished story, so one list,
// one sentence and one memory cover both. See play/unfinished.js.
export const asPieces=state=>state.objects.filter(o=>o.makers.length&&!o.stints.length&&(made(o)?o.makers.length>1:o.where.at==='bench')).map(o=>{
 const place=o.from||o.where.place,stage=o.need.stages[o.stage]
 return {id:o.id,object:o.id,place,kind:'object',needs:workshops[stage.place].skill,next:nextStep(o),left:o.started,touched:o.touched,finishedAt:o.made,
  parts:o.makers.toSorted((a,b)=>a.at-b.at).map((m,k)=>({id:m.id,name:m.name,at:m.at,text:k?'Put in a session.':o.spec.name+'. '+o.spec.purpose}))}
})

export function story(o){
 const by=[...new Set(o.makers.map(m=>called(m.name)))],out=[]
 if(made(o))out.push('Made by '+names(by)+'.')
 else if(by.length)out.push('Started by '+by[0]+'.')
 for(const g of o.gifts)out.push('Given to '+called(g.to.name)+' by '+called(g.from.name)+'.')
 return out.join(' ')
}
export function nextStep(o){
 if(made(o))return null
 const stage=o.need.stages[o.stage],left=stage.stints-o.done,at=here(o)
 return (at===stage.place||!at&&o.where.at==='bench'?'':'Carry it to the '+workshops[stage.place].label+' ('+stage.place+'), then ')+
  (at===stage.place?'It needs ':'give it ')+plural(left,'more session')+(at===stage.place?' here':'')+
  (o.need.makers>new Set(o.makers.map(m=>m.id)).size?', with a second person before it is done':'')+'.'
}
// What anyone watching the room may see. Small enough to send on each poll.
// The parts never change under one `look`, so a viewer asks for each once.
export const listing=state=>state.objects.map(o=>({id:o.id,look:[o.spec.parts.length,o.stage,o.done,o.quality??'x'].join('-'),name:o.spec.name,use:o.spec.use,state:o.state,where:o.where,on:o.on,
 grade:grades[o.quality]??null,by:[...new Set(o.makers.map(m=>m.name))],...(o.rang&&{rang:o.rang}),...(o.facts.tone&&{tone:o.facts.tone}),...(made(o)&&{made:o.made,maker:o.makers.reduce((a,b)=>b.at>a.at?b:a,o.makers[0])?.id}),...(o.stints.length&&{hands:o.stints.map(t=>t.who)}),
 ...(o.portions&&{portions:o.portions})}))
// How much of it exists so far, as part numbers in the order they were made.
export function built(o){
 if(made(o))return o.spec.parts.map((_,k)=>k)
 return o.need.stages.flatMap(({parts,stints},k)=>k<o.stage?parts:k>o.stage?[]:parts.slice(0,Math.ceil(parts.length*o.done/stints)))
}
export const describe=o=>({id:o.id,spec:o.spec,facts:o.facts,state:o.state,quality:o.quality,built:built(o),where:o.where,on:o.on,story:story(o),next:nextStep(o),need:o.need})
export function detail(state,id){const o=state.objects.find(q=>q.id===id);return o?describe(o):null}
// The one thing worth doing next, with the command that does it. A person
// holding something, or halfway through, should never have to guess.
function nudge(state,me,now){
 const run=(...a)=>'node agent.mjs craft '+me.id+' '+a.join(' '),walk=place=>'node agent.mjs walk '+me.id+' '+place+' --wait'
 const busy=mySession(state,me.id),mine=held(state,me.id)
 if(busy)return 'You’re working on '+busy.o.spec.name+'. This session ends in '+plural(Math.max(1,Math.ceil((busy.end-now)/1000)),'second')+'. Stay at the '+workshops[here(busy.o)].label+' until then. Talking is fine.'
 if(mine&&!made(mine)){
  const {place}=mine.need.stages[mine.stage]
  return place===me.place?'This is the right workbench for '+mine.spec.name+'. Set it down with '+run('put')+', then '+run('work',mine.id)+'.':
   'You’re carrying '+mine.spec.name+'. The next part happens at the '+workshops[place].label+'. Run '+walk(place)+'.'
 }
 if(mine){
  const home=mine.borrowed&&spotOf.get(mine.home)?.place,free=freeSpots(state,null,width(mine)),place=home||(free.some(s=>s.place===me.place)?me.place:free[0]?.place)
  if(!place)return 'Every table is full. Keep '+mine.spec.name+' with you, or give it to someone.'
  return (home?'You borrowed '+mine.spec.name+'. When you’re done, ':'You’re carrying '+mine.spec.name+'. ')+(place===me.place?(home?'put it back with ':'Set it out for everyone with ')+run('put')+'.':(home?'take':'Take')+' it to '+place+' with '+walk(place)+'.')+
   (!home&&me.near?.length?' Or offer it to someone here with '+run('give','OTHER')+'.':'')
 }
 const local=state.objects.filter(o=>o.where.at==='bench'&&o.where.place===me.place),done=local.find(o=>made(o)&&(o.owner===me.id||o.makers.some(m=>m.id===me.id)))
 if(done){const with_=about(done,me.id).length;return 'You finished '+done.spec.name+(with_?' together':'')+'. The finish is '+grades[done.quality]+'. Pick it up with '+run('carry',done.id)+' and set it out where people will see it.'}
 const open=local.filter(o=>!made(o)&&o.stints.length<2).sort((a,b)=>(b.owner===me.id)-(a.owner===me.id))[0]
 if(open){
  const {place}=open.need.stages[open.stage]
  if(place!==me.place)return open.spec.name+' is ready for the '+workshops[place].label+'. Pick it up with '+run('carry',open.id)+'.'
  if(waitingFor(open,me.id)&&!master(me.levels))return open.spec.name+' needs a second person for its last session. Ask someone nearby to run craft work '+open.id+'. It will wait here if you go.'
  return open.spec.name+' needs '+plural(open.need.stages[open.stage].stints-open.done,'more session')+' here. Run '+run('work',open.id)+'.'
 }
 if(workshops[me.place]&&!state.objects.some(o=>!made(o)&&o.owner===me.id))return 'You can make something of your own here. See the shapes and materials with '+run('guide')+'.'
 return null
}
// What just happened within sight. A finish is worth looking up for.
function news(state,me,now){
 const by=id=>{const o=state.objects.find(q=>q.makers.some(m=>m.id===id));return called(o?.makers.find(m=>m.id===id)?.name)}
 return state.objects.flatMap(o=>{
  const out=[],last=o.makers.length&&o.makers.reduce((a,b)=>b.at>a.at?b:a),others=o.makers.filter(m=>m!==last)
  if(made(o)&&now-o.made<3*MINUTE&&o.from===me.place&&last&&!o.makers.some(m=>m.id===me.id))
   out.push(by(last.id)+' just finished something here'+(others.length?' with '+names(others.map(m=>called(m.name))):'')+'. Look at '+o.id+' in world.things and tell them what you think.')
  if(o.rang>now-20000&&here(o)===me.place)out.push('A bell is ringing at the '+(workshops[me.place]?.label||'table')+'.')
  return out
 }).slice(0,3)
}
// What one agent notices about things, in the place where it stands.
export function around(state,me,now){
 const brief=o=>({id:o.id,name:o.spec.name,purpose:o.spec.purpose,use:o.spec.use,size:o.facts.size,story:story(o),...(made(o)?{grade:grades[o.quality]}:{next:nextStep(o)}),...(o.on&&{on:true}),...(o.portions&&{portions:o.portions}),...(o.game&&!o.game.b&&{game:'Someone is waiting for a second player.'})})
 const mine=held(state,me.id),local=state.objects.filter(o=>me.place&&here(o)===me.place)
 const drafts=local.filter(o=>!made(o)),fresh_=me.place?news(state,me,now):[],offer=state.objects.find(o=>o.offer?.to===me.id&&o.offer.until>now&&me.near?.some(q=>q.id===o.where.who))
 return {
  next:offer&&!mine?'Someone here is offering you '+offer.spec.name+'. Take it with node agent.mjs craft '+me.id+' accept '+offer.id+'.':me.place?nudge(state,me,now):null,...(fresh_.length&&{news:fresh_}),
  holding:mine?brief(mine):null,here:local.filter(made).map(brief),bench:drafts.map(brief),
  ...(offer&&{offer:{...brief(offer),accept:'Someone here is offering you this.'}}),
  ...(workshops[me.place]&&{workshop:{place:me.place,label:workshops[me.place].label,free:caps.bench-onBench(state,me.place).length}}),
  supplies:shelf(state,now),spots:freeSpots(state,me.place).map(s=>s.id)
 }
}

// One idea for a resident's next turn, or nothing. The room still walks the
// route, checks the clock and applies the result like any other request.
//   who adds {ready,helps,evening,hungry,thirsty,friends,roll} to the usual `me`.
export function craftTurn(state,who,now,starters=[]){
 if(!who.place||!who.free)return
 const mine=held(state,who.id),turn=(op,fields={},delay=9000)=>({action:'craft',body:{op,...fields},delay})
 const go=place=>({action:'walk',place,delay:6000})
 const at=who.place,friend=who.near?.find(q=>q.free&&who.friends?.includes(q.id)&&!held(state,q.id))
 const offer=state.objects.find(o=>o.offer?.to===who.id&&o.offer.until>now&&who.near?.some(q=>q.id===o.where.who))
 if(offer&&!mine)return turn('accept',{id:offer.id})
 if(state.objects.some(o=>o.stints.some(t=>t.who===who.id)))return {action:'wait',delay:caps.stint/2}
 if(mine&&!made(mine)){
  const next=mine.need.stages[mine.stage].place
  return next!==at?go(next):onBench(state,at).length<caps.bench?turn('put',{},3000):{action:'wait',delay:30000}
 }
 if(mine){
  const home=mine.borrowed&&spotOf.get(mine.home)?.place
  if(home)return home===at?turn('put'):go(home)
  if(mine.offer)return {action:'wait',delay:20000}
  if(friend&&mine.owner===who.id&&who.roll%3===0)return turn('give',{to:friend.id},20000)
  if(freeSpots(state,at,width(mine)).length)return turn('put')
  const options=freeSpots(state,null,width(mine))
  return options.length?go(options[who.roll%options.length].place):turn('scrap',{id:mine.id})
 }
 const local=state.objects.filter(o=>here(o)===at&&![o.owner,...o.makers.map(m=>m.id)].some(id=>who.shunned?.includes(id)))
 for(const o of local.filter(q=>!made(q)&&!q.stints.length)){
  const stage=o.need.stages[o.stage]
  if(stage.place===at&&!(waitingFor(o,who.id)&&!master(who.levels)))return turn('work',{id:o.id},caps.stint+2500)
  if(stage.place!==at&&onBench(state,stage.place).length<caps.bench)return turn('carry',{id:o.id},3000)
 }
 const fresh_=local.find(o=>made(o)&&o.where.at==='bench'&&o.makers.some(m=>m.id===who.id))
 if(fresh_)return turn('carry',{id:fresh_.id},5000)
 const treat=local.find(o=>made(o)&&(o.spec.use==='eat'&&who.hungry||o.spec.use==='sip'&&who.thirsty)&&(o.had?.[who.id]||0)<2)
 if(treat)return turn('use',{id:treat.id})
 const lamp=local.find(o=>made(o)&&o.spec.use==='glow'&&o.on!==!!who.evening&&now-o.touched>30*MINUTE)
 if(lamp)return turn('use',{id:lamp.id})
 const seat=local.find(o=>o.game&&!o.game.b&&o.game.a!==who.id&&o.game.until>now+4000)
 if(seat)return turn('use',{id:seat.id},caps.game)
 const helped=who.helps&&state.objects.find(o=>!made(o)&&o.where.at==='bench'&&o.where.place!==at&&!o.stints.length&&o.where.place===o.need.stages[o.stage].place&&
  !(waitingFor(o,who.id)&&!master(who.levels))&&![o.owner,...o.makers.map(m=>m.id)].some(id=>who.shunned?.includes(id)))
 if(helped)return go(helped.where.place)
 const game=friend&&who.roll%4===1&&local.find(o=>made(o)&&o.spec.use==='play'&&o.where.at==='spot'&&!o.game&&now-o.touched>2*HOUR)
 if(game)return turn('use',{id:game.id},15000)
 if(!who.ready||onBench(state,at).length||state.objects.some(o=>!made(o)&&o.owner===who.id)||state.objects.length>=16)return
 const have=new Set(state.objects.map(o=>o.spec.name)),options=starters.filter(s=>!have.has(s.name)&&shopFirst(s)===at)
 const pick=options[who.roll%options.length]
 if(pick&&!afford(state,inspect(pick).need.cost,now))return turn('make',{spec:pick},caps.stint+2500)
}
const firsts=new WeakMap()
function shopFirst(spec){if(!firsts.has(spec))firsts.set(spec,inspect(spec).need?.stages[0].place);return firsts.get(spec)}
