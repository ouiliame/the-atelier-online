// The furnishings, collision map and walking paths are shared with the game.
// A seat or operator pivot is inside its reserved collider. Only the short
// stride between that pivot and its clear approach can leave the walk grid.
import {seats,spawns,spots,clear,conference} from './floor.js'
import {route} from './routes.js'
import {seatTarget} from './seating.js'

export const hearing=4, passBy=6, conversationRange=9
// The closed meeting room and the service core block speech. Chairs, tables
// and a slightly misplaced visitor on the edge of an area do not.
export function withinVoice(a,b,range){
 if(!a||!b||!(dist(a,b)<=range))return false
 const door=conference.door
 const inside=p=>p.x<door.x+door.width/2&&p.z>door.z
 if(inside(a)!==inside(b))return false
 const steps=Math.ceil(dist(a,b)*4)
 for(let i=1;i<steps;i++){
  const x=a.x+(b.x-a.x)*i/steps,z=a.z+(b.z-a.z)*i/steps
  if((x>21.55&&x<27.1&&z< -13.73)||(x>27.1&&x<32.92&&z< -11.45)||
    (x>27.03&&x<30.77&&z< -9.17)||(x>33.57&&x<36.7&&z> -7.42))return false
 }
 return true
}
export const circlePlace=p=>p?.gid&&p.trip?.chatPlace||p?.place
export const roamSpeed=2.35 // metres per second for human input and server checks
export const bakery={x:24.43,z:-11.22}
export function faceCounter(pos){
 pos.yaw=Math.atan2(bakery.x-pos.x,bakery.z-pos.z)
 return pos
}
const xy=({x,z})=>({x,z})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const offset=(s,d)=>({x:s.x+Math.sin(s.yaw)*d,z:s.z+Math.cos(s.yaw)*d})
const chair=(s,pose,door=xy(s))=>({...xy(s),yaw:s.yaw,pose,door})
const dining=seats.filter(s=>s.label==='Dining chair')
const desk=seats.filter(s=>s.label==='Studio desk'&&s.x>13&&s.z>-12)
const couch=seats.filter(s=>['Velvet sofa','Window sofa'].includes(s.label))
const boardroom=seats.filter(s=>s.label==='Conference chair')
const pillows=spots.filter(s=>s.kind==='tea')
const around=(a,indices,fn)=>indices.map(i=>fn(a[i]))
const stand=[[19.94,-16.09],[19.55,-17.1],[19.05,-15.53],[18.86,-17.77],[18.26,-16.5]]
const station=kind=>spots.find(s=>s.kind===kind)
const facing=(x,z,target)=>chair({x,z,yaw:Math.atan2(target.x-x,target.z-z)},'idle')
// These two pivots match the actual operators in machines.js. Enter the
// bench from behind, and step straight up to the canvas from the aisle.
const keys={x:13.62,z:-4.18,yaw:0},artist={x:9.17,z:-4.82,yaw:-.57}
const piano=offset(keys,.46),canvas=offset(artist,.48)
const coffee=station('coffee'),snacks=station('snacks')
// Move each end of the counter gathering a hand's breadth towards the
// other. Both fixtures stay in reach while everyone can hear each other.
const inset=(snacks.x-coffee.x-3.25+.08)/2
const kitchen=[
 facing(coffee.x+inset,coffee.z,offset(coffee,.68)),
 facing(snacks.x-inset,snacks.z,offset(snacks,.93)),
 chair(station('fruit'),'idle'),chair(station('sink'),'idle')
]
const music=[
 chair(keys,'sit',offset(keys,-.61)),chair(station('sound'),'idle'),
 facing(14.96,-4.24,piano),facing(12.41,-5.16,piano)
]
const art=[
 chair(artist,'idle',offset(artist,-.65)),facing(9.92,-4.69,canvas),
 facing(7.73,-5.66,canvas),facing(10.2,-5.69,canvas)
]
function place(id,label,spots,kind,title,prompts=[]){
 const x=spots.reduce((sum,s)=>sum+s.x,0)/spots.length
 const z=spots.reduce((sum,s)=>sum+s.z,0)/spots.length
 return {id,label,spots,kind,title,prompts,x,z,capacity:spots.length}
}
export const places=[
 place('entry','The landing',spawns.map(s=>chair(s,'idle')),null,'Find a gathering'),
 place('table','Long table',around(dining,[5,1,7,3,4,0,6,2],s=>chair(s,'work',{x:s.x<23?22.02:24.56,z:s.z})),
  'story','Write a tiny story',['Set a scene in San Francisco','Introduce a surprise','Write the last line']),
 place('studio','Studio desks',around(desk,[1,3,0,2,4],s=>chair(s,'work',offset(s,-.65))),
  'design','Design a prototype',['Describe a small everyday problem','Invent a tool that solves it','Give it a name and a first test']),
 place('salon','The salon',around(couch,[0,1,2],s=>chair(s,'sit',offset(s,.8))),
  'show','Plan a show & tell',['Choose a theme for the night','Describe the first demo','Plan something the audience can try']),
 place('tea','Tea lounge',around(pillows,[1,7,4,0,3,6,8],s=>chair(s,'meditate')),
  'blend','Blend a house tea',['Pick a tea base','Add one unexpected ingredient','Name the blend and say when to serve it']),
 place('press','Print bench',stand.map(([x,z])=>chair({x,z,yaw:Math.atan2(20.48-x,-16.75-z)},'idle')),
  'print','Make a print together',['Choose an object to print','Pick a colour and a material','Give it a finishing detail']),
 place('kitchen','Kitchen',kitchen,null,'Coffee and vegan snacks'),
 place('music','Piano',music,null,'Play together'),
 place('art','Easel',art,null,'Sketch at the easel'),
 place('conference','Conference room',around(boardroom,[0,3,1,2],s=>chair(s,'sit',{x:s.x,z:s.yaw>1?-.375:-2.792})),
  'plan','Make a plan',['What shall we do together?','Who will do what?','When and where do we start?'])
]
export const byPlace=new Map(places.map(p=>[p.id,p]))
const at=(id,i)=>byPlace.get(id)?.spots[i]
const stride=1.46
const lengths=new WeakMap()
function measure(path){
 let lengthsAt=lengths.get(path)
 if(!lengthsAt){
  lengthsAt=[0]
  for(let i=1;i<path.length;i++)lengthsAt.push(lengthsAt[i-1]+dist(path[i-1],path[i]))
  lengths.set(path,lengthsAt)
 }
 return lengthsAt
}
export function planTrip(p,place,slot,now){
 if(place===p.place&&!p.roam)return null
 return pathBetween(p,place,slot,now)
}
// Changing stations uses the same aisle, speed and final approach as a
// walk across the floor. The room checks occupancy before reserving a slot.
export function planShift(p,slot,now){
 if(p.roam)return pathBetween(p,p.place,slot,now)
 if(p.slot===slot)return null
 // At the counter a direct coffee-to-snack line cuts through the person
 // at the sink. Thread the aisle on the bisector of the two middle spots.
 if(p.place==='kitchen'&&Math.min(p.slot,slot)===0&&Math.max(p.slot,slot)===1){
  const [, ,fruit,sink]=kitchen
  const aisle=t=>({x:(fruit.x+sink.x)/2+t*(fruit.z-sink.z),z:(fruit.z+sink.z)/2-t*(fruit.x-sink.x)})
  const side=slot===1?.5:-.5
  return pathBetween(p,p.place,slot,now,[aisle(-side),aisle(side)])
 }
 return pathBetween(p,p.place,slot,now)
}
export function planSeat(p,target,now){
 return pathBetween(p,null,null,now,null,target)
}
function pathBetween(p,place,slot,now,via,b=at(place,slot)){
 const a=p.roam?{...xy(p.roam),door:p.roam}:at(p.place,p.slot)
 if(!a||!b||p.trip?.end>now)return null
 const steps=via?[...via,b.door]:dist(a.door,b.door)<1e-6?[b.door]:route(a.door,b.door)
 if(!steps.length||dist(steps.at(-1),b.door)>.005)return null
 const path=[xy(a)]
 for(const pt of [a.door,...steps,b])if(dist(path.at(-1),pt)>.0001)path.push(xy(pt))
 const end=now+Math.ceil(measure(path).at(-1)/stride*1000)
 return {from:p.place,slot:p.slot,start:now,end,path}
}
export function positionAt(p,now){
 const {trip:t}=p
 if(!t||t.end<=now){
  const selected=seats[p.doing?.seat??p.activity?.seat]
  if(selected)return {...xy(selected),yaw:selected.yaw,pose:'sit',walking:false}
  if(p.roam)return {...xy(p.roam),yaw:p.roam.yaw,pose:'idle',walking:false}
  const seat=at(p.place,p.slot)
  if(!seat)return null
  return {...xy(seat),yaw:seat.yaw,pose:seat.pose,walking:false}
 }
 const len=measure(t.path)
 const d=Math.max(0,(now-t.start)/(t.end-t.start))*len.at(-1)
 let i=1
 while(i<len.length-1&&len[i]<d)i++
 const a=t.path[i-1],b=t.path[i],u=(d-len[i-1])/(len[i]-len[i-1])
 return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,yaw:Math.atan2(b.x-a.x,b.z-a.z),pose:'walk',walking:true}
}
// Direct control can interrupt a route anywhere. The only non-walkable
// segments are the short approaches between a pivot and its own door.
// Never jump from a departing chair to a distant destination's entrance.
export function freeOrigin(p,now){
 const pos=positionAt(p,now)
 if(!pos)return null
 const {x,z,yaw}=pos
 if(clear(x,z))return {x,z,yaw}
 const trip=p.trip
 const seats=[seatTarget(p.doing?.seat??p.activity?.seat)||at(p.place,p.slot)]
 if(pos.walking){
  const start=at(trip.from,trip.slot)
  if(start&&dist(start,trip.path[0])<.0001)seats.push(start)
 }
 const seat=seats.filter(Boolean).sort((a,b)=>dist(pos,a.door)-dist(pos,b.door))[0]
 if(!seat||dist(seat.door,pos)>dist(seat.door,seat)+.0001||!clear(seat.door.x,seat.door.z))return null
 return {...xy(seat.door),yaw}
}
export function near(p,q,now){
 if(!p||!q||p===q||circlePlace(p)!==circlePlace(q))return false
 const same=!!p.gid&&p.gid===q.gid
 const pair=same&&p.partner===q.id&&q.partner===p.id
 const talking=same&&(pair||p.chatUntil>now&&q.chatUntil>now)
 // The landing is silent. The bench at the far end of the floor has
 // its own small conversation, inaccessible from the spawn points.
 if(!pair&&circlePlace(p)==='entry'&&(!p.roam||!q.roam||![p,q].some(v=>(v.doing||v.activity)?.id==='sit')))return false
 const a=positionAt(p,now),b=positionAt(q,now)
 return !!a&&!!b&&(talking||!a.walking&&!b.walking)&&withinVoice(a,b,talking?conversationRange:hearing)
}
