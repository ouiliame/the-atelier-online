// Run "node play/frag-controls-test.cjs <port>" against an empty local
// Wrangler game. Drive both input paths through the actual rendered scene.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const port=Number(process.argv[2]||8790)
assert(Number.isInteger(port)&&port>0&&port<65536)
const url='http://127.0.0.1:'+port+'/play'
const errors=[]
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(ok,label){
 for(let i=0;i<120;i++){
  if(ok())return
  await delay(35)
 }
 assert.fail('Timed out waiting for '+label)
}
async function guest(browser,mobile){
 const page=await browser.newPage({viewport:mobile?{width:393,height:852}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile})
 const frames=[],out=[]
 let id
 page.on('pageerror',e=>errors.push(e.message))
 page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname!=='/frag')errors.push('Unexpected socket '+new URL(socket.url()).pathname)
  socket.on('framesent',f=>out.push(JSON.parse(f.payload)))
  socket.on('framereceived',f=>{
   const m=JSON.parse(f.payload)
   if(m.type==='welcome')id=m.id
   frames.push(m)
  })
 })
 await page.goto(url+(mobile?'?mode=frag':''))
 await page.waitForSelector('body.ready')
 if(!mobile){
  await page.click('#fragMode')
  await page.click('#socialMode')
  await page.click('#fragMode')
  await page.fill('#name','Tester')
 }
 await page.waitForSelector('body.after-hours')
 await page.click('#enter')
 await page.waitForSelector('#arenaHUD:not([hidden])')
 const me=()=>frames.at(-1).players.find(p=>p.id===id)
 return {page,frames,out,me,id}
}
;(async()=>{
 const status=async path=>(await (await fetch(new URL(path,url))).json()).online
 assert.equal(await status('frag-status'),0)
 const others=await status('status')
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
 try{
  const a=await guest(browser,false),p=a.page,first=a.me()
  assert.equal(a.frames[0].players.filter(q=>q.bot).length,3)
  assert(await p.evaluate(()=>document.pointerLockElement===document.querySelector('#room')))
  await p.mouse.down()
  await until(()=>a.me().ammo<first.ammo-1,'held fire')
  await p.mouse.up()
  await p.keyboard.press('r')
  await until(()=>a.me().reload>0,'reload')
  await until(()=>a.me().ammo===first.ammo,'fresh magazine')
  await p.mouse.down({button:'right'})
  await delay(150)
  await p.mouse.up({button:'right'})
  assert.equal(a.out.filter(m=>m.type==='fire'&&m.on).length,1)
  await p.keyboard.down('w')
  await until(()=>a.me().z>first.z+.15,'walk')
  await p.keyboard.up('w')
  await p.keyboard.down('Tab')
  await p.waitForSelector('#ranks .scoreline.own')
  assert.equal(await p.locator('#ranks .scoreline').count(),4)
  await p.keyboard.up('Tab')
  await p.evaluate(()=>document.exitPointerLock())
  await p.waitForSelector('#gameMenu')
  const b=await guest(browser,true),phone=b.page
  await until(()=>a.frames.at(-1).players.some(o=>o.id===b.id),'second player')
  assert.equal(await status('status'),others)
  const pos=await phone.locator('#touchFire').boundingBox()
  const client=await phone.context().newCDPSession(phone)
  const touch=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints})
  await touch('touchStart',[{x:pos.x+pos.width/2,y:pos.y+pos.height/2}])
  await until(()=>a.frames.some(f=>f.shots.some(s=>s.id===b.id)),'mobile shots on desktop')
  await touch('touchEnd',[])
  await until(()=>b.out.some(m=>m.type==='fire'&&m.on===false),'release touch trigger')
  await p.bringToFront()
  await p.click('#exitArena')
  await p.waitForSelector('body.ready:not(.after-hours)')
  assert.equal(await status('frag-status'),1)
  assert.deepEqual(errors,[])
  console.log('Passed mode switching, pointer lock, trigger, reload, walk, scores, touch, replication and studio isolation.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
