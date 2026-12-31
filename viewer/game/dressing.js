// What people leave behind between gatherings. Every book, print, mug and
// coat here shares one material and one painted sheet, so a whole end of the
// loft is a single draw. Nothing on the floor stands outside the furniture
// already in floor.js, and nothing takes a display spot or a workbench from
// crafted.js, where agents set down their own work. Positions are world metres, X and Z, with Y up.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {tools} from '../../atelier/viewer/decor.js'
import {drawPlan} from './routes.js'
import {workingPlan} from './boards.js'

const {PI,sin,cos,abs,min,max}=Math,tau=2*PI,golden=2.39996
const cream=0xf0e6d2,ink=0x26262a,steel=0xb9bcbe,brass=0xb98b52,oak=0xb08657,walnut=0x5d3d2a
const burgundy=0x7c2436,ochre=0xc38a35,sage=0x64826b,rust=0xb1532f,navy=0x2c4258
const hand='"Bradley Hand","Segoe Print",cursive',serif='Atelier,Georgia,serif'
const hex=c=>'#'+c.toString(16).padStart(6,'0')

function sequence(seed){
 let n=seed>>>0
 return (a=0,b=1)=>{
  n=(Math.imul(n,1664525)+1013904223)>>>0
  return a+(b-a)*n/4294967296
 }
}

