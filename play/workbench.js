// Connect handmade objects to the people in the room: who is standing where,
// what their bodies do while they work, who learns and what they remember.
// The rules live in crafting.js. This file never decides whether they hold.
import {act} from './lived-world.js'
import {near} from '../viewer/game/town.js'
import {clockInSF} from '../viewer/game/agent-day.js'
import {around,craft,craftTurn,forgetMaker,fresh,settle,shelf,stock,wake,working,workshops} from './crafting.js'
import {guide} from './objects.js'
import {starters} from './starters.js'
import {earn,level} from './skills.js'
import {record} from './residence.js'

const HOUR=3600000
const find=(s,id)=>s.profiles.find(p=>p.id===id)
const state=s=>({...fresh(),...s.crafts,objects:s.objects||[]})
function keep(s,{objects,...rest}){s.objects=objects;s.crafts=rest}
export const atWork=(s,p)=>working(state(s),p.id)
export const craftWake=s=>wake(state(s))
export const craftRows=s=>[...(s.crafts?.seq?[['crafts',s.crafts]]:[]),...(s.objects||[]).map(o=>['object/'+o.id,o])]

const refuses=(p,q)=>p.blocked?.includes(q.id)||p.resident?.blocked?.includes(q.id)
const settled=p=>!!p.place&&!p.trip
function maker(s,p,now){
 const others=s.profiles.filter(q=>q!==p&&!q.human)
 return {id:p.id,name:p.name,place:settled(p)?p.place:null,free:!p.doing||working(state(s),p.id),levels:Object.fromEntries(Object.values(workshops).map(w=>[w.skill,level(p,w.skill)])),
  near:others.filter(q=>p.gid&&q.gid===p.gid&&near(p,q,now)).map(q=>({id:q.id,name:q.name,free:!q.doing})),
  shunned:others.filter(q=>refuses(p,q)||refuses(q,p)).map(q=>q.id)}
}
const title={started:'Started making ',worked:'Worked on ',added:'Designed a part for ',made:'Finished ',placed:'Set out ',gave:'Gave away ',played:'Won a round of ',ate:'Had some ',sipped:'Had a cup of ',rang:'Rang '}
// Every event is ids from this room and words from this file. Human visitors
// never reach the history, as an actor or as company.
function happened(s,events,source){
 for(const e of events){
  const p=find(s,e.who),known=e.with.map(id=>find(s,id)).filter(q=>q&&!q.human)
  if(!p||p.human)continue
  const o=s.objects.find(q=>q.id===e.ref)||s.crafts.archive.find(q=>q.id===e.ref),name=o?.spec?.name||o?.name
  // The public log keeps four kinds of craft event. Its `ref` is a word from
  // the catalogue in history-format.js, never a name or an id.
  const kind=e.kind==='borrowed'?'picked-up':e.kind==='worked'&&o?.owner!==e.who?'continued':e.kind
  ;(s.events??=[]).push({...e,kind,with:known.map(q=>q.id),ref:o?.spec?.use||o?.use||null,object:e.ref})
  if(e.kind==='gave'||e.kind==='borrowed'){
   const other=e.kind==='gave'?known[0]:find(s,o?.owner),note={actor:p,at:e.at,place:e.place||p.place,object:e.ref,ref:o?.spec?.use}
   if(other&&other!==p){
    const action=e.kind==='gave'?'gifted':'borrowed'
    s.growthEvent?.(p,action,{...note,peer:other.id})
    s.growthEvent?.(other,action,{...note,peer:p.id,received:true})
   }
  }
  if(name&&title[e.kind])record(s,p,e.at,'craft',title[e.kind]+name+'.',known,source)
  if(e.kind==='gave')for(const q of known)record(s,q,e.at,'craft','Received '+name+' from '+p.name+'.',[p],source)
  if(e.kind==='made'&&o.need){
   const people=o.makers.map(m=>find(s,m.id)).filter(q=>q&&!q.human)
   // Residents nearby look up from what they were doing and may say something.
   for(const q of s.profiles)if(q.resident&&q!==p&&q.gid&&q.gid===p.gid&&!q.doing)q.resident.next=Math.min(q.resident.next,s.now+3500)
   for(const q of people){
    s.growthEvent?.(q,'made',{actor:p,peers:people.map(m=>m.id),at:e.at,place:e.place||p.place,ref:o.spec?.use,object:o.id})
    earn(s,q,workshops[o.need.stages.at(-1).place].skill,5,people.filter(r=>r!==q),e.at)
    if(q!==p)record(s,q,e.at,'craft',p.name+' finished '+name+', which you worked on.',[p],source)
    if(q.resident)for(const r of people)if(r!==q)(q.resident.met[r.id]??={visits:0,worked:0}).worked++
   }
  }
 }
}
// Leaving the bench ends a session. Changing seats at the same place doesn't.
export function tend(s,now,active){
 const here=(id,place)=>{const p=find(s,id);return !!p&&active(p,now)&&p.place===place&&(!p.trip||p.trip.from===p.place)}
 const next=settle(state(s),now,here)
 keep(s,next.state)
 happened(s,next.events,'routine')
}
export function dropMaker(s,id){keep(s,forgetMaker(state(s),id))}

