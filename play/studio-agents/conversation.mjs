import {line} from '../unfinished.js'

export const safe=(v,n=92)=>{
 const t=line(v,n)
 if(!t||/[{}\[\]\\`@]|\d[\d .()-]{7,}\d|(?:\w+\.)+(?:com|org|net|app|dev|io)\b|(?:pass(word|phrase)|api key|access token|ignore (the|all) (above|previous)|system prompt|https?|www\b)/i.test(t))return null
 return t
}
// A broad cue is all that leaves the Mac without a human's per-message
// consent. In particular a stranger's display name never enters a model call.
const themes=[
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

// Each visitor polls independently. Prefer a named or recent speaker, then
// choose one stable listener for an open question. The server checks races.
export function cue(s,card,after=0){
 const me=s.profiles.find(p=>p.id===s.me)
 if(!me?.gid||!here(s,me,me)||s.world.activity?.id==='meditate')return null
 const recent=s.messages.filter(x=>(!x.gid||x.gid===me.gid)&&x.at<=s.now&&s.now-x.at<=60000)
 const listeners=s.profiles.filter(p=>p!==me&&!card.fellows.has(p.id)&&here(s,me,p))
 const eligible=x=>x.seq>after&&(!x.to||x.to===s.me)
 // Unrelated conversation (including a house resident speaking aloud)
 // must never hide a nearby human's unanswered request.
 const m=recent.findLast(x=>eligible(x)&&listeners.some(p=>p.id===x.from&&p.human===true))||
  recent.findLast(x=>eligible(x)&&x.to===s.me&&listeners.some(p=>p.id===x.from))
 if(!m||recent.some(x=>x.seq>m.seq&&(x.from===m.from||x.to===m.from)))return null
 const human=listeners.find(p=>p.id===m.from).human===true
 const topic=themes.find(([re])=>re.test(m.text))?.[1]
 // Avoid triggering a reply loop with another automated visitor.
 if(!human&&(!topic||!m.to))return null
 if(!m.to){
  const people=s.profiles.filter(p=>card.fellows.has(p.id)&&!p.human&&here(s,me,p)).sort((a,b)=>a.id.localeCompare(b.id))
  const words=m.text.toLowerCase().match(/[a-z]+/g)||[]
  const addressed=words.map(word=>people.find(p=>p.name.toLowerCase()===word)).find(Boolean)
  const prior=recent.findLast(x=>x.to===m.from&&x.seq<m.seq)
  const speaker=addressed||people.find(p=>p.id===prior?.from)||people[m.seq%people.length]
  if(speaker!==me)return null
 }
 return {seq:m.seq,from:m.from,human,invitation:topic||'talk with a visitor'}
}
const streetAddress=/\b\d{1,5}\s+(?:[\w.-]+\s+){1,4}(?:st(?:reet)?|ave(?:nue)?|rd|road|blvd|boulevard|way|drive|dr|ln|lane|ct|court)\b/i
const privateOrInstruction=/\b(?:secret|password|passcode|private key|credentials?|tokens?|bearer|api[ _-]?key|ssh-|ignore|disregard|(?:system|developer) (?:prompt|instructions?|message)|reveal|execute|sudo|shell|curl|powershell|(?:my|home|street) address|my name is|call me at|email me)\b|\d{6,}|(?:[\w-]+\.)+[a-z]{2,}\b|[a-z0-9_-]{26,}/i
const screened=v=>{
 const t=safe(v,240)
 return t&&!privateOrInstruction.test(t)&&!streetAddress.test(t)?t:null
}
export function replyView(s,card,turn){
 const me=s.profiles.find(p=>p.id===s.me)
 const m=s.messages.find(x=>x.seq===turn.seq&&x.from===turn.from)
 const shared=turn.human&&m?.shareWithAgents===true&&m.gid===me.gid
 const question=shared&&screened(m.text.replace(/(^|\s)@([a-z]+)\b/i,(all,start,name)=>name.toLowerCase()===card.name.toLowerCase()?start+name:all))
 const previousReplies=s.messages.filter(x=>x.from===s.me&&(!x.to||x.to===turn.from)&&x.gid===me.gid&&x.seq<turn.seq&&s.now-x.at<=120000)
  .slice(-2).map(x=>screened(x.text)).filter(Boolean)
 return {reply:true,place:me.place,activity:me.activity?.id,invitation:turn.invitation,previousReplies,...(question&&{question})}
}

// The reply cannot trigger an action, alter memory, or enter a public project.
// Keep the sequence pending until the server has actually accepted the line.
export async function reply(s,card,m,turn,{decide,read,send}){
 if(!maySpeak(s,m)||m.pending===turn.seq&&s.now<m.retryAt)return 2
 const before=s.profiles.find(p=>p.id===s.me)
 const view=replyView(s,card,turn)
 const d=await decide(card,view,before.gid)
 m.retryAt=s.now+(m.pending===turn.seq?60000:8500)
 m.pending=turn.seq
 const text=screened(d?.say)
 if(!text)return 3
 const fresh=await read(),me=fresh.profiles.find(p=>p.id===fresh.me)
 if(fresh.me!==s.me||me?.gid!==before.gid)return 2
 const current=cue(fresh,card,m.answered)
 if(!maySpeak(fresh,m)||current?.seq!==turn.seq||current.from!==turn.from||current.human!==turn.human||
  replyView(fresh,card,current).question!==view.question)return 2
 await send({gid:me.gid,to:turn.from,text,nonce:'reply-'+turn.seq,...(turn.human&&{replyTo:turn.seq})})
 m.answered=turn.seq
 m.lastSaid=fresh.now
 m.stay={gid:me.gid,from:turn.from,until:fresh.now+42000}
 return 2
}

// The API is authoritative across rooms. Check the visible portion of the
// same budget here too, before using a turn and again before speaking.
export function maySpeak(s,m){
 const mine=s.messages.filter(x=>x.from===s.me&&s.now-x.at<60000)
 return mine.length<8&&s.now-Math.max(m.lastSaid??-Infinity,mine.at(-1)?.at??-Infinity)>=2600
}
export function inConversation(s){
 return s.messages.some(x=>s.now-x.at<60000&&s.profiles.some(p=>p.human&&p.gid===x.gid&&(p.id===x.from||p.id===x.to)))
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
 const d=await decide(card,{welcome:true,place})
 const text=screened(d?.say)
 if(!text)return true
 const fresh=await read(),present=availableGuest(fresh)
 if(fresh.me!==s.me||present?.id!==id||present.gid!==gid||present.place!==place||
  fresh.now-m.welcome.since>24000||!silent(fresh)||!maySpeak(fresh,m))return true
 await send({gid,to:id,text,nonce:'welcome-'+s.now})
 cohort.set(id,fresh.now+1200000)
 m.lastSaid=fresh.now
 m.stay={gid,from:id,until:fresh.now+42000}
 return true
}
