import {
  Box3, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector2, Vector3,
} from 'three';
import { LambInArms, LambPose } from './lamb-hold';
import type { Label } from '../engine/interact';
import { trumpetersAt } from '../world/trumpeters';
import { leviimPlay } from '../world/crowds';
import { MIZBEACH as M, SLAUGHTER } from '../world/measurements';
import { addPerson, Crowd, people, Person, type Dress, type Place } from '../world/people';
import { bloodMark, liquid } from './blood';
import { eimurimModel } from './models';
import type { MoreKit } from './more-steps';
import type { Ctx, StepDef } from './runner';
import type { Line } from './talk';
import { Beast } from './yom-kippur';

/**
 * Scenario 4: a Yisrael brings the korban Pesach on the fourteenth of Nisan (a weekday), with
 * his chaburah, in the order of Mishnah Pesachim 5 and the Rambam (Korban Pesach 1):
 *
 *  - the lamb: a male in its first year, without a blemish (Shemot 12:5; Rambam 1:1);
 *  - the afternoon Tamid first, early on erev Pesach (slaughtered at 7½ hours, offered at 8½),
 *    and the Pesach only after its ketoret and lamps (Pesachim 5:1; Rambam 1:4);
 *  - the first group fills the Azara, the doors are locked, tekiah teruah tekiah (Pesachim 5:5;
 *    Rambam 1:11–12);
 *  - the Yisrael slaughters, a Kohen receives the blood in a mizrak without a base, it passes
 *    from Kohen to Kohen along a row all of silver or all of gold, and the one nearest the
 *    Mizbeach pours it once opposite the yesod, while the Levi'im sing Hallel (Pesachim 5:5–7;
 *    Rambam 1:11–14: "pours", shefichah);
 *  - hung on an iron hook, or on a thin smooth pole on his shoulder and his friend's, flayed,
 *    opened; the eimurim go in a vessel, are salted, and a Kohen burns them (Pesachim 5:9–10;
 *    Rambam 1:14);
 *  - the doors open, and he takes his Pesach in its hide home to Yerushalayim, to roast it and
 *    eat it at night (Rambam 1:6, 1:15). (Sitting on Har HaBayit until dark is only when the
 *    fourteenth is Shabbat: Rambam 1:17.)
 *
 * ASSUMPTIONS (the sources don't say): where in the Azara this chaburah slaughters (east of the
 * Mizbeach, north side), where the rows of Kohanim stand, and which lambs hang on the pillars of
 * Beit HaMitbachayim. The chaburah meets on Har HaBayit, by the Chulda gates (they come up from the
 * city), with the lambs they brought.
 */

export interface PesachKit {
  k: MoreKit;
  step: (id: string) => StepDef;
}

const WOOL = 0xe8e0cf;

