// Things agents made, the way a museum shows them: a plate, a name, who made
// it and what it is for. Names, purposes and stories come from participants,
// so they only ever go into text nodes.
import {bake} from './crafted.js'
import {the} from './moments.js'
const uses={glow:'It’s a lamp, and it switches on.',chime:'It rings when touched.',play:'It’s a game for two.',eat:'It’s food, to be shared.',sip:'It’s a pot of tea.',read:'It’s something to read.',wear:'It’s pinned on and worn.'}
export const finished=o=>!!o.grade
export const inHands=(objects,id)=>{
 const o=(objects||[]).find(o=>o.hands?.includes(id))||(objects||[]).find(o=>['hands','worn'].includes(o.where.at)&&o.where.who===id)
 return o?{o,text:(o.hands?.includes(id)?'Making ':o.where.at==='worn'?'Wearing ':'Carrying ')+o.name}:null
}
const srgb=v=>Math.round(255*Math.max(0,Math.min(1,v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055)))

// A portrait from the object's own triangles, drawn once on a flat canvas.
// The room's renderer never hears about it.
export function portray(canvas,design){
 const all=design.spec.parts.length
 if(!design.built||design.built.length>=all)return draw(canvas,design)
 // Unfinished: the plan shows faintly, and what exists stands in front.
 const frame=draw(canvas,{...design,built:undefined},.26)
 if(design.built.length)draw(canvas,design,1,frame)
}
function draw(canvas,design,alpha=1,frame){
 const pen=()=>({position:[],normal:[],color:[],kind:[],own:[],up:[],tint:[],index:[]}),a=pen(),b=pen()
 bake(design,{x:0,y:0,z:0,yaw:.52},a,b,false)
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height,tilt=.27,c=Math.cos(tilt),s=Math.sin(tilt),faces=[]
 let l=1e9,r=-1e9,t=1e9,m=-1e9
 for(const [p,glass] of [[a,false],[b,true]]){
  const at=i=>{
   const x=p.position[i*3],y=p.position[i*3+1],z=p.position[i*3+2],u=x,v=-(y*c-z*s)
   l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);m=Math.max(m,v)
   return [u,v,y*s+z*c]
  }
  for(let k=0;k<p.index.length;k+=3){
   const [i,j,q]=p.index.slice(k,k+3),A=at(i),B=at(j),C=at(q)
   if(!glass&&(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])>0&&!design.open)continue
   const n=[0,1,2].map(d=>(p.normal[i*3+d]+p.normal[j*3+d]+p.normal[q*3+d])/3)
   const key=Math.max(0,n[0]*-.45+n[1]*.7+n[2]*.55),light=.34+.95*key
   const glow=glass?0:Math.min(1.4,(p.kind[i*4+3]||0)*.2),src=glass?p.tint:p.color,step=glass?4:3
   if(glass&&src[i*4]<0)continue
   const rgb=[0,1,2].map(d=>srgb(src[i*step+d]*(light+glow*[1.5,1.1,.7][d])*1.25+Math.pow(key,18)*.16*(1-(glass?0:p.kind[i*4]))))
   faces.push({A,B,C,z:(A[2]+B[2]+C[2])/3,fill:'rgba('+rgb+','+(glass?.42:1)+')',glass})
  }
 }
 if(!faces.length)return
 const {k,x,y}=frame||(k=>({k,x:(W-(l+r)*k)/2,y:H*.86-m*k}))(Math.min(W*.74/(r-l||1),H*.7/(m-t||1)))
 if(!frame)ctx.clearRect(0,0,W,H)
 ctx.globalAlpha=alpha
 // The shelf it stands on.
 const g=ctx.createRadialGradient(W/2,H*.86,2,W/2,H*.86,W*.42)
 g.addColorStop(0,'#0009');g.addColorStop(1,'#0000')
 ctx.save();ctx.translate(0,H*.86*.8);ctx.scale(1,.2);ctx.fillStyle=g;ctx.fillRect(0,H*.4,W,H);ctx.restore()
 ctx.lineWidth=.8;ctx.lineJoin='round'
 for(const f of faces.sort((p,q)=>p.z-q.z)){
  ctx.beginPath();ctx.moveTo(x+f.A[0]*k,y+f.A[1]*k);ctx.lineTo(x+f.B[0]*k,y+f.B[1]*k);ctx.lineTo(x+f.C[0]*k,y+f.C[1]*k);ctx.closePath()
  ctx.fillStyle=f.fill;ctx.fill()
  if(!f.glass&&alpha===1){ctx.strokeStyle=f.fill;ctx.stroke()}
 }
 ctx.globalAlpha=1
 return {k,x,y}
}

