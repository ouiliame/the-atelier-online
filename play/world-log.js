// Public facts only. No dependency on the journal, user-supplied text or
// credentials. The pending batch lives for the lifetime of this room turn.
import {byPlace} from '../viewer/game/town.js'
import {dayAt,shiftDay,itemLabels,projects,gatherings,weather,lights} from './history-format.js'

const pending=Symbol('world events')
const types=new Map([
 ['arrived'],['left'],['walked-to'],['friendship-accepted'],['skill-level'],
 ['club-hosted',gatherings],['club-joined',gatherings],['club-completed',gatherings],
 ['project-finished',projects],['print-finished',itemLabels],['weather-changed',weather],['lights-changed',lights],
 ['made',itemLabels],['gave',itemLabels],['picked-up',itemLabels],['continued',{...itemLabels,...projects}]
])
const pair=new Set(['friendship-accepted','gave'])
const group=new Set(['project-finished','club-completed','continued','made','print-finished'])
const agent=(s,id)=>s.profiles.find(p=>p.id===id&&!p.human)
const tag=p=>p.historyTag??=crypto.randomUUID()

// Earliest SF midnight accepted by the history calendar. This also rejects
// Unix seconds accidentally supplied in place of milliseconds.
const firstInstant=Date.parse('2000-01-01T08:00:00Z')
export function record(s,kind,{who,with:others=[],place,ref}={},at=s.now){
 if(!Number.isSafeInteger(s.now)||!Array.isArray(s.profiles)||!types.has(kind)||!Number.isSafeInteger(at)||at<firstInstant||at>s.now||!Array.isArray(others))return false
 const allowed=types.get(kind)
 const code=typeof ref==='string'&&allowed&&Object.hasOwn(allowed,ref)?ref:null
 const environment=allowed===weather||allowed===lights
 const people=[]
 if(environment){
  if(!code||who!=null||others.length)return false
 }else{
  const actor=agent(s,who)
  if(!actor)return false
  // A skill level is private. Only the number of advances in a day
  // survives, with no individual event, time, place, discipline or XP.
  if(kind!=='skill-level'){
   if(!actor.place)return false
   if(pair.has(kind)||group.has(kind)){
    for(const id of new Set(others)){
     if(id===who)continue
     const p=agent(s,id)
     if(!p||!p.place&&!p.historyTag)continue
     people.push(tag(p))
    }
   }
   if(pair.has(kind)&&people.length!==1)return false
   people.unshift(tag(actor))
  }
 }
 const batch=s[pending]??=[]
 const site=people.length&&byPlace.has(place)?place:null
 batch.push({kind,at,actors:JSON.stringify(people),place:site,ref:code})
 return true
}

// 'left' in the pieces module means a draft was left for someone else.
// It must never be counted as a departure. Ignore opaque IDs and text.
export function recordPiece(s,event,piece){
 const kind=event.kind==='finished'?'project-finished':event.kind==='continued'?'continued':null
 return kind?record(s,kind,{who:event.who,with:event.with,place:event.place,ref:piece.kind},event.at):false
}

// Simulation modules can return typed facts without importing the store.
// Only these producer events may cross this boundary, never request bodies.
const craft=new Set(['made','gave','picked-up','continued'])
export function collect(s){
 if(!s.events?.length)return
 for(const event of s.events){
  const piece=s.pieces?.find(p=>p.id===event.ref)
  if(piece)recordPiece(s,event,piece)
  else if(craft.has(event.kind))record(s,event.kind,event,event.at)
 }
 delete s.events
}

const rawDays=35
export const rawFrom=today=>shiftDay(today,1-rawDays)
// Midnight in SF is 07:00 UTC in summer and 08:00 in winter. Check the
// target day itself, since the offset can change during retention.
function sweepAt(day){
 const target=shiftDay(day,rawDays),summer=Date.parse(target+'T07:00:00Z')
 return dayAt(summer)===target?summer:summer+3600000
}

export function schema(sql){
 sql.exec(`CREATE TABLE IF NOT EXISTS world_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, at INTEGER NOT NULL,
  kind TEXT NOT NULL, actors TEXT NOT NULL, place TEXT, ref TEXT)`)
 sql.exec('CREATE INDEX IF NOT EXISTS world_by_time ON world_events(day,at,id)')
 sql.exec(`CREATE TABLE IF NOT EXISTS world_days (
  day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, latest INTEGER,
  PRIMARY KEY(day,kind)) WITHOUT ROWID`)
}

// Bound SQL variables per statement even if dozens of residents finish
// together. A room turn commits facts, counters and game state atomically.
export function bulk(sql,statement,rows,width,suffix='',accept){
 const chunk=Math.floor(90/width)
 const tuple='('+Array(width).fill('?').join(',')+')'
 for(let i=0;i<rows.length;i+=chunk){
  const values=rows.slice(i,i+chunk)
  const result=sql.exec(statement+' VALUES '+values.map(()=>tuple).join(',')+suffix,...values.flat())
  if(accept)for(const row of result)accept(row)
 }
}
export const due=(s,now)=>!!s[pending]?.length||s.historyDue<=now
// Called inside the same storage.transactionSync as the room's KV writes.
export function append(sql,s,now){
 const today=dayAt(now),floor=rawFrom(today)
 const sweep=s.historyDue<=now
 if(sweep)sql.exec('DELETE FROM world_events WHERE day < ?',floor)
 const totals=new Map(),details=[]
 for(const {kind,at,actors,place,ref} of s[pending]||[]){
  const day=dayAt(at),key=day+kind
  if(!totals.has(key))totals.set(key,[day,kind,0,null])
  totals.get(key)[2]++
  if(kind==='skill-level'||day<floor)continue
  details.push([day,at,kind,actors,place,ref])
 }
 bulk(sql,'INSERT INTO world_events(day,at,kind,actors,place,ref)',details,6,
  ' RETURNING id,day,kind',({id,day,kind})=>{
   const total=totals.get(day+kind)
   total[3]=Math.max(total[3]||0,id)
  })
 bulk(sql,'INSERT INTO world_days(day,kind,n,latest)',[...totals.values()],4,
  ' ON CONFLICT(day,kind) DO UPDATE SET n=n+excluded.n,latest=coalesce(excluded.latest,latest)')
 // A delayed alarm can insert an earlier day than the first one on file.
 if(sweep||details.length&&(!s.historyDue||details.some(([day])=>day<today))){
  const [oldest]=sql.exec('SELECT min(day) AS day FROM world_events')
  s.historyDue=oldest?.day?sweepAt(oldest.day):undefined
 }
}
export function committed(s){delete s[pending]}
