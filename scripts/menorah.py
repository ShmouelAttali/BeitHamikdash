"""Build the Menorah (public/models/menorah.glb) in Blender 5.x:

  blender -b --factory-startup --python scripts/menorah.py -- OUT_DIR [preview]
  node scripts/pack-menorah.mjs OUT_DIR/menorah-raw.glb public/models/menorah.glb

Measures and shapes: Rambam, Beit HaBechirah 3:1-10. 1 unit = 1 amah = 6 tefachim.
 - 3:10 heights, in tefachim: legs and perach 0-3, plain 3-5, gavia+kaftor+perach 5-6, plain 6-8,
   kaftor with two branches 8-9, plain, kaftor 10-11, plain, kaftor 12-13, plain 13-15, and
   15-18 three gevi'im, a kaftor and a perach.
 - 3:9 gevi'im like Alexandrian cups, wide mouth and narrow base; kaftorim a little long, like an
   egg with both ends blunt; perachim like a bowl with its lip folded outward.
 - 3:2 "all of them almond-shaped, like almonds": the raised almonds on every piece.
 - 3:4 one solid beaten piece: joined without seams, with soft hammer marks.
ASSUMPTIONS: the thicknesses, how many almonds, the shape of the legs and of the lamps, and that the
gevi'im are mouth-down and the branches straight as in the Rambam's drawing.

Every piece is a surface P(theta, s). A dense copy with the almonds and hammer marks is baked onto a
light copy (normals and crevices), and the light copies, sharing one texture, make the Menorah.
"""
import bpy, sys, os
import numpy as np
from math import pi, tau

args = sys.argv[sys.argv.index('--') + 1:]
OUT, PREVIEW = args[0], 'preview' in args
T = 1 / 6  # a tefach
H = 18 * T
SHAFT, BRANCH = 0.05, 0.041
SPREAD = 0.36  # between lamps
SIZE = 1024
rng = np.random.default_rng(18)

# ---------- shapes ----------
def smooth(pts, n=3):
    p = np.array(pts, float)
    for _ in range(n):
        a, b = p[:-1], p[1:]
        p = np.vstack([p[:1], np.stack([a * .75 + b * .25, a * .25 + b * .75], 1).reshape(-1, 2), p[-1:]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    return d / d[-1], p

def lathe(pts, warp=None):
    d, p = smooth(pts)
    def f(th, s):
        r, y = np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])
        if warp:
            r, y = warp(th, s, r, y)
        return np.stack([r * np.cos(th), r * np.sin(th), y], -1)
    return f

def almond(x, y, w):
    """1 at the middle of an almond standing on y=0..1 (round below, pointed above), 0 outside."""
    yy = np.clip(y, 0, 1)
    half = w * 2.6 * np.sqrt(yy) * (1 - yy)
    d = 1 - (np.abs(x) / np.maximum(half, 1e-6)) ** 2
    d = np.where((y > 0) & (y < 1), np.clip(d, 0, 1), 0)
    ridge = np.exp(-(x / (w * .1)) ** 2) * .15
    return d ** .6 * (1 - ridge)

def ring(th, n, shift=0.0):
    """Angle from the nearest of n places round the piece, in units of their spacing (-.5 .. .5)."""
    return (th / tau * n + shift + .5) % 1 - .5

def hammer(nu, nv, count, vtile=False):
    """Soft overlapping dents, the same after a full turn (and after one tile along)."""
    c = rng.random((count, 2))
    size = rng.uniform(.7, 1.2, count)
    def f(th, s, aspect):
        u = th / tau
        best = np.full(np.broadcast(u, s).shape, 9.0)
        for (cu, cv), k in zip(c, size):
            du = np.abs(u - cu) % 1; du = np.minimum(du, 1 - du) * nu
            dv = np.abs(s - cv)
            if vtile: dv = np.minimum(dv % 1, 1 - dv % 1)
            best = np.minimum(best, (du * du + (dv * nv) ** 2) * k)
        return np.minimum(best, 1.0)  # 0 in a dent's middle, rising to its edge
    return f

dents = hammer(9, 4, 60)
dents_tile = hammer(8, 6, 70, True)

