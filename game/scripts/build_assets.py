"""Builds the head models and skin textures the game loads.

Source: the CC0 MakeHuman data in the npm package `ara3d-data`.
  npm pack ara3d-data@1.4.0 && tar xzf ara3d-data-1.4.0.tgz
  pip install numpy pillow
  python3 build_assets.py <path to package/assets> <output folder>
"""
import base64, gzip, json, struct, sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
TYPES = {'Uint8Array': 'u1', 'Int8Array': 'i1', 'Uint16Array': '<u2', 'Int16Array': '<i2',
         'Uint32Array': '<u4', 'Int32Array': '<i4', 'Float32Array': '<f4'}

# id, ethnicity, sex, share of "old" (0 young, 1 old), skin, brows, face tweaks
CLIENTS = [
    ('leo', 'caucasian', 'male', .15, 'young_caucasian_male', 'eyebrow001', {'head/head-rectangular': .5, 'nose/nose-scale-horiz-incr': .25}),
    ('amara', 'african', 'female', .05, 'young_african_female', 'eyebrow006', {'head/head-oval': .6}),
    ('kenji', 'asian', 'male', .55, 'middleage_asian_male', 'eyebrow002', {'head/head-square': .4, 'head/head-fat-incr': .2}),
    ('sofia', 'caucasian', 'female', .1, 'young_caucasian_female2', 'eyebrow005', {'head/head-oval': .5}),
    ('marcus', 'african', 'male', .4, 'middleage_african_male', 'eyebrow003', {'head/head-square': .5}),
    ('walter', 'caucasian', 'male', 1., 'old_caucasian_male', 'eyebrow004', {'head/head-rectangular': .4, 'nose/nose-scale-horiz-incr': .5, 'nose/nose-volume-incr': .4}),
]


def load(name):
    b = gzip.decompress(open(SRC + name, 'rb').read())
    n = struct.unpack_from('<I', b, 4)[0]
    m = json.loads(b[8:8 + n])
    return m['meta'], {a['name']: np.frombuffer(b, TYPES[a['type']], a['length'], 8 + n + a['offset']) for a in m['arrays']}


base_meta, base = load('base.pack')
index = json.load(open(SRC + 'web/index.json'))['targets']
BASE = base['positions'].reshape(-1, 3).astype('f8')
_packs = {}


def target(name):
    """Offset of every base vertex for one MakeHuman target."""
    f = index.get(name)
    f = 'web/targets/' + (f or 'expression-units.pack')
    if f not in _packs:
        _packs[f] = load(f)
    m, a = _packs[f]
    if name not in m['targets']:
        raise KeyError(name)
    s, n, scale = m['targets'][name]
    out = np.zeros_like(BASE)
    idx = np.cumsum(a['idx'][s:s + n].astype('i8'))
    for i, c in enumerate('xyz'):
        raw = a[c + 'lo'][s:s + n].astype('i8') | a[c + 'hi'][s:s + n].astype('i8') << 8
        out[idx, i] = np.cumsum(raw).astype('i2') * scale
    return out


def units(**w):
    return sum(target('expression/units/caucasian/' + k.replace('_', '-')) * v for k, v in w.items())


def fit(proxy, pos):
    m, a = proxy
    r, w, o = a['refs'].reshape(-1, 3), a['weights'].reshape(-1, 3), a['offsets'].reshape(-1, 3)
    sc = np.array([abs(pos[s[0], i] - pos[s[1], i]) / s[2] if s else 1 for i, s in enumerate(m['scale'])])
    return (pos[r] * w[..., None]).sum(1) + o * sc


