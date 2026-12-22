import * as T from '../vendor/three.module.min.js';
import { loadHead, mulberry, MAX } from './head.js';
import { TOOLS, fillChamber } from './tools.js';
import { Strands, Mist, Sheet, gauzePatch, towelSet } from './fx.js';
import * as snd from './audio.js';

const $ = s => document.querySelector(s), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), V3 = T.Vector3;
// counts: tiny, blackhead, deep plug, closed bump
const CLIENTS = [
  { id: 'leo', name: 'Leo', note: 'Oily nose and chin', age: .5, pore: 1, brow: 0x3a281c, n: [26, 22, 3, 4], seed: 11 },
  { id: 'amara', name: 'Amara', note: 'Small plugs, closed bumps', age: .4, pore: .75, brow: 0x120c0a, n: [30, 16, 2, 8], seed: 23, lash: .95 },
  { id: 'kenji', name: 'Kenji', note: 'Stubborn deep plugs', age: .9, pore: 1.1, brow: 0x1a1412, n: [20, 24, 8, 3], seed: 37 },
  { id: 'sofia', name: 'Sofia', note: 'Sensitive, reddens fast', age: .35, pore: .8, brow: 0x4a3222, n: [28, 18, 2, 6], seed: 41, tender: 1.6, lash: 1 },
  { id: 'marcus', name: 'Marcus', note: 'Blackheads everywhere', age: .8, pore: 1.05, brow: 0x140e0c, n: [34, 34, 6, 5], seed: 53 },
  { id: 'walter', name: 'Walter', note: 'Decades-old giant pores', age: 1.5, pore: 1.35, brow: 0x8d857c, n: [22, 30, 15, 4], seed: 67 },
];
const LEN = [.28, .62, 1.55, .6], HARD = [.55, 1, 2.6, 1.3];

