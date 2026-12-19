import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { Crowd, Person, addPerson, seat, type Dress, type Place } from './people';

/**
 * The people at work in the lishkot: pounding the ketoret in Beit Avtinas, kneading and baking,
 * washing the innards, salting hides, drawing water, sorting the wood, the Sanhedrin in their
 * seats, and a Kohen going down to immerse in Beit HaTevilah and coming back up.
 *
 * Each place is an `anchor:worker` in the lishkot (and temple) groups, with userData.worker
 * { kind, yaw, dress } (see lishkot.ts). The Sanhedrin sit on the seats listed in
 * item:lishkat-hagazit's userData.seats. Only those near the player move or are drawn.
 */

type Motion = { bone: string; base: number; swing: number; lag?: number }[];

/** How each kind of work moves (radians about each bone's X: arms forward, the back bending). */
const WORK: Record<string, { motion: Motion; period: number }> = {
  // the pestle up and down, the back following a little
  pound: { period: 1.1, motion: [
    { bone: 'Spine', base: 0.15, swing: 0.15 }, { bone: 'RightArm', base: 0.7, swing: 0.6 }, { bone: 'LeftArm', base: 0.7, swing: 0.6 },
    { bone: 'RightForeArm', base: 1.1, swing: -0.5 }, { bone: 'LeftForeArm', base: 1.1, swing: -0.5 },
  ] },
  // leaning over a trough, the hands pushing in turn
  knead: { period: 1.4, motion: [
    { bone: 'Spine', base: 0.35, swing: 0.12 }, { bone: 'RightArm', base: 1.0, swing: 0.3 }, { bone: 'LeftArm', base: 1.0, swing: 0.3, lag: 0.5 },
    { bone: 'RightForeArm', base: 0.4, swing: 0.3 }, { bone: 'LeftForeArm', base: 0.4, swing: 0.3, lag: 0.5 },
  ] },
  // turning over what is on the fire, or stirring a pot, with one hand
  stir: { period: 2.2, motion: [
    { bone: 'Spine', base: 0.2, swing: 0.05 }, { bone: 'RightArm', base: 0.9, swing: 0.35 }, { bone: 'RightForeArm', base: 0.8, swing: -0.4 },
    { bone: 'LeftArm', base: 0.25, swing: 0 },
  ] },
  // bent over the water, both hands washing
  wash: { period: 1.8, motion: [
    { bone: 'Spine', base: 0.55, swing: 0.1 }, { bone: 'RightArm', base: 1.15, swing: 0.3 }, { bone: 'LeftArm', base: 1.15, swing: 0.3, lag: 0.5 },
    { bone: 'RightForeArm', base: 0.3, swing: 0.2 }, { bone: 'LeftForeArm', base: 0.3, swing: 0.2, lag: 0.5 },
  ] },
  // bending down to take up salt, spices or oil, and straightening
  scoop: { period: 2.6, motion: [
    { bone: 'Spine', base: 0.15, swing: 0.45 }, { bone: 'RightArm', base: 0.5, swing: 0.7 }, { bone: 'LeftArm', base: 0.5, swing: 0.6 },
    { bone: 'RightForeArm', base: 0.5, swing: -0.2 }, { bone: 'LeftForeArm', base: 0.5, swing: -0.2 },
  ] },
  // both hands on the crank, round and round
  crank: { period: 2, motion: [
    { bone: 'Spine', base: 0.15, swing: 0.1 }, { bone: 'RightArm', base: 1.1, swing: 0.4 }, { bone: 'LeftArm', base: 1.1, swing: 0.4 },
    { bone: 'RightForeArm', base: 0.6, swing: 0.4, lag: 0.25 }, { bone: 'LeftForeArm', base: 0.6, swing: 0.4, lag: 0.25 },
  ] },
  // holding a scroll open and reading, nodding a little
  read: { period: 3.2, motion: [
    { bone: 'Spine', base: 0.12, swing: 0.08 }, { bone: 'RightArm', base: 0.6, swing: 0.05 }, { bone: 'LeftArm', base: 0.6, swing: 0.05 },
    { bone: 'RightForeArm', base: 1.3, swing: 0 }, { bone: 'LeftForeArm', base: 1.3, swing: 0 },
  ] },
  // holding something out to someone
  offer: { period: 4, motion: [
    { bone: 'RightArm', base: 0.9, swing: 0.2 }, { bone: 'LeftArm', base: 0.85, swing: 0.2 },
    { bone: 'RightForeArm', base: 0.5, swing: 0 }, { bone: 'LeftForeArm', base: 0.5, swing: 0 },
  ] },
  // bending over the animals, looking them over
  inspect: { period: 3.6, motion: [
    { bone: 'Spine', base: 0.45, swing: 0.15 }, { bone: 'RightArm', base: 0.8, swing: 0.3 }, { bone: 'LeftArm', base: 0.4, swing: 0.1 },
  ] },
  // stooping to pick up a log, turning it over, laying it down
  sort: { period: 3, motion: [
    { bone: 'Spine', base: 0.3, swing: 0.5 }, { bone: 'RightArm', base: 0.6, swing: 0.7 }, { bone: 'LeftArm', base: 0.6, swing: 0.7 },
    { bone: 'RightForeArm', base: 0.4, swing: 0.2 }, { bone: 'LeftForeArm', base: 0.4, swing: 0.2 },
  ] },
  // a Levi tuning a kinor before it goes up to the Duchan
  tune: { period: 2.4, motion: [
    { bone: 'Spine', base: 0.1, swing: 0 }, { bone: 'RightArm', base: 0.7, swing: 0.1 }, { bone: 'LeftArm', base: 0.75, swing: 0 },
    { bone: 'RightForeArm', base: 0.8, swing: 0.25 }, { bone: 'LeftForeArm', base: 0.9, swing: 0 },
  ] },
};

