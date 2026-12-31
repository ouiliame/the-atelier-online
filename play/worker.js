export { SocialRoom } from './social-room.js'
import { FragRoom } from './frag-room.js'
import { moves, energy, guard } from '../viewer/game/combat.js'
import { DurableObject } from 'cloudflare:workers'
import { skills, quests, level, perks, recipes, printMs, stackLimit, consumables, bonusXP, focusMs, meditationMs } from '../viewer/game/skills.js'
import { chairIndices, chairHomes, applyChairs, validateChair, chairAtDesk } from '../viewer/game/chairs.js'
import { props, placeProp } from '../viewer/game/props.js'
import { shades } from '../viewer/game/windows.js'
import { slots } from '../viewer/game/surfaces.js'
import { move, spawns, seats, spots, duelPads, isTeaSeat, teaDoors } from '../viewer/game/floor.js'

const isMatch=route=>route==='/frag'||route==='/frag-status'
const fragName='after-hours'
const MAX=12, ttl=45000, profileAge=30*86400000, metresPerMs=.0046
// Approach points are walkable. These operator poses can be inside a furniture
// collision shape, so keep the original pose until the interaction has ended.
const stations={
 piano:{x:13.62,z:-4.18,yaw:0},
 printer:{x:20.27,z:-16.61,yaw:Math.PI/2},
 easel:{x:9.17,z:-4.82,yaw:-.57}
}
const lights=['morning','amber','sunset','dusk','rain'], partyTime=180000
const blankSkills=Object.fromEntries(Object.keys(skills).map(k=>[k,0]))
const met=(totals,q)=>Object.entries(q.requires).every(([s,n])=>totals[s]>=n)
const pack=({xp,wins,skills,inventory,completed,boost})=>({
 xp,wins,skills,inventory,completed,boost,items:Object.keys(inventory)
})
function take(r,name){
 if(--r.inventory[name]===0)delete r.inventory[name]
}
function add(r,name,n=1){
 r.inventory[name]=Math.min(stackLimit,(r.inventory[name]||0)+n)
}
const response=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
const clean=(s,n)=>typeof s==='string'?Array.from(s.replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/g,' ')).slice(0,n).join(''):''
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const shadeById=new Map(shades.map(s=>[s.id,s]))
const displaySlots=new Map(slots.map(slot=>[slot.id,slot]))
const objects=new Map(props.map(object=>[object.id,object]))
const near=(a,b)=>distance(a,b)<=4.2
const turn=yaw=>(yaw+Math.PI/4)%(2*Math.PI)
function overlap(a,x,b,y){
 if(Math.abs(x.y-y.y)>=(a.sy+b.sy)*.44)return false
 const width=(p,pose,d)=>Math.abs(Math.cos(pose.yaw||0))*p[d]+Math.abs(Math.sin(pose.yaw||0))*p[d==='sx'?'sz':'sx']
 return Math.abs(x.x-y.x)<.41*(width(a,x,'sx')+width(b,y,'sx'))&&
        Math.abs(x.z-y.z)<.41*(width(a,x,'sz')+width(b,y,'sz'))
}
const actions={wave:2.25,bow:1.9,dance:0,meditate:0}
// Action, seconds, confirmation, skill, optional item. Physical stations
// credit their activity on completion. The printer keeps running after use.
const uses={
 plant:['water',3.6,'Watered the plant','botany'],
 coffee:['coffee',3,'Made coffee','hosting'],
 snacks:['snack',2.8,'Picked up a vegan snack','hosting','Vegan snack'],
 printer:['print',4],
 piano:['play',7,'Playing the piano','music'],
 easel:['paint',5,'Sketching at the easel','art','Studio sketch'],
 tea:['meditate',0,'Joined the tea circle'],
 salon:['dance',0,'Started dancing','hosting'],
 welcome:['host',3,'Welcomed guests','hosting'],
 lamp:['tune',1.3],window:['tune',1.3],
 projector:['tune',1.7,'Changed the slide','hosting'],
 speaker:['mix',3,'Adjusted the speakers','music'],
 sound:['mix',4,'Mixed a track','music'],
 bar:['host',3,'Served drinks','hosting'],
 sink:['tune',2,'Washed up','hosting'],
 dishwasher:['tune',2,'Loaded the dishwasher','hosting'],
 microwave:['tune',2,'Warmed up lunch','hosting','Warm lunch'],
 fridge:['coffee',3,'Grabbed a cold drink','hosting','Iced tea'],
 taps:['coffee',3,'Filled a glass','hosting','Sparkling water'],
 toaster:['snack',2.5,'Made toast','hosting','Toast'],
 fruit:['snack',2.8,'Picked up some fruit','hosting','Orange'],
 recycle:['tune',1.8,'Sorted the recycling','hosting'],
 copier:['tune',3,'Printed a poster','art','Studio poster'],
 board:['paint',4,'Sketched on the board','art'],
 note:['paint',4,'Sketched in a notebook','art'],
 books:['read',6,'Read a few pages','focus']
}
const view=p=>({id:p.id,name:p.name,style:p.style,x:p.x,z:p.z,yaw:p.yaw,action:p.action,at:p.at,until:p.until,mic:p.mic,seat:p.seat,wins:p.wins,xp:p.xp,sword:level(p.skills?.swordplay),making:level(p.skills?.making)})
function set(p,action='idle',seconds=0,now=Date.now()){
 delete p.practice
 p.action=action;p.at=now;p.until=seconds?p.at+seconds*1000:0
 if(action==='work')p.practice={due:p.at+focusMs(level(p.skills?.focus)),skill:'focus',kind:'work'}
 if(action==='meditate'||action==='sit'&&isTeaSeat(p.seat))p.practice={due:p.at+meditationMs(level(p.skills?.meditation)),skill:'meditation',kind:'meditate'}
}
function place(p,q){p.x=q.x;p.z=q.z;p.yaw=q.yaw}
function stand(p){
 if(p.back)place(p,p.back)
 p.back=null;p.seat=null;delete p.station;set(p)
}
function remember(p){if(!p.back)p.back={x:p.x,z:p.z,yaw:p.yaw}}
const cookie=request=>request.headers.get('Cookie')?.match(/(?:^|; *)atelier_guest=([a-f0-9-]{36})(?:;|$)/)?.[1]
export default {
 async fetch(request,env){
  const url=new URL(request.url)
  if(url.pathname==='/'&&['frag','tea'].includes(url.searchParams.get('mode'))){
   url.pathname='/play'
   return Response.redirect(url.toString(),302)
  }
  if(url.pathname.startsWith('/api/rooms/')){
   const roomId=url.pathname.match(/^\/api\/rooms\/(atelier)\/[a-z]+$/)?.[1]
   if(!roomId)return response({error:'This space has moved. Visit /rooms to join the shared floor.'},404)
   const origin=request.headers.get('Origin')
   if(origin!==null&&origin!==url.origin)return response({error:'Origin refused'},403)
   if(request.method==='POST'){
    if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')
     return response({error:'Expected application/json.'},415)
    if(Number(request.headers.get('Content-Length'))>8192)return response({error:'Request too large.'},413)
   }
   // All visitors share one floor. Never forward legacy rooms' profiles,
   // chat or owner credentials to it. No studio cookie, voice channel or game
   // inventory is ever passed to the agents' social space.
   const headers=new Headers()
   for(const h of ['Content-Type','Authorization'])if(request.headers.has(h))headers.set(h,request.headers.get(h))
   return env.SOCIAL.get(env.SOCIAL.idFromName(roomId)).fetch(new Request(request,{headers}))
  }
  const frag=isMatch(url.pathname)
  if(!frag&&url.pathname!='/live'&&url.pathname!='/status')return env.ASSETS.fetch(request)
  if(request.method!=='GET')return response({error:'GET required'},405)
  if(url.pathname==='/live'||url.pathname==='/frag'){
   if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return response({error:'WebSocket required'},426)
   if(request.headers.get('Origin')!==url.origin)return response({error:'Origin refused'},403)
  }
  if(frag)return env.ARENA.get(env.ARENA.idFromName(fragName)).fetch(request)
  // This is the original storage partition. A title change must not reset guest progress.
  const room=env.ROOM.get(env.ROOM.idFromName('seventh-floor'))
  const res=await room.fetch(request)
  if(url.pathname==='/live'||cookie(request))return res
  const out=new Response(res.body,res)
  out.headers.append('Set-Cookie','atelier_guest='+crypto.randomUUID()+'; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict'+(url.protocol==='https:'?'; Secure':''))
  return out
 }
}
// Separate classes keep the studio's hibernating sockets and inventory
// out of the arena, including while Worker versions roll out independently.
export class AfterHours extends DurableObject {
 constructor(ctx,env){
  super(ctx,env)
  this.match=new FragRoom()
 }
 fetch(request){return this.match.fetch(request)}
}

