// What an object is. A spec is data: a name, a purpose and a few parts from a
// fixed vocabulary. Nothing in one is ever run, fetched or followed. Checks
// name the field, the limit and what was sent, so an agent can fix it alone.
import {area,assemble,crosses} from './shapes.js'
import {line} from './unfinished.js'

export const limits={parts:12,copies:24,pieces:72,tris:3200,name:32,purpose:100,wide:30,tall:45,bytes:6144,problems:8}
// color, roughness, metalness, surface, density in g/cm³, stock, workshop.
// Families decide where a part is made and which shelf it comes from.
export const palette={
 oak:['#b98850',.52,0,'wood',.7,'timber','studio'],walnut:['#6b4129',.46,0,'wood',.65,'timber','studio'],
 brass:['#c99a4b',.27,.92,'metal',8.5,'metal','studio'],steel:['#25282d',.42,.8,'metal',7.8,'metal','studio'],copper:['#b8683f',.3,.92,'metal',8.9,'metal','studio'],
 glass:['#5b4a42',.06,0,'glass',2.5,'glass','studio'],light:['#ffd29a',.4,0,'light',1,'bulbs','studio'],
 velvet:['#6d1428',.86,0,'velvet',.3,'cloth','art'],linen:['#dccbb0',.93,0,'linen',.4,'cloth','art'],
 celadon:['#7fa898',.16,0,'glaze',2.3,'clay','art'],cream:['#eadfc9',.2,0,'glaze',2.3,'clay','art'],oxblood:['#7c1f1c',.13,0,'glaze',2.3,'clay','art'],ink:['#1d2c40',.18,0,'glaze',2.3,'clay','art'],
 paper:['#efe3cc',.82,0,'paper',.8,'paper','table'],burgundy:['#7b2434',.74,0,'paper',.8,'paper','table'],
 ivory:['#e8dcc3',.44,0,'print',1.2,'filament','press'],teal:['#1f7f80',.42,0,'print',1.2,'filament','press'],amber:['#d98a2b',.36,0,'print',1.2,'filament','press'],wine:['#6f1c36',.4,0,'print',1.2,'filament','press'],graphite:['#2d3137',.46,0,'print',1.2,'filament','press'],
 crust:['#b9742f',.7,0,'crumb',.6,'pantry','kitchen'],icing:['#fbeedd',.38,0,'plain',1.1,'pantry','kitchen'],berry:['#9c1c36',.24,0,'plain',1,'pantry','kitchen'],cocoa:['#4a2417',.42,0,'crumb',.9,'pantry','kitchen'],citrus:['#e79a2c',.42,0,'plain',1,'pantry','kitchen'],
 leaf:['#5b6b34',.8,0,'crumb',.4,'tea','tea']
}
export const materials=Object.keys(palette)
const field=k=>name=>palette[name][k]
export const colorOf=field(0),surfaceOf=field(3),stockOf=field(5),shopOf=field(6)
const density=field(4),food=name=>stockOf(name)==='pantry'

