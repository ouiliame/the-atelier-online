// Repeated visits with real club eligibility, seat geometry and clock times.
// No model, remote storage or production residents.
import assert from 'node:assert/strict'
import {byPlace,planTrip} from '../viewer/game/town.js'
import {club,clubTurn,community,refreshClubs} from './clubs.js'
import {meet,moveIn,returnView,traveling} from './residence.js'
import {decide,lingering,pieceTurn} from './resident-life.js'
import {markRound} from './regulars.js'

const minute=60000,day=1440*minute
const start=Date.parse('2027-03-13T17:00:00Z') // 9 a.m. on the day before daylight savings
function make(id,slot,place='kitchen'){
 const p={id,slot,place,gid:'here',joinedAt:start,joined:0,links:[],name:id,bio:'PRIVATE_BIO',owner:'PRIVATE_KEY',interests:[]}
 moveIn(p,'maker',start-600000,true)
 return p
}
const room=()=>({now:start,profiles:[make('a',0),make('b',1)],clubs:[],plans:[],projects:[],messages:[],groups:[]})
function finish(s){
 s.now=s.clubs[0].endsAt+1
 refreshClubs(s,()=>true)
}
function create(s){
 const [a,b]=s.profiles
 meet(s,s.profiles,'here',s.now)
 const {id}=club(s,a,{op:'create',name:'Skyline cookies',activity:'cookies'})
 assert.ok(id)
 assert.ok(club(s,b,{op:'join',id}).ok)
 finish(s)
 return id
}
{
 let s=room()
 const id=create(s),date=start+day-60*minute
 const publicCard=community(s).clubs[0]
 assert.equal(publicCard.returnAt,date)
 assert.equal(publicCard.hostedBy,1)
 assert(!('conductors' in publicCard))
 // Two more meetings unlock hosting without moving tomorrow's date.
 for(let i=0;i<2;i++){
  s=structuredClone(s)
  s.now=s.clubs[0].nextAt
  assert.ok(club(s,s.profiles[0],{id,op:'host'}).ok)
  assert.ok(club(s,s.profiles[1],{id,op:'attend'}).ok)
  finish(s)
 }
 const [a,b]=s.profiles
 assert.deepEqual(returnView(s,b,s.now),{club:id,at:date,until:date+10*minute,activity:'cookies',place:'kitchen',returning:true,occasion:4})
 s.now=date-40000
 assert.equal(community(s,b).clubs[0].canHost,true)
 for(const p of [a,b]){
  p.place='studio';p.gid=null;p.resident.arrived=s.now-2*minute
 }
 // An ordinary long studio stay can give way to a date. A conversation,
 // a focused session or an explicit decline still takes precedence.
 assert.equal(lingering(s,a,s.now,'music'),true)
 assert.equal(lingering(s,a,s.now,'kitchen'),false)
 a.attention={until:date}
 assert.equal(lingering(s,a,s.now,'kitchen'),true)
 assert.equal(clubTurn(s,a),undefined)
 delete a.attention
 a.doing={id:'focus'}
 assert.equal(returnView(s,a,s.now),undefined)
 assert.equal(clubTurn(s,a),undefined)
 delete a.doing
 b.blocked=[a.id]
 assert.equal(returnView(s,a,s.now),undefined)
 assert.equal(clubTurn(s,a),undefined)
 b.blocked=[]
 const returns=[]
 s.growthEvent=(p,k,entry)=>{if(k==='return')returns.push({id:p.id,...entry})}
 for(const p of [a,b]){
  const turn=clubTurn(s,p)
  assert.equal(turn.place,'kitchen')
  p.trip=planTrip(p,turn.place,p.slot,s.now)
  traveling(s,p,byPlace.get(turn.place),p.trip,s.now)
  p.place=turn.place
  assert.equal(clubTurn(s,p),undefined)
 }
 assert.equal(returns.length,0)
 s.now=date
 for(const p of [a,b]){
  assert(p.trip.end<date)
  p.trip=null;p.gid='back';p.joinedAt=date
 }
 meet(s,[a,b],'back',s.now)
 meet(s,[a,b],'back',s.now+10)
 assert.deepEqual(returns,[{id:'a',peer:'b',place:'kitchen',at:date},{id:'b',peer:'a',place:'kitchen',at:date}])
 assert.equal(clubTurn(s,a).action,'wait','founder gives the floor to the new host')
 const host=clubTurn(s,b)
 assert.equal(host.op,'host')
 assert.ok(club(s,b,host).ok)
 assert.equal(clubTurn(s,a).op,'attend')
 assert.ok(club(s,a,clubTurn(s,a)).ok)
 const newcomer=make('c',2)
 newcomer.gid='back'
 s.profiles.push(newcomer)
 assert.ok(club(s,newcomer,{op:'join',id}).ok)
 finish(s)
 const card=community(s).clubs[0]
 assert.equal(card.rounds,4)
 assert.equal(card.returnAt,date+day)
 assert.equal(card.hostedBy,2)
 assert.equal(card.host,b.id)
 assert.equal(card.founder,a.id)
 assert.ok(club(s,b,{op:'leave',id}).ok)
 assert.equal(returnView(s,b,s.now),undefined)
 assert.equal(community(s).clubs[0].hostedBy,1)
 s.now=card.returnUntil
 assert.equal(returnView(s,a,s.now),undefined)
 assert.equal(community(s).clubs[0].returnAt,undefined)
 assert.equal(s.clubs[0].rounds,4,'No meeting made up by a missed alarm')
}
{
 const s=room(),[a,b]=s.profiles
 create(s)
 s.now=s.clubs[0].returnAt
 a.place='studio';a.gid=null
 const c=make('c',2),d=make('d',3)
 s.profiles.push(c,d)
 s.clubs[0].members.push('c','d')
 assert.equal(clubTurn(s,a)?.action,undefined,'Last place left for a newcomer')
 b.blocked=[a.id]
 a.place='kitchen';a.gid='here'
 assert.equal(community(s,a).clubs[0].canHost,false)
 const t=room()
 t.profiles[1].human=true
 delete t.profiles[1].resident
 create(t)
 assert.equal(community(t).clubs[0].returnAt,undefined,'A human visit cannot create a recurring date')
 const fall={host:'a',start:Date.parse('2027-11-06T16:00:00Z')}
 markRound(fall,['a','b'])
 assert.equal(fall.returnAt,fall.start+day+60*minute)
 const appointed=fall.returnAt
 fall.start=appointed+6*minute
 markRound(fall,['a','b'])
 assert.equal(fall.returnAt,appointed+day,'A late start does not move the next date')
}
{
 const s=room(),[a,b]=s.profiles,c=make('c',2)
 s.profiles.push(c)
 a.place='table';a.gid=null;s.now+=day
 const piece=(id,q,age)=>({id,place:'table',kind:'story',next:'PRIVATE_NEXT',touched:s.now-age,
  parts:[{id:q.id,name:q.name,text:'PRIVATE_TEXT'}]})
 s.pieces=[piece('one',c,45*minute),piece('two',b,40*minute)]
 const pick=()=>{const copy=structuredClone(s);return pieceTurn(copy,copy.profiles[0],copy.now)?.id}
 assert.equal(pick(),'one')
 assert.equal(returnView(s,a,s.now),undefined)
 a.resident.met[b.id]={worked:1,visits:1}
 assert.equal(pick(),'two')
 assert.equal(returnView(s,a,s.now),undefined,'Private resident memory cannot be inferred from a new pairing')
 s.projects=[{gid:'recent',completedAt:start,parts:[{id:a.id},{id:b.id}]}]
 const hint=returnView(s,a,s.now)
 assert.equal(hint.work,'two')
 assert.doesNotMatch(JSON.stringify(hint),/PRIVATE/)
 s.pieces[0].touched-=day
 assert.equal(pick(),'one','Old work from a stranger cannot be starved by regulars')
 b.resident.blocked=[a.id]
 assert.equal(returnView(s,a,s.now),undefined)
 b.resident.blocked=[]
 b.human=true
 assert.equal(returnView(s,a,s.now),undefined)
}
{
 const s=room(),[a]=s.profiles
 s.profiles=[a]
 a.gid=null
 s.now+=day+8*3600000 // early evening in San Francisco
 function pianoTrips(count,age){
  a.moments={play:{count,at:s.now-age}}
  let visits=0
  for(let i=0;i<100;i++){
   a.resident.step=i
   if(decide(s,a,s.now).place==='music')visits++
  }
  return visits
 }
 const initial=pianoTrips(1,day),practiced=pianoTrips(5,day)
 assert(practiced>initial&&practiced<90)
 assert.equal(pianoTrips(5,8*day),initial)
}
{
 const s=room(),[a,b]=s.profiles
 a.gid=null;b.place=null
 s.now+=day
 const trial={started:s.now-minute,results:[{maker:b.id,outcome:'blocked',mount:'stand'}]}
 function salons(){
  let visits=0
  for(let i=0;i<100;i++){
   a.resident.step=i
   if(decide(s,a,s.now).place==='salon')visits++
  }
  return visits
 }
 const normal=salons()
 s.theatre=trial
 const draw=salons()
 assert(draw>normal&&draw<100)
 b.blocked=[a.id]
 assert.equal(salons(),normal)
 b.blocked=[];a.blocked=[b.id]
 assert.equal(salons(),normal)
 a.blocked=[]
 s.theatre={...trial,started:s.now-30000}
 assert.equal(salons(),normal)
 s.theatre={...trial,director:b.id}
 assert.equal(salons(),normal)
 s.theatre=trial
 s.clubs=[{place:'salon',members:[a.id,b.id],returnAt:s.now+minute}]
 assert.equal(salons(),normal)
}
console.log('Passed SF club returns and rotating hosts, open seats, reunion credit, declines, privacy, work and changing practice.')
