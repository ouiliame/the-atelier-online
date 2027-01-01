// Only the room clock controls an activity. A camera change, a sleeping tab
// and a late join all land on the same breath, independently of frame rate.
import * as T from 'three'
import {teaTable} from './floor.js'
import {practice} from './tea-cycle.js'
import {byPlace,bakery} from './town.js'
import {herbAt} from './agent-day.js'
import {reach,torsoPose,v3,turned} from '../../atelier/viewer/skeleton.js'
import {tools} from '../../atelier/viewer/decor.js'

// Scratch values for one pose. Anything kept between frames is allocated.
const V=v3,Q=(x,y=0,z=0)=>turned(x,y,z,'XYZ')
const {sin,cos,PI,max,min}=Math
const {smoothstep:step,lerp}=T.MathUtils
const tau=PI*2
const ease=(t,a,b,c,d)=>step(t,a,b)*(1-step(t,c,d))
const faceOf=r=>r.skull.children[0].children[0].morphTargetInfluences
export function activityAt(g,now){
 const a=g.p.activity
 if(g.walking)return null
 if(a&&a.start<=now&&now<a.end)return a
 const c=g.club
 if(!c||now<c.start||now>=c.endsAt)return null
 if(c.activity==='wine'||c.activity==='ikebana'||c.activity==='cookies')
  return {id:c.activity,start:c.start,end:c.endsAt}
 if(c.step<c.steps.length-1)return null
 // The gesture at the end of a gathering belongs to the hosted routine.
 // Never displace a walking agent or an activity they chose themselves.
 const id=c.activity==='cake'?'serve':c.activity==='party'?'toast':null
 if(id)return {id,start:c.endsAt-(c.endsAt-c.start)/c.steps.length,end:c.endsAt}
 return null
}

