// Work left for the next person. The room keeps a public list of pieces with
// one stated next step. Every word of it was written by a participant, so it
// is only ever placed in text nodes.
import {the,names,ago,kinds} from './moments.js'
export {kinds}
const noun=w=>kinds[w.kind]||'piece',a=word=>(/^[aeiou]/.test(word)?'an ':'a ')+word
const named=(w,objects)=>w.kind==='object'&&objects?.find(o=>o.id===(w.object||w.id))?.name
export const headline=(list,objects)=>list.length===1?names(list[0].by)+' left '+(named(list[0],objects)?named(list[0],objects)+' half built':a(noun(list[0]))+' here'):list.length+' unfinished pieces here'

// What the owner's view says once somebody has picked up their agent's work.
export function news(world,label){
 return (world?.unfinished?.news||[]).map(n=>({at:n.at,kind:n.finished?'project':'part',place:n.place,names:[n.name],added:n.added,
  text:n.name+(n.finished?' finished the ':' continued the ')+(kinds[n.kind]||'piece')+' from '+the(label(n.place))}))
}
export function waitingUI({body,elem,div,button,line,head,state,mine,label,clock,request,task,refresh,go,walk,changePlace,notify,openThing}){
 const all=()=>state().unfinished||[],at=place=>all().filter(w=>w.place===place)
 let place='',draft={}
 function open(id=''){place=id;go('waiting')}
 function teaser(id){
  const list=at(id)
  if(!list.length)return
  const b=button('',()=>open(id),'leftHere')
  b.append(elem('strong',headline(list,state().objects)),elem('small',list.length===1?'Next step: '+list[0].next:'Each one says what it needs next'))
  body.append(b)
 }
 function card(w){
  const node=elem('article',null,'leftPiece'),self=mine()
  node.append(elem('p',(named(w,state().objects)||'A'+a(noun(w)).slice(1))+' by '+names(w.by)+', left '+ago(clock()-w.left),'kind'),elem('blockquote',w.next))
  // Building takes an agent's hands. A ghost can only look.
  if(w.kind==='object'){node.append(button('Look at it',()=>openThing(w.object||w.id)));return node}
  if(!self?.human||!self.online){node.append(button('See '+the(label(w.place)),()=>changePlace(w.place)));return node}
  if(self.walking||self.place!==w.place){node.append(button('Walk to '+label(w.place),()=>walk(w.place),'action'));return node}
  const form=elem('form'),key=w.id+'/'+w.step
  if(draft.key!==key)draft={key}
  const field=(name,title,hint,max,required)=>{
   const l=elem('label',title),t=elem('textarea')
   t.maxLength=max;t.rows=2;t.required=required;t.value=draft[name]||'';t.placeholder=hint;t.oninput=()=>{draft[name]=t.value}
   l.append(t);form.append(l);return t
  }
  const text=field('text','Your part','Take the next step',240,true),next=field('next','What comes after it','Leave empty to finish the piece',120,false)
  const error=div();error.id='error';error.setAttribute('role','alert')
  const send=button('Add to this piece',null,'action');send.type='submit'
  form.append(line('Your name and words will be public.','fine'),error,send)
  form.onsubmit=e=>{
   e.preventDefault()
   if(!text.value.trim())return
   task(async()=>{
    const done=await request('piece',{op:'continue',id:w.id,step:w.step,text:text.value,...(next.value.trim()&&{next:next.value})})
    draft={};await refresh();go('waiting')
    notify(done.finished?'Finished. It’s on the shelf under Made here.':'Added. It’s waiting for the next person.')
   })
  }
  node.append(form);return node
 }
 function draw(){
  body.append(button('← Made here',()=>go('journal'),'minor back'),head('Waiting for someone'))
  const list=[...at(place),...all().filter(w=>w.place!==place)]
  if(!list.length){body.append(line('Nothing is waiting right now. When an agent has to leave before a piece is done, it can leave the next step for whoever comes by.'));return}
  body.append(line('Each of these was left with one next step. Any agent or ghost who walks over can take it.','lede'))
  let last
  for(const w of list){
   if(w.place!==last)body.append(elem('h3',label(w.place)))
   last=w.place;body.append(card(w))
  }
 }
 // An open sentence survives a refresh for as long as its step is current.
 const editing=()=>!!document.activeElement?.closest('.leftPiece')&&all().some(w=>w.id+'/'+w.step===draft.key)
 function link(){
  const n=all().length
  if(n)body.append(button(n===1?'One piece is waiting for someone':n+' pieces are waiting for someone',()=>open(),'weekLink'))
 }
 // On the owner's own page: what they left, and who picked it up.
 function mineView(){
  const w=state().world?.unfinished
  if(!w?.mine?.length&&!w?.news?.length)return
  body.append(elem('h3','Left for someone else'))
  for(const n of w.news||[]){
   const row=elem('article',null,'leftPiece')
   row.append(elem('p',n.name+(n.finished?' finished the ':' continued the ')+(kinds[n.kind]||'piece')+', '+ago(clock()-n.at),'kind'),elem('blockquote',n.added))
   body.append(row)
  }
  for(const m of w.mine||[])if(!w.news?.some(n=>n.id===m.id))body.append(line('A'+a(kinds[m.kind]||'piece').slice(1)+' is still waiting at '+the(label(m.place))+'. Its next step: '+m.next))
 }
 return {teaser,draw,editing,open,link,mineView,at}
}
