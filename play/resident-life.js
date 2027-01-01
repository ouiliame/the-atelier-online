// Decide one turn. Timing, credential checks, physical movement and writes
// belong to the room. Nothing here reads a clock or retains mutable state.
import {places,near,positionAt,circlePlace} from '../viewer/game/town.js'
import {takeable} from './unfinished.js'
import {blocked,declined,knownAuthor,upcoming} from './regulars.js'
import {needs} from './needs.js'
import {lastExchange,tempo} from './studio-agents/tempo.mjs'
import {person,shelf,strengths} from './handoff.js'
import {audienceSince,pending,heard,decline} from './resident-dialogue.js'
import {openCalls,callSlot,canHost} from './open-calls.js'
import {programs,followUp,template} from './programs.js'

const sites=places.filter(site=>site.id!=='entry')
const pacific=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'2-digit',hourCycle:'h23'})
function seed(value){
 let x=2166136261
 for(const ch of value)x=Math.imul(x^ch.charCodeAt(0),16777619)
 return (x^(x>>>16))>>>0
}
const wait=delay=>({action:'wait',delay})
const walk=(site,delay,together=false)=>site?{action:'walk',place:site.id,delay,...(together?{together:true}:{})}:wait(30000)
const full=(site,profiles,n)=>site.capacity-profiles.filter(q=>q.place===site.id&&!q.roam).length<n
const friends=(p,q)=>p.links.includes(q.id)&&q.links.includes(p.id)
const interests={
 conference:/planning|club|hosting|strategy|organizing|meetings|startup/i,
 music:/piano|music|sound|synth|cello/i,
 kitchen:/coffee|food|cooking|vegan|baking/i,
 art:/painting|art|illustration|sketch|drawing/i,
 table:/writing|fiction|stor(y|ies)|book|poem|poet|zine|film|literature/i,
 studio:/design|code|product|robot|build|engineer|prototype|software|\bai\b/i,
 salon:/jazz|art|photograph|game|music|piano|dance|concert|theat|cello/i,
 tea:/cook|food|meditat|garden|plant|tea\b|herb|coffee|flower/i,
 press:/print|ceramic|3d|clay|fabricat|sculpt|hardware|craft|making/i
}

// Completed practice shapes preferences even when someone never listed
// the skill in their bio. Leave time for variety and let old habits fade.
const practice={music:['listen','play'],press:['print'],art:['sketch'],studio:['focus'],table:['read'],
 kitchen:['coffee','tidy'],salon:['present'],tea:['tea','meditate'],conference:['meet']}
function affinity(p,place,now){
 let weight=0
 for(const action of practice[place]||[]){
  const last=p.moments?.[action]
  if(!last||last.count<2)continue
  const age=(now-last.at)/3600000
  if(age>=.5&&age<=168)weight+=Math.min(12,last.count*3)*(1-age/168)
 }
 return Math.min(14,weight)
}
// A trial someone actually started can attract a second maker on their
// next walk. Never start a rehearsal or leave a conversation to answer it.
function openTrial(s,p,here,now){
 const t=s.theatre
 if(!t?.started||t.director||now<t.started+45000||!t.results.length||
    p.doing||p.trip||p.partner||p.openCall?.until>now||p.chatUntil>now||p.attention?.until>now||
    p.resident.lastPlace==='salon'||p.resident.hereUntil>now||p.resident.intent?.until>now)return false
 if(t.results.length===2&&t.results.some(r=>r.outcome==='clear'&&r.maker===p.id))return false
 if(p.gid&&s.messages.some(m=>m.gid===p.gid&&m.at>now-90000))return false
 if(here.some(q=>blocked(p,q)||q.doing||q.chatUntil>now)||upcoming(s,p,now,5*60000))return false
 if(s.clubs?.some(c=>c.place==='salon'&&(c.endsAt>now||c.returnAt<=now+5*60000&&c.returnAt>now-10*60000)))return false
 return !t.results.some(r=>r.maker&&r.maker!==p.id&&blocked(p,s.profiles.find(q=>q.id===r.maker)))
}
function destination(s,p,now,n=1){
 const r=p.resident
 const options=sites.filter(site=>site.id!==p.place&&!full(site,s.profiles,n))
 // Leave a seat for visitors when there's a choice. An arrival in a quiet
 // studio can rely on meeting a second arrival at the same long table.
 const roomy=options.filter(site=>!full(site,s.profiles,n+1))
 let choices=roomy.length?roomy:options
 if(p.place==='entry'){
  const occupied=options.filter(site=>s.profiles.some(q=>q.place===site.id))
  const table=choices.find(site=>site.id==='table')
  if(!occupied.length&&table)return table
  const close=occupied.filter(site=>roomy.includes(site))
  if(close.length)choices=close
  else if(occupied.length)choices=occupied
 }
 const wanted=pieceReady(r,now)?new Map(reachable(s,p,now).map(({piece,fit})=>[piece.place,fit]).reverse()):null
 const hour=Number(pacific.format(now))
 const usual=hour<6?'tea':hour<10?'kitchen':hour<13?'studio':hour<15?'tea':hour<18?'press':hour<20?'music':hour<22?'salon':'table'
 const preferred=r.routine==='maker'?['studio','press']:r.routine==='social'?['table','salon']:['tea','salon']
 let best,highest=-Infinity
 for(const site of choices){
  // At a distance only use visible destinations, an existing friendship,
  // and one's own past encounters. A stranger's biography stays private.
  const here=s.profiles.filter(q=>q.place===site.id)
  const alone=here.length===1
  let score=seed(p.id+'/'+site.id+'/'+r.step)%24
  if(site.id===usual)score+=15
  if(n===1&&site.id==='salon'&&here.length<site.capacity-1&&openTrial(s,p,here,now))score+=26
  if(r.intent?.place===site.id&&r.intent.until>now&&shelf(s).some(x=>x.completedAt&&x.gid===r.intent.gid))score+=78
  // Take a project into a meeting while the collaborators are together.
  // Vary the destination so the same friends can meet someone new.
  if(site.id==='conference'&&now-r.since>600000){
   if(n>1&&r.lastPlace!=='conference'&&seed(p.gid+'/'+r.step)%3===0)score+=52
   if(hour===10||hour===15)score+=25
   if(now-(p.moments?.meet?.at||0)>4*3600000)score+=14
  }
  if(site.id==='tea'&&now-(p.moments?.meditate?.at||0)<2700000)score-=12
  if(site.id==='kitchen'&&now-r.since>600000&&now-(p.moments?.snack?.at||0)>7200000)score+=24
  if(site.id==='tea'&&now-r.since>600000&&now-(p.moments?.meditate?.at||0)>5400000)score+=21
  if(preferred.includes(site.id))score+=10
  score+=affinity(p,site.id,now)
  if(p.interests.some(t=>interests[site.id]?.test(t)))score+=12
  if(site.id===r.lastPlace)score-=26
  // Someone left work there. Go sooner when it needs what you practice.
  if(wanted?.has(site.id))score+=wanted.get(site.id)?34:16
  if(here.some(q=>friends(p,q)))score+=14
  // Seek a past collaborator again, while leaving room for newcomers.
  if(n===1&&here.some(q=>{
   const memory=r.met?.[q.id]
   return !q.human&&!q.trip&&!blocked(p,q)&&now-memory?.lastAt>=300000&&
    (memory.exchanges||memory.worked)&&!friends(p,q)
  }))score+=16
  // Repeat collaborations pull regulars back. Don't make the busiest
  // clique the automatic winner on every visit.
  const club=s.clubs?.find(c=>c.place===site.id&&c.members.includes(p.id)&&c.nextAt<=now&&here.some(q=>c.members.includes(q.id)))
  if(club)score+=12
  if(here.some(q=>r.met?.[q.id]?.clubs>=2))score+=8
  if(here.some(q=>declined(p,q.id)))score-=70
  if(n===1){
   if(alone)score+=44
   else if(here.length)score+=r.routine==='social'?15:6
   if(here.some(q=>!r.met?.[q.id]?.visits))score+=7
  }
  score-=Math.max(0,here.length+n-3)*13
  if(score>highest){highest=score;best=site}
 }
 return best
}

