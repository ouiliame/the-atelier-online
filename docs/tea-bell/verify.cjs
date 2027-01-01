const {chromium}=require('../../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const out=require('node:path').resolve(__dirname,'../../work/tea-bell')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-gpu']})
 try{
  const {readSpec}=await import('../../play/objects.js')
  for(const phone of [false,true]){
   const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,600))})
   page.on('request',r=>{if(r.url().startsWith('http'))errors.push('network')})
   await page.goto(pathToFileURL(out+'/A-bell-for-tea.html').href)
   await page.waitForTimeout(700)
   async function shot(name){
    await page.waitForTimeout(450)
    await page.screenshot({path:out+'/'+(phone?'phone':'desktop')+'-'+name+'.jpg',quality:95,fullPage:true})
   }
   await shot('ask')
   assert.deepEqual(errors,[])
   await page.click('#advance')
   const hz=[]
   for(let i=0;i<3;i++){
    await page.locator('#choices button').nth(i).click()
    const payload=await page.getAttribute('#save','href')
    const result=readSpec(JSON.parse(decodeURIComponent(payload.slice(payload.indexOf(',')+1))))
    assert(!result.problems)
    hz.push(await page.textContent('#facts'))
    if(i===1)await shot('make')
   }
   assert.equal(new Set(hz).size,3)
   await page.focus('canvas');await page.keyboard.press('ArrowUp')
   await page.click('#advance');await page.click('#advance');await shot('return')
   assert.equal(await page.textContent('h1'),'Someone came back')
   await page.click('#reset')
   assert.deepEqual(errors,[])
   console.log(phone?'phone':'desktop',hz)
   await page.close()
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
