import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {PI,cos,sin}=Math,tau=PI*2
const ink='#162e4d',blue='#155891',green='#0a6552',teal='#077e80',red='#ad3524',gold='#a9641a'

// One dry-erase drawing at a time. A second, much lighter pass and a
// slightly flattened nib keep long strokes from looking like a plotter.
function markers(g){
 let seed=815
 const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 function draw(d,c=ink,w=6,a=.94){
  const path=typeof d==='string'?new Path2D(d):d
  g.strokeStyle=c;g.lineWidth=w;g.globalAlpha=a
  g.stroke(path)
  if(w>=5){
   g.save()
   g.translate((rand()-.5)*4,1+rand()*2)
   g.strokeStyle=c;g.globalAlpha=a*.36;g.lineWidth=w*.68
   g.stroke(path);g.restore()
  }
 }
 function line(x,y,u,v,c=ink,w=5,a=.88){
  const p=new Path2D()
  p.moveTo(x,y);p.quadraticCurveTo((x+u)/2+rand()*3-1.5,(y+v)/2+rand()*3-1.5,u,v)
  draw(p,c,w,a)
 }
 function oval(x,y,r,h,c,w=5,angle=0,a=.95,from=0,to=tau){
  const p=new Path2D()
  p.ellipse(x,y,r,h,angle,from,to);draw(p,c,w,a)
 }
 function dot(x,y,r,c=ink,a=1){
  g.fillStyle=c;g.globalAlpha=a;g.beginPath();g.arc(x,y,r,0,tau);g.fill()
 }
 function stripes(shape,x,y,w,h,gap,c,thick=3,alpha=.59){
  g.save();g.clip(typeof shape==='string'?new Path2D(shape):shape)
  for(let u=-h;u<w;u+=gap+rand()*2)line(x+u,y+h,x+u+h*.75,y,c,thick,alpha)
  g.restore()
 }
 function arrow(x,y,dir,c=red,w=5){
  const d=22
  for(const s of [-1,1])line(x,y,x-d*cos(dir+.42*s),y-d*sin(dir+.42*s),c,w)
 }
 return {g,draw,line,oval,dot,stripes,arrow,rand}
}

function botanical({draw,line,oval,dot,arrow,stripes}){
 // A split-leaf study, with a broad terminal blade, folded margins,
 // secondary veins and the little fenestrations along the midrib.
 const leaf='M452 366 C396 189 308 152 193 242 Q103 302 100 450 Q155 367 290 369 '+
  'C211 389 131 433 88 519 Q62 605 125 694 Q122 563 320 494 '+
  'C197 587 133 667 174 763 Q193 812 239 855 Q213 742 350 649 '+
  'C274 738 256 807 296 876 Q342 939 397 963 Q351 875 412 788 '+
  'Q388 871 451 944 Q500 1000 565 1044 Q553 942 613 849 Q641 801 616 746 '+
  'Q673 805 637 915 Q758 806 746 723 Q738 647 604 593 '+
  'Q746 606 781 715 Q859 578 789 500 Q751 461 628 444 '+
  'Q776 430 841 512 Q841 368 737 299 Q669 256 551 312 '+
  'Q643 239 739 253 C657 149 560 161 514 217 Q461 269 452 366 Z'
 stripes(leaf,55,151,810,907,17,green,4,.18)
 draw(leaf,green,10)
 draw('M58 1158 C80 986 48 660 164 470 Q258 317 452 363',teal,8)
 draw('M73 1160 C95 973 65 669 176 482 Q272 329 447 373',green,5)
 draw('M448 348 Q451 500 489 681 Q534 886 562 1039',green,11)
 draw('M451 364 Q468 546 506 704 Q539 875 563 1020',teal,4)
 const edges=[
  [460,407,322,250,108,420],[466,480,242,377,98,597],[474,554,256,543,181,719],
  [488,642,305,710,301,864],[508,744,423,808,417,876],
  [459,390,497,231,667,213],[460,441,606,266,803,415],
  [472,518,712,397,818,598],[488,613,636,601,724,775],
  [509,729,614,694,601,853]
 ]
 for(const [x,y,c,d,u,v] of edges){
  draw('M'+x+' '+y+' Q'+c+' '+d+' '+u+' '+v,green,5)
  const side=Math.sign(u-x)
  for(let j=1;j<6;j++){
   const t=.081*j+.215,b=1-t
   const px=x*b*b+2*c*t*b+u*t*t,py=y*b*b+2*d*t*b+v*t*t
   line(px,py,px+side*24,py+23,green,2.7,.68)
  }
 }
 for(const [x,y,a,r] of [[399,364,-.81,26],[388,435,-1.08,29],[388,527,-1.28,22],
  [403,609,-1.82,24],[443,699,-2.04,30],[523,324,.6,21],[539,389,.94,21],
  [554,480,.95,30],[565,570,1.52,22],[566,669,1.51,25]]){
  oval(x,y,8,r,teal,4,a)
  oval(x+2,y,3,r*.86,teal,4,a,.61)
 }
 draw('M167 935 Q219 894 302 977 T437 1042 Q370 1163 251 1074 Q202 1034 167 935Z',green,6)
 draw('M74 1155 Q123 935 192 962 Q306 1051 436 1042',green,5)
 for(let i=0;i<7;i++){
  const t=i/7
  line(238+t*134,994+t*49,243+t*134,970+t*44,teal,3)
  line(245+t*137,1000+t*48,253+t*137,1049+t*26,teal,3)
 }
 draw('M892 159 Q819 87 634 129 Q507 157 482 255',red,4);arrow(482,255,1.82)
 dot(886,155,11,red)
 draw('M880 887 C809 857 772 901 738 984',red,4);arrow(738,984,2)
 draw('M733 1041 Q782 960 855 1030 Q917 1088 835 1153 Q766 1186 709 1115 Q683 1072 733 1041',green,6)
 oval(790,1085,62,29,teal,5,-.37)
 for(let i=0;i<10;i++)dot(790+44*cos(.62*i),1085+15*sin(.62*i)-16*cos(.62*i),4,green,.78)
}

