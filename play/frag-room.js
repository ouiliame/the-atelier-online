// One independent, in-memory match per arena Durable Object. The social
// room never participates in this clock and no live inventory is read here.
import {move,spawn,trace,visible,EYE as eye,RUN,rules} from '../viewer/game/pulse.js'
import {bot,stepBots} from '../viewer/game/bots.js'

const capacity=12, minPlayers=4
const {duration:roundMs,intermission:pauseMs,limit:winAt,mag,cadence:shotMs,
 reload:reloadMs,respawn:respawnMs,shield:shieldMs}=rules
const speed=RUN/1000, maxCredit=250, frameMs=100, botMs=50
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
const validAim=m=>Number.isFinite(m.yaw)&&Number.isFinite(m.pitch)
const aim=(p,m)=>{
 p.yaw=Math.atan2(Math.sin(m.yaw),Math.cos(m.yaw))
 p.pitch=clamp(m.pitch,-Math.PI/2,Math.PI/2)
}
const compact=n=>Math.round(n*10000)/10000
// Rounding positions at a wall can put a predicted move inside the collider.
function view(p){
 return {id:p.id,name:p.name,style:p.style,bot:p.bot,x:p.x,z:p.z,
  yaw:compact(p.yaw),pitch:compact(p.pitch),hp:p.hp,ammo:p.ammo,frags:p.frags,
  deaths:p.deaths,respawn:p.respawn,shield:p.shield,reload:p.reload,seq:p.seq}
}
function actor(profile){
 return {...profile,hp:0,frags:0,deaths:0,seq:0}
}
function refill(p,now){
 if(p.reload&&now>=p.reload){p.reload=0;p.ammo=mag}
}
function reload(p,now){
 if(p.hp>0&&p.ammo<mag&&!p.reload)p.reload=now+reloadMs
}