/* ---------------------------------- stage --------------------------------- */
const canvas = $('#view'), renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene, cam = new T.PerspectiveCamera(24, 1, 5, 300); scene.background = new T.Color(0xb9aea2);
const key = new T.DirectionalLight(0xfff0e0, 2.7); key.position.set(-17, 26, 34); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .05; key.shadow.radius = 5;
Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 5, far: 90 }); scene.add(key);
const rim = new T.DirectionalLight(0xdfeaff, .9); rim.position.set(26, 8, 14); scene.add(rim);
{ // studio: two softboxes and a pale room, baked to an environment map
  const s = new T.Scene, box = (c, i, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d; void main(){d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d; void main(){ gl_FragColor=vec4(mix(vec3(.20,.165,.14),vec3(.52,.50,.49),smoothstep(-.6,.8,d.y)),1.);}' })));
  box(0xfff4e6, 9, -9, 11, 12, 8, 8); box(0xe6efff, 4, 14, 3, 7, 4, 12); box(0xffffff, 3, 0, 16, 2, 16, 3); box(0xffe9d8, 1.4, 0, -12, 10, 14, 5);
  const p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .02).texture; scene.environmentIntensity = .62;
}
const strands = new Strands, mist = new Mist, toolRoot = new T.Group; scene.add(strands.mesh, mist.mesh, toolRoot);

const models = {}, thumbs = {};
function makeThumbs() {
  const s = new T.Scene, c = new T.PerspectiveCamera(20, 1, 1, 200), W = 176; s.environment = scene.environment; const l = new T.DirectionalLight(0xffffff, 2.4); l.position.set(-6, 12, 14); s.add(l);
  renderer.setPixelRatio(1); renderer.setSize(W, W, false); renderer.setClearColor(0, 0);
  const out = document.createElement('canvas'); out.width = out.height = W; const x = out.getContext('2d');
  for (const t of TOOLS) {
    const m = models[t.id] = t.make(); if (t.id === 'vacuum') { fillChamber(m, 9, 1); fillChamber(m, 9, 1); fillChamber(m, 9, 1); fillChamber(m, 9, 1); }
    s.add(m); const flatOnes = ['strip', 'gauze', 'sheet', 'toner'].includes(t.id); m.rotation.x = flatOnes ? 1.15 : .1; m.rotation.z = flatOnes ? .15 : -.12;
    const b = new T.Box3().setFromObject(m), size = b.getSize(new V3), ctr = b.getCenter(new V3); const h = Math.min(size.y, 7.2); if (size.y > h) { ctr.y = b.min.y + h / 2; ctr.x *= h / size.y; }
    const d = Math.max(h, Math.min(size.x, 6)) * 1.12 / (2 * Math.tan(T.MathUtils.degToRad(10))); c.position.set(ctr.x, ctr.y, d + 2); c.lookAt(ctr.x, ctr.y, 0); renderer.render(s, c);
    x.clearRect(0, 0, W, W); x.drawImage(canvas, 0, 0); thumbs[t.id] = out.toDataURL(); s.remove(m); m.rotation.set(0, 0, 0);
    if (t.id === 'vacuum') { m.userData.bits.count = 0; m.userData.n = 0; }
  }
}

/* ---------------------------------- camera -------------------------------- */
const view = { t: new V3(0, 1, 0), w: 18, yaw: 0, pitch: 0 }, goal = { t: new V3(0, 1, 0), w: 18, yaw: 0, pitch: 0 };
let W = 1, H = 1, dpr = Math.min(devicePixelRatio || 1, 2), insetB = 200, insetT = 70;
function resize() {
  W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); cam.aspect = W / H; mist.mat.uniforms.H.value = H * dpr / (2 * Math.tan(T.MathUtils.degToRad(12)));
  insetB = document.body.dataset.stage === 'play' ? $('#tray').offsetHeight : document.body.dataset.stage === 'pick' ? $('#pick').offsetHeight * .92 : 0; insetT = 64;
  cam.setViewOffset(W, H, 0, (insetB - insetT) / 2, W, H);
}
addEventListener('resize', resize);
function camApply(v) {
  const tan = Math.tan(T.MathUtils.degToRad(12)), free = Math.max(.3, (H - insetB - insetT) / H), d = Math.max(v.w / (2 * tan * cam.aspect), v.w * 1.12 / (2 * tan * free)) + 4;
  cam.position.set(v.t.x + Math.sin(v.yaw) * Math.cos(v.pitch) * d, v.t.y + Math.sin(v.pitch) * d, v.t.z + Math.cos(v.yaw) * Math.cos(v.pitch) * d); cam.lookAt(v.t); cam.updateMatrixWorld();
}
function views() {
  const m = head.marks, ey = m.eyeA.y, my = m.mouth.y, at = (x, y) => new V3(x, y, head.surf.h(x, y));
  return { face: { t: new V3(0, ey * .28, 0), w: 17.5, yaw: 0, pitch: 0 }, brow: { t: at(0, ey + 4), w: 10, yaw: 0, pitch: .18 }, nose: { t: at(0, .9), w: 6, yaw: 0, pitch: -.04 }, left: { t: at(-4, my * .35), w: 8, yaw: -.55, pitch: 0 }, right: { t: at(4, my * .35), w: 8, yaw: .55, pitch: 0 }, chin: { t: at(0, my - 2), w: 7.5, yaw: 0, pitch: -.22 } };
}
const go = k => { const v = views()[k]; goal.t.copy(v.t); goal.w = v.w; goal.yaw = v.yaw; goal.pitch = v.pitch; document.querySelectorAll('#zones button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === k)); };

/* ---------------------------------- client -------------------------------- */
let head, client, set, les = [], samples = [], sheet = null, patches = [], stats, before, loadId = 0;
function placeLesions(c) {
  const rnd = mulberry(c.seed), S = head.surf, m = head.marks, ey = m.eyeA.y, my = m.mouth.y, half = Math.abs(m.eyeA.x), out = [], n = new V3;
  const zones = { nose: () => { const y = -.55 + rnd() * 3.1; return [(rnd() * 2 - 1) * (y < .6 ? 1.95 : 1.25), y]; }, cheek: () => [(rnd() < .5 ? -1 : 1) * (2.3 + rnd() * 3.4), my * .9 + rnd() * (ey - 1.7 - my * .9)], brow: () => [(rnd() * 2 - 1) * 4.6, ey + 2.6 + rnd() * 2.6], chin: () => [(rnd() * 2 - 1) * 2.7, my - 1.35 - rnd() * 2] };
  const mix = [['nose', 'nose', 'nose', 'nose', 'cheek', 'chin'], ['nose', 'nose', 'cheek', 'cheek', 'brow', 'chin'], ['nose', 'cheek', 'cheek', 'brow', 'chin'], ['cheek', 'chin', 'brow']];
  for (const kind of [2, 3, 1, 0]) for (let i = 0, tries = 0; i < c.n[kind] && tries < 900; tries++) {
    const [x, y] = zones[mix[kind][rnd() * mix[kind].length | 0]](), r = [.045, .075, .15, .125][kind] * (.8 + rnd() * .5) * (kind === 2 && c.id === 'walter' ? 1.25 : 1);
    S.normal(x, y, n); if (n.z < .42 || y > 0 && (x / 6.2) ** 2 + (y / 7) ** 2 > 1 || (x / 3.2) ** 2 + ((y - my) / 1.15) ** 2 < 1) continue;
    if (Math.abs(x) > .7 && ((Math.abs(x) - half) / 2.3) ** 2 + ((y - ey) / 1.5) ** 2 < 1) continue; if (y > ey + .5 && y < ey + 2.5 && Math.abs(x) > .6) continue;
    if (y < .25 && y > -1.9 && Math.abs(x) < 1.7 && n.y < -.25) continue;
    const p = new V3(x, y, S.h(x, y)); if (out.some(o => o.p.distanceTo(p) < (o.r + r) * 2.6 + .04)) continue;
    out.push({ kind, p, n: n.clone(), r, len: LEN[kind] * (.75 + rnd() * .6) * (kind === 2 ? r / .16 : 1), hard: HARD[kind] * (.85 + rnd() * .3), soft: 0, prog: 0, plug: kind === 3 ? 0 : 1, open: 0, white: kind === 3 ? 1 : 0, bump: kind === 3 ? r * .62 : kind === 2 ? r * .22 : 0, dark: kind === 0 ? .72 : .92 + rnd() * .08, red: kind === 3 ? .9 : .25, blood: 0, seed: rnd(), opened: kind !== 3, done: false }); i++;
  }
  return out.slice(0, MAX);
}
function sync() {
  const d = head.lesTex.image.data; les.forEach((L, i) => { d.set([L.p.x, L.p.y, L.p.z, L.r], i * 4); d.set([L.plug * (1 - clamp(L.prog * 6)), L.open, L.bump * (1 - L.prog * .85), L.dark], (MAX + i) * 4); d.set([L.red, L.blood, L.white * (1 - L.prog), L.seed], (MAX * 2 + i) * 4); }); head.lesTex.needsUpdate = true;
}
async function open(c) {
  const id = ++loadId; $('#load').hidden = false; $('#load').textContent = `${c.name} is lying down…`;
  let h; try { h = await loadHead(renderer, c.id, c); } catch (e) { console.error(e); if (id === loadId) $('#load').textContent = 'Could not load this client. Check your connection and tap them again.'; return false; }
  if (id !== loadId) { h.dispose(); return false; }
  if (head) { scene.remove(head.group, set); head.dispose(); } clearSheet(); patches.forEach(p => scene.remove(p.g)); patches = []; strands.list.length = 0;
  head = h; client = c; set = towelSet(h); scene.add(h.group, set); les = placeLesions(c); h.state.bakeIds(les); samples = [];
  for (let y = h.marks.mouth.y - 3; y < h.marks.eyeA.y + 7; y += 1.1) for (let x = -5.5; x <= 5.5; x += 1.1) if (h.surf.h(x, y) > -5) samples.push({ p: new V3(x, y, h.surf.h(x, y)), red: 0, oil: 1, foam: 0 });
  h.u.uState.value = h.state.step(0, true);
  for (const L of les) if (L.kind === 3) paint(L.p, L.r * 6, [.42, 0, 0, 0]); else if (L.kind === 2) paint(L.p, L.r * 4, [.16, 0, 0, 0]);
  h.u.uState.value = h.state.step(0); stats = { best: 0, snaps: 0, total: les.length, cm: 0 }; before = null; const vac = models.vacuum.userData; vac.n = 0; vac.bits.count = 0;
  sync(); morph = [0, 0, 1]; morphGoal = [0, .15, 1]; go('face'); Object.assign(view, { w: goal.w, yaw: 0, pitch: 0 }); view.t.copy(goal.t); $('#load').hidden = true; hud(); return true;
}
function paint(p, r, d) {
  head.state.brush(p, r, d); const t = client.tender || 1;
  for (const s of samples) { const q = s.p.distanceTo(p) / r; if (q < 1) { const k = 1 - q * q; s.red = clamp(s.red + d[0] * k * (d[0] > 0 ? t : 1)); s.foam = clamp(s.foam + d[2] * k); s.oil = clamp(s.oil + d[3] * k); } }
}
const cleared = () => les.filter(l => l.done).length, calm = () => clamp(1 - samples.reduce((a, s) => a + s.red, 0) / Math.max(1, samples.length) * 2.6);
let morph = [0, 0, 1], morphGoal = [0, 0, 1], pain = 0;

/* ---------------------------------- hands --------------------------------- */
let tool = null, model = null, down = false, contact = new V3, cn = new V3(0, 0, 1), hover = false, press = 0, tension = 0, grab = null, idleT = 0, vel = 0, lock = null, holdT = 0;
const last = new V3, tipPos = new V3(0, 0, 20), basisX = new V3, tmp = new V3, tmp2 = new V3, mat = new T.Matrix4, quat = new T.Quaternion, ray = new T.Raycaster;
function pick(id) {
  const t = TOOLS.find(t => t.id === id); if (sheet && t.id !== sheet.kind) { say(sheet.ready ? 'Drag across the face to peel it off first' : 'Let it set first'); return; }
  strands.list = strands.list.filter(s => s.mode !== 'stick'); if (model) toolRoot.remove(model); tool = t; model = models[id]; toolRoot.add(model); grab = lock = null; toolRoot.visible = false; hover = false;
  document.querySelectorAll('#tools button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === id)); const b = $(`#tools [data-t="${id}"]`), box = $('#tools'); box.scrollTo({ left: b.offsetLeft - box.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
  $('#tip span').textContent = t.tip; tabs(t.tab);
}
function hitAt(x, y, out) { ray.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, cam); return head.surf.hit(ray.ray, out); }
const near = (p, r, ok = () => true) => { let b = null, bd = r; for (const L of les) { const d = L.p.distanceTo(p) - L.r; if (d < bd && ok(L)) { b = L; bd = d; } } return b; };
let sayT; function say(m) { const e = $('#say'); e.textContent = m; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), 2300); }
const buzz = n => { try { navigator.vibrate?.(n); } catch {} };
function float(p, text) { const v = p.clone().project(cam), e = document.createElement('i'); e.textContent = text; e.style.cssText = `left:${(v.x + 1) / 2 * W}px;top:${(1 - v.y) / 2 * H}px`; $('#floats').append(e); setTimeout(() => e.remove(), 1200); }

