// Tool models. Every tool's origin is its working tip; +Y points away from the skin.
import * as T from '../vendor/three.module.min.js';

const steel = new T.MeshPhysicalMaterial({ color: 0xd4d6da, metalness: 1, roughness: .2, envMapIntensity: 2.4 });
const satin = new T.MeshPhysicalMaterial({ color: 0xc4c6ca, metalness: 1, roughness: .4, envMapIntensity: 2 });
const white = new T.MeshPhysicalMaterial({ color: 0xf1eeea, roughness: .34, clearcoat: .7, clearcoatRoughness: .18 });
const black = new T.MeshPhysicalMaterial({ color: 0x17181a, roughness: .4, clearcoat: .5 });
const rose = new T.MeshPhysicalMaterial({ color: 0xe0ab98, metalness: .8, roughness: .3, envMapIntensity: 2.3 });
const rubber = new T.MeshPhysicalMaterial({ color: 0xf3c9c4, roughness: .55, sheen: .5 });
const cotton = new T.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 1 });
const wood = new T.MeshStandardMaterial({ color: 0xd9b98c, roughness: .75 });
// clear in the middle, bright at the edges and on highlights
const clear = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb*=.12;').replace('#include <opaque_fragment>', 'float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.2); diffuseColor.a=clamp(opacity*.12+fr*.6+dot(reflectedLight.directSpecular+clearcoatSpecularDirect,vec3(.5))+dot(clearcoatSpecularIndirect,vec3(.25)),0.,.95);\n#include <opaque_fragment>'); }; return m; };
export const glass = () => clear(new T.MeshPhysicalMaterial({ color: 0xeef6f8, roughness: .04, transparent: true, opacity: .2, clearcoat: 1, clearcoatRoughness: .03, side: T.DoubleSide, depthWrite: false, envMapIntensity: 2.6 }));

const V = (x, y, z = 0) => new T.Vector3(x, y, z);
const M = (g, m, p, r) => { const o = new T.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); o.castShadow = !m.transparent; return o; };
const lathe = (pts, m, seg = 40) => M(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg), m);
const tube = (pts, r, m, seg = 40, rs = 16, closed = false) => M(new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed), seg, r, rs, closed), m);
const lean = (angle, y, ...kids) => { const g = new T.Group; g.rotation.z = -angle; g.position.y = y; g.add(...kids); return g; };
const group = (...k) => { const g = new T.Group; g.add(...k); return g; };

function fluff(geo, amt, seed = 1) { // rough up a surface so cotton and foam read as fibres
  const p = geo.attributes.position; geo.computeVertexNormals(); const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) { const s = Math.sin(p.getX(i) * 91.7 * seed + p.getY(i) * 47.3 + p.getZ(i) * 73.1) * 43758.5; const k = (s - Math.floor(s) - .5) * amt; p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); }
  geo.computeVertexNormals(); return geo;
}

function vacuum() {
  const g = glass(), neck = new T.CatmullRomCurve3([V(0, .12), V(0, .7), V(.12, 1.25), V(.62, 1.75), V(1.15, 2.1)]);
  const tip = group(tube([V(0, .05), V(0, .7), V(.12, 1.25), V(.62, 1.75), V(1.15, 2.1)], .34, g), M(new T.TorusGeometry(.37, .055, 12, 40), g, [0, .06, 0], [Math.PI / 2, 0, 0]));
  const chamber = lathe([[.3, 0], [.62, .22], [.86, .55], [.88, 2.7]], glass());
  const back = lathe([[0, 2.55], [.8, 2.6]], white);
  const body = lathe([[.9, 2.68], [.93, 2.75], [.93, 3.05], [.9, 3.1], [.97, 3.18], [1.02, 4.4], [1.02, 9.6], [.9, 10.2], [0, 10.4]], white);
  const ring = lathe([[.91, 2.66], [.96, 2.72], [.96, 3.02], [.91, 3.08]], black);
  const btn = M(new T.CapsuleGeometry(.24, .55, 6, 20), steel, [-.2, 5, .92]); const led = M(new T.SphereGeometry(.07, 12, 12), new T.MeshBasicMaterial({ color: 0x8fe8ff }), [-.2, 6.1, 1.0]);
  const bits = new T.InstancedMesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(-.13, 0), V(-.04, .05, .04), V(.05, -.03, .02), V(.14, .03, -.04)]), 8, .042, 7), new T.MeshPhysicalMaterial({ roughness: .32, clearcoat: .7, clearcoatRoughness: .2 }), 420);
  bits.count = 0; bits.frustumCulled = false; bits.position.y = .5;
  const holder = lean(.93, 1.92, chamber, back, bits, ring, body, btn, led); holder.position.x = .95;
  const o = group(tip, holder); o.userData = { bits, inlet: neck, n: 0 }; return o;
}
const _o = new T.Object3D, _c = new T.Color;
export function fillChamber(tool, amount, seed) { // collected sebum piles up in the glass
  const { bits } = tool.userData, k = Math.min(9, Math.ceil(amount * 5));
  for (let i = 0; i < k && tool.userData.n < 420; i++) {
    const n = tool.userData.n++, a = n * 2.4, r = Math.sqrt((n * .618) % 1) * .62, h = n / 420 * 1.7 + (n * .377 % 1) * .22;
    _o.position.set(Math.cos(a) * r, h, Math.sin(a) * r); _o.rotation.set(n * 1.3, n * 2.1, n * .7); _o.scale.setScalar(.7 + (n * .271 % 1) * .8); _o.updateMatrix();
    bits.setMatrixAt(n, _o.matrix); bits.setColorAt(n, _c.set(n % 7 === 0 ? 0x3a2412 : n % 3 ? 0xc9962f : 0xa8741e)); bits.count = n + 1;
  }
  bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
}

