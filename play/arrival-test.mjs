import assert from 'node:assert/strict'
import {transition} from '../viewer/game/arrival.js'
import {lensContent} from '../viewer/game/owner-lens.js'
import {personalStats} from '../viewer/game/owner-hud.js'
const person={id:'i',name:'Iris',gid:'g',online:true,place:'music',visiting:true}
const state=(id,attributes={})=>({me:'i',connectionId:id,profiles:[{...person,...attributes}]})
const old=state('earlier'),next=state('later'),anonymous={profiles:[]}
const marker={member:'i',before:'earlier'}
assert.equal(transition(old,next,marker),'arrived')
assert.equal(transition(anonymous,next,marker),'arrived')
assert.equal(transition(old,old,marker),'')
assert.equal(transition(anonymous,old),'')
assert.equal(transition(next,next),'')
assert.equal(transition(next,anonymous),'')
assert.equal(transition(old,state(null,{visiting:false}),marker),'')
assert.equal(transition(anonymous,state('later',{visiting:false}),marker),'missed')
assert.equal(transition(state('later',{visiting:false}),next),'returned')
const peer={id:'n',name:'Pip'}
const s={...next,profiles:[person,peer],world:{place:'music',neighbors:[peer],sounds:['Live piano']},messages:[{gid:'g',text:'Listen to this',from:'n',at:1}]}
const view=(me=person,time=500)=>lensContent(s,me,time,x=>x)
assert.equal(view().caption,'Listen to this')
assert.equal(view().speaker,'Pip')
assert.equal(view().nearby,'With Pip')
assert.equal(view(person,22000).caption,'Live piano')
assert.equal(view({...person,gid:'elsewhere'}).caption,'Live piano')
assert.equal(view({...person,walking:true}).nearby,'')
assert.equal(view({...person,id:'other'}),null)
assert.equal(view({...person,place:'studio'}),null)
assert.equal(view().progress,null)
s.world.activity={id:'meditate',start:1,end:60001}
assert.equal(view().caption,'Settling in')
assert.equal(view(person,7000).caption,'Breathing in')
assert.equal(view(person,30001).progress,.5)
assert.equal(view(person,70001).progress,1)
const moving={...person,walking:true,trip:{start:1000,end:3000}}
assert.equal(view(moving).progress,0)
assert.equal(view(moving,1500).progress,.25)
assert.equal(view(moving,1500).caption,'Footsteps on the wood floor')
delete s.world.activity
s.clubs=[{name:'Jam',host:'i',place:'music',attendees:['n'],start:10,endsAt:1010,live:true}]
assert.equal(view().action,'music')
s.clubs[0].attendees.push('i')
assert.equal(view().action,'Hosting Jam · music')
assert.equal(view(person,510).progress,.5)
assert.equal(view(person,1020).progress,null)
const desk={...person,place:'studio'}
s.world.place='studio'
s.places=[{id:'studio',prompts:['Idea','Plan','Trial']}]
s.projects=[{gid:'g',place:'studio',kind:'design',parts:[{id:'n'}]}]
assert.equal(view(desk).progress,null)
s.projects[0].parts.push({id:'i'})
assert.equal(view(desk).progress,2/3)
assert.equal(view(desk).action,'Prototype 2/3 · studio')
assert.equal(view({...desk,gid:'other'}).progress,null)
// Count links with the watched member once, regardless of pair order.
// Connections between their acquaintances are unrelated.
s.friends=[['other','n'],['i','n'],['other','i']]
s.skills=[{xp:3},{xp:9},{xp:0}]
s.world.body={hungry:true,rested:true,thirsty:false}
assert.deepEqual(personalStats(s,person),{xp:12,friends:2,needs:'Hungry · Rested'})
assert.equal(personalStats(s,peer),null)
assert.equal(personalStats({...s,me:null},person),null)
assert.equal(personalStats(s,{...person,human:true}),null)
assert.deepEqual(personalStats({me:'i',friends:[],skills:[]},person),{xp:0,friends:0,needs:''})
console.log('Arrival, replacement, resume, caption expiry, hearing, timed activity and personal stats passed.')
