// node play/crafting-test.mjs. Making, sharing and letting go, on a paper clock.
import assert from 'node:assert/strict'
import {around,asPieces,built,caps,craft,craftTurn,detail,forgetMaker,fresh,listing,ops,settle,shelf,spots,stock,story,wake,workshops} from './crafting.js'
import {readSpec} from './objects.js'
import {starters} from './starters.js'
import {change,news,takeable,waiting} from './unfinished.js'
const minute=60000,hour=60*minute
let now=1.8e12,state,events=[]
const past=[]
const person=(id,name)=>({id,name,place:'press',free:true,levels:{},near:[],shunned:[]})
const ada=person('a1','Ada'),bo=person('b2','Bo'),cy=person('c3','Cy'),all=[ada,bo,cy]
const at=(place,...people)=>{for(const p of people)p.place=place;for(const p of all)p.near=all.filter(q=>q!==p&&q.place===p.place)}
const reset=()=>{state=fresh();past.push(...events);events=[];for(const p of all)Object.assign(p,{levels:{},free:true,shunned:[]});at('press',...all)}
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze)}return o}
function go(who,op,more={}){
 const before=JSON.stringify(state),r=craft(freeze(state),who,{op,...more},now)
 assert.equal(JSON.stringify(state),before,'The old state changed')
 assert(!r.error,op+': '+r.error+' '+(r.problems||''))
 state=r.state;events.push(...r.events);return r
}
const no=(who,op,more,pattern)=>{const r=craft(state,who,{op,...more},now);assert(r.error&&!r.state,op+' was allowed');assert.match(r.error+(r.problems||''),pattern);return r}
const here=(id,place)=>all.some(p=>p.id===id&&p.place===place)
const wait=ms=>{now+=ms;const r=settle(state,now,here);state=r.state;events.push(...r.events);return r.events}
const only=()=>state.objects[0]
const block=(name='Block',more={})=>({name,purpose:'Hold a door',parts:[{shape:'box',size:[6,4,6],material:'teal'}],...more})

// Alone: a small thing takes a place, supplies and time.
reset()
at('art',ada);no(ada,'make',{spec:block()},/Start at the print bench/);at('press',ada)
no({...ada,free:false},'make',{spec:block()},/Finish what/);no({...ada,place:null},'make',{spec:block()},/Arrive/)
const {id}=go(ada,'make',{spec:block()}).object
assert.equal(shelf(state,now).filament,39);assert.equal(wake(state),now+caps.stint)
assert.deepEqual(built(only()),[]);no(ada,'work',{id},/middle of a session/);no(bo,'work',{id},/Others are finishing/);no(bo,'make',{spec:block('block')},/already has that name/)
wait(caps.stint-1);assert.equal(only().state,'making');assert.deepEqual(wait(1).map(e=>e.kind),['made'])
assert.deepEqual(events.map(e=>[e.kind,e.who,e.with,e.place,e.ref]),[['started','a1',[],'press',id],['made','a1',[],'press',id]])
assert.equal(listing(state)[0].grade,'rough');assert.equal(story(only()),'Made by Ada.')
// Leaving the bench loses the session. The work already done stays.
reset();go(ada,'make',{spec:block()});at('tea',ada);assert.equal(wait(5000).length,0);assert.equal(only().stints.length,0);at('press',ada);wait(hour);assert.equal(only().state,'making')
go(ada,'work',{id:only().id});wait(caps.stint);assert.equal(only().state,'finished')
// Supplies run down for everyone and grow back on the clock.
reset()
const slab=k=>block('Slab '+k,{parts:[{shape:'box',size:[24,7.4,30],material:'teal'}]})
go(ada,'make',{spec:slab(1)});assert.equal(shelf(state,now).filament,6);no(bo,'make',{spec:slab(2)},/shelf has 6 and this needs 34.*Come back in about 140 minutes/)
now+=5*minute-1;assert.equal(shelf(state,now).filament,6);now+=1;assert.equal(shelf(state,now).filament,7);now+=30*hour;assert.equal(shelf(state,now).filament,stock.filament[0])
at('tea',ada);wait(1);at('press',ada);no(ada,'make',{spec:block('Cube',{parts:[{shape:'box',size:[30,30,30],material:'teal'}]})},/unfinished/)
no(bo,'make',{spec:block('Cube',{parts:[{shape:'box',size:[30,30,30],material:'teal'}]})},/full shelf holds 40/)

