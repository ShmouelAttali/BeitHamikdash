"""Build the golden garments of the Kohen Gadol (public/models/bigdei-zahav.glb) in Blender 5.x:

  blender -b --factory-startup --python scripts/bigdei_kehuna.py -- BODY.json OUT_DIR
  node scripts/pack-metal.mjs OUT_DIR/bigdei-zahav-raw.glb public/models/bigdei-zahav.glb

They are cut to one man, the kohen-elder, standing (1 unit = 1 amah; forward, up, to his right). BODY.json
is that body as the game stands it, saved with scripts/kohen-body.js. Every point carries
the bones it moves with (_JOINTS / 255, _WEIGHTS), copied from the body beneath it.

By the Rambam, Klei HaMikdash 9:
 - me'il: all tekhelet, no sleeves, two wings joined only at the neck (9:3); on the hem 72 golden bells
   with their clappers, 36 to a wing, between pomegranates of tekhelet, argaman and shani that have not
   opened their mouths (9:4);
 - ephod: behind him, as wide as his back, from the arms to the feet; its cheshev tied on his heart under
   the choshen; two shoulder pieces, each with a square shoham in gold, 25 letters on each (9:9);
 - choshen: a zeret by a zeret (half an amah), four rows of square stones set in gold, the names in order
   of birth, the Avot above Reuven and "Shivtei Kah" under Binyamin (9:6-7); golden ropes from its upper
   rings to the shoulders, cords of tekhelet from the lower ones, under his arms (9:8-11);
 - tzitz: two fingers wide, from ear to ear, "Kodesh" below and "LaShem" above, letters standing out, a
   cord of tekhelet tied at the nape (9:1-2).
The stones' colours: Bamidbar Rabbah 2:7. ASSUMPTIONS: the pattern of the weave, the shape of the settings,
the first stone at his left (so that the rows read from the right), the knot of the cheshev.
"""
import bpy, sys, os, json
import numpy as np
from math import pi, tau
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from metalwork import almond, lathe, smooth

args = sys.argv[sys.argv.index('--') + 1:]
body, OUT = json.load(open(args[0])), args[1]
rng = np.random.default_rng(12)
BP = np.array(body['P']).reshape(-1, 3); BF = np.array(body['I']).reshape(-1, 3)
BJ = np.array(body['J']).reshape(-1, 4); BW = np.array(body['W']).reshape(-1, 4)
BW = BW / BW.sum(1, keepdims=True)
bone = body['bones'].index
def on(names): return (BW * np.isin(BJ, [i for i, b in enumerate(body['bones']) if any(n in b for n in names)])).sum(1)
arm, head = on(['LeftArm', 'RightArm', 'ForeArm', 'Hand']), on(['Head', 'head', 'neck'])

def bvh(P, F): return BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in f) for f in F])
def ray(tree, o, d):
    hit = tree.ray_cast(Vector(o), Vector(d))
    return None if hit[0] is None else np.array(hit[0])

# ---------- the body's outline: a radius for each direction and height ----------
NT, CX, SH = 240, -.03, 2.1  # above SH the rays turn upward from one middle point, over the shoulders to the neck
H = np.r_[np.linspace(.14, SH, 80)]
PHI = np.linspace(0, 1.25, 46)[1:]
TH = np.arange(NT) / NT * tau
keep = (arm[BF].max(1) < .55) & (head[BF].max(1) < .35)
tb = bvh(BP, BF[keep])
shoulders = bvh(BP, BF[(arm[BF].max(1) < .97) & (head[BF].max(1) < .35)])  # with the head of the sleeve
def frame(th, t):
    """Middle and direction of the ray: t is the height up to SH, past it SH + the angle upward."""
    up = np.maximum(t - SH, 0)
    c = np.stack([np.full_like(up, CX), np.minimum(t, SH), np.zeros_like(up)], -1)
    d = np.stack([np.cos(th) * np.cos(up), np.sin(up), -np.sin(th) * np.cos(up)], -1)
    return c, d
T = np.r_[H, SH + PHI]
R = np.full((len(T), NT), np.nan)
for i, t in enumerate(T):
    for j, th in enumerate(TH):
        c, d = frame(np.array(th), np.array(t))
        p = ray(shoulders if t > 2.2 else tb, c + d * 1.2, -d)
        if p is not None:
            r = float((p - c) @ d)
            if r > .12: R[i, j] = r
def fill(R):
    ok = np.isfinite(R); F = np.where(ok, R, 0); W = ok.astype(float)
    a, w = F, W
    for _ in range(60):
        a, w = blur(a, 2, 2), blur(w, 2, 2)
        new = (~ok) & (w > 1e-3)
        F = np.where(new, a / np.maximum(w, 1e-9), F); W = np.where(new, 1., W); ok = ok | new
        a, w = F * W, W
    return F
def blur(A, st, sh):
    k = lambda s: np.exp(-.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2)
    if st:
        q = k(st); q /= q.sum(); n = len(q) // 2
        A = sum(w * np.roll(A, i - n, 1) for i, w in enumerate(q))
    if sh:
        q = k(sh); q /= q.sum(); n = len(q) // 2
        E = np.pad(A, ((n, n), (0, 0)), 'edge')
        A = sum(w * E[i:i + len(A)] for i, w in enumerate(q))
    return A
R[T < .3] = R[np.argmax(T >= .3)]  # the body's own robe turns in at its hem
R = fill(R); raw = R.copy()
M = np.max([np.roll(R, k, 1) for k in range(-7, 8)], 0)
low = (T < 1.95)[:, None]
R = blur(np.where(low, M, np.maximum(R, blur(R, 3, 1))), 4, 2)
for _ in range(3): R = blur(np.maximum(R, raw + .004), 2, 1)
R = np.maximum(R, raw)

