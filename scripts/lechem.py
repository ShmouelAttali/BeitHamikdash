"""Build one loaf of the Lechem HaPanim (public/models/lechem.glb) in Blender 5.x.

  blender -b --factory-startup --python scripts/lechem.py -- OUT_DIR
  node scripts/pack-metal.mjs OUT_DIR/lechem-raw.glb public/models/lechem.glb

1 unit = 1 amah. A thick sheet of dough, 10 x 5 tefachim, its two ends (2 tefachim each) folded up,
with a space between them (Rambam, Temidin uMusafin 5:9): 6 x 5 when folded. Soft at every edge, baked to a
golden crust: browner on the rims and the high places, paler in the folds, with dark blisters (it is
matzah, baked quickly on a hot wall) and a little flour. modelBox() gives it its exact measurements.
"""
import bpy, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from metalwork import make, new_scene, material

OUT = sys.argv[sys.argv.index('--') + 1]
W, H, L = 1, 7 / 24, 5 / 6     # between the folded ends, the height, the loaf's width
T = .042                      # half the thickness of the dough
R = .105                      # the fold's radius, at the middle of the dough
SIZE, SV, NU, NV = 1024, 512, 60, 9   # texture; the mesh round the section and along the loaf
END, ROUND = .11, .055        # an end's share of the texture along the loaf, and how deep its rounding is
VL = L - 2 * ROUND + 2 * END  # the texture's length along the loaf: over the ends too, so it does not stretch there
rng = np.random.default_rng(5)

def noise(u, v, nu, nv):
    """Smooth noise in 0..1 with nu x nv cells, the same after a full turn in u."""
    g = rng.random((nv + 2, nu))
    x, y = (u % 1) * nu, np.clip(v, 0, 1) * nv
    i, j = np.floor(x).astype(int), np.minimum(np.floor(y).astype(int), nv - 1)
    fx, fy = x - i, y - j
    fx, fy = fx ** 3 * (fx * (fx * 6 - 15) + 10), fy ** 3 * (fy * (fy * 6 - 15) + 10)
    a = g[j, i % nu] * (1 - fx) + g[j, (i + 1) % nu] * fx
    b = g[j + 1, i % nu] * (1 - fx) + g[j + 1, (i + 1) % nu] * fx
    return a * (1 - fy) + b * fy
def fbm(u, v, n, octaves):
    """Noise of several sizes, the largest with n cells to an amah both ways."""
    return sum(noise(u, v, max(2, round(n * PERI * 2 ** o)), max(2, round(n * VL * 2 ** o))) * .5 ** o for o in range(octaves)) / sum(.5 ** o for o in range(octaves))
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------- the section: the middle line of the dough (a U), then its outline ----------
wx, y0, y1 = W / 2 - T, T, H - T
arc = np.linspace(0, np.pi / 2, 24)
right = np.vstack([[[0, y0]], np.stack([wx - R + R * np.sin(arc), y0 + R - R * np.cos(arc)], 1), [[wx + .012, y1]]])
mid = np.vstack([right[::-1] * [-1, 1], right[1:]])
dist = np.r_[0, np.cumsum(np.hypot(*np.diff(mid, axis=0).T))]
LEN = dist[-1]
CAP = np.pi * T
PERI = 2 * LEN + 2 * CAP

def section(u):
    """Round the outline: along the outside, over a rim, back along the inside, over the other rim."""
    p = (u % 1) * PERI
    out, cap1, ins = p < LEN, (p >= LEN) & (p < LEN + CAP), (p >= LEN + CAP) & (p < 2 * LEN + CAP)
    s = np.where(out, p, np.where(cap1, LEN, np.where(ins, 2 * LEN + CAP - p, 0)))
    turn = np.where(out, 0, np.where(cap1, (p - LEN) / T, np.where(ins, np.pi, np.pi + (p - 2 * LEN - CAP) / T)))
    c = np.stack([np.interp(s, dist, mid[:, k]) for k in (0, 1)], -1)
    e = .02
    t = np.stack([np.interp(s + e, dist, mid[:, k]) - np.interp(s - e, dist, mid[:, k]) for k in (0, 1)], -1)
    t /= np.linalg.norm(t, axis=-1, keepdims=True)
    n = np.stack([t[..., 1], -t[..., 0]], -1)  # outwards, below and beside
    d = n * np.cos(turn)[..., None] + t * np.sin(turn)[..., None]
    return c, d, s, ins

