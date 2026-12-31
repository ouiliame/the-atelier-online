// One state format on the Worker and the client. The authoritative table
// contains overrides only. Never take a home position from a subsequent
// snapshot, including after a room reset or reconnect.
import {seats,footprint,spawns,duelPads,spots,relocateChair,fixedFloorClear} from './floor.js'

const {sin,cos,abs,hypot,PI}=Math
export const chairIndices=Object.freeze(footprint.filter(o=>o.seat!==undefined).map(o=>o.seat))
export const chairHomes=Object.freeze(Object.fromEntries(chairIndices.map(i=>{
 const {x,z,yaw}=seats[i]
 return [i,Object.freeze({x,z,yaw})]
})))
const known=i=>Number.isInteger(i)&&Object.hasOwn(chairHomes,i)
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.yaw)
const radius=i=>seats[i].label==='Dining chair'?.303:.369
const at=(i,state)=>state===undefined?seats[i]:state?.[i]||chairHomes[i]
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)
const aligned=(p,h)=>cos(p.yaw-h.yaw)>.988
const access=[...spawns,...duelPads,...spots.map(o=>o.anchor||o),{x:13.62,z:-4.18}]

export function chairAtDesk(index,chairs){
 if(!known(index)||!seats[index].label.endsWith('desk'))return false
 const p=at(index,chairs),h=chairHomes[index]
 return distance(p,h)<.13&&aligned(p,h)
}

export function applyChairs(chairs={}){
 let changed=false
 for(const i of chairIndices){
  const p=chairs?.[i]
  if(relocateChair(i,finite(p)?p:chairHomes[i]))changed=true
 }
 return changed
}

export function validateChair(index,p,chairs={}){
 if(!known(index))return 'Choose a desk or dining chair.'
 if(!finite(p))return 'Choose a spot on the floor.'
 const h=chairHomes[index],r=radius(index)
 const dx=p.x-h.x,dz=p.z-h.z
 const back=-sin(h.yaw)*dx-cos(h.yaw)*dz
 // The factory positions deliberately tuck the seat pan under its desk.
 // Admit that narrow approach only while the backrest faces out.
 const tucked=back>=-.001&&back<.36&&abs(dx*cos(h.yaw)-dz*sin(h.yaw))<.1&&aligned(p,h)
 for(const i of chairIndices){
  if(i!==index&&distance(p,at(i,chairs))<r+radius(i))return 'Leave a little space between chairs.'
 }
 if(!fixedFloorClear(index,p.x,p.z,r,tucked))return 'Leave room around the walls and furniture.'
 if(access.some(o=>distance(p,o)<r+.29))return 'Keep the entrances and activity spots clear.'
 if(p.x>duelPads[0].x-.84&&p.x<duelPads[1].x+.84&&abs(p.z-duelPads[0].z)<.91)
  return 'Keep the fencing strip clear.'
 return ''
}

function place(index,chairs,turn,pull){
 if(!known(index))return null
 const p=at(index,chairs),h=chairHomes[index]
 const yaw=Math.atan2(sin(p.yaw+turn),cos(p.yaw+turn))
 const heading=distance(p,h)<.12?h.yaw:p.yaw
 for(const d of pull?[.61,.52,.43,.34,.25]:[0,.46,.39,.31,.57]){
  const q={x:p.x-sin(heading)*d,z:p.z-cos(heading)*d,yaw}
  if(!validateChair(index,q,chairs))return q
 }
 return null
}
export const pullChair=(i,state={})=>place(i,state,0,true)
export const turnChair=(i,state={},angle=PI/2)=>place(i,state,angle,false)
