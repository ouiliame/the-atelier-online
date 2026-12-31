// Arched bays from src/shell.py. The origin of each bay is the inside
// masonry face. Local +Z points into the room. Omit private huddle rooms.
export const shades=[]
function run(zone,label,axis,normal,positions,width=1.326,sill=1.005,crown=3.58){
 const alongX=Math.abs(normal[1])===1
 for(const [i,t] of positions.entries()){
  const [nx,nz]=normal
  // The glass partition at z=-9.54 divides the first east bay. The wall
  // at x=20.05 meets the first dining arch. End the rails on the public
  // side of each partition and use the same shortened hit targets.
  const cut=i===0?(zone==='east'?.392:zone==='south'?.074:0):0
  const x=alongX?t+cut/2:axis,z=alongX?axis:-t-cut/2
  const span=width-cut
  const top=crown+(zone==='kitchen'?.41:zone==='maker'?.4:.144)
  shades.push({id:zone+(i+1),label:label+' window',zone,
   x:x+.09*nx,z:z+.09*nz,y:(sill+top)/2,
   sx:alongX?span+.083:.244,sz:alongX?.244:span+.083,sy:top-sill,
   wallX:x,wallZ:z,yaw:Math.atan2(nx,nz),width:span,sill,crown})
 }
}
run('west','Studio',0,[1,0],[18.84,17,15.17,12.3,10.45,8.61,5.96,4.14])
run('south','Dining',0,[0,-1],[20.84,24.65,30.21],1.477)
run('east','East',49,[-1,0],[9.95,11.86,14.49,16.4,18.37])
run('kitchen','Kitchen',-13.73,[0,1],[22.91,25.37],2.047,1.12,4.02)
run('maker','Workshop',21.55,[-1,0],[15.36,17.24,19.11],1.56,1.086,3.92)