// Together: three workshops, carried between them, and a second person to finish.
reset();for(const s of starters){const r=craft(state,ada,{op:'check',spec:s},now);assert(!r.error&&!r.ready,s.name+': '+r.error+' '+r.problems)}
const lamp=starters.find(s=>s.name==='Fog lamp');at('art',ada)
const dry=craft(state,ada,{op:'check',spec:lamp},now);assert.equal(dry.need.makers,2);assert.deepEqual(dry.need.stages.map(s=>s.place),['art','table','studio']);assert.equal(dry.state,state)
const l=go(ada,'make',{spec:lamp}).object.id;wait(caps.stint);assert.equal(only().stage,1)
no(ada,'work',{id:l},/Carry it to the long table \(table\)/);go(ada,'carry',{id:l});no(ada,'make',{spec:block()},/already have something unfinished/)
at('table',ada);go(ada,'put');go(ada,'work',{id:l});wait(caps.stint);go(ada,'carry',{id:l});at('studio',ada);go(ada,'put');go(ada,'work',{id:l});wait(caps.stint)
assert(built(only()).length>5&&built(only()).length<=9)
no(ada,'work',{id:l},/second person/);assert.equal(craft(state,{...ada,levels:{focus:4,making:4}},{op:'work',id:l},now).error,undefined,'Someone with two crafts can finish alone')
// It waits in the same list, in the same words, as an unfinished story.
const [piece]=asPieces(state);assert.equal(waiting([piece])[0].object,l);assert.equal(takeable([piece],{id:'b2'},{focus:1})[0].fit,1);assert(!takeable([piece],{id:'a1'}).length)
assert(change([piece],{...bo,kind:'design',place:'studio'},{op:'continue',id:'nope',step:1,text:'x'},now).error)
at('studio',bo);go(bo,'work',{id:l});assert.deepEqual(asPieces(state),[]);wait(caps.stint)
assert.equal(only().state,'finished');assert.equal(only().on,true);assert.equal(events.at(-1).kind,'made');assert.deepEqual(events.at(-1).with,['a1'])
assert.equal(news(asPieces(state),{id:'a1'})[0].name,'Bo');assert.equal(listing(state)[0].grade,'sound');assert.equal(story(only()),'Made by Ada and Bo.')
go(bo,'use',{id:l});assert.equal(only().on,false);assert.equal(events.at(-1).kind,'dimmed')
// Hands, gifts, borrowing and furniture.
go(ada,'carry',{id:l});no(bo,'carry',{id:l},/Someone is carrying/);no(bo,'put',{},/not carrying/)
no(ada,'give',{to:'zz'},/standing with you/);no(ada,'give',{to:'c3'},/standing with you/);go(ada,'give',{to:'b2'});no(cy,'accept',{id:l},/offering/)
bo.shunned=['a1'];no(bo,'accept',{id:l},/available/);bo.shunned=[];go(bo,'accept',{id:l});assert.equal(only().owner,'b2');assert.match(story(only()),/Given to Bo by Ada\.$/);assert.equal(events.at(-1).kind,'gave')
no(bo,'put',{spot:'tea-0'},/taken or too small/);no(bo,'put',{spot:'../x'},/taken or too small/);go(bo,'put');const home=only().where.spot;assert.equal(spots.find(s=>s.id===home).place,'studio')
at('studio',cy);go(cy,'carry',{id:l});assert.equal(events.at(-1).kind,'borrowed');no(cy,'give',{to:'a1'},/only borrowed/);at('music',cy)
wait(caps.borrow);assert.deepEqual(only().where,{at:'spot',spot:home});assert.equal(events.at(-1).kind,'returned')
no(cy,'scrap',{id:l},/It is at the studio/);at('studio',cy);no(cy,'scrap',{id:l},/owner/)

