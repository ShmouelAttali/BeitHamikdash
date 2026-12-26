import { Box3, Group, Vector3, type Object3D } from 'three';
import type { Experience } from '../engine/experience';
import type { Interactable, Label } from '../engine/interact';
import { findWay } from '../engine/way';
import { lambModel, ramModel } from '../world/animals';
import { LEVELS } from '../world/measurements';
import { hasModel, walkCycle } from '../world/models';
import { addPerson, Person, type Look } from '../world/people';
import { cookedShoulderModel, hitBox } from './models';
import { Skip, type Ctx, type Spot, type StepDef } from './runner';
import { crownOf, leanOn, semichahStand } from './semichah';
import type { TamidWorld } from './tamid';
import { tenufah } from './tenufah';

/**
 * The korbanot of one day: people who came with their korbanot wait in Ezrat Yisrael, one for
 * each kind. Talk to one and you offer his korban with him: he leans his hands on its head
 * and confesses (semichah, then shechita at once: Menachot 9:8; Rambam, Ma'aseh HaKorbanot
 * 3:12–15), and when it is done he thanks you and goes. The memuneh sends you on to Seder
 * Bein HaArbayim when you are ready.
 *
 * The korban steps themselves are in more-steps.ts (k-*); this plays them inside the
 * 'lm-korbanot' step (ctx.part), and 'k-nazir' plays three of them for a nazir.
 */

const L = (he: string, en: string): Label => ({ he, en });

/** What the korban step asks of the person who brought it (more-steps.ts slaughter()). */
export interface OwnerHook {
  /** What he brought to be slaughtered. */
  animal: 'lamb' | 'ram';
  /** Walk with the animal to where it is slaughtered. */
  comeTo(at: Spot): Promise<void>;
  /** Semichah and the confession (or the words of praise), if this korban has semichah. */
  semichah(c: Ctx): Promise<void>;
  /** The nazir: his shelamim are waved, and their eimurim burnt, only after he shaves and the ram is cooked (k-nazir). */
  wavesLater: boolean;
  /** Come to where the tenufah is done. */
  comeToWave(at: Spot): Promise<void>;
  /** The tenufah with him: `load`, in your hands, on his palms, and your hands under his. */
  wave(c: Ctx, load: Group): Promise<void>;
}

type Animal = 'lamb' | 'ram' | 'ewe' | 'birds' | 'flour' | 'none';

interface Owner {
  id: string;
  /** The korban steps played for him, in order. */
  steps: string[];
  name: Label;
  animal: Animal;
  /** More animals he brought, each for its own korban step: they wait with a friend who helps him. */
  more?: { korban: string; animal: Animal }[];
  /** What he says when you come to him. */
  hello: Label;
  /** Said with his hands on its head; none: no semichah (birds, minchah, bechor, ma'aser: Menachot 9:7). */
  words?: Label;
  wordsSay?: Label;
  bye: Label;
  seed: number;
  /** Which of the people he is, where the seed's own pick doesn't suit his words (a boy, say). */
  look?: Look;
}

/**
 * The confession, as the Rambam gives it for semichah (Ma'aseh HaKorbanot 3:15): "I have sinned,
 * done wrong and rebelled, and I did such and such; I have returned in teshuvah before You,
 * and this is my atonement." On an olah, for a positive mitzvah left undone (3:14).
 * Each is written out whole: scripts/build_voice.py finds the lines to record in the source.
 */
const VIDUI = (words: Label): [Label, Label] => [L(`"${words.he}"`, `"${words.en}"`), words];
const OLAH_VIDUI = VIDUI(L('חָטָאתִי, עָוִיתִי, פָּשַׁעְתִּי: לֹא קִיַּמְתִּי מִצְוַת עֲשֵׂה כָּרָאוּי. וְחָזַרְתִּי בִּתְשׁוּבָה לְפָנֶיךָ, וְזוֹ כַּפָּרָתִי', 'I have sinned, done wrong and rebelled: I did not keep a positive mitzvah as I should. I have returned in teshuvah before You, and this is my atonement.'));
/** The same words from the nazir: the full stop gives them their own recording, in his voice. */
const NAZIR_OLAH_VIDUI = VIDUI(L('חָטָאתִי, עָוִיתִי, פָּשַׁעְתִּי: לֹא קִיַּמְתִּי מִצְוַת עֲשֵׂה כָּרָאוּי. וְחָזַרְתִּי בִּתְשׁוּבָה לְפָנֶיךָ, וְזוֹ כַּפָּרָתִי.', 'I have sinned, done wrong and rebelled: I did not keep a positive mitzvah as I should. I have returned in teshuvah before You, and this is my atonement.'));
/** On shelamim he does not confess but says words of praise ("it seems to me": Rambam 3:15). */
const PRAISE: [Label, Label] = [
  L('"הוֹדוּ לַה׳ כִּי טוֹב, כִּי לְעוֹלָם חַסְדּוֹ"', '"Give thanks to Hashem for He is good, for His kindness is forever"'),
  L('הוֹדוּ לַשֵּׁם כִּי טוֹב, כִּי לְעוֹלָם חַסְדּוֹ', 'Give thanks to Hashem for He is good, for His kindness is forever'),
];
/** The same words from the nazir: the full stop gives them their own recording, in his voice. */
const NAZIR_PRAISE: [Label, Label] = [PRAISE[0], L('הוֹדוּ לַשֵּׁם כִּי טוֹב, כִּי לְעוֹלָם חַסְדּוֹ.', 'Give thanks to Hashem for He is good, for His kindness is forever')];