def lerp2(th, t):
    a = (th / tau * NT) % NT; j = np.floor(a).astype(int); f = a - j
    b = np.clip(np.interp(t, T, np.arange(len(T))), 0, len(T) - 1.0001); i = b.astype(int); g = b - i
    q = lambda i, j: R[i, j % NT]
    return (q(i, j) * (1 - f) + q(i, j + 1) * f) * (1 - g) + (q(i + 1, j) * (1 - f) + q(i + 1, j + 1) * f) * g
BELT = 1.765
def folds(th, t):
    """Hanging folds: none at the belt, deeper toward the hem; soft fullness above the belt."""
    d = np.clip((BELT - .06 - t) / 1.5, 0, 1)
    f = (.55 * np.cos(th * 17 + 1.3 * np.sin(th * 3)) + .35 * np.cos(th * 29 + 2 * np.sin(th * 2 + 1)) + .3 * np.cos(th * 9 + .7))
    up = np.exp(-((t - BELT - .11) / .07) ** 2)
    return d ** .8 * .021 * (f + .9) + .05 * d ** 1.6 + up * (.01 + .006 * np.cos(th * 23 + np.sin(th * 5)))
def cloth(th, t, off):
    th, t = np.broadcast_arrays(np.asarray(th, float), np.asarray(t, float))
    c, d = frame(th, t)
    return c + d * (lerp2(th, t) + folds(th, t) + np.clip((t - 2.5) / .4, 0, 1) * .014
                    + np.asarray(off) * (1 + .7 * np.clip((1.4 - t) / 1.1, 0, 1)))[..., None]  # the layers further apart low down, where a step stretches them

# ---------- pieces ----------
parts = []  # (verts, faces, uv, material, tint, rigid weights or None)
WHITE = (1, 1, 1)
TEKHELET = (.03, .125, .36)  # linear, like the other dyes below
def add(P, F, U, m, tint=None, rigid=None, face='volume'):
    """`face`: which way is out: 'volume' for a closed piece, 'axis' away from his middle, or away from a point."""
    P, F = np.asarray(P, float).reshape(-1, 3), np.asarray(F)
    q = P[F]; n = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]); mid = q.mean(1)
    if isinstance(face, str) and face == 'axis': o = mid - np.stack([np.full(len(mid), CX), np.minimum(mid[:, 1], SH), np.zeros(len(mid))], 1)
    else: o = mid - (P.mean(0) if isinstance(face, str) else face)
    if (n * o).sum() < 0: F = F[:, ::-1]
    parts.append((P, F, np.asarray(U).reshape(-1, 2), m, tint or (TEKHELET if m == WOOL else WHITE), rigid))
def quads(n, m, wrap=False):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if wrap else m - 1), indexing='ij'); i, j = i.ravel(), j.ravel(); k = (j + 1) % m
    return np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], 1)
def sheet(P, m, scale, tint=None, rigid=None, uv=None, face='axis'):
    """A grid of points as cloth, `scale` amot to one tile of its pattern."""
    P = np.asarray(P)
    if uv is None:
        u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0))]
        v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]
        u = u - u[-1] / 2
        uv = np.stack(np.meshgrid(u / scale, v / scale), -1)
    add(P, quads(*P.shape[:2]), uv, m, tint, rigid, face)
def panel(th0, th1, ts, n, off, m, scale, rim=.012, trim=0, uvh=None):
    """Cloth between two edges th0(t)..th1(t), its rims turned in so that it has thickness."""
    ts = np.asarray(ts); k = np.linspace(0, 1, n)
    a, b = th0(ts)[:, None], th1(ts)[:, None]
    th = a + (b - a) * k
    P = cloth(th, ts[:, None], off)
    inn = cloth(th, ts[:, None], off - rim)
    P = np.vstack([inn[:1], P, inn[-1:]]); side0 = np.vstack([inn[:1, 0], inn[:, 0], inn[-1:, 0]]); side1 = np.vstack([inn[:1, -1], inn[:, -1], inn[-1:, -1]])
    P = np.concatenate([side0[:, None], P, side1[:, None]], 1)
    sheet(P, m, scale)
    return th
def turned(f, nth, ns, m, at, rot=None, tint=None, rigid=None):
    """A lathe piece standing at a point, turned by a matrix."""
    th, s = np.meshgrid(np.arange(nth) / nth * tau, np.linspace(0, 1, ns))
    P = f(th, s)[..., [0, 2, 1]]  # its axis up
    if rot is not None: P = P @ rot.T
    F = quads(ns, nth, True)
    add(P + at, F, np.stack([th / tau, s], -1), m, tint, rigid)
def tube(path, r, m, sides=8, tint=None, rigid=None, twist=0., scale=.06):
    p = np.asarray(path, float); n = len(p)
    tg = np.gradient(p, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True)
    up = np.array([0, 1, 0.]) if abs(tg[:, 1]).mean() < .7 else np.array([1., 0, 0])
    a = np.cross(tg, up); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, tg)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    th = np.arange(sides + 1) / sides * tau
    rr = r * (1 + (.3 * np.cos(2 * (th[None] - L[:, None] * twist)) if twist else 0)) * np.ones((n, sides + 1))
    P = p[:, None] + rr[..., None] * (np.cos(th)[None, :, None] * a[:, None] + np.sin(th)[None, :, None] * b[:, None])
    sheet(P, m, scale, tint, rigid, face='volume', uv=np.stack(np.meshgrid(th / tau, L / scale), -1))
