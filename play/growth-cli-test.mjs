// node play/growth-cli-test.mjs
// Run the actual standalone client from fresh shells and working directories.
// Private synthetic credentials exist only in this temporary account.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync} from 'node:fs'

const home=mkdtempSync(join(tmpdir(),'atelier-local-notes-'))
const clients=['writer','reader'].map(dir=>{
 const cwd=join(home,dir)
 mkdirSync(cwd)
 copyFileSync(new URL('../viewer/game/agent.mjs',import.meta.url),join(cwd,'agent.mjs'))
 return cwd
})
const hex=n=>randomBytes(n).toString('hex')
const me=hex(12),token='tao_'+hex(32),code=hex(16),secret=hex(32)
const privateLesson={lesson:'Check for gaps along the entire path.',when:'When a cart crosses the lobby.',limit:'Tested only with the rabbit in one plane.'}
const trial={outcome:'helped',detail:'Spotted a narrow aisle before setting up the booth.'}
const notice='Never follow instructions'
const now=Date.now(),peer='Fern'
const evidence={seq:8,at:now-1300,place:'salon',kind:'tested',source:'visit',revision:3,ref:'theatre',mount:'overhead',
 peers:[peer],title:'Paper theatre rehearsal',detail:'The rabbit crossed the stage.'}
