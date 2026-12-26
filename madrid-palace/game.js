import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {words} from './text.js';
import {kings, spots} from './places.js';
import { entrance } from './entrance.js';
import {photos} from './photos.js';

const $ = id => document.getElementById(id), V3 = THREE.Vector3;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const store = {get(k){try{return localStorage.getItem('palace-'+k)}catch{return null}},set(k,v){try{localStorage.setItem('palace-'+k,v)}catch{}}};
let lang = store.get('lang') === 'es' ? 'es' : 'zh', w = words[lang];
let mode = 'title', slot = 1, here = 'palace', hintT = 0, idle = 9,   // here: the stop shown in the dock
  seen = new Set((store.get('seen') || '').split(',').filter(Boolean));

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({canvas:$('view'), antialias:true, powerPreference:'high-performance'});
let ratio = Math.min(devicePixelRatio, 2);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, .2, 1500);
scene.fog = new THREE.Fog('#fff', 160, 700);
const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#a08a70', 1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .12;
scene.add(sun, sun.target, hemi);
const glow = [[-26,-94],[24,-94],[-26,-132],[24,-132]].map(([x,y]) => { const l = new THREE.PointLight('#ffc070', 0, 34, 1.6); l.position.set(x, 6.5, -y); scene.add(l); return l; });

const torch = new THREE.PointLight('#ffd9a0', 0, 14, 1.4); scene.add(torch);
const U = {night:{value:0}};
const skyU = {top:{value:new THREE.Color()}, low:{value:new THREE.Color()}, sun:{value:new V3()}, tint:{value:new THREE.Color()}, night:U.night};
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 20), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false, fog:false, uniforms:skyU,
  vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;uniform vec3 top,low,sun,tint;uniform float night;
  float h(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(vec3(i,0)),h(vec3(i+vec2(1,0),0)),f.x),mix(h(vec3(i+vec2(0,1),0)),h(vec3(i+1.,0)),f.x),f.y);}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sun),0.);
  vec3 c=mix(low,top,pow(y,.55));c+=tint*(pow(s,6.)*.35+pow(s,60.)*.5+smoothstep(.9997,.99995,s)*8.);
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
  {dir:[.8,-.42,.36], sun:C('#ffc79a'), i:3.0, top:C('#5b86bd'), low:C('#f6c9b4'), mist:C('#dfcbbf'), hemi:.55, env:.5, night:.12, ex:.95},
  {dir:[.35,-.6,.85], sun:C('#fff0d8'), i:4.4, top:C('#1f5fb4'), low:C('#b4d2ea'), mist:C('#b6c6d1'), hemi:.45, env:.5, night:0, ex:.8},
  {dir:[-.72,-.62,.3], sun:C('#ffae6e'), i:3.9, top:C('#4a68ad'), low:C('#f5b48c'), mist:C('#e1bfa0'), hemi:.5, env:.5, night:.22, ex:.95},
  {dir:[-.5,-.6,.6], sun:C('#7f9be0'), i:.5, top:C('#060b22'), low:C('#1d2450'), mist:C('#081449'), hemi:.42, env:.35, night:1, ex:1.1}];
const now = {dir:new V3(), sun:new THREE.Color(), top:new THREE.Color(), low:new THREE.Color(), mist:new THREE.Color()};
let mix = 1, from = null, envAge = 0;
function applyLook(k) {
  const b = looks[slot], a = from || b, L = (p) => a[p] + (b[p]-a[p])*k;
  now.dir.set(...b.dir); if (from) now.dir.set(...a.dir).lerp(new V3(...b.dir), k); now.dir.set(now.dir.x, now.dir.z, -now.dir.y).normalize();
  for (const p of ['sun','top','low','mist']) now[p].copy(a[p]).lerp(b[p], k);
  for (const p of ['i','hemi','env','night','ex']) now[p] = L(p);
  sun.color.copy(now.sun); sun.intensity = now.i; hemi.intensity = now.hemi; hemi.color.copy(now.top).lerp(C('#fff2e0'), .72);
  skyU.top.value.copy(now.top); skyU.low.value.copy(now.low); skyU.sun.value.copy(now.dir); skyU.tint.value.copy(now.sun).multiplyScalar(1-now.night*.8);
  scene.fog.color.copy(now.mist);   // the horizon as it looks after tone mapping
  scene.environmentIntensity = now.env; U.night.value = now.night; renderer.toneMappingExposure = now.ex;
  glow.forEach(l => l.intensity = now.night > .5 ? 90*now.night : 0); renderer.shadowMap.needsUpdate = true;
}
function setTime(i) {
  if (i === slot && mix >= 1) return;
  from = {dir:[now.dir.x, -now.dir.z, now.dir.y], sun:now.sun.clone(), top:now.top.clone(), low:now.low.clone(), mist:now.mist.clone(), i:now.i, hemi:now.hemi, env:now.env, night:now.night, ex:now.ex};
  slot = i; mix = 0; paintTimes();
}

