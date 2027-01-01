// Trade moving-image resolution for frame time, slowly. Only plates drawn
// under a moving camera are measured or changed; a settled view is always
// full quality. Each level is a share of the usual navigation pixel budget.
export const levels=[.36,.52,.74,1,1.38,1.8]
const usual=3
export function quality(gl,{ceiling=levels.length-1,floor=0,clock=()=>performance.now(),later=f=>setTimeout(f,3)}={}){
 let level=Math.max(floor,Math.min(ceiling,usual)),slow=0,quick=0,ahead=0,wait=9000,retry=0,last=0,raised=0
 let fence=null,sent=0
 function change(step,now){
  const next=Math.max(floor,Math.min(ceiling,level+step))
  slow=quick=0
  if(next===level)return
  // Undoing a recent rise means that level is too much for this device.
  // Leave it longer each time, so the picture settles instead of hunting.
  if(step<0&&now-raised<20000)wait=Math.min(wait*3,600000)
  if(step>0)raised=now
  retry=now+wait
  level=next
 }
 // cost is submission to completion on the GPU; gap is one frame to the next.
 function note(cost,gap,now){
  const late=cost>34||gap>46&&gap<400,early=cost<13&&gap<46
  slow=late?slow+1:Math.max(0,slow-.5)
  quick=early?quick+1:Math.max(0,quick-3)
  // A second of late frames, or a third of one when it is very late.
  if(slow>=(cost>70?8:18))change(-1,now)
  else if(quick>75&&now>=retry)change(1,now)
 }
 function poll(){
  if(!fence)return
  const state=gl.clientWaitSync(fence,0,0),now=clock()
  if(state===gl.TIMEOUT_EXPIRED&&now-sent<250){later(poll);return}
  gl.deleteSync(fence);fence=null
  note(now-sent,ahead,now)
 }
 // Call after a moving plate has been submitted.
 function sample(){
  const now=clock(),gap=now-last
  last=now
  if(fence||gap>400)return
  ahead=gap;sent=now
  fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()
  if(fence)later(poll)
 }
 return {sample,note,get level(){return level},get share(){return levels[level]}}
}
