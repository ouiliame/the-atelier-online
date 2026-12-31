// The last N Judah. Model units below are millimetres, including the
// pendant's pivot. One batch per finish, so the tiny trim stays inexpensive.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const {PI,sin,cos}=Math
const v=(...a)=>new T.Vector3(...a)
function paint(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  draw(c.getContext('2d'),w,h)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

export function streetcar(){
  const root=new T.Group(),car=new T.Group(),swing=new T.Group()
  root.name='N Judah • Ocean Beach'
  car.name='Amber night-light'
  car.scale.setScalar(.001)
  swing.name='The moon in the mirror'
  swing.position.set(101,111,30)
  root.add(car)
  car.add(swing)
  const roll=paint(896,108,(g,w,h)=>{
    g.fillStyle='#261422';g.fillRect(0,0,w,h)
    g.font='bold 88px Arial, sans-serif'
    g.textAlign='center';g.textBaseline='alphabetic'
    g.fillStyle='#fff2c6';g.shadowColor='#ff9c3e';g.shadowBlur=8
    g.fillText('N • OCEAN BEACH',w/2,86,w-30)
  })
  const pane=paint(192,320,(g,w,h)=>{
    const sun=g.createLinearGradient(0,0,0,h)
    for(const [at,color] of [[0,'#dd7336'],[.12,'#ffb957'],[.48,'#ffe195'],[.85,'#ffa330'],[1,'#c04c12']])sun.addColorStop(at,color)
    g.fillStyle=sun;g.fillRect(0,0,w,h)
    g.strokeStyle='rgba(83,22,13,.38)';g.lineWidth=7
    g.shadowBlur=21;g.shadowColor='#ac3705'
    g.beginPath();g.roundRect(3,4,w-6,h-8,19);g.stroke();g.shadowBlur=0
    for(let i=0;i<h;i+=4){
      g.fillStyle='rgba(112,38,15,'+(.035+.032*sin(i*7))+')'
      g.fillRect(0,i,w,1)
    }
    g.fillStyle='#ffffff30'
    g.beginPath();g.moveTo(0,22);g.lineTo(55,0);g.lineTo(168,h);g.lineTo(130,h);g.fill()
  })
  // Fine horizontal print layers catch a little light at each change of level.
  const layers=paint(8,256,(g,w,h)=>{
    for(let j=0;j<h;j++){
      g.fillStyle='rgb(255,'+(222+29*sin(j*PI*.5))+','+(226+25*cos(j*PI*.5))+')'
      g.fillRect(0,j,w,1)
    }
  })
  layers.wrapT=T.RepeatWrapping
  const halo=paint(128,128,g=>{
    const light=g.createRadialGradient(64,64,0,64,64,64)
    for(const [at,a] of [[0,.96],[.23,.45],[.55,.12],[1,0]])light.addColorStop(at,'rgba(255,165,54,'+a+')')
    g.fillStyle=light;g.fillRect(0,0,128,128)
  })
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.54,roughness:.32})
  const enamel=new T.MeshStandardMaterial({vertexColors:true,metalness:.14,roughness:.31})
  const resin=new T.MeshStandardMaterial({map:layers,vertexColors:true,roughness:.27,emissive:0xff6712,emissiveIntensity:.21})
  const windows=new T.MeshBasicMaterial({map:pane,transparent:true,depthWrite:false,opacity:.89,vertexColors:true,toneMapped:false})
  const glass=new T.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,opacity:.15,roughness:.13})
  const sign=new T.MeshBasicMaterial({map:roll,vertexColors:true,toneMapped:false})
  const glow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const gold=0xefaf59,bright=0xffdd96,bronze=0x995429,brown=0x59202a,wine=0x852f25
  const shell=0xe97616,deep=0xb74114,tyre=0x251b22,black=0x322431,cream=0xffe6ac
  const batches=new Map()
  function add(m,color,geo,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(!batches.has(m))batches.set(m,{p:[],n:[],c:[],uv:[],idx:[]})
    const b=batches.get(m),first=b.p.length/3
    if(rx||ry||rz)geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)))
    const {position:p,normal:n,uv}=geo.attributes,tint=new T.Color(color)
    for(let i=0;i<p.count;i++){
      b.p.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z)
      b.n.push(n.getX(i),n.getY(i),n.getZ(i))
      b.c.push(tint.r,tint.g,tint.b)
      if(m===resin)b.uv.push(.5,(p.getY(i)+y)/46)
      else if(m.map)b.uv.push(uv.getX(i),uv.getY(i))
    }
    if(geo.index)for(const k of geo.index.array)b.idx.push(first+k)
    else for(let i=0;i<p.count;i++)b.idx.push(first+i)
    geo.dispose()
  }
  function finish(parent){
    for(const [mat,b] of batches){
      const g=new T.BufferGeometry()
      for(const [key,a,n] of [['position',b.p,3],['normal',b.n,3],['color',b.c,3],['uv',b.uv,2]]){
        if(a.length)g.setAttribute(key,new T.Float32BufferAttribute(a,n))
      }
      g.setIndex(b.idx)
      const o=new T.Mesh(g,mat)
      o.name=mat===metal?'Brass fittings':mat===resin?'Amber shell':mat===sign?'Destination roll':mat===windows?'Lit windows':mat===glass?'Cab glass':mat===glow?'Lamps':'Enamel'
      parent.add(o)
    }
    batches.clear()
  }
  const box=(m,c,x,y,z,w,h,d,r=0)=>add(m,c,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),x,y,z)
  const plane=(m,c,x,y,z,w,h,ry=0)=>add(m,c,new T.PlaneGeometry(w,h),x,y,z,0,ry)
  function pin(m,c,a,b,r,n=10){
    const p=v(...a),q=v(...b),dir=q.clone().sub(p)
    const shape=new T.CylinderGeometry(r,r,dir.length(),n)
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),dir.normalize()))
    add(m,c,shape,...p.lerp(q,.5).toArray())
  }
  const disk=(m,c,x,y,z,r,w,front=false,n=24)=>add(m,c,new T.CylinderGeometry(r,r,w,n),x,y,z,front?0:PI/2,0,front?PI/2:0)
  // Rounded plan sections give the belt, glazing, rolled roof and bumper the
  // same continuous silhouette, with genuinely domed edges on the roof.
  function coach(m,c,...rows){
    const p=[],f=[],sides=28
    rows.forEach(([y,l,w,r],i)=>{
      for(let j=0;j<sides;j++){
        const corner=Math.floor(j/7),a=(corner+j%7/6)*PI/2
        p.push((corner===0||corner===3?1:-1)*(l-r)+r*cos(a),y,(corner<2?1:-1)*(w-r)+r*sin(a))
        const k=i*sides+j,next=i*sides+(j+1)%sides
        if(i)f.push(k-sides,k,next,next,next-sides,k-sides)
      }
    })
    for(const i of [0,rows.length-1]){
      const offset=p.length/3
      p.push(...p.slice(i*sides*3,(i+1)*sides*3))
      for(let j=1;j<sides-1;j++){
        if(i)f.push(offset,offset+j+1,offset+j)
        else f.push(offset,offset+j,offset+j+1)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(f);geo.computeVertexNormals()
    add(m,c,geo)
  }
  const belt=(m,c,y,h,l,w,r=18)=>coach(m,c,[y-h/2,l,w,r],[y+h/2,l,w,r])
  const flare=(parent,x,y,z,d,opacity)=>{
    const o=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:halo,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
    o.name='Light falloff'
    o.position.set(x,y,z);o.scale.set(d,d,1);o.renderOrder=2;parent.add(o)
    return o
  }
  // Twin trucks. Wheel flanges, bearings and a leaf spring join each pair.
  box(enamel,black,0,23,0,235,15,66,3)
  for(const center of [-76,76]){
    for(const dx of [-19,19])disk(metal,bronze,center+dx,14,0,4,75)
    for(const s of [-1,1]){
      for(const dx of [-19,19]){
        const x=center+dx
        disk(enamel,tyre,x,14,s*36,14,8)
        disk(metal,bronze,x,14,s*40,11.5,1.7)
        disk(enamel,black,x,14,s*41,9.2,1)
        disk(metal,gold,x,14,s*42,5.9,2)
        disk(enamel,brown,x,14,s*43,3.9,1.5,false,8)
        disk(metal,bright,x,14,s*44,1.7,2,false,8)
      }
      box(metal,bronze,center,17,s*41.7,38,4,2)
      box(enamel,black,center,12.7,s*38,18,6,5)
      for(const dx of [-10.5,10.5]){
        pin(metal,bronze,[center+dx,9,s*42],[center+dx,17,s*42],1.1)
        disk(metal,gold,center+dx,17,s*43,1.5,2,false,8)
      }
      for(let k=0;k<3;k++)box(metal,k===0?gold:bronze,center,10.6+k*2.4,s*42,17+k*2,1.4,2.2)
    }
  }
  belt(enamel,brown,25,6,138,46,19)
  belt(metal,bronze,28.4,3,142,50,20)
  belt(metal,bright,30.5,1.6,142.4,50.5,20)
  coach(resin,deep,[31,136,46,17],[34,138,47,18],[45,138,47,18])
  belt(resin,shell,55,24,138,47)
  for(const y of [35,38,41])belt(metal,gold,y,1.1,138.6,47.7)
  belt(enamel,brown,63,6,138.5,47.8)
  belt(metal,bright,59.8,1.5,139,48)
  belt(metal,gold,66.3,2,139,48.4)
  // Interior shadows and wooden seats show through the amber print.
  box(enamel,brown,-29,88,0,201,43,5)
  for(const x of [-76,-47,-18,11,40]){
    box(metal,gold,x,87,0,1,41,82)
    box(enamel,wine,x,74,0,4,14,84,1.6)
  }
  box(enamel,black,75,87,0,4,46,87)
  box(enamel,wine,86,78,0,14,4,28,1.5)
  box(enamel,wine,81,86,0,4,18,27,1.5)
  box(enamel,brown,123,69,-4,16,9,60,2)
  pin(metal,gold,[117,68,0],[112,80,0],1.4)
  add(metal,bronze,new T.TorusGeometry(7.5,1,6,20),112,80,0,PI/2,0,.42)
  for(const z of [-20,-16,-12])box(glow,cream,120,74,z,3,1,1.5)
  belt(glass,0xffbc62,87.5,41,136,46.5)
  for(const s of [-1,1]){
    const z=s*47,ry=s>0?0:PI
    for(const [i,x] of [-61.5,-32.5,-3.5,25.5].entries()){
      plane(windows,[0xfff4cd,0xffd691,0xfff9eb,0xffe3be][i],x,87,z,27,40,ry)
      box(metal,gold,x,98,s*47.7,27,1.1,1.1)
    }
    for(const x of [-76,-47,-18,11,40,74,-111,-118,118]){
      box(enamel,brown,x,87,s*46,4,42,4)
      box(metal,gold,x,87,s*48.2,2,42,1)
    }
    for(const x of [-94,57]){
      box(enamel,brown,x,68,s*46.7,33,79,3)
      for(const u of [x-7.9,x+7.9]){
        box(resin,deep,u,67.5,s*48.25,14.5,76,1)
        box(enamel,brown,u,85,s*48.8,13,39,.6)
        plane(windows,0xffddab,u,85,s*49.3,11,36,ry)
        box(metal,gold,u,48,s*49,11,25,1)
        box(enamel,wine,u,48,s*49.55,9,22,.4)
      }
      box(metal,bright,x,68,s*49.5,1.2,77,1)
      box(metal,gold,x,26,s*48.8,35,2.4,7.4)
      for(const dx of [-2,2])box(metal,bright,x+dx,60,s*50.4,1,10,1)
      for(const dx of [-12,-8,-4,0,4,8,12])box(metal,bronze,x+dx,27.25,s*50,1,.4,4)
      for(const y of [39,76])pin(metal,bright,[x+17,y,s*47],[x+17,y,s*51],.85,8)
      pin(metal,bright,[x+17,39,s*51],[x+17,76,s*51],.8,8)
    }
    for(const x of [-133,133]){
      box(enamel,brown,x,87,s*39,5,41,5)
      box(metal,gold,x,87,s*41,3,41,2)
    }
    // Pinstriping, carriage badge and flush brass fasteners.
    for(let x=-70;x<=38;x+=12)disk(metal,bright,x,44,s*47.45,.8,1.4,false,8)
    for(const side of [-1,1])for(let i=0;i<3;i++)
      box(metal,gold,-18+side*(24-i*3),49+i*2.3,s*47.5,28-i*6,.95,1)
    disk(metal,gold,-18,51,s*48,8,1.2)
    disk(enamel,brown,-18,51,s*48.9,6.6,1)
    add(metal,bright,new T.BoxGeometry(5.7,5.7,1),-18,51,s*49.6,0,0,PI/4)
  }
  // Front and rear lamps. The curved windscreen leaves the moon visible.
  for(const s of [-1,1]){
    const x=s*138
    if(s<0)plane(windows,0xffedc0,-136.8,87,0,56,40,-PI/2)
    for(const z of [-28,28]){
      box(enamel,brown,s*136,87,z,3,42,4)
      box(metal,gold,x,87,z,1,41,2)
    }
    for(const z of [-34,34]){
      disk(metal,gold,x,55,z,4,2.6,true,14)
      disk(glow,s===1?0xffc47a:0xff4b25,x+s*1.8,55,z,2.65,1.5,true,14)
    }
    for(let k=0;k<3;k++)disk(metal,gold,s*(139+k),49,0,11-k,2,true)
    disk(enamel,brown,s*142,49,0,8.3,1.2,true)
    disk(glow,s===1?0xfff4ce:0xff6831,s*143,49,0,7.2,2,true)
    box(metal,bronze,s*142,26,0,6,6,30,1.6)
    box(metal,bright,s*144,27,0,2,2,25)
    flare(car,s*143.5,49,0,53,s===1?.75:.22).rotation.y=s*PI/2
  }
  belt(enamel,brown,114,15,138,47)
  belt(metal,gold,107.5,2,139,48)
  for(const s of [-1,1]){
    box(metal,bright,-18,115,s*47.6,112,15,2,.85)
    plane(sign,0xffffff,-18,115,s*48.8,109.6,13.2,s>0?0:PI)
    box(metal,gold,s*138,115,0,2,13,72,.75)
    plane(sign,0xffffff,s*139.2,115,0,70,11,s*PI/2)
    for(const x of [-105,50,93])box(metal,bronze,x,115,s*47.2,23,1.4,1)
  }
  belt(metal,bright,123,2.4,141,50,21)
  coach(enamel,wine,[124,141,50,21],[126,140,49,21],[129,136,45,21],[131,127,38,21],[132,116,30,21])
  belt(metal,gold,132,1.5,116,29,14)
  for(const s of [-1,1]){
    const x=s*81
    box(enamel,brown,x,134,0,49,4,36,2)
    for(let dx=-20;dx<=20;dx+=5)box(metal,gold,x+dx,136,0,2,2,31)
    for(const z of [-33,33])pin(metal,gold,[-113,131,z],[113,131,z],1)
  }
  // A compressed diamond pantograph with ceramic insulators.
  for(const z of [-10,10]){
    for(const x of [-37,27])disk(metal,bronze,x,135,z,4,5,false,12)
    for(const s of [-1,1]){
      pin(metal,gold,[s*12-5,136,z],[s*51-5,147,z],1.5)
      pin(metal,bronze,[s*51-5,147,z],[-5,157,z],1.4)
      disk(metal,bright,s*51-5,147,z,2.7,3,false,12)
    }
    box(metal,bronze,-5,136,z,70,3,3)
  }
  box(metal,gold,-5,158,0,7,2.5,53,1)
  finish(car)

  // Cut one crescent from two intersecting arcs. Extrusion gives the charm
  // a rounded, light-catching edge even when seen from the front window.
  const r=12.5,step=.56*r,q=Math.acos(.43),h=r*sin(q),a=Math.atan2(h,r*cos(q)-step)
  const shape=new T.Shape()
  shape.absarc(0,0,r,q,2*PI-q,false)
  shape.absarc(step,0,Math.hypot(step-r*cos(q),h),-a,a-2*PI,true)
  const charm=new T.ExtrudeGeometry(shape,{depth:3.6,bevelSize:.62,bevelThickness:.55,bevelSegments:2,curveSegments:20})
  charm.translate(0,0,-1.8)
  add(glow,0xfff0ad,charm,3,-25,0,0,0,-.18)
  pin(metal,bright,[1,0,0],[1,-13,0],.58)
  disk(metal,gold,1,-12.2,0,1.45,1.8,false,12)
  finish(swing)
  const moon=flare(swing,0,-25,-3,52,.72)
  // A separate footprint keeps the contact shadow out of the printable car.
  const contact=paint(290,105,(g,w,h)=>{
    function shade(x,y,a,b,strength){
      g.save();g.translate(w/2+x,h/2+y);g.scale(a,b)
      const d=g.createRadialGradient(0,0,0,0,0,1)
      d.addColorStop(0,'rgba(19,8,11,'+strength+')')
      d.addColorStop(.55,'rgba(19,8,11,'+strength*.61+')')
      d.addColorStop(1,'rgba(19,8,11,0)')
      g.fillStyle=d;g.fillRect(-1,-1,2,2);g.restore()
    }
    for(const x of [-68,0,68])shade(x,0,77,52,.54)
    for(const x of [-95,-57,57,95])for(const z of [-36,36]){
      shade(x,z,31,16,.61);shade(x,z,15,8,.83)
    }
  })
  const floor=new T.Mesh(new T.PlaneGeometry(.29,.105).rotateX(-PI/2),
    new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false,toneMapped:false}))
  floor.name='Wheel contact'
  floor.position.y=.00015
  root.add(floor)
  const materials=new Set()
  root.traverse(o=>{if(o.material)materials.add(o.material)})
  function update(t){
    swing.rotation.order='YXZ'
    swing.rotation.set(.085*sin(2.7*t),.61+.16*cos(1.9*t),.21*sin(3.1*t)+.024*sin(5.7*t))
    moon.material.opacity=.94+.05*sin(1.9*t)
  }
  function dispose(){
    root.removeFromParent()
    root.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
    for(const m of materials)m.dispose()
    for(const tex of [roll,pane,layers,halo,contact])tex.dispose()
  }
  update(0)
  return {root,update,dispose}
}
