// Things agents have made, in the room. Each spec becomes triangles in
// play/shapes.js, the same ones the room weighed. Everything opaque shares
// one material and everything clear shares another, so a table full of
// objects costs two draws. Wood, brass, velvet and glaze are told apart per
// vertex and drawn from noise in the object's own space. No textures.
import * as T from 'three'
import {assemble} from '../../play/shapes.js'
import {palette,colorOf} from '../../play/objects.js'
import {spots} from '../../play/crafting.js'
import {slotById} from './surfaces.js'
import {conference} from './floor.js'
import {reach} from '../../atelier/viewer/skeleton.js'

const {PI,sin,cos,min,max,hypot}=Math
const most={objects:40,tris:60000}
const surfaces=['plain','wood','metal','velvet','linen','glaze','paper','print','light','crumb']
const hash=text=>{let x=2166136261;for(const c of text)x=Math.imul(x^c.charCodeAt(0),16777619);return (x^x>>>15)>>>0}

// Where display spots and workbenches are. Heights come from the furniture.
const oak=conference.table
const own={'oak-0':{x:oak.x-.48,y:oak.top,z:oak.z,yaw:.3},'oak-1':{x:oak.x-.92,y:oak.top,z:oak.z,yaw:-.2},'island-0':{x:23.12,y:.958,z:-10.56,yaw:.4},'tea-0':{x:46.36,y:.337,z:-17.22,yaw:.6}}
const turned={'island-1':-.35,'bench3-3':-.4,'bench3-5':.3}
export const anchors=new Map(spots.map(({id,place})=>{
 const s=own[id]||slotById.get(id)
 return [id,{place,x:s.x,y:s.y,z:s.z,yaw:turned[id]??s.yaw}]
}))
export const benches={
 press:[[20.67,.8,-17.7,-1.5],[20.65,.8,-16.86,-1.9]],art:[[7.9,.7465,-6.5,.2],[8.5,.7465,-6.52,-.3]],
 table:[[23.24,.779,-1.1,1.6],[23.3,.779,-4.35,1.4]],tea:[[45.9,.337,-17.2,.4],[46.25,.337,-17.9,-.4]],
 kitchen:[[23.92,.958,-11.22,.3],[24.87,.958,-11.22,-.3]],studio:[[14.42,.751,-10.05,0],[15.57,.751,-10.4,3]],
 music:[[13.15,.7465,-6.5,.3],[13.7,.7465,-6.52,-.2]]
}

const common=/* glsl */`
varying vec4 vKind;
varying vec4 vOwn;
varying float vUp;
uniform float circuit;
float cH(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float cN(vec3 x){
 vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`
