// A chamber of suspended nacre. Angular position, depth and the fold of a
// petal are shared by its surface, iridescent filaments and individual beads.
import * as T from 'three'

const spiral=Math.PI*(3-Math.sqrt(5))

const field=/* glsl */`
uniform float uBreath,uTime,uOpacity;
uniform vec2 uResolution;
const float PI=3.14159265359;
const float TAU=2.*PI;
mat2 turn(float a){
 float s=sin(a),c=cos(a);
 return mat2(c,s,-s,c);
}
vec3 tint(float a){
 vec3 blue=vec3(.003,.23,.525),jade=vec3(.013,.69,.415);
 vec3 opal=vec3(.364,1.05,.82),gold=vec3(1.64,.452,.078);
 return mix(mix(mix(blue,jade,smoothstep(.02,.45,a)),opal,smoothstep(.46,.71,a)),
            gold,smoothstep(.72,.98,a));
}
float radius(){return .44+.57*uBreath;}
// q = distance along petal, position across it, azimuth, vertical layer.
// All lengths are in object space so point sizes follow the same lens.
vec3 petal(vec4 q){
 float t=q.x,v=q.y,a=q.z,b=q.w;
 float phase=uTime*.32+2.*a;
 float spread=uBreath;
 float arc=sin(PI*t);
 float polar=acos(b*.92);
 float drift=.055*sin(phase+4.*t);
 float curl=smoothstep(.73,1.,t);
 float ang=mix(.34+.71*polar-.49*t,polar,spread)
          +arc*(-.19*b+.14*sin(a+uTime*.25))-.16*curl+drift;
 float phi=a+(.835+.36*b)*(1.-pow(1.-t,1.7))+.095*arc
          +(.67*t-.27)*(1.-spread)+.055*sin(phase-3.*t);
 float r=(.042+.906*sin(1.58*t)-.079*curl)*(.968+.027*cos(phase+2.*t)+.012*sin(a*4.)-.108*abs(b));
 float w=.239*pow(max(0.,arc),.78)*(.51+.78*t)*(.88+.13*sin(3.*a))*(.83+.17*spread);
 float roll=.41+.67*sin(a+1.84*t+uTime*.227)+.48*t+.52*(1.-spread);
 vec2 radial=vec2(cos(phi),sin(phi));
 vec3 axis=vec3(radial*sin(ang),cos(ang));
 vec3 tangent=vec3(-radial.y,radial.x,0.);
 vec3 crosswise=cross(axis,tangent);
 vec3 side=cos(roll)*tangent+sin(roll)*crosswise;
 vec3 normal=cross(axis,side);
 float flute=v*v*.46+.038*cos(11.*v+6.*t+a);
 vec3 p=r*axis+w*(v*side+flute*normal);
 return p*radius();
}
vec3 orbit(vec3 p){
 p.xz=turn(.138+.138*sin(uTime*.107)+.14*uBreath)*p.xz;
 p.yz=turn(-.074+.095*cos(uTime*.19))*p.yz;
 p.xy=turn(.044*uTime+.23*uBreath)*p.xy;
 return p;
}
float viewDepth(vec3 point){
 vec3 sight=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
 return clamp(dot(point,normalize(sight))/radius(),-1.,1.);
}
`
const finish=/* glsl */`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
`

const filmVertex=field+/* glsl */`
attribute vec4 curve;
attribute vec2 dye;
varying vec4 vLayer;
varying vec2 vUV;
void main(){
 vec3 p=petal(curve);
 vec4 du=vec4(.002,0.,0.,0.),dv=vec4(0.,.002,0.,0.);
 vec4 left=curve-du,right=curve+du;
 left.x=max(left.x,0.);
 right.x=min(right.x,1.);
 vec3 normal=cross(petal(right)-petal(left),petal(curve+dv)-petal(curve-dv));
 vec3 at=orbit(p);
 float alignment=abs((normalMatrix*normalize(orbit(normal)+vec3(1.e-7))).z);
 vLayer=vec4(viewDepth(at),alignment,dye);
 vUV=curve.xy;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
}
`
const filmFragment=/* glsl */`
uniform float uBreath,uTime,uOpacity;
varying vec4 vLayer;
varying vec2 vUV;
void main(){
 float depth=vLayer.x,facing=vLayer.y,a=vLayer.w;
 float t=vUV.x,v=vUV.y;
 float edge=1.-abs(v);
 float px=max(fwidth(v),.005);
 float border=1.-smoothstep(.001,px*1.71,edge);
 float ridge=1.-smoothstep(.001,px*1.18,abs(v));
 float threads=1.-smoothstep(.018,.075+px,abs(fract(7.5*v+.5)-.5));
 float lobe=pow(max(.001,1.-facing),2.7);
 float body=.072+.137*lobe+.039*threads+.047*ridge;
 float w=(body+border*.171)*smoothstep(.051,.50,t)*(1.-smoothstep(.967,1.,t));
 float nearFace=smoothstep(-.83,.53,depth);
 float light=.28+.47*nearFace+.25*pow(.5+.5*sin(11.*t+4.*v+a-uTime*.38),4.);
 vec3 col=mix(vec3(.006,.465,.529),vec3(.146,.856,.561),vLayer.z);
 col=mix(col,vec3(.715,1.,.864),.36*lobe+.55*border);
 if(vLayer.z>.89)col=mix(vec3(.84,.295,.049),vec3(1.,.68,.32),.3+.6*border);
 gl_FragColor=vec4(col,w*light*uOpacity*(.77+.23*uBreath));
 ${finish}
}
`

