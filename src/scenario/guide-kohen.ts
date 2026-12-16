import { Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import { addPerson, Person } from '../world/people';
import type { ScenarioRunner } from './runner';

/**
 * An older Kohen of your beit av who shows you the way: while the place of the next thing to
 * do is far, he waits there, a little way toward you, and waves you over. Once you are close
 * he is gone, so he never stands in the way of the avodah (the player does every avodah).
 */
export class GuideKohen {
  private p: Person | null = null;
  private at = new Vector3(NaN, 0, NaN);
  private t = 0;

  constructor(
    private life: Experience,
    private runner: ScenarioRunner,
    private ground: (x: number, z: number) => number,
    /** Steps where he stays away (others show the way there, like the people with korbanot). */
    private skip: (stepId: string) => boolean = () => false,
  ) {}

  private person(): Person {
    if (!this.p) {
      this.p = addPerson(new Person('kohen', 55));
      this.p.ground = this.ground;
    }
    return this.p;
  }

  private hide(): void {
    if (this.p?.root.parent) this.p.root.removeFromParent();
    this.at.set(NaN, 0, NaN);
  }

  update(dt: number): void {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25; // no need to look every frame
    const s = this.runner.state;
    const w = this.runner.where();
    const me = this.runner.player.position;
    if (!s || s.finished || s.watching || !s.role.serves || !w || this.skip(s.step.id) || this.runner.talk.open) return this.hide();
    const d = Math.hypot(w.x - me.x, w.z - me.z);
    if (d < 12) return this.hide();
    // beside the spot, a little toward you, so he doesn't hide what is there
    const ux = (me.x - w.x) / d;
    const uz = (me.z - w.z) / d;
    const x = w.x + ux * 1.5 - uz * 2.5;
    const z = w.z + uz * 1.5 + ux * 2.5;
    const moved = Math.hypot(x - this.at.x, z - this.at.z);
    const p = this.person();
    if (!(moved < 4)) {
      const y = this.ground(x, z);
      // not inside a wall, and on the same floor as the spot
      if (Number.isNaN(y) || (Number.isFinite(w.y) && Math.abs(y - w.y) > 2)) return this.hide();
      p.place(x, y, z, 0);
      this.at.set(x, y, z);
      if (!p.root.parent) this.life.scene.add(p.root);
    }
    p.faceTowards(me.x, me.z);
    // he waves while you are far, and lowers his hand as you come
    p.raiseHand(d > 14);
  }

  dispose(): void {
    this.hide();
    this.p?.remove();
    this.p = null;
  }
}