function skyline({draw,line,oval,stripes,rand}){
 // The two bridge towers span the bay in front of the downtown silhouette.
 oval(682,335,114,114,red,6,0,.87,3.24,6.84)
 for(let i=0;i<10;i++){
  const h=10-i*8,w=Math.sqrt(114**2-h*h)
  line(681-w,333+h,683+w,333+h,red,3,.58)
 }
 draw('M76 582 Q151 513 239 539 L373 481 L448 525 L532 466 L652 527 L814 466 L899 496',teal,5,.68)
 draw('M60 621 Q202 537 336 602 L438 548 L650 584 L820 512 L893 541',teal,4,.57)
 for(let i=0;i<32;i++){
  const x=90+i*25,h=566+rand()*102
  draw('M'+x+' 737v-'+(737-h)+' h20 V720',blue,3,.52)
 }
 function tower(x,y,w,h,step=0){
  const crown=step?'v-'+(h-step)+'h'+w*.19+'v-'+step+'h'+w*.62+'v'+step+'h'+w*.19:'v-'+h+'h'+w
  draw('M'+x+' '+y+crown+'V'+y,ink,5)
  line(x+w*.66,y,x+w*.63,y-h+step,blue,3)
  for(let k=0;k<w*.52;k+=9)line(x+6+k,y-h+10+step,x+5+k,y,blue,3,.65)
  for(let k=y-7;k>y-h+step;k-=14)line(x+w*.75,k,x+w-2,k-3,ink,3)
 }
 tower(119,722,37,128,18);tower(348,738,47,143);tower(401,737,48,203,22)
 tower(530,764,59,221,15);tower(612,731,40,158);tower(805,714,65,215,30)
 // Pyramid ribs and the curved glass crown.
 draw('M451 695L492 303L523 703 M490 389L486 697 M464 531l-9 4v54 M515 530l11 7v62',ink,6)
 for(let y=456;y<702;y+=13)line(491-(y-303)*.09,y,490+(y-303)*.067,y+1,ink,3,.84)
 draw('M674 684 Q663 483 687 350 Q719 326 744 354 Q771 467 762 709 M688 360 Q717 349 745 361',blue,7)
 for(let x=687;x<746;x+=11)draw('M'+x+' 363 Q'+(x+(.5-rand())*10)+' 477 '+(x-9)+' 695',blue,2.8)
 for(let y=381;y<691;y+=16)line(688-(y-380)*.043,y,746+(y-380)*.043,y-2,blue,2.75)
 draw('M68 855 L894 691 L900 702 L64 877 Z',ink,9)
 for(let x=70;x<876;x+=21)draw('M'+x+' '+(877-.205*(x-66))+' l9 -20 l12 15',red,3)
 for(const [x,w,top,base] of [[244,92,306,957],[771,46,536,780]]){
  const h=base-top
  for(const s of [-1,1]){
   const x1=x+s*w/2,x2=x+s*w*.59
   const p='M'+x1+' '+top+'L'+x2+' '+base+'h'+(.16*w)+'L'+(x1+.15*w)+' '+top+'Z'
   draw(p,red,7);stripes(p,x1-20,top,w,h,8,red,4)
   line(x1+3,top,x2+3,base,red,5)
  }
  for(const t of [.035,.19,.34,.49,.65,.78]){
   const y=top+h*t
   line(x-w*(.37+.09*t),y,x+w*(.5+.09*t),y-4,red,t<.2?8:10)
   line(x-w*(.37+.09*t),y+8,x+w*(.5+.09*t),y+5,red,4)
  }
  line(x-w*.82,base,x+w*.93,base,ink,8)
  line(x-w*.79,base+11,x+w*.79,base+12,blue,4)
 }
 draw('M48 632 Q142 538 200 309 C320 733 568 698 750 536 Q825 606 918 628',red,7)
 draw('M47 708 Q174 595 292 309 Q490 789 793 536 Q860 585 917 590',red,6)
 for(let j=1;j<21;j++){
  const t=j/21,u=1-t,x=292*u*u+980*u*t+793*t*t
  const y=309*u*u+1578*u*t+536*t*t
  line(x,y,x+1,855-(x-68)*.196,red,3.7,.83)
 }
 for(let j=0;j<75;j++){
  const x=76+rand()*775,y=879+rand()*194-(x-76)*.105
  line(x,y,x+18+rand()*65,y-3,blue,2+rand()*3,.76)
 }
 draw('M459 921 L583 916 Q557 950 499 947 Z M519 914 L521 782 L581 901 L528 908 M515 825 L468 909 L516 904',ink,5)
 for(const [x,y] of [[124,176],[197,209],[358,279],[853,368]])draw('M'+x+' '+y+'q21 -4 31 13 q11 -22 38 -21',ink,5)
}

