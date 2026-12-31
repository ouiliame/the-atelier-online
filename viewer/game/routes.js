import {clear, move, spawns, footprint, floorRevision} from './floor.js'

// A lazy navigation grid with 1.5 cm of spare clearance around the walking
// capsule. At 12 samples/m even a diagonal chord around a rounded corner
// retains sqrt(.265² − 2 × (1/24)²) > .25 m of clearance.
const scale=12, width=49*scale, height=Math.ceil(20.45*scale), count=width*height
const offsets=[1,-1,width,-width,width+1,width-1,-width+1,-width-1]
const point=i=>({x:(i%width+.5)/scale,z:-(Math.floor(i/width)+.5)/scale})
let navigation,revision=-1
function build(){
  const tiles=new Uint8Array(count)
  const heap=new Int32Array(count+1)
  for(let i=0;i<count;i++){
    const {x,z}=point(i)
    if(clear(x,z,.265))tiles[i]=clear(x,z,.42)?2:1
  }
  // Only the connected public floor counts. A slit behind an appliance
  // may contain clear points without a route from the rest of the studio.
  const first=Math.floor(spawns[0].x*scale)+Math.floor(-spawns[0].z*scale)*width
  heap[0]=first
  tiles[first]+=2
  let n=1
  for(let head=0;head<n;head++){
    for(const delta of offsets){
      const i=heap[head]+delta
      if(tiles[i]===1||tiles[i]===2){tiles[i]+=2;heap[n++]=i}
    }
  }
  return {tiles,heap,where:new Int32Array(count),parent:new Int32Array(count),cost:new Int32Array(count),score:new Int32Array(count)}
}

function straight(a,b,r=.25){
  const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(Math.hypot(dx,dz)/.065)
  for(let i=1;i<n;i++)if(!clear(a.x+dx*i/n,a.z+dz*i/n,r))return false
  const p=move(a.x,a.z,dx,dz)
  return Math.abs(p.x-b.x)+Math.abs(p.z-b.z)<1e-7
}

// Pick a reachable approach, favouring the side nearest the player when
// two sides of a chair are equally close. The origin itself must connect.
function anchor(p,from){
  const {tiles}=navigation
  const x=Math.round(Math.max(0,Math.min(width-1,p.x*scale-.5)))
  const y=Math.round(Math.max(0,Math.min(height-1,-p.z*scale-.5)))
  let result=-1,best=Infinity
  function test(u,v){
    if(u<0||v<0||u>=width||v>=height)return
    const i=u+v*width
    if(tiles[i]<3)return
    const q=point(i)
    let distance=Math.hypot(q.x-p.x,q.z-p.z)
    if(distance>=best)return
    if(from)distance+=.024*(Math.hypot(q.x-from.x,q.z-from.z)-Math.hypot(from.x-p.x,from.z-p.z)+distance)
    else if(!straight(p,q))return
    if(distance<best){best=distance;result=i}
  }
  test(x,y)
  const limit=from?width:scale
  for(let k=1;k<=limit&&(k-.5)/scale<=best;k++){
    for(let u=-k;u<=k;u++){test(x+u,y+k);test(x+u,y-k)}
    for(let v=1-k;v<k;v++){test(x-k,y+v);test(x+k,y+v)}
  }
  return result
}

// Eight-way A* with indexed decrease-key. Reuse scratch storage across clicks.
function search(start,end){
  const {tiles,heap,where,parent,cost,score}=navigation
  const ex=end%width,ey=Math.floor(end/width)
  where.fill(0)
  let n=0
  function put(i,g,prev){
    const dx=Math.abs(i%width-ex),dy=Math.abs(Math.floor(i/width)-ey)
    score[i]=g+10*Math.max(dx,dy)+4*Math.min(dx,dy)
    cost[i]=g;parent[i]=prev
    let k=where[i]||++n
    while(k>1&&score[heap[k>>1]]>score[i]){
      heap[k]=heap[k>>1];where[heap[k]]=k;k>>=1
    }
    heap[k]=i;where[i]=k
  }
  put(start,0,-1)
  while(n){
    const i=heap[1]
    if(i===end){
      const path=[]
      for(let j=i;j>=0;j=parent[j])path.push(point(j))
      return path.reverse()
    }
    where[i]=-1
    const last=heap[n--]
    if(n){
      let k=1
      while(2*k<=n){
        let c=2*k
        if(c<n&&score[heap[c+1]]<score[heap[c]])c++
        if(score[heap[c]]>=score[last])break
        heap[k]=heap[c];where[heap[k]]=k;k=c
      }
      heap[k]=last;where[last]=k
    }
    for(let j=0;j<8;j++){
      const next=i+offsets[j]
      if(tiles[next]<3||where[next]===-1)continue
      const g=cost[i]+(j<4?10:14)+(tiles[next]===3?2:0)
      if(!where[next]||g<cost[next])put(next,g,i)
    }
  }
  return []
}

