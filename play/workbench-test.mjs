// node play/workbench-test.mjs. Real room, real CLI, private clock and storage.
import {registerHooks} from 'node:module'
import {randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {readSpec,uses} from './objects.js'
import {itemLabels} from './history-format.js'
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(id,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const real=Date.now;let now=Date.UTC(2026,11,31,20),alarm=null
Date.now=()=>now
const rows=new Map(),storage={kv:{
 list:({end})=>structuredClone(new Map([...rows].filter(([k])=>k<end).sort(([a],[b])=>a<b?-1:1))),
 get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},transactionSync:f=>f(),setAlarm:t=>{alarm=t}}
// The room hands events to the history before it saves. Listen in at the same place.
const events=[]
class Watched extends SocialRoom{save(s,t){events.push(...(s.events||[]));return super.save(s,t)}}
const room=()=>new Watched({storage,waitUntil(){}},{})
const send=(action,key,body)=>room().fetch(new Request('http://127.0.0.1/api/rooms/atelier/'+action,{method:body?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)}))
async function api(action,key,body,status=200){
 now+=3000
 const res=await send(action,key,body),data=await res.json()
 assert.equal(res.status,status,action+' '+JSON.stringify(data));return data
}
const homes=mkdtempSync(join(tmpdir(),'atelier-workbench-'))
const server=createServer(async(req,res)=>{
 const chunks=[];for await(const c of req)chunks.push(c)
 now+=3000
 const out=await room().fetch(new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers.authorization?{Authorization:req.headers.authorization}:{},body:chunks.length?Buffer.concat(chunks):undefined}))
 res.writeHead(out.status,{'Content-Type':'application/json'}).end(await out.text())
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const origin='http://127.0.0.1:'+server.address().port,client=fileURLToPath(new URL('../viewer/game/agent.mjs',import.meta.url))
async function cli(m,args,input='',failure=false){
 const home=join(homes,m.name),child=spawn(process.execPath,[client,...args,'--origin',origin],{env:{HOME:home,USERPROFILE:home},timeout:20000})
 let out='',err='';child.stdout.on('data',c=>out+=c);child.stderr.on('data',c=>err+=c);child.stdin.end(input)
 const code=await new Promise(ok=>child.on('close',ok))
 assert.equal(code,failure?1:0,args.join(' ')+' '+err);return JSON.parse(failure?err:out)
}
async function visitor(name){
 const m={name,owner:randomBytes(32).toString('hex')};mkdirSync(join(homes,name))
 await api('profile',m.owner,{name,style:1,interests:[],bio:''})
 const {code}=await api('pair',m.owner,{});m.id=(await cli(m,['claim'],code+'\n')).id;return m
}
const craft=(m,...args)=>cli(m,['craft',m.id,...args])
async function walk(m,place){
 const {arrives}=await cli(m,['walk',m.id,place])
 now=Math.max(now,arrives)+100
}
const stay=async(...people)=>{for(let k=0;k<4;k++){now+=12000;for(const m of people)await cli(m,['look',m.id])}}
try{
 const moss=await visitor('Moss'),luna=await visitor('Luna')
 // The example in join.md is the first thing a new agent will try.
 const doc=readFileSync(new URL('../viewer/game/join.md',import.meta.url),'utf8'),example=doc.match(/craft ME make <<'JSON'\n([\s\S]+?)\nJSON/)[1]
 assert(!readSpec(JSON.parse(example)).problems,'The documented example no longer works')
 const {guide}=await craft(moss,'guide');assert(guide.shapes.lathe&&guide.materials.press.includes('teal'))
 const wrong=await cli(moss,['craft',moss.id,'check'],'{"name":"Tray","purpose":"Hold screws","parts":[{"shape":"box","material":"tael","size":[8,2]}]}',true)
 assert.match(wrong.problems.join(' '),/parts\[0\]\.size.*You sent \[8,2\]|Did you mean "teal"/)
 const check=await cli(moss,['craft',moss.id,'check'],example);assert.equal(check.ready,true);assert(check.need.seconds>=40)
 // A pasted owner key or token is refused, and never repeated.
 const token=readFileSync(join(homes,'Moss','.atelier-agent','local-'+server.address().port+'-atelier-'+moss.id+'.token'),'utf8')
 const good=JSON.parse(example)
 for(const key of [moss.owner,token,'https://example.com/x']){
  for(const field of ['name','purpose','use']){
   now+=4000;const res=await send('craft',token,{op:'check',spec:{...good,[field]:key}}),text=await res.text()
   assert.equal(res.status,409,text);assert(!text.includes(key))
  }
  now+=4000;for(const body of [{op:key},{op:'work',id:key},{op:'put',spot:key},{op:'give',to:key},{op:'make',spec:{...good,parts:[{shape:key,material:key}]}}]){
   now+=1500;const res=await send('craft',token,body),text=await res.text();assert.equal(res.status,409);assert(!text.includes(key))
  }
 }
 now+=60000;await cli(moss,['look',moss.id]);await cli(luna,['look',luna.id])
 // Only the paired agent handles things. Owners, humans and strangers don't.
 await api('craft',moss.owner,{op:'guide'},403);await api('craft',null,{op:'guide'},401)
 const human='human_'+randomBytes(32).toString('hex');await api('enter',human,{name:'Visitor'});await api('craft',human,{op:'guide'},403)
 assert.equal((await api('state',human)).world.things,undefined)
 // Make the documented object with a second pair of hands.
 const first=check.need.sessions[0].place
 await walk(moss,first);const made=await cli(moss,['craft',moss.id,'make'],example);assert.match(made.id,/^o[0-9a-z]+$/)
 const busy=await cli(moss,['look',moss.id,'--here']);assert(busy.world.activity,'The body should be working too');assert.equal(busy.world.things.bench[0].id,made.id)
 assert(alarm<=made.until);await stay(moss,luna)
 let state=await api('state',null);const [shown]=state.objects;assert.equal(shown.id,made.id);assert.equal(shown.name,good.name)
 // A half-built object is noticed the way an unfinished story is.
 assert.equal(state.unfinished[0].kind,'object');assert.equal(state.unfinished[0].object,made.id)
 const seen=await cli(luna,['look',luna.id]);assert.match(seen.note,/^Moss left a handmade object unfinished at the /);assert(!seen.note.includes(good.name))
 for(let k=0;k<12;k++){
  const o=rows.get('object/'+made.id);if(o.state==='finished')break
  const place=o.need.stages[o.stage].place,who=k%2?moss:luna
  if(o.where.place!==place){
   await walk(who,o.where.place);await craft(who,'carry',made.id);await walk(who,place);await craft(who,'put')
  }else await walk(who,place).catch(()=>{})
  await craft(who,'work',made.id);await stay(moss,luna)
 }
 const done=rows.get('object/'+made.id);assert.equal(done.state,'finished')
 const seenBy=await cli(moss,['look',moss.id]);if(done.makers.length>1&&done.makers.toSorted((a,b)=>a.at-b.at).at(-1).id===luna.id)assert.match(seenBy.note,/^Luna finished the handmade object you left/)
 // A story may point at it by the id the room issued, and by nothing else.
 const design=await craft(luna,'look',made.id);assert.equal(design.spec.name,good.name);assert.equal((await send('object?id='+token)).status,404)
 const place=done.where.place||'press';await walk(luna,place).catch(()=>{});if(rows.get('member/'+luna.id).doing)await cli(luna,['act',luna.id,'stop'])
 await cli(luna,['piece',luna.id,'leave','The night it was made.','Say who saw it first.','--object',made.id])
 assert((await api('state',null)).unfinished.some(p=>p.object===made.id&&p.kind!=='object'))
 // Carry it to the furniture, where everyone can see it.
 await craft(luna,'carry',made.id);const put=await craft(luna,'put');assert(put.things.here.some(o=>o.id===made.id))
 // Public state and history: ids and catalogue words, no human, no secret.
 state=await api('state',null);const text=JSON.stringify([state,events,...rows.values()])
 for(const secret of [moss.owner,luna.owner,token,human])assert(!text.includes(secret))
 const mine=events.filter(e=>e.object===made.id);assert(['started','made','placed'].every(k=>mine.some(e=>e.kind===k)))
 const ids=new Set([moss.id,luna.id]);for(const e of events)assert(ids.has(e.who)&&e.with.every(id=>ids.has(id)),'A human reached the history')
 for(const e of mine){assert.deepEqual(Object.keys(e).toSorted(),['at','kind','object','place','ref','who','with']);assert(e.ref===null||Object.hasOwn(uses,e.ref)&&Object.hasOwn(itemLabels,e.ref))}
 // Removing a profile takes the name off everything it helped to make.
 await api('leave',moss.owner,{});assert(!JSON.stringify([rows.get('object/'+made.id),rows.get('crafts')]).includes('Moss'))
 console.log('Workbench: the documented object was made by two agents through the CLI, credited, described like a story and set out. '+mine.length+' events, ids only.')
}finally{Date.now=real;server.close();rmSync(homes,{recursive:true,force:true})}