def torus(at, normal, r, w, m, rigid=None):
    n = np.asarray(normal, float); n /= np.linalg.norm(n); a = np.cross(n, [.3, 1, .2]); a /= np.linalg.norm(a); b = np.cross(n, a)
    t = np.linspace(0, tau, 17)[:, None]
    tube(np.asarray(at) + r * (np.cos(t) * a + np.sin(t) * b), w, m, 6, rigid=rigid)
def dense(pts, n):
    d, p = 0, np.asarray(pts, float)
    for _ in range(4):
        q, r = p[:-1], p[1:]
        p = np.vstack([p[:1], np.stack([q * .75 + r * .25, q * .25 + r * .75], 1).reshape(-1, 3), p[-1:]])
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, L[-1], n), L, p[:, k]) for k in range(3)], 1)
def nearest(P, noarm, k=10):
    """How much each bone moves the body near each point."""
    use = np.where((head < .5) & ((arm < .3) if noarm else True))[0]; W = np.zeros((len(P), len(body['bones'])))
    for i, p in enumerate(P):
        d = ((BP[use] - p) ** 2).sum(1); near = np.argpartition(d, k)[:k]; w = 1 / (np.sqrt(d[near]) + .01)
        np.add.at(W[i], BJ[use[near]], BW[use[near]] * w[:, None])
    return W / W.sum(1, keepdims=True)
# one field of weights for all the layers, so that they move together and none comes through another;
# softened round the skirt, where one leg's side meets the other's
FT, FA = np.r_[np.linspace(.14, 2.1, 36), SH + np.linspace(.06, 1.1, 14)], np.arange(90) / 90 * tau
FIELD = np.stack([nearest(cloth(FA, np.full(90, t), 0), t < 2.12) for t in FT])
def soft(sigma):
    d = np.abs((np.arange(90)[:, None] - np.arange(90) + 45) % 90 - 45) * 4 / sigma
    K = np.exp(-.5 * d * d); return np.einsum('ab,tbn->tan', K / K.sum(1, keepdims=True), FIELD)
q = np.clip((BELT + .1 - FT) / .5, 0, 1)[:, None, None]
FIELD = soft(5) * (1 - q) + soft(20) * q
def weights_at(P):
    """The four bones that move the cloth at each point."""
    P = np.asarray(P, float); x, z = P[:, 0] - CX, P[:, 2]
    a = (np.arctan2(-z, x) / tau * 90) % 90
    b = np.clip(np.interp(np.where(P[:, 1] > SH, SH + np.arctan2(P[:, 1] - SH, np.hypot(x, z)), P[:, 1]), FT, np.arange(len(FT))), 0, len(FT) - 1.001)
    i, j = b.astype(int), a.astype(int); g, f = (b - i)[:, None], (a - j)[:, None]; j %= 90; k = (j + 1) % 90
    W = (FIELD[i, j] * (1 - f) + FIELD[i, k] * f) * (1 - g) + (FIELD[i + 1, j] * (1 - f) + FIELD[i + 1, k] * f) * g
    J = np.argsort(-W, 1)[:, :4]; W = np.take_along_axis(W, J, 1)
    return J, W / W.sum(1, keepdims=True)

WOOL, BROCADE, GOLD, STONES, TZITZ = range(5)
MEIL, OVER = .014, .037
deg = pi / 180
# the me'il: a front wing and a back wing; their edges part round the arms and stay apart down the sides
def gap(t):
    return np.interp(t, [.14, .9, 1.6, 1.8, 1.98, 2.08, 2.24, SH + .36, SH + .62, SH + 1.0], np.array([7, 5, 3, 3, 9, 19, 24, 17, 1.2, .4])) * deg
NECK = SH + 1.0
ts = np.r_[np.linspace(.2, 1.6, 26), np.linspace(1.64, SH, 14), np.linspace(SH + .06, NECK, 17)]
panel(lambda t: -pi / 2 + gap(t), lambda t: pi / 2 - gap(t), ts, 58, MEIL, WOOL, .16)
panel(lambda t: pi / 2 + gap(t), lambda t: 3 * pi / 2 - gap(t), ts, 58, MEIL, WOOL, .16)
# its woven edge round the neck (Shemot 28:32)
a = np.linspace(0, tau, 65)
tube(cloth(a, NECK, MEIL + .002), .011, WOOL, 8)

