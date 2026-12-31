import * as T from 'three'
import {teaHorizon} from './tea-horizon.js'
import {teaBloom} from './tea-bloom.js'
import {smooth} from './tea-cycle.js'

// A sparse, nearby layer of warm lights passes the observer, outside
// the petals. The bloom and the distant landscape sit in their own planes.
function motes(){
 let seed=63
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const points=[]
 for(let i=0;i<580;i++)points.push(rand()*Math.PI*2,1.20+rand()*3.4,rand()*4.35-1.48)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 const u={phase:{value:0},full:{value:0},amount:{value:0},height:{value:0}}
 const m=new T.ShaderMaterial({
  uniforms:u,transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
  vertexShader:`
   uniform float phase, full, height;
   varying float h, fade;
   void main(){
    h=fract(position.x*17.61+position.y*48.03);
    float a=position.x+phase*(.008+h*.007);
    float radius=position.y*(.89+.14*full)+.14*sin(phase*.16+a);
    vec3 p=vec3(cos(a)*radius,sin(a)*radius*.77,position.z+.36*full);
    p.y+=.06*sin(2.*a+phase*.23);
    vec4 v=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*v;
    float d=-v.z;
    gl_PointSize=clamp(height*.022*(.42+pow(h,4.)*2.1)/d,3.,72.);
    fade=smoothstep(.6,2.2,d)*(.54+.22*sin(phase*.64+position.z*9.1))*(.22+h*.7);
   }`,
  fragmentShader:`
   varying float fade, h;
   uniform float amount;
   void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float d=dot(p,p);
    vec3 color=mix(vec3(.4,.95,.95),vec3(1.,.77,.44),step(.5,h));
    gl_FragColor=vec4(color,amount*fade*(exp(-d*58.)+exp(-d*5.)*.21));
   }`
 })
 const root=new T.Points(g,m)
 root.frustumCulled=false;root.renderOrder=80
 return {root,update({time,breath,opacity,height,still}){
   u.phase.value=still?0:time;u.full.value=still?0:breath;u.amount.value=opacity;u.height.value=height
  },dispose(){g.dispose();m.dispose()}}
}
export function teaView(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.02,130)
 const size=new T.Vector2(),look=new T.Vector2(),target=new T.Vector2()
 const sky=teaHorizon(),flower=teaBloom(),air=motes()
 scene.add(sky.root,air.root,flower.root)
 const quiet=matchMedia('(prefers-reduced-motion: reduce)')
 let last=performance.now(),depth=1
 function draw(renderer,frame,time,inRoom){
  const still=quiet.matches
  // Scene time can be paused while the visitor switches the backdrop.
  const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now
  depth=still?+!inRoom:T.MathUtils.damp(depth,inRoom?0:1,3.4,dt)
  if(!inRoom&&depth>.995)depth=1
  if(inRoom&&depth<.005)depth=0
  const opacity=frame.veil*(.31+.69*depth)
  renderer.getDrawingBufferSize(size)
  const {x:width,y:height}=size
  camera.aspect=width/height
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(.443/Math.min(1,camera.aspect*1.31)))
  camera.updateProjectionMatrix()
  look.lerp(target,still?1:1-Math.exp(-2.75*dt))
  camera.position.set(still?0:.19*Math.sin(time*.18)+.44*look.x,still?0:.06+.11*Math.sin(time*.15)+look.y*.21,4)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const params={camera,width,height,breath:frame.breath,time,still,opacity}
  sky.update(params)
  // Keep the flower clear of the instructions and above its reflection.
  flower.root.position.y=.145*Math.max(1,1/camera.aspect)
  const s=still?.87:.58+.35*smooth(0,6,time)
  flower.root.scale.setScalar(s)
  flower.update({...params,opacity:frame.bloom,breath:still?.49:frame.breath})
  air.update({...params,opacity:frame.bloom})
  const prev=renderer.autoClear
  renderer.autoClear=false
  renderer.clearDepth()
  renderer.render(scene,camera)
  renderer.autoClear=prev
 }
 return {draw,needsRoom:(frame,inRoom)=>inRoom||depth<1||frame.veil<1,
  point:(x,y)=>target.set(x,y),
  dispose(){for(const l of [sky,flower,air])l.dispose();scene.clear()}}
}