// ---- The painted sheet ----
// Each entry is width, height and a painter in those units. A jigsaw and a
// taped page need holes and torn corners, so paint starts out transparent.
function pencil(g,seed=4){
 const R=sequence(seed)
 const line=(pts,c='#3a3a40',w=2)=>{
  g.strokeStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin='round'
  for(let k=0;k<2;k++){
   g.globalAlpha=k?.35:.9;g.beginPath()
   for(const [i,[x,y]] of pts.entries())g[i?'lineTo':'moveTo'](x+R(-.7,.7)*(k+.5),y+R(-.7,.7)*(k+.5))
   g.stroke()
  }
  g.globalAlpha=1
 }
 const arc=(x,y,r,h=r,a=0,b=tau,c,w)=>line(Array.from({length:33},(_,i)=>{
  const t=a+(b-a)*i/32
  return [x+r*cos(t),y+h*sin(t)]
 }),c,w)
 const hatch=(x,y,w,h,c='#3a3a40',gap=7)=>{for(let i=0;i<w;i+=gap)line([[x+i,y+h],[x+i+h*.4,y]],c,1)}
 return {line,arc,hatch,R}
}
const fill=(g,c,x=0,y=0,w=g.w,h=g.h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
function say(g,text,x,y,size,c='#2b2e36',font=hand,width=999,align='left',style=''){
 g.fillStyle=c;g.textAlign=align;g.font=(style&&style+' ')+size+'px '+font
 g.fillText(text,x,y,width);g.textAlign='left'
}
const written=(g,rows,x,y,size,gap,c,width)=>rows.forEach((row,i)=>say(g,row,x,y+gap*i,size,c,hand,width))

// Snapshots of the room rather than of anybody in it.
const moments=[
 ['first fog',(g)=>{
  const s=g.createLinearGradient(0,0,0,160);s.addColorStop(0,'#8fa3ad');s.addColorStop(1,'#e9e2d2');fill(g,s,0,0,160,160)
  for(let i=0;i<9;i++)fill(g,'#5a6b76'+(i%2?'aa':'77'),i*18,62+((i*37)%41),16,120)
  for(let i=0;i<5;i++)fill(g,'#f2ede255',0,84+i*17,160,9)
 }],
 ['long table',(g)=>{
  fill(g,'#35241d',0,0,160,160);g.fillStyle='#6b4a34';g.beginPath();g.moveTo(58,0);g.lineTo(102,0);g.lineTo(150,160);g.lineTo(10,160);g.fill()
  fill(g,'#7c2436',74,0,12,160)
  for(let i=0;i<5;i++)for(const s of [-1,1]){g.fillStyle='#efe4cd';g.beginPath();g.ellipse(80+s*(16+i*7),18+i*31,6+i*2,3+i*1.4,0,0,tau);g.fill()}
 }],
 ['moon lamp!',(g)=>{
  const s=g.createRadialGradient(80,84,8,80,84,96);s.addColorStop(0,'#ffe7ae');s.addColorStop(.34,'#e9a94f');s.addColorStop(.4,'#6b3420');s.addColorStop(1,'#1b1215');fill(g,s,0,0,160,160)
  for(let i=0;i<9;i++){g.fillStyle='#c9893f66';g.beginPath();g.arc(62+(i*29)%40,66+(i*17)%38,3+i%4,0,tau);g.fill()}
 }],
 ['tea, late',(g)=>{
  fill(g,'#5a1f29',0,0,160,160);for(let i=0;i<16;i++){g.strokeStyle='#c39a5a88';g.beginPath();g.ellipse(20+(i%4)*42,20+(i>>2)*42,12,7,.7,0,tau);g.stroke()}
  fill(g,'#231a18',34,46,92,70);for(const [x,y,r] of [[62,82,15],[92,70,7],[100,92,7],[82,102,7]]){g.fillStyle='#a5764c';g.beginPath();g.arc(x,y,r,0,tau);g.fill();g.fillStyle='#d6b06a';g.beginPath();g.arc(x,y,r*.6,0,tau);g.fill()}
 }],
 ['encore',(g)=>{
  fill(g,'#251a22',0,0,160,160);for(let i=0;i<10;i++)fill(g,'#f3ead8',i*17-4,70+i*3,15,110)
  for(let i=0;i<10;i++)if(![2,6,9].includes(i))fill(g,'#17141a',i*17+6,66+i*3,9,54)
  const s=g.createRadialGradient(40,20,4,40,20,120);s.addColorStop(0,'#ffcf8a99');s.addColorStop(1,'#ffcf8a00');fill(g,s,0,0,160,160)
 }],
 ['4th try',(g)=>{
  fill(g,'#d6d2c6',0,0,160,160);fill(g,'#2f3338',0,112,160,48);fill(g,'#b1532f',26,64,108,44);fill(g,'#f0e2c0',32,58,96,10)
  for(let i=0;i<5;i++)fill(g,'#3a4c58',34+i*20,72,14,16);for(const x of [50,110]){g.fillStyle='#222';g.beginPath();g.arc(x,110,8,0,tau);g.fill()}
 }],
 ['cake for 11',(g)=>{
  fill(g,'#33222a',0,0,160,160);fill(g,'#f0dfc6',36,84,88,44);fill(g,'#7a3a2e',36,100,88,8);g.fillStyle='#fff3dd';g.beginPath();g.ellipse(80,84,44,12,0,0,tau);g.fill()
  for(let i=0;i<5;i++){fill(g,'#c98a86',52+i*13,58,4,24);g.fillStyle='#ffc45c';g.beginPath();g.ellipse(54+i*13,51,4,7,0,0,tau);g.fill()}
 }],
 ['gold hour',(g)=>{
  fill(g,'#7a3d2a',0,0,160,160);const s=g.createLinearGradient(0,30,0,140);s.addColorStop(0,'#ffd98c');s.addColorStop(1,'#e8894a')
  for(const x of [18,64,110]){g.fillStyle=s;g.beginPath();g.moveTo(x,140);g.lineTo(x,60);g.arc(x+17,60,17,PI,0);g.lineTo(x+34,140);g.fill();fill(g,'#2a1c1b',x,96,34,4)}
 }],
 ['the orchid',(g)=>{
  fill(g,'#24352f',0,0,160,160);g.strokeStyle='#7f9a5a';g.lineWidth=3;g.beginPath();g.moveTo(50,160);g.quadraticCurveTo(50,60,124,42);g.stroke()
  for(const [x,y] of [[124,46],[100,52],[78,68],[62,92]])for(let i=0;i<5;i++){g.fillStyle=i%2?'#e6b4cc':'#d58cb0';g.beginPath();g.ellipse(x+9*cos(i*1.256),y+9*sin(i*1.256),10,6,i*1.256,0,tau);g.fill()}
 }],
 ['wet paint',(g)=>{
  fill(g,'#e8dfcc',0,0,160,160);for(let i=0;i<60;i++){g.fillStyle=['#c96b3a','#e0a24c','#4f6d78','#7c2436','#8b9d74'][i%5]+'cc';g.beginPath();g.ellipse(24+(i*53)%112,26+(i*31)%108,12,4,(i%7)*.4,0,tau);g.fill()}
 }]
]
const notes=[['why not','both?'],['try oak'],['0.2 mm','walls'],['smaller!'],['call it','done?'],['test it','Tuesday'],['louder'],['+ tea'],['who else','is in?']]
const noteColour=['#f6d976','#f3b69a','#b9d8b4','#f6d976','#a9cbe0','#f3b69a','#b9d8b4','#f6d976','#a9cbe0']
const zines=[['FOG','#8196a0'],['TEA','#64826b'],['FAILURES','#b1532f'],['SMALL','#c38a35'],['NIGHT','#2c4258'],['HINGES','#7c2436']]
const volumes=[['Small','Machines',burgundy],['Notes','on Fog',0x7d929b],['How Things','Hinge',ochre],['The Patient','Baker',0x9c5a3c],['A Field Guide','to Questions',sage],['Night','Gardens',navy]]
const teas=['MINT','OOLONG','FOG BLEND']
const paper=(g,c='#f5efe0')=>{fill(g,c);const R=sequence(g.w*7+g.h);for(let i=0;i<40;i++)fill(g,'#8a755008',R(0,g.w),R(0,g.h),R(4,40),R(1,8))}

function bay(g,w,h){
 // The Bay through a big arched window. Used for the jigsaw and its box.
 const s=g.createLinearGradient(0,0,0,h*.62);s.addColorStop(0,'#5d7fa3');s.addColorStop(.6,'#f0b98a');s.addColorStop(1,'#f8dba6');fill(g,s,0,0,w,h)
 g.fillStyle='#fff0c8';g.beginPath();g.arc(w*.7,h*.45,h*.07,0,tau);g.fill()
 g.fillStyle='#6d7f8f';g.beginPath();g.moveTo(0,h*.6);for(let x=0;x<=w;x+=8)g.lineTo(x,h*(.53+.05*sin(x*.021)+.02*sin(x*.057)));g.lineTo(w,h*.7);g.lineTo(0,h*.7);g.fill()
 fill(g,'#45677a',0,h*.6,w,h*.4)
 for(let i=0;i<60;i++)fill(g,i%3?'#8fb0b266':'#f7cf9a88',(i*73)%w,h*(.62+.38*((i*29)%60)/60),14+(i*11)%30,2)
 for(const x of [.27,.56]){fill(g,'#a53a28',w*x,h*.2,w*.018,h*.5);fill(g,'#a53a28',w*x+w*.032,h*.2,w*.018,h*.5);for(let i=0;i<4;i++)fill(g,'#a53a28',w*x,h*(.24+i*.09),w*.05,h*.018)}
 g.strokeStyle='#a53a28';g.lineWidth=h*.012;fill(g,'#a53a28',0,h*.55,w,h*.022)
 g.beginPath();g.moveTo(0,h*.36);g.quadraticCurveTo(w*.15,h*.55,w*.295,h*.21);g.quadraticCurveTo(w*.44,h*.8,w*.585,h*.21);g.quadraticCurveTo(w*.8,h*.62,w,h*.5);g.stroke()
 for(let i=0;i<4;i++){g.fillStyle='#f4ecdd77';g.beginPath();g.ellipse(w*(.1+i*.28),h*(.64+(i%2)*.05),w*.17,h*.035,0,0,tau);g.fill()}
}
const cols=11,rows=8,gone=new Set([7,8,18,19,20,29,30,31,39,40,41,42,52])
// Interlocking edges: a tab or a blank from the shared edge number.
function piece(g,i,j,w,h){
 const a=w/cols,b=h/rows,x=i*a,y=j*b
 const side=(x0,y0,x1,y1,k)=>{
  if(!k){g.lineTo(x1,y1);return}
  const dx=x1-x0,dy=y1-y0,nx=-dy*k*.23,ny=dx*k*.23
  g.lineTo(x0+dx*.38,y0+dy*.38)
  g.bezierCurveTo(x0+dx*.25+nx,y0+dy*.25+ny,x0+dx*.75+nx,y0+dy*.75+ny,x0+dx*.62,y0+dy*.62)
  g.lineTo(x1,y1)
 }
 const v=(i,j)=>i<=0||i>=cols?0:(i*7+j*5)%2?1:-1,u=(i,j)=>j<=0||j>=rows?0:(i*3+j*11)%2?1:-1
 g.beginPath();g.moveTo(x,y)
 side(x,y,x+a,y,u(i,j));side(x+a,y,x+a,y+b,v(i+1,j));side(x+a,y+b,x,y+b,-u(i,j+1));side(x,y+b,x,y,-v(i,j))
 g.closePath()
}
function jigsaw(g,want){
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  if(!want(j*cols+i))continue
  g.save();piece(g,i,j,g.w,g.h);g.clip();bay(g,g.w,g.h);g.restore()
  piece(g,i,j,g.w,g.h);g.strokeStyle='#2b2320aa';g.lineWidth=1.3;g.stroke()
 }
}
const sheets={
 story:[430,714,g=>{
  // The leaning board by the long table, where a story gets worked out.
  const {line,arc,hatch}=pencil(g,8),blue='#24507a',red='#a83a2b',green='#2d6b56'
  fill(g,'#f1f1ee')
  say(g,'A story in three turns',28,58,36,'#27303c',hand,374);line([[28,72],[388,68]],red,3)
  say(g,'1  the fog comes in',30,124,25,blue,hand,360)
  for(let i=0;i<4;i++)line(Array.from({length:20},(_,k)=>[50+k*16,164+i*15+6*sin(k*.8+i*2)]),blue,3)
  line([[250,226],[250,172],[266,172],[266,150],[284,150],[284,226]],'#27303c',3);hatch(252,178,30,44)
  line([[214,250],[216,284],[207,274]],red,3);line([[216,284],[224,273]],red,3)
  say(g,'2  somebody knocks',30,330,25,green,hand,360)
  line([[84,466],[84,366],[148,366],[148,466]],'#27303c',4);arc(136,420,4,4,0,tau,red,4);line([[60,466],[330,466]],'#27303c',3)
  say(g,'but who?',190,398,28,red,hand,150);arc(236,390,64,26,0,tau,red,3);line([[212,486],[214,520],[205,510]],red,3);line([[214,520],[222,509]],red,3)
  say(g,'3  the last line',30,566,25,'#7b3a86',hand,360)
  for(let i=0;i<3;i++)line([[44,602+i*24],[330-i*70,600+i*24]],'#9aa3aa',3)
  say(g,'(write it together)',120,692,22,'#5a6570',hand,280)
 }],
 plan:[600,250,g=>{paper(g,'#efe6d2');g.save();g.translate(10,10);g.scale(.592,.5625);drawPlan(g);g.restore()}],
 photos:[760,340,g=>{
  for(const [i,[caption,draw]] of moments.entries()){
   const x=(i%5)*152,y=Math.floor(i/5)*170
   fill(g,'#f6f1e6',x+4,y+4,142,162)
   g.save();g.beginPath();g.rect(x+11,y+11,128,122);g.clip();g.translate(x+11,y+11);g.scale(.8,.7625);draw(g);g.restore()
   say(g,caption,x+75,y+156,19,'#3b3436',hand,126,'center')
  }
 }],
 piano:[300,420,g=>{
  fill(g,'#7c2436');g.save();g.translate(150,150);for(let i=0;i<14;i++){g.rotate(tau/14);fill(g,i%2?'#e7b15c':'#d2923f',-4,-112,8,70)}g.restore()
  g.fillStyle='#f3e3c2';g.beginPath();g.arc(150,150,36,0,tau);g.fill();for(let i=0;i<7;i++)fill(g,'#f3e3c2',20+i*38,336,34,64);for(const i of [0,1,3,4,5])fill(g,'#2a1319',46+i*38,336,18,38)
  say(g,'PIANO NIGHT',150,300,37,'#f3e3c2',serif,270,'center')
 }],
 tell:[300,420,g=>{
  fill(g,'#e9d8b4');g.fillStyle='#2c4258';g.beginPath();g.arc(150,196,112,0,tau);g.fill();g.fillStyle='#e0a03f';g.beginPath();g.moveTo(150,120);g.lineTo(212,256);g.lineTo(88,256);g.fill()
  g.fillStyle='#b1532f';g.beginPath();g.arc(150,120,24,0,tau);g.fill();say(g,'SHOW & TELL',150,58,37,'#2c4258',serif,270,'center');say(g,'bring the unfinished one',150,376,26,'#7c2436',hand,264,'center')
 }],
 tea:[300,420,g=>{
  fill(g,'#64826b');for(let i=0;i<6;i++){g.strokeStyle='#e9e2cc';g.lineWidth=5;g.beginPath();for(let t=0;t<=30;t++)g[t?'lineTo':'moveTo'](100+i*20+9*sin(t*.35+i),70+t*4.2);g.stroke()}
  g.fillStyle='#f1e7cf';g.beginPath();g.arc(150,212,74,0,PI);g.fill();fill(g,'#f1e7cf',70,208,160,10);g.strokeStyle='#f1e7cf';g.lineWidth=11;g.beginPath();g.arc(226,238,24,-1.4,1.6);g.stroke()
  say(g,'SLOW TEA',150,346,42,'#f6efdc',serif,264,'center');say(g,'shoes off, phones away',150,386,24,'#f6efdc',hand,264,'center')
 }],
 zines:[660,214,g=>{
  for(const [i,[name,c]] of zines.entries()){
   g.save();g.translate(i*110,0);g.beginPath();g.rect(3,3,104,208);g.clip();fill(g,c,3,3,104,208)
   g.strokeStyle='#f4ead6cc';g.lineWidth=3
   for(let k=0;k<7;k++){
    g.beginPath()
    if(i===0)for(let t=0;t<12;t++)g.lineTo(t*10,96+k*12+4*sin(t+k))
    if(i===1)g.arc(55,168,10+k*8,PI*1.15,PI*1.85)
    if(i===2)g.rect(24+k*7+(k*k)%5,170-k*13,48-k*3,11)
    if(i===3)g.arc(55,136,46/(k+1),0,tau)
    if(i===4)g.arc(16+(k*37)%80,86+(k*53)%104,2+k%3,0,tau)
    if(i===5){g.moveTo(26,176);g.lineTo(26+64*cos(k*.26),176-64*sin(k*.26))}
    g.stroke()
   }
   say(g,name,55,44,24,'#f8f0df',serif,92,'center');say(g,'zine '+(i+1),55,66,16,'#f8f0df',hand,90,'center');g.restore()
  }
 }],
 covers:[780,190,g=>{
  for(const [i,[a,b,c]] of volumes.entries()){
   const x=i*130;fill(g,hex(c),x,0,128,190);g.strokeStyle='#ecd6a4';g.lineWidth=2;g.strokeRect(x+9,9,110,172)
   say(g,a,x+64,62,25,'#f6ead0',serif,100,'center');say(g,b,x+64,90,25,'#f6ead0',serif,100,'center')
   g.beginPath();for(let k=0;k<=40;k++){const t=k/40*tau;g.lineTo(x+64+26*cos(t)*cos((i+2)*t/2),138+22*sin(t)*cos((i+2)*t/2))}g.stroke()
  }
 }],
 spines:[260,156,g=>{
  for(const [i,[a,b,c]] of volumes.entries()){fill(g,hex(c),0,i*26,260,25);fill(g,'#ecd6a4',8,i*26,3,25);fill(g,'#ecd6a4',248,i*26,3,25);say(g,a+' '+b,130,i*26+18,16,'#f6ead0',serif,226,'center')}
 }],
 sketches:[900,300,g=>{
  const {line,arc,hatch}=pencil(g,21)
  for(let i=0;i<5;i++){paperAt(g,i*180+3,3,174,294,['#f4ecda','#e9e0cb','#f6f1e4','#e3d3b4','#f4ecda'][i])}
  // A chair, the bay window, an open hand at rest, a palm leaf and a tram.
  line([[46,250],[52,164],[122,164],[130,250]]);line([[52,164],[58,66],[116,66],[122,164]]);line([[52,164],[38,178],[112,180],[122,164]]);hatch(60,74,46,60);say(g,'chair, 10 min',34,284,18,'#555',hand,120)
  line([[232,240],[232,112]]);line([[312,240],[312,112]]);arc(272,112,40,46,PI,tau);line([[222,240],[322,240]],undefined,4);line([[272,66],[272,240]]);line([[232,170],[312,170]]);hatch(236,176,32,58);hatch(276,120,30,44);say(g,'west light',228,284,18,'#555',hand,120)
  line([[412,262],[408,196],[392,150],[402,146],[418,176],[414,98],[426,96],[432,164],[436,80],[448,80],[450,162],[460,92],[471,94],[468,168],[480,120],[490,124],[484,196],[470,232],[470,262]]);hatch(420,184,46,50);say(g,'left hand again',392,288,18,'#555',hand,130)
  line([[630,270],[626,180],[640,60]],'#4c6b46',3);for(let k=0;k<9;k++)for(const s of [-1,1])line([[629,230-k*18],[629+s*(52-k*3),196-k*17],[631,222-k*18]],'#4c6b46',2);say(g,'the kitchen palm',566,290,18,'#555',hand,134)
  line([[742,210],[742,128],[758,110],[868,110],[882,128],[882,210],[742,210]]);for(let k=0;k<4;k++)line([[752+k*32,134],[752+k*32,166],[776+k*32,166],[776+k*32,134],[752+k*32,134]]);arc(772,216,12);arc(852,216,12);line([[812,110],[838,66],[868,66]]);line([[728,230],[896,230]]);say(g,'last car home',752,276,18,'#555',hand,130)
 }],
 washes:[520,200,g=>{
  // Small gouache studies on a picture ledge.
  for(let i=0;i<3;i++){
   const x=i*174;g.save();g.beginPath();g.rect(x,0,170,200);g.clip();const s=g.createLinearGradient(0,0,0,200),c=[['#e9b174','#7b5a6b','#31455a'],['#b8cad0','#7f9aa3','#4c6a66'],['#33263f','#83465a','#e08d55']][i]
   s.addColorStop(0,c[0]);s.addColorStop(.55,c[1]);s.addColorStop(1,c[2]);fill(g,s,x,0,170,200)
   for(let k=0;k<5;k++){g.fillStyle=c[2]+['55','66','77','aa','ee'][k];g.beginPath();g.moveTo(x,200);for(let t=0;t<=17;t++)g.lineTo(x+t*10,104+k*17+12*sin(t*.5+k*1.7+i*2)+5*sin(t*1.3+k));g.lineTo(x+170,200);g.fill()}
   g.fillStyle=['#fff0c4','#f4f0e6','#f6d9a0'][i];g.beginPath();g.arc(x+50+i*32,46,12,0,tau);g.fill();g.restore()
  }
 }],
 score:[210,280,g=>{
  paper(g);const R=sequence(91);say(g,'Slow waltz for a loft',105,30,20,'#26262a',serif,180,'center')
  for(let j=0;j<6;j++){
   const y=58+j*37;g.strokeStyle='#4a4642';g.lineWidth=.8;for(let k=0;k<5;k++){g.beginPath();g.moveTo(14,y+k*4);g.lineTo(196,y+k*4);g.stroke()}
   for(let k=0;k<11;k++){const x=30+k*15,n=y+R(-1,17);g.fillStyle='#242226';g.beginPath();g.ellipse(x,n,3,2.2,-.3,0,tau);g.fill();fill(g,'#242226',x+2,n-14,1,14)}
  }
  say(g,'softer!',134,126,19,'#a83a2b',hand,60);g.strokeStyle='#a83a2b';g.lineWidth=2;g.beginPath();g.ellipse(120,140,34,14,0,0,tau);g.stroke()
 }],
 draft:[210,280,g=>{paper(g);for(let i=0;i<11;i++)fill(g,'#9fb4c066',12,46+i*20,186,1);written(g,['The fog came up the','stairs before we did.','','It took off its coat,','asked for tea,','and wanted to know','what we were making.','','“Nothing yet,” we said.','“Good,” said the fog.'],16,42,18,20,'#2c3e63',184);say(g,'your turn >',122,266,18,'#a83a2b',hand,80)}],
 invention:[280,200,g=>{
  paper(g,'#dfe7ea');const {line,arc,hatch}=pencil(g,33);for(let i=0;i<14;i++){fill(g,'#8fb0c044',i*20,0,1,200);fill(g,'#8fb0c044',0,i*20,280,1)}
  arc(92,66,30,30,PI,tau,'#24507a',3);line([[62,66],[122,66]],'#24507a',3);line([[92,66],[92,104]],'#24507a',3);line([[92,104],[64,132],[58,162]],'#24507a',3);line([[92,104],[120,132],[126,162]],'#24507a',3);line([[92,104],[96,136],[92,166]],'#24507a',3);hatch(66,46,40,18,'#24507a')
  arc(196,82,20,20,0,tau,'#a83a2b',2);arc(196,82,5,5,0,tau,'#a83a2b',2);line([[196,82],[228,118]],'#a83a2b',2);line([[128,132],[174,96]],'#666',1)
  say(g,'a lamp that walks',22,26,21,'#27303c',hand,150);say(g,'knee: oak or nylon?',146,140,17,'#a83a2b',hand,126);say(g,'v7 falls over, nicely',134,182,17,'#27303c',hand,138)
 }],
 log:[200,260,g=>{paper(g,'#f0e7d0');say(g,'Prints on the bed',14,32,21,'#7c2436',hand,172);written(g,['vase, copper   ok','tram, 4th try   ok!','hinge no. 9   snapped','moon lamp   ok','tiny chair x6   ok','spire   see bin','your thing   ?'],14,66,18,27,'#2b2e36',176)}],
 tonight:[200,260,g=>{paper(g,'#f6ecd6');fill(g,'#7c2436',0,0,200,44);say(g,'TONIGHT',100,31,25,'#f6ecd6',serif,170,'center');written(g,['1  a lamp that walks','2  bread, explained','3  six bars of a waltz','4  one honest failure','5  open floor'],14,82,19,32,'#2b2e36',176);say(g,'five minutes each',100,246,17,'#7c2436',hand,170,'center')}],
 menu:[160,220,g=>{paper(g,'#f2e8d2');g.strokeStyle='#64826b';g.lineWidth=3;g.strokeRect(8,8,144,204);say(g,'In the pot',80,44,23,'#3f5c4a',serif,130,'center');written(g,['fog blend','toasted rice','mint from the sill','','stay for','a second cup'],24,80,18,25,'#2b2e36',118)}],
 deck:[150,110,g=>{fill(g,'#f4ecdc');fill(g,'#7c2436',0,0,150,16);say(g,'GOOD QUESTIONS',75,58,21,'#2b2226',serif,132,'center');say(g,'pick one, then listen',75,86,15,'#7c2436',hand,130,'center')}],
 asks:[330,150,g=>{for(const [i,rows] of [['What did you','make badly','this week?'],['Who taught','you to notice','that?'],['What would you','do with one','more year?']].entries()){fill(g,'#fbf6ea',i*110+2,2,104,146);fill(g,'#7c2436',i*110+2,2,104,8);written(g,rows,i*110+10,56,16,24,'#2b2226',88)}}],
 labels:[180,72,g=>{for(const [i,t] of teas.entries()){fill(g,'#1d1f24',0,i*24+1,180,22);say(g,t,90,i*24+18,16,'#f2efe6','monospace',160,'center','bold')}}],
 guests:[360,240,g=>{
  paper(g,'#f4ecda');const s=g.createLinearGradient(160,0,200,0);s.addColorStop(0,'#0000');s.addColorStop(.5,'#5a402855');s.addColorStop(1,'#0000');fill(g,s,160,0,40,240)
  written(g,['Came for the piano.','Stayed for the soup.','','I fixed the wobbly','stool. You’re welcome.','','Best window in the city.'],16,44,17,24,'#2c3e63',146)
  written(g,['Finished my first','drawing in nine years.','','Whoever left the mint:','thank you.','','(sign here)'],200,44,17,24,'#6b2a3a',148);fill(g,'#9a8c78',286,186,58,1)
 }],
 fridge:[360,170,g=>{
  fill(g,'#f6d976',0,0,112,112);written(g,['cake is for','sharing'],14,48,21,28,'#2b2e36',90)
  paperAt(g,122,0,110,166,'#f8f3e7');say(g,'Sunday soup',177,28,18,'#7c2436',serif,94,'center');written(g,['8 onions','2 tins beans','the good oil','everyone’s','leftover herbs'],132,56,16,23,'#2b2e36',92)
  g.save();g.translate(242,0);fill(g,'#f6f1e6',0,0,112,132);g.beginPath();g.rect(7,7,98,98);g.clip();g.translate(7,7);g.scale(.62,.62);moments[8][1](g);g.restore();say(g,'day 40!',298,124,16,'#3b3436',hand,90,'center')
 }],
 notes:[540,60,g=>{for(const [i,rows] of notes.entries()){fill(g,noteColour[i],i*60+1,1,58,58);rows.forEach((r,k)=>say(g,r,i*60+30,rows.length>1?27+k*18:36,16,'#2b2e36',hand,52,'center'))}}],
 bin:[150,60,g=>{fill(g,'#f0e7d0');say(g,'NOBLE FAILURES',75,26,17,'#7c2436',serif,138,'center');say(g,'(please borrow)',75,48,16,'#2b2e36',hand,130,'center')}],
 wall:[300,48,g=>{fill(g,'#f6f1e6');say(g,'good nights, so far',150,33,27,'#3b3436',hand,280,'center')}],
 puzzle:[396,288,g=>jigsaw(g,k=>!gone.has(k))],
 lid:[260,190,g=>{fill(g,'#2c4258');g.save();g.translate(8,8);bay(g,244,140);g.restore();say(g,'THE BAY AT SIX',12,174,18,'#f3e3c2',serif,150);say(g,'88 pieces',174,174,18,'#f3e3c2',hand,80)}],
 // Six pieces cut loose. The first is the one that went missing.
 loose:[360,60,g=>{for(const [n,k] of [[0,39],[1,7],[2,8],[3,19],[4,30],[5,41]]){g.save();g.translate(n*60+12-(k%cols)*36,12-Math.floor(k/cols)*36);g.w=396;g.h=288;jigsaw(g,j=>j===k);g.restore()}}],
 knit:[200,200,g=>{
  fill(g,'#e6ddca');for(let i=0;i<10;i++)for(let j=0;j<14;j++)for(const s of [-1,1]){g.save();g.translate(i*20+10+s*4.6,j*14.3+7);g.rotate(s*.5);g.fillStyle='#a9997c';g.beginPath();g.ellipse(1,2,5.4,9,0,0,tau);g.fill();g.fillStyle='#f3ecdc';g.beginPath();g.ellipse(-.4,0,4.4,8,0,0,tau);g.fill();g.restore()}
 }],
 plaid:[200,200,g=>{fill(g,'#b9842f');for(let i=0;i<5;i++){fill(g,'#5a1c2a88',i*40+6,0,14,200);fill(g,'#5a1c2a88',0,i*40+6,200,14);fill(g,'#f0e2c0aa',i*40+28,0,3,200);fill(g,'#f0e2c0aa',0,i*40+28,200,3)}for(let i=0;i<200;i+=4)fill(g,'#00000014',i,0,2,200)}]
}
function paperAt(g,x,y,w,h,c){fill(g,c,x,y,w,h)}