// stone coursing, paving joints and floodlight are computed from world position
function dress(m) {
  if (m.userData.dressed) return; m.userData.dressed = true;
  const n = m.name; m.side = THREE.FrontSide; m.customProgramCacheKey = () => n;   // the patches differ only by closure
  if (n === 'glass') { m.emissive = C('#ffb35a'); m.onBeforeCompile = s => { s.uniforms.uN = U.night; s.vertexShader = s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform float uN;').replace('#include <emissivemap_fragment>','vec3 g=floor(vW/vec3(5.,5.5,5.));totalEmissiveRadiance*=smoothstep(.15,1.,uN)*step(.45,fract(sin(dot(g,vec3(12.9,78.2,37.7)))*4375.5))*1.1;'); }; return; }
  if (n === 'tube') { m.emissive = C('#ffe9c8'); m.emissiveIntensity = 1.6; return; }
  if (n === 'lamp') { m.emissive = C('#ffc873'); m.onBeforeCompile = s => { s.uniforms.uN = U.night; s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uN;').replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=uN*3.;'); }; return; }
  if (n === 'water') { m.color = C('#1d4a4c'); m.roughness = .06; m.onBeforeCompile = s => { s.uniforms.uT = clockU; s.vertexShader = worldVertex(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW,vN;uniform float uT;').replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {vec2 p=vW.xz;vec2 g=vec2(cos(p.x*2.1+uT*1.3+sin(p.y*1.7))+.6*cos(p.x*5.3-uT*2.+p.y*3.),cos(p.y*2.4-uT*1.1+sin(p.x*1.3))+.6*cos(p.y*4.7+uT*1.7-p.x*2.));normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x*.035,1.,-g.y*.035)),0.)).xyz);}`); }; return; }
  // size of a block, tone variation, joint depth, grain
  const course = {stone:[1.7,.62,.10,1,.5], granite:[2.3,1.1,.13,1,.9], paving:[1.35,.9,.10,1,.7], band:[1.35,.9,.14,1,.7], brick:[.29,.085,.3,.7,.5], plaster:[0,0,0,0,.35], ochre:[0,0,0,0,.35], rose:[0,0,0,0,.35], cream:[0,0,0,0,.35], lead:[1.1,60,.06,1,.25], slate:[.32,.22,.3,.6,.4], tile:[.24,.42,.4,1,.6], grass:[0,0,0,0,1.6], soil:[0,0,0,0,1.5], timber:[0,0,0,0,.6], cork:[0,0,0,0,2.4], petal:[0,0,0,0,.4], blush:[0,0,0,0,.4], hedge:[0,0,0,0,3], carved:[0,0,0,0,.5], bronze:[0,0,0,0,.35], bark:[0,0,0,0,2]}[n];
  if (!course) return;
  m.onBeforeCompile = s => {
    s.uniforms.uN = U.night; s.vertexShader = worldVertex(s.vertexShader);
    const [bw,bh,tone,joint,grain] = course, f = v => Number(v).toFixed(3), lit = ['stone','granite','carved'].includes(n) ? 1 : ['plaster','ochre','rose','cream','brick'].includes(n) ? .22 : n === 'bronze' ? .6 : ['paving','band'].includes(n) ? .1 : 0;
    s.fragmentShader = s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vW,vN;uniform float uN;float hh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*43.7);}
      float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}
      float relief;
      vec2 facePlane(){vec3 a=abs(vN);return a.y>.75?vW.xz:(a.x>a.z?vW.zy:vW.xy);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      {vec2 p=facePlane();float near=clamp(1.-length(vViewPosition)/38.,0.,1.);
       float big=nn(p*.22)*.6+nn(p*.9)*.4,fine=nn(p*7.)*.5+nn(p*23.)*.3+nn(p*61.)*.2;
       relief=fine*${f(.006*grain)}*near;
       diffuseColor.rgb*=(.86+.28*big)*(1.+(fine-.5)*${f(.34*Math.min(1.5,grain))}*(.35+.65*near));
       ${lit === 1 ? 'float run=nn(vec2(p.x*2.6,p.y*.16))*nn(vec2(p.x*9.,p.y*.5));if(abs(vN.y)<.6)diffuseColor.rgb*=mix(vec3(1.),vec3(.86,.84,.80),smoothstep(.4,.75,run));' : ''}
       ${n === 'grass' ? 'diffuseColor.rgb*=.75+.5*nn(p*1.7);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.12,.7),nn(p*.13));' : ''}
       ${bw ? `vec2 q=p/vec2(${f(bw)},${f(bh)}),aw=max(fwidth(q),1e-5);${n === 'tile' || n === 'lead' ? '' : 'q.x+=.5*mod(floor(q.y),2.);'}vec2 id=floor(q),fq=abs(fract(q)-.5);
       float seen=clamp(1.3-max(aw.x,aw.y)*2.2,0.,1.);vec2 e=vec2(.006/${f(bw)},.006/${f(bh)})+aw*.7;float j=max(smoothstep(.5-e.x*1.6,.5-e.x*.2,fq.x),smoothstep(.5-e.y*1.6,.5-e.y*.2,fq.y))*seen;
       diffuseColor.rgb*=1.+(hh(id+7.)-.5)*${f(tone*2)}*seen;diffuseColor.rgb*=1.-j*${f(.33*joint)};relief-=j*.006*near;` : ''}}`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      {vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);vec2 dh=vec2(dFdx(relief),dFdy(relief));vec3 g=sign(det)*(dh.x*r1+dh.y*r2);normal=normalize(abs(det)*normal+g);}`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      ${lit ? `totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.68,.36)*smoothstep(.3,1.,uN)*${f(lit)}*(${lit < 1 ? '1.' : '.14+.85*exp(-max(vW.y,0.)/13.)*(1.-.75*step(.6,abs(vN.y)))'});` : ''}`);
  };
}
const clockU = {value:0};
const worldVertex = v => v.replace('#include <common>','#include <common>\nvarying vec3 vW,vN;').replace('#include <begin_vertex>',`#include <begin_vertex>
  #ifdef USE_INSTANCING
  vW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
  #else
  vW=(modelMatrix*vec4(position,1.)).xyz;vN=normal;
  #endif`);

/* ---------- trees: branches and leaf cards, instanced ---------- */
function leafTexture(pine) {
  const c = document.createElement('canvas'), k = c.getContext('2d'); c.width = c.height = 256; let a = pine ? 5 : 9; const rnd = () => (a = (a*16807)%2147483647)/2147483647;
  for (let i=0;i<(pine?330:190);i++) { const t = rnd()*6.283, q = Math.sqrt(rnd())*(pine?104:100), x = 128+Math.cos(t)*q, y = 128+Math.sin(t)*q, l = 105+rnd()*150|0; k.save(); k.translate(x,y); k.rotate(pine ? t+rnd()-.5 : rnd()*6.283); k.fillStyle = `rgb(${l*.86|0},${l},${l*.7|0})`; k.beginPath(); k.ellipse(0,0,pine?17:12,pine?1.9:5.6,0,0,7); k.fill(); k.restore(); }
  const id = k.getImageData(0,0,256,256), px = id.data; for (let i=0;i<px.length;i+=4) if (px[i+3] < 250) { px[i] = 150; px[i+1] = 178; px[i+2] = 122; }   // no dark fringe in the mipmaps
  const t = new THREE.DataTexture(px,256,256); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function plant(list) {
  const rnd = (() => { let a = 77; return () => (a = (a*16807)%2147483647)/2147483647; })(), kinds = [0,1,2];   // 2 = a second broadleaf shape
  const bark = mat('#4b3d31',1), leaves = [0,1].map(k => { const m = new THREE.MeshStandardMaterial({map:leafTexture(k), alphaTest:.42, side:THREE.DoubleSide, roughness:1, vertexColors:true, color:k ? '#7d9c5f' : '#a9c46c'});
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); }; m.customProgramCacheKey = () => 'leaf'; return m; });
  for (const kind of kinds) {
    const P = [], N = [], UV = [], K = [], add = (c,size,n,shade) => { const u = new V3(rnd()-.5,rnd()-.5,rnd()-.5).normalize(), v = new V3().crossVectors(n,u).normalize(); u.crossVectors(v,n).normalize(); u.lerp(n,(rnd()-.5)*.9).normalize();
      const q = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) => c.clone().addScaledVector(u,a*size).addScaledVector(v,b*size)), uv = [[0,0],[1,0],[1,1],[0,1]]; for (const i of [0,1,2,0,2,3]) { P.push(...q[i].toArray()); N.push(...n.toArray()); UV.push(...uv[i]); K.push(shade,shade,shade); } };
    if (kind === 1) for (let i=0;i<150;i++) { const y = .1+.88*(i/150), R = .17*Math.pow(1-(y-.1)/.92,.75)+.012, a = i*2.39996; add(new V3(Math.cos(a)*R*.8,y,Math.sin(a)*R*.8), .055+R*.3, new V3(Math.cos(a),.35,Math.sin(a)).normalize(), .5+.5*rnd()); }
    else { const L = Array.from({length:7},(_,i) => { const a = i*2.4+kind, q = i ? .2 : 0; return [new V3(Math.cos(a)*q,.62+(i%3)*.09-(i ? .05 : -.08)+rnd()*.05,Math.sin(a)*q), .17+rnd()*.05]; });
      for (let i=0;i<190;i++) { const [c,R] = L[i%7], n = new V3(rnd()-.5,(rnd()-.42),rnd()-.5).normalize(), o = c.clone().addScaledVector(n,R*(.72+.35*rnd())), up = o.clone().sub(new V3(0,.6,0)).normalize().lerp(n,.4).normalize(); add(o, .075+rnd()*.03, up, .42+.58*Math.max(0,Math.min(1,(o.y-.45)/.45))*(.75+.25*rnd())); } }
    const g = new THREE.BufferGeometry(); for (const [k,a,n] of [['position',P,3],['normal',N,3],['uv',UV,2],['color',K,3]]) g.setAttribute(k,new THREE.Float32BufferAttribute(a,n));
    const B = [], seg = (a,b,r0,r1) => { const d = b.clone().sub(a), c = new THREE.CylinderGeometry(r1,r0,d.length(),7,1,true).toNonIndexed(); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0,1,0),d.normalize())); c.translate(...a.clone().add(b).multiplyScalar(.5).toArray()); B.push(c); };
    if (kind === 1) seg(new V3(0,-.05,0),new V3(0,.35,0),.022,.015); else { seg(new V3(0,-.05,0),new V3(.01,.38,0),.03,.02); for (let i=0;i<5;i++) { const a = i*1.257+kind; seg(new V3(.01,.36,0),new V3(Math.cos(a)*.17,.6+.05*(i%2),Math.sin(a)*.17),.016,.005); } }
    const tg = new THREE.BufferGeometry(); for (const [k,n] of [['position',3],['normal',3]]) tg.setAttribute(k,new THREE.Float32BufferAttribute(B.flatMap(b => [...b.attributes[k].array]),n));
    for (const park of [0,1,2]) { const T = list.filter(([x,y,,,k]) => (x < -385 ? 2 : x < -90 ? 1 : 0) === park && (k ? 1 : ((x*3+y*5|0)&1)*2) === kind); if (!T.length) continue;
      const a = new THREE.InstancedMesh(g,leaves[kind === 1 ? 1 : 0],T.length), b = new THREE.InstancedMesh(tg,bark,T.length), o = new THREE.Object3D();
      T.forEach(([x,y,z,h,k],i) => { o.position.set(x,z,-y); o.rotation.y = x*1.7+y; const w = h*(k ? 1 : 1.05+.25*rnd()); o.scale.set(w,h*(k ? 1.15 : 1.05),w); o.updateMatrix(); a.setMatrixAt(i,o.matrix); b.setMatrixAt(i,o.matrix); a.setColorAt(i,new THREE.Color().setHSL(.23+rnd()*.05,.2+.3*rnd(),.72+.24*rnd())); });
      for (const q of [a,b]) { q.castShadow = q.receiveShadow = true; q.computeBoundingSphere(); scene.add(q); } }
  }
}
// Close views: the full carving of a work is fetched when a visitor comes near and stands in for its light copy.
const works = [], fine = {}, NONE = new THREE.Matrix4().makeScale(0,0,0);
async function carving(name) {
  const r = await fetch(`./carved/${name}.bin`); if (!r.ok) throw Error(r.status); let b = await r.arrayBuffer(); const h = new Uint8Array(b,0,2);
  if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [n,t] = new Uint32Array(b,0,2), k = new Float32Array(b,8,1)[0], g = new THREE.BufferGeometry(); let o = 12; const pad = v => v+(4-v%4)%4;
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(b,o,n*4),4),3,0,true)); o += n*8;
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b,o,n*3),3,true)); o += pad(n*3);
  const ao = new Uint8Array(b,o,n), c = new Uint8Array(n*4); for (let i=0;i<n;i++) { c[i*4] = c[i*4+1] = c[i*4+2] = ao[i]; c[i*4+3] = 255; } o += pad(n);
  g.setAttribute('color', new THREE.BufferAttribute(c,4,true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b,o,t*3),1)); g.computeBoundingSphere(); return {g, k};
}
function refine() {
  const zoom = Math.tan(camera.fov*Math.PI/360)/.6, f = camera.getWorldDirection(new THREE.Vector3());
  const want = works.map(q => { const v = q.p.clone().sub(camera.position), d = v.length(); return [q, (d*zoom+(v.dot(f) < 0 ? 12 : 0))/(q.name === 'horse' || q.name === 'conchas' ? 2 : 1)]; }).filter(q => q[1] < 34).sort((a,b) => a[1]-b[1]).slice(0,innerWidth < 700 ? 4 : 7).map(q => q[0]);
  let changed = false;
  for (const q of works) {
    const on = want.includes(q), f = fine[q.name];
    if (on && !f) { fine[q.name] = {}; carving(q.name).then(c => { fine[q.name] = c; }, e => { console.warn('carving', q.name, e); }); }
    if (on && f?.g && !q.mesh) { q.mesh = new THREE.Mesh(f.g, q.mat.userData.solid ||= Object.assign(q.mat.clone(), {name:q.mat.name, userData:{}, shadowSide:THREE.DoubleSide})); if (!q.mesh.material.userData.dressed) dress(q.mesh.material); q.mesh.position.set(q.p.x,q.y,q.p.z); q.mesh.rotation.y = q.a; q.mesh.scale.setScalar(f.k*q.c); q.mesh.castShadow = q.mesh.receiveShadow = true; }
    const show = on && !!q.mesh; if (show === !!q.on) continue;
    q.on = show; changed = true; if (show) scene.add(q.mesh); else q.mesh.removeFromParent(); q.im.setMatrixAt(q.i, show ? NONE : q.m); q.im.instanceMatrix.needsUpdate = true;
  }
  if (changed) renderer.shadowMap.needsUpdate = true;
}
function placeStatues(root, list) {
  const stone = new THREE.MeshStandardMaterial({color:'#cfc6b4', roughness:.88, vertexColors:true}), metal = new THREE.MeshStandardMaterial({color:'#5d7768', roughness:.45, metalness:.45, vertexColors:true}); stone.name = 'carved'; metal.name = 'bronze'; dress(stone); dress(metal);
  const src = {}; root.traverse(o => { if (o.isMesh && o.material.name === 'carved') src[o.name] = o; });
  const groups = {}; for (const q of list) (groups[q[0]+'|'+q[6]] ||= []).push(q);
  for (const [k,l] of Object.entries(groups)) { const [name,b] = k.split('|'), o = src[name]; if (!o) { console.error('no carving', name); continue; } o.updateMatrixWorld(true); const im = new THREE.InstancedMesh(o.geometry,+b ? metal : stone,l.length), h = new THREE.Object3D();
    l.forEach(([,x,y,z,a,c],i) => { h.position.set(x,z,-y); h.rotation.set(0,a*Math.PI/180,0); h.scale.setScalar(c); h.updateMatrix(); im.setMatrixAt(i,h.matrix.clone().multiply(o.matrixWorld)); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
    if (!name.endsWith('_far')) l.forEach(([,x,y,z,a,c],i) => { const m = new THREE.Matrix4(); im.getMatrixAt(i,m); works.push({name, im, i, m, mat:im.material, p:new THREE.Vector3(x,z+c,-y), y:z, a:a*Math.PI/180, c}); }); }
  Object.values(src).forEach(o => o.removeFromParent());
}

/* ---------- small things ---------- */
const mat = (c, r=.8, m=0) => new THREE.MeshStandardMaterial({color:c, roughness:r, metalness:m});
function part(parent, geo, m, x=0, y=0, z=0, sx=1, sy=1, sz=1) { const o = new THREE.Mesh(geo, m); o.position.set(x,y,z); o.scale.set(sx,sy,sz); parent.add(o); return o; }
const ball = new THREE.SphereGeometry(1, 18, 12), tube = new THREE.CylinderGeometry(1, 1, 1, 14), cube = new THREE.BoxGeometry(1,1,1);

/* ---------- flag, clock, fountains, pigeons ---------- */
const flagGeo = new THREE.PlaneGeometry(6.6, 4.4, 16, 6); { const c = [], p = flagGeo.attributes.position; for (let i=0;i<p.count;i++) c.push(...(Math.abs(p.getY(i)) > 1.2 ? C('#b3101f') : C('#f7b500')).toArray()); flagGeo.setAttribute('color', new THREE.Float32BufferAttribute(c,3)); }
const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.9})); flag.position.set(-7.6,45.6,64); scene.add(flag);
const pole = new THREE.Mesh(tube, mat('#e8e4da',.4)); pole.position.set(-11,43,64); pole.scale.set(.09,10.5,.09); scene.add(pole);
const hands = [[.95,.13],[1.3,.085]].map(([l,t]) => { const g = new THREE.Group(); part(g,cube,mat('#17151a'),0,l/2-.15,0,t,l,.05); g.position.set(0,33.2,67.68); scene.add(g); return g; });
const clockFmt = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'numeric',minute:'numeric',hour12:false});
function setClock() { const [h,m] = clockFmt.format(new Date()).split(':').map(Number); hands[0].rotation.z = -(h%12+m/60)*Math.PI/6; hands[1].rotation.z = -m*Math.PI/30; }
setClock(); setInterval(setClock, 15000);
const jets = [[0,115,3.6,2.2,1.9],[-210,-5,-16,4,4.5],[-275,-5,-18.3,2.6,3.2],[-545,-30,-23.8,17,5]], N = 170, drops = new THREE.BufferGeometry(), dp = new Float32Array(jets.length*N*3); drops.setAttribute('position', new THREE.BufferAttribute(dp,3));
const spray = new THREE.Points(drops, new THREE.PointsMaterial({color:'#e8f6ff', size:.16, transparent:true, opacity:.75, depthWrite:false})); spray.frustumCulled = false; scene.add(spray);
function runWater(t) { jets.forEach(([x,y,z,h,r],j) => { for (let i=0;i<N;i++) { const k = (i*.61803+t*.7)%1, a = i*i*1.713, o = (j*N+i)*3; dp[o] = x+Math.cos(a)*r*k; dp[o+1] = z+h*(1.6*k-2.9*k*k)*(1-.15*(i%3)); dp[o+2] = -y+Math.sin(a)*r*k; } }); drops.attributes.position.needsUpdate = true; }
const birds = Array.from({length:22}, (_,i) => { const g = new THREE.Group(), m = mat(i%4 ? '#7d8593' : '#e6e3de'); part(g,ball,m,0,.14,0,.08,.08,.15); part(g,ball,mat('#4d5668'),0,.25,-.12,.05,.05,.055); const wings = [-1,1].map(s => { const p = new THREE.Group(); p.position.set(s*.05,.18,0); part(p,cube,m,s*.13,0,.02,.26,.015,.15); g.add(p); return p; });
  const h = i < 14 ? [-14+Math.random()*16,-112+Math.random()*14] : [112+Math.random()*14,-1+Math.random()*4]; g.position.set(h[0],0,-h[1]); g.rotation.y = Math.random()*6; g.scale.setScalar(1.5); scene.add(g); return {g, wings, home:g.position.clone(), fly:0, seed:Math.random()*6}; });