function strandOf(L) {
  if (L.s) return L.s; const a = L.seed * 40, b = new V3(Math.cos(a), Math.sin(a) - .5, 0); b.addScaledVector(L.n, -b.dot(L.n));
  return L.s = strands.add({ p: L.p.clone(), n: L.n.clone(), b: b.multiplyScalar(.35 + L.seed * .3), b0: b.clone(), len: 0, r: L.r * (L.kind === 3 ? .8 : .74), seed: L.seed, cap: L.kind === 3 ? 0 : 1, tone: L.kind === 3 ? 1 : L.seed, mode: 'grow' });
}
function shape(L) { const s = strandOf(L); s.len = L.len * L.prog; s.p.copy(L.p).addScaledVector(L.n, -.04); s.n.copy(L.n); s.b.copy(s.b0).multiplyScalar(clamp(L.prog * 1.3)); return s; }
function squeeze(L, k, dt, mode) {
  if (L.done || k <= 0) return false; if (!L.opened) { say('That one is closed. Open it with the lancet'); return false; }
  L.prog = Math.min(1, L.prog + dt * k * (.28 + .95 * L.soft) / L.hard); shape(L); const rough = 1.25 - L.soft;
  paint(L.p, Math.max(.45, L.r * 4.5), [dt * .3 * rough * (client.tender || 1), 0, 0, 0]); L.red = Math.min(1, L.red + dt * .4 * rough); pain = Math.max(pain, (L.kind > 1 ? .75 : .3) * rough);
  if (L.prog >= 1) release(L, mode); return true;
}
function release(L, mode, frac = 1) {
  const s = L.s || shape(L), len = L.len * frac; L.done = true; L.prog = 1; L.plug = 0; L.white = 0; L.bump *= .15; L.open = 1; if (L.kind === 3 || (L.kind === 2 && L.soft < .4)) L.blood = .5 + L.seed * .4;
  stats.cm += len; if (len > stats.best) stats.best = len; s.mode = mode; s.free = true; s.t = 0; s.from = s.p.clone();
  if (mode === 'stick') { s.off = s.p.clone().sub(toolRoot.position).applyQuaternion(toolRoot.quaternion.clone().invert()).multiplyScalar(.5); s.dir = s.n.clone().applyQuaternion(toolRoot.quaternion.clone().invert()); s.off.x += (L.seed - .5) * .3; s.off.y = Math.max(.12, s.off.y) + .05; const st = strands.list.filter(x => x.mode === 'stick'); if (st.length > 7) strands.remove(st[0]); }
  if (L.kind) snd.pop(L.kind === 2); else if (Math.random() < .6) snd.pop(false); buzz(L.kind === 2 ? 28 : 10); if (L.kind >= 2) float(L.p, (len * 10).toFixed(0) + ' mm'); L.s = null; hud();
}

