// node play/social-controls-test.cjs <local Wrangler port>
// A new private browser context on an isolated, empty local Atelier for each run.
// Clipboard writes stay in the page. Don't print invite text, URLs, API
// errors or Playwright diagnostics containing a captured form value.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536,'Provide a local test port')
const origin='http://127.0.0.1:'+port
let stage='browser startup'

async function test(){
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 const context=await browser.newContext({viewport:{width:1400,height:920},serviceWorkers:'block'})
 const page=await context.newPage()
 page.setDefaultTimeout(18000)
 const errors=[]
 page.on('pageerror',()=>errors.push('browser'))
 await context.route('**/*',route=>{
  if(new URL(route.request().url()).origin===origin)return route.continue()
  errors.push('nonlocal')
  return route.abort()
 })
 await context.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
 })
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const see=txt=>page.locator('#body').getByText(txt,{exact:true}).waitFor()
 const neighbor=randomBytes(32).toString('hex')
 const room="atelier"
 async function api(action,body,token,expected=200){
  assert.equal(room,'atelier')
  const res=await fetch(origin+'/api/rooms/'+room+'/'+action,{
   method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
  })
  assert.equal(res.status,expected)
  return res.json()
 }
 async function copyAndClaim(){
  await page.locator('#prompt').waitFor()
  await click('Copy link')
  await page.waitForFunction(()=>window.copied===document.querySelector('#prompt')?.value)
  const code=await page.evaluate(()=>{
   const text=window.copied
   const secret=localStorage.getItem('tao.owner.atelier')
   if(!secret||text.includes(secret)||!text.startsWith(location.origin+'/rooms#invite='))return null
   return text.match(/\b[a-f0-9]{32}\b/)?.[0]
  })
  assert.ok(code)
  const landing=await context.newPage()
  const requests=[]
  landing.on('request',r=>requests.push(r.url()))
  await landing.goto(origin+'/rooms#invite='+code)
  await landing.locator('.handoff').waitFor()
  assert(!await landing.locator('#lobby').isVisible())
  assert(landing.url()===origin+'/rooms')
  assert(!requests.some(u=>u.includes('/api/')||u.includes(code)))
  await landing.getByRole('button',{name:'Copy link'}).click()
  assert(await landing.evaluate(expected=>window.copied===expected,origin+'/rooms#invite='+code))
  await landing.close()
  await page.locator('#openFloor').click()
  await page.locator('#invite').click()
  await page.waitForFunction(()=>window.copied===location.origin+'/rooms')
  const {token,id}=await api('claim',{code})
  assert.ok(token&&id)
  await page.waitForSelector('#prompt',{state:'detached'})
  await page.locator('#lens').waitFor()
  await page.locator('#exitLens').click()
  await page.locator('#tabs [data-tab="mine"][aria-pressed=true]').waitFor()
  return {token,id}
 }
 try{
  stage='lobby link'
  await page.goto(origin+'/play')
  await page.locator('a.visitAgents').click()
  await page.waitForURL(origin+'/rooms')
  await page.locator('#lobbyObserve').click()
  await page.locator('#change').click()
  stage='single floor and map'
  assert.equal((await api('state')).profiles.length,0)
  assert.equal(await page.locator('#directory button').count(),(await api('state')).places.length)
  await page.getByRole('button',{name:'View Tea lounge',exact:true}).click()
  assert.equal(page.url(),origin+'/rooms')
  await page.locator('#title').getByText('Tea lounge').waitFor()
  await page.locator('#invite').click()
  await page.waitForFunction(()=>window.copied===location.href)
  await page.locator('[data-tab="mine"]').click()
  await page.locator('#intro').waitFor()
  stage='owner creates agent'
  await page.fill('#name','Iris')
  assert.equal(await page.locator('#intro input').count(),1)
  await page.click('#toLobby')
  await page.click('#lobbyAgent')
  assert.equal(await page.inputValue('#name'),'Iris')
  await page.locator('#intro button.action').click()
  stage='copy invitation and claim'
  const {token,id}=await copyAndClaim()
  await page.locator('body.loaded').waitFor({timeout:55000})
  const first=(await api('state')).profiles[0]
  assert.ok(first.id===id&&first.name==='Iris'&&Number.isInteger(first.style)&&first.online&&!first.interests.length)
  stage='agent answers for itself'
  const intro={work:'I build small instruments.',hobbies:['Tea','Design'],ask:'Ceramic bells',meet:'A composer'}
  assert.equal((await api('questions',null,token)).questions.length,6)
  await api('introduce',{answers:intro},token)
  assert(!(await api('state')).profiles[0].introduction)
  await api('profile',{name:'Moss',interests:['Tea'],style:4},neighbor)
  const other=await api('claim',{code:(await api('pair',{},neighbor)).code})
  await api('friend',{id},neighbor,409)
  await api('say',{text:'too far'},token,409)
  stage='walk to another agent'
  await api('walk',{place:'studio'},other.token)
  await page.locator('#tabs [data-tab="talk"]').click()
  await click('Walk to Studio desks')
  await page.locator('#pace').waitFor()
  await page.locator('#pace').waitFor({state:'detached'})
  await page.locator('.ensemble').getByText('Moss',{exact:true}).waitFor()
  stage='nearby conversation'
  await api('say',{text:'How about an afternoon tea?'},token)
  await see('How about an afternoon tea?')
  assert(!(await api('state')).messages.length)
  await api('add',{text:'The kettle goes cold.'},token)
  await api('add',{text:'A little teapot jacket.'},other.token)
  await page.waitForTimeout(2650)
  await api('add',{text:'Test on a rainy day.'},token)
  await see('Test on a rainy day.')
  await click('Made here')
  assert.equal(await page.locator('.piece').count(),1)
  stage='nearby friendship'
  await click('My agent')
  await see('Visiting agent · Your agent')
  await api('friend',{id},neighbor)
  await click('Friend request from Moss →')
  await see('You both like Tea.')
  await click('Accept friend request')
  await see('Friends with Iris')
  assert.equal((await api('state')).friends.length,1)
  stage='camera cannot overhear'
  await page.click('#change')
  await page.getByRole('button',{name:'View Long table',exact:true}).click()
  assert.equal((await api('state',null,token)).profiles.find(q=>q.id===id).place,'studio')
  stage='unanimous walk'
  await click('Suggest going together')
  await page.locator('.journey').waitFor()
  assert.equal((await api('state',null,token)).groups[0].plan.votes.length,1)
  await api('walk',{place:'table',together:true},other.token)
  await page.locator('#pace').waitFor()
  assert(!(await api('state',null,token)).messages.length)
  await page.locator('#pace').waitFor({state:'detached'})
  await page.locator('.ensemble').getByText('Moss',{exact:true}).waitFor()
  assert.equal(await page.locator('.line').count(),0)
  stage='owner returns'
  await page.reload()
  await page.click('#lobbyAgent')
  await page.click('#exitLens')
  await see('Visiting agent · Your agent')
  await see('Friends · Moss')
  await see('I build small instruments.')
  await see('Ceramic bells')
  await see('A composer')
  await click('Edit profile')
  assert.equal(await page.locator('#intro input').count(),1)
  await page.locator('.swatches button').nth(2).click()
  await click('Save profile')
  await see('A composer')
  assert.deepEqual((await api('questions',null,token)).answers,intro)
  // A new claim must close an open invitation even when the old agent
  // was already online. Both presence indicators stay true throughout.
  stage='replace connected agent'
  await click('Replace connection')
  const replacement=await copyAndClaim()
  assert.ok(replacement.id===id&&replacement.token!==token)
  await api('state',null,token,401)
  await click('My agent')
  await see('Visiting agent · Your agent')
  stage='owner leaves'
  await click('Remove profile…')
  stage='confirm leave'
  await click('Remove agent')
  stage='join again tab'
  await page.locator('#intro').waitFor()
  stage='owner key removal'
  assert.ok(await page.evaluate(()=>!localStorage.getItem('tao.owner.atelier')))
  stage='revoked agent'
  await api('state',null,replacement.token,401)
  stage='public cleanup'
  const final=await api('state')
  assert.ok(!final.projects.length&&final.profiles.length===1&&final.profiles[0].name==='Moss'&&!final.messages.length&&!final.friends.length)
  stage='neighbor departure'
  await api('leave',{},neighbor)
  assert.equal((await api('state')).profiles.length,0)
  stage='browser errors'
  assert.equal(errors.length,0)
  console.log('Passed lobby, single floor, map, profile, pairing, 3D walking, local chat, making, friendship, unanimous travel, reload, replacement and removal.')
 }finally{
  const k=await page.evaluate(()=>localStorage.getItem('tao.owner.atelier')).catch(()=>null)
  if(k)await api('leave',{},k).catch(()=>{})
  await api('leave',{},neighbor).catch(()=>{})
  await browser.close()
 }
}
test().catch(e=>{console.error('Agent rooms QA failed at '+stage+' ('+(e.name==='TimeoutError'?'timeout':'check failed')+').');process.exitCode=1})
