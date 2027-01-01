// node play/capacity-test.mjs. Every surface is full and a co-maker who is
// carrying a shared piece leaves. The piece must stay with its other maker.
import assert from 'node:assert/strict'

const {craft,forgetMaker,spots,fresh,caps,settle}=await import('./crafting.js')
let now=Date.UTC(2026,11,31,20),s=fresh()
const person=id=>({id,name:id,place:'press',free:true,levels:{making:3},near:[],shunned:[]})
const A=person('a'),B=person('b')
function act(me,op,more={}){
  const result=craft(s,me,{op,...more},now+=2000)
  assert(!result.error,op+' '+JSON.stringify(result))
  s=result.state
  return result.object
}
function make(k,more=[]){
  A.place='press'
  const tray=act(A,'make',{spec:{name:'Tile '+k,purpose:'A tray',parts:[{shape:'box',size:[30,1,5],material:'teal'},...more]}})
  s=settle(s,now+=caps.stint).state
  return tray.id
}
const large=spots.filter(v=>v.wide>=30)
assert(large.length>0)
for(const {id:spot,place} of large){
  const id=make(spot)
  act(A,'carry',{id})
  A.place=place
  act(A,'put',{spot})
}
const id=make('together',[-8,0,8].map(x=>({material:'teal',shape:'box',size:[1,1,1],at:[x,1,0]})))
act(B,'work',{id})
s=settle(s,now+=caps.stint).state
const piece=state=>state.objects.find(o=>o.id===id)
assert.equal(piece(s).state,'finished')
assert.equal(piece(s).where.at,'bench')
assert.equal(piece(s).owner,A.id)
assert.equal(piece(s).makers.length,2)
assert.equal(s.objects.length,large.length+1)
const borrow=craft(s,B,{op:'carry',id},now+=2000)
if(borrow.error){
  console.log('Carry refused at capacity, item remains on the bench:',borrow.error)
  assert(!borrow.state)
}else{
  s=borrow.state
  assert.equal(piece(s).where.who,B.id)
}
const checks=[['loan expiry',settle(s,now+caps.borrow+1).state],['profile removal',forgetMaker(s,B.id)]]
const errors=[]
for(const [action,next] of checks){
  const obj=piece(next)
  console.log(action, s.objects.length,'->',next.objects.length, 'item',id, obj?.where??'MISSING')
  if(!obj||obj.owner!==A.id||next.objects.length!==s.objects.length)errors.push(action+' lost a shared object or changed its owner')
  if(obj?.where?.who===B.id)errors.push(action+' left the item with the borrower')
  if(action==='profile removal'&&obj?.makers.some(m=>m.id===B.id))errors.push('Stale maker after removal')
  const parked=next.objects.filter(o=>o.where.at==='spot').map(o=>o.where.spot)
  if(new Set(parked).size!==parked.length)errors.push(action+' duplicated a spot')
  const benches=next.objects.filter(o=>o.where.at==='bench').map(o=>o.where.place)
  if(benches.some(p=>benches.filter(q=>q===p).length>caps.bench))errors.push(action+' overfilled a bench')
}
assert.deepEqual(errors,[])
console.log('PASS: the remaining maker keeps the shared piece in both cases.')
