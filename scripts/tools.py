"""Build the vessels the player holds (public/models/kuz, kaf, mizrak, chatzotzrah .glb) in Blender 5.x:

  blender -b --factory-startup --python scripts/tools.py -- OUT_DIR [preview]
  for n in kuz kaf mizrak chatzotzrah: node scripts/pack-metal.mjs OUT_DIR/$n-raw.glb public/models/$n.glb

1 unit = 1 amah. Same size, origin and direction as the simple ones in the code, which stay as stand-ins.
 - kuz: "like a large kiton of gold" (Tamid 3:6); kaf: the gold spoon of the ketoret;
   mizrak: the bowl for the blood; chatzotzrah: beaten of one piece of silver (Bamidbar 10:2;
   Rambam, Klei HaMikdash 3:5).
ASSUMPTIONS: the outlines, the handles, and the ornament (flutes, beads and lines; no source describes any).
"""
import bpy, sys, os
import numpy as np
from math import pi, tau

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from metalwork import GOLD_COLOURS, SILVER_COLOURS, bake_metal, faces, grid, hammer, lathe, make, metal, new_scene, ring, smooth

args = sys.argv[sys.argv.index('--') + 1:]
OUT, PREVIEW = args[0], 'preview' in args

def toward(th, a, w):
    """1 in direction a, fading over w radians."""
    return np.exp(-(((th - a + pi) % tau - pi) / w) ** 2)
def bump(x, at, w): return np.exp(-((x - at) / w) ** 2)
def between(x, a, b, soft): return np.clip((x - a) / soft, 0, 1) * np.clip((b - x) / soft, 0, 1)
def flutes(th, n): return np.abs(np.cos(th * n / 2)) ** .6  # rounded ribs with fine grooves between
def beads(th, n, x, at, w):
    return np.sqrt(np.clip(1 - (ring(th, n) * 2) ** 2 - ((x - at) / w) ** 2, 0, 1))
def outside(s, P):
    """1 on the outer face: up to the highest ring of the piece."""
    top = np.argmax(P[..., 2].max(1))
    return (np.arange(len(P)) <= top)[:, None]

def middle(P, r=.07):
    """0 at the middle of a round floor, where the marks would crowd together."""
    return np.clip(np.hypot(P[..., 0], P[..., 1]) / r - .35, 0, 1)

def sweep(pts, radii, flat=1.0, dense=1.0):
    """A bar along a path in the plane x-z; radii: [(s, radius)]; flat: how wide it is sideways;
    dense: over 1, closer rings toward the end."""
    d, p = smooth(pts, 4)
    rs, rr = smooth(radii, 2)[1].T
    q = lambda s: 1 - (1 - s) ** dense
    at = lambda s: np.stack([np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])], -1)
    def f(th, s):
        s = q(s); c = at(s); tg = at(np.clip(s + 1e-3, 0, 1)) - at(np.clip(s - 1e-3, 0, 1))
        tg /= np.linalg.norm(tg, axis=-1, keepdims=True)
        r = np.interp(s, rs, rr)
        a, b = r * np.cos(th), r * np.sin(th) * flat
        return np.stack([c[..., 0] - tg[..., 1] * a, -b, c[..., 1] + tg[..., 0] * a], -1)
    return f

d_round, d_bar, d_long = hammer(12, 7, 110), hammer(3, 9, 40), hammer(5, 40, 260)

# ---------- the kuz: a jug with a pouring lip toward +x and a handle ----------
def lip(th, s, r, y):
    k = toward(th, 0, .42) * np.clip((y - .385) / .06, 0, 1) ** 1.3
    return r + .062 * k, y + .012 * k
kuz_body = lathe([(.001, .012), (.085, .012), (.092, 0), (.112, 0), (.118, .008), (.112, .02), (.1, .03), (.122, .052), (.152, .1), (.165, .16), (.16, .215), (.136, .272), (.096, .318), (.07, .348), (.062, .385), (.066, .418), (.082, .444), (.09, .452), (.088, .46), (.08, .458), (.064, .436), (.055, .4), (.054, .37), (.06, .345), (.04, .33), (.001, .33)], lip)
def kuz_d(th, s, P):
    y = P[..., 2]; o = outside(s, P)
    belly = between(y, .04, .225, .03)
    return o * (.006 * flutes(th, 20) * belly + .0045 * beads(th, 36, y, .248, .009) + .0035 * bump(y, .266, .004) + .0035 * bump(y, .232, .004)
                + .004 * bump(y, .352, .006)) + .0009 * d_round(th, s, 1) * (1 - belly * o) * middle(P)
kuz_handle = sweep([(-.06, .415), (-.11, .447), (-.18, .44), (-.222, .37), (-.215, .29), (-.178, .225), (-.14, .19)], [(0, .01), (.12, .016), (.5, .0135), (.85, .014), (1, .02)], 1.35)
def bar_d(th, s, P): return .003 * bump((th / tau + .5) % 1 - .5, 0, .07) + .0007 * d_bar(th, s, 1)

# ---------- the kaf: a shallow bowl with a handle toward +x ----------
kaf_bowl = lathe([(.001, .006), (.06, .006), (.066, 0), (.082, 0), (.086, .008), (.13, .022), (.178, .05), (.21, .086), (.22, .102), (.23, .106), (.23, .114), (.222, .118), (.21, .108), (.19, .078), (.15, .05), (.1, .034), (.001, .028)])
def kaf_d(th, s, P):
    r, y = np.hypot(P[..., 0], P[..., 1]), P[..., 2]; o = outside(s, P)
    side = between(r, .09, .208, .025)
    return o * .0055 * flutes(th, 28) * side + .0008 * d_round(th, s, 1) * (1 - side * o) * middle(P)
