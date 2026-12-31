// No real-time wait and no audio hardware needed. The spoken cues and the
// sculpture need to land together, even in the extended practices.
import assert from 'node:assert/strict'
import {practice,lengths,arrival,inhale,cycle,returnTime} from '../viewer/game/tea-cycle.js'
import {isTeaSeat,spots,seats,teaDoors,clear} from '../viewer/game/floor.js'
import {route} from '../viewer/game/routes.js'
import {preloadTea,teaAudio} from '../viewer/game/tea-sound.js'
const pads=spots.filter(s=>s.kind==='tea')
assert.equal(pads.length,9)
assert.equal(seats.filter((_,i)=>isTeaSeat(i)).length,2)
assert.ok(isTeaSeat('tea')&&!isTeaSeat(null))
for(const s of teaDoors){
 assert.ok(clear(s.x,s.z,.38))
 for(const pad of pads)assert.ok(route(s,pad).length)
}
// Keep user audio preferences out of the fixture, including under Node
// builds that ship their own Web Storage implementation.
Object.defineProperty(global,'localStorage',{value:{getItem:()=>null},configurable:true})
const starts=[]
const value={setTargetAtTime(){}}
const ctx={state:'running',currentTime:0,decodeAudioData:async b=>({duration:b}),
 createGain:()=>({gain:value,connect(){},disconnect(){}}),
 createBufferSource:()=>({connect:g=>g,disconnect(){},stop(){},start(now,at){starts.push([this.buffer.duration,now,at])}})}
const fetchReal=global.fetch
try{
 global.fetch=async file=>({ok:true,arrayBuffer:()=>file.includes('guide')?60:30})
 preloadTea(ctx)
 await new Promise(done=>setImmediate(done))
}finally{global.fetch=fetchReal}
for(const duration of lengths){
 const sample=t=>practice(t,duration)
 assert.equal(sample(0).cue,'settle')
 const end=duration-returnTime
 assert.equal((end-arrival)%cycle,0)
 for(let t=arrival;t<end;t+=cycle){
  assert.equal(sample(t).cue,'in')
  assert.equal(sample(t).breath,0)
  assert.equal(sample(t+inhale).cue,'out')
  assert.equal(sample(t+inhale).breath,1)
  assert.ok(sample(t+cycle-.01).breath<.001)
 }
 assert.equal(sample(end).cue,'return')
 assert.equal(sample(duration).cue,'done')
 assert.equal(sample(duration).veil+sample(duration).bloom,0)
 const audio=teaAudio(ctx)
 starts.length=0
 for(let t=0;t<=duration;t+=.25){ctx.currentTime=t;audio.update(t,duration,false)}
 audio.silence()
 const expected=[[60,0,0],[30,0,0]]
 if(duration>60)expected.push([60,duration-21,39])
 assert.deepEqual(starts,expected)
}
console.log('Tea seating, breaths and private audio timing passed for all three lengths.')
