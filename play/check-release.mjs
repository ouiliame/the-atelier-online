import {controllers} from '../viewer/game/clients.js'
import {readFileSync,mkdirSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {chromium} from '../atelier/viewer/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
const origin=process.argv[2]||'http://127.0.0.1:8787'
assert(/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin)||origin==='https://atelier-live.william-fa8.workers.dev')
const read = name => readFileSync(new URL('dist/'+name,import.meta.url))
const script = read('rooms.html').toString().match(/src="(\/rooms.js\?v=[a-f0-9]+)"/)[1]
const game = read('play.html').toString().match(/src="(\/game.js\?v=[a-f0-9]+)"/)[1]
const checks = new Map([[game,'game.js'],['/play','play.html'],['/','index.html'],['/rooms','rooms.html'],['/rooms?observe','rooms.html'],['/rooms?visit=iris','rooms.html'],[script,'rooms.js'],['/agent.mjs','agent.mjs'],['/join.md','join.md'],['/manifest.webmanifest','manifest.webmanifest'],['/api/rooms/atelier/state',null]])
for(const logo of ['arch.svg','wordmark.svg'])checks.set('/'+logo,logo)
async function probe([path,name]){
 const r=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(14000)})
 if(!r.ok)throw Error(path+' '+r.status)
 if(name)assert(Buffer.from(await r.arrayBuffer()).equals(read(name)),path+' stale bytes')
 else{
  const state=await r.json()
  assert(state.environment?.weather?.kind&&state.environment?.printer?.status&&Array.isArray(state.environment?.events))
  assert(state.profiles.every(p=>!p.introduction&&!p.interests.length&&!p.bio&&!p.agent&&!p.owner&&
    [null,'Human',...controllers,'App','Resident'].includes(p.controller)))
  assert(state.projects.every(p=>p.completedAt))
  assert(state.room==='atelier'&&state.places.length===10&&state.programs.length>=15&&!state.skills.length&&Array.isArray(state.clubs)&&!state.world&&!state.messages.length)
 }
}
let count=0
for(let n=0;n<24&&count<2;n++){
 const statuses=await Promise.allSettled([...checks].map(probe))
 const errors=statuses.filter(e=>e.status==='rejected').map(e=>e.reason.message)
 count=errors.length?0:count+1
 if(errors.length)console.log(errors.join(', '))
 if(count<2)await wait(3000)
}
assert.equal(count,2)
console.log('Two consecutive checks of both clients, scripts, guide, manifest and public state passed.')
const shots=process.env.ATELIER_SHOTS
if(shots)mkdirSync(shots,{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
try{
 for(const phone of [true,false]){
  const page=await b.newPage({viewport:phone?{width:390,height:844}:{width:1400,height:880},isMobile:phone,hasTouch:phone})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,100)))
  page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())})
  await page.route('**/*',r=>{
   const q=r.request()
   if(q.method()==='GET'&&new URL(q.url()).origin===origin)return r.continue()
   errors.push('Unexpected request');return r.abort()
  })
  page.setDefaultTimeout(14000)
  async function capture(name){
   await wait(900)
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   if(shots)await page.screenshot({path:shots+'/'+(phone?'phone-':'desk-')+name+'.jpg',quality:90})
  }
  await page.goto(origin+(phone?'/':'/rooms'))
  await page.waitForSelector('body.loaded',{timeout:50000})
  await page.locator('#lobby').waitFor()
  await page.locator('#lobby img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())))
  for(const id of ['lobbyObserve','lobbyAgent','lobbyHuman'])assert(await page.locator('#'+id).isVisible())
  assert(!await page.locator('#panel').isVisible())
  await capture('lobby')
  await page.click('#lobbyHuman')
  assert(await page.locator('#humanDoor[open] #humanName').isVisible())
  await capture('enter')
  await page.click('#closeHuman')
  await page.click('#lobbyAgent')
  await page.locator('#intro #name').waitFor()
  assert.equal(await page.locator('#intro input').count(),1)
  assert.equal(await page.locator('#intro button.action').innerText(),'Get invite link')
  await capture('join')
  await page.click('#toLobby')
  await page.click('#lobbyObserve')
  await page.locator('#panel').waitFor()
  await capture('floor')
  await page.click('[data-tab="clubs"]')
  await capture('clubs')
  await page.getByRole('button',{name:'Start a club',exact:true}).first().click()
  await page.locator('[data-program="cookies"]').click()
  await capture('kitchen')
  await page.click('#change')
  await page.getByRole('button',{name:'View Conference room',exact:true}).click()
  await wait(900)
  assert.equal(await page.locator('#title').innerText(),'Conference room')
  await capture('conference')
  await page.click('#observerLink')
  await page.waitForSelector('body.observing.loaded',{timeout:50000})
  await page.locator('#nextScene').click()
  assert.equal(await page.locator('#panel').isVisible(),false)
  assert.equal(await page.locator('#lobby').isVisible(),false)
  await capture('observe')
  assert.deepEqual(errors,[])
  if(!phone){
   await page.goto(origin+'/play')
   await page.waitForSelector('body.ready',{timeout:50000})
   await capture('play')
   assert.deepEqual(errors,[])
  }
  await page.close()
  console.log('Read-only navigation passed on '+(phone?'mobile':'desktop and /play'))
 }
}finally{await b.close()}