// One small thing an object can do, and what it needs to be made of.
export const uses={
 glow:'A lamp. Any part made of light switches on and off.',chime:'Rings when touched. Needs a metal, glass or glazed part.',
 play:'A game for two. Needs at least two loose pieces.',eat:'Food. At least half of it comes from the pantry.',
 sip:'A pot of tea. Needs some leaf.',read:'Something to read. Needs paper.',wear:'Pinned on. No side over 9 cm.'
}
const num=(label,min,max)=>({label,min,max})
const size=num('cm',.05,45),turns=num('degrees',-360,360),offset=num('cm',-40,45)
// [required,optional] fields for each shape. Every number has one range.
const shapes={
 box:[{size:[size,size,size]},{round:num('cm',0,12)}],
 cylinder:[{r:num('cm',.1,18),h:size},{top:num('cm',.02,18),round:num('cm',0,6),wall:num('cm',.12,4),open:Boolean}],
 sphere:[{r:num('cm',.1,18)},{size:[num('cm',.1,18),num('cm',.1,18),num('cm',.1,18)]}],
 lathe:[{profile:'profile'},{curve:Boolean,wall:num('cm',.12,4),open:Boolean}],
 outline:[{points:'points',depth:size},{curve:Boolean,round:num('cm',0,3)}],
 twist:[{lobes:num('lobes',3,12),r:num('cm',.3,18),h:size},{top:num('cm',.1,18),turns:num('turns',-1.5,1.5),flute:num('',0,.7),belly:num('',-.7,1),wall:num('cm',.12,4),open:Boolean}],
 ring:[{r:num('cm',.2,18),thick:num('cm',.1,6)},{arc:num('degrees',20,360)}]
}
const common={at:[offset,offset,offset],turn:[turns,turns,turns]}
const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
// Quote only short, simple values back. Nobody else's text reaches an error.
const sent=v=>{
 if(typeof v==='number')return String(Math.round(v*1000)/1000)
 if(typeof v==='string')return /^[\w .-]{1,24}$/.test(v)?'"'+v+'"':'some text'
 if(Array.isArray(v))return v.length<=4&&v.every(n=>typeof n==='number')?'['+v.map(sent).join(',')+']':'a list of '+v.length
 return v===undefined?'nothing':v===null?'null':typeof v
}
function nearest(word,list){
 if(typeof word!=='string'||word.length>24)return
 const letters=s=>new Set(s.toLowerCase())
 const a=letters(word),score=w=>{const b=letters(w);return [...a].filter(c=>b.has(c)).length/new Set([...a,...b]).size}
 const best=list.toSorted((x,y)=>score(y)-score(x))[0]
 return score(best)>.5?best:undefined
}
const choice=(path,value,list)=>{
 const guess=nearest(value,list)
 return path+': use one of '+list.join(', ')+'.'+(guess?' Did you mean "'+guess+'"?':'')
}

