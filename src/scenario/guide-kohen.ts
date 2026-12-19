import { Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import { lang } from '../ui/i18n';
import { addPerson, Person } from '../world/people';
import type { ScenarioRunner } from './runner';

/**
 * An older Kohen of your beit av who walks beside you through the day and tells you, in his
 * own words, where to go next: the same thing the step card says, but from a person in the
 * world. He keeps a little behind you and to the side, so he never stands in the way of the
 * avodah (the player does every avodah), and he stays out of the Heichal (nobody is inside
 * while the ketoret is offered, Tamid 6:3) and away where others lead you (the people with
 * korbanot). Only the "go there" lines are his; pressing E is the card's business.
 */
const WHO: Label = { he: 'אלעזר, כהן ותיק מבית האב', en: 'Elazar, an older Kohen of your beit av' };
/** A Yisrael (on erev Pesach) has the head of his chaburah with him instead. */
const HEAD: Label = { he: 'יהודה, ראש החבורה', en: 'Yehudah, the head of the chaburah' };

export class GuideKohen {
  private p: Person | null = null;
  private t = 0;
  /** The last line he said, and when (seconds of game time). */
  private said = '';
  private saidAt = -99;
  private reminded = false;
  private clock = 0;
  /** The hint and since when it has been showing. */
  private hint = '';
  private hintSince = 0;
  private fwd = new Vector3();

  constructor(
    private life: Experience,
    private runner: ScenarioRunner,
    private ground: (x: number, z: number) => number,
    /** Steps where he stays away (others show the way there, like the people with korbanot). */
    private skip: (stepId: string) => boolean,
    /** Places he doesn't go (the Heichal). */
    private offLimits: (x: number, z: number) => boolean,
    /** Is a line being read aloud now? He waits for it. */
    private busy: () => boolean,
  ) {}

  private dress: 'kohen' | 'yisrael' = 'kohen';

  private person(): Person {
    if (!this.p) {
      this.p = addPerson(new Person(this.dress, this.dress === 'kohen' ? 55 : 260));
      this.p.ground = this.ground;
      this.p.speed = 4.5; // he keeps up with you
    }
    return this.p;
  }

  private hide(): void {
    if (this.p?.root.parent) this.p.root.removeFromParent();
  }

  /** A spot beside you, a little behind (where he walks), or further back (where he appears out of sight). */
  private beside(back: number): { x: number; z: number; y: number } | null {
    const me = this.runner.player.position;
    this.life.tools.hands.getWorldDirection(this.fwd).negate().setY(0).normalize();
    const f = this.fwd;
    for (const side of [2.4, -2.4]) {
      const x = me.x - f.x * back - f.z * side;
      const z = me.z - f.z * back + f.x * side;
      const y = this.ground(x, z);
      if (!Number.isNaN(y) && Math.abs(y - (me.y - this.eyeDrop())) < 1.5 && !this.offLimits(x, z)) return { x, z, y };
    }
    return null;
  }

  /** The player's position is at the eye or at the feet, depending on the controller: measure it. */
  private eyeDrop(): number {
    const me = this.runner.player.position;
    const g = this.ground(me.x, me.z);
    return Number.isNaN(g) ? 0 : me.y - g;
  }

  update(dt: number): void {
    this.clock += dt;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25; // no need to look every frame
    const s = this.runner.state;
    const me = this.runner.player.position;
    if (!s || s.finished || s.watching || !(s.role.serves || s.role.id === 'yisrael') || this.skip(s.step.id) || this.offLimits(me.x, me.z)) {
      this.hide();
      return;
    }
    const dress = s.role.serves ? 'kohen' : 'yisrael';
    if (dress !== this.dress) {
      this.dispose();
      this.dress = dress;
    }
    const p = this.person();
    const my = me.y - this.eyeDrop();
    // walk along: appear out of sight if he was left behind (another floor, through a gate)
    const d = p.root.parent ? Math.hypot(p.root.position.x - me.x, p.root.position.z - me.z) : Infinity;
    if (!p.root.parent || d > 22 || Math.abs(p.root.position.y - my) > 2.5 || this.offLimits(p.root.position.x, p.root.position.z)) {
      const at = this.beside(5);
      if (!at) return this.hide();
      p.place(at.x, at.y, at.z, 0);
      if (!p.root.parent) this.life.scene.add(p.root);
    } else if (d > 4.5) {
      const at = this.beside(1);
      if (at) void p.walkTo(at.x, at.z);
    } else p.faceTowards(me.x, me.z);
    this.talk(s.step.id, p);
  }

  /** Say the step's "go there" line when it changes, and once more if you seem lost. */
  private talk(stepId: string, p: Person): void {
    const s = this.runner.state!;
    const h = s.sub?.hint;
    const label = h ? (typeof h === 'function' ? h() : h) : null;
    const text = label ? label[lang()] : '';
    if (text !== this.hint) {
      this.hint = text;
      this.hintSince = this.clock;
      this.reminded = false;
    }
    // only where to go: what to press is the card's (a person doesn't say "press E")
    if (!label || /\bE\b|לחצו|press|click|לחיצה/i.test(text)) return;
    if (this.runner.talk.open || this.busy() || this.clock - this.saidAt < 5) return;
    const w = this.runner.where();
    const me = this.runner.player.position;
    const far = !w || Math.hypot(w.x - me.x, w.z - me.z) > 8;
    let line: Label | null = null;
    if (text !== this.said && this.clock - this.hintSince > 0.6) line = label;
    else if (text === this.said && !this.reminded && far && this.clock - this.hintSince > 45) {
      this.reminded = true;
      line = { he: `זוכר? ${label.he}`, en: `Remember? ${label.en}` };
    }
    if (!line) return;
    this.said = text;
    this.saidAt = this.clock;
    p.faceTowards(me.x, me.z);
    p.raiseHand(true);
    const yisrael = this.dress === 'yisrael';
    void this.runner.talk.say({ who: yisrael ? HEAD : WHO, icon: yisrael ? '🧔' : '🧓', text: line }).then(() => p.raiseHand(false));
    void stepId;
  }

  dispose(): void {
    this.hide();
    this.p?.remove();
    this.p = null;
  }
}
