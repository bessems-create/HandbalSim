import * as THREE from 'three';
{
const S = window.HSim, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const LS = 'handbal-sim-v1';
const clone = o => JSON.parse(JSON.stringify(o));
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const m1 = x => x.toFixed(1).replace('.', ',') + ' m';
const pct = x => Math.round(x * 100) + '%';
const kansTxt = q => q >= 0.6 ? 'grote kans' : q >= 0.35 ? 'redelijke kans' : 'kleine kans';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(LS + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(LS + k); } catch {} } };

let R0, SCS0 = [], R, SC, run, ghost, alle = [], events = [];
const st = { zoek: false, drempel: 0.5, maxPass: 4, reactie: 'overnemen', rol: 'kijker', t: 0, play: false, speed: 0.5, cam: 'tribune', volg: 'LO', vergelijk: false, met: 'meelopen',
  lagen: { ruimte: true, pass: true, hoek: true, overtal: true, lijnen: true }, keuzeA: null, gevraagd: { v: false, a: false }, teken: null, klaar: false };

// ---------- 3D basis ----------
const stage = $('#stage'), cv = $('#c');
const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
ren.setPixelRatio(Math.min(devicePixelRatio, 2));
ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#2b3038'); scene.fog = new THREE.Fog('#2b3038', 70, 130);
const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 250);
cam.position.set(4, 14, 26);
const camT = new THREE.Vector3(12, 0, 0);
scene.add(new THREE.HemisphereLight('#fff6e8', '#6b5640', 1.25));
const zon = new THREE.DirectionalLight('#ffffff', 1.7);
zon.position.set(10, 30, 14); zon.castShadow = true;
Object.assign(zon.shadow.camera, { left: -26, right: 26, top: 16, bottom: -16, near: 1, far: 80 });
zon.shadow.mapSize.set(2048, 2048); zon.shadow.bias = -0.0005;
scene.add(zon);

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ren.capabilities.getMaxAnisotropy(); return t; }