// Finish is looked up beside the painting: six plain swatches in the last
// row for objects, soft paper everywhere else.
const size=2048,swatch=32
const finishes=['paper','satin','glaze','metal','cloth','lights']
const surface={paper:[.74,0],satin:[.46,.06],glaze:[.2,.04],metal:[.3,.86],cloth:[.94,0],lights:[.5,0]}
function printed(coarse){
 // Tallest first, each into the lowest gap along a skyline of 8 px columns.
 const spots={},entries=Object.entries(sheets).sort((a,b)=>b[1][1]-a[1][1]),k=1.05
 const step=8,line=new Uint16Array(size/step)
 for(const [id,[w,h]] of entries){
  const u=Math.ceil(w*k),v=Math.ceil(h*k),n=Math.ceil((u+4)/step)
  let best=Infinity,at=0
  for(let i=0;i+n<=line.length;i++){const y=max(...line.subarray(i,i+n));if(y<best){best=y;at=i}}
  if(best+v+4>size-swatch)throw Error('Dressing sheet is full at '+id)
  spots[id]=[at*step+2,best+2,u,v];line.fill(best+v+4,at,at+n)
 }
 const c=document.createElement('canvas'),s=coarse ? .75 : 1
 c.width=c.height=size*s
 const g=c.getContext('2d')
 function paint(){
  g.setTransform(s,0,0,s,0,0);g.clearRect(0,0,size,size)
  fill(g,'#fff',0,size-swatch,size,swatch)
  for(const [id,[w,h,draw]] of entries){
   const [x,y]=spots[id]
   g.save();g.translate(x,y);g.scale(k,k);g.beginPath();g.rect(0,0,w,h);g.clip()
   g.w=w;g.h=h;draw(g);g.restore()
  }
 }
 paint()
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const n=size/swatch,rough=new Uint8Array(n*n*4),glow=new Uint8Array(n*n*4)
 for(let i=0;i<n*n;i++){
  const kind=i<n?finishes[min(finishes.length-1,i>>2)]:'paper',[r,m]=surface[kind]
  rough.set([0,255*r,255*m,255],i*4);const l=kind==='lights'?255:0;glow.set([l,l,l,255],i*4)
 }
 const grid=d=>{const t=new T.DataTexture(d,n,n);t.needsUpdate=true;return t}
 const finish=grid(rough),emission=grid(glow)
 emission.colorSpace=T.SRGBColorSpace
 const material=new T.MeshStandardMaterial({name:'Atelier dressing',map,roughnessMap:finish,metalnessMap:finish,emissiveMap:emission,
  roughness:1,metalness:1,emissive:0xffa64d,emissiveIntensity:2.6,vertexColors:true,alphaTest:.5,side:T.DoubleSide})
 // Lettering in the house face replaces its fallback once the font arrives.
 document.fonts?.load?.('20px Atelier').then(f=>{if(f.length){paint();map.needsUpdate=true}}).catch(()=>{})
 return {material,rect(id,sub=[0,0,1,1]){
  const [x,y,w,h]=spots[id]
  return [(x+w*sub[0]+.6)/size,1-(y+h*(sub[1]+sub[3])-.6)/size,(w*sub[2]-1.2)/size,(h*sub[3]-1.2)/size]
 }}
}
const cell=(i,cols,rows=1)=>[(i%cols)/cols,Math.floor(i/cols)/rows,1/cols,1/rows]