function begin() { // finger lands on skin with a tool
  lock = null; holdT = 0; const id = tool.id;
  if (id === 'tweezers') { const L = near(contact, .75, l => !l.done && (l.kind === 1 || l.kind === 2 || l.opened && l.kind === 3)); if (L) { grab = { L, at: contact.clone(), pull: 0 }; buzz(8); } else say(near(contact, .6, l => !l.done) ? 'Too small or closed for tweezers' : 'Aim the tips at a plug'); }
  if (id === 'lancet') {
    const L = near(contact, .6, l => !l.done && (l.kind === 3 || l.kind === 2)); press = 1; snd.prick(); buzz(12);
    if (L) { if (L.kind === 3 && !L.opened) { L.opened = true; L.open = .35; L.blood = .3; L.soft = Math.max(L.soft, .6); say('Open. Now squeeze it with cotton buds'); } else { L.soft = 1; L.open = Math.max(L.open, .2); say('Pore widened'); } paint(L.p, .6, [.18, 0, 0, 0]); pain = .8; }
    else { paint(contact, .4, [.3, 0, 0, 0]); pain = 1; say('Ouch. Only use it on closed white bumps'); }
  }
  if (id === 'gauze') {
    const L = near(contact, 1.1, l => l.done && !l.cover); if (!L) say('Tap a pore you have already emptied'); else if (patches.length > 11) say('That is plenty of gauze');
    else { const g = gauzePatch(head.surf, L.p, (L.seed - .5) * .9); scene.add(g); const under = les.filter(l => l.done && l.p.distanceTo(L.p) < .8); under.forEach(l => { l.cover = true; l.blood = 0; }); patches.push({ g, p: L.p }); snd.pat(); buzz(10); }
  }
  if (['strip', 'charcoal', 'sheet'].includes(id) && !sheet) applySheet(id);
}
function applySheet(kind) {
  const m = head.marks, ey = m.eyeA.y, my = m.mouth.y, half = Math.abs(m.eyeA.x), el = (x, y, a, b) => 1 - Math.hypot(x / a, y / b);
  if (kind === 'strip' && (Math.abs(contact.x) > 2.6 || contact.y > ey || contact.y < -1.4)) return say('The strip goes on the nose');
  const lips = (x, y) => -el(x, y - my, 2.95, 1.15) * 1.6, eyes = (x, y) => -el(Math.abs(x) - half, y - ey - .1, 2.15, 1.25) * 1.6, nost = (x, y) => -el(x, y + 1.05, 1.6, .55);
  const F = {
    strip: (x, y) => { const c = Math.abs(x), t = 1.75 - (c / 2.45) ** 2 * .95, b = -.42 + (c / 2.45) ** 2 * .25; return Math.min(t - y, y - b, 2.45 - c); },
    charcoal: (x, y) => Math.min(el(x, y - (ey + my) / 2 - 1.2, 6.3, 8.6) * 4, lips(x, y), -el(Math.abs(x) - half - .35, y - ey - .75, 2.95, 2.35) * 2.2, nost(x, y)),
    sheet: (x, y) => Math.min(el(x, y - (ey + my) / 2 - .6, 6.7, 8.9) * 4, lips(x, y) , eyes(x, y), nost(x, y)),
  }[kind];
  sheet = new Sheet(kind, head, F, new V3(kind === 'strip' ? 1 : 0, kind === 'strip' ? 0 : 1, 0)); Object.assign(sheet, { t: 0, ready: false, secs: { strip: 4, charcoal: 6, sheet: 6 }[kind], hits: 0 }); sheet.u.uGrow.value = kind === 'charcoal' ? 0 : 1; scene.add(sheet.mesh); snd.pat(); buzz(14); toolRoot.visible = false; if (kind !== 'strip') go('face'); if (kind === 'sheet') stats.masked = true;
  patches.filter(p => F(p.p.x, p.p.y) > 0).forEach(p => { scene.remove(p.g); patches.splice(patches.indexOf(p), 1); }); $('#ring').hidden = false;
}
function clearSheet() { if (sheet) { sheet.dispose(); sheet = null; } strands.list = strands.list.filter(s => s.mode !== 'sheet'); $('#ring').hidden = true; }
function peelTo(t) {
  const s = sheet; t = clamp(t, s.peeled, 1); if (t - s.peeled > .002 && Math.random() < .4) snd.crackle(); s.set(t); const f = s.u.uFront.value;
  for (const L of les) if (!L.tried?.includes(s) && s.inside(L.p.x, L.p.y, L.p.z) > 0 && s.s(L.p) < f) {
    (L.tried ??= []).push(s); if (L.done || s.kind === 'sheet') { L.red *= .3; L.blood = 0; continue; }
    const chance = (s.kind === 'strip' ? [.97, .72, 0, 0] : [.94, .6, 0, 0])[L.kind] + (L.kind < 2 ? L.soft * .25 : 0);
    if (L.seed < chance) { const st = strandOf(L); L.s = null; L.done = true; L.plug = 0; L.open = .8; st.mode = 'sheet'; st.at = L.p.clone().addScaledVector(L.n, s.look.off); st.len = L.len * .6; st.free = true; s.hits++; stats.cm += st.len; stats.best = Math.max(stats.best, st.len); if (L.kind) snd.pop(false); } else L.soft = Math.max(L.soft, .7);
    paint(L.p, .7, [.12 * (client.tender || 1), 0, 0, 0]);
  }
  if (t > .97 && !s.out) { s.out = .001; $('#ring').hidden = true; if (s.kind === 'sheet') { for (const x of [-4, 0, 4]) for (const y of [-6, 0, 6]) paint(new V3(x, y, 2), 9, [-.3, .5, -1, -.4]); say('Skin calmed and hydrated'); } else say(s.hits ? `${s.hits} plugs on the underside` : 'Nothing came out. Steam first next time'); hud(); }
}

