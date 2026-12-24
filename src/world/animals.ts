import {
  CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector3,
  type BufferGeometry,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { model } from './models';

/**
 * A yearling lamb, as brought for the Tamid (Bamidbar 28:3). About 1 amah tall at the back.
 * Origin at the ground between its feet, facing +X.
 */
const wool = new MeshStandardMaterial({ color: 0xf1ebdf, roughness: 1 });
const skin = new MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.8 });
const hoof = new MeshStandardMaterial({ color: 0x1d1714, roughness: 0.6 });

let woolGeo: BufferGeometry | null = null;
/** A lumpy fleece: a sphere pushed in and out in tufts. */
function fleece(): BufferGeometry {
  if (woolGeo) return woolGeo;
  const g = mergeVertices(new IcosahedronGeometry(1, 4));
  const p = g.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + 0.06 * Math.sin(v.x * 17 + v.y * 5) * Math.cos(v.z * 15 - v.y * 7) + 0.035 * Math.sin(v.y * 29 + v.z * 23);
    p.setXYZ(i, v.x * n, v.y * n, v.z * n);
  }
  g.computeVertexNormals();
  woolGeo = g;
  return g;
}

/**
 * A ram (ayil): a male sheep past its first year, from a month into its second (Parah 1:3; Rambam,
 * Ma'aseh HaKorbanot 1:14). Heavier than a lamb, with curled horns and a broad fat tail.
 * Without its file, the lamb made larger.
 */
export function ramModel(): Group {
  const m = model('ayil') ?? lambModel();
  if (m.name === 'lamb') m.scale.multiplyScalar(1.3);
  m.name = 'ayil';
  return m;
}

/** The generated lamb (public/models/lamb.glb) if it loaded, else the one built here from shapes. */
export function lambModel(): Group {
  const glb = model('lamb');
  if (glb) {
    glb.name = 'lamb';
    return glb;
  }
  const g = new Group();
  g.name = 'lamb';
  const body = new Mesh(fleece(), wool);
  body.scale.set(0.55, 0.36, 0.33);
  body.position.y = 0.72;
  const neck = new Mesh(fleece(), wool);
  neck.scale.set(0.2, 0.24, 0.18);
  neck.position.set(0.45, 0.9, 0);
  const head = new Mesh(new SphereGeometry(1, 16, 12), skin);
  head.scale.set(0.2, 0.13, 0.11);
  head.position.set(0.66, 1.0, 0);
  head.rotation.z = -0.35;
  const poll = new Mesh(fleece(), wool); // the woolly crown between the ears
  poll.scale.set(0.1, 0.07, 0.1);
  poll.position.set(0.6, 1.1, 0);
  g.add(body, neck, head, poll);
  for (const s of [-1, 1]) {
    const ear = new Mesh(new SphereGeometry(1, 10, 6), skin);
    ear.scale.set(0.09, 0.025, 0.04);
    ear.position.set(0.58, 1.07, s * 0.12);
    ear.rotation.set(s * 0.5, s * 0.9, 0);
    const eye = new Mesh(new SphereGeometry(0.018, 8, 6), hoof);
    eye.position.set(0.74, 1.04, s * 0.07);
    g.add(ear, eye);
  }
  const legGeo = new CylinderGeometry(0.035, 0.03, 0.5, 8);
  const hoofGeo = new CylinderGeometry(0.038, 0.042, 0.06, 8);
  for (const [lx, lz] of [[0.32, 0.13], [0.32, -0.13], [-0.32, 0.13], [-0.32, -0.13]]) {
    const leg = new Mesh(legGeo, skin);
    leg.position.set(lx, 0.31, lz);
    const h = new Mesh(hoofGeo, hoof);
    h.position.set(lx, 0.03, lz);
    g.add(leg, h);
  }
  const tail = new Mesh(fleece(), wool);
  tail.scale.set(0.07, 0.14, 0.07);
  tail.position.set(-0.56, 0.68, 0);
  tail.rotation.z = -0.3;
  g.add(tail);
  g.traverse((o) => ((o as Mesh).castShadow = true));
  return g;
}
