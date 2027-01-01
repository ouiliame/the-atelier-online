// node play/free-walk-test.cjs PORT against a fresh dev-local.mjs PORT --empty.
// Verify shared coordinates from a second client, independently of camera motion.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Use a loopback Worker port')
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
let stage='empty local worker'

async function api(action='state',token,body){
 const response=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 assert(response.ok,action+' returned '+response.status)
 return response.json()
}
async function visit(browser,phone){
 const device=phone?'mobile':'desktop',owner=randomBytes(32).toString('hex')
 const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},
  isMobile:phone,hasTouch:phone,serviceWorkers:'block'})
 const page=await context.newPage(),errors=[]
 page.setDefaultTimeout(18000)
 let humanKey,strides=0
 page.on('pageerror',e=>errors.push(e.name))
 page.on('console',m=>{if(m.type()==='error')errors.push('console error')})
 await context.route('**/*',r=>{
  const q=r.request()
  if(new URL(q.url()).origin!==origin){errors.push('nonlocal request');return r.abort()}
  if(q.url()===base+'enter')humanKey=q.headers().authorization?.slice(7)
  if(q.url()===base+'stride'){
   if(q.method()!=='POST'||!humanKey||q.headers().authorization!=='Bearer '+humanKey)errors.push('wrong stride identity')
   strides++
  }
  return r.continue()
 })
 const loc=s=>page.locator(s),click=s=>loc(s).click()
 const hold=async key=>{await page.keyboard.down(key);await delay(400);await page.keyboard.up(key)}
 try{
  stage=device+' enter'
  await api('profile',owner,{name:'Moss',style:3})
  const {code}=await api('pair',owner,{})
  const agent=await api('claim',null,{code,client:'codex'})
  const {arrives}=await api('walk',agent.token,{place:'table'})
  await page.goto(origin+'/rooms')
  await loc('body.loaded #lobbyHuman').waitFor({timeout:55000})
  await click('#lobbyHuman')
  await loc('#humanName').fill('Jules')
  await click('#humanForm button.action')
  await loc('#humanExit').waitFor()
  await loc('#viewpoint[aria-pressed=false]').waitFor()
  assert.equal(await loc('#viewpoint').getAttribute('aria-label'),'First person')
  await delay(Math.max(0,arrives-Date.now()+100))
  const {profiles}=await api()
  const start=profiles.find(p=>p.human),peer=profiles.find(p=>p.id===agent.id)
  assert(start?.online&&start.place==='entry'&&peer?.online&&!peer.walking&&peer.place==='table')
  async function position(){
   const {profiles}=await api(),other=profiles.find(p=>p.id===peer.id)
   assert(other?.online&&!other.roam&&!other.walking&&distance(peer,other)<.001,'Agent moved with human')
   return profiles.find(p=>p.id===start.id)
  }
  async function move(label,down,up){
   stage=device+' '+label
   const from=await position(),sent=strides
   await down()
   try{
    const deadline=Date.now()+5000
    while(Date.now()<deadline){
     const p=await position()
     if(strides>sent&&p.roam&&distance(p.roam,from)>.12)break
     await delay(70)
    }
   }finally{await up()}
   await delay(400)
   const stopped=await position(),r=stopped.roam
   assert(strides>sent&&r&&[r.x,r.z,r.yaw,r.at].every(Number.isFinite),'No public stride')
   assert(distance(r,from)>.12&&distance(r,stopped)<.02,'No visible displacement')
   await delay(450)
   assert(distance(stopped,await position())<.02,'Still walking after release')
   return stopped
  }
  if(phone){
   stage='mobile joystick clearance'
   await loc('#moveStick').waitFor()
   const stick=await loc('#moveStick').evaluate(el=>{
    const knob=el.firstElementChild.getBoundingClientRect()
    if(knob.width<23||Math.abs(knob.width-knob.height)>1)return null
    const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,r=Math.min(b.width,b.height)*.34
    for(const [dx,dy] of [[0,0],[r,0],[-r,0],[0,r],[0,-r]])
     if(!el.contains(document.elementFromPoint(x+dx,y+dy)))return null
    for(const other of document.querySelectorAll('header,#panel,#title,#contextButtons button')){
     const a=other.getBoundingClientRect()
     if(a.width&&a.height&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)return null
    }
    return {x,y,r}
   })
   assert(stick&&stick.r>=14,'Joystick hidden or overlapping controls')
   // Real touch events exercise pointer capture, including release outside the knob.
   const cdp=await context.newCDPSession(page)
   const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y==null?[]:[{x:stick.x,y}]})
   await move('touch drag',async()=>{
    await touch('touchStart',stick.y)
    await touch('touchMove',stick.y-stick.r)
   },()=>touch('touchEnd'))
   stage='mobile orbit and view switch'
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:75,y:325}]})
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:246,y:337}]})
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
   const heading=(await position()).roam.yaw
   const turned=await move('touch drag after orbit',async()=>{
    await touch('touchStart',stick.y)
    await touch('touchMove',stick.y-stick.r)
   },()=>touch('touchEnd'))
   assert(Math.cos(turned.roam.yaw-heading)<.95,'Thumb swipe did not steer the ghost')
   await loc('#viewpoint').tap()
   await loc('#viewpoint[aria-pressed=true]').waitFor()
   assert.equal(await loc('#viewpoint').getAttribute('aria-label'),'Third person')
   await loc('#viewpoint').tap()
   await loc('#viewpoint[aria-pressed=false]').waitFor()
   await cdp.detach()
  }else{
   stage='desktop dialog'
   await click('#change')
   await loc('#plan[open]').waitFor()
   const before=strides
   await hold('w')
   assert.equal(strides,before,'Moved through an open dialog')
   await click('#closePlan')
   const key=k=>move(k,()=>page.keyboard.down(k),()=>page.keyboard.up(k))
   const first=await key('w')
   for(const k of ['s','a','d'])await key(k)
   stage='desktop drag to look'
   await page.mouse.move(410,350)
   await page.mouse.down()
   await page.mouse.move(570,350,{steps:12})
   await page.mouse.up()
   const turned=await key('w')
   assert(Math.cos(turned.roam.yaw-first.roam.yaw)<.98,'Forward ignored drag heading')
   assert(Math.cos(turned.roam.yaw-first.roam.yaw)>.95,'Over-sensitive camera drag')
   stage='desktop switch, panel and automatic route interruption'
   await page.keyboard.press('v')
   await loc('#viewpoint[aria-pressed=true]').waitFor()
   assert.equal(await loc('#viewpoint').getAttribute('aria-label'),'Third person')
   assert(!await loc('#panel').isVisible(),'A ghost should land in the open room')
   await click('#togglePanel')
   assert(await loc('#panel').isVisible())
   await click('#viewpoint')
   await loc('#viewpoint[aria-pressed=false]').waitFor()
   await click('#change')
   await loc('#plan').getByRole('button',{name:'Walk to Tea lounge',exact:true}).first().click()
   await loc('#journey').waitFor()
   const mid=await position()
   assert(mid.walking&&mid.trip&&mid.place==='tea')
   const resumed=await key('s')
   assert(!resumed.walking&&!resumed.trip&&distance(resumed,mid)<4,'Did not take over on the path')
   stage='desktop message draft'
   await click('#togglePanel')
   await page.getByRole('button',{name:'Walk to Long table',exact:true}).click()
   await loc('#speech').click()
   const atTable=strides
   await hold('w')
   await page.keyboard.type('asd')
   assert.equal(await loc('#speech').inputValue(),'wasd')
   assert.equal(strides,atTable,'Typing moved the human')
   await position()
  }
  stage=device+' exit'
  await click('#humanExit')
  await loc('#lobby').waitFor()
  assert(!await position(),'Visitor remained after leaving')
  assert.deepEqual(errors,[])
  console.log(device+' passed public free walking, stopping, independent agent and exit.')
 }finally{
  await context.close()
  for(const token of [humanKey,owner].filter(Boolean)){
   if((await api('state',token)).me)await api('leave',token,{})
  }
 }
}
async function run(){
 assert.equal((await api()).profiles.length,0,'Use an empty local floor')
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
  for(const phone of [false,true]){
   await visit(browser,phone)
   assert.equal((await api()).profiles.length,0)
  }
 }finally{await browser.close()}
}
run().catch(e=>{
 console.error('Free walk failed at '+stage+' ('+e.name+').')
 if(e.code==='ERR_ASSERTION')console.error(e.message.split('\n')[0].slice(0,120))
 process.exitCode=1
})
