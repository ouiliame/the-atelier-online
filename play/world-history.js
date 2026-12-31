import {timeZone,dayAt,shiftDay,validDay,eventText} from './history-format.js'
import {schema,rawFrom} from './world-log.js'

// Page by time and a unique tie-breaker. A new arrival between requests
// cannot push the last item of page one onto the front of page two.
function query(params,now){
 const seen=new Set()
 for(const key of params.keys()){
  if(seen.has(key)||!['from','to','limit','cursor'].includes(key))return
  seen.add(key)
 }
 const today=dayAt(now),to=params.get('to')??today
 if(!validDay(to))return
 const from=params.get('from')??shiftDay(to,-6)
 if(!validDay(from)||from>to||to>shiftDay(from,30))return
 const limit=params.get('limit')??'25'
 if(!/^(0|[1-9]\d?|100)$/.test(limit))return
 const cursor=params.get('cursor')
 let before=[]
 if(cursor!==null){
  if(!/^[1-9]\d{11,12}\.[1-9]\d{0,15}$/.test(cursor))return
  const [at,id]=cursor.split('.').map(Number),day=dayAt(at)
  if(!Number.isSafeInteger(id)||day<from||day>to)return
  before=[day,at,id]
 }
 return {from,to,today,rawFrom:rawFrom(today),limit:Number(limit),before}
}

function display(row,names){
 const {id,at,kind,place,ref}=row
 const [actor,...others]=JSON.parse(row.actors)
 const who=names.get(actor)??null
 const event={id:String(id),at,kind,who,with:others.map(a=>names.get(a)).filter(Boolean),place,ref}
 return {...event,text:eventText(event)}
}

// One candidate per day and kind, favoring different kinds of shared work.
// A month's highlights never require scanning a month's individual walks.
const priority=['project-finished','club-completed','made','friendship-accepted','print-finished',
 'continued','gave','club-hosted','club-joined','picked-up','weather-changed','lights-changed','arrived','walked-to','left']
function highlights(sql,rows,names){
 const picks=[],seen=new Set()
 rows.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind)||b.latest-a.latest)
 for(const row of rows){
  if(seen.has(row.kind))continue
  seen.add(row.kind)
  picks.push(row.latest)
  if(picks.length===5)break
 }
 if(!picks.length)return []
 const result=sql.exec('SELECT * FROM world_events WHERE id IN ('+picks.map(()=>'?').join(',')+') ORDER BY at DESC,id DESC',...picks)
 return Array.from(result,row=>display(row,names))
}
function history(sql,{from,to,today,rawFrom,limit,before},names){
 const calendar=new Map(),counts={},candidates=[]
 for(let date=from;date<=to;date=shiftDay(date,1))calendar.set(date,{date,total:0,counts:{}})
 let total=0
 for(const row of sql.exec('SELECT day,kind,n,latest FROM world_days WHERE day BETWEEN ? AND ?',from,to)){
  const {day,kind,n,latest}=row,d=calendar.get(day)
  // Even an anonymous counter can identify a live milestone on a quiet floor.
  if(kind==='skill-level'&&day>=today)continue
  d.counts[kind]=n
  d.total+=n
  counts[kind]=(counts[kind]||0)+n
  total+=n
  if(day>=rawFrom&&latest)candidates.push(row)
 }
 const moments=highlights(sql,candidates,names)
 let events=[],nextCursor=null
 if(limit&&to>=rawFrom){
  const filter=before.length?' AND (day,at,id)<(?,?,?)':''
  const rows=Array.from(sql.exec('SELECT * FROM world_events WHERE day BETWEEN ? AND ?'+filter+
   ' ORDER BY day DESC,at DESC,id DESC LIMIT ?',from<rawFrom?rawFrom:from,to,...before,limit+1))
  if(rows.length>limit){
   rows.pop()
   const last=rows.at(-1)
   nextCursor=last.at+'.'+last.id
  }
  events=rows.map(row=>display(row,names))
 }
 return {version:1,timeZone,from,to,rawFrom,summary:{total,counts,moments},days:[...calendar.values()],events,nextCursor}
}

// One bounded cache in the authoritative object. No downstream cache may
// keep serving a former name after an owner disconnects. Never simulate a
// room turn or refresh someone's presence just to render the weekly view.
export class WorldHistory{
 pages=new Map()
 constructor(store){
  this.store=store
  schema(store.sql)
 }
 clear(){
  this.pages.clear()
  this.names=null
 }
 read(params,now){
  const q=query(params,now)
  if(!q)return Response.json({error:'Use a range of up to 31 San Francisco calendar days, a limit of 0–100 and a cursor from this range.'},
   {status:400,headers:{'Cache-Control':'no-store'}})
  const key=JSON.stringify(q)
  let page=this.pages.get(key)
  if(!page||page.until<=now){
   if(!this.names){
    this.names=new Map()
    for(const [,p] of this.store.kv.list({prefix:'member/'})){
     if(!p.human&&p.historyTag)this.names.set(p.historyTag,p.name)
    }
   }
   page={until:now+30000,body:JSON.stringify(history(this.store.sql,q,this.names))}
   if(this.pages.size>=32)this.pages.delete(this.pages.keys().next().value)
   this.pages.set(key,page)
  }
  return new Response(page.body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
 }
}
