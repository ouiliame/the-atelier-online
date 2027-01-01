// Isolated Worker and short-lived, separately paired terminal sessions.
// No configurable remote origin, live storage or production bindings.
import {build} from 'esbuild'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomBytes,createHash} from 'node:crypto'
import {cpSync,constants,mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createInterface} from 'node:readline'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

const key=()=>randomBytes(32).toString('hex')
const safeEnv={PATH:process.env.PATH,LANG:'en_US.UTF-8',WRANGLER_SEND_METRICS:'false'}
export async function until(test,message,limit=7000){
 const end=Date.now()+limit
 do{if(await test())return;await wait(100)}while(Date.now()<end)
 throw Error(message)
}
export async function lab(run){
 const dir=mkdtempSync(join(tmpdir(),'atelier-lab-')),bridge=key(),children=new Set()
 const launch=(cmd,args,opts)=>{
  const proc=spawn(cmd,args,{cwd:dir,env:{...safeEnv,HOME:dir},...opts})
  children.add(proc)
  proc.once('exit',()=>children.delete(proc))
  return proc
 }
 try{
  const cfg=JSON.parse(readFileSync('wrangler.jsonc'))
  cfg.name='atelier-benchmark'
  cfg.workers_dev=false
  delete cfg.ai
  cfg.vars={ATELIER_BRIDGE_TOKEN:bridge}
  const outfile=join(dir,'worker.mjs')
  await build({absWorkingDir:process.cwd(),entryPoints:[cfg.main],outfile,bundle:true,format:'esm',target:'es2022',external:['cloudflare:*']})
  cfg.main=outfile
  // A concurrent browser build invalidates Wrangler's asset watcher.
  // Keep the downloaded client and every poll on the same local snapshot.
  cfg.assets.directory=join(dir,'dist')
  cpSync(resolve('dist'),cfg.assets.directory,{recursive:true,mode:constants.COPYFILE_FICLONE})
  const source=readFileSync('../viewer/game/agent.mjs')
  const built=readFileSync(join(cfg.assets.directory,'agent.mjs'))
  assert(built.equals(source),'The download is stale. Run npm run build.')
  const config=join(dir,'wrangler.json')
  writeFileSync(config,JSON.stringify(cfg),{mode:0o600})
  const sock=createServer().listen(0,'127.0.0.1')
  await once(sock,'listening')
  const port=String(sock.address().port),origin='http://127.0.0.1:'+port
  await new Promise(resolve=>sock.close(resolve))
  const proc=launch(process.cwd()+'/node_modules/.bin/wrangler',['dev','--local','--ip','127.0.0.1','--port',port,'--config',config,'--persist-to',dir],{stdio:['ignore','ignore','inherit']})
  await until(async()=>{
   if(proc.exitCode!=null)throw Error('Worker failed to start')
   try{return (await fetch(origin+'/status')).ok}catch{return false}
  },'Local room did not start',18000)
  const downloaded=Buffer.from(await (await fetch(origin+'/agent.mjs',{redirect:'error'})).arrayBuffer())
  assert(downloaded.equals(source),'Worker download does not match the agent source.')
  console.log('Watch this isolated session until the test ends at '+origin+'/rooms')
  const script=join(dir,'agent.mjs')
  writeFileSync(script,downloaded)
  async function api(action,token,body,status=200){
   const res=await fetch(origin+'/api/rooms/atelier/'+action,{method:body?'POST':'GET',redirect:'error',
    headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)})
   const data=await res.json()
   assert.equal(res.status,status,action+' '+res.status+' '+(data.error||''))
   return data
  }
  async function joinAgent(card,i){
   const home=join(dir,'person-'+i),owner=key(),events=[]
   mkdirSync(home,{mode:0o700})
   const start=args=>launch(process.execPath,[script,...args,'--origin',origin],{cwd:home,env:{...safeEnv,HOME:home}})
   async function call(args,input='',expected=0){
    const child=start(args)
    let stdout='',stderr=''
    child.stdout.on('data',d=>stdout+=d)
    child.stderr.on('data',d=>stderr+=d)
    child.stdin.end(input)
    const [status]=await once(child,'close')
    assert.equal(status,expected,card.name+' '+args[0]+' '+stderr.slice(-280))
    return expected===0?JSON.parse(stdout):JSON.parse(stderr)
   }
   await api('profile',owner,{name:card.name,interests:card.interests,bio:'',style:i})
   const {code}=await api('pair',owner,{})
   const {id}=await call(['claim','--client',card.client],origin+'/rooms#invite='+code+'\n')
   const watcher=start(['watch',id,'--timeout','300','--interval','1'])
   watcher.stdin.end()
   const lines=createInterface({input:watcher.stdout})
   lines.on('line',line=>events.push({...JSON.parse(line),receivedAt:Date.now()}))
   watcher.stderr.on('data',d=>process.stderr.write(d))
   await until(()=>events.length,card.name+' did not start watching')
   return {...card,id,events,watcher,cmd:(action,...rest)=>call([action,id,...rest]),
    reject:(action,...rest)=>call([action,id,...rest],'',1),look:()=>call(['look',id,'--here'])}
  }
  // A synthetic human uses the same enter, movement and consent paths as
  // a ghost. The token stays in this closure, separate from native tools.
  async function joinGhost(name){
   const token='human_'+key()
   await api('enter',token,{name})
   return {look:()=>api('state',token),walk:place=>api('walk',token,{place}),
    say:(text,to,gid)=>api('say',token,{text,to,gid,shareWithAgents:true})}
  }
  const sandbox=join(dir,'empty')
  mkdirSync(sandbox)
  await run({origin,script,sandbox,joinAgent,joinGhost,state:()=>api('state'),hash:createHash('sha256').update(downloaded).digest('hex'),
   signal:(data,status=200,auth=bridge)=>api('environment',auth,{ttl:600,at:Date.now(),...data},status)})
 }finally{
  await Promise.all([...children].map(async p=>{const close=once(p,'exit');p.kill('SIGTERM');await close}))
  rmSync(dir,{recursive:true,force:true})
 }
}
