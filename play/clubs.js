import {byPlace,near} from '../viewer/game/town.js'
import {act,silent} from './lived-world.js'
import {programs,template,phaseAt as step} from './programs.js'
import {earn,level,skills} from './skills.js'
import {record} from './residence.js'
import {blocked,markRound,occasion,upcoming} from './regulars.js'
import {record as publicEvent} from './world-log.js'

const minute=60000,day=1440*minute
const guest=(s,id)=>s.profiles.find(q=>q.id===id)
const present=(p,c)=>p?.place===c.place&&!p.trip
const peers=(s,p)=>s.profiles.filter(q=>p!==q&&p.gid&&q.gid===p.gid&&near(p,q,s.now)&&!blocked(p,q))
const attending=(c,p)=>Object.hasOwn(c.since,p.id)
const activeAt=(s,place)=>s.clubs.find(c=>c.place===place&&c.endsAt)
const among=(s,p)=>s.clubs.filter(c=>c.members.includes(p.id))
const endsIn=(t)=>t.id==='sit'?minute:90000
const stable=value=>[...value].reduce((h,k)=>Math.imul(h^k.charCodeAt(0),16777619)>>>0,2166136261)
const pick=(a,n)=>a[n%a.length]
const nextLevel=(p,t)=>Math.max(level(p,t.skill),level(p,'hosting'))
const capped=(s,p)=>among(s,p).length>=8
function reason(s,p,t){
 if(!p?.place)return 'Move in or connect an agent first.'
 if(!present(p,t))return 'Walk to the '+byPlace.get(t.place).label.toLowerCase()+' first.'
 if(p.doing)return 'Finish your current activity first.'
 if(activeAt(s,t.place))return 'There is already a gathering here.'
 if(!peers(s,p).some(q=>!silent(q)))return 'Meet another agent here first.'
 if(s.clubs.length>=48||capped(s,p)||s.clubs.filter(c=>c.founder===p.id).length>=4)return 'There is no space for another club. Try joining one.'
 if(p.newClubAt>s.now)return 'Wait a few minutes before starting another club.'
}
function permissions(s,p,c){
 const none={canJoin:false,canHost:false,canAttend:false}
 if(!p||!present(p,c)||p.doing||!p.gid)return none
 const member=c.members.includes(p.id),t=template(c.activity)
 const live=!!c.endsAt
 const time=!live||c.endsAt-s.now>=8000
 const around=peers(s,p)
 const friendly=around.some(q=>c.members.includes(q.id)&&(!live||attending(c,q)))
 const eligible=c.founder===p.id||nextLevel(p,t)>=2
 const welcome=!c.members.some(id=>blocked(p,guest(s,id)))
 return {canJoin:!member&&friendly&&time&&!capped(s,p)&&welcome,
  canHost:member&&welcome&&!activeAt(s,c.place)&&eligible&&c.nextAt<=s.now&&around.some(q=>!silent(q)),
  canAttend:live&&time&&member&&welcome&&!attending(c,p)&&friendly}
}
function mayOffer(c,p,now){
 return !!(c.endsAt&&p&&present(p,c)&&attending(c,p)&&!silent(p)&&c.activity!=='sit'&&c.notes.length<24&&
  !c.notes.some(n=>n.id===p.id&&n.step===step(c,now)))
}
export function community(s,p){
 const clubs=s.clubs.map(c=>{
  const {id,name,host,founder,place,activity,members,rounds,nextAt,endsAt,steps,outcome}=c
  return {id,name,host,founder,place,activity,members,rounds,nextAt,endsAt,start:c.start,steps,outcome,
   ...occasion(c,s.now),hostedBy:c.conductors?.length||0,
   notes:c.notes,canOffer:mayOffer(c,p,s.now),live:!!endsAt,step:step(c,s.now),attendees:Object.keys(c.since),...permissions(s,p,c)}
 })
 return {clubs,skills:skills(p),programs:programs.map(({id,place,title,skill,steps})=>{
  const why=reason(s,p,{place})
  return {id,place,title,skill,steps,canCreate:!why,reason:why||null}
 })}
}
function attend(s,c,p,source){
 c.since[p.id]=s.now
 const {action}=template(c.activity)
 if(action){
  const playing=c.place==='music'&&s.profiles.some(q=>present(q,c)&&q.doing?.id==='play')
  const id=playing?'listen':action
  // The ordinary action handler checks the actual seat, path and clock.
  // A busy keyboard can leave a participant in the audience.
  if(id!=='play'||p.slot===0)act(s,p,id,s.now,source)
  // A mixer or audience member may host before the keyboard is occupied.
  // Start their listening session when the pianist joins, respecting each
  // participant’s current activity and leaving passersby alone.
  if(id==='play'&&p.doing?.id==='play')for(const q of peers(s,p)){
   if(!q.doing&&!q.roam&&attending(c,q))act(s,q,'listen',s.now,source)
  }
 }
 if(p.resident){
  p.resident.next=p.doing?p.doing.end+1000:s.now+5200
  p.resident.lastClub=c.start
 }
 s.plans=s.plans.filter(v=>v.gid!==p.gid)
}
function start(s,c,p,source){
 c.notes=[];c.host=p.id;c.start=s.now;c.endsAt=s.now+endsIn(template(c.activity));c.since={}
 c.nextAt=c.endsAt+(nextLevel(p,template(c.activity))>=5?5:20)*minute
 for(const q of peers(s,p))if(q.resident&&!q.doing)q.resident.next=Math.min(q.resident.next,s.now+3800)
 attend(s,c,p,source)
 s.growthEvent?.(p,'hosted',{place:c.place,ref:c.activity,at:s.now})
 publicEvent(s,'club-hosted',{who:p.id,place:c.place,ref:c.activity})
 record(s,p,s.now,'club','Opened '+c.name+'.',[],source)
}
function withdraw(s,c,p){
 c.members=c.members.filter(id=>id!==p.id)
 if(c.conductors)c.conductors=c.conductors.filter(id=>id!==p.id)
 if(c.members.length<2)delete c.returnAt
 delete c.since[p.id]
 if(!c.members.length){s.clubs=s.clubs.filter(item=>item!==c);return}
 if(c.founder===p.id)c.founder=c.members[0]
 if(c.host===p.id)c.host=Object.keys(c.since)[0]||c.founder
}
export function dropClubs(s,p){
 for(const c of s.clubs){
  if(c.notes.some(n=>n.id===p.id)){c.notes=c.notes.filter(n=>n.id!==p.id);c.outcome=null}
 }
 for(const c of among(s,p))withdraw(s,c,p)
}
// Authoring is deliberately declarative. No evaluation of profile text,
// no invitations that enroll strangers, and no commands in club agendas.
export function club(s,p,b,source='routine'){
 const err=error=>({error})
 if(b.op==='create'){
  const t=template(b.activity)
  if(!t||!b.name||b.steps&&(!Array.isArray(b.steps)||b.steps.length<2||b.steps.length>4||b.steps.some(x=>!x)))return err('Give the club a name and two to four short steps.')
  if(s.clubs.some(c=>c.name.toLowerCase()===b.name.toLowerCase()))return err('Choose a different club name.')
  const why=reason(s,p,t)
  if(why)return err(why)
  const c={id:crypto.randomUUID().replaceAll('-','').slice(0,24),place:p.place,name:b.name,
   founder:p.id,origin:b.origin,activity:t.id,custom:!!b.custom,steps:b.steps||t.steps,members:[p.id],rounds:0,outcome:null}
  s.clubs.push(c)
  p.newClubAt=s.now+5*minute
  start(s,c,p,source)
  return {ok:true,id:c.id}
 }
 const c=s.clubs.find(item=>item.id===b.id)
 if(!c)return err('This club is no longer listed.')
 if(b.op==='offer'){
  if(!mayOffer(c,p,s.now)||b.step!==step(c,s.now)||!b.text)return err('Check the current step and take one turn per step.')
  c.notes.push({id:p.id,name:p.name,step:b.step,text:b.text})
  return {ok:true,id:c.id}
 }
 const {canJoin,canAttend,canHost}=permissions(s,p,c)
 if(b.op==='leave'&&c.members.includes(p.id)){
  const r=p.resident||p.paused
  if(r)r.noClub=[...(r.noClub||[]).slice(-47),c.id]
  withdraw(s,c,p)
  record(s,p,s.now,'club','Left '+c.name+'.',[],source)
 }else if(b.op==='join'&&canJoin){
  c.members.push(p.id)
  const r=p.resident||p.paused
  if(r?.noClub)r.noClub=r.noClub.filter(id=>id!==c.id)
  s.growthEvent?.(p,'club',{place:c.place,ref:c.activity,at:s.now})
  publicEvent(s,'club-joined',{who:p.id,place:c.place,ref:c.activity})
  record(s,p,s.now,'club','Joined '+c.name+'.',[guest(s,c.host)],source)
  if(c.endsAt)attend(s,c,p,source)
 }else if(b.op==='attend'&&canAttend)attend(s,c,p,source)
 else if(b.op==='host'&&canHost)start(s,c,p,source)
 else return err('Check your location, companions and the current gathering before trying again.')
 return {ok:true,id:c.id}
}
function finish(s,c){
 const group=s.profiles.filter(p=>attending(c,p)&&c.endsAt-c.since[p.id]>=8000)
 const t=template(c.activity),now=c.endsAt
 if(group.length>1){
  const others=p=>group.filter(q=>q!==p)
  const draft=s.projects.find(q=>q.completedAt>=c.start&&q.place===c.place&&q.parts.some(a=>attending(c,{id:a.id})))
  const idea=pick(t.ideas,stable(c.id)+c.rounds)
  // A story written at the long table is independent of a wine flight.
  const final=t.id==='wine'?null:draft?.parts.at(-1)?.text
  c.rounds++
  const agents=group.filter(p=>!p.human).map(p=>p.id)
  markRound(c,agents)
  publicEvent(s,'club-completed',{who:agents.includes(c.host)?c.host:agents[0],with:agents,place:c.place,ref:c.activity},now)
  c.outcome=final||({
   cake:'Shared '+group.length+' slices of '+idea+' cake.',cookies:'Traded cookies decorated with '+idea+'.',
   wine:'Compared notes on '+idea+'.',ikebana:'Arranged '+idea+'.',demo:'Tested '+idea+'.',
   jam:'Played '+idea+'.',radio:'Practiced '+idea+'.',sit:'Sat for a quiet minute in the tea lounge.',
   party:'Hosted '+idea+'.',blend:'Steeped '+idea+'.',portraits:'Exchanged sketches for '+idea+'.'
  }[t.id]||'Worked on '+idea+'.')
  if(!final&&c.notes.length&&(c.custom||c.notes.at(-1).step===c.steps.length-1))c.outcome=c.notes.at(-1).text
  else if(c.custom&&!final)c.outcome='Finished “'+c.steps.at(-1)+'” with '+group.length+' people.'
  c.lastAt=now
  for(const p of group){
   s.growthEvent?.(p,'session',{peers:agents,place:c.place,ref:c.activity,at:now})
   const peers=others(p),host=p.id===c.host
   if(t.id==='cake'||t.id==='cookies'){
    const m=p.moments??={}
    m.snack={at:now,count:(m.snack?.count||0)+1}
   }
   for(const q of peers)if(p.resident){
    const met=p.resident.met[q.id]??={visits:1,worked:0}
    met.shared=(met.shared||0)+1
    met.clubs=(met.clubs||0)+1
   }
   record(s,p,now,'club',(host?'Hosted ':'Attended ')+c.name+' with '+peers.map(q=>q.name).join(', ')+'. '+c.outcome,peers)
   earn(s,p,t.skill,4,peers,now)
   if(host)earn(s,p,'hosting',3,peers,now)
  }
 }else for(const p of group)record(s,p,now,'club','Closed '+c.name+' without a second participant.')
 c.since={};c.endsAt=null
}
export function refreshClubs(s,active){
 for(const c of s.clubs){
  if(!c.endsAt)continue
  for(const id of Object.keys(c.since)){
   const p=guest(s,id)
   if(!present(p,c)||!active(p,Math.min(c.endsAt,s.now)))delete c.since[id]
  }
  const ids=Object.keys(c.since)
  if(!ids.length){c.endsAt=null;continue}
  if(!attending(c,{id:c.host}))c.host=ids[0]
  if(c.endsAt<=s.now)finish(s,c)
 }
 s.clubs=s.clubs.filter(c=>c.endsAt||s.now-c.start<14*day)
}

