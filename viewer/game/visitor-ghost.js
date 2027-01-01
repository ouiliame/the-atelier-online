// The visitor is a single open veil. Its profile runs from the crown to a
// freely moving hem. The face lives on that surface, so it turns away from
// the lens when its owner turns and never shows through the back.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {seats} from './floor.js'

const tones=[0xffdeae,0xa8cfff,0xffecc4,0xaff7d6,0xfbc5e4,0xffd7bc,0x83f3de,0xcbbdff]
const {sin,cos,PI}=Math
function veil(){
 const positions=[],normals=[],uv=[],index=[]
 const sides=88,crown=10,skirt=19
 for(let row=0;row<=crown+skirt;row++){
  const q=Math.min(row/crown,1)*PI/2,d=Math.max(0,(row-crown)/skirt)
  const r=.237*sin(q)+d*d*(.156*d-.083)
  const height=.237*cos(q)-.93*d
  const slope=cos(q)+d*(.468*d-.166)/.93
  for(let i=0;i<=sides;i++){
   const u=i/sides,a=(u-.5)*PI*2,x=sin(a),z=cos(a)
   positions.push(r*x,height,r*z)
   normals.push(x*sin(q),slope,z*sin(q))
   uv.push(u,d)
   if(row&&i){
    const n=row*(sides+1)+i
    index.push(n-sides-2,n-1,n,n,n-sides-1,n-sides-2)
   }
  }
 }
 const geo=new T.BufferGeometry()
 for(const [name,values,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2]]){
  geo.setAttribute(name,new T.Float32BufferAttribute(values,size))
 }
 geo.setIndex(index)
 geo.boundingSphere=new T.Sphere(new T.Vector3(0,-.36,0),.91)
 return geo
}

const vertexShader=/* glsl */`
 uniform float clock,drift,hang,perch;
 varying vec3 vNormal,vEye;
 varying vec4 vSilk;
 void main(){
  float a=(uv.x-.5)*6.2831853,d=uv.y,t=clock;
  vec2 ray=vec2(sin(a),cos(a));
  float lift=d*d;
  float roll=a*6.+.72*sin(t*1.53+d*2.)-d*.83;
  float ripple=a*11.+d*3.2-t*1.41;
  float fold=.031*sin(roll)+.011*sin(ripple);
  float derivative=.186*cos(roll)+.121*cos(ripple);
  vec3 p=position;
  p.xz+=ray*(fold*lift+drift*.023*lift);
  p.y*=mix(1.,hang,sqrt(d));
  p.y+=lift*(.048*cos(roll)-.021*sin(3.*a+t*2.1)+.013*sin(ripple));
  p.x+=lift*.039*sin(t*1.43+d*3.1);
  p.z-=lift*(.037+drift*.275);
  // Gather the back above the seat and spill the hem over its front.
  float drape=perch*lift;
  p.z+=drape*(.084-.026*ray.y);
  p.y-=drape*(.025+.054*ray.y);
  vec3 n=normal;
  n.xz-=vec2(ray.y,-ray.x)*lift*derivative/.292;
  n.y+=lift*.115*sin(roll);
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vSilk=vec4(a,position.y,d,fold*lift);
  vNormal=normalMatrix*n;
  vEye=-eye.xyz;
  gl_Position=projectionMatrix*eye;
 }
`

const fragmentShader=/* glsl */`
 uniform float clock,blink,speech,opacity;
 uniform vec3 tint;
 varying vec3 vNormal,vEye;
 varying vec4 vSilk;
 float ink(float d){
  float aa=max(fwidth(d)*.62,.0007);
  return 1.-smoothstep(-aa,aa,d);
 }
 void main(){
  vec3 n=normalize(vNormal),eye=normalize(vEye);
  float fresnel=1.-max(0.,dot(n,eye));
  float rim=fresnel*fresnel;
  float a=vSilk.x,y=vSilk.y,d=vSilk.z,t=clock;
  float fold=vSilk.w*13.;
  float light=.5+.5*dot(n,normalize(vec3(-.6,.77,.4)));
  float wave=.5+.5*sin(4.*a+sin(t+7.*d)+1.5*d);
  vec3 pearl=vec3(.88,1.21,1.04),sea=vec3(.028,.81,.66);
  vec3 color=mix(pearl,sea,smoothstep(.0,.67,d)*.96);
  color=mix(color,tint,.12+.28*wave*d);
  color*=.62+.46*light+.32*fold;
  color+=mix(vec3(.45,1.8,1.65),tint,.54)*rim*1.33;
  float alpha=.9-.48*smoothstep(.05,.98,d)+.31*rim+.11*fold;
  // Fine pearl binding, a second scalloped thread and points of light.
  float edge=1.-d;
  float seam=ink(abs(edge-.017)-.006)+.48*ink(abs(edge-.071-.015*cos(a*12.))-.002);
  float phase=fract(a*1.9098593+.5)-.5;
  vec2 gem=vec2(phase*.14,edge-.117);
  float glint=ink(abs(gem.x)*1.75+abs(gem.y)-.016);
  color+=(seam+glint*(1.1+.48*sin(t*1.9+a*4.)))*vec3(1.38,1.26,.86);
  alpha+=seam*.42+glint*.46;
  // The upper quarter is opaque enough for the eyes to read against
  // windows. Draw in metres of arc along the brow for an undistorted blink.
  vec2 face=vec2(a*.237,y);
  vec2 point=vec2(abs(face.x)-.084,face.y-.003);
  float lid=point.y-.007*blink;
  float dark=ink(length(vec2(point.x,lid/mix(1.59,.19,blink)))-.024);
  float sparkle=ink(length(vec2(point.x-.006,point.y-.016))-.007)*(1.-blink);
  vec3 iris=vec3(.006,.031,.042)+vec3(.032,.071,.065)*smoothstep(.0,.04,-point.y);
  color=mix(color,iris+sparkle*pearl,dark);
  alpha=mix(alpha,1.,dark);
  vec2 blush=point-vec2(.05,-.054);
  color+=vec3(.36,-.29,-.22)*exp(-dot(blush,blush)*634.)*(1.-dark);
  float smile=ink(length(vec2(face.x*.205,(face.y+.057-10.*face.x*face.x)/(1.+2.6*speech)))-.005);
  color=mix(color,iris,smile);
  gl_FragColor=vec4(color,clamp(alpha,.1,1.)*opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`