g_thick, g_rim, g_end = (rng.integers(1 << 30) for _ in range(3))
def surface(u, v):
    """The loaf's form without its fine relief: uneven thickness, wavy rims and ends."""
    global rng
    keep = rng
    c, d, s, ins = section(u)
    q = np.abs(np.clip(v, 0, 1) - .5) * VL     # from the middle toward an end
    turn = np.clip((q - (L / 2 - ROUND)) / END, 0, 1) * np.pi / 2
    k = np.minimum(q, L / 2 - ROUND) + ROUND * np.sin(turn)
    z = .5 + np.sign(v - .5) * k / L
    round_ = np.cos(turn)
    rng = np.random.default_rng(g_thick); puff = fbm(u, v, 2.3, 2) - .5
    rng = np.random.default_rng(g_rim); wave = noise(u * 0 + .1 + .5 * (s > LEN / 2), v, 4, 5) - .5
    rng = np.random.default_rng(g_end); ends = noise(s / LEN * .8, (z > .5) * 1.0, 9, 1) - .5
    rng = keep
    up = step(LEN * .5 - .22, LEN * .5, np.abs(s - LEN / 2))
    t = T * (1 + .5 * puff) * round_
    x, y = c[..., 0] + d[..., 0] * t, c[..., 1] + d[..., 1] * t
    y = y + up * wave * .05 + (1 - up) * .012 * (1 + np.cos(np.pi * np.clip(c[..., 0] / wx, -1, 1))) * ins * round_
    return np.stack([x, (z - .5) * L + np.sign(z - .5) * ends * .045 * step(L * .28, L / 2, k), y], -1)

# ---------- the relief and the colour, straight on the texture ----------
u, v = np.meshgrid((np.arange(SIZE) + .5) / SIZE, (np.arange(SV) + .5) / SV)
_, _, s, ins = section(u)
rim = step(LEN * .5 - .07, LEN * .5, np.abs(s - LEN / 2))
end = step(VL / 2 - .2, VL / 2 - .06, np.abs(v - .5) * VL)
fold = np.exp(-((np.abs(s - LEN / 2) - (wx - R + R * np.pi / 4)) / .06) ** 2)
big, middle, fine, grain = fbm(u, v, 2.8, 3), fbm(u, v, 8, 3), fbm(u, v, 31, 3), rng.random((SV, SIZE))

def blisters(count, lo, hi):
    """Bubbles in the crust: (height 0..1, how scorched 0..1)."""
    h, burn = np.zeros((SV, SIZE)), np.zeros((SV, SIZE))
    for _ in range(count):
        cu, cv, r = rng.random(), rng.random(), lo + (hi - lo) * rng.random() ** 2.2
        a, sq, dark = rng.random() * np.pi, rng.uniform(.65, 1), rng.random() ** 1.3
        ku, kv = int(r / PERI * SIZE * 1.7) + 2, int(r / VL * SV * 1.7) + 2
        iu, iv = np.arange(-ku, ku + 1), np.arange(-kv, kv + 1)
        ci, cj = int(cu * SIZE), int(cv * SV)
        iv = iv[(iv + cj >= 0) & (iv + cj < SV)]
        X, Y = np.meshgrid(iu / SIZE * PERI, iv / SV * VL)
        at = np.ix_(iv + cj, (iu + ci) % SIZE)
        q = np.hypot(X * np.cos(a) + Y * np.sin(a), (Y * np.cos(a) - X * np.sin(a)) / sq) / r + (middle[at] - .5) * .9
        h[at] = np.maximum(h[at], np.clip(1 - q * q, 0, 1) ** 1.3 * min(1, r / hi + .25))
        burn[at] = np.maximum(burn[at], step(1.0, .15, q) * dark)
    return h, burn
h1, b1 = blisters(85, .012, .05)
h2, b2 = blisters(500, .004, .013)

relief = .010 * h1 + .0035 * h2 + .012 * (middle - .5) + .0045 * (fine - .5) + .0006 * grain
bake = np.clip(.40 + .55 * (big - .5) + .5 * (middle - .5) + .4 * (fine - .5) + .26 * rim + .10 * end - .20 * fold * ins + .14 * h1, 0, 1)
stops = np.array([0, .3, .55, .78, 1.0])
crust = np.array([(246, 216, 150), (239, 194, 114), (226, 166, 82), (202, 132, 58), (164, 98, 44)], float)
col = np.stack([np.interp(bake, stops, crust[:, k]) for k in range(3)], -1)
scorch = np.clip(.7 * b1 * step(.5, .75, middle + .35 * b1) + .5 * b2, 0, .7)[..., None]
col = col * (1 - scorch) + np.array([112, 64, 30]) * scorch
flour = (step(.52, .8, fbm(u, v, 4, 4)) * step(.4, .7, fine) * .15)[..., None]
col = col * (1 - flour) + np.array([247, 236, 212]) * flour
col *= (1 + .16 * (fine - .5) + .07 * (grain - .5))[..., None]

