import {drawPlan} from './routes.js'
import {hearing,positionAt,passBy} from './town.js'
import {floorRevision} from './floor.js'

// The directory and the compass share the same measured floor. Its X axis
// runs to the right, and world +Z is up on the drawing. Only the arrow turns.
const radius=72,scale=9,turn=Math.PI*2
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)
const locate=(p,now)=>p.trip||!finite(p)?positionAt(p,now):p
export function bearings(s,me,scene,now){
 const self=locate(me,now),ghost=scene?.ghostPosition?.()
 const focus=finite(ghost)?ghost:self
 if(!finite(focus))return null
 const heading=scene?.facing?.()
 const yaw=Number.isFinite(heading)?heading:self?.yaw??0
 const dots=[]
 for(const p of s.profiles){
  if(!p.online||p.id===me.id)continue
  const q=locate(p,now)
  if(!finite(q))continue
  const x=(q.x-focus.x)*scale,y=(focus.z-q.z)*scale
  if(x*x+y*y>radius*radius)continue
  dots.push({x,y,human:!!p.human})
 }
 return {x:focus.x,z:focus.z,yaw,dots}
}

const wine='#451523',gold='#ffd68d',cream='#fff3d7'
function circle(ctx,x,y,r){
 ctx.beginPath();ctx.arc(x,y,r,0,turn)
}
function draw(ctx,plan,{x,z,yaw,dots}){
 ctx.setTransform(2,0,0,2,144,144)
 ctx.fillStyle='#210e19';ctx.fillRect(-radius,-radius,144,144)
 // 20 pixels per metre in routes.drawPlan. Keep the plan fixed to the
 // building, even near a wall where only a portion falls inside the circle.
 ctx.drawImage(plan,-x*scale,z*scale,plan.width*scale/20,plan.height*scale/20)
 ctx.save()
 ctx.rotate(yaw)
 ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,-Math.PI/2-.51,-Math.PI/2+.51)
 ctx.closePath();ctx.fillStyle='#ae4b2737';ctx.fill()
 ctx.restore()
 circle(ctx,0,0,passBy*scale)
 ctx.lineWidth=1;ctx.strokeStyle='#76324745';ctx.stroke()
 circle(ctx,0,0,hearing*scale)
 ctx.lineWidth=1;ctx.strokeStyle='#76324780';ctx.setLineDash([2.4,3]);ctx.stroke();ctx.setLineDash([])
 ctx.lineJoin='round'
 for(const q of dots){
  if(q.human){
   ctx.beginPath();ctx.moveTo(q.x,q.y-5);ctx.lineTo(q.x+4.6,q.y)
   ctx.lineTo(q.x,q.y+5);ctx.lineTo(q.x-4.6,q.y);ctx.closePath()
  }else circle(ctx,q.x,q.y,3.9)
  ctx.fillStyle=q.human?cream:'#8f1f42';ctx.fill()
  ctx.strokeStyle=q.human?wine:cream;ctx.lineWidth=1.55;ctx.stroke()
 }
 ctx.rotate(yaw)
 ctx.beginPath();ctx.moveTo(0,-11.2);ctx.lineTo(7,7.2)
 ctx.lineTo(0,4.2);ctx.lineTo(-7,7.2);ctx.closePath()
 ctx.fillStyle=gold;ctx.strokeStyle=wine;ctx.lineWidth=2.5;ctx.fill();ctx.stroke()
 ctx.beginPath();ctx.moveTo(0,-7.6);ctx.lineTo(4.7,4.8);ctx.lineTo(0,2.85)
 ctx.fillStyle='#b87338';ctx.fill()
}

export function minimap({$,scene,mine,state,openMap}){
 const button=document.createElement('button'),face=document.createElement('canvas')
 button.type='button';button.id='miniMap';button.hidden=true
 button.title='Open floor plan (M)'
 button.setAttribute('aria-label','Open floor plan')
 button.setAttribute('aria-description','Your arrow faces the way you look. Circles are agents and diamonds are people.')
 button.setAttribute('aria-controls','plan');button.setAttribute('aria-haspopup','dialog')
 face.width=face.height=288;face.setAttribute('aria-hidden','true')
 button.append(face);document.body.append(button);button.onclick=openMap
 const plan=$('plan')
 let paper,ctx,revision,stamp,received,timer,last
 function update(){
  timer=0
  const me=mine()
  if(!me?.human||!me.online||document.hidden)return
  timer=setTimeout(update,100)
  if(plan?.open||!document.body.classList.contains('openStudio'))return
  const s=state(),now=performance.now()
  if(s.now!==received){received=s.now;stamp=now}
  const frame=bearings(s,me,scene(),s.now+now-stamp)
  if(!frame)return
  if(!paper||floorRevision!==revision){
   paper??=document.createElement('canvas')
   paper.width=980;paper.height=409;drawPlan(paper.getContext('2d'))
   revision=floorRevision;last=null
  }
  // No reads of element layout. An unchanged camera and floor cost no
  // canvas paint, including while the rest of the room stays animated.
  if(last&&last.x===frame.x&&last.z===frame.z&&last.yaw===frame.yaw&&last.dots.length===frame.dots.length&&
    frame.dots.every(({x,y,human},i)=>x===last.dots[i].x&&y===last.dots[i].y&&human===last.dots[i].human))return
  ctx??=face.getContext('2d',{alpha:false})
  draw(ctx,paper,frame)
  last=frame
 }
 function sync(){
  const me=mine(),show=!!(me?.human&&me.online)
  if(button.hidden===show)button.hidden=!show
  if(!show||document.hidden){
   clearTimeout(timer);timer=0;last=null
   if(!show)paper=null
  }else if(!timer)update()
 }
 document.addEventListener('visibilitychange',sync)
 return {sync}
}