function work(dt) { // tool held on skin
  const id = tool.id, inR = (r, ok = () => true) => les.filter(L => !L.done && ok(L) && L.p.distanceTo(contact) < r + L.r); holdT += dt; let busy = false;
  if (id === 'brush') { paint(contact, 1.7, [dt * .015, dt * .1, dt * (1 + vel * .25), -dt * (.4 + vel * .3)]); for (const L of inR(1.6)) L.soft = Math.min(.45, L.soft + dt * .12); snd.loop('brush', clamp(vel * .07, .1, .5)); }
  if (id === 'steam') { paint(contact, 3.6, [dt * .03, dt * .32, 0, 0]); for (const L of les) if (L.p.distanceTo(contact) < 3.3) L.soft = Math.min(1, L.soft + dt * .42); snd.loop('steam', .8);
    for (let i = 0; i < 2; i++) { const a = Math.random() * 6.3; mist.emit(tmp.copy(toolRoot.position).addScaledVector(cn, .3), tmp2.set(Math.cos(a), Math.sin(a), 0).multiplyScalar(1.6).addScaledVector(cn, -4.6), .9 + Math.random(), 1.1 + Math.random() * .7); } }
  if (id === 'vacuum') { for (const L of inR(.48)) busy = squeeze(L, [2.4, 1.5, .5, .9][L.kind] * (vel > 6 ? .4 : 1), dt, 'fly') || busy; paint(contact, .55, [dt * (busy ? .1 : .34) * (client.tender || 1), 0, -dt * 2, -dt]); if (!busy && holdT > 1.6 && vel < .3) { say('Keep it moving, or it leaves a mark'); holdT = -2; } snd.loop('vacuum', 1); }
  if (id === 'loop') { if (!lock || lock.done || lock.p.distanceTo(contact) > .8) lock = near(contact, .42, l => !l.done); if (lock) busy = squeeze(lock, [1.2, 1.35, .75, 1.5][lock.kind], dt, 'stick'); else paint(contact, .5, [dt * .12, 0, 0, 0]); }
  if (id === 'buds') { if (!lock || lock.done || lock.p.distanceTo(contact) > .9) lock = near(contact, .5, l => !l.done); if (lock) busy = squeeze(lock, [.6, 1, .62, 1.7][lock.kind], dt, 'stick'); for (const L of les) if (L.done && L.p.distanceTo(contact) < .6) L.blood = Math.max(0, L.blood - dt * 1.5); }
  if (id === 'ultra') { if (vel > 1.2) for (const L of inR(.85, l => l.opened && l.kind < 2)) busy = squeeze(L, [4.5, 1.1][L.kind], dt, 'fall') || busy; paint(contact, .8, [dt * .05, dt * .5, -dt * 3, -dt]); snd.loop('ultra', 1); if (Math.random() < .5) mist.emit(tmp.copy(contact).addScaledVector(cn, .15), tmp2.set(Math.random() - .3, Math.random() + .4, .8).multiplyScalar(2.4), .22, .45); }
  if (id === 'toner') { paint(contact, 1.6, [-dt * .1, dt * .9, -dt * 5, -dt * 1.6]); for (const L of les) if (L.p.distanceTo(contact) < 1.4) L.blood = Math.max(0, L.blood - dt * 3); snd.loop('toner', clamp(vel * .1, 0, .7)); }
  if (id === 'ice') { paint(contact, 2, [-dt * .55, dt * .18, -dt, 0]); for (const L of les) if (L.p.distanceTo(contact) < 1.8) L.red = Math.max(0, L.red - dt * .5); snd.loop('ice', clamp(vel * .1, 0, .6)); }
  if (['loop', 'buds'].includes(id)) snd.loop('squish', busy ? .5 : 0);
}
function pullGrab(dt) {
  const g = grab, L = g.L, rate = 1.5 * (.3 + .9 * L.soft) / L.hard, want = clamp(g.pull / (L.len * 1.15 + .25)), slack = .5 + L.soft * .55;
  L.prog = Math.min(1, L.prog + clamp(want - L.prog, 0, rate * dt)); const over = g.pull - L.len * 1.15 * L.prog; tension = clamp(over / (slack + L.len)); pain = Math.max(pain, tension * .9 * (1.2 - L.soft)); paint(L.p, L.r * 5, [dt * .22 * (1.2 - L.soft) * (client.tender || 1), 0, 0, 0]);
  const s = shape(L); s.len = Math.max(.05, tipPos.distanceTo(L.p)); s.n.copy(tipPos).sub(L.p).normalize(); s.b.multiplyScalar(.25 * (1 - tension)); s.thin = tension; snd.loop('squish', L.prog < 1 && g.pull > .1 ? .5 : 0);
  if (L.prog >= .995) { s.len = L.len; s.thin = 0; release(L, 'stick'); s.off.set(0, .1, 0); s.dir.set(.15, -1, .1).normalize(); grab = null; tension = 0; }
  else if (over > slack + L.len * 1.05) { snd.snap(); buzz([10, 30, 10]); stats.snaps++; say(L.soft < .5 ? 'Snapped! Steam it first' : 'Snapped! Pull slower'); const c = strands.add({ ...s, p: s.p.clone(), n: s.n.clone(), b: s.b.clone(), len: L.len * L.prog * .6, mode: 'stick', off: new V3(0, .1, 0), dir: new V3(.15, -1, .1).normalize(), free: true, thin: 0 }); c.t = 0; L.prog *= .35; L.len *= .8; s.thin = 0; shape(L); grab = null; tension = 0; }
}