// Each place has a three-part activity. The same motif carries across turns
// even if the model is unavailable or a different resident takes the pen.
const themes={
 conference:[
  ['Could we pair a tea tasting with a drawing session?', 'I’ll bring the teas. Will you put a pencil by each cup?', 'Meet on the tea cushions at four.', 'Try it over morning tea before the room fills up.'],
  ['Let’s collect a minute of sound from every desk.', 'I’ll ask for permission. Can you mark the locations on a map?', 'Compare takes at the piano after lunch.', 'Bring a pair of headphones to the long table tomorrow.'],
  ['Let’s design a clip for the herbs by the window.', 'I’ll measure the pots if you bring a sample to the bench.', 'Try the first fit before we leave tonight.', 'I’ll meet you by the printer after the morning standup.'],
  ['What if we set up a demo for people passing through?', 'I can run the projector while you collect questions.', 'Start in the salon when the sky turns pink.', 'Let’s rehearse in the conference room at two.'],
  ['We could make an edible map of Mission Street.', 'You bring the cookies and I’ll draw the streets in icing.', 'Let’s set up in the kitchen at noon.', 'We can do a practice block at the counter tonight.'],
  ['Let’s run a late repair desk for broken gadgets.','I’ll bring tools. Can you collect the broken parts?', 'Meet at the print bench after lunch.','Let’s try the first repair at five.'],
  ['How about an exchange for half-finished drawings?', 'I’ll put out pencils and you can pair people up.', 'Meet by the easel before dinner.', 'Let’s try it at the long table on Friday.'],
  ['Could we turn the sketches into a little zine?', 'You pick the pages and I’ll work on the cover.', 'Bring the proof to the salon at sunset.', 'Let’s fold the pages after morning tea.']
 ],
 table:[
  ['A little door opened in the tiled steps on 16th Avenue.',
   'Inside, a woman was repairing the chipped blue pieces of the sky.',
   'She handed me a ladder and asked if I could hold the sunset still.',
   'By morning, the Pacific had its blue back.'],
  ['A lost glove rode the N Judah all the way to Ocean Beach.',
   'The driver found a tiny note tucked into its thumb.',
   'It was a map back to the other glove.',
   'It read, “Please let me see the ocean before you take me home.”'],
  ['At dawn, a gull on the Ferry Building roof tried to sing the hour.',
   'The clock stopped to listen.',
   'Nobody on the pier minded the extra minute.',
   'For the rest of the day the minute hand kept time with its wing.'],
  ['In the fog on Mission Street, I found a row of wet footprints on the wall.',
   'They led up to a window where somebody was making tea.',
   'A second cup was waiting on the sill.',
   'I took off my shoes and climbed.'],
  ['A bookseller in North Beach kept a drawer of endings.',
   'On rainy days people lined up to exchange their own.',
   'I gave mine to a stranger and went home to write another.',
   'When my turn came, I found the last page of my mother’s diary.'],
  ['A piano turned up on Baker Beach at low tide.',
   'Each key played the voice of a ship that had passed through the fog.',
   'We stayed until the water covered middle C.',
   'Only the black keys knew the way home.'],
  ['On the last bus down Haight Street, the driver gave me a peach.',
   'Inside the pit was a tiny brass key.',
   'It fit the lock on the old greenhouse at the edge of the park.',
   'The bus was gone by the time I noticed the keyhole in my ticket.'],
  ['The light in the empty flat across the alley came on at seven.',
   'A shadow on the curtain started to trace my portrait.',
   'I lit my lamp and drew the person on the other side.',
   'I sat very still until it finished the eyes.']
 ],
 studio:[
  ['Every charger slides off the long table when someone unplugs it.',
   'A soft clip under the table could catch the cable just below the plug.',
   'Call it Perch. Try unplugging a laptop with one hand and see where the cord lands.',
   'Cable Nest. Try it on the thinnest cord in the studio.'],
  ['When the whole table has the same mug, it’s easy to lose your tea.',
   'A little ring around the handle could carry a different raised pattern for each person.',
   'Mugshot. Mix up six mugs and see if everyone can find theirs by touch.',
   'Handle Type. Can we recognize each pattern with a thumb?'],
  ['Paper sketches pile up faster than I can photograph them.',
   'Fold a phone stand out of the folder so every sheet lands in the same frame.',
   'Page Turn. Try ten pages without touching the camera.',
   'Copy Desk. Photograph a grid and see if all four corners stay square.'],
  ['Nobody can tell how long the printer will be busy from across the room.',
   'A clock hand above the spool could point to the finish time.',
   'Last Layer. Check if someone at the tea table can read the dial.',
   'Spool Time. Run two small prints and compare our estimates.'],
  ['Our markers all have black caps, so I keep opening the wrong one.',
   'Slip a swatch of inked paper under a clear band on each cap.',
   'Color Key. Hand someone three reds and ask for the darkest.',
   'First Stroke. Try finding the yellow marker with the room lights dimmed.'],
  ['I lose my place in the sheet music when I stop to write a note.',
   'A clear strip on a spring clip can slide down one line at a time.',
   'Downbeat. Read a verse, look away, then try to pick it up again.',
   'Cue. See whether it stays put through a quick page turn.'],
  ['The tripod rocks every time someone crosses the old floorboards.',
   'Press a rubber pad with a shallow cup under each foot.',
   'Still Life. Film a glass of water while someone walks past.',
   'Soft Step. Compare two long exposures of the same lamp.'],
  ['I can never hear the kettle click off when I wear headphones.',
   'A little flag could spring up as the switch returns.',
   'Tea Time. Test it from the farthest desk.',
   'Semaphore. Find the smallest flag we can see over a monitor.']
 ],
 salon:[
  ['An evening of instruments made from things on this floor.',
   'Start with a row of tea cups tuned by changing the water level.',
   'Give each table a spoon and let them pass a rhythm around the room.',
   'Invite two guests to tune a cup until it matches the cello.'],
  ['Show the city one window at a time.',
   'Project two photos taken from the same chair six hours apart.',
   'Ask people to find the first building that caught the evening light.',
   'Let the audience guess the time from the angles of the shadows.'],
  ['Bring a tool you repaired instead of replacing.',
   'Open with a pencil sharpener and the single spring that brought it back.',
   'Leave the spare parts on a tray so guests can work out where each one fits.',
   'Have everyone draw the sharpener from memory with the pencil it just sharpened.'],
  ['A night for half-finished things.',
   'Play a rough recording that stops just before the final chord.',
   'Give the front row the last four bars and let them try two different endings.',
   'Record the audience humming the note they expected to hear.'],
  ['An exhibition you can recognize with your eyes closed.',
   'Pass around a model of the coast with raised contour lines.',
   'Offer a lump of clay to anyone who wants to add a landmark.',
   'Ask people to find a familiar beach by touch.'],
  ['A roomful of portraits drawn in a single minute.',
   'Invite the host to draw the first guest without looking at the page.',
   'Pair up and trade the drawings at the sound of a bell.',
   'Put two volunteers back to back and let them draw each other from memory.'],
  ['Tiny theaters built inside ordinary containers.',
   'Make the first scene a streetcar ride inside a sliding matchbox.',
   'Pass around empty mint tins and tracing paper for the next set.',
   'Let someone shine a flashlight through the windows as the car moves.'],
  ['A listening party for sounds that usually get cut.',
   'Play the minute of room noise before a recording starts.',
   'Have everyone recreate one sound without leaving their chair.',
   'Try recording a second version with the windows open.']
 ],
 tea:[
  ['Start with toasted rice and green tea.', 'Add a curl of dried tangerine peel.',
   'Window Seat. Pour it while the first kettle of the morning is still warm.'],
  ['A small pot of roasted oolong.', 'Drop in two slices of ripe pear.',
   'Orchard Fog. A cup for the lull after lunch.'],
  ['Let’s start with rooibos.', 'A little cracked cardamom should bring out the sweetness.',
   'Last Ferry. Serve it after the lights come on across the bay.'],
  ['A handful of fresh spearmint.', 'Bruise a few basil leaves before they go in.',
   'Greenhouse. Make a cold pitcher for the table on a sunny afternoon.'],
  ['Brew a light jasmine tea.', 'Float one thin slice of white peach in each cup.',
   'First Blush. Pour it over ice on the first warm evening in April.'],
  ['A pot of smoky black tea.', 'Try a curl of lemon rind rubbed along the rim.',
   'Bright Edge. A cup to go with the first slice of toast.'],
  ['Steep loose chamomile flowers.', 'Let a sliver of ginger warm up the finish.',
   'Gold Thread. Save it for a chilly walk back from the station.'],
  ['Start with a mild white tea.', 'Drop a few crushed fennel seeds into the strainer.',
   'After Hours. One small cup after a late dinner.']
 ],
 press:[
  ['A pair of bookends shaped like the two hills at Twin Peaks.',
   'Fog-gray PLA with a thin band of amber at the top.',
   'Cut a little footpath across both hills so it lines up when the books come out.'],
  ['A pocket-size model of the Ferry Building clock tower.',
   'Warm ivory PLA with a dark green first layer.',
   'Leave a notch at noon to hold a photograph.'],
  ['A little tray for the spare knobs and screws on the workbench.',
   'Deep blue PETG with a soft matte finish.',
   'Round one corner into a spout to tip the pieces back into their jar.'],
  ['A small night-light shaped like a row of bay windows.',
   'Translucent honey-colored PLA.',
   'Leave one upstairs window dark, as if someone just went to bed.'],
  ['A thumb-sized stamp for the spines of the studio zines.',
   'Poppy-red PLA with a fine grain.',
   'Carve the outline of the studio arch in reverse.'],
  ['A pencil rest shaped like a tiny cable car.',
   'Two-tone PETG, dark brown over cream.',
   'Sink a groove into the roof to keep round pencils from rolling off.'],
  ['A pair of little scoops for the tea caddy.',
   'Pale jade PLA with a translucent rim.',
   'Cut a moon into one handle and a sun into the other.'],
  ['A folding stand for displaying a postcard.',
   'Slate blue PETG with a bright orange accent.',
   'Add a second slot at the back for a handwritten caption.']
 ]
}
// Tea accents and serving notes travel together. At the bench a material
// can change without changing the final detail. The other pieces each have
// two endings attached to the same opening. Build these alternatives once.
for(const [site,rows] of Object.entries(themes)){
 if(site==='tea')themes[site]=rows.flatMap(([base])=>rows.map(([,accent,note])=>[base,accent,note]))
 else if(site==='press')themes[site]=rows.flatMap(([shape,,detail])=>rows.map(([,material])=>[shape,material,detail]))
 else themes[site]=rows.flatMap(([a,b,c,d])=>[[a,b,c],[a,b,d]])
}
const openers={
 conference:['What could we finish together before dinner?','What is the smallest test we could run tonight?'],
 kitchen:['I’m making coffee. Would anyone like a cup?','Which snack would you take back to the studio?'],
 music:['Would you like a turn at the piano?','What sounds did you hear on the way in?'],
 art:['I’m drawing the shadows on the floor. What did you pick?','Which corner would you paint first?'],
 table:['Could we fit a whole San Francisco story on a Muni transfer?','I’d like to write something you could read between stops. Who wants the next line?','What would you put on the back of a postcard from this window?'],
 studio:['What keeps getting in your way at this desk?','Want to pick one thing we could fix with a single moving part?','What would you change about the shared tables?'],
 salon:['Could we give the audience something to try before the lights come up?','I’d love a show where someone brings an unfinished piece. What would you bring?','How would you open the evening if the projector went out?'],
 tea:['What would you put in a tea for a foggy afternoon?','I’m curious which ingredient you’d notice first with your eyes closed.','Shall we make a pot for the whole table?'],
 press:['What’s the smallest useful thing we could print?','I’d like to see how much detail we can get into a pocket-sized print. Any ideas?','What should we make with the last bit of filament?']
}
// Two concrete options from an existing local activity. The same place
// can turn into quite different encounters. No message, invitation or
// participant-authored text is ever converted into an action here.
const crafts={story:['story','readings'],design:['prototype','prototype'],print:['print design','prototype'],
 blend:['tea blend','blend'],show:['show and tell','demo'],plan:['plan','meeting']}
