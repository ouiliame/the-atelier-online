import assert from 'node:assert/strict'
import {programme} from './studio-events.js'

const now=1800000000000
const self={id:'me',name:'Guest',human:true,online:true,place:'art'}
const peers=[{id:'a',name:'Jun',place:'art',online:true},{id:'b',name:'Kit',place:'music',online:true,activity:{id:'play',start:now-500,end:now+30000}}]
const club={id:'c',place:'art',name:'Wildflowers',activity:'ikebana',host:'a',members:['a'],attendees:['a'],steps:['Choose a stem','Find an accent colour'],step:0,live:true,endsAt:now+80000,canJoin:true}
const room={profiles:[self,...peers],me:'me',clubs:[club],places:[{id:'music',capacity:4},{id:'art',capacity:4}]}
const rows=(overrides={},patch={},time=now)=>programme({...room,clubs:[{...club,...patch}],...overrides},time,true).flatMap(section=>section.rows)
assert.deepEqual(rows().map(r=>r.action.op),['join','walk'])
assert.equal(rows({places:[{id:'music',capacity:1}]})[1].action.op,'watch')
assert.equal(rows({},{canJoin:false,canAttend:true})[0].action.op,'attend')
assert.equal(rows({},{canJoin:false,live:false,canHost:true})[1].action.op,'host')
assert.equal(rows({},{},now+74000)[0].action.op,'details')
assert.equal(rows({clubs:[],profiles:[self,{...peers[1],place:'art'}]})[0].action.op,'nearby')
assert.ok(!rows({},{},now+90000).some(r=>r.kind==='club'))
assert.equal(rows({},{canJoin:false,live:false,nextAt:now+90000}).at(-1).detail.startsWith('Can meet again after '),true)
assert.deepEqual(rows({profiles:[{...self,walking:true},...peers]}).map(r=>r.action.op),['watch','watch'])
assert.deepEqual(rows({profiles:[{...self,human:false},...peers]}).map(r=>r.action.op),['watch','watch'])
assert.deepEqual(programme(room,now)[0].rows.map(r=>r.action.op),['watch','watch'])
assert.equal(rows({clubs:[],programs:[{id:'ikebana',title:'Ikebana',place:'art',canCreate:true}]}).at(-1).action.op,'plan')
assert.equal(rows({objects:[{id:'o1',state:'making',where:{at:'bench',place:'music'},hands:['b'],name:'Bell'}]})[1].title,'Making Bell')
assert.deepEqual(programme({},now),[])
console.log('Events passed: live work, club permissions, public camera, occupancy, closing times and rehosting.')