interface Busy {
  person: Person;
  at: Vector3;
  tick?: (dt: number) => void;
}

export interface Workers {
  group: Group;
  update(dt: number, eye: Vector3): void;
}

export function buildWorkers(roots: Object3D[], ground: (x: number, z: number) => number): Workers {
  const group = new Group();
  group.name = 'workers';
  const busy: Busy[] = [];
  const anchors: Object3D[] = [];
  for (const r of roots) r.traverse((o) => o.name === 'anchor:worker' && anchors.push(o));
  let seed = 300;
  const wood = new MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8 });

  for (const a of anchors) {
    const w = a.userData.worker as { kind: string; yaw: number; dress: Dress; path?: [number, number][]; dipAt?: number };
    const p = new Person(w.dress, seed++, true);
    if (!p.available) continue;
    const at = a.getWorldPosition(new Vector3());
    p.place(at.x, at.y, at.z, w.yaw);
    group.add(p.root);
    addPerson(p);
    const b: Busy = { person: p, at };
    if (w.kind === 'tevilah' && w.path) b.tick = immersing(p, w.path, w.dipAt ?? 0, ground);
    else {
      const spec = WORK[w.kind];
      if (spec) p.work(spec.motion, spec.period * (0.9 + (seed % 5) * 0.05));
    }
    if (w.kind === 'pound') {
      // the pestle, held upright in his hands
      const pestle = new Mesh(new CylinderGeometry(0.09, 0.14, 1.5, 10), wood);
      pestle.castShadow = true;
      p.held = pestle;
      group.add(pestle);
    }
    if (w.kind === 'crank') {
      const wheel = roots.map((r) => r.getObjectByName('golah-wheel')).find(Boolean);
      if (wheel) b.tick = (dt) => (wheel.rotation.z -= dt * 1.2);
    }
    busy.push(b);
  }

  // the Sanhedrin in Lishkat HaGazit: the sages in their half circle, the scribes before them
  // and the students in their rows, all seated (Sanhedrin 4:3)
  const gazit = roots.map((r) => r.getObjectByName('item:lishkat-hagazit')).find(Boolean);
  const seats = gazit?.userData.seats as { x: number; y: number; z: number; yaw: number; scale: number; who: string }[] | undefined;
  const s = seat();
  if (seats && s) {
    const places: Place[] = seats.map((t) => {
      const k = t.scale;
      // the person stands this far ahead of the seat's middle, so he sits on it
      const ahead = -s.back - 0.35 * k;
      const yaw = (t.yaw * Math.PI) / 180;
      return {
        x: t.x + Math.cos(yaw) * ahead,
        y: t.y - s.height,
        z: t.z - Math.sin(yaw) * ahead,
        yaw: t.yaw,
        dress: 'yisrael' as Dress,
        pose: 'sit' as const,
      };
    });
    const sanhedrin = new Crowd('sanhedrin', places, [], 71);
    group.add(sanhedrin.group);
  }

  return {
    group,
    update(dt, eye) {
      for (const b of busy) {
        // only those near enough to see move and are drawn
        const near = b.person.root.position.distanceToSquared(eye) < 90 * 90;
        b.person.root.visible = near;
        if (b.person.held) b.person.held.visible = near;
        if (near) b.tick?.(dt);
      }
    },
  };
}

/**
 * A Kohen walks down to the mikveh, goes all the way under, comes up, climbs back and stands a
 * while at the top, then goes again. Returns the per-frame step.
 */
function immersing(p: Person, path: [number, number][], dipAt: number, ground: (x: number, z: number) => number): (dt: number) => void {
  p.ground = ground;
  p.speed = 2.6;
  let leg = -1; // walking to path[leg]; -1 = waiting at the top
  let wait = 3;
  let dip = 0; // seconds into the immersion
  const next = () => {
    leg++;
    if (leg >= path.length) {
      leg = -1;
      wait = 6;
      p.face(-90);
      return;
    }
    void p.walkTo(path[leg][0], path[leg][1]).then(() => {
      if (leg === dipAt) dip = 0.001;
      else next();
    });
  };
  return (dt) => {
    if (leg < 0) {
      wait -= dt;
      if (wait <= 0) next();
      return;
    }
    if (dip > 0) {
      // down under the water and up again: 1.2 amot lower for a moment
      dip += dt;
      const g = ground(p.root.position.x, p.root.position.z);
      const d = dip < 1 ? dip : dip < 2.2 ? 1 : Math.max(0, 3.2 - dip);
      p.root.position.y = g - 1.2 * Math.sin((Math.min(d, 1) * Math.PI) / 2);
      if (dip > 3.2) {
        dip = 0;
        p.root.position.y = g;
        next();
      }
    }
  };
}
