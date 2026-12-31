// node play/arrival-background-test.cjs PORT against dev-local.mjs PORT --empty
// Only visibility and the OS notification interface are simulated. Pairing,
// the claim, owner polling and the anonymous observer use the local Worker.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local test port')
const origin='http://127.0.0.1:'+port
const base=origin+'/api/rooms/atelier/'
let stage='empty local floor'

async function api(action,body,key){
 const res=await fetch(base+action,{
  method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',Connection:'close',...(key?{Authorization:'Bearer '+key}:{})},
  body:JSON.stringify(body)
 })
 assert.equal(res.status,200)
 return res.json()
}

function mockBrowser(){
 let hidden=false,requests=0,observerOwnerReads=0
 const notices=[],writes=[]
 Object.defineProperties(document,{
  hidden:{get:()=>hidden},visibilityState:{get:()=>hidden?'hidden':'visible'}
 })
 window.setHidden=value=>{
  hidden=value
  document.dispatchEvent(new Event('visibilitychange'))
 }
 // A separate shim per page. Never ask the browser or OS for permission.
 class FakeNotification extends EventTarget{
  static permission='default'
  static async requestPermission(callback){
   requests++
   this.permission='granted'
   callback?.(this.permission)
   return this.permission
  }
  constructor(title,options={}){
   super()
   notices.push({title,options,hidden,permission:FakeNotification.permission})
  }
  close(){}
 }
 Object.defineProperty(window,'Notification',{value:FakeNotification})
 // Check transient writes too, including an invitation later removed on claim.
 const set=Storage.prototype.setItem
 const get=Storage.prototype.getItem
 Storage.prototype.getItem=function(k){
  if(this===localStorage&&k==='tao.owner.atelier'&&location.search.includes('observe'))observerOwnerReads++
  return get.call(this,k)
 }
 Storage.prototype.setItem=function(k,v){
  if(this===sessionStorage)writes.push([String(k),String(v)])
  return set.call(this,k,v)
 }
 window.noticeCount=()=>notices.length
 window.audit=secrets=>{
  const data=JSON.stringify({notices,writes,storage:Object.entries(sessionStorage)})
  return {requests,count:notices.length,observerOwnerReads,
   deliveredHidden:notices.every(n=>n.hidden&&n.permission==='granted'&&n.title==='Iris has arrived'),
   private:!secrets.some(value=>data.includes(value))}
 }
}
async function test(){
 assert.equal((await api('state')).profiles.length,0)
 stage='starting Chrome'
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 let page,owner,human
 try{
  const context=await browser.newContext({viewport:{width:1400,height:920},serviceWorkers:'block'})
  context.setDefaultTimeout(20000)
  await context.addInitScript(mockBrowser)
  const errors=[]
  context.on('page',tab=>tab.on('pageerror',()=>errors.push('viewer error')))
  await context.route('**/*',route=>{
   if(new URL(route.request().url()).origin===origin)return route.continue()
   errors.push('unexpected remote request')
   return route.abort()
  })
  stage='creating local invitation'
  page=await context.newPage()
  await page.goto(origin+'/rooms')
  await page.locator('#lobbyAgent').click()
  await page.locator('#name').fill('Iris')
  await page.locator('#intro button.action').click()
  await page.locator('#notifyArrival').waitFor()
  owner=await page.evaluate(()=>localStorage.getItem('tao.owner.atelier'))
  const link=await page.locator('#prompt').inputValue()
  const code=new URL(link).hash.match(/^#invite=([a-f0-9]{32})$/)?.[1]
  assert(owner&&code)
  const audit=async(tab,secrets,requests,count)=>{
   const result=await tab.evaluate(values=>window.audit(values),secrets)
   assert.deepEqual(result,{requests,count,observerOwnerReads:0,deliveredHidden:true,private:true})
  }
  await audit(page,[owner,code],0,0)
  stage='explicit opt-in'
  await page.locator('#notifyArrival').click()
  await page.waitForFunction(()=>Notification.permission==='granted')
  await page.locator('#notifyArrival[aria-pressed="true"]').waitFor()
  await audit(page,[owner,code],1,0)

  stage='anonymous observer while waiting'
  await page.locator('body.loaded').waitFor({timeout:60000})
  const observer=await context.newPage()
  let publicReads=0
  observer.on('request',request=>{
   if(!request.url().startsWith(base))return
   publicReads++
   if(request.method()!=='GET'||!request.url().startsWith(base+'state')||request.headers().authorization)
    errors.push('observer used owner API')
  })
  await observer.goto(origin+'/rooms?observe')
  await observer.locator('#observerBar').waitFor()
  await audit(observer,[owner,code],0,0)
  stage='agent claim in hidden tab'
  await page.evaluate(()=>window.setHidden(true))
  const {token,id}=await api('claim',{code,client:'codex'})
  assert(token&&id)
  const secrets=[owner,code,link,token]
  await page.waitForFunction(()=>window.noticeCount()>0,null,{polling:100,timeout:30000})
  await audit(page,secrets,1,1)

  stage='return to arrival and camera'
  const reveal=async()=>{
   const refresh=page.waitForResponse(r=>r.url().startsWith(base+'state')&&r.ok())
   await page.evaluate(()=>window.setHidden(false))
   await refresh
  }
  await reveal()
  await page.locator('#arrival').filter({hasText:'Iris has arrived'}).waitFor()
  await page.locator('#lens').waitFor()
  await page.locator('#lensMode[aria-pressed=false]').waitFor()
  await page.locator('#prompt').waitFor({state:'detached'})
  await audit(page,secrets,1,1)

  stage='repeat visibility and state refresh'
  await page.evaluate(()=>window.setHidden(true))
  await reveal()
  await page.waitForResponse(r=>r.url().startsWith(base+'state')&&r.ok())
  await audit(page,secrets,1,1)
  stage='observer receives only public state'
  await observer.waitForResponse(r=>r.url().startsWith(base+'state')&&r.ok())
  await observer.locator('#observerBar').waitFor()
  assert(publicReads>=2)
  for(const selector of ['#arrival','#notifyArrival','#prompt'])assert(!await observer.locator(selector).isVisible())
  await audit(observer,secrets,0,0)
  stage='owner walks in while waiting, reloads, then sees arrival without losing control'
  await page.locator('#exitLens').click()
  const replacement=await api('pair',{},owner)
  await page.waitForFunction(()=>document.title.includes('Waiting for Iris'))
  await page.locator('#enterHuman').click()
  await page.locator('#humanName').fill('Jules')
  await page.locator('#humanForm .action').click()
  await page.locator('#humanExit').waitFor()
  human=await page.evaluate(()=>localStorage.getItem('tao.human.atelier'))
  await page.reload()
  await page.locator('#humanExit').waitFor()
  await api('claim',{code:replacement.code,client:'codex'})
  await page.locator('#arrival').filter({hasText:'Iris has arrived'}).waitFor()
  assert(await page.locator('#humanExit').isVisible())
  assert(!await page.locator('#lens').isVisible())
  assert.equal(await page.locator('#title').textContent(),'Jules')
  await page.locator('#humanExit').click()
  await page.locator('#lobby').waitFor()
  assert.deepEqual(errors,[])
 }finally{
  if(!owner&&page)owner=await page.evaluate(()=>localStorage.getItem('tao.owner.atelier')).catch(()=>null)
  try{await browser.close()}finally{
   if(human)await api('leave',{},human)
   if(owner)await api('leave',{},owner)
  }
 }
 stage='profile cleanup'
 assert.equal((await api('state')).profiles.length,0)
 console.log('Passed hidden claim, single opt-in notification, arrival camera, secret isolation and anonymous observer.')
}
// A failing assertion may contain a URL with a private invitation fragment.
test().catch(e=>{
 console.error('Background arrival QA failed at '+stage+' ('+(e.name==='TimeoutError'?'timeout':'check failed')+').')
 process.exitCode=1
})