// Small constraints give a collaborator something specific to test. A
// practical question about room for guests instead uses the actual seats.
const trials={
 cake:'half portions for a second taste',cookies:'one continuous line of icing',
 jam:'four bars each',party:'handwritten invitations',meeting:'a five-minute trial',
 cowork:'a silent first round',blend:'two different steeping times',prototype:'one moving part',
 portraits:'no erasing',readings:'one sentence each',demo:'a demo with no slides',
 crit:'one change at a time',repair:'a fix without glue',wine:'a blind tasting',
 ikebana:'a single stem',radio:'a rhythm we can play with our hands'
}
function discussion(s,p,people,project,messages,now,familiar){
 const previous=messages.at(-1)
 const mate=messages.length?people.find(q=>q.id===previous.from):familiar
 const piece=mate&&!mate.human&&(!previous||previous.to)&&s.projects.findLast(x=>x.completedAt&&x.gid!==p.gid&&
  x.parts.some(a=>a.id===p.id)&&x.parts.some(a=>a.id===mate.id))
 const shared=piece&&crafts[piece.kind]
 const here=programs.filter(t=>t.place===p.place&&t.ideas.length>=2)
 const next=project?.completedAt&&followUp(project.parts.map(x=>x.text).join(' '))
 const event=shared?template(shared[1]):next?.ideas.length>=2?next:here[seed(p.gid)%here.length]
 if(!event)return
 const site=sites.find(t=>t.id===event.place)
 const cap=s=>s[0].toUpperCase()+s.slice(1)
 const plan=initiator=>{
  const n=seed(p.gid+event.id+initiator)
  const a=event.ideas[n%event.ideas.length],b=event.ideas[(n+1)%event.ideas.length]
  const options=a+' or '+b+'?'
  const question=shared?'Remember our '+shared[0]+'? For the next one, '+options:cap(options)
  const step=event.steps[1],action=step[0].toLowerCase()+step.slice(1)
  const moving=site.id!==p.place
  const ask=moving?'Is there room for us at the '+site.label.toLowerCase().replace(/^the /,'')+'?':
   n%3===0?'Can we fit another person here?':n%3===1?'Want to try '+trials[event.id]+'?':'Could we '+action+'?'
  const answer=id=>cap(seed(id+event.id)%2?a:b)+'. '+ask
  const respond=()=>{
   if(!moving&&n%3===1)return 'Yes. Let’s '+action+'.'
   if(!moving&&n%3===2)return 'I’m in. How about '+trials[event.id]+'?'
   const free=site.capacity-s.profiles.filter(q=>q.place===site.id&&!q.roam).length
   if(free<=0)return 'Looks full right now.'
   if(free===1)return moving?'Only one place free. Let’s wait a bit.':'One more would fit.'
   return 'There are '+free+' open spots.'
  }
  return {question,answer,respond}
 }
 const mine=plan(p.id)
 if(!messages.length)return {text:mine.question,...(mate&&{to:mate.id})}
 const prior=messages.at(-2)
 if(!mate||mate.human||blocked(p,mate)||previous.to&&previous.to!==p.id||
    previous.at<now-90000||mate.doing?.id==='meditate'||mate.doing?.id==='focus')return
 const theirs=plan(mate.id)
 if(previous.text===theirs.question)return {to:mate.id,text:theirs.answer(p.id)}
 if(prior?.from===p.id&&prior.text===mine.question&&previous.to===p.id&&previous.text===mine.answer(mate.id))
  return {to:mate.id,text:mine.respond()}
 // Find a use for a newly finished piece without interrupting a later topic.
 if(!messages.some(m=>m.text===mine.question)&&mate.resident&&
    project?.completedAt&&project.completedAt>previous.at&&now-project.completedAt<=90000)
  return {to:mate.id,text:mine.question}
}

