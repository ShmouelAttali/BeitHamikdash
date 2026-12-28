import { Box3, BoxGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3, type Camera } from 'three';
import type { Experience } from '../engine/experience';
import type { Guide } from '../engine/activities';
import type { Interactable, Label } from '../engine/interact';
import { machtaModel, stand } from '../engine/tool-models';
import { TRUMPET_LEAD, trumpetCall } from '../engine/audio/music';
import { TRUMPET_CALL } from '../engine/audio/shir/compose';
import { sprinkleSalt } from './salt';
import { callLeviim } from '../world/crowds';
import { trumpetersAt, trumpetersBlow } from '../world/trumpeters';
import { smokeParticles } from '../engine/fx/particles';
import { smokeInHall } from '../engine/fx/shafts';
import { MIZBEACH as M, SLAUGHTER } from '../world/measurements';
import type { Layout } from '../world/temple';
import { lambModel, ramModel } from '../world/animals';
import { LambOnRope, LambPose } from './lamb-hold';
import { ashPile, bundleModel, cupModel, jugModel, mizrakModel, tableMeatModel } from './models';
import { Shechita } from './shechita';
import { inTheDark } from '../engine/eyes';
import { Flayers, type Onward } from './flayers';
import { carryJug, HeldJug, JugOf, pourYourself, sudar } from './wine';
import { letGo } from './blood-row';
import { ease, ownScene, tweens } from './own-scene';
import { bloodMark, liquid } from './blood';
import { FRESH_LOGS, throwOnFire } from './throw';
import { BIRKAT_LENGTH, PESUKIM, birkatVoices } from './birkat';
import { blessingHands, FIST, fistAt, ownHand, palmAt, payisHand, raiseIn } from './hands';
import { ashBed, ashHeap, ashMound, ashPuff, charcoal } from './ash';
import { AshKohanim, looseAsh, ownRake, rakeScene } from './ash-kohanim';
import { SHIR_SHEL_YOM, type Role } from './roles';
import type { Ctx, Spot, StepDef, Zones } from './runner';
import { moreSteps } from './more-steps';
import { bowDown } from '../world/crowds';
import { Helpers } from './helpers';
import { kohenGadolDay } from './kohen-gadol-day';
import type { Person } from '../world/people';
import { setupSources } from './sources';
import { haptics } from '../engine/haptics';

/**
 * The morning Tamid, step by step, following Mishnah Tamid and the Rambam
 * (Hilchot Temidin u'Musafin). Kid-friendly: the shechita is shown
 * with restraint (shechita.ts), and the flaying and cutting are not shown, only the parts after.
 *
 * Optional anchors from the world model (placeholders are used until they exist):
 *   anchor:payis-circle, anchor:lamb-room, anchor:deshen-spot, anchor:taba'ot,
 *   anchor:ulam-steps-top, item:tapuach, and Heichal door leaves with fx pair 'heichal'.
 */

const L = (he: string, en: string): Label => ({ he, en });

export interface TamidWorld {
  layout: Layout;
  points: Record<string, { x: number; z: number; yaw: number }>;
  ground: (x: number, z: number) => number;
  guide: Guide;
}

export interface Tamid {
  steps: StepDef[];
  zones: Zones;
  /** Put the world back as it was before dawn. */
  reset: () => void;
  /** Every frame (the lamb comes after you on its rope). */
  update: (dt: number) => void;
  /** What the contest's own steps are made of (src/contest/course.ts). */
  kit: MorningKit;
}

/** The things and motions of the first steps, for playing them in another way. */
export interface MorningKit {
  kiyor: Object3D | null;
  machta: Object3D;
  fire: Vector3;
  tapuach: Vector3;
  spots: Record<'kiyor' | 'machta' | 'fire' | 'deshen' | 'tapuach' | 'wood' | 'second' | 'lamb' | 'ring' | 'pishpash' | 'insideGate' | 'hazahav' | 'menorah' | 'oil' | 'ne' | 'sw' | 'yesod' | 'partsTable' | 'keveshParts' | 'keveshHead' | 'magrefah' | 'avtinas' | 'wine', Spot>;
  /** The middle of the Mizbeach, and from there to its wall above the yesod. */
  middle: { x: number; z: number; wall: number };
  /** The floor of the Azara and the top of the Mizbeach. */
  floorY: number;
  topY: number;
  /** The kevesh: its two sides, and from the Mizbeach's face to its foot. `clear`: past the small kevesh on its east. */
  kevesh: { west: number; east: number; north: number; foot: number; clear: number };
  /** The silver machta lies in its place, empty. */
  layMachta: () => void;
  holdMachta: (c: Ctx) => void;
  scoopAsh: (c: Ctx) => Promise<void>;
  /** The ash is put down, and grows to a heap; `at`: elsewhere than its usual place. */
  putAsh: (c: Ctx, at?: { x: number; z: number }) => Promise<void>;
  // the wood
  rake: (c: Ctx) => void;
  woodStack: Object3D;
  logs: () => Object3D;
  /** The second ma'arachah: the coals of the ketoret. */
  second: Vector3;
  freshWood: (which: 'great' | 'second') => void;
  // the lamb
  lamb: Object3D;
  /** It stands at the lamb room, and a Kohen holds a torch by it. */
  lambWaits: (c: Ctx) => void;
  lambDrinks: (c: Ctx) => Promise<void>;
  takeLamb: (c: Ctx) => void;
  /** It goes into its ring, wherever it is, and lies there. */
  lambToRing: (c: Ctx) => Promise<void>;
  lambInRing: () => void;
  // the gates
  /** The great gate: the west face of its wall (inside), the east one, its middle and the floor there. */
  gate: { inside: number; outside: number; z: number; floor: number };
  gateFriend: (c: Ctx, x: number, z: number) => Person;
  friendLeads: (c: Ctx, friend: Person) => Promise<void>;
  openHeichal: () => void;
  trumpeters: (c: Ctx) => void;
  gateBlasts: (c: Ctx) => Promise<void>;
  // the Heichal
  hazahav: Object3D | null;
  menorah: Object3D | null;
  ketoretTop: Vector3;
  ketoretCloud: () => void;
  /** The kuz is left on the second step of the stone before the Menorah (Tamid 3:9). */
  kuzAtMenorah: () => void;
  /** Where the kuz waits in Beit HaShemaniyah. */
  oilAt: Vector3 | null;
  /** A Kohen stands between the Ulam and the Mizbeach with the magrefah in his hand, to throw it. */
  magrefahKohen: (c: Ctx) => { at: Vector3; throwIt: () => Promise<void> };
  // the blood
  slaughter: (c: Ctx) => Promise<void>;
  takeBlood: (c: Ctx) => { throwAt: (corner: Vector3, marks: { show: (ms?: number) => void }[], left: number) => Promise<void>; pourRest: () => Promise<void> };
  corners: Record<'ne' | 'sw', { at: Vector3; marks: { show: (ms?: number) => void }[] }>;
  cutUp: (c: Ctx) => Promise<void>;
  // the parts
  tableParts: Object3D;
  parts: Object3D;
  /** They lie on the table already, however far the flayers have come. */
  partsReady: () => void;
  saltParts: (c: Ctx) => Promise<void>;
  /** The bundle in your hands flies onto the fire. */
  throwParts: (bundle: Object3D) => Promise<void>;
  // the wine
  wineJug: Object3D;
  jugAtCorner: () => void;
  pour: (c: Ctx, jug: HeldJug) => Promise<void>;
  sefel: { wine: Object3D | null; water: Object3D | null };
  trumpets: () => void;
}

