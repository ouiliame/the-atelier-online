// The gitlink is authoritative. An incremental Git bundle supplies
// only unpublished revisions on top of the public 3D kit.
import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim()
const kit=(...args)=>git('-C','atelier',...args)
const pin=git('rev-parse',':atelier')
const delta=resolve('kit',pin+'.bundle')
if(existsSync(delta)){
 git('submodule','init','--','atelier')
 if(!existsSync('atelier/.git')){
  const source=git('config','--get','submodule.atelier.url')
  git('clone','--no-checkout','--no-tags','--single-branch','--',source,'atelier')
  git('submodule','absorbgitdirs','--','atelier')
 }
 if(kit('bundle','list-heads',delta)!==pin+' HEAD')throw Error('The kit bundle does not match the gitlink.')
 if(kit('rev-parse','HEAD')!==pin){
  kit('bundle','verify',delta)
  kit('bundle','unbundle',delta)
 }
}
// Running submodule update inside a linked kit worktree can rewrite the
// primary checkout's core.worktree. Leave a correct checkout untouched.
if(!existsSync('atelier/.git')||kit('rev-parse','HEAD')!==pin){
 git('submodule','update','--init',...(existsSync(delta)?['--no-fetch']:[]),'--','atelier')
}
if(kit('rev-parse','HEAD')!==pin)throw Error('Kit checkout differs from the gitlink.')
console.log('Atelier kit '+pin.slice(0,7))