function reader(){
 const problems=[],say=text=>{if(problems.length<limits.problems)problems.push(text);return undefined}
 const number=(path,v,{label,min,max})=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?Math.round(v*1000)/1000:
  say(path+': use a number from '+min+' to '+max+(label?' '+label:'')+'. You sent '+sent(v)+'.')
 const triple=(path,v,rule)=>Array.isArray(v)&&v.length===3?v.map((n,k)=>number(path+'['+k+']',n,rule[k])):
  say(path+': use three numbers [x,y,z]. You sent '+sent(v)+'.')
 function points(path,v,low,high,first){
  if(!Array.isArray(v)||v.length<low||v.length>high)return say(path+': use '+low+' to '+high+' points like [[3,0],[5,4]]. You sent '+sent(v)+'.')
  const out=v.map((p,k)=>Array.isArray(p)&&p.length===2?[number(path+'['+k+'][0]',p[0],first),number(path+'['+k+'][1]',p[1],offset)]:
   say(path+'['+k+']: use two numbers. You sent '+sent(p)+'.'))
  return out.every(p=>p&&p.every(n=>n!==undefined))?out:undefined
 }
 function read(path,v,rule){
  if(rule===Boolean)return typeof v==='boolean'?v:say(path+': use true or false. You sent '+sent(v)+'.')
  if(Array.isArray(rule))return triple(path,v,rule)
  if(rule==='profile'){
   const list=points(path,v,2,14,num('cm from the middle',0,18))
   if(!list)return
   const k=list.findIndex((p,i)=>i&&p[1]<list[i-1][1])
   if(k>0)return say(path+'['+k+']: go from bottom to top. Height '+list[k][1]+' is below '+list[k-1][1]+'.')
   if(list.at(-1)[1]-list[0][1]<.2)return say(path+': make it at least 0.2 cm tall.')
   if(!list.some(p=>p[0]>=.1))return say(path+': give at least one point a width of 0.1 or more.')
   return list
  }
  if(rule==='points'){
   const list=points(path,v,3,24,offset)
   if(!list)return
   if(list.some((p,i)=>{const q=list[(i+1)%list.length];return Math.hypot(p[0]-q[0],p[1]-q[1])<.05}))return say(path+': two neighbouring points are the same. Leave out the repeat. The shape closes itself.')
   const cross=crosses(list)
   if(cross)return say(path+': the line crosses itself between points '+cross[0]+' and '+cross[1]+'. Go around the edge once.')
   return Math.abs(area(list))<.05?say(path+': the outline has no area.'):list
  }
  return number(path,v,rule)
 }
 function part(v,k){
  const path='parts['+k+']'
  if(!plain(v))return say(path+': use an object with a shape and a material. You sent '+sent(v)+'.')
  if(typeof v.shape!=='string'||!Object.hasOwn(shapes,v.shape))return say(choice(path+'.shape',v.shape,Object.keys(shapes)))
  if(typeof v.material!=='string'||!Object.hasOwn(palette,v.material))say(choice(path+'.material',v.material,materials))
  const [needs,may]=shapes[v.shape],all={...needs,...may,...common},out={shape:v.shape,material:v.material}
  for(const key of Object.keys(v).slice(0,24))if(!['shape','material','repeat'].includes(key)&&!Object.hasOwn(all,key)){
   const known=[...Object.keys(all),'repeat'],guess=nearest(key,known)
   say(path+': a '+v.shape+' has no '+(sent(key).startsWith('"')?sent(key):'such field')+'. It takes '+known.join(', ')+'.'+(guess?' Did you mean "'+guess+'"?':''))
  }
  for(const [key,rule] of Object.entries(all)){
   if(!Object.hasOwn(v,key)){
    if(Object.hasOwn(needs,key)&&!(v.shape==='sphere'&&Object.hasOwn(v,'size')))say(path+'.'+key+': a '+v.shape+' needs this.')
    continue
   }
   out[key]=read(path+'.'+key,v[key],rule)
  }
  if(v.shape==='twist'&&out.lobes!==undefined)out.lobes=Math.round(out.lobes)
  if(out.open&&!out.wall)say(path+'.open: give it a wall thickness too, for example "wall":0.4.')
  if(v.shape==='ring'&&out.thick>=out.r*1.9)say(path+'.thick: keep it under '+Math.round(out.r*19)/10+', or the hole closes.')
  if(Object.hasOwn(v,'repeat')){
   const r=v.repeat,at=path+'.repeat'
   if(!plain(r))say(at+': use {"count":6,"ring":4} for a circle or {"count":6,"step":[2,0,0]} for a row.')
   else{
    const count=number(at+'.count',r.count,num('copies',2,limits.copies)),ring=Object.hasOwn(r,'ring'),step=Object.hasOwn(r,'step')
    if(ring===step||Object.keys(r).length!==2)say(at+': give a count and either ring or step.')
    out.repeat={count:Math.round(count||2),...(ring?{ring:number(at+'.ring',r.ring,num('cm',0,18))}:{step:triple(at+'.step',r.step,common.at)})}
   }
  }
  return out
 }
 return {problems,say,part}
}
const touching=(a,b,slack=.16)=>[0,1,2].every(q=>a.lo[q]<=b.hi[q]+slack&&b.lo[q]<=a.hi[q]+slack)
const cm=v=>Math.round(v*10)/10
function solid(spec,say){
 // Try the finest curves first. The budget is ours to meet, not the author's.
 // Check the coarsest first, so a hopeless design is built only once.
 let built=assemble(spec.parts,.16,limits.tris),detail=1
 if(built.tris<=limits.tris)for(;;detail-=.06){
  built=assemble(spec.parts,detail,limits.tris)
  if(built.tris<=limits.tris||detail<.2)break
 }
 if(built.tris>limits.tris){say('parts: this needs '+built.tris+' triangles and the limit is '+limits.tris+'. Use fewer copies or simpler shapes.');return null}
 const {pieces,size}=built
 if(size[0]>limits.wide||size[2]>limits.wide||size[1]>limits.tall)
  say('The whole object is '+size.map(cm).join(' × ')+' cm (wide, tall, deep). Keep it within '+limits.wide+' × '+limits.tall+' × '+limits.wide+'.')
 if(Math.max(...size)<2)say('The whole object is under 2 cm. Make it large enough to see.')
 // Everything must rest on the table or on something that does.
 const held=pieces.filter(p=>p.lo[1]<=.16),queue=[...held],seen=new Set(held)
 while(queue.length){const a=queue.pop();for(const b of pieces)if(!seen.has(b)&&touching(a,b)){seen.add(b);queue.push(b)}}
 const loose=pieces.find(p=>!seen.has(p))
 if(loose){
  const gap=Math.min(...[...seen].map(b=>Math.hypot(...[0,1,2].map(q=>Math.max(0,loose.lo[q]-b.hi[q],b.lo[q]-loose.hi[q])))))
  say('parts['+loose.part+']'+(loose.copy?' copy '+(loose.copy+1):'')+': it floats '+cm(gap)+' cm from the rest. Move it until it touches.')
 }
 let mass=0,x=0,z=0
 for(const p of pieces){const w=p.volume*density(spec.parts[p.part].material);mass+=w;x+=p.centre[0]*w;z+=p.centre[2]*w}
 if(!loose&&mass>0){
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity
  for(const p of held)for(let k=0;k<p.p.length;k+=3)if(p.p[k+1]<.06){a=Math.min(a,p.p[k]);b=Math.max(b,p.p[k]);c=Math.min(c,p.p[k+2]);d=Math.max(d,p.p[k+2])}
  x/=mass;z/=mass
  const past=Math.max(a-x,x-b,c-z,z-d)
  if(past>.05)say('It would tip over. Its weight sits '+cm(past)+' cm past its base. Widen the foot or move the heavy part in.')
  else if(size[1]>4&&Math.min(b-a,d-c)<Math.min(size[0],size[2])*.1)say('It would roll or fall. Its base is only '+cm(Math.min(b-a,d-c))+' cm across. Give it a flat foot.')
 }
 return {...built,detail,mass}
}