function orbits({g,draw,line,oval,dot,arrow,rand}){
 const x=481,y=631,tilt=-.48
 function at(radius,a){
  const u=radius*cos(a),v=.666*radius*sin(a)
  return [x+u*cos(tilt)-v*sin(tilt),y+u*sin(tilt)+v*cos(tilt)]
 }
 function planet([u,v],r,c,angle=0){
  g.save();g.beginPath();g.arc(u,v,r,0,tau);g.clip()
  g.clearRect(u-r-2,v-r-2,r*2+4,r*2+4)
  g.translate(u,v);g.rotate(angle)
  for(let a=-r*.78;a<r;a+=r*.21+2){
   draw('M'+(-r)+' '+a+' q'+r+' '+r*.46+' '+(r*2)+' '+(-r*.12),c,3.5,.72)
  }
  g.restore()
  oval(u,v,r,r*.994,c,7)
  oval(u,v,r*.91,r*.925,c,3.5,0,.63,-.37,1.85)
 }
 for(const r of [119,196,298,441]){
  oval(x,y,r,.666*r,blue,5,tilt)
  for(const a of [.46,3.675]){
   const p=at(r,a),q=at(r,a+.01)
   arrow(...p,Math.atan2(q[1]-p[1],q[0]-p[0]),blue,4.7)
  }
 }
 g.setLineDash([13,11])
 oval(x,y,228,507,green,4,.427,.82)
 line(...at(446,0),...at(446,PI),ink,3,.63)
 g.setLineDash([])
 for(let i=0;i<190;i++){
  const t=i*2.4
  dot(...at(350+(rand()-.5)*41,t),rand()*2.4+1.3,ink,.55+rand()*.4)
 }
 planet([x,y],58,red,.15)
 for(let j=0;j<18;j++){
  const a=j*tau/18
  line(x+68*cos(a),y+68*sin(a),x+80*cos(a),y+80*sin(a),gold,5)
 }
 planet(at(119,4.56),17,ink)
 planet(at(196,.67),25,teal,-.42)
 const earth=at(298,3.49)
 planet(earth,35,green,.54)
 const [ex,ey]=earth
 g.setLineDash([8,8]);oval(ex,ey,78,64,teal,3,.31,.72);g.setLineDash([])
 dot(ex-41,ey-61,11,ink)
 const [u,v]=at(441,1.37)
 oval(u,v,102,23,red,6,-.33)
 planet([u,v],52,blue,-.33)
 oval(u,v,102,23,red,6,-.33,.96,0,PI)
 oval(u,v,89,16,red,3,-.33,.96,0,PI)
 const across=[x+Math.sin(.427)*506,y-Math.cos(.427)*506]
 planet(across,23,green,.28)
 draw('M695 143 Q586 48 435 142 M681 154 Q561 77 485 132',teal,5)
 for(const [u,v,r] of [[316,225,17],[544,207,11],[838,281,21],[112,378,14],[139,991,22],[490,1065,15],[806,893,13]]){
  line(u-r,v,u+r,v,blue,4);line(u,v-r*1.29,u,v+r*1.29,blue,4)
 }
}

