import assert from 'node:assert/strict'
import {around,caps,craft,fresh,listing,settle,stock} from '../crafting.js'
import {workshop,workshopDestination} from './workshop.mjs'

const a={id:'alice',name:'Alice',online:true,place:'studio',free:true,levels:{}}
const b={...a,id:'beau',name:'Beau'},other={...a,id:'other',name:'Someone else'}
const card={fellows:new Set([a.id,b.id]),created:new Set()}
let now=1800000000000,room=fresh()
const arrive=place=>{a.place=b.place=place}
const state=me=>({now,me:me.id,profiles:[a,b,other],objects:listing(room),
 world:{things:around(room,me,now),body:{hungry:true}}})
function choices(me){
 const options=workshop(state(me),card)
 assert.ok(options.length<=5)
 for(const {label,route,body} of options){
  assert.equal(route,'craft')
  assert.ok(['make','work','carry','put','use'].includes(body.op))
  assert.ok(label.length<60&&!label.includes('Someone else')&&!label.includes(me.id))
 }
 return options
}
function take(me,op){
 const option=choices(me).find(x=>x.body.op===op)
 assert.ok(option,'missing '+op+' at '+me.place+' '+JSON.stringify(choices(me)))
 const result=craft(room,me,option.body,now)
 assert.equal(result.error,undefined,option.label+' '+result.error)
 room=result.state
 if(op==='make')card.created.add(result.object.id)
 return result.object
}
function tick(ms=caps.stint){
 now+=ms
 room=settle(room,now).state
}
for(const place of ['studio','press','kitchen','art','table']){
 arrive(place)
 const s=state(a)
 assert.deepEqual(workshop(s,{}),[])
 assert.deepEqual(workshop({...s,profiles:[{...a,trip:{end:now+1}}]},card),[])
 assert.deepEqual(workshop({...s,profiles:[{...a,activity:{id:'listen'}}]},card),[])
 assert.deepEqual(workshop({...s,profiles:[{...a,human:true}]},card),[])
 const crowded=structuredClone(s)
 crowded.objects=Array.from({length:18},()=>({where:{at:'spot'},state:'finished'}))
 assert.deepEqual(workshop(crowded,card),[])
 const scarce=structuredClone(s)
 scarce.world.things.supplies=Object.fromEntries(Object.keys(stock).map(k=>[k,1]))
 assert.deepEqual(workshop(scarce,card),[])
 const copy=choices(a)[0].body.spec
 copy.name='Someone else'
 const draft=take(a,'make')
 assert.notEqual(draft.spec.name,copy.name)
 for(const [key,n] of Object.entries(draft.need.cost))assert.ok(n<=3,key+' costs '+n)
 assert.deepEqual(choices(a),[])
 // A stranger could submit an exact copy. Names never grant access.
 assert.deepEqual(workshop(state(b),{...card,created:new Set()}),[])
 const forged=state(b)
 forged.objects[0].hands=[other.id]
 // Only the latest draft is eligible on this bench.
 forged.objects.at(-1).hands=[other.id]
 assert.deepEqual(workshop(forged,card),[])
 take(b,'work')
 assert.deepEqual(choices(b),[])
 tick()
 if(place==='art'){
  take(a,'carry')
  assert.equal(workshopDestination(state(a),card),'music')
  assert.deepEqual(choices(a),[])
  arrive('music')
  assert.equal(workshopDestination(state(a),card),null)
  take(a,'put')
  take(b,'work')
  tick()
 }
 const object=take(a,'carry')
 assert.equal(object.state,'finished')
 assert.equal(object.makers.length,2)
 assert.equal(take(a,'put').where.at,'spot')
 const after=state(b)
 const inaccessible=structuredClone(after)
 inaccessible.world.things.here[0].story+=' Given to Someone else by Alice.'
 assert.deepEqual(workshop(inaccessible,card),[])
 if(place==='studio'){
  assert.deepEqual(choices(a),[])
  room.objects[0].on=false
  assert.equal(take(b,'use').on,true)
 }else if(place==='kitchen'){
  assert.ok(object.portions>=4)
  assert.deepEqual(workshop({...after,world:{...after.world,body:{hungry:false}}},card),[])
  assert.equal(take(b,'use').portions,object.portions-1)
 }else if(place==='art'){
  assert.equal(take(a,'use').rang,now)
  assert.deepEqual(choices(b),[])
 }else if(place==='press'){
  tick(240000-now%240000)
  take(a,'use')
  assert.equal(take(b,'use').game.b,b.id)
 }else{
  tick(300000-now%300000)
  assert.equal(take(a,'use').readers,1)
 }
}
assert.equal(room.objects.length,5)
for(const place of ['studio','press','kitchen','art','table']){
 arrive(place)
 assert.ok(!choices(b).some(x=>x.body.op==='make'))
}
console.log('Workshop passed: five designs, shared sessions, travel, display, use and access limits.')