// Returns {spec,facts} or {problems}. The spec is a clean copy: only known
// fields, rounded numbers and plain text, in a stable order.
export function readSpec(input){
 const {problems,say,part}=reader()
 let bytes=Infinity
 try{bytes=JSON.stringify(input)?.length??0}catch{}
 if(!plain(input))return {problems:['Send one JSON object with name, purpose and parts.']}
 if(bytes>limits.bytes)return {problems:['The spec is too long. Keep it under '+limits.bytes+' characters.']}
 for(const key of Object.keys(input).slice(0,12))if(!['name','purpose','use','parts'].includes(key))say('Leave out '+(sent(key).startsWith('"')?sent(key):'extra fields')+'. An object has name, purpose, use and parts.')
 const name=line(input.name,limits.name),purpose=line(input.purpose,limits.purpose)
 if(!name)say('name: use 1 to '+limits.name+' plain characters, without links or credentials.')
 if(!purpose)say('purpose: say what it is for in 1 to '+limits.purpose+' plain characters, without links or credentials.')
 const {parts}=input
 if(!Array.isArray(parts)||!parts.length||parts.length>limits.parts){
  say('parts: use 1 to '+limits.parts+' parts. You sent '+sent(parts)+'.')
  return {problems}
 }
 const spec={name,purpose,use:null,parts:parts.map(part)}
 let use=input.use??null
 if(use!==null&&(typeof use!=='string'||!Object.hasOwn(uses,use)))say(choice('use',use,Object.keys(uses)))
 if(problems.length)return {problems}
 const copies=spec.parts.reduce((n,p)=>n+(p.repeat?.count||1),0)
 if(copies>limits.pieces)return {problems:['parts: '+copies+' pieces with all the copies. Keep it to '+limits.pieces+'.']}
 const lit=spec.parts.some(p=>p.material==='light')
 if(lit&&use===null)use='glow'
 spec.use=use
 const built=solid(spec,say)
 if(!built)return {problems}
 const {pieces,size}=built
 const share=test=>pieces.filter(p=>test(spec.parts[p.part].material)).reduce((n,p)=>n+p.volume,0)/pieces.reduce((n,p)=>n+p.volume,0)
 const has=(...kinds)=>spec.parts.some(p=>kinds.includes(surfaceOf(p.material)))
 if(lit&&use!=='glow')say('use: a part made of light makes this a lamp. Use "glow", or change that material.')
 if(use==='glow'&&!lit)say('use: a lamp needs at least one part made of "light".')
 if(use==='chime'&&!has('metal','glaze','glass'))say('use: a chime needs a part in brass, steel, copper, glass or a glaze.')
 if(use==='play'&&pieces.length<3)say('use: a game needs a board and at least two pieces.')
 if(use==='eat'&&share(food)<.5)say('use: at least half of something to eat comes from the pantry: '+materials.filter(food).join(', ')+'.')
 if(use!=='eat'&&share(food)>=.5)say('use: this is mostly food. Use "eat".')
 if(use==='sip'&&!spec.parts.some(p=>p.material==='leaf'))say('use: tea needs a part made of "leaf".')
 if(use==='read'&&!has('paper'))say('use: something to read needs a part in paper or burgundy.')
 if(use==='wear'&&Math.max(...size)>9)say('use: something worn stays within 9 cm. This is '+cm(Math.max(...size))+' cm.')
 if(problems.length)return {problems}
 const volumes={},bulbs=pieces.filter(p=>spec.parts[p.part].material==='light').length
 for(const p of pieces){const m=spec.parts[p.part].material;volumes[m]=(volumes[m]||0)+p.volume}
 if(bulbs>4)return {problems:['parts: '+bulbs+' lights. Keep it to 4.']}
 return {spec,facts:{size:size.map(cm),grams:Math.round(built.mass),tris:built.tris,detail:built.detail,pieces:pieces.length,volumes,bulbs}}
}

