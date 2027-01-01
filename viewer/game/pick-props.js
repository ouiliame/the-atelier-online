import * as T from 'three'
import {props,propAt} from './props.js'
import {pose} from './furnishings.js'
import {places} from './town.js'
const bounds=new T.Box3(),size=new T.Vector3(),center=new T.Vector3()
function where(p){
 if(p.screen)return ['studio','desk']
 if(p.id==='service'||p.id==='tealeaf')return ['tea','teapot']
 if(p.id==='library')return ['salon','books']
 if(p.cold||p.id==='cooler'||p.id==='fruitbowl')return ['kitchen','snacks']
 if(/^(urn|kettle|jug|barcup|mug)/.test(p.id))return ['kitchen','coffee']
 let best=Infinity,place
 for(const site of places)for(const s of site.spots){
  const d=Math.hypot(p.x-s.x,p.z-s.z)
  if(d<best){best=d;place=site.id}
 }
 return [place]
}
const pieces=props.map(p=>{const [place,station]=where(p);return {p,hit:{prop:p.id,place,station}}})
export function pickProps(ray,states,point,consider){
 for(const {p,hit} of pieces){
  const s=pose(p,states),o=propAt(p,s)
  const lip=(p.cold||p.id==='cooler')&&!s.open?Math.max(0,o.x-o.sx/2-26.04):0
  bounds.setFromCenterAndSize(center.set(o.x-lip/2,o.y,o.z),size.set(o.sx+lip,o.sy,o.sz)).expandByScalar(.009)
  if(ray.intersectBox(bounds,point))consider(hit,point.distanceTo(ray.origin))
 }
}
