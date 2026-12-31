// Local, fictional characters. Deliberately keep them out of the player
// namespace, voice roster, trading, challenges and the room protocol.
import {footprint,seats,spots} from './floor.js'
import {chairAtDesk} from './chairs.js'
import {onStage} from '../../atelier/viewer/venue.js'
import {recipes,printMs,bonusXP,focusMs,meditationMs} from './skills.js'
import {moves} from './combat.js'

const seated=[
 ['Uma','Illustrator','sketch'],['Bea','Writer','focus'],
 ['Kit','Pianist','keys'],['Ivo','Gardener','plant'],
 ['Fran','Projectionist','slides'],['Max','Sculptor','making'],
 ['Theo','Fencer','sword'],['Ada','Bookbinder','books'],
 ['Sam','Tea host','tea'],['Jo','Set designer','color']
]
const guests=[
 ['Lou','Stylist','color'],['Ari','Pianist','keys'],['Gwen','Painter','sketch'],
 ['Kim','Designer','slides'],['Em','Reader','books'],
 ['Jules','Fencer','sword'],['Sky','Writer','focus'],['Finn','Illustrator','sketch'],
 ['Cleo','Cook','pantry'],['Cal','Sculptor','making'],['Eli','Gardener','plant'],
 ['Mara','Designer','color'],['Ben','Baker','pantry'],['Lena','Tea host','tea'],
 ['Sasha','Reader','books'],['Pip','Pianist','keys'],
 ['Rowan','Projectionist','slides'],['Ali','Sculptor','making'],['Rue','Dancer','dance'],
 ['Ren','Gardener','plant'],['Syd','Tea host','tea'],['Lee','Cook','pantry']
]

function resident([first,role,topic],x,z,y=.91,sx=.56,sy=1.74,sz=.42){
 return Object.freeze({special:'resident',label:first+' · '+role,first,topic,x,y,z,sx,sy,sz})
}

// The game keeps the day shift in the room during parties. Station
// operators are removed by the game build, leaving only the fixed desk
// workers. Read their actual pivots from the same floor used for movement.
const day=Object.freeze(footprint.filter(o=>o.r===.31&&o.seat===undefined).map((o,i)=>{
 const front=(-o.z<10.24||(-o.z>14&&-o.z<16.7))?-1:1
 return resident(seated[i],o.x,o.z+.093*front,.79,.54,1.25,.55)
}))
function opening(){
 const list=day.slice()
 function musician(who,local,y,sx,sy,sz){
  const [x,,z]=onStage(local)
  list.push(resident(who,x,z,y,sx,sy,sz))
 }
 musician(['Nico','DJ','dj'],[0,0,0],.93,.55,1.81,.65)
 musician(['Lin','Cellist','cello'],[-1.54,0,.058],.8,.72,1.29,.64)
 const dancers=[[31.12,-1.79],[30.34,-2.37],[31,-4.91],[30.12,-4.32],[29.35,-2.04],[29.12,-3.93]]
 const names=['Sol','Ray','Mai','Ash','Leo','Izzy']
 dancers.forEach(([x,z],i)=>list.push(resident([names[i],'Dancer','dance'],x,z,.94,.69,1.83,.62)))
 // Reproduce the circles from life.js, including the alternate radii and
 // every sixth guest holding a host's place.
 let k=0
 for(const [x,y,angle,n,r=.69] of [
  [30.26,6.26,.43,3],[31.59,6.61,.01,2,.5],[19.84,10.92,1.5,3,.71],
  [21.79,8.83,.36,3,.76],[25.16,7.87,.5,3],[23.25,6.08,1.1,2],
  [28.18,5.37,1.55,3],[38.37,12.59,1,3]
 ]){
  for(let i=0;i<n;i++){
   const a=angle+i*2*Math.PI/n,q=r+(i%2)*.067
   const who=k%6===1?[guests[k][0],'Host','host']:guests[k]
   list.push(resident(who,x+Math.sin(a)*q,-y+Math.cos(a)*q))
   k++
  }
 }
 return Object.freeze(list)
}
const night=opening()
export const residents=party=>party?night:day

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function nearest(points,from){
 return points.reduce((a,b)=>!a||dist(b,from)<dist(a,from)?b:a,null)
}