let knurlMat;
function knurl(y0, y1, r) { // diamond-cut grip: one cylinder with a crosshatch bump
  if (!knurlMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#000'; x.lineWidth = 3;
    for (let i = -64; i < 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 64, 64); x.moveTo(i + 64, 0); x.lineTo(i, 64); x.stroke(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(10, (y1 - y0) * 6); knurlMat = satin.clone(); knurlMat.bumpMap = t; knurlMat.bumpScale = 3;
  }
  return M(new T.CylinderGeometry(r + .02, r + .02, y1 - y0, 32), knurlMat, [0, (y0 + y1) / 2, 0]);
}
function loop() {
  const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(V(Math.cos(a) * .34 + .06, .06 + Math.max(0, Math.cos(a)) * .05, Math.sin(a) * .23)); }
  const ring = tube(pts, .042, steel, 64, 10, true);
  const wire = tube([V(.38, .11), V(.62, .28), V(.9, .72), V(1.2, 1.3)], .055, steel, 24, 10);
  const h = lean(.52, 1.25, lathe([[0, -.1], [.07, 0], [.2, .7], [.2, 1], [.17, 1.1], [.17, 8], [.2, 8.1], [.2, 8.4], [.05, 9], [.02, 9.6], [0, 9.7]], steel, 28), knurl(1.5, 4.6, .175)); h.position.x = 1.17;
  return group(ring, wire, h);
}
function tweezers() {
  const arm = s => {
    const sh = new T.Shape; sh.moveTo(-.02, 0); sh.lineTo(.03, 0); sh.quadraticCurveTo(.1, 1.5, .28, 3.2); sh.lineTo(.28, 7.6); sh.quadraticCurveTo(.26, 8.6, .1, 8.8); sh.lineTo(-.1, 8.8); sh.quadraticCurveTo(-.26, 8.6, -.28, 7.6); sh.lineTo(-.28, 3.2); sh.quadraticCurveTo(-.1, 1.5, -.02, 0);
    const g = new T.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 14 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) - .035 + s * Math.sin(Math.min(1, y / 8.8) * Math.PI) * .5); }
    g.computeVertexNormals(); return M(g, rose);
  };
  const a = arm(1), b = arm(-1), hinge = group(a, b, M(new T.BoxGeometry(.4, .7, .14), rose, [0, 8.7, 0])), l = lean(.5, .02, hinge); hinge.rotation.y = .9;
  const o = group(l); o.userData.open = v => { a.rotation.x = v * .035; b.rotation.x = -v * .035; a.position.z = v * .3; b.position.z = -v * .3; a.position.y = b.position.y = 0; }; o.userData.open(1); return o;
}
function lancet() {
  return group(lean(.42, 0, lathe([[0, 0], [.012, .1], [.045, .75], [.05, 1.5], [.13, 1.75], [.17, 2], [.17, 7.6], [.12, 7.9], [0, 8]], steel, 24), knurl(2.4, 4.8, .175)));
}
function buds() {
  const one = s => { const tip = M(fluff(new T.SphereGeometry(.3, 40, 28), .03), cotton, [0, .3, 0]); tip.scale.set(1, 1.5, 1); return lean(s * .62, 0, tip, M(new T.CylinderGeometry(.075, .075, 7, 14), white, [0, 4, 0]), Object.assign(M(fluff(new T.SphereGeometry(.27, 28, 20), .03), cotton, [0, 7.5, 0]), {})); };
  const a = one(-1), b = one(1), o = group(a, b); o.userData.open = v => { a.position.x = -.34 - v * .55; b.position.x = .34 + v * .55; }; o.userData.open(1); return o;
}
function ultrasonic() {
  const s = new T.Shape; s.moveTo(-.62, 0); s.quadraticCurveTo(0, -.1, .62, 0); s.lineTo(.55, 2.6); s.lineTo(-.55, 2.6); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 16 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) - Math.max(0, 1 - y / 1.5) ** 2 * .45); } g.computeVertexNormals();
  const body = M(new T.CapsuleGeometry(.85, 5.2, 12, 32), white, [0, 5.4, 0]); body.scale.z = .62;
  const blade = group(M(g, satin), body, M(new T.TorusGeometry(.3, .04, 10, 32), rose, [0, 5.6, .54]), M(new T.CircleGeometry(.09, 20), new T.MeshBasicMaterial({ color: 0x55c8ff }), [0, 5.6, .55]));
  blade.rotation.y = -Math.PI / 2; const o = group(lean(.85, 0, blade)); return o;
}
function brush() {
  const hairs = new T.InstancedMesh(new T.CylinderGeometry(.012, .02, 1.5, 4), new T.MeshStandardMaterial({ color: 0xf7ead9, roughness: .8 }), 520), o = new T.Object3D;
  for (let i = 0; i < 520; i++) { const a = i * 2.4, r = Math.sqrt(i / 520); o.position.set(Math.cos(a) * r * .8, .85 - r * r * .12, Math.sin(a) * r * .8); o.rotation.set(Math.sin(a) * r * .34, 0, -Math.cos(a) * r * .34); o.updateMatrix(); hairs.setMatrixAt(i, o.matrix); }
  return group(lean(.35, 0, hairs, lathe([[0, 1.4], [.62, 1.4], [.7, 1.5], [.7, 2.2], [.62, 2.3], [.42, 3], [.36, 4.4], [.46, 7.6], [.3, 8.2], [0, 8.3]], wood), lathe([[.71, 1.5], [.72, 1.55], [.72, 2.15], [.71, 2.2]], rose)));
}
function steamer() {
  return group(lean(.6, 1.7, lathe([[.3, -.2], [.42, -.1], [.5, .5], [.75, 1.1], [.8, 2.2]], white), lathe([[.0, 0], [.3, 0], [.3, -.2]], black), lathe([[.81, 1.3], [.86, 1.35], [.86, 1.6], [.81, 1.65]], rose), M(new T.CapsuleGeometry(1.35, 3.6, 14, 40), white, [0, 4.6, 0]), M(new T.CapsuleGeometry(.18, .7, 8, 18), rose, [0, 4.6, 1.32])));
}
export function gauzeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#e9e6df'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 8) for (let j = 0; j < 256; j += 8) { x.fillStyle = (i + j) / 8 % 2 ? '#fbfaf6' : '#d3cfc5'; x.fillRect(i + 1, j + 1, 6, 6); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
const gauzeMat = new T.MeshStandardMaterial({ map: gauzeTexture(), roughness: 1, side: T.DoubleSide });
const flat = (w, h, m, rx = -Math.PI / 2) => M(new T.BoxGeometry(w, h, .06), m, [0, .1, 0], [rx, 0, 0]);
function gauze() { const tape = new T.MeshStandardMaterial({ color: 0xe6d6b4, roughness: .8, transparent: true, opacity: .85 }); return group(flat(1.9, 1.5, gauzeMat), M(new T.BoxGeometry(2.6, .4, .03), tape, [0, .15, .7], [-Math.PI / 2, 0, 0]), M(new T.BoxGeometry(2.6, .4, .03), tape, [0, .15, -.7], [-Math.PI / 2, 0, 0])); }
function pad() { const g = new T.CylinderGeometry(1.15, 1.15, .36, 64, 3); return group(M(fluff(g, .035), cotton, [0, .2, 0]), M(new T.TorusGeometry(1.12, .06, 10, 60), cotton, [0, .2, 0], [Math.PI / 2, 0, 0])); }
function globe() {
  const liquid = M(new T.SphereGeometry(.98, 40, 28), new T.MeshPhysicalMaterial({ color: 0x3fb2e6, roughness: .08, transparent: true, opacity: .72, envMapIntensity: 1.4 }), [0, 1.08, 0]); liquid.renderOrder = 3;
  const sh = M(new T.SphereGeometry(1.08, 48, 32), glass(), [0, 1.08, 0]); sh.renderOrder = 4;
  return group(liquid, sh, lean(.75, 1.08, lathe([[.34, .98], [.42, 1.05], [.42, 1.3], [.3, 1.4], [.2, 1.9], [.27, 3], [.27, 5.6], [.2, 6.3], [.32, 6.6], [.2, 6.9], [0, 7]], glass()), lathe([[.35, .95], [.45, 1.02], [.45, 1.24], [.35, 1.3]], steel)));
}
function strip() {
  const s = new T.Shape; s.moveTo(-1.9, -.35); s.quadraticCurveTo(-1.9, .55, -1.1, .55); s.quadraticCurveTo(0, 1, 1.1, .55); s.quadraticCurveTo(1.9, .55, 1.9, -.35); s.quadraticCurveTo(0, -.75, -1.9, -.35);
  return group(M(new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .03, bevelThickness: .02, curveSegments: 20 }), cotton, [0, .1, 0], [-Math.PI / 2, 0, 0]));
}
function spatula() {
  const goo = M(fluff(new T.SphereGeometry(.6, 32, 20), .05), new T.MeshPhysicalMaterial({ color: 0x0b0b0d, roughness: .22, clearcoat: 1 }), [0, .35, 0]); goo.scale.set(1, .6, .8);
  const b = M(new T.CapsuleGeometry(.42, 6.6, 10, 24), rubber, [0, 3.8, 0]); b.scale.z = .25; return group(goo, lean(.6, .1, b));
}
function mask() { const s = new T.Shape; s.absellipse(0, 0, 1.5, 1.95, 0, Math.PI * 2); for (const [x, y, a, b] of [[-.62, .45, .36, .17], [.62, .45, .36, .17], [0, -.95, .45, .17]]) { const h = new T.Path; h.absellipse(x, y, a, b, 0, Math.PI * 2, true); s.holes.push(h); } return group(M(new T.ExtrudeGeometry(s, { depth: .04, bevelEnabled: false, curveSegments: 40 }), new T.MeshPhysicalMaterial({ color: 0xf6f8f8, roughness: .35, clearcoat: .6, side: T.DoubleSide }), [0, .1, 0], [-Math.PI / 2, 0, 0])); }

