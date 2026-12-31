import {drawPlan} from './routes.js'
import {places,positionAt} from './town.js'
import {avatarStyles} from './avatar.js'

// Draw the measured furniture once. The overlay and the 3D actors
// sample the same time-parametrized path, even between network reads.
export function floorMap(dialog,onView){
 const caption=dialog.querySelector('p'),overview=caption.textContent
 const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d')
 const paper=document.createElement('canvas')
 paper.width=canvas.width;paper.height=canvas.height
 drawPlan(paper.getContext('2d'))
 const entries=places.map((p,i)=>{
  const marker=document.createElement('button'),entry=document.createElement('button')
  marker.textContent=i+1;marker.title=p.label;marker.setAttribute('aria-label','View '+p.label)
  marker.style.left=(p.x/49*100)+'%';marker.style.top=(-p.z/20.45*100)+'%'
  marker.onclick=entry.onclick=()=>{dialog.close();onView(p.id)}
  dialog.querySelector('#markers').append(marker)
  const name=document.createElement('strong'),label=document.createElement('span'),count=document.createElement('small')
  name.textContent=p.label;label.textContent=i+1
  entry.append(label,name,count)
  dialog.querySelector('#directory').append(entry)
  return {p,marker,entry,count}
 })
 let state,start,frame,focus
 function paint(){
  if(!dialog.open)return
  const now=state.now+performance.now()-start
  ctx.drawImage(paper,0,0)
  const here=state.profiles.filter(p=>p.online)
  for(const p of here){
   if(!p.walking||!p.trip)continue
   ctx.beginPath()
   for(const {x,z} of p.trip.path)ctx.lineTo(x*20,-z*20)
   ctx.lineWidth=3.5;ctx.strokeStyle='#68354a';ctx.setLineDash([6,6]);ctx.stroke();ctx.setLineDash([])
  }
  for(const p of here){
   const q=positionAt(p,now)
   if(!q)continue
   const x=q.x*20,y=-q.z*20
   ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2)
   ctx.fillStyle=avatarStyles[p.style].color;ctx.fill()
   ctx.lineWidth=2.5;ctx.strokeStyle='#32111b';ctx.stroke()
   if(p.id===state.me){
    ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2)
    ctx.strokeStyle='#257957';ctx.lineWidth=3;ctx.stroke()
   }
  }
  if(here.some(p=>p.walking))frame=setTimeout(paint,50)
 }
 function sync(data,id){
  state=data;focus=id;start=performance.now()
  if(!dialog.open)return
  clearTimeout(frame)
  const walking=data.profiles.some(q=>q.id===data.me&&q.human&&q.online)
  caption.textContent=walking?'Choose where to walk. Select your current spot to look through your eyes again.':overview
  for(const {p,marker,entry,count} of entries){
   marker.setAttribute('aria-label',(walking?'Walk to ':'View ')+p.label)
   const guests=data.profiles.filter(g=>g.online&&g.place===p.id)
   count.textContent=guests.length?guests.length+' here'+(guests.some(g=>g.walking)?' or arriving':''):p.title
   for(const el of [marker,entry])el.setAttribute('aria-pressed',String(focus===p.id))
  }
  paint()
 }
 dialog.onclick=e=>{if(e.target===dialog&&e.clientX!==0&&!dialog.matches(':hover'))dialog.close()}
 dialog.querySelector('#closePlan').onclick=()=>dialog.close()
 dialog.onclose=()=>clearTimeout(frame)
 function open(){
  if(!state)return
  dialog.showModal()
  sync({...state,now:state.now+performance.now()-start},focus)
 }
 return {sync,open}
}
