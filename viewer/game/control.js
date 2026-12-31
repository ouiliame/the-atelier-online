import * as T from 'three'
import {move,clear,spots,seats,footprint,floorRevision} from './floor.js'
import {route} from './routes.js'
const $=i=>document.getElementById(i)
const {sin,cos,hypot,atan2,min,max,abs,PI,exp}=Math,clamp=T.MathUtils.clamp
export const dist=(p,q)=>hypot(p.x-q.x,p.z-q.z)
export const angle=(a,b)=>atan2(sin(a-b),cos(a-b))
const damp=(a,b,k,dt)=>abs(a-b)<.00001?b:b+(a-b)*exp(-k*dt)
const V=(...p)=>new T.Vector3(...p)

// The walking map is two dimensional. The camera and picking rays travel
// *over* tables and chairs, but cannot see through walls or structural piers.
// Use oriented slabs in camera space, independent of the render mesh budget.
function height({x,z,r,u,v}){
 if(r)return r===.27?1.84:r===.185?1.66:r===.28?0:r===.55?.68:r===.43?1.11:.96
 if(min(u,v)>=1||u>=1.5&&v>.8||x===33.495)return 5.44
 if(u>=.325&&u<=.33&&v===u)return 5.44
 if(x>26.16&&x<27.11&&z<-9.3&&z>-11.6)return 2.19
 if(x>20.4&&x<21.55&&z<-16)return z<-18.77?1.51:.8
 if(x===30.37)return .42
 if(abs(x-8.88)<.02||x===21.62||v===.195)return 1.88
 if(v===.76)return .74
 if(x===13.62&&z>-4)return 1.18
 return v>1.4&&u<.3?.61:.96
}
const volumes=footprint.map(o=>({...o,h:height(o)}))
let geometryVersion=floorRevision
function refresh(){
 if(geometryVersion===floorRevision)return
 geometryVersion=floorRevision
 for(const [i,o] of footprint.entries())if(o.seat!==undefined)Object.assign(volumes[i],o)
}
// Equipment on the workbench has a much smaller footprint than its top.
volumes.push({x:21.06,z:-16.563,u:.207,v:.202,c:1,s:0,r:0,h:1.55},
 {x:21.046,z:-17.176,u:.18,v:.25,c:1,s:0,r:0,h:1.075})
for(const [x,z,u,v] of [[-.1,-10.2,.1,10.3],[49.1,-10.2,.1,10.3],[24.5,.1,24.5,.1],[24.5,-20.55,24.5,.1]]){
 volumes.push({x,z,u,v,c:1,s:0,h:5.44,r:0})
}
function obstruction(origin,dir,limit,pad){
 const vertical=min(.045,pad)
 for(const o of volumes){
  if(o.h===0||pad&&o.h<1.3&&origin.y>1.08&&dir.y>=0||origin.y+min(0,dir.y*limit)>o.h+vertical)continue
  const x=origin.x-o.x,z=origin.z-o.z
  const u=o.u+o.r+pad,v=o.v+o.r+pad
  const a=x*o.c-z*o.s,b=x*o.s+z*o.c
  const da=dir.x*o.c-dir.z*o.s||1e-10,db=dir.x*o.s+dir.z*o.c||1e-10
  const l=(-u-a)/da,r=(u-a)/da,f=(-v-b)/db,g=(v-b)/db
  let near=max(min(l,r),min(f,g)),far=min(max(l,r),max(f,g))
  if(far<=0||near>limit||near>far)continue
  const top=(o.h+vertical-origin.y)/(dir.y||1e-10)
  if(dir.y<0)near=max(near,top)
  else far=min(far,top)
  if(near<=0||near>far)continue
  limit=min(limit,near)
 }
 return limit
}

