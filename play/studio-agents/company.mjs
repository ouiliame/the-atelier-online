// Each visitor starts with a different reason to come. They share a calendar,
// never a view of each other's private observations or decisions.
import {cue,safe,screened} from './conversation.mjs'
export {cue,safe}
import {template} from '../programs.js'
import {tempo,lastExchange} from './tempo.mjs'
import {workshop,workshopDestination} from './workshop.mjs'
import {known,peerName} from './cast.mjs'
export {company} from './cast.mjs'
import {reunion,scene} from './encounters.mjs'
import {invitationOptions} from './invitations.mjs'

// Pairs split and cross paths. A suggestion is just a destination. Occupancy,
// invitations, work in progress and each visitor's own plans take priority.
const circuit=['art','music','kitchen','press','table','salon','tea','studio','conference']
const featured={art:'ikebana',music:'jam',kitchen:'cookies',salon:'demo',table:'wine',tea:'blend',studio:'cowork',press:'prototype',conference:'crit'}
export const self=s=>s.profiles.find(p=>p.id===s.me)
const attending=s=>s.clubs.find(c=>c.live&&c.attendees.includes(s.me))
// Derive a visit from actual room observations. An explicit invitation,
// a shared build waiting for a move, or an available task can still be
// taken now. Only a spontaneous departure waits for the visit to wind down.
export function readyToMove(s,card,m){
 const me=self(s),now=s.now
 if(s.world.attention?.until>now||me.walking||me.trip||s.world.activity||attending(s))return false
 const peers=s.profiles.filter(p=>p!==me&&p.online&&p.gid&&p.gid===me.gid&&s.nearby.includes(p.id))
 const friend=s.world.neighbors.some(q=>q.friend&&q.listening&&s.nearby.includes(q.id))
 const end=tempo({id:me.id,arrival:m.since,place:me.place,now,friend,common:card.home===me.place,
  needs:s.world.needs,curious:!!m.next&&m.next!==me.place,activity:s.world.last,
  clubAt:m.clubAt,spoken:lastExchange(s.messages,me,peers,now)?.at})
 const pause=peers.length?(friend?210000:150000):90000
 return now>=Math.max(end,m.since+pause)
}
const current=(s,card)=>s.nearby.filter(id=>known(s,card,id))
const one=(list,index)=>list.length?list[Math.abs(index)%list.length]:null
export function destinations(s,card,m){
 const here=self(s).place
 const space=circuit.filter(id=>id!==here&&s.profiles.filter(p=>p.online&&p.place===id).length<s.places.find(p=>p.id===id)?.capacity)
 const phase=m.visits||0
 const hobby=one(circuit,Math.floor(card.index/2)+phase*(card.index%2?3:5))
 const events=s.clubs.filter(c=>c.live&&c.endsAt-s.now>35000).map(c=>c.place)
 const meet=space.filter(id=>s.profiles.some(p=>p.online&&p.place===id&&known(s,card,p.id)))
 const popular=space.filter(id=>s.profiles.some(p=>p.place===id&&p.online))
 // A maker carries an idea from the press to the next show. The others
 // have time to catch the end of a session before moving on.
 const show=phase===1&&[0,3,6].includes(card.index)?'salon':null
 const homeEvent=s.clubs.find(c=>c.place===card.home&&c.founder===s.me&&!c.live&&c.nextAt<=s.now)
 // Needs can break a tie between outings. Respect a planned collaboration,
 // never interrupt a club, and avoid sending the whole floor for snacks.
 const needs=s.world?.needs
 const preferred=needs&&phase>0?(needs.hunger>=70?'kitchen':
  needs.social<35?one(popular,card.index+phase):
  needs.creative<35?one(['art','music','press'],card.index+phase):
  needs.productive<35?one(['table','studio','conference'],card.index+phase):null):null
 const returning=homeEvent&&phase%2===0?homeEvent.place:null
 return [...new Set([workshopDestination(s,card),!phase&&card.home,show,returning,reunion(s,card,m,space),m.next,preferred,
  phase%3===2&&one(events,card.index+phase),one(meet.filter(id=>s.profiles.filter(p=>p.online&&p.place===id).length===1),card.index),
  hobby,one(popular,card.index+phase),...space].filter(x=>space.includes(x)))]
}
export function local(s,card,m){
 const me=self(s),here=me.place,club=attending(s),kind=club&&template(club.activity),companions=current(s,card)
 const others=companions.map(id=>peerName(s,card,id)).filter(Boolean)
 const project=me.gid&&s.projects.find(p=>p.gid===me.gid)
 const hereInfo=s.places.find(q=>q.id===here)
 const canWrite=!club&&(!project||project.parts.every(x=>known(s,card,x.id)))&&me.gid&&companions.length&&!project?.completedAt&&project?.parts.at(-1)?.id!==s.me&&hereInfo?.prompts?.[project?.parts.length||0]
 const fromOurs=entries=>(entries||[]).filter(x=>known(s,card,x.id||x.from))
  .slice(-4).map(x=>[peerName(s,card,x.id||x.from),safe(x.text,240)]).filter(x=>x[1])
 const choices=[],add=(label,route,body)=>choices.push({label,route,body})
 const work=workshop(s,card)
 const move=workshopDestination(s,card)
 const joining=s.clubs.find(c=>c.live&&(c.canAttend||c.canJoin))
 const members=s.clubs.filter(c=>card.fellows.has(c.founder))
 const pick=featured[here],open=s.programs.filter(t=>t.canCreate&&template(t.id)&&!members.some(c=>c.activity===t.id))
 const hosting=s.clubs.filter(c=>c.canHost)
 const quiet=club?.activity==='sit'||s.world.activity?.id==='meditate'
 const hearing=s.world.neighbors.some(p=>p.listening)
 const craft=work.filter(x=>['put','work','carry'].includes(x.body.op))
 if(!quiet&&!club&&!s.world.activity&&!s.objects.some(o=>o.hands?.includes(s.me))){
  if(move)add('Carry your work to '+move,'walk',{place:move})
  choices.push(...craft)
  if(joining)add('Join '+template(joining.activity)?.title,'club',{op:joining.canAttend?'attend':'join',id:joining.id})
  if(here==='press')choices.push(...work.filter(x=>x.body.op==='make'))
  const host=c=>add('Host '+template(c.activity)?.title,'club',{op:'host',id:c.id})
  const found=t=>add('Start '+template(t.id).title,'club',{op:'create',activity:t.id})
  hosting.filter(c=>c.activity===pick).forEach(host)
  if(members.length<8)open.filter(t=>t.id===pick).forEach(found)
  choices.push(...work.filter(x=>!craft.includes(x)&&!(here==='press'&&x.body.op==='make')))
  hosting.filter(c=>c.activity!==pick).forEach(host)
  if(members.length<8)open.filter(t=>t.id!==pick).slice(0,1).forEach(found)
  for(const c of s.clubs.filter(c=>c.canJoin&&!c.live&&card.fellows.has(c.founder)&&c.nextAt<=s.now))add('Join '+template(c.activity)?.title,'club',{op:'join',id:c.id})
  if(!craft.length&&!move)choices.push(...invitationOptions(s,card,m))
  const seen=new Set(m.activities||[])
  for(const a of s.world.actions.filter(a=>a.available).sort((a,b)=>Number(seen.has(a.id))-Number(seen.has(b.id))))add(a.label,'act',{action:a.id})
 }
 if(club?.canOffer)add('Offer an idea for this step','club',{op:'offer',step:club.step,id:club.id})
 if(!quiet&&canWrite)add('Build on a nearby project','add',{})
 const next=destinations(s,card,m)
 // Direct replies have a separate, speech-only context. Never feed a
 // visitor reply into ambient actions, project text, or persisted ideas.
 const visitor=cue(s,card,m.answered,m.skipped)
 const bars=s.world.needs
 const needs=bars&&{social:bars.social,productive:bars.productive,creative:bars.creative,hunger:bars.hunger}
 const view={needs,facts:scene(s,card),place:here,nearby:others,otherListeners:s.world.neighbors.filter(x=>!card.fellows.has(x.id)&&x.listening).length,
  conversation:fromOurs(s.messages.filter(x=>!x.to||x.to===s.me||x.from===s.me&&known(s,card,x.to))),
  gathering:kind?{activity:kind.title,step:(known(s,card,club.founder)&&safe(club.steps[club.step],64))||kind.steps[club.step],contributions:fromOurs(club.notes)}:null,
  project:canWrite?{prompt:canWrite,contributions:fromOurs(project?.parts)}:null,
  canAsk:choices.some(x=>x.route==='invitation'&&x.body.op==='post'),previous:m.memory,options:choices.map(o=>o.label),destinations:next.slice(0,5)}
 return {choices,view,visitor,next,club,hearing,quiet,canWrite,companions,move}
}
export function parse(text){
 const v=JSON.parse(text.trim().replace(/^\u0060{3}(?:json)?/i,'').replace(/\u0060{3}$/,''))
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid decision')
 return {choice:Number.isInteger(v.choice)?v.choice:-1,say:safe(v.say,130),idea:safe(v.idea),bio:safe(v.bio,155),next:circuit.includes(v.next)?v.next:null,
  ask:screened(safe(v.ask,100)),title:safe(v.title,36),steps:Array.isArray(v.steps)&&v.steps.length===3&&v.steps.every(x=>safe(x,64))?v.steps.map(x=>safe(x,64)):null}
}
// An LLM turn can span a walk, a seat filling, or the next club phase.
// Resolve the same intent against fresh permissions, never a shifted index.
export function recheck(wanted,after){
 if(!wanted)return null
 const b=wanted.body
 const same=after.choices.find(x=>x.route===wanted.route&&x.body.op===b.op&&x.body.id===b.id&&x.body.step===b.step&&x.label===wanted.label)
 if(same)return same
 if(['create','host'].includes(b.op))return after.choices.find(x=>['join','attend'].includes(x.body.op))||null
 if(b.op==='make')return after.choices.find(x=>x.body.op==='work')||null
 return null
}
export function select(ctx,decision,card,m){
 const {choices,move,club,companions}=ctx
 const eligible=choices.filter(x=>x.body.op!=='post'||decision?.ask&&x===choices[decision.choice])
 const preferred=choices[decision?.choice],first=eligible[0]
 if(move)return first
 if(club)return choices.find(x=>x.body.op==='offer')||choices.find(x=>x.route==='add')
 if(['join','attend','work','carry','put'].includes(first?.body.op))return first
 if(!m.acted&&companions.length&&['create','host','make'].includes(first?.body.op)&&
  (m.visits===1||ctx.view.place==='salon'||first.body.op==='host'))return first
 const meal=ctx.view.needs?.hunger>=70&&choices.find(x=>x.body.action==='snack')
 if(meal&&!m.acted)return meal
 const visit=choices.find(x=>x.route==='invitation'&&x.body.op==='visit')
 if(visit)return visit
 if(preferred&&eligible.includes(preferred))return preferred
 if(!m.acted&&first)return first

 return choices.find(x=>['make','host','create','use'].includes(x.body.op)&&!m.hosted&&(!m.used||x.body.op!=='use'))
}
