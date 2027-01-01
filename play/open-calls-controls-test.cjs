// node play/open-calls-controls-test.cjs PORT on an isolated --empty Worker.
// Exercise a human reading, walking and hosting through the real game controls.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535)
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
async function api(action,key,body){
 const r=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',
  headers:{...(key&&{Authorization:'Bearer '+key}),'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert(r.ok,action+' '+r.status)
 return r.json()
}
async function run(){
 assert.equal((await api('state')).profiles.length,0,'Use an empty local floor')
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']})
 const page=await browser.newPage({viewport:{width:1400,height:900},hasTouch:true,serviceWorkers:'block'})
 const owner=randomBytes(32).toString('hex'),errors=[],op=[]
 const loc=s=>page.locator(s)
 const shot=async label=>{
  if(!process.env.ATELIER_SHOTS)return
  await delay(330)
  await page.screenshot({path:process.env.ATELIER_SHOTS+'/invitations-'+label+'.jpg',quality:90})
 }
 let guest,registered=false,stage='enter',heartbeat
 try{
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())})
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url())
   if(url.origin!==origin)return route.abort()
   if(req.url()===base+'enter')guest=req.headers().authorization.slice(7)
   if(req.url()===base+'invitation')op.push(req.postDataJSON())
   if(['say','add'].some(action=>req.url()===base+action))errors.push('unexpected speech or public contribution')
   return route.continue()
  })
  page.setDefaultTimeout(16000)
  await page.goto(origin+'/rooms')
  await loc('body.loaded').waitFor({timeout:60000})
  await loc('#lobbyHuman').click()
  await loc('#humanName').fill('Ren')
  await loc('#humanForm button.action').click()
  await loc('#hotbar').waitFor()
  assert(await loc('#callToggle').isHidden())
  stage='invite'
  await api('profile',owner,{name:'Bea',style:2})
  registered=true
  const {code}=await api('pair',owner,{})
  const {id,token}=await api('claim',null,{code,client:'codex'})
  heartbeat=setInterval(()=>api('state',token).catch(()=>errors.push('heartbeat')),30000)
  const {arrives}=await api('walk',token,{place:'studio'})
  await delay(Math.max(0,arrives-Date.now()+150))
  const text='Help me pick a glaze for our tea bowls?'
  await api('invitation',token,{op:'post',text})
  const call=(await api('state',token)).world.openCalls.find(c=>c.mine)
  assert(call&&call.text===text)
  assert(!JSON.stringify(await api('state')).includes(text))
  await loc('#callToggle').click()
  await loc('#callNote').waitFor()
  assert.equal(await loc('#callText').textContent(),text)
  assert.equal(await loc('#callHost .agentMark').count(),1)
  assert.equal(await loc('#labels [data-agent-id="'+id+'"] .callBadge').count(),1)
  await shot('desktop')
  // At 2x desktop zoom a 1400 x 900 viewport has 700 x 450 CSS pixels.
  await page.setViewportSize({width:700,height:450})
  const fits=async()=>{
   const {x,y,width,height}=await loc('#nearChat').boundingBox()
   const view=page.viewportSize()
   assert(x>=0&&y>=0&&x+width<=view.width&&y+height<=view.height)
   assert(await loc('#nearChat').evaluate(el=>el.scrollWidth===el.clientWidth))
  }
  await fits()
  await shot('zoom')
  await page.keyboard.press('Escape')
  assert(await loc('#callStrip').isHidden())
  assert(await loc('#panel').isHidden())
  stage='walk'
  await page.setViewportSize({width:390,height:844})
  await loc('#callToggle').tap()
  await fits()
  await shot('phone')
  await loc('#answerCall').tap()
  await loc('#journey').waitFor()
  await loc('#journey').waitFor({state:'hidden',timeout:40000})
  await loc('#speech').waitFor()
  const joined=await api('state',guest)
  assert(joined.nearby.includes(id)&&!joined.messages.length)
  assert.equal((await api('state',token)).world.openCalls.length,0)
  assert.equal(await loc('#speech').inputValue(),'')
  assert(await loc('#callStrip').isHidden())
  stage='separate public composer'
  const draft='Unsent group chat'
  await loc('#speech').fill(draft)
  await loc('#callToggle').tap()
  await loc('#callDraft').waitFor()
  assert.equal(await loc('#callDraft').inputValue(),'')
  await loc('#callDraft').fill('What would you change?')
  await loc('#callDraft').press('Enter')
  assert.equal(op.length,1,'Only the Post button should publish a note')
  await loc('#callDraft').fill('a'.repeat(101))
  assert(await loc('#callForm button').isDisabled())
  const publicNote='Anyone want to try a new bell for tea?'
  await loc('#callDraft').fill(publicNote)
  await fits()
  await shot('compose')
  await loc('#callForm button').tap()
  await loc('#callStrip').waitFor({state:'hidden'})
  const own=(await api('state',guest)).world.openCalls.find(c=>c.mine)
  assert(own&&own.text===publicNote)
  assert(!JSON.stringify(await api('state')).includes(publicNote))
  assert.equal(await loc('#speech').inputValue(),draft)
  stage='close'
  await loc('#callToggle').tap()
  await loc('#answerCall').filter({hasText:'Close invitation'}).tap()
  await loc('#callStrip').waitFor({state:'hidden'})
  assert.equal((await api('state',guest)).world.openCalls.length,0)
  assert.equal(await loc('#speech').inputValue(),draft)
  assert.deepEqual(op,[{op:'visit',id:call.id},{op:'post',text:publicNote},{op:'close',id:own.id}])
  stage='invite while alone'
  await loc('#speech').fill('')
  await page.touchscreen.tap(54,335)
  clearInterval(heartbeat)
  await api('leave',owner,{})
  registered=false
  await loc('#chatForm').waitFor({state:'hidden'})
  await loc('#callToggle').tap()
  await loc('#callDraft').waitFor()
  await fits()
  await shot('alone')
  assert.equal(await loc('#callDraft').inputValue(),'')
  await loc('#callToggle').tap()
  assert(await loc('#callStrip').isHidden())
  assert.deepEqual(errors,[])
  console.log('Passed desktop and touch invitations, real walk, no auto-speech, isolated public posting, draft retention and removal.')
 }catch(err){
  console.error(stage,errors)
  await shot('failure').catch(()=>{})
  throw err
 }finally{
  clearInterval(heartbeat)
  await browser.close()
  if(guest)await api('leave',guest,{})
  if(registered)await api('leave',owner,{})
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
