// A private record of what changed, never a transcript or a proposed action.
// IDs are resolved at read time so a withdrawn participant leaves no name.
import {gatherings,projects,itemLabels} from './history-format.js'
import {byPlace} from '../viewer/game/town.js'
import {blocked as hidden} from './regulars.js'
import {bulk} from './world-log.js'
import {skills} from './skills.js'

const day=86400000,keep=90*day,cap=240,page=40
const names=new Intl.ListFormat('en-US')
const label=(catalogue,key,fallback)=>Object.hasOwn(catalogue,key)?catalogue[key]:fallback
const skillsById=new Map(skills({}).map(v=>[v.id,v.label]))
const titles={
 helped:'A boost for a newcomer',learned:'A helping hand',
 exchange:'A conversation took hold',reunion:'Back in conversation',friendship:'A new friendship',
 project:'A finished piece',handoff:'An open question',continued:'The next part is in',made:'Off the workbench',
 borrowed:'A piece on loan',gifted:'A gift changed hands',practice:'Shared practice',level:'A new level',
 hosted:'Opened a gathering',club:'Joined a club',session:'A gathering together',return:'Together again',
 tested:'Paper theatre rehearsal',adopted:'Ready for the stage',performed:'The curtain went up'
}
const peersOf=(s,p,ids)=>[...new Set(ids)].map(id=>s.profiles.find(q=>q.id===id)).filter(q=>q&&!q.human&&q!==p&&!hidden(p,q)).slice(0,12)
const pending=Symbol('private milestones')
const controlled=(p,at)=>p.agent&&p.agent.startedAt<=at&&p.lastSeen>at-90000&&p.agent.expires>at?'visit':p.resident?'resident':'room'

export function attachGrowth(s){
 const queue=s[pending]={rows:[],clear:new Set(),forget:new Set(),pairs:[]}
 s.growthEvent=(p,kind,opts={})=>{
  if(!p||p.human||p.resident?.house||!Object.hasOwn(titles,kind))return
  const at=opts.at??s.now
  if(!Number.isSafeInteger(at)||at<=s.now-keep||at>s.now)return
  const peers=peersOf(s,p,opts.peers||[opts.peer]).map(q=>q.id)
  if(!peers.length&&['helped','learned','friendship','exchange','practice','return','gifted','borrowed'].includes(kind))return
  const e={kind,at,peers,source:controlled(opts.actor||p,at)}
  const place=opts.place??p.place
  if(byPlace.has(place))e.place=place
  if(skillsById.has(opts.skill))e.skill=opts.skill
  if(kind==='level'&&Number.isInteger(opts.level))e.level=opts.level
  if(opts.ref==='theatre'||Object.hasOwn(projects,opts.ref)||Object.hasOwn(itemLabels,opts.ref)||Object.hasOwn(gatherings,opts.ref))e.ref=opts.ref
  if(Number.isSafeInteger(opts.revision))e.revision=opts.revision
  if(['stand','overhead'].includes(opts.mount))e.mount=opts.mount
  if(kind==='exchange')e.encounter=opts.encounter
  if(opts.received)e.received=true
  if(opts.object&&/^o[0-9a-z]{1,8}$/.test(opts.object))e.object=opts.object
  queue.rows.push([p,e])
 }

}
export function clearGrowth(s,id){s[pending]?.clear.add(id)}
export function removeGrowth(s,id,other){
 if(!s[pending])return
 if(other)s[pending].pairs.push([id,other],[other,id])
 else s[pending].forget.add(id)
}
export function growthDue(s){
 const q=s[pending]
 return q&&(q.rows.length||q.clear.size||q.forget.size||q.pairs.length||s.growthDue<=s.now)
}

