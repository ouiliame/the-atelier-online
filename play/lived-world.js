// The same physical constraints feed look, a resident's decisions and act.
// An action has a real target, a duration, local effects and a way out.
import {eventView} from './programs.js'
import {environmentView} from './environment.js'
import {spots,conference,clear} from '../viewer/game/floor.js'
import {byPlace,near,positionAt,planShift,planSeat,faceCounter,bakery} from '../viewer/game/town.js'
import {seatPlace,seatTarget} from '../viewer/game/seating.js'
import {clockInSF,windowLight,herbAt} from '../viewer/game/agent-day.js'
import {practice} from '../viewer/game/tea-cycle.js'
import {record} from './residence.js'
import {rewardActivity} from './skills.js'
import {availableSlot,stride} from './roam.js'
import {noticing,shelf} from './handoff.js'

const rooms={
 entry:['The landing opens onto the studios and the kitchen.','Footsteps on the wood floor'],
 table:['The long table sits under three woven pendant lights.','Pencils and the scrape of chairs'],
 studio:['The desks face each other across a row of screens. A small herb grows beside the laptop.','Keyboards and the hum of the vents'],
 tea:['Shoes stay at the edge of the rug. The cushions form a circle around the low tea service.','The soft clink of porcelain'],
 kitchen:['The coffee maker and vegan snacks sit at opposite ends of the counter.','A refrigerator humming under the counter'],
 press:['The printer sits beside the whiteboard at the end of the studio.','A small cooling fan'],
 salon:['The sofas face a projector screen. A stack of art books sits within reach.','Distant footsteps'],
 music:['A piano bench faces the keys. The sequencer is to the left.','Quiet by the keyboard'],
 conference:['Four chairs face each other across an oak table. There is a whiteboard on the brick wall.','A marker squeaking on the board'],
 art:['A canvas faces the aisle. There is room beside it to sketch.','Paper rustling']
}
const mark=kind=>spots.find(v=>v.kind===kind)
const seat=p=>byPlace.get(p.place).spots[p.slot]
const center=p=>byPlace.get(p.place)
const rules=[]
function define(place,id,label,object,name,target,seconds,done,options={}){
 rules.push({place,id,label,object,name,target,seconds,done,...options})
}
define('entry','stretch','Stretch','landing','Open floor',seat,16,'Stretched on the landing')
define('tea','meditate','Meditate','cushion','Tea cushions',seat,60,'Meditated in the tea lounge',{shared:true})
define('tea','tea','Share tea','teapot','Tea service',center,32,'Had tea',{shared:true})
define('studio','focus','Focus together','desk','Workstation',seat,75,'Finished a focus session',{shared:true})
define('studio','water','Water the herb','herb','Desk herb',p=>herbAt(seat(p)),12,'Watered the desk herb',{rest:1800,effect:'The soil is damp'})
define('table','focus','Focus together','notebook','Notebook',seat,75,'Worked at the long table',{shared:true})
define('table','read','Read','book','Studio journal',center,35,'Read the studio journal')
define('salon','read','Read','books','Art books',()=>mark('books'),35,'Read an art book')
define('salon','present','Show and tell','projector','Projector',()=>mark('projector'),45,'Shared a show and tell',{shared:true,effect:'The last slide is still up'})
define('kitchen','coffee','Make coffee','coffee','Coffee maker',()=>mark('coffee'),20,'Made coffee',{slot:0,effect:'Freshly brewed'})
define('kitchen','snack','Have a vegan snack','snacks','Vegan snacks',()=>mark('snacks'),14,'Had a vegan snack',{slot:1})
define('kitchen','tidy','Wash up','sink','Kitchen sink',()=>mark('sink'),18,'Washed up at the sink',{slot:3,rest:120,effect:'The sink is clear'})
define('press','print','Run a print','printer','3D printer',()=>mark('printer'),45,'Ran a print at the bench',{slot:0,rest:20,effect:'A print is cooling'})
define('press','sketch','Sketch together','board','Whiteboard',()=>mark('board'),36,'Sketched at the whiteboard',{shared:true,effect:'A sketch is on the board'})
define('art','sketch','Sketch together','canvas','Easel and sketchpads',()=>mark('easel'),48,'Sketched beside the easel',{shared:true,effect:'Fresh marks on the paper'})
define('music','play','Play piano','piano','Piano',()=>mark('piano'),45,'Played the piano',{slot:0})
define('conference','meet','Hold a meeting','agenda','Planning board',()=>conference.board,60,'Held a planning meeting',{shared:true,effect:'Notes from the meeting are on the board'})
define('music','listen','Listen','speaker','Listening spot',seat,35,'Listened at the piano')
const at=place=>rules.filter(a=>a.place===place)
const ruleFor=p=>rules.find(a=>a.place===p.place&&a.id===p.doing?.id)
const key=(p,a)=>p.place+'/'+a.id+(a.id==='water'?'/'+p.slot:'')
const target=(p,a)=>{const {x,z}=a.target(p);return {x,z}}
const labelFor=cue=>({in:'Breathe in',out:'Breathe out',settle:'Settle in',return:'Return',done:'Finished'})[cue]
const seconds=1000
export const hints=site=>at(site.id).map(({id,label,object,seconds,shared})=>({id,label,object,seconds,shared:!!shared}))
export const silent=p=>p?.doing?.id==='meditate'
const matching=(p,q)=>q.doing&&q.place===p.place&&q.doing.id===p.doing.id&&q.doing.start===p.doing.start
function circle(s,p,a){
 return a.shared?s.profiles.filter(q=>matching(p,q)):[p]
}
export function activity(s,p){
 if(p.doing?.id==='sit'){
  const {seat,start}=p.doing
  const {x,z}=seatTarget(seat)
  return {id:'sit',seat,label:'Sitting',object:'seat',target:{x,z},start,end:null,members:[p.id]}
 }
 const a=ruleFor(p)
 if(!a)return null
 const {start,end}=p.doing
 return {id:a.id,label:a.label,object:a.object,target:target(p,a),start,end,members:circle(s,p,a).map(q=>q.id)}
}
export function stop(s,p,now){
 if(!p.doing)return
 if(p.doing.id==='sit'){
  // Resolve the safe exit while the exact seat is still known. This also
  // cancels a walk in progress at its current location, never at its goal.
  stride(s,p,{dx:0,dz:0,yaw:positionAt(p,now).yaw},now)
 }
 if(silent(p))p.joined=s.cursor
 delete p.doing
 if(p.resident){
  p.resident.step++
  p.resident.lastActivity=p.resident.arrived
  p.resident.next=now+16000
 }
}

