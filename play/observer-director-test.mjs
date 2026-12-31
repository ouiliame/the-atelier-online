// node play/observer-director-test.mjs
import assert from 'node:assert/strict'
import {createDirector} from '../viewer/game/observer-director.js'
import {places} from '../viewer/game/town.js'

const now=100000
const person=(id,place,props={})=>Object.freeze({id,place,online:true,...props})
const activity=(id,...members)=>({id,members,start:now-5000,end:now+45000})
const scene=(profiles,extras={})=>Object.freeze({profiles:Object.freeze(profiles),now,...extras})
const first=s=>createDirector().next(s)
const quiet=scene([person('gone','salon',{online:false}),person('invalid','outside')])
const director=createDirector(),tour=[]
for(let i=0;i<places.length*2;i++){
 const shot=director.next(quiet,tour.at(-1),now)
 assert.equal(shot.id,'')
 assert.equal(shot.reason,'')
 tour.push(shot)
}
assert.deepEqual(new Set(tour.slice(0,places.length).map(q=>q.place)),new Set(places.map(p=>p.id)))
assert.deepEqual(tour.slice(places.length),tour.slice(0,places.length))

const walk=scene([person('a','music',{walking:true,trip:{start:now-1000,end:now+5000}})])
assert.deepEqual(first(walk),{place:'music',id:'a',reason:'Walking to the piano'})
assert.equal(createDirector().next(walk,{},now+5000).reason,'')
assert.notEqual(createDirector().next(walk,{place:'entry',id:'a'},now).id,'a')
const entry=createDirector()
entry.next(quiet)
assert.equal(entry.next(scene([person('b','entry')])).reason,'A new arrival')
assert.equal(first(scene([person('b','entry')])).reason,'')

const sketch=activity('sketch','p','q')
const artists=scene([person('p','art',{activity:sketch}),person('q','art',{activity:sketch})])
assert.deepEqual(first(artists),{place:'art',id:'',reason:'Sketching together'})
assert.equal(createDirector().next(artists,{},sketch.end).reason,'')
assert.equal(first(scene([artists.profiles[0],person('bystander','art')])).reason,'Sketching')
const circle=activity('meditate','a','b')
assert.deepEqual(first(scene(['a','b'].map(id=>person(id,'tea',{activity:circle})))),
 {place:'tea',id:'',reason:'Meditating together'})

const club={place:'kitchen',live:true,start:now-1,endsAt:now+1,attendees:['e','f'],name:'PRIVATE'}
const kitchen=scene([person('e','kitchen'),person('f','kitchen')],{clubs:[club]})
assert.deepEqual(first(kitchen),{place:'kitchen',id:'',reason:'A club gathering'})
assert.equal(createDirector().next(kitchen,{},club.endsAt).reason,'')
assert.notEqual(first(scene([kitchen.profiles[0]],{clubs:[club]})).reason,'A club gathering')

// Both automatic and rapid manual cuts should visit different groups
// and use wide and follow views. No old subject survives a departure.
const floor=scene([...artists.profiles,person('keys','music',{activity:activity('play','keys')}),
 person('coffee','kitchen',{activity:activity('coffee','coffee')}),person('reader','table')])
const d=createDirector(),shots=[]
for(let i=0;i<10;i++){
 const prev=shots.at(-1),shot=d.next(floor,prev,now)
 assert.notDeepEqual(shot,prev)
 assert(floor.profiles.some(p=>p.place===shot.place&&(!shot.id||p.id===shot.id)))
 shots.push(shot)
}
assert.equal(new Set(shots.map(s=>s.place)).size,4)
assert(shots.some(s=>s.id)&&shots.some(s=>!s.id))
assert.equal(d.next(scene([person('solo','salon')]),shots.at(-1),now).place,'salon')
assert.equal(d.next(quiet,shots.at(-1),now).id,'')

// Public direction must be identical even if the owner is also logged in.
const privateRead=()=>assert.fail('Director touched a private field')
const guarded={...artists}
for(const key of ['messages','world','nearby','projects','friends','me','home','journal']){
 Object.defineProperty(guarded,key,{get:privateRead})
}
assert.deepEqual(first(guarded),first(artists))
assert.equal(first(scene([person('x','music',{name:'PRIVATE',activity:{...activity('unexpected'),label:'PRIVATE'}})])).reason,'')
console.log('Passed public observer cuts, full empty tour, walks, arrivals, session timing, shot variety and private field isolation.')
