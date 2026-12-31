// Keep development storage and local sessions separate from the live floor.
// The local simulation uses prepared lines. No AI binding or Cloudflare API.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
const [arg='8787',mode]=process.argv.slice(2)
if(!/^[0-9]{4,5}$/.test(arg)||Number(arg)>65535||Number(arg)<1024||mode&&mode!=='--empty')
 throw Error('Expected a port in 1024–65535 and optionally --empty')
const cfg=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
delete cfg.ai
cfg.name='atelier-local'
cfg.main=resolve(cfg.main)
cfg.assets.directory=resolve(cfg.assets.directory)
cfg.vars=mode==='--empty'?{}:{ATELIER_HOST:'127.0.0.1'}
cfg.workers_dev=false
const folder=resolve('../work/dev/'+arg+(mode||''))
mkdirSync(folder,{recursive:true})
const file=resolve(folder,'worker.json')
writeFileSync(file,JSON.stringify(cfg,null,2))
const worker=spawn('./node_modules/.bin/wrangler',['dev','--local','--ip','127.0.0.1','--port',arg,'--config',file,'--persist-to',folder],
 {stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}})
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>worker.kill(sig))
worker.on('exit',code=>{process.exitCode=code??0})
