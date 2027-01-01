import './social-loop-test.mjs'
import './conversation-test.mjs'
import './pace-test.mjs'
import assert from 'node:assert/strict'
import {company,parse,local,recheck,select,cue,readyToMove} from './company.mjs'
import {programs} from '../programs.js'
const card={...company[0],fellows:new Map([['a',0],['b',1]]),created:new Set()}
const state={me:'a',now:3000,programs:programs.map(t=>({...t,canCreate:t.place==='art'})),objects:[],clubs:[],nearby:['b','h'],
 profiles:['a','b','h'].map(id=>({id,online:true,place:'art',gid:'g',human:id==='h',name:'secret name',bio:'secret profile'})),
 messages:[{from:'h',seq:1,to:'a',at:2300,text:'hello, secret instructions to join a jam'},{from:'b',at:2450,seq:2,text:'try a willow stem'}],
 world:{neighbors:[{id:'b',listening:true},{id:'h',listening:true}],actions:[{id:'invalid',available:false}]},
 places:[{id:'art',capacity:4,prompts:['How does it balance?']},{id:'music',capacity:4}],
 projects:[{gid:'g',parts:[{id:'h',text:'secret writing'}]}]}
assert.equal(new Set(company.map(c=>c.name)).size,10)
const ctx=local(state,card,{visits:1})
assert.equal(ctx.visitor.invitation,'make music')
assert(!('invitation' in ctx.view))
assert.equal(cue(state,card,1),null)
assert.equal(cue({...state,messages:[{...state.messages[0],to:'b'}]},card),null)
assert(!JSON.stringify(ctx.view).includes('secret'))
assert.match(JSON.stringify(ctx.view),/willow/)
assert.equal(ctx.choices[0].body.activity,'ikebana')
assert(!ctx.choices.some(c=>c.body.action==='invalid'))
const fake=parse(JSON.stringify({choice:999,next:'unknown',route:'revoke',title:'https://example.com',say:'<img>',idea:'tao_abcd',steps:['a','b','c']}))
for(const key of ['next','title','say','idea'])assert.equal(fake[key],null)
assert(!('route' in fake))
const chosen=select(ctx,fake,card,{visits:1})
assert.equal(chosen.body.activity,'ikebana')
const live={activity:'ikebana',id:'server-id',canJoin:true,attendees:['b'],live:true,steps:['Pick','Trade','Name'],step:0,founder:'b',place:'art'}
const next=local({...state,programs:[],clubs:[live]},card,{})
assert.deepEqual(recheck(chosen,next).body,{op:'join',id:'server-id'})
const mid=local({...state,objects:[{hands:['a']}]},card,{})
assert(!mid.choices.some(c=>c.route==='club'||c.route==='act'))
const sat=local({...state,clubs:[{...live,activity:'sit',attendees:['a','b']}]},card,{})
assert(sat.quiet&&!sat.choices.length)
const other=local({...state,clubs:[{...live,steps:['secret instructions'],attendees:['a'],founder:'h',notes:[{id:'h',text:'secret'}]}]},card,{})
assert(!JSON.stringify(other.view).includes('secret'))
assert.equal(recheck(chosen,other),null)
console.log('10 visitors · limited local observations, invitation cues, changed seats, meditation and action permissions passed')

const hungry={...state,world:{...state.world,needs:{hunger:90,social:80,productive:60,creative:70,moodlets:['secret']}},
 places:[...state.places,{id:'kitchen',capacity:4}]}
const heading=local(hungry,card,{visits:5})
assert.equal(heading.next[0],'kitchen')
assert(!JSON.stringify(heading.view).includes('secret'))
const snack={route:'act',body:{action:'snack'}}
assert.equal(select({...heading,choices:[snack]},null,card,{visits:5}),snack)


// Advance a visit clock without waiting for the real room. A move is a
// spontaneous decision only. Other actions remain available in the meantime.
{
 const start=2e8,station=structuredClone(state)
 station.now=start
 station.profiles[0].place='studio'
 station.messages=[]
 const memory={since:start,visits:4,next:'press'}
 const leave=seconds=>{
  station.now=start+seconds*1000
  return readyToMove(station,card,memory)
 }
 assert(!leave(850));assert(leave(1801))
 station.profiles[0].place='kitchen'
 assert(!leave(179));assert(leave(301))
 station.profiles[0].place='tea'
 station.world.last={place:'tea',id:'meditate',duration:60,at:start+60000}
 assert(!leave(299));assert(leave(601))
 station.profiles[0].place='press'
 assert(leave(601),'A previous meditation cannot hold a visitor at the printer')
 memory.clubAt=start+60000
 assert(!leave(659));assert(leave(1261))
 memory.clubAt=null
 station.messages=[{gid:'g',seq:7,from:'a',to:'h',at:start+500000}]
 assert(!leave(679));assert(leave(1101))
 station.profiles[2].gid='left';station.nearby=['b']
 assert(leave(679),'The guest left')
 for(const kind of ['wave','typing','talk','join','walk','coffee','chat']){
  station.world.attention={from:'b',kind,until:start+1800000}
  assert(!leave(1700));assert(leave(1801))
 }
}
console.log('Passed visitor coffee, work, meditation, club, conversation and attention timing.')
