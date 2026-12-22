import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector2,
} from 'three';
import { model, modelByLength } from '../world/models';

/**
 * Simple models of the service tools, made in code. The world model can
 * replace any of them by adding an object named `tool:<id>` (machta, kaf,
 * kuz, chatzotzrah-0, chatzotzrah-1); its origin is the bottom of the tool.
 * The kaf, kuz and trumpet are made in Blender (scripts/tools.py); the simple
 * shapes here are shown when a file didn't load.
 */

const silver = () => new MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.18, clearcoat: 0.4 });
const gold = () => new MeshPhysicalMaterial({ color: 0xf2c15a, metalness: 1, roughness: 0.16, clearcoat: 0.3 });

const shade = <T extends Object3D>(o: T): T => {
  o.traverse((m) => {
    if ((m as Mesh).isMesh) m.castShadow = m.receiveShadow = true;
  });
  return o;
};

const MACHTA_PAN_RADIUS = 0.34;
const MACHTA_LENGTH = 1.35; // rim to the end of the handle

/** The silver machta (fire pan) for carrying coals (Tamid 5:5). About an amah long with its handle. */
export function machtaModel(): Group {
  const g = new Group();
  g.name = 'machta';
  const m = silver();
  // the generated model (public/models/machta.glb) if it loaded: pan centred on the origin,
  // handle toward +X, the same size as the one built here
  const glb = modelByLength('machta', MACHTA_LENGTH);
  if (glb) {
    glb.position.x = MACHTA_LENGTH / 2 - MACHTA_PAN_RADIUS;
    g.add(glb);
  } else {
    const pan = new Mesh(new LatheGeometry([[0, 0], [0.3, 0], [0.34, 0.1], [0.32, 0.11], [0.28, 0.02], [0, 0.02]].map(([r, h]) => new Vector2(r, h)), 32), m);
    const handle = new Mesh(new CylinderGeometry(0.025, 0.03, 0.7, 10), m);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0.66, 0.08, 0);
    g.add(pan, handle);
  }
  const coals = new Group();
  coals.name = 'coals';
  const coalMat = new MeshStandardMaterial({ color: 0x2a1208, emissive: 0xff5a10, emissiveIntensity: 2.2, roughness: 0.9 });
  for (let i = 0; i < 14; i++) {
    const c = new Mesh(new SphereGeometry(0.045 + Math.random() * 0.03, 6, 5), coalMat);
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.24;
    c.position.set(Math.cos(a) * r, 0.05 + Math.random() * 0.03, Math.sin(a) * r);
    coals.add(c);
  }
  coals.visible = false;
  g.add(coals);
  return shade(g);
}

/** The kaf: a golden ladle full of ketoret, carried with its cover (Tamid 6:3). */
export function kafModel(): Group {
  const g = new Group();
  g.name = 'kaf';
  const made = model('kaf');
  const m = gold();
  const bowl = new Mesh(new LatheGeometry([[0, 0], [0.18, 0.02], [0.22, 0.1], [0.21, 0.11], [0.16, 0.04], [0, 0.03]].map(([r, h]) => new Vector2(r, h)), 28), m);
  const handle = new Mesh(new CylinderGeometry(0.02, 0.025, 0.4, 10), m);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0.42, 0.08, 0);
  const spice = new Mesh(
    new SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshStandardMaterial({ color: 0x7a4a26, roughness: 1 }),
  );
  spice.scale.y = 0.45;
  spice.position.y = 0.06;
  spice.name = 'ketoret';
  g.add(...(made ? [made] : [bowl, handle]), spice);
  return shade(g);
}

/** A golden jug (the "kuz"), full of olive oil for the lamps unless `oil` is false. */
export function kuzModel(oil = true): Group {
  const g = new Group();
  g.name = 'kuz';
  const made = model('kuz');
  if (made) {
    g.add(made);
    if (oil) {
      const top = new Mesh(new CylinderGeometry(0.056, 0.056, 0.004, 24), new MeshPhysicalMaterial({ color: 0xa88414, roughness: 0.08 }));
      top.position.y = 0.4;
      g.add(top);
    }
    return shade(g);
  }
  const body = new Mesh(
    new LatheGeometry([[0, 0], [0.12, 0], [0.16, 0.08], [0.16, 0.2], [0.08, 0.32], [0.06, 0.4], [0.08, 0.44], [0.07, 0.45], [0, 0.42]].map(([r, h]) => new Vector2(r, h)), 28),
    gold(),
  );
  const spout = new Mesh(new CylinderGeometry(0.015, 0.03, 0.2, 8), gold());
  spout.position.set(0.11, 0.38, 0);
  spout.rotation.z = -0.9;
  g.add(body, spout);
  return shade(g);
}

/** A silver chatzotzrah (trumpet), a little under an amah long; bell at +X. */
export function trumpetModel(): Group {
  const g = new Group();
  g.name = 'chatzotzrah';
  const wrap = new Group();
  wrap.add(g);
  const made = model('chatzotzrah');
  if (made) {
    g.add(made);
    g.position.y = 0.13; // lying on its bell
    return shade(wrap);
  }
  const pts: Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push(new Vector2(0.018 + 0.004 * t + Math.pow(t, 6) * 0.1, t * 0.95));
  }
  const tube = new Mesh(new LatheGeometry(pts, 24), silver());
  tube.rotation.z = -Math.PI / 2; // along +X
  const mouth = new Mesh(new CylinderGeometry(0.03, 0.02, 0.04, 16), silver());
  mouth.rotation.z = Math.PI / 2;
  mouth.position.x = -0.02;
  g.add(tube, mouth);
  g.position.y = 0.12;
  return shade(wrap);
}

/** A small stand so a tool rests at a comfortable height; returns the stand and the spot on top. */
export function stand(height = 1.4, material: 'stone' | 'gold' = 'stone'): { stand: Group; top: Object3D } {
  const s = new Group();
  const mat = material === 'gold' ? gold() : new MeshStandardMaterial({ color: 0xe9e2d2, roughness: 0.5 });
  const leg = new Mesh(new CylinderGeometry(0.18, 0.28, height, 16), mat);
  leg.position.y = height / 2;
  const top = new Mesh(new BoxGeometry(1.1, 0.08, 0.8), mat);
  top.position.y = height + 0.04;
  s.add(leg, top);
  const spot = new Object3D();
  spot.position.y = height + 0.08;
  s.add(spot);
  s.userData.collision = 'none';
  return { stand: shade(s), top: spot };
}
