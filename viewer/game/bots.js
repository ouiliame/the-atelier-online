// Local AI for light tag. The room owns every cooldown, hit and respawn.
// Weak keys keep steering and aim state out of snapshots and independent
// across rooms sharing one isolate.
import {clear,move,visible} from './pulse.js'

const {sin,cos,min,max,hypot,atan2,abs,exp,floor,random}=Math
const randomIn=(a,b)=>a+(b-a)*random()
const names=['Pixel','Fig','Orbit','Fern','Pip','Indigo','Calico','Mica']
const styles=[2,0,7,6,3,4,1,5]
export function bot(index){
 const i=index%names.length
 return {id:'bot-'+index,name:names[i],style:styles[i],bot:true}
}

// A quarter-metre floor lattice, built only if a player breaks sight.
// Edge cells are always solid. Even the diagonal chord around a corner
// has sqrt(.307² - (.25/√2)²) > .25 m clearance. One reusable queue,
// no per-cell objects or priority heap. Steer a few turns ahead at most.
const width=196,height=82,count=width*height
const offsets=[1,-1,width,-width,width+1,width-1,-width+1,-width-1]
const xAt=i=>(i%width+.5)*.25,zAt=i=>-(floor(i/width)+.5)*.25
let tiles,via,queue
function lattice(){
 tiles=new Uint8Array(count);via=new Uint16Array(count);queue=new Uint16Array(count)
 for(let i=0;i<count;i++)if(clear(xAt(i),zAt(i),.307))tiles[i]=1
}
function cell(p){
 const ix=floor(p.x*4),iz=floor(-p.z*4)
 let best=Infinity,id=0
 for(let x=max(1,ix-2);x<=min(width-2,ix+2);x++)for(let y=max(1,iz-2);y<=min(height-2,iz+2);y++){
  const i=x+y*width
  if(!tiles[i])continue
  const d=(xAt(i)-p.x)**2+(zAt(i)-p.z)**2
  if(d<best){best=d;id=i}
 }
 return id
}
function path(p,q){
 if(!tiles)lattice()
 const start=cell(p),goal=cell(q)
 if(!start||!goal)return []
 via.fill(0);via[goal]=goal;queue[0]=goal
 let n=1
 for(let k=0;k<n&&!via[start];k++){
  const i=queue[k]
  for(let j=0;j<8;j++){
   const a=i+offsets[j]
   if(tiles[a]&&!via[a]){via[a]=i;queue[n++]=a}
  }
 }
 const out=[]
 if(via[start])for(let i=start;i!==goal&&out.length<26;)out.push(i=via[i])
 return out
}
function pursue(p,q,b,now){
 if(now>=b.replan||!b.path){
  b.path=path(p,q)
  b.replan=now+randomIn(750,1150)
 }
 const route=b.path
 for(let j=min(9,route.length-1);j>=0;j--){
  const x=xAt(route[j]),z=zAt(route[j])
  const end=move(p.x,p.z,x-p.x,z-p.z)
  if(abs(end.x-x)+abs(end.z-z)>.0001)continue
  if(j>0)route.splice(0,j)
  return atan2(x-p.x,z-p.z)
 }
 return atan2(q.x-p.x,q.z-p.z)
}