gavia_h = .085
gavia = lathe([(.044, .03), (.064, .012), (.074, .001), (.082, 0), (.087, .005), (.085, .012), (.076, .02), (.071, .038), (.062, .058), (.053, .069), (.058, .074), (.058, .079), (.05, .085), (.042, .085)])
def gavia_d(th, s, P):
    r, y = np.hypot(P[..., 0], P[..., 1]), P[..., 2]
    out = s > .42
    a = almond(ring(th, 8), (y - .017) / .05, .40) * out
    b = almond(ring(th, 8, .5), (y - .017) / .03, .20) * out
    return .0065 * a + .004 * b + .0006 * dents(th, s, 1)

kaftor_h = .16
kaftor = lathe([(.042, 0), (.05, 0), (.058, .006), (.07, .032), (.074, .08), (.07, .128), (.058, .154), (.05, .16), (.042, .16)])
def kaftor_d(th, s, P):
    y = P[..., 2] / kaftor_h
    a = almond(ring(th, 8), (y - .10) / .52, .42)
    b = almond(ring(th, 8, .5), (y - .40) / .52, .42)
    return .0075 * np.maximum(a, b) + .0006 * dents(th, s, 1)

perach_h = .1
def petals(th, s, r, y):
    k = np.clip((r - .06) / .07, 0, 1) ** 1.3
    lobe = np.abs(np.cos(4 * th)) ** .7
    return r * (1 - .13 * k * (1 - lobe)), y - .006 * k * (1 - lobe)
perach = lathe([(.042, 0), (.05, 0), (.058, .005), (.055, .014), (.062, .034), (.077, .057), (.098, .074), (.116, .077), (.126, .07), (.133, .076), (.128, .09), (.112, .097), (.094, .089), (.078, .07), (.06, .055), (.042, .05)], petals)
def perach_d(th, s, P):
    r, y = np.hypot(P[..., 0], P[..., 1]), P[..., 2]
    outside = s < .47
    k = np.clip((r - .056) / .07, 0, 1)
    x = ring(th, 8)
    a = almond(x, k * .98 + .01, .40)
    b = almond(ring(th, 8, .5), k / .62, .16)
    vein = np.exp(-(x / .035) ** 2) * np.clip(k * 3, 0, 1) * np.clip((1 - k) * 4, 0, 1)
    seam = np.exp(-(ring(th, 8, .5) / .05) ** 2) * k
    return np.where(outside, .005 * a + .004 * b, .0022 * vein) - .0025 * seam + .0005 * dents(th, s, 1)

TUBE_TILE = .25
def tube(th, s):
    return np.stack([np.full_like(s, SHAFT) * np.cos(th), SHAFT * np.sin(th), s * TUBE_TILE], -1)
def tube_d(th, s, P):
    return .0016 * dents_tile(th, s, 1)

# a leg: out of the shaft, down in a curve to a rounded foot. In the plane x (outward), z (up).
LEG = smooth([(.0, .445), (.1, .455), (.2, .40), (.255, .27), (.285, .14), (.33, .05), (.385, .024), (.43, .026)], 4)
leg_s = lambda s: 1 - (1 - s) ** 1.5  # closer rings toward the foot
def leg(th, s):
    d, p = LEG
    s = leg_s(s)
    e = 1e-3
    at = lambda q: np.stack([np.interp(q, d, p[:, 0]), np.interp(q, d, p[:, 1])], -1)
    c = at(s); tg = at(np.clip(s + e, 0, 1)) - at(np.clip(s - e, 0, 1))
    tg /= np.linalg.norm(tg, axis=-1, keepdims=True)
    r = np.interp(s, [0, .2, .55, .8, .9, .945, .97, .985, .995, 1], [.05, .045, .031, .03, .042, .042, .036, .027, .015, .001])
    a, b = r * np.cos(th), r * np.sin(th)  # a: in the plane, across the leg; b: sideways
    x, z = c[..., 0] - tg[..., 1] * a, c[..., 1] + tg[..., 0] * a
    return np.stack([x, -b, np.maximum(z, 0)], -1)
def leg_d(th, s, P):
    s = leg_s(s)
    x = (th / tau + .5) % 1 - .5  # 0 on the upper, outer side
    a = almond(x * 2, (s - .2) / .32, .36) + almond(x * 2, (s - .8) / .19, .3) * .8
    return .006 * a + .0012 * dents(th, s, 1)

# a lamp: an open bowl drawn out to a spout toward -x, where the wick lies
def spout(th, s, r, y):
    d = np.abs((th - pi + pi) % tau - pi)
    k = np.exp(-(d / .33) ** 2)
    f = np.clip(r / .1, 0, 1) ** 2
    return r + .135 * k * f * np.clip(y / .05, .25, 1), y + .012 * k * f
