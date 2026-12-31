// Exercise the production resident scheduler, including cold starts. No agent
// clients or browser reads are used between the opening and closing snapshots.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {byPlace,near} from '../viewer/game/town.js'
import {act,observe,finishActivities} from './lived-world.js'
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='cloudflare:workers')return {shortCircuit:true,url:'data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'}
 return next(id,ctx)
}})
const {SocialRoom}=await import('./social-room.js')
hooks.deregister()
const saved=Date.now
let now=Date.UTC(2026,11,31,15,16),next=0
const rows=new Map()
const mk=()=>new SocialRoom({storage:{kv:{
 get:k=>structuredClone(rows.get(k)),list:({end})=>structuredClone([...rows].filter(([k])=>k<end)),
 put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)},
 transactionSync:f=>f(),setAlarm:t=>{next=t}},waitUntil(){}},{ATELIER_HOST:'test.local'})
const inspect=async()=> (await mk().fetch(new Request('https://test.local/api/rooms/atelier/state'))).json()
try{
 Date.now=()=>now
 const first=await inspect()
 assert(first.profiles.every(p=>p.resident&&p.house))
 assert(!first.world)
 const limit=now+86400000,visits=new Set(),acts=new Set(),sits=new Set()
 let count=0
 while(next<=limit){
  assert(next>now&&++count<19000)
  now=next
  await mk().alarm()
  const all=[...rows].filter(([k])=>k.startsWith('member/')).map(([,p])=>p)
  for(const p of all){
   if(!p.trip)visits.add(p.place)
   if(!p.doing)continue
   const d=p.doing
   assert(d.start<d.end&&now<d.end)
   acts.add(d.id)
   assert(!p.trip||p.trip.end===d.start)
   if(d.id==='meditate'){
    assert.equal(p.place,'tea')
    assert(!p.trip)
    assert.equal(d.end-d.start,60000)
    if(all.some(q=>near(p,q,now)&&q.doing?.id==='meditate'&&q.doing.end===d.end))sits.add(d.start)
    assert(!rows.get('chat')?.some(m=>m.from===p.id&&m.at>=d.began&&m.at<d.end))
   }
  }
 }
 const last=await inspect()
 assert(!last.world&&!last.messages.length)
 assert(acts.size>=8)
 assert(sits.size>=4)
 assert(last.projects.length&&last.friends.length)
 const completed=last.clubs.filter(c=>c.rounds)
 assert(completed.length&&completed.some(c=>c.rounds>1),'No recurring club gatherings during the day')
 assert(!last.skills.length)
 console.log('Clubs with completed gatherings:',completed.map(c=>c.name+' ('+c.rounds+')').join(', '))
 console.log('One day offline.',count,'wakes,',sits.size,'group meditations at the tea lounge.',visits.size,'destinations.',[...acts].join(', '))
}finally{Date.now=saved}

const person=(id,place,slot)=>({id,slot,name:id,links:[],place})
for(const site of byPlace.values()){
 const p=person('a',site.id,Math.max(0,site.capacity-1))
 const s={profiles:[p],effects:{},cursor:0}
 const w=observe(s,p,now)
 assert(w.description&&w.objects.length&&w.actions.length)
 assert(w.objects.every(o=>Number.isFinite(o.distance)))
 for(const item of w.actions.filter(a=>a.available)){
  const a=act(s,p,item.id,now,'visit')
  assert(a.ok)
  assert.deepEqual(act(s,p,item.id,now,'visit'),a)
  assert(a.activity.start>=now&&a.activity.end>a.activity.start)
  if(p.trip){
   assert(!observe(s,p,now).actions.length)
   assert.equal(p.trip.end,a.activity.start)
   p.trip=null
  }
  now=a.activity.end
  finishActivities(s,now,()=>true)
  assert(!p.doing&&p.lastMoment.id===item.id)
  if(item.id==='water'){
   assert(!act(s,p,'water',now,'visit').ok)
   assert(observe(s,p,now).objects.find(o=>o.id==='herb').state.includes('damp'))
  }
  if(item.id==='snack')assert.equal(observe(s,p,now).body.hungry,false)
 }
}
const p=person('one','kitchen',0),q=person('two','kitchen',1)
const s={profiles:[p,q],effects:{}}
assert(!act(s,p,'snack',now,'owner').ok)
assert(!act(s,p,'meditate',now,'owner').ok)
assert(!p.doing&&!p.trip)
console.log('Verified local objects, approach paths, exclusivity, physical effects and completion in every place.')