// peacocks stroll on the lawn of the Campo del Moro
const peacocks = Array.from({length:7}, (_,i) => { const g = new THREE.Group(), blue = mat('#12439a',.35,.35), green = mat('#1d6a4a',.5,.3), brown = mat('#6d5b45'), eye = mat('#2f7fae',.4,.3), gold = mat('#c79a3d',.5,.3); g.rotation.order = 'YXZ';
  part(g,ball,blue,0,.55,0,.14,.16,.26); part(g,ball,brown,0,.58,.12,.15,.11,.24); const n = part(g,tube,blue,0,.82,-.24,.05,.46,.05); n.rotation.x = -.3; part(g,ball,blue,0,1.07,-.32,.055,.06,.075); const k = part(g,ball,gold,0,1.05,-.41,.014,.014,.04); for (const s of [-1,0,1]) { const c = part(g,cube,blue,s*.03,1.17,-.3,.008,.11,.008); c.rotation.z = -s*.3; part(g,ball,blue,s*.05,1.22,-.3,.014,.014,.014); }
  const t = part(g,ball,green,0,.42,.85,.16,.06,.75); t.rotation.x = .16; for (let j=0;j<16;j++) { const z = .45+j*.07; part(g,ball,j%2 ? eye : gold,(j%4-1.5)*.075,.5-(z-.4)*.17+.03,z,.028,.014,.034); }
  const legs = [-1,1].map(s => part(g,tube,gold,s*.06,.22,.02,.012,.44,.012)); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.scale.setScalar(1.25); scene.add(g); return {g, legs, x:[-245,-240,-232,-170,-160,-145,-187][i], y:[-6,-3,-7,-4,-6,-4,64][i], a:i*1.3, seed:i*2.1}; });
