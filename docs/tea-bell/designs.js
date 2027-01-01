// All dimensions are centimeters. Keep the same silhouette as it travels
// from the easel to the sound workshop. No special assets at the server.
import {readSpec,tone} from '../../play/objects.js'
export const designs=['celadon','oxblood','ink'].map((material,i)=>{
 const scale=[.78,.92,1.11][i],r=8*scale
 const result=readSpec({
  name:'The morning bell',purpose:'Ring once when everyone can open their eyes for tea.',use:'chime',
  parts:[
   {shape:'cylinder',material:'walnut',r:5.9,h:1.2,round:.34},
   {shape:'ring',material:'brass',r:5.88,thick:.115,at:[0,.56,0]},
   {shape:'ring',material:'velvet',r:3.72*scale,thick:1.54,at:[0,1.62,0]},
   {shape:'lathe',material,profile:[[3.72,0],[4.75,.55],[6.82,2.36],[7.95,5.48],[8,7.45],[7.92,8.18]].map(([x,y])=>[x*scale,y*scale]),wall:.37,at:[0,2.36,0]},
   {shape:'ring',material:'brass',r:r*.982,thick:.36,at:[0,2.36+8.16*scale,0]}
  ]
 })
 if(result.problems)throw Error(result.problems.join(' · '))
 return {...result,hz:tone(result.facts)}
})

// The unadorned bowl has no use yet. Each workshop option is a separate,
// valid version so changing its size never edits someone else's object.
const raw=readSpec({name:'Luna’s bowl',purpose:'Find a quiet way to end our morning sit.',parts:[designs[0].spec.parts[3]]})
if(raw.problems)throw Error(raw.problems.join(' · '))
export const bowl=raw