lamp = lathe([(.001, .0), (.05, .002), (.078, .018), (.096, .05), (.099, .074), (.106, .083), (.104, .092), (.096, .092), (.09, .082), (.085, .06), (.06, .04), (.001, .036)], spout)
def lamp_d(th, s, P):
    a = almond(ring(th, 12), (s - .22) / .20, .42)
    return .004 * a + .0006 * dents(th, s, 1)

# name: surface, relief, bands of the texture (v0, v1), light grid (round, along), side by side at x
PIECES = {
    'gavia': (gavia, gavia_d, (.005, .165), (24, 12)),
    'kaftor': (kaftor, kaftor_d, (.175, .355), (24, 11)),
    'perach': (perach, perach_d, (.365, .605), (48, 16)),
    'tube': (tube, tube_d, (.615, .765), (16, 1)),
    'leg': (leg, leg_d, (.775, .885), (14, 24)),
    'lamp': (lamp, lamp_d, (.895, .995), (40, 14)),
}

def grid(f, nth, ns, relief=None):
    th, s = np.meshgrid(np.arange(nth) / nth * tau, np.linspace(0, 1, ns + 1))
    P = f(th, s)
    if relief:
        du = np.roll(P, -1, 1) - np.roll(P, 1, 1)
        dv = np.gradient(P, axis=0)
        N = np.cross(du, dv)
        N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-12)
        P = P + N * relief(th, s, P)[..., None]
    return P

def faces(nth, ns, band):
    i, j = np.meshgrid(np.arange(ns), np.arange(nth), indexing='ij')
    i, j = i.ravel(), j.ravel()
    k = (j + 1) % nth
    F = np.stack([i * nth + j, i * nth + k, (i + 1) * nth + k, (i + 1) * nth + j], 1)
    v = lambda q: band[0] + (band[1] - band[0]) * q / ns
    UV = np.stack([np.stack([j / nth, v(i)], 1), np.stack([(j + 1) / nth, v(i)], 1), np.stack([(j + 1) / nth, v(i + 1)], 1), np.stack([j / nth, v(i + 1)], 1)], 1)
    return F, UV

def make(name, parts, mats=()):
    """parts: [(verts, faces, uvs, material index)] joined into one smooth object."""
    V, F, U, M, n = [], [], [], [], 0
    for v, f, u, m in parts:
        v = v.reshape(-1, 3)
        V.append(v); F.append(f + n); U.append(u.reshape(-1, 2)); M += [m] * len(f); n += len(v)
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.vstack(V).tolist(), [], np.vstack(F).tolist())
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.vstack(U).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', M)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.world = bpy.data.worlds.new('w')

# ---------- bake the relief ----------
low, high, core = [], [], []
for i, (name, (f, d, band, (nt, ns))) in enumerate(PIECES.items()):
    off = np.array([i * 1.0, 0, 0])
    F, U = faces(nt * 2, max(ns * 2, 4), band)
    low.append((grid(f, nt * 2, max(ns * 2, 4)) + off, F, U, 0))
    F, U = faces(640, 320, band)
    high.append((grid(f, 640, 320, d) + off, F, U, 0))
    if name in ('gavia', 'kaftor', 'perach'):  # the stem through it, for the shade where they meet
        P = np.stack(np.broadcast_arrays(*(lambda th, z: (.041 * np.cos(th), .041 * np.sin(th), z))(np.arange(32) / 32 * tau, np.array([[-.2], [.3]]))), -1)
        core.append((P + off, *faces(32, 1, (0, 0)), 0))
mat = bpy.data.materials.new('bake')
if not mat.node_tree: mat.use_nodes = True
lo = make('low', low, [mat]); hi = make('high', high + core)
def bake(kind, samples):
    img = bpy.data.images.new(kind, SIZE, SIZE, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    n = mat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img
    mat.node_tree.nodes.active = n
    sc.cycles.samples = samples
    for o in bpy.data.objects: o.select_set(True)
    bpy.context.view_layer.objects.active = lo
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.014, max_ray_distance=.04, margin=5)
    a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)
sc.world.light_settings.distance = .06
nor, ao = bake('NORMAL', 4), bake('AO', 48)[..., 0]

def image(name, rgb, srgb):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    if not srgb: img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.dstack([rgb, np.ones((SIZE, SIZE))]).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, name + '.png'); img.file_format = 'PNG'; img.save()
    return img
