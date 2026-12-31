import * as T from 'three'

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {sin,cos,exp,min,max,hypot,PI}=Math
const cyan=0x61fff1,coral=0xff6538
// Draw the packet's actual impact in world space. Depth testing on the
// shared scene keeps beams and the little brass fragments behind cover.
export function effects(group){
 const beamGeo=new T.CylinderGeometry(1,1,1,6,1,true).rotateX(PI/2)
 const sparkGeo=new T.IcosahedronGeometry(.014,0)
 const colors=[0x8dfff5,0xff7254,0xffc266,0xffffff].map(color=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(3.6),side:T.DoubleSide}))
 const sparks=new T.InstancedMesh(sparkGeo,colors[3],320)
 sparks.frustumCulled=false;sparks.count=0;group.add(sparks)
 const dot=new T.Object3D(),inner=new T.Color(0xffffde).multiplyScalar(1.7)
 const bits=[],rays=[]
 function speck(pos,tint,burst){
  const h=Math.random()*6.283,k=.4+Math.random()*(burst?3.6:1.18)
  if(bits.length>=320)bits.shift()
  const index=Math.random()<.6?tint:Math.random()<.6?2:3
  bits.push({pos:pos.clone(),v:V(sin(h)*k,(Math.random()-.34)*k,cos(h)*k),
   age:0,life:burst?.6+Math.random()*.48:.14+Math.random()*.19,tint:colors[index].color})
 }
 function shot(a,b,own,frag){
  let r=rays.find(r=>r.age>.125)
  if(!r){
   if(rays.length>=32)r=rays.reduce((a,b)=>a.age>b.age?a:b)
   else{
    const root=new T.Group()
    for(const radius of [.009,.026,.061]){
     const mesh=new T.Mesh(beamGeo,new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
     mesh.scale.set(radius,radius,1);root.add(mesh)
    }
    r={root};rays.push(r);group.add(root)
   }
  }
  const {root}=r
  r.age=0;root.visible=true
  root.position.lerpVectors(a,b,.5)
  root.lookAt(b);root.scale.z=a.distanceTo(b)
  for(const [i,part] of root.children.entries()){
   if(i)part.material.color.set(own?cyan:coral).multiplyScalar(2.55)
   else part.material.color.copy(inner)
  }
  const impact=b.clone().lerp(a,.004)
  for(let i=0;i<(frag?54:6);i++)speck(impact,own?0:1,frag)
 }
 function update(dt){
  for(const r of rays){
   r.age+=dt
   if(r.age>.125){r.root.visible=false;continue}
   for(const [i,part] of r.root.children.entries())part.material.opacity=[1,.34,.085][i]*(1-r.age/.125)**1.5
  }
  let n=0
  for(let i=bits.length-1;i>=0;i--){
   const b=bits[i]
   b.age+=dt
   if(b.age>b.life){bits.splice(i,1);continue}
   b.v.y-=dt*5.6
   b.pos.addScaledVector(b.v,dt)
   if(b.pos.y<.012){b.pos.y=.012;b.v.y=Math.abs(b.v.y)*.35}
   const q=1-b.age/b.life
   dot.position.copy(b.pos)
   dot.rotation.set(b.age*4,b.v.x*7+b.age*5,b.age*19)
   dot.scale.set(.56*q,(b.life>.5?2.63:1.3)*q,q);dot.updateMatrix()
   sparks.setMatrixAt(n,dot.matrix);sparks.setColorAt(n++,b.tint)
  }
  sparks.count=n
  if(n){sparks.instanceMatrix.needsUpdate=true;sparks.instanceColor.needsUpdate=true}
 }
 return {shot,update}
}

// Short synthesized transients for the pulse, hit feedback, charge and
// footsteps. Remote transients attenuate and pan relative to the listener.
export function soundKit(){
 let ctx,out,noise,mute=false,steps=0
 function start(){
  try{
   if(!ctx){
    ctx=new AudioContext()
    out=ctx.createGain();out.gain.value=.54;out.connect(ctx.destination)
    noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.36),ctx.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1
   }
   ctx.resume().catch(()=>{})
  }catch{}
 }
 function tick(hz,end,amp,duration,pan=0,offset=0,type='sine'){
  if(!ctx||mute||ctx.state!=='running'||amp<.001)return
  const now=ctx.currentTime+offset,g=ctx.createGain(),lr=ctx.createStereoPanner()
  const grain=type==='noise',src=grain?ctx.createBufferSource():ctx.createOscillator()
  const filter=grain?ctx.createBiquadFilter():src
  if(grain){src.buffer=noise;filter.type='bandpass';filter.Q.value=.67;src.connect(filter)}
  else src.type=type
  filter.frequency.setValueAtTime(hz,now);filter.frequency.exponentialRampToValueAtTime(end,now+duration*.8)
  g.gain.setValueAtTime(.00001,now)
  g.gain.linearRampToValueAtTime(amp,now+.002);g.gain.exponentialRampToValueAtTime(.00001,now+duration)
  lr.pan.value=pan
  filter.connect(g);g.connect(lr);lr.connect(out)
  src.start(now);src.stop(now+duration+.01)
 }
 return {
  start,toggle(){start();mute=!mute;return !mute},
  pulse(p,q){
   const dx=q?q.x-p.x:0,dz=q?q.z-p.z:0,d=hypot(dx,dz)
   const pan=d?(-dx*cos(p.yaw)+dz*sin(p.yaw))/d:0,w=q?.68/(1+.07*d*d):1
   tick(240,48,.39*w,.19,pan)
   tick(3950,710,.43*w,.134,pan,0,'noise')
   tick(1090,161,.145*w,.125,pan,0,'triangle')
   tick(990,310,.089*w,.21,-pan,.056,'noise')
  },
  step(speed,dt){steps+=speed*dt;if(steps>.99){steps=0;tick(490,106,.11,.15,0,0,'noise')}},
  hit(frag){
   tick(2800,1290,.19,.075,0,0,'triangle')
   if(frag){tick(970,2280,.19,.22);tick(170,46,.37,.32);tick(3300,300,.22,.29,0,0,'noise')}
  },
  hurt(){tick(210,45,.48,.24,0,0,'triangle');tick(740,122,.35,.21,0,0,'noise')},
  charge(){tick(2600,520,.4,.15,0,0,'noise');tick(170,1250,.12,1.3,0,.1);tick(1600,2300,.16,.07,0,1.25,'noise')}
 }
}
