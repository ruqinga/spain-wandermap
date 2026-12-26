import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {cats, words} from './text.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const store = {get(k){try{return localStorage.getItem('palace-'+k)}catch{return null}},set(k,v){try{localStorage.setItem('palace-'+k,v)}catch{}}};
let lang = store.get('lang') === 'es' ? 'es' : 'zh', w = words[lang];
let mode = 'title', slot = 2, muted = store.get('muted') === '1', found = [], elapsed = 0;
try { found = JSON.parse(store.get('found') || '[]').filter(id => cats.some(c => c.id === id)); elapsed = +store.get('time') || 0; } catch {}

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({canvas:$('view'), antialias:true, powerPreference:'high-performance'});
let ratio = Math.min(devicePixelRatio, 2);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, .15, 1500);
scene.fog = new THREE.Fog('#fff', 160, 700);
const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#a08a70', 1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .12;
scene.add(sun, sun.target, hemi);
const glow = [[-32,-95],[32,-95],[76,-10],[76,10]].map(([x,y]) => { const l = new THREE.PointLight('#ffc070', 0, 34, 1.6); l.position.set(x, 5, -y); scene.add(l); return l; });

const torch = new THREE.PointLight('#ffd9a0', 0, 14, 1.4); scene.add(torch);
const U = {night:{value:0}};
const skyU = {top:{value:new THREE.Color()}, low:{value:new THREE.Color()}, sun:{value:new V3()}, tint:{value:new THREE.Color()}, night:U.night};
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 20), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false, fog:false, uniforms:skyU,
  vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;uniform vec3 top,low,sun,tint;uniform float night;
  float h(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(vec3(i,0)),h(vec3(i+vec2(1,0),0)),f.x),mix(h(vec3(i+vec2(0,1),0)),h(vec3(i+1.,0)),f.x),f.y);}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sun),0.);
  vec3 c=mix(low,top,pow(y,.55));c+=tint*(pow(s,6.)*.35+pow(s,60.)*.5+smoothstep(.9994,.9998,s)*8.);
  vec2 q=v.xz/(y+.12)*1.4;float k=n2(q)*.5+n2(q*2.3)*.3+n2(q*5.)*.2;c=mix(c,mix(low,tint+low*.6,.45),smoothstep(.52,.85,k)*smoothstep(.02,.25,y)*.55*(1.-night*.7));
  vec3 g=floor(v*150.),o=fract(v*150.)-.5;c+=step(.994,h(g))*smoothstep(.32,.05,length(o))*night*smoothstep(.05,.4,y)*1.4;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`}));
sky.renderOrder = -1; scene.add(sky);
const pm = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene(); let envRT;
function refreshEnv() {
  scene.remove(sky); skyScene.add(sky); const next = pm.fromScene(skyScene, 0, 1, 2000); scene.add(sky);
  envRT?.dispose(); envRT = next; scene.environment = next.texture;
}

// dawn, noon, dusk, night. dir = east, north, up
const C = s => new THREE.Color(s), looks = [
  {dir:[.8,-.42,.36], sun:C('#ffc79a'), i:3.0, top:C('#5b86bd'), low:C('#f6c9b4'), hemi:.55, env:.5, night:.12, ex:.95},
  {dir:[.35,-.6,.85], sun:C('#fff1da'), i:3.9, top:C('#2f76c4'), low:C('#bfdcf0'), hemi:.6, env:.55, night:0, ex:.85},
  {dir:[-.72,-.62,.3], sun:C('#ffae6e'), i:3.9, top:C('#4a68ad'), low:C('#f5b48c'), hemi:.5, env:.5, night:.22, ex:.95},
  {dir:[-.5,-.6,.6], sun:C('#7f9be0'), i:.5, top:C('#060b22'), low:C('#1d2450'), hemi:.16, env:.35, night:1, ex:1.1}];
const now = {dir:new V3(), sun:new THREE.Color(), top:new THREE.Color(), low:new THREE.Color()};
let mix = 1, from = null, envAge = 0;
function applyLook(k) {
  const b = looks[slot], a = from || b, L = (p) => a[p] + (b[p]-a[p])*k;
  now.dir.set(...b.dir); if (from) now.dir.set(...a.dir).lerp(new V3(...b.dir), k); now.dir.set(now.dir.x, now.dir.z, -now.dir.y).normalize();
  for (const p of ['sun','top','low']) now[p].copy(a[p]).lerp(b[p], k);
  for (const p of ['i','hemi','env','night','ex']) now[p] = L(p);
  sun.color.copy(now.sun); sun.intensity = now.i; hemi.intensity = now.hemi; hemi.color.copy(now.top).lerp(C('#fff'), .5);
  skyU.top.value.copy(now.top); skyU.low.value.copy(now.low); skyU.sun.value.copy(now.dir); skyU.tint.value.copy(now.sun).multiplyScalar(1-now.night*.8);
  scene.fog.color.copy(now.low).lerp(now.top, .2); scene.environmentIntensity = now.env; U.night.value = now.night; renderer.toneMappingExposure = now.ex;
  glow.forEach(l => l.intensity = now.night > .5 ? 90*now.night : 0); renderer.shadowMap.needsUpdate = true;
}
function setTime(i) {
  if (i === slot && mix >= 1) return;
  from = {dir:[now.dir.x, -now.dir.z, now.dir.y], sun:now.sun.clone(), top:now.top.clone(), low:now.low.clone(), i:now.i, hemi:now.hemi, env:now.env, night:now.night, ex:now.ex};
  slot = i; mix = 0; paintTimes();
  if (i === 3 && !found.includes('night') && mode !== 'title') say(w.nightIn);
}

// stone coursing, paving joints and floodlight are computed from world position
function dress(m) {
  const n = m.name; m.side = THREE.FrontSide; m.customProgramCacheKey = () => n;   // the patches differ only by closure
  if (n === 'glass') { m.emissive = C('#ffb35a'); m.onBeforeCompile = s => { s.uniforms.uN = U.night; s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform float uN;').replace('#include <emissivemap_fragment>','vec3 g=floor(vW/vec3(5.,5.5,5.));totalEmissiveRadiance*=smoothstep(.15,1.,uN)*step(.45,fract(sin(dot(g,vec3(12.9,78.2,37.7)))*4375.5))*1.1;'); }; return; }
  if (n === 'lamp') { m.emissive = C('#ffc873'); m.onBeforeCompile = s => { s.uniforms.uN = U.night; s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uN;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=uN*3.;'); }; return; }
  const course = {stone:[1.9,.62,.10], granite:[2.3,1.1,.16], paving:[1.5,1.5,.13], plaster:[0,0,0]}[n];
  if (!course && !['grass','hedge','leaf'].includes(n)) return;
  m.onBeforeCompile = s => {
    s.uniforms.uN = U.night;
    s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW,vN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN=normal;');
    const joints = course?.[0] ? `vec2 b=vec2(${course[0].toFixed(2)},${course[1].toFixed(2)});p/=b;p.x+=.5*mod(floor(p.y),2.);vec2 id=floor(p),f=abs(fract(p)-.5);
      vec2 aw=fwidth(p)*1.2;float j=max(smoothstep(.5-.012-aw.x,.5,f.x),smoothstep(.5-.025-aw.y,.5,f.y))*clamp(1.-max(aw.x,aw.y)*2.,0.,1.);
      diffuseColor.rgb*=1.+(hh(id)-.5)*${(course[2]*2).toFixed(2)};diffuseColor.rgb*=1.-j*.35;` : '';
    s.fragmentShader = s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vW,vN;uniform float uN;float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      {vec3 a=abs(vN);vec2 p=a.y>.6?vW.xz:(a.x>a.z?vW.zy:vW.xy);float k=nn(p*.35)*.5+nn(p*2.1)*.3+nn(p*9.)*.2;diffuseColor.rgb*=.84+k*.32;${joints}}`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      ${n === 'stone' || n === 'granite' ? 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.34)*smoothstep(.3,1.,uN)*(.16+.95*exp(-max(vW.y,0.)/13.))*(1.-.75*step(.6,abs(vN.y)));' : n === 'paving' ? 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.34)*smoothstep(.3,1.,uN)*.10;' : ''}`);
  };
}

/* ---------- people and cats ---------- */
const mat = (c, r=.8, m=0) => new THREE.MeshStandardMaterial({color:c, roughness:r, metalness:m});
function part(parent, geo, m, x=0, y=0, z=0, sx=1, sy=1, sz=1) { const o = new THREE.Mesh(geo, m); o.position.set(x,y,z); o.scale.set(sx,sy,sz); parent.add(o); return o; }
const ball = new THREE.SphereGeometry(1, 18, 12), tube = new THREE.CylinderGeometry(1, 1, 1, 14), cone = new THREE.ConeGeometry(1, 1, 12), cube = new THREE.BoxGeometry(1,1,1);
const shade = new THREE.MeshBasicMaterial({color:'#000', transparent:true, opacity:.28, depthWrite:false});
function blob(g, r) { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 20), shade); o.rotation.x = -Math.PI/2; o.position.y = .05; o.renderOrder = 1; g.add(o); return o; }
function makeGuard() {                              // faces -z
  const g = new THREE.Group(), blue = mat('#1c2a55'), red = mat('#b3142c'), white = mat('#f3efe6'), skin = mat('#d9a47c'), black = mat('#17151a',.4), gold = mat('#e0a83a',.35,.6);
  const body = new THREE.Group(); g.add(body); const limbs = [];
  for (const s of [-1,1]) {
    const leg = new THREE.Group(); leg.position.set(s*.11,.92,0); body.add(leg); part(leg,tube,white,0,-.28,0,.095,.56,.095); part(leg,tube,black,0,-.68,0,.088,.4,.088); part(leg,ball,black,0,-.87,-.06,.085,.06,.15); limbs.push([leg,s]);
    const arm = new THREE.Group(); arm.position.set(s*.27,1.42,0); arm.rotation.z = s*.12; body.add(arm); part(arm,tube,blue,0,-.25,0,.066,.52,.066); part(arm,tube,red,0,-.5,0,.074,.1,.074); part(arm,ball,white,0,-.6,0,.066,.08,.066); part(arm,ball,gold,0,.03,0,.115,.05,.11); limbs.push([arm,-s*.8]);
  }
  part(body,tube,blue,0,1.2,0,.215,.56,.15); part(body,cone,blue,0,.95,.02,.25,.34,.19); part(body,cube,red,0,1.24,-.135,.2,.42,.05); part(body,tube,white,0,.98,0,.222,.06,.158);
  for (const y of [1.1,1.22,1.34]) for (const s of [-1,1]) part(body,ball,gold,s*.07,y,-.165,.017,.017,.012);
  const strap = part(body,cube,white,0,1.23,-.005,.055,.66,.34); strap.rotation.z = .55;
  part(body,tube,red,0,1.5,0,.09,.08,.09); part(body,ball,skin,0,1.65,0,.115,.14,.125); part(body,ball,skin,0,1.64,-.125,.022,.03,.03);
  for (const s of [-1,1]) part(body,ball,black,s*.043,1.67,-.112,.014,.018,.012);
  const hat = new THREE.Group(); hat.position.y = 1.77; body.add(hat); part(hat,ball,black,0,.05,0,.29,.13,.13); part(hat,ball,gold,0,-.01,0,.27,.04,.135); part(hat,ball,red,.1,.17,-.09,.045,.12,.045); part(hat,ball,mat('#ffcf3a'),.1,.09,-.115,.04,.04,.03);
  g.userData = {body, limbs}; blob(g,.42); return g;
}
function makeCat(fur) {                             // faces -z, a little larger than life
  const g = new THREE.Group(), b = new THREE.Group(), f = mat(fur,1), dark = mat('#201a1c'), pink = mat('#e59a94'), eye = new THREE.MeshStandardMaterial({color:'#d8e85a', emissive:'#b6d02c', emissiveIntensity:.7}), cream = mat('#fff4e2',1); g.add(b);
  part(b,ball,f,0,.3,.08,.17,.18,.3); part(b,ball,cream,0,.29,-.14,.1,.13,.08);
  const head = new THREE.Group(); head.position.set(0,.55,-.24); b.add(head); part(head,ball,f,0,0,0,.18,.155,.155); part(head,ball,cream,0,-.055,-.12,.075,.05,.05); part(head,ball,pink,0,-.028,-.168,.018,.014,.012);
  for (const s of [-1,1]) { const e = part(head,cone,f,s*.1,.16,.01,.065,.13,.04); e.rotation.z = -s*.25; const i = part(head,cone,pink,s*.1,.15,-.018,.036,.08,.025); i.rotation.z = -s*.25; part(head,ball,eye,s*.07,.02,-.135,.036,.04,.02); part(head,ball,dark,s*.07,.02,-.151,.012,.032,.01); }
  const legs = []; for (const [x,z,s] of [[-.09,-.12,1],[.09,-.12,-1],[-.1,.25,-1],[.1,.25,1]]) { const l = new THREE.Group(); l.position.set(x,.24,z); b.add(l); part(l,tube,f,0,-.12,0,.045,.24,.045); part(l,ball,cream,0,-.21,-.02,.05,.035,.07); legs.push([l,s]); }
  const tail = new THREE.Group(); tail.position.set(0,.36,.34); b.add(tail); part(tail,new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0,0,0),new V3(0,.1,.16),new V3(0,.32,.2),new V3(0,.48,.12)]),12,.036,8),f);
  part(b,tube,mat('#b3142c'),0,.44,-.18,.115,.035,.105); part(b,ball,mat('#ffc72e',.3,.5),0,.4,-.285,.03,.03,.03);
  g.userData = {b, head, legs, tail}; blob(g,.34); g.scale.setScalar(1.45); return g;
}
const guard = makeGuard(); guard.visible = false; scene.add(guard);
const herd = cats.map(c => { const g = makeCat(c.fur); g.position.set(c.x,0,-c.y); g.rotation.y = Math.atan2(-(c.look[0]-c.x), (c.look[1]-c.y)); scene.add(g); return {...c, g, beat:Math.random()*9}; });

/* ---------- flag, clock, fountains, pigeons, fireworks ---------- */
const flagGeo = new THREE.PlaneGeometry(6.6, 4.4, 16, 6); { const c = [], p = flagGeo.attributes.position; for (let i=0;i<p.count;i++) c.push(...(Math.abs(p.getY(i)) > 1.2 ? C('#b3101f') : C('#f7b500')).toArray()); flagGeo.setAttribute('color', new THREE.Float32BufferAttribute(c,3)); }
const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.9})); flag.position.set(3.4,48.6,64); scene.add(flag);
const pole = new THREE.Mesh(tube, mat('#e8e4da',.4)); pole.position.set(0,46,64); pole.scale.set(.1,10.5,.1); scene.add(pole);
const hands = [[.95,.13],[1.3,.085]].map(([l,t]) => { const g = new THREE.Group(); part(g,cube,mat('#17151a'),0,l/2-.15,0,t,l,.05); g.position.set(0,33.2,67.68); scene.add(g); return g; });
const clockFmt = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'numeric',minute:'numeric',hour12:false});
function setClock() { const [h,m] = clockFmt.format(new Date()).split(':').map(Number); hands[0].rotation.z = -(h%12+m/60)*Math.PI/6; hands[1].rotation.z = -m*Math.PI/30; }
setClock(); setInterval(setClock, 15000);
const jets = [[0,115,3.6,2.2,1.9],[-210,-5,-17.4,6,5]], N = 170, drops = new THREE.BufferGeometry(), dp = new Float32Array(jets.length*N*3); drops.setAttribute('position', new THREE.BufferAttribute(dp,3));
const spray = new THREE.Points(drops, new THREE.PointsMaterial({color:'#e8f6ff', size:.16, transparent:true, opacity:.75, depthWrite:false})); spray.frustumCulled = false; scene.add(spray);
function runWater(t) { jets.forEach(([x,y,z,h,r],j) => { for (let i=0;i<N;i++) { const k = (i*.61803+t*.7)%1, a = i*2.39996, o = (j*N+i)*3; dp[o] = x+Math.cos(a)*r*k; dp[o+1] = z+h*(1.6*k-2.9*k*k)*(1-.15*(i%3)); dp[o+2] = -y+Math.sin(a)*r*k; } }); drops.attributes.position.needsUpdate = true; }
const birds = Array.from({length:22}, (_,i) => { const g = new THREE.Group(), m = mat(i%4 ? '#7d8593' : '#e6e3de'); part(g,ball,m,0,.14,0,.08,.08,.15); part(g,ball,mat('#4d5668'),0,.25,-.12,.05,.05,.055); const wings = [-1,1].map(s => { const p = new THREE.Group(); p.position.set(s*.05,.18,0); part(p,cube,m,s*.13,0,.02,.26,.015,.15); g.add(p); return p; });
  const h = i < 14 ? [-14+Math.random()*16,-112+Math.random()*14] : [112+Math.random()*14,-1+Math.random()*4]; g.position.set(h[0],0,-h[1]); g.rotation.y = Math.random()*6; g.scale.setScalar(1.5); scene.add(g); return {g, wings, home:g.position.clone(), fly:0, seed:Math.random()*6}; });
const booms = [];
function firework() { const n = 130, g = new THREE.BufferGeometry(), p = new Float32Array(n*3), v = []; const o = new V3((Math.random()-.5)*110, 62+Math.random()*30, 10-Math.random()*50);
  for (let i=0;i<n;i++) { p.set([o.x,o.y,o.z],i*3); v.push(new V3().randomDirection().multiplyScalar(13+Math.random()*5)); } g.setAttribute('position',new THREE.BufferAttribute(p,3));
  const m = new THREE.Points(g,new THREE.PointsMaterial({color:['#ffc72e','#ff4a5e','#ffffff','#ffa24a'][Math.random()*4|0], size:1.1, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, fog:false})); m.frustumCulled = false; scene.add(m); booms.push({m,v,t:0}); noise(.5,140,.25); }
const ring = new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,60,20,1,true), new THREE.MeshBasicMaterial({color:'#ffd65a', transparent:true, opacity:.4, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending, fog:false})); ring.visible = false; scene.add(ring);

/* ---------- sound ---------- */
let ac; const wake = () => { if (muted) return; try { ac ||= new (window.AudioContext||window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(()=>{}); } catch {} };
function noise(d, f, v) { if (!ac || muted) return; const b = ac.createBuffer(1,ac.sampleRate*d,ac.sampleRate), a = b.getChannelData(0); for (let i=0;i<a.length;i++) a[i] = (Math.random()*2-1)*(1-i/a.length)**3; const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'lowpass'; q.frequency.value = f; g.gain.value = v; s.connect(q).connect(g).connect(ac.destination); s.start(); }
function meow(vol=.2, pitch=1, wait=0) { if (!ac || muted) return; const t = ac.currentTime+wait, o = ac.createOscillator(), q = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; q.type = 'bandpass'; q.Q.value = 2.2;
  o.frequency.setValueAtTime(430*pitch,t); o.frequency.linearRampToValueAtTime(690*pitch,t+.16); o.frequency.linearRampToValueAtTime(400*pitch,t+.62); q.frequency.setValueAtTime(900,t); q.frequency.linearRampToValueAtTime(2100,t+.2); q.frequency.linearRampToValueAtTime(800,t+.62);
  g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(vol,t+.08); g.gain.exponentialRampToValueAtTime(.0001,t+.66); o.connect(q).connect(g).connect(ac.destination); o.start(t); o.stop(t+.7); }
function chime() { if (!ac || muted) return; [523,659,784,1047].forEach((f,i) => { const t = ac.currentTime+i*.09, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.12,t); g.gain.exponentialRampToValueAtTime(.0001,t+.5); o.connect(g).connect(ac.destination); o.start(t); o.stop(t+.5); }); }

/* ---------- movement ---------- */
let boxes = [], posts = [];
const pos = new V3(0,0,128), vel = new V3(); let yaw = 0, pitch = .16, face = 0, vy = 0, stride = 0, camDist = 6.5;   // yaw 0 looks north
const orb = {yaw:-.5, pitch:.34, dist:215, at:new V3(0,8,20)}, trail = [];
const R = .42, edge = {x0:-84.2, x1:226, y0:-262, y1:154};
function collide(p) {
  for (let k=0;k<3;k++) {
    const x = p.x, y = -p.z;
    for (const [a,b,c,d,h] of boxes) { if (p.y >= h-.05 || p.x < a-R || p.x > c+R || -p.z < b-R || -p.z > d+R) continue;
      const nx = Math.max(a,Math.min(p.x,c)), ny = Math.max(b,Math.min(-p.z,d)), dx = p.x-nx, dy = -p.z-ny, q = Math.hypot(dx,dy);
      if (q > R) continue;
      if (q > 1e-5) { p.x = nx+dx/q*R; p.z = -(ny+dy/q*R); }
      else { const e = [p.x-a, c-p.x, -p.z-b, d+p.z], m = Math.min(...e); if (m === e[0]) p.x = a-R; else if (m === e[1]) p.x = c+R; else if (m === e[2]) p.z = -(b-R); else p.z = -(d+R); } }
    for (const [a,b,r] of posts) { const dx = p.x-a, dy = -p.z-b, q = Math.hypot(dx,dy), s = r+R; if (q < s && q > 1e-5) { p.x = a+dx/q*s; p.z = -(b+dy/q*s); } }
    if (Math.abs(p.x-x)+Math.abs(-p.z-y) < 1e-4) break;
  }
  p.x = Math.max(edge.x0,Math.min(edge.x1,p.x)); p.z = Math.max(-edge.y1,Math.min(-edge.y0,p.z));
}
function floor(p) { let f = 0; for (const [a,b,c,d,h] of boxes) if (h < 1.4 && p.y >= h-.06 && p.x > a && p.x < c && -p.z > b && -p.z < d) f = Math.max(f,h); return f; }
function clear(a, b) { const n = 26; for (let i=1;i<=n;i++) { const k = i/n, x = a.x+(b.x-a.x)*k, y = a.y+(b.y-a.y)*k, z = -(a.z+(b.z-a.z)*k); for (const q of boxes) if (q[4] > y && q[4] > 2 && x > q[0]-.3 && x < q[2]+.3 && z > q[1]-.3 && z < q[3]+.3) return (i-1)/n; } return 1; }
const keys = new Set(), stick = {x:0,y:0};
addEventListener('keydown', e => { if (e.ctrlKey||e.metaKey||e.altKey) return; const k = e.code; if (/^(Arrow|Space)/.test(k) && mode !== 'title' && e.target.tagName !== 'BUTTON') e.preventDefault(); if (e.repeat) return; keys.add(k); if (mode === 'walk') { if (k === 'KeyE') call(); if (k === 'Space' && e.target.tagName !== 'BUTTON') jump(); } if (k === 'Escape' && !$('card').hidden) closeCard(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); stick.x = stick.y = 0; });
const view = $('view'), fingers = new Map(); let pinch = 0;
view.addEventListener('pointerdown', e => { wake(); document.activeElement?.blur?.(); view.setPointerCapture(e.pointerId); fingers.set(e.pointerId,[e.clientX,e.clientY]); pinch = 0; });
view.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX-f[0], dy = e.clientY-f[1]; f[0] = e.clientX; f[1] = e.clientY;
  if (fingers.size > 1) { const [a,b] = [...fingers.values()], d = Math.hypot(a[0]-b[0],a[1]-b[1]); if (pinch) zoom(pinch/d); pinch = d; return; }
  if (mode === 'walk') { yaw -= dx*.0048; pitch = Math.max(-.55,Math.min(1.1,pitch+dy*.0038)); } else { orb.yaw -= dx*.005; orb.pitch = Math.max(.06,Math.min(1.35,orb.pitch+dy*.004)); idle = 0; } });
for (const n of ['pointerup','pointercancel']) view.addEventListener(n, e => { fingers.delete(e.pointerId); pinch = 0; });
view.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY*.001)); }, {passive:false});
function zoom(k) { if (mode === 'walk') camDist = Math.max(2.6,Math.min(14,camDist*k)); else orb.dist = Math.max(70,Math.min(420,orb.dist*k)); }
const pad = $('pad'), knob = pad.firstElementChild; let padId = null;
const padMove = e => { const b = pad.getBoundingClientRect(); let x = (e.clientX-b.left)/b.width*2-1, y = (e.clientY-b.top)/b.height*2-1; const q = Math.hypot(x,y); if (q > 1) { x /= q; y /= q; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x*40}px,${y*40}px)`; };
pad.addEventListener('pointerdown', e => { wake(); padId = e.pointerId; pad.setPointerCapture(padId); padMove(e); }); pad.addEventListener('pointermove', e => { if (e.pointerId === padId) padMove(e); });
for (const n of ['pointerup','pointercancel']) pad.addEventListener(n, () => { padId = null; stick.x = stick.y = 0; knob.style.transform = ''; });
function jump() { if (pos.y <= floor(pos)+.02) vy = 5.6; }

