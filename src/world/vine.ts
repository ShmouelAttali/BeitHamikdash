import {
  BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, LOD, Mesh, MeshBasicMaterial, Object3D,
  Shape, ShapeGeometry, SphereGeometry, TubeGeometry, Vector3, type Material,
} from 'three';

/** How far (in amot) the grapes are still drawn round. */
const GRAPES_NEAR = 45;

/**
 * The golden vine over the entrance of the Heichal (Middot 3:8): "A vine of gold stood at the
 * entrance of the Heichal, trained on poles. Whoever gave a leaf, a grape or a cluster brought
 * it and hung it there." So: gold poles across the wall above the door, and a vine whose
 * trunks rise either side of the door and spread along them, heavy with leaves and clusters.
 * ASSUMPTION: the poles' number and height, and where the trunks stand.
 *
 * The wall faces east (+X) at `wallX`; the door is centred at z = `c`.
 */
export function buildGoldVine(o: { wallX: number; floor: number; c: number; gold: Material }): Group {
  const g = new Group();
  const { wallX, floor, c, gold } = o;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = (d: number) => wallX + d; // distance out from the wall face

  // the poles (kelonsot), each held off the wall by brackets
  const poleY = [floor + 22, floor + 24.6, floor + 27.2];
  const half = 13;
  const poleGeo = new CylinderGeometry(0.1, 0.1, half * 2, 12);
  poleGeo.rotateX(Math.PI / 2);
  const bracket = new CylinderGeometry(0.06, 0.06, 0.9, 8);
  bracket.rotateZ(Math.PI / 2);
  for (const y of poleY) {
    const pole = new Mesh(poleGeo, gold);
    pole.position.set(out(0.9), y, c);
    pole.castShadow = true;
    g.add(pole);
    for (let z = -half + 1; z <= half - 1; z += 4) {
      const b = new Mesh(bracket, gold);
      b.position.set(out(0.45), y, c + z);
      g.add(b);
    }
  }

  // canes: two trunks from the floor either side of the door frame, which climb to the poles
  // and run along each of them toward the middle and past it, winding over and under
  const canes: { curve: CatmullRomCurve3; r0: number; r1: number }[] = [];
  const leafAt: { p: Vector3; t: Vector3 }[] = [];
  for (const side of [-1, 1]) {
    const tz = c + side * 8;
    const trunk: Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const y = floor + (i / 14) * 22.5;
      trunk.push(new Vector3(out(0.55 + 0.25 * Math.sin(i * 1.3)), y, tz + 0.35 * Math.sin(i * 0.9 + side)));
    }
    canes.push({ curve: new CatmullRomCurve3(trunk), r0: 0.32, r1: 0.16 });
    for (const [k, y] of poleY.entries()) {
      const pts: Vector3[] = [];
      // up from the trunk to the pole, then along it
      const start = tz;
      const end = c - side * (half - 1 - k * 1.5);
      pts.push(new Vector3(out(0.6), y - (k === 0 ? 0.5 : 2.6) , tz + side * 0.1));
      const n = 34;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const z = start + (end - start) * t;
        const a = t * Math.PI * 2 * 5 + k;
        pts.push(new Vector3(out(0.9 + Math.cos(a) * 0.22), y + Math.sin(a) * 0.22, z));
      }
      const curve = new CatmullRomCurve3(pts);
      canes.push({ curve, r0: 0.14, r1: 0.05 });
      for (let i = 0; i < 70; i++) {
        const t = 0.04 + (i / 70) * 0.94;
        leafAt.push({ p: curve.getPointAt(t), t: curve.getTangentAt(t) });
      }
    }
    for (let i = 0; i < 14; i++) {
      const curve = canes[canes.length - 4].curve;
      const t = 0.15 + (i / 14) * 0.8;
      leafAt.push({ p: curve.getPointAt(t), t: curve.getTangentAt(t) });
    }
  }
  for (const cn of canes) {
    const m = new Mesh(taperedTube(cn.curve, cn.r0, cn.r1, 160, 10), gold);
    m.castShadow = true;
    g.add(m);
  }

  // leaves: five-lobed vine leaves, hung all along the canes and facing out
  const leafGeo = vineLeaf();
  const leafGold = gold.clone();
  leafGold.side = DoubleSide; // thin leaves, seen from either side
  const leaves = new InstancedMesh(leafGeo, leafGold, leafAt.length);
  const grapeGeo = new SphereGeometry(0.075, 10, 8);
  const clusters: Vector3[] = [];
  const dummy = new Object3D();
  leafAt.forEach(({ p, t }, i) => {
    dummy.position.copy(p).add(new Vector3(0.15 + rnd() * 0.2, (rnd() - 0.5) * 0.5, 0));
    // face mostly east, tipped and turned a little each
    dummy.rotation.set((rnd() - 0.5) * 0.9, Math.PI / 2 + (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 1.2 + Math.atan2(t.y, t.z) * 0.3);
    dummy.scale.setScalar(0.75 + rnd() * 0.5);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    if (i % 5 === 1) clusters.push(p.clone());
  });
  leaves.castShadow = true;
  g.add(leaves);

  // clusters of grapes hanging below the canes: a cone of grapes, widest at the top
  const perCluster = 38;
  const grapes = new InstancedMesh(grapeGeo, gold, clusters.length * perCluster);
  let n = 0;
  for (const top of clusters) {
    const len = 0.7 + rnd() * 0.4;
    const cx = top.x + 0.35, cz = top.z + (rnd() - 0.5) * 0.3;
    const cy = top.y - 0.15;
    // the stem
    const stem = new Mesh(new CylinderGeometry(0.02, 0.025, 0.25, 6), gold);
    stem.position.set(cx, cy, cz);
    g.add(stem);
    for (let k = 0; k < perCluster; k++) {
      const f = k / perCluster; // 0 at the top
      const r = (1 - f) * 0.22 + 0.03;
      const a = k * 2.4 + rnd();
      dummy.position.set(cx + Math.cos(a) * r, cy - 0.1 - f * len, cz + Math.sin(a) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + rnd() * 0.3);
      dummy.updateMatrix();
      grapes.setMatrixAt(n++, dummy.matrix);
    }
  }
  grapes.count = n;
  // Thousands of round grapes were most of what is drawn in the whole Azara. From further than GRAPES_NEAR, where each
  // is a few dots on the screen, and for their shadow, simple ones in the same places do.
  const simple = new IcosahedronGeometry(0.075, 0);
  simple.setAttribute('normal', simple.getAttribute('position').clone()); // (shaded round, not faceted)
  simple.normalizeNormals();
  const copy = (mat: Material) => {
    const m = new InstancedMesh(simple, mat, n);
    m.instanceMatrix = grapes.instanceMatrix;
    m.userData.collision = 'none';
    return m;
  };
  const far = copy(gold);
  far.castShadow = true;
  const shade = copy(new MeshBasicMaterial({ colorWrite: false, depthWrite: false })); // not seen, only casts
  shade.castShadow = true;
  const near = new Group();
  near.add(grapes, shade);
  for (const m of [grapes, shade]) m.raycast = () => {}; // (pointing at the vine finds the simple ones)
  const both = new LOD();
  both.name = 'grapes';
  both.position.set(out(1), floor + 24, c);
  for (const o of [near, far]) o.position.copy(both.position).negate();
  both.addLevel(near, 0);
  both.addLevel(far, GRAPES_NEAR, 0.08);
  g.add(both);

  // curling tendrils
  for (let i = 0; i < 40; i++) {
    const base = leafAt[Math.floor(rnd() * leafAt.length)].p;
    const pts: Vector3[] = [];
    const turns = 2 + rnd() * 1.5;
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      const a = t * Math.PI * 2 * turns;
      const r = 0.18 * (1 - t * 0.7);
      pts.push(new Vector3(base.x + 0.25 + t * 0.2, base.y - 0.1 - t * 0.5 + Math.sin(a) * r, base.z + Math.cos(a) * r));
    }
    g.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 40, 0.012, 5), gold));
  }
  return g;
}

