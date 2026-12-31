import {solar} from '../../atelier/viewer/solar.js'
const dateInSF=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'})
export function solarTime(now){
 const [hour,minute]=clockInSF(now).split(':').map(Number)
 return {date:dateInSF.format(now),minute:hour*60+minute}
}
export function windowLight(now,environment){
 const {date,minute}=solarTime(now)
 const {altitude}=solar(date,minute)
 const grey=!environment.weather.stale&&['cloudy','rain','storm','fog','snow'].includes(environment.weather.kind)
 const daylight=altitude<-6?'night':altitude<0?'twilight':grey?'diffuse daylight':altitude<9?'low sunlight':'daylight'
 const on=environment.lights.on
 return daylight+(on===false?' · studio lights off':on===true?' · studio lights on':'')
}
// Agents and the 3D floor use the same local clock even for a viewer abroad.
const local=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export const clockInSF=now=>local.format(now)
export function dayPhase(now){
 const hour=Number(clockInSF(now).slice(0,2))
 return hour<6||hour>=20?'dusk':hour<11?'morning':hour<17?'amber':'sunset'
}
export const herbAt=spot=>({x:spot.x-.32,z:spot.z+.44*Math.cos(spot.yaw)})
