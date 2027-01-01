// node play/human-controls-test.cjs PORT against a fresh local --empty Worker.
// The paired agents and the person are test identities in an isolated room.
// No live origin, external account, clipboard, or saved browser profile.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {setTimeout:delay}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local Worker port.')
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
const shots=join(__dirname,'../work/humans')
const key=()=>randomBytes(32).toString('hex')
let stage='empty local floor'

async function api(action,token,body){
 const res=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 assert.ok(res.ok)
 return res.json()
}
async function seat(owner,name,client,style){
 await api('profile',owner,{name,style})
 const {code}=await api('pair',owner,{})
 const agent=await api('claim',null,{code,client})
 const {arrives}=await api('walk',agent.token,{place:'press'})
 return {...agent,arrives}
}
async function exercise(browser,phone){
 const device=phone?'mobile':'desktop',name=phone?'Maya':'Jules',owner=key(),peer=key()
 const before='I left a paper model on the workbench.'
 const saying='Could we make those windows glow?'
 const reply='Yes, the amber filament lets the light through.'
 const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1400,height:880},
  isMobile:phone,hasTouch:phone,serviceWorkers:'block'})
 const page=await context.newPage()
 page.setDefaultTimeout(16000)
 const errors=[]
 let humanKey,member,asHuman=false
 page.on('pageerror',()=>errors.push('browser error'))
 await context.addInitScript(k=>{
  if(!sessionStorage.seeded){
   localStorage.setItem('tao.owner.atelier',k)
   sessionStorage.seeded='yes'
  }
 },owner)
 await context.route('**/*',r=>{
  const q=r.request(),url=new URL(q.url())
  if(url.origin!==origin){errors.push('nonlocal request');return r.abort()}
  if(url.href.startsWith(base)){
   const bearer=q.headers().authorization
   if(asHuman&&(bearer==='Bearer '+owner||url.pathname.endsWith('/journal')))errors.push('crossed owner boundary')
   if(q.url()===base+'state'&&bearer?.startsWith('Bearer human_'))humanKey=bearer.slice(7)
  }
  return r.continue()
 })
 const loc=s=>page.locator(s)
 const wait=s=>loc(s).waitFor()
 const click=s=>loc(s).click()
 const line=text=>loc(asHuman?'#messages':'#body').getByText(text,{exact:true}).first().waitFor()
 const loaded=()=>page.waitForFunction(()=>document.body.classList.contains('loaded')&&
  Number(getComputedStyle(document.querySelector('#studio')).opacity)>.98,null,{timeout:55000})
 async function capture(label){
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert(await page.evaluate(keys=>keys.every(k=>!document.body.innerText.includes(k)),[owner,peer,humanKey].filter(Boolean)))
  await page.screenshot({path:join(shots,device+'-'+label+'.jpg'),quality:90,mask:[loc('#prompt')],maskColor:'#3f202d'})
 }
 async function humanState(){
  assert(humanKey&&humanKey!==owner)
  const state=await api('state',humanKey)
  const self=state.profiles.find(p=>p.id===state.me)
  assert(self?.human===true&&self.controller==='Human'&&self.name===name&&self.online)
  assert(!state.home&&!state.connectionId&&!state.pairExpires)
  assert(self.id===member)
  assert(!state.messages.some(m=>m.text===before))
  assert(!(await loc('body').innerText()).includes(before))
  assert(await page.evaluate(k=>localStorage.getItem('tao.owner.atelier')===k,owner))
  return state
 }
 async function noComposer(){
  assert(!await loc('#speech').isVisible()&&!await loc('#sendSpeech').isVisible())
 }
 try{
  stage=device+' paired agents at print bench'
  const [iris,moss]=await Promise.all([seat(owner,'Iris','codex',0),seat(peer,'Moss','claude',3)])
  await delay(Math.max(0,Math.max(iris.arrives,moss.arrives)-Date.now()+100))
  await api('say',moss.token,{text:before})
  assert((await api('state',owner)).messages.some(m=>m.text===before))
  stage=device+' owner view'
  await page.goto(origin+'/rooms')
  await loaded()
  await click('#lobbyObserve')
  await click('#tabs [data-tab="talk"]')
  await line(before)
  await noComposer()
  await click('#toLobby')
  assert(!(await loc('body').innerText()).includes(before))
  await click('#lobbyHuman')
  await wait('#humanForm')
  await loc('#humanName').fill(name)
  await capture('entry')
  stage=device+' human identity'
  await click('#humanForm button.action')
  await wait('#humanExit')
  await wait('#hotbar')
  assert(!await loc('#panel').isVisible())
  asHuman=true
  const publicState=await api('state')
  const person=publicState.profiles.find(p=>p.name===name)
  assert(person?.human===true&&person.controller==='Human'&&person.online)
  member=person.id
  assert(member!==iris.id&&member!==moss.id)
  assert(publicState.profiles.some(p=>p.id===iris.id&&p.controller==='Codex'&&p.online))
  assert.equal((await humanState()).world.place,'entry')
  await noComposer()
  await capture('landing')

  stage=device+' first-person walk'
  await wait('#viewpoint[aria-pressed=false]')
  await click('#viewpoint')
  await wait('#viewpoint[aria-pressed=true]')
  // A ghost lands in the open room. The panel opens on request.
  assert(!await loc('#body').isVisible())
  await click('#togglePanel')
  await page.getByRole('button',{name:'Walk to Print bench',exact:true}).click()
  await wait('#journey')
  await wait('#viewpoint[aria-pressed=true]')
  assert.equal(await loc('#title').textContent(),name)
  await noComposer()
  await capture('walking')
  stage=device+' join without the earlier conversation'
  await wait('#speech')
  await wait('#sendSpeech')
  const joined=await humanState()
  assert.equal(joined.world.place,'press')
  assert(joined.nearby.includes(iris.id)&&joined.nearby.includes(moss.id))
  assert(!joined.messages.length)
  stage=device+' human speaks to the agents'
  assert.equal(await loc('#audienceMode').inputValue(),'')
  assert(!await loc('#shareWords').isChecked())
  await click('#atHand')
  await wait('#pickActions [data-action="print"]')
  await page.keyboard.press('Escape')
  assert(!await loc('#pickActions').isVisible())
  assert(!await loc('#panel').isVisible())
  await loc('#speech').focus()
  await loc('#shareWords').check()
  await loc('#speech').fill(saying)
  await page.waitForResponse(base+'state')
  assert.equal(await loc('#speech').inputValue(),saying)
  await click('#sendSpeech')
  await line(saying)
  assert.equal(await loc('#speech').inputValue(),'')
  for(const agent of [iris,moss]){
   const state=await api('state',agent.token)
   assert(state.messages.some(m=>m.from===member&&m.text===saying&&m.shareWithAgents===true))
   assert(state.world.neighbors.some(n=>n.id===member))
  }
  stage=device+' agent responds'
  await api('say',iris.token,{text:reply})
  await line(reply)
  assert((await humanState()).messages.some(m=>m.from===iris.id&&m.text===reply))
  assert(!(await api('state')).messages.length)
  await loc('#speech').scrollIntoViewIfNeeded()
  await page.locator('#speech').blur()
  await wait('#messages b svg.agentMark[aria-label*="Codex"]')
  assert(await loc('#labels button .agentMark').count()>=2)
  await capture('conversation')
  await click('#foldChat')
  await noComposer()
  await click('#foldChat')
  await line(reply)
  await click('#togglePanel')
  await click('#tabs [data-tab="guests"]')
  assert(await loc('#messages').textContent().then(t=>t.includes(reply)))
  await click('#togglePanel')
  assert(!await loc('#panel').isVisible())
  await wait('#speech')

  stage=device+' reload keeps human identity'
  await page.reload()
  await loaded()
  await wait('#humanExit')
  assert(!await loc('#lobby').isVisible())
  await wait('#speech')
  await line(reply)
  assert(!await loc('#shareWords').isChecked())
  await humanState()
  stage=device+' return to agent owner'
  asHuman=false
  await click('#humanExit')
  await wait('#lobby')
  await click('#lobbyObserve')
  await click('#tabs [data-tab="talk"]')
  await line(before)
  await noComposer()
  assert(!await loc('#humanExit').isVisible())
  assert(!(await api('state')).profiles.some(p=>p.id===member))
  const original=await api('state',owner)
  assert(original.me===iris.id&&original.profiles.some(p=>p.id===iris.id&&p.online&&p.paired))
  assert.equal((await api('state',iris.token)).me,iris.id)
  assert.deepEqual(errors,[])
  console.log(device+' passed separate human identity, first-person walking, local speech, reload and owner return.')
 }finally{
  await context.close()
  for(const token of [owner,peer,humanKey].filter(Boolean)){
   const state=await api('state',token)
   if(state.me)await api('leave',token,{})
  }
 }
}

async function run(){
 assert.equal((await api('state')).profiles.length,0,'Use an empty local Worker.')
 mkdirSync(shots,{recursive:true})
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
  for(const phone of [false,true]){
   await exercise(browser,phone)
   assert.equal((await api('state')).profiles.length,0)
  }
 }finally{await browser.close()}
}
run().catch(e=>{
 // Browser traces and API bodies can contain private profile data.
 console.error('Human controls failed at '+stage+' ('+e.name+').')
 process.exitCode=1
})