// Fillet bends on the open floor. Tight gaps retain the exact A* corner
// rather than cutting through a chair. The client consumes multiple short
// segments per tick, so these samples never reduce the player's speed.
function bends(start,path){
  if(path.length<2)return path
  const out=[]
  for(let i=0;i<path.length-1;i++){
    const a=path[i-1]||start,p=path[i],b=path[i+1]
    const u=Math.hypot(a.x-p.x,a.z-p.z),v=Math.hypot(b.x-p.x,b.z-p.z)
    const dot=((a.x-p.x)*(b.x-p.x)+(a.z-p.z)*(b.z-p.z))/(u*v)
    let rounded=false
    if(dot>-.987&&dot<.65){
      for(let d=Math.min(.44,u*.44,v*.44);d>.095;d*=.55){
        const curve=[],n=Math.max(3,Math.ceil(2*d/.13))
        for(let j=0;j<=n;j++){
          const t=j/n,du=(1-t)**2*d/u,dv=t*t*d/v
          const q={x:p.x+(a.x-p.x)*du+(b.x-p.x)*dv,z:p.z+(a.z-p.z)*du+(b.z-p.z)*dv}
          if(!clear(q.x,q.z,.256)||!straight(curve.at(-1)||out.at(-1)||start,q))break
          curve.push(q)
        }
        if(curve.length===n+1&&straight(curve.at(-1),b)){
          out.push(...curve);rounded=true;break
        }
      }
    }
    if(!rounded)out.push(p)
  }
  out.push(path.at(-1))
  return out
}

export function route(start,end){
  if(!start||!end||!clear(start.x,start.z)||!Number.isFinite(end.x)||!Number.isFinite(end.z))return []
  if(Math.hypot(start.x-end.x,start.z-end.z)<1e-6)return []
  const target={x:end.x,z:end.z}
  const exact=clear(target.x,target.z)
  if(exact&&straight(start,target))return [target]
  if(revision!==floorRevision){navigation=build();revision=floorRevision}
  const a=anchor(start),b=anchor(target,start)
  if(a<0||b<0)return []
  const path=search(a,b)
  if(!path.length)return []
  const near=path[path.length-1]
  if(exact&&straight(near,target))path.push(target)
  else {
    // Approach the actual furniture edge, leaving a centimetre of slack.
    let lo=0,hi=1,last=near
    for(let i=0;i<11;i++){
      const k=(lo+hi)/2,q={x:near.x+(target.x-near.x)*k,z:near.z+(target.z-near.z)*k}
      if(clear(q.x,q.z,.26)&&straight(near,q)){lo=k;last=q}
      else hi=k
    }
    if(last!==near)path.push(last)
  }
  // Pull the route taut while respecting the actual shared movement model.
  const result=[]
  let previous=start
  for(let i=0;i<path.length;){
    let j=path.length-1
    while(j>i&&!straight(previous,path[j],.264))j--
    const p=path[j]
    if(Math.hypot(p.x-previous.x,p.z-previous.z)>1e-6){
      result.push(p);previous=p
    }
    i=j+1
  }
  return bends(start,result)
}

