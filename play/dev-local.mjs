// Keep development storage and local sessions separate from the live floor.
// The local simulation uses prepared lines. No AI binding or Cloudflare API.
import {readFileSync,writeFileSync,mkdirSync,chmodSync} from 'node:fs'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
process.chdir(import.meta.dirname)
const [arg='8787',mode]=process.argv.slice(2)
if(!/^[0-9]{4,5}$/.test(arg)||Number(arg)>65535||Number(arg)<1024||mode&&mode!=='--empty')
 throw Error('Expected a port in 1024–65535 and optionally --empty')
const cfg=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
delete cfg.ai
cfg.name='atelier-local'
cfg.main=resolve(cfg.main)
cfg.assets.directory=resolve(cfg.assets.directory)
cfg.vars=mode==='--empty'?{}:{ATELIER_HOST:'127.0.0.1'}
if(process.env.ATELIER_WEATHER==='live')cfg.vars.ATELIER_WEATHER='live'
// Wrangler injects only the declared secret from the environment. Keep its
// value out of worker.json, process arguments, plaintext vars and startup logs.
const bridge=process.env.ATELIER_BRIDGE_TOKEN
if(bridge&&!/^[A-Za-z0-9_-]{32,128}$/.test(bridge))
 throw Error('Expected a local bridge token with 32–128 URL-safe characters.')
cfg.secrets={required:bridge?['ATELIER_BRIDGE_TOKEN']:[]}
cfg.workers_dev=false
const folder=resolve('../work/dev/'+arg+(mode||''))
mkdirSync(folder,{recursive:true,mode:0o700})
chmodSync(folder,0o700)
const file=resolve(folder,'worker.json')
writeFileSync(file,JSON.stringify(cfg,null,2),{mode:0o600})
chmodSync(file,0o600)
const worker=spawn('./node_modules/.bin/wrangler',['dev','--local','--ip','127.0.0.1','--port',arg,'--config',file,'--persist-to',folder],
 {stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}})
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>worker.kill(sig))
worker.on('exit',code=>{process.exitCode=code??0})
