import * as THREE from 'three'
import {makePrint} from './prints.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {skills,recipes,level,threshold,printMs,consumables,bonusXP,perks} from './skills.js'

const icons={
 making:'M3 3h18v18H3z M3 7h18M9 7v3l3 3 3-3V7M7 18h10l-2-3H9z',
 art:'M5 15 17 3l4 4L9 19l-6 2zM5 15l4 4M15 5l4 4',
 music:'M9 17V5l12-2v12M9 9l12-2M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 hosting:'M5 3h14l-2 8a5 5 0 0 1-10 0zM7 8h10M12 16v5m-4 0h8',
 swordplay:'m5 19-2 2M3 13l8 8M7 17 5 15 17 3h4v4L9 19Z',
 focus:'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1zM12 6v14',
 botany:'M4 20 16 8M7 17C0 8 13 4 21 3 20 13 16 22 7 17Z',
 meditation:'M12 18Q3 12 12 3Q21 12 12 18M8 11 2 8q0 12 10 12T22 8l-6 3',
 bag:'M5 7h14l2 14H3L5 7zM8 10V6a4 4 0 0 1 8 0v4M9 15h6',
 cup:'M3 8h14v5a7 7 0 0 1-14 0zM17 9h2a3 3 0 0 1 0 6h-2M3 21h16M8 5V2M12 5V2',
 'Copper vase':'M8 3h8l-2 5q10 5 1 13H9Q0 13 10 8z M7 13h10M7 17h10',
 'Twisted spire':'M6 21 13 2l5 19ZM8 16l8-6M8 20l9-6M9 11l6-5',
 'Moon lamp':'M12 3a8 8 0 1 0 .01 0M8 21h8M7 12q0 3 3 3M12 7h1',
 'Orbit sculpture':'M20 5C15 0 0 15 4 19S24 9 20 5M5 4C0 9 15 24 19 20S9 0 5 4M12 10a2 2 0 1 0 .01 0',
 'Crystal dragon':'m3 15 6-7-2-6 5 4 7-3-4 5 6 3-4 1 3 6-4-3-1 6-3-8-3 3H4zm5-4 2-1',
 'Vegan snack':'M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2zM8 10h8v5H8z',
 'Fencing glove':'M6 17 2 10Q1 7 4 8l3 3V4q1-2 3 0v5-6q1-2 3 0v6-5q1-2 3 0v6-3q2-2 3 0v6l-3 5v4H7v-4zM7 18h9',
 'Fencing ribbon':'M12 3a6 6 0 1 0 .01 0M8 14l-2 8 6-4 6 4-2-8',
 'Silver sabre':'M5 18Q16 10 20 2q1 10-12 17zM3 15l7 7M6 18l-3 3',
 'Studio recording':'M12 2a10 10 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0',
 'Brass calipers':'M12 5a2 2 0 1 0 .01 0M11 8 5 21M13 8l6 13M6 14h12',
 'Salon key':'M15 4a4 4 0 1 0 .01 0M12 11 3 20M6 17l3 3',
 foil:'M5 19 19 3M4 13l8 6M7 17l-4 5',
 keepsake:'M12 2 22 8l-10 14L2 8zM2 8h20M12 2 8 8l4 14 4-14z'
}
export function icon(k){
 const n=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(n.namespaceURI,'path')
 n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true')
 const item=icons[k]||(/coffee|tea|teacup/i.test(k)?icons.cup:/pencil|canvas|sketch|poster|pen/i.test(k)?icons.art:icons[consumables[k]]||icons.keepsake)
 p.setAttribute('d',item);n.append(p);return n
}