export class AtelierRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env)
  this.players=new Map()
  this.storage=ctx.storage
  this.kv=ctx.storage.kv
  this.world={print:0,recipe:recipes[0].name,printMs:printMs(1),printedBy:'',water:0,waters:{},party:0,host:null,light:'amber',track:0,slide:0,sketch:null,placed:{},chairs:{},props:{},shades:{},...this.kv.get('world')}
  applyChairs(this.world.chairs)
  this.arena=null
  for(const ws of ctx.getWebSockets()){
   const p=ws.deserializeAttachment()
   if(!p||ws.readyState!==WebSocket.OPEN)continue
   // Timed strikes cannot be resumed if a Worker was replaced mid-match.
   if(p.fighting){stand(p);p.fighting=false;ws.serializeAttachment(p)}
   if(!p.key){
    p.key='session/'+p.id
    this.kv.put(p.key,{xp:p.xp,wins:p.wins,skills:p.skills,items:p.items||[]})
   }
   // Migrate an in-flight legacy vase before retiring the per-socket timer.
   if(p.vaseAt&&!this.kv.get('print-job')){
    this.kv.put('print-job',{key:p.key,id:p.id,recipe:recipes[0].name,xp:recipes[0].xp,due:p.vaseAt})
    ctx.waitUntil(ctx.storage.setAlarm(p.vaseAt))
   }
   delete p.vaseAt;delete p.items;delete p.credits
   const {xp,wins,skills}=this.profile(p.key)
   Object.assign(p,{xp,wins,skills})
   ws.serializeAttachment(p)
   this.players.set(p.id,{p,ws})
  }
  // Timers are process-local. Deadlines survive hibernation on the socket.
  for(const {p} of this.players.values())this.schedule(p)
  this.partyTimer()
  this.printer()
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'))
 }
 send(ws,msg){try{ws.send(JSON.stringify(msg))}catch{}}
 all(msg,except){const data=JSON.stringify(msg);for(const {ws} of this.players.values())if(ws!==except)try{ws.send(data)}catch{}}
 notice(ws,text){this.send(ws,{type:'notice',text})}
 save(p,broadcast=true){
  const ws=this.players.get(p.id)?.ws
  if(!ws)return
  ws.serializeAttachment(p)
  this.schedule(p)
  if(broadcast)this.all({type:'player',player:view(p)})
 }
 publish(){
  this.kv.put('world',this.world)
  this.all({type:'world',world:this.world})
 }
 mine(key){
  // Ownership never enters the public world, a player view, or an edit log.
  return this.kv.get('owned/'+key)||[]
 }
 syncMine(key,slots){
  for(const {p,ws} of this.players.values())if(p.key===key)this.send(ws,{type:'mine',slots})
 }
 edit(p,ws,m,now){
  // The room sends complete world snapshots. Keep rapid turn clicks usable
  // without letting drag samples generate a constant stream of snapshots.
  const client=this.players.get(p.id)
  const allowed=Math.min(10,(client.edits??10)+Math.max(0,now-(client.editAt||now))*.004)
  client.editAt=now
  if(allowed<1){client.edits=allowed;return this.notice(ws,'Wait a moment before moving another object.')}
  client.edits=allowed-1
  if(m.type==='chair')return this.chair(p,ws,m)
  if(m.type==='shade')return this.shade(p,ws,m)
  if(m.type==='prop')return this.prop(p,ws,m)
  this.piece(p,ws,m)
 }
 piece(p,ws,m){
  const slot=displaySlots.get(m.slot)
  if(!slot||!near(p,slot))return this.notice(ws,'Move closer to the display spot.')
  const creating=m.type==='place',action=creating?'place':m.action
  const current=this.world.placed[slot.id]
  if(creating){
   if(!p.key.startsWith('guest/'))return this.notice(ws,'Enable site cookies before placing a print you may want to collect later.')
   if(!recipes.some(r=>r.name===m.item))return this.notice(ws,'Choose a 3D print from your inventory.')
   if(current)return this.notice(ws,'This spot already has a print.')
  }else{
   if(!current||current.rev!==m.rev)return this.notice(ws,'That display has changed. Select the print again.')
   if(!['take','move','turn','switch'].includes(action))return
   if(action==='switch'&&current.item!=='Moon lamp')return this.notice(ws,'Only the Moon lamp has a switch.')
  }
  const dest=action==='move'?displaySlots.get(m.to):slot
  if(action==='move'){
   if(!dest||!near(p,dest))return this.notice(ws,'Choose a display spot within reach.')
   if(this.world.placed[dest.id])return this.notice(ws,'This spot already has a print.')
  }
  let updated,owned,account
  const error=this.storage.transactionSync(()=>{
   const placement={...this.world.placed}
   // A slot can be emptied and filled again. Never recycle a revision after
   // a take or a move or a delayed click could modify a different print.
   const rev=Math.max(this.kv.get('display-revision')||0,current?.rev||0)+1
   if(creating||action==='move'||action==='take'){
    const mine=new Set(this.mine(p.key))
    if(!creating&&!mine.has(slot.id))return 'Only the owner can move or collect this print.'
    mine.delete(slot.id)
    if(action!=='take')mine.add(dest.id)
    owned=[...mine]
    if(creating||action==='take'){
     account=this.profile(p.key)
     if(creating){
      if(!account.inventory[m.item])return 'That print is no longer in your inventory.'
      take(account,m.item)
     }else{
      if(!this.roomFor(p.key,account,current.item))return 'Make space in your inventory before collecting this print.'
      add(account,current.item)
     }
     this.write(p.key,account)
    }
    if(owned.length)this.kv.put('owned/'+p.key,owned)
    else this.kv.delete('owned/'+p.key)
   }
   delete placement[slot.id]
   if(creating)placement[slot.id]={item:m.item,by:p.name,on:m.item==='Moon lamp',yaw:slot.yaw||0,rev}
   else if(action!=='take'){
    const piece={...current,rev}
    if(action==='switch')piece.on=!piece.on
    if(action==='turn')piece.yaw=turn(piece.yaw)
    placement[dest.id]=piece
   }
   updated={...this.world,placed:placement}
   this.kv.put('display-revision',rev)
   this.kv.put('world',updated)
  })
  if(error)return this.notice(ws,error)
  this.world=updated
  if(account)this.syncBalance(p.key,account)
  if(owned)this.syncMine(p.key,owned)
  this.all({type:'world',world:this.world})
 }
 roomFor(key,account,item){
  // A printer in progress has already reserved one place in its stack.
  const job=this.kv.get('print-job')
  const reserved=Number(job?.key===key&&job.recipe===item)
  return (account.inventory[item]||0)+reserved<stackLimit
 }
 chair(p,ws,m){
  const {index}=m,chairs=this.world.chairs
  if(!chairIndices.includes(index)||m.reset!==undefined&&typeof m.reset!=='boolean')return
  const current=chairs[index]||chairHomes[index]
  if(m.rev!==(current.rev||0))return this.notice(ws,'The chair moved. Select it again.')
  if(!near(p,current))return this.notice(ws,'Move closer to the chair.')
  for(const {p:q} of this.players.values())if(q.seat===index)return this.notice(ws,'Someone is sitting there.')
  const {x,z,yaw}=m.reset?chairHomes[index]:m
  if(![x,z,yaw].every(Number.isFinite))return this.notice(ws,'Choose a spot on the floor.')
  const next={x,z,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),rev:m.rev+1}
  if(!m.reset&&(!near(p,next)||distance(current,next)>6))return this.notice(ws,'Choose a spot closer to you.')
  const error=validateChair(index,next,chairs)
  if(error)return this.notice(ws,error)
  for(const {p:q} of this.players.values()){
   // A player standing up or finishing a station must have somewhere to land.
   if(distance(q,next)<.57||(q.back&&distance(q.back,next)<.57))return this.notice(ws,'Leave room for the people nearby.')
  }
  const changed={...chairs,[index]:next}
  this.world={...this.world,chairs:changed}
  applyChairs(changed)
  this.publish()
 }
 shade(p,ws,m){
  const window=shadeById.get(m.id)
  if(!window)return
  if(!near(p,window))return this.notice(ws,'Move closer to the window.')
  const previous=this.world.shades[window.id]||{closed:false,rev:0}
  if(m.rev!==previous.rev)return this.notice(ws,'The shade has moved. Select it again.')
  const next={closed:!previous.closed,rev:previous.rev+1}
  this.world={...this.world,shades:{...this.world.shades,[window.id]:next}}
  this.publish()
 }
 prop(p,ws,m){
  const entry=objects.get(m.id)
  if(!entry||!entry.actions.includes(m.action))return
  const home={x:entry.x,y:entry.y,z:entry.z,yaw:0,on:false,open:false,rev:0}
  const current=this.world.props[entry.id]||home
  if(m.rev!==current.rev)return this.notice(ws,'This object changed. Select it again.')
  if(!near(p,current))return this.notice(ws,'Move closer to the object.')
  let next={...current}
  switch(m.action){
   case 'switch':next.on=!next.on;break
   case 'open':next.open=!next.open;break
   case 'turn':next.yaw=turn(next.yaw);break
   case 'reset':next=home;break
   case 'move':{
    // Only authored landing positions are allowed. A browser-supplied
    // transform must never become a free-floating object in the room.
    if(['x','y','z','yaw'].some(k=>Object.hasOwn(m,k)))return
    const landing=placeProp(entry,current)
    if(!landing||![landing.x,landing.y,landing.z].every(Number.isFinite))return this.notice(ws,'There is no free spot here.')
    // Shelf to island presets can span the kitchen. The selected object's
    // reach is always checked above and both endpoints come from the registry.
    if(distance(current,landing)>6)return this.notice(ws,'This preset is too far away.')
    next.x=landing.x;next.y=landing.y;next.z=landing.z
    break
   }
   default:return
  }
  if(m.action==='move'||m.action==='reset'){
   for(const other of props){
    if(other===entry)continue
    const state=this.world.props[other.id]
    // A reset retains its revision, but must leave the same clearance as a
    // never-edited prop. Only displaced or rotated objects add obstacles.
    if(!state||(!state.yaw&&state.x===other.x&&state.y===other.y&&state.z===other.z))continue
    if(overlap(entry,next,other,state)&&!overlap(entry,home,other,other))return this.notice(ws,'Another object is in the way.')
   }
  }
  next={...next,rev:current.rev+1}
  this.world={...this.world,props:{...this.world.props,[entry.id]:next}}
  this.publish()
 }
 partyTimer(){
  clearTimeout(this.partyTimeout)
  if(!this.world.party)return
  const remaining=this.world.party+partyTime-Date.now()
  if(remaining>0)this.partyTimeout=setTimeout(()=>this.partyTimer(),remaining)
  else this.stopParty()
 }
 stopParty(){
  clearTimeout(this.partyTimeout)
  this.world.party=0;this.world.host=null
  this.publish()
 }
 schedule(p){
  const entry=this.players.get(p.id)
  if(!entry)return
  const until=typeof p.seat==='string'?p.until:0
  const due=Math.min(until||Infinity,p.practice?.due||Infinity)
  if(entry.due===due)return
  clearTimeout(entry.timer)
  entry.due=due
  if(!Number.isFinite(due))return
  const finish=()=>{
   if(this.players.get(p.id)!==entry||entry.due!==due)return
   entry.due=0
   if(entry.ws.readyState!==WebSocket.OPEN)return this.leave(entry.ws)
   const now=Date.now()
   if(p.practice&&now>=p.practice.due){
    const {skill,collect,kind}=p.practice
    delete p.practice
    if(kind)this.credit(p,kind,skill,collect)
    else this.score(p,skill,5)
   }
   if(typeof p.seat==='string'&&p.until&&now>=p.until)stand(p)
   this.save(p)
  }
  const delay=due-Date.now()
  if(delay<=0)finish()
  else entry.timer=setTimeout(finish,delay)
 }
 // On each new profile, advance a bounded sweep across older entries. The
 // cookie expires after 30 days. A socket lacking it keeps only session XP.
 prune(){
  const now=Date.now(),startAfter=this.kv.get('guest-cursor')
  const batch=[...this.kv.list({prefix:'guest/',startAfter,limit:6})]
  for(const [key,record] of batch){
   if(!record.savedAt)this.kv.put(key,{...record,savedAt:now})
   else if(now-record.savedAt>profileAge&&!this.mine(key).length)this.kv.delete(key)
  }
  if(batch.length===6)this.kv.put('guest-cursor',batch[5][0])
  else if(startAfter)this.kv.delete('guest-cursor')
 }
 // Room messages, timer completions and alarm callbacks all update the same
 // record. No balances from player attachments or the browser enter a transfer.
 profile(key){
  const old=this.kv.get(key)||{}
  const inventory=Object.create(null)
  if(old.inventory){
   for(const [name,n] of Object.entries(old.inventory)){
    if(Number.isSafeInteger(n)&&n>0)inventory[name]=n
   }
  }else{
   // Older guest records contained one copy of each collected item.
   for(const name of old.items||[])if(typeof name==='string')inventory[name]=1
  }
  const totals={...blankSkills,...old.skills}
  const completed=old.completed||quests.filter(q=>inventory[q.reward]||met(totals,q)).map(q=>q.reward)
  return {xp:old.xp||0,wins:old.wins||0,skills:totals,inventory,completed,
   milestones:old.milestones||[],credits:old.credits||{},boost:old.boost||null,savedAt:old.savedAt}
 }
 write(key,r){
  if(!r.savedAt&&key.startsWith('guest/'))this.prune()
  r.savedAt=Date.now()
  this.kv.put(key,r)
 }
 syncBalance(key,r,scoreId,award){
  for(const {p,ws} of this.players.values()){
   if(p.key!==key||ws.readyState!==WebSocket.OPEN)continue
   const changed=p.xp!==r.xp
   p.xp=r.xp;p.wins=r.wins;p.skills=r.skills
   ws.serializeAttachment(p)
   const scored=award&&p.id===scoreId
   this.send(ws,{type:scored?'score':'inventory',...pack(r),...(scored?award:{})})
   if(changed&&p.id!==scoreId)this.all({type:'player',player:view(p)})
  }
 }
 credit(p,kind,skill,collect){
  this.score(p,skill,5,collect,false,kind)
 }
 // Only server-verified interactions call this method. The same guest in
 // multiple tabs shares activity cooldowns, consumables and milestone flags.
 score(p,skill,pts,collect='',win=false,kind=''){
  if(!this.players.has(p.id))return
  let r,award
  this.storage.transactionSync(()=>{
   r=this.profile(p.key)
   award=this.earn(r,skill,pts,collect,win,kind)
   if(award)this.write(p.key,r)
  })
  if(award)this.syncBalance(p.key,r,p.id,award)
 }
 earn(r,skill,pts,collect='',win=false,kind=''){
  const now=Date.now(),rank=level(r.skills[skill])
  if(kind&&kind!=='plant'&&r.credits[kind]>now)return
  if(r.boost===skill){pts+=bonusXP;r.boost=null}
  if(rank>=4&&(skill==='music'||skill==='art'))pts+=3
  r.xp+=pts
  r.wins+=Number(win)
  r.skills[skill]+=pts
  // A level-up can shorten the next session immediately. Use the new
  // duration for its cooldown so a consecutive session always gets credit.
  if(kind&&kind!=='plant'){
   const next=level(r.skills[skill])
   const delay=kind==='work'?focusMs(next):kind==='meditate'?meditationMs(next):
    skill==='hosting'&&next>=4?30000:60000
   r.credits[kind]=now+delay
  }
  if(collect)add(r,collect,kind==='easel'&&rank>=2?2:1)
  if(rank>=2){
   const extra={piano:'Rehearsal pass',plant:'Mint tea',coffee:'House coffee',work:'Sketch pencil',meditate:'Practice token'}[kind]
   if(extra)add(r,extra)
  }
  for(const q of quests){
   if(!r.completed.includes(q.reward)&&met(r.skills,q)){
    add(r,q.reward)
    r.completed.push(q.reward)
   }
  }
  for(const [key,list] of Object.entries(perks)){
   for(const {level:required,reward} of list){
    if(reward&&level(r.skills[key])>=required&&!r.milestones.includes(reward)){
     add(r,reward)
     r.milestones.push(reward)
    }
   }
  }
  return {skill,pts}
 }
 give(p,ws,m){
  const {to,item,amount}=m,other=this.players.get(to)
  if(amount!==1||typeof item!=='string'||!item||item.length>128)return this.notice(ws,'Choose one item to give.')
  if(!other||other.ws.readyState!==WebSocket.OPEN)return this.notice(ws,'That guest has left.')
  const q=other.p
  if(p.key===q.key)return this.notice(ws,'Choose another guest.')
  if(distance(p,q)>4)return this.notice(ws,'Move within four metres to give a gift.')
  let sender,recipient
  const error=this.storage.transactionSync(()=>{
   sender=this.profile(p.key)
   recipient=this.profile(q.key)
   if(!sender.inventory[item])return 'That item is no longer in your inventory.'
   if(!this.roomFor(q.key,recipient,item))return q.name+' has a full stack of '+item+'.'
   take(sender,item)
   add(recipient,item)
   this.write(p.key,sender)
   this.write(q.key,recipient)
  })
  if(error)return this.notice(ws,error)
  p.giftAt=Date.now()+350
  this.syncBalance(p.key,sender)
  this.syncBalance(q.key,recipient)
  this.notice(ws,'Gave '+item+' to '+q.name+'.')
  this.notice(other.ws,p.name+' gave you '+item+'.')
 }
 consume(p,ws,item){
  if(typeof item!=='string'||!Object.hasOwn(consumables,item))return this.notice(ws,'This item is a keepsake.')
  let r
  const error=this.storage.transactionSync(()=>{
   r=this.profile(p.key)
   if(!r.inventory[item])return 'That item is no longer in your inventory.'
   if(r.boost)return 'Use your '+skills[r.boost]+' bonus first.'
   r.boost=consumables[item]
   take(r,item)
   this.write(p.key,r)
  })
  if(error)return this.notice(ws,error)
  this.syncBalance(p.key,r)
  this.notice(ws,'Your next '+skills[r.boost]+' activity earns '+bonusXP+' extra XP.')
 }
 startPrint(p,ws,name,now){
  const spec=name===undefined?recipes[0]:recipes.find(recipe=>recipe.name===name)
  if(!spec)return this.notice(ws,'Choose a recipe from the printer.')
  const r=this.profile(p.key),rank=level(r.skills.making)
  if(rank<spec.level)return this.notice(ws,spec.name+' unlocks at 3D Printing level '+spec.level+'.')
  if(r.inventory[spec.name]>=stackLimit)return this.notice(ws,'Give away a '+spec.name+' to free a slot.')
  const duration=printMs(rank),due=now+duration
  const job={key:p.key,id:p.id,recipe:spec.name,xp:spec.xp,due}
  Object.assign(this.world,{print:now,recipe:spec.name,printMs:duration,printedBy:p.name})
  this.storage.transactionSync(()=>{
   this.kv.put('world',this.world)
   this.kv.put('print-job',job)
  })
  // A timer keeps the live room responsive. The alarm also runs with no
  // guests connected, and a restart can recover the durable job on its own.
  this.ctx.waitUntil(this.storage.setAlarm(due))
  this.printer()
  this.all({type:'world',world:this.world})
  return spec.name+' will be ready in '+duration/1000+' seconds.'
 }
 alarm(){this.printer()}
 printer(){
  clearTimeout(this.printTimer)
  const job=this.kv.get('print-job')
  if(!job)return
  const remaining=job.due-Date.now()
  if(remaining>0){
   this.printTimer=setTimeout(()=>this.printer(),remaining)
   return
  }
  let r,award
  const online=[...this.players.values()].filter(({p})=>p.key===job.key)
  this.storage.transactionSync(()=>{
   // Dequeue and award together. A second alarm or reconnect cannot pay twice.
   this.kv.delete('print-job')
   if(!online.length&&job.key.startsWith('session/'))return
   r=this.profile(job.key)
   award=this.earn(r,'making',job.xp,job.recipe)
   this.write(job.key,r)
  })
  if(!award)return
  const owner=online.find(({p})=>p.id===job.id)||online[0]
  this.syncBalance(job.key,r,owner?.p.id,award)
  if(owner){
   this.all({type:'player',player:view(owner.p)})
   this.notice(owner.ws,'Print complete. You earned '+award.pts+' XP and added '+job.recipe+' to your inventory.')
  }
 }
 fetch(request){
  const url=new URL(request.url)
  if(url.pathname!=='/live'&&url.pathname!=='/status')return response({error:'Unknown room'},404)
  if(url.pathname==='/status')return response({online:this.players.size,capacity:MAX})
  const [client,ws]=Object.values(new WebSocketPair())
  if(this.players.size>=MAX){
   ws.accept();ws.close(4001,'The floor is full. Try again shortly.')
   return new Response(null,{status:101,webSocket:client})
  }
  const id=crypto.randomUUID().slice(0,10)
  const guest=cookie(request),key=guest?'guest/'+guest:'session/'+id
  this.printer()
  const profile=this.profile(key)
  const name=clean(url.searchParams.get('name'),18)||'Guest'
  const style=Number(url.searchParams.get('style'))
  const entry=url.searchParams.get('arrival')==='tea'?[...teaDoors,...spawns]:spawns
  const pose=entry.find(s=>[...this.players.values()].every(({p})=>distance(p,s)>.74))||spawns[this.players.size%spawns.length]
  const p={id,key,name,style:Number.isInteger(style)&&style>=0&&style<8?style:0,xp:profile.xp,wins:profile.wins,skills:profile.skills,seat:null,mic:false,last:Date.now()-120,tokens:100,refill:Date.now(),chat:0,seq:0}
  place(p,pose);set(p)
  this.ctx.acceptWebSocket(ws)
  this.players.set(id,{ws,p})
  this.save(p,false)
  this.send(ws,{type:'welcome',id,now:Date.now(),players:[...this.players.values()].map(o=>view(o.p)),world:this.world,...pack(profile),mine:this.mine(key),arena:this.arena})
  this.all({type:'join',player:view(p)},ws)
  return new Response(null,{status:101,webSocket:client})
 }
 webSocketMessage(ws,raw){
  const id=ws.deserializeAttachment()?.id
  const p=this.players.get(id)?.p
  if(!p||typeof raw!=='string'||raw.length>16384){ws.close(1009,'Invalid message');return}
  const now=Date.now()
  p.tokens=Math.min(100,p.tokens+(now-p.refill)*.045);p.refill=now
  if(--p.tokens<0){if(p.tokens< -30)ws.close(1008,'Slow down');return}
  let m
  try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m!=='object')return
  if(m.type==='give'&&now<(p.giftAt||0))return
  if(m.type==='give')return this.give(p,ws,m)
  if(m.type==='consume')return this.consume(p,ws,m.item)
  if(m.type==='move'){
   if(p.fighting||p.seat!=null||![m.x,m.z,m.yaw].every(Number.isFinite)||!Number.isSafeInteger(m.seq)||m.seq<=p.seq)return
   // Carry up to 250 ms of motion credit across packet jitter. A fixed
   // allowance per packet would make speed depend on the sender's frame rate.
   const d=distance(p,m), cap=Math.min(1.15,Math.max(0,now-p.last)*metresPerMs)
   if(!Number.isFinite(d))return
   const scale=d>cap?cap/d:1
   const q=move(p.x,p.z,(m.x-p.x)*scale,(m.z-p.z)*scale)
   if(distance(p,q)>.0001&&p.action!=='idle')set(p)
   p.x=q.x;p.z=q.z;p.yaw=m.yaw%(Math.PI*2);p.seq=m.seq
   p.last=now-Math.max(0,cap-d)/metresPerMs
   this.save(p,false)
   this.all({type:'move',id,x:p.x,z:p.z,yaw:p.yaw,action:p.action},ws)
   if(distance(p,m)>.055)this.send(ws,{type:'fix',x:p.x,z:p.z,seq:m.seq})
   return
  }
  if(m.type==='signal'){
   const other=this.players.get(m.to)
   if(other&&other.p!==p&&(p.mic||other.p.mic)&&m.data&&typeof m.data==='object')this.send(other.ws,{type:'signal',from:id,data:m.data})
   return
  }
  if(m.type==='mic'){p.mic=m.on===true;this.save(p);return}
  if(m.type==='chat'){
   const text=clean(m.text,180)
   if(!text||p.chat>now)return
   p.chat=now+550;this.save(p,false);this.all({type:'chat',id,name:p.name,text});return
  }
  if(m.type==='sync'){this.send(ws,{type:'sync',now});return}
  // Combat has its own cooldowns. Never drop an attack queued immediately
  // after an accepted invitation, or a parry reacting to that first swing.
  if(m.type==='leaveArena'){if(p.fighting)this.end(null,'Practice ended');return}
  if(p.fighting){
   if(typeof m.type==='string'&&(m.type==='auto'||m.type==='hold'||Object.hasOwn(moves,m.type)))this.fence(p,m.type)
   return
  }
  if(['place','piece','chair','prop','shade'].includes(m.type))return this.edit(p,ws,m,now)
  if(m.type==='stand'){stand(p);this.save(p);return}
  if(now<(p.next||0))return
  p.next=now+90
  if(m.type==='challenge')return this.challenge(p,ws,m.to)
  if(m.type==='answer')return this.answer(p,ws,m)
  if(m.type==='arena'){this.joinArena(p,ws,m.solo===true);return}
  if(m.type==='sit'){
   const seat=Number.isInteger(m.index)&&seats[m.index]
   if(!seat||distance(p,seat)>2.65)return this.notice(ws,'Move closer to a chair')
   for(const {p:q} of this.players.values())if(q.seat===m.index)return this.notice(ws,'Someone is sitting there')
   if(p.seat!=null)return
   remember(p);place(p,seat);p.seat=m.index;set(p,chairAtDesk(m.index,this.world.chairs)?'work':'sit');this.save(p);return
  }
  if(p.seat!=null)return
  if(m.type==='act'&&typeof m.action==='string'&&Object.hasOwn(actions,m.action)){set(p,m.action,actions[m.action]);this.save(p);return}
  if(m.type==='use'){
   if(!Number.isInteger(m.index))return
   let spot=spots[m.index]
   if(!spot||distance(p,spot)>2.45)return this.notice(ws,'Walk a little closer')
   // Two guests can finish their walks to the same pad in a single tick.
   // Allocate the next free cushion here so both see the same seating plan.
   if(spot.kind==='tea'){
    const taken=new Set(Array.from(this.players.values(),entry=>entry.p.station))
    if(taken.has(m.index)){
     const free=spots.filter((s,i)=>s.kind==='tea'&&!taken.has(i))
     const closest=free.sort((a,b)=>distance(p,a)-distance(p,b))[0]
     if(!closest)return this.notice(ws,'All nine tea cushions are taken')
     if(distance(p,closest)>2.65)return this.notice(ws,'Choose a free cushion across the table')
     spot=closest;m.index=spots.indexOf(spot)
    }
   }
   const spec=uses[spot.kind]
   if(!spec)return
   const [action,duration,label,skill,collect]=spec
   const {kind}=spot,w=this.world
   const station=spot.anchor||stations[kind]||(['plant','tea'].includes(kind)?spot:null)
   if(station)for(const {p:q} of this.players.values()){
    if(q.station===m.index)return this.notice(ws,'Someone is using this station')
   }
   if(kind==='printer'){
    this.printer()
    if(now-w.print<w.printMs)return this.notice(ws,(w.recipe==='Copper vase'?'A vase':w.recipe)+' is already printing')
   }
   if(kind==='plant'&&now-(w.waters[m.index]||0)<(level(p.skills.botany)>=4?30000:45000))return this.notice(ws,'The soil is still damp')
   let message=label,earn=!!skill
   if(kind==='lamp'||kind==='window'){
    w.light=lights.includes(m.light)?m.light:lights[(lights.indexOf(w.light)+1)%lights.length]
    this.publish()
   }else if(['projector','speaker','sound','board'].includes(kind)){
    const field=kind==='projector'?'slide':kind==='board'?'sketch':'track'
    const selected=m[field]
    if(selected!==undefined&&(!Number.isInteger(selected)||selected<0||selected>3))return
    w[field]=selected??((w[field]??-1)+1)%4
    this.publish()
   }else if(kind==='salon'||kind==='welcome'){
    if(w.host===id){
     this.stopParty()
     set(p);this.save(p)
     return this.notice(ws,'The party has ended.')
    }
    if(!w.party){
     w.party=now;w.host=id
     this.publish();this.partyTimer()
     message='The salon is open for three minutes.'
    }else earn=false
   }else if(kind==='printer'){
    message=this.startPrint(p,ws,m.recipe,now)
    if(!message)return
   }else if(kind==='plant'){
    w.water=now;w.waters[m.index]=now
    this.publish()
   }
   if(station){
    remember(p);place(p,station);p.seat=kind;p.station=m.index
   }else p.yaw=distance(p,spot)<.45?spot.yaw:Math.atan2(spot.x-p.x,spot.z-p.z)
   set(p,action,duration)
   if(earn){
    if(station&&p.until)p.practice={due:p.until,kind,skill,collect}
    else this.credit(p,kind,skill,collect)
   }
   this.save(p)
   if(message)this.notice(ws,message)
  }
 }
 challenge(p,ws,to){
  const entry=this.players.get(to),now=Date.now()
  if(this.arena)return this.notice(ws,'The practice floor is occupied')
  if(!entry||entry.p===p)return this.notice(ws,'That player has left')
  if(p.key&&entry.p.key===p.key)return this.notice(ws,'Choose another player')
  if(p.inviteAt>now)return this.notice(ws,'Wait a moment before challenging again')
  if(distance(p,entry.p)>4.25)return this.notice(ws,'Move closer to challenge this player')
  p.inviteAt=now+10000
  const invitation={from:p.id,to,until:now+20000}
  this.offers??=new Map()
  this.offers.set(p.id,invitation)
  this.send(entry.ws,{type:'challenge',...invitation})
  this.notice(ws,'Challenged '+entry.p.name+' to a duel')
  setTimeout(()=>{if(this.offers?.get(p.id)===invitation)this.offers.delete(p.id)},20100)
 }
 answer(p,ws,m){
  const offer=this.offers?.get(m.from),entry=this.players.get(m.from)
  if(!entry||!offer||offer.to!==p.id||offer.until<Date.now())return this.notice(ws,'That challenge expired')
  this.offers.delete(offer.from)
  if(m.accept!==true)return this.notice(entry.ws,p.name+' declined the duel')
  if(this.arena)return this.notice(ws,'The practice floor is occupied')
  this.joinArena(entry.p,entry.ws,false,true)
  this.joinArena(p,ws,false)
 }
 joinArena(p,ws,solo,reserved=false){
  if(this.arena&&(this.arena.b||solo||this.arena.a===p.id))return this.notice(ws,'The practice floor is occupied')
  if(this.arena&&p.key&&this.players.get(this.arena.a)?.p.key===p.key)return this.notice(ws,'Choose another player')
  if(p.seat!=null)stand(p)
  remember(p);p.fighting=true
  const first=!this.arena
  if(first){
   this.offers?.clear()
   this.arena={a:p.id,b:null,score:[0,0],fighters:[guard(),guard()],start:0,token:crypto.randomUUID()}
  }
  const a=this.arena
  if(!first)a.b=p.id
  place(p,duelPads[Number(!first)]);set(p,'guard');this.save(p)
  if(solo){a.b='coach';a.coach={...duelPads[1],name:'Instructor',id:'coach',style:6,action:'guard',at:Date.now(),fighting:true,sword:2}}
  if(a.b){
   a.start=Date.now()+3000
   a.end=a.start+90000
   if(solo){
    const turn=()=>{
     if(this.arena!==a)return
     const roll=Math.random()
     this.fence(a.coach,roll<.21?'block':roll<.39?'lunge':'strike')
     setTimeout(turn,1770+Math.random()*750)
    }
    setTimeout(turn,4200)
   }
   // Advance on deadlines only. An idle practice floor never polls.
   const loop=()=>{
    if(this.arena!==a)return
    const now=Date.now()
    for(let i=0;i<2;i++){
     const f=a.fighters[i],who=this.players.get(i?a.b:a.a)?.p
     if(f.auto&&who&&now>=Math.max(a.start,f.lock,f.next))this.fence(who,'strike')
    }
    const due=a.fighters.filter(f=>f.auto).map(f=>Math.max(a.start,f.next,f.lock))
    if(due.length)this.autoTimer=setTimeout(loop,Math.max(30,Math.min(...due)-Date.now()))
   }
   this.restartAuto=()=>{clearTimeout(this.autoTimer);loop()}
   setTimeout(()=>{if(this.arena===a)this.end(null,'Time is up')},93000)
  }
  if(!reserved)this.all({type:'arena',arena:a})
  if(first&&!solo)setTimeout(()=>{if(this.arena===a&&!a.b)this.end(null,'No challenger joined')},ttl)
 }
 fence(p,what){
  const a=this.arena,now=Date.now()
  if(!a?.b||![a.a,a.b].includes(p.id))return
  const i=Number(p.id===a.b),other=i?a.a:a.b
  const q=other==='coach'?a.coach:this.players.get(other)?.p
  const me=a.fighters[i],them=a.fighters[1-i]
  if(!q)return
  const warn=words=>{if(p!==a.coach)this.notice(this.players.get(p.id).ws,words)}
  if(what==='auto'||what==='hold'){
   if(me.auto===(what==='auto'))return
   me.auto=what==='auto'
   this.restartAuto()
   this.all({type:'fight',fighters:a.fighters})
   return
  }
  if(!Object.hasOwn(moves,what)||now<a.start||now<me.lock)return
  const m=moves[what],rank=p===a.coach?2:level(p.skills?.swordplay)
  if(rank<m.level)return warn('Requires Swordplay level '+m.level)
  if(now<me.ready[what])return
  if(what==='riposte'&&me.counter<now)return warn('Parry a hit to open a riposte')
  const stamina=energy(me,now)
  if(stamina<m.cost)return warn('Recover stamina first')
  if(what==='riposte')me.counter=0
  me.lock=now+m.lock;me.ready[what]=now+m.cool
  me.stamina=stamina-m.cost;me.at=now
  me.next=now+(what==='strike'?1800:m.lock+180)
  // Damage, animation and cooldown must use the very same tick.
  set(p,what,m.duration/1000,now)
  if(p===a.coach)this.all({type:'player',player:view(p)})
  else this.save(p)
  this.all({type:'fight',fighters:a.fighters})
  for(const [delay,damage] of m.hits)setTimeout(()=>{
   if(this.arena!==a||!p.fighting||!q.fighting)return
   const t=Date.now(),blocked=q.action==='block'&&t<=q.until
   let loss=0
   if(blocked){
    them.stamina=Math.min(100,energy(them,t)+15);them.at=t;them.counter=t+2500
   }else{
    loss=Math.min(them.hp,damage)
    them.hp-=loss;a.score[i]++
   }
   const hit=blocked?'Parried':p.name+' · '+moves[what].name+'  −'+loss
   this.all({type:'arena',arena:a,hit,damage:loss,target:q.id})
   if(them.hp<=0)this.end(p,'')
  },delay)
 }
 end(winner,text){
  const a=this.arena
  if(!a)return
  this.arena=null
  clearTimeout(this.autoTimer);this.restartAuto=null
  for(const id of [a.a,a.b]){
   const entry=this.players.get(id)
   if(!entry||entry.ws.readyState!==WebSocket.OPEN)continue
   const {p}=entry
   p.fighting=false;stand(p)
   if(p===winner)this.score(p,'swordplay',15,'Fencing ribbon',true)
   else if(winner&&a.score[Number(id===a.b)]>0)this.score(p,'swordplay',5)
   this.save(p)
  }
  this.all({type:'arena',arena:null,hit:winner?winner.name+' wins the bout':text})
 }
 leave(ws){
  const id=ws.deserializeAttachment()?.id
  const entry=this.players.get(id)
  if(!entry||entry.ws!==ws)return
  clearTimeout(entry.timer)
  this.players.delete(id)
  if(entry.p.key?.startsWith('session/'))this.kv.delete(entry.p.key)
  if(this.world.host===id)this.stopParty()
  if(this.arena&&[this.arena.a,this.arena.b].includes(id))this.end(null,'Opponent left')
  this.all({type:'left',id})
 }
 webSocketClose(ws,code,reason){
  this.leave(ws)
  // Empty close frames arrive as 1005. Reserved codes cannot go on the wire.
  const valid=code>=3000&&code<=4999||code>=1000&&code<=1014&&![1004,1005,1006].includes(code)
  try{ws.close(valid?code:1000,valid?reason:'')}catch{}
 }
 webSocketError(ws){this.leave(ws)}
}
