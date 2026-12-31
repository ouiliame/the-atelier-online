// Seven shapes become triangles here, for the room that weighs an object and
// the viewer that draws it. One source means an object cannot pass the door
// and then look different on the table. Plain arrays, centimetres, no three.
const {PI,sin,cos,abs,max,min,hypot,sqrt,round,ceil}=Math,tau=PI*2
const clamp=(v,a,b)=>max(a,min(b,v))
// Large curves keep their roundness longest. That is where an edge shows.
const around=(r,detail)=>max(r>1.5?11:6,round(clamp(6+9.5*sqrt(r),7,40)*(r>3.5?detail**.3:detail)))
const mesh=()=>({p:[],n:[],i:[],shade:[]})
function vertex(m,x,y,z,a,b,c,shade=1){
 const d=hypot(a,b,c)||1
 m.p.push(x,y,z);m.n.push(a/d,b/d,c/d);m.shade.push(shade)
 return m.shade.length-1
}
// Flat across a sharp corner, smooth along a curve. Nobody sets this.
const CREASE=.76
function blend(list,k,step,closed){
 const o=closed?list[(k+step+list.length)%list.length]:list[k+step],e=list[k]
 return o&&o[0]*e[0]+o[1]*e[1]>CREASE?[o[0]+e[0],o[1]+e[1]]:e
}