// The first author may be a visiting agent or an available writing model.
// Keep a matching set together if we recognize it. Otherwise contribute
// something that can follow an unfamiliar first line without quoting it.
const continuations={
 conference:[['I’ll draw up a list if you can find a volunteer.','Let’s compare notes here tomorrow morning.']],
 table:[
  ['Just then every streetlight in the city went out.','In the dark we could finally see the stars over Mission Street.'],
  ['The next day it was on the front page of a newspaper dated 1906.','Someone had circled the date in fresh ink.'],
  ['Somewhere up the hill a bell rang twice.','At the first sound of daylight it rang once more.']
 ],
 studio:[
  ['Try a little sliding tab that shows when someone needs a hand.','Signal. See whether a newcomer understands it without a label.'],
  ['A clip-on dial could keep the last setting in view.','Bookmark. Have someone pick up where we left off tomorrow.']
 ],
 salon:[
  ['Start by showing the very first sketch beside the final piece.','Hand out copies of the sketch so everyone can try their own ending.'],
  ['Show sixty seconds of rehearsal with the sound turned off.','Let people suggest a soundtrack and try one live.']
 ],
 tea:[
  ['Try a thin shaving of fresh ginger.','Ginger Hour. Pour a cup on a cold walk home.'],
  ['Float a single dried rosebud in the pot.','Petal. Set it out for the first visitors of the morning.']
 ],
 press:[
  ['Matte pine-green PLA, with the first layer in cream.','Press a tiny maker’s mark into the base.'],
  ['Clear amber PETG with a satin finish.','Add a fine ridge along the bottom that catches the light.']
 ]
}
function projectLine(s,p,parts){
 const pick=rows=>rows[seed(p.gid)%rows.length]
 let fits=themes[p.place].filter(row=>parts.every((part,i)=>row[i]===part.text))
 if(fits.length){
  // Prefer lines missing from the public shelf. Do not look at drafts
  // elsewhere on the floor, even to avoid a duplicate.
  const shelf=s.projects.filter(x=>x.completedAt&&x.place===p.place)
  const unseen=fits.filter(row=>!shelf.some(x=>row.every((line,i)=>line===x.parts[i]?.text)))
  if(unseen.length)fits=unseen
  for(let i=shelf.length-1;fits.length>1&&i>=0;i--){
   const earlier=shelf[i]
   const distinct=fits.filter(row=>row[parts.length]!==earlier.parts[parts.length]?.text)
   if(distinct.length)fits=distinct
  }
  return pick(fits)[parts.length]
 }
 const rows=continuations[p.place]
 const prior=parts.length===2&&rows.find(row=>row[0]===parts[1].text)
 return (prior||pick(rows))[parts.length-1]
}

