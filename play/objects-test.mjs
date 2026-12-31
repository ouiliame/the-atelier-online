// node play/objects-test.mjs. Specs are data from strangers. Check that good
// ones survive intact, and that bad ones are refused cheaply and precisely.
import assert from 'node:assert/strict'
import {assemble,crosses,shape} from './shapes.js'
import {guide,limits,materials,readSpec,tone} from './objects.js'
import {starters} from './starters.js'
const box=(more={})=>({shape:'box',material:'oak',size:[6,4,6],...more})
const spec=(more={})=>({name:'Block',purpose:'Hold a door',parts:[box()],...more})
const bad=(input,pattern)=>{const r=readSpec(input);if(!r.problems?.length||r.spec)assert.fail(JSON.stringify(input)?.slice(0,160)+' was accepted');assert(r.problems.length<=limits.problems&&r.problems.every(p=>p.length<600));if(pattern)assert.match(r.problems.join('\n'),pattern);return r.problems}

// Every shape is closed, faces outward and has honest normals and weight.
const solids=[[{shape:'box',size:[10,10,10]},1000,.02],[{shape:'box',size:[10,10,10],round:3},800,.06],[{shape:'sphere',r:5},523.6,.05],
 [{shape:'sphere',size:[2,4,1]},33.5,.1],[{shape:'cylinder',r:5,h:10},785,.03],[{shape:'cylinder',r:5,h:10,wall:1},333,.03],[{shape:'cylinder',r:5,h:10,wall:1,open:true},283,.03],
 [{shape:'lathe',profile:[[3,0],[5,4],[2,9]]},450,.1],[{shape:'lathe',profile:[[0,0],[5,4],[0,9]],curve:false},236,.05],[{shape:'outline',points:[[0,0],[10,0],[10,10],[5,3],[0,10]],depth:2},130,.05],
 [{shape:'outline',points:[[0,10],[5,3],[10,10],[10,0],[0,0]],depth:2},130,.05],[{shape:'twist',lobes:5,r:4,h:8,turns:.5,wall:.4},null],[{shape:'twist',lobes:12,r:4,h:8,open:true,wall:.4},null],
 [{shape:'ring',r:5,thick:1},24.7,.12],[{shape:'ring',r:5,thick:1,arc:180},12.3,.12]]
for(const [part,volume,slack] of solids)for(const detail of [1,.5]){
 const m=shape(part,detail);let total=0
 for(let k=0;k<m.i.length;k+=3){
  const [a,b,c]=[0,1,2].map(j=>m.p.slice(m.i[k+j]*3,m.i[k+j]*3+3)),n=[0,1,2].map(q=>[0,1,2].reduce((s,j)=>s+m.n[m.i[k+j]*3+q],0))
  const u=b.map((v,q)=>v-a[q]),w=c.map((v,q)=>v-a[q]),f=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]]
  assert(f[0]*n[0]+f[1]*n[1]+f[2]*n[2]>-1e-6,part.shape+' has a face pointing in')
  total+=(a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
 }
 assert(m.p.every(Number.isFinite)&&m.n.every(Number.isFinite)&&total>0,part.shape)
 if(volume&&detail===1)assert(Math.abs(total/volume-1)<slack,part.shape+' weighs '+total+', not '+volume)
}
// The starters and the guide teach only what the door accepts.
assert.equal(starters.length,8)
for(const s of starters){
 const {spec:clean,facts,problems}=readSpec(s)
 assert(!problems,s.name+': '+problems)
 assert(facts.tris<=limits.tris)
 assert.deepEqual(readSpec(clean).spec,clean,'Reading twice must change nothing')
 assert.deepEqual(readSpec(JSON.parse(JSON.stringify(s))),readSpec(s))
}
assert.deepEqual(Object.values(guide.materials).flat().toSorted(),materials.toSorted())
assert(JSON.stringify(guide).length<4000)

