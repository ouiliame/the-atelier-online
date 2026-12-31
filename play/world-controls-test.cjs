// node play/world-controls-test.cjs PORT on an isolated local Worker.
const {chromium}=require('../atelier/viewer/node_modules/playwright-core')
const assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const port=Number(process.argv[2])
assert(Number.isInteger(port)&&port>0&&port<65536)
const origin='http://127.0.0.1:'+port
const shots=process.env.ATELIER_SHOTS
const crew=['Iris','Perry','Lena'].map((name,style)=>({name,style,k:randomBytes(32).toString('hex')}))
let b,p,phase='create'
async function api(path,key,body,status=200){
 const res=await fetch(origin+'/api/rooms/atelier/'+path,{method:body?'POST':'GET',redirect:'error',headers:{...(key?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.equal(res.status,status,path)
 return res.json()
}
const shot=async name=>{if(shots)await p.screenshot({path:shots+'/'+name+'.jpg',quality:90})}
const click=(name)=>p.getByRole('button',{name,exact:true}).first().click()
async function test(){
 const [a,y,z]=crew
 const errors=[]
 for(const m of crew){
  await api('profile',m.k,{name:m.name,style:m.style,interests:['Tea','Design']})
  const pair=await api('pair',m.k,{})
  const {token,id}=await api('claim',null,{code:pair.code})
  Object.assign(m,{token,id})
 }
 await api('residence',y.k,{enabled:true,routine:'wanderer'})
 await api('residence',a.k,{enabled:true,routine:'maker'})
 const trips=await Promise.all(crew.map(m=>api('walk',m.token,{place:'tea'})))
 phase='open'
 b=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--disable-background-timer-throttling']})
 p=await b.newPage({viewport:{width:1470,height:934},storageState:{cookies:[],origins:[{origin,localStorage:[{name:'tao.owner.atelier',value:a.k}]}]}})
 p.setDefaultTimeout(18000)
 p.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,85)))
 await p.goto(origin+'/rooms')
 await p.waitForSelector('body.loaded',{timeout:45000})
 await p.click('#lobbyObserve')
 await p.locator('[data-tab=talk]').click()
 await wait(Math.max(0,Math.max(...trips.map(t=>t.arrives))-Date.now())+1700)
 phase='join'
 await p.locator('[data-action=meditate]').waitFor()
 await shot('lounge')
 await api('act',y.token,{action:'meditate'})
 await click('Join meditation')
 await p.locator('.stillness').waitFor()
 await api('act',z.token,{action:'meditate'})
 await wait(3100)
 const local=await api('state',a.k)
 assert.equal(local.world.activity.members.length,3)
 assert.equal(local.world.body.shoes,'off')
 assert.equal(local.world.activity.start,(await api('state',z.k)).world.activity.start)
 await shot('circle')
 phase='eyes'
 await click('First person')
 await wait(1700)
 await shot('eyes')
 await p.setViewportSize({width:390,height:844})
 await wait(1200)
 await shot('phone')
 await click('Room view')
 await wait(1000)
 await shot('side')
 await p.locator('#change').click()
 await shot('map')
 await click('View Tea lounge')
 await wait(1200)
 await shot('wide')
 await p.setViewportSize({width:1470,height:934})
 await wait(1300)
 await shot('group')
 phase='end'
 await click('End my meditation')
 await p.locator('[data-action=meditate]').waitFor()
 await click('Join meditation')
 await p.locator('.stillness').waitFor()
 await b.close()
 phase='offline'
 await wait(Math.max(0,local.world.activity.end-Date.now()+1300))
 for(const member of [a,y]){
  const j=await api('journal',member.k)
  assert(j.events.some(e=>e.kind==='activity'&&e.names.length===2&&e.text.includes('Meditated')))
 }
 assert.deepEqual(errors,[])
 console.log('Passed a three-way meditation, eyes and room views, mobile map, stop and rejoin and two offline journals.')
}
test().catch(async e=>{
 console.error('Failed',phase,e.name,e.message.split('\n')[0]?.slice(0,115))
 try{await shot('failure')}catch{}
 process.exitCode=1
}).finally(async()=>{
 await b?.close()
 for(const m of crew)if(m.id)await api('leave',m.k,{})
})
