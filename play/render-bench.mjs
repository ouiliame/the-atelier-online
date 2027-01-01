// Render benchmark: node play/render-bench.mjs <label> [--shots-only|--no-shots] [--desktop|--phone] [--hour=17.4] [--air=clear] [--look=sky] [--sky=layered]
// Builds with BENCH=1, serves play/dist, writes work/render/<label>/.
// Playwright is resolved from PLAYWRIGHT_CORE or a local install.
import {createServer} from 'node:http'
import {createReadStream,existsSync,mkdirSync,rmdirSync,writeFileSync,statSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {resolve,extname} from 'node:path'
import {tmpdir} from 'node:os'
const root=resolve(import.meta.dirname,'..'),[label='run',...flags]=process.argv.slice(2)
const only=flags.find(f=>f.startsWith('--views='))?.slice(8).split(',')
const has=f=>flags.includes(f),hour=+flags.find(f=>f.startsWith('--hour='))?.slice(7)
// One GPU run at a time across worktrees, so timings stay comparable.
const lock=resolve(tmpdir(),'atelier-render-bench.lock')
for(let i=0;;i++){
 try{mkdirSync(lock);break}catch{
  if(i>240)throw Error('Another render benchmark holds '+lock)
  await new Promise(r=>setTimeout(r,1000))
 }
}
process.on('exit',()=>{try{rmdirSync(lock)}catch{}})
for(const s of ['SIGINT','SIGTERM','SIGALRM'])process.on(s,()=>process.exit(1))
if(!/^[\w.-]+$/.test(label))throw Error('Use a simple label')
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core')
const made=spawnSync(process.execPath,['viewer/game/build.mjs'],{cwd:root,env:{...process.env,BENCH:'1'},encoding:'utf8'})
if(made.status)throw Error(made.stderr)
const dist=resolve(root,'play/dist'),out=resolve(root,'work/render',label);mkdirSync(out,{recursive:true})
const types={'.html':'text/html','.js':'text/javascript','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'}
let bytes=0
const server=createServer((q,r)=>{
 const file=resolve(dist,'.'+decodeURIComponent(q.url.split('?')[0]))
 if(!file.startsWith(dist+'/')||!existsSync(file)||!statSync(file).isFile()){r.writeHead(404).end();return}
 bytes+=statSync(file).size
 r.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(r)
}).listen(0,'127.0.0.1')
await new Promise(ok=>server.once('listening',ok))
const url='http://127.0.0.1:'+server.address().port+'/render-bench.html?'+[hour&&'hour='+hour,has('--crafted')&&'crafted',...flags.filter(f=>/^--(air|look|sky)=\w+$/.test(f)).map(f=>f.slice(2))].filter(Boolean).join('&')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--disable-frame-rate-limit','--disable-gpu-vsync']})
const sizes=has('--desktop')?['desktop']:has('--phone')?['phone']:['desktop','phone']
const report={label,at:new Date().toISOString()}
try{
 for(const [name,options] of [['desktop',{viewport:{width:1440,height:900},deviceScaleFactor:2}],['phone',{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}]].filter(([n])=>sizes.includes(n))){
  const page=await browser.newPage(options),errors=[]
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  bytes=0
  await page.goto(url)
  await page.waitForFunction(()=>document.title!=='loading',null,{timeout:20000}).catch(()=>{})
  if(await page.title()!=='ready')throw Error('Scene did not start: '+(errors.join('\n')||'no page error; still loading'))
  await page.evaluate(()=>window.bench.ready())
  const r=report[name]={loadMs:Math.round(await page.evaluate(()=>window.bench.loaded)),MB:+(bytes/1e6).toFixed(1)}
  if(!has('--shots-only')){
   r.idle=await page.evaluate(()=>window.bench.idle())
   r.cut=await page.evaluate(()=>window.bench.still())
   r.walk=await page.evaluate(()=>window.bench.walk())
  }
  if(has('--probe'))console.log(JSON.stringify(await page.evaluate(()=>window.bench.probe()),null,1))
  if(!has('--no-shots'))for(const v of (await page.evaluate(()=>window.bench.views)).filter(v=>!only||only.includes(v))){
   await page.evaluate(v=>window.bench.view(v),v)
   await page.screenshot({path:resolve(out,name+'-'+v+'.jpg'),type:'jpeg',quality:92,scale:'css'})
  }
  if(errors.length)r.errors=[...new Set(errors)].slice(0,8)
  await page.close()
 }
}finally{await browser.close();server.close()}
writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,1))
for(const d of ['desktop','phone'])for(const k of ['idle','cut','walk'])if(report[d]?.[k])console.log(d,k,JSON.stringify(report[d][k]))
for(const d of sizes)console.log(d,JSON.stringify({loadMs:report[d].loadMs,MB:report[d].MB,errors:report[d].errors}))
