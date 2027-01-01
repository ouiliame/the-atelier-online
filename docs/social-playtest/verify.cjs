const {chromium}=require('../../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const out=require('node:path').resolve(__dirname,'../../work/social-playtest')
const {lines}=require('./record.json')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']})
 try{
  for(const [width,height] of [[1440,900],[390,844],[812,375]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<500,isMobile:width<500})
   page.setDefaultTimeout(4000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,400))})
   page.on('request',r=>{if(r.url().startsWith('http'))errors.push('network')})
   await page.goto(pathToFileURL(out+'/The-paper-moth.html').href)
   await page.waitForTimeout(600)
   assert.deepEqual(errors,[])
   const drag=await page.evaluate(()=>document.elementFromPoint(innerWidth*.5,innerHeight*.35).id)
   assert.equal(drag,'stage')
   await page.click('#fan')
   assert.equal(await page.getAttribute('#fan','aria-pressed'),'false')
   await page.click('#play')
   assert.equal(await page.getAttribute('#play','aria-label'),'Pause')
   let h=0
   for(const [i,line] of lines.entries()){
    await page.locator('#steps button').nth(i).click()
    assert.equal(await page.textContent('#words'),line.text)
    h=Math.max(h,await page.evaluate(()=>document.documentElement.scrollHeight))
    if(i===6){
     await page.waitForTimeout(470)
     await page.screenshot({path:out+'/'+width+'.jpg',quality:94,fullPage:true})
    }
   }
   await page.click('#about');assert.equal(await page.locator('dialog article').count(),lines.length)
   await page.click('dialog button')
   await page.keyboard.press('ArrowRight')
   assert.equal(await page.textContent('#words'),lines[0].text)
   console.log(width,height,h)
   assert.deepEqual(errors,[])
   assert(h<=height+1)
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
