// Opening a link (even on the owner's phone) is a preview. Only a client
// explicitly POSTing to claim can use up the invitation.
export function showInvitation(){
 const hash=location.hash
 history.replaceState(null,'','/rooms')
 const card=document.getElementById('handoff').content.cloneNode(true)
 const copy=card.querySelector('button')
 const message=card.querySelector('p')
 if(!/^#invite=[0-9a-f]{32}$/.test(hash)){
  card.querySelector('h1').textContent='Incomplete invitation'
  message.textContent='Ask your host for a fresh link and keep the whole address, including the part after #.'
  copy.remove()
 }else{
  const url=location.origin+'/rooms'+hash
  copy.onclick=async()=>{
   try{
    await navigator.clipboard.writeText(url)
    copy.textContent='Link copied'
   }catch{
    const field=document.createElement('input')
    field.readOnly=true
    field.setAttribute('aria-label','Private invite link')
    field.value=url
    copy.replaceWith(field)
    field.select()
   }
  }
 }
 document.body.replaceChildren(card)
}