const OWNERS: Owner[] = [
  {
    id: 'olah', steps: ['k-olah'], animal: 'lamb', seed: 31,
    name: L('ראובן', 'Reuven'),
    hello: L('שלום כהן! אמרתי "הרי עלי עולה", וזה הכבש שהבאתי. כולו לה׳, כליל על המזבח.', 'Shalom, Kohen! I said "I take on an olah", and this is the lamb I brought. All of it is for Hashem, whole on the Mizbeach.'),
    words: OLAH_VIDUI[0], wordsSay: OLAH_VIDUI[1],
    bye: L('תודה! עכשיו אני הולך לבית המדרש.', 'Thank you! Now I am off to the beit midrash.'),
  },
  {
    id: 'chatat', steps: ['k-chatat'], animal: 'ewe', seed: 32,
    name: L('שמעון', 'Shimon'),
    hello: L('כהן, אכלתי בטעות חלב, ולא ידעתי שאסור. הבאתי כשבה לחטאת.', 'Kohen, I ate chelev by mistake; I didn\'t know it was forbidden. I brought a ewe for a chatat.'),
    ...((): Pick<Owner, 'words' | 'wordsSay'> => { const [w, s] = VIDUI(L('חָטָאתִי, עָוִיתִי, פָּשַׁעְתִּי: אָכַלְתִּי חֵלֶב בִּשְׁגָגָה. וְחָזַרְתִּי בִּתְשׁוּבָה לְפָנֶיךָ, וְזוֹ כַּפָּרָתִי', 'I have sinned, done wrong and rebelled: I ate chelev by mistake. I have returned in teshuvah before You, and this is my atonement.')); return { words: w, wordsSay: s }; })(),
    bye: L('אני מרגיש כמו חדש. תודה רבה!', 'I feel brand new. Thank you so much!'),
  },
  {
    id: 'asham', steps: ['k-asham'], animal: 'ram', seed: 33,
    name: L('לוי', 'Levi'),
    hello: L('חבר הפקיד אצלי כסף, ונשבעתי בטעות שאין לי. כבר החזרתי לו הכל ועוד חומש. עכשיו הבאתי איל לאשם.', 'A friend left money with me, and I swore wrongly that I didn\'t have it. I have paid it all back, and a fifth more. Now I brought a ram for an asham.'),
    ...((): Pick<Owner, 'words' | 'wordsSay'> => { const [w, s] = VIDUI(L('חָטָאתִי, עָוִיתִי, פָּשַׁעְתִּי: נִשְׁבַּעְתִּי לַשֶּׁקֶר עַל פִּקָּדוֹן. וְחָזַרְתִּי בִּתְשׁוּבָה לְפָנֶיךָ, וְזוֹ כַּפָּרָתִי', 'I have sinned, done wrong and rebelled: I swore falsely about money left with me. I have returned in teshuvah before You, and this is my atonement.')); return { words: w, wordsSay: s }; })(),
    bye: L('תודה. מהיום אני נזהר בכל מילה.', 'Thank you. From now on I am careful with every word.'),
  },
  {
    id: 'shelamim', steps: ['k-shelamim'], animal: 'lamb', seed: 34,
    name: L('יהודה', 'Yehudah'),
    hello: L('שלום! נולדה לי בת, ואני כל כך שמח שהבאתי שלמים. כל המשפחה תאכל איתי בירושלים!', 'Shalom! A daughter was born to me, and I am so happy that I brought shelamim. The whole family will eat with me in Yerushalayim!'),
    words: PRAISE[0], wordsSay: PRAISE[1],
    bye: L('החזה והשוק לכם, ואנחנו הולכים לאכול בשמחה. מזל טוב לכולנו!', 'The chest and thigh are yours, and we are off to eat in joy. Mazal tov to us all!'),
  },
  {
    id: 'todah', steps: ['k-todah'], animal: 'lamb', seed: 35,
    name: L('יששכר', 'Yissachar'),
    hello: L('חזרתי בשלום ממסע ארוך במדבר! לכן הבאתי קרבן תודה, וארבעים לחמים איתו.', 'I came back safe from a long journey through the desert! So I brought a todah, and forty loaves with it.'),
    words: L('"הוֹדוּ לַה׳ כִּי טוֹב… יִזְבְּחוּ זִבְחֵי תוֹדָה וִיסַפְּרוּ מַעֲשָׂיו בְּרִנָּה"', '"Give thanks to Hashem for He is good… let them offer todah and tell His deeds in song"'),
    wordsSay: L('הוֹדוּ לַשֵּׁם כִּי טוֹב, יִזְבְּחוּ זִבְחֵי תוֹדָה וִיסַפְּרוּ מַעֲשָׂיו בְּרִנָּה', 'Give thanks to Hashem for He is good, let them offer todah and tell His deeds in song'),
    bye: L('את התודה צריך לאכול עד חצות. נזמין הרבה אורחים!', 'The todah must be eaten by midnight. We\'ll invite lots of guests!'),
  },
  {
    id: 'bechor', steps: ['k-bechor'], animal: 'lamb', seed: 36,
    name: L('זבולון', 'Zevulun'),
    hello: L('בעדר שלי נולד טלה בכור. הבכור שייך לכהן, אז הבאתי אותו אליכם. בבכור אין סמיכה.', 'A firstborn lamb was born in my flock. The bechor belongs to the Kohen, so I brought it to you. A bechor has no semichah.'),
    bye: L('בתיאבון! הבשר שלכם, הכהנים.', 'Enjoy! The meat is yours, the Kohanim\'s.'),
  },
  {
    id: 'maaser', steps: ['k-maaser'], animal: 'lamb', seed: 37,
    name: L('דן', 'Dan'),
    hello: L('העברנו את הטלאים בפתח אחד אחד, וכל עשירי סימנו בצבע אדום. זה מעשר בהמה. בו אין סמיכה.', 'We passed the lambs through a gate one by one and marked every tenth in red. This is ma\'aser behemah. It has no semichah.'),
    bye: L('את הבשר אנחנו אוכלים בירושלים. תודה!', 'We eat the meat in Yerushalayim. Thank you!'),
  },
  {
    id: 'olat-haof', steps: ['k-olat-haof'], animal: 'birds', seed: 38, look: 'yisrael-young',
    name: L('נפתלי', 'Naftali'),
    hello: L('אין לי כסף לכבש, אבל גם אני רוצה להביא עולה. הבאתי תור. בעוף אין סמיכה.', 'I don\'t have money for a lamb, but I want to bring an olah too. I brought a turtledove. A bird has no semichah.'),
    bye: L('אמרו חכמים: אחד המרבה ואחד הממעיט, ובלבד שיכוון לבו לשמים. תודה!', 'The Sages said: whether one brings much or little, what matters is that his heart is for Heaven. Thank you!'),
  },
  {
    id: 'oleh-veyored', steps: ['k-chatat-haof', 'k-olat-haof'], animal: 'birds', seed: 39, look: 'yisrael-young',
    name: L('גד', 'Gad'),
    hello: L('נכנסתי למקדש בטומאה, ולא ידעתי. אני עני, אז אני מביא קרבן עולה ויורד: שני תורים, אחד לחטאת ואחד לעולה. החטאת קודמת.', 'I came into the Mikdash while tamei, without knowing. I am poor, so I bring a korban oleh veyored: two turtledoves, one for a chatat and one for an olah. The chatat comes first.'),
    bye: L('תודה! עכשיו אני טהור לגמרי.', 'Thank you! Now I am completely tahor.'),
  },
  {
    id: 'minchah', steps: ['k-minchah'], animal: 'flour', seed: 40,
    name: L('אשר', 'Asher'),
    hello: L('הבאתי מנחה בכלי שלי: סולת, שמן ולבונה. תנו אותה בכלי שרת ותגישו אותה למזבח.', 'I brought a minchah in my own vessel: fine flour, oil and levonah. Put it into a kli sharet and bring it to the Mizbeach.'),
    bye: L('תבשלו את השאר טוב, זה שלכם. שלום!', 'Cook the rest well, it is yours. Shalom!'),
  },
  {
    id: 'nazir', steps: ['k-chatat', 'k-olah', 'k-shelamim', 'k-nazir'], animal: 'ewe', seed: 41, // (Bamidbar 6:14)
    more: [{ korban: 'k-olah', animal: 'lamb' }, { korban: 'k-shelamim', animal: 'ram' }],
    name: L('שמשון הנזיר', 'Shimshon the nazir'),
    hello: L('שלושים יום הייתי נזיר: לא שתיתי יין ולא גילחתי את שערי. היום ימי נזירותי מלאו! הבאתי כבשה לחטאת, כבש לעולה ואיל לשלמים, וסל מצות.', 'For thirty days I was a nazir: I drank no wine and did not cut my hair. Today my days are complete! I brought a ewe for a chatat, a lamb for an olah, a ram for shelamim, and a basket of matzot.'),
    bye: L('תודה! עכשיו מותר לי שוב לשתות יין.', 'Thank you! Now I may drink wine again.'),
  },
];
// the nazir's chatat: "he sinned in that he held himself back from wine" (Nazir 19a; Nedarim 10a)
{
  const n = OWNERS.find((o) => o.id === 'nazir')!;
  const [w, s] = VIDUI(L('חָטָאתִי, עָוִיתִי, פָּשַׁעְתִּי: צִעַרְתִּי אֶת עַצְמִי מִן הַיַּיִן. וְחָזַרְתִּי בִּתְשׁוּבָה לְפָנֶיךָ, וְזוֹ כַּפָּרָתִי', 'I have sinned, done wrong and rebelled: I held myself back from wine. I have returned in teshuvah before You, and this is my atonement.'));
  n.words = w;
  n.wordsSay = s;
}