// Zaalvloer
const vloerTex = canvasTex(512, 512, g => {
  for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(30,${38 + (i * 7) % 9}%,${52 + (i * 13) % 8}%)`; g.fillRect(0, i * 32, 512, 32); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, i * 32, 512, 1); for (let k = 0; k < 3; k++) g.fillRect(((i * 157 + k * 190) % 512), i * 32, 1, 32); }
});
vloerTex.wrapS = vloerTex.wrapT = THREE.RepeatWrapping; vloerTex.repeat.set(10, 8);
const vloer = new THREE.Mesh(new THREE.PlaneGeometry(72, 50), new THREE.MeshStandardMaterial({ map: vloerTex, roughness: .7 }));
vloer.rotation.x = -Math.PI / 2; vloer.position.y = -0.01; vloer.receiveShadow = true; scene.add(vloer);

// Speelveld 40 x 20 met 6-, 7- en 9-meterlijn
const PX = 46.5;
const veldTex = canvasTex(Math.round(44 * PX), Math.round(24 * PX), g => {
  const X = x => (x + 22) * PX, Z = z => (z + 12) * PX;
  g.fillStyle = '#c4693e'; g.fillRect(0, 0, 44 * PX, 24 * PX);
  g.fillStyle = '#2b7fa6'; g.fillRect(X(-20), Z(-10), 40 * PX, 20 * PX);
  const dPad = (sg, r) => { const cx = X(sg * 20); g.beginPath();
    if (sg > 0) { g.arc(cx, Z(-1.5), r * PX, -Math.PI / 2, Math.PI, true); g.arc(cx, Z(1.5), r * PX, Math.PI, Math.PI / 2, true); }
    else { g.arc(cx, Z(-1.5), r * PX, -Math.PI / 2, 0, false); g.arc(cx, Z(1.5), r * PX, 0, Math.PI / 2, false); } };
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (const sg of [1, -1]) {
    dPad(sg, 6); g.closePath(); g.fillStyle = '#1d5f82'; g.fill(); dPad(sg, 6); g.stroke();
    g.setLineDash([0.15 * PX, 0.15 * PX]); dPad(sg, 9); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.moveTo(X(sg * 13), Z(-0.5)); g.lineTo(X(sg * 13), Z(0.5)); g.stroke();
    g.beginPath(); g.moveTo(X(sg * 16), Z(-0.075)); g.lineTo(X(sg * 16), Z(0.075)); g.stroke();
  }
  g.strokeRect(X(-20), Z(-10), 40 * PX, 20 * PX);
  g.beginPath(); g.moveTo(X(0), Z(-10)); g.lineTo(X(0), Z(10)); g.stroke();
  for (const x of [-4.5, 4.5]) { g.beginPath(); g.moveTo(X(x), Z(-10.15)); g.lineTo(X(x), Z(-9.85)); g.stroke(); }
});
const veld = new THREE.Mesh(new THREE.PlaneGeometry(44, 24), new THREE.MeshStandardMaterial({ map: veldTex, roughness: .55 }));
veld.rotation.x = -Math.PI / 2; veld.receiveShadow = true; scene.add(veld);

// Doelen
const netTex = canvasTex(64, 64, g => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.strokeRect(0, 0, 64, 64); });
netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
function doel(sg) {
  const grp = new THREE.Group(), rood = new THREE.MeshStandardMaterial({ color: '#d42a2a' }), wit = new THREE.MeshStandardMaterial({ color: '#f5f5f5' });
  const seg = (w, h, d, x, y, z, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 2 ? wit : rood); m.position.set(x, y, z); m.castShadow = true; grp.add(m); };
  for (const z of [-1.54, 1.54]) for (let i = 0; i < 10; i++) seg(0.08, 0.2, 0.08, 0, 0.1 + i * 0.2, z, i);
  for (let i = 0; i < 16; i++) seg(0.08, 0.08, 0.2, 0, 2.04, -1.5 + i * 0.2 + 0.1, i);
  const netMat = (rx, ry) => { const t = netTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false }); };
  const vlak = (w, h, mat, pos, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(...rot); grp.add(m); };
  vlak(3, 2, netMat(30, 20), [sg * 0.9, 1, 0], [0, Math.PI / 2, 0]);
  vlak(0.9, 3, netMat(9, 30), [sg * 0.45, 2.04, 0], [-Math.PI / 2, 0, 0]);
  for (const z of [-1.54, 1.54]) vlak(0.9, 2, netMat(9, 20), [sg * 0.45, 1, z], [0, 0, 0]);
  grp.position.x = sg * 20; scene.add(grp);
}
doel(1); doel(-1);

// Hal: wanden, tribune, publiek, lampen
const wandMat = new THREE.MeshStandardMaterial({ color: '#cfd5dc', roughness: .9 });
const bandMat = new THREE.MeshStandardMaterial({ color: '#1f6386', roughness: .8 });
for (const [w, d, x, z] of [[72, .4, 0, -25], [.4, 50, -36, 0], [.4, 50, 36, 0]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 12, d), wandMat); m.position.set(x, 6, z); scene.add(m);
  const b = new THREE.Mesh(new THREE.BoxGeometry(w + .02, 1.6, d + .02), bandMat); b.position.set(x, .8, z); scene.add(b);
}
const tribMat = new THREE.MeshStandardMaterial({ color: '#5b6470', roughness: .9 });
for (let r = 0; r < 7; r++) { const m = new THREE.Mesh(new THREE.BoxGeometry(46, .5 * (r + 1), 1.1), tribMat); m.position.set(0, .25 * (r + 1), 14 + r * 1.1); m.receiveShadow = true; scene.add(m); }
const achter = new THREE.Mesh(new THREE.BoxGeometry(72, 12, .4), wandMat); achter.position.set(0, 6, 22.5); scene.add(achter);
const publiek = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.42, 3, 8), new THREE.MeshStandardMaterial({ roughness: .8 }), 260);
const pubData = []; { let n = 0; const kl = ['#f4b400', '#e0313f', '#2b6cb0', '#eeeeee', '#2f9e66', '#333a44', '#f08a24'];
  for (let r = 0; r < 7; r++) for (let i = 0; i < 40; i++) { const h = Math.sin(r * 91.7 + i * 13.3) * 0.5 + 0.5; if (h < 0.15 || n >= 260) continue;
    pubData.push({ x: -21.5 + i * 1.1 + (r % 2) * 0.4, y: 0.5 * (r + 1) + 0.45, z: 14 + r * 1.1, f: h * 6.28 }); publiek.setColorAt(n, new THREE.Color(kl[(i * 7 + r * 3) % kl.length])); n++; }
  publiek.count = n; }
scene.add(publiek);
const lampMat = new THREE.MeshBasicMaterial({ color: '#fffbe8' }), lampen = new THREE.Group(); scene.add(lampen);
for (let x = -24; x <= 24; x += 8) for (const z of [-8, 0, 8]) { const l = new THREE.Mesh(new THREE.BoxGeometry(2.4, .12, .5), lampMat); l.position.set(x, 11.6, z); lampen.add(l); }
const bord = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(900, 260, g => { g.fillStyle = '#10151b'; g.fillRect(0, 0, 900, 260); g.fillStyle = '#f4b400'; g.font = '700 92px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('HANDBALAPP', 450, 125); g.fillStyle = '#fff'; g.font = '600 52px Barlow, sans-serif'; g.fillText('Kruising midden–links', 450, 205); }) }));
bord.position.set(0, 8, -24.7); scene.add(bord);

// ---------- Spelers ----------
const nrTex = (nr, kleur, ink) => canvasTex(128, 128, g => { g.fillStyle = kleur; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#10151b'; g.stroke(); g.fillStyle = ink; g.font = '700 70px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nr, 64, 69); });
const rugTex = (nr, ink) => canvasTex(128, 128, g => { g.fillStyle = ink; g.font = '700 96px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nr, 64, 70); });
function figuur(kleur, broek, nr, ink, opts = {}) {
  const g = new THREE.Group(), op = opts.ghost ? { transparent: true, opacity: .32, depthWrite: false } : {};
  const mS = new THREE.MeshStandardMaterial({ color: kleur, roughness: .6, ...op }), mH = new THREE.MeshStandardMaterial({ color: '#d9a982', roughness: .8, ...op }), mB = new THREE.MeshStandardMaterial({ color: broek, roughness: .7, ...op });
  const deel = (geo, mat, x, y, z, par) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !opts.ghost; par.add(m); return m; };
  const grp = (par, x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); par.add(q); return q; };
  const lijf = grp(g, 0, 0, 0);                       // zakt door de knieen
  // benen: dij (heup) + onderbeen (knie)
  const benen = [-0.11, 0.11].map(x => {
    const dij = grp(lijf, x, 0.9, 0); deel(new THREE.CapsuleGeometry(0.09, 0.3, 3, 8), mB, 0, -0.22, 0, dij);
    const knie = grp(dij, 0, -0.45, 0); deel(new THREE.CapsuleGeometry(0.075, 0.32, 3, 8), mH, 0, -0.2, 0, knie);
    deel(new THREE.BoxGeometry(0.11, 0.07, 0.24), mB, 0, -0.42, 0.05, knie);
    return { dij, knie };
  });
  // romp (heup als draaipunt) met hoofd en armen
  const romp = grp(lijf, 0, 0.9, 0);
  deel(new THREE.CapsuleGeometry(0.2, 0.42, 4, 10), mS, 0, 0.4, 0, romp).scale.set(1, 1, .72);
  deel(new THREE.SphereGeometry(0.13, 14, 10), mH, 0, 0.88, 0, romp);
  const armen = [-0.27, 0.27].map(x => {
    const sch = grp(romp, x, 0.6, 0); deel(new THREE.CapsuleGeometry(0.065, 0.2, 3, 6), mS, 0, -0.15, 0, sch);
    const elb = grp(sch, 0, -0.3, 0); deel(new THREE.CapsuleGeometry(0.055, 0.2, 3, 6), mH, 0, -0.14, 0, elb);
    const hand = grp(elb, 0, -0.3, 0); deel(new THREE.SphereGeometry(0.06, 8, 6), mH, 0, 0, 0, hand);
    return { sch, elb, hand, kant: Math.sign(x) };
  });
  if (!opts.ghost) {
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: rugTex(nr, ink), transparent: true }));
    rug.position.set(0, 0.46, -0.152); rug.rotation.y = Math.PI; romp.add(rug);
    const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: nrTex(nr, kleur, ink), depthTest: false }));
    lbl.position.y = 2.25; lbl.scale.set(.52, .52, 1); lbl.renderOrder = 10; g.add(lbl);
  }
  scene.add(g);
  return { g, lijf, romp, benen, armen, fase: 0, pose: null };
}
let aanv = {}, verd = [], keeper, schaduw = [];
const bal = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#3a3010', roughness: .5 }));
bal.castShadow = true; scene.add(bal);
const balRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 32), new THREE.MeshBasicMaterial({ color: '#f4b400', transparent: true, opacity: .9, depthWrite: false }));
balRing.rotation.x = -Math.PI / 2; balRing.position.y = 0.025; scene.add(balRing);
const volgRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false }));
volgRing.rotation.x = -Math.PI / 2; volgRing.position.y = 0.024; scene.add(volgRing);

function bouwSpelers() {
  for (const o of [...Object.values(aanv), ...verd, ...schaduw, keeper].filter(Boolean)) scene.remove(o.g);
  aanv = {}; for (const a of SC.aanvallers) aanv[a.id] = figuur('#f4b400', '#1d2530', a.nr, '#10151b');
  verd = R.verdedigers.map(v => figuur('#e0313f', '#f2f2f2', v.nr, '#ffffff'));
  schaduw = R.verdedigers.map(() => figuur('#ffffff', '#ffffff', '', '#000', { ghost: true }));
  keeper = figuur('#2fbf6b', '#10151b', 1, '#10151b');
}

// ---------- Lagen op het veld ----------
const laagMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
const HX0 = 6, HW = 14, HZ = 20, HR = 4, hc = document.createElement('canvas'); hc.width = HW * HR; hc.height = HZ * HR;
const hg = hc.getContext('2d'), himg = hg.createImageData(hc.width, hc.height), htex = new THREE.CanvasTexture(hc);
const heat = new THREE.Mesh(new THREE.PlaneGeometry(HW, HZ), new THREE.MeshBasicMaterial({ map: htex, transparent: true, depthWrite: false }));
heat.rotation.x = -Math.PI / 2; heat.position.set(HX0 + HW / 2, 0.015, 0); scene.add(heat);
function tekenHeat(D) {
  const a = R.analyse.vrije_ruimte_m, d = himg.data;
  for (let j = 0; j < hc.height; j++) for (let i = 0; i < hc.width; i++) {
    const x = HX0 + (i + .5) / HR, z = -HZ / 2 + (j + .5) / HR, dg = S.dGoal(x, z), k = (j * hc.width + i) * 4;
    let al = 0;
    if (dg > 6 && dg < 11.5 && Math.abs(z) < 10) {
      let m = 99; for (const p of D) m = Math.min(m, Math.hypot(p.x - x, p.z - z));
      al = Math.max(0, Math.min(1, (m - a * 0.7) / (a * 0.6))) * 150 * Math.min(1, (11.5 - dg) / 1.2);
    }
    d[k] = 40; d[k + 1] = 205; d[k + 2] = 110; d[k + 3] = al;
  }
  hg.putImageData(himg, 0, 0); htex.needsUpdate = true;
}
const hoekGeo = new THREE.BufferGeometry(), hoekMesh = new THREE.Mesh(hoekGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }));
hoekMesh.position.y = 0.03; scene.add(hoekMesh);
function tekenHoek(p, s) {
  const pos = [], col = [], tri = (a0, a1, c) => { const z0 = p.z + Math.tan(a0) * (S.GX - p.x), z1 = p.z + Math.tan(a1) * (S.GX - p.x); pos.push(p.x, 0, p.z, S.GX, 0, z0, S.GX, 0, z1); for (let i = 0; i < 3; i++) col.push(...c); };
  let prev = s.a1; for (const [a, b] of s.open) { if (a > prev) tri(prev, a, [1, .35, .35]); tri(a, b, [1, 1, 1]); prev = b; } if (prev < s.a2) tri(prev, s.a2, [1, .35, .35]);
  hoekGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hoekGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hoekGeo.computeBoundingSphere();
}
function lint(pts, w, dash) {
  const pos = [], idx = [];
  const add = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2, n = pos.length / 3;
    pos.push(a.x + nx, 0, a.z + nz, a.x - nx, 0, a.z - nz, b.x + nx, 0, b.z + nz, b.x - nx, 0, b.z - nz); idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (!dash) { add(a, b); continue; }
    const L = Math.hypot(b.x - a.x, b.z - a.z); for (let s = 0; s < L; s += dash * 2) { const e = Math.min(L, s + dash); add({ x: a.x + (b.x - a.x) * s / L, z: a.z + (b.z - a.z) * s / L }, { x: a.x + (b.x - a.x) * e / L, z: a.z + (b.z - a.z) * e / L }); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
const passMeshes = [0, 1, 2, 3, 4, 5].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), laagMat('#2bd17a', .9)); m.position.y = 0.035; scene.add(m); return m; });
const overtalRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.04, 64), laagMat('#ffffff', .35)); overtalRing.rotation.x = -Math.PI / 2; overtalRing.position.y = 0.02; scene.add(overtalRing);
let padGroep = new THREE.Group(); scene.add(padGroep);
function bouwPaden() {
  scene.remove(padGroep); padGroep = new THREE.Group(); scene.add(padGroep);
  for (const a of SC.aanvallers) {
    const k = run.kf ? run.kf[a.id] : S.compile(a); if (k.length < 2) continue;
    const pts = k.filter((p, i) => !i || Math.hypot(p.x - k[i - 1].x, p.z - k[i - 1].z) > 0.05); if (pts.length < 2) continue;
    const m = new THREE.Mesh(lint(pts, 0.1, 0.25), laagMat('#f4b400', .75)); m.position.y = 0.028; padGroep.add(m);
    const e = pts[pts.length - 1], b = pts[pts.length - 2], pijl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 3), laagMat('#f4b400', .9));
    pijl.position.set(e.x, 0.03, e.z); pijl.rotation.set(-Math.PI / 2, 0, Math.atan2(e.x - b.x, -(e.z - b.z)) * -1 + Math.PI); padGroep.add(pijl);
  }
  const fr = run.frames;
  for (let i0 = 0; i0 < fr.length; i0++) {
    if (fr[i0].ball.mode !== 'pass' || (i0 && fr[i0 - 1].ball.mode === 'pass')) continue;
    let i1 = i0; while (i1 < fr.length - 1 && fr[i1 + 1].ball.mode === 'pass') i1++;
    const m = new THREE.Mesh(lint([fr[i0].ball, fr[i1].ball], 0.07, 0.15), laagMat('#ffffff', .8)); m.position.y = 0.032; padGroep.add(m);
  }
}
let tekenPts = [], tekenMesh = null;

// ---------- Simulatie draaien ----------
const nrA = id => { const a = SC.aanvallers.find(a => a.id === id); return a ? a.nr : '?'; };
const naamA = id => { const a = SC.aanvallers.find(a => a.id === id); return a ? a.naam : ''; };
const nrV = j => R.verdedigers[j].nr;
const reactie = id => R.reacties.find(r => r.id === id) || R.reacties[0];
function optieLabel(o) { return o.id === 'schot' ? 'Schieten' : o.id === 'door' ? 'Doorbreken naar het doel' : `Passen naar ${nrA(o.naar)} (${naamA(o.naar)})`; }
function optieUitleg(o) {
  if (o.id === 'schot') return `Open schiethoek ${pct(o.s.frac)}, ${m1(o.s.dist)} van het doel, dichtstbijzijnde verdediger op ${m1(o.s.near)}${o.s.near < 1.5 ? ' (veel druk)' : o.s.near > 2.4 ? ' (geen druk)' : ''}.`;
  if (o.id === 'door') return o.ok ? `Er is een doorgang van ${m1(o.clear)} breed richting doel.` : `Geen doorgang: een verdediger staat ${m1(o.clear)} van je looplijn.`;
  return o.open ? `De passlijn is open en ${nrA(o.naar)} heeft daar ${pct(o.s.q)} schietkans.` : `De passlijn is dicht: een verdediger staat ${m1(o.min)} van de lijn.`;
}
function gebeurtenissen(r) {
  const ev = [], add = (t, txt) => { if (!ev.some(e => e.txt === txt && t - e.t < 1)) ev.push({ t, txt }); };
  add(0, `${SC.titel}: ${nrA(SC.bal_start)} heeft de bal. Kijk hoe de verdediging reageert.`);
  for (const a of SC.aanvallers) { const k = run.kf ? run.kf[a.id] : S.compile(a); if (k.length > 2 && a.id !== SC.bal_start) add((a.vertrek_s || 0) + 0.05, `${a.nr} (${a.naam}) gaat lopen`); }
  for (let i = 12; i < r.frames.length; i++) {
    const f = r.frames[i], p = r.frames[i - 1], q = r.frames[i - 12];
    f.tg.forEach((g, j) => {
      if (g && q.tg[j] && g !== q.tg[j] && f.tg[j] === r.frames[i - 1].tg[j] && p.tg[j] !== q.tg[j]) add(f.t, `${nrV(j)} neemt ${nrA(g)} over`);
      if (f.geblokt && f.geblokt[j] && !(p.geblokt && p.geblokt[j])) add(f.t, `${nrV(j)} loopt vast op de sper van ${nrA(f.geblokt[j])}`);
      else if (f.bots[j] && !p.bots[j]) add(f.t, `${nrV(j)} loopt een medespeler in de weg`);
      const d0 = S.dGoal(p.D[j].x, p.D[j].z), d1 = S.dGoal(f.D[j].x, f.D[j].z);
      if (d1 > 7.3 && d0 <= 7.3 && g) add(f.t, `${nrV(j)} stapt uit op ${nrA(g)}`);
      if (d1 < 6.9 && d0 >= 6.9) add(f.t, `${nrV(j)} zakt terug naar 6 meter`);
    });
    if (f.ball.mode === 'pass' && p.ball.mode !== 'pass') {
      add(f.t, `Pass naar ${nrA(f.ball.focus)}`);
      const van = p.ball.holder, l = r.frames[Math.min(r.frames.length - 1, i + 90)];
      if (van && van[0] !== 'V' && f.P[van] && l.P[van] && S.dGoal(l.P[van].x, l.P[van].z) - S.dGoal(f.P[van].x, f.P[van].z) > 0.4) add(f.t + 0.35, `${nrA(van)} zakt na zijn pass terug op diepte`);
    }
    if (f.ball.mode === 'schot' && p.ball.mode !== 'schot') add(f.t, 'Schot!');
    if (f.ball.holder && f.ball.holder[0] === 'V' && !(p.ball.holder && p.ball.holder[0] === 'V')) add(f.t, `Onderschept door ${nrV(+f.ball.holder.slice(1))}!`);
  }
  for (const x of r.stappen || []) {
    const wat = x.kies.naar ? `bal naar ${nrA(x.kies.naar)}` : x.kies.id === 'schot' ? 'schieten' : 'doorbreken';
    const kans = S.schotKans(r.frames[Math.min(r.frames.length - 1, Math.round(x.t / r.dt))].P[x.h], r.frames[Math.min(r.frames.length - 1, Math.round(x.t / r.dt))].D, R).q;
    add(x.t, `${nrA(x.h)} heeft ${pct(kans)} schietkans (drempel ${pct(st.drempel)}): ${wat}`);
  }
  if (r.uitkomst) add(r.uitkomst.t + 0.5, r.uitkomst.type === 'doelpunt' ? 'Doelpunt!' : r.uitkomst.type === 'redding' ? 'Redding van de keeper' : 'Balverlies');
  return ev.sort((a, b) => a.t - b.t);
}
const NIV = {
  D: { sys: '6:0', pat: 'geven-en-gaan', speed: 0.25, leeftijd: '10–12 jaar', tekst: 'Geven en gaan, rustig tempo (¼×). Blijf je bij je man?' },
  C: { sys: '6:0', pat: 'parallelstoot', speed: 0.5, leeftijd: '12–14 jaar', tekst: 'Parallelstoot: uitstappen en terugzakken. Probeer ook de 3:2:1.' },
  B: { sys: '6:0', pat: 'kruising', speed: 0.5, leeftijd: '14–16 jaar', tekst: 'Kruising en sper met de cirkelloper tegen 6:0 en 5:1.' },
  A: { sys: '5:1', pat: 'inloop', speed: 1, leeftijd: '16–18 jaar', tekst: 'Inloop van de hoek op wedstrijdtempo (1×). Wissel zelf alles.' }
};
function zetSpeed(v) { st.speed = v; $$('#spd button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.s === v)); }
function kiesNiv(n) {
  st.niveau = n; store.set('-niveau', n); const p = NIV[n];
  if (R.systemen[p.sys]) R.systeem = p.sys;
  zetSpeed(p.speed); kiesPat(p.pat);
}
function sysLink(x = R) {
  if (!x.systemen) { const oud = x.verdedigers; x.systemen = clone(R0.systemen); if (oud) x.systemen['6:0'].verdedigers = oud; x.systeem = '6:0'; }
  if (!x.systemen[x.systeem]) x.systeem = Object.keys(x.systemen)[0];
  for (const g of ['algemeen', 'analyse', 'aanval']) { x[g] = x[g] || {}; for (const k in (R0[g] || {})) if (x[g][k] == null) x[g][k] = R0[g][k]; }
  x.verdedigers = x.systemen[x.systeem].verdedigers;
  if (!x.patronen) { const oud = x.reacties; x.patronen = clone(R0.patronen); if (oud) x.patronen.kruising.reacties = oud; x.patroon = 'kruising'; }
  for (const k in R0.patronen) if (!x.patronen[k]) x.patronen[k] = clone(R0.patronen[k]);
  if (!x.patronen[x.patroon]) x.patroon = Object.keys(x.patronen)[0];
  x.reacties = x.patronen[x.patroon].reacties; x.standaard = x.patronen[x.patroon].standaard;
}
function laadSc(id) {
  const sc = clone(store.get('-sc-' + id) || SCS0.find(s => s.id === id) || SCS0[0]);
  if (!sc.passes) sc.passes = sc.pass ? [sc.pass] : [];
  delete sc.pass; spreid(sc, breedte()); return sc;
}
const breedte = () => ((R.breedte || R0.breedte || {})[st.niveau]) || 1;
// Breedte van de aanval: zijwaartse posities schalen, nooit binnen de 6 meter of over de zijlijn.
function spreid(sc, f) {
  const k = f / (sc._breedte || 1); if (Math.abs(k - 1) < 1e-6) { sc._breedte = f; return; }
  const zet = p => { let x = p[0], z = Math.max(-9.65, Math.min(9.65, p[1] * k)); if (S.dGoal(x, z) < 6.2) { const q = S.opLijn(S.hoek(x, z), 6.2); x = q.x; z = q.z; } p[0] = +x.toFixed(2); p[1] = +z.toFixed(2); };
  for (const a of sc.aanvallers) { zet(a.start); for (const p of a.pad || []) zet(p); }
  sc._breedte = f;
}
const lastPass = () => SC.passes[SC.passes.length - 1];
const patKort = x => ({ 'geven-en-gaan': 'Geven en gaan', parallelstoot: 'Parallelstoot', kruising: 'Kruising', sper: 'Sper en afrollen', inloop: 'Inloop hoek' })[x.id] || x.titel;
function kiesPat(id) {
  R.patroon = id; sysLink(); store.set('-regels', R); SC = laadSc(id);
  const g = R.reacties.find(r => r.goed) || R.reacties[0]; st.reactie = g.id;
  st.met = (R.reacties.find(r => r.id !== st.reactie) || g).id; st.vergelijk = false; $('#verg').checked = false;
  const lp = lastPass(); st.volg = lp ? lp.naar : SC.bal_start;
  bouwSpelers(); renderSys(); renderReac(); renderVolg(); renderTeken(); herstart(true);
}
const sysNaam = () => R.systemen[R.systeem].naam || R.systeem;
const gevolg = r => (r.gevolg_systeem && r.gevolg_systeem[R.systeem]) || r.gevolg;
function renderSys() {
  $('#sysKnoppen').innerHTML = Object.entries(R.systemen).map(([k, v]) => `<button data-sys="${esc(k)}" aria-pressed="${k === R.systeem}">${esc(v.naam || k)}</button>`).join('');
  $$('#sysKnoppen button').forEach(b => b.onclick = () => kiesSys(b.dataset.sys));
  $('#sysUitleg').textContent = R.systemen[R.systeem].uitleg || '';
  $('#sysTop').innerHTML = Object.entries(R.systemen).map(([k, v]) => `<button data-sys="${esc(k)}" aria-pressed="${k === R.systeem}">${esc(v.naam || k)}</button>`).join('');
  $$('#sysTop button').forEach(b => b.onclick = () => kiesSys(b.dataset.sys));
  $$('#lvl button').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === st.niveau));
  $('#brandSub').textContent = `${st.niveau}-jeugd · ${SC.titel.toLowerCase()} tegen ${sysNaam()}`;
  $('#pat').innerHTML = $('#pat2').innerHTML = SCS0.map(x => `<option value="${esc(x.id)}">${esc(x.titel)} (${esc(x.niveau)})</option>`).join('');
  $('#pat').value = $('#pat2').value = SC.id; $('#patUitleg').textContent = SC.omschrijving || '';
  $('#patKnoppen').innerHTML = SCS0.map(x => `<button data-pk="${esc(x.id)}" aria-pressed="${x.id === SC.id}">${esc(patKort(x))}<small>meest bij ${esc(x.niveau)}-jeugd</small></button>`).join('');
  $$('#patKnoppen button').forEach(b => b.onclick = () => kiesPat(b.dataset.pk));
  $('#legDef').textContent = `Verdediging (${sysNaam()})`;
}
function kiesSys(k) { R.systeem = k; sysLink(); store.set('-regels', R); bouwSpelers(); renderSys(); renderVolg(); herstart(true); }
const speelRun = (id, keuze) => st.zoek ? S.zoek(SC, R, id, st.drempel, st.maxPass) : S.speel(SC, R, id, keuze);
const gevaar = r => !r.uitkomst ? 0 : r.uitkomst.type === 'doelpunt' ? 1 + r.uitkomst.q : r.uitkomst.type === 'onderschept' ? -1 : r.uitkomst.q;
function route(r) {
  if (!r.stappen || !r.stappen.length) return r.uitkomst && r.uitkomst.type === 'onderschept' ? 'bal onderschept' : 'geen kans';
  const d = [nrA(r.stappen[0].h)];
  for (const x of r.stappen) d.push(x.kies.naar ? nrA(x.kies.naar) : x.kies.id === 'schot' ? 'schot' : 'doorbraak');
  return d.join(' → ');
}
function herreken() {
  zetStatus();
  run = speelRun(st.reactie, st.keuzeA);
  ghost = st.vergelijk && st.met !== st.reactie ? speelRun(st.met, null) : null;
  alle = R.reacties.map(x => speelRun(x.id, null));
  events = gebeurtenissen(run);
  bouwPaden(); renderVergelijk();
  $('#tl').max = run.eind.toFixed(2);
  if (st.t > run.eind) st.t = run.eind;
  syncTijd();
}
function uitkomstTxt(r) { const u = r.uitkomst; return !u ? 'geen afronding' : u.type === 'doelpunt' ? 'doelpunt' : u.type === 'redding' ? 'redding' : 'onderschept'; }
function renderVergelijk() {
  if (st.zoek) {
    const best = alle.slice().sort((a, b) => gevaar(a) - gevaar(b))[0];
    $('#vtab thead').innerHTML = '<tr><th>Reactie</th><th>Kans bij schot</th><th>Uitkomst</th></tr>';
    $('#vtab tbody').innerHTML = alle.map(r => `<tr class="${r.reactie === st.reactie ? 'cur' : ''}"><td>${esc(reactie(r.reactie).naam)}${r === best ? ' (beste)' : ''}<br><span class="note">aanval: ${esc(route(r))}</span></td><td class="n">${r.uitkomst && r.uitkomst.q != null ? pct(r.uitkomst.q) : '–'}</td><td>${uitkomstTxt(r)}</td></tr>`).join('');
    return;
  }
  $('#vtab thead').innerHTML = '<tr><th>Reactie</th><th>Kans bij vangst</th><th>Uitkomst</th></tr>';
  $('#vtab tbody').innerHTML = alle.map(r => { const x = reactie(r.reactie), s = r.ops.find(o => o.id === 'schot');
    return `<tr class="${r.reactie === st.reactie ? 'cur' : ''}"><td>${esc(x.naam)}<br><span class="note">${!r.best ? 'geen keuze' : r.best.score < 0.15 ? 'geen goede kans' : 'beste keuze: ' + esc(optieLabel(r.best).toLowerCase())}</span></td><td class="n">${s ? pct(s.score) : '–'}</td><td>${uitkomstTxt(r)}</td></tr>`; }).join('');
}

// ---------- Weergave per moment ----------
function frameOp(r, t) { const fi = t / r.dt, a = Math.max(0, Math.min(r.frames.length - 1, Math.floor(fi))), b = Math.min(r.frames.length - 1, a + 1); return [r.frames[a], r.frames[b], Math.max(0, Math.min(1, fi - a))]; }
const L = (a, b, f) => a + (b - a) * f;
const lp = (p, q, f) => ({ x: L(p.x, q.x, f), z: L(p.z, q.z, f) });
// Houdingen. Arm: [naar voren/omhoog (negatief), zijwaarts, elleboog (negatief = gebogen)]. armen[0] = rechterarm (werparm).
const HOUDING = {
  klaar:    { zak: .10, voor: .10, R: [-0.45, .15, -1.25], L: [-0.45, .15, -1.25] },          // aanvaller zonder bal: handen klaar voor de vangst
  bal:      { zak: .12, voor: .15, R: [-0.95, .10, -1.15], L: [-0.85, .05, -1.05] },          // bal voor de borst, beschermd
  vangen:   { zak: .08, voor: .05, R: [-1.35, .25, -0.45], L: [-1.35, .25, -0.45] },          // handen omhoog als doel voor de pass
  haal:     { zak: .10, voor: -.12, R: [-2.55, .55, -1.55], L: [-1.05, .30, -0.35] },         // werparm hoog achter het hoofd
  worp:     { zak: .06, voor: .30, R: [-1.25, .20, -0.10], L: [-0.35, .35, -0.60] },          // werparm zwiept naar voren
  verdedig: { zak: .20, voor: .18, R: [-0.55, .95, -0.95], L: [-0.55, .95, -0.95] },          // armen wijd en half hoog: passlijnen dicht
  druk:     { zak: .14, voor: .12, R: [-2.65, .20, -0.25], L: [-1.35, .25, -0.25] },          // tegen de balbezitter: arm omhoog tegen de werparm, andere arm naar de bal
  blok:     { zak: .02, voor: .02, R: [-2.95, .12, -0.05], L: [-2.95, .12, -0.05] },          // blokken: beide armen gestrekt omhoog
  terug:    { zak: .16, voor: .10, R: [-0.30, 1.15, -0.55], L: [-0.30, 1.15, -0.55] },        // terugzakken: armen wijd, blik op de bal
  keeper:   { zak: .22, voor: .12, R: [-0.70, 1.05, -1.10], L: [-0.70, 1.05, -1.10] },
  redding:  { zak: .02, voor: -.05, R: [-2.55, .75, -0.10], L: [-2.55, .75, -0.10] },
  juich:    { zak: 0, voor: -.05, R: [-2.9, .5, -0.2], L: [-2.9, .5, -0.2] }
};
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function mengH(a, b, f) {
  const m = (x, y) => x + (y - x) * f, arm = (x, y) => [m(x[0], y[0]), m(x[1], y[1]), m(x[2], y[2])];
  return { zak: m(a.zak, b.zak), voor: m(a.voor, b.voor), R: arm(a.R, b.R), L: arm(a.L, b.L), sprong: m(a.sprong || 0, b.sprong || 0) };
}
// Momenten uit de simulatie: passes, schoten en vangsten per speler
function momenten(r) {
  if (r._mom) return r._mom;
  const m = []; let vorige = null;
  r.frames.forEach(f => {
    const b = f.ball;
    if (vorige) {
      if (b.mode === 'pass' && vorige.mode !== 'pass' && vorige.holder) m.push({ t: f.t, id: vorige.holder, type: 'pass', naar: b.focus });
      if (b.mode === 'schot' && vorige.mode !== 'schot' && vorige.holder) m.push({ t: f.t, id: vorige.holder, type: 'schot' });
    }
    vorige = b;
  });
  return (r._mom = m);
}
function zet(fig, p, kijk, vel, h, dt, nu) {
  fig.g.position.set(p.x, h.sprong || 0, p.z);
  const doelR = Math.atan2(kijk.x - p.x, kijk.z - p.z);
  let d = doelR - fig.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); fig.g.rotation.y += d * (dt > 0 ? Math.min(1, dt * 14) : 1);
  // vloeiend naar de nieuwe houding
  const k = dt > 0 ? 1 - Math.exp(-dt * 14) : 1;
  fig.pose = fig.pose ? mengH(fig.pose, h, k) : mengH(h, h, 0);
  const P = fig.pose, snel = Math.hypot(vel.x, vel.z);
  // looprichting t.o.v. de kijkrichting: vooruit of zijwaarts (schuifpas)
  const ry = fig.g.rotation.y, vf = vel.x * Math.sin(ry) + vel.z * Math.cos(ry), vz = vel.x * Math.cos(ry) - vel.z * Math.sin(ry);
  fig.fase += (dt > 0 ? snel * dt * 2.6 : 0);
  const amp = Math.min(1, snel / 4.5), zij = Math.abs(vz) > Math.abs(vf) * 1.2, sn = Math.sin(fig.fase);
  // door de knieen zakken
  const kz = Math.acos(clampN(1 - P.zak / 0.9, 0.2, 1));
  fig.lijf.position.y = -P.zak;
  fig.romp.rotation.x = P.voor + amp * 0.12 * Math.sign(vf || 1) * (zij ? 0 : 1);
  fig.benen.forEach((b, i) => {
    const s = i ? -1 : 1;
    if (zij) { b.dij.rotation.set(-kz, 0, s * (0.08 + amp * 0.22 * Math.abs(sn))); b.knie.rotation.x = 2 * kz; }
    else { const sw = amp * 0.75 * sn * s * Math.sign(vf || 1); b.dij.rotation.set(-kz + sw, 0, 0); b.knie.rotation.x = 2 * kz + amp * 0.9 * Math.max(0, -sn * s); }
  });
  fig.armen.forEach((a, i) => {
    const w = i === 0 ? P.R : P.L, s = i ? -1 : 1, slinger = zij ? 0 : amp * 0.55 * sn * s * Math.sign(vf || 1) * (1 - Math.min(1, Math.abs(w[0]) / 2));
    a.sch.rotation.set(w[0] - slinger, 0, a.kant * w[1]);
    a.elb.rotation.x = w[2];
  });
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
function handPos(fig, beide) {
  fig.g.updateMatrixWorld(true);
  fig.armen[0].hand.getWorldPosition(_v);
  if (beide) { fig.armen[1].hand.getWorldPosition(_w); _v.add(_w).multiplyScalar(0.5); }
  return _v.clone();
}
let vorigT = -1, juichen = 0;
function toon(dtReal, nu) {
  const [fa, fb, f] = frameOp(run, st.t), dtS = Math.max(1e-3, run.dt);
  const dtA = st.play ? dtReal * st.speed : 0, M = momenten(run), t = st.t;
  const bp = { x: L(fa.ball.x, fb.ball.x, f), y: L(fa.ball.y, fb.ball.y, f), z: L(fa.ball.z, fb.ball.z, f) };
  const mom = (id, type, voor, na) => M.find(m => m.id === id && m.type === type && t >= m.t - voor && t <= m.t + na);
  const schot = M.find(m => m.type === 'schot' && t >= m.t - 0.45 && t <= m.t + 0.5);
  const doelpunt = run.uitkomst && run.uitkomst.type === 'doelpunt' && t >= run.uitkomst.t + 0.5;
  let balHand = null;
  for (const a of SC.aanvallers) {
    const p = lp(fa.P[a.id], fb.P[a.id], f), vel = { x: (fb.P[a.id].x - fa.P[a.id].x) / dtS, z: (fb.P[a.id].z - fa.P[a.id].z) / dtS }, v = Math.hypot(vel.x, vel.z);
    const heeft = fa.ball.holder === a.id, krijgt = fa.ball.mode === 'pass' && fa.ball.focus === a.id;
    let h = HOUDING.klaar, beide = true;
    const ps = mom(a.id, 'pass', 0.3, 0.25), sc = mom(a.id, 'schot', 0.45, 0.45);
    if (sc) {                                           // sprongschot
      const u = (t - sc.t) / 0.45; beide = false;
      h = u < 0 ? mengH(HOUDING.bal, HOUDING.haal, clampN(1 + u * 1.6, 0, 1)) : mengH(HOUDING.haal, HOUDING.worp, clampN(u * 3, 0, 1));
      h = { ...h, sprong: 0.42 * Math.max(0, Math.cos(clampN(u, -1, 1) * Math.PI / 2)) };
    } else if (ps) {                                    // pass: uithalen en doorzwiepen
      const u = t - ps.t; beide = false;
      h = u < 0 ? mengH(HOUDING.bal, HOUDING.haal, clampN(1 + u / 0.3, 0, 1)) : mengH(HOUDING.haal, HOUDING.worp, clampN(u / 0.12, 0, 1));
    } else if (heeft) h = HOUDING.bal;
    else if (krijgt) h = HOUDING.vangen;
    else if (doelpunt) h = { ...HOUDING.juich, sprong: Math.abs(Math.sin(nu * 6 + a.nr)) * 0.2 };
    const kijk = heeft || krijgt || v < 0.5 ? (krijgt ? { x: bp.x, z: bp.z } : { x: S.GX, z: 0 }) : { x: p.x + vel.x * 0.8 + 2, z: p.z + vel.z * 0.8 };
    zet(aanv[a.id], p, kijk, vel, h, dtA, nu);
    if (heeft || (ps && t < ps.t) || (sc && t < sc.t)) balHand = handPos(aanv[a.id], beide);
  }
  verd.forEach((fig, j) => {
    const p = lp(fa.D[j], fb.D[j], f), vel = { x: (fb.D[j].x - fa.D[j].x) / dtS, z: (fb.D[j].z - fa.D[j].z) / dtS };
    const tg = fa.tg[j], hp = fa.ball.holder && fa.P[fa.ball.holder], afst = hp ? Math.hypot(hp.x - p.x, hp.z - p.z) : 99;
    const weg = (vel.x * (p.x - bp.x) + vel.z * (p.z - bp.z)) > 0 && Math.hypot(vel.x, vel.z) > 1.2;
    let h = HOUDING.verdedig;
    if (schot) { const sp = fa.P[schot.id] || fb.P[schot.id], ds = sp ? Math.hypot(sp.x - p.x, sp.z - p.z) : 99;
      if (ds < 3.2) { const u = (t - schot.t) / 0.45; h = { ...HOUDING.blok, sprong: 0.28 * Math.max(0, Math.cos(clampN(u, -1, 1) * Math.PI / 2)) }; } }
    if (h === HOUDING.verdedig) {
      if (fa.ball.holder === tg && afst < 2.8) h = HOUDING.druk;
      else if (weg) h = HOUDING.terug;
    }
    zet(fig, p, { x: bp.x, z: bp.z }, vel, h, dtA, nu);
  });
  { const kp = lp(fa.K, fb.K, f), kv = { x: (fb.K.x - fa.K.x) / dtS, z: (fb.K.z - fa.K.z) / dtS };
    let h = HOUDING.keeper;
    if (fa.ball.mode === 'schot' && run.uitkomst) { const u = clampN((t - run.uitkomst.t) / 0.35, 0, 1), kant = Math.sign((fa.ball.z || 0) - kp.z) || 1;
      h = mengH(HOUDING.keeper, HOUDING.redding, u); h = { ...h, sprong: 0.25 * Math.sin(u * Math.PI), R: [h.R[0], h.R[1] + (kant < 0 ? 0.6 : -0.2) * u, h.R[2]], L: [h.L[0], h.L[1] + (kant > 0 ? 0.6 : -0.2) * u, h.L[2]] }; }
    zet(keeper, kp, { x: bp.x, z: bp.z }, kv, h, dtA, nu); }
  // bal in de hand van de balbezitter, bij het loslaten vloeiend naar de baan
  if (balHand) bal.position.copy(balHand);
  else {
    const los = M.filter(m => t >= m.t && t < m.t + 0.15).pop();
    bal.position.set(bp.x, bp.y, bp.z);
    if (los && aanv[los.id]) { const hp2 = handPos(aanv[los.id], false), u = (t - los.t) / 0.15; bal.position.lerp(hp2, 1 - u); }
  }
  balRing.visible = !!fa.ball.holder; if (fa.ball.holder) balRing.position.set(bp.x, 0.025, bp.z);
  // schaduw-verdediging
  schaduw.forEach((g, j) => { g.g.visible = !!ghost; if (ghost) { const [ga, gb, gf] = frameOp(ghost, st.t); zet(g, lp(ga.D[j], gb.D[j], gf), bp, { x: 0, z: 0 }, HOUDING.verdedig, dtA, nu); } });
  // volgring
  const vp = volgPos(fa, fb, f); volgRing.visible = st.cam === 'volg' && !!vp; if (vp) volgRing.position.set(vp.x, 0.024, vp.z);
  // analyse
  const D = fa.D.map((d, j) => lp(d, fb.D[j], f)), hId = fa.ball.holder && fa.P[fa.ball.holder] ? fa.ball.holder : null;
  heat.visible = st.lagen.ruimte; if (heat.visible && st.t !== vorigT) tekenHeat(D);
  const hud = [];
  hud.push(`<span>Reactie: <b>${esc(reactie(st.reactie).naam)}</b></span>`);
  if (hId) {
    const p = lp(fa.P[hId], fb.P[hId], f), s = S.schotKans(p, D, R);
    hud.push(`<span>Bal: <b>${nrA(hId)}</b> ${esc(naamA(hId))}</span>`, `<span>Schietkans <b>${pct(s.q)}</b> · ${kansTxt(s.q)}</span>`);
    hoekMesh.visible = st.lagen.hoek && p.x < S.GX - 0.5; if (hoekMesh.visible && st.t !== vorigT) tekenHoek(p, s);
    let open = 0, tot = 0;
    SC.aanvallers.forEach((a, i) => { const m = passMeshes[i]; if (a.id === hId || !st.lagen.pass) { m.visible = false; return; }
      const q = lp(fa.P[a.id], fb.P[a.id], f), l = S.passLijn(p, q, D, R); tot++; if (l.open) open++;
      m.visible = true; m.geometry.dispose(); m.geometry = lint([p, q], 0.08, l.open ? 0 : 0.18); m.material.color.set(l.open ? '#2bd17a' : '#ff5a5a'); m.material.opacity = l.open ? .9 : .7; });
    for (let i = SC.aanvallers.length; i < passMeshes.length; i++) passMeshes[i].visible = false;
    hud.push(`<span>Open passlijnen <b>${open} van ${tot}</b></span>`);
    const rr = R.analyse.overtal_straal_m, na = SC.aanvallers.filter(a => { const q = fa.P[a.id]; return Math.hypot(q.x - p.x, q.z - p.z) <= rr; }).length, nd = D.filter(d => Math.hypot(d.x - p.x, d.z - p.z) <= rr).length;
    overtalRing.visible = st.lagen.overtal; overtalRing.scale.setScalar(rr); overtalRing.position.set(p.x, 0.02, p.z);
    overtalRing.material.color.set(na > nd ? '#2bd17a' : na < nd ? '#ff5a5a' : '#ffffff');
    if (st.lagen.overtal) hud.push(`<span>${na > nd ? 'Overtal' : na < nd ? 'Ondertal' : 'Gelijk aantal'} <b>${na} tegen ${nd}</b></span>`);
  } else { hoekMesh.visible = false; passMeshes.forEach(m => m.visible = false); overtalRing.visible = false; if (fa.ball.mode === 'pass') hud.push(`<span>Bal onderweg naar <b>${nrA(fa.ball.focus)}</b></span>`); }
  padGroep.visible = st.lagen.lijnen;
  const hudHtml = hud.join(''); if (hudHtml !== toon.h) { $('#hud').innerHTML = hudHtml; toon.h = hudHtml; }
  const ev = events.filter(e => e.t <= st.t + 1e-6).pop(), cap = $('#cap');
  const capTxt = ev && st.t - ev.t < 1.4 ? ev.txt : ''; if (cap.textContent !== capTxt) cap.textContent = capTxt; cap.style.opacity = capTxt ? 1 : 0;
  // publiek
  if (run.uitkomst && run.uitkomst.type === 'doelpunt' && st.t >= run.uitkomst.t + 0.4) juichen = Math.min(1, juichen + dtReal * 2); else juichen = Math.max(0, juichen - dtReal);
  const mtx = new THREE.Matrix4();
  pubData.forEach((p, i) => { mtx.makeTranslation(p.x, p.y + Math.sin(nu * 1.5 + p.f) * 0.03 + juichen * Math.abs(Math.sin(nu * 7 + p.f)) * 0.35, p.z); publiek.setMatrixAt(i, mtx); });
  publiek.instanceMatrix.needsUpdate = true;
  vorigT = st.t;
}

// ---------- Camera ----------
const orb = { az: -0.3, el: 0.55, dist: 27, zoom: 1 };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
function volgPos(fa, fb, f) { const id = st.volg; if (fa.P[id]) return lp(fa.P[id], fb.P[id], f); const j = R.verdedigers.findIndex(v => 'V' + v.nr === id); return j >= 0 ? lp(fa.D[j], fb.D[j], f) : null; }
function camDoel() {
  const w = stage.clientWidth, h = stage.clientHeight, asp = w / Math.max(1, h), tn = Math.tan(22.5 * Math.PI / 180);
  if (st.cam === 'boven') { const H = Math.max(8 / tn, 10.8 / (tn * asp)) * orb.zoom + 1; return { p: v3(13.2, H, 0), t: v3(13.2, 0, 0), up: v3(1, 0, 0) }; }
  if (st.cam === 'volg') {
    const [fa, fb, f] = frameOp(run, st.t), p = volgPos(fa, fb, f);
    if (p) { const isA = !!fa.P[st.volg], dx = S.GX - p.x, dz = -p.z, l = Math.hypot(dx, dz) || 1, s = isA ? 1 : -1, ux = dx / l * s, uz = dz / l * s;
      return { p: v3(p.x - ux * 4.6, 2.9, p.z - uz * 4.6), t: v3(p.x + ux * 6, 0.9, p.z + uz * 6), up: v3(0, 1, 0) }; }
  }
  const t = v3(13.5, 0, 0), d = orb.dist * orb.zoom;
  return { p: v3(t.x + d * Math.cos(orb.el) * Math.sin(orb.az), d * Math.sin(orb.el), t.z + d * Math.cos(orb.el) * Math.cos(orb.az)), t, up: v3(0, 1, 0) };
}
function camStap(dt) { lampen.visible = st.cam !== 'boven'; const c = camDoel(), k = 1 - Math.exp(-dt * 6); cam.position.lerp(c.p, k); camT.lerp(c.t, k); cam.up.lerp(c.up, k).normalize(); cam.lookAt(camT); }

// ---------- Invoer op het veld (orbit, zoom, tekenen) ----------
const ptrs = new Map(); let pinch0 = 0, zoom0 = 1;
const ray = new THREE.Raycaster(), vlakY = new THREE.Plane(v3(0, 1, 0), 0);
function grondPunt(e) { const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, cam); const p = new THREE.Vector3(); return ray.ray.intersectPlane(vlakY, p) ? { x: p.x, z: p.z } : null; }
function geldig(p) { let x = Math.max(0.5, Math.min(19.6, p.x)), z = Math.max(-9.7, Math.min(9.7, p.z)); if (S.dGoal(x, z) < 6.2) { const q = S.opLijn(S.hoek(x, z), 6.2); x = q.x; z = q.z; } return { x, z }; }
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch {} ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (st.teken) { const p = grondPunt(e); tekenPts = p ? [geldig(p)] : []; return; }
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = orb.zoom; }
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return; const o = ptrs.get(e.pointerId);
  if (st.teken) { const p = grondPunt(e); if (p) { const q = geldig(p), l = tekenPts[tekenPts.length - 1]; if (!l || Math.hypot(q.x - l.x, q.z - l.z) > 0.5) { tekenPts.push(q); toonTekening(); } } return; }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) orb.zoom = Math.max(0.45, Math.min(1.8, zoom0 * pinch0 / d)); return; }
  if (st.cam === 'tribune') { orb.az -= (e.clientX - o.x) * 0.005; orb.el = Math.max(0.12, Math.min(1.45, orb.el + (e.clientY - o.y) * 0.004)); }
});
const los = e => {
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = 0;
  if (st.teken && tekenPts.length) {
    const a = SC.aanvallers.find(a => a.id === st.teken), pts = tekenPts.filter((p, i) => i % Math.ceil(tekenPts.length / 8) === 0 || i === tekenPts.length - 1);
    if (pts.length >= 2 || Math.hypot(pts[0].x - a.start[0], pts[0].z - a.start[1]) > 0.5) { a.pad = pts.map(p => [+p.x.toFixed(2), +p.z.toFixed(2)]); if (!a.vertrek_s && a.id !== SC.bal_start) a.vertrek_s = 0.5; if (a.snelheid_ms < 3) a.snelheid_ms = 4.4; }
    st.teken = null; tekenPts = []; toonTekening(); $('#hint').hidden = true; renderTeken(); herstart();
  }
};
cv.addEventListener('pointerup', los); cv.addEventListener('pointercancel', los);
cv.addEventListener('wheel', e => { e.preventDefault(); orb.zoom = Math.max(0.45, Math.min(1.8, orb.zoom * (1 + Math.sign(e.deltaY) * 0.08))); }, { passive: false });
function toonTekening() {
  if (tekenMesh) { scene.remove(tekenMesh); tekenMesh.geometry.dispose(); tekenMesh = null; }
  if (!st.teken) return; const a = SC.aanvallers.find(a => a.id === st.teken);
  const pts = [{ x: a.start[0], z: a.start[1] }, ...tekenPts]; if (pts.length < 2) return;
  tekenMesh = new THREE.Mesh(lint(pts, 0.16), laagMat('#f4b400', 1)); tekenMesh.position.y = 0.04; scene.add(tekenMesh);
}

// ---------- Afspelen ----------
function syncTijd() { $('#tl').value = st.t; $('#tijd').textContent = st.t.toFixed(2).replace('.', ',') + ' s'; }
function speelKnop() { $('#bPlay').setAttribute('aria-label', st.play ? 'Pauze' : 'Afspelen'); $('#bPlay').title = st.play ? 'Pauze' : 'Afspelen'; $('#playIco').innerHTML = st.play ? '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' : '<path d="M7 4v16l13-8z"/>'; }
function speel() { if (st.t >= run.eind - 1e-3) herstart(true); st.play = true; sluitKaart(); speelKnop(); }
function pauze() { st.play = false; speelKnop(); }
function herstart(stil) { st.t = 0; st.gevraagd = { v: false, a: false }; st.keuzeA = null; st.klaar = false; if (!stil) pauze(); sluitKaart(); herreken(); }
function stap(d) { pauze(); st.t = Math.max(0, Math.min(run.eind, st.t + d)); syncTijd(); }

// ---------- Beslismomenten en uitkomst ----------
const kaart = $('#kaart');
function toonKaart(html, zij) { kaart.innerHTML = html; kaart.classList.remove('breed'); $('#over').hidden = false; $('#over').classList.toggle('zij', !!zij); kaart.querySelector('button')?.focus(); }
function sluitKaart() { $('#over').hidden = true; }
function vraagVerdediger() {
  const b = SC.beslismomenten?.verdediger;
  const v5 = R.verdedigers.find(v => v.nr === (b?.speler || 5)) || R.verdedigers[2];
  const vraag = (b?.vraag || 'Jij bent nummer {nr} ({pos}) in een {sys}-verdediging. Hoe reageert de verdediging?').replace('{nr}', v5.nr).replace('{pos}', v5.positie).replace('{sys}', sysNaam());
  toonKaart(`<h2>Wat doe jij nu?</h2><p>${esc(vraag)}</p>
    <div class="opts">${R.reacties.map(r => `<button data-r="${esc(r.id)}"><b>${esc(r.naam)}</b><small>${esc(r.kort)}</small></button>`).join('')}</div>`, true);
  kaart.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    const r = reactie(b.dataset.r); st.reactie = r.id; st.gevraagd.v = true; renderReac(); herreken();
    kaart.querySelectorAll('[data-r]').forEach(x => { x.disabled = true; const rr = reactie(x.dataset.r); if (rr.goed) x.classList.add('goed'); else if (x === b) x.classList.add('fout'); });
    kaart.insertAdjacentHTML('beforeend', `<div class="fb"><b>${r.goed ? 'Goed gekozen.' : 'Dit levert de aanval een kans op.'}</b> ${esc(r.uitleg)}</div><div class="row"><button class="btn pri" id="verder">Kijk wat er gebeurt</button></div>`);
    $('#verder').onclick = speel; $('#verder').focus();
  });
}
function vraagAanvaller() {
  const h = run.beslisFrame.ball.holder, a = SC.aanvallers.find(x => x.id === h);
  toonKaart(`<h2>Wat doe jij nu?</h2><p>Jij bent nummer ${a.nr} (${esc(a.naam)}) en je vangt net de bal. Kijk naar de groene ruimte, de passlijnen en je schiethoek.</p>
    <div class="opts">${run.ops.map(o => `<button data-o="${esc(o.id)}"><b>${esc(optieLabel(o))}</b></button>`).join('')}</div>`, true);
  kaart.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
    const o = run.ops.find(x => x.id === b.dataset.o), best = run.best, goed = o.score >= best.score - 0.03;
    kaart.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; const oo = run.ops.find(y => y.id === x.dataset.o); x.insertAdjacentHTML('beforeend', `<small>${esc(optieUitleg(oo))} Kans: ${pct(oo.score)}.</small>`); if (oo.id === best.id) x.classList.add('goed'); else if (x === b) x.classList.add('fout'); });
    kaart.insertAdjacentHTML('beforeend', `<div class="fb"><b>${goed ? 'Goede keuze.' : 'Er was een betere keuze.'}</b> ${goed ? esc(optieUitleg(o)) : `Beter was: ${esc(optieLabel(best).toLowerCase())}. ${esc(optieUitleg(best))}`}</div><div class="row"><button class="btn pri" id="verder">Speel verder</button></div>`);
    st.keuzeA = o.id; st.gevraagd.a = true; herreken();
    $('#verder').onclick = speel; $('#verder').focus();
  });
}
function toonUitkomst() {
  const u = run.uitkomst, r = reactie(st.reactie);
  const titel = !u ? 'Einde van de situatie' : u.type === 'doelpunt' ? 'Doelpunt' : u.type === 'redding' ? 'Redding van de keeper' : 'Bal onderschept';
  const ander = alle.filter(x => x.reactie !== st.reactie).sort((a, b) => (uitkomstTxt(a) === 'doelpunt') - (uitkomstTxt(b) === 'doelpunt'))[0];
  const kz = run.keuze ? `<p>De aanvaller koos: <b>${esc(optieLabel(run.keuze).toLowerCase())}</b>. ${esc(optieUitleg(run.keuze))}${u && u.q != null ? ` Schietkans bij het schot: ${pct(u.q)} (${kansTxt(u.q)}).` : ''}</p>` : '';
  toonKaart(`<h2>${titel}</h2><p><b>${esc(r.naam)}:</b> ${esc(gevolg(r))}</p>${kz}
    <div class="row"><button class="btn" id="kSluit">Sluiten</button>${ander ? `<button class="btn" id="kVerg">Vergelijk met ${esc(reactie(ander.reactie).naam.toLowerCase())}</button>` : ''}<button class="btn pri" id="kOpn">Opnieuw</button></div>`);
  $('#kSluit').onclick = sluitKaart; $('#kOpn').onclick = () => { herstart(true); speel(); };
  if (ander) $('#kVerg').onclick = () => { st.vergelijk = true; st.met = ander.reactie; $('#verg').checked = true; $('#met').value = st.met; herstart(true); speel(); };
}

// ---------- Paneel ----------
function renderReac() {
  $('#reac').innerHTML = R.reacties.map(r => `<button data-r="${esc(r.id)}" aria-pressed="${r.id === st.reactie}"><b>${esc(r.naam)}</b><small>${esc(r.kort)}</small></button>`).join('');
  $$('#reac button').forEach(b => b.onclick = () => { st.reactie = b.dataset.r; renderReac(); herreken(); });
  $('#met').innerHTML = R.reacties.map(r => `<option value="${esc(r.id)}">Schaduw: ${esc(r.naam)}</option>`).join(''); $('#met').value = st.met;
}
function renderVolg() {
  $('#volg').innerHTML = `<optgroup label="Aanval">${SC.aanvallers.map(a => `<option value="${esc(a.id)}">${a.nr} ${esc(a.naam)}</option>`).join('')}</optgroup><optgroup label="Verdediging">${R.verdedigers.map(v => `<option value="V${v.nr}">${v.nr} ${esc(v.positie)}</option>`).join('')}</optgroup>`;
  $('#volg').value = st.volg;
}
function renderTeken() {
  $('#teken').innerHTML = SC.aanvallers.filter(a => !/H$/.test(a.id)).map(a => `<button data-a="${esc(a.id)}" aria-pressed="${st.teken === a.id}">${a.nr} ${esc(a.naam)}</button>`).join('');
  $$('#teken button').forEach(b => b.onclick = () => {
    st.teken = st.teken === b.dataset.a ? null : b.dataset.a; renderTeken(); pauze(); st.t = 0; syncTijd();
    if (st.teken) { zetCam('boven'); const a = SC.aanvallers.find(x => x.id === st.teken); $('#hint').hidden = false; $('#hint').textContent = `Sleep op het veld de looplijn van ${a.nr} (${a.naam}). Hij begint op zijn huidige plek.`; sluitPaneel(); }
    else $('#hint').hidden = true;
  });
  const lp = lastPass(); $('#passBox').hidden = !lp; if (!lp) return;
  $('#passLbl').textContent = `${SC.passes.length > 1 ? 'Laatste pass' : 'Pass'} van ${nrA(lp.van)} (${naamA(lp.van)}) naar`;
  $('#passNaar').innerHTML = SC.aanvallers.filter(a => a.id !== lp.van).map(a => `<option value="${esc(a.id)}">${a.nr} ${esc(a.naam)}</option>`).join('');
  $('#passNaar').value = lp.naar; $('#passT').value = lp.t; $('#ptLbl').textContent = lp.t.toFixed(2).replace('.', ',') + ' s';
}
function zetCam(c) { st.cam = c; $$('#cams button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); }
const paneel = $('#panel');
function sluitPaneel() { paneel.classList.remove('open'); $('#paneelKnop').setAttribute('aria-expanded', 'false'); }
$('#paneelKnop').onclick = () => { const o = paneel.classList.toggle('open'); $('#paneelKnop').setAttribute('aria-expanded', o); };
$$('#cams button').forEach(b => b.onclick = () => zetCam(b.dataset.c));
$('#volg').onchange = e => { st.volg = e.target.value; zetCam('volg'); };
$('#verg').onchange = e => { st.vergelijk = e.target.checked; herreken(); };
$('#met').onchange = e => { st.met = e.target.value; st.vergelijk = true; $('#verg').checked = true; herreken(); };
$$('[data-l]').forEach(c => c.onchange = () => { st.lagen[c.dataset.l] = c.checked; vorigT = -1; });
$('#passNaar').onchange = e => { lastPass().naar = e.target.value; st.volg = e.target.value; herstart(); };
$('#passT').oninput = e => { lastPass().t = +e.target.value; $('#ptLbl').textContent = lastPass().t.toFixed(2).replace('.', ',') + ' s'; };
$('#passT').onchange = () => herstart();
$('#herstel').onclick = () => { store.del('-sc-' + SC.id); SC = laadSc(SC.id); renderTeken(); bouwSpelers(); herstart(); };
function zetZoekKnop() { $('#zoekKnop').textContent = st.zoek ? 'Zoeken uitzetten' : 'Zoek de beste oplossing'; $('#zoekKnop').setAttribute('aria-pressed', st.zoek); $('#drLbl').textContent = pct(st.drempel); $('#mpLbl').textContent = st.maxPass; zetStatus(); }
// Uitklapbare blokken in het zijpaneel: één tegelijk open, de keuze wordt onthouden
function zetStatus() {
  const z = $('#stZoek'); if (z) { z.textContent = st.zoek ? 'aan · ' + pct(st.drempel) : 'uit'; z.classList.toggle('aan', !!st.zoek); }
  const v = $('#stVerg'); if (v) { const r = st.vergelijk && R && R.reacties.find(x => x.id === st.met); v.textContent = r ? 'schaduw: ' + r.naam : 'uit'; v.classList.toggle('aan', !!r); }
  const w = $('#stWeer'); if (w) { const c = document.querySelector('#cams [aria-pressed=true]'); w.textContent = c ? c.textContent : ''; }
}
{
  const bl = [...document.querySelectorAll('details.blok')], open = store.get('-blok');
  bl.forEach(d => {
    d.open = d.dataset.b === open;
    d.addEventListener('toggle', () => {
      if (d.open) { bl.forEach(o => { if (o !== d) o.open = false; }); store.set('-blok', d.dataset.b); }
      else if (!bl.some(o => o.open)) store.set('-blok', '');
    });
  });
  document.querySelector('#cams').addEventListener('click', () => setTimeout(zetStatus));
  $('#verg').addEventListener('change', () => setTimeout(zetStatus));
  $('#met').addEventListener('change', () => setTimeout(zetStatus));
}
function zoekResultaat() {
  const rij = alle.slice().sort((a, b) => gevaar(a) - gevaar(b)), b = rij[0], rb = reactie(b.reactie);
  toonKaart(`<h2>Beste verdediging: ${esc(rb.naam)}</h2><p>De app heeft elke reactie tegen ${esc(SC.titel.toLowerCase())} (${esc(sysNaam())}) doorgerekend. De aanval speelt de bal rond tot iemand minstens <b>${pct(st.drempel)}</b> schietkans heeft, met hooguit ${st.maxPass} extra passes.</p>
    <table><thead><tr><th>Reactie</th><th>Aanval</th><th>Uitkomst</th></tr></thead><tbody>${rij.map(r => `<tr class="${r === b ? 'cur' : ''}"><td>${esc(reactie(r.reactie).naam)}</td><td>${esc(route(r))}</td><td>${uitkomstTxt(r)}${r.uitkomst && r.uitkomst.q != null ? ' (' + pct(r.uitkomst.q) + ')' : ''}</td></tr>`).join('')}</tbody></table>
    <p class="note" style="margin-top:8px">Bij een hogere drempel speelt de aanval langer door; bij een lagere schiet hij eerder. Of het schot erin gaat hangt af van "doelpunt vanaf" in de regels (${pct(R.analyse.doelpunt_vanaf)}).</p>
    <div class="row"><button class="btn" id="zSluit">Sluiten</button><button class="btn pri" id="zSpeel">Speel ${esc(rb.naam.toLowerCase())} af</button></div>`);
  $('#zSluit').onclick = sluitKaart;
  $('#zSpeel').onclick = () => { st.reactie = b.reactie; renderReac(); herstart(true); speel(); };
}
$('#zoekKnop').onclick = () => { st.zoek = !st.zoek; store.set('-zoek', { d: st.drempel, m: st.maxPass }); zetZoekKnop(); herstart(true); if (st.zoek) zoekResultaat(); };
$('#drempel').oninput = e => { st.drempel = +e.target.value; $('#drLbl').textContent = pct(st.drempel); };
$('#drempel').onchange = () => { store.set('-zoek', { d: st.drempel, m: st.maxPass }); if (st.zoek) { herstart(true); zoekResultaat(); } };
$('#maxPass').oninput = e => { st.maxPass = +e.target.value; $('#mpLbl').textContent = st.maxPass; };
$('#maxPass').onchange = () => { store.set('-zoek', { d: st.drempel, m: st.maxPass }); if (st.zoek) { herstart(true); zoekResultaat(); } };
$('#pat').onchange = $('#pat2').onchange = e => kiesPat(e.target.value);
$('#rol').onchange = $('#rol2').onchange = e => { st.rol = e.target.value; $('#rol').value = $('#rol2').value = st.rol; herstart(); };
$$('#lvl button').forEach(b => b.onclick = () => kiesNiv(b.dataset.n));
$('#bPlay').onclick = () => st.play ? pauze() : speel();
$('#bRestart').onclick = () => herstart();
$('#bTerug').onclick = () => stap(-0.1);
$('#bVooruit').onclick = () => stap(0.1);
$('#tl').oninput = e => { pauze(); st.t = +e.target.value; syncTijd(); };
$$('#spd button').forEach(b => b.onclick = () => zetSpeed(+b.dataset.s));
addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range') return; if (e.key === ' ') { e.preventDefault(); st.play ? pauze() : speel(); } if (e.key === 'ArrowRight') stap(0.1); if (e.key === 'ArrowLeft') stap(-0.1); });

// Regels-editor
function jsonEditor() {
  let tab = 'regels';
  const teken = () => {
    toonKaart(`<h2>Regels aanpassen</h2><div class="seg" style="margin-bottom:8px"><button data-t="regels" aria-pressed="${tab === 'regels'}">Gedrag verdediging</button><button data-t="scenario" aria-pressed="${tab === 'scenario'}">Scenario</button></div>
      <textarea id="json" spellcheck="false" aria-label="JSON"></textarea><div class="err" id="err"></div>
      <p class="note">Wijzigingen bewaar je in deze browser. Wil je ze voor iedereen? Kopieer de tekst en vervang het bestand ${tab}.json van de app.</p>
      <div class="row"><button class="btn" id="eStd">Standaard terugzetten</button><button class="btn" id="eKop">Kopiëren</button><button class="btn" id="eSluit">Sluiten</button><button class="btn pri" id="eOk">Toepassen</button></div>`);
    $('#json').value = JSON.stringify(tab === 'regels' ? R : SC, null, 2);
    kaart.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; teken(); });
    $('#eSluit').onclick = sluitKaart;
    $('#eKop').onclick = async () => { try { await navigator.clipboard.writeText($('#json').value); $('#err').textContent = 'Gekopieerd.'; } catch { $('#json').select(); $('#err').textContent = 'Kopiëren lukt hier niet; de tekst is geselecteerd.'; } };
    $('#eStd').onclick = () => { if (tab === 'regels') { R = clone(R0); sysLink(); store.del('-regels'); } else { store.del('-sc-' + SC.id); SC = laadSc(SC.id); } na(); teken(); $('#err').textContent = 'Standaard teruggezet.'; };
    $('#eOk').onclick = () => {
      let o; try { o = JSON.parse($('#json').value); } catch (x) { $('#err').textContent = 'Geen geldige JSON: ' + x.message; return; }
      const fout = tab === 'regels' ? (!o.algemeen || !o.analyse || !(o.systemen || Array.isArray(o.verdedigers)) || !(o.patronen || Array.isArray(o.reacties)) ? 'Er ontbreekt algemeen, analyse, systemen of patronen.' : '')
        : (!Array.isArray(o.aanvallers) || !o.bal_start ? 'Er ontbreekt aanvallers of bal_start.' : '');
      if (!fout && tab !== 'regels') { if (!o.passes) o.passes = o.pass ? [o.pass] : []; delete o.pass; o.id = SC.id; }
      if (fout) { $('#err').textContent = fout; return; }
      const oud = tab === 'regels' ? R : SC; if (tab === 'regels') { R = o; sysLink(); } else SC = o;
      try { na(); } catch (x) { if (tab === 'regels') R = oud; else SC = oud; na(); $('#err').textContent = 'Deze regels geven een fout: ' + x.message; return; }
      store.set(tab === 'regels' ? '-regels' : '-sc-' + SC.id, o); $('#err').textContent = 'Toegepast en bewaard.';
    };
  };
  const na = () => { if (!R.reacties.some(r => r.id === st.reactie)) st.reactie = R.reacties[0].id; bouwSpelers(); renderSys(); renderReac(); renderVolg(); renderTeken(); herstart(true); };
  pauze(); teken();
}

// Eenvoudig instelscherm voor trainers
const SL = [
  ['algemeen', 'reactietijd_s', 'Reactietijd', 'Hoe lang een verdediger nodig heeft om te zien wat er gebeurt.', 0.05, 0.8, 0.05, 's'],
  ['algemeen', 'snelheid_verdediger_ms', 'Loopsnelheid verdedigers', 'Hoe snel een verdediger naar zijn nieuwe plek loopt.', 3, 6.5, 0.1, 'm/s'],
  ['algemeen', 'uitstap_afstand_m', 'Uitstappen: afstand tot de bal', 'Hoe dicht de verdediger bij de balbezitter komt. Kleiner = meer druk.', 0.5, 2.5, 0.1, 'm'],
  ['algemeen', 'max_uitstap_m', 'Uitstappen: niet verder dan', 'Verder van het doel stapt niemand uit.', 7, 11, 0.1, 'm'],
  ['algemeen', 'terugzakken_naar_bal', 'Terugzakken: schuin naar de bal', 'Krijgt je man de bal niet, dan zak je meteen terug. Hoe schuiner, hoe meer je naar de bal toe terugloopt.', 0, 0.8, 0.05, '%'],
  ['algemeen', 'basis_afstand_m', 'Zakken: plek bij de 6 meter', 'Waar verdedigers staan als ze niet uitstappen.', 6.1, 7.5, 0.1, 'm'],
  ['algemeen', 'helpen_naar_bal', 'Helpen naar de balkant', 'Hoeveel een verdediger met een eigen tegenstander naar de bal schuift.', 0, 0.6, 0.02, '%'],
  ['algemeen', 'verschuiven_naar_bal', 'Meeschuiven zonder tegenstander', 'Hoeveel een verdediger zonder eigen tegenstander naar de bal schuift.', 0, 0.8, 0.05, '%'],
  ['algemeen', 'meeschuiven_naar_bal', 'Blok schuift mee met de bal', 'Hoeveel elke verdediger met een eigen tegenstander mee naar de balkant schuift.', 0, 0.3, 0.01, '%'],
  ['algemeen', 'helpzijde_zakken_m', 'Helpzijde: terugzakken', 'Verdedigers ver van de bal zakken zo veel meter terug richting de 6 meter.', 0, 1.5, 0.1, 'm'],
  ['algemeen', 'helpzijde_indraaien', 'Helpzijde: indraaien', 'Hoeveel verdedigers ver van de bal naar het midden indraaien.', 0, 0.5, 0.05, '%'],
  ['algemeen', 'zone_rand_graden', 'Breedte van een zone', 'Hoe ver een zoneverdediger van zijn eigen plek af mag. Wie meeloopt negeert dit.', 4, 20, 1, '°'],
  ['algemeen', 'botsing_vertraging', 'Snelheid als verdedigers botsen', 'Hoe hard je nog loopt als je een medespeler in de weg loopt.', 0.1, 1, 0.05, '%'],
  ['aanval', 'terug_snelheid_ms', 'Terugzakken na de pass', 'Hoe snel een aanvaller na zijn pass terugloopt naar zijn plek.', 2, 6, 0.1, 'm/s'],
  ['aanval', 'opbouw_diepte_m', 'Opbouwspelers terug op diepte', 'Tot hoe ver van het doel een opbouwspeler terugzakt, voor aanloop naar de volgende actie.', 8.5, 11.5, 0.1, 'm'],
  ['aanval', 'opbouw_mee_naar_bal', 'Opbouwspelers schuiven mee', 'Hoeveel een opbouwspeler zijn plek naar de bal aanpast. Hoeken blijven altijd breed.', 0, 0.5, 0.05, '%'],
  ['aanval', 'cirkel_mee_naar_bal', 'Cirkelloper schuift mee', 'Hoeveel de cirkelloper mee naar de balkant schuift.', 0, 0.8, 0.05, '%'],
  ['analyse', 'vrije_ruimte_m', 'Vrije ruimte vanaf', 'Zo ver van elke verdediger kleurt de vloer groen.', 1.5, 4, 0.1, 'm'],
  ['analyse', 'passlijn_dicht_m', 'Passlijn dicht als een verdediger binnen', 'Staat een verdediger dichter bij de passlijn, dan is hij dicht.', 0.4, 1.5, 0.05, 'm'],
  ['analyse', 'doelpunt_vanaf', 'Doelpunt vanaf schietkans', 'Bij deze schietkans of hoger gaat het schot erin.', 0.2, 0.8, 0.02, '%']
];
const fmt = (v, u) => u === '%' ? Math.round(v * 100) + '%' : String(+(+v).toFixed(2)).replace('.', ',') + (u === '°' ? '°' : ' ' + u);
function trainerEditor() {
  pauze();
  let rid = st.reactie, tm = 0;
  const bewaar = (opnieuw) => { clearTimeout(tm); tm = setTimeout(() => { store.set('-regels', R); if (opnieuw) { herreken(); renderReac(); } const e = $('#err'); if (e) e.textContent = 'Bewaard. Het veld laat de nieuwe regels zien.'; }, 150); };
  const sl = ([g, k, lab, uit, mi, ma, stp, u]) => `<label class="sl"><span><b>${lab}</b><output>${fmt(R[g][k], u)}</output></span><input type="range" data-p="${g}.${k}" data-u="${u}" min="${mi}" max="${ma}" step="${stp}" value="${R[g][k]}"><small>${uit}</small></label>`;
  const teken = () => {
    const scr = kaart.scrollTop, r = R.reacties.find(x => x.id === rid) || R.reacties[0]; rid = r.id;
    toonKaart(`<h2>Spelregels instellen</h2><p class="note">Verschuif een regel en zie meteen wat de verdediging doet. Je instellingen worden in deze browser bewaard.</p>
      <h3 class="eh">Breedte van de aanval</h3>
      <p class="note">Oudere spelers staan breder: zo blijven alle aanvalslijnen open. Bij de A-jeugd staan de hoeken bijna op de zijlijn.</p>
      ${['D', 'C', 'B', 'A'].map(n => `<label class="sl"><span><b>${n}-jeugd</b><output>${fmt((R.breedte || R0.breedte)[n], '%')}</output></span><input type="range" data-br="${n}" data-u="%" min="0.7" max="1.2" step="0.02" value="${(R.breedte || R0.breedte)[n]}"></label>`).join('')}
      <h3 class="eh">Aanval: terugzakken na de pass</h3>
      <p class="note">Na zijn pass loopt een aanvaller terug naar zijn plek. Die plek schuift een beetje mee met de bal.</p>
      ${SL.filter(x => x[0] === 'aanval').map(sl).join('')}
      <h3 class="eh">Hoe verdedigt het team?</h3>${SL.filter(x => x[0] === 'algemeen').map(sl).join('')}
      <h3 class="eh">Opstelling bij ${esc(sysNaam())}</h3>
      <div class="seg">${Object.entries(R.systemen).map(([k, x]) => `<button data-esys="${esc(k)}" aria-pressed="${k === R.systeem}">${esc(x.naam || k)}</button>`).join('')}</div>
      <p class="note">Hoek: 0° is recht voor het doel, min is de linkerkant van de aanval. Diepte: afstand tot het doel.</p>
      ${R.verdedigers.map((v, j) => `<div class="vd"><b>${v.nr} ${esc(v.positie)}</b>
        <label class="sl"><span>Hoek<output>${fmt(v.hoek, '°')}</output></span><input type="range" data-vh="${j}" data-u="°" min="-80" max="80" step="1" value="${v.hoek}"></label>
        <label class="sl"><span>Diepte<output>${fmt(v.diepte || R.algemeen.basis_afstand_m, 'm')}</output></span><input type="range" data-vd="${j}" data-u="m" min="6.1" max="11" step="0.1" value="${v.diepte || R.algemeen.basis_afstand_m}"></label></div>`).join('')}
      <h3 class="eh">Reacties tegen: ${esc(SC.titel.toLowerCase())}</h3>
      <div class="seg">${R.reacties.map(x => `<button data-rid="${esc(x.id)}" aria-pressed="${x.id === rid}">${esc(x.naam)}</button>`).join('')}</div>
      <label class="f">Naam<input data-rk="naam" value="${esc(r.naam)}"></label>
      <label class="chk"><input type="checkbox" data-rb="uitstappen" ${r.uitstappen ? 'checked' : ''}> Uitstappen op de balbezitter</label>
      <label class="chk"><input type="checkbox" data-rb="helpen" ${r.helpen ? 'checked' : ''}> Helpen naar de balkant</label>
      <label class="chk"><input type="checkbox" data-rb="goed" ${r.goed ? 'checked' : ''}> Dit is de goede keuze (groen bij de vraag)</label>
      <div class="f"><b>Wie loopt mee met zijn eigen man?</b> Wie meeloopt verlaat zijn zone; de rest neemt over.</div>
      ${R.verdedigers.map(v => `<label class="chk"><input type="checkbox" data-mv="${v.nr}" ${(r.man_volgen || []).includes(v.nr) ? 'checked' : ''}> ${v.nr} ${esc(v.positie)} volgt ${nrA(v.man)} (${esc(naamA(v.man))})</label>`).join('')}
      <label class="chk"><input type="checkbox" id="eigenRt" ${r.reactietijd_s != null ? 'checked' : ''}> Eigen reactietijd voor deze reactie (bijvoorbeeld sneller door te praten)</label>
      ${r.reactietijd_s != null ? `<label class="sl"><span><b>Reactietijd bij ${esc(r.naam.toLowerCase())}</b><output>${fmt(r.reactietijd_s, 's')}</output></span><input type="range" id="rt" data-u="s" min="0.05" max="0.8" step="0.01" value="${r.reactietijd_s}"></label>` : ''}
      <label class="f">Korte uitleg<input data-rk="kort" value="${esc(r.kort)}"></label>
      <label class="f">Uitleg na de keuze<textarea data-rk="uitleg" rows="3">${esc(r.uitleg)}</textarea></label>
      <label class="f">Wat er dan gebeurt (bij ${esc(sysNaam())})<textarea data-rg rows="3">${esc(gevolg(r))}</textarea></label>
      <h3 class="eh">Wanneer is er een kans?</h3>${SL.filter(x => x[0] === 'analyse').map(sl).join('')}
      <div class="err" id="err" role="status"></div>
      <div class="row"><button class="btn" id="eStd">Standaard terugzetten</button><button class="btn" id="eJson">Geavanceerd (JSON)</button><button class="btn pri" id="eOk">Klaar</button></div>`, true);
    kaart.classList.add('breed'); kaart.scrollTop = scr;
    kaart.querySelectorAll('[data-p]').forEach(i => i.oninput = () => { const [g, k] = i.dataset.p.split('.'); R[g][k] = +i.value; i.previousElementSibling.querySelector('output').textContent = fmt(+i.value, i.dataset.u); vorigT = -1; bewaar(true); });
    kaart.querySelectorAll('[data-rid]').forEach(b => b.onclick = () => { rid = b.dataset.rid; st.reactie = rid; renderReac(); herreken(); teken(); });
    kaart.querySelectorAll('[data-br]').forEach(i => i.oninput = () => { R.breedte = R.breedte || clone(R0.breedte); R.breedte[i.dataset.br] = +i.value; i.previousElementSibling.querySelector('output').textContent = fmt(+i.value, '%'); clearTimeout(i._t); i._t = setTimeout(() => { if (i.dataset.br === st.niveau) { spreid(SC, breedte()); bouwSpelers(); } bewaar(true); }, 150); });
    kaart.querySelectorAll('[data-vh],[data-vd]').forEach(i => i.oninput = () => { const v = R.verdedigers[+(i.dataset.vh ?? i.dataset.vd)]; if (i.dataset.vh != null) v.hoek = +i.value; else v.diepte = +i.value; i.previousElementSibling.querySelector('output').textContent = fmt(+i.value, i.dataset.u); bewaar(true); });
    kaart.querySelectorAll('[data-esys]').forEach(b => b.onclick = () => { kiesSys(b.dataset.esys); teken(); });
    kaart.querySelector('[data-rg]').oninput = e => { if (R.systeem === '6:0') r.gevolg = e.target.value; else { r.gevolg_systeem = r.gevolg_systeem || {}; r.gevolg_systeem[R.systeem] = e.target.value; } bewaar(false); };
    kaart.querySelectorAll('[data-rk]').forEach(i => i.oninput = () => { r[i.dataset.rk] = i.value; bewaar(i.dataset.rk === 'naam'); });
    kaart.querySelectorAll('[data-rb]').forEach(i => i.onchange = () => { r[i.dataset.rb] = i.checked; bewaar(true); });
    kaart.querySelectorAll('[data-mv]').forEach(i => i.onchange = () => { r.man_volgen = [...kaart.querySelectorAll('[data-mv]:checked')].map(x => +x.dataset.mv); bewaar(true); });
    $('#eigenRt').onchange = e => { if (e.target.checked) r.reactietijd_s = R.algemeen.reactietijd_s; else delete r.reactietijd_s; bewaar(true); teken(); };
    if ($('#rt')) $('#rt').oninput = e => { r.reactietijd_s = +e.target.value; e.target.previousElementSibling.querySelector('output').textContent = fmt(r.reactietijd_s, 's'); bewaar(true); };
    $('#eStd').onclick = () => { R = clone(R0); sysLink(); store.del('-regels'); bouwSpelers(); renderSys(); renderReac(); renderVolg(); herstart(true); teken(); $('#err').textContent = 'Standaardregels teruggezet.'; };
    $('#eJson').onclick = () => { kaart.classList.remove('breed'); jsonEditor(); };
    $('#eOk').onclick = () => { kaart.classList.remove('breed'); sluitKaart(); herstart(true); };
  };
  teken();
}
$('#regelsKnop').onclick = trainerEditor;

// Startscherm
function startKaart() {
  const niv = [['D', 'Man-tegen-man en open verdediging, vrijlopen, geven en gaan'], ['C', 'Offensieve verdediging (3:2:1), doorbreken en parallelstoten'], ['B', '5:1 en 6:0, kruisingen en samenspel met de cirkelloper'], ['A', 'Combinaties, overgangen en wisselende verdedigingen']];
  toonKaart(`<h2>Hoe verdedig je dit aanvalspatroon?</h2><p>Kies een leeftijd, een aanvalspatroon en een verdedigingssysteem. Daarna kies je hoe de verdediging reageert en zie je welke ruimte en kansen er ontstaan.</p>
   <div class="niv">${niv.map(([n, t]) => `<button data-niv="${n}" aria-pressed="${n === st.niveau}"><b>${n}-jeugd <span class="note">${NIV[n].leeftijd}</span></b><small>${NIV[n].tekst}</small></button>`).join('')}</div>
   <p class="note">Elk niveau kiest een passend systeem en tempo. Je kunt daarna altijd zelf wisselen met de knoppen bovenin.</p>
   <h3 class="eh">Aanvalspatroon</h3>
   <div class="seg">${SCS0.map(x => `<button data-sp="${esc(x.id)}" aria-pressed="${x.id === SC.id}">${esc(x.titel)}</button>`).join('')}</div>
   <p class="note">${esc(SC.omschrijving || '')}</p>
   <h3 class="eh">Verdediging</h3>
   <div class="seg">${Object.entries(R.systemen).map(([k, x]) => `<button data-ss="${esc(k)}" aria-pressed="${k === R.systeem}">${esc(x.naam || k)}</button>`).join('')}</div>
   <p class="note" id="startSysTxt">${esc(R.systemen[R.systeem].uitleg || '')}</p>
   <p class="note">Geel valt aan, rood verdedigt. Groen op de vloer is vrije ruimte. Sleep om de camera te draaien, knijp of scroll om te zoomen.</p>
   <div class="opts"><button data-rol="verdediger"><b>Ik ben verdediger</b><small>Jij beslist hoe de verdediging reageert op het patroon.</small></button><button data-rol="aanvaller"><b>Ik ben aanvaller</b><small>Jij beslist wat je doet als je de bal vangt.</small></button><button data-rol="kijker"><b>Alleen kijken</b><small>Bekijk de drie reacties en vergelijk ze.</small></button></div>`);
  kaart.querySelectorAll('[data-niv]').forEach(b => b.onclick = () => { kiesNiv(b.dataset.niv); startKaart(); });
  kaart.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { kiesPat(b.dataset.sp); startKaart(); });
  kaart.querySelectorAll('[data-ss]').forEach(b => b.onclick = () => { kiesSys(b.dataset.ss); startKaart(); });
  kaart.querySelectorAll('[data-rol]').forEach(b => b.onclick = () => { st.rol = b.dataset.rol; $('#rol').value = $('#rol2').value = st.rol; herstart(true); speel(); });
}

// ---------- Opstarten ----------
function maat() { const w = stage.clientWidth, h = stage.clientHeight; ren.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
const ro = new ResizeObserver(maat); ro.observe(stage);
let last = performance.now();
function lus(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (st.play && run) {
    const nt = st.t + dt * st.speed, dv = SC.reactie_vanaf_s;
    if (st.rol === 'verdediger' && !st.gevraagd.v && st.t < dv && nt >= dv) { st.t = dv; pauze(); vraagVerdediger(); }
    else if (st.rol === 'aanvaller' && !st.zoek && run.tdec != null && !st.gevraagd.a && st.t < run.tdec && nt >= run.tdec) { st.t = run.tdec; pauze(); vraagAanvaller(); }
    else { st.t = nt; if (st.t >= run.eind) { st.t = run.eind; pauze(); toonUitkomst(); } }
    syncTijd();
  }
  if (run) { toon(dt, now / 1000); camStap(dt); }
  ren.render(scene, cam);
  requestAnimationFrame(lus);
}
(async () => {
  try {
    const [r, s] = await Promise.all(['regels.json', 'scenarios.json'].map(f => fetch(f).then(x => { if (!x.ok) throw new Error(f + ' niet gevonden'); return x.json(); })));
    R0 = r; SCS0 = s; { const z = store.get('-zoek'); if (z) { st.drempel = z.d; st.maxPass = z.m; } $('#drempel').value = st.drempel; $('#maxPass').value = st.maxPass; zetZoekKnop(); } st.niveau = NIV[store.get('-niveau')] ? store.get('-niveau') : 'B'; R = clone(store.get('-regels') || r); sysLink(); SC = laadSc(R.patroon);
    { const g = R.reacties.find(x => x.goed) || R.reacties[0]; st.reactie = g.id; st.met = (R.reacties.find(x => x.id !== g.id) || g).id; const lp = lastPass(); st.volg = lp ? lp.naar : SC.bal_start; }
  } catch (e) { $('#hud').innerHTML = `<span>Kon de regels niet laden: ${esc(e.message)}</span>`; return; }
  try { await document.fonts.load('700 40px "Barlow Condensed"'); } catch {}
  maat(); bouwSpelers(); zetSpeed(NIV[st.niveau].speed); renderSys(); renderReac(); renderVolg(); renderTeken(); herreken(); speelKnop();
  requestAnimationFrame(lus); startKaart();
})();
}
