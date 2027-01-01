import {shadowFrame} from './shadow-play.js'
import * as T from 'three'
import {surfaces} from './surfaces.js'
import {conference} from './floor.js'
import {byPlace,bakery} from './town.js'
import {tools} from '../../atelier/viewer/decor.js'
import {streetcar} from './streetcar.js'

// The motion stage accepts non-indexed triangles in metres. Freeze the
// pendant and bake the transforms before slicing. Keep the moving model
// separate from the opaque resin assembly on the small printer bed.
function bedCopy(source){
 const out=new T.Group(),size=new T.Matrix4().makeScale(.65,.65,.65)
 source.updateWorldMatrix(true,true)
 const parentInverse=source.parent.matrixWorld.clone().invert()
 source.traverse(o=>{
  if(!o.isMesh||!o.geometry.attributes.color||o.name==='Cab glass')return
  const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
  g.applyMatrix4(o.matrixWorld).applyMatrix4(parentInverse).applyMatrix4(size)
  const m=new T.MeshStandardMaterial({vertexColors:true,map:o.material.map||null,roughness:.56,metalness:.07})
  out.add(new T.Mesh(g,m))
 })
 return out
}


// Interpret the shared design in the studio's existing library of printable
// objects. Both the printer head and its finished exhibit use this recipe.
function recipe(parts){
 const text=parts.map(p=>p.text).join(' ').toLowerCase()
 if(/streetcar|n judah|train|cable car|tram|trolley/.test(text))return 'Streetcar'
 if(/dragon|bird|creature|animal/.test(text))return 'Crystal dragon'
 if(/moon|light|lamp|lantern|glow/.test(text))return 'Moon lamp'
 if(/vase|vessel|pot|cup/.test(text))return 'Copper vase'
 if(/star|orbit|planet|globe|spac[e]|ring/.test(text))return 'Orbit sculpture'
 return 'Twisted spire'
}
function graphic(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const texture=new T.CanvasTexture(c)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 return {ctx:c.getContext('2d'),texture}
}
function lines(g,text,x,y,width,margin,rows){
 let row=''
 for(const word of text.split(/\s+/)){
  if(row&&g.measureText(row+' '+word).width>width){
   g.fillText(row,x,y,width);y+=margin
   if(--rows===0)return
   row=''
  }
  row+=row?' '+word:word
 }
 if(row&&rows>0)g.fillText(row,x,y,width)
}
function printSlide(p,screen){
 const g=screen.ctx
 g.fillStyle='#361327';g.fillRect(0,0,1024,576)
 g.fillStyle='#ffdcac';g.font='600 24px sans-serif'
 g.fillText('THE ATELIER    /    SHOW & TELL',50,65)
 g.fillStyle='#fff1da';g.font='52px Atelier, Georgia, serif'
 lines(g,p.parts[0].text,50,150,730,54,3)
 g.font='31px Atelier, Georgia, serif'
 for(const [i,part] of p.parts.slice(1,3).entries()){
  lines(g,part.text,50,352+95*i,785,35,2)
 }
 g.strokeStyle='#e6a865';g.lineWidth=1.85
 for(let i=0;i<22;i++){
  g.beginPath();g.ellipse(908,141,89,39,i*.143,0,2*Math.PI);g.stroke()
 }
 screen.texture.needsUpdate=true
}
function jacket(p,book){
 const g=book.ctx
 g.fillStyle='#7e2f36';g.fillRect(0,0,512,702)
 g.strokeStyle='#e1bc7d';g.lineWidth=4;g.strokeRect(25,25,462,652)
 g.fillStyle='#ffe2ac';g.font='26px Georgia, serif'
 g.fillText('T H E   A T E L I E R',51,95)
 g.font='42px Georgia, serif'
 lines(g,p.parts[0].text,51,202,410,52,7)
 g.beginPath();g.arc(253,585,32,0,Math.PI*2);g.stroke()
 book.texture.needsUpdate=true
}
function steam(){
 const mesh=new T.BufferGeometry()
 const seeds=[]
 for(let i=0;i<88;i++)seeds.push((i+.5)/88,Math.sin(i*15.5),Math.cos(i*11.8))
 mesh.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
 const mat=new T.ShaderMaterial({
  uniforms:{time:{value:0},height:{value:1}},transparent:true,depthWrite:false,
  vertexShader:`uniform float time,height;
   varying float amount;
   void main(){
    float t=fract(time*.39+position.x);
    float w=t*.084+.007;
    vec3 p=vec3(position.y*w+.048*sin(6.*t-1.4*time)*t,t*.57,position.z*w+.048*t*sin(4.*t+time));
    vec4 v=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    gl_PointSize=clamp(height*(.04+.23*t)/max(.2,-v.z),2.,92.);
    amount=.095*smoothstep(0.,.13,t)*(1.-smoothstep(.17,1.,t));
   }`,
  fragmentShader:`varying float amount;
   void main(){vec2 uv=gl_PointCoord*2.-1.;gl_FragColor=vec4(1.,.92,.77,amount*exp(-dot(uv,uv)*3.7));}`
 })
 const p=new T.Points(mesh,mat);p.frustumCulled=false;p.position.set(45.746,.467,-17.56)
 return p
}