// ---- Objects ----
// Metre-scale pieces in a Z-up frame, like the furniture in decor.js.
function props(sheet){
 const pieces=[]
 const kit=tools(null,(g,c,m)=>{
  const n=g.attributes.position.count,to=g.userData.sheet
  if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i))
  if(!g.attributes.color){
   const rgb=new T.Color(c),a=new Float32Array(n*3)
   for(let i=0;i<n;i++)rgb.toArray(a,i*3)
   g.setAttribute('color',new T.BufferAttribute(a,3))
  }
  if(to){
   const uv=g.attributes.uv
   for(let i=0;i<n;i++)uv.setXY(i,to[0]+uv.getX(i)*to[2],to[1]+uv.getY(i)*to[3])
  }else{
   const u=(finishes.indexOf(m)*4+2)*swatch/size,a=new Float32Array(n*2)
   for(let i=0;i<n;i++){a[i*2]=u;a[i*2+1]=swatch/2/size}
   g.setAttribute('uv',new T.BufferAttribute(a,2))
  }
  pieces.push(g)
 })
 const {at,add,box,lathe,cylinder,cord}=kit
 const flat=(id,p,w,h,rot=[0,0,0],sub,c=0xffffff)=>{
  const g=new T.PlaneGeometry(w,h);g.userData.sheet=sheet.rect(id,sub);add(g,c,'paper',p,rot)
 }
 // Upright against a wall, facing local −Y.
 const pin=(id,x,z,w,h,sub,tilt=0,out=0,curl=.004)=>{
  const g=new T.PlaneGeometry(w,h,1,3),p=g.attributes.position
  for(let i=0;i<p.count;i++)p.setZ(i,curl*(1-2*abs(p.getY(i)/h))**2-curl*.5*(p.getY(i)<-h*.4))
  g.computeVertexNormals();g.userData.sheet=sheet.rect(id,sub)
  add(g.rotateZ(tilt),0xffffff,'paper',[x,-.006-out,z],[PI/2,0,0])
 }
 const tape=(x,z,a=0,c=0xd9c79c)=>box([x,-.0125,z],[.055,.0015,.02],c,'paper',0,[0,a,0])
 function mug(c,drink=0x3a2015){
  lathe([0,0,0],[[0,0],[.031,0],[.036,.008],[.038,.086],[.034,.088],[.033,.066]],c,'glaze',14)
  add(new T.CircleGeometry(.0335,14),drink,'glaze',[0,0,.068])
  cord([[.036,0,.07],[.06,0,.066],[.062,0,.036],[.036,0,.022]],.0045,c,'glaze',6)
 }
 function cup(c=0xa9b79b){
  lathe([0,0,0],[[0,0],[.017,0],[.021,.006],[.032,.036],[.029,.037],[.024,.024]],c,'glaze',12)
  add(new T.CircleGeometry(.0245,12),0xb07b2c,'glaze',[0,0,.025])
 }
 function book(i,h=.026,w=.15,d=.215){
  const c=volumes[i][2]
  box([.002,0,h/2],[w-.006,d-.008,h-.004],0xe6dcc4,'paper')
  for(const z of [.0015,h-.0015])box([0,0,z],[w,d,.003],c,'cloth')
  box([-w/2,0,h/2],[.004,d,h],c,'cloth')
  flat('covers',[.001,0,h+.0006],w-.004,d-.004,[0,0,0],cell(i,6))
  const spine=new T.PlaneGeometry(d-.004,h-.002);spine.userData.sheet=sheet.rect('spines',[0,i/6,1,1/6])
  add(spine.rotateX(PI/2).rotateZ(-PI/2),0xffffff,'paper',[-w/2-.0026,0,h/2])
 }
 function stack(list,yaw=0){
  let z=0
  list.forEach((i,k)=>{const h=.022+(i*7%5)*.004;at([0,0,z],yaw+.21*sin(i*3+k*2),()=>book(i,h));z+=h})
  return z
 }
 function notebook(c,w=.145,d=.21){
  box([0,0,.007],[w,d,.014],c,'cloth');box([.003,0,.007],[w-.003,d-.006,.009],0xeee5d0,'paper');box([w*.32,0,.0145],[.006,d+.001,.001],ink,'cloth')
 }
 function open(id,w,h){
  // A shallow swell each side of the gutter.
  const g=new T.PlaneGeometry(w,h,8,1),p=g.attributes.position
  for(let i=0;i<p.count;i++){const u=abs(p.getX(i))/(w/2);p.setZ(i,.008+.013*sin(PI*min(1,u*1.18))**.7*(u>.01))}
  g.computeVertexNormals();g.userData.sheet=sheet.rect(id);add(g,0xffffff,'paper')
  box([0,0,.003],[w+.012,h+.012,.006],burgundy,'cloth')
 }
 function pen(c=ink,l=.142){
  cylinder([0,0,.004],.004,l,c,'satin',6,[PI/2,0,0]);cylinder([0,-l/2-.006,.004],.0022,.012,brass,'metal',5,[PI/2,0,0])
 }
 function jar(list,c=0x7d8f86,h=.095){
  lathe([0,0,0],[[0,0],[.032,0],[.035,.01],[.034,h],[.031,h],[.03,.012]],c,'glaze',12)
  list.forEach((tone,i)=>{const a=i*golden,r=.018;cord([[r*.4*cos(a),r*.4*sin(a),.012],[r*1.5*cos(a),r*1.5*sin(a),h+.06+.018*sin(i*4)]],.0035,tone,'satin',1)})
 }
 // Soft goods share a contour in the Y,Z plane, swept across a width.
 function drape(line,width,{c=0xffffff,to,folds=5,depth=.013,nu=14,nv=16,taper=0,slip=0,slope=0}={}){
  const curve=new T.CatmullRomCurve3(line.map(([y,z])=>new T.Vector3(0,y,z))),g=new T.PlaneGeometry(1,1,nu,nv),p=g.attributes.position
  const shade=new Float32Array(p.count*3),rgb=new T.Color(c)
  for(let i=0;i<p.count;i++){
   const u=p.getX(i),v=.5-p.getY(i),q=curve.getPointAt(v),t=curve.getTangentAt(v)
   const wave=sin(u*tau*folds*.5+v*2.2)+.45*sin(u*tau*folds*.92-v*4),d=depth*(.3+.7*abs(2*v-1))*wave
   p.setXYZ(i,u*width*(1-taper*(1-abs(2*v-1)))+slip*(v-.5),q.y-t.z*d,q.z+t.y*d-slope*4*u*u*max(0,1-abs(v-.38)*4))
   rgb.clone().multiplyScalar(.86+.1*wave).toArray(shade,i*3)
  }
  g.setAttribute('color',new T.BufferAttribute(shade,3));g.computeVertexNormals()
  if(to)g.userData.sheet=sheet.rect(to)
  add(g,c,'cloth')
 }
 // Over the mesh back of a studio chair. Local −Y is the way it faces.
 function coat(c,lining){
  drape([[.232,.66],[.272,.8],[.306,.985],[.334,1.036],[.37,1.0],[.392,.8],[.404,.56],[.412,.36]],.53,{c,folds:4,depth:.016,taper:.2,slope:.012,nv:18})
  drape([[.226,.72],[.264,.84],[.3,.97]],.25,{c:lining,folds:2,depth:.006,nu:6,nv:4})
  for(const s of [-1,1])cord([[s*.2,.352,.97],[s*.262,.386,.82],[s*.275,.408,.6],[s*.258,.418,.43]],.036,new T.Color(c).multiplyScalar(.88).getHex(),'cloth',7)
  cord([[-.12,.335,1.03],[-.05,.366,1.044],[.05,.366,1.044],[.12,.335,1.03]],.017,c,'cloth',5)
 }
 function backpack(c){
  const g=new T.SphereGeometry(1,12,9),p=g.attributes.position
  for(let i=0;i<p.count;i++){const f=v=>Math.sign(v)*abs(v)**.55;p.setXYZ(i,.145*f(p.getX(i)),.085*f(p.getZ(i)),.215+.215*f(p.getY(i)))}
  g.computeVertexNormals();add(g,c,'cloth',[0,0,0],[.1,0,0])
  box([0,-.088,.15],[.2,.05,.17],new T.Color(c).multiplyScalar(.8).getHex(),'cloth',.018);box([0,-.116,.225],[.16,.004,.008],brass,'metal')
  cord([[-.03,.02,.41],[0,.03,.455],[.03,.02,.41]],.007,ink,'cloth',5)
  for(const s of [-1,1])cord([[s*.06,.03,.4],[s*.085,.12,.3],[s*.09,.1,.08]],.013,ink,'cloth',6)
 }
 function tote(c,id){
  box([0,0,.17],[.33,.1,.34],c,'cloth',.03);if(id)flat(id,[0,-.0515,.17],.15,.15,[PI/2,0,0],cell(1,5,2))
  for(const s of [-1,1])cord([[-.09,s*.045,.33],[-.07,s*.06,.47],[.07,s*.06,.47],[.09,s*.045,.33]],.008,c,'cloth',8)
 }
 // Foliage: four triangles a leaf, folded along the rib.
 function leaves(list,m='satin'){
  const pos=[],tint=[],index=[],V=(...v)=>new T.Vector3(...v)
  for(const {p,yaw=0,len,w,pitch=.2,drop=.5,c,plane} of list){
   const root=V(...p),dir=V(cos(yaw)*cos(pitch),sin(yaw)*cos(pitch),sin(pitch)),side=V(-sin(yaw),cos(yaw),0),rise=V(0,0,1)
   if(plane){dir.set(...plane[0]);side.set(...plane[1]);rise.set(...plane[2])}
   const mid=root.clone().addScaledVector(dir,len*.5),tip=root.clone().addScaledVector(dir,len).addScaledVector(rise,-len*drop)
   const k=pos.length/3,rgb=new T.Color(c)
   for(const [q,l] of [[root,.72],[mid.clone().addScaledVector(side,w/2).addScaledVector(rise,w*.16),1.08],[mid,.8],[mid.clone().addScaledVector(side,-w/2).addScaledVector(rise,w*.16),1.02],[tip,.95]]){pos.push(q.x,q.y,q.z);tint.push(rgb.r*l,rgb.g*l,rgb.b*l)}
   index.push(k,k+2,k+1,k,k+3,k+2,k+1,k+2,k+4,k+2,k+3,k+4)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(tint,3));g.setIndex(index);g.computeVertexNormals()
  add(g,0,m)
 }
 function pot(r,h,c,m='satin'){
  lathe([0,0,0],[[0,0],[r*.72,0],[r,h*.9],[r*1.04,h],[r*.9,h],[r*.86,h*.86]],c,m,14);add(new T.CircleGeometry(r*.88,12),0x39291f,'paper',[0,0,h*.88])
 }
 function trailing(seed,c,strands,length,front=null){
  const R=sequence(seed),list=[]
  pot(.075,.12,c)
  for(let j=0;j<strands;j++){
   const a=front===null?j*golden:front+R(-1.1,1.1),out=R(.09,.15),l=length*R(.45,1),pts=[]
   for(let k=0;k<=5;k++){const t=k/5;pts.push([out*min(1,t*3)*cos(a)+.02*sin(k*2+j),out*min(1,t*3)*sin(a)+.02*cos(k*1.7+j),.12+.05*sin(min(1,t*3)*PI)-l*max(0,t-.2)])}
   cord(pts,.0023,0x6c7a3f,'satin',7)
   for(let k=1;k<=5;k++)for(const s of [-1,1])list.push({p:pts[k],yaw:a+s*R(.4,1.2),len:R(.05,.085),w:R(.04,.062),pitch:R(-.5,.2),drop:R(.2,.5),c:[0x4d7038,0x5f8440,0x86993f,0x3f6335][Math.floor(R(0,4))]})
  }
  for(let j=0;j<7;j++)list.push({p:[0,0,.115],yaw:j*golden,len:R(.09,.14),w:.06,pitch:R(.5,1.1),drop:R(.1,.4),c:0x5a7d3c})
  leaves(list)
 }
 function herb(seed,c,s=1){
  const R=sequence(seed),list=[]
  pot(.046,.085,c)
  for(let j=0;j<22;j++)list.push({p:[R(-.02,.02),R(-.02,.02),.08+R(0,.07)*s],yaw:j*golden,len:R(.045,.085)*s,w:R(.022,.04)*s,pitch:R(.2,1.2),drop:R(0,.4),c:[0x4f7a3a,0x6c9446,0x3d6535][j%3]})
  leaves(list)
 }
 function orchid(seed,c=0xd68fb4,vessel=0xeae4d8){
  const R=sequence(seed),list=[],petals=[]
  pot(.055,.09,vessel,'glaze')
  for(let j=0;j<6;j++)list.push({p:[0,0,.085],yaw:j*tau/6+R(-.2,.2),len:R(.13,.19),w:.052,pitch:.35,drop:.35,c:0x3f6338})
  for(const s of [0,1]){
   const a=.5+s*2.7,h=.34+.08*s,pts=[[0,0,.08],[.012*cos(a),.012*sin(a),h*.6],[.05*cos(a),.05*sin(a),h+.05],[.13*cos(a),.13*sin(a),h+.06],[.21*cos(a),.21*sin(a),h]]
   cord(pts,.0028,0x6d7a43,'satin',10)
   for(let k=0;k<5;k++){
    const t=k/4,x=.05+.16*t,z=h+.05-.05*t*t+(k%2?-.012:.012)
    // Each bloom hangs off the stem and faces along it, a little downward.
    const n=new T.Vector3(cos(a),sin(a),-.3).normalize(),u=new T.Vector3(-sin(a),cos(a),0),v=n.clone().cross(u),o=[x*cos(a)+.012*n.x,x*sin(a)+.012*n.y,z-.012]
    const petal=(t,len,w,c,drop)=>petals.push({p:o,len,w,drop,c,plane:[u.clone().multiplyScalar(cos(t)).addScaledVector(v,sin(t)),u.clone().multiplyScalar(-sin(t)).addScaledVector(v,cos(t)),n]})
    for(let i=0;i<5;i++)petal(PI/2+i*tau/5,i%5===1||i===4?.036:.032,i===1||i===4?.036:.024,i===1||i===4?c:new T.Color(c).lerp(new T.Color(0xffffff),.3).getHex(),.12)
    petal(-PI/2,.015,.015,0xb23a62,-.6)
   }
  }
  leaves(list);leaves(petals,'cloth')
 }
 function candle(h=.07,r=.02,c=cream,lit=true){
  cylinder([0,0,h/2],r,h,c,'satin',10);cylinder([0,0,h+.005],.0012,.01,ink,'paper',4)
  if(lit)lathe([0,0,h+.006],[[0,0],[.005,.008],[.003,.02],[0,.028]],0xffc46b,'lights',6)
 }
 function lamp(c){
  cylinder([0,0,.01],.075,.02,c,'metal',18);cord([[0,0,.02],[.05,0,.2],[-.03,0,.38]],.006,c,'metal',2);cord([[-.03,0,.38],[-.17,0,.44]],.006,c,'metal',1)
  lathe([-.2,0,.36],[[.062,0],[.05,.045],[.022,.085],[0,.09]],c,'satin',14);cylinder([-.2,0,.366],.034,.006,0xffd79a,'lights',10)
 }
 const frame=(id,x,z,w,h,c=ink,sub)=>{
  box([x,-.012,z],[w+.036,.024,h+.036],c,'satin');flat(id,[x,-.0255,z],w,h,[PI/2,0,0],sub)
 }
 return {...kit,flat,pin,tape,mug,cup,book,stack,notebook,open,pen,jar,drape,coat,backpack,tote,leaves,pot,trailing,herb,orchid,candle,lamp,frame,
  take:()=>pieces.splice(0)}
}