// Distance to a padded camera boom, with a soft shoulder at silhouette
// edges. A lone centre ray can retract several metres in a single frame
// when just grazing a column. Only nearby tall surfaces need this pass.
function cameraLimit(o,d,length){
 const x0=min(o.x,o.x+d.x*length)-1.15,x1=max(o.x,o.x+d.x*length)+1.15
 const z0=min(o.z,o.z+d.z*length)-1.15,z1=max(o.z,o.z+d.z*length)+1.15
 let limit=length
 for(const b of volumes){
  if(!b.h||b.h<1.3&&o.y>1.08&&d.y>=0)continue
  const u=b.u+b.r,v=b.v+b.r
  const w=abs(b.c)*u+abs(b.s)*v,h=abs(b.c)*v+abs(b.s)*u
  if(b.x+w<x0||b.x-w>x1||b.z+h<z0||b.z-h>z1)continue
  const a=(o.x-b.x)*b.c-(o.z-b.z)*b.s,f=(o.x-b.x)*b.s+(o.z-b.z)*b.c
  const da=d.x*b.c-d.z*b.s,df=d.x*b.s+d.z*b.c
  if(abs(a)<=u&&abs(f)<=v&&o.y<=b.h)continue
  for(let t=.09;t<limit+.11;t+=.11){
   const gap=max(abs(a+t*da)-u,abs(f+t*df)-v,o.y+t*d.y-b.h)
   const cost=t-.085+max(0,gap-.145)*(2.76+.13/t)
   if(cost<limit)limit=cost
  }
 }
 return limit
}

// Proxy ellipsoids follow individual controls and props. The final number
// is the forward offset from the walkable approach point to the object.
const fixtures={
 tea:[.14,.32,.16,0],sword:[.035,.47,.045,0],speaker:[2.86,.25,.28,.65],
 plant:[.88,.49,.83,.695],lamp:[1.23,.23,.31,.55],salon:[.05,.53,.045,0],
 window:[1.85,.65,1.1,.82],snacks:[1.13,.29,.26,.93],coffee:[1.13,.3,.28,.68],
 piano:[.76,.49,.35,.63],board:[1.22,.5,.66,.73],printer:[1.17,.31,.42,1],
 projector:[1.19,.25,.27,.602],easel:[1.35,.42,.46,.64],sound:[1.09,.29,.25,.75],
 toaster:[1.04,.206,.19,.947],microwave:[.67,.32,.22,.723],fridge:[1.06,.44,1,.58],
 fruit:[1.06,.235,.16,1.01],recycle:[.56,.71,.37,.43],taps:[1,.32,.42,.72],
 dishwasher:[.53,.45,.45,.48],sink:[.94,.45,.24,.77],books:[.47,.28,.19,1.10],
 note:[.767,.24,.12,.71],copier:[.95,.26,.22,.87],bar:[.78,.42,.54,.84],
 welcome:[.66,.77,.43,.78]
}
const proxies=[...seats,...spots].map(o=>{
 const [y,r,h,d]=fixtures[o.kind]||[.54,.32,.43,0]
 return {x:o.x+d*sin(o.yaw),y:y+(o.lift||0),z:o.z+d*cos(o.yaw),r,h,o}
})
const screen=spots.find(s=>s.kind==='projector')
if(screen)proxies.push({x:33.425,y:2.3,z:-3.15,r:.09,h:.98,w:1.67,o:screen})

function floorMarker(){
 const root=new T.Group()
 root.name='Walk destination'
 for(const [inner,outer,color] of [[.194,.252,0x401929],[.206,.241,0xffe6aa],[0,.045,0xffefd1]]){
  const ring=new T.Mesh(new T.RingGeometry(inner,outer,56),new T.MeshBasicMaterial({
   color,transparent:true,opacity:0,depthWrite:true,side:T.DoubleSide,toneMapped:false
  }))
  ring.rotation.x=-PI/2;ring.renderOrder=100+root.children.length
  root.add(ring)
 }
 root.visible=false
 let age=0
 return {
  set(scene,dest){
   if(!scene)return
   if(root.parent!==scene)scene.add(root)
   root.visible=true;age=0
   root.position.set(dest.x,.032,dest.z)
  },
  stop(){age=max(age,1.1)},
  update(dt){
   if(!root.visible)return
   age+=dt
   root.scale.setScalar(.93+.42*exp(-12*age))
   for(const mesh of root.children)mesh.material.opacity=.94*(1-T.MathUtils.smoothstep(age,.67,1.57))
   if(age>1.57)root.visible=false
  }
 }
}

