import {
  AdditiveBlending,
  BoxGeometry,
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
} from 'three';
import { modelBox } from '../world/models';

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

/** The silver mizrak, the bowl the blood was carried in. */
export function mizrakModel(): Group {
  const g = new Group();
  const silver = new MeshPhysicalMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.2 });
  const bowl = new Mesh(
    new LatheGeometry([[0, 0], [0.12, 0], [0.2, 0.08], [0.24, 0.2], [0.22, 0.2], [0.18, 0.09], [0, 0.02]].map(([r, h]) => new Vector2(r, h)), 28),
    silver,
  );
  bowl.material.side = DoubleSide;
  g.add(bowl);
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