const minds=new WeakMap()
function acquire(p,players,b,now){
 let next=null,best=Infinity,seen=false
 // Let one runner pursue a human into the lounge if the fight has moved
 // behind a partition. The other two can still duel in the studio.
 const scout=players.find(o=>o.bot&&o.hp>0)===p
 for(const q of players){
  if(q===p||q.hp<=0)continue
  const d=hypot(q.x-p.x,q.z-p.z)
  const sight=d<21&&visible(p,q)
  // Prefer an existing exchange to perpetual switching between crossers.
  // Out of sight, look for a live player before chasing another bot.
  if(!q.bot&&sight)b.lastSight=now
  const occupied=!q.bot&&players.some(o=>o!==p&&o.bot&&o.hp>0&&minds.get(o)?.q===q)
  const chasing=scout&&!q.bot&&!occupied&&now-b.lastSight>3800
  const score=d+(sight?0:25)+(q.shield>now?5:0)-(b.q===q?2.25:0)
    +(occupied?8:0)-(chasing?88:0)
  if(score<best){best=score;next=q;seen=sight}
 }
 if(next!==b.q||seen&&!b.seen){
  b.next=max(now,next?.shield||0)+randomIn(470,870)
  b.burst=0;b.replan=0
  if(next){b.tx=next.x;b.tz=next.z}
 }
 b.q=next;b.seen=seen;b.scan=now+randomIn(165,265)
}
function steer(p,b,players,now,dt){
 const q=b.q
 const x=q.x-p.x,z=q.z-p.z,d=max(.01,hypot(x,z))
 let vx,vz
 if(b.seen){
  if(now>=b.switchAt){
   b.strafe*=-1
   b.switchAt=now+randomIn(970,2320)
  }
  const side=b.strafe*b.pace
  const along=max(-1.75,min(2.8,(d-b.range)*.66))-(p.reload>now?.7:0)
  vx=(x*along+z*side)/d;vz=(z*along-x*side)/d
 }else{
  const a=pursue(p,q,b,now)
  vx=sin(a)*3.55;vz=cos(a)*3.55
 }
 // Leave breathing room at corners and avoid crossing straight through
 // another runner. Acceleration and reversal are eased independently.
 for(const other of players){
  if(other===p||other.hp<=0)continue
  const dx=p.x-other.x,dz=p.z-other.z,sq=dx*dx+dz*dz
  if(sq<1.21){
   const push=3.2*(1.1/max(.1,Math.sqrt(sq))-1)
   vx+=dx*push;vz+=dz*push
  }
 }
 const k=1-exp(-8.8*dt),scale=min(1,3.8/max(.01,hypot(vx,vz)))
 b.vx+=(vx*scale-b.vx)*k;b.vz+=(vz*scale-b.vz)*k
 const step=move(p.x,p.z,b.vx*dt,b.vz*dt)
 if(hypot(step.x-p.x,step.z-p.z)<dt*.37)b.stuck+=dt
 else b.stuck=0
 if(b.stuck>.22){
  b.switchAt=now;b.replan=0;b.stuck=0
  b.range=randomIn(4.2,8.1)
 }
 p.x=step.x;p.z=step.z
}
function track(p,b,now,dt,fire){
 const q=b.q
 // Track the last observed position with lag. The slow drift is shared
 // by consecutive shots, so a missed burst visibly sweeps past a runner.
 const lag=1-exp(-6.7*dt)
 if(b.seen){b.tx+=(q.x-b.tx)*lag;b.tz+=(q.z-b.tz)*lag}
 const dx=b.tx-p.x,dz=b.tz-p.z,d=max(.55,hypot(dx,dz))
 const t=now*.001+b.phase
 const drift=.82*sin(t*3.3)+.48*cos(t*5.1)+b.bias
 const aim=b.seen?atan2(dx,dz)+atan2((.3+.055*d)*drift,d):atan2(b.vx,b.vz)
 const pitch=b.seen?atan2(.31+.16*sin(t*2.7)+.075*b.bias,d):.026
 const err=atan2(sin(aim-p.yaw),cos(aim-p.yaw))
 const a=p.yaw+max(-4.7*dt,min(4.7*dt,err*(1-exp(-12*dt))))
 p.yaw=atan2(sin(a),cos(a));p.pitch+=(pitch-p.pitch)*(1-exp(-9*dt))
 if(!b.seen||now<b.next||p.reload>now||q.shield>now||abs(err)>.19||!visible(p,q))return
 if(!b.burst){
  b.burst=3+floor(random()*4)
  b.bias=randomIn(-.65,.65)
 }
 fire(p)
 b.next=now+(--b.burst?randomIn(141,186):randomIn(560,980))
}

export function stepBots(players,now,dt,fire){
 dt=min(.1,max(0,dt))
 for(const p of players){
  if(!p.bot||p.readyAt>now)continue
  if(p.hp<=0){minds.delete(p);continue}
  if(!minds.has(p))minds.set(p,{
   vx:0,vz:0,phase:random()*12,bias:0,scan:0,stuck:0,lastSight:now,strafe:random()>.5?1:-1,
   range:randomIn(4.7,7.4),pace:randomIn(1.16,1.83),switchAt:now+randomIn(820,1900)
  })
  const b=minds.get(p)
  if(now>=b.scan||!b.q||b.q.hp<=0||!players.includes(b.q))acquire(p,players,b,now)
  if(!b.q)continue
  steer(p,b,players,now,dt)
  track(p,b,now,dt,fire)
 }
}
