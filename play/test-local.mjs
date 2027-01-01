// Exercise real WebSockets in a fresh Durable Object. Isolate this dev process
// from dist/ rebuilds, which otherwise close every socket during a test.
import {build} from 'esbuild'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {createServer} from 'node:net'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const listen=createServer()
await new Promise((ok,no)=>listen.once('error',no).listen(0,'127.0.0.1',ok))
const port=listen.address().port
await new Promise(ok=>listen.close(ok))
const base='http://127.0.0.1:'+port
const dir=mkdtempSync(join(tmpdir(),'atelier-test-'))
const cfg=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
delete cfg.assets
delete cfg.ai
delete cfg.vars
cfg.name='atelier-room-test'
// A watched import can otherwise hot-reload Wrangler and close every
// multiplayer socket with 1006 while another check is editing the floor.
const worker=join(dir,'snapshot.mjs')
await build({entryPoints:[cfg.main],outfile:worker,format:'esm',bundle:true,target:'es2022',external:['cloudflare:*']})
cfg.main=worker
cfg.workers_dev=false
const path=join(dir,'wrangler.json')
writeFileSync(path,JSON.stringify(cfg))
const proc=spawn('./node_modules/.bin/wrangler',['dev','--local','--config',path,'--port',String(port),'--persist-to',dir],{stdio:['ignore','ignore','inherit'],env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}})
const exit=once(proc,'exit')
try{
 let ready=false
 for(let i=0;i<100&&proc.exitCode===null;i++){
  try{if((await fetch(base+'/status')).ok){ready=true;break}}catch{}
  await wait(150)
 }
 if(!ready)throw Error('Could not start local Worker')
 for(const args of [['check-credentials.mjs'],['open-calls-test.mjs'],['resident-social-test.mjs'],['history-format-test.mjs'],['render-quality-test.mjs'],['world-log-test.mjs'],['environment-test.mjs'],['perception-test.mjs'],['agent-watch-test.mjs'],['agent-invitation-test.mjs'],['observer-director-test.mjs'],['social-camera-test.mjs'],['journal-camera-test.mjs'],['arrival-test.mjs'],['human-test.mjs'],['chat-test.mjs'],['growth-test.mjs'],['growth-cli-test.mjs'],['return-test.mjs'],['growth-flow-test.mjs',String(port)],['pick-world-test.mjs'],['seating-test.mjs'],['needs-test.mjs'],['furnishings-test.mjs'],['../viewer/game/minimap-test.mjs'],['../viewer/game/agent-marks-test.mjs'],['client-labels-test.mjs'],['resident-human-test.mjs'],['introduction-test.mjs'],['tea-test.mjs'],['town-test.mjs'],['social-time-test.mjs'],['resident-life-test.mjs'],['residence-ai-test.mjs'],['clubs-test.mjs'],['events-test.mjs'],['studio-agents/workshop-test.mjs'],['studio-agents/company-test.mjs'],['../viewer/game/studio-events-test.mjs'],['unfinished-test.mjs'],['handoff-test.mjs'],['objects-test.mjs'],['crafting-test.mjs'],['workbench-test.mjs'],['crafting-review-test.mjs'],['capacity-test.mjs'],['crafted-test.mjs'],['lived-world-test.mjs'],['residence-test.mjs'],['social-test.mjs',String(port)],['social-cli-test.mjs',String(port)],['world-history-test.mjs',String(port)],['world-test.mjs'],['economy-test.mjs'],['frag-test.mjs',String(port)],['duel-test.mjs',String(port)],['room-test.mjs',base,'--stations']]){
  const suite=spawn(process.execPath,args,{stdio:'inherit'})
  const [code]=await once(suite,'exit')
  if(code!==0){process.exitCode=code??1;break}
 }
}finally{
 proc.kill('SIGTERM')
 await exit
 rmSync(dir,{recursive:true,force:true})
}
