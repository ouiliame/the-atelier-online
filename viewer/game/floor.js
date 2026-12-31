// Shared by the authoritative simulation and local prediction. Layout helpers
// take X,Y in metres from Plan.svg. The public API is Y-up, with Z = −plan Y.
// Yaw zero faces +Z. Positive yaw turns toward +X.
const {sin,cos,abs,max,min,hypot,PI}=Math
const width=49, depth=20.45, cell=2, margin=1
const cols=Math.ceil(width/cell), rows=Math.ceil(depth/cell)
const bins=Array.from({length:cols*rows},()=>[]), all=[]
const ix=x=>min(cols-1,max(0,Math.floor(x/cell)))
const iz=z=>min(rows-1,max(0,Math.floor(-z/cell)))
const nearby=(x,z,r)=>r>margin?all:bins[ix(x)+cols*iz(z)]

export let floorRevision=0
const mobileSeats=new Map()

function box(x,y,w,d,a=0,r=0){
  const c=cos(a),s=sin(a),u=w/2,v=d/2
  const shape={x,z:-y,c,s,u,v,r}
  all.push(shape)
  binShape(shape,true)
  return shape
}
function binShape(shape,insert){
  const {x,z,c,s,u,v,r}=shape,y=-z
  // Include an entire avatar radius so each test needs only one cell.
  const dx=abs(c)*u+abs(s)*v+r+margin,dz=abs(c)*v+abs(s)*u+r+margin
  for(let j=iz(-y+dz);j<=iz(-y-dz);j++)
    for(let i=ix(x-dx);i<=ix(x+dx);i++){
      const bucket=bins[i+cols*j]
      if(insert)bucket.push(shape)
      else bucket.splice(bucket.indexOf(shape),1)
    }
}
const disc=(x,y,r)=>box(x,y,0,0,0,r)
const bounds=(x1,y1,x2,y2)=>box((x1+x2)/2,(y1+y2)/2,x2-x1,y2-y1)

// The west glazed room has the first door in shell.py. The oak leaf
// slides clear of the opening, along the OUTSIDE of the glass. The other
// glazed rooms and the service core keep their closed-door colliders.
export const conference={
  door:{x:3.82,z:-3.16,width:.88,dx:-1.02,dz:-.19},
  table:{x:2.31,z:-1.57,width:2.525,depth:.976,top:.7955},
  tuck:.103,
  board:{x:2.31,z:-.104,y:1.926}
}
{
  const {door,table}=conference
  bounds(4.44,0,20.12,3.24)
  bounds(0,0,4.44,.102)
  bounds(0,3.08,door.x-door.width/2,3.24).partition=true
  bounds(door.x+door.width/2,3.08,4.44,3.24).partition=true
  box(door.x+door.dx,-door.z-door.dz,door.width,.07).partition=true
  box(table.x,-table.z,table.width,table.depth)
  box(.13,2.32,.26,.9)
}
bounds(21.55,13.73,27.10,depth)
bounds(27.03,9.17,30.77,13.73)
// Extend the angled partition inwards to the opposite corner. Its depth
// is the altitude of the triangle formed by the two straight partitions.
const angle=Math.atan2(2.21,2.07),edge=hypot(2.07,2.21),inset=2.21*2.07/edge/2
box(31.805-sin(angle)*inset,10.345+cos(angle)*inset,edge+.14,2*inset+.16,angle)
bounds(30.77,11.45,32.92,depth)
bounds(27.1,13.73,30.77,depth)
bounds(34.28,13.94,36.95,depth)
bounds(33.57,0,36.7,7.42)
bounds(33.41,1.29,33.58,5.01)
bounds(36.54,0,43.63,9.65)
bounds(43.55,0,width,4.77)
bounds(46.09,4.69,width,9.62)
for(const x of [5.12,10.65,16.2,21.63,27.22,32.86,38.35,43.86]){
  box(x,7,.66,.66)
  if(x<21||x>28){
    box(x,13.53,.65,.65)
    box(x,20.28,.57,.34)
  }
}
for(const x of [22.77,27.22,32.86])box(x,.17,.57,.34)
for(const y of [7,13.53])for(const x of [.17,48.83])box(x,y,.34,.57)
for(const x of [20.84,24.65,30.21])box(x,.13,.9,.26)
for(const y of [18.84,17,15.17,12.3,10.45,8.61,5.96,4.14])box(.13,y,.26,.9)
for(const y of [9.95,11.86,14.49,16.4,18.37])box(48.87,y,.26,.9)

