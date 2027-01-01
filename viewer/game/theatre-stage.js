// Articulated paper moth and shadow puppet. Mount only during rehearsal.
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function mountStage(canvas, onChange = () => {}) {
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-5,5,4,-4,.1,80)
 const postRadius=.078
 const stand=new T.Group(),hanger=new T.Group()
 scene.add(stand,hanger)
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.12
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const room=new RoomEnvironment(),baker=new T.PMREMGenerator(renderer)
 const env=baker.fromScene(room,.045)
 scene.environment=env.texture
 scene.environmentIntensity=.53
 room.dispose();baker.dispose()
 const key=new T.DirectionalLight(0xffe3bd,2.35)
 key.position.set(-3,9,6)
 key.castShadow=true
 key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{left:-5,right:5,top:7.5,bottom:-2.5,far:32})
 key.shadow.normalBias=.014
 scene.add(key)
 const back=new T.DirectionalLight(0xffcd91,3.2)
 back.position.set(3,5,-6);scene.add(back)
 const matt=(color,roughness,metalness)=>new T.MeshStandardMaterial({color,roughness,metalness})
 const gold=matt(0xc28c4b,.34,.9),ink=matt(0x16151c,.53,.13),nylon=matt(0x2c242b,.58,.1)
 const wood=matt(0x74351f,.43,.05)
 function mesh(parent,geo,material,x=0,y=0,z=0){
  const o=new T.Mesh(geo,material);o.castShadow=o.receiveShadow=true
  o.position.set(x,y,z);parent.add(o);return o
 }
 function lathe(points,mat){
  return mesh(stand,new T.LatheGeometry(points.map(a=>new T.Vector2(...a)),96),mat)
 }
 lathe([[0,0],[1.55,0],[1.67,.04],[1.7,.11],[1.7,.24],[1.67,.31],[1.54,.36],[0,.36]],wood)
 lathe([[1.7,.13],[1.71,.14],[1.71,.185],[1.7,.2]],gold)
 lathe([[.47,.355],[.47,.42],[.3,.46],[.22,.53],[.18,.68],[.11,.72],[postRadius,.82],[postRadius,3.7]],gold)
 const specimen=new T.Group()
 specimen.position.y=4.3;scene.add(specimen)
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

 // Brass clamp and braided cord carry the moth from above in the second rig.
 const brass=matt(0xf0b661,.31,.76)
 brass.emissive.setHex(0x482308)
 const cord=matt(0xb58042,.61,.28)
 mesh(hanger,new T.CylinderGeometry(.027,.027,10,12),cord,0,11.05,-.16)
 mesh(hanger,new T.TorusGeometry(.13,.032,9,36),brass,0,6.01,-.16)
 mesh(hanger,new T.CylinderGeometry(.085,.085,.21,24),gold,0,5.79,-.16)
 for(const y of [5.7,5.78,5.86])mesh(hanger,new T.CylinderGeometry(.102,.102,.025,24),brass,0,y,-.16)
 for(const s of [-1,1]){
  wire(hanger,[[0,5.73,-.16],[s*.15,5.59,-.16],[s*.11,5.25,-.16],[s*.18,5.03,-.16],[s*.18,4.83,-.16]],.047,brass)
  mesh(hanger,new RoundedBoxGeometry(.099,.26,.32,3,.035),gold,s*.185,4.81,-.075)
 }
 mesh(hanger,new T.SphereGeometry(.086,18,12),brass,0,5.44,-.12)

 // The rabbit and post share z=0. Bend the rod forward below the pivot so
 // the operator's hand can stay in front of the broad foot of the stand.
 const hare=new T.Group()
 scene.add(hare)
 hare.position.y=1.27
 const silhouette=new T.Shape()
 silhouette.moveTo(.79,.235)
 const curve=(...p)=>silhouette.bezierCurveTo(...p)
 curve(.79,.31,.68,.34,.65,.397)
 curve(.59,.51,.52,.543,.4,.53)
 curve(.345,.68,.15,.922,-.065,.917)
 curve(-.132,.91,-.079,.713,.257,.472)
 curve(.061,.575,-.161,.767,-.34,.69)
 curve(-.38,.565,-.095,.372,.198,.34)
 curve(.117,.226,.02,.185,-.101,.183)
 curve(-.304,.229,-.53,.147,-.606,.038)
 curve(-.754,.182,-.96,-.07,-.708,-.156)
 curve(-.68,-.164,-.642,-.166,-.614,-.157)
 curve(-.595,-.226,-.551,-.285,-.5,-.305)
 curve(-.624,-.35,-.866,-.365,-.84,-.477)
 curve(-.817,-.556,-.531,-.482,-.282,-.425)
 curve(-.213,-.42,-.227,-.328,-.171,-.291)
 curve(-.034,-.306,.119,-.27,.221,-.201)
 curve(.355,-.315,.416,-.462,.566,-.452)
 curve(.66,-.444,.714,-.398,.664,-.344)
 curve(.614,-.301,.524,-.331,.496,-.284)
 curve(.444,-.181,.435,-.121,.418,-.062)
 curve(.5,-.044,.524,.037,.536,.092)
 curve(.65,.08,.768,.116,.79,.235)
 const body=matt(0x261e1c,.57,.18)
 const cut=new T.ExtrudeGeometry(silhouette,{depth:.09,bevelSize:.021,bevelThickness:.018,bevelSegments:2,curveSegments:12})
 mesh(hare,cut,[body,brass],0,0,-.045)
 const eye=mesh(hare,new T.SphereGeometry(.055,18,14),brass,.544,.333,.075)
 eye.scale.z=.43
 mesh(hare,new T.SphereGeometry(.022,12,10),ink,.557,.34,.097)
 for(const [x,y,r] of [[-.35,-.094,.062],[.315,-.074,.047]]){
  mesh(hare,new T.CylinderGeometry(r,r,.024,24),gold,x,y,.084).rotation.x=Math.PI/2
  mesh(hare,new T.SphereGeometry(r*.54,16,12),brass,x,y,.104)
 }
 wire(hare,[[.29,.49,.076],[.192,.623,.076],[.032,.815,.076]],.013,brass)
 wire(hare,[[.166,.404,.076],[-.041,.51,.076],[-.232,.643,.076]],.01,brass)
 wire(hare,[[-.552,-.07,.079],[-.441,.063,.079],[-.262,.063,.079],[-.169,-.132,.079]],.01,gold)
 wire(hare,[[.16,.271,.072],[.286,.138,.072],[.489,.055,.072]],.023,brass)
 wire(hare,[[-.35,-.094,-.058],[-.35,-.43,-.055],[-.35,-.59,1.78],[-.35,-1.43,1.88],[-.35,-8,1.88]],.032,brass)

 // Measure the rightmost point of the finished cut, including the bevel.
 const edge=cut.getAttribute('position')
 let nose=0
 for(let i=1;i<edge.count;i++)if(edge.getX(i)>edge.getX(nose))nose=i
 const limit=-postRadius-edge.getX(nose)
 const start=-3.07,finish=3.07
 const strike=new T.Group()
 scene.add(strike)
 strike.position.set(-postRadius,hare.position.y+edge.getY(nose),.18)
 const accent=new T.MeshBasicMaterial({color:0xff9660,toneMapped:false})
 const core=new T.MeshBasicMaterial({color:0xffedba,toneMapped:false})
 mesh(strike,new T.SphereGeometry(.077,16,12),core)
 for(let i=0;i<9;i++){
  const a=i*Math.PI*2/9+.18
  if(Math.cos(a)<-.55&&Math.abs(Math.sin(a))<.57)continue
  const r=i%3===0?.34:.26
  const ray=mesh(strike,new T.CylinderGeometry(.004,.036,r*.82,7),i%3===0?core:accent,r*Math.cos(a),r*Math.sin(a),0)
  ray.rotation.z=a-Math.PI/2
 }
 const glow=new T.PointLight(0xff4a13,0,1.65,1.65)
 glow.position.set(0,0,.16)
 strike.add(glow)

 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 let state,elapsed=0,flutter=0,impact=0,last=null,frame=0,visible=true,disposed=false
 const update=next=>{
  if(state===next)return
  state=next
  onChange(next)
 }
 function request(){
  if(!disposed&&visible&&!document.hidden&&!frame)frame=requestAnimationFrame(draw)
 }
 function draw(now){
  frame=0
  if(disposed||!visible||document.hidden)return
  const dt=last===null?0:Math.max(0,(now-last)*.001)
  last=now
  if(!reduce.matches)flutter+=Math.min(.08,dt)
  const breeze=.5+.5*Math.sin(flutter*1.58)
  for(const {side,wing} of wings){
   const beat=reduce.matches?0:.14*Math.sin(flutter*4.6+side*.19)+breeze*.096*Math.sin(flutter*7.7+side*.26)
   wing.rotation.y=-side*(.158+beat)
   wing.rotation.z=side*.024*Math.sin(4.4*flutter)
  }
  if(state==='running'){
   elapsed+=dt
   const t=reduce.matches?1:Math.min(1,elapsed/2.12)
   const x=T.MathUtils.lerp(start,finish,t*t*(3-2*t))
   if(stand.visible&&x>=limit){
    hare.position.x=limit
    strike.visible=true
    impact=0
    update('blocked')
   }else{
    hare.position.x=x
    if(t===1)update('clear')
   }
  }
  if(strike.visible){
   impact+=dt
   const flare=reduce.matches?0:Math.exp(-5*impact)
   glow.intensity=.64+1.8*flare
   strike.scale.setScalar(1+.6*flare)
  }
  renderer.render(scene,cam)
  if(!reduce.matches)request()
 }
 function reset(){
  elapsed=0
  hare.position.x=start
  strike.visible=false
  update('idle')
  request()
 }
 function setMount(type){
  stand.visible=type==='stand'
  hanger.visible=!stand.visible
  reset()
 }
 function sweep(){
  if(disposed||state==='running')return
  elapsed=0
  last=null
  hare.position.x=start
  strike.visible=false
  update('running')
  request()
 }
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const width=Math.max(9.86,8.07*w/h)
  const height=width*h/w
  Object.assign(cam,{left:-width/2,right:width/2,top:height/2,bottom:-height/2})
  cam.position.set(0,6.54,20)
  cam.lookAt(0,3.36,0)
  cam.updateProjectionMatrix()
  renderer.setDrawingBufferSize(w,h,Math.min(2,devicePixelRatio,Math.sqrt(1400000/(w*h))))
  request()
 }
 function visibility(){
  last=null
  if(frame)cancelAnimationFrame(frame)
  frame=0
  request()
 }
 const sizes=new ResizeObserver(resize)
 const view=new IntersectionObserver(entries=>{
  visible=entries[entries.length-1].isIntersecting
  visibility()
 })
 sizes.observe(canvas)
 view.observe(canvas)
 document.addEventListener('visibilitychange',visibility)
 reduce.addEventListener('change',visibility)
 setMount('stand')
 resize()
 function dispose(){
  if(disposed)return
  disposed=true
  sizes.disconnect()
  view.disconnect()
  document.removeEventListener('visibilitychange',visibility)
  reduce.removeEventListener('change',visibility)
  if(frame)cancelAnimationFrame(frame)
  const assets=new Set()
  scene.traverse(o=>{
   if(o.geometry)assets.add(o.geometry)
   if(o.material)for(const m of [o.material].flat()){
    if(m.map)assets.add(m.map)
    assets.add(m)
   }
  })
  for(const item of assets)item.dispose()
  env.dispose()
  key.shadow.dispose()
  renderer.dispose()
 }
 return {setMount,sweep,reset,dispose}
}
