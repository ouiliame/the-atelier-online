// Decisions use the public floor snapshot and the same clock as the camera.
// Never copy participant text, messages or private observations into captions.
import {places} from './town.js'

const rooms = new Map(places.map(({id,label})=>[id,'the '+label.toLowerCase().replace(/^the /,'')]))
const activities = new Map([
 ['focus',['Working','Working side by side']], ['meditate',['Meditating','Meditating together']],
 ['sketch',['Sketching','Sketching together']], ['tea',['Pouring tea','Sharing tea']],
 ['meet',['At the meeting table','A meeting']], ['present',['Show and tell']],
 ['coffee',['Making coffee']], ['snack',['A snack break']], ['read',['Reading']],
 ['tidy',['Washing up']], ['water',['Watering the herb']], ['print',['3D printing']],
 ['stretch',['Stretching']], ['play',['Playing piano']], ['listen',['Listening to the piano']]
])
const active=(start,end,now)=>start<=now&&now<end

export function createDirector(){
 // Remember compositions, never old snapshots. Manual cuts at the same
 // timestamp count too. Each viewer gets an independent shot history.
 let recent=[],previous
 function next(state,current={},now=state.now){
  const live=state.profiles.filter(p=>p.online&&p.id&&rooms.has(p.place))
  const seated=new Map(),shots=[]
  function offer(place,id,reason,priority){
   // Following someone across a room change is still the same camera.
   if(id?current.id===id:!current.id&&current.place===place)return
   const age=recent.findIndex(s=>id?s.id===id:!s.id&&s.place===place)
   const roomAge=recent.findIndex(s=>s.place===place)
   let score=priority
   if(age>=0)score-=120*(1-age/rooms.size)
   if(roomAge>=0)score-=Math.max(0,45-15*roomAge)
   if(current.place===place)score-=55
   if(!!current.id===!!id)score-=12
   shots.push({place,id,reason,score})
  }
  for(const p of live){
   const {place,id,trip,activity:a}=p
   // Walking profiles already reserve a seat. The room-wide camera must
   // wait until they physically arrive, even for a walk inside one room.
   if(trip?active(trip.start,trip.end,now):p.walking){
    offer(place,id,'Walking to '+rooms.get(place),83)
    continue
   }
   const doing=a&&active(a.start,a.end,now)?a:null
   const arrival=previous&&!previous.has(id)
   if(!seated.has(place))seated.set(place,[])
   seated.get(place).push({id,doing})
   // The tea camera frames the entire circle even in follow mode.
   if(doing?.id==='meditate')continue
   const action=activities.get(doing?.id)?.[0]
   offer(place,id,action||(arrival?'A new arrival':''),action?76:arrival?72:35)
  }
  previous=new Set(live.map(p=>p.id))
  for(const [place,people] of seated){
   const club=state.clubs?.find(c=>c.place===place&&c.live&&active(c.start,c.endsAt,now))
   const gathering=club&&people.filter(p=>club.attendees?.includes(p.id)).length>=2
   // The presence of bystanders doesn't make a solo activity a joint one.
   const shared=people.find(({id,doing:a})=>a&&people.some(p=>p.id!==id&&
    p.doing?.id===a.id&&a.members?.includes(p.id)))
   const session=shared?.doing||people.find(p=>p.doing?.id==='meditate')?.doing
   const labels=activities.get(session?.id)
   const reason=shared&&labels?.[1]||labels?.[0]||(gathering?'A club gathering':'')
   offer(place,'',reason,shared||gathering?96:session?79:people.length>1?58:25)
  }
  // On an empty floor (or if only the current shot is possible), tour the
  // building. The same history also keeps rapid Next clicks from looping.
  if(!shots.length)for(const place of rooms.keys())offer(place,'','',0)
  const {place,id,reason}=shots.reduce((best,s)=>s.score>best.score?s:best)
  recent=[{place,id},...recent.slice(0,rooms.size-1)]
  return {place,id,reason}
 }
 return {next}
}