// Every pattern fades to its mean before it would shimmer. px is how many
// centimetres of the object one pixel covers.
const finish=/* glsl */`
#include <normal_fragment_maps>
{
 vec3 cp=vOwn.xyz;float wear=vOwn.w,id=floor(vKind.z+.5);
 float px=max(length(dFdx(cp)),length(dFdy(cp)));
 vec3 cv=normalize(vViewPosition);
 float h=0.,facing=saturate(dot(cv,normal));
 roughnessFactor=vKind.x;metalnessFactor=vKind.y;
 float broad=cN(cp*.55+7.);
 float near_=1.-smoothstep(.02,.1,px),mid=1.-smoothstep(.06,.35,px);
 if(id<.5){diffuseColor.rgb*=.94+.12*broad;}
 else if(id<1.5){
  float bend=cN(cp*vec3(.09,.4,.4))*2.6+cN(cp*vec3(.3,1.3,1.3))*.5;
  float ring=.5+.5*sin((length(cp.yz+vec2(3.1,5.3))+bend)*7.2);
  float fibre=cN(cp*vec3(.9,17.,17.)),pore=smoothstep(.66,.9,cN(cp*vec3(1.6,34.,34.)));
  float g=mix(.5,ring,mid);
  diffuseColor.rgb*=mix(vec3(1.17,1.13,1.08),vec3(.63,.55,.5),g*g*.8)*(1.-.24*(fibre-.5)*mid)*(1.-.38*pore*near_);
  roughnessFactor+=.1*g-.05+.16*pore*near_;h=-.012*pore*near_-.004*g;
 }else if(id<2.5){
  float brush=cN(cp*vec3(.7,46.,46.));
  diffuseColor.rgb*=.93+.1*broad+.07*(brush-.5)*near_;
  roughnessFactor+=.13*(brush-.5)*near_+.13*smoothstep(.55,.9,broad)*wear;h=.0022*brush*near_;
 }else if(id<3.5){
  // Velvet is dark face on and lights up at the edge of a fold.
  float pile=cN(cp*vec3(15.)),lean=cN(cp*.9+3.);
  diffuseColor.rgb*=.55+.55*lean+(pile-.5)*.3*near_;
  diffuseColor.rgb+=diffuseColor.rgb*3.1*pow(1.-facing,2.4)+vec3(.05,.008,.014)*pow(1.-facing,3.);
 }else if(id<4.5){
  vec2 w=vec2(atan(cp.y,cp.z)*max(1.,length(cp.yz)),cp.x)/.14;
  vec2 t=.5+.5*sin(w*6.2832);float slub=cN(cp*vec3(1.1,7.,7.));
  float weave=mix(t.x,t.y,step(.5,fract((floor(w.x)+floor(w.y))*.5)));
  float seen=1.-smoothstep(.025,.075,px);
  diffuseColor.rgb*=.93+.1*slub+(weave-.5)*.22*seen;h=.012*weave*seen;
 }else if(id<5.5){
  // Glaze thins on edges and pools below them.
  float run=cN(vec3(cp.xz*.8,vUp*.22)),speck=smoothstep(.83,.9,cN(cp*9.));
  diffuseColor.rgb*=.8+.34*run+.1*broad;
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45,speck*.45*mid);
  roughnessFactor+=.09*run*wear+.03;h=.01*broad;
 }else if(id<6.5){
  float fibre=cN(cp*vec3(5.,23.,23.));
  diffuseColor.rgb*=.95+.08*broad+(fibre-.5)*.1*near_;h=.003*fibre*near_;
 }else if(id<7.5){
  // Printed courses run with the height of the object, 1.2 mm apart.
  float seen=1.-smoothstep(.03,.08,fwidth(vUp)),side=1.-smoothstep(.75,.98,abs((vec4(normal,0.)*viewMatrix).y));
  float course=.5+.5*cos(vUp/.12*6.2832);
  diffuseColor.rgb*=1.-.17*course*course*seen*side;
  roughnessFactor+=.1*(course-.5)*seen*side;h=-.013*course*seen*side;
  // Thin plastic carries a little light along its edge.
  diffuseColor.rgb*=1.+.35*pow(1.-facing,3.);
 }else if(id>8.5){
  float crumb=cN(cp*4.6),fine=cN(cp*15.);
  diffuseColor.rgb*=.66+.5*crumb+(fine-.5)*.34*near_;h=.05*crumb*mid+.012*fine*near_;
 }
 diffuseColor.rgb*=1.-.16*wear*smoothstep(.45,.8,cN(cp*1.7+19.));
 if(h!=0.){
  vec3 sx=dFdx(-vViewPosition)*100.,sy=dFdy(-vViewPosition)*100.;
  vec3 a=cross(sy,normal),b=cross(normal,sx);float det=dot(sx,a);
  vec3 grad=sign(det)*(dFdx(h)*a+dFdy(h)*b);
  normal=normalize(abs(det)*normal-grad*1.6);
 }
 roughnessFactor=clamp(roughnessFactor,.05,1.);
}
`
function solid(circuit){
 const m=new T.MeshStandardMaterial({vertexColors:true,envMapIntensity:1.35})
 m.name='Handmade'
 m.customProgramCacheKey=()=>'atelier-handmade-1'
 m.onBeforeCompile=shader=>{
  shader.uniforms.circuit=circuit
  shader.vertexShader='attribute vec4 kind;attribute vec4 own;attribute float up;varying vec4 vKind;varying vec4 vOwn;varying float vUp;\n'+
   shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvKind=kind;vOwn=own;vUp=up;')
  shader.fragmentShader=common+shader.fragmentShader.replace('#include <normal_fragment_maps>',finish)
   .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vColor.rgb*vec3(1.,.72,.42)*vKind.w*circuit;')
 }
 return m
}
// Smoked glass, and the soft shadow under everything that rests on a table.
function clear(){
 const m=new T.MeshStandardMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,roughness:.05,envMapIntensity:2.2})
 m.name='Handmade glass'
 m.customProgramCacheKey=()=>'atelier-handmade-glass-1'
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 tint;varying vec4 vTint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTint=tint;')
  shader.fragmentShader='varying vec4 vTint;\n'+shader.fragmentShader
   .replace('#include <color_fragment>','diffuseColor=vec4(abs(vTint.rgb),vTint.a);')
   .replace('#include <opaque_fragment>',`if(vTint.r<0.){outgoingLight=vec3(0.);}
    else diffuseColor.a=clamp(vTint.a+.62*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6),0.,1.);
    #include <opaque_fragment>`)
 }
 return m
}

