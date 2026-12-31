// Use an empty local Worker after building viewer/game. A stationary
// secondary click once sent the same move packets as a primary click.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const port=Number(process.argv[2]||8790)
assert(Number.isInteger(port)&&port>0&&port<65536)
const url='http://127.0.0.1:'+port+'/play'
;(async()=>{
 assert.equal((await (await fetch(new URL('/status',url))).json()).online,0)
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--disable-background-timer-throttling']})
 try{
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  const data=[],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',w=>w.on('framesent',e=>{if(String(e.payload)[0]==='{')data.push(JSON.parse(e.payload))}))
  await p.goto(url)
  await p.waitForSelector('body.ready')
  await p.fill('#name','Scout')
  await p.click('#enter')
  await p.waitForSelector('#game:not([hidden])')
  await p.waitForTimeout(1100)
  data.length=0
  await p.mouse.click(1035,447,{button:'right'})
  await p.waitForSelector('#context')
  await p.waitForTimeout(250)
  assert.equal(data.length,0,'Right-click must only open actions')
  await p.keyboard.press('Escape')
  await p.mouse.move(830,488)
  await p.mouse.down({button:'right'})
  await p.mouse.move(791,514,{steps:7})
  await p.mouse.up({button:'right'})
  assert(await p.isHidden('#context'))
  assert.equal(data.length,0,'Pan must not invoke an action or walk')
  await p.mouse.click(721,428)
  await p.waitForTimeout(950)
  const walk=data.filter(m=>m.type==='move')
  assert.ok(walk.length>3)
  assert.ok(Math.hypot(walk.at(-1).x-walk[0].x,walk.at(-1).z-walk[0].z)>.4)
  assert.deepEqual(errors,[])
  console.log('Passed secondary click, drag and primary walk in Chromium')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
