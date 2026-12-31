import * as T from 'three'

// Four separate profiles, in order from the distant ridge to the bluffs
// in front. Keep the notch in the middle of the bay in both orientations.
// Store all four in one texture to avoid per-pixel terrain synthesis.
const lines=[
 [.101,.135,.118,.087,.128,.083,.072,.093,.066,.051,.042,.062,.056,.082,.12,.137,.096,.123,.153,.136,.185],
 [.153,.125,.088,.091,.075,.052,.038,.034,.046,.031,.009,.022,.034,.042,.057,.061,.095,.082,.093,.12,.14],
 [.074,.078,.065,.054,.044,.058,.047,.014,.011,-.012,-.02,-.013,.003,.029,.034,.04,.064,.079,.064,.096,.117],
 [.047,.036,.045,.031,.01,.004,-.012,-.034,-.015,-.011,-.026,-.02,-.02,-.018,-.013,.003,.016,.026,.036,.037,.063]
]
function maps(){
 let seed=339183
 function random(){
  seed=Math.imul(seed,1664525)+1013904223|0
  return (seed>>>0)/4294967296
 }
 const size=256,pixels=new Uint8Array(size*size*4)
 for(let i=0;i<pixels.length;i++)pixels[i]=random()*256
 const grain=new T.DataTexture(pixels,size,size)
 grain.wrapS=grain.wrapT=T.RepeatWrapping
 const n=4096,samples=new Uint8Array(n*4)
 for(const [j,p] of lines.entries()){
  const heights=new Float32Array(n)
  for(let i=0;i<n;i++){
   const x=i/(n-1)*(p.length-1),k=Math.floor(x),f=x-k
   const a=p[Math.max(k-1,0)],b=p[k],c=p[Math.min(k+1,p.length-1)],d=p[Math.min(k+2,p.length-1)]
   heights[i]=b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
  }
  for(let span=128;span>=2;span/=2){
   let start=0,end=0
   for(let i=0;i<n;i++){
    if(i%span===0){start=end;end=(random()-.5)*.013*(span/128)**.73}
    const f=(i%span)/span
    heights[i]+=(start+(end-start)*f*f*(3-2*f))*(1-.10*j)
   }
  }
  for(let i=0;i<n;i++)samples[i*4+j]=Math.round(T.MathUtils.clamp((heights[i]+.042)/.254,0,1)*255)
 }
 const hills=new T.DataTexture(samples,n,1)
 for(const map of [hills,grain]){
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
 }
 return {hills,grain}
}