export class FragRoom{
 constructor(){
  this.humans=new Map()
  this.players=[]
  this.bots=[]
  this.shots=[];this.history=[]
  this.round=0
  this.end=0
  this.intermission=false
 }
 fetch(request){
  const url=new URL(request.url)
  if(url.pathname==='/frag-status'){
   return Response.json({online:this.humans.size,capacity,bots:this.bots.length,
    round:this.round,end:this.end,intermission:this.intermission},
    {headers:{'Cache-Control':'no-store'}})
  }
  if(url.pathname!=='/frag')return new Response(null,{status:404})
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response(null,{status:426})
  const [client,ws]=Object.values(new WebSocketPair())
  // A match stays awake only while a human is present. Standard sockets
  // need no attachment writes and there is no state to revive after a match.
  ws.accept()
  if(this.humans.size>=capacity)ws.close(4001,'The arena is full. Try again shortly.')
  else{
   const params=url.searchParams,style=Number(params.get('style'))
   const name=Array.from((params.get('name')||'').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/g,' ')).slice(0,18).join('')||'Guest'
   ws.addEventListener('message',e=>this.receive(ws,e.data))
   ws.addEventListener('close',()=>this.leave(ws))
   ws.addEventListener('error',()=>this.leave(ws))
   this.enter(ws,{id:crypto.randomUUID().slice(0,10),name,style:Number.isInteger(style)&&style>=0&&style<8?style:0,bot:false})
  }
  return new Response(null,{status:101,webSocket:client})
 }
 enter(ws,profile){
  const now=Date.now(),p=actor(profile)
  this.humans.set(ws,{p,tokens:80,at:now})
  if(this.humans.size===1){
   this.players=[p]
   this.begin(now)
  }else{
   this.balance(now)
   this.revive(p,now)
  }
  this.send(ws,JSON.stringify({...this.frame(now,[]),type:'welcome',id:p.id}))
  this.schedule(now)
 }
 leave(ws){
  if(!this.humans.delete(ws))return
  if(this.humans.size){
   const now=Date.now()
   this.balance(now)
   this.schedule(now)
   return
  }
  clearTimeout(this.timer)
  this.timer=null
  this.players=[];this.bots=[];this.shots=[];this.history=[]
  this.round=0;this.end=0;this.intermission=false;this.winner=undefined
 }
 send(ws,data){
  try{ws.send(data)}catch{this.leave(ws)}
 }
 balance(now){
  const wanted=Math.max(0,minPlayers-this.humans.size)
  if(this.bots.length>wanted)this.bots.length=wanted
  this.players=[...Array.from(this.humans.values(),c=>c.p),...this.bots]
  while(this.bots.length<wanted){
   const b=actor({...bot(this.bots.length),bot:true})
   this.revive(b,now)
   this.bots.push(b)
   this.players.push(b)
  }
 }
 revive(p,now,opener=false){
  const others=this.players.filter(q=>q!==p&&q.hp>0)
  const s=spawn(others,p.id,opener)
  Object.assign(p,{x:s.x,z:s.z,yaw:s.yaw,pitch:s.pitch||0,hp:rules.hp,ammo:mag,
   respawn:0,shield:now+shieldMs,reload:0,held:false,nextShot:0,moved:now-100,seen:0,life:now})
 }
 begin(now){
  this.history=[]
  this.round++
  this.end=now+roundMs
  this.intermission=false
  this.winner=undefined
  this.frameAt=now+frameMs
  this.botAt=now+botMs
  this.botLast=now
  this.bots=[]
  this.players=Array.from(this.humans.values(),c=>c.p)
  for(const p of this.players){p.hp=0;p.frags=0;p.deaths=0}
  for(const p of this.players)this.revive(p,now,p===this.players[0])
  this.balance(now)
  // The bot on the opening sightline is a valid target from frame one.
  // Joining players and all respawns still receive full protection.
  if(this.humans.size===1){
   this.bots[0].shield=0
   // Let the first sight picture settle while the visitor's shaders warm up.
   this.bots[0].readyAt=now+shieldMs
  }
 }
 finish(now){
  const standings=[...this.players].sort((a,b)=>b.frags-a.frags||a.deaths-b.deaths)
  this.winner=standings[0]?.id
  this.intermission=true
  this.end=now+pauseMs
  this.frameAt=now
  for(const p of this.players)p.held=false
 }
 frame(now,shots){
  return {type:'frame',now,round:this.round,end:this.end,intermission:this.intermission,
   players:this.players.map(view),shots,winner:this.winner}
 }
 publish(now){
  // Every shot since the last snapshot, in order, exactly once per client.
  // Serialize once regardless of the number of humans in the room.
  this.history.unshift({now,poses:new Map(this.players.filter(p=>p.hp).map(p=>[p,{x:p.x,z:p.z,life:p.life}]))})
  if(this.history.length>4)this.history.pop()
  const data=JSON.stringify(this.frame(now,this.shots))
  this.shots.length=0
  this.frameAt=now+(this.intermission?1000:frameMs)
  for(const ws of this.humans.keys())this.send(ws,data)
 }
 receive(ws,raw){
  const client=this.humans.get(ws)
  if(!client)return
  const now=Date.now(),p=client.p
  client.tokens=Math.min(80,client.tokens+(now-client.at)*.048)-1
  client.at=now
  if(client.tokens<0){
   if(client.tokens< -30){this.leave(ws);ws.close(1008,'Slow down')}
   return
  }
  if(typeof raw!=='string'||raw.length>1024){this.leave(ws);ws.close(1009,'Invalid message');return}
  if(raw==='ping')return this.send(ws,'pong')
  let m
  try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m!=='object')return
  if(m.type==='ping')return this.send(ws,JSON.stringify({type:'pong',now}))
  if(this.intermission||now>=this.end||!p.hp)return
  if(m.type==='move'){
   if(!Number.isSafeInteger(m.seq)||m.seq<=p.seq||!validAim(m)||!Number.isFinite(m.x)||!Number.isFinite(m.z))return
   const dx=m.x-p.x,dz=m.z-p.z,d=Math.hypot(dx,dz)
   if(!Number.isFinite(d))return
   // Client prediction is an absolute request, constrained by elapsed time
   // and static cover. Empty packets never buy additional motion.
   const cap=clamp(now-p.moved,0,maxCredit)*speed
   const scale=d>cap?cap/d:1
   if(d&&cap){
    const q=move(p.x,p.z,dx*scale,dz*scale)
    p.x=q.x;p.z=q.z
   }
   p.moved=now-Math.max(0,cap-d)/speed
   aim(p,m);p.seq=m.seq;this.ack(p,m,now)
  }else if(m.type==='fire'){
   if(m.on===false){p.held=false;return}
   if(m.on!==true||!validAim(m))return
   aim(p,m);this.ack(p,m,now)
   p.held=true
   this.fire(p,now)
   this.schedule(now)
  }else if(m.type==='reload'){
   refill(p,now)
   reload(p,now)
   this.schedule(now)
  }
 }
 // A crossing runner can move a whole body width in one network update.
 // Reconstruct the last view from room snapshots only. Never accept client
 // coordinates for a target, replay a past life, or rewind across a corner.
 ack(p,m,now){
  if(!Number.isSafeInteger(m.seen)||m.seen<p.seen||m.seen>now||!Number.isFinite(m.age))return
  p.seen=m.seen
  p.blend=1-Math.exp(-.025*clamp(m.age,0,100))
 }
 sight(p,now){
  if(p.bot||!p.seen||now-p.seen>190)return trace(p,this.players)
  const i=this.history.findIndex(f=>f.now===p.seen)
  if(i<0)return trace(p,this.players)
  const recent=this.history[i],prev=this.history[i+1]
  const targets=this.players.map(o=>{
   const b=recent.poses.get(o)
   if(!b||b.life!==o.life||!o.hp||o===p)return o
   const a=prev?.poses.get(o)
   const k=a&&a.life===o.life&&now-prev.now<=190?1-p.blend:0
   return {id:o.id,hp:o.hp,live:o,x:k?b.x+(a.x-b.x)*k:b.x,z:k?b.z+(a.z-b.z)*k:b.z}
  })
  const hit=trace(p,targets)
  if(hit.target?.live){
   if(!visible(p,hit.target.live))return trace(p,this.players)
   hit.target=hit.target.live
  }
  return hit
 }
 fire(p,now){
  if(this.intermission||!p.hp||p.nextShot>now)return
  refill(p,now)
  if(p.reload||!p.ammo)return
  p.nextShot=now+shotMs
  p.ammo--
  p.shield=0
  if(!p.ammo)reload(p,now)
  const hit=this.sight(p,now),q=hit.target
  const shot={id:p.id,x:compact(p.x),y:eye,z:compact(p.z),tx:compact(hit.x),ty:compact(hit.y),tz:compact(hit.z)}
  this.shots.push(shot)
  if(!q||q.hp<=0||q.shield>now)return
  shot.target=q.id
  shot.damage=Math.min(q.hp,hit.head?rules.head:rules.damage)
  q.hp-=shot.damage
  if(q.hp)return
  q.held=false;q.reload=0;q.respawn=now+respawnMs;q.deaths++
  shot.frag=true
  p.frags++
  if(p.frags>=winAt)this.finish(now)
 }
 // One timer for the entire room. A held trigger gets its own 130 ms
 // deadline rather than being rounded up to the next simulation tick.
 schedule(now){
  if(!this.humans.size)return
  let next=Math.min(this.frameAt,this.end)
  if(!this.intermission){
   if(this.bots.length)next=Math.min(next,this.botAt)
   for(const p of this.players){
    if(!p.hp)next=Math.min(next,p.respawn)
    else if(p.reload)next=Math.min(next,p.reload)
    else if(p.held)next=Math.min(next,p.nextShot)
   }
  }
  if(this.timer&&this.wakeAt<=next)return
  clearTimeout(this.timer)
  this.wakeAt=next
  this.timer=setTimeout(()=>{this.timer=null;this.tick(Date.now())},Math.max(1,next-now))
 }
 tick(now){
  if(!this.humans.size)return
  if(now>=this.end){
   if(this.intermission){this.begin(now);this.frameAt=now}
   else this.finish(now)
  }
  if(!this.intermission){
   for(const p of this.players){
    if(!p.hp&&p.respawn<=now)this.revive(p,now)
    if(p.shield&&p.shield<=now)p.shield=0
    refill(p,now)
   }
   if(this.bots.length&&this.botAt<=now){
    const dt=clamp((now-this.botLast)/1000,0,.15)
    this.botLast=now;this.botAt=now+botMs
    stepBots(this.players,now,dt,p=>this.fire(p,now))
   }
   for(const p of this.players)if(p.held)this.fire(p,now)
  }
  if(now>=this.frameAt)this.publish(now)
  this.schedule(now)
 }
}
