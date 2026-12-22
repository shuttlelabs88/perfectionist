// The client's head: geometry, surface lookups, and the living-skin material.
import * as T from '../vendor/three.module.min.js';

const TYPES = { u2: Uint16Array, i2: Int16Array };
async function pack(name) { // assets are JS modules holding base64, so every visitor can load them
  const s = (await import(`../assets/${name}.js`)).default;
  const u = Uint8Array.fromBase64 ? Uint8Array.fromBase64(s) : Uint8Array.from(atob(s), c => c.charCodeAt(0)), b = u.buffer, n = new DataView(b).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = {};
  for (const [k, [t, off, len]] of Object.entries(h.arrays)) o[k] = new TYPES[t](b, 4 + n + off, len);
  for (const k of Object.keys(o)) if (o[k + 'Idx']) { // expand sparse morphs
    const idx = o[k + 'Idx'], v = o[k], d = new Int16Array(o.uv.length / 2 * 3);
    for (let i = 0; i < idx.length; i++) { d[idx[i] * 3] = v[i * 3]; d[idx[i] * 3 + 1] = v[i * 3 + 1]; d[idx[i] * 3 + 2] = v[i * 3 + 2]; }
    o[k] = d;
  }
  return o;
}
const cm = a => { const f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 1000; return f; };
const unit = a => { const f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / 65535; return f; };
const tex = (url, srgb = true) => new T.TextureLoader().loadAsync(url).then(t => { if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; });

let shared;
export const MAX = 128;
// drop triangles that lie wholly under the towel (the shader also fades the edge)
function visible(index, pos) {
  const out = [], inside = i => { const x = pos[i * 3] / 7.7, y = (pos[i * 3 + 1] - .4) / (pos[i * 3 + 1] > 0 ? 9.2 : 30); return x * x + y * y < 1.02; };
  for (let i = 0; i < index.length; i += 3) if (inside(index[i]) || inside(index[i + 1]) || inside(index[i + 2])) out.push(index[i], index[i + 1], index[i + 2]);
  return new Uint16Array(out);
} // lesions the shader can hold

/* Tileable micro detail: R pores, G fine lines, B blotches, A water beads. */
function detailTexture() {
  const N = 512, d = new Uint8Array(N * N * 4), rnd = mulberry(7);
  const field = (cells, fn) => {
    const pts = [];
    for (let i = 0; i < cells * cells; i++) pts.push([(i % cells + rnd()) / cells, ((i / cells | 0) + rnd()) / cells, rnd()]);
    return (x, y) => {
      const cx = Math.floor(x * cells), cy = Math.floor(y * cells); let a = 9, b = 9, id = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const q = pts[((cy + j + cells) % cells) * cells + (cx + i + cells) % cells];
        let dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy;
        const l = Math.hypot(dx, dy) * cells;
        if (l < a) { b = a; a = l; id = q[2]; } else if (l < b) b = l;
      }
      return fn(a, b, id);
    };
  };
  const pore = field(22, (a, b, i) => { const r = .16 + i * .2; return a < r ? (1 - a / r) ** .8 : 0; });
  const cells = field(38, (a, b) => Math.max(0, 1 - (b - a) * 3.2));
  const fine = field(64, (a, b) => Math.max(0, 1 - (b - a) * 3));
  const bead = field(13, (a, b, i) => { const r = i > .35 ? .1 + i * .26 : 0; return a < r ? Math.sqrt(1 - (a / r) ** 2) : 0; });
  const g = []; for (let i = 0; i < 64; i++) g.push(rnd());
  const vn = (x, y, n) => {
    x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j);
    const h = (a, b) => g[((a % n + n) % n * 7 + (b % n + n) % n * 13 + n) % 64];
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, k = (y * N + x) * 4;
    d[k] = 255 * pore(u, v);
    d[k + 1] = 255 * Math.min(1, cells(u, v) * .7 + fine(u, v) * .4);
    d[k + 2] = 255 * (vn(u, v, 4) * .5 + vn(u, v, 8) * .3 + vn(u, v, 16) * .2);
    d[k + 3] = 255 * bead(u, v);
  }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* Smooth normals that ignore UV seams. */
