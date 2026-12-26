import { Box3, Frustum, Group, MathUtils, Matrix4, Sphere, Vector3, type Camera } from 'three';
import { TRUMPET_LEAD } from '../engine/audio/music';
import { trumpetModel } from '../engine/tool-models';
import { addPerson, Person, type Cradle } from './people';
import { DUCHAN } from './measurements';
import type { Layout } from './temple';

/**
 * The two Kohanim with the silver trumpets. Whenever the trumpets sound and it is not the player
 * who blows, these two are seen blowing them: they lift the trumpets to their lips, blow, and
 * lower them again.
 *
 * Their place is by Ben Arza, "one at his right and one at his left" (Tamid 7:3), on the
 * Duchan's lowest step in front of him, so the row of the Levi'im does not hide them. The two trumpets on
 * the stand are for the player: there are never fewer than two, and more may be added (Arachin 2:5).
 *
 * ASSUMPTION: they wait there between the blasts too, holding their trumpets. In the Mishnah they
 * first blow on the table of the fats, west of the kevesh, and only then come to Ben Arza.
 */

export interface TrumpeterSpot {
  x: number;
  z: number;
  /** Degrees: 0 = east, 90 = north. */
  yaw: number;
}

type V3 = [number, number, number];
/** How the trumpet is held: its mouthpiece before him (see Cradle), and how far its bell is raised. */
interface Hold {
  at: V3;
  tilt: number;
}
/** Lowered: held by the mouthpiece before his chest, the other hand further along, the bell hanging down before him. */
const REST: Hold = { at: [0.42, 2.52, 0], tilt: -1.05 };
/** On its way up; from there it comes to his lips, and stays on them as his head moves (see Cradle.lips). */
const LIPS: Hold = { at: [0.42, 3.0, 0], tilt: 0.17 };
const LOOKS = ['kohen-mid', 'kohen-young'] as const;

const _frustum = new Frustum();
const _m = new Matrix4();
const _ball = new Sphere(new Vector3(), 2.5);

export class Trumpeters {
  readonly group = new Group();
  readonly people: Person[] = [];
  /** So that nobody walks through them, in their own place by the Duchan. */
  readonly colliders: Box3[] = [];
  private readonly home: TrumpeterSpot[];
  private cradles: Cradle[] = [];
  /** 0: lowered, 1: at the lips; and for how long they still blow. */
  private up = 0;
  private left = 0;
  /** How long the trumpets have been at the lips. */
  private blown = 0;
  private now: TrumpeterSpot[] = [];
  private next: TrumpeterSpot[] | null = null;

  constructor(L: Layout, private ground: (x: number, z: number) => number, benArza: { x: number; z: number }) {
    this.group.name = 'trumpeters';
    this.home = [-1, 1].map((side) => ({ x: L.xYisrael + DUCHAN.steps * DUCHAN.depth + 0.5, z: benArza.z + side * 1.5, yaw: 0 }));
    LOOKS.forEach((look, i) => {
      const p = addPerson(new Person('kohen', 71 + i, true, look));
      p.looksAtYou = false; // his eyes are on his trumpet
      const trumpet = new Group();
      const model = trumpetModel();
      model.position.y = -0.13; // (it is made lying on its bell)
      const ahead = new Group();
      ahead.rotation.y = Math.PI / 2; // the bell away from him
      ahead.add(model);
      trumpet.add(ahead);
      trumpet.traverse((o) => (o.userData.collision = 'none'));
      // the right hand by the mouthpiece and the left further along, holding it from both sides
      const cradle: Cradle = {
        at: [...REST.at],
        tilt: REST.tilt,
        right: { at: [0.2, -0.025, 0.021], fingers: [0, 1, 0], palm: [0, 0, -1], closed: true },
        left: { at: [0.42, -0.025, -0.021], fingers: [0, 1, 0], palm: [0, 0, 1], closed: true },
      };
      trumpet.userData.cradle = cradle;
      this.cradles.push(cradle);
      p.holdBoth(true);
      p.heldBoth = trumpet;
      this.people.push(p);
      this.group.add(p.root, trumpet);
    });
    this.place(this.home);
    for (const s of this.home) {
      const y = this.floor(s);
      this.colliders.push(new Box3(new Vector3(s.x - 0.5, y, s.z - 0.5), new Vector3(s.x + 0.5, y + 3.6, s.z + 0.5)));
    }
  }

  private floor(s: TrumpeterSpot): number {
    const y = this.ground(s.x, s.z);
    return Number.isNaN(y) ? 0 : y;
  }

  private place(spots: TrumpeterSpot[]): void {
    this.people.forEach((p, i) => p.place(spots[i].x, this.floor(spots[i]), spots[i].z, spots[i].yaw));
    this.now = spots;
    this.next = null;
  }

  /** They go to another place, or back by the Duchan (null), as soon as you look away from both places (or `now`). */
  standAt(spots: TrumpeterSpot[] | null, now = false): void {
    const to = spots ?? this.home;
    if (now) this.place(to);
    else this.next = to === this.now ? null : to;
  }

  /** Is any of these places in the picture, near enough to notice someone there? */
  private seen(spots: TrumpeterSpot[], camera: Camera): boolean {
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return spots.some((s) => {
      _ball.center.set(s.x, this.floor(s) + 1.8, s.z);
      return _ball.center.distanceTo(camera.position) < 90 && _frustum.intersectsSphere(_ball);
    });
  }

  /** Lift the trumpets now, and blow for `seconds` once they are at the lips (0: lower them). */
  blow(seconds: number): void {
    this.left = seconds > 0 ? TRUMPET_LEAD + seconds : 0;
  }

  /** Call before the people's own update, each frame. */
  update(dt: number, camera: Camera): void {
    if (this.next && !this.up && !this.left && !this.seen(this.now, camera) && !this.seen(this.next, camera)) this.place(this.next);
    this.left = Math.max(0, this.left - dt);
    this.up = MathUtils.clamp(this.up + (this.left > 0 ? dt : -dt) / TRUMPET_LEAD, 0, 1);
    const k = MathUtils.smoothstep(this.up, 0, 1);
    this.blown = this.up < 1 ? 0 : this.blown + dt;
    this.cradles.forEach((c, i) => {
      const { at, tilt } = LIPS;
      for (const a of [0, 1, 2] as const) c.at[a] = MathUtils.lerp(REST.at[a], at[a], k);
      c.lips = MathUtils.smoothstep(this.up, 0.45, 1);
      // blowing: his chest fills and presses the breath out, his head goes with it and the trumpet with
      // his head; the bell trembles a little. Each man in his own time
      const t = this.blown;
      const breath = (1 - Math.cos(t * 2.1 + i * 0.5 * Math.min(1, t))) * 0.5 * k;
      c.body = [['Spine02', -0.05 * breath], ['Spine01', -0.06 * breath], ['Head', -0.05 * breath, 0.04 * Math.sin(t * 0.9 + i) * Math.min(1, t) * k]];
      c.tilt = MathUtils.lerp(REST.tilt, tilt, k) + Math.sin(t * 23 + i * 2) * 0.004 * Math.min(1, t);
    });
  }
}

let current: Trumpeters | null = null;
export function setTrumpeters(t: Trumpeters): void {
  current = t;
}

/** The two Kohanim lift their trumpets and blow for `seconds` (0: they stop). */
export function trumpetersBlow(seconds: number): void {
  current?.blow(seconds);
}

/** Two other places for them to stand, or their own by the Duchan (null); see Trumpeters.standAt. */
export function trumpetersAt(spots: TrumpeterSpot[] | null, now = false): void {
  current?.standAt(spots, now);
}