// Someone else may design the next part. They follow the same rules.
reset();go(ada,'make',{spec:block()});no(bo,'add',{id:only().id,part:{shape:'sphere',r:1,material:'teal',at:[0,5,0]}},/current session/)
at('tea',ada);wait(1);at('press',ada);no(ada,'add',{id:only().id,part:{}},/someone else/);no(bo,'add',{id:only().id,part:{shape:'sphere',r:1,material:'teal',at:[0,9,0]}},/floats/)
go(bo,'add',{id:only().id,part:{shape:'sphere',r:1,material:'amber',at:[0,4.8,0]}});assert.equal(only().spec.parts.length,2);no(bo,'add',{id:only().id,part:{}},/someone else/)
go(ada,'add',{id:only().id,part:{shape:'cylinder',r:.3,h:3,material:'brass',at:[0,5.6,0]}});assert.deepEqual(only().need.stages.map(s=>s.place),['press','studio'])
no(cy,'add',{id:only().id,part:{shape:'box',size:[2,2,2],at:[0,8,0],material:'gold'}},/one of oak/)

// Food is shared, then gone. Games need two. A pin can be worn.
reset();for(const p of all)p.levels={care:5,making:5}
const cake={name:'Cake',purpose:'Share it',use:'eat',parts:[{shape:'cylinder',r:8,h:6,material:'crust'}]}
at('kitchen',...all);go(ada,'make',{spec:cake});no(bo,'use',{id:only().id},/finished yet/);wait(caps.stint);const slices=only().portions;assert(slices>=2)
assert.equal(go(bo,'use',{id:only().id}).effect,'snack');go(bo,'use',{id:only().id});no(bo,'use',{id:only().id},/Leave some/);assert.equal(only().portions,slices-2)
wait(6*hour);assert.equal(state.objects.length,0);assert.equal(state.archive[0].reason,'gone stale')
const nim={name:'Nim',purpose:'Take the last one',use:'play',parts:[{shape:'box',size:[12,1,8],material:'teal'},{shape:'cylinder',r:.8,h:1,material:'ivory',at:[-3,1,0],repeat:{count:3,step:[3,0,0]}}]}
at('press',...all);go(ada,'make',{spec:nim});wait(caps.stint);const g=only().id
go(ada,'use',{id:g});assert.equal(only().game.b,undefined);go(bo,'use',{id:g});no(cy,'use',{id:g},/under way/);wait(caps.game)
assert.equal(events.at(-1).kind,'played');assert.deepEqual([events.at(-1).who,...events.at(-1).with].toSorted(),['a1','b2'])
go(ada,'use',{id:g});at('tea',ada);wait(1000);assert.equal(only().game,null);at('press',ada)
const pin={name:'Pin',purpose:'Wear it',use:'wear',parts:[{shape:'cylinder',r:2,h:.6,material:'teal'}]}
go(bo,'make',{spec:pin});wait(caps.stint);const w=state.objects[1].id;no(ada,'use',{id:w},/Only its owner/);go(bo,'use',{id:w});assert.deepEqual(state.objects[1].where,{at:'worn',who:'b2'});at('tea',bo);go(bo,'use',{id:w});assert.equal(state.objects[1].where.at,'hands')

