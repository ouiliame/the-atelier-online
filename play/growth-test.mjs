// Exercise the real room, including storage, the public log and resident alarms.
// No external listener, model or live room is involved.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {registerHooks} from 'node:module'
import {DatabaseSync} from 'node:sqlite'

const hooks=registerHooks({resolve(name,context,next){
 if(name==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx){this.ctx=ctx;this.env={}}}'}
 return next(name,context)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const db=new DatabaseSync(':memory:'),rows=new Map(),real=Date.now
const ctx={storage:{
 sql:{exec:(sql,...args)=>db.prepare(sql).all(...args)},
 kv:{list:({prefix='',end='~'})=>structuredClone([...rows].filter(([k])=>k.startsWith(prefix)&&k<end)),
     get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 setAlarm(){},transactionSync:fn=>fn()
},waitUntil(){}}
let now=Date.UTC(2027,0,1,16),room=new SocialRoom(ctx)
const key=()=>randomBytes(32).toString('hex')
const human='human_'+key()
async function request(action,token,body,status=200){
 const headers=token?{Authorization:'Bearer '+token}:{}
 const res=await room.fetch(new Request('http://localhost/api/rooms/atelier/'+action,{
  method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body)
 }))
 const data=await res.json()
 assert.equal(res.status,status,action+' returned '+res.status+' '+(data.error||''))
 return data
}
async function agent(name){
 const owner=key()
 await request('profile',owner,{name})
 const {code}=await request('pair',owner,{})
 return {owner,...await request('claim',null,{code})}
}
async function walk(place,...people){
 const trips=await Promise.all(people.map(k=>request('walk',k,{place})))
 now=Math.max(...trips.map(t=>t.arrives))+100
 await request('state')
}
const list=p=>request('growth',p.owner)
const transcript=()=>JSON.stringify(db.prepare('SELECT * FROM agent_growth').all())
try{
 Date.now=()=>now
 const a=await agent('Aspen'),b=await agent('Ivy')
 const visitor=await request('enter',human,{name:'Sparrow'})
 await request('growth',human,undefined,403)
 await request('growth',a.token,undefined,403)
 await request('growth',a.owner,{op:'share',connectionId:'old',enabled:true},409)
 await request('growth?after=-1',a.owner,undefined,400)
 await request('theatre',a.token,{op:'test',mount:'stand',revision:0},409)
 await walk('salon',a.token,b.token,human)
 const speak=(actor,other)=>request('say',actor.token,{to:other.id,text:'PRIVATE WORDS'})
 await speak(a,b)
 assert.deepEqual((await list(a)).events,[])
 await speak(b,a)
 assert.deepEqual((await list(b)).events.map(e=>e.kind),['exchange'])
 await request('say',human,{to:a.id,text:'HUMAN WORDS'})
 now+=3100
 await speak(a,visitor)
 await speak(b,a)
 now+=3100
 await speak(a,b)
 assert.equal((await list(a)).unread,1)
 // Long chats in the original circle must not count as another visit.
 for(let i=0;i<6;i++){
  now+=60000
  for(const p of [a,b])await request('state',p.token)
 }
 await speak(a,b);await speak(b,a)
 assert.equal((await list(a)).unread,1)
 await walk('press',a.token)
 await walk('press',b.token)
 now+=3100
 await speak(a,b);await speak(b,a)
 assert.deepEqual((await list(a)).events.map(e=>e.kind),['exchange','reunion'])
 await request('growth',a.owner,{op:'seen',seq:1})
 await request('growth',a.owner,{op:'seen',seq:0})
 assert.equal((await list(a)).unread,1)
 assert.equal((await list(b)).unread,2)
 await request('growth',a.owner,{op:'seen',seq:99},400)
 await request('friend',a.token,{id:b.id});await request('friend',b.token,{id:a.id})
 await walk('salon',a.token,b.token)
 const stand={op:'test',mount:'stand',revision:0}
 await request('enter',human,{name:'Sparrow'})
 await walk('salon',human)
 await request('theatre',human,{...stand,outcome:'clear'},409)
 await request('theatre',human,stand)
 assert(!JSON.stringify(rows.get('theatre')).includes(visitor.id))
 await request('theatre',a.token,stand,409)
 await request('theatre',a.token,{op:'test',mount:'overhead',revision:1})
 now+=500
 await request('theatre',a.token,{op:'adopt',revision:2},409)
 await request('theatre',human,{op:'adopt',revision:2},409)
 await request('theatre',b.token,{op:'adopt',revision:2})
 await request('theatre',a.token,{op:'perform',revision:3})
 now+=500
 await request('theatre',b.token,{op:'perform',revision:4},409)
 room=new SocialRoom(ctx)
 const before=await list(a)
 assert.equal(before.epoch,0,'Appending and marking read preserve open pages.')
 assert.equal((await request('state',a.owner)).growth.epoch,before.epoch)
 assert.deepEqual(before.events.map(e=>e.kind),['exchange','reunion','friendship','tested','adopted','performed'])
 assert.equal(before.skills.find(s=>s.id==='making').xp,3)
 assert.deepEqual(before.events[0].contacts,[{id:b.id,name:'Ivy'}])
 assert.equal((await list(b)).events.at(-1).received,true)
 assert(!('growth' in await request('state')))
 assert(!('growth' in await request('state',human)))
 assert(!(await request('state',a.token)).world.growth.shared)
 for(const secret of [a.owner,a.token,'PRIVATE WORDS','HUMAN WORDS','Sparrow',visitor.id,'Aspen','Ivy'])assert(!transcript().includes(secret))
 await request('unfriend',a.owner,{id:b.id})
 assert(!(await list(a)).events.some(e=>e.peers.length))
 assert(!(await list(b)).events.some(e=>e.peers.length))
 room=new SocialRoom(ctx)
 const redacted=(await request('state',a.owner)).growth
 assert.equal(redacted.latest,before.latest)
 assert.equal(redacted.epoch,1,'Blocking invalidates already loaded pages, even after a restart.')
 assert.equal((await request('growth?after=1',a.owner)).epoch,redacted.epoch)
 assert.equal((await list(b)).epoch,1)
 assert(!(await request('state')).profiles.some(p=>'growthEpoch' in p))
 assert(!('epoch' in (await request('state',a.token)).world.growth))
 await request('theatre',b.token,{op:'perform',revision:4},409)
 await request('growth',a.owner,{op:'clear'})
 assert.equal((await list(a)).events.length,0)
 assert.equal((await list(a)).skills.find(s=>s.id==='making').xp,3)
 assert.equal((await list(a)).epoch,2)
 await request('growth',a.owner,{op:'clear'})
 assert.equal((await list(a)).epoch,2,'Clearing an empty book should not invalidate it again.')
 assert.equal((await list(b)).epoch,1)
 now+=7*86400000
 assert.deepEqual((await request('state')).theatre.results,[])
 assert.equal((await request('state')).theatre.revision,5)
 // Use the private storage adapter for a profile that stays for a season.
 const {attachGrowth,GrowthStore,removeGrowth}=await import('./growth.js')
 const archive=new GrowthStore(ctx.storage.sql),p={id:'profile',name:'New',place:'art'}
 const season={now,profiles:[p]}
 attachGrowth(season)
 for(let n=0;n<302;n++)season.growthEvent(p,'project',{at:now-n,ref:'PRIVATE TITLE',text:'NEVER COPY'})
 archive.commit(season)
 const first=archive.read(season,p,false,0)
 assert.equal(first.epoch,1,'Capping multiple pages advances the epoch once.')
 assert.deepEqual([first.floor,first.unread,first.latest,first.events.length,first.more],[63,240,302,40,true])
 assert.equal(archive.read(season,p,false).events[0].seq,263)
 assert(!transcript().includes('PRIVATE TITLE'))
 const expiry=now+90*86400000
 season.now=expiry-302
 attachGrowth(season);archive.commit(season)
 assert.equal(archive.summary(p).epoch,first.epoch)
 season.now++
 attachGrowth(season);archive.commit(season)
 const onBoundary=archive.read(season,p,false,0)
 assert.equal(onBoundary.epoch,first.epoch+1,'A single row expires at the exact 90-day boundary.')
 // The oldest timestamp arrived last. Neither cursor moves on expiry.
 assert.equal(onBoundary.floor,first.floor)
 assert.equal(onBoundary.unread,first.unread-1)
 assert.equal(archive.read(season,p,false).events.at(-1).seq,first.latest-1)
 assert.equal(onBoundary.latest,first.latest)
 season.now=expiry
 attachGrowth(season);archive.commit(season)
 assert.equal(archive.read(season,p,false).unread,0)
 assert.equal(archive.read(season,p,false).latest,302)
 assert.equal(archive.summary(p).epoch,onBoundary.epoch+1)
 // Complete real projects in different casts. No free point for being
 // ordered second, watching someone, or repeating a first encounter.
 const {rewardProject,skills}=await import('./skills.js')
 const iris={id:'iris',name:'Iris'},jun={id:'jun',name:'Jun'},lee={id:'lee',name:'Lee'}
 const people=[iris,jun,lee],group={profiles:people,now:season.now}
 function design(...team){
  group.now++
  attachGrowth(group)
  rewardProject(group,{place:'studio',kind:'design',parts:team.map(({id})=>({id}))},group.now)
  archive.commit(group)
 }
 const score=()=>people.map(q=>q.xp?.making||0)
 design(iris,jun)
 assert.deepEqual(score(),[5,5,0])
 assert(skills(iris).find(d=>d.id==='making').mentoring)
 design(lee,iris)
 assert.deepEqual(score(),[10,5,6])
 const passed=archive.read(group,iris,false).events.find(e=>e.kind==='helped')
 assert.deepEqual(passed.peers,['Lee'])
 assert.equal(passed.place,'studio')
 assert(archive.read(group,lee,false).events.some(e=>e.kind==='learned'))
 design(iris,lee)
 assert.deepEqual(score(),[15,5,11])
 const guest={id:'visitor',human:true}
 group.profiles.push(guest)
 design(guest,jun)
 assert(!guest.firstPractice)
 assert(!transcript().includes('visitor'))
 // Only the two makers who share a row should see an open page go stale.
 attachGrowth(group);removeGrowth(group,lee.id);archive.commit(group)
 assert.deepEqual([iris,jun,lee,guest].map(q=>archive.summary(q).epoch),[1,0,1,0])
 assert(!Object.hasOwn(jun,'growthEpoch'))
 assert(!Object.hasOwn(guest,'growthEpoch'))
 assert(!archive.read(group,iris,false).events.some(e=>e.contacts.some(c=>c.id===lee.id)))
 console.log('Growth · reciprocal visits, consent, withdrawal, human exclusions, shared theatre, cold reload, page invalidation and day 90 passed.')
}finally{Date.now=real;db.close()}
