import * as T from 'three'
import {makePrint} from './prints.js'
import {slotById} from './surfaces.js'

// Keep the same shader when a guest toggles a lamp. Evaluate the nearest
// lights per fragment, including moving hands, without extra shadow passes.
export function lamplight(light){
 const original=light.prepare,bulbs=Array.from({length:4},()=>new T.Vector3())
 const uniforms={taoCount:{value:0},taoBulbs:{value:bulbs}}
 light.prepare=m=>{
  original(m)
  if(!m.isMeshStandardMaterial)return
  const compile=m.onBeforeCompile
  m.onBeforeCompile=function(shader,context){
   compile.call(this,shader,context)
   Object.assign(shader.uniforms,uniforms)
   shader.fragmentShader='uniform vec3 taoBulbs[4];\nuniform int taoCount;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',
    `#include <lights_fragment_end>
    for(int i=0;i<4;i++){
     if(i>=taoCount) break;
     vec3 v=(viewMatrix*vec4(taoBulbs[i],1.)).xyz+vViewPosition;
     float d2=dot(v,v);
     if(d2<1.44){
      float ndl=max(dot(normal,v)*inversesqrt(d2+.0001),0.);
      float soft=1.-smoothstep(.36,1.44,d2);
      reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.495,.167)*ndl*.112*soft/(.019+d2);
     }
    }`)
  }
 }
 return positions=>{
  uniforms.taoCount.value=Math.min(bulbs.length,positions.length)
  for(let i=0;i<uniforms.taoCount.value;i++)bulbs[i].copy(positions[i])
 }
}

function glowMap(){
 const c=document.createElement('canvas');c.width=c.height=128
 const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64)
 for(const [t,v] of [[0,1],[.22,.66],[.45,.18],[.71,.04],[1,0]])r.addColorStop(t,'rgba(255,255,255,'+v+')')
 g.fillStyle=r;g.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
}
export function exhibits(scene,prepare,lights,changed){
 const map=glowMap(),art=new T.Group(),models=new Map(),shown=new Map()
 art.name='Studio collection'
 scene.add(art)
 const glow=new T.SpriteMaterial({map,color:0xffaa4a,depthWrite:false,transparent:true,opacity:.39,blending:T.AdditiveBlending})
 const base=new T.MeshBasicMaterial({map,color:0x230d06,transparent:true,depthWrite:false,opacity:.9})
 const plane=new T.PlaneGeometry(.225,.225)
 let bulbs=[],last=null,selection='',made
 function model(item,on){
  const key=item+(on?' lit':'')
  if(!models.has(key)){
   const root=makePrint(item)
   if(item==='Moon lamp'){
    const moon=root.children.find(m=>m.name.endsWith('glow')).material
    moon.emissiveIntensity=on?1.09:0
    if(on){
     const halo=new T.Sprite(glow)
     halo.scale.setScalar(.46);halo.position.y=.076;root.add(halo)
    }
   }
   const foot=new T.Mesh(plane,base)
   foot.rotation.x=-Math.PI/2;foot.position.y=.0015;root.add(foot)
   prepare(root);models.set(key,root)
  }
  return models.get(key).clone()
 }
 return function update(state,camera,extra){
  if(state!==last||extra!==made){
   let dirty=extra!==made
   last=state;made=extra
   for(const [id,a] of shown){
    const next=state?.[id]
    if(next&&next.item===a.item&&next.on===a.on&&next.yaw===a.yaw)continue
    art.remove(a.root);shown.delete(id);dirty=true
   }
   for(const [id,piece] of Object.entries(state||{})){
    const slot=slotById.get(id)
    if(!slot||shown.has(id))continue
    const root=model(piece.item,!!piece.on)
    root.position.set(slot.x,slot.y,slot.z)
    root.rotation.y=piece.yaw??slot.yaw
    art.add(root);shown.set(id,{...piece,root});dirty=true
   }
   if(dirty){
    bulbs=Array.from(shown.values()).filter(a=>a.on&&a.item==='Moon lamp').map(a=>a.root.position.clone().add(new T.Vector3(0,.076,0))).concat(extra||[])
    selection='';lights(bulbs);changed()
   }
  }
  if(bulbs.length>4){
   const d=v=>v.distanceToSquared(camera.position)
   bulbs.sort((a,b)=>d(a)-d(b))
   const key=bulbs.slice(0,4).map(v=>v.x+','+v.z).sort().join('|')
   if(key!==selection){selection=key;lights(bulbs);changed()}
  }
 }
}