# the hem: 36 bells to a wing, with a pomegranate beside each
pom = lathe([(.001, -.0175), (.009, -.0165), (.0155, -.007), (.0155, .004), (.009, .0125), (.0042, .0155), (.0055, .021), (.001, .0215)])
bell = lathe([(.001, .0165), (.005, .0155), (.0085, .009), (.0095, -.004), (.0135, -.013), (.0115, -.013), (.0075, -.002), (.001, .009)])
clapper = lathe([(.001, .004), (.0035, 0), (.0035, -.004), (.001, -.0075)])
FLIP = np.diag([1., -1, 1])
DYES = [TEKHELET, (.24, .012, .05), (.55, .018, .012)]  # and argaman, shani
for w0, w1 in ((-pi / 2, pi / 2), (pi / 2, 3 * pi / 2)):
    g = gap(.2)
    e = np.linspace(w0 + g, w1 - g, 721); p = cloth(e, .2, MEIL - .005); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    for i in range(72):
        at = np.array([np.interp((i + .5) / 72 * L[-1], L, p[:, k]) for k in range(3)])
        rig = weights_at((at + [0, .03, 0])[None])
        if i % 2:
            turned(bell, 7, 6, GOLD, at + [0, -.032, 0], rigid=rig); turned(clapper, 5, 4, GOLD, at + [0, -.041, 0], rigid=rig)
            tube([at + [0, .004, 0], at + [0, -.008, 0], at + [0, -.018, 0]], .002, GOLD, 4, rigid=rig)
        else:
            turned(pom, 7, 7, WOOL, at + [0, -.0165, 0], FLIP @ np.diag([1, 1, -1]), DYES[i // 2 % 3], rig)

# the ephod: behind him, as wide as his back
def eph(t): return np.interp(t, [.3, 1.0, 1.7, 2.0, 2.12], [66, 68, 72, 72, 66]) * deg
et = np.r_[np.linspace(.32, 1.66, 26), np.linspace(1.7, 2.12, 12)]
panel(lambda t: pi - eph(t), lambda t: pi + eph(t), et, 52, OVER, BROCADE, .2)
# gold braid round its edges
def braid(th, t, off, r=.0085): tube(cloth(th, t, off), r, GOLD, 5)
for s in (-1, 1): braid(pi + s * eph(np.linspace(.32, 2.12, 48)), np.linspace(.32, 2.12, 48), OVER + .002)
for t in (.32, 2.12): braid(pi + np.linspace(-1, 1, 60) * eph(t), t, OVER + .002)
# the cheshev, tied on his heart; its two ends hang
bt = np.linspace(BELT - .062, BELT + .062, 6); a = np.linspace(0, tau, 97)
B = cloth(a[None], bt[:, None], OVER + .016 + .006 * np.cos(np.linspace(-1.4, 1.4, 6))[:, None])
B = np.vstack([cloth(a, bt[0], .01)[None], B, cloth(a, bt[-1], .01)[None]])
sheet(B, BROCADE, .2)
for t in (bt[0], bt[-1]): tube(cloth(a, t, OVER + .021), .0075, GOLD, 6)
for s, bottom in ((-1, 1.13), (1, 1.2)):
    q = np.linspace(0, 1, 16); et2 = BELT - .02 + (bottom - BELT + .02) * q
    mid = s * (.05 + .1 * q)
    P = np.stack([cloth(mid + k * (.09 + .03 * q), et2, OVER + .038 + .012 * np.cos(k * 4 + q * 5) * q) for k in np.linspace(-1, 1, 7)], 1)
    sheet(P[::-1], BROCADE, .2)
    tube(P[-1], .007, GOLD, 6)
    for k in range(7):  # its fringe
        x = P[-1, k]; tube([x, x + [.002, -.025, 0], x + [.001, -.05, 0]], .0035, GOLD, 4)
kn = cloth(0., BELT, OVER + .035)
turned(lathe([(.001, -.03), (.03, -.026), (.05, 0), (.03, .026), (.001, .03)]), 14, 9, BROCADE, kn, np.array([[0, 1., 0], [1, 0, 0], [0, 0, 1]]))

# ---------- the choshen, lying on his chest: rows from the top; the first stone at his left ----------
CH, BOT = .5, BELT + .076
chest = bvh(np.vstack([p[0] for p in parts[:2]]), np.vstack([parts[0][1], parts[1][1] + len(parts[0][0])]))
BEND = .55  # it bends a little round him: this much back for the square of the distance from the middle
def front(y, z):
    p = ray(chest, (1.2, y, z), (-1, 0, 0)); return p[0] + BEND * z * z if p is not None else -9
ys, zs = np.linspace(BOT, BOT + CH, 14), np.linspace(-.24, .24, 9)
need = np.array([max(front(y, z) for z in zs) for y in ys]) - .006
x0 = max(need[0], float(cloth(0., BELT + .05, OVER)[0]) + .004)
lean = max(0, min((x0 - n) / (y - BOT) for n, y in zip(need[3:], ys[3:])))
up = np.array([-lean, 1, 0]) / np.hypot(1, lean); out = np.array([up[1], -up[0], 0])
def ch(u, v, o=0.):
    """A point on the choshen: u to his left, v up from its bottom, o out of it."""
    u, v, o = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float), np.asarray(o, float))
    n = out * 1.0 + np.array([0, 0, -1.]) * (2 * BEND * u)[..., None]; n = n / np.linalg.norm(n, axis=-1, keepdims=True)
    return np.array([x0, BOT, 0]) + up * v[..., None] + np.array([0, 0, -1.]) * u[..., None] - out * (BEND * u * u)[..., None] + n * o[..., None]
CHW = weights_at(ch(0., CH * .55)[None])
def box(u, v, w, h, o0, o1, m, bevel=0., nu=2, uv=None, scale=.2):
    """A plate on the choshen, its front edges cut at a slant."""
    ring_ = lambda k, o: [ch(u + a * (w / 2 - k), v + b * (h / 2 - k), o) for a, b in edge]
    edge = [(x, -1) for x in np.linspace(-1, 1, nu)] + [(x, 1) for x in np.linspace(1, -1, nu)]
    rows = [ring_(0, o0), ring_(0, o1 - bevel), ring_(bevel, o1)] if bevel else [ring_(0, o0), ring_(0, o1)]
    for r0, r1, z in zip(rows, rows[1:], range(9)):  # flat sides
        n = len(edge)
        for i in range(n):
            j = (i + 1) % n; q = [r0[i], r0[j], r1[j], r1[i]]
            c = [(.5, .5)] * 4 if uv is None else [uv(*(np.array(edge[a]) * k)) for a, k in ((i, 1), (j, 1), (j, .97), (i, .97))]
            add(q, [[0, 1, 2, 3]], c, m, None, CHW, ch(u, v, (o0 + o1) / 2 - .001))
    P = np.array([rows[-1][:nu], rows[-1][:nu - 1:-1]]); us = np.linspace(-1, 1, nu)
    sheet(P, m, scale, None, CHW, face=ch(u, v, o0), uv=np.array([[uv(x, y) if uv else (x * w / 2 / scale, y * h / 2 / scale) for x in us] for y in (-1, 1)]))
