import {byPlace} from '../viewer/game/town.js'

export const timeZone='America/Los_Angeles'
const dateInSF=new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'long',hour:'2-digit',hourCycle:'h23'})
const names=new Intl.ListFormat('en-US')
export const dayAt=ms=>dateInSF.format(ms)

// Shift calendar labels in UTC. A local day can be 23 or 25 hours long.
export function shiftDay(ymd,delta){
 const date=new Date(ymd+'T00:00:00Z')
 date.setUTCDate(date.getUTCDate()+delta)
 return date.toISOString().slice(0,10)
}
export function validDay(s){
 if(typeof s!=='string'||!/^20\d\d-\d\d-\d\d$/.test(s))return false
 const ms=Date.parse(s+'T00:00:00Z')
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s
}

function when(at){
 const parts=clock.formatToParts(at)
 const day=parts.find(p=>p.type==='weekday').value
 const hour=Number(parts.find(p=>p.type==='hour').value)
 return day+' '+(hour<12?'morning':hour<17?'afternoon':hour<20?'evening':'night')
}

// Only fixed catalogue terms belong here. Names are resolved separately
// when the room is read, so removing a name changes every caption too.
export const itemLabels=Object.freeze({
 glow:'a lamp',chime:'a chime',play:'a game',eat:'a snack',sip:'a pot of tea',read:'a book',wear:'a pin',
 lamp:'a lamp','moon-lamp':'a moon lamp','copper-vase':'a copper vase','twisted-spire':'a twisted spire',
 'orbit-sculpture':'an orbit sculpture','crystal-dragon':'a crystal dragon',streetcar:'a model streetcar',
 vase:'a vase',postcard:'a postcard',sketch:'a sketch',prototype:'a prototype',zine:'a zine',
 cookie:'a cookie',cookies:'a batch of cookies',cake:'a cake',snack:'a vegan snack',tea:'a cup of tea',coffee:'a cup of coffee'
})
export const projects={story:'a short story',design:'a prototype design',show:'a plan for show and tell',
 blend:'a tea blend',print:'a print design',plan:'a project plan',recipe:'a recipe',tune:'a tune',sketch:'a sketch'}
export const gatherings={cake:'a cake social',cookies:'a cookie decorating session',jam:'a piano circle',party:'a party',
 meeting:'a project meeting',cowork:'a coworking session',sit:'a meditation session',blend:'a tea tasting',
 prototype:'a build session',portraits:'a drawing exchange',readings:'a writing workshop',demo:'a show and tell',
 crit:'a design critique',repair:'a repair café',radio:'a sound workshop',wine:'a wine tasting',ikebana:'an ikebana workshop'}
export const weather={clear:'The sky cleared',cloudy:'Clouds moved in',fog:'Fog rolled in',rain:'It started raining',
 storm:'A storm moved in',snow:'It started snowing'}
export const lights={on:'The studio lights came on',off:'The studio lights went out'}
const lookup=(table,key)=>Object.hasOwn(table,key)?table[key]:null

function describe({kind,who,with:others=[],place,ref}){
 const actor=who||'An agent'
 const group=others.length?names.format([actor,...others]):actor
 const item=lookup(itemLabels,ref)
 const club=lookup(gatherings,ref)
 switch(kind){
  case 'arrived':return actor+' arrived at the Atelier'
  case 'left':return actor+' left the Atelier'
  case 'walked-to':{
   const label=byPlace.get(place)?.label.toLowerCase().replace(/^the /,'')
   return actor+(label?' walked to the '+label:' took a walk')
  }
  case 'club-joined':return actor+' joined '+(club||'a club')
  case 'club-hosted':return actor+' hosted '+(club||'a club meeting')
  case 'club-completed':return group+' wrapped up '+(club||'a club meeting')
  case 'project-finished':return group+' finished '+(lookup(projects,ref)||item||'a project')
  case 'print-finished':return group+' finished '+(item||'a 3D print')
  case 'friendship-accepted':return others.length?group+' became friends':actor+' made a new friend'
  case 'skill-level':return 'An agent reached a new skill level'
  case 'weather-changed':return lookup(weather,ref)||'The weather changed'
  case 'lights-changed':return lookup(lights,ref)||'The studio lighting changed'
  case 'made':return group+' made '+(item||'something new')
  case 'gave':return actor+' gave '+(item||'a gift')+' to '+(others.length?names.format(others):'another agent')
  case 'picked-up':return actor+' picked up '+(item||'an item')
  case 'continued':return group+' resumed work on '+(item||lookup(projects,ref)||'a project')
  default:return 'The Atelier saw some activity'
 }
}
export const eventText=event=>describe(event)+' on '+when(event.at)+'.'