// The notes on this board come from the same project visible to this
// viewer. Only people in the room see a draft. Others see the last plan.
function planningBoard(parent){
 const {x,y,z}=conference.board
 const frame=new T.Group()
 frame.position.set(x,y,z)
 frame.rotation.y=Math.PI
 parent.add(frame)
 const kit=tools(frame)
 kit.box([0,0,0],[2.63,.039,1.208],0x999da3,'metal',.012)
 kit.box([.28,-.05,-.598],[.79,.085,.019],0x707776,'metal',.006)
 for(const [i,col] of [0x121f31,0xc44a52,0x168367].entries()){
  kit.cylinder([.03+i*.157,-.054,-.577],.011,.136,0xf3eee3,'satin',12,[0,Math.PI/2,0])
  kit.cylinder([.074+i*.157,-.054,-.577],.012,.044,col,'satin',12,[0,Math.PI/2,0])
  kit.cylinder([1.249,-.028,.5-i*.054],.019,.012,col,'satin',16,[Math.PI/2,0,0])
 }
 kit.flush()
 const paper=graphic(1536,694)
 const front=new T.Mesh(new T.PlaneGeometry(2.603,1.18),new T.MeshStandardMaterial({map:paper.texture,color:0x8d8a82,roughness:.72,emissiveMap:paper.texture,emissive:0x0c0b09}))
 front.position.z=.021
 frame.add(front)
 const prompts=byPlace.get('conference').prompts
 let previous
 function sync(projects,profiles,club){
  const plan=projects.filter(p=>p.place==='conference'&&p.parts?.length&&(!club||!p.completedAt))
    .sort((a,b)=>(b.completedAt||Infinity)-(a.completedAt||Infinity))[0]
  const names=profiles.filter(p=>p.activity?.id==='meet'&&!p.walking).map(p=>p.name)
  const draft=club?club.steps.map((_,i)=>club.notes?.findLast(note=>note.step===i)):plan?.parts||[]
  const key=JSON.stringify([draft,names,club?.id,club?.step])
  if(key===previous)return
  previous=key
  const g=paper.ctx
  g.fillStyle='#f9f6ed';g.fillRect(0,0,1536,694)
  g.fillStyle='#203449';g.font='bold 56px Georgia,serif'
  g.fillText(club?.name||'The plan',58,84,960)
  g.fillStyle='#7a2e36';g.font='italic 32px Georgia,serif'
  g.fillText(names.length?names.join('  ·  '):'The Atelier',1045,78,399)
  g.beginPath();g.moveTo(57,106);g.bezierCurveTo(530,98,1150,114,1450,100)
  g.lineWidth=4;g.strokeStyle='#395974';g.stroke()
  const agenda=club?.steps||prompts
  for(const [i,question] of agenda.entries()){
   const yy=168+i*(agenda.length===4?132:180),part=draft[i]
   g.fillStyle=['#fce095','#b8decc','#f4bfad','#b9d5f4'][i]
   g.save();g.translate(120,yy+40);g.rotate((i-1)*.048);g.fillRect(-60,-62,120,127)
   g.fillStyle='#3a2b2a';g.font='italic 74px Georgia,serif';g.fillText(i+1,-20,24);g.restore()
   g.fillStyle='#1b695d';g.font='bold 33px Arial,sans-serif'
   g.fillText(question,228,yy,part?770:1190)
   if(part){
    g.fillStyle='#a14539';g.font='italic 31px Georgia,serif';g.fillText(part.name,1030,yy,388)
   }
   g.fillStyle='#253747';g.font='35px Georgia,serif'
   lines(g,part?.text||(club?(i===club.step?'Now':i<club.step?'Done':''):''),228,yy+48,1200,40,agenda.length===4?2:3)
  }
  paper.texture.needsUpdate=true
 }
 return {sync,dispose(){paper.texture.dispose()}}
}

