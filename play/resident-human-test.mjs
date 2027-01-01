// Exercise the scheduled turn and the normal decision path on the real floor.
import assert from 'node:assert/strict'
import {decide,humanResponder,humanReply} from './resident-life.js'
import {places,planTrip} from '../viewer/game/town.js'

const now=Date.UTC(2026,11,31,20),due=now+4000
function room(place='table',text='Hi!'){
 const people=['a','b','visitor'].map((id,slot)=>({
  id,place,slot,name:'PRIVATE',gid:'near',joined:0,interests:[],links:[],
  ...(slot===2?{human:true}:{resident:{since:now,arrived:now,step:0,routine:'social'}})
 }))
 const [a,b,h]=people
 const m={seq:1,gid:'near',at:now,text,from:h.id,to:null}
 const s={profiles:people,groups:[{gid:'near',place,members:people.map(p=>p.id)}],messages:[m],plans:[],projects:[]}
 return {s,a,b,h,m}
}
for(const place of places.filter(site=>site.id!=='entry')){
 const {s,a,b,h,m}=room(place.id)
 const original=structuredClone(s)
 const q=humanResponder(s,m,now)
 assert(q)
 assert.deepEqual(humanReply(s,q,now),{action:'wait',delay:4000})
 const turns=[a,b].map(p=>decide(s,p,due)).filter(t=>t.action==='say')
 assert.equal(turns.length,1)
 assert.deepEqual(turns[0],humanReply(s,q,due))
 assert.equal(turns[0].to,h.id)
 assert.match(turns[0].text,/^Hi! /)
 assert.doesNotMatch(turns[0].text,/PRIVATE/)
 assert.deepEqual(original,s)
 s.messages.push({seq:2,gid:m.gid,from:q.id,at:due,to:h.id,text:turns[0].text})
 assert.equal(humanResponder(s,m,due),undefined)
 for(const p of [a,b]){
  assert.equal(humanReply(s,p,due+5000),undefined)
  assert.notEqual(decide(s,p,due+29000).action,'say','No pile-on after the answer')
 }
}
{
 const {s,a,b,h,m}=room('press','What are you working on?')
 m.to=b.id
 assert.equal(humanResponder(s,m,now),b)
 assert.equal(humanReply(s,a,due),undefined)
 assert.match(humanReply(s,b,due).text,/print/)
 s.projects.push({gid:m.gid,parts:[{text:'PRIVATE'}]})
 const turn=humanReply(s,b,due)
 assert.match(turn.text,/material/)
 assert.doesNotMatch(turn.text,/PRIVATE/)
 h.doing={id:'print',end:now+45000}
 assert.match(humanReply(s,b,due).text,/printing/)
 m.text='thank you'
 assert.match(humanReply(s,b,due).text,/welcome/)
 m.text='PRIVATE'
 delete h.doing
 s.messages.push({...m,seq:2,text:'PRIVATE',gid:'elsewhere'})
 assert.deepEqual(humanReply(s,b,due),turn)
 s.messages.push({...m,seq:3,to:a.id})
 assert.equal(humanReply(s,b,due),undefined)
 assert.equal(humanResponder(s,m,due),undefined)
 assert.equal(humanReply(s,a,due).to,h.id)
}
for(const change of [
 ({h})=>delete h.human,({h})=>h.human='true',({h})=>h.gid='elsewhere',
 ({a})=>a.place='studio',({h})=>h.place='entry',
 ({a})=>a.joined=1,({h})=>h.joined=1,
 ({a,h})=>a.blocked=[h.id],({a,h})=>h.blocked=[a.id],
 ({a})=>a.doing={id:'meditate'},({h})=>h.doing={id:'meditate'},
 ({s,a})=>s.groups[0].members=s.groups[0].members.filter(id=>id!==a.id),
 ({a})=>a.trip=planTrip({place:'entry',slot:0},'tea',0,now),
 ({h})=>h.trip=planTrip({place:'entry',slot:0},'tea',2,now)
]){
 const f=room('tea','Can I join?')
 f.m.to=f.a.id
 change(f)
 assert.equal(humanResponder(f.s,f.m,due),undefined,change.toString())
 assert.equal(humanReply(f.s,f.a,due),undefined)
 assert.equal(humanReply(f.s,f.b,due),undefined)
}
{
 const {s,a,b,m}=room('table','What are you working on?')
 m.to=a.id
 assert.equal(humanResponder(s,m,due,p=>p===a),undefined)
 assert.equal(humanResponder(s,m,now+31000),undefined)
 assert.notEqual(decide(s,b,now+31000).action,'say')
 a.resident.lastSpoke=now-1000
 assert.deepEqual(humanReply(s,a,due),{action:'wait',delay:2500})
 a.sent=Array.from({length:8},(_,i)=>now-24000+i*3000)
 assert.equal(humanResponder(s,m,due),undefined)
 m.to=null
 assert.equal(humanResponder(s,m,due),b)
}
{
 const {s,a,m}=room('music',"No thanks, I don't want to join you for tea.")
 m.to=a.id
 assert.equal(humanResponder(s,m,now),undefined)
 assert.equal(humanReply(s,a,due),undefined)
 m.text="Thanks, where's the print bench?"
 assert.match(humanReply(s,a,due).text,/print bench/)
}
console.log('Resident replies passed for open and directed chat, shared activities, hearing, presence and timing.')
