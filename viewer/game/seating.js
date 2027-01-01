// A seat ID is a stable floor index, never coordinates supplied by a client.
// Tea has its own guided practice and is deliberately absent from sit().
import {seats,clear} from './floor.js'

const places={
 'Studio desk':'studio','Writing desk':'studio','Dining chair':'table','Maple bench':'table',
 'Velvet sofa':'salon','Window sofa':'salon','Leather chair':'salon','Walnut stool':'kitchen',
 'Entry bench':'entry','Conference chair':'conference','Tea lounge':'tea'
}
export const seatPlace=id=>places[seats[id]?.label]
export function seatTarget(id){
 if(typeof id!=='string'||!/^(0|[1-9]\d{0,3})$/.test(id)||!seatPlace(id)||seatPlace(id)==='tea')return
 const {x,z,yaw,label}=seats[id]
 // Enter sofas from the front and desks from the aisle behind the chair.
 // The end of the maple bench beside the palm needs a diagonal approach.
 const angle=yaw+(/sofa|Leather chair/.test(label)?0:Math.PI)
 for(const d of [.62,.7,.8])for(const delta of [0,.75,-.75]){
  const door={x:x+d*Math.sin(angle+delta),z:z+d*Math.cos(angle+delta)}
  if(clear(door.x,door.z,.27))return {x,z,yaw,door}
 }
}
