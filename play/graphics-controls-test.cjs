// Run against a local floor, never a remote room. Only the walking check
// creates a visitor and it leaves before the cinema check.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Supply the local Worker port')
const origin='http://127.0.0.1:'+port
async function run(browser,phone){
 const viewport=phone?{width:390,height:844}:{width:1440,height:900}
 const device=phone?'phone':'desktop',name='Linden '+Date.now().toString(36)
 const page=await browser.newPage({viewport,deviceScaleFactor:phone?3:2,isMobile:phone,hasTouch:phone,serviceWorkers:'block'})
 page.setDefaultTimeout(18000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
 const shot=async label=>{
  if(process.env.ATELIER_SHOTS)await page.screenshot({path:process.env.ATELIER_SHOTS+'/'+device+'-'+label+'.jpg',quality:94,scale:'css'})
 }
 const click=async sel=>phone?page.tap(sel):page.click(sel)
 const load=async path=>{
  await page.goto(origin+path)
  await page.waitForSelector('body.loaded',{timeout:60000})
  await page.waitForTimeout(1700)
 }
 const canvas=()=>page.locator('#studio').evaluate(c=>[c.width,c.height])
 const preset=()=>page.locator('#graphics input:checked').first().inputValue()
 const testFit=async selector=>{
  const fits=await page.locator(selector).evaluate(n=>{
   const b=n.getBoundingClientRect()
   return b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1&&n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  })
  assert(fits,selector+' occluded')
 }
 const select=async id=>{
  await click('#graphics [value='+id+']')
  const dimensions=await canvas()
  assert.equal(await page.textContent('#graphics output'),dimensions.join(' × '))
  assert.equal(await preset(),id)
  return dimensions[0]*dimensions[1]
 }
 try{
  await load('/rooms')
  await testFit('#lobbyGraphics')
  await shot('lobby')
  await click('#lobbyGraphics')
  await testFit('#graphics button')
  await testFit('#showRate')
  assert.equal(await preset(),'auto')
  const initial=await canvas()
  const low=await select('performance')
  assert(low<initial[0]*initial[1])
  const high=await select('high')
  assert(high>initial[0]*initial[1])
  const ultra=await select('ultra'),beforeRotation=await canvas()
  assert(ultra>high)
  await click('#showRate')
  await page.waitForFunction(()=>parseInt(document.querySelector('.frameRate').textContent)>0)
  await shot('settings')
  await page.keyboard.press('Escape')
  assert(!await page.locator('#graphics').isVisible())
  await page.setViewportSize({width:viewport.height,height:viewport.width})
  await page.waitForTimeout(400)
  assert.deepEqual(await canvas(),beforeRotation.reverse())
  await page.setViewportSize(viewport)
  await load('/rooms')
  await page.keyboard.press('g')
  assert.equal(await preset(),'ultra')
  assert(await page.isChecked('#showRate'))
  await click('#graphics button')
  await click('#lobbyHuman')
  await page.fill('#humanName',name)
  await page.keyboard.press('g')
  assert(!await page.locator('#graphics').isVisible())
  await page.fill('#humanName',name)
  await click('#humanForm button.action')
  await page.waitForSelector('body.inside.openStudio')
  await testFit('#gameGraphics')
  await testFit('#humanExit')
  await click('#gameGraphics')
  await select('performance')
  await click('#showRate')
  await click('#graphics button')
  await page.waitForTimeout(1200)
  await shot('ghost')
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'Graphics',exact:true}).and(page.locator('#panel button')).click()
  await select('auto')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await click('#humanExit')
  await page.waitForSelector('#lobby')
  await load('/rooms?observe')
  await click('#gameGraphics')
  assert.equal(await preset(),'auto')
  await select('high')
  await click('#graphics button')
  await shot('cinema')
  assert.deepEqual(errors,[])
  console.log(device,{low,high,ultra},'OK')
 }catch(e){await shot('failed');console.error('Entry:',await page.textContent('#entryError'));throw e}finally{await page.close()}
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{for(const phone of [false,true])await run(browser,phone)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
