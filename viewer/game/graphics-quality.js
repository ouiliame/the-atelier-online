// The output buffer holds a settled view. The moving room gets a separate
// budget, measured against GPU frame time in quality.js. Keep Auto at the
// shipped limits, including on a 3x phone. The upper tiers can supersample
// standard-density screens and earn the two finer moving-image levels.
const profiles={
 auto:       {desktop:2540000,phone:1450000,minDpr:0,   maxDpr:2,  ceiling:3},
 performance:{desktop:1150000,phone: 800000,minDpr:0,   maxDpr:1.5,ceiling:2},
 high:       {desktop:3700000,phone:2000000,minDpr:1.25,maxDpr:2.5,ceiling:4},
 ultra:      {desktop:5200000,phone:2600000,minDpr:1.5, maxDpr:3,  ceiling:5}
}
export const graphicsProfiles=Object.freeze(Object.keys(profiles))
export function normalizeGraphics(id){
 return graphicsProfiles.includes(id)?id:'auto'
}

export function graphicsQuality(id,w,h,dpr,coarse,maxSide=Infinity){
 const profile=normalizeGraphics(id)
 const {desktop,phone,minDpr,maxDpr,ceiling}=profiles[profile]
 const ratio=Math.min(
  Math.max(dpr||1,minDpr),maxDpr,
  Math.sqrt((coarse?phone:desktop)/(w*h)),
  maxSide/Math.max(w,h)
 )
 return {ratio,ceiling,detail:profile==='ultra'}
}
