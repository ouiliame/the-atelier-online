// A lantern show on the actual salon screen. Keep the carved proscenium
// and painted landscape on one backing sheet per screen. Only the clock,
// moth, hare and fireflies move. No separate render loop for the projector.
const backing=new WeakMap(),shapes=new Map()
const {PI,cos,sin}=Math,tau=PI*2
const ink='#211025',bronze='#883f35',brass='#eaaa55',gold='#ffe195'
function path(g,d,fill,stroke,w=1.6){
 let p=shapes.get(d)
 if(!p){p=new Path2D(d);shapes.set(d,p)}
 if(fill){g.fillStyle=fill;g.fill(p)}
 if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(p)}
}
function ellipse(g,x,y,r,h,color,a=0){
 g.beginPath();g.ellipse(x,y,r,h,a,0,tau);g.fillStyle=color;g.fill()
}
function ring(g,r,color,w=1.6){
 g.beginPath();g.arc(0,0,r,0,tau)
 g.strokeStyle=color;g.lineWidth=w;g.stroke()
}
function fill(gradient,colors){
 colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
 return gradient
}
function jewel(g,x,y,s,color){
 g.save();g.translate(x,y);g.scale(s,s)
 path(g,'M0 -1.4Q.09 -.08 1 0Q.09 .08 0 1.4Q-.09 .08 -1 0Q-.09 -.08 0 -1.4Z',color)
 g.restore()
}
function scenery(g){
 const sky=fill(g.createRadialGradient(512,252,36,512,298,530),
  ['#fffad4','#ffdb83','#ec9a48','#9c3939','#361123'])
 g.fillStyle=sky;g.fillRect(0,0,1024,576)
 g.save();g.translate(512,223)
 for(const r of [164,177,216,221,248,274])ring(g,r,'#ffedaf85',r===221?3:1.4)
 for(let i=0;i<96;i++){
  g.rotate(tau/96)
  g.fillStyle='#8c393438';g.fillRect(-1.2,179,2.4,i%4?11:34)
  if(i%4)continue
  path(g,'M0 168L-8 276L0 410L8 276Z','#fffad329')
  path(g,'M0 218Q2 247 26 248Q2 248 0 268Q-2 248 -26 248Q-2 247 0 218Z','#ffedaab0')
  ellipse(g,0,248,3.5,3.5,'#853326cc')
 }
 g.restore()
 // Layers of hills catching the light through the wings.
 path(g,'M0 240Q116 344 254 311T475 345Q601 375 730 307T1024 290V576H0Z','#c959324a')
 path(g,'M0 362Q203 265 420 402Q629 330 731 366T1024 331V576H0Z','#a93b333b')
 path(g,'M0 360Q150 310 371 404T754 410Q853 362 1024 364V576H0Z','#902a3a3d')
 path(g,'M0 390C224 507 245 430 458 452S804 467 1024 399V576H0Z','#84273968')
 path(g,'M0 452Q514 479 1024 452V576H0Z',fill(g.createLinearGradient(0,460,0,576),['#45182d','#231127','#140a19']),brass,3)
 for(const sign of [-1,1]){
  g.save();g.translate(512,0);g.scale(sign,1)
  // Floral scrolls on the lip of the puppet stage.
  path(g,'M0 480Q127 484 279 479C353 476 330 539 302 525C278 514 303 492 306 509M298 477Q358 467 388 505T496 502',null,'#b96b41',2)
  for(let i=0;i<8;i++){
   const x=336+i*16,y=482+31*Math.sin(i*.32)
   ellipse(g,x,y,15,5,i%2?brass:bronze,-.8)
   ellipse(g,x-4,y+13,14,4,i%2?bronze:brass,.8)
  }
  // Silk drapes with brass cords. Fold highlights follow the gather.
  path(g,'M512 0H102Q153 67 294 98Q370 241 450 267Q397 356 378 574H512Z','#2c0c21')
  const folds=fill(g.createLinearGradient(0,0,0,342),['#531129','#ba3940','#771630','#370b20'])
  for(let i=0;i<6;i++){
   g.save();g.translate(23*i,0)
   path(g,'M278 0Q331 211 434 249Q370 370 398 576H462Q456 331 441 244Q373 158 346 0Z',folds)
   path(g,'M282 0Q331 198 425 244Q334 193 256 0Z','#340d2099')
   path(g,'M440 257Q393 426 421 576H406Q380 443 440 257Z','#8c2437')
   g.restore()
  }
  path(g,'M263 0Q319 193 431 255Q367 419 382 576',null,'#f1b960',5)
  path(g,'M244 0Q317 200 422 259Q356 418 374 576',null,'#b97338',2)
  path(g,'M427 239Q479 246 512 215V236Q478 263 427 255Z','#a85d29',gold,3)
  path(g,'M426 254Q388 262 397 302Q393 263 430 260M423 257Q402 281 415 316',null,brass,4)
  for(const [x,y] of [[397,307],[415,316]]){
   ellipse(g,x,y,6,8,gold)
   for(let i=-5;i<=5;i+=2)ellipse(g,x+i,y+30,2,23,i%3?brass:gold,-i*.04)
  }
  path(g,'M0 0Q111 69 254 42Q371 167 512 84V0Z','#50112a')
  path(g,'M0 0Q117 67 254 42Q370 165 512 84V0Q369 85 257 6Q105 37 0 0Z',folds)
  path(g,'M0 0Q128 69 254 42Q370 165 512 84',null,gold,4)
  for(let i=0;i<31;i++){
   const t=i/30
   const x=254+232*t+26*t*t,y=48+246*t-204*t*t
   g.fillStyle=i%3?'#be7c36':'#ffe396';g.fillRect(x,y,3,i%3?9:17)
  }
  jewel(g,254,51,17,gold)
  g.restore()
 }
}
function backdrop(g){
 let sheet=backing.get(g)
 if(!sheet||sheet.width!==g.canvas.width||sheet.height!==g.canvas.height){
  sheet=document.createElement('canvas')
  sheet.width=g.canvas.width;sheet.height=g.canvas.height
  const ctx=sheet.getContext('2d')
  ctx.scale(sheet.width/1024,sheet.height/576)
  scenery(ctx);backing.set(g,sheet)
 }
 g.drawImage(sheet,0,0)
}

