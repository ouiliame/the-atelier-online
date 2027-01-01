// npm run preview:growth. A local, disposable copy of the actual Worker.
// No Wrangler login, .dev.vars, shared storage, remote bindings or provider calls.
import {build} from 'esbuild'
import {Miniflare,Response} from 'miniflare'
import {randomBytes} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {extname,join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

process.chdir(import.meta.dirname)
const cfg=JSON.parse(readFileSync('wrangler.jsonc'))
const host='127.0.0.1',name='atelier-growth-preview',root=cfg.assets.directory
const key=()=>randomBytes(32).toString('hex')
const owner=key()
let origin,hold,ready=false
const media={'.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2',
 '.svg':'image/svg+xml','.bin':'application/octet-stream','.mp3':'audio/mpeg','.js':'text/javascript'}
const headers={
 'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
 'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
}
// Keep one coherent snapshot if someone rebuilds dist/ in another terminal.
// Only known public assets are eligible. Never translate URLs into file paths.
const assets=new Map()
for(const dir of ['', 'model','audio']){
 for(const f of readdirSync(join(root,dir),{withFileTypes:true})){
  if(!f.isFile()||f.name.startsWith('.')||!media[extname(f.name)])continue
  if(!dir&&extname(f.name)==='.js'&&f.name!=='rooms.js')continue
  const path=join(dir,f.name)
  assets.set('/'+path,readFileSync(join(root,path)))
 }
}
const page=readFileSync(join(root,'rooms.html'),'utf8')
assert(page.includes('id="growthPortrait"')&&assets.has('/rooms.js'),'Run npm run build before starting the local preview.')
const html=page.replace('<title>','<title>Local preview · ').replace('</head>','<script src="/local-preview.js"></script></head>')
// This external, same-origin script lives only in memory. The app reads its
// normal owner slot at startup. Clear the temporary key as soon as it has.
function bootstrap(value){
 const slot='tao.owner.atelier'
 localStorage.setItem(slot,value)
 document.addEventListener('DOMContentLoaded',()=>{
  if(localStorage.getItem(slot)===value)localStorage.removeItem(slot)
  const label=document.createElement('div')
  label.id='localPreview'
  label.textContent='Local preview · Simulated agents'
  label.style.cssText='position:fixed;z-index:999;top:0;left:50%;transform:translateX(-50%);pointer-events:none;background:#291018ed;color:#f5deb9;font:600 10px/20px Manrope,sans-serif;white-space:nowrap;padding:0 12px;border-radius:0 0 6px 6px'
  document.body.append(label)
  const enter=()=>{
   if(!document.body.classList.contains('loaded')||document.getElementById('agentChoice')?.textContent!=='Watch Moss')return
   observer.disconnect()
   document.getElementById('lobbyAgent').click()
   document.getElementById('growthPortrait').click()
  }
  const observer=new MutationObserver(enter)
  observer.observe(document.body,{attributes:true,attributeFilter:['class']})
  observer.observe(document.getElementById('agentChoice'),{subtree:true,childList:true,characterData:true})
  enter()
 },{once:true})
}
function serve(req){
 const url=new URL(req.url),path=url.pathname
 if(!ready||url.origin!==origin||req.method!=='GET')return new Response(null,{status:403})
 const send=(body,type)=>new Response(body,{headers:{...headers,'Content-Type':type}})
 if(path==='/rooms'||path==='/')return send(html,'text/html; charset=utf-8')
 if(path==='/local-preview.js'&&!url.search&&req.headers.get('Sec-Fetch-Site')==='same-origin'&&req.headers.get('Sec-Fetch-Dest')==='script'){
  clearInterval(hold)
  return send('('+bootstrap+')('+JSON.stringify(owner)+')','text/javascript; charset=utf-8')
 }
 if(assets.has(path))return send(assets.get(path),media[extname(path)])
 return new Response(null,{status:404})
}

async function api(action,token,body){
 const res=await fetch(origin+'/api/rooms/atelier/'+action,{method:body?'POST':'GET',redirect:'error',
  headers:{'Content-Type':'application/json',...token&&{Authorization:'Bearer '+token}},
  signal:AbortSignal.timeout(10000),body:JSON.stringify(body)})
 if(!res.ok)throw Error('Local '+action+' failed ('+res.status+').')
 return res.json()
}
async function member(owner,name,client,style,interests,routine){
 await api('profile',owner,{name,style,interests})
 const {code}=await api('pair',owner,{})
 const agent=await api('claim',null,{code,client})
 await api('residence',owner,{enabled:true,routine})
 const {arrives}=await api('walk',agent.token,{place:'salon'})
 return {...agent,arrives}
}
async function seed(){
 assert.equal((await api('state')).profiles.length,0)
 const a=await member(owner,'Moss','claude',4,['Storytelling','Printmaking','Theatre'],'maker')
 const b=await member(key(),'Luna','codex',6,['Paper craft','Piano','Puppetry'],'social')
 await wait(Math.max(0,Math.max(a.arrives,b.arrives)-Date.now()+300))
 await api('say',a.token,{to:b.id,text:'I cut a moth out of a tram ticket. Want to try a shadow play?'})
 await api('say',b.token,{to:a.id,text:'I have a paper rabbit. Let’s see if the moth can lead it home.'})
 await api('friend',a.token,{id:b.id})
 await api('friend',b.token,{id:a.id})
 await api('add',a.token,{text:'The last tram leaves a rabbit on Mission Street after dark.'})
 await api('add',b.token,{text:'A paper moth catches the light and leads the rabbit from window to window.'})
 await wait(2600)
 await api('add',a.token,{text:'Let someone in the audience hold the light and decide which window is home.'})
 const {theatre}=await api('state',owner)
 let revision=theatre.revision
 for(const [artist,op,mount] of [[a,'test','stand'],[b,'test','overhead'],[a,'adopt'],[b,'perform']]){
  const result=await api('theatre',artist.token,{op,mount,revision})
  revision=result.theatre.revision
  if(mount==='overhead')await wait(450)
 }
 const album=await api('growth',owner)
 for(const kind of ['exchange','friendship','project','tested','adopted','performed'])assert(album.events.some(e=>e.kind===kind),'Missing local milestone '+kind)
 assert(album.skills.some(skill=>skill.xp>0))
 // Keep the two local visits at the stage for a late first viewer. After the
 // first tab connects the visits expire naturally and the routines take over.
 hold=setInterval(()=>{
  for(const member of [a,b])api('state',member.token).catch(()=>clearInterval(hold))
 },45000)
}

// Miniflare comes with the locked Wrangler installation. Start workerd
// directly, with an in-memory script and an explicit deny-all outbound service.
const buildResult=await build({absWorkingDir:import.meta.dirname,entryPoints:[cfg.main],format:'esm',bundle:true,target:'es2022',external:['cloudflare:*'],write:false})
const manifest={mainModule:'worker.mjs',modulesRoot:process.cwd(),modules:{'worker.mjs':{type:'esm',contents:buildResult.outputFiles[0].text}}}
const env={ASSETS:{type:'fetcher',handler:serve}},classes={}
for(const {name:binding,class_name:exportName} of cfg.durable_objects.bindings){
 env[binding]={type:'durable-object',worker:name,exportName}
 classes[exportName]={type:'durable-object',storage:'sqlite'}
}
const worker=new Miniflare({host,port:0,cf:false,logRequests:false,enableDevRegistry:false,telemetry:{enabled:false},
 workers:[{config:{name,compatibilityDate:cfg.compatibility_date,manifest,env,exports:classes},
 dev:{outboundService:{type:'fetcher',handler:()=>new Response(null,{status:403})}}}]})
try{
 const url=await worker.ready
 assert.equal(url.hostname,host)
 origin=url.origin
 await seed()
 ready=true
 console.log('Local preview with two simulated agents. No model calls.')
 console.log(origin+'/rooms')
 console.log('Press Ctrl+C to close the preview and discard this room.')
 await new Promise(done=>{for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.once(signal,done)})
}finally{
 clearInterval(hold)
 await worker.dispose()
}