const beadsVertex=field+/* glsl */`
attribute vec4 curve;
attribute vec4 bead;
varying vec3 vColor;
varying vec4 vPearl;
void main(){
 float seed=bead.x,kind=bead.y,sz=bead.z,key=bead.w;
 vec3 p;
 if(kind<1.5){
  p=petal(curve);
  vec3 flutter=vec3(sin(37.*seed),sin(51.*seed),cos(31.*seed));
  p+=flutter*radius()*(.0012+.0033*kind);
 }else if(kind<2.5){
  // A second, compressed whorl of amber stamens.
  p=position;
  p.xy*=.428+.572*sqrt(uBreath+.012);
  p.z*=.82+.18*uBreath;
  p.xy=turn(-uTime*.11+seed*.115)*p.xy;
 }else{
  p=radius()*position*(.993+.047*cos(uTime*.39+seed*9.));
  p.xy=turn(-uTime*.019+sin(seed*812.)*.145)*p.xy;
 }
 p=orbit(p);
 vec4 eye=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*eye;
 float depth=viewDepth(p);
 float haze=smoothstep(-.84,.54,depth);
 float pulse=.5+.5*cos(seed*132.-uTime*.72);
 float rnd=pow(pulse,9.);
 float alpha=.355+.43*haze+.155*rnd;
 float hue=key;
 if(kind<1.5){
  hue+=.075*depth+.06*sin(curve.x*6.+curve.z+uTime*.23);
  alpha*=smoothstep(.049,.345,curve.x)*(1.-.63*smoothstep(.7,1.,curve.x));
 }
 if(kind>2.5)alpha*=.56;
 float scale=length(modelViewMatrix[0].xyz);
 float size=sz*(.639+.361*uBreath)*uResolution.y*projectionMatrix[1][1]*scale/max(.001,-eye.z);
 float sigma=.39+max(0.,-depth)*1.79+.63*smoothstep(.71,1.,depth);
 float full=max(5.,size*5.24+4.*sigma);
 gl_PointSize=full;
 vColor=tint(hue);
 vPearl=vec4(size/full,sigma/full,alpha*(.7+.3*rnd)*uOpacity,key);
}
`
const beadsFragment=/* glsl */`
varying vec4 vPearl;
varying vec3 vColor;
void main(){
 vec2 q=gl_PointCoord-.5;
 float k=max(.0001,vPearl.x),feather=vPearl.y;
 float r=length(q);
 if(r>.5)discard;
 float d=2.*r/k;
 float fade=1.-smoothstep(.5*k-feather,.5*k+feather,r);
 float area=k*k/(k*k+2.1*feather*feather);
 vec2 N=2.*q/k;
 float fresnel=smoothstep(.47,.97,d);
 float bright=r*2.;
 float corona=pow(max(0.,1.-bright),3.);
 float reflection=exp(-19.*dot(N-vec2(.35,.47),N-vec2(.35,.47)));
 float spot=exp(-34.*dot(N+vec2(.29,.36),N+vec2(.29,.36)));
 float arc=pow(max(0.,.5+.54*N.x-.5*N.y),2.)*exp(-48.*(d-.76)*(d-.76));
 vec3 col=vColor*(.335+.72*fresnel+.61*reflection+.11*arc)+vec3(1.,1.,.93)*(2.89*spot+.29*arc);
 float alpha=(fade*.815+.24*corona)*vPearl.z*area;
 float sheen=pow(max(0.,1.-abs(d-.854)),7.);
 col+=vec3(.29,.38,.34)*sheen*max(0.,.69+.64*N.y-.55*N.x);
 col+=vec3(1.,.83,.61)*exp(-133.*dot(N-vec2(.45,-.36),N-vec2(.45,-.36)));
 gl_FragColor=vec4(mix(col,vColor,1.-fade),1.);
 ${finish}
 gl_FragColor=vec4(gl_FragColor.rgb*alpha,min(.88,fade*alpha*.715));
}
`

