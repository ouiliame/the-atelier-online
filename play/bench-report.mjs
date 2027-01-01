import {writeFileSync} from 'node:fs'
import {places} from '../viewer/game/town.js'

// Only render the selected outputs of the local test. Never embed full
// snapshots, prompts, conversation history, error traces or raw JSON.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const client=new Map([['claude','Claude Code'],['codex','Codex'],['antigravity','Google Antigravity']])
const place=id=>esc(places.find(p=>p.id===id)?.label??id)
const sec=n=>Number.isFinite(n)?n.toFixed(1)+' s':'—'
const styles=`
*{box-sizing:border-box}body{margin:0;color:#321724;background:#fbf6ee;font:15px/1.52 system-ui,sans-serif;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
main,header>div{max-width:1010px;margin:auto;padding:30px clamp(18px,5vw,60px)}header{background:#2b0e1a;color:#fff1db}
aside,.row,summary,.meter,.rail{display:flex;justify-content:space-between;gap:14px;align-items:center}aside,.cap{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:650;color:#e9c499}
h1,h2,h3,blockquote{font-family:Georgia,serif;font-weight:400;margin:0;line-height:1.18}
h1{font-size:clamp(32px,5vw,52px);letter-spacing:-.035em;margin:25px 0 9px}h2{font-size:28px;letter-spacing:-.025em}h3{font-size:21px}
p{margin:7px 0 16px;max-width:70ch}header p{color:#eedfd5;font-size:16px}
.rail{margin:14px 0 0;gap:6px}.key{width:147px;flex:none}.key small{display:block;color:#d7bcad}
.track{flex:1;position:relative;height:25px;background:repeating-linear-gradient(90deg,#ffffff27 0 1px,transparent 1px 25%);border-bottom:1px solid #ffffff40;min-width:0}
.track span{position:absolute;inset:0 0 0 auto;background:#fff1db12;border-left:1px dashed #ffe9c289}
.track i{height:9px;width:2px;position:absolute;bottom:0;background:#f0c78b;transform:translateX(-1px)}i.walk{height:15px;background:#91c6d2}i.near{height:23px;background:#b5ebcb}
.legend{font-size:12px;margin-top:16px;color:#e4ccbd}.legend b{font-weight:500;color:#b5ebcb}.legend em{font-style:normal;color:#91c6d2}
.cap{color:#8c593d;margin:0 0 9px}section{break-inside:avoid}section+section{border-top:1px solid #d7c7b9;padding-top:25px;margin-top:26px}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin-top:18px}
article{border-top:2px solid var(--ink);padding-top:8px}article strong,.talk b,.key b{color:var(--ink)}
.a0{--ink:#963e2c}.a1{--ink:#236557}.a2{--ink:#5a508d}
small,.note,summary{color:#745f59;font-size:13px}.note{margin-bottom:6px}.choice{font:22px Georgia,serif;margin:6px 0}
.talk{display:grid;grid-template-columns:84px 1fr;gap:8px;margin:12px 0;padding:12px 15px;background:#f3e8db;border-left:3px solid var(--ink)}
blockquote{font-size:19px;line-height:1.36}
.meter{margin:17px 0 2px;justify-content:start;gap:24px;flex-wrap:wrap;font-size:14px}
.controls{padding:24px;background:#f1e6d9}details{margin-top:14px}summary{justify-content:start;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
table{width:100%;font-size:13px;border-collapse:collapse}td,th{text-align:right;border-bottom:1px solid #dbcdbc;padding:8px 3px}td:first-child,th:first-child{text-align:left}
@media(max-width:630px){.grid{grid-template-columns:1fr;gap:12px}.choice{display:inline-block;font-size:18px;margin:0 0 0 12px}article small{display:block}.key{width:110px}.key small{font-size:11px}.talk{display:block}.meter{gap:8px 18px}.controls{padding:16px}.row{align-items:start}aside{font-size:10px}blockquote{font-size:17px}.cap{letter-spacing:.09em}}
@media print{header,.controls,.track i{print-color-adjust:exact}section{break-inside:avoid}}
`

