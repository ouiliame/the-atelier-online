// One ray per context click. The architecture is baked into large batches,
// so use the same furniture and approach points as the simulation. Only
// handmade pieces need triangle tests, against their small tabletop batches.
import * as T from 'three'
import {spots,seats,conference,teaTable} from './floor.js'
import {places,byPlace} from './town.js'
import {surfaces} from './surfaces.js'
import {seatPlace,seatTarget} from './seating.js'
import {pickProps} from './pick-props.js'
import {herbAt} from './agent-day.js'

const targets=[]
function box(place,station,x,y,z,w,h,d,seat){
 const bounds=new T.Box3().setFromCenterAndSize(new T.Vector3(x,y,z),new T.Vector3(w,h,d))
 const hit=station?{place,station}:{place}
 if(seat!==undefined)hit.seat=String(seat)
 targets.push({bounds,hit})
}
// Station identifiers match world.actions[].object, not the verb or the
// floor marker. The last value is the reach from the walkable marker.
const fixtures={
 coffee:['kitchen','coffee',1.15,.73,.53,.57,.68],
 microwave:['kitchen','snacks',.68,.62,.47,.54,.723],
 toaster:['kitchen','snacks',1.06,.46,.31,.45,.947],
 dishwasher:['kitchen','sink',.48,.68,.83,.32,.48],
 recycle:['kitchen','sink',.52,1.5,.83,.19,.43],
 snacks:['kitchen','snacks',1.12,.68,.45,.52,.93],
 fruit:['kitchen','snacks',1.07,.44,.25,.44,1.01],
 sink:['kitchen','sink',1.05,1.02,.44,.65,.77],
 printer:['press','printer',1.17,.61,.84,.64,1],
 copier:['press','printer',.96,.51,.48,.51,.87],
 // Enclose the whiteboard's opaque foot so the sightline stops at its front.
 board:['press','board',1.17,1.06,1.37,.46,.73],
 projector:['salon','projector',1.13,.52,.48,.49,.602],
 sound:['music','speaker',1.09,.52,.28,.36,.75],
 tea:['tea','cushion',.11,.64,.24,.64,0]
}
for(const p of spots){
 if(!fixtures[p.kind])continue
 const [place,station,y,w,h,d,reach]=fixtures[p.kind]
 box(place,station,p.x+reach*Math.sin(p.yaw),y,p.z+reach*Math.cos(p.yaw),w,h,d)
}
const piano=byPlace.get('music').spots[0],easel=byPlace.get('art').spots[0]
box('music','piano',piano.x,.68,piano.z+.56,1.46,1.12,.47)
box('music','piano',piano.x,.31,piano.z,.69,.52,.47)
box('art','canvas',easel.x+.54*Math.sin(easel.yaw),1.05,easel.z+.54*Math.cos(easel.yaw),.88,1.65,.55)
box('press','printer',20.99,.7,-17.49,1.04,.22,2.56)
box('kitchen','coffee',22.76,1.10,-13.3,1.02,.41,.44)
box('kitchen','coffee',22.43,.89,-13.38,1.74,.075,.68)
box('kitchen','snacks',25.62,.89,-13.38,1.54,.075,.68)
box('salon','projector',33.43,2.3,-3.15,.19,1.9,3.35)
const {board,table}=conference
box('conference','agenda',board.x,board.y,board.z,1.96,1.2,.09)
box('conference','agenda',table.x,table.top-.045,table.z,table.width,.09,table.depth)
for(const p of byPlace.get('studio').spots){
 const herb=herbAt(p)
 box('studio','herb',herb.x,.86,herb.z,.16,.24,.16)
}
const tops={tea:['tea','teapot'],island:['kitchen','coffee'],salon:['salon','books'],side:['salon'],
 solo1:['art','canvas'],solo2:['music','speaker'],dining0:['table','book'],dining1:['table','book']}
for(const s of surfaces){
 const type=tops[s.id]||(/^bench|^solo/.test(s.id)?['studio','desk']:null)
 if(!type)continue
 const [place,station]=type
 box(place,station,s.x,s.y-.045,s.z,s.sx,.09,s.sz)
}
// The seat index is the public protocol id. Tea floor cushions have
// their own meditation activity and deliberately never enter this list.
const stations={studio:'desk',table:'notebook',salon:'books',conference:'agenda',
 kitchen:'coffee',tea:'cushion',entry:'landing'}
for(const [index,s] of seats.entries()){
 const place=seatPlace(String(index))
 if(!place)continue
 const stool=s.label==='Walnut stool',bench=s.label.endsWith('bench')
 const velvet=s.label==='Velvet sofa',window=s.label==='Window sofa'
 const width=stool?.49:bench?.64:velvet||window?.88:.59
 const back=bench?.54:stool?.68:.81
 const seat=seatTarget(String(index))?index:undefined
 box(place,stations[place],s.x,back/2+.15+(s.lift||0),s.z,window?.86:width,back,velvet?1.09:width,seat)
}