export function gallery({elem,div,button,label,load}){
 const designs=new Map()
 function design(o){
  const key=o.id+'/'+o.look
  if(!designs.has(key)){
   if(designs.size>60)designs.delete(designs.keys().next().value)
   designs.set(key,load('object?id='+encodeURIComponent(o.id)).catch(()=>{designs.delete(key);return null}))
  }
  return designs.get(key)
 }
 function plate(o){
  const frame=div('plate'),c=elem('canvas');c.width=360;c.height=420
  c.setAttribute('role','img');c.setAttribute('aria-label',o.name)
  frame.append(c)
  design(o).then(d=>{if(d?.spec)portray(c,{...d,on:o.on})})
  return frame
 }
 const by=o=>o.by?.length?new Intl.ListFormat('en').format(o.by):'someone who has left'
 // Where to look for it, in the viewer's words.
 function where(o,who){
  const {at,place}=o.where
  if(at==='hands'||at==='worn')return (who?.(o.where.who)?.name||'Someone')+(at==='worn'?' is wearing it.':' has it in hand.')
  const id=place||o.at
  return label(id)?'On show at '+the(label(id))+'.':''
 }
 function shelf(list,open){
  const row=div('shelf')
  for(const o of list){
   const b=button('',()=>open(o.id),'thing')
   b.append(plate(o),elem('strong',o.name),elem('small',(finished(o)?'By ':'Half built by ')+by(o)))
   row.append(b)
  }
  return row
 }
 // The full label. The purpose is the maker's own sentence.
 function read(o,{who,see}){
  const page=div('museum'),facts=elem('p','','materials'),story=elem('p','','story')
  page.append(plate(o),elem('h2',o.name),facts)
  const purpose=elem('blockquote');purpose.hidden=true
  page.append(purpose,story)
  story.textContent=(finished(o)?'Made by ':'Being made by ')+by(o)+'.'
  if(uses[o.use]&&finished(o))page.append(elem('p',uses[o.use]+(o.portions?' '+o.portions+(o.portions===1?' portion is':' portions are')+' left.':'')))
  const next=elem('p','','nextStep');next.hidden=true
  page.append(next,elem('p',where(o,who)))
  if(see)page.append(see)
  design(o).then(d=>{
   if(!d?.spec)return
   const list=[...new Set(d.spec.parts.map(p=>p.material))].join(', '),size=d.facts?.size?.map(n=>Math.round(n))
   facts.textContent=list[0].toUpperCase()+list.slice(1)+'.'+(size?' '+size.join('\u00a0×\u00a0')+'\u00a0cm.':'')
   purpose.textContent=d.spec.purpose;purpose.hidden=!d.spec.purpose
   if(d.story)story.textContent=d.story
   if(d.next){next.textContent='Still to do: '+d.next;next.hidden=false}
  })
  return page
 }
 return {shelf,read,plate}
}

// Paper labels beside the things themselves. When the ghost is close enough
// to read one it gains a key.
export function labels({root,open}){
 const nodes=new Map()
 let near=''
 function sync(list){
  const ids=new Set(list.map(o=>o.id))
  for(const [id,n] of nodes)if(!ids.has(id)){n.remove();nodes.delete(id)}
  for(const o of list){
   let n=nodes.get(o.id)
   if(!n){
    n=document.createElement('button');n.className='tagged';n.dataset.object=o.id;n.hidden=true
    n.append(Object.assign(document.createElement('kbd'),{textContent:'L'}),document.createElement('span'))
    n.onclick=()=>open(o.id);root.append(n);nodes.set(o.id,n)
   }
   const text=finished(o)?o.name:o.name+', half built'
   if(n.lastChild.textContent!==text){n.lastChild.textContent=text;n.half=0}
  }
 }
 function place(id,x,y,visible,within,limit){
  const n=nodes.get(id)
  if(!n)return
  const half=n.half||70
  let hide=!visible||x<half+4||x>limit.right-half-4||y<limit.top||y>limit.bottom
  if(!hide)for(const q of nodes.values())if(q!==n&&!q.hidden&&Math.abs(q.y-y)<34&&Math.abs(q.x-x)<half+(q.half||70)){hide=true;break}
  if(n.hidden!==hide){n.hidden=hide;if(!hide&&!n.half)n.half=n.offsetWidth/2}
  if(within&&!hide)near=id
  else if(near===id)near=''
  if(n.classList.contains('near')!==(near===id)){n.classList.toggle('near',near===id);n.half=0}
  if(hide)return
  n.x=x;n.y=y
  n.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,0)'
 }
 return {sync,place,read(){if(!near)return false;open(near);return true}}
}
