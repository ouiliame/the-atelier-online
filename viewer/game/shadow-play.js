// A single backlit paper cut-out for the projection wall. This also runs
// the rehearsal if the browser cannot allocate a second WebGL context.
export function shadowFrame(g,progress,post=false,bill=false){
 const w=g.canvas.width,h=g.canvas.height
 g.save()
 g.scale(w/1024,h/576)
 const glow=g.createRadialGradient(516,266,45,512,275,574)
 for(const [x,c] of [[0,'#fff1c6'],[.47,'#f2b76b'],[.8,'#a84335'],[1,'#43122a']])glow.addColorStop(x,c)
 g.fillStyle=glow;g.fillRect(0,0,1024,576)
 function path(d,fill){g.fillStyle=fill;g.fill(new Path2D(d))}
 function oval(x,y,a,b,r,c){g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,r,0,Math.PI*2);g.fill()}
 const ink='#321324'
 for(let i=0;i<44;i++)oval((41+167*i)%1024,(99+i*83)%478,1+i%3,1+i%3,0,'#ffefca99')
 path('M0 437 Q180 393 350 475 T780 436 Q930 395 1024 435 V576 H0Z','#913d38')
 path('M0 443 Q100 473 240 462 T600 474 Q840 425 1024 448 V576 H0Z',ink)
 g.fillStyle=ink
 if(post)g.fillRect(506,186,12,300)
 else g.fillRect(510,0,4,186)
 for(const sign of [-1,1]){
  g.save();g.translate(512,188);g.scale(sign*(.84+.16*Math.cos(progress*6*Math.PI)),1)
  path('M0 0Q76 -102 172 -84 Q153 -28 105 -2 Q146 63 68 86 Q22 74 0 0',ink)
  path('M12 0L148 -69L104 -14ZM15 9L110 33L68 72Z','#914339')
  oval(94,-38,19,12,-.57,'#efbb71');oval(95,-38,11,7,-.57,ink)
  oval(64,41,9,11,-.52,'#f3cb8d')
  path('M0 0Q2 -47 44 -55Q7 -39 6 0',ink)
  g.restore()
 }
 oval(512,194,12,45,0,ink)
 const x=post?Math.min(434,137+749*progress):137+749*progress
 g.save();g.translate(x,442-9*Math.abs(Math.sin(progress*5*Math.PI)))
 for(const shape of [[-43,-8,12,12,0],[0,-3,45,29,-.22],[44,-35,25,23,0],[63,-29,15,12,0],[35,-78,10,39,-.42],[16,-69,9,32,-.7],[-12,21,24,7,0],[27,20,21,7,0]])oval(...shape,ink)
 oval(54,-40,3,3,0,'#ffdfa6')
 g.restore()
 for(const side of [0,1]){
  g.save();g.translate(1024*side,0);g.scale(side?-1:1,1)
  path('M0 0H298Q199 148 39 268Q78 372 87 576H0Z','#441328')
  path('M0 0H173Q125 146 22 236Q55 128 0 0','#782736')
  path('M4 0H75Q74 146 0 201Z',ink)
  g.restore()
 }
 if(bill){
  g.font='40px Atelier,Georgia,serif';g.textAlign='center';g.fillStyle='#ffde9f'
  g.fillText('The Moth & the Hare',512,541)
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
   if(t>=(stand?.4:1))change(stand?'blocked':'clear')
   else frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
 }
 return {setMount,sweep,dispose:()=>cancelAnimationFrame(frame)}
}