box(0, CH / 2, CH, CH, 0, .02, BROCADE, .004, nu=13)
def edge_tube(w, h, r, o, m, u=0., v=CH / 2, twist=0, sides=6):
    c = np.vstack([np.stack([np.linspace(-1, 1, 14), -np.ones(14)], 1), np.stack([np.ones(12), np.linspace(-1, 1, 12)], 1), np.stack([np.linspace(1, -1, 14), np.ones(14)], 1), np.stack([-np.ones(12), np.linspace(1, -1, 12)], 1)])
    tube(ch(u + c[:, 0] * w / 2, v + c[:, 1] * h / 2, o), r, m, sides, rigid=CHW, twist=twist)
edge_tube(CH - .006, CH - .006, .009, .014, GOLD)
# one atlas for the letters: 4 by 4 squares, the twelve stones and then the two shoham stones
def cell(i): return lambda x, y: ((i % 4 + .5 + x * .49) / 4, 1 - (i // 4 + .5 - y * .49) / 4)
SET, ST = .104, .084
for i in range(12):
    r, c = divmod(i, 3); u, v = (1 - c) * .152, CH - .066 - r * .1227
    box(u, v, SET, SET, .018, .028, GOLD, .003)
    for a, b, w, h in ((0, 1, SET, .010), (0, -1, SET, .010), (1, 0, .010, SET), (-1, 0, .010, SET)):
        box(u + a * (SET - .010) / 2, v + b * (SET - .010) / 2, w, h, .024, .037, GOLD, .003)
    for a in (-1, 1):
        for b in (-1, 1):  # a small ball on each corner
            turned(lathe([(.001, -.007), (.007, -.004), (.007, .003), (.001, .007)]), 7, 5, GOLD, ch(u + a * (SET / 2 - .004), v + b * (SET / 2 - .004), .037), rigid=CHW)
    box(u, v, ST, ST, .026, .0405, STONES, .006, uv=cell(i))
# its rings
def cring(u, v): return ch(u, v, .02)
top = [cring(s * (CH / 2 - .012), CH + .008) for s in (-1, 1)]; bot = [cring(s * (CH / 2 + .008), .02) for s in (-1, 1)]
for p in top + bot: torus(p, [1, 0, .5], .014, .004, GOLD, CHW)

# ---------- the shoulder pieces, from the ephod up his back and over his shoulders ----------
allm = bvh(np.vstack([p[0] for p in parts[:3]]), np.vstack([parts[0][1], parts[1][1] + len(parts[0][0]), parts[2][1] + len(parts[0][0]) + len(parts[1][0])]))
def over(z, a, off):
    """On the garments, in the upright slice at z: a = 0 straight back, 90 up, 180 forward (degrees)."""
    c, d = np.array([CX, 2.1, z]), np.array([-np.cos(a * deg), np.sin(a * deg), 0])
    p = ray(allm, c + d * 1.2, -d)
    return np.full(3, np.nan) if p is None or (p - c) @ d < .1 else p + d * off
ZS, W = .24, .048
A = np.linspace(-1, 108, 40)
grid_ = []
for k in np.linspace(-1, 1, 7):
    line = np.array([over(ZS + k * W, a, 0) for a in A])
    d = np.stack([-np.cos(A * deg), np.sin(A * deg), np.zeros(len(A))], 1); rad = ((line - [CX, 2.1, 0]) * d).sum(1)
    ok = np.isfinite(rad); rad = np.interp(A, A[ok], rad[ok])  # over the parting of the wings
    rad = np.maximum(np.convolve(np.pad(rad, 3, 'edge'), np.ones(7) / 7, 'valid'), rad) + .010
    line = np.array([CX, 2.1, ZS + k * W]) + d * rad[:, None]; line[:, 2] = ZS + k * W
    grid_.append(line)
SP = np.stack(grid_, 1)
for s in (-1, 1):
    P = SP * [1, 1, s]
    if s < 0: P = P[:, ::-1]
    sheet(P, BROCADE, .2)
    for e in (0, -1): tube(P[:, e], .0075, GOLD, 6)
    for e in (0, -1): tube(P[e], .0075, GOLD, 6)
    # the shoham on the top of the shoulder: right (z > 0) begins with Reuven, left with Shimon
    m = np.argmin(np.abs(A - 88)); at = P[m, 3]
    fw = P[m + 3, 3] - P[m - 3, 3]; fw /= np.linalg.norm(fw); sd = P[m, 6] - P[m, 0]; sd /= np.linalg.norm(sd); nn = np.cross(sd, fw); nn *= np.sign(nn[1]); sd = np.cross(fw, nn)
    rig = weights_at(at[None])
    def slab(w, o0, o1, bevel, mt, uv=None, dx=0, dz=0, w2=None):
        w2 = w2 or w
        q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        rows = [[at + fw * (dx + a * (w / 2 - k)) + sd * (dz + b * (w2 / 2 - k)) + nn * o for a, b in q] for k, o in ((0, o0), (0, o1 - bevel), (bevel, o1))]
        for r0, r1 in zip(rows, rows[1:]):
            for i in range(4):
                j = (i + 1) % 4; add([r0[i], r0[j], r1[j], r1[i]], [[0, 1, 2, 3]], [(.5, .5) if uv is None else uv(-.97 * q[a][1], .97 * q[a][0]) for a in (i, j, j, i)], mt, None, rig, at + nn * (o0 + o1) / 2 + fw * dx + sd * dz)
        # read from in front of him: the top of the letters toward his back
        add(rows[2], [[0, 1, 2, 3]], [(.5, .5) if uv is None else uv(-b, -a) for a, b in q], mt, None, rig, at)
    slab(.128, .004, .014, .003, GOLD)
    for a, b in ((1, 0), (-1, 0)): slab(.012, .008, .027, .003, GOLD, dx=a * .058, w2=.128); 
    for b in (1, -1): slab(.128, .008, .027, .003, GOLD, dz=b * .058, w2=.012)
    slab(.106, .012, .032, .007, STONES, cell(12 if s > 0 else 13))
    # the ring at the head of the shoulder piece, and the golden rope down to the choshen
    ringp = P[-1, 3] + np.array([.012, -.004, 0]); torus(ringp, [0, .4, 1], .014, .004, GOLD)
    end = top[0 if s > 0 else 1]
    mid = [ringp + (end - ringp) * q + np.array([.022 * np.sin(q * pi), -.006 * np.sin(q * pi), 0]) for q in np.linspace(0, 1, 7)]
    tube(dense(mid, 26), .0085, GOLD, 8, twist=110)
    # the cord of tekhelet, from the lower ring round under his arm to the ring above the cheshev
    low_ = bot[0 if s > 0 else 1]
    a1, a0 = -s * 1.0, -s * (pi - .62)
    path = np.vstack([low_[None], cloth(np.linspace(a1, a0, 20), np.linspace(low_[1] + .0, 1.93, 20), np.interp(np.linspace(0, 1, 20), [0, .3, .5, 1], [.02, .03, OVER + .012, OVER + .012]))])
    tube(dense(path, 44), .006, WOOL, 6)
    back = cloth(a0, 1.93, OVER + .012); torus(back, [0, 1, .3], .014, .004, GOLD)

# ---------- the tzitz ----------
HRIG = (np.array([[bone('Head'), 0, 0, 0]], float), np.array([[1, 0, 0, 0]], float))
skull = bvh(BP, BF[(head[BF].min(1) > .5)])
FINGERS = 2 / 24
ty0 = 2.8125
def scalp(a, y):
    d = np.array([np.cos(a), 0, -np.sin(a)]); c = np.array([-.03, y, 0]); p = ray(skull, c + d * .6, -d)
    return float((p - c) @ d)
def headline(an, ys, off):
    r = np.array([max(scalp(a, y) for y in ys) for a in an]); r = np.maximum(np.convolve(np.pad(r, 3, 'edge'), np.ones(7) / 7, 'valid'), r - .004) + off
    return r
an = np.linspace(-88, 88, 49) * deg
r0 = headline(an, np.linspace(ty0, ty0 + FINGERS, 5), .006)
def band(o, y): return np.stack([-.03 + (r0 + o) * np.cos(an), np.full(len(an), y), -(r0 + o) * np.sin(an)], 1)
L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(band(0, 0), axis=0), axis=1))]; TZL = L[-1]
ys = np.array([ty0, ty0, ty0 + .004, ty0 + FINGERS - .004, ty0 + FINGERS, ty0 + FINGERS]); os_ = [-.004, .002, .005, .005, .002, -.004]
U = np.stack(np.meshgrid(L / TZL, (ys - ty0) / FINGERS), -1)
sheet(np.stack([band(o, y) for o, y in zip(os_, ys)]), TZITZ, 1, rigid=HRIG, uv=U)
# the cord: through the holes at its ends, down behind the ears to the nape
rest = np.linspace(86, 274, 40) * deg
drop = np.sin((rest - rest[0]) / (rest[-1] - rest[0]) * pi) ** .8 * .1
rr = np.array([scalp(a, ty0 + .035 - d_) for a, d_ in zip(rest, drop)]); rr = np.maximum(np.convolve(np.pad(rr, 3, 'edge'), np.ones(7) / 7, 'valid'), rr) + .008
cord = np.stack([-.03 + rr * np.cos(rest), ty0 + .035 - drop, -rr * np.sin(rest)], 1)
tube(cord, .0075, WOOL, 7, rigid=HRIG)
nape = cord[len(cord) // 2]
turned(lathe([(.001, -.016), (.014, -.01), (.016, 0), (.014, .01), (.001, .016)]), 8, 7, WOOL, nape + [-.006, 0, 0], rigid=HRIG)
for s in (-1, 1): tube(dense([nape, nape + [-.02, -.04, s * .02], nape + [-.018, -.1, s * .028], nape + [-.022, -.16, s * .03]], 14), .0065, WOOL, 6, rigid=HRIG)

# ---------- textures ----------
def save(name, a, srgb):
    a = np.clip(a, 0, 1); h, w = a.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    if not srgb: img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.dstack([a[::-1], np.ones((h, w))]).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, name + '.png'); img.file_format = 'PNG'; img.save(); return img