/* ---------- game ---------- */
let hintT = 0, target = null, idle = 9, endT = 0;
const say = (t, cat=null) => { $('hint').hidden = false; $('hint').lastElementChild.textContent = t; $('hint').firstElementChild.style.display = cat ? '' : 'none'; hintT = 6; target = cat; ring.visible = !!cat; if (cat) ring.position.set(cat.g.position.x,30,cat.g.position.z); };
const left = () => herd.filter(c => !found.includes(c.id));
function call() {
  wake(); meow(.16,.8); const l = left(), can = l.filter(c => !c.night || now.night > .7);
  if (!l.length) { herd.forEach((c,i) => meow(.05,1+i*.06,.4+i*.12)); return; }
  if (!can.length) return say(w.night);
  const near = can.sort((a,b) => a.g.position.distanceTo(pos)-b.g.position.distanceTo(pos))[0], d = near.g.position.distanceTo(pos);
  meow(Math.max(.03,.2-d*.001),1.25,.9); say(w.far(lang === 'zh' ? near.pz : near.pe, Math.round(d)), near);
}
function openCard(h, p, ok, again) { $('card').hidden = false; $('card').querySelector('h2').textContent = h; $('card').querySelector('p').textContent = p; $('ok').textContent = ok; $('again').hidden = !again; $('pad').hidden = $('acts').hidden = true; }
let cardKind = null;
function closeCard() { $('card').hidden = true; const k = cardKind; cardKind = null; if (k === 'cat' && found.length === cats.length) return finish(); if (k === 'end') setMode('walk'); else showPads(); }
function clockText() { const s = Math.round(elapsed); return `${s/60|0}:${String(s%60).padStart(2,'0')}`; }
function paintCard() { if (!cardKind) return; if (cardKind === 'end') openCard(w.end,w.endText(clockText()),w.close,true); else { const c = cats.find(c => c.id === found.at(-1)); openCard(c[lang][0],c[lang][1],w.ok,false); } }
function catch_(c) { found.push(c.id); save(); chime(); meow(.18,1.3,.45); $('hint').hidden = true; ring.visible = false; target = null; hintT = 0; cardKind = 'cat'; paintCard(); paintCount(); keys.clear(); stick.x = stick.y = 0; knob.style.transform = ''; }
function finish() { cardKind = 'end'; endT = calm ? 3 : 16; setTime(3); setMode('orbit'); orb.yaw = -.3; orb.pitch = .2; orb.dist = 190; paintCard(); }
function save() { store.set('found',JSON.stringify(found)); store.set('time',Math.round(elapsed)); }
function restart() { found = []; elapsed = 0; save(); cardKind = null; $('card').hidden = true; endT = 0; herd.forEach(c => { c.g.position.set(c.x,0,-c.y); c.g.rotation.y = Math.atan2(-(c.look[0]-c.x), (c.look[1]-c.y)); }); trail.length = 0; spawn(0,-128,0); setTime(2); paintCount(); setMode('walk'); }
function spawn(x, y, a) { pos.set(x,0,-y); collide(pos); yaw = face = a; pitch = .16; vy = 0; trail.length = 0; }
const showPads = () => { const on = mode === 'walk' && !cardKind; $('pad').hidden = $('acts').hidden = !on; };
function setMode(m) { mode = m; $('start').hidden = m !== 'title'; $('top').hidden = m === 'title'; guard.visible = m !== 'title'; $('labels').hidden = m !== 'orbit' || endT > 0; $('orbit').textContent = m === 'walk' ? w.orbit : w.walk; showPads(); renderer.shadowMap.needsUpdate = true; shadowAt.set(1e9,0,0); if (m === 'orbit' && !cardKind) { say(w.go); idle = 0; } }
const paintCount = () => { $('num').textContent = `${found.length} / ${cats.length}`; [...$('labels').children].forEach((b,i) => b.classList.toggle('done',found.includes(cats[i].id))); };
const paintTimes = () => { $('times').innerHTML = w.times.map((t,i) => `<button aria-pressed="${i===slot}">${t}</button>`).join(''); [...$('times').children].forEach((b,i) => b.onclick = () => setTime(i)); };
function paint() {
  w = words[lang]; document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'es'; $('title').textContent = w.title; $('intro').textContent = w.intro; $('keys').textContent = touch ? w.touch : w.keys;
  $('play').textContent = found.length && found.length < cats.length ? w.resume : w.play; $('tour').textContent = w.tour; $('lang').textContent = $('lang0').textContent = w.other; $('sound').textContent = muted ? w.off : w.on; $('call').textContent = w.call; $('jump').textContent = w.jump; $('again').textContent = w.again; $('orbit').textContent = mode === 'walk' ? w.orbit : w.walk;
  $('labels').innerHTML = cats.map(c => `<button>${lang === 'zh' ? c.pz : c.pe}</button>`).join(''); [...$('labels').children].forEach((b,i) => b.onclick = () => visit(cats[i])); paintTimes(); paintCount(); paintCard(); $('hint').hidden = true; ring.visible = false; target = null;
}
// arrival points: near each place, not on top of its cat
const stops = {gate:[0,-92,0], arcade:[-42,-140,.5], court:[-8,-12,-.6], horse:[112,0,-1.57], kings:[125,41,-1.57], garden:[0,96,0], church:[0,-176,3.14], night:[84,-20,.55]};
function visit(c) { wake(); $('hint').hidden = true; spawn(...stops[c.id]); setMode('walk'); }
$('play').onclick = () => { wake(); if (found.length === cats.length) restart(); else setMode('walk'); };
$('tour').onclick = () => { wake(); setMode('orbit'); };
$('orbit').onclick = () => { $('hint').hidden = true; if (cardKind) { cardKind = null; $('card').hidden = true; } endT = 0; setMode(mode === 'walk' ? 'orbit' : 'walk'); };
$('sound').onclick = () => { muted = !muted; store.set('muted',muted?'1':'0'); if (!muted) wake(); $('sound').textContent = muted ? w.off : w.on; };
$('lang').onclick = $('lang0').onclick = () => { lang = lang === 'zh' ? 'es' : 'zh'; store.set('lang',lang); paint(); };
$('call').onclick = call; $('jump').onclick = jump; $('ok').onclick = closeCard; $('again').onclick = restart;