function normals(pos, index, weld) {
  const n = new Float32Array(pos.length), A = new T.Vector3, B = new T.Vector3, C = new T.Vector3;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    A.fromArray(pos, a * 3); B.fromArray(pos, b * 3).sub(A); C.fromArray(pos, c * 3).sub(A); B.cross(C);
    for (const k of [a, b, c]) { const w = weld[k] * 3; n[w] += B.x; n[w + 1] += B.y; n[w + 2] += B.z; }
  }
  for (let i = 0; i < weld.length; i++) {
    const w = weld[i] * 3; A.set(n[w], n[w + 1], n[w + 2]); if (weld[i] === i) { A.normalize(); A.toArray(n, w); }
    n[i * 3] = n[w]; n[i * 3 + 1] = n[w + 1]; n[i * 3 + 2] = n[w + 2];
  }
  return n;
}

/* Front height map of the face: quick picking, snapping and draping. */
class Surface {
  constructor(pos, index) {
    const nx = this.nx = 280, ny = this.ny = 380; this.x0 = -9.5; this.y0 = -12; this.s = 19 / nx;
    const z = this.z = new Float32Array(nx * ny).fill(-20);
    for (let i = 0; i < index.length; i += 3) {
      const v = [0, 1, 2].map(k => { const j = index[i + k] * 3; return [(pos[j] - this.x0) / this.s, (pos[j + 1] - this.y0) / this.s, pos[j + 2]]; });
      const [a, b, c] = v, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-7) continue;
      const X0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), X1 = Math.min(nx - 1, Math.floor(Math.max(a[0], b[0], c[0])));
      const Y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), Y1 = Math.min(ny - 1, Math.floor(Math.max(a[1], b[1], c[1])));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, w = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, t = 1 - u - w;
        if (u < -1e-4 || w < -1e-4 || t < -1e-4) continue;
        const h = u * a[2] + w * b[2] + t * c[2]; if (h > z[y * nx + x]) z[y * nx + x] = h;
      }
    }
  }
  h(x, y) {
    const u = Math.min(this.nx - 1.01, Math.max(0, (x - this.x0) / this.s)), v = Math.min(this.ny - 1.01, Math.max(0, (y - this.y0) / this.s));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, z = this.z, k = j * this.nx + i;
    return (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + this.nx] * (1 - a) + z[k + this.nx + 1] * a) * b;
  }
  normal(x, y, out = new T.Vector3, e = .16) {
    return out.set(this.h(x - e, y) - this.h(x + e, y), this.h(x, y - e) - this.h(x, y + e), 2 * e).normalize();
  }
  hit(ray, out) { // march a ray (head space) into the height map
    const o = ray.origin, d = ray.direction, start = Math.max(0, (6 - o.z) / d.z);
    let prev = start, x, y;
    for (let t = start; t < start + 22; t += .12) {
      x = o.x + d.x * t; y = o.y + d.y * t;
      if (o.z + d.z * t < this.h(x, y)) {
        let a = prev, b = t;
        for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (o.z + d.z * m < this.h(o.x + d.x * m, o.y + d.y * m)) b = m; else a = m; }
        return ray.at(b, out);
      }
      prev = t;
    }
    return null;
  }
}

/* ------------------------------ skin shader ------------------------------ */
const VERT = `
uniform vec4 uPress[2]; uniform float uDepth[2]; uniform sampler2D uState; attribute float ao;
varying vec3 vP; varying float vAo; varying vec2 vU;
void press(vec3 p, inout vec3 n, inout vec3 off){
  for(int i=0;i<2;i++){ if(uDepth[i]==0.) continue;
    vec3 d=p-uPress[i].xyz; float r2=uPress[i].w*uPress[i].w, q=dot(d,d)/r2; if(q>7.) continue;
    float e=exp(-q); vec3 bn=n; off-=bn*uDepth[i]*e*(1.-.55*q);
    vec3 g=uDepth[i]*e*(1.55-.55*q)*2.*d/r2; n=normalize(n-(g-bn*dot(g,bn))); } }`;