// Baking stays on the free corner beside the citrus bowl. Geometry is
// batched by finish, and built only for clubs that actually meet here.
function baking(kind,step){
 const root=new T.Group(),kit=tools(root)
 const island=surfaces.find(t=>t.id==='island')
 root.position.set(bakery.x,island.y,bakery.z)
 const {PI,sin,cos}=Math,tau=2*PI
 const cream=0xffe2b7,berry=0xb93444,gold=0xcb9342,chocolate=0x703a2d
 if(kind==='cake'){
  kit.lathe([0,0,0],[[0,0],[.113,0],[.119,.012],[.058,.022],[.034,.052],[.042,.081],[.193,.088],[.205,.098],[0,.098]],0xede2cc,'glaze',36)
  kit.band([0,0,.098],.201,.003,gold,'metal')
  // Reveal the cut crumb and filling as the round goes from whole to served.
  const angle=step===0?0:step===1?PI*.25:PI
  const shape=new T.Shape()
  shape.moveTo(0,0);shape.absarc(0,0,.157,-PI/2+angle/2,3*PI/2-angle/2,false);shape.lineTo(0,0)
  for(const [h,d,color] of [[.098,.048,chocolate],[.146,.017,cream],[.163,.046,chocolate],[.209,.019,cream]])
   kit.add(new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:30}),color,'paper',[0,0,h])
  for(let i=0;i<28;i++){
   const a=tau*i/28
   if(angle&&Math.abs(Math.atan2(cos(a),-sin(a)))<angle/2+.08)continue
   kit.ball([.133*cos(a),.133*sin(a),.229],[.018,.018,.018],i%2?berry:cream,'satin',undefined,8)
  }
  if(!step)for(let i=-1;i<=1;i++){
   kit.cylinder([i*.063,0,.266],.005,.08,i?gold:berry,'satin')
   kit.ball([i*.063,0,.323],[.007,.007,.017],0xffb448,'lights',undefined,8)
  }
 }else{
  kit.box([0,0,.012],[.55,.318,.024],0x835937,'paper',.009)
  kit.box([0,0,.025],[.518,.302,.002],0xe4ceb3,'paper')
  for(let i=0;i<8;i++)kit.at([.126*(i%4-1.5),i<4?-.07:.07,.026],i*1.4,()=>{
   kit.cylinder([0,0,.009],.054,.018,0xc57932,'satin',28)
   kit.cylinder([0,0,.018],.05,.006,0xeba858,'satin',28)
   if(i>=step*4)return
   const creamColor=[cream,0x9fc9ad,0xf29599,0xc4a6e2][i%4]
   const points=Array.from({length:26},(_,n)=>{
    const t=n/25,a=4*PI*t,r=.007+.033*t
    return [r*cos(a),r*sin(a),.026]
   })
   kit.cord(points,.0046,creamColor,'glaze',29)
   for(let j=0;j<7;j++)kit.ball([.031*cos(j),.031*sin(j),.031],[.003,.003,.003],j%2?berry:cream,'glaze',undefined,5)
  })
 }
 kit.flush()
 return root
}