// One draw, created only on the first drink. The rolled cream lip,
// celadon glaze and dark centre share the profile of the vessel.
function mug(){
 const jade=0x37766d,cream=0xffeac6
 const rows=[[0,-.055,jade],[.037,-.055,jade],[.045,-.043,jade],[.051,.043,jade],
  [.051,.049,cream],[.048,.051,cream],[.045,.049,cream],[.044,.039,jade],
  [.044,.034,0xbc804d],[.041,.034,0xb57a47],[.037,.034,0x65331d],[0,.034,0x402014]]
 const body=new T.LatheGeometry(rows.map(([x,y])=>new T.Vector2(x,y)),28)
 const handle=new T.TorusGeometry(.031,.0065,7,18,PI).rotateZ(-PI/2).translate(.045,0,0)
 const color=new T.Color()
 for(const part of [body,handle]){
  const count=part.attributes.position.count,colors=new Float32Array(count*3)
  for(let i=0;i<count;i++)color.set(part===body?rows[i%rows.length][2]:jade).toArray(colors,i*3)
  part.setAttribute('color',new T.BufferAttribute(colors,3))
 }
 const coffee=new T.Mesh(mergeGeometries([body,handle]),new T.MeshStandardMaterial({vertexColors:true,roughness:.29}))
 body.dispose();handle.dispose()
 coffee.name='Coffee cup'
 return coffee
}

export function visitorGhost(style=0){
 const root=new T.Group(),skull=new T.Object3D()
 const index=(Number(style)>>>0)%tones.length
 const uniforms={opacity:{value:1},clock:{value:0},drift:{value:0},hang:{value:1},perch:{value:0},blink:{value:0},speech:{value:0},tint:{value:new T.Color(tones[index])}}
 // The live compositor compares the nearest visitor fragment against
 // the cached architecture. Transparent visitors must still write depth.
 const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:true})
 const fabric=new T.Mesh(veil(),material)
 root.name='Visitor';fabric.name='Floating veil';skull.name='Visitor eyes'
 root.add(fabric,skull)
 let fresh=true,cup=null
 function animate(time,dt,quiet,pose,speed=0,talking=false,activity=null,now=0){
  const still=pose==='meditate',seated=pose==='sit'||pose==='work'
  const t=quiet?0:time+index*2.73
  const blend=fresh||quiet?1:1-Math.exp(-dt*8)
  const glide=quiet||pose!=='walk'?0:Math.min(1,speed/1.55)
  const speech=quiet||!talking?0:.5+.5*sin(t*13)
  fade(1)
  uniforms.clock.value=t
  uniforms.drift.value+=(glide-uniforms.drift.value)*blend
  uniforms.speech.value+=(speech-uniforms.speech.value)*blend
  // The first-person camera also reads root height. Store the seat lift
  // here so sitting on a tall stool raises both the veil and the lens.
  const seat=seated&&activity?.id==='sit'?seats[activity.seat]:null
  root.position.y+=((seat?.lift||0)-root.position.y)*blend
  uniforms.perch.value+=(Number(seated)-uniforms.perch.value)*blend
  uniforms.hang.value+=((still?.63:seated?.72:1)-uniforms.hang.value)*blend
  uniforms.blink.value=still?1:quiet?0:T.MathUtils.smoothstep(cos(t*1.57+1.74),.985,.999)
  const lift=quiet?0:(still?.014:.034)*sin(t*1.93)+speech*.015
  const level=still?.8:seated?1.2:1.55
  fabric.position.y+=(level+lift-fabric.position.y)*blend
  skull.position.copy(fabric.position)
  fabric.rotation.set(-uniforms.drift.value*.12+(seated?.08:0),quiet?0:.05*sin(t*.83),quiet?0:.045*sin(t*1.33))
  const coffee=activity?.id==='coffee'&&activity.start<=now&&now<activity.end
  if(coffee){
   if(!cup){cup=mug();root.add(cup)}
   const age=(now-activity.start)/1000%5.4,step=T.MathUtils.smoothstep
   const raise=quiet?0:step(age,.65,1.65)*(1-step(age,2.48,3.38))
   const sip=step(raise,.81,1)
   cup.visible=true
   cup.position.set(.182*(1-raise),fabric.position.y-.254+.12*raise,.377-.083*raise)
   cup.rotation.set(-.37*sip,.25-.25*raise,0)
  }else if(cup)cup.visible=false
  fresh=false
 }
 function fade(value){
  uniforms.opacity.value=value
  fabric.visible=value>.01
 }
 function dispose(){
  root.removeFromParent()
  cup?.geometry.dispose();cup?.material.dispose()
  fabric.geometry.dispose()
  material.dispose()
 }
 return {root,tagRig:{skull},animate,fade,dispose}
}
