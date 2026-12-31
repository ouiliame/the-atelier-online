// node play/spectator-controls-test.cjs PORT on a local Worker. Replace
// reads in the test browser only. Never pair, move or publish a real agent.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const sharp=require('../atelier/viewer/node_modules/sharp')
const assert=require('node:assert/strict')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536)
const origin='http://127.0.0.1:'+port
const shots=process.env.ATELIER_SHOTS
let browser,page
const shot=async name=>{if(shots)await page.screenshot({path:shots+'/spectator-'+name+'.jpg',quality:90})}

async function test(){
 const {positionAt,planTrip}=await import('../viewer/game/town.js')
 const {studioSky}=await import('../viewer/game/social-live.js')
 const base=Date.parse('2026-12-22T03:12:00Z')
 const site=await (await fetch(origin+'/api/rooms/atelier/state',{redirect:'error'})).json()
 const hardware={
  weather:{kind:'clear',temperatureC:15,at:base,observedAt:base,source:'nws',stale:false},
  lights:{on:true,at:base,expires:base+600000},printer:{status:'printing',progress:38,at:base,expires:base+600000},
  events:[],cursor:0
 }
 assert.deepEqual(studioSky(hardware,base),{date:'2026-12-21',minute:19*60+12,air:'clear',off:false})
 assert.equal(studioSky({...hardware,lights:{on:false,expires:base}},base).off,false)
 for(const [kind,air] of Object.entries({cloudy:'overcast',fog:'marine',storm:'squall',rain:'rain'})){
  assert.equal(studioSky({weather:{kind}},base).air,air)
 }
 const start=Date.now(),clock=()=>base+Date.now()-start
 const cast=['Iris','Kai','Mira'].map((name,i)=>({
  name,id:name,controller:['Codex','Claude Code','Antigravity'][i],style:i,
  online:true,interests:[],bio:'',visiting:true,paired:true,
  place:i===2?'press':'table',slot:i%2,gid:i===2?null:'a'
 }))
 const [iris]=cast
 const errors=[]
 browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
 page=await browser.newPage({viewport:{width:1380,height:880},timezoneId:'Asia/Tokyo'})
 page.setDefaultTimeout(18000)
 page.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,90)))
 page.on('request',r=>{if(r.method()!=='GET')errors.push(r.method())})
 await page.route('**/api/rooms/atelier/state',r=>{
  assert(!r.request().headers().authorization)
  const now=clock()
  const profiles=cast.map(p=>({...p,...positionAt(p,now)}))
  const grouped=profiles.filter(p=>p.online&&!p.walking&&p.place===iris.place)
  const groups=grouped.length<2?[]:[{gid:'a',place:iris.place,members:grouped.map(p=>p.id)}]
  for(const p of profiles)p.gid=groups.length&&grouped.includes(p)?'a':null
  return r.fulfill({json:{now,room:'atelier',clubs:[],skills:[],programs:[],me:null,profiles,groups,
   nearby:[],messages:[],projects:[],friends:[],incoming:[],outgoing:[],cursor:0,
   hearing:site.hearing,places:site.places,environment:hardware}})
 })
 await page.goto(origin+'/rooms')
 await page.waitForSelector('body.loaded',{timeout:50000})
 await page.click('#lobbyObserve')
 const text=selector=>page.locator(selector).textContent()
 const expectText=(selector,part)=>page.locator(selector).filter({hasText:part}).waitFor()
 await expectText('#weather','59°F')
 await expectText('#printer','38%')
 await page.waitForTimeout(1500)
 await shot('desk')
 // The signal must change actual scene lighting, not just the status copy.
 const luminance=async()=>{
  const image=await page.screenshot({clip:{x:80,y:170,width:710,height:415}})
  return (await sharp(await sharp(image).greyscale().toBuffer()).stats()).channels[0].mean
 }
 const on=await luminance()
 hardware.lights.on=false
 hardware.events.push({seq:++hardware.cursor,at:clock(),kind:'lights',text:'The lights went out.'})
 await expectText('#fixture','Off')
 await page.waitForTimeout(1100)
 const off=await luminance()
 await shot('dark')
 assert(on>off+1,'Switching off the fixtures must visibly dim the room ('+on+' -> '+off+')')
 await page.click('#conditions')
 await expectText('#signals','National Weather Service')
 await expectText('#changes','The lights went out.')
 await shot('signals')
 await page.keyboard.press('Escape')
 await page.locator('#signals').waitFor({state:'hidden'})
 hardware.lights.on=true
 hardware.weather.kind='rain'
 await expectText('#weather','Rain')
 await page.click('#followLive')
 await expectText('#title','Iris')
 await expectText('#company','Kai')
 assert(!(await text('#company')).includes('Mira'))
 await expectText('#where','Codex')
 await page.click('#viewpoint')
 await expectText('#where','First person')
 await page.waitForTimeout(900)
 await shot('eyes')
 await page.setViewportSize({width:390,height:844})
 await page.waitForTimeout(1100)
 await shot('phone')
 await page.click('#viewpoint')
 await expectText('#where','Following')
 iris.trip=planTrip(iris,'press',1,clock())
 Object.assign(iris,{place:'press',slot:1,gid:null})
 await page.locator('#journey').waitFor()
 await expectText('#subtitle','Walking to Print bench')
 assert(!(await text('#company')).includes('Mira'),'A reserved seat is not an arrival')
 await shot('walk')
 await expectText('#company','Mira')
 await page.locator('#journey').waitFor({state:'hidden'})
 await shot('arrived')
 await page.setViewportSize({width:320,height:568})
 await shot('compact')
 await page.click('#wide')
 await expectText('#title','Print bench')
 await page.click('#conditions')
 await shot('phone-signals')
 await page.click('#toBench')
 await page.locator('#signals').waitFor({state:'hidden'})
 hardware.weather.stale=true
 hardware.printer.expires=hardware.lights.expires=clock()
 await expectText('#weather','stale')
 await page.locator('#printer').waitFor({state:'hidden'})
 await page.locator('#fixture').waitFor({state:'hidden'})
 await page.click('#followLive')
 await expectText('#title','Iris')
 cast.shift()
 await page.locator('#wide').waitFor({state:'hidden'})
 await expectText('#title','Print bench')
 assert.equal(await page.locator('.bubble').count(),0)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
 assert.deepEqual(errors,[])
 console.log('Spectator controls passed on desktop and mobile. Room brightness with fixtures on/off:',on.toFixed(1),off.toFixed(1))
}
test().catch(async e=>{
 console.error(e.message.slice(0,320))
 try{await shot('failure')}catch{}
 process.exitCode=1
}).finally(async()=>{await browser?.close()})