const pen=()=>({position:[],normal:[],color:[],kind:[],own:[],up:[],tint:[],index:[]})
// Bake one object at a position in metres into a pair of growing meshes.
export function bake(o,at,solids,clears,ground=true){
 const {spec,quality=2}=o,parts=spec.parts,done=new Set(o.built??parts.map((_,k)=>k))
 const all=assemble(parts,o.facts?.detail??1),bulbs=[]
 const pieces=all.pieces.filter(p=>done.has(p.part)),c=cos(at.yaw||0),s=sin(at.yaw||0),scale=.01
 const wear=[1,.62,.3,.08][quality??2],color=new T.Color(),seed=hash(spec.name)
 const lights=pieces.filter(p=>parts[p.part].material==='light')
 const place=(x,y,z)=>[at.x+(x*c+z*s)*scale,at.y+y*scale,at.z+(z*c-x*s)*scale]
 for(const p of lights)bulbs.push(new T.Vector3(...place(...p.centre)))
 let foot=0
 for(const [n,p] of pieces.entries()){
  const material=parts[p.part].material,[hex,rough,metal,surface]=palette[material],glass=surface==='glass',light=surface==='light'
  const out=glass?clears:solids,base=out.position.length/3
  // Rough work is a degree or so out of true. Fine work is not.
  const lean=(quality??2)<1&&p.lo[1]>.2?((seed>>n%13)%7-3)*.0045:0
  color.set(hex)
  const shift=(hash(material+p.part+'/'+p.copy)%977)/31,g=p.grain,soft=['linen','paper','print','glaze'].includes(surface)
  for(let k=0;k<p.p.length;k+=3){
   let [x,y,z]=[p.p[k],p.p[k+1],p.p[k+2]]
   x+=(y-p.lo[1])*lean
   const [X,Y,Z]=place(x,y,z),nx=p.n[k],ny=p.n[k+1],nz=p.n[k+2]
   out.position.push(X,Y,Z);out.normal.push(nx*c+nz*s,ny,nz*c-nx*s)
   if(ground&&y<1.5)foot=max(foot,hypot(x,z))
   // Shade the inside of vessels, undersides, and the line on the table.
   let shade=p.shade[k/3]*(ground?.74+.26*min(1,y/1.3):1)*(ny<-.4?.8:1)
   if(glass){out.tint.push(color.r*shade,color.g*shade,color.b*shade,.36);continue}
   let glow=0
   if(light)glow=o.on?7:0
   else if(o.on&&soft)for(const b of lights){
    const d=hypot(x-b.centre[0],y-b.centre[1],z-b.centre[2])
    glow+=(surface==='glaze'?.12:surface==='print'?.6:2.6)*Math.exp(-d*d/60)
   }
   out.color.push(color.r*shade,color.g*shade,color.b*shade)
   out.kind.push(min(1,rough+(1-metal*.45)*(wear-.3)*.16),metal,surfaces.indexOf(surface),glow)
   const l=k,a=p.local
   out.own.push(a[l+g]+shift,a[l+(g+1)%3],a[l+(g+2)%3],wear);out.up.push(y)
  }
  for(const i of p.i)out.index.push(base+i)
 }
 if(ground&&foot){
  const r=foot*1.28+1.4,base=clears.position.length/3,n=28
  clears.position.push(at.x,at.y+.0012,at.z);clears.normal.push(0,1,0);clears.tint.push(-1,0,0,.6)
  for(const [q,a] of [[.62,.5],[.8,.2],[1,0]])for(let j=0;j<n;j++){
   const t=2*PI*j/n
   clears.position.push(at.x+r*q*sin(t)*scale,at.y+.0012,at.z+r*q*cos(t)*scale);clears.normal.push(0,1,0);clears.tint.push(-1,0,0,a)
  }
  for(let j=0;j<n;j++){
   const k=(j+1)%n
   clears.index.push(base,base+1+j,base+1+k)
   for(const q of [0,1]){const a=base+1+q*n,b=a+n;clears.index.push(a+j,b+j,b+k,a+j,b+k,a+k)}
  }
 }
 return {bulbs,tris:pieces.reduce((n,p)=>n+p.i.length/3,0),size:all.size}
}
function mesh(p,material,keys){
 if(!p.index.length)return null
 const g=new T.BufferGeometry()
 for(const [key,n] of keys)g.setAttribute(key,new T.Float32BufferAttribute(p[key],n))
 g.setIndex(p.index);g.computeBoundingSphere()
 return new T.Mesh(g,material)
}
const opaque=[['position',3],['normal',3],['color',3],['kind',4],['own',4],['up',1]],glassy=[['position',3],['normal',3],['tint',4]]

