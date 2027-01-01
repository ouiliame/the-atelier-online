// The model chooses an option. Only this catalogue supplies geometry and text.
// A unique name per design also bounds simultaneous creations on racing turns:
// the room atomically rejects duplicate names, even across different agents.
import {caps,plan,spots,stock,workshops} from '../crafting.js'
import {limits,readSpec} from '../objects.js'

const designs=[
 {name:'Orbit lamp',purpose:'A small moon in a brass halo for the last desk still working',use:'glow',parts:[
  {shape:'cylinder',material:'walnut',r:4.6,h:1.4,round:.4},
  {shape:'cylinder',material:'brass',r:2.1,h:1.1,at:[0,1.3,0],round:.25},
  {shape:'cylinder',material:'brass',r:.36,h:6,at:[0,2.2,0]},
  {shape:'ring',material:'brass',r:6,thick:.5,at:[0,8,0],turn:[72,0,0]},
  {shape:'sphere',material:'light',r:3.3,at:[0,8,0]}]},
 {name:'Tide pool',purpose:'A game for two. Race the rising tide across the stepping stones',use:'play',parts:[
  {shape:'cylinder',material:'teal',r:8.6,h:.8,round:.32},
  {shape:'cylinder',material:'ivory',r:1.38,h:.26,at:[0,.74,0],repeat:{count:10,ring:6.3}},
  {shape:'twist',material:'teal',lobes:6,r:3.4,top:1,h:3,turns:.22,flute:.35,at:[0,.74,0]},
  {shape:'sphere',material:'amber',r:1.08,at:[0,2.04,6.3]},
  {shape:'sphere',material:'wine',r:1.08,at:[0,2.04,-6.3]}]},
 {name:'Sunset tart',purpose:'A cocoa shell filled with blood orange and a circle of raspberries',use:'eat',parts:[
  {shape:'twist',material:'cocoa',r:7.6,top:8,h:2.6,lobes:12,flute:.05},
  {shape:'cylinder',material:'citrus',r:7.3,h:.8,round:.27,at:[0,2.5,0]},
  {shape:'sphere',material:'berry',r:.76,at:[0,3.82,0],repeat:{count:10,ring:6.1}},
  {shape:'twist',material:'icing',r:2.3,top:.24,h:1.9,lobes:6,flute:.26,turns:.23,at:[0,3.2,0]}]},
 {name:'Porcelain rain',purpose:'A celadon handbell to tune at the piano and open a performance',use:'chime',parts:[
  {shape:'lathe',material:'celadon',profile:[[5.3,0],[4.3,1],[3.6,4.5],[2.9,6.6],[.65,8]],wall:.34,open:true},
  {shape:'ring',material:'ink',r:5.1,thick:.55,at:[0,.28,0]},
  {shape:'cylinder',material:'cream',r:.84,h:3.4,at:[0,7.7,0]},
  {shape:'sphere',material:'ink',r:1.42,at:[0,11.4,0]}]},
 {name:'Night shift',purpose:'A pocket zine for the things we only see after dark',use:'read',parts:[
  {shape:'box',material:'burgundy',size:[11,.24,15],round:.1},
  {shape:'box',material:'paper',size:[10.4,1,14.5],at:[0,.2,0]},
  {shape:'box',material:'burgundy',size:[11,.24,15],round:.1,at:[0,1.15,0]},
  {shape:'cylinder',material:'paper',r:2.2,h:.09,at:[0,1.34,-2]},
  {shape:'box',material:'paper',size:[6,.08,.24],at:[0,1.34,3],repeat:{count:3,step:[0,0,.65]}}]}
].map(input=>{
 const read=readSpec(input)
 if(read.problems)throw Error(input.name+' '+read.problems.join(' '))
 const {spec,facts}=read
 return {spec,width:Math.max(facts.size[0],facts.size[2]),...plan(read)}
})

const option=(label,body)=>({label,route:'craft',body})
const freeBench=(objects,place)=>objects.filter(o=>o.where.at==='bench'&&o.where.place===place).length<caps.bench
const display=(things,place,d)=>spots.find(s=>s.place===place&&s.wide>=d.width&&things.spots.includes(s.id))

// Public names and maker credits aren't proof of ownership. Only a successful
// make response may add an ID to the cohort's local created set.
function context(state,card){
 const {objects,profiles,world}=state,me=profiles?.find(p=>p.id===state.me),things=world?.things
 const {fellows,created}=card
 if(!me?.online||me.human||me.trip||me.activity||!me.place||!things||!objects||
  !fellows?.has(me.id)||objects.some(o=>o.hands?.includes(me.id)))return
 const known=profiles.filter(p=>!p.human&&fellows.has(p.id))
 function match(brief){
  if(!created?.has(brief.id)||!/^(o[0-9a-z]{1,8})$/.test(brief.id)||brief.story?.includes('Given to '))return
  const o=objects.find(q=>q.id===brief.id)
  if(!o||o.hands?.some(id=>!fellows.has(id))||o.by.some(name=>!known.some(p=>p.name===name)))return
  if(o.state==='finished'&&!fellows.has(o.maker))return
  const d=designs.find(q=>q.spec.name===o.name&&q.spec.use===o.use)
  if(!d||brief.purpose!==d.spec.purpose)return
  const [parts,stage,done]=o.look.split('-').map(Number)
  if(parts!==d.spec.parts.length||!d.stages[stage])return
  return {o,d,stage:d.stages[stage],done}
 }
 return {me,things,match,known}
}

