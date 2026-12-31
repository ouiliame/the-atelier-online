// node play/tea-controls-test.cjs <port> [--quick]
// Empty local Wrangler only. --quick skips the final bell and replay, but
// still waits for the Worker to award practice XP on its real clock.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const args=process.argv.slice(2)
const port=Number(args.find(s=>s!=='--quick')||8790)
assert(Number.isInteger(port)&&port>0&&port<65536)
const origin='http://127.0.0.1:'+port
const status=async()=>(await (await fetch(origin+'/status',{redirect:'error'})).json()).online
async function until(find,label,timeout=6000){
 const end=Date.now()+timeout
 do{
  const result=await find()
  if(result)return result
  await new Promise(r=>setTimeout(r,50))
 }while(Date.now()<end)
 assert.fail('Timed out waiting for '+label)
}
function capture(page,errors){
 const incoming=[],out=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('websocket',socket=>{
  const uri=new URL(socket.url())
  if(uri.pathname!=='/live'||uri.host!==new URL(origin).host)errors.push('Unexpected socket '+uri.pathname)
  // The social room also uses plain-text ping and pong frames.
  const save=arr=>({payload})=>{if(String(payload).startsWith('{'))arr.push(JSON.parse(payload))}
  socket.on('framesent',save(out))
  socket.on('framereceived',save(incoming))
 })
 return {incoming,out}
}
async function enter(browser,errors,path){
 const page=await browser.newPage({viewport:{width:1280,height:800}})
 const {incoming,out}=capture(page,errors)
 await page.goto(origin+'/play'+path.slice(1))
 await page.waitForSelector('body.ready',{timeout:90000})
 assert.ok(await page.locator('#teaSession').evaluate(node=>node.hidden),'practice starts only after sitting')
 await page.fill('#name','Willow')
 await page.click('#enter')
 await page.waitForSelector('#game:not([hidden])')
 const hello=await until(()=>incoming.find(m=>m.type==='welcome'),'studio welcome')
 const own=()=>incoming.findLast(m=>m.type==='player'&&m.player.id===hello.id)?.player||hello.players.find(p=>p.id===hello.id)
 return {page,incoming,out,hello,own}
}
async function map(page,destination){
 await page.click('#map')
 await page.locator('#destinations').getByRole('button',{name:destination,exact:true}).click()
}
async function seated(guest,isSeat,label,timeout=45000){
 await until(()=>isSeat(guest.own().seat),label,timeout)
 const p=guest.page
 await p.waitForSelector('#teaSession:not([hidden])')
 await p.waitForSelector('#teaPause')
 await p.waitForFunction(()=>document.querySelector('#teaCue')?.textContent.trim()&&document.querySelector('#teaTime')?.textContent.trim())
 assert.ok(await p.isHidden('#teaAgain'),'replay is only offered after completion')
}
async function leave(guest){
 const {page,out,own}=guest,mark=out.length
 await page.click('#teaLeave')
 await page.waitForSelector('#teaSession[hidden]',{state:'attached'})
 await until(()=>own().seat===null,'standing up')
 assert.equal(out.slice(mark).filter(m=>m.type==='stand').length,1,'leave should stand exactly once')
}
const timer=p=>p.locator('#teaTime').innerText()
async function advancing(page){
 const start=await timer(page)
 await until(async()=>start!==await timer(page),'advancing practice time')
}
async function settings(page){
 const button=page.locator('#teaVoice')
 const voice=await button.getAttribute('aria-pressed')
 assert.match(voice,/^(true|false)$/)
 for(const pressed of [voice==='true'?'false':'true',voice]){
  await button.click()
  await page.waitForSelector('#teaVoice[aria-pressed="'+pressed+'"]')
 }
 await advancing(page)
 await page.click('#teaPause')
 await page.waitForSelector('#teaPause[aria-pressed="true"]')
 const paused=await timer(page)
 await page.waitForTimeout(1650)
 assert.equal(await timer(page),paused,'time should freeze during pause')
 await page.click('#teaPause')
 await page.waitForSelector('#teaPause[aria-pressed="false"]')
 await advancing(page)
}
async function test(){
 const {spots,seats}=await import('../viewer/game/floor.js')
 assert.equal(await status(),0,'requires an empty local Worker')
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
 const errors=[]
 try{
  const context=await browser.newContext()
  const g=await enter(context,errors,'/?mode=tea')
  const {page:p,hello,incoming,out,own}=g
  const cushion=seat=>seat==='tea'
  const request=m=>m.type==='use'&&spots[m.index]?.kind==='tea'
  await seated(g,cushion,'automatic walk to a tea cushion')
  assert.equal(own().action,'meditate')
  assert.ok(out.findIndex(request)>out.findIndex(m=>m.type==='move')&&out.some(m=>m.type==='move'),'walk before using the cushion')
  assert.equal(out.filter(request).length,1)
  // Join a second, passive socket in the same browser profile. It sees the
  // seated avatar publicly and the account's skill balance privately.
  await p.evaluate(()=>{
   const ws=new WebSocket('ws://'+location.host+'/live?name=Observer')
   window.teaObserver={ws,events:[]}
   ws.onmessage=e=>{if(e.data.startsWith('{'))window.teaObserver.events.push(JSON.parse(e.data))}
  })
  await p.waitForFunction(id=>window.teaObserver.events.some(m=>m.type==='welcome'&&m.players.some(w=>w.id===id&&w.seat==='tea'&&w.action==='meditate')),hello.id)
  assert.equal(await status(),2)
  const started=own().at,firstCue=await p.innerText('#teaCue')
  await settings(p)
  assert.ok(!out.some(m=>m.type==='mic'&&m.on),'guide voice must not turn on a microphone')
  const rewards=()=>incoming.filter(m=>m.type==='score'&&m.skill==='meditation')
  const award=await until(()=>rewards()[0],'server meditation skill award',24000)
  assert.ok(award.pts>0)
  assert.equal(award.skills.meditation,hello.skills.meditation+award.pts)
  assert.equal(award.xp,hello.xp+award.pts)
  await p.waitForFunction(({id,xp,points})=>{
   const events=window.teaObserver.events
   return events.some(m=>m.type==='inventory'&&m.skills.meditation===points&&m.xp===xp)&&
    events.some(m=>m.type==='player'&&m.player.id===id&&m.player.xp===xp&&m.player.seat==='tea')
  },{id:hello.id,xp:award.xp,points:award.skills.meditation})
  assert.equal(own().at,started,'XP should not restart the station')
  assert.ok(await p.isVisible('#teaSession'))
  await until(async()=>{const cue=await p.innerText('#teaCue');return cue.trim()&&cue!==firstCue},'changing guidance',15000)
  if(!args.includes('--quick')){
   await p.waitForSelector('#teaAgain',{timeout:85000})
   assert.equal(own().seat,'tea')
   await p.click('#teaAgain')
   await p.waitForSelector('#teaAgain',{state:'hidden'})
   await advancing(p)
   assert.equal(out.filter(request).length,1,'replay stays on the same cushion')
  }
  assert.equal(rewards().length,1,'one reward per continuous seat occupation')
  await leave(g)
  await p.waitForFunction(id=>window.teaObserver.events.some(m=>m.type==='player'&&m.player.id===id&&m.player.seat===null),hello.id)
  await p.evaluate(()=>window.teaObserver.ws.close(1000,'Done'))
  await map(p,'Tea circle')
  await seated(g,cushion,'map re-entry')
  assert.equal(out.filter(request).length,2)
  await leave(g)
  // The two armchairs have numeric seat indices, unlike the floor cushions.
  await p.keyboard.press('r')
  await p.locator('#content button').filter({hasText:/^Tea lounge [12]/}).first().click()
  await p.click('#content button.primary')
  await seated(g,i=>seats[i]?.label==='Tea lounge','lounge armchair practice')
  await leave(g)
  await p.close()
  await until(async()=>await status()===0,'disconnected studio')
  const back=await enter(context,errors,'/')
  assert.equal(back.hello.skills.meditation,award.skills.meditation,'saved skill survives rejoin')
  assert.equal(back.hello.xp,award.xp)
  await back.page.click('#journal')
  const skill=back.page.locator('#content .skill').filter({hasText:'Meditation'})
  assert.ok((await skill.locator('small').innerText()).startsWith(award.skills.meditation+' /'))
  await back.page.click('#close')
  await map(back.page,'Studio desk')
  await until(()=>seats[back.own().seat]?.label==='Studio desk','ordinary seat',25000)
  assert.ok(back.out.some(m=>m.type==='sit'))
  await back.page.waitForTimeout(1200)
  assert.ok(await back.page.locator('#teaSession').evaluate(node=>node.hidden),'ordinary desk must not start practice')
  await back.page.click('#use')
  await until(()=>back.own().seat===null,'leave ordinary chair')
  assert.deepEqual(errors,[])
  console.log('Passed guided tea walk, pause, voice, '+(args.includes('--quick')?'':'completion, replay, ')+'shared XP, re-entry, armchair and ordinary desk.')
 }finally{await browser.close()}
 await until(async()=>await status()===0,'clean shutdown')
}
test().catch(e=>{console.error(e);process.exitCode=1})