/* ---------- loop ---------- */
const shadowAt = new V3(1e9,0,0), look = new V3(), want = new V3(), tmp = new V3(); let last = 0, slow = 0, frames = 0;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
function step(dt, t) {
  if (mix < 1) { mix = Math.min(1,mix+dt/1.8); applyLook(mix*mix*(3-2*mix)); envAge += dt; if (envAge > .3 || mix === 1) { envAge = 0; refreshEnv(); } }
  if (mode === 'walk') {
    if (!cardKind && found.length < cats.length) elapsed += dt;
    const on = c => keys.has(c); let x = stick.x+(on('KeyD')||on('ArrowRight'))-(on('KeyA')||on('ArrowLeft')), y = -stick.y+(on('KeyW')||on('ArrowUp'))-(on('KeyS')||on('ArrowDown'));
    if (cardKind) x = y = 0; const q = Math.hypot(x,y); if (q > 1) { x /= q; y /= q; }
    const run = on('ShiftLeft')||on('ShiftRight')||Math.hypot(stick.x,stick.y) > .93, sp = run ? 12 : 6;
    tmp.set((x*Math.cos(yaw)-y*Math.sin(yaw))*sp,0,(-x*Math.sin(yaw)-y*Math.cos(yaw))*sp); vel.lerp(tmp,1-Math.exp(-dt*11));
    const n = Math.ceil(vel.length()*dt/.3)||1; for (let i=0;i<n;i++) { pos.x += vel.x*dt/n; pos.z += vel.z*dt/n; collide(pos); }
    vy -= 15*dt; pos.y += vy*dt; const f = floor(pos); if (pos.y <= f) { pos.y = f; vy = 0; }
    const s = vel.length(); if (s > .4) face = turn(face,Math.atan2(-vel.x,-vel.z),1-Math.exp(-dt*12));
    const before = stride; stride += s*dt*(run ? 1.25 : 1.9); if ((before/Math.PI|0) !== (stride/Math.PI|0) && !vy) noise(.05,900,.05);
    guard.position.copy(pos); guard.rotation.y = face; const a = Math.min(1,s/5)*(run ? .95 : .6); guard.userData.limbs.forEach(([l,k]) => l.rotation.x = Math.sin(stride)*a*k); guard.userData.body.position.y = Math.abs(Math.cos(stride))*.05*a;
    if (!trail.length || trail[0].distanceTo(pos) > .35) { trail.unshift(pos.clone()); trail.length = Math.min(trail.length,60); }
    if (!cardKind) for (const c of left()) if ((!c.night || now.night > .7) && c.g.position.distanceTo(pos) < 2.7) { catch_(c); break; }
  }
  herd.forEach(c => { const u = c.g.userData, i = found.indexOf(c.id); let s = 0;
    c.g.visible = !c.night || i >= 0 || now.night > .7;
    if (i >= 0) { const p = trail[Math.min(trail.length-1,4+i*3)]; if (p) { const d = c.g.position.distanceTo(p); if (d > 25) c.g.position.copy(p); else if (d > .3) { s = Math.min(d*3,14); tmp.copy(p).sub(c.g.position).setY(0); c.g.rotation.y = turn(c.g.rotation.y,Math.atan2(-tmp.x,-tmp.z),1-Math.exp(-dt*9)); c.g.position.addScaledVector(tmp.normalize(),Math.min(d,s*dt)); c.g.position.y = p.y; } } }
    c.beat += dt*(2+s*2); u.legs.forEach(([l,k]) => l.rotation.x = s > .5 ? Math.sin(c.beat*1.2)*.7*k : 0); u.tail.rotation.z = Math.sin(c.beat*.9)*.35; u.head.rotation.y = s > .5 ? 0 : Math.sin(c.beat*.31)*.4; });
  // pigeons scatter when someone comes close
  for (const b of birds) { if (!b.fly && mode === 'walk' && b.g.position.distanceTo(pos) < 5) { b.fly = .01; b.dir = Math.atan2(b.g.position.x-pos.x,b.g.position.z-pos.z)+(Math.random()-.5); }
    if (b.fly) { b.fly += dt; const k = Math.min(1,b.fly/7), r = Math.sin(k*Math.PI)*24, a = b.dir+k*3; const ox = b.g.position.x, oz = b.g.position.z; b.g.position.set(b.home.x+Math.sin(a)*r,Math.sin(k*Math.PI)*13,b.home.z+Math.cos(a)*r); b.g.rotation.y = Math.atan2(-(b.g.position.x-ox),-(b.g.position.z-oz)); b.wings.forEach((p,i) => p.rotation.z = Math.sin(t*26+b.seed)*(i?1:-1)*.9); if (k === 1) { b.fly = 0; b.g.position.copy(b.home); } }
    else { b.wings.forEach((p,i) => p.rotation.z = i ? -1.35 : 1.35); b.g.rotation.x = Math.max(0,Math.sin(t*2+b.seed))*-.25; } }
  { const p = flagGeo.attributes.position; for (let i=0;i<p.count;i++) { const k = (p.getX(i)+3.3)/6.6; p.setZ(i,Math.sin(k*7-t*4)*.55*k); } p.needsUpdate = true; }
  runWater(calm ? 1 : t);
  if (endT > 0) { const was = endT; endT -= dt; if ((was/.55|0) !== (endT/.55|0)) firework(); if (endT <= 0) $('labels').hidden = mode !== 'orbit' || !!cardKind; }
  for (let i=booms.length;i--;) { const b = booms[i], p = b.m.geometry.attributes.position; b.t += dt; b.v.forEach((v,j) => { v.y -= 5*dt; v.multiplyScalar(1-dt*.9); p.setXYZ(j,p.getX(j)+v.x*dt,p.getY(j)+v.y*dt,p.getZ(j)+v.z*dt); }); p.needsUpdate = true; b.m.material.opacity = Math.max(0,1-b.t/2.2); if (b.t > 2.2) { scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); booms.splice(i,1); } }
  if (hintT > 0) { hintT -= dt; ring.material.opacity = .25+.15*Math.sin(t*6); if (target) { const a = Math.atan2(target.g.position.x-pos.x,-(target.g.position.z-pos.z))+yaw; $('hint').firstElementChild.style.transform = `rotate(${a}rad)`; } if (hintT <= 0) { $('hint').hidden = true; ring.visible = false; target = null; } }
  // camera
  if (mode === 'walk') { const head = look.set(pos.x,pos.y+1.75,pos.z), c = Math.cos(pitch); want.set(head.x+Math.sin(yaw)*c*camDist,Math.max(.4,head.y+Math.sin(pitch)*camDist),head.z+Math.cos(yaw)*c*camDist); const k = Math.max(.16,clear(head,want)); camera.position.lerpVectors(head,want,k); camera.lookAt(head); guard.visible = k > .2; }
  else { idle += dt; if (idle > 4 && !calm) orb.yaw += dt*.05; const wide = camera.aspect < 1 ? 1.45 : 1, d = orb.dist*wide*(mode === 'title' ? .72 : 1), p = mode === 'title' ? .16 : orb.pitch, at = orb.at, y = mode === 'title' ? titleYaw(t) : orb.yaw; camera.position.set(at.x+Math.sin(y)*Math.cos(p)*d,at.y+Math.sin(p)*d,at.z+Math.cos(y)*Math.cos(p)*d); camera.lookAt(at.x,mode === 'title' ? 2 : at.y,at.z); }
  sky.position.copy(camera.position); torch.position.set(camera.position.x,pos.y+4.2,camera.position.z); torch.intensity = mode === 'walk' ? now.night*16 : 0;
  scene.fog.near = mode === 'walk' ? 130 : orb.dist+90; scene.fog.far = mode === 'walk' ? 620 : orb.dist+720;
  const near = mode === 'walk', S = near ? 75 : 190, foc = near ? pos : orb.at;
  if (shadowAt.distanceTo(foc) > (near ? 8 : 1) || mix < 1) { shadowAt.copy(foc); sun.target.position.copy(foc); sun.position.copy(foc).addScaledVector(now.dir,320); const c = sun.shadow.camera; c.left = c.bottom = -S; c.right = c.top = S; c.near = 10; c.far = 700; c.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; }
  if (!$('labels').hidden) { const used = []; [...$('labels').children].forEach((b,i) => { tmp.set(cats[i].x,cats[i].id === 'court' ? 26 : 9,-cats[i].y).project(camera); let x = (tmp.x+1)/2*innerWidth, y = (1-tmp.y)/2*innerHeight; const bw = b.offsetWidth/2+4; x = Math.max(bw+4,Math.min(innerWidth-bw-4,x)); y = Math.max(150,Math.min(innerHeight-40,y)); for (let k=0;k<8;k++) { const hit = used.find(u => Math.abs(u[0]-x) < u[2]+bw && Math.abs(u[1]-y) < 48); if (!hit) break; y = hit[1]+48; } used.push([x,y,bw]); b.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; b.style.visibility = tmp.z < 1 ? '' : 'hidden'; }); }
}
const titleYaw = t => calm ? -.42 : -.42+Math.sin(t*.09)*.2;
function size() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight,false); camera.aspect = innerWidth/innerHeight; camera.fov = camera.aspect < 1 ? 66 : 55; camera.updateProjectionMatrix(); }
addEventListener('resize', size); addEventListener('pagehide', save);
function frame(ms) { const dt = Math.min(.05,(ms-last)/1000||0); if (last && ms-last < 400) { frames++; slow += ms-last; if (frames === 60) { if (slow/60 > 30 && ratio > .8) { ratio = Math.max(.75,ratio*.75); size(); } frames = slow = 0; } } last = ms; step(dt,ms/1000); renderer.render(scene,camera); requestAnimationFrame(frame); }

