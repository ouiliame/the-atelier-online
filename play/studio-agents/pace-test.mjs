import assert from 'node:assert/strict'
import {canThink} from './pace.mjs'
const start=1e10,minute=60000
let calls=Array.from({length:85},(_,i)=>start+i*1000)
assert(!canThink(calls,start+2*minute,false))
assert(canThink(calls,start+2*minute,true))
assert(canThink(calls,start+4*minute,false))
calls.push(start+4*minute)
assert(!canThink(calls,start+4*minute+1,false))
for(let t=5;t<=1440;t++){
 const at=start+t*minute
 if(canThink(calls,at,false))calls.push(at)
}
assert.equal(calls.length,420)
assert(canThink(calls,start+1440*minute,true))
assert(!canThink(Array(480).fill(start),start+500*minute,true))
assert(!canThink(Array(105).fill(start),start+10*minute,true))
console.log('Shared allowance refills within the hour, reserves visitor replies and limits total usage.')
