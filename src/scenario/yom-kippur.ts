import { groundSpice, KetoretBringer } from './hafinah';
import { heapInMachta, secondHafinah } from './hafinah2';
import {
  Box3, BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion,
  Raycaster, SphereGeometry, SRGBColorSpace, Sprite, SpriteMaterial, TorusGeometry, Vector3,
} from 'three';
import { EYE_HEIGHT } from '../engine/controls';
import { letGo } from './blood-row';
import { Attendants } from './cast';
import type { Cloth } from '../engine/fx/cloth';
import { cinema, type Shot } from '../engine/cinema';
import { lang } from '../ui/i18n';
import type { Label } from '../engine/interact';
import { kafModel, kuzModel, machtaModel, stand } from '../engine/tool-models';
import { avtinasRoom } from '../world/avtinas';
import { bowDown, festivalCrowd, getUp, hush, listenAt } from '../world/crowds';
import { lambModel, ramModel } from '../world/animals';
import { hasModel, model, walkCycle } from '../world/models';
import { MIZBEACH as M, VESSELS } from '../world/measurements';
import { addPerson, Person, type Dress, type Look } from '../world/people';
import { kohenGadolFigure, type KgGarb } from './kohen-gadol';
import { APART, InYourHands, ScrollPass } from './hand-on';
import { ownHand } from './hands';
import { seferTorah } from './sefer-torah';
import { baruchShemCry } from './baruch-shem';
import { bloodMark, liquid, type Side } from './blood';
import { bundleModel, eimurimModel, mizrakModel } from './models';
import type { MoreKit } from './more-steps';
import { layOnSide } from './shechita';
import type { Ctx, Spot, StepDef } from './runner';
import { WEST, crownOf, leanOn, semichahStand } from './semichah';
import type { Line } from './talk';

/**
 * Scenario 3: the Kohen Gadol on Yom Kippur, in the order of the Rambam (Avodat Yom HaKippurim
 * 2:1–2 and 4:1–2), from the eve of the day until the people walk him home:
 *
 *  - erev Yom Kippur: the oath in Beit Avtinas (Yoma 1:5), the night awake (Yoma 1:7);
 *  - golden garments: the morning Tamid, the ketoret, the lamps, the parts, the Musaf's par;
 *  - white garments: the first two vidduyim on his par, the lots, the ketoret in the Kodesh
 *    HaKodashim, the blood of the par and the goat inside, on the Parochet and on the golden
 *    Mizbeach, the goat sent away, the eimurim, the reading in Ezrat Nashim;
 *  - golden: the Musaf's goat, his ram and the people's ram, the afternoon Tamid;
 *  - white: the kaf and the machta taken out of the Kodesh HaKodashim;
 *  - golden: the afternoon ketoret and lamps; then his own clothes, and home.
 *
 * Five immersions and ten washings of hands and feet (Rambam 2:2): the first in the mikveh of
 * Beit HaMoked, which may be outside the holy place (Rambam 2:3; Yoma 3:3), the others on the
 * roof of Lishkat HaParvah, each behind a linen sheet, with a golden kiton for the washing (2:5).
 *
 * ASSUMPTIONS (the sources don't say where exactly): the kalpi east of the rings, the golden
 * stands by the Parochet, the step where the blood is stirred counted from the bottom of the
 * Ulam's steps, and the reading in the middle of Ezrat Nashim.
 */

type Mark = Mesh & { show: (ms?: number) => void; hide: () => void };

export interface YkKit {
  k: MoreKit;
  step: (id: string) => StepDef;
  /** Carry `model` up the kevesh and put it on the fire (taking it first from `take`). */
  onFire: (c: Ctx, model: Object3D, take: { what: Label; at: Spot } | null, label: Label) => Promise<void>;
  twoThatAreFour: (c: Ctx) => Promise<void>;
  holdMizrak: (c: Ctx) => Object3D;
  /** A chatat's blood on the four outer karnot, going round the sovev. */
  onKarnot: (c: Ctx, mizrak: Object3D) => Promise<void>;
  /** `side` moves the mark to the side facing `from`, and tells where that is. */
  innerKarnot: { he: string; en: string; x: number; z: number; at: Vector3; mark: Mark; side: (from: Vector3) => Side }[];
  karnot: { he: string; en: string; x: number; z: number; at: Vector3; mark: Mark; stand: Spot; side: (from?: Vector3) => Side }[];
  parochetAt: Vector3;
  westPool: Mark;
  /** Where you stand before the mikveh of Beit HaMoked, facing the water (east). */
  mikveh: Spot;
}

const BLOOD = 0x6a0a0c;

/** A bull, a goat or a lamb: the generated model (rigged, with a walk), or a simple one built here. */
export class Beast {
  readonly root = new Group();
  readonly ribbon: Object3D;
  /** The top of the head, in the root's own space (facing +X). */
  readonly head: Vector3;
  /** The bones that turn its head to the side, each with its rest and the upright line in its parent's space. */
  private neck: { bone: Object3D; rest: Quaternion; up: Vector3 }[] = [];
  turned = 0;
  private walk: { set(speed: number): void; stop(): void } | null = null;
  private target: { x: number; z: number; done: () => void } | null = null;
  speed = 2.2;

  constructor(kind: 'par' | 'seir' | 'lamb' | 'ayil', private ground: (x: number, z: number) => number) {
    const m = kind === 'lamb' ? lambModel() : kind === 'ayil' ? ramModel() : (model(kind) ?? built(kind));
    this.root.add(m);
    this.root.name = `beast:${kind}`;
    if (m.userData.built !== true && hasModel(kind)) this.walk = walkCycle(kind, m, kind === 'par' ? 2.4 : kind === 'lamb' ? 1.2 : 1.5, { restWhenStill: true });
    this.walk?.set(0);
    m.updateWorldMatrix(true, true); // the model's own turn (facing +X) counts in the box
    const b = new Box3().setFromObject(m);
    m.traverse((o) => {
      if (!(o as { isBone?: boolean }).isBone || !['neck_01', 'neck1', 'head'].includes(o.name)) return;
      const up = new Vector3(0, 1, 0).applyQuaternion(o.parent!.getWorldQuaternion(new Quaternion()).invert());
      this.neck.push({ bone: o, rest: o.quaternion.clone(), up });
    });
    const len = b.max.x - b.min.x;
    this.head = new Vector3(b.max.x - len * 0.12, b.max.y - (b.max.y - b.min.y) * 0.12, 0);
    // the lashon shel zehorit, the strip of red wool tied on the goat's head (Yoma 4:2)
    const red = new MeshStandardMaterial({ color: 0xb3121c, roughness: 0.9 });
    const r = new Group();
    const knot = new Mesh(new TorusGeometry(0.13, 0.04, 6, 16), red);
    knot.rotation.y = Math.PI / 2;
    const strip = new Mesh(new BoxGeometry(0.05, 0.5, 0.12), red);
    strip.position.set(-0.05, -0.28, 0.08);
    strip.rotation.x = 0.2;
    r.add(knot, strip);
    r.position.copy(this.head).add(new Vector3(-len * 0.05, -0.05, 0));
    r.visible = false;
    this.ribbon = r;
    this.root.add(r);
    this.root.traverse((o) => (o.userData.collision = 'none'));
    this.root.visible = false;
  }

  /** Stand at (x, z) facing `yaw` degrees (0 east, 90 north, 180 west, -90 south). */
  place(x: number, z: number, yaw: number): this {
    const y = this.ground(x, z);
    this.root.position.set(x, Number.isNaN(y) ? 0 : y, z);
    this.root.rotation.set(0, (yaw * Math.PI) / 180, 0, 'XYZ'); // on its legs
    this.turnHead(0);
    this.root.visible = true;
    this.stop();
    return this;
  }

  /** Turn its head to the side (degrees, + to its left), the body staying as it is. */
  turnHead(deg: number): void {
    this.turned = (deg * Math.PI) / 180;
    const q = new Quaternion();
    for (const n of this.neck) n.bone.quaternion.setFromAxisAngle(n.up, this.turned / this.neck.length).multiply(q.copy(n.rest));
  }

  hide(): void {
    this.root.visible = false;
    this.ribbon.visible = false;
    this.stop();
  }

  walkTo(x: number, z: number): Promise<void> {
    this.stop();
    return new Promise((done) => (this.target = { x, z, done }));
  }

  private stop(): void {
    const t = this.target;
    this.target = null;
    t?.done();
    this.walk?.set(0);
  }

  update(dt: number): void {
    const t = this.target;
    if (!t || !this.root.visible) return;
    const p = this.root.position;
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) {
      this.stop();
      return;
    }
    const s = Math.min(d, this.speed * dt);
    p.x += (dx / d) * s;
    p.z += (dz / d) * s;
    const y = this.ground(p.x, p.z);
    if (!Number.isNaN(y)) p.y = y;
    this.root.rotation.y = Math.atan2(-dz, dx);
    this.walk?.set(this.speed);
  }

  /** The head, in the world (for the ribbon and the lots). */
  headAt(): Vector3 {
    return this.root.localToWorld(this.head.clone());
  }
}

/** If the generated model is missing: a body, a head and four legs. */
function built(kind: 'par' | 'seir'): Group {
  const g = new Group();
  g.userData.built = true;
  const big = kind === 'par';
  const hide = new MeshStandardMaterial({ color: big ? 0x8a4a24 : 0x2e2622, roughness: 0.95 });
  const dark = new MeshStandardMaterial({ color: 0x1a1512, roughness: 0.7 });
  const L = big ? 2.4 : 1.3;
  const H = big ? 1.7 : 1.0;
  const body = new Mesh(new SphereGeometry(1, 18, 12), hide);
  body.scale.set(L / 2, H * 0.32, L * 0.22);
  body.position.y = H * 0.95;
  const head = new Mesh(new SphereGeometry(1, 14, 10), hide);
  head.scale.set(L * 0.14, L * 0.1, L * 0.09);
  head.position.set(L * 0.55, H * 1.2, 0);
  g.add(body, head);
  for (const s of [-1, 1]) {
    const horn = new Mesh(new CylinderGeometry(0.01, 0.05, big ? 0.35 : 0.3, 6), dark);
    horn.position.set(L * 0.52, H * 1.35, s * L * 0.06);
    horn.rotation.z = big ? 0 : 0.8;
    g.add(horn);
  }
  for (const [lx, lz] of [[0.35, 0.15], [0.35, -0.15], [-0.35, 0.15], [-0.35, -0.15]]) {
    const leg = new Mesh(new CylinderGeometry(L * 0.035, L * 0.03, H * 0.75, 8), hide);
    leg.position.set(lx * L, H * 0.37, lz * L * 0.8);
    g.add(leg);
  }
  g.traverse((o) => ((o as Mesh).castShadow = true));
  return g;
}