const FRAG = `
uniform sampler2D uState,uDetail,uId; uniform highp sampler2D uLes; uniform vec4 uPress[2]; uniform float uDepth[2],uAge,uPore,uTime; uniform vec3 uLip;
varying vec3 vP; varying float vAo; varying vec2 vU;
vec4 L0,L1,L2,gSt; float gHas; vec3 gSoftN; float gGloss,gFoam,gBlood,gHole,gPlug;
const vec2 DS=vec2(17.2,33.);
float lq(vec3 p){ vec3 d=p-L0.xyz; float l=length(d); vec3 k=d/max(l,1e-5); float s=L2.w*40.;
  return l/L0.w*(1.+.075*sin(dot(k,vec3(1.3,1.1,.6))+s)+.05*sin(dot(k,vec3(-1.9,2.1,.8))+s*1.7)); }
float lesH(vec3 p){ if(gHas<.5) return 0.; float q=lq(p),r=L0.w; if(q>3.4) return 0.; float e=smoothstep(3.4,2.,q);
  float h=L1.z*exp(-q*q*.42)*e, live=max(L1.x,L1.y);
  h+=live*r*.11*exp(-pow((q-1.35)/.42,2.));
  h-=L1.y*r*1.0*(1.-smoothstep(.35,1.12,q));
  h+=L1.x*r*(.22*(1.-smoothstep(0.,.95,q))-.2*exp(-pow((q-.98)/.13,2.)));
  return h; }
float skinH(vec2 u,vec3 p,float pores,float wet,float foam){
  vec4 a=texture2D(uDetail,u*DS), b=texture2D(uDetail,u*DS*2.37+.31);
  float h=-a.r*.0125*pores-b.r*.004*pores-a.g*.0042*uAge-b.g*.0022;
  if(wet>.72) h+=texture2D(uDetail,u*DS*.8+.5).a*.03*smoothstep(.72,1.,wet)*(1.-smoothstep(.0,.3,foam));
  if(foam>.05) h+=(b.a*.05+a.a*.05+a.b*.1+texture2D(uDetail,u*DS*5.).a*.012)*smoothstep(.05,.6,foam);
  return h+lesH(p); }
vec3 bump(vec3 pos,vec3 n,float h,float hx,float hy,float fd){
  vec3 sx=dFdx(pos),sy=dFdy(pos),R1=cross(sy,n),R2=cross(n,sx); float det=dot(sx,R1)*fd;
  vec3 g=sign(det)*((hx-h)*R1+(hy-h)*R2); return normalize(abs(det)*n-g); }`;

