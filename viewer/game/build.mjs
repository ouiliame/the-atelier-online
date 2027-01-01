// Only the game and its packed runtime assets are public. Never copy the
// working directory, source recordings, offline build or film into dist.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,rmSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,resolve} from 'node:path'
import {createRequire} from 'node:module'
import {licenses} from '../../atelier/viewer/licenses.mjs'
const kit=createRequire(new URL('../../atelier/viewer/package.json',import.meta.url))
const {build}=kit('esbuild')
const sharp=kit('sharp')
import {packScene} from '../../atelier/viewer/pack-scene.mjs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {field,bounds} from '../../atelier/viewer/field.js'
import faces from '../../atelier/viewer/heads-data.js'
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../..')
const out=resolve(root,'play/dist')
const read=file=>readFileSync(resolve(here,file),'utf8')
const put=(file,data)=>writeFileSync(resolve(out,file),data)
const copy=file=>copyFileSync(resolve(here,file),resolve(out,file.split('/').pop()))
const cache=resolve(root,'work/play/packed.json')
mkdirSync(dirname(cache),{recursive:true})
const manifestKey=['../../atelier/Atelier/Atelier.glb','../../atelier/viewer/pack-codec.mjs','../../atelier/viewer/texture-previews.mjs','../../atelier/viewer/pack-scene.mjs','../../atelier/viewer/field.js'].reduce((h,f)=>h.update(readFileSync(resolve(here,f))),createHash('sha256')).digest('hex')
let manifest=existsSync(cache)?JSON.parse(readFileSync(cache)):null
if(!manifest||manifest.key!==manifestKey||![...manifest.pages,...manifest.textures,manifest.irradiance].every(a=>existsSync(resolve(out,a.path)))){
 rmSync(out,{recursive:true,force:true});mkdirSync(resolve(out,'model'),{recursive:true})
 manifest={key:manifestKey,...packScene(resolve(root,'atelier/Atelier/Atelier.glb'),gunzipSync(Buffer.from(field,'base64')),put)}
 writeFileSync(cache,JSON.stringify(manifest))
}
const {size,pages,irradiance,textures}=manifest
faces.maps=faces.maps.map((url,i)=>{
 const path='model/tone-'+i+'.jpg';put(path,Buffer.from(url.split(',')[1],'base64'));return path
})
const assets={name:'game-assets',setup(api){
 api.onLoad({filter:/\/field\.js$/},()=>({contents:'export const bounds='+JSON.stringify(bounds)+';export let field;export function setIrradiance(data){field=data}'}))
 api.onLoad({filter:/\/heads-data\.js$/},()=>({contents:'export default '+JSON.stringify(faces)}))
 api.onLoad({filter:/\/spatial\.js$/},()=>({contents:read('../../atelier/viewer/spatial.js')
   .replace('return {bus,update,reset:', 'return {bus,piano:emitter(vec(13.62,1.1,-3.65),1.4,1.45),update,reset:')
   .replace('return {root,update,toggle,load,', 'return {studio:()=>({ctx,bus:sound.bus,keyboard:sound.piano}),root,update,toggle,load,')}))
 // Live players take the places of the keyboard, easel and printer operators.
 api.onLoad({filter:/\/life\.js$/},()=>({contents:read('../../atelier/viewer/life.js').replace(/^ for\(const \[i,\{x,z,yaw,kind\}\].*machine.people.*$/m,'').replace('return {day,night,views','return {machine,day,night,views')}))
 api.onLoad({filter:/\/printer\.js$/},()=>({contents:read('../../atelier/viewer/printer.js').replace('return {root,setActive,pose,live,bed,slider,head,reel}', 'return {root,setActive,pose,live,bed,slider,head,reel,update,melt,progress}')}))
 api.onLoad({filter:/\/machines\.js$/},()=>({contents:read('../../atelier/viewer/machines.js').replace('root,pose,views,people,activate','root,pose,views,people,unit,activate')}))
 api.onLoad({filter:/\/web-loader\.js$/},()=>({contents:"import * as T from 'three';\n"+read('../../atelier/viewer/web-loader.js').replace('async function loadRoom(){','export async function loadRoom(progress){').replace(/if\(autoOpen\|\|.*$/m,'progress(pct)').replace('function refineRoom(){','export function refineRoom(model,scene,materials,renderer,paint){').replace('revision++;paint()','paint()')}))
}}
const bundle=entry=>build({absWorkingDir:here,nodePaths:[resolve(root,'atelier/viewer/node_modules')],plugins:[assets],entryPoints:[entry],bundle:true,write:false,minify:true,legalComments:'inline',target:'es2022',define:{LIGHT_FILE:JSON.stringify(irradiance),ROOM_FILES:JSON.stringify(pages),SURFACE_FILES:JSON.stringify(textures),ROOM_SIZE:String(size)}})
const result=await bundle('main.js')
const code=result.outputFiles[0].contents
const hash=createHash('sha256').update(code).digest('hex').slice(0,12)
put('game.js',code)
copy('../../atelier/viewer/redaction.woff2')
copy('../../atelier/viewer/node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')
put('CREDITS.md',read('../../atelier/Atelier/Credits.md').replaceAll('../viewer/Redaction-LICENSE.txt','Redaction-LICENSE.txt'));copy('../../atelier/viewer/Redaction-LICENSE.txt')
copy('_headers')
mkdirSync(resolve(out,'audio'),{recursive:true})
for(const f of ['1','2','3','piano']){
 const name='audio/'+f+'.m4a'
 if(existsSync(resolve(here,name)))put(name,readFileSync(resolve(here,name)))
 else rmSync(resolve(out,name),{force:true})
}

for(const name of ['guide.mp3','bay.mp3'])put('audio/'+name,readFileSync(resolve(here,'audio/'+name)))
const logo=read('../../atelier/viewer/atelier.svg').replaceAll('currentColor','#F8EBDD')
put('atelier.svg',logo)
// The title screen restacks the original monogram and letter outlines.
// Crop the two views from the same SVG as the header and app icons.
const brand=logo.replace(/viewBox="[^"]+"/,'viewBox="-48.05 -114.05 96.1 118.1"')
put('arch.svg',brand)
put('wordmark.svg',logo.replace(/viewBox="[^"]+"/,'viewBox="71 -81 292 27"'))
put('entry.webp',await sharp(resolve(root,'atelier/Atelier/Previews/Studio.jpg')).webp({quality:89}).toBuffer())
put('play.html',read('index.html').replace('<!--preload-->',[irradiance,...pages].map(x=>'<link rel="preload" href="/'+x.path+'" as="fetch" crossorigin="anonymous">').join('\n')).replace('/*design*/',()=>read('game.css')+'\n'+read('fps.css')+'\n'+read('tea.css')).replace('<!--libraries-->',()=>'<script type="text/plain" id="credits">'+licenses+'</script>').replace('game.js','game.js?v='+hash))
const social=(await bundle('social.js')).outputFiles[0].contents
const socialHash=createHash('sha256').update(social).digest('hex').slice(0,12)
put('rooms.js',social)
const styles=['social.css','owner-hud.css','entry-menu.css','studio-events.css','explore.css','agent-marks.css','minimap.css','needs.css','continuity.css','graphics-menu.css','paper-theatre.css','folio.css'].map(read).join('\n')
put('rooms.html',read('social.html').replace('</head>', '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/touch.png"></head>').replace('/*design*/',()=>styles).replace('rooms.js','rooms.js?v='+socialHash).replace('<!--libraries-->',()=>'<script type="text/plain" id="credits">'+licenses+'</script>'))
copyFileSync(resolve(out,'rooms.html'),resolve(out,'index.html'))
for(const [size,file] of [[180,'touch.png'],[192,'icon-192.png'],[512,'icon-512.png']]){
 const mark=await sharp(Buffer.from(brand),{density:900}).resize({height:Math.floor(size*.78)}).png().toBuffer()
 put(file,await sharp({create:{width:size,height:size,channels:4,background:'#240b15'}}).composite([{input:mark}]).png().toBuffer())
}
for(const file of ['agent.mjs','join.md','manifest.webmanifest'])copy(file)
if(process.env.BENCH){
 put('render-bench.js',(await bundle('render-bench.js')).outputFiles[0].contents)
 copy('render-bench.html')
}else for(const file of ['render-bench.js','render-bench.html'])rmSync(resolve(out,file),{force:true})
console.log('Rooms build',socialHash)
console.log('Game build',hash,pages.length,'model parts',textures.length,'high resolution surfaces')
