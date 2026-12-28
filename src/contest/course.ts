import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, TorusGeometry, Vector3 } from 'three';
import type { Label } from '../engine/interact';
import type { Experience } from '../engine/experience';
import { kafModel, kuzModel, machtaModel, stand } from '../engine/tool-models';
import { charcoal } from '../scenario/ash';
import { bundleModel, cupModel } from '../scenario/models';
import type { Choice, Ctx, Spot, StepDef } from '../scenario/runner';
import type { MorningKit } from '../scenario/tamid';
import { carryJug } from '../scenario/wine';
import type { Check, Contest, Device, Told } from './contest';

/**
 * The course of "Kohanim Zerizim": the morning avodah, from terumat hadeshen to the wine, done without being
 * shown how. The same places and motions as the learning steps (tamid.ts), with the ways to go wrong.
 *
 * ASSUMPTION (of the game): which mistakes are offered, and how near the exact place is near enough.
 */

const L = (he: string, en: string): Label => ({ he, en });
const TAMID: Label = L('תמיד א, ד', 'Tamid 1:4');
/** Read aloud: scripts/build_voice.py makes a recording of what is said through this. */
const aloud = (l: Label): Label => l;

/**
 * Seconds on the clock for all the points of speed. NOT TRIED YET with real players: about twice what the
 * ways take without stopping, running, and walking on the kevesh (one may run there too now; measured, in amot: from the
 * Lishkat HaGazit to the Kiyor 76; from the foot of the kevesh to the wood 209 and to the lambs 237; from the
 * Ulam to the oil 154 and to the ketoret 137).
 */
const PAR: Record<string, Record<Device, number>> = {
  'z-kiyor': { desktop: 15, touch: 25, xr: 30 },
  'z-deshen': { desktop: 45, touch: 60, xr: 65 },
  'z-maarachah': { desktop: 90, touch: 120, xr: 130 },
  'z-lamb': { desktop: 60, touch: 80, xr: 85 },
  'z-gates': { desktop: 50, touch: 65, xr: 70 },
  'z-neirot5': { desktop: 60, touch: 80, xr: 90 },
  'z-shechita': { desktop: 35, touch: 50, xr: 55 },
  'z-evarim': { desktop: 30, touch: 40, xr: 45 },
  'z-ketoret': { desktop: 80, touch: 105, xr: 115 },
  'z-haktarah': { desktop: 45, touch: 60, xr: 65 },
};

/** The steps, in their order. */
export const COURSE = ['z-kiyor', 'z-deshen', 'z-maarachah', 'z-lamb', 'z-gates', 'z-neirot5', 'z-shechita', 'z-evarim', 'z-ketoret', 'z-haktarah'];

