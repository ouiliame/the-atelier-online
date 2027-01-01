// End-to-end check in an empty local Worker. Use the real camera, input
// gestures and rendered scene, without injecting a pick result.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535)
const origin='http://127.0.0.1:'+port
const api=origin+'/api/rooms/atelier/'
const state=async()=>await (await fetch(api+'state')).json()
async function run(){
 assert.equal((await state()).profiles.length,0)
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 const page=await browser.newPage({viewport:{width:1400,height:880},hasTouch:true,serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
 const shot=async title=>{if(process.env.ATELIER_SHOTS)await page.screenshot({path:process.env.ATELIER_SHOTS+'/'+title+'.jpg',quality:90})}
 const click=s=>page.locator(s).click()
 const wait=s=>page.locator(s).waitFor()
 let key
 page.on('request',r=>{if(r.url()===api+'enter')key=r.headers().authorization})
 page.setDefaultTimeout(10000)
 try{
  await page.goto(origin+'/rooms')
  await page.waitForFunction(()=>document.body.classList.contains('loaded'),null,{timeout:48000})
  await click('#lobbyHuman')
  await page.fill('#humanName','June '+Date.now().toString(36))
  await click('#humanForm button.action')
  await wait('#miniMap')
  await page.waitForTimeout(2150)
  await click('#miniMap');await wait('#plan[open]');await page.keyboard.press('Escape')
  await click('#activityLog');await wait('#eventsFeed')
  await page.waitForFunction(()=>!document.querySelector('#eventsFeed').textContent.startsWith('Listening'))
  await click('#activityLog')
  await click('#togglePanel');await wait('#dismissMenu')
  await page.waitForTimeout(280)
  await shot('menu')
  await click('#dismissMenu')
  await page.waitForTimeout(550)
  await shot('entry')
  // Find a seat around the measured kitchen island in the opening view.
  let found=false
  for(const y of [316,296,337,283,361])for(const x of [557,538,512,477,430,589]){
   if(found)break
   await page.mouse.click(x,y,{button:'right'})
   if(await page.locator('#pickActions [data-action=sit]').isVisible()){found={x,y};break}
   if(await page.locator('#pickActions').isVisible())await page.keyboard.press('Escape')
  }
  assert(found,'No clickable barstool in landing view')
  await page.waitForTimeout(200)
  await shot('barstool')
  assert.equal(await page.textContent('#pickActions strong'),'Barstool')
  await click('#pickActions [data-action=sit]')
  await wait('#atHand[data-mode="Stand up"]')
  await page.locator('#journey').waitFor({state:'hidden',timeout:24000})
  await page.waitForTimeout(530)
  const human=(await state()).profiles.find(p=>p.human)
  assert(human?.pose==='sit'&&human.activity.id==='sit'&&human.place==='kitchen')
  await shot('seated')
  await click('#atHand')
  await wait('#atHand[data-mode=""]')
  await click('#atHand')
  await click('#pickActions [data-action=coffee]')
  await wait('#atHand[data-mode="Stop"]')
  assert.equal((await state()).profiles.find(p=>p.human)?.activity.id,'coffee')
  await page.locator('#journey').waitFor({state:'hidden',timeout:14000})
  await page.waitForTimeout(1100)
  await shot('coffee')
  await click('#atHand')
  await wait('#atHand[data-mode=""]')
  const client=await page.context().newCDPSession(page)
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:380,y:440}]})
  await page.waitForTimeout(600)
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await wait('#pickActions')
  assert.deepEqual(errors,[])
  console.log('Minimap, activity log, menu, right-click stool, walk to seat, visible posture, stand, coffee and touch hold passed.')
 }finally{
  await shot('last')
  // Exit only releases the seat. Leave retires the isolated fixture as well.
  if(key)await fetch(api+'leave',{method:'POST',headers:{Authorization:key,'Content-Type':'application/json'},body:'{}'})
  await browser.close()
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