// Bench origins and gas-spring pivots from details.py, studio.py and desks.js.
// Keep the chair positions for people separate from the clear standing points.
export const seats=[]
function sit(x,y,yaw,label,body,desk){
  const index=seats.length
  seats.push({x,z:-y,yaw,label})
  if(body){
    body.seat=index;body.yaw=yaw
    mobileSeats.set(index,{body,desk})
  }
}

// Keep object identity for click destinations, occupied seats and the map.
// Re-index only the affected discs when the authoritative layout changes.
export function relocateChair(index,{x,z,yaw}){
  const seat=seats[index],{body}=mobileSeats.get(index)
  if(x===seat.x&&z===seat.z&&yaw===seat.yaw)return false
  binShape(body,false)
  body.x=seat.x=x;body.z=seat.z=z;body.yaw=seat.yaw=yaw
  binShape(body,true)
  floorRevision++
  return true
}

export function fixedFloorClear(index,x,z,r,tucked){
  const desk=tucked&&mobileSeats.get(index)?.desk
  if(x<r||x>width-r||z>-r||z<r-depth)return false
  for(const o of nearby(x,z,r))
    if(o.seat===undefined&&o!==desk&&hit(o,x,z,r))return false
  return true
}
const occupied=new Set([10,15,22,23,35,30,42,53,52,72]) // life.js, bench*10+slot
for(const [index,x] of [2.95,6.95,10.98,15,2.94,6.95,10.98,15].entries()){
  const i=index+1,y=i<=4?10.24:16.7
  const desk=box(x,y,3.45,1.52)
  for(let j=0;j<6;j++){
    const side=j<3?-1:1
    const reach=(i===4||i===7)&&j===2
    const px=x+(j%3-1)*1.15,py=y+side*(reach ? .968 : .924)
    const body=disc(px,py,.31)
    if(!occupied.has(10*i+j))sit(px,py,side<0?PI:0,'Studio desk',body,desk)
  }
}
for(const x of [2.45,8.12,13.41]){
  const desk=box(x,6.55,2.34,.78)
  for(const s of [-1,1]){
    const px=x+s*.555
    sit(px,7.187,0,'Writing desk',disc(px,7.187,.31),desk)
  }
}
box(18.28,18.916,1.05,.39,.051)
box(17.34,19.44,1.05,.39,.051)
// The machines and their stationary operators, from machines.js.
box(13.62,3.62,1.45,.46)
box(13.62,4.18,.69,.47)
box(8.88,4.37,.85,.49,-.57)
disc(9.17,4.82,.28)
disc(20.27,16.61,.28)
bounds(20.47,16.21,21.55,18.77)
bounds(20.69,18.8,21.55,19.49)
bounds(20.83,15.16,21.55,15.86)

// Kitchen rotated −π/2 around the window corner (21.55, 13.73).
bounds(21.55,13.04,26.44,13.73)
bounds(26.41,11.59,27.1,13.73)
bounds(26.19,9.33,27.1,11.59)
box(23.48,10.91,3.28,1.14)
// decor.js replaces the three original stools with six walnut seats.
for(let i=0;i<6;i++)disc(23.48+(i-2.5)*.514,10.181-.013*sin(i*5),.285)
const pots=[
  [28.14,.69,-.73,'Salon ficus'],[21.16,2.59,0,'Dining palm'],
  [19.378,7.075,0,'Parlour palm'],[20.96,12.93,PI,'Kitchen ficus'],
  [15.66,13.42,PI,'Studio ficus'],[32.32,7.56,PI/2,'Hall ficus'],
  [43.6,19.95,PI/2,'Lounge palm'],[47.7,19.95,-PI*.64,'Corner palm'],
  [48.37,17.23,PI/2,'Tea room palm'],[44.02,10.18,PI/2,'Lobby ficus'],
  [35.93,9.17,PI/2,'Meeting room ficus'],[.82,17.54,0,'Window palm'],
  [28.39,6.317,PI/2,'Dragon tree']
]
for(const [x,y] of pots)disc(x,y,.27)

