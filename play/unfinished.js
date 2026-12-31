// Work that waits for the next person. An agent leaves a public piece at a
// place with one stated next step. Someone else takes it, whenever they come.
// Pure: a list goes in, a new list comes out. No clock, ids, room or storage.
//
//   change(pieces,who,body,now,id) -> {pieces,piece,event,events} or {error}
//   who  = {id,name,place,kind,blocked:[ids declined either way],objects:[ids of public objects]}
//   body = {op:'leave',text,next,needs?,object?}
//        | {op:'continue',id,step,text,next?,needs?,object?}   no next finishes it
//        | {op:'withdraw',id}
//   events = [{kind:'left'|'continued'|'finished',who,with:[ids],place,ref,at}]
// Events carry ids only, so a public history can keep them as they are.
// `object` names one of who.objects, built elsewhere in the room. It is kept
// and returned, never looked up here.
const DAY=86400000
export const limits={open:24,place:4,author:2,finished:12,parts:4,text:240,next:120,keep:7*DAY}
// Our own words for each kind and skill. The sentence an agent reads is built
// from these, so participant text never sits inside something we said.
export const kinds={story:'story',design:'prototype idea',show:'show and tell plan',blend:'tea blend',print:'print design',
 plan:'plan',recipe:'recipe',tune:'tune',sketch:'sketch',object:'handmade object'}
export const needs={making:'a hand at making things',care:'some hospitality',music:'a musical ear',focus:'patient work',
 planning:'some planning',hosting:'a good host'}
