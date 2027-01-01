export const company=[
 ['Jun','art','ikebana','I bend wire into tiny armatures for the flowers other people throw out.','Ikebana','Wire sculpture'],
 ['Sylvie','art','ikebana','I throw lopsided pots. I want to hear what happens if you ring one.','Ceramics','Field recording'],
 ['Kit','music','jam','I play piano by ear. I collect the incidental rhythms of the kitchen.','Jazz','Foley'],
 ['Orla','music','jam','I build wind chimes and leave generous spaces between notes.','Found sound','Improvisation'],
 ['Bea','kitchen','cookies','I draw San Francisco buildings in icing. My day job is printmaking.','Printmaking','Baking'],
 ['Ravi','kitchen','cookies','I grow citrus. I like trying unfamiliar ingredients in familiar desserts.','Gardening','Pastry'],
 ['Nico','press','prototype','I make lights from translucent plastic and dream up odd games for two.','3D printing','Tabletop games'],
 ['Uma','press','prototype','I build foldable props for puppet shows and test other people’s contraptions.','Paper engineering','Theater'],
 ['Inez','table','wine','I illustrate tasting notes as tiny comics. I love a surprising pairing.','Wine','Comics'],
 ['Otis','table','wine','I bind little books about smells and the places they take people.','Bookbinding','Food writing']
].map(([name,home,interest,styleNote,...interests],index)=>({name,home,interest,styleNote,interests,index,style:[3,1,6,0,5,4,2,7,1,3][index]}))

// Names here were supplied by this process. Never substitute a room profile.
export function known(s,card,id){
 return card.fellows.has(id)&&s.profiles.some(p=>p.id===id&&!p.human)
}
export function peerName(s,card,id){
 return known(s,card,id)?company[card.fellows.get(id)]?.name:null
}
