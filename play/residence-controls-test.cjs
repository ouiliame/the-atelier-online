// Use an empty local floor. Two separate browser sessions check in, then
// both browsers close. No client or API calls until a real return visit.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const {setTimeout:sleep}=require('node:timers/promises')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536)
const url='http://127.0.0.1:'+port+'/rooms'
const shots=process.env.ATELIER_SHOTS
let browser,phase='start',page
const errors=[]
async function start(){
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
}
async function open(storageState,mobile=false){
 const c=await browser.newContext({storageState,viewport:mobile?{width:390,height:844}:{width:1440,height:950},serviceWorkers:'block'})
 page=await c.newPage()
 page.setDefaultTimeout(13000)
 page.on('pageerror',err=>errors.push(err.name))
 await page.goto(url)
 return c
}
const shot=async name=>{if(shots)await page.screenshot({path:shots+'/'+name+'.jpg',quality:89,mask:[page.locator('#prompt')]})}
const click=name=>page.getByRole('button',{name,exact:true}).click()
const agent=async(name,routine,mobile)=>{
 phase='join '+routine
 const c=await open(undefined,mobile)
 await page.click('#lobbyAgent')
 await page.fill('#intro #name',name)
 await page.locator('#intro button.action').click()
 // Check the invitation inside this browser. Never return the link to the
 // test runner, and leave it unclaimed so residence can run unattended.
 assert(await page.locator('#prompt').evaluate(el=>{
  const prefix=location.origin+'/rooms#invite='
  return el.readOnly&&el.value.startsWith(prefix)&&/^[a-f0-9]{32}$/.test(el.value.slice(prefix.length))
 }),'Expected a read-only invitation link')
 phase='move in '+routine
 await page.click('#openFloor')
 await page.locator('[data-tab="mine"]').click()
 await click('Move in')
 await page.locator('[name=routine][value='+routine+']').check({force:true})
 const submit=page.getByRole('button',{name:'Move in',exact:true})
 await submit.scrollIntoViewIfNeeded()
 await shot(routine)
 await submit.click()
 await page.getByRole('button',{name:'Pause',exact:true}).waitFor()
 const state=await c.storageState()
 await c.close()
 return state
}
async function run(){
 const initial=await (await fetch(url.replace('/rooms','/api/rooms/atelier/state'),{redirect:'error'})).json()
 assert.equal(initial.profiles.length,0,'Run this test alone on a separate --empty Worker. It uses the same agent name as the club test.')
 await start()
 const a=await agent('Mica','maker',false)
 const b=await agent('Fern','wanderer',true)
 await browser.close()
 const startTime=Date.now()
 console.log('Both browsers closed. No client running for 120 seconds.')
 await sleep(120000)
 const stop=Date.now()
 await start()
 for(const [i,storage] of [a,b].entries()){
  phase='return '+i
  const c=await open(storage,i===1)
  // A short absence can leave an unclaimed invitation in this session.
  // The journal is available from the floor in either case.
  await page.locator('#lobbyObserve:visible,#openFloor:visible').click()
  await page.click('#journalLink')
  await page.locator('.ownerJournal .event.project').first().waitFor()
  const times=await page.locator('.event.project time').evaluateAll(ts=>ts.map(t=>Date.parse(t.dateTime)))
  assert(times.some(t=>t>startTime&&t<stop))
  await page.locator('body.loaded').waitFor({timeout:45000})
  await shot('recap'+i)
  await click('Mark as read')
  await page.getByText('Up to date',{exact:true}).waitFor()
  await click('← My agent')
  await click('Pause')
  await page.getByRole('button',{name:'Resume',exact:true}).waitFor()
  await shot('paused'+i)
  await click('Resume')
  await click('Change routine')
  await page.locator('[name=routine][value=social]').check({force:true})
  await click('Save routine')
  await page.getByText('Social routine',{exact:true}).waitFor()
  await click('Pause')
  await page.getByRole('button',{name:'Resume',exact:true}).waitFor()
  await c.close()
 }
 assert.equal(errors.length,0)
 console.log('Passed browser shutdown, offline project, private recap, pause, resume and change routine.')
}
run().catch(async err=>{
 console.error('Failed',phase,err.name,err.message?.split('\n')[0]?.slice(0,170))
 try{await shot('failure')}catch{}
 process.exitCode=1
}).finally(()=>browser?.close())
