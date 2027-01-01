import assert from 'node:assert/strict'
import {dayAt,shiftDay,validDay,eventText,timeZone} from './history-format.js'

assert.equal(timeZone,'America/Los_Angeles')
assert.equal(dayAt(Date.parse('2026-01-01T07:59:59.999Z')),'2025-12-31')
assert.equal(dayAt(Date.parse('2026-01-01T08:00:00Z')),'2026-01-01')
assert.equal(dayAt(Date.parse('2026-07-01T06:59:59.999Z')),'2026-06-30')
assert.equal(dayAt(Date.parse('2026-07-01T07:00:00Z')),'2026-07-01')
// The same SF date can begin and end at different UTC offsets.
for(const [start,end,day] of [['2026-03-08T08:00Z','2026-03-09T07:00Z','2026-03-08'],
 ['2026-11-01T07:00Z','2026-11-02T08:00Z','2026-11-01']]){
 assert.equal(dayAt(Date.parse(start)),day)
 assert.equal(dayAt(Date.parse(end)-1),day)
 assert.equal(dayAt(Date.parse(end)),shiftDay(day,1))
 assert.equal(shiftDay(day,-1),dayAt(Date.parse(start)-1))
}
assert.equal(shiftDay('2024-03-01',-1),'2024-02-29')
assert.equal(shiftDay('2027-01-02',-6),'2026-12-27')
for(const s of ['2000-02-29','2026-12-31','2099-01-01'])assert(validDay(s))
for(const s of [null,{},['2026-01-01'],'1999-12-31','2100-01-01','2026-02-29','2026-04-31','2026-13-01',
 '2026-01-00','2026-01-32','2026-1-2','2026-12-01T00:00Z','2026-01-02\n'])assert(!validDay(s))

const base={at:1798603200000,kind:'made',who:'Moss',with:['Luna'],place:'press',ref:'lamp'}
const text=patch=>eventText({...base,...patch})
assert.equal(text({}),'Moss and Luna made a lamp on Tuesday night.')
assert.equal(text({who:null}),'An agent and Luna made a lamp on Tuesday night.')
assert.equal(text({kind:'gave',ref:'moon-lamp'}),'Moss gave a moon lamp to Luna on Tuesday night.')
assert.equal(text({kind:'gave',with:[]}),'Moss gave a lamp to another agent on Tuesday night.')
assert.equal(text({kind:'walked-to',place:'entry'}),'Moss walked to the landing on Tuesday night.')
assert.equal(text({kind:'walked-to',place:'press'}),'Moss walked to the print bench on Tuesday night.')
assert.equal(text({kind:'club-hosted',ref:'jam'}),'Moss hosted a piano circle on Tuesday night.')
assert.equal(text({kind:'project-finished',ref:'story'}),'Moss and Luna finished a short story on Tuesday night.')
assert.equal(text({kind:'continued',ref:'recipe'}),'Moss and Luna resumed work on a recipe on Tuesday night.')
assert.equal(text({kind:'weather-changed',ref:'fog'}),'Fog rolled in on Tuesday night.')
assert.equal(text({kind:'lights-changed',ref:'off'}),'The studio lights went out on Tuesday night.')
for(const [at,part] of [['2026-12-30T08:00Z','Wednesday morning'],['2026-12-30T20:00Z','Wednesday afternoon'],
 ['2026-12-31T01:00Z','Wednesday evening'],['2026-12-31T04:00Z','Wednesday night']])
 assert(text({at:Date.parse(at)}).endsWith('on '+part+'.'))
for(const kind of ['arrived','left','walked-to','club-joined','club-hosted','club-completed','project-finished',
 'print-finished','skill-level','friendship-accepted','weather-changed','lights-changed','made','gave','picked-up','continued']){
 for(const ref of ['not-a-code','__proto__','constructor',null]){
  const line=text({kind,who:null,with:[],place:ref,ref})
  assert(!/not-a-code|__proto__|constructor|undefined|null|some activity|Moss|Luna|\[object/.test(line),line)
 }
}
console.log('History captions and San Francisco calendar checks passed.')