def polys(a):
    f, u, i, out = a['faceVerts'], a['faceUVs'], 0, []
    sizes = a['faceSizes'].tolist() if 'faceSizes' in a else [4] * (len(f) // 4)
    for n in sizes:
        out.append((f[i:i + n], u[i:i + n]))
        i += n
    return out


def catmull(P, Q, T, F):
    """One Catmull-Clark step. P: verts x channels, Q: quads, T: uvs, F: uv quads."""
    n, m, t = len(P), len(Q), len(T)
    fp = P[Q].mean(1)
    e = np.sort(np.stack([Q, np.roll(Q, -1, 1)], 2).reshape(-1, 2), 1)
    E, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    fsum = np.zeros((len(E), P.shape[1]))
    np.add.at(fsum, inv, np.repeat(fp, 4, 0))
    mid = P[E].mean(1)
    inner = cnt == 2
    ep = np.where(inner[:, None], (mid * 2 + fsum) / 4, mid)
    val = np.zeros(n); np.add.at(val, Q.reshape(-1), 1)
    fa = np.zeros_like(P); np.add.at(fa, Q.reshape(-1), np.repeat(fp, 4, 0))
    ec = np.zeros(n); ea = np.zeros_like(P); bd = np.zeros(n); ba = np.zeros_like(P)
    for k in 0, 1:
        np.add.at(ec, E[:, k], 1); np.add.at(ea, E[:, k], mid)
        np.add.at(bd, E[~inner, k], 1); np.add.at(ba, E[~inner, k], mid[~inner])
    v = np.maximum(val, 1)[:, None]
    vp = (fa / v + 2 * ea / np.maximum(ec, 1)[:, None] + (v - 3) * P) / v
    b = bd > 0
    vp[b] = np.where((bd[b] == 2)[:, None], P[b] / 2 + ba[b] / np.maximum(bd[b], 1)[:, None] / 2, P[b])
    P2 = np.concatenate([vp, fp, ep])
    ei = inv.reshape(-1, 4) + n + m
    fi = np.arange(m) + n
    Q2 = np.stack([Q, ei, np.repeat(fi[:, None], 4, 1), np.roll(ei, 1, 1)], 2).reshape(-1, 4)
    ue = np.sort(np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2), 1)
    UE, ui = np.unique(ue, axis=0, return_inverse=True)
    T2 = np.concatenate([T, T[F].mean(1), T[UE].mean(1)])
    ui = ui.reshape(-1, 4) + t + m
    F2 = np.stack([F, ui, np.repeat((np.arange(m) + t)[:, None], 4, 1), np.roll(ui, 1, 1)], 2).reshape(-1, 4)
    return P2, Q2, T2, F2


# ---------- shapes ----------
CLOSE = units(eye_left_closure=1, eye_right_closure=1)
WINCE = units(eye_left_slit=.35, eye_right_slit=.35, eyebrows_left_down=.9, eyebrows_right_down=.9, nose_compression=.8, mouth_compression=.35)
SMILE = units(mouth_corner_puller=.55)
shapes = []
for cid, eth, sex, old, skin, brow, tweaks in CLIENTS:
    p = BASE.copy()
    for age, w in ('young', 1 - old), ('old', old):
        p += w * target(f'macrodetails/{eth}-{sex}-{age}')
        p += w * target(f'macrodetails/universal-{sex}-{age}-averagemuscle-averageweight')
    for k, w in tweaks.items():
        p += w * target(k)
    shapes.append(p + CLOSE)

# ---------- pick the front of the head ----------
faces = [(v, u) for v, u in polys(base) if v.max() < 13380]
V = np.array([f[0] for f in faces]).astype('i8'); U = np.array([f[1] for f in faces]).astype('i8')
uv = base['uvs'].reshape(-1, 2).astype('f8')
c = BASE[V].mean(1)
cu = uv[U].mean(1)
top = BASE[:13380, 1].max()
keep = (c[:, 1] > top - 3.4) & (np.abs(c[:, 0]) < 1.6) & (c[:, 2] > -.35) & (cu[:, 0] > .62) & (cu[:, 1] > .145)
print('faces', keep.sum(), 'uv', cu[keep].min(0), cu[keep].max(0), 'y', BASE[:13380, 1].min(), top)
V, U = V[keep], U[keep]
ids, V = np.unique(V, return_inverse=True); V = V.reshape(-1, 4)
uds, U = np.unique(U, return_inverse=True); U = U.reshape(-1, 4)
T = uv[uds]
lo, hi = T.min(0), T.max(0)
P = np.concatenate([s[ids] for s in shapes] + [d[ids] for d in (WINCE, SMILE, -CLOSE)], 1)
Q, F = V, U
for _ in range(2):
    P, Q, T, F = catmull(P, Q, T, F)
pair, idx = np.unique(np.stack([Q.reshape(-1), F.reshape(-1)], 1), axis=0, return_inverse=True)
idx = idx.reshape(-1, 4)
P, T = P[pair[:, 0]], (T[pair[:, 1]] - lo) / (hi - lo)
tri = np.concatenate([idx[:, [0, 1, 2]], idx[:, [0, 2, 3]]])
print('verts', len(P), 'tris', len(tri))
assert len(P) < 65536


