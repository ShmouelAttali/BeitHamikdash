import { Group, Mesh, MeshStandardMaterial, CylinderGeometry, Vector3, type Camera, type Object3D } from 'three';
import { cinema } from '../engine/cinema';
import type { Label } from '../engine/interact';
import { MIZBEACH as M, SLAUGHTER } from '../world/measurements';
import { Person, addPerson } from '../world/people';
import { liquid } from './blood';
import { holdBowl, letGo, Station } from './blood-row';
import type { MoreKit } from './more-steps';
import type { Ctx } from './runner';
import { Beast } from './yom-kippur';

/** Turn the camera a little, so that what it looks at isn't behind the step card (on a wide screen, at the left). */
export function besideCard(cam: Camera): void {
  if (window.innerWidth > 800 && window.innerWidth > window.innerHeight) cam.rotateY(0.24);
}

/**
 * The afternoon Tamid as it is seen while the chaburah waits in Ezrat Nashim: it is slaughtered at the
 * eastern of the two rings (Tamid 4:1), its blood is thrown on the north-east corner of the Mizbeach,
 * the ketoret goes in to the Heichal, and the parts are taken up the kevesh and thrown on the fire
 * (Tamid 7:3; the order: Pesachim 5:1). Four short shots.
 */
export async function watchTamid(c: Ctx, k: MoreKit, mizrak: (full?: boolean) => Group): Promise<void> {
  const { life, L, y0, cx, cz } = k;
  const Lo = k.w.layout;
  const ground = k.ground ?? k.w.ground;
  const things: Object3D[] = [];
  const folk: Person[] = [];
  let tick: ((dt: number) => void) | null = null;
  const stop = life.addUpdatable({ update: (dt) => tick?.(dt) });
  let station: Station | null = null;
  const end = () => {
    stop();
    station?.remove();
    things.forEach((t) => t.removeFromParent());
    folk.forEach((p) => p.remove());
    folk.length = 0;
    cinema.stop();
  };
  c.onEnd(end);
  const kohen = (x: number, z: number, yaw: number, seed: number): Person => {
    const p = addPerson(new Person('kohen', seed, true));
    p.ground = ground;
    p.place(x, ground(x, z) || y0, z, yaw);
    p.looksAtYou = false;
    life.scene.add(p.root);
    folk.push(p);
    return p;
  };
  const add = <T extends Object3D>(o: T): T => {
    o.traverse((m) => (m.userData.collision = 'none'));
    life.scene.add(o);
    things.push(o);
    return o;
  };
  /** A slow camera, from one place to another, looking at a point. */
  const shot = async (text: Label, from: Vector3, to: Vector3, at: Vector3, seconds: number) => {
    c.say(text, 'note');
    void cinema.play((t, cam) => {
      const s = Math.min(1, t / seconds);
      cam.position.lerpVectors(from, to, s * s * (3 - 2 * s));
      cam.lookAt(at);
      besideCard(cam);
    }, Infinity);
    await c.sleep(seconds * 1000);
  };
  const mzN = cz - M.base / 2;
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

  // 1: the shechita, at the second ring
  const r = { x: cx + 7.2, z: mzN - SLAUGHTER.toRings - 3 };
  const lamb = new Beast('lamb', ground);
  add(lamb.root);
  const shochet = kohen(r.x, r.z, 0, 611);
  const receiver = kohen(r.x, r.z, 0, 612);
  station = new Station(life, lamb, shochet, receiver, mizrak(), { x: r.x, z: r.z - 1.2, yaw: -90 }, y0, 2.2);
  tick = (dt) => station!.update(dt);
  await shot(L('🐑 שוחטים את התמיד של בין הערביים, והכהן מקבל את הדם במזרק', '🐑 The afternoon Tamid is slaughtered, and the Kohen receives the blood in the mizrak'), v(r.x + 5.2, y0 + 4.4, r.z - 3), v(r.x + 4, y0 + 3.6, r.z - 1.8), v(r.x - 0.4, y0 + 0.9, r.z), 7.4);

  // 2: the blood, on the north-east corner
  station.remove();
  station = null;
  shochet.root.visible = receiver.root.visible = false;
  const corner = k.blood.neCorner;
  const thrower = kohen(corner.x + 2.6, corner.z - 5.4, -60, 613);
  thrower.speed = 2.6;
  const bowl = add(mizrak(true));
  let thrown = 0;
  let gone = false;
  tick = (dt) => {
    const a = thrower.root.rotation.y;
    if (thrown) thrown += dt;
    const swing = thrown ? Math.sin(Math.min(1, thrown / 0.7) * Math.PI) : 0;
    bowl.position.copy(thrower.root.position).add(v(Math.cos(a) * (0.85 + swing * 0.3), 2.05 + swing * 0.3, -Math.sin(a) * (0.85 + swing * 0.3)));
    bowl.rotation.set(0, a, -swing * 1.1, 'YXZ');
    holdBowl(thrower, bowl.position);
    if (thrown > 0.3 && !gone) {
      gone = true;
      bowl.getObjectByName('blood')!.visible = false;
      void liquid(life, bowl.position.clone(), corner, { color: 0x6a0a0c, ms: 420, arc: 0.4, width: 0.06, onLand: () => k.blood.neMarks.forEach((m) => m.show(60)) });
    }
  };
  void thrower.walkTo(corner.x + 2.1, corner.z - 2.3).then(() => {
    thrower.faceTowards(corner.x, corner.z);
    window.setTimeout(() => (thrown = 0.001), 900);
  });
  await shot(L('🩸 זורקים את הדם על המזבח', '🩸 The blood is thrown on the Mizbeach'), v(corner.x + 9, y0 + 5, corner.z - 9), v(corner.x + 7, y0 + 4.2, corner.z - 7), v(corner.x + 0.6, y0 + 3.2, corner.z - 0.6), 6);

  // 3: the ketoret goes in
  letGo(thrower);
  bowl.visible = false;
  thrower.root.visible = false;
  k.openHeichal();
  const maktir = kohen(Lo.xUlamFront + 14, Lo.C, 180, 614);
  maktir.speed = 3;
  const kaf = add(mizrak());
  tick = () => {
    const a = maktir.root.rotation.y;
    kaf.position.copy(maktir.root.position).add(v(Math.cos(a) * 0.85, 2.15, -Math.sin(a) * 0.85));
    holdBowl(maktir, kaf.position);
  };
  void maktir.walkTo(Lo.xUlamFront - 6, Lo.C);
  await shot(L('🕯️ מקטירים את הקטורת ומדליקים את הנרות בהיכל', '🕯️ The ketoret is offered and the lamps are lit in the Heichal'), v(Lo.xUlamFront + 24, y0 + 5.5, Lo.C - 7), v(Lo.xUlamFront + 19, y0 + 6, Lo.C - 4), v(Lo.xUlamFront, y0 + 11, Lo.C), 5.5);

  // 4: the parts go up the kevesh, one Kohen after another, and onto the fire
  letGo(maktir);
  maktir.root.visible = kaf.visible = false;
  const zTop = k.spots.keveshHead.z;
  const meat = new MeshStandardMaterial({ color: 0x6e2a22, roughness: 0.7 });
  const fat = new MeshStandardMaterial({ color: 0xd8c4a4, roughness: 0.7 });
  const carriers = Array.from({ length: 6 }, (_, i) => {
    const p = kohen(cx + (i % 2 ? 1.6 : -1.6), zTop + 5 + i * 3.4, 90, 620 + i);
    p.speed = 2.7;
    const part = new Group();
    const leg = new Mesh(new CylinderGeometry(0.17, 0.07, 0.95, 12), i % 3 === 2 ? fat : meat);
    leg.rotation.z = Math.PI / 2;
    leg.scale.y = 0.8;
    part.add(leg);
    add(part);
    void p.walkTo(p.root.position.x, zTop + 0.6);
    return { p, part, off: 0, from: v(0, 0, 0), waited: 0 };
  });
  tick = (dt) => {
    for (const q of carriers) {
      if (q.off) {
        q.off = Math.min(1, q.off + dt / 0.9);
        q.part.position.lerpVectors(q.from, k.fire.clone().add(v(q.p.root.position.x > cx ? 1 : -1, 0.7, 0.6)), q.off);
        q.part.position.y += Math.sin(q.off * Math.PI) * 1.6;
        q.part.rotation.x += dt * 5 * (1 - q.off);
        continue;
      }
      const a = q.p.root.rotation.y;
      q.part.position.copy(q.p.root.position).add(v(Math.cos(a) * 0.8, 2.1, -Math.sin(a) * 0.8));
      q.part.rotation.set(0, a + Math.PI / 2, 0);
      holdBowl(q.p, q.part.position.clone().add(v(0, -0.12, 0)));
      if (q.p.root.position.z < zTop + 0.75 && (q.waited += dt) > 0.4) {
        q.off = 0.001;
        q.from.copy(q.part.position);
        letGo(q.p);
        c.chime(0.14, 'sizzle', false);
        // he makes way for the next
        void q.p.walkTo(q.p.root.position.x + (q.p.root.position.x > cx ? 2.6 : -2.6), zTop + 2.4);
      }
    }
  };
  await shot(L('🔥 מעלים את האיברים בכבש, וזורקים אותם על האש', '🔥 The parts are taken up the kevesh and thrown on the fire'), v(cx + 13, k.topY + 5.5, zTop + 9), v(cx + 9, k.topY + 4.2, zTop + 5), v(cx, k.topY + 0.8, zTop - 1), 9);
  end();
}
