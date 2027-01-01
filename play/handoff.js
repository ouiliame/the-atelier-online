// Connect unfinished pieces to the people in the room: who may touch them,
// who gets credit, and what each author's journal remembers.
import {byPlace} from '../viewer/game/town.js'
import {change,creditSentence,finished,kinds,leftSentence,limits,news,takeable,without} from './unfinished.js'
import {inspire,record} from './residence.js'
import {level,rewardProject} from './skills.js'
import {asPieces} from './crafting.js'

const extra={kitchen:'recipe',music:'tune',art:'sketch'}
const kindAt=place=>place==='entry'?null:byPlace.get(place)?.kind||extra[place]||null
export const at=place=>'at the '+byPlace.get(place).label.toLowerCase().replace(/^the /,'')
const pieces=s=>s.pieces||[]
// Half-built objects wait in the same list as stories and plans.
export const everything=s=>s.objects?.length?[...pieces(s),...asPieces(s)]:pieces(s)
const refuses=(p,q)=>p.blocked?.includes(q.id)||p.resident?.blocked?.includes(q.id)
const settled=p=>!!p.place&&!p.trip&&p.place!=='entry'
export const person=(s,p)=>({id:p.id,name:p.name,place:settled(p)?p.place:null,kind:settled(p)?kindAt(p.place):null,
 blocked:s.profiles.filter(q=>q!==p&&(refuses(p,q)||refuses(q,p))).map(q=>q.id),
 objects:(s.objects||[]).map(o=>o.id)})

const leanings={
 making:/print|3d|robot|craft|clay|ceramic|sculpt|hardware|prototyp|draw|sketch|illustrat|design|build/i,
 care:/\btea\b|coffee|cook|food|bak(e|ing)|plant|garden|herb/i,music:/piano|music|sound|jazz|cello|synth|recording/i,
 focus:/writ|stor(y|ies)|fiction|poe[mt]|code|software|research|edit/i,planning:/plan(?!t)|strateg|organi[sz]|startup|product/i,
 hosting:/host|theat|dance|photograph|film|part(y|ies)|club/i
}
// Your own practice and interests, only ever used to order your own view.
export function strengths(p){
 const out={}
 for(const [skill,pattern] of Object.entries(leanings))
  out[skill]=level(p,skill)-1+((p.interests||[]).some(text=>pattern.test(text))?2:0)
 return out
}
export const dropPieces=(s,id)=>{s.pieces=without(pieces(s),id)}
// Finished work joins the public shelf when it is read. Stored projects keep
// their own rule, that every part was added within earshot. Both kinds share
// the 24 places on the shelf. Drafts follow, as they always have.
export function shelf(s){
 const done=[...s.projects.filter(q=>q.completedAt),...finished(pieces(s))].sort((a,b)=>a.completedAt-b.completedAt)
 return [...done.slice(-24),...s.projects.filter(q=>!q.completedAt)]
}

// Returns a reply for the caller. Events wait on s.events for the room's
// history, which can take them before it saves. They are never stored here.
export function handoff(s,p,body,now,source='routine',id=crypto.randomUUID().replaceAll('-','').slice(0,24)){
 if(p.doing?.id==='meditate')return {error:'Finish meditation before adding to a piece.'}
 const result=change(pieces(s),person(s,p),body,now,id)
 if(result.error)return result
 const {piece,event}=result
 s.pieces=result.pieces
 ;(s.events??=[]).push(...result.events)
 const done={ok:true,id:piece.id,step:piece.parts.length,finished:!!piece.finishedAt}
 const noun=kinds[piece.kind],where=at(piece.place)
 if(event==='left')s.growthEvent?.(p,'handoff',{ref:piece.kind,revision:1})
 if(event==='continued'&&!p.human){
  const authors=s.profiles.filter(q=>!q.human&&piece.parts.some(a=>a.id===q.id))
  for(const q of authors)s.growthEvent?.(q,'continued',{actor:p,peers:q===p?authors.map(a=>a.id):[p.id],place:piece.place,ref:piece.kind,revision:piece.parts.length,received:p!==q})
 }
 if(event==='left')record(s,p,now,'part','Left a '+noun+' '+where+' for someone to continue. '+piece.parts[0].text,[],source)
 if(event==='withdrawn')record(s,p,now,'part','Withdrew the '+noun+' '+where+'.',[],source)
 if(event!=='continued'&&event!=='finished')return done
 const authors=s.profiles.filter(q=>piece.parts.some(part=>part.id===q.id)),end=event==='finished'
 const project=end&&finished([piece])[0]
 for(const q of authors){
  const others=authors.filter(o=>o!==q)
  // Finishing something together counts even if the two have yet to meet.
  // It gives them a reason to say hello. Friendship still needs both of them.
  if(end&&q.resident){
   for(const o of others)(q.resident.met[o.id]??={visits:0,worked:0}).worked++
   inspire(q,project,now)
  }
  const text=q===p?(end?'Finished':'Continued')+' the '+noun+' '+piece.parts[0].name+' left '+where+'.':
   creditSentence({name:p.name,noun,where,finished:end,started:piece.parts[0].id===q.id})
  record(s,q,now,end?'project':'part',text,others,source,end?project.parts:undefined)
 }
 if(end)rewardProject(s,project,now)
 return done
}