/** A tube along `curve` whose radius narrows from r0 to r1. */
function taperedTube(curve: CatmullRomCurve3, r0: number, r1: number, segs: number, radial: number): BufferGeometry {
  const geo = new TubeGeometry(curve, segs, 1, radial, false);
  const p = geo.getAttribute('position');
  const c = new Vector3();
  const v = new Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, c);
    // knotty: a little swelling here and there
    const r = (r0 + (r1 - r0) * t) * (1 + 0.15 * Math.sin(t * 40) * Math.sin(t * 13));
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** A grape leaf: five pointed lobes, about 0.8 amah across, in its XY plane, stalk at the origin. */
function vineLeaf(): BufferGeometry {
  const s = new Shape();
  const lobes = 5;
  const pts: [number, number][] = [];
  for (let i = 0; i <= lobes * 4; i++) {
    const a = -Math.PI * 0.95 + (i / (lobes * 4)) * Math.PI * 1.9 + Math.PI / 2;
    const k = i % 4;
    // tip of a lobe, notch between lobes, and the toothed edge in between
    const r = k === 0 ? 0.42 : k === 2 ? 0.26 : 0.36 + (k === 1 ? 0.02 : -0.02);
    const lobe = Math.floor(i / 4);
    const mid = lobe === 2 ? 1.12 : lobe === 1 || lobe === 3 ? 1 : 0.85; // the middle lobe is longest
    pts.push([Math.cos(a) * r * mid, Math.sin(a) * r * mid + 0.3]);
  }
  s.moveTo(0, 0);
  for (const [x, y] of pts) s.lineTo(x, y);
  s.lineTo(0, 0);
  const geo = new ShapeGeometry(s, 4);
  // cup it a little, like a real leaf
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, -0.12 * (x * x * 3) + 0.05 * Math.sin(y * 9) * x);
  }
  geo.computeVertexNormals();
  return geo;
}
