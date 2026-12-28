import { Box3, Group, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, Vector3 } from 'three';
import type { Experience } from './experience';
import type { Label } from './interact';
import { TrumpetGame } from './trumpet-game';
import { fireParticles, emberParticles, smokeParticles } from './fx/particles';
import { smokeInHall } from './fx/shafts';
import { kafModel, kuzModel, machtaModel, stand, trumpetModel } from './tool-models';
import type { Tool } from './tools';
import { haptics } from './haptics';

/**
 * Things to do in the Temple, built on take-and-use tools:
 *  - Ketoret: coals in the silver machta from the outer Mizbeach, spread on the
 *    golden Mizbeach, then the kaf of ketoret on top (Tamid 5:5, 6:2–3).
 *  - Hatavat HaNeirot: clean and relight the seven lamps of the Menorah with oil (Tamid 3:9, 6:1).
 *  - Chatzotzrot: blow tekiah–teruah–tekiah on a silver trumpet (Tamid 7:3).
 *
 * Tool resting places come from `anchor:tool-<id>` objects in the world if the
 * model has them; otherwise sensible spots next to the vessels.
 */

export interface GuideStep {
  activity: Label;
  step: Label;
}

export class Guide {
  current: GuideStep | null = null;
  onStep?: (s: GuideStep | null) => void;
  onDone?: (message: Label) => void;
  /** A short message that isn't a celebration. */
  onNote?: (message: Label) => void;
  note(message: Label): void {
    this.onNote?.(message);
  }
  set(activity: Label, step: Label): void {
    this.current = { activity, step };
    this.onStep?.(this.current);
  }
  done(message: Label): void {
    this.current = null;
    this.onStep?.(null);
    this.onDone?.(message);
  }
  clear(): void {
    this.current = null;
    this.onStep?.(null);
  }
}

const A = {
  ketoret: { he: 'הקטרת הקטורת', en: 'Offering the Ketoret' },
  menorah: { he: 'הטבת הנרות', en: 'Tending the Menorah' },
  trumpets: { he: 'תקיעה בחצוצרות', en: 'Blowing the trumpets' },
};

const S = {
  goUp: { he: 'עלו בכבש אל המזבח והביטו באש, ואז לחצו E כדי למלא גחלים', en: 'Walk up the kevesh to the Mizbeach, look at the fire and press E to fill it with coals' },
  fill: { he: 'מילוי המחתה בגחלים', en: 'Fill the machta with coals' },
  bringIn: { he: 'הביאו את הגחלים אל ההיכל, אל מזבח הזהב', en: 'Bring the coals into the Heichal, to the golden Mizbeach' },
  spread: { he: 'פיזור הגחלים על מזבח הזהב', en: 'Spread the coals on the golden Mizbeach' },
  takeKaf: { he: 'קחו את הכף עם הקטורת (ליד מזבח הזהב)', en: 'Take the kaf of ketoret (next to the golden Mizbeach)' },
  putKetoret: { he: 'נתינת הקטורת על הגחלים', en: 'Put the ketoret on the coals' },
  needCoals: { he: 'קודם צריך גחלים מהמזבח החיצון', en: 'First bring coals from the outer Mizbeach' },
  ketoretDone: { he: '🎉 הקטרתם קטורת! הענן מילא את ההיכל, והריח הגיע עד יריחו', en: '🎉 You offered the ketoret! The cloud filled the Heichal, and its scent reached all the way to Yericho' },
  lamps: { he: 'הביטו במנורה ולחצו E כדי להיטיב כל נר', en: 'Look at the Menorah and press E to tend each lamp' },
  lampN: { he: 'הטבה והדלקה של נר', en: 'Clean, fill and light lamp' },
  fiveDone: { he: '🕯️ חמישה נרות מוטבים. את השניים האחרונים מטיבים אחרי זריקת הדם', en: '🕯️ Five lamps done. The last two come after the blood is thrown' },
  lampsDone: { he: '🎉 כל שבעת הנרות מוטבים ודולקים!', en: '🎉 All seven lamps are clean, full and burning!' },
  blow: { he: 'תקעו: תקיעה, תרועה, תקיעה', en: 'Blow: tekiah, teruah, tekiah' },
  blowLabel: { he: 'תקיעה בחצוצרה', en: 'Blow the trumpet' },
  blowDone: { he: '🎉 תקעתם! בכל תקיעה העם השתחווה', en: '🎉 You blew the trumpet! At each blast the people bowed down' },
};

const of = (n: number) => ({ he: ` ${n} מתוך 7`, en: ` ${n} of 7` });

export interface ActivityWorld {
  /** Height of the floor at (x, z). */
  ground: (x: number, z: number) => number;
}

