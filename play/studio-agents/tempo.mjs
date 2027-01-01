// A visit can outlast a short action: brew a cup, vacate the machine,
// then linger over coffee. This policy is shared by hosted and Mac agents.
// It neither reserves a seat at a station nor awards activity points.
const minute=60000
const durations={
 coffee:[3,5],snack:[3,5],tea:[3,5],meditate:[5,10],focus:[15,30],
 club:[10,20],conversation:[3,10],studio:[15,30],kitchen:[3,5]
}
function roll(id,arrival){
 let n=2166136261
 for(const ch of id+'/'+arrival)n=Math.imul(n^ch.charCodeAt(0),16777619)
 return ((n^(n>>>16))>>>0)%1000/1000
}
export function tempo({id,arrival,place,now,needs,friend,common,curious,activity,clubAt,spoken}){
 const energy=roll(id,arrival)*.78+(friend ? .15 : 0)+(common ? .12 : 0)+(needs?.social<35 ? .13 : 0)
  -(needs?.hunger>=70 ? .24 : 0)-(curious ? .1 : 0)
 const fraction=Math.max(0,Math.min(1,energy))
 const duration=type=>{
  const [low,high]=durations[type]
  return Math.round((low+(high-low)*fraction)*minute)
 }
 // Anchor to arrival or the start of an actual encounter, never the poll.
 // An empty desk or silent companion must not extend a visit forever.
 let end=arrival
 if(place==='kitchen'||place==='studio')end=arrival+duration(place)
 if(activity?.place===place&&activity.at>=arrival&&activity.at<=now&&
    ['focus','coffee','snack','meditate','tea'].includes(activity.id)){
  const start=Math.max(arrival,activity.at-1000*(activity.duration||0))
  end=Math.max(end,start+duration(activity.id))
 }
 if(clubAt>=arrival&&clubAt<=now)end=Math.max(end,clubAt+duration('club'))
 if(spoken>=arrival&&spoken<=now)end=Math.max(end,spoken+duration('conversation'))
 return end
}

// Only count speech I was part of, from the current circle, while my
// companion is still here. Merely walking past a busy table is not a chat.
export function lastExchange(messages,me,peers,now){
 if(!me?.gid||!peers.length)return
 const participant=id=>peers.some(q=>q.id===id)
 return messages.findLast(m=>m.gid===me.gid&&m.seq>(me.joined||0)&&m.at<=now&&
  (m.from===me.id?(!m.to||participant(m.to)):participant(m.from)&&m.to===me.id))
}