const COLOR = `
  { vec2 c=vec2(vP.x/7.7,(vP.y-.4)/(vP.y>0.?9.2:30.)); if(dot(c,c)>1.) discard; }
  gSt=clamp(texture2D(uState,vU),0.,1.);
  gSt.b*=smoothstep(.0,.25,gSt.b);
  float idv=floor(texture2D(uId,vU).r*255.+.5); gHas=step(.5,idv);
  if(gHas>.5){ int i=int(idv)-1; L0=texelFetch(uLes,ivec2(i,0),0); L1=texelFetch(uLes,ivec2(i,1),0); L2=texelFetch(uLes,ivec2(i,2),0); }
  vec4 dt=texture2D(uDetail,vU*DS), dl=texture2D(uDetail,vU*DS*.17);
  vec3 base=diffuseColor.rgb; float lum=dot(base,vec3(.3,.6,.1));
  base*=mix(vec3(.90,.84,.80),vec3(1.08,1.07,1.06),dl.b);
  base=mix(base,base*vec3(1.05,.88,.84),smoothstep(.45,.75,texture2D(uDetail,vU*DS*.43).b)*.55);
  base*=1.-dt.r*.2*uPore; base*=1.-dt.g*.05;
  float red=gSt.r;
  base=mix(base,base*vec3(1.04,.56,.50),red*.62);
  for(int i=0;i<2;i++){ vec3 d=vP-uPress[i].xyz; float q=dot(d,d)/(uPress[i].w*uPress[i].w); float a=clamp(abs(uDepth[i])*3.,0.,1.);
    base=mix(base,mix(base,vec3(lum)*vec3(1.35,1.12,.88),.5),a*exp(-q*2.2)); base*=1.+a*vec3(.06,-.2,-.2)*exp(-pow(sqrt(q)-1.25,2.)*7.); }
  gGloss=0.; gHole=0.; gPlug=0.; gBlood=0.;
  if(gHas>.5){ float q=lq(vP);
    base=mix(base,base*vec3(1.03,.58,.5),L2.x*exp(-q*q*.28)*smoothstep(3.4,2.,q)*.8);
    base=mix(base,base*vec3(.72,.58,.46),L1.x*L1.w*.6*exp(-pow(max(q-.85,0.)/.42,2.)));
    float w=L2.z*(1.-smoothstep(.25,1.15,q)); base=mix(base,mix(min(base*2.,vec3(.82)),vec3(.93,.87,.70),clamp(lum*1.3,.18,1.)),w*.85);
    float n=texture2D(uDetail,vP.xy*9.+L2.w).g, core=1.-smoothstep(.72,1.04,q);
    vec3 pc=mix(vec3(.055,.04,.028),vec3(.24,.15,.07),clamp(smoothstep(.3,1.05,q)*.6+n*.25,0.,1.));
    pc=mix(vec3(.55,.40,.20),pc,L1.w); gPlug=core*L1.x; base=mix(base,pc,gPlug*.95); base=mix(base,mix(vec3(.62,.50,.30),base,.35)*(.55+lum*.6),L1.x*.5*smoothstep(.6,.88,q)*(1.-smoothstep(.92,1.15,q)));
    gHole=L1.y*(1.-smoothstep(.55,1.08,q)); base=mix(base,mix(vec3(.10,.018,.010),vec3(.30,.085,.05),smoothstep(0.,1.,q))*(.4+lum),gHole*.92);
    gBlood=L2.y*(1.-smoothstep(.6*L2.y,.95*L2.y+.25,q)); base=mix(base,vec3(.22,.004,.006),gBlood);
    gGloss=max(max(gBlood,gHole*.5),max(gPlug*.4,w*.55)); }
  gFoam=smoothstep(.06,.4,gSt.b+(dt.b-.5)*.22*step(.01,gSt.b));
  base=mix(base,vec3(.93,.94,.95)*(.86+.14*dt.a),gFoam*.95);
  { vec2 c=vec2(vP.x/7.7,(vP.y-.4)/(vP.y>0.?9.2:30.)); base*=mix(.5,1.,smoothstep(1.,.8,dot(c,c))); }
  float occ=mix(1.,vAo,.85); base*=mix(vec3(occ),pow(vec3(occ),vec3(.74,1.03,1.08)),.8);
  diffuseColor.rgb=base;`;

const NORMAL = `
  gSoftN=normal;
  { float fd=float(gl_FrontFacing)*2.-1.; float pr=uPore*(1.-gFoam); vec2 ux=dFdx(vU),uy=dFdy(vU); vec3 px=dFdx(vP),py=dFdy(vP);
    float h=skinH(vU,vP,pr,gSt.g,gSt.b),hx=skinH(vU+ux,vP+px,pr,gSt.g,gSt.b),hy=skinH(vU+uy,vP+py,pr,gSt.g,gSt.b);
    normal=bump(-vViewPosition,normal,h,hx,hy,fd); gSoftN=normalize(mix(gSoftN,normal,.55)); }`;

