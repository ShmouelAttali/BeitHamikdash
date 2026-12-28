import { Vector3 } from 'three';
import type { Guide } from './activities';
import type { PlayerController } from './controls';
import type { Experience } from './experience';

export interface PassageLayout {
  C: number;
  hallWest: number;
  kkEast: number;
  innerHalf: number;
  heichalFloor: number;
}

const T = {
  enter: { he: 'כניסה לקודש הקודשים', en: 'Enter the Kodesh HaKodashim' },
  leave: { he: 'יציאה אל ההיכל', en: 'Go back out to the Heichal' },
  shut: { he: 'קודש הקודשים', en: 'The Kodesh HaKodashim' },
  notNow: {
    he: 'עכשיו אי אפשר להיכנס. לקודש הקודשים נכנס רק הכהן הגדול, רק ביום הכיפורים, ורק כשעבודת היום מצריכה זאת (ויקרא טז, ב)',
    en: 'You cannot go in now. Only the Kohen Gadol enters the Kodesh HaKodashim, only on Yom Kippur, and only when the avodah of the day calls for it (Vayikra 16:2)',
  },
  note: {
    he: 'רק הכהן הגדול נכנס לכאן, ורק ביום הכיפורים. הוא הלך בין שתי הפרוכות: החיצונה פתוחה מדרום, והפנימית מצפון (יומא ה, א)',
    en: 'Only the Kohen Gadol came in here, and only on Yom Kippur. He walked between the two Parochot: the outer one open at the south, the inner one at the north (Yoma 5:1)',
  },
};

/**
 * Walking between the two Parochot into the Kodesh HaKodashim, the way the
 * Kohen Gadol did on Yom Kippur: in at the south end of the outer curtain,
 * north along the amah traksin, and in at the north end of the inner one.
 */
export function setupParochetPassage(life: Experience, player: PlayerController, guide: Guide, L: PassageLayout): void {
  const parochet = life.scene.getObjectByName('item:parochet');
  if (!parochet) return;
  const mid = (L.hallWest + L.kkEast) / 2;
  const y = L.heichalFloor;
  const s = L.C + L.innerHalf; // south side
  const n = L.C - L.innerHalf; // north side
  const inside: Vector3[] = [
    new Vector3(L.hallWest + 3, y, s - 1.4),
    new Vector3(mid, y, s - 0.6),
    new Vector3(mid, y, n + 0.6),
    new Vector3(L.kkEast - 2, y, n + 1.4),
    new Vector3(L.kkEast - 6, y, L.C),
  ];
  // from where you stand straight to the opening, not to the middle of the room first
  const outside = [...inside].reverse().slice(1);
  outside[outside.length - 1] = new Vector3(L.hallWest + 6, y, L.C);
  const inKodesh = () => life.eye.x < mid;
  life.leaveKodesh = () => {
    // out again backwards, little by little, face to the Kodesh (Yoma 52b; Rambam Avodat YK 4:1)
    if (inKodesh() && !player.autoWalking) player.autoWalk([player.position.clone(), ...outside], undefined, 1.6, true);
  };
  life.interactions.register({
    object: parochet,
    range: 10,
    label: () => (inKodesh() ? T.leave : life.mayEnterKodesh() ? T.enter : T.shut),
    enabled: () => !player.autoWalking && !life.tools.held && (inKodesh() || life.mayEnterKodesh() || life.tellKodeshShut()),
    use: () => {
      if (inKodesh()) life.leaveKodesh();
      else if (!life.mayEnterKodesh()) guide.note(T.notNow);
      else player.autoWalk([player.position.clone(), ...inside], () => guide.note(T.note), 3); // from where we stand, then along the path
    },
  });
}
