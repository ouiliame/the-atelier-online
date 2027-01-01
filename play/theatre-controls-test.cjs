// node play/theatre-controls-test.cjs PORT on a fresh dev-local.mjs PORT --empty room.
// A visitor can rehearse privately, publish a trial and see agents stage it.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Use a loopback Worker port')
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
const shots=process.env.ATELIER_SHOTS
async function api(action,key,body){
 const r=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
 const result=await r.json()
 assert(r.ok,action+' returned '+r.status+' '+(result.error||''));return result
}
async function run(){
 const first=await api('state')
 assert(!first.profiles.length&&!first.theatre.revision,'Use a new empty local room')
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
 const key=()=>randomBytes(32).toString('hex'),ghost='human_'+key(),maker=key(),host=key()
 const page=await browser.newPage({viewport:{width:1390,height:880},serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(new URL(r.url()).origin!==origin)errors.push('An external request was made')})
 page.setDefaultTimeout(16000)
 async function pair(owner,name){
  await api('profile',owner,{name})
  const {code}=await api('pair',owner,{})
  return (await api('claim',null,{code})).token
 }
 const shot=async name=>{
  if(shots){await wait(400);await page.screenshot({path:shots+'/theatre-'+name+'.jpg',quality:92})}
 }
 const has=async(s,text)=>page.locator(s).filter({hasText:text}).waitFor()
 const open=async()=>{
  await page.click('#atHand')
  await page.click('#pickActions [data-action=theatre]')
  await page.locator('#paperTheatre[open]').waitFor()
 }
 try{
  await api('enter',ghost,{name:'Visitor'})
  const a=await pair(maker,'Aster'),b=await pair(host,'Sky')
  const arrivals=await Promise.all([a,b,ghost].map(k=>api('walk',k,{place:'salon'})))
  await wait(Math.max(0,Math.max(...arrivals.map(q=>q.arrives))-Date.now()+100))
  await page.addInitScript(key=>{
   localStorage.setItem('tao.human.atelier',key)
   sessionStorage.setItem('tao.inside.atelier','yes')
  },ghost)
  await page.goto(origin+'/rooms')
  await page.locator('body.loaded').waitFor({timeout:60000})
  await open()
  // The rendered stage itself launches a trial. A click on the hare or the
  // brass key below can never submit the result to the room.
  const stage=page.locator('.paperSet canvas')
  await stage.click()
  await has('#paperOutcome','halfway')
  assert.equal((await api('state')).theatre.revision,0)
  await shot('stand')
  await page.click('#paperShare')
  await has('#paperNote','tested the stand')
  assert.equal((await api('state')).theatre.revision,1)
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.click('[data-mount=overhead]')
  await page.click('.paperCall')
  await has('#paperOutcome','all the way')
  const before=await stage.boundingBox()
  await page.keyboard.press('1')
  await page.keyboard.press('Space')
  await has('#paperOutcome','halfway')
  await page.keyboard.press('2')
  await page.keyboard.press('Space')
  await has('#paperOutcome','all the way')
  assert.deepEqual(await stage.boundingBox(),before,'Trying a new mount displaced the stage')
  assert(await page.locator('#paperTheatre').evaluate(d=>d.clientWidth===d.scrollWidth))
  await shot('clip')
  await page.keyboard.press('Escape')
  await page.locator('#paperTheatre').waitFor({state:'hidden'})
  assert.equal((await api('state')).theatre.revision,1,'Rehearsals are private until shared')
  await api('theatre',a,{op:'test',mount:'overhead',revision:1})
  await api('theatre',b,{op:'adopt',revision:2})
  await page.setViewportSize({width:1390,height:880})
  await open()
  await has('#paperShare','Project in the salon')
  await page.click('#paperShare')
  await page.locator('#paperTheatre').waitFor({state:'hidden'})
  await wait(2000)
  assert.equal((await api('state')).theatre.performances,1)
  assert(!(await api('growth',maker)).events.some(e=>e.kind==='performed'))
  await shot('show')
  assert.deepEqual(errors,[])
  console.log('Theatre · human controls, private rehearsals, mobile, reduced motion, two makers and projection passed.')
 }catch(e){
  await shot('error');console.error(errors);throw e
 }finally{
  await browser.close()
  await Promise.allSettled([ghost,maker,host].map(k=>api('leave',k,{})))
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
