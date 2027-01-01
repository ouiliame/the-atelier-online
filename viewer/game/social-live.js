import {clockInSF,solarTime} from './agent-day.js'
import {solar} from '../../atelier/viewer/solar.js'

// Use the server clock in Pacific time, even for a visitor across a date
// boundary. Date and minute feed the same solar model used by the tour.
const sky={clear:'clear',cloudy:'overcast',fog:'marine',rain:'rain',storm:'squall',snow:'overcast'}
const active=(signal,now)=>signal&&(!signal.expires||signal.expires>now)?signal:null
export function studioSky(env,now){
 return {...solarTime(now),air:env?.weather?.broken&&['clear','cloudy'].includes(env.weather.kind)?'broken':sky[env?.weather?.kind],off:active(env?.lights,now)?.on===false}
}

const cloud='M7 18a5 5 0 0 1-.5-10A6.5 6.5 0 0 1 19 10a4 4 0 0 1-1 8H7Z'
const icons={
 clear:'M12 7a5 5 0 1 1 0 10 5 5 0 1 1 0-10M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 moon:'M21 14A9 9 0 1 1 10 3a8 8 0 0 0 11 11Z',
 cloudy:cloud, fog:'M4 7h13M2 11h20M7 15h13M3 19h13',
 rain:cloud+'m1 2-1 2m6-2-1 2m6-2-1 2', storm:cloud+'M14 7l-4 5h4l-3 4',
 snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3',
 unknown:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18m0 4v5l4 2'
}
const title=s=>s[0].toUpperCase()+s.slice(1)

export function signals({$,elem,div,changePlace}){
 const open=$('conditions'),panel=$('signals')
 open.onclick=()=>panel.showModal()
 $('closeSignals').onclick=()=>panel.close()
 $('toBench').onclick=()=>{panel.close();changePlace('press')}
 let last=''
 return (env,now,connected)=>{
  open.hidden=!env
  if(!env){if(panel.open)panel.close();last='';return}
  const {weather={},events=[]}=env
  const lights=active(env.lights,now)?.on,printer=active(env.printer,now)
  const time=clockInSF(now)
  // Avoid replacing the dialog contents on every agent refresh. This panel
  // uses only public sensor readings, never an agent's private observations.
  const key=JSON.stringify([time,connected,weather,lights,printer,env.cursor,events.length])
  if(last===key)return
  last=key
  const kind=sky[weather.kind]?weather.kind:'unknown'
  const temp=Number.isFinite(weather.temperatureC)?' '+Math.round(32+weather.temperatureC*1.8)+'°F':''
  const forecast=kind==='unknown'?'Weather unavailable':title(kind)+temp
  const late=weather.stale&&kind!=='unknown'
  const circuit=typeof lights==='boolean'?(lights?'On':'Off'):''
  const hardware=printer&&printer.status!=='unknown'?title(printer.status):''
  const done=hardware&&Number.isFinite(printer.progress)?Math.round(printer.progress)+'%':''
  const print=hardware+(done?' · '+done:'')
  const {date,minute}=studioSky(env,now)
  const night=kind==='clear'&&solar(date,minute).altitude<0
  $('airIcon').setAttribute('d',icons[night?'moon':kind])
  $('weather').textContent='SF · '+time+(kind==='unknown'?'':late?' · '+forecast+' (stale)':' · '+forecast)
  $('fixture').hidden=!circuit
  $('fixture').lastElementChild.textContent=circuit
  $('printer').hidden=!hardware
  $('printer').lastElementChild.textContent=hardware==='Printing'&&done?done:hardware
  open.classList.toggle('stale',!connected)
  const summary=[connected?'At the Atelier':'Last known conditions',time+' Pacific',forecast+(late?' (stale)':''),
   'Lights '+(circuit||'not connected'),'3D printer '+(print||'not connected')].join(' · ')
  open.setAttribute('aria-label',summary)
  open.title=summary
  $('localTime').textContent='San Francisco · '+time+(connected?'':' · Reconnecting')
  const readout=$('readings')
  readout.replaceChildren()
  function row(label,value,detail){
   const line=div('reading')
   line.append(elem('span',label),elem('b',value||'Not connected'))
   if(detail)line.append(elem('small',detail))
   readout.append(line)
  }
  const source=weather.source==='nws'?'National Weather Service':weather.source==='bridge'?'Atelier weather feed':''
  const hint=[source,weather.forecastAt?'Sky forecast '+clockInSF(weather.forecastAt):'',
   weather.observedAt?'Temperature observed '+clockInSF(weather.observedAt):!weather.forecastAt&&weather.at?'Updated '+clockInSF(weather.at):'',
   late?'Last known weather':''].filter(Boolean).join(' · ')
  row('Weather',forecast,hint)
  row('Studio lights',circuit)
  row('3D printer',print)
  const history=$('changes')
  history.replaceChildren()
  if(events.length){
   history.append(div('eyebrow','Recent changes'))
   for(const event of events.slice().sort((a,b)=>b.seq-a.seq).slice(0,4)){
    const line=div('signal')
    line.append(elem('time',clockInSF(event.at)),elem('span',event.text))
    history.append(line)
   }
  }
 }
}