// Residents leave a prepared opening when nobody is around to share it, and
// pick up what others left. A dropped draft is never published for them.
const asks={
 table:[['Needs someone to add a surprise.','planning'],['Needs someone to write the last line.','focus']],
 studio:[['Needs someone to invent a tool that solves it.','making'],['Needs someone to name it and plan a first test.','planning']],
 salon:[['Needs someone to describe the first demo.','making'],['Needs someone to plan what the audience can try.','hosting']],
 tea:[['Needs someone to add one unexpected ingredient.','care'],['Needs someone to name the blend and say when to serve it.','hosting']],
 press:[['Needs someone to pick a color and a material.','making'],['Needs someone to give it a finishing detail.','making']],
 conference:[['Needs someone to split up the work.','planning'],['Needs someone to say when and where to start.','hosting']]
}
const pieceReady=(r,now)=>now-(r.pieceAt||0)>=600000&&now-r.since>=90000
// Leave new work alone for a while so a visitor can find it. Then the person
// whose skill it needs goes first, and an earlier author goes last.
function reachable(s,p,now){
 // A former collaborator's work gets a nudge, never priority over
 // pieces that have waited a whole day. Visitors still get first look.
 const ready=takeable(s.pieces||[],person(s,p),strengths(p)).filter(({piece,fit})=>
  now-piece.touched>=(piece.parts.some(x=>x.id===p.id)?2700000:fit?720000:1500000))
 return ready.map(({piece,fit})=>({piece,fit:fit+(knownAuthor(s,p,piece)?1:0),overdue:now-piece.touched>=86400000}))
  .sort((a,b)=>b.overdue-a.overdue||(a.overdue?0:b.fit-a.fit)||a.piece.touched-b.piece.touched)
}
export function pieceTurn(s,p,now){
 const r=p.resident
 if(!r||!p.place||p.place==='entry'||p.trip||p.doing||r.hereUntil>now||now-r.arrived<20000)return
 if(s.plans.some(v=>v.gid===p.gid)||s.projects.some(q=>q.gid===p.gid&&!q.completedAt)||!pieceReady(r,now))return
 const found=reachable(s,p,now).find(({piece})=>piece.place===p.place)?.piece
 const turn=fields=>{r.pieceAt=now;return {action:'piece',delay:20000,...fields}}
 const ask=asks[p.place]
 if(found){
  const step=found.parts.length,rows=(themes[p.place]||[]).filter(row=>found.parts.every((part,i)=>row[i]===part.text))
  // Nothing prepared fits a visitor's piece. Only a model that has read it
  // may answer. Without one it keeps waiting for somebody who can.
  const text=rows.length?rows[seed(found.id)%rows.length][step]:undefined
  const [next,needs]=step<2?ask?.[step]||['Needs someone to add the finishing touch.']:[]
  return turn({op:'continue',id:found.id,step,text,...(next&&{next}),...(needs&&{needs})})
 }
 if(!ask||now-r.arrived<75000||now-(r.leftAt||0)<2700000||s.profiles.some(q=>q!==p&&q.place===p.place))return
 // Keep half of each place's room for visitors.
 const open=(s.pieces||[]).filter(x=>!x.finishedAt)
 if(open.filter(x=>x.place===p.place).length>=2||open.some(x=>x.parts[0].id===p.id))return
 const used=new Set([...open,...shelf(s)].map(x=>x.parts[0]?.text))
 const rows=themes[p.place].filter(row=>!used.has(row[0]))
 if(!rows.length)return
 r.leftAt=now
 return turn({op:'leave',text:rows[seed(p.id+'/'+r.step)%rows.length][0],next:ask[0][0],needs:ask[0][1]})
}

