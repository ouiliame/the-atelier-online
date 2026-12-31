// node play/social-visits-test.cjs <local port>
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const port=Number(process.argv[2])
 assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local Wrangler port')
 const b=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(r.method()!=='GET')errors.push(r.method())})
  await p.goto(('http://127.0.0.1:'+port)+'/rooms?visit=iris')
  await p.waitForSelector('body.loaded')
  // Sample every speaker, counting only visible nameplates. Wait out one
  // paint before assessing the newly inserted bubble and its neighbors.
  for(const line of ['Want to write','I love that little','leave the light','Shall we print']){
   const bubble=p.locator('.bubble').filter({hasText:line})
   await bubble.waitFor({timeout:20000})
   await p.waitForTimeout(485)
   const touches=await bubble.evaluate(b=>{
    const s=b.getBoundingClientRect()
    return [...document.querySelectorAll('.anchor:not([hidden]) .nameplate')].filter(a=>{
     const q=a.getBoundingClientRect()
     return s.left<q.right&&s.right>q.left&&s.top<q.bottom&&s.bottom>q.top
    }).length
   })
   assert.equal(touches,0)
  }
  await p.getByText('The last N Judah',{exact:true}).waitFor({timeout:55000})
  await p.click('[data-tab="journal"]')
  assert.equal(await p.locator('.piece').count(),2)
  await p.click('#watch')
  assert.equal(new URL(p.url()).search,'')
  assert.deepEqual(errors,[])
  console.log('All four mobile bubbles clear the nameplates.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