// Rows run from the bottom centre out, up and back in: [radius,height,shade].
function revolve(rows,n){
 const m=mesh(),edges=[]
 rows=rows.filter((r,k)=>!k||hypot(r[0]-rows[k-1][0],r[1]-rows[k-1][1])>1e-4)
 for(let k=1;k<rows.length;k++){
  const dr=rows[k][0]-rows[k-1][0],dy=rows[k][1]-rows[k-1][1],d=hypot(dr,dy)
  edges.push([dy/d,-dr/d])
 }
 for(const [k] of edges.entries()){
  const ends=[[rows[k],blend(edges,k,-1)],[rows[k+1],blend(edges,k,1)]]
  const base=m.shade.length
  for(const [[r,y,shade],[a,b]] of ends)for(let j=0;j<=n;j++){
   const t=tau*j/n
   vertex(m,r*sin(t),y,r*cos(t),a*sin(t),b,a*cos(t),shade)
  }
  for(let j=0;j<n;j++){
   const a=base+j,b=a+n+1
   if(rows[k][0]>1e-5)m.i.push(a,a+1,b+1)
   if(rows[k+1][0]>1e-5)m.i.push(a,b+1,b)
  }
 }
 return m
}
// A silhouette becomes solid, a vessel with a floor, or an open sleeve.
function turned(outer,{wall,open},n){
 const [low]=outer,top=outer.at(-1)
 if(!wall)return revolve([[0,low[1]],...outer,[0,top[1]]],n)
 const height=max(.01,top[1]-low[1]),floor=low[1]+(open?0:wall)
 const inner=[]
 for(let k=outer.length-1;k>=0;k--){
  const [r,y]=outer[k]
  if(y>=floor)inner.push([max(.04,r-wall),y,1-.5*(top[1]-y)/height])
  else{
   const u=outer[k+1]
   if(u&&u[1]>floor){const t=(floor-y)/(u[1]-y);inner.push([max(.04,r+(u[0]-r)*t-wall),floor,.5])}
   break
  }
 }
 // Never leave a rim that is only a knife edge.
 const rim=[max(.02,top[0]-wall/2),top[1]+wall*.28]
 return revolve(open?[...outer,rim,...inner,outer[0]]:[[0,low[1]],...outer,rim,...inner,[0,floor,.5]],n)
}
function curve(points,steps){
 const out=[],at=k=>points[clamp(k,0,points.length-1)]
 for(let k=0;k<points.length-1;k++)for(let j=0;j<steps;j++){
  const t=j/steps,[a,b,c,d]=[at(k-1),at(k),at(k+1),at(k+2)]
  out.push([0,1].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t*t*t)))
 }
 return [...out,points.at(-1)]
}
export const area=pts=>pts.reduce((sum,[x,y],k)=>{const [u,v]=pts[(k+1)%pts.length];return sum+x*v-u*y},0)/2
const side=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
export function crosses(pts){
 const n=pts.length
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
  if(!i&&j===n-1)continue
  const [a,b,c,d]=[pts[i],pts[i+1],pts[j],pts[(j+1)%n]]
  if(side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0)return [i,j]
 }
 return null
}
function ears(pts){
 const left=pts.map((_,k)=>k),out=[]
 for(let guard=0;left.length>3&&guard<4000;guard++){
  let cut=-1
  for(let k=0;k<left.length;k++){
   const [a,b,c]=[left.at(k-1),left[k],left[(k+1)%left.length]].map(v=>pts[v])
   if(side(a,b,c)<=1e-9)continue
   if(left.some(v=>{const p=pts[v];return p!==a&&p!==b&&p!==c&&side(a,b,p)>=0&&side(b,c,p)>=0&&side(c,a,p)>=0}))continue
   cut=k;break
  }
  if(cut<0)cut=0
  out.push(left.at(cut-1),left[cut],left[(cut+1)%left.length])
  left.splice(cut,1)
 }
 return [...out,...left]
}
// A drawing in x and y, given thickness toward the viewer. Every edge gets a
// small rounded bevel, because a real edge always catches some light.
function extrude(pts,depth,bevel){
 const m=mesh(),n=pts.length,steps=bevel<.25?1:3
 const edge=pts.map(([x,y],k)=>{const [u,v]=pts[(k+1)%n],d=hypot(u-x,v-y)||1;return [(v-y)/d,-(u-x)/d]})
 const inward=pts.map((_,k)=>{
  const a=edge.at(k-1),b=edge[k],q=1/max(.4,1+a[0]*b[0]+a[1]*b[1])
  return [-(a[0]+b[0])*q,-(a[1]+b[1])*q]
 })
 const ring=(inset)=>pts.map(([x,y],k)=>[x+inward[k][0]*inset,y+inward[k][1]*inset])
 const levels=[]
 for(let s=0;s<=steps;s++){const a=PI/2*s/steps;levels.push([bevel*(1-sin(a)),-depth/2+bevel*(1-cos(a)),sin(a),-cos(a)])}
 for(let s=steps;s>=0;s--){const [a,z,b,c]=levels[s];levels.push([a,-z,b,-c])}
 for(let l=0;l<levels.length-1;l++){
  const [low,high]=[levels[l],levels[l+1]]
  if(high[1]-low[1]<1e-6)continue
  const a=ring(low[0]),b=ring(high[0])
  for(let k=0;k<n;k++){
   const j=(k+1)%n,u=blend(edge,k,-1,true),v=blend(edge,k,1,true)
   const at=(q,[x,y],[s,t],lv)=>vertex(m,x,y,q,s/hypot(s,t)*lv[2],t/hypot(s,t)*lv[2],lv[3])
   const [p,q,r,s]=[at(low[1],a[k],u,low),at(low[1],a[j],v,low),at(high[1],b[j],v,high),at(high[1],b[k],u,high)]
   m.i.push(p,q,r,p,r,s)
  }
 }
 const cap=ring(bevel),tris=ears(cap)
 for(const f of [-1,1]){
  const base=m.shade.length
  for(const [x,y] of cap)vertex(m,x,y,f*depth/2,0,0,f)
  for(let k=0;k<tris.length;k+=3)m.i.push(base+tris[k],base+tris[k+(f>0?1:2)],base+tris[k+(f>0?2:1)])
 }
 return m
}
function box([w,h,d],r){
 const u=w/2-r,v=h/2-r,n=r<.3?1:r<1.5?3:5,pts=[]
 for(const [x,y,a] of [[u,v,0],[-u,v,PI/2],[-u,-v,PI],[u,-v,PI*1.5]])
  for(let k=0;k<=n;k++)pts.push([x+r*cos(a+PI/2*k/n),y+r*sin(a+PI/2*k/n)+h/2])
 return extrude(pts,d,r*.97)
}
function twist(q,detail){
 const {lobes,r,h,top=r,turns=0,flute=.25,belly=0,wall,open}=q
 const n=lobes*max(3,round((lobes>7?4:lobes>4?6:11)*detail)),rows=max(5,round((8+abs(turns)*14+abs(belly)*7)*detail))
 const radius=(t,a,less)=>max(.05,(r+(top-r)*t+belly*r*sin(PI*t))*(1-flute*(.5-.5*cos(lobes*a)))-less)
 const m=mesh()
 function skin(less,from,face){
  const spot=(t,a)=>{const k=radius(t,a,less),b=a+turns*tau*t;return [k*sin(b),t*h,k*cos(b)]}
  const base=m.shade.length
  for(let j=0;j<=rows;j++)for(let k=0;k<=n;k++){
   const t=from+(1-from)*j/rows,a=tau*k/n,e=.001
   const p=spot(t,a),u=spot(t,a+e),v=spot(t+e,a),[ax,ay,az]=[u[0]-p[0],u[1]-p[1],u[2]-p[2]],[bx,by,bz]=[v[0]-p[0],v[1]-p[1],v[2]-p[2]]
   vertex(m,...p,face*(ay*bz-az*by),face*(az*bx-ax*bz),face*(ax*by-ay*bx),face>0?1:1-.5*(1-t))
  }
  for(let j=0;j<rows;j++)for(let k=0;k<n;k++){
   const a=base+j*(n+1)+k,b=a+n+1
   if(face>0)m.i.push(a,a+1,b+1,a,b+1,b)
   else m.i.push(a,b+1,a+1,a,b,b+1)
  }
 }
 function lid(t,less,face,inner=0,shade=1){
  const base=m.shade.length,b=a=>a+turns*tau*t
  for(let k=0;k<=n;k++){
   const a=tau*k/n,q=radius(t,a,less)
   vertex(m,q*sin(b(a)),t*h,q*cos(b(a)),0,face,0,shade)
   const c=inner?radius(t,a,inner):0
   vertex(m,c*sin(b(a)),t*h,c*cos(b(a)),0,face,0,shade)
  }
  for(let k=0;k<n;k++){
   const o=base+k*2
   const quad=inner?[o,o+2,o+3,o,o+3,o+1]:[o,o+2,o+1]
   for(let j=0;j<quad.length;j+=3)m.i.push(quad[j],quad[j+(face>0?1:2)],quad[j+(face>0?2:1)])
  }
 }
 skin(0,0,1)
 if(!wall){lid(0,0,-1);lid(1,0,1);return m}
 const floor=open?0:min(.6,wall/h)
 skin(wall,floor,-1);lid(1,0,1,wall)
 if(open)lid(0,0,-1,wall)
 else{lid(0,0,-1);lid(floor,wall,1,0,.5)}
 return m
}
function ring({r,thick,arc=360},detail){
 const full=arc>=360,n=max(4,round(around(r,detail)*(full?1:max(.35,arc/360)))),k=thick<.5?6:9
 const m=mesh(),c=thick/2
 for(let j=0;j<=n;j++)for(let q=0;q<=k;q++){
  const a=(full?tau*j/n:PI/2+(j/n-.5)*-arc*PI/180),b=tau*q/k
  const [u,v]=[cos(a),sin(a)],w=cos(b),e=sin(b)
  // A whole ring lies flat. Part of one stands up like a rainbow.
  if(full)vertex(m,(r+c*w)*u,c*e,-(r+c*w)*v,w*u,e,-w*v)
  else vertex(m,(r+c*w)*u,(r+c*w)*v,-c*e,w*u,w*v,-e)
 }
 for(let j=0;j<n;j++)for(let q=0;q<k;q++){
  const a=j*(k+1)+q,b=a+k+1
  m.i.push(a,b,b+1,a,b+1,a+1)
 }
 if(!full)for(const j of [0,n]){
  const a=PI/2+(j/n-.5)*-arc*PI/180,f=j?1:-1,base=m.shade.length
  for(let q=0;q<k;q++){const b=tau*q/k;vertex(m,(r+c*cos(b))*cos(a),(r+c*cos(b))*sin(a),-c*sin(b),f*sin(a),-f*cos(a),0)}
  for(let q=1;q<k-1;q++)m.i.push(base,base+q+(f>0?1:0),base+q+(f>0?0:1))
 }
 return m
}
export function shape(part,detail=1){
 switch(part.shape){
  case 'box':return box(part.size,max(.01,min(part.round??.12,min(...part.size)*.49)))
  case 'sphere':{
   const [x,y,z]=part.size||[part.r,part.r,part.r],n=around(max(x,y,z),detail),k=max(5,round(n*.55))
   const m=revolve(Array.from({length:k+1},(_,j)=>[sin(PI*j/k),-cos(PI*j/k)].map(v=>abs(v)<1e-9?0:v)),n)
   for(let j=0;j<m.p.length;j+=3){
    const a=m.n[j]/x,b=m.n[j+1]/y,c=m.n[j+2]/z,d=hypot(a,b,c)
    m.p[j]*=x;m.p[j+1]*=y;m.p[j+2]*=z;m.n[j]=a/d;m.n[j+1]=b/d;m.n[j+2]=c/d
   }
   return m
  }
  case 'cylinder':{
   const {r,h,top=r}=part,b=min(part.round??.1,h*.45,r*.9),c=min(b,max(.02,top)*.9),n=b<.25?1:3,rows=[]
   const corner=(q,y,e,up)=>{for(let k=0;k<=n;k++){const a=PI/2*(up?k:n-k)/n;rows.push([max(0,q-e*(1-cos(a))),y+(up?-1:1)*e*(1-sin(a))])}}
   if(b>0){corner(r,0,b,false);corner(top,h,c,true)}else rows.push([r,0],[top,h])
   return turned(rows,part,around(max(r,top),detail))
  }
  case 'lathe':{
   const rows=part.curve===false?part.profile:curve(part.profile,max(2,round(3.4*detail))).map(([r,y])=>[max(0,r),y])
   return turned(rows,part,around(max(...part.profile.map(v=>v[0])),detail))
  }
  case 'outline':{
   let pts=part.points
   if(part.curve){
    const k=max(2,round(3*detail)),n=pts.length,loop=[...pts,...pts,...pts]
    pts=curve(loop.slice(n-1,2*n+2),k).slice(k,k+n*k)
   }
   if(area(pts)<0)pts=pts.toReversed()
   const shortest=min(...pts.map(([x,y],k)=>hypot(x-pts[(k+1)%pts.length][0],y-pts[(k+1)%pts.length][1])))
   return extrude(pts,part.depth,min(max(.01,part.round??.1),part.depth*.45,max(.03,shortest*.6)))
  }
  case 'twist':return twist(part,detail)
  case 'ring':return ring(part,detail)
 }
}