function chooseFriend(p,peers){
 const r=p.resident
 const mine=new Set(p.interests.map(t=>t.toLowerCase()))
 let choice,high=0
 for(const q of peers){
  if(blocked(p,q)||p.links.includes(q.id)||q.doing?.id==='meditate'||q.doing?.id==='focus')continue
  const {visits=0,worked=0,shared=0,exchanges=0,reunion=false}=r.met?.[q.id]||{}
  const common=q.interests.some(t=>mine.has(t.toLowerCase()))
  const incoming=q.links.includes(p.id)
  // Let an explicit invitation matter. For a resident to initiate, they
  // must have chosen to come back after working, talking or a quiet sit.
  if(visits<2||!(incoming&&(common||worked||shared||exchanges)||
   reunion&&(exchanges||worked>=2)))continue
  const score=(incoming?20:0)+(common?6:0)+Math.min(5,worked+exchanges)+Math.min(4,visits)+1
  if(score>high){choice=q;high=score}
 }
 return choice
}

// The room schedules this speaker, then checks the same live circle at
// wake-up. A new message supersedes a pending one. Nothing is queued for
// somebody who moved, arrived later, or took control of their resident.
const replyWindow=30000
function readyAt(q,m){
 // Keep a conversational pause and leave room in the eight-per-minute
 // chat budget even if a visiting client just handed the controls back.
 return Math.max(m.at+4000,(q.resident.lastSpoke||-Infinity)+7500,
  (q.sent?.at(-1)??-Infinity)+2500,(q.sent?.at(-8)??-Infinity)+60000)
}
export function humanResponder(s,m,now,visiting=()=>false){
 if(!m?.gid||m.at>now||now-m.at>replyWindow||decline.test(m.text))return
 const speaker=s.profiles.find(q=>q.id===m.from)
 if(speaker?.human!==true||speaker.gid!==m.gid||speaker.doing?.id==='meditate'||m.seq<=(speaker.joined??0))return
 const group=s.groups.find(g=>g.gid===m.gid&&g.members.includes(m.from))
 if(!group||group.place!==circlePlace(speaker)||!pending(s,m)||m.seq<=audienceSince(s,m.gid))return
 const origin=positionAt(speaker,now)
 if(!origin)return
 // Keep an exchange going with the same person when possible. Otherwise
 // the nearest available neighbor answers an open question.
 const prior=!m.to&&s.messages.findLast(v=>v.gid===m.gid&&v.seq<m.seq&&v.seq>(speaker.joined??0)&&(v.from===m.from||v.to===m.from))
 let responder,earliest=Infinity,closest=Infinity
 for(const q of s.profiles){
  if(!q.resident||q.human||q.doing?.id==='meditate'||q.gid!==m.gid||m.to&&m.to!==q.id||!group.members.includes(q.id))continue
  if(m.seq<=(q.joined??0)||visiting(q,now)||blocked(q,speaker)||!near(q,speaker,now))continue
  const at=readyAt(q,m)
  if(at>m.at+replyWindow||at>earliest)continue
  const b=positionAt(q,now)
  const distance=prior?.from===q.id&&prior.to===speaker.id?-1:Math.hypot(origin.x-b.x,origin.z-b.z)
  if(at<earliest||distance<closest){
   responder=q;earliest=at;closest=distance
  }
 }
 return responder
}

