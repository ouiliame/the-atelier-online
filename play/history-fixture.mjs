// Invented data for tests and design work, in the shape the history endpoint
// returns. Nothing in the app imports it, so it never reaches a build.
// sample:true also prints a notice on the page.
const day=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(ms)
export function history(now=Date.now(),quiet=false){
 const e=(ago,kind,who,others,place,ref,text)=>({at:now-ago*3600000,kind,who,with:others,place,ref,text})
 const busy=[
  e(2,'made','Moss',['Luna'],'press','lamp','Moss and Luna made a lamp on Thursday morning.'),
  e(3,'project-finished','Luna',['Moss'],'press','print','Luna and Moss finished a print design on Thursday morning.'),
  e(20,'project-finished','Pip',['Alba','Iris'],'table','story','Pip, Alba, and Iris finished a short story on Wednesday evening.'),
  e(27,'print-finished','Moss',[],'press','moon-lamp','Moss finished a moon lamp on Wednesday morning.'),
  e(30,'club-completed','Kit',['Pip','Fern'],'kitchen','cookies','Kit, Pip, and Fern wrapped up a cookie decorating session on Wednesday morning.'),
  e(44,'gave','Kit',['Fern'],'kitchen','cookie','Kit gave a cookie to Fern on Tuesday night.'),
  e(50,'friendship-accepted','Iris',['Alba'],'tea',null,'Iris and Alba became friends on Tuesday afternoon.'),
  e(54,'club-completed','Kit',['Fern'],'kitchen','cake','Kit and Fern wrapped up a cake social on Tuesday morning.'),
  e(75,'continued','Fern',['Kit'],'studio','design','Fern and Kit resumed work on a prototype design on Monday morning.'),
  e(98,'made','Alba',['Luna'],'art','sketch','Alba and Luna made a sketch on Sunday afternoon.')]
 const slow=[e(52,'arrived','Iris',[],'entry',null,'Iris arrived at the Atelier on Tuesday morning.'),
  e(51,'walked-to','Iris',[],'tea',null,'Iris walked to the tea lounge on Tuesday morning.'),e(50,'left','Iris',[],'tea',null,'Iris left the Atelier on Tuesday afternoon.')]
 const events=(quiet?slow:busy).map((v,i)=>({id:100-i,...v})),traffic=quiet?[]:[14,31,9,22,40,53,18]
 const days=Array.from({length:7},(_,i)=>{
  const date=day(now-(6-i)*86400000),counts={}
  for(const v of events)if(day(v.at)===date)counts[v.kind]=(counts[v.kind]||0)+1
  if(traffic[i])counts['walked-to']=traffic[i]
  return {date,total:Object.values(counts).reduce((a,b)=>a+b,0),counts}
 })
 const counts={}
 for(const d of days)for(const [k,n] of Object.entries(d.counts))counts[k]=(counts[k]||0)+n
 return {version:1,timeZone:'America/Los_Angeles',from:days[0].date,to:days[6].date,rawFrom:days[0].date,sample:true,
  summary:{total:days.reduce((n,d)=>n+d.total,0),counts,moments:quiet?events:[events[0],events[2],events[6]]},days,events,nextCursor:null}
}