/* ---------------------------------- input --------------------------------- */
const ptr = new Map; let mode = null, gest = null, touchOff = 0;
const sxy = e => [e.clientX, e.clientY - touchOff];
canvas.addEventListener('pointerdown', e => {
  snd.unlock(); if (document.body.dataset.stage !== 'play' || !head) return; clearTimeout(start.t); canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) { end(); hover = false; mode = 'pinch'; gest = null; return; } if (ptr.size > 2) return; touchOff = e.pointerType === 'touch' ? 52 : 0;
  const [x, y] = sxy(e);
  if (sheet?.ready && !sheet.out) { mode = 'peel'; gest = { x: e.clientX, y: e.clientY, p0: sheet.peeled }; return; }
  if (e.button !== 0 || !tool || !hitAt(x, y, contact)) { mode = 'orbit'; gest = { x: e.clientX, y: e.clientY, yaw: goal.yaw, pitch: goal.pitch }; return; }
  if (sheet) { say('Setting…'); return; } mode = 'use'; down = true; head.surf.normal(contact.x, contact.y, cn, .3); last.copy(contact); vel = 0; hover = true; begin();
});
canvas.addEventListener('pointermove', e => {
  if (!head) return;
  if (!ptr.has(e.pointerId)) { if (e.pointerType === 'mouse' && tool && !sheet && document.body.dataset.stage === 'play') { touchOff = 0; hover = !!hitAt(e.clientX, e.clientY, contact); if (hover) head.surf.normal(contact.x, contact.y, cn, .3); } return; }
  const old = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); const [x, y] = sxy(e);
  if (mode === 'pinch' && ptr.size === 2) {
    const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    if (gest) { goal.w = clamp(goal.w * gest.d / d, 2.2, 24); const k = pxCm(); goal.t.addScaledVector(tmp.setFromMatrixColumn(cam.matrixWorld, 0), -(cx - gest.cx) * k).addScaledVector(tmp.setFromMatrixColumn(cam.matrixWorld, 1), (cy - gest.cy) * k); fence(); } gest = { d, cx, cy };
  } else if (mode === 'orbit') { goal.yaw = clamp(gest.yaw - (e.clientX - gest.x) * .006, -.85, .85); goal.pitch = clamp(gest.pitch + (e.clientY - gest.y) * .005, -.55, .5); }
  else if (mode === 'peel') { const dx = e.clientX - gest.x, dy = -(e.clientY - gest.y); if (sheet && !sheet.peeled && Math.hypot(dx, dy) > 8) { if (sheet.kind === 'strip') sheet.axis.set(Math.sign(dx) || 1, 0, 0); else sheet.axis.set(0, Math.sign(dy) || 1, 0); sheet.range(); } if (sheet && !sheet.out) { const along = dx * sheet.axis.x + dy * sheet.axis.y; peelTo(gest.p0 + along / Math.min((sheet.hi - sheet.lo) / pxCm(), sheet.kind === 'strip' ? W * .6 : H * .42)); } }
  else if (mode === 'use' && down) { if (grab) { const k = pxCm(); tmp.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar((e.clientX - old[0]) * k).addScaledVector(tmp2.setFromMatrixColumn(cam.matrixWorld, 1), -(e.clientY - old[1]) * k); grab.at.add(tmp); } else if (hitAt(x, y, tmp)) { contact.copy(tmp); head.surf.normal(contact.x, contact.y, cn, .3); } }
});
const pxCm = () => 2 * Math.tan(T.MathUtils.degToRad(12)) * cam.position.distanceTo(view.t) / H;
function fence() { goal.t.x = clamp(goal.t.x, -7, 7); goal.t.y = clamp(goal.t.y, -9, 10); goal.t.z = clamp(goal.t.z, -4, 5); }
function end() { if (grab) { tension = 0; grab.L.prog *= .97; shape(grab.L).thin = 0; grab = null; } down = false; mode = null; lock = null; press = tool?.id === 'lancet' ? press : press; snd.quiet(); }
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (!ptr.delete(e.pointerId)) return; if (mode !== 'pinch' || !ptr.size) end(); if (e.pointerType === 'touch') hover = false; gest = null; });
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptr.size) hover = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); if (document.body.dataset.stage === 'play') goal.w = clamp(goal.w * Math.exp(e.deltaY * .001), 2.2, 24); }, { passive: false });