function rotation([x,y,z],spin=0){
 const d=PI/180,mul=(a,b)=>a.map((_,i)=>[0,1,2].reduce((s,k)=>s+a[3*Math.floor(i/3)+k]*b[3*k+i%3],0))
 const X=[1,0,0,0,cos(x*d),-sin(x*d),0,sin(x*d),cos(x*d)],Z=[cos(z*d),-sin(z*d),0,sin(z*d),cos(z*d),0,0,0,1]
 const Y=a=>[cos(a),0,sin(a),0,1,0,-sin(a),0,cos(a)]
 return mul(Y(spin),mul(Z,mul(Y(y*d),X)))
}
// Every copy of a part, in the object's own space, before it is set down.
export function copies(part){
 const {repeat}=part,at=part.at||[0,0,0],turn=part.turn||[0,0,0],out=[]
 for(let k=0;k<(repeat?.count||1);k++){
  if(repeat?.ring!==undefined){
   const a=tau*k/repeat.count
   out.push({at:[at[0]+repeat.ring*sin(a),at[1],at[2]+repeat.ring*cos(a)],m:rotation(turn,a)})
  }else out.push({at:at.map((v,q)=>v+k*(repeat?.step?.[q]||0)),m:rotation(turn)})
 }
 return out
}
// The whole object, set down on y=0 and centred, with its true weight.
// Over budget, only the count comes back. Hostile specs stay cheap to refuse.
export function assemble(parts,detail=1,budget=Infinity){
 const pieces=[],meshes=parts.map(part=>shape(part,detail*(part.repeat?.count>5?.7:1)))
 const tris=meshes.reduce((n,m,k)=>n+m.i.length/3*(parts[k].repeat?.count||1),0)
 if(tris>budget)return {tris,pieces}
 for(const [index,part] of parts.entries()){
  const m=meshes[index],local=m.p,axis=[0,1,2].map(q=>{let a=Infinity,b=-Infinity;for(let k=q;k<local.length;k+=3){a=min(a,local[k]);b=max(b,local[k])}return b-a})
  for(const [copy,{at,m:R}] of copies(part).entries()){
   const p=new Array(local.length),n=new Array(local.length),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
   for(let k=0;k<local.length;k+=3)for(let q=0;q<3;q++){
    const v=p[k+q]=R[3*q]*local[k]+R[3*q+1]*local[k+1]+R[3*q+2]*local[k+2]+at[q]
    n[k+q]=R[3*q]*m.n[k]+R[3*q+1]*m.n[k+1]+R[3*q+2]*m.n[k+2]
    if(v<lo[q])lo[q]=v
    if(v>hi[q])hi[q]=v
   }
   let volume=0;const c=[0,0,0]
   for(let k=0;k<m.i.length;k+=3){
    const [a,b,d]=[m.i[k]*3,m.i[k+1]*3,m.i[k+2]*3]
    const v=(p[a]*(p[b+1]*p[d+2]-p[b+2]*p[d+1])-p[a+1]*(p[b]*p[d+2]-p[b+2]*p[d])+p[a+2]*(p[b]*p[d+1]-p[b+1]*p[d]))/6
    volume+=v
    for(let q=0;q<3;q++)c[q]+=v*(p[a+q]+p[b+q]+p[d+q])/4
   }
   pieces.push({part:index,copy,p,n,i:m.i,shade:m.shade,local,grain:axis.indexOf(max(...axis)),lo,hi,volume:abs(volume),centre:abs(volume)>1e-6?c.map(v=>v/volume):lo.map((v,q)=>(v+hi[q])/2)})
  }
 }
 const lo=[0,1,2].map(q=>min(...pieces.map(v=>v.lo[q]))),hi=[0,1,2].map(q=>max(...pieces.map(v=>v.hi[q])))
 const move=[-(lo[0]+hi[0])/2,-lo[1],-(lo[2]+hi[2])/2]
 for(const v of pieces){
  for(let k=0;k<v.p.length;k++)v.p[k]+=move[k%3]
  for(const list of [v.lo,v.hi,v.centre])for(let q=0;q<3;q++)list[q]+=move[q]
 }
 return {pieces,tris,size:hi.map((v,q)=>v-lo[q]),move}
}
