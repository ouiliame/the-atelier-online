#!/usr/bin/env node
// Run on the trusted bridge host. Read observations from the caller, never
// issue a command to a physical device, and never follow a redirect with auth.
const usage=`Set ATELIER_ORIGIN and either ATELIER_BRIDGE_TOKEN or --token-stdin.
node play/signal.mjs lights on|off [--ttl SECONDS]
node play/signal.mjs printer idle|printing|paused|complete|error [PERCENT] [--ttl SECONDS]
node play/signal.mjs weather clear|cloudy|fog|rain|storm|snow [CELSIUS] [--ttl SECONDS]`
const validKey=/^[A-Za-z0-9_-]{32,128}$/
const live='https://atelier-live.william-fa8.workers.dev'
function observation(args){
 const i=args.indexOf('--ttl')
 const ttl=i<0?300:Number(args.splice(i,2)[1])
 const [kind,value,n]=args
 if(!Number.isInteger(ttl)||ttl<5||ttl>3600||args.length<2||args.length>3||
    n!==undefined&&!/^-?\d+(\.\d+)?$/.test(n))throw Error(usage)
 const sample={kind,at:Date.now(),ttl}
 if(kind==='lights'&&['on','off'].includes(value)&&n===undefined)return {...sample,on:value==='on'}
 if(kind==='printer'&&['idle','printing','paused','complete','error'].includes(value)&&
   (n===undefined||Number(n)>=0&&Number(n)<=100&&
    (value!=='complete'||Number(n)===100)&&(value!=='idle'||Number(n)===0)))
  return {...sample,status:value,progress:n===undefined?null:Number(n)}
 if(kind==='weather'&&['clear','cloudy','fog','rain','storm','snow'].includes(value)&&
   (n===undefined||Number(n)>=-50&&Number(n)<=60))return {...sample,weather:value,temperatureC:n===undefined?null:Number(n)}
 throw Error(usage)
}
async function send(args){
 const origin=(process.env.ATELIER_ORIGIN||'').replace(/\/$/,'')
 if(origin!==live&&!/^http:\/\/(?:127\.0\.0\.1|localhost):[1-9][0-9]{0,4}$/.test(origin))
  throw Error('Set ATELIER_ORIGIN to http://127.0.0.1:PORT or '+live+'.')
 let key=process.env.ATELIER_BRIDGE_TOKEN
 const index=args.indexOf('--token-stdin')
 if(index>=0){
  if(process.stdin.isTTY)throw Error('Redirect the bridge secret into stdin from a private file.')
  args.splice(index,1)
  key=''
  for await(const chunk of process.stdin){
   key+=chunk
   if(key.length>130)throw Error('Invalid bridge token.')
  }
  key=key.trim()
 }
 if(!key||!validKey.test(key))throw Error('Use ATELIER_BRIDGE_TOKEN or --token-stdin on the bridge host.')
 const body=observation(args)
 const res=await fetch(origin+'/api/rooms/atelier/environment',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)
 })
 if(!res.ok)throw Error('Room bridge returned HTTP '+res.status+'. Check the configured destination, credential and observation.')
 const ack=await res.json()
 if(ack.ok!==true)throw Error('Missing receipt from the room bridge.')
 console.log(JSON.stringify({ok:true,kind:body.kind,at:body.at,expires:body.at+body.ttl*1000}))
}
const args=process.argv.slice(2)
if(args.includes('--help'))console.log(usage)
else try{await send(args)}catch(e){console.error(e.message);process.exitCode=1}
