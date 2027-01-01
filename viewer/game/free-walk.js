import {freeOrigin,roamSpeed} from './town.js'
import {move} from './floor.js'

// A visitor steers only their own ghost. Preview a short stride locally,
// then replay any unsent motion from the position accepted by the room.
// This keeps the eye camera responsive without trusting client coordinates.
export function freeWalk({$,scene,mine,enabled,clock,request,notify,refresh}){
 const stick=$('moveStick'),knob=stick.firstElementChild
 const held=new Set(),keys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])
 let pad=null,side=0,ahead=0,frame=0,previous=0,forward=0,strafe=0
 let local=null,base,pending,timer,sendAt=0,ack=0
 const canMove=()=>enabled()&&!!scene()&&!!mine()?.human&&!document.hidden&&
  !document.querySelector('dialog[open]')&&!document.activeElement?.closest('input,textarea,select,[contenteditable=true]')
 const moving=()=>held.size||side||ahead
 const dirty=()=>local&&(Math.hypot(local.x-base.x,local.z-base.z)>.00001||Math.abs(local.yaw-base.yaw)>.0001)
 function release(){
  held.clear()
  if(pad&&stick.hasPointerCapture(pad.id))stick.releasePointerCapture(pad.id)
  pad=null;side=ahead=forward=strafe=0
  knob.style.transform=''
  stick.classList.remove('held')
  cancelAnimationFrame(frame);frame=0
 }
 function reset(){
  release();clearTimeout(timer)
  if(local)scene()?.predict(local.id,null)
  local=null;ack=0;sendAt=0
 }
 function sync(p){
  if(!local)return
  if(!p?.human||p.id!==local.id||!p.online){reset();return}
  // An older floor poll may still describe a chair when the last
  // stride has already been accepted. Don't snap back to that chair.
  if(!moving()&&!pending&&!dirty()&&(p.roam?.at??0)>=ack)reset()
 }
 function send(){
  clearTimeout(timer)
  if(pending||!dirty())return
  const wait=sendAt-performance.now()
  if(wait>0){timer=setTimeout(send,wait+1);return}
  const model=local,target={...local}
  sendAt=performance.now()+202
  const yaw=Math.atan2(Math.sin(target.yaw),Math.cos(target.yaw))
  pending=request('stride',{dx:target.x-base.x,dz:target.z-base.z,yaw}).then(result=>{
   if(local!==model)return
   const rest=move(result.x,result.z,model.x-target.x,model.z-target.z)
   Object.assign(local,rest)
   base={...result,yaw:target.yaw}
   ack=result.at
  }).catch(err=>{
   if(local!==model)return
   reset()
   notify(err.status===429?'Pause a moment before moving again.':'Movement paused. Checking your position…')
   refresh().catch(()=>{})
  }).finally(()=>{
   pending=null
   if(local!==model)return
   if(dirty())send()
   else if(!moving())refresh().catch(()=>{})
  })
 }
 // Finish the last stride before a floor-plan trip, seated action or exit.
 async function finish(){
  release()
  while(pending||dirty()){
   if(pending)await pending
   else{
    const delay=sendAt-performance.now()
    if(delay>0)await new Promise(done=>setTimeout(done,delay+1))
    send()
   }
  }
  reset()
 }
 function begin(view){
  if(!local){
   const self=mine(),start=freeOrigin(self,clock())
   if(!start){release();return}
   const yaw=view.facing()??start.yaw
   base={...start,yaw}
   local={id:self.id,x:start.x,z:start.z,yaw,pose:'idle',walking:false}
   view.predict(self.id,local)
  }
  return local
 }
 function pan(dx,dy,touch){
  const view=scene()
  if(view?.facing()!=null&&canMove())view.pan(dx,dy,touch)
 }
 const down=code=>Number(held.has(code))
 function step(t){
  frame=0
  if(!moving()||!canMove()){release();return}
  const dt=Math.max(.001,Math.min(.085,(t-previous)/1000));previous=t
  const view=scene()
  if(!begin(view))return
  const turn=(down('ArrowLeft')-down('ArrowRight'))*dt*1.28
  if(turn)view.turn(turn)
  const yaw=view.facing()??local.yaw+turn
  const f=ahead+down('KeyW')+down('ArrowUp')-down('KeyS')-down('ArrowDown')
  const r=side+down('KeyD')-down('KeyA')
  // Ease into the requested direction in camera space. Stop at release,
  // so a key tap never leaves the ghost coasting into a conversation.
  const scale=1/Math.max(1,Math.hypot(f,r)),blend=1-Math.exp(-22*dt)
  forward=f?forward+(f*scale-forward)*blend:0
  strafe=r?strafe+(r*scale-strafe)*blend:0
  const stride=roamSpeed*dt,c=Math.cos(yaw),s=Math.sin(yaw)
  const next=move(local.x,local.z,(s*forward-c*strafe)*stride,(c*forward+s*strafe)*stride)
  // Bound speculation even if an acknowledgement takes several seconds.
  if(Math.hypot(next.x-base.x,next.z-base.z)<.98)Object.assign(local,next)
  local.yaw=yaw
  send()
  frame=requestAnimationFrame(step)
 }
 function start(){
  if(!frame&&moving()){
   previous=performance.now()-16
   step(performance.now())
  }
 }
 window.addEventListener('keydown',e=>{
  if(!keys.has(e.code)||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||!canMove())return
  if(e.repeat&&!held.has(e.code))return
  e.preventDefault();held.add(e.code);start()
 })
 window.addEventListener('keyup',e=>held.delete(e.code))
 window.addEventListener('blur',release)
 document.addEventListener('visibilitychange',release)
 document.addEventListener('focusin',()=>{if(!canMove())release()})
 function drag(e){
  if(!pad||e.pointerId!==pad.id)return
  const x=(e.clientX-pad.x)/pad.radius,z=(pad.y-e.clientY)/pad.radius
  const distance=Math.hypot(x,z),k=distance<.1?0:1/Math.max(1,distance)
  side=x*k;ahead=z*k
  knob.style.transform='translate('+pad.radius*side+'px,'+-pad.radius*ahead+'px)'
  start()
 }
 stick.onpointerdown=e=>{
  if(pad||e.button!==0)return
  if(document.activeElement?.matches('input,textarea,select'))document.activeElement.blur()
  if(!canMove())return
  const rect=stick.getBoundingClientRect()
  pad={id:e.pointerId,x:rect.left+rect.width/2,y:rect.top+rect.height/2,radius:rect.width*.32}
  stick.setPointerCapture(e.pointerId);stick.classList.add('held');drag(e)
 }
 stick.onpointermove=drag
 stick.onpointercancel=stick.onlostpointercapture=stick.onpointerup=e=>{if(e.pointerId===pad?.id)release()}
 return {sync,finish,reset,pan}
}