// The bell. Three partials of struck metal and a soft strike, synthesized when
// it rings. Browsers allow sound only after a click or a key, so wait for one.
function ringer(){
 let ctx=null,out
 const wake=()=>{
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!ctx&&Audio){ctx=new Audio();out=ctx.createDynamicsCompressor();out.connect(ctx.destination)}
  ctx?.resume?.()
 }
 const events=typeof window==='undefined'?[]:['pointerdown','keydown']
 for(const name of events)window.addEventListener(name,wake,{once:true,passive:true})
 return {
  ring(hz,distance){
   const level=.16*max(0,1-distance/14)**2
   if(!ctx||ctx.state!=='running'||level<.002)return
   const at=ctx.currentTime+.02
   for(const [ratio,gain,decay] of [[.5,.35,3.4],[1,1,2.8],[2.01,.45,1.7],[2.98,.22,1],[4.17,.12,.5]]){
    const tone=ctx.createOscillator(),amp=ctx.createGain()
    tone.frequency.value=hz*ratio
    amp.gain.setValueAtTime(0,at);amp.gain.linearRampToValueAtTime(level*gain,at+.006);amp.gain.exponentialRampToValueAtTime(.0001,at+decay)
    tone.connect(amp).connect(out);tone.start(at);tone.stop(at+decay+.05)
   }
  },
  dispose(){for(const name of events)window.removeEventListener(name,wake);ctx?.close?.();ctx=null}
 }
}
// Warm motes lift off something at the moment it is finished.
function motes(){
 const n=34,seed=[];for(let k=0;k<n;k++)seed.push((k+.5)/n,k*2.39996,(k*.618)%1)
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(seed,3))
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{age:{value:9},size:{value:900}},
  vertexShader:`uniform float age,size;varying float a;
   void main(){float t=clamp(age/2.8-position.z*.22,0.,1.),r=.05+.11*position.x+.05*t;
    vec4 e=modelViewMatrix*vec4(r*sin(position.y+t*.9),.02+.34*t*(.5+position.z),r*cos(position.y+t*.9),1.);
    gl_Position=projectionMatrix*e;gl_PointSize=clamp(size*.0085*(1.-.5*t)/max(.1,-e.z),1.5,16.);a=smoothstep(0.,.12,t)*(1.-smoothstep(.45,1.,t));}`,
  fragmentShader:`varying float a;void main(){vec2 p=gl_PointCoord*2.-1.;gl_FragColor=vec4(vec3(1.,.66,.3)*1.5,a*exp(-4.*dot(p,p))*.8);}`})
 const p=new T.Points(g,m);p.name='Just finished';p.frustumCulled=false;p.visible=false
 return p
}

