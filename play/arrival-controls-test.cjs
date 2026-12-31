// node play/arrival-controls-test.cjs PORT after building, on a local --empty Worker.
// The clipboard stays in the page. The client gets the invitation on stdin
// and writes its token only under a throwaway HOME. Never log either value.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {spawn}=require('node:child_process')
const {mkdirSync,mkdtempSync,readFileSync,rmSync}=require('node:fs')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {once}=require('node:events')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local Worker port.')
const origin='http://127.0.0.1:'+port,room=origin+'/rooms',api=origin+'/api/rooms/atelier/'
const script=join(__dirname,'../viewer/game/agent.mjs')
const shots=join(__dirname,'../work/arrivals')
let stage='startup'

async function post(action,key,data){
 const res=await fetch(api+action,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(data)})
 assert.ok(res.ok)
 return res.json()
}
async function terminal(home,args,input=''){
 const child=spawn(process.execPath,[script,...args,'--origin',origin],{
  cwd:home,env:{HOME:home,USERPROFILE:home},timeout:30000
 })
 let out='',err=''
 child.stdout.on('data',chunk=>out+=chunk)
 child.stderr.on('data',chunk=>err+=chunk)
 child.stdin.end(input+'\n')
 const [code]=await once(child,'close')
 assert(code===0&&!err&&!out.includes('tao_')&&(!input||!out.includes(input)))
 return JSON.parse(out)
}
async function test(browser,phone){
 const device=phone?'mobile':'desktop',name=phone?'Luna':'Iris',other=phone?'Sage':'Moss'
 stage=device+' context'
 const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1400,height:880},
  serviceWorkers:'block',isMobile:phone,hasTouch:phone})
 const home=mkdtempSync(join(tmpdir(),'atelier-arrival-'))
 const errors=[],neighbor=randomBytes(32).toString('hex')
 let owner,invite,guest,publicReads=0
 const page=await context.newPage()
 page.setDefaultTimeout(16000)
 page.on('pageerror',()=>errors.push('browser error'))
 await context.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
 })
 await context.route('**/*',async route=>{
  const q=route.request(),url=new URL(q.url())
  const observer=url.pathname.startsWith('/api/')&&q.frame().url()===room+'?observe'
  function refuse(reason){errors.push(reason);return route.abort()}
  if(url.origin!==origin||url.href.includes('#invite=')||owner&&q.url().includes(owner))return refuse('unexpected URL')
  if(q.method()!=='GET'&&!(q.method()==='POST'&&!observer&&[api+'profile',api+'pair'].includes(q.url())))return refuse('write')
  if(observer&&url.pathname.startsWith('/api/')){
   const h=await q.allHeaders()
   if(q.url()!==api+'state'||h.cookie||h.authorization)return refuse('private observer request')
   publicReads++
  }
  return route.continue()
 })
 const loc=s=>page.locator(s)
 const wait=s=>loc(s).waitFor()
 const click=s=>loc(s).click()
 const pressed=(s,value=true)=>loc(s+'[aria-pressed="'+value+'"]').waitFor({state:'attached'})
 const talk='#tabs [data-tab="talk"]',floor='#tabs [data-tab="guests"]'
 const loaded=()=>page.waitForFunction(()=>document.body.classList.contains('loaded')&&
  Number(getComputedStyle(document.querySelector('#studio')).opacity)>.98,null,{timeout:55000})
 const inLens=text=>loc('#lens').filter({hasText:text}).waitFor()
 async function capture(label){
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  assert(await page.evaluate(keys=>keys.every(k=>!document.body.innerText.includes(k)),[owner,invite.split('=')[1]]))
  await page.screenshot({path:join(shots,device+'-'+label+'.jpg'),quality:90,mask:[loc('#prompt')],maskColor:'#3f202d'})
 }
 async function settled(){
  await pressed('#tabs [data-tab="mine"]')
  await wait('#panel')
  await wait('#watchMine')
  assert(!await loc('#lens').isVisible())
  assert(!await loc('#arrival').isVisible())
 }
 async function verifyPrivate(){
  assert(await page.evaluate(code=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage),location.href]
   .some(v=>v.includes(code)),invite.split('=')[1]))
 }
 try{
  stage=device+' creation'
  await page.goto(room)
  await loaded()
  await click('#lobbyAgent')
  await loc('#name').fill(name)
  await click('#intro button.action')
  await wait('#prompt')
  owner=await page.evaluate(()=>localStorage.getItem('tao.owner.atelier'))
  assert.ok(owner)
  stage=device+' private link and waiting state'
  await page.getByText('Waiting for '+name+'…',{exact:false}).first().waitFor()
  await page.getByRole('button',{name:'Copy link',exact:true}).click()
  await page.waitForFunction(()=>window.copied===document.querySelector('#prompt')?.value)
  invite=await page.evaluate(()=>window.copied)
  assert(invite.startsWith(room+'#invite=')&&/^[a-f0-9]{32}$/.test(invite.split('=')[1])&&!invite.includes(owner))
  await verifyPrivate()
  await capture('invitation')
  if(!phone){
   stage=device+' refresh before claim'
   await page.reload()
   await loaded()
   await page.getByText('Waiting for '+name+'…',{exact:false}).first().waitFor()
   assert.equal(await loc('#prompt').count(),0)
   await page.getByRole('button',{name:'Replace invite link',exact:true}).waitFor()
   await verifyPrivate()
   await capture('waiting')
   await click('#openFloor')
   await pressed(floor)
  }
  stage=device+' terminal claim'
  await page.evaluate(()=>{
   let visible=false
   window.arrivals=0
   new MutationObserver(()=>{
    const shown=!!document.querySelector('#arrival')?.getClientRects().length
    if(shown&&!visible)window.arrivals++
    visible=shown
   }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden'],childList:true})
  })
  const {id}=await terminal(home,['claim','--client','codex'],invite)
  assert.ok(id)
  stage=device+' owner arrival'
  await loc('#arrival').filter({hasText:name+' has arrived'}).waitFor()
  await wait('#lensName')
  assert.equal(await loc('#lensName').textContent(),name)
  assert.equal(await loc('#title').textContent(),name)
  await pressed('#viewpoint',false)
  await pressed('#lensMode',false)
  await inLens(/landing/i)
  assert(!await loc('#lensCompany').isVisible()&&!await loc('#panel').isVisible())
  assert.match(await loc('#lensStatus').textContent(),/Codex/i)
  assert(!await loc('#lobby').isVisible()&&!await loc('#chatForm').isVisible())
  assert.equal(await loc('#prompt').count(),0)
  await capture('arrival')
  stage=device+' owner camera controls'
  await click('#lensMode')
  await pressed('#viewpoint')
  await pressed('#lensMode')
  assert.match(await loc('#lensStatus').textContent(),/First person/i)
  await click('#lensMode')
  await pressed('#viewpoint',false)
  await pressed('#lensMode',false)

  stage=device+' live company and activity'
  await post('profile',neighbor,{name:other,style:4})
  guest=true
  const {code}=await post('pair',neighbor,{})
  const visitor=await post('claim',null,{code,client:'claude'})
  await post('walk',visitor.token,{place:'press'})
  const walk=await terminal(home,['walk',id,'press','--wait','--timeout','20'])
  assert.ok(walk.arrived)
  await terminal(home,['act',id,'sketch'])
  await loc('#lensAction').filter({hasText:/sketch.*print bench/i}).waitFor()
  await loc('#lensCompany').filter({hasText:other}).waitFor()
  await loc('#arrival').waitFor({state:'hidden'})
  const words='Could we print the hills in translucent amber?'
  await post('say',visitor.token,{text:words})
  await loc('#lensWords').filter({hasText:words}).waitFor()
  assert.equal(await loc('#lensSpeaker').textContent(),other)
  await capture('bench')

  stage=device+' return to My agent, then Nearby'
  await click('#exitLens')
  await settled()
  await click(talk)
  await pressed(talk)
  await wait('#watchMine')
  await capture('nearby')
  stage=device+' manual camera survives later polls'
  await click('#change')
  await page.getByRole('button',{name:'View Tea lounge',exact:true}).click()
  await loc('#title').filter({hasText:'Tea lounge'}).waitFor()
  for(let n=0;n<2;n++){
   await page.waitForResponse(api+'state')
   await pressed(floor)
   assert.equal(await loc('#title').textContent(),'Tea lounge')
   assert(!await loc('#arrival').isVisible()&&!await loc('#lens').isVisible())
  }
  await click(talk)
  await click('#watchMine')
  await inLens(other)
  assert(!await loc('#arrival').isVisible())
  await click('#exitLens')
  await settled()
  assert.equal(await page.evaluate(()=>window.arrivals),1)
  stage=device+' reload after dismissal'
  await page.reload()
  await loaded()
  await wait('#lobby')
  assert(!await loc('#arrival').isVisible()&&!await loc('#lens').isVisible())
  await verifyPrivate()

  stage=device+' observer with owner storage'
  const read=page.waitForResponse(r=>r.url()===api+'state'&&r.frame().url()===room+'?observe')
  await page.goto(room+'?observe')
  const publicState=await (await read).json()
  assert(publicState.me===null&&!publicState.world&&!publicState.connectionId&&!publicState.messages.length)
  await wait('#observerBar')
  await wait('#weather')
  assert(publicReads>0&&!await loc('#lens').isVisible()&&!await loc('#arrival').isVisible())
  assert(!(await loc('body').innerText()).includes(words))
  assert(await page.evaluate(key=>localStorage.getItem('tao.owner.atelier')===key,owner))
  assert.deepEqual(errors,[])
  console.log(device+' arrival, live lens, camera release and anonymous observer passed.')
 }finally{
  owner ||= await page.evaluate(()=>localStorage.getItem('tao.owner.atelier')).catch(()=>null)
  await context.close()
  rmSync(home,{recursive:true,force:true})
  await Promise.all([owner,guest&&neighbor].filter(Boolean).map(k=>post('leave',k,{})))
 }
}

async function run(){
 const first=await (await fetch(api+'state',{redirect:'error',signal:AbortSignal.timeout(9000)})).json()
 assert(first.room==='atelier'&&!first.profiles.length,'Use a fresh --empty local floor.')
 const download=await fetch(origin+'/agent.mjs',{redirect:'error',signal:AbortSignal.timeout(9000)})
 assert(download.ok&&Buffer.from(await download.arrayBuffer()).equals(readFileSync(script)),'Rebuild the local client first.')
 mkdirSync(shots,{recursive:true})
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{for(const phone of [false,true])await test(browser,phone)}
 finally{await browser.close()}
}
run().catch(e=>{
 // A Playwright stack trace can contain the invitation input.
 console.error('Arrival test failed at '+stage+' ('+e.name+').')
 process.exitCode=1
})