function partyLights(){
 const group=new T.Group(),kit=tools(group)
 const points=[]
 for(let i=0;i<=32;i++){
  const x=28.02+5.36*i/32,z=3.18-.38*Math.sin(i*Math.PI/32)
  points.push([x,.34,z])
  if(i%2)kit.ball([x,.34,z-.047],[.029,.029,.046],0xffc989,'lights',undefined,8)
  else{
   const shape=new T.Shape()
   shape.moveTo(-.135,0);shape.lineTo(.135,0);shape.lineTo(.02,-.234);shape.closePath()
   kit.add(new T.ShapeGeometry(shape),[0xab2436,0xf4c968,0x297662,0xe97744][(i/2)%4],'display',[x,.34,z],[Math.PI/2,0,0])
  }
 }
 kit.cord(points,.004,0x3c332b,'satin')
 kit.flush()
 return group
}

function eventProps(parent){
 const latest=new Map()
 const remove=piece=>{
  piece.removeFromParent()
  piece.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 }
 function sync(clubs,now){
  for(const place of ['kitchen','salon']){
   const event=clubs.find(c=>c.place===place&&c.live&&c.endsAt>now&&['cake','cookies','party'].includes(c.activity))
   const before=latest.get(place)
   if(before&&event?.id===before.id&&event.step===before.step&&event.endsAt===before.endsAt)continue
   if(before){remove(before.mesh);latest.delete(place)}
   if(!event)continue
   const mesh=place==='salon'?partyLights():baking(event.activity,event.step===event.steps.length-1?2:event.step?1:0)
   mesh.name=event.name
   parent.add(mesh)
   latest.set(place,{id:event.id,step:event.step,endsAt:event.endsAt,mesh})
  }
 }
 return {sync,update(now){
  for(const [key,event] of latest)if(now>=event.endsAt){
   remove(event.mesh);latest.delete(key)
  }
 }}
}

