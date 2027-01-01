// A tiny depth buffer drawn on the CPU from the few large wall, floor and
// ceiling faces. A block, chair or stretch of city behind them never reaches
// the GPU. Coverage is sampled at pixel centres, so anything tested is grown
// by a pixel: a sliver past the edge of a wall is always kept. Slits between
// walls and frames are upright, so columns are three times finer than rows.
const width=480,height=100,near=.03
export function occluder(){
 const depth=new Float32Array(width*height),m=new Float64Array(16)
 // The far side of a tile lets most hidden boxes finish in a few reads.
 const wide=12,tile=5,across=width/wide,down=height/tile,tiles=new Float32Array(across*down)
 let faces=new Float32Array(0),count=0
 // Nine numbers to a face. Only broad ones repay the time to draw them.
 function set(list){faces=Float32Array.from(list);count=list.length/9}
 const X=new Float64Array(8),Y=new Float64Array(8),W=new Float64Array(8),bx=new Float64Array(8),by=new Float64Array(8),bw=new Float64Array(8)
 function raster(ax,ay,aw,bx,by,bw,cx,cy,cw){
  let area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
  if(Math.abs(area)<.5)return
  const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5))
  const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5))
  if(x0>x1||y0>y1)return
  const k=1/area,ux=(by-cy)*k,uy=(cx-bx)*k,vx=(cy-ay)*k,vy=(ax-cx)*k,e=1e-6
  const dx=ux*(aw-cw)+vx*(bw-cw),dy=uy*(aw-cw)+vy*(bw-cw),wx=-ux-vx,wy=-uy-vy
  for(let y=y0;y<=y1;y++){
   // Solve each edge for the first and last covered column.
   const py=y+.5-cy
   let l=x0+.5-cx,r=x1+.5-cx,q=uy*py+e
   if(ux>0)l=Math.max(l,-q/ux);else if(ux<0)r=Math.min(r,-q/ux);else if(q<0)continue
   q=vy*py+e
   if(vx>0)l=Math.max(l,-q/vx);else if(vx<0)r=Math.min(r,-q/vx);else if(q<0)continue
   q=1+wy*py+e
   if(wx>0)l=Math.max(l,-q/wx);else if(wx<0)r=Math.min(r,-q/wx);else if(q<0)continue
   const from=Math.ceil(l+cx-.5),to=Math.floor(r+cx-.5)
   let z=cw+dx*(from+.5-cx)+dy*py
   for(let i=y*width+from,end=y*width+to;i<=end;i++,z+=dx)if(z>depth[i])depth[i]=z
  }
 }
 // Room coordinates. An open view tests only the edges of the frame. A mirror looks up through the floor, so skip
 // the floor itself and stand every wall on top of it.
 function draw(camera,mirror=false,open=false){
  const p=camera.projectionMatrix.elements,v=camera.matrixWorldInverse.elements
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)m[c*4+r]=p[r]*v[c*4]+p[r+4]*v[c*4+1]+p[r+8]*v[c*4+2]+p[r+12]*v[c*4+3]
  depth.fill(0)
  if(open){tiles.fill(0);return}
  for(let f=0;f<count;f++){
   const o=f*9
   if(mirror&&Math.max(faces[o+1],faces[o+4],faces[o+7])<.02)continue
   let n=0
   for(let j=0;j<3;j++){
    const x=faces[o+j*3],y=mirror?Math.max(0,faces[o+j*3+1]):faces[o+j*3+1],z=faces[o+j*3+2]
    X[j]=m[0]*x+m[4]*y+m[8]*z+m[12];Y[j]=m[1]*x+m[5]*y+m[9]*z+m[13];W[j]=m[3]*x+m[7]*y+m[11]*z+m[15]
   }
   if(X[0]>W[0]&&X[1]>W[1]&&X[2]>W[2]||X[0]<-W[0]&&X[1]<-W[1]&&X[2]<-W[2]||
      Y[0]>W[0]&&Y[1]>W[1]&&Y[2]>W[2]||Y[0]<-W[0]&&Y[1]<-W[1]&&Y[2]<-W[2])continue
   for(let j=0;j<3;j++){
    const k=(j+1)%3,a=W[j]-near,b=W[k]-near
    if(a>=0){bx[n]=X[j];by[n]=Y[j];bw[n++]=W[j]}
    if(a>=0!==b>=0){const t=a/(a-b);bx[n]=X[j]+(X[k]-X[j])*t;by[n]=Y[j]+(Y[k]-Y[j])*t;bw[n++]=near}
   }
   if(n<3)continue
   for(let j=0;j<n;j++){const q=1/bw[j];bx[j]=(bx[j]*q*.5+.5)*width;by[j]=(by[j]*q*.5+.5)*height;bw[j]=q}
   for(let j=2;j<n;j++)raster(bx[0],by[0],bw[0],bx[j-1],by[j-1],bw[j-1],bx[j],by[j],bw[j])
  }
  for(let ty=0;ty<down;ty++)for(let tx=0;tx<across;tx++){
   let far=Infinity
   for(let y=0;y<tile;y++)for(let x=0,i=(ty*tile+y)*width+tx*wide;x<wide;x++,i++)if(depth[i]<far)far=depth[i]
   tiles[ty*across+tx]=far
  }
 }
 // Is any part of a box possibly on screen?
 function sees(x0,y0,z0,x1,y1,z1,grow=1){
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,close=0,behind=0,left=0,right=0,below=0,above=0
  for(let i=0;i<8;i++){
   const x=i&1?x1:x0,y=i&2?y1:y0,z=i&4?z1:z0
   const w=m[3]*x+m[7]*y+m[11]*z+m[15],u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13]
   if(u<-w)left++;if(u>w)right++;if(v<-w)below++;if(v>w)above++
   if(w<near){behind++;continue}
   const q=1/w,sx=u*q,sy=v*q
   if(sx<l)l=sx;if(sx>r)r=sx;if(sy<b)b=sy;if(sy>t)t=sy
   if(q>close)close=q
  }
  if(behind===8||left===8||right===8||below===8||above===8)return false
  if(behind)return true
  const px0=Math.max(0,Math.floor((l*.5+.5)*width)-grow),px1=Math.min(width-1,Math.floor((r*.5+.5)*width)+grow)
  const py0=Math.max(0,Math.floor((b*.5+.5)*height)-grow),py1=Math.min(height-1,Math.floor((t*.5+.5)*height)+grow)
  for(let ty=Math.floor(py0/tile);ty<=Math.floor(py1/tile);ty++)for(let tx=Math.floor(px0/wide);tx<=Math.floor(px1/wide);tx++){
   if(tiles[ty*across+tx]>close)continue
   const ex=Math.min(px1,tx*wide+wide-1),ey=Math.min(py1,ty*tile+tile-1)
   for(let y=Math.max(py0,ty*tile);y<=ey;y++)for(let x=Math.max(px0,tx*wide);x<=ex;x++)if(depth[y*width+x]<=close)return true
  }
  return false
 }
 return {set,draw,sees,get faces(){return count}}
}
