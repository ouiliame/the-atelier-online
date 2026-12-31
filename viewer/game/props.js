// The simulation, geometry binder and picker share metres in the same Y-up frame.
// Each prop records its *rest* centre. Hinges stay fixed even after many opens.
export const props=[]
function item(id,label,x,y,z,sx,sy,sz,config={}){
 const {to,hinge,slide,screen,flame,turn=true}=config
 const actions=[]
 if(hinge||slide)actions.push('open')
 if(screen||flame)actions.push('switch')
 if(to)actions.push('move')
 if(turn&&!hinge&&!slide)actions.push('turn')
 actions.push('reset')
 const p={id,label,x,y,z,sx,sy,sz,actions,...config}
 props.push(p)
 return p
}
export function placeProp(p,state){
 if(!p?.to)return null
 const [x,z,y=p.y]=p.to
 const away=Math.hypot((state?.x??p.x)-x,(state?.z??p.z)-z)<.002
 return away?{x:p.x,y:p.y,z:p.z}:{x,y,z}
}
export function propAt(p,s){
 let x=s?.x??p.x,y=s?.y??p.y,z=s?.z??p.z,yaw=s?.yaw||0
 if(s?.open&&p.hinge){
  const [u,v,a]=p.hinge,dx=x-u,dz=z-v,c=Math.cos(a),f=Math.sin(a)
  x=u+c*dx+f*dz;z=v-f*dx+c*dz;yaw+=a
 }else if(s?.open&&p.slide){
  x+=p.slide[0];z+=p.slide[1]
 }
 const c=Math.abs(Math.cos(yaw)),f=Math.abs(Math.sin(yaw))
 return {x,y,z,sx:p.sx*c+p.sz*f,sy:p.sy,sz:p.sz*c+p.sx*f,yaw}
}
const loose=(id,label,x,z,base,w,h,d,a,b,extra={})=>
 item(id,label,x,base+h/2,z,w,h,d,{to:[a,b],...extra})
const drawer=(id,label,x,y,z,w,h,d,dx,dz)=>item(id,label,x,y,z,w,h,d,{slide:[dx,dz]})
// src/studio.py and the six-seat conversion in desks.js.
for(const [num,x,z] of [[4,15,-10.24],[6,6.95,-16.7],[7,10.98,-16.7],[8,15,-16.7]]){
 const n='bench'+num+'-',desk=num===4||num===7
 const X=x+(desk?1.254:1.114),Z=z+(desk?.376:-.413),Y=desk?.751:.948,s=desk?1:-1
 item(n+'monitor','Studio monitor',X,Y+.34,Z-.024*s,.59,.354,.054,{screen:'monitor',face:s,turn:false})
 loose(n+'keys','Keyboard',X,Z+.20*s,Y-(desk?0:.074),.37,.025,.133,X+(desk?-.223:.132),Z+.20*s,{turn:false})
 loose(n+'mouse','Mouse',X+.26*s,Z+.19*s,Y-(desk?0:.074),.076,.058,.12,X+(desk?.26:-.205),Z+(desk?.32:-.28),{turn:false})
 if(desk){
  loose(n+'coffee','Espresso mug',x-.603,z+.564,.751,.13,.097,.092,x-.32,z+.578)
  loose(n+'cup','Porcelain mug',x+.209,z-.456,.751,.109,.097,.13,x+.426,z-.227)
  loose(n+'book','Sketchbook',x+.125,z+.41,.751,.232,.038,.277,x-.184,z+.299)
  item(n+'computer','Laptop',x-1.2,.999,z+.39,.383,.222,.311,{screen:'editor',turn:false})
 }
 for(let j=0;j<3;j++)drawer(n+'file'+j,'Filing drawer',x+.575,.011+[.19,.415,.542][j],z+.662,.397,j?.125:.316,.026,0,.246)
}
loose('spiral','Spiral notebook',16.46,-9.913,.751,.242,.028,.294,15.716,-10.18)
loose('bottle','Water bottle',16.413,-10.321,.751,.093,.275,.093,16.575,-10.372)
for(const [i,x,z,s] of [[1,1.8,-10.24,1],[2,4.1,-10.24,-1],[3,8.1,-10.24,1],[4,5.8,-10.24,-1],[5,12.13,-10.24,-1],[6,9.83,-10.24,1],[7,1.79,-16.7,-1],[8,4.09,-16.7,1]])
 item('display'+i,'Laptop',x,.87,z+.481*s,.368,.24,.297,{screen:'laptop',face:s,turn:false})