function dial(g,time){
 g.save();g.translate(512,223);g.rotate(time*tau/144)
 for(let i=0;i<12;i++){
  g.rotate(tau/12)
  path(g,'M0 165Q-6 196 -38 211Q0 203 38 211Q6 196 0 165Z','#ac55272e','#ffedafb3')
  jewel(g,0,203,10,'#fff2b5')
 }
 g.restore()
 for(let i=0;i<38;i++){
  const t=time*tau/12+i*3.76
  const x=202+(i*237)%620+16*cos(t),y=108+(i*193)%303-22*sin(t)
  const s=2.2+1.2*sin(3*t)
  ellipse(g,x,y,3*s,3*s,'#fff1ae30')
  if(i%5)ellipse(g,x,y,s,s,'#fff9d8')
  else jewel(g,x,y,s*2.8,'#fff9e2')
 }
}

function moth(g,time,post){
 g.save();g.translate(512,181)
 g.fillStyle=ink;g.fillRect(post?-6:-2,post?0:-206,post?12:4,post?281:206)
 if(post)path(g,'M-58 282Q-8 277 -6 245H6Q8 277 58 282Z',ink,brass)
 else{
  for(const y of [-158,-141,-126])ellipse(g,0,y,5,5,bronze)
  g.translate(0,-94);ring(g,17,ink,4);g.translate(0,94)
  path(g,'M0 -85L8 -65L0 -48L-8 -65Z',ink,gold)
 }
 // Keep the raised set clear even on the highest hop.
 g.scale(1,.87)
 // Front wings lead, with lower wings trailing on separate paper hinges.
 for(const sign of [-1,1]){
  const t=time*tau/12,beat=5*t+.13*sign
  g.save();g.scale(sign,1)
  g.save();g.rotate(.09*sin(beat-.45));g.scale(.91+.09*cos(beat-.5),1)
  path(g,'M3 0Q113 -16 129 41Q98 94 70 98Q83 126 98 115Q94 137 70 123Q58 111 53 92Q10 82 3 0',ink,brass,3)
  path(g,'M11 26Q68 40 106 33Q99 62 75 74Q37 91 11 26','#a9382e')
  ellipse(g,74,54,19,15,gold,-.58);ellipse(g,73,54,12,11,ink);ellipse(g,68,50,4,3,gold)
  for(let i=0;i<6;i++)ellipse(g,83+i*7,86-i*7,2.5,5,brass,.5)
  g.restore()
  g.rotate(.09*sin(beat));g.scale(.86+.14*cos(beat)+.024*sin(11*t),1)
  path(g,'M4 4C36 -95 151 -130 204 -88Q200 -41 152 -4Q147 17 119 16C100 41 39 39 4 4',ink,gold,3)
  path(g,'M13 1Q75 -93 186 -84Q146 -9 86 12Q46 17 13 1','#a6302c')
  for(let i=0;i<4;i++){
   g.save();g.translate(15,0);g.rotate(-.89+i*.19)
   path(g,'M5 0Q40 -6 91 0Q42 9 5 0',i%2?'#ffb853':gold)
   g.restore()
  }
  for(let i=0;i<10;i++)ellipse(g,178-i*14,-51+i*12-i*i*.47,3,5,gold,.86)
  ellipse(g,119,-48,37,24,ink,-.67);ellipse(g,119,-48,30,19,brass,-.67)
  ellipse(g,119,-48,23,15,ink,-.67);jewel(g,119,-48,12,gold)
  path(g,'M12 2Q71 -106 184 -87M40 13Q83 28 136 -10',null,gold,2)
  g.restore()
 }
 path(g,'M-4 -23Q-30 -92 -48 -75C-60 -64 -38 -56 -41 -70M4 -23Q30 -92 48 -75C60 -64 38 -56 41 -70',null,ink,4)
 ellipse(g,0,9,13,52,ink);ellipse(g,0,-27,15,17,ink)
 for(let i=0;i<5;i++)ellipse(g,0,10+i*9,8-i,2,brass)
 jewel(g,0,-9,8,gold)
 g.restore()
}

