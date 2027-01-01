// Ink-and-gouache miniatures. Cut, colors and skin are the local wardrobe's
// values. Only these authored paths go into the SVG. Names stay in text nodes.
const head={
 bun:'M31 47C17 33 39 12 57 19Q75 21 74 39Q70 35 66 29Q61 36 50 35Q43 36 38 46Z',
 curls:'M28 50Q20 48 24 41Q15 32 26 27Q22 17 34 17Q39 9 47 14Q57 5 63 17Q75 13 76 24Q87 29 75 38Q68 41 65 34Q56 40 50 34Q43 46 39 40L36 49Z',
 waves:'M28 55C12 26 38 12 56 16C71 19 79 24 79 46Q70 36 61 27C55 46 34 35 36 53Z',
 crop:'M26 45Q14 21 40 18Q65 10 73 25L77 34Q69 29 48 35L38 37L36 49Z',
 bob:'M24 53Q12 20 49 15Q76 14 79 41L60 38L57 32L56 39L42 39Q36 55 40 72L22 69Z',
 cap:'M25 43Q21 16 49 16Q75 15 74 41L63 33L39 37L38 48Z',
 tail:'M24 48Q18 27 39 19Q68 8 76 35Q66 33 61 27Q55 37 44 36L37 50Z',
 short:'M25 45Q18 21 40 18Q54 9 63 18Q68 19 77 15Q80 32 64 35L49 34L40 39L37 49Z'
}
const back={
 bun:'M20 31C7 23 21 6 35 10C47 14 42 32 32 35Z',
 waves:'M29 34Q50 9 75 33C83 39 77 52 84 55Q96 66 84 79Q77 88 91 91L16 94C22 74 3 73 17 53Q22 48 29 34',
 tail:'M31 28Q11 22 11 49Q13 78 3 78C31 84 21 60 36 45Z',
 bob:'M19 41C20 5 79 8 79 40L83 68L22 69Z'
}
const hex=n=>'#'+n.toString(16).padStart(6,'0')
export function portrait({cut,skin,hair,color}){
 const accessories={
  cap:'<path fill="'+color+'" d="M23 38C11 10 69 3 74 30Q94 30 92 37L74 37Q56 31 23 38Z"/><path d="M46 34Q39 19 53 15M72 31Q52 30 29 36" stroke="#ffffff4d" stroke-width="1.4" fill="none"/>',
  glasses:'<path stroke="#301b22" stroke-width="2" fill="#ffffff18" d="M29 44L47 45L48 50Q55 56 61 49L61 44L47 44ZM61 45L65 45L66 49Q70 53 75 49L75 44L65 44Z"/>',
  stud:'<circle cx="31" cy="54" r="2.8" fill="#ffeabc"/>',
  beard:'<path fill="var(--hair)" d="M35 45Q44 51 46 55L58 57Q67 54 72 58Q71 68 62 71Q47 70 39 57ZM55 59Q62 63 69 58Q65 65 55 59" fill-rule="evenodd"/>'
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 100 100" style="--hair:${hex(hair)};--tone:${hex(skin)}">
  <path fill="var(--hair)" d="${back[cut]||''}"/>
  <path fill="var(--hair)" d="M26 47Q17 17 49 18Q75 13 75 44L56 68L30 60Z"/>
  <path fill="var(--tone)" d="M37 53L59 61L60 80L39 85L30 74Q37 69 37 53Z"/>
  <path fill="#3d161e66" d="M37 55L59 63L60 76Q44 67 37 55Z"/>
  <path fill="${color}" d="M5 103L12 85Q15 78 33 70Q48 79 60 73L82 81L95 104Z"/>
  <path fill="#20071c44" d="M27 100L31 83L33 96L76 100ZM28 73Q43 87 65 75L64 79Q45 92 28 73Z"/>
  <path fill="none" stroke="#fff2cd80" stroke-width="2" d="M30 71Q46 84 63 74M67 76L79 81L89 96"/>
  <path fill="var(--tone)" d="M32 34Q58 14 71 31Q75 36 73 46L77 53L73 54Q70 69 62 69Q50 69 37 55C25 58 21 39 33 43Z"/>
  <path fill="#4e1f2933" d="M29 46L34 49L33 52L31 51ZM43 35Q35 57 60 69Q48 67 37 55L33 41ZM64 46L68 53L63 54Z"/>
  <path fill="#fff5c838" d="M70 36L72 44L62 41L65 36ZM74 50L75 53L72 53ZM44 47L55 50L45 53Z"/>
  <path fill="var(--hair)" d="${head[cut]}"/>
  <path fill="none" stroke="#ffedca3d" stroke-width="2" d="M28 30Q35 18 49 19M30 33Q37 25 41 26"/>
  <path fill="none" stroke="#331a1f" stroke-width="1.65" d="M45 43Q50 40 57 41M67 41Q70 40 73 42M57 59Q62 62 67 59"/>
  <path fill="#70272696" d="M55 58L67 58Q62 66 55 58Z"/>
  <path fill="none" stroke="#351e24" stroke-width="1.3" d="M48 46Q53 44 56 46M68 46Q71 45 73 46"/>
  <g class="hudEyes" fill="#27151b"><ellipse cx="54" cy="47" rx="2" ry="2.3"/><ellipse cx="71" cy="47" rx="1.6" ry="2.2"/></g>
  ${['bun','bob','waves','tail'].includes(cut)?accessories.stud:''}
  ${['waves','tail','curls'].includes(cut)?accessories.glasses:''}
  ${cut==='cap'?accessories.cap:''}
  ${['cap','short'].includes(cut)?accessories.beard:''}
 </svg>`
}

// Skills belong to this authenticated participant. Mutual links between
// two other attendees in the same snapshot don't count toward this total.
export function personalStats(s,me){
 if(!me||me.human||s.me!==me.id)return null
 const xp=s.skills?.reduce((total,skill)=>total+skill.xp,0)
 const friends=s.friends?.filter(pair=>pair.includes(me.id)).length
 const body=s.world?.body||{}
 const needs=[body.hungry&&'Hungry',body.thirsty&&'Thirsty',body.rested&&'Rested'].filter(Boolean)
 return {xp,friends,needs:needs.join(' · ')}
}

export function mountHUD($,avatarStyles){
 const vitals=$('lensVitals')
 const meters=[...vitals.querySelectorAll('[data-vital]')]
 vitals.onclick=()=>$('myNeeds').click()
 let lastReport=''
 function showVitals(values){
  const present=meters.every(node=>Number.isFinite(values?.[node.dataset.vital]))
  vitals.hidden=!present
  if(!present){
   if(lastReport){
    lastReport=''
    vitals.removeAttribute('title')
    vitals.setAttribute('aria-label','See needs')
    for(const node of meters)node.style.removeProperty('--vital')
   }
   return
  }
  // Match the four measures in Needs. A high hunger reading means hungry.
  const report=meters.map(node=>{
   const key=node.dataset.vital
   const n=Math.max(0,Math.min(100,values[key]))
   const fill=String(n/100)
   if(node.style.getPropertyValue('--vital')!==fill){
    node.style.setProperty('--vital',fill)
    node.classList.toggle('urgent',key==='hunger'?n>=70:n<25)
   }
   return key.charAt(0).toUpperCase()+key.slice(1)+' '+n
  }).join(' · ')
  if(lastReport===report)return
  lastReport=report
  vitals.title=report
  vitals.setAttribute('aria-label','See needs. '+report)
 }
 const portraitNode=$('lensPortrait'),needs=$('lensNeeds'),points=$('lensXP'),links=$('lensFriends')
 let style,previous
 function count(node,value,label,delta){
  node.hidden=value==null
  if(node.hidden)return
  const text=value+' '+label
  if(node.lastChild.textContent!==text)node.lastChild.textContent=text
  if(delta>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   node.animate([{transform:'translateY(0)'},{transform:'translateY(-5px)',color:'#a1e1b9'},{transform:'translateY(0)'}],{duration:700})
  }
 }
 function sync(s,me){
  const stats=personalStats(s,me)
  if(!stats){clear();return}
  if(style!==me.style){
   style=me.style
   portraitNode.innerHTML=portrait(avatarStyles[style]||avatarStyles[0])
  }
  portraitNode.classList.toggle('quiet',s.world?.activity?.id==='meditate'&&!me.walking)
  showVitals(me.needs)
  const last=previous?.id===me.id&&previous
  count(points,stats.xp,'XP',stats.xp-last?.xp)
  count(links,stats.friends,stats.friends===1?'friend':'friends',stats.friends-last?.friends)
  if(needs.textContent!==stats.needs)needs.textContent=stats.needs
  previous={...stats,id:me.id}
 }
 function clear(){
  if(!previous)return
  previous=null
  showVitals(null)
  points.lastChild.textContent=links.lastChild.textContent=needs.textContent=''
 }
 return {sync,clear}
}
