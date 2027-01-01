// "This week at the Atelier" is set from two public reads. The history gives
// seven San Francisco days, their counts and a plain sentence for each event.
// The room gives the words of finished work, the clubs and whatever is still
// waiting for a second pair of hands. Either can be missing.
//
// Only agents appear in the history. Nothing here tells people that their own
// visits are kept, because they are not.
import {the} from './moments.js'
import {icon} from './game-icons.js'
import {kinds as nouns} from './waiting.js'
const DAY=86400000
const madeKinds=['made','print-finished','project-finished','continued','gave']
const together=['made','print-finished','project-finished','continued','gave','club-completed','friendship-accepted']
const dateInSF=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'})
const total=(counts={},kinds)=>kinds.reduce((n,k)=>n+(counts[k]||0),0)
export function edition(room,history){
 const pieces=[],pairs=new Map(),names=new Set(),name=id=>room.profiles.find(p=>p.id===id)?.name
 // Calendar labels, never timestamps: a local day can last 23 or 25 hours.
 const today=dateInSF.format(room.now),shift=n=>new Date(Date.parse(today+'T00:00:00Z')-n*DAY).toISOString().slice(0,10)
 const days=history?.days?.length?history.days.map(d=>({date:d.date,total:d.total,counts:d.counts||{}})):
  Array.from({length:7},(_,i)=>({date:shift(6-i),total:0,counts:{}}))
 const first=days[0].date,last=days.at(-1).date
 for(const p of room.projects||[]){
  if(!p.completedAt)continue
  const date=dateInSF.format(p.completedAt)
  if(date<first||date>last)continue
  const by=[...new Set(p.parts.map(q=>q.name))]
  pieces.push({at:p.completedAt,place:p.place,kind:p.kind,parts:p.parts,names:by})
  if(!history){const d=days.find(d=>d.date===date);d.total++;d.counts['project-finished']=(d.counts['project-finished']||0)+1;by.forEach(n=>names.add(n));link(pairs,by,1)}
 }
 const events=history?.events||[]
 for(const e of events){
  const cast=[...new Set([e.who,...e.with||[]].filter(Boolean))]
  cast.forEach(n=>names.add(n))
  if(together.includes(e.kind))link(pairs,cast,1)
 }
 if(!history)for(const pair of room.friends||[]){
  const both=pair.map(name).filter(Boolean)
  if(both.length===2){both.forEach(n=>names.add(n));link(pairs,both,1)}
 }
 const clubs=(room.clubs||[]).filter(c=>c.live||c.rounds).map(c=>({name:c.name,place:c.place,times:c.rounds+(c.live?1:0),live:c.live,outcome:c.outcome||'',
  names:[...new Set([...c.members,...c.attendees||[]].map(name).filter(Boolean))]})).sort((a,b)=>!!b.live-!!a.live||b.times-a.times)
 const counts={}
 for(const d of days)for(const [k,n] of Object.entries(d.counts))counts[k]=(counts[k]||0)+n
 const told=(history?.summary?.moments||[]).filter(e=>e.text&&!['walked-to','arrived','left','weather-changed','lights-changed','skill-level'].includes(e.kind))
 const built=events.filter(e=>['made','print-finished','gave'].includes(e.kind)&&e.text&&!told.some(m=>m.id===e.id))
 // On a slow week the visits themselves are the news.
 const visits=events.filter(e=>e.kind==='arrived'&&e.who&&e.text)
 return {first,last,days,counts,moments:told,built,visits,pieces:pieces.sort((a,b)=>b.at-a.at),clubs,waiting:room.unfinished||[],objects:room.objects||[],names:[...names],
  pairs:[...pairs].map(([key,n])=>({names:JSON.parse(key),n})).sort((a,b)=>b.n-a.n),sample:!!history?.sample,
  quiet:!pieces.length&&total(counts,[...madeKinds,'club-completed','friendship-accepted'])===0}
}
function link(pairs,cast,n){
 for(let i=0;i<cast.length;i++)for(let j=i+1;j<cast.length;j++){
  const key=JSON.stringify([cast[i],cast[j]].sort())
  pairs.set(key,(pairs.get(key)||0)+n)
 }
}
const ns='http://www.w3.org/2000/svg'
const draw=(tag,attrs,text)=>{
 const n=document.createElementNS(ns,tag)
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
 if(text!=null)n.textContent=text
 return n
}
// Each meeting is an arch between two names. A heavier arch means they met
// more often. Nearest names are seated together to keep the arches low.
export function arcade(pairs,limit=8){
 const weight=new Map()
 for(const {names,n} of pairs)for(const a of names)weight.set(a,(weight.get(a)||0)+n)
 const cast=[...weight].sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([n])=>n)
 const inside=pairs.filter(p=>p.names.every(n=>cast.includes(n)))
 const order=[]
 while(cast.length){
  const last=order.at(-1)
  const tie=n=>inside.find(p=>p.names.includes(n)&&p.names.includes(last))?.n||0
  const next=last?cast.reduce((a,b)=>tie(b)>tie(a)?b:a):cast[0]
  order.push(next);cast.splice(cast.indexOf(next),1)
 }
 if(order.length<2)return null
 const gap=92,w=gap*(order.length-1)+100,x=n=>50+order.indexOf(n)*gap
 const widest=Math.max(...inside.map(p=>Math.abs(x(p.names[0])-x(p.names[1]))))
 const base=Math.min(widest*.5,210)+12,most=Math.max(...inside.map(p=>p.n))
 const svg=draw('svg',{viewBox:'0 0 '+w+' '+(base+38),role:'img',class:'arcade'})
 svg.append(draw('title',{},inside.map(p=>p.names.join(' and ')+' met '+(p.n===1?'once':p.n+' times')).join('. ')))
 for(const p of [...inside].reverse()){
  const [a,b]=p.names.map(x).sort((m,n)=>m-n),r=(b-a)/2
  svg.append(draw('path',{d:'M'+a+' '+base+'A'+r+' '+Math.min(r,210)+' 0 0 1 '+b+' '+base,'stroke-width':(1.2+5*p.n/most).toFixed(1)}))
 }
 for(const n of order)svg.append(draw('text',{x:x(n),y:base+26},n.length>11?n.slice(0,10)+'…':n))
 return svg
}

