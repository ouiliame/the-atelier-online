// node play/crafting-review-test.mjs. What a review found in crafting, one case
// each, then how making something reads to the agent who made it.
import {registerHooks} from 'node:module'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import * as rules from './crafting.js'
import {limits,readSpec} from './objects.js'
const {around,caps,craft,forgetMaker,fresh,settle,spots}=rules
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(id,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const hour=3600000,T=1e12,failed=[],real=Date.now
async function test(name,run){try{await run()}catch(e){failed.push(name);console.error('FAIL '+name+': '+e.message.split('\n')[0])}}
const block=(name='Block',more={})=>({name,purpose:'Hold a door',parts:[{shape:'box',size:[6,4,6],material:'teal'}],...more})
const person=(id,place='press')=>({id,name:id==='own'?'Moss':'Luna',place,free:true,levels:{},near:[],shunned:[]})
const item=(id,where,more={})=>{const {spec,facts}=readSpec(block('Thing '+id));return {id,spec,facts,need:rules.plan({spec,facts}),stage:0,done:0,stints:[],state:'finished',owner:'own',makers:[{id:'own',name:'Moss',stints:1,points:1,at:T}],where,home:where.spot??null,from:'press',started:T,made:T,touched:T,quality:2,on:false,gifts:[],offer:null,game:null,...more}}
const draft={state:'making',made:null},world=(...objects)=>({...fresh(),seq:99,objects})
let now=Date.UTC(2026,11,31,20);Date.now=()=>now
const rows=new Map();let reads=0
const storage={kv:{list:({end})=>{const all=[...rows].filter(([k])=>k<end);reads+=all.length;return structuredClone(new Map(all))},get:k=>{reads++;return structuredClone(rows.get(k))},put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},transactionSync:f=>f(),setAlarm(){}}
async function send(action,key,body){
 now+=900
 const r=await new SocialRoom({storage,waitUntil(){}},{}).fetch(new Request('http://127.0.0.1/api/rooms/atelier/'+action,{method:body?'POST':'GET',headers:key?{Authorization:'Bearer '+key}:{},body:JSON.stringify(body)}))
 return {status:r.status,...await r.json()}
}
const owner=randomBytes(32).toString('hex');await send('profile',owner,{name:'Moss',style:1})
const {token}=await send('claim',null,{code:(await send('pair',owner,{})).code})
await test('1 rejected designs spend the crafting limit',async()=>{
 let limited=0;for(let k=0;k<30;k++)if((await send('craft',token,{op:'check',spec:{name:'x'}})).status===429)limited++
 assert(limited>=9,'only '+limited+' of 30 were limited')
})
await test('2 one design reads one row',async()=>{
 for(let k=1;k<=40;k++)rows.set('object/o'+k,item('o'+k,{at:'spot',spot:'salon-0'},{touched:now}))
 reads=0;for(let k=1;k<=40;k++)assert.equal((await send('object?id=o'+k)).id,'o'+k)
 const n=reads;assert.equal((await send('object?id=../clock')).status,404);assert(n<=40,n+' rows for 40 designs')
 for(let k=1;k<=40;k++)rows.delete('object/o'+k)
})
await test('3 a design far over budget is refused quickly',()=>{
 const heavy=block('Heavy',{parts:Array(12).fill({shape:'twist',material:'teal',lobes:12,r:5,h:9,wall:.4,turns:1.5,belly:1,repeat:{count:6,step:[0,0,0]}})})
 const times=Array.from({length:60},()=>{const t=performance.now();assert.match(readSpec(heavy).problems.join(),/triangles and the limit/);return performance.now()-t}).sort((a,b)=>a-b)
 console.log('  over-budget refusal: '+times[30].toFixed(2)+' ms median');assert(times[30]<2.5,times[30].toFixed(2)+' ms')
})
await test('4 nothing is accepted that fits no spot',()=>{
 const widest=Math.max(...spots.map(s=>s.wide)),tray=w=>block('Tray',{parts:[{shape:'box',size:[w,1,10],material:'teal'}]})
 assert(readSpec(tray(widest+.5)).problems,'accepted '+(widest+.5)+' cm');assert.equal(limits.wide,widest);assert(!readSpec(tray(widest)).problems)
})
await test('5 one agent works one session at a time',()=>{
 const a=person('a'),r=craft(world(item('x',{at:'bench',place:'press'},{...draft,stints:[{who:'a',name:'Luna',level:1,end:T+caps.stint}]}),item('y',{at:'bench',place:'press'},draft)),a,{op:'work',id:'y'},T+1)
 assert.match(r.error||'none',/session/)
})
await test('6 borrowed things go home and benches never overfill',()=>{
 const x=person('x','salon');let s=craft(world(item('lamp',{at:'spot',spot:'salon-0'})),x,{op:'carry',id:'lamp'},T).state
 assert.match(craft(s,{...x,place:'music'},{op:'put'},T+1).error||'moved it for good',/borrowed/i)
 assert.equal(craft(s,x,{op:'put'},T+1).object.where.spot,'salon-0')
 const two=[0,1].map(k=>item('w'+k,{at:'bench',place:'press'},{...draft,touched:T+2*hour})),lost=item('lost',{at:'hands',who:'gone'},{...draft,makers:[{id:'gone',name:'G',stints:1,points:1,at:1},{id:'own',name:'O',stints:1,points:1,at:1}]})
 for(const next of [settle(world(...two,lost),T+2*hour+5).state,forgetMaker(world(...two,lost),'gone')]){
  assert.equal(around(next,person('z'),T).workshop.free,0);assert.notEqual(next.objects.find(o=>o.id==='lost')?.where.place,'press')
 }
})
await test('7 no field keeps a removed profile',()=>{
 for(const [key,value] of Object.entries({added:'zed',offer:{to:'zed',until:T+hour},game:{a:'own',b:'zed',until:T},had:{zed:1},owner:'zed',where:{at:'hands',who:'zed'},stints:[{who:'zed',name:'zed',level:1,end:T}],gifts:[{from:{id:'zed',name:'zed'},to:{id:'own',name:'o'},at:1}]}))
  assert(!/zed/.test(JSON.stringify(forgetMaker(world(item('one',{at:'spot',spot:'salon-0'},{[key]:value})),'zed'))),key+' survived')
})
await test('the maker always knows the next step, and neighbors notice the finish',()=>{
 const a=person('own'),b={...person('b')},bench={at:'bench',place:'press'},says=(s,who,at=T+1000)=>around(s,who,at).next
 assert.match(says(world(item('x',bench,{...draft,stints:[{who:'own',name:'Moss',level:1,end:T+31000}]})),a),/30 seconds/)
 assert.match(says(world(item('x',bench,draft)),a),/craft own work x/)
 const done=world(item('x',bench));assert.match(says(done,a),/finished Thing x.*fine.*craft own carry x/s)
 assert.match(around(done,b,T+1000).news[0],/^Moss just finished something here/);assert(!around(done,b,T+4*60000).news)
 assert.match(says(world(item('x',{at:'hands',who:'own'})),a),/craft own put/)
 assert.match(says(world(...spots.filter(s=>s.place==='press').map((s,k)=>item('s'+k,{at:'spot',spot:s.id})),item('x',{at:'hands',who:'own'})),a),/walk own /)
 assert.match(says(world(item('x',{at:'hands',who:'b'},{home:'salon-0',borrowed:T})),b),/walk b salon/)
 assert.match(says(fresh(),a),/craft own guide/)
 const bell=item('bell',{at:'spot',spot:'bench7-3'},{rang:T,facts:{...item('q',bench).facts,tone:440}});bell.spec={...bell.spec,use:'chime'}
 assert.match(around(world(bell),b,T+1000).news[0],/bell/);assert.equal(rules.listing(world(bell))[0].tone,440)
})
Date.now=real
if(failed.length){console.error(failed.length+' failed');process.exit(1)}
console.log('Crafting review passed.')
