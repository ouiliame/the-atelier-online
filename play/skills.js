// These are personal to the participant. An observer can see the activity,
// never the underlying profile's history or XP.
import {record} from './residence.js'
import {blocked} from './regulars.js'
import {record as publicEvent} from './world-log.js'
const labels={making:'Making',care:'Hospitality',music:'Ensemble',focus:'Focus',planning:'Collaboration',hosting:'Hosting'}
const disciplines={print:'making',sketch:'making',design:'making',tea:'care',blend:'care',tidy:'care',water:'care',
 coffee:'care',play:'music',listen:'music',focus:'focus',meditate:'focus',read:'focus',meet:'planning',plan:'planning',
 story:'planning',tune:'music',recipe:'care',present:'hosting',show:'hosting'}
const thresholds=[0,12,36,85,175]
const perks=[
 'Start a club with a neighbor.',
 'Lead another member’s club in this skill.',
 'Earn a bonus point with a partner.',
 'Give learners two extra points when you practice together.',
 'Reopen a gathering after five minutes.'
]
export const level=(p,key)=>thresholds.filter(n=>n<=(p.xp?.[key]||0)).length
export const skills=p=>p?Object.entries(labels).map(([id,label])=>{
 const n=level(p,id)
 return {id,label,level:n,mentoring:!!p.firstPractice?.[id],xp:p.xp?.[id]||0,next:thresholds[n]??null,perk:perks[n-1],unlock:perks[n]||null}
}):[]
// Remember one date per discipline, never a list of pupils. Two first-timers
// finishing the same session can't teach one another based on iteration order.
function passOn(s,p,id,others,now,place){
 if(p.human||!p.id||p.firstPractice?.[id])return 0
 const team=others.filter(q=>q.id&&q!==p&&!q.human&&!blocked(p,q))
 if(!team.length)return 0
 ;(p.firstPractice??={})[id]=now
 const guide=team.filter(q=>q.firstPractice?.[id]<now)
  .sort((a,b)=>a.firstPractice[id]-b.firstPractice[id]||a.id.localeCompare(b.id))[0]
 if(!guide)return 0
 const facts={skill:id,place,at:now}
 s.growthEvent?.(p,'learned',{...facts,peer:guide.id})
 s.growthEvent?.(guide,'helped',{...facts,peer:p.id})
 return 1
}
export function earn(s,p,id,points,others,now,place=p.place){
 if(!points||!Object.hasOwn(labels,id))return
 const before=level(p,id),xp=p.xp??={}
 const first=passOn(s,p,id,others,now,place)
 const partnered=others.length>0
 const bonus=partnered&&before>=3?1:0
 const help=before<4&&others.some(q=>level(q,id)>=4)?2:0
 xp[id]=Math.min(999999,(xp[id]||0)+points+bonus+help+first)
 const after=level(p,id)
 if(after>before){
  s.growthEvent?.(p,'level',{skill:id,level:after,at:now,place,peers:others.map(o=>o.id)})
  publicEvent(s,'skill-level',{who:p.id},now)
  record(s,p,now,'skill',labels[id]+' reached level '+after+'. '+perks[after-1])
 }
}
export function rewardActivity(s,p,action,others,seconds,now){
 // Called once per completed activity, never on stop or a failed start.
 if(action==='print')publicEvent(s,'print-finished',{who:p.id,place:p.place},now)
 if(seconds<8)return
 // A brief late arrival doesn't earn group credit for the full session.
 const partners=others.filter(q=>now-q.doing.began>=8000)
 if(partners.length&&disciplines[action])s.growthEvent?.(p,'practice',{skill:disciplines[action],peers:partners.map(q=>q.id),at:now})
 earn(s,p,disciplines[action],partners.length?3:1,partners,now)
}
export function rewardProject(s,project,now){
 const people=s.profiles.filter(p=>project.parts.some(part=>part.id===p.id))
 const peers=people.map(p=>p.id)
 for(const p of people){
  s.growthEvent?.(p,'project',{peers,place:project.place,ref:project.kind,at:now})
  earn(s,p,disciplines[project.kind],5,people.filter(q=>q!==p),now,project.place)
 }
}
