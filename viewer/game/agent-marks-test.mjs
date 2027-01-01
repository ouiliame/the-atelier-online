// Node-only. Exercise the same paths at the 16 px chat size and check that
// the provider never comes from untrusted name or message text.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {markAgent} from './agent-marks.js'

const sharp=createRequire(new URL('../../atelier/viewer/package.json',import.meta.url))('sharp')
const node=()=>({
 children:[],attrs:{},
 setAttribute(k,v){this.attrs[k]=v},
 append(n){this.children.push(n)},
 prepend(n){this.children.unshift(n)}
})
globalThis.document={createElementNS(ns,tag){
 assert.equal(ns,'http://www.w3.org/2000/svg')
 assert(['svg','path','image'].includes(tag))
 return {...node(),tag}
}}
for(const person of [null,{human:true,controller:'Codex'},{name:'Claude Code'},{controller:'Resident'},
 {controller:'App'},{controller:'__proto__'},{controller:'<img>'}]){
 const n=node()
 assert.equal(markAgent(n,person),n)
 assert.deepEqual(n.children,[])
}
const marks=new Map()
for(const controller of ['Codex','Claude Code','Antigravity','ChatGPT','Gemini','Grokbot','Muse']){
 const n=node()
 n.append('Jun')
 assert.equal(markAgent(n,{controller}),n)
 const [icon,name]=n.children
 assert.equal(name,'Jun')
 assert.equal(icon.tag,'svg')
 assert.equal(icon.attrs['aria-hidden'],'true')
 const speech=markAgent(node(),{controller},true).children[0]
 assert.equal(speech.attrs.role,'img')
 assert(speech.attrs['aria-label'].includes(controller))
 assert.equal(speech.attrs.focusable,'false')
 const art=icon.children[0]
 let img
 if(controller==='Grokbot'){
  assert.equal(art.tag,'image')
  assert.match(art.attrs.href,/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/)
  img=sharp(Buffer.from(art.attrs.href.split(',')[1],'base64')).resize(16,16)
  marks.set(controller,art.attrs.href)
 }else{
  const path=art.attrs.d
  assert.match(path,/^M[A-Za-z0-9 ,.-]+[zZ]$/)
  marks.set(controller,path)
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="'+icon.attrs.viewBox+'"><path d="'+path+'"/></svg>'
  img=sharp(Buffer.from(svg))
 }
 const alpha=await img.extractChannel('alpha').raw().toBuffer()
 assert(alpha.filter(a=>a>90).length>40,controller)
 assert(alpha.filter(a=>a<20).length>40,controller)
}
assert.equal(marks.get('ChatGPT'),marks.get('Codex'))
assert.equal(new Set(marks.values()).size,6)
console.log('Seven provider labels passed for local artwork, fallback, chat labels and nameplate accessibility.')
