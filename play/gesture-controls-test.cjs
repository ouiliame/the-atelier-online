// node play/gesture-controls-test.cjs
// Real exploration component in an isolated browser with changing room data.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const {buildSync}=require('esbuild')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const assert=require('node:assert/strict')
const root=join(__dirname,'../viewer/game')
const read=f=>readFileSync(join(root,f),'utf8')
const style=['social','explore','agent-marks'].map(f=>read(f+'.css')).join('\n')
const html=read('social.html').replace(/<script .*?<\/script>/,'').replace('/*design*/',style)
const script=buildSync({entryPoints:[join(root,'explore.js')],bundle:true,globalName:'testExplore',write:false}).outputFiles[0].text
async function exercise(browser,phone){
 const viewport=phone?{width:360,height:688}:{width:1200,height:768}
 const page=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,reducedMotion:'reduce'})
 page.setDefaultTimeout(3000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.abort())
 await page.setContent(html)
 await page.addScriptTag({content:script})
 await page.evaluate(()=>{
  document.body.className='inside loaded driving openStudio'
  const $=id=>document.getElementById(id)
  $('labels').innerHTML='<button class="nameplate" data-agent-id="a" style="left:45%;top:65%"><span>Bea</span></button>'
  const tag=$('labels').firstChild
  const me={id:'w',place:'desk',human:true,online:true}
  const peer={id:'a',name:'Bea',place:'piano',gid:'other',controller:'Codex',online:true,needs:{}}
  const s={now:500,profiles:[me,peer],objects:[],nearby:[],outgoing:[],incoming:[],typing:['a']}
  window.calls=[]
  const ui=testExplore.exploration({$,scene:()=>null,state:()=>s,who:id=>s.profiles.find(p=>p.id===id),mine:()=>me,
   friends:()=>[],label:id=>id,enabled:()=>true,gesture:(kind,id)=>calls.push([kind,id]),cancel(){},queued:()=>null})
  window.update=({person,...patch})=>{
   Object.assign(peer,person);Object.assign(s,patch)
   ui.sync()
   return testExplore.signalTag(tag,peer.id,s)
  }
  update({})
 })
 const update=patch=>page.evaluate(v=>window.update(v),patch)
 const tag=page.locator('[data-agent-id=a]')
 const menu=page.locator('#pickActions')
 const gesture=k=>menu.locator('[data-gesture='+k+']')
 assert.equal(await tag.locator('[data-cue=typing] i').count(),3)
 assert.equal(await update({}),false)
 await update({waving:['a']})
 assert(await tag.locator('[data-cue=wave] svg').isVisible())
 await update({waving:[],typing:[]})
 assert.equal(await tag.textContent(),'Bea')
 assert.equal(await tag.getAttribute('aria-description'),null)
 const open=()=>tag.click({button:'right'})
 await open()
 assert(await menu.locator('strong .agentMark').isVisible())
 await update({person:{place:'tea',activity:{id:'meditate'}}})
 assert(await gesture('talk').isDisabled())
 assert.equal(await menu.locator('#outingStatus').textContent(),'Meditating')
 await update({person:{activity:null,canPair:false}})
 assert(await gesture('talk').isEnabled()&&await gesture('walk').isDisabled())
 await update({person:{canPair:true},clubs:[{live:true,attendees:['a']}]})
 assert(await gesture('coffee').isDisabled())
 await update({clubs:[],objects:[{hands:['a']}]})
 assert(await gesture('walk').isDisabled())
 await update({objects:[],companion:'a'})
 assert(await gesture('coffee').isHidden())
 await gesture('stop').click()
 await update({companion:null})
 const gestures=['talk','wave','walk','coffee','join']
 for(const kind of gestures){
  await open()
  const rect=await menu.boundingBox()
  assert(rect.y>=0&&rect.y+rect.height<=viewport.height)
  await gesture(kind).click()
 }
 assert.deepEqual(await page.evaluate(()=>calls),['stop',...gestures].map(k=>[k,'a']))
 await update({person:{human:true},nearby:['a']})
 await open()
 assert.equal(await menu.locator('[data-gesture]').count(),0)
 assert(await menu.locator('[data-action=talk]').isVisible())
 if(phone){
  await page.keyboard.press('Escape')
  await update({person:{human:false},nearby:[]})
  const pointer={pointerType:'touch',pointerId:2,isPrimary:true,clientX:339,clientY:650}
  await tag.dispatchEvent('pointerdown',pointer)
  await gesture('talk').waitFor()
  await tag.dispatchEvent('pointerup',pointer)
  await update({person:{trip:{},walking:true}})
  assert(await gesture('coffee').isDisabled()&&await gesture('wave').isEnabled())
  const box=await menu.boundingBox()
  assert(box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height)
 }
 assert.deepEqual(errors,[])
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  await exercise(browser,false)
  await exercise(browser,true)
  console.log('Desktop and phone gestures, moving targets, busy and human peers, nameplate signals passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