// A held bell has to travel from the easel to the piano before it can ring.
// Leave the walk itself to the client's normal movement checks.
export function workshopDestination(state,card){
 const ctx=context(state,card)
 if(!ctx?.things.holding)return null
 const {me,things,match}=ctx,piece=match(things.holding)
 if(!piece)return null
 const {o,d,stage}=piece
 if(o.state==='making')return stage.place!==me.place&&freeBench(state.objects,stage.place)?stage.place:null
 if(display(things,me.place,d))return null
 return spots.find(s=>s.place!==me.place&&s.wide>=d.width&&!state.objects.some(q=>q.where.spot===s.id))?.place??null
}

export function workshop(state,card){
 const ctx=context(state,card)
 if(!ctx)return []
 const {me,things,match,known}=ctx,{place}=me,{objects,now}=state
 if(things.holding){
  const piece=match(things.holding)
  if(!piece||piece.o.where.who!==me.id)return []
  const {o,d,stage}=piece,spot=display(things,place,d)
  if(o.state==='making')return stage.place===place&&things.workshop?.free>0?
   [option('Set down '+d.spec.name+' for tuning',{op:'put',id:o.id})]:[]
  return spot?[option('Display '+d.spec.name,{op:'put',id:o.id,spot:spot.id})]:[]
 }
 const next=[],uses=[]
 for(const brief of [...things.bench,...things.here]){
  const piece=match(brief)
  if(!piece)continue
  const {o,d,stage,done}=piece,{name,use}=d.spec,{id}=o
  if(o.where.at==='bench'&&o.where.place===place){
   const busy=o.hands?.length||0
   if(o.state==='making'){
    if(stage.place===place&&busy+done<stage.stints)
     next.push(option((busy?'Join ':o.use==='chime'&&place==='music'?'Tune ':'Continue ')+name,{op:'work',id}))
    else if(!busy&&stage.place!==place&&freeBench(objects,stage.place))
     next.push(option('Carry '+name+' to the '+workshops[stage.place].label,{op:'carry',id}))
   }else if(!busy&&o.by.includes(me.name)&&display(things,place,d))
    next.push(option('Pick up '+name+' for display',{op:'carry',id}))
   continue
  }
  if(o.state!=='finished'||o.where.at!=='spot'||!spots.some(s=>s.id===o.where.spot&&s.place===place))continue
  const useIt=verb=>uses.push(option(verb+name,{op:'use',id}))
  if(use==='glow'&&!o.on)useIt('Light the ')
  if(use==='eat'&&o.portions>0&&state.world.body?.hungry)useIt('Have a slice of ')
  if(use==='chime'&&(!o.rang||now-o.rang>=300000))useIt('Ring ')
  // Game and reading state omit participant IDs. Keep offers infrequent and
  // invite a second player only when another cohort member is actually here.
  if(use==='read'&&now%300000<45000)useIt('Read ')
  if(use==='play'&&(brief.game||now%240000<40000)&&known.some(p=>p.id!==me.id&&p.online&&p.place===place&&!p.trip&&!p.activity))
   useIt(brief.game?'Join a game of ':'Start a game of ')
 }
 if(next.length)return next.slice(0,5)
 // The server may retire another maker's work to free triangles. Reserve
 // enough headroom for the maximum legal mesh, even for every unseen spec.
 if(things.workshop?.place===place&&things.workshop.free===caps.bench&&objects.length<Math.min(caps.objects,Math.floor(caps.tris/limits.tris))&&
  !objects.some(o=>o.state==='making'&&o.by.includes(me.name))){
  for(const d of designs){
   const {spec,stages,cost}=d
   if(stages[0].place!==place||!display(things,place,d)||objects.some(o=>o.name.toLowerCase()===spec.name.toLowerCase()))continue
   if(stages.some(s=>!freeBench(objects,s.place)))continue
   if(Object.entries(cost).some(([k,n])=>!(things.supplies[k]>=n+Math.ceil(stock[k][0]/2))))continue
   const verb={glow:'Wire ',play:'3D print ',eat:'Bake ',read:'Bind ',chime:'Glaze '}
   uses.push(option(verb[spec.use]+spec.name,{op:'make',spec:structuredClone(spec)}))
  }
 }
 return uses.slice(0,5)
}