du = (np.roll(relief, -1, 1) - np.roll(relief, 1, 1)) / (2 * PERI / SIZE)
dv = np.gradient(relief, VL / SV, axis=0)
nor = np.stack([-du, -dv, np.ones_like(du)], -1)
nor = nor / np.linalg.norm(nor, axis=-1, keepdims=True) * .5 + .5
rough = np.clip(.86 - .16 * bake + .1 * flour[..., 0], 0, 1)

# ---------- the mesh ----------
sc = new_scene()
# rows closer together at the rounded ends
r = np.linspace(0, END / VL, 6)
vs = np.r_[r, np.linspace(END / VL, 1 - END / VL, NV)[1:-1], 1 - r[::-1]]
# columns closer together over the rims and round the folds
dens = np.linspace(0, 1, 4001)
_, _, ss, _ = section(dens)
bend = np.abs(np.abs(ss - LEN / 2) - (wx - R + R * np.pi / 4)) < .1
w = 1 + 3.0 * ((dens * PERI > LEN) & (dens * PERI < LEN + CAP) | (dens * PERI > 2 * LEN + CAP)) + 1.2 * bend
cum = np.r_[0, np.cumsum((w[1:] + w[:-1]) / 2)]
us = np.interp(np.linspace(0, 1, NU + 1), cum / cum[-1], dens)
U, V = np.meshgrid(us, vs)
P = surface(np.minimum(U, 1 - 1e-9), V)
P[:, -1] = P[:, 0]
n = NU + 1
i, j = (a.ravel() for a in np.meshgrid(np.arange(len(vs) - 1), np.arange(NU), indexing='ij'))
F = np.stack([i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j], 1)
UV = np.stack([U, V], -1).reshape(-1, 2)[F]

def image(kind, rgb, srgb):
    img = bpy.data.images.new(f'lechem-{kind}', SIZE, SV, alpha=False)
    if not srgb: img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.dstack([np.clip(rgb, 0, 1), np.ones((SV, SIZE))]).astype(np.float32).ravel())
    img.filepath_raw = os.path.join(OUT, f'lechem-{kind}.png'); img.file_format = 'PNG'; img.save()
    return img
m, b = material('lechem', (1, 1, 1), .8, 0)
nt = m.node_tree
def tex(img):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
    return t.outputs[0]
nt.links.new(tex(image('color', col / 255, True)), b.inputs['Base Color'])
sep = nt.nodes.new('ShaderNodeSeparateColor')
nt.links.new(tex(image('orm', np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1), False)), sep.inputs[0])
nt.links.new(sep.outputs[1], b.inputs['Roughness']); nt.links.new(sep.outputs[2], b.inputs['Metallic'])
nm = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tex(image('normal', nor, False)), nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])

ob = make('lechem', [(P, F, UV, 0)], [m])
# the texture's seam must not show in the shading: its two edges share their normals
import bmesh
bm = bmesh.new(); bm.from_mesh(ob.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
vol = bm.calc_volume(signed=True)
if vol < 0: print('LECHEM faces look inward: flipping'); bmesh.ops.reverse_faces(bm, faces=bm.faces)
bm.to_mesh(ob.data); bm.free()
print('LECHEM tris', sum(len(p.vertices) - 2 for p in ob.data.polygons), 'volume', vol, P.reshape(-1, 3).min(0).round(3), P.reshape(-1, 3).max(0).round(3))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'lechem-raw.glb'), export_format='GLB', export_yup=True)

if '--preview' in sys.argv:
    from mathutils import Vector
    bg = next(k for k in sc.world.node_tree.nodes if k.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.6, .58, .55, 1); bg.inputs[1].default_value = .6
    l = bpy.data.lights.new('l', 'AREA'); l.energy = 60; l.size = 1
    lo = bpy.data.objects.new('l', l); lo.location = (1.5, -2, 2.2); lo.rotation_euler = (-Vector(lo.location)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (1.1, -2.1, 1.35); cam.data.lens = 50
    cam.rotation_euler = (Vector((0, 0, .1)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.view_settings.view_transform = 'Standard'
    sc.cycles.samples = 32; sc.render.resolution_x, sc.render.resolution_y = 900, 700
    sc.render.filepath = os.path.join(OUT, 'prev-lechem.png'); bpy.ops.render.render(write_still=True)
