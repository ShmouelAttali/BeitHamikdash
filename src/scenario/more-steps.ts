import { Box3, BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import { MIZBEACH as M } from '../world/measurements';
import { bloodMark, liquid } from './blood';
import { korbanotDay, type OwnerHook } from './korbanot-day';
import { bundleModel, cupModel, mizrakModel } from './models';
import type { Ctx, Spot, StepDef } from './runner';
import type { TamidWorld } from './tamid';
import { bowDown } from '../world/crowds';
import { addPerson, Person } from '../world/people';

/**
 * The steps of the other quests, built on the places and props of the morning Tamid:
 *  - Seder Bein HaArbayim: the afternoon Tamid. The blood, then the ketoret and the lamps,
 *    then the parts on the fire (Yoma 33a; Pesachim 5:1).
 *  - Shabbat: the Musaf of two lambs (Bamidbar 28:9), the Lechem HaPanim changed and its
 *    levonah burnt (Menachot 11:7), and the Levi'im's song for the Musaf (Rosh Hashanah 31a).
 *  - Korbanot: an olah, a chatat, an asham, shelamim and a minchah, each with its own
 *    place, blood and eating (Zevachim 5; Menachot 5–6).
 *
 * Kid-friendly like the Tamid: no butchering is shown, the parts come wrapped in linen.
 */

/** Blood thrown, sprinkled or poured: the Tamid's liquid streams (blood.ts). */
const flyDrops = (life: Experience, from: Vector3, to: Vector3, o: { color: number; count?: number; arc?: number; spread?: number; ms?: number; stream?: boolean }) =>
  liquid(life, from, to, { color: o.color, ms: o.ms, arc: o.arc, width: o.stream ? 0.06 : 0.045, hold: o.stream ? o.ms ?? 500 : 0, drops: Math.round((o.count ?? 20) / 3) });

type Mark = Mesh & { show: (ms?: number) => void; hide: () => void };

export interface MoreKit {
  /** The world model's ground height (people walk on it). */
  ground?: (x: number, z: number) => number;
  life: Experience;
  w: TamidWorld;
  L: (he: string, en: string) => Label;
  S: (x: number, z: number, yaw?: number, y?: number) => Spot;
  wp: (o: Object3D) => Vector3;
  find: (name: string) => Object3D | null;
  props: Group;
  /** The morning steps (this adds to them). */
  steps: StepDef[];
  mizbeach: Object3D;
  menorah: Object3D | null;
  fire: Vector3;
  topY: number;
  y0: number;
  cx: number;
  cz: number;
  /** Half the width of the Mizbeach's wall above the yesod. */
  hs: number;
  spots: Record<'ring' | 'neStand' | 'swStand' | 'byFire' | 'partsTable' | 'keveshParts' | 'hazahavSpot' | 'menorahSpot' | 'ezratYisrael' | 'duchan' | 'ulamTop' | 'between' | 'deshenSpot' | 'nikanor', Spot>;
  /** Put the world back as it is before dawn (for a new day). */
  resetMorning: () => void;
  lamb: Object3D;
  placeLamb: (s: Spot, yaw?: number) => void;
  /** Which of the two Tamid rings the lamb goes to: the morning's (west) or the afternoon's (east). */
  setRingSide: (side: 'west' | 'east') => void;
  tableParts: Object3D;
  blood: { neCorner: Vector3; swCorner: Vector3; neMarks: Mark[]; swMarks: Mark[]; pool: Mark };
  tendLamps: (c: Ctx, from: number, upTo: number) => Promise<void>;
  trumpets: () => void;
  sound: (name: string, v?: number) => void;
}

/** A map point as a Spot on the floor. */
function w2s(p: { x: number; z: number; yaw: number } | undefined, Lo: TamidWorld['layout']): Spot {
  if (!p) return { x: (Lo.mokedX[0] + Lo.mokedX[1]) / 2, z: Lo.ZN - 8, y: Lo.azaraFloor };
  return { x: p.x, z: p.z, y: NaN, yaw: p.yaw };
}

export function moreSteps(k: MoreKit): { steps: StepDef[]; reset: () => void; update: () => void } {
  /** The person who brought the korban being offered now (korbanot-day.ts), if any. */
  let owner: OwnerHook | null = null;
  const { life, L, S, wp, find, props, mizbeach, fire, topY, y0, cx, cz, spots: P, lamb } = k;
  const Lo = k.w.layout;
  /** A step by id: the morning's, or one built here already. */
  const built: StepDef[] = [];
  const step = (id: string) => (k.steps.find((s) => s.id === id) ?? built.find((s) => s.id === id))!;

  // ---------- props ----------
  /** Twelve loaves in two rows of six, each a flat box with folded-up sides (Menachot 11:4). */
  const loafMat = new MeshStandardMaterial({ color: 0xc89a5c, roughness: 0.85 });
  const loaves = (n = 6) => {
    const g = new Group();
    for (let i = 0; i < n; i++) {
      const b = new Mesh(new BoxGeometry(0.55, 0.09, 0.32), loafMat);
      b.position.y = i * 0.1;
      b.castShadow = true;
      g.add(b);
    }
    g.traverse((o) => (o.userData.collision = 'none'));
    return g;
  };
  /** A small golden bowl (a bazach of levonah, or a kli sharet for the kometz). */
  const goldMat = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3 });
  const bowl = (filling: number) => {
    const g = new Group();
    const cup = new Mesh(new CylinderGeometry(0.16, 0.1, 0.09, 18, 1, true), goldMat);
    const bottom = new Mesh(new CylinderGeometry(0.1, 0.1, 0.01, 18), goldMat);
    bottom.position.y = -0.045;
    const fill = new Mesh(new CylinderGeometry(0.15, 0.15, 0.02, 18), new MeshStandardMaterial({ color: filling, roughness: 0.9 }));
    fill.position.y = 0.03;
    fill.name = 'fill';
    g.add(cup, bottom, fill);
    g.traverse((o) => (o.userData.collision = 'none'));
    return g;
  };

  // The Shulchan's bread: new loaves wait on the marble table in the Ulam, the old go to the gold one (Menachot 11:7).
  const shulchan = find('item:shulchan');
  const sh = shulchan ? wp(shulchan) : new Vector3(P.hazahavSpot.x - 6, Lo.heichalFloor, Lo.C - 5);
  const shulchanSpot = S(sh.x + 2.2, sh.z + 1, 90, Lo.heichalFloor);
  const ulamIn = S(P.ulamTop.x - 4, Lo.C + 4, -90, Lo.heichalFloor);
  const newBread = new Group();
  const r1 = loaves();
  const r2 = loaves();
  r2.position.x = 0.7;
  newBread.add(r1, r2);
  newBread.position.set(ulamIn.x - 1, ulamIn.y + 1.1, ulamIn.z + 1.5);
  newBread.visible = false;
  props.add(newBread);
  const levonah = bowl(0xf2ecd8);
  levonah.position.set(ulamIn.x - 1.5, ulamIn.y + 1.1, ulamIn.z + 1.5);
  levonah.visible = false;
  props.add(levonah);
  // a minchah of fine flour, oil and levonah, waiting on a stand by the south-west corner (Menachot 5:5–6)
  const minchah = bowl(0xf4efe2);
  minchah.scale.setScalar(1.8);
  const minchahAt = S(P.swStand.x - 1.5, P.swStand.z + 1.5, 45, y0);
  minchah.position.set(minchahAt.x, minchahAt.y + 1.2, minchahAt.z);
  minchah.visible = false;
  props.add(minchah);

  // the four karnot, for a chatat (Zevachim 5:3)
  const kx = (M.base - 4) / 2 - 0.4;
  const karnot = [
    { id: 'se', he: 'דרומית-מזרחית', en: 'south-east', x: 1, z: 1 },
    { id: 'ne', he: 'מזרחית-צפונית', en: 'north-east', x: 1, z: -1 },
    { id: 'nw', he: 'צפונית-מערבית', en: 'north-west', x: -1, z: -1 },
    { id: 'sw', he: 'מערבית-דרומית', en: 'south-west', x: -1, z: 1 },
  ].map((h) => {
    const at = new Vector3(cx + h.x * kx, topY + 0.45, cz + h.z * kx);
    const mark = bloodMark(at.clone().add(new Vector3(h.x * 0.42, 0, 0)), new Vector3(h.x, 0, 0), 0.55) as Mark;
    props.add(mark);
    return { ...h, at, mark, stand: S(cx + h.x * (kx - 2), cz + h.z * (kx - 2), undefined, topY) };
  });

  // A dove (tor or ben yonah) for the bird offerings, waiting in a basket-stand (Kinnim; Zevachim 6:4–5)
  const makeBird = () => {
    const g = new Group();
    const feathers = new MeshStandardMaterial({ color: 0xd9d4cc, roughness: 0.9 });
    const body = new Mesh(new SphereGeometry(0.16, 14, 10), feathers);
    body.scale.set(1.4, 1, 1);
    const head = new Mesh(new SphereGeometry(0.08, 12, 8), feathers);
    head.position.set(0.2, 0.12, 0);
    const beak = new Mesh(new ConeGeometry(0.02, 0.06, 6), new MeshStandardMaterial({ color: 0x9a6a4a }));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.3, 0.11, 0);
    const tail = new Mesh(new BoxGeometry(0.16, 0.02, 0.12), feathers);
    tail.position.set(-0.26, 0.04, 0);
    tail.rotation.z = 0.3;
    g.add(body, head, beak, tail);
    g.traverse((o) => (o.userData.collision = 'none'));
    return g;
  };
  const bird = makeBird();
  bird.visible = false;
  props.add(bird);
  const putBird = (s: Spot, h = 1.1) => {
    bird.position.set(s.x, s.y + h, s.z);
    bird.visible = true;
  };
  // the forty loaves of a todah: four kinds, ten of each (Menachot 7:1)
  const todahBread = new Group();
  for (let i = 0; i < 4; i++) {
    const r = loaves(3);
    r.position.x = i * 0.65;
    todahBread.add(r);
  }
  todahBread.visible = false;
  props.add(todahBread);
  // the rest of an inner chatat's blood goes on the western yesod (Zevachim 5:1)
  const westPool = bloodMark(new Vector3(cx - k.hs - 0.45, y0 + M.yesodHeight + 0.01, cz), new Vector3(0, 1, 0), 1.1) as Mark;
  props.add(westPool);
  // and a bird's blood squeezed out on the wall: above the red line for an olah, below for a chatat (Zevachim 6:4–5)
  const seKeren = new Vector3(cx + k.hs, topY - 0.8, cz + k.hs);
  const birdOlahMark = bloodMark(seKeren.clone().add(new Vector3(0, 0, 0.03)), new Vector3(0, 0, 1), 0.7) as Mark;
  const swLow = new Vector3(cx - k.hs + 1, y0 + M.yesodHeight + 1.2, cz + k.hs);
  const birdChatatMark = bloodMark(swLow.clone().add(new Vector3(0, 0, 0.03)), new Vector3(0, 0, 1), 0.8) as Mark;
  props.add(birdOlahMark, birdChatatMark);
  // the golden Mizbeach and the Parochet, for an inner chatat
  const hazahav = find('item:mizbeach-hazahav');
  const hzBox = hazahav ? new Box3().setFromObject(hazahav) : null;
  const hzTop = hzBox ? new Vector3((hzBox.min.x + hzBox.max.x) / 2, hzBox.max.y, (hzBox.min.z + hzBox.max.z) / 2) : new Vector3(P.hazahavSpot.x - 2, Lo.heichalFloor + 3, P.hazahavSpot.z);
  const hzHalf = hzBox ? Math.max(0.3, (hzBox.max.x - hzBox.min.x) / 2 - 0.1) : 0.45;
  const innerKarnot = [
    { he: 'צפונית-מזרחית', en: 'north-east', x: 1, z: -1 },
    { he: 'צפונית-מערבית', en: 'north-west', x: -1, z: -1 },
    { he: 'מערבית-דרומית', en: 'south-west', x: -1, z: 1 },
    { he: 'דרומית-מזרחית', en: 'south-east', x: 1, z: 1 },
  ].map((h) => ({ ...h, at: new Vector3(hzTop.x + h.x * hzHalf, hzTop.y - 0.05, hzTop.z + h.z * hzHalf) }));
  const parochetAt = new Vector3(Lo.hallWest + 0.3, Lo.heichalFloor + 2.5, Lo.C);
  const beforeParochet = S(Lo.hallWest + 4, Lo.C, -90, Lo.heichalFloor);

  const reset = () => {
    for (const o of props.children) if (o.name === 'life:bread') o.visible = false;
    newBread.visible = levonah.visible = minchah.visible = false;
    bird.visible = todahBread.visible = false;
    for (const h of karnot) h.mark.hide();
    for (const m of [westPool, birdOlahMark, birdChatatMark]) m.hide();
  };

  // ---------- shared bits ----------
  const W = (o: { id: string; title: Label; about: Label; source: Label; serve: (c: Ctx) => Promise<void>; result?: () => void; tools?: string[] }): StepDef => ({
    ...o,
    watch: P.ezratYisrael,
  });

  /** Slaughter an animal at a spot (no knife shown). Its owner, if he is here, comes with it and leans his hands on it first. */
  const slaughter = async (c: Ctx, at: Spot, hint: Label) => {
    k.placeLamb(at, 0);
    const o = owner;
    let here = !o;
    void o?.comeTo(at).then(() => (here = true));
    await c.go(at, hint, 3.5);
    if (o) {
      if (!here) c.sub({ hint: L('הבעלים בדרך, עם הבהמה…', 'The owner is on his way, with the animal…'), where: at });
      await c.until(() => here);
      await o.semichah(c);
    }
    await c.press(lamb, L('שחיטה', 'Shechita'), L('הביטו בבהמה ולחצו E', 'Look at the animal and press E'), { where: at, range: 6, hit: [1.8, 2.6, 1.8] });
    lamb.visible = false;
  };

  const holdMizrak = (c: Ctx) => {
    const mizrak = mizrakModel();
    mizrak.getObjectByName('blood')!.visible = true;
    c.carry(mizrak, { position: new Vector3(0.2, -0.45, -0.75) });
    return mizrak;
  };

  /** "Two that are four": the blood on the north-east and south-west corners, below the red line (Zevachim 5:4). */
  const twoThatAreFour = async (c: Ctx) => {
    const mizrak = holdMizrak(c);
    const b = k.blood;
    for (const m of [...b.neMarks, ...b.swMarks, b.pool]) m.hide();
    for (const [corner, marks, stand, he, en] of [
      [b.neCorner, b.neMarks, P.neStand, 'צפונית-מזרחית', 'north-east'],
      [b.swCorner, b.swMarks, P.swStand, 'דרומית-מערבית', 'south-west'],
    ] as const) {
      const s = c.spot(corner.x, corner.y - 0.5, corner.z, [2.5, 5, 2.5]);
      await c.press(s, L(`זריקה על קרן ${he}`, `Throw on the ${en} corner`), L(`לכו אל הפינה ה${he} של המזבח, הביטו בה ולחצו E`, `Go to the ${en} corner of the Mizbeach, look at it and press E`), { where: stand, range: 7, look: corner });
      await flyDrops(life, mizrak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.2, 0)), corner, { color: 0x7a0b0d, count: 40, arc: 0.9, spread: 0.6, ms: 500 });
      marks.forEach((m) => m.show(350));
      c.chime(0.2, 'blood');
    }
    await flyDrops(life, mizrak.getWorldPosition(new Vector3()), b.pool.position, { color: 0x7a0b0d, count: 26, arc: 0.3, spread: 0.3, ms: 600, stream: true });
    b.pool.show(500);
    c.drop();
    c.say(L('🎯 "שתיים שהן ארבע": הדם הגיע לארבעת צידי המזבח, ושאר הדם נשפך על היסוד הדרומי', '🎯 "Two that are four": the blood reached all four sides, and the rest was poured on the southern yesod'), 'done');
    await c.sleep(1200);
  };

  /** A bechor or ma'aser: anywhere in the Azara, one gift of blood opposite the yesod (Zevachim 5:8). */
  const singleGift = async (c: Ctx, where: Label, eaten: Label) => {
    const east = S(cx + k.hs + 7, cz + 5, -90, y0);
    await slaughter(c, east, where);
    const mizrak = holdMizrak(c);
    const b = k.blood;
    for (const m of [...b.swMarks, b.pool]) m.hide();
    const s = c.spot(b.swCorner.x, b.swCorner.y - 0.5, b.swCorner.z, [2.5, 5, 2.5]);
    await c.press(s, L('מתנה אחת', 'One gift of blood'), L('לכו אל הפינה הדרומית-מערבית, שיש תחתיה יסוד, וזרקו מתנה אחת', 'Go to the south-west corner, where the yesod is below, and throw the blood once'), { where: P.swStand, range: 7, look: b.swCorner });
    await flyDrops(life, mizrak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.2, 0)), b.swCorner, { color: 0x7a0b0d, count: 30, arc: 0.8, spread: 0.5, ms: 500 });
    b.swMarks[0].show(350);
    c.drop();
    c.chime(0.2, 'blood');
    await onFire(c, bundleModel(1), null, L('להקטיר את האימורים', 'Put the fats on the fire'));
    c.say(eaten, 'done');
    await c.sleep(1500);
  };

  /** Carry something up the kevesh and put it on the fire. */
  const onFire = async (c: Ctx, model: Object3D, take: { what: Label; at: Spot } | null, label: Label) => {
    if (take) {
      k.tableParts.visible = true;
      await c.press(k.tableParts, take.what, L('קחו אותם מבית המטבחיים', 'Pick them up from the slaughter area'), { where: take.at, range: 7, hit: [3, 3, 2] });
      k.tableParts.visible = false;
    }
    c.carry(model, { position: new Vector3(0, -0.55, -1.0) });
    await c.go(P.byFire, L('עלו בכבש אל האש', 'Walk up the kevesh to the fire'), 4);
    await c.press(mizbeach, label, L('הביטו באש ולחצו E', 'Look at the fire and press E'), { where: P.byFire, range: 12, enabled: () => life.eye.distanceTo(fire) < 10, look: fire });
    c.drop();
    c.chime(0.3, 'sizzle');
  };

  const parts = () => bundleModel(3);
  const north = { at: P.ring, hint: L('לכו אל הטבעות, בצפון העזרה', 'Go to the rings, on the north side of the Azara') };
  const takeParts = { what: L('לקחת את החלקים', 'Pick up the parts'), at: P.partsTable };

  // ---------- Seder Bein HaArbayim ----------
  // The same steps as the morning, with the afternoon's order (Yoma 33a).
  const again = (id: string, base: string, title: Label, about?: Label, serve?: (c: Ctx) => Promise<void>): StepDef => {
    const b = step(base);
    return { ...b, id, title, about: about ?? b.about, serve: serve ?? b.serve };
  };
  const ketoret = step('ketoret');
  /** The afternoon Tamid is slaughtered at the north-east ring (Tamid 4:1). */
  const eastRing = (base: string) => async (c: Ctx) => {
    k.setRingSide('east');
    try {
      await step(base).serve!(c);
    } finally {
      k.setRingSide('west');
    }
  };
  const bein: StepDef[] = [
    again('ba-kiyor', 'kiyor', L('קידוש ידיים ורגליים', 'Washing at the Kiyor')),
    again(
      'ba-lamb',
      'lamb',
      L('הבאת הכבש השני', 'Bringing the second lamb'),
      L(
        'התמיד של בין הערביים נשחט בשמונה וחצי שעות ביום, ומוקרב בתשע וחצי. גם אותו בודקים ומשקים בכוס של זהב.',
        'The afternoon Tamid is slaughtered at eight and a half hours into the day and offered at nine and a half. It too is checked and given water from a golden cup.',
      ),
      eastRing('lamb'),
    ),
    again(
      'ba-shechita',
      'shechita',
      L('השחיטה וזריקת הדם', 'The shechita and the blood'),
      L(
        'גם התמיד של בין הערביים נשחט בצפון, ליד הטבעות, והדם נזרק כמו בבוקר: "שתיים שהן ארבע".',
        'The afternoon Tamid is also slaughtered in the north, by the rings, and its blood is thrown as in the morning: "two that are four".',
      ),
      eastRing('shechita'),
    ),
    {
      ...again(
        'ba-ketoret',
        'ketoret',
        L('הקטרת קטורת של בין הערביים', 'The afternoon ketoret'),
        L(
          'בין הערביים הסדר שונה: אחרי זריקת הדם מקטירים את הקטורת, ורק אחר כך מעלים את האיברים. מביאים גחלים במחתה מהמערכה השנייה ומקטירים על מזבח הזהב.',
          'In the afternoon the order changes: after the blood, the ketoret is offered first, and only then do the parts go on the fire. Coals come in the machta from the second ma\'arachah to the golden Mizbeach.',
        ),
        // as in the morning, without the magrefah
        (c) => ketoret.serve!({ ...c, joined: 'afternoon' }),
      ),
      source: L('יומא לג א; תמיד ו, ג', 'Yoma 33a; Tamid 6:3'),
    },
    W({
      id: 'ba-neirot',
      title: L('הדלקת הנרות', 'Lighting the lamps'),
      about: L(
        'בין הערביים מדליקים את שבעת הנרות, ונותנים בכל נר חצי לוג שמן, כדי שידלק כל הלילה עד הבוקר: "מערב עד בוקר".',
        'In the afternoon all seven lamps are lit, each with half a log of oil so it burns all night until morning: "from evening until morning".',
      ),
      source: L('שמות כז, כא; מנחות פט א', 'Shemot 27:21; Menachot 89a'),
      tools: ['kuz'],
      serve: async (c) => {
        await c.go(P.menorahSpot, L('היכנסו להיכל, אל המנורה', 'Go into the Heichal, to the Menorah'), 3);
        await k.tendLamps(c, 0, 7);
        c.say(L('🕎 שבעת הנרות דולקים, והם ידלקו כל הלילה', '🕎 All seven lamps are lit, and they will burn all night'), 'done');
        await c.sleep(1200);
      },
    }),
    again('ba-evarim', 'evarim', L('הולכת האיברים לכבש', 'Carrying the parts to the kevesh')),
    again(
      'ba-haktarah',
      'haktarah',
      L('הקטרה, נסכים ושיר', 'Onto the fire, the wine and the song'),
      L(
        'כמו בבוקר: האיברים על האש, ניסוך היין בקרן הדרומית-מערבית, והלויים שרים את שיר של יום. אחר כך מוסיפים שני גזירי עצים למערכה.',
        'As in the morning: the parts onto the fire, the wine at the south-west corner, and the Levi\'im sing the Shir shel Yom. Then two more logs are put on the fire.',
      ),
    ),
  ];

  // ---------- Shabbat ----------
  const shabbat: StepDef[] = [
    W({
      id: 'sh-musaf',
      title: L('מוסף שבת: שני כבשים', 'Shabbat Musaf: two lambs'),
      about: L(
        'אחרי התמיד של שחר מקריבים את מוסף השבת: "וביום השבת שני כבשים בני שנה תמימים". הם עולות, כמו התמיד.',
        'After the morning Tamid comes the Shabbat Musaf: "And on the Shabbat day, two lambs in their first year, without blemish". They are olot, like the Tamid.',
      ),
      source: L('במדבר כח, ט–י', 'Bamidbar 28:9–10'),
      serve: async (c) => {
        await slaughter(c, north.at, L('הכבש הראשון ממתין ליד הטבעות', 'The first lamb waits by the rings'));
        await twoThatAreFour(c);
        c.say(L('את הכבש השני מקריבים כהנים אחרים, בדיוק באותו אופן', 'Other Kohanim offer the second lamb in just the same way'));
        await onFire(c, parts(), takeParts, L('להעלות את האיברים על האש', 'Put the parts on the fire'));
        c.say(L('🔥 שני כבשי המוסף עלו על המזבח', '🔥 Both Musaf lambs are on the Mizbeach'), 'done');
        await c.sleep(1200);
      },
    }),
    W({
      id: 'sh-lechem',
      title: L('החלפת לחם הפנים', 'Changing the Lechem HaPanim'),
      about: L(
        'ארבעה כהנים נכנסים עם הלחם החדש, וארבעה מוציאים את הישן. מושכים את הישן ומניחים את החדש בבת אחת, טפח מול טפח, כך שהשולחן אף פעם לא נשאר בלי לחם: "לפני תמיד".',
        'Four Kohanim come in with the new bread and four take out the old. The old is slid off as the new goes on, a handbreadth at a time, so the table is never without bread: "before Me always".',
      ),
      source: L('מנחות יא, ז; שמות כה, ל', 'Menachot 11:7; Shemot 25:30'),
      serve: async (c) => {
        newBread.visible = true;
        levonah.visible = true;
        await c.press(newBread, L('לקחת את הלחם החדש', 'Take the new bread'), L('הלחם החדש מחכה על שולחן השיש שבאולם', 'The new bread waits on the marble table in the Ulam'), { where: ulamIn, range: 7, hit: [2, 1.5, 1.5] });
        newBread.visible = false;
        const carried = new Group();
        const a = loaves();
        const b = loaves();
        b.position.x = 0.65;
        carried.add(a, b);
        c.carry(carried, { position: new Vector3(-0.3, -0.6, -1.0) });
        const target = shulchan ?? c.spot(sh.x, Lo.heichalFloor, sh.z, [2, 2, 2]);
        await c.press(target, L('להחליף את הלחם', 'Change the bread'), L('לכו אל השולחן שבהיכל. הביטו בו ולחצו E כדי להחליף', 'Go to the Shulchan in the Heichal. Look at it and press E to change the bread'), { where: shulchanSpot, range: 8, hit: shulchan ? [2.5, 2, 1.5] : undefined });
        c.chime(0.25, 'place');
        c.say(L('🍞 הלחם הישן יצא והחדש נכנס, טפח מול טפח. הלחם עדיין חם, כמו ביום שאפו אותו!', '🍞 The old bread slid out as the new slid in. The old bread is still warm, as on the day it was baked!'), 'done');
        await c.sleep(1800);
        c.say(L('את הלחם הישן מחלקים בין הכהנים של המשמר היוצא והמשמר הנכנס', 'The old bread is shared between the Kohanim of the outgoing and the incoming mishmar'));
        await c.sleep(1500);
      },
      result: () => {
        newBread.visible = false;
      },
    }),
    W({
      id: 'sh-bazichin',
      title: L('הקטרת הבזיכים', 'Burning the levonah'),
      about: L(
        'על השולחן היו שני בזיכים של לבונה, ליד הלחם. אחרי החלפת הלחם מקטירים את הלבונה הישנה על המזבח, ורק אז מותר לכהנים לאכול את הלחם.',
        'On the Shulchan, beside the bread, stood two bowls of levonah. Once the bread is changed, the old levonah is burnt on the Mizbeach, and only then may the Kohanim eat the bread.',
      ),
      source: L('ויקרא כד, ז; מנחות יא, ז', 'Vayikra 24:7; Menachot 11:7'),
      serve: async (c) => {
        levonah.visible = true;
        await c.press(levonah, L('לקחת את הבזיכים', 'Take the bowls of levonah'), L('קחו את בזיכי הלבונה הישנים מהשולחן שבאולם', 'Take the old bowls of levonah from the table in the Ulam'), { where: ulamIn, range: 7, hit: [1, 1, 1] });
        levonah.visible = false;
        await onFire(c, bowl(0xf2ecd8), null, L('להקטיר את הלבונה', 'Burn the levonah'));
        c.say(L('💨 הלבונה עלתה באש, ועכשיו הכהנים יכולים לאכול את הלחם', '💨 The levonah went up in the fire, and now the Kohanim may eat the bread'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        levonah.visible = false;
      },
    }),
    W({
      id: 'sh-shir',
      title: L('שירת האזינו במוסף', 'Haazinu at the Musaf'),
      about: L(
        'בשבת, בשחר שרים "מזמור שיר ליום השבת". במוסף שרים את שירת "האזינו", מחולקת לשישה חלקים: כל שבת חלק אחד, וסימנם הזי"ו ל"ך.',
        'On Shabbat the Levi\'im sing "A psalm, a song for the Shabbat day" at the morning Tamid. At the Musaf they sing the song of Haazinu, in six parts, one each Shabbat, remembered as HaZiV LaKh.',
      ),
      source: L('ראש השנה לא א', 'Rosh Hashanah 31a'),
      serve: async (c) => {
        await c.go(P.duchan, L('לכו אל הדוכן של הלויים', 'Go to the Duchan of the Levi\'im'), 4);
        const s = c.spot(P.duchan.x - 3, P.duchan.y, P.duchan.z - 6, [10, 6, 6]);
        await c.press(s, L('להקשיב לשירה', 'Listen to the song'), L('הביטו בדוכן ולחצו E', 'Look at the Duchan and press E'), { where: P.duchan, range: 12 });
        for (const line of [
          L('🎶 "האזינו השמים ואדברה, ותשמע הארץ אמרי פי"', '🎶 "Listen, O heavens, and I will speak; hear, O earth, the words of my mouth"'),
          L('🎶 "כי שם ה׳ אקרא, הבו גדל לאלקינו"', '🎶 "When I call the Name of Hashem, give greatness to our G-d"'),
        ]) {
          c.say(line, 'note');
          await c.sleep(3200);
        }
        k.trumpets();
        bowDown(4.5);
        c.say(L('🎺 תקיעה, תרועה, תקיעה! וכל העם משתחווים', '🎺 Tekiah, teruah, tekiah! And all the people bow down'), 'done');
        await c.sleep(2500);
      },
    }),
  ];

  // ---------- korbanot ----------
  const korbanot: StepDef[] = [
    W({
      id: 'k-olah',
      title: L('עולה', 'An olah'),
      about: L(
        'עולה נשחטת בצפון. הדם נזרק "שתיים שהן ארבע", מתחת לחוט הסיקרא, וכל הבהמה עולה על המזבח: "כליל". העור ניתן לכהנים.',
        'An olah is slaughtered in the north. Its blood is thrown "two that are four", below the red line, and the whole animal goes up on the Mizbeach. The hide goes to the Kohanim.',
      ),
      source: L('זבחים ה, ד', 'Zevachim 5:4'),
      serve: async (c) => {
        await slaughter(c, north.at, north.hint);
        await twoThatAreFour(c);
        await onFire(c, bundleModel(5), takeParts, L('להעלות את כל העולה', 'Put the whole olah on the fire'));
        c.say(L('🔥 כל העולה עלתה על המזבח', '🔥 The whole olah went up on the Mizbeach'), 'done');
        await c.sleep(1200);
      },
    }),
    W({
      id: 'k-chatat',
      title: L('חטאת', 'A chatat'),
      about: L(
        'חטאת נשחטת בצפון. הכהן עולה בכבש ונותן מהדם באצבע על ארבע הקרנות: דרומית-מזרחית, מזרחית-צפונית, צפונית-מערבית ומערבית-דרומית. שאר הדם נשפך על היסוד הדרומי. הבשר נאכל לכהנים זכרים, בתוך העזרה, ביום ובלילה.',
        'A chatat is slaughtered in the north. The Kohen goes up the kevesh and puts blood with his finger on the four karnot: south-east, north-east, north-west and south-west. The rest is poured on the southern yesod. Male Kohanim eat the meat inside the Azara, that day and night.',
      ),
      source: L('זבחים ה, ג', 'Zevachim 5:3'),
      serve: async (c) => {
        await slaughter(c, north.at, north.hint);
        const mizrak = holdMizrak(c);
        for (const h of karnot) h.mark.hide();
        for (const h of karnot) {
          const s = c.spot(h.at.x, topY, h.at.z, [1.6, 2, 1.6]);
          await c.press(s, L(`מתן דם על הקרן ה${h.he}`, `Put blood on the ${h.en} keren`), L(`לכו אל הקרן ה${h.he}, הביטו בה ולחצו E`, `Go to the ${h.en} keren, look at it and press E`), { where: h.stand, range: 7, look: h.at });
          await flyDrops(life, mizrak.getWorldPosition(new Vector3()), h.at, { color: 0x7a0b0d, count: 10, arc: 0.1, spread: 0.12, ms: 300 });
          h.mark.show(300);
          c.chime(0.18, 'blood');
        }
        await flyDrops(life, mizrak.getWorldPosition(new Vector3()), k.blood.pool.position, { color: 0x7a0b0d, count: 26, arc: 0.3, spread: 0.3, ms: 600, stream: true });
        k.blood.pool.show(500);
        c.drop();
        c.say(L('🩸 הדם על ארבע הקרנות, ושאר הדם על היסוד הדרומי', '🩸 Blood on all four karnot, and the rest on the southern yesod'), 'done');
        await c.sleep(1200);
        await onFire(c, bundleModel(1), takeParts, L('להקטיר את האימורים', 'Put the fats on the fire'));
        c.say(L('🍖 את הבשר אוכלים הכהנים, בתוך העזרה', '🍖 The Kohanim eat the meat, inside the Azara'), 'done');
        await c.sleep(1200);
      },
      result: () => {
        for (const h of karnot) if (!h.mark.visible) h.mark.show(1);
      },
    }),
    W({
      id: 'k-asham',
      title: L('אשם', 'An asham'),
      about: L(
        'אשם נשחט בצפון, ודמו נזרק כמו של עולה: "שתיים שהן ארבע", מתחת לחוט הסיקרא. האימורים עולים על המזבח, והבשר נאכל לכהנים זכרים בתוך העזרה.',
        'An asham is slaughtered in the north, and its blood is thrown like an olah\'s: "two that are four", below the red line. Its fats go on the fire, and male Kohanim eat the meat inside the Azara.',
      ),
      source: L('זבחים ה, ה', 'Zevachim 5:5'),
      serve: async (c) => {
        await slaughter(c, north.at, L('האיל של האשם ממתין ליד הטבעות, בצפון', 'The ram of the asham waits by the rings, in the north'));
        await twoThatAreFour(c);
        await onFire(c, bundleModel(1), takeParts, L('להקטיר את האימורים', 'Put the fats on the fire'));
        c.say(L('🍖 את הבשר אוכלים הכהנים, בתוך העזרה', '🍖 The Kohanim eat the meat, inside the Azara'), 'done');
        await c.sleep(1200);
      },
    }),
    W({
      id: 'k-shelamim',
      title: L('שלמים', 'Shelamim'),
      about: L(
        'שלמים הם קדשים קלים: שוחטים אותם בכל מקום בעזרה. הדם נזרק "שתיים שהן ארבע". האימורים עולים על המזבח, החזה והשוק ניתנים לכהן אחרי תנופה, ואת השאר אוכלים הבעלים בירושלים, שני ימים ולילה אחד.',
        'Shelamim are lighter offerings: they may be slaughtered anywhere in the Azara. The blood is thrown "two that are four". The fats go on the fire, the chest and thigh go to the Kohen after they are waved, and the owners eat the rest in Yerushalayim for two days and a night.',
      ),
      source: L('זבחים ה, ז; מנחות ה, ו', 'Zevachim 5:7; Menachot 5:6'),
      serve: async (c) => {
        const east = S(cx + k.hs + 7, cz + 5, -90, y0);
        await slaughter(c, east, L('את השלמים שוחטים בכל מקום בעזרה. הבעלים מחכים ממזרח למזבח', 'Shelamim may be slaughtered anywhere in the Azara. The owner waits east of the Mizbeach'));
        await twoThatAreFour(c);
        c.carry(bundleModel(2), { position: new Vector3(0, -0.5, -0.9) });
        const s = c.spot(P.neStand.x + 2, y0, P.neStand.z, [3, 3, 3]);
        await c.press(s, L('תנופה', 'Wave them'), L('מניפים את החזה והשוק: מוליך ומביא, מעלה ומוריד. לחצו E', 'Wave the chest and thigh: forward and back, up and down. Press E'), { where: P.neStand, range: 8 });
        c.chime(0.2, 'whoosh');
        c.drop();
        await onFire(c, bundleModel(1), null, L('להקטיר את האימורים', 'Put the fats on the fire'));
        c.say(L('🎉 החזה והשוק לכהן, ואת השאר אוכלים הבעלים בשמחה בירושלים', '🎉 The chest and thigh go to the Kohen, and the owners eat the rest joyfully in Yerushalayim'), 'done');
        await c.sleep(1500);
      },
    }),
    W({
      id: 'k-chatat-pnimit',
      title: L('חטאת פנימית', 'An inner chatat'),
      about: L(
        'פר כהן משיח, פר העלם דבר של ציבור ושעירי עבודה זרה: את דמם מכניסים להיכל. הכהן מזה שבע פעמים כלפי הפרוכת, נותן על ארבע קרנות מזבח הזהב, ושופך את השירים על היסוד המערבי של המזבח החיצון. הפר והשעיר נשרפים מחוץ לירושלים.',
        'The bull of the anointed Kohen, the bull for a mistake of the community, and the goats for idol worship: their blood is brought into the Heichal. The Kohen sprinkles seven times toward the Parochet, puts blood on the four karnot of the golden Mizbeach, and pours the rest on the western yesod of the outer Mizbeach. The bull and the goats are burnt outside Yerushalayim.',
      ),
      source: L('זבחים ה, א; ויקרא ד, ג–כא', 'Zevachim 5:1; Vayikra 4:3–21'),
      serve: async (c) => {
        await slaughter(c, north.at, L('הפר ממתין ליד הטבעות, בצפון', 'The bull waits by the rings, in the north'));
        const mizrak = holdMizrak(c);
        westPool.hide();
        const s = c.spot(beforeParochet.x - 2, Lo.heichalFloor, Lo.C, [1, 5, 8]);
        for (let i = 1; i <= 7; i++) {
          await c.press(s, L(`הזאה ${i} מתוך 7`, `Sprinkle ${i} of 7`), L('היכנסו להיכל, עמדו מול הפרוכת ולחצו E כדי להזות', 'Go into the Heichal, stand facing the Parochet and press E to sprinkle'), { where: beforeParochet, range: 9, look: parochetAt });
          await flyDrops(life, mizrak.getWorldPosition(new Vector3()), parochetAt.clone().setY(Lo.heichalFloor + 0.05).setX(parochetAt.x + 1.2), { color: 0x7a0b0d, count: 6, arc: 0.4, spread: 0.3, ms: 350 });
          c.chime(0.1, 'blood');
        }
        c.say(L('"אחת, אחת ואחת, אחת ושתיים…" שבע הזאות כלפי הפרוכת, בלי לגעת בה', '"One, one and one, one and two…" seven sprinklings toward the Parochet, without touching it'));
        const hzSpot = P.hazahavSpot;
        for (const h of innerKarnot) {
          const box = c.spot(h.at.x, h.at.y - 0.4, h.at.z, [0.6, 0.8, 0.6]);
          await c.press(box, L(`מתן דם על הקרן ה${h.he}`, `Blood on the ${h.en} keren`), L('לכו אל מזבח הזהב ותנו מהדם באצבע על קרנותיו', 'Go to the golden Mizbeach and put blood on its karnot with your finger'), { where: hzSpot, range: 6, look: h.at });
          await flyDrops(life, mizrak.getWorldPosition(new Vector3()), h.at, { color: 0x7a0b0d, count: 6, arc: 0.05, spread: 0.05, ms: 250 });
          c.chime(0.15, 'blood');
        }
        const west = S(cx - k.hs - 2, cz, 90, y0);
        const sp = c.spot(cx - k.hs - 0.5, y0, cz, [1.5, 2, 3]);
        await c.press(sp, L('שפיכת השירים', 'Pour out the rest'), L('צאו אל המזבח החיצון ושפכו את שאר הדם על היסוד המערבי', 'Go out to the outer Mizbeach and pour the rest of the blood on the western yesod'), { where: west, range: 7, look: westPool.position });
        await flyDrops(life, mizrak.getWorldPosition(new Vector3()), westPool.position, { color: 0x7a0b0d, count: 26, arc: 0.3, spread: 0.3, ms: 600, stream: true });
        westPool.show(500);
        c.drop();
        c.say(L('🔥 האימורים עולים על המזבח, והפר נשרף מחוץ לירושלים, בבית הדשן', '🔥 The fats go on the Mizbeach, and the bull is burnt outside Yerushalayim, at the place of the ashes'), 'done');
        await c.sleep(1800);
      },
      result: () => westPool.show(1),
    }),
    W({
      id: 'k-olat-haof',
      title: L('עולת העוף', 'A bird olah'),
      about: L(
        'עולת העוף נעשית למעלה, בראש המזבח, בקרן הדרומית-מזרחית. הכהן מולק בציפורן, מבדיל את הראש וממצה את הדם על קיר המזבח. את המוראה (הזפק) משליך לבית הדשן, ממזרח לכבש, ואת העוף מעלה על האש.',
        'A bird olah is done up on top of the Mizbeach, at the south-east corner. The Kohen does melikah with his thumbnail, separates the head and squeezes the blood out on the Mizbeach wall. He throws the crop to the place of the ashes, east of the kevesh, and puts the bird on the fire.',
      ),
      source: L('זבחים ו, ה; ויקרא א, יד–יז', 'Zevachim 6:5; Vayikra 1:14–17'),
      serve: async (c) => {
        birdOlahMark.hide();
        const se = karnot[0];
        putBird(se.stand, 1.1);
        bird.position.y = topY + 1.1;
        await c.press(bird, L('מליקה', 'Melikah'), L('עלו לראש המזבח, אל הקרן הדרומית-מזרחית. הביטו בעוף ולחצו E', 'Go up to the top of the Mizbeach, to the south-east corner. Look at the bird and press E'), { where: se.stand, range: 6, hit: [0.8, 0.8, 0.8] });
        c.chime(0.12, 'blood');
        await c.press(bird, L('מיצוי הדם', 'Squeeze out the blood'), L('ממצים את הדם על קיר המזבח, למעלה, מעל החוט. לחצו E', 'Squeeze the blood out on the Mizbeach wall, high up, above the red line. Press E'), { where: se.stand, range: 6, hit: [0.8, 0.8, 0.8] });
        await flyDrops(life, bird.getWorldPosition(new Vector3()), seKeren, { color: 0x7a0b0d, count: 14, arc: 0.1, spread: 0.2, ms: 400, stream: true });
        birdOlahMark.show(400);
        const ds = P.deshenSpot;
        const s = c.spot(ds.x, ds.y, ds.z, [3, 3, 3]);
        await c.press(s, L('להשליך את המוראה', 'Throw down the crop'), L('השליכו את המוראה לבית הדשן, ממזרח לכבש', 'Throw the crop down to the place of the ashes, east of the kevesh'), { where: se.stand, range: 40, look: new Vector3(ds.x, ds.y, ds.z) });
        c.chime(0.12, 'place');
        bird.visible = false;
        await onFire(c, bundleModel(1), null, L('להעלות את העוף על האש', 'Put the bird on the fire'));
        c.say(L('🕊️ עולת העוף עלתה על המזבח', '🕊️ The bird olah went up on the Mizbeach'), 'done');
        await c.sleep(1200);
      },
      result: () => {
        bird.visible = false;
        birdOlahMark.show(1);
      },
    }),
    W({
      id: 'k-chatat-haof',
      title: L('חטאת העוף', 'A bird chatat'),
      about: L(
        'חטאת העוף נעשית למטה, בקרן הדרומית-מערבית. הכהן מולק בלי להבדיל את הראש, מזה מהדם על קיר המזבח מתחת לחוט הסיקרא, ושאר הדם מתמצה על היסוד. אין בה הקטרה: כולה נאכלת לכהנים.',
        'A bird chatat is done down below, at the south-west corner. The Kohen does melikah without separating the head, sprinkles blood on the Mizbeach wall below the red line, and the rest drains onto the yesod. Nothing of it is burnt: the Kohanim eat it all.',
      ),
      source: L('זבחים ו, ד; ויקרא ה, ח–ט', 'Zevachim 6:4; Vayikra 5:8–9'),
      serve: async (c) => {
        birdChatatMark.hide();
        const at = P.swStand;
        putBird(at, 1.1);
        await c.press(bird, L('מליקה', 'Melikah'), L('לכו אל הקרן הדרומית-מערבית, למטה. הביטו בעוף ולחצו E', 'Go to the south-west corner, down below. Look at the bird and press E'), { where: at, range: 6, hit: [0.8, 0.8, 0.8] });
        c.chime(0.12, 'blood');
        await c.press(bird, L('הזאת הדם', 'Sprinkle the blood'), L('מזים מהדם על הקיר, מתחת לחוט הסיקרא. לחצו E', 'Sprinkle blood on the wall, below the red line. Press E'), { where: at, range: 6, hit: [0.8, 0.8, 0.8] });
        await flyDrops(life, bird.getWorldPosition(new Vector3()), swLow, { color: 0x7a0b0d, count: 16, arc: 0.3, spread: 0.3, ms: 400 });
        birdChatatMark.show(400);
        await flyDrops(life, bird.getWorldPosition(new Vector3()), k.blood.pool.position, { color: 0x7a0b0d, count: 12, arc: 0.05, spread: 0.15, ms: 500, stream: true });
        k.blood.pool.show(400);
        bird.visible = false;
        c.say(L('🕊️ שאר הדם התמצה על היסוד, ואת חטאת העוף אוכלים הכהנים', '🕊️ The rest of the blood drained onto the yesod, and the Kohanim eat the bird chatat'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        bird.visible = false;
        birdChatatMark.show(1);
      },
    }),
    W({
      id: 'k-todah',
      title: L('תודה', 'A todah'),
      about: L(
        'מי שניצל מסכנה מביא קרבן תודה: שלמים, ועמם ארבעים לחמים מארבעה מינים. מכל מין הכהן מקבל אחד, תרומה. התודה נאכלת יום ולילה בלבד, עד חצות.',
        'Someone saved from danger brings a todah: shelamim, with forty loaves of four kinds. The Kohen gets one of each kind, as terumah. A todah is eaten for only a day and a night, until midnight.',
      ),
      source: L('זבחים ה, ו; מנחות ז, א–ב', 'Zevachim 5:6; Menachot 7:1–2'),
      serve: async (c) => {
        const east = S(cx + k.hs + 7, cz + 5, -90, y0);
        todahBread.position.set(east.x + 2, east.y + 1, east.z + 2.5);
        todahBread.visible = true;
        await slaughter(c, east, L('את התודה שוחטים בכל מקום בעזרה. הבעלים מחכים ממזרח למזבח, עם הלחמים', 'A todah may be slaughtered anywhere in the Azara. The owner waits east of the Mizbeach, with the loaves'));
        await twoThatAreFour(c);
        await c.press(todahBread, L('להרים תרומה מהלחמים', 'Take the terumah from the loaves'), L('קחו לחם אחד מכל אחד מארבעת המינים. הביטו בלחמים ולחצו E', 'Take one loaf of each of the four kinds. Look at the loaves and press E'), { where: east, range: 7, hit: [3, 1.5, 1.5] });
        c.chime(0.2, 'take');
        todahBread.visible = false;
        await onFire(c, bundleModel(1), null, L('להקטיר את האימורים', 'Put the fats on the fire'));
        c.say(L('🙏 ארבעה לחמים לכהן, ואת השאר אוכלים הבעלים עם הבשר, עד חצות הלילה', '🙏 Four loaves for the Kohen, and the owner eats the rest with the meat, until midnight'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        todahBread.visible = false;
      },
    }),
    W({
      id: 'k-bechor',
      title: L('בכור', 'A bechor'),
      about: L(
        'בכור של בקר או צאן שייך לכהן. שוחטים אותו בכל מקום בעזרה, ונותנים מדמו מתנה אחת, כנגד היסוד. האימורים עולים על המזבח, והכהנים אוכלים את הבשר בירושלים שני ימים ולילה אחד.',
        'The firstborn of cattle or sheep belongs to the Kohen. It is slaughtered anywhere in the Azara, and its blood is put on once, opposite the yesod. The fats go on the Mizbeach, and the Kohanim eat the meat in Yerushalayim for two days and a night.',
      ),
      source: L('זבחים ה, ח; במדבר יח, יז–יח', 'Zevachim 5:8; Bamidbar 18:17–18'),
      serve: async (c) => singleGift(c, L('הבכור ממתין ממזרח למזבח', 'The bechor waits east of the Mizbeach'), L('🐑 את הבכור אוכלים הכהנים בירושלים', '🐑 The Kohanim eat the bechor in Yerushalayim')),
    }),
    W({
      id: 'k-maaser',
      title: L('מעשר בהמה', 'Ma\'aser behemah'),
      about: L(
        'מעשר בהמה: מעבירים את הטלאים בפתח אחד אחרי השני, וכל עשירי מסומן בצבע אדום. עבודתו כמו של בכור: מתנה אחת כנגד היסוד. אבל את הבשר אוכלים הבעלים בירושלים, שני ימים ולילה אחד.',
        'Ma\'aser behemah: the lambs pass through a gate one by one, and every tenth is marked in red. Its service is like a bechor\'s: one gift of blood opposite the yesod. But the owners eat the meat in Yerushalayim, for two days and a night.',
      ),
      source: L('זבחים ה, ח; בכורות ט, ז; ויקרא כז, לב', 'Zevachim 5:8; Bechorot 9:7; Vayikra 27:32'),
      serve: async (c) => singleGift(c, L('העשירי, המסומן באדום, ממתין ממזרח למזבח', 'The tenth, marked in red, waits east of the Mizbeach'), L('🐑 את המעשר אוכלים הבעלים בשמחה בירושלים', '🐑 The owners eat the ma\'aser joyfully in Yerushalayim')),
    }),
    W({
      id: 'k-minchah',
      title: L('מנחה', 'A minchah'),
      about: L(
        'מנחה של סולת, שמן ולבונה. מגישים אותה לקרן הדרומית-מערבית, והכהן קומץ ממנה בשלוש אצבעות. את הקומץ עם כל הלבונה מקטירים, ואת השאר אוכלים הכהנים.',
        'A minchah of fine flour, oil and levonah. It is brought to the south-west corner, and the Kohen takes a handful (kometz) with three fingers. The kometz and all the levonah are burnt, and the Kohanim eat the rest.',
      ),
      source: L('מנחות ה, ו; ו, א; ויקרא ב, א–ג', 'Menachot 5:6; 6:1; Vayikra 2:1–3'),
      serve: async (c) => {
        minchah.visible = true;
        await c.press(minchah, L('הגשה לקרן', 'Bring it to the corner'), L('המנחה מחכה ליד הקרן הדרומית-מערבית. הביטו בה ולחצו E', 'The minchah waits by the south-west corner. Look at it and press E'), { where: minchahAt, range: 6, hit: [1.2, 1.2, 1.2] });
        c.chime(0.15, 'place');
        await c.press(minchah, L('קמיצה', 'Take the kometz'), L('קמצו מהמנחה בשלוש אצבעות. לחצו E', 'Take a handful with three fingers. Press E'), { where: minchahAt, range: 6, hit: [1.2, 1.2, 1.2] });
        minchah.visible = false;
        await onFire(c, cupModel(), null, L('להקטיר את הקומץ', 'Burn the kometz'));
        c.say(L('🌾 הקומץ עלה באש, ואת שאר המנחה אוכלים הכהנים', '🌾 The kometz went up in the fire, and the Kohanim eat the rest of the minchah'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        minchah.visible = false;
      },
    }),
  ];

  built.push(...shabbat);

  // ---------- Life in the Mikdash ----------
  // A Kohen of the incoming mishmar: arrives on Friday, shares the Lechem HaPanim on Shabbat,
  // sleeps in Beit HaMoked and serves on Sunday (Sukkah 56a–b; Tamid 1:1–2; Middot 1:8–9).
  const mp = w2s(k.w.points['beit-hamoked'], Lo);
  const moked = S(mp.x, mp.z, 0);
  const mikvehRoom = find('item:moked-mikveh');
  const mikveh = mikvehRoom ? (() => {
    const b = new Box3().setFromObject(mikvehRoom);
    return S((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, 0);
  })() : moked;
  const eatSpot = S(P.between.x + 3, P.between.z - 4, 90, y0);
  const shareBread = new Group();
  const sb1 = loaves(4);
  const sb2 = loaves(3);
  sb2.position.x = 0.65;
  shareBread.add(sb1, sb2);
  shareBread.name = 'life:bread';
  shareBread.visible = false;
  props.add(shareBread);
  const life2: StepDef[] = [
    W({
      id: 'lm-arrive',
      title: L('ערב שבת: המשמר הנכנס מגיע', 'Friday: the incoming mishmar arrives'),
      about: L(
        'הכהנים מחולקים לעשרים וארבעה משמרות, וכל משמר עובד שבוע אחד. ביום שישי מגיעים כהני המשמר החדש לירושלים, ובשבת המשמרות מתחלפים: המשמר היוצא עושה את עבודת הבוקר, והנכנס את עבודת בין הערביים.',
        'The Kohanim are divided into twenty-four mishmarot, and each serves for one week. On Friday the Kohanim of the new mishmar come up to Yerushalayim, and on Shabbat the mishmarot change: the outgoing one does the morning service and the incoming one the afternoon.',
      ),
      source: L('סוכה נו ב; תענית ד, ב', 'Sukkah 56b; Ta\'anit 4:2'),
      serve: async (c) => {
        await c.go(P.nikanor, L('אתם כהן מהמשמר הנכנס. עלו להר הבית ולכו אל שער ניקנור', 'You are a Kohen of the incoming mishmar. Go up to Har HaBayit and walk to the Nikanor Gate'), 4);
        const s = c.spot(P.nikanor.x - 2, P.nikanor.y, P.nikanor.z, [1, 6, 10]);
        await c.press(s, L('להיכנס לעזרה', 'Enter the Azara'), L('הביטו בשער ולחצו E כדי להיכנס עם המשמר', 'Look at the gate and press E to go in with your mishmar'), { where: P.nikanor, range: 9 });
        c.say(L('🙌 "ברוך השם שהביאנו לעבוד בביתו!" המשמר שלכם הגיע לשבוע של עבודה', '🙌 "Blessed is Hashem who brought us to serve in His House!" Your mishmar has come for a week of service'), 'done');
        await c.sleep(2000);
      },
    }),
    again('lm-lechem', 'sh-lechem', L('שבת: החלפת לחם הפנים', 'Shabbat: changing the Lechem HaPanim')),
    again('lm-bazichin', 'sh-bazichin', L('הקטרת הבזיכים', 'Burning the levonah')),
    W({
      id: 'lm-eat',
      title: L('אכילת לחם הפנים', 'Eating the Lechem HaPanim'),
      about: L(
        'את הלחם הישן מחלקים בין שני המשמרות: הנכנס לוקח שבע חלות והיוצא חמש, כי היוצא סגר את הדלתות והנכנס פותח אותן. את הלחם אוכלים בתוך העזרה. הוא עדיין חם, כמו ביום שאפו אותו!',
        'The old bread is shared between the two mishmarot: the incoming takes seven loaves and the outgoing five, since the outgoing one closed the doors and the incoming will open them. It is eaten inside the Azara, and it is still warm, as on the day it was baked!',
      ),
      source: L('סוכה נו א; מנחות יא, ז; חגיגה כו ב', 'Sukkah 56a; Menachot 11:7; Chagigah 26b'),
      serve: async (c) => {
        shareBread.position.set(eatSpot.x - 2, eatSpot.y + 1, eatSpot.z);
        shareBread.visible = true;
        await c.press(shareBread, L('לקחת את חלקכם', 'Take your share'), L('לכו אל הכהנים שמחלקים את הלחם בעזרה', 'Go to the Kohanim sharing out the bread in the Azara'), { where: eatSpot, range: 7, hit: [2, 1.5, 1.5] });
        shareBread.visible = false;
        const piece = loaves(1);
        c.carry(piece, { position: new Vector3(0.1, -0.45, -0.7) });
        c.say(L('שבע חלות למשמר הנכנס, וחמש ליוצא. כל כהן מקבל חתיכה קטנה, כגודל פול', 'Seven loaves for the incoming mishmar and five for the outgoing. Each Kohen gets a small piece, about the size of a bean'));
        await c.sleep(2200);
        const s = c.spot(eatSpot.x - 1, eatSpot.y, eatSpot.z, [3, 3, 3]);
        await c.press(s, L('לאכול', 'Eat'), L('לחצו E כדי לאכול את הלחם', 'Press E to eat the bread'), { where: eatSpot, range: 7 });
        c.drop();
        c.chime(0.25, 'crunch');
        c.say(L('🍞 הלחם חם וטרי, אף שעמד על השולחן שבוע שלם!', '🍞 The bread is warm and fresh, though it stood on the Shulchan for a whole week!'), 'done');
        await c.sleep(1800);
      },
      result: () => {
        shareBread.visible = false;
      },
    }),
    W({
      id: 'lm-sleep',
      title: L('לילה בבית המוקד', 'The night in Beit HaMoked'),
      about: L(
        'הכהנים ששומרים את המקדש ישנים בבית המוקד, אולם גדול עם כיפה ומדורה. הזקנים ישנים על ספסלי אבן, והצעירים על הרצפה, כל אחד עם הכר שלו. מפתחות העזרה שמורים מתחת לטבלה של שיש.',
        'The Kohanim who guard the Mikdash sleep in Beit HaMoked, a great domed hall with a fire. The elders sleep on stone benches and the young ones on the floor, each with his own pillow. The keys of the Azara are kept under a marble slab.',
      ),
      source: L('תמיד א, א; מידות א, ח', 'Tamid 1:1; Middot 1:8'),
      serve: async (c) => {
        await c.go(moked, L('הלילה יורד. לכו לישון בבית המוקד, בצפון העזרה', 'Night is falling. Go to sleep in Beit HaMoked, on the north side of the Azara'), 4);
        const s = c.spot(moked.x, moked.y, moked.z - 3, [4, 3, 4]);
        await c.press(s, L('לישון', 'Go to sleep'), L('מצאו מקום על הרצפה, ליד המדורה, ולחצו E', 'Find a place on the floor by the fire and press E'), { where: moked, range: 8 });
        await sleep(c);
      },
    }),
    W({
      id: 'lm-wake',
      title: L('השכמה וטבילה', 'Waking up and the mikveh'),
      about: L(
        'עוד לפני עלות השחר כהן מעיר אתכם: "מי שרוצה לתרום את המזבח משכים וטובל לפני שהממונה בא!" יורדים במדרגות שמתחת לבית המוקד אל המקווה, טובלים, מתלבשים ומתחממים ליד המדורה.',
        'Before dawn a Kohen wakes you: "Whoever wants to clear the Mizbeach rises and immerses before the memuneh comes!" Down the stairs under Beit HaMoked to the mikveh, immerse, dress, and warm up by the fire.',
      ),
      source: L('תמיד א, ב; מידות א, ט', 'Tamid 1:2; Middot 1:9'),
      serve: async (c) => {
        k.resetMorning();
        day.newDay();
        // a Kohen of the beit av, standing over you
        const eye = life.eye;
        // the way you face (the hands hang under the camera; an Object3D's world direction is its +Z, the camera looks down -Z)
        const fwd = life.tools.hands.getWorldDirection(new Vector3()).negate().setY(0).normalize();
        const wx = eye.x + fwd.x * 2.2;
        const wz = eye.z + fwd.z * 2.2;
        const waker = addPerson(new Person('kohen', 77));
        waker.ground = k.w.ground;
        const gy = k.w.ground(wx, wz);
        waker.place(wx, Number.isNaN(gy) ? eye.y - 3 : gy, wz, 0);
        waker.faceTowards(eye.x, eye.z);
        life.scene.add(waker.root);
        c.onEnd(() => waker.remove());
        waker.raiseHand(true);
        await c.talk({
          who: L('כהן מבית האב', 'A Kohen of the beit av'),
          icon: '👋',
          text: L('"קומו, קומו! מי שרוצה לתרום את המזבח, ישכים ויטבול לפני שהממונה בא!"', '"Get up, get up! Whoever wants to clear the Mizbeach, rise and immerse before the memuneh comes!"'),
        });
        waker.raiseHand(false);
        await c.go(mikveh, L('רדו אל המקווה, בפינה הצפונית-מערבית של בית המוקד', 'Go down to the mikveh, in the north-west corner of Beit HaMoked'), 3.5);
        const s = c.spot(mikveh.x, mikveh.y, mikveh.z, [4, 3, 4]);
        await c.press(s, L('לטבול', 'Immerse'), L('לחצו E כדי לטבול במקווה', 'Press E to immerse in the mikveh'), { where: mikveh, range: 7 });
        c.chime(0.2, 'splash');
        c.say(L('💧 טבלתם, התלבשתם בבגדי הכהונה והתחממתם ליד המדורה. עכשיו לפייס!', '💧 You immersed, put on the priestly garments and warmed up by the fire. Now to the payis!'), 'done');
        await c.sleep(1800);
      },
      result: () => k.resetMorning(),
    }),
    W({
      id: 'sh-home',
      title: L('הביתה', 'Going home'),
      about: L(
        'אחרי המוסף וחלוקת לחם הפנים, המשמר היוצא מסיים את השבוע שלו. בשבת מוסיפים ברכה אחת למשמר היוצא: "מי ששיכן את שמו בבית הזה, הוא ישכין ביניכם אהבה ואחווה ושלום וריעות". יוצאים מהעזרה אל הר הבית והביתה, והמשמר הנכנס נשאר לעבודת בין הערביים.',
        'After the Musaf and the sharing of the Lechem HaPanim, the outgoing mishmar ends its week. On Shabbat one more blessing is said for the outgoing mishmar: "May He who made His Name dwell in this House make love, brotherhood, peace and friendship dwell among you." Out of the Azara to Har HaBayit and home, while the incoming mishmar stays for the afternoon service.',
      ),
      source: L('תמיד ה, א; ברכות יב א', 'Tamid 5:1; Berachot 12a'),
      serve: async (c) => {
        const gate = S(Lo.ENE - 4, Lo.C, -90);
        c.say(L('🤝 "מי ששיכן את שמו בבית הזה, הוא ישכין ביניכם אהבה ואחווה ושלום וריעות"', '🤝 "May He who made His Name dwell in this House make love, brotherhood, peace and friendship dwell among you"'), 'note');
        await c.go(gate, L('צאו דרך שער ניקנור ועזרת הנשים אל השער המזרחי', 'Go out through the Nikanor Gate and Ezrat Nashim to the eastern gate'), 4);
        const s2 = c.spot(gate.x + 2.5, gate.y, gate.z, [1, 6, 10]);
        await c.press(s2, L('לצאת הביתה', 'Go home'), L('הביטו בשער ולחצו E כדי לצאת אל הר הבית', 'Look at the gate and press E to go out to Har HaBayit'), { where: gate, range: 9 });
        c.chime(0.25, 'step');
      },
    }),
  ];

  /** Lie down: the screen fades to night and back as the hours pass. */
  async function sleep(c: Ctx) {
    const veil = document.createElement('div');
    veil.style.cssText = 'position:fixed;inset:0;background:#05060c;opacity:0;transition:opacity 1.6s;z-index:15;pointer-events:none;display:flex;align-items:center;justify-content:center;color:#e9d9b0;font-size:22px;';
    veil.textContent = '💤';
    document.body.append(veil);
    requestAnimationFrame(() => (veil.style.opacity = '1'));
    c.say(L('💤 לילה טוב… ישנים עד שיעירו אתכם שוב לפני עלות השחר', '💤 Good night… you sleep until they wake you again before dawn'), 'note');
    try {
      await c.sleep(3500);
    } finally {
      veil.style.opacity = '0';
      window.setTimeout(() => veil.remove(), 1700);
    }
  }

  // ---------- the people who bring korbanot (korbanot-day.ts) ----------
  const day = korbanotDay({
    life,
    w: k.w,
    ground: k.ground ?? k.w.ground,
    step,
    setOwner: (h: OwnerHook | null) => (owner = h),
    lamb,
    spots: { ezratYisrael: P.ezratYisrael, nikanor: P.nikanor },
    find,
    flourBowl: () => {
      const b = bowl(0xf4efe2);
      b.scale.setScalar(1.6);
      return b;
    },
    dove: makeBird,
  });
  built.push(...korbanot, ...life2);

  return {
    steps: [...bein, ...shabbat, ...korbanot, ...life2, ...day.steps],
    reset: () => {
      reset();
      day.reset();
    },
    update: day.update,
  };
}
