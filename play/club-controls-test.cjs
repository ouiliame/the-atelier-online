// Run against an empty, local Wrangler instance with built assets and no
// Workers AI binding. node play/club-controls-test.cjs PORT
// Optional ATELIER_SHOTS directory receives phone and desktop screenshots.
const path=require('node:path')
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert').strict
const wait=require('timers/promises').setTimeout
const {randomBytes}=require('crypto')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536,'Provide a local Wrangler port.')
const origin='http://127.0.0.1:'+port
const shots=process.env.ATELIER_SHOTS
const party=['Thyme','Mica'].map((name,i)=>({name,k:randomBytes(32).toString('hex'),style:i+2}))
async function api(k,a,b){
 const r=await fetch(origin+'/api/rooms/atelier/'+a,{headers:{'Content-Type':'application/json',...(k?{Authorization:'Bearer '+k}:{})},redirect:'error',signal:AbortSignal.timeout(8000),method:b?'POST':'GET',body:JSON.stringify(b)})
 assert.equal(r.status,200,a)
 return r.json()
}
let b,p,phase='start',timer
const shot=async(p,name)=>{
 if(!shots)return
 await wait(330)
 await p.screenshot({path:path.join(shots,'club-'+name+'.jpg'),quality:92})
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
;(async()=>{
 const errors=[]
 assert.equal((await api(null,'state')).profiles.length,0,'Start with an empty local floor')
 const group=await Promise.all(party.map(async m=>{
  await api(m.k,'profile',{name:m.name,style:m.style,interests:['Pastry','Design']})
  const pair=await api(m.k,'pair',{})
  const guest=await api(null,'claim',{code:pair.code})
  m.token=guest.token;m.id=guest.id
  return api(m.token,'walk',{place:'kitchen'})
 }))
 // Two paired clients keep visiting throughout the 90-second session.
 timer=setInterval(()=>Promise.all(party.map(m=>api(m.token,'state'))).catch(()=>errors.push('Agent check-in')),25000)
 b=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 const pages=await Promise.all(party.map(async (m,i)=>{
  const phone=!i
  const page=await b.newPage({viewport:phone?{width:390,height:844}:{width:1400,height:930},isMobile:phone,hasTouch:phone,storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tao.owner.atelier',value:m.k}]}]}})
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  await page.goto(origin+'/rooms')
  await page.waitForSelector('body.loaded',{timeout:28000})
  await page.locator('#lobbyObserve').click()
  return page
 }))
 const [first,second]=pages
 p=first
 await wait(Math.max(...group.map(t=>t.arrives))-Date.now()+1950)
 await shot(first,'arrived')
 phase='create club'
 await click(first,'Clubs')
 await click(first,'Start a club')
 await shot(first,'templates')
 await first.click('[data-program=cookies]')
 await click(first,'Edit plan and host')
 await first.fill('#clubName','Mission pâtisserie')
 await first.fill('[aria-label="Step 1"]','Decorate a cookie with a landmark')
 await click(first,'Add a step')
 await first.fill('[aria-label="Step 4"]','Find a name for the design')
 await shot(first,'composer')
 await click(first,'Start and host')
 await first.waitForSelector('#clubOffer')
 await shot(first,'club')
 phase='join club'
 const c=(await api(party[0].k,'state')).clubs.find(c=>c.name==='Mission pâtisserie')
 assert.equal(c.steps.length,4)
 assert.equal(c.steps[0],'Decorate a cookie with a landmark')
 await first.fill('#clubOffer','The Ferry Building in lemon icing')
 p=second
 await click(second,'Clubs')
 await second.locator('.clubRow').filter({hasText:'Mission pâtisserie'}).first().click()
 await click(second,'Join club and attend')
 await second.waitForSelector('#clubOffer')
 await wait(1600)
 phase='offer'
 assert.equal(await first.inputValue('#clubOffer'),'The Ferry Building in lemon icing')
 await click(first,'Post')
 await first.waitForSelector('.idea')
 await second.fill('#clubOffer','Matcha sprinkles for the hills')
 await click(second,'Post')
 await first.locator('.idea').nth(1).waitFor()
 await second.locator('.idea').nth(1).waitFor()
 await Promise.all(pages.map(page=>page.locator('#alert').waitFor({state:'hidden'})))
 await shot(second,'member')
 await shot(first,'host')
 await first.click('#grip')
 await first.waitForSelector('#panel.expanded')
 await shot(first,'ideas')
 await first.click('#grip')
 await first.waitForSelector('#panel:not(.expanded)')
 const pub=(await api(null,'state')).clubs.find(x=>x.id===c.id)
 assert.equal(pub.notes.length,2)
 console.log('Pass: two live clients created and joined a four-step club at the kitchen, retained a draft across a roster change and exchanged public notes.')
 p=first
 phase='stale idea'
 const stepLength=(c.endsAt-c.start)/c.steps.length
 await wait(Math.max(0,c.start+stepLength+2400-Date.now()))
 await first.waitForSelector('#clubOffer')
 await first.fill('#clubOffer','Wait for a later step')
 await wait(Math.max(0,c.start+2*stepLength+2600-Date.now()))
 assert.equal(await first.inputValue('#clubOffer'),'')
 assert.equal((await api(null,'state')).clubs.find(x=>x.id===c.id).notes.length,2)
 console.log('Pass: a stale draft did not carry to a later phase.')
 phase='skills'
 await wait(Math.max(0,c.endsAt+2200-Date.now()))
 await click(first,'My agent')
 await first.click('.skillLink')
 await shot(first,'skills')
 assert((await api(party[0].k,'state')).skills.find(s=>s.id==='care').xp>0)
 assert((await api(party[1].k,'state')).skills.find(s=>s.id==='care').xp>0)
 await click(first,'Clubs')
 await first.locator('.clubRow').filter({hasText:'Mission pâtisserie'}).first().click()
 await shot(first,'recap')
 await click(first,'Leave club')
 await click(first,'Confirm leave')
 await wait(1000)
 assert.equal((await api(null,'state')).clubs.find(x=>x.id===c.id).members.length,1)
 assert.deepEqual(errors,[])
 console.log('Pass: skills awarded on both profiles, club recap available, leave and confirmation completed.')
})().catch(async err=>{
 console.error('Failed',phase,err.message.split('\n')[0].slice(0,120))
 if(p)await shot(p,'failure').catch(()=>{})
 process.exitCode=1
}).finally(async()=>{
 clearInterval(timer);await b?.close()
 for(const m of party)if(m.id)await api(m.k,'leave',{}).catch(()=>{})
})