// Dining, projector and lounge. Cushion axes reflect the salon's half turn.
const diningTable=box(23.26,2.65,1.02,4)
for(const side of [-1,1]){
  for(const [index,q] of [-1.168,-.395,.385,1.153].entries()){
    const n=index+1+(side===1?4:0)
    const x=23.26-side*(.641+.024*sin(n)),y=2.65-q
    sit(x,y,side*PI/2+.047*sin(n),'Dining chair',disc(x,y,.277),diningTable)
  }
}
box(26.09,2.65,1.83,3.68)
box(21.62,2.195,.24,1.26)
disc(27.52,1.258,.225)
box(28.39,3.02,.92,2.18)
box(30.39,.85,1.73,.97,-.03)
for(const s of [-1,1]){
  sit(28.496,3.02+s*.466,PI/2,'Velvet sofa')
  sit(30.39+s*.37,.942-s*.011,PI-.03,'Window sofa')
}
box(31.884,4.684,.81,.8,133*PI/180)
box(31.94,1.382,.81,.8,41*PI/180)
box(30.37,3.01,1.11,1.12)
disc(28.622,4.526,.218)
disc(31.93,.552,.18)
box(32.598,.32,.63,.36,.082)

// Events and tea. Flat floor cushions can be stepped over.
for(const [x,y] of [[38.28,10.79],[41.14,11.37],[44.68,10.84],[34.99,11.04]])disc(x,y,.43)
box(40.16,10.46,1.89,.69)
box(39.41,15.81,2.22,.51)
box(48.16,11.837,.791,2.91)
box(47.14,11.836,.45,2.1)
export const teaTable={x:45.902,z:-17.614}
const teaYaw=(x,z)=>Math.atan2(teaTable.x-x,teaTable.z-z)
box(teaTable.x,-teaTable.z,1.427,1.28)
// The lounge entrance uses fixed clear points in the same public studio.
export const teaDoors=[[45.49,-12.56],[46.36,-12.77],[45.37,-13.65],[46.44,-13.74]]
 .map(([x,z])=>({x,z,yaw:teaYaw(x,z)}))
box(45.447,20.10,1.76,.48)
for(const [x,y,a] of [[43.608,18.927,.681],[47.495,19.104,-.627]]){
  box(x,y,.75,.72,a)
  sit(x+.062*sin(a),y-.062*cos(a),a,'Tea lounge')
}
// Both the server and the local experience identify tea seats the same
// way. A floor meditation gesture away from the lounge has no seat.
export const isTeaSeat=index=>index==='tea'||seats[index]?.label==='Tea lounge'
disc(44.377,16.122,.55)
disc(47.441,16.21,.55)
for(const [x,y] of [[38.87,20.017],[34.67,20.03],[46.61,20.11],[48.47,18.13]])disc(x,y,.185)

// Keep the existing seat indices stable. Both fixed leather chairs face
// the centre of the salon coffee table.
for(const [x,y] of [[31.884,4.684],[31.94,1.382]])
  sit(x,y,Math.atan2(30.37-x,y-3.01),'Leather chair')

export const duelPads=[{x:17.63,z:-9.35,yaw:PI/2},{x:19.33,z:-9.35,yaw:-PI/2}]
// Approach coordinates rather than the object centres, so a player can
// stand at the prompt facing the actual controls, screen or plant.
// Floor cushions use the local positions of src/tea.py in the lounge frame.
// Keep the original tea destination at index 7 for existing clients.
function cushion(u,v){
 const x=42.75+u,z=-14.95-v
 return {kind:'tea',label:'Tea cushion',x,z,yaw:teaYaw(x,z)}
}
export const spots=[
  {kind:'sword',label:'Sword practice',x:18.48,z:-10.48,yaw:0},
  {kind:'plant',label:'Parlour palm',x:19.38,z:-7.77,yaw:0},
  {kind:'coffee',label:'Coffee',x:21.98,z:-12.63,yaw:PI},
  {kind:'snacks',label:'Vegan snacks',x:25.39,z:-12.58,yaw:2.584},
  {kind:'printer',label:'3D printer',x:20.09,z:-16.02,yaw:2.08},
  {kind:'piano',label:'Piano',x:14.32,z:-4.35,yaw:-.44},
  {kind:'easel',label:'Easel',x:8.59,z:-5.16,yaw:.39},
  cushion(3.6,1.396),
  {kind:'salon',label:'Dance floor',x:31.67,z:-3.13,yaw:PI/2},
]
// The first nine indices are part of the room protocol. Add new locations
// after those. Use the object normal for a consistent reach at every fixture.
// The projection stand and mobile boards are angled relative to the walls.
function station(kind,label,x,y,yaw,distance,reach){
  const stand=d=>({x:x-d*sin(yaw),z:-y-d*cos(yaw),yaw})
  const spot={kind,label,...stand(distance)}
  if(reach)spot.anchor=stand(reach)
  spots.push(spot)
}
station('projector','Presentation laptop',27.52,1.258,-1.09,.602,.445)
station('books','Art books',30.2,3.094,PI,1.10)
station('board','Whiteboard',18.28,18.916,.051-PI,.73,.498)
station('note','Spiral notebook',16.46,9.913,-PI/2,.71,.58)
station('sound','Sequencer',12.93,3.69,0,.75,.43)
station('copier','Office printer',20.856,17.35,PI/2,.87,.62)
station('taps','Twin taps',21.14,15.37,PI/2,.72)
station('sink','Kitchen sink',23.96,13.37,PI,.77)
station('dishwasher','Dishwasher',24.735,13.08,2.89,.48)
station('microwave','Microwave',26.41,12.43,2.32,.723,.51)
station('toaster','Toaster',26.74,13.373,2.31,.947)
station('fridge','Refrigerator',26.21,10.9,PI/2,.47)
station('fridge','Drinks cooler',26.25,9.76,PI/2,.47)
station('fruit','Fruit bowl',24.314,10.825,0,1.01)
station('recycle','Recycling bins',23.085,11.464,0,.43)
station('welcome','Welcome desk',39.98,10.46,0,.78)
station('bar','Cocktail table',41.14,11.37,0,.84)
station('bar','Lobby table',38.28,10.79,0,.84)
station('bar','Hall table',34.99,11.04,PI,.84)
station('bar','Velvet table',44.68,10.84,-PI/2,.84)