// A loose prop can carry both its own interaction and the activity of
// the work surface it rests on. Never mutate a cached pick description.
const floor=new T.Plane(new T.Vector3(0,1,0),0)
export function pickWorld({canvas,camera,visible,members,self,standing,carried,made,propsState={}},clientX,clientY){
 const {left,top,width,height}=canvas.getBoundingClientRect()
 const x=(clientX-left)/width,y=(clientY-top)/height
 if(!(x>=0&&x<=1&&y>=0&&y<=1))return null
 const cast=new T.Raycaster()
 cast.setFromCamera({x:x*2-1,y:1-y*2},camera)
 const {ray}=cast,point=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
 let best=null,limit=30
 function consider(hit,distance){
  if(distance<camera.near||distance>=limit||!visible(point))return
  limit=distance;best=hit
 }
 pickProps(ray,propsState,point,consider)
 const prop=best,propDistance=limit
 for(const {hit,bounds} of targets)if(ray.intersectBox(bounds,point))consider(hit,point.distanceTo(ray.origin))

 // A broad station box may protrude in front of its own controls.
 // Preserve a coffee carafe or bin in the same spot, but never reach
 // through the seat or a worktop to an unrelated object behind it.
 if(prop&&prop!==best&&!best.seat&&best.place===prop.place&&propDistance-limit<.12){
  best={...prop,station:prop.station||best.station}
 }

 // Bone capsules follow the actual gesture and seat height. A few pixels
 // of padding at a distance are more forgiving than hitting a finger mesh.
 const scale=7/(height*camera.projectionMatrix.elements[5])
 for(const [id,g] of members){
  if(id===self||!g.root.visible)continue
  const r=g.actor.tagRig,hit={agent:id,place:g.p.place}
  const pad=Math.min(.068,ray.origin.distanceTo(g.root.position)*scale)
  function part(start,end,radius){
   a.setFromMatrixPosition(start.matrixWorld)
   if(end)b.setFromMatrixPosition(end.matrixWorld)
   else b.copy(a).y-=g.pose==='sit'||g.pose==='work'||g.pose==='meditate'?.46:.83
   const gap=ray.distanceSqToSegment(a,b,point),sq=(radius+pad)**2
   if(gap<=sq)consider(hit,point.distanceTo(ray.origin)-Math.sqrt(sq-gap))
  }
  if(g.p.human){part(r.skull,null,.258);continue}
  part(r.hips,r.ribs,.198)
  part(r.neck,r.skull,.15)
  for(const m of r.limbs){
   part(m.upper,m.fore,.083);part(m.fore,m.hand,.076)
   part(m.leg,m.shin,.111);part(m.shin,m.foot,.085);part(m.foot,m.toe,.075)
  }
  if(g.book?.visible){
   const found=cast.intersectObject(g.book)[0]
   if(found){
    point.copy(found.point)
    consider({place:g.p.place,station:g.p.place==='studio'?'desk':'notebook'},found.distance)
   }
  }
 }
 // Carried pieces are unbatched children of their holder, even while
 // walking. Do not raycast clothing or the face mesh along with them.
 for(const o of carried){
  const g=members.get(o.where.who)
  if(!g?.root.visible||g.p.id===self)continue
  const group=g.root.children.find(c=>c.visible&&c.name===o.name&&c.children.some(m=>m.geometry?.attributes.kind||m.geometry?.attributes.tint))
  const h=group&&cast.intersectObject(group)[0]
  if(!h)continue
  point.copy(h.point)
  consider({object:o.id,place:g.p.place},h.distance-.036)
 }
 if(standing.length&&made){
  cast.far=limit+.04
  for(const h of cast.intersectObject(made)){
   // Negative tint marks a baked contact shadow, not the object.
   const tint=h.object.geometry.attributes.tint
   if(tint&&tint.getX(h.face.a)<0)continue
   point.copy(h.point)
   let anchor,dist=Infinity
   for(const o of standing){
    if(h.object.parent.name!=='Made things · '+o.place)continue
    const d=(o.x-point.x)**2+(o.z-point.z)**2
    if(d<dist){dist=d;anchor=o}
   }
   if(anchor)consider({object:anchor.id,place:anchor.place},h.distance-.036)
  }
 }
 if(best?.prop&&!best.station){
  // Offer only activities that make sense for this specific object.
  const id=best.prop
  const station=/^(pump|plates|pitcher|pottery|glass)/.test(id)?'sink':
   /^(bouquet|lantern)/.test(id)?'book':/^(paper|pencils|notepads)/.test(id)?'board':
   /^(votive|candle)/.test(id)?'cushion':/^(bench.*-(keys|mouse|book)|spiral)/.test(id)?'desk':null
  if(station)return {...best,station}
 }
 if(best)return best
 if(!ray.intersectPlane(floor,point)||point.distanceTo(ray.origin)>30||!visible(point))return null
 // The rug around the tea service is itself an invitation to sit.
 if(Math.hypot(point.x-teaTable.x,point.z-teaTable.z)<2.26)return {place:'tea',station:'cushion'}
 // Bare floor near an activity still offers a destination. Leave open
 // corridors alone so the caller can keep its normal walking behaviour.
 let distance=1.35
 for(const p of places)for(const s of p.spots){
  const d=Math.hypot(point.x-s.x,point.z-s.z)
  if(d<distance){distance=d;best={place:p.id}}
 }
 return best
}
