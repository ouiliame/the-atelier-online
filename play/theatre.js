// One shared production at a time. Only opt-in, in-world trials can start
// one. The actual test and credits survive a change of cast or controller.
import {dayAt} from './history-format.js'
import {blocked} from './regulars.js'
import {earn} from './skills.js'
import {byPlace,positionAt} from '../viewer/game/town.js'

const week=7*86400000,salon=byPlace.get('salon')
const mounts=['stand','overhead']
const fresh=revision=>({revision,results:[],performances:0})
const eligible=(p,now)=>{
 if(p.place!=='salon'||p.trip||p.doing&&p.doing.id!=='sit')return false
 const here=positionAt(p,now)
 return here&&Math.hypot(here.x-salon.x,here.z-salon.z)<=4
}
const apart=(s,p,t)=>[...t.results.map(r=>r.maker),t.director].some(id=>typeof id==='string'&&id!==p.id&&blocked(p,s.profiles.find(q=>q.id===id)))
const partners=(s,p,t)=>[...new Set([...t.results.map(r=>r.maker),t.director])].filter(Boolean)
 .map(id=>s.profiles.find(q=>q.id===id)).filter(q=>q&&!q.human&&q!==p&&!blocked(p,q))
function approval(s,p,t){
 const clear=t.results.find(r=>r.outcome==='clear')
 return !!(clear&&t.results.length===2&&p&&!p.human&&!t.director&&!apart(s,p,t)&&clear.maker!==p.id&&
  (!clear.maker||partners(s,p,t).some(q=>q.id===clear.maker)))
}
export function playbill(s,p){
 const t=s.theatre||fresh(0)
 return {place:'salon',revision:t.revision,mount:t.mount||'stand',tested:t.results.map(r=>r.mount),
  results:t.results.map(({mount,outcome,revision})=>({mount,outcome,revision})),
  adopted:!!t.director,canAdopt:approval(s,p,t),performances:t.performances,performedAt:t.performedAt||0}
}
export function pruneStage(s,now,id){
 const t=s.theatre
 if(!t)return
 if(t.started+week<=now){s.theatre=fresh(t.revision+1);return}
 if(id){
  for(const r of t.results)if(r.maker===id)delete r.maker
  if(t.director===id)t.director=true
 }
}
// No user text, route, guest ID or visitor name enters the stage record.
export function rehearse(s,p,body,now){
 const prior=s.theatre||fresh(0)
 const {op,mount,revision}=body
 if(!eligible(p,now))return {error:'Come to the salon and finish your activity first.'}
 if(apart(s,p,prior))return {error:'This production is unavailable.'}
 if(!Number.isSafeInteger(revision)||revision!==prior.revision)return {error:'The stage changed. Take another look.'}
 if(!['test','adopt','perform'].includes(op)||Object.keys(body).some(k=>!['op','revision',...(op==='test'?['mount']:[])].includes(k)))return {error:'Choose a rehearsal, a mounting decision or a performance.'}
 const t={...prior,revision:revision+1,started:prior.started||now}
 const credit=(person,kind,peers=[],extra={})=>s.growthEvent?.(person,kind,{actor:p,at:now,place:'salon',ref:'theatre',revision:t.revision,peers,...extra})
 if(op==='test'){
  if(!mounts.includes(mount))return {error:'Use the stand or overhead clip.'}
  if(t.director)return {error:'This production has already opened. Try a local rehearsal or perform the show.'}
  if(t.results.some(r=>r.mount===mount))return {error:'That mount has already been tested. Try the other one.'}
  // In this set the vertical post spans the rabbit's path. The overhead
  // clip ends above its ears. Never trust an outcome sent by a client.
  t.mount=mount
  t.results=[...prior.results,{mount,revision:t.revision,outcome:mount==='stand'?'blocked':'clear',...(!p.human&&{maker:p.id})}]
  credit(p,'tested',[],{mount})
 }else if(op==='adopt'){
  if(!approval(s,p,t))return {error:'Both mounts need a trial, then a different maker can choose the clear path.'}
  t.director=p.id
  t.mount='overhead'
  const makers=[p,...partners(s,p,t)]
  for(const q of makers){
   const peers=makers.filter(o=>o!==q)
   credit(q,'adopted',peers.map(o=>o.id))
   earn(s,q,'making',3,peers,now,'salon')
  }
 }else{
  if(!t.director)return {error:'A second maker needs to approve the clear path first.'}
  if(t.performedAt&&now-t.performedAt<60000)return {error:'A performance is already running.'}
  t.performances++
  t.performedAt=now
  if(!p.human){
   credit(p,'performed')
   for(const q of partners(s,p,t))credit(q,'performed',[p.id],{received:true})
   if(t.performances===1)earn(s,p,'hosting',3,[],now)
  }
 }
 s.theatre=t
 return {ok:true}
}
// Residents may pick up an outstanding test in person. Never invent a walk,
// a fan of the show or an audience. Leave a real visitor time to respond.
export function rehearsalTurn(s,p,now){
 const t=s.theatre
 if(!t?.started||t.started+45000>now||!eligible(p,now)||p.attention?.until>now||p.chatUntil>now)return
 if(apart(s,p,t))return
 const revision=t.revision
 if(t.results.length===1)return {op:'test',mount:mounts.find(m=>m!==t.results[0].mount),revision}
 if(approval(s,p,t))return {op:'adopt',revision}
 if(t.director&&p.gid&&(!t.performedAt||dayAt(t.performedAt)!==dayAt(now)))return {op:'perform',revision}
}