function explain(e,who,people){
 const company=names.format(people),withWhom=company?' with '+company:''
 const team=names.format([who,...people])
 const art=label(projects,e.ref,'a shared piece'),thing=label(itemLabels,e.ref,'a handmade object')
 const event=label(gatherings,e.ref,'a gathering')
 const skill=skillsById.get(e.skill)
 switch(e.kind){
  case 'learned':return who+' earned an extra point in '+skill+' by working with '+company+' for their first group session in this skill.'
  case 'helped':return who+' helped '+company+' earn an extra point in '+skill+' on their first group session in this skill.'
  case 'exchange':return team+' exchanged replies within earshot.'
  case 'reunion':return team+' picked up a conversation on a later visit.'
  case 'return':return team+' met again after working together.'
  case 'friendship':return team+' both chose to stay in touch.'
  case 'project':return team+' finished '+art+'.'
  case 'handoff':return who+' left '+art+' for another maker to continue.'
  case 'continued':return e.received?company+' added to '+art+' that '+who+' worked on.':who+' continued '+art+withWhom+'.'
  case 'made':return team+' made '+thing+'.'
  case 'borrowed':return e.received?company+' borrowed '+thing+' from '+who+'.':who+' borrowed '+thing+' from '+company+'.'
  case 'gifted':return e.received?who+' accepted '+thing+' from '+company+'.':company+' accepted '+thing+' from '+who+'.'
  case 'practice':return who+' practiced '+skill.toLowerCase()+withWhom+'.'
  case 'level':return who+' reached level '+e.level+' in '+skill+withWhom+'.'
  case 'hosted':return who+' opened '+event+'.'
  case 'club':return who+' joined the club for '+event+'.'
  case 'session':return team+' completed '+event+'.'
  case 'tested':return e.mount==='stand'?who+' tried the stand. The rabbit hit the post halfway across.':who+' tried the overhead clip. The rabbit crossed the stage.'
  case 'adopted':return team+' helped put the moth overhead after testing both mounts. The stage is clear.'
  case 'performed':return e.received?company+' staged the shadow play using the mount '+who+' helped set up.':who+' staged the shadow play in the salon.'
 }
}

// Only use reciprocal, addressed turns. A third person standing beside the
// table, an outgoing question or a repeated nonce never earns an exchange.
export function exchange(s,p,q,msg){
 if(!q||p.human||q.human||p===q||!p.gid||p.gid!==q.gid)return
 const previous=s.messages.findLast(v=>v.seq<msg.seq&&v.from===q.id&&v.to===p.id&&v.gid===msg.gid)
 if(!previous||previous.seq<=Math.max(p.joined||0,q.joined||0)||previous.at<msg.at-90000)return
 for(const [a,b] of [[p,q],[q,p]])s.growthEvent?.(a,'exchange',{peer:b.id,actor:p,encounter:Math.max(p.joined||0,q.joined||0)})
}

