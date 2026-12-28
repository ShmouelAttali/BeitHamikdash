import type { Label } from '../engine/interact';
import type { Experience } from '../engine/experience';
import type { Choice, Ctx, StepDef } from '../scenario/runner';
import type { MorningKit } from '../scenario/tamid';
import type { Contest, Device, Told } from './contest';

/**
 * The course of "Kohanim Zerizim": the player has won terumat hadeshen, and does it without being
 * shown how. The same places and motions as the learning steps (tamid.ts), with the ways to go wrong.
 *
 * ASSUMPTION (of the game): which mistakes are offered, and how near the exact place is near enough.
 */

const L = (he: string, en: string): Label => ({ he, en });
const TAMID: Label = L('תמיד א, ד', 'Tamid 1:4');

/**
 * Seconds on the clock for all the points of speed. NOT TRIED YET with real players: about twice what the
 * ways take without stopping, running where one may and walking on the kevesh (measured: 76 amot from the
 * Lishkat HaGazit to the Kiyor; 19 to the machta, 67 to the top of the Mizbeach, and down again).
 */
const PAR: Record<string, Record<Device, number>> = {
  'z-kiyor': { desktop: 15, touch: 25, xr: 30 },
  'z-deshen': { desktop: 45, touch: 60, xr: 65 },
};

/** The steps, in their order. */
export const COURSE = ['z-kiyor', 'z-deshen'];

export function courseSteps(life: Experience, k: MorningKit, contest: Contest): StepDef[] {
  const onTop = () => Math.abs(life.eye.y - k.topY) < 6;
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
        contest.step('z-kiyor', PAR['z-kiyor']);
        await contest.tell(c, {
          who: L('הממונה', 'The memuneh'),
          icon: '🎉',
          text: L('זכיתם בתרומת הדשן! מכאן אתם לבד. מה עושים קודם?', 'You won terumat hadeshen! From here you are on your own. What comes first?'),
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
        contest.step('z-deshen', PAR['z-deshen']);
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
          show: { text: L('רדו מן הכבש, והניחו את הדשן על הרצפה ממזרח לכבש', 'Go down the kevesh, and put the ash on the floor east of the kevesh'), where: k.spots.deshen },
        });
        const at = before();
        // (not on the small kevesh that runs along its east)
        await contest.off(k.putAsh(c, { x: Math.max(k.kevesh.clear + 0.8, at.x), z: at.z }));
        await contest.off(c.sleep(1200));
      },
    },
  ];
}