const drawings=[botanical,skyline,orbits]

// Between drawings the pair holds the working plan: what the print bench is
// up to this week, and the lamp that is being taught to walk.
const hand='"Bradley Hand","Segoe Print",cursive'
function write(g,text,x,y,size,c=ink,width=880){
 g.globalAlpha=.94;g.fillStyle=c;g.font=size+'px '+hand;g.fillText(text,x,y,width);g.globalAlpha=1
}
function week({g,line,arrow}){
 write(g,'The bench, this week',62,118,76,ink);line(60,142,690,136,red,6)
 for(const [i,t] of ['to try','on the bed','done!'].entries()){
  write(g,t,70+i*292,232,48,[blue,gold,green][i],250)
  if(i)line(48+i*292,190,46+i*292,1010,ink,4,.6)
 }
 const slips=[
  [0,0,'#f6d976',['a hook for','wet coats']],[0,1,'#a9cbe0',['quieter','drawers']],[0,2,'#f3b69a',['spoon rest','(for giants)']],[0,3,'#b9d8b4',['a bell for','the kettle']],
  [1,0,'#f6d976',['hinge','no. 10']],[1,1,'#f3b69a',['lamp knees','x3']],
  [2,0,'#b9d8b4',['tram','4th try!']],[2,1,'#a9cbe0',['six tiny','chairs']],[2,2,'#f6d976',['orchid','clip']]
 ]
 for(const [i,j,c,rows] of slips){
  g.save();g.translate(158+i*292+9*sin(i*5+j*3),350+j*196);g.rotate(.05*sin(i*7+j*4))
  g.fillStyle='#4a453622';g.fillRect(-88,-78,184,172);g.fillStyle=c;g.fillRect(-92,-84,184,172)
  g.textAlign='center';rows.forEach((r,k)=>write(g,r,0,-8+k*44,36,'#2b2e36',170));g.textAlign='left';g.restore()
 }
 line(420,770,560,900,red,5);line(560,900,700,870,red,5);arrow(700,870,-.2)
 write(g,'who needs the printer Thursday?',62,1130,46,red);write(g,'the spire can wait. the kettle bell cannot.',62,1196,38,ink)
}
function walker({g,draw,line,oval,dot,stripes,arrow}){
 write(g,'A lamp that walks',62,118,76,ink);line(60,142,600,137,red,6)
 // Three knees, a hip ring and a paper shade.
 draw('M330 430 Q340 300 480 288 Q620 300 632 430 Z',blue,8);stripes('M330 430 Q340 300 480 288 Q620 300 632 430 Z',330,288,302,142,20,blue,3,.4)
 oval(480,470,96,24,ink,7);line(480,430,480,470,ink,7)
 for(const [x,y,u,v] of [[340,610,300,820],[486,640,474,850],[620,610,664,820]]){
  line(480+(x-480)*.5,488,x,y,ink,9);line(x,y,u,v,ink,9);oval(x,y,17,17,red,6);dot(x,y,5,red);oval(u,v+6,20,8,ink,5)
 }
 g.setLineDash([12,12]);draw('M664 846 Q760 780 842 846',green,5);g.setLineDash([]);arrow(842,846,.8,green)
 write(g,'one step = 9 cm',690,768,38,green,240)
 line(250,612,318,611,red,4);write(g,'knee: oak',74,606,42,red,190);write(g,'or nylon?',74,652,42,red,190)
 line(700,330,640,360,gold,4);write(g,'must not',716,316,42,gold,200);write(g,'burn paper!',716,362,42,gold,210)
 write(g,'v5  ran under the sofa',70,990,44,ink);write(g,'v6  shy',70,1048,44,ink);write(g,'v7  falls over, nicely',70,1106,44,ink)
 draw('M56 1066 Q300 1152 510 1090 Q540 1040 330 1054 Q100 1050 56 1086',red,5)
 write(g,'show it before it works',500,1204,40,blue,400)
}
// The ceramic faces are 17 mm from the centre of each mobile board.
const spots=[[18.28,-18.916],[17.34,-19.44]],yaw=.051
function face([x,z],side,rise=.01754){
 const f=new T.PlaneGeometry(.936,1.2285)
 f.rotateY(side===1?yaw:yaw+PI)
 return f.translate(x+side*rise*sin(yaw),1.176,z+side*rise*cos(yaw))
}
// Built with the room, before its materials are lit, so the slips dim with it.
export function workingPlan(model){
 const paper=document.createElement('canvas'),texture=new T.CanvasTexture(paper),k=.7
 paper.width=1920*k;paper.height=1260*k
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 const g=paper.getContext('2d')
 g.scale(k,k);g.lineJoin=g.lineCap='round'
 for(const [i,draw] of [week,walker].entries()){g.save();g.translate(i*960,0);g.beginPath();g.rect(0,0,960,1260);g.clip();draw(markers(g));g.restore()}
 const faces=[]
 for(const [i,p] of spots.entries())for(const side of [1,-1]){
  const f=face(p,side),uv=f.attributes.uv,half=side===1?i:1-i
  for(let j=0;j<4;j++)uv.setX(j,(uv.getX(j)+half)/2)
  faces.push(f)
 }
 const mesh=new T.Mesh(mergeGeometries(faces,false),new T.MeshStandardMaterial({map:texture,transparent:true,roughness:.5,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 mesh.name='Mobile boards · working plan';mesh.raycast=()=>{}
 ;(model.children.find(o=>o.name.startsWith('15'))||model).add(mesh)
 faces.forEach(f=>f.dispose())
}
export function whiteboards(model,changed){
 let showing=-1,inkLayer,paper,texture
 const plans=model.getObjectByName('Mobile boards · working plan')
 function prepare(){
  paper=document.createElement('canvas')
  paper.width=960;paper.height=1260
  texture=new T.CanvasTexture(paper)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const material=new T.MeshBasicMaterial({
   map:texture,transparent:true,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  })
  // Rotate a separate face for the back of each board so the drawing reads
  // in the same direction from both sides.
  const faces=spots.flatMap(p=>[face(p,1),face(p,-1)])
  inkLayer=new T.Mesh(mergeGeometries(faces,false),material)
  inkLayer.name='Mobile boards · dry erase'
  inkLayer.raycast=()=>{}
  const layer=model.children.find(o=>o.name.startsWith('15'))||model
  layer.add(inkLayer)
  for(const face of faces)face.dispose()
 }
 return sketch=>{
  const index=Number.isInteger(sketch)&&sketch>=0&&sketch<drawings.length?sketch:-1
  if(index===showing)return
  if(!inkLayer)prepare()
  showing=index
  inkLayer.visible=index>=0
  if(plans)plans.visible=index<0
  if(inkLayer.visible){
   const g=paper.getContext('2d')
   g.save();g.clearRect(0,0,paper.width,paper.height)
   g.lineJoin='round';g.lineCap='round'
   drawings[index](markers(g))
   g.restore()
   texture.needsUpdate=true
  }
  changed()
 }
}