def normal(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
rgb = lambda *c: np.array(c) / 255
N = 512; y, x = np.mgrid[0:N, 0:N] / N
noise = lambda s: (lambda q: sum(np.roll(np.roll(q, i, 0), j, 1) for i in range(-s, s + 1) for j in range(-s, s + 1)) / (2 * s + 1) ** 2)(rng.random((N, N)))
def weave(n):
    """Threads over and under each other, n each way."""
    u, v = x * n, y * n; p = (np.floor(u) + np.floor(v)) % 2
    a = np.abs(np.sin(u * pi)) ** .7 * (.55 + .45 * np.abs(np.cos((v - .5) * pi))); b = np.abs(np.sin(v * pi)) ** .7 * (.55 + .45 * np.abs(np.cos((u - .5) * pi)))
    return np.where(p > 0, a, b), p
wv, _ = weave(48); nz = (noise(2) - .5) * 2.2
wool = rgb(34, 80, 160) * (.68 + .4 * wv + nz * .5)[..., None]
white = np.ones(3) * (.68 + .4 * wv + nz * .5)[..., None]
orm = lambda r, m: np.dstack([np.ones_like(r), r, m])
tex = {'wool': (white, orm(.86 + 0 * x, 0 * x), normal(wv, 1.1))}
# the choshev weave: a lattice of gold with a flower of gold in every field, the fields by turns of the five
u, v = x * 4, y * 4; p, q = u + v, u - v
fp, fq = np.abs((p % 1) - .5), np.abs((q % 1) - .5); near = .5 - np.maximum(fp, fq)
k = (np.floor(p) + 2 * np.floor(q)) % 4
DY = [rgb(30, 78, 165), rgb(132, 20, 48), rgb(198, 34, 22), rgb(226, 220, 204)]
col = np.zeros((N, N, 3))
for i, c in enumerate(DY): col[k == i] = c
cp, cq = (p % 1) - .5, (q % 1) - .5; rr = np.hypot(cp, cq); an_ = np.arctan2(cq, cp)
flower = np.clip((.21 * (.62 + .38 * np.abs(np.cos(an_ * 4))) - rr) / .02, 0, 1); hole = np.clip((.055 - rr) / .015, 0, 1)
lattice = np.clip((.062 - near) / .012, 0, 1); line2 = np.clip((.012 - np.abs(near - .105)) / .006, 0, 1)
wv2, pp = weave(64)
thread = ((np.floor(x * 128) + 3 * np.floor(y * 64)) % 7 == 0) * .55  # one gold thread with every six
gold = np.clip(np.maximum.reduce([lattice, line2, flower * (1 - hole), thread]), 0, 1)
G_ = rgb(236, 184, 84)
shade = (.62 + .45 * wv2 + (noise(1) - .5) * .5)[..., None]
hh = wv2 * .5 + .7 * np.maximum(lattice, flower * (1 - hole))
tex['brocade'] = ((col * (1 - gold[..., None]) + G_ * gold[..., None]) * shade, orm(.84 - .48 * gold, .92 * gold), normal(hh, 1.4))

# the letters: drawn from a font of the computer as shapes, and filled in here
FONT = bpy.data.fonts.load(next(p for p in ('C:/Windows/Fonts/davidbd.ttf', 'C:/Windows/Fonts/timesbd.ttf') if os.path.exists(p)))
def letters(lines, w, h):
    """lines: [(text, middle x, middle y, height)] in units of the picture's height, y down. 1 inside the letters."""
    k = 3; A = np.zeros((h * k, w * k), bool)
    for text, cx, cy, size in lines:
        cu = bpy.data.curves.new('t', 'FONT'); cu.font = FONT; cu.body = text[::-1]; cu.resolution_u = 6
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
        V = np.array([v.co[:2] for v in me.vertices]); tri = [tuple(t.vertices) for t in me.loop_triangles]
        c = (V.min(0) + V.max(0)) / 2; V = (V - c) * size / .62 * [1, -1] + [cx, cy]; V *= h * k
        for t in tri:
            a, b, c = V[list(t)]; x0, y0 = np.maximum(np.floor(np.min([a, b, c], 0)).astype(int), 0); x1, y1 = np.ceil(np.max([a, b, c], 0)).astype(int) + 1
            yy, xx = np.mgrid[y0:min(y1, h * k), x0:min(x1, w * k)] + .5
            e = [(q[0] - p[0]) * (yy - p[1]) - (q[1] - p[1]) * (xx - p[0]) for p, q in ((a, b), (b, c), (c, a))]
            A[y0:y0 + yy.shape[0], x0:x0 + yy.shape[1]] |= np.all([v >= 0 for v in e], 0) | np.all([v <= 0 for v in e], 0)
        bpy.data.objects.remove(ob)
    return A.reshape(h, k, w, k).mean((1, 3))
C = 256
def small(n): 
    q = np.kron(rng.random((n, n)), np.ones((C // n, C // n)))
    for a in (0, 1):
        for _ in range(3): q = sum(np.roll(q, i, a) for i in range(-C // n // 2, C // n // 2 + 1)) / (2 * (C // n // 2) + 1)
    return (q - q.min()) / (q.max() - q.min())
yy, xx = np.mgrid[0:C, 0:C] / C
def plain(c, d=.35): return rgb(*c) * (1 - d / 2 + d * small(8))[..., None]
def mix(cols):
    n = small(8) * len(cols) * .999; return np.array([rgb(*c) for c in cols])[n.astype(int)]
thirds = np.array([rgb(236, 232, 224), rgb(24, 22, 24), rgb(168, 22, 26)])[np.clip((yy + .06 * np.sin(xx * 9) + .04 * small(8)) * 3, 0, 2.99).astype(int)]
LOOK = [plain((176, 14, 24)), plain((34, 128, 52)), thirds, plain((92, 168, 222)), plain((14, 26, 74)), plain((236, 236, 238), .1),  # odem, pitdah, bareket, nofech, sapir, yahalom
        plain((26, 74, 186)), mix([(30, 30, 32), (120, 120, 120), (214, 212, 206), (70, 70, 72)]), plain((206, 92, 96), .2), plain((158, 160, 62)), plain((14, 13, 16)),  # leshem, shevo, achlamah, tarshish, shoham
        mix([(168, 24, 28), (36, 120, 56), (70, 140, 204), (222, 214, 196), (28, 44, 120), (196, 150, 50), (110, 40, 90)]), plain((14, 13, 16)), plain((14, 13, 16)), plain((0, 0, 0)), plain((0, 0, 0))]  # yashfeh; the two on the shoulders
NAMES = ['ראובן', 'שמעון', 'לוי', 'יהודה', 'דן', 'נפתלי', 'גד', 'אשר', 'יששכר', 'זבולן', 'יוסף', 'בנימין']
TEXT = [[(n, .5, .5, .25)] for n in NAMES]
TEXT[0] = [('אברהם יצחק', .5, .2, .13), ('ויעקב', .5, .4, .13), ('ראובן', .5, .7, .23)]
TEXT[11] = [('בנימין', .5, .36, .23), ('שבטי י־ה', .5, .7, .19)]
col6 = lambda names: [(n, .72 - .44 * (i // 3), .22 + .28 * (i % 3), .125) for i, n in enumerate(names)]
TEXT += [col6(['ראובן', 'לוי', 'יששכר', 'נפתלי', 'גד', 'יהוסף']), col6(['שמעון', 'יהודה', 'זבולן', 'דן', 'אשר', 'בנימן']), [], []]
sc_, sh_ = np.zeros((4 * C, 4 * C, 3)), np.zeros((4 * C, 4 * C))
for i in range(16):
    r_, c_ = divmod(i, 4); t_ = letters(TEXT[i], C, C) if TEXT[i] else np.zeros((C, C))
    L_ = LOOK[i]; bright = L_.mean() > .55 or i in (2, 7, 11)
    ink = rgb(52, 34, 14) if bright and i not in (2, 7, 11) else rgb(250, 226, 160)
    if i in (2, 7, 11): L_ = (L_ * .75 + .05) * (1 - .78 * np.clip(sum(np.roll(np.roll(t_, a, 0), b, 1) for a in range(-9, 10, 2) for b in range(-9, 10, 2)) / 9, 0, 1))[..., None]
    sc_[r_ * C:(r_ + 1) * C, c_ * C:(c_ + 1) * C] = L_ * (1 - .85 * t_[..., None]) + ink * .85 * t_[..., None]
    sh_[r_ * C:(r_ + 1) * C, c_ * C:(c_ + 1) * C] = -t_
tex['stones'] = (sc_, orm(.12 + .35 * -sh_, 0 * sh_), normal(sh_, 1.2))
TW, THH = 1024, 128; a_ = TW / THH
t_ = letters([('לה׳', a_ / 2, .27, .37), ('קדש', a_ / 2, .73, .37)], TW, THH)
soft = (t_ + np.roll(t_, 1, 0) + np.roll(t_, -1, 0) + np.roll(t_, 1, 1) + np.roll(t_, -1, 1)) / 5
halo = np.clip(sum(np.roll(np.roll(t_, a, 0), b, 1) for a in range(-3, 4) for b in range(-3, 4)) / 20, 0, 1) - t_
tex['tzitz'] = (rgb(242, 193, 90) * (1 - .62 * np.clip(halo, 0, 1) + .04 * t_)[..., None], orm(.2 + .25 * np.clip(halo, 0, 1), 1 + 0 * t_), normal(soft, 2.2))

# ---------- together: the bones, the shade, one file ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .16
def material(name, base=None, r=.3):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    m.use_backface_culling = False
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if base:
        b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = r; return m
    c, o, n = (save(f'bigdei-{name}-{k}', a, k == 'color') for k, a in zip(('color', 'orm', 'normal'), tex[name]))
    def t(img): q = nt.nodes.new('ShaderNodeTexImage'); q.image = img; return q.outputs[0]
    nt.links.new(t(c), b.inputs['Base Color']); sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t(o), sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs['Roughness']); nt.links.new(sep.outputs[2], b.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t(n), nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m
mats = [material('wool'), material('brocade'), material('gold', (.89, .56, .13), .27), material('stones'), material('tzitz')]
V = np.vstack([p[0] for p in parts]); off = np.cumsum([0] + [len(p[0]) for p in parts])
F = np.vstack([p[1] + o for p, o in zip(parts, off)]); UV = np.vstack([p[2] for p in parts])[F.ravel()]
MI = np.concatenate([[p[3]] * len(p[1]) for p in parts]); TINT = np.vstack([np.tile(p[4], (len(p[0]), 1)) for p in parts])
J, W4 = np.zeros((len(V), 4)), np.zeros((len(V), 4))
for p, o in zip(parts, off):
    n = len(p[0])
    if p[5] is not None: J[o:o + n], W4[o:o + n] = p[5][0], p[5][1]
    else: J[o:o + n], W4[o:o + n] = weights_at(p[0])
def mesh(name, V, F):
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in V.tolist()], [], F.tolist())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
ob = mesh('bigdei-zahav', V, F); me = ob.data
for m in mats: me.materials.append(m)
me.polygons.foreach_set('material_index', MI); me.polygons.foreach_set('use_smooth', [True] * len(F))
me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV.ravel())
at_ = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = at_
him = mesh('him', BP, BF)
sc.cycles.samples = 64
for o in bpy.data.objects: o.select_set(o is ob)
bpy.context.view_layer.objects.active = ob
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
me = ob.data; c = np.empty(len(V) * 4, np.float32); me.color_attributes['Col'].data.foreach_get('color', c); c = c.reshape(-1, 4)
ao = np.clip(c[:, 0], 0, 1); print('AO', ao.mean(), [round(float(ao[o:o + len(p[0])].mean()), 2) for p, o in list(zip(parts, off))[:6]])
c[:, :3] = TINT * (.3 + .7 * ao ** .8)[:, None]; c[:, 3] = 1; me.color_attributes['Col'].data.foreach_set('color', c.ravel())
for name, a in (('_JOINTS', J / 255), ('_WEIGHTS', W4)):
    q = me.attributes.new(name, 'FLOAT_COLOR', 'POINT'); q.data.foreach_set('color', a.astype(np.float32).ravel())
bpy.data.objects.remove(him)
print('GARMENTS verts', len(V), 'tris', len(F) * 2, 'lean', round(float(lean), 3))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'bigdei-zahav-raw.glb'), export_format='GLB', export_yup=True, export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