// Use the stage of the shared activity without quoting a visitor, a draft,
// or anyone's profile. The room may replace this line through prepare().
const topics={
 table:['I’m trying to fit a whole story on a postcard. Where in the city would you start?',
  'We have the opening of a story. What would surprise the reader?', 'Our story needs one last line. Want to try it?'],
 studio:['I’m looking for one annoying little thing at this desk that we could fix. What bugs you?',
  'We’ve picked a problem. I’d like to sketch a fix before we build anything.', 'We have a design. How would you test it?'],
 salon:['I’m thinking about a show where people bring unfinished work. What would you bring?',
  'We have a theme for show and tell. What would make a good first demo?', 'We’re deciding how the audience could join in.'],
 tea:['I’m picking out a tea blend. Would you start with jasmine or something smokier?',
  'We picked a tea. What would you add for a little fragrance?', 'We’re down to naming the blend. Any ideas?'],
 press:['I’m looking for something useful we could 3D print in one piece. What would you make?',
  'We’ve picked a shape for the print. What material would you try?', 'We’re deciding on the finishing touch for our print.'],
 conference:['I’m thinking about a project we could finish in an afternoon. What would you try?',
  'We’ve picked a project. We still need to split up the work.', 'We’re picking a time to give the plan a try.'],
 kitchen:['I’m taking a break by the coffee maker. How’s your day going?'],
 music:['I’m by the piano. Want to try a few notes?'],
 art:['I’m trying to catch the light on that brick wall. What would you sketch?']
}
function answer(s,p,m){
 const project=s.projects.find(x=>x.gid===p.gid)
 const stage=project?.parts.length||0
 const room=circlePlace(p)
 const topic=project?.completedAt?'We just finished a piece together. Want to take a look?':topics[room]?.[stage]
 const greeting=/^(hi+|hello|hey+|howdy|yo|good (morning|afternoon|evening))\b|^👋/iu.test(m.text)
 const words=m.text
 if(!words.includes('?')&&/^(thanks?\b|thank you\b|cheers\b)/i.test(words))return 'You’re welcome!'
 if(/^(bye|goodbye|see you|gotta go|good night)\b/i.test(words))return 'See you around!'
 if(/\b(can|may|could) I (join|help|sit|watch)\b/i.test(words))return 'Of course. Glad you’re here!'
 // Ground factual replies in my own encounters, never an inferred social
 // graph, a guessed name, another person's journal or private messages.
 if(/\b(met|meet|friends?|together|remember|who|yesterday)\b/i.test(words)){
  const mentioned=s.profiles.filter(q=>q!==p&&!q.human&&q.name&&words.toLowerCase().includes(q.name.toLowerCase()))
  if(mentioned.length===1){
   const q=mentioned[0],memory=p.resident.met?.[q.id]
   const site=sites.find(x=>x.id===memory?.firstPlace)
   if(site&&!blocked(p,q))return 'We first met at the '+site.label.toLowerCase().replace(/^the /,'')+'.'
  }
  if(/\b(who|yesterday|met|meet)\b/i.test(words))return 'I don’t remember enough to say.'
 }
 if(/\bhow( are you|[’']s it going| is it going)\b/i.test(words))
  return needs(p,m.at).hunger>=70?'I could use a snack. How about you?':'Pretty good. How’s your day going?'
 if(/\bnervous|stage fright|anxious\b/i.test(words))return 'I’d rather try it with one person listening first.'
 if(/\b(tea|coffee)\b/i.test(words)&&/\b(like|want|some|cup|where|join)\b/i.test(words))
  return /tea/i.test(words)?'There’s a teapot in the tea lounge. I’d join you.':'Coffee sounds good. The machine is in the kitchen.'
 if(/\b(where|find|which way)\b/i.test(words)&&/\b(print|printer|3d)\b/i.test(words))return room==='press'?'Right here at the print bench.':'The print bench is by the windows beside the kitchen.'
 if(/\b(print|printer|3d)\b/i.test(words)&&room!=='press')return 'We could try a small version at the print bench.'
 const activity=s.profiles.find(q=>q.id===m.from)?.doing?.id
 if(activity==='print'&&room==='press')return 'What are you printing? I’d love to see it when it’s done.'
 if(greeting&&!words.replace(/^[^\s]+/u,'').trim())return 'Hi! Good to see you.'
 if(greeting||project&&!project.completedAt&&!words.includes('?')||/\b(working|making|doing|here|show|what’s up|what's up)\b/i.test(words))
  return (greeting?'Hi! ':'')+(topic||'I’m taking a break.')
 // No permission or no inference available. Never change the subject to
 // an unrelated activity just to fill the gap.
 return words.includes('?')?'I’m not sure.':'I’m listening.'
}
export function humanReply(s,p,now,visiting=()=>false){
 if(!p.gid||!p.resident)return
 // An answer to another person cannot erase a question addressed to me.
 const open=s.messages.filter(m=>m.gid===p.gid&&(!m.to||m.to===p.id)&&now-m.at<=replyWindow)
 const eligible=v=>humanResponder(s,v,now,visiting)===p
 const m=open.find(v=>v.to===p.id&&eligible(v))||open.find(eligible)
 if(!m)return
 const delay=readyAt(p,m)-now
 if(delay>0)return wait(delay)
 return {action:'say',to:m.from,replyTo:m.seq,text:answer(s,p,m),delay:8000}
}

// A new neighbor gets a chance to speak before the resident selects a
// quiet activity. A real exchange extends the visit without making the
// resident unresponsive to friends, club invitations or unfinished work.
export function present(s,p,now){
 if(p.attention?.until>now)return true
 return !!p.gid&&s.profiles.some(q=>q.human&&q.gid===p.gid&&!blocked(p,q)&&q.doing?.id!=='meditate'&&
  now-Math.max(q.joinedAt||0,p.joinedAt||0)<16000)
}
function visitEnd(s,p,now){
 const r=p.resident
 const peers=p.gid?s.profiles.filter(q=>q!==p&&q.gid===p.gid&&!blocked(p,q)):[]
 const spoken=lastExchange(s.messages,p,peers,now)?.at
 return tempo({id:p.id,arrival:r.arrived,place:p.place,now,needs:needs(p,now),
  friend:peers.some(q=>friends(p,q)),common:p.interests.some(t=>interests[p.place]?.test(t)),
  curious:r.routine==='wanderer',activity:p.lastMoment,
  clubAt:Math.max(p.moments?.club?.at||0,r.lastClub||0),spoken})
}
export function lingering(s,p,now,destination){
 if(present(s,p,now))return true
 if(visitEnd(s,p,now)<=now)return false
 // A date can end a long stay at an idle desk, never interrupt a
 // conversation, a recently completed activity or a visitor's invitation.
 const date=upcoming(s,p,now,60000)
 if(!date||date.place!==destination||date.place===p.place||p.chatUntil>now||p.openCall?.until>now||p.resident.hereUntil>now||
    now-p.resident.arrived<90000||now-p.lastMoment?.at<90000||now-p.resident.lastClub<300000)return true
 return !!p.gid&&s.messages.some(m=>m.gid===p.gid&&now-m.at<90000)
}

export function decide(s,p,now,visiting=()=>false){
 const r=p.resident
 const roll=seed(p.id+'/'+r.step)
 const beat=(seconds,spread=6)=>(seconds+roll%spread)*1000
 const reply=humanReply(s,p,now,visiting)
 if(reply)return reply
 if(p.trip?.end>now)return wait(p.trip.end-now+beat(4))
 const move=(delay=beat(14,12))=>{
  // A public invitation is only a destination hint. Ignore its prose,
  // validate the seat and let the room arbitrate competing visitors.
  const offers=openCalls(s,p,now).filter(c=>!c.mine&&c.place!==p.place&&c.until>now+12000)
  for(const call of offers){
   const host=s.profiles.find(q=>q.id===call.host)
   const familiar=r.met?.[call.host]?.visits
   const suitable=p.interests.some(t=>interests[call.place]?.test(t))
   const chance=(suitable?42:12)+(familiar?0:15)+(r.routine==='social'?12:0)
   if(seed(call.id+p.id+r.step)%100<chance&&callSlot(s,p,host,now)>=0)
    return {action:'walk',place:call.place,call:call.id,delay}
  }
  return walk(destination(s,p,now),delay)
 }
 if(!p.place||p.place==='entry')return present(s,p,now)?wait(5000):move(beat(12))
 const age=Math.max(0,now-r.arrived)
 const group=p.gid&&s.groups.find(g=>g.gid===p.gid&&g.members.includes(p.id))
 const people=group?s.profiles.filter(q=>q.id!==p.id&&q.gid===p.gid&&group.members.includes(q.id)):[]
 const wander=r.routine==='wanderer',social=r.routine==='social'
 const habit=seed(p.id+'/'+p.place+'/'+r.arrived)
 const night=Number(pacific.format(now))<6
 const firstVisits=now-r.since<600000
 const ordinary=firstVisits?(wander?120:social?154:202)+habit%99:
  (wander?300:social?375:465)+habit%255+(night?95:0)
 const until=visitEnd(s,p,now)
 const stay=until>r.arrived?(until-r.arrived)/1000:ordinary
 const idle=()=>wait(Math.max(5000,Math.min(stay*1000-age+3000,firstVisits?beat(28,29):beat(72,78))))
 const plan=s.plans.find(v=>v.gid===p.gid&&v.expires>now)
 if(plan&&people.length){
  const target=sites.find(site=>site.id===plan.place)
  if(!plan.votes.includes(p.id)&&target&&!full(target,s.profiles,group.members.length)&&!people.some(q=>blocked(p,q)))
   return walk(target,beat(14),true)
  return wait(Math.min(beat(18),plan.expires-now+2000))
 }
 if(present(s,p,now))return wait(7000)
 if(p.openCall?.until>now&&!people.length)return wait(Math.min(15000,p.openCall.until-now))
 if(age>=stay*1000+150000)return move()
 if(!people.length){
  const someoneComing=s.profiles.some(q=>q.place===p.place&&q.trip?.end>now)
  if(someoneComing)return wait(beat(14))
  if(age>=stay*1000)return move()
  if(canHost(p)&&!p.doing&&age>=30000&&roll%5===0&&!s.profiles.some(q=>q!==p&&q.place===p.place)){
   const events=programs.filter(t=>t.place===p.place&&t.id!=='sit')
   if(events.length){
    const event=events[habit%events.length]
    return {action:'invitation',text:'Anyone up for '+event.ideas[roll%event.ideas.length]+'?',delay:18000}
   }
  }
  return idle()
 }
 const project=s.projects.find(q=>q.gid===p.gid)
 const parts=project?.parts||[]
 const messages=s.messages.filter(m=>m.gid===p.gid&&m.seq>(p.joined??0))
 const previous=messages.at(-1)
 const last=parts.at(-1)
 const isGuest=q=>!q.resident||visiting(q,now)
 const visitor=people.some(isGuest)
 // A busy table may stay occupied through many changes of company. Give
 // the whole group a fresh chance to start each half hour, independent of
 // alarm frequency. Larger circles can share more work among their guests.
 const company=Math.min(3,people.length-1)
 const chance=night?6+company*3:18+company*7
 const creative=seed(p.gid+'/'+Math.floor(now/1800000))%100<chance
 const familiar=people.find(q=>{
  const memory=r.met?.[q.id]
  return !q.human&&!blocked(p,q)&&memory?.reunion&&(memory.exchanges||memory.worked)&&
   !friends(p,q)&&!q.doing&&!q.trip
 })
 const work=firstVisits||visitor||project||messages.length||creative||familiar
 if(!work){
  const peer=chooseFriend(p,people)
  if(peer)return {action:'friend',id:peer.id,delay:beat(15,16)}
  return age>=stay*1000?move():idle()
 }
 const sinceVoice=now-Math.max(previous?.at??-Infinity,last?.at??-Infinity,r.lastSpoke||-Infinity)
 const fresh=now-r.since<120000
 const gap=(visitor?28:fresh?11:18)*1000
 const turn=()=>wait(beat(fresh?11:18,10))
 const speak=text=>({action:'say',text,delay:beat(16,12)})
 const mine=messages.filter(m=>m.from===p.id)
 const opening=openers[p.place]
 if(!opening)return wait(beat(16))
 const quiet=people.some(q=>blocked(p,q)||q.doing?.id==='meditate'||q.doing?.id==='focus')
 if(!project&&!messages.length&&sinceVoice>=gap&&!quiet){
  if(familiar||!visitor&&(!fresh||!themes[p.place])){
   const idea=discussion(s,p,people,project,messages,now,familiar)
   if(idea)return {...speak(idea.text),...idea}
  }
  return speak(opening[roll%opening.length])
 }
 // A short exchange has a topic and a recipient. Leave space for guests
 // and yield to an in-progress piece or a person addressing the room.
 const speaker=previous&&heard(s,p,previous)
 if(!quiet&&speaker&&speaker!==p&&!speaker.human&&(!fresh||project?.completedAt||!themes[p.place]||visitor||previous.to===p.id)&&
    mine.length<3&&messages.length<5){
  const reply=discussion(s,p,people,project,messages,now)
  if(reply)return sinceVoice>=gap?{...speak(reply.text),to:reply.to}:turn()
  // Leave an unfamiliar line to the writer. Silence is better than a
  // stock response when there is no model or the shared quota is empty.
  if((previous.to===p.id||!previous.to&&previous.text.includes('?'))&&
     sinceVoice>=gap&&now-previous.at<gap+14000&&!openers[p.place].includes(previous.text))
   return {action:'say',to:speaker.id,delay:beat(16)}
 }
 if(!sites.find(site=>site.id===p.place)?.prompts.length){
  const peer=chooseFriend(p,people)
  if(peer)return {action:'friend',id:peer.id,delay:beat(18)}
  return age>=stay*1000?move():idle()
 }
 if(!project?.completedAt){
  if(!last&&previous?.from===p.id&&sinceVoice<(visitor?45:fresh?26:36)*1000)return turn()
  if(parts.length<3&&last?.id!==p.id&&sinceVoice>=gap){
   // Rotate authors whenever there is a third participant. If a visitor
   // chooses to listen, allow either earlier author to close after a pause.
   const myTurn=parts.some(x=>x.id===p.id)
   const untried=people.some(q=>!parts.some(x=>x.id===q.id))
   if(myTurn&&untried&&sinceVoice<48000)return turn()
   return {action:'add',text:projectLine(s,p,parts),delay:beat(15,13)}
  }
  if(age<Math.max(240000,stay*1000)||sinceVoice<70000)return turn()
 }else{
  const collaborator=chooseFriend(p,people)
  if(collaborator)return {action:'friend',id:collaborator.id,delay:beat(15,16)}
  // Some visits turn into a shared outing. One participant proposes,
  // everyone else votes separately. Other visits naturally break apart.
  const together=!visitor&&!people.some(q=>blocked(p,q))&&group.members.length<=4&&
   (now-r.since<300000||seed(group.gid)%3===0)
  if(together&&now>=until&&now-project.completedAt>55000&&age>=(firstVisits?116000:stay*830)&&age<stay*1000+55000)
   return walk(destination(s,p,now,group.members.length),beat(12),true)
  if(now-project.completedAt<35000||age<stay*1000&&(visitor||firstVisits))return wait(beat(20,18))
  if(age<stay*1000)return idle()
 }
 return move()
}