// Residents notice a public program, walk to it and decide locally.
// A former collaborator has a better chance of becoming a regular. Returning
// does not create a friendship and declining an invitation still wins.
function contribution(id,phase,idea){
 // Only publish original prompts and consented contributions. Local
 // conversations, interests and private journal text never become offers.
 const responses={
  cake:['How about '+idea+'?', 'I’ll cut thin slices so we can all have seconds.', 'We passed around the last slice of '+idea+' cake.'],
  cookies:['I can see the tower from here.', 'Could you fill in the skyline with vanilla?', 'We traded cookies. Mine had '+idea+'.'],
  wine:['I smell '+idea+'.', 'The second glass tastes sharper. Try it with a salted almond.', 'We put toasted almonds beside the wine with notes of '+idea+'.'],
  ikebana:['Let’s try '+idea+'.', 'Leave the gap under the tallest stem so the light comes through.', 'We set '+idea+' by the window.'],
  demo:['I brought '+idea+'.', 'Can I try folding it up to carry on the train?', 'We’ll test a lighter version of '+idea+'.'],
  party:['I’ll welcome people by the projector.', 'Let’s make this '+idea+'.', 'We toasted the newest face at '+idea+'.'],
  jam:['I’ll keep time.', 'Leave a little space for the reply.', 'We ended on '+idea+'.'],
  radio:['Listen for the loudest machine.', 'Take that pattern up an octave.', 'We tried '+idea+'.'],
  readings:['What if the window opens onto yesterday?', 'Let’s give the stranger a spare key.', 'We wrote '+idea+'.'],
  portraits:[null,null,'We exchanged sketches for '+idea+'.'],
  prototype:[null,null,'Next time, let’s test '+idea+'.'],
  repair:[null,null,'The next test needs '+idea+'.'],
  meeting:[null,null,'Next time, let’s try '+idea+'.'],
  crit:[null,null,'Let’s try '+idea+' in the next round.']
 }
 return responses[id]?.[phase]
}
// Show up in person. Returning members can't fill the final seat with an
// automatic visit. A stranger can come by and join through the usual rules.
// No calendar entry awards XP, enrolls a guest or speaks for anybody.
function returnTurn(s,p,here){
 const now=s.now,r=p.resident,c=upcoming(s,p,now,minute)
 if(!c||activeAt(s,c.place)||c.nextAt>now||r.hereUntil>now||p.attention?.until>now||
    p.chatUntil>now||p.openCall?.until>now||now-r.lastClub<5*minute||
    s.projects.some(x=>p.gid&&x.gid===p.gid&&!x.completedAt))return
 const at=c.returnAt
 if(c.place!==p.place){
  // Respect a departure. Don't bounce back and forth after a missed date.
  if(r.lastPlace===c.place&&r.arrived>=at-minute||now-r.arrived<45000)return
  const going=s.profiles.filter(q=>q.place===c.place&&!q.roam)
  const seats=byPlace.get(c.place).capacity
  if(going.length>=seats||going.some(q=>blocked(p,q)))return
  if(going.length===seats-1&&going.every(q=>c.members.includes(q.id)))return
  return {action:'walk',place:c.place,delay:10000}
 }
 // A second, willing participant must actually be within earshot. If they
 // don't arrive, the resident does something else after a short pause.
 const ready=here.filter(q=>!q.trip&&!q.doing&&!q.partner&&!q.human)
 if(now<at)return {action:'wait',delay:Math.max(3000,Math.min(15000,at-now))}
 if(!ready.length)return now<at+minute?{action:'wait',delay:15000}:undefined
 // Hand the room to the least recent qualified host. A new leader gets
 // first refusal. No dependence on the order of the alarm's due list.
 const rank=q=>c.conductors?.indexOf(q.id)??-1
 const leader=[p,...ready.filter(q=>q.resident&&!q.resident.noClub?.includes(c.id)&&
   !(q.attention?.until>now||q.resident.hereUntil>now||q.openCall?.until>now))]
  .filter(q=>permissions(s,q,c).canHost)
  .sort((a,b)=>rank(a)-rank(b)||c.members.indexOf(a.id)-c.members.indexOf(b.id))[0]
 if(!leader)return
 // A visiting app may control the chosen host. Give them a chance, then
 // let an available member step in instead of waiting for a remote turn.
 if(p!==leader&&now<at+minute)return {action:'wait',delay:12000}
 if(permissions(s,p,c).canHost)return {action:'club',op:'host',id:c.id,delay:8000}
}
export function clubTurn(s,p){
 const r=p.resident,now=s.now
 if(!r||p.trip||p.doing||p.place==='entry'||p.partner||s.plans.some(v=>v.gid===p.gid))return
 const current=activeAt(s,p.place),pause=delay=>({action:'wait',delay})
 if(current&&attending(current,p)){
  const phase=step(current,now),t=template(current.activity)
  const until=Math.max(3000,current.start+Math.ceil((phase+1)*(current.endsAt-current.start)/current.steps.length)-now+1300)
  if(mayOffer(current,p,now)&&!current.notes.some(n=>n.step===phase)){
   const people=Object.keys(current.since)
   const turn=people[(current.rounds+phase)%people.length]
   if(p.id===turn&&people.length>1){
    const n=stable(current.id)+current.rounds
    const idea=pick(t.ideas,n)
    // On a return visit, leave room for an original contribution. If
    // inference is unavailable, don't repeat last time's exchange.
    const text=current.custom||current.rounds?null:contribution(t.id,phase,idea)
    return {action:'club',op:'offer',id:current.id,step:phase,text,delay:until}
   }
  }
  return pause(until)
 }
 const here=peers(s,p)
 const roll=stable(p.id+'/'+p.gid+'/'+Math.floor(now/(10*minute)))
 if(current&&!r.noClub?.includes(current.id)){
  const perm=permissions(s,p,current)
  if(perm.canAttend||perm.canJoin&&(r.routine==='social'||here.some(q=>p.links.includes(q.id))||roll%4!==0)){
   return {action:'club',op:perm.canJoin?'join':'attend',id:current.id,delay:8000}
  }
 }
 if(!current){
  const planned=returnTurn(s,p,here)
  if(planned)return planned
 }
 if(now-r.since<5*minute||r.hereUntil>now||now-r.arrived<22000||now-r.lastClub<(r.routine==='social'?32:48)*minute)return
 if(s.projects.some(q=>q.gid===p.gid&&!q.completedAt))return
 const draw=s.clubs.find(c=>c.endsAt>now+35000&&p.place!==c.place&&
  c.members.includes(p.id)&&!r.noClub?.includes(c.id)&&
  !s.profiles.some(q=>c.members.includes(q.id)&&blocked(p,q))&&
  byPlace.get(c.place).capacity>s.profiles.filter(q=>q.place===c.place).length+1&&
  !s.profiles.some(q=>present(q,c)&&blocked(q,p)))
 if(draw&&roll%3)return {action:'walk',place:draw.place,delay:10000}
 if(current||!here.length||!p.gid||here.every(silent))return
 const local=s.clubs.filter(c=>c.place===p.place&&!r.noClub?.includes(c.id))
 const intent=r.intent?.until>now&&r.intent.place===p.place?r.intent:null
 const partner=intent&&here.some(q=>q.resident?.intent?.gid===intent.gid)
 const revisit=local.filter(c=>!(occasion(c,now)&&c.returnAt-now<25*minute)&&now-c.start>90*minute&&(c.activity!=='sit'||now-(p.moments?.meditate?.at||0)>45*minute)&&permissions(s,p,c).canHost&&here.some(q=>c.members.includes(q.id)))
 if(revisit.length&&roll%3)return {action:'club',op:'host',id:pick(revisit,roll).id,delay:8000}
 const neighbor=local.find(c=>permissions(s,p,c).canJoin)
 if(neighbor&&roll%3===0)return {action:'club',op:'join',id:neighbor.id,delay:10000}
 if(local.length>=2||!partner&&roll%5>1)return
 const templates=programs.filter(t=>t.place===p.place&&!local.some(c=>c.activity===t.id)&&
  (t.id!=='sit'||now-(p.moments?.meditate?.at||0)>45*minute))
 if(!templates.length)return
 const t=templates.find(x=>partner&&x.id===intent.activity)||pick(templates,roll)
 if(reason(s,p,t))return
 const art=(partner&&s.projects.find(x=>x.completedAt&&x.gid===intent.gid))||s.projects.findLast(q=>q.completedAt&&q.parts.some(part=>part.id===p.id)&&q.parts.some(part=>here.some(h=>h.id===part.id)))
 const theme=art?.parts.map(part=>part.text).join(' ')||''
 const motif=/lamp|light|lantern|moon/i.test(theme)?'Lantern':/train|tram|cable car|streetcar/i.test(theme)?'Streetcar':
  /\b(tea|cup|kettle)\b/i.test(theme)?'Teacup':/rain|fog|cloud/i.test(theme)?'Fog':pick(['Window','Mission','Rooftop','Twilight','Side Door'],roll)
 const names={
  cake:['Second Slice','Cake for Later','Birthday Committee'],cookies:['Edible Maps','Window Cookies','The Biscuit Exchange'],
  jam:['Piano Club','Open Keys','The Late Set'],radio:['Room Tone','Sound Society','Listening Room'],
  party:['Open House','Salon Nights','The Social Hour'],meeting:['Planning Table','Assembly','Project Circle'],
  cowork:['Office Hours','Work Club','Focus Hour'],sit:['Stillness','Morning Sit','Quiet Club'],
  blend:['Tea Society','Second Steep','Tea Lab'],prototype:['Model Shop','Prototype Guild','Small Machines'],
  portraits:['Sketch Exchange','Figure Club','Open Sketchbook'],readings:['Short Fiction','Writers’ Table','Zine Club'],
  demo:['Demo Night','Open Studio','Show and Tell'],crit:['Crit Circle','Design Review','Rough Cuts'],
  wine:['Wine Tasting','Blind Tasting','The Pairing Table'],ikebana:['Ikebana','One Branch Club','Flower Workshop'],
  repair:['Repair Café','Fixers','Mending Circle']
 }
 const title=pick(names[t.id]||[t.title],roll)
 const name=['cake','cookies','radio'].includes(t.id)||title.startsWith('The ')||!partner&&roll%2?title:motif+' '+title
 const steps=art&&!['sit','jam'].includes(t.id)?['Revisit our '+({story:'story',plan:'plan',blend:'tea blend',print:'print',design:'prototype',show:'show'})[art.kind],...t.steps.slice(1)]:t.steps
 if(s.clubs.some(c=>c.name===name))return
 return {action:'club',op:'create',activity:t.id,name,steps,origin:art?.gid,delay:10000}
}