/* ---------------------------------- frame --------------------------------- */
const HOLD = { vacuum: [-.17, .62], loop: [.15, .85], buds: [.2, .5], ultra: [.07, .9], brush: [.08, 1.2], toner: [.09, 1.3], ice: [.17, 1.25], lancet: [.1, .4] };
let prev = 0, slow = 0, frames = 0, hudT = 0, clock = 0;
export function tick(dt) {
  clock += dt; const e = 1 - Math.exp(-dt * 7); view.t.lerp(goal.t, e); view.w += (goal.w - view.w) * e; view.yaw += (goal.yaw - view.yaw) * e; view.pitch += (goal.pitch - view.pitch) * e; camApply(view); if (!head) return;
  vel += (contact.distanceTo(last) / Math.max(dt, .001) - vel) * Math.min(1, dt * 12); last.copy(contact);
  const useNow = down && tool && !sheet && mode === 'use'; press += ((useNow ? 1 : 0) - press) * Math.min(1, dt * (useNow ? 14 : 9)); if (!useNow) tension *= .8;
  if (useNow) { if (grab) pullGrab(dt); else work(dt); }
  // tool placement
  if (tool && model) {
    const show = (hover || down) && !sheet, L = !grab && ['loop', 'buds', 'lancet', 'tweezers'].includes(tool.id) ? (lock || near(contact, .45, l => !l.done)) : null, aim = tmp.copy(contact); if (L) aim.lerp(L.p, .85);
    const lift = tool.hover ? tool.hover : (1 - press) * (tool.id === 'lancet' ? .8 : .55), hk = HOLD[tool.id], depth = hk ? hk[0] * press : 0;
    if (grab) { const g = grab, d = tmp2.copy(g.at).sub(g.L.p), flat = d.length(); g.pull = Math.max(0, flat - .12) * 1.05; tipPos.copy(g.L.p).addScaledVector(d, .8).addScaledVector(g.L.n, .06 + g.pull * .75); }
    else { aim.addScaledVector(cn, lift + (hk && hk[0] > 0 ? -depth * .75 : press * .12 * (tool.id === 'vacuum' ? 1 : 0))); if (tool.id === 'ultra' && useNow) aim.x += Math.sin(clock * 190) * .012; if (!toolRoot.visible) tipPos.copy(aim).addScaledVector(cn, 2.5); tipPos.lerp(aim, 1 - Math.exp(-dt * 26)); }
    toolRoot.visible = show; const n = tmp2.copy(cn).lerp(new V3(0, 0, 1), .15).normalize(); basisX.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(.86).addScaledVector(new V3().setFromMatrixColumn(cam.matrixWorld, 1), .52); basisX.addScaledVector(n, -basisX.dot(n)).normalize(); mat.makeBasis(basisX, n, new V3().crossVectors(basisX, n)); quat.setFromRotationMatrix(mat); toolRoot.quaternion.slerp(quat, show ? 1 - Math.exp(-dt * 14) : 1); toolRoot.position.copy(tipPos);
    if (tool.id === 'brush' && useNow) toolRoot.rotateY(clock * 5); if (tool.id === 'ice') model.rotation.y = contact.x * .8; model.userData.open?.(tool.id === 'tweezers' ? (grab ? 0 : 1 - press * .6) : 1 - press);
    const U = head.u; if (tool.id === 'tweezers') { const g = grab?.L; if (g) U.uPress.value[0].set(g.p.x, g.p.y, g.p.z, .5 + g.r); U.uDepth.value[0] = -tension * .34; U.uDepth.value[1] = 0; }
    else if (hk) { const q = lock ? lock.p : contact; if (tool.id === 'buds') { const o = .42; U.uPress.value[0].set(q.x - basisX.x * o, q.y - basisX.y * o, q.z - basisX.z * o, hk[1]); U.uPress.value[1].set(q.x + basisX.x * o, q.y + basisX.y * o, q.z + basisX.z * o, hk[1]); U.uDepth.value[0] = U.uDepth.value[1] = depth; } else { U.uPress.value[0].set(q.x, q.y, q.z, hk[1]); U.uDepth.value[0] = depth; U.uDepth.value[1] = 0; } } else U.uDepth.value = [0, 0];
  }
  // healing
  for (const L of les) if (L.done) { if (L.open > .32) L.open = Math.max(.32, L.open - dt * .035); L.red = Math.max(L.cover ? 0 : .12, L.red - dt * (L.cover ? .12 : .02)); if (L.cover) paint(L.p, .7, [-dt * .05, 0, 0, 0]); }
  for (const s of [...strands.list]) {
    s.t = (s.t || 0) + dt;
    if (s.mode === 'fly') { const k = clamp(s.t / .28); s.p.lerpVectors(s.from, tmp.copy(toolRoot.position).addScaledVector(toolRoot.getWorldDirection(tmp2), 0).addScaledVector(cn, .9), k * k); s.r *= 1 - dt * 1.2; if (k >= 1) { fillChamber(models.vacuum, s.len, s.seed); strands.remove(s); } }
    if (s.mode === 'stick') { if (!toolRoot.visible) { strands.remove(s); continue; } s.p.copy(s.off).applyQuaternion(toolRoot.quaternion).add(toolRoot.position); s.n.copy(s.dir).applyQuaternion(toolRoot.quaternion); }
    if (s.mode === 'fall') { s.p.addScaledVector(s.n, dt * 3).y -= dt * s.t * 14; s.r *= 1 - dt * 3; if (s.t > .5) strands.remove(s); }
    if (s.mode === 'sheet' && sheet) { sheet.place(s.at, s.p, s.n); if (sheet.out) { s.p.add(sheet.mesh.position); s.r *= 1 - dt * 2; } }
  }
  if (sheet) {
    const s = sheet; s.t += dt; if (s.u.uGrow.value < 1) s.u.uGrow.value = Math.min(1, s.t / 1.6); s.u.uDry.value = clamp(s.t / s.secs);
    if (!s.ready) { $('#ring').style.setProperty('--p', clamp(s.t / s.secs)); $('#ring').textContent = Math.max(1, Math.ceil(s.secs - s.t)); if (s.t >= s.secs) { s.ready = true; $('#ring').hidden = true; say(s.kind === 'strip' ? 'Set. Drag sideways to peel' : 'Ready. Drag up or down to peel'); buzz(20); } }
    if (s.out) { s.out += dt; s.mesh.position.set(s.axis.x * s.out ** 2 * 26, s.axis.y * s.out ** 2 * 26, s.out * 6); if (s.out > 1) { clearSheet(); mode = null; } }
  }
  pain = Math.max(0, pain - dt * 1.6); morphGoal[0] = clamp(pain); for (let i = 0; i < 3; i++) { morph[i] += (morphGoal[i] - morph[i]) * (1 - Math.exp(-dt * (i ? 3 : 9))); head.morph(i, i === 2 ? morph[i] * (blink() ? .1 : 1) : morph[i]); }
  if ((hudT += dt) > .4) { hudT = 0; hud(); }
  mist.step(dt); strands.flush(); sync(); head.u.uState.value = head.state.step(dt); head.u.uTime.value = clock;
}
const blink = () => clock % 4.3 < .13;
export function draw() { renderer.render(scene, cam); }
function frame(now) {
  requestAnimationFrame(frame); if (window.__manual) return; const ms = Math.min(100, now - prev); prev = now; if (document.hidden) return; tick(ms / 1000); draw();
  if (document.body.dataset.stage === 'play') { slow += ms; if (++frames === 45) { if (slow / 45 > 27 && dpr > 1) { dpr = Math.max(1, dpr * .8); resize(); } frames = slow = 0; } }
}
function photo() { // same framing before and after
  const v = views().face, vis = toolRoot.visible; toolRoot.visible = false; const keep = morph.slice(); [0, 1, 2].forEach(i => head.morph(i, i === 2 ? 0 : i === 1 ? .2 : 0)); camApply(v); draw();
  const c = document.createElement('canvas'), k = canvas.width / W, side = Math.min(W, H - insetB - insetT) * k; c.width = c.height = 720; c.getContext('2d').drawImage(canvas, (canvas.width - side) / 2, insetT * k + ((H - insetB - insetT) * k - side) / 2, side, side, 0, 0, 720, 720); keep.forEach((m, i) => head.morph(i, m)); toolRoot.visible = vis; camApply(view); return c.toDataURL('image/jpeg', .9);
}