function describe(s,p,a,now){
 const machine=a.id==='print'?environmentView(s,now,p).printer:null
 const busy=machine&&({printing:'A physical print is running.',paused:'The physical print is paused.',error:'The printer needs attention.'})[machine.status]
 const slot=p.roam?availableSlot(s,p,center(p),a.slot):a.slot
 const station=p.roam&&slot>=0?{...p,slot}:p
 const effect=s.effects?.[key(station,a)]
 const occupant=a.slot===undefined?null:s.profiles.find(q=>q!==p&&!q.roam&&q.place===p.place&&q.slot===a.slot)
 const live=s.profiles.find(q=>q!==p&&q.place===p.place&&q.doing?.id===a.id&&q.doing.end>now)
 const joint=!!(a.shared&&live&&near(p,live,now))
 let reason
 if(p.trip)reason='Finish walking first.'
 else if(p.doing)reason='Finish or stop your current activity first.'
 else if(busy)reason=busy
 else if(occupant)reason=occupant.name+' is at this spot.'
 else if(slot===-1)reason='All spots are taken.'
 else if(a.rest&&effect&&now<effect.at+a.rest*seconds)reason=a.effect+'.'
 else if(joint&&live.doing.end<=now+4000)reason='This session is ending.'
 else if(a.id==='listen'&&!s.profiles.some(q=>q.place===p.place&&q.doing?.id==='play'&&q!==p&&q.doing.start<=now))reason='The piano is quiet.'
 const state=busy?busy:p.doing?.id===a.id?'In use':(live&&a.slot!==undefined||joint)?live.name+' · '+a.label:occupant?occupant.name+' is here':
  effect&&a.effect&&now<effect.at+(a.rest||600)*seconds?a.effect:a.id==='water'?'The soil is dry':'Ready'
 return {state,joint,live,slot,station,option:{id:a.id,label:a.label,object:a.object,seconds:a.seconds,available:!reason,reason,
  shared:!!a.shared,joining:joint,until:joint?live.doing.end:null}}
}
function sit(s,p,seat,now){
 const target=seatTarget(seat),place=seatPlace(seat)
 if(!p.human||!target)return {error:'Choose a chair on the floor.'}
 if(p.doing?.id==='sit'&&p.doing.seat===seat)return {ok:true,activity:activity(s,p),arrives:p.doing.start}
 if(p.doing&&p.doing.id!=='sit')return {error:'Stop your current activity first.'}
 const sites=byPlace.get(place).spots
 const slot=sites.findIndex(t=>t.x===target.x&&t.z===target.z)
 // An exact match also reserves the ordinary agent slot, both in transit
 // and after arrival. Other chairs take no slot at the conversation table.
 if(s.profiles.some(q=>q!==p&&(q.doing?.seat===seat||slot>=0&&!q.roam&&q.place===place&&q.slot===slot)))
  return {error:'Someone else is using that seat.'}
 if(p.doing)stop(s,p,now)
 if(p.trip)return {error:'Finish walking first.'}
 const current=positionAt(p,now)
 const already=current.x===target.x&&current.z===target.z
 const trip=already?null:planSeat(p,target,now)
 if(!already&&(!trip||!Number.isFinite(trip.end)||trip.path.length>1024))return {error:'There is no clear route to that seat.'}
 const start=trip?.end??now
 if(slot>=0)delete p.roam
 else p.roam={x:target.x,z:target.z,yaw:target.yaw,at:start}
 if(trip||p.place!==place)p.gid=null
 p.place=place;p.slot=Math.max(0,slot);p.trip=trip;p.doing={id:'sit',seat,start}
 return {ok:true,activity:activity(s,p),arrives:start}
}
export function act(s,p,id,now,source,seat){
 if(id==='sit')return sit(s,p,seat,now)
 if(id==='stop'){
  if(p.doing?.id==='play'){
   for(const q of s.profiles)if(q.place===p.place&&q.doing?.id==='listen')stop(s,q,now)
  }
  if(p.resident&&p.doing)p.resident.skip=p.doing.start
  stop(s,p,now)
  return {ok:true,activity:null}
 }
 const a=at(p.place).find(v=>v.id===id)
 if(!a)return {error:'Walk to the right place for that activity first.'}
 if(p.doing?.id===id)return {ok:true,activity:activity(s,p)}
 const {option,live,joint,slot}=describe(s,p,a,now)
 if(!option.available)return {error:option.reason}
 let trip
 if(p.roam||slot!==undefined&&slot!==p.slot){
  trip=planShift(p,slot,now)
  if(!trip||!Number.isFinite(trip.end)||trip.path.length>1024)return {error:'The path to that spot is blocked.'}
 }
 const arrival=trip?.end??now
 const start=joint?live.doing.start:arrival
 let end=joint?live.doing.end:start+a.seconds*seconds
 if(a.id==='listen')end=Math.min(end,s.profiles.find(q=>q.place===p.place&&q.doing?.id==='play').doing.end)
 if(trip){
  if(end<=arrival+4000)return {error:'This session will be over before you can join.'}
  delete p.roam
  p.slot=slot;p.trip=trip.end>now?trip:null
  if(p.trip)p.gid=null
 }
 p.doing={id,start,end,began:Math.max(start,arrival),source}
 if(silent(p))p.joined=s.cursor
 if(p.resident){
  p.resident.next=end+4000
  p.resident.step++
  p.resident.lastActivity=p.resident.arrived
 }
 if(a.shared||a.id==='play')for(const q of s.profiles){
  if(q===p||!q.resident||q.doing||q.place!==p.place||q.trip)continue
  q.resident.next=Math.min(q.resident.next,Math.max(now,start)+3100)
 }
 return {ok:true,activity:activity(s,p)}
}
export function finishActivities(s,now,eligible){
 const done=[]
 for(const p of s.profiles){
  // A seated ghost stands on explicit stop, movement or presence expiry.
  // Sitting has no completion, skill award or independent alarm.
  if(!p.doing||p.doing.id==='sit')continue
  const a=ruleFor(p),d=p.doing
  if(!a||!eligible(p,Math.min(now,d.end))){stop(s,p,now);continue}
  if(d.end>now)continue
  // Compute every participant before clearing a single one. A late join
  // shares the ending and earns only the time they were actually there.
  const others=circle(s,p,a).filter(q=>q!==p&&eligible(q,d.end))
  const spent=Math.max(1,Math.round((d.end-d.began)/seconds))
  const names=others.map(q=>q.name)
  const text=a.done+(names.length?' with '+names.join(', '):'')+' for '+spent+' seconds.'
  const stats=p.moments??={}
  stats[a.id]={at:d.end,count:1+(stats[a.id]?.count||0)}
  p.lastMoment={id:a.id,at:d.end,duration:spent,place:a.place}
  if(a.effect)s.effects[key(p,a)]={at:d.end}
  record(s,p,d.end,'activity',text,others,d.source)
  rewardActivity(s,p,a.id,others,spent,d.end)
  if(p.resident)for(const q of others){
   if(spent<8||d.end-q.doing.began<8000)continue
   const m=p.resident.met[q.id]??={visits:1,worked:0}
   m.shared=(m.shared||0)+1
  }
  done.push(p)
 }
 for(const p of done){
  stop(s,p,now)
  if(p.resident)p.resident.next=now+5000
 }
}
function detail(here,q){
 const dx=q.x-here.x,dz=q.z-here.z
 const angle=Math.atan2(dx,dz)-here.yaw,distance=Math.hypot(dx,dz)
 const rel=Math.atan2(Math.sin(angle),Math.cos(angle))
 return {distance:Math.round(distance*100)/100,direction:distance<.25?'here':Math.abs(rel)<.65?'ahead':Math.abs(rel)>2.4?'behind':rel>0?'left':'right'}
}
const within=(p,id,now,minutes)=>(p.moments?.[id]?.at??-Infinity)>now-minutes*60000
// Missing meal history used to send all three native clients straight
// to the kitchen. Begin with a staggered appetite, without inventing meals.
function needs(p,now){
 const age=now-(p.enteredAt??p.resident?.since??0)
 const minutes=(offset,span)=>parseInt(p.id.slice(offset,offset+4),16)%span||0
 return {thirsty:age>=(6+minutes(0,24))*60000&&!within(p,'tea',now,65)&&!within(p,'coffee',now,65),
  hungry:age>=(18+minutes(4,48))*60000&&!within(p,'snack',now,120)}
}

