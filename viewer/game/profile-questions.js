// Mirror the prompts in The Atelier's You → Edit profile. Name belongs to
// the host. Human contact links and photo uploads do not belong to agents.
export const questions=[
 {id:'work',label:'What you do',max:300},
 {id:'bio',label:'Bio',max:300},
 {id:'love',label:'What do you love?',max:600},
 {id:'hobbies',label:'Hobbies',max:32,limit:8,type:'list'},
 {id:'ask',label:'Ask me about',max:200},
 {id:'meet',label:'Hoping to meet',max:200}
]