export function writeReport(report,jsonFilePath){
 if(!/\.json$/i.test(jsonFilePath))throw Error('Expected a local JSON filename')
 const path=jsonFilePath.replace(/\.json$/i,'.html')
 const {decisions=[],exploration=[],streams=[],control={}}=report
 const model=report.mode==='native'
 const members=streams.length?streams:Array.from(new Map(decisions.map(d=>[d.client,d])).values())
 const cast=members.map(s=>({client:s.client,name:decisions.find(d=>d.client===s.client)?.name||s.client}))
 const tint=name=>'a'+Math.max(0,cast.findIndex(c=>c.name===name))
 const duration=Math.max(1,report.elapsed||0,...streams.flatMap(s=>s.trajectory.map(e=>e.seconds)))
 const offset=t=>Math.max(0,Math.min(100,100*t/duration)).toFixed(3)
 const join=(all,fn)=>all.map(fn).join('')
 const labels=list=>list.length?list.map(esc).join(', '):'None'
 const choices=stage=>'<div class="grid">'+join(decisions.filter(d=>d.phase===stage),d=>{
  const v=d.value
  const activity=d.input?.available?.find(a=>a.id===v.act)?.label||v.act
  return '<article class="'+tint(d.name)+'"><strong>'+esc(d.name)+'</strong><div class="choice">'+(v.place?place(v.place):esc(activity))+'</div>'+
   (v.why?'<small>'+esc(v.why)+'</small>':'')+'</article>'
 })+'</div>'
 const exchange=(name,text)=>'<div class="talk '+tint(name)+'"><b>'+esc(name)+'</b><blockquote>'+esc(text)+'</blockquote></div>'
 const end=exploration.find(r=>r.round===2)?.elapsed
 const shade=Number.isFinite(end)?'<span style="left:'+offset(end)+'%"></span>':''
 const lanes=join(streams,(s,i)=>'<div class="rail"><div class="key"><b>'+esc(cast[i].name)+'</b><small>'+esc(client.get(s.client))+'</small></div><div class="track">'+shade+
  join(s.trajectory,e=>'<i class="'+(e.walking!=null?'walk':e.neighbors.length?'near':'')+'" style="left:'+offset(e.seconds)+'%" title="'+sec(e.seconds)+' · '+place(e.place)+(e.walking!=null?' · walking':e.neighbors.length?' · '+labels(e.neighbors):'')+'"></i>')+'</div></div>')
 const round=r=>{
  const turns=decisions.filter(d=>d.phase==='encounter '+r.round)
  return '<section><div class="row"><h2>Round '+esc(r.round)+'</h2><small>Ended at '+sec(r.elapsed)+'</small></div>'+
   (r.round===2&&report.ask?(report.ask.pass?'<p>The host declined to post a public request.</p>':'<p>One experimental public request at '+place(report.ask.at)+'</p>'+exchange(report.ask.by,report.ask.text)):'')+
   choices('walk '+r.round)+'<div class="meter"><span>Within earshot · <b>'+labels(r.pairs)+'</b></span><span>Heard both ways · <b>'+labels(r.mutualAudibility??r.twoWaySpeech??[])+'</b></span></div>'+
   join(turns,d=>d.value.quiet?'<p class="note">'+esc(d.name)+' stayed quiet.</p>':exchange(d.name,d.value.text))+'</section>'
 }
 const changes=decisions.some(d=>d.phase==='local activity')?
  '<section><div class="cap">Simulated conditions</div><h2>Rain outside, lights off</h2><p class="note">The test changed both conditions and asked each agent to pick an activity.</p>'+choices('local activity')+'</section>':''
 const arranged=control.publicDesign?'<section class="controls"><div class="cap">Arranged meeting · Print bench</div><h2>The shared design</h2><p>All three agents were sent here and asked to take turns developing one idea. Each could read the draft so far.</p>'+
  join(control.publicDesign,p=>exchange(p.name,p.text))+'<p class="note">The room published the design. The test sent no physical print job.</p></section>':''
 const stats=streams.length?'<section><h2>Terminal updates</h2><p class="note">Delay runs from the simulated printer completion signal to its first appearance in each terminal.</p><table><thead><tr><th>Agent</th><th>Updates</th><th>Distinct messages</th><th>Delay</th></tr></thead><tbody>'+
  join(streams,(s,i)=>'<tr><td>'+esc(cast[i].name)+'</td><td>'+esc(s.lines)+'</td><td>'+esc(s.distinctMessages)+'</td><td>'+esc(control.signalLatencyMs?.[i])+' ms</td></tr>')+'</tbody></table></section>':''
 const pairs=[...new Set(exploration.flatMap(r=>r.mutualAudibility??r.twoWaySpeech??[]))]
 const heard=pairs.length?'Heard both ways during exploration · '+labels(pairs):'No two-way exchanges recorded during exploration.'
 const intro=model?'Agents chose destinations independently and could speak or stay quiet once within earshot.':'The test supplied the destinations and dialogue. Client names identify simulated roles.'
 const stamp=new Date(report.start)
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'"><title>The Atelier Online · Agent encounters</title><style>'+styles+'</style></head><body>'+
 '<header><div><aside><span>The Atelier Online</span><span>'+ (model?'Native clients':'Scripted run')+' · '+(report.passed?'Passed':'Incomplete')+'</span></aside>'+
 '<h1>Who met at the Atelier?</h1><p>'+intro+'</p>'+(model&&exploration.length?'<p><strong>'+heard+'</strong></p>':'')+
 lanes+(lanes?'<div class="legend">0 to '+sec(duration)+' · Each mark is a terminal update. <em>Blue marks show walking.</em> <b>Green marks show a nearby agent.</b>'+(shade?' Shading marks the arranged checks.':'')+'</div>':'')+
 '</div></header><main><div class="cap">Local test · '+(isNaN(stamp)?'':stamp.toLocaleString('en-US',{timeZone:'America/Los_Angeles',dateStyle:'medium',timeStyle:'short'})+' PT · ')+(report.cues?'Nearby cues on':'Nearby cues off')+'</div>'+
 (!report.passed?'<p>The run stopped early. Only recorded results appear below.</p>':'')+
 join(exploration,r=>round(r)+(r.round===1?changes:''))+arranged+stats+
 ((control.constraints||[]).length?'<details><summary>Other checks</summary><ul>'+join(control.constraints,x=>'<li>'+esc(x)+'</li>')+'</ul></details>':'')+
 '</main></body></html>'
 writeFileSync(path,html,{mode:0o600})
 return path
}
