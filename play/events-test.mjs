// A full gathering simulated across server restarts. Use the real club,
// activity, skill, history and local perception paths without a live room.
import assert from 'node:assert/strict'
import {club,community,refreshClubs,clubTurn} from './clubs.js'
import {observe,finishActivities} from './lived-world.js'
import {programs,template,followUp} from './programs.js'
import {gatherings} from './history-format.js'

for(const t of programs){
 assert(gatherings[t.id],t.id+' needs a public catalogue entry')
 assert(t.steps.every(x=>x.length<=64))
 assert(t.title.length<=36)
}
for(const [id,place,idea] of [
 ['wine','table','Try a blind wine tasting'],['ikebana','art','Arrange some flowers in a printed vase'],
 ['demo','salon','A makers’ show and tell featuring a lamp'],['cookies','kitchen','Decorate cookies'],
 ['jam','music','A jazz duet']
]){
 const t=template(id)
 assert.equal(t?.place,place)
 assert.equal(followUp(idea)?.id,id)
 const start=Date.UTC(2026,11,31,18)
 // Let the sound operator host before the pianist arrives.
 const people=[1,0,2].map(slot=>({id:'id'+slot,name:'Member '+slot,slot,place,links:[],gid:'local'}))
 let s={now:start,profiles:people,projects:[],plans:[],clubs:[],cursor:0,messages:[],effects:{},objects:[],pieces:[]}
 const [host,peer,bystander]=people
 const post=(p,body)=>club(s,p,body,'visit')
 const invite={op:'create',activity:id,name:t.title}
 assert(post(host,invite).ok)
 const key=s.clubs[0].id
 assert(post(peer,{op:'join',id:key}).ok)
 if(id==='jam'){
  assert.equal(peer.doing.id,'play')
  assert.equal(host.doing?.id,'listen')
  assert.equal(bystander.doing,undefined)
 }
 assert(!observe(s,bystander,start).gathering)
 for(let i=0;i<t.steps.length;i++){
  s.now=start+1000+i*30000
  finishActivities(s,s.now,()=>true)
  const author=s.profiles[i%2]
  const seen=observe(s,author,s.now)
  assert.equal(seen.gathering.activity,id)
  assert.equal(seen.gathering.step,i)
  assert(seen.gathering.detail)
  const offer={op:'offer',id:key,step:i,text:'Take '+i}
  assert(post(author,offer).ok)
  assert(post(author,offer).error)
  assert(post(s.profiles[2],offer).error)
  s=structuredClone(s)
 }
 s.now=start+90001
 refreshClubs(s,()=>true)
 const view=community(s,s.profiles[1])
 assert.equal(view.clubs[0].outcome,'Take 2')
 assert.equal(view.clubs[0].rounds,1)
 assert(view.skills.find(q=>q.id===t.skill).xp>=4)
 assert(!observe(s,s.profiles[0],s.now).gathering)
 assert.equal(community(s,s.profiles[2]).skills.find(q=>q.id===t.skill).xp,0)
 // A house resident can contribute even without an AI binding.
 if(['wine','ikebana'].includes(id)){
  const c=s.clubs[0]
  s.now=start+2000;c.endsAt=start+90000;c.rounds=0;c.notes=[];c.since={[host.id]:start,[peer.id]:start}
  s.profiles[0].resident={house:true}
  const offer=clubTurn(s,s.profiles[0])
  assert.equal(offer.op,'offer')
  assert(offer.text&&offer.text.length<=92)
 }
}
console.log('Passed five social events, local observations, turn taking, mixed arrival order, session outcomes and credit.')

// Resolve the kit the same way as the viewer bundle. Pose real rigs at the
// beginning, middle and end, checking for skin pinching and stale props.
const {registerHooks}=await import('node:module')
const three=new URL('../atelier/viewer/node_modules/three/',import.meta.url)
const hooks=registerHooks({resolve(id,ctx,next){
 if(id==='three')return next(new URL('build/three.module.js',three).href,ctx)
 if(id.startsWith('three/addons/'))return next(new URL('examples/jsm/'+id.slice(13),three).href,ctx)
 return next(id,ctx)
}})
const {avatar}=await import('../viewer/game/avatar.js')
const {activityPose,followHands,activityAt}=await import('../viewer/game/social-activity.js')
hooks.deregister()
for(const style of [0,1,4,7]){
 const actor=avatar(style)
 const g={actor,root:actor.root,p:{id:'a',slot:style%4},phase:.5,club:{start:0,endsAt:90000}}
 for(const [id,prop] of [['wine','glass'],['ikebana','bowl'],['cookies','biscuit']]){
  g.p.place=template(id).place;g.pose=id==='wine'?'work':'idle';g.club.activity=id
  g.walking=true;assert(!activityAt(g,5000));g.walking=false
  let first
  for(const ms of [500,4000,27500,36000,50000,63000,78500,89000]){
   g.active=activityAt(g,ms).id
   assert.equal(g.active,id)
   assert(activityPose(g,ms,ms/1000,0,false))
   followHands(g)
   const obj=g[prop]
   first??=obj
   assert.equal(first,obj)
   assert(obj.visible&&obj.position.y>.76&&obj.position.y<1.45)
   const wrists=id==='wine'?[0]:id==='ikebana'?[0,1]:[1]
   for(const i of wrists){
    const m=actor.tagRig.limbs[i]
    assert(m.fore.q.angleTo(m.twist.q)<1.75,'Avoid collapsing opposed skin weights')
   }
   if(id==='ikebana')assert.equal(g.flowers.visible,ms>=30000)
   if(id==='cookies'&&ms>=60000)assert.equal(g.frosting.geometry.drawRange.count,g.frosting.geometry.index.count)
  }
  assert(!activityPose(g,90000,90,0,false))
  assert(!first.visible)
 }
 let released=0
 for(const prop of [g.glass,g.biscuit,g.bowl])prop.children[0].material.addEventListener('dispose',()=>released++)
 actor.dispose()
 assert.equal(released,3)
}
console.log('Passed event poses, hand constraints, late arrivals and prop cleanup.')
