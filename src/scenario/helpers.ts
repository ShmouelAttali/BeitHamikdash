import { AdditiveBlending, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, SphereGeometry, type Object3D } from 'three';
import { addPerson, Person, type Look } from '../world/people';
import type { Experience } from '../engine/experience';

/**
 * The Kohanim who stand beside the player where the Mishnah has more than one: the circle at the
 * payis, the Kohen with the torch when the lamb is checked, the second Kohen at the great gate.
 * The player does every avodah; these only stand, walk, raise a hand or hold a light.
 */
export class Helpers {
  private lights = new Set<Group>();
  constructor(private life: Experience, private ground: (x: number, z: number) => number) {}

  /** A Kohen standing at (x, z), facing `yaw` degrees (0 east, 90 north); `look`: which of the Kohanim (else by the seed). */
  kohen(x: number, z: number, yaw: number, seed = 1, lod = false, look?: Look): Person {
    const p = addPerson(new Person('kohen', seed, lod, look));
    p.ground = this.ground;
    const y = this.ground(x, z);
    p.place(x, Number.isNaN(y) ? 0 : y, z, yaw);
    this.life.scene.add(p.root);
    return p;
  }

  /**
   * The Kohanim of the beit av standing in a circle round (cx, cz) for the payis, with the
   * memuneh in the middle (Yoma 2:1; Tamid 1:2). The gap is left where the player stands.
   */
  payisCircle(cx: number, cz: number, playerX: number, playerZ: number, r = 3.6): { kohanim: Person[]; memuneh: Person; remove(): void } {
    const gap = Math.atan2(-(playerZ - cz), playerX - cx);
    const kohanim: Person[] = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      // spread round the circle, leaving room for the player
      const a = gap + 0.55 + (i / (n - 1)) * (Math.PI * 2 - 1.1);
      const x = cx + Math.cos(a) * r;
      const z = cz - Math.sin(a) * r;
      const k = this.kohen(x, z, 0, 20 + i, true);
      k.faceTowards(cx, cz);
      kohanim.push(k);
    }
    const memuneh = this.kohen(cx, cz, 0, 99, true);
    memuneh.faceTowards(playerX, playerZ);
    return {
      kohanim,
      memuneh,
      remove: () => {
        for (const k of kohanim) k.remove();
        memuneh.remove();
      },
    };
  }

  /** A burning torch for a Kohen's hand (the lamb was checked "by the light of the torches", Tamid 3:4). */
  torch(): Group {
    const g = new Group();
    g.userData.grip = 0.36;
    const stick = new Mesh(new CylinderGeometry(0.05, 0.07, 1.4, 8), new MeshStandardMaterial({ color: 0x5a3e26, roughness: 0.9 }));
    stick.position.y = 0.7;
    const rag = new Mesh(new CylinderGeometry(0.11, 0.09, 0.3, 10), new MeshStandardMaterial({ color: 0x2a2018, roughness: 1 }));
    rag.position.y = 1.45;
    // two soft tongues of flame, glowing (additive, so they brighten what is behind them)
    const glow = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false });
    const flame = new Group();
    const outer = new Mesh(new SphereGeometry(0.2, 12, 10), glow(0xff7a1a, 0.55));
    outer.scale.set(1, 2.2, 1);
    outer.position.y = 0.3;
    const inner = new Mesh(new SphereGeometry(0.11, 10, 8), glow(0xffe08a, 0.9));
    inner.scale.set(1, 2.4, 1);
    inner.position.y = 0.22;
    flame.add(outer, inner);
    flame.position.y = 1.55;
    flame.name = 'flame';
    const light = new PointLight(0xffa040, 6, 14, 2);
    light.position.y = 1.9;
    g.add(stick, rag, flame, light);
    this.lights.add(g);
    g.userData.flicker = (t: number) => {
      flame.scale.set(1 + Math.sin(t * 13) * 0.1, 1 + Math.sin(t * 9.3) * 0.2 + Math.sin(t * 23) * 0.08, 1 + Math.cos(t * 11) * 0.1);
      flame.rotation.z = Math.sin(t * 5.3) * 0.12;
      light.intensity = 5 + Math.sin(t * 17) * 0.8 + Math.sin(t * 7.1) * 0.6;
    };
    return g;
  }

  /** Every frame: the torches flicker. */
  update(): void {
    const t = performance.now() / 1000;
    for (const g of this.lights) {
      if (!g.parent) this.lights.delete(g);
      else g.userData.flicker(t);
    }
  }

  /** Put `thing` (upright) in a person's right hand. */
  inHand(p: Person, thing: Object3D): void {
    this.life.scene.add(thing);
    p.held = thing;
  }
}
