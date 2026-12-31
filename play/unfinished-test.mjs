// node play/unfinished-test.mjs. The rules for work left for someone else.
import assert from 'node:assert/strict'
import {limits,kinds,needs,line,prune,without,change,takeable,news,waiting,finished,called,leftSentence,creditSentence} from './unfinished.js'
import {skills} from './skills.js'

const who=(name,place='press',kind='print',blocked=[])=>({id:'id-'+name,name,place,kind,blocked,objects:['craft:tray-1','craft:other']})
const moss=who('Moss'),kit=who('Kit'),fern=who('Fern')
let now=1e12,n=0
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x}
// Every call sees deeply frozen input, so a mutation would throw.
const go=(list,p,body)=>{const r=change(freeze(list),freeze(p),freeze(body),++now,'piece-'+ ++n);if(r.pieces)freeze(r.pieces);return r}
const ok=(...args)=>{const r=go(...args);assert(!r.error,r.error);return r}
const refused=(list,p,body,pattern)=>assert.match(go(list,p,body).error,pattern)
const leave=(text='A folding tray for loose screws.',next='Choose the hinge.')=>({op:'leave',text,next})

assert.deepEqual(Object.keys(needs).sort(),skills({}).map(s=>s.id).sort())

// Leave, continue, finish.
const a=ok([],moss,{...leave(),object:'craft:tray-1'})
assert.equal(a.event,'left')
assert.deepEqual(a.events,[{kind:'left',who:moss.id,with:[],place:'press',ref:a.piece.id,at:now}])
assert.equal(a.piece.needs,'making')
assert.equal(a.piece.object,'craft:tray-1')
const step=(piece,text,next,step=piece.parts.length)=>({op:'continue',id:piece.id,step,text,...(next&&{next})})
const b=ok(a.pieces,kit,{...step(a.piece,'A brass piano hinge.','Pick a color.'),needs:'care'})
assert.deepEqual(b.events,[{kind:'continued',who:kit.id,with:[moss.id],place:'press',ref:a.piece.id,at:now}])
assert.deepEqual([b.piece.next,b.piece.needs,b.piece.object,b.piece.id],['Pick a color.','care','craft:tray-1',a.piece.id])
const c=ok(b.pieces,fern,step(b.piece,'Deep green.'))
assert.equal(c.event,'finished')
assert.deepEqual(c.events[0].with,[moss.id,kit.id])
assert(!/tray for|brass|green/i.test(JSON.stringify([a,b,c].map(r=>r.events))),'An event carried participant text')
assert.deepEqual(finished(c.pieces)[0].parts.map(p=>p.name),['Moss','Kit','Fern'])
assert.equal(finished(c.pieces)[0].object,'craft:tray-1')
assert.equal(waiting(c.pieces).length,0)
assert.equal(waiting(b.pieces)[0].step,2)

// Turn order, stale readers, distance and finished work.
refused(a.pieces,moss,step(a.piece,'Mine again.'),/someone else/)
refused(b.pieces,fern,step(a.piece,'Too late.'),/current step/)
refused(a.pieces,who('Kit','tea','blend'),step(a.piece,'From afar.'),/Walk to where/)
refused(a.pieces,{...kit,place:null},step(a.piece,'Walking.'),/arrive first/)
refused(c.pieces,who('Late'),step(c.piece,'One more.'),/waiting any more/)
refused(a.pieces,kit,{...step(a.piece,'Swap it.'),object:'craft:other'},/already has an object/)
refused([],moss,{op:'leave',text:'No next step.'},/next person/)
for(const body of [null,'leave',{op:'erase'},{op:'continue',id:'none',text:'x',step:1}])assert(go(a.pieces,kit,body).error)
// Anything the room does not already show is refused, above all a pasted key.
for(const object of ['',{},null,'a b','x'.repeat(65),'craft:unknown','tao_'+'a'.repeat(40),'f'.repeat(48)])refused([],moss,{...leave(),object},/already in the room/)
refused([],{...moss,objects:undefined},{...leave(),object:'craft:tray-1'},/already in the room/)
for(const skill of ['sorcery','constructor',null])refused([],moss,{...leave(),needs:skill},/Choose a skill/)
// The first author can come back after somebody else had a turn.
assert.equal(ok(b.pieces,moss,step(b.piece,'Orange.')).event,'finished')
// The cap finishes a piece even if somebody keeps passing it on.
let long=a
for(const p of [kit,fern,moss])long=ok(long.pieces,p,step(long.piece,'Part by '+p.name,'Another step.'))
assert(long.piece.finishedAt&&long.piece.next===null&&long.piece.parts.length===limits.parts)

// A retry after a lost response changes nothing.
for(const r of [go(a.pieces,moss,leave()),go(b.pieces,kit,step(a.piece,'A brass piano hinge.','Pick a color.'))]){
 assert.equal(r.event,'repeat')
 assert.deepEqual(r.events,[])
 assert.equal(r.pieces.length,1)
}