export interface KorbanotKit {
  life: Experience;
  /** The Kohen Gadol walks about the Azara while the korbanot are offered (kohen-gadol-day.ts). */
  kgWander: (c: Ctx) => void;
  w: TamidWorld;
  ground: (x: number, z: number) => number;
  /** A step by id (the korban steps of more-steps.ts). */
  step: (id: string) => StepDef;
  setOwner: (h: OwnerHook | null) => void;
  /** The nazir's tenufah in the Azara, all of it together; and the burning of the eimurim after it. */
  waveNazir: (c: Ctx) => Promise<void>;
  burnEimurim: (c: Ctx) => Promise<void>;
  /** The shared lamb that the korban steps slaughter. */
  lamb: Object3D;
  spots: { ezratYisrael: Spot; nikanor: Spot };
  find: (name: string) => Object3D | null;
  /** A bowl of flour, for the man with the minchah. */
  flourBowl: () => Object3D;
  /** A dove, for the men with birds. */
  dove: () => Object3D;
}

/** Korbanot done today, kept so a scenario picked up again remembers who has gone home. */
const DONE = 'day-korbanot';
const done = new Set<string>((() => {
  try {
    return JSON.parse(localStorage.getItem(DONE) ?? '[]') as string[];
  } catch {
    return [];
  }
})());
const keep = () => localStorage.setItem(DONE, JSON.stringify([...done]));