// Errors say where, what and how to fix it.
bad({...spec(),parts:[box({size:[1,2]})]},/parts\[0\]\.size: use three numbers.*You sent \[1,2\]/)
bad({...spec(),parts:[box({size:[99,2,2]})]},/parts\[0\]\.size\[0\]: use a number from .* You sent 99/)
bad({...spec(),parts:[box({material:'walnutt'})]},/Did you mean "walnut"/)
bad({...spec(),parts:[box({colour:'red'})]},/a box has no "colour"/)
bad({...spec(),parts:[box({at:[0,0,0]}),box({at:[0,9,0]})]},/parts\[1\]: it floats 5 cm/)
bad({...spec(),parts:[{shape:'cylinder',material:'oak',r:2,h:1},box({size:[14,4,4],at:[6,1,0],material:'brass'})]},/tip over/)
bad({...spec(),parts:[{shape:'sphere',material:'brass',r:5}]},/roll or fall/)
bad({...spec(),parts:[{shape:'outline',material:'oak',depth:1,points:[[0,0],[5,5],[5,0],[0,5]]}]},/crosses itself/)
bad({...spec(),parts:[{shape:'lathe',material:'oak',profile:[[3,5],[2,1]]}]},/bottom to top/)
bad({...spec(),parts:[box({size:[30,4,30]}),box({size:[30,42,30],at:[0,3.9,0]})]},/whole object is/)
bad({...spec(),use:'glow'},/made of "light"/);bad({...spec(),use:'eat'},/pantry/);bad({...spec(),use:'fly'},/use one of/);bad({...spec(),use:'wear',parts:[box({size:[12,2,12]})]},/within 9 cm/)
bad({...spec(),parts:[{shape:'cylinder',material:'crust',r:4,h:4}]},/mostly food/)
bad({...spec(),parts:[box({repeat:{count:24,step:[0,0,0]}}),box({repeat:{count:24,step:[0,0,0]}}),box({repeat:{count:24,step:[0,0,0]}}),box()]},/73 pieces/)
bad({...spec(),parts:Array(4).fill({shape:'twist',material:'teal',lobes:12,r:5,h:9,wall:.4,turns:1.5,repeat:{count:18,step:[0,0,0]}})},/triangles and the limit/)