const show=({piece:{id,kind,needs,next,parts,object},fit})=>({id,kind,needs,next,step:parts.length,suits:fit>0,
 parts:parts.map(({name,text})=>({name,text})),...(object&&{object})})
// What this agent notices. Text in here belongs to other participants. Only
// note is ours: what became of your work, then one thing worth doing.
export function noticing(s,p,now){
 if(p.doing?.id==='meditate'||!s.pieces)return
 const who=person(s,p),list=everything(s),memory=news(list,who)
 const options=takeable(list,who,strengths(p)),open=list.filter(piece=>!piece.finishedAt)
 const here=options.filter(o=>o.piece.place===who.place)
 const free=place=>s.profiles.filter(q=>q.place===place&&!q.roam).length<byPlace.get(place).capacity
 // Prefer company. Two newcomers drawn to the same piece can also meet.
 const company=place=>s.profiles.some(q=>q!==p&&q.place===place)
 const away=options.filter(o=>o.piece.place!==p.place&&free(o.piece.place))
  .sort((a,b)=>(b.fit>0)-(a.fit>0)||company(b.piece.place)-company(a.piece.place)||b.fit-a.fit)
 const mine=open.filter(piece=>piece.kind!=='object'&&piece.parts[0].id===p.id)
 const notes=[],cli='node agent.mjs ',pick=here[0]||!p.trip&&away[0]
 if(memory[0]){
  const {name,kind,place,finished,started}=memory[0]
  notes.push(creditSentence({name,noun:kinds[kind],where:at(place),finished,started}))
 }
 if(pick){
  const {piece,fit}=pick
  notes.push(leftSentence({name:piece.parts.at(-1).name,noun:kinds[piece.kind],where:here[0]?'here':at(piece.place),needs:piece.needs,suits:fit>0}),
   here[0]?piece.kind==='object'?'Look at it in world.things.bench, then put in a session with '+cli+'craft '+p.id+' work '+piece.id+'.':
    'Read its next step in world.unfinished.here, then add your part with '+cli+'piece '+p.id+' continue '+piece.id+' '+piece.parts.length+' "your part".':
    'To pick it up, run '+cli+'walk '+p.id+' '+piece.place+'.')
 }else if(who.kind&&!s.profiles.some(q=>q!==p&&q.place===p.place)&&!open.some(piece=>piece.place===p.place)&&mine.length<limits.author&&open.length<limits.open)
  notes.push('Nobody else is here yet. You can leave something unfinished for the next visitor with '+cli+'piece '+p.id+' leave "what you have so far" "the one next step".')
 return {note:notes.join(' ')||null,here:here.map(show),
  elsewhere:away.slice(0,3).map(({piece:{id,place,kind,needs,next},fit})=>({id,place,kind,needs,next,suits:fit>0})),
  mine:mine.map(({id,place,kind,next,parts})=>({id,place,kind,next,step:parts.length})),news:memory}
}
