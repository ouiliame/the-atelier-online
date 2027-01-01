// The exact same authored geometry and discrete states drive picking,
// validation and drawing. A room holds at most one small row per fixture.
import {props,propAt,placeProp} from './props.js'
export const furnishings=new Map(props.map(p=>[p.id,p]))
const initial={'bench4-book':15.43,'bench4-cup':15.39}
export const home=p=>({x:initial[p.id]??p.x,y:p.y,z:p.z,yaw:0,on:false,open:false,rev:0})
export const pose=(p,states)=>({...home(p),...states?.[p.id]})
export const reachable=(from,to)=>from&&Math.hypot(from.x-to.x,from.z-to.z)<=3.25
export const shifted=(p,s)=>s.x!==home(p).x||s.z!==p.z||s.y!==p.y
export const changed=(p,s)=>shifted(p,s)||s.on||s.open||!!s.yaw
export function choices(p,s){
 const labels={open:s.open?'Close':'Open',move:shifted(p,s)?'Put back':p.to?.[2]&&p.y-p.to[2]>.2?'Set out':'Move',
  switch:p.flame?(s.on?'Blow out':'Light'):(s.on?'Switch off':'Switch on'),turn:'Rotate',reset:'Restore'}
 return p.actions.filter(a=>a!=='reset'||changed(p,s)).map(op=>({op,label:labels[op]}))
}
function overlap(a,b){
 return Math.abs(a.y-b.y)<(a.sy+b.sy)*.44&&Math.abs(a.x-b.x)<.41*(a.sx+b.sx)&&Math.abs(a.z-b.z)<.41*(a.sz+b.sz)
}
export function changeProp(states,from,{prop,op,rev}){
 const p=furnishings.get(prop)
 if(!p||!p.actions.includes(op))return {error:'Choose an interaction on the object.'}
 const s=pose(p,states)
 if(op==='reset'&&!changed(p,s))return {error:'Already in place.'}
 if(s.rev!==rev)return {error:'Someone moved it. Select it again.'}
 if(!reachable(from,propAt(p,s)))return {error:'Walk closer to the '+p.label.toLowerCase()+'.'}
 const dest=op==='move'?shifted(p,s)?home(p):placeProp(p,s):null
 const next={...s}
 if(op==='move'){
  if(!dest||Math.hypot(s.x-dest.x,s.z-dest.z)>6)return {error:'Too far to move.'}
  next.x=dest.x;next.y=dest.y;next.z=dest.z
 }else if(op==='turn')next.yaw=(s.yaw+Math.PI/4)%(Math.PI*2)
 else if(op==='open')next.open=!s.open
 else if(op==='switch')next.on=!s.on
 else if(op==='reset')Object.assign(next,home(p))
 if(op==='move'||op==='turn'||op==='reset'){
  const after=propAt(p,next),before=propAt(p,home(p))
  for(const other of props){
   if(other===p)continue
   const there=propAt(other,pose(other,states))
   if(overlap(after,there)&&!overlap(before,propAt(other,home(other))))return {error:'Something is in the way.'}
  }
 }
 next.rev=s.rev+1
 states[prop]=next
 return {ok:true,prop,rev:next.rev}
}
