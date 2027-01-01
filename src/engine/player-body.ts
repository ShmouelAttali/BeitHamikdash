import { Object3D, Vector3, type Camera } from 'three';
import { cinema } from './cinema';
import { FIST, ownHands, PALM, wearOwn, type OwnHand } from '../scenario/hands';
import { dressKohenGadol, type KgGarb } from '../scenario/kohen-gadol';
import { Person, type HandAt } from '../world/people';
import { KEEPS } from '../world/personFace';
import { skinColor } from '../world/personHands';
import { EYE_HEIGHT } from './controls';

/** How far behind the eye the neck is: standing, and while the hands do something before him (he leans to it). */
const BACK = 0.4;
const BACK_BUSY = 0.16;
/** The neck above the feet, and below the eye while the hands are busy. */
const NECK = 2.95;
const UNDER_EYE = 0.42;

/** A Kohen, a Yisrael (or Levi) in his own clothes, or the Kohen Gadol in the garments he has on now. */
/** 'plain': white clothes without an avnet, of one who works in the Mikdash and isn't at the avodah (scenario/avtinas.ts). */
export type OwnDress = 'kohen' | 'yisrael' | 'plain' | KgGarb;
/** The white clothes of Beit Avtinas, on him and on the others there. */
export const PLAIN = { cloth: 0xefe9dc, sash: 0xb7a888, size: 1 };
/** The cloth of the sleeves. The me'il has none (Rambam Klei HaMikdash 9:3): in gold the ketonet's white sleeves show. */
const SLEEVE: Record<OwnDress, number> = { kohen: 0xf4f0e6, gold: 0xf4f0e6, white: 0xf4f0e6, chol: 0x5a4a3c, yisrael: 0xb8a98c, plain: 0xefe9dc };

/**
 * The player's own body, the same people as those round him: a Kohen in his white garments, the Kohen
 * Gadol (the same man as seen from outside) in gold, in white or in his own clothes, or a Yisrael in his. It is seen looking down, walks in step with the player and casts a shadow. When a hand
 * is to do something (scenario/hands.ts, OwnHand) its arm bends there, so the hands holding the knife, the
 * rope or a vessel are always this body's, with its sleeves. The head is folded away: the camera is in it.
 */
export class PlayerBody {
  readonly root = new Object3D();
  private bodies = new Map<OwnDress, Person>();
  private p: Person | null = null;
  private dir = new Vector3();
  private last = new Vector3();
  private lean = 0;
  /** In plain clothes, in the workroom, he looks straight down at his work for long (the collar would be seen). */
  private bends = false;

  constructor() {
    this.root.name = 'player-body';
  }

  dress(as: OwnDress): void {
    this.bends = as === 'plain';
    let p = this.bodies.get(as);
    if (!p) {
      const kg = as !== 'kohen' && as !== 'yisrael' && as !== 'plain';
      p = kg ? new Person('kohen', 778, false, 'kohen-elder') : as === 'plain' ? new Person('levi', 4, false, 'kohen-young', { ...PLAIN, face: KEEPS }) : new Person(as as 'kohen' | 'yisrael', 4, false, as === 'kohen' ? 'kohen-young' : 'yisrael-man', { face: KEEPS }); // (the skin of the hands you see, wearOwn)
      if (kg && p.available) {
        this.root.add(p.root);
        dressKohenGadol(p, as, this.root, true);
      }
      p.looksAtYou = false;
      p.play('Idle_Loop', 0);
      this.bodies.set(as, p);
    }
    if (p === this.p) return;
    this.p?.root.removeFromParent();
    this.p = p;
    if (p.available) this.root.add(p.root);
    wearOwn(skinColor(as === 'kohen' || as === 'plain' ? 'kohen-young' : as === 'yisrael' ? 'yisrael-man' : 'kohen-elder'), SLEEVE[as]);
  }

