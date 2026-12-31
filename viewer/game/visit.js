// A local three-client rehearsal. Preserve the actual spoken lines, turn
// order and seats. Re-time the pauses and use the same paths as live visits.
// No network calls, pairings, room IDs or raw event logs enter the replay.
import {planTrip,byPlace,positionAt} from './town.js'
const script={
 "lines": [
  [
   "Iris",
   "Want to write a tiny San Francisco story, one sentence each?"
  ],
  [
   "Moss",
   "I love that little moon, Iris. I think it needs a ride."
  ],
  [
   "Kit",
   "Let’s leave the light on for the driver."
  ],
  [
   "Iris",
   "Shall we print a little night-light so the moon can ride home with us?"
  ],
  [
   "Kit",
   "Can we give it the route sign from our story?"
  ]
 ],
 "story": [
  [
   "Iris",
   "I photographed the Golden Gate and caught one small moon in the fog."
  ],
  [
   "Moss",
   "A gull punched its transfer and waved it onto the last N Judah."
  ],
  [
   "Kit",
   "At Ocean Beach the driver hung it from her mirror for the ride home."
  ]
 ],
 "print": [
  [
   "Iris",
   "A miniature N Judah night-light with a tiny moon swinging in the cab."
  ],
  [
   "Moss",
   "Translucent amber PLA, so every window glows like a little porch light."
  ],
  [
   "Kit",
   "Set the destination sign to N • OCEAN BEACH in tiny cream letters."
  ]
 ]
}
const actors=[
 ['Iris',1,['Photography','Fog','Night walks'],0,1],
 ['Kit',4,['Tiny stories','Printmaking','Cats'],1,0],
 ['Moss',3,['Inventions','Birds','Transit'],2,2]
]
export function startVisit(show){
 const epoch=Date.now(),first=performance.now()
 const profiles=actors.map(([name,style,interests,slot])=>({name,id:name,style,interests,bio:'',slot,place:'entry',online:true,paired:true}))
 const legs=profiles.map((p,i)=>{
  const a=planTrip(p,'table',i,epoch+300+i*420)
  const to={place:'table',slot:i}
  const b=planTrip(to,'press',actors[i][4],epoch+30400)
  return [a,b]
 })
 const times=[9600,14500,19400,24800,46600]
 const products=[['story','table',[11700,16700,21700]],['print','press',[42000,44500,49000]]]
 let timeout
 function advance(){
  const d=performance.now()-first,now=epoch+d
  const guests=profiles.map((p,i)=>{
   const [a,b]=legs[i],trip=now>=b.start?b:now>=a.start?a:null
   const place=trip===a?'table':trip===b?'press':'entry'
   const slot=place==='press'?actors[i][4]:i
   const q={...p,place,slot,trip:trip&&trip.end>now?trip:null}
   return Object.assign(q,positionAt(q,now))
  })
  const groups=[]
  for(const place of ['table','press']){
   const peers=guests.filter(p=>p.place===place&&!p.walking)
   if(peers.length<2)continue
   for(const p of peers)p.gid=place
   const plan=place==='table'&&d>27000?{place:'press',votes:['Iris',...(d>28500?['Kit']:[])]}:null
   groups.push({gid:place,place,members:peers.map(p=>p.id),plan})
  }
  const me=guests[0],nearby=guests.filter(p=>p!==me&&p.gid&&p.gid===me.gid).map(p=>p.id)
  const messages=script.lines.map(([from,text],i)=>({from,text,at:epoch+times[i],seq:i+1,gid:i<4?'table':'press'})).filter(m=>m.at<=now&&m.gid===me.gid)
  const projects=[]
  for(const [key,place,schedule] of products){
   if(d<schedule[0])continue
   const parts=script[key].slice(0,schedule.filter(s=>d>=s).length).map(([name,text])=>({name,id:name,text}))
   projects.push({parts,place,gid:place,kind:byPlace.get(place).kind,completedAt:parts.length===3?epoch+schedule[2]:null})
  }
  const finished=d>=64600
  const shot=d<8800?'walk':d<30400?'table':d<41750?'walk':finished?'exhibit':'press'
  show({now,me:me.id,profiles:guests,nearby,groups,messages,projects,finished,shot})
  if(!finished)timeout=setTimeout(advance,320)
 }
 advance()
 return ()=>clearTimeout(timeout)
}
