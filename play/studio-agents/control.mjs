// A login-session job only. No Login Item, daemon, shell, production auth or
// credential in the plist. launchctl bootout stops the workers as one unit.
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const mode=process.argv[2]||'status'
const root=join(homedir(),'Library/Application Support/The Atelier Online/studio')
const file=join(root,'session.plist'),status=join(root,'status.json')
const label='com.ouiliame.atelier.studio',domain='gui/'+process.getuid(),job=domain+'/'+label
const call=(...args)=>spawnSync('/bin/launchctl',args,{encoding:'utf8'})
const registered=()=>call('print',job).status===0
const pid=()=>{
 const text=call('print',job).stdout||''
 return /state = running/.test(text)?Number(text.match(/\bpid = (\d+)/)?.[1]):null
}
if(mode==='start'){
 if(pid()){console.log('A supervisor is already running.');process.exit(0)}
 if(registered()&&call('bootout',job).status!==0)throw Error('Could not retire inactive service')
 const program=fileURLToPath(new URL('./run.mjs',import.meta.url))
 const bun='/opt/homebrew/bin/bun'
 if(!existsSync(bun)||!existsSync(join(homedir(),'projects/use-ai-subscriptions/src/index.ts')))throw Error('Bun and use-ai-subscriptions must be installed on this Mac.')
 mkdirSync(root,{recursive:true,mode:0o700})
 const str=t=>'<string>'+t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</string>'
 writeFileSync(file,'<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>'+
  '<key>Label</key>'+str(label)+'<key>ProgramArguments</key><array>'+[bun,'--no-env-file',program,'--live'].map(str).join('')+'</array>'+
  '<key>RunAtLoad</key><true/><key>WorkingDirectory</key>'+str(root)+'<key>ProcessType</key><string>Background</string>'+
  '<key>KeepAlive</key><dict><key>Crashed</key><true/></dict><key>ThrottleInterval</key><integer>60</integer>'+
  '<key>EnvironmentVariables</key><dict><key>HOME</key>'+str(homedir())+'<key>PATH</key><string>/usr/bin:/bin:/opt/homebrew/bin</string></dict></dict></plist>',{mode:0o600})
 const r=call('bootstrap',domain,file)
 if(r.status!==0)throw Error(r.stderr.trim())
 console.log('Starting ten agents for this Mac login session.')
}else if(mode==='stop'){
 if(registered()){
  const r=call('bootout',job)
  if(r.status!==0)throw Error(r.stderr.trim())
 }
 console.log('Stopped polling. The room releases idle seats automatically.')
}else if(mode==='status'){
 if(!pid()){console.log('Stopped');process.exit(0)}
 if(!existsSync(status)){console.log('Starting');process.exit(0)}
 const s=JSON.parse(readFileSync(status,'utf8'))
 if(s.pid!==pid()||Date.now()-s.checked>90000){console.log('Waiting for a fresh room check');process.exit(1)}
 console.log(s.model,'·',s.calls24h,'model calls in the last 24 hours')
 console.table(Object.entries(s.people).map(([name,p])=>({name,place:p.place,motion:p.motion,decisions:p.plans,lastPoll:p.seen?Math.ceil((Date.now()-p.seen)/1000)+'s ago':'connecting'})))
 console.log(s.counts)
}else throw Error('Expected start, status or stop')