// Kitchen fronts, including the return along the wall facing the bar.
for(const [i,[u,w]] of [[.475,.87],[1.355,.89],[4.53,.72],[.354,.68],[1.794,.66]].entries()){
 const r=i>=3,x=r?26.46:21.55+u,z=r?-13.73+u:-13.09
 drawer('cutlery'+i,'Kitchen drawer',x,.796,z,r?.066:w-.002,.161,r?w-.002:.066,r?-.29:0,r?0:.29)
 for(const s of [-1,1]){
  const a=s*w/4
  item('cupboard'+i+(s<0?'a':'b'),'Cupboard',x+(r?0:a),.408,z+(r?a:0),r?.066:w/2-.002,.61,r?w/2-.002:.066,
   {hinge:[x+(r?0:2*a),z+(r?2*a:0),s*1.39]})
 }
}
for(const s of [-1,1])item('fridge'+(s<0?'a':'b'),'Refrigerator',26.218,1.164,-10.876+s*.345,.171,1.57,.686,{hinge:[26.256,-10.876+s*.68,s*1.44],cold:true})
item('cooler','Drinks cooler',26.273,1.126,-9.762,.068,1.682,.699,{hinge:[26.29,-9.425,1.46]})
for(let i=0;i<4;i++)drawer('sort'+i,['Landfill','Recycling','Compost','Returnables'][i]+' bin',22.295+.79*i,.515,-11.459,.788,.827,.108,0,-.373)
const top=.958
loose('orchid','Orchid',22.375,-10.818,top,.71,.74,.411,22.563,-10.789)
loose('flowers','Flower vase',23.014,-11.051,top,.255,.371,.251,23.032,-10.608)
loose('tissues','Tissues',23.586,-10.965,top,.158,.218,.226,23.507,-10.594)
loose('caddy','Takeaway carrier',23.338,-11.181,top,.171,.205,.22,23.286,-10.894)
loose('fruitbowl','Citrus bowl',24.314,-10.825,top,.3,.218,.3,24.395,-11.154)
loose('menucard','Counter card',24.776,-10.673,top,.147,.224,.084,24.918,-10.837)
loose('readers','Reading glasses',24.163,-10.551,top,.166,.031,.176,23.924,-10.504)
for(const [i,x,z] of [[1,23.839,-11.157],[2,23.828,-11.03]])
 loose('pump'+i,'Amber dispenser',x,z,top,.092,.195,.092,x+.139,z)
for(const [i,x,z] of [[1,26.521,-12.807],[2,26.702,-12.044],[3,23.293,-13.25]])
 loose('barcup'+i,'Coffee cup',x,z,.915,.132,.09,.153,x+(i===3?.28:-.05),z+(i===3?.116:-.131))
loose('kettle','Pour-over kettle',26.703,-12.964,.915,.244,.212,.343,26.6,-13.172)
loose('jug','Vacuum jug',26.757,-11.775,.915,.227,.368,.291,26.552,-11.794)
for(let i=0;i<4;i++)loose('urn'+i,'Thermal carafe',22.428+i*.202,-13.271,.915,.20,.416,.235,22.428+i*.202,-13.147)
for(let i=0;i<3;i++)loose('sachets'+i,'Tea selection',22.581+.244*i,-13.52,.915,.23,.172,.316,0,0,{to:[22.209+.244*i,-10.51,1.044],turn:false})
// The shelf cups travel to vacant serving positions on the island.
for(let i=0;i<12;i++){
 const j=i%6,b=i>5
 const x=b?26.977:26.864,z=-13.73+(b?.171:.169)+j*(b?.115:.116)+.015
 loose('mug'+i,'White coffee mug',x,z,1.448,.086,.097,.113,22.008+j*.186,b?-10.444:-11.386,{to:[22.008+j*.186,b?-10.444:-11.386,top+.0485]})
}
for(let i=0;i<14;i++){
 const x=26.855,z=-13.538+i*.111
 loose('glass'+i,'Water glass',x,z,1.775,.083,.094,.083,0,0,{to:[23.35+(i%7)*.21,i<7?-10.427:-11.331,top+.047],turn:false})
}
for(const [i,z,r,h] of [[1,-12.698,.105,.138],[2,-12.405,.086,.084],[3,-12.144,.102,.119],[4,-13.178,.12,.048]])
 loose('plates'+i,'Saucer stack',26.915,z,i===4?2.103:1.449,2*r+.005,h,2*r+.005,0,0,{to:[23.073+i*.224,-10.774,top+h/2],turn:false})
