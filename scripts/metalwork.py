"""Shared by the Blender scripts that make beaten gold and silver (menorah.py, tools.py).

A piece is a surface P(theta, s) with its relief (the height of almonds, flutes, hammer marks).
A dense copy with the relief is baked onto a light copy as a normal map and darker crevices.
"""
import bpy, os
import numpy as np
from math import tau

rng = np.random.default_rng(18)
GOLD_COLOURS = ((242, 193, 90), (128, 78, 22), .17)  # metal, its crevices, roughness
SILVER_COLOURS = ((223, 227, 232), (92, 92, 98), .2)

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

def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.world = bpy.data.worlds.new('w')
    return sc

def bake_metal(name, out, size, low, high, colours):
    """Bake the parts `high` onto `low` (as make() takes them): colour, occlusion-roughness-metal and normal images."""
    sc = bpy.context.scene
    mat = bpy.data.materials.new('bake')
    if not mat.node_tree: mat.use_nodes = True
    lo = make('low', low, [mat]); hi = make('high', high)
    def bake(kind, samples):
        img = bpy.data.images.new(kind, size, size, alpha=False, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        n = mat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img
        mat.node_tree.nodes.active = n
        sc.cycles.samples = samples
        for o in bpy.data.objects: o.select_set(o in (lo, hi))
        bpy.context.view_layer.objects.active = lo
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.014, max_ray_distance=.04, margin=5)
        a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a)
        return a.reshape(size, size, 4)
    sc.world.light_settings.distance = .06
    nor, ao = bake('NORMAL', 4), bake('AO', 48)[..., 0]
    for o in (lo, hi): bpy.data.objects.remove(o)
    def image(kind, rgb, srgb):
        img = bpy.data.images.new(f'{name}-{kind}', size, size, alpha=False)
        if not srgb: img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(np.dstack([rgb, np.ones((size, size))]).astype(np.float32).ravel())
        img.filepath_raw = os.path.join(out, f'{name}-{kind}.png'); img.file_format = 'PNG'; img.save()
        return img
    bright, deep, r0 = np.array(colours[0]) / 255, np.array(colours[1]) / 255, colours[2]
    cav = np.clip(ao, 0, 1)[..., None] ** 1.2
    rough = np.clip(r0 + .33 * (1 - cav[..., 0]), 0, 1)
    return (image('color', deep + (bright - deep) * cav, True),
            image('orm', np.stack([np.ones_like(rough), rough, np.ones_like(rough)], -1), False),
            image('normal', nor[..., :3], False))

def material(name, base, r, metal):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = metal
    return m, b

def metal(name, color, orm, normal):
    m, b = material(name, (1, 1, 1), 1, 1)
    nt = m.node_tree
    def tex(img):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
        return n.outputs[0]
    nt.links.new(tex(color), b.inputs['Base Color'])
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex(orm), sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs['Roughness']); nt.links.new(sep.outputs[2], b.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex(normal), nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m