function haze(){
 return new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
  vertexShader:/* glsl */`
   uniform float uBreath;
   varying vec2 vUv;
   void main(){
    vUv=(uv-.5)*3.36;
    vec4 eye=modelViewMatrix*vec4(0.,0.,0.,1.);
    eye.xy+=vUv*(.44+.57*uBreath)*length(modelViewMatrix[0].xyz);
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:/* glsl */`
   uniform float uBreath,uOpacity;
   varying vec2 vUv;
   void main(){
    float r=length(vUv);
    float air=exp(-2.64*r*r);
    float center=exp(-24.*r*r);
    float heart=exp(-85.*r*r);
    vec3 col=mix(vec3(.005,.474,.41),vec3(.92,.39,.08),center*.843);
    col=mix(col,vec3(1.32,.72,.32),heart);
    float strength=.47*air+.19*center+.23*heart;
    gl_FragColor=vec4(col,strength*uOpacity);
    ${finish}
   }`
 })
}

export function teaBloom(){
 const root=new T.Group()
 root.name='Tide garden'
 const uniforms={uTime:{value:0},uBreath:{value:0},uOpacity:{value:1},uResolution:{value:new T.Vector2(1,1)}}
 const layers=[]
 function show(object,name){
  object.name=name
  object.material.uniforms=uniforms
  object.renderOrder=110+layers.length
  object.frustumCulled=false
  layers.push(object);root.add(object)
 }
 show(new T.Mesh(new T.PlaneGeometry(),haze()),'Ambient light')
 const ribbon=new T.BufferGeometry(),points=new T.BufferGeometry()
 const surface=[],pattern=[],indices=[],curve=[],bead=[],pos=[]
 const count=31,rows=56,cols=8
 let seed=194
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
 function pearl(p,q,data){
  pos.push(...p);curve.push(...q);bead.push(...data)
 }
 for(let i=0;i<count;i++){
  const b=(i+.5)*2/count-1,a=i*spiral
  const key=[2,6,12,16,23,27].includes(i)?.982:.11+.49*rng()
  for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
   const n=surface.length/4
   surface.push(j/rows,k*2/cols-1,a,b)
   pattern.push(key,a)
   if(j&&k)indices.push(n-cols-2,n-cols-1,n,n,n-1,n-cols-2)
  }
  for(const edge of [-1,1]){
   const samples=34+Math.round(16*rng())
   for(let j=0;j<samples;j++){
    const t=.14+.854*(j+rng()*.31)/samples
    const r=(.0028+.0044*rng()**2+.0104*rng()**12)*(.72+.52*t)
    pearl([0,0,0],[t,edge,a,b],[rng(),0,r,key])
   }
  }
  for(let j=0;j<218;j++){
   const t=.16+Math.sqrt(rng())*.83,v=rng()*2-1
   const r=.002+.0048*rng()**3+.0148*rng()**23
   pearl([0,0,0],[t,v,a,b],[rng(),1,r,key*.65+rng()*.35])
  }
 }
 for(let i=0;i<292;i++){
  const r=(i/292)**.6,a=i*spiral,sz=.0027+.0057*rng()**2
  pearl([.192*r*Math.cos(a),.192*r*Math.sin(a),r*.19* Math.sin(a*3.38)],[0,0,0,0],[rng(),2,sz,.812+.19*rng()])
 }
 for(let i=0;i<608;i++){
  const a=spiral*i,h=(i+.5)/304-1,s=Math.sqrt(1-h*h),r=.747+.36*rng()
  pearl([r*s*Math.cos(a),r*s*Math.sin(a),r*h],[0,0,0,0],[rng(),3,.0019+.006*rng()**8+.008*rng()**44,rng()])
 }
 function material(vertexShader,fragmentShader){
  return new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true})
 }
 ribbon.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(surface.length/4*3),3))
 ribbon.setAttribute('curve',new T.Float32BufferAttribute(surface,4))
 ribbon.setAttribute('dye',new T.Float32BufferAttribute(pattern,2))
 ribbon.setIndex(indices)
 show(new T.Mesh(ribbon,material(filmVertex,filmFragment)),'Iridescent veils')
 points.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 points.setAttribute('curve',new T.Float32BufferAttribute(curve,4))
 points.setAttribute('bead',new T.Float32BufferAttribute(bead,4))
 const glass=material(beadsVertex,beadsFragment)
 glass.blending=T.CustomBlending;glass.blendSrc=T.OneFactor;glass.blendDst=T.OneMinusSrcAlphaFactor
 show(new T.Points(points,glass),'Pearls')
 function update({time=0,breath=0,opacity=1,still=false,width=1,height=1}){
  root.visible=opacity>.001
  uniforms.uOpacity.value=T.MathUtils.clamp(opacity,0,1)
  uniforms.uTime.value=still?0:time
  uniforms.uBreath.value=T.MathUtils.clamp(breath,0,1)
  uniforms.uResolution.value.set(width,height)
 }
 function dispose(){
  root.removeFromParent()
  for(const layer of layers){layer.geometry.dispose();layer.material.dispose()}
 }
 return {root,update,dispose}
}
