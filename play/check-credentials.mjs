// A small offline gate for Atelier-specific mistakes, alongside an occasional
// full history scan. Never print matches, context, or process credentials.
import {execFileSync} from 'node:child_process'
import {existsSync,lstatSync,readdirSync,readFileSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const risks=[
 ['agent or human bearer',/\b(?:tao_|human_)[a-f0-9]{64}\b/i],
 ['invitation link',/#invite=[a-f0-9]{32}\b/i],
 ['owner credential',/\b(?:bearer\s+|owner(?:Key)?["']?\s*[:=]\s*["'])[a-f0-9]{64}\b/i],
 ['device key',/\bATELIER_BRIDGE_TOKEN["']?\s*[:=]\s*["']?[a-z0-9_-]{32,}/i],
 ['private key',/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----\s*(?:\\n)?[a-zA-Z0-9+/]{12,}/],
 ['Cloudflare credential',/\b(?:cfat_|cfut_)[a-z0-9_-]{24,}|\b(?:CLOUDFLARE_API_TOKEN|CLOUDFLARE_API_KEY|CF_API_TOKEN|CF_API_KEY)["']?\s*[:=]\s*["']?[a-z0-9_-]{30,}/i],
 ['provider credential',/\b(?:sk-(?:ant-|proj-)?[\w-]{32,}|gh[pousr]_[a-z0-9]{36}|github_pat_[a-z0-9_]{60,})\b/i]
]
const credentialName=/(^|\/)(?:\.env(?:\..*)?|\.dev\.vars.*|credentials\.json|\.atelier-agent\/.*|[^/]+\.(?:key|pem|pfx|p12|token))$/i
const risk=text=>risks.find(([,pattern])=>pattern.test(text))?.[0]
assert(risk('tao_'+'e'.repeat(64))&&risk('#invite='+'1'.repeat(32))&&risk('Bearer '+'d'.repeat(64)))
assert(!risk('https://example.invalid/rooms#invite=CODE'))
assert(risk('cfat_'+'t'.repeat(32))&&risk('CLOUDFLARE_API_TOKEN='+'x'.repeat(40)))
assert(!risk('Authorization: Bearer ${CLOUDFLARE_API_TOKEN}'))
const issues=[]
function check(file){
 const name=relative(root,file)
 if(credentialName.test(name))return issues.push([name,'credential file'])
 if(!existsSync(file))return
 const stat=lstatSync(file)
 if(!stat.isFile()||stat.size>12*1024*1024)return
 const bytes=readFileSync(file)
 if(bytes.subarray(0,4096).includes(0))return
 const type=risk(bytes.toString())
 if(type)issues.push([name,type])
}
for(const dir of [root,resolve(root,'atelier')]){
 if(!existsSync(resolve(dir,'.git')))continue
 const files=execFileSync('git',['ls-files','-co','--exclude-standard','-z'],{cwd:dir,encoding:'utf8'})
 for(const file of files.split('\0'))if(file)check(resolve(dir,file))
}
const dist=resolve(root,'play/dist')
if(existsSync(dist))for(const name of readdirSync(dist,{recursive:true}))check(resolve(dist,name))
if(issues.length){
 for(const [file,type] of issues)console.error(type,JSON.stringify(file))
 throw Error('Possible credentials found. Keep private material out of source and public assets.')
}
console.log('Atelier credential checks passed.')