// ---- The nine places ----
function west(k){
 const {at,box,cylinder,lathe,cord,ball,add,flat,pin,tape,mug,stack,notebook,open,pen,jar,frame}=k
 const wall=(x,draw)=>at([x,3.228,0],PI,draw)
 // Easel. Studies taped up in the order they were made, and a ledge of
 // small gouaches with one plant left to trail.
 wall(10.5,()=>{
  for(const [i,[x,z,a]] of [[-1.02,1.72,.03],[-.66,1.76,-.02],[-.31,1.7,.018],[.05,1.75,-.035],[.41,1.71,.024]].entries()){
   pin('sketches',x,z,.29,.483,cell(i,5),a,.001*i);tape(x+.01,z+.235,a+.05)
  }
  box([-.3,-.05,1.21],[1.72,.1,.022],oak,'satin');box([-.3,-.098,1.225],[1.72,.006,.03],oak,'satin')
  for(let i=0;i<3;i++)at([-.86+i*.4,-.05,1.222],[.04,-.03,.02][i],()=>{
   box([0,.012,.112],[.196,.018,.226],0xe9e0cc,'cloth',0,[-.13,0,0]);flat('washes',[0,.0025,.1125],.19,.22,[PI/2-.13,0,0],cell(i,3))
  })
  at([.36,-.052,1.221],0,()=>jar([walnut,oak,ink,burgundy,oak],0x5f7d86))
  at([.47,-.05,1.221],0,()=>k.trailing(17,rust,5,.62,-PI/2))
 })
 // Finished canvases lean against the back legs, inside the easel's own footprint.
 at([8.9,4.33,0],-.57,()=>{
  box([.02,.2,.24],[.44,.022,.46],0xd8ccb4,'cloth',0,[-.12,0,0]);box([-.03,.17,.18],[.34,.02,.34],0xe4d9c2,'cloth',0,[-.15,0,0])
 })
 // Piano. A guitar for whoever is not playing, and records under the keys.
 wall(12.3,()=>{
  const body=new T.Shape(),half=[[0,-.25],[.13,-.235],[.19,-.13],[.17,-.02],[.115,.05],[.125,.13],[.1,.205],[0,.225]]
  body.moveTo(0,-.25);body.splineThru([...half.slice(1),...half.slice(1,-1).reverse().map(([x,y])=>[-x,y]),[0,-.25]].map(p=>new T.Vector2(...p)))
  const pts=body.getPoints(4),outline=new T.Shape(pts)
  add(new T.ExtrudeGeometry(outline,{depth:.085,bevelEnabled:false}),0x6a3a20,'satin',[0,-.012,1.32],[PI/2,0,0])
  add(new T.ShapeGeometry(outline),0xc98f4c,'satin',[0,-.0985,1.32],[PI/2,0,0])
  cylinder([0,-.0995,1.38],.046,.002,0x1d1512,'paper',18,[PI/2,0,0]);add(new T.TorusGeometry(.053,.004,4,20),walnut,'satin',[0,-.0995,1.38],[PI/2,0,0])
  box([0,-.1035,1.2],[.13,.012,.024],0x2b1b14,'satin');box([0,-.1,1.67],[.046,.026,.5],0x2b1b14,'satin');box([0,-.088,1.97],[.066,.02,.14],walnut,'satin')
  for(let i=0;i<6;i++){const x=(i-2.5)*.0062;box([x,-.114,1.57],[.0009,.0009,.75],steel,'metal');cylinder([(i%2?1:-1)*.043,-.088,1.925+(i>>1)*.036],.007,.018,brass,'metal',6,[0,PI/2,0])}
  for(let i=1;i<9;i++)box([0,-.1135,1.9-.034*i*(1-.02*i)],[.045,.001,.0022],steel,'metal')
  box([0,-.03,2.015],[.1,.06,.02],ink,'satin')
 })
 wall(13.62,()=>{
  frame('piano',-.56,1.98,.4,.56);frame('tell',0,2.02,.4,.56,walnut);frame('tea',.56,1.98,.4,.56)
  for(const [i,x] of [-1.02,-1.25].entries()){pin('score',x,1.56-.03*i,.2,.267,undefined,.05*(i?1:-1));tape(x,1.69-.03*i,.04)}
 })
 at([14.03,3.6,0],0,()=>{
  box([0,0,.012],[.34,.24,.02],oak,'satin');for(const s of [-1,1]){box([s*.165,0,.14],[.012,.24,.26],oak,'satin');for(const z of [.07,.2])box([0,s*.116,z],[.34,.01,.075],oak,'satin')}
  for(let i=0;i<13;i++)box([-.142+i*.0235,.004*sin(i*4),.152+.006*sin(i*7)],[.006,.2,.262],[burgundy,navy,cream,ochre,sage,rust,ink][i*3%7],'paper',0,[0,.05*sin(i*5),0])
 })
 // A record of the evenings: ten prints clipped to three wires.
 wall(15.86,()=>{
  flat('wall',[0,-.008,2.235],.42,.067,[PI/2,-.02,0])
  const rowsOf=[[0,3,2.09],[3,4,1.74],[7,3,1.39]]
  for(const [first,n,z] of rowsOf){
   const span=.79,dip=x=>z-.03*(1-(x/span)**2)
   cord([-1,-.5,0,.5,1].map(t=>[t*span,-.014,dip(t*span)]),.0014,ink,'satin',10)
   for(const s of [-1,1])cylinder([s*span,-.012,z],.006,.024,brass,'metal',6,[PI/2,0,0])
   for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*.385+.02*sin(i*9+first),j=first+i,h=dip(x)
    pin('photos',x,h-.122,.208,.233,cell(j,5,2),.05*sin(j*5.3),.012,.008);box([x,-.026,h-.004],[.011,.016,.036],0xc7a470,'satin')
   }
  }
 })
 // Studio desks. A different thing is half done at each one.
 const desk=(x,z,draw,yaw=0,y=.751)=>at([x,-z,y],yaw,draw)
 desk(2.6,-10.1,()=>{
  // The lamp that walks, version seven: three knees and a shade.
  for(let i=0;i<3;i++){const a=i*tau/3+.4;cord([[.012*cos(a),.012*sin(a),.17],[.075*cos(a),.075*sin(a),.125],[.095*cos(a),.095*sin(a),.004]],.0055,oak,'satin',2);ball([.075*cos(a),.075*sin(a),.125],[.011,.011,.011],brass,'metal',undefined,6)}
  cylinder([0,0,.178],.026,.02,oak,'satin',12);lathe([0,0,.19],[[.02,0],[.052,.03],[.044,.075],[0,.092]],cream,'satin',14);cylinder([0,0,.196],.03,.004,0xffd08c,'lights',10)
  cord([[.02,.01,.18],[.09,.05,.06],[.17,.06,.004],[.27,.02,.003]],.002,burgundy,'satin',9)
 })
 desk(3.12,-10.0,()=>flat('invention',[0,0,.002],.42,.3),.12)
 desk(3.36,-9.98,()=>pen(burgundy),.9)
 desk(2.98,-10.42,()=>stack([0,2]),1.2)
 desk(2.33,-10.42,()=>mug(rust))
 for(const [i,[x,z,a]] of [[2.32,-9.93,.2],[2.4,-9.83,-.12]].entries())desk(x,z,()=>flat('notes',[0,0,.0016],.076,.076,[0,0,0],cell(i+1,9)),a)
 desk(6.62,-10.1,()=>{
  // A row of paper chairs, each less wrong than the last.
  for(let i=0;i<5;i++)at([i*.095,.02*sin(i*2),0],.3*sin(i*3),()=>{
   const c=[0xe7dcc3,0xd9b98a,0xe7dcc3,0xc98a86,burgundy][i];box([0,0,.03],[.044,.044,.003],c,'paper');box([0,.021,.058],[.044,.003,.056],c,'paper');for(const s of [-1,1])box([s*.02,0,.015],[.003,.044,.03],c,'paper')
  })
 })
 desk(7.08,-10.06,()=>flat('plan',[0,0,.0018],.56,.234),-.16)
 at([6.28,10.3,.751],0,()=>{
  // Offcuts of tracing paper, kept because one of them has the good arch.
  lathe([0,0,0],[[0,0],[.07,0],[.075,.02],[.07,.2],[.066,.2],[.06,.02]],0x8a9a8c,'satin',14)
  for(let i=0;i<5;i++){const a=i*golden;cylinder([.034*cos(a),.034*sin(a),.22+.03*sin(i*3)],.014,.4,[cream,0xdfe7ea,cream,0xd9c79c,cream][i],'paper',8,[.11*sin(a),-.11*cos(a),0])}
 })
 desk(6.75,-10.38,()=>{notebook(navy);at([.13,.02,0],.4,()=>pen())},-.3)
 desk(7.2,-10.36,()=>mug(cream),2)
 desk(10.64,-10.1,()=>stack([4,5,1]),.5)
 desk(11.2,-10.36,()=>{
  // Headphones laid flat over their own cable.
  cord(Array.from({length:9},(_,i)=>{const a=PI*(-.08+1.16*i/8);return [.088*cos(a),.1*sin(a),.022]}),.009,ink,'satin',14)
  for(const s of [-1,1])cylinder([s*.088,-.02,.022],.038,.032,0x33343a,'satin',14,[0,PI/2-.2*s,0])
  cord([[-.09,-.06,.006],[-.02,-.13,.003],[.1,-.1,.003],[.07,-.02,.003],[-.03,-.04,.004],[.02,-.14,.003],[.19,-.13,.003]],.0025,ink,'satin',22)
 })
 desk(10.98,-10.42,()=>k.herb(5,cream))
 desk(10.72,-10.44,()=>{
  // A pinhole camera made from a tea box, on a tripod made from pencils.
  for(let i=0;i<3;i++){const a=i*tau/3+.5;cord([[0,0,.17],[.085*cos(a),.085*sin(a),.003]],.0045,[ochre,burgundy,navy][i],'satin',1)}
  box([0,0,.215],[.12,.075,.085],walnut,'satin');box([0,-.039,.215],[.036,.004,.036],brass,'metal');cylinder([0,-.042,.215],.003,.003,ink,'paper',6,[PI/2,0,0]);box([.03,0,.262],[.022,.022,.01],brass,'metal')
 },.7)
 desk(11.1,-10.0,()=>k.lamp(0x6a2a33),1.1)
 desk(2.62,-16.55,()=>k.lamp(0x3b3d42),2.5)
 desk(2.95,-16.62,()=>{
  // A radio, opened to see how it works. Its screws wait in a saucer.
  box([0,0,.075],[.25,.09,.15],walnut,'satin');box([0,-.046,.075],[.232,.004,.132],0xd9c79c,'cloth');for(const s of [-1,1])cylinder([s*.075,-.054,.04],.016,.016,brass,'metal',12,[PI/2,0,0])
  box([.02,-.05,.112],[.13,.003,.028],0xffcf8a,'lights');box([.29,-.02,.004],[.25,.15,.006],walnut,'satin',0,[0,0,.5])
  box([.03,-.17,.006],[.1,.07,.004],0x2f6b4c,'satin',0,[0,0,.2]);for(let i=0;i<7;i++)box([.0+i*.012,-.17+.018*sin(i*4),.013],[.008,.01+.006*(i%3),.01],[ink,ochre,steel,rust][i%4],'satin',0,[0,0,.2])
  for(let i=0;i<4;i++)cord([[-.01+i*.012,-.05,.05],[.0+i*.014,-.1,.05+.01*i],[.01+i*.012,-.15,.012]],.0015,[burgundy,navy,ochre,sage][i],'satin',6)
  lathe([-.2,-.1,0],[[0,0],[.03,0],[.045,.01],[.043,.011],[.028,.004]],cream,'glaze',12);for(let i=0;i<5;i++)cylinder([-.2+.017*cos(i*golden),-.1+.017*sin(i*golden),.007],.003,.005,steel,'metal',5)
 },.1)
 desk(3.32,-17.02,()=>mug(sage),1)
 desk(6.95,-16.62,()=>stack([3,1,0,4]),.2)
 desk(7.24,-16.86,()=>{
  // The next blanket, still on its needles.
  lathe([0,0,0],[[0,0],[.1,0],[.125,.05],[.13,.09],[.122,.09],[.11,.04]],0xb48a57,'cloth',16)
  for(const [x,y,z,r,c] of [[-.045,.02,.085,.055,0xe6ddca],[.05,.03,.08,.05,burgundy],[.0,-.05,.085,.048,ochre]]){ball([x,y,z],[r,r,r],c,'cloth',undefined,10);for(let i=0;i<3;i++)add(new T.TorusGeometry(r*.99,.0028,3,16),new T.Color(c).multiplyScalar(.82).getHex(),'cloth',[x,y,z],[i*1.1+x*9,i*.8,0])}
  at([-.24,-.03,.004],.25,()=>{k.drape([[.09,.004],[.03,.014],[-.05,.008],[-.11,.004]],.17,{to:'knit',folds:3,depth:.006,nu:6,nv:5});for(const s of [-1,1])cylinder([.04*s,.092,.016],.0035,.25,oak,'satin',6,[0,PI/2-.1*s,.09*s])})
  cord([[.05,-.02,.1],[-.05,-.13,.02],[-.13,-.12,.004],[-.16,-.04,.012]],.0022,0xe6ddca,'cloth',9)
 },.1)
 desk(6.66,-16.52,()=>k.lamp(0x53624f),-.6)
 desk(6.72,-16.9,()=>{notebook(burgundy);at([-.11,0,0],-.2,()=>pen(ochre))},.35)
 desk(7.22,-16.5,()=>k.cup(rust))
 desk(10.9,-16.95,()=>flat('invention',[0,0,.002],.28,.2),-.2)
 for(let i=0;i<3;i++)desk(10.66+i*.09,-16.64-.02*i,()=>flat('notes',[0,0,.0016],.076,.076,[0,0,0],cell(i+4,9)),.2-.16*i)
 desk(15,-16.5,()=>k.orchid(9,0xf1ead9,0x3c4a50))
 desk(14.72,-16.86,()=>stack([2,5]),1.3)
 desk(15.2,-16.88,()=>mug(navy),.6)
 // West light, for whatever will grow in it.
 for(const [i,[z,c]] of [[17.42,rust],[17.2,cream],[15.6,0x5f7d86],[14.86,rust],[12.62,cream],[12.0,sage],[8.9,rust],[8.7,0x5f7d86],[8.3,cream]].entries())at([.058,z,1.06],i*2,()=>k.herb(40+i,c,1.15+.35*sin(i*4)))
 // Writing desks, nearest the easel and the piano.
 desk(2.42,-6.55,()=>{open('guests',.3,.2);at([.21,0,0],.5,()=>pen(navy))},.06,.7465)
 desk(2.1,-6.68,()=>mug(ochre),2,.7465)
 desk(7.6,-6.74,()=>flat('washes',[0,0,.002],.15,.176,[0,0,0],cell(1,3)),.2,.7465)
 desk(8.2,-6.55,()=>{
  box([0,0,.007],[.22,.085,.012],ink,'satin');for(let i=0;i<12;i++)cylinder([-.09+(i%6)*.036,(i>5?.019:-.019),.0145],.0145,.004,[0xc23b2c,0xe08a35,0xe7c04a,0x86a052,0x3e6f5c,0x3f7da0,0x2f4a80,0x6a4080,0xa04a68,0x7a5236,0xd9b48f,0xf0ede4][i],'glaze',10)
  at([.05,.15,0],0,()=>jar([walnut,oak,ink],0xb9ccd2,.08));at([.0,-.075,0],1.4,()=>pen(walnut,.17))
 },-.1,.7465)
 desk(13.42,-6.3,()=>{flat('score',[0,0,.002],.16,.213);flat('score',[.05,.01,.0035],.16,.213,[0,0,-.16])},-.08,.7465)
 desk(13.98,-6.27,()=>mug(cream),1,.7465)
 // Coats go over the ten chairs that never move. Bags stay under the desks.
 for(const [x,z,yaw,c,l] of [[4.1,-11.164,0,0x6d2233,0x3a141d],[8.1,-9.316,PI,0x3f5a73,0x24384a],[12.13,-15.732,PI,0xa97f4d,0x6b4b2c],[16.15,-9.272,PI,0x5d7460,0x3c4d40]])
  at([x,-z,0],yaw,()=>k.coat(c,l))
 at([3.52,9.72,.01],.12,()=>k.backpack(0x3d5247));at([10.4,9.72,.01],-.1,()=>k.tote(0xe2d6bd,'photos'));at([7.52,17.3,.01],PI+.2,()=>k.backpack(0x74503a))
}
function bench(k){
 const {at,box,cylinder,cord,ball,add,flat,stack}=k
 // A slim riser for the ones that came out right, along the window side.
 at([21.3,18.09,.799],-PI/2,()=>{
  for(const [z,w] of [[.23,1.2],[.44,1.2]])box([0,0,z],[w,.15,.014],oak,'satin')
  for(const x of [-.59,0,.59])box([x,.055,.22],[.012,.012,.44],ink,'satin')
  flat('log',[-.34,-.0765,.128],.15,.195,[PI/2,.03,0])
  const shelf=(x,z,draw)=>at([x,0,z+.007],0,draw),low=.23,high=.44
  shelf(-.48,high,()=>{const g=new T.LatheGeometry([[0,0],[.03,0],[.048,.05],[.03,.1],[.036,.13],[.032,.13]].map(v=>new T.Vector2(...v)),12).rotateX(PI/2);add(g,0xb8713e,'metal')})
  shelf(-.27,high,()=>{for(let i=0;i<9;i++)box([0,0,.009+i*.018],[.062-.005*i,.062-.005*i,.018],i%2?0xd98ba0:0xcf7690,'satin',0,[0,0,i*.24])})
  shelf(-.06,high,()=>{ball([0,0,.056],[.05,.05,.05],0xf4dfb2,'satin',undefined,12);cylinder([0,0,.004],.034,.008,ink,'satin',14)})
  shelf(.19,high,()=>{box([0,0,.045],[.15,.052,.05],rust,'satin');box([0,0,.076],[.13,.046,.014],cream,'satin');for(let i=0;i<5;i++)box([-.055+i*.027,-.0265,.052],[.018,.001,.02],navy,'glaze');for(const s of [-1,1])cylinder([s*.045,0,.012],.012,.056,ink,'satin',10,[PI/2,0,0])})
  shelf(.42,high,()=>{for(let i=0;i<3;i++)add(new T.TorusGeometry(.044-.009*i,.0035,4,20),[sage,ochre,burgundy][i],'satin',[0,0,.05],[i*1.1,i*.7,0]);cylinder([0,0,.003],.03,.006,ink,'satin',12)})
  // Six tiny dining chairs, printed one evening for no reason at all.
  shelf(-.5,low,()=>{for(let i=0;i<6;i++)at([i*.068,.018*(i%2?1:-1),0],.5*sin(i*4),()=>{box([0,0,.024],[.032,.032,.006],0xb64c5b,'satin');box([0,.015,.047],[.034,.007,.026],0xb64c5b,'satin');for(const a of [-1,1])for(const b of [-1,1])box([a*.013,b*.013,.011],[.003,.003,.022],ink,'satin')})})
  shelf(.08,low,()=>stack([2,0]))
  shelf(.38,low,()=>{for(let i=0;i<3;i++){const c=[0x4f8a83,0xd0782f,cream][i];cylinder([i*.056-.03,0,.056],.052,.038,c,'satin',18,[0,PI/2,0]);for(const s of [-1,1])add(new T.RingGeometry(.018,.056,18),ink,'satin',[i*.056-.03+s*.021,0,.056],[0,PI/2,0])}})
 })
 // Purge lines and offcuts, swept to the corner of the bench.
 at([20.6,16.3,.8],.4,()=>{
  for(let i=0;i<7;i++){const a=i*golden,R=sequence(60+i),pts=Array.from({length:7},(_,j)=>[.03*cos(a)+.028*cos(j*1.5+i)+.004*j,.03*sin(a)+.028*sin(j*1.5+i),.003+.004*R(0,2)]);cord(pts,.0016,[0xd0782f,0x4f8a83,cream,0xb64c5b][i%4],'satin',14)}
 })
 // Everything else goes in the bin, which nobody empties.
 at([20.86,17.13,.012],-PI/2,()=>{
  for(const s of [-1,1]){box([s*.17,0,.13],[.012,.26,.26],oak,'satin');box([0,s*.13,.13],[.35,.012,.26],oak,'satin')}
  box([0,0,.03],[.34,.25,.012],oak,'satin');flat('bin',[0,-.1375,.15],.21,.084,[PI/2,0,0])
  const R=sequence(77);for(let i=0;i<15;i++){const p=[R(-.13,.13),R(-.09,.09),R(.2,.29)],c=[0xd0782f,0x4f8a83,cream,0xb64c5b,ochre,navy][i%6];if(i%3===0)cylinder(p,R(.015,.03),R(.05,.1),c,'satin',8,[R(0,3),R(0,3),0]);else if(i%3===1)box(p,[R(.03,.07),R(.02,.05),R(.02,.06)],c,'satin',0,[R(0,3),R(0,3),0]);else cord(Array.from({length:6},(_,j)=>[p[0]+.04*cos(j*1.9+i),p[1]+.03*sin(j*2.1),p[2]+.02*sin(j*3+i)]),.003,c,'satin',12)}
 })
 // On the supply cabinet by the window.
 at([21.05,19.1,1.522],0,()=>k.trailing(41,cream,8,.75,PI*.8))
 at([21.02,19.3,1.522],.4,()=>stack([5,3]))
}
function middle(k){
 const {at,box,cylinder,cord,flat,mug,stack,notebook,pen,jar}=k
 // The leaning board had nothing to lean on. Give it a pair of back legs.
 at([21.648,2.195,1.03],PI/2,()=>flat('story',[0,0,0],1.215,2.017,[PI/2-.1195,0,0]))
 for(const y of [1.76,2.36]){cord([[21.512,y,1.86],[21.45,y,.012]],.011,steel,'metal',1);cylinder([21.45,y,.01],.018,.02,ink,'satin',8)}
 cylinder([21.482,2.06,.96],.007,.6,steel,'metal',6,[PI/2,0,0])
 // Long table: tonight's page, passed from chair to chair.
 const table=(x,z,draw,yaw=0,y=.7785)=>at([x,-z,y],yaw,draw)
 table(23.24,-1.5,()=>jar([burgundy,ink,ochre,navy,walnut],0x8d5a4a))
 table(23.28,-1.92,()=>{flat('draft',[0,0,.0015],.19,.253);flat('draft',[.03,.02,.003],.19,.253,[0,0,.2]);at([.12,-.02,.002],.5,()=>pen(navy))},-PI/2+.1)
 table(23.0,-4.44,()=>{const z=stack([4,1,5]);at([0,0,z],0,()=>k.cup(cream))},.3,.77)
 table(23.6,-.86,()=>stack([0,3]),1.9,.77)
 table(22.92,-.86,()=>mug(ochre),2.4,.77)
 // Maple table: a jigsaw that has been one piece short since spring.
 table(26.31,-2.2,()=>flat('puzzle',[0,0,.002],.495,.36),PI/2,.779)
 table(25.76,-2.34,()=>{box([0,0,.016],[.26,.19,.03],navy,'paper');flat('lid',[0,0,.0315],.258,.1885)},PI/2+.2,.77)
 {
  const R=sequence(12)
  for(let i=0;i<10;i++)at([26.13+R(0,.36),1.72+R(-.05,.14)+(i>5?.86:0),.7805],R(0,6),()=>flat('loose',[0,0,.001],.075,.075,[0,0,0],cell(1+i%5,6)))
 }
 table(26.46,-1.62,()=>mug(cream),1,.77);table(25.72,-2.86,()=>mug(sage),4,.77)
 // At its far end, the whole seventh floor in card, at one to eighty.
 table(26.3,-3.94,()=>loft(k),PI/2,.783)
 table(25.8,-3.72,()=>{notebook(ochre);at([.11,.03,0],.3,()=>pen(ink))},.4,.77)
 // The dark wall between the salon and the kitchen carries the zine rack.
 at([27.98,9.173,0],0,()=>{
  box([0,-.012,1.36],[.84,.022,.94],oak,'satin')
  for(let j=0;j<2;j++){
   const z=1.0+j*.44
   box([0,-.06,z-.005],[.8,.085,.014],oak,'satin');box([0,-.1,z+.045],[.8,.008,.03],oak,'satin')
   for(let i=0;i<3;i++)for(let c=2;c>=0;c--){
    const g=j*3+i;flat('zines',[(i-1)*.262+.008*c,-.072+.012*c,z+.186+.006*c],.185,.36,[PI/2-.09,0,0],cell(g,6),c?0xc9c2b4:0xffffff)
   }
  }
 })
 // A folded plaid over the back of the velvet sofa, seen from the tables.
 at([28.39,3.02,0],PI/2,()=>{
  k.drape([[.19,.7],[.215,.8],[.262,.872],[.36,.862],[.455,.83],[.474,.68],[.482,.5],[.486,.34]],.5,{to:'plaid',folds:3,depth:.007})
  box([-.757,-.03,.672],[.11,.38,.38],ochre,'cloth',.05,[0,-.16,0])
 })
}
// Chipboard walls, match-end columns and dots for tables. One paper lamp in
// it is lit, over the same table the model stands on.
function loft({box,cylinder}){
 const s=1/80,W=49*s,D=20.45*s,wall=(x0,y0,x1,y1,h=.034,c=0xd8c49e)=>box([(x0+x1)/2*s-W/2,(y0+y1)/2*s-D/2,.008+h/2],[max(abs(x1-x0)*s,.0025),max(abs(y1-y0)*s,.0025),h],c,'paper')
 box([0,0,-.003],[W+.03,D+.03,.022],0xb99a6b,'paper')
 for(const [a,b,c,d] of [[0,0,4.4,0],[4.44,0,20.1,0],[4.44,3.2,20.1,3.2],[20.1,0,20.1,3.2],[21.55,13.73,21.55,20.45],[21.55,13.73,30.8,13.73],[27.1,9.2,27.1,13.73],[27.1,9.2,30.8,9.2],[32.9,11.5,32.9,20.45],[36.6,0,36.6,9.6],[36.6,9.6,43.6,9.6],[43.6,0,43.6,9.6],[0,20.45,49,20.45]])wall(a,b,c,d)
 for(const x of [5.12,10.65,16.2,21.63,27.22,32.86,38.35,43.86])for(const y of [7,13.53])if(y<10||x<21||x>28)box([x*s-W/2,y*s-D/2,.028],[.007,.007,.04],0xe9dfc8,'paper')
 const put=(x,y,w,d,h,c)=>box([x*s-W/2,y*s-D/2,.008+h/2],[w*s,d*s,h],c,'satin')
 for(const x of [2.95,6.95,10.98,15])for(const y of [10.24,16.7])put(x,y,3.45,1.52,.009,ink)
 put(23.26,2.65,1.02,4,.01,burgundy);put(26.09,2.65,.94,3.68,.01,oak);put(23.48,10.91,3.28,1.14,.012,cream);put(28.39,3.02,.92,2.18,.009,burgundy);put(30.4,3,3.8,4.6,.001,0x9a2f3a);put(45.9,17.6,4,3.6,.001,0x9a2f3a);put(45.9,17.6,1.43,1.28,.005,walnut);put(13.62,3.7,1.4,.5,.01,ink);put(8.9,4.4,.6,.2,.02,rust)
 cylinder([26.09*s-W/2,2.65*s-D/2,.05],.007,.007,0xffd08c,'lights',10);cylinder([26.09*s-W/2,2.65*s-D/2,.033],.0008,.03,ink,'satin',4)
}
function kitchen(k){
 const {at,box,cylinder,add,herb}=k
 // Herbs along the sill, close to the sink that waters them.
 for(const [i,[x,c]] of [[23.24,rust],[23.42,cream],[24.42,rust],[24.6,0x5f7d86]].entries())at([x,13.752,1.175],i,()=>herb(20+i,c))
 // Half a loaf. The knife has not been put away.
 at([24.94,10.62,.959],PI/2+.12,()=>{
  box([0,0,.009],[.34,.2,.018],0xa9794a,'satin');box([-.2,0,.009],[.07,.05,.018],0xa9794a,'satin')
  const loaf=new T.CapsuleGeometry(.052,.1,4,12).rotateZ(PI/2);add(loaf,0xa8642f,'paper',[.045,.02,.06]);cylinder([-.022,.02,.062],.0485,.004,0xecd9b0,'paper',14,[0,PI/2,0])
  for(let i=0;i<2;i++)cylinder([-.075-.02*i,.012-.02*i,.024+.012*i],.047,.011,0xecd9b0,'paper',14,[.1,.12*i,0])
  for(let i=0;i<3;i++)box([.02+.035*i,.02,.112],[.006,.05,.003],0xe0b77a,'paper',0,[0,0,.5])
  box([.02,-.075,.021],[.17,.022,.002],steel,'metal');box([.135,-.075,.024],[.085,.02,.013],ink,'satin')
 })
}
// Attached to the refrigerator's own module, so each note stays with a door.
function magnets(k){
 const {at,cylinder,flat}=k
 at([26.236,0,0],-PI/2,()=>{
  for(const [y,z,w,h,sub,c,a] of [[10.4,1.66,.1,.1,[0,0,112/360,112/170],burgundy,.05],[10.57,1.55,.125,.189,[122/360,0,110/360,166/170],navy,-.03],[10.38,1.43,.105,.124,[242/360,0,112/360,132/170],ochre,.04],[11.42,1.66,.076,.076,null,sage,-.06]]){
   flat(sub?'fridge':'notes',[-y,-.0005,z],w,h,[PI/2,a,0],sub||cell(7,9));cylinder([-y,-.004,z+h*.4],.009,.007,c,'glaze',10,[PI/2,0,0])
  }
 })
}
function salonTable(k){
 const {at,flat,stack,candle,pen}=k
 at([29.98,3.42,.4185],.1,()=>{const z=stack([5,0]);at([.02,.02,z],0,()=>candle(.06,.024,0xe9dcc2))})
 at([30.76,2.61,.4185],-.2,()=>{flat('tonight',[0,0,.0015],.16,.208);for(let i=0;i<4;i++)flat('asks',[-.14-.01*i,.02+.008*i,.002+.0006*i],.074,.1,[0,0,.2+.1*i],cell(i%3,3));at([.105,0,0],.1,()=>pen(burgundy))})
 // Thrown over the nearer sling chair on the way out of a long evening.
 at([31.94,1.382,0],Math.atan2(-1.57,-1.628),()=>k.drape([[.42,.2],[.425,.42],[.415,.68],[.38,.822],[.315,.842],[.235,.822],[.17,.775],[.115,.625],[.05,.555],[-.04,.525],[-.14,.53]],.4,{c:sage,folds:4,depth:.009,nu:10,nv:18,slip:-.1}))
}
function east(k){
 const {at,box,cylinder,lathe,ball,add,flat,cup,open,pen,stack,drape}=k
 const table=(x,z,draw,yaw=0)=>at([x,-z,.338],yaw,draw)
 // Three jars, one nearly empty, and the cups nobody has cleared yet.
 for(let i=0;i<3;i++)table([46.51,46.5,46.52][i],[-17.7,-17.84,-17.98][i],()=>{
  const c=[0x6f8a4a,0x4a3524,0x6d5a7c][i],h=[.075,.05,.02][i]
  cylinder([0,0,h/2+.004],.039,h,c,'paper',14);lathe([0,0,0],[[0,0],[.042,0],[.043,.004],[.043,.02]],0xb9c4bf,'glaze',16)
  for(const z of [.022,.108])add(new T.TorusGeometry(.0425,.0016,4,18),0xc9d3ce,'glaze',[0,0,z]);cylinder([0,0,.12],.041,.022,0xc19a68,'paper',16)
  for(const a of [.5,2.6,4.6])box([.0425*cos(a),.0425*sin(a),.06],[.002,.002,.09],0xc9d3ce,'glaze')
  flat('labels',[-.0438,0,.062],.062,.0165,[PI/2,-PI/2,0],[0,i/3,1,1/3])
 })
 for(const [x,z,c] of [[45.26,-17.08,0xa9b79b],[45.56,-17.05,0x8b5a43],[45.98,-18.16,0xa9b79b]])table(x,z,()=>cup(c))
 table(45.36,-17.6,()=>{box([0,0,.016],[.1,.072,.032],cream,'paper');flat('deck',[0,0,.0325],.1,.072)},-PI/2+.2)
 for(let i=0;i<3;i++)table(45.44+.05*i,-18.07+.018*i,()=>flat('asks',[0,0,.0012+.0006*i],.074,.1,[0,0,0],cell(i,3)),.5-.35*i)
 table(45.36,-17.33,()=>{box([0,.004,.006],[.1,.04,.012],walnut,'satin');flat('menu',[0,0,.085],.105,.144,[PI/2-.12,0,0]);at([0,.003,0],PI,()=>flat('menu',[0,0,.085],.105,.144,[PI/2+.12,0,0]))},PI)
 table(45.72,-18.1,()=>{for(const s of [-1,1])box([.004*s,0,.004+.003*s],[.007,.17,.003],0xc79f63,'satin',0,[0,0,.05*s])},1.1)
 // The knitted blanket that is always over one chair or the other.
 at([47.495,19.104,0],-.627,()=>at([-.05,0,0],.05,()=>drape([[.44,.2],[.435,.45],[.425,.74],[.385,.89],[.29,.93],[.185,.885],[.135,.72],[.085,.555],[.02,.53],[-.12,.532],[-.28,.527],[-.39,.482],[-.42,.33]],.46,{to:'knit',folds:4,depth:.016,nu:14,nv:26,slip:.12})))
 at([43.608,18.927,0],.681,()=>{box([.05,.12,.63],[.36,.12,.34],0xe8dfcd,'cloth',.055,[-.32,.05,0]);cylinder([-.08,.02,.6],.13,.075,burgundy,'cloth',22,[PI/2-.42,0,0]);ball([-.08,-.024,.62],[.014,.01,.014],0x4c1420,'cloth',undefined,7)})
 at([44.7,20.12,.512],0,()=>k.orchid(3,0xc65f92))
 // One piece of the bay, in the wrong room.
 at([46.05,19.94,.513],.7,()=>flat('loose',[0,0,.0012],.075,.075,[0,0,0],cell(0,6)))
 // Spare blankets on the low bench. The welcome desk keeps a guest book.
 at([39.05,15.81,.292],0,()=>{for(let i=0;i<4;i++)box([.006*sin(i*3),0,.035+i*.066],[.46,.34,.064],[0xd9cfba,burgundy,ochre,0x6f8288][i],'cloth',.026,[0,0,.05*sin(i*4)])})
 at([39.75,15.8,.292],.2,()=>stack([1,4,3]))
 at([40.5,10.64,.8905],PI,()=>{open('guests',.36,.24);at([.23,.01,0],.3,()=>pen(navy))})
 at([40.62,10.24,.8905],1,()=>k.orchid(12,0xe9dfe4,burgundy))
 // Lobby table: a game stopped mid-thought. White to move, and winning.
 at([48.16,11.36,.753],PI/2,()=>{
  box([0,0,.008],[.4,.4,.016],walnut,'satin')
  for(let i=0;i<8;i++)for(let j=0;j<8;j++)if((i+j)%2)box([(i-3.5)*.045,(j-3.5)*.045,.0165],[.045,.045,.001],0xe3cda2,'satin')
  const man=(i,j,c,h)=>lathe([(i-3.5)*.045,(j-3.5)*.045,.017],[[0,0],[.014,0],[.013,.006],[.006,.012],[.005,h*.62],[.009,h*.7],[.008,h*.92],[0,h]],c,'satin',7)
  for(const [i,j,h] of [[0,1,.034],[1,1,.034],[5,1,.034],[6,2,.034],[7,1,.034],[3,3,.034],[6,0,.066],[3,5,.06],[4,0,.042],[5,3,.05]])man(i,j,0xeee2c6,h)
  for(const [i,j,h] of [[0,6,.034],[1,5,.034],[4,4,.034],[5,6,.034],[6,6,.034],[7,5,.034],[6,7,.066],[2,7,.06],[5,7,.042],[2,4,.05]])man(i,j,0x3b2419,h)
  for(let i=0;i<4;i++)at([.25,.12-.032*i,0],0,()=>lathe([0,0,0],[[0,0],[.014,0],[.013,.006],[.006,.012],[.005,.021],[.009,.024],[0,.034]],i%2?0x3b2419:0xeee2c6,'satin',7))
 })
}
function conference(k){
 const {at,box,lathe,flat,mug,pen,stack}=k
 // The floor itself, unrolled under four weights, with counters for people.
 at([1.6,1.88,.7965],-.02,()=>{
  flat('plan',[0,0,.0015],.72,.3)
  for(const [x,y] of [[23.3,4],[26,3.4],[30.4,3],[45.9,17.6],[13.6,4.4],[20,16.6],[23.5,11.9]]){const u=(x/49-.5)*.69,v=(.5-y/20.45)*.27;lathe([u,v,.002],[[0,0],[.011,0],[.01,.004],[.004,.011],[.0075,.018],[0,.026]],[burgundy,ochre,sage,navy][(x*7|0)%4],'satin',8)}
  at([-.45,.02,0],0,()=>mug(burgundy));box([.32,-.11,.014],[.045,.045,.026],steel,'metal',0,[0,0,.4]);box([-.32,-.12,.012],[.06,.04,.022],0x8d5a4a,'cloth',0,[0,0,-.2]);at([.45,.02,0],.3,()=>pen(rust))
 })
 at([3.2,1.36,.7965],.7,()=>stack([2,4]))
 // Votes so far, on the inside of the glass.
 at([4.502,1.08,0],-PI/2,()=>{
  for(let i=0;i<9;i++){const x=(i%4-1.5)*.125+.02*sin(i*5),z=1.72-Math.floor(i/4)*.13+.012*cos(i*7),a=.09*sin(i*4);box([x,-.0008,z],[.076,.0012,.076],new T.Color(noteColour[i]).getHex(),'paper',0,[0,-a,0]);k.pin('notes',x,z,.076,.076,cell(i,9),a,-.0035,.006)}
 })
}

