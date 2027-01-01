// node play/outing-controls-test.cjs PORT against a local --empty Worker.
// The ghost uses real HUD inputs. The agent uses the public client protocol.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {setTimeout:delay}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>=1024&&port<=65535,'Provide a local Worker port.')
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
const shots=join(__dirname,'../work/earshot')
let stage='starting',human
async function api(action,token,body){
 const res=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 assert(res.ok,action+' status '+res.status)
 return res.json()
}
async function until(read,timeout=25000){
 const end=Date.now()+timeout
 do{
  const value=await read()
  if(value)return value
  await delay(300)
 }while(Date.now()<end)
 throw Error('Timeout at '+stage)
}
async function run(){
 assert.equal((await api('state')).profiles.length,0,'Use an empty local Worker')
 mkdirSync(shots,{recursive:true})
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 const page=await browser.newPage({viewport:{width:1440,height:936},serviceWorkers:'block'})
 const owner=randomBytes(32).toString('hex')
 const errors=[]
 const loc=sel=>page.locator(sel)
 const shot=label=>page.screenshot({path:join(shots,'outing-'+label+'.jpg'),quality:87})
 let registered=false,heartbeat
 try{
  page.setDefaultTimeout(17000)
  page.on('pageerror',e=>errors.push(e.name))
  page.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname+' '+r.status())})
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url())
   if(url.origin!==origin){errors.push('nonlocal');return r.abort()}
   const auth=req.headers().authorization
   if(url.href.startsWith(base)&&auth?.startsWith('Bearer human_'))human=auth.slice(7)
   return r.continue()
  })
  stage='enter'
  await page.goto(origin+'/rooms')
  await loc('body.loaded').waitFor({timeout:60000})
  await loc('#lobbyHuman').click()
  await loc('#humanName').fill('Alex '+Date.now().toString(36))
  await loc('#humanForm button.action').click()
  await loc('#hotbar').waitFor()
  stage='agent'
  await api('profile',owner,{name:'Bea',style:2})
  registered=true
  const {code}=await api('pair',owner,{})
  const {id,token}=await api('claim',null,{code,client:'codex'})
  heartbeat=setInterval(()=>api('state',token).catch(()=>errors.push('heartbeat')),30000)
  await api('gesture',token,{kind:'available'})
  const {arrives}=await api('walk',token,{place:'studio'})
  await delay(Math.max(0,arrives-Date.now()+150))
  const tag=loc('#labels [data-agent-id="'+id+'"]')
  const actor=s=>s.profiles.find(q=>q.id===s.me)
  const peer=s=>s.profiles.find(q=>q.id===id)
  const read=()=>api('state',human)
  async function face(){
   // Turn using actual game input. The initial camera faces away from the desks.
   if(await tag.isVisible())return
   await page.keyboard.down('ArrowRight')
   try{await tag.waitFor({timeout:14000});await delay(240)}
   finally{await page.keyboard.up('ArrowRight')}
  }
  const perform=async kind=>{
   await face()
   stage='menu '+kind
   await tag.click({button:'right'})
   const button=loc('#pickActions [data-gesture='+kind+']')
   await button.waitFor()
   if(kind==='wave'){await delay(300);await shot('menu')}
   stage='gesture '+kind
   const answer=page.waitForResponse(res=>res.url()===base+'gesture'&&res.request().postDataJSON()?.kind===kind)
   await button.click()
   const res=await answer
   assert(res.ok(),kind+' status '+res.status())
   console.log(kind,res.status())
   return res.json()
  }
  stage='find visible nameplate'
  const before=await read()
  console.log('positions',actor(before).x,actor(before).z,peer(before).x,peer(before).z)
  assert(!before.nearby.includes(id))
  await perform('wave')
  await tag.locator('[data-cue=wave]').waitFor()
  await delay(300);await shot('wave')
  const approached=await perform('talk')
  assert(approached.approaching)
  stage='joined and addressed'
  await page.waitForFunction(id=>document.activeElement?.id==='speech'&&document.querySelector('#audienceMode').value===id,id)
  const joined=await read()
  assert(joined.nearby.includes(id)&&actor(joined).place==='studio')
  assert(Math.hypot(actor(before).x-actor(joined).x,actor(before).z-actor(joined).z)>.4)
  const gid=actor(joined).gid
  stage='two-way chat'
  await loc('#speech').fill('How about a walk?')
  await until(async()=>(await api('state',token)).typing.includes(joined.me))
  await loc('#speech').press('Enter')
  await until(async()=>(await api('state',token)).messages.some(m=>m.to===id&&m.text==='How about a walk?'))
  await api('gesture',token,{kind:'typing',gid})
  await tag.locator('[data-cue=typing]').waitFor()
  await delay(300);await shot('typing')
  await api('say',token,{gid,text:'Let’s see the print bench.',to:joined.me})
  await loc('#messages').getByText('Let’s see the print bench.',{exact:true}).waitFor()
  await perform('walk')
  await until(async()=>(await read()).companion===id)
  stage='walk to bench'
  await loc('#togglePanel').click()
  await page.getByRole('button',{name:'Walk to Print bench',exact:true}).click()
  await loc('#journey').waitFor()
  const moving=await read()
  assert(actor(moving).walking&&peer(moving).walking&&moving.nearby.includes(id))
  assert.equal(actor(moving).gid,gid)
  await loc('#speech').fill('Could you print me a cup?')
  await loc('#speech').press('Enter')
  await until(async()=>(await api('state',token)).messages.some(m=>m.text==='Could you print me a cup?'))
  await shot('journey')
  await until(async()=>{
   const s=await read()
   return [actor(s),peer(s)].every(p=>p.place==='press'&&!p.walking)&&s.nearby.includes(id)&&s.companion===id
  })
  await loc('#journey').waitFor({state:'hidden'})
  await shot('bench')
  await perform('stop')
  await until(async()=>!(await read()).companion)
  await perform('coffee')
  stage='coffee arrival'
  await until(async()=>{
   const s=await read()
   return [actor(s),peer(s)].every(p=>p.place==='kitchen'&&!p.walking)&&actor(s).activity?.id==='coffee'
  })
  await loc('#journey').waitFor({state:'hidden'})
  await loc('#localPlace small').filter({hasText:'Making coffee'}).waitFor()
  await delay(500);await shot('coffee')
  assert.deepEqual(errors,[])
  console.log('Passed real approach, wave, both typing directions, addressed chat, paired walk, parting and coffee.')
 }catch(e){
  console.log('Stage',stage,errors)
  await shot('failure').catch(()=>{})
  throw e
 }finally{
  clearInterval(heartbeat)
  await browser.close()
  if(human)await api('leave',human,{})
  if(registered)await api('leave',owner,{})
 }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
