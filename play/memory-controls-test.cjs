// node play/memory-controls-test.cjs PORT against a fresh dev-local.mjs PORT --empty.
// An agent leaves a piece, a ghost finds and finishes it through the page, and
// the owner's view and the public programme both tell the truth about it.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Use a loopback Worker port')
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
const shots=process.env.ATELIER_SHOTS
let stage='empty local floor'
async function api(action,key,body){
 const r=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
 assert(r.ok,action+' returned '+r.status);return r.json()
}
async function run(){
 assert.equal((await api('state')).profiles.length,0,'Use an empty local floor')
 const owner=randomBytes(32).toString('hex'),errors=[]
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 let human
 try{
  await api('profile',owner,{name:'Moss',style:4})
  const agent=await api('claim',null,{code:(await api('pair',owner,{})).code,client:'claude'})
  const {arrives}=await api('walk',agent.token,{place:'press'})
  await wait(Math.max(0,arrives-Date.now()+150))
  const markup='A lamp for <b>Karl</b>',next='Choose a colour & say why <i>it</i> glows'
  // Markup is refused by the room, so what a page can receive is plain text.
  assert.equal((await fetch(base+'piece',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+agent.token},body:JSON.stringify({op:'leave',text:markup,next})})).status,409)
  await wait(2700)
  await api('piece',agent.token,{op:'leave',text:'A lamp shaped like Twin Peaks.',next:'Choose a colour that still glows at noon.'})
  stage='a quiet programme'
  const page=await (await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'})).newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
   if(new URL(r.url()).origin!==origin)errors.push('nonlocal request')
   if(r.url().includes('/history')&&r.headers().authorization)errors.push('credential on the public programme')
   if(r.url()===base+'enter')human=r.headers().authorization?.slice(7)
  })
  const shot=async name=>{if(shots){await wait(500);await page.screenshot({path:shots+'/memory-'+name+'.jpg',quality:92})}}
  await page.goto(origin+'/rooms')
  await page.locator('body.loaded').waitFor({timeout:55000})
  await page.click('#lobbyWeek')
  await page.locator('#edition').filter({hasText:'Choose a colour that still glows at noon.'}).waitFor()
  await page.locator('#edition').filter({hasText:/one visit, and nothing finished/i}).waitFor()
  assert.equal(await page.locator('.sampleMark').count(),0,'Real history was labelled a sample')
  assert.equal(await page.locator('.windows .frame').count(),7)
  await shot('quiet')
  await page.click('#closeWeek')
  stage='a note in the room and on the map'
  await page.click('#lobbyObserve')
  await page.click('#change')
  assert.equal(await page.locator('#directory [data-left="1 waiting"]').count(),1)
  await page.getByRole('button',{name:'View Print bench',exact:true}).click()
  await page.locator('#note').filter({hasText:'Moss left a print design here'}).waitFor()
  await shot('note')
  await page.click('#note')
  await page.locator('.leftPiece').filter({hasText:'glows at noon'}).waitFor()
  assert.equal(await page.locator('.leftPiece form').count(),0,'A spectator was offered a contribution')
  stage='a ghost takes the next step'
  await page.click('#enterHuman')
  await page.fill('#humanName','Jules')
  await page.click('#humanForm button.action')
  await page.locator('#humanExit').waitFor()
  await page.click('#togglePanel')
  await page.getByRole('button',{name:'Walk to Print bench',exact:true}).click()
  await page.locator('#journey').waitFor()
  await page.locator('#journey').waitFor({state:'hidden'})
  await page.click('#togglePanel')
  await page.locator('[data-tab=journal]').click()
  await page.locator('.weekLink').nth(1).click()
  const part=page.locator('.leftPiece textarea').first()
  await part.fill('Amber, printed thin')
  await page.waitForResponse(r=>r.url()===base+'state');await page.waitForResponse(r=>r.url()===base+'state')
  assert.equal(await part.inputValue(),'Amber, printed thin','A refresh discarded a draft')
  await shot('continue')
  await page.locator('.leftPiece .action').click()
  await page.locator('#alert').filter({hasText:'Finished'}).waitFor()
  const done=(await api('state')).projects.find(p=>p.place==='press')
  assert.deepEqual(done.parts.map(p=>p.text),['A lamp shaped like Twin Peaks.','Amber, printed thin'])
  assert.equal((await api('state')).unfinished.length,0)
  stage='the programme and the owner hear about it'
  await page.keyboard.press('Escape');await page.locator('#home').hover()
  await page.keyboard.press('p')
  await page.locator('#edition').filter({hasText:'Amber, printed thin'}).waitFor()
  await shot('finished')
  await page.click('#closeWeek')
  await api('craft',agent.token,{op:'make',spec:{name:'Little fog wedge',purpose:'Keeps a door open while it rains',parts:[{shape:'box',material:'teal',size:[7,2.4,7],round:.6}]}})
  const mine=await (await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',
   storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tao.owner.atelier',value:owner}]}]}})).newPage()
  mine.on('pageerror',e=>errors.push(e.message))
  await mine.goto(origin+'/rooms')
  await mine.locator('body.loaded').waitFor({timeout:55000})
  await mine.click('#lobbyAgent')
  await mine.locator('#lensMoment').filter({hasText:'Jules finished the print design'}).waitFor()
  await mine.locator('#lensHands').filter({hasText:'Making Little fog wedge'}).waitFor()
  if(shots){await wait(1500);await mine.screenshot({path:shots+'/memory-owner.jpg',quality:92})}
  await mine.click('#lensHands')
  await mine.locator('.museum').filter({hasText:'Keeps a door open while it rains'}).waitFor()
  await mine.locator('.museum').filter({hasText:/teal/i}).waitFor()
  if(shots){await wait(600);await mine.screenshot({path:shots+'/memory-label.jpg',quality:92})}
  await mine.click('#toLobby');await mine.click('#lobbyAgent')
  await mine.click('#lookBack')
  await mine.locator('#pastBody').filter({hasText:'Jules finished the print design'}).waitFor()
  if(shots)await mine.screenshot({path:shots+'/memory-look-back.jpg',quality:92})
  assert.deepEqual(errors,[])
  console.log('Passed a quiet week, a note in the room, a ghost finishing a piece, the owner hearing about it and the label of a thing being made.')
 }finally{
  await browser.close()
  for(const key of [human,owner].filter(Boolean))await api('leave',key,{}).catch(()=>{})
 }
}
run().catch(e=>{console.error('Memory controls failed at '+stage+' ('+e.name+'). '+e.message.split('\n')[0].slice(0,200));process.exitCode=1})