const vertexShader=`
varying vec3 ray;
void main(){
 vec2 ndc=position.xy;
 ray=vec3(ndc.x/projectionMatrix[0][0],ndc.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
 gl_Position=vec4(ndc,0.,1.);
}`
const fragmentShader=`
varying vec3 ray;
uniform sampler2D grain,hills;
uniform float clock,breath,fade;
uniform vec2 resolution;
uniform float field;

float sat(float x){return clamp(x,0.,1.);}
float bell(float x){return exp2(-x*x);}
vec3 hash(vec2 p){
 vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
 h+=dot(h,h.yxz+19.19);
 return fract((h.xxy+h.yzz)*h.zyx);
}
float stars(vec2 uv,float density,float radius){
 vec2 p=uv*density;
 vec3 h=hash(floor(p));
 vec2 offset=fract(p)-.12-.76*h.xy;
 float r=max(.62,radius*resolution.y/1100.)*density/resolution.y;
 return exp2(-dot(offset,offset)/(r*r))*pow(h.z,7.);
}

// Camera space projected onto horizontal, receding water. Long swells and
// several scales of short cross-ripples shear the reflected sky and light.
// Mip filtering averages subpixel crests as they approach the headlands.
vec3 water(vec2 p,vec3 fog,float edge,float warm){
 float depth=max(-p.y,.0001);
 float spread=mix(.61,1.,smoothstep(.5,1.6,resolution.x/resolution.y));
 vec2 at=vec2(.34*p.x/(spread*(.8*depth+.093)),-.49*log2(depth+.025));
 vec2 wind=vec2(.0027,-.0016)*clock;
 vec2 swell=texture2D(grain,at*vec2(.009,.036)+wind*.16).rg-.5;
 vec2 a=texture2D(grain,at*vec2(.03,.135)+swell*.012+wind*.55).gb-.5;
 vec2 b=texture2D(grain,at*vec2(.084,.38)+a*.006-wind).ba-.5;
 vec2 c=texture2D(grain,at*vec2(.203,.929)+wind*1.61).ra-.5;
 vec2 ripples=1.12*swell+a+.68*b+.35*c;
 float reflectX=p.x/spread+ripples.x*.094;
 float crest=ripples.y+.16*ripples.x;
 float column=bell(reflectX/(.106+.056*breath+.15*depth));
 float reflection=bell((p.y+.20+.065*breath-.34*crest)/.069)*column;
 float shimmer=bell((p.y+.185-.29*crest)/.023)*column;
 float bank=exp2(-depth*9.);
 vec3 color=mix(vec3(.0032,.012,.017),vec3(.019,.049,.056),bank);
 color*=1.+.35*crest;
 color+=vec3(.026,.058,.058)*sat(.34+crest)*(.22+.78*bank);
 color+=vec3(.026,.065,.057)*column*(.53+.47*breath);
 color+=vec3(.056,.168,.146)*reflection*(.46+.54*breath);
 color+=vec3(.364,.387,.243)*shimmer*(.24+.76*breath);
 color+=vec3(.114,.067,.036)*(.27+.73*edge)*warm*bell((p.y-.14*crest)/.024)*bank;
 color+=vec3(.037,.079,.086)*bell((.09+depth*.2-.21*crest)/.034)*(.52+.48*bank);
 color*=.58+.42*smoothstep(0.,.045,depth);

 color=mix(color,fog,.78*exp2(-depth*66.));
 return color;
}

void main(){
 // The upper half of the projection subtends a different solid angle
 // on a phone. Work in units of image height to preserve the shoreline.
 vec2 uv=ray.xy/(max(.01,-ray.z)*field);
 float aspect=resolution.x/resolution.y;
 vec2 p=vec2(uv.x,uv.y+.15);
 float h=p.y;
 float x=p.x/mix(.69,1.,smoothstep(.55,1.65,aspect));
 float edge=smoothstep(.06,.65,abs(x));
 float warm=.66+.34*sin(7.*x+.81);
 float pixel=1./resolution.y;
 vec4 peaks=texture2D(hills,vec2(.5+x*.481,.5))*.254-.042;
 vec2 cloud=vec2(x*.113,h*.58)+vec2(clock*.00048,0.);
 float wisp=texture2D(grain,cloud).r+.5*texture2D(grain,cloud*2.46).b-.75;
 vec3 fog=mix(vec3(.08,.14,.145),vec3(.216,.159,.133),warm*.72);
 fog*=.88+.12*edge+.12*wisp;
 vec3 col;
 if(h>=0.){
  // A narrow last band of warmth below the blue hour. A little haze
  // remains above the ridge tops, thinning toward the clear night.
  col=mix(vec3(.0027,.005,.015),vec3(.024,.064,.078),exp2(-h*7.7));
  col+=vec3(.038,.067,.06)*bell((h-.038)/.103)*(.64+.36*edge);
  col+=vec3(.23,.084,.047)*warm*bell((h-.051+.009*wisp)/.047);
  col+=vec3(.012,.018,.018)*wisp*bell(h/.16);
  float s=stars(uv,23.,.88)+.45*stars(uv+11.5,41.,.58);
  col+=vec3(.38,.54,.61)*s*smoothstep(.165,.46,h)*(.34+.66*smoothstep(.11,.38,length(uv)));
  vec4 masks=smoothstep(peaks-pixel,peaks+pixel,vec4(h));
  float drift=sat(.46+wisp);
  vec3 farBank=mix(vec3(.079,.113,.124),fog,.53*warm+.13*drift);
  col=mix(farBank,col,masks.r);
  col=mix(mix(vec3(.033,.07,.081),fog,.31*drift),col,masks.g);
  col=mix(mix(vec3(.012,.036,.044),fog,.17*drift),col,masks.b);
  col=mix(vec3(.006,.019,.026),col,masks.a);
  col=mix(col,fog,(.68+.19*drift)*exp2(-max(0.,h)*67.));
  col+=vec3(.006,.021,.018)*bell(length(uv)/.33)*breath;
 }else{
  col=water(p,fog,edge,warm);
 }
 col*=1.-.28*smoothstep(.32,1.04,length(vec2(uv.x/max(aspect,.5),uv.y))*1.5);
 gl_FragColor=vec4(max(vec3(0.),col),fade);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 // Sub-code-value dither keeps the long dark sky gradient smooth.
 float d=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 gl_FragColor.rgb+=(d-.5)*.0036;
}`

export function teaHorizon(){
 const root=new T.Group()
 root.name='Blue hour over the bay'
 const {hills,grain}=maps()
 const uniforms={
  hills:{value:hills},grain:{value:grain},clock:{value:0},breath:{value:0},
  fade:{value:0},resolution:{value:new T.Vector2(1,1)},field:{value:.828427}
 }
 const geometry=new T.PlaneGeometry(2,2)
 const material=new T.ShaderMaterial({
  uniforms,vertexShader,fragmentShader,transparent:true,
  depthTest:false,depthWrite:false,blending:T.NormalBlending
 })
 const sky=new T.Mesh(geometry,material)
 sky.renderOrder=-100
 sky.frustumCulled=false
 sky.raycast=()=>{}
 root.add(sky)
 function update({time=0,breath=0,opacity=1,still=false,width=1,height=1,camera}){
  sky.visible=opacity>0
  uniforms.fade.value=opacity
  uniforms.clock.value=still?0:time
  uniforms.breath.value=still?.42:breath
  uniforms.resolution.value.set(Math.max(1,width),Math.max(1,height))
  uniforms.field.value=2/camera.projectionMatrix.elements[5]
 }
 function dispose(){
  root.removeFromParent()
  geometry.dispose();material.dispose()
  grain.dispose();hills.dispose()
 }
 return {root,update,dispose}
}
