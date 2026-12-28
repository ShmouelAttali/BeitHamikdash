import { Group, Vector3, type Object3D } from 'three';
import type { Experience } from '../engine/experience';
import { kohenGadolFigure } from '../scenario/kohen-gadol';
import { bundleModel } from '../scenario/models';
import { throwOnFire } from '../scenario/throw';
import { workThing } from '../world/azaraWork';
import { MIZBEACH as M } from '../world/measurements';
import { addPerson, bowers, Person, type Look } from '../world/people';
import type { Layout } from '../world/temple';

/**
 * For the opening only: the avodah in full swing. The Kohen Gadol, in his golden garments, stands at
 * the top of the kevesh with the segan at his right; one after the other the Kohanim come up and
 * hand him the parts of the korbanot, and he throws them onto the fire (Tamid 7:3; he offers whatever he
 * wishes, Yoma 1:2). Those who handed them over go down on the other side and round to the marble tables for more,
 * and other Kohanim go to and fro in the Azara with water and wood.
 *
 * ASSUMPTION: how many Kohanim, and the ways they walk.
 */
export interface IntroAvodah {
  /** Call each frame with the opening's own time (s) and where the camera is. */
  update(t: number, eye: Vector3): void;
  /** The opening is over: all of them are gone. */
  end(): void;
}

type XZ = readonly [number, number];
/** When he throws, in the opening's time (s): the second time as the camera is close to him, and then again and again. */
const FIRST_THROW = 24.2;
const EVERY = 9.6;
/** The parts are in his hands this long before he throws them. */
const HOLDS = 2.2;
/** Those who wait on the kevesh stand this far behind one another. */
const APART = 4;

