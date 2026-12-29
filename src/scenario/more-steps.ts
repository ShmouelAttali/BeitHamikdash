import { TRUMPET_LEAD } from '../engine/audio/music';
import { Box3, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { EYE_HEIGHT } from '../engine/controls';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import { MIZBEACH as M, VESSELS } from '../world/measurements';
import { bloodMark, kerenSide, liquid, placeMark, type Side } from './blood';
import { throwOnFire } from './throw';
import { korbanotDay, type OwnerHook } from './korbanot-day';
import { doveModel } from '../world/dove';
import { BirdInHands, WallBlood, type View } from './melikah';
import { bundleModel, cookedShoulderModel, cropModel, cupModel, eimurimModel, mizrakModel, tableMeatModel, tenufahModel, todahFourModel } from './models';
import type { Shechita } from './shechita';
import { modelBox } from '../world/models';
import type { KohenGadolDay } from './kohen-gadol-day';
import type { Ctx, Spot, StepDef } from './runner';
import type { TamidWorld } from './tamid';
import { bowDown, leviimPlay } from '../world/crowds';
import { sprinkleSalt } from './salt';
import type { Flayers } from './flayers';
import { carryJug, type HeldJug } from './wine';
import type { Helpers } from './helpers';
import type { Sources } from './sources';
import { addPerson, Person } from '../world/people';
import { yomKippur } from './yom-kippur';
import { avtinas } from './avtinas';
import { pesach } from './pesach';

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
const flyDrops = (life: Experience, from: Vector3, to: Vector3, o: { color: number; count?: number; arc?: number; spread?: number; ms?: number; stream?: boolean; onLand?: () => void }) =>
  liquid(life, from, to, { onLand: o.onLand, color: o.color, ms: o.ms, arc: o.arc, width: o.stream ? 0.06 : 0.045, hold: o.stream ? o.ms ?? 500 : 0, drops: Math.round((o.count ?? 20) / 3) });

/**
 * Haazinu, sung at the Shabbat Musaf in six parts, one part each Shabbat: HaZiV LaKh
 * (Rosh Hashanah 31a; Rambam Temidin uMusafin 6:9). The first words of each part (Devarim 32:1, 7, 13, 19, 29, 40).
 */
const HAAZINU: { he: [string, string]; en: [string, string] }[] = [
  { he: ['ה', 'הַאֲזִינוּ הַשָּׁמַיִם וַאֲדַבֵּרָה, וְתִשְׁמַע הָאָרֶץ אִמְרֵי פִי'], en: ['Heh', 'Listen, O heavens, and I will speak; hear, O earth, the words of my mouth'] },
  { he: ['ז', 'זְכֹר יְמוֹת עוֹלָם, בִּינוּ שְׁנוֹת דֹּר וָדֹר'], en: ['Zayin', 'Remember the days of old, consider the years of generation after generation'] },
  { he: ['י', 'יַרְכִּבֵהוּ עַל בָּמֳתֵי אָרֶץ, וַיֹּאכַל תְּנוּבֹת שָׂדָי'], en: ['Yod', 'He made him ride on the heights of the land, and he ate the produce of the field'] },
  { he: ['ו', 'וַיַּרְא ה׳ וַיִּנְאָץ, מִכַּעַס בָּנָיו וּבְנֹתָיו'], en: ['Vav', 'Hashem saw and was angered, by the provoking of His sons and daughters'] },
  { he: ['ל', 'לוּ חָכְמוּ יַשְׂכִּילוּ זֹאת, יָבִינוּ לְאַחֲרִיתָם'], en: ['Lamed', 'If they were wise they would understand this, they would see their end'] },
  { he: ['ך', 'כִּי אֶשָּׂא אֶל שָׁמַיִם יָדִי, וְאָמַרְתִּי חַי אָנֹכִי לְעֹלָם'], en: ['Final Khaf', 'For I lift My hand to the heavens and say: As I live forever'] },
];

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
  spots: Record<'ring' | 'neStand' | 'swStand' | 'byFire' | 'keveshHead' | 'partsTable' | 'keveshParts' | 'hazahavSpot' | 'menorahSpot' | 'ezratYisrael' | 'duchan' | 'ulamTop' | 'between' | 'deshenSpot' | 'nikanor', Spot>;
  /** Put the world back as it is before dawn (for a new day). */
  resetMorning: () => void;
  lamb: Object3D;
  /** Which animal the shared one is now: a lamb, or a ram. */
  setAnimal: (kind: 'lamb' | 'ram') => void;
  /** Put the lamb at a spot; at the rings it lies bound in one, unless `standing`. */
  placeLamb: (s: Spot, yaw?: number, standing?: boolean) => void;
  /** The shechita as it is seen (shechita.ts), and that of the shared lamb. */
  shechita: Shechita;
  slaughterLamb: (c: Ctx) => Promise<void>;
  /** After the blood: the animal is cut up, and what is on the marble tables is seen (the olah's parts if not said). */
  cutUp: (c: Ctx, onTable?: Object3D[], o?: { wait?: boolean; unseen?: boolean }) => Promise<void>;
  /** Those who flay it (flayers.ts). */
  flayers: Flayers;
  /** From now on they also carry the parts to the kevesh and salt them there (when you yourself won't). */
  partsToKevesh: (on: boolean) => void;
  /** Someone who is with you already is the segan who brings the wine (Yom Kippur), or null: one comes for it. */
  seganIs: (f: (() => { p: Person; back: () => void } | null) | null) => void;
  /** Which of the two Tamid rings the lamb goes to: the morning's (west) or the afternoon's (east). */
  setRingSide: (side: 'west' | 'east') => void;
  /** The Kohen Gadol on a weekday and on Shabbat (kohen-gadol-day.ts). */
  kg: KohenGadolDay;
  /** Toward evening he offers only the other half of his chavitin. */
  setKgEvening: (on: boolean) => void;
  tableParts: Object3D;
  blood: { neCorner: Vector3; swCorner: Vector3; neMarks: Mark[]; swMarks: Mark[]; pool: Mark };
  tendLamps: (c: Ctx, from: number, upTo: number) => Promise<void>;
  trumpets: () => void;
  sound: (name: string, v?: number) => void;
  /** Bring a lamb from Lishkat HaTla'im to the rings (with a torch before dawn). */
  bringLamb: (c: Ctx, torch: boolean) => Promise<void>;
  /** Pour the wine held in `jug` into the silver cup at the south-west corner. */
  nesech: (c: Ctx, jug: HeldJug) => Promise<void>;
  helpers: Helpers;
  src: Sources;
  gazit: Spot;
  /** The second ma'arachah (for the ketoret coals, and the levonah on Shabbat), and where to stand by it. */
  second: Vector3;
  secondSpot: Spot;
  /** Open the great gate of the Heichal (it is shut at night). */
  openHeichal: () => void;
  /** Let the Kohen Gadol into the Kodesh HaKodashim (Yom Kippur), or not. */
  allowKodesh: (on: boolean) => void;
  /** Let a Yisrael into the Azara (on erev Pesach, to slaughter the Pesach), or not. */
  allowAzara: (on: boolean) => void;
}

/** A map point as a Spot on the floor. */
function w2s(p: { x: number; z: number; yaw: number } | undefined, Lo: TamidWorld['layout']): Spot {
  if (!p) return { x: (Lo.mokedX[0] + Lo.mokedX[1]) / 2, z: Lo.ZN - 8, y: Lo.azaraFloor };
  return { x: p.x, z: p.z, y: NaN, yaw: p.yaw };
}