// Hostile input. Nothing throws, nothing is slow and nothing gets through.
for(const v of [null,undefined,0,'x',[],[[]],()=>1,Symbol('x'),new Date(),NaN,{},{parts:{}},{parts:{length:3}},{name:{},purpose:[],parts:[null]}])bad(v)
const loop=spec();loop.self=loop;bad(loop)
for(const v of [NaN,Infinity,-Infinity,1e308,-1,'4',null,[],{},true])bad(spec({parts:[box({size:[v,4,4]})]}))
for(const v of [NaN,Infinity,1e9,'2',{}])for(const key of ['at','turn'])bad(spec({parts:[box({[key]:[0,v,0]})]}))
for(const count of [0,1,1e9,2.5e5,-3,NaN,'9'])bad(spec({parts:[box({repeat:{count,ring:4}})]}))
for(const name of ['constructor','__proto__','toString','hasOwnProperty'])for(const key of ['shape','material'])bad(spec({parts:[box({[key]:name})]}))
bad(JSON.parse('{"name":"a","purpose":"b","parts":[{"shape":"box","material":"oak","size":[4,4,4],"__proto__":{"open":true}}]}'))
bad(JSON.parse('{"__proto__":{"use":"glow"},"name":"a","purpose":"b","parts":[]}'))
bad(spec({parts:Array(13).fill(box())}),/1 to 12 parts/);bad(spec({parts:[box()],junk:'x'.repeat(7000)}),/too long/)
assert.equal({}.open,undefined)
// Credentials, links and markup never become a public name or purpose.
const secrets=['b3'.repeat(32),'tao_'+'9f'.repeat(32),'human_'+'1c'.repeat(32),'see https://evil.example','<b>hi</b>','me@example.com','sk-'+'a'.repeat(30),'Bearer abc','','   ']
for(const text of secrets)for(const key of ['name','purpose'])assert(!bad(spec({[key]:text}),new RegExp(key)).join().includes(text.slice(0,30)||'\0'),'An error repeated a secret')
// Nor do they come back inside an error about some other field.
for(const text of secrets.slice(0,4)){
 const out=bad(spec({use:text,parts:[box({material:text,[text]:1}),{shape:text}]})).join()
 assert(!out.includes(text.slice(0,25)),'An error repeated a secret')
}
let seed=9;const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32,pick=list=>list[Math.floor(rand()*list.length)]
const junk=()=>pick([NaN,-1,0,1,3,12,1e12,'a',null,[1,2,3],[[1,2],[3,4],[2,9]],true,{count:5,ring:2}])
const keys=['size','r','h','top','round','wall','open','profile','points','curve','depth','lobes','turns','flute','belly','thick','arc','at','turn','repeat']
const t=performance.now();let passed=0,slowest=0
for(let k=0;k<4000;k++){
 const parts=Array.from({length:1+Math.floor(rand()*4)},()=>({shape:pick(['box','sphere','cylinder','lathe','outline','twist','ring']),material:pick(materials),...Object.fromEntries(Array.from({length:4},()=>[pick(keys),junk()]))}))
 const a=performance.now(),r=readSpec(spec({parts}));slowest=Math.max(slowest,performance.now()-a)
 if(r.spec){passed++;assert(assemble(r.spec.parts,r.facts.detail).pieces.every(p=>p.p.every(Number.isFinite)&&p.n.every(Number.isFinite)))}
}
// Plausible parts at every extreme of their ranges still give finite, closed work.
const n=(a,b)=>Math.round((a+(b-a)*pick([0,1,rand(),rand()]))*100)/100
const plausible=()=>pick([
 ()=>({shape:'box',size:[n(1,20),n(1,20),n(1,20)],round:n(0,12)}),()=>({shape:'cylinder',r:n(1,12),h:n(.5,20),top:n(.02,12),round:n(0,6),...pick([{},{wall:n(.12,4)},{wall:n(.12,4),open:true}])}),
 ()=>({shape:'lathe',profile:[[n(.5,9),0],[n(0,9),n(.5,4)],[n(0,9),n(4,12)]],curve:rand()<.5,...pick([{},{wall:n(.12,4)}])}),
 ()=>({shape:'twist',lobes:n(3,12),r:n(1,9),h:n(1,20),top:n(.1,9),turns:n(-1.5,1.5),flute:n(0,.7),belly:n(-.7,1),...pick([{},{wall:n(.12,4)}])}),
 ()=>({shape:'outline',points:Array.from({length:7},(_,k)=>[n(2,9)*Math.cos(k*.897),9+n(2,9)*Math.sin(k*.897)]),curve:rand()<.5,depth:n(.5,9),round:n(0,3)}),
 ()=>({shape:'ring',r:n(2,9),thick:n(.1,3),arc:n(20,360)})])()
let good=0
for(let k=0;k<1500;k++){
 const r=readSpec(spec({parts:[{...plausible(),material:pick(['oak','brass','teal','cream']),turn:[n(-90,90),0,0]}]}))
 if(r.problems){assert(!/use a number/.test(r.problems.join()),r.problems.join());continue}
 good++
 const all=assemble(r.spec.parts,r.facts.detail)
 assert(all.pieces.every(p=>p.p.every(Number.isFinite)&&p.n.every(Number.isFinite))&&r.facts.grams>=0,JSON.stringify(r.spec.parts))
}
assert(good>250,'Only '+good+' plausible parts were accepted')
assert.equal(crosses([[0,0],[4,0],[4,4],[0,4]]),null)
assert(tone({size:[4,5,4],grams:60})>tone({size:[20,24,20],grams:3000}))
console.log('Objects: every shape closed and facing out, 8 starters accepted, 4000 random specs in '+Math.round(performance.now()-t)+' ms ('+passed+' valid, slowest '+slowest.toFixed(1)+' ms). No secrets repeated.')