export function buildIntroAvodah(life: Experience, L: Layout, groundOf: (x: number, z: number) => number, fire: Vector3, low: boolean): IntroAvodah {
  const group = new Group();
  group.name = 'intro-avodah';
  life.scene.add(group);
  const people: Person[] = [];
  let over = false;

  // ---------- the Mizbeach ----------
  const cx = L.xYisrael - 11 - M.base / 2;
  const footZ = L.ZS - M.fromSouthWall;
  const southZ = footZ - (M.keveshAndMizbeach - M.base);
  const topY = L.azaraFloor + M.yesodHeight + M.sovevHeight + M.topHeight;
  const ground = (x: number, z: number): number => {
    if (Math.abs(x - cx) < M.kevesh.width / 2 && z < footZ && z > southZ - 2) return Math.min(topY, L.azaraFloor + ((footZ - z) / (footZ - southZ)) * (topY - L.azaraFloor));
    return groundOf(x, z);
  };
  const kohen = (x: number, z: number, yaw: number, seed: number, lod = true, look?: Look): Person => {
    const p = addPerson(new Person('kohen', seed, lod, look));
    p.ground = ground;
    p.place(x, ground(x, z), z, yaw);
    p.looksAtYou = false;
    // (the floor of the Azara is in the shade of its walls at this hour)
    p.root.traverse((o) => (o.castShadow = false));
    group.add(p.root);
    people.push(p);
    return p;
  };
  /** Something in both his hands. */
  const give = (p: Person, thing: Object3D | null) => {
    p.heldBoth = thing;
    p.holdBoth(!!thing);
    if (thing) group.add(thing);
  };
  const parts = () => bundleModel(2);

  // ---------- the Kohen Gadol and the segan ----------
  const at = { x: cx + 4.5, z: southZ - 0.7 };
  const kg = kohenGadolFigure(life, 'gold', at.x, topY, at.z, 75);
  group.add(kg.root);
  people.push(kg);
  kg.looksAtYou = false;
  kg.faceTowards(fire.x, fire.z);
  // (not the Kohen Gadol's own face)
  kohen(at.x + 1.5, at.z + 0.5, 90, 333, true, 'kohen-mid').faceTowards(fire.x, fire.z);

  // ---------- those who bring him the parts ----------
  const slot = (i: number): XZ => [at.x - 1.7, at.z + 0.5 + i * APART];
  const down = cx - 5;
  const lane = L.xYisrael - 5.4;
  const tablesZ = southZ - M.base - 34.5; // before the marble tables
  /** Down from the Mizbeach and round to the tables, and back to the foot of the kevesh. */
  const out: XZ[] = [[down, southZ + 2], [down, footZ + 2.6], [lane, footZ + 2.6], [lane, tablesZ], [cx + 8, tablesZ]];
  const back: XZ[] = [[lane - 1.6, tablesZ + 1.6], [lane - 1.6, footZ + 0.8], [slot(0)[0], footZ + 0.8]];
  const line: Person[] = [];
  const stepUp = () => line.forEach((p, i) => void p.walkTo(...slot(i)).then(() => p.faceTowards(at.x, at.z)));
  const follow = async (p: Person, way: readonly XZ[]) => {
    for (const [x, z] of way) {
      await p.walkTo(x, z);
      if (over) return;
    }
  };
  const bringMore = async (p: Person, from = 0) => {
    // `from`: how far along the whole round he starts, when the opening begins
    if (from < out.length) {
      await follow(p, out.slice(from));
      if (over) return;
      p.face(90);
      await new Promise((r) => setTimeout(r, 1200));
      if (over) return;
      give(p, parts());
    }
    await follow(p, back.slice(Math.max(0, from - out.length)));
    if (over) return;
    line.push(p);
    stepUp();
  };
  const waiting = low ? 3 : 5;
  for (let i = 0; i < waiting; i++) {
    const p = kohen(...slot(i), 90, 400 + i);
    if (i === 0) p.faceTowards(at.x, at.z);
    p.speed = 3.6;
    give(p, parts());
    line.push(p);
  }
  const whole = [...out, ...back];
  for (const from of low ? [3, 7] : [2, 3, 4, 6, 7]) {
    const [a, b] = [whole[from - 1], whole[from]];
    const p = kohen((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, 410 + from);
    p.faceTowards(...b);
    p.speed = 3.6;
    if (from >= out.length) give(p, parts());
    void bringMore(p, from);
  }

  // ---------- the others, to and fro ----------
  const wander = async (p: Person, way: readonly XZ[], next: number, thing: Object3D | null) => {
    let step = 1;
    for (let i = next; !over; ) {
      await p.walkTo(...way[i]);
      if (over) return;
      if (i + step < 0 || i + step >= way.length) {
        step = -step;
        // he sets down what he carried, or takes up the next
        if (thing) give(p, p.heldBoth ? null : thing);
        if (thing) thing.visible = !!p.heldBoth;
        await new Promise((r) => setTimeout(r, 900 + Math.random() * 2200));
      }
      i += step;
    }
  };
  const north = southZ - M.base; // the north face of the Mizbeach
  const west = cx - M.base / 2;
  const ways: { way: XZ[]; carries?: 'jug' | 'logs' }[] = [
    { way: [[lane + 1.6, L.C - 3], [lane + 1.6, L.C + 38]] },
    { way: [[lane - 3, north - 4], [west - 4, north - 4]], carries: 'jug' },
    { way: [[west - 8, L.C + 7], [west - 8, L.C - 22], [west + 4, tablesZ + 2.4]], carries: 'jug' },
    { way: [[lane - 0.4, L.C + 58], [lane - 0.4, north - 1]], carries: 'logs' },
    { way: [[cx + 14, north - 17], [cx - 12, north - 17]] },
    { way: [[L.xUlamFront + 3, L.C - 2], [west - 5, L.C - 9], [cx + 8, north - 6.5]] },
    { way: [[cx + 12, tablesZ + 3.6], [west - 6, tablesZ + 3.6]] },
    { way: [[cx + 13, north - 9.5], [lane - 1, north - 21], [lane - 2, tablesZ + 0.5]] },
    { way: [[west - 5, southZ + 26], [west - 5, L.C + 2]], carries: 'logs' },
    { way: [[lane + 0.6, L.C - 34], [lane + 0.6, L.C - 6]], carries: 'jug' },
    { way: [[L.xUlamFront + 2, L.C - 15], [west - 7, L.C - 15], [west - 7, L.C - 44]] },
    { way: [[cx + 11, southZ + 9], [cx + 11, footZ + 5], [lane + 2, footZ + 5]] },
  ];
  ways.forEach(({ way, carries }, n) => {
    if (low && n % 2) return;
    // each somewhere on his way already
    const k = 0.15 + ((n * 0.37) % 0.7);
    const [a, b] = way;
    const p = kohen(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0, 430 + n);
    p.faceTowards(...b);
    p.speed = 2.7 + ((n * 7) % 5) * 0.22;
    bowers.add(p.readyToBow());
    const thing = carries ? workThing(carries) : null;
    if (thing) give(p, thing);
    void wander(p, way, 1, thing);
  });

  // ---------- he takes the parts and throws them ----------
  let next = FIRST_THROW;
  let holding: Object3D | null = null;
  const take = () => {
    const giver = line[0];
    if (!giver?.heldBoth || Math.hypot(giver.root.position.x - slot(0)[0], giver.root.position.z - slot(0)[1]) > 0.6) return;
    holding = giver.heldBoth;
    give(giver, null);
    give(kg, holding);
    line.shift();
    void bringMore(giver);
    window.setTimeout(() => !over && stepUp(), 900);
  };
  const cast = () => {
    if (!holding) return;
    const thrown = holding;
    holding = null;
    kg.heldBoth = null;
    void throwOnFire(life, thrown, fire, { mine: false });
    thrown.removeFromParent();
    // his arms go after them, and down
    kg.holdBoth(true, 1);
    window.setTimeout(() => !over && kg.holdBoth(false), 700);
  };

  return {
    update(t, eye) {
      if (over) return;
      // from far off they aren't seen
      group.visible = eye.distanceToSquared(fire) < 130 * 130;
      if (t > next + 1) next += Math.ceil((t - next) / EVERY) * EVERY; // (the flight was skipped)
      if (t >= next - HOLDS && t < next && !holding) take();
      if (t >= next) {
        cast();
        next += EVERY;
      }
    },
    end() {
      over = true;
      for (const p of people) {
        bowers.delete(p);
        p.remove();
      }
      group.removeFromParent();
    },
  };
}