export function projectArt(room,world){
 const base=new T.Group()
 room.guests.add(base)
 const board=planningBoard(base),events=eventProps(base)
 const screen=graphic(1024,576),book=graphic(512,702)
 const panel=room.model.getObjectByName('Projection · Fluorescence'),projector=panel?.material
 // Paint only while projected. A separate dynamic mesh leaves the cached
 // architecture intact during the show and reveals the current slide after it.
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 let start=0,film,frame=-1,preview=null,previewAt=null
 // Never touch the live projection clock or the cached slide for private
 // rehearsals. Browsing two moments from the same mount continues the shot.
 function journal(mount){
  const next=mount==='stand'||mount==='overhead'?mount:null
  if(preview===next)return
  preview=next;previewAt=null;frame=-1
  if(film)film.mesh.visible=false
 }
 function project(now){
  if(!panel)return
  if(preview)previewAt??=now
  const age=preview?now-previewAt+1800:now-start
  const show=preview||start&&age>=0&&age<60000
  if(!show){
   if(film)film.mesh.visible=false
   return
  }
  if(!film){
   const shot=graphic(768,432)
   shot.texture.generateMipmaps=false
   shot.texture.minFilter=T.LinearFilter
   const mesh=new T.Mesh(panel.geometry.clone(),new T.MeshBasicMaterial({map:shot.texture}))
   panel.updateWorldMatrix(true,false)
   base.updateWorldMatrix(true,false)
   mesh.applyMatrix4(new T.Matrix4().copy(base.matrixWorld).invert().multiply(panel.matrixWorld))
   mesh.translateZ(.004);base.add(mesh)
   film={...shot,mesh}
  }
  film.mesh.visible=true
  const next=reduce.matches?-2:Math.floor(age*.015)
  if(next===frame)return
  frame=next
  // Keep late arrivals in sync. One journey there and back every 12s,
  // pausing at each wing. A stand stops the hare below the moth.
  const beat=reduce.matches?.69:((next%180)+180)%180/90
  const crossing=Math.max(0,Math.min(1,(1-Math.abs(beat-1)-.08)/.84))
  shadowFrame(film.ctx,crossing*crossing*(3-2*crossing),preview==='stand',!preview,beat*6)
  film.texture.needsUpdate=true
 }
 const original=projector?.emissiveMap
 const vapour=steam();base.add(vapour)
 const volume=new T.Group()
 volume.position.set(23.26,.782,-3.794);volume.rotation.y=3.08
 base.add(volume)
 function solid(group,geo,color,y,metalness=.12){
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.47,metalness}))
  mesh.position.y=y;group.add(mesh)
 }
 solid(volume,new T.BoxGeometry(.233,.014,.331),0x6e2730,.007)
 solid(volume,new T.BoxGeometry(.218,.036,.318),0xeacfa8,.032)
 solid(volume,new T.BoxGeometry(.233,.006,.331),0x6e2730,.053)
 const cover=new T.Mesh(new T.PlaneGeometry(.23,.327),new T.MeshBasicMaterial({map:book.texture}))
 cover.position.y=.0565;cover.rotation.x=-Math.PI/2;volume.add(cover)
 const tea=new T.Group()
 tea.position.set(45.54,.337,-17.83);base.add(tea)
 solid(tea,new T.CylinderGeometry(.068,.068,.143,36),0x23635b,.073)
 solid(tea,new T.CylinderGeometry(.069,.069,.022,36),0xddaa68,.149,.65)
 solid(tea,new T.CylinderGeometry(.069,.069,.007,36),0xddaa68,.018,.65)
 let tram
 let printAt=0,visibleShow='',selection='',previous=''
 vapour.visible=volume.visible=tea.visible=false
 function sync(projects=[],profiles=[],clubs=[],now=Date.now(),theatre){
  board.sync(projects,profiles,clubs.find(c=>c.live&&c.place==='conference'&&c.endsAt>now))
  events.sync(clubs,now)
  const completed=new Map()
  for(const p of projects)if(p.completedAt&&p.parts?.length&&p.completedAt>(completed.get(p.place)?.completedAt||0))completed.set(p.place,p)
  const version=JSON.stringify([...completed].map(([k,p])=>[k,p.completedAt,p.gid]))
  start=theatre?.performedAt||0
  if(version===previous)return
  previous=version
  const story=completed.get('table'),design=completed.get('studio'),salon=completed.get('salon'),print=completed.get('press')
  if(story)jacket(story,book)
  volume.visible=!!story
  vapour.visible=tea.visible=completed.has('tea')
  const slideKey=salon&&JSON.stringify([salon.completedAt,salon.gid])
  if(projector&&visibleShow!==slideKey){
   visibleShow=slideKey
   if(salon)printSlide(salon,screen)
   // Invalidate the architectural plate once per new show.
   room.events({slide:salon?1:0},Date.now())
   if(salon)room.events({slide:0},Date.now())
   projector.emissiveMap=salon?screen.texture:original
  }
  printAt=print?.completedAt||0
  world.recipe=print?recipe(print.parts):''
  world.printMs=15000
  world.printFactory=null
  world.exhibit=null
  if(tram)tram.root.visible=false
  if(world.recipe==='Streetcar'){
   if(!tram){
    tram=streetcar()
    const table=surfaces.find(t=>t.id==='side')
    tram.root.position.set(table.x,table.y+.001,table.z)
    tram.root.rotation.y=Math.PI
    tram.root.visible=false
    base.add(tram.root)
   }
   world.printFactory=()=>bedCopy(tram.root.children[0])
  }
  const key=(design?.completedAt||0)+'-'+printAt
  if(key!==selection){
   selection=key
   const pieces={}
   if(design)pieces['bench3-0']={item:recipe(design.parts)==='Streetcar'?'Moon lamp':recipe(design.parts),yaw:Math.PI*.42,on:true}
   // The display piece appears only once the printer actually parks.
   world.placed=pieces
  }
 }
 function update(now,t){
  project(now)
  events.update(now)
  if(vapour.visible){
   vapour.material.uniforms.time.value=t
   vapour.material.uniforms.height.value=room.renderer.domElement.height
  }
  if(printAt&&now>=printAt+world.printMs&&!world.placed['side-0']){
   if(world.recipe==='Streetcar'){
    if(!world.exhibit)world.exhibit={item:'Streetcar'}
    tram.root.visible=true;tram.update(t)
   }else world.placed={...world.placed,'side-0':{item:world.recipe,yaw:-.34,on:true}}
  }
  return printAt?Math.max(0,(now-printAt)/1000):-1
 }
 function dispose(){
  if(projector)projector.emissiveMap=original
  tram?.dispose()
  base.removeFromParent()
  base.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
  film?.texture.dispose()
  book.texture.dispose();screen.texture.dispose();board.dispose()
 }
 return {sync,update,dispose,journal}
}
