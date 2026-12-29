import { Box3, Group, CylinderGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, Vector2, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import { SmokeColumn } from '../engine/fx/fire';
import type { Label } from '../engine/interact';
import { PLAIN } from '../engine/player-body';
import { lang } from '../ui/i18n';
import { avtinasRoom, Heap, mixedPowder, OWN_HOLD, pestleAt, pestleModel, SPICES, today } from '../world/avtinas';
import { addPerson, Person, type Look } from '../world/people';
import { workersAway } from '../world/workers';
import { liquid } from './blood';
import { holdBowl, letGo } from './blood-row';
import { fistAt, ownHand, palmAt } from './hands';
import type { MoreKit } from './more-steps';
import { ease, ownScene, tweens } from './own-scene';
import { besideCard } from './pesach-tamid';
import type { Choice, Ctx, StepDef } from './runner';
import { sprinkleSalt } from './salt';
import type { Line } from './talk';

/**
 * Scenario 5: one of the house of Avtinas makes the ketoret of the whole year (the room: world/avtinas.ts).
 *
 *  - the megillah of the spices, which the family taught to nobody else (Yoma 38a);
 *  - the tziporen is rubbed with nine kabin of borit karshina and then soaked in twenty-one kabin of wine of
 *    Kafrisin (Rambam, Klei HaMikdash 2:5; Keritot 6a);
 *  - eleven spices are weighed, 368 maneh in all (Keritot 6a; Rambam 2:3);
 *  - each is ground by itself, and he who grinds says "hadek heitev, heitev hadek" (Keritot 6b; Rambam 2:5);
 *  - all is mixed, with a quarter kav of salt of Sedom, a little kippat haYarden and a little of the plant that
 *    makes the smoke rise (Rambam 2:3); honey would make it unfit (Keritot 6a; Rambam 2:8);
 *  - 365 maneh for the days of the year, half in the morning and half in the afternoon, and three from which the Kohen
 *    Gadol fills his hands on Yom Kippur, ground again on its eve (Keritot 6a-b; Rambam 2:3).
 *
 * ASSUMPTIONS: how the work was shared out (you weigh it all, grind two of the spices, and the family grinds the
 * others), that the weighing comes after the soaking, how long the tziporen was soaked, and the plain white clothes
 * (making the ketoret is not avodah at the Mizbeach).
 */
const UP = new Vector3(0, 1, 0);
/** Where each stone lies on the pan. */
const SLOTS: [number, number][] = [[-0.24, 0], [0.36, 0.05], [0.08, 0.46], [0.02, -0.5], [0.42, -0.4], [0.45, 0.4], [-0.42, 0.45]];
/** The two you grind yourself. */
const YOURS = [0, 10];
const POUNDS = 7;

export function avtinas(o: { k: MoreKit }): { steps: StepDef[]; reset: () => void; update: (dt: number) => void } {
  const { k } = o;
  const { life, L, S, y0, find } = k;
  const ground = k.ground ?? k.w.ground;
  const found = avtinasRoom();
  if (!found) return { steps: [], reset: () => undefined, update: () => undefined };
  const R = found;
  const at = (x: number, z: number, y = 0) => new Vector3(R.at.x + x, R.at.y + y, R.at.z + z);
  const spot = (x: number, z: number, yaw: number) => ({ ...S(R.at.x + x, R.at.z + z, yaw, y0), exact: true });
  const inside = spot(0, -3.4, 180);
  const byScale = spot(0, -2, 180);
  /** By the pan of the stones, and by the pan of the spices. */
  const byStones = spot(-1.6, -0.75, 180);
  const bySpice = spot(1.6, -0.75, 180);
  const byTable = spot(4.1, 0, 270);
  const byMortar = spot(R.mortar.at.x, R.mortar.at.z - 1.12, 180);
  const byMix = spot(R.mix.at.x, R.mix.at.z - 1.45, 180);
  const byStore = spot(-3.9, -4.9, 90);

  // ---------- how far the work has come ----------
  const homes = new Map<Object3D, { parent: Object3D; at: Vector3 }>();
  for (const v of [R.borit, R.jug, R.soak, R.salt, R.kippah, R.smoke, ...R.heaps, ...R.basins, ...R.stones.map((s) => s.model), R.store.year, R.store.kippur]) homes.set(v, { parent: v.parent!, at: v.position.clone() });
  const home = (v: Object3D) => {
    const h = homes.get(v)!;
    h.parent.add(v);
    v.position.copy(h.at);
    v.rotation.set(0, 0, 0);
  };
  const mixSize = R.mix.heap.scale.clone();
  const mixFill = (n: number, even: boolean) => {
    R.mix.heap.visible = n > 0;
    R.mix.heap.material = mixedPowder(even);
    R.mix.heap.scale.set(mixSize.x, mixSize.y * (0.35 + 0.65 * n), mixSize.z);
    R.mix.heap.position.y = 0.42 + 0.36 * n;
  };
  const weighed = new Set<number>();
  const drawScroll = () => {
    const he = lang() === 'he';
    R.scroll.draw(SPICES.map((s, i) => ({ text: he ? s.he : s.en.replace(/ \(.*/, ''), amount: he ? `${s.maneh} מנה, ${today(s.maneh).he}` : `${s.maneh} maneh, ${today(s.maneh).en.replace('about ', '~')}`, done: weighed.has(i) })), he ? 'סממני הקטורת' : 'The spices of the ketoret', he);
  };
  const full = (v: Group, on: boolean) => {
    const f = v.getObjectByName('inside');
    if (f) f.visible = on;
  };
  /** Things of a step that is over. */
  const things = new Set<Object3D>();
  const clear = () => {
    for (const t of things) t.removeFromParent();
    things.clear();
  };
  /**
   * The room as it is after so many steps: 0 before the work, 1 the megillah read, 2 the tziporen ready, 3 all
   * weighed, 4 all ground, 5 mixed, 6 put away. null: as it is when nobody plays here, work going on.
   */
  const show = (stage: number | null) => {
    clear();
    for (const v of homes.keys()) home(v);
    const n = stage ?? 0;
    weighed.clear();
    if (n >= 3) SPICES.forEach((_, i) => weighed.add(i));
    R.heaps.forEach((h, i) => {
      h.ground(n >= 4 ? 1 : 0);
      h.clean(n >= 2);
      h.amount(n >= 5 || (stage !== null && n < 2 && i === 1) ? 0 : 1);
    });
    R.soak.heap!.clean(false);
    R.soak.heap!.visible = stage !== null && n < 2;
    R.soak.heap!.scale.setScalar(1);
    R.soak.wine!.visible = false;
    if (R.soak.heap!.visible) R.heaps[1].clean(false);
    full(R.borit, n < 2);
    full(R.salt, true);
    R.mortarFill.visible = stage === null;
    if (stage === null || n === 5) mixFill(1, true);
    else mixFill(0, false);
    weigh.stones = weigh.spice = 0;
    R.scale.tilt((weigh.tilt = 0));
    for (const v of [R.store.year, R.store.kippur]) v.getObjectByName('cover')!.visible = stage === null || n >= 6;
    drawScroll();
  };
  /** What lies in the two pans, in maneh. The beam goes down to the heavier. */
  const weigh = { stones: 0, spice: 0, tilt: 0 };

  // ---------- the family ----------
  const folk: { elder?: Person; brother?: Person; young?: Person } = {};
  const extra: Person[] = [];
  const person = (x: number, z: number, look: Look, seed: number): Person => {
    const p = addPerson(new Person('levi', seed, false, look, PLAIN));
    p.ground = ground;
    const w = at(x, z);
    p.place(w.x, w.y, w.z, 0);
    life.scene.add(p.root);
    extra.push(p);
    return p;
  };
  const places = { elder: [3.75, -2], brother: [R.mortar.at.x - 1.9, R.mortar.at.z + 0.2], young: [5.4, -3.1] } as const;
  const family = () => {
    workersAway.in = new Box3(at(-7, -7, -1), at(7, 7, 8));
    if (folk.elder) return;
    folk.elder = person(...places.elder, 'kohen-elder', 801);
    folk.brother = person(...places.brother, 'kohen-mid', 802);
    folk.young = person(...places.young, 'kohen-young', 803);
    const c = at(0, -2);
    for (const p of [folk.elder, folk.brother, folk.young]) p.faceTowards(c.x, c.z);
  };
  const ELDER = L('זקן בית אבטינס', 'The elder of Beit Avtinas');
  const elder = (text: Label): Line => ({ who: ELDER, by: folk.elder, icon: '🧓', text });
  const brother = (text: Label): Line => ({ who: L('אחיכם', 'Your brother'), by: folk.brother, icon: '🧔', text });
  const young = (text: Label): Line => ({ who: L('הצעיר במשפחה', 'The youngest of the family'), by: folk.young, icon: '👦', text });

  // ---------- doing things ----------
  const add = <T extends Object3D>(t: T): T => {
    t.traverse((x) => (x.userData.collision = 'none'));
    life.scene.add(t);
    things.add(t);
    return t;
  };
  const gone = (t: Object3D) => {
    t.removeFromParent();
    things.delete(t);
  };
  /** Before your chest, as you stand now. */
  const chest = (ahead = 0.85, down = 1.15) => {
    const g = life.gaze.clone().setY(0).normalize();
    return life.eye.clone().addScaledVector(g, ahead).setY(life.eye.y - down);
  };
  /** The nearest place to `p` that your arms reach. */
  const reach = (p: Vector3) => {
    const d = p.clone().sub(life.eye).setY(0);
    const far = Math.min(d.length(), 0.92);
    return life.eye.clone().add(d.setLength(far || 0.01)).setY(Math.min(life.eye.y - 0.85, Math.max(life.eye.y - 1.35, p.y)));
  };
  /** You come up to the work, within your arms' reach, and look at it. What comes back takes you to where you were. */
  const stand = async (c: Ctx, at: { x: number; z: number }, work: Vector3, ms = 360) => {
    const from = life.eye.clone();
    const seen = from.clone().addScaledVector(life.gaze, from.distanceTo(work));
    const go = (a: { x: number; z: number }, b: { x: number; z: number }, u: Vector3, v: Vector3) =>
      tweens(life, c)(ms, (x) => {
        const e = ease(x);
        life.stand(a.x + (b.x - a.x) * e, a.z + (b.z - a.z) * e);
        life.look(u.clone().lerp(v, e));
      });
    await go(from, at, seen, work);
    return () => go(at, from, work, seen);
  };
  /** Your two hands at the two sides of a thing `r` wide (its own origin at its foot), `up` above its foot. */
  const underneath = (r: number, up: number) => {
    const g = new Group();
    const g0 = life.gaze.clone().setY(0).normalize();
    const right = g0.clone().cross(UP);
    for (const s of [1, -1] as const) {
      const h = ownHand(s, 'open');
      palmAt(h, right.clone().multiplyScalar(s * r * 0.86).addScaledVector(UP, up).addScaledVector(g0, -0.06), g0.clone().addScaledVector(right, -0.3 * s), right.clone().multiplyScalar(-s).addScaledVector(UP, 0.6));
      g.add(h);
    }
    return g;
  };
  /**
   * A thing comes to your hands, you hold it over `to`, and `there` is done with it (then it goes back to its
   * place, unless it stays). It is out of your hands only on its way from the table and back to it.
   */
  const handle = async (c: Ctx, thing: Object3D, r: number, to: Vector3, there: (tween: ReturnType<typeof tweens>) => Promise<void>, back = true, up = r * 0.5, pace = 1) => {
    const tween = tweens(life, c);
    const hands = underneath(r, up);
    const follow = life.addUpdatable({ update: () => void (hands.position.copy(thing.position), hands.quaternion.copy(thing.quaternion)) });
    const from = thing.getWorldPosition(new Vector3());
    const parent = thing.parent!;
    const start = thing.position.clone();
    life.scene.attach(thing);
    c.onEnd(() => {
      follow();
      hands.removeFromParent();
      if (thing.parent === life.scene) parent.add(thing), thing.position.copy(start), thing.rotation.set(0, 0, 0);
    });
    const held = chest();
    const over = reach(to);
    c.chime(0.2, 'take');
    const move = (a: Vector3, b: Vector3, ms: number, arc = 0) =>
      tween(ms * pace, (x) => void (thing.position.lerpVectors(a, b, ease(x)).y += arc * Math.sin(Math.PI * x)));
    await move(from, held, 330, 0.25);
    add(hands);
    await move(held, over, 480, 0.1);
    await there(tween);
    if (back) {
      await move(over, held, 380);
      gone(hands);
      await move(held, from, 330, 0.25);
      parent.attach(thing);
      thing.position.copy(start);
      thing.rotation.set(0, 0, 0);
    } else gone(hands);
    follow();
  };
  /** Grains run down from `from()` to `to` for `ms`. */
  const run = (from: () => Vector3, to: Vector3, color: number, ms: number, wide = 0.1): Promise<void> => {
    const N = 260;
    const m = add(new InstancedMesh(new SphereGeometry(0.014, 5, 4), new MeshStandardMaterial({ color, roughness: 1 }), N));
    m.frustumCulled = false;
    const bits = Array.from({ length: N }, (_, i) => ({ t: (i / N) * (ms - 320), a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * wide, at: null as Vector3 | null }));
    const mat = new Matrix4();
    const v = new Vector3();
    return new Promise((done) => {
      let t = 0;
      const draw = () =>
        bits.forEach((b, i) => {
          const x = (t - b.t) / 320;
          if (x < 0 || x > 1) return m.setMatrixAt(i, mat.makeScale(0, 0, 0));
          b.at ??= from().clone();
          v.set(b.at.x + (to.x - b.at.x) * x + Math.cos(b.a) * b.r * (0.4 + x), b.at.y + (to.y - b.at.y) * x * x, b.at.z + (to.z - b.at.z) * x + Math.sin(b.a) * b.r * (0.4 + x));
          m.setMatrixAt(i, mat.makeTranslation(v.x, v.y, v.z));
        });
      draw();
      const stop = life.addUpdatable({
        update: (dt: number) => {
          t += dt * 1000;
          draw();
          m.instanceMatrix.needsUpdate = true;
          if (t < ms) return;
          stop();
          gone(m);
          m.dispose();
          done();
        },
      });
    });
  };
  /** A small vessel is tipped over `into`, and what is in it runs down. */
  const tipInto = (c: Ctx, v: Group, r: number, into: Vector3, color: number, ms = 1300) =>
    handle(c, v, r, into.clone().add(new Vector3(0, 0.55, 0)), async (tween) => {
      const toMe = life.eye.clone().sub(into).setY(0).normalize();
      const axis = toMe.clone().cross(UP).negate(); // it is tipped away from you
      const tip = (x: number) => v.quaternion.setFromAxisAngle(axis, -1.5 * x);
      await tween(420, (x) => tip(ease(x)));
      c.chime(0.22, 'salt');
      full(v, false);
      await run(() => v.position.clone().addScaledVector(toMe, -r * 0.7).addScaledVector(UP, 0.05), into, color, ms, r * 0.5);
      await tween(320, (x) => tip(1 - ease(x)));
    });
  /** A basin of spice comes to your hands and is poured out over `into`: `fill` gets how much has run down. */
  const pour = (c: Ctx, i: number, into: Vector3, fill: (x: number) => void, pace = 1) => {
    const v = R.basins[i];
    const wide = R.heaps[i].r / 0.9;
    return handle(c, v, wide, into.clone().add(new Vector3(0, 0.5, 0)), async (tween) => {
      const toMe = life.eye.clone().sub(into).setY(0).normalize();
      const axis = toMe.clone().cross(UP).negate();
      const tip = (x: number) => v.quaternion.setFromAxisAngle(axis, -1.25 * x);
      await tween(300 * pace, (x) => tip(ease(x)));
      c.chime(0.24, 'ash');
      const ms = 900 * pace;
      void run(() => v.position.clone().addScaledVector(toMe, -wide * 0.8).addScaledVector(UP, 0.1), into, SPICES[i].color, ms, wide * 0.4);
      await tween(ms, (x) => {
        R.heaps[i].amount(1 - x);
        fill(x);
      });
      await tween(220 * pace, (x) => tip(1 - ease(x)));
    }, true, wide * 0.45, pace);
  };
  /** The hours pass: the picture goes dark for a moment, and `during` changes the room. */
  const hours = async (c: Ctx, text: Label, during: () => void) => {
    const v = document.createElement('div');
    v.style.cssText = 'position:fixed;inset:0;background:#0b0705;opacity:0;transition:opacity .8s;z-index:15;pointer-events:none;display:flex;align-items:center;justify-content:center;color:#ecd9b0;font-size:1.6rem;text-align:center;padding:2rem';
    v.textContent = text[lang()];
    document.body.append(v);
    requestAnimationFrame(() => (v.style.opacity = '1'));
    try {
      await c.sleep(1000);
      during();
      await c.sleep(1900);
    } finally {
      v.style.opacity = '0';
      window.setTimeout(() => v.remove(), 900);
    }
  };

  const begin = (stage: number) => {
    family();
    show(stage);
  };

  // ---------- the weighing ----------
  const mishkal = async (c: Ctx) => {
    const tween = tweens(life, c);
    const on = new Set<number>();
    const west = R.scale.west.getObjectByName('load')!;
    const east = R.scale.east.getObjectByName('load')!;
    c.onEnd(() => east.clear());
    const sum = () => [...on].reduce((a, i) => a + R.stones[i].maneh, 0);
    let wrong = 0;
    const hint = (): Label => {
      const n = sum();
      const w = weighed.size;
      const next = SPICES.findIndex((_, i) => !weighed.has(i));
      if (!w && !n) return L('הביטו במשקולת ולחצו E: היא עולה על הכף הימנית. הצרי שוקל 70 מנה: 50 ועוד 20', 'Look at a stone and press E: it goes on the right pan. The tzori weighs 70 maneh: 50 and 20');
      if (wrong > 1) {
        const s = SPICES[next];
        return L(`${s.he}: ${s.maneh} מנה. על הכף יש עכשיו ${n}`, `${s.en}: ${s.maneh} maneh. On the pan now: ${n}`);
      }
      return L(`נשקלו ${w} מתוך 11. על הכף: ${n} מנה. בחרו סממן שזה משקלו לפי המגילה, או החליפו משקולות`, `${w} of 11 weighed. On the pan: ${n} maneh. Choose a spice of that weight in the megillah, or change the stones`);
    };
    while (weighed.size < SPICES.length) {
      const choices: Choice[] = R.stones.map((s, i) => ({
        id: `s${i}`,
        object: s.model,
        range: 12,
        label: on.has(i) ? L(`להוריד את המשקולת של ${s.maneh} מנה (${today(s.maneh).he})`, `Take off the ${s.maneh} maneh stone (${today(s.maneh).en})`) : L(`לשים משקולת של ${s.maneh} מנה (${today(s.maneh).he})`, `Put on the ${s.maneh} maneh stone (${today(s.maneh).en})`),
        hit: [0.3, 0.4, 0.3],
      }));
      SPICES.forEach((s, i) => {
        if (weighed.has(i)) return;
        choices.push({ id: `b${i}`, object: R.basins[i], range: 14, enabled: () => on.size > 0, label: L(`לשקול ${s.he}`, `Weigh the ${s.en}`), hit: [s.maneh === 70 ? 1.4 : s.maneh > 3 ? 0.9 : 0.65, 0.9, 1.2] });
      });
      const id = await c.choose(choices, { where: byScale, hint });
      const i = Number(id.slice(1));
      if (id[0] === 's') {
        const s = R.stones[i];
        if (on.has(i)) {
          on.delete(i);
          weigh.stones = sum();
          const from = s.model.getWorldPosition(new Vector3());
          life.scene.attach(s.model);
          s.model.rotation.set(0, 0, 0);
          const to = homes.get(s.model)!.parent.localToWorld(s.home.clone());
          c.chime(0.2, 'take');
          await tween(420, (x) => (s.model.position.lerpVectors(from, to, ease(x)).y += 0.5 * Math.sin(Math.PI * x)));
          home(s.model);
        } else {
          const slot = () => west.localToWorld(new Vector3(SLOTS[i][0], 0, SLOTS[i][1]));
          const back = await stand(c, byStones, slot(), 300);
          await handle(c, s.model, 0.1 * Math.cbrt(s.maneh), slot().add(new Vector3(0, 0.15, 0)), async () => undefined, false, 0.04, 0.8);
          const from = s.model.position.clone();
          await tween(160, (x) => void s.model.position.lerpVectors(from, slot(), ease(x)));
          west.add(s.model);
          s.model.position.set(SLOTS[i][0], 0, SLOTS[i][1]);
          s.model.rotation.set(0, 0, 0);
          on.add(i);
          weigh.stones = sum();
          c.chime(0.3, 'place');
          await back();
        }
        continue;
      }
      const s = SPICES[i];
      if (sum() !== s.maneh) {
        // nothing is poured by a wrong weight
        wrong++;
        await c.talk(sum() < s.maneh
          ? elder(L('המשקולות קלות מדי לסממן הזה. הסתכלו במגילה.', 'The stones are too light for this spice. Look in the megillah.'))
          : elder(L('המשקולות כבדות מדי לסממן הזה. הסתכלו במגילה.', 'The stones are too heavy for this spice. Look in the megillah.')));
        continue;
      }
      // it runs down onto the other pan until the beam stands level
      wrong = 0;
      const heap = new Heap(s, 0.62 * Math.cbrt(s.maneh / 70), i + 31);
      if (i === 1) heap.clean(true);
      heap.amount(0);
      east.add(heap);
      const pan = () => east.getWorldPosition(new Vector3());
      const back = await stand(c, bySpice, pan(), 300);
      await pour(c, i, pan(), (x) => {
        heap.amount(x);
        weigh.spice = x * s.maneh;
      });
      weigh.spice = s.maneh;
      await back();
      c.chime(0.3, 'place');
      weighed.add(i);
      drawScroll();
      c.say(L(`⚖️ ${s.he}: ${s.maneh} מנה, ${today(s.maneh).he}`, `⚖️ ${s.en}: ${s.maneh} maneh, ${today(s.maneh).en}`), 'done');
      await c.sleep(1100); // it stands level
      // and it is put back into its basin
      c.chime(0.2, 'ash');
      await tween(500, (x) => {
        heap.amount(1 - x);
        weigh.spice = (1 - x) * s.maneh;
        R.heaps[i].amount(x);
      });
      heap.removeFromParent();
      weigh.spice = 0;
    }
    for (const i of on) home(R.stones[i].model);
    on.clear();
    weigh.stones = 0;
  };

  // ---------- the grinding ----------
  const grind = async (c: Ctx, i: number) => {
    const tween = tweens(life, c);
    const s = SPICES[i];
    const m = at(R.mortar.at.x, R.mortar.at.z);
    await stand(c, byMortar, m.clone().add(new Vector3(0, 0.8, 0)));
    const heap = add(new Heap(s, 0.6, i + 90));
    heap.position.copy(m).add(new Vector3(0, 0.52, 0));
    heap.amount(0);
    const size = s.maneh === 70 ? 1 : 0.55;
    await pour(c, i, m.clone().add(new Vector3(0, 0.75, 0)), (x) => heap.amount(size * x));
    const pestle = add(pestleModel());
    const toYou = new Vector3(byMortar.x, m.y, byMortar.z).sub(m).normalize();
    for (const [side, h] of [[1, OWN_HOLD.right], [-1, OWN_HOLD.left]] as const) {
      const hand = ownHand(side, 'grip');
      fistAt(hand, side, new Vector3(0, h, 0), UP, new Vector3(0.8, 0.1, -side * 0.5));
      hand.round = true;
      pestle.add(hand);
    }
    let up = 1;
    const place = () => pestleAt(pestle, m, toYou, up, 0.27);
    place();
    const target = c.spot(m.x, m.y, m.z, [1.9, 2.4, 1.9]);
    for (let n = 0; n < POUNDS; n++) {
      await c.press(target, L('לשחוק', 'Pound'), L(`${s.he}: לחצו E כדי לשחוק הדק היטב (${n} מתוך ${POUNDS})`, `${s.en}: press E to grind it well and fine (${n} of ${POUNDS})`), { where: byMortar, look: m.clone().add(new Vector3(0, 0.8, 0)), range: 9 });
      await tween(110, (x) => ((up = 1 - x * x), place()));
      life.audio.play('mortar', 0.5);
      c.feel('place');
      const k0 = n / POUNDS;
      await tween(330, (x) => {
        up = ease(x);
        place();
        heap.ground(k0 + (x / POUNDS) * 1.001);
        heap.scale.set(1, 1 - 0.35 * (k0 + x / POUNDS), 1).multiplyScalar(Math.cbrt(size));
      });
      if (n === 2) void c.talk(brother(L('הדק היטב, היטב הדק!', 'Fine and well, well and fine!'))).catch(() => undefined);
    }
    heap.ground(1);
    gone(pestle);
    c.say(L(`✨ ${s.he} שחוק הדק`, `✨ The ${s.en} is ground fine`), 'done');
    // it is taken up into its basin again
    R.heaps[i].ground(1);
    await handle(c, R.basins[i], R.heaps[i].r / 0.9, m.clone().add(new Vector3(0, 1.1, 0)), async (tween) => {
      c.chime(0.2, 'ash');
      await tween(700, (x) => {
        heap.amount(size * (1 - x));
        R.heaps[i].amount(x);
      });
    });
    gone(heap);
  };

  const rim = () => at(R.mix.at.x, R.mix.at.z, 0.95);

  const steps: StepDef[] = [
    {
      id: 'av-megillah', plain: true,
      title: L('מגילת הסממנים', 'The megillah of the spices'),
      about: L(
        'משפחת אבטינס הייתה בקיאה בהכנת הקטורת, ולא לימדה את הסוד לאחרים. הם חששו שאדם לא הגון ילמד אותו ויעבוד בו עבודה זרה. המשקל של כל סממן היה כתוב אצלם במגילה.',
        'The Avtinas family were masters of making the ketoret, and did not teach the secret to others. They feared that an unworthy person would learn it and use it for idol worship. The weight of each spice was written in a megillah they kept.',
      ),
      source: L('יומא לח ע"א; כריתות ו ע"א', 'Yoma 38a; Keritot 6a'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(1),
      serve: async (c) => {
        begin(0);
        await c.go(inside, L('היכנסו לבית אבטינס. שם מכינים את הקטורת', 'Go into Beit Avtinas. The ketoret is made there'), 2.4);
        await c.talk([
          elder(L('ברוכים הבאים. היום מפטמים את הקטורת לשנה שלמה, שלוש מאות שישים ושמונה מנה.', 'Welcome. Today we make the ketoret for a whole year: three hundred and sixty-eight maneh.')),
          elder(L('הנה מגילת הסממנים. אחד עשר סממנים, ולכל אחד המשקל שלו. אסור שיחסר אפילו אחד מהם.', 'Here is the megillah of the spices. Eleven spices, each with its own weight. Not even one of them may be missing.')),
        ]);
        await c.press(R.scroll.model, L('לקרוא במגילה', 'Read the megillah'), L('הביטו במגילה שעל המעמד, ולחצו E', 'Look at the megillah on its stand, and press E'), { where: spot(0.9, -1.7, 250), look: at(2.35, -1.2, 2.3), range: 8 });
        c.chime(0.2, 'take');
        await c.talk(elder(L('ארבעה סממנים של שבעים מנה, ארבעה של שישה עשר, ועוד שלושה קטנים. שמרו את המגילה. אנחנו לא מלמדים אותה לאחרים, כדי שלא תגיע לאדם שאינו הגון.', 'Four spices of seventy maneh, four of sixteen, and three smaller ones. Guard the megillah. We do not teach it to others, so that it does not reach an unworthy person.')));
      },
    },
    {
      id: 'av-tziporen', plain: true,
      title: L('מכינים את הציפורן', 'Preparing the tziporen'),
      about: L(
        'לפני השחיקה הציפורן צריכה הכנה. שפים אותה בתשעה קבין של בורית כרשינה, כדי שתהיה נאה, ואחר כך שורים אותה בעשרים ואחד קבין של יין קפריסין, כדי שתהיה עזה, כלומר שיהיה לה ריח חזק.',
        'Before it is ground the tziporen must be prepared. It is rubbed with nine kabin of borit karshina, to make it beautiful, and then soaked in twenty-one kabin of wine of Kafrisin, to make its smell strong.',
      ),
      source: L('כריתות ו ע"א ורש"י שם; רמב"ם כלי המקדש ב, ה', 'Keritot 6a and Rashi there; Rambam Klei HaMikdash 2:5'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(2),
      serve: async (c) => {
        begin(1);
        const basin = R.soak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.36, 0));
        await c.go(byTable, L('לכו אל השולחן שליד הקיר המזרחי. שם הציפורן', 'Go to the table by the east wall. The tziporen is there'), 1.8);
        await c.talk(elder(L('מתחילים בציפורן. שפים אותה בבורית כרשינה, תשעה קבין, כדי שתהיה נאה.', 'We begin with the tziporen. It is rubbed with borit karshina, nine kabin, to make it beautiful.')));
        await c.press(R.borit, L('לשפוך את הבורית', 'Pour the borit karshina'), L('קחו את הבורית שמשמאל, ולחצו E כדי לשפוך אותה על הציפורן', 'Take the borit karshina, on the left, and press E to pour it on the tziporen'), { where: byTable, hit: [0.7, 0.6, 0.7] });
        await stand(c, byTable, basin);
        await tipInto(c, R.borit, 0.3, basin, 0xb9b49a);
        await c.press(R.soak, L('לשוף את הציפורן', 'Rub the tziporen'), L('עכשיו שפים. הביטו בקערה ולחצו E', 'Now rub it. Look at the basin and press E'), { where: byTable });
        {
          const toMe = life.eye.clone().sub(basin).setY(0).normalize();
          const right = toMe.clone().negate().cross(UP);
          const g = add(new Group());
          const hands = ([1, -1] as const).map((s) => ({ s, h: ownHand(s, 'relaxed') }));
          g.add(...hands.map((x) => x.h));
          c.onEnd(() => gone(g));
          const pose = (t: number, k: number) => {
            for (const { s, h } of hands) {
              const p = basin.clone().addScaledVector(right, s * (0.15 + 0.03 * Math.cos(t * 5))).addScaledVector(toMe, 0.05 + 0.1 * Math.sin(t * 5 + (s > 0 ? 0 : Math.PI))).addScaledVector(UP, 0.02 + (1 - k) * 0.4);
              palmAt(h, p, toMe.clone().negate().addScaledVector(UP, -0.45).addScaledVector(right, -s * 0.5), UP.clone().negate().addScaledVector(right, -s * 0.5));
            }
          };
          pose(0, 0);
          await ownScene(life, c, basin.clone().addScaledVector(toMe, 0.85).addScaledVector(UP, 1.25), basin.clone().addScaledVector(toMe, 0.05), async (tween) => {
            let next = 0;
            await tween(4200, (x) => {
              const t = x * 4.2;
              if (t > next) {
                next += 0.85;
                c.chime(0.2, 'ash');
              }
              pose(t, Math.min(1, x * 8));
              if (x > 0.6) R.soak.heap!.clean(true);
            });
          });
          gone(g);
        }
        c.say(L('✨ הציפורן נקייה ונאה', '✨ The tziporen is clean and beautiful'), 'done');
        await c.talk(elder(L('ועכשיו שורים אותה ביין קפריסין, עשרים ואחד קבין, כדי שתהיה עזה, כלומר שיהיה לה ריח חזק.', 'And now it is soaked in wine of Kafrisin, twenty-one kabin, to make its smell strong.')));
        await c.press(R.jug, L('לשפוך את היין', 'Pour the wine'), L('קחו את כד היין, ולחצו E כדי לשפוך אותו על הציפורן', 'Take the jug of wine, and press E to pour it on the tziporen'), { where: byTable, hit: [0.6, 0.9, 0.6] });
        await stand(c, byTable, basin);
        await handle(c, R.jug, 0.2, basin.clone().add(new Vector3(-0.1, 0.45, -0.3)), async (tween) => {
          await tween(600, (x) => (R.jug.rotation.x = 1.35 * ease(x)));
          R.jug.updateWorldMatrix(true, false);
          const lip = R.jug.localToWorld(new Vector3(0, 0.66, 0.08));
          const wine = R.soak.wine!;
          wine.visible = true;
          c.chime(0.3, 'pour');
          void tween(1900, (x) => (wine.position.y = 0.1 + 0.21 * x)).catch(() => undefined);
          await liquid(life, lip, basin.clone().setY(basin.y - 0.1), { color: 0x4a0b1c, ms: 220, arc: 0.02, width: 0.022, hold: 1700, drops: 4, splash: 6, normal: UP.clone(), opacity: 0.92 });
          await tween(450, (x) => (R.jug.rotation.x = 1.35 * (1 - ease(x))));
        }, true, 0.3);
        await hours(c, L('הציפורן נשרית ביין…', 'The tziporen soaks in the wine…'), () => show(2));
        c.say(L('🍷 הציפורן מוכנה, והיא במקומה בין הסממנים', '🍷 The tziporen is ready, and in its place among the spices'), 'done');
      },
    },
    {
      id: 'av-mishkal', plain: true,
      title: L('שוקלים אחד עשר סממנים', 'Weighing the eleven spices'),
      about: L(
        'צרי, ציפורן, חלבנה ולבונה, שבעים מנה מכל אחד. מור, קציעה, שיבולת נרד וכרכום, שישה עשר מנה מכל אחד. קושט שנים עשר, קילופה שלושה וקינמון תשעה. יחד הם שלוש מאות שישים ושמונה מנה.',
        'Tzori, tziporen, chelbenah and levonah, seventy maneh of each. Mor, ketziah, shibolet nerd and karkom, sixteen maneh of each. Twelve of kosht, three of kilufah and nine of kinamon. Together they are three hundred and sixty-eight maneh.',
      ),
      source: L('כריתות ו ע"א; רמב"ם כלי המקדש ב, ג', 'Keritot 6a; Rambam Klei HaMikdash 2:3'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(3),
      serve: async (c) => {
        begin(2);
        await c.go(byScale, L('עמדו מול המאזניים', 'Stand before the balance'), 1.6);
        await c.talk(elder(L('עכשיו שוקלים. שימו משקולות על כף אחת, לפי מה שכתוב במגילה, ושפכו מן הסממן על הכף השנייה, עד שהמאזניים עומדים ישר.', 'Now we weigh. Put stones on one pan, by what is written in the megillah, and pour of the spice onto the other pan, until the beam stands level.')));
        await mishkal(c);
        c.say(L(`⚖️ הכול יחד: 368 מנה, ${today(368).he}`, `⚖️ All together: 368 maneh, ${today(368).en}`), 'done');
        await c.talk(elder(L('שלוש מאות שישים ושמונה מנה. לא פחות, ולא יותר.', 'Three hundred and sixty-eight maneh. No less, and no more.')));
      },
    },
    {
      id: 'av-shechikah', plain: true,
      title: L('הדק היטב, היטב הדק', 'Fine and well, well and fine'),
      about: L(
        'שוחקים כל סממן לבדו במכתשת של נחושת, שהייתה במקדש מימות משה. בזמן השחיקה אומרים "הדק היטב, היטב הדק", כי הקול יפה לבשמים.',
        'Each spice is ground by itself, in a mortar of bronze that was in the Mikdash from the days of Moshe. While grinding they say "fine and well, well and fine", because the voice is good for the spices.',
      ),
      source: L('כריתות ו ע"ב; ערכין י ע"ב; רמב"ם כלי המקדש ב, ה', 'Keritot 6b; Arachin 10b; Rambam Klei HaMikdash 2:5'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(4),
      serve: async (c) => {
        begin(3);
        await c.go(byMortar, L('לכו אל מכתשת הנחושת', 'Go to the mortar of bronze'), 1.3);
        await c.talk(elder(L('שוחקים כל סממן לבדו, דק מאוד. ובזמן השחיקה אומרים, הדק היטב, היטב הדק. הקול יפה לבשמים.', 'Each spice is ground by itself, very fine. And while grinding we say: fine and well, well and fine. The voice is good for the spices.')));
        for (const i of YOURS) await grind(c, i);
        await hours(c, L('המשפחה שוחקת את שאר הסממנים, כל אחד לבדו…', 'The family grinds the other spices, each by itself…'), () => show(4));
      },
    },
    {
      id: 'av-iruv', plain: true,
      title: L('מערבים את הכול', 'Mixing it all'),
      about: L(
        'אחרי השחיקה מערבים את כל הסממנים יחד. מוסיפים רובע הקב של מלח סדומית, ומעט כיפת הירדן ומעלה עשן. דבש לא מוסיפים, גם לא מעט, כי הוא פוסל את הקטורת.',
        'After the grinding all the spices are mixed together. A quarter kav of salt of Sedom is added, and a little kippat haYarden and maaleh ashan. No honey is added, not even a little, because it makes the ketoret unfit.',
      ),
      source: L('רמב"ם כלי המקדש ב, ג; ב, ה; ב, ח; כריתות ו ע"א', 'Rambam Klei HaMikdash 2:3, 2:5, 2:8; Keritot 6a'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(5),
      serve: async (c) => {
        begin(4);
        const tween = tweens(life, c);
        const target = c.spot(rim().x, R.at.y, rim().z, [2.2, 1.6, 2.2]);
        const look = rim();
        await c.go(byMix, L('לכו אל הקערה הגדולה', 'Go to the great basin'), 1.5);
        await c.press(target, L('לשפוך את כל הסממנים', 'Pour in all the spices'), L('הביטו בקערה הגדולה ולחצו E כדי לשפוך לתוכה את כל הסממנים', 'Look at the great basin and press E to pour all the spices into it'), { where: byMix, look, range: 9 });
        await stand(c, byMix, look);
        for (let i = 0; i < SPICES.length; i++) await pour(c, i, look, (x) => mixFill((i + x) / SPICES.length, false), 0.5);
        await c.talk(elder(L('ועכשיו מה שמוסיפים בלי לשקול. רובע הקב מלח סדומית, מעט כיפת הירדן, ומעט מן העשב שמעלה עשן.', 'And now what is added without weighing: a quarter kav of salt of Sedom, a little kippat haYarden, and a little of the plant that makes the smoke rise.')));
        const heapTop = look.clone().add(new Vector3(0, 0.15, 0));
        await c.press(R.salt, L('להוסיף מלח סדומית', 'Add salt of Sedom'), L('המלח בכלי הכסף שעל השולחן. לחצו E', 'The salt is in the silver vessel on the table. Press E'), { where: byMix, hit: [0.5, 0.5, 0.5] });
        void sprinkleSalt(life, () => heapTop, { spread: 0.45, height: 0.6, ms: 2300 });
        await stand(c, byMix, look);
        await tipInto(c, R.salt, 0.16, heapTop, 0xf4f2ea);
        await c.press(R.kippah, L('להוסיף כיפת הירדן', 'Add kippat haYarden'), L('עכשיו מעט כיפת הירדן, מן הכלי הקטן. לחצו E', 'Now a little kippat haYarden, from the small vessel. Press E'), { where: byMix, hit: [0.36, 0.5, 0.5] });
        await stand(c, byMix, look);
        await tipInto(c, R.kippah, 0.11, heapTop, 0xc9a83a, 900);
        await c.press(R.smoke, L('להוסיף מעלה עשן', 'Add maaleh ashan'), L('ומעט מעלה עשן, מתיבת הזהב הסגורה. לחצו E', 'And a little maaleh ashan, from the closed golden box. Press E'), { where: byMix, hit: [0.4, 0.6, 0.4] });
        R.smoke.getObjectByName('lid')!.visible = false;
        c.onEnd(() => (R.smoke.getObjectByName('lid')!.visible = true));
        await stand(c, byMix, look);
        await tipInto(c, R.smoke, 0.13, heapTop, 0x7a8a4a, 800);
        R.smoke.getObjectByName('lid')!.visible = true;
        await c.talk(elder(L('העשב הזה הוא הסוד שלנו. בזכותו העשן עולה ישר כמו מקל.', 'This plant is our secret. Because of it the smoke goes up straight as a stick.')));
        // the honey
        const y = folk.young!;
        const near = at(4.35, 0.3);
        const aside = at(4.35, -2.2); // (round the table)
        const jar = add(new Group());
        jar.add(new Mesh(new LatheGeometry([[0, -0.2], [0.13, -0.2], [0.21, -0.05], [0.2, 0.08], [0.13, 0.17], [0.16, 0.23], [0.13, 0.23], [0.1, 0.16], [0, 0.14]].map(([a, b]) => new Vector2(a, b)), 28), new MeshStandardMaterial({ color: 0x9c5a38, roughness: 0.85 })));
        const honey = new Mesh(new CylinderGeometry(0.12, 0.12, 0.01, 20), new MeshStandardMaterial({ color: 0xc27a12, roughness: 0.1 }));
        honey.position.y = 0.2;
        jar.add(honey);
        const stop = life.addUpdatable({
          update: () => {
            const a = y.root.rotation.y;
            jar.position.copy(y.root.position).add(new Vector3(Math.cos(a) * 0.8, 2.05, -Math.sin(a) * 0.8));
            holdBowl(y, jar.position);
          },
        });
        const noHoney = () => {
          stop();
          letGo(y);
          gone(jar);
        };
        c.onEnd(noHoney);
        await y.walkTo(aside.x, aside.z);
        await y.walkTo(near.x, near.z);
        y.faceTowards(life.eye.x, life.eye.z);
        await stand(c, byMix, y.root.position.clone().add(new Vector3(0, 2.7, 0)), 500);
        const answer = await c.ask(young(L('אולי נוסיף גם קצת דבש? הריח יהיה כל כך טוב, שאף אחד לא יוכל לעמוד בפניו!', 'Shall we add a little honey too? It would smell so good that nobody could resist it!')), [
          { id: 'no', label: L('לא. דבש פוסל את הקטורת', 'No. Honey makes the ketoret unfit') },
          { id: 'yes', label: L('כן, רק קצת', 'Yes, just a little') },
        ]);
        await c.talk(answer === 'no'
          ? elder(L('נכון מאוד. התורה אמרה, כי כל שאור וכל דבש לא תקטירו. אפילו מעט דבש פוסל את הכול.', 'Quite right. The Torah said: no leaven and no honey shall you burn. Even a little honey makes all of it unfit.'))
          : elder(L('עצרו! התורה אמרה, כי כל שאור וכל דבש לא תקטירו. אפילו מעט דבש היה פוסל את כל העבודה שלנו.', 'Stop! The Torah said: no leaven and no honey shall you burn. Even a little honey would make all our work unfit.')));
        noHoney();
        const b = at(...places.young);
        void Promise.resolve(y.walkTo(aside.x, aside.z)).then(() => y.walkTo(b.x, b.z)).catch(() => undefined);
        await c.press(target, L('לערבב', 'Mix'), L('עכשיו מערבבים היטב. הביטו בקערה ולחצו E', 'Now mix it well. Look at the basin and press E'), { where: byMix, look, range: 9 });
        {
          const toMe = life.eye.clone().sub(look).setY(0).normalize();
          await stand(c, byMix, look);
          const paddle = add(pestleModel());
          for (const [side, h] of [[1, OWN_HOLD.right], [-1, OWN_HOLD.left]] as const) {
            const hand = ownHand(side, 'grip');
            fistAt(hand, side, new Vector3(0, h, 0), UP, new Vector3(0.8, 0.1, -side * 0.5));
            hand.round = true;
            paddle.add(hand);
          }
          c.onEnd(() => gone(paddle));
          let next = 0;
          await tween(6500, (x) => {
            const t = x * 6.5;
            const a = t * 3;
            pestleAt(paddle, look.clone().setY(R.at.y).addScaledVector(toMe, 0.35), toMe, 0.35, 0.2);
            paddle.position.x += Math.cos(a) * 0.26;
            paddle.position.z += Math.sin(a) * 0.26;
            if (t > next) {
              next += 0.8;
              c.chime(0.22, 'ash');
            }
            if (x > 0.55) mixFill(1, true);
          });
          gone(paddle);
        }
        c.say(L('🌿 הקטורת מעורבת היטב', '🌿 The ketoret is well mixed'), 'done');
        await c.sleep(900);
      },
    },
    {
      id: 'av-siyum', plain: true,
      title: L('מנה לכל יום', 'A maneh for every day'),
      about: L(
        'שלוש מאות שישים וחמישה מנה הם כנגד ימות השנה, מנה לכל יום. חצי מנה מקטירים בבוקר וחצי בין הערביים. משלושת המנים הנותרים הכהן הגדול ממלא את חופניו ביום הכיפורים.',
        'Three hundred and sixty-five maneh are for the days of the year, a maneh for each day. Half a maneh is offered in the morning and half in the afternoon. From the three that are left the Kohen Gadol fills his hands on Yom Kippur.',
      ),
      source: L('כריתות ו ע"א-ע"ב; רמב"ם כלי המקדש ב, ג; יומא לח ע"א', 'Keritot 6a-b; Rambam Klei HaMikdash 2:3; Yoma 38a'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(6),
      serve: async (c) => {
        begin(5);
        const pourIn = async (jar: Group, r: number, left: number) => {
          // from the great basin you bring it here in a bowl
          const bowl = add(new Group());
          bowl.add(R.basins[left > 0 ? 0 : 10].children[0].clone());
          const wide = left > 0 ? 0.7 : 0.38;
          const inside = new Mesh(new SphereGeometry(wide * 0.88, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mixedPowder(true));
          inside.scale.y = 0.45;
          inside.position.y = wide * 0.4;
          bowl.add(inside);
          bowl.position.copy(chest());
          mixFill(left, true);
          const mouth = jar.getWorldPosition(new Vector3()).add(new Vector3(0, r * 2, 0));
          await stand(c, { x: mouth.x + 1.45, z: mouth.z }, mouth);
          await handle(c, bowl, wide, mouth.clone().add(new Vector3(0.2, 0.4, 0)), async (tween) => {
            const toMe = life.eye.clone().sub(mouth).setY(0).normalize();
            const axis = toMe.clone().cross(UP).negate();
            await tween(350, (x) => bowl.quaternion.setFromAxisAngle(axis, -1.25 * ease(x)));
            c.chime(0.24, 'ash');
            void run(() => bowl.position.clone().addScaledVector(toMe, -wide * 0.8).addScaledVector(UP, 0.1), mouth, 0x7a4a2a, 1200, r * 0.35);
            await tween(1200, (x) => inside.scale.setScalar(1 - x * 0.98));
            await tween(250, (x) => bowl.quaternion.setFromAxisAngle(axis, -1.25 * (1 - ease(x))));
          }, false, wide * 0.45);
          gone(bowl);
          jar.getObjectByName('cover')!.visible = true;
          c.chime(0.3, 'place');
        };
        await c.go(byStore, L('לכו אל כלי הכסף והזהב שליד הדלת. בהם שומרים את הקטורת', 'Go to the silver and golden vessels by the door. The ketoret is kept in them'), 1.7);
        await c.press(R.store.year, L(`למלא 365 מנה (${today(365).he})`, `Fill in 365 maneh (${today(365).en})`), L('הביטו בכלי הכסף הגדול ולחצו E', 'Look at the great silver vessel and press E'), { where: byStore });
        await pourIn(R.store.year, 0.6, 0.12);
        await c.talk(elder(L('שלוש מאות שישים וחמישה מנה לימות השנה, מנה לכל יום. חצי בבוקר, וחצי בין הערביים.', 'Three hundred and sixty-five maneh for the days of the year, a maneh for each day. Half in the morning, and half in the afternoon.')));
        await c.press(R.store.kippur, L(`למלא 3 מנים (${today(3).he})`, `Fill in 3 maneh (${today(3).en})`), L('ועכשיו כלי הזהב הקטן. הביטו בו ולחצו E', 'And now the small golden vessel. Look at it and press E'), { where: byStore });
        await pourIn(R.store.kippur, 0.26, 0);
        await c.talk(elder(L('ושלושה מנים לכהן הגדול, ליום הכיפורים. בערב יום הכיפורים שוחקים אותם שוב, כדי שהקטורת תהיה דקה מן הדקה.', 'And three maneh for the Kohen Gadol, for Yom Kippur. On the eve of Yom Kippur they are ground again, so that the ketoret is the finest of the fine.')));
        // and in the Heichal: straight up from the golden Mizbeach
        const anchor = find('anchor:ketoret-smoke');
        if (anchor) {
          const top = anchor.getWorldPosition(new Vector3());
          const column = add(new SmokeColumn(0.22, 0.22, 26, true));
          column.position.copy(top);
          column.update(9); // (it has been rising for a while)
          const stop = life.addUpdatable(column);
          const end = () => {
            stop();
            gone(column);
            cinema.stop();
          };
          c.onEnd(end);
          void cinema.play((t, cam) => {
            const x = ease(Math.min(1, t / 11));
            cam.position.set(top.x + 8 - x, top.y + 0.6 + x * 0.8, top.z + 2.2);
            cam.lookAt(top.x, top.y + 2.2 + x * 1.8, top.z);
            besideCard(cam);
          }, Infinity);
          await c.sleep(1200);
          await c.talk(elder(L('ראו את הקטורת שלנו על מזבח הזהב. העשן עולה ישר כמו מקל, ולא מתפזר לכאן ולכאן.', 'See our ketoret on the golden Mizbeach. The smoke goes up straight as a stick, and does not scatter here and there.')));
          await c.sleep(1200);
          end();
        }
        await c.talk(elder(L('ועוד דבר נוהגים במשפחה שלנו. מעולם לא יצאה כלה מבושמת מן הבתים שלנו, כדי שלא יאמרו, ממעשה הקטורת היא מתבשמת.', 'And one more custom our family has. Never did a bride go out perfumed from our homes, so that nobody should say: she perfumes herself with what is made for the ketoret.')));
      },
    },
  ];

  let far = false;
  return {
    steps,
    reset: () => {
      for (const p of extra.splice(0)) p.remove();
      folk.elder = folk.brother = folk.young = undefined;
      workersAway.in = null;
      show(null);
    },
    update: (dt) => {
      // the small things aren't drawn from far away
      const away = life.eye.distanceToSquared(R.at) > 60 * 60;
      if (away !== far) R.small.visible = !(far = away);
      if (away) return;
      const [w, e] = [weigh.stones, weigh.spice];
      const goal = Math.max(-1, Math.min(1, ((w - e) / Math.max(w, e, 1)) * 1.6)) * 0.13;
      if (Math.abs(goal - weigh.tilt) > 0.0004) R.scale.tilt((weigh.tilt += (goal - weigh.tilt) * Math.min(1, dt * 5)));
    },
  };
}