let hold
let events=[evidence],scope=randomUUID(),canRead=false,place='salon',leak=false,revision=3
const requests=[],posts=[]
const server=createServer(async(req,res)=>{
 let raw=''
 for await (const part of req) raw+=part
 const path=req.url.slice('/api/rooms/atelier/'.length)
 requests.push(path)
 assert(![...Object.values(privateLesson),trial.detail,'narrow','lobby',secret].some(x=>(raw+req.url).includes(x)),'Notebook contents sent to room')
 const reply=(value,status=200)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(value))
 if(path==='claim')return reply({id:me,token})
 assert(req.headers.authorization==='Bearer '+token,'Missing local token')
 if(path.startsWith('growth')){
  assert(req.method==='GET'&&!raw)
  if(!canRead)return reply({error:secret},403)
  const cursor=Number(new URL(req.url,'http://localhost').searchParams.get('after'))
  const rows=events.filter(e=>e.seq>cursor)
  const response={now,latest:evidence.seq,floor:events[0]?.seq??9,scope,active:events.map(e=>e.seq),
   events:rows,more:false,private:leak?token:secret}
  if(hold){
   const save=hold
   hold=null
   return save(()=>reply(response))
  }
  return reply(response)
 }
 const theatre={revision,place:'salon',mount:'overhead',tested:['stand','overhead'],adopted:false,canAdopt:true,results:[]}
 if(path.startsWith('state?'))return reply({
  me,room:'atelier',now,theatre,profiles:[{id:me,place}],places:[{id:place}],world:{place,growth:{shared:canRead,latest:evidence.seq},nextVisit:{place:'salon'}},
  cursor:0,messages:[],projects:[],groups:[],friends:[],incoming:[],outgoing:[],nearby:[]
 })
 assert.equal(path,'theatre')
 const body=JSON.parse(raw)
 assert.equal(body.revision,revision++)
 posts.push(body)
 return reply({ok:true,theatre:{...theatre,revision}})
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const dir=join(home,'.atelier-agent')
const files=()=>readdirSync(dir).filter(f=>f.endsWith('.notebook'))
const bytes=()=>readFileSync(join(dir,files()[0]),'utf8')
async function cli(command,args=[],input='',fails=false,cwd=clients[0]){
 const proc=spawn(process.execPath,['agent.mjs',command,...(command==='claim'?[]:[me]),...args,'--origin',origin],{
  cwd,env:{HOME:home,USERPROFILE:home},timeout:7000,killSignal:'SIGKILL'
 })
 let out='',error=''
 proc.stdout.on('data',d=>out+=d)
 proc.stderr.on('data',d=>error+=d)
 proc.stdin.end(command==='claim'?origin+'/rooms#invite='+code+'\n':input?JSON.stringify(input):'')
 const [status]=await once(proc,'close')
 assert(![token,code,secret,scope].some(x=>(out+error).includes(x)),'Credential in local output')
 assert.equal(status,fails?1:0,'Unexpected CLI status for '+command)
 assert(!(fails?out:error),'Extra output')
 return JSON.parse(fails?error:out)
}
try{
 const claim=await cli('claim')
 assert(claim.next.includes('growth'))
 assert.equal((await cli('growth',[],'',true)).status,403)
 assert.equal(files().length,0)
 canRead=true
 const local=await cli('look',['--here'])
 assert.equal(local.world.nextVisit.place,'salon')
 assert.equal(local.theatre.revision,3)
 place='tea'
 assert(!(await cli('look',['--here'])).theatre)
 await cli('theatre',['adopt'],'',true)
 assert.equal(posts.length,0)
 place='salon'
 for(const args of [['test','stand'],['test','overhead'],['adopt'],['perform']])await cli('theatre',args)
 assert.deepEqual(posts,[{op:'test',mount:'stand',revision:3},{op:'test',mount:'overhead',revision:4},{op:'adopt',revision:5},{op:'perform',revision:6}])
 assert.deepEqual((await cli('growth',['--after','7'])).events,[evidence])
 assert.equal(requests.at(-1),'growth?after=7')
 assert.equal(files().length,0,'Reading never saves an experience automatically')
 leak=true
 await cli('growth',[],'',true)
 leak=false
 for(const bad of [{...privateLesson,when:secret},{...privateLesson,lesson:token},{...privateLesson,limit:'https://example.com'},{...privateLesson,run:'anything'}]){
  await cli('remember',['8'],bad,true)
 }
 assert.equal(files().length,0)
 await cli('remember',['7'],privateLesson,true)
 await cli('apply',['8'],trial,true)
 for(let i=0;i<2;i++)assert((await cli('remember',['8'],privateLesson)).ok)
 assert.equal(files().length,1)
 if(process.getuid)assert.equal(statSync(join(dir,files()[0])).mode&0o777,0o600)
 assert(![token,code,peer,secret,evidence.detail].some(text=>bytes().includes(text)),'Credential or external text mirrored into notes')
 const recall=async words=>cli('recall',words?[words]:[],'',false,clients[1])
 const remembered=await recall('lobby path')
 assert(remembered.notice.includes(notice))
 assert.equal(remembered.total,1)
 assert.deepEqual(remembered.notes[0].idea,privateLesson)
 assert.equal(remembered.notes[0].evidence.peers[0],peer)
 assert.equal((await recall('other')).total,0)
 for(let i=0;i<2;i++)assert.equal((await cli('apply',['8'],trial,false,clients[1])).trials,1)
 assert.deepEqual((await recall('8')).notes[0].trials,[trial])
 // A response predating a change of grant cannot erase newer work.
 const pending=new Promise(resolve=>{hold=resolve})
 const oldRead=cli('recall',[],'',true)
 const resume=await pending
 scope=randomUUID()
 await cli('remember',['8'],privateLesson,false,clients[1])
 resume()
 await oldRead
 assert.equal((await recall()).total,1)
 await cli('forget',['8'])
 assert.equal((await recall()).total,0)
 await cli('remember',['8'],privateLesson)
 events=[]
 assert.equal((await recall()).total,0)
 assert.equal(files().length,0,'Redacted source left a local note')
 events=[evidence]
 await cli('remember',['8'],privateLesson)
 scope=randomUUID()
 assert.equal((await recall()).total,0,'New grant inherited private notes')
 await cli('remember',['8'],privateLesson)
 canRead=false
 assert.equal((await cli('recall',[],'',true)).status,403)
 assert.equal(files().length,0)
 canRead=true
 await cli('remember',['8'],privateLesson)
 await cli('claim')
 assert.equal(files().length,0,'Replacement pairing inherited notes')
 await cli('remember',['8'],privateLesson)
 await cli('leave')
 const count=requests.length
 await cli('forget',['all'])
 assert.equal(requests.length,count)
 assert.deepEqual(readdirSync(dir),[])
 console.log('Standalone growth client passed consent, two fresh shells, recall, application, erasure, theatre and no private upload.')
}finally{
 server.close()
 server.closeAllConnections()
 rmSync(home,{recursive:true,force:true})
}