function skinMaterial(u, map) {
  const m = new T.MeshPhysicalMaterial({ map, roughness: .5, clearcoat: .3, clearcoatRoughness: .3, specularIntensity: .75, envMapIntensity: .75 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT)
      .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\n vec3 pOff=vec3(0.); vP=position; vAo=ao; vU=uv; press(position,objectNormal,pOff);')
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n transformed+=pOff+objectNormal*smoothstep(.1,.8,texture2D(uState,uv).b)*.07;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FRAG)
      .replace('#include <map_fragment>', '#include <map_fragment>' + COLOR)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=.56+.1*dt.g-.12*gSt.a; roughnessFactor=mix(roughnessFactor,.34,gSt.g*.6); roughnessFactor=mix(roughnessFactor,.8,gFoam); roughnessFactor=mix(roughnessFactor,.42,gPlug); roughnessFactor=mix(roughnessFactor,.12,gGloss);`)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal=normalize(mix(clearcoatNormal,normal,.75));')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat=clamp(.10+gSt.a*.34+gSt.g*.6+gGloss,0.,1.)*(1.-gFoam)*vAo; material.clearcoatRoughness=clamp(mix(.42,.14,max(gSt.g,gGloss)),.05,1.);`)
      // cheap subsurface scattering: light wraps further in red than in blue
      .replace('#include <lights_physical_pars_fragment>', T.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
        `{ vec3 w=vec3(.30,.12,.065); float nl=dot(gSoftN,directLight.direction); vec3 sss=max(vec3(0.),(vec3(nl)+w)/(1.+w)); sss=pow(sss,1.+w);
           reflectedLight.directDiffuse += sss*directLight.color*BRDF_Lambert( material.diffuseColor ); }`));
  };
  return m;
}