async function load() {
  // palace.bin is palace.glb, gzipped
  const res = await fetch('./palace.bin'); if (!res.ok) throw Error(res.status); const parts = [], rd = res.body.getReader(); let got = 0;
  for (;;) { const {done,value} = await rd.read(); if (done) break; parts.push(value); got += value.length; $('bar').firstElementChild.style.width = Math.min(97,got/BYTES*100)+'%'; }
  let blobb = new Blob(parts); const magic = new Uint8Array(await blobb.slice(0,2).arrayBuffer());
  const buf = await (magic[0] === 0x1f && magic[1] === 0x8b ? new Response(blobb.stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(blobb)).arrayBuffer();
  const [gltf, walls] = await Promise.all([new GLTFLoader().parseAsync(buf,''), fetch('./colliders.json').then(r => r.json())]);
  boxes = walls.boxes; posts = walls.posts;
  gltf.scene.traverse(o => { if (o.isMesh) { dress(o.material); o.receiveShadow = true; o.castShadow = !['paving','grass','water','lamp'].includes(o.material.name); } }); scene.add(gltf.scene);
}
const BYTES = 3820000;
paint(); size(); applyLook(1); refreshEnv();
load().then(() => { $('bar').hidden = true; $('play').hidden = $('tour').hidden = false; renderer.shadowMap.needsUpdate = true; requestAnimationFrame(frame); document.body.dataset.ready = 1; })
  .catch(e => { console.error(e); $('bar').hidden = true; $('intro').textContent = w.fail; });
if (new URLSearchParams(location.search).has('debug')) window.game = {spawn, setTime, setMode, step, pos, herd, orb, collide, renderer, call, found:() => found, set:(y,p) => { yaw = y; pitch = p; }};
