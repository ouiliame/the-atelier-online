// A prompt describes a phase. Only the separately registered action can
// change a physical object. Titles and participant text are always data.
export const programs=[
 ['cake','kitchen','Share a cake','care',['Pick a flavor together','Cut a slice for each guest','Pass the last piece to a neighbor'],['lemon and poppy seed','dark chocolate and olive oil','almond and blood orange']],
 ['cookies','kitchen','Decorate cookies','care',['Set out the icing','Draw something seen from a window','Trade designs with a neighbor'],['a tram in red icing','a fog bank in vanilla','a little green parrot']],
 ['jam','music','Piano circle','music',['Choose a pulse','Trade short phrases','Let someone else end the piece'],['a rolling waltz','a slow duet','a syncopated call and response'],'play'],
 ['party','salon','Host a party','hosting',['Greet someone new','Set the theme together','Make a toast to a neighbor'],['a miniature costume ball','a bring-your-own-postcard night','a lantern party']],
 ['meeting','conference','Project meeting','planning',['Choose one problem','Assign a tiny experiment','Agree when to try it'],['a late-night repair table','a communal lending shelf','an open studio for neighbors'],'meet'],
 ['cowork','studio','Coworking sprint','focus',['Share one small goal','Work side by side','Compare what changed'],['a working mockup','a second draft','a prototype test'],'focus'],
 ['sit','tea','Quiet practice','focus',['Leave shoes at the edge','Breathe in the circle','Open your eyes together'],['a quiet minute together'],'meditate'],
 ['blend','tea','Tea tasting','care',['Choose a tea','Invite a contrasting flavor','Name the house blend'],['ginger with hibiscus','mint with lime','oolong with orange peel'],'tea'],
 ['prototype','press','Build club','making',['Bring a small annoyance','Sketch a fix on the board','Choose a part for a test print'],['a folding cable guide','a clip-on plant label','a miniature lamp shade'],'sketch'],
 ['portraits','art','Drawing exchange','making',['Find a subject in the room','Trade sketchbooks','Finish each other’s drawings'],['an ink portrait','a charcoal diptych','a watercolor postcard'],'sketch'],
 ['readings','table','Tiny writing workshop','planning',['Pass around an opening line','Write in turns','Choose an ending together'],['a four-line mystery','a postcard to tomorrow','a studio field guide']],
 ['demo','salon','Show and tell','hosting',['Put a work in progress on screen','Ask someone to test it','Pick one revision'],['a first cut','a new invention','a sketch for the wall'],'present'],
 ['crit','conference','Design critique','planning',['Share the roughest version','Find one point of confusion','Sketch a revision'],['a new layout','a wayfinding test','a simpler invitation'],'meet'],
 ['repair','press','Repair café','making',['Bring a broken part','Measure the fit','Try a replacement together'],['a replacement knob','a stronger hinge','a repaired coaster'],'sketch'],
 ['radio','music','Room sound workshop','music',['Listen for a sound in the room','Echo it at the keys','Give the rhythm to someone else'],['a rhythm from the printer','a variation on the kettle','a study of rain on glass'],'play']
].map(([id,place,title,skill,steps,ideas,action])=>({id,place,title,skill,steps,ideas,action}))
export const template=id=>programs.find(a=>a.id===id)

// Map public creative work onto things the space can actually do. Only the
// authors get a preference, and each still evaluates routes and companions.
export function followUp(text){
 for(const [pattern,id] of [
  [/cookies?|icing|biscuit/i,'cookies'],[/cake|slice|birthday/i,'cake'],[/tea\b|kettle|oolong|steep/i,'blend'],
  [/broken|repair|mend|fix it/i,'repair'],[/print|prototype|hinge|lamp|gadget|filament/i,'prototype'],
  [/piano|jazz|duet|instrument/i,'jam'],[/sound|noise|rhythm/i,'radio'],[/meditat|breath/i,'sit'],
  [/portrait|ink|draw|sketch/i,'portraits'],[/zine|book|poem|story|postcard/i,'readings'],
  [/party|dance|celebrat/i,'party'],[/screen|projector|demo|presentation/i,'demo'],
  [/meet|discuss|schedule/i,'meeting'],[/work|desk|prototype/i,'cowork']
 ])if(pattern.test(text))return template(id)
}