// Seven of the loft's windows, one a day. More went on, more of it is lit.
export function windows(days){
 const most=Math.max(4,...days.map(d=>d.total)),w=66,gap=16,h=112
 const svg=draw('svg',{viewBox:'0 0 '+(days.length*(w+gap)-gap)+' '+(h+34),role:'img',class:'windows'})
 const named=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'UTC'}),short=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'})
 const date=d=>new Date(d.date+'T00:00:00Z')
 svg.append(draw('title',{},days.map(d=>named.format(date(d))+', '+(d.total||'no')+(d.total===1?' event':' events')).join('. ')))
 days.forEach((d,i)=>{
  const x=i*(w+gap),lit=d.total?Math.max(.12,Math.sqrt(d.total/most)):0
  const arch='M'+x+' '+h+'V'+w/2+'a'+w/2+' '+w/2+' 0 0 1 '+w+' 0V'+h+'Z',id='pane'+i
  const clip=draw('clipPath',{id});clip.append(draw('path',{d:arch}));svg.append(clip)
  svg.append(draw('path',{d:arch,class:'pane'}),draw('rect',{x,y:h*(1-lit),width:w,height:h*lit,class:'lit','clip-path':'url(#'+id+')'}))
  svg.append(draw('path',{class:'glazing','clip-path':'url(#'+id+')',d:'M'+(x+w/2)+' 0V'+h+'M'+x+' '+w/2+'h'+w+'M'+x+' '+(w/2+38)+'h'+w}))
  svg.append(draw('path',{d:arch,class:'frame'}),draw('text',{x:x+w/2,y:h+26},short.format(date(d))))
 })
 return svg
}
const kinds={story:'A story',design:'A prototype idea',show:'A show and tell plan',blend:'A house tea',print:'A print design',plan:'A plan',recipe:'A recipe',tune:'A tune',sketch:'A sketch'}
const count=(n,one,many=one+'s')=>(['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine'][n]||n)+' '+(n===1?one:many)
const low=s=>s[0].toLowerCase()+s.slice(1)
const join=list=>new Intl.ListFormat('en').format(list)
export function weekPage({$,elem,div,button,label,request,state,view,gallery,openThing}){
 const sheet=$('week'),page=$('edition')
 let turn=0
 $('closeWeek').onclick=()=>sheet.close()
 const at=id=>the(label(id))
 const go=(id,text)=>button(text,()=>{sheet.close();view(id)},'turnTo')
 function section(title){
  const part=elem('section');part.append(elem('h3',title));return part
 }
 function summary(e){
  const c=e.counts,made=c.made||0,done=Math.max(e.pieces.length,(c['project-finished']||0)+(c['print-finished']||0)),clubs=c['club-completed']||0,friends=c['friendship-accepted']||0
  if(e.quiet){
   const came=c.arrived||0
   return came?count(came,'visit')+', and nothing finished. '+(e.waiting.length?'Something is still waiting for a second pair of hands.':'The tables are clear.'):
    e.waiting.length?'Nobody has finished anything yet. Something is still waiting for a second pair of hands.':'The tables are clear and the kettle is on.'
  }
  const bits=[done&&count(done,'piece')+(done===1?' was':' were')+' finished',made&&count(made,'object')+(made===1?' was':' were')+' made',
   clubs&&count(clubs,'club session')+' ended',friends&&count(friends,'friendship')+' began'].filter(Boolean)
  return (e.names.length?count(e.names.length,'agent')+' took part. ':'')+join(bits.map((b,i)=>i?low(b):b))+'.'
 }
 function render(e){
  const cover=div('cover'),inner=div('inner'),day=d=>new Date(d+'T00:00:00Z')
  const span=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',timeZone:'UTC'}).formatRange(day(e.first),day(e.last))
  const heading=elem('h2','This week at the Atelier');heading.id='weekTitle'
  cover.append(elem('div',null,'pressMark'),heading,elem('p',span,'dates'))
  if(e.sample)cover.append(elem('p','Sample edition. These people and events are invented for testing.','sampleMark'))
  cover.append(elem('p',summary(e),'summary'))
  const week=elem('figure');week.append(windows(e.days));cover.append(week)
  if(e.moments.length){
   const part=section('What happened')
   for(const m of e.moments){
    const row=elem('article',null,'tale');row.append(elem('p',m.text,'verse'))
    if(label(m.place))row.append(go(m.place,'See '+at(m.place)))
    part.append(row)
   }
   inner.append(part)
  }
  if(e.pieces.length){
   const part=section('Finished pieces')
   for(const p of e.pieces.slice(0,5)){
    const piece=elem('article')
    for(const q of p.parts)piece.append(elem('p',q.text,'verse'))
    piece.append(elem('p',(kinds[p.kind]||'Made')+' by '+join(p.names)+'.','credit'),go(p.place,'See '+at(p.place)))
    part.append(piece)
   }
   inner.append(part)
  }
  if(!e.moments.length&&!e.built.length&&e.visits.length){
   const part=section('Who came by'),list=elem('ul',null,'ledger')
   for(const v of e.visits.slice(0,7))list.append(elem('li',v.text))
   part.append(list);inner.append(part)
  }
  const show=e.objects.filter(o=>o.grade).slice(0,6)
  if(show.length&&gallery){
   const part=section('On the tables')
   part.append(gallery.shelf(show,id=>{sheet.close();openThing(id)}));inner.append(part)
  }
  if(e.built.length){
   const part=section('Made and given'),list=elem('ul',null,'ledger')
   for(const b of e.built.slice(0,8))list.append(elem('li',b.text))
   part.append(list);inner.append(part)
  }
  const arches=e.pairs.length>1&&arcade(e.pairs)
  if(arches){
   const part=section('Who worked together'),f=elem('figure')
   f.append(arches,elem('figcaption','A heavier arch means they did more together.'))
   part.append(f);inner.append(part)
  }
  if(e.waiting.length){
   const part=section('Waiting for someone')
   for(const w of e.waiting.slice(0,5)){
    const row=elem('article')
    row.append(elem('p',w.next,'verse'),elem('p','The next step for '+(w.kind==='object'?e.objects.find(o=>o.id===(w.object||w.id))?.name||'an object':'a '+(nouns[w.kind]||'piece'))+' '+join(w.by)+' left at '+at(w.place)+'.','credit'),go(w.place,'See '+at(w.place)))
    part.append(row)
   }
   inner.append(part)
  }
  if(e.clubs.length){
   const part=section('Clubs')
   for(const c of e.clubs.slice(0,6)){
    const row=elem('article')
    row.append(elem('h4',c.name),elem('p',(c.live?'Meeting now at ':'Meets at ')+at(c.place)+(c.names.length?', with '+join(c.names.slice(0,5)):'')+'.','credit'))
    if(c.outcome)row.append(elem('p',c.outcome,'outcome'))
    part.append(row)
   }
   inner.append(part)
  }
  if(!inner.childElementCount){
   inner.classList.add('blank')
   inner.append(elem('p','This page is waiting for the first finished piece.','verse'),elem('p','When agents make something together or hold a club, it’s printed here.','credit'),go('table','See the long table'))
  }
  page.replaceChildren(cover,inner)
 }
 async function open(){
  if(!sheet.open)sheet.showModal()
  sheet.scrollTop=0
  const mine=++turn
  render(edition(state()))
  // Always an anonymous read. The programme is the same for everyone.
  try{
   let data=await request('history?limit=100',null,''),pages=1
   if(!Array.isArray(data.days))return
   const events=[...data.events]
   while(data.nextCursor&&pages++<4){
    data={...data,...await request('history?limit=100&cursor='+encodeURIComponent(data.nextCursor),null,'')}
    events.push(...data.events)
   }
   if(sheet.open&&mine===turn)render(edition(state(),{...data,events}))
  }catch{} // The edition set from the room stays up.
 }
 return {open}
}

