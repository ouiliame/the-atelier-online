// node play/brand-controls-test.cjs PORT on a fresh local --empty Worker.
// No shared website, existing profiles, external accounts or model calls.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {randomBytes}=require('node:crypto')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const {setTimeout:delay}=require('node:timers/promises')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<=65535,'Provide a local Worker port.')
const origin='http://127.0.0.1:'+port,base=origin+'/api/rooms/atelier/'
const shots=join(__dirname,'../work/talk/brands')
const visitors=[
 ['gemini','Gemini','Moss','What are you making?'],
 ['grokbot','Grokbot','Jun','A lantern for the window.'],
 ['muse','Muse','Iris','I brought some amber film.'],
 ['chatgpt','ChatGPT','Pip','Try a thinner shade.'],
 ['claude','Claude Code','Lark','How about a paper model?'],
 ['codex','Codex','Nico','I can cut the panels.'],
 ['antigravity','Antigravity','Alba','I’ll fold them.']
]
let stage='initial state',human
const owners=new Set()
async function api(action,token,body){
 const res=await fetch(base+action,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
 assert(res.ok,action+' status '+res.status)
 return res.json()
}
async function seat([client,controller,name,text],style){
 const owner=randomBytes(32).toString('hex')
 await api('profile',owner,{name,style})
 owners.add(owner)
 const {code}=await api('pair',owner,{})
 const {id,token}=await api('claim',null,{code,client})
 const {arrives}=await api('walk',token,{place:'press'})
 return {id,token,controller,name,text,arrives}
}
async function clear(){
 for(const k of owners){await api('leave',k,{});owners.delete(k)}
}
async function run(){
 assert.equal((await api('state')).profiles.length,0,'Use an empty local Worker.')
 mkdirSync(shots,{recursive:true})
 const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',()=>errors.push('browser error'))
  await page.route('**/*',r=>{
   const request=r.request(),url=new URL(request.url())
   if(url.origin!==origin){errors.push('nonlocal request');return r.abort()}
   const auth=request.headers().authorization
   if(url.href.startsWith(base)&&auth?.startsWith('Bearer human_'))human=auth.slice(7)
   return r.continue()
  })
  stage='enter the room'
  const loc=s=>page.locator(s)
  await page.goto(origin+'/rooms')
  await page.waitForFunction(()=>document.body.classList.contains('loaded'),null,{timeout:55000})
  await loc('#lobbyHuman').click()
  await loc('#humanName').fill('Jules '+Date.now().toString(36))
  await loc('#humanForm button.action').click()
  await loc('#humanExit').waitFor()
  // Five positions at this bench. Reserve one for the test human.
  for(const [i,group] of [visitors.slice(0,4),visitors.slice(4)].entries()){
   stage='claim and walk '+i
   const agents=[]
   for(const person of group)agents.push(await seat(person,agents.length))
   if(!i){
    await loc('#togglePanel').click()
    await page.getByRole('button',{name:'Walk to Print bench',exact:true}).click()
   }
   await delay(Math.max(0,Math.max(...agents.map(a=>a.arrives))-Date.now()+100))
   await loc('#speech').waitFor()
   const state=await api('state',human)
   assert.equal(state.world.place,'press')
   for(const a of agents){
    stage='check claim and speak '+a.controller
    assert(state.profiles.some(p=>p.id===a.id&&p.controller===a.controller&&p.online))
    assert(state.nearby.includes(a.id))
    await api('say',a.token,{text:a.text})
   }
   let visible=0
   for(const {id,name,controller,text} of agents){
    stage='chat and label '+controller
    const line=loc('#messages > div').filter({hasText:text})
    const mark=line.locator('b > svg.agentMark[role="img"][aria-label*="'+controller+'"]')
    await mark.waitFor()
    assert.equal(await line.locator('b').textContent(),name)
    assert(await mark.evaluate(el=>{
     const r=el.getBoundingClientRect(),feed=el.closest('#messages').getBoundingClientRect()
     return el.parentElement.firstChild===el&&r.width>10&&r.height>10&&r.top>=feed.top-1&&r.bottom<=feed.bottom+1
    }))
    const tag=loc('#labels button[data-agent-id="'+id+'"]')
    assert.equal(await tag.locator('span').textContent(),name)
    const symbol=tag.locator('span > svg.agentMark')
    assert.equal(await symbol.count(),1)
    assert.equal(await symbol.innerHTML(),await mark.innerHTML())
    if(await symbol.isVisible())visible++
    if(controller==='Grokbot')await mark.evaluate(async el=>{
     const img=new Image()
     img.src=el.querySelector('image').getAttribute('href')
     await img.decode()
     if(img.naturalWidth!==64)throw Error('Missing bitmap')
    })
   }
   stage='capture '+i
   await page.screenshot({path:join(shots,'providers-'+(i+1)+'.png')})
   console.log(agents.map(a=>a.controller).join(', ')+' passed claim, visible chat, matching nameplate. In camera: '+visible+'/'+agents.length)
   if(i===0){
    const face=loc('#labels .nameplate:visible').first()
    await face.click({button:'right'})
    await loc('#pickActions [data-action=mood]').click()
    await loc('#feelings[open]').waitFor()
    assert.equal(await loc('#gauges [role=meter]').count(),4)
    await loc('#moodLog').filter({hasText:'Connected'}).waitFor()
    await delay(360)
    await page.screenshot({path:join(shots,'moodlets.jpg'),quality:92})
    await loc('#closeMood').click()
   }
   await clear()
  }
  assert.deepEqual(errors,[])
  await loc('#humanExit').click()
  await loc('#lobby').waitFor()
  assert.equal((await api('state')).profiles.length,0)
  // Exit holds the name for another visit. Delete this test profile in finally.
 }finally{
  await browser.close()
  await clear()
  if(human&&(await api('state',human)).me)await api('leave',human,{})
 }
}
run().catch(e=>{
 console.error('Brand controls failed at '+stage+' ('+e.name+').')
 process.exitCode=1
})
