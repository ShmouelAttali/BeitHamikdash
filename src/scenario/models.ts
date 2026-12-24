import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { model, modelBox } from '../world/models';

/**
 * Simple placeholder models for the morning Tamid, made in code. The world
 * model can replace the lamb, the tapuach and the rest later (see tamid.ts).
 */

const shade = <T extends Group | Mesh>(o: T): T => {
  o.traverse((m) => {
    if ((m as Mesh).isMesh) m.castShadow = m.receiveShadow = true;
    m.userData.collision = 'none';
  });
  return o;
};

/**
 * The parts of the korban as they were carried and laid on the kevesh (Tamid 4:3): the head and
 * the right hind leg; the two forelegs; the tail and the left hind leg; the chest and the neck;
 * the two flanks; the innards in a silver bowl. `count` picks how many: 1 is the fats (the
 * tail), 5 or more the whole olah laid out in a row along X, about 0.55 amah apiece.
 */
export function bundleModel(count = 3): Group {
  const g = new Group();
  g.userData.pieces = true; // thrown one by one (throw.ts)
  const order: PartName[] = count === 1 ? ['tail'] : ['head', 'leg', 'side', 'tail', 'foreleg', 'side', 'chest', 'innards', 'leg', 'foreleg'];
  const n = count === 1 ? 1 : Math.min(order.length, count <= 5 ? count + 1 : count);
  for (let i = 0; i < n; i++) {
    const m = part(order[i]);
    m.position.set((i - (n - 1) / 2) * (count <= 3 ? 0.5 : 0.62), 0, (i % 2) * 0.1 - 0.05);
    m.rotation.y = ((i * 37) % 9 - 4) * 0.06;
    g.add(m);
  }
  return shade(g);
}

/**
 * The parts laid out on one of the marble tables (2 amot square), in two rows, until they are
 * carried to the kevesh; `eaten`: the meat of a korban that is eaten, once its eimurim are out.
 */
export function tableMeatModel(eaten = false): Group {
  const g = new Group();
  const names: PartName[] = eaten ? ['leg', 'side', 'foreleg', 'leg', 'side', 'foreleg'] : ['leg', 'side', 'head', 'foreleg', 'tail', 'innards'];
  names.forEach((name, i) => {
    const m = part(name);
    m.position.set(((i % 3) - 1) * 0.62, 0, i < 3 ? -0.42 : 0.42);
    m.rotation.y = ((i * 37) % 9 - 4) * 0.05;
    g.add(m);
  });
  return shade(g);
}

type PartName = 'head' | 'leg' | 'foreleg' | 'side' | 'chest' | 'tail' | 'innards';
/** Sizes in amot: length along X, height, width. */
const PART_SIZE: Record<Exclude<PartName, 'innards'>, [MeatModel, number, number, number]> = {
  head: ['meat-head', 0.5, 0.3, 0.24],
  leg: ['meat-leg', 0.75, 0.25, 0.26],
  foreleg: ['meat-leg', 0.6, 0.2, 0.21],
  side: ['meat-ribs', 0.7, 0.22, 0.32],
  chest: ['meat-ribs', 0.5, 0.2, 0.3],
  tail: ['meat-tail', 0.4, 0.26, 0.32],
};
type MeatModel = 'meat-head' | 'meat-leg' | 'meat-ribs' | 'meat-tail';
const MEAT = new MeshStandardMaterial({ color: 0x9c3a34, roughness: 0.55 });
const FAT = new MeshStandardMaterial({ color: 0xeadfcf, roughness: 0.7 });

function part(name: PartName): Group {
  const g = new Group();
  if (name === 'innards') {
    // the kravayim, washed, in a silver bowl (bazach)
    const silver = new MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.25 });
    const bowl = new Mesh(new LatheGeometry([[0, 0], [0.14, 0], [0.22, 0.06], [0.25, 0.14], [0.23, 0.14], [0.2, 0.07], [0, 0.02]].map(([r, h]) => new Vector2(r, h)), 24), silver);
    bowl.material.side = DoubleSide;
    bowl.name = 'kli';
    g.add(bowl);
    const gut = new MeshStandardMaterial({ color: 0xc98c80, roughness: 0.45 });
    for (let k = 0; k < 5; k++) {
      const t = new Mesh(new TorusGeometry(0.075 - k * 0.006, 0.026, 8, 18), gut);
      t.rotation.x = Math.PI / 2 + (k % 2 ? 0.3 : -0.25);
      t.position.set(Math.cos(k * 2.4) * 0.07, 0.07 + k * 0.012, Math.sin(k * 2.4) * 0.07);
      g.add(t);
    }
    return g;
  }
  const [file, x, y, z] = PART_SIZE[name];
  const m = modelBox(file, x, y, z);
  if (m) {
    g.add(m);
    return g;
  }
  // no model: a rounded lump of meat with a layer of fat
  const meat = new Mesh(new SphereGeometry(0.5, 14, 10), MEAT);
  meat.scale.set(x, y, z);
  meat.position.y = y / 2;
  const fat = new Mesh(new SphereGeometry(0.5, 14, 10), FAT);
  fat.scale.set(x * 0.9, y * 0.4, z * 0.85);
  fat.position.y = y * 0.85;
  g.add(meat, fat);
  return g;
}