export function pesach(y: PesachKit): { steps: StepDef[]; reset: () => void; update: (dt: number) => void } {
  const { k, step } = y;
  const { life, L, S, props, y0, cx, cz } = k;
  const Lo = k.w.layout;
  const ground = k.ground ?? k.w.ground;
  const floorAt = (x: number, z: number, fallback = y0) => {
    const g = ground(x, z);
    return Number.isNaN(g) ? fallback : g;
  };
  const W = (o: StepDef): StepDef => o;

  // ---------- people ----------
  const extra: Person[] = [];
  const person = (dress: Dress, x: number, z: number, yaw: number, seed: number, lod = true): Person => {
    const p = addPerson(new Person(dress, seed, lod));
    p.ground = ground;
    p.place(x, floorAt(x, z), z, yaw);
    life.scene.add(p.root);
    extra.push(p);
    return p;
  };
  const dropPeople = (list: Person[]) => {
    for (const p of list) {
      if (p.held) {
        p.held.removeFromParent();
        p.held = null;
      }
      p.remove();
      const i = extra.indexOf(p);
      if (i >= 0) extra.splice(i, 1);
    }
    list.length = 0;
  };
  const HEAD: Label = L('יהודה, ראש החבורה', 'Yehudah, the head of the chaburah');
  /** He stands with the chaburah, or walks with you (guide-kohen.ts). */
  const headNow = () => chaburah[0] ?? [...people].find((p) => p.root.name === 'guide-kohen' && p.root.parent);
  const head = (text: Label): Line => ({ who: HEAD, by: headNow(), icon: '🧔', text });
  const leviim = (text: Label): Line => ({ who: L('הלויים על הדוכן', 'The Levi\'im on the Duchan'), icon: '🎵', text });
  const kohen = (text: Label, by?: Person): Line => ({ who: L('כהן', 'A Kohen'), by, icon: '🤍', text });

  // ---------- places ----------
  const mzN = cz - M.base / 2; // the Mizbeach's north side (the yesod runs along it)
  // the chaburah meets on Har HaBayit inside the Chulda gates (south wall, z = 250)
  const startX = 30;
  const startZ = Math.max(Lo.ZS + 25, Math.min(215, (Lo.soreg.z1 + 250) / 2));
  k.w.points['pesach-start'] = { x: startX, z: startZ, yaw: 0 };
  const meet = S(startX, startZ - 4, 0, 0);
  // watching the Tamid: Ezrat Nashim, before the steps of Sha'ar Nikanor
  const nikanorWatch = S(Lo.ENW + 7, Lo.C + 3, 90, floorAt(Lo.ENW + 7, Lo.C + 3));
  // the rows of Kohanim: from the Mizbeach's north side, near its east end, out to the north-east
  const rowAt = (row: 0 | 1, i: number) => ({ x: cx + 13.5 - row * 2.6 + i * 1.2, z: mzN - 1.4 - i * 1.3 });
  const ROW = 5;
  const first = rowAt(0, ROW - 1);
  const lambAt = { x: first.x + 1.4, z: first.z - 1.5 };
  const shSpot = S(lambAt.x + 3, lambAt.z - 0.4, 95, y0);
  /** The two Kohanim with the trumpets, before you as you stand with your Pesach (ASSUMPTION: their place). */
  const blowers = [-2, -4.2].map((dz) => ({ x: shSpot.x - 10, z: shSpot.z + dz, yaw: 10 }));
  // the pole: you and your friend, east of where you slaughtered
  const poleSpot = S(lambAt.x + 3.2, lambAt.z - 5, 90, y0);
  const friendAt = { x: poleSpot.x - 3.4, z: poleSpot.z };
  const poleY = y0 + 2.3;
  const yesodTop = y0 + M.yesodHeight;
  const pourAt = (row: 0 | 1) => new Vector3(rowAt(row, 0).x, yesodTop + 0.25, mzN + 1.02);
  // Beit HaMitbachayim: the pillars with hooks, north of the tables (vessels.ts)
  const pillarsZ = mzN - SLAUGHTER.toRings - SLAUGHTER.rings - SLAUGHTER.tablesDepth - SLAUGHTER.mitbachayim / 2;
  // out through Sha'ar Nikanor and Ezrat Nashim, across Har HaBayit to the Chulda gate
  const outSpot = S(startX, 238, 180, 0);

  // ---------- things ----------
  const silver = new MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.25, side: DoubleSide });
  const gold = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3, side: DoubleSide });
  const bloodMat = new MeshStandardMaterial({ color: 0x5a0709, roughness: 0.3 });
  /** A mizrak with no base: a round bottom, so it can't be put down and the blood can't set (Pesachim 5:5). */
  const mizrak = (metal: MeshStandardMaterial, full = false): Group => {
    const g = new Group();
    const pts = [new Vector2(0.001, 0), new Vector2(0.12, 0.03), new Vector2(0.2, 0.1), new Vector2(0.24, 0.2), new Vector2(0.25, 0.26)];
    g.add(new Mesh(new LatheGeometry(pts, 20), metal));
    const b = new Mesh(new CylinderGeometry(0.22, 0.22, 0.02, 20), bloodMat);
    b.name = 'blood';
    b.position.y = 0.2;
    b.visible = full;
    g.add(b);
    g.traverse((o) => (o.userData.collision = 'none'));
    return g;
  };
  /** The magis, a bowl for the eimurim (Pesachim 5:10). */
  const magis = new Group();
  {
    const pts = [new Vector2(0.001, 0), new Vector2(0.3, 0.02), new Vector2(0.42, 0.12), new Vector2(0.45, 0.18)];
    magis.add(new Mesh(new LatheGeometry(pts, 24), new MeshStandardMaterial({ color: 0xb08a5a, metalness: 0.9, roughness: 0.35, side: DoubleSide })));
    const fat = eimurimModel('sheep', false); // with the alyah: the Pesach is a lamb or a kid; here a lamb
    fat.name = 'eimurim';
    fat.position.y = 0.03;
    fat.visible = false;
    magis.add(fat);
    magis.traverse((o) => (o.userData.collision = 'none'));
  }
  /** A thin smooth pole for hanging, when every hook is taken (Pesachim 5:9). */
  const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 3.6, 10), new MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.45 }));
  pole.rotation.z = Math.PI / 2;
  pole.userData.collision = 'none';
  pole.visible = false;
  props.add(pole);
  /** The hide, flayed off whole, hanging beside it; it goes home with the Pesach (Rambam 1:6). */
  const hide = new Beast('lamb', ground);
  hide.root.scale.set(1, 1, 0.12);
  props.add(hide.root);
  /** The Pesach wrapped in its hide, over the shoulder. */
  const bundle = (): Group => {
    const g = new Group();
    const wool = new Mesh(new SphereGeometry(1, 16, 12), new MeshStandardMaterial({ color: WOOL, roughness: 0.95 }));
    wool.scale.set(0.75, 0.3, 0.3);
    g.add(wool);
    const legM = new MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.8 });
    for (const s of [-1, 1]) {
      const leg = new Mesh(new CylinderGeometry(0.04, 0.03, 0.4, 6), legM);
      leg.position.set(s * 0.62, -0.12, 0.08);
      leg.rotation.z = s * 0.8;
      g.add(leg);
    }
    g.traverse((o) => (o.userData.collision = 'none'));
    return g;
  };
  // The blood poured opposite the yesod. A great many korbanot are poured here one after another, so
  // it is a great deal of blood: on the wall, over the whole width of the yesod, and running down its side.
  // ASSUMPTION: how far it spreads (about 6 amot, along the two rows' places) and how high (about 2).
  const pouredBlood = (n: number, seed: number) => {
    const west = cx + 8.8;
    const east = cx + M.base / 2 - 1; // the end of the wall above the yesod
    const at = (i: number, size: number) => west + size / 2 + ((i + 0.5) / n) * (east - west - size);
    const out: ReturnType<typeof bloodMark>[] = [];
    for (let i = 0; i < n; i++) {
      const v = i * 3 + seed;
      const wall = 1.5 + (v % 4) * 0.3;
      const pool = 1.05;
      const side = 0.95;
      const along = 2; // on the yesod it runs together, lengthwise
      const [onWall, onYesod, onSide] = [
        bloodMark(new Vector3(at(i, wall), yesodTop + wall * 0.42, mzN + 1), new Vector3(0, 0, -1), wall, v % 5),
        bloodMark(new Vector3(at(i, pool * along), yesodTop + 0.01, mzN + 0.5), new Vector3(0, 1, 0), pool, (v + 1) % 5),
        bloodMark(new Vector3(at(i, side * along), yesodTop - side / 2, mzN), new Vector3(0, 0, -1), side, (v + 2) % 5),
      ];
      onYesod.scale.x = onSide.scale.x = along;
      (onYesod.material as MeshStandardMaterial).roughness = 0.8; // in full sun a wet shine turns it pink
      out.push(onWall, onYesod, onSide);
    }
    props.add(...out);
    return out;
  };
  const othersBlood = pouredBlood(5, 0); // from those who poured before you
  const moreBlood = pouredBlood(7, 1); // yours, and those who go on after it
  const marks = [...othersBlood, ...moreBlood];

  // ---------- the lambs ----------
  const lamb = new Beast('lamb', ground); // yours
  lamb.speed = 3.6;
  props.add(lamb.root);
  const others = [new Beast('lamb', ground), new Beast('ayil', ground)]; // the chaburah's choice of two more: a ewe and a ram
  for (const b of others) props.add(b.root);
  // the hanging lambs of the others, on the pillars' hooks
  const hung = Array.from({ length: 6 }, () => new Beast('lamb', ground));
  for (const b of hung) props.add(b.root);
  // lambs with the people of the first group
  const crowdLambs = Array.from({ length: 10 }, () => new Beast('lamb', ground));
  for (const b of crowdLambs) props.add(b.root);
  const allBeasts = [lamb, ...others, ...hung, ...crowdLambs];

  /** The Levi'im sing the Hallel (and play) while the Pesach is slaughtered (Pesachim 5:7). */
  let wasEverywhere = false;
  const hallel = (on: boolean) => {
    leviimPlay(on);
    const m = life.music;
    if (!m || m.hallel === on) return;
    if (on) {
      m.stop(true);
      wasEverywhere = m.everywhere;
      m.everywhere = true; // heard all over the Azara
      m.hallel = true;
      m.start();
    } else {
      m.stop();
      m.hallel = false;
      m.everywhere = wasEverywhere;
    }
  };
  /** The Levi'im reach the end of the Hallel ("Hodu") and begin it again (Pesachim 5:7), if they are singing. */
  const hallelAgain = async (c: Ctx) => {
    const m = life.music;
    if (!m?.hallel || !m.isPlaying) return;
    m.stop(true);
    m.start(m.psalm().verses.length - 1);
    const until = performance.now() + 14000; // no longer than this, even where there is no sound
    await c.until(() => !m.isPlaying || performance.now() > until);
    if (!m.hallel) return;
    m.stop(true);
    m.start();
  };
  /** Lay a slaughtered lamb on its side on the floor. */
  const layDown = (b: Beast) => {
    const r = b.root;
    r.rotation.order = 'YXZ'; // the roll is about its own length (its head is along +X)
    r.rotation.x = Math.PI / 2;
    r.rotation.z = 0;
    r.updateMatrixWorld(true);
    const box = new Box3().setFromObject(r);
    r.position.y += floorAt(r.position.x, r.position.z, r.position.y) - box.min.y;
  };
  const standUp = (b: Beast) => {
    b.root.rotation.set(0, b.root.rotation.y, 0, 'XYZ');
  };
  /** Hang a lamb by its hind legs, head down, from a point (body along the pole's side). */
  const hang = (b: Beast, at: Vector3, yaw: number) => {
    b.place(at.x, at.z, yaw);
    b.root.position.y = at.y - 0.25;
    b.root.rotation.set(0, (yaw * Math.PI) / 180, 0);
    b.root.rotateZ(-Math.PI / 2);
  };
  /** The lamb flayed: no wool, the meat showing. */
  const flay = (b: Beast, on: boolean) => {
    b.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (!m.userData.woolMat) m.userData.woolMat = m.material;
      if (on) {
        m.userData.meatMat ??= new MeshStandardMaterial({ color: 0xa34a40, roughness: 0.55 });
        m.material = m.userData.meatMat;
      } else m.material = m.userData.woolMat;
    });
  };

  /** You carry the lamb in your arms (people carried their Pesach: Pesachim 6:1). */
  const lambBody = lamb.root.children[0];
  const inArms = new LambInArms(life, lamb.root, new LambPose(lambBody));
  /** Out of your arms and onto the floor before you; it walks the last steps to its place. */
  const setDown = () => {
    if (!inArms.held) return;
    const p = lamb.root.position.clone();
    const yaw = (lamb.root.rotation.y * 180) / Math.PI;
    inArms.release();
    lamb.place(p.x, p.z, yaw);
  };

  // ---------- the first group ----------
  let kat: Crowd | null = null;
  const katPlaces = (): Place[] => {
    const out: Place[] = [];
    let s = 17;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const near = (x: number, z: number, p: { x: number; z: number }, r: number) => Math.hypot(x - p.x, z - p.z) < r;
    for (let x = cx - 14; x < Lo.xYisrael - 1.5; x += 2.3) {
      for (let z = Lo.ZN + 4; z < Lo.ZS - 4; z += 2.3) {
        const jx = x + (rnd() - 0.5) * 1.2;
        const jz = z + (rnd() - 0.5) * 1.2;
        if (Math.abs(jx - cx) < M.base / 2 + 3 && Math.abs(jz - cz) < M.base / 2 + 3) continue; // the Mizbeach
        if (Math.abs(jx - cx) < M.kevesh.width / 2 + 3 && jz > cz && jz < cz + M.base / 2 + M.kevesh.length + 3) continue; // the kevesh
        if (near(jx, jz, lambAt, 6) || near(jx, jz, poleSpot, 5) || near(jx, jz, rowAt(1, 2), 5) || near(jx, jz, rowAt(0, 2), 4)) continue;
        if (rnd() > 0.55) continue;
        const toward = (Math.atan2(-(cz - jz), cx - jx) * 180) / Math.PI;
        out.push({ x: jx, y: floorAt(jx, jz), z: jz, yaw: toward + (rnd() - 0.5) * 60, dress: 'yisrael' });
      }
    }
    // spread over the whole Azara (a shuffle, then as many as the Azara holds here)
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out.slice(0, 110);
  };
  const showKat = (on: boolean) => {
    if (on && !kat) {
      kat = new Crowd('pesach-kat', katPlaces(), [], 41);
      life.scene.add(kat.group);
    }
    if (kat) kat.group.visible = on;
    // a lamb with some of them
    crowdLambs.forEach((b, i) => {
      if (!on) return b.hide();
      const a = (i / crowdLambs.length) * Math.PI * 2;
      const x = i % 2 ? cx + 22 + Math.cos(a) * 4 : cx - 8 + i * 3;
      const z = i % 2 ? Lo.C + 20 + Math.sin(a) * 6 : Lo.ZN + 10 + (i % 3) * 2;
      b.place(x, z, (i * 67) % 360);
    });
  };
  const nikanor = () => life.doors.filter((d) => d.pair === 'gate-nikanor');
  const lockAzara = (shut: boolean) => {
    for (const d of nikanor()) if (d.isOpen === shut) d.set(!shut);
  };

  // the two rows of Kohanim, each with its mizrakim: all silver, or all gold (Pesachim 5:5)
  const rows: Person[][] = [[], []];
  const showRows = (on: boolean) => {
    if (!on) {
      dropPeople(rows[0]);
      dropPeople(rows[1]);
      return;
    }
    if (rows[0].length) return;
    for (const row of [0, 1] as const) {
      for (let i = 0; i < ROW; i++) {
        const at = rowAt(row, i);
        const p = k.helpers.kohen(at.x, at.z, 0, 300 + row * 10 + i, true);
        extra.push(p);
        // the one nearest the Mizbeach faces it; the others face along the row
        if (i === 0) p.faceTowards(at.x, mzN + 2);
        else p.faceTowards(rowAt(row, i - 1).x, rowAt(row, i - 1).z);
        k.helpers.inHand(p, mizrak(row === 0 ? silver : gold));
        p.holdUp();
        rows[row].push(p);
      }
    }
    // the first of your row turns to you
    rows[0][ROW - 1].faceTowards(lambAt.x, lambAt.z);
  };

  // ---------- helpers ----------
  /** Fade to dark and back, saying what happened while it was dark. */
  const veil = async (c: Ctx, text: Label, ms = 3000) => {
    const v = document.createElement('div');
    v.style.cssText = 'position:fixed;inset:0;background:#05060c;opacity:0;transition:opacity 1.2s;z-index:15;pointer-events:none;';
    document.body.append(v);
    requestAnimationFrame(() => (v.style.opacity = '1'));
    c.say(text, 'note');
    try {
      await c.sleep(ms);
    } finally {
      v.style.opacity = '0';
      window.setTimeout(() => v.remove(), 1300);
    }
  };
  /** The chaburah: the head and two more, standing by you. */
  const chaburah: Person[] = [];
  const showChaburah = (x: number, z: number, faceX: number, faceZ: number) => {
    dropPeople(chaburah);
    for (let i = 0; i < 3; i++) {
      const p = person('yisrael', x + (i - 1) * 1.6, z, 0, 260 + i, i > 0);
      p.faceTowards(faceX, faceZ);
      chaburah.push(p);
    }
  };
  /** Move the bowl from one Kohen's hand to the next. */
  const pass = (from: Person, to: Person) => {
    const b = from.held;
    from.held = null;
    to.held = b;
  };

  // ---------- the steps ----------
  const BEIN = ['ba-kiyor', 'ba-lamb', 'ba-shechita', 'ba-ketoret', 'ba-neirot', 'ba-evarim', 'ba-haktarah'];
  const tamidDone = () => {
    for (const id of BEIN) step(id).result?.();
  };
  const lambReady = () => {
    if (!lamb.root.visible) {
      standUp(lamb);
      lamb.place(lambAt.x, lambAt.z, 90);
    }
  };

  const steps: StepDef[] = [
    W({
      id: 'p-bechirah',
      title: L('בוחרים שה לפסח', 'Choosing a lamb for the Pesach'),
      about: L(
        'ארבעה עשר בניסן, אחרי חצות היום. אתם ואנשי החבורה שלכם נמניתם יחד על פסח אחד, ותאכלו אותו יחד בלילה. מביאים שה מן הכבשים או מן העזים: זכר, בן שנה, ותמים, בלי שום מום. ואסור שיהיה לכם חמץ ברשותכם כששוחטים את הפסח.',
        'The fourteenth of Nisan, after midday. You and the people of your chaburah are counted together on one Pesach, and you will eat it together tonight. It is a lamb or a kid: a male, in its first year, and whole, without any blemish. And you must have no chametz of your own when the Pesach is slaughtered.',
      ),
      source: L('שמות יב, ה; רמב"ם קרבן פסח א, א, ה', 'Shemot 12:5; Rambam Korban Pesach 1:1, 5'),
      yisrael: async (c) => {
        showChaburah(meet.x + 5, meet.z - 7, meet.x, meet.z);
        // the male lamb, a ewe, and a big old ram
        const lambs = [lamb, ...others];
        lambs.forEach((b, i) => b.place(meet.x - 3.4 + i * 2.4, meet.z - 7, 200 + (i - 1) * 30));
        await c.go(meet, L('לכו אל אנשי החבורה שלכם, ליד שערי חולדה', 'Go to the people of your chaburah, by the Chulda gates'), 4);
        chaburah[0].raiseHand(true);
        await c.talk([
          head(L('חג שמח! הבאנו שלושה שיים מהעדר. בחר אתה את הפסח שלנו: אתה תשחט אותו היום.', 'Chag sameach! We brought three from the flock. You choose our Pesach: you will slaughter it today.')),
          head(L('ושרפנו כבר את החמץ, כן? אסור שיהיה לאחד מאיתנו חמץ כששוחטים את הפסח.', 'And we burned the chametz already, yes? None of us may have chametz when the Pesach is slaughtered.')),
        ]);
        chaburah[0].raiseHand(false);
        const pick = await c.ask(head(L('איזה מהם כשר לפסח?', 'Which of them is fit for the Pesach?')), [
          { id: 'ewe', label: L('הכבשה, הנקבה, היא הכי שמנה', 'The ewe, the female: she is the fattest') },
          { id: 'ok', label: L('הטלה הזכר, בן השנה, שאין בו מום', 'The male lamb in its first year, with no blemish') },
          { id: 'ram', label: L('האיל הגדול, בן שלוש', 'The big ram, three years old') },
        ]);
        await c.talk(
          head(
            pick === 'ok'
              ? L('נכון! "שה תמים זכר בן שנה". בדקנו אותו: אין בו שום מום.', 'Right! "A lamb without blemish, a male in its first year". We checked it: there is no blemish on it.')
              : L('לא. הפסח הוא רק זכר, ורק בן שנה: "שה תמים זכר בן שנה". קח את הטלה הזה, בדקנו אותו ואין בו מום.', 'No. The Pesach is only a male, and only in its first year: "a lamb without blemish, a male in its first year". Take this lamb: we checked it and it has no blemish.'),
          ),
        );
        await c.press(lamb.root, L('לקחת את הטלה', 'Take the lamb'), L('הביטו בטלה הזכר ולחצו E', 'Look at the male lamb and press E'), { where: meet, range: 9, hit: [1.6, 1.8, 1.6] });
        for (const b of others) b.hide();
        inArms.lift();
        c.chime(0.2, 'take');
        c.say(L('🐑 זה הפסח שלכם. אתם נושאים אותו בידיים', '🐑 This is your Pesach. You carry it in your arms'), 'done');
        await c.sleep(1200);
      },
      result: () => {
        for (const b of others) b.hide();
        if (!inArms.held) inArms.lift(true);
        trumpetersAt(blowers, true); // (far from here: there before you come)
      },
    }),
    W({
      id: 'p-tamid',
      title: L('קודם התמיד של בין הערביים', 'First, the afternoon Tamid'),
      about: L(
        'בכל יום שוחטים את תמיד של בין הערביים בשמונה שעות וחצי. בערב פסח מקדימים: שוחטים אותו בשבע וחצי ומקריבים בשמונה וחצי, כדי שיהיה זמן לכל הפסחים. את הפסח שוחטים רק אחרי התמיד, אחרי הקטורת והדלקת הנרות.',
        'Every day the afternoon Tamid is slaughtered at eight and a half hours. On erev Pesach it is earlier: slaughtered at seven and a half and offered at eight and a half, so there is time for all the Pesachim. The Pesach is slaughtered only after the Tamid, after its ketoret and the lamps.',
      ),
      source: L('פסחים ה, א; רמב"ם קרבן פסח א, ד', 'Pesachim 5:1; Rambam Korban Pesach 1:4'),
      yisrael: async (c) => {
        if (!inArms.held) inArms.lift(true);
        await c.go(nikanorWatch, L('עלו עם החבורה לעזרת הנשים, אל מול שער ניקנור', 'Go up with the chaburah to Ezrat Nashim, before Sha\'ar Nikanor'), 4);
        dropPeople(chaburah); // the head of the chaburah walks with you now (guide-kohen.ts)
        await c.talk(head(L('מכאן רואים את המזבח. קודם מקריבים את התמיד של בין הערביים, ורק אחריו את הפסחים.', 'From here you can see the Mizbeach. First the afternoon Tamid is offered, and only after it the Pesachim.')));
        await veil(c, L('⏳ הכהנים שחטו את התמיד וזרקו את דמו, הקטירו את הקטורת והדליקו את הנרות, והעלו את האיברים על המזבח', '⏳ The Kohanim slaughtered the Tamid and threw its blood, offered the ketoret and lit the lamps, and put the parts on the Mizbeach'), 3600);
        tamidDone();
        c.say(L('✅ התמיד הוקרב. עכשיו זמן הפסח!', '✅ The Tamid has been offered. Now it is time for the Pesach!'), 'done');
        await c.sleep(1500);
      },
      result: () => tamidDone(),
    }),
    W({
      id: 'p-kat',
      title: L('הכת הראשונה נכנסת', 'The first group goes in'),
      about: L(
        'את הפסח שוחטים בשלוש כיתות, ובכל כת לפחות שלושים איש: "קהל, עדה וישראל". הכת הראשונה נכנסת עד שהעזרה מתמלאת, ונועלים את דלתות העזרה. הכהנים תוקעים: תקיעה, תרועה, תקיעה. הכהנים עומדים בשורות, ובידיהם מזרקים: שורה כולה של כסף ושורה כולה של זהב, ולא מערבבים, כדי שיהיה יפה.',
        'The Pesach is slaughtered in three groups, at least thirty people in each: "the assembly, the congregation and Israel". The first group goes in until the Azara is full, and the doors of the Azara are locked. The Kohanim blow tekiah, teruah, tekiah. The Kohanim stand in rows holding mizrakim: a row all of silver and a row all of gold, never mixed, so it is beautiful.',
      ),
      source: L('פסחים ה, ה; רמב"ם קרבן פסח א, ט, יא–יג', 'Pesachim 5:5; Rambam Korban Pesach 1:9, 11–13'),
      yisrael: async (c) => {
        if (!inArms.held) inArms.lift(true);
        k.allowAzara(true);
        lockAzara(false);
        // the people of the first group go in with you
        const walkers: Person[] = [];
        c.onEnd(() => dropPeople(walkers));
        for (let i = 0; i < 8; i++) {
          const p = person('yisrael', Lo.AE + 4 + (i % 4) * 1.6, Lo.C - 3 + Math.floor(i / 4) * 2.2 + (i % 2), 180, 400 + i);
          walkers.push(p);
          void p.walkTo(cx + 22 + (i % 4) * 2, Lo.C - 14 + Math.floor(i / 4) * 4 + i);
        }
        showRows(true);
        await c.go(shSpot, L('היכנסו עם הכת הראשונה דרך שער ניקנור אל העזרה, אל המקום שליד שורת הכהנים, צפונית־מזרחית למזבח', 'Go in with the first group through Sha\'ar Nikanor into the Azara, to the place by the row of Kohanim, north-east of the Mizbeach'), 3);
        setDown();
        lamb.walkTo(lambAt.x, lambAt.z);
        showKat(true);
        await c.sleep(800);
        lockAzara(true);
        c.say(L('🚪 העזרה מלאה. נעלו את דלתות העזרה', '🚪 The Azara is full. The doors of the Azara are locked'), 'note');
        await c.sleep(1600);
        k.trumpets();
        await c.talk(kohen(L('תקיעה, תרועה, תקיעה! מי ששוחט, אני מקבל את הדם במזרק. אין לו שוליים, כדי שלא נניח אותו והדם לא יקרוש.', 'Tekiah, teruah, tekiah! Whoever slaughters, I receive the blood in the mizrak. It has no base, so we never put it down and the blood does not set.'), rows[0][ROW - 1]));
      },
      result: () => {
        if (inArms.held) {
          inArms.release();
          lamb.hide(); // (lambReady puts it in its place)
        }
        k.allowAzara(true);
        showRows(true);
        showKat(true);
        lockAzara(true);
        lambReady();
      },
    }),
    W({
      id: 'p-shechita',
      title: L('השחיטה, והדם עובר מיד ליד', 'The shechita, and the blood passed hand to hand'),
      about: L(
        'ישראל שוחט, והכהן מקבל את הדם. הוא נותן את המזרק לחברו, וחברו לחברו, כדי שרבים יעסקו במצווה, עד הכהן הקרוב למזבח, והוא שופך אותו שפיכה אחת כנגד היסוד. המלא עובר קדימה והריק חוזר. כל הזמן הלויים קוראים את ההלל: אם גמרו, שונים, ואם שנו, משלשים. ועל כל קריאה תוקעים תקיעה, תרועה, תקיעה.',
        'A Yisrael slaughters and the Kohen receives the blood. He hands the mizrak to his fellow, and he to his fellow, so that many share in the mitzvah, up to the Kohen nearest the Mizbeach, who pours it once opposite the yesod. The full one goes forward and the empty one comes back. All the while the Levi\'im read the Hallel: if they finish, they repeat it, and if they repeat it, a third time. And at each reading the trumpets blow tekiah, teruah, tekiah.',
      ),
      source: L('פסחים ה, ו–ז; רמב"ם קרבן פסח א, יא–יד', 'Pesachim 5:6–7; Rambam Korban Pesach 1:11–14'),
      yisrael: async (c) => {
        k.allowAzara(true);
        showRows(true);
        showKat(true);
        lambReady();
        hallel(true);
        c.onEnd(() => hallel(false));
        c.talk(leviim(L('"הללויה! הללו עבדי ה׳, הללו את שם ה׳"', '"Halleluyah! Praise, servants of Hashem, praise the Name of Hashem"'))).catch(() => undefined); // said while you go on
        othersBlood.forEach((m, i) => m.show(1500 + i * 500)); // the others' korbanot are being poured already
        const receiver = rows[0][ROW - 1];
        await c.press(lamb.root, L('שחיטה', 'Shechita'), L('הביטו בפסח שלכם ולחצו E כדי לשחוט אותו', 'Look at your Pesach and press E to slaughter it'), { where: shSpot, range: 6, hit: [1.6, 1.8, 1.6] });
        // you slaughter, and the Kohen holds his mizrak to the neck and receives the blood
        const bowl = receiver.held!;
        const caught = mizrak(silver);
        bowl.visible = false;
        try {
          await k.shechita.act(c, { animal: lamb.root, floor: lamb.root.position.y, receiver: { bowl: caught, to: bowl.getWorldPosition(new Vector3()) } });
        } finally {
          bowl.visible = true;
        }
        bowl.getObjectByName('blood')!.visible = true;
        await c.talk(kohen(L('קיבלתי! עכשיו הוא עובר משורה לשורה.', 'Received! Now it passes along the row.'), receiver));
        // from hand to hand, up to the one by the Mizbeach; each gives his empty one back
        for (let i = ROW - 1; i > 0; i--) {
          pass(rows[0][i], rows[0][i - 1]);
          rows[0][i].held = mizrak(silver);
          life.scene.add(rows[0][i].held!);
          c.chime(0.15, 'place', false);
          await c.sleep(650);
        }
        const last = rows[0][0];
        const from = last.held!.getWorldPosition(new Vector3()).add(new Vector3(0, 0.2, 0));
        await liquid(life, from, pourAt(0), {
          color: 0x5a0709, ms: 420, arc: 0.15, width: 0.035, hold: 900, drops: 8, splash: 14,
          normal: new Vector3(0, 0, -1),
          onLand: () => {
            moreBlood.forEach((m, i) => m.show(400 + i * 120));
            c.chime(0.2, 'pour', false);
          },
        });
        last.held!.getObjectByName('blood')!.visible = false;
        c.say(L('🩸 הדם נשפך שפיכה אחת כנגד היסוד', '🩸 The blood was poured once, opposite the yesod'), 'done');
        await c.sleep(800);
        k.trumpets();
        await hallelAgain(c); // the parchment shows the verse they sing
        await c.talk(head(L('הם כבר גמרו את ההלל ומתחילים שוב. כמה הרבה אנשים!', 'They have finished the Hallel and are starting again. So many people!')));
        hallel(false);
      },
      result: () => {
        hallel(false);
        trumpetersAt(null);
        for (const m of marks) if (!m.visible) m.show(1);
        // it lies where it was slaughtered until you hang it to flay it
        lambReady();
        if (Math.abs(lamb.root.rotation.x) < 1) layDown(lamb);
      },
    }),
    W({
      id: 'p-hafshatah',
      title: L('תלייה, הפשטה ואימורים', 'Hanging, flaying and the eimurim'),
      about: L(
        'בכותלים ובעמודים היו קבועים ווים של ברזל לתלות עליהם ולהפשיט. מי שלא מצא מקום, היו שם מקלות דקים וחלקים: מניח על כתפו ועל כתף חברו, תולה ומפשיט. מפשיטים את כולו, קורעים, מנקים את הקרביים, ומוציאים את האימורים: החלב, שתי הכליות, היותרת שעל הכבד והאליה. נותנים אותם בכלי, מולחים, והכהן מקטיר אותם על המזבח.',
        'Iron hooks were fixed in the walls and the pillars to hang it and flay it. Whoever found no place used the thin smooth poles there: he rests it on his shoulder and his friend\'s, hangs it and flays it. The whole hide is taken off, it is opened, the innards are cleaned, and the eimurim are taken out: the fat, the two kidneys, the lobe on the liver and the tail. They go in a vessel, are salted, and the Kohen burns them on the Mizbeach.',
      ),
      source: L('פסחים ה, ט–י; רמב"ם קרבן פסח א, יד; ויקרא ג, ט–י', 'Pesachim 5:9–10; Rambam Korban Pesach 1:14; Vayikra 3:9–10'),
      yisrael: async (c) => {
        k.allowAzara(true);
        showKat(true);
        // the hooks are all taken: other people's lambs hang on the pillars
        hung.forEach((b, i) => hang(b, new Vector3(cx - 14 + i * 4 + (i % 2 ? 0.9 : -0.9), y0 + 4, pillarsZ + (i % 2 ? 0.5 : -0.5)), 90));
        const friend = person('yisrael', friendAt.x, friendAt.z, 0, 262, false);
        friend.faceTowards(poleSpot.x, poleSpot.z);
        const kohenM = k.helpers.kohen(poleSpot.x - 1.6, poleSpot.z + 2, 90, 330, false);
        extra.push(kohenM);
        c.onEnd(() => dropPeople([friend, kohenM]));
        await c.talk(head(L('כל הווים בעמודים כבר תפוסים. קח מקל עם החבר שלנו, ותלו אותו ביניכם.', 'All the hooks on the pillars are taken. Take a pole with our friend, and hang it between you.')));
        await c.go(poleSpot, L('לכו אל החבר שמחזיק את המקל, מזרחה מהמקום ששחטתם', 'Go to the friend holding the pole, east of where you slaughtered'), 2.5);
        const mid = new Vector3((poleSpot.x + friendAt.x) / 2, poleY, poleSpot.z);
        pole.position.set(mid.x - 0.3, poleY, mid.z);
        pole.visible = true;
        friend.faceTowards(poleSpot.x, poleSpot.z);
        await c.press(pole, L('לתלות את הפסח', 'Hang the Pesach'), L('הניחו את המקל על הכתף ולחצו E כדי לתלות עליו את הפסח', 'Rest the pole on your shoulder and press E to hang the Pesach on it'), { where: poleSpot, range: 6, hit: [4.2, 0.6, 0.6] });
        hang(lamb, mid, 90);
        flay(lamb, false);
        c.chime(0.2, 'take');
        const lambHit = () => lamb.root;
        await c.press(lambHit(), L('להפשיט', 'Flay'), L('הפשיטו את כל העור: הביטו בפסח ולחצו E', 'Take off the whole hide: look at the Pesach and press E'), { where: poleSpot, range: 6, hit: [1, 2, 1] });
        flay(lamb, true);
        hang(hide, new Vector3(mid.x - 1, poleY, mid.z), 90);
        c.chime(0.2, 'take');
        c.say(L('העור הופשט כולו. הוא הולך איתכם הביתה, עם הפסח', 'The whole hide is off. It goes home with you, with the Pesach'), 'note');
        await c.sleep(900);
        k.helpers.inHand(kohenM, magis);
        kohenM.holdUp();
        kohenM.faceTowards(poleSpot.x, poleSpot.z);
        await c.press(lambHit(), L('להוציא את האימורים', 'Take out the eimurim'), L('קרעו, נקו את הקרביים, והוציאו את האימורים אל המגיס שבידי הכהן', 'Open it, clean the innards, and take the eimurim out into the magis the Kohen holds'), { where: poleSpot, range: 6, hit: [1, 2, 1] });
        magis.getObjectByName('eimurim')!.visible = true;
        c.chime(0.2, 'place');
        await c.sleep(500);
        c.chime(0.2, 'salt', false);
        await c.talk(kohen(L('החלב, שתי הכליות, היותרת והאליה. מלחתי אותם, ואני מעלה אותם עכשיו על המזבח.', 'The fat, the two kidneys, the lobe and the tail. I have salted them, and now I take them up onto the Mizbeach.'), kohenM));
        // round the east side of the Mizbeach, to the foot of the kevesh
        void kohenM.walkTo(cx + M.base / 2 + 3, cz).then(() => kohenM.walkTo(cx + 4, cz + M.base / 2 + M.kevesh.length + 2));
        await c.sleep(2500);
        c.chime(0.25, 'sizzle', false);
        c.say(L('🔥 הכהן הקטיר את האימורים על המזבח', '🔥 The Kohen burned the eimurim on the Mizbeach'), 'done');
        await c.sleep(1200);
      },
      result: () => {
        pole.visible = false;
        hide.hide();
        lamb.hide();
        flay(lamb, false);
        magis.removeFromParent();
        magis.getObjectByName('eimurim')!.visible = false;
      },
    }),
    W({
      id: 'p-yetziah',
      title: L('יוצאים עם הפסח בעורו', 'Out, with the Pesach in its hide'),
      about: L(
        'כשהכת גמרה להקריב, פותחים את דלתות העזרה. הכת הראשונה יוצאת והשנייה נכנסת, ואחריה השלישית, וכמעשה הראשונה כך הן עושות. כל אחד לוקח את הפסח שלו עם העור, ומביא אותו לביתו בירושלים, לצלות אותו ולאכול בלילה. (רק כשערב פסח חל בשבת יושבים עם הפסחים בהר הבית עד שתחשך.)',
        'When the group has finished offering, the doors of the Azara are opened. The first group goes out and the second comes in, and then the third, and they do as the first did. Each one takes his Pesach with its hide and brings it to his house in Yerushalayim, to roast it and eat it at night. (Only when erev Pesach is Shabbat do they sit with their Pesachim on Har HaBayit until dark.)',
      ),
      source: L('רמב"ם קרבן פסח א, ו, טו, יז; פסחים ה, ז, י', 'Rambam Korban Pesach 1:6, 15, 17; Pesachim 5:7, 10'),
      yisrael: async (c) => {
        k.allowAzara(true);
        c.onEnd(() => k.allowAzara(false));
        c.carry(bundle(), { position: new Vector3(0.45, -0.2, -0.55), rotation: [0, 0.4, 0] });
        c.say(L('🐑 עטפתם את הפסח בעורו ושמתם אותו על הכתף', '🐑 You wrapped the Pesach in its hide and put it on your shoulder'), 'note');
        await c.sleep(1200);
        lockAzara(false);
        showRows(false);
        showKat(false);
        c.say(L('🚪 פתחו את דלתות העזרה. הכת הראשונה יוצאת, והשנייה נכנסת', '🚪 The doors of the Azara are open. The first group goes out and the second comes in'), 'note');
        k.allowAzara(false);
        await c.go(outSpot, L('צאו דרך שער ניקנור ועזרת הנשים, וחצו את הר הבית אל שער חולדה, אל העיר', 'Go out through Sha\'ar Nikanor and Ezrat Nashim, and cross Har HaBayit to the Chulda gate, to the city'), 5);
        showChaburah(outSpot.x - 1, outSpot.z + 3.5, outSpot.x, outSpot.z);
        await c.talk(head(L('יפה מאוד! עכשיו הביתה. נצלה אותו שלם על האש, ובלילה נאכל אותו כולנו יחד, עם מצה ומרור.', 'Very good! Now home. We will roast it whole over the fire, and tonight we will all eat it together, with matzah and maror.')));
        c.drop();
        c.chime(0.3, 'complete');
      },
      result: () => {
        lockAzara(false);
        showRows(false);
        showKat(false);
      },
    }),
  ];

  const reset = () => {
    inArms.release();
    for (const b of allBeasts) {
      b.hide();
      flay(b, false);
      b.root.scale.setScalar(1);
    }
    pole.visible = false;
    hide.hide();
    magis.removeFromParent();
    magis.getObjectByName('eimurim')!.visible = false;
    for (const m of marks) m.hide();
    showKat(false);
    dropPeople(rows[0]);
    dropPeople(rows[1]);
    dropPeople(chaburah);
    dropPeople([...extra]);
    k.allowAzara(false);
  };
  reset();

  return {
    steps,
    reset,
    update: (dt) => {
      for (const b of allBeasts) b.update(dt);
      inArms.update(dt);
    },
  };
}
