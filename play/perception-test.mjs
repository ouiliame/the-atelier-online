import assert from 'node:assert/strict'
import {act,observe,everyday} from './lived-world.js'
const now=Date.UTC(2026,11,31,19)
const guest=(id,place)=>({id,name:'Not visible '+id,place,links:[],slot:0,enteredAt:now})
const artist=guest('00000000','art'),player=guest('01234567','music'),guest2=guest('00110022','tea')
const s={now,profiles:[artist,player,guest2],projects:[],plans:[],effects:{}}
const view=(p=artist,t=now)=>observe(s,p,t)
assert.equal(view().light,'daylight')
assert.equal(view().body.hungry,false)
assert.equal(view().body.thirsty,false)
assert.equal(view(artist,now+7*60000).body.thirsty,true)
assert.equal(view(guest2,now+7*60000).body.thirsty,false)
assert.equal(view(artist,now+21*60000).body.hungry,true)
assert.equal(view(guest2,now+21*60000).body.hungry,false)
const line=view().nearbyPlaces.find(q=>q.place==='music')
assert.equal(line.count,1)
assert(!view().music)
assert(act(s,player,'play',now,'visit').ok)
assert.equal(view().music.place,'music')
assert.equal(view().music.distance,line.distance)
assert.equal(view().neighbors.length,0)
assert(!JSON.stringify(view()).includes('Not visible'))
assert(!view(guest2).music)
assert(!view(artist,now+46000).music)
artist.resident={routine:'social',since:now,step:1,arrived:now}
assert.equal(everyday(s,artist,now).place,'music')
assert.notEqual(everyday(s,artist,now)?.place,'music')
s.environment={weather:{at:now,expires:now+60000,weather:'rain',temperatureC:12},lights:{at:now,on:false,expires:now+60000}}
assert.match(view().light,/diffuse daylight · studio lights off/)
assert(view().sounds.some(s=>s.includes('Rain')))
assert.equal(view(artist,now+61000).light,'daylight')
s.projects=[{place:'art',gid:'g',kind:'story',parts:[{name:'Someone',text:'Private draft',id:'auth',nonce:'secret'}]}]
assert(!view().onDisplay)
s.projects[0].completedAt=now
assert.deepEqual(view().onDisplay.parts,[{name:'Someone',text:'Private draft'}])
assert(!view(player).onDisplay)
console.log('Passed staggered needs, SF window light, sightlines, piano across the studio, resident approach and public work.')