export function buildTamid(life: Experience, w: TamidWorld): Tamid {
  const { layout: Lo, guide } = w;
  const scene = life.scene;
  const find = (n: string) => scene.getObjectByName(n) ?? null;
  const wp = (o: Object3D) => o.getWorldPosition(new Vector3());
  const S = (x: number, z: number, yaw?: number, y?: number): Spot => ({ x, z, y: y ?? w.ground(x, z), yaw });
  const fromAnchor = (name: string, fallback: Spot): Spot => {
    const a = find(name);
    if (!a) return fallback;
    const p = wp(a);
    return { x: p.x, z: p.z, y: p.y, yaw: fallback.yaw };
  };

  // ---------- where things are ----------
  const y0 = Lo.azaraFloor;
  const cx = Lo.xYisrael - 11 - M.base / 2; // Mizbeach centre
  const mzNorth = Lo.ZS - M.fromSouthWall - M.keveshAndMizbeach;
  const zSouth = mzNorth + M.base; // south face, where the kevesh meets it
  const cz = mzNorth + M.base / 2;
  const topY = y0 + M.yesodHeight + M.sovevHeight + M.topHeight;
  const keveshFootZ = zSouth + (M.keveshAndMizbeach - M.base);
  const keveshY = (z: number) => y0 + ((keveshFootZ - z) / (keveshFootZ - zSouth)) * (topY - y0);
  const fireAnchor = find('anchor:mizbeach-fire');
  const fire = fireAnchor ? wp(fireAnchor) : new Vector3(cx - 3, topY + 2, cz);
  const mizbeach = find('item:mizbeach')!;
  const kiyor = find('item:kiyor');
  const menorah = find('item:menorah');
  const hazahav = find('item:mizbeach-hazahav');
  const ketoretAnchor = find('anchor:ketoret-smoke');

  const gazitP = w.points['lishkat-hagazit'] ?? { x: (Lo.gazitX[0] + Lo.gazitX[1]) / 2, z: Lo.ZN + 4, yaw: 0 };
  const gazit = fromAnchor('anchor:payis-circle', S(gazitP.x, Lo.ZN + 5.5, 0));
  const kiyorP = kiyor ? new Box3().setFromObject(kiyor).getCenter(new Vector3()) : new Vector3(Lo.xUlamFront + 11, y0, Lo.C + 12);
  const kiyorSpot = S(kiyorP.x + 3.2, kiyorP.z, 90);
  const byFire = S(fire.x + 1, fire.z + 4.5, 0, topY);
  // the end of the kevesh, before the air between it and the Mizbeach, straight across from the fire:
  // the parts are thrown from here (Rambam, Beit HaBechirah 2:13)
  const keveshHead = S(fire.x, zSouth - 1.3, 0, topY);
  const deshenSpot = fromAnchor('anchor:deshen-spot', S(cx + M.kevesh.width / 2 + 1.2, zSouth + 3, undefined, y0));
  const tapuachModel = find('item:tapuach');
  const tapuachP = tapuachModel ? new Box3().setFromObject(tapuachModel).getCenter(new Vector3()).setY(topY) : new Vector3(cx - 2, topY, cz);
  const lookout = S(cx + M.base / 2 - 5, cz + 6, -90, topY); // the east edge, south of the fire
  const lambRoom = fromAnchor('anchor:lamb-room', S(Lo.mokedX[0] + 5, Lo.ZN - 5, 0));
  const ringsZ0 = mzNorth - SLAUGHTER.toRings;
  // The slaughter rings, 4 rows of 6 in the floor north of the Mizbeach (as built in world/vessels.ts).
  // The morning Tamid is slaughtered at the north-west corner, at the second ring; the afternoon
  // one at the north-east corner, at the second ring (Tamid 4:1). We take the row nearest the
  // Mizbeach and the second ring from the west or the east end. Other korbanot use the west one.
  const ringAt = (side: 'west' | 'east') => new Vector3(cx - 12 + (side === 'west' ? 1 : 4) * 4.8, y0, ringsZ0 - 3);
  let ringSide: 'west' | 'east' = 'west';
  /** Where the slaughterer stands: east of the animal, facing west (Tamid 4:1). */
  const ring: Spot = S(ringAt('west').x + 3.4, ringAt('west').z, 90, y0);
  const placeRing = () => {
    const r = ringAt(ringSide);
    ring.x = r.x + 3.4;
    ring.z = r.z;
  };
  const neStand = S(cx + M.base / 2 + 1.5, mzNorth - 1.5, undefined, y0);
  const swStand = S(cx - M.base / 2 - 1.5, zSouth + 1.5, undefined, y0);
  // the small northern door in the Ulam's west wall, the cell behind it, and inside the Heichal behind the great gate
  // (out of the way of the inner leaves, which swing through the house to the wall)
  const pishpashSpot = S(Lo.hallEast + 6 + 2.5, Lo.cell.pishpashZ, 90, Lo.heichalFloor);
  const inCell = S(Lo.cell.doorX, (Lo.cell.z0 + Lo.cell.z1) / 2, 180, Lo.heichalFloor);
  const insideGate = S(Lo.hallEast - 7.5, Lo.C - 1.5, -90, Lo.heichalFloor);
  const hz = hazahav ? wp(hazahav) : new Vector3((Lo.hallEast + Lo.hallWest) / 2 + 6, Lo.heichalFloor, Lo.C);
  const hazahavSpot = S(hz.x + 2, hz.z, 90, Lo.heichalFloor);
  const mn = menorah ? new Box3().setFromObject(menorah).getCenter(new Vector3()) : new Vector3(hz.x - 6, Lo.heichalFloor, Lo.C + 5);
  const menorahSpot = S(mn.x + 2.2, mn.z - 1, 90, Lo.heichalFloor);
  // aim at the lamps, not the middle of the Menorah and its steps
  const midLamp = find('anchor:menorah-flame-3');
  const lampsAt = midLamp ? wp(midLamp).add(new Vector3(0, -0.8, 0)) : undefined;
  // the third of the marble tables north of the rings (vessels.ts), and where you stand before it, on its south
  const tableTop = new Vector3(cx - 6, y0 + 1.41, ringsZ0 - SLAUGHTER.rings - SLAUGHTER.tablesDepth / 2);
  const partsTable = S(tableTop.x, tableTop.z + 2.2, 0, y0);
  const keveshParts = S(cx - 5, zSouth + 22, 0, keveshY(zSouth + 22));
  const between = S((Lo.xUlamFront + cx - M.base / 2) / 2, Lo.C - 6, 90, y0);
  const ulamTop = fromAnchor('anchor:ulam-steps-top', S(Lo.xUlamFront + 1.5, Lo.C, -90, Lo.heichalFloor));
  const ezratYisrael = S(Lo.xYisrael + 5, Lo.C + 9, 90); // south of the Duchan's middle, with a clear view west
  const duchanA = find('anchor:duchan');
  const duchanAt = duchanA ? wp(duchanA) : new Vector3(Lo.xYisrael + 1.25, y0, Lo.C);
  const duchan = S(duchanAt.x + 3, duchanAt.z + 6, 90);
  const nikanor = S(Lo.AE - 2.5, Lo.C, -90);

  // the other Kohanim, beside the player where the Mishnah has more than one
  const helpers = new Helpers(life, w.ground);


  // ---------- things that change in the world ----------
  const props = new Group();
  props.name = 'scenario:tamid';
  scene.add(props);

  // the terumat hadeshen on the floor: a small heap of ash with bits of charcoal and a few live coals
  const deshen = new Group();
  deshen.add(ashMound(0.75, 0.36));
  deshen.position.set(deshenSpot.x, deshenSpot.y + 0.01, deshenSpot.z);
  props.add(deshen);

  // Ash on the top of the Mizbeach: a bed of it around the tapuach and the fire, with charcoal
  // and coals still glowing on the fire's side. Raking it onto the tapuach thins it out.
  const tapuachAsh = tapuachModel?.children.find((o) => (o as { isMesh?: boolean }).isMesh) ?? null;
  // dress the world's tapuach in the same speckled ash, charcoal and all (its own mesh stays, hidden, for aiming at)
  const heap = ashHeap(1, 1);
  if (tapuachAsh) {
    const tb = new Box3().setFromObject(tapuachAsh);
    const sz = tb.getSize(new Vector3());
    heap.scale.set(sz.x / 2 + 0.1, sz.y + 0.08, sz.z / 2 + 0.1);
    (tapuachAsh as Mesh).material = new MeshStandardMaterial({ visible: false });
    tapuachAsh.castShadow = false;
  } else heap.visible = false;
  heap.position.set(tapuachP.x, topY, tapuachP.z);
  props.add(heap);
  const heapScale = heap.scale.clone();
  const tapuachScale = tapuachAsh?.scale.clone();
  const bedX = (tapuachP.x + fire.x) / 2;
  const bedRx = Math.max(4, Math.abs(fire.x - tapuachP.x) / 2 + 3.5);
  const topAsh = new Group();
  topAsh.add(ashBed(bedRx, 4.5, 0.22), charcoal(bedRx, 4.5, 140, 45, 0.1, [1, 0]));
  topAsh.position.set(bedX, topY + 0.01, (tapuachP.z + fire.z) / 2);
  props.add(topAsh);

  const tapuach = tapuachModel ? null : ashPile(2.6, 1.6);
  if (tapuach) {
    tapuach.position.copy(tapuachP);
    props.add(tapuach);
  }

  // The second ma'arachah, for the ketoret coals: by the south-west corner, 4 amot north of it
  // (Tamid 2:5). The world model has its wood; it burns all the time, like the great one.
  const secondStack = find('item:maarachah-sheniya');
  const second = secondStack ? wp(secondStack) : new Vector3(cx - 8, topY, zSouth - 8);
  const secondSpot = S(second.x + 3, second.z, 90, topY);
  {
    const a = new Object3D();
    a.position.set(second.x, topY + 0.5, second.z);
    scene.add(a);
    life.addFire(a, { width: 1.3, depth: 1.3, height: 1.5, smoke: 18, light: 0 });
    const bed = new Group();
    bed.add(ashBed(1.6, 1.6, 0.1), charcoal(1.5, 1.5, 25, 18, 0.07));
    bed.position.set(second.x, topY + 0.01, second.z);
    props.add(bed);
  }
  // fresh logs put on both fires each morning (Tamid 2:4–5)
  const freshMat = new MeshStandardMaterial({ color: 0xa9825a, roughness: 0.8 });
  const freshLogs = (n: number, len: number, r: number) => {
    const g = new Group();
    for (let i = 0; i < n; i++) {
      const log = new Mesh(new CylinderGeometry(r, r * 1.1, len, 9), freshMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i % 2 ? Math.PI / 2 : 0) + (Math.random() - 0.5) * 0.3;
      log.position.set((Math.random() - 0.5) * len * 0.4, r + Math.floor(i / 2) * r * 1.8, (Math.random() - 0.5) * len * 0.4);
      log.castShadow = true;
      g.add(log);
    }
    g.traverse((o) => (o.userData.collision = 'none'));
    g.visible = false;
    props.add(g);
    return g;
  };
  const freshBig = freshLogs(6, 4.5, 0.26);
  freshBig.name = FRESH_LOGS;
  freshBig.position.set(fire.x, topY + 2.1, fire.z);
  const freshSmall = freshLogs(4, 2, 0.16);
  freshSmall.position.set(second.x, topY + 1, second.z);
  let raked = false;
  // Nobody walks through the tapuach, as nobody walks into a fire: four unseen boxes, turned across one
  // another into eight sides, well above a step's height, that grow and shrink with it. (Not in the scene: only the physics know them.)
  const heapBlock = new Group();
  heapBlock.position.copy(heap.position);
  heapBlock.scale.setScalar(heap.scale.x + 0.1);
  if (tapuachAsh) {
    for (const turn of [0, 1, 2, 3]) {
      const box = new Mesh(new BoxGeometry(2, 2.4, 2 * Math.tan(Math.PI / 8)));
      box.rotation.y = (turn * Math.PI) / 4;
      heapBlock.add(box);
      box.updateWorldMatrix(true, false);
      life.physics.addMesh(box, 'solid', 'stone', true);
    }
  }
  /** How big the tapuach is: across and up, times the world's own heap. */
  const setHeap = (wide: number, high: number) => {
    if (tapuachAsh && tapuachScale) tapuachAsh.scale.set(tapuachScale.x * wide, tapuachScale.y * high, tapuachScale.z * wide);
    heap.scale.set(heapScale.x * wide, heapScale.y * high, heapScale.z * wide);
    heapBlock.scale.setScalar(heap.scale.x + 0.1);
  };
  // The tapuach grows from morning to morning, till there is no room for the ma'arachah; then the ash is
  // taken out, which was no duty of every day (Rashi, Vayikra 6:4). ASSUMPTION: every fourth morning here,
  // and that on Shabbat it is left for another day.
  const HEAPS = [[0.75, 0.6], [0.9, 0.85], [1.05, 1.15], [1.22, 1.65]] as const;
  const BIG = HEAPS.length - 1;
  const HEAP_DAY = 'tapuach-day';
  const heapDay = (): number => {
    if (new URLSearchParams(location.search).get('tapuach') === 'big') return BIG; // for testing
    try {
      return Math.min(BIG, Math.max(0, Number(localStorage.getItem(HEAP_DAY) ?? BIG - 1) || 0));
    } catch {
      return BIG - 1;
    }
  };
  let day = heapDay();
  let takingOut = false; // this morning the ash is taken out
  /** The ash raked up onto the tapuach, by k (0..1). */
  const rakeBy = (k: number) => {
    topAsh.scale.set(1 - 0.3 * k, 1 - 0.4 * k, 1 - 0.3 * k);
    const [wide, high] = HEAPS[day];
    setHeap(wide * (1 + 0.08 * k), high * (1 + 0.15 * k));
  };
  /** And of the big one, how much was taken out (0..1). ASSUMPTION: what is left; it isn't said that it was emptied to the end. */
  const takeBy = (k: number) => {
    const [[w0, h0], [w1, h1]] = [HEAPS[BIG], HEAPS[0]];
    setHeap(w0 * 1.08 + (w1 - w0 * 1.08) * k, h0 * 1.15 + (h1 - h0 * 1.15) * k);
  };
  const rake = () => {
    raked = true;
    rakeBy(1);
    if (takingOut) takeBy(1);
  };
  const nextDay = () => {
    try {
      localStorage.setItem(HEAP_DAY, String(day < BIG ? day + 1 : takingOut ? 0 : BIG));
    } catch {
      // not kept: the tapuach is the same tomorrow
    }
  };
  const southGate = find('item:gate-hamayim');
  const gateAt = southGate ? new Box3().setFromObject(southGate).getCenter(new Vector3()) : new Vector3(cx - 12, y0, Lo.ZS);
  const ashKohanim = new AshKohanim(life, helpers, w.ground, {
    heap: tapuachP.clone(),
    head: new Vector3(cx, topY, zSouth - 0.5),
    foot: new Vector3(cx, y0, keveshFootZ),
    gate: new Vector3(gateAt.x, y0, Lo.ZS - 2),
  });

  // the lamb, which the player pulls on a rope to the rings (for some korbanot a ram takes its place)
  const lamb = new Group();
  lamb.name = 'lamb';
  const bodies = { lamb: lambModel(), ram: ramModel() };
  lamb.add(bodies.lamb);
  lamb.visible = false;
  props.add(lamb);
  const poses = { lamb: new LambPose(bodies.lamb), ram: new LambPose(bodies.ram) };
  let lambPose = poses.lamb;
  const onRope = new LambOnRope(life, lamb, poses.lamb, w.ground);
  const setAnimal = (kind: 'lamb' | 'ram') => {
    if (bodies[kind].parent === lamb) return;
    unbind();
    lamb.clear(); // taken out, not hidden: aiming at it must not find the other
    lamb.add(bodies[kind]);
    lambPose = poses[kind];
  };
  /**
   * At the rings the animal is bound (akeidah: a foreleg tied to a hindleg) and lies on its side,
   * its head to the south and its face to the west, its neck held in the ring, and the
   * slaughterer stands on the east facing west (Tamid 4:1; Middot 3:5). The ring stands up
   * from the floor and closes round the neck.
   */
  let bound = false;
  let ringing = false; // you lay it down and bring its head into the ring yourself: bringLamb moves it
  let lie = 0; // 0 standing .. 1 lying bound
  /** Lying, how far its neck still is from the ring: it lies down behind the ring, and its head goes in through it. */
  const BEHIND = 0.85;
  /** To go in, the head is bent down, and the lamb moved a little, so that it goes through the middle (measured: it touches nothing). */
  const SLIP = { down: -0.9, ears: 0.75, x: -0.02, y: 0.04 };
  let tabaat: Object3D | null = null;
  const ringNeck = new Vector3();
  /** The ring's hinge in the floor: its northern edge (as built in world/vessels.ts). */
  const RING_R = SLAUGHTER.ringR;
  const setTabaat = (k: number) => {
    if (!tabaat) return;
    // it lies flat in the floor, and swings up on its hinge round the neck
    const a = k * (Math.PI / 2);
    tabaat.rotation.x = -a;
    tabaat.position.set(ringNeck.x, y0 + 0.06 + Math.sin(a) * RING_R, ringNeck.z - RING_R + Math.cos(a) * RING_R);
  };
  /** A place on the ring swung up by `k`: `at` radians from its eastern side (0) to its far edge, and the way the ring runs there. */
  const onRing = (k: number, at: number) => {
    const a = k * (Math.PI / 2);
    const out = new Vector3(0, Math.sin(a), Math.cos(a)); // from the hinge to the far edge
    const east = new Vector3(1, 0, 0);
    return {
      at: new Vector3(ringNeck.x, y0 + 0.06, ringNeck.z - RING_R).addScaledVector(out, RING_R * (1 + Math.sin(at))).addScaledVector(east, RING_R * Math.cos(at)),
      along: out.clone().multiplyScalar(Math.cos(at)).addScaledVector(east, -Math.sin(at)),
    };
  };
  /** Lying by `k`, its neck `behind` the ring, which is swung up by `up`; its head bent down to go in, by `bent`. */
  const poseBound = (k: number, behind = 0, up = k, bent = 0) => {
    lambPose.stretch(k);
    lamb.rotation.order = 'YXZ';
    lamb.position.set(ringNeck.x, y0 + k * lambPose.halfWidth, ringNeck.z);
    lamb.rotation.set(k * (Math.PI / 2), -Math.PI / 2, 0); // lying on its side, head to the south, legs to the east (face west)
    lamb.updateMatrixWorld(true);
    // the neck still rises a little from the back: turn the lamb so it goes straight through the ring
    const { dir } = lambPose.neck();
    lamb.rotation.y -= Math.atan2(dir.x, dir.z) * k;
    lamb.updateMatrixWorld(true);
    // and move it so the middle of the neck is in the middle of the ring
    const { at } = lambPose.neck();
    lamb.position.x += ringNeck.x - at.x;
    lamb.position.z += ringNeck.z - RING_R - at.z - behind;
    if (bent > 0) {
      // the ears laid back, and the head low, in the middle of the ring
      lamb.position.x += SLIP.x * bent;
      lamb.position.y += SLIP.y * bent;
      lamb.updateMatrixWorld(true);
      lambPose.slip(SLIP.down * bent, SLIP.ears * bent);
    }
    setTabaat(up);
  };
  const bind = (now = false, side = ringSide) => {
    const r = ringAt(side);
    ringNeck.set(r.x, y0, r.z);
    tabaat = find(`tabaat-tamid-${side}`) ?? null;
    bound = true;
    onRope.release();
    lie = now ? 1 : 0;
    poseBound(lie);
  };
  const unbind = () => {
    if (!bound) return;
    bound = false;
    lie = 0;
    setTabaat(0);
    lambPose.rest();
    lamb.rotation.set(0, lamb.rotation.y, 0, 'XYZ');
  };
  const atRing = (s: Spot, yaw: number): { s: Spot; yaw: number; ring: boolean } => {
    if (s !== ring) return { s, yaw, ring: false };
    placeRing();
    const r = ringAt(ringSide);
    // from the north, head to the south
    return { s: { x: r.x, z: r.z - 0.9, y: r.y }, yaw: -Math.PI / 2, ring: true };
  };
  const placeLamb = (s0: Spot, yaw0 = 0, standing = false) => {
    unbind();
    const { s, yaw, ring: r } = atRing(s0, yaw0);
    onRope.release();
    lamb.visible = true;
    lamb.position.set(s.x, s.y, s.z);
    lamb.rotation.set(0, yaw, 0, 'XYZ'); // on its legs
    if (r && !standing) bind(true);
  };

  // the parts, wrapped in linen, lying on the west side of the lower half of the kevesh (Tamid 4:3)
  const parts = bundleModel(5);
  parts.name = 'korban-parts';
  parts.position.set(keveshParts.x, keveshParts.y, keveshParts.z);
  parts.rotation.x = Math.atan2(topY - y0, keveshFootZ - zSouth) * -1;
  parts.visible = false;
  props.add(parts);
  const tableParts = tableMeatModel();
  tableParts.name = 'korban-parts-table';
  tableParts.position.copy(tableTop);
  tableParts.visible = false;
  props.add(tableParts);

  // the shechita itself (shechita.ts); the animal stays lying until its blood is thrown
  const shechita = new Shechita(life);
  const slaughterLamb = (c: Ctx) => shechita.act(c, { animal: lamb, bound, floor: w.ground(lamb.position.x, lamb.position.z) || y0 });
  /** The hook they hang it on: the middle row, on the south of the pillar nearest the table (as built in world/vessels.ts). */
  const pillarsZ = ringsZ0 - SLAUGHTER.rings - SLAUGHTER.tablesDepth - SLAUGHTER.mitbachayim / 2;
  let partsToKevesh = false;
  let seganIs: (() => { p: Person; back: () => void } | null) | null = null;
  const flayers = new Flayers(life, helpers, props, w.ground, new Vector3(cx - 6 + 0.05, y0 + 4.42, pillarsZ + 0.33), tableTop);
  /**
   * After the blood is thrown (Rambam, Ma'aseh HaKorbanot 5:18) other Kohanim take it, hang it on a hook, flay it
   * and cut it up, and lay its parts on the marble table. `wait`: until they lie there. `unseen`: it is done already
   * (the big animals of Yom Kippur).
   */
  const cutUp = async (c: Ctx, onTable: Object3D[] = [tableParts], o: { wait?: boolean; unseen?: boolean } = {}) => {
    const from = lamb.position.clone();
    lamb.visible = false;
    unbind();
    const lay = () => {
      for (const x of onTable) x.visible = true;
    };
    if (o.unseen) return lay();
    for (const x of onTable) x.visible = false;
    const onward: Onward | null = !partsToKevesh
      ? null
      : {
          // round the east of the Mizbeach (between the Ulam and the Mizbeach others are at work) to the foot of the kevesh
          way: [
            { x: cx + M.base / 2 + 4, z: mzNorth - 4 },
            { x: cx + M.base / 2 + 4, z: keveshFootZ + 1.5 },
            { x: keveshParts.x + 1, z: keveshFootZ + 2.5 },
          ],
          lay: parts.position.clone(),
          slope: parts.rotation.x,
          wine: wineJug.position.clone(),
          stand: { x: cx + M.kevesh.width / 2 + 5, z: keveshFootZ - 9 },
          offTable: () => onTable.forEach((x) => (x.visible = false)),
          onKevesh: () => {
            for (const x of onTable) x.visible = false;
            parts.visible = wineJug.visible = true;
          },
        };
    flayers.start(bodies.ram.parent === lamb ? 'ayil' : 'lamb', from, lay, onward);
    c.say(L('🥩 "אין מפשיטין אותן עד שייזרק הדם": עכשיו כהנים אחרים תולים אותו על אחד הווים, מפשיטים ומנתחים, ומניחים את הנתחים על שולחן השיש', '🥩 "They are not flayed until the blood is thrown": now other Kohanim hang it on one of the hooks, flay it and cut it up, and lay the pieces on the marble table'), 'note');
    if (o.wait === false) return void (await c.sleep(2500));
    c.sub({ hint: L('הכהנים מפשיטים את הקרבן ומנתחים אותו. לכו אל שולחן השיש שבבית המטבחיים', 'The Kohanim flay the korban and cut it up. Go to the marble table in the slaughter area'), where: partsTable });
    c.onEnd(() => flayers.finish());
    await c.until(() => !flayers.busy);
  };

  // The blood of the Tamid, an olah, is thrown below the chut hasikra on the north-east and
  // south-west corners, so each throw wets two sides ("two that are four"), and the rest is
  // poured on the southern yesod (Zevachim 5:4; Middot 3:1).
  const hs = (M.base - 2) / 2; // the wall above the yesod
  const markY = y0 + M.yesodHeight + 1.9;
  let markN = 0;
  const mark = (x: number, z: number, nx: number, nz: number, flip = false) => {
    const m = bloodMark(new Vector3(x, markY, z), new Vector3(nx, 0, nz), 3, markN++);
    if (flip) m.scale.set(-0.85, 0.9, 1); // so the two sides of a corner don't match
    props.add(m);
    return m;
  };
  const neMarks = [mark(cx + hs, cz - hs + 0.8, 1, 0), mark(cx + hs - 0.8, cz - hs, 0, -1, true)];
  const swMarks = [mark(cx - hs, cz + hs - 0.8, -1, 0), mark(cx - hs + 0.8, cz + hs, 0, 1, true)];
  const pool = bloodMark(new Vector3(cx - hs - 0.45, y0 + M.yesodHeight + 0.01, cz + hs + 0.5), new Vector3(0, 1, 0), 1.1, 4);
  props.add(pool);
  const bloodMarks = [...neMarks, ...swMarks, pool];
  const neCorner = new Vector3(cx + hs, markY + 0.5, cz - hs);
  const swCorner = new Vector3(cx - hs, markY + 0.5, cz + hs);

  // Where things come from: the kaf in Beit Avtinas, the oil in Beit HaShemaniyah, the wood by the kevesh (sources.ts)
  const src = setupSources(life, {
    find,
    ground: w.ground,
    props,
    woodAt: { x: cx + M.kevesh.width / 2 + M.smallKevesh.width + 3.5, z: keveshFootZ - 7 },
  });

  // The wine for the nesech: the ninth Kohen carries it to the kevesh with the parts (Tamid 4:3),
  // and it is poured into the eastern silver cup at the south-west corner (Sukkah 4:9).
  const wineJug = jugModel();
  wineJug.position.set(keveshParts.x + 1.6, keveshParts.y + 0.15, keveshParts.z - 0.6);
  wineJug.scale.setScalar(0.7);
  wineJug.visible = false;
  props.add(wineJug);
  const sefelObj = find('sefel-yayin');
  const sefel = sefelObj ? wp(sefelObj) : new Vector3(cx - (M.base - 4) / 2 + 1.9, topY + 0.07, cz + (M.base - 4) / 2 - 0.45);
  // (exact: a step back from the jug would be into the second ma'arachah)
  const wineSpot: Spot = { ...S(sefel.x + 2.5, sefel.z - 2.2, 135, topY), exact: true };

  // the Kohen Gadol on a weekday and on Shabbat (kohen-gadol-day.ts); he walks on the kevesh and
  // the top of the Mizbeach too
  const kgGround = (x: number, z: number): number => {
    if (Math.abs(x - cx) < 8 && z > zSouth && z < keveshFootZ) return keveshY(z);
    if (Math.abs(x - cx) < M.base / 2 - 1 && Math.abs(z - cz) < M.base / 2 - 1) return topY;
    return w.ground(x, z);
  };
  const kgd = kohenGadolDay(life, kgGround, helpers, {
    ulamTop,
    insideGate,
    keveshFoot: new Vector3(cx + 3, y0, keveshFootZ + 2),
    keveshMid: new Vector3(cx + 3, keveshY(zSouth + 14), zSouth + 14),
    byFire: new Vector3(byFire.x + 1.5, topY, byFire.z),
    keveshHead: new Vector3(cx + 3, topY, keveshHead.z),
    fire,
    sefel,
    wineSpot: new Vector3(wineSpot.x, topY, wineSpot.z),
    lishkah: (() => {
      const e = find('item:lishkat-haeitz');
      const b = e ? new Box3().setFromObject(e).getCenter(new Vector3()) : new Vector3(Lo.xYisrael - 94, y0, Lo.ZN + 6);
      return new Vector3(b.x + 2, y0, b.z + 3);
    })(),
    // out of his chamber along the north side (clear of the Ulam), round the marble tables and past the rings, to the Duchan and back
    walk: [new Vector3(Lo.xUlamFront + 6, y0, Lo.ZN + 8), new Vector3(cx + 4, y0, Lo.ZN + 10), new Vector3(Lo.xYisrael - 8, y0, Lo.ZN + 10), new Vector3(Lo.xYisrael - 6, y0, Lo.C - 8)],
  });
  /** The afternoon: he offers only the second half of his chavitin (more-steps.ts sets it). */
  let kgEvening = false;
  /** He is seen only by a Kohen on a weekday or Shabbat (Yom Kippur has its own). */
  const kgHere = (c: Ctx) => c.role() === 'kohen';

  // the silver machta for terumat hadeshen: "the machta is put in the corner between the
  // kevesh and the Mizbeach, on the west of the kevesh" (Tamid 1:4)
  const deshenMachta = machtaModel();
  deshenMachta.getObjectByName('coals')!.visible = false;
  // a panful of ash from the burnt-through coals, a few still glowing (Tamid 1:4)
  const deshenAsh = new Group();
  deshenAsh.add(ashHeap(0.25, 0.06), charcoal(0.22, 0.22, 8, 7, 0.045));
  deshenAsh.position.y = 0.03;
  deshenAsh.visible = false;
  deshenMachta.getObjectByName('coals')!.parent!.add(deshenAsh);
  /** Dip the held machta down and up again, as if scooping. */
  const dip = (o: Object3D, depth = 0.25, ms = 900) =>
    new Promise<void>((done) => {
      const y0m = o.position.y;
      const r0 = o.rotation.x;
      let t = 0;
      const stop = life.addUpdatable({
        update: (dt: number) => {
          t += dt * 1000;
          const k = Math.sin(Math.min(1, t / ms) * Math.PI);
          o.position.y = y0m - depth * k;
          o.rotation.x = r0 - 0.5 * k;
          if (t >= ms) {
            o.position.y = y0m;
            o.rotation.x = r0;
            stop();
            done();
          }
        },
      });
    });
  const machtaStand = stand(1.3);
  // The small kevashim fill the corner itself (vessels.ts), so it stands just past them, by the Mizbeach.
  const machtaAt = { x: cx - M.kevesh.width / 2 - 2 * M.smallKevesh.width - 1.1, z: zSouth + 1.4 };
  const machtaY = w.ground(machtaAt.x, machtaAt.z);
  machtaStand.stand.position.set(machtaAt.x, Number.isNaN(machtaY) ? y0 : machtaY, machtaAt.z);
  machtaStand.stand.visible = false;
  props.add(machtaStand.stand);
  const machtaStandSpot = S(machtaStand.stand.position.x - 1.5, machtaStand.stand.position.z + 2.4, 0, machtaStand.stand.position.y);

  let cloud: { stop: () => void; obj: Object3D } | null = null;
  const ketoretCloud = () => {
    if (cloud || !ketoretAnchor) return;
    const c = smokeParticles(0.8, 0.8, 30, false);
    c.material.uniforms.uC0.value.setRGB(0.95, 0.94, 0.9);
    c.material.uniforms.uC1.value.setRGB(0.98, 0.97, 0.95);
    c.material.uniforms.uC2.value.setRGB(1, 1, 1);
    c.position.copy(wp(ketoretAnchor));
    scene.add(c);
    cloud = { stop: life.addUpdatable(c), obj: c };
    smokeInHall(40);
    window.setTimeout(() => {
      cloud?.stop();
      cloud?.obj.removeFromParent();
      cloud = null;
    }, 40000);
  };

  /**
   * Tend the Menorah's lamps with the oil jug: the same take-and-use as in free play
   * (src/engine/activities.ts), until lamps `from`..`upTo` are done.
   */
  const tendLamps = async (c: Ctx, from: number, upTo: number) => {
    const kuz = life.tools.get('kuz');
    if (!kuz || !menorah) return;
    const done = () => kuz.state.tended as number;
    kuz.state.limit = upTo;
    if (done() < from || done() >= upTo) kuz.state.tended = from;
    const kuzSpot = (): Spot => {
      const kp = wp(kuz.home);
      return src.kuzIsAtOil() ? S(kp.x + 1.8, kp.z, -90) : S(kp.x + 1.5, kp.z, 90, Lo.heichalFloor);
    };
    const holding = () => life.tools.held === kuz;
    c.sub({
      hint: () =>
        holding()
          ? L(`הביטו במנורה ולחצו E כדי להיטיב נר (${done()} מתוך ${upTo})`, `Look at the Menorah and press E to tend a lamp (${done()} of ${upTo})`)
          : src.kuzIsAtOil()
            ? L('קודם ממלאים את הכוז בשמן זית זך. לכו ללשכת בית שמניה, בפינה הדרומית-מערבית של עזרת הנשים, וקחו את הכוז', 'First the kuz is filled with pure olive oil. Go to Lishkat Beit HaShemaniyah, in the south-west corner of Ezrat Nashim, and take the kuz')
            : L('קחו את הכוז, שהשארתם על המעלה שלפני המנורה', 'Take the kuz you left on the step before the Menorah'),
      where: () => (holding() ? menorahSpot : kuzSpot()),
      look: () => (holding() ? lampsAt ?? mn : wp(kuz.model)),
      target: () => (holding() ? menorah : kuz.model),
    });
    await c.until(() => done() >= upTo);
    await c.sleep(900); // the last lamp is lit again
    // he leaves the kuz on the second step before the Menorah (Tamid 3:9)
    src.kuzAtMenorah();
    if (life.tools.held === kuz) life.tools.putBack();
  };

  const sound = (name: string, v = 1) => life.audio.play(name, v);
  /** The two Kohanim blow: they lift the trumpets, and TRUMPET_LEAD seconds later the sound begins. */
  const trumpets = () => {
    trumpetersBlow(TRUMPET_CALL);
    const a = life.audio;
    if (!a.isUnlocked) return;
    const out = a.ctx.createGain();
    out.gain.value = 0.9;
    out.connect(a.sfx);
    const end = trumpetCall(a.ctx, out, a.ctx.currentTime + TRUMPET_LEAD);
    window.setTimeout(() => out.disconnect(), (end - a.ctx.currentTime) * 1000 + 500);
  };

  // The Ketoret is the existing take-and-use activity; follow its steps.
  let lastGuideStep = '';
  let ketoretCount = 0;
  let blowCount = 0;
  {
    const set = guide.set.bind(guide);
    guide.set = (a, s) => {
      lastGuideStep = s.en;
      set(a, s);
    };
    const done = guide.done.bind(guide);
    guide.done = (m) => {
      if (m.en.includes('You offered the ketoret')) ketoretCount++;
      if (m.en.includes('You blew the trumpet')) blowCount++;
      done(m);
    };
  }

  // The coals for the ketoret come from the second ma'arachah (Tamid 2:5; 5:5). While a Tamid
  // runs, the machta can only be filled there, not at the great fire.
  const secondTarget: Object3D = secondStack ?? (() => {
    const o = new Mesh(new CylinderGeometry(1, 1, 1.5, 8), new MeshStandardMaterial({ visible: false }));
    o.position.set(second.x, topY + 0.75, second.z);
    o.userData.collision = 'none';
    props.add(o);
    return o;
  })();
  life.tools.target(secondTarget, {
    tool: 'machta',
    range: 8,
    label: L('מילוי המחתה בגחלים מהמערכה השנייה', 'Fill the machta with coals from the second ma\'arachah'),
    enabled: (t) => !t.state.coals && life.eye.distanceTo(second) < 7,
    use: (t) => {
      t.state.coals = true;
      const coals = t.model.getObjectByName('coals');
      if (coals) coals.visible = true;
      life.audio.play('coals', 0.4);
      haptics.play('coals');
      if (guide.current) guide.set(guide.current.activity, L('הביאו את הגחלים אל ההיכל, אל מזבח הזהב', 'Bring the coals into the Heichal, to the golden Mizbeach'));
    },
  });
  {
    const items = (life.interactions as unknown as { items: Map<Object3D, Interactable[]> }).items;
    for (const it of items.get(mizbeach) ?? []) {
      const lab = typeof it.label === 'function' ? it.label() : it.label;
      if (!lab.en.startsWith('Fill the machta')) continue;
      const orig = it.enabled;
      it.enabled = () => !tamidRunning() && (orig?.() ?? true);
    }
  }

  // ---------- small shared bits ----------
  const tamidRunning = () => document.body.classList.contains('tamid-on');
  /** A payis: everyone holds out a finger, the memuneh picks a number and counts round the circle. */
  const payis = async (c: Ctx, won: Label) => {
    // the Kohanim of the beit av are standing round in a circle already, the memuneh in the
    // middle, with a gap on the side you come from
    const me = life.eye.clone();
    const d = Math.hypot(me.x - gazit.x, me.z - gazit.z);
    const away = d > 1 ? { x: gazit.x + ((me.x - gazit.x) / d) * 3.6, z: gazit.z + ((me.z - gazit.z) / d) * 3.6 } : { x: gazit.x + 3, z: gazit.z };
    const circle = helpers.payisCircle(gazit.x, gazit.z, away.x, away.z);
    c.onEnd(() => circle.remove());
    // your own place, in the gap they left in the ring: the middle is the memuneh's
    const place: Spot = { x: away.x, z: away.z, y: gazit.y, exact: true };
    await c.go(place, L('לכו אל לשכת הגזית, למקום הפייס', 'Walk to Lishkat HaGazit, to the payis'), 2);
    const s = c.spot(gazit.x, gazit.y, gazit.z, [3, 4, 3]);
    await c.press(s, L('הוציאו אצבע', 'Hold out a finger'), L('עומדים במעגל. הביטו באמצע ולחצו E כדי להוציא אצבע', 'Stand in the circle. Look at the middle and press E to hold out a finger'), { where: place, look: new Vector3(gazit.x, gazit.y + 2.4, gazit.z) });
    const hand = payisHand();
    c.carry(hand, { position: new Vector3(0.2, -0.32, -0.95) });
    raiseIn(life, hand, 0.3);
    // everyone who wants the avodah holds out a finger (one each, Yoma 22a)
    circle.kohanim.forEach((k, i) => setTimeout(() => k.raiseHand(true), 150 + i * 90));
    const n = 20 + Math.floor(Math.random() * 60);
    c.say(L(`הממונה אומר: ${n}! וסופר את האצבעות סביב המעגל…`, `The memuneh calls ${n}! and counts the fingers round the circle…`));
    // the memuneh turns round the circle as he counts, and stops at you
    const all = [...circle.kohanim, { root: { position: new Vector3(away.x, 0, away.z) } }];
    for (let k = 0; k < all.length * 2; k++) {
      const p = all[k % all.length].root.position;
      circle.memuneh.faceTowards(p.x, p.z);
      await c.sleep(2600 / (all.length * 2));
    }
    circle.memuneh.faceTowards(away.x, away.z);
    c.chime(0.4, 'step');
    c.say({ he: `🎉 המספר נפל עליכם! ${won.he}`, en: `🎉 The count stopped on you! ${won.en}` }, 'done');
    for (const k of circle.kohanim) k.raiseHand(false);
    await c.sleep(1800);
    c.drop();
  };

  const update = (dt: number) => {
    helpers.update();
    flayers.update(dt);
    ashKohanim.update(dt);
    if (!lamb.visible) {
      unbind();
      return;
    }
    if (bound && lie < 1 && !ringing) {
      lie = Math.min(1, lie + dt / 0.9);
      poseBound(lie * lie * (3 - 2 * lie));
    }
    onRope.update(dt);
  };

  // ---------- terumat hadeshen, piece by piece ----------
  const layMachta = () => {
    machtaStand.stand.visible = true;
    deshenMachta.removeFromParent();
    deshenMachta.position.set(0, 0, 0);
    deshenMachta.rotation.set(0, 0, 0);
    deshenAsh.visible = false;
    machtaStand.top.add(deshenMachta);
  };
  // held like the ketoret machta: handle toward you, pan forward
  const holdMachta = (c: Ctx) => c.carry(deshenMachta, { position: new Vector3(0.18, -0.5, -1.25), rotation: [0, -Math.PI / 2 + 0.12, 0] });
  const scoopAsh = async (c: Ctx) => {
    // into the middle of the fire, among the burnt-through coals, and out with a panful of ash
    const dig = fire.clone().lerp(life.eye.setY(topY), 0.35).setY(topY + 0.2);
    ashPuff(life, dig, 1.1);
    const scoop = dip(deshenMachta);
    window.setTimeout(() => (deshenAsh.visible = true), 450);
    await scoop;
    c.chime(0.2, 'ash');
  };
  const putAsh = async (c: Ctx, at: { x: number; z: number } = deshenSpot) => {
    await dip(deshenMachta, 0.35, 700);
    deshenAsh.visible = false;
    ashPuff(life, new Vector3(at.x, deshenSpot.y + 0.1, at.z), 0.8);
    deshen.position.x = at.x;
    deshen.position.z = at.z;
    deshen.visible = true;
    deshen.scale.setScalar(0.2);
    // the whole heap grows, not only its width
    await c.until(() => deshen.scale.setScalar(Math.min(1, deshen.scale.x + 0.06)).x >= 1);
    c.drop();
  };

  /** The second Kohen of the gate, with a lamp for the dark cell. */
  const gateFriend = (c: Ctx, x: number, z: number): Person => {
    const friend = helpers.kohen(x, z, 180, 3);
    // before dawn, with the great gate shut, it is dark in there: his lamp is what you see by
    inTheDark(true);
    const lamp = helpers.lamp();
    lamp.userData.strength = 3.4;
    c.onEnd(() => inTheDark(false));
    friend.holdUp();
    helpers.inHand(friend, lamp);
    c.onEnd(() => {
      friend.remove();
      life.doors.find((d) => d.pair === 'pishpash')?.set(false);
    });
    return friend;
  };
  /** He goes in before you: through the small door, into the cell, and out to his leaf of the great gate. */
  const friendLeads = async (c: Ctx, friend: Person): Promise<void> => {
    const doorX = Lo.hallEast + 3;
    const hallZ = Lo.C - Lo.innerHalf;
    const inHall = () => Math.abs(life.eye.z - Lo.C) < Lo.innerHalf && life.eye.x < Lo.hallEast;
    const inside = () => life.eye.x < Lo.hallEast + 1;
        await friend.walkTo(Lo.hallEast + 6 + 1, pishpashSpot.z);
    await friend.walkTo(doorX, pishpashSpot.z);
    await friend.walkTo(inCell.x, inCell.z);
    friend.faceTowards(doorX, pishpashSpot.z);
    await c.until(() => inside() || inHall());
    await friend.walkTo(inCell.x, hallZ + 1.5);
    await friend.walkTo(insideGate.x - 1.5, hallZ + 3);
    friend.faceTowards(inCell.x, inCell.z);
    await c.until(inHall);
    // on to his own leaf, clear of yours as it swings
    await friend.walkTo(insideGate.x + 0.5, insideGate.z + 4);
    friend.faceTowards(Lo.hallEast, Lo.C + 2);
  };

  /** "One took the magrefah and threw it" (Tamid 5:6): a Kohen who holds it upright, and throws it down in its place on the floor. */
  const magrefahKohen = (c: Ctx): { at: Vector3; throwIt: () => Promise<void> } => {
    const lying = find('item:magrefah');
    const at = lying ? wp(lying) : new Vector3(between.x - 2, y0, between.z);
    const kohen = helpers.kohen(at.x + 0.3, at.z + 1.6, 90, 311);
    c.onEnd(() => kohen.remove());
    const held = new Group();
    held.userData.grip = 1.5;
    if (lying) {
      // the same one, stood on the end of its handle
      const m = lying.clone(true);
      m.traverse((o) => (o.userData.collision = 'none'));
      m.position.set(0, 1.9, 0);
      m.rotation.set(0, 0, -Math.PI / 2);
      m.visible = true;
      held.add(m);
      lying.visible = false;
      c.onEnd(() => (lying.visible = true));
    }
    helpers.inHand(kohen, held);
    kohen.holdUp();
    return {
      at,
      throwIt: async () => {
        kohen.raiseHand(true);
        await c.sleep(350);
        // out of his hand, over, and down flat
        kohen.held = null;
        const model = held.children[0];
        if (lying && model) {
          life.scene.attach(model);
          const from = { p: model.position.clone(), q: model.quaternion.clone() };
          const q = lying.getWorldQuaternion(new Quaternion());
          const began = performance.now();
          let k = 0;
          c.onEnd(() => model.removeFromParent());
          await c.until(() => {
            k = Math.min(1, (performance.now() - began) / 420);
            model.position.lerpVectors(from.p, at, k);
            model.position.y += Math.sin(k * Math.PI) * 0.9;
            model.quaternion.slerpQuaternions(from.q, q, k);
            return k >= 1;
          });
          model.removeFromParent();
          lying.visible = true;
        }
        held.removeFromParent();
        sound('magrefah', 2);
        callLeviim();
        kohen.raiseHand(false);
      },
    };
  };

  /** The mizrak with the blood is in your hands: to throw from it on two corners, and pour out the rest. */
  const takeBlood = (c: Ctx) => {
    const mizrak = mizrakModel();
    const blood = mizrak.getObjectByName('blood')!;
    blood.visible = true;
    c.carry(mizrak, { position: new Vector3(0.2, -0.45, -0.75) });
    const level = (k: number) => {
      blood.scale.set(1 - 0.25 * (1 - k), Math.max(0.05, k), 1 - 0.25 * (1 - k));
      blood.position.y = 0.07 + 0.05 * k;
      blood.visible = k > 0;
    };
    const throwAt = async (corner: Vector3, marks: { show: (ms?: number) => void }[], left: number) => {
      const from = mizrak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.2, 0));
      level(left);
      // a flick of the wrist: the mizrak tips forward and back
      mizrak.rotation.x = -0.7;
      c.feel('fling');
      window.setTimeout(() => (mizrak.rotation.x = 0), 350);
      await liquid(life, from, corner, {
        color: 0x5a0709,
        ms: 280,
        arc: 0.5,
        width: 0.075,
        drops: 16,
        splash: 26,
        onLand: () => {
          marks.forEach((m) => m.show(60)); // on the wall the moment it hits
          c.chime(0.2, 'blood');
        },
      });
    };
    const pourRest = async () => {
      // the rest of the blood goes on the southern yesod
      const from = mizrak.getWorldPosition(new Vector3());
      level(0);
      mizrak.rotation.x = -1.2;
      await liquid(life, from, pool.position, {
        color: 0x5a0709,
        ms: 420,
        arc: 0.15,
        width: 0.03,
        hold: 900,
        drops: 6,
        splash: 10,
        normal: new Vector3(0, 1, 0),
        onLand: () => pool.show(500),
      });
      mizrak.rotation.x = 0;
    };
    return { throwAt, pourRest };
  };

  const rakeUp = (c: Ctx) => {
    ashPuff(life, tapuachP.clone().setY(topY + 0.3), 2.2, 1800);
    if (tapuach) tapuach.scale.setScalar(1.25);
    rake();
    c.chime(0.2, 'ash');
  };
  const saltParts = async (c: Ctx) => {
    c.chime(0.25, 'salt');
    await sprinkleSalt(life, () => new Vector3(keveshParts.x, keveshParts.y + 0.5, keveshParts.z), { spread: 1, height: 1.1, ms: 1900 });
  };

  /** Three trumpet blasts every morning when the gates open (Sukkah 5:5). */
  const gateBlasts = async (c: Ctx) => {
    trumpets();
    c.say(L('🎺 תקיעה, תרועה, תקיעה! בכל בוקר תוקעים בחצוצרות כשפותחים את השערים', '🎺 Tekiah, teruah, tekiah! Every morning the trumpets blow when the gates open'), 'note');
    await c.sleep(3500);
  };

  // ---------- the steps ----------
  const steps: StepDef[] = [
    {
      id: 'payis1',
      title: L('הפייס הראשון', 'The first payis'),
      about: L(
        'לפני עלות השחר הכהנים טובלים ומתאספים בלשכת הגזית. מי שרוצה לתרום את המזבח מוציא אצבע, והממונה סופר. מי שהמספר נופל עליו זוכה.',
        'Before dawn the Kohanim immerse and gather in Lishkat HaGazit. Whoever wants to clear the ash from the Mizbeach holds out a finger, and the memuneh counts. Whoever the count stops on wins.',
      ),
      source: L('תמיד א, ב; יומא ב, א–ב', 'Tamid 1:2; Yoma 2:1–2'),
      serve: (c) => payis(c, L('זכיתם בתרומת הדשן', 'You won terumat hadeshen')),
      levi: async (c) => {
        await c.go(nikanor, L('הכהנים בפייס. אתם הלויים שומרים על המקדש: לכו אל שער ניקנור ועמדו על המשמר', 'The Kohanim are holding the payis. You Levi\'im guard the Temple: walk to the Nikanor Gate and stand guard'), 3);
        c.say(L('🛡️ אתם על המשמר! 21 מקומות שמרו הלויים, ו-3 הכהנים (תמיד א, א)', '🛡️ You\'re on guard! The Levi\'im guarded 21 places, and the Kohanim 3 (Tamid 1:1)'), 'done');
        await c.sleep(2500);
      },
      yisrael: async (c) => {
        await c.go(ezratYisrael, L('אתם מאנשי המעמד, שבאו לעמוד ליד הקרבן בשם כל ישראל. לכו לעזרת ישראל', 'You are one of the Ma\'amad, who came to stand by the korban for all of Israel. Walk to Ezrat Yisrael'), 3);
        c.say(L('🙏 כאן תעמדו ותראו את כל העבודה. רק כהנים נכנסים לעזרת הכהנים', '🙏 You\'ll stand here and watch all the service. Only Kohanim go into Ezrat Kohanim'), 'done');
        await c.sleep(2500);
      },
      watch: ezratYisrael,
    },
    {
      id: 'kiyor',
      title: L('קידוש ידיים ורגליים', 'Washing at the Kiyor'),
      about: L('לפני כל עבודה הכהן רוחץ ידיים ורגליים מהכיור: יד ימין על רגל ימין, יד שמאל על רגל שמאל.', 'Before any service a Kohen washes his hands and feet from the Kiyor: right hand on right foot, left hand on left foot.'),
      source: L('תמיד א, ד; זבחים יט ב', 'Tamid 1:4; Zevachim 19b'),
      serve: async (c) => {
        await c.go(kiyorSpot, L('לכו אל הכיור, בין האולם למזבח', 'Walk to the Kiyor, between the Ulam and the Mizbeach'), 3.5);
        if (kiyor) await c.press(kiyor, L('רחיצת ידיים ורגליים', 'Wash hands and feet'), L('הביטו בכיור ולחצו E', 'Look at the Kiyor and press E'), { where: kiyorSpot });
        c.say(L('💧 ידיים ורגליים נקיות. אפשר להתחיל לעבוד!', '💧 Hands and feet washed. Time to start!'), 'done');
        await c.sleep(1200);
      },
      watch: ezratYisrael,
    },
    {
      id: 'deshen',
      title: L('תרומת הדשן', 'Terumat hadeshen'),
      about: L(
        'הכהן לוקח מחתת כסף, עולה לראש המזבח, חותה מן האפר שבאמצע ויורד. את האפר הוא מניח על הרצפה, מזרחית לכבש. זה לא ניקיון: מרימים רק מחתה אחת, וזו מצווה בכל יום.',
        'The Kohen takes a silver machta, goes up to the top of the Mizbeach, scoops some ash from the middle and comes down. He puts the ash on the floor, east of the kevesh. This is not cleaning: only one panful is lifted, and it is a mitzvah every day.',
      ),
      source: L('תמיד א, ד; ויקרא ו, ג', 'Tamid 1:4; Vayikra 6:3'),
      serve: async (c) => {
        layMachta();
        await c.press(deshenMachta, L('לקחת את מחתת הכסף', 'Take the silver machta'), L('קחו את מחתת הכסף. היא מונחת בפינה בין הכבש למזבח, ממערב לכבש', 'Take the silver machta. It lies in the corner between the kevesh and the Mizbeach, west of the kevesh'), { where: machtaStandSpot, hit: [1.4, 2.4, 1.4] });
        holdMachta(c);
        await c.go(byFire, L('עלו בכבש לראש המזבח, אל האש', 'Walk up the kevesh to the top of the Mizbeach, to the fire'), 4);
        await c.press(mizbeach, L('חתיית אפר במחתה', 'Scoop ash into the machta'), L('הביטו באש ולחצו E כדי לחתות מן האפר', 'Look at the fire and press E to scoop up some ash'), {
          where: byFire,
          range: 12,
          enabled: () => life.eye.distanceTo(fire) < 10,
          look: fire,
        });
        await scoopAsh(c);
        c.say(L('המחתה מלאה באפר ובגחלים לוחשות מתוך המערכה', 'The machta is full of ash and glowing coals from inside the fire'));
        const s = c.spot(deshenSpot.x, deshenSpot.y, deshenSpot.z, [1.6, 3.5, 1.6]);
        await c.press(s, L('הנחת האפר על הרצפה', 'Put the ash down on the floor'), L('רדו מהכבש והניחו את האפר על הרצפה, מזרחית לכבש', 'Go down the kevesh and put the ash on the floor, east of the kevesh'), { where: deshenSpot });
        await putAsh(c);
      },
      result: () => {
        deshen.visible = true;
        machtaStand.stand.visible = false;
      },
      watch: ezratYisrael,
    },
    {
      id: 'maarachah',
      title: L('סידור המערכה', 'Arranging the fire'),
      about: L(
        'הכהנים עולים עם מגרפות, וגורפים את האפר אל התפוח, תל אפר גדול באמצע המזבח. כשהתפוח גדול מדי, מוציאים את הדשן אל מחוץ לעיר. אחר כך מסדרים עצים: מערכה גדולה לקרבנות, ומערכה שנייה קטנה לגחלים של הקטורת.',
        'The Kohanim go up with magrefot and rake the ash onto the tapuach, a big mound of ash in the middle of the Mizbeach. When the tapuach is too big, the ash is taken out of the city. Then they arrange the wood: a big fire for the korbanot, and a second small one for the ketoret coals.',
      ),
      source: L('תמיד ב, א–ה; תמיד ה, ה; ויקרא ו, ד; מידות ב, ה', 'Tamid 2:1–5; Tamid 5:5; Vayikra 6:4; Middot 2:5'),
      serve: async (c) => {
        // stand on the west side of the ash pile, away from the fire on the east (Tamid 2:4)
        const tp = S(tapuachP.x - 5, tapuachP.z, -90, topY);
        // his brothers saw that he had come down, and came running with the magrefot (Tamid 2:1)
        takingOut = day === BIG && life.music?.day !== 6;
        ashKohanim.come(takingOut);
        c.onEnd(() => ashKohanim.clear());
        const heapR = heap.scale.x;
        const loose = looseAsh(tapuachP, heapR);
        props.add(loose);
        c.onEnd(() => loose.removeFromParent());
        c.carry(ownRake(), { position: new Vector3() });
        c.say(L('אחיכם הכהנים רצים לעלות אתכם, וגם בידיכם מגרפה', 'Your brothers the Kohanim run to go up with you, and you hold a magrefah too'));
        await c.go(tp, L('עלו שוב לראש המזבח', 'Go back up to the top of the Mizbeach'), 4);
        await c.press(tapuach ?? tapuachModel ?? mizbeach, L('לגרוף את האפר אל התפוח', 'Rake the ash onto the tapuach'), L('הביטו בתל האפר ולחצו E', 'Look at the mound of ash and press E'), { where: tp, range: 10 });
        ashKohanim.hurry();
        // three long pushes, seen from your own eyes
        c.drop();
        await rakeScene(life, c, tapuachP, heapR, loose, rakeBy, () => c.chime(0.2, 'ash'));
        rakeBy(1);
        if (tapuach) tapuach.scale.setScalar(1.25);
        raked = true;
        nextDay();
        if (takingOut) {
          // (those who rake go on till the talk is over)
          await c.talk({ who: L('כהן', 'A Kohen'), icon: '🏺', text: L('התפוח גדול, ואין מקום למערכה. לבשנו בגדים פחותים, ואנחנו מורידים את הדשן בפסכתר, כלי נחושת גדול, ומוציאים אותו אל מחוץ לעיר, למקום טהור.', 'The tapuach is big, and there is no room for the fire. We have put on lesser garments, and we bring the ash down in the psachter, a big copper vessel, and take it out of the city, to a clean place.') });
          ashKohanim.takeOut(takeBy, () => takeBy(1));
        }
        ashKohanim.leave();
        // the logs come from Lishkat Dir HaEtzim, where they were checked for worms (sources.ts)
        const ws = S(src.woodSpot.x, src.woodSpot.z, src.woodYaw);
        const woodHint = src.woodFromDir
          ? L('רדו מהמזבח ולכו ללשכת דיר העצים, בפינה הצפונית-מזרחית של עזרת הנשים. שם כהנים בעלי מום בודקים כל עץ שאין בו תולעת. קחו גזרי עצים מהעצים שכבר נבדקו', 'Go down from the Mizbeach to Lishkat Dir HaEtzim, in the north-east corner of Ezrat Nashim. There Kohanim with a blemish check every log for worms. Take some logs that were already checked')
          : L('רדו מהמזבח והביאו גזרי עצים מערימת העצים שליד הכבש', 'Go down and bring logs from the woodpile beside the kevesh');
        await c.press(src.woodStack, L('לקחת גזרי עצים', 'Take some logs'), woodHint, { where: ws, range: 7, hit: [2.6, 1.6, 2] });
        c.carry(src.logs(), { position: new Vector3(0, -0.55, -0.9) });
        await c.go(byFire, L('עלו בכבש אל המערכה הגדולה', 'Walk up the kevesh to the great ma\'arachah'), 4);
        await c.press(mizbeach, L('סידור עצים במערכה הגדולה', 'Put new wood on the great ma\'arachah'), L('הביטו באש ולחצו E כדי להוסיף עצים', 'Look at the fire and press E to add wood'), {
          where: byFire,
          range: 12,
          enabled: () => life.eye.distanceTo(fire) < 10,
          look: fire,
        });
        freshBig.visible = true;
        c.drop();
        c.chime(0.2, 'wood');
        const s2 = c.spot(second.x, topY, second.z, [2, 3, 2]);
        await c.press(s2, L('סידור המערכה השנייה', 'Arrange the second ma\'arachah'), L('לכו אל המערכה השנייה, בפינה הדרומית-מערבית, והוסיפו עצים', 'Go to the second ma\'arachah, by the south-west corner, and add wood'), { where: secondSpot, range: 8 });
        freshSmall.visible = true;
        c.say(L('🔥 שתי המערכות בוערות: הגדולה לקרבנות, והשנייה לגחלי הקטורת', '🔥 Both fires are burning: the great one for the korbanot, and the second for the ketoret coals'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        if (tapuach) tapuach.scale.setScalar(1.25);
        if (!raked) rake();
        freshBig.visible = freshSmall.visible = true;
      },
      watch: ezratYisrael,
    },
    {
      id: 'payis2',
      title: L('הפייס השני', 'The second payis'),
      about: L(
        'פייס שני מחלק 13 תפקידים: מי שוחט, מי זורק את הדם, מי מדשן את מזבח הזהב, מי מטיב את המנורה, ומי מעלה את האיברים. במשחק הזה אתם זוכים בכולם!',
        'A second payis gives out 13 jobs: who slaughters, who throws the blood, who cleans the golden Mizbeach, who tends the Menorah, and who carries the parts. In this game you win all of them!',
      ),
      source: L('תמיד ג, א', 'Tamid 3:1'),
      serve: (c) => payis(c, L('זכיתם בכל 13 התפקידים', 'You won all 13 jobs')),
      watchText: L(
        'בלשכת הגזית עורכים פייס שני, ומחלקים 13 תפקידים: מי שוחט, מי זורק את הדם, מי מדשן את מזבח הזהב, מי מטיב את המנורה, ומי מעלה את האיברים.',
        'In Lishkat HaGazit a second payis gives out 13 jobs: who slaughters, who throws the blood, who cleans the golden Mizbeach, who tends the Menorah, and who carries the parts.',
      ),
      watch: ezratYisrael,
    },
    {
      id: 'barkai',
      title: L('ברקאי!', 'Barkai!'),
      about: L(
        'הממונה אומר: צאו וראו אם הגיע זמן השחיטה. אחד עולה למקום גבוה ומביט מזרחה. כשהאור מגיע עד חברון הוא קורא: "ברקאי!"',
        'The memuneh says: go and see if it is time to slaughter. Someone climbs up high and looks east. When the light reaches all the way to Chevron he calls out: "Barkai!"',
      ),
      source: L('תמיד ג, ב', 'Tamid 3:2'),
      serve: async (c) => {
        await c.go(lookout, L('עלו לראש המזבח, לצד המזרחי', 'Go up to the top of the Mizbeach, to the east side'), 4);
        const s = c.spot(lookout.x + 4, topY + 1, lookout.z, [1, 4, 10]);
        await c.press(s, L('להביט מזרחה', 'Look east'), L('הביטו מזרחה ולחצו E: האם האיר כל המזרח?', 'Look east and press E: is the whole east lit up?'), { where: lookout, range: 10 });
        // the one who sees it calls it out, and it is heard
        await c.talk({ who: L('אתם, הכהן הרואה', 'You, the Kohen who sees it'), icon: '☀️', text: L('"ברקאי! האיר פני כל המזרח עד שבחברון!"', '"Barkai! The whole east is lit, all the way to Chevron!"') });
        c.chime(0.35, 'step');
      },
      watchText: L('מישהו עולה למקום גבוה ומביט מזרחה… "ברקאי! האיר פני כל המזרח עד שבחברון!" הגיע זמן השחיטה.', 'Someone climbs up high and looks east… "Barkai! The whole east is lit, all the way to Chevron!" It\'s time.'),
      watch: ezratYisrael,
    },
    {
      id: 'lamb',
      title: L('הבאת הטלה', 'Bringing the lamb'),
      about: L(
        'מביאים טלה מלשכת הטלאים, בפינה של בית המוקד. בודקים לאור האבוקות שאין בו מום, ומשקים אותו בכוס של זהב.',
        'A lamb is brought from the lamb room, in the corner of the Beit HaMoked. They check it by torchlight for any blemish, and give it water from a gold cup.',
      ),
      source: L('תמיד ג, ג–ה', 'Tamid 3:3–5'),
      serve: (c) => bringLamb(c, true),
      result: () => placeLamb(ring, 0),
      watch: ezratYisrael,
    },
    {
      id: 'gates',
      title: L('פתיחת השערים', 'Opening the gates'),
      about: L(
        'השער הגדול של ההיכל נפתח מבפנים. כהן לוקח את המפתח, פותח את הפשפש הצפוני, נכנס לתא ומן התא להיכל, ועם חברו פותחים את השער. קול השער נשמע עד יריחו! רק כשהשער נפתח מותר לשחוט.',
        'The great gate of the Heichal is opened from inside. A Kohen takes the key, opens the small northern door (the pishpash), goes into the cell and from the cell into the Heichal, and with another Kohen opens the gate. Its sound was heard all the way to Yericho! Only when it is open may the lamb be slaughtered.',
      ),
      source: L('תמיד ג, ו–ח; מידות ד, ב', 'Tamid 3:6–8; Middot 4:2'),
      result: () => openHeichal(),
      serve: async (c) => {
        const doors = heichalDoors();
        const small = life.doors.find((d) => d.pair === 'pishpash');
        // the two with the trumpets wait in the Ulam, one on each side of the great gate, so that
        // whoever opens it from inside sees them (ASSUMPTION: where they stood for these blasts is not told)
        trumpetersAt([1, -1].map((s) => ({ x: Lo.hallEast + 6 + 5, z: Lo.C + s * 3.6, yaw: s * 90 })));
        c.onEnd(() => trumpetersAt(null));
        // the second Kohen waits by the small northern door, in the Ulam, with a lamp for the dark cell
        const friend = gateFriend(c, Lo.hallEast + 6 + 1.5, pishpashSpot.z - 3);
        await c.go(pishpashSpot, L('עלו במדרגות אל האולם, אל הפשפש הצפוני שליד השער הגדול', 'Climb the steps into the Ulam, to the small northern door beside the great gate'), 3);
        if (doors.length && doors.every((d) => d.isOpen)) {
          // played on its own, after the gate was already open: nothing to go in for
          c.say(L('🚪 השער כבר פתוח', '🚪 The gate is already open'), 'done');
          await c.sleep(1500);
          return;
        }
        const door = c.spot(Lo.hallEast + 6 + 0.3, Lo.heichalFloor, pishpashSpot.z, [0.8, 7, 4]);
        friend.faceTowards(door.position.x, door.position.z);
        await c.press(door, L('לפתוח את הפשפש במפתח', 'Open the small door with the key'), L('הביטו בפשפש ולחצו E כדי לפתוח אותו במפתח', 'Look at the small door and press E to open it with the key'), { where: pishpashSpot, range: 7 });
        if (small) small.set(true);
        else sound('door', 0.8);
        c.feel('door');
        // He goes in first, lighting the way: to the door, into the cell, out into the Heichal. He waits
        // for you at the end of each stretch.
        const follow = friendLeads(c, friend);
        let there = false;
        follow.then(() => (there = true), () => undefined); // (skipped: he is taken away)
        await c.go(inCell, L('חברכם נכנס ראשון עם הנר. לכו אחריו אל התא', 'Your friend goes in first with the lamp. Follow him into the cell'), 2.2);
        await c.go(insideGate, L('צאו מן התא אל ההיכל, ולכו אל השער הגדול', 'Go out of the cell into the Heichal, and walk to the great gate'), 3);
        const leaf = find('heichal-door-inner-north');
        if (doors.length) {
          // the doors' own "open the gate" action, from inside: you take one leaf, he takes the other
          c.sub({ hint: L('העבירו את הבריח ופתחו: הביטו בשער ולחצו E', 'Slide back the bar and open: look at the gate and press E'), where: insideGate, target: leaf ?? undefined, look: leaf ? wp(leaf) : undefined });
          await c.until(() => there && doors.every((d) => d.isOpen));
        } else {
          const s = c.spot(Lo.hallEast + 0.8, Lo.heichalFloor, Lo.C, [1, 8, 10]);
          await c.press(s, L('לפתוח את השער הגדול', 'Open the great gate'), L('הביטו בשער ולחצו E כדי לפתוח אותו', 'Look at the gate and press E to open it'), { where: insideGate, range: 9 });
          openHeichal();
        }
        inTheDark(false);
        c.say(L('🚪 פתחתם את השער מבפנים! הקול נשמע עד יריחו', '🚪 You opened the gate from inside! It was heard all the way to Yericho'), 'done');
        await c.sleep(1800);
        await gateBlasts(c);
      },
      levi: async (c) => {
        await c.go(nikanor, L('הלויים פותחים את שערי העזרה. לכו אל שער ניקנור', 'The Levi\'im open the gates of the Azara. Walk to the Nikanor Gate'), 3);
        const s = c.spot(Lo.AE + Lo.wallT / 2, w.ground(Lo.AE - 1, Lo.C), Lo.C, [Lo.wallT + 1, 8, 12]);
        await c.press(s, L('לפתוח את השער', 'Open the gate'), L('הביטו בשער ולחצו E', 'Look at the gate and press E'), { where: nikanor, range: 9 });
        sound('gate', 1);
        c.feel('gate');
        openHeichal();
        c.say(L('🚪 פתחתם את השער, ובאותו רגע הכהנים פתחו את שער ההיכל. הקול נשמע עד יריחו!', '🚪 You opened the gate, and at that moment the Kohanim opened the gate of the Heichal. It was heard all the way to Yericho!'), 'done');
        await c.sleep(2500);
        await gateBlasts(c);
      },
      watch: ezratYisrael,
    },
    {
      id: 'neirot5',
      title: L('דישון מזבח הזהב והטבת חמישה נרות', 'The golden Mizbeach and five lamps'),
      about: L(
        'בתוך ההיכל: כהן אחד מנקה את האפר ממזבח הזהב, וכהן אחר מטיב חמישה נרות במנורה: מוציא את הפתילה הישנה ואת השמן, ונותן שמן ופתילה חדשים.',
        'Inside the Heichal: one Kohen clears the ash off the golden Mizbeach, and another tends five lamps of the Menorah: out with the old wick and oil, in with fresh oil and a new wick.',
      ),
      source: L('תמיד ג, ט; רמב"ם תמידין ומוספין ג, יב', 'Tamid 3:9; Rambam, Temidin uMusafin 3:12'),
      tools: ['kuz'],
      serve: async (c) => {
        // taking the oil jug in free play starts here, at the lamps
        if (c.joined !== 'kuz') {
          await c.go(hazahavSpot, L('היכנסו להיכל, אל מזבח הזהב', 'Go into the Heichal, to the golden Mizbeach'), 3);
          if (hazahav) await c.press(hazahav, L('ניקוי האפר ממזבח הזהב', 'Clear the ash from the golden Mizbeach'), L('הביטו במזבח הזהב ולחצו E', 'Look at the golden Mizbeach and press E'), { where: hazahavSpot, hit: [1.6, 3, 1.6] });
          c.chime(0.2, 'ash');
        }
        await tendLamps(c, 0, 5);
        await c.sleep(600);
      },
      result: () => src.kuzAtMenorah(),
      watch: ezratYisrael,
    },
    {
      id: 'shechita',
      title: L('השחיטה וזריקת הדם', 'The shechita and the blood'),
      about: L(
        'שוחטים את התמיד בצפון, ליד הטבעות. כהן מקבל את הדם במזרק וזורק ממנו על שתי פינות המזבח: צפון-מזרח ודרום-מערב. כך הדם מגיע לארבע הצדדים: "שתיים שהן ארבע".',
        'The Tamid is slaughtered in the north, by the rings. A Kohen catches the blood in a mizrak and throws it on two corners of the Mizbeach: north-east and south-west. That way it reaches all four sides: "two that are four".',
      ),
      source: L('תמיד ד, א; זבחים ה, ד', 'Tamid 4:1; Zevachim 5:4'),
      serve: async (c) => {
        placeLamb(ring, 0);
        await c.go(ring, L('חזרו אל הטלה ליד הטבעות', 'Go back to the lamb by the rings'), 3.5);
        await c.press(lamb, L('שחיטה', 'Shechita'), L('הביטו בטלה ולחצו E', 'Look at the lamb and press E'), { where: ring, range: 6, hit: [1.8, 2.6, 1.8] });
        await slaughterLamb(c);
        const blood = takeBlood(c);
        c.say(L('הדם התקבל במזרק. עכשיו זורקים אותו על המזבח, מתחת לחוט הסיקרא', 'The blood is caught in the mizrak. Now throw it on the Mizbeach, below the red line'));
        const ne = c.spot(cx + hs, markY, cz - hs, [2.5, 5, 2.5]);
        await c.press(ne, L('זריקה על קרן צפונית-מזרחית', 'Throw on the north-east corner'), L('לכו אל הפינה הצפונית-מזרחית של המזבח, הביטו בפינה ולחצו E', 'Go to the north-east corner of the Mizbeach, look at the corner and press E'), { where: neStand, range: 7, look: neCorner });
        await blood.throwAt(neCorner, neMarks, 0.55);
        c.say(L('הדם נזרק על הפינה ונגע בשני הצדדים: צפון ומזרח', 'The blood hit the corner and wet two sides: north and east'));
        const sw = c.spot(cx - hs, markY, cz + hs, [2.5, 5, 2.5]);
        await c.press(sw, L('זריקה על קרן דרומית-מערבית', 'Throw on the south-west corner'), L('עכשיו אל הפינה הדרומית-מערבית', 'Now to the south-west corner'), { where: swStand, range: 7, look: swCorner });
        await blood.throwAt(swCorner, swMarks, 0.2);
        await c.sleep(500);
        await blood.pourRest();
        c.drop();
        c.say(L('🎯 "שתיים שהן ארבע": הדם הגיע לכל ארבעת צידי המזבח, ושאר הדם נשפך על היסוד', '🎯 "Two that are four": the blood reached all four sides of the Mizbeach, and the rest was poured on the yesod'), 'done');
        await c.sleep(1500);
        await cutUp(c, [tableParts], { wait: false }); // (they go on with it while you tend the lamps)
      },
      result: () => {
        lamb.visible = false;
        onRope.release();
        if (!flayers.busy) tableParts.visible = true;
        for (const m of bloodMarks) if (!m.visible) m.show(1);
      },
      watch: ezratYisrael,
    },
    {
      id: 'neirot2',
      title: L('הטבת שני הנרות', 'The last two lamps'),
      about: L('הכהן חוזר אל המנורה ומטיב את שני הנרות האחרונים.', 'The Kohen goes back to the Menorah and tends the last two lamps.'),
      source: L('תמיד ו, א', 'Tamid 6:1'),
      tools: ['kuz'],
      serve: async (c) => {
        if (c.joined !== 'kuz') await c.go(menorahSpot, L('חזרו אל המנורה שבהיכל', 'Go back to the Menorah in the Heichal'), 3);
        await tendLamps(c, 5, 7);
        await c.sleep(600);
      },
      watch: ezratYisrael,
    },
    {
      id: 'evarim',
      title: L('הולכת האיברים לכבש', 'Carrying the parts to the kevesh'),
      about: L(
        'שישה כהנים מוליכים את חלקי הקרבן, עטופים ונקיים, אל חצי הכבש התחתון בצד המערבי. שם מניחים אותם ומולחים אותם במלח. עוד שניים מביאים את הסולת ואת החביתין, והתשיעי מביא את היין לנסכים.',
        'Six Kohanim carry the parts of the korban, clean and wrapped, to the lower half of the kevesh on its west side. There they lay them down and salt them. Two more bring the flour offering and the chavitin, and the ninth brings the wine for the nesech.',
      ),
      source: L('תמיד ד, ג', 'Tamid 4:3'),
      serve: async (c) => {
        flayers.finish();
        tableParts.visible = true;
        await c.press(tableParts, L('לקחת את האיברים', 'Pick up the parts'), L('קחו את חלקי הקרבן מבית המטבחיים', 'Pick up the parts of the korban from the slaughter area'), { where: partsTable, range: 7, hit: [3, 3, 2] });
        tableParts.visible = false;
        c.carry(bundleModel(3), { position: new Vector3(0, -0.6, -1.0) });
        const s = c.spot(keveshParts.x, keveshParts.y, keveshParts.z, [4, 2, 4]);
        await c.press(s, L('להניח ולמלוח', 'Lay them down and salt them'), L('הניחו אותם בחצי התחתון של הכבש, בצד המערבי', 'Lay them on the lower half of the kevesh, on the west side'), { where: keveshParts, range: 7 });
        c.drop();
        parts.visible = true;
        await saltParts(c);
        wineJug.visible = true;
        c.say(L('🍷 הכהן התשיעי הביא את כד היין לניסוך מלשכת בית שמניה, והניח אותו לידם', '🍷 The ninth Kohen brought the jug of wine for the nesech from Lishkat Beit HaShemaniyah and set it beside them'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        tableParts.visible = false;
        parts.visible = true;
        wineJug.visible = true;
      },
      watch: ezratYisrael,
    },
    {
      id: 'shema',
      title: L('קריאת שמע והפייס השלישי', 'Shema and the third payis'),
      about: L(
        'הכהנים יורדים ללשכת הגזית וקוראים קריאת שמע. אחר כך פייס שלישי, לקטורת: רק כהנים שעוד לא הקטירו קטורת מעולם, כי הקטורת מביאה ברכה.',
        'The Kohanim go down to Lishkat HaGazit and say Shema. Then comes a third payis, for the ketoret: only Kohanim who have never offered it before, because the ketoret brings blessing.',
      ),
      source: L('תמיד ה, א–ב; יומא כו א', 'Tamid 5:1–2; Yoma 26a'),
      serve: async (c) => {
        await c.go(gazit, L('לכו אל לשכת הגזית', 'Walk to Lishkat HaGazit'), 4);
        const s = c.spot(gazit.x, gazit.y, gazit.z, [3, 4, 3]);
        await c.press(s, L('לקרוא קריאת שמע', 'Say Shema'), L('לחצו E כדי לקרוא שמע יחד עם כולם', 'Press E to say Shema with everyone'), { where: gazit });
        c.say(L('"שמע ישראל, ה׳ אלקינו, ה׳ אחד"', '"Shema Yisrael, Hashem Elokeinu, Hashem Echad"'), 'done');
        await c.sleep(3000);
        await payis(c, L('זכיתם להקטיר את הקטורת, בפעם הראשונה בחייכם', 'You won the ketoret, for the first time in your life'));
      },
      watch: ezratYisrael,
    },
    {
      id: 'ketoret',
      title: L('המגרפה והקטורת', 'The magrefah and the ketoret'),
      about: L(
        'כהן זורק את המגרפה בין האולם למזבח. הקול חזק כל כך שאדם לא שומע את חברו בירושלים! זה הסימן: הכהנים נכנסים להשתחוות, והלויים עולים לדוכן. אז מביאים גחלים מהמערכה השנייה במחתה, ואת הקטורת מבית אבטינס, ומקטירים על מזבח הזהב.',
        'A Kohen throws down the magrefah between the Ulam and the Mizbeach. It is so loud that in Yerushalayim no one can hear his friend! That is the signal: the Kohanim go in to bow, and the Levi\'im go up to the Duchan. Then coals from the second ma\'arachah are brought in the machta, and the ketoret from Beit Avtinas, and it is offered on the golden Mizbeach.',
      ),
      source: L('תמיד ה, ו; ו, ב–ג', 'Tamid 5:6; 6:2–3'),
      tools: ['machta', 'kaf'],
      serve: async (c) => {
        // taking the machta or the kaf in free play starts here, after the magrefah
        magrefahThrow: {
        if (c.joined) break magrefahThrow;
        const magrefah = find('item:magrefah');
        const mgAt = magrefah ? wp(magrefah) : null;
        const mgSpot = mgAt ? S(mgAt.x + 2.5, mgAt.z, 90, y0) : between;
        if (c.role() === 'kohenGadol') {
          // "one took the magrefah and threw it" (Tamid 5:6): one of the Kohanim, not he
          const by = new Vector3(mgAt?.x ?? between.x - 2, y0, mgAt?.z ?? between.z);
          const kohen = helpers.kohen(by.x + 0.3, by.z + 1.1, 90, 311);
          c.onEnd(() => kohen.remove());
          await c.go(S(by.x + 6, by.z, 90, y0), L('בואו אל בין האולם למזבח. אחד הכהנים זורק שם את המגרפה', 'Come between the Ulam and the Mizbeach. One of the Kohanim throws the magrefah there'), 3.5);
          kohen.raiseHand(true);
          await c.sleep(900);
          kohen.raiseHand(false);
          await c.sleep(250);
        } else await c.press(magrefah ?? c.spot(between.x - 2, between.y, between.z, [2, 3.5, 2]), L('לזרוק את המגרפה', 'Throw the magrefah'), L('לכו בין האולם למזבח, הביטו ברצפה ולחצו E', 'Go between the Ulam and the Mizbeach, look at the floor and press E'), { where: mgSpot, range: 8, hit: magrefah ? [2, 3.5, 2] : undefined });
        sound('magrefah', 2);
        callLeviim();
        if (c.role() !== 'kohenGadol') c.feel('magrefah');
        c.say(L('💥 בום! בכל ירושלים לא שמעו איש את רעהו מקול המגרפה', '💥 BOOM! All over Yerushalayim no one could hear his friend over the magrefah'), 'done');
        await c.sleep(1500);
        }
        const start = ketoretCount;
        lastGuideStep = ''; // (an earlier ketoret's)
        // with the coals on the golden Mizbeach it is the kaf's turn, also if it was put down again
        const kafNow = () => lastGuideStep.startsWith('Take the kaf') || lastGuideStep.startsWith('Put the ketoret');
        const tools = life.tools;
        const homeOf = (id: string): Spot | null => {
          const t = tools.get(id);
          if (!t) return null;
          const p = wp(t.home);
          return { x: p.x, z: p.z, y: w.ground(p.x, p.z) };
        };
        const where = (): Spot | null => {
          const h = tools.held;
          if (h?.id === 'machta') return h.state.coals ? hazahavSpot : secondSpot;
          if (h?.id === 'kaf') return hazahavSpot;
          return kafNow() ? homeOf('kaf') : homeOf('machta');
        };
        const hint = (): Label => {
          const h = tools.held;
          if (h?.id === 'machta' && !h.state.coals) return L('עלו בכבש אל המערכה השנייה (משמאל, בפינה הדרומית-מערבית) ומלאו את המחתה בגחלים', 'Walk up the kevesh to the second ma\'arachah (on the left, by the south-west corner) and fill the machta with coals');
          if (guide.current && h) return guide.current.step;
          return kafNow()
            ? L('לכו לבית אבטינס, בצד הדרומי של העזרה, שם מכינים את הקטורת. קחו משם את הכף, ובתוכה הבזך מלא קטורת', 'Go to Beit Avtinas, on the south side of the Azara, where the ketoret is made. Take the kaf from there, with the bazach full of ketoret inside it')
            : L('קחו את מחתת הכסף (על עמוד ליד הכבש) והביאו גחלים מהמערכה השנייה', 'Take the silver machta (on a stand by the kevesh) and fetch coals from the second ma\'arachah');
        };
        const look = (): Vector3 | null => {
          const h = tools.held;
          if (h?.id === 'machta' && !h.state.coals) return second.clone().setY(topY + 0.6);
          if (h) return hz.clone().setY(hz.y + 1);
          const t = tools.get(kafNow() ? 'kaf' : 'machta');
          return t ? wp(t.model) : null;
        };
        const target = (): Object3D | null => {
          const h = tools.held;
          if (h?.id === 'machta') return h.state.coals ? hazahav : secondTarget;
          if (h?.id === 'kaf') return hazahav;
          return tools.get(kafNow() ? 'kaf' : 'machta')?.model ?? null;
        };
        c.sub({ hint, where, look, target });
        await c.until(() => ketoretCount > start);
      },
      result: () => {
        // if the ketoret was skipped or watched, the cloud still fills the Heichal
        if (!cloud && life.tools.held?.id !== 'kaf') ketoretCloud();
        if (life.tools.held) life.tools.putBack();
      },
      watch: ezratYisrael,
    },
    {
      id: 'birkat',
      title: L('ברכת כהנים', 'Birkat Kohanim'),
      about: L(
        'הכהנים עומדים על מדרגות האולם, מרימים ידיים ומברכים את העם. במקדש אומרים את השם כמו שהוא כתוב, וברכה אחת ארוכה בלי הפסקות.',
        'The Kohanim stand on the steps of the Ulam, raise their hands and bless the people. In the Mikdash they say Hashem\'s Name as it is written, as one long blessing.',
      ),
      source: L('תמיד ז, ב; סוטה ז, ו', 'Tamid 7:2; Sotah 7:6'),
      serve: async (c) => {
        // the Kohanim stand on the steps of the Ulam: you and the others who served inside to the
        // south of your brother Kohanim (Tamid 7:2), all facing the people
        const voices = birkatVoices(life);
        c.onEnd(() => voices.stop());
        const brothers: Person[] = [];
        const stand = (dx: number, dz: number, seed: number) => {
          // not the Kohen Gadol's face, on the men who stand beside him
          const k = helpers.kohen(ulamTop.x + dx, ulamTop.z + dz, 0, seed, true, kgHere(c) && Math.abs(dz) < 7 ? (seed % 2 ? 'kohen-mid' : 'kohen-young') : undefined);
          brothers.push(k);
        };
        // (a way left open beside you, for the Kohen Gadol and the three who hold him)
        [4.6, 6.6, 8.6, 10.6].forEach((dz, i) => stand(0, dz, 60 + i));
        for (let i = 1; i <= 9; i++) stand(0, -0.7 - 2.2 * i, 70 + i);
        for (let i = 0; i < 8; i++) stand(1.5, -4 - 2.2 * i, 80 + i);
        c.onEnd(() => brothers.forEach((k) => k.remove()));
        // the Kohen Gadol goes in to bow first, held by three, and comes out to stand with them (Tamid 7:1)
        let kgIn = !kgHere(c);
        if (kgHere(c)) {
          void kgd.bow(c, { x: ulamTop.x, z: ulamTop.z - 1.1 }).then(() => (kgIn = true)).catch(() => undefined);
          c.onEnd(() => kgd.hide());
        }
        await c.go(ulamTop, L('עמדו על מדרגות האולם, מול העם', 'Stand on the steps of the Ulam, facing the people'), 3.5);
        // you bless together, so until he is back there is nothing to press: watch him
        if (!kgIn) {
          c.sub({ hint: L('הכהן הגדול נכנס להשתחוות בהיכל. חכו לו כאן, וכשיחזור תברכו יחד את העם', 'The Kohen Gadol is going in to bow in the Heichal. Wait for him here, and when he comes back you will bless the people together'), where: ulamTop, look: () => kgd.person?.root.position.clone().setY(ulamTop.y + 2) ?? null });
          await c.until(() => kgIn);
        }
        const s = c.spot(ulamTop.x + 4, ulamTop.y, ulamTop.z, [1, 4, 12]);
        await c.press(s, L('לברך את העם', 'Bless the people'), L('הביטו אל העם (מזרחה) ולחצו E', 'Face the people (east) and press E'), { where: ulamTop, range: 8 });
        brothers.forEach((k, i) => setTimeout(() => k.bless(true), i * 40));
        kgd.bless(true);
        const hands = blessingHands();
        c.carry(hands, { position: new Vector3(0, 0.3, -1.05) });
        raiseIn(life, hands, 0.5, 700);
        // the hands are up, and then all of them say it, almost together
        await c.sleep(900);
        const near = kgd.person && kgHere(c) ? [kgd.person] : [];
        voices.say([brothers.slice(0, 4), [...near, ...brothers.slice(4, 13)], brothers.slice(13)]);
        life.reading = true; // the people hush
        c.onEnd(() => (life.reading = false));
        await c.sleep(PESUKIM[0] * 1000);
        const pesukim = [
          L('"יברכך ה׳ וישמרך"', '"May Hashem bless you and guard you"'),
          L('"יאר ה׳ פניו אליך ויחנך"', '"May Hashem shine His face upon you and be gracious to you"'),
          L('"ישא ה׳ פניו אליך וישם לך שלום"', '"May Hashem lift His face to you and give you peace"'),
        ];
        for (const [i, line] of pesukim.entries()) {
          c.say(line, 'note');
          await c.sleep(((PESUKIM[i + 1] ?? BIRKAT_LENGTH) - PESUKIM[i]) * 1000);
        }
        life.reading = false;
        c.drop();
        brothers.forEach((k) => k.bless(false));
        kgd.bless(false);
        c.say(L('🙌 "ברוך ה׳ אלקי ישראל מן העולם ועד העולם"', '🙌 "Blessed is Hashem, G-d of Israel, forever and ever"'), 'done');
        await c.sleep(1500);
      },
      watch: ezratYisrael,
    },
    {
      id: 'haktarah',
      title: L('הקטרה, נסכים ושיר', 'Onto the fire, the wine and the song'),
      about: L(
        'מעלים את האיברים לראש המזבח וזורקים אותם על האש. אחר כך מנסכים יין בקרן הדרומית-מערבית. שני כהנים תוקעים בחצוצרות, והלויים שרים את שיר של יום בשלושה פרקים. בסוף כל פרק הכהנים תוקעים תקיעה, תרועה, תקיעה, וכל העם משתחווה: תשע תקיעות לכל תמיד.',
        'The parts go up to the top of the Mizbeach and onto the fire. Then wine is poured at the south-west corner. Two Kohanim blow the trumpets, and the Levi\'im sing the Shir shel Yom in three parts. At the end of each part the Kohanim blow tekiah, teruah, tekiah, and all the people bow: nine blasts for each Tamid.',
      ),
      source: L('תמיד ז, ג–ד; סוכה ד, ט; ה, ה', 'Tamid 7:3–4; Sukkah 4:9; 5:5'),
      tools: ['chatzotzrah'],
      serve: async (c) => {
        parts.visible = true;
        // the Kohen Gadol: in the morning he offers the parts, his chavitin and the wine himself; toward
        // evening only the second half of his chavitin (kohen-gadol-day.ts)
        const kgMorning = kgHere(c) && !kgEvening;
        if (kgHere(c)) {
          kgd.waitAtKevesh();
          c.onEnd(() => kgd.hide());
        }
        await c.press(parts, L('לקחת את האיברים', 'Pick up the parts'), L('קחו את האיברים מהכבש', 'Pick up the parts from the kevesh'), { where: keveshParts, range: 7, hit: [3, 3, 2] });
        parts.visible = false;
        const segan = kgMorning ? null : wineSegan(c);
        const limbs = bundleModel(3);
        c.carry(limbs, { position: new Vector3(0, -0.6, -1.0) });
        if (c.role() === 'kohenGadol') c.say(L('👑 הכהן הגדול מקריב חלק ראשון כשהוא רוצה', '👑 The Kohen Gadol offers first whenever he wishes'));
        if (kgMorning) {
          // he goes up with the segan at his right, and the Kohanim hand him the parts (Tamid 7:3)
          const up = kgd.goUp(c);
          up.catch(() => undefined); // "Skip" may end it before it is awaited below
          c.say(L('👑 היום הכהן הגדול רוצה להקריב בעצמו', '👑 Today the Kohen Gadol wishes to offer himself'), 'note');
          const kgSpot = S(cx + 1, zSouth + 15, 0, keveshY(zSouth + 15));
          await c.press(kgd.person!.root, L('להושיט לכהן הגדול', 'Hand them to the Kohen Gadol'), L('עלו בכבש והושיטו את האיברים לכהן הגדול', 'Walk up the kevesh and hand the parts to the Kohen Gadol'), { where: kgSpot, range: 7, hit: [1.4, 3.4, 1.4] });
          await up;
          c.drop();
          c.chime(0.2, 'take');
          // stand by and watch him offer: the parts, his chavitin, the wine
          const watchKg = S(cx + 6, zSouth + 6, 0, keveshY(zSouth + 6));
          c.sub({ hint: L('עמדו בראש הכבש וראו את הכהן הגדול מקריב', 'Stand at the top of the kevesh and watch the Kohen Gadol offer'), where: watchKg, look: () => kgd.person?.root.position.clone().setY(topY + 2) ?? null });
          const thrown = bundleModel(3);
          thrown.visible = false;
          props.add(thrown);
          c.onEnd(() => thrown.removeFromParent());
          await kgd.offerParts(c, thrown);
          await kgd.offerChavitin(c, false);
          wineJug.visible = false;
          await kgd.pourWine(c);
          void kgd.comeDown(c).catch(() => undefined);
          await blowTrumpets(c);
          await song(c);
          if (life.tools.held?.id === 'chatzotzrah') life.tools.putBack();
          return;
        }
        segan?.goUp();
        await c.go(keveshHead, L('עלו בכבש אל האש', 'Walk up the kevesh to the fire'), 2.5);
        await c.press(mizbeach, L('לזרוק את האיברים על האש', 'Throw the parts onto the fire'), L('הביטו באש ולחצו E', 'Look at the fire and press E'), {
          where: keveshHead,
          range: 20,
          enabled: () => life.eye.distanceTo(fire) < 18,
          look: fire,
        });
        const flying = throwOnFire(life, limbs, fire);
        c.drop();
        await flying;
        c.chime(0.3, 'wood', false);
        c.say(L('🔥 האיברים נזרקו מראש הכבש, מעל הרווח שבינו לבין המזבח, ונערכו על האש', '🔥 The parts were thrown from the top of the kevesh, over the gap between it and the Mizbeach, and arranged on the fire'), 'note');
        // toward evening the Kohen Gadol comes up for the other half of his chavitin
        if (kgHere(c) && kgEvening) {
          c.sub({ hint: L('הכהן הגדול עולה להקריב את מחצית החביתין השנייה. ראו אותו', 'The Kohen Gadol comes up to offer the other half of his chavitin. Watch him'), where: byFire, look: () => kgd.person?.root.position.clone().setY(topY + 2) ?? null });
          await kgd.offerChavitin(c, true);
        }
        // the segan hands the wine up to the Kohen at the south-west corner (Tamid 7:3)
        await c.press(segan!.p.root, L('לקחת את היין', 'Take the wine'), L('לכו אל הקרן הדרומית-מערבית. הסגן מושיט לכם את כד היין', 'Go to the south-west corner. The segan hands you the jug of wine'), {
          where: wineSpot,
          range: 6,
          hit: [1.4, 3.6, 1.4],
          look: segan!.jugAt,
          enabled: segan!.there,
        });
        const jug = await segan!.handOver();
        await c.press(sefelObj ?? c.spot(sefel.x, sefel.y, sefel.z, [0.8, 1, 0.8]), L('ניסוך היין', 'Pour the wine'), L('הביטו בספל הכסף המזרחי שבפינה ולחצו E כדי לנסך', 'Look at the eastern silver cup in the corner and press E to pour'), {
          where: wineSpot,
          range: 6,
          hit: [0.8, 1, 0.8],
          look: sefel,
        });
        segan!.wave();
        await pourYourself(life, c, jug, sefelRim());
        c.say(L('🍷 היין זורם דרך הספל אל השיתין, עמוק מתחת למזבח', '🍷 The wine flows through the cup down into the shitin, deep under the Mizbeach'), 'done');
        c.drop();
        await c.sleep(1500);
        await blowTrumpets(c);
        await song(c);
        if (life.tools.held?.id === 'chatzotzrah') life.tools.putBack();
      },
      levi: async (c) => {
        // a box around the Levi'im's own "hear the music" spot, so this is what E does here
        const s = c.spot(duchanAt.x, duchanAt.y - 1.5, duchanAt.z, [12, 7, 6]);
        await c.press(s, L('לשיר את שיר של יום', 'Sing the Shir shel Yom'), L('עלו לדוכן, הביטו בו ולחצו E כדי לשיר', 'Go up onto the Duchan, look at it and press E to sing'), { where: duchan, range: 8 });
        await song(c);
      },
      yisrael: async (c) => {
        await c.go(ezratYisrael, L('עמדו בעזרת ישראל ושימו לב לחצוצרות', 'Stand in Ezrat Yisrael and listen for the trumpets'), 3);
        await song(c);
        const s = c.spot(Lo.xYisrael + 2, ezratYisrael.y, ezratYisrael.z, [1, 8, 6]);
        await c.press(s, L('להשתחוות', 'Bow down'), L('בכל תקיעה העם משתחווה. הביטו אל המזבח ולחצו E', 'At every blast the people bow. Face the Mizbeach and press E'), { where: ezratYisrael, range: 12 });
        bowDown(6); // and all the people around you with you
        c.say(L('🙇 השתחוויתם עם כל העם', '🙇 You bowed down with all the people'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        parts.visible = false;
        wineJug.visible = false;
        if (life.tools.held?.id === 'chatzotzrah') life.tools.putBack();
      },
      watch: ezratYisrael,
    },
  ];

  /**
   * Bring a lamb from Lishkat HaTla'im: check it (by torchlight before dawn, Tamid 3:4), give it
   * water from the gold cup, and pull it on a rope to the rings (Tamid 3:5). The Shabbat Musaf lambs come the same way.
   */
  async function bringLamb(c: Ctx, torch: boolean) {
    placeLamb(lambRoom, Math.PI / 2);
    // a Kohen holds up a torch, for the lamb is checked by torchlight (Tamid 3:4)
    // he stands in the hall beside the doorway, clear of the lamb and of the player's way in
    if (torch) torchBearer(c);
    await c.go(lambRoom, L('לכו אל לשכת הטלאים, בפינה המערבית-דרומית של בית המוקד', 'Walk to the lamb room, in the south-west corner of the Beit HaMoked'), 4);
    await c.press(lamb, L('בדיקת הטלה', 'Check the lamb'), L('הביטו בטלה ולחצו E כדי לבדוק שאין בו מום', 'Look at the lamb and press E to check it has no blemish'), { where: atLamb(), range: 6, hit: [1.8, 2.6, 1.8] });
    c.say(L('✅ הטלה שלם, אין בו שום מום', '✅ The lamb is perfect, without a single blemish'), 'done');
    await lambDrinks(c);
    await c.press(lamb, L('למשוך את הטלה בחבל', 'Pull the lamb by the rope'), L('הובילו את הטלה אל בית המטבחיים', 'Bring the lamb to the slaughter area'), { where: atLamb(), range: 6, hit: [1.8, 2.6, 1.8] });
    takeLamb(c);
    c.say(L('🐑 "מי שזכה בתמיד, מושכו והולך לבית המטבחיים"', '🐑 "Whoever won the Tamid pulls it and goes to Beit HaMitbachayim"'), 'note');
    await c.go(ring, L('לכו עם הטלה אל הטבעות, מצפון למזבח', 'Walk with the lamb to the rings, north of the Mizbeach'), 3.5);
    await lambToRing(c);
  }
  /** It stands in the doorway, and you before it in the hall (not in the wall beside it). */
  function atLamb(): Spot {
    return { ...lambRoom, z: lambRoom.z - 2.6, exact: true };
  }
  function torchBearer(c: Ctx) {
    const bearer = helpers.kohen(lambRoom.x + 2.2, lambRoom.z - 2.2, 0, 7);
    bearer.faceTowards(lamb.position.x, lamb.position.z);
    bearer.holdUp();
    helpers.inHand(bearer, helpers.torch());
    c.onEnd(() => bearer.remove());
  }
  /** It comes after you on its rope. */
  function takeLamb(c: Ctx) {
    unbind();
    onRope.take();
    c.chime(0.2, 'take');
  }
  /** `given`: the cup is held out to it at once, without being asked for (the contest: it was chosen already). */
  async function lambDrinks(c: Ctx, given = false) {
    {
      // the cup is in your own hand from now: it goes down with you as you bend, and only there out to its mouth
      const h = ownHand(1, 'grip');
      const l = ownHand(-1, 'open');
      l.visible = false;
      const own = cupModel();
      const size = 1.2; // wide enough for its snout
      own.scale.setScalar(size);
      const water = new Mesh(new CircleGeometry(0.088, 20).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x9fc4cf, roughness: 0.08, metalness: 0.2 }));
      water.position.y = 0.185;
      own.add(water);
      const held = new Group(); // moved to where the hand really is
      held.add(own);
      h.carries = held;
      h.round = true;
      const giving = new Group();
      giving.add(h, l, held);
      life.scene.add(giving);
      c.onEnd(() => giving.removeFromParent());
      const up = new Vector3(0, 1, 0);
      const flat = new Vector3();
      /** A place before you, standing or bent: `x` to your right, `y` up, `z` ahead. */
      const before = (cam: Camera, x: number, y: number, z: number) => {
        cam.getWorldDirection(flat).setY(0).normalize();
        return cam.getWorldPosition(new Vector3()).addScaledVector(flat, z).addScaledVector(up, y).addScaledVector(flat.clone().cross(up), x);
      };
      /** Where the stem is held, under the bowl. */
      const stem = () => new Vector3(0, 0.035 * size, 0).applyQuaternion(own.quaternion).add(own.position);
      const grip = (fingers: Vector3) => fistAt(h, 1, stem(), up.clone().applyQuaternion(own.quaternion), fingers);
      /** In your hand before you; `low`: that far down, out of sight. */
      const inHand = (cam: Camera, low = 0) => {
        own.quaternion.identity();
        own.position.copy(before(cam, 0.3, -0.72 - low, 0.85 - 0.4 * low));
        grip(flat.clone().addScaledVector(flat.clone().cross(up), -0.45));
      };
      const cam = life.camera;
      let t = 0;
      inHand(cam, 1);
      const stop = life.addUpdatable({ update: (dt) => inHand(cam, 1 - ease(Math.min(1, (t += dt) / 0.45))) });
      c.onEnd(stop);
      if (given) await c.sleep(500);
      else await c.press(lamb, L('להשקות בכוס הזהב', 'Give it water from the gold cup'), L('השקו את הטלה בכוס הזהב', 'Give the lamb water from the gold cup'), { where: atLamb(), range: 6, hit: [1.8, 2.6, 1.8] });
      stop();
      lamb.updateMatrixWorld(true);
      const ahead = lambPose.neck().dir.setY(0).normalize();
      // where its mouth will be when it drinks
      lambPose.drink(1);
      const { at: mouth, dir: face } = lambPose.mouth();
      lambPose.drink(0);
      // you come before it, wherever you stood: only from there the arm reaches, and its snout is seen in the cup
      const mine = ahead.clone();
      const right = new Vector3().crossVectors(mine.clone().negate(), up);
      const reach = mine.clone().negate().addScaledVector(right, -0.45);
      const tipped = new Quaternion().setFromAxisAngle(face.clone().cross(up), 0.2); // toward it
      // the cup round its snout, the tip 0.06 under the rim (measured on the model: the snout is in it, and touches no side)
      const round = mouth.clone().addScaledVector(face, -0.06).sub(new Vector3(0, 0.22 * size - 0.06, 0).applyQuaternion(tipped));
      /** The cup held out to it: `k` 0 a little before it .. 1 under its mouth; `lift`: raised to it, the snout in it. */
      const hold = (k: number, lift = 0) => {
        own.position.copy(round).addScaledVector(mine, 0.28 * (1 - k)).addScaledVector(up, -0.16 * (1 - lift));
        own.quaternion.identity().slerp(tipped, lift);
        grip(reach);
      };
      const onNeck = () => {
        const { at } = lambPose.neck();
// on the side of its neck away from the cup: the arm passes beside the head
        palmAt(l, at.addScaledVector(ahead, -0.05).addScaledVector(right, -0.2).add(new Vector3(0, 0.06, 0)), mine.clone().negate().addScaledVector(up, 0.35), right.clone().addScaledVector(up, -0.25));
      };
      let atMouth = false;
      const bending = (k: number, view: Camera) => {
        if (atMouth) return;
        // down first with the cup before you, then the hands go out
        const out = ease(Math.max(0, Math.min(1, (k - 0.45) / 0.55)));
        hold(0);
        const [p1, q1] = [own.position.clone(), h.quaternion.clone()];
        inHand(view);
        own.position.lerp(p1, out);
        h.quaternion.slerp(q1, out);
        h.position.copy(stem()).sub(FIST.clone().applyQuaternion(h.quaternion));
        l.visible = k > 0.3;
        onNeck();
        const [p2, q2] = [l.position.clone(), l.quaternion.clone()];
        palmAt(l, before(view, -0.4, -0.95, 0.55), flat.clone().addScaledVector(up, -0.3), new Vector3(0, -1, 0));
        l.position.lerp(p2, out);
        l.quaternion.slerp(q2, out);
      };
      // near enough for your arm, and a little to where it looks, so that you see its snout in the cup
      const eye = mouth.clone().addScaledVector(mine, 0.5).addScaledVector(right, 0.25).setY(mouth.y + 0.75);
      await ownScene(life, c, eye, mouth.clone().add(new Vector3(0, -0.05, 0)), async (tween) => {
        atMouth = true;
        await tween(500, (k) => hold(ease(k)));
        // the cup is under its mouth: it puts its head down into it
        await tween(850, (k) => {
          hold(1, ease(k));
          lambPose.drink(ease(k));
          onNeck();
        });
        c.chime(0.2, 'pour');
        // it drinks: its head goes a little up and down, and the water in the cup goes down
        await tween(2200, (k) => {
          lambPose.drink(1 - 0.09 * (1 - Math.cos(k * Math.PI * 8)) / 2);
          water.position.y = 0.185 - 0.03 * k;
          water.scale.setScalar(1 - 0.06 * k);
          onNeck();
        });
        await tween(700, (k) => {
          hold(1, 1 - ease(k));
          lambPose.drink(1 - ease(k));
          onNeck();
        });
        await tween(350, (k) => hold(1 - ease(k)));
        lambPose.rest();
        atMouth = false;
      }, bending);
      l.visible = false;
      await tweens(life, c)(350, (k) => inHand(cam, ease(k)));
      giving.removeFromParent();
    }
  }
  async function lambToRing(c: Ctx) {
    // it walks the last steps into its place by itself, and lies down bound in the ring
    const r = ringAt(ringSide);
    let there = false;
    void onRope.sendTo(r.x, r.z - 0.9 - BEHIND, -Math.PI / 2).then(() => (there = true));
    await c.until(() => there);
    // your own hands: you go down by it, bring its head into the ring and close it (Middot 3:5)
    const l = ownHand(-1, 'open');
    const h = ownHand(1, 'open');
    const hands = new Group();
    hands.add(l, h);
    hands.visible = false;
    life.scene.add(hands);
    ringing = true;
    c.onEnd(() => {
      ringing = false;
      hands.removeFromParent();
    });
    /** A hand on its back, over the shoulder (`h`), or behind its head (`l`). */
    const onLamb = (o: typeof l) => {
      lamb.updateMatrixWorld(true);
      const { at, dir } = lambPose.neck();
      const flat = dir.clone().setY(0).normalize();
      const over = 0.24 - 0.04 * lie;
      if (o === l) palmAt(l, at.addScaledVector(flat, 0.2).add(new Vector3(0.06, over, 0)), new Vector3(-0.9, -0.25, 0.25), new Vector3(-0.15, -1, 0));
      else palmAt(h, at.addScaledVector(flat, -0.5).add(new Vector3(0.1, over + 0.04, 0)), new Vector3(-0.9, -0.25, 0.1), new Vector3(-0.1, -1, 0));
    };
    /** A hand (`o`) from where it is now to where `put` lays it, by k. */
    const from = { p: new Vector3(), q: new Quaternion() };
    const leave = (o: typeof l) => {
      from.p.copy(o.position);
      from.q.copy(o.quaternion);
    };
    const over = (o: typeof l, k: number, put: () => void) => {
      put();
      o.position.lerpVectors(from.p, o.position.clone(), k);
      o.quaternion.slerpQuaternions(from.q, o.quaternion.clone(), k);
    };
    /** A hand laid on its head, from above. */
    const onHead = (o: typeof l) => {
      lamb.updateMatrixWorld(true);
      palmAt(o, lambPose.skull().add(new Vector3(0.03, 0.15, -0.02)), new Vector3(-0.9, -0.3, 0.15), new Vector3(-0.15, -1, 0));
    };
    /**
     * The left hand, while the head is pushed in and its neck is `behind` the ring. It leads the head to the ring and lets go;
     * goes over the ring in an arc of its own, drawn a little back to you, its fingers hanging; and is there before the head,
     * which comes out under it and is taken again.
     */
    const guiding = (behind: number) => {
      const RELEASE = -0.36;
      lamb.updateMatrixWorld(true);
      const past = lambPose.skull().z - (ringNeck.z - RING_R);
      const take = Math.min(0.3, past + behind);
      const t = Math.max(0, Math.min(1, (past - RELEASE) / (take - 0.06 - RELEASE)));
      const u = ease(t);
      const swing = Math.sin(Math.PI * u);
      const on = lambPose.skull().add(new Vector3(0.03, 0.15, -0.02));
      const p0 = on.clone().setZ(on.z + Math.min(0, RELEASE - past)); // where it let go
      const p3 = on.clone().setZ(on.z + Math.max(0, take - past)); // where it takes it again
      const p1 = p0.clone().add(new Vector3(0.22, 0.5, 0.02));
      const p2 = p3.clone().add(new Vector3(0.12, 0.5, 0.06));
      const v = 1 - u;
      const at = p0.multiplyScalar(v * v * v).addScaledVector(p1, 3 * v * v * u).addScaledVector(p2, 3 * v * u * u).addScaledVector(p3, u * u * u);
      palmAt(l, at, new Vector3(-0.9, -0.3 - 0.3 * swing, 0.15 - 0.4 * swing), new Vector3(-0.15, -1, 0));
    };
    const holdRing = (up: number) => {
      const { at, along } = onRing(up, 0.35);
      fistAt(l, -1, at, along, new Vector3(-1, -0.4, -0.2));
    };
    onLamb(l);
    onLamb(h);
    // low and near enough for both hands to reach
    await ownScene(life, c, new Vector3(r.x + 0.78, y0 + 1.48, r.z - 0.7), new Vector3(r.x - 0.05, y0 + 0.35, r.z - 0.55), async (tween) => {
      hands.visible = true;
      await tween(350, () => (onLamb(l), onLamb(h)));
      // down on its side, just behind the ring
      const stood = lamb.position.clone();
      bind();
      const lay = (k: number) => {
        lie = k;
        poseBound(k, BEHIND, 0);
        lamb.position.lerpVectors(stood, lamb.position.clone(), Math.min(1, k * 3));
        onLamb(l);
        onLamb(h);
      };
      lay(0);
      await tween(1500, (k) => lay(ease(k)));
      // the left hand takes the ring and lifts it on its hinge
      leave(l);
      await tween(500, (k) => over(l, ease(k), () => holdRing(0)));
      l.pose = 'grip';
      await tween(800, (k) => {
        setTabaat(ease(k));
        holdRing(ease(k));
      });
      // then it takes the lamb's head and bends it down, the right hand on its back
      l.pose = 'open';
      leave(l);
      await tween(600, (k) => over(l, ease(k), () => onHead(l)));
      await tween(900, (k) => {
        poseBound(1, BEHIND, 1, ease(k));
        onHead(l);
        onLamb(h);
      });
      // the right hand pushes from behind, and the left leads the head in through the ring, up to the neck
      await tween(3200, (k) => {
        const behind = BEHIND * (1 - ease(k));
        poseBound(1, behind, 1, 1);
        guiding(behind);
        onLamb(h);
      });
      c.chime(0.2, 'place');
      // and lays it to rest
      leave(l);
      await tween(300, (k) => over(l, ease(k), () => onHead(l)));
      await tween(700, (k) => {
        poseBound(1, 0, 1, 1 - ease(k));
        onHead(l);
        onLamb(h);
      });
      // and the left hand presses the ring down on its hold
      leave(l);
      await tween(400, (k) => over(l, ease(k), () => palmAt(l, onRing(1, Math.PI / 2).at.add(new Vector3(0.05, 0.06, 0)), new Vector3(-0.9, -0.3, -0.1), new Vector3(0, -1, 0))));
      await c.sleep(500);
      hands.visible = false;
    });
    ringing = false;
    hands.removeFromParent();
  }

  /** Pour the wine of a nesech, held in `jug`, into the eastern silver cup at the south-west corner (Sukkah 4:9). */
  async function nesech(c: Ctx, jug: HeldJug) {
    await c.press(sefelObj ?? c.spot(sefel.x, sefel.y, sefel.z, [0.8, 1, 0.8]), L('ניסוך היין', 'Pour the wine'), L('עלו אל הקרן הדרומית-מערבית, הביטו בספל הכסף המזרחי ולחצו E כדי לנסך', 'Go up to the south-west corner, look at the eastern silver cup and press E to pour'), {
      where: wineSpot,
      range: 6,
      hit: [0.8, 1, 0.8],
      look: sefel,
    });
    await pourYourself(life, c, jug, sefelRim());
  }
  /** The middle of the cup's rim. */
  function sefelRim(): Vector3 {
    return sefel.clone().setY(sefel.y + 0.31);
  }

  /**
   * The segan, who brings the wine up from where it stands beside the parts to the south-west corner, holds it
   * out to you there, and stands at the corner with the cloth while you pour (Tamid 7:3).
   */
  function wineSegan(c: Ctx) {
    // on Yom Kippur he is with you all day; on another day he stands by the parts from the beginning
    const theirs = seganIs;
    const own = theirs ? null : helpers.kohen(wineJug.position.x + 1.5, wineJug.position.z, 180, 450, false, 'kohen-mid');
    let p = own!;
    let back = () => own!.remove();
    let jug: JugOf | null = null;
    let there = false;
    let gone = false;
    const corner = new Vector3(sefel.x + 3.7, topY, sefel.z - 0.5);
    const cloth = sudar();
    wineJug.visible = true;
    const come = () => {
      if (!p) {
        const got = theirs!();
        if (got) [p, back] = [got.p, got.back];
        else {
          p = helpers.kohen(wineJug.position.x + 1.5, wineJug.position.z, 180, 450, false, 'kohen-mid');
          back = () => p.remove();
        }
      }
      return p;
    };
    if (theirs) come();
    c.onEnd(() => {
      gone = true;
      jug?.end();
      cloth.removeFromParent();
      p.held = null;
      p.raiseHand(false);
      letGo(p);
      back();
    });
    return {
      p,
      jugAt: corner.clone().add(new Vector3(-0.8, 2.2, 0)),
      there: () => there,
      goUp: () => {
        void (async () => {
          const at = wineJug.position;
          await p.walkTo(at.x + 0.95, at.z);
          p.face(180);
          await c.sleep(450);
          jug = new JugOf(life, p);
          jug.hold();
          wineJug.visible = false;
          for (const [x, z] of [[at.x + 0.9, zSouth + 1], [at.x + 0.9, corner.z], [corner.x, corner.z]]) {
            await p.walkTo(x, z);
            if (gone) return;
          }
          p.faceTowards(wineSpot.x, wineSpot.z);
          jug.hold(true);
          there = true;
        })().catch(() => undefined); // (skipped)
      },
      handOver: async (): Promise<HeldJug> => {
        c.chime(0.2, 'take');
        const from = jug!.jug;
        const got = carryJug(life, c, from);
        jug!.away();
        return got;
      },
      wave: () => {
        p.faceTowards(sefel.x, sefel.z);
        life.scene.add(cloth);
        p.held = cloth;
        p.raiseHand(true);
      },
    };
  }

  /**
   * Two Kohanim take the silver trumpets and blow tekiah, teruah, tekiah, then stand by
   * Ben Arza; at every pause in the song they blow again and the people bow (Tamid 7:3).
   */
  async function blowTrumpets(c: Ctx) {
    const tool = life.tools.get('chatzotzrah');
    if (c.role() === 'kohenGadol') {
      // two other Kohanim stand with the trumpets on the table of the fats, also when he himself pours the wine (Tamid 7:3)
      c.sub({ hint: L('שני כהנים תוקעים בחצוצרות, והלויים מתחילים לשיר', 'Two Kohanim blow the trumpets, and the Levi\'im begin to sing') });
      trumpets();
      c.say(L('🎺 שני כהנים תקעו: תקיעה, תרועה, תקיעה', '🎺 Two Kohanim blew: tekiah, teruah, tekiah'), 'done');
      await c.sleep((TRUMPET_LEAD + TRUMPET_CALL) * 1000);
      return;
    }
    if (!tool) {
      trumpets();
      return;
    }
    const start = blowCount;
    const home = wp(tool.home);
    const at = S(home.x + 2, home.z, 90, w.ground(home.x, home.z));
    c.sub({
      hint: () =>
        life.tools.held === tool
          ? L('תקעו בחצוצרה: תקיעה, תרועה, תקיעה', 'Blow the trumpet: tekiah, teruah, tekiah')
          : L('לכו אל החצוצרות שליד הדוכן וקחו חצוצרה', 'Go to the trumpets by the Duchan and take one'),
      where: at,
      look: () => (life.tools.held === tool ? null : wp(tool.model)),
      target: () => (life.tools.held === tool ? null : tool.model),
    });
    await c.until(() => blowCount > start);
    c.sub({ hint: L('החצוצרה חזרה למקומה. הלויים מתחילים לשיר', 'The trumpet is back in its place. The Levi\'im begin to sing') });
    c.say(L('🎺 תקעתם! עכשיו עומדים ליד בן ארזא, והלויים מתחילים לשיר', '🎺 You blew! Now you stand by Ben Arza, and the Levi\'im begin to sing'), 'done');
    await c.sleep(1500);
  }

  /**
   * The Levi'im sing the day's psalm in three parts (perakim). At the end of each part the
   * trumpets blow tekiah, teruah, tekiah and all the people bow (Tamid 7:3): three blasts
   * for each of three parts, the nine of each Tamid (Sukkah 5:5, Bartenura there).
   */
  async function song(c: Ctx) {
    const PERAKIM = 3;
    const perek = (n: number): Label =>
      n < PERAKIM
        ? L(`🎺 סוף פרק ${['ראשון', 'שני', 'שלישי'][n - 1]}: תקיעה, תרועה, תקיעה! וכל העם משתחווים`, `🎺 End of part ${n}: tekiah, teruah, tekiah! And all the people bow down`)
        : L('🎺 סוף השיר, הפרק השלישי: תקיעה, תרועה, תקיעה, והשתחוויה אחרונה. תשע תקיעות לתמיד', '🎺 The end of the song, the third part: tekiah, teruah, tekiah, and a last bow. Nine blasts for the Tamid');
    const m = life.music;
    if (!m || !life.audio.isUnlocked) {
      const shir = SHIR_SHEL_YOM[life.music?.day ?? new Date().getDay()];
      c.say({ he: `🎶 הלויים שרים את שיר של ${shir.day.he} (תהילים ${shir.psalm}), בשלושה פרקים: "${shir.first.he}"`, en: `🎶 The Levi'im sing the song for ${shir.day.en} (Tehillim ${shir.psalm}), in three parts: "${shir.first.en}"` }, 'note');
      for (let n = 1; n <= PERAKIM; n++) {
        c.sub({ hint: L(`הלויים שרים: פרק ${n} מתוך ${PERAKIM}`, `The Levi'im sing: part ${n} of ${PERAKIM}`) });
        await c.sleep(4000);
        trumpets();
        await c.sleep(TRUMPET_LEAD * 1000);
        bowDown(6);
        c.say(perek(n), 'note');
        await c.sleep(3500);
      }
      return;
    }
    if (!m.isPlaying) m.start();
    const shir = SHIR_SHEL_YOM[m.day];
    c.say({ he: `🎶 הלויים שרים את שיר של ${shir.day.he} (תהילים ${shir.psalm}): "${shir.first.he}". השיר נחלק לשלושה פרקים, ובסוף כל פרק תוקעים בחצוצרות`, en: `🎶 The Levi'im sing the song for ${shir.day.en} (Tehillim ${shir.psalm}): "${shir.first.en}". The song has three parts, and at the end of each the trumpets blow` }, 'note');
    // the music blows and bows at the end of each part (src/engine/audio/music.ts)
    for (let n = 1; n <= PERAKIM; n++) {
      c.sub({ hint: L(`הלויים שרים: פרק ${n} מתוך ${PERAKIM}. בסוף הפרק תוקעים, וכל העם משתחווה`, `The Levi'im sing: part ${n} of ${PERAKIM}. At its end the trumpets blow and all the people bow`) });
      const ok = await Promise.race([m.until('bow'), c.sleep(150000).then(() => false)]);
      if (!ok) break; // the music was stopped
      bowDown(6); // (main.ts also bows them on the music's own cue; doing it here too is harmless)
      c.say(perek(n), 'note');
    }
    await c.sleep(2500);
  }

  function heichalDoors() {
    return life.doors.filter((d) => d.pair === 'heichal');
  }
  function openHeichal() {
    const doors = heichalDoors();
    if (!doors.length) sound('gate', 1.2);
    for (const d of doors) if (!d.isOpen) d.set(true);
  }

  const reset = () => {
    flayers.cancel();
    trumpetersBlow(0);
    trumpetersAt(null, true);
    src.kuzAtOil();
    deshen.visible = false;
    deshen.position.set(deshenSpot.x, deshenSpot.y + 0.01, deshenSpot.z); // (the contest puts it where the player did)
    if (tapuach) tapuach.scale.setScalar(1);
    raked = false;
    topAsh.scale.set(1, 1, 1);
    ashKohanim.clear();
    takingOut = false;
    day = heapDay();
    setHeap(HEAPS[day][0], HEAPS[day][1]);
    freshBig.visible = freshSmall.visible = false;
    onRope.release();
    lamb.visible = false;
    parts.visible = false;
    tableParts.visible = false;
    machtaStand.stand.visible = false;
    wineJug.visible = false;
    for (const m of bloodMarks) m.hide();
    // the gates of the Heichal are shut at night
    for (const d of heichalDoors()) if (d.isOpen) d.set(false);
    life.doors.find((d) => d.pair === 'pishpash')?.set(false);
    // and the gates people come through stand open (a Pesach left in the middle had locked the Azara)
    for (const d of life.doors) if (d.standsOpen && d.pair !== 'heichal' && !d.isOpen) d.set(true);
  };
  // hide the props until a scenario starts (the doors stay as the model has them)
  deshen.visible = lamb.visible = parts.visible = tableParts.visible = machtaStand.stand.visible = false;

  let kodeshOpen = false;
  let azaraOpen = false;
  const zones: Zones = {
    forbidden: (r: Role, x: number, z: number) => {
      const inAzara = z > Lo.ZN && z < Lo.ZS;
      // on erev Pesach a Yisrael slaughters his Pesach in the Azara (Pesachim 5:6). ASSUMPTION:
      // he keeps east of the Mizbeach's west side, out of the place between the Ulam and the Mizbeach
      if (r === 'yisrael' && azaraOpen) {
        if (inAzara && x > Lo.AW - Lo.wallT && x < cx - M.base / 2)
          return L('ממערב למזבח, אל בין האולם ולמזבח, לא הולכים. הכהנים עובדים שם', 'Don\'t go west of the Mizbeach, between the Ulam and the Mizbeach: the Kohanim serve there');
        return null;
      }
      if (r === 'levi' || r === 'yisrael') {
        const edge = r === 'levi' ? Lo.xYisrael - 1.5 : Lo.xYisrael;
        if (inAzara && x > Lo.AW - Lo.wallT && x < edge)
          return r === 'levi'
            ? L('רק כהנים נכנסים לעזרת הכהנים. הלויים עומדים על הדוכן', 'Only Kohanim may go into Ezrat Kohanim. The Levi\'im stand on the Duchan')
            : L('רק כהנים נכנסים לעזרת הכהנים. ישראל עומדים בעזרת ישראל', 'Only Kohanim may go into Ezrat Kohanim. A Yisrael stands in Ezrat Yisrael');
        return null;
      }
      // on Yom Kippur the Kohen Gadol goes in (yom-kippur.ts opens it for the steps that need it)
      if (r === 'kohenGadol' && kodeshOpen) return null;
      if (x > Lo.kkWest && x < Lo.kkEast && Math.abs(z - Lo.C) < Lo.innerHalf)
        return L('לקודש הקודשים נכנס רק הכהן הגדול, ורק ביום הכיפורים', 'Only the Kohen Gadol goes into the Kodesh HaKodashim, and only on Yom Kippur');
      return null;
    },
  };

  // the other quests' steps (Bein HaArbayim, Shabbat, korbanot): see more-steps.ts
  const more = moreSteps({
    life, w, L, S, wp, find, props, steps, mizbeach, menorah, fire, topY, y0, cx, cz, hs,
    spots: { ring, neStand, swStand, byFire, keveshHead, partsTable, keveshParts, hazahavSpot, menorahSpot, ezratYisrael, duchan, ulamTop, between, deshenSpot, nikanor },
    resetMorning: () => reset(),
    partsToKevesh: (on) => (partsToKevesh = on),
    seganIs: (f) => (seganIs = f),
    flayers, lamb, placeLamb, setAnimal, shechita, slaughterLamb, cutUp, setRingSide: (side: 'west' | 'east') => {
      ringSide = side;
      placeRing();
    }, tableParts, blood: { neCorner, swCorner, neMarks, swMarks, pool },
    tendLamps, trumpets, sound,
    bringLamb, nesech, helpers, src, gazit, second, secondSpot,
    openHeichal: () => openHeichal(),
    allowKodesh: (on: boolean) => (kodeshOpen = on),
    allowAzara: (on: boolean) => (azaraOpen = on),
    kg: kgd,
    setKgEvening: (on: boolean) => (kgEvening = on),
  });
  steps.push(...more.steps);
  const resetAll = () => {
    reset();
    more.reset();
  };

  return {
    steps,
    zones,
    reset: resetAll,
    kit: {
      kiyor,
      machta: deshenMachta,
      fire,
      tapuach: tapuachP,
      spots: {
        kiyor: kiyorSpot, machta: machtaStandSpot, fire: byFire, deshen: deshenSpot, tapuach: S(tapuachP.x - 5, tapuachP.z, -90, topY),
        wood: S(src.woodSpot.x, src.woodSpot.z, src.woodYaw), second: secondSpot, lamb: lambRoom, ring, pishpash: pishpashSpot, insideGate,
        hazahav: hazahavSpot, menorah: menorahSpot, oil: src.oilSpot ? S(src.oilSpot.x, src.oilSpot.z, 90) : menorahSpot,
        ne: neStand, sw: swStand, yesod: S(pool.position.x, pool.position.z + 2, 0, y0), partsTable, keveshParts, keveshHead, magrefah: between,
        avtinas: (() => {
          const kaf = life.tools.get('kaf');
          const p = kaf ? wp(kaf.home) : hz;
          return S(p.x, p.z - 1.5, 180);
        })(),
        wine: wineSpot,
      },
      middle: { x: cx, z: cz, wall: hs },
      floorY: y0,
      topY,
      kevesh: { west: cx - M.kevesh.width / 2, east: cx + M.kevesh.width / 2, north: zSouth, foot: keveshFootZ, clear: cx + M.kevesh.width / 2 + M.smallKevesh.width },
      layMachta,
      holdMachta,
      scoopAsh,
      putAsh,
      rake: rakeUp,
      woodStack: src.woodStack,
      logs: src.logs,
      second,
      freshWood: (which) => void ((which === 'great' ? freshBig : freshSmall).visible = true),
      lamb,
      lambWaits: (c) => {
        placeLamb(lambRoom, Math.PI / 2);
        torchBearer(c);
      },
      lambDrinks: (c) => lambDrinks(c, true),
      takeLamb,
      lambToRing,
      lambInRing: () => placeLamb(ring, 0),
      gate: { inside: Lo.hallEast, outside: Lo.hallEast + 6, z: Lo.C, floor: Lo.heichalFloor },
      gateFriend,
      friendLeads,
      openHeichal,
      trumpeters: (c) => {
        trumpetersAt([1, -1].map((s) => ({ x: Lo.hallEast + 6 + 5, z: Lo.C + s * 3.6, yaw: s * 90 })));
        c.onEnd(() => trumpetersAt(null));
      },
      gateBlasts,
      hazahav,
      menorah,
      ketoretTop: ketoretAnchor ? wp(ketoretAnchor) : hz,
      ketoretCloud,
      kuzAtMenorah: () => src.kuzAtMenorah(),
      oilAt: src.oilAt,
      magrefahKohen,
      slaughter: slaughterLamb,
      takeBlood,
      corners: { ne: { at: neCorner, marks: neMarks }, sw: { at: swCorner, marks: swMarks } },
      cutUp: (c) => cutUp(c, [tableParts], { wait: false }),
      tableParts,
      parts,
      partsReady: () => {
        flayers.finish();
        lamb.visible = false;
        onRope.release();
        tableParts.visible = true;
      },
      saltParts,
      throwParts: (bundle) => throwOnFire(life, bundle, fire),
      wineJug,
      jugAtCorner: () => {
        wineJug.position.set(sefel.x + 1.6, topY + 0.07, sefel.z - 1.6);
        wineJug.rotation.set(0, 0, 0);
        wineJug.visible = true;
      },
      pour: (c, jug) => pourYourself(life, c, jug, sefelRim()),
      sefel: { wine: sefelObj, water: find('sefel-mayim') },
      trumpets,
    },
    update: (dt) => {
      update(dt);
      more.update(dt);
    },
  };
}