// A two-hop stand trial ends with the hare's nose at the near edge of
// the brass support. The fallback controller stops at the same point.
const start=177,run=1024-start*2,contact=(512-6-start-71)/run
function hare(g,progress,post,time){
 const t=Math.min(progress,post?contact:1)
 const x=start+t*run
 const gait=t*tau*(post?2/contact:6),arc=Math.abs(sin(gait*.5))
 const reach=sin(gait),h=arc*27
 // Turn the cut-out at the end of its track, with a pause at the stand.
 // Pivot during the pause so the silhouette faces forward at both
 // ends of the loop. Keep the thickness of the brass hinge edge-on.
 const pivot=time>9?11.8:6.2
 const facing=(pivot>9?1:-1)*sin(PI*Math.max(-.5,Math.min(.5,(time-pivot)/.32)))
 ellipse(g,x,460,50-.45*h,5,'#48142880')
 g.save();g.translate(x,423-h)
 g.scale(Math.abs(facing)<.04?.04:facing,1)
 g.lineCap='round'
 // Thighs, forearms and feet pivot independently; gather on landing.
 for(const side of [-1,1]){
  const far=side<0,c=far?'#4e1f2b':ink
  const stride=reach*16+side*8*arc
  g.save();g.translate(21,2);g.rotate(-.64*arc-.03*stride)
  path(g,'M-6 0L1 23Q-2 37 6 38L25 37Q27 31 10 30L5 9Z',c)
  g.restore()
  g.save();g.translate(-25,6);g.rotate(.11+.87*arc-.045*stride)
  path(g,'M-10 -5Q-3 18 -20 23L-24 30Q13 37 15 31Q17 23 -5 21Q13 13 10 -4Z',c)
  g.restore()
 }
 g.rotate(-.13*reach)
 ellipse(g,-51,-4,14,11,gold,.5)
 ellipse(g,-51,-4,11,9,ink,.5)
 path(g,'M-49 6C-53 -24 -34 -34 -14 -29C11 -24 20 -25 35 -46Q40 -33 55 -23C43 -11 42 11 19 15C7 15 2 14 -8 18Q-43 30 -49 6Z',ink)
 path(g,'M-36 -17Q-14 -18 -16 11M-40 -17Q-25 -27 -12 -23M-45 -4Q-42 10 -34 11',null,'#f9b95688',2)
 ellipse(g,-27,-1,6,6,bronze);ellipse(g,-27,-1,3,3,gold)
 g.translate(41,-36);g.rotate(.17*reach-.07*cos(time*tau/3))
 for(const a of [-.9,-.44]){
  g.save();g.rotate(a-.57*arc)
  path(g,'M-8 -4Q-25 -65 3 -81Q20 -54 1 -6Z',ink)
  path(g,'M-6 -20Q-14 -49 2 -69Q6 -46 -6 -20','#b75c3b')
  g.restore()
 }
 path(g,'M-22 -1Q-12 -33 12 -19Q24 -14 29 -6Q38 -2 25 7Q7 15 -11 12Z',ink)
 ellipse(g,10,-8,4.8,4.8,gold);ellipse(g,11,-8,2.7,2.7,ink)
 path(g,'M15 2L40 11M16 3L33 16',null,ink)
 path(g,'M-17 0Q-4 15 8 15L5 20Q-13 17 -23 5Z','#bd3334',brass)
 path(g,'M-18 5Q-44 -20 -71 -8L-59 -2L-69 8Q-48 -1 -18 5','#a72436',brass)
 g.restore()
}

export function shadowFrame(g,progress,post=false,bill=false,time=progress*5){
 backdrop(g)
 g.save()
 g.scale(g.canvas.width/1024,g.canvas.height/576)
 dial(g,time)
 moth(g,time,post)
 hare(g,progress,post,time)
 if(bill){
  g.font='40px Atelier,Georgia,serif';g.textAlign='center';g.fillStyle='#ffde9f'
  g.fillText('The Moth & the Hare',512,541)
 }else{
  // An engraved, text-free lip below the action for the private theatre.
  g.translate(512,522)
  path(g,'M-181 0H-21M21 0H181',null,'#b56e44')
  jewel(g,0,0,14,gold)
  for(const x of [-199,-179,-28,28,179,199])jewel(g,x,0,6,brass)
 }
 g.restore()
}
export function flatStage(canvas,change){
 canvas.width=1024;canvas.height=576
 const g=canvas.getContext('2d')
 let stand,frame
 function setMount(m){
  cancelAnimationFrame(frame)
  stand=m==='stand'
  if(g)shadowFrame(g,0,stand)
  change('idle')
 }
 function sweep(){
  const start=performance.now(),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  change('running')
  function draw(now){
   const t=reduce?1:Math.min(1,(now-start)/2120)
   if(g)shadowFrame(g,t,stand)
   if(t>=(stand?contact:1))change(stand?'blocked':'clear')
   else frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
 }
 return {setMount,sweep,dispose:()=>cancelAnimationFrame(frame)}
}
