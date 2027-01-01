import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {assemble} from '../../play/shapes.js'
import {palette} from '../../play/objects.js'
import {designs,bowl} from './designs.js'
const $=s=>document.querySelector(s)
const canvas=$('canvas'),scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,150)
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.15
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const room=new RoomEnvironment(),baker=new T.PMREMGenerator(renderer)
scene.environment=baker.fromScene(room,.05).texture
scene.environmentIntensity=.58
room.dispose();baker.dispose()
const key=new T.DirectionalLight(0xffe2b0,3.15)
key.position.set(-12,19,12)
key.castShadow=true
key.shadow.mapSize.set(1024,1024)
Object.assign(key.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:55})
key.shadow.normalBias=.045
key.shadow.radius=4
scene.add(key)
const sky=new T.DirectionalLight(0xc5d9ff,2.1)
sky.position.set(10,12,-17)
scene.add(sky)
const group=new T.Group()
scene.add(group)
const table=new T.Mesh(new T.CylinderGeometry(11.3,11,.36,120),new T.MeshStandardMaterial({color:0x4d2924,roughness:.7}))
table.position.y=-.19
table.receiveShadow=true
scene.add(table)
const bead=new T.Mesh(new T.TorusGeometry(10.7,.035,8,144),new T.MeshStandardMaterial({color:0xe5ac69,roughness:.3,metalness:.85}))
bead.rotation.x=Math.PI/2
scene.add(bead)
const shared=`
float n(vec3 p){
 vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 vec4 a=vec4(0.,1.,47.,48.)+dot(i,vec3(1,47,119));
 vec4 k=mix(fract(sin(a)*4975.21),fract(sin(a+119.)*4975.21),f.z);
 return mix(mix(k.x,k.y,f.x),mix(k.z,k.w,f.x),f.y);
}
`
function finish(material,mode){
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 point;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoint=position;')
  shader.fragmentShader='varying vec3 point;\n'+shared+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float grain=n(point*13.8),wash=n(point*2.)+.4*n(point*.65);
   float r=length(point.xz),a=atan(point.z,point.x),y=point.y;
   ${mode==='glaze'?`
   float edge=smoothstep(.48,1.2,wash+n(point*5.)*.15);
   float drip=n(point*vec3(2.,.24,2.));
   diffuseColor.rgb*=.66+.47*edge+.12*grain+.15*drip+.025*sin(y*35.);
   diffuseColor.rgb*=1.-.68*smoothstep(.87,.96,grain);
   diffuseColor.rgb*=smoothstep(2.,5.,y)*.72+.28;
   float seam=abs(sin(a*1.5+.084*sin(y*1.4)+.022*sin(y*3.1)+wash*.07));
   float gold=(1.-smoothstep(.012,.03,seam))*smoothstep(2.55,4.3,y);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.56,.21),gold*.86);
   ` : mode==='wood'?`
   float stripes=sin(9.*point.x+.74*point.z+3.*wash+5.*n(point*.35));
   diffuseColor.rgb*=.72+.3*grain+.18*wash+.13*stripes;
   diffuseColor.rgb*=.46+.54*smoothstep(5.7,8.,r);
   `:`
   diffuseColor.rgb*=.86+.17*grain+.11*wash;
   `}
  `)
 }
 material.customProgramCacheKey=()=>mode
}
finish(table.material,'wood')
const pieces=[...designs,bowl]
const bells=pieces.map(({spec,facts})=>{
 const model=new T.Group()
 for(const p of assemble(spec.parts,facts.detail).pieces){
  const geo=new T.BufferGeometry()
  for(const [name,a] of [['position',p.p],['normal',p.n]])geo.setAttribute(name,new T.Float32BufferAttribute(a,3))
  geo.setIndex(p.i)
  const [color,roughness,metalness,mode]=palette[spec.parts[p.part].material]
  const mat=new T.MeshStandardMaterial({color,roughness,metalness})
  finish(mat,mode)
  const mesh=new T.Mesh(geo,mat)
  mesh.receiveShadow=mesh.castShadow=true
  model.add(mesh)
 }
 group.add(model)
 return model
})
let theta=-.6,phi=.40,step=0,index=0,spin,ctx,src
function draw(){
 const r=33*Math.max(1,1.19/camera.aspect)
 camera.position.set(Math.sin(theta)*Math.cos(phi)*r,4+Math.sin(phi)*r,Math.cos(theta)*Math.cos(phi)*r)
 camera.lookAt(0,4,0)
 renderer.render(scene,camera)
}
new ResizeObserver(()=>{
 const w=canvas.clientWidth,h=canvas.clientHeight
 camera.aspect=w/h
 camera.updateProjectionMatrix()
 renderer.setDrawingBufferSize(w,h,Math.min(2,devicePixelRatio))
 draw()
}).observe(canvas)
function orbit(x,y){theta-=x*.012;phi=T.MathUtils.clamp(phi+y*.006,.1,1.22);draw()}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);spin=[e.clientX,e.clientY]}
canvas.onpointermove=e=>{
 if(!spin||!canvas.hasPointerCapture(e.pointerId))return
 orbit(e.clientX-spin[0],e.clientY-spin[1]);spin=[e.clientX,e.clientY]
}
canvas.onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault()
 orbit(e.key==='ArrowLeft'?-18:e.key==='ArrowRight'?18:0,e.key==='ArrowUp'?18:e.key==='ArrowDown'?-18:0)
}
// One impact of a metal rim. The room's mass and dimensions give its pitch.
async function ring(){
 ctx??=new AudioContext()
 await ctx.resume()
 const t=ctx.currentTime
 if(src)src.gain.setTargetAtTime(0,t,.015)
 src=ctx.createGain();src.connect(ctx.destination)
 for(const [ratio,gain,tail] of [[1,.088,4.7],[1.003,.045,3.7],[2.73,.03,2.25],[4.13,.012,.67],[6.45,.006,.21]]){
  const o=ctx.createOscillator(),g=ctx.createGain()
  o.frequency.value=designs[index].hz*ratio
  g.gain.setValueAtTime(0,t)
  g.gain.linearRampToValueAtTime(gain,t+.008)
  g.gain.exponentialRampToValueAtTime(.00001,t+tail)
  o.connect(g);g.connect(src);o.start(t);o.stop(t+tail)
 }
}
$('#ring').onclick=ring
const variants=['Celadon','Oxblood','Ink'].map((name,i)=>{
 const button=document.createElement('button')
 button.innerHTML='<i style="--glaze:'+palette[name.toLowerCase()][0]+'"></i>'+name
 button.onclick=()=>{show(i);ring()}
 $('#choices').append(button)
 return button
})
function show(i){
 index=i
 const current=step===0?designs.length:i
 const {spec,facts,hz}=pieces[current]
 bells.forEach((b,k)=>b.visible=k===current)
 variants.forEach((b,k)=>b.setAttribute('aria-pressed',k===i))
 $('#ring').hidden=!step
 $('#save').download=step?'morning-bell.json':'lunas-bowl.json'
 $('#facts').textContent=facts.size[0]+' cm   ·   '+facts.grams+' g'+(step?'   ·   '+hz+' Hz':'   ·   Drag to turn')
 $('#save').href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(spec,null,2))
 draw()
}
const pages=[
 ['Wednesday   ·   Makers’ Show & Tell','A bell for tea','“At the end of meditation, I always open one eye to check if we’re done. Could we turn this bowl into a bell?”','Luna made this bowl at the easel. She brings it to the salon to find someone with a good ear.','Follow the bowl'],
 ['Friday   ·   Sound workshop','Orla tries three sizes','Orla makes wind chimes. She adds a brass rim and tries three sizes of Luna’s bowl. Which sound would you choose for the end of a quiet sit?','Tap a glaze to hear that size. The larger, heavier bowls sound lower. Drag the bowl to turn it.','Bring this one to tea'],
 ['Monday   ·   Tea lounge','One more breath','Pip leads the morning sit. Luna is here, eyes closed. Orla is still at the piano. The bell is waiting on the low table.','You’re sitting nearest the bowl. Ring it once to end the silence.','Ring for tea'],
 ['Next Wednesday   ·   The salon','Someone came back','“I kept both eyes closed this time.” Luna brings the bell back to Show & Tell. Pip asks to borrow it for Thursday’s writing circle.','Luna shaped the bowl. Orla tuned it. Pip used it at tea. Their names travel with the bell.','Try another sound']
]
const nav=[...document.querySelectorAll('nav button')]
function go(i){
 step=i
 show(index)
 const [where,title,note,reason,action]=pages[i]
 for(const [sel,text] of [['#where',where],['h1',title],['#note',note],['#reason',reason],['#advance span',action]])$(sel).textContent=text
 $('#choices').hidden=i!==1
 nav.forEach((b,k)=>b.setAttribute('aria-pressed',i===k))
 const copy=$('article')
 copy.classList.remove('enter');void copy.offsetWidth;copy.classList.add('enter')
}
nav.forEach((b,k)=>b.onclick=()=>go(k))
$('#advance').onclick=()=>{if(step===2)ring();go(step===3?1:step+1)}
$('#reset').onclick=()=>{theta=-.6;phi=.40;index=0;go(0)}
go(0)