kaf_handle = sweep([(.202, .078), (.26, .108), (.36, .122), (.46, .108), (.56, .098), (.64, .106)], [(0, .015), (.12, .018), (.3, .0135), (.72, .0135), (.78, .02), (.82, .014), (.86, .019), (.92, .029), (.965, .029), (1, .024), (1, .001)], 1.25, 1.6)

# ---------- the mizrak: a deep silver bowl (inside as the simple one: the blood sits in it) ----------
mizrak_bowl = lathe([(.001, .008), (.088, .008), (.094, 0), (.112, 0), (.118, .008), (.112, .02), (.108, .026), (.15, .046), (.194, .084), (.22, .135), (.236, .185), (.248, .194), (.25, .203), (.24, .208), (.226, .2), (.212, .168), (.186, .1), (.15, .056), (.09, .034), (.001, .028)])
def mizrak_d(th, s, P):
    y = P[..., 2]; o = outside(s, P)
    side = between(y, .03, .135, .02)
    return o * (.006 * flutes(th, 24) * side + .004 * beads(th, 60, y, .16, .0085) + .003 * bump(y, .146, .0035) + .003 * bump(y, .174, .0035)) + .0011 * d_round(th, s, 1) * (1 - side * o) * middle(P)

# ---------- the chatzotzrah: a straight silver trumpet, made standing and laid along +x ----------
def tube_r(z): return .0165 + .004 * z / .95 + (z / .95) ** 6 * .1
Z = np.linspace(.03, .945, 34)
knop = lambda z: sum(h * bump(z, c, w) for c, h, w in ((.05, .008, .008), (.3, .009, .011), (.56, .009, .011), (.57, 0, 1), (.745, .008, .01)))
horn_pts = [(.001, .03), (.007, .004), (.02, -.014), (.028, -.022), (.033, -.02), (.033, -.012), (.022, .004)] + [(tube_r(z), z) for z in Z] + [(.126, .95), (.13, .956), (.126, .963), (.116, .958), (.092, .93), (.062, .885), (.042, .84), (.028, .78), (.016, .7), (.001, .69)]
horn_up = lathe(horn_pts, lambda th, s, r, y: (r + knop(y) * (r > .0155) * (s < .55), y))
def horn(th, s):
    P = horn_up(th, s)
    return np.stack([P[..., 2], P[..., 1], -P[..., 0]], -1)
def horn_d(th, s, P):
    x = P[..., 0]; r = np.hypot(P[..., 1], P[..., 2])
    o = s < .53
    lines = sum(bump(x, c, .0022) for c in (.275, .325, .535, .585, .722, .768, .875, .89))
    return o * (.0022 * lines + .004 * beads(th, 48, x, .925, .009)) + .0009 * d_long(th, s, 1)

G, S = GOLD_COLOURS, SILVER_COLOURS
TOOLS = {  # name: colours, [(surface, relief, band of the texture, light grid)]
    'kuz': (G, [(kuz_body, kuz_d, (.005, .855), (56, 44)), (kuz_handle, bar_d, (.865, .995), (10, 20))]),
    'kaf': (G, [(kaf_bowl, kaf_d, (.005, .795), (44, 28)), (kaf_handle, bar_d, (.805, .995), (14, 40))]),
    'mizrak': (S, [(mizrak_bowl, mizrak_d, (.005, .995), (48, 32))]),
    'chatzotzrah': (S, [(horn, horn_d, (.005, .995), (24, 110))]),
}
for name, (colours, pieces) in TOOLS.items():
    sc = new_scene()
    low, high, final = [], [], []
    for i, (f, d, band, (nt, ns)) in enumerate(pieces):
        off = np.array([0, i * 1.0, 0])
        F, U = faces(nt, ns, band)
        P = grid(f, nt, ns)
        low.append((P + off, F, U, 0)); final.append((P, F, U, 0))
        hs = 900 if name == 'chatzotzrah' else 460
        F, U = faces(720, hs, band)
        high.append((grid(f, 720, hs, d) + off, F, U, 0))
    images = bake_metal(name, OUT, 1024, low, high, colours)
    ob = make(name, final, [metal(name, *images)])
    bb = np.vstack([p[0].reshape(-1, 3) for p in final])
    print('TOOL', name, 'tris', sum(len(p[1]) * 2 for p in final), bb.min(0).round(3), bb.max(0).round(3))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}-raw.glb'), export_format='GLB', export_yup=True)
    if PREVIEW:
        from mathutils import Vector
        bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
        bg.inputs[0].default_value = (.5, .45, .4, 1); bg.inputs[1].default_value = .6
        for p, e, s in (((1.2, -1.2, 1.5), 25, .6), ((-1, -1, .8), 9, .6), ((0, 1.2, 1.4), 14, 1)):
            l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s
            lo = bpy.data.objects.new('l', l); lo.location = p; lo.rotation_euler = (-Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
        cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
        c = Vector(((bb.min(0) + bb.max(0)) / 2).tolist()); size = float((bb.max(0) - bb.min(0)).max())
        cam.location = c + Vector((.25, -1, .62)).normalized() * size * 2.1; cam.data.lens = 60
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.cycles.samples = 32; sc.cycles.use_denoising = True
        sc.render.resolution_x, sc.render.resolution_y = 800, 700
        sc.render.filepath = os.path.join(OUT, f'prev-{name}.png'); bpy.ops.render.render(write_still=True)