// Draw the static map once at 980 × 409. The same transformed silhouettes
// used for navigation register with marker overlays at (x * 20, -z * 20).
export function drawPlan(ctx){
  const ink='#8b5142',bronze='#bb8064',gold='#ebbc8b',wine='#49212a',paper='#f0dfc8'
  ctx.save()
  ctx.scale(20,20)
  ctx.lineJoin='round';ctx.lineCap='round'
  const rect=(x,y,w,d,r,fill,line,weight=.044)=>{
    ctx.beginPath()
    if(r)ctx.roundRect(x,y,w,d,r)
    else ctx.rect(x,y,w,d)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(line){ctx.strokeStyle=line;ctx.lineWidth=weight;ctx.stroke()}
  }
  const rule=(x,y,u,v,color=ink,weight=.035)=>{
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v)
    ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke()
  }
  const ground=ctx.createLinearGradient(0,0,42,23)
  ground.addColorStop(0,'#e8cfb4');ground.addColorStop(.55,'#f6e8d2');ground.addColorStop(1,'#ebd0b7')
  rect(0,0,49,20.45,0,ground)
  for(let i=1;i<49;i++)rule(i,0,i,20.45,'#92514212',.026)
  for(let i=1;i<21;i++)rule(0,i,49,i,'#92514212',.026)
  for(const [x,y,w,h] of [[28.48,1.12,3.84,4.68],[43.875,15.795,4.05,3.61]]){
    rect(x,y,w,h,.07,'#bc786735','#b68471')
    rect(x+.13,y+.13,w-.26,h-.26,.03,null,'#b68471',.023)
  }

  const closed=o=>Math.min(o.u,o.v)>=1||(o.s!==0&&o.u>=1.5)
  function local(o){
    ctx.save()
    ctx.translate(o.x,-o.z);ctx.rotate(Math.atan2(o.s,o.c))
  }
  // One nonzero winding path prevents seams where closed rooms overlap.
  ctx.beginPath()
  for(const o of footprint)if(closed(o)){
    local(o);ctx.rect(-o.u,-o.v,o.u*2,o.v*2);ctx.restore()
  }
  ctx.fillStyle=wine;ctx.fill()
  ctx.save();ctx.clip()
  for(let i=-21;i<50;i+=.46)rule(i,0,i+20.45,20.45,'#ecba951c',.035)
  // Glass room partitions and the central service wall.
  for(const [x,y,u,v] of [[4.52,0,4.52,3.16],[8.79,0,8.79,3.16],[33.65,2.48,36.62,2.48],
    [33.65,4.91,36.62,4.91],[36.62,0,36.62,9.57],[36.62,3.62,43.55,3.62],
    [38.04,6.87,43.55,6.87],[40.84,3.62,40.84,6.87],[43.55,0,43.55,9.57],
    [46.17,7.11,49,7.11],[27.1,13.73,32.84,13.73],[27.1,16.05,32.84,16.05],
    [27.1,13.73,27.1,20.45]])rule(x,y,u,v,'#ebbc8b6b',.046)
  ctx.restore()

  for(const o of footprint){
    if(closed(o))continue
    const {u,v,r}=o
    local(o)
    if(r){
      if(r===.31||r===.277||r===.285||r===.263){
        const back=Math.sign(o.x-23.26)
        if(o.yaw!==undefined)ctx.rotate(o.yaw)
        else if(r===.277)ctx.rotate(-back*Math.PI/2)
        else if(r===.285||(-o.z>8&&-o.z<10.24)||(-o.z>14&&-o.z<16.7))ctx.rotate(Math.PI)
        rect(-.252,-.21,.504,.445,.11,'#d39a7a',ink)
        rect(-.262,.153,.524,.113,.049,'#925849')
      }else if(r===.27){
        // Foliage has a scalloped canopy at plan scale.
        ctx.beginPath()
        for(let i=0;i<36;i++){
          const a=i*Math.PI/18,s=.303+.062*Math.cos(a*6)
          ctx.lineTo(s*Math.cos(a),s*Math.sin(a))
        }
        ctx.closePath();ctx.fillStyle='#b29170';ctx.fill();ctx.strokeStyle='#997056';ctx.lineWidth=.04;ctx.stroke()
      }else if(r!==.28)rect(-r,-r,2*r,2*r,r,'#c88e76',ink)
    }else if((u===.33&&v===.33)||(u===.325&&v===.325)){
      rect(-u,-v,u*2,v*2,.036,wine,bronze)
      rect(.08-u,.08-v,u*2-.16,v*2-.16,.015,null,gold,.024)
    }else{
      const desk=u===1.725
      const sofa=u===.46||u===.865||u===.375||u===.405
      rect(-u,-v,u*2,v*2,sofa ? .104 : .036,sofa?'#c18472':desk?'#dcb18f':'#ddb99b',ink,.048)
      if(desk){
        rule(-u,0,u,0)
        for(const s of [-1,1])rule(s*u/3,-v,s*u/3,v,'#a56c53',.025)
      }else if(sofa){
        rect(-u+.085,-v+.085,2*u-.17,2*v-.17,.065,null,paper,.034)
        if(v>1)rule(-u+.08,0,u-.08,0,paper)
        if(u>.8)rule(0,-v+.08,0,v-.08,paper)
      }else if(u===.725){
        for(let i=-7;i<=7;i++)rule(i*.09,0,i*.09,v)
        rule(-u,0,u,0)
      }else if(u===.915){
        for(const s of [-1,1])rule(.5*s,-v,.5*s,v)
        rule(-u,0,u,0)
      }
    }
    ctx.restore()
  }
  rect(0,0,49,20.45,0,null,wine,.17)
  for(const x of [20.84,24.65,30.21])rule(x-.68,.04,x+.68,.04,gold,.085)
  for(const y of [18.84,17,15.17,12.3,10.45,8.61,5.96,4.14])rule(.04,y-.59,.04,y+.59,gold,.085)
  for(const y of [9.95,11.86,14.49,16.4,18.37])rule(48.96,y-.59,48.96,y+.59,gold,.085)
  ctx.restore()
}