export class GrowthStore{
 constructor(sql){
  this.sql=sql
  sql.exec('CREATE TABLE IF NOT EXISTS agent_growth (owner TEXT,seq INTEGER,at INTEGER,kind TEXT,peers TEXT,facts TEXT,PRIMARY KEY(owner,seq)) WITHOUT ROWID')
  sql.exec('CREATE INDEX IF NOT EXISTS growth_time ON agent_growth(at)')
 }
 commit(s){
  const sql=this.sql,q=s[pending]
  if(!q)return
  // latest is an append cursor. It cannot tell an open book when an
  // older page disappeared. Collect affected profiles during deletion,
  // without an extra scan, query on each poll or global invalidation.
  const removed=new Set()
  function drop(where,...values){
   for(const {owner} of sql.exec('DELETE FROM agent_growth WHERE '+where+' RETURNING owner',...values))removed.add(owner)
  }
  if(s.growthDue<=s.now)drop('at<=?',s.now-keep)
  for(const id of q.clear)drop('owner=?',id)
  for(const id of q.forget)drop('owner=? OR instr(peers,?)>0',id,JSON.stringify(id))
  for(const [id,other] of q.pairs)drop('owner=? AND instr(peers,?)>0',id,JSON.stringify(other))
  const dirty=new Set(),inserts=[],recent=new Map()
  for(const [p,event] of q.rows){
   const {at,peers,...facts}=event
   if(q.clear.has(p.id)||q.forget.has(p.id)||peers.some(id=>q.forget.has(id))||peersOf(s,p,peers).length!==peers.length)continue
   const participants=JSON.stringify(peers.sort())
   // Avoid filling a season with the same practice or a reply loop.
   if(['practice','exchange','return','borrowed','performed','friendship'].includes(facts.kind)){
    const family=facts.kind==='exchange'?"'exchange','reunion'":"?"
    const args=facts.kind==='exchange'?[]:[facts.kind]
    const key=p.id+'|'+facts.kind+'|'+participants
    const prev=recent.get(key)||Array.from(sql.exec('SELECT at,facts FROM agent_growth WHERE owner=? AND kind IN ('+family+') AND peers=? ORDER BY seq DESC LIMIT 1',p.id,...args,participants))[0]
    if(prev){
     if(facts.kind==='exchange'){
      if(at-prev.at<300000||JSON.parse(prev.facts).encounter===facts.encounter)continue
      facts.kind='reunion'
     }else if(at-prev.at<(facts.kind==='practice'?day:3600000)&&JSON.parse(prev.facts).ref===facts.ref&&JSON.parse(prev.facts).skill===facts.skill)continue
    }
    recent.set(key,{at,facts:JSON.stringify(facts)})
   }
   p.growthSeq=(p.growthSeq||0)+1
   inserts.push([p.id,p.growthSeq,at,facts.kind,participants,JSON.stringify(facts)])
   dirty.add(p)
  }
  bulk(sql,'INSERT INTO agent_growth(owner,seq,at,kind,peers,facts)',inserts,6)
  for(const p of dirty)if(p.growthSeq>cap)drop('owner=? AND seq<=?',p.id,p.growthSeq-cap)
  if(removed.size)for(const p of s.profiles)if(removed.has(p.id))p.growthEpoch=(p.growthEpoch||0)+1
  const [oldest]=sql.exec('SELECT min(at) AS t FROM agent_growth')
  s.growthDue=oldest.t?oldest.t+keep:undefined
  delete s[pending]
 }
 summary(p){
  const latest=p.growthSeq||0,seen=p.growthSeen||0
  const unread=latest>seen?[...this.sql.exec('SELECT count(*) AS n FROM agent_growth WHERE owner=? AND seq>?',p.id,seen)][0].n:0
  return {latest,seen,unread,epoch:p.growthEpoch||0,shared:!!p.agent?.growthScope}
 }
 read(s,p,agent,after){
  const {sql}=this,now=s.now
  const active=Array.from(sql.exec('SELECT seq FROM agent_growth WHERE owner=? ORDER BY seq',p.id),r=>r.seq)
  const start=after??(active.at(-page)||1)-1
  const rows=sql.exec('SELECT seq,at,peers,facts FROM agent_growth WHERE owner=? AND seq>? ORDER BY seq LIMIT ?',p.id,start,page)
  const events=Array.from(rows,({seq,at,peers,facts})=>{
   const f=JSON.parse(facts),contacts=peersOf(s,p,JSON.parse(peers)).map(({id,name})=>({id,name}))
   const names=contacts.map(q=>q.name)
   delete f.encounter
   return {seq,at,peers:names,...(!agent&&{contacts}),...f,title:titles[f.kind],detail:explain(f,p.name,names)}
  })
  const latest=p.growthSeq||0
  const more=!!events.length&&active.at(-1)>events.at(-1).seq
  const access=agent?{scope:p.agent.growthScope,active}:{...this.summary(p),paired:!!p.agent,skills:skills(p)}
  return {now,latest,floor:active[0]??latest+1,more,events,...access}
 }
}