/** Which animal the eimurim come from: only a sheep (keves or ayil) has the alyah. */
export type Beast = 'sheep' | 'goat' | 'cattle';
const SUET = new MeshStandardMaterial({ color: 0xf0e4cc, roughness: 0.62 });
const KIDNEY = new MeshStandardMaterial({ color: 0x6b2420, roughness: 0.4 });
const LIVER = new MeshStandardMaterial({ color: 0x4d1716, roughness: 0.35 });

/**
 * The eimurim (Vayikra 3:3–4, 9–10, 14–15; 4:8–9): the fat that covers the innards and all the fat on
 * them, the two kidneys with the fat on them, and the yoteret of the liver; from a sheep also the whole
 * alyah, cut off near the spine. The same list for shelamim, chatat, asham, bechor, ma'aser and pesach;
 * the rest of the animal is what differs. In a silver vessel unless `vessel` is false. A bull's are
 * bigger.
 */
export function eimurimModel(beast: Beast = 'sheep', vessel = true): Group {
  const g = new Group();
  const k = beast === 'cattle' ? 1.5 : 1;
  if (vessel) {
    const silver = new MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.25 });
    const bowl = new Mesh(new LatheGeometry([[0, 0], [0.2, 0], [0.32, 0.05], [0.36, 0.12], [0.34, 0.12], [0.3, 0.06], [0, 0.02]].map(([r, h]) => new Vector2(r * k, h)), 28), silver);
    bowl.material.side = DoubleSide;
    bowl.name = 'kli'; // stays in the hand when the eimurim are thrown (throw.ts)
    g.add(bowl);
  }
  const on = new Group();
  on.position.y = vessel ? 0.04 : 0;
  on.scale.setScalar(k);
  g.add(on);
  // the fat over the innards: a soft folded sheet
  const sheet = new Mesh(new SphereGeometry(0.5, 16, 10), SUET);
  sheet.scale.set(0.42, 0.07, 0.3);
  sheet.position.set(-0.04, 0.04, 0);
  on.add(sheet);
  for (const [x, z, r] of [[-0.14, 0.06, 0.07], [0.0, -0.08, 0.06], [-0.2, -0.06, 0.05], [0.06, 0.1, 0.05]] as const) {
    const lump = new Mesh(new SphereGeometry(r, 10, 8), SUET);
    lump.scale.y = 0.55;
    lump.position.set(x, 0.07, z);
    on.add(lump);
  }
  // the two kidneys, each in its fat, and the yoteret: laid on top of all in the tenufah (tenufahModel)
  const above = new Group();
  above.name = 'above';
  on.add(above);
  for (const sd of [-1, 1]) {
    const kidney = new Mesh(new SphereGeometry(0.05, 12, 8), KIDNEY);
    kidney.scale.set(1.5, 0.8, 0.95);
    kidney.position.set(0.16, 0.11, sd * 0.08);
    kidney.rotation.y = sd * 0.4;
    const cap = new Mesh(new SphereGeometry(0.05, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), SUET);
    cap.scale.set(1.0, 0.7, 0.8);
    cap.position.copy(kidney.position).add(new Vector3(-0.04, 0.01, 0));
    cap.rotation.y = kidney.rotation.y;
    above.add(kidney, cap);
  }
  // the yoteret, the lobe of the liver
  const lobe = new Mesh(new SphereGeometry(0.07, 12, 8), LIVER);
  lobe.scale.set(1.3, 0.35, 0.85);
  lobe.position.set(-0.1, 0.12, -0.13);
  lobe.rotation.y = 0.5;
  above.add(lobe);
  // the alyah: a sheep's broad fat tail
  if (beast === 'sheep') {
    const tail = part('tail');
    tail.scale.setScalar(0.62);
    tail.position.set(0.02, 0.06, 0.13);
    tail.rotation.y = 0.3;
    on.add(tail);
  }
  return shade(g);
}

/**
 * What is waved of shelamim, as it lies on the owner's palms: the fats, on them the chest and the right
 * thigh, on those the two kidneys and the yoteret, and `bread` (a todah's) on top of all (Vayikra
 * 7:30–34; Rambam, Ma'aseh HaKorbanot 9:8).
 */