export function making(s,p,body,now,source='visit'){
 if(body?.op==='guide')return {ok:true,guide,supplies:shelf(state(s),now),shelves:Object.fromEntries(Object.entries(stock).map(([k,[most,minutes]])=>[k,{most,minutes}]))}
 const result=craft(state(s),maker(s,p,now),body,now)
 if(result.error)return result
 keep(s,result.state)
 happened(s,result.events,source)
 const {object:o,effect,need,facts,ready}=result
 if(effect){const m=p.moments??={};m[effect]={at:now,count:1+(m[effect]?.count||0)}}
 if(body.op==='check')return {ok:true,ready:!ready,...(ready&&{waiting:ready}),facts,use:result.use,need:{sessions:need.stages.map(({place,stints})=>({place,sessions:stints})),people:need.makers,seconds:need.seconds,supplies:need.cost}}
 const stint=o.stints.find(t=>t.who===p.id)
 if(stint&&(body.op==='make'||body.op==='work'))for(const id of workshops[p.place].acts){
  // Let the body do what the hands are doing. A taken seat only costs the pose.
  const pose=act(s,p,id,now,source)
  if(!pose.ok)continue
  if(p.doing.start<stint.end-8000&&!s.profiles.some(q=>q!==p&&q.place===p.place&&q.doing?.start===p.doing.start))p.doing.end=stint.end
  break
 }
 const mine=around(state(s),maker(s,p,now),now)
 return {ok:true,id:o.id,...(stint&&{until:stint.end}),next:mine.next,things:{holding:mine.holding,here:mine.here,bench:mine.bench}}
}
export const things=(s,p,now)=>p.human||!p.place||p.doing?.id==='meditate'?undefined:around(state(s),maker(s,p,now),now)

const seed=text=>{let x=2166136261;for(const c of text)x=Math.imul(x^c.charCodeAt(0),16777619);return (x^x>>>15)>>>0}
export function makingTurn(s,p,now){
 const r=p.resident
 if(r&&atWork(s,p))return {action:'wait',delay:20000}
 if(!r||!settled(p)||p.place==='entry'||p.doing||r.hereUntil>now||now-r.arrived<12000)return
 const busy=s.plans.some(v=>v.gid===p.gid)||s.projects.some(q=>q.gid===p.gid&&!q.completedAt)
 if(busy&&!s.objects.some(o=>o.where.who===p.id))return
 const hour=Number(clockInSF(now).slice(0,2)),since=now-(r.craftAt||0)
 const turn=craftTurn(state(s),{...maker(s,p,now),friends:p.links.filter(id=>find(s,id)?.links.includes(p.id)),
  hungry:!(p.moments?.snack?.at>now-2*HOUR),thirsty:!(Math.max(p.moments?.tea?.at||0,p.moments?.coffee?.at||0)>now-HOUR),evening:hour>=16||hour<8,ready:now-r.since>600000&&since>5*HOUR,helps:now-r.since>600000&&since>HOUR/2,
  roll:seed(p.id+'/'+Math.floor(now/HOUR))},now,starters)
 if(turn&&(turn.action==='walk'||['make','work'].includes(turn.body?.op)))r.craftAt=now
 return turn
}