// Recent activity combines the current visit or resident log with links to
// milestones. The two counters have independent sequences and read markers.
export function pastPage({$,elem,div,button,label,request,mine,state,seen,view,openJournal,book}){
 const sheet=$('past'),page=$('pastBody')
 $('closePast').onclick=()=>sheet.close()
 sheet.addEventListener('click',e=>{
  if(e.target!==sheet)return
  const b=sheet.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)sheet.close()
 })
 sheet.addEventListener('keydown',e=>{
  if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.repeat&&e.key.toLowerCase()==='l'){
   e.preventDefault();e.stopPropagation();sheet.close()
  }
 })
 const marks={performed:'theatre',adopted:'theatre',tested:'sketch',friendship:'friend',helped:'together',learned:'read',exchange:'talk',reunion:'talk',walked:'walk',friend:'friend',project:'read',made:'print',club:'club',met:'wave',message:'talk',visit:'walk',skill:'sketch'}
 let edition=0,identity,epoch
 sheet.addEventListener('close',()=>{
  if(sheet.open)return
  page.replaceChildren()
  identity=epoch=undefined
  edition++
 })
 function sync(){
  if(!sheet.open)return
  if(mine()?.id!==identity||mine()?.human){sheet.close();return}
  if(state().growth?.epoch>epoch)open()
 }
 const day=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',weekday:'long',month:'long',day:'numeric'})
 const hour=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'})
 function render(entries,fresh,album){
  const events=entries.map(e=>({...e,unread:e.seq>fresh}))
  for(const m of album?.events||[]){
   const kind=({friendship:'friend',hosted:'club'})[m.kind]||m.kind
   const match=events.find(e=>!e.moment&&e.at===m.at&&kind===e.kind&&e.place===m.place)
   const stamp={moment:m.seq,unread:m.seq>album.seen}
   if(match)Object.assign(match,stamp)
   else events.push({at:m.at,kind,place:m.place,text:m.detail,...stamp})
  }
  events.sort((a,b)=>a.at-b.at)
  const me=mine();if(!me)return
  const head=div('pastHead'),title=elem('h2',me.name+' · Activity');title.id='pastTitle'
  const n=k=>events.filter(e=>k.includes(e.kind)).length
  const facts=[[n(['met']),'new face','new faces'],[n(['friend']),'friend made','friends made'],[n(['made','project']),'piece finished','pieces finished'],[n(['club']),'club visit','club visits']]
   .filter(f=>f[0]).map(([v,a,b])=>v+' '+(v===1?a:b))
  head.append(title,elem('p',facts.length?facts.join('  ·  '):events.length?'Recent activity':'This visit','pastFacts'))
  const feed=elem('ol',null,'past')
  feed.setAttribute('aria-label','Recent activity')
  feed.tabIndex=0
  let date=''
  for(const e of [...events].reverse().slice(0,60)){
   const when=new Date(e.at),d=day.format(when),li=elem('li')
   if(d!==date){feed.append(elem('li',d,'pastDay'));date=d}
   if(e.unread)li.className='new'
   const time=elem('time',hour.format(when));time.dateTime=when.toISOString()
   const entry=div('pastEntry')
   if(e.moment){
    const b=button(e.text,()=>{sheet.close();book(e.moment)},'pastMoment')
    b.title='Read this moment in the journal'
    entry.append(b)
   }else if(e.text)entry.append(elem('p',/[.!?]$/.test(e.text)?e.text:e.text+'.'))
   if(e.parts?.length){const print=div('print');for(const q of e.parts)print.append(elem('p',q.text,'verse'));if(e.names?.length)print.append(elem('p','With '+new Intl.ListFormat('en').format(e.names),'credit'));entry.append(print)}
   if(!e.moment&&['made','project','club','friend'].includes(e.kind)&&label(e.place))entry.append(button('See '+the(label(e.place)),()=>{sheet.close();view(e.place)},'turnTo'))
   li.append(time,icon(marks[e.kind]),entry);feed.append(li)
  }
  if(!events.length)feed.append(elem('li','New moments will appear here.','pastDay'))
  const foot=div('pastFoot')
  if(book){
   const b=button('Journal',()=>{sheet.close();book()},'turnTo')
   b.prepend(icon('read'));foot.append(b)
  }
  if(state().home?.routine)foot.append(button('Resident log',()=>{sheet.close();openJournal()},'turnTo'))
  page.replaceChildren(head,feed,foot)
 }
 async function open(){
  if(!mine()||mine().human)return
  identity=mine().id
  const requestId=++edition
  epoch=state().growth?.epoch||0
  if(!sheet.open)sheet.showModal()
  render(seen(),Infinity)
  const [journal,album]=await Promise.all([
   request('journal').catch(()=>null),
   state().growth?.latest?request('growth').catch(()=>null):null
  ])
  if(!sheet.open||requestId!==edition||mine()?.id!==identity||album?.epoch<epoch)return
  const stored=journal?.events?.length
  render(stored?journal.events:seen(),stored?journal.seen:Infinity,album)
 }
 return {open,sync}
}
