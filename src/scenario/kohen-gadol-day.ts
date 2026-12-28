import { Group, Mesh, MeshStandardMaterial, CylinderGeometry, Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import type { Person } from '../world/people';
import type { Helpers } from './helpers';
import { kohenGadolFigure } from './kohen-gadol';
import type { Ctx, Spot } from './runner';
import { throwOnFire } from './throw';
import { JugOf, sudar } from './wine';

/**
 * The Kohen Gadol on an ordinary day and on Shabbat, in his eight golden garments.
 *
 * He may offer whatever he wishes, whenever he wishes (Yoma 1:2; Rambam Klei HaMikdash 5:12).
 * Here he does what the Mishnah tells of a day he wishes to serve:
 *  - he goes in to bow in the Heichal, held by three: one by his right hand, one by his left,
 *    one by the precious stones (Tamid 7:1);
 *  - at Birkat Kohanim he raises his hands only as high as the tzitz (Sotah 7:6);
 *  - he goes up the kevesh with the segan at his right; the Kohanim hand him the parts and he
 *    throws them onto the fire, then the chavitin, and he pours the wine, the segan standing at
 *    the corner (Tamid 7:3; Yoma 2:3 for the order: the parts, the flour, the chavitin, the wine);
 *  - his chavitin are offered every day, half in the morning and half toward evening
 *    (Vayikra 6:13; Menachot 4:5; Rambam Ma'aseh HaKorbanot 13:2–4).
 * Between times he walks in the Azara and goes back to his chamber, Lishkat HaEitz (Lishkat
 * Parhedrin, Middot 5:4; Yoma 1:1).
 * The player only sees him; the player's own avodah stays as it was.
 */
export interface KgDayPlaces {
  /** The top of the Ulam steps, and inside the Heichal by the great gate. */
  ulamTop: Spot;
  insideGate: Spot;
  /** The foot, the middle and the top of the kevesh (on its east half, clear of the parts on the west). */
  keveshFoot: Vector3;
  keveshMid: Vector3;
  byFire: Vector3;
  /** The end of the kevesh, from where the parts are thrown over the gap onto the fire. */
  keveshHead: Vector3;
  fire: Vector3;
  /** The silver cup at the south-west corner, and where the one who pours stands. */
  sefel: Vector3;
  wineSpot: Vector3;
  /** His chamber, and a few places he walks between in the Azara. */
  lishkah: Vector3;
  walk: Vector3[];
}

const L = (he: string, en: string): Label => ({ he, en });
/** Hands raised only to the tzitz (Sotah 7:6): the upper arms out and up a little, the forearms up to the forehead. */
const KG_BLESS: [string, number, number?, number?][] = [['RightArm', 1.6, 0.35, 0], ['LeftArm', 1.6, -0.35, 0], ['RightForeArm', 0.9], ['LeftForeArm', 0.9]];

/** He and the three pass this far south of the middle of the Ulam steps (the brothers leave the way open: tamid.ts). */
const LANE = 2.3;
/** Amot a second: a calm walk, and the slower one of going in to bow. */
const CALM = 3.2;
const PROCESSION = 2.7;

/** His forearms held out before him a little, for those who hold his hands. */
const HELD: [string, number, number?, number?][] = [['RightArm', 0.12], ['LeftArm', 0.12], ['RightForeArm', 0.75], ['LeftForeArm', 0.75]];

/** Wait for a walk (or any promise) through the step, so that "Skip" ends the wait like any other. */
const during = async (c: Ctx, p: Promise<unknown>): Promise<void> => {
  let there = false;
  void p.then(() => (there = true));
  await c.until(() => there);
};

export function kohenGadolDay(life: Experience, ground: (x: number, z: number) => number, helpers: Helpers, at: KgDayPlaces) {
  let kg: Person | null = null;
  let segan: Person | null = null;
  const escorts: Person[] = [];
  let wandering = 0; // bumped to stop a walk loop
  let chavitin: { bearer: Person; plate: Group; holder: Person } | null = null;

  const show = (p: { x: number; z: number }, yaw: number): Person => {
    if (!kg) kg = kohenGadolFigure(life, 'gold', p.x, ground(p.x, p.z), p.z, yaw, ground);
    kg.root.visible = true;
    kg.place(p.x, ground(p.x, p.z), p.z, yaw);
    return kg;
  };
  const withSegan = (p: { x: number; z: number }, yaw: number): Person => {
    // the segan at his right (Tamid 7:3): to the right of one facing `yaw`
    const r = ((yaw - 90) * Math.PI) / 180;
    const sx = p.x + Math.cos(r) * 1.3;
    const sz = p.z - Math.sin(r) * 1.3;
    if (!segan) segan = helpers.kohen(sx, sz, yaw, 333, false, 'kohen-mid'); // (not the Kohen Gadol's own face)
    segan.root.visible = true;
    segan.place(sx, ground(sx, sz), sz, yaw);
    return segan;
  };
  const walkBoth = async (c: Ctx, x: number, z: number) => {
    const k = kg!;
    const s = segan;
    const dx = s ? s.root.position.x - k.root.position.x : 0;
    const dz = s ? s.root.position.z - k.root.position.z : 0;
    await during(c, Promise.all([k.walkTo(x, z), s ? s.walkTo(x + dx, z + dz) : Promise.resolve()]));
  };
  const hideAll = () => {
    wandering++;
    if (kg) {
      // skipped while he lay on his face: up again for the next time
      kg.standUp();
      kg.root.visible = false;
    }
    if (segan) segan.root.visible = false;
    if (chavitin) chavitin.bearer.root.visible = chavitin.plate.visible = false;
    escorts.splice(0).forEach((e) => e.remove());
  };

  /** A plate of the chavitin pieces, carried by a Kohen and then held by the Kohen Gadol. */
  const chavitinPlate = (): Group => {
    const g = new Group();
    g.add(new Mesh(new CylinderGeometry(0.28, 0.24, 0.05, 20), new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3 })));
    const bread = new MeshStandardMaterial({ color: 0xc99a52, roughness: 0.8 });
    for (let i = 0; i < 6; i++) {
      // six halves, fried in oil (Menachot 50b–51a)
      const piece = new Mesh(new CylinderGeometry(0.1, 0.1, 0.025, 14, 1, false, 0, Math.PI), bread);
      piece.position.set(Math.cos(i) * 0.12, 0.04 + i * 0.012, Math.sin(i) * 0.12);
      piece.rotation.y = i * 1.1;
      g.add(piece);
    }
    g.traverse((o) => (o.userData.collision = 'none'));
    return g;
  };

  return {
    hide: hideAll,
    /** The figure, to press on (null before he first appears). */
    get person(): Person | null {
      return kg;
    },

    /**
     * Before Birkat Kohanim: he goes into the Heichal to bow, held by three, and comes out to
     * stand with his brothers on the Ulam steps. Resolves when he stands there; call bless() then.
     */
    async bow(c: Ctx, standAt: { x: number; z: number }): Promise<Person> {
      const start = { x: at.ulamTop.x + 9, z: at.ulamTop.z + 1.5 };
      const k = show(start, 180).readyToBow();
      const SIDE = 1.1;
      const BEHIND = 1.25; // an arm's length behind his back
      // by his right hand (north of one facing west), by his left, and behind him by the stones on his
      // shoulders; going out he faces east, and the third is to the west of him
      const offs = (behind: 1 | -1) => [[0, -SIDE], [0, SIDE], [BEHIND * behind, 0]];
      // other men than he, with other faces
      const looks = ['kohen-mid', 'kohen-young', 'kohen-young'] as const; // (the third with his arms up: on kohen-mid the shirt rides up)
      for (const [i, [dx, dz]] of offs(1).entries()) escorts.push(helpers.kohen(start.x + dx, start.z + dz, 180, 340 + i, false, looks[i]));
      // slowly, as one goes in to bow
      for (const p of [k, ...escorts]) p.speed = PROCESSION;
      c.onEnd(() => {
        escorts.splice(0).forEach((e) => e.remove());
        k.speed = CALM;
        k.gesture(null);
      });
      const move = (x: number, z: number, behind: 1 | -1) =>
        during(c, Promise.all([k.walkTo(x, z), ...escorts.map((e, i) => e.walkTo(x + offs(behind)[i][0], z + offs(behind)[i][1]))]));
      // (going out he faces the other way: the one who was at his right hand is now at his left)
      const hold = (behind: 1 | -1) => {
        const [right, left, back] = escorts;
        k.gesture(HELD);
        right.holdOn(k, [{ mine: -behind as 1 | -1, his: behind, at: 'wrist' }]);
        left.holdOn(k, [{ mine: behind, his: -behind as 1 | -1, at: 'wrist' }]);
        back.holdOn(k, [{ mine: 1, his: 1, at: 'shoulder' }, { mine: -1, his: -1, at: 'shoulder' }]);
      };
      hold(1);
      const inX = at.insideGate.x;
      const inZ = at.insideGate.z + 1.5; // the middle of the hall
      await move(at.ulamTop.x, at.ulamTop.z + LANE, 1);
      await move(inX, inZ, 1);
      c.say(L('🙇 הכהן הגדול נכנס להשתחוות בהיכל. שלושה אוחזים בו: אחד בימינו, אחד בשמאלו ואחד באבנים הטובות', '🙇 The Kohen Gadol goes in to bow in the Heichal. Three hold him: one by his right hand, one by his left, and one by the precious stones'), 'note');
      // they let go and step back, and he bows down to the ground, hands and feet spread out
      // (Tamid 7:1; Rambam, Tefillah 5:13), toward the Kodesh HaKodashim
      const [right, left, back] = escorts;
      k.gesture(null);
      escorts.forEach((e) => e.holdOn(null));
      await during(c, Promise.all([right.walkTo(inX + 1.2, inZ - 2.1), left.walkTo(inX + 1.2, inZ + 2.1), back.walkTo(inX + 3.6, inZ)]));
      escorts.forEach((e) => e.face(180));
      await during(c, k.prostrate(true, 180, 0.8));
      await c.sleep(3500);
      await during(c, k.prostrate(false, 180, 0.8));
      // they take hold of him again for the way out, the third going round to his back
      await during(c, Promise.all([
        right.walkTo(inX, inZ - SIDE),
        left.walkTo(inX, inZ + SIDE),
        back.walkTo(inX + 2.4, inZ + 3.2).then(() => back.walkTo(inX - BEHIND, inZ + 2.6)).then(() => back.walkTo(inX - BEHIND, inZ)),
      ]));
      k.face(0);
      escorts.forEach((e) => e.face(0));
      hold(-1);
      await c.sleep(500);
      await move(at.ulamTop.x, at.ulamTop.z + LANE, -1);
      k.gesture(null);
      escorts.splice(0).forEach((e) => e.remove());
      k.speed = CALM;
      await during(c, k.walkTo(standAt.x, standAt.z));
      k.face(0);
      return k;
    },
    /** His hands up to the tzitz, not above it (Sotah 7:6). */
    bless(on: boolean) {
      kg?.bless(on, KG_BLESS);
    },

    /** Waiting at the foot of the kevesh with the segan, and the Kohen with his chavitin beside them. */
    waitAtKevesh(): { bearer: Person; plate: Group; holder: Person } {
      show(at.keveshFoot, 90);
      withSegan(at.keveshFoot, 90);
      const bx = at.keveshFoot.x - 2.2;
      const bz = at.keveshFoot.z + 0.8;
      if (!chavitin) {
        const plate = chavitinPlate();
        life.scene.add(plate);
        const bearer = helpers.kohen(bx, bz, 90, 350, false, 'kohen-young');
        const ch = { bearer, plate, holder: bearer };
        chavitin = ch;
        // the plate stays in the hands of whoever holds it
        window.setInterval(() => {
          if (plate.visible) ch.holder.handsMid(plate.position).add(new Vector3(0, -0.05, 0));
        }, 30);
      }
      chavitin.holder = chavitin.bearer;
      chavitin.bearer.root.visible = chavitin.plate.visible = true;
      chavitin.bearer.place(bx, ground(bx, bz), bz, 90);
      chavitin.bearer.holdBoth(true);
      return chavitin;
    },
    /** Up to the middle of the kevesh, where the segan takes his right hand and raises him (Tamid 7:3). */
    async goUp(c: Ctx) {
      if (!kg) this.waitAtKevesh();
      await walkBoth(c, at.keveshMid.x, at.keveshMid.z);
      c.say(L('🤝 בחצי הכבש הסגן אוחז בימינו ומעלהו', '🤝 Halfway up the kevesh the segan takes his right hand and raises him'), 'note');
      kg!.face(90);
    },
    /** He takes the parts, leans his hands on them and throws them onto the fire. */
    async offerParts(c: Ctx, parts: Group) {
      const k = kg!;
      await walkBoth(c, at.keveshHead.x, at.keveshHead.z);
      k.faceTowards(at.fire.x, at.fire.z);
      k.semichah(true);
      await c.sleep(900);
      k.semichah(false);
      k.handsMid(parts.position);
      await during(c, throwOnFire(life, parts, at.fire, { mine: false }));
      c.chime(0.3, 'wood', false);
      c.say(L('🔥 הכהן הגדול סמך על האיברים וזרקם על האש', '🔥 The Kohen Gadol leaned his hands on the parts and threw them onto the fire'), 'note');
      await c.sleep(1500);
    },
    /** Half the chavitin, brought up by a Kohen from the kevesh, onto the fire. */
    async offerChavitin(c: Ctx, evening: boolean) {
      if (!kg || !kg.root.visible) this.waitAtKevesh();
      const k = kg!;
      if (k.root.position.distanceTo(at.byFire) > 2) {
        // (up through the middle of the kevesh, unless he is already at its top)
        if (k.root.position.distanceTo(at.keveshMid) > 2 && k.root.position.distanceTo(at.keveshHead) > 2) await walkBoth(c, at.keveshMid.x, at.keveshMid.z);
        await walkBoth(c, at.byFire.x, at.byFire.z);
      }
      // the Kohen who brought the chavitin from Lishkat Osei Chavitin waits with them at the kevesh
      const ch = chavitin ?? this.waitAtKevesh();
      const { bearer, plate } = ch;
      plate.visible = true;
      await during(c, bearer.walkTo(k.root.position.x - 1.4, k.root.position.z + 0.6));
      bearer.faceTowards(k.root.position.x, k.root.position.z);
      await c.sleep(600);
      // into the Kohen Gadol's hands, and onto the fire
      k.holdBoth(true);
      bearer.holdBoth(false);
      ch.holder = k;
      c.chime(0.2, 'take', false);
      await c.sleep(900);
      k.faceTowards(at.fire.x, at.fire.z);
      await c.sleep(500);
      k.holdBoth(false);
      plate.visible = false;
      c.chime(0.3, 'sizzle', false);
      c.say(
        evening
          ? L('🫓 הכהן הגדול הקריב את מחצית החביתין של בין הערביים', '🫓 The Kohen Gadol offered the afternoon half of his chavitin')
          : L('🫓 הכהן הגדול הקריב את מחצית החביתין של הבוקר. את המחצית השנייה יקריב בין הערביים', '🫓 The Kohen Gadol offered the morning half of his chavitin. He will offer the other half toward evening'),
        'note',
      );
      await c.sleep(1800);
      void bearer.walkTo(at.keveshFoot.x - 2, at.keveshFoot.z + 3);
    },
    /** At the south-west corner he pours the wine; the segan stands at the corner with the cloths (Tamid 7:3). */
    async pourWine(c: Ctx) {
      const k = kg!;
      const s = segan!;
      // the segan brings the jug and hands it to him, and he goes up to the cup
      const his = new JugOf(life, s);
      const mine = new JugOf(life, k);
      c.onEnd(() => {
        his.end();
        mine.end();
      });
      his.hold();
      const by = at.wineSpot.clone().sub(at.sefel).setY(0).normalize().multiplyScalar(1.15).add(at.sefel);
      await during(c, Promise.all([k.walkTo(at.wineSpot.x, at.wineSpot.z), s.walkTo(at.sefel.x + 3.7, at.sefel.z - 0.5)]));
      k.faceTowards(s.root.position.x, s.root.position.z);
      s.faceTowards(k.root.position.x, k.root.position.z);
      his.hold(true);
      await c.sleep(900);
      his.away();
      mine.hold(true);
      await c.sleep(400);
      mine.hold();
      await during(c, k.walkTo(by.x, by.z));
      k.faceTowards(at.sefel.x, at.sefel.z);
      s.faceTowards(at.sefel.x, at.sefel.z);
      const cloth = sudar();
      life.scene.add(cloth);
      c.onEnd(() => cloth.removeFromParent());
      s.held = cloth;
      s.raiseHand(true);
      await c.sleep(600);
      c.chime(0.25, 'pour', false);
      await mine.pour(c, at.sefel.clone().setY(at.sefel.y + 0.31));
      s.held = null;
      cloth.removeFromParent();
      s.raiseHand(false);
      c.say(L('🍷 הכהן הגדול ניסך את היין, והסגן עמד על הקרן עם הסודרין', '🍷 The Kohen Gadol poured the wine, and the segan stood at the corner with the cloths'), 'note');
      await c.sleep(1500);
    },
    /** Down again, to stand by the kevesh while the Levi'im sing. */
    async comeDown(c: Ctx) {
      if (!kg) return;
      await walkBoth(c, at.keveshMid.x, at.keveshMid.z);
      await walkBoth(c, at.keveshFoot.x + 2, at.keveshFoot.z + 2);
    },

    /** Between the services he walks in the Azara and goes to his chamber, again and again, until stopped. */
    wander(c: Ctx) {
      const me = ++wandering;
      // carry on from where he is, or come out of his chamber
      const k = kg?.root.visible ? kg : show(at.lishkah, 0);
      if (segan) segan.root.visible = false;
      c.onEnd(() => {
        if (wandering === me) hideAll();
      });
      // there and back along the same way, so he never cuts through a building
      const route = [...at.walk, ...at.walk.slice(0, -1).reverse(), at.lishkah];
      void (async () => {
        for (let i = 0; wandering === me; i++) {
          const to = route[i % route.length];
          await k.walkTo(to.x, to.z);
          if (wandering !== me) return;
          await new Promise((r) => setTimeout(r, to === at.lishkah ? 9000 : 3000));
        }
      })();
    },
  };
}

export type KohenGadolDay = ReturnType<typeof kohenGadolDay>;