export function tenufahModel(bread?: Object3D): Group {
  const g = new Group();
  const fats = eimurimModel('sheep', false);
  const above = fats.getObjectByName('above')!;
  fats.scale.set(1.5, 1.5, 1.35);
  const chest = part('chest');
  chest.scale.setScalar(0.88);
  chest.position.set(-0.2, 0.085, 0);
  const leg = part('leg');
  leg.scale.setScalar(0.85);
  leg.position.set(0.14, 0.085, 0.02);
  leg.rotation.y = 0.75;
  g.add(fats, chest, leg, above);
  above.position.set(-0.12, 0.165, 0);
  if (bread) {
    bread.position.y = 0.3;
    g.add(bread);
  }
  return shade(g);
}

/** A round flat loaf, its edge a little rounded; its origin at its middle. */
function roundLoaf(thick: number, color: number): Mesh {
  const r = 0.19;
  const h = thick / 2;
  const e = Math.min(h, 0.03);
  const side = [[0, -h], [r - e, -h], [r - e * 0.3, -h * 0.7], [r, 0], [r - e * 0.3, h * 0.7], [r - e, h], [0, h * 1.15]] as const;
  return new Mesh(new LatheGeometry(side.map(([x, y]) => new Vector2(x, y)), 28), new MeshStandardMaterial({ color, roughness: 0.9 }));
}

/** One of each of a todah's four kinds: loaves, wafers and scalded loaves, all matzah, and one of chametz (Menachot 7:1). */
export function todahFourModel(): Group {
  const g = new Group();
  const kinds: [number, number, number, number, number][] = [
    // thickness, colour, and where it lies
    [0.09, 0xb9824a, -0.17, 0.045, -0.05],
    [0.05, 0xd9b57c, 0.17, 0.03, -0.03],
    [0.05, 0xc79a63, 0.1, 0.085, 0.07],
    [0.016, 0xe9cf9c, -0.12, 0.105, 0.06],
  ];
  for (const [thick, color, x, y, z] of kinds) {
    const loaf = roundLoaf(thick, color);
    loaf.position.set(x, y, z);
    g.add(loaf);
  }
  return shade(g);
}

/** Of the nazir: the cooked shoulder of his ram, and one loaf and one wafer of his matzot (Bamidbar 6:19). */
export function cookedShoulderModel(): Group {
  const g = new Group();
  const shoulder = part('foreleg');
  shoulder.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const cooked = (m.material as MeshStandardMaterial).clone();
    cooked.color.multiply(new Color(0xb08a62));
    m.material = cooked;
  });
  shoulder.position.x = -0.08;
  const loaf = roundLoaf(0.05, 0xd9b57c);
  loaf.position.set(0.1, 0.225, 0);
  loaf.rotation.z = -0.06;
  const wafer = roundLoaf(0.016, 0xe9cf9c);
  wafer.position.set(0.08, 0.262, 0.02);
  wafer.rotation.z = -0.06;
  g.add(shoulder, loaf, wafer);
  return shade(g);
}

/** The crop of a bird olah with the feathers on it, that goes to the place of the ashes (Vayikra 1:16). */
export function cropModel(): Group {
  const g = new Group();
  const down = new MeshStandardMaterial({ color: 0xcfa9a3, roughness: 0.95 });
  const middle = new Mesh(new SphereGeometry(0.045, 12, 8), down);
  middle.scale.set(1.2, 0.7, 1);
  g.add(middle);
  for (let i = 0; i < 9; i++) {
    const f = new Mesh(new SphereGeometry(0.03, 8, 4), down);
    f.scale.set(1.3, 0.12, 0.45);
    f.rotation.set(i * 1.3, i * 2.4, i * 0.8);
    f.position.setFromSphericalCoords(0.045, i * 1.1, i * 2.4);
    g.add(f);
  }
  return shade(g);
}

/** The silver mizrak, the bowl the blood was carried in. */
export function mizrakModel(): Group {
  const g = new Group();
  const made = model('mizrak'); // made in Blender (scripts/tools.py), or the simple bowl if it didn't load
  const silver = new MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.2 });
  const bowl = new Mesh(
    new LatheGeometry([[0, 0], [0.12, 0], [0.2, 0.08], [0.24, 0.2], [0.22, 0.2], [0.18, 0.09], [0, 0.02]].map(([r, h]) => new Vector2(r, h)), 28),
    silver,
  );
  bowl.material.side = DoubleSide;
  g.add(made ?? bowl);
  // the blood inside: dark and glossy; tamid.ts lowers it after each throw
  const blood = new Mesh(new CylinderGeometry(0.205, 0.16, 0.1, 28), BLOOD);
  blood.name = 'blood';
  blood.position.y = 0.12;
  blood.visible = false;
  g.add(blood);
  return shade(g);
}