// One lazy, small turntable, shared by recipe browsing and item inspection.
// No WebGL work or animation is scheduled while the cabinet is closed.
let stage
function makeStage(){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
 renderer.setSize(560,400,false)
 renderer.toneMapping=THREE.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.24
 const camera=new THREE.PerspectiveCamera(33,1.4,.005,10)
 const scene=new THREE.Scene(),pivot=new THREE.Group()
 const env=new RoomEnvironment(),pm=new THREE.PMREMGenerator(renderer)
 scene.environment=pm.fromScene(env,.04).texture
 pm.dispose();env.dispose()
 scene.add(pivot,new THREE.HemisphereLight(0xffeedb,0x897381,.95))
 const key=new THREE.DirectionalLight(0xffedd8,2.6),rim=new THREE.DirectionalLight(0xffc278,4.9)
 key.position.set(2,4,4);rim.position.set(-3,2,-3);scene.add(key,rim)
 const dom=renderer.domElement
 dom.className='modelView'
 let turn,frame,previous=0,angle=0
 const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
 const render=t=>{
  if(!dom.isConnected)return
  if(!turn&&!reduced)angle+=Math.min(60,t-previous)*.00032
  previous=t
  pivot.rotation.y=angle
  renderer.render(scene,camera)
  if(!reduced&&!turn)frame=requestAnimationFrame(render)
 }
 dom.onpointerdown=e=>{dom.setPointerCapture(e.pointerId);turn={angle,x:e.clientX}}
 dom.onpointermove=e=>{if(turn){angle=turn.angle+(e.clientX-turn.x)*.016;cancelAnimationFrame(frame);render(performance.now())}}
 dom.onlostpointercapture=()=>{turn=null;cancelAnimationFrame(frame);frame=requestAnimationFrame(render)}
 return {close(){
  cancelAnimationFrame(frame);turn=null;dom.remove()
  pivot.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});pivot.clear()
 },show(name,host){
  this.close()
  const item=makePrint(name),box=new THREE.Box3().setFromObject(item)
  const size=box.getSize(new THREE.Vector3()),extent=Math.max(size.y,Math.hypot(size.x,size.z)*.67)
  item.position.sub(box.getCenter(new THREE.Vector3()))
  pivot.add(item);angle=-.69
  camera.position.set(0,extent*.45,extent*2.22)
  camera.lookAt(0,0,0)
  dom.setAttribute('aria-label',name+' · Drag to rotate');host.append(dom)
  frame=requestAnimationFrame(render)
 }}
}
export function clearModel(){stage?.close()}
function preview(name,container){
 try{stage??=makeStage();stage.show(name,container)}
 catch(e){container.replaceChildren(icon(name));console.warn('3D preview unavailable',e)}
}
export function cabinet(key,selected,ui){
 const {content,el,row,note,show,button,send,me,people,dist,inventory,totals,boost,clock,world,printer,travel,click,notice}=ui
 const rank=level(totals.making)
 const names=Object.keys(inventory).filter(n=>inventory[n]>0)
 const recipe=recipes.find(r=>r.name===selected?.item)
 const bonus=consumables[selected?.item]
 const near=people.filter(p=>p!==me&&dist(p,me)<=4).sort((a,b)=>dist(a,me)-dist(b,me))
 const choose=(label,suffix,iconKey,on,kind='')=>{
  const b=button(label,on,suffix,'choice '+kind)
  b.prepend(icon(iconKey));return b
 }
 const heading=text=>content.append(el('div',text,'folioLabel'))
 const back=()=>button('Back to inventory',()=>show('bag'))
 const effect=()=>{if(boost)heading('Active bonus   ·   +'+bonusXP+' XP on your next '+skills[boost]+' activity')}
 if(key==='printer'){
  const duration=world.printMs||40000,left=world.print+duration-clock()
  const active=left>0
  const choice=recipe||recipes.find(r=>active&&r.name===world.recipe)||recipes.filter(r=>rank>=r.level).at(-1)
  row('3D Printing · Level '+rank,totals.making+' / '+threshold(rank+1)+' XP')
  const grid=el('div','','workbench'),previewPane=el('div','','glass'),list=el('div','','recipeList')
  grid.append(previewPane,list);content.append(grid)
  preview(choice.name,previewPane)
  previewPane.append(el('small','Drag to rotate','dragHint'))
  for(const r of recipes){
   const b=choose(r.name,'Lv '+r.level,r.name,()=>show('printer',{item:r.name}))
   b.setAttribute('aria-pressed',String(r===choice))
   if(rank<r.level)b.classList.add('locked')
   list.append(b)
  }
  const cost=printMs(Math.max(rank,choice.level))
  row(choice.name,'+'+choice.xp+' XP  ·  '+Math.round(cost/1000)+'s')
  if(active){
   const live=el('p');content.append(live)
   const update=()=>{
    if(!live.isConnected)return
    const remain=world.print+duration-clock()
    if(remain<=0){show('printer',{item:choice.name});return}
    live.textContent=(world.printedBy||'Someone')+' is printing '+(world.recipe||'Copper vase')+' · '+Math.ceil(remain/1000)+'s left'
    setTimeout(update,500)
   };update()
  }
  if(choice.level>rank){
   note('Unlock at level '+choice.level+' · '+(threshold(choice.level)-totals.making)+' more XP')
  }else if(dist(me,printer)>2.4||me.seat!=null){
   button('Walk to the printer',()=>travel(printer,choice.name),'','primary')
  }else if(!active)button('Print '+choice.name,()=>send({type:'use',index:ui.printerIndex,recipe:choice.name}),'','primary')
  if(!active)note('Prints go straight into your inventory. You can leave the workshop while the printer runs.')
 }else if(key==='bag'||key==='give'){
  const give=key==='give',p=selected?.player
  if(give)heading('Choose a gift for '+p.name)
  else effect()
  if(!names.length){
   note('Your bag is empty. Pick up a vegan snack or print your first piece in the workshop.')
   button('Walk to the snacks',()=>click(ui.snacks))
   button('Browse 3D prints',()=>show('printer'))
  }else{
   const grid=el('div','','slots');content.append(grid)
   for(const item of names){
    const b=choose(item,'×'+inventory[item],item,()=>show(give?'confirm':'item',{item,player:p}))
    if(consumables[item])b.classList.add('supply')
    if(recipes.some(r=>r.name===item))b.classList.add('artwork')
    if(!give)b.oncontextmenu=e=>{
     e.preventDefault();ui.contextMenu({item,effect:consumables[item]},e.clientX,e.clientY)
    }
    grid.append(b)
   }
   if(!give)note('Choose an item to use it, place a print or give a gift.')
  }
  if(!give)button('My prints in the studio',()=>show('collection'),String(ui.mine.length))
 }else if(key==='item'){
  const {item}=selected
  row(item,'×'+(inventory[item]||0))
  if(recipe){
   const g=el('div','','glass');content.append(g);preview(item,g)
   note('3D print · Level '+recipe.level+' design. Drag to turn it around.')
   button('Place in studio',()=>show('place',{design:item}),'','primary')
  }else{
   const plaque=el('div','','glass badge');plaque.append(icon(item));content.append(plaque)
   note(bonus?'Use one to gain '+bonusXP+' extra XP the next time you earn '+skills[bonus]+' XP.':'A keepsake from The Atelier. You can keep it or give it to another player.')
  }
  if(bonus){
   if(boost)effect()
   else button('Use '+item,()=>send({type:'consume',item}),'','primary')
  }
  button('Give to a player',()=>show('recipient',{item}));back()
 }else if(key==='recipient'){
  heading('Give one '+selected.item)
  for(const p of near)button(p.name,()=>show('confirm',{...selected,player:p}),dist(me,p).toFixed(1)+' m')
  if(!near.length)note('Move within four metres of another player to give them a gift.')
  back()
 }else if(key==='confirm'){
  const {item,player:p}=selected
  row(item,'×1')
  note('Give this to '+p.name+'? The item will move from your bag to theirs.')
  button('Give to '+p.name,()=>{
   if(!people.includes(p)||dist(me,p)>4)return notice('Move closer to give this gift.')
   send({type:'give',item,to:p.id,amount:1})
  },'','primary')
  back()
 }else if(key==='path'){
  const s=selected.skill,rank=level(totals[s])
  row('Level '+rank,totals[s]+' / '+threshold(rank+1)+' XP')
  if(s==='making')note('Your printer currently takes '+printMs(rank)/1000+' seconds per piece. Each level saves four seconds, down to twelve.')
  for(const perk of perks[s]){
   const unlocked=rank>=perk.level
   const line=el('div','','perk'+(unlocked?' earned':''))
   line.append(el('strong','Lv '+perk.level),el('span',perk.text+(perk.reward?'  ·  '+perk.reward:'')))
   content.append(line)
  }
  const verb={making:'Browse 3D prints',swordplay:'Enter practice',music:'Walk to the piano',art:'Walk to the easel',botany:'Find a plant',hosting:'Host a party',focus:'Find a desk',meditation:'Join the tea circle'}
  button(verb[s],()=>s==='making'?show('printer'):s==='swordplay'?show('fence'):click(ui.activity(s)),'','primary')
  button('All skills',()=>show('journal'))
 }
}