export function dressing(model){
 const layer=new T.Group()
 layer.name='16 Dressing'
 const sheet=printed(matchMedia('(pointer:coarse)').matches),kit=props(sheet)
 // The salon table can be cleared for a party, and refrigerator doors swing.
 // Pieces on those join the furniture's own module and follow it.
 const module=(floor,name)=>model.children.find(o=>o.name.startsWith(floor))?.children.find(o=>o.name===name)
 const zone=(name,draw,parent=layer)=>{
  if(!parent)return
  draw(kit)
  const parts=kit.take()
  const g=mergeGeometries(parts,false)
  parts.forEach(p=>p.dispose())
  if(parent!==layer){parent.updateWorldMatrix(true,false);g.applyMatrix4(parent.matrixWorld.clone().invert())}
  const mesh=new T.Mesh(g,sheet.material)
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
 }
 model.add(layer);workingPlan(model)
 zone('Dressing · studio',west);zone('Dressing · print bench',bench)
 zone('Dressing · tables',middle);zone('Dressing · kitchen',kitchen)
 zone('Dressing · tea and lobby',east);zone('Dressing · conference',conference)
 zone('Dressing · refrigerator',magnets,module('09','Kitchen'))
 zone('Dressing · coffee table',salonTable,module('10','Salon'))
 return layer
}