export const TOOLS = [
  { id: 'brush', tab: 'Prep', name: 'Foam brush', tip: 'Scrub in circles to lift surface oil', make: brush, r: 1.5 },
  { id: 'steam', tab: 'Prep', name: 'Steamer', tip: 'Hold over an area to soften the plugs', make: steamer, r: 3.1, hover: 2.4 },
  { id: 'vacuum', tab: 'Extract', name: 'Pore vacuum', tip: 'Hold over blackheads and watch them lift out', make: vacuum, r: .5 },
  { id: 'loop', tab: 'Extract', name: 'Loop extractor', tip: 'Press and hold with the plug inside the ring', make: loop, r: .34 },
  { id: 'tweezers', tab: 'Extract', name: 'Fine tweezers', tip: 'Grab a big plug, then drag away slowly', make: tweezers, r: .4 },
  { id: 'lancet', tab: 'Extract', name: 'Lancet', tip: 'Tap a closed white bump to open it', make: lancet, r: .3 },
  { id: 'buds', tab: 'Extract', name: 'Cotton buds', tip: 'Hold to squeeze from both sides', make: buds, r: .4 },
  { id: 'ultra', tab: 'Extract', name: 'Ultrasonic blade', tip: 'Sweep quickly over tiny blackheads', make: ultrasonic, r: .8 },
  { id: 'strip', tab: 'Extract', name: 'Nose strip', tip: 'Tap the nose, let it set, then drag to peel', make: strip, r: 1 },
  { id: 'charcoal', tab: 'Extract', name: 'Charcoal peel', tip: 'Tap the face, let it dry, then drag up to peel', make: spatula, r: 1 },
  { id: 'toner', tab: 'Care', name: 'Toner pad', tip: 'Wipe away foam and residue', make: pad, r: 1.5 },
  { id: 'ice', tab: 'Care', name: 'Ice globe', tip: 'Roll over red skin to calm it', make: globe, r: 1.6 },
  { id: 'gauze', tab: 'Care', name: 'Gauze patch', tip: 'Tap an emptied pore to cover it', make: gauze, r: 1 },
  { id: 'sheet', tab: 'Care', name: 'Sheet mask', tip: 'Tap to lay it on, wait, then drag to lift off', make: mask, r: 1 },
];
export { gauzeMat };
