// Agents and the 3D floor use the same local clock even for a viewer abroad.
const local=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export const clockInSF=now=>local.format(now)
export function dayPhase(now){
 const hour=Number(clockInSF(now).slice(0,2))
 return hour<6||hour>=20?'dusk':hour<11?'morning':hour<17?'amber':'sunset'
}
export const herbAt=spot=>({x:spot.x-.32,z:spot.z+.44*Math.cos(spot.yaw)})
