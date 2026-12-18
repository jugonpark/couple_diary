const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const paint=(body,v='0 0 100 80')=>'<svg aria-hidden="true" viewBox="'+v+'">'+body+'</svg>'
const drawings={
sun:'<circle cx="12" cy="12" r="5" fill="#ffd67c"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
book:'<path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15M6 9l3 1m-3 3 3 1m7-9v7l2-2 2 1V5"/>',
fish:'<path d="M3 21 17 4q5-4 5 1v10q0 6-5 4l-2-3m2-2-2 2 3 1M6 15l4 3"/><circle cx="11" cy="16" r="2"/>',
shell:'<path d="M8 20C4 16-2 11 4 8Q5 4 9 5q3-5 6 0 4-1 5 3 6 3-4 12ZM9 18 5 9m7 9V6m3 12 4-9"/>',
pair:'<path d="M12 21C-7 8 6-2 12 7 18-2 31 8 12 21ZM7 11q0-2 2-2"/>',
close:'<path d="m6 6 12 12M6 18 18 6"/>',check:'<path d="m4 13 5 5L20 6"/>',
pin:'<path d="M12 22Q-4 6 12 2 28 6 12 22Z"/><circle cx="12" cy="10" r="3"/>'
}
function icon(name){return paint('<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">'+drawings[name]+'</g>','0 0 24 24')}
function specimen(i){
if(i===4)return paint(`<g stroke="#464056" stroke-width="2" stroke-linejoin="round">
<path fill="#797489" d="M34 36l9-11 6 8M34 48q32 16 48-4l-6-5"/>
<path fill="#928b9b" d="M10 41Q15 24 48 31Q78 41 91 24Q103 50 82 48Q16 63 10 41Z"/>
<path fill="#f7dfb7" stroke="none" d="M12 43Q32 53 79 45Q22 59 12 43"/>
<path fill="none" stroke-linecap="round" d="M14 42Q-1 42 6 55M18 43Q6 47 19 62M13 42l10 1"/>
<circle cx="22" cy="37" r="2.5" fill="#41333a"/><path d="M33 43l11 11 4-12" fill="#aea0af"/></g>`,'0 0 100 80')
if(!i)return paint(`<g stroke="#795333" stroke-width="2" stroke-linejoin="round">
<path d="M50 29 57 13l5 7 4-4 6 16M43 51l16 15 2-15" fill="#e5af56"/>
<path fill="#efc371" d="M7 42Q15 28 34 27Q61 21 78 37L96 25Q92 38 96 54L78 44Q37 69 8 47l5-3Z"/>
<path d="M19 49q20 10 51-3-26 18-51 3" fill="#ffefd0" stroke="none"/>
<path d="M29 31q6 8 0 16" fill="none"/>
<path fill="#e19a54" d="M35 42q4 9 15 7l-4-8Z"/></g>
${repeat(11,j=>'<ellipse cx="'+(34+j*4)+'" cy="'+(32+(j%3)*3+Math.floor(j/5)*2)+'" rx="2.3" ry="3" fill="#885833"/>')}
<circle cx="20" cy="38" r="5" fill="#fff6db"/><circle cx="20" cy="38" r="3.4" fill="#402b23"/><circle cx="19" cy="37" r="1" fill="white"/>`)
const [base,dark]=[[''],['#eba68d','#98594a'],['#ede6ca','#846e5d'],['#f3c66b','#a0683e']][i]
return paint(`<g transform="rotate(-19 50 40)" stroke="${dark}" stroke-linejoin="round">
<path fill="${base}" stroke-width="2.5" d="M14 38Q7 13 43 15Q77 12 88 39Q90 54 59 61Q21 70 14 38Z"/>
${repeat(5,j=>'<path transform="translate('+ (4*j)+' '+(-3*j)+') scale('+(1-j*.08)+' '+(1-j*.08)+')" d="M18 34Q27 69 84 39" stroke-width="2" opacity=".65" fill="none"/>')}
<path d="M20 29Q24 20 43 20" fill="none" stroke="#fff8de" stroke-width="4" stroke-linecap="round"/></g>`)
}
const use=(id,x,y,k=1)=>`<use href="#${id}" transform="translate(${x} ${y}) scale(${k})"/>`
const scene=`<svg aria-hidden="true" viewBox="0 0 780 844" preserveAspectRatio="none">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#9ed8ee"/><stop offset="1" stop-color="#fff1cf"/></linearGradient>
<linearGradient id="river" x2=".12" y2="1"><stop stop-color="#8bcacb"/><stop offset=".4" stop-color="#62b8bb"/><stop offset="1" stop-color="#387e92"/></linearGradient>
<linearGradient id="sand" x2="0" y2="1"><stop stop-color="#fff0bd"/><stop offset="1" stop-color="#e6bc92"/></linearGradient>
<linearGradient id="grass" x2=".1" y2="1"><stop stop-color="#b8d782"/><stop offset="1" stop-color="#89bc74"/></linearGradient>
<g id="cloud" fill="#fffaf0"><ellipse rx="62" ry="10"/><circle cx="-20" cy="-11" r="20"/><circle cx="7" cy="-18" r="28"/><circle cx="32" cy="-8" r="15"/></g>
<g id="tree"><ellipse rx="49" ry="13" fill="#508553" opacity=".35"/>
<path d="M-9 0Q-2-26-17-72L9-78Q2-28 12 0Z" fill="#a16a4c"/>
${repeat(10,j=>`<circle cx="${Math.cos(j*2.4)*34}" cy="${-76+Math.sin(j*2.4)*32}" r="32" fill="${j<5?'#d77d86':'#f79f9f'}"/>`)}
<circle cy="-93" r="46" fill="#ffc0b7"/><circle cx="-19" cy="-119" r="29" fill="#ffd2c4"/>
${repeat(36,j=>`<circle cx="${Math.sin(j*4)*54}" cy="${-92+Math.cos(j*6.7)*39}" r="${2+j%4}" fill="${j%2?'#ffe8cd':'#ffddd3'}"/>`)}</g>
<g id="bud"><path d="M0 0Q-12-23-20-14Q-18-3 0 0Q20-3 17-17Q4-20 0 0" fill="#57975a"/><circle cy="-16" r="7" fill="#fffbdf"/><circle cy="-16" r="3" fill="#ffb43d"/></g>
<g id="post"><path d="M-10-37v36Q0 6 10-1v-36" fill="#a86a48"/><path d="M-9-25Q0-21 9-25M-9-20Q0-16 9-20" fill="none" stroke="#ffe5b9" stroke-width="4"/><ellipse cy="-37" rx="10" ry="5" fill="#efbe8c"/><ellipse cy="-37" rx="5" ry="2" fill="none" stroke="#b97d59"/></g>
<path id="star" fill="#fffbe0" d="M0-9Q0 0 7 0Q0 0 0 9Q0 0-7 0Q0 0 0-9"/>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch"/></filter>
</defs>
<rect width="780" height="247" fill="url(#sky)"/>
<circle cx="290" cy="133" r="40" fill="#fff2bc"/>
${use('cloud',56,131,1.25)}${use('cloud',330,161,.7)}${use('cloud',581,119,.92)}
<path d="M0 217Q68 142 135 193T264 184T390 193T547 168T780 219V255H0" fill="#8bb9ae"/>
${repeat(38,i=>`<rect x="${22*i}" y="${184+(i*29)%41}" width="19" height="49" fill="#a5c4bb"/>`)}
<rect y="237" width="780" height="607" fill="url(#river)"/>
<g stroke="#f8edcd" fill="none" stroke-width="2">
${repeat(4,i=>`<path d="M${i*218-93} 215Q${i*218+12} 212 ${i*218+16} 147Q${i*218+18} 212 ${i*218+124} 215"/><path stroke-width="8" stroke="#cb8c77" d="M${i*218+16} 144v104"/>`)}
<path d="M0 218H780" stroke="#bc7964" stroke-width="10"/><path d="M0 213H780"/></g>
${repeat(80,i=>`<path d="M${(i*71)%780} ${246+(i*101)%496}h${7+i%27}" stroke="#d5fcf1" stroke-linecap="round" stroke-width="${1+i%3}" opacity=".45"/>`)}
${repeat(17,i=>use('star',18+(i*103)%570,261+(i*113)%350,.46+(i%4)*.23))}
<path d="M800 230Q317 215 329 385C332 459 451 500 337 602Q284 682 375 860H800" fill="#ffffff" opacity=".55" stroke="#a6dace" stroke-width="34"/>
<path d="M800 230Q317 215 329 385C332 459 451 500 337 602Q284 682 375 860H800" fill="url(#sand)" stroke="#fff6d9" stroke-width="5"/>
${repeat(150,i=>`<ellipse cx="${406+(i*47)%371}" cy="${338+(i*97)%379}" rx="${1+i%5}" ry="${1+i%3}" fill="${i%2?'#c89668':'#fff2cf'}" opacity=".6"/>`)}
<path d="M790 591C704 575 742 388 586 374S373 452 324 388Q294 210 800 220" fill="url(#grass)" stroke="#d9e19c" stroke-width="8"/>
${use('tree',692,321,1.21)}${use('tree',765,377,1.5)}${use('tree',385,331,1.09)}${use('tree',478,311,.77)}
${repeat(19,i=>use('bud',335+i*24,338+(i*29)%38,.46+i%3*.2))}
<path d="M140 391 435 348 450 441 181 503Z" fill="#316e79" opacity=".37"/>
${use('post',172,440)}${use('post',303,421)}
<g transform="matrix(1 -.15 .4 .9 137 378)">
${repeat(11,i=>`<g transform="translate(${i*24} 0)"><rect width="23" height="112" rx="4" fill="#996042"/><rect width="23" height="99" rx="4" fill="${['#edae74','#e69d68','#f2ba82'][i%3]}" stroke="#f7c995"/><path d="M7 14q-4 23 0 51m10-31q2 27-1 47" stroke="#c17c51" opacity=".65" fill="none"/><circle cx="12" cy="89" r="2" fill="#aa7456"/></g>`)}
</g>
${use('post',151,393)}${use('post',193,475)}${use('post',348,451)}
${use('bud',685,409,.8)}${use('bud',738,486,1.3)}
${repeat(24,i=>`<ellipse transform="translate(${(i*119)%775} ${170+(i*83)%390}) rotate(${i*64})" rx="5" ry="2.7" fill="#ffcfcb"/>`)}
<rect width="780" height="844" filter="url(#grain)" opacity=".068" style="mix-blend-mode:multiply"/>
</svg>`