export function courseSteps(life: Experience, k: MorningKit, contest: Contest, learned: StepDef[]): StepDef[] {
  const onTop = () => life.eye.y - k.topY > 2.5; // (the eyes are 3.35 above the feet)
  const onFloor = () => life.eye.y - k.floorY < 5;

  /** Two places on the top of the Mizbeach to take ash from: out of the fire, and the tapuach. */
  const above = (c: Ctx) => ({
    fire: c.spot(k.fire.x, k.topY, k.fire.z, [6, 4, 6]),
    tapuach: c.spot(k.tapuach.x, k.topY, k.tapuach.z, [4, 3, 4]),
  });
  const SCOOP = L('לחתות מן האש', 'Scoop from the fire');
  const SCOOP_T = L('לחתות מן התפוח', 'Scoop from the tapuach');
  const TAKE = L('לקחת את המחתה', 'Take the machta');
  const machta: Choice = { id: 'machta', object: k.machta, label: TAKE, hit: [1.4, 2.4, 1.4] };
  const scoops = (c: Ctx): Choice[] => {
    const a = above(c);
    return [
      { id: 'fire', object: a.fire, label: SCOOP, range: 10, enabled: onTop },
      { id: 'tapuach', object: a.tapuach, label: SCOOP_T, range: 8, enabled: onTop },
    ];
  };

  /** Where he would put it: on the floor a little before him, and is it the place? */
  const before = () => {
    const g = life.gaze.setY(0).normalize();
    const p = life.eye;
    return { x: p.x + g.x * 1.6, z: p.z + g.z * 1.6 };
  };
  const place = (): 'here' | 'west' | 'far' => {
    const { x, z } = before();
    const v = k.kevesh;
    if (z < v.north || z > v.foot + 2) return x < v.west ? 'west' : 'far';
    if (x < v.west) return 'west';
    return x > v.east && x < v.clear + 6 ? 'here' : 'far';
  };

  const washFirst: Told = {
    text: L('"היזהר, שמא תיגע בכלי עד שתקדש ידיך ורגליך מן הכיור"', '"Be careful not to touch a vessel until you have washed your hands and feet from the Kiyor"'),
    source: TAMID,
  };
  const noMachta: Told = {
    text: L('במה תחתו? צריך קודם את מחתת הכסף', 'What will you scoop with? You need the silver machta first'),
    source: TAMID,
  };

  return [
    {
      id: 'z-kiyor',
      title: L('קידוש ידיים ורגליים', 'Washing at the Kiyor'),
      about: L('לפני כל עבודה הכהן רוחץ ידיים ורגליים מן הכיור.', 'Before any service a Kohen washes his hands and feet from the Kiyor.'),
      source: TAMID,
      serve: async (c) => {
        k.layMachta();
        contest.step('z-kiyor', PAR['z-kiyor'], L('תרומת הדשן', 'Terumat hadeshen'));
        contest.tell({
          // (Gevini the crier: "Kohanim, stand to your avodah", Yoma 20b. These words are the game's)
          who: L('גביני הכרוז', 'Gevini the crier'),
          icon: '📣',
          text: aloud(L('כהנים זריזים, צאו לעבודה!', 'Kohanim Zerizim, to the avodah!')),
        });
        const wash: Choice[] = k.kiyor ? [{ id: 'kiyor', object: k.kiyor, label: L('לרחוץ ידיים ורגליים', 'Wash hands and feet') }] : [];
        await contest.decide(c, {
          id: 'wash',
          points: 100,
          choices: [...wash, machta, ...scoops(c)],
          right: 'kiyor',
          wrong: { machta: washFirst, fire: washFirst, tapuach: washFirst },
          tools: { machta: 'machta' },
          hint: L('לפני שנוגעים בכלי, הכהן צריך להתקדש', 'Before he touches a vessel, a Kohen has to sanctify himself'),
          learn: { text: L('לפני כל עבודה, ועוד לפני שנוגעים בכלי, הכהן מקדש ידיים ורגליים מן הכיור.', 'Before any avodah, and before he touches a vessel, a Kohen washes his hands and feet from the Kiyor.'), source: TAMID },
          show: { text: L('לכו אל הכיור, בין האולם למזבח, ורחצו ידיים ורגליים', 'Go to the Kiyor, between the Ulam and the Mizbeach, and wash your hands and feet'), where: k.spots.kiyor },
        });
      },
    },
    {
      id: 'z-deshen',
      title: L('תרומת הדשן', 'Terumat hadeshen'),
      about: L('חותים במחתת כסף מתוך האש, ומניחים על הרצפה ממזרח לכבש.', 'Ash is scooped from inside the fire with a silver machta, and put on the floor east of the kevesh.'),
      source: L('תמיד א, ד; ויקרא ו, ג', 'Tamid 1:4; Vayikra 6:3'),
      serve: async (c) => {
        k.layMachta();
        contest.step('z-deshen', PAR['z-deshen'], L('תרומת הדשן', 'Terumat hadeshen'));
        await contest.decide(c, {
          id: 'vessel',
          points: 30,
          choices: [machta, ...scoops(c)],
          right: 'machta',
          wrong: {
            fire: noMachta,
            tapuach: noMachta,
            other: {
              text: L('זו המחתה של הקטורת. המחתה של תרומת הדשן מונחת במקצוע שבין הכבש למזבח, ממערבו של כבש', 'That is the machta of the ketoret. The one for terumat hadeshen lies in the corner between the kevesh and the Mizbeach, west of the kevesh'),
              source: TAMID,
            },
          },
          tools: { machta: 'other' },
          hint: L('חותים בכלי של כסף. הוא מונח למטה, ליד הכבש', 'One scoops with a vessel of silver. It lies below, by the kevesh'),
          learn: { text: L('את תרומת הדשן חותים במחתה של כסף. היא מונחת בפינה שבין הכבש למזבח, ממערב לכבש.', 'Terumat hadeshen is scooped with a silver machta. It lies in the corner between the kevesh and the Mizbeach, west of the kevesh.'), source: TAMID },
          show: { text: L('קחו את מחתת הכסף מן הפינה שבין הכבש למזבח, ממערב לכבש', 'Take the silver machta from the corner between the kevesh and the Mizbeach, west of the kevesh'), where: k.spots.machta },
        });
        k.holdMachta(c);
        await contest.decide(c, {
          id: 'scoop',
          points: 30,
          choices: scoops(c),
          right: 'fire',
          wrong: {
            tapuach: {
              text: L('לא מן התפוח. חותים מן הגחלים הפנימיות שבתוך האש, אלה שכבר נשרפו היטב', 'Not from the tapuach. One scoops the inner coals, inside the fire, that have burnt through'),
              source: TAMID,
            },
          },
          hint: L('עלו לראש המזבח, וחתו מן המקום שבו האש כבר שרפה היטב', 'Go up to the top of the Mizbeach, and scoop where the fire has burnt things through'),
          learn: { text: L('את תרומת הדשן חותים מן הגחלים הפנימיות שבתוך האש, אלה שכבר נשרפו היטב, ולא מן התפוח, ערימת האפר שבאמצע המזבח.', 'Terumat hadeshen is scooped from the inner coals of the fire, the ones that have burnt through, and not from the tapuach, the heap of ash in the middle of the Mizbeach.'), source: TAMID },
          show: { text: L('עלו בכבש לראש המזבח, וחתו מתוך האש', 'Go up the kevesh to the top of the Mizbeach, and scoop from inside the fire'), where: k.spots.fire },
        });
        await contest.off(k.scoopAsh(c));
        const PUT = L('להניח כאן את הדשן', 'Put the ash down here');
        const onTapuach = above(c).tapuach;
        await contest.decide(c, {
          id: 'place',
          points: 40,
          choices: [
            { id: place, label: PUT, enabled: onFloor },
            { id: 'tapuach', object: onTapuach, label: L('להניח את הדשן על התפוח', 'Put the ash on the tapuach'), enabled: onTop },
          ],
          right: 'here',
          wrong: {
            west: { text: L('לא בצד הזה. את תרומת הדשן מניחים ממזרח לכבש', 'Not on this side. The terumat hadeshen is put down east of the kevesh'), source: TAMID },
            far: { text: L('לא כאן. מניחים ליד הכבש, ממזרחו, רחוק ממנו שלושה טפחים', 'Not here. It is put beside the kevesh, on its east, three tefachim from it'), source: TAMID },
            tapuach: { text: L('לא על התפוח. "ושמו אצל המזבח": על הרצפה, ליד המזבח', 'Not on the tapuach. "And put it beside the Mizbeach": on the floor, by the Mizbeach'), source: L('ויקרא ו, ג; תמיד א, ד', 'Vayikra 6:3; Tamid 1:4') },
          },
          hint: L('רדו אל הרצפה. המקום הוא ליד הכבש, בצד שממנו זורחת השמש', 'Go down to the floor. The place is beside the kevesh, on the side where the sun rises'),
          learn: { text: L('את תרומת הדשן מניחים על רצפת העזרה ליד המזבח: ממזרח לכבש, במרחק שלושה טפחים ממנו.', 'The terumat hadeshen is put down on the floor of the Azara by the Mizbeach: east of the kevesh, three tefachim from it.'), source: L('ויקרא ו, ג; תמיד א, ד', 'Vayikra 6:3; Tamid 1:4') },
          show: { text: L('רדו מן הכבש, והניחו את הדשן על הרצפה ממזרח לכבש', 'Go down the kevesh, and put the ash on the floor east of the kevesh'), where: k.spots.deshen },
        });
        const at = before();
        // (not on the small kevesh that runs along its east)
        await contest.off(k.putAsh(c, { x: Math.max(k.kevesh.clear + 0.8, at.x), z: at.z }));
      },
    },
    ...more(),
  ];

  /** The rest of the morning. */
  function more(): StepDef[] {
    const by = (id: string) => learned.find((s) => s.id === id)!;
    /** A step of the course: named as the learning step it is made from, with its own script. */
    const step = (id: string, serve: (c: Ctx) => Promise<void>, result?: () => void): StepDef => {
      const { title, about, source } = by(id);
      return { id: `z-${id}`, title, about, source, serve, result };
    };
    const begin = (id: string, goal: Label, said: Label) => {
      contest.step(`z-${id}`, PAR[`z-${id}`], goal);
      contest.tell({ who: L('הממונה', 'The memuneh'), icon: '📣', text: said });
    };
    const told = (he: string, en: string, source: Label): Told => ({ text: L(he, en), source });
    /** Something to do in which nothing can go wrong, but a hint can be asked for. */
    const act = (c: Ctx, id: string, choice: Choice, hint: Label, where: Spot, also: Partial<Check> = {}) =>
      contest.decide(c, { id, points: 0, choices: [choice], right: id, wrong: {}, hint, show: { text: hint, where }, ...also });
    const find = (n: string) => life.scene.getObjectByName(n) ?? null;
    const at = (n: string): Vector3 | null => find(n)?.getWorldPosition(new Vector3()) ?? null;
    /** A tool of the Mikdash is in your hands: it isn't in its place meanwhile. */
    const outOf = (c: Ctx, tool: string) => {
      const m = life.tools.get(tool)?.model;
      if (!m) return;
      m.visible = false;
      c.onEnd(() => (m.visible = true));
    };
    const put = (c: Ctx, o: Object3D, x: number, y: number, z: number) => {
      o.position.set(x, y, z);
      o.traverse((q) => (q.userData.collision = 'none'));
      life.scene.add(o);
      o.updateMatrixWorld(true);
      contest.linger(c, () => o.removeFromParent());
      return o;
    };
    const { x: mx, z: mz, wall } = k.middle;

    // ---------- the fire ----------
    const maarachah = async (c: Ctx) => {
      const id = 'maarachah';
      begin(id, by(id).title, L('הדשן במקומו. עכשיו מכינים את האש של המזבח ליום חדש.', 'The ash is in its place. Now the fire of the Mizbeach is made ready for a new day.'));
      const { fire, tapuach } = above(c);
      const GOOD = L('לקחת מן הערימה שליד הפתח', 'Take from the stack by the door');
      const BAD = L('לקחת מן העצים שהונחו בצד', 'Take from the logs put aside');
      const wormy = find('wormy-logs');
      const woods: Choice[] = [{ id: 'wood', object: k.woodStack, label: GOOD, range: 7, hit: [2.6, 1.6, 2] }];
      if (wormy) woods.push({ id: 'wormy', object: wormy, label: BAD, range: 7, hit: [3.4, 1.6, 2.4] });
      const rakeFirst = told('קודם גורפים את האפר אל התפוח, ורק אחר כך מעלים עצים', 'First the ash is raked onto the tapuach, and only then is wood brought up', L('תמיד ב, א–ג', 'Tamid 2:1–3'));
      await contest.decide(c, {
        id: 'rake',
        points: 25,
        choices: [{ id: 'rake', object: tapuach, label: L('לגרוף את האפר אל התפוח', 'Rake the ash onto the tapuach'), range: 9, enabled: onTop }, ...woods],
        right: 'rake',
        wrong: { wood: rakeFirst, wormy: rakeFirst },
        hint: L('לפני שמוסיפים עצים, מפנים את מה שנשרף בלילה', 'Before wood is added, what burnt in the night is cleared away'),
        learn: { text: L('כשמסדרים את המערכה בבוקר, קודם גורפים את האפר אל התפוח, ורק אחר כך מעלים עצים חדשים למזבח.', 'When the ma\'arachah is laid in the morning, first the ash is raked onto the tapuach, and only then is new wood brought up to the Mizbeach.'), source: L('תמיד ב, א–ג', 'Tamid 2:1–3') },
        show: { text: L('עלו לראש המזבח, וגרפו את האפר אל התפוח', 'Go up to the top of the Mizbeach, and rake the ash onto the tapuach'), where: k.spots.tapuach },
      });
      k.rake(c);
      await contest.decide(c, {
        id: 'wood',
        points: 25,
        choices: woods,
        right: 'wood',
        wrong: { wormy: told('העצים האלה הונחו בצד כי נמצאה בהם תולעת. עץ כזה פסול למזבח', 'These logs were put aside because a worm was found in them. Such wood is unfit for the Mizbeach', L('מידות ב, ה', 'Middot 2:5')) },
        hint: L('העצים בלשכת דיר העצים, בפינה הצפונית־מזרחית של עזרת הנשים. לא כל עץ שם כשר', 'The wood is in Lishkat Dir HaEtzim, in the north-east corner of Ezrat Nashim. Not every log there is fit'),
        learn: { text: L('למזבח לוקחים רק עצים שנבדקו, מלשכת דיר העצים שבעזרת הנשים. עץ שנמצאה בו תולעת פסול למזבח.', 'Only checked wood is taken for the Mizbeach, from Lishkat Dir HaEtzim in Ezrat Nashim. A log in which a worm was found is unfit for it.'), source: L('מידות ב, ה', 'Middot 2:5') },
        show: { text: L('קחו עצים בדוקים מן הערימה שליד הפתח של לשכת דיר העצים', 'Take checked logs from the stack by the door of Lishkat Dir HaEtzim'), where: k.spots.wood },
      });
      c.carry(k.logs(), { position: new Vector3(0, -0.55, -0.9) });
      c.chime(0.2, 'wood');
      // the second fire could be laid at each of the four corners
      const SMALL = L('לסדר כאן את המערכה השנייה', 'Lay the second ma\'arachah here');
      const s = k.second;
      const corner = (x: number, z: number) => c.spot(x, k.topY, z, [3, 3, 3]);
      const small: Choice[] = [
        { id: 'sw', object: corner(s.x, s.z), label: SMALL, enabled: onTop },
        { id: 'se', object: corner(2 * mx - s.x, s.z), label: SMALL, enabled: onTop },
        { id: 'nw', object: corner(s.x, 2 * mz - s.z), label: SMALL, enabled: onTop },
        { id: 'ne', object: corner(2 * mx - s.x, 2 * mz - s.z), label: SMALL, enabled: onTop },
      ];
      const early = told('קודם המערכה הגדולה, ואחריה השנייה', 'The great ma\'arachah comes first, and the second one after it', L('תמיד ב, ד–ה', 'Tamid 2:4–5'));
      await contest.decide(c, {
        id: 'great',
        points: 25,
        choices: [{ id: 'great', object: fire, label: L('לסדר את המערכה הגדולה', 'Lay the great ma\'arachah'), range: 10, enabled: onTop }, ...small],
        right: 'great',
        wrong: { sw: early, se: early, nw: early, ne: early },
        hint: L('יש שתי מערכות, גדולה וקטנה. מתחילים בזו שעליה שורפים את הקרבנות', 'There are two fires, a great one and a small one. One begins with the one the korbanot are burnt on'),
        learn: { text: L('על המזבח מסדרים קודם את המערכה הגדולה, שעליה שורפים את הקרבנות, ואחריה את המערכה השנייה, שממנה לוקחים גחלים לקטורת.', 'On the Mizbeach the great ma\'arachah, on which the korbanot are burnt, is laid first, and after it the second ma\'arachah, from which the coals for the ketoret are taken.'), source: L('תמיד ב, ד–ה', 'Tamid 2:4–5') },
        show: { text: L('עלו לראש המזבח, וסדרו עצים במערכה הגדולה', 'Go up to the top of the Mizbeach, and lay wood on the great ma\'arachah'), where: k.spots.fire },
      });
      k.freshWood('great');
      c.chime(0.2, 'wood');
      const place = told('מקומה של המערכה השנייה כנגד הקרן המערבית־דרומית, משוכה ממנה לצפון ארבע אמות', 'The second ma\'arachah belongs by the south-west corner, four amot north of it', L('תמיד ב, ה', 'Tamid 2:5'));
      await contest.decide(c, {
        id: 'second',
        points: 25,
        choices: small,
        right: 'sw',
        wrong: { se: place, nw: place, ne: place },
        hint: L('ממנה לוקחים גחלים לקטורת. היא בצד שקרוב להיכל', 'The coals for the ketoret come from it. It is on the side near the Heichal'),
        learn: { text: L('את המערכה השנייה, של גחלי הקטורת, מסדרים בראש המזבח ליד הקרן המערבית־דרומית, משוכה ממנה לצפון ארבע אמות.', 'The second ma\'arachah, for the coals of the ketoret, is laid on top of the Mizbeach by the south-west corner, four amot north of it.'), source: L('תמיד ב, ה', 'Tamid 2:5') },
        show: { text: L('סדרו את המערכה השנייה ליד הקרן הדרומית־מערבית', 'Lay the second ma\'arachah by the south-west corner'), where: k.spots.second },
      });
      k.freshWood('second');
      c.drop();
      c.chime(0.2, 'wood');
    };

    // ---------- the lamb ----------
    const lamb = async (c: Ctx) => {
      const id = 'lamb';
      begin(id, by(id).title, L('זכיתם גם בפייס השני, והאיר המזרח! צאו והביאו טלה לתמיד. במקדש התחלקו כהנים שונים בעבודות. כאן אתם עושים את כולן.', 'You won the second payis too, and the east is lit! Go and bring a lamb for the Tamid. In the Mikdash different Kohanim shared the avodot. Here you do them all.'));
      k.lambWaits(c);
      const FETCH = L('להביא מכאן טלה', 'Fetch a lamb from here');
      const M6 = L('מידות א, ו', 'Middot 1:6');
      const rooms: Choice[] = (['tlaim', 'lechem', 'avanim', 'mikveh'] as const).flatMap((r) => {
        const p = at(`anchor:moked-${r}-door`);
        return p ? [{ id: r, object: c.spot(p.x, p.y, p.z, [3, 6, 2]), label: FETCH, range: 7 }] : [];
      });
      await contest.decide(c, {
        id: 'room',
        points: 25,
        choices: rooms,
        right: 'tlaim',
        wrong: {
          lechem: told('בלשכה הזאת עושים את לחם הפנים', 'In this chamber the Lechem HaPanim is made', M6),
          avanim: told('בלשכה הזאת גנזו בני חשמונאי את אבני המזבח ששיקצו מלכי יוון', 'In this chamber the Chashmonaim hid the stones of the Mizbeach that the kings of Yavan had defiled', M6),
          mikveh: told('מן הלשכה הזאת יורדים לבית הטבילה', 'From this chamber one goes down to the house of immersion', M6),
        },
        hint: L('לשכת הטלאים היא אחת מארבע הלשכות שבבית המוקד, בצפון העזרה', 'The lamb room is one of the four chambers in the Beit HaMoked, on the north of the Azara'),
        learn: { text: L('את הטלה של התמיד מביאים מלשכת הטלאים, אחת מארבע הלשכות שבפינות בית המוקד.', 'The lamb of the Tamid is brought from the lamb room, one of the four chambers in the corners of the Beit HaMoked.'), source: L('תמיד ג, ג; מידות א, ו', 'Tamid 3:3; Middot 1:6') },
        show: { text: L('לכו ללשכת הטלאים, בפינה הדרומית־מערבית של בית המוקד', 'Go to the lamb room, in the south-west corner of the Beit HaMoked'), where: k.spots.lamb },
      });
      // the cup and the rope wait on two stands in the hall by the doorway (ASSUMPTION: their places)
      const onStand = (o: Object3D, dx: number): Object3D => {
        const s = stand(1.3);
        s.top.add(o);
        return put(c, s.stand, k.spots.lamb.x + dx, k.spots.lamb.y, k.spots.lamb.z - 2.6);
      };
      const rope = new Mesh(new TorusGeometry(0.2, 0.045, 8, 24), new MeshStandardMaterial({ color: 0xb08d57, roughness: 1 }));
      rope.rotation.x = Math.PI / 2;
      rope.position.y = 0.06;
      const cup = cupModel();
      const cupStand = onStand(cup, -1.6);
      const ropeStand = onStand(rope, -3.2);
      const check: Choice = { id: 'check', object: k.lamb, label: L('לבדוק שאין בטלה מום', 'Check that the lamb has no blemish'), range: 6, hit: [1.8, 2.6, 1.8] };
      const drink: Choice = { id: 'drink', object: cupStand, label: L('להשקות את הטלה בכוס של זהב', 'Give the lamb water from the gold cup'), range: 6, hit: [1.2, 2.4, 1.2] };
      const pull: Choice = { id: 'pull', object: ropeStand, label: L('לקחת את החבל ולמשוך את הטלה', 'Take the rope and pull the lamb'), range: 6, hit: [1.2, 2.4, 1.2] };
      const T34 = L('תמיד ג, ד', 'Tamid 3:4');
      const uncheck = told('אף על פי שמבוקר מבערב, מבקרים אותו שוב לאור האבוקות', 'Although it was checked the evening before, it is checked again by the light of the torches', T34);
      const thirsty = told('לפני שמוליכים אותו, משקים אותו בכוס של זהב', 'Before it is led away it is given water from a gold cup', T34);
      const showBoth: Check['show'] = { text: L('בדקו את הטלה, והשקו אותו בכוס הזהב', 'Check the lamb, and give it water from the gold cup'), where: k.spots.lamb };
      const doIt = async (what: string) => {
        if (what === 'check') {
          c.say(L('✅ הטלה שלם, אין בו שום מום', '✅ The lamb is perfect, without a single blemish'), 'done');
          c.chime(0.2, 'step');
          await contest.off(c.sleep(700));
        } else {
          cup.visible = false;
          await contest.off(k.lambDrinks(c));
        }
      };
      // whichever of the two comes first: no source was found that sets their order
      const one = await contest.decide(c, {
        id: 'ready1',
        points: 25,
        choices: [check, drink, pull],
        right: ['check', 'drink'],
        wrong: { pull: uncheck },
        hint: L('עוד לא מוליכים אותו. יש שני דברים לעשות לפני כן', 'It isn\'t led away yet. Two things are done before that'),
        learn: { text: L('לפני שמוליכים את הטלה של התמיד לשחיטה, בודקים אותו שוב לאור האבוקות שאין בו מום, ומשקים אותו בכוס של זהב.', 'Before the lamb of the Tamid is led to the shechita, it is checked again for blemishes by the light of the torches, and given water from a gold cup.'), source: T34 },
        show: showBoth,
      });
      await doIt(one);
      const other = one === 'check' ? 'drink' : 'check';
      await contest.decide(c, {
        id: 'ready2',
        points: 25,
        choices: [one === 'check' ? drink : check, pull],
        right: other,
        wrong: { pull: other === 'drink' ? thirsty : uncheck },
        hint: other === 'drink' ? L('אולי הוא צמא', 'Perhaps it is thirsty') : L('האם הוא כשר לקרבן?', 'Is it fit for a korban?'),
        learn: { text: L('לפני שמוליכים את הטלה של התמיד לשחיטה, בודקים אותו שוב לאור האבוקות שאין בו מום, ומשקים אותו בכוס של זהב.', 'Before the lamb of the Tamid is led to the shechita, it is checked again for blemishes by the light of the torches, and given water from a gold cup.'), source: T34 },
        show: showBoth,
      });
      await doIt(other);
      await act(c, 'pull', pull, L('קחו את החבל, ומשכו את הטלה', 'Take the rope, and pull the lamb'), k.spots.lamb);
      ropeStand.visible = false;
      k.takeLamb(c);
      const r = k.spots.ring;
      const where = () => {
        const p = life.eye;
        if (Math.abs(p.x - r.x) < 20 && p.z > r.z - 14 && p.z < r.z + 6) return 'rings';
        return p.z > mz ? 'south' : 'else';
      };
      await contest.decide(c, {
        id: 'rings',
        points: 25,
        choices: [{ id: where, label: L('לקשור כאן את הטלה', 'Tie the lamb here'), enabled: () => onFloor() && life.eye.y > k.floorY }],
        right: 'rings',
        wrong: {
          south: told('לא בדרום. בית המטבחיים הוא מצפון למזבח', 'Not in the south. The Beit HaMitbachayim is north of the Mizbeach', L('תמיד ג, ה', 'Tamid 3:5')),
          else: told('לא כאן. מוליכים אותו אל הטבעות שבבית המטבחיים, מצפון למזבח', 'Not here. It is led to the rings of the Beit HaMitbachayim, north of the Mizbeach', L('תמיד ג, ה', 'Tamid 3:5')),
        },
        hint: L('התמיד הוא קודשי קודשים. באיזה צד של המזבח שוחטים אותו?', 'The Tamid is of the holiest korbanot. On which side of the Mizbeach is it slaughtered?'),
        learn: { text: L('את הטלה של התמיד מוליכים אל הטבעות שבבית המטבחיים, מצפון למזבח, ושם שוחטים אותו.', 'The lamb of the Tamid is led to the rings in the Beit HaMitbachayim, north of the Mizbeach, and slaughtered there.'), source: L('תמיד ג, ה; ד, א', 'Tamid 3:5; 4:1') },
        show: { text: L('הוליכו את הטלה אל הטבעות, מצפון למזבח', 'Lead the lamb to the rings, north of the Mizbeach'), where: r },
      });
      await contest.off(k.lambToRing(c));
    };

    // ---------- the gates ----------
    const gates = async (c: Ctx) => {
      const id = 'gates';
      begin(id, L('פתיחת שער ההיכל', 'Opening the gate of the Heichal'), L('הטלה מוכן, אבל לא שוחטים לפני שנפתח השער הגדול של ההיכל. המפתח בידכם, וחברכם מחכה באולם עם נר.', 'The lamb is ready, but it isn\'t slaughtered before the great gate of the Heichal is open. You have the key, and your friend waits in the Ulam with a lamp.'));
      const g = k.gate;
      // (they are still there for a little while after the gate is open)
      const staying: Ctx = { ...c, onEnd: (f) => contest.linger(c, f, 7) };
      k.trumpeters(staying);
      const friend = k.gateFriend(staying, g.outside + 3, g.z);
      const KEY = L('לפתוח את הפשפש במפתח', 'Open the small door with the key');
      const nz = k.spots.pishpash.z;
      const small: Choice[] = [
        { id: 'north', object: c.spot(g.outside + 0.3, g.floor, nz, [0.8, 7, 4]), label: KEY, range: 7 },
        { id: 'south', object: c.spot(g.outside + 0.3, g.floor, 2 * g.z - nz, [0.8, 7, 4]), label: KEY, range: 7 },
      ];
      const byNorth: Check['show'] = { text: L('עלו לאולם, ופתחו את הפשפש שמצפון לשער הגדול', 'Go up into the Ulam, and open the small door north of the great gate'), where: k.spots.pishpash };
      const door = await contest.decide(c, {
        id: 'side',
        points: 50,
        choices: [...small, { id: 'outside', object: c.spot(g.outside + 0.3, g.floor, g.z, [1, 8, 9]), label: L('לפתוח מכאן את השער הגדול', 'Open the great gate from here'), range: 8 }],
        right: ['north', 'south'],
        wrong: { outside: told('את השער הגדול פותחים מבפנים: שם הנגר והפותחות', 'The great gate is opened from inside: the bolt and the locks are there', L('תמיד ג, ז', 'Tamid 3:7')) },
        hint: L('השער הגדול נעול מבפנים. איך נכנסים?', 'The great gate is locked from inside. How does one get in?'),
        learn: { text: L('את השער הגדול של ההיכל פותחים מבפנים. הכהן נכנס בפשפש הצפוני אל התא, ומן התא אל ההיכל, ושם מסיר את הנגר ואת הפותחות ופותח.', 'The great gate of the Heichal is opened from inside. The Kohen goes in by the northern small door to the cell, and from the cell to the Heichal, and there he takes away the bolt and the locks and opens it.'), source: L('תמיד ג, ז', 'Tamid 3:7') },
        show: byNorth,
      });
      await contest.decide(
        c,
        {
          id: 'which',
          points: 50,
          choices: small,
          right: 'north',
          wrong: { south: told('בפשפש הדרומי לא נכנס אדם מעולם', 'No one ever went in by the southern small door', L('תמיד ג, ז; מידות ד, ב', 'Tamid 3:7; Middot 4:2')) },
          hint: L('יש שני פשפשים, ובאחד מהם לא נכנס אדם מעולם', 'There are two small doors, and by one of them no one ever went in'),
          learn: { text: L('לשער הגדול של ההיכל יש שני פשפשים, אחד בצפון ואחד בדרום. נכנסים בצפוני. בדרומי לא נכנס אדם מעולם.', 'The great gate of the Heichal has two small doors, one on the north and one on the south. One goes in by the northern one. By the southern one no one ever went in.'), source: L('תמיד ג, ז; מידות ד, ב', 'Tamid 3:7; Middot 4:2') },
          show: byNorth,
        },
        door,
      );
      life.doors.find((d) => d.pair === 'pishpash')?.set(true);
      c.feel('door');
      void k.friendLeads(c, friend).catch(() => undefined); // (stopped: he is taken away)
      await act(
        c,
        'open',
        { id: 'open', object: c.spot(g.inside + 0.8, g.floor, g.z, [1, 8, 10]), label: L('להסיר את הבריח ולפתוח את השער', 'Slide back the bar and open the gate'), range: 9, enabled: () => life.eye.x < g.inside },
        L('לכו אחרי חברכם אל התא, ומן התא אל ההיכל, ופתחו את השער מבפנים', 'Follow your friend into the cell, and from the cell into the Heichal, and open the gate from inside'),
        k.spots.insideGate,
      );
      // (whoever is quick needn't wait for his friend)
      k.openHeichal();
      void k.gateBlasts(c).catch(() => undefined);
    };

    // ---------- the golden Mizbeach and the Menorah ----------
    const neirot = async (c: Ctx) => {
      const id = 'neirot5';
      const { hazahav, menorah } = k;
      begin(id, L('דישון והטבה בהיכל', 'Clearing and tending in the Heichal'), L('השער פתוח! עכשיו העבודה בתוך ההיכל: מזבח הזהב והמנורה.', 'The gate is open! Now to the avodah inside the Heichal: the golden Mizbeach and the Menorah.'));
      if (!hazahav || !menorah) return;
      const CARE = L('להיטיב את הנרות', 'Tend the lamps');
      const lamps: Choice = { id: 'lamps', object: menorah, label: CARE, range: 8 };
      const S39 = L('תמיד ג, ט', 'Tamid 3:9');
      await contest.decide(c, {
        id: 'altar',
        points: 35,
        choices: [{ id: 'altar', object: hazahav, label: L('לדשן את מזבח הזהב', 'Clear the ash from the golden Mizbeach'), range: 7, hit: [1.6, 3, 1.6] }, lamps],
        right: 'altar',
        wrong: { lamps: told('קודם מדשנים את המזבח הפנימי, ואחר כך את המנורה', 'First the inner Mizbeach is cleared, and then the Menorah', S39) },
        tools: { kuz: 'oil' },
        does: { oil: () => contest.tell({ who: L('אלעזר, כהן ותיק מבית האב', 'Elazar, an older Kohen of your beit av'), icon: '💬', text: L('עוד לא צריך את השמן', 'The oil isn\'t needed yet') }) },
        hint: L('שניים נכנסים להיכל: אחד למזבח ואחד למנורה. מי נזכר ראשון?', 'Two go into the Heichal: one to the Mizbeach and one to the Menorah. Which is named first?'),
        learn: { text: L('בעבודת הבוקר שבתוך ההיכל, קודם מדשנים את מזבח הזהב, ואחר כך מטיבים את נרות המנורה.', 'In the morning avodah inside the Heichal, first the golden Mizbeach is cleared of its ash, and then the lamps of the Menorah are tended.'), source: S39 },
        show: { text: L('היכנסו להיכל, ודשנו את מזבח הזהב', 'Go into the Heichal, and clear the ash from the golden Mizbeach'), where: k.spots.hazahav },
      });
      c.chime(0.2, 'ash');
      contest.setGoal(L('הטבת הנרות', 'Tending the lamps'));
      await contest.decide(c, {
        id: 'oil',
        points: 30,
        choices: [lamps],
        right: 'kuz',
        wrong: { lamps: told('במה תמלאו את הנרות? השמן בלשכת בית שמניה', 'What will you fill the lamps with? The oil is in Lishkat Beit HaShemaniyah', L('מידות ב, ה', 'Middot 2:5')) },
        tools: { kuz: 'kuz' },
        hint: L('צריך שמן. הוא נשמר באחת מארבע הלשכות של עזרת הנשים', 'Oil is needed. It is kept in one of the four chambers of Ezrat Nashim'),
        learn: { text: L('להטבת הנרות צריך שמן. השמן נשמר בלשכת בית שמניה, בפינה הדרומית־מערבית של עזרת הנשים.', 'Oil is needed to tend the lamps. It is kept in Lishkat Beit HaShemaniyah, in the south-west corner of Ezrat Nashim.'), source: L('מידות ב, ה', 'Middot 2:5') },
        show: { text: L('קחו את כוז השמן מלשכת בית שמניה, בפינה הדרומית־מערבית של עזרת הנשים', 'Take the jug of oil from Lishkat Beit HaShemaniyah, in the south-west corner of Ezrat Nashim'), where: k.spots.oil },
      });
      outOf(c, 'kuz');
      c.carry(kuzModel(), { position: new Vector3(0.14, -0.42, -0.9), rotation: [0, Math.PI / 2 + 0.3, 0.15] });
      c.chime(0.2, 'take');
      contest.setGoal(L('הטבת הנרות. בסיום מניחים את הכוז על האבן שלפני המנורה', 'Tending the lamps. When done, the jug is put on the stone before the Menorah'));
      let n = 0;
      const flames = life.menorahFlames.get(menorah) ?? [];
      const next = async () => {
        const lamp = flames[n++];
        if (!lamp) return;
        shade.visible = true;
        lamp.lit = false; // out with the old wick and oil
        c.onEnd(() => (lamp.lit = true));
        await c.sleep(700);
        lamp.lit = true;
        c.chime(0.25, 'flame');
      };
      // "and he put the kuz on the second step" (Tamid 3:9): its place there is seen from the first lamp on
      const step2 = at('anchor:tool-kuz') ?? new Vector3(k.spots.menorah.x, k.spots.menorah.y + 0.8, k.spots.menorah.z);
      const shade = kuzModel(false);
      shade.traverse((o) => {
        if (o instanceof Mesh) o.material = new MeshBasicMaterial({ color: 0xa8640c, transparent: true, opacity: 0.6, depthWrite: false });
      });
      shade.visible = false;
      shade.position.copy(step2);
      life.scene.add(shade);
      shade.updateMatrixWorld(true);
      c.onEnd(() => shade.removeFromParent());
      const many = told('עוצרים אחרי חמישה נרות. את השניים הנותרים מטיבים אחר כך', 'One stops after five lamps. The two that are left are tended later', L('תמיד ג, ט; ו, א', 'Tamid 3:9; 6:1'));
      const few = told('עוד לא. בפעם הזאת מטיבים חמישה נרות', 'Not yet. This time five lamps are tended', S39);
      await contest.decide(c, {
        id: 'five',
        points: 35,
        choices: [
          { id: () => (n < 5 ? 'next' : 'six'), object: menorah, label: L('להיטיב נר', 'Tend a lamp'), range: 8 },
          { id: () => (n < 5 ? 'few' : 'five'), object: c.spot(step2.x, step2.y - 0.75, step2.z - 0.55, [0.9, 1.5, 1.9]), label: L('סיימתי: להניח את הכוז על המעלה השנייה', 'Done: put the jug on the second step'), range: 7, enabled: () => n > 0 },
        ],
        right: 'five',
        wrong: { six: many, few },
        does: { next },
        hint: L('לא מטיבים עכשיו את כל שבעת הנרות', 'Not all seven lamps are tended now'),
        learn: { text: L('בבוקר מטיבים קודם חמישה מנרות המנורה, ומניחים את הכוז על המעלה השנייה של האבן שלפניה. את שני הנרות שנשארו מטיבים אחר כך.', 'In the morning five of the lamps of the Menorah are tended first, and the kuz is put on the second step of the stone before it. The two lamps that are left are tended later.'), source: L('תמיד ג, ט; ו, א', 'Tamid 3:9; 6:1') },
        show: { text: L('היטיבו חמישה נרות, והניחו את הכוז על המעלה השנייה של האבן שלפני המנורה', 'Tend five lamps, and put the jug on the second step of the stone before the Menorah'), where: k.spots.menorah },
      });
      c.drop();
      k.kuzAtMenorah();
      c.chime(0.2, 'take');
    };

    // ---------- the shechita and the blood ----------
    const dam = async (c: Ctx) => {
      const id = 'shechita';
      k.lambInRing();
      begin(id, by(id).title, L('השער פתוח, ואפשר לשחוט את התמיד. הטלה מחכה לכם בטבעת.', 'The gate is open, and the Tamid may be slaughtered. The lamb waits for you in its ring.'));
      await act(c, 'shechita', { id: 'shechita', object: k.lamb, label: L('שחיטה', 'Shechita'), range: 6, hit: [1.8, 2.6, 1.8] }, L('חזרו אל הטלה, בטבעות שמצפון למזבח', 'Go back to the lamb, at the rings north of the Mizbeach'), k.spots.ring);
      await contest.off(k.slaughter(c));
      const blood = k.takeBlood(c);
      const THROW = L('לזרוק כאן את הדם', 'Throw the blood here');
      const y = k.corners.ne.at.y - 0.5;
      const corner = (cid: string, sx: number, sz: number): Choice => ({ id: cid, object: c.spot(mx + sx * wall, y, mz + sz * wall, [2.5, 5, 2.5]), label: THROW, range: 7, enabled: onFloor });
      const all = [corner('ne', 1, -1), corner('se', 1, 1), corner('sw', -1, 1), corner('nw', -1, -1)];
      const D41 = L('תמיד ד, א', 'Tamid 4:1');
      const start = told('מתחילים בקרן המזרחית־צפונית', 'One begins at the north-east corner', D41);
      await contest.decide(c, {
        id: 'corner1',
        points: 45,
        choices: all,
        right: 'ne',
        wrong: { se: start, sw: start, nw: start },
        hint: L('זורקים על שתי קרנות. מתחילים בצד צפון', 'It is thrown on two corners. One begins on the north side'),
        learn: { text: L('את דם התמיד זורקים על שתי קרנות של המזבח: קודם על הקרן המזרחית־צפונית, ואחר כך על המערבית־דרומית, שמולה באלכסון. כך הדם נוגע בכל ארבעת הצדדים.', 'The blood of the Tamid is thrown on two corners of the Mizbeach: first on the north-east corner, and then on the south-west one, across from it. So the blood touches all four sides.'), source: L('תמיד ד, א; זבחים ה, ד', 'Tamid 4:1; Zevachim 5:4') },
        show: { text: L('זרקו את הדם על הקרן הצפונית־מזרחית', 'Throw the blood on the north-east corner'), where: k.spots.ne },
      });
      await contest.off(blood.throwAt(k.corners.ne.at, k.corners.ne.marks, 0.55));
      const across = told('הזריקה השנייה היא על הקרן המערבית־דרומית, באלכסון מול הראשונה. כך הדם נוגע בכל ארבעת הצדדים: "שתיים שהן ארבע"', 'The second throw is on the south-west corner, across from the first. So the blood touches all four sides: "two that are four"', L('תמיד ד, א; זבחים ה, ד', 'Tamid 4:1; Zevachim 5:4'));
      await contest.decide(c, {
        id: 'corner2',
        points: 35,
        choices: all,
        right: 'sw',
        wrong: { ne: across, se: across, nw: across },
        hint: L('כבר נגעתם בצפון ובמזרח. באיזו קרן נוגעים בשני הצדדים שנשארו?', 'You touched the north and the east. Which corner touches the two sides that are left?'),
        learn: { text: L('את דם התמיד זורקים על שתי קרנות של המזבח: קודם על הקרן המזרחית־צפונית, ואחר כך על המערבית־דרומית, שמולה באלכסון. כך הדם נוגע בכל ארבעת הצדדים.', 'The blood of the Tamid is thrown on two corners of the Mizbeach: first on the north-east corner, and then on the south-west one, across from it. So the blood touches all four sides.'), source: L('תמיד ד, א; זבחים ה, ד', 'Tamid 4:1; Zevachim 5:4') },
        show: { text: L('זרקו את הדם על הקרן הדרומית־מערבית', 'Throw the blood on the south-west corner'), where: k.spots.sw },
      });
      await contest.off(blood.throwAt(k.corners.sw.at, k.corners.sw.marks, 0.2));
      const POUR = L('לשפוך כאן את שיירי הדם', 'Pour the rest of the blood here');
      const base = told('את שיירי הדם שופכים על היסוד הדרומי', 'The rest of the blood is poured on the southern yesod', D41);
      const yes = (cid: string, x: number, z: number): Choice => ({ id: cid, object: c.spot(x, k.floorY, z, [3, 2.6, 3]), label: POUR, range: 6, enabled: onFloor });
      await contest.decide(c, {
        id: 'rest',
        points: 20,
        choices: [yes('south', k.spots.yesod.x + 0.8, k.spots.yesod.z - 2), yes('west', mx - wall - 1, mz + 4), yes('north', mx - 3, mz - wall - 1)],
        right: 'south',
        wrong: { west: base, north: base },
        hint: L('שופכים אותם על היסוד, לא רחוק מכאן', 'It is poured on the yesod, not far from here'),
        learn: { text: L('אחרי הזריקה, את שיירי הדם של התמיד שופכים על היסוד הדרומי של המזבח.', 'After the throwing, the rest of the blood of the Tamid is poured on the southern yesod of the Mizbeach.'), source: D41 },
        show: { text: L('שפכו את שיירי הדם על היסוד, בצד הדרומי של המזבח', 'Pour the rest of the blood on the yesod, on the south side of the Mizbeach'), where: k.spots.yesod },
      });
      await contest.off(blood.pourRest());
      c.drop();
      void k.cutUp(c).catch(() => undefined); // (they go on with it by themselves)
    };

    // ---------- the parts, on the kevesh ----------
    const evarim = async (c: Ctx) => {
      const id = 'evarim';
      k.partsReady();
      begin(id, L('הולכת האיברים', 'Carrying the parts'), L('חלקי הקרבן מוכנים על שולחן השיש. הוליכו אותם אל הכבש.', 'The parts of the korban are ready on the marble table. Carry them to the kevesh.'));
      await act(c, 'take', { id: 'take', object: k.tableParts, label: L('לקחת את האיברים', 'Pick up the parts'), range: 7, hit: [3, 3, 2] }, L('קחו את האיברים משולחן השיש, מצפון לטבעות', 'Take the parts from the marble table, north of the rings'), k.spots.partsTable);
      k.tableParts.visible = false;
      c.carry(bundleModel(3), { position: new Vector3(0, -0.6, -1.0) });
      c.chime(0.2, 'take');
      const v = k.kevesh;
      const on = () => {
        const p = life.eye;
        return p.x > v.west && p.x < v.east && p.z > v.north && p.z < v.foot;
      };
      const where = () => {
        const p = before();
        return p.z < (v.north + v.foot) / 2 ? 'high' : p.x > mx ? 'east' : 'here';
      };
      const D43 = L('תמיד ד, ג', 'Tamid 4:3');
      await contest.decide(c, {
        id: 'place',
        points: 60,
        choices: [{ id: where, label: L('להניח כאן את האיברים', 'Lay the parts down here'), enabled: on }],
        right: 'here',
        wrong: {
          high: told('לא כל כך גבוה. מניחים אותם מחצי הכבש ולמטה', 'Not so high. They are laid from the middle of the kevesh down', D43),
          east: told('בצד השני. מניחים אותם במערבו של הכבש', 'On the other side. They are laid on the west of the kevesh', D43),
        },
        hint: L('לא מעלים אותם עדיין עד למעלה', 'They aren\'t taken all the way up yet'),
        learn: { text: L('את איברי התמיד מניחים בינתיים על הכבש: מחציו ולמטה, בצד המערבי שלו.', 'The parts of the Tamid are laid meanwhile on the kevesh: from its middle down, on its west side.'), source: D43 },
        show: { text: L('הניחו את האיברים בחצי התחתון של הכבש, בצד המערבי', 'Lay the parts on the lower half of the kevesh, on its west side'), where: k.spots.keveshParts },
      });
      c.drop();
      k.parts.visible = true;
      const p = k.spots.keveshParts;
      const salt = new Group();
      const heap = new Mesh(new CylinderGeometry(0.06, 0.26, 0.16, 16), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
      heap.position.y = 0.3;
      salt.add(new Mesh(new CylinderGeometry(0.36, 0.24, 0.26, 20), new MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.3 })), heap);
      put(c, salt, p.x + 2.6, p.y + 0.2, p.z);
      await contest.decide(c, {
        id: 'salt',
        points: 40,
        choices: [
          { id: 'salt', object: salt, label: L('למלוח את האיברים', 'Salt the parts'), range: 7, hit: [1.2, 1.4, 1.2] },
          { id: 'up', object: k.parts, label: L('להעלות את האיברים אל האש', 'Take the parts up to the fire'), range: 7, hit: [2.4, 2, 2] },
        ],
        right: 'salt',
        wrong: { up: told('לפני שמעלים אותם מולחים אותם: "על כל קרבנך תקריב מלח"', 'Before they are taken up they are salted: "with all your korbanot you shall offer salt"', L('ויקרא ב, יג; תמיד ד, ג', 'Vayikra 2:13; Tamid 4:3')) },
        hint: L('משהו חסר, ובלעדיו לא מקריבים שום קרבן', 'Something is missing, without which no korban is offered'),
        learn: { text: L('לפני שמעלים את איברי הקרבן אל האש, מולחים אותם: "על כל קרבנך תקריב מלח".', 'Before the parts of a korban are taken up to the fire they are salted: "with all your korbanot you shall offer salt".'), source: L('ויקרא ב, יג; תמיד ד, ג', 'Vayikra 2:13; Tamid 4:3') },
        show: { text: L('מלחו את האיברים', 'Salt the parts'), where: p },
      });
      await contest.off(k.saltParts(c));
    };

    // ---------- the ketoret ----------
    const ketoret = async (c: Ctx) => {
      const id = 'ketoret';
      const { hazahav } = k;
      begin(id, L('הקטורת', 'The ketoret'), L('אמרנו קריאת שמע, והיה פייס שלישי: זכיתם בקטורת! מתחילים מן הגחלים.', 'We said Shema, and there was a third payis: you won the ketoret! It begins with the coals.'));
      if (!hazahav) return;
      const later = (he: string, en: string) => () => contest.tell({ who: L('אלעזר, כהן ותיק מבית האב', 'Elazar, an older Kohen of your beit av'), icon: '💬', text: L(he, en) });
      const machta = life.tools.get('machta');
      const mp = machta?.home.getWorldPosition(new Vector3()) ?? new Vector3(k.kevesh.clear + 2, k.floorY, k.kevesh.foot - 3);
      await contest.decide(c, {
        id: 'machta',
        points: 0,
        choices: [],
        right: 'machta',
        wrong: {},
        tools: { machta: 'machta', kaf: 'kaf' },
        does: { kaf: later('הקטורת תחכה לכם. קודם הגחלים', 'The ketoret will wait for you. The coals first') },
        hint: L('גחלים מביאים במחתת כסף. היא מונחת ליד הכבש, ממזרח לו', 'Coals are brought in a silver machta. It lies by the kevesh, east of it'),
        show: { text: L('קחו את מחתת הכסף, על עמוד ממזרח לכבש', 'Take the silver machta, on a stand east of the kevesh'), where: { x: mp.x + 1.5, z: mp.z, y: k.floorY } },
      });
      outOf(c, 'machta');
      const pan = machtaModel();
      const coals = pan.getObjectByName('coals');
      if (coals) coals.visible = false;
      c.carry(pan, { position: new Vector3(0.1, -0.45, -1.0), rotation: [0, -Math.PI / 2 + 0.25, 0] });
      c.chime(0.2, 'take');
      const FILL = L('למלא כאן את המחתה בגחלים', 'Fill the machta with coals here');
      await contest.decide(c, {
        id: 'coals',
        points: 55,
        choices: [
          { id: 'great', object: above(c).fire, label: FILL, range: 9, enabled: onTop },
          { id: 'second', object: c.spot(k.second.x, k.topY, k.second.z, [2.4, 3, 2.4]), label: FILL, range: 7, enabled: onTop },
        ],
        right: 'second',
        wrong: { great: told('לא מן המערכה הגדולה. לקטורת יש מערכה משלה', 'Not from the great ma\'arachah. The ketoret has a fire of its own', L('תמיד ב, ה', 'Tamid 2:5')) },
        hint: L('בבוקר סידרתם שתי מערכות. אחת מהן היא לקטורת', 'In the morning you laid two fires. One of them is for the ketoret'),
        learn: { text: L('את הגחלים לקטורת לוקחים במחתה של כסף מן המערכה השנייה, זו שליד הקרן המערבית־דרומית, ולא מן המערכה הגדולה.', 'The coals for the ketoret are taken with a silver machta from the second ma\'arachah, the one by the south-west corner, and not from the great one.'), source: L('תמיד ב, ה; ה, ה', 'Tamid 2:5; 5:5') },
        show: { text: L('מלאו את המחתה בגחלים מן המערכה השנייה, בקרן הדרומית־מערבית', 'Fill the machta from the second ma\'arachah, by the south-west corner'), where: k.spots.second },
      });
      if (coals) coals.visible = true;
      c.chime(0.4, 'coals');
      // "one took the magrefah and threw it" (Tamid 5:6): another Kohen, as you come by with the coals
      const thrown = k.magrefahKohen(c);
      void c
        .until(() => {
          const p = life.eye;
          return onFloor() && (p.x < thrown.at.x || Math.hypot(p.x - thrown.at.x, p.z - thrown.at.z) < 16);
        })
        .then(thrown.throwIt)
        .then(() => c.say(L('💥 אחד הכהנים זרק את המגרפה! קולה קורא לכהנים וללויים לבוא', '💥 One of the Kohanim threw the magrefah! Its sound calls the Kohanim and the Levi\'im to come'), 'note'))
        .catch(() => undefined);
      const onIt: Choice = { id: 'spread', object: hazahav, label: L('לתת את הגחלים על מזבח הזהב', 'Put the coals on the golden Mizbeach'), range: 7, hit: [1.6, 3, 1.6] };
      await act(c, 'spread', onIt, L('הביאו את הגחלים אל מזבח הזהב, בתוך ההיכל', 'Bring the coals to the golden Mizbeach, inside the Heichal'), k.spots.hazahav);
      c.drop();
      c.chime(0.4, 'coals');
      put(c, charcoal(0.35, 0.35, 10, 16, 0.07), k.ketoretTop.x, k.ketoretTop.y, k.ketoretTop.z);
      const bread = at('anchor:moked-lechem-door');
      const FROM = L('לקחת מכאן קטורת', 'Take ketoret from here');
      const A = L('יומא ג, יא; שקלים ה, א', 'Yoma 3:11; Shekalim 5:1');
      await contest.decide(c, {
        id: 'kaf',
        points: 45,
        choices: [
          ...(bread ? [{ id: 'lechem', object: c.spot(bread.x, bread.y, bread.z, [3, 6, 2]), label: FROM, range: 7 }] : []),
          ...(k.oilAt ? [{ id: 'oil', object: c.spot(k.oilAt.x, k.oilAt.y - 0.5, k.oilAt.z, [1.6, 2, 1.6]), label: FROM, range: 6 }] : []),
        ],
        right: 'kaf',
        wrong: {
          lechem: told('כאן עושים את לחם הפנים. את הקטורת מכינים בבית אבטינס', 'Here the Lechem HaPanim is made. The ketoret is made in Beit Avtinas', A),
          oil: told('כאן שומרים את השמן. את הקטורת מכינים בבית אבטינס', 'Here the oil is kept. The ketoret is made in Beit Avtinas', A),
        },
        tools: { kaf: 'kaf' },
        hint: L('הקטורת נקראת על שם המשפחה שידעה להכין אותה', 'The place of the ketoret is named after the family that knew how to make it'),
        learn: { text: L('את הקטורת מכינים בבית אבטינס, בצד הדרומי של העזרה, ומשם מביאים אותה בכף אל מזבח הזהב.', 'The ketoret is made in Beit Avtinas, on the south side of the Azara, and from there it is brought in the kaf to the golden Mizbeach.'), source: A },
        show: { text: L('קחו את הכף עם הקטורת מבית אבטינס, בצד הדרומי של העזרה', 'Take the kaf of ketoret from Beit Avtinas, on the south side of the Azara'), where: k.spots.avtinas },
      });
      outOf(c, 'kaf');
      c.carry(kafModel(), { position: new Vector3(0.1, -0.38, -0.85), rotation: [0, -Math.PI / 2 + 0.3, 0] });
      c.chime(0.2, 'take');
      await act(c, 'offer', { ...onIt, id: 'offer', label: L('לתת את הקטורת על הגחלים', 'Put the ketoret on the coals') }, L('הביאו את הקטורת אל מזבח הזהב', 'Bring the ketoret to the golden Mizbeach'), k.spots.hazahav);
      c.drop();
      life.audio.play('sizzle', 0.45);
      c.feel('sizzle');
      k.ketoretCloud();
    };

    // ---------- onto the fire, and the wine ----------
    const haktarah = async (c: Ctx) => {
      const id = 'haktarah';
      k.parts.visible = true;
      k.jugAtCorner();
      begin(id, L('סיום התמיד', 'Finishing the Tamid'), L('הקטורת עלתה, והעם התברך. נשארו האיברים שעל הכבש, והיין שבראש המזבח.', 'The ketoret has gone up, and the people were blessed. What is left are the parts on the kevesh, and the wine on top of the Mizbeach.'));
      const wine: Choice = { id: 'wine', object: k.wineJug, label: L('לקחת את היין', 'Take the wine'), range: 6, hit: [1, 1.6, 1], enabled: onTop };
      await contest.decide(c, {
        id: 'order',
        points: 50,
        choices: [{ id: 'parts', object: k.parts, label: L('לקחת את האיברים', 'Pick up the parts'), range: 7, hit: [3, 3, 2] }, wine],
        right: 'parts',
        wrong: { wine: told('קודם מעלים את האיברים על האש, ואחר כך מנסכים את היין', 'First the parts go up on the fire, and then the wine is poured', L('תמיד ז, ג', 'Tamid 7:3')) },
        hint: L('הניסוך בא בסוף', 'The nesech comes last'),
        learn: { text: L('בסוף התמיד קודם מעלים את האיברים על האש, ורק אחר כך מנסכים את היין.', 'At the end of the Tamid the parts go up on the fire first, and only then is the wine poured.'), source: L('תמיד ז, ג', 'Tamid 7:3') },
        show: { text: L('קחו את האיברים שעל הכבש', 'Pick up the parts on the kevesh'), where: k.spots.keveshParts },
      });
      k.parts.visible = false;
      const limbs = bundleModel(3);
      c.carry(limbs, { position: new Vector3(0, -0.6, -1.0) });
      c.chime(0.2, 'take');
      await act(
        c,
        'throw',
        { id: 'throw', object: above(c).fire, label: L('לזרוק את האיברים על האש', 'Throw the parts onto the fire'), range: 20, enabled: () => life.eye.distanceTo(k.fire) < 18 },
        L('עלו לראש הכבש, וזרקו את האיברים על האש', 'Go up to the top of the kevesh, and throw the parts onto the fire'),
        k.spots.keveshHead,
      );
      const flying = k.throwParts(limbs);
      c.drop();
      await contest.off(flying);
      c.chime(0.3, 'wood', false);
      await act(c, 'wine', wine, L('קחו את כד היין, בקרן הדרומית־מערבית', 'Take the jug of wine, by the south-west corner'), k.spots.wine);
      k.wineJug.visible = false;
      const jug = await carryJug(life, c, k.wineJug);
      const cups: Choice[] = [];
      if (k.sefel.wine) cups.push({ id: 'east', object: k.sefel.wine, label: L('לנסך בספל המזרחי', 'Pour into the eastern cup'), range: 6, enabled: onTop });
      if (k.sefel.water) cups.push({ id: 'west', object: k.sefel.water, label: L('לנסך בספל המערבי', 'Pour into the western cup'), range: 6, enabled: onTop });
      await contest.decide(c, {
        id: 'cup',
        points: 50,
        choices: cups,
        right: 'east',
        wrong: { west: told('הספל המערבי הוא של המים, לניסוך המים בסוכות. של היין הוא המזרחי', 'The western cup is for water, for the pouring of the water on Sukkot. The eastern one is for wine', L('סוכה ד, ט', 'Sukkah 4:9')) },
        hint: L('בקרן יש שני ספלים: אחד ליין, ואחד למים של סוכות', 'There are two cups at the corner: one for wine, and one for the water of Sukkot'),
        learn: { text: L('בקרן המערבית־דרומית של המזבח יש שני ספלים. את היין מנסכים בספל המזרחי. המערבי הוא של המים, לניסוך המים בסוכות.', 'At the south-west corner of the Mizbeach there are two cups. The wine is poured into the eastern one. The western one is for water, for the pouring of the water on Sukkot.'), source: L('סוכה ד, ט', 'Sukkah 4:9') },
        show: { text: L('נסכו את היין בספל המזרחי', 'Pour the wine into the eastern cup'), where: k.spots.wine },
      });
      await contest.off(k.pour(c, jug));
      c.drop();
      k.trumpets();
      c.say(L('🎺 עשיתם את עבודת הבוקר!', '🎺 You did the morning avodah!'), 'done');
      await contest.off(c.sleep(4000));
    };

    return [
      step('maarachah', maarachah, by('maarachah').result),
      step('lamb', lamb, by('lamb').result),
      step('gates', gates, by('gates').result),
      step('neirot5', neirot),
      step('shechita', dam, by('shechita').result),
      step('evarim', evarim, by('evarim').result),
      step('ketoret', ketoret),
      step('haktarah', haktarah, by('haktarah').result),
    ];
  }
}
