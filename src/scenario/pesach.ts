import {
  Box3, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { cinema } from '../engine/cinema';
import { LambInArms, LambPose } from './lamb-hold';
import type { Label } from '../engine/interact';
import { trumpetersAt } from '../world/trumpeters';
import { leviimPlay } from '../world/crowds';
import { MIZBEACH as M, SLAUGHTER } from '../world/measurements';
import { addPerson, Crowd, people, Person, type Dress, type Place } from '../world/people';
import { bloodMark } from './blood';
import { BloodRow, holdBowl, ROW_GAP, Station, type StationPlace } from './blood-row';
import { flayTo, hideModel } from './flayed';
import { hangByHocks } from './flayers';
import { fistAt, fistPlace, ownHand, palmAt } from './hands';
import { eimurimModel } from './models';
import { knifeModel } from './shechita';
import { besideCard, watchTamid } from './pesach-tamid';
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
  // the chaburah meets on Har HaBayit east of the soreg, before its opening: from there the way in is straight
  // ahead, through the soreg, up to Ezrat Nashim and on to Sha'ar Nikanor. (They came in by the Chulda gates.)
  const startX = Lo.soreg.x1 + 26;
  const startZ = Lo.C + 7;
  k.w.points['pesach-start'] = { x: startX, z: startZ, yaw: 90 };
  const meet = S(startX - 4, startZ, 90, 0);
  const soregGate = S(Lo.soreg.x1 + 1, Lo.C, 90, 0);
  const nashimGate = S(Lo.ENE - 4, Lo.C, 90, floorAt(Lo.ENE - 4, Lo.C));
  // watching the Tamid: Ezrat Nashim, before the steps of Sha'ar Nikanor
  const nikanorWatch = S(Lo.ENW + 7, Lo.C + 3, 90, floorAt(Lo.ENW + 7, Lo.C + 3));
  // the rows of Kohanim: a long line from the Mizbeach's north side, near its east end, to the north.
  // ASSUMPTION: how many in a row, and their places (the second goes between two lines of the rings)
  const rowAt = (row: 0 | 1, i: number) => ({ x: cx + 14.6 - row * 3.8, z: mzN - 1.3 - i * ROW_GAP });
  const ROW = 10;
  const first = rowAt(0, ROW - 1);
  const lambAt = { x: first.x + 2.9, z: first.z - 0.6 };
  // you stand north of it: the row and the Mizbeach are before you
  const shSpot = S(lambAt.x - 0.3, lambAt.z - 2.6, 270, y0);
  /** The two Kohanim with the trumpets, before you as you stand with your Pesach (ASSUMPTION: their place). */
  const blowers = [6.2, 8.1].map((dx) => ({ x: lambAt.x + dx, z: lambAt.z + 6, yaw: 115 }));
  // the pole: you and your friend, east of where you slaughtered
  const poleSpot = S(lambAt.x + 3.4, lambAt.z - 7, 180, y0);
  const friendAt = { x: poleSpot.x - 3.4, z: poleSpot.z };
  /** The pole lies on your right shoulder and on your friend's left one. */
  const poleY = y0 + 3;
  const poleZ = poleSpot.z - 0.46;
  const poleMid = (poleSpot.x + friendAt.x) / 2;
  const yesodTop = y0 + M.yesodHeight;
  const pourAt = (row: 0 | 1) => new Vector3(rowAt(row, 0).x, yesodTop + 0.25, mzN + 1.02);
  // Beit HaMitbachayim: the pillars with hooks, north of the tables (vessels.ts)
  const pillarsZ = mzN - SLAUGHTER.toRings - SLAUGHTER.rings - SLAUGHTER.tablesDepth - SLAUGHTER.mitbachayim / 2;
  // out through Sha'ar Nikanor and Ezrat Nashim, and through the soreg to Har HaBayit, on the way to the Chulda gates
  const outSpot = S(startX - 4, Lo.C + 12, 200, 0);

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
  const pole = new Mesh(new CylinderGeometry(0.038, 0.038, 5, 12), new MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.45 }));
  pole.rotation.z = Math.PI / 2;
  pole.userData.collision = 'none';
  pole.visible = false;
  props.add(pole);
  /** The hide, flayed off whole, hanging beside it; it goes home with the Pesach (Rambam 1:6). */
  const hide = hideModel();
  hide.visible = false;
  props.add(hide);
  /** The hide as it is drawn off, rolled down round the body. */
  const roll = new Mesh(new TorusGeometry(1, 0.34, 10, 28), new MeshStandardMaterial({ color: 0xe0d8c6, roughness: 1 }));
  roll.rotation.x = Math.PI / 2;
  roll.userData.collision = 'none';
  roll.visible = false;
  props.add(roll);
  /** The cords the lamb hangs by. ASSUMPTION: the cord; the Mishnah has it hung by its hocks (Tamid 4:2). */
  const cords = new Group();
  cords.visible = false;
  props.add(cords);
  /** The Pesach wrapped in its hide, over the shoulder. */
  const bundle = (): Group => {
    const g = new Group();
    const wool = new Mesh(new SphereGeometry(1, 16, 12), new MeshStandardMaterial({ color: WOOL, roughness: 0.95 }));
    wool.scale.set(0.55, 0.2, 0.2);
    g.add(wool);
    const legM = new MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.8 });
    for (const s of [-1, 1]) {
      const leg = new Mesh(new CylinderGeometry(0.04, 0.03, 0.4, 6), legM);
      leg.position.set(s * 0.47, -0.1, 0.05);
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
  const poses = new Map<Beast, LambPose>();
  const poseOf = (b: Beast) => poses.get(b) ?? poses.set(b, new LambPose(b.root.children[0])).get(b)!;
  const hang = (b: Beast, at: Vector3, yaw: number, tied = false) => {
    const pose = poseOf(b);
    hangByHocks(b, pose, at, yaw);
    if (!tied) return;
    cords.clear();
    const hemp = new MeshStandardMaterial({ color: 0xa98a5a, roughness: 1 });
    for (const h of pose.hocks()) {
      // through the hock, up and twice round the pole
      const top = new Vector3(h.x, at.y, at.z);
      const path = [h.clone().add(new Vector3(-0.05, -0.04, -0.05)), h.clone().add(new Vector3(0.02, -0.03, 0.07)), new Vector3(h.x, at.y - 0.07, at.z + 0.05)];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 8) * Math.PI * 2;
        path.push(top.clone().add(new Vector3((i / 16 - 0.5) * 0.08, Math.cos(a) * 0.053, Math.sin(a) * 0.053)));
      }
      path.push(new Vector3(h.x + 0.02, at.y - 0.08, at.z - 0.05), h.clone().add(new Vector3(0, 0.02, -0.08)));
      const m = new Mesh(new TubeGeometry(new CatmullRomCurve3(path), 70, 0.016, 6), hemp);
      m.castShadow = true;
      m.userData.collision = 'none';
      cords.add(m);
    }
    cords.visible = true;
  };
  const unhang = (b: Beast) => poses.get(b)?.rest();
  const flay = (b: Beast, on: boolean) => flayTo(b.root, on ? 1 : 0);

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
        if (near(jx, jz, lambAt, 7) || near(jx, jz, poleSpot, 5) || (jx > rowAt(1, 0).x - 2.5 && jx < lambAt.x + 9 && jz > lambAt.z - 5 && jz < mzN + 2) || stationsAt.some((s) => near(jx, jz, s, 3.4))) continue;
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
  // others who slaughter round you, each with a Kohen who receives (ASSUMPTION: their places)
  const stationsAt: StationPlace[] = [
    { x: lambAt.x + 5.2, z: lambAt.z - 0.6, yaw: 180 },
    { x: lambAt.x - 1.2, z: lambAt.z - 8.6, yaw: 180 },
    { x: lambAt.x - 11.5, z: lambAt.z + 0.2, yaw: 0 },
    { x: lambAt.x - 8.5, z: lambAt.z - 6.8, yaw: 180 },
    { x: lambAt.x + 6.8, z: lambAt.z + 11, yaw: 90 },
    { x: lambAt.x - 15.5, z: lambAt.z - 6, yaw: 0 },
  ];
  const stationLambs = stationsAt.map(() => new Beast('lamb', ground));
  for (const b of stationLambs) props.add(b.root);
  const stations: Station[] = [];
  const stationMen: Person[] = [];
  const showStations = (on: boolean) => {
    if (!on) {
      for (const s of stations) s.remove();
      stations.length = 0;
      dropPeople(stationMen);
      return;
    }
    if (stations.length) return;
    stationsAt.forEach((at, i) => {
      const man = person('yisrael', at.x, at.z, 0, 500 + i);
      const ko = k.helpers.kohen(at.x, at.z, 0, 520 + i, true);
      extra.push(ko);
      stationMen.push(man, ko);
      stations.push(new Station(life, stationLambs[i], man, ko, mizrak(i % 2 ? gold : silver), at, floorAt(at.x, at.z), 4 + i * 8));
    });
  };
  const showKat = (on: boolean) => {
    showStations(on);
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
    if (shut) for (const d of life.doors) if (d.pair?.startsWith('nikanor-wicket') && d.isOpen) d.set(false);
  };

  // the two rows of Kohanim, each with its mizrakim: all silver, or all gold (Pesachim 5:5)
  const rows: Person[][] = [[], []];
  const lines: BloodRow[] = [];
  const showRows = (on: boolean) => {
    if (!on) {
      for (const l of lines) l.remove();
      lines.length = 0;
      dropPeople(rows[0]);
      dropPeople(rows[1]);
      return;
    }
    if (rows[0].length) return;
    for (const row of [0, 1] as const) {
      for (let i = 0; i < ROW; i++) {
        const at = rowAt(row, i);
        const p = k.helpers.kohen(at.x, at.z, 0, 300 + row * 20 + i, true);
        extra.push(p);
        rows[row].push(p);
      }
      const marked = row === 0 ? moreBlood : othersBlood;
      let n = 0;
      lines.push(
        new BloodRow({
          life,
          people: rows[row],
          bowls: rows[row].map(() => mizrak(row === 0 ? silver : gold)),
          pour: pourAt(row),
          onPour: () => {
            // a little more blood with each
            for (const m of marked.slice(n, n + 3)) if (!m.visible) m.show(500);
            n += 3;
          },
        }),
      );
    }
    lines[1].startFull(); // the others' korbanot are being poured already
  };

  // ---------- helpers ----------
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

  // ---------- the steps ----------
  const BEIN = ['ba-kiyor', 'ba-lamb', 'ba-shechita', 'ba-ketoret', 'ba-neirot', 'ba-evarim', 'ba-haktarah'];
  const tamidDone = () => {
    for (const id of BEIN) step(id).result?.();
  };
  const lambReady = () => {
    if (!lamb.root.visible) {
      standUp(lamb);
      lamb.place(lambAt.x, lambAt.z, 180);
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
        showChaburah(meet.x - 6, meet.z + 5, meet.x, meet.z);
        // the male lamb, a ewe, and a big old ram
        const lambs = [lamb, ...others];
        lambs.forEach((b, i) => b.place(meet.x - 6.4, meet.z + 1.2 - i * 2.4, 20 + (i - 1) * 25));
        await c.go(meet, L('לכו אל אנשי החבורה שלכם, מול הפתח שבסורג', 'Go to the people of your chaburah, before the opening in the soreg'), 4);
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
        // people go in before you with their lambs, and show the way
        const others: Person[] = [];
        c.onEnd(() => dropPeople(others));
        for (let i = 0; i < 7; i++) {
          const p = person('yisrael', Lo.soreg.x1 + 9 - i * 5.5, Lo.C + (i % 2 ? 1.7 : -1.7), 180, 430 + i);
          p.speed = 2.6 + (i % 3) * 0.2;
          others.push(p);
          void p.walkTo(Lo.ENE + 3, Lo.C + (i % 2 ? 1.6 : -1.6)).then(() => p.walkTo(Lo.ENW + 14 + i * 3, Lo.C + (i % 2 ? 9 : -9) + i));
        }
        await c.go(soregGate, L('הסורג מקיף את המקדש, ולא עוברים מעליו. היכנסו בפתח שבו, ישר לפניכם', 'The soreg goes round the Beit HaMikdash, and no one climbs over it. Go in through its opening, straight ahead'), 4.5);
        await c.go(nashimGate, L('עלו במדרגות, והיכנסו בשער לעזרת הנשים', 'Go up the steps, and in through the gate to Ezrat Nashim'), 5);
        await c.go(nikanorWatch, L('חצו את עזרת הנשים, עד מול שער ניקנור', 'Cross Ezrat Nashim, up to Sha\'ar Nikanor'), 4);
        dropPeople(chaburah); // the head of the chaburah walks with you now (guide-kohen.ts)
        await c.talk(head(L('מכאן רואים את המזבח. קודם מקריבים את התמיד של בין הערביים, ורק אחריו את הפסחים.', 'From here you can see the Mizbeach. First the afternoon Tamid is offered, and only after it the Pesachim.')));
        await watchTamid(c, k, (full) => mizrak(gold, full));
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
        await c.go(S(Lo.AE - 3, Lo.C, 90, floorAt(Lo.AE - 3, Lo.C)), L('עלו בחמש עשרה המעלות, והיכנסו בשער ניקנור', 'Go up the fifteen steps, and in through Sha\'ar Nikanor'), 4.5);
        await c.go(S(Lo.xYisrael - 2.5, Lo.C + 1.5, 90, y0), L('עלו ישר, בין הלויים שעל הדוכן', 'Go up straight ahead, between the Levi\'im on the Duchan'), 3);
        await c.go(shSpot, L('היכנסו עם הכת הראשונה אל העזרה, ימינה, אל המקום שבקצה שורת הכהנים', 'Go in with the first group into the Azara, to the right, to the place at the end of the row of Kohanim'), 3);
        setDown();
        void lamb.walkTo(lambAt.x + 0.8, lambAt.z).then(() => lamb.walkTo(lambAt.x, lambAt.z));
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
        const line = lines[0];
        const last = ROW - 1;
        const receiver = rows[0][last];
        await c.press(lamb.root, L('שחיטה', 'Shechita'), L('הביטו בפסח שלכם ולחצו E כדי לשחוט אותו', 'Look at your Pesach and press E to slaughter it'), { where: shSpot, range: 6, hit: [1.6, 1.8, 1.6] });
        // you slaughter; the receiving is the Kohen's, and he kneels at its head with his mizrak (Pesachim 5:6)
        const bowl = line.bowl(last);
        line.away = receiver;
        c.onEnd(() => (line.away = null));
        await k.shechita.act(c, { animal: lamb.root, floor: y0, receiver: { who: receiver, bowl } });
        const stop = life.addUpdatable({ update: () => {
          const a = receiver.root.rotation.y;
          bowl.position.copy(receiver.root.position).add(new Vector3(Math.cos(a) * 0.9, 2.05, -Math.sin(a) * 0.9));
          holdBowl(receiver, bowl.position);
        } });
        c.onEnd(stop);
        await c.talk(kohen(L('קיבלתי! עכשיו הוא עובר משורה לשורה.', 'Received! Now it passes along the row.'), receiver));
        const home = line.place(last);
        let back = false;
        void receiver.walkTo(home.x, home.z).then(() => (back = true));
        await c.until(() => back);
        stop();
        line.giveBowl(last, bowl);
        line.away = null;
        line.start();
        // you follow it with your eyes, from hand to hand, until the last one pours it
        const seen = new Vector3().copy(bowl.position);
        const eye = new Vector3();
        let first = true;
        const end = pourAt(0);
        void cinema.play((_, cam) => {
          const full = line.full();
          if (full) seen.lerp(full.position, first ? 1 : 0.06);
          else seen.lerp(end, 0.05);
          const near = Math.max(0, 1 - Math.abs(end.z - seen.z) / 7);
          eye.set(seen.x + 3.9 + near * 0.9, y0 + 3.5 + near * 0.6, Math.min(seen.z - 2.2, end.z - 4.4));
          if (first) cam.position.copy(eye);
          else cam.position.lerp(eye, 0.05);
          first = false;
          cam.lookAt(seen.x, seen.y - 0.1, seen.z + 0.6);
          besideCard(cam);
        }, Infinity);
        c.onEnd(() => cinema.stop());
        await c.until(() => !line.full());
        c.chime(0.2, 'pour', false);
        c.say(L('🩸 הדם נשפך שפיכה אחת כנגד היסוד', '🩸 The blood was poured once, opposite the yesod'), 'done');
        await c.sleep(2200);
        cinema.stop();
        line.startFull(); // and the next ones come after it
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
        // your friend stands there with the pole on his shoulder already, holding it
        const friend = person('yisrael', friendAt.x, friendAt.z, 0, 262, false);
        friend.looksAtYou = false;
        friend.play('Idle_Loop', 0);
        const axis = new Vector3(1, 0, 0);
        let onMine = 0; // the pole's near end: down on the ground, or up on your shoulder
        const nearEnd = new Vector3();
        const farEnd = new Vector3(friendAt.x, poleY, poleZ);
        const layPole = () => {
          nearEnd.set(poleSpot.x - 0.2 - 0.6 * (1 - onMine), y0 + 0.05 + (poleY - y0 - 0.05) * onMine, poleZ);
          axis.subVectors(nearEnd, farEnd).normalize();
          pole.position.copy(farEnd).addScaledVector(axis, 1.75);
          pole.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis);
          pole.updateMatrixWorld(true);
          friend.put(-1, fistPlace(-1, farEnd.clone().addScaledVector(axis, 0.62), axis.clone().negate(), new Vector3(0.35, 1, -0.2)), true);
        };
        layPole();
        pole.visible = true;
        c.onEnd(life.addUpdatable({ update: layPole }));
        const kohenM = k.helpers.kohen(poleSpot.x - 1.5, poleSpot.z + 2.3, 90, 330, false);
        extra.push(kohenM);
        c.onEnd(() => dropPeople([friend, kohenM]));
        await c.talk(head(L('כל הווים בעמודים כבר תפוסים. קח מקל עם החבר שלנו, ותלו אותו ביניכם.', 'All the hooks on the pillars are taken. Take a pole with our friend, and hang it between you.')));
        await c.go(poleSpot, L('לכו אל החבר שמחזיק את המקל, מזרחה מהמקום ששחטתם', 'Go to the friend holding the pole, east of where you slaughtered'), 2.5);
        await c.press(pole, L('לתלות את הפסח', 'Hang the Pesach'), L('הניחו את המקל על הכתף ולחצו E כדי לתלות עליו את הפסח', 'Rest the pole on your shoulder and press E to hang the Pesach on it'), { where: poleSpot, range: 6, hit: [0.8, 4.2, 0.8] });

        // a short scene from your own eyes: you lift the pole's end onto your shoulder, and the lamb is tied to it
        const own = new Group();
        life.scene.add(own);
        const rightHand = ownHand(1, 'grip');
        const leftHand = ownHand(-1, 'open');
        own.add(rightHand, leftHand);
        leftHand.visible = false;
        life.standStill(true);
        const eyeAt = new Vector3(poleMid, y0 + 2.4, poleZ);
        c.onEnd(() => {
          own.removeFromParent();
          life.standStill(false);
          cinema.stop();
        });
        const holdPole = () => fistAt(rightHand, 1, nearEnd.clone().addScaledVector(axis, -0.62), axis.clone().negate(), new Vector3(-0.3, 1, 0.15));
        holdPole();
        c.onEnd(life.addUpdatable({ update: holdPole }));
        const tween = async (ms: number, f: (k: number) => void) => {
          let t = 0;
          const stop = life.addUpdatable({ update: (dt) => f(Math.min(1, (t += dt * 1000) / ms)) });
          c.onEnd(stop);
          await c.until(() => t >= ms);
          stop();
        };
        const smooth = (x: number) => x * x * (3 - 2 * x);
        const stand = new Vector3(poleSpot.x, y0 + 3.35, poleSpot.z);
        life.stand(poleSpot.x, poleSpot.z);
        const from = { p: new Vector3(), look: new Vector3() };
        let k0 = 0;
        let begun = false;
        void cinema.play((_, cam) => {
          if (!begun) {
            begun = true;
            from.p.copy(cam.position);
            from.look.copy(cam.position).add(cam.getWorldDirection(new Vector3()).multiplyScalar(2));
          }
          cam.position.lerpVectors(from.p, stand, smooth(k0));
          cam.position.y -= 1.1 * Math.sin(Math.PI * k0); // bending down for the pole's end
          cam.lookAt(from.look.clone().lerp(eyeAt, smooth(k0)));
        }, Infinity, true);
        await tween(2000, (x) => {
          k0 = x;
          onMine = smooth(Math.max(0, x * 1.9 - 0.9));
        });
        const at = new Vector3(poleMid, poleY, poleZ);
        standUp(lamb);
        hang(lamb, at, 90, true);
        flay(lamb, false);
        c.chime(0.2, 'take');
        // your left hand ties the cord at its hocks
        leftHand.visible = true;
        await tween(1900, (x) => palmAt(leftHand, new Vector3(poleMid + 0.18, poleY - 0.1 + 0.05 * Math.sin(x * 14), poleZ + 0.12), new Vector3(-1, 0.25, -0.2), new Vector3(0.1, 0.2, -1)));
        leftHand.visible = false;
        cinema.stop();
        life.look(eyeAt.clone().setY(y0 + 2));

        const lambHit = () => lamb.root;
        await c.press(lambHit(), L('להפשיט', 'Flay'), L('הפשיטו את כל העור: הביטו בפסח ולחצו E', 'Take off the whole hide: look at the Pesach and press E'), { where: poleSpot, range: 6, hit: [1, 2, 1] });
        // the hide is drawn down from its hind legs to its head, the knife freeing it
        const box = new Box3().setFromObject(lamb.root.children[0], true);
        const middle = box.getCenter(new Vector3());
        const knife = new Group();
        const cutting = ownHand(1, 'grip');
        own.add(cutting);
        knife.add(knifeModel());
        knife.scale.setScalar(0.8);
        own.add(knife);
        rightHand.visible = false;
        leftHand.visible = true;
        const eyeOn = life.addUpdatable({ update: (dt) => life.turnToward(new Vector3(poleMid, box.max.y - 1.2, poleZ), dt) });
        c.onEnd(eyeOn);
        c.chime(0.12, 'whoosh', false);
        await tween(5200, (x) => {
          const k = smooth(x);
          flayTo(lamb.root, Math.max(0.001, k));
          const y = box.max.y + (box.min.y - box.max.y) * k;
          // as wide as the body is there, thinner at the legs and the neck
          const w = 0.12 + 0.24 * Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.12) / 0.75)));
          roll.visible = x < 0.99;
          roll.position.set(middle.x, y, middle.z);
          roll.scale.set(w * 0.95, w * 0.8, 0.14 + 0.1 * k);
          const h = Math.max(y, y0 + 1.95); // (the last of it is drawn off from above)
          const saw = Math.sin(x * 40) * 0.06;
          const blade = new Vector3(-0.75, 0.35, 0.55).normalize();
          knife.position.set(poleMid + 1.1, h + 0.02 + saw * 0.5, poleZ - 0.3 + saw);
          knife.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), blade);
          fistAt(cutting, 1, knife.position, blade, new Vector3(-1, -0.35, -0.3));
          palmAt(leftHand, new Vector3(poleMid + Math.max(w, 0.3) + 0.08, h - 0.02, poleZ + 0.16), new Vector3(-0.8, -0.5, -0.35), new Vector3(-0.4, -0.1, -1));
        });
        eyeOn();
        roll.visible = false;
        knife.removeFromParent();
        cutting.removeFromParent();
        leftHand.visible = false;
        rightHand.visible = true;
        flay(lamb, true);
        hide.position.set(poleMid - 0.95, poleY, poleZ);
        hide.visible = true;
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
        hide.visible = roll.visible = cords.visible = false;
        lamb.hide();
        unhang(lamb);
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
        c.carry(bundle(), { position: new Vector3(0.62, -0.42, -0.5), rotation: [0, 1.25, 0.12] });
        c.say(L('🐑 עטפתם את הפסח בעורו ושמתם אותו על הכתף', '🐑 You wrapped the Pesach in its hide and put it on your shoulder'), 'note');
        await c.sleep(1200);
        lockAzara(false);
        showRows(false);
        showKat(false);
        showChaburah(outSpot.x - 1, outSpot.z + 3.5, outSpot.x, outSpot.z);
        c.say(L('🚪 פתחו את דלתות העזרה. הכת הראשונה יוצאת, והשנייה נכנסת', '🚪 The doors of the Azara are open. The first group goes out and the second comes in'), 'note');
        // (you are still inside: only once you are out is the Azara closed to you)
        c.onEnd(life.addUpdatable({ update: () => life.eye.x > Lo.AE + Lo.wallT + 1 && k.allowAzara(false) }));
        await c.go(S(Lo.ENW + 6, Lo.C, 270, floorAt(Lo.ENW + 6, Lo.C)), L('צאו מן העזרה דרך שער ניקנור, ממזרח', 'Go out of the Azara through Sha\'ar Nikanor, on the east'), 5);
        await c.go(soregGate, L('חצו את עזרת הנשים, רדו במדרגות וצאו דרך הפתח שבסורג', 'Cross Ezrat Nashim, go down the steps and out through the opening in the soreg'), 5);
        await c.go(outSpot, L('לכו אל החבורה שמחכה לכם בהר הבית, בדרך אל העיר', 'Go to your chaburah, who wait for you on Har HaBayit, on the way to the city'), 5);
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
      unhang(b);
      if (b === lamb) flay(b, false);
      b.root.scale.setScalar(1);
    }
    pole.visible = false;
    hide.visible = roll.visible = cords.visible = false;
    magis.removeFromParent();
    magis.getObjectByName('eimurim')!.visible = false;
    for (const m of marks) m.hide();
    showKat(false);
    showRows(false);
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
      for (const l of lines) l.update(dt);
      for (const s of stations) s.update(dt);
    },
  };
}
