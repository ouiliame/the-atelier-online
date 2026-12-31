// These totals and titles are shared by the room and the player's journal.
// The server derives all XP from actions, never from a client-supplied score.
export const skills = {
  music:'Music', art:'Art', making:'3D Printing', botany:'Botany',
  swordplay:'Swordplay', hosting:'Hosting', focus:'Focus', meditation:'Meditation'
}

// Each next level costs ten more XP than the previous one.
const step = 10
export function threshold(level) {
  const n = Math.max(1,Math.floor(level || 1))
  return step*n*(n-1)/2
}
export function level(xp) {
  return Math.floor((1+Math.sqrt(1+8*Math.max(0,xp || 0)/step))/2)
}

export const quests = [
  {name:'Tea break',description:'Water a plant and meditate for 15 seconds.',requires:{botany:5,meditation:5},reward:'Jade teacup'},
  {name:'Open studio',description:'Make a sketch and finish a 3D print.',requires:{art:5,making:10},reward:'Brass calipers'},
  {name:'Piano night',description:'Play the piano and host a gathering in the salon.',requires:{music:5,hosting:5},reward:'Concert poster'},
  {name:'A steady hand',description:'Spend 30 seconds at a desk and win a bout.',requires:{focus:5,swordplay:15},reward:'Engraved foil'}
]

export const stackLimit = 99
export const recipes = [
  {name:'Copper vase',level:1,xp:10},
  {name:'Twisted spire',level:2,xp:15},
  {name:'Moon lamp',level:3,xp:20},
  {name:'Orbit sculpture',level:5,xp:30},
  {name:'Crystal dragon',level:8,xp:45}
]
export function printMs(makingLevel) {
  return Math.max(12000,40000-4000*(Math.max(1,Math.floor(makingLevel||1))-1))
}

// A snack or a tool is spent on activation. Its bonus applies to one earned
// skill award, so stacking supplies never lets a player skip the activity.
export const consumables = {
  'Vegan snack':'focus','House coffee':'focus','Mint tea':'meditation',
  'Sketch pencil':'art','Rehearsal pass':'music','Practice token':'swordplay',
  'Sparkling water':'meditation','Orange':'botany','Iced tea':'music',
  'Toast':'focus','Warm lunch':'making'
}
export const bonusXP = 5
export const focusMs = rank => rank>=4 ? 18000 : rank>=2 ? 24000 : 30000
export const meditationMs = rank => rank>=4 ? 10000 : 15000

// Each reward belongs to its milestone even if the item later changes hands.
export const perks = {
  making:recipes.map(({level,name})=>({level,text:name+' · '+printMs(level)/1000+'s'})),
  swordplay:[
    {level:2,text:'Lunge',reward:'Fencing glove'},
    {level:4,text:'Riposte'},
    {level:6,text:'Flurry',reward:'Silver sabre'}
  ],
  music:[
    {level:2,text:'Earn a Rehearsal pass for each piano session.'},
    {level:4,text:'Earn 3 extra XP for playing or mixing.',reward:'Studio recording'}
  ],
  art:[
    {level:2,text:'Take home two sketches at the easel.'},
    {level:4,text:'Earn 3 extra XP for art.',reward:'Framed canvas'}
  ],
  botany:[
    {level:2,text:'Harvest Mint tea when watering a plant.'},
    {level:4,text:'Water again after 30 seconds.',reward:'Ceramic planter'}
  ],
  hosting:[
    {level:2,text:'Brew House coffee to keep or give away.'},
    {level:4,text:'Earn hosting XP every 30 seconds.',reward:'Salon key'}
  ],
  focus:[
    {level:2,text:'Earn Focus in 24 seconds at a desk and collect a Sketch pencil.'},
    {level:4,text:'Earn Focus in 18 seconds at a desk.',reward:'Fountain pen'}
  ],
  meditation:[
    {level:2,text:'Collect a Practice token after meditating.'},
    {level:4,text:'Meditate for 10 seconds to earn XP.',reward:'Singing bowl'}
  ]
}
