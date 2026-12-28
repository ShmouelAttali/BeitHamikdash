import { Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import type { CharacterState } from '../engine/physics/world';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import { lang } from '../ui/i18n';
import { addPerson, people, Person } from '../world/people';
import { hitBox } from './models';
import type { ScenarioRunner, Spot, Sub } from './runner';
import type { Line } from './talk';
import { keys } from './ui';

/**
 * An older Kohen of your beit av who goes with you through the day and helps.
 *
 * - He leads: he walks ahead to the next place, stops and waits when you fall behind, and
 *   stands beside it when you come. Where the way isn't straight (a gate, the kevesh from the
 *   side) he stays with you and points there.
 * - You can ask him (look at him and press E, or H from anywhere, or the button on the step
 *   card): where to go, what to do now, and why (the step's own "what happens here").
 * - He notices: he calls you back if you wander off, comes to show you the thing if you stand
 *   by it for a while, and has a good word when a step is done.
 *
 * The player does every avodah; he only shows and tells. He stays out of the Heichal (nobody is
 * inside while the ketoret is offered, Tamid 6:3) and away where others lead you (the people
 * with korbanot). On erev Pesach the head of the chaburah does all this instead.
 */
const L = (he: string, en: string): Label => ({ he, en });

const WHO: Label = { he: 'אלעזר, כהן ותיק מבית האב', en: 'Elazar, an older Kohen of your beit av' };
const HEAD: Label = { he: 'יהודה, ראש החבורה', en: 'Yehudah, the head of the chaburah' };
const NAME: Record<Dress, Label> = { kohen: { he: 'אלעזר', en: 'Elazar' }, yisrael: { he: 'יהודה', en: 'Yehudah' } };
const TALK_TO: Record<Dress, Label> = { kohen: { he: 'לדבר עם אלעזר', en: 'Talk to Elazar' }, yisrael: { he: 'לדבר עם יהודה', en: 'Talk to Yehudah' } };
const AWAY: Label = { he: 'מי שמלווה אתכם לא לידכם עכשיו', en: "The one who walks with you isn't here right now" };

// Every line here is recorded (scripts/build_voice.py finds the L pairs).
const SAY = {
  hello: L(
    'שלום! אני אלעזר, מבית האב שלכם. אלך איתכם היום ואראה לכם את הדרך. כשתרצו לשאול משהו, פשוט פנו אליי.',
    "Shalom! I am Elazar, of your beit av. I'll go with you today and show you the way. Whenever you want to ask something, just turn to me.",
  ),
  // "ishi Kohen Gadol" is how they spoke to him (Yoma 1:3)
  helloGadol: L(
    'אישי כהן גדול, אני אלעזר, מזקני הכהונה. אלך איתכם היום ואראה לכם את הדרך. כשתרצו לשאול משהו, פשוט פנו אליי.',
    "My master, Kohen Gadol, I am Elazar, of the elders of the Kohanim. I'll go with you today and show you the way. Whenever you want to ask something, just turn to me.",
  ),
  helloHead: L('אני הולך איתכם, ואראה לכם את הדרך. כשתרצו לשאול משהו, פשוט פנו אליי.', "I'm coming with you, and I'll show you the way. Whenever you want to ask something, just turn to me."),
  bye: L('תודה שהלכתם איתי היום. עבדתם יפה, והייתה לי שמחה ללכת לצדכם.', 'Thank you for walking with me today. You did well, and it was a joy to go beside you.'),
  ask: L('במה אעזור לכם?', 'How can I help you?'),
  follow: L('בואו אחריי, זה לכאן.', "Come with me, it's this way."),
  there: L('זה שם, איפה שאני מצביע. נלך יחד.', "It's over there, where I'm pointing. We'll go together."),
  here: L('הגענו, זה כאן.', "We're here, this is the place."),
  nowhere: L('עכשיו לא צריך ללכת לשום מקום. חכו רגע וראו.', "There's nowhere to go right now. Wait a moment and watch."),
  back: L('לא לשם! בואו איתי, זה לכאן.', "Not that way! Come with me, it's over here."),
  help: L('רוצים עזרה? זה כאן, איפה שאני מצביע.', "Would you like some help? It's here, where I'm pointing."),
};
const PRAISE: Label[] = [
  L('יפה מאוד! בזריזות, כמו שצריך.', 'Very good! Quick and careful, just as it should be.'),
  L('יישר כוח!', 'Yishar koach!'),
  L('כל הכבוד. ככה עושים את זה.', "Well done. That's how it is done."),
  L('זריזים מקדימים למצוות. יפה!', 'The eager are early to do mitzvot. Lovely!'),
  L('עשיתם את זה בנחת ובכוונה. יפה.', 'You did that calmly and with all your heart. Lovely.'),
];

/** A hint without its "press E" (a person doesn't say that). scripts/build_voice.py does the same. */
export function withoutPress(l: Label): Label {
  const he = l.he.replace(/[,.:]?\s*ו?לחצו E(?![A-Za-z])/g, '').trim().replace(/^כדי /, '');
  const en = l.en.replace(/[,.:]?\s*(?:\band )?\b[Pp]ress E(?![A-Za-z])/g, '').trim().replace(/^to /, '');
  return { he, en: en.slice(0, 1).toUpperCase() + en.slice(1) };
}

type Dress = 'kohen' | 'yisrael';
interface XZ {
  x: number;
  z: number;
}
const dist = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

/** He walks like the player does: round corners, up steps, not through walls. */
const BODY = { radius: 0.5, height: 3.7, maxStep: 1.2, maxDrop: 1.3 };
const WALK = 4.7;
const HURRY = 6.5;
/** How far ahead he goes before he waits, and how near you come before he goes on. */
const AHEAD = 8;
const CAUGHT_UP = 5;
/** Seconds standing by the thing before he comes to help, and far from it before he reminds. */
const STUCK = 25;
const LOST = 45;

export class GuideKohen {
  private p: Person | null = null;
  private dress: Dress = 'kohen';
  private body: CharacterState = { position: new Vector3(), vy: 0, grounded: true, surface: 'stone' };
  private yaw = 0;
  private t = 0;
  private clock = 0;

  /** Where he is walking to, and how fast. */
  private goal: XZ | null = null;
  private speed = WALK;
  /** He is ahead and has stopped for you. */
  private waiting = false;
  private waitingSince = 0;
  /** No nearer to his goal since when: then he gives the way up for a while and stays with you. */
  private nearest = Infinity;
  private nearestAt = 0;
  private blockedUntil = 0;
  /** How long he has been far from you. */
  private lag = 0;

  /** What he points at until when, or is beckoning. */
  private pointing: { at: Vector3; until: number } | null = null;
  private beckonUntil = 0;

  /** The thing to do now, and how long it has been so (not counting talk). */
  private sub: Sub | null = null;
  private subAge = 0;
  private stand: XZ | null = null;
  private crowded = false;
  private helped = 0;
  private reminded = false;
  private shown = false;
  /** The nearest you have been to it, how long you have been going away from it, and the last call. */
  private best = Infinity;
  private away = 0;
  private calls = 0;
  private calledAt = -99;

  /** The last "go there" line he said, the one showing now and since when. */
  private said = '';
  private saidAt = -99;
  private hint = '';
  private hintSince = 0;

  /** His own talking: a newer talk ends an older one. */
  private speech = 0;
  private speaking = false;
  private greeted = true;
  private stepsDone = 0;
  private praised = 0;

  private v = new Vector3();
  private w = new Vector3();
  private probe: CharacterState = { position: new Vector3(), vy: 0, grounded: true, surface: 'stone' };

  constructor(
    private life: Experience,
    private runner: ScenarioRunner,
    /** Steps where he stays away (others show the way there, like the people with korbanot). */
    private skip: (stepId: string) => boolean,
    /** Places he doesn't go (the Heichal). */
    private offLimits: (x: number, z: number) => boolean,
    /** Is a line being read aloud now? He waits for it. */
    private busy: () => boolean,
    private note: (text: Label) => void,
  ) {}

  /** His name while he is with you (and can be asked), else null. */
  get name(): Label | null {
    return this.here ? NAME[this.dress] : null;
  }

  private get here(): boolean {
    return !!this.p?.root.parent;
  }

  /** A scenario begins: from its start he says who he is. */
  newRun(fromStart: boolean): void {
    this.hush();
    this.hide();
    this.greeted = !fromStart;
    this.stepsDone = this.praised = 0;
    this.said = this.hint = '';
    this.sub = null;
  }

  // ---------- where he is ----------

  private person(): Person {
    if (!this.p) {
      const p = (this.p = addPerson(new Person(this.dress, this.dress === 'kohen' ? 55 : 260)));
      p.root.name = 'guide-kohen';
      p.play('Idle_Loop', 0); // hands free, not folded
      const hit = hitBox(1.7, 4, 1.7);
      hit.position.y = 2;
      p.root.add(hit);
      this.life.interactions.register({
        object: hit,
        label: TALK_TO[this.dress],
        range: 11,
        enabled: () => this.here && !this.runner.talk.open,
        use: () => void this.ask(),
      });
      this.hit = hit;
    }
    return this.p;
  }
  private hit: ReturnType<typeof hitBox> | null = null;

  private hide(): void {
    this.p?.root.removeFromParent();
    this.goal = this.pointing = null;
    this.waiting = false;
    this.beckonUntil = 0;
  }

  /** The player's feet. (The position is at the eye or the feet, depending on the controller: measure it.) */
  private feet(): number {
    const me = this.runner.player.position;
    const g = this.runner.player.physics.groundAt(me.x, me.z, me.y + 0.5);
    return g === -Infinity ? me.y : g;
  }

  /** Walk in thought from `from` towards `to`, at most `far` amot: does he get there (or that far along)? */
  private clear(from: Vector3, to: XZ, far = 60): boolean {
    const st = this.probe;
    const q = st.position.copy(from);
    st.vy = 0;
    st.grounded = true;
    const start = dist(q, to);
    const want = Math.max(0, start - far);
    const n = Math.ceil(Math.min(start, far) / 0.7) + 2;
    for (let i = 0; i < n; i++) {
      const d = dist(q, to);
      if (d <= want + 0.7) return true;
      const s = Math.min(0.7, d) / d;
      this.runner.player.physics.move(st, (to.x - q.x) * s, (to.z - q.z) * s, 0.05, BODY);
      if (this.offLimits(q.x, q.z)) return false;
      if (d - dist(q, to) < 0.12) return false;
    }
    return dist(q, to) <= want + 0.9;
  }

  /** Does someone else stand there already? */
  private taken(at: XZ, room = 1.4): boolean {
    const y = this.runner.player.position.y;
    for (const p of people) {
      const o = p.root;
      if (p !== this.p && o.parent && dist(o.position, at) < room && Math.abs(o.position.y - y) < 6) return true;
    }
    return false;
  }

  /** A free spot by the player: ahead and to the side (where you see him), or `behind` (out of sight). */
  private beside(behind = false): XZ | null {
    const me = this.w.copy(this.runner.player.position).setY(this.feet()).clone();
    const f = this.v.copy(this.life.gaze).setY(0).normalize();
    const spots: [number, number][] = behind ? [[-5, 2.4], [-5, -2.4], [-2.5, 2.4], [-2.5, -2.4], [-3, 0]] : [[2.6, 2.3], [2.6, -2.3], [0.5, 2.6], [0.5, -2.6], [-2, 2.2], [-2, -2.2], [-4, 2.5], [-4, -2.5], [-4.5, 0]];
    for (const [a, s] of spots) {
      const at = { x: me.x + f.x * a - f.z * s, z: me.z + f.z * a + f.x * s };
      if (!this.offLimits(at.x, at.z) && !this.taken(at) && this.clear(me, at)) return at;
    }
    return null;
  }

  /** Where he stands at the next place: beside the player's spot, out of the way of the thing itself. */
  private standAt(w: Spot): XZ | null {
    if (this.stand || this.crowded) return this.stand;
    // others stand there already (the memuneh in the circle of the payis): he stays by you
    if (this.taken(w, 1)) {
      this.crowded = true;
      return null;
    }
    const look = this.look();
    const me = this.runner.player.position;
    const d = this.v.set((look?.x ?? w.x) - w.x, 0, (look?.z ?? w.z) - w.z);
    if (d.length() < 0.5) d.set(w.x - me.x, 0, w.z - me.z);
    if (d.length() < 0.5) d.copy(this.life.gaze).setY(0);
    d.normalize();
    const from = new Vector3(w.x, w.y, w.z);
    const { x: dx, z: dz } = d;
    for (const [a, s] of [[0.4, 2.5], [0.4, -2.5], [-1, 2.3], [-1, -2.3], [-2.4, 1.2], [-2.4, -1.2]]) {
      const at = { x: w.x + dx * a - dz * s, z: w.z + dz * a + dx * s };
      if (!this.offLimits(at.x, at.z) && !this.taken(at) && this.clear(from, at)) return (this.stand = at);
    }
    this.crowded = true; // no room beside it: he stays by you
    return null;
  }

  private look(): Vector3 | null {
    const l = this.runner.state?.sub?.look;
    return (typeof l === 'function' ? l() : l) ?? null;
  }

  /** What to point at now: the thing itself when near, else the place (a little above its floor). */
  private aim(): Vector3 | null {
    const w = this.runner.where();
    const look = this.look();
    if (look && (!w || dist(w, this.runner.player.position) < 14)) return look.clone();
    return w ? new Vector3(w.x, w.y + 2, w.z) : null;
  }

  private point(seconds: number): void {
    const at = this.aim();
    if (at) this.pointing = { at, until: this.clock + seconds };
  }

  update(dt: number): void {
    this.clock += dt;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.25; // no need to think every frame
      this.think(0.25);
    }
    if (this.here) this.act(dt);
  }

  /** A few times a second: is he here, where does he go, has he something to say. */
  private think(dt: number): void {
    const s = this.runner.state;
    const me = this.runner.player.position;
    if (s?.finished && this.here && this.speaking) return; // saying goodbye
    if (!s || s.finished || s.watching || !(s.role.serves || s.role.id === 'yisrael') || this.skip(s.step.id) || this.offLimits(me.x, me.z)) {
      if (this.speaking) this.hush();
      this.hide();
      return;
    }
    const dress: Dress = s.role.serves ? 'kohen' : 'yisrael';
    if (dress !== this.dress) {
      this.dispose();
      this.dress = dress;
    }
    const p = this.person();
    if (s.sub !== this.sub) {
      this.sub = s.sub;
      this.stand = null;
      this.crowded = false;
      this.subAge = this.helped = this.calls = this.away = 0;
      this.reminded = this.shown = this.waiting = false;
      this.best = this.nearest = Infinity;
      this.blockedUntil = 0;
      this.pointing = null;
    }
    const at = this.body.position;
    const d = this.here ? dist(at, me) : Infinity;
    // he can't get to you (round a corner, down from the kevesh)
    this.lag = d > 11 ? this.lag + dt : 0;
    // left behind (another floor, through a gate, you ran): he comes up from behind, out of your sight
    if (d > 24 || this.lag > (this.waiting ? 12 : 5) || Math.abs(at.y - me.y) > 7 || this.offLimits(at.x, at.z)) {
      const spot = this.beside(true);
      if (!spot) return this.hide();
      const y = this.runner.player.physics.groundAt(spot.x, spot.z, this.feet() + 1.3);
      at.set(spot.x, y === -Infinity ? this.feet() : y, spot.z);
      this.body.vy = this.lag = 0;
      p.place(at.x, at.y, at.z, 0);
      p.faceTowards(me.x, me.z);
      this.yaw = p.root.rotation.y;
      this.goal = null;
      this.waiting = false;
      if (!p.root.parent) this.life.scene.add(p.root);
    }
    this.plan();
    this.speakUp(dt);
  }

  /** Where to walk. */
  private plan(): void {
    const me = this.runner.player.position;
    const at = this.body.position;
    const w = this.runner.where();
    const d = dist(at, me);
    this.speed = WALK;
    if (cinema.active) return void (this.goal = null);
    // while he talks he stays with you
    if (this.speaking) {
      if (d > 7) this.goal = this.beside();
      else if (d < 5) this.goal = null;
      return;
    }
    const mine = w ? dist(w, me) : 0;
    const to = w && this.clock > this.blockedUntil ? this.standAt(w) : null;
    if (to) {
      const left = dist(at, to);
      if (left < 0.6) {
        this.goal = null;
        this.waiting = false;
        // you have come: he shows you the thing
        if (!this.shown && mine < 6 && this.sub?.target) {
          this.shown = true;
          this.point(4);
        } else if (mine > 12) this.wait();
        return;
      }
      if (this.waiting && d > CAUGHT_UP && left < mine) return this.wait();
      if (left < mine && d > AHEAD) return this.wait();
      if (this.goal === this.stand || this.clear(at, to, 10)) {
        this.waiting = false;
        this.speed = left > mine - 2 ? HURRY : WALK;
        this.go(to);
        return;
      }
      this.blockedUntil = this.clock + 1.5; // look again in a moment
    }
    this.waiting = false;
    if (this.goal === this.stand) this.goal = null;
    // with you, on the way or while there is nowhere to go
    if (d > 5.5 || d < 1.4) {
      const spot = this.beside();
      if (d > 8) this.speed = HURRY;
      if (spot) this.go(spot);
    } else if (w && mine > 10 && !this.goal && !this.pointing && Math.floor(this.clock / 9) !== Math.floor((this.clock - 0.25) / 9)) this.point(3);
  }

  private go(to: XZ): void {
    if (this.goal !== to) {
      if (!this.goal || dist(this.goal, to) > 3) {
        this.nearest = Infinity;
        this.nearestAt = this.clock;
      }
      this.goal = to;
    }
  }

  /** Stopped ahead of you: he turns round, and after a while beckons. */
  private wait(): void {
    this.goal = null;
    if (!this.waiting) {
      this.waiting = true;
      this.waitingSince = this.clock;
    }
    const n = this.clock - this.waitingSince;
    if (n > 2 && this.clock > this.beckonUntil + 6) this.beckonUntil = this.clock + 2.4;
  }

  /** Every frame: walk, turn, point. */
  private act(dt: number): void {
    const p = this.p!;
    const at = this.body.position;
    const me = this.runner.player.position;
    // you bend down to do something, and your eyes come right up to him: he is not to fill the view
    p.root.visible = !(cinema.own && dist(this.life.eye, at) < 1.6);
    let face: XZ = me;
    if (this.goal) {
      const left = dist(at, this.goal);
      if (left < 0.25) this.goal = null;
      else {
        const v = this.v.set(this.goal.x - at.x, 0, this.goal.z - at.z).divideScalar(left);
        // round you, not through you
        const dx = at.x - me.x;
        const dz = at.z - me.z;
        const near = Math.hypot(dx, dz);
        if (near < 2 && near > 0.01 && dx * v.x + dz * v.z < 0) {
          const side = Math.sign(dx * -v.z + dz * v.x) || 1;
          v.addScaledVector(this.w.set(-v.z * side, 0, v.x * side), 1.3 * (1.6 - near * 0.5)).normalize();
        }
        const step = Math.min(left, this.speed * Math.min(dt, 0.1));
        const x0 = at.x;
        const z0 = at.z;
        this.runner.player.physics.move(this.body, v.x * step, v.z * step, dt, BODY);
        if (this.offLimits(at.x, at.z)) {
          at.x = x0;
          at.z = z0;
          this.goal = null;
        }
        face = { x: at.x + v.x, z: at.z + v.z };
        if (Math.hypot(at.x - x0, at.z - z0) > 0.001) face = { x: at.x + (at.x - x0) * 100, z: at.z + (at.z - z0) * 100 };
        p.glide(at);
        // not getting there (something in the way): he stays with you for a while, then looks again
        if (left < this.nearest - 0.3) {
          this.nearest = left;
          this.nearestAt = this.clock;
        } else if (this.clock - this.nearestAt > 1.5) {
          this.goal = null;
          this.nearest = Infinity;
          this.blockedUntil = this.clock + 5;
        }
      }
    }
    if (this.pointing && this.clock > this.pointing.until) this.pointing = null;
    if (this.pointing && !this.goal) {
      const a = this.pointing.at;
      face = a;
      const pitch = Math.atan2(a.y - (at.y + 3), Math.max(1, dist(a, at)));
      p.hands('open');
      p.gesture([['RightArm', Math.max(0.8, Math.min(2.4, 1.5 + pitch))]]);
    } else if (this.clock < this.beckonUntil && !this.goal) {
      p.gesture([['RightArm', 1.9], ['RightForeArm', 0.7 + Math.sin(this.clock * 7) * 0.45]]);
    } else {
      p.gesture(null);
      p.hands('relaxed');
    }
    const want = Math.atan2(-(face.z - at.z), face.x - at.x);
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 6);
    p.face((this.yaw * 180) / Math.PI);
  }

  // ---------- what he says ----------

  private line(text: Label, say?: Label): Line {
    const yisrael = this.dress === 'yisrael';
    return { who: yisrael ? HEAD : WHO, icon: yisrael ? '🧔' : '🧓', text, say, by: this.p };
  }

  /** The hint as he says it: what to press shows in the bubble, but isn't read. */
  private hintLine(before?: Label, asked = false): Line | null {
    const h = this.runner.state?.sub?.hint;
    const l = h ? (typeof h === 'function' ? h() : h) : null;
    if (!l) return null;
    const b = (k: 'he' | 'en') => (before ? `${before[k]} ` : '') + keys(l[k]);
    return { ...this.line({ he: b('he'), en: b('en') }, withoutPress(l)), echo: !before && !asked };
  }

  /** Say these, one after the other, unless someone else begins to talk. */
  private async say(...lines: (Line | null)[]): Promise<void> {
    const id = ++this.speech;
    this.speaking = true;
    this.saidAt = this.clock;
    if (!this.pointing) this.p?.play('Idle_Talking_Loop');
    for (const l of lines) {
      if (!l) continue;
      await this.runner.talk.say(l);
      if (id !== this.speech) return;
      if (this.runner.talk.open) break;
    }
    this.quiet();
  }

  private quiet(): void {
    this.speaking = false;
    this.saidAt = this.clock;
    this.p?.play('Idle_Loop');
  }

  /** Stop talking at once. */
  private hush(): void {
    if (!this.speaking) return;
    this.speech++;
    this.runner.talk.close();
    this.quiet();
  }

  /** Has he something to say by himself? */
  private speakUp(dt: number): void {
    const s = this.runner.state!;
    const me = this.runner.player.position;
    const h = s.sub?.hint;
    const label = h ? (typeof h === 'function' ? h() : h) : null;
    const text = label ? label[lang()] : '';
    if (text !== this.hint) {
      this.hint = text;
      this.hintSince = this.clock;
    }
    if (this.runner.talk.open || this.busy() || cinema.active || !this.runner.player.enabled) return;
    this.subAge += dt;
    if (!this.greeted) {
      if (this.subAge < 0.5) return;
      this.greeted = true;
      void this.say(this.line(this.dress === 'yisrael' ? SAY.helloHead : s.role.id === 'kohenGadol' ? SAY.helloGadol : SAY.hello));
      return;
    }
    if (!label || this.clock - this.saidAt < (text !== this.said ? 1.2 : 4)) return;
    const w = this.runner.where();
    const d = w ? dist(w, me) : 0;
    const far = !w || d > 8;
    const press = /\bE\b/.test(label.en);
    // where to go next: once, when it changes (what to do right here he shows with his hand)
    if (text !== this.said && this.clock - this.hintSince > 0.6 && (!press || (w && far))) {
      this.said = text;
      this.point(3);
      void this.say(this.hintLine());
      return;
    }
    if (!w) return;
    // going away from it although the way is open
    this.best = Math.min(this.best, d);
    this.away = d > this.best + 14 ? this.away + dt : 0;
    if (this.away > 2 && this.calls < 2 && this.clock - this.calledAt > 25) {
      this.away = 0;
      this.best = d;
      if (this.clear(this.w.copy(me).setY(this.feet()).clone(), w, 45)) {
        this.calls++;
        this.calledAt = this.clock;
        this.point(4);
        void this.say(this.line(SAY.back));
        return;
      }
    }
    // standing by it and not doing it
    if (s.sub?.target && d < 10 && this.subAge > STUCK + this.helped * 40 && this.helped < 2) {
      this.helped++;
      this.point(9);
      void this.say(this.line(SAY.help), this.hintLine());
    } else if (far && !this.reminded && this.subAge > LOST) {
      this.reminded = true;
      this.point(4);
      void this.say(this.hintLine({ he: 'זוכרים?', en: 'Remember?' }));
    }
  }

  /** The player turns to him: what would you like to know? */
  async ask(): Promise<void> {
    const s = this.runner.state;
    if (!s || !this.here) return this.note(AWAY);
    if (cinema.active || (this.runner.talk.open && !this.speaking)) return; // someone else is talking
    this.hush();
    const id = ++this.speech;
    this.speaking = true;
    this.pointing = null;
    const a = await this.runner.talk.ask(this.line(SAY.ask), [
      { id: 'where', label: { he: 'לאן הולכים?', en: 'Where do we go?' } },
      { id: 'what', label: { he: 'מה עושים עכשיו?', en: 'What do I do now?' } },
      { id: 'why', label: { he: 'למה עושים את זה?', en: 'Why do we do this?' } },
      { id: 'no', label: { he: 'שום דבר, תודה', en: 'Nothing, thank you' } },
    ]);
    if (id !== this.speech) return;
    if (a === 'no' || this.runner.talk.open || this.runner.state?.step !== s.step) return this.quiet();
    if (a === 'why') {
      const st = s.part ?? s.step;
      const src = (k: 'he' | 'en') => `${st.about[k]}<br><small>📜 ${st.source[k]}</small>`;
      return this.say(this.line({ he: src('he'), en: src('en') }, st.about));
    }
    this.helped = 0; // he starts counting again
    this.subAge = 0;
    this.point(a === 'what' ? 8 : 5);
    if (a === 'what') return this.say(this.hintLine(undefined, true));
    const w = this.runner.where();
    const me = this.runner.player.position;
    this.blockedUntil = 0;
    const to = w && this.standAt(w);
    const l = !w ? SAY.nowhere : dist(w, me) < 5 ? SAY.here : to && this.clear(this.body.position, to, 10) ? SAY.follow : SAY.there;
    return this.say(this.line(l));
  }

  /** A step was played to its end: a good word, for every other one. Null if he has none. */
  praise(): Promise<void> | null {
    if (!this.here || this.stepsDone++ % 2 || cinema.active || dist(this.body.position, this.runner.player.position) > 14) return null;
    this.pointing = null;
    return this.say(this.line(PRAISE[this.praised++ % PRAISE.length]));
  }

  /** The scenario is over: he takes his leave (null if he isn't with you). */
  farewell(): Promise<void> | null {
    if (!this.here) return null;
    this.hush();
    this.goal = this.pointing = null;
    return this.say(this.line(SAY.bye));
  }

  private dispose(): void {
    this.hush();
    this.hide();
    if (this.hit) this.life.interactions.unregister(this.hit);
    this.p?.remove();
    this.p = this.hit = null;
  }
}
