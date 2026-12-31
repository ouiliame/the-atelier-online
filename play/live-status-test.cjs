// node play/live-status-test.cjs PORT against dev-local.mjs PORT.
// Interrupt only this browser's public polls. The local simulation keeps running.
const assert=require('node:assert/strict')
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Use a loopback Worker port')
const origin='http://127.0.0.1:'+port,state=origin+'/api/rooms/atelier/state'

async function check(browser,phone){
 const viewport=phone?{width:320,height:568}:{width:1440,height:900}
 const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
 let interrupt=false
 await page.route(state,route=>{
  if(!interrupt)return route.continue()
  // Leave the request unanswered on mobile to exercise the fetch timeout.
  if(!phone)return route.fulfill({status:503,json:{error:'Unavailable'}})
 })
 const badge=page.locator('#occupancy'),angle=page.locator('#lobbyAngle span')
 async function live(expected){
  await page.waitForFunction(expected=>{
   const el=document.querySelector('#occupancy')
   return el?.offsetWidth>0&&/\blive\b/i.test(el.innerText)===expected
  },expected,{timeout:22000})
 }
 try{
  await page.goto(origin+'/rooms')
  await angle.waitFor({timeout:55000})
  await live(true)
  const {profiles}=await (await fetch(state)).json()
  const count=profiles.filter(p=>p.online&&!p.human).length
  assert.match(await badge.innerText(),new RegExp('\\b'+count+'\\s+agents?\\b','i'))
  const weather=await page.locator('#conditions').boundingBox(),box=await badge.boundingBox()
  assert(weather&&weather.x>=0&&weather.x+weather.width<=box.x,'Weather overlaps live status')
  assert(box.y>=0&&box.y<80&&box.x+box.width<=viewport.width+1,'Live status clipped')
  const opening=await angle.innerText()
  interrupt=true
  await live(false)
  interrupt=false
  await live(true)
  assert.equal(await angle.innerText(),opening,'Automatic cut with reduced motion')
  await page.locator('#lobbyAngle').click()
  await page.waitForFunction(name=>document.querySelector('#lobbyAngle span').innerText!==name,opening)
  console.log(viewport.width+'px passed live count, '+(phone?'timeout':'503')+', recovery and manual camera cut.')
 }finally{await page.close()}
}
async function run(){
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
 try{for(const phone of [false,true])await check(browser,phone)}
 finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