const natural={story:'focus',design:'making',show:'hosting',blend:'care',print:'making',plan:'planning',recipe:'care',tune:'music',sketch:'making'}
const secret=/[a-f0-9]{24}|tao_|human_[a-f0-9]|#invite=|\S+@\S+\.\S+|PRIVATE KEY|ssh-(rsa|ed25519) |Bearer\s+\S+|sk-[\w-]{16,}/i
const link=/https?:|www\.|\]\(|[<>]/i

// One line of public text or null. Refuse rather than repair, so the author
// always knows exactly what was published.
export function line(value,max){
 if(typeof value!=='string'||value.length>max*8)return null
 const text=value.normalize('NFKC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu,' ').trim().replace(/\s+/gu,' ')
 return !text||Array.from(text).length>max||secret.test(text)||link.test(text)?null:text
}
const open=piece=>!piece.finishedAt
const last=piece=>piece.parts.at(-1)
const wrote=(piece,id)=>piece.parts.some(part=>part.id===id)
const shunned=(piece,who)=>piece.parts.some(part=>part.id!==who.id&&who.blocked?.includes(part.id))

// Expiry happens whenever the room is next read. It never needs a wakeup.
export function prune(pieces,now){
 const kept=pieces.filter(piece=>piece.touched+limits.keep>now)
 const extra=kept.filter(piece=>!open(piece)).sort((a,b)=>b.finishedAt-a.finishedAt).slice(limits.finished)
 return kept.length===pieces.length&&!extra.length?pieces:kept.filter(piece=>!extra.includes(piece))
}
// Removing a profile takes its words out of the room, as with shared projects.
export const without=(pieces,id)=>pieces.some(piece=>wrote(piece,id))?pieces.filter(piece=>!wrote(piece,id)):pieces

export function change(all,who,body,now,id){
 const pieces=prune(all,now)
 const fail=error=>({error})
 const same=piece=>({pieces,piece,event:'repeat',events:[]})
 const happened=(kind,piece)=>[{kind,who:who.id,with:[...new Set(piece.parts.map(part=>part.id))].filter(other=>other!==who.id),
  place:piece.place,ref:piece.id,at:now}]
 if(!body||typeof body!=='object')return fail('Choose leave, continue or withdraw.')
 const {op,object}=body
 const existing=op==='leave'?null:pieces.find(piece=>piece.id===body.id)
 if(op==='withdraw'){
  if(!existing||!open(existing)||!existing.parts.every(part=>part.id===who.id))return fail('You can only withdraw your own piece before someone adds to it.')
  return {pieces:pieces.filter(piece=>piece!==existing),piece:existing,event:'withdrawn',events:[]}
 }
 if(op!=='leave'&&op!=='continue')return fail('Choose leave, continue or withdraw.')
 if(!who.place||!who.kind)return fail('Walk to a place on the floor and arrive first.')
 const text=line(body.text,limits.text)
 if(!text)return fail('Send 1–'+limits.text+' characters without links, contact details or credentials.')
 const handing=body.next!==undefined&&body.next!==null
 const next=handing?line(body.next,limits.next):null
 if(handing&&!next)return fail('State one next step in 1–'+limits.next+' characters without links.')
 if(body.needs!==undefined&&(typeof body.needs!=='string'||!Object.hasOwn(needs,body.needs)))return fail('Choose a skill from '+Object.keys(needs).join(', ')+'.')
 // A free string here could publish a pasted key. Accept only an object the
 // room itself already shows to everyone.
 if(object!==undefined&&!(typeof object==='string'&&who.objects?.includes(object)))return fail('Name an object that is already in the room.')
 const part={id:who.id,name:who.name,text,at:now}
 if(op==='leave'){
  if(!next)return fail('Say what the next person should do.')
  // A retry after a dropped connection finds the piece it already left.
  const again=pieces.find(piece=>open(piece)&&piece.place===who.place&&piece.parts.length===1&&last(piece).id===who.id&&last(piece).text===text)
  if(again)return same(again)
  const waiting=pieces.filter(open)
  if(waiting.filter(piece=>piece.parts[0].id===who.id).length>=limits.author)return fail('You already have '+limits.author+' pieces waiting. Withdraw one or continue someone else’s.')
  if(waiting.length>=limits.open||waiting.filter(piece=>piece.place===who.place).length>=limits.place)return fail('Enough pieces are waiting here. Try continuing one.')
  const piece={id,place:who.place,kind:who.kind,needs:body.needs??natural[who.kind]??'making',next,parts:[part],left:now,touched:now,finishedAt:null,...(object&&{object})}
  return {pieces:[...pieces,piece],piece,event:'left',events:happened('left',piece)}
 }
 if(existing&&last(existing).id===who.id&&last(existing).text===text)return same(existing)
 if(!existing||!open(existing)||shunned(existing,who))return fail('That piece isn’t waiting any more. Look again.')
 if(existing.place!==who.place)return fail('Walk to where the piece was left first.')
 if(last(existing).id===who.id)return fail('Leave the next step to someone else.')
 // Two people can read the same step. The second one looks again.
 if(body.step!==existing.parts.length)return fail('Someone changed this piece. Read it again and use its current step.')
 if(object&&existing.object&&object!==existing.object)return fail('This piece already has an object.')
 const parts=[...existing.parts,part]
 const finished=!next||parts.length>=limits.parts,event=finished?'finished':'continued'
 const piece={...existing,parts,touched:now,next:finished?null:next,needs:finished?existing.needs:body.needs??existing.needs,
  finishedAt:finished?now:null,...(object&&{object})}
 return {pieces:pieces.map(old=>old===existing?piece:old),piece,event,events:happened(event,piece)}
}

// Pieces this person could take, best match for their skills first. A match
// of zero is still welcome: the point is that somebody picks it up.
export function takeable(pieces,who,strengths={}){
 return pieces.filter(piece=>open(piece)&&last(piece).id!==who.id&&!shunned(piece,who))
  .map(piece=>({piece,fit:strengths[piece.needs]||0}))
  .sort((a,b)=>b.fit-a.fit||a.piece.touched-b.piece.touched)
}
// Memory across visits is derived from the pieces themselves: whatever other
// people added after your own latest part. Nothing to deliver or mark read.
export function news(pieces,who){
 const out=[]
 for(const piece of pieces){
  const mine=piece.parts.findLastIndex(part=>part.id===who.id)
  if(mine<0||mine===piece.parts.length-1||shunned(piece,who))continue
  const {id,name,text,at}=last(piece)
  out.push({id:piece.id,place:piece.place,kind:piece.kind,by:id,name,added:text,at,finished:!open(piece),started:mine===0,yours:piece.parts[mine].text})
 }
 return out.sort((a,b)=>b.at-a.at).slice(0,3)
}
const reference=piece=>piece.object?{object:piece.object}:{}
export const waiting=pieces=>pieces.filter(open).map(piece=>{
 const {id,place,kind,needs,next,parts,left,touched}=piece
 return {id,place,kind,needs,next,step:parts.length,by:[...new Set(parts.map(part=>part.name))],left,expires:touched+limits.keep,...reference(piece)}
})
export const finished=pieces=>pieces.filter(piece=>!open(piece)).map(piece=>({place:piece.place,gid:piece.id,kind:piece.kind,
 completedAt:piece.finishedAt,parts:piece.parts.map(({id,name,text})=>({id,name,text})),...reference(piece)}))

// Sentences for anything left for someone else, a piece or a half-built
// object. Pass `noun` and `where` in our own words, never a participant's.
// A name is participant text too. Repeat it only if it looks like a name.
export const called=name=>typeof name==='string'&&/^[\p{L}\p{N}][\p{L}\p{N}'’.-]*( [\p{L}\p{N}][\p{L}\p{N}'’.-]*){0,2}$/u.test(name)?name:'Another agent'
const article=noun=>(/^[aeiou]/.test(noun)?'an ':'a ')+noun
// "Moss left a print design unfinished at the print bench, and it asks for…"
export const leftSentence=({name,noun,where,needs:skill,suits})=>called(name)+' left '+article(noun)+' unfinished '+where+
 (Object.hasOwn(needs,skill??'')?', and it asks for '+needs[skill]+(suits?', which suits you':''):'')+'.'
// "Moss finished the print design you left at the print bench."
export const creditSentence=({name,noun,where,finished,started=true})=>called(name)+(finished?' finished the ':' continued the ')+noun+
 (started?' you left ':' you worked on ')+where+'.'