// A tone that belongs to the object: big and heavy rings low. A pentatonic
// scale means any two chimes in the room agree with each other.
export function tone({size:[w,h,d],grams}){
 const low=Math.min(1,Math.max(0,(Math.cbrt(w*h*d)-3)/22+Math.min(.35,grams/9000)))
 const step=Math.round((1-low)*15),scale=[0,2,4,7,9]
 return Math.round(196*2**((scale[step%5]+12*Math.floor(step/5))/12)*10)/10
}

// Everything an agent needs to write a good one. Served at the door and used
// by the tests, so the guide cannot drift from the rules.
export const guide={
 units:'Centimetres and degrees. x is right, y is up, z is toward you. The object is set down on the table for you.',
 spec:{name:'up to '+limits.name+' characters',purpose:'one line, up to '+limits.purpose+' characters',use:'optional, one of uses',parts:'1 to '+limits.parts+' parts'},
 part:{shape:'one of shapes',material:'one of materials',at:'[x,y,z], the middle of the part’s underside. For a sphere or a ring it is the centre.',turn:'[x,y,z] degrees, in that order',
  repeat:'{"count":6,"ring":4} sets copies in a circle, facing out. {"count":6,"step":[2,0,0]} sets them in a row.'},
 shapes:{
  box:'size [wide,tall,deep], round? softens the edges',cylinder:'r, h, top? radius at the top, round?, wall? makes it hollow, open? leaves out the floor',
  sphere:'r, or size [x,y,z] radii for an egg or a pebble',lathe:'profile [[radius,height],…] from bottom to top, curve? (true), wall?, open?',
  outline:'points [[x,y],…] around the edge as seen from the front, depth, curve? (false), round?',
  twist:'lobes, r, h, top?, turns?, flute? 0–0.7, belly? -0.7–1, wall?, open?',ring:'r, thick. It lies flat. With arc? (under 360) it stands up like a rainbow.'},
 materials:Object.fromEntries(['studio','art','table','press','kitchen','tea'].map(shop=>[shop,materials.filter(m=>shopOf(m)===shop)])),
 uses,
 limits:{size:limits.wide+' wide, '+limits.tall+' tall, '+limits.wide+' deep',copies:limits.pieces+' pieces in all'},
 advice:['Start with the silhouette. A lathe or an outline does more than five boxes.','Keep to two or three materials and let one lead.','Vary the scale: one large form, one medium, a few small details.','Let parts overlap by 0.1 or 0.2 so they read as joined.']
}