/* ------------------------------ skin state map --------------------------- */
// R redness  G wet  B foam  A oil. Painted in UV space from 3D brush positions.
class SkinState {
  constructor(renderer, geo) {
    this.r = renderer; const o = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    this.a = new T.WebGLRenderTarget(512, 1024, o); this.b = this.a.clone();
    this.pos = new T.WebGLRenderTarget(512, 1024, { ...o, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.id = new T.WebGLRenderTarget(1024, 2048, { depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new T.Scene();
    this.mesh = new T.Mesh(geo); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad);
    this.N = 6; this.brushes = [];
    this.paintM = new T.ShaderMaterial({
      uniforms: { uPrev: { value: null }, uPos: { value: this.pos.texture }, uB: { value: Array.from({ length: 6 }, () => new T.Vector4) }, uD: { value: Array.from({ length: 6 }, () => new T.Vector4) }, uDecay: { value: new T.Vector4 }, uInit: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u; uniform sampler2D uPrev,uPos; uniform vec4 uB[6],uD[6],uDecay; uniform float uInit;
        void main(){ vec4 p=texture2D(uPos,u); vec4 s=texture2D(uPrev,u);
          if(uInit>.5){ s=vec4(0.,0.,0.,p.a>.5?clamp(.62-abs(p.x)*.06,.15,.6):0.); }
          s=max(s-uDecay,0.);
          for(int i=0;i<6;i++){ float r=uB[i].w; if(r<=0.) continue; float d=distance(p.xyz,uB[i].xyz)/r; s+=uD[i]*(1.-smoothstep(.45,1.,d)); }
          gl_FragColor=clamp(s,0.,1.); }`, depthTest: false, depthWrite: false
    });
    this.bakePos();
  }
  run(target, scene, clear) { const r = this.r, old = r.getRenderTarget(); r.setRenderTarget(target); if (clear) { r.setClearColor(0, 0); r.clear(); } r.autoClear = false; r.render(scene, this.cam); r.autoClear = true; r.setRenderTarget(old); }
  bakePos() {
    const m = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, uniforms: { o: { value: new T.Vector2 } }, vertexShader: 'varying vec3 p; uniform vec2 o; void main(){p=position; gl_Position=vec4(uv*2.-1.+o,0.,1.);}', fragmentShader: 'varying vec3 p; void main(){gl_FragColor=vec4(p,1.);}' });
    this.mesh.material = m; let first = true;
    for (const [x, y] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1], [0, 0]]) { m.uniforms.o.value.set(x / 256, y / 512); this.run(this.pos, this.scene, first); first = false; }
  }
  bakeIds(lesions) {
    const P = Array.from({ length: MAX }, (_, i) => lesions[i] ? new T.Vector4(...lesions[i].p.toArray(), lesions[i].r) : new T.Vector4(0, 0, 0, 0));
    this.mesh.material.dispose();
    this.mesh.material = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, uniforms: { L: { value: P } }, vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=vec4(uv*2.-1.,0.,1.);}',
      fragmentShader: `varying vec3 p; uniform vec4 L[${MAX}]; void main(){ float b=4.2; int k=-1; for(int i=0;i<${MAX};i++){ if(L[i].w<=0.) continue; float d=distance(p,L[i].xyz)/L[i].w; if(d<b){b=d;k=i;} } gl_FragColor=vec4(float(k+1)/255.,0.,0.,1.); }` });
    this.run(this.id, this.scene, true);
  }
  brush(p, r, d) { this.brushes.push([p.clone(), r, d]); }
  step(dt, init = false) {
    this.acc = (this.acc || 0) + dt;
    const decay = init ? 0 : this.acc >= .1 ? this.acc : 0;
    if (!init && !decay && !this.brushes.length) return this.a.texture;
    if (decay) this.acc = 0; dt = decay;
    const u = this.paintM.uniforms; this.quad.material = this.paintM;
    do {
      const set = this.brushes.splice(0, 6);
      for (let i = 0; i < 6; i++) { const b = set[i]; if (b) { u.uB.value[i].set(b[0].x, b[0].y, b[0].z, b[1]); u.uD.value[i].set(...b[2]); } else u.uB.value[i].w = 0; }
      u.uDecay.value.set(.006 * dt, .03 * dt, .02 * dt, 0);
      u.uInit.value = init ? 1 : 0; init = false; u.uPrev.value = this.a.texture;
      this.run(this.b, this.qs); [this.a, this.b] = [this.b, this.a]; dt = 0;
    } while (this.brushes.length);
    return this.a.texture;
  }
  restore(lesions) { this.bakePos(); this.bakeIds(lesions); this.step(0, true); } // after a lost GPU context
  dispose() { for (const t of [this.a, this.b, this.pos, this.id]) t.dispose(); this.paintM.dispose(); this.mesh.material.dispose(); this.quad.geometry.dispose(); }
}

/* ------------------------------ the head --------------------------------- */
export async function loadHead(renderer, id, client) {
  shared ??= Promise.all([pack('head'), tex('assets/lash.png'), tex('assets/eye.jpg')]).then(([d, lash, eye]) => ({ d, lash, eye, detail: detailTexture() })).catch(e => { shared = null; throw e; });
  const [s, c, map, brow] = await Promise.all([shared, pack(id), tex(`assets/${id}.jpg`), tex(`assets/${id}-brow.png`)]);
  const group = new T.Group, pos = cm(c.position), index = visible(s.d.index, pos), uv = s.uv ??= unit(s.d.uv);
  if (!s.weld) { const m = new Map; s.weld = new Uint32Array(pos.length / 3); for (let i = 0; i < s.weld.length; i++) { const k = c.position[i * 3] + ',' + c.position[i * 3 + 1] + ',' + c.position[i * 3 + 2]; m.has(k) || m.set(k, i); s.weld[i] = m.get(k); } }
  const surf = new Surface(pos, index), geo = new T.BufferGeometry, nor = normals(pos, index, s.weld);
  geo.setIndex(new T.BufferAttribute(index, 1)); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
  const morph = [], mn = [], names = ['wince', 'smile', 'open'];
  for (const k of names) { const d = cm(s.d[k]), q = d.map((v, i) => v + pos[i]), n = normals(q, index, s.weld); for (let i = 0; i < n.length; i++) n[i] -= nor[i]; morph.push(new T.BufferAttribute(d, 3)); mn.push(new T.BufferAttribute(n, 3)); }
  geo.morphTargetsRelative = true; geo.morphAttributes = { position: morph, normal: mn };
  // soft occlusion from the height map: sockets, nostril wings, lip line
  const ao = new Float32Array(pos.length / 3);
  for (let i = 0; i < ao.length; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let o = 0;
    for (let a = 0; a < 8; a++) { let m = 0; const dx = Math.cos(a * .785 + .3), dy = Math.sin(a * .785 + .3); for (const r of [.25, .6, 1.2, 2.2]) m = Math.max(m, (surf.h(x + dx * r, y + dy * r) - z - .02) / r * (1.15 - r * .2)); o += Math.min(1, m * .75); }
    ao[i] = Math.max(.12, 1 - o / 8 * 1.15);
  }
  geo.setAttribute('ao', new T.BufferAttribute(ao, 1));
  const lesTex = new T.DataTexture(new Float32Array(MAX * 3 * 4), MAX, 3, T.RGBAFormat, T.FloatType);
  const state = new SkinState(renderer, geo);
  const u = {
    uState: { value: null }, uDetail: { value: s.detail }, uId: { value: state.id.texture }, uLes: { value: lesTex }, uTime: { value: 0 },
    uPress: { value: [new T.Vector4(0, 0, 99, 1), new T.Vector4(0, 0, 99, 1)] }, uDepth: { value: [0, 0] }, uAge: { value: client.age }, uPore: { value: client.pore }, uLip: { value: new T.Vector3 }
  };
  const mesh = new T.Mesh(geo, skinMaterial(u, map)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
  const parts = [mesh];
  const part = (nm, idx, puv, mat) => {
    const g = new T.BufferGeometry; g.setIndex(new T.BufferAttribute(idx, 1)); g.setAttribute('position', new T.BufferAttribute(cm(c[nm]), 3)); g.setAttribute('uv', new T.BufferAttribute(unit(puv), 2));
    g.computeVertexNormals(); g.morphTargetsRelative = true; g.morphAttributes.position = ['Wince', 'Smile', 'Open'].map(k => new T.BufferAttribute(cm(c[nm + k]), 3));
    const m = new T.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; group.add(m); parts.push(m); return m;
  };
  const hair = (t, col) => new T.MeshStandardMaterial({ map: t, color: col, transparent: true, side: T.DoubleSide, roughness: .7, depthWrite: false, envMapIntensity: .4, polygonOffset: true, polygonOffsetFactor: -2 });
  const br = part('brow', c.browIndex, c.browUv, hair(brow, client.brow)); br.renderOrder = 1;
  const la = part('lash', s.d.lashIndex, s.d.lashUv, hair(s.lash, 0x1a1210)); la.renderOrder = 2; la.material.opacity = client.lash ?? .55;
  const ey = part('eye', s.d.eyeIndex, s.d.eyeUv, new T.MeshPhysicalMaterial({ map: s.eye, roughness: .25, clearcoat: 1, clearcoatRoughness: .04 }));
  // landmarks, read off the shared UV layout
  const mark = (px, py) => { const U = (px - 1313) / 722, V = 1 - (py - 373) / 1370; let b = 9, k = 0; for (let i = 0; i < uv.length; i += 2) { const d = (uv[i] - U) ** 2 + (uv[i + 1] - V) ** 2; if (d < b) { b = d; k = i / 2; } } return new T.Vector3().fromArray(pos, k * 3); };
  const marks = { eyeA: mark(1711, 981), eyeB: mark(1711, 1131), mouth: mark(1862, 1060) };
  let tip = new T.Vector3(0, 0, -9); for (let y = marks.mouth.y; y < marks.eyeA.y; y += .05) for (let x = -1; x < 1; x += .1) if (surf.h(x, y) > tip.z) tip.set(x, y, surf.h(x, y));
  marks.tip = tip;
  return {
    group, mesh, geo, surf, state, u, lesTex, marks, parts, detail: s.detail,
    morph(i, v) { for (const p of parts) p.morphTargetInfluences[i] = v; ey.visible = parts[0].morphTargetInfluences[2] > .02; },
    dispose() { state.dispose(); map.dispose(); brow.dispose(); lesTex.dispose(); geo.dispose(); for (const p of parts) { p.geometry.dispose(); p.material.dispose(); } }
  };
}