loose('pitcher','Glazed pitcher',26.897,-13.483,2.102,.185,.228,.203,0,0,{to:[24.71,-11.208,1.072]})
loose('pottery','Nested bowls',26.886,-12.907,2.102,.129,.14,.129,0,0,{to:[24.954,-11.31,1.028],turn:false})
for(let i=0;i<3;i++)loose('tin'+i,'Tea tin',26.911,-12.51+.144*i,2.1,.12,.161,.12,0,0,{to:[24.574+.145*i,-10.486,1.0385],turn:false})

// Workshop original paper stock, tools and lockable cabinet.
for(let i=0;i<2;i++)for(let j=0;j<4;j++)drawer('tool'+i+j,'Tool drawer',20.516,.121+.156*j,-17.702-.482*i,.079,.148,.455,-.272,0)
item('locker','Supply cabinet',20.705,.76,-19.143,.106,1.45,.64,{hinge:[20.74,-18.825,1.36]})
loose('makerbook','Closed laptop',20.738,-18.452,.799,.308,.04,.409,20.745,-18.566)
loose('paper1','Print proofs',20.659,-17.217,.799,.275,.012,.388,20.68,-17.463)
loose('paper2','Paper stack',21.112,-18.377,.799,.271,.012,.413,21.112,-18.554)
loose('stapler','Stapler',20.764,-17.797,.799,.111,.069,.159,20.66,-17.832)
loose('pencils','Pencil holder',21.005,-18.136,.799,.117,.198,.117,21.262,-18.13)
loose('notepads','Notepads',20.762,-18.133,.799,.182,.052,.123,20.623,-18.118)
loose('files','Letter trays',21.075,-17.815,.799,.265,.122,.359,21.22,-17.815)

// Dining, salon, tea ceremony and reception.
loose('library','Art books',30.2,-3.094,.4175,.298,.052,.36,30.417,-3.277)
loose('porcelain','Cappuccino',30.614,-2.849,.4175,.134,.099,.148,30.294,-2.725)
loose('frames','Spectacles',28.622,-4.526,.549,.166,.03,.141,28.547,-4.452)
for(const [i,x,z,w,h] of [[1,26.09,-2.624,.54,.59],[2,26.09,-3.566,.35,.4],[3,23.25,-2.591,.55,.55]])
 loose('bouquet'+i,'Flower arrangement',x,z,.773,w,h,w,x,z+(i===2?.309:.26))
for(const [i,x,z] of [[1,26.09,-3.801],[2,26.09,-1.786],[3,23.26,-3.07]])
 loose('lantern'+i,'Brass lantern',x,z,.771,.127,.241,.127,x,z-.318,{flame:.876})
loose('service','Cast iron tea set',45.923,-17.641,.337,.467,.236,.408,45.584,-17.409)
loose('candle','Porcelain candle',45.902,-17.978,.337,.09,.122,.09,46.362,-17.901,{flame:.458,turn:false})
for(let i=0;i<7;i++)loose('votive'+i,'Votive candle',45.447+.177*(i-3),-20.144,.557,.102,.114,.1,45.447+.177*(i-3),-20.007,{flame:.663,turn:false,to:[45.447+.177*(i-3),-19.962,.569]})
for(let i=0;i<2;i++)drawer('teak'+i,'Console drawer',45.447,.238+.147*i,-19.873,.525,.146,.043,0,.213)
loose('tealeaf','Loose leaf tea',46.187,-20.038,.513,.135,.159,.135,0,0,{to:[46.334,-17.603,.415],turn:false})
for(const [i,x] of [[1,39.78],[2,40.07]])loose('welcome'+i,'Welcome card',x,-10.513,.89,.18,.257,.065,x+.525,-10.401)
for(const [i,x,z] of [[1,41.14,-11.37],[2,44.68,-10.84]])loose('red'+i,'Poinsettia',x,z,1.106,.57,.5,.57,x+.133,z+.137)
for(const [i,[x,z,h,k]] of [[28.14,-.69,2.38],[21.16,-2.59,2.02,1],[19.378,-7.075,2.06,1],[20.96,-12.93,1.98],[15.66,-13.42,1.69],[32.32,-7.56,1.7],[43.6,-19.95,1.75,1],[47.7,-19.95,1.96,1],[48.37,-17.23,1.56,1],[44.02,-10.18,1.64],[35.93,-9.17,1.56],[.82,-17.54,1.95],[28.39,-6.317,3.77,2]].entries())
 item('tree'+i,['Ficus','Parlour palm','Dragon tree'][k||0],x,h/2,z,.67,h,.67,{plant:true})
