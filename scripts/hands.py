"""Build the people's hands (public/models/hands.glb) in Blender 5.x: one right hand in each pose.

  blender -b --factory-startup --python scripts/hands.py -- OUT_DIR
  node scripts/pack-hands.mjs OUT_DIR/hands-raw.glb public/models/hands.glb

1 unit = 1 amah; the wrist at the origin, the fingers toward -z, the palm down (-y), the thumb at -x.
The left hand is its mirror (scenario/hands.ts). Each hand is a solid worked out from its bones (cones
joined softly, like flesh over them), then cut down to about 2,400 triangles. The colours are only
light and shade over the skin colour, which each person brings: paler palm, redder knuckles, nails.
"""
import bpy, sys, os
import numpy as np
import openvdb

OUT = sys.argv[sys.argv.index('--') + 1]
TRIS, VOX = 2300, .0026
LO, HI = np.array([-.25, -.19, -.40]), np.array([.12, .08, .12])
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)

# ---------- shapes: the distance from points P (n, 3) ----------
def cone(P, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
def blob(P, c, r):
    r = np.asarray(r, float); q = (P - np.asarray(c)) / r
    k = np.linalg.norm(q, axis=1); return (k - 1) * r.min() * np.clip(k, .6, 1.2)
def join(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

# ---------- the bones ----------
# index, middle, ring, little: the knuckle's place, the three lengths, the radii at the joints
KN = [(-.0560, .002, -.176), (-.0185, .006, -.186), (.0190, .003, -.178), (.0530, -.004, -.160)]
LEN = [(.076, .047, .036), (.083, .053, .038), (.077, .050, .037), (.060, .036, .033)]
RAD = [(.0215, .0186, .0164, .0138), (.0220, .0190, .0168, .0142), (.0210, .0180, .0160, .0136), (.0190, .0160, .0143, .0122)]
# each pose: per finger (how far to the side, then the bend at each joint), and the thumb's three
# directions with the way its nail looks
POSES = {
    'relaxed': ([(.05, .30, .42, .24), (.015, .38, .50, .28), (-.02, .45, .56, .30), (-.07, .50, .58, .30)],
                [(-.55, -.42, -.72), (-.18, -.36, -.92), (.02, -.30, -.95)], (-.8, .5, -.2)),
    'open': ([(.13, .04, .08, .05), (.03, .03, .07, .05), (-.06, .05, .09, .06), (-.18, .07, .11, .07)],
             [(-.70, -.24, -.67), (-.52, -.12, -.84), (-.42, -.05, -.90)], (-.35, .9, 0)),
    # Birkat Kohanim: index and middle together, a wide gap, ring and little together
    'bless': ([(.085, .02, .04, .03), (.125, .02, .04, .03), (-.135, .02, .04, .03), (-.085, .03, .05, .03)],
              [(-.64, -.12, -.76), (-.82, -.03, -.57), (-.88, .02, -.48)], (-.1, 1, 0)),
    'point': ([(.02, .04, .06, .04), (.0, 1.25, 1.72, .95), (-.01, 1.32, 1.75, .95), (-.03, 1.38, 1.70, .95)],
              [(-.33, -.72, -.60), (.25, -.50, -.83), (.85, -.15, -.50)], (.1, -.85, -.50)),
    # closed round a stick (a handle about 1/10 amah thick) lying across the palm
    'grip': ([(.03, .92, 1.34, .72), (.0, .98, 1.36, .74), (-.02, 1.05, 1.36, .74), (-.05, 1.12, 1.32, .72)],
             [(-.33, -.78, -.42), (.08, -.66, -.75), (.54, -.43, -.76)], (-.2, -.85, -.45)),
}

def bones(pose):
    fs, th, nail = POSES[pose]
    out = []
    for i, (side, *bend) in enumerate(fs):
        f = np.array([-np.sin(side), 0, -np.cos(side)]); up = np.array([0, 1., 0])
        p = np.array(KN[i], float); pts = [p]; ups = []; a = 0
        for l, b in zip(LEN[i], bend):
            a += b; d = np.cos(a) * f - np.sin(a) * up
            p = p + l * d; pts.append(p); ups.append(np.cos(a) * up + np.sin(a) * f)
        out.append((pts, ups, RAD[i]))
    p = np.array([-.034, -.014, -.022]); pts = [p]; ups = []
    for d, l in zip(th, (.078, .060, .046)):
        d = unit(d); p = p + l * d; pts.append(p)
        n = np.asarray(nail, float); ups.append(unit(n - (n @ d) * d))
    return out, (pts, ups, (.0270, .0225, .0196, .0160))

def solid(P, pose):
    fs, th = bones(pose)
    d = np.full(len(P), 9.)
    # the wrist, wider than thick, up into the sleeve
    for x in (-.024, .024): d = join(d, cone(P, (x, .002, .12), (x * .92, .0, -.012), .037, .032), .022)
    # the four long bones of the hand, and the flesh of the palm
    for i, k in enumerate(KN): d = join(d, cone(P, ((i - 1.5) * .021, .002, -.015), k, .025, .0215), .020)
    d = join(d, blob(P, (.0, -.012, -.105), (.060, .018, .075)), .018)
    d = join(d, cone(P, (.040, -.010, -.030), (.050, -.010, -.125), .023, .019), .020)
    pts, ups, r = th
    d = join(d, cone(P, pts[0], pts[1], .031, r[1] * 1.06), .024)
    thumb = join(cone(P, pts[1], pts[2], r[1], r[2] * .95), cone(P, pts[2], pts[3], r[2], r[3]), .005)
    thumb = join(thumb, cone(P, pts[2] - ups[2] * .004, pts[3] - ups[2] * .003, r[2] * .9, r[3] * 1.04), .006)
    rest = thumb
    for pts, ups, r in fs:
        d = join(d, cone(P, pts[0], pts[0] + (pts[1] - pts[0]) * .55, r[0], (r[0] + r[1]) / 2), .013)
        f = cone(P, pts[0], pts[1], r[0], r[1] * .96)
        f = join(f, blob(P, pts[1] + ups[0] * .0015, (r[1] * 1.04,) * 3), .006)  # the knuckle
        f = join(f, cone(P, pts[1], pts[2], r[1], r[2] * .98), .005)
        f = join(f, cone(P, pts[2], pts[3], r[2], r[3]), .004)
        f = join(f, cone(P, pts[2] * .4 + pts[3] * .6 - ups[2] * .0035, pts[3] - ups[2] * .001, r[3] * .98, r[3] * .95), .005)  # the pad
        rest = join(rest, f, .0022)
    d = join(d, rest, .0045)
    # knuckles stand out on the back of the hand
    for pts, ups, r in fs: d = join(d, blob(P, pts[0] + np.array([0, .006, .002]), (.0165,) * 3), .010)
    return d

def colour(P, N, pose):
    fs, th = bones(pose)
    c = np.tile([.86, .86, .86], (len(P), 1))
    near = lambda q, w: np.exp(-(np.linalg.norm(P - q, axis=1) / w) ** 2)[:, None]
    # the palm side is paler and pinker
    inner = np.zeros(len(P)); best = np.full(len(P), 9.)
    for pts, ups, r in fs + [th]:
        for a, b, u in zip(pts[:-1], pts[1:], ups):
            q = cone(P, a, b, 0, 0); m = q < best; best[m] = q[m]; inner[m] = -(N[m] @ u)
    palm = (P[:, 2] > -.165) & (best > .012); inner[palm] = -N[palm, 1]
    k = np.clip(inner * 1.2 + .1, 0, 1)[:, None] * np.clip((.03 - P[:, 2]) / .05, 0, 1)[:, None]
    c = c * (1 - k) + np.array([1., .93, .90]) * k
    for pts, ups, r in fs + [th]:
        for j in (0, 1, 2):  # redder over the joints, a dark line inside them
            back = np.clip(N @ ups[min(j, 2)], 0, 1)[:, None]
            c *= 1 - near(pts[j] + ups[min(j, 2)] * r[j], .013) * back * [.05, .17, .19]
            if j: c *= 1 - near(pts[j] - ups[j] * r[j], .006) * (1 - back) * [.16, .22, .22]
        c *= 1 - near(pts[3], .013) * [.0, .09, .08]
    # shade where flesh is close on the outside
    ao = np.ones(len(P))
    for h, w in ((.006, .45), (.014, .55)): ao -= w * np.clip(1 - solid(P + N * h, pose) / h, 0, 1)
    return np.clip(c * (.45 + .55 * np.clip(ao, 0, 1))[:, None], 0, 1)

def nail(a, b, up, r):
    """A little curved plate on the back of the last joint."""
    d = unit(b - a); s = np.cross(d, up); n, m = 7, 6
    V = []
    for i in range(m + 1):
        t = i / m
        w = r * .80 * min(1, (1 - (2 * t - 1) ** 6) ** .5+ .5)
        for j in range(n + 1):
            x = (j / n * 2 - 1)
            y = .55 + .56 * np.sqrt(max(0, 1 - (x * .80) ** 2))
            V.append(b - d * r * (1.05 - 1.72 * t) + s * x * w + up * (r * (y - .035 * (1 if 0 < i < m and 0 < j < n else 4)) - .10 * r * t * t))
    F = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(m) for j in range(n)]
    V, F = np.array(V), np.array(F)
    q = V[F[len(F) // 2]]
    if np.cross(q[1] - q[0], q[2] - q[0]) @ up < 0: F = F[:, ::-1]
    return V, F, np.tile([1., .93, .89], (len(V), 1))

blend = lambda V: np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)  # ours (y up) to Blender's (z up)
back = lambda V: np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
bpy.ops.wm.read_factory_settings(use_empty=True)
n = np.ceil((HI - LO) / VOX).astype(int)
G = np.stack(np.meshgrid(*[LO[i] + VOX * np.arange(n[i]) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
for pose in POSES:
    grid = openvdb.FloatGrid(9.)
    grid.copyFromArray(solid(G, pose).reshape(n).astype(np.float32))
    V, Q = grid.convertToQuads(0.)
    V = V * VOX + LO
    V = blend(V)
    me = bpy.data.meshes.new(pose); me.from_pydata(V.tolist(), [], Q.tolist()); me.update()
    ob = bpy.data.objects.new(pose, me); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = TRIS / (len(Q) * 2)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    me = ob.data
    P = back(np.array([v.co for v in me.vertices]))
    # the true normals, from the solid itself, and the wrist's end left open
    e = 1e-3; N = np.stack([solid(P + e * u, pose) - solid(P - e * u, pose) for u in np.eye(3)], 1)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    F = [tuple(f.vertices) for f in me.polygons]
    T = np.array([f[:3] for f in F]); out = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (out * N[T[:, 0]]).sum() < 0: F = [f[::-1] for f in F]
    F = [f for f in F if min(P[i][2] for i in f) < .105]
    C = colour(P, N, pose)
    fs, th = bones(pose)
    for pts, ups, r in fs + [th]:
        v, f, col = nail(pts[2], pts[3], ups[2], r[3]); k = len(P)
        nn = np.tile(ups[2], (len(v), 1)) + (v - v.mean(0)) * 25
        P, C, N = np.vstack([P, v]), np.vstack([C, col]), np.vstack([N, nn / np.linalg.norm(nn, axis=1, keepdims=True)])
        F += [tuple(int(i) + k for i in q) for q in f]
    new = bpy.data.meshes.new('hand-' + pose); new.from_pydata(blend(P).tolist(), [], F)
    new.polygons.foreach_set('use_smooth', [True] * len(F))
    new.normals_split_custom_set_from_vertices(blend(N).tolist())
    at = new.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.hstack([C, np.ones((len(C), 1))]).ravel())
    new.color_attributes.active_color = at
    ob.data = new; ob['pose'] = pose
    print(pose, len(P), 'points', sum(len(f) - 2 for f in F), 'triangles', 'tip', P[:, 2].min().round(3))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'hands-raw.glb'), export_extras=True, export_vertex_color='ACTIVE', export_materials='NONE', export_animations=False)