// Wall switches and free-standing lamps are both controls for the room.
for(const [x,y,yaw,name,d=.55] of [
  [18.49,3.23,0,'Studio dimmer'],[27.39,9.17,PI,'Kitchen lights'],
  [29.08,9.17,PI,'Salon lights'],[32.91,11.75,-PI/2,'Hall dimmer'],
  [31.93,.552,-PI/3,'Reading lamp',.71],[38.87,20.017,PI,'Floor lamp'],
  [46.61,20.11,PI,'Console lamp'],[48.47,18.13,PI/2,'Tea lamp']
])station('lamp',name,x,y,yaw,d)
for(const [x,y,yaw,name] of [
  [0,12.3,-PI/2,'Studio window'],[0,5.96,-PI/2,'West window'],
  [0,18.94,-PI/2,'Northwest window'],[20.84,0,0,'Dining window'],
  [49,14.49,PI/2,'East window'],[49,9.95,PI/2,'Lobby window']
])station('window',name,x,y,yaw,.83)
// Sonos units are overhead. Their listening positions stay on the room side
// of the same wall or column as the speaker bank in spatial.js.
for(const [x,y,yaw,name,d=.85] of [
  [5.12,13.244,PI,'Studio'],[10.65,6.714,PI,'Desks'],
  [15.27,3.2275,0,'Piano'],[18.47,20.45,PI,'Workshop'],
  [27.22,7.286,0,'Commons',.67],[28.96,0,-.26,'Salon',.76],
  [38.35,13.816,0,'Events'],[45.91,20.45,PI,'Lounge',1.07]
])station('speaker','Sonos · '+name,x,y,yaw,d)
for(const [x,y,yaw,label] of pots){
  if(label!==spots[1].label)station('plant',label,x,y,yaw,.695)
}

for(const [u,v] of [[1.607,2.32],[1.504,3.097],[2.013,3.893],[2.773,3.841],
 [3.529,3.822],[4.661,3.275],[4.71,2.386],[2.703,1.168]])spots.push(cushion(u,v))

station('board','Whiteboard 2',17.34,19.44,.051-PI,.73,.498)

// Seat numbers are part of the network protocol, so add new perches last.
// Bar stools have a 0.66 m saddle, 20 cm above the other chair cushions.
for(let i=0;i<6;i++){
 sit(23.48+(i-2.5)*.514,10.181-.013*sin(i*5),PI,'Walnut stool')
 seats.at(-1).lift=.2
}
for(const side of [-1,1])for(const dz of [-1.4,-.47,.47,1.4])
 sit(26.09+.714*side,2.65+dz,-side*PI/2,'Maple bench')
for(const dz of [-.69,0,.69])sit(47.14,11.836+dz,PI/2,'Entry bench')