function strut(dt, t) { for (const p of peacocks) { const go = Math.sin(t*.35+p.seed) > .1; if (go) { p.a += Math.sin(t*.21+p.seed*3)*dt*.7; p.home ||= [p.x,p.y]; const dx = p.home[0]-p.x, dy = p.home[1]-p.y; if (Math.hypot(dx,dy) > 2.5) p.a += Math.atan2(Math.sin(Math.atan2(-dx,dy)-p.a),Math.cos(Math.atan2(-dx,dy)-p.a))*dt*2; p.x -= Math.sin(p.a)*dt*.45; p.y += Math.cos(p.a)*dt*.45; }
  p.g.position.set(p.x,ground(p.x,p.y),-p.y); p.g.rotation.y = p.a; p.g.rotation.x = go ? 0 : Math.max(0,Math.sin(t*.8+p.seed))*-.12; p.legs.forEach((l,i) => l.rotation.x = go ? Math.sin(t*7+i*Math.PI)*.4 : 0); } }

const desk = entrance(scene,mat,part);

/* ---------- movement ---------- */
let boxes = [], posts = [];
const pos = new V3(0,0,128), vel = new V3(); let zoomK = 1, tapAt = null, yaw = 0, pitch = .16, vy = 0, stride = 0;   // yaw 0 looks north
const orb = {yaw:.95, pitch:.36, dist:300, at:new V3(0,8,20)};
const R = .42, edges = [{x0:-84.2, x1:226, y0:-262, y1:154}, {x0:-700, x1:-103, y0:-176, y1:152}];   // the plateau, and the gardens and river below
const clamp = t => Math.max(0,Math.min(1,t)), LOW = -86;
const ground = (x, y) => x > LOW ? 0 : x < -352 && x > -381 ? -23.95 : -24+18*clamp((x+150)/64)**1.6+.6*Math.sin(x*.07)*Math.cos(y*.05)*clamp((x+332)/16)+30*clamp((-x-680)/330)**1.5*(.65+.35*Math.sin(y*.009+1));   // same as land() in build.py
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
  const edge = edges[p.x < LOW ? 1 : 0]; p.x = Math.max(edge.x0,Math.min(edge.x1,p.x)); p.z = Math.max(-edge.y1,Math.min(-edge.y0,p.z));
}
function floor(p) { let f = ground(p.x,-p.z); for (const [a,b,c,d,h] of boxes) if (h < 1.4 && p.y >= h-.06 && p.x > a && p.x < c && -p.z > b && -p.z < d) f = Math.max(f,h); return f; }
function clear(a, b) { const n = 26; for (let i=1;i<=n;i++) { const k = i/n, x = a.x+(b.x-a.x)*k, y = a.y+(b.y-a.y)*k, z = -(a.z+(b.z-a.z)*k); for (const q of boxes) if (q[4] > y && q[4] > 2 && x > q[0]-.3 && x < q[2]+.3 && z > q[1]-.3 && z < q[3]+.3) return (i-1)/n; } return 1; }
const keys = new Set(), stick = {x:0,y:0};
addEventListener('keydown', e => { if (e.ctrlKey||e.metaKey||e.altKey) return; const k = e.code; if (/^Arrow/.test(k) && mode !== 'title' && $('list').hidden) e.preventDefault(); if (e.repeat) return; keys.add(k); if (k === 'Escape') { if (!$('list').hidden || !$('more').hidden) shut(); else if (study) leaveStudy(); else if (!$('info').hidden) closeInfo(); } });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); stick.x = stick.y = 0; });
const view = $('view'), fingers = new Map(); let pinch = 0;
view.addEventListener('pointerdown', e => { document.activeElement?.blur?.(); view.setPointerCapture(e.pointerId); fingers.set(e.pointerId,[e.clientX,e.clientY]); pinch = 0; shut(); tapAt = fingers.size === 1 ? [e.clientX,e.clientY,performance.now()] : null; });
view.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) { hover(e); return; } if (tapAt && Math.hypot(e.clientX-tapAt[0],e.clientY-tapAt[1]) > 8) tapAt = null; const dx = e.clientX-f[0], dy = e.clientY-f[1]; f[0] = e.clientX; f[1] = e.clientY;
  if (fingers.size > 1) { const [a,b] = [...fingers.values()], d = Math.hypot(a[0]-b[0],a[1]-b[1]); if (pinch) zoom(pinch/d); pinch = d; return; }
  if (study) { study.yaw -= dx*.007; study.pitch = Math.max(-.6,Math.min(1.1,study.pitch+dy*.005)); return; }
  if (mode === 'walk') { const k = -.0036/zoomK; yaw -= dx*k; pitch = Math.max(-1.3,Math.min(1.1,pitch+dy*k*.85)); } else { orb.yaw -= dx*.005; orb.pitch = Math.max(.06,Math.min(1.35,orb.pitch+dy*.004)); idle = 0; } });