cav = np.clip(ao, 0, 1)[..., None] ** 1.2
gold, deep = np.array([242, 193, 90]) / 255, np.array([128, 78, 22]) / 255
color = image('menorah-color', deep + (gold - deep) * cav, True)
rough = np.clip(.17 + .33 * (1 - cav[..., 0]), 0, 1)
orm = image('menorah-orm', np.stack([np.ones_like(rough), rough, np.ones_like(rough)], -1), False)
normal = image('menorah-normal', nor[..., :3], False)
for o in (lo, hi): bpy.data.objects.remove(o)

# ---------- materials ----------
def material(name, base, r, metal):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = metal
    return m, b
GOLD, b = material('gold', (1, 1, 1), 1, 1)
nt = GOLD.node_tree
def tex(img):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
    return n.outputs[0]
nt.links.new(tex(color), b.inputs['Base Color'])
sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex(orm), sep.inputs[0])
nt.links.new(sep.outputs[1], b.inputs['Roughness']); nt.links.new(sep.outputs[2], b.inputs['Metallic'])
nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex(normal), nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
OIL, _ = material('oil', (.42, .27, .03), .08, 0)
WICK, _ = material('wick', (.55, .48, .36), .9, 0)

# ---------- put it together (Blender: x east, y north, z up) ----------
parts = []
def frame(o, d):
    """A place on a stem: origin and axis (the stems all lie in the plane x=0)."""
    d = np.array(d, float); d /= np.linalg.norm(d)
    x = np.array([1.0, 0, 0]); y = np.cross(d, x)
    return np.array(o, float), np.stack([x, y, d])
UP = (0, 0, 1)
def put(name, o, d=UP, h=1.0, w=1.0, turn=0.0):
    f, _, band, (nth, ns) = PIECES[name]
    P = grid(f, nth, ns) * [w, w, h]
    c, s = np.cos(turn), np.sin(turn)
    P = P @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    o, R = frame(o, d)
    parts.append((P @ R + o, *faces(nth, ns, band), 0))
def stem(o, d, length, radii):
    """A round stem along d; radii: [(distance, radius)]."""
    nth, band = PIECES['tube'][3][0], PIECES['tube'][2]
    stops = sorted({0.0, length, *np.arange(0, length, TUBE_TILE).tolist(), *[a for a, _ in radii if 0 < a < length]})
    o, R = frame(o, d)
    th = np.arange(nth) / nth * tau
    ring_at = [np.interp(z, *zip(*radii)) for z in stops]
    P = np.stack([np.stack([r * np.cos(th), r * np.sin(th), np.full(nth, z)], -1) for z, r in zip(stops, ring_at)]) @ R + o
    F, U = faces(nth, len(stops) - 1, (0, 1))
    for i in range(len(stops) - 1):  # each stretch takes its own part of the tile
        a = (stops[i] / TUBE_TILE + 1e-6) % 1; e = a + (stops[i + 1] - stops[i]) / TUBE_TILE
        u = U[i * nth:(i + 1) * nth]
        u[:, :2, 1] = band[0] + (band[1] - band[0]) * a; u[:, 2:, 1] = band[0] + (band[1] - band[0]) * min(e, 1)
    parts.append((P, F, U, 0))
PERACH = .097
def crown(end, d):
    """The top three tefachim: three gevi'im and a kaftor along the stem, which ends at `end`, and an upright perach on it."""
    end, d = np.array(end, float), np.array(d, float) / np.linalg.norm(d)
    at = lambda below: end - d * below
    for k in range(3): put('gavia', at(3 * T - PERACH - k * .087), d, w=.88, turn=k * pi / 8)
    put('kaftor', at(.146), d, .152 / kaftor_h)
    stem(end - [0, 0, .03], UP, .05, [(0, .044), (1, .044)])  # fills the bend under the perach
    put('perach', end - [0, 0, .01], h=1.05)

for i in range(3):  # legs, one toward the south
    put_a = -(i / 3 * tau + pi / 2)
    put('leg', (0, 0, 0), turn=put_a)
stem((0, 0, 2.3 * T), UP, H - 2.3 * T - .06, [(0, .02), (.03, .05), (.12, .054), (2.6, .045)])
put('perach', (0, 0, 2.52 * T), h=.8, w=1.05)
put('gavia', (0, 0, 5 * T), h=.72)
put('kaftor', (0, 0, 5.34 * T), h=.44, w=1.02)
put('perach', (0, 0, 5.74 * T), h=.43, w=.86)
for k, base in enumerate((12, 10, 8)):  # 1st, 2nd and 3rd pair out
    put('kaftor', (0, 0, base * T + .003), h=1.0, w=1.08, turn=pi / 8)
    for side in (-1, 1):
        o = np.array([0, 0, (base + .5) * T]); e = np.array([0, side * SPREAD * (k + 1), H - PERACH])
        L = np.linalg.norm(e - o)
        stem(o, e - o, L + .012, [(0, .046), (.1, .05), (.16, BRANCH), (3, BRANCH)])
        crown(e, e - o)
