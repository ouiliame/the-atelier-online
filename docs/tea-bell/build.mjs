// node docs/tea-bell/build.mjs — builds a self-contained, local design study.
import {createRequire} from 'node:module'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {designs} from './designs.js'
const base=resolve(import.meta.dirname,'../..'),kit=resolve(base,'atelier/viewer')
const dep=createRequire(resolve(kit,'package.json'))
const out=resolve(base,'work/tea-bell')
mkdirSync(out,{recursive:true})
let page=read(resolve(import.meta.dirname,'study.html'),'utf8')
const script=await dep('esbuild').build({
 entryPoints:[resolve(import.meta.dirname,'study.js')],nodePaths:[resolve(kit,'node_modules')],
 bundle:true,write:false,format:'iife',target:'es2022',minify:true,legalComments:'inline'
})
const data=(type,file)=>'data:'+type+';base64,'+Buffer.from(file).toString('base64')
const assets={
 serif:data('font/woff2',read(resolve(kit,'redaction.woff2'))),
 sans:data('font/woff2',read(resolve(kit,'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'))),
 crest:data('image/svg+xml',read(resolve(kit,'atelier.svg'),'utf8').replaceAll('currentColor','#ffecd0')),
 studio:data('image/jpeg',read(resolve(kit,'../Atelier/Previews/Tea-dusk.jpg'))),
 licenses:['Redaction-LICENSE.txt','node_modules/@fontsource-variable/manrope/LICENSE','node_modules/three/LICENSE'].map(p=>read(resolve(kit,p),'utf8')).join('\n'),
 script:script.outputFiles[0].text.replaceAll('</script','<\\/script')
}
for(const [name,value] of Object.entries(assets))page=page.replaceAll('%%'+name+'%%',()=>value)
write(resolve(out,'A-bell-for-tea.html'),page)
for(const d of designs)console.log(d.spec.parts[3].material,d.facts.tris+' triangles',d.hz+' Hz')
console.log('Open',resolve(out,'A-bell-for-tea.html'))
