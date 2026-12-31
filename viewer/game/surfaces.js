// One set of tabletop anchors shared by the renderer, picker and Durable Object.
// The y values include Blender's parent offsets. IDs are persisted in the room.
export const slots=[], surfaces=[]
function add(id,label,x,y,z,sx,sz,offsets){
 const surface={id,label,x,y,z,sx,sz,slots:[]}
 for(const [i,[dx,dz,yaw=0,name]] of offsets.entries()){
  const anchor={id:id+'-'+i,label:label+' · '+(name||i+1),x:x+dx,y,z:z+dz,yaw,surface:id}
  slots.push(anchor)
  surface.slots.push(anchor)
 }
 surfaces.push(surface)
}
for(const [i,x] of [2.95,6.95,10.98,15,2.94,6.95,10.98,15].entries()){
 const points=[]
 for(const side of [1,-1])for(const col of [-1,0,1]){
  // Bench 4 and 7 have a mug and a sketchbook. Leave space around
  // those at both presets and around the keyboard shelves on the lifts.
  const front=(i===3||i===6)&&side===1
  const [dx,dz]=front?[[-.55,.19],[-.098,.625],[.57,.558]][col+1]:[col*(i===3||i>=5?.586:.728),side*.555]
  points.push([dx,dz,side>0?0:Math.PI,(side>0?'A':'B')+(col+2)])
 }
 add('bench'+i,'Studio desk '+(i+1),x,.751,i<4?-10.24:-16.7,3.45,1.52,points)
}
for(const [i,x] of [2.45,8.12,13.41].entries())
 add('solo'+i,'Writing desk '+(i+1),x,.7465,-6.55,2.34,.78,[[-.84,.08],[.84,.08]])
// The huddle rooms visible through glass are outside the public walk grid.
add('lobby','Lobby table',48.16,.752,-11.837,.791,2.91,[[0,-.96],[0,0],[0,.96]])
add('welcome','Welcome desk',40.16,.8895,-10.46,1.89,.682,[[-.736,.05],[.754,.08]])
add('tea','Tea table',45.902,.337,-17.614,1.427,1.28,[[-.519,-.314],[.501,.331]])
add('island','Coffee island',23.48,.958,-10.91,3.28,1.14,[[-1.35,-.242],[-.764,-.245],[.087,-.266],[1.435,-.115]])
for(const [i,x] of [23.26,26.09].entries())add('dining'+i,i?'Maple table':'Banquet table',x,.768,-2.65,i?.938:1.016,i?3.68:4,[-1.45,-.59,.842,1.45].map((z,j)=>[j%2?.32:-.32,z]))
add('salon','Coffee table',30.37,.4175,-3.01,1.108,1.119,[[-.36,.34],[.36,-.34]])
add('side','Drinks table',28.622,.549,-4.526,.434,.434,[[0,-.154]])
export const slotById=new Map(slots.map(s=>[s.id,s]))