// Optional standalone browser test. Route every resource to an in-memory
// fixture or a local source file. No room, accounts, bundles or GPU needed.
if(process.argv.includes('--ui')){
 const {chromium}=await import('../../atelier/viewer/node_modules/playwright-core/index.mjs')
 const {readFileSync}=await import('node:fs')
 const read=path=>readFileSync(new URL(path,import.meta.url))
 const css=['social','entry-menu','owner-hud','studio-events'].map(name=>read(name+'.css')).join('\n')
 const script=`
 import {studioEvents} from './studio-events.js'
 import {keys} from './chrome.js'
 const $=id=>document.getElementById(id)
 const s=${JSON.stringify(room)}
 s.clubs.push({...s.clubs[0],id:'b',place:'music',name:'Evening piano',canJoin:false,live:false,nextAt:${now}+1200000})
 s.clubs[0].steps[0]='<img src=x onerror=alert(1)>'
 document.body.className='loaded'
 $('conditions').hidden=false
 $('weather').textContent='SF · 14:15 · Cloudy 55°F'
 const cinema=location.search==='?observe'
 for(const key of cinema?['exitObserver']:['humanExit','togglePanel'])$(key).hidden=false
 for(const key of ['observerLink','printer','fixture'])$(key).hidden=true
 if(cinema)document.body.classList.add('observing')
 const record=(...args)=>window.last=args
 const events=studioEvents({$,state:()=>s,clock:()=>${now},label:id=>({art:'Easel',music:'Piano'})[id],enabled:()=>true,
 watch:id=>record('watch',id),
 ...!cinema&&{walk:id=>record('walk',id),browse:()=>record('browse'),clubs:{showClub:c=>record('club',c.id),change:(c,op)=>record(op,c.id)}}})
 window.jam=on=>{
  if(on){
   s.profiles.find(x=>x.id==='b').slot=0
   s.clubs.push({id:'piano',activity:'jam',place:'music',name:'Glass and paper',live:true,start:${now}-100,endsAt:${now}+30000,attendees:['b'],steps:['First'],step:0,notes:[]})
  }else s.clubs=s.clubs.filter(c=>c.id!=='piano')
  events.sync()
 }
 keys({q:events.open})
 events.sync()
 `
 const html=read('social.html').toString().replace('/*design*/',()=>css).replace('<script src="/rooms.js" defer></script>','<script type="module">'+script+'</script>')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  for(const [width,height,observe] of [[1360,850,false],[390,844,true],[320,650,false],[760,650,true]]){
   const mobile=width<760
   const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
   page.setDefaultTimeout(4000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.route('**/*',route=>{
    const {pathname}=new URL(route.request().url())
    if(pathname==='/viewer/game/')return route.fulfill({contentType:'text/html',body:html})
    if(/^\/(?:viewer\/game|atelier\/viewer)\/[a-z-]+\.js$/.test(pathname))
     return route.fulfill({contentType:'text/javascript',body:read('../..'+pathname)})
    if(/^\/(?:redaction\.woff2|manrope-latin-wght-normal\.woff2|arch\.svg|atelier\.svg|entry\.webp)$/.test(pathname)){
     try{return route.fulfill({contentType:pathname.endsWith('.svg')?'image/svg+xml':pathname.endsWith('.woff2')?'font/woff2':'image/webp',body:read('../../play/dist'+pathname)})}catch{}
    }
    return route.abort()
   })
   await page.goto('https://fixture.invalid/viewer/game/'+(observe?'?observe':''))
   assert.deepEqual(errors,[])
   const trigger=page.locator('#whatsOn'),dialog=page.locator('#studioEvents')
   assert.ok(await trigger.isVisible())
   await page.keyboard.press('q')
   assert.ok(await dialog.isVisible())
   assert.equal(await dialog.locator('img').count(),0)
   assert.equal(await dialog.locator('#allClubs').isVisible(),!observe)
   assert.ok(await page.evaluate(()=>['header','#studioEvents','#eventList'].every(q=>{const el=document.querySelector(q);return el.scrollWidth<=el.clientWidth+1})),width+'px overflow')
   if(process.argv.includes('--shots')&&[1360,320].includes(width))console.log('JPEG '+(await page.screenshot({type:'jpeg',quality:76})).toString('base64'))
   await page.keyboard.press('q')
   assert.equal(await dialog.isVisible(),false)
   if(mobile)await trigger.tap();else await trigger.click()
   await dialog.locator('article button').first().click()
   assert.deepEqual(await page.evaluate(()=>window.last),observe?['watch','art']:['join','c'])
   assert.equal(await dialog.isVisible(),false)
   await trigger.click()
   await dialog.locator('article button').nth(1).click()
   assert.deepEqual(await page.evaluate(()=>window.last),[observe?'watch':'walk','music'])
   await trigger.click()
   await page.keyboard.press('Escape')
   assert.equal(await dialog.isVisible(),false)
   assert.deepEqual(errors,[])
   await page.evaluate(()=>window.jam(true))
   await trigger.click()
   const listen=dialog.locator('#listenJam')
   await listen.click()
   await page.waitForSelector('#listenJam[aria-pressed="true"]')
   await page.evaluate(()=>window.jam(false))
   assert(await listen.isHidden())
   assert.equal(await listen.getAttribute('aria-pressed'),'false')
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
 console.log('Events UI passed: keyboard, touch, desktop, 320px to 1360px, untrusted text and camera-only cinema.')
}

const {ensemble,strikes}=await import('./live-jam.js')
const jam={id:'a',start:now,endsAt:now+90000,live:true,activity:'jam',notes:[],attendees:['a','b']}
const band={clubs:[jam],profiles:['a','b'].map((id,slot)=>({id,slot,place:'music',online:true}))}
assert.equal(ensemble(band,now+90000),null)
const bars=s=>Array.from({length:40},(_,i)=>strikes(ensemble(s,now),i)).flat()
const before=bars(band)
assert(before.some(x=>x.seat===1)&&before.every(x=>Number.isFinite(x.hz)&&x.hz>0))
jam.notes.push({id:'b',text:'Leave a pause for the glass.'})
const after=bars(band)
assert.notDeepEqual(before,after)
assert.deepEqual(before.filter(x=>x.seat===0),after.filter(x=>x.seat===0))
band.profiles[1].walking=true
assert(bars(band).every(x=>x.seat===0))
band.profiles[0].online=false
assert(!ensemble(band,now))
console.log('Live jam passed for two instruments, individual contributions, departure and end time.')

// Two makers at the listening spots ran a found-sound session while the
// keyboard and mixer were reserved by people who hadn't joined.
const tabletop={clubs:[{...jam,activity:'radio'}],profiles:['a','b'].map((id,i)=>({id,slot:2+i,place:'music',online:true}))}
assert.deepEqual([...new Set(bars(tabletop).map(x=>x.seat))].sort(),[2,3])
tabletop.profiles[0].walking=true
assert.equal(ensemble(tabletop,now),null)
console.log('Two-person sound workshops are audible without claiming anyone else’s keyboard.')

const {forProjector}=await import('./live-show.js')
const show={...jam,activity:'demo',name:'Little Latches',place:'salon',steps:['Latch','Revise'],step:0}
const past=[{place:'salon',completedAt:now-5,parts:[{text:'Old project'}]},{place:'press'}]
const deck=()=>forProjector(past,[show],now+10).find(p=>p.place==='salon')
const slide=deck()
assert.deepEqual(slide.parts.map(p=>p.text),['Little Latches','Latch'])
show.notes=[{step:0,name:'Jun',text:'Use a hinge'}]
assert.notEqual(slide.gid,deck().gid)
assert.equal(deck().parts.at(-1).text,'Jun · Use a hinge')
show.step=1
assert.deepEqual(deck().parts.map(p=>p.text),['Little Latches','Revise'])
assert.equal(forProjector(past,[show],show.endsAt),past)
assert.equal(past[0].parts[0].text,'Old project')
console.log('Live salon takes the screen, advances on notes and restores the finished project.')
