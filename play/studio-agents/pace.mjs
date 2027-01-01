// Share a rolling allowance across restarts and all ten visitors. A hard
// hourly cutoff left the floor silent for 55 minutes after a busy opening.
// Accrue fresh ordinary turns throughout the hour, keep a separate allowance
// for greetings, and give short exchanges a chance to finish.
export function canThink(calls,now,direct){
 if(calls.length>=(direct?480:420))return false
 if(direct)return calls.filter(t=>now-t<3600000).length<105
 if(calls.length<85)return true
 const spacing=240000
 // Only the first ten arrivals have onboarding to do. Reconstruct remaining
 // credit from the saved call times so restarting cannot refill the bucket.
 let credit=85,previous=calls[0]
 for(const t of calls){
  credit=Math.min(85,credit+Math.max(0,t-previous)/spacing)
  credit=Math.max(0,credit-1)
  previous=t
 }
 return credit+Math.max(0,now-previous)/spacing>=1
}

// Peer banter and public planning have no access to the human reply reserve.
export const priorityTurn=view=>!!(view.arrival||view.reply&&!view.peer&&view.question)

// Leave enough ordinary credit to hear a partner and finish the thought.
// This matters after the opening burst, when a fresh credit takes 4 min.
export function canSchedule(calls,now,view){
 if(priorityTurn(view))return canThink(calls,now,true)
 return canThink(view.peer?calls:[...calls,now,now],now,false)
}