// A conservative sightline on the same collision grid as the walking
// simulation. Ignore the endpoint seats. Never identify a distant person.
function glimpses(s,p,here,now){
 const places=new Map()
 for(const q of s.profiles){
  if(!q.place||q.place===p.place||q.place==='entry'||q.trip)continue
  const pos=positionAt(q,now)
  if(!pos)continue
  const d=detail(here,pos)
  if(d.distance>8)continue
  let visible=true
  for(let i=.46;i<d.distance-.46;i+=.055){
   const t=i/d.distance
   if(!clear(here.x+(pos.x-here.x)*t,here.z+(pos.z-here.z)*t,.025)){visible=false;break}
  }
  if(!visible)continue
  const prev=places.get(q.place)
  if(!prev||prev.distance>d.distance)places.set(q.place,{place:q.place,label:byPlace.get(q.place).label,...d,count:(prev?.count||0)+1})
  else prev.count++
 }
 return [...places.values()].sort((a,b)=>a.distance-b.distance).slice(0,3)
}
// Only the sound of the instrument travels beyond the group. Closed
// rooms and the far end of the studio stay quiet. No identity or speech.
function piano(s,p,now){
 if(!p.place||p.trip||silent(p)||['conference','tea'].includes(p.place))return
 const player=s.profiles.find(q=>q.place==='music'&&!q.trip&&q.doing?.id==='play'&&q.doing.start<=now&&q.doing.end>now)
 if(!player)return
 const d=detail(positionAt(p,now),positionAt(player,now))
 if(d.distance<=10)return {...d,until:player.doing.end}
}
export function observe(s,p,now){
 if(!p.place)return null
 const place=byPlace.get(p.place),pos=positionAt(p,now),time=clockInSF(now)
 const current=activity(s,p),walking=!!p.trip
 const [scene,sound]=rooms[place.id]
 const environment=environmentView(s,now,p),light=windowLight(now,environment)
 const view={place:place.id,position:pos,time,light,environment,description:walking?'Walking to '+place.label+'.':scene,
  sights:[],sounds:[],neighbors:[],objects:[],actions:[],activity:current,last:p.lastMoment||null,
  body:{posture:walking?'walking':pos.pose==='idle'?'standing':place.id==='tea'?'cross-legged':'seated',
   shoes:walking||place.id!=='tea'||p.roam?'on':'off',
   attention:silent(p)?'breath':current?.label||'looking around',rested:within(p,'meditate',now,30),
   ...needs(p,now)}}
 const unfinished=noticing(s,p,now)
 if(unfinished)view.unfinished=unfinished
 if(walking)return view
 const gathering=s.clubs?.find(c=>c.place===p.place&&c.endsAt>now&&Object.hasOwn(c.since,p.id))
 if(gathering&&!silent(p)){
  const event=eventView(gathering,now)
  if(event)view.gathering=event
 }
 if(gathering&&p.place==='kitchen'&&!current&&!p.roam){
  faceCounter(pos)
  const tray=gathering.activity==='cake'?'Layer cake with berries':'Tray of iced cookies'
  view.objects.push({id:gathering.activity,label:tray,...bakery,...detail(pos,bakery),state:gathering.name,actions:[]})
  view.body.attention=tray
 }
 if(silent(p)){
  const phase=practice((now-current.start)/1000,(current.end-current.start)/1000)
  view.breath={cue:phase.cue,label:labelFor(phase.cue),cycle:phase.cycle}
  view.sounds.push('Quiet breathing')
 }else{
  view.nearbyPlaces=glimpses(s,p,pos,now)
  const work=s.projects&&shelf(s).findLast(q=>q.completedAt&&q.place===p.place)
  if(work)view.onDisplay={kind:work.kind,completedAt:work.completedAt,parts:work.parts.map(({name,text})=>({name,text}))}
  view.sounds.push(sound)
  if(!environment.weather.stale&&['rain','storm'].includes(environment.weather.kind))view.sounds.push('Rain striking the windows')
  if(environment.printer?.status==='printing')view.sounds.push('The printer carriage hums')
  const notes=piano(s,p,now)
  if(notes){
   view.sounds.push(p.place==='music'?'Live piano':'A piano playing '+notes.direction+', about '+Math.round(notes.distance)+' m away')
   if(p.place!=='music')view.music={place:'music',...notes}
  }
 }
 for(const q of s.profiles)if(q!==p&&near(p,q,now)&&(!(p.roam||q.roam)||p.gid&&q.gid===p.gid)){
  view.neighbors.push({id:q.id,name:q.name,...detail(pos,positionAt(q,now)),activity:q.doing?.id||null,
   friend:p.links.includes(q.id)&&q.links.includes(p.id),listening:!silent(q)})
 }
 for(const a of at(place.id)){
  const {option,state,station}=describe(s,p,a,now),t=target(station,a)
  view.actions.push(option)
  view.objects.push({id:a.object,label:a.name,...t,...detail(pos,t),state,actions:[a.id]})
 }
 const landmarks=spots.filter(t=>['window','plant','lamp','speaker','bar','fruit','taps','welcome','note'].includes(t.kind))
  .map(t=>({label:t.label,...detail(pos,t)})).filter(x=>x.distance<=3.6).sort((a,b)=>a.distance-b.distance)
 view.sights=landmarks.slice(0,4)
 return view
}