export function korbanotDay(k: KorbanotKit): { steps: StepDef[]; reset: () => void; update: (dt: number) => void; newDay: () => void } {
  const Lo = k.w.layout;
  const xY = Lo.xYisrael;
  /** The way along Ezrat Yisrael, between the Levi'im on the Duchan and the Ma'amad behind them. */
  const aisle = xY + 5.1;
  /** The floor. Under Ezrat Yisrael are the Levi'im's chambers, whose floor `k.ground` gives there: not that one. */
  const ground = (x: number, z: number): number => {
    const y = k.ground(x, z);
    return x > xY && x < Lo.AE && y < LEVELS.ezratYisrael ? LEVELS.ezratYisrael : y;
  };
  const group = new Group();
  group.name = 'korbanot-day';
  k.life.scene.add(group);

  // ---------- the people ----------
  interface Here {
    o: Owner;
    p: Person;
    /** What he brought, beside him (and walking with him). */
    thing: Object3D | null;
    /** The legs of the animal walking with him. */
    gait: ReturnType<typeof walkCycle>;
    hit: Object3D;
    home: { x: number; z: number };
    /** On which side of him his animal walks: 1 left, -1 right. */
    side: 1 | -1;
    /** His animal is still stepping up to his side. */
    joining: boolean;
    /** His animal walks to a place of its own (where it stands for the semichah), and stays there. */
    sent: { x: number; z: number; yaw: number; there: () => void } | null;
    /** His other animals, in the order they are offered, and the friend who keeps them. */
    waiting: Animal2[];
    helper: Person | null;
    /** The nazir is on his way to the pot in the Lishkat HaNezirim. */
    toPot?: boolean;
  }
  interface Animal2 {
    korban: string;
    animal: Animal;
    thing: Object3D;
    gait: ReturnType<typeof walkCycle>;
  }
  let here: Here[] = [];
  let memuneh: { p: Person; hit: Object3D } | null = null;

  const person = (dress: 'kohen' | 'yisrael', x: number, z: number, yaw: number, seed: number, look?: Look) => {
    const p = addPerson(new Person(dress, seed, false, look));
    p.ground = ground;
    const y = ground(x, z);
    p.place(x, Number.isNaN(y) ? Lo.azaraFloor : y, z, yaw);
    k.life.scene.add(p.root);
    // easy to aim at
    const hit = hitBox(1.4, 3.8, 1.4);
    hit.position.y = 1.9;
    p.root.add(hit);
    return { p, hit };
  };

  const thingFor = (a: Animal): Object3D | null => {
    if (a === 'none') return null;
    if (a === 'birds') return k.dove();
    if (a === 'flour') return k.flourBowl();
    if (a === 'ram') return ramModel();
    const l = lambModel(); // a fresh copy each time
    if (a === 'ewe') l.scale.multiplyScalar(0.95);
    return l;
  };
  /** Carried in his hand (a bird, a bowl of flour), not led beside him. */
  const carried = (a: Animal) => a === 'birds' || a === 'flour';
  /** Put it on his palm: `Person` keeps `held` at the hand each frame. */
  const giveToHand = (p: Person, thing: Object3D) => {
    // its underside, not its middle, lies on the palm
    const under = new Box3().setFromObject(thing).min.y;
    const onPalm = new Group();
    onPalm.name = 'korban-in-hand';
    thing.position.y -= under;
    onPalm.add(thing);
    p.held = onPalm;
    p.holdUp();
    return onPalm;
  };
  /** He has handed over what he carried: his hand is empty, and goes down. */
  const emptyHand = (h: Here) => {
    if (!h.p.held) return;
    h.p.held.removeFromParent();
    h.p.held = null;
    h.thing = null;
    h.p.raiseHand(false);
  };
  /** The animal goes to where it was sent, and turns there. */
  const ownWay = (h: Here, to: NonNullable<Here['sent']>, dt: number) => {
    const o = h.thing!;
    const dx = to.x - o.position.x;
    const dz = to.z - o.position.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 3.4 * dt);
    if (d > 0.01) {
      o.position.x += (dx / d) * step;
      o.position.z += (dz / d) * step;
      const y = ground(o.position.x, o.position.z);
      if (!Number.isNaN(y)) o.position.y = y;
    }
    const want = d > 0.3 ? Math.atan2(-dz, dx) : to.yaw;
    const turn = Math.atan2(Math.sin(want - o.rotation.y), Math.cos(want - o.rotation.y));
    o.rotation.y += turn * Math.min(1, dt * 6);
    h.gait?.set(dt > 0 && d > 0.01 ? step / dt : 0);
    if (d <= 0.01 && Math.abs(turn) < 0.04) {
      o.rotation.y = to.yaw;
      to.there();
    }
  };
  /** Send his animal to stand at (x, z) facing west. */
  const sendAnimal = (h: Here, x: number, z: number): Promise<void> =>
    new Promise((there) => {
      h.sent = { x, z, yaw: Math.PI, there };
    });
  /** The animal that is slaughtered (shared by all) stands from now on exactly where his own stood. */
  const handOver = (h: Here) => {
    const shared = k.lamb;
    if (h.thing && h.thing.visible) {
      shared.position.copy(h.thing.position);
      shared.rotation.y = h.thing.rotation.y;
      shared.scale.copy(h.thing.scale); // a ram is bigger, a ewe smaller
      h.thing.visible = false;
    }
    shared.visible = true;
  };
  /** Keep the animal at his side (it walks with him), its feet on the floor it stands on. */
  const besideHim = (h: Here, dt = 0) => {
    if (!h.thing) return;
    if (h.sent) return ownWay(h, h.sent, dt);
    const r = h.p.root;
    const yaw = r.rotation.y;
    h.thing.rotation.y = yaw;
    if (carried(h.o.animal)) return;
    // a little ahead and to his left
    const ahead = 0.3;
    const side = 0.9 * h.side;
    let x = r.position.x + Math.cos(yaw) * ahead - Math.sin(yaw) * side;
    let z = r.position.z - Math.sin(yaw) * ahead - Math.cos(yaw) * side;
    if (h.joining && dt > 0) {
      // it comes from where it waited, faster than he walks
      const dx = x - h.thing.position.x;
      const dz = z - h.thing.position.z;
      const d = Math.hypot(dx, dz);
      const s = 7 * dt;
      if (d <= s) h.joining = false;
      else {
        x = h.thing.position.x + (dx / d) * s;
        z = h.thing.position.z + (dz / d) * s;
      }
    }
    const y = ground(x, z);
    // its legs step as fast as it goes (a jump to a new place isn't walking)
    const speed = dt > 0 ? Math.hypot(x - h.thing.position.x, z - h.thing.position.z) / dt : 0;
    h.gait?.set(speed > 15 ? 0 : speed);
    h.thing.position.set(x, Number.isNaN(y) ? r.position.y : y, z);
  };

  const gaitOf = (animal: Object3D) => {
    const kind = animal.name === 'ayil' && hasModel('ayil') ? 'ayil' : 'lamb';
    return hasModel(kind) ? walkCycle(kind, animal, kind === 'ayil' ? 1.5 : 1.2, { restWhenStill: true }) : null;
  };

  const placeAll = () => {
    clear();
    // in Ezrat Yisrael, looking west to the Mizbeach, to both sides of the Levi'im on the Duchan
    // (who stand from 16 amot north of the middle to 20 south of it: world/crowds.ts), not among them
    // far enough back that the animals stand clear of the Duchan's steps (they end at xY + 2.5)
    const x = xY + 4;
    const waiting = OWNERS.filter((o) => !done.has(o.id));
    waiting.forEach((o, i) => {
      const side = i % 2 === 0 ? 1 : -1;
      const z = Lo.C + side * ((side > 0 ? 25 : 21) + Math.floor(i / 2) * 4.4);
      const { p, hit } = person('yisrael', x, z, 180, o.seed, o.look);
      let thing = thingFor(o.animal);
      if (thing && carried(o.animal)) thing = giveToHand(p, thing);
      if (thing) group.add(thing);
      const legs = thing && !carried(o.animal);
      const gait = legs ? gaitOf(thing!) : null;
      const h: Here = { o, p, thing, gait, hit, home: { x, z }, side: o.more ? side : 1, joining: false, sent: null, waiting: [], helper: null };
      if (o.more) {
        // all in one row, away from the people next to him: his first animal, the next one, the friend, the last one
        h.helper = person('yisrael', x, z + side * 2.8, 180, 57, 'yisrael-young').p;
        h.waiting = o.more.map(({ korban, animal }, n) => {
          const w = thingFor(animal)!;
          w.position.set(x - 0.3, ground(x, z), z + side * (n === 0 ? 1.8 : 3.8));
          w.rotation.y = Math.PI;
          group.add(w);
          return { korban, animal, thing: w, gait: gaitOf(w) };
        });
      }
      besideHim(h);
      here.push(h);
    });
    // the memuneh: an elder Kohen standing right by the path in from the Nikanor Gate, facing it,
    // where you can't miss him (he was behind the Duchan, and players couldn't find him)
    const m = person('kohen', xY + 2.5, Lo.C - 3, 0, 99, 'kohen-elder');
    memuneh = m;
  };

  const clear = () => {
    for (const h of here) {
      h.p.remove();
      offered(h);
      h.helper?.remove();
      for (const w of h.waiting) {
        w.gait?.stop();
        w.thing.removeFromParent();
      }
    }
    k.lamb.scale.setScalar(1);
    here = [];
    memuneh?.p.remove();
    memuneh = null;
  };

  /** You were told he is at the pot already: if you come there first ("Take me there"), he is there when you arrive. */
  const beThere = (h: Here) => {
    const e = k.life.eye;
    if (Math.hypot(e.x - pot.x, e.z - pot.z) > 25) return;
    h.toPot = false;
    const { x, z } = h.p.root.position;
    const off = Math.hypot(x - nazirAt.x, z - nazirAt.z);
    if (off < 7) {
      if (off < 0.2) h.p.faceTowards(e.x, e.z);
      return; // he is there, or just about
    }
    const y = ground(nazirAt.x, nazirAt.z);
    h.p.place(nazirAt.x, Number.isNaN(y) ? Lo.azaraFloor : y, nazirAt.z, 0);
    void walk(h.p, [[nazirAt.x, nazirAt.z]]).then(() => h.p.faceTowards(k.life.eye.x, k.life.eye.z)); // no longer on the way, and turned to you
  };

  const follow = (dt: number) => {
    for (const h of here) {
      besideHim(h, dt);
      if (h.toPot) beThere(h);
    }
  };

  /** Walk him along these points, one after the other; false if he was sent another way meanwhile. */
  const trips = new WeakMap<Person, number>();
  const newTrip = (p: Person) => {
    const trip = (trips.get(p) ?? 0) + 1;
    trips.set(p, trip);
    return trip;
  };
  const walk = async (p: Person, pts: [number, number][], speed = 5, trip = newTrip(p)): Promise<boolean> => {
    p.speed = speed;
    for (const [x, z] of pts) {
      await p.walkTo(x, z);
      if (trips.get(p) !== trip) return false;
    }
    return true;
  };

  /** Walk him to (x, z) as the player could go there: round the Mizbeach and through the gates (way.ts). `via`: if no way is found. */
  const travel = async (p: Person, to: [number, number], speed: number, via: [number, number][] = []): Promise<boolean> => {
    const trip = newTrip(p);
    const way = await findWay(k.life.physics, p.root.position, { x: to[0], z: to[1] });
    if (trips.get(p) !== trip) return false;
    return walk(p, way ? way.map(({ x, z }): [number, number] => [x, z]) : [...via, to], speed, trip);
  };

  /** His animal was offered (or taken away): it is with him no more. */
  const offered = (h: Here) => {
    h.gait?.stop();
    h.gait = null;
    h.thing?.removeFromParent();
    h.thing = null;
    h.sent = null;
  };
  /** Back to his place in Ezrat Yisrael, where his friend keeps the other animals. */
  const goHome = async (h: Here): Promise<boolean> => {
    const ok = await travel(h.p, [h.home.x, h.home.z], 6, [[xY - 4, h.p.root.position.z], [xY - 4, h.home.z]]);
    if (ok) h.p.face(180);
    return ok;
  };
  /** The animal for this korban, if it is waiting with his friend: he goes to fetch it. False if he was sent another way. */
  const fetch = async (h: Here, korban: string): Promise<boolean> => {
    const i = h.waiting.findIndex((w) => w.korban === korban);
    if (i < 0) return true;
    if (!(await goHome(h))) return false;
    offered(h);
    const [w] = h.waiting.splice(i, 1);
    h.thing = w.thing;
    h.gait = w.gait;
    h.joining = true;
    await new Promise((r) => window.setTimeout(r, 500)); // it steps up beside him
    return here.includes(h);
  };

  /** Which animal is offered for this korban of his (the nazir has one for each). */
  const broughtFor = (o: Owner, korban: string) => ((o.more?.find((m) => m.korban === korban)?.animal ?? o.animal) === 'ram' ? 'ram' : 'lamb');

  const hookFor = (h: Here, korban: string): OwnerHook => {
  /** Birds, a minchah, a bechor and ma'aser have no semichah (Menachot 9:7). */
  const leans = (id: string) => !!h.o.words && id !== 'k-bechor' && id !== 'k-maaser';
  return {
    animal: broughtFor(h.o, korban),
    comeTo: async (at) => {
      // the shared lamb stands in for his own only when its shechita comes: until then you see his own walk
      k.lamb.visible = false;
      if (!(await fetch(h, korban))) return;
      if (!(await travel(h.p, [at.x + 1.6, at.z], 5, [[xY - 4, h.p.root.position.z], [xY - 4, at.z + 1.4], [at.x + 1.6, at.z + 1.4]]))) return; // this korban was skipped
      h.p.face(180);
      if (h.thing) await sendAnimal(h, at.x, at.z);
      if (!leans(korban)) handOver(h);
    },
    semichah: async (c) => {
      // birds, a minchah, a bechor and ma'aser have no semichah (Menachot 9:7)
      if (!leans(korban) || !h.o.words) return handOver(h);
      // which words: his own on his main korban; on a nazir's olah the olah's, on shelamim praise
      const [text, say] =
        korban === 'k-shelamim' && h.o.id !== 'shelamim' ? NAZIR_PRAISE
        : korban === 'k-olah' && h.o.id !== 'olah' ? NAZIR_OLAH_VIDUI
        : [h.o.words, h.o.wordsSay ?? h.o.words];
      // in front of you, so you see it: the animal facing west, and he to the east of it, facing
      // west too, his hands on its head between the horns (Yoma 36a; Rambam 3:14)
      const eye = k.life.eye;
      const fwd = k.life.tools.hands.getWorldDirection(new Vector3()).negate().setY(0).normalize();
      const ax = eye.x + fwd.x * 5;
      const az = eye.z + fwd.z * 5;
      // (only where it can walk to over the floor: not up on the Mizbeach)
      const from = h.thing?.position ?? k.lamb.position;
      const level = [0.25, 0.5, 0.75, 1].every((t) => Math.abs(ground(from.x + (ax - from.x) * t, from.z + (az - from.z) * t) - from.y) < 0.4);
      const [sx, sz] = level && Math.hypot(ax - from.x, az - from.z) < 9 ? [ax, az] : [from.x, from.z];
      if (h.thing?.visible) {
        const coming = sendAnimal(h, sx, sz);
        void walk(h.p, [[sx + 2.6, sz + 1.3]], 3.4);
        let stands = false;
        void coming.then(() => (stands = true));
        await c.until(() => stands);
      }
      handOver(h);
      k.lamb.rotation.y = Math.PI;
      const crown = crownOf(k.lamb);
      const kind = broughtFor(h.o, korban) === 'ram' ? 'ayil' : 'lamb';
      const stand = semichahStand(crown, kind);
      // round behind it, not through it
      await walk(h.p, [[stand.x + 0.8, k.lamb.position.z + 1.3], [stand.x + 0.8, stand.z], [stand.x, stand.z]], 3);
      leanOn(h.p, crown, kind);
      c.sub({ hint: L('הבעלים סומך את ידיו על ראש הבהמה. הקשיבו למה שהוא אומר…', 'The owner leans his hands on the animal\'s head. Listen to what he says…') });
      c.say(L('🙌 הבעלים סומך את שתי ידיו בכל כוחו על ראש הבהמה', '🙌 The owner leans both hands with all his strength on the animal\'s head'), 'note');
      await c.talk({ who: h.o.name, by: h.p, icon: '🙌', text, say });
      h.p.semichah(false);
      await walk(h.p, [[stand.x + 0.8, stand.z], [stand.x + 0.8, stand.z + 1.5]], 3);
      if (h.waiting.length) {
        offered(h);
        void goHome(h); // for the next one, while you go on with this one
      }
      c.say(L('🔪 "תכף לסמיכה שחיטה": מיד אחרי הסמיכה שוחטים', '🔪 "Right after semichah, shechita": the animal is slaughtered at once'), 'note');
    },
    wavesLater: h.o.id === 'nazir',
    comeToWave: async (at) => {
      // from the Lishkat HaNezirim he comes back in through Sha'ar Nikanor
      const p = h.p.root.position;
      const far = p.x > Lo.AE;
      await travel(h.p, [at.x, at.z], far ? 8 : 5, far ? [[pot.x, Lo.C], [Lo.AE + 8, Lo.C], [aisle, Lo.C], [aisle, Lo.C - 18], [xY - 4, Lo.C - 18]] : []);
      h.p.face(at.yaw ?? 180);
    },
    wave: (c, load) => tenufah(k.life, c, h.p, load),
  };
  };

  /** The nazir is on his way to the Lishkat HaNezirim; ends when he is there. */
  let nazirThere: Promise<void> = Promise.resolve();

  /** He thanks you and goes home through Sha'ar Nikanor. */
  const leave = async (h: Here, c: Ctx) => {
    h.p.semichah(false);
    // (the nazir said it after his tenufah)
    if (h.o.id !== 'nazir') await c.talk({ who: h.o.name, by: h.p, icon: '😊', text: h.o.bye }).catch(() => {});
    here = here.filter((x) => x !== h);
    offered(h);
    const p = h.p;
    void travel(p, [Lo.AE + 9, Lo.C], 4, [[xY - 4, p.root.position.z], [aisle, p.root.position.z], [aisle, Lo.C]]).then(() => p.remove());
  };

  const hub: StepDef = {
    id: 'lm-korbanot',
    title: L('הקרבנות של היום', 'The day\'s korbanot'),
    about: L(
      'כל היום אנשים עולים לעזרה עם קרבנות: נדבות ונדרים, חטאות ואשמות, תודות ושלמים. הם מחכים בעזרת ישראל. דברו איתם: כל אחד מספר מה הביא ולמה, ואתם מקריבים איתו. בעלי הקרבן סומכים את ידיהם על ראש הבהמה ומתוודים. כשתסיימו, לכו אל הממונה, והוא ישלח אתכם לסדר בין הערביים.',
      'All day long people come into the Azara with korbanot: gifts and vows, chataot and ashamot, todot and shelamim. They wait in Ezrat Yisrael. Talk to them: each tells you what he brought and why, and you offer it with him. The owners lean their hands on the animal\'s head and confess. When you are done, go to the memuneh, and he will send you to Seder Bein HaArbayim.',
    ),
    source: L('ויקרא א, ב; מנחות ט, ח', 'Vayikra 1:2; Menachot 9:8'),
    serve: async (c) => {
      placeAll();
      k.kgWander(c);
      c.onEnd(() => {
        clear();
        k.setOwner(null);
      });
      const said = new Set<string>();
      let chosen: Here | 'memuneh' | null = null;
      const its: [Object3D, Interactable][] = [];
      const register = () => {
        for (const [o, it] of its.splice(0)) k.life.interactions.unregister(o, it);
        for (const h of here) {
          its.push([h.hit, k.life.interactions.register({ object: h.hit, label: L(`לדבר עם ${h.o.name.he}`, `Talk to ${h.o.name.en}`), range: 7, enabled: () => !chosen && !k.life.tools.held, use: () => (chosen = h) })]);
        }
        if (memuneh) its.push([memuneh.hit, k.life.interactions.register({ object: memuneh.hit, label: L('לדבר עם הממונה', 'Talk to the memuneh'), range: 7, enabled: () => !chosen, use: () => (chosen = 'memuneh') })]);
      };
      c.onEnd(() => {
        for (const [o, it] of its.splice(0)) k.life.interactions.unregister(o, it);
      });
      /** Where to go: beside the nearest of those waiting. */
      const nearest = (): Spot => {
        const e = k.life.eye;
        const h = here.reduce((a, b) => (Math.hypot(a.home.x - e.x, a.home.z - e.z) <= Math.hypot(b.home.x - e.x, b.home.z - e.z) ? a : b));
        return { x: h.home.x + 1.8, z: h.home.z, y: NaN };
      };
      for (;;) {
        register();
        chosen = null;
        c.sub({
          hint: here.length
            ? L('אנשים מחכים עם הקרבנות שלהם בעזרת ישראל. הביטו במישהו ולחצו E כדי לדבר איתו. כשתסיימו, דברו עם הממונה (הכהן הזקן ליד השביל משער ניקנור)', 'People are waiting with their korbanot in Ezrat Yisrael. Look at one and press E to talk to him. When you are done, talk to the memuneh (the elder Kohen by the path from the Nikanor Gate)')
            : L('כל הקרבנות של היום הוקרבו! לכו אל הממונה', 'All of today\'s korbanot are offered! Go to the memuneh'),
          where: here.length ? nearest() : { x: xY + 4.5, z: Lo.C - 3, y: NaN },
          target: undefined,
        });
        await c.until(() => !!chosen);
        const ch = chosen as Here | 'memuneh' | null;
        if (ch === 'memuneh') {
          const left = here.length;
          // a recording can't say a number that changes, so aloud it is left out
          const waiting = left === 1
            ? L('עוד אדם אחד מחכה עם קרבן. ללכת כבר לתמיד של בין הערביים? כהנים אחרים יקריבו את שלו.', 'One more person is waiting with a korban. Go on to the Tamid of Bein HaArbayim? Other Kohanim will offer it.')
            : left
              ? L('עוד אנשים מחכים עם קרבנות. ללכת כבר לתמיד של בין הערביים? כהנים אחרים יקריבו את שלהם.', 'More people are waiting with korbanot. Go on to the Tamid of Bein HaArbayim? Other Kohanim will offer theirs.')
              : undefined;
          const a = await c.ask(
            { who: L('הממונה', 'The memuneh'), by: memuneh?.p, icon: '🧔', say: waiting, text: left > 1 ? L(`עוד ${left} אנשים מחכים עם קרבנות. ללכת כבר לתמיד של בין הערביים? כהנים אחרים יקריבו את שלהם.`, `${left} more people are waiting with korbanot. Go on to the Tamid of Bein HaArbayim? Other Kohanim will offer theirs.`) : waiting ?? L('יפה מאוד! כל הקרבנות הוקרבו. הגיע הזמן לתמיד של בין הערביים.', 'Very good! All the korbanot are offered. It is time for the Tamid of Bein HaArbayim.') },
            [
              { id: 'go', label: L('לסדר בין הערביים', 'To Seder Bein HaArbayim') },
              { id: 'stay', label: L('עוד לא', 'Not yet') },
            ],
          );
          if (a === 'go') break;
          continue;
        }
        if (!ch) continue;
        const h = ch;
        h.p.faceTowards(k.life.eye.x, k.life.eye.z);
        const first = !said.has(h.o.id);
        said.add(h.o.id);
        const a = await c.ask({ who: h.o.name, by: h.p, icon: '🙂', text: first ? h.o.hello : L('נו, נקריב?', 'Well, shall we offer it?') }, [
          { id: 'yes', label: L('בואו נקריב!', "Let's offer it!") },
          { id: 'later', label: L('אחר כך', 'Later') },
        ]);
        if (a !== 'yes') continue;
        emptyHand(h); // the Kohen takes the bird or the flour from him
        for (const id of h.o.steps) {
          const s = k.step(id);
          if (id === 'k-nazir') {
            // he goes ahead to the Lishkat HaNezirim, to shave
            offered(h);
            h.toPot = true;
            const friend = h.helper;
            h.helper = null;
            // his friend has nothing left to keep, and goes home
            if (friend) void travel(friend, [Lo.AE + 9, Lo.C], 4, [[aisle, friend.root.position.z], [aisle, Lo.C]]).then(() => friend.remove());
            // (in through its own door, in its north wall)
            nazirThere = travel(h.p, [nazirAt.x, nazirAt.z], 6, [[xY - 4, h.p.root.position.z], [aisle, h.p.root.position.z], [aisle, Lo.C], [Lo.AE + 8, Lo.C], [pot.x, Lo.C]]).then((ok) => {
              if (ok) h.p.faceTowards(pot.x, pot.z);
            });
          }
          c.part(s);
          k.setOwner(hookFor(h, id));
          try {
            await s.serve!(c);
          } catch (e) {
            // "Skip" skips this korban, not the whole day
            if (!(e instanceof Skip)) throw e;
            s.result?.();
            k.lamb.visible = false;
            if (h.waiting.length) offered(h);
          }
          k.setOwner(null);
          k.lamb.scale.setScalar(1);
          c.drop();
        }
        c.part(null);
        done.add(h.o.id);
        keep();
        await leave(h, c);
      }
    },
  };

  // ---------- the nazir's last part ----------
  const nz = k.find('item:lishkat-hanezirim');
  const nzBox = nz ? new Box3().setFromObject(nz) : null;
  const pot = nzBox ? nzBox.getCenter(new Vector3()) : new Vector3(Lo.AE + 60, Lo.azaraFloor, Lo.C + 50);
  /** Where the nazir stands: north of the pot, clear of those who cook there (world/lishkot.ts). */
  const nazirAt = { x: pot.x - 1, z: pot.z - 5 };
  const nazirStep: StepDef = {
    id: 'k-nazir',
    title: L('גילוח הנזיר', 'The nazir shaves his hair'),
    about: L(
      'אחרי שלושת הקרבנות הנזיר מגלח את ראשו בלשכת הנזירים, בפינה הדרומית-מזרחית של עזרת הנשים, ומשליך את השיער לאש שמתחת לדוד שבו מתבשלים השלמים. אחר כך הכהן נותן על כפיו את הזרוע המבושלת, חלה אחת ורקיק אחד, ומניף אותם. מעכשיו הנזיר מותר ביין.',
      'After the three korbanot the nazir shaves his head in the Lishkat HaNezirim, in the south-east corner of Ezrat Nashim, and throws the hair into the fire under the pot where his shelamim cook. Then the Kohen puts the cooked shoulder, one loaf and one wafer on his palms and waves them. From now on the nazir may drink wine.',
    ),
    source: L('נזיר ו, ח–ט; במדבר ו, יח–כ; רמב"ם מעשה הקרבנות ט, ט', 'Nazir 6:8–9; Bamidbar 6:18–20; Rambam, Ma\'aseh HaKorbanot 9:9'),
    serve: async (c) => {
      const at: Spot = { x: nazirAt.x - 4, z: nazirAt.z, y: NaN, yaw: -90 };
      const s = c.spot(pot.x, nzBox?.min.y ?? Lo.azaraFloor, pot.z, [3, 3, 3]);
      await c.press(s, L('לקחת את הזרוע המבושלת', 'Take the cooked shoulder'), L('צאו דרך שער ניקנור אל לשכת הנזירים, בפינה הדרומית-מזרחית של עזרת הנשים. הנזיר כבר שם, מגלח את שערו', 'Go out through the Nikanor Gate to the Lishkat HaNezirim, in the south-east corner of Ezrat Nashim. The nazir is already there, shaving his hair'), { where: at, range: 9 });
      c.chime(0.2, 'take');
      c.say(L('✂️ השיער נשרף תחת הדוד. לקחתם את הזרוע המבושלת, חלה אחת ורקיק אחד', '✂️ The hair burns under the pot. You took the cooked shoulder, one loaf and one wafer'), 'note');
      c.carry(cookedShoulderModel(), { position: new Vector3(0, -0.5, -0.95) });
      // one tenufah of everything together, after the cooking (Rambam, Ma'aseh HaKorbanot 9:9), "before
      // Hashem" in the Azara: the eimurim never leave it. Then they go on the fire
      let there = false;
      void nazirThere.then(() => (there = true));
      await c.until(() => there);
      await k.waveNazir(c);
      const me = here.find((h) => h.o.id === 'nazir');
      if (me) await c.talk({ who: me.o.name, by: me.p, icon: '😊', text: me.o.bye });
      await k.burnEimurim(c);
      c.say(L('🎉 הזרוע, החזה והשוק לכהן, והאימורים עלו על המזבח', '🎉 The shoulder, the chest and the thigh go to the Kohen, and the eimurim went up on the Mizbeach'), 'done');
      await c.sleep(1800);
    },
  };

  return {
    steps: [hub, nazirStep],
    reset: clear,
    update: follow,
    /** A new day: new people with new korbanot. */
    newDay: () => {
      done.clear();
      keep();
    },
  };
}