export function moreSteps(k: MoreKit): { steps: StepDef[]; reset: () => void; update: (dt: number) => void } {
  /** The person who brought the korban being offered now (korbanot-day.ts), if any. */
  let owner: OwnerHook | null = null;
  const { life, L, S, wp, find, props, mizbeach, fire, topY, y0, cx, cz, spots: P, lamb } = k;
  const Lo = k.w.layout;
  /** A step by id: the morning's, or one built here already. */
  const built: StepDef[] = [];
  const step = (id: string) => (k.steps.find((s) => s.id === id) ?? built.find((s) => s.id === id))!;

  // ---------- props ----------
  /** A pile of the Lechem HaPanim: each loaf a thick sheet with its two ends folded up (Rambam, Temidin uMusafin 5:9); `plain`: other bread, as flat slabs. */
  const loafMat = new MeshStandardMaterial({ color: 0xc89a5c, roughness: 0.85 });
  const loaves = (n = 6, plain = false) => {
    const g = new Group();
    for (let i = 0; i < n; i++) {
      const m = plain ? null : modelBox('lechem', 0.36, 0.126, 0.43);
      const b = m ?? new Mesh(new BoxGeometry(0.55, 0.09, 0.32), loafMat);
      if (m) m.rotation.y = i % 2 ? -Math.PI / 2 : Math.PI / 2;
      b.position.y = m ? i * 0.13 - 0.02 : i * 0.1;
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

  // The Shulchan's bread (Menachot 11:7): baked on Friday in the bakers' chamber of Beit HaMoked
  // (Middot 1:6), put on the marble table in the Ulam on its way in, and on the gold one on its way out.
  const shulchan = find('item:shulchan');
  const sh = shulchan ? wp(shulchan) : new Vector3(P.hazahavSpot.x - 6, Lo.heichalFloor, Lo.C - 5);
  const shulchanSouth = S(sh.x - 0.6, sh.z + 3.2, 0, Lo.heichalFloor);
  /** Both rows, six loaves each, as carried. */
  const twoRows = (carried = false) => {
    const g = new Group();
    if (carried) g.scale.setScalar(0.55);
    const b = loaves();
    b.position.x = 0.65;
    g.add(loaves(), b);
    return g;
  };
  // the two tables "inside the Ulam, at the entrance of the house" (vessels.ts): marble on the north, gold on the south
  const ulamTables = find('item:ulam-tables');
  const tx = Lo.hallEast + 6 + 2.5;
  const tTop = ulamTables ? new Box3().setFromObject(ulamTables).max.y : Lo.heichalFloor + 1.5;
  const marble = { x: tx, y: tTop, z: Lo.C - 8 };
  const gold = { x: tx, y: tTop, z: Lo.C + 8 };
  const marbleSpot = S(tx + 2.6, marble.z, 90, Lo.heichalFloor);
  const goldSpot = S(tx + 2.6, gold.z, 90, Lo.heichalFloor);
  const onTable = (t: { x: number; y: number; z: number }, o: Object3D, dz = 0) => {
    o.position.set(t.x, t.y + 0.02, t.z + dz);
    o.rotation.y = Math.PI / 2;
    o.visible = false;
    props.add(o);
    return o;
  };
  const newBread = onTable(marble, twoRows(), -0.3);
  const oldBread = onTable(gold, twoRows(), -0.5);
  const levonah = new Group();
  {
    const b2 = bowl(0xf2ecd8);
    b2.position.z = 0.4;
    levonah.add(bowl(0xf2ecd8), b2);
    levonah.position.set(gold.x, gold.y + 0.07, gold.z + 0.6);
    levonah.visible = false;
    props.add(levonah);
  }
  // the bakers' chamber: the new rows wait on its table (lishkot.ts puts a table east of the oven)
  const bakeryRoom = find('item:moked-lechem');
  const bk = bakeryRoom ? new Box3().setFromObject(bakeryRoom).getCenter(new Vector3()) : new Vector3(Lo.mokedX[1] - 8, y0, Lo.ZN - 6);
  const bakeryFloor = bakeryRoom ? new Box3().setFromObject(bakeryRoom).min.y : y0;
  const bakery = twoRows();
  bakery.position.set(bk.x + 2, bakeryFloor + 1.15, bk.z - 0.3);
  bakery.rotation.y = Math.PI / 2;
  bakery.visible = false;
  props.add(bakery);
  const bakerySpot = S(bk.x + 2, bk.z - 2.6, 180, bakeryFloor);

  // The two mishmarot: the incoming stands on the north of the Azara, the outgoing on the south (Sukkah 5:8).
  let mish: Person[] = [];
  const mishmarot = (on: boolean) => {
    if (!on) {
      mish.forEach((p) => p.remove());
      mish = [];
      return;
    }
    if (mish.length) return;
    for (let i = 0; i < 16; i++) {
      const north = i < 8;
      // east of the Ulam steps; the outgoing south of the Kiyor
      const x = P.between.x - 2 + (i % 4) * 2.6;
      const z = north ? Lo.C - 15 - Math.floor((i % 8) / 4) * 2.4 : Lo.C + 18.5 + Math.floor((i % 8) / 4) * 2.4;
      mish.push(k.helpers.kohen(x, z, north ? -90 : 90, 120 + i, true));
    }
  };

  // a minchah of fine flour, oil and levonah, waiting on a stand by the south-west corner (Menachot 5:5–6)
  const minchah = bowl(0xf4efe2);
  minchah.scale.setScalar(1.8);
  const minchahAt = S(P.swStand.x - 1.5, P.swStand.z + 1.5, 45, y0);
  minchah.position.set(minchahAt.x, minchahAt.y + 1.2, minchahAt.z);
  minchah.visible = false;
  props.add(minchah);

  // the four karnot, for a chatat (Zevachim 5:3)
  const kx = (M.base - 4) / 2 - M.keren.size / 2;
  const kerenMark = 0.55;
  const sovevY = topY - M.topHeight;
  const karnot = [
    { id: 'se', he: 'דרומית-מזרחית', en: 'south-east', x: 1, z: 1 },
    { id: 'ne', he: 'מזרחית-צפונית', en: 'north-east', x: 1, z: -1 },
    { id: 'nw', he: 'צפונית-מערבית', en: 'north-west', x: -1, z: -1 },
    { id: 'sw', he: 'מערבית-דרומית', en: 'south-west', x: -1, z: 1 },
  ].map((h) => {
    const at = new Vector3(cx + h.x * kx, topY + 0.45, cz + h.z * kx);
    const mark = bloodMark(at, new Vector3(h.x, 0, 0), kerenMark) as Mark;
    props.add(mark);
    // on the sovev, at its corner: the Kohen goes up to the sovev and round it, keren by keren (Zevachim 5:3)
    const onSovev = (M.base - 4) / 2 + 0.5;
    const stand: Spot = { ...S(cx + h.x * onSovev, cz + h.z * onSovev, undefined, sovevY), exact: true };
    /** The side facing whoever gives the blood (from where he should stand, when the step was skipped); the mark moves there. */
    const side = (from: Vector3 = new Vector3(stand.x, topY, stand.z)): Side => {
      const s = kerenSide(at, M.keren.size / 2, from, kerenMark);
      placeMark(mark, s);
      return s;
    };
    return { ...h, at, mark, stand, side };
  });

  // the forty loaves of a todah: four kinds, ten of each (Menachot 7:1)
  const todahBread = new Group();
  for (let i = 0; i < 4; i++) {
    const r = loaves(3, true);
    r.position.x = i * 0.65;
    todahBread.add(r);
  }
  todahBread.visible = false;
  props.add(todahBread);
  // the rest of an inner chatat's blood goes on the western yesod (Zevachim 5:1)
  const westPool = bloodMark(new Vector3(cx - k.hs - 0.45, y0 + M.yesodHeight + 0.01, cz), new Vector3(0, 1, 0), 1.1) as Mark;
  props.add(westPool);
  // A bird's blood on the wall. An olah's: above the red line at the south-east corner, by one who stands on the
  // sovev (Zevachim 6:5). A chatat's: below it at the south-west corner, on the west side, where all the wall has
  // the yesod under it, for the rest drains there; and clear of the Tamid's blood on that corner (Zevachim 6:4, 64b).
  const olahWall = cz + k.hs - 1; // the top tier is an amah in from the wall below
  const olahBlood = new WallBlood(new Vector3(0, 0, 1), {
    drain: [new Vector3(cx + k.hs - 2.2, topY - 0.45, olahWall), new Vector3(cx + k.hs - 1.75, topY - 0.5, olahWall)],
    long: 1.5,
  });
  const olahStand = S(cx + k.hs - 2, olahWall + 0.6, 0, sovevY);
  const olahView: View = { eye: new Vector3(cx + k.hs - 2, topY + 0.35, olahWall + 1.7), look: new Vector3(cx + k.hs - 2, topY - 0.8, olahWall) };
  const yesodTop = y0 + M.yesodHeight;
  const chatatZ = cz + k.hs - 3.4;
  const chatatWall = cx - k.hs;
  const chatatBlood = new WallBlood(new Vector3(-1, 0, 0), {
    splash: new Vector3(chatatWall, yesodTop + 1.75, chatatZ - 0.35),
    drain: [new Vector3(chatatWall, yesodTop + 1.05, chatatZ + 0.2)],
    long: 1.05,
    pool: new Vector3(chatatWall - 0.42, yesodTop + 0.01, chatatZ + 0.2),
  });
  const chatatStand = S(cx - M.base / 2 - 1.4, chatatZ, -90, y0);
  const chatatView: View = { eye: new Vector3(chatatWall - 2.1, yesodTop + 2.3, chatatZ), look: new Vector3(chatatWall, yesodTop + 1.05, chatatZ) };
  /** For the mitzui: near enough for the hands to reach the wall. */
  const chatatNear: View = { eye: new Vector3(chatatWall - 1.25, yesodTop + 1.75, chatatZ), look: new Vector3(chatatWall, yesodTop + 0.8, chatatZ) };
  const olahNear: View = { eye: new Vector3(cx + k.hs - 2, topY + 0.25, olahWall + 1.25), look: new Vector3(cx + k.hs - 2, topY - 0.7, olahWall) };
  props.add(olahBlood.group, chatatBlood.group);
  // the golden Mizbeach and the Parochet, for an inner chatat
  const hazahav = find('item:mizbeach-hazahav');
  // where it stands, and its height from the measurements (a box round the item would also hold the hit box a step puts on it)
  const hzM = VESSELS.mizbeachHaZahav;
  const hzTop = hazahav ? wp(hazahav) : new Vector3(P.hazahavSpot.x - 2, Lo.heichalFloor, P.hazahavSpot.z);
  hzTop.y += hzM.height + hzM.keren.height;
  const innerKarnot = [
    { he: 'צפונית-מזרחית', en: 'north-east', x: 1, z: -1 },
    { he: 'צפונית-מערבית', en: 'north-west', x: -1, z: -1 },
    { he: 'מערבית-דרומית', en: 'south-west', x: -1, z: 1 },
    { he: 'דרומית-מזרחית', en: 'south-east', x: 1, z: 1 },
  ].map((h) => {
    const kr = hzM.keren;
    const at = new Vector3(hzTop.x + h.x * kr.at, hzTop.y - 0.05, hzTop.z + h.z * kr.at);
    const middle = new Vector3(hzTop.x + h.x * kr.at, hzTop.y - kr.height / 2, hzTop.z + h.z * kr.at);
    const mark = bloodMark(middle, new Vector3(h.x, 0, 0), kr.half * 2) as Mark;
    props.add(mark);
    /** As for the outer karnot; the horn is flared, so the mark stands clear of its widest part. */
    const side = (from: Vector3): Side => {
      const s = kerenSide(middle, kr.half, from, kr.half * 2);
      placeMark(mark, s, 0.008);
      return s;
    };
    return { ...h, at, mark, side };
  });
  const parochetAt = new Vector3(Lo.hallWest + 0.3, Lo.heichalFloor + 2.5, Lo.C);
  const beforeParochet = S(Lo.hallWest + 4, Lo.C, -90, Lo.heichalFloor);

  const reset = () => {
    clearTables();
    for (const o of props.children) if (o.name === 'life:bread') o.visible = false;
    newBread.visible = oldBread.visible = bakery.visible = levonah.visible = minchah.visible = false;
    mishmarot(false);
    todahBread.visible = false;
    for (const h of [...karnot, ...innerKarnot]) h.mark.hide();
    westPool.hide();
    olahBlood.hide();
    chatatBlood.hide();
  };

  // ---------- shared bits ----------
  const W = (o: { id: string; title: Label; about: Label; source: Label; serve: (c: Ctx) => Promise<void>; result?: () => void; tools?: string[] }): StepDef => ({
    ...o,
    watch: P.ezratYisrael,
  });

  /** Slaughter an animal at a spot. Its owner, if he is here, comes with it and leans his hands on it first (it stands then). */
  const slaughter = async (c: Ctx, at: Spot, hint: Label, animal: 'lamb' | 'ram' = 'lamb') => {
    const o = owner;
    clearTables();
    k.setAnimal(o?.animal ?? animal);
    c.onEnd(() => k.setAnimal('lamb'));
    k.placeLamb(at, 0, !!o);
    let here = !o;
    void o?.comeTo(at).then(() => (here = true));
    await c.go(at, hint, 3.5);
    if (o) {
      if (!here) c.sub({ hint: L('הבעלים בדרך, עם הבהמה…', 'The owner is on his way, with the animal…'), where: at });
      await c.until(() => here);
      await o.semichah(c);
    }
    await c.press(lamb, L('שחיטה', 'Shechita'), L('הביטו בבהמה ולחצו E', 'Look at the animal and press E'), { where: at, range: 6, hit: [1.8, 2.6, 1.8] });
    await k.slaughterLamb(c);
  };

  const holdMizrak = (c: Ctx) => {
    const mizrak = mizrakModel();
    mizrak.getObjectByName('blood')!.visible = true;
    c.carry(mizrak, { position: new Vector3(0.2, -0.45, -0.75) });
    return mizrak;
  };

  /**
   * A chatat's blood on the four karnot, with the finger: up the small kevesh to the sovev, and round
   * it from the south-east to the south-west (Zevachim 5:3).
   */
  const onKarnot = async (c: Ctx, mizrak: Object3D) => {
    for (const [i, h] of karnot.entries()) {
      const s = c.spot(h.at.x, topY, h.at.z, [1.6, 2, 1.6]);
      const hint = i
        ? L(`המשיכו על הסובב אל הקרן ה${h.he}, הביטו בה ולחצו E`, `Go on along the sovev to the ${h.en} keren, look at it and press E`)
        : L('עלו בכבש הקטן אל הסובב, ולכו אל הקרן הדרומית-מזרחית. הביטו בה ולחצו E', 'Go up the small kevesh to the sovev, and on to the south-east keren. Look at it and press E');
      await c.press(s, L(`מתן דם על הקרן ה${h.he}`, `Put blood on the ${h.en} keren`), hint, {
        where: h.stand,
        range: 7,
        look: h.at,
        enabled: () => Math.abs(life.eye.y - EYE_HEIGHT - sovevY) < 1.5, // from the sovev, not from the top
      });
      c.feel('flick');
      await flyDrops(life, mizrak.getWorldPosition(new Vector3()), h.side(life.eye).at, {
        color: 0x7a0b0d,
        count: 10,
        arc: 0.05,
        ms: 140,
        onLand: () => {
          h.mark.show(50); // there as soon as it is given
          c.chime(0.18, 'blood');
        },
      });
    }
  };

  /** "Two that are four": the blood on the north-east and south-west corners, below the red line (Zevachim 5:4). */
  const twoThatAreFour = async (c: Ctx) => {
    const mizrak = holdMizrak(c);
    const b = k.blood;
    for (const [corner, marks, stand, he, en] of [
      [b.neCorner, b.neMarks, P.neStand, 'צפונית-מזרחית', 'north-east'],
      [b.swCorner, b.swMarks, P.swStand, 'דרומית-מערבית', 'south-west'],
    ] as const) {
      const s = c.spot(corner.x, corner.y - 0.5, corner.z, [2.5, 5, 2.5]);
      await c.press(s, L(`זריקה על קרן ${he}`, `Throw on the ${en} corner`), L(`לכו אל הפינה ה${he} של המזבח, הביטו בה ולחצו E`, `Go to the ${en} corner of the Mizbeach, look at it and press E`), { where: stand, range: 7, look: corner });
      c.feel('fling');
      await flyDrops(life, mizrak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.2, 0)), corner, {
        color: 0x7a0b0d,
        count: 40,
        arc: 0.5,
        ms: 280,
        onLand: () => {
          marks.forEach((m) => m.show(60));
          c.chime(0.2, 'blood');
        },
      });
    }
    c.feel('pour');
    await flyDrops(life, mizrak.getWorldPosition(new Vector3()), b.pool.position, { color: 0x7a0b0d, count: 26, arc: 0.3, ms: 500, stream: true, onLand: () => b.pool.show(500) });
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
    const s = c.spot(b.swCorner.x, b.swCorner.y - 0.5, b.swCorner.z, [2.5, 5, 2.5]);
    await c.press(s, L('מתנה אחת', 'One gift of blood'), L('לכו אל הפינה הדרומית-מערבית, שיש תחתיה יסוד, וזרקו מתנה אחת', 'Go to the south-west corner, where the yesod is below, and throw the blood once'), { where: P.swStand, range: 7, look: b.swCorner });
    c.feel('fling');
    await flyDrops(life, mizrak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.2, 0)), b.swCorner, {
      color: 0x7a0b0d,
      count: 30,
      arc: 0.5,
      ms: 280,
      onLand: () => {
        b.swMarks[0].show(60);
        c.chime(0.2, 'blood');
      },
    });
    c.drop();
    await k.cutUp(c, EATEN);
    await onFire(c, eimurimModel('sheep', false), takeEimurim, L('להקטיר את האימורים', 'Burn the eimurim'));
    c.say(eaten, 'done');
    await c.sleep(1500);
  };

  /**
   * Carry something up the kevesh and offer it on the fire. Flesh is thrown, from the end of the kevesh
   * (throw.ts); flour and a kometz are put on the fire from beside it (`how`).
   */
  /** Salt over what is in the hands. */
  const salt = async (c: Ctx) => {
    c.chime(0.25, 'salt');
    await sprinkleSalt(life, () => life.tools.hands.localToWorld(new Vector3(0, -0.42, -1)));
  };
  const onFire = async (c: Ctx, model: Object3D, take: { what: Label; at: Spot; table?: Object3D } | null, label: Label, how: 'throw' | 'put' = 'throw') => {
    if (take) {
      const table = take.table ?? k.tableParts;
      table.visible = true;
      await c.press(table, take.what, L('קחו אותם מבית המטבחיים', 'Pick them up from the slaughter area'), { where: take.at, range: 7, hit: [3, 3, 2] });
      table.visible = false;
    }
    c.carry(model, { position: new Vector3(0, -0.55, -1.0) });
    const thrown = how === 'throw';
    if (thrown) {
      // the limbs are salted on the kevesh, on the way up (Rambam, Issurei Mizbeach 5:13)
      const on = P.keveshParts;
      await c.go(on, L('עלו בכבש. בחצי התחתון שלו, בצד המערבי, מולחים לפני ההקטרה', 'Go up the kevesh. On its lower half, on the west side, it is salted before it is burnt'), 2.5);
      const heap = c.spot(on.x + 1.4, on.y + 0.6, on.z - 1.8, [5, 4, 5]);
      await c.press(heap, L('למלוח', 'Salt it'), L('מלחו את מה שבידכם. לחצו E', 'Salt what you are holding. Press E'), { where: on, range: 8 });
      await salt(c);
      c.say(L('🧂 "על כל קרבנך תקריב מלח"', '🧂 "With all your offerings you shall offer salt"'), 'done');
    }
    const from = thrown ? P.keveshHead : P.byFire;
    await c.go(from, L('עלו בכבש אל האש', 'Walk up the kevesh to the fire'), thrown ? 2.5 : 4);
    await c.press(mizbeach, label, L('הביטו באש ולחצו E', 'Look at the fire and press E'), { where: from, range: thrown ? 20 : 12, enabled: () => life.eye.distanceTo(fire) < (thrown ? 18 : 10), look: fire });
    if (!thrown) await salt(c); // the kometz and the menachot: on top of the Mizbeach
    const flying = thrown ? throwOnFire(life, model, fire) : null;
    c.drop();
    await flying;
    c.chime(0.3, 'sizzle', !thrown); // thrown: it was felt as it left the hands
  };

  const parts = () => bundleModel(3);
  const north = { at: P.ring, hint: L('לכו אל הטבעות, בצפון העזרה', 'Go to the rings, on the north side of the Azara') };
  const takeParts = { what: L('לקחת את החלקים', 'Pick up the parts'), at: P.partsTable };
  // the eimurim taken out of a chatat or an asham, waiting in a vessel on the table where it was flayed
  const eimurimTable = eimurimModel('sheep');
  eimurimTable.position.copy(k.tableParts.position);
  eimurimTable.visible = false;
  k.tableParts.parent?.add(eimurimTable);
  /** What is waved is taken from the marble table, where the animal was cut up. */
  const takeForWave = async (c: Ctx) => {
    eimurimTable.visible = true;
    await c.press(eimurimTable, L('לקחת חזה, שוק ואימורים', 'Take the chest, the thigh and the eimurim'), L('קחו משולחן השיש שבבית המטבחיים את החזה והשוק עם האימורים', 'Take the chest and the thigh, with the eimurim, from the marble table in the slaughter area'), { where: P.partsTable, range: 7, hit: [3, 3, 2] });
    eimurimTable.visible = false;
    c.chime(0.2, 'take');
  };
  /** The tenufah of shelamim, east of the Mizbeach, with the owner (Rambam, Ma'aseh HaKorbanot 9:6–8); `onTop`: a todah's loaves; `inHand`: what you carry until then. */
  const wave = async (c: Ctx, onTop?: Object3D, inHand?: Object3D) => {
    const load = tenufahModel(onTop);
    const hold = { position: new Vector3(0, -0.55, -0.95) };
    c.carry(inHand ?? load, hold);
    const o = owner;
    const at = S(cx + k.hs + 6.5, P.neStand.z, 180, y0);
    const where = S(at.x - 2.6, at.z, 0, y0);
    let here = !o;
    void o?.comeToWave(at).then(() => (here = true));
    if (inHand) {
      // the nazir has a long way back from his chamber
      c.say(L('חזרו לעזרה. הנזיר בא איתכם, ושם מניפים הכול יחד', 'Go back into the Azara. The nazir comes with you, and there everything is waved together'), 'note');
      await takeForWave(c);
      c.carry(load, hold);
      c.sub({ hint: L('לכו אל ממזרח למזבח. הנזיר בדרך לשם', 'Go east of the Mizbeach. The nazir is on his way there'), where });
      await c.until(() => here);
    }
    await c.press(c.spot(at.x, y0, at.z, [2, 4, 2]), L('תנופה', 'Wave them'), L('מניפים את החזה והשוק עם האימורים: מוליך ומביא, מעלה ומוריד. לחצו E', 'Wave the chest and thigh with the eimurim: forward and back, up and down. Press E'), { where, range: 6, enabled: () => here });
    c.carry(load, hold);
    if (o) await o.wave(c, load);
    else c.chime(0.2, 'whoosh');
    c.drop();
  };
  const takeEimurim = { what: L('לקחת את האימורים', 'Pick up the eimurim'), at: P.partsTable, table: eimurimTable };
  // and the meat of a korban that is eaten, on the next table; it stays there when the eimurim go up
  const meatTable = tableMeatModel(true);
  meatTable.position.copy(k.tableParts.position).add(new Vector3(4, 0, 0));
  meatTable.visible = false;
  k.tableParts.parent?.add(meatTable);
  const EATEN = [eimurimTable, meatTable];
  const clearTables = () => {
    k.tableParts.visible = eimurimTable.visible = meatTable.visible = false;
  };

  // ---------- Seder Bein HaArbayim ----------
  // The same steps as the morning, with the afternoon's order (Yoma 33a).
  const again = (id: string, base: string, title: Label, about?: Label, serve?: (c: Ctx) => Promise<void>): StepDef => {
    const b = step(base);
    return { ...b, id, title, about: about ?? b.about, serve: serve ?? b.serve };
  };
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
        // as in the morning, the magrefah too: "as is done every morning, so in the afternoon", but for terumat hadeshen,
        // the ma'arachot and the payisot (Rambam, Temidin uMusafin 6:11); R. Yaakov Emden's Seder Avodah has it there by name
      ),
      source: L('יומא לג א; תמיד ו, ג; רמב"ם תמידין ומוספין ו, יא', 'Yoma 33a; Tamid 6:3; Rambam Temidin uMusafin 6:11'),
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
        'כמו בבוקר: האיברים על האש, ניסוך היין בקרן הדרומית-מערבית, והלויים שרים את שיר של יום. אחר כך מוסיפים שני גזירי עצים למערכה. והכהן הגדול מקריב את מחצית החביתין השנייה שלו.',
        'As in the morning: the parts onto the fire, the wine at the south-west corner, and the Levi\'im sing the Shir shel Yom. Then two more logs are put on the fire. And the Kohen Gadol offers the second half of his chavitin.',
      ),
      async (c) => {
        k.setKgEvening(true);
        try {
          await step('haktarah').serve!(c);
        } finally {
          k.setKgEvening(false);
        }
      },
    ),
  ];
  built.push(...bein);

  // ---------- Shabbat ----------
  const shabbat: StepDef[] = [
    W({
      id: 'sh-bracha',
      title: L('ברכה למשמר הנכנס', 'A blessing for the incoming mishmar'),
      about: L(
        'בשבת מתחלפים המשמרות. כהני המשמר החדש כבר הגיעו, ובלשכת הגזית, אחרי קריאת שמע, אנשי המשמר היוצא מוסיפים ברכה אחת בשבילם. מעכשיו המשמר הנכנס עומד בצפון העזרה, ואתם, המשמר היוצא, בדרום.',
        'On Shabbat the mishmarot change. The Kohanim of the new mishmar have already come, and in Lishkat HaGazit, after Shema, the men of the outgoing mishmar add one blessing for them. From now on the incoming mishmar stands on the north side of the Azara, and you, the outgoing one, on the south.',
      ),
      source: L('תמיד ה, א; רמב"ם תמידין ומוספין ו, ד; סוכה ה, ח', 'Tamid 5:1; Rambam Temidin uMusafin 6:4; Sukkah 5:8'),
      serve: async (c) => {
        // a row of the incoming Kohanim, waiting there already (the payis circle stands on the same floor)
        const g = k.gazit;
        const row: Person[] = [];
        for (let i = 0; i < 5; i++) {
          const p = k.helpers.kohen(g.x + (i - 2) * 1.6, g.z - 4.5 + Math.abs(i - 2) * 0.5, -90, 60 + i, true);
          p.faceTowards(g.x, g.z);
          row.push(p);
        }
        c.onEnd(() => row.forEach((p) => p.remove()));
        await c.go(k.gazit, L('חזרו אל לשכת הגזית', 'Go back to Lishkat HaGazit'), 4);
        await c.talk({
          who: L('כהן מהמשמר הנכנס', 'A Kohen of the incoming mishmar'),
          by: row[2],
          icon: '🙋',
          text: L('"שבת שלום! הגענו לשבוע העבודה שלנו. מהיום בערב אנחנו נעשה את העבודה."', '"Shabbat shalom! We have come for our week of service. From this afternoon on we will do the avodah."'),
        });
        await c.ask(
          { who: L('הממונה', 'The memuneh'), icon: '🧔', text: L('"אנשי המשמר היוצא, ברכו את אחיכם!"', '"Men of the outgoing mishmar, bless your brothers!"') },
          [{ id: 'bless', label: L('"מי ששכן את שמו בבית הזה…"', '"May He who made His Name dwell in this House…"') }],
        );
        c.chime(0.25, 'step');
        c.say(L('🤝 "מי ששכן את שמו בבית הזה, ישכין ביניכם אהבה ואחווה ושלום ורעות"', '🤝 "May He who made His Name dwell in this House make love, brotherhood, peace and friendship dwell among you"'), 'done');
        for (const p of row) p.raiseHand(true);
        await c.sleep(2600);
        mishmarot(true);
      },
      result: () => mishmarot(true),
    }),
    W({
      id: 'sh-musaf',
      title: L('מוסף שבת: שני כבשים', 'Shabbat Musaf: two lambs'),
      about: L(
        'אחרי התמיד של שחר מקריבים את מוסף השבת: "וביום השבת שני כבשים בני שנה תמימים". גם הם באים מלשכת הטלאים, ומי שזכה בעבודה בתמיד של שחר עושה אותה גם בכבשי המוסף. הם עולות, כמו התמיד, ועמם מנחת סולת בלולה בשמן ויין לנסך.',
        'After the morning Tamid comes the Shabbat Musaf: "And on the Shabbat day, two lambs in their first year, without blemish". They too come from Lishkat HaTla\'im, and whoever won a task in the morning Tamid does it for the Musaf lambs too. They are olot, like the Tamid, with a minchah of fine flour mixed with oil, and wine to pour.',
      ),
      source: L('במדבר כח, ט–י; רמב"ם תמידין ומוספין ד, ט', 'Bamidbar 28:9–10; Rambam Temidin uMusafin 4:9'),
      serve: async (c) => {
        if (c.role() === 'kohen') k.kg.wander(c); // the Kohen Gadol about the Azara (kohen-gadol-day.ts)
        mishmarot(true);
        await k.bringLamb(c, false);
        await slaughter(c, north.at, L('שחטו את הכבש ליד הטבעות', 'Slaughter the lamb by the rings'));
        await twoThatAreFour(c);
        await k.cutUp(c);
        c.say(L('את הכבש השני מקריבים כהנים אחרים מהמשמר, בדיוק באותו אופן', 'Other Kohanim of your mishmar offer the second lamb in just the same way'));
        await onFire(c, parts(), takeParts, L('להעלות את האיברים על האש', 'Put the parts on the fire'));
        c.say(L('🔥 שני כבשי המוסף עלו על המזבח', '🔥 Both Musaf lambs are on the Mizbeach'), 'done');
        await c.sleep(1200);
        // the minchah and the wine, from the one in charge of the nesachim (Shekalim 5:1, 5:4)
        const o = k.src.oilSpot;
        const at = o ? S(o.x, o.z, 90) : P.nikanor;
        const giver = o ? k.helpers.kohen(o.x - 1, o.z - 2.2, 90, 41) : null;
        if (giver) {
          giver.faceTowards(at.x + 3, at.z);
          c.onEnd(() => giver.remove());
        }
        await c.go(at, L('לכו אל לשכת בית שמניה, בפינה הדרומית-מערבית של עזרת הנשים, לקבל את המנחה והנסכים', 'Go to Lishkat Beit HaShemaniyah, in the south-west corner of Ezrat Nashim, for the minchah and the wine'), 3.5);
        await c.talk({
          who: L('הממונה על הנסכים', 'The one in charge of the nesachim'),
          by: giver,
          icon: '🧔',
          text: L('"לשני כבשי המוסף: שני עשרונים סולת בלולה בשמן, וחצי הין יין. בבקשה!"', '"For the two Musaf lambs: two tenths of fine flour mixed with oil, and half a hin of wine. Here you are!"'),
        });
        const flour = bowl(0xf4efe2);
        flour.scale.setScalar(1.6);
        await onFire(c, flour, null, L('להקטיר את המנחה', 'Burn the minchah'), 'put');
        c.say(L('🔥 מנחת נסכים עולה כולה על האש. אין בה קמיצה, והכהנים לא אוכלים ממנה', '🔥 A minchah of nesachim goes wholly onto the fire. Nothing is taken out, and the Kohanim eat none of it'), 'done');
        await c.sleep(1500);
        const wine = await carryJug(life, c);
        c.say(L('את היין הבאתם איתכם מבית שמניה', 'You brought the wine with you from Beit HaShemaniyah'));
        await k.nesech(c, wine);
        c.drop();
        c.say(L('🍷 היין זורם אל השיתין. עכשיו הלויים שרים את שירת המוסף', '🍷 The wine flows down into the shitin. Now the Levi\'im sing the song of the Musaf'), 'done');
        await c.sleep(1500);
      },
    }),
    W({
      id: 'sh-shir',
      title: L('שירת האזינו במוסף', 'Haazinu at the Musaf'),
      about: L(
        'בשבת, בשחר שרים "מזמור שיר ליום השבת". במוסף שרים את שירת "האזינו", מחולקת לשישה פרקים: כל שבת פרק אחד, וסימנם הזי"ו ל"ך. כשגומרים את ששת הפרקים חוזרים לראש. הלויים מנגנים בכלים, ובסוף הכהנים תוקעים וכל העם משתחווים.',
        'On Shabbat the Levi\'im sing "A psalm, a song for the Shabbat day" at the morning Tamid. At the Musaf they sing the song of Haazinu, in six parts, one each Shabbat, remembered as HaZiV LaKh; after the sixth they start again. The Levi\'im play their instruments, and at the end the Kohanim blow the trumpets and all the people bow.',
      ),
      source: L('ראש השנה לא א; רמב"ם תמידין ומוספין ו, ט', 'Rosh Hashanah 31a; Rambam Temidin uMusafin 6:9'),
      serve: async (c) => {
        if (c.role() === 'kohen') k.kg.wander(c); // the Kohen Gadol about the Azara (kohen-gadol-day.ts)
        await c.go(P.duchan, L('לכו אל הדוכן של הלויים', 'Go to the Duchan of the Levi\'im'), 4);
        const s = c.spot(P.duchan.x - 3, P.duchan.y, P.duchan.z - 6, [10, 6, 6]);
        await c.press(s, L('להקשיב לשירה', 'Listen to the song'), L('הביטו בדוכן ולחצו E', 'Look at the Duchan and press E'), { where: P.duchan, range: 12 });
        const part = HAAZINU[Math.floor(Date.now() / (7 * 864e5)) % HAAZINU.length];
        leviimPlay(true);
        c.onEnd(() => leviimPlay(false));
        c.say(L(`🎶 השבת שרים את הפרק "${part.he[0]}" מתוך הזי"ו ל"ך`, `🎶 This Shabbat they sing part "${part.en[0]}" of HaZiV LaKh`), 'note');
        await c.sleep(2600);
        c.say(L(`🎶 "${part.he[1]}"`, `🎶 "${part.en[1]}"`), 'note');
        await c.sleep(4200);
        leviimPlay(false);
        k.trumpets();
        await c.sleep(TRUMPET_LEAD * 1000);
        bowDown(6);
        c.say(L('🎺 תקיעה, תרועה, תקיעה! וכל העם משתחווים', '🎺 Tekiah, teruah, tekiah! And all the people bow down'), 'done');
        await c.sleep(2500);
      },
      result: () => leviimPlay(false),
    }),
    W({
      id: 'sh-lechem',
      title: L('החלפת לחם הפנים', 'Changing the Lechem HaPanim'),
      about: L(
        'את הלחם החדש אפו ביום שישי בלשכת עושי לחם הפנים, בפינה הדרומית-מזרחית של בית המוקד, כי אפייתו לא דוחה את השבת. מביאים אותו אל שולחן השיש שבאולם. ארבעה כהנים מהמשמר הנכנס נושאים פנימה את שני הסדרים ושני הבזיכים, וארבעה מקדימים לפניהם להוציא את הישנים. הנכנסים עומדים בצפון והיוצאים בדרום: אלה מושכים ואלה מניחים, טפח מול טפח, כך שהשולחן אף פעם לא נשאר בלי לחם: "לפני תמיד". את הישן מניחים על שולחן הזהב שבאולם, כי מעלים בקודש ולא מורידים.',
        'The new bread was baked on Friday in the chamber of the Lechem HaPanim bakers, in the south-east corner of Beit HaMoked, since baking it does not override Shabbat. It is brought to the marble table in the Ulam. Four Kohanim of the incoming mishmar carry in the two rows and the two bowls of levonah, and four go in ahead of them to take out the old. Those bringing in stand on the north and those taking out on the south: these slide off as those put down, a handbreadth against a handbreadth, so the table is never without bread: "before Me always". The old bread goes on the gold table in the Ulam, since holy things go up, not down.',
      ),
      source: L('מנחות יא, ז; רמב"ם תמידין ומוספין ה, ד, י; מידות א, ו', 'Menachot 11:7; Rambam Temidin uMusafin 5:4, 10; Middot 1:6'),
      serve: async (c) => {
        if (c.role() === 'kohen') k.kg.wander(c); // the Kohen Gadol about the Azara (kohen-gadol-day.ts)
        mishmarot(true);
        // 1. from the bakery to the marble table
        bakery.visible = true;
        await c.press(bakery, L('לקחת את הלחם החדש', 'Take the new bread'), L('לכו אל לשכת עושי לחם הפנים, בפינה הדרומית-מזרחית של בית המוקד. הלחם שנאפה אתמול מחכה על השולחן', 'Go to the Lechem HaPanim bakers\' chamber, in the south-east corner of Beit HaMoked. The bread baked yesterday waits on the table'), { where: bakerySpot, range: 7, hit: [2, 1.5, 1.5] });
        bakery.visible = false;
        c.carry(twoRows(true), { position: new Vector3(-0.2, -0.75, -1.0) });
        await c.press(c.spot(marble.x, marble.y - 1, marble.z, [1.6, 2.2, 2.6]), L('להניח על שולחן השיש', 'Put it on the marble table'), L('הביאו את הלחם אל שולחן השיש שבאולם, מימין לפתח ההיכל', 'Bring the bread to the marble table in the Ulam, right of the Heichal doorway'), { where: marbleSpot, range: 7 });
        c.drop();
        newBread.visible = true;
        c.chime(0.2, 'place');
        // 2. into the Heichal: you go in ahead, to the south side of the Shulchan
        const four: Person[] = [];
        c.onEnd(() => four.forEach((p) => p.remove()));
        await c.go(shulchanSouth, L('היכנסו להיכל לפני הנכנסים, ועמדו בדרום השולחן, פניכם לצפון', 'Go into the Heichal ahead of the others and stand on the south side of the Shulchan, facing north'), 2.5);
        newBread.visible = false;
        for (let i = 0; i < 4; i++) {
          const p = k.helpers.kohen(sh.x - 1.5 + i, sh.z - 1.7, -90, 70 + i, true);
          p.holdUp();
          k.helpers.inHand(p, i % 3 === 0 ? bowl(0xf2ecd8) : loaves(3));
          four.push(p);
        }
        for (const [i, dx] of [-2.6, 1.2, 2.4].entries()) {
          const p = k.helpers.kohen(sh.x + dx, sh.z + 1.9, 90, 80 + i, true);
          four.push(p);
        }
        c.say(L('המשמר הנכנס עומד בצפון עם הלחם החדש, ואתם בדרום', 'The incoming mishmar stands on the north with the new bread, and you on the south'));
        const target = shulchan ?? c.spot(sh.x, Lo.heichalFloor, sh.z, [2, 2, 2]);
        await c.press(target, L('למשוך את הלחם הישן', 'Slide off the old bread'), L('הביטו בשולחן ולחצו E: אתם מושכים והם מניחים, טפח מול טפח', 'Look at the Shulchan and press E: you slide off as they put down, a handbreadth at a time'), { where: shulchanSouth, range: 7, hit: shulchan ? [2.5, 2, 1.5] : undefined });
        for (const p of four.slice(0, 4)) {
          p.held?.removeFromParent();
          p.held = null;
        }
        c.chime(0.25, 'place');
        c.carry(twoRows(true), { position: new Vector3(-0.2, -0.75, -1.0) });
        c.say(L('🍞 הלחם הישן יצא והחדש נכנס באותו רגע. הלחם הישן עדיין חם, כמו ביום שאפו אותו!', '🍞 The old bread slid out as the new slid in, at the same moment. The old bread is still warm, as on the day it was baked!'), 'done');
        await c.sleep(1800);
        // 3. out to the gold table in the Ulam; the old bowls of levonah go there too
        await c.press(c.spot(gold.x, gold.y - 1, gold.z, [1.6, 2.2, 2.6]), L('להניח על שולחן הזהב', 'Put it on the gold table'), L('צאו אל האולם והניחו את הלחם הישן על שולחן הזהב, משמאל לפתח', 'Go out to the Ulam and put the old bread on the gold table, left of the doorway'), { where: goldSpot, range: 7 });
        c.drop();
        oldBread.visible = levonah.visible = true;
        c.chime(0.2, 'place');
        c.say(L('על שולחן השיש הלחם נכנס, ועל שולחן הזהב הוא יוצא: "מעלין בקודש ולא מורידין"', 'The bread comes in on the marble table and goes out on the gold one: "holy things go up, not down"'), 'done');
        await c.sleep(1800);
      },
      result: () => {
        mishmarot(true);
        newBread.visible = bakery.visible = false;
        oldBread.visible = levonah.visible = true;
      },
    }),
    W({
      id: 'sh-bazichin',
      title: L('הקטרת הבזיכים', 'Burning the levonah'),
      about: L(
        'ליד הלחם עמדו על השולחן שני בזיכים של לבונה. אחרי החלפת הלחם מקטירים את הלבונה הישנה על המערכה השנייה, זו של הקטורת. לכן בשבת שמים בה הרבה גחלים, כשמונה סאין. רק אחרי שהלבונה עלתה באש מותר לכהנים לאכול את הלחם.',
        'Beside the bread on the Shulchan stood two bowls of levonah. Once the bread is changed, the old levonah is burnt on the second ma\'arachah, the one for the ketoret, which is why on Shabbat it is given extra coals, about eight se\'ah. Only once the levonah has gone up in the fire may the Kohanim eat the bread.',
      ),
      source: L('ויקרא כד, ז; מנחות יא, ז; רמב"ם תמידין ומוספין ב, ח', 'Vayikra 24:7; Menachot 11:7; Rambam Temidin uMusafin 2:8'),
      serve: async (c) => {
        if (c.role() === 'kohen') k.kg.wander(c); // the Kohen Gadol about the Azara (kohen-gadol-day.ts)
        mishmarot(true);
        oldBread.visible = levonah.visible = true;
        await c.press(levonah, L('לקחת את הבזיכים', 'Take the bowls of levonah'), L('קחו את שני בזיכי הלבונה הישנים משולחן הזהב שבאולם', 'Take the two old bowls of levonah from the gold table in the Ulam'), { where: goldSpot, range: 7, hit: [1.4, 1, 1] });
        levonah.visible = false;
        const two = new Group();
        const b2 = bowl(0xf2ecd8);
        b2.position.x = 0.4;
        two.add(bowl(0xf2ecd8), b2);
        c.carry(two, { position: new Vector3(0, -0.5, -0.9) });
        const s = c.spot(k.second.x, k.topY, k.second.z, [2, 2, 2]);
        await c.go(k.secondSpot, L('עלו בכבש אל המערכה השנייה, בפינה הדרומית-מערבית של המזבח', 'Walk up the kevesh to the second ma\'arachah, by the south-west corner of the Mizbeach'), 4);
        await c.press(s, L('להקטיר את הלבונה', 'Burn the levonah'), L('הביטו במערכה השנייה ולחצו E', 'Look at the second ma\'arachah and press E'), { where: k.secondSpot, range: 8, look: k.second.clone().setY(k.topY + 0.6) });
        c.drop();
        c.chime(0.3, 'sizzle');
        c.say(L('💨 הלבונה עלתה באש, ועכשיו הכהנים יכולים לאכול את הלחם', '💨 The levonah went up in the fire, and now the Kohanim may eat the bread'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        mishmarot(true);
        levonah.visible = false;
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
        await k.cutUp(c);
        await onFire(c, bundleModel(5), takeParts, L('להעלות את כל העולה', 'Put the whole olah on the fire'));
        c.say(L('🔥 כל העולה עלתה על המזבח', '🔥 The whole olah went up on the Mizbeach'), 'done');
        await c.sleep(1200);
      },
    }),
    W({
      id: 'k-chatat',
      title: L('חטאת', 'A chatat'),
      about: L(
        'חטאת נשחטת בצפון. הכהן עולה בכבש, פונה לסובב ונותן מהדם באצבע על ארבע הקרנות: דרומית-מזרחית, מזרחית-צפונית, צפונית-מערבית ומערבית-דרומית. שאר הדם נשפך על היסוד הדרומי. הבשר נאכל לכהנים זכרים, בתוך העזרה, ביום ובלילה.',
        'A chatat is slaughtered in the north. The Kohen goes up the kevesh, turns to the sovev and puts blood with his finger on the four karnot: south-east, north-east, north-west and south-west. The rest is poured on the southern yesod. Male Kohanim eat the meat inside the Azara, that day and night.',
      ),
      source: L('זבחים ה, ג', 'Zevachim 5:3'),
      serve: async (c) => {
        await slaughter(c, north.at, north.hint);
        const mizrak = holdMizrak(c);
        await onKarnot(c, mizrak);
        c.feel('pour');
        await flyDrops(life, mizrak.getWorldPosition(new Vector3()), k.blood.pool.position, { color: 0x7a0b0d, count: 26, arc: 0.3, ms: 500, stream: true, onLand: () => k.blood.pool.show(500) });
        c.drop();
        c.say(L('🩸 הדם על ארבע הקרנות, ושאר הדם על היסוד הדרומי', '🩸 Blood on all four karnot, and the rest on the southern yesod'), 'done');
        await c.sleep(1200);
        await k.cutUp(c, EATEN);
        await onFire(c, eimurimModel('sheep', false), takeEimurim, L('להקטיר את האימורים', 'Burn the eimurim'));
        c.say(L('🍖 את הבשר אוכלים הכהנים, בתוך העזרה', '🍖 The Kohanim eat the meat, inside the Azara'), 'done');
        await c.sleep(1200);
      },
      result: () => {
        for (const h of karnot) {
          if (h.mark.visible) continue;
          h.side();
          h.mark.show(1);
        }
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
        await slaughter(c, north.at, L('האיל של האשם ממתין ליד הטבעות, בצפון', 'The ram of the asham waits by the rings, in the north'), 'ram');
        await twoThatAreFour(c);
        await k.cutUp(c, EATEN);
        await onFire(c, eimurimModel('sheep', false), takeEimurim, L('להקטיר את האימורים', 'Burn the eimurim'));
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
        await k.cutUp(c, EATEN);
        if (owner?.wavesLater) {
          c.say(L('🍲 האיל של הנזיר מתבשל בלשכת הנזירים. מניפים ומקטירים את האימורים רק אחרי שיתבשל', '🍲 The nazir\'s ram is cooked in the Lishkat HaNezirim. The waving, and the burning of the eimurim, come only after it is cooked'), 'note');
          await c.sleep(1500);
          return;
        }
        await takeForWave(c);
        // the chest and thigh with the eimurim (Vayikra 7:30; Menachot 5:6)
        await wave(c);
        await onFire(c, eimurimModel('sheep'), null, L('להקטיר את האימורים', 'Burn the eimurim'));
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
        const s = c.spot(beforeParochet.x - 2, Lo.heichalFloor, Lo.C, [1, 5, 8]);
        for (let i = 1; i <= 7; i++) {
          await c.press(s, L(`הזאה ${i} מתוך 7`, `Sprinkle ${i} of 7`), L('היכנסו להיכל, עמדו מול הפרוכת ולחצו E כדי להזות', 'Go into the Heichal, stand facing the Parochet and press E to sprinkle'), { where: beforeParochet, range: 9, look: parochetAt });
          c.feel('flick');
          await flyDrops(life, mizrak.getWorldPosition(new Vector3()), parochetAt.clone().setY(Lo.heichalFloor + 0.05).setX(parochetAt.x + 1.2), { color: 0x7a0b0d, count: 6, arc: 0.4, spread: 0.3, ms: 350 });
          c.chime(0.1, 'blood');
        }
        c.say(L('"אחת, אחת ואחת, אחת ושתיים…" שבע הזאות כלפי הפרוכת, בלי לגעת בה', '"One, one and one, one and two…" seven sprinklings toward the Parochet, without touching it'));
        const hzSpot = P.hazahavSpot;
        for (const h of innerKarnot) {
          const box = c.spot(h.at.x, h.at.y - 0.4, h.at.z, [0.6, 0.8, 0.6]);
          await c.press(box, L(`מתן דם על הקרן ה${h.he}`, `Blood on the ${h.en} keren`), L('לכו אל מזבח הזהב ותנו מהדם באצבע על קרנותיו', 'Go to the golden Mizbeach and put blood on its karnot with your finger'), { where: hzSpot, range: 6, look: h.at });
          c.feel('flick');
          await flyDrops(life, mizrak.getWorldPosition(new Vector3()), h.side(life.eye).at, {
            color: 0x7a0b0d,
            count: 6,
            arc: 0.03,
            ms: 130,
            onLand: () => {
              h.mark.show(50);
              c.chime(0.15, 'blood');
            },
          });
        }
        const west = S(cx - k.hs - 2, cz, 90, y0);
        const sp = c.spot(cx - k.hs - 0.5, y0, cz, [1.5, 2, 3]);
        await c.press(sp, L('שפיכת השירים', 'Pour out the rest'), L('צאו אל המזבח החיצון ושפכו את שאר הדם על היסוד המערבי', 'Go out to the outer Mizbeach and pour the rest of the blood on the western yesod'), { where: west, range: 7, look: westPool.position });
        c.feel('pour');
        await flyDrops(life, mizrak.getWorldPosition(new Vector3()), westPool.position, { color: 0x7a0b0d, count: 26, arc: 0.3, ms: 500, stream: true, onLand: () => westPool.show(500) });
        c.drop();
        lamb.visible = false; // (a chatat that is burnt is not flayed: Rambam, Ma'aseh HaKorbanot 5:18)
        // its eimurim, like those of shelamim, but no alyah: it is a bull (Vayikra 4:8–10)
        await onFire(c, eimurimModel('cattle'), null, L('להקטיר את אימורי הפר', 'Burn the bull\'s eimurim'));
        c.say(L('🔥 האימורים עלו על המזבח, ושאר הפר, עם העור והפרש, נשרף מחוץ לירושלים, בבית הדשן', '🔥 The eimurim went up on the Mizbeach, and the rest of the bull, with its hide and dung, is burnt outside Yerushalayim, at the place of the ashes'), 'done');
        await c.sleep(1800);
      },
      result: () => {
        westPool.show(1);
        for (const h of innerKarnot) {
          if (h.mark.visible) continue;
          h.side(new Vector3(P.hazahavSpot.x, h.at.y, P.hazahavSpot.z));
          h.mark.show(1);
        }
      },
    }),
    W({
      id: 'k-olat-haof',
      title: L('עולת העוף', 'A bird olah'),
      about: L(
        'עולת העוף נעשית למעלה: הכהן עומד על הסובב, בקרן הדרומית-מזרחית. הוא מולק בציפורן, מבדיל את הראש וממצה את הדם על קיר המזבח, מעל חוט הסיקרא. את המוראה (הזפק) משליך לבית הדשן, ממזרח לכבש, ואת העוף מעלה על האש.',
        'A bird olah is done up high: the Kohen stands on the sovev, at the south-east corner. He does melikah with his thumbnail, separates the head and squeezes the blood out on the Mizbeach wall, above the red line. He throws the crop to the place of the ashes, east of the kevesh, and puts the bird on the fire.',
      ),
      source: L('זבחים ו, ה; ויקרא א, יד–יז', 'Zevachim 6:5; Vayikra 1:14–17'),
      serve: async (c) => {
        olahBlood.hide();
        const bird = new BirdInHands(life);
        bird.take(c);
        // (looked at a little inside the wall: nearer than that to the stand, "take me there" would step back, off the sovev)
        const corner = new Vector3(olahStand.x, topY - 0.9, olahWall - 1.2);
        const wall = c.spot(corner.x, topY - 1.6, olahWall, [2.5, 2, 1]);
        await c.press(wall, L('מליקה', 'Melikah'), L('העוף בידיים שלכם. עלו בכבש הקטן שממזרח לכבש אל הסובב, ולכו אל הקרן הדרומית-מזרחית. שם לחצו E', 'The bird is in your hands. Go up the small ramp east of the kevesh to the sovev, and on to the south-east corner. Press E there'), { where: olahStand, range: 5, look: corner });
        await bird.melikah(c, true, olahView);
        await c.press(wall, L('מיצוי הדם', 'Squeeze out the blood'), L('ממצים את דם הראש ואחר כך את דם הגוף על קיר המזבח, מעל החוט. לחצו E', 'Squeeze out the blood of the head and then of the body on the Mizbeach wall, above the red line. Press E'), { where: olahStand, range: 5, look: corner });
        await bird.squeeze(c, olahBlood, olahNear);
        const ds = P.deshenSpot;
        const s = c.spot(ds.x, ds.y, ds.z, [3, 3, 3]);
        await c.press(s, L('להשליך את המוראה', 'Throw down the crop'), L('השליכו את המוראה לבית הדשן, ממזרח לכבש', 'Throw the crop down to the place of the ashes, east of the kevesh'), { where: olahStand, range: 40, look: new Vector3(ds.x, ds.y, ds.z) });
        await bird.throwCrop(c, cropModel(), new Vector3(ds.x, ds.y + 0.05, ds.z));
        // the Kohen on the sovev threw the head and then the body on the fires (Zevachim 6:5)
        await c.press(mizbeach, L('להעלות את העוף על האש', 'Put the bird on the fire'), L('זרקו מכאן את הראש ואת הגוף אל האש שבראש המזבח. הביטו באש ולחצו E', 'Throw the head and the body from here to the fire on top of the Mizbeach. Look at the fire and press E'), { where: olahStand, range: 30, look: fire });
        await salt(c); // the bird olah too is salted up here
        const thrown = bird.forFire();
        c.drop();
        c.chime(0.2, 'whoosh', false);
        await throwOnFire(life, thrown, fire);
        c.chime(0.3, 'sizzle', false);
        c.say(L('🕊️ עולת העוף עלתה על המזבח', '🕊️ The bird olah went up on the Mizbeach'), 'done');
        await c.sleep(1200);
      },
      result: () => olahBlood.show(),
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
        chatatBlood.hide();
        const bird = new BirdInHands(life);
        bird.take(c);
        const at = chatatStand;
        const corner = new Vector3(chatatWall, yesodTop + 1.4, chatatZ);
        const wall = c.spot(corner.x, yesodTop, corner.z, [1, 3, 2.5]);
        await c.press(wall, L('מליקה', 'Melikah'), L('העוף בידיים שלכם. לכו אל הקרן הדרומית-מערבית, למטה, בצד המערבי של המזבח. שם לחצו E', 'The bird is in your hands. Go to the south-west corner, down below, on the west side of the Mizbeach. Press E there'), { where: at, range: 6, look: corner });
        await bird.melikah(c, false, chatatView);
        await c.press(wall, L('הזאת הדם', 'Sprinkle the blood'), L('מזים מהדם על הקיר, מתחת לחוט הסיקרא. לחצו E', 'Sprinkle blood on the wall, below the red line. Press E'), { where: at, range: 6, look: corner });
        await bird.sprinkle(c, chatatBlood, chatatView);
        await c.press(wall, L('מיצוי הדם', 'Squeeze out the blood'), L('הצמידו את צוואר העוף לקיר, ושאר הדם יתמצה אל היסוד. לחצו E', 'Press the bird\'s neck to the wall, and the rest of the blood drains to the yesod. Press E'), { where: at, range: 6, look: corner });
        await bird.squeeze(c, chatatBlood, chatatNear);
        c.say(L('🕊️ שאר הדם התמצה על היסוד, ואת חטאת העוף אוכלים הכהנים', '🕊️ The rest of the blood drained onto the yesod, and the Kohanim eat the bird chatat'), 'done');
        await c.sleep(900);
        await bird.lower(c);
        await c.sleep(600);
      },
      result: () => chatatBlood.show(),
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
        await k.cutUp(c, EATEN);
        await c.press(todahBread, L('להרים תרומה מהלחמים', 'Take the terumah from the loaves'), L('קחו לחם אחד מכל אחד מארבעת המינים. הביטו בלחמים ולחצו E', 'Take one loaf of each of the four kinds. Look at the loaves and press E'), { where: east, range: 7, hit: [3, 1.5, 1.5] });
        c.chime(0.2, 'take');
        todahBread.visible = false;
        // the four loaves are waved on top of the chest and thigh (Rambam, Ma'aseh HaKorbanot 9:7–8)
        await takeForWave(c);
        await wave(c, todahFourModel());
        await onFire(c, eimurimModel('sheep'), null, L('להקטיר את האימורים', 'Burn the eimurim'));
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
        await onFire(c, cupModel(), null, L('להקטיר את הקומץ', 'Burn the kometz'), 'put');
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
  const mikvehEdge = find('anchor:mikveh-edge')?.getWorldPosition(new Vector3());
  const mikveh = mikvehRoom ? (() => {
    const b = new Box3().setFromObject(mikvehRoom);
    return S((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, 0);
  })() : moked;
  const toImmerse: Spot = mikvehEdge ? { ...S(mikvehEdge.x, mikvehEdge.z, -90, mikvehEdge.y), pitch: -0.6 } : mikveh;
  const eatSpot = S(P.between.x + 1.5, Lo.C + 16.2, 90, y0); // the outgoing mishmar's side, the south, just south of the Kiyor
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
      title: L('חלוקת לחם הפנים', 'Sharing the Lechem HaPanim'),
      about: L(
        'את הלחם הישן חולקים שני המשמרות, עם הכהן הגדול: המשמר הנכנס לוקח שש חלות והיוצא שש. הנכנסים חולקים בצפון, כי הם מוכנים לעבודה, והיוצאים בדרום. את הלחם אוכלים בתוך העזרה. הוא עדיין חם, כמו ביום שאפו אותו!',
        'The old bread is shared by the two mishmarot, with the Kohen Gadol: the incoming mishmar takes six loaves and the outgoing six. The incoming share theirs on the north, since they are ready for the avodah, and the outgoing on the south. It is eaten inside the Azara, and it is still warm, as on the day it was baked!',
      ),
      source: L('סוכה ה, ח; רמב"ם תמידין ומוספין ד, יב; ה, ג; חגיגה כו ב', 'Sukkah 5:8; Rambam Temidin uMusafin 4:12; 5:3; Chagigah 26b'),
      serve: async (c) => {
        mishmarot(true);
        // a Kohen of your mishmar shares out your six loaves on the south side
        const sharer = k.helpers.kohen(eatSpot.x - 2.2, eatSpot.z, 0, 140);
        sharer.holdUp();
        k.helpers.inHand(sharer, loaves(6));
        c.onEnd(() => sharer.remove());
        const s0 = c.spot(eatSpot.x - 2.2, eatSpot.y, eatSpot.z, [1.6, 3.5, 1.6]);
        await c.press(s0, L('לקחת את חלקכם', 'Take your share'), L('לכו אל המשמר שלכם בדרום העזרה. כהן מחלק שם את שש החלות של המשמר היוצא', 'Go to your mishmar on the south side of the Azara. A Kohen is sharing out the outgoing mishmar\'s six loaves there'), { where: eatSpot, range: 7 });
        const piece = loaves(1);
        c.carry(piece, { position: new Vector3(0.1, -0.45, -0.7) });
        c.say(L('שש חלות למשמר הנכנס, שם בצפון, ושש לכם. כל כהן מקבל חתיכה קטנה, כגודל פול', 'Six loaves for the incoming mishmar, over there on the north, and six for you. Each Kohen gets a small piece, about the size of a bean'));
        await c.sleep(2200);
        const s = c.spot(eatSpot.x - 1, eatSpot.y, eatSpot.z, [3, 3, 3]);
        await c.press(s, L('לאכול', 'Eat'), L('לחצו E כדי לאכול את הלחם', 'Press E to eat the bread'), { where: eatSpot, range: 7 });
        c.drop();
        c.chime(0.25, 'crunch');
        c.say(L('🍞 הלחם חם וטרי, אף שעמד על השולחן שבוע שלם!', '🍞 The bread is warm and fresh, though it stood on the Shulchan for a whole week!'), 'done');
        await c.sleep(1800);
      },
      result: () => mishmarot(true),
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
        waker.place(wx, Number.isNaN(gy) ? eye.y - EYE_HEIGHT : gy, wz, 0);
        waker.faceTowards(eye.x, eye.z);
        life.scene.add(waker.root);
        c.onEnd(() => waker.remove());
        waker.raiseHand(true);
        await c.talk({
          who: L('כהן מבית האב', 'A Kohen of the beit av'),
          by: waker,
          icon: '👋',
          text: L('"קומו, קומו! מי שרוצה לתרום את המזבח, ישכים ויטבול לפני שהממונה בא!"', '"Get up, get up! Whoever wants to clear the Mizbeach, rise and immerse before the memuneh comes!"'),
        });
        waker.raiseHand(false);
        await c.go(toImmerse, L('רדו אל המקווה, בפינה הצפונית-מערבית של בית המוקד', 'Go down to the mikveh, in the north-west corner of Beit HaMoked'), 3.5);
        const s = c.spot(toImmerse.x + (mikvehEdge ? 3 : 0), toImmerse.y - (mikvehEdge ? 2 : 0), toImmerse.z, [4, 3, 4]); // the water, before you
        await c.press(s, L('לטבול', 'Immerse'), L('לחצו E כדי לטבול במקווה', 'Press E to immerse in the mikveh'), { where: toImmerse, range: 7 });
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
        'המשמר היוצא סיים את השבוע שלו. יוצאים מהעזרה אל הר הבית והביתה, והמשמר הנכנס נשאר: הוא יפיס פיסות משלו ויקריב את התמיד של בין הערביים.',
        'The outgoing mishmar has finished its week. Out of the Azara to Har HaBayit and home, while the incoming mishmar stays: it will cast its own lots and offer the afternoon Tamid.',
      ),
      source: L('רמב"ם תמידין ומוספין ד, ט; סוכה נו ב', 'Rambam Temidin uMusafin 4:9; Sukkah 56b'),
      serve: async (c) => {
        mishmarot(true);
        const gate = S(Lo.ENE - 4, Lo.C, -90);
        c.say(L('👋 הכהנים של המשמר הנכנס נפרדים מכם: "שבת שלום, ושנזכה להיפגש בשבוע הבא שלכם!"', '👋 The Kohanim of the incoming mishmar say goodbye: "Shabbat shalom, until your next week!"'), 'note');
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
    kgWander: (c: Ctx) => k.kg.wander(c),
    life,
    w: k.w,
    ground: k.ground ?? k.w.ground,
    step,
    setOwner: (h: OwnerHook | null) => (owner = h),
    waveNazir: (c: Ctx) => wave(c, cookedShoulderModel(), cookedShoulderModel()),
    burnEimurim: (c: Ctx) => onFire(c, eimurimModel('sheep'), null, L('להקטיר את האימורים', 'Burn the eimurim')),
    lamb,
    spots: { ezratYisrael: P.ezratYisrael, nikanor: P.nikanor },
    find,
    flourBowl: () => {
      const b = bowl(0xf4efe2);
      b.scale.setScalar(1.6);
      return b;
    },
    dove: doveModel,
  });
  built.push(...korbanot, ...life2);

  // ---------- Yom Kippur (yom-kippur.ts) ----------
  const yk = yomKippur({ k, step, onFire, twoThatAreFour, holdMizrak, onKarnot, innerKarnot, karnot, parochetAt, westPool, mikveh: toImmerse });
  // ---------- erev Pesach (pesach.ts) ----------
  const ps = pesach({ k, step });
  // ---------- Beit Avtinas makes the ketoret (avtinas.ts) ----------
  const av = avtinas({ k });

  return {
    steps: [...bein, ...shabbat, ...korbanot, ...life2, ...day.steps, ...yk.steps, ...ps.steps, ...av.steps],
    reset: () => {
      reset();
      day.reset();
      yk.reset();
      ps.reset();
      av.reset();
    },
    update: (dt: number) => {
      day.update(dt);
      yk.update(dt);
      ps.update(dt);
      av.update(dt);
    },
  };
}