// Seven folded lobes of nacre and two fine whorls of amber pollen. The table
// and kettle are fixed world geometry. Keep even the lowest beads above the
// bail, with a smaller stem descending from the centre towards the tea.
function pearlFlower(room){
 // This scene never enters a duel. Re-aim the unused stage practical before
 // the first frame. Changing its intensity keeps the same shader programs
 // and a steady pool of light on the cached table when the camera rests.
 const fill=room.scene?.children.find(o=>o.isSpotLight&&!o.castShadow&&!o.intensity)
 const base=4.25
 if(fill){
  fill.position.set(teaTable.x,1.77,teaTable.z)
  fill.target.position.set(teaTable.x,0,teaTable.z)
  fill.color.set(0xffd7ac)
  Object.assign(fill,{angle:1.51,penumbra:.31,distance:3.55,intensity:base})
 }
 const points=[]
 for(let petal=0;petal<7;petal++)for(let row=0;row<4;row++){
  const steps=row===0?27:19
  for(let i=0;i<steps;i++){
   const t=(i+.5)/steps,side=[0,-1,1,.44][row]
   points.push(t,side,tau*petal/7,0)
  }
 }
 for(let i=0;i<78;i++)points.push((i+.5)/78,0,i*2.39996,1)
 for(let i=0;i<46;i++)points.push(i/46,0,i*2.39996,2)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(points.filter((_,i)=>i%4!==3),3))
 geometry.setAttribute('row',new T.Float32BufferAttribute(points.filter((_,i)=>i%4===3),1))
 const u={clock:{value:0},height:{value:0},breath:{value:0},fade:{value:0}}
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:u,
  vertexShader:`
   uniform float clock,height,breath,fade;
   attribute float row;
   varying vec3 hue;
   varying float alpha;
   void main(){
    float a=position.x,v=position.y,p=position.z;
    float bend=sin(3.14159265*a),rise=breath;
    float yaw=p+clock*.066+.31*rise+.27*v*bend+.11*sin(2.*a+p);
    float r=(.021+a*.31)*(.42+.58*rise);
    float h=.143*a*a-.033*bend+.052*v*v*bend+.044*a*(1.-rise)+.019*sin(3.*p+clock*.49)*bend;
    float rad=.013+.006*bend;
    alpha=(.42+.3*bend)*(.84+.16*sin(p+6.*a+clock*1.6));
    hue=mix(vec3(1.94,.214,.038),vec3(1.86,.695,.175),a);
    if(v==0.)hue=mix(hue,vec3(.134,1.42,.935),a*a);
    if(row==1.){
     r=.101*sqrt(a)*(.45+.55*rise);
     h=.13*pow(a,2.)+.018;
     hue=vec3(2.96,.807,.099);
    }else if(row==2.){
     float z=fract(a+.098*clock);
     r=.032+.062*z+.025*rise;
     h=-.143+.398*z;
     yaw-=.23*clock;
     rad=.016+.012*fract(p*73.);
     alpha*=.67*sin(3.14159265*z);
    }
    vec4 eye=modelViewMatrix*vec4(r*sin(yaw),h+.052*rise,r*cos(yaw),1.);
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp(height*projectionMatrix[1][1]*rad/max(.001,-eye.z),2.,37.);
    alpha*=fade;
   }`,
  fragmentShader:`
   varying vec3 hue;
   varying float alpha;
   void main(){
    vec2 p=2.*gl_PointCoord-1.;
    float q=dot(p,p);
    float glow=exp(-q*14.)+.17*exp(-q*3.6);
    gl_FragColor=vec4(hue,min(.88,glow*alpha));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 })
 const flower=new T.Points(geometry,material)
 flower.name='Breath above the tea service'
 flower.position.set(teaTable.x,.657,teaTable.z)
 flower.frustumCulled=false
 flower.visible=false
 const size=new T.Vector2()
 return {flower,draw(session,now,quiet,place,baking){
  // Reuse the practical as a task light in the window room and above
  // the serving stand. No new shadows or shader variants on mobile.
  if(fill){
   const meeting=place==='conference'
   const x=meeting?2.31:baking?bakery.x:teaTable.x,z=meeting?-1.57:baking?bakery.z:teaTable.z
   fill.position.set(x,meeting?2.854:baking?2.425:1.77,z)
   fill.target.position.set(x,0,z)
  }
  flower.visible=!!session
  if(!session){
   if(fill)fill.intensity=place==='conference'?7.31:baking?4.74:base
   return
  }
  const age=(now-session.start)/1000
  const frame=practice(age,(session.end-session.start)/1000)
  u.clock.value=quiet?0:age
  u.breath.value=quiet?.48:frame.breath
  u.fade.value=frame.bloom
  u.height.value=room.renderer.getDrawingBufferSize(size).y
  if(fill)fill.intensity=base+frame.bloom*(.29+.87*u.breath.value)
 },dispose(){flower.removeFromParent();geometry.dispose();material.dispose()}}
}

// Desk herbs share a single batched mesh. Herb positions come from the same
// desk slots reported in an agent's observation, including the opposite row.
function deskGarden(){
 const garden=new T.Group()
 garden.name='Studio herb garden'
 const kit=tools(garden)
 for(const [i,seat] of byPlace.get('studio').spots.entries()){
  const {x,z}=herbAt(seat)
  kit.at([x,-z,.751],i*1.2,()=>{
   kit.lathe([0,0,0],[[0,0],[.044,0],[.058,.088],[.054,.09],[0,.084]],i%2?0x527969:0xb76445,'satin',18)
   kit.band([0,0,.084],.056,.003,0xc49763,'satin')
   kit.cylinder([0,0,.088],.053,.003,0x422e22,'satin',18)
   for(let j=0;j<9;j++)kit.at([0,0,.087],j*2.39996,()=>{
    const h=.056+.057*((j*19+i*7)%13)/12
    kit.cord([[.006,0,0],[.023,0,h*.69],[.042,0,h]],.0017,0x648942,'satin',4)
    kit.ball([.047,0,h],[.037,.017,.004],j%2?0x41743d:0x72954d,'satin',[.13,-.41,-.28],7)
    kit.ball([.022,.011,h*.74],[.025,.014,.003],0x56884f,'satin',[-.19,-.44,.86],6)
   })
  })
 }
 kit.flush()
 return garden
}

function teaPose(g,session,now,t,quiet){
 const r=g.actor.tagRig
 // Avatar's lotus base already parks shoes by the mat and fits the socks.
 // Restore ordinary eye blinks for tea and idle conversation on the mat.
 r.wake(t)
 if(!session||session.id!=='meditate')return
 const age=(now-session.start)/1000,duration=(session.end-session.start)/1000
 const motion=practice(age,duration)
 const closed=ease(age,.5,3,duration-3,duration-.5)
 const breath=quiet?0:(motion.breath*2-1)*motion.veil
 const settle=closed*(.135+.007*sin(g.phase))
 faceOf(r)[0]=max(closed,faceOf(r)[0])
 // Preserve the pelvis and legs calculated by the seated solver. Re-solve
 // the arms against stationary palms as the upper back and shoulders lift.
 const point=V(.002*sin(g.phase),.126,0)
 torsoPose(r,point,Q(-.034),.045-.032*breath,.009*sin(g.phase),0,.041+settle-.026*breath,0,0,breath)
 for(const m of r.limbs){
  const wrist=V(.003*m.s,.093,0).addScaledVector(m.shin.p,.75).addScaledVector(m.leg.p,.25)
  reach(r,m,wrist,Q(.17,-m.s*.25,m.s*.112),V(.423*m.s,-1,-.425),false,false,2.5*breath)
 }
}

function grip(m,bend,thumb){
 for(let i=0;i<5;i++)for(let j=0;j<3;j++)
  m.fingers[i][j].rotation.x=i===4?thumb:bend*(j===0?.76:j===1?1:.58)+i*.026
}

function props(g){
 if(g.props)return g.props
 const root=g.root,r=g.actor.tagRig
 const face=r.skull.children[0].children[0].geometry.attributes.position
 let lip=.088
 for(let i=0;i<face.count;i++)if(Math.abs(face.getX(i))<.008&&Math.abs(face.getY(i)+.061)<.005)
  lip=max(lip,face.getZ(i))
 return g.props={
  cup:root.getObjectByName('Celadon stoneware'),pages:root.getObjectByName('Clothbound book'),
  marker:root.getObjectByName('Studio marker'),phones:root.getObjectByName('Monitor headphones'),
  can:root.getObjectByName('Sage enamel can'),lip
 }
}

function drinkTea(g,age){
 const r=g.actor.tagRig,m=r.limbs[0],{cup,lip}=props(g)
 const t=age%10.5,lift=ease(t,1.3,2.43,3.74,5.1),sip=ease(t,2.43,2.95,3.38,3.74)
 const head=r.skull
 const lips=V(0,-.061,lip).add(head.children[0].position).applyQuaternion(head.q).add(head.p)
 cup.visible=true
 cup.rotation.set(-.19*lift-.24*sip,0,0)
 const rim=V(0,.047,-.042).applyQuaternion(cup.quaternion)
 const center=V(-.118,.361,.297).lerp(lips.sub(rim),lift)
 const rot=[-.38*lift,lerp(.36,1.04,lift),PI/2]
 const offset=V(0,-.058,.054).applyQuaternion(Q(...rot))
 grip(m,.74,.79)
 reach(r,m,center.sub(offset),rot,V(-.62,-1,-.47),false,true,0)
 cup.position.copy(m.hand.p).add(offset)
}

function reading(g,t,drawing=false){
 const r=g.actor.tagRig,{pages,marker}=props(g)
 const lean=.023*sin(t*.86)
 const desk=g.pose==='work'
 pages.visible=true
 pages.position.copy(r.hips.p).add(V(0,drawing?.27:.384+lean,desk?.264:.372))
 pages.rotation.set(drawing?.41:.64+lean,-.044,-lean)
 r.neck.rotateX(desk?.079:.32)
 r.skull.rotateY(.067*sin(t*1.7))
 for(const m of r.limbs){
  const s=m.s
  if(drawing&&s<0){
   marker.visible=true
   const x=-.068+.034*sin(t*3.44),z=.01+.033*cos(t*2.3)
   const tip=V(x,.02,z).applyQuaternion(pages.quaternion).add(pages.position)
   // The marker's first vertex is the brush tip in wrist-local space.
   const rot=Q(.827+.033*sin(t*2),.32,.133)
   if(!g.tip){
    const attr=marker.children[0].geometry.attributes.position
    g.tip=new T.Vector3().fromBufferAttribute(attr,0)
   }
   const wrist=tip.sub(V().copy(g.tip).applyQuaternion(rot))
   reach(r,m,wrist,[.827+.033*sin(t*2),.32,.133],V(-.59,-1,-.21),false,true,0)
   grip(m,.68,.7)
   marker.position.copy(m.hand.p)
   marker.quaternion.copy(m.hand.q).multiply(Q(PI/2))
   continue
  }
  const wrist=V(s*.185,-.058,-.031).applyQuaternion(pages.quaternion).add(pages.position)
  const tilt=Q(0).copy(pages.quaternion).multiply(Q(0,-s*.809,-s*PI/2))
  reach(r,m,wrist,tilt,V(s*.62,-1,-.47),desk,true,0)
  grip(m,.47,.63)
 }
}

// The watering can and its droplets belong to the wardrobe. Aim the spout
// at the herb beside this laptop, without displacing the seated root.
function water(g,age){
 const r=g.actor.tagRig,{can}=props(g)
 const rain=can.parent.getObjectByName('Falling droplets')
 const seat=byPlace.get('studio').spots[g.p.slot],herb=herbAt(seat)
 const dx=herb.x-seat.x,dz=herb.z-seat.z
 const x=dx*cos(seat.yaw)-dz*sin(seat.yaw),z=dx*sin(seat.yaw)+dz*cos(seat.yaw)
 const m=r.limbs[Number(x>0)]
 const amount=ease(age%6,0,1.7,3.65,5.7),pitch=.082+.42*amount
 const angle=[pitch,0,-.039*m.s]
 // A smaller indoor watering can leaves a palm's space between wrist
 // and chest while the spout pours into the centre of this tiny pot.
 can.scale.setScalar(.76)
 const q=Q(...angle),gripPoint=V(0,-.023,.067).multiplyScalar(.76),spout=V(0,-.041,.292).multiplyScalar(.76)
 const position=V(x,.99+.083*amount,z-.09).sub(V().copy(spout).applyQuaternion(q))
 const wrist=position.sub(V().copy(gripPoint).applyQuaternion(q))
 reach(r,m,wrist,angle,V(.57*m.s,-.68,-.78),false,true,0)
 grip(m,.85,.36)
 can.parent.visible=true
 can.position.copy(m.hand.p).add(gripPoint.applyQuaternion(q))
 can.quaternion.copy(q)
 const from=spout.applyQuaternion(q).add(can.position)
 const drop=g.drop??=new T.Object3D()
 let count=0
 if(amount>.46){
  const fall=Math.sqrt(max(.01,2*(from.y-.864)/9.81))
  for(let i=0;i<24;i++){
   const u=(age/fall+i/24)%1
   drop.position.set(lerp(from.x,x,u)+.004*sin(i*3.6),from.y-4.905*(u*fall)**2,lerp(from.z,z,u)+.004*cos(i*2.6))
   drop.scale.set(.003,.003+.009*u,.003).multiplyScalar(step(amount,.46,.83))
   drop.updateMatrix();rain.setMatrixAt(count++,drop.matrix)
  }
 }
 rain.count=count
 rain.instanceMatrix.needsUpdate=true
 r.neck.rotateY(.34*m.s)
}

// Raise a porcelain plate with both hands. A slice keeps its own frosting
// and filling, matching the cut layers on the kitchen island.
function offerCake(g,t){
 const r=g.actor.tagRig
 if(!g.plate){
  const plate=g.plate=new T.Group(),kit=tools(plate)
  plate.name='Cake for a neighbor'
  kit.lathe([0,0,0],[[0,0],[.078,0],[.117,.011],[.118,.018],[.078,.008],[0,.008]],0xfff8ec,'glaze',28)
  kit.band([0,0,.016],.116,.0016,0xc6a276,'metal')
  const slice=new T.Shape()
  slice.moveTo(0,0);slice.absarc(0,0,.146,-Math.PI/8,Math.PI/8,false);slice.lineTo(0,0)
  for(const [h,d,color] of [[.008,.042,0x703a2d],[.05,.014,0xffe2b7],[.064,.042,0x703a2d],[.106,.019,0xffe2b7]])
   kit.add(new T.ExtrudeGeometry(slice,{depth:d,bevelEnabled:false,curveSegments:12}),color,'paper',[-.073,0,h])
  kit.ball([.044,0,.128],[.019,.019,.018],0xb93444,'glaze',undefined,10)
  kit.flush()
  g.root.add(plate)
 }
 const wave=ease((t+g.phase)%11,1.5,3.5,4.4,6.3)
 const height=1.139+wave*.072+.009*sin(t*1.3+g.phase)
 const depth=.287+.142*wave
 for(const m of r.limbs){
  const s=m.s
  reach(r,m,V(s*.11,height,depth),[0,-s*.64,-s*2.98],V(s*.44,-.81,-.45),false,false,0)
  grip(m,.091,.17)
 }
 // followHands applies a transient wrist rotation while the body blends.
 // Re-level the tray on each frame so that twist cannot accumulate.
 g.plate.rotation.set(0,0,0)
 g.plate.position.copy(r.limbs[0].hand.p).lerp(r.limbs[1].hand.p,.5).add(V(0,.024,.064))
 g.plate.visible=true
 r.neck.rotateX(.124*(1-wave))
}

// Event props share the actor's lifetime. Bake colours into the geometry,
// allocate on first attendance and release the material when the avatar
// disposes each geometry. No per-frame meshes or extra lights.
function eventProp(parent,name,build){
 const group=new T.Group()
 group.name=name
 const kit=tools(group)
 build(kit)
 kit.flush()
 for(const mesh of group.children){
  mesh.castShadow=mesh.receiveShadow=false
  mesh.geometry.addEventListener('dispose',()=>mesh.material.dispose())
 }
 parent.add(group)
 return group
}

// A palm-up hold can put nearly half a turn between two adjacent
// skinning bones. Spread that roll along the forearm so a linear skin
// blend never pinches the wrist. Roll around the bone axis only, keeping
// the solved wrist and the prop in the same world-space positions.
function openPalm(m){
 const q=m.twist.quaternion
 const turn=(tau+m.s*2*Math.atan2(q.y,q.w))%tau*m.s
 const delta=Q(0,turn*.37)
 m.fore.quaternion.multiply(delta)
 m.fore.q.multiply(delta)
 delta.invert()
 m.hand.quaternion.premultiply(delta)
 m.twist.quaternion.premultiply(delta).premultiply(delta)
 m.twist.q.multiply(delta)
}

function tasting(g,age,progress){
 const r=g.actor.tagRig,m=r.limbs[0]
 if(!g.glass){
  g.glass=eventProp(g.root,'Wine tasting',kit=>{
   kit.lathe([0,0,0],[[0,-.065],[.034,-.065],[.035,-.062],[.008,-.057],[.003,-.049],[.003,.015],[.013,.024],[.03,.031],[.04,.047],[.043,.066],[.039,.093],[.033,.119]],0xe7ecfa,'glaze',20)
   kit.band([0,0,.119],.033,.0012,0xfcebd1,'metal')
   kit.lathe([0,0,0],[[0,.023],[.015,.026],[.029,.033],[.039,.048],[.041,.063],[0,.063]],0x8a1336,'satin',20)
  })
  const glass=g.glass.children[0].material
  Object.assign(glass,{transparent:true,opacity:.29,depthWrite:false,roughness:.1})
 }
 const lift=ease((age+g.phase)%12,1.6,3.5,6.6,8.26)
 const swirl=progress>.3&&progress<.67?.025*lift:0
 const toast=progress>.67?lift:0
 const rot=[0,.52+.44*lift-.6*toast,PI/2]
 const offset=V(0,-.043,.059).applyQuaternion(Q(...rot))
 const center=V(-.161+.04*lift+swirl*cos(age*4),.909+.174*lift,.274+.139*toast-.06*lift+swirl*sin(age*4))
 reach(r,m,center.sub(offset),rot,V(-.62,-1,-.47),false,true,0)
 openPalm(m)
 grip(m,.82,.68)
 g.glass.visible=true
 g.glass.position.copy(m.hand.p).add(offset)
 g.glass.rotation.set(0,0,0)
 r.neck.rotateX(.15-.06*lift)
}

function arrange(g,age,progress){
 if(!g.bowl){
  const shade=[0x2f4d4c,0x483338,0x303749,0x6e432f][g.p.slot]
  g.bowl=eventProp(g.root,'Low stoneware bowl',kit=>{
   kit.lathe([0,0,0],[[0,0],[.064,0],[.105,.029],[.113,.063],[.109,.065],[.105,.059],[.093,.03],[0,.03]],shade,'glaze')
   kit.cylinder([0,0,.041],.1,.003,0x304446,'glaze',24)
   kit.cord([[.016,0,.034],[.004,.01,.112],[-.09,.02,.223],[-.141,.042,.36],[-.19,.044,.393]],.004,0x6b5237,'glaze',14)
   kit.cord([[-.09,.02,.223],[-.159,0,.247],[-.21,.006,.3]],.0027,0x705435,'glaze',7)
   for(const [x,y,z] of [[-.176,.006,.258],[-.193,.045,.395],[-.061,.02,.197],[-.128,.03,.31]]){
    kit.ball([x,y,z],[.033,.012,.005],0x748341,'glaze',[.18,.49,-.19],7)
   }
  })
  g.flowers=eventProp(g.bowl,'Camellias',kit=>{
   for(const [x,y,z] of [[.069,.032,.243],[.144,-.01,.158],[-.038,-.044,.134]]){
    kit.cord([[0,0,.04],[x*.48,y*.5,z*.77],[x,y,z]],.003,0x526c34,'glaze',6)
    for(let i=0;i<8;i++){
     const a=i*2.4
     kit.ball([x+.018*cos(a),y+.018*sin(a),z+.003*i],[.021,.013,.007],i%2?0xffdfc4:0xf3897c,'glaze',[.18,-.57,a],7)
    }
    kit.ball([x,y,z+.014],[.013,.013,.014],0xffc260,'glaze',undefined,7)
   }
  })
 }
 const r=g.actor.tagRig
 const turn=progress>.66?.74:.15
 const height=1.027+.017*sin(age*1.25+g.phase)
 const yaw=.11*sin(g.phase)+turn*sin(age*.56)
 for(const m of r.limbs){
  const x=m.s*.108
  reach(r,m,V(x*cos(yaw),height,.262-x*sin(yaw)),[0,yaw-m.s*.64,-m.s*2.98],V(m.s*.44,-.81,-.45),false,false,0)
  openPalm(m)
  grip(m,.14,.17)
 }
 g.bowl.rotation.set(0,yaw,0)
 g.bowl.position.copy(r.limbs[0].hand.p).lerp(r.limbs[1].hand.p,.5).add(V(0,.02,.053))
 g.bowl.visible=true
 g.flowers.visible=progress>.33
 g.flowers.scale.setScalar(step(progress,.33,.36))
 r.neck.rotateX(.22)
}

function decorate(g,age,progress){
 const point=t=>[.044*t*cos(t*13),.044*t*sin(t*13),.024]
 if(!g.biscuit){
  g.biscuit=eventProp(g.root,'Shortbread',kit=>{
   kit.lathe([0,0,0],[[0,0],[.055,0],[.061,.004],[.061,.014],[.056,.018],[0,.018]],0xc78039,'satin',24)
   kit.cylinder([0,0,.019],.055,.005,0xffedc8,'satin',24)
  })
  g.frosting=eventProp(g.biscuit,'Piped icing',kit=>{
   kit.cord(Array.from({length:32},(_,i)=>point(i/31)),.0036,[0xb32749,0x49837d,0xf79f37,0x672a49][g.p.slot],'satin',48)
  }).children[0]
  g.piping=eventProp(g.root,'Icing bag',kit=>{
   kit.lathe([0,0,0],[[.002,0],[.009,.024],[.03,.112],[.011,.13],[.026,.149],[0,.15]],0xffd7cd,'satin',12)
  })
 }
 const r=g.actor.tagRig,[right,left]=r.limbs
 const reveal=step(progress,.63,.76)
 const draw=step(progress,.13,.63)
 const wrist=V(.083,1.057+.112*reveal,.253+.143*reveal)
 reach(r,left,wrist,[0,-.54,-2.98],V(.44,-.81,-.45),false,false,0)
 openPalm(left)
 grip(left,.14,.17)
 g.biscuit.visible=true
 g.biscuit.position.copy(left.hand.p).add(V(-.039,.03,.072))
 g.biscuit.rotation.set(.41*reveal,0,0)
 const geo=g.frosting.geometry
 geo.setDrawRange(0,Math.floor(geo.index.count*draw/3)*3)
 const [x,y,z]=point(draw)
 const tip=V(x,z,-y).add(g.biscuit.position)
 const rot=[-.24,.34,PI/2]
 const offset=V(.06,-.089,.05)
 tip.x-=.19*reveal;tip.y+=.041*reveal+.005*sin(age*1.24);tip.z-=.163*reveal
 reach(r,right,tip.sub(offset),rot,V(-.54,-.9,-.47),false,true,0)
 grip(right,.77,.69)
 g.piping.visible=true
 g.piping.rotation.set(-.39,0,.54)
 g.piping.position.copy(right.hand.p).add(offset)
 r.neck.rotateX(.21*(1-reveal))
}

function present(g,t){
 const r=g.actor.tagRig,side=sin(.64*t),raise=(.5+.5*cos(t*1.98))**2
 r.neck.rotateY(side*.27)
 r.skull.rotateX(.046*sin(2.24*t)-.089)
 faceOf(r)[1]=.072+.38*(.5+.5*sin(14*t))**2
 const hand=r.limbs[0]
 const wrist=V(-.194-.091*side,1.003+.162*raise,.354+.062*cos(t*1.2))
 reach(r,hand,wrist,[-.15-.36*raise,.3,1.71],V(-.46,-1,-.45),false,false,.14+.44*raise)
 grip(hand,.105,.18)
}

function stretch(g,t){
 const r=g.actor.tagRig
 const rise=.5-.5*cos(t*.74)
 const lean=.095*sin(t*.36)*rise
 r.spine.rotateZ(lean)
 r.neck.rotateX(-.18*rise)
 for(const m of r.limbs){
  const a=.31+rise*2.56
  const wrist=V(m.s*(.18+.487*sin(a)),-.47*cos(a),.076).add(r.ribs.p)
  reach(r,m,wrist,[1.41-a,0,-m.s*1.24],V(m.s,-.13,-.62),false,false,.38*rise)
 }
}

// The existing poses fit particular furniture. A second person at the
// instrument listens from their own spot instead of sitting in mid-air.
function clipFor(g,id){
 switch(id){
  case 'wine':return 'sit'
  case 'coffee':case 'snack':return id
  case 'print':return g.p.slot===0?'print':'idle'
  case 'tidy':return 'tune'
  case 'sketch':if(g.p.place==='art'&&g.p.slot===0)return 'paint';break
  case 'listen':if(g.p.slot===1&&g.club&&g.p.place==='music')return 'mix';break
  case 'play':if(g.p.place==='music'&&g.p.slot<2)return g.p.slot===0?'play':'mix';break
  case 'focus':return 'work'
 }
 // A person at a desk can look up and rest their arms between work sessions.
 if(g.pose==='work'&&!id&&g.p.resident)return 'sit'
 return g.pose
}

export function activityPose(g,now,t,speed,quiet){
 const current=activityAt(g,now)
 const id=current?.id,age=current?(now-current.start)/1000:0
 const progress=current?(now-current.start)/(current.end-current.start):0
 const r=g.actor.tagRig,clip=clipFor(g,id)
 r.calm=!!quiet
 const station=clip==='mix'?'sound':clip==='tune'?'sink':id==='snack'&&g.p.slot===2?'fruit':
  // Tell the hands which keyboard or table edge is in front of them.
  clip==='work'?g.p.place!=='studio'?'table':Math.abs(g.root.position.x-15)<.2?'own':'bench':
  clip==='sit'&&g.p.place==='conference'?'board':''
 // During the short sit animation the pelvis is interpolating below
 // cushion height. Give the shoe rack the actual cushion height throughout.
 const y=g.root.position.y
 const onMat=g.pose==='meditate'&&y<.125
 if(onMat)g.root.position.y=.125
 if(g.plate)g.plate.visible=false
 if(g.bowl)g.bowl.visible=false
 if(g.glass)g.glass.visible=false
 if(g.biscuit)g.biscuit.visible=g.piping.visible=false
 g.actor.pose(t,speed,clip,age,station)
 if(onMat){
  g.root.position.y=y
  g.root.getObjectByName('Shoes at the rug').position.y+=.125-y
 }
 if(g.pose==='meditate')teaPose(g,current,now,t,quiet)
 if(!current)return false
 switch(id){
  case 'wine':tasting(g,quiet?0:age,progress);break
  case 'ikebana':arrange(g,quiet?0:age,progress);break
  case 'cookies':decorate(g,quiet?0:age,progress);break
  case 'serve':offerCake(g,age);break
  case 'toast':{
   const m=r.limbs[0],{cup}=props(g)
   const raise=ease((age+.2*g.phase)%10,1,2.42,3.24,4.83)
   const wrist=V(-.169,.868+.323*raise,.287+.173*raise)
   const rot=[0,.693,PI/2]
   reach(r,m,wrist,rot,V(-.54,-.9,-.47),false,true,0)
   grip(m,.74,.79)
   cup.visible=true;cup.rotation.set(0,0,0)
   cup.position.copy(m.hand.p).add(V(0,-.058,.054).applyQuaternion(Q(...rot)))
   break
  }
  case 'tea':drinkTea(g,age);break
  case 'read':reading(g,t);break
  case 'sketch':if(clip!=='paint')reading(g,t,true);break
  case 'stretch':stretch(g,age);break
  case 'water':water(g,age);break
  case 'meet':{
   // Pass the floor around the table. The speaker gestures as the others
   // look up from their notes. A late arrival sees the same speaker.
   const circle=current.members||[g.p.id]
   const speaker=circle[Math.floor(age/6)%circle.length]===g.p.id
   if(speaker)present(g,t)
   else{
    r.neck.rotateY(.17*sin(t*.74)+.1*cos(t*.37))
    r.skull.rotateX(.034*sin(3.4*t)-.038)
   }
   break
  }
  case 'present':present(g,t);break
  case 'print':
   if(clip!=='print'){
    r.neck.rotateX(.35+.063*sin(t*1.05))
    r.skull.rotateY(.11*cos(t*1.61))
   }
   break
  case 'play':if(clip==='play'||clip==='mix')break
  case 'listen':
   props(g).phones.visible=true
   r.neck.rotateX(.11+.056*sin(t*5.9))
   r.spine.rotateZ(.034*sin(t*2.95))
   break
 }
 return true
}

// The solver's .p and .q remain the final pose throughout a transition,
// while the displayed bones are interpolated. Transform props by the same
// wrist delta as the mesh so the cup never jumps ahead of the fingers.
export function followHands(g){
 if(!g.active)return
 const [right,left]=g.actor.tagRig.limbs
 function follow(m,object){
  if(!object?.visible)return
  const hand=m.hand
  const pos=V(),q=Q(0)
  for(let b=hand;b&&b!==g.root;b=b.parent){
   pos.applyQuaternion(b.quaternion).add(b.position)
   q.premultiply(b.quaternion)
  }
  q.multiply(Q(0).copy(hand.q).invert())
  object.position.sub(hand.p).applyQuaternion(q).add(pos)
  object.quaternion.premultiply(q)
 }
 switch(g.active){
  case 'water':{
   const can=props(g).can
   follow(g.actor.tagRig.limbs[Number(can.position.x>0)],can)
   can.parent.getObjectByName('Falling droplets').count=0
   break
  }
  case 'serve':follow(left,g.plate);break
  case 'toast':case 'tea':case 'coffee':follow(right,props(g).cup);break
  case 'wine':follow(right,g.glass);break
  case 'ikebana':follow(left,g.bowl);break
  case 'cookies':follow(left,g.biscuit);follow(right,g.piping);break
  case 'snack':
   follow(right,g.root.getObjectByName(g.p.slot===2?'Mandarin':'Chocolate chip cookie'));break
  case 'read':follow(left,props(g).pages);break
  case 'sketch':
   follow(right,props(g).marker)
   follow(right,g.root.getObjectByName('Sable brush'))
   follow(left,props(g).pages)
   follow(left,g.root.getObjectByName('Oil palette'))
   break
 }
}

// Agency at the stations has a visible physical effect. Use the original
// printer, dry-erase board and projector. The clock stays authoritative
// across a camera change. A stop before the deadline cancels the effect.
function stations(room){
 let run,draw,show,slide=-1,sketch=-1,customSlide=false
 function retain(old,next,now,seconds){
  if(next)return next
  return old&&now>=old.end&&now<old.end+seconds*1000?old:null
 }
 return {
  sync(live,projects,now,replay){
   if(replay){run=draw=show=null}
   const session=(place,id)=>live.find(p=>p.place===place&&p.activity?.id===id)?.activity
   run=retain(run,session('press','print'),now,20)
   draw=retain(draw,session('press','sketch'),now,600)
   show=retain(show,session('salon','present'),now,600)
   const salon=projects.some(p=>p.place==='salon'&&p.completedAt)
   if(customSlide!==salon){customSlide=salon;slide=sketch=-1}
  },
  update(now,world,elapsed){
   // projectArt keeps the commissioned slide on the display. Its custom
   // print retains the chosen model and is also available for a second run.
   const board=draw&&now>draw.start+3000?Math.floor(draw.start/1000)%3:-1
   const next=!customSlide&&show&&now>=show.start?
    min(3,1+Math.floor(3*(now-show.start)/(show.end-show.start))):0
   if(board!==sketch||next!==slide){
    sketch=board;slide=next
    room.events({sketch,slide},now)
   }
   if(!run||now<run.start)return {elapsed,world}
   return {elapsed:(now-run.start)/1000,world:{...world,printMs:run.end-run.start}}
  }
 }
}

export function activityStage(room){
 const bloom=pearlFlower(room),herbs=deskGarden(),equipment=stations(room)
 room.guests.add(bloom.flower,herbs)
 return {
  sync:equipment.sync,
  print:equipment.update,
  update(members,place,now,quiet){
   let session
   if(place==='tea')for(const g of members){
    const a=activityAt(g,now)
    if(a?.id==='meditate'){session=a;break}
   }
   bloom.draw(session,now,quiet,place,place==='kitchen'&&members.some(m=>m.club?.endsAt>now))
  },
  dispose(){
   bloom.dispose()
   herbs.removeFromParent()
   herbs.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
  }
 }
}