export function controls(canvas,send,click,notice,describe,options={}){
 let yaw=.74,pitch=.31,zoom=3.2,first=false,trail=[],goal=null,destination=null,drag,joystick,last=null,seq=0,reach=3.2
 let lensYaw=yaw,lensPitch=pitch,stickX=0,stickZ=0,waitStand=0,cam,me,previous=0
 let pace=0,stalled=0,repairs=0,duelTime=0,wasDuel=false,initialize=true
 const pressed=new Set(),batch=new Map(),marker=floorMarker()
 const ray=new T.Raycaster(),vec=new T.Vector2(),target=V(),plane=new T.Plane(V(0,1,0),0)
 const pivot=V(),direction=V(),old=V(),oldQ=new T.Quaternion()
 const active=()=>!$('game').hidden&&$('backdrop').hidden&&$('chatForm').hidden
 const hint=document.createElement('div')
 hint.className='tag hint';hint.hidden=true;$('labels').append(hint)
 function unhover(){hint.hidden=true;canvas.style.cursor=''}
 function release(){clearTimeout(drag?.timer);drag=null;unhover()}
 function centerStick(){joystick=null;stickX=stickZ=0;$('stick').firstElementChild.style.transform=''}
 function reset(){release();pressed.clear();centerStick();pace=0}
 function cancel(){
  trail=[];goal=destination=null;stalled=repairs=0
  $('cancelRoute').hidden=true;marker.stop()
 }
 function seek(p,dest,done){
  if(p.seat!=null){notice('Stand up first');return}
  cancel()
  trail=route(p,dest)
  if(!trail.length){
   if(dist(p,dest)<1.7)done?.()
   else notice('Choose an open spot on the floor')
   return
  }
  destination=trail.at(-1);goal=done
  marker.set(options.scene?.(),destination)
  $('cancelRoute').hidden=false
 }
 $('cancelRoute').onclick=cancel
 function toggle(){first=!first;pitch=first?.06:.31;notice(first?'First person':'Third person')}
 $('view').onclick=toggle
 window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase()
  if(!active()||e.metaKey||e.altKey||e.ctrlKey||e.isComposing||e.target?.isContentEditable||e.target?.matches?.('input,textarea,select'))return
  if(['w','a','s','d','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
   e.preventDefault()
   pressed.add(k)
   if(!e.repeat&&!['shift','arrowleft','arrowright'].includes(k))cancel()
  }
  if(k==='v'&&!e.repeat)toggle()
 })
 window.addEventListener('keyup',e=>pressed.delete(e.key.toLowerCase()))
 window.addEventListener('blur',reset)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})

 function pick(e,context=false,activate=false){
  refresh()
  const bounds=canvas.getBoundingClientRect()
  vec.set((e.clientX-bounds.left)*2/bounds.width-1,1-(e.clientY-bounds.top)*2/bounds.height)
  ray.setFromCamera(vec,cam)
  const {origin,direction:d}=ray.ray
  const floor=ray.ray.intersectPlane(plane,target)?origin.distanceTo(target):Infinity
  const limit=obstruction(origin,d,min(floor,30),0)
  const at=floor<24&&d.y<0?{x:target.x,z:target.z}:null
  if(options.moving?.())return {at}
  const hits=[]
  function consider(o,x,y,z,r,h,w=r){
   const u=(x-origin.x)/r,v=(y-origin.y)/h,b=(z-origin.z)/w
   const dx=d.x/r,dy=d.y/h,dz=d.z/w
   const norm=dx*dx+dy*dy+dz*dz
   const t=(dx*u+dy*v+dz*b)/norm
   if(t<.13||t>16)return
   const gap=(u-dx*t)**2+(v-dy*t)**2+(b-dz*t)**2
   if(gap>1)return
   const near=t-Math.sqrt((1-gap)/norm)
   if(near>limit+.12)return
   hits.push({o,score:near+gap*.57-(o.id!=null?.22:0)})
  }
  for(const p of options.players?.()||[]){
   if(p===me||p.id===me?.id||p.rig?.root?.visible===false)continue
   const h=p.action==='meditate'?.54:typeof p.seat==='number'||p.seat==='piano'?.705:.91
   consider(p,p.rx??p.x,h,p.rz??p.z,.30,h+.02)
  }
  if(!wasDuel)for(const {o,x,y,z,r,h,w} of proxies)consider(o,o.kind?x:o.x,y,o.kind?z:o.z,r,h,w)
  if(!wasDuel)options.extra?.(ray,limit,hits,context,activate)
  hits.sort((a,b)=>a.score-b.score)
  const candidates=[...new Set(hits.map(hit=>hit.o))]
  const found=candidates[0]
  let ground=null
  if(found){
   ground={x:found.x,z:found.z}
  }else if(floor<30&&d.y<0){
   const t=limit<floor?max(0,limit-.31):floor
   ground={x:origin.x+t*d.x,z:origin.z+t*d.z}
  }
  return {found,ground,others:candidates.slice(1)}
 }
 function activate(e,context){
  if(!cam||!active())return
  const {found,ground,others,at}=pick(e,context,true),dest=found||ground
  if(options.moving?.())return options.move(at,context?'cancel':'drop')
  if(!dest)return
  if(context)return options.context?.(dest,e.clientX,e.clientY,ground,others)
  if(found?.special&&options.primary?.(found))return
  if(found?.special)return options.context?.(found,e.clientX,e.clientY,ground,others)
  if(found?.id!=null)return options.player?.(found)
  if(!wasDuel)click(dest)
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.addEventListener('pointerdown',e=>{
  if($('game').hidden||!$('backdrop').hidden||drag||e.button!==0&&e.button!==2)return
  if(!$('chatForm').hidden){$('chatForm').hidden=true;$('chat').hidden=false;$('message').blur()}
  options.dismiss?.()
  unhover()
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,context:e.button===2||e.ctrlKey,pan:false,touch:e.pointerType==='touch'}
  if(drag.touch)drag.timer=setTimeout(()=>{
   if(!drag||drag.pan)return
   drag.held=true;activate(e,true)
  },490)
 })
 canvas.addEventListener('pointerleave',unhover)
 canvas.addEventListener('pointermove',e=>{
  if(!drag&&cam&&active()&&e.pointerType==='mouse'){
   const {found,at}=pick(e),word=found&&describe(found)
   if(options.moving?.()){unhover();options.move(at,'preview');return}
   if(!word)return unhover()
   if(hint.textContent!==word)hint.textContent=word
   hint.hidden=false;canvas.style.cursor='pointer'
   hint.style.transform='translate('+clamp(e.clientX,116,innerWidth-116)+'px,'+max(60,e.clientY-12)+'px) translate(-50%,-100%)'
   return
  }
  if(e.pointerId!==drag?.id||drag.held)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.pan&&hypot(dx,dy)<(drag.touch?9:4))return
  drag.pan=true;clearTimeout(drag.timer)
  canvas.style.cursor='grabbing'
  yaw-=dx*(drag.touch?.0057:.0038)
  pitch=clamp(pitch+dy*(drag.touch?.0051:.0038),first?-1.17:-.15,first?1.24:1.2)
  drag.x=e.clientX;drag.y=e.clientY
 })
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(e.pointerId===drag?.id)release()
 })
 canvas.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  const {pan,held,context}=drag
  release()
  if(!pan&&!held)activate(e,context)
 })
 canvas.addEventListener('wheel',e=>{
  if(!active())return
  e.preventDefault();unhover()
  const delta=clamp(e.deltaY*(e.deltaMode===1?.22:.005),-1,1)
  if(first&&delta<=0)return
  if(first){first=false;zoom=.79;pitch=.18}
  zoom=clamp(zoom+delta,.38,6.6)
  if(zoom<.71){first=true;pitch=.07;zoom=.72}
 },{passive:false})
 const stick=$('stick')
 function thumb(e){
  if(joystick!==e.pointerId)return
  const b=stick.getBoundingClientRect(),x=e.clientX-b.x-b.width*.5,y=e.clientY-b.y-b.height*.5
  const mag=hypot(x,y),gain=clamp((mag-4)/29,0,1)/max(1,mag)
  stickX=x*gain;stickZ=-y*gain
  stick.firstElementChild.style.transform='translate('+stickX*30+'px,'+-stickZ*30+'px)'
 }
 stick.onpointerdown=e=>{cancel();joystick=e.pointerId;stick.setPointerCapture(joystick);thumb(e)}
 stick.onpointermove=thumb;stick.onlostpointercapture=centerStick
 function spawn(p){
  me=p;yaw=lensYaw=p.yaw;pitch=lensPitch=.29;last=null;seq=0;reach=zoom=3.2
  first=false;initialize=true;batch.clear();reset();cancel()
 }
 function fix(p,m){
  const sent=batch.get(m.seq)
  if(!sent||p.seat!=null||!clear(m.x,m.z))return
  const q=move(m.x,m.z,p.x-sent.x,p.z-sent.z)
  p.x=q.x;p.z=q.z
  for(const id of batch.keys())if(id<=m.seq)batch.delete(id)
  if(destination)stalled=.15
 }
 function sendMove(p,force){
  const now=performance.now()
  if(last&&!force&&now-last.t<55)return
  if(last&&dist(p,last)<.0001&&abs(angle(p.yaw,last.yaw))<.002)return
  last={x:p.x,z:p.z,yaw:p.yaw,t:now,seq:++seq,type:'move'}
  batch.set(seq,last);batch.delete(seq-32);send(last)
 }
 function step(p,dt){
  me=p
  const enabled=active(),key=k=>enabled&&pressed.has(k)?1:0
  const f=key('w')+key('arrowup')-key('s')-key('arrowdown')+stickZ,r=key('d')-key('a')+stickX
  const turn=key('arrowleft')-key('arrowright'),manual=hypot(f,r)
  if((manual||turn||trail.length)&&!hint.hidden)unhover()
  // The screen-right vector when facing +Z is −X.
  if(turn)yaw+=turn*dt*2.12
  if(p.seat!=null){
   pace=0;batch.clear();last=null
   if(manual&&performance.now()>waitStand){send({type:'stand'});waitStand=performance.now()+500}
   return 0
  }
  if(!enabled)return 0
  if(manual&&trail.length)cancel()
  const automatic=trail.length>0
  const speed=(key('shift')?4.1:2.12)*(automatic?1:min(1,manual))
  // Integrate speed analytically so the same hold covers the same distance
  // on a throttled phone and a high refresh monitor.
  const prev=pace
  pace=speed?damp(pace,speed,17,dt):0
  let remaining=speed*dt+(prev-pace)/17
  let distance=0
  if(automatic){
   // Spend the frame's distance across corners; never discard the remainder
   // of a step, skip a corner early, or steer the lens with the avatar.
   while(trail.length&&remaining>1e-7){
    const next=trail[0],d=dist(p,next)
    if(d<1e-6){trail.shift();continue}
    const w=min(1,remaining/d)
    const q=move(p.x,p.z,(next.x-p.x)*w,(next.z-p.z)*w)
    const advance=dist(p,q)
    distance+=advance;remaining-=d*w
    if(advance>1e-6)p.yaw=atan2(q.x-p.x,q.z-p.z)
    p.x=q.x;p.z=q.z
    if(dist(q,next)<1e-6){trail.shift();stalled=0}
    else if(dist(q,next)>=d-1e-5){stalled+=dt;break}
    else stalled=0
   }
   if(stalled>.14){
    stalled=0
    if(++repairs>2){cancel();notice('Choose a nearby open spot');return 0}
    trail=route(p,destination)
    if(!trail.length&&dist(p,destination)>.1){cancel();notice('That path is blocked');return 0}
   }
  }else if(manual){
   const dx=(f*sin(lensYaw)-r*cos(lensYaw))*remaining/manual
   const dz=(f*cos(lensYaw)+r*sin(lensYaw))*remaining/manual
   const q=move(p.x,p.z,dx,dz)
   distance=dist(p,q)
   // Face the intended heading when pushing against a wall. Submillimetre
   // collision corrections otherwise cause a rapid left/right flip.
   p.yaw=first?lensYaw:atan2(dx,dz)
   p.x=q.x;p.z=q.z
  }else if(first||turn)p.yaw=lensYaw
  if(distance>.00005)p.action='idle'
  const end=automatic&&!trail.length
  sendMove(p,end||!!(prev&&!speed))
  if(end){
   const done=goal
   pace=0;cancel();done?.()
  }
  return distance/max(dt,.001)
 }
 function camera(c,p,dt,dueling,watching=false){
  cam=c;refresh()
  old.copy(c.position);oldQ.copy(c.quaternion)
  lensYaw=damp(lensYaw,lensYaw+angle(yaw,lensYaw),32,dt)
  lensPitch=damp(lensPitch,pitch,28,dt)
  const mobile=c.aspect<.84,eye=first&&!dueling
  const sitting=typeof p.seat==='number'||p.seat==='piano',low=p.action==='meditate'
  let hidden=eye
  marker.update(dt)
  if(watching?.special){
   const {x,y,z,sx,sy,sz}=watching
   const a=watching.shade?watching.shade.yaw:Math.atan2((p.x-x)||.001,p.z-z)
   const width=Math.min(1.78,Math.max(.23,sx,sy,sz))
   const d=width*Math.max(1.38,1.05/c.aspect)
   pivot.set(x,y,z)
   direction.set(sin(a),y>1.8?-.23:watching.special==='piece'?.66:.46,cos(a)).normalize()
   c.position.copy(pivot).addScaledVector(direction,d)
   c.lookAt(pivot)
   hidden=true;initialize=true
  }else if(watching){
   c.position.set(20.77,1.154,-16.489)
   c.lookAt(21.06,1.071,-16.563)
   hidden=true
  }else if(dueling){
   duelTime=wasDuel?duelTime+dt:0
   const arm=max(3.08,2.07/c.aspect),drift=.155*sin(.56*duelTime)
   c.position.set(18.48+arm*sin(drift),2.04+.11*sin(.8*duelTime),-9.35-arm*cos(drift))
   c.lookAt(18.48,1.01,-9.35)
  }else if(eye){
   c.position.set(p.x,low?.81:sitting?1.2+(seats[p.seat]?.lift||0):1.615,p.z)
   c.rotation.set(-lensPitch,lensYaw+PI,0,'YXZ')
  }else{
   const a=p.seat!=null?max(.18,lensPitch):lensPitch
   const base=low?.63:sitting?.98+(seats[p.seat]?.lift||0):1.13
   const desired=min(zoom,3.65/max(.001,sin(a)))
   const snap=initialize||wasDuel||hypot(pivot.x-p.x,pivot.z-p.z)>1.6
   pivot.x=snap?p.x:damp(pivot.x,p.x,19,dt)
   pivot.z=snap?p.z:damp(pivot.z,p.z,19,dt)
   pivot.y=snap?base:damp(pivot.y,base,11,dt)
   direction.set(-sin(lensYaw)*cos(a),sin(a),-cos(lensYaw)*cos(a))
   const hard=obstruction(pivot,direction,max(reach,desired),.10)
   const limit=cameraLimit(pivot,direction,min(hard,desired))
   reach=snap?limit:min(hard,damp(reach,limit,limit<reach?26:6,dt))
   if(abs(limit-reach)<.003)reach=limit
   hidden=reach<.44
   c.position.copy(pivot).addScaledVector(direction,reach)
   c.position.y+=(1-T.MathUtils.smoothstep(reach,.16,1.85))*(low?.16:sitting?.22:.455)
   c.rotation.set(-a,lensYaw+PI,0,'YXZ')
  }
  initialize=false;wasDuel=!!dueling
  const fov=watching?.special?49:watching?max(41,2*atan2(.10,.3*c.aspect)*180/PI):eye?71:mobile?69:54
  if(fov!==c.fov){c.fov=fov;c.updateProjectionMatrix()}
  if(c.position.distanceToSquared(old)>.0000001||c.quaternion.angleTo(oldQ)>.0001)previous=performance.now()
  c.updateMatrixWorld()
  return {moving:performance.now()-previous<150,hidden}
 }
 return {spawn,seek,camera,step,reset,fix,cancel,isFirst:()=>first,get walking(){return !!trail.length},face(a){yaw=a;pitch=.26}}
}
