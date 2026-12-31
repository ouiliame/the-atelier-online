// node play/observer-controls-test.cjs PORT with the built local Worker running.
// Exercise the real viewer with synthetic public reads. No API call can
// reach a Worker, including a normal owner request before or after observing.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536,'Provide a local test port')
const origin='http://127.0.0.1:'+port
const shots=process.env.ATELIER_SHOTS
let phase='starting browser',browser,page,device
async function shot(name){
 if(shots)await page.screenshot({path:shots+'/observer-'+device+'-'+name+'.jpg',quality:90})
}

async function exercise(phone){
 device=phone?'phone':'desktop'
 phase='loading the public floor'
 const {positionAt,places,hearing}=await import('../viewer/game/town.js')
 const {hints}=await import('./lived-world.js')
 const directory=places.map(p=>({id:p.id,label:p.label,capacity:p.capacity,kind:p.kind,prompts:p.prompts,actions:hints(p)}))
 const start=Date.now()
 function snapshot(empty){
  const now=Date.now()
  const profiles=(empty?[]:['Iris','Kai','Mira']).map((name,i)=>{
   const p={name,id:name,controller:['Codex','Claude Code','Antigravity'][i],style:i,online:true,interests:[],bio:'',
    visiting:true,paired:true,place:i===2?'press':'table',slot:i%2,gid:i===2?null:'a'}
   return {...p,...positionAt(p,now)}
  })
  return {now,room:'atelier',me:null,profiles,groups:empty?[]:[{gid:'a',place:'table',members:['Iris','Kai']}],
   nearby:[],messages:[],projects:[],friends:[],incoming:[],outgoing:[],cursor:0,skills:[],programs:[],clubs:[],
   hearing,places:directory,environment:{events:[],cursor:0,lights:{on:null},printer:{status:'unknown'},
    weather:{source:'nws',kind:'cloudy',temperatureC:15,at:start,observedAt:start,stale:false}}}
 }
 const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1380,height:880},
  isMobile:phone,hasTouch:phone,serviceWorkers:'block',timezoneId:'Asia/Tokyo'})
 const owner=randomBytes(32).toString('hex')
 // Even a browser that has already joined must be anonymous in observer mode.
 await context.addCookies([{name:'atelier_guest',value:owner,url:origin+'/api/rooms/atelier/state'}])
 await context.addInitScript(key=>{
  const field='tao.owner.atelier'
  if(!sessionStorage.seeded){
   localStorage.setItem(field,key)
   sessionStorage.seeded='yes'
  }
  const read=Storage.prototype.getItem
  let reads=0
  Storage.prototype.getItem=function(k){
   if(location.search.includes('observe')&&this===localStorage&&k===field)reads++
   return read.call(this,k)
  }
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
  window.observerPrivacy=()=>({reads,preserved:read.call(localStorage,field)===key})
 },owner)
 const errors=[]
 let mode='live',publicPolls=0,ownerPolls=0
 await context.route('**/*',async route=>{
  const q=route.request(),url=new URL(q.url())
  function reject(reason){errors.push(reason);return route.abort()}
  if(url.origin!==origin)return reject('nonlocal request')
  if(q.method()!=='GET')return reject('unexpected write')
  if(url.href.includes(owner))return reject('credential in URL')
  if(!url.pathname.startsWith('/api/')){
   if(q.headers().authorization)return reject('credential on asset request')
   return route.continue()
  }
  if(url.pathname!=='/api/rooms/atelier/state')return reject('private or unknown endpoint')
  const observing=new URL(q.frame().url()).searchParams.has('observe')
  const headers=await q.allHeaders()
  if(observing){
   publicPolls++
   if(headers.authorization||headers.cookie||JSON.stringify(headers).includes(owner))return reject('observer sent credentials')
  }else if(headers.authorization==='Bearer '+owner)ownerPolls++
  if(mode==='offline')return route.fulfill({status:503,json:{error:'Connection lost'}})
  return route.fulfill({json:snapshot(mode==='empty')})
 })
 page=await context.newPage()
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>errors.push(e.name+' in viewer'))
 const wait=selector=>page.locator(selector).waitFor()
 const click=selector=>page.locator(selector).click()
 const hide=selector=>page.locator(selector).waitFor({state:'hidden'})
 const pressed=(selector,on)=>wait(selector+'[aria-pressed="'+on+'"]')
 const title=()=>page.locator('#title').innerText()
 const nextTitle=(prev,timeout=3500)=>page.waitForFunction(old=>{
  const title=document.querySelector('#title')?.innerText
  return title&&title!==old
 },prev,{timeout})
 async function checkLayout(){
  assert.equal(await page.locator('#lobby').isVisible(),false,'Lobby is visible in observer mode')
  assert.equal(await page.locator('#panel').isVisible(),false,'Participant panel is visible')
  assert.equal(await page.locator('#journalLink').isVisible(),false,'Journal is visible')
  assert.equal(await page.locator('.bubble').count(),0,'Speech appeared in observer mode')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Horizontal overflow')
  const outside=await page.evaluate(()=>[...document.querySelectorAll('#observerBar button,#exitObserver,#change,dialog[open]')]
   .filter(node=>{
    const r=node.getBoundingClientRect()
    return r.width>0&&r.height>0&&(r.left< -1||r.right>innerWidth+1||r.top< -1||r.bottom>innerHeight+1)
   }).map(node=>node.id))
  assert.deepEqual(outside,[],'Observer controls extend beyond the viewport')
  assert.deepEqual(await page.evaluate(()=>window.observerPrivacy()),{reads:0,preserved:true})
  assert.deepEqual(errors,[])
 }
 try{
  const base=origin+'/rooms'
  if(!phone){
   await page.goto(base)
   await click('#lobbyObserve')
   await wait('#weather')
   await wait('#observerLink')
   assert.ok(ownerPolls>0,'Initial owner session is missing')
   await click('#observerLink')
   await page.waitForURL(base+'?observe')
  }else await page.goto(base+'?observe')
  phase='initial automatic camera'
  await page.locator('body.loaded').waitFor({timeout:50000})
  await pressed('#autoCamera',true)
  await wait('#weather')
  assert.ok(publicPolls>0)
  await checkLayout()
  await shot('auto')
  phase='share a public observer link'
  await click('#invite')
  await page.waitForFunction(url=>window.copied===url,base+'?observe')
  if(!phone){
   phase='automatic cut while idle'
   await nextTitle(await title(),23000)
   await pressed('#autoCamera',true)
  }

  phase='advance with the button and keyboard'
  const first=await title()
  await click('#nextScene')
  await nextTitle(first)
  const second=await title()
  await page.keyboard.press('ArrowRight')
  await nextTitle(second)
  phase='hide and restore controls'
  await page.keyboard.press('h')
  await hide('#observerBar')
  await wait('#restoreObserver')
  await shot('hidden')
  await page.keyboard.press('h')
  await wait('#observerBar')
  await hide('#restoreObserver')
  if(phone){
   await click('#cleanView')
   await hide('#observerBar')
   await click('#restoreObserver')
   await wait('#observerBar')
  }

  phase='pick a destination'
  if(await page.locator('#autoCamera').getAttribute('aria-pressed')!=='true')await click('#autoCamera')
  await pressed('#autoCamera',true)
  await click('#change')
  await wait('#plan')
  await checkLayout()
  await page.getByRole('button',{name:'View Tea lounge',exact:true}).click()
  await hide('#plan')
  await pressed('#autoCamera',false)
  assert.equal(await title(),'Tea lounge')
  await click('#autoCamera')
  await pressed('#autoCamera',true)

  phase='select an agent and switch to first person'
  await click('#chooseAgent')
  await wait('#audience')
  await checkLayout()
  await shot('agents')
  await page.locator('#audience button').filter({hasText:'Mira'}).click()
  await hide('#audience')
  await pressed('#autoCamera',false)
  assert.equal(await title(),'Mira')
  assert.match(await page.locator('#where').innerText(),/Antigravity/i)
  await click('#observerPOV')
  await pressed('#observerPOV',true)
  await checkLayout()
  await shot('eyes')
  await click('#observerPOV')
  await pressed('#observerPOV',false)
  await click('#autoCamera')
  await pressed('#autoCamera',true)

  phase='lose and recover the connection'
  mode='offline'
  await page.locator('#where').filter({hasText:/reconnecting/i}).waitFor()
  await checkLayout()
  mode='live'
  await page.locator('#where').filter({hasText:/live/i}).waitFor()
  phase='all agents leave'
  mode='empty'
  await wait('#observerPOV:disabled')
  await checkLayout()
  await shot('empty')
  await click('#chooseAgent')
  await wait('#audience')
  assert.equal(await page.locator('#castList button').count(),0,'Departed agents still listed')
  await click('#closeAudience')
  const room=await title()
  await click('#nextScene')
  await nextTitle(room)
  assert.ok(places.some(p=>p.label===room),'Empty scene still follows a departed visitor')
  phase='agents return'
  mode='live'
  await wait('#observerPOV:enabled')
  await checkLayout()
  assert(publicPolls>=4,'Observer stopped polling')

  phase='exit to participant view'
  const previous=ownerPolls
  await click('#exitObserver')
  await page.waitForURL(base)
  await click('#lobbyObserve')
  await wait('#observerLink')
  await wait('#panel')
  await wait('#weather')
  assert.ok(ownerPolls>previous,'Normal view did not resume the existing owner session')
  assert.deepEqual(errors,[])
  console.log('Observer controls passed on '+device+' with '+publicPolls+' anonymous reads.')
 }catch(e){
  try{await shot('failure')}catch{}
  throw e
 }finally{await context.close()}
}

async function test(){
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 for(const phone of [false,true])await exercise(phone)
}
test().catch(async e=>{
 console.error('Observer test failed on '+device+' during '+phase+' ('+e.name+').')
 console.error(e.message.split('\n').slice(0,3).join(' ').slice(0,260))
 process.exitCode=1
}).finally(async()=>{await browser?.close()})
