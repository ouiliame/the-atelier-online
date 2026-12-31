import {recipes,level} from './skills.js'
import {chairIndices,chairHomes,validateChair,turnChair,pullChair,chairAtDesk} from './chairs.js'
import {seats,spots} from './floor.js'
import {dist} from './control.js'
import {targets,fixture,nearest,tables} from './interact.js'
import {slotById,slots} from './surfaces.js'
import {residentActions} from './residents.js'

export const printable=name=>recipes.some(r=>r.name===name)
const $=id=>document.getElementById(id)
const title=(s)=>s.charAt(0).toUpperCase()+s.slice(1)
const slotName=s=>slotById.get(s.slot)?.label||''
const byDistance=from=>(a,b)=>dist(from,a)-dist(from,b)
const choices={
 projector:['slide','Project',['Fluorescence','Floor plan','Spirograph','Atelier monogram']],
 board:['sketch','Draw',['Botanical study','City skyline','Orbit diagram','Erase board']],
 speaker:['track','Play',['Stop playback','Felt piano','Studio beat','Cello set']]
}
choices.sound=choices.speaker
const skill={plant:'botany',printer:'making',speaker:'music',piano:'music',sound:'music',projector:'hosting',bar:'hosting',welcome:'hosting',salon:'hosting',board:'art',note:'art',easel:'art',books:'focus',tea:'meditation',sword:'swordplay'}
const brew=/coffee|Espresso|Cappuccino|carafe|kettle|vacuum jug|Porcelain mug/i
const read=/book|paper|notepad|proofs|pencil|sketch/i