/** Fresh blood: deep red and wet. */
// Wet but not mirror-like: a strong clearcoat reflected the blue sky over the dark red and
// turned it purple when held up.
export const BLOOD = new MeshPhysicalMaterial({ color: 0x8a0d10, roughness: 0.35, specularIntensity: 0.5, envMapIntensity: 0.12 });

/** A silver pitcher of wine for the nesech (Tamid 4:3; Sukkah 4:9). */
export function jugModel(): Group {
  const g = new Group();
  const silver = new MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.22 });
  const body = new Mesh(
    new LatheGeometry(
      [[0, 0], [0.1, 0], [0.12, 0.02], [0.17, 0.12], [0.18, 0.2], [0.14, 0.3], [0.08, 0.38], [0.08, 0.44], [0.1, 0.47], [0.09, 0.47], [0.07, 0.44], [0, 0.44]].map(([r, h]) => new Vector2(r, h)),
      28,
    ),
    silver,
  );
  body.material.side = DoubleSide;
  g.add(body);
  const handle = new Mesh(new TorusGeometry(0.1, 0.018, 8, 20, Math.PI * 1.2), silver);
  handle.rotation.z = -Math.PI / 2 - 0.1;
  handle.position.set(-0.17, 0.27, 0);
  g.add(handle);
  const spout = new Mesh(new ConeGeometry(0.035, 0.12, 10, 1, true), silver);
  spout.rotation.z = -Math.PI / 2.6;
  spout.position.set(0.11, 0.44, 0);
  g.add(spout);
  const wine = new Mesh(new CylinderGeometry(0.075, 0.075, 0.01, 20), new MeshPhysicalMaterial({ color: 0x4a0b1c, roughness: 0.1, clearcoat: 1 }));
  wine.name = 'wine';
  wine.position.y = 0.42;
  g.add(wine);
  return shade(g);
}

/** A gold cup, for giving the lamb water (Tamid 3:4). */
export function cupModel(): Group {
  const g = new Group();
  const gold = new MeshPhysicalMaterial({ color: 0xf2c15a, metalness: 1, roughness: 0.18 });
  const cup = new Mesh(
    new LatheGeometry([[0, 0], [0.06, 0], [0.025, 0.03], [0.025, 0.08], [0.09, 0.12], [0.1, 0.22], [0.09, 0.22], [0.08, 0.13], [0, 0.11]].map(([r, h]) => new Vector2(r, h)), 24),
    gold,
  );
  g.add(cup);
  return shade(g);
}

/** The pile of ash, grey and soft. */
export function ashPile(radius: number, height: number): Mesh {
  const geo = new ConeGeometry(radius, height, 24, 4);
  geo.translate(0, height / 2, 0);
  // soften the cone into a mound
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = y / height;
    const r = Math.hypot(p.getX(i), p.getZ(i));
    p.setY(i, height * Math.sin((Math.PI / 2) * (1 - Math.min(1, r / radius))) * (0.85 + 0.15 * Math.sin(i * 7.1)) + (k > 0.99 ? 0 : 0));
  }
  geo.computeVertexNormals();
  const m = new Mesh(geo, new MeshStandardMaterial({ color: 0x8d8780, roughness: 1 }));
  m.receiveShadow = true;
  m.userData.collision = 'none';
  return m;
}

/** A soft column of light that marks where to go next, with a bouncing arrow on top. */
export function beaconModel(): Group {
  const g = new Group();
  g.name = 'scenario:beacon';
  const col = new Mesh(
    new CylinderGeometry(0.9, 0.9, 14, 24, 1, true),
    new MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
  );
  col.position.y = 7;
  const ring = new Mesh(
    new CylinderGeometry(1.1, 1.1, 0.06, 32, 1, true),
    new MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
  );
  ring.position.y = 0.05;
  const arrow = new Mesh(new ConeGeometry(0.45, 0.9, 4), new MeshBasicMaterial({ color: 0xffd36b }));
  arrow.rotation.x = Math.PI; // point down
  arrow.name = 'arrow';
  arrow.position.y = 3.4;
  g.add(col, ring, arrow);
  g.traverse((o) => {
    o.userData.collision = 'none';
    o.renderOrder = 5;
  });
  return g;
}

/** An invisible box to look at and press E on, for spots that have no model. */
export function hitBox(w: number, h: number, d: number): Mesh {
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial());
  m.visible = false;
  m.userData.collision = 'none';
  return m;
}