// The four executive chairs in rooms.js are pushed under the oak table
// far enough to leave a continuous walking aisle behind both rows.
for(const side of [-1,1])for(const end of [-1,1]){
 const x=conference.table.x+end*.596,y=-conference.table.z+side*(.763-conference.tuck)
 const yaw=(side<0?PI:0)+.119*end*side
 sit(x,y,yaw,'Conference chair')
 seats.at(-1).lift=.045
 disc(x,y,.263).yaw=yaw
}

export const verbs={
  sword:'Practice fencing',plant:'Water the plant',coffee:'Brew coffee',snacks:'Grab a snack',
  printer:'Print a vase',piano:'Play piano',easel:'Paint the coast',tea:'Sit for guided meditation',
  salon:'Dance',projector:'Next slide',books:'Read a book',board:'Draw on the board',
  note:'Sketch a page',sound:'Mix a track',copier:'Print a poster',taps:'Pour a drink',
  sink:'Wash up',dishwasher:'Load dishwasher',microwave:'Warm up lunch',
  toaster:'Make toast',fridge:'Get a cold drink',fruit:'Take an orange',recycle:'Sort recycling',
  welcome:'Host a party',bar:'Raise a toast',lamp:'Change lighting',window:'Change weather',
  speaker:'Change track'
}

export const spawns=[
  [19.35,-11.35,.74],[18.28,-11.54,1.20],[20.54,-10.91,.39],
  [17.84,-10.46,.24],[19.72,-10.25,.55],[20.75,-9.5,.14],
  [18.13,-8.33,1.54],[20.45,-8.33,1.18],[17.26,-7.75,1.37],
  [18.1,-12.63,.62],[19.34,-12.54,.66],[20.38,-12.08,.43],
].map(([x,z,yaw])=>({x,z,yaw}))

// Closest point on an oriented box. A point-sized box with a nonzero
// rounding radius also handles columns of round furniture, pots and stools.
function hit(o,x,z,r,correction,startX,startZ){
  const dx=x-o.x,dz=z-o.z,R=r+o.r
  const a=dx*o.c-dz*o.s,b=dx*o.s+dz*o.c
  const u=abs(a)-o.u,v=abs(b)-o.v
  if(u>R||v>R)return false
  if(max(0,u)**2+max(0,v)**2>R*R)return false
  if(!correction)return true
  // The previous point was clear. Its nearest feature gives a separating
  // tangent plane. Resolving against this plane preserves the tangential
  // velocity and cannot add speed around the curved edge of a column.
  const sx=startX-o.x,sz=startZ-o.z
  const m=sx*o.c-sz*o.s,n=sx*o.s+sz*o.c
  const p=m-min(o.u,max(-o.u,m)),q=n-min(o.v,max(-o.v,n))
  const distance=Math.sqrt(p*p+q*q)
  if(!distance)return true
  const gap=max(0,distance-R-1e-6)
  const k=max(0,((m-a)*p+(n-b)*q)/distance-gap)/distance
  correction.x+=(o.c*p+o.s*q)*k
  correction.z+=(o.c*q-o.s*p)*k
  return true
}

export function clear(x,z,r=.25){
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r)||!(r>=0&&x>=r&&x<=width-r&&z<=-r&&z>=r-depth))return false
  for(const o of nearby(x,z,r))if(hit(o,x,z,r))return false
  return true
}

export function move(x,z,dx,dz,r=.25){
  const out={x,z}
  // The server can receive arbitrary input. Bound work by one full diagonal
  // of the building and never accept a step from inside a wall.
  if(!clear(x,z,r)||!Number.isFinite(dx)||!Number.isFinite(dz))return out
  const length=hypot(dx,dz)
  if(!length||!Number.isFinite(length))return out
  const travel=min(length,54),steps=Math.ceil(travel/min(.15,max(.04,r*.6)))
  const sx=dx/length*(travel/steps),sz=dz/length*(travel/steps)
  for(let i=0;i<steps;i++){
    out.x=x+sx;out.z=z+sz
    // Remove just the inward component. At acute joints the second surface
    // may push us back into the first, so verify before committing a step.
    let moved=false
    for(let pass=0;pass<4;pass++){
      out.x=max(r,min(width-r,out.x))
      out.z=max(r-depth,min(-r,out.z))
      let contact=false
      for(const o of nearby(out.x,out.z,r))if(hit(o,out.x,out.z,r,out,x,z))contact=true
      if(!contact){moved=true;break}
    }
    if(!moved&&!clear(out.x,out.z,r))return {x,z}
    x=out.x;z=out.z
  }
  return out
}

// Read-only plan geometry for the minimap.
export const footprint=all