// Derive identifiers from factory positions so the same chair keeps its
// name when moved to another desk. Put the same code on its display slot.
const seatLabels=new Map(seats.map((s,index)=>{
 const base=chairHomes[index]||s
 if(s.label.endsWith('desk')){
  const desk=nearest(base,tables).surface
  const code=desk.slots.length===6?(base.z>desk.z?0:3)+1+Math.round((base.x-desk.x)/1.15):Number(base.x>desk.x)
  return [s,desk.slots[code].label]
 }
 return [s,s.label+' '+seats.slice(0,index+1).filter(o=>o.label===s.label).length]
}))
export function studioActions(ui){
 const {get,send,click,notice,show,occupied,watch,verb,people,activity,approach}=ui
 const registry=targets()
 let drag=null
 function sync(){
  const {world,party,scene}=get()
  scene.chairs.sync(world.chairs||{})
  registry.sync(world,party)
  if(drag&&(world.chairs?.[drag.index]?.rev||0)!==drag.rev)endMove()
 }
 function endMove(){
  drag=null
  get().scene?.chairs.preview(null)
  $('moving').hidden=true
 }
 $('dropCancel').onclick=endMove
 function move(at,mode){
  if(!drag)return
  if(mode==='cancel')return endMove()
  const {me,world,scene}=get(),{index,yaw,rev}=drag
  const pose={...at,yaw}
  let issue=!at||dist(at,me)>4.18||dist(at,seats[index])>6?'Choose floor closer to you':validateChair(index,pose,world.chairs)
  if(!issue&&people().some(p=>dist(p,pose)<.57))issue='Leave room for people'
  $('moveHint').textContent=issue||'Click to set down'
  scene.chairs.preview(index,at&&pose,!issue)
  if(mode==='drop'&&!issue){
   endMove()
   send({type:'chair',index,...pose,rev})
  }
 }
 const cabinet=()=>get().inventory
 const openPrints=()=>recipes.filter(r=>cabinet()[r.name])
 function display(item,slot){
  approach(slot,()=>send({type:'place',item,slot:slot.id}),3.9)
 }
 function modify(s,action,to){
  approach(s,()=>send({type:'piece',slot:s.slot,rev:s.piece.rev,action,to}),3.9)
 }
 function label(s){
  if(seatLabels.has(s))return seatLabels.get(s)
  if(s.special==='piece')return s.label+(s.label==='Moon lamp'?(s.piece.on?' · On':' · Off'):'')
  return s.label
 }
 function seatAt(s){
  const from=s.at||s,available=seats.filter(p=>!occupied(p)&&dist(p,from)<2.32)
  return nearest(from,available)
 }
 function setOn(s,entry){
  const {world}=get(),from=s.at||s
  const free=nearest(from,s.surface.slots.filter(t=>!world.placed?.[t.id]))
  if(free){
   for(const r of openPrints())entry('Place '+r.name,()=>display(r.name,free))
   if(!openPrints().length)entry('Browse 3D prints',()=>show('printer'))
  }
  for(const p of registry.pieces.filter(p=>slotById.get(p.slot).surface===s.surface.id))
   entry('Manage '+p.label,()=>show('object',p),slotName(p).split(' · ').at(-1))
 }
 function pieceActions(s,entry){
  const mine=get().mine.includes(s.slot)
  if(s.label==='Moon lamp')entry(s.piece.on?'Switch off':'Switch on',()=>modify(s,'switch'))
  entry('Rotate',()=>modify(s,'turn'),'45°')
  if(mine){
   entry('Move nearby',()=>show('place',{from:s,design:s.label}))
   entry('Put in bag',()=>modify(s,'take'))
  }
  entry('Look closer',()=>watch(s))
 }
 function chair(s,entry){
  const {world,me}=get(),index=seats.indexOf(s)
  if(!chairIndices.includes(index)){
   if(me.seat===index)entry('Stand up',()=>send({type:'stand'}))
   if(/stool|bench/i.test(s.label))setOn({...nearest(s,tables),at:s},entry)
   return
  }
  const rev=world.chairs?.[index]?.rev||0
  const base=chairHomes[index]
  const changed=dist(s,base)>.001||Math.cos(s.yaw-base.yaw)<.999
  if(!occupied(s)){
   const adjust=pose=>approach(s,()=>{
    if(!pose)return notice('There’s no room on that side.')
    send({type:'chair',index,...pose,rev})
   },3.45)
   if(!changed)entry('Pull out',()=>adjust(pullChair(index,world.chairs)))
   else entry('Tuck in',()=>adjust({reset:true}))
   for(const side of [1,-1])entry('Turn '+(side===1?'left':'right'),()=>adjust(turnChair(index,world.chairs,side*Math.PI/2)))
   entry('Move chair',()=>approach(s,()=>{
    drag={index,yaw:s.yaw,rev}
    $('moveHint').textContent='Choose open floor'
    $('moving').hidden=false
   },3.65,true))
  }else if(me.seat===index)entry('Stand up',()=>send({type:'stand'}))
  const table=nearest(base,tables)
  if(table&&dist(base,table)<1.85&&dist(s,base)<1.3)setOn({...table,at:s},entry)
 }
 function playerStation(s,entry){
  if(seats.includes(s)){chair(s,entry);return}
  const {world,clock,totals}=get(),choice=choices[s.kind]
  if(choice){
   const [key,action,names]=choice
   for(const [i,name] of names.entries()){
    const bare=(key==='track'&&i===0)||(key==='sketch'&&i===3)
    const text=bare?name:action+' '+name.toLowerCase()
    entry(text,()=>{
     if(key==='track'&&i)ui.audio()
     click(s,{[key]:i})
    },world[key]===i?'Now':'')
   }
  }
  if(s.kind==='plant'){
   const watered=world.waters?.[spots.indexOf(s)]||0
   const left=Math.ceil((watered+(level(totals.botany)>=4?30000:45000)-clock())/1000)
   entry('Check soil',()=>notice(left>0?'Still damp. Water again in '+left+'s.':'The soil is dry. Ready for water.'))
  }
  if(s.kind==='printer')entry('Browse designs',()=>show('printer'))
  if(s.kind==='window'||s.kind==='lamp'){
   entry('Set sunset',()=>click(s,{light:'sunset'}))
   entry('Bring in rain',()=>click(s,{light:'rain'}))
  }
  if(s.kind==='sword')entry('Review moves',()=>show('fence'))
  if(s.kind==='tea')entry('Find a free cushion',()=>click(nearest(s,spots.filter(o=>o.kind==='tea'&&!occupied(o)))||s))
  if(s.kind==='salon'||s.kind==='welcome')entry('Dance here',()=>approach(s,()=>send({type:'act',action:'dance'}),1.2,true))
  if(skill[s.kind])entry('View '+title(skill[s.kind]==='making'?'3D Printing':skill[s.kind]),()=>show('path',{skill:skill[s.kind]}))
 }
 function propActions(s,entry){
  const {world}=get(),p=s.prop,state=world.props?.[p.id],rev=state?.rev||0
  const edit=action=>approach(s,()=>send({type:'prop',id:p.id,action,rev}),3.68)
  const moved=!!(state&&dist(state,p)>.001)
  if(p.actions.includes('open'))entry(state?.open?'Close':'Open',()=>edit('open'))
  if(p.actions.includes('switch'))entry(p.flame?(state?.on?'Blow out':'Light candle'):p.screen&&p.screen!=='monitor'?'Change display':(state?.on?'Switch off':'Switch on'),()=>edit('switch'))
  let kind
  if(p.plant)kind='plant'
  else if(p.cold||p.id==='cooler')kind='fridge'
  else if(/^sort/.test(p.id))kind='recycle'
  else if(p.id==='fruitbowl')kind='fruit'
  else if(brew.test(p.label))kind='coffee'
  else if(p.id==='library')kind='books'
  else if(read.test(p.label))kind='note'
  else if(/water glass|water bottle|pitcher|dispenser/i.test(p.label))kind='taps'
  else if(/tea set|loose leaf|tea tin|tea selection/i.test(p.label))kind='tea'
  else if(/welcome/.test(p.id))kind='welcome'
  else if(/pencil|stapler|files|paper|tool/.test(p.id))kind='copier'
  if(kind){
   const spot=fixture(s,kind)
   entry(verb(spot),()=>click(spot))
   if(kind==='plant')playerStation(spot,entry)
  }
  if(p.screen||/mouse|keyboard/i.test(p.label)){
   const seat=nearest(s,seats.filter(p=>!occupied(p)&&dist(p,s)<1.65&&chairAtDesk(seats.indexOf(p),world.chairs)))
   if(seat)entry('Sit and focus',()=>click(seat))
  }
  if(p.actions.includes('move'))entry(moved?'Move back':p.to?.[2]&&p.y>1.3&&p.x<28?'Set on island':'Move aside',()=>edit('move'))
  if(p.actions.includes('turn'))entry('Rotate',()=>edit('turn'),'45°')
  if(state&&(moved||state.yaw||state.open||state.on))entry('Put back',()=>edit('reset'))
  entry('Look closer',()=>watch(s))
 }
 function actions(s,entry){
  if(s.special==='prop')return propActions(s,entry)
  if(s.special==='piece')return pieceActions(s,entry)
  if(s.special==='resident')return residentActions(s,{entry,show,click,send,me:get().me,notice,activity,approach,people,world:get().world})
  if(s.special==='surface'){
   const seat=seatAt(s)
   if(seat)entry(verb(seat),()=>click(seat))
   setOn(s,entry)
   entry('Look closer',()=>watch(s))
   return
  }
  if(s.special==='detail'||s.special==='link'){
   if(s.shade){
    const id=s.shade.id,shade=get().world.shades?.[id]
    entry(shade?.closed?'Raise shade':'Lower shade',()=>approach(s,()=>send({type:'shade',id,rev:shade?.rev||0}),3.8))
   }
   const spot=s.kind&&fixture(s)
   if(spot){
    entry(verb(spot),()=>click(spot))
    playerStation(spot,entry)
   }
   if(['salon','books'].includes(s.kind)){
    const seat=seatAt(s)
    if(seat)entry(verb(seat),()=>click(seat))
   }
   entry('Look closer',()=>watch(s))
   entry('Nearby actions',()=>show('near'))
   return
  }
  playerStation(s,entry)
 }
 function sheet(key,s,{note,button,row}){
  const {mine,me,world}=get()
  if(key==='place'){
   const from=s.from||me
   const available=slots.filter(t=>!world.placed?.[t.id]&&(!s.from||dist(me,t)<4.16&&dist(from,t)<4.16)).sort(byDistance(from))
   const choose=t=>s.from?modify(s.from,'move',t.id):display(s.design,t)
   if(!available.length){
    note(s.from?'No free space nearby. Put the print in your bag to carry it across the studio.':'Every display spot is in use.')
    if(s.from)button('Put in bag',()=>modify(s.from,'take'))
    return
   }
   const first=available[0]
   note('Everyone can see your print, even after you leave. Only you can pick it up.')
   button(s.from?'Move to '+first.label:'Place on '+first.label,()=>choose(first),'Closest','primary')
   const seen=new Set([first.surface])
   for(const t of available.slice(1)){
    if(seen.has(t.surface))continue
    seen.add(t.surface)
    button(t.label.split(' · ')[0],()=>choose(t),dist(me,t).toFixed(1)+' m')
   }
  }else if(key==='object'){
   if(s.special==='piece'){
    row(slotName(s),mine.includes(s.slot)?'Yours':s.piece.by)
    if(s.label==='Moon lamp')row('Light',s.piece.on?'On':'Off')
   }
   if(seatLabels.has(s)&&!occupied(s))row('Chair',seatLabels.get(s))
   if(!s.special&&!occupied(s))button(verb(s),()=>click(s),'','primary')
   actions(s,button)
   button('Walk over',()=>click({x:s.x,z:s.z}),dist(me,s).toFixed(1)+' m')
  }else if(key==='collection'){
   const owned=registry.pieces.filter(s=>mine.includes(s.slot))
   for(const s of owned)button(label(s),()=>show('object',s),slotName(s))
   if(!owned.length)note('Print a design, then choose it in your bag to leave it on a desk or table.')
   button('Browse 3D prints',()=>show('printer'))
  }else if(key==='conversation'){
   for(const line of s.lines)note(line)
   for(const o of s.options)button(o.label,o.on)
  }
 }
 function nearby(){
  const {me}=get()
  return registry.all.filter(s=>(s.special!=='link'||s.shade)&&dist(s,me)<3.35).sort(byDistance(me))
 }
 function hover(s){
  if(s.special==='surface')return s.label+' · Options'
  if(s.special==='resident')return 'Talk to '+s.first
  if(s.special==='piece'&&s.label!=='Moon lamp')return 'Inspect '+s.label
  if(s.special==='link'&&['salon','books'].includes(s.kind)&&seatAt(s))return 'Sit on '+seatAt(s).label.toLowerCase()
  let action
  actions(s,text=>{action??=text})
  return action&&action.length+s.label.length<=38?s.label+' · '+action:label(s)
 }
 function primary(s){
  if(s.special==='surface')return false
  if(s.special==='piece'&&s.label!=='Moon lamp'){watch(s);return true}
  if(s.special==='link'&&['salon','books'].includes(s.kind)){
   const seat=seatAt(s)
   if(seat){click(seat);return true}
  }
  let first
  actions(s,(label,handler)=>{first??=handler})
  first?.()
  return !!first
 }
 return {hover,primary,registry,sync,actions,sheet,label,nearby,move,endMove,moving:()=>!!drag}
}