crown((0, 0, H - PERACH), UP)

oil_s = 40
for i in range(-3, 4):  # lamps: the outer six face the middle one, the middle one faces west (-x)
    turn = 0 if i == 0 else (pi / 2 if i > 0 else -pi / 2)
    c, s = np.cos(turn), np.sin(turn); R = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    o = np.array([0, i * SPREAD, H - .03])
    put('lamp', o, turn=turn)
    th = np.arange(oil_s) / oil_s * tau
    r, y = spout(th, 0, np.full(oil_s, .089), np.full(oil_s, .074))
    disc = np.vstack([np.stack([r * .985 * np.cos(th), r * .985 * np.sin(th), np.full(oil_s, .076)], -1), [[0, 0, .076]]]) @ R + o
    F = np.stack([np.arange(oil_s), (np.arange(oil_s) + 1) % oil_s, np.full(oil_s, oil_s), np.full(oil_s, oil_s)], 1)
    parts.append((disc, F, np.zeros((oil_s, 4, 2)), 1))
    p = np.array([(-.08, .074), (-.15, .084), (-.2, .1), (-.214, .128)]); n = 7
    a = np.arange(n) / n * tau
    W = np.stack([np.stack([x + .011 * np.cos(a) * (1, .9, .7, 1)[q], .011 * np.sin(a), z + .011 * np.cos(a) * (1, .6, .5, 0)[q]], -1) for q, (x, z) in enumerate(p)]) @ R + o
    F, U = faces(n, 3, (0, 0)); parts.append((W, F, U, 2))
    parts.append((np.vstack([W[-1], W[-1].mean(0)]), np.stack([np.arange(n), (np.arange(n) + 1) % n, np.full(n, n), np.full(n, n)], 1), np.zeros((n, 4, 2)), 2))

# discs are made of triangles written as quads with the middle twice
V, F, U, M, n = [], [], [], [], 0
for v, f, u, m in parts:
    v = v.reshape(-1, 3)
    for q, w in zip(f, u):
        tri = q[2] == q[3]
        F.append([int(a) + n for a in (q[:3] if tri else q)]); U += (w[:3] if tri else w).tolist(); M.append(m)
    V.append(v); n += len(v)
me = bpy.data.meshes.new('menorah')
me.from_pydata(np.vstack(V).tolist(), [], F)
me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(U).ravel())
for m in (GOLD, OIL, WICK): me.materials.append(m)
me.polygons.foreach_set('material_index', M); me.polygons.foreach_set('use_smooth', [True] * len(F))
ob = bpy.data.objects.new('menorah', me); sc.collection.objects.link(ob)
bb = np.vstack(V)
print('MENORAH tris', sum(len(f) - 2 for f in F), 'box', bb.min(0).round(3), bb.max(0).round(3))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'menorah-raw.glb'), export_format='GLB', export_image_format='AUTO', export_yup=True)

if PREVIEW:
    from mathutils import Vector
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.35, .3, .24, 1); bg.inputs[1].default_value = .5
    for p, e, s in (((3, -3, 4), 160, 1.5), ((3, 3, 2.5), 60, 1), ((-2, 0, 4), 60, 2)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s
        lo = bpy.data.objects.new('l', l); lo.location = p; lo.rotation_euler = (Vector((0, 0, 1.8)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    sc.cycles.samples = 48; sc.cycles.use_denoising = True
    for n, p, at, lens, res in (('full', (6.4, -1.6, 2.3), (0, 0, 1.55), 50, (900, 1100)), ('top', (2.2, -1.3, 3.5), (0, -.25, 2.75), 50, (1100, 800)), ('mid', (1.7, -.9, 1.7), (0, 0, 1.6), 40, (900, 1100)), ('base', (1.7, -.9, 1.0), (0, 0, .5), 45, (900, 800))):
        cam.location = p; cam.data.lens = lens; cam.rotation_euler = (Vector(at) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.filepath = os.path.join(OUT, f'prev-{n}.png'); bpy.ops.render.render(write_still=True)
