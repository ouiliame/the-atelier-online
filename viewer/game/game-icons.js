// Thin line pictograms stay legible against brass or dark glass.
const paths={
 theatre:'M3 4h18v16H3zM12 4Q10 11 3 12q4 2 4 8m5-16q2 7 9 8-4 2-4 8M3 18h18',
 sit:'M5 4h3a2 2 0 0 1 2 2v6H5zM5 12h14v3H5zm2 3v6m10-6v6',
 coffee:'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 1 1-2 5M7 6q2-1 0-4m5 4q2-1 0-4',
 tea:'M4 12h16q-1 8-8 8t-8-8Zm8-2Q10 5 17 3q1 6-5 7Z',
 snack:'M21 12A9 9 0 1 1 12 3q0 4 4 4 0 5 5 5ZM8 10h1m4 5h1m-6 0h1',
 meditate:'M12 19Q4 11 12 3q8 8 0 16ZM12 20Q2 20 2 10q7 1 10 10Zm0 0q10 0 10-10-7 1-10 10Z',
 play:'M9 17V5l11-2v12M9 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0ZM20 15a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0Z',
 print:'M3 7l9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M7 5l9 5',
 read:'M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
 sketch:'m4 16 12-12q4-2 5 3L9 19l-6 2Zm10-10 5 5M5 16l4 3',
 focus:'M3 5h18v12H3zm9 12v3m-5 0h10M8 11l2 2 5-5',
 water:'M12 2q-7 9-7 12a7 7 0 0 0 14 0q0-3-7-12ZM9 14q0 3 3 3',
 friend:'M3 20a6 6 0 0 1 12 0M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm6 2v6m-3-3h6',
 wave:'M4 8a6 6 0 0 1 4-5m10 1a6 6 0 0 1 4 5M8 14l-2-6a1.25 1.25 0 0 1 2.4-.8L10 11 8.7 5a1.2 1.2 0 0 1 2.4-.5l1.4 6L12 4a1.2 1.2 0 0 1 2.4-.2l.6 7 .7-5a1.2 1.2 0 0 1 2.4.3l-.1 8a6.5 6.5 0 0 1-11 5L2.5 14a1.4 1.4 0 0 1 2-2Z',
 together:'M10 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM2 14l2-4 4-1 1 6 3 2v5M8 9l4 4 2-4 3-.5 1 6 3 2V21M8 15l-4 6m14-6-3 6M19 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 join:'M9 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM2 20v-2a4 4 0 0 1 8 0v2m6-11a3 3 0 1 0 6 0 3 3 0 0 0-6 0Zm-2 11v-2a4 4 0 0 1 8 0v2M9 3l3 3 3-3',
 profile:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-9 9a6.5 6.5 0 0 1 12 0',
 talk:'M3 4h18v13h-9l-6 4v-4H3ZM7 9h10m-10 4h6',
 stop:'M6 6h12v12H6z',
 walk:'M4 20 11 4l2 7 7 2ZM12 12l7 7',
 open:'M4 4h12v16H4zm4 0 10-2v20L8 20zm7 8h-1',
 switch:'M12 2v10M7 5a9 9 0 1 0 10 0',
 turn:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
 move:'M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4M2 12h20M6 8l-4 4 4 4m12-8 4 4-4 4',
 club:'M12 2 2 9v12h20V9ZM9 21v-8h6v8',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3Zm6-3v15m6-12v15',
 other:'M12 2q1 9 10 10-9 1-10 10Q11 13 2 12q9-1 10-10Z'
}
const aliases={reset:'turn',tidy:'water',listen:'play',present:'focus',meet:'talk',unpair:'stop',inspect:'print'}
export function icon(id){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
 path.setAttribute('d',paths[aliases[id]||id]||paths.other)
 svg.append(path)
 return svg
}
