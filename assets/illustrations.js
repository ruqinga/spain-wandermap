// Original vector illustrations, stylized rather than surveyed architectural drawings.
const wall="#e4c49a",ink="#98734f",roof="#bd8068",blue="#729b9a";
const house=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="1" fill="'+wall+'" stroke="'+ink+'"/>';
const arch=(x,y)=>'<path d="M'+x+' '+(y+12)+'v-7q4 -7 8 0v7z" fill="'+blue+'" stroke="'+ink+'" stroke-width=".7"/>';
const palm='<path d="M49 68Q42 46 49 26" stroke="#a17a53" stroke-width="5" fill="none"/><path d="M49 27Q15 6 13 32Q31 18 49 27Q24 37 33 48Q40 32 49 27Q73 9 84 32Q66 20 49 27Q78 37 66 47Q59 32 49 27Q54 2 40 9Z" fill="#86aa76" stroke="#66875a"/>';
const facade=(kind)=>{let s=house(17,35,62,34);if(kind==="market")s+=house(28,24,40,45)+'<path d="M22 25L48 10 74 25Z" fill="'+roof+'" stroke="'+ink+'"/><circle cx="48" cy="26" r="5" fill="#fff4db" stroke="'+ink+'"/>';if(kind==="theatre")s+='<path d="M12 35L48 15 84 35Z" fill="#ead4b1" stroke="'+ink+'"/>'+[22,37,52,67].map(x=>house(x,36,5,30)).join("");if(kind==="museum")s+=house(12,28,72,42)+'<path d="M12 28L24 18H84V28Z" fill="'+roof+'"/><path d="M47 28V69" stroke="'+ink+'"/>';if(kind==="shop")s+='<rect x="13" y="22" width="70" height="47" rx="2" fill="#e3dfc9" stroke="'+ink+'"/><path d="M16 32H80M16 44H80M16 56H80" stroke="#94b7b6" stroke-width="6"/><rect x="30" y="60" width="36" height="9" fill="#598566"/>';else s+=[24,40,56].map(x=>arch(x,53)).join("");return s};
const shrubs = (points, color="#7e9f45") => points.map(([x,y,r]) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/><circle cx="${x-1}" cy="${y-1}" r="${r*.63}" fill="#bdd371" opacity=".75"/>`).join("");
const tree = `<path d="M0 1L-1 20m0-7-7-7m7 7 8-9" stroke="#886045" stroke-width="2" fill="none"/>` +
  shrubs([[-12,-3,6],[-6,-9,7],[2,-13,6],[10,-7,8],[3,-3,9],[-6,0,7],[13,1,5]]);
const marketWindows = (x, y, w, h) =>
  `<path d="M${x} ${y+h}v-${h-6}q${w/2} -12 ${w} 0v${h-6}z" fill="#4b989a" stroke="#a15532"/><path d="M${x+w/2} ${y+3}v${h-3}m-${w/2} -8h${w}" fill="none" stroke="#fae1ad" stroke-width="1.2"/>`;
const drawings={
castle:`<path d="M2 69L15 54l10-3 12-22 12-3 6-9 21 10 5 17 13 22-11 6-25-3-26 7z" fill="#d0a36e" stroke="#977049"/>
<path d="M9 67l16-11 15-23 9 6-7 12-17 11 2 10zM46 72l9-19 17-14-2 11-9 22zM73 62l9-9 9 14-7 2z" fill="#eec68d"/>
<path d="M10 70q12-7 26-9t6-8q-10-5 11-13" stroke="#fce3a8" stroke-width="2.4" fill="none"/>
<path d="M26 34V20h5v4h6v-6h5v4h6v-9h5v4h5v-6h5v5h7v-6h5v6h6v17l-10-2-5 5-24 4z" fill="#f2bd76" stroke="#a46a40"/>
<path d="M26 34l17 6 23-4 5-5v-9l-28 6-17-3z" fill="#ce925e"/>
<path d="M29 28h2m5 2h2m9 2h2m5-2h2m6-3h2m6-8h2m4 0h2" stroke="#855237" stroke-width="2"/>
<path d="M68 16V4m0 1q6-3 12 0v5q-6-3-12 0" fill="#e16448" stroke="#9b5739" stroke-width=".8"/>`+
shrubs([[13,63,4],[20,57,3],[28,60,4],[30,70,4],[39,66,5],[51,67,3],[58,49,3],[63,59,5],[70,62,4],[82,54,4],[87,65,3],[37,53,4],[22,66,4]]),
market:`<path d="M7 37L20 26H76l13 11v31H7z" fill="#f6cf84" stroke="#984f2c"/>
<path d="M6 40H91M8 48H89M12 64H85" stroke="#c46e44" stroke-width="2"/>
<path d="M27 68V37l4-6v-7l9-5 8-9 8 9 9 5v7l4 6v31z" fill="#f7bf69" stroke="#984f2c"/>
<path d="M30 36l4-8 9-6 5-6 5 6 9 6 4 8M28 65h40" fill="none" stroke="#fff0b7" stroke-width="2"/>
<circle cx="48" cy="25" r="3.5" fill="#f9eabd" stroke="#a65c32"/>`+
marketWindows(39,39,18,25)+[12,21,69,78].map(x=>marketWindows(x,44,7,19)).join('')+
`<path d="M10 68h76l5 4H5z" fill="#d48e58" stroke="#a25a38"/>`,
theatre:`<path d="M10 68V37h76v31z" fill="#e9be8b" stroke="#926144"/>
<path d="M12 34L48 15l36 19v6H12z" fill="#f7ddb0" stroke="#99764d"/>
<path d="M26 32l22-11 23 11z" fill="#c89162" stroke="#aa7a55"/>
<circle cx="48" cy="28" r="4" fill="#f7d6a1"/>
<path d="M14 67h67l7 7H8z" fill="#c99160" stroke="#9c6841"/>
<path d="M24 64V47q5-6 10 0v17m9 0V45q5-7 10 0v19m9 0V47q5-6 10 0v17" fill="#775746" stroke="#936752"/>`+
[18,36,55,74].map(x=>`<path d="M${x} 40h5l-1 24h-3z" fill="#f6dfb6" stroke="#aa8058"/>`).join(''),
museum:facade("museum"),shop:`<path d="M13 29l46-12 23 11v33L57 72 13 62z" fill="#f6e4b5" stroke="#866949"/>
<path d="M59 18v54l23-11V28z" fill="#deb688" stroke="#98754e"/>
<path d="M17 34l37-9v12l-37 8zM63 27l15 6v10l-15-6z" fill="#8ab3ac"/>
<path d="M17 49l38-8v6l-38 8zM63 42l15 5m-15 3 15 5" fill="#b59365" stroke="#b48d62"/>
<path d="M24 56l29-6v11l-29 4z" fill="#367653"/><path d="M29 60l18-3" stroke="#f5eecf" stroke-width="2"/>`,
mushroom:`<path d="M11 67L43 43h12l30 24-18 7H29z" fill="#f5d1ac"/><path d="M19 62l16-9m31 10-12-10" stroke="#e4a676" stroke-width="2"/>
<path d="M41 39q4 15-3 22 11 5 20-2-5-6-4-20z" fill="#f7deab" stroke="#af744a"/>
<path d="M19 39Q25 15 48 17q25 1 31 24-25 10-60-2z" fill="#d8583d" stroke="#963d30" stroke-width="1.8"/>
<path d="M29 36q3-6 9-4t0 5q-6 2-9-1zm15-10q4-5 10 0t-4 4q-6 0-6-4zm13 10q7-5 13 1t-7 4q-6 0-6-5z" fill="#fff0d7"/>`,
miro:`<ellipse cx="48" cy="65" rx="41" ry="10" fill="#c4d79e"/><g transform="translate(26 44)">${tree}</g><g transform="translate(71 42) scale(.95)">${tree}</g>
<path d="M34 56h26v6H34zm2 7v5m22-5v5m-23-6h25" stroke="#8d6041" fill="#c98f59" stroke-width="2"/>`,
maisonnave:`<path d="M9 67l24-27h31l24 27-21 7H24z" fill="#ebafae"/>
<path d="M18 42l9-15 24-6 9 17v29H17z" fill="#ef966e" stroke="#a9574a"/><path d="M25 43q0-18 7-18t7 18" fill="none" stroke="#a9574a" stroke-width="2"/>
<path d="M48 46l6-11 20-5 8 12v24H47z" fill="#f4ca6c" stroke="#ae7b3d"/><path d="M55 47q0-16 7-16t7 16" fill="none" stroke="#ae7b3d" stroke-width="2"/>
<path d="M54 54h22m-22 4h22" stroke="#f7e2a9"/>`,
rambla:`<path d="M12 68L41 22h15l28 46-13 5H22z" fill="#edcb9a"/><path d="M28 69L46 24h5l17 45z" fill="#fff3d6"/>
<path d="M48 42v7m0 8v7" stroke="#c79463" stroke-width="2"/><g transform="translate(30 48) scale(.66)">${tree}</g><g transform="translate(67 47) scale(.7)">${tree}</g>
<g transform="translate(39 29) scale(.45)">${tree}</g><g transform="translate(57 29) scale(.45)">${tree}</g>`,
hill:`<path d="M4 67l18-25 11 7L51 19l14 19 8-3 18 33z" fill="#c59d68" stroke="#96724b"/><path d="M21 65l16-10 14-36 5 30 9 20z" fill="#e8bf88"/>`+
shrubs([[12,65,5],[22,64,5],[33,67,6],[49,64,6],[64,65,5],[76,65,5]]),
beach:'<path d="M4 65Q30 51 91 54V75H4Z" fill="#99d0d6"/><path d="M4 60Q33 47 91 50L91 56Q33 53 4 67Z" fill="#f4d9a2"/><path d="M19 36Q42 7 65 36Z" fill="#d98c79" stroke="'+ink+'"/><path d="M42 19V63M20 36H65" stroke="'+ink+'" stroke-width="1.6"/><path d="M8 70q7 -3 14 0m44 -5q7 -3 14 0" stroke="#e7f6ef" fill="none"/>',
promenade:'<path d="M8 57L88 57 79 75H17Z" fill="#f1d6ba"/><path d="M15 61q10 -6 20 0t20 0t20 0M18 68q10 -6 20 0t20 0t20 0" fill="none" stroke="#ae796b" stroke-width="2"/><g transform="translate(-19 0) scale(.85)">'+palm+'</g><g transform="translate(35 0) scale(.85)">'+palm+'</g>',
park:'<ellipse cx="48" cy="64" rx="40" ry="12" fill="#b9c99b"/>'+palm+'<circle cx="20" cy="47" r="13" fill="#a3b987" stroke="#78956a"/><circle cx="76" cy="48" r="12" fill="#8eaa76" stroke="#78956a"/>',
church:house(24,34,50,34)+house(58,14,16,54)+'<path d="M27 34Q42 8 57 34Z" fill="#79a3ad" stroke="'+ink+'"/><path d="M57 14L66 5 75 14Z" fill="#b78b6e"/>'+arch(42,56),
street:'<path d="M15 70L81 70 64 38H32Z" fill="#e5d3b9"/>'+house(8,23,26,43)+house(62,19,26,47)+'<path d="M8 42H34L30 49H12ZM62 38H88L84 45H66Z" fill="#c77f70"/>'+arch(15,53)+arch(70,49),
fountain:'<ellipse cx="48" cy="65" rx="37" ry="10" fill="#92c5cf" stroke="'+ink+'"/><path d="M41 65V39L35 34H61L55 39V65Z" fill="#e3c9a3" stroke="'+ink+'"/><path d="M48 34Q28 15 20 54M48 34Q68 15 76 54" stroke="#85b9c8" stroke-width="2" fill="none"/><ellipse cx="48" cy="33" rx="14" ry="4" fill="#e7cba2"/>',
marq:house(11,30,74,39)+'<path d="M8 30L48 14 88 30Z" fill="#c58a73" stroke="'+ink+'"/>'+[18,34,50,66].map(x=>arch(x,45)).join("")
};
export function illustration(kind){return '<svg viewBox="0 0 96 80" aria-hidden="true"><ellipse cx="48" cy="72" rx="38" ry="5" fill="#ab8d65" opacity=".18"/><g stroke-linejoin="round" stroke-linecap="round">'+(drawings[kind]||drawings.market)+'</g></svg>'}
