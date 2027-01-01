// Standalone terminal for a native harness in an empty scratch directory.
// Only the parent touches the local room. No network privileges needed here.
import {randomUUID} from 'node:crypto'
import {writeFileSync,renameSync,readFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const [action,arg,number]=process.argv.slice(2)
const id=randomUUID()
const data={action,...(action==='walk'?{place:arg}:{text:arg}),...(number?{reply:Number(number)}:{})}
writeFileSync(id+'.part',JSON.stringify(data),{flag:'wx',mode:0o600})
renameSync(id+'.part',id+'.ask')
const stop=Date.now()+39000
while(Date.now()<stop){
 try{
  console.log(readFileSync(id+'.reply','utf8'))
  process.exit(0)
 }catch(err){if(err.code!=='ENOENT')throw err}
 await wait(100)
}
throw Error('The visit has ended.')
