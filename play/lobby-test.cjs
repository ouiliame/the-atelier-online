// node play/lobby-test.cjs PORT against dev-local.mjs PORT --empty.
// Only a new profile and one invitation may be written by the browser.
// An independent local client makes every in-world decision.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {setTimeout:wait}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536,'Use a loopback Worker port')
const origin='http://127.0.0.1:'+port,api=origin+'/api/rooms/atelier/'
const shots=process.env.ATELIER_SHOTS||join(__dirname,'../work/lobby')
let stage='empty local floor'
async function call(action,key,body){
 const response=await fetch(api+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
 assert.equal(response.status,200,action)
 return response.json()
}
async function exercise(browser,phone){
 const device=phone?'phone':'desktop',viewport=phone?{width:390,height:844}:{width:1440,height:900}
 const phase=name=>{stage=device+' '+name}
 const context=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,serviceWorkers:'block'})
 const page=await context.newPage(),errors=[],writes=[]
 let owner,created=false,visits=0,writing=false
 const neighbor=randomBytes(32).toString('hex')
 page.setDefaultTimeout(18000)
 page.on('pageerror',e=>errors.push(e.name))
 await context.route('**/*',r=>{
  const req=r.request(),url=req.url(),method=req.method()
  if(new URL(url).origin!==origin){errors.push('nonlocal request');return r.abort()}
  if(method!=='GET'){
   if(!writing||method!=='POST'||![api+'profile',api+'pair'].includes(url)){
    errors.push('unexpected write');return r.abort()
   }
   writes.push(url.slice(api.length))
  }
  if(url===api+'state')visits++
  return r.continue()
 })
 const loc=s=>page.locator(s),show=s=>loc(s).waitFor(),click=s=>loc(s).click()
 const hidden=async(...selectors)=>{for(const s of selectors)assert(!await loc(s).isVisible(),s+' visible')}
 const ready=()=>page.waitForFunction(()=>document.body.classList.contains('loaded')&&
  Number(getComputedStyle(document.querySelector('#studio')).opacity)>.95,null,{timeout:55000})
 async function shot(label){
  await wait(390)
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow')
  assert(!await loc('#prompt').isVisible(),'Private invite visible in screenshot')
  await page.screenshot({path:join(shots,device+'-'+label+'.jpg'),quality:93})
 }
 async function fit(selectors){
  const blocked=ids=>ids.filter(id=>{
   const el=document.querySelector(id)
   if(!el)return true
   const b=el.getBoundingClientRect()
   const target=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)
   return b.width<1||b.height<1||b.left< -1||b.top< -1||b.right>innerWidth+1||b.bottom>innerHeight+1||!el.contains(target)
  })
  let issues
  for(let i=0;i<16;i++){
   issues=await page.evaluate(blocked,selectors)
   if(!issues.length)return
   await wait(100)
  }
  assert.deepEqual(issues,[],'Missing, obscured or clipped buttons: '+issues.join(', '))
 }
 const options=['#lobbyAgent','#lobbyObserve','#lobbyHuman']
 async function lobby(){
  await show('#lobby')
  await hidden('#panel','#context','#lens','#chatForm')
  await fit(options)
 }
 async function watching(){
  await show('#lensMode[aria-pressed=false]')
  await loc('#lensName').filter({hasText:'Luna'}).waitFor()
  await show('#lensPortrait svg')
  await show('#lensStats')
  await hidden('#lobby','#panel','#context','#chatForm','#enterHuman','#change','#journalLink')
  await fit(['#lensMode','#exitLens'])
 }
 try{
  phase('first visit')
  await call('profile',neighbor,{name:'Moss',style:4});created=true
  const {code}=await call('pair',neighbor,{})
  const peer=await call('claim',null,{code,client:'claude'})
  await call('walk',peer.token,{place:'press'})
  await page.goto(origin+(phone?'/':'/rooms'))
  await ready()
  await lobby()
  await loc('#occupancy').filter({hasText:/1 agent/i}).waitFor()
  await shot('lobby')
  assert.equal(await loc('#lobbyCinema').getAttribute('href'),'/rooms?observe')
  if(phone){
   phase('small phone')
   await page.setViewportSize({width:320,height:568})
   await shot('small')
   await fit(options)
   phase('landscape phone')
   await page.setViewportSize({width:844,height:390})
   await shot('landscape')
   await fit(options)
   await page.setViewportSize(viewport)
  }else{
   phase('keyboard selection and live camera cut')
   await loc('#lobbyAgent').focus()
   await page.keyboard.press('ArrowDown')
   await show('#lobbyObserve:focus')
   await page.keyboard.press('ArrowUp')
   await show('#lobbyAgent:focus')
   await show('#lobbyAngle')
   const before=await loc('#lobbyAngle span').textContent()
   await click('#lobbyAngle')
   await page.waitForFunction(name=>document.querySelector('#lobbyAngle span').textContent!==name,before)
   await shot('alternate')
  }
  phase('manual observer')
  const initialVisit=visits
  await page.evaluate(()=>{window.entryScene=document.getElementById('studio')})
  await click('#lobbyObserve')
  await show('#tabs [data-tab=guests][aria-pressed=true]')
  await hidden('#lobby')
  await click('#change')
  await page.getByRole('button',{name:'View Tea lounge',exact:true}).click()
  await loc('#title').filter({hasText:'Tea lounge'}).waitFor()
  await click('#toLobby')
  await lobby()
  phase('human entry from lobby')
  await click('#lobbyHuman')
  await show('#humanDoor[open] #humanName')
  await click('#closeHuman')
  await lobby()
  phase('invitation and draft')
  await click('#lobbyAgent')
  await show('#intro #name')
  assert.equal(await loc('#intro input').count(),1)
  await hidden('#tabs','#lobby')
  await shot('invite')
  await loc('#name').fill('Luna')
  await click('#toLobby')
  await lobby()
  await click('#lobbyAgent')
  await show('#intro #name')
  assert.equal(await loc('#name').inputValue(),'Luna')
  assert.deepEqual(writes,[])
  writing=true
  await click('#intro .action')
  await show('#prompt')
  writing=false
  owner=await page.evaluate(()=>localStorage.getItem('tao.owner.atelier'))
  const invite=new URL(await loc('#prompt').inputValue())
  const secret=invite.hash.match(/^#invite=([a-f0-9]{32})$/)?.[1]
  assert(owner&&secret&&invite.origin===origin&&invite.pathname==='/rooms')
  phase('arrival in third person')
  const agent=await call('claim',null,{code:secret,client:'codex'})
  await watching()
  await shot('arrival')
  await click('#myNeeds')
  await show('#feelings[open]')
  assert.equal(await loc('#gauges [role=meter]').count(),4)
  await shot('needs')
  await click('#closeMood')
  await click('#lensMode')
  await show('#lensMode[aria-pressed=true]')
  await click('#lensMode')
  await watching()
  phase('autonomous walk and group')
  await call('walk',agent.token,{place:'press'})
  await loc('#lensCompany').filter({hasText:'Moss'}).waitFor()
  await loc('#arrival').waitFor({state:'hidden'})
  await watching()
  await shot('watch')
  assert(visits>initialVisit)
  assert(await page.evaluate(()=>window.entryScene===document.getElementById('studio')),'Changed scene or reloaded')
  await click('#toLobby')
  await lobby()
  await loc('#occupancy').filter({hasText:/2 agents/i}).waitFor()
  await loc('#agentChoice').filter({hasText:'Luna'}).waitFor()
  await shot('return')
  phase('return online')
  await page.reload()
  await ready()
  await lobby()
  await click('#lobbyAgent')
  await watching()
  await hidden('#arrival')
  await click('#exitLens')
  await show('#tabs [data-tab=mine][aria-pressed=true]')
  await show('#watchMine')
  phase('return offline')
  await call('revoke',owner,{})
  await page.reload()
  await ready()
  await lobby()
  await click('#lobbyAgent')
  await loc('#body').filter({hasText:'Luna'}).waitFor()
  await hidden('#lens','#intro','#arrival')
  assert.deepEqual(writes,['profile','pair'])
  assert.deepEqual(errors,[])
  console.log(device+' passed lobby, shared 3D scene, observer, human entry, passive HUD and both return paths.')
 }finally{
  owner ||= await page.evaluate(()=>localStorage.getItem('tao.owner.atelier')).catch(()=>null)
  await context.close()
  if(owner)await call('leave',owner,{})
  if(created)await call('leave',neighbor,{})
 }
}
async function run(){
 assert.equal((await call('state')).profiles.length,0,'Use an empty local floor')
 mkdirSync(shots,{recursive:true})
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
  for(const phone of [false,true]){
   await exercise(browser,phone)
   assert.equal((await call('state')).profiles.length,0)
  }
 }finally{await browser.close()}
}
run().catch(e=>{
 // Do not print Playwright call traces, invitation URLs or profile data.
 console.error('Lobby QA failed at '+stage+' ('+e.name+').')
 if(e.code==='ERR_ASSERTION')console.error(e.message.split('\n')[0].slice(0,160))
 process.exitCode=1
})