/* ---------------------------------- interface ------------------------------ */
let nextId = null;
function advice() {
  const left = les.filter(l => !l.done), k = i => left.filter(l => l.kind === i), oil = samples.reduce((a, s) => a + s.oil, 0) / samples.length, foam = samples.reduce((a, s) => a + s.foam, 0) / samples.length;
  if (left.length === les.length && oil > .72) return ['brush', 'Start by scrubbing with foam']; if (foam > .12) return ['toner', 'Wipe the foam off'];
  if (left.length && left.reduce((a, l) => a + l.soft, 0) / left.length < .5) return ['steam', 'Steam softens every plug'];
  if (k(3).some(l => !l.opened)) return ['lancet', `${k(3).filter(l => !l.opened).length} closed bumps to open`]; if (k(3).length) return ['buds', `${k(3).length} opened bumps to squeeze`]; if (k(2).length) return ['tweezers', `${k(2).length} deep plugs to pull`];
  if (k(1).length) return ['vacuum', `${k(1).length} blackheads left`]; if (k(0).length) return [k(0).filter(l => Math.abs(l.p.x) < 2.3 && l.p.y > -1).length > 3 ? 'strip' : 'ultra', `${k(0).length} tiny ones left`];
  if (calm() < .86) return ['ice', 'Calm the redness']; if (patches.length < 2 && !stats.masked) return ['gauze', 'Cover the biggest pores']; return ['sheet', 'Finish with a sheet mask'];
}
function hud() {
  if (!stats || !head) return; const c = cleared(), n = stats.total; $('#who').textContent = client.name; $('#count').textContent = `${c} of ${n} cleared`; $('#bar i').style.width = c / n * 100 + '%'; const q = Math.round(calm() * 100); $('#calm').textContent = `Skin ${q}% calm`; $('#calm').classList.toggle('hot', q < 65);
  const [id, t] = advice(); if (nextId !== id + t) { nextId = id + t; const b = $('#next'); b.dataset.t = id; b.querySelector('span').textContent = t; b.querySelector('img').src = thumbs[id] || ''; b.querySelector('b').textContent = TOOLS.find(x => x.id === id).name; }
}
const TABS = ['Prep', 'Extract', 'Care']; function tabs(t) { document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === t)); }
const store = { get() { try { return JSON.parse(localStorage.getItem('pore-clinic') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('pore-clinic', JSON.stringify(v)); } catch {} } };
const star = n => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map(i => `<svg viewBox="0 0 20 20" class="${i <= n ? 'on' : ''}"><path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.8L10 14.8l-5.1 2.8L6 11.8l-4.3-4 5.8-.7z"/></svg>`).join('')}</span>`;
function clients() { const s = store.get(); $('#clients').innerHTML = CLIENTS.map(c => `<button data-c="${c.id}" aria-pressed="${c === client}"><img src="assets/${c.id}-face.jpg" alt="" width="72" height="72"><b>${c.name}</b><span>${c.note}</span>${s[c.id] ? star(s[c.id]) : ''}</button>`).join(''); }
function stage(s) { document.body.dataset.stage = s; $('#pick').hidden = s !== 'pick'; $('#play').hidden = s !== 'play'; $('#result').hidden = s !== 'done'; resize(); if (s !== 'play') { toolRoot.visible = hover = false; snd.quiet(); } }
function start() { if (!head) return; stage('play'); morphGoal = [0, 0, 0]; morph[2] = 0; go('face'); before = photo(); pick('brush'); clearTimeout(start.t); start.t = setTimeout(() => go('nose'), 900); nextId = null; hud(); }
function finish() {
  end(); clearSheet(); patches.forEach(p => scene.remove(p.g)); patches = []; strands.list = strands.list.filter(s => s.mode === 'grow'); strands.flush(); for (const L of les) L.blood = 0; for (const x of [-4, 0, 4]) for (const y of [-6, 0, 6]) paint(new V3(x, y, 2), 9, [0, 0, -1, 0]); sync(); head.u.uDepth.value = [0, 0]; head.u.uState.value = head.state.step(0);
  const after = photo(), p = cleared() / stats.total, q = calm(), n = (p > .3) + (p > .7) + (p > .92 && q > .7), s = store.get(); s[client.id] = Math.max(s[client.id] || 0, n); store.set(s);
  $('#ba').style.backgroundImage = `url(${after})`; $('#ba i').style.backgroundImage = `url(${before})`; $('#cut').value = 50; $('#ba').style.setProperty('--c', '50%');
  $('#verdict').textContent = n === 3 ? `${client.name}’s skin is spotless` : n === 2 ? `${client.name} looks much clearer` : n ? `A good start for ${client.name}` : `${client.name} needs more time`; $('#rate').innerHTML = star(n);
  $('#facts').innerHTML = [[`${cleared()} of ${stats.total}`, 'pores cleared'], [`${Math.round(q * 100)}%`, 'skin calm'], [`${Math.round(stats.best * 10)} mm`, 'longest plug'], [`${Math.round(stats.cm)} cm`, 'pulled in total']].map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join(''); stage('done'); if (n) snd.done(); morphGoal = [0, .8, 1];
}
$('#clients').onclick = async e => { const b = e.target.closest('button'); if (!b) return; const c = CLIENTS.find(c => c.id === b.dataset.c); document.querySelectorAll('#clients button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#start').disabled = true; if (await open(c)) { $('#start').disabled = false; $('#start').textContent = `Treat ${c.name}`; } };
$('#start').onclick = () => { snd.unlock(); start(); }; $('#finish').onclick = finish; $('#back').onclick = () => { stage('play'); morphGoal = [0, 0, 0]; go('face'); };
$('#again').onclick = async () => { stage('pick'); clients(); $('#start').disabled = true; if (await open(client)) $('#start').disabled = false; };
$('#cut').oninput = e => $('#ba').style.setProperty('--c', e.target.value + '%');
$('#zones').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.v); }; $('#next').onclick = e => pick(e.currentTarget.dataset.t);
$('#tools').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.t); };
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tabs(b.dataset.k); const t = $(`#tools [data-k="${b.dataset.k}"]`); $('#tools').scrollTo({ left: t.offsetLeft - 12, behavior: 'smooth' }); } };
$('#sound').onclick = e => { snd.unlock(); snd.mute(!snd.muted); e.currentTarget.setAttribute('aria-pressed', !snd.muted); };

makeThumbs(); $('#tools').innerHTML = TOOLS.map(t => `<button data-t="${t.id}" data-k="${t.tab}"><img src="${thumbs[t.id]}" alt="" width="64" height="64">${t.name}</button>`).join('');
renderer.setClearColor(0xb9aea2, 1); clients(); stage('pick'); requestAnimationFrame(frame);
if (await open(CLIENTS[0])) { $('#start').disabled = false; clients(); }
window.__game = { get les() { return les; }, get head() { return head; }, get sheet() { return sheet; }, get toolRoot() { return toolRoot; }, get stats() { return stats; }, strands, open, CLIENTS, start, pick, go, photo, tick, draw, view, goal, cam, finish, calm, screen: p => { const v = p.clone().project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; } };