// Dialogues point to live room objects. Only the player's explicit final
// choice triggers travel or a gesture. XP and inventory stay server-owned.
export function residentActions(s,{entry,show,click,send,me,notice,approach,people,world={}}){
 const roster=()=>typeof people==='function'?people():people||[]
 function chair(){
  const taken=new Set(roster().map(o=>o.seat))
  return nearest(seats.filter((_,i)=>!taken.has(i)&&chairAtDesk(i,world.chairs)),s)
 }
 function station(kind){
  const all=spots.filter(o=>o.kind===kind)
  const available=all.filter(o=>!roster().some(p=>p!==me&&p.seat===kind&&dist(p,o.anchor||o)<.22))
  if(kind==='plant'){
   const dry=available.filter(o=>Date.now()-(world.waters?.[spots.indexOf(o)]||0)>=45000)
   if(dry.length)return nearest(dry,me)
   return available.sort((a,b)=>(world.waters?.[spots.indexOf(a)]||0)-(world.waters?.[spots.indexOf(b)]||0))[0]
  }
  return nearest(available,me)
 }
 const to=kind=>()=>{
  const target=kind==='desk'?chair():station(kind)
  if(target)click(target)
  else notice(kind==='desk'?'All the desks are taken. Try the art books.':'That spot is busy. Try another activity.')
 }
 const sheet=(key,selected)=>()=>show(key,selected)
 const skill=key=>sheet('path',{skill:key})
 const gesture=action=>()=>{
  if(me.seat!=null)return notice('Stand up first.')
  send({type:'act',action})
 }
 const say=(line,...pairs)=>()=>show('conversation',{
  label:s.label,lines:Array.isArray(line)?line:[line],
  options:pairs.map(([label,on])=>({label,on}))
 })
 const bag=sheet('bag'),quests=sheet('quests'),music=skill('music')
 const tea=to('tea'),palm=to('plant'),desk=to('desk'),piano=to('piano')
 const print=to('printer'),paint=to('easel'),party=to('bar')
 const boost=say('Open your inventory and choose Use on the snack or drink. It adds '+bonusXP+' XP when you next earn the matching skill. You can have one bonus active at a time.',
  ['Open my inventory',bag],['Pick up a snack',to('snacks')])
 const drawing=say('Take a sketch home from the easel. Once you have 5 Art XP and 10 in 3D Printing, you get brass calipers for the Open studio quest.',
  ['Paint at the easel',paint],['Visit the printer',print],['Check my quests',quests])
 const calm=say('Water one of the plants, then join the tea circle. With 5 XP each in Botany and Meditation, you earn a jade teacup.',
  ['Water a plant',palm],['Take a cushion',tea],['Check my quests',quests])
 const rehearsal=say('People nearby can hear you play. If you want a little extra Music XP, take an iced tea from the fridge and use it before you sit down.',
  ['Play the piano',piano],['Get an iced tea',to('fridge')],['How do bonuses work?',boost])
 const stereo=say('A track change goes out to everyone. The sequencer is beside the piano, or you can change tracks at a speaker.',
  ['Go to the sequencer',to('sound')],['Find a speaker',to('speaker')],['See Music skills',music])
 const sit=say('Pick a chair that’s still up at a desk. Stay until the Focus point comes through. A first session takes '+focusMs(1)/1000+' seconds, and it gets shorter as you level up.',
  ['Find a free desk',desk],['How do I use a snack?',boost],['See Focus skills',skill('focus')])
 const pause=say('Take a free cushion by the low table. Give it '+meditationMs(1)/1000+' seconds for your first Meditation session.',
  ['Join the tea circle',tea],['How do I earn a teacup?',calm])
 const open=say('The lounge turns into a dance floor for three minutes. If there’s already a party, the cocktail tables are a good place to raise a glass.',
  ['Find a cocktail table',party],['See Hosting skills',skill('hosting')])
 const rank=me.making||1
 const design=recipes.filter(o=>rank>=o.level).at(-1)
 const choices=say('You can make the '+design.name+' at your level. It takes '+printMs(rank)/1000+' seconds. Once the machine starts, you can go do something else.',
  ['Inspect the '+design.name,sheet('printer',{item:design.name})],['Walk to the printer',print],['See other designs',skill('making')])
 const parry=say('Watch the sword hand. Parry as it starts to come forward. A good block restores stamina.'+((me.sword||1)>=moves.riposte.level?' You have 2.5 seconds to answer with a riposte.':' Riposte unlocks at Swordplay level '+moves.riposte.level+'.'),
  ['Meet the instructor',to('sword')],['See Swordplay skills',skill('swordplay')])
 const profiles={
  focus:['There’s room to work here. I usually get a snack first and use it before I take a seat.',
   ['How long is a session?',sit],['Find a free desk',desk],['Get a vegan snack',to('snacks')]],
  books:['I’ve left the art books in the lounge. You can earn Focus there while you read, even if every desk is taken.',
   ['Read an art book',to('books')],['I’d rather work at a desk',sit],['Try a drawing',drawing]],
  sketch:['I’m drawing the palm by the glass. Try drawing the gaps between the leaves first. It’s a good way to see the shape of the whole plant.',
   ['Sketch in the notebook',to('note')],['How do I keep a sketch?',drawing],['Use the whiteboard',to('board')]],
  color:['I keep changing my mind about this blue. I want to see it in the last light of the day. The window controls change the light for everyone.',
   ['Try the window controls',to('window')],['Paint at the easel',paint],['What can I keep?',drawing]],
  slides:['The laptop next to the screen controls what the whole room sees. If you’d like something on paper, the office printer makes a studio poster.',
   ['Go to the projector',to('projector')],['Print a poster',to('copier')],['What about a 3D print?',choices]],
  making:['Look at the copper vase from above. That little twist starts at the foot and goes all the way to the rim. You can turn it around in the design viewer.',
   ['What can I print?',choices],['Turn the vase around',sheet('printer',{item:'Copper vase'})],['How do I earn calipers?',drawing]],
  sword:['I’m working on the timing of my parry. The instructor will give you a practice bout if you want to try it.',
   ['When should I parry?',parry],['Visit the practice floor',to('sword')],['How do I earn a foil?',say('You need 5 Focus XP and 15 Swordplay XP for the engraved foil. A desk session and a win will do it.',['Find a free desk',desk],['Check my quests',quests])]],
  plant:['I’m checking which pots have dried out. Once you reach Botany level 2, watering a plant can give you mint tea for your next meditation.',
   ['Find a plant to water',palm],['Tell me about the tea circle',pause],['How do I earn a teacup?',calm]],
  tea:['There’s a low table out past the cocktail tables. The cushions around it are for meditation. Your shoes stay beside the rug.',
   ['How long should I sit?',pause],['Find a cushion',tea],['How do I earn a teacup?',calm]],
  pantry:['What are you working on next? A warm lunch helps with 3D printing, and an orange helps if you’re tending the plants.',
   ['Warm up lunch',to('microwave')],['Pick up an orange',to('fruit')],['How do I use them?',boost]],
  keys:['Try the piano by the painting corner. The sequencer sits just beside it if you’d like to mix a track instead.',
   ['Can anyone hear me play?',rehearsal],['Play the piano',piano],['How does the sequencer work?',stereo]],
  cello:['I’ll take the low part. If you’d like a turn on the keys, the piano is over by the easel.',
   ['Play the piano',piano],['Any rehearsal tips?',rehearsal],['How do I earn a concert poster?',say('Piano night takes 5 Music XP and 5 Hosting XP. Playing the piano and serving a drink both count.',['Play the piano',piano],['Serve a drink',party],['Check my quests',quests])]],
  dj:['The decks share a track with the speakers around the studio. Want to pick what everyone hears next?',
   ['How do I change tracks?',stereo],['Dance here',gesture('dance')],['I’d rather play the piano',rehearsal]],
  host:['Welcome in. The cocktail tables are out in the hall. Keep going past them and you’ll find the quiet end of the room.',
   ['How does hosting work?',open],['Raise a glass',party],['Where can I sit quietly?',pause]],
  dance:['Come dance here. If you need a break, there’s a tea circle at the far end of the hall.',
   ['Dance here',gesture('dance')],['Can I pick the next track?',stereo],['Take a tea break',pause]]
 }
 const [line,...options]=profiles[s.topic]
 const talk=say(line,...options)
 entry('Talk to '+s.first,()=>approach(s,talk))
 // One direct activity alongside the conversation gives repeat visitors a
 // shortcut. Dance is a local gesture and should happen beside the dancer.
 const [label,on]=options.find(([,fn])=>fn===desk||fn===palm||fn===tea||fn===party||fn===piano||fn===paint)||options[0]
 entry(label,()=>approach(s,on))
 if(day.includes(s)&&on!==desk)entry('Work nearby',()=>approach(s,desk))
}