export function yomKippur(y: YkKit): { steps: StepDef[]; reset: () => void; update: (dt: number) => void } {
  const { k, step, onFire, twoThatAreFour, holdMizrak, onKarnot, innerKarnot, karnot, parochetAt, westPool, mikveh } = y;
  const { life, L, S, find, props, y0, cx, cz, spots: P } = k;
  const Lo = k.w.layout;
  const ground = k.ground ?? k.w.ground;
  const floorAt = (x: number, z: number, fallback = y0) => {
    const g = ground(x, z);
    return Number.isNaN(g) ? fallback : g;
  };
  const box = (name: string) => {
    const o = find(name);
    const b = o ? new Box3().setFromObject(o) : null;
    return b && !b.isEmpty() ? b : null;
  };
  const W = (o: StepDef): StepDef => ({ watch: P.ezratYisrael, ...o });

  // ---------- garments ----------
  const CHOL = L('בגדי חול: עוד לא טבלתם ולא לבשתם בגדי כהונה', 'Ordinary clothes: not yet immersed or dressed for the avodah');
  const WHITE = L('4 בגדי לבן של בוץ: כתונת, מכנסיים, מצנפת ואבנט. רק בהם נכנסים לקודש הקודשים', '4 white linen garments: tunic, trousers, turban and sash. Only in them does he go into the Kodesh HaKodashim');
  const GOLD = L('8 בגדי זהב: כתונת, מכנסיים, מצנפת, אבנט, מעיל, אפוד, חושן וציץ', '8 golden garments: tunic, trousers, turban, sash, robe, ephod, breastplate and tzitz');
  const OWN = L('הבגדים שלכם', 'Your own clothes');

  // ---------- people ----------
  const person = (dress: Dress, x: number, z: number, yaw: number, seed: number, lod = false, look?: Look): Person => {
    const p = addPerson(new Person(dress, seed, lod, look));
    p.ground = ground;
    p.place(x, floorAt(x, z), z, yaw);
    life.scene.add(p.root);
    standing.add(p);
    return p;
  };
  /** Those who stand by you in a step (they bow with everyone). */
  const standing = new Set<Person>();
  /**
   * People already waiting at `at` before you come: a row `d` amot in front of where you will
   * stand (the way the spot faces), facing that place.
   */
  const waitingAt = (at: Spot, n: number, d: number, dress: Dress, seed: number, look?: Look): Person[] => {
    const yaw = ((at.yaw ?? 0) * Math.PI) / 180;
    const f = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)); // 0 = north, 90 = west
    const side = new Vector3(-f.z, 0, f.x);
    return Array.from({ length: n }, (_, i) => {
      const o = (i - (n - 1) / 2) * 1.5;
      const p = person(dress, at.x + f.x * d + side.x * o, at.z + f.z * d + side.z * o, 0, seed + i, false, look);
      p.faceTowards(at.x, at.z);
      return p;
    });
  };
  /** How each vidui begins, and what he ends it with after the people have answered. */
  // (a name in capitals alone is taken by build_voice.py for a label that is only shown)
  const TITHARU_1 = L('"תִּטְהָרוּ!"', '"You shall be pure!"');
  const you = (text: Label, say?: Label): Line => ({ who: L('אתם, הכהן הגדול', 'You, the Kohen Gadol'), icon: '👑', text, say });
  const elder = (text: Label, by: Person): Line => ({ who: L('זקני הכהונה', 'The elders of the Kehunah'), by, icon: '🧓', text });
  const answer = (text: Label): Line => ({ prompt: true, who: L('הכהנים והעם בעזרה', 'The Kohanim and the people in the Azara'), icon: '🙇', text });
  const all = baruchShemCry(life);
  const BARUCH_SHEM = L('"בָּרוּךְ שֵׁם כְּבוֹד מַלְכוּתוֹ לְעוֹלָם וָעֶד!"', '"Blessed is the Name of His glorious kingdom forever and ever!"');
  /**
   * The Kohanim and the people, the Levi'im too, fall on their faces as they hear the Name (Yoma 6:2; Rambam 2:7),
   * and lie there until the function it gives is called.
   */
  const fall = (c: Ctx): (() => void) => {
    bowDown(Infinity);
    for (const p of standing) {
      if (!p.root.parent) standing.delete(p);
      else if (p.root.visible) void p.prostrate(true, 180, 0.95);
    }
    let lying = true;
    const rise = () => {
      if (!lying) return;
      lying = false;
      getUp();
      standing.forEach((p) => void p.prostrate(false, 180, 0.95));
    };
    c.onEnd(() => {
      all.stop();
      rise();
      standing.forEach((p) => p.standUp());
    });
    return rise;
  };

  // ---------- the Kohen who stirs the par's blood ----------
  // On the fourth rovad he keeps the blood moving, so that it doesn't set, from when you give it to him until you
  // come out of the Kodesh HaKodashim and take it back (Rambam 4:1; Yoma 4:3).
  let stirrer: Person | null = null;
  const stirred = mizrakModel();
  stirred.getObjectByName('blood')!.visible = true;
  const stirring = (blood: boolean): Person => {
    if (!stirrer) {
      stirrer = person('kohen', stirAt.x, stirAt.z, 0, 460);
      stirrer.faceTowards(stirAt.x + 5, stirAt.z);
    }
    if (blood) life.scene.add(stirred);
    else stirred.removeFromParent();
    return stirrer;
  };
  const noStirring = () => {
    stirred.removeFromParent();
    stirrer?.remove();
    stirrer = null;
  };
  let stirT = 0;
  /** The bowl between his two hands goes round and round, leaning after the way it goes. */
  const stir = (dt: number) => {
    if (!stirrer || !stirred.parent) return;
    stirT += dt * 4.2;
    const yaw = stirrer.root.rotation.y;
    const to = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const right = new Vector3(-to.z, 0, to.x);
    const [a, b] = [Math.cos(stirT), Math.sin(stirT)];
    const mid = stirrer.root.position.clone().addScaledVector(to, 0.78 + 0.07 * a).addScaledVector(right, 0.07 * b).setY(stirrer.root.position.y + 2.05);
    stirred.position.copy(mid);
    stirred.rotation.set(0.16 * b, 0, -0.16 * a);
    for (const side of [1, -1] as const) {
      stirrer.put(side, {
        at: mid.clone().addScaledVector(right, 0.2 * side).setY(mid.y + 0.07),
        fingers: to.clone().addScaledVector(right, -0.35 * side).normalize(),
        palm: right.clone().multiplyScalar(-side).setY(0.7).normalize(),
        pose: 'relaxed',
      });
    }
  };

  // ---------- animals ----------
  const par = new Beast('par', ground);
  const seirA = new Beast('seir', ground); // the goat "for Hashem" (and later the Musaf's goat)
  const seirB = new Beast('seir', ground); // the goat "for Azazel"
  const beasts = [par, seirA, seirB];
  for (const b of beasts) props.add(b.root);

  // ---------- places ----------
  const pt = (n: string) => k.w.points[n];
  const avt = box('item:beit-avtinas');
  const avtC = avt ? avt.getCenter(new Vector3()) : new Vector3(Lo.xYisrael - 132, y0, Lo.ZS - 6);
  const avtMid = avtinasRoom()?.at ?? avtC;
  // before him who comes in; the elders stand toward the jars
  const oathSpot = S(avtMid.x + 1.1, avtMid.z - 4.9, 90, floorAt(avtMid.x + 1.1, avtMid.z - 4.9));
  const eitz = box('item:lishkat-haeitz');
  const eitzC = eitz ? eitz.getCenter(new Vector3()) : new Vector3(Lo.xYisrael - 94, y0, Lo.ZN + 6);
  const eitzSpot = S(eitzC.x + 2, eitzC.z + 1, 0, floorAt(eitzC.x + 2, eitzC.z + 1));
  // the roof of Lishkat HaParvah, with its pool (lishkot.ts), up the stair from Lishkat HaMedichin
  const parvah = box('item:lishkat-haparvah');
  const pv = parvah ? parvah.getCenter(new Vector3()) : new Vector3(Lo.xYisrael - 76, y0, Lo.ZS - 6);
  const roofY = y0 + 13;
  const roof = S(pv.x + 4.8, pv.z, 90, roofY);
  const poolAt = new Vector3(pv.x, roofY + 0.6, pv.z);
  // between the Ulam and the Mizbeach: the par stands with its head to the south, facing west,
  // and the Kohen Gadol east of it, facing west (Rambam 4:1)
  const parAt = { x: P.between.x - 1, z: Lo.C - 3 };
  const parSpot = S(parAt.x + 2.8, parAt.z, 90, y0);

  // ---------- the segan and the head of the beit av ----------
  // With him all day (cast.ts). Not into the Heichal, where nobody else is while he serves there (Vayikra 16:17),
  // nor where he immerses.
  const cast = new Attendants(
    life,
    (who) => (who === 'segan' ? person('kohen', P.between.x, P.between.z, 0, 450, false, 'kohen-mid') : person('kohen', P.between.x, P.between.z, 0, 451, false, 'kohen-young')),
    (at) => at.x < Lo.hallEast + 1 || (at.y < mikveh.y! + 3 && Math.hypot(at.x - mikveh.x, at.z - mikveh.z) < 25) || (at.y > y0 + 5 && Math.hypot(at.x - pv.x, at.z - pv.z) < 18),
    () => new Vector3(P.between.x + 2, y0, Lo.C + 6),
  );
  /** From the morning Tamid on they are with you; before it and after the day they aren't. */
  const withYou = (on: boolean) => {
    if (on) cast.come();
    else cast.leave();
    k.seganIs(
      on
        ? () => {
            const p = cast.segan;
            return p ? { p, back: cast.lend(p) } : null;
          }
        : null,
    );
  };
  // the man who will lead the goat away stands by it at the gate, from when the lot has been drawn
  let iti: Person | null = null;
  const itiThere = (): Person => {
    if (!iti) {
      iti = person('kohen', gateAt.x + 1.5, gateAt.z - 1.2, 180, 480);
      iti.looksAtYou = false;
    }
    return iti;
  };
  const noIti = () => {
    iti?.remove();
    iti = null;
  };
  /** Its body to the south, its head turned to the west (Yoma 36a: "he bends its head"). */
  const placePar = () => {
    par.place(parAt.x, parAt.z, -90);
    par.turnHead(-90);
  };
  // the kalpi, east in the Azara and north of the Mizbeach (Yoma 4:1)
  const mzNorth = cz - M.base / 2;
  const kalpiAt = { x: cx + M.base / 2 + 4, z: mzNorth - 3 };
  const kalpiSpot = S(kalpiAt.x + 1.4, kalpiAt.z, 90, y0);
  // the goat sent away waits by the gate it will go out of; the other by the place it is slaughtered
  const gateAt = { x: Lo.AE - 5, z: Lo.C + 2.5 };
  // "The fourth rovad in the Azara" where the machta is put down (Yoma 4:3): a rovad is a row of the paving, and they
  // are counted from the Ulam outward (Rashi 43b; the Yerushalmi has it the same row in both halves of the mishnah).
  // Rambam 4:1 writes only "the rovad in the Azara". The rows are laid so in temple.ts: the fourth is 4.3-6.25 amot
  // from the foot of the steps. You stand east of it.
  const rovadX = Lo.xUlamFront + 6 + 5.27;
  const rovad = S(rovadX + 1, Lo.C + 2, 90, y0);
  // on the same row a Kohen stirs the par's blood (Yoma 4:3, "the fourth rovad of the Heichal", counted as one goes
  // out of it to the Azara, 43b; Rambam 4:1 "of the Heichal, outside"): south of the machta, clear of the way in
  const stirAt = { x: rovadX, z: Lo.C + 6.2 };
  // inside: the Even HaShetiya, the Parochet and the golden stands
  const even = box('item:even-hashetiya');
  const evenTop = even ? new Vector3((even.min.x + even.max.x) / 2, even.max.y, Lo.C) : new Vector3((Lo.kkWest + Lo.kkEast) / 2, Lo.heichalFloor + 0.2, Lo.C);
  const kkSpot = S(Lo.kkEast - 6, Lo.C, 90, Lo.heichalFloor);
  const beforeParochet = S(Lo.hallWest + 5, Lo.C, 90, Lo.heichalFloor);
  const intoKodesh = (): Spot => kkSpot;
  const hz = innerKarnot[0].at.clone().add(innerKarnot[2].at).multiplyScalar(0.5);
  const hzStand = S(hz.x - 1.2, (hz.z + P.menorahSpot.z + 1) / 2, -45, Lo.heichalFloor);
  const ezratNashim = S(Lo.ENW + 28, Lo.C, -90);
  /** `ahead` amot the way you look, and `right` to the right of it. */
  const way = (look: Vector3, ahead: number, right: number) => {
    const d = look.clone().setY(0).normalize();
    return new Vector3(d.x * ahead - d.z * right, 0, d.z * ahead + d.x * right);
  };
  /** The Sefer Torah on its way from hand to hand (yk-kriah). */
  let scroll: ScrollPass | null = null;

  // ---------- props ----------
  const goldMat = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3 });
  /** A linen sheet on two poles, spread between the Kohen Gadol and the people (Yoma 3:4). */
  const sadin = new Group();
  {
    const sheet = new Mesh(new PlaneGeometry(6, 3.6), new MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.95, side: DoubleSide }));
    sheet.position.y = 2;
    const pole = new CylinderGeometry(0.06, 0.06, 4, 8);
    const wood = new MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 });
    for (const s of [-1, 1]) {
      const p = new Mesh(pole, wood);
      p.position.set(s * 3, 2, 0);
      sadin.add(p);
    }
    sadin.add(sheet);
    sadin.traverse((o) => (o.userData.collision = 'none'));
    sadin.visible = false;
    props.add(sadin);
  }
  // two Kohanim hold it up by its poles, so it is seen to be spread there for you
  let sadinHolders: Person[] = [];
  const hideSadin = () => {
    sadin.visible = false;
    sadinHolders.forEach((p) => p.remove());
    sadinHolders = [];
  };
  /** `people`: which way the people are from it (degrees, 0 = east, 90 = north). */
  const putSadin = (x: number, z: number, people: number, y = floorAt(x, z)) => {
    hideSadin();
    sadin.position.set(x, y, z);
    sadin.rotation.y = ((people + 90) * Math.PI) / 180;
    sadin.visible = true;
    sadin.updateMatrixWorld(true);
    sadinHolders = [-1, 1].map((sd, i) => {
      // just outside each pole, on the people's side, facing the sheet
      const at = sadin.localToWorld(new Vector3(sd * 3.35, 0, 0.45));
      const back = sadin.localToWorld(new Vector3(sd * 3.35, 0, -1));
      const p = addPerson(new Person('kohen', 610 + i, false, i ? 'kohen-mid' : 'kohen-young'));
      p.ground = () => y;
      p.place(at.x, y, at.z, 0);
      p.faceTowards(back.x, back.z);
      p.holdUp();
      life.scene.add(p.root);
      return p;
    });
  };
  // the kalpi of wood with the two golden lots (Yoma 3:9; 4:1)
  const kalpi = new Group();
  // each lot is written on: one "לה'", the other "לעזאזל" (Yoma 4:1)
  const lotFace = (text: string): MeshStandardMaterial => {
    const cv = document.createElement('canvas');
    cv.width = 320;
    cv.height = 220;
    const font = `bold ${text.length > 4 ? 84 : 110}px "Frank Ruhl Libre", serif`;
    const map = new CanvasTexture(cv);
    map.colorSpace = SRGBColorSpace;
    const draw = () => {
      const g = cv.getContext('2d')!;
      g.fillStyle = '#c9a03e';
      g.fillRect(0, 0, cv.width, cv.height);
      g.strokeStyle = '#7a5a14';
      g.lineWidth = 8;
      g.strokeRect(10, 10, cv.width - 20, cv.height - 20);
      g.fillStyle = '#3a2806';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = 'rtl';
      g.font = font;
      g.fillText(text, cv.width / 2, cv.height / 2 + 6);
      map.needsUpdate = true;
    };
    draw();
    // the page's Hebrew font may still be loading: draw again once it is there
    document.fonts?.load(font, text).then(draw, () => undefined);
    return new MeshStandardMaterial({ map, metalness: 0.6, roughness: 0.45 });
  };
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z; the writing on both broad faces
  const lot = (text: string) => {
    const face = lotFace(text);
    return new Mesh(new BoxGeometry(0.03, 0.22, 0.32), [face, face, goldMat, goldMat, goldMat, goldMat]);
  };
  const lotHashem = lot("לה'");
  const lotAzazel = lot('לעזאזל');
  {
    const wood = new MeshStandardMaterial({ color: 0x7a5434, roughness: 0.85 });
    const b = new Mesh(new BoxGeometry(0.7, 1.0, 0.7), wood);
    b.position.y = 0.5;
    kalpi.add(b);
    kalpi.position.set(kalpiAt.x, y0, kalpiAt.z);
    kalpi.traverse((o) => (o.userData.collision = 'none'));
    kalpi.visible = false;
    props.add(kalpi);
    lotHashem.visible = lotAzazel.visible = false;
    props.add(lotHashem, lotAzazel);
  }
  // the two golden stands in the Heichal, for the blood of the par and of the goat (Yoma 5:3–4)
  const kanim = [-2.6, 2.6].map((dz) => {
    const s = stand(1.3, 'gold');
    s.stand.position.set(Lo.hallWest + 3.5, Lo.heichalFloor, Lo.C + dz);
    s.stand.visible = false;
    props.add(s.stand);
    const m = mizrakModel();
    m.getObjectByName('blood')!.visible = true;
    m.visible = false;
    s.top.add(m);
    return { ...s, mizrak: m };
  });
  // what is left in the Kodesh HaKodashim: the machta on the Even HaShetiya and the kaf beside it
  const goldMachta = () => {
    const m = machtaModel();
    m.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || 'isInstancedMesh' in mesh) return; // (the coals)
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.color.setHex(0xd8b04a);
      mat.metalness = 1;
      mat.roughness = 0.3;
      if (mat.map) mat.color.setHex(0xffd27a);
      mesh.material = mat;
    });
    m.getObjectByName('coals')!.visible = true;
    return m;
  };
  const leftMachta = goldMachta();
  const leftKaf = kafModel();
  leftKaf.getObjectByName('ketoret')!.visible = false;
  leftMachta.visible = leftKaf.visible = false;
  leftMachta.position.set(evenTop.x + 1.2, evenTop.y + 0.02, Lo.C);
  leftMachta.rotation.y = 0; // its handle toward the door, east
  leftKaf.position.set(evenTop.x + 1.6, evenTop.y + 0.02, Lo.C + 0.9);
  props.add(leftMachta, leftKaf);
  const onCoals = heapInMachta(); // the ketoret on its coals
  leftMachta.add(onCoals);
  // the smoke of the ketoret filling the house
  const smoke = new Group();
  // each puff drifts from the machta to its own place in the room, so the cloud fills the house
  const puffs: { m: Sprite; to: Vector3; size: number; ph: number }[] = [];
  {
    // a soft round puff: a radial gradient on a sprite (no edges from any side)
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g2 = cv.getContext('2d')!;
    const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g2.fillStyle = grad;
    g2.fillRect(0, 0, 64, 64);
    const mat = new SpriteMaterial({ map: new CanvasTexture(cv), color: 0xe6e0d6, transparent: true, opacity: 0.5, depthWrite: false });
    const w = Math.max(2, (Lo.kkEast - Lo.kkWest) / 2 - 1.5);
    for (let i = 0; i < 44; i++) {
      const m = new Sprite(mat);
      m.userData.collision = 'none';
      const to = new Vector3((Lo.kkWest + Lo.kkEast) / 2 + (Math.random() * 2 - 1) * w, Lo.heichalFloor + 1 + Math.random() * 14, Lo.C + (Math.random() * 2 - 1) * (Lo.innerHalf - 1.5));
      puffs.push({ m, to, size: 3 + Math.random() * 4, ph: Math.random() * 6.3 });
      smoke.add(m);
    }
    smoke.visible = false;
    props.add(smoke);
  }
  let smokeT = 0;
  let smokeOn = false;
  const startSmoke = (on: boolean, instant = false) => {
    smokeOn = on;
    smoke.visible = on;
    smokeT = on && instant ? 30 : 0;
  };
  // blood marks: in front of the Even HaShetiya, on the Parochet, on the golden Mizbeach
  const mark = (at: Vector3, n: Vector3, size: number, v = 0): Mark => {
    const m = bloodMark(at, n, size, v, 0.03) as Mark;
    props.add(m);
    return m;
  };
  // eight of the par and eight of the goat, one below another as they fall
  const eights = [0, 1].flatMap((n) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ n, i, off: ((i * 5) % 8) / 8 - 0.45 })));
  const kkMarks = eights.map(({ n, i, off }) => mark(new Vector3(evenTop.x + 1.75 + i * 0.13, Lo.heichalFloor + 0.05, Lo.C + (n ? 0.45 : -0.45) + off * 0.5), new Vector3(0, 1, 0), 0.26, i));
  const PAROCHET_MARK = 0.3;
  const parochetMarks = eights.map(({ n, i, off }) => mark(new Vector3(parochetAt.x + 0.08, Lo.heichalFloor + (i ? 2.65 - i * 0.17 : 3.05), Lo.C + (n ? 0.5 : -0.5) + off * 0.55), new Vector3(1, 0, 0), PAROCHET_MARK, i));
  const onParochet = parochetMarks.map((m) => m.position.clone());
  const hzTopMark = mark(new Vector3(hz.x, innerKarnot[0].at.y + 0.05 - VESSELS.mizbeachHaZahav.keren.height, hz.z + Math.abs(innerKarnot[2].at.z - hz.z) * 0.5), new Vector3(0, 1, 0), 0.35);
  const allMarks = [...kkMarks, ...parochetMarks, ...innerKarnot.map((h) => h.mark), hzTopMark];
  // The Parochet sways: each mark is put on the cloth itself, where a ray from the east meets it, and moves with it
  let marksOnCloth = false;
  const parochetMarksOnCloth = () => {
    const cloth = find('item:parochet');
    if (marksOnCloth || !cloth) return;
    marksOnCloth = true;
    cloth.updateWorldMatrix(true, true);
    const ray = new Raycaster();
    for (const [i, m] of parochetMarks.entries()) {
      ray.set(new Vector3(parochetAt.x + 3, m.position.y, m.position.z), new Vector3(-1, 0, 0));
      const hit = ray.intersectObject(cloth, true)[0];
      if (!hit) continue;
      onParochet[i].copy(hit.point);
      const at = hit.object.worldToLocal(hit.point.clone());
      const east = hit.object.worldToLocal(hit.point.clone().add(new Vector3(1, 0, 0))).z > at.z ? 1 : -1;
      (hit.object.userData.cloth as Cloth | undefined)?.stain(m, at, east, PAROCHET_MARK);
    }
  };

  // ---------- you, seen from outside ----------
  type Garb = KgGarb;
  /** A stand-in for you, the Kohen Gadol, for the short scenes shot from outside (see kohen-gadol.ts). */
  const kohenGadol = (garb: Garb, x: number, y: number, z: number, yawDeg: number): Person => kohenGadolFigure(life, garb, x, y, z, yawDeg);

  /** A slow turn around `at`, `r` amot out and `h` up, from angle a0 to a1 (radians) over `s` seconds. */
  const orbit = (at: Vector3, r: number, h: number, a0: number, a1: number, s: number): Shot => (t, cam) => {
    const k = Math.min(1, t / s);
    const a = a0 + (a1 - a0) * (k * k * (3 - 2 * k));
    cam.position.set(at.x + Math.cos(a) * r, at.y + h, at.z + Math.sin(a) * r);
    cam.lookAt(at);
  };
  /** Where you stand now (the camera's foot), and which way you face (Person degrees). */
  const yourPlace = (y: number): { x: number; z: number; y: number; yaw: number } => {
    const d = life.gaze;
    return { x: life.eye.x, z: life.eye.z, y, yaw: (Math.atan2(-d.z, d.x) * 180) / Math.PI };
  };

  // ---------- helpers ----------
  /** Fade to dark and back, saying what happened while it was dark. */
  const veil = async (c: Ctx, text: Label, ms = 3000, icon = '') => {
    const v = document.createElement('div');
    v.style.cssText = 'position:fixed;inset:0;background:#05060c;opacity:0;transition:opacity 1.2s;z-index:15;pointer-events:none;display:flex;align-items:center;justify-content:center;color:#e9d9b0;font-size:22px;';
    v.textContent = icon;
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
  /**
   * A short scene from outside: you, in the garments you take off, then (in the dark, while you
   * immerse and dress) in the ones you put on; then back to your own eyes.
   */
  const changeGarments = async (c: Ctx, from: Garb, to: Garb, text: Label, icon = '💧') => {
    const y = life.eye.y - EYE_HEIGHT;
    const me = yourPlace(y);
    let fig = kohenGadol(from, me.x, y, me.z, me.yaw);
    c.onEnd(() => {
      fig.remove();
      cinema.stop();
    });
    const at = new Vector3(me.x, y + 2, me.z);
    const a0 = (-me.yaw * Math.PI) / 180; // straight in front of you
    void cinema.play(orbit(at, 5.4, 0.5, a0 + 1.0, a0 + 0.35, 3), Infinity);
    await c.sleep(2800);
    const dark = veil(c, text, 1600, icon);
    dark.catch(() => undefined); // skipped while dark: the step's own await reports it
    await c.sleep(1300);
    fig.remove();
    fig = kohenGadol(to, me.x, y, me.z, me.yaw);
    c.wear(to);
    cinema.cut(orbit(at, 5.4, 0.5, a0 - 0.5, a0 + 0.4, 4.2), Infinity);
    await dark;
    await c.sleep(3400);
    fig.remove();
    cinema.stop();
  };

  /** Kneel by an animal and slaughter it; it stays lying there (shechita.ts). */
  const slaughter = async (c: Ctx, b: Beast, at: { x: number; z: number }, yaw: number, hint: Label, standYaw = 90) => {
    if (!b.root.visible) b.place(at.x, at.z, yaw);
    const where = S(b.root.position.x + 2.4, b.root.position.z, standYaw, y0);
    await c.press(b.root, L('שחיטה', 'Shechita'), hint, { where, range: 7, hit: [2.4, 2.4, 2.4] });
    // its head, turned for the semichah, comes back in line with its body
    const from = (b.turned * 180) / Math.PI;
    for (let i = 1; from && i <= 12; i++) {
      b.turnHead(from * (1 - i / 12));
      await c.sleep(35);
    }
    await k.shechita.act(c, { animal: b.root, floor: b.root.position.y });
  };
  /** It lies slaughtered at (x, z), if it doesn't already (a step skipped, or picked up again). */
  const lying = (b: Beast, x: number, z: number, yaw: number) => {
    if (b.root.visible && Math.abs(b.root.rotation.x) > 1) return;
    b.place(x, z, yaw);
    layOnSide(b.root, b.root.position.y);
  };

  /**
   * Semichah with both hands and a vidui, word for word (Rambam 4:1–2). `words` are parted at the Name: when the
   * people first hear it they fall on their faces and answer, once, so slowly that they end as he comes to
   * "titharu"; then they get up (Rambam 2:6–7). He goes on without waiting for them: `named` is when, in
   * the recording of the first part, he has said the Name, and `till` how long after it he comes to "titharu" (s, by
   * the language).
   */
  const vidui = async (c: Ctx, b: Beast, standAt: Spot, hint: Label, words: Label[], named: Label, till: Label, garbNow: Garb = 'white') => {
    await c.press(b.root, L('סמיכה ווידוי', 'Semichah and vidui'), hint, { where: standAt, range: 6, hit: [2.4, 2.4, 2.4], look: b.headAt() });
    // semichah, seen from outside: both hands pressed on its head, and the vidui (Rambam 3:13; 4:1)
    // he stands to the east of its head, facing west, wherever you pressed from (semichah.ts)
    const kind = b === par ? 'par' : 'seir';
    const head = crownOf(b.root);
    const at = semichahStand(head, kind);
    const y = b.root.position.y;
    const fig = kohenGadol(garbNow, at.x, y, at.z, WEST);
    leanOn(fig, head, kind);
    const off = () => {
      fig.remove();
      cinema.stop();
    };
    c.onEnd(off);
    const mid = new Vector3((at.x + head.x) / 2, y + 1.9, head.z);
    // from the south-west: his face over its head, and his hands on it
    // (closer for the goat: the people by the gate stand near it)
    const ahead = kind === 'par' ? Math.atan2(0.8, -0.7) : Math.atan2(0.45, -0.9);
    void cinema.play(orbit(mid, kind === 'par' ? 4.8 : 3.8, 0.3, ahead + 0.25, ahead - 0.2, 6), Infinity);
    c.chime(0.15, 'place');
    const [first, ...rest] = words;
    const titharu = rest.pop()!;
    let rise: (() => void) | null = null;
    let heard: (() => number | null) | null = null;
    const answered = () => {
      if (rise) return;
      rise = fall(c);
      heard = all.draw(Number(till[lang()]));
      c.say(L(`🙇 ${BARUCH_SHEM.he}`, `🙇 ${BARUCH_SHEM.en}`), 'done');
    };
    await c.talk({ ...you(first), prompt: true, during: { at: named, run: answered } });
    answered(); // (the line was closed before he said the Name)
    for (const part of rest) await c.talk({ ...you(part), prompt: true });
    // (they are over by now, unless he was hurried on)
    const over = () => !heard || heard() === null;
    while (!over()) await c.sleep(50);
    await c.talk({ ...you(titharu), prompt: true });
    rise!();
    await c.sleep(2600); // they are seen getting up
    off();
  };

  /** The golden kiton: a Kohen pours over your hands and feet (Rambam 2:5). */
  const kiddush = async (c: Ctx, kohen: Person, where: Spot, before: boolean) => {
    await c.press(kohen.root, L('קידוש ידיים ורגליים', 'Wash hands and feet'), before
      ? L('קודם קידוש ידיים ורגליים מקיתון של זהב. גשו אל הכהן עם הקיתון ולחצו E', 'First wash your hands and feet from a golden kiton. Go to the Kohen with the kiton and press E')
      : L('ועוד קידוש ידיים ורגליים מהקיתון, לפני העבודה. לחצו E', 'And another washing of hands and feet from the kiton, before the avodah. Press E'), { where, range: 6, hit: [1.6, 3.4, 1.6] });
    c.chime(0.25, 'pour');
    await c.sleep(700);
  };

  /** A Kohen with the golden kiton, waiting by `at`. */
  const withKiton = (c: Ctx, at: Spot, dx: number, seed: number): Person => {
    const kohen = person('kohen', at.x + dx, at.z + 2.4, -90, seed, false, 'kohen-young');
    kohen.faceTowards(at.x, at.z);
    kohen.holdUp();
    const kiton = kuzModel(false);
    kiton.scale.setScalar(1.3);
    life.scene.add(kiton);
    kohen.held = kiton;
    c.onEnd(() => kohen.remove());
    return kohen;
  };

  /** Immerse and change garments: on the roof of Beit HaParvah, or (the first time) in Beit HaMoked. */
  const tevilah = (n: number, from: 'chol' | 'gold' | 'white', to: 'gold' | 'white'): ((c: Ctx) => Promise<void>) => async (c) => {
    const first = from === 'chol';
    const at = first ? mikveh : roof;
    // the Kohen with the kiton is waiting there already
    const kohen = withKiton(c, at, first ? -0.4 : 1.2, 300 + n);
    if (first) {
      await c.go(at, L('לכו אל המקווה שבפינה הצפונית-מערבית של בית המוקד. הטבילה הראשונה אפשר גם מחוץ לעזרה', 'Go to the mikveh in the north-west corner of Beit HaMoked. The first immersion may also be outside the Azara'), 3.5);
    } else {
      await c.go(at, L('עלו במדרגות שבלשכת המדיחין, בדרום העזרה, אל גג בית הפרוה. שם הבריכה של הכהן הגדול', 'Climb the stair in Lishkat HaMedichin, on the south side of the Azara, to the roof of Beit HaParvah. The Kohen Gadol\'s pool is there'), 3.5);
    }
    if (!first) await kiddush(c, kohen, at, true);
    // the sheet is spread between him and the people (Yoma 3:4)
    // under Beit HaMoked: toward the stair, the only way in. On the roof: behind you, toward the people in
    // the Azara and Ezrat Yisrael, to the east and a little north (as far as the parapet's corner lets it turn)
    if (first) putSadin(at.x - 1.3, at.z, 0, at.y);
    else putSadin(pv.x + 5.5, pv.z - 1.6, 20, at.y);
    c.onEnd(hideSadin);
    c.say(L('🧺 פרסו סדין של בוץ ביניכם לבין העם', '🧺 A linen sheet is spread between you and the people'), 'note');
    const pool = first ? c.spot(at.x + 3, at.y - 2, at.z, [4, 3, 4]) : c.spot(poolAt.x, poolAt.y, poolAt.z, [6, 1.6, 6]);
    await c.press(pool, L('לפשוט ולטבול', 'Undress and immerse'), L(`טבילה ${n} מתוך 5: לחצו E כדי לפשוט את ${from === 'gold' ? 'בגדי הזהב' : from === 'white' ? 'בגדי הלבן' : 'בגדי החול'} ולטבול`, `Immersion ${n} of 5: press E to take off the ${from === 'gold' ? 'golden' : from === 'white' ? 'white' : 'ordinary'} clothes and immerse`), { where: at, range: 8, look: first ? undefined : poolAt });
    c.chime(0.25, 'splash');
    await changeGarments(c, from, to, to === 'gold'
      ? L('💧 טבלתם, עליתם והסתפגתם, ולבשתם את שמונת בגדי הזהב', '💧 You immerse, come up and dry yourself, and put on the eight golden garments')
      : L('💧 טבלתם, עליתם והסתפגתם, ולבשתם את ארבעת בגדי הלבן', '💧 You immerse, come up and dry yourself, and put on the four white garments'));
    hideSadin();
    await kiddush(c, kohen, at, false);
    c.say(to === 'gold'
      ? L(`👑 טבילה ${n} מתוך 5. אתם בבגדי זהב`, `👑 Immersion ${n} of 5. You are in the golden garments`)
      : L(`🤍 טבילה ${n} מתוך 5. אתם בבגדי לבן`, `🤍 Immersion ${n} of 5. You are in the white garments`), 'done');
    await c.sleep(1200);
  };

  /** Into the Kodesh HaKodashim between the two Parochot (engine/passage.ts walks you in). */
  const goIn = async (c: Ctx, hint: Label) => {
    k.allowKodesh(true);
    c.onEnd(() => k.allowKodesh(false));
    await c.go(intoKodesh, hint, 3);
  };
  const IN = L('היכנסו להיכל, עמדו מול הפרוכת ולחצו E: תיכנסו בין שתי הפרוכות, מן הדרום אל הצפון, אל קודש הקודשים', 'Go into the Heichal, face the Parochet and press E: you walk in between the two Parochot, from the south to the north, into the Kodesh HaKodashim');
  /** And out again, walking backwards, face to the Kodesh (Rambam 4:1). */
  const goOut = async (c: Ctx) => {
    // from where he stands before the Even HaShetiya: he doesn't turn to the Parochet and walk up to it first
    const s = c.spot(evenTop.x, Lo.heichalFloor, Lo.C, [3, 5, 7]);
    const inside = () => life.eye.x < Lo.kkEast;
    const out = c.press(s, L('לצאת אחורנית אל ההיכל', 'Go out backwards to the Heichal'), L('צאו אחורנית, לאט לאט, פניכם אל הקודש. לחצו E', 'Go out backwards, little by little, facing the Kodesh. Press E'), { where: kkSpot, range: 14, look: evenTop.clone().setY(Lo.heichalFloor + 2.5), enabled: inside }).then(() => life.leaveKodesh());
    await Promise.race([out, c.until(() => !inside())]); // (or by the Parochet itself)
    await c.until(() => Math.hypot(life.eye.x - beforeParochet.x, life.eye.z - beforeParochet.z) < 4);
    // he came out, and doesn't go in again until the avodah asks for it
    k.allowKodesh(false);
  };

  /** Sprinkle `n` times, counting as the Mishnah does: "one; one and one; one and two…" (Yoma 5:3). */
  const COUNT = [
    L('"אחת"', '"One"'),
    L('"אחת ואחת"', '"One and one"'),
    L('"אחת ושתיים"', '"One and two"'),
    L('"אחת ושלוש"', '"One and three"'),
    L('"אחת וארבע"', '"One and four"'),
    L('"אחת וחמש"', '"One and five"'),
    L('"אחת ושש"', '"One and six"'),
    L('"אחת ושבע"', '"One and seven"'),
  ];
  /** Move over `ms`, calling `fn` with 0..1 (eased). */
  const anim = async (c: Ctx, ms: number, fn: (t: number) => void) => {
    const t0 = performance.now();
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / ms);
      fn(t * t * (3 - 2 * t));
      if (t >= 1) return;
      await c.sleep(16);
    }
  };
  /**
   * Sprinkle `n` times with the right index finger (Rambam Ma'aseh HaKorbanot 5:7, 9), the mizrak
   * in the left hand. Before each one the finger is dipped in the blood; then a flick "like one who
   * whips" (Yoma 5:3): the first upward, the rest downward. Counted as the Mishnah does.
   */
  const sprinkle = async (c: Ctx, from: Object3D, to: (i: number) => Vector3, marks: Mark[], n = 8, counted = true) => {
    const parent = from.parent;
    const keep = from.position.clone();
    from.position.set(-0.3, -0.62, -1.05);
    const hand = ownHand(1, 'point');
    hand.rotation.order = 'YXZ';
    const rest = new Vector3(0.2, -0.36, -0.6);
    const dip = from.position.clone().add(new Vector3(0.06, 0.26, 0.32));
    hand.position.copy(rest);
    hand.rotation.set(0, 0.2, -0.15);
    parent?.add(hand);
    // the tip of the index finger
    const tip = new Object3D();
    tip.position.set(-0.058, 0, -0.33);
    hand.add(tip);
    const done = () => {
      hand.removeFromParent();
      from.position.copy(keep);
    };
    c.onEnd(done);
    for (let i = 0; i < n; i++) {
      // dip the finger in the blood
      await anim(c, 220, (t) => {
        hand.position.lerpVectors(rest, dip, t);
        hand.rotation.x = -0.25 * t;
      });
      c.chime(0.06, 'blood');
      await c.sleep(120);
      const up = i === 0;
      await anim(c, 200, (t) => {
        hand.position.lerpVectors(dip, rest, t);
        hand.rotation.x = -0.25 + (up ? -0.5 : 0.85) * t; // wind up: down for the upward flick, up for the downward ones
        hand.position.y += (up ? -0.12 : 0.14) * t;
      });
      // he counts aloud with each one
      const count = counted ? c.talk({ ...you(COUNT[i]), prompt: true }) : null;
      // the flick: the first with the hand going up, the others with it going down
      c.feel('flick');
      const flick = anim(c, up ? 230 : 170, (t) => {
        hand.rotation.x = up ? -0.75 + 1.5 * t : 0.6 - 1.3 * t;
        hand.position.y = rest.y + (up ? -0.12 + 0.3 * t : 0.14 - 0.26 * t);
      });
      const at = tip.getWorldPosition(new Vector3());
      const land = () => {
        marks[i % marks.length]?.show(60);
        c.chime(0.1, 'blood');
      };
      await Promise.all([flick, liquid(life, at, to(i), { color: BLOOD, ms: 220, arc: up ? 0.7 : 0.12, width: 0.012, drops: 4, splash: 4, onLand: land }), count]);
      await anim(c, 200, (t) => {
        hand.rotation.x = (up ? 0.75 : -0.7) * (1 - t);
        hand.position.y = rest.y + (up ? 0.18 : -0.12) * (1 - t);
      });
      await c.sleep(150);
    }
    done();
  };

  // ---------- the steps ----------
  /** One of the everyday steps, done by the Kohen Gadol on this day (and its own words on the card). */
  const as = (id: string, base: string, title: Label, about: Label, source: Label, before?: (c: Ctx) => Promise<void>): StepDef => {
    const b = step(base);
    return {
      ...b,
      id,
      title,
      about,
      source,
      garments: GOLD, garb: 'gold',
      tools: b.tools?.filter((t) => t !== 'chatzotzrah'), // two other Kohanim blow (Tamid 7:3)
      serve: async (c) => {
        await before?.(c);
        await b.serve!(c);
      },
    };
  };

  /** Others flay the Tamid and bring its parts to the kevesh; if they are still at it, you wait for them there and see. */
  const partsBrought = async (c: Ctx) => {
    if (k.flayers.busy) {
      c.sub({ hint: L('הכהנים מפשיטים את התמיד ומנתחים אותו, ונושאים את האיברים אל הכבש. חכו להם ליד הכבש', 'The Kohanim flay the Tamid and cut it up, and carry its parts to the kevesh. Wait for them by the kevesh'), where: P.keveshParts });
      await c.until(() => !k.flayers.busy);
    }
    step('evarim').result?.();
  };
  const theyCarry = (c: Ctx) => {
    k.partsToKevesh(true);
    c.onEnd(() => k.partsToKevesh(false));
  };

  const steps: StepDef[] = [
    W({
      id: 'yk-erev',
      title: L('ערב יום הכיפורים: השבועה', 'Erev Yom Kippur: the oath'),
      about: L(
        'שבעה ימים לפני יום הכיפורים הכהן הגדול גר בלשכה שלו בעזרה, וזקני בית הדין קוראים לפניו את סדר העבודה. בערב יום הכיפורים זקני הכהונה מעלים אותו לעליית בית אבטינס ומשביעים אותו שלא ישנה דבר ממה שלימדו אותו.',
        'For seven days before Yom Kippur the Kohen Gadol lives in his chamber in the Azara, and the elders of the Beit Din read the order of the avodah before him. On the eve of Yom Kippur the elders of the Kehunah take him up to the upper room of Beit Avtinas and make him swear not to change anything they taught him.',
      ),
      source: L('יומא א, א–ה; רמב"ם עבודת יום הכיפורים א, ג–ז', 'Yoma 1:1–5; Rambam Avodat Yom HaKippurim 1:3–7'),
      garments: CHOL, garb: 'chol',
      serve: async (c) => {
        k.resetMorning();
        const elders = waitingAt(oathSpot, 3, 3, 'kohen', 410, 'kohen-elder');
        c.onEnd(() => elders.forEach((e) => e.remove()));
        await c.go(oathSpot, L('אתם הכהן הגדול. זקני הכהונה מחכים לכם בבית אבטינס, בדרום העזרה, שם מכינים את הקטורת', 'You are the Kohen Gadol. The elders of the Kehunah wait for you in Beit Avtinas, on the south side of the Azara, where the ketoret is made'), 4);
        await c.talk([
          elder(L('"אישי כהן גדול! אנו שלוחי בית דין, ואתה שלוחנו ושליח בית דין."', '"My master, Kohen Gadol! We are the messengers of the Beit Din, and you are our messenger and the messenger of the Beit Din."'), elders[1]),
          elder(L('"משביעין אנו עליך במי ששיכן שמו בבית הזה, שלא תשנה דבר מכל מה שאמרנו לך."', '"We make you swear by the One who made His Name dwell in this House, that you will not change anything of all that we told you."'), elders[1]),
        ]);
        await c.ask(you(L('(מה תענו?)', '(What do you answer?)')), [{ id: 'swear', label: L('"אני נשבע"', '"I swear"') }]);
        c.say(L('😢 פירשתם הצידה ובכיתם, וגם הזקנים פירשו ובכו: הם בכו על שחשדו בכם, ואתם על שחשדו בכם', '😢 You turn aside and weep, and the elders turn aside and weep: they, for having suspected you; you, for being suspected'), 'done');
        await c.sleep(2600);
      },
      result: () => k.resetMorning(),
    }),
    W({
      id: 'yk-night',
      title: L('הלילה: לא ישנים', 'The night: no sleep'),
      about: L(
        'כל הלילה הכהן הגדול לא ישן, כדי שלא יקרה לו דבר שיפסול אותו. אם הוא חכם הוא דורש, ואם לא, תלמידי חכמים דורשים לפניו. כשהוא מתחיל להירדם, פרחי כהונה מקישים באצבע צרדה ואומרים לו: "אישי כהן גדול, עמוד והפג אחת על הרצפה". בחצות מפיסים לתרומת הדשן, ועל המזבח עורכים היום ארבע מערכות.',
        'All night the Kohen Gadol stays awake, so that nothing happens that would make him unfit. If he is a scholar he expounds, and if not, scholars expound before him. When he starts to doze, young Kohanim snap their middle finger and say: "My master, Kohen Gadol, stand up and cool off once on the floor." At midnight the lots are cast for clearing the ashes, and today four fires are arranged on the Mizbeach.',
      ),
      source: L('יומא א, ו–ח; ב, ב; רמב"ם עבודת יום הכיפורים א, ז–ח; ב, ה', 'Yoma 1:6–8; 2:2; Rambam Avodat Yom HaKippurim 1:7–8; 2:5'),
      garments: CHOL, garb: 'chol',
      serve: async (c) => {
        const young = waitingAt(eitzSpot, 2, 2.6, 'kohen', 430);
        c.onEnd(() => young.forEach((p) => p.remove()));
        await c.go(eitzSpot, L('הלילה יורד. חזרו ללשכת הכהן הגדול, לשכת העץ שבצפון העזרה', 'Night falls. Go back to the Kohen Gadol\'s chamber, Lishkat HaEitz, on the north side of the Azara'), 4);
        await c.talk([
          { who: L('תלמיד חכם', 'A scholar'), by: young[1], icon: '📖', text: L('"נקרא לפניך בספר דניאל, באיוב ובעזרא, כדי שלא תירדם…"', '"We will read before you from Daniel, Iyov and Ezra, so you don\'t fall asleep…"') },
        ]);
        await c.sleep(1200);
        young[0].raiseHand(true);
        c.chime(0.3, 'crunch', false);
        await c.talk({ who: L('פרחי כהונה', 'Young Kohanim'), by: young[0], icon: '🫰', text: L('*טק!* "אישי כהן גדול, עמוד והפג אחת על הרצפה!"', '*Snap!* "My master, Kohen Gadol, stand up and cool off once on the floor!"') });
        young[0].raiseHand(false);
        const floor = c.spot(eitzSpot.x - 1.5, eitzSpot.y, eitzSpot.z, [3, 0.4, 3]);
        await c.press(floor, L('לעמוד על הרצפה הקרה', 'Stand on the cold floor'), L('קומו ועמדו יחפים על רצפת השיש הקרה, כדי להתעורר. לחצו E', 'Get up and stand barefoot on the cold marble floor, to wake up. Press E'), { where: eitzSpot, range: 7 });
        c.chime(0.2, 'step');
        await veil(c, L('🌙 הלילה עובר בלימוד. בחצות הממונה מפיס, כהן תורם את הדשן, ועל המזבח עורכים היום ארבע מערכות, להדר את המזבח', '🌙 The night passes in learning. At midnight the memuneh casts lots, a Kohen clears the ashes, and today four fires are arranged on the Mizbeach, to honour it'), 4200, '🌙');
        c.say(L('🌅 "האיר פני כל המזרח!" הכהנים הביאו את הטלה לתמיד, ושער ההיכל נפתח. הגיע זמנכם', '🌅 "The whole east is lit!" The Kohanim brought the lamb for the Tamid, and the gate of the Heichal is open. Your time has come'), 'done');
        await c.sleep(2400);
      },
      // the morning service up to the shechita, done by the other Kohanim (Rambam 4:1)
      result: () => {
        for (const id of ['payis1', 'kiyor', 'deshen', 'maarachah', 'payis2', 'barkai', 'lamb', 'gates']) step(id).result?.();
        k.openHeichal();
      },
    }),
    W({
      id: 'yk-t1',
      title: L('טבילה ראשונה ובגדי זהב', 'The first immersion and the golden garments'),
      about: L(
        'כשמגיע זמן שחיטת התמיד פורסים סדין של בוץ בין הכהן הגדול לבין העם. למה של בוץ? כדי שיזכור שעבודת היום בבגדי בוץ. הוא פושט את בגדי החול, טובל, לובש בגדי זהב ומקדש ידיו ורגליו. היום הוא מקדש מקיתון של זהב, לכבודו, ולא מהכיור.',
        'When it is time to slaughter the Tamid, a linen sheet is spread between the Kohen Gadol and the people. Why linen? So he remembers that the avodah of the day is in linen. He takes off his ordinary clothes, immerses, puts on the golden garments and washes his hands and feet. Today he washes from a golden kiton, in his honour, and not from the Kiyor.',
      ),
      source: L('רמב"ם עבודת יום הכיפורים ב, ב–ה; ד, א; יומא ג, ד', 'Rambam Avodat Yom HaKippurim 2:2–5; 4:1; Yoma 3:4'),
      garments: CHOL, garb: 'chol',
      serve: tevilah(1, 'chol', 'gold'),
    }),
    as(
      'yk-shechita',
      'shechita',
      L('שחיטת התמיד של שחר', 'Slaughtering the morning Tamid'),
      L(
        'היום הכהן הגדול עושה בעצמו את כל העבודות. הוא חותך את רוב שני הסימנים של התמיד, וכהן אחר גומר את השחיטה. הוא מקבל את הדם וזורק אותו על המזבח, כמו בכל יום.',
        'Today the Kohen Gadol does every avodah himself. He cuts most of the two signs of the Tamid, and another Kohen finishes the shechita. He catches the blood and throws it on the Mizbeach, as on every day.',
      ),
      L('רמב"ם עבודת יום הכיפורים ד, א; יומא ג, ד', 'Rambam Avodat Yom HaKippurim 4:1; Yoma 3:4'),
      async (c) => (theyCarry(c), c.say(L('👑 היום הכהן הגדול עושה הכול בעצמו. אתם שוחטים רוב שניים, וכהן אחר גומר', '👑 Today the Kohen Gadol does it all himself. You cut most of the two signs, and another Kohen finishes'), 'note')),
    ),
    // the daily order (Tamid 3:9, 6:1; Yoma 33a, Abaye): five lamps before the ketoret, two after
    as(
      'yk-neirot',
      'neirot5',
      L('מזבח הזהב והטבת חמישה נרות', 'The golden Mizbeach and five lamps'),
      L(
        'אחרי זריקת הדם הכהן הגדול נכנס להיכל, מנקה את מזבח הזהב ומטיב חמישה נרות במנורה, ככל סדר התמיד של כל יום. את השמן ממלאים בכוז בלשכת בית שמניה.',
        'After the blood the Kohen Gadol goes into the Heichal, clears the golden Mizbeach and tends five lamps of the Menorah, just like the order of every day. The kuz is filled with oil in Lishkat Beit HaShemaniyah.',
      ),
      L('רמב"ם עבודת יום הכיפורים ד, א; יומא ג, ד; תמיד ג, ט', 'Rambam Avodat Yom HaKippurim 4:1; Yoma 3:4; Tamid 3:9'),
    ),
    as(
      'yk-ketoret1',
      'ketoret',
      L('קטורת של שחר', 'The morning ketoret'),
      L(
        'אחרי חמשת הנרות הכהן הגדול מקטיר את קטורת השחר על מזבח הזהב, כמו בכל יום: גחלים במחתה מהמערכה השנייה, והקטורת מבית אבטינס.',
        'After the five lamps the Kohen Gadol offers the morning ketoret on the golden Mizbeach, as on every day: coals in the machta from the second ma\'arachah, and the ketoret from Beit Avtinas.',
      ),
      L('רמב"ם עבודת יום הכיפורים ד, א; יומא ג, ד', 'Rambam Avodat Yom HaKippurim 4:1; Yoma 3:4'),
    ),
    as(
      'yk-neirot2',
      'neirot2',
      L('הטבת שני הנרות', 'The last two lamps'),
      L('אחרי הקטורת הכהן הגדול חוזר אל המנורה ומטיב את שני הנרות האחרונים.', 'After the ketoret the Kohen Gadol goes back to the Menorah and tends the last two lamps.'),
      L('רמב"ם עבודת יום הכיפורים ד, א; תמיד ו, א', 'Rambam Avodat Yom HaKippurim 4:1; Tamid 6:1'),
    ),
    as(
      'yk-haktarah',
      'haktarah',
      L('הקטרת האיברים, החביתין והנסכים', 'The parts, the chavitin and the wine'),
      L(
        'הכהן הגדול מקטיר את איברי התמיד ואת החביתין ומנסך את היין, ככל סדר התמיד של כל יום. הכהנים כבר הביאו את האיברים אל הכבש.',
        'The Kohen Gadol puts the parts of the Tamid and the chavitin on the fire and pours the wine, just like the order of every day. The Kohanim have already brought the parts to the kevesh.',
      ),
      L('רמב"ם עבודת יום הכיפורים ד, א', 'Rambam Avodat Yom HaKippurim 4:1'),
      partsBrought,
    ),
    W({
      id: 'yk-musaf1',
      title: L('פר המוסף ושבעת הכבשים', 'The Musaf\'s par and seven lambs'),
      about: L(
        'אחרי התמיד הכהן הגדול מקריב את מוסף היום: פר אחד ושבעה כבשים, כולם עולות. את הדם זורקים "שתיים שהן ארבע", ואת הכול מעלים על האש. (פר זה אינו הפר שלו, שעליו יתוודה אחר כך.)',
        'After the Tamid the Kohen Gadol offers the Musaf of the day: one par and seven lambs, all olot. The blood is thrown "two that are four", and everything goes on the fire. (This is not his own par, on which he will confess later.)',
      ),
      source: L('במדבר כט, ח; רמב"ם עבודת יום הכיפורים ד, א', 'Bamidbar 29:8; Rambam Avodat Yom HaKippurim 4:1'),
      garments: GOLD, garb: 'gold',
      serve: async (c) => {
        par.place(P.ring.x - 3.4, P.ring.z, 180);
        await slaughter(c, par, P.ring, 180, L('פר המוסף ממתין ליד הטבעות, בצפון. הביטו בו ולחצו E', 'The Musaf\'s par waits by the rings, in the north. Look at it and press E'));
        await twoThatAreFour(c);
        par.hide();
        await k.cutUp(c, undefined, { unseen: true });
        await onFire(c, bundleModel(3), { what: L('לקחת את איברי הפר', 'Pick up the par\'s parts'), at: P.partsTable }, L('להעלות את איברי הפר על האש', 'Put the par\'s parts on the fire'));
        c.say(L('🐑 וכך גם שבעת הכבשים: שחיטה, זריקה והקטרה. מוסף הבוקר הושלם', '🐑 And so with the seven lambs: shechita, blood and fire. The morning Musaf is done'), 'done');
        await c.sleep(2000);
      },
      result: () => par.hide(),
    }),
    W({
      id: 'yk-t2',
      title: L('טבילה שנייה: בגדי לבן', 'The second immersion: white garments'),
      about: L(
        'עכשיו מתחילה עבודת היום המיוחדת, ואותה עושים רק בבגדי לבן. הכהן הגדול מקדש ידיו ורגליו, פושט את בגדי הזהב, טובל על גג בית הפרוה, לובש ארבעה בגדי לבן ומקדש שוב.',
        'Now the special avodah of the day begins, and it is done only in white. The Kohen Gadol washes his hands and feet, takes off the golden garments, immerses on the roof of Beit HaParvah, puts on four white garments and washes again.',
      ),
      source: L('ויקרא טז, ד; רמב"ם עבודת יום הכיפורים ב, א–ג; יומא ג, ג', 'Vayikra 16:4; Rambam Avodat Yom HaKippurim 2:1–3; Yoma 3:3'),
      garments: GOLD, garb: 'gold',
      serve: tevilah(2, 'gold', 'white'),
    }),
    W({
      id: 'yk-vidui1',
      title: L('הווידוי הראשון על הפר', 'The first vidui on the par'),
      about: L(
        'הפר של הכהן הגדול עומד בין האולם למזבח, ראשו לדרום ופניו למערב. הכהן הגדול עומד ממזרח, פניו למערב, סומך את שתי ידיו על ראש הפר ומתוודה עליו ועל ביתו. כשהכהנים והעם שומעים את השם יוצא מפיו, הם כורעים, משתחווים ונופלים על פניהם, ואומרים "ברוך שם כבוד מלכותו לעולם ועד".',
        'The Kohen Gadol\'s par stands between the Ulam and the Mizbeach, its head to the south and its face to the west. The Kohen Gadol stands east of it, facing west, leans both hands on its head and confesses for himself and his household. When the Kohanim and the people hear the Name from his mouth, they kneel, bow and fall on their faces, and say "Blessed is the Name of His glorious kingdom forever and ever".',
      ),
      source: L('רמב"ם עבודת יום הכיפורים ד, א; ב, ו–ז; יומא ג, ח', 'Rambam Avodat Yom HaKippurim 4:1; 2:6–7; Yoma 3:8'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        placePar();
        await vidui(
          c,
          par,
          parSpot,
          L('לכו אל הפר שלכם, בין האולם למזבח. עמדו ממזרח לו, הביטו בראשו ולחצו E', 'Go to your par, between the Ulam and the Mizbeach. Stand east of it, look at its head and press E'),
          [
            L('"אָנָּא הַשֵּׁם, חָטָאתִי עָוִיתִי פָּשַׁעְתִּי לְפָנֶיךָ, אֲנִי וּבֵיתִי. אָנָּא הַשֵּׁם"', '"Please, Hashem, I have sinned, done wrong and rebelled before You, I and my household. Please, Hashem"'),
            L('"כַּפֶּר נָא לַחֲטָאִים וְלַעֲוֹנוֹת וְלַפְּשָׁעִים שֶׁחָטָאתִי וְשֶׁעָוִיתִי וְשֶׁפָּשַׁעְתִּי לְפָנֶיךָ, אֲנִי וּבֵיתִי, כַּכָּתוּב בְּתוֹרַת מֹשֶׁה עַבְדֶּךָ: כִּי בַיּוֹם הַזֶּה יְכַפֵּר עֲלֵיכֶם לְטַהֵר אֶתְכֶם. מִכֹּל חַטֹּאתֵיכֶם, לִפְנֵי הַשֵּׁם"', '"forgive the sins, wrongs and rebellions that I have done before You, I and my household, as it is written in the Torah of Moshe Your servant: For on this day He will atone for you, to purify you of all your sins; before Hashem"'),
            TITHARU_1,
          ],
          L('0.74', '1.45'),
          L('17.4', '20'),
        );
        c.say(L('🙇 כשהעם שומע את השם הוא נופל על פניו, וקם רק אחרי "תטהרו"', '🙇 When the people hear the Name they fall on their faces, and get up only after "You shall be pure"'), 'done');
        await c.sleep(1800);
      },
      result: () => placePar(),
    }),
    W({
      id: 'yk-goralot',
      title: L('הגורלות על שני השעירים', 'The lots on the two goats'),
      about: L(
        'הקלפי עומדת במזרח העזרה, בצפון המזבח, ובה שני גורלות של זהב: על אחד כתוב "לה׳" ועל השני "לעזאזל". שני השעירים עומדים לפני הכהן הגדול, הסגן מימינו וראש בית האב משמאלו. הוא טורף בקלפי, מעלה גורל בכל יד ומניח אותם על השעירים. על הגורל "לה׳" הוא אומר "לה׳ חטאת", ואחר כך קושר לשון של זהורית בראש השעיר המשתלח.',
        'The kalpi stands in the east of the Azara, north of the Mizbeach, with two golden lots: one says "for Hashem" and the other "for Azazel". The two goats stand before the Kohen Gadol, with the segan on his right and the head of the beit av on his left. He shakes the kalpi, takes one lot in each hand and puts them on the goats. On the lot "for Hashem" he says "a chatat for Hashem", and then ties a strip of red wool on the head of the goat to be sent away.',
      ),
      source: L('ויקרא טז, ז–י; יומא ג, ט; ד, א–ב; רמב"ם עבודת יום הכיפורים ג, א–ד', 'Vayikra 16:7–10; Yoma 3:9; 4:1–2; Rambam Avodat Yom HaKippurim 3:1–4'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        kalpi.visible = true;
        // the goats face west, before him; the segan on his right (north), the rosh beit av on his left (south)
        seirA.place(kalpiAt.x - 2.2, kalpiAt.z - 1.6, 180);
        seirB.place(kalpiAt.x - 2.2, kalpiAt.z + 1.6, 180);
        const segan = cast.segan!;
        const rosh = cast.rosh!;
        c.onEnd(cast.post(segan, { x: kalpiSpot.x - 0.8, z: kalpiSpot.z - 1.9 }, { x: kalpiAt.x - 2.2, z: kalpiSpot.z - 1.6 }));
        c.onEnd(cast.post(rosh, { x: kalpiSpot.x - 0.8, z: kalpiSpot.z + 1.9 }, { x: kalpiAt.x - 2.2, z: kalpiSpot.z + 1.6 }));
        await c.press(kalpi, L('לטרוף בקלפי ולהעלות את הגורלות', 'Shake the kalpi and draw the lots'), L('לכו אל הקלפי, במזרח העזרה מצפון למזבח. הסגן מימינכם וראש בית האב משמאלכם. לחצו E', 'Go to the kalpi, in the east of the Azara north of the Mizbeach. The segan is on your right and the head of the beit av on your left. Press E'), { where: kalpiSpot, range: 6, hit: [1.2, 1.6, 1.2] });
        c.chime(0.25, 'take');
        // which hand came up with "for Hashem" is chance
        const right = Math.random() < 0.5;
        if (right) {
          segan.raiseHand(true);
          await c.talk({ who: L('הסגן', 'The segan'), by: segan, icon: '🤚', text: L('"אישי כהן גדול, הגבה ימינך!" הגורל "לה׳" עלה בימין', '"My master, Kohen Gadol, raise your right hand!" The lot "for Hashem" came up in the right hand') });
          segan.raiseHand(false);
        } else {
          rosh.raiseHand(true);
          await c.talk({ who: L('ראש בית האב', 'The head of the beit av'), by: rosh, icon: '🤚', text: L('"אישי כהן גדול, הגבה שמאלך!" הגורל "לה׳" עלה בשמאל', '"My master, Kohen Gadol, raise your left hand!" The lot "for Hashem" came up in the left hand') });
          rosh.raiseHand(false);
        }
        // the right hand's lot goes on the goat on the right (north), the left hand's on the left
        const forHashem = right ? seirA : seirB;
        const forAzazel = right ? seirB : seirA;
        await c.press(forHashem.root, L('להניח את הגורל "לה׳"', 'Put down the lot "for Hashem"'), L('הניחו את הגורלות על השעירים: הביטו בשעיר שהגורל "לה׳" עליו ולחצו E', 'Put the lots on the goats: look at the goat of the lot "for Hashem" and press E'), { where: kalpiSpot, range: 7, hit: [1.6, 2, 1.6] });
        lotHashem.position.copy(forHashem.headAt()).add(new Vector3(-0.3, 0.1, 0));
        lotAzazel.position.copy(forAzazel.headAt()).add(new Vector3(-0.3, 0.1, 0));
        lotHashem.visible = lotAzazel.visible = true;
        c.chime(0.2, 'place');
        await c.talk({ ...you(L('"לַהַשֵּׁם חַטָּאת"', '"A chatat for Hashem"')), prompt: true });
        const rise = fall(c);
        await c.talk({ ...answer(BARUCH_SHEM), sound: all.cry });
        await c.sleep(1500);
        rise();
        await c.press(forAzazel.root, L('לקשור לשון של זהורית', 'Tie the strip of red wool'), L('קשרו לשון של זהורית בראש השעיר המשתלח: הביטו בו ולחצו E', 'Tie a strip of red wool on the head of the goat to be sent away: look at it and press E'), { where: kalpiSpot, range: 7, hit: [1.6, 2, 1.6] });
        forAzazel.ribbon.visible = true;
        lotHashem.visible = lotAzazel.visible = false;
        c.chime(0.2, 'take');
        c.say(L('🧶 השעיר המשתלח עומד מול השער שבו ייצא, והשני ליד מקום שחיטתו', '🧶 The goat to be sent away stands by the gate it will go out of, and the other by the place where it is slaughtered'), 'done');
        // to their places: one toward the gate, the other to the rings
        if (forAzazel !== seirB) {
          // keep seirB as "for Azazel" from here on (same look, so swap their places)
          const a = forAzazel.root.position.clone();
          seirA.place(seirB.root.position.x, seirB.root.position.z, 180);
          seirB.place(a.x, a.z, 180);
          seirA.ribbon.visible = false;
          seirB.ribbon.visible = true;
        }
        void seirB.walkTo(gateAt.x, gateAt.z);
        void seirA.walkTo(P.ring.x - 3.4, P.ring.z + 2);
        itiThere();
        await c.sleep(2200);
      },
      result: () => {
        itiThere();
        kalpi.visible = false;
        seirA.place(P.ring.x - 3.4, P.ring.z + 2, 180);
        seirB.place(gateAt.x, gateAt.z, 0);
        seirB.ribbon.visible = true;
      },
    }),
    W({
      id: 'yk-vidui2',
      title: L('הווידוי השני ושחיטת הפר', 'The second vidui and the par\'s shechita'),
      about: L(
        'הכהן הגדול חוזר אל הפר שלו, סומך שוב ומתוודה וידוי שני: עליו, על ביתו ועל כל הכהנים, "בני אהרן עם קדושיך". אחר כך הוא שוחט את הפר, מקבל את דמו במזרק, ונותן אותו לכהן שעומד על הרובד הרביעי שבעזרה, שורת האבנים הרביעית ממדרגות האולם, וממרס את הדם, שלא יקרוש.',
        'The Kohen Gadol goes back to his par, leans on it again and says a second vidui: for himself, his household and all the Kohanim, "the sons of Aharon, Your holy people". Then he slaughters the par, catches its blood in a mizrak and gives it to a Kohen standing on the fourth rovad in the Azara, the fourth row of stones from the Ulam\'s steps, who stirs it so it doesn\'t set.',
      ),
      source: L('רמב"ם עבודת יום הכיפורים ד, א; יומא ד, ב–ג', 'Rambam Avodat Yom HaKippurim 4:1; Yoma 4:2–3'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        // the Kohen who will stir the blood is waiting on the fourth rovad already
        const stirrer = stirring(false);
        placePar();
        await vidui(
          c,
          par,
          parSpot,
          L('חזרו אל הפר שלכם, בין האולם למזבח, לווידוי השני', 'Go back to your par, between the Ulam and the Mizbeach, for the second vidui'),
          [
            L('"אָנָּא הַשֵּׁם, חָטָאתִי עָוִיתִי פָּשַׁעְתִּי לְפָנֶיךָ, אֲנִי וּבֵיתִי וּבְנֵי אַהֲרֹן עַם קְדוֹשֶׁיךָ. אָנָּא הַשֵּׁם"', '"Please, Hashem, I have sinned, done wrong and rebelled before You, I and my household and the sons of Aharon, Your holy people. Please, Hashem"'),
            L('"כַּפֶּר נָא לַחֲטָאִים וְלַעֲוֹנוֹת וְלַפְּשָׁעִים… אֲנִי וּבֵיתִי וּבְנֵי אַהֲרֹן עַם קְדוֹשֶׁיךָ, כַּכָּתוּב בְּתוֹרַת מֹשֶׁה עַבְדֶּךָ: כִּי בַיּוֹם הַזֶּה יְכַפֵּר עֲלֵיכֶם לְטַהֵר אֶתְכֶם. מִכֹּל חַטֹּאתֵיכֶם, לִפְנֵי הַשֵּׁם"', '"forgive the sins, wrongs and rebellions… I and my household and the sons of Aharon, Your holy people, as it is written in the Torah of Moshe Your servant: For on this day He will atone for you, to purify you of all your sins; before Hashem"'),
            TITHARU_1,
          ],
          L('0.73', '1.45'),
          L('17.75', '24.8'),
        );
        await slaughter(c, par, parAt, -90, L('עכשיו שחטו את הפר: הביטו בו ולחצו E', 'Now slaughter the par: look at it and press E'));
        const mizrak = holdMizrak(c);
        const at = S(stirAt.x + 2.2, stirAt.z, 90, y0);
        await c.press(stirrer.root, L('לתת את הדם לכהן הממרס', 'Give the blood to the stirring Kohen'), L('תנו את המזרק לכהן שעומד על הרובד הרביעי, שורת האבנים הרביעית ממדרגות האולם', 'Give the mizrak to the Kohen standing on the fourth rovad, the fourth row of stones from the Ulam\'s steps'), { where: at, range: 6, hit: [1.6, 3.4, 1.6] });
        c.drop();
        mizrak.visible = true;
        stirring(true);
        c.chime(0.2, 'place');
        c.say(L('🥣 הכהן ממרס את הדם, שלא יקרוש עד שתחזרו', '🥣 The Kohen stirs the blood so it doesn\'t set until you come back'), 'done');
        await c.sleep(1800);
      },
      // it lies there until its eimurim are taken out, after the blood of both (Rambam 4:2)
      result: () => {
        lying(par, parAt.x, parAt.z, -90);
        stirring(true);
      },
    }),
    W({
      id: 'yk-ketoret2',
      title: L('הקטורת בקודש הקודשים', 'The ketoret in the Kodesh HaKodashim'),
      about: L(
        'הכהן הגדול עולה למזבח וחותה גחלים במחתה של זהב מן הצד המערבי, מהמערכה השנייה שהיא של הקטורת, ומניח אותה על הרובד הרביעי שבעזרה, שורת האבנים הרביעית ממדרגות האולם. מוציאים לו כף וכלי מלא קטורת דקה מן הדקה. הוא חופן מלוא חופניו ונותן בכף. המחתה בימינו והכף בשמאלו, הוא נכנס בין הפרוכות אל קודש הקודשים, מניח את המחתה על אבן השתיה, אוחז את שפת הכף בראשי אצבעותיו ומערה בגודליו את הקטורת חזרה לחופניו, צובר אותה על הגחלים בצד הפנימי של המחתה, הרחק מפניו, ומחכה עד שהבית מתמלא עשן. הוא יוצא אחורנית, ומתפלל בהיכל תפילה קצרה, כדי שהעם לא יבהל.',
        'The Kohen Gadol goes up to the Mizbeach and scoops coals into a golden machta from the west side, from the second ma\'arachah, the one for the ketoret, and puts it down on the fourth rovad in the Azara, the fourth row of stones from the Ulam\'s steps. They bring him a kaf and a vessel full of the finest ketoret. He takes two handfuls and puts them in the kaf. With the machta in his right hand and the kaf in his left he goes in between the Parochot to the Kodesh HaKodashim, puts the machta on the Even HaShetiya, holds the rim of the kaf by his fingertips and with his thumbs empties the ketoret back into his hands, heaps it on the coals on the inner side of the machta, far from his face, and waits until the house fills with smoke. He walks out backwards and says a short prayer in the Heichal, so the people won\'t be frightened.',
      ),
      source: L('ויקרא טז, יב–יג; יומא ד, ג; ה, א; מט ע"ב; רמב"ם עבודת יום הכיפורים ד, א', 'Vayikra 16:12–13; Yoma 4:3; 5:1; 49b; Rambam Avodat Yom HaKippurim 4:1'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        startSmoke(false);
        leftMachta.visible = leftKaf.visible = onCoals.visible = false;
        // a Kohen stands ready in Beit Avtinas by the golden jar of today's ketoret, with the kaf and a vessel full of it
        const inside = avtinasRoom();
        const av = inside ? { x: avtMid.x + inside.store.kippur.position.x - 1.35, z: avtMid.z + inside.store.kippur.position.z - 0.1 } : pt('beit-avtinas') ?? { x: avtC.x, z: avtC.z - 8 };
        inside?.store.kippur.level(0.12); // (all but a little of the three maneh is in his vessel)
        c.onEnd(() => inside?.store.kippur.level(1));
        const bringer = person('kohen', av.x, av.z, 90, 470);
        bringer.speed = 6;
        const ketoret = new KetoretBringer(life, bringer);
        c.onEnd(() => ketoret.end());
        c.onEnd(() => bringer.remove());
        // coals "from the side near the west" (Rambam 4:1; Yoma 45b), where the second ma'arachah
        // of the ketoret burns (Temidin uMusafin 2:8). Today's fourth ma'arachah is only to adorn the
        // Mizbeach (Rambam 2:5), not for this machta.
        const machta = goldMachta();
        machta.getObjectByName('coals')!.visible = false;
        c.carry(machta, { position: new Vector3(0.25, -0.5, -1.25), rotation: [0, -Math.PI / 2, 0] }); // held by the handle, the pan ahead
        const coals = c.spot(k.second.x, k.topY, k.second.z, [2, 2, 2]);
        await c.press(coals, L('לחתות גחלים במחתה של זהב', 'Scoop coals into the golden machta'), L('קחו את מחתת הזהב, עלו בכבש אל המערכה השנייה, בצד המערבי של המזבח, וחתו ממנה גחלים', 'With the golden machta, walk up the kevesh to the second ma\'arachah, on the west side of the Mizbeach, and scoop coals from it'), { where: k.secondSpot, range: 8, look: k.second.clone().setY(k.topY + 0.6) });
        machta.getObjectByName('coals')!.visible = true;
        c.chime(0.25, 'crunch');
        // he sets out while you come down, and waits south of the Kiyor; then he comes round it on the east
        const east = rovad.x + 8;
        const out = async () => {
          if (!inside) return;
          await bringer.walkTo(avtMid.x, avtMid.z - 6);
          await bringer.walkTo(avtMid.x, avtMid.z - 11);
        };
        const near = out().then(() => bringer.walkTo(east, Lo.C + 22));
        const s = c.spot(rovadX, rovad.y, rovad.z, [2, 1, 2]);
        await c.press(s, L('להניח את המחתה על הרובד', 'Put the machta down on the rovad'), L('רדו מהמזבח והניחו את המחתה על הרובד הרביעי שבעזרה, שורת האבנים הרביעית ממדרגות האולם', 'Go down from the Mizbeach and put the machta down on the fourth rovad in the Azara, the fourth row of stones from the Ulam\'s steps'), { where: rovad, range: 6 });
        c.drop();
        const onRovad = goldMachta();
        onRovad.position.set(rovadX, rovad.y + 0.08, rovad.z); // (on the paving that is seen, a little above the walking floor)
        onRovad.rotation.y = 0; // handle east, toward you
        props.add(onRovad);
        c.onEnd(() => onRovad.removeFromParent());
        c.chime(0.2, 'place');
        // and he brings it to you
        const meet = { x: rovad.x + 0.3, z: rovad.z + 2.1 };
        c.onEnd(cast.post(cast.rosh, { x: rovad.x + 3.4, z: rovad.z - 0.6 }, meet)); // (he makes room for him)
        let arrived = false;
        void near.then(() => bringer.walkTo(east, meet.z + 1)).then(() => bringer.walkTo(meet.x, meet.z)).then(() => {
          arrived = true;
          bringer.faceTowards(rovad.x, rovad.z);
        });
        if (!arrived) c.sub({ hint: L('כהן מביא לכם מבית אבטינס כף וכלי מלא קטורת דקה מן הדקה…', 'A Kohen brings you a kaf and a vessel full of the finest ketoret from Beit Avtinas…'), where: rovad });
        await c.until(() => arrived);
        await c.press(bringer.root, L('לחפון מלוא חופניים', 'Take two full handfuls'), L('חפנו מלוא חופניכם מהקטורת, לא מחוקות ולא גדושות, ותנו לתוך הכף. לחצו E', 'Take two full handfuls of ketoret, not flat and not heaped, and put them in the kaf. Press E'), { where: rovad, range: 6, hit: [1.6, 3.4, 1.6] });
        await ketoret.fill(c);
        ketoret.giveKaf();
        c.chime(0.2, 'take');
        // the machta in the right hand and the kaf in the left (Rambam 4:1)
        onRovad.removeFromParent();
        const both = new Group();
        const mR = goldMachta();
        mR.position.set(0.32, -0.55, -1.25);
        mR.rotation.y = -Math.PI / 2; // held by the handles, the pans ahead
        const kL = kafModel(-1);
        kL.position.set(-0.36, -0.5, -1.0);
        kL.rotation.y = -Math.PI / 2;
        (kL.getObjectByName('ketoret') as Mesh).material = groundSpice(0.8);
        both.add(mR, kL);
        c.carry(both, { position: new Vector3(0, 0, 0) });
        c.say(L('🔥 המחתה בימין, כי היא כבדה וחמה, והכף בשמאל', '🔥 The machta in your right hand, as it is heavy and hot, and the kaf in your left'), 'note');
        await goIn(c, IN);
        const onStone = c.spot(evenTop.x + 1.2, evenTop.y - 0.3, Lo.C, [3, 1.2, 3]);
        await c.press(onStone, L('להניח את המחתה על אבן השתיה', 'Put the machta on the Even HaShetiya'), L('אין כאן ארון בבית השני. הניחו את המחתה על אבן השתיה', 'There is no Aron in the Second Temple. Put the machta on the Even HaShetiya'), { where: kkSpot, range: 8, look: evenTop });
        mR.visible = false;
        leftMachta.visible = true;
        c.chime(0.2, 'place');
        await c.press(onStone, L('לצבור את הקטורת על הגחלים', 'Heap the ketoret on the coals'), L('אחזו את הכף בקצות האצבעות, ערו את הקטורת לחופניכם, וצברו אותה על הגחלים. זו העבודה הקשה שבמקדש! לחצו E', 'Hold the kaf by your fingertips, pour the ketoret back into your hands and heap it on the coals. This is the hardest avodah in the Mikdash! Press E'), { where: kkSpot, range: 8, look: evenTop });
        c.drop();
        await secondHafinah(life, c, leftMachta, onCoals, leftKaf, () => startSmoke(true));
        c.say(L('☁️ ממתינים עד שהבית מתמלא עשן…', '☁️ Waiting until the house fills with smoke…'), 'note');
        await c.sleep(4000);
        await goOut(c);
        await c.talk(you(L('"יהי רצון מלפניך ה׳ אלקינו, שאם תהיה שנה זו שחונה, תהיה גשומה. ולא יסור שבט מבית יהודה, ולא יהיו עמך בית ישראל צריכים לפרנסה, ואל תיכנס לפניך תפילת עוברי דרכים."', '"May it be Your will, Hashem our G-d, that if this year is hot, it be rainy; that the sceptre not depart from the house of Yehudah; that Your people Israel not need to seek their living; and that the prayer of travellers not come before You."'), L('"יהי רצון מלפניך השם אלוקינו, שאם תהיה שנה זו שחונה, תהיה גשומה. ולא יסור שבט מבית יהודה, ולא יהיו עמך בית ישראל צריכים לפרנסה, ואל תיכנס לפניך תפילת עוברי דרכים."', '"May it be Your will, Hashem our G-d, that if this year is hot, it be rainy; that the sceptre not depart from the house of Yehudah; that Your people Israel not need to seek their living; and that the prayer of travellers not come before You."')));
        c.say(L('🙏 תפילה קצרה, כדי שהעם לא ידאג שמא קרה לכם משהו בפנים', '🙏 A short prayer, so the people won\'t worry that something happened to you inside'), 'done');
        await c.sleep(1800);
      },
      result: () => {
        leftMachta.visible = leftKaf.visible = onCoals.visible = true;
        if (!smokeOn) startSmoke(true, true);
      },
    }),
    W({
      id: 'yk-dam-par',
      title: L('דם הפר בקודש הקודשים', 'The par\'s blood in the Kodesh HaKodashim'),
      about: L(
        'הכהן הגדול לוקח את דם הפר מהכהן שממרס אותו, נכנס שוב לקודש הקודשים, ומזה ממנו שמונה הזאות: אחת למעלה ושבע למטה, וסופר "אחת, אחת ואחת, אחת ושתיים…" כדי שלא יטעה. יוצא, ומניח את המזרק על כן הזהב הראשון שבהיכל.',
        'The Kohen Gadol takes the par\'s blood from the Kohen who stirs it, goes into the Kodesh HaKodashim again and sprinkles eight times: one upward and seven downward, counting "one, one and one, one and two…" so as not to make a mistake. He goes out and puts the mizrak on the first golden stand in the Heichal.',
      ),
      source: L('ויקרא טז, יד; רמב"ם עבודת יום הכיפורים ד, ב; יומא ה, ג', 'Vayikra 16:14; Rambam Avodat Yom HaKippurim 4:2; Yoma 5:3'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        for (const kn of kanim) kn.stand.visible = true;
        const stirrer = stirring(true);
        c.onEnd(noStirring);
        await c.press(stirrer.root, L('לקחת את דם הפר', 'Take the par\'s blood'), L('קחו את דם הפר מהכהן שממרס אותו, על הרובד הרביעי שבעזרה', 'Take the par\'s blood from the Kohen stirring it, on the fourth rovad in the Azara'), { where: S(stirAt.x + 2.2, stirAt.z, 90, y0), range: 6, hit: [1.6, 3.4, 1.6] });
        stirring(false);
        for (const side of [1, -1] as const) stirrer.put(side, null);
        const mizrak = holdMizrak(c);
        await goIn(c, IN);
        const s = c.spot(evenTop.x + 2.4, Lo.heichalFloor, Lo.C, [2, 3, 3]);
        await c.press(s, L('להזות שמונה הזאות', 'Sprinkle eight times'), L('עמדו מול אבן השתיה, במקום שבו עמד הארון, ולחצו E כדי להזות', 'Stand facing the Even HaShetiya, where the Aron stood, and press E to sprinkle'), { where: kkSpot, range: 8, look: evenTop });
        await sprinkle(c, mizrak, (i) => kkMarks[i].position.clone(), kkMarks.slice(0, 8));
        await goOut(c);
        const kan = kanim[0];
        const at = S(kan.stand.position.x + 1.8, kan.stand.position.z, 90, Lo.heichalFloor);
        await c.press(kan.stand, L('להניח על כן הזהב', 'Put it on the golden stand'), L('הניחו את המזרק על כן הזהב הראשון, בהיכל', 'Put the mizrak on the first golden stand, in the Heichal'), { where: at, range: 6, hit: [1.2, 2, 1.2] });
        c.drop();
        kan.mizrak.visible = true;
        c.chime(0.2, 'place');
        c.say(L('🩸 שמונה הזאות של דם הפר, בפנים', '🩸 Eight sprinklings of the par\'s blood, inside'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        noStirring();
        for (const kn of kanim) kn.stand.visible = true;
        kanim[0].mizrak.visible = true;
        kkMarks.slice(0, 8).forEach((m) => m.show(1));
      },
    }),
    W({
      id: 'yk-dam-sair',
      title: L('דם השעיר בקודש הקודשים', 'The goat\'s blood in the Kodesh HaKodashim'),
      about: L(
        'הכהן הגדול יוצא מן ההיכל, שוחט את השעיר שעלה עליו הגורל "לה׳", מקבל את דמו, נכנס בו לקודש הקודשים ומזה שמונה הזאות כמו בדם הפר. יוצא, ומניח אותו על כן הזהב השני.',
        'The Kohen Gadol goes out of the Heichal, slaughters the goat whose lot was "for Hashem", catches its blood, takes it into the Kodesh HaKodashim and sprinkles eight times as with the par\'s blood. He goes out and puts it on the second golden stand.',
      ),
      source: L('ויקרא טז, טו; רמב"ם עבודת יום הכיפורים ד, ב; יומא ה, ד', 'Vayikra 16:15; Rambam Avodat Yom HaKippurim 4:2; Yoma 5:4'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        await slaughter(c, seirA, { x: P.ring.x - 3.4, z: P.ring.z + 2 }, 180, L('צאו מן ההיכל אל השעיר "לה׳", ליד הטבעות בצפון. הביטו בו ולחצו E', 'Go out of the Heichal to the goat "for Hashem", by the rings in the north. Look at it and press E'));
        const mizrak = holdMizrak(c);
        await goIn(c, IN);
        const s = c.spot(evenTop.x + 2.4, Lo.heichalFloor, Lo.C, [2, 3, 3]);
        await c.press(s, L('להזות שמונה הזאות', 'Sprinkle eight times'), L('הזו מדם השעיר מול אבן השתיה, כמו בדם הפר', 'Sprinkle the goat\'s blood before the Even HaShetiya, as with the par\'s'), { where: kkSpot, range: 8, look: evenTop });
        await sprinkle(c, mizrak, (i) => kkMarks[8 + i].position.clone(), kkMarks.slice(8));
        await goOut(c);
        const kan = kanim[1];
        const at = S(kan.stand.position.x + 1.8, kan.stand.position.z, 90, Lo.heichalFloor);
        await c.press(kan.stand, L('להניח על הכן השני', 'Put it on the second stand'), L('הניחו את המזרק על כן הזהב השני', 'Put the mizrak on the second golden stand'), { where: at, range: 6, hit: [1.2, 2, 1.2] });
        c.drop();
        kan.mizrak.visible = true;
        c.chime(0.2, 'place');
        c.say(L('🩸 שמונה הזאות של דם השעיר, בפנים', '🩸 Eight sprinklings of the goat\'s blood, inside'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        lying(seirA, P.ring.x - 3.4, P.ring.z + 2, 180);
        kanim[1].mizrak.visible = true;
        kkMarks.slice(8).forEach((m) => m.show(1));
      },
    }),
    W({
      id: 'yk-parochet',
      title: L('ההזאות על הפרוכת', 'Sprinkling toward the Parochet'),
      about: L(
        'עכשיו בהיכל: הכהן הגדול לוקח את דם הפר מעל הכן ומזה שמונה הזאות על הפרוכת, כנגד הארון. מניח, לוקח את דם השעיר ומזה עוד שמונה. אחר כך שופך את דם הפר לתוך דם השעיר, ומחזיר הכול למזרק של הפר, כדי שיתערבבו היטב.',
        'Now in the Heichal: the Kohen Gadol takes the par\'s blood from the stand and sprinkles eight times on the Parochet, opposite the Aron. He puts it down, takes the goat\'s blood and sprinkles eight more. Then he pours the par\'s blood into the goat\'s, and back into the par\'s mizrak, so they mix well.',
      ),
      source: L('ויקרא טז, טז; רמב"ם עבודת יום הכיפורים ד, ב; יומא ה, ד', 'Vayikra 16:16; Rambam Avodat Yom HaKippurim 4:2; Yoma 5:4'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        for (const kn of kanim) kn.stand.visible = kn.mizrak.visible = true;
        parochetMarksOnCloth();
        for (const [n, kn, he, en] of [[0, kanim[0], 'הפר', 'par'], [1, kanim[1], 'השעיר', 'goat']] as const) {
          const at = S(kn.stand.position.x + 1.8, kn.stand.position.z, 90, Lo.heichalFloor);
          await c.press(kn.stand, L(`לקחת את דם ${he}`, `Take the ${en}'s blood`), L(`קחו את דם ${he} מעל הכן`, `Take the ${en}'s blood from the stand`), { where: at, range: 6, hit: [1.2, 2, 1.2] });
          kn.mizrak.visible = false;
          const mizrak = holdMizrak(c);
          const s = c.spot(parochetAt.x + 0.3, Lo.heichalFloor, Lo.C, [0.6, 6, 6]);
          await c.press(s, L('להזות על הפרוכת', 'Sprinkle on the Parochet'), L(`עמדו מול הפרוכת, כנגד מקום הארון, והזו מדם ${he} שמונה הזאות`, `Stand facing the Parochet, opposite the place of the Aron, and sprinkle the ${en}'s blood eight times`), { where: beforeParochet, range: 8, look: parochetAt });
          await sprinkle(c, mizrak, (i) => onParochet[n * 8 + i].clone(), parochetMarks.slice(n * 8, n * 8 + 8));
          c.drop();
          if (n === 0) {
            await c.press(kn.stand, L('להניח את דם הפר', 'Put the par\'s blood down'), L('החזירו את דם הפר אל הכן', 'Put the par\'s blood back on its stand'), { where: at, range: 6, hit: [1.2, 2, 1.2] });
            kn.mizrak.visible = true;
          }
        }
        const at = S(kanim[0].stand.position.x + 1.8, Lo.C, 90, Lo.heichalFloor);
        const between = c.spot(kanim[0].stand.position.x, Lo.heichalFloor + 1.4, Lo.C, [1.4, 1.4, 6]);
        await c.press(between, L('לערבב את הדמים', 'Mix the bloods'), L('שפכו את דם הפר לתוך דם השעיר, והחזירו הכול למזרק של הפר', 'Pour the par\'s blood into the goat\'s, and pour it all back into the par\'s mizrak'), { where: at, range: 7 });
        kanim[0].mizrak.visible = false;
        c.chime(0.25, 'pour');
        c.say(L('🩸 שש עשרה הזאות על הפרוכת, והדמים מעורבים יפה יפה', '🩸 Sixteen sprinklings on the Parochet, and the bloods are mixed well'), 'done');
        await c.sleep(1500);
      },
      result: () => {
        parochetMarksOnCloth();
        parochetMarks.forEach((m) => m.show(1));
        for (const kn of kanim) kn.mizrak.visible = false;
      },
    }),
    W({
      id: 'yk-hazahav',
      title: L('הדם על מזבח הזהב', 'The blood on the golden Mizbeach'),
      about: L(
        'הכהן הגדול עומד בין מזבח הזהב למנורה, ונותן מדם התערובת על ארבע הקרנות: מזרחית-צפונית, צפונית-מערבית, מערבית-דרומית ודרומית-מזרחית. אחר כך חותה את הגחלים והאפר עד שמתגלה הזהב, ומזה שבע פעמים על טהרו של המזבח, בצד הדרום. את שאר הדם הוא שופך על היסוד המערבי של המזבח החיצון.',
        'The Kohen Gadol stands between the golden Mizbeach and the Menorah, and puts the mixed blood on the four karnot: north-east, north-west, south-west and south-east. Then he clears the coals and ash until the gold shows, and sprinkles seven times on the top of the Mizbeach, on its south side. The rest of the blood he pours on the western yesod of the outer Mizbeach.',
      ),
      source: L('ויקרא טז, יח–יט; רמב"ם עבודת יום הכיפורים ד, ב; יומא ה, ה–ו', 'Vayikra 16:18–19; Rambam Avodat Yom HaKippurim 4:2; Yoma 5:5–6'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        const mizrak = holdMizrak(c);
        for (const h of innerKarnot) {
          const b = c.spot(h.at.x, h.at.y - 0.4, h.at.z, [0.6, 0.8, 0.6]);
          await c.press(b, L(`על הקרן ה${h.he}`, `On the ${h.en} keren`), L('עמדו בין מזבח הזהב למנורה, והקיפו את המזבח מקרן לקרן. הביטו בקרן ולחצו E', 'Stand between the golden Mizbeach and the Menorah, and go round the Mizbeach keren by keren. Look at the keren and press E'), { where: hzStand, range: 6, look: h.at });
          c.feel('flick');
          await liquid(life, mizrak.getWorldPosition(new Vector3()), h.side(life.eye).at, {
            color: BLOOD,
            ms: 130,
            arc: 0.03,
            width: 0.025,
            drops: 3,
            onLand: () => {
              h.mark.show(50);
              c.chime(0.12, 'blood');
            },
          });
        }
        const top = c.spot(hz.x, innerKarnot[0].at.y, hz.z, [1.4, 0.6, 1.4]);
        await c.press(top, L('לחתות את הגחלים', 'Clear the coals'), L('חתו את הגחלים והאפר הנה והנה, עד שמתגלה הזהב. לחצו E', 'Clear the coals and the ash this way and that, until the gold shows. Press E'), { where: hzStand, range: 6, look: hz });
        c.chime(0.2, 'ash');
        await c.press(top, L('שבע הזאות על טהרו של המזבח', 'Seven on the top of the Mizbeach'), L('הזו שבע פעמים על טהרו של המזבח, בצד הדרום. לחצו E', 'Sprinkle seven times on the top of the Mizbeach, on its south side. Press E'), { where: hzStand, range: 6, look: hz });
        await sprinkle(c, mizrak, () => hzTopMark.position.clone(), [hzTopMark], 7, false);
        const west = S(cx - k.hs - 2, cz, 90, y0);
        const sp = c.spot(cx - k.hs - 0.5, y0, cz, [1.5, 2, 3]);
        await c.press(sp, L('לשפוך את השיריים', 'Pour out the rest'), L('צאו אל המזבח החיצון ושפכו את שאר הדם על היסוד המערבי', 'Go out to the outer Mizbeach and pour the rest of the blood on the western yesod'), { where: west, range: 7, look: westPool.position });
        await liquid(life, mizrak.getWorldPosition(new Vector3()), westPool.position, { color: BLOOD, ms: 500, arc: 0.2, width: 0.05, hold: 700, drops: 6, normal: new Vector3(0, 1, 0), onLand: () => westPool.show(500) });
        c.drop();
        c.say(L('🩸 כל ההזאות בפנים הושלמו: ארבעים ושלוש', '🩸 All the sprinklings inside are done: forty-three'), 'done');
        await c.sleep(1800);
      },
      result: () => {
        for (const h of innerKarnot) {
          if (h.mark.visible) continue;
          h.side(new Vector3(hzStand.x, h.at.y, hzStand.z));
          h.mark.show(1);
        }
        hzTopMark.show(1);
        westPool.show(1);
      },
    }),
    W({
      id: 'yk-azazel',
      title: L('השעיר המשתלח', 'The goat sent away'),
      about: L(
        'הכהן הגדול בא אל השעיר המשתלח, סומך עליו את שתי ידיו ומתוודה וידוי שלישי, על כל עם ישראל. אחר כך הוא מוסר אותו לאיש העתי, שמוליך אותו אל המדבר, אל הצוק. בדרך יש סוכות עם אנשים שמלווים אותו.',
        'The Kohen Gadol comes to the goat to be sent away, leans both hands on it and says the third vidui, for all of Israel. Then he hands it to the man chosen for it, who leads it out to the desert, to the cliff. Along the way there are booths with people who walk with him.',
      ),
      source: L('ויקרא טז, כא–כב; רמב"ם עבודת יום הכיפורים ד, ב; יומא ו, ב–ו', 'Vayikra 16:21–22; Rambam Avodat Yom HaKippurim 4:2; Yoma 6:2–6'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        seirB.place(gateAt.x, gateAt.z, 180);
        seirB.ribbon.visible = true;
        // the man who will lead it to the desert waits by the gate already
        const iti = itiThere();
        c.onEnd(noIti);
        const at = S(gateAt.x - 2.6, gateAt.z, -90, y0);
        await vidui(
          c,
          seirB,
          at,
          L('לכו אל השעיר המשתלח, ליד שער ניקנור. הביטו בראשו ולחצו E', 'Go to the goat to be sent away, by the Nikanor Gate. Look at its head and press E'),
          [
            L('"אָנָּא הַשֵּׁם, חָטְאוּ עָווּ פָּשְׁעוּ לְפָנֶיךָ עַמְּךָ בֵּית יִשְׂרָאֵל. אָנָּא הַשֵּׁם"', '"Please, Hashem, Your people the house of Israel have sinned, done wrong and rebelled before You. Please, Hashem"'),
            L('"כַּפֶּר נָא לַחֲטָאִים וְלַעֲוֹנוֹת וְלַפְּשָׁעִים שֶׁחָטְאוּ וְשֶׁעָווּ וְשֶׁפָּשְׁעוּ לְפָנֶיךָ עַמְּךָ בֵּית יִשְׂרָאֵל, כַּכָּתוּב בְּתוֹרַת מֹשֶׁה עַבְדֶּךָ: כִּי בַיּוֹם הַזֶּה יְכַפֵּר עֲלֵיכֶם לְטַהֵר אֶתְכֶם. מִכֹּל חַטֹּאתֵיכֶם, לִפְנֵי הַשֵּׁם"', '"forgive the sins, wrongs and rebellions that Your people the house of Israel have done before You, as it is written in the Torah of Moshe Your servant: For on this day He will atone for you, to purify you of all your sins; before Hashem"'),
            TITHARU_1,
          ],
          L('0.68', '1.45'),
          L('17.7', '20.6'),
        );
        await c.press(iti.root, L('למסור את השעיר', 'Hand over the goat'), L('מסרו את השעיר לאיש העתי, שיוליך אותו אל המדבר', 'Hand the goat to the man who will lead it to the desert'), { where: at, range: 7, hit: [1.6, 3.4, 1.6] });
        // out through the gate, Ezrat Nashim and its eastern gate
        const out = Lo.ENE + 4;
        void iti.walkTo(out, Lo.C);
        seirB.speed = iti.speed;
        void seirB.walkTo(out - 1.5, Lo.C + 0.6);
        c.say(L('🐐 האיש העתי מוליך את השעיר אל המדבר. ממקדש עד הצוק יש עשר סוכות, ובכל אחת מלווים אותו', '🐐 The man leads the goat to the desert. From the Mikdash to the cliff there are ten booths, and from each they walk with him'), 'done');
        await c.sleep(5000);
      },
      result: () => seirB.hide(),
    }),
    W({
      id: 'yk-eimurim',
      title: L('האימורים, והפר והשעיר לשריפה', 'The eimurim, and the par and goat to be burnt'),
      about: L(
        'הכהן הגדול מוציא את האימורים של הפר ושל השעיר, ונותן אותם בכלי. הם יוקטרו אחר כך, בבגדי זהב. את שאר הפר והשעיר שולחים לבית הדשן, מחוץ לירושלים, ושם שורפים אותם.',
        'The Kohen Gadol takes out the eimurim of the par and the goat and puts them in a vessel. They will go on the fire later, in the golden garments. The rest of the par and the goat is sent to Beit HaDeshen, outside Yerushalayim, and burnt there.',
      ),
      source: L('ויקרא טז, כה, כז; רמב"ם עבודת יום הכיפורים ד, ב; יומא ו, ז', 'Vayikra 16:25, 27; Rambam Avodat Yom HaKippurim 4:2; Yoma 6:7'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        par.hide();
        seirA.hide();
        k.tableParts.visible = true;
        // the Kohanim who will carry the par and the goat out are waiting by the table
        const carriers = [0, 1].map((i) => person('kohen', P.partsTable.x + 2.2 + i * 1.4, P.partsTable.z - 0.3, 0, 490 + i));
        for (const p of carriers) p.faceTowards(P.partsTable.x, P.partsTable.z);
        c.onEnd(() => carriers.forEach((p) => p.remove()));
        await c.press(k.tableParts, L('להוציא את האימורים', 'Take out the eimurim'), L('לכו אל בית המטבחיים בצפון, הוציאו את האימורים של הפר והשעיר ותנו אותם בכלי', 'Go to the slaughter area in the north, take out the eimurim of the par and the goat and put them in a vessel'), { where: P.partsTable, range: 7, hit: [3, 3, 2] });
        k.tableParts.visible = false;
        c.carry(eimurimModel('cattle'), { position: new Vector3(0, -0.55, -0.95) }); // the par's and the goat's: no alyah
        for (const p of carriers) {
          p.holdBoth(true);
          const b = bundleModel(2);
          b.userData.under = 0.02;
          life.scene.add(b);
          p.heldBoth = b;
          c.onEnd(() => b.removeFromParent());
        }
        for (const [i, p] of carriers.entries()) void p.walkTo(Lo.ENE + 4, Lo.C - 1 + i * 2);
        const s = c.spot(P.keveshParts.x, P.keveshParts.y, P.keveshParts.z, [4, 2, 4]);
        await c.press(s, L('להניח את הכלי', 'Put the vessel down'), L('הניחו את הכלי עם האימורים בחצי התחתון של הכבש, עד שתחזרו בבגדי זהב', 'Put the vessel with the eimurim on the lower half of the kevesh, until you come back in the golden garments'), { where: P.keveshParts, range: 7 });
        c.drop();
        c.chime(0.2, 'place');
        c.say(L('🔥 הכהנים מוציאים את הפר והשעיר לבית הדשן, מחוץ לירושלים, לשרוף אותם', '🔥 The Kohanim carry the par and the goat out to Beit HaDeshen, outside Yerushalayim, to burn them'), 'done');
        await c.sleep(2000);
      },
      result: () => {
        par.hide();
        seirA.hide();
        k.tableParts.visible = false;
      },
    }),
    W({
      id: 'yk-kriah',
      title: L('קריאת התורה בעזרת הנשים', 'Reading the Torah in Ezrat Nashim'),
      about: L(
        'כשהשעיר מגיע למדבר, הכהן הגדול יוצא לעזרת הנשים וקורא בתורה. חזן הכנסת נותן את ספר התורה לראש הכנסת, ראש הכנסת לסגן, והסגן לכהן הגדול. הוא קורא "אחרי מות" ו"אך בעשור", ואת "ובעשור" שבחומש הפקודים קורא בעל פה, ומברך שמונה ברכות.',
        'When the goat reaches the desert, the Kohen Gadol goes out to Ezrat Nashim and reads from the Torah. The chazan of the assembly gives the Sefer Torah to its head, the head to the segan, and the segan to the Kohen Gadol. He reads "After the death" and "But on the tenth", recites "And on the tenth" from Bamidbar by heart, and says eight blessings.',
      ),
      source: L('יומא ז, א; רמב"ם עבודת יום הכיפורים ג, ח–יא', 'Yoma 7:1; Rambam Avodat Yom HaKippurim 3:8–11'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        // He stands at the western side of the court, below the steps, his back to the Heichal, and all the people
        // before him. The chazan, the head of the assembly and the segan wait in a row from the east to him.
        const at = ezratNashim;
        const chain = [
          person('levi', at.x + 3 * APART + 1.6, at.z, 180, 500),
          person('yisrael', at.x + 2 * APART + 1.6, at.z, 0, 501),
          cast.segan!, // he comes with you, and goes to his place in the row
        ];
        const torah = seferTorah();
        life.scene.add(torah.root);
        const pass = new ScrollPass(torah, chain[0], (ms) => c.sleep(ms));
        scroll = pass;
        listenAt(at);
        let back = cast.post(chain[2], { x: at.x + APART + 1.6, z: at.z }, { x: at.x + 20, z: at.z });
        c.onEnd(() => {
          scroll = null;
          pass.end();
          chain.slice(0, 2).forEach((p) => p.remove());
          chain[2].heldBoth = null;
          chain[2].lookAt = null;
          chain[2].holdBoth(false);
          letGo(chain[2]);
          back();
          torah.root.removeFromParent();
          listenAt(null);
        });
        await c.go(at, L('השעיר הגיע למדבר! צאו דרך שער ניקנור לעזרת הנשים, שם העם מחכה לקריאה', 'The goat has reached the desert! Go out through the Nikanor Gate to Ezrat Nashim, where the people wait for the reading'), 1.6);
        hush();
        await c.until(() => cast.inPlace(chain[2]));
        back = cast.lend(chain[2]);
        /** One hands it to the next, face to face, while it is told. */
        const hand = async (i: number, who: Label, text: Label) => {
          const talk = c.talk({ who, icon: '📜', text });
          talk.catch(() => undefined); // (skipped meanwhile: awaited below)
          await pass.pass(chain[i + 1]);
          await talk;
        };
        await hand(0, L('חזן הכנסת', 'The chazan'), L('חזן הכנסת נוטל את ספר התורה ונותנו לראש הכנסת…', 'The chazan takes the Sefer Torah and gives it to the head of the assembly…'));
        const [chazan, rosh, segan] = chain;
        await pass.turn(rosh, segan.root.position.x, segan.root.position.z);
        await hand(1, L('ראש הכנסת', 'The head of the assembly'), L('…וראש הכנסת נותנו לסגן…', '…and the head gives it to the segan…'));
        chazan.lookAt = rosh.lookAt = null;
        // the segan turns round to you, and comes up to you
        await pass.turn(segan, life.eye.x, life.eye.z);
        const toYou = () => new Vector3(segan.root.position.x - life.eye.x, 0, segan.root.position.z - life.eye.z);
        {
          const d = toYou();
          const far = d.length();
          if (far > APART + 0.2) await segan.walkTo(life.eye.x + (d.x / far) * APART, life.eye.z + (d.z / far) * APART);
          segan.faceTowards(life.eye.x, life.eye.z);
        }
        const nearYou = () => toYou().normalize().multiplyScalar(0.62).add(life.eye).setY(segan.root.position.y + 2.4);
        await Promise.all([pass.offer(nearYou), c.talk({ who: L('הסגן', 'The segan'), icon: '📜', text: L('…והסגן נותנו לכם', '…and the segan gives it to you') })]);
        await c.press(segan.root, L('לקבל את ספר התורה ולקרוא', 'Take the Sefer Torah and read'), L('קבלו את ספר התורה מהסגן, עמדו וקראו. לחצו E', 'Take the Sefer Torah from the segan, stand and read. Press E'), { where: at, range: 6, hit: [1.6, 3.4, 1.6] });
        // your hands on it, with his; then he lets go and it comes to you
        const over = async (ms: number, f: (k: number) => void) => {
          const t0 = performance.now();
          for (;;) {
            const k = Math.min(1, (performance.now() - t0) / ms);
            f(k * k * (3 - 2 * k));
            if (k >= 1) return;
            await c.sleep(16);
          }
        };
        const view = life.tools.hands;
        view.updateWorldMatrix(true, false);
        const from = view.worldToLocal(torah.root.getWorldPosition(new Vector3()));
        const turned = view.getWorldQuaternion(new Quaternion()).invert().multiply(torah.root.getWorldQuaternion(new Quaternion()));
        // (closed in its cloth it looks the same from both sides)
        if (new Vector3(0, 0, 1).applyQuaternion(turned).z < 0) turned.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI));
        const his = pass.taken();
        const mine = new InYourHands(torah);
        c.carry(mine.root, { position: from.clone() });
        mine.root.quaternion.copy(turned);
        await c.sleep(500);
        his.done();
        const near = new Vector3(0, -0.7, -0.95);
        await over(900, (k) => {
          mine.root.position.lerpVectors(from, near, k);
          mine.root.quaternion.slerpQuaternions(turned, new Quaternion(), k);
        });
        // your hands go down to the handles of the atzei chaim; the segan draws the cloth up and takes it
        await over(450, (k) => {
          mine.down = k;
          mine.lay();
        });
        const { cloth } = torah;
        const top = cloth.position.y;
        await over(700, (k) => {
          cloth.position.y = top + 0.3 * k;
          cloth.scale.y = 1 - 0.72 * k;
        });
        life.scene.attach(cloth);
        {
          const start = cloth.position.clone();
          const size = cloth.scale.clone();
          segan.holdBoth(true, 0.2);
          await over(600, (k) => {
            cloth.position.lerpVectors(start, segan.handsMid(new Vector3()).add(new Vector3(0, 0.12, 0)), k);
            cloth.scale.set(size.x * (1 - 0.35 * k), size.y * (1 - 0.3 * k), size.z * (1 - 0.35 * k));
          });
          cloth.userData.drop = -0.1;
          segan.heldBoth = cloth;
          c.onEnd(() => cloth.removeFromParent());
        }
        // he stands aside, and all listen
        const aside = way(life.gaze, 1.3, 2.5).add(life.eye);
        void segan.walkTo(aside.x, aside.z).then(() => segan.faceTowards(life.eye.x, life.eye.z));
        const reading = new Vector3(0, -0.66, -1.25);
        const leaning = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.5);
        const opening = (k: number) => {
          torah.open(k);
          mine.root.position.lerpVectors(near, reading, k);
          mine.root.quaternion.slerpQuaternions(new Quaternion(), leaning, k);
          mine.lay();
        };
        await over(1400, opening);
        await c.talk(you(L('"אַחֲרֵי מוֹת שְׁנֵי בְּנֵי אַהֲרֹן…" ו"אַךְ בֶּעָשׂוֹר לַחֹדֶשׁ הַשְּׁבִיעִי הַזֶּה יוֹם הַכִּפֻּרִים הוּא…"', '"After the death of the two sons of Aharon…" and "But on the tenth of this seventh month is the Day of Atonement…"')));
        await over(1000, (k) => opening(1 - k));
        c.say(L('📜 גללתם את הספר, הנחתם אותו בחיקכם ואמרתם: "יותר ממה שקראתי לפניכם כתוב כאן". את "ובעשור" אמרתם בעל פה, וברכתם שמונה ברכות: על התורה, על העבודה, על ההודאה, על מחילת העוון, על המקדש, על ישראל, על הכהנים ועל שאר התפילה', '📜 You roll up the scroll, hold it close and say: "More than I have read before you is written here". "And on the tenth" you say by heart, and then eight blessings: on the Torah, the avodah, thanksgiving, forgiveness, the Mikdash, Israel, the Kohanim and the rest of the prayer'), 'done');
        await c.sleep(3500);
      },
    }),
    W({
      id: 'yk-t3',
      title: L('טבילה שלישית: בגדי זהב', 'The third immersion: golden garments'),
      about: L('הכהן הגדול חוזר לבגדי זהב, כדי להקריב את מוסף היום. שוב קידוש, טבילה על גג בית הפרוה, וקידוש.', 'The Kohen Gadol goes back to the golden garments, to offer the Musaf of the day. Again washing, immersion on the roof of Beit HaParvah, and washing.'),
      source: L('ויקרא טז, כג–כד; רמב"ם עבודת יום הכיפורים ב, ב', 'Vayikra 16:23–24; Rambam Avodat Yom HaKippurim 2:2'),
      garments: WHITE, garb: 'white',
      serve: tevilah(3, 'white', 'gold'),
    }),
    W({
      id: 'yk-musaf2',
      title: L('שעיר המוסף, האילים והאימורים', 'The Musaf\'s goat, the rams and the eimurim'),
      about: L(
        'בבגדי זהב הכהן הגדול מקריב את השעיר הנעשה בחוץ, חטאת של מוסף היום, שדמה ניתן על ארבע קרנות המזבח החיצון. אחר כך את האיל שלו ואת איל העם, שתי עולות: "ויצא ועשה את עלתו ואת עלת העם". ובסוף מקטיר את אימורי הפר והשעיר הנשרפים.',
        'In the golden garments the Kohen Gadol offers the goat done outside, the chatat of the day\'s Musaf, whose blood goes on the four karnot of the outer Mizbeach. Then his own ram and the people\'s ram, two olot: "He goes out and offers his olah and the people\'s olah". And last he burns the eimurim of the par and the goat that were burnt outside.',
      ),
      source: L('ויקרא טז, כד–כה; במדבר כט, יא; רמב"ם עבודת יום הכיפורים ד, ב', 'Vayikra 16:24–25; Bamidbar 29:11; Rambam Avodat Yom HaKippurim 4:2'),
      garments: GOLD, garb: 'gold',
      serve: async (c) => {
        await slaughter(c, seirA, { x: P.ring.x - 3.4, z: P.ring.z }, 180, L('שעיר המוסף ממתין ליד הטבעות. הביטו בו ולחצו E', 'The Musaf\'s goat waits by the rings. Look at it and press E'));
        const mizrak = holdMizrak(c);
        await onKarnot(c, mizrak);
        c.drop();
        seirA.hide();
        await k.cutUp(c, undefined, { unseen: true });
        await onFire(c, bundleModel(3), { what: L('לקחת את איברי שני האילים', 'Pick up the parts of the two rams'), at: P.partsTable }, L('להקטיר את האיל שלכם ואת איל העם', 'Put your ram and the people\'s ram on the fire'));
        const vessel = eimurimModel('cattle');
        const sp = c.spot(P.keveshParts.x, P.keveshParts.y, P.keveshParts.z, [4, 2, 4]);
        await c.press(sp, L('לקחת את הכלי עם האימורים', 'Take the vessel with the eimurim'), L('קחו את אימורי הפר והשעיר מהכבש', 'Take the eimurim of the par and the goat from the kevesh'), { where: P.keveshParts, range: 7 });
        await onFire(c, vessel, null, L('להקטיר את אימורי הפר והשעיר', 'Burn the eimurim of the par and the goat'));
        c.say(L('🔥 מוסף היום הושלם', '🔥 The Musaf of the day is done'), 'done');
        await c.sleep(1600);
      },
      result: () => {
        seirA.hide();
        for (const h of karnot) {
          if (h.mark.visible) continue;
          h.side();
          h.mark.show(1);
        }
      },
    }),
    as(
      'yk-tamid2',
      'ba-shechita',
      L('התמיד של בין הערביים', 'The afternoon Tamid'),
      L('עדיין בבגדי זהב, הכהן הגדול מקריב את התמיד של בין הערביים: שוחט אותו בקרן הצפונית-מזרחית וזורק את דמו.', 'Still in the golden garments, the Kohen Gadol offers the afternoon Tamid: he slaughters it at the north-east corner and throws its blood.'),
      L('רמב"ם עבודת יום הכיפורים ד, ב', 'Rambam Avodat Yom HaKippurim 4:2'),
      async (c) => theyCarry(c),
    ),
    as(
      'yk-haktarah2',
      'ba-haktarah',
      L('איברי התמיד של בין הערביים', 'The afternoon Tamid on the fire'),
      L('האיברים, המנחה והיין של התמיד של בין הערביים, והלויים שרים. היום הקטורת והנרות באים אחרי זה, אחרי הוצאת הכף והמחתה.', 'The parts, the minchah and the wine of the afternoon Tamid, and the Levi\'im sing. Today the ketoret and the lamps come after this, once the kaf and the machta are taken out.'),
      L('רמב"ם עבודת יום הכיפורים ד, ב', 'Rambam Avodat Yom HaKippurim 4:2'),
      partsBrought,
    ),
    W({
      id: 'yk-t4',
      title: L('טבילה רביעית: בגדי לבן', 'The fourth immersion: white garments'),
      about: L('עוד פעם בבגדי לבן, כדי להיכנס לקודש הקודשים ולהוציא את הכף והמחתה.', 'Once more in white, to go into the Kodesh HaKodashim and bring out the kaf and the machta.'),
      source: L('רמב"ם עבודת יום הכיפורים ב, ב; יומא ז, ד', 'Rambam Avodat Yom HaKippurim 2:2; Yoma 7:4'),
      garments: GOLD, garb: 'gold',
      serve: tevilah(4, 'gold', 'white'),
    }),
    W({
      id: 'yk-hotzaah',
      title: L('הוצאת הכף והמחתה', 'Bringing out the kaf and the machta'),
      about: L('בפעם האחרונה השנה הכהן הגדול נכנס לקודש הקודשים, ומוציא משם את הכף ואת המחתה שהשאיר בבוקר.', 'For the last time this year the Kohen Gadol goes into the Kodesh HaKodashim, and brings out the kaf and the machta he left there in the morning.'),
      source: L('רמב"ם עבודת יום הכיפורים ד, ב; יומא ז, ד', 'Rambam Avodat Yom HaKippurim 4:2; Yoma 7:4'),
      garments: WHITE, garb: 'white',
      serve: async (c) => {
        leftMachta.visible = leftKaf.visible = true;
        onCoals.visible = false; // (burnt long ago)
        await goIn(c, IN);
        const s = c.spot(evenTop.x + 1.3, evenTop.y - 0.3, Lo.C + 0.4, [3, 1.2, 3]);
        await c.press(s, L('לקחת את הכף והמחתה', 'Take the kaf and the machta'), L('קחו את המחתה ואת הכף מעל אבן השתיה', 'Take the machta and the kaf from the Even HaShetiya'), { where: kkSpot, range: 8, look: evenTop });
        leftMachta.visible = leftKaf.visible = false;
        startSmoke(false);
        const both = new Group();
        const mR = goldMachta();
        mR.getObjectByName('coals')!.visible = false;
        mR.position.set(0.32, -0.55, -1.25);
        mR.rotation.y = -Math.PI / 2; // held by the handles, the pans ahead
        const kL = kafModel(-1);
        kL.getObjectByName('ketoret')!.visible = false;
        kL.position.set(-0.36, -0.5, -1.0);
        kL.rotation.y = -Math.PI / 2;
        both.add(mR, kL);
        c.carry(both, { position: new Vector3(0, 0, 0) });
        c.chime(0.2, 'take');
        await goOut(c);
        c.say(L('✨ יצאתם בשלום מן הקודש, בפעם האחרונה השנה', '✨ You came out of the Kodesh in peace, for the last time this year'), 'done');
        await c.sleep(1800);
      },
      result: () => {
        leftMachta.visible = leftKaf.visible = false;
        startSmoke(false);
      },
    }),
    W({
      id: 'yk-t5',
      title: L('טבילה חמישית: בגדי זהב', 'The fifth immersion: golden garments'),
      about: L('הטבילה האחרונה של היום. חמש טבילות ועשרה קידושים טובל הכהן הגדול ומקדש ביום הזה.', 'The last immersion of the day. Five immersions and ten washings the Kohen Gadol does on this day.'),
      source: L('רמב"ם עבודת יום הכיפורים ב, ב; יומא ג, ג', 'Rambam Avodat Yom HaKippurim 2:2; Yoma 3:3'),
      garments: WHITE, garb: 'white',
      serve: tevilah(5, 'white', 'gold'),
    }),
    as(
      'yk-ketoret3',
      'ba-ketoret',
      L('קטורת של בין הערביים', 'The afternoon ketoret'),
      L('בבגדי זהב הכהן הגדול מקטיר את קטורת בין הערביים על מזבח הזהב, כמו בכל יום.', 'In the golden garments the Kohen Gadol offers the afternoon ketoret on the golden Mizbeach, as on every day.'),
      L('רמב"ם עבודת יום הכיפורים ד, ב; יומא ז, ד', 'Rambam Avodat Yom HaKippurim 4:2; Yoma 7:4'),
    ),
    as(
      'yk-neirot3',
      'ba-neirot',
      L('הדלקת הנרות', 'Lighting the lamps'),
      L('ואחרון: הדלקת נרות המנורה לכל הלילה. עבודת היום הושלמה!', 'And last: lighting the Menorah\'s lamps for the whole night. The avodah of the day is complete!'),
      L('רמב"ם עבודת יום הכיפורים ד, ב; יומא ז, ד', 'Rambam Avodat Yom HaKippurim 4:2; Yoma 7:4'),
    ),
    W({
      id: 'yk-home',
      title: L('הביתה, בשלום', 'Home, in peace'),
      about: L(
        'הכהן הגדול מקדש ידיו ורגליו, פושט את בגדי הזהב, לובש את בגדיו שלו ויוצא לביתו, וכל העם מלווים אותו עד ביתו. ויום טוב היה עושה לאוהביו, על שיצא בשלום מן הקודש.',
        'The Kohen Gadol washes his hands and feet, takes off the golden garments, puts on his own clothes and goes home, and all the people walk him to his house. And he made a celebration for his friends, for having come out of the Kodesh in peace.',
      ),
      source: L('רמב"ם עבודת יום הכיפורים ד, ב; יומא ז, ד', 'Rambam Avodat Yom HaKippurim 4:2; Yoma 7:4'),
      garments: OWN, garb: 'gold',
      serve: async (c) => {
        const gate = S(Lo.ENE - 4, Lo.C, -90);
        // the people who will walk you home are waiting at the gate already
        const crowd: Person[] = [];
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const p = person(i % 3 === 0 ? 'kohen' : 'yisrael', gate.x + 1 + Math.cos(a) * 3.2, gate.z + Math.sin(a) * 3.2, 0, 520 + i, true);
          p.faceTowards(gate.x, gate.z);
          crowd.push(p);
        }
        c.onEnd(() => crowd.forEach((p) => p.remove()));
        // out of the Heichal: the tenth washing, before he takes off the golden garments (Yoma 7:4), is on the roof
        // of Beit HaParvah like the others (Yoma 3:3). No immersion here: he puts on his own clothes
        const kohen = withKiton(c, roof, 1.2, 306);
        await c.go(roof, L('צאו מן ההיכל ועלו אל גג בית הפרוה. שם תפשטו את בגדי הזהב', 'Go out of the Heichal and up to the roof of Beit HaParvah. There you will take off the golden garments'), 3.5);
        await c.press(kohen.root, L('קידוש ידיים ורגליים', 'Wash hands and feet'), L('הקידוש העשירי והאחרון: מקדשים ידיים ורגליים גם לפני שפושטים את בגדי הקודש. גשו אל הכהן עם הקיתון ולחצו E', 'The tenth washing, the last: hands and feet are washed before taking off the holy garments too. Go to the Kohen with the kiton and press E'), { where: roof, range: 6, hit: [1.6, 3.4, 1.6] });
        c.chime(0.25, 'pour');
        await c.sleep(900);
        await changeGarments(c, 'gold', 'chol', L('🧺 קידשתם ידיים ורגליים, פשטתם את בגדי הזהב ולבשתם את בגדיכם שלכם', '🧺 You wash your hands and feet, take off the golden garments and put on your own clothes'), '🧺');
        await c.go(gate, L('לבשתם את בגדיכם. צאו דרך שער ניקנור ועזרת הנשים אל השער המזרחי', 'You have put on your own clothes. Go out through the Nikanor Gate and Ezrat Nashim to the eastern gate'), 4);
        crowd[1].raiseHand(true);
        await c.talk({ who: L('העם', 'The people'), by: crowd, icon: '🎉', text: L('"יצא בשלום מן הקודש! נלווה אותך עד ביתך!"', '"He came out of the Kodesh in peace! We will walk you home!"') });
        const s = c.spot(gate.x + 2.5, gate.y, gate.z, [1, 6, 10]);
        await c.press(s, L('ללכת הביתה', 'Go home'), L('הביטו בשער ולחצו E, וכל העם מלווה אתכם הביתה', 'Look at the gate and press E, and all the people walk you home'), { where: gate, range: 9 });
        for (const p of crowd) void p.walkTo(Lo.ENE + 8, p.root.position.z);
        c.chime(0.25, 'step');
        await c.sleep(1500);
      },
    }),
  ];

  // all Israel came up for Yom Kippur: the courts full while one of its steps runs
  for (const st of steps) {
    const serve = st.serve;
    const alone = ['yk-erev', 'yk-night', 'yk-t1'].includes(st.id);
    if (serve) st.serve = (c) => (festivalCrowd(true), withYou(!alone), serve(c));
  }

  const reset = () => {
    festivalCrowd(false);
    noStirring();
    withYou(false);
    noIti();
    for (const b of beasts) b.hide();
    kalpi.visible = false;
    hideSadin();
    lotHashem.visible = lotAzazel.visible = false;
    for (const kn of kanim) kn.stand.visible = kn.mizrak.visible = false;
    leftMachta.visible = leftKaf.visible = onCoals.visible = false;
    startSmoke(false);
    for (const m of allMarks) m.hide();
    k.allowKodesh(false);
  };
  reset();

  return {
    steps,
    reset,
    update: (dt) => {
      for (const b of beasts) b.update(dt);
      stir(dt);
      scroll?.update();
      cast.update(dt);
      if (smokeOn) {
        smokeT += dt;
        // the cloud rises from the machta until it fills the house (about 8 seconds)
        const grow = Math.min(1, smokeT / 8);
        const from = leftMachta.position;
        const t = performance.now() / 1000;
        for (const p of puffs) {
          const g = Math.min(1, grow * (1.2 + p.ph / 6.3));
          p.m.position.set(from.x + (p.to.x - from.x) * g + Math.sin(t * 0.3 + p.ph) * 0.4, from.y + 0.4 + (p.to.y - from.y) * g, from.z + (p.to.z - from.z) * g + Math.cos(t * 0.25 + p.ph) * 0.4);
          p.m.scale.setScalar(0.3 + p.size * g);
        }
      }
    },
  };
}
