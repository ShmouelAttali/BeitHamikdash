import type { Camera } from 'three';
import type { Experience } from '../engine/experience';
import type { PlayerController } from '../engine/controls';
import type { Label } from '../engine/interact';
import type { Tool } from '../engine/tools';
import { lang, onLangChange } from '../ui/i18n';
import { ScenarioRunner } from './runner';
import { buildTamid, type TamidWorld } from './tamid';
import { addScenarioUi } from './ui';
import { addScenarioMenu } from './menu';
import { FREE_SUN, loadSaved, save, scenario, type SunAt } from './scenarios';
import { QUOTES } from './quotes';
import { Voice } from './voice';
import { GuideKohen } from './guide-kohen';

/**
 * The scenarios (scenarios.ts): the start screen lists them, and one is played straight
 * through from its first step to its last. A step card leads the player, and each step's
 * source is read aloud (voice.ts). Where a scenario was left is saved, to pick it up again.
 *
 * `?scenario=weekday` (or shabbat) starts one at once; add `&step=N` (or a step id) to start there.
 */
export function setupScenarios(
  life: Experience,
  player: PlayerController,
  camera: Camera,
  world: TamidWorld & { points: Record<string, { x: number; z: number; yaw: number }> },
  o: {
    say: (text: string, kind?: 'done' | 'note') => void;
    /** The start screen's menu element. */
    menuEl: HTMLElement;
    /** Leave the start screen and walk. */
    onPlay: () => void;
    /** Show the start screen. */
    onMenu: () => void;
    /** Move the sun (the sky follows the scenario's time of day). */
    sun?: (at: SunAt) => void;
  },
): { update: (dt: number) => void; runner: ScenarioRunner; voice: Voice; play: (id: string, resume?: boolean, from?: string) => void; leave: () => void } {
  const tamid = buildTamid(life, world);
  const runner = new ScenarioRunner(life, player, camera, tamid.steps, tamid.zones);
  runner.onSay = (text: Label, kind) => o.say(text[lang()], kind);
  const voice = new Voice();
  // people's lines are read aloud too
  runner.talk.speak = (text) => voice.speak(text, lang());
  // the music goes quieter while a line is read
  voice.onSpeaking = (on) => {
    const g = life.audio.music.gain;
    g.setTargetAtTime(on ? 0.3 : 0.9, life.audio.ctx.currentTime, 0.25);
  };

  let current: { id: string; steps: string[] } | null = null;
  // an older Kohen who walks with you and tells you where to go (not at the korbanot: the people there do;
  // not in the Heichal, west of the Ulam's west face)
  const guideKohen = new GuideKohen(
    life,
    runner,
    world.ground,
    // (on erev Pesach the chaburah stands with you at the start and the end: pesach.ts)
    (id) => id === 'lm-korbanot' || id === 'p-bechirah' || id === 'p-yetziah',
    (x) => x < world.layout.hallEast + 6,
    () => voice.speaking,
  );

  const stepTitle = (id: string) => runner.steps[runner.indexOf(id)]?.title ?? null;
  const menu = addScenarioMenu(o.menuEl, {
    play: (id, resume) => play(id, resume),
    running: () => (runner.active && current ? current.id : null),
    back: () => o.onPlay(),
    stepTitle,
  });

  /** Read the step's line from the source aloud. */
  const readAloud = (stepId: string) => {
    const q = QUOTES[stepId];
    if (!q) return;
    const l = lang();
    voice.speak(l === 'he' ? q.say : q.en, l);
  };

  const ui = addScenarioUi(runner, {
    reset: tamid.reset,
    menu: () => {
      voice.stop();
      o.onMenu();
    },
    quote: (id) => QUOTES[id] ?? null,
    readAloud,
    voice,
  });

  /** Play a scenario from its start, or from where it was left (`resume`), or from step `from`. */
  function play(id: string, resume = false, from?: string, list?: string[]) {
    const sc = scenario(id);
    if (!sc) return;
    const saved = resume ? loadSaved() : null;
    const steps = list ?? (saved?.id === id ? saved.steps : sc.steps());
    if (!steps.length) return;
    const startId = from ?? (saved?.id === id ? saved.step : steps[0]);
    const k = Math.max(0, steps.indexOf(startId));
    const only = steps.slice(k).map((s) => runner.indexOf(s)).filter((i) => i >= 0);
    // the world it starts in: the scenario's own setting, and its steps before the one played
    const prior = [...(sc.prior ?? []), ...steps.slice(0, k)].map((s) => runner.indexOf(s)).filter((i) => i >= 0);
    if (life.tools.held) life.tools.putBack();
    tamid.reset();
    current = { id, steps };
    if (sc.day && life.music) life.music.day = sc.day();
    // where it starts: its own place at the beginning (before the first step looks round), or where the step played is done
    const at = k === 0 && sc.startAt ? world.points[sc.startAt] : null;
    if (at) player.setPose(at.x, at.z, at.yaw);
    void runner.start(sc.role, 0, {
      only,
      prior,
      before: k,
      info: { quest: id, icon: sc.icon, title: sc.title, done: sc.done, doneSub: sc.doneSub },
    });
    if (k > 0) runner.goThere();
    o.onPlay();
  }

  /** The sky follows the scenario: before dawn for Seder HaShachar, late afternoon for Bein HaArbayim. */
  let lastSun = '';
  const followSun = () => {
    const s = runner.state;
    const sc = current && s ? scenario(current.id) : null;
    const at: SunAt = sc && s ? sc.sun(s.step.id) : FREE_SUN;
    const key = at.join(',');
    if (key === lastSun) return;
    lastSun = key;
    o.sun?.(at);
  };

  // Save where the scenario is, read each new step's line aloud, and keep the sky in step.
  let lastStep = '';
  const prevChange = runner.onChange;
  runner.onChange = (s) => {
    prevChange?.(s);
    followSun();
    if (!s || !current) {
      lastStep = '';
      menu.render();
      return;
    }
    if (s.finished) {
      save(null);
      voice.stop();
      lastStep = '';
    } else if ((s.part ?? s.step).id !== lastStep) {
      lastStep = (s.part ?? s.step).id;
      save({ id: current.id, steps: current.steps, step: s.step.id });
      readAloud(lastStep);
    }
    menu.render();
  };

  // A vessel's tool works only in the step that uses it (the Menorah's oil jug, the machta, the kaf).
  const AVODAH: Record<string, Label> = {
    kuz: { he: 'הטבת הנרות', en: 'Tending the lamps' },
    machta: { he: 'הקטרת הקטורת', en: 'The ketoret' },
    kaf: { he: 'הקטרת הקטורת', en: 'The ketoret' },
  };
  life.tools.canTake = (tool: Tool) => {
    if (!AVODAH[tool.id]) return true; // e.g. the trumpets
    const s = runner.state;
    const t = (l: Label) => l[lang()];
    if (s && !s.finished && s.step.tools?.includes(tool.id)) {
      if (s.role.serves) return true;
      o.say(lang() === 'he' ? 'רק כהנים עושים את העבודה הזאת' : 'Only Kohanim do this avodah', 'note');
      return false;
    }
    o.say(lang() === 'he' ? `בשלב הזה לא צריך את ${t(tool.name)}.` : `You don't need ${t(tool.name)} in this step.`, 'note');
    return false;
  };

  onLangChange(() => menu.render());

  // ?scenario=weekday&step=5 (or &step=shechita): straight into a scenario, for testing
  const q = new URLSearchParams(location.search);
  const sid = q.get('scenario');
  const sc = sid ? scenario(sid) : null;
  const go = sc
    ? () => {
        const st = q.get('step');
        const steps = sc.steps();
        const from = st ? (/^\d+$/.test(st) ? steps[Math.max(0, Number(st) - 1)] : st) : undefined;
        play(sc.id, false, from, steps);
      }
    : null;

  return {
    runner,
    voice,
    /** Leave the scenario for the start screen; it stays saved, so the start screen offers to continue it. */
    leave: () => {
      runner.stop();
      life.tools.putBack();
      tamid.reset();
      voice.stop();
      o.onMenu();
    },
    play: (id, resume, from) => play(id, resume, from),
    update: (dt) => {
      if (go && !current) go();
      tamid.update(dt);
      runner.update(dt);
      guideKohen.update(dt);
      ui.update(camera);
    },
  };
}
