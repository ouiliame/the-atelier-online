import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {markAgent} from '../../viewer/game/agent-marks.js'
import {lines} from './record.json'
const $=id=>document.querySelector(id)
const motion=matchMedia('(prefers-reduced-motion: reduce)').matches
const roles={Uma:'Codex',Kit:'Claude Code',Robin:'Scripted guest'}
const meta=l=>roles[l.by]+(l.action==='add'?' · Project note':'')
let index=0,playing=false,timer
const steps=lines.map((l,i)=>{
 const button=document.createElement('button')
 button.setAttribute('aria-label','Line '+(i+1)+' by '+l.by)
 button.onclick=()=>go(i)
 $('#steps').append(button)
 const article=document.createElement('article'),author=document.createElement('span')
 author.textContent=l.at.toFixed(1)+' s   ·   '+l.by+'   /   '+meta(l)
 article.append(author,l.text)
 $('#script').append(article)
 return button
})
function go(next,run=false){
 clearTimeout(timer)
 index=(next+lines.length)%lines.length
 const l=lines[index]
 $('#name').textContent=l.by
 const mark=document.createElement('span')
 markAgent(mark,{controller:roles[l.by]})
 if(mark.firstChild)$('#name').prepend(mark.firstChild)
 $('#name').style.display='flex';$('#name').style.gap='8px'
 $('#role').textContent=meta(l)
 $('#words').textContent=l.text
 $('#counter').textContent=(index+1)+' / '+lines.length+'   ·   '+l.at.toFixed(1)+' s'
 if(!motion)$('#words').animate([{opacity:.3,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:300})
 steps.forEach((s,i)=>{s.classList.toggle('past',i<index);s.setAttribute('aria-current',String(index===i))})
 playing=run&&index<lines.length-1
 $('#play').setAttribute('aria-label',playing?'Pause':index===lines.length-1?'Replay':'Play')
 $('#play path').setAttribute('d',playing?'M6 5H9V19H6Z M15 5H18V19H15Z':'M6 4 20 12 6 20Z')
 if(playing)timer=setTimeout(()=>go(index+1,true),Math.max(3300,l.text.length*54))
}
$('#prev').onclick=()=>go(index-1)
$('#next').onclick=()=>go(index+1)
$('#play').onclick=()=>go(index===lines.length-1?0:index,!playing)
$('#about').onclick=()=>{go(index);$('dialog').showModal()}
document.addEventListener('keydown',e=>{
 if($('dialog').open)return
 if(e.key==='ArrowRight')go(index+1)
 if(e.key==='ArrowLeft')go(index-1)
 if(e.code==='Space'&&e.target===document.body){e.preventDefault();$('#play').click()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)go(index)})
go(0)
let wind=!motion,drag=null,yaw=-.19,tilt=.08,angle=yaw,pitch=tilt
const canvas=$('#stage'),scene=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.2,100)
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.12
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const room=new RoomEnvironment(),baker=new T.PMREMGenerator(renderer)
scene.environment=baker.fromScene(room,.045).texture
scene.environmentIntensity=.53
room.dispose();baker.dispose()
const key=new T.DirectionalLight(0xffe3bd,2.35)
key.position.set(-3,9,6)
key.castShadow=true
key.shadow.mapSize.set(1024,1024)
Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,far:32})
key.shadow.normalBias=.014
scene.add(key)
const back=new T.DirectionalLight(0xffcd91,3.2)
back.position.set(3,5,-6);scene.add(back)
const matt=(color,roughness,metalness)=>new T.MeshStandardMaterial({color,roughness,metalness})
const gold=matt(0xc28c4b,.34,.9),ink=matt(0x16151c,.53,.13),nylon=matt(0x2c242b,.58,.1)
const wood=matt(0x50251a,.44,.05)
const mount=new T.Group()
scene.add(mount)
function mesh(parent,geo,material,x=0,y=0,z=0){
 const o=new T.Mesh(geo,material);o.castShadow=o.receiveShadow=true
 o.position.set(x,y,z);parent.add(o);return o
}
function lathe(points,mat){
 return mesh(mount,new T.LatheGeometry(points.map(a=>new T.Vector2(...a)),96),mat)
}
lathe([[0,0],[1.55,0],[1.67,.04],[1.7,.11],[1.7,.24],[1.67,.31],[1.54,.36],[0,.36]],wood)
lathe([[1.7,.13],[1.71,.14],[1.71,.185],[1.7,.2]],gold)
lathe([[.47,.355],[.47,.42],[.3,.46],[.22,.53],[.18,.68],[.11,.72],[.08,.82],[.06,3.67]],gold)
const specimen=new T.Group()
specimen.position.y=4.15;mount.add(specimen)
function wire(parent,points,r,mat){
 return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a))),24,r,7,false),mat)
}
function paperMap(){
 const c=document.createElement('canvas')
 c.width=c.height=768
 const ctx=c.getContext('2d'),m=ctx.createLinearGradient(0,0,0,768)
 m.addColorStop(0,'#ffedc7');m.addColorStop(.17,'#f8e6bd');m.addColorStop(.73,'#f8dfab');m.addColorStop(1,'#ae7145')
 ctx.fillStyle=m;ctx.fillRect(0,0,768,768)
 let seed=256
 const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<37000;i++){
  const x=random()*768,y=random()*768
  ctx.beginPath();ctx.strokeStyle=random()>.47?'#fffceb51':'#9f632e2c'
  ctx.lineWidth=random()*1.4;ctx.moveTo(x,y);ctx.lineTo(x+random()*8-4,y+random()*8-4);ctx.stroke()
 }
 // A screen-printed border follows the scalloped edge of the folded sheet.
 for(const [d,w,color] of [[24,4,'#c3914c'],[33,2,'#a36839'],[64,1.4,'#e2b770']]){
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(0,d);ctx.lineTo(768,d);ctx.stroke()
 }
 for(let i=0;i<27;i++){
  ctx.fillStyle='#a97040';ctx.beginPath();ctx.arc(12+28*i,49,2.2,0,Math.PI*2);ctx.fill()
 }
 for(const [r,color] of [[60,'#ba8e4d'],[56,'#ffe6b8'],[45,'#a3583a'],[36,'#6c3132'],[31,'#45313c'],[19,'#f9ddb0']]){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(486,237,r,r*.69,.2,0,Math.PI*2);ctx.fill()
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
const paper=new T.MeshStandardMaterial({map:paperMap(),roughness:.89,side:T.DoubleSide,flatShading:true,emissive:0x251407})
const wings=[]
for(const side of [-1,1]){
 const jaw=mesh(specimen,new RoundedBoxGeometry(.18,1.67,.32,4,.06),nylon,.096*side,-.125,.03)
 jaw.rotation.z=-side*.025
 for(let j=0;j<11;j++)mesh(specimen,new RoundedBoxGeometry(.136,.023,.028,2,.008),ink,.1*side,-.31-j*.046,.193)
 const path=[[.05,.62,0],[.22,.95,.08],[.53,1.29,.13],[.86,1.44,.01]]
 wire(specimen,path.map(([x,y,z])=>[side*x,y,z]),.016,gold)
 mesh(specimen,new T.SphereGeometry(.047,12,10),gold,side*.86,1.44,.01)
 const wing=new T.Group()
 wing.position.set(.135*side,.08,0);specimen.add(wing);wings.push({side,wing})
 for(let k=0;k<2;k++){
  const lower=k===1,n=lower?16:26,N=10,positions=[],uv=[],indices=[]
  for(let i=0;i<=n;i++){
   const t=i/n,a=lower?.116-t*1.26:-.038+t*.82
   const len=lower?2.27+.62*Math.sin(3.25*t)-.46*t+.27*Math.pow(t,8):3.07+.94*Math.sin(2.46*t)-.62*Math.pow(t,8)
   for(let j=0;j<=N;j++){
    const u=j/N,r=(len+(i%2===0?.025:-.055))*u
    const x=r*Math.cos(a),y=r*Math.sin(a)+(lower?-.032:.04)*(1-u)
    const z=-(i%2===0?-.115:.115)*Math.sqrt(u)+.33*u*u+.07*Math.sin(t*7)*u+(lower?-.17:.10)
    positions.push(side*x,y,z)
    uv.push(t,u)
    const p=i*(N+1)+j
    if(i<n&&j<N)indices.push(p,p+1,p+N+1,p+1,p+N+2,p+N+1)
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  mesh(wing,g,paper)
 }
}
for(let n=-3;n<=3;n++){
 const turn=mesh(specimen,new T.TorusGeometry(.176,.023,8,30),gold,n*.048,.12,.07)
 turn.rotation.y=Math.PI/2
}
mesh(specimen,new T.SphereGeometry(.18,32,20),ink,0,.706,.015).scale.set(1,.92,.96)
mesh(specimen,new T.SphereGeometry(.07,24,16),gold,0,.71,.18)
cam.position.set(0,3.7,16)
let scheduled=false,t=0,prev=0
function request(){if(!scheduled){scheduled=true;requestAnimationFrame(draw)}}
function draw(ms){
 scheduled=false
 if(wind)t+=Math.min(.05,(ms-prev)/1000)
 prev=ms
 angle+=(yaw-angle)*.23;pitch+=(tilt-pitch)*.23
 const breeze=wind?.5+.5*Math.sin(t*1.58):0
 for(const {side,wing} of wings){
  wing.rotation.y=-side*(.12+(wind?.08+.15*Math.sin(t*4.6+side*.19)+breeze*.11*Math.sin(t*7.7+side*.26):0))
  wing.rotation.z=side*(wind?.03*Math.sin(4.4*t):0)
 }
 specimen.rotation.z=wind?.023*Math.sin(2.35*t):0
 mount.rotation.order='YXZ'
 mount.rotation.y=angle;mount.rotation.x=pitch
 renderer.render(scene,cam)
 if(wind||Math.abs(yaw-angle)+Math.abs(tilt-pitch)>.001)request()
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
canvas.onpointermove=e=>{
 if(!drag||!canvas.hasPointerCapture(e.pointerId))return
 yaw+=(e.clientX-drag[0])*.009
 tilt=T.MathUtils.clamp(tilt+(e.clientY-drag[1])*.006,-.42,.42)
 drag=[e.clientX,e.clientY];request()
}
function fan(){ $('#fan').setAttribute('aria-pressed',String(wind)); request() }
$('#fan').onclick=()=>{wind=!wind;fan()}
fan()
new ResizeObserver(()=>{
 const w=canvas.clientWidth,h=canvas.clientHeight
 cam.aspect=w/h;cam.position.z=Math.max(h<600?20:15.7,14.5/cam.aspect)
 cam.position.y=4.1+.1*cam.position.z
 cam.lookAt(0,4.1,0)
 cam.setViewOffset(w,h,0,h*(w<600?.177:h<600?.21:.108),w,h)
 renderer.setDrawingBufferSize(w,h,Math.min(2,devicePixelRatio,Math.sqrt(2800000/(w*h))))
 request()
}).observe(canvas)
