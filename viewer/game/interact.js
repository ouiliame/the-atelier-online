import {shades} from './windows.js'
import * as T from 'three'
import {seats,spots} from './floor.js'
import {props,propAt} from './props.js'
import {surfaces,slotById} from './surfaces.js'
import {residents} from './residents.js'

const box=new T.Box3(),point=new T.Vector3()
const {min,max,hypot}=Math
const bySurface=s=>({special:'surface',surface:s,label:s.label,x:s.x,z:s.z,y:s.y-.045,sx:s.sx,sy:.098,sz:s.sz})
export const tables=surfaces.map(bySurface)
export const prints=state=>Object.entries(state.placed||{}).flatMap(([id,p])=>{
 const at=slotById.get(id)
 return at?[{special:'piece',slot:id,label:p.item,x:at.x,y:at.y+.076,z:at.z,sx:.166,sy:.175,sz:.166,piece:p}]:[]
})
const workstation=(kind,label,x,y,z,sx,sy,sz)=>({special:'link',kind,label,x,y,z,sx,sy,sz})
// Address the rest of a fixture, not just the operator's standing position.
const fittings=[
 workstation('piano','Studio piano',13.62,.7,-3.62,1.46,1.1,.46),
 workstation('piano','Piano bench',13.62,.32,-4.18,.69,.54,.47),
 workstation('projector','Projection screen',33.43,2.3,-3.15,.19,1.9,3.35),
 workstation('tea','Tea table',45.902,.21,-17.614,1.427,.37,1.28),
 workstation('books','Reading chair',31.884,.55,-4.684,.85,.9,.85),
 workstation('books','Reading chair',31.94,.55,-1.382,.85,.9,.85),
 workstation('printer','Print workshop',20.99,.68,-16.81,1.04,.28,1.19),
 workstation('coffee','Coffee bar',22.4,1.1,-13.27,1.68,.4,.51),
 workstation('sound','Sequencer',12.93,1.05,-3.69,.56,.25,.33),
 workstation('salon','Velvet sofa',28.39,.48,-3.02,.92,.9,2.18),
 workstation('salon','Window sofa',30.39,.48,-.85,1.73,.91,.97),
 ...[18.28,17.34].map((x,i)=>workstation('board','Whiteboard',x,1.168,i?-19.44:-18.916,1.035,1.36,.115)),
 ...shades.map(shade=>({...workstation('window',shade.label,shade.x,shade.y,shade.z,shade.sx,shade.sy,shade.sz),shade})),
 ...spots.filter(p=>p.kind==='speaker').map(p=>workstation('speaker',p.label,p.x+.75*Math.sin(p.yaw),2.9,p.z+.75*Math.cos(p.yaw),.56,.59,.56))
]
export const nearest=(s,objects)=>objects.reduce((best,o)=>!best||hypot(s.x-o.x,s.z-o.z)<hypot(s.x-best.x,s.z-best.z)?o:best,null)
export function fixture(s,kind=s.kind){
 return nearest(s,spots.filter(o=>o.kind===kind))
}
function architecture(ray,model,limit){
 // Detailed geometry is consulted only for an otherwise empty context click.
 // Cast against the architectural layers, skipping hidden or invisible panes.
 const groups=[]
 model.traverseVisible(o=>{
  if(o.isMesh&&o.material?.visible!==false&&!o.material?.transparent)groups.push(o)
 })
 ray.far=Math.min(limit+1.2,22)
 const hit=ray.intersectObjects(groups,false)[0]
 ray.far=Infinity
 if(!hit)return
 const {x,y,z}=hit.point
 if(y<.085)return
 let tag=hit.object.material?.name||'',layer=''
 for(let o=hit.object;o&&o!==model;o=o.parent){
  const name=o.userData.name||o.name
  if(/^\d\d/.test(name))layer=name.slice(0,2)
  tag+=' '+name
 }
 let kind, label
 if(layer==='06'||/lamp|light|bulb|pendant|chandelier/i.test(tag)){kind='lamp';label='Studio lighting'}
 else if(/planter|botany|leaf|palm|ficus|foliage/i.test(tag)){kind='plant';label='Greenery'}
 else if(/window|blind|transom|sash/i.test(tag)){kind='window';label='Window'}
 else if(layer==='03'){label='Concrete column'}
 else if(layer==='04'){label='Ceiling'}
 else if(layer==='05'){label='Exposed services'}
 else if(layer==='07'){label='Partition'}
 else if(/brick/i.test(tag))label='Brickwork'
 else if(/carpet|rug|boards/i.test(tag))return
 else label='Studio detail'
 return {special:'detail',kind,label,x,y,z,sx:.5,sy:.5,sz:.5}
}

export function targets(){
 let old,opening,all=[],pieces=[]
 function sync(w,party){
  if(old===w&&opening===party)return
  old=w;opening=party
  pieces=prints(w)
  all=[...pieces,...props.map(prop=>({special:'prop',prop,label:prop.label,...propAt(prop,w.props?.[prop.id])})),...residents(party),...tables,...fittings]
 }
 return {sync,get all(){return all},get pieces(){return pieces},
  pick(ray,limit,hits,scene,context,activate){
   for(const o of all){
    const bias=o.special==='piece'?.33:o.shade?.32:o.special==='prop'?.17:o.special==='link'?-.16:o.special==='surface'?-.15:.08
    const pad=o.special==='piece'?.025:o.special==='prop'?.013:0
    const {x,y,z}=o,a=o.sx*.5+pad,b=o.sy*.5+pad,c=o.sz*.5+pad
    box.min.set(x-a,y-b,z-c);box.max.set(x+a,y+b,z+c)
    if(!ray.ray.intersectBox(box,point))continue
    const distance=point.distanceTo(ray.ray.origin)
    if(distance<.095||distance>min(16,limit+.52))continue
    if(activate&&o.prop?.plant&&!scene.pickPlant(o.prop.id,ray)){
     // A plant proxy encloses the empty air between the leaves as well.
     // A drawer visible through a gap must win the click.
     for(let i=hits.length-1;i>=0;i--)if(hits[i].o.kind==='plant'&&hypot(hits[i].o.x-x,hits[i].o.z-z)<1)hits.splice(i,1)
     continue
    }
    const score=distance-bias
    const focus=o.special==='surface'?{...o,at:{x:point.x,z:point.z}}:o
    hits.push({o:focus,score})
   }
   // Broad activity ellipsoids should not hide the actual drawer, book,
   // fruit bowl or screen under the pointer. Keep the station as an option.
   if(hits.some(h=>h.o.special==='prop'||h.o.special==='piece')){
    for(const h of hits)if(['recycle','books','fruit','fridge','note'].includes(h.o.kind))h.score+=.7
   }
   if(activate){
    const exact=scene.chairs.pick(ray)
    if(exact&&exact.distance<limit+.58)hits.push({o:seats[exact.index],score:exact.distance-.22})
    if(hits.some(h=>h.o.shade)){
     for(let i=hits.length-1;i>=0;i--)if(hits[i].o.kind==='window'&&!hits[i].o.shade)hits.splice(i,1)
    }
   }
   if(!hits.length&&context){
    const o=architecture(ray,scene.model,limit)
    if(o)hits.push({o,score:limit})
   }
  }
 }
}
