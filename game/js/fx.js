// Plug strands, steam, peel-off sheets, gauze and the towel set.
import * as T from '../vendor/three.module.min.js';
import { gauzeMat } from './tools.js';

/* ---------- waxy strands that come out of pores ---------- */
export class Strands {
  constructor(max = 150) {
    const g = new T.CylinderGeometry(1, 1, 1, 9, 26, false); g.translate(0, .5, 0);
    const mk = n => { const a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('iA'); this.N = mk('iN'); this.B = mk('iB'); this.C = mk('iC'); this.max = max; this.list = [];
    const m = new T.MeshPhysicalMaterial({ roughness: .3, clearcoat: .7, clearcoatRoughness: .2, envMapIntensity: .8 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 iA,iN,iB,iC; varying float vT; varying vec4 vC; varying float vS;
        vec3 spine(float t){ return iA.xyz+iN.xyz*iA.w*t+iB.xyz*iA.w*(t*t*.75+.18*sin(t*7.+iB.w*9.)*t); }`)
        .replace('#include <beginnormal_vertex>', `float t=position.y; vec3 ax=normalize(spine(t+.03)-spine(t-.03)+1e-6); vec3 sd=normalize(cross(ax,abs(ax.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))); vec3 ud=cross(sd,ax);
          vec2 ci=normalize(position.xz+1e-5); vec3 rad=sd*ci.x+ud*ci.y; float seed=iB.w*20.;
          float w=iN.w*(1.+.05*sin(t*11.+seed)+.025*sin(t*29.+seed*2.)); w*=mix(1.,.62+.38*abs(t*2.-1.),iC.z); w*=sqrt(clamp((1.-t)/.07,0.,1.))*.98+.02; w*=.55+.45*smoothstep(0.,.12,t+iC.w); w*=mix(1.05,1.,smoothstep(.82,.9,t));
          vec3 objectNormal=normalize(rad+ax*smoothstep(.93,1.,t)*1.6); vT=t; vC=iC; vS=seed;`)
        .replace('#include <begin_vertex>', 'vec3 transformed=spine(t)+rad*w*length(position.xz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vT; varying vec4 vC; varying float vS;')
        .replace('#include <map_fragment>', `float bl=.5+.5*sin(vT*23.+vS)*sin(vT*9.-vS); vec3 body=mix(vec3(.50,.31,.08),vec3(.80,.60,.24),vC.y); body*=.88+.12*bl;
          float cap=smoothstep(1.-.16*vC.x-.02,1.-.05*vC.x,vT)*step(.01,vC.x); vec3 mid=vec3(.42,.24,.09); body=mix(body,mid,smoothstep(1.-.42*vC.x,1.-.12*vC.x,vT)*.75*step(.01,vC.x)); diffuseColor.rgb=mix(body,vec3(.05,.035,.025),cap); float wax=1.-cap;`)
        .replace('#include <emissivemap_fragment>', 'float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),1.6); totalEmissiveRadiance+=body*body*wax*(.22+.55*rim);');
    };
    this.mesh = new T.InstancedMesh(g, m, max); const id = new T.Matrix4; for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, id); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.count = 0;
  }
  add(s) { if (this.list.length >= this.max) { const k = this.list.findIndex(x => x.mode === 'stick'); if (k < 0) return s; this.list.splice(k, 1); } this.list.push(s); return s; }
  remove(s) { const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); }
  flush() {
    if (!this.list.length && !this.mesh.count) return;
    let i = 0; for (const s of this.list) {
      this.A.setXYZW(i, s.p.x, s.p.y, s.p.z, Math.max(.001, s.len)); this.N.setXYZW(i, s.n.x, s.n.y, s.n.z, s.r);
      this.B.setXYZW(i, s.b.x, s.b.y, s.b.z, s.seed); this.C.setXYZW(i, s.cap, s.tone, s.thin || 0, s.free ? 1 : 0); i++;
    }
    this.mesh.count = i; for (const a of [this.A, this.N, this.B, this.C]) a.needsUpdate = true;
  }
}

/* ---------- steam and spray ---------- */
export class Mist {
  constructor(n = 36) {
    this.n = n; this.p = new Float32Array(n * 3); this.d = new Float32Array(n * 2); this.v = Array.from({ length: n }, () => new T.Vector3); this.life = new Float32Array(n); this.span = new Float32Array(n).fill(1); this.size = new Float32Array(n); this.k = 0;
    const g = new T.BufferGeometry; g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('d', new T.BufferAttribute(this.d, 2));
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { H: { value: 800 } }, vertexShader: 'attribute vec2 d; varying float a; uniform float H; void main(){ a=d.x; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=d.y*H/-m.z; }',
      fragmentShader: 'varying float a; void main(){ vec2 c=gl_PointCoord-.5; float r=length(c)*2.; float f=pow(max(0.,1.-r),1.6); gl_FragColor=vec4(1.,1.,1.,f*a); if(gl_FragColor.a<.003) discard; }' });
    this.mesh = new T.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
  }
  emit(p, v, size, span) { const i = this.k++ % this.n; p.toArray(this.p, i * 3); this.v[i].copy(v); this.life[i] = this.span[i] = span; this.size[i] = size; }
  step(dt) {
    for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { this.d[i * 2] = 0; continue; } this.life[i] -= dt; const t = 1 - this.life[i] / this.span[i], v = this.v[i]; v.multiplyScalar(1 - dt * 1.4); for (let k = 0; k < 3; k++) this.p[i * 3 + k] += v.getComponent(k) * dt; this.d[i * 2] = Math.max(0, Math.sin(Math.min(1, t) * Math.PI)) * .2; this.d[i * 2 + 1] = Math.min(2.2, this.size[i] * (.5 + t * 1.2)); }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.d.needsUpdate = true;
  }
}

/* ---------- peel-off sheets: nose strip, charcoal, sheet mask ---------- */
const PEEL = `
uniform vec3 uAxis; uniform float uFront,uR,uLift; attribute float edge; varying float vE; varying vec3 vL;
 float peel(inout vec3 p,inout vec3 n){ float a=uFront-dot(p,uAxis); if(a<=0.) return 0.; float th=min(a/uR,2.75), ex=max(0.,a-uR*2.75); vec3 z=vec3(0.,0.,1.);
  vec3 b=p+uAxis*a; p=b+uAxis*(-uR*sin(th)-ex*cos(th))+z*(uR*(1.-cos(th))+ex*sin(th)); n=normalize(n*cos(th)+uAxis*sin(th)); return th; }`;
const LOOK = {
  strip: { color: 0xf5f3ee, roughness: .85, off: .07, R: .55 },
  charcoal: { color: 0x101012, roughness: .5, clearcoat: .35, clearcoatRoughness: .35, off: .09, R: .8 },
  sheet: { color: 0xf4f6f4, roughness: .35, clearcoat: .85, clearcoatRoughness: .18, off: .1, R: 1.4 },
};
export class Sheet {
  constructor(kind, head, inside, axis) { // inside(x,y,z) > 0 where the sheet covers skin
    this.kind = kind; this.axis = axis; this.peeled = 0; this.dry = 0; this.surf = head.surf; const look = this.look = LOOK[kind], src = head.geo, P = src.attributes.position.array, N = src.attributes.normal.array, I = src.index.array;
    const map = new Map, pos = [], nor = [], edge = [], uv = [], idx = [], val = new Float32Array(P.length / 3); let lo = 1e9, hi = -1e9;
    for (let i = 0; i < val.length; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; val[i] = N[i * 3 + 2] < .02 || z < head.surf.h(x, y) - .5 ? -9 : inside(x, y, z); }
    for (let i = 0; i < I.length; i += 3) {
      if (Math.max(val[I[i]], val[I[i + 1]], val[I[i + 2]]) < 0 || Math.min(val[I[i]], val[I[i + 1]], val[I[i + 2]]) < -3) continue;
      for (let k = 0; k < 3; k++) { const v = I[i + k]; if (!map.has(v)) { map.set(v, pos.length / 3); const j = v * 3, e = val[v], o = look.off * Math.min(1, .4 + Math.max(0, e) * 2.5); const q = [P[j] + N[j] * o, P[j + 1] + N[j + 1] * o, P[j + 2] + N[j + 2] * o]; pos.push(...q); nor.push(N[j], N[j + 1], N[j + 2]); edge.push(e); uv.push(q[0] * .25, q[1] * .25); if (e > 0) { const s = q[0] * axis.x + q[1] * axis.y; lo = Math.min(lo, s); hi = Math.max(hi, s); } } idx.push(map.get(v)); }
    }
    this.lo = lo - .05; this.hi = hi + .1; const g = new T.BufferGeometry; g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('edge', new T.Float32BufferAttribute(edge, 1)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const u = this.u = { uAxis: { value: axis }, uFront: { value: this.lo }, uR: { value: look.R }, uLift: { value: 0 }, uDry: { value: 0 }, uDet: { value: head.detail }, uK: { value: kind === 'charcoal' ? 1 : kind === 'sheet' ? 2 : 0 }, uGrow: { value: 0 } };
    const { off, R, ...mp } = look; const m = new T.MeshPhysicalMaterial({ ...mp, side: T.DoubleSide, transparent: true });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + PEEL).replace('#include <beginnormal_vertex>', 'vec3 pp=position; vec3 objectNormal=normal; peel(pp,objectNormal); vE=edge; vL=position;').replace('#include <begin_vertex>', 'vec3 transformed=pp;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vE; varying vec3 vL; uniform sampler2D uDet; uniform float uDry,uK,uGrow; float dH(vec2 p){ vec4 d=texture2D(uDet,p); return uK<.5? d.g*.012+sin(p.x*260.)*sin(p.y*260.)*.0015 : uK<1.5? d.b*.05*(1.-uDry*.5)+texture2D(uDet,p*3.).g*.012*uDry : d.g*.02+d.b*.05; }')
        .replace('#include <map_fragment>', `vec4 nd=texture2D(uDet,vL.xy*.21); float ed=vE+(nd.b-.5)*(uK>.5&&uK<1.5?.45:.05); if(ed<.02) discard; if(uK>.5&&uK<1.5&&uGrow<1.&&nd.b*.4+texture2D(uDet,vL.xy*.06).b*.6>uGrow*1.1) discard;
          if(uK>1.5){ diffuseColor.a=.68; diffuseColor.rgb*=.93+.07*nd.g; } if(uK<.5) diffuseColor.rgb*=.9+.1*nd.g; if(!gl_FrontFacing) diffuseColor.rgb*= uK<.5?vec3(.86,.83,.76):uK<1.5?vec3(2.2):vec3(.95);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness+uDry*(uK>.5&&uK<1.5?.3:.0);')
        .replace('#include <normal_fragment_maps>', '{ vec2 q=vL.xy*.21; vec3 vp=-vViewPosition; float h=dH(q),hx=dH(q+dFdx(q)),hy=dH(q+dFdy(q)); vec3 sx=dFdx(vp),sy=dFdy(vp),r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1)*(float(gl_FrontFacing)*2.-1.); normal=normalize(abs(dt)*normal-sign(dt)*((hx-h)*r1+(hy-h)*r2)); }'); };
    this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 4; this.inside = inside;
  }
  range() { // recompute the peel span after the drag direction is known
    const P = this.mesh.geometry.attributes.position, E = this.mesh.geometry.attributes.edge; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < P.count; i++) if (E.getX(i) > 0) { const s = P.getX(i) * this.axis.x + P.getY(i) * this.axis.y; lo = Math.min(lo, s); hi = Math.max(hi, s); }
    this.lo = lo - .05; this.hi = hi + .1; this.set(this.peeled);
  }
  set(t) { this.peeled = t; this.u.uFront.value = this.lo + (this.hi - this.lo) * t; }
  s(p) { return p.x * this.axis.x + p.y * this.axis.y; }
  place(p, outP, outN) { // where a point on the skin side ends up after peeling
    const R = this.look.R, a = this.u.uFront.value - this.s(p); outP.copy(p); if (a <= 0) { outN.set(0, 0, -1); return; }
    const th = Math.min(a / R, 2.75), ex = Math.max(0, a - R * 2.75); outP.addScaledVector(this.axis, a - R * Math.sin(th) - ex * Math.cos(th)); outP.z += R * (1 - Math.cos(th)) + ex * Math.sin(th);
    outN.set(0, 0, -Math.cos(th)).addScaledVector(this.axis, -Math.sin(th));
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/* ---------- taped gauze that follows the skin ---------- */
const tapeMat = new T.MeshStandardMaterial({ color: 0xe9d8b8, roughness: .75, transparent: true, opacity: .82, side: T.DoubleSide });
export function gauzePatch(surf, c, rot) {
  const n = surf.normal(c.x, c.y, new T.Vector3, .5), u = new T.Vector3(Math.cos(rot), Math.sin(rot), 0); u.addScaledVector(n, -u.dot(n)).normalize(); const v = new T.Vector3().crossVectors(n, u), g = new T.Group;
  const sheet = (w, h, oy, lift, mat, uvk) => { const N = 14, q = new T.PlaneGeometry(w, h, N, N), P = q.attributes.position, p = new T.Vector3; for (let i = 0; i < P.count; i++) { p.copy(c).addScaledVector(u, P.getX(i)).addScaledVector(v, P.getY(i) + oy); const z = surf.h(p.x, p.y); if (z > p.z - 1.2) p.z = z; p.addScaledVector(n, lift); P.setXYZ(i, p.x, p.y, p.z); } const U = q.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * uvk, U.getY(i) * uvk); q.computeVertexNormals(); const m = new T.Mesh(q, mat); m.receiveShadow = true; g.add(m); };
  sheet(1.5, 1.2, 0, .07, gauzeMat, 1); sheet(2.1, .34, .56, .1, tapeMat, 1); sheet(2.1, .34, -.56, .1, tapeMat, 1); return g;
}

/* ---------- towel wrap, collar and pillow ---------- */
export function towelSet(head) {
  const N = 256, d = new Uint8Array(N * N * 4), r = k => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = 8, cx = x / c | 0, cy = y / c | 0; let h = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((cy + j + 32) % 32) * 32 + (cx + i + 32) % 32, px = (cx + i + .5 + (r(k) - .5) * .8) * c, py = (cy + j + .5 + (r(k + 999) - .5) * .8) * c; h = Math.max(h, 1 - ((x - px) ** 2 + (y - py) ** 2) / 34); } const v = 255 * Math.max(0, h) ** .6; d.set([v, v, v, 255], (y * N + x) * 4); }
  const bump = new T.DataTexture(d, N, N); bump.wrapS = bump.wrapT = T.RepeatWrapping; bump.generateMipmaps = true; bump.minFilter = T.LinearMipmapLinearFilter; bump.magFilter = T.LinearFilter; bump.anisotropy = 8; bump.needsUpdate = true;
  const mat = new T.MeshPhysicalMaterial({ color: 0xefe7da, roughness: 1, bumpMap: bump, bumpScale: .55, map: bump, sheen: .8, sheenRoughness: .6, sheenColor: 0xfff6e8, side: T.DoubleSide });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float tl=texture2D(map,vMapUv).r; diffuseColor.rgb*=.66+.34*tl;'); };
  const g = new T.Group, S = head.surf, noise = (a, b) => Math.sin(a * 5 + b * 2) * .5 + Math.sin(a * 11 - b * 3.1) * .3 + Math.sin(a * 23 + b * 7) * .12;
  const top = 8.7, build = (nu, nv, fn, ru, rv) => { const p = [], uv = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); p.push(q.x, q.y, q.z); uv.push(i / nu * ru, j / nv * rv); if (i < nu && j < nv) { const a = j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } } const b = new T.BufferGeometry; b.setAttribute('position', new T.Float32BufferAttribute(p, 3)); b.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); b.setIndex(ix); b.computeVertexNormals(); const m = new T.Mesh(b, mat); m.castShadow = m.receiveShadow = true; return m; };
  let chin = head.marks.mouth.y; while (S.h(0, chin - .1) > -4 && chin > -11.5) chin -= .1;
  // head wrap: a rolled band that follows the hairline, covers the ears and closes under the chin
  g.add(build(200, 44, (u, v) => {
    const a = (u * 2 - 1) * Math.PI, sx = Math.sin(a), cy = Math.cos(a), low = Math.max(0, -cy), rx = 7.3 - low ** 2 * 1.1, ry = cy > 0 ? top : -chin + .55, ex = Math.sign(sx) * Math.abs(sx) ** .92;
    const x = ex * rx, y = cy * ry + .4 * (1 - low), z0 = Math.max(-5.2, S.h(x * .96, y * .96)) - low ** 4 * .8, w = noise(sx * 1.4, cy) * .22, th = v * 1.25 * Math.PI, R = (1.15 + w * .5) * (1 - low ** 3 * .25);
    const fold = Math.sin(v * 9 + sx * 3 + cy * 2) * .13 * v, out = (1 - Math.cos(th)) * R * (1.35 + .25 * noise(cy, sx)) + v * v * 1.6 + fold, up = Math.sin(th) * R * 1.25 - v * v * 5.2 + noise(sx * 2 + cy, v * 4) * .12;
    return new T.Vector3(x + sx * (out - .15), y + cy * out, z0 + up - .12);
  }, 110, 16));
  // collar under the chin and drape over the shoulders
  g.add(build(120, 50, (u, v) => { const a = (u - .5) * 2, y = chin - .1 - v * 13 - Math.abs(a) ** 1.6 * -1.2, x = a * (7.8 + v * 15), z = -1.6 + Math.sin(Math.min(1, v * 3.2) * Math.PI / 2) * 1.9 - Math.abs(a) ** 2 * (5 - v * 2) + noise(a * 1.7 + v * .7, v * 3) * .42 * Math.min(1, v * 5) + Math.sin(a * 6 + v * 3) * .28 * v; return new T.Vector3(x, y, z); }, 100, 56));
  // pillow
  const pm = new T.Mesh(new T.SphereGeometry(1, 60, 40), mat); pm.scale.set(17, 13, 5.5); pm.position.set(0, 3, -13); pm.receiveShadow = true; const u = pm.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 80, u.getY(i) * 40); g.add(pm);
  // dark behind the lips
  const mo = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshStandardMaterial({ color: 0x2a0c0a, roughness: .7 })); mo.scale.set(3, 1.1, 1.2); mo.position.set(0, head.marks.mouth.y, S.h(0, head.marks.mouth.y) - 1.75); g.add(mo);
  g.userData.chin = chin;
  g.userData.dispose = () => { bump.dispose(); mat.dispose(); g.traverse(o => o.geometry?.dispose()); };
  return g;
}
