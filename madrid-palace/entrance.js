// The visitor entrance in the east wing: signs, glass, doors, ticket gates and visitors. The masonry and furniture are in build.py.
import * as THREE from 'three';
const NEAR = 170;
export function entrance(scene, mat, part) {
  const all = new THREE.Group(); scene.add(all);
  const cube = new THREE.BoxGeometry(1,1,1), ball = new THREE.SphereGeometry(1,14,10), pill = new THREE.CapsuleGeometry(1,1,4,10);
  const glass = new THREE.MeshStandardMaterial({color:'#cfe3e6', roughness:.05, metalness:0, transparent:true, opacity:.16, depthWrite:false, side:THREE.DoubleSide});
  const steel = mat('#9aa0a4',.35,.6), dark = mat('#2a2c30',.5,.3), go = new THREE.MeshBasicMaterial({color:'#4fd18b'});
  const pane = (parent,x,y,z,sx,sy,sz) => { const o = part(parent,cube,glass,x,z,-y,sx,sz,sy); o.renderOrder = 2; return o; };        // metres east, north, up

  // a panel with Spanish above and Chinese below; turn 0 faces south
  function sign(es, zh, x, y, z, w, h, turn=0, ink='#fff', back='#7d1026') {
    const c = document.createElement('canvas'), k = c.getContext('2d'); c.height = 256; c.width = Math.round(256*w/h); k.fillStyle = back; k.fillRect(0,0,c.width,256); k.fillStyle = ink; k.textAlign = 'center'; k.textBaseline = 'middle';
    const put = (t,size,y0,weight) => { do { k.font = `${weight} ${size}px system-ui,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`; size -= 4; } while (k.measureText(t).width > c.width*.9); k.fillText(t,c.width/2,y0); };
    put(es,96,92,600); put(zh,76,188,500);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const g = new THREE.Group(); g.position.set(x,z,-y); g.rotation.y = turn; all.add(g); part(g,cube,dark,0,0,0,w+.08,h+.08,.06);
    const face = part(g,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t, color:'#d8d8d8'}),0,0,.035); return face;
  }
  sign('ENTRADA DE VISITANTES','游客入口',56,-161.12,7.75,6.4,1.25);
  sign('Palacio Real · Entrada','马德里皇宫 · 入口',46.5,-168,1.75,1.5,.75);
  sign('TAQUILLAS','售票',60.78,-153.8,3.1,3,.8,-Math.PI/2);
  sign('CONTROL DE ENTRADAS','检票',56,-146.9,3.5,4.4,.85);
  sign('CONTROL DE SEGURIDAD','安检',56,-138.8,3.5,4.4,.85);
  sign('CONSIGNA','寄存柜',60.78,-127.4,3.1,3,.8,-Math.PI/2);
  sign('INFORMACIÓN','问询',56,-114.6,3.1,3,.8);
  sign('AL PALACIO','前往皇宫',51.35,-127.85,5.6,2.6,.7,Math.PI/2);

  // glazed bays towards the plaza, fanlights over the doors
  for (let i=3;i<8;i++) { const y = -113.22-(i+.5)*5.8475; pane(all,50.5,y,3.4,.02,4.2,6.7); }
  const doors = [];
  for (const x of [53,59]) { pane(all,x,-160.5,4.9,4.2,.02,3.4); for (const s of [-1,1]) doors.push({o:pane(all,x+s*1.05,-160.5,1.55,2.05,.02,3.0), bar:part(all,cube,dark,x+s*.05,1.55,160.5,.05,3,.05), x, s, k:0}); }

  for (const y of [-153.5,-138.5,-123]) { const l = new THREE.PointLight('#ffe2bd',95,30,1.9); l.position.set(55.6,4.9,-y); scene.add(l); }   // the hall is lit all day

  // ticket gates: two glass flaps per lane, which swing away as someone comes up
  const X = [52.5,54.1,55.7,57.3,59.5], gates = [];
  for (let i=0;i<4;i++) { const w = X[i+1]-X[i]-.24; for (const s of [-1,1]) { const h = new THREE.Group(); h.position.set(s < 0 ? X[i]+.12 : X[i+1]-.12,.62,146.9); all.add(h); const p = part(h,cube,glass,-s*w*.24,0,0,w*.46,.85,.025); p.renderOrder = 2; gates.push({h, s, x:(X[i]+X[i+1])/2, w, k:0}); } }
  for (const x of X) part(all,cube,go,x,1.015,147.5,.12,.012,.2);

  // visitors and staff
  const skins = ['#e3b594','#c98f68','#8c5a3c','#f0cbb0'].map(c => mat(c,.75)), cloth = ['#34506e','#8a3b3b','#d8d2c4','#4c6350','#2f3136','#c79a4b','#6f7f92','#a9b9bf'].map(c => mat(c,.95)), hair = ['#241a14','#5a3b22','#b08a52','#8f8f8f'].map(c => mat(c,.9)), shoe = mat('#26221f',.8);
  const people = [], spots = [];
  function person(x, y, a, n, staff) {
    const g = new THREE.Group(), b = new THREE.Group(), top = staff ? cloth[4] : cloth[n*5%8], low = staff ? cloth[4] : cloth[[4,0,6,2][n%4]], skin = skins[n*3%4], H = hair[n*7%4], long = n%3 === 1; g.position.set(x,0,-y); g.rotation.y = a; g.scale.setScalar(.93+(n*37%11)*.012); all.add(g);
    for (const s of [-1,1]) { part(g,pill,low,s*.095,.47,0,.082,.29,.088); part(g,ball,shoe,s*.1,.05,-.05,.055,.05,.13); }
    g.add(b); part(b,pill,top,0,1.13,0,.185,.215,.125); part(b,pill,low,0,.88,0,.165,.09,.125); part(b,pill,skin,0,1.48,0,.052,.05,.055); part(b,ball,skin,0,1.63,-.01,.092,.122,.105); part(b,ball,H,0,1.665,.025,.102,.108,.108); if (long) part(b,ball,H,0,1.55,.07,.095,.15,.06);
    for (const s of [-1,1]) { const up = n%4 === 2 && s === 1, arm = part(b,pill,top,s*.225,1.18,up ? -.03 : 0,.05,.15,.055); arm.rotation.z = s*.1; if (up) { const f = part(b,pill,skin,s*.18,1.08,-.16,.038,.12,.038); f.rotation.x = 1.2; part(b,cube,dark,s*.13,1.17,-.29,.075,.15,.012); } else { const f = part(b,pill,skin,s*.25,.92,-.02,.038,.13,.04); f.rotation.z = s*.06; } }
    if (!staff && n%3 === 0) part(b,ball,cloth[(n+3)%8],0,1.16,.17,.15,.21,.1);
    b.traverse(o => { if (o.isMesh) o.castShadow = true; }); people.push({b, seed:n*1.7}); spots.push([x,y,.22]);
  }
  [[52,-163.4],[51.8,-165],[52.3,-166.6],[51.9,-168.4],[54,-169.6],[53.9,-167.9],[54.2,-166.2]].forEach(([x,y],i) => person(x,y,i < 4 ? (i%2-.5)*.3 : Math.PI+(i%2-.5)*.5,i+1));
  person(58,-152.2,-Math.PI/2,8); person(57.9,-155.4,-1.4,12); person(52.75,-153.9,Math.PI/2,9);
  person(60.15,-152.2,Math.PI/2,10,true); person(60.15,-155.4,Math.PI/2,13,true); person(60.4,-145.6,2.6,14,true); person(54,-135.2,Math.PI,16,true); person(59.35,-129.2,-Math.PI/2,15); person(56,-114.7,Math.PI,17,true); person(47.3,-170.2,.5,11);

  const ease = (g, want, dt) => g.k += (want-g.k)*Math.min(1,dt*6);
  return {spots, step(eye, me, dt, t) {
    all.visible = Math.hypot(eye.x-56,eye.y,eye.z-145) < NEAR; if (!all.visible) return;
    for (const d of doors) { ease(d,Math.hypot(me.x-d.x,me.z-160.5) < 4.5 ? 1 : 0,dt); d.o.position.x = d.x+d.s*(1.05+d.k*1.0); d.o.scale.x = 2.05-d.k*1.9; d.bar.position.x = d.x+d.s*(.05+d.k*1.95); }
    for (const g of gates) { ease(g,Math.abs(me.x-g.x) < g.w/2 && Math.abs(me.z-146.9) < 2 ? 1 : 0,dt); g.h.rotation.y = -g.s*g.k*1.45; }
    for (const p of people) { p.b.rotation.z = Math.sin(t*.6+p.seed)*.018; p.b.rotation.y = Math.sin(t*.23+p.seed*2)*.12; }
  }};
}
