// The journal's copperplates. A little vocabulary of stamped leaves, florets,
// stipple and burin cuts keeps all the vignettes in the same hand. Coordinates
// are local to the stamp. Nothing from a participant is interpolated into SVG.
const ink='#32172a',blue='#302842',wine='#73243b',rust='#a55732',brass='#ad7132'
const gold='#ebba61',light='#fff1c8',paper='#fff7dc',moss='#394945'
const n=x=>Math.round(x*100)/100
const row=(count,f)=>Array.from({length:count},(_,i)=>f(i)).join('')
const layer=(at,body,attr='')=>'<g transform="'+at+'" '+attr+'>'+body+'</g>'
const path=(d,fill,stroke='none',w=.65,more='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" '+more+'/>'
const line=(d,stroke=ink,w=.7,more='')=>path(d,'none',stroke,w,more)
const oval=(x,y,rx,ry,fill,stroke='none',w=.65)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>'
const dot=(x,y,r,fill,stroke,w)=>oval(x,y,r,r,fill,stroke,w)
const stamp=(id,x,y,rotation=0,scale=1)=>'<use href="#@'+id+'" transform="translate('+x+' '+y+') rotate('+rotation+') scale('+scale+')"/>'
let mirror=0
function pair(body){
 const id='reflection'+(++mirror)
 return '<g id="@'+id+'">'+body+'</g><use href="#@'+id+'" transform="scale(-1 1)"/>'
}
function rays(count,inner,outer,flare=0){
 return row(count,i=>{
  const a=i*Math.PI*2/count
  const point=(d,offset=0)=>n(Math.sin(a)*d+Math.cos(a)*offset)+' '+n(-Math.cos(a)*d+Math.sin(a)*offset)
  return 'M'+point(outer,-flare)+'L'+point(inner)+(flare?'L'+point(outer,flare)+'Z':'')
 })
}
const turn=(count,body,step=360/count,first=0)=>row(count,i=>layer('rotate('+n(first+step*i)+')',typeof body==='function'?body(i):body))
const paint=id=>'url(#@'+id+')'
const gilt=paint('gilt'),shadow=paint('night'),shell=paint('shell'),red=paint('ruby')
const etch=paint('cuts'),shade=paint('lines')
const grad=(id,stops,radial=false)=>{
 const tag=radial?'radialGradient':'linearGradient'
 return '<'+tag+' id="@'+id+'" '+(radial?'':'x2="28%" y2="100%"')+'>'+
  stops.map(([at,c,o=1])=>'<stop offset="'+at+'" stop-color="'+c+'" stop-opacity="'+o+'"/>').join('')+'</'+tag+'>'
}
const washes=grad('night',[[0,'#53445c'],[.55,blue],[1,ink]])+
 grad('ruby',[[0,'#cc7044'],[.5,wine],[1,ink]])+
 grad('shell',[[0,paper],[.4,light],[.73,'#f3cc8b'],[1,'#ab5e38']])+
 grad('gilt',[[0,'#915326'],[.22,'#f5ca72'],[.35,'#fff0aa'],[.56,'#d19542'],[.82,'#98562b'],[1,gold]])+
 grad('haze',[[0,'#fffcd5'],[.28,'#ffedaa',.94],[.57,'#efb356',.62],[.86,'#d07839',.15],[1,'#b46941',0]],true)+
 grad('sun',[[0,'#fffcca'],[.56,'#ffe599'],[.91,'#eca74d'],[1,'#d88639']],true)+
 '<pattern id="@cuts" patternUnits="userSpaceOnUse" width="2.1" height="2.1" patternTransform="rotate(32)"><path d="M.5 0V2.1" stroke="'+ink+'" stroke-opacity=".6" stroke-width=".33"/></pattern>'+
 '<pattern id="@lines" width="3" height="2" patternUnits="userSpaceOnUse"><path d="M0 .4H3" stroke="'+rust+'" stroke-opacity=".7" stroke-width=".44"/></pattern>'

function leaf(fill){
 return path('M0 0C-9-5-8-19-3-26Q-2-22 1-21C6-15 9-6 0 0Z',fill,ink,.55)+
  line('M0 1Q-2-14-3-24M-.4-3Q4-8 4-13M-1-7Q-5-12-5-18M-1-10Q1-14 1-18M-1.7-14L-4-19',fill===shell?rust:gold,.44)+
  line('M-1-2Q-7-10-6-16M0-6Q3-11 3-15M-2-11Q-4-15-4-19',fill===shell?brass:light,.27)
}
const stamps='<g id="@leaf">'+leaf(moss)+'</g><g id="@curl">'+leaf(shell)+'</g><g id="@wine">'+leaf(red)+'</g>'+
 '<g id="@petal">'+path('M0 0Q-5-4-4-10Q-2-9 0-12Q2-10 4-10Q5-4 0 0',shell,ink,.47)+
  line('M0-1V-8M0-1Q-3-5-3-8M.4-1L2-7',rust,.34)+'</g>'+
 '<g id="@bloom">'+turn(7,stamp('petal',0,0))+dot(0,0,3.7,wine,ink)+
  turn(9,dot(0,-2.45,.5,gold))+dot(0,0,1.6,gilt,ink,.4)+'</g>'+
 '<g id="@bud">'+path('M0 0Q-6-2-5-12L-2-10L0-15L2-10L5-12Q6-2 0 0',red,ink)+
  path('M0 0Q-1-5-6-7Q-3-7 0-3Q2-7 6-8Q2-4 0 0',moss,ink,.5)+
  line('M0-4V-10M-1-5L-3-9M1-5L3-9',gold,.5)+'</g>'+
 '<g id="@star">'+line('M-6-6L6 6M-6 6L6-6',brass,.6)+
  path('M0-12Q.7-.8 8 0Q.7.8 0 12Q-.7.8-8 0Q-.7-.8 0-12',gilt,ink,.37)+dot(0,0,1.4,paper)+'</g>'+
 '<g id="@joint">'+dot(0,0,2.4,gilt,ink,.63)+dot(0,0,1.18,ink)+dot(-.32,-.3,.62,light)+'</g>'

// The stems continue under the subjects, then unwind into the margin.
const branch=path('M146 130C94 128 61 117 29 80C70 118 110 125 146 130',gilt,ink,.65)+
 line('M84 118Q42 103 22 101C2 99 5 81 16 83C25 85 22 95 17 93Q14 92 16 89M74 114C46 91 56 55 32 51C13 48 11 69 23 72C38 75 38 60 29 60Q24 60 25 65',ink,.81)+
 line('M107 124Q73 111 65 76C61 51 67 37 46 29Q30 22 23 33M89 119Q71 105 74 88Q77 76 87 81Q94 86 88 92M97 121C68 120 48 118 32 130M57 103C19 82 42 45 24 37',brass,.8)+
 line('M19 80C8 64 6 49 18 43M59 91C54 64 40 45 37 28M63 67Q58 48 80 39M65 57Q66 46 62 36M95 119Q86 108 88 99M61 106Q81 122 105 120',rust,.48)+
 stamp('leaf',50,88,-29,1.14)+stamp('curl',52,92,17,.92)+stamp('leaf',45,96,-60,1.08)+
 stamp('wine',41,92,-33,.85)+stamp('leaf',55,104,-85,.97)+stamp('curl',65,112,-78,.84)+
 stamp('leaf',78,118,-99,1.11)+stamp('leaf',81,114,-24,.88)+stamp('wine',90,121,-46,.78)+
 stamp('curl',44,114,-121,.64)+stamp('leaf',52,78,-18,.82)+stamp('leaf',62,73,-39,.83)+
 stamp('wine',65,78,40,.9)+stamp('curl',47,57,-21,.7)+stamp('bud',35,39,-36,.91)+
 stamp('leaf',41,49,-38,.58)+stamp('leaf',39,43,18,.69)+stamp('bud',67,53,39,.68)+
 stamp('bloom',52,98,-6,.95)+stamp('bloom',68,80,-9,.69)+stamp('bloom',92,117,9,.73)+
 stamp('bud',87,103,21,.6)+stamp('leaf',19,77,-6,.56)+stamp('curl',24,81,40,.49)+
 line('M11 75C0 55 17 28 32 41M74 117C42 121 26 117 11 109Q8 107 6 108M44 108C35 109 30 114 22 111',ink,.42)+
 [ [16,90],[25,65],[7,108],[32,130],[20,43],[18,34],[64,35],[24,109],[80,39],[88,91],[19,80] ].map(([x,y])=>dot(x,y,1.45,gold,ink,.51)).join('')

const sky=oval(160,74,157,72,paint('haze'))+
 layer('translate(160 73)',pair(line('M-100-11Q-81-47-46-52M-94 3Q-107-1-97-10Q-86-20-83-35Q-80-49-64-47Q-50-45-44-57Q-38-65-24-62',brass,.52)+
 line('M-112-30Q-99-16-86-37Q-79-50-69-52M-143-27Q-107-63-79-47M-135-30Q-102-56-87-44',rust,.39)+
 dot(-83,-35,1.4,brass)+dot(-70,-52,1.3,gold,brass,.5)+stamp('star',-99,-32,7,.86)))+
 layer('translate(160 71)',line(rays(60,55.5,60)+rays(20,60,65),brass,.48)+
  dot(0,0,60,'none',brass,.64)+dot(0,0,55.5,paint('sun'),rust,.75)+
  dot(0,0,53.5,'none',light,.75)+dot(0,0,51.5,'none',rust,.4)+
  path(rays(52,32,51,.56),light)+path(rays(26,20,51,.51),rust,'none',0,'opacity=".62"'))+
 layer('translate(160 0)',pair(path('M-53 84C-65 75-77 70-90 74C-72 73-68 64-60 65C-77 64-84 69-93 65C-80 68-75 55-62 55C-51 54-47 63-38 59L-26 75Z',shade)+
  line('M-44 64Q-53 54-64 56C-75 57-73 68-91 65M-38 75Q-58 59-70 66Q-80 72-85 70M-74 75Q-60 69-51 78M-68 82Q-59 77-50 82',rust,.55)+
  line('M-91 51L-85 56L-75 44L-69 49L-65 37',brass,.42)+
  [[-91,51],[-85,56],[-75,44],[-69,49],[-65,37]].map(([x,y])=>dot(x,y,.94,brass)).join('')+
  stamp('star',-78,85,-10,.46)+stamp('star',-53,59,0,.47)+stamp('star',-73,24,0,.43)+stamp('star',-104,61,16,.39)))+
 path('M96 27A14 14 0 1 0 105 50A15 15 0 0 1 96 27Z',gilt,rust,.52)+
 line('M89 30Q78 42 94 52',light,.45)+stamp('star',99,39,0,.54)+stamp('star',228,36,0,1)+
 stamp('star',235,50,8,.49)+stamp('star',221,24,0,.35)

const border='<g id="@spray">'+branch+'</g><use href="#@spray" transform="translate(320 0) scale(-1 1)"/>'+
 layer('translate(160 0)',pair(line('M0 134C-28 145-60 115-95 130Q-111 138-116 130Q-117 123-109 125M0 138C-16 144-47 124-70 127',ink,.84)+
  path('M-8 137Q-38 124-58 128Q-40 122-8 137Z',gilt,brass,.46)+
  line('M-33 139Q-53 132-67 135Q-77 137-80 131M-50 131Q-59 127-61 133',rust,.55)+
  dot(-109,125,1,ink)+dot(-32,139,1,brass)+stamp('leaf',-72,127,-108,.72)+stamp('bud',-4,134,-76,.72)))+
 stamp('bloom',160,132,0,.83)

// Folded paper. Alternating triangular lights meet at the wing root, with
// the painted ocelli crossing the folds.
function eye(x,y,rot,z){
 return layer('translate('+x+' '+y+') rotate('+rot+') scale('+z+')',
  oval(0,0,9,7.6,ink,light,.75)+oval(.2,0,7.8,6.4,gilt)+oval(0,0,6.2,5.6,wine)+
  oval(-.3,0,5.4,4.6,blue,gold,.5)+oval(-1,0,3.1,2.7,ink)+dot(-1.6,-1.4,1.45,paper)+
  line('M4-.6Q4 4-2 3.6',gold,.54))
}
const hind='M2 4Q13-5 32-2Q50 16 33 25Q27 24 24 29Q19 27 16 30Q5 22 2 4Z'
const fore='M2 3C12-19 32-34 61-31Q60-24 56-20Q57-15 50-11Q51-6 44-5Q43 0 36 2Q35 6 27 6Q21 13 2 3Z'
const wing=path(hind,red,ink,1)+
 path('M2 5L31 1Q45 15 31 21Q26 20 23 25Q19 24 17 27Q8 19 2 5',shell,ink)+
 path('M3 5L38 11L36 15ZM3 5L30 21L24 24ZM3 5L19 25L15 25Z',rust,'none',0,'opacity=".42"')+
 line('M3 6L34 17M4 6L22 26M4 6L14 23',ink,.53)+
 eye(25,16,38,.69)+
 path(fore,shadow,ink,1.18)+
 path('M3 3Q18-28 58-29Q54-24 52-19Q46-16 45-11Q39-9 39-6Q33-6 32-2Q28-3 24 2Q16 1 13 5Z',shell,rust,.75)+
 path('M4 3L27-21L34-24ZM4 3L56-28L52-22ZM4 3L50-18L45-12ZM4 3L39-7L36-5ZM4 3L31-2L26 0Z',brass,'none',0,'opacity=".47"')+
 line('M4 3L53-28M4 3L48-16M4 3L34-5M5 4L26 1M3 2L24-20',rust,.57)+
 line('M5 2Q18-23 56-28M4 3L51-21M5 4L42-9',paper,.93)+
 path('M6 2Q14-17 30-22Q19-16 14-6L7 3Z',etch)+
 line('M9 5C23 9 26-4 38-3Q48-8 55-21M58-28L55-23',gold,.71)+
 [[13,6],[19,6],[26,3],[34,-1],[42,-6],[48,-12],[54,-20]].map(([x,y])=>dot(x,y,1.12,light)).join('')+
 eye(34,-13,-29,1.05)+
 line('M24-12Q24-19 34-23Q42-25 45-20M29-5Q39-4 43-13',ink,.79)
const moth=layer('translate(160 39) scale(1 .93)',pair(wing)+
 pair(line('M1-7Q3-16 10-22Q15-27 19-21Q21-17 16-17Q13-18 16-20',ink,1)+
  path('M3-10Q4-18 11-22L9-19L11-20L7-16Q6-12 3-10',red,ink,.48))+
 path('M0-8Q9-2 3 19L0 24L-3 19Q-8-2 0-8',shadow,ink)+
 row(6,i=>line('M-3 '+(4+i*2.6)+'q3 2 6 0',gold,.6))+
 path('M-3-8Q-8-5-5 4L-3 3L0 8L3 3L6 5Q8-5 3-8Z',shell,ink,.75)+
 line('M-4-4L-3 1M-2-3L0 4M1-4L2 2M3-4L5 0',rust,.62)+oval(0,-8,3.8,4.6,ink)+dot(-2,-9,.9,light)+dot(2,-9,.9,light))

const body='M127 99Q131 87 145 87C159 87 164 92 176 83L182 96Q177 106 165 106C151 103 150 114 135 113Q124 111 127 99'
const rabbit=
 line('M141 102L126 133M174 96L183 130',rust,1.2)+line('M141 102L126 133M174 96L183 130',light,.34)+
 path('M138 101Q122 109 120 116L104 120Q100 121 102 123Q106 125 126 121L142 110ZM175 98L194 105L205 114Q211 116 209 112L199 101L180 93Z',blue,ink,.93)+
 path('M133 99Q127 89 118 94L121 95Q116 98 119 102L121 101Q124 108 132 104Z',light,ink,1.2)+
 path('M121 96Q125 101 130 98L128 104Q120 105 121 96',etch,rust,.36)+
 path(body,shadow,ink,1.2)+path('M130 97C150 95 157 102 175 91L174 101Q166 106 151 105Q125 120 130 97',etch)+
 path('M145 98Q150 105 142 110L123 115L110 113Q93 114 92 111Q91 108 100 108L119 107L130 103Q127 95 136 92Q141 90 145 98Z',shadow,ink,.98)+
 path('M168 98Q165 106 185 103L198 100Q208 101 214 100C216 94 207 94 200 94L181 95L175 90Z',shadow,ink,1.1)+
 path('M176 87Q166 82 157 82C148 81 143 76 140 72Q156 72 174 82Q161 73 152 63Q166 63 183 79Z',shadow,ink,1)+
 path('M177 83Q168 77 156 66Q168 67 178 81M171 82Q157 74 144 74Q150 80 171 82',red,brass,.5)+
 path('M174 93C172 82 182 72 193 78L199 81Q207 81 204 84Q203 89 197 89Q195 92 188 92L180 99Z',shadow,ink,1)+
 line('M129 97Q133 88 145 89Q154 89 157 92M146 109Q149 105 145 99M183 81Q188 76 194 80M185 87Q188 91 194 90M121 109L100 110M133 96Q137 92 141 94M195 96L210 96',gold,.59)+
 line('M122 112L116 109M125 112L120 108M150 93L147 91M155 94L152 92M160 95L156 92M168 93L161 93M171 90L166 91M153 102L150 100M156 100L152 98M185 83L182 84M188 95L193 95',light,.44)+
 oval(192,82.3,2.7,1.9,gold)+dot(192.5,82.2,1.5,ink)+dot(193,81.5,.62,paper)+
 path('M201 81.4L204 81Q207 82 204 84Z',red,ink,.48)+
 line('M199 85L212 82M199 86L212 87M199 87L209 90',ink,.42)+
 stamp('joint',140,102)+stamp('joint',174,98)+
 path('M172 86Q174 95 184 96L182 99Q173 96 170 88Z',wine,brass,.64)+
 path('M171 88Q156 83 155 78L159 84L148 83Q158 88 171 89',red,ink,.47)

const theatre=line('M160 0V31',brass,.6)+stamp('joint',160,8,0,.84)+moth+
 line('M121 101Q109 90 97 94Q90 96 93 101Q95 104 99 100M114 98Q104 94 101 98M152 114Q159 112 166 114M189 118Q206 115 219 104',brass,.55)+
 oval(157,124,52,3.2,shade)+layer('translate(3 2)',rabbit)+stamp('star',115,82,12,.78)+stamp('star',212,68,-8,.86)

// Two swallows carry the bow of one key. The two coats are painted
// separately to leave the birds recognizable even at the smaller size.
function swallow(coat){
 return path('M114 78Q96 100 86 103Q100 103 108 99Q99 111 99 120Q118 106 129 83',shadow,ink,1)+
  path('M108 87Q114 36 139 44Q146 45 150 55L146 63C158 87 132 101 108 87',coat,ink,1.1)+
  path('M114 86Q141 85 132 65L147 62Q155 87 130 92L120 91',shell,ink,.48)+
  path('M113 88Q137 91 145 76Q146 84 131 91L120 91',etch)+
  path('M147 52L156 58L147 59Z',gilt,ink,.71)+
  path('M124 50Q132 37 145 46Q153 53 145 56L141 62Q134 61 131 55L124 58Z',shadow,ink,.65)+
  line('M130 50Q136 44 146 51M130 55L139 60M137 64Q148 68 149 63',gold,.81)+
  dot(141,52.6,2.1,ink,gold,.91)+dot(141.2,52,.73,paper)+
  path('M121 52Q111 44 106 34Q108 49 100 47Q103 57 98 55Q102 65 98 64Q102 73 106 73Q113 86 133 77Q141 65 121 52',coat,ink,1.1)+
  path('M107 44Q111 62 137 71Q134 76 131 77Q128 71 120 72Q109 67 103 54L108 58Z',gilt,ink,.48)+
  line('M109 47Q112 59 129 67M104 55L107 64L108 61L116 69M105 67Q110 75 121 76M93 102L111 92M103 114L118 94',gold,.65)+
  line('M109 45Q114 59 128 65M114 56L118 59M104 60L112 67L120 71M121 57Q127 60 129 64M124 81L132 80',light,.57)+
  row(4,i=>dot(115+i*4,73+i*.58,.95,light))+
  line('M129 91L127 100M136 90L134 99M125 101L130 99L133 101M130 100L135 98L139 101',ink,1)
}
const friends=layer('translate(160 0)',pair(path('M-6 106Q-48 88-78 109Q-46 91-13 110Z',gilt,ink,.66)+
 stamp('leaf',-55,103,-113,.68)+stamp('bloom',-44,104,-6,.59)+stamp('bud',-22,108,-35,.6)))+
 swallow(shadow)+layer('translate(320 0) scale(-1 1)',swallow(red))+
 line('M155 58Q160 63 165 58M154 58Q163 63 160 70M166 58Q156 63 160 70',rust,1.2)+
 layer('translate(160 0)',pair(line('M0 68C-2 59-14 58-9 65Q-6 69 0 68C-4 68-7 72-6 76',wine,1.33))+
  dot(0,68,2.6,gilt,ink)+
  path('M-2 87V116H2V112H6V116H10V105H2V87Z',gilt,ink,.94)+
  dot(0,81,10.2,gilt,ink,.95)+dot(0,81,7.1,ink,brass)+
  path('M0 76Q-2 81-6 81Q-1 82 0 87Q1 82 6 81Q2 80 0 76',shell)+
  line('M-4 93H4M-4 95H4',ink,1.55)+line('M-3 93H3M-3 95H3',gold,.52))+
 path('M160 51C152 43 142 41 146 31Q153 22 160 33Q167 22 174 31C178 41 168 43 160 51',red,ink,1)+
 line('M148 35Q151 27 158 34M170 31Q176 34 169 40',gold,.92)+stamp('star',160,39,0,.64)+stamp('star',130,30,12,.58)+stamp('star',190,30,-12,.58)

const pages=path('M0 82Q18 67 61 70L67 112Q33 107 6 120H0Z',red,ink,1.4)+
 path('M0 80Q14 65 59 69L65 108Q33 103 0 116Z',shell,ink,.88)+
 path('M0 88Q25 70 61 79L64 108Q33 103 0 116Z',shade)+
 path('M0 76Q13 61 48 55L58 99Q28 100 0 112Z',shell,ink,.86)+
 path('M0 76C16 56 38 72 51 61L61 102C34 97 11 103 0 112Z',paper,ink,.83)+
 path('M0 76L4 70L3 105Q35 92 61 99L61 102Q22 98 0 112',shell)+
 path('M0 76Q11 68 26 68L7 71L3 104L9 101L0 110',etch)+
 row(7,i=>line('M6 '+(76+i*4)+'Q17 '+(69+i*4)+' 31 '+(70+i*4)+'T'+(49+i*.86)+' '+(68+i*4),i===0?wine:rust,i===0?.99:.43))+
 line('M8 106Q31 96 56 98M5 112Q21 103 56 104M24 107Q45 103 63 106',ink,.43)
const feather=path('M163 99Q171 56 180 41C193 22 211 16 222 11Q217 17 220 26L213 31L219 29Q219 37 208 45L213 45Q207 55 193 60L200 60Q187 66 177 68C171 76 167 89 163 99Z',shadow,ink,.88)+
 path('M172 64Q179 28 216 16Q189 32 172 64Z',red,ink,.63)+
 path('M160 104C169 68 196 32 218 15Q188 43 164 102L160 105Z',gilt,ink,.47)+
 row(11,i=>line('M'+(178+i*3)+' '+(63-i*3.88)+'q'+n(9+i*.27)+' -2 13 -7',i%3===0?light:gold,.57))+
 line('M178 50L185 39M183 42L191 33M190 35L205 25M200 29L211 21',gold,.71)+
 line('M164 105Q166 109 180 104Q197 97 204 101Q211 102 208 105Q205 107 205 104',ink,.64)
const writing=layer('translate(160 0)',pair(pages)+line('M0 76V115',rust,1.18)+
 path('M-9 106L-11 129L-18 122L-23 126L-18 104Z',red,ink,.63))+
 stamp('star',145,31,0,.67)+stamp('star',125,44,0,.46)+stamp('star',165,48,0,.94)+
 feather+
 layer('translate(108 90)',path('M-8 3H8L9 13L15 16L17 29L13 33H-13L-17 29L-15 16L-9 13Z',shadow,ink,1.06)+
 path('M-10 1H10V6H-10ZM-15 16L-11 12H11L15 16ZM-16 29H16L13 32H-13Z',gilt,ink,.74)+
 oval(0,1,10.3,2.6,gilt,ink,.75)+oval(0,1,7.6,1.66,ink)+
 line('M-11 18L-12 27M11 18L12 27',gold,1.12)+stamp('star',0,22.6,0,.57))
function wheel(x,y,size,spin){
 return layer('translate('+x+' '+y+') rotate('+spin+') scale('+size+')',
  dot(0,0,24,shadow,ink,1.38)+
  turn(12,path('M-4-20L-3-27H3L4-20Z',gilt,ink,.75))+
  dot(0,0,21,gilt,ink,.84)+dot(0,0,17,paper,ink,.9)+
  turn(6,path('M-1-4L-2-17H2L1-4',gilt,ink,.87))+
  dot(0,0,7.4,red,ink)+stamp('joint',0,0,0,1.87))
}
const making=wheel(111,80,.91,7)+wheel(210,68,.89,-9)+wheel(190,99,.65,8)+
 oval(160,116,57,7,shade,brass,.73)+
 layer('translate(160 0)',pair(
  path('M-36 76L-8 76V81L-36 81Z',gilt,ink,.86)+
  path('M-4 28L-41 104L-48 119L-35 106L3 30Z',shadow,ink,1.14)+
  path('M-3 35L-36 101L-37 98L-6 29Z',gilt,ink,.46)+
  path('M-44 98L-31 103L-33 109L-46 104Z',gilt,ink,.66)+
  stamp('joint',-28,78,0,1.48))+
  path('M-4 15V32H4V15Z',gilt,ink)+oval(0,14,4,2,gilt,ink)+
  dot(0,30,11.8,shadow,ink,1.15)+dot(0,30,9,gilt,ink)+dot(0,30,6.42,wine,ink)+stamp('star',0,30,0,.54)+
  path('M-11 76H11V81H-11Z',gilt,ink,.86)+
  path('M0 54L12 68L12 105L0 116L-12 105L-12 68Z',shadow,ink,1.02)+
  path('M0 56L10 69L2 72L-11 68Z',shell,ink,.65)+
  path('M-11 69L1 73L2 109L-10 103Z',red,wine,.74)+
  line('M0 60L1 110L11 105M2 73L10 69M-9 72V98M-10 104L0 110',gold,.73)+stamp('star',-4,85,0,.51))+
 stamp('star',118,41,-9,.81)+stamp('star',195,112,12,.64)+stamp('star',204,34,0,.6)

const cup=path('M-10-16C-24-28-25-6-13-7Q-5-8-11-14C-18-8-23-20-11-16',gilt,ink,.84)+
 oval(0,0,20,3.6,gilt,ink,.77)+path('M-15-17Q-15-3-4-2H4Q15-3 15-17Z',shell,ink,1)+
 path('M-14-14Q-11-6 0-7Q10-6 14-14L12-10Q9-4 0-4Q-10-4-14-14',red,ink,.43)+
 oval(0,-17,15,3.2,gilt,ink,.72)+oval(0,-17,12.5,2,wine)+stamp('bloom',0,-8,0,.36)
const tea=path('M127 72C112 79 108 47 89 60Q97 58 101 72Q108 93 128 94',shell,ink,1.1)+
 line('M93 59C106 55 103 79 122 79M100 67Q106 83 125 88',rust,.84)+
 path('M193 71C218 41 237 86 194 99L190 93C222 81 215 58 195 78Z',gilt,ink,1.25)+
 line('M198 70C220 51 230 84 193 96',light,.95)+
 layer('translate(160 0)',pair(
 line('M-11 44Q-1 39-11 34C-35 23-19 11-12 19Q-7 24-14 25Q-18 23-15 21M-22 49Q-20 43-29 41C-41 37-37 29-34 31',rust,.72)+
 line('M-23 27Q-23 33-14 38M-32 44Q-26 46-28 53',light,.95)+
 path('M-1 43Q-16 42-27 57C-52 67-39 98-21 103Q-13 106-19 111L-22 115H0Z',shell,ink,1.02)+
 path('M0 63Q-23 61-33 60Q-43 72-38 81Q-34 94-18 100L0 102Z',red,ink,.83)+
 path('M0 62Q-17 60-30 58L-27 53Q-12 56 0 56ZM0 101Q-11 101-20 100L-16 105Q-8 107 0 107Z',gilt,ink,.74)+
 path('M0 116H-24L-19 110L0 111Z',gilt,ink,.83)+
 line('M-19 54Q-17 47-8 44M-27 54Q-20 45-11 44M-14 56Q-14 50-5 44M-33 67Q-42 80-24 93',light,.92)+
 line('M-23 66C-35 71-29 84-22 80Q-18 76-23 74Q-26 74-25 77M-20 94Q-16 88-28 87Q-20 86-18 81Q-17 88-9 96',gold,.73)+
 dot(-16,71,1.8,gilt,ink,.52)+dot(-27,67,1,gold))+
 line('M0 46V55',light,1.9)+dot(0,57,1.92,gilt,ink,.49)+oval(0,113,21,1.9,gilt,ink,.77)+oval(0,44,8,2,gilt,ink)+stamp('joint',0,39,0,1.95)+
 oval(0,81,16,19,gilt,ink,.9)+oval(0,81,14,17,shadow,ink,.8)+stamp('bloom',0,81,0,1.1))+
 layer('translate(109 119)',cup)+layer('translate(211 119) scale(-1 1)',cup)+
 stamp('star',160,24,0,.8)+stamp('star',112,48,0,.58)+stamp('star',202,45,0,.5)

const lyre=layer('translate(160 0)',
 row(9,i=>line('M'+(i-4)*5+' 49V104',ink,.87))+
 pair(path('M0 111Q-50 107-39 65C-35 49-59 43-39 26Q-27 19-22 34Q-21 44-30 43Q-36 40-31 36Q-45 40-28 61Q-19 76-24 85Q-20 95 0 95Z',red,ink,1.15)+
 line('M1 106Q-40 102-33 74Q-30 62-43 44Q-48 27-32 28Q-26 28-26 35',gold,1.26)+
 line('M-19 98Q-34 92-30 80Q-27 72-32 63',light,.78)+
 path('M-37 44H0V51H-33Z',gilt,ink,.97)+stamp('bloom',-33,36,0,.68)+
 stamp('leaf',-37,87,-13,.7)+stamp('star',-29,61,0,.54))+
 path('M-21 117H21L11 107H-11Z',gilt,ink,.93)+
 row(9,i=>stamp('joint',(i-4)*5,47,0,.69))+
 stamp('bloom',0,103,0,.91)+stamp('star',0,29,0,1.12)+
 stamp('star',-50,88,7,.52)+stamp('star',49,60,6,.68))

function motif({kind,ref,skill}){
 if(ref==='theatre'||['tested','performed','adopted'].includes(kind))return theatre
 if(['friendship','exchange','reunion','return','gifted','helped','learned'].includes(kind))return friends
 if(skill==='music'||['jam','tune','chime','radio'].includes(ref))return lyre
 if(skill==='care'||['hosted','session','club'].includes(kind)||['recipe','tea','coffee','blend','cookies','cake','sip','eat','snack'].includes(ref))return tea
 if(['handoff','continued','project'].includes(kind)||['story','book','read','zine','postcard','sketch'].includes(ref))return writing
 return making
}

let serial=0
export function plate(event){
 const id='folio'+(++serial)+'-'
 return ('<svg class="folioArt" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" viewBox="0 0 320 145">'+
 '<defs stroke="none" fill="none" stroke-linecap="round" stroke-linejoin="round">'+washes+stamps+'</defs>'+
 '<g fill="none" stroke="none" stroke-linejoin="round" stroke-linecap="round">'+sky+motif(event||{})+border+'</g></svg>').replaceAll('@',id)
}