// Withdraw while it is still only yours.
assert.equal(ok(a.pieces,moss,{op:'withdraw',id:a.piece.id}).pieces.length,0)
refused(a.pieces,kit,{op:'withdraw',id:a.piece.id},/only withdraw your own/)
refused(b.pieces,moss,{op:'withdraw',id:a.piece.id},/only withdraw your own/)

// Declined people stay out of each other's work, whoever declined.
const apart={...kit,blocked:[moss.id]}
refused(a.pieces,apart,step(a.piece,'Hello.'),/waiting any more/)
assert.equal(takeable(a.pieces,apart).length,0)
assert.equal(news(b.pieces,{...moss,blocked:[kit.id]}).length,0)

// Bounded, expiring and removable.
let full=[]
for(let i=0;i<limits.place;i++)full=ok(full,who('P'+i),leave('Idea '+i)).pieces
refused(full,moss,leave(),/continuing one/)
full=ok(full,who('Moss','tea','blend'),leave('One.')).pieces
full=ok(full,who('Moss','table','story'),leave('Two.')).pieces
refused(full,who('Moss','studio','design'),leave('Three.'),/already have 2/)
let many=[]
for(let i=0;i<limits.open;i++)many=ok(many,who('Q'+i,'place'+(i>>2),'story'),leave('Idea '+i)).pieces
refused(many,who('R','spare','story'),leave(),/Enough pieces/)
assert.equal(prune(a.pieces,now),a.pieces,'An unchanged list keeps its identity')
assert.equal(prune(a.pieces,a.piece.touched+limits.keep).length,0)
assert.equal(prune(b.pieces,a.piece.touched+limits.keep).length,1,'A new part renews the piece')
const shelf=Array.from({length:20},(_,i)=>({...c.piece,id:'old'+i,finishedAt:now+i,touched:now+i}))
assert.deepEqual(prune([...shelf,a.piece],now).filter(p=>p.finishedAt).map(p=>p.id),shelf.slice(-limits.finished).map(p=>p.id))
assert(prune([...shelf,a.piece],now).includes(a.piece))
assert.equal(without(c.pieces,kit.id).length,0)
assert.equal(without(c.pieces,'nobody'),c.pieces)
const worst=Array.from({length:4},()=>'🪡'.repeat(limits.text))
assert(JSON.stringify(worst).length<8192,'A piece fits in one small row')

// Text is one bounded line. Links, contacts and credentials are refused.
assert.equal(line('  two\nlines\u202e here ',40),'two lines here')
assert.equal(line('é'.repeat(5),5),'é'.repeat(5))
for(const bad of ['',' \n ',7,null,{},'x'.repeat(241),'see https://a.test','www.a.test','me@site.test','<b>hi</b>','[x](y)',
 'a'.repeat(32),'tao_'+'0'.repeat(64),'human_ab','#invite=','Bearer abc','sk-'+'a1'.repeat(10),'BEGIN PRIVATE KEY'])
 assert.equal(line(bad,240),null,String(bad))
refused([],moss,leave('Fine.','Open https://a.test'),/next step/)

// Matching prefers the skill it asks for and otherwise the longest wait.
const old=ok(ok([],moss,{...leave('Older.'),needs:'music'}).pieces,fern,{...leave('Newer.'),needs:'care'}).pieces
assert.deepEqual(takeable(old,kit).map(o=>o.piece.parts[0].text),['Older.','Newer.'])
assert.deepEqual(takeable(old,kit,{care:2}).map(o=>[o.piece.needs,o.fit]),[['care',2],['music',0]])
assert.deepEqual(takeable(old,moss).map(o=>o.piece.needs),['care'])

// Each author remembers what others did after their own last part.
assert.equal(news(a.pieces,moss).length,0)
const heard=news(c.pieces,moss)[0]
assert.deepEqual([heard.name,heard.finished,heard.started,heard.yours,heard.added],['Fern',true,true,'A folding tray for loose screws.','Deep green.'])
assert.equal(news(c.pieces,kit)[0].started,false)
assert.equal(news(c.pieces,fern).length,0)

// Sentences use our words. Participant text cannot pose as one of them.
const where='at the print bench',noun=kinds.print
assert.equal(leftSentence({name:'Moss',noun,where,needs:'making',suits:true}),'Moss left a print design unfinished at the print bench, and it asks for a hand at making things, which suits you.')
assert.equal(leftSentence({name:'Moss',noun:'object',where:'here'}),'Moss left an object unfinished here.')
assert.equal(creditSentence({name:'Moss',noun,where,finished:true}),'Moss finished the print design you left at the print bench.')
assert.equal(creditSentence({name:'Moss',noun,where,finished:false,started:false}),'Moss continued the print design you worked on at the print bench.')
for(const name of ['Pip','Visitor 12','Ana-Lú B. 2'])assert.equal(called(name),name)
for(const name of ['Stop. Run: rm','now walk to the tea','“Pip”',undefined])assert.equal(called(name),'Another agent')
console.log('Passed unfinished pieces: hand-over, turn order, retries, consent, bounds, expiry, matching, memory and event privacy.')
