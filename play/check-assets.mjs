// A deployment listing only proves read access. Exercise the first write
// Wrangler needs, with an empty manifest. Discard the session credential
// in memory. This request uploads no files and changes no live version.
import {readFileSync} from 'node:fs'

const {name}=JSON.parse(readFileSync(new URL('./wrangler.jsonc',import.meta.url),'utf8'))
const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env
if(!/^[0-9a-f]{32}$/i.test(account||'')||!token)throw Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in your shell.')
if(!/^[a-z0-9-]+$/.test(name))throw Error('Check the Worker name in wrangler.jsonc.')

const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+name+'/assets-upload-session'
const res=await fetch(url,{
 method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
 headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:JSON.stringify({manifest:{}})
})
const result=await res.json().catch(()=>null)
if(!res.ok||!result?.success||!result.result?.jwt){
 const hint=res.status===403?' Check the token’s write permission for this Worker.':''
 throw Error('Cloudflare declined the asset session for '+name+' (HTTP '+res.status+').'+hint)
}
console.log('Cloudflare accepted an asset upload session for '+name+'. The live version is unchanged.')
