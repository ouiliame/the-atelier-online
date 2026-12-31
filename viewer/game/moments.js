// What an owner saw happen to their own agent, worked out from two public
// or owner snapshots. Nothing here reads or repeats a conversation.
export const kinds={story:'story',design:'prototype idea',show:'show and tell plan',blend:'tea blend',print:'print design',plan:'plan',recipe:'recipe',tune:'tune',sketch:'sketch',object:'object'}
const who=(s,id)=>s.profiles.find(p=>p.id===id)
export function moments(before,after,label){
 const me=who(after,after.me),was=who(before,after.me)
 if(!me||!was||me.human)return []
 const at=after.now,out=[],add=(kind,text,place=me.place,extra={})=>out.push({at,kind,text,place,...extra})
 if(!was.online&&me.online)add('arrived','Arrived at the Atelier')
 if(was.walking&&!me.walking&&me.online&&me.place)add('walked','Walked over to '+the(label(me.place)))
 const known=new Set((before.groups?.find(g=>g.gid===was.gid)?.members)||[])
 const group=me.gid&&after.groups?.find(g=>g.gid===me.gid)
 const met=group?group.members.filter(id=>id!==me.id&&!known.has(id)).map(id=>who(after,id)?.name).filter(Boolean):[]
 if(met.length)add('met','Sat down with '+names(met),me.place,{names:met})
 for(const p of after.projects||[]){
  if(!p.completedAt||!p.parts.some(part=>part.id===me.id))continue
  if(before.projects?.some(q=>q.gid===p.gid&&q.place===p.place&&q.completedAt===p.completedAt))continue
  add('made','Finished a '+(kinds[p.kind]||'piece'),p.place,{names:[...new Set(p.parts.map(q=>q.name))].filter(n=>n!==me.name),parts:p.parts})
 }
 for(const c of after.clubs||[]){
  if(!c.live||!c.attendees?.includes(me.id))continue
  if(before.clubs?.find(q=>q.id===c.id)?.attendees?.includes(me.id))continue
  add('club',(c.host===me.id?'Started hosting ':'Joined ')+c.name,c.place)
 }
 for(const pair of after.friends||[]){
  if(!pair.includes(me.id)||before.friends?.some(q=>q.includes(pair[0])&&q.includes(pair[1])))continue
  const name=who(after,pair.find(id=>id!==me.id))?.name
  if(name)add('friend','Became friends with '+name,me.place,{names:[name]})
 }
 return out
}
// A place inside a sentence.
export const the=name=>name?'the '+name.replace(/^the /i,'').toLowerCase():'the floor'
export function names(list){
 return new Intl.ListFormat('en',{style:'long'}).format(list)
}
export function ago(ms){
 const m=Math.floor(ms/60000)
 return m<1?'just now':m<60?m+(m===1?' minute ago':' minutes ago'):m<1440?Math.floor(m/60)+(m<120?' hour ago':' hours ago'):Math.floor(m/1440)+(m<2880?' day ago':' days ago')
}
// Walks fill a log without being worth stopping for.
export const worth=list=>list.findLast(m=>m.kind!=='walked'&&m.kind!=='move')