for (const n of ['pointerup','pointercancel']) view.addEventListener(n, e => { fingers.delete(e.pointerId); pinch = 0; if (n === 'pointerup' && tapAt && performance.now()-tapAt[2] < 450) { const id = pick(e.clientX,e.clientY); if (id) openSpot(id); else if (!$('info').hidden) closeInfo(); } tapAt = null; });
view.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY*.001)); }, {passive:false});
function zoom(k) { if (study) { study.k = Math.max(.28,Math.min(2.4,study.k*k)); return; } if (mode === 'walk') { zoomK = Math.max(1,Math.min(5,zoomK/k)); size(); } else orb.dist = Math.max(70,Math.min(420,orb.dist*k)); }
const pad = $('pad'), knob = pad.firstElementChild; let padId = null;
const padMove = e => { const b = pad.getBoundingClientRect(); let x = (e.clientX-b.left)/b.width*2-1, y = (e.clientY-b.top)/b.height*2-1; const q = Math.hypot(x,y); if (q > 1) { x /= q; y /= q; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x*40}px,${y*40}px)`; };
pad.addEventListener('pointerdown', e => { padId = e.pointerId; pad.setPointerCapture(padId); padMove(e); }); pad.addEventListener('pointermove', e => { if (e.pointerId === padId) padMove(e); });
for (const n of ['pointerup','pointercancel']) pad.addEventListener(n, () => { padId = null; stick.x = stick.y = 0; knob.style.transform = ''; });

/* ---------- guide ---------- */
const all = [...spots,...kings], byId = Object.fromEntries(all.map(q => [q.id,q])), L = q => q[lang === 'zh' ? 0 : 1], ray = new THREE.Raycaster(), box = new THREE.Box3(), tapV = new THREE.Vector2(); let current = null;
function pick(cx, cy) {
  if (mode === 'title') return null;
  tapV.set(cx/innerWidth*2-1,1-cy/innerHeight*2); ray.setFromCamera(tapV,camera); const o = ray.ray.origin, inYard = Math.abs(o.x) < 29 && Math.abs(o.z) < 29 && o.y < 24; let best = null, bd = 1e9;
  for (const q of all) for (const [a,b,c,d,e,f] of q.hit) { box.min.set(a,c,-e); box.max.set(d,f,-b); if (box.containsPoint(o)) continue; const h = ray.ray.intersectBox(box,tmp); if (!h) continue; let k = h.distanceTo(o); if (q.kind === 'sculpture') k -= 2.5; if (q.kind === 'garden') k += 500; if (k < bd) { bd = k; best = q.id; } }
  for (const q of boxes) if (q[4] > 6 && q[4] < 30) { box.min.set(q[0],0,-q[3]); box.max.set(q[2],q[4],-q[1]); if (box.containsPoint(o)) continue; const h = ray.ray.intersectBox(box,tmp); if (h && h.distanceTo(o) < (byId[best]?.kind === 'garden' ? bd-506 : bd-6)) return null; }
  return best === 'palace' && inYard ? 'patio' : best;
}
let hoverT = 0;
function hover(e) { if (e.pointerType !== 'mouse' || performance.now()-hoverT < 60) return; hoverT = performance.now(); const id = pick(e.clientX,e.clientY), t = $('tip'); view.style.cursor = id ? 'pointer' : ''; t.hidden = !id; if (id) { t.textContent = L(byId[id].name); t.style.transform = `translate(${Math.min(innerWidth-190,e.clientX+16)}px,${Math.min(innerHeight-50,e.clientY+18)}px)`; } }
view.addEventListener('pointerleave', () => $('tip').hidden = true);
function openSpot(id) {
  if (study && study.id !== id) leaveStudy();
  const q = byId[id], g = q.group === 'kings'; current = id; here = g ? 'kings' : id; seen.add(id); if (g) seen.add('kings'); store.set('seen',[...seen].join()); const p = g ? null : photos[id];
  shut(); $('info').hidden = false; $('info').scrollTop = 0; $('tip').hidden = $('hint').hidden = true;
  $('photo').hidden = !p; if (p) { const [img,a] = $('photo').children; img.src = p.src; img.alt = L(q.name); a.textContent = `${w.photo}: ${p.by}, ${p.lic}`; a.href = p.page; }
  $('ikind').textContent = w.kinds[q.kind]; $('iname').textContent = L(q.name); $('ialt').textContent = q.name[lang === 'zh' ? 1 : 0]; $('iwhen').textContent = L(q.when); $('itext').textContent = L(q.text); $('itip').hidden = !q.tip; if (q.tip) $('itip').lastElementChild.textContent = L(q.tip);
  $('imap').href = 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q.q); $('imap').textContent = w.map; paintActs(); paintDock(); showPads();
}
// One main action at a time: look closely at a sculpture, or else walk up to what was selected from afar.
function paintActs() {
  const q = byId[current]; if (!q) return; const l = q.kind === 'sculpture' ? around(q) : [], far = mode !== 'walk' || Math.hypot(pos.x-q.stop[0],-pos.z-q.stop[1]) > 12, a = $('istudy'), b = $('igo');
  a.textContent = study ? w.another : w.study; a.hidden = study ? l.length < 2 : !l.length; b.textContent = study ? w.leave : w.goThere; b.hidden = !study && !far; b.className = a.hidden && !study ? 'main' : ''; $('acts').hidden = a.hidden && b.hidden;
}
// Close look at a sculpture: the camera circles one work while its card stays open.
let study = null;
const TALL = {horse:4.1, lion:1.2, river:1.45, conchas:4.5};
function around(q) { if (q.id === 'kings') return kings.flatMap(around); const [x,y] = q.look, m = q.hit.map(b => [b[0]-1.5,b[1]-1.5,b[3]+1.5,b[4]+1.5]); return works.filter(v => m.some(b => v.p.x > b[0] && v.p.x < b[2] && -v.p.z > b[1] && -v.p.z < b[3]) && v.p.y > q.hit[0][2]-1).sort((a,b) => (TALL[b.name]||2)*b.c-(TALL[a.name]||2)*a.c || Math.hypot(a.p.x-x,-a.p.z-y)-Math.hypot(b.p.x-x,-b.p.z-y)); }
function examine() {
  const q = byId[current], l = around(q); if (!l.length) return; const i = study && study.id === current ? (study.i+1)%l.length : 0, v = l[i], h = (TALL[v.name] || 2.05)*v.c;
  study = {id:current, i, v, h, yaw:v.a+.4, pitch:-.05, k:1, wall:['evangelists','encarnacion','clock'].includes(current)}; paintActs(); $('info').classList.add('close'); $('info').scrollTop = 0; peek = 0; say(w.studyHint(touch)); $('tip').hidden = true;
}
function leaveStudy() { if (!study) return; study = null; paintActs(); $('info').classList.remove('close'); size(); }
function studyCamera(dt) {
  const s = study, wide = innerWidth > 700, d = s.h*(wide ? 1.3 : 1.95)*s.k, up = s.v.name === 'horse' ? .52 : .5, face = s.v.name === 'horse' ? .8 : s.v.name === 'river' ? .72 : .86;
  if (s.wall) s.yaw = Math.max(s.v.a-1,Math.min(s.v.a+1,s.yaw)); const at = look.set(s.v.p.x,s.v.y+s.h*(up+(face-up)*Math.max(0,Math.min(1,(1-s.k)/.6))),s.v.p.z);
  camera.position.set(at.x+Math.sin(s.yaw)*Math.cos(s.pitch)*d,Math.max(s.v.y+.25*s.v.c,at.y+Math.sin(s.pitch)*d),at.z+Math.cos(s.yaw)*Math.cos(s.pitch)*d); camera.lookAt(at);
}
// Keep the subject in the middle of the part of the screen that the card leaves free.
const shift = [0,0];
function aside(dt) {
  const r = $('info').getBoundingClientRect(), W = innerWidth, H = innerHeight, on = r.width && mode !== 'title', wide = W > 700, k = calm ? 1 : 1-Math.exp(-dt*7), X = on && wide ? (W-r.left)/2 : 0, Y = on && !wide ? (H-r.top-64)/2 : 0;
  shift[0] += (X-shift[0])*k; shift[1] += (Y-shift[1])*k; if (Math.abs(X-shift[0]) < .5) shift[0] = X; if (Math.abs(Y-shift[1]) < .5) shift[1] = Y;
  const key = [W,H,...shift].join(); if (key === aside.key) return; aside.key = key; if (shift[0] || shift[1]) camera.setViewOffset(W,H,...shift,W,H); else camera.clearViewOffset(); $('hint').style.left = W/2-shift[0]+'px';
}
function closeInfo() { current = null; leaveStudy(); $('info').hidden = true; showPads(); }
function goTo(id) { leaveStudy(); const q = byId[id], [x,y] = q.stop, [a,b,c] = q.look; zoomK = 1; size(); spawn(x,y,Math.atan2(-(a-x),b-y)); pitch = -Math.atan2(c-ground(x,y)-1.7,Math.hypot(a-x,b-y)); vel.set(0,0,0); setMode('walk'); }
function hop(d) { const q = spots[spots.findIndex(z => z.id === here)+d]; if (q) { goTo(q.id); openSpot(q.id); } }
function paintDock() { const i = spots.findIndex(q => q.id === here); $('where').textContent = L(spots[i].name); $('count').textContent = w.count(i+1,spots.length); $('prev').disabled = !i; $('next').disabled = i === spots.length-1; }
function paintList() {
  const row = q => { const b = document.createElement('button'); b.textContent = L(q.name); b.className = (seen.has(q.id) ? 'seen' : '')+(q.id === (current || here) ? ' on' : ''); b.onclick = () => { goTo(q.id); openSpot(q.id); }; return b; };
  const el = (t, x) => { const h = document.createElement(t); h.textContent = x; return h; }, more = document.createElement('details'); more.open = byId[current]?.group === 'kings'; more.append(el('summary',w.kings),...kings.map(row));
  $('rows').replaceChildren(...['building','sculpture','garden'].flatMap(k => [el('h3',w.kinds[k]),...spots.filter(q => q.kind === k).map(row),...(k === 'sculpture' ? [more] : [])]));
  $('done').textContent = w.seen(spots.filter(q => seen.has(q.id)).length,spots.length);
}
// The directory and the settings are never open together.
function shut() { for (const [p,b] of [['list','guide'],['more','set']]) { $(p).hidden = true; $(b).setAttribute('aria-expanded',false); } $('info').style.visibility = ''; showPads(); }
function toggle(p, b) { const open = $(p).hidden; shut(); if (!open) return; $(p).hidden = false; $(p).scrollTop = 0; $(b).setAttribute('aria-expanded',true); if (p === 'list') $('rows').querySelector('.on')?.scrollIntoView({block:'center'}); $('info').style.visibility = 'hidden'; $('hint').hidden = true; $('pad').hidden = true; }
function paintPins() {
  const el = $('labels'), most = innerWidth < 700 ? 3 : 5; if (el.childElementCount !== all.length || el.dataset.l !== lang) { el.dataset.l = lang; el.replaceChildren(...all.map(q => { const b = document.createElement('button'); b.textContent = L(q.name); b.onclick = () => openSpot(q.id); return b; })); }
  const inYard = Math.abs(camera.position.x) < 29 && Math.abs(camera.position.z) < 29, flying = mode === 'orbit', used = [], n = $('hint').hidden ? 0 : 1; if (n) used.push([$('hint').offsetLeft,$('hint').offsetTop+36,$('hint').offsetWidth/2]); const order = all.map((q,i) => { const [x,y,z] = q.pin; tmp.set(x,z,-y); return [q,el.children[i],tmp.distanceTo(camera.position),i]; }).sort((a,b) => a[2]-b[2]);
  for (const [q,b,d] of order) { const [x,y,z] = q.pin; tmp.set(x,z,-y); let ok = flying ? !q.group : q.group ? d < 26 : d < (q.far || 125) && d > 3; if (!flying && ok) ok = !!q.inside === inYard && clear(camera.position,tmp) > .97; if (ok) { tmp.project(camera); ok = tmp.z < 1 && Math.abs(tmp.x) < .97 && Math.abs(tmp.y) < .92; }
    if (ok) { let X = (tmp.x+1)/2*innerWidth, Y = (1-tmp.y)/2*innerHeight; b.style.display = ''; const W = b.offsetWidth/2+4; X = Math.max(W+4,Math.min(innerWidth-W-4,X)); Y = Math.max(innerWidth < 700 ? 124 : 132,Y); if (used.length >= most+n || used.some(u => Math.abs(u[0]-X) < u[2]+W && Math.abs(u[1]-Y) < 40)) ok = false; else { used.push([X,Y,W]); b.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; b.className = q.id === current ? 'on' : ''; } }
    b.style.display = ok ? '' : 'none'; }
}
$('info').querySelector('.x').onclick = closeInfo; $('istudy').onclick = examine; $('igo').onclick = () => { if (study) return leaveStudy(); const id = current; goTo(id); openSpot(id); };
$('prev').onclick = () => hop(-1); $('next').onclick = () => hop(1); $('guide').onclick = () => { paintList(); toggle('list','guide'); }; $('set').onclick = () => toggle('more','set'); for (const p of ['list','more']) $(p).querySelector('.x').onclick = shut;

const say = t => { $('hint').hidden = false; $('hint').textContent = t; hintT = 5; };
function spawn(x, y, a) { pos.set(x,ground(x,y),-y); collide(pos); yaw = a; pitch = .16; vy = 0; }
function showPads() { $('pad').hidden = mode !== 'walk' || !!study || innerWidth < 700 && !$('info').hidden; }
function setMode(m) { leaveStudy(); mode = m; $('start').hidden = m !== 'title'; $('top').hidden = $('dock').hidden = $('labels').hidden = m === 'title'; zoomK = 1; size(); $('orbit').textContent = m === 'walk' ? w.orbit : w.walk; paintActs(); showPads(); renderer.shadowMap.needsUpdate = true; shadowAt.set(1e9,0,0); if (m === 'orbit') { closeInfo(); shut(); say(w.overHint); idle = 0; } }
function paintTimes() { $('times').replaceChildren(...w.times.map((t,i) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed',i === slot); b.onclick = () => setTime(i); return b; })); }
function paint() {
  w = words[lang]; document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'es';
  for (const [id,k] of Object.entries({title:'title',intro:'intro',play:'play',tour:'overview',lang0:'other',ltitle:'guide',tipword:'tipWord',set:'set',mtitle:'set',mtime:'time',mlang:'lang',mhelp:'help',keys:touch ? 'touch' : 'keys'})) $(id).textContent = w[k];
  $('orbit').textContent = mode === 'walk' ? w.orbit : w.walk; $('prev').ariaLabel = w.prev; $('next').ariaLabel = w.next; document.querySelectorAll('.x').forEach(b => b.ariaLabel = w.close); for (const b of $('langs').children) b.setAttribute('aria-pressed',b.dataset.l === lang);
  if (current) { const open = !$('more').hidden, near = study; openSpot(current); if (near) study = near, paintActs(); if (open) toggle('more','set'); } paintDock(); paintList(); paintTimes(); $('hint').hidden = true;
}
const speak = l => { lang = l; store.set('lang',l); paint(); };
$('play').onclick = () => { goTo('palace'); say(w.first); }; $('tour').onclick = () => setMode('orbit');
$('orbit').onclick = () => { if (mode === 'walk') setMode('orbit'); else goTo(here); };
$('lang0').onclick = () => speak(lang === 'zh' ? 'es' : 'zh'); for (const b of $('langs').children) b.onclick = () => speak(b.dataset.l);

/* ---------- loop ---------- */
const shadowAt = new V3(1e9,0,0), look = new V3(), tmp = new V3(); let last = 0, slow = 0, frames = 0;
let peek = 0;
function step(dt, t) {
  if ((peek -= dt) < 0) { peek = .25; refine(); }
  if (mix < 1) { mix = Math.min(1,mix+dt/1.8); applyLook(mix*mix*(3-2*mix)); envAge += dt; if (envAge > .3 || mix === 1) { envAge = 0; refreshEnv(); } }
  if (mode === 'walk') {
    const on = c => keys.has(c); let x = stick.x+(on('KeyD')||on('ArrowRight'))-(on('KeyA')||on('ArrowLeft')), y = -stick.y+(on('KeyW')||on('ArrowUp'))-(on('KeyS')||on('ArrowDown'));
    const q = Math.hypot(x,y); if (q > 1) { x /= q; y /= q; }
    const run = on('ShiftLeft')||on('ShiftRight')||Math.hypot(stick.x,stick.y) > .93, sp = run ? 11 : 4.2;
    tmp.set((x*Math.cos(yaw)-y*Math.sin(yaw))*sp,0,(-x*Math.sin(yaw)-y*Math.cos(yaw))*sp); vel.lerp(tmp,1-Math.exp(-dt*11));
    const n = Math.ceil(vel.length()*dt/.3)||1; for (let i=0;i<n;i++) { pos.x += vel.x*dt/n; pos.z += vel.z*dt/n; collide(pos); }
    vy -= 15*dt; pos.y += vy*dt; const f = floor(pos); if (pos.y <= f || vy > -1.5 && pos.y-f < .5) { pos.y = f; vy = 0; }
    stride += vel.length()*dt*(run ? 1.25 : 1.9);
  }
  // pigeons scatter when someone comes close
  for (const b of birds) { if (!b.fly && mode === 'walk' && b.g.position.distanceTo(pos) < 5) { b.fly = .01; b.dir = Math.atan2(b.g.position.x-pos.x,b.g.position.z-pos.z)+(Math.random()-.5); }
    if (b.fly) { b.fly += dt; const k = Math.min(1,b.fly/7), r = Math.sin(k*Math.PI)*24, a = b.dir+k*3; const ox = b.g.position.x, oz = b.g.position.z; b.g.position.set(b.home.x+Math.sin(a)*r,Math.sin(k*Math.PI)*13,b.home.z+Math.cos(a)*r); b.g.rotation.y = Math.atan2(-(b.g.position.x-ox),-(b.g.position.z-oz)); b.wings.forEach((p,i) => p.rotation.z = Math.sin(t*26+b.seed)*(i?1:-1)*.9); if (k === 1) { b.fly = 0; b.g.position.copy(b.home); } }
    else { b.wings.forEach((p,i) => p.rotation.z = i ? -1.35 : 1.35); b.g.rotation.x = Math.max(0,Math.sin(t*2+b.seed))*-.25; } }
  { const p = flagGeo.attributes.position; for (let i=0;i<p.count;i++) { const k = (p.getX(i)+3.3)/6.6; p.setZ(i,Math.sin(k*7-t*4)*.55*k); } p.needsUpdate = true; }
  desk.step(camera.position,pos,dt,calm ? 1 : t); runWater(calm ? 1 : t); strut(calm ? 0 : dt,calm ? 1 : t);
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').hidden = true;
  // camera
  aside(dt); if (study && vel.length() > .6) leaveStudy();
  if (study) studyCamera(dt);
  else if (mode === 'walk') { const c = Math.cos(pitch), bob = calm ? 0 : Math.abs(Math.sin(stride*.8))*.035*Math.min(1,vel.length()/4); camera.position.set(pos.x,pos.y+1.68+bob,pos.z); look.set(pos.x-Math.sin(yaw)*c,camera.position.y-Math.sin(pitch),pos.z-Math.cos(yaw)*c); camera.lookAt(look); }
  else { idle += dt; if (idle > 4 && !calm) orb.yaw += dt*.05; const wide = camera.aspect < 1 ? 1.45 : 1, d = orb.dist*wide*(mode === 'title' ? .72 : 1), p = mode === 'title' ? .16 : orb.pitch, at = orb.at, y = mode === 'title' ? titleYaw(t) : orb.yaw; camera.position.set(at.x+Math.sin(y)*Math.cos(p)*d,at.y+Math.sin(p)*d,at.z+Math.cos(y)*Math.cos(p)*d); camera.lookAt(at.x,mode === 'title' ? 2 : at.y,at.z); }
  sky.position.copy(camera.position); torch.position.set(camera.position.x,pos.y+4.2,camera.position.z); torch.intensity = mode === 'walk' ? now.night*16 : 0;
  scene.fog.near = mode === 'walk' ? 300 : orb.dist+90; scene.fog.far = mode === 'walk' ? 1500 : orb.dist+950;
  const near = mode === 'walk', S = study ? 14 : near ? 75 : 190, foc = study ? study.v.p : near ? pos : orb.at;
  if (sun.shadow.camera.top !== S || shadowAt.distanceTo(foc) > (study ? .1 : near ? 8 : 1) || mix < 1) { sun.shadow.normalBias = study ? .02 : .12; shadowAt.copy(foc); sun.target.position.copy(foc); sun.position.copy(foc).addScaledVector(now.dir,320); const c = sun.shadow.camera; c.left = c.bottom = -S; c.right = c.top = S; c.near = 10; c.far = 700; c.updateProjectionMatrix(); renderer.shadowMap.needsUpdate = true; }
  clockU.value = t; if (!$('labels').hidden) { $('labels').style.visibility = study ? 'hidden' : ''; if (!study) paintPins(); }
}
const titleYaw = t => calm ? -.42 : -.42+Math.sin(t*.09)*.2;
function size() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth,innerHeight,false); camera.aspect = innerWidth/innerHeight; const base = mode === 'walk' ? (camera.aspect < 1 ? 76 : 62) : camera.aspect < 1 ? 66 : 55; camera.fov = 2*Math.atan(Math.tan(base*Math.PI/360)/zoomK)*180/Math.PI; camera.updateProjectionMatrix(); }
addEventListener('resize', size);
function frame(ms) { const dt = Math.min(.05,(ms-last)/1000||0); if (last && ms-last < 400) { frames++; slow += ms-last; if (frames === 60) { if (slow/60 > 30 && ratio > .8) { ratio = Math.max(.75,ratio*.75); size(); } frames = slow = 0; } } last = ms; step(dt,ms/1000); renderer.render(scene,camera); requestAnimationFrame(frame); }

async function load() {
  // palace.bin is palace.glb, gzipped
  const res = await fetch('./palace.bin'); if (!res.ok) throw Error(res.status); const parts = [], rd = res.body.getReader(); let got = 0;
  for (;;) { const {done,value} = await rd.read(); if (done) break; parts.push(value); got += value.length; $('bar').firstElementChild.style.width = Math.min(97,got/BYTES*100)+'%'; }
  let blobb = new Blob(parts); const magic = new Uint8Array(await blobb.slice(0,2).arrayBuffer());
  const buf = await (magic[0] === 0x1f && magic[1] === 0x8b ? new Response(blobb.stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(blobb)).arrayBuffer();
  const [gltf, walls] = await Promise.all([new GLTFLoader().parseAsync(buf,''), fetch('./scene.json').then(r => r.json())]);
  boxes = walls.boxes; posts = [...walls.posts,...desk.spots];
  gltf.scene.traverse(o => { if (o.isMesh) { dress(o.material); o.receiveShadow = true; o.castShadow = !['paving','band','grass','water','lamp','carved'].includes(o.material.name); } }); scene.add(gltf.scene); placeStatues(gltf.scene,walls.statues); plant(walls.trees);
}
const BYTES = 8370000;
paint(); size(); applyLook(1); refreshEnv();
load().then(() => { $('bar').hidden = true; $('play').hidden = $('tour').hidden = false; renderer.shadowMap.needsUpdate = true; requestAnimationFrame(frame); document.body.dataset.ready = 1; })
  .catch(e => { console.error(e); $('bar').hidden = true; $('intro').textContent = w.fail; });
if (new URLSearchParams(location.search).has('debug')) window.game = {examine, study:() => study, works, spawn, setTime, setMode, step, pos, orb, pick, openSpot, goTo, spots, kings, cam:camera, boxes:() => boxes, posts:() => posts, collide, renderer, set:(y,p) => { yaw = y; pitch = p; }};