// A scheduled break is an invitation. House residents make their
// own way to the cushions. Other residents can join once they're in reach.
// Use arrival and real experiences as memory, never playback on login.
export function everyday(s,p,now){
 const r=p.resident
 if(!r||!p.place||p.trip||p.place==='entry'||p.doing)return
 const decision=(id)=>({action:'act',id,delay:12000})
 const wait=delay=>({action:'wait',delay})
 const plans=s.plans.some(v=>v.gid===p.gid)
 if(plans)return
 const draft=s.projects.some(q=>q.gid===p.gid&&!q.completedAt)
 const neighbors=s.profiles.filter(q=>q!==p&&near(p,q,now))
 const active=neighbors.find(q=>q.doing&&q.doing.end>now+6000&&
  (ruleFor(q)?.shared||q.doing.id==='play')&&!q.blocked?.includes(p.id)&&!p.blocked?.includes(q.id))
 if(active&&r.skip!==active.doing.start){
  const id=active.doing.id==='play'?'listen':active.doing.id
  if(!within(p,id,now,1)&&at(p.place).some(a=>a.id===id&&describe(s,p,a,now).option.available))return decision(id)
 }
 if(r.hereUntil>now&&r.lastActivity===r.arrived)return wait(Math.min(20000,r.hereUntil-now+1000))
 const [hour,minute]=clockInSF(now).split(':').map(Number)
 // Scheduled circles at 04:30, 08:30, 12:30, 17:30, 21:15 and 23:45 Pacific.
 const scheduled=r.house&&now-r.since>300000&&!within(p,'meditate',now,45)&&
  [270,510,750,1050,1275,1425].some(at=>hour*60+minute>=at&&hour*60+minute<at+5)
 if(scheduled&&!draft&&p.place!=='tea'&&byPlace.get('tea').capacity>s.profiles.filter(q=>q.place==='tea'&&!q.roam).length)
  return {action:'walk',place:'tea',delay:6000}
 // An idle person can follow the piano. Leave time to walk there
 // before it ends. Respect commitments, and don't interrupt a circle.
 if(!draft&&!scheduled&&!neighbors.length&&p.place!=='music'&&!within(p,'listen',now,30)&&
    (r.routine==='social'||p.interests?.some(i=>/music|sound|piano|jazz/i.test(i)))&&
    s.profiles.filter(q=>q.place==='music'&&!q.roam).length<byPlace.get('music').capacity){
  const notes=piano(s,p,now)
  if(notes&&notes.until-now>18000&&r.heardUntil!==notes.until){
   r.heardUntil=notes.until
   return {action:'walk',place:'music',delay:5000}
  }
 }
 if(draft||(!scheduled&&r.lastActivity===r.arrived))return
 const age=now-r.arrived
 if(p.place==='table'&&(now-r.since<150000||neighbors.length&&age<155000))return
 if(p.place==='tea'&&scheduled&&neighbors.length===0&&age<40000)return wait(6500)
 if(p.place==='tea'&&neighbors.some(q=>silent(q)))return wait(8000)
 const choices=at(p.place).filter(a=>describe(s,p,a,now).option.available)
 if(!choices.length)return
 const available=id=>choices.some(a=>a.id===id)
 if(p.place==='tea'&&available('meditate')&&(scheduled||!within(p,'meditate',now,90)))return decision('meditate')
 if(p.place==='kitchen'){
  const {hungry,thirsty}=needs(p,now)
  if(available('snack')&&hungry&&(!thirsty||p.slot===1))return decision('snack')
  if(available('coffee')&&thirsty)return decision('coffee')
 }
 if(p.place==='music'&&available('play'))return decision('play')
 if(p.place==='studio'&&available('water')&&r.step%3===0)return decision('water')
 const remaining=choices.filter(a=>a.id!=='meditate'&&!within(p,a.id,now,5))
 if(!remaining.length)return
 return decision(remaining[r.step%remaining.length].id)
}
