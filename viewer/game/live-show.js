// The projector and the stage must agree on the same slide. Keep this
// transient presentation out of the project shelf and the room's history.
export function forProjector(projects,clubs,now){
 const show=clubs.find(c=>c.live&&c.activity==='demo'&&c.place==='salon'&&c.start<=now&&now<c.endsAt)
 if(!show)return projects
 const step=show.step,note=show.notes?.findLast(n=>n.step===step)
 const parts=[{text:show.name},{text:show.steps[step]}]
 if(note)parts.push({text:note.name+' · '+note.text})
 const projection={place:'salon',parts,completedAt:show.start,
  gid:JSON.stringify([show.id,show.start,step,...parts.map(t=>t.text)])}
 return [...projects.filter(p=>p.place!=='salon'),projection]
}