  /** The places his hands are to be now. */
  private wanted(): Partial<Record<1 | -1, OwnHand>> {
    const out: Partial<Record<1 | -1, OwnHand>> = {};
    for (const h of ownHands) {
      let o: Object3D | null = h;
      let inHand = !h.carried;
      while (o && o.visible && o.parent) {
        o = o.parent;
        inHand ||= o.name === 'hands';
      }
      if (inHand && o?.visible && (o as { isScene?: boolean }).isScene) out[h.side] = h;
      else if (h.carried) h.carries?.position.set(0, 0, 0); // put down: in its own place again
    }
    return out;
  }

  get busy(): boolean {
    const w = this.wanted();
    return !!(w[1] || w[-1]);
  }

  /** The last thing in the frame, when the camera and what the hands hold are in their places. */
  update(dt: number, feet: Vector3, camera: Camera, stoop = 0, over?: Vector3): void {
    const p = this.p;
    if (!p?.available) return;
    const want = this.wanted();
    const busy = !!(want[1] || want[-1]);
    this.lean += ((busy ? 1 : 0) - this.lean) * Math.min(1, dt * 6);
    camera.getWorldDirection(this.dir);
    const down = -this.dir.y;
    this.dir.y = 0;
    if (this.dir.lengthSq() > 1e-4) {
      this.dir.normalize();
      p.face((Math.atan2(-this.dir.z, this.dir.x) * 180) / Math.PI);
    } else this.dir.set(Math.cos(p.root.rotation.y), 0, -Math.sin(p.root.rotation.y));
    const at = new Vector3();
    if (cinema.own) camera.getWorldPosition(at).y -= EYE_HEIGHT; // kneeling: what is under the floor isn't seen
    else {
      at.copy(feet).y -= stoop; // bent to a thing that stands low
      if (over) at.add(over);
    }
    // bent toward what he does, the neck staying under the eye
    const bend = cinema.own ? 0.28 + Math.max(0, down) * 0.35 : Math.max(0, down) * 0.4 * this.lean;
    // (looking straight down he draws his neck back and down, out of his own sight)
    const steep = this.bends ? Math.max(0, Math.min(1, (down - 0.6) / 0.3)) : 0;
    const back = BACK + (BACK_BUSY + 0.14 * steep - BACK) * (cinema.own ? 1 : this.lean);
    const neck = cinema.own ? EYE_HEIGHT - UNDER_EYE : NECK;
    at.addScaledVector(this.dir, -back - Math.sin(bend) * NECK);
    at.y += neck - 0.2 * steep - Math.cos(bend) * NECK;
    const moved = at.distanceTo(this.last);
    this.last.copy(at);
    if (moved > 0.0005 && moved < Math.max(0.6, dt * 12) && !cinema.own) p.glide(at);
    else p.root.position.copy(at);
    p.root.rotation.z = -bend;
    for (const side of [1, -1] as const) {
      const h = want[side];
      p.put(side, h ? this.place(h) : null);
    }
    p.update(dt);
    p.afterAnimation(dt);
    for (const side of [1, -1] as const) {
      const h = want[side];
      if (h && p.palmOf(side, h.real.at) && p.turnOf(side, h.real.turn)) h.real.at.sub(PALM.clone().applyQuaternion(h.real.turn));
      const thing = h?.carries;
      const held = thing?.parent && p.palmOf(side, new Vector3(), h!.round ? 'fist' : 'palm');
      if (!h || !thing?.parent || !held) continue;
      const to = h.localToWorld((h.round ? FIST : PALM).clone());
      thing.position.copy(thing.parent.worldToLocal(held)).sub(thing.parent.worldToLocal(to));
    }
    p.foldHead();
  }

  private place(h: OwnHand): HandAt {
    h.updateWorldMatrix(true, false);
    return {
      at: h.localToWorld(PALM.clone()),
      fingers: new Vector3(0, 0, -1).transformDirection(h.matrixWorld),
      palm: new Vector3(0, -1, 0).transformDirection(h.matrixWorld),
      pose: h.pose,
      round: h.round ? new Vector3(1, 0, 0).transformDirection(h.matrixWorld) : undefined,
    };
  }
}