// `load` fetches a design once. A viewer without the endpoint, or a design
// that has since gone, simply shows one thing fewer.
const fetchDesign=id=>fetch('/api/rooms/atelier/object?id='+encodeURIComponent(id)).then(r=>r.ok?r.json():null).catch(()=>undefined)
export function craftedStage(room,{load=fetchDesign,world={}}={}){
 const circuit={value:1},stuff=solid(circuit),glass=clear()
 const still=new T.Group(),zones=new Map(),held=new Map(),designs=new Map(),asked=new Set()
 still.name='Made in the Atelier'
 room.model.add(still)
 // Prepare once, before anything exists, so the first object never stalls.
 const probe=new T.Group();probe.add(new T.Mesh(new T.BufferGeometry(),stuff),new T.Mesh(new T.BufferGeometry(),glass))
 room.prep?.(probe)
 const bell=ringer(),glint=motes()
 room.guests.add(glint)
 // What this viewer has already seen and heard. Nothing old is replayed.
 const states=new Map(),rung=new Map()
 let items=[],stamp='',dead=false,lit=true,started=false,glinted=-1
 const key=o=>o.id+'/'+o.look
 function pair(solids,clears,parent,name){
  const group=new T.Group();group.name=name
  const a=mesh(solids,stuff,opaque),b=mesh(clears,glass,glassy)
  if(a){a.castShadow=a.receiveShadow=true;group.add(a)}
  if(b){b.renderOrder=2;group.add(b)}
  parent.add(group)
  return group
 }
 const drop=group=>{group.removeFromParent();for(const m of group.children)m.geometry.dispose()}
 function design(o){
  const d=o.design||designs.get(key(o))
  if(!d&&!asked.has(key(o))&&asked.size<4){
   asked.add(key(o))
   load(o.id).then(found=>{
    asked.delete(key(o))
    if(dead)return
    // A dropped connection is not an answer. Ask again with the next poll.
    if(found===undefined){stamp='';return}
    designs.set(key(o),found?.spec?found:{missing:true})
    if(designs.size>90)designs.delete(designs.keys().next().value)
    arrange(true)
   })
  }
  return d?.spec?{...d,on:o.on}:null
 }
 // Rebuild only the tables that changed. Everything on a table is one mesh.
 function arrange(force){
  const next=JSON.stringify(items.map(o=>[key(o),o.where,o.on]))
  if(!force&&next===stamp)return
  stamp=next
  const plan=new Map(),benchUse={},carried=new Map()
  let budget=most.tris
  // What people are holding comes first if a room is ever over its budget.
  for(const o of items.slice(0,most.objects).sort((a,b)=>(b.where.at==='hands')-(a.where.at==='hands'))){
   const {at}=o.where,d=design(o)
   if(!d||(budget-=d.facts?.tris||0)<0)continue
   if(at==='hands'||at==='worn'){carried.set(o.id,{o,d});continue}
   let spot
   if(at==='spot')spot=anchors.get(o.where.spot)
   else{
    const n=benchUse[o.where.place]=(benchUse[o.where.place]??-1)+1,b=benches[o.where.place]?.[n]
    spot=b&&{place:o.where.place,x:b[0],y:b[1],z:b[2],yaw:b[3]}
   }
   if(!spot)continue
   if(!plan.has(spot.place))plan.set(spot.place,[])
   plan.get(spot.place).push({o,d,spot})
  }
  let changed=false
  for(const [place,zone] of zones)if(!plan.has(place)){drop(zone.group);zones.delete(place);changed=true}
  for(const [place,list] of plan){
   const mark=JSON.stringify(list.map(({o,spot})=>[key(o),o.on,spot.x,spot.z])),old=zones.get(place)
   if(old?.mark===mark)continue
   if(old)drop(old.group)
   const a=pen(),b=pen(),bulbs=[]
   for(const {o,d,spot} of list){const made=bake(d,spot,a,b);if(o.on)bulbs.push(...made.bulbs)}
   zones.set(place,{mark,bulbs,group:pair(a,b,still,'Made things · '+place)});changed=true
  }
  for(const [id,h] of held)if(carried.get(id)?.o.where.who!==h.who||key(carried.get(id).o)+carried.get(id).o.on!==h.mark){drop(h.group);held.delete(id)}
  for(const [id,{o,d}] of carried)if(!held.has(id)){
   const a=pen(),b=pen(),{size}=bake(d,{x:0,y:0,z:0,yaw:o.where.at==='worn'?0:.12},a,b,false)
   const group=pair(a,b,room.guests,d.spec.name)
   group.visible=false
   held.set(id,{group,who:o.where.who,worn:o.where.at==='worn',mark:key(o)+o.on,size:size.map(v=>v*.01)})
  }
  if(changed)glowing()
 }
 // Lamps light the table they stand on. The room bakes that until it changes.
 function glowing(){
  world.bulbs=lit?[...zones.values()].flatMap(z=>z.bulbs):[]
  room.touch?.()
 }
 const spotFor=o=>{
  if(o.where.at==='spot')return anchors.get(o.where.spot)
  const b=o.where.at==='bench'&&benches[o.where.place]?.[0]
  return b&&{x:b[0],y:b[1],z:b[2]}
 }
 // Returns who finished something since the last look, so people can turn.
 function moments(){
  const finished=[]
  for(const o of items){
   const before=states.get(o.id),spot=spotFor(o)
   if(started&&before==='making'&&o.state==='finished'){
    finished.push(o.maker)
    if(spot){glint.position.set(spot.x,spot.y,spot.z);glinted=0}
   }
   if(started&&o.tone&&o.rang>(rung.get(o.id)||0)){
    const at=spot&&room.camera?room.camera.position.distanceTo(new T.Vector3(spot.x,spot.y,spot.z)):3
    bell.ring(o.tone,at)
   }
   states.set(o.id,o.state);if(o.rang)rung.set(o.id,o.rang)
  }
  for(const id of states.keys())if(!items.some(o=>o.id===id)){states.delete(id);rung.delete(id)}
  started=true
  return finished
 }
 function sync(list,lights){
  items=Array.isArray(list)?list.filter(o=>o&&o.where):[]
  const on=lights!==false
  if(on!==lit){lit=on;circuit.value=on?1:0;glowing()}
  arrange(false)
  return moments()
 }
 const q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),pole=new T.Vector3()
 // Run after the actors are posed. Both hands come up under the thing.
 function update(members,dt=0){
  glint.visible=glinted>=0&&glinted<3.6
  if(glint.visible){
   glinted+=dt;glint.material.uniforms.age.value=glinted
   if(room.renderer)glint.material.uniforms.size.value=room.renderer.domElement.height
  }
  for(const h of held.values()){
   const g=members.get(h.who),r=g?.actor?.tagRig
   h.group.visible=!!g&&g.root.visible
   if(!g)continue
   if(h.group.parent!==g.root)g.root.add(h.group)
   if(!r){h.group.position.set(0,1.02,.34);continue}
   const [w,tall]=h.size
   if(h.worn){
    h.group.position.set(-.075,.055,.128).applyQuaternion(r.ribs.q).add(r.ribs.p)
    h.group.quaternion.copy(r.ribs.q)
    continue
   }
   const low=min(.02,-.2+max(0,.22-tall)*.5),out=.24+min(.18,h.size[2]*.5)
   h.group.position.set(0,low,out).add(r.ribs.p);h.group.quaternion.identity()
   for(const m of r.limbs){
    const half=min(.19,max(.045,w*.36))
    v.set(m.s*(half+.045),low+.01,out-.075).add(r.ribs.p)
    q.setFromEuler(e.set(-.25,-m.s*.55,-m.s*1.15));e.setFromQuaternion(q)
    reach(r,m,v,[e.x,e.y,e.z],pole.set(m.s*.55,-1,-.45),false,true,0)
    for(const [i,chain] of m.fingers.entries())for(const [j,b] of chain.entries())b.rotation.x=i===4?.35:[.32,.42,.24][j]
   }
  }
 }
 function dispose(){
  dead=true
  for(const z of zones.values())drop(z.group)
  for(const h of held.values())drop(h.group)
  bell.dispose();glint.removeFromParent();glint.geometry.dispose();glint.material.dispose()
  still.removeFromParent();stuff.dispose();glass.dispose()
 }
 return {sync,update,dispose,get tris(){return [...zones.values(),...held.values()].reduce((n,z)=>n+z.group.children.reduce((k,m)=>k+m.geometry.index.count/3,0),0)}}
}