class Pack:
    def __init__(s): s.b, s.h = b'', {}

    def add(s, name, arr, t, scale=1):
        a = np.round(np.asarray(arr, 'f8').reshape(-1) * scale).astype(t)
        s.h[name] = [t.strip('<'), len(s.b), a.size]
        s.b += a.tobytes(); s.b += b'\0' * (-len(s.b) % 4)

    def sparse(s, name, arr, scale):
        # store only the vertices that move: an index list plus their offsets
        q = np.round(np.asarray(arr, 'f8') * scale).astype('<i2')
        moved = np.nonzero(np.abs(q).max(1) > 0)[0]
        s.add(name + 'Idx', moved, '<u2'); s.add(name, q[moved], '<i2')

    def write(s, f, **extra):
        # a JS module holding base64: the host serves .js to every visitor, unlike .bin
        j = json.dumps({'arrays': s.h, **extra}).encode(); j += b' ' * (-len(j) % 4)
        raw = struct.pack('<I', len(j)) + j + s.b
        open(OUT + f, 'w').write('export default "' + base64.b64encode(raw).decode() + '";\n')
        print(f, len(raw))


lash = load('proxies/eyelashes_eyelashes02.pack')
ball = load('proxies/eyes_low-poly.pack')


def proxy_mesh(p):
    a = p[1]; m = {}; out = []
    for v, u in polys(a):
        t = [m.setdefault((int(x), int(y)), len(m)) for x, y in zip(v, u)]
        for k in range(1, len(t) - 1): out += [t[0], t[k], t[k + 1]]
    ks = np.array(list(m))
    return ks[:, 0], a['uvs'].reshape(-1, 2)[ks[:, 1]], out


front = np.abs(BASE[ids][:, 0]) < .1


def center(s):   # origin sits 4.5 cm behind the tip of the nose
    q = s[ids][front]
    return q[q[:, 2].argmax()] * [0, 1, 1] - [0, 0, .45]


CM, QS = 10, 1000                                           # work in cm, store 1/1000 cm (int16)
common = Pack()
common.add('index', tri, '<u2')
common.add('uv', T, '<u2', 65535)
n = len(CLIENTS)
for k, name in enumerate(('wince', 'smile', 'open')):
    common.sparse(name, P[:, (n + k) * 3:(n + k) * 3 + 3], CM * QS)
lv, lu, li = proxy_mesh(lash); bv, bu, bi = proxy_mesh(ball)
common.add('lashIndex', li, '<u2'); common.add('lashUv', np.clip(lu, 0, 1), '<u2', 65535)
common.add('eyeIndex', bi, '<u2'); common.add('eyeUv', np.clip(bu, 0, 1), '<u2', 65535)
common.write('head.js')

for k, (cid, eth, sex, old, skin, brow, _) in enumerate(CLIENTS):
    s = shapes[k]; pk = Pack(); CENTER = center(s)
    pk.add('position', P[:, k * 3:k * 3 + 3] - CENTER, '<i2', CM * QS)
    br = load(f'proxies/eyebrows_{brow}.pack'); wv, wu, wi = proxy_mesh(br)
    pk.add('browIndex', wi, '<u2'); pk.add('browUv', np.clip(wu, 0, 1), '<u2', 65535)
    for nm, px, vs in ('brow', br, wv), ('lash', lash, lv), ('eye', ball, bv):
        f0 = fit(px, s)
        pk.add(nm, f0[vs] - CENTER, '<i2', CM * QS)
        for mn, d in ('Wince', WINCE), ('Smile', SMILE), ('Open', -CLOSE):
            pk.add(nm + mn, (fit(px, s + d) - f0)[vs], '<i2', CM * QS)
    pk.write(cid + '.js')
    im = Image.open(f'{SRC}textures/skin_{skin}.jpg').convert('RGB')
    W, H = im.size
    box = (lo[0] * W, (1 - hi[1]) * H, hi[0] * W, (1 - lo[1]) * H)
    print(cid, 'crop', [round(b) for b in box])
    im.resize((1024, 1024), Image.LANCZOS, box=box).save(OUT + cid + '.jpg', quality=90)
    b = Image.open(f'{SRC}textures/eyebrows_{brow}.png').convert('RGBA'); b.thumbnail((512, 512)); b.save(OUT + cid + '-brow.png')
l = Image.open(SRC + 'textures/eyelashes_eyelashes02.png').convert('RGBA'); l.thumbnail((512, 512)); l.save(OUT + 'lash.png')
e = Image.open(SRC + 'textures/eyes_brown.png').convert('RGB'); e.thumbnail((512, 512)); e.save(OUT + 'eye.jpg', quality=88)
