// Server timings are also used for the hotbar, so the animations can be
// anticipated without a second set of client-side damage rules.
export const moves={
 strike:{name:'Attack',key:'Space',level:1,cost:0,duration:630,lock:1100,cool:0,hits:[[320,20]],tip:'Repeat a 20 HP cut every 1.8 seconds.'},
 block:{name:'Parry',key:'Q',level:1,cost:10,duration:700,lock:790,cool:1350,hits:[],tip:'Block for 0.7 seconds. A parry restores stamina.'},
 lunge:{name:'Lunge',key:'1',level:2,cost:28,duration:940,lock:1280,cool:4600,hits:[[470,34]],tip:'Step in for 34 damage.'},
 riposte:{name:'Riposte',key:'2',level:4,cost:16,duration:680,lock:980,cool:3000,hits:[[220,41]],tip:'Counter for 41 damage within 2.5 seconds of a parry.'},
 flurry:{name:'Flurry',key:'3',level:6,cost:46,duration:1040,lock:1450,cool:6800,hits:[[220,14],[470,14],[720,16]],tip:'Chain three cuts for up to 44 damage.'}
}
export const energy=(fighter,now)=>Math.min(100,fighter.stamina+Math.max(0,now-fighter.at)*.008)
export const guard=()=>({hp:100,stamina:100,at:0,lock:0,ready:{},counter:0,auto:false,next:0})
