import { Group, Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import type { Cradle, Person } from '../world/people';
import { handModel } from './hands';
import type { Ctx } from './runner';
import type { Line } from './talk';

/**
 * Tenufah: what is waved lies on the owner's palms, and the Kohen's hands are under his; they move it
 * away and back, up and down (Rambam, Ma'aseh HaKorbanot 9:6–8; Menachot 5:6). You are the Kohen: the
 * owner comes and stands facing you, takes the load on his palms, and your own hands go under them.
 * ASSUMPTION: how far and how fast it is moved.
 */

const L = (he: string, en: string): Label => ({ he, en });
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Said while it is done, and on the step card (on a phone only heard). */
const said = (icon: string, text: Label): Line => ({ who: L('תנופה', 'Tenufah'), icon, text, echo: true });
const WORDS = {
  hands: said('👐', L('החלק המונף על כפות הבעלים, וידי הכהן מתחת לידיו', 'What is waved lies on the owner\'s palms, and the Kohen\'s hands are under his')),
  out: said('↔️', L('מוליך ומביא', 'Away and back')),
  up: said('↕️', L('מעלה ומוריד', 'Up and down')),
};

/** How far apart the two stand, and where the load is at rest: before the owner, and how high (amot). */
const APART = 2.05;
const REST = { ahead: 0.98, high: 2.3 };
const OUT = 0.3;
const UP = 0.5;
/** Seconds: onto his palms, a moment still, away and back, up and down, a moment still. */
const LAY = 0.9;
const PAUSE = 0.5;
const STROKE = 2.4;
const T1 = LAY + PAUSE;
const T2 = T1 + STROKE + 0.3;
const END = T2 + STROKE + 0.4;

/** Out and back (0..1..0), stopping a moment at the far end. */
const outAndBack = (t: number) => smooth(t / (STROKE * 0.42)) * (1 - smooth((t - STROKE * 0.58) / (STROKE * 0.42)));

/** The owner comes to you, and you wave `load` (still in your hands) with him. Afterwards it is out of your hands. */
export async function tenufah(life: Experience, c: Ctx, owner: Person, load: Group): Promise<void> {
  const hands = new Group();
  hands.name = 'tenufah-hands';
  let stop = () => {};
  const speed = owner.speed;
  life.standStill(true);
  const cleanup = () => {
    stop();
    life.standStill(false);
    hands.removeFromParent();
    load.removeFromParent();
    if (owner.heldBoth === load) {
      owner.heldBoth = null;
      owner.holdBoth(false);
      owner.hands('relaxed');
    }
    owner.speed = speed;
  };
  c.onEnd(cleanup); // (skipped in the middle)
  try {
    // he comes straight to you, and you turn to him
    const eye = life.eye;
    const away = owner.root.position.clone().sub(eye).setY(0);
    if (away.length() < 0.3) away.copy(life.gaze).setY(0);
    away.normalize();
    const look = new Vector3();
    stop = life.addUpdatable({ update: (dt) => life.turnToward(look.copy(owner.root.position).setY(owner.root.position.y + REST.high + 0.15), dt) });
    /** The words and the motion go together: each waits for the other. */
    const tell = (line: Line) => {
      c.sub({ hint: line.text });
      const done = c.talk(line);
      done.catch(() => undefined); // (skipped before it is awaited below)
      return done;
    };
    let telling = tell(WORDS.hands);
    owner.speed = 3;
    let here = false;
    void owner.walkTo(eye.x + away.x * APART, eye.z + away.z * APART).then(() => (here = true));
    await c.until(() => here);
    owner.faceTowards(eye.x, eye.z);
    owner.holdBoth(true, 0.6);
    await c.sleep(650);
    stop();

    // from your hands onto his palms: from here on it is kept before him, and his arms reach to it
    load.updateWorldMatrix(true, false);
    owner.root.updateMatrixWorld(true);
    const from = owner.root.worldToLocal(load.getWorldPosition(new Vector3()));
    const under = { fingers: [1, 0, 0], palm: [0, 1, 0] } as const;
    const cradle: Cradle = {
      at: [from.x, from.y, from.z],
      atOnce: true,
      left: { at: [0, 0.035, -0.24], fingers: [...under.fingers], palm: [...under.palm] },
      right: { at: [0, 0.035, 0.24], fingers: [...under.fingers], palm: [...under.palm] },
    };
    load.userData.cradle = cradle;
    life.scene.attach(load);
    c.drop();
    life.scene.attach(load); // (drop() took it out of the world)
    owner.heldBoth = load;
    c.chime(0.2, 'take');

    // your own hands, palms up under his
    for (const side of [1, -1] as const) {
      const h = handModel(side, 'open', 1.4);
      h.rotation.order = 'YXZ';
      h.rotation.set(0.12, side * 0.12, Math.PI);
      h.position.set(side * 0.25, -0.13, 0.14);
      hands.add(h);
    }
    hands.rotation.y = Math.atan2(-away.x, -away.z);
    life.scene.add(hands);

    let t = 0;
    let gate = T1; // the motion stops here until the words before it are said
    stop = life.addUpdatable({
      update: (dt) => {
        t = Math.min(gate, t + dt);
        const k = smooth(t / LAY);
        const out = outAndBack(t - T1);
        const up = outAndBack(t - T2);
        cradle.at[0] = from.x + (REST.ahead - from.x) * k - out * OUT; // away from you is toward him
        cradle.at[1] = from.y + (REST.high - from.y) * k + up * UP;
        cradle.at[2] = from.z * (1 - k);
        // yours come up under his as he takes it
        hands.position.copy(load.position);
        hands.position.y -= (1 - k) * 0.5;
        // your eyes go with it, gently
        if (t < T1 || t > T2) life.turnToward(look.copy(load.position), dt);
      },
    });
    for (const [at, next, line] of [
      [T1, T2, WORDS.out],
      [T2, END, WORDS.up],
    ] as const) {
      await c.until(() => t >= at);
      await telling;
      gate = next;
      telling = tell(line);
      c.chime(0.22, 'whoosh');
      await c.until(() => t >= at + STROKE * 0.55);
      c.chime(0.16, 'whoosh');
    }
    await c.until(() => t >= END);
    await telling;
  } finally {
    cleanup();
  }
}
