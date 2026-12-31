import * as T from 'three'
import {footprint} from './floor.js'
import {visible,rules} from './pulse.js'

const $=id=>document.getElementById(id)
const {max,min,round,ceil,sin,cos,hypot,PI}=Math
const text=(id,v)=>{const o=$(id);if(o.textContent!==String(v))o.textContent=v}
const show=(id,on)=>$(id).hidden=!on
const name=p=>p?.name||'Coworker'
const el=(tag,value='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=value;return n}
const place=p=>p.x<17?'Worktables':p.x>41?'Tea lounge':p.x>33?'Event space':p.x>27?'Salon':p.z< -14?'Workshop':p.x>=21&&p.z< -8?'Kitchen':p.z> -6?'Dining room':'Commons'
const compass=new T.Vector3()
function floorPlan(){
 const c=el('canvas');c.width=980;c.height=409
 const g=c.getContext('2d')
 g.scale(20,20);g.fillStyle='#573940';g.fillRect(0,0,49,20.45)
 g.strokeStyle='#ffdb99';g.lineWidth=.1;g.strokeRect(0,0,49,20.45)
 for(const {x,z,u,v,c,s,r} of footprint){
  if(r&&r<.36)continue
  g.save();g.translate(x,-z);g.rotate(Math.atan2(s,c))
  const wall=min(u,v)>.95||u>.31&&Math.abs(u-v)<.01
  g.fillStyle=wall?'#180e17':'#b48a76'
  g.fillRect(-u-r,-v-r,2*(u+r),2*(v+r))
  g.restore()
 }
 return c
}

export function hud(){
 const root=$('arenaHUD')
 root.innerHTML=`
  <div class="mask"></div><div id="bleed"></div><div id="hitSide" hidden></div>
  <div id="pTags"></div>
  <div id="radar"><canvas id="sweep" width="300" height="300"></canvas><b id="pZone"></b></div>
  <button id="roundBar" aria-label="Scoreboard"><span><b id="pScore">0</b>YOU</span><div><strong id="pTime"></strong><small>FIRST TO ${rules.limit}</small></div><span><b id="pLead">0</b>LEAD</span></button>
  <button id="pauseGame" aria-label="Match menu"><svg viewBox="0 0 24 24"><path d="M7 5v14M17 5v14" stroke-width="4"/></svg></button>
  <div id="killFeed"></div>
  <div id="reticle"><u></u><u></u><u></u><u></u><b></b></div>
  <svg id="hitMark" viewBox="0 0 48 48"><path d="M6 6l10 10m16 16 10 10M6 42l10-10m16-16L42 6"/></svg>
  <div id="pState"></div>
  <div id="fragCall" hidden><b id="pFrag"></b><span id="pStreak"></span></div>
  <div id="pLife"><div><svg viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="currentColor" stroke="none"/></svg><strong id="hpValue"></strong></div><div id="hpTrack"><div></div></div></div>
  <div id="pAmmo"><small>ATELIER &nbsp;/&nbsp; PULSE</small><div><strong id="ammoValue"></strong><span> / ${rules.mag}</span></div><div id="chargeTrack"><div></div></div></div>
  <div id="keyTips"></div>
  <div id="pTouch"><div id="pStick"><div></div></div>
   <button id="touchReload" aria-label="Reload"><svg viewBox="0 0 24 24"><path d="M20 8a9 9 0 1 0 .7 7 M20 3v6h-6"/></svg></button>
   <button id="touchAim" aria-label="Aim"><svg><use href="#i-frag"/></svg></button>
   <button id="touchFire" aria-label="Fire">Fire</button>
  </div>
  <div id="down" hidden><small id="pKiller"></small><h2 id="pReturn"></h2></div>
  <div id="leaders" hidden><div><small id="pRound">AFTER HOURS</small><h2 id="pResult">Standings</h2>
   <div class="scoreline tableHead"><span>Coworker</span><span>Frags</span><span>Deaths</span></div>
   <div id="ranks"></div><small id="nextMatch"></small></div></div>
  <div id="gameMenu" hidden><div><small>THE ATELIER ONLINE</small><h2 id="gameTitle">After Hours</h2>
   <p id="menuCopy"></p>
   <button id="backIn" class="primary">Resume</button><button id="lookLock">Mouse capture on</button>
   <label id="sensitivity">Look speed<input type="range" id="sens" min="0.35" max="2.6" value="1" step=".05"></label>
   <button id="sfx">Sound on</button><button id="copyArena">Copy match link</button><button id="exitArena">Leave for the studio</button>
  </div></div>
 `
 const radar=$('sweep').getContext('2d'),plan=floorPlan()
 const tags=$('pTags'),pop=$('fragCall'),marker=$('hitMark'),feed=$('killFeed')
 let hit=0,score=0,hurt=0,streak=0,tagAt=-1e4,filter='',wasDead=false,first=0
 const makeTag=p=>{
  const tag=el('div','','fragTag')
  tag.append(el('b',name(p)),el('span'))
  tags.append(tag)
  return tag
 }
 function register(shot,p,q,me){
  const t=performance.now()
  if(p===me&&shot.damage){
   hit=t;marker.classList.toggle('good',!!shot.frag)
  }
  if(q===me&&shot.damage){
   hurt=t
   $('hitSide').style.transform='rotate('+Math.atan2(-(shot.x-me.x)*cos(me.yaw)+(shot.z-me.z)*sin(me.yaw),(shot.x-me.x)*sin(me.yaw)+(shot.z-me.z)*cos(me.yaw))+'rad)'
  }
  if(!shot.frag)return
  const l=el('div')
  l.append(el('b',name(p),p===me?'you':''),el('span','✦'),el('b',name(q),q===me?'lost':''))
  feed.prepend(l);setTimeout(()=>l.remove(),4400)
  while(feed.children.length>4)feed.lastChild.remove()
  if(p===me){
   score=t;streak++
   text('pFrag','Fragged '+name(q))
   text('pStreak',streak>1?streak+' in a row':'+1 frag')
  }
  if(q===me){streak=0;text('pKiller','Fragged by '+name(p))}
 }
 function scan(me,others,t){
  const g=radar,c=cos(me.yaw),s=sin(me.yaw)
  g.clearRect(0,0,300,300)
  g.save();g.beginPath();g.arc(150,150,148,0,2*PI);g.clip()
  g.translate(150,150)
  g.save();g.transform(-c,-s,-s,c,0,0)
  g.globalAlpha=.8
  g.drawImage(plan,-me.x*15,me.z*15,49*15,20.45*15)
  g.restore()
  g.fillStyle='#ffdfad34';g.beginPath();g.moveTo(0,0);g.arc(0,0,150,-2.25,-.89);g.fill()
  g.strokeStyle='#fff3de44';g.lineWidth=1.6;g.beginPath();g.arc(0,0,84,0,2*PI);g.stroke()
  g.fillStyle='#bbfff1';g.beginPath();g.moveTo(0,-16);g.lineTo(-11,10);g.lineTo(0,6);g.lineTo(11,10);g.fill()
  for(const p of others){
   if(!p.hp||!p.seen&&t-p.lastFire>1100)continue
   const x=p.rx-me.x,z=p.rz-me.z,d=hypot(x,z)
   if(d>15&&!p.seen)continue
   const scale=min(15,134/max(.01,d))
   const dx=(-x*c+z*s)*scale,dy=-(x*s+z*c)*scale
   g.fillStyle='#ff7656';g.strokeStyle='#401015';g.lineWidth=3
   g.beginPath();g.arc(dx,dy,8.5,0,PI*2);g.fill();g.stroke()
   if(t-p.lastFire<670){g.strokeStyle='#ffa27c';g.lineWidth=2;g.beginPath();g.arc(dx,dy,13+(t-p.lastFire)*.04,0,PI*2);g.stroke()}
  }
  g.restore()
 }
 function ranks(state,me,now){
  const {players,intermission,winner,round,end}=state
  const list=[...players].sort((a,b)=>b.frags-a.frags||a.deaths-b.deaths)
  const key=JSON.stringify([round,intermission,winner,list.map(p=>[p.id,p.frags,p.deaths])])
  if(key!==filter){
   filter=key
   const victor=players.find(p=>p.id===winner)
   text('pRound','After Hours  /  Round '+round)
   text('pResult',intermission?(victor?victor.id===me.id?'You win':name(victor)+' wins':'Round over'):'Standings')
   $('ranks').replaceChildren(...list.map(p=>{
    const line=el('div','','scoreline'+(p.id===me.id?' own':''))
    const who=el('span',name(p))
    if(p.bot||p.id===me.id)who.append(el('small',p.bot?'AI':'YOU'))
    line.append(who,el('span',p.frags),el('span',p.deaths));return line
   }))
  }
  text('nextMatch',intermission?'Next round in '+max(0,ceil((end-now)/1000))+'s':'Free-for-all   /   First to '+rules.limit)
 }
 function draw({t,now,me,others,camera,state,aim,board,kick,ammo,reload,menu}){
  if(!first)first=t
  if(me.hp<=0&&!wasDead)streak=0
  wasDead=me.hp<=0
  const between=state.intermission,dead=me.hp<=0
  show('leaders',!menu&&(board||between))
  if(board||between)ranks(state,me,now)
  show('down',dead&&!between&&!menu&&!board)
  if(dead)text('pReturn','Back in '+max(1,ceil((me.respawn-now)/1000)))
  const alive=!dead&&!between&&!menu&&!board
  show('pTouch',alive)
  for(const id of ['pLife','pAmmo','pState','reticle'])show(id,alive)
  const time=max(0,ceil((state.end-now)/1000))
  text('pTime',Math.floor(time/60)+':'+String(time%60).padStart(2,'0'))
  text('pScore',me.frags)
  text('pLead',max(...state.players.map(o=>o.frags)))
  text('pZone',place(me))
  text('hpValue',me.hp)
  $('pLife').classList.toggle('critical',me.hp<36)
  $('hpTrack').firstChild.style.transform='scaleX('+me.hp/rules.hp+')'
  $('chargeTrack').firstChild.style.transform='scaleX('+(reload||ammo/rules.mag)+')'
  text('ammoValue',String(ammo).padStart(2,'0'))
  $('pAmmo').classList.toggle('critical',ammo<6)
  const shield=me.shield>now
  text('pState',reload?'Recharging':shield?'Shielded':ammo<5?'Reload':'')
  const ret=$('reticle')
  ret.style.setProperty('--spread',(aim?4:8)+kick*6+'px')
  ret.style.opacity=reload?.24:1
  marker.style.opacity=hit?max(0,1-(t-hit)/235):0
  $('bleed').style.opacity=hurt?max(0,1-(t-hurt)/540):0
  show('hitSide',alive&&hurt&&t-hurt<920)
  pop.hidden=!alive||!score||t-score>1600
  show('keyTips',alive&&t-first<7000)
  if(t-tagAt>95){
   tagAt=t
   for(const p of others)p.seen=p.hp>0&&visible(me,p)
   scan(me,others,t)
  }
  for(const p of others){
   if(!p.tag)p.tag=makeTag(p)
   const tag=p.tag
   compass.set(p.rx,1.94,p.rz).project(camera)
   const d=hypot(p.rx-me.x,p.rz-me.z)
   tag.hidden=!alive||!p.seen||p.hp<=0||compass.z>1||compass.z<0||Math.abs(compass.x)>1.05||Math.abs(compass.y)>1.1||d>24
   if(tag.hidden)continue
   tag.style.transform='translate(-50%,-100%) translate('+round(innerWidth*(.5+.5*compass.x))+'px,'+max(38,round(innerHeight*(.5-.5*compass.y)))+'px) scale('+min(1,max(.76,1.12-d*.022))+')'
   tag.classList.toggle('protected',p.shield>now)
   tag.lastChild.style.width=p.hp+'%'
  }
 }
 return {register,draw,reset(){streak=hit=score=hurt=0;feed.replaceChildren();text('pKiller','');filter=''}}
}