export function setupActivities(life: Experience, world: ActivityWorld): Guide {
  const guide = new Guide();
  const scene = life.scene;
  const tools = life.tools;
  const find = (name: string) => scene.getObjectByName(name) ?? null;
  const wp = (o: Object3D) => o.getWorldPosition(new Vector3());

  /** A resting spot for a tool: the model's anchor if there is one, else a stand at (x, z). */
  const home = (id: string, x: number, z: number, height = 1.4, mat: 'stone' | 'gold' = 'stone'): Object3D => {
    const a = find(`anchor:tool-${id}`);
    if (a) return a;
    const { stand: s, top } = stand(height, mat);
    s.position.set(x, world.ground(x, z), z);
    scene.add(s);
    return top;
  };

  // ---------------- Ketoret ----------------
  const mizbeach = find('item:mizbeach');
  const fireAnchor = find('anchor:mizbeach-fire');
  const hazahav = find('item:mizbeach-hazahav');
  const ketoretAnchor = find('anchor:ketoret-smoke');
  if (mizbeach && fireAnchor && hazahav && ketoretAnchor) {
    const box = new Box3().setFromObject(mizbeach);
    const fire = wp(fireAnchor);
    const kx = fire.x + 3; // the kevesh is centred on the Mizbeach
    const machta = tools.add({
      id: 'machta',
      name: { he: 'המחתה', en: 'the machta' },
      model: machtaModel(),
      home: home('machta', kx + 10, box.max.z - 3),
      hold: { position: new Vector3(0.1, -0.45, -1.0), rotation: [0, -Math.PI / 2 + 0.25, 0] },
      onTake: () => {
        if (!machta.state.coals) guide.set(A.ketoret, S.goUp);
      },
    });
    // glowing coals with tiny flames in the pan
    const coals = machta.model.getObjectByName('coals')!;
    const glow = fireParticles(0.35, 0.35, 0.3);
    glow.scale.setScalar(1);
    coals.add(glow);
    life.addUpdatable(glow);

    tools.target(mizbeach, {
      tool: 'machta',
      range: 10,
      label: S.fill,
      enabled: (t) => !t.state.coals && life.eye.distanceTo(fire) < 12,
      use: (t) => {
        t.state.coals = true;
        coals.visible = true;
        life.audio.play('coals', 0.4);
        haptics.play('coals');
        guide.set(A.ketoret, S.bringIn);
      },
    });

    // coals on the golden Mizbeach
    const top = wp(ketoretAnchor);
    const onAltar = new Group();
    onAltar.position.copy(top);
    onAltar.visible = false;
    const coalMat = new MeshStandardMaterial({ color: 0x2a1208, emissive: 0xff5a10, emissiveIntensity: 2.2, roughness: 0.9 });
    for (let i = 0; i < 12; i++) {
      const c = new Mesh(new SphereGeometry(0.05 + Math.random() * 0.03, 6, 5), coalMat);
      c.position.set((Math.random() - 0.5) * 0.6, 0.03, (Math.random() - 0.5) * 0.6);
      onAltar.add(c);
    }
    const altarGlow = emberParticles(0.6, 0.6, 0.4);
    onAltar.add(altarGlow);
    life.addUpdatable(altarGlow);
    scene.add(onAltar);
    let altarCoals = false;

    tools.target(hazahav, {
      tool: 'machta',
      label: S.spread,
      enabled: (t) => !!t.state.coals,
      use: (t) => {
        t.state.coals = false;
        coals.visible = false;
        onAltar.visible = altarCoals = true;
        tools.putBack();
        guide.set(A.ketoret, S.takeKaf);
      },
    });

    const hz = wp(hazahav);
    const kaf = tools.add({
      id: 'kaf',
      name: { he: 'כף הקטורת', en: 'the kaf of ketoret' },
      model: kafModel(),
      home: home('kaf', hz.x + 3, hz.z + 1.5, 1.4, 'gold'),
      hold: { position: new Vector3(0.1, -0.38, -0.85), rotation: [0, -Math.PI / 2 + 0.3, 0] },
      onTake: () => guide.set(A.ketoret, altarCoals ? S.putKetoret : S.needCoals),
    });
    const spice = kaf.model.getObjectByName('ketoret')!;
    let busy = false;
    tools.target(hazahav, {
      tool: 'kaf',
      label: () => (altarCoals ? S.putKetoret : S.needCoals),
      use: () => {
        if (!altarCoals) {
          guide.set(A.ketoret, S.needCoals);
          return;
        }
        if (busy) return;
        busy = true;
        spice.visible = false;
        // A thick white cloud that rises and spreads under the ceiling, then thins out.
        const cloud = smokeParticles(0.8, 0.8, 30, false);
        cloud.material.uniforms.uC0.value.setRGB(0.95, 0.94, 0.9);
        cloud.material.uniforms.uC1.value.setRGB(0.98, 0.97, 0.95);
        cloud.material.uniforms.uC2.value.setRGB(1, 1, 1);
        cloud.position.copy(top);
        scene.add(cloud);
        const stop = life.addUpdatable(cloud);
        smokeInHall(45);
        life.audio.play('sizzle', 0.45);
        haptics.play('sizzle');
        tools.putBack();
        guide.done(S.ketoretDone);
        window.setTimeout(() => {
          stop();
          cloud.removeFromParent();
          onAltar.visible = altarCoals = false;
          spice.visible = true;
          busy = false;
        }, 45000);
      },
    });
  }

  // ---------------- Menorah ----------------
  const menorah = find('item:menorah');
  if (menorah) {
    const m = new Box3().setFromObject(menorah);
    const c = m.getCenter(new Vector3());
    let busy = false;
    // How many lamps are done, and how many this step tends (the morning Tamid does five, then two: Tamid 3:9, 6:1).
    // The quest that is running sets them; see src/scenario/tamid.ts.
    const kuz = tools.add({
      id: 'kuz',
      name: { he: 'כוז השמן', en: 'the oil jug' },
      model: kuzModel(),
      home: home('kuz', m.max.x + 2.5, c.z + 2),
      hold: { position: new Vector3(0.14, -0.42, -0.9), rotation: [0, Math.PI / 2 + 0.3, 0.15] },
      onTake: () => guide.set(A.menorah, S.lamps),
    });
    kuz.state.tended = 0;
    kuz.state.limit = 7;
    const tended = () => kuz.state.tended as number;
    const limit = () => Math.min(kuz.state.limit as number, lamps().length);
    const lamps = () => life.menorahFlames.get(menorah) ?? [];
    tools.target(menorah, {
      tool: 'kuz',
      label: () => ({ he: S.lampN.he + of(tended() + 1).he, en: S.lampN.en + of(tended() + 1).en }),
      enabled: () => tended() < limit() && !busy,
      use: () => {
        const lamp = lamps()[tended()];
        if (!lamp) return;
        busy = true;
        lamp.lit = false; // out with the old wick and ash
        const n = tended() + 1;
        kuz.state.tended = n;
        window.setTimeout(() => {
          lamp.lit = true; // fresh oil, new wick, lit again
          busy = false;
          life.audio.play('flame', 0.3);
          haptics.play('flame');
          if (n >= lamps().length) {
            life.tools.putBack();
            guide.done(S.lampsDone);
          } else if (n >= limit()) {
            life.tools.putBack();
            guide.done(S.fiveDone);
          } else {
            guide.set(A.menorah, { he: S.lamps.he + ` (${n}/7)`, en: S.lamps.en + ` (${n}/7)` });
          }
        }, 700);
      },
    });
  }

  // ---------------- Chatzotzrot ----------------
  const duchan = find('anchor:duchan');
  if (duchan) {
    const d = wp(duchan);
    const spot = home('chatzotzrah', d.x + 1.5, d.z + 7);
    // the second trumpet stays on the stand beside it (always two, Bamidbar 10:2)
    const other = trumpetModel();
    other.position.z = 0.22;
    spot.add(other);
    let game: TrumpetGame | null = null;
    const trumpet: Tool = tools.add({
      id: 'chatzotzrah',
      name: { he: 'החצוצרה', en: 'the trumpet' },
      model: trumpetModel(),
      home: (() => {
        const h = new Object3D();
        h.position.z = -0.22;
        spot.add(h);
        return h;
      })(),
      hold: { position: new Vector3(0.12, -0.3, -0.55), rotation: [0, Math.PI / 2 + 0.45, 0.12] },
      // taking the trumpet starts the mini-game straight away
      onTake: () => {
        guide.set(A.trumpets, S.blow);
        game?.start();
      },
      onPutBack: () => game?.stop(),
      useSelf: {
        label: S.blowLabel,
        enabled: () => !game?.active,
        use: () => game?.start(),
      },
    });
    game = new TrumpetGame(life.audio, trumpet.model);
    game.onDone = () => {
      guide.done(S.blowDone);
      // back on its stand: no need to walk about with it
      if (tools.held === trumpet) tools.putBack();
      // the crowds (src/world/crowds.ts) bow when they hear it
      window.dispatchEvent(new Event('mikdash:bow'));
    };
  }

  tools.subscribe((held) => {
    if (!held && guide.current) guide.clear();
  });
  return guide;
}