// Nothing fills the room. Old things move to a bounded archive.
wait(8*24*hour);assert.equal(state.objects.length,0)
for(let k=0;k<120;k++){at('press',ada);go(ada,'make',{spec:block('Block '+k)});wait(caps.stint);go(ada,'carry',{id:state.objects.at(-1).id});let done=false
 for(const place of new Set(spots.map(s=>s.place))){at(place,ada);const r=craft(state,ada,{op:'put'},now);if(!r.error){state=r.state;done=true;break}}
 if(!done)go(ada,'scrap',{id:state.objects.at(-1).id});wait(2*hour)
 assert(state.objects.length<=caps.objects&&state.objects.reduce((n,o)=>n+o.facts.tris,0)<=caps.tris&&state.archive.length<=caps.archive)
 const taken=state.objects.filter(o=>o.where.at==='spot').map(o=>o.where.spot);assert.equal(new Set(taken).size,taken.length)
}
assert(state.objects.length>=spots.length-1);assert(JSON.stringify(state).length<200000)
// Forgetting someone removes their name and keeps what they shared.
reset();at('art',ada);go(ada,'make',{spec:lamp});wait(caps.stint);const kept=structuredClone(state);kept.objects[0].makers.push({id:'b2',name:'Bo',stints:1,points:1,at:now})
assert.equal(forgetMaker(state,'a1').objects.length,0);const after=forgetMaker(kept,'a1');assert.equal(after.objects[0].owner,'b2');assert(!JSON.stringify(after).includes('Ada')&&!JSON.stringify(after).includes('a1"'))
assert.equal(forgetMaker(kept,'zz'),kept)

// Hostile bodies are refused in words. Events hold ids and catalogue words.
reset();go(ada,'make',{spec:block()})
for(const op of [...ops,'nope','__proto__','constructor',null,{},1])for(const v of [undefined,null,'__proto__','o1',{},[],1e9,'x'.repeat(9000)]){
 const r=craft(state,ada,{op,id:v,to:v,spot:v,spec:v,part:v},now);assert(r.error?typeof r.error==='string'&&r.error.length<400:r.state)
}
for(const body of [null,undefined,'make',[],7])assert(craft(state,ada,body,now).error)
past.push(...events)
const kinds=new Set(past.map(e=>e.kind))
for(const e of past){
 assert.deepEqual(Object.keys(e).toSorted(),['at','kind','place','ref','who','with'])
 assert(/^[a-z]+$/.test(e.kind)&&/^o[0-9a-z]+$/.test(e.ref)&&(e.place===null||spots.some(s=>s.place===e.place)||workshops[e.place]))
 assert([e.who,...e.with].every(id=>all.some(p=>p.id===id)))
}
assert.equal(detail(state,'__proto__'),null);assert.equal(detail(state,'nope'),null)

// Residents finish what they start, with the same actions and nothing more.
reset();now=1.8e12;const crew=[{...person('r1','Ro')},{...person('r2','Su')}];let turns=0
for(const p of crew)p.place='art'
const lives=id=>crew.find(p=>p.id===id)
for(let k=0;k<900;k++){
 const r=settle(state,now,(id,place)=>lives(id)?.place===place);state=r.state
 for(const [i,p] of crew.entries()){
  p.near=crew.filter(q=>q!==p&&q.place===p.place)
  const busy=state.objects.some(o=>o.stints.some(t=>t.who===p.id))
  const turn=craftTurn(state,{...p,free:!busy,friends:crew.map(q=>q.id),ready:true,helps:true,evening:true,hungry:false,roll:k*7+i},now,starters)
  if(!turn){if(!busy)p.place=['art','press','kitchen','studio','table','music','tea'][(k+i*3)%7];continue}
  turns++
  if(turn.action==='walk')p.place=turn.place
  if(turn.action==='craft'){const q=craft(state,p,turn.body,now);assert(!q.error,turn.body.op+': '+q.error);state=q.state}
 }
 now+=20000
}
const finished=state.objects.filter(o=>o.state==='finished').length+state.archive.length
assert(finished>=8,'Residents finished only '+finished)
assert(around(state,crew[0],now).supplies.timber<=stock.timber[0])
console.log('Crafting: '+kinds.size+' kinds of event, 120 objects through '+spots.length+' spots, two residents finished '+finished+' things in five hours over '+turns+' turns.')
