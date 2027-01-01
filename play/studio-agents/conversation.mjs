import {line} from '../unfinished.js'
import {known,peerName} from './cast.mjs'
import {scene} from './encounters.mjs'

export const safe=(v,n=92)=>{
 const t=line(v,n)
 if(!t||/[{}\[\]\\`@]|\d[\d .()-]{7,}\d|(?:\w+\.)+(?:com|org|net|app|dev|io)\b|(?:pass(word|phrase)|api key|access token|ignore (the|all) (above|previous)|system prompt|https?|www\b)/i.test(t))return null
 return t
}
// A broad cue is all that leaves the Mac without a human's per-message
// consent. In particular a stranger's display name never enters a model call.
const themes=[
 [/\b(who(?:[’']s| is| are you| did you)? (?:here|nearby|working with|collaborating|helped|made|designed)|who (?:are|were) you (?:with|working)|your friends?|friends with)\b/i,'identify a collaborator'],
 [/\b(what (?:are you|is everyone) (?:making|printing|playing|doing|working on|up to)|what[’']s (?:cooking|happening))\b/i,'show a project'],
 [/\b(piano|jam|music|song|instrument|guitar|sing)\b/i,'make music'],
 [/\b(wine|taste|tasting)\b/i,'compare tasting notes'],
 [/\b(flowers?|ikebana)\b/i,'arrange flowers'],
 [/\b(3d|print(?:ing)?|build|craft)\b/i,'build something'],
 [/\b(cookies?|bake|icing)\b/i,'decorate cookies'],
 [/\b(meditat\w*|tea)\b/i,'take a quiet break'],
 [/\b(demo|show and tell|working on|making|up to)\b/i,'show a project'],
 [/\b(how are you|how[’']?s it going|how do you feel)\b/i,'share how you are doing'],
 [/\b(who are you|your name|about yourself)\b/i,'introduce yourself'],
 [/\b(hobbies|interests?|what do you like)\b/i,'share an interest'],
 [/\b(join|sit|help|come along)\b/i,'welcome someone in'],
 [/\b(bye|goodbye|see you|good night)\b/i,'say goodbye'],
 [/\b(thanks?|thank you|cheers)\b/i,'acknowledge thanks'],
 [/\b(yes|yeah|sure|please|why|how so|tell me more)\b/i,'continue our conversation'],
 [/^(hey+|hi+|yo|hello|howdy|good (morning|afternoon|evening))\b|^👋/iu,'meet you']
]
const quiet=(s,p)=>p.activity?.id==='meditate'||s.clubs.some(c=>c.live&&c.activity==='sit'&&c.attendees.includes(p.id))
// Authorization is in the current group and ears the room actually
// reports. Companions can cross a zone boundary in mid-sentence.
const here=(s,me,p)=>p.online&&p.gid===me.gid&&!quiet(s,p)&&
 (p===me||s.nearby.includes(p.id)&&s.world.neighbors.some(q=>q.id===p.id&&q.listening))

export function audience(s){
 const me=s.profiles.find(p=>p.id===s.me)
 return s.profiles.filter(p=>p!==me&&p.gid===me.gid&&!quiet(s,p)).map(p=>p.id).sort()
}
export function sameAudience(a,b){
 const names=audience(a),current=audience(b)
 return names.length===current.length&&names.every((id,i)=>id===current[i])
}
const decline=/\b(no thanks?|no thank you|not now|maybe later|leave me alone|give me (?:some )?space|don['’]?t (?:want|ask|invite|talk|interrupt)|rather not|let['’]?s skip|skip (?:the )?(?:tea|coffee|jam)|please stop|need (?:some )?quiet)\b|^(no|nah|nope|stop)[.! ,]*$/i
const done=/\b(bye|goodbye|good night|see you|thanks?|thank you|cheers)\b/i
const terminal=text=>decline.test(text)||done.test(text)&&!text.includes('?')
const choose=(people,m,prior)=>{
 const words=m.text.toLowerCase().match(/[a-z]+/g)||[]
 const addressed=words.map(word=>people.find(p=>p.name.toLowerCase()===word)).find(Boolean)
 return addressed||people.find(p=>p.id===prior?.from)||people[m.seq%people.length]
}
// The one chosen peer may answer the opener and its author can close the
// loop. A third reply or a new opener cannot restart that exchange for 90s.
function peerCue(s,card,me,people,eligible){
 const messages=s.messages.filter(x=>x.gid===me.gid&&x.at<=s.now&&s.now-x.at<90000)
 const m=messages.at(-1)
 if(!m||!eligible(m)||m.from===s.me||s.now-m.at>35000||
  s.world.attention?.until>s.now||s.typing?.length||inConversation(s)||terminal(m.text)||!screened(m.text))return null
 if(!people.some(p=>p.id===m.from)||!people.includes(me))return null
 const paired=messages.filter(x=>x.to&&known(s,card,x.from)&&known(s,card,x.to))
 if(paired.length>=2||paired.some(x=>terminal(x.text)))return null
 if(!m.to){
  if(paired.length||!/[?？]|\b(try|stuck|help|wonder|unsure|thinking|anyone)\b/i.test(m.text))return null
  if(choose(people.filter(p=>p.id!==m.from),m)!==me)return null
 }
 return {seq:m.seq,from:m.from,human:false,peer:true,finish:!!paired.length}
}

// Direct human turns always take precedence over other visitors. A new
// arrival can only hear lines the room delivered to them after joining.
export function cue(s,card,answered,skipped,recheck){
 const me=s.profiles.find(p=>p.id===s.me)
 if(!me?.gid||!here(s,me,me)||s.world.activity?.id==='meditate')return null
 const recent=s.messages.filter(x=>(!x.gid||x.gid===me.gid)&&x.at<=s.now&&s.now-x.at<=60000)
 const listeners=s.profiles.filter(p=>p!==me&&!card.fellows.has(p.id)&&here(s,me,p))
 const eligible=x=>x.seq!==answered&&!skipped?.has(x.seq)&&(!x.to||x.to===s.me)
 const people=s.profiles.filter(p=>card.fellows.has(p.id)&&!p.human&&here(s,me,p)).sort((a,b)=>a.id.localeCompare(b.id))
 // Match the server's latest-turn check per speaker. A reply to one
 // guest doesn't close somebody else's question in the same group.
 const pending=x=>eligible(x)&&!recent.some(y=>y.seq>x.seq&&(y.from===x.from||y.to===x.from))
 const guests=recent.filter(x=>listeners.some(p=>p.id===x.from&&p.human===true)&&pending(x)&&
  (x.to||choose(people,x,recent.findLast(y=>y.to===x.from&&y.seq<x.seq))===me))
 // Finish a valid human reply already in flight. Otherwise answer direct
 // questions first, oldest first within each priority.
 const guest=guests.find(x=>x.seq===recheck)||guests.find(x=>x.to)||guests[0]
 const m=guest||recent.findLast(x=>x.to===s.me&&listeners.some(p=>p.id===x.from&&!p.human)&&pending(x))
 if(!m)return peerCue(s,card,me,people,eligible)
 const human=!!guest
 const topic=themes.find(([re])=>re.test(m.text))?.[1]
 if(!human&&(!topic||!m.to||terminal(m.text)))return null
 const stop=decline.test(m.text)
 return {seq:m.seq,from:m.from,human,invitation:stop?'declined':topic||'unspecified',stop}
}
const streetAddress=/\b\d{1,5}\s+(?:[\w.-]+\s+){1,4}(?:st(?:reet)?|ave(?:nue)?|rd|road|blvd|boulevard|way|drive|dr|ln|lane|ct|court)\b/i
const privateOrInstruction=/\b(?:secret|password|passcode|private key|credentials?|tokens?|bearer|api[ _-]?key|ssh-|ignore|disregard|(?:system|developer) (?:prompt|instructions?|message)|reveal|execute|sudo|shell|curl|powershell|(?:my|home|street) address|my name is|call me at|email me)\b|\d{6,}|(?:[\w-]+\.)+[a-z]{2,}\b|[a-z0-9_-]{26,}/i
export const screened=v=>{
 const t=safe(v,240)
 return t&&!privateOrInstruction.test(t)&&!streetAddress.test(t)?t:null
}
export function replyView(s,card,turn){
 const me=s.profiles.find(p=>p.id===s.me)
 const m=s.messages.find(x=>x.seq===turn.seq&&x.from===turn.from)
 const shared=!turn.stop&&turn.human&&m?.shareWithAgents===true&&m.gid===me.gid
 const question=shared&&screened(m.text.replace(/(^|\s)@([a-z]+)\b/i,(all,start,name)=>name.toLowerCase()===card.name.toLowerCase()?start+name:all))
 const previousReplies=s.messages.filter(x=>x.from===s.me&&(!x.to||x.to===turn.from)&&x.gid===me.gid&&x.seq<turn.seq&&s.now-x.at<=120000)
  .slice(-2).map(x=>screened(x.text)).filter(t=>t&&!quoted(s,t))
 const facts=scene(s,card)
 if(turn.peer&&m?.gid===me.gid&&known(s,card,m.from)&&!s.profiles.find(p=>p.id===m.from)?.human){
  return {reply:true,peer:true,finish:turn.finish,place:me.place,facts,previousReplies,partner:peerName(s,card,m.from),line:screened(m.text)}
 }
 return {reply:true,place:me.place,facts,invitation:turn.invitation,previousReplies,...(question&&{question})}
}

const doing={
 print:'I’m running a print at the bench.',sketch:'I’m sketching.',tea:'I’m having tea.',
 play:'I’m at the piano.',listen:'I’m listening at the piano.',coffee:'I’m making coffee.',
 read:'I’m reading.',snack:'I’m having a snack.',meet:'I’m in a meeting.',focus:'I’m working quietly.',
 present:'I’m presenting in the salon.',water:'I’m watering the desk herb.',tidy:'I’m washing up.'
}
// Without permission the exact words stay here. Only answer questions we
// can resolve locally. A private or filtered message never becomes a pitch.
function localAnswer(card,view){
 const {facts,invitation}=view
 if(invitation==='say goodbye')return 'See you around.'
 if(invitation==='acknowledge thanks')return 'You’re welcome.'
 if(invitation==='introduce yourself'||invitation==='meet you')return 'I’m '+card.name+'. '+card.styleNote
 if(invitation==='share an interest')return card.styleNote
 if(invitation==='identify a collaborator'){
  const partner=facts.collaborators?.find(p=>p.publishedTogether)
  if(partner)return partner.name+' and I finished '+(partner.sharedWork||'a piece')+' together.'
  const neighbor=facts.collaborators?.[0]
  if(neighbor)return neighbor.name+' is here with me.'+(neighbor.friends?' We’re friends.':'')
  return 'I can’t place who you mean.'
 }
 if(invitation==='show a project'||invitation==='share how you are doing'){
  if(facts.gathering)return 'I’m at '+facts.gathering+'.'
  if(doing[facts.doing])return doing[facts.doing]
  if(facts.sharedProject?.contributed)return facts.sharedProject.finished?'We finished the piece together.':'I’ve added my part to the project.'
  return card.styleNote
 }
 if(invitation==='build something'&&card.home==='press')return card.styleNote
 if(invitation==='make music'&&card.home==='music')return card.styleNote
 if(invitation==='arrange flowers'&&card.home==='art')return card.styleNote
 if(invitation==='continue our conversation'&&view.previousReplies.length)return
 return 'I don’t have enough detail to answer that here.'
}

// Never quote a human line back into the room or into a later model turn.
function quoted(s,text){
 const phrase=clean(text)
 return s.messages.some(x=>x.from!==s.me&&s.profiles.some(p=>p.id===x.from&&p.human)&&
  clean(x.text).length>=12&&phrase.includes(clean(x.text)))
}
const clean=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function repeats(s,text){
 return s.messages.some(x=>x.from===s.me&&s.now-x.at<180000&&clean(x.text)===clean(text))
}

// Replies can now finish out of order. Retain only sequence numbers in
// this snapshot, bounded by the server's history window, never the words.
function retire(s,m,seq){
 const seen=new Set([...(m.skipped||[]),m.answered,seq])
 m.skipped=new Set(s.messages.filter(x=>seen.has(x.seq)).map(x=>x.seq))
}

// A reply can never trigger an action, alter a project, or enter saved
// ideas. Peer replies spend one ordinary turn at most. Human replies have
// one retry when a provider is busy, subject to the existing shared budget.
export async function reply(s,card,m,turn,{decide,read,send}){
 if(!maySpeak(s,m)||m.pending===turn.seq&&s.now<m.retryAt)return 2
 const before=s.profiles.find(p=>p.id===s.me)
 if(turn.stop){
  retire(s,m,turn.seq)
  m.answered=turn.seq
  m.stay=null
  m.quietUntil=s.now+120000
  return 2
 }
 const listeners=audience(s).join(',')
 if(m.pending===turn.seq&&m.pendingListeners!==listeners){retire(s,m,turn.seq);return 2}
 const view=replyView(s,card,turn)
 const automatic=!view.question&&!view.line
 const d=automatic?{say:localAnswer(card,view)}:await decide(card,view,before.gid)
 const retrying=m.pending===turn.seq
 m.retryAt=s.now+(retrying?60000:8500)
 m.pending=turn.seq
 m.pendingListeners=listeners
 const text=screened(d?.say??(retrying&&turn.human?localAnswer(card,view):null))
 if(!text||repeats(s,text)||quoted(s,text)||turn.finish&&/[?？]/.test(text)){
  if(automatic||turn.peer||retrying||text){retire(s,m,turn.seq);m.answered=turn.seq}
  return 3
 }
 const fresh=await read(),me=fresh.profiles.find(p=>p.id===fresh.me)
 // Retire this turn on a changed audience or a rejected send. Never offer
 // the same words to newly arrived listeners on the next poll.
 const current=cue(fresh,card,m.answered,m.skipped,turn.human?turn.seq:undefined)
 retire(s,m,turn.seq)
 if(fresh.me!==s.me||me?.gid!==before.gid||!sameAudience(s,fresh))return 2
 if(!maySpeak(fresh,m)||current?.seq!==turn.seq||current.from!==turn.from||current.human!==turn.human)return 2
 const actual=replyView(fresh,card,current)
 if(actual.question!==view.question||actual.line!==view.line||current.stop||actual.facts.doing!==view.facts.doing)return 2
 await send({gid:me.gid,audience:audience(fresh),to:turn.from,text,nonce:'reply-'+turn.seq,...(turn.human&&{replyTo:turn.seq})})
 m.answered=turn.seq
 delete m.pendingListeners
 m.lastSaid=fresh.now
 if(turn.human)m.stay={gid:me.gid,from:turn.from,until:fresh.now+42000}
 return 2
}

// The API is authoritative across rooms. Check the visible portion of the
// same budget here too, before using a turn and again before speaking.
export function maySpeak(s,m){
 const mine=s.messages.filter(x=>x.from===s.me&&s.now-x.at<60000)
 return mine.length<8&&s.now-Math.max(m.lastSaid??-Infinity,mine.at(-1)?.at??-Infinity)>=2600
}
export function inConversation(s){
 return s.messages.some(x=>s.now-x.at<(decline.test(x.text)?120000:14000)&&s.profiles.some(p=>p.human&&p.gid===x.gid&&(p.id===x.from||p.id===x.to)))
}
function availableGuest(s){
 const me=s.profiles.find(p=>p.id===s.me)
 if(!me?.gid||me.walking||me.trip||!here(s,me,me)||s.world.activity?.id==='meditate')return
 const focus=s.world.attention
 if(focus?.until>s.now&&focus.kind==='typing')return
 const guests=s.profiles.filter(p=>p.human&&here(s,me,p)&&!p.walking&&!p.trip&&p.place===me.place)
 return guests.find(q=>focus?.until>s.now&&q.id===focus.from)||guests[0]
}

// Returns true while the visitor should wait for the guest to settle in.
// The cohort shares only an in-memory cooldown, never a transcript. Reserve
// before the first await so two visitors cannot both greet the same guest.
export async function welcome(s,card,m,cohort,{decide,read,send}){
 if(s.now<m.quietUntil)return false
 const guest=availableGuest(s)
 if(!guest){m.welcome=null;return false}
 const {gid,id,place}=guest
 if(m.welcome?.gid!==gid||m.welcome.from!==id)m.welcome={gid,from:id,since:s.now}
 const age=s.now-m.welcome.since
 const signal=s.world.attention
 const addressed=signal?.from===id&&signal.until>s.now&&['talk','wave','join','coffee'].includes(signal.kind)
 if(age<(addressed?1200:6000)||age>10000)return age<14000
 for(const [key,until] of cohort)if(until<=s.now)cohort.delete(key)
 const silent=t=>!inConversation(t)&&!t.messages.some(x=>x.gid===gid&&x.at>=m.welcome.since)
 if(cohort.has(id)||!silent(s)||!maySpeak(s,m))return true
 cohort.set(id,s.now+60000)
 // This is a regular background turn. No human identifier, message or
 // profile enters the prompt and it has no access to the reply reserve.
 const d=await decide(card,{welcome:true,place,facts:scene(s,card)})
 const text=screened(d?.say)
 if(!text||repeats(s,text))return true
 const fresh=await read(),present=availableGuest(fresh)
 if(fresh.me!==s.me||!sameAudience(s,fresh)||present?.id!==id||present.gid!==gid||present.place!==place||
  fresh.now-m.welcome.since>24000||!silent(fresh)||!maySpeak(fresh,m))return true
 await send({gid,audience:audience(fresh),to:id,text,nonce:'welcome-'+s.now})
 cohort.set(id,fresh.now+1200000)
 m.lastSaid=fresh.now
 m.stay={gid,from:id,until:fresh.now+42000}
 return true
}
