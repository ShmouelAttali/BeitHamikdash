import { amongVessels } from '../world/avtinas';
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
import { FREE_SUN, ZRIZIM, loadSaved, save, scenario, type SunAt } from './scenarios';
import { QUOTES } from './quotes';
import { Voice } from './voice';
import { GuideKohen } from './guide-kohen';
import { addEndScreen } from './end-screen';
import { Contest } from '../contest/contest';
import { addContestUi } from '../contest/contest-ui';
import { addBoard } from '../contest/board';
import { addContestEntry } from '../contest/entry';
import { courseSteps } from '../contest/course';
import { stepPoints } from '../contest/score';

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
    /** The end screen shows (or went away): the player stands still and the mouse is free. */
    ended?: (on: boolean) => void;
  },
): { update: (dt: number) => void; runner: ScenarioRunner; voice: Voice; readonly playing: string | undefined; play: (id: string, resume?: boolean, from?: string) => void; leave: () => void } {
  const tamid = buildTamid(life, world);
  const runner = new ScenarioRunner(life, player, camera, tamid.steps, tamid.zones);
  runner.onSay = (text: Label, kind) => o.say(text[lang()], kind);
  // "Kohanim Zerizim", the contest: its steps are played by the same runner
  const contest = new Contest(runner);
  runner.steps.push(...courseSteps(life, tamid.kit, contest, tamid.steps));
  const voice = new Voice();
  // on erev Pesach Yehudah walks with you, not old Elazar: the lines both say are recorded in each one's voice
  voice.speaker = () => (runner.state?.role.serves === false ? 'yehudah' : null);
  // people's lines are read aloud too
  runner.talk.speak = (text) => voice.speak(text, lang());
  runner.talk.voiceLevel = (text) => voice.level(text, lang());
  runner.talk.voiceTime = (text) => voice.time(text, lang());
  life.stopReading = () => voice.stop();
  runner.talk.stopSpeaking = () => voice.stop();
  life.goOn = () => runner.talk.skip();
  // the music goes quieter while a line is read, and so do the people in the background
  voice.onSpeaking = (on) => {
    life.reading = on;
    const g = life.audio.music.gain;
    g.setTargetAtTime(on ? 0.3 : 0.9, life.audio.ctx.currentTime, 0.25);
  };

  let current: { id: string; steps: string[] } | null = null;
  // an older Kohen who walks with you and tells you where to go (not at the korbanot: the people there do;
  // not in the Heichal: its body, 70 wide, west of the Ulam's west face)
  const guideKohen = new GuideKohen(
    life,
    runner,
    // (on erev Pesach the chaburah stands with you at the start and the end: pesach.ts)
    // (at Birkat Kohanim the Kohen Gadol and the three with him pass where he would stand)
    // (in the contest nobody shows the way)
    (id) => !!runner.state?.contest || id === 'lm-korbanot' || id === 'birkat' || id === 'p-bechirah' || id === 'p-yetziah' ||
      // (in Beit Avtinas the elder of the house teaches you)
      id.startsWith('av-'),
    (x, z) => (x < world.layout.hallEast + 6 && Math.abs(z - world.layout.C) < 36) || amongVessels(x, z),
    () => voice.speaking,
    (text) => o.say(text[lang()], 'note'),
  );
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && runner.active && player.enabled) {
      if (contest.active) contest.ask();
      else void guideKohen.ask();
    }
  });

  const stepTitle = (id: string) => runner.steps[runner.indexOf(id)]?.title ?? null;
  const board = addBoard();
  const entry = addContestEntry({
    play: () => play(ZRIZIM.id),
    // (one left in the middle goes on from there)
    learn: () => play('weekday', loadSaved()?.id === 'weekday'),
  });
  const menu = addScenarioMenu(o.menuEl, {
    play: (id, resume) => play(id, resume),
    compete: () => entry.open(),
    board: () => board.open(),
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
    guide: { name: () => guideKohen.name, ask: () => guideKohen.ask() },
  });

  // What the end screen tells: the steps done (not skipped) and the time played, kept with the
  // saved scenario so a run picked up later counts what was done before it.
  type Stats = { id: string; played: string[]; seconds: number };
  const STATS_KEY = 'scenario-stats';
  let stats: Stats | null = null;
  const saveStats = () => {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      /* private mode */
    }
  };
  const loadStats = (id: string): Stats | null => {
    try {
      const v = JSON.parse(localStorage.getItem(STATS_KEY) ?? 'null') as Stats | null;
      return v?.id === id && Array.isArray(v.played) ? v : null;
    } catch {
      return null;
    }
  };
  /** The guide's good word for the step just done: the next step's line is read after it. */
  let praise: Promise<void> | null = null;
  const prevStepDone = runner.onStepDone;
  runner.onStepDone = (step, role) => {
    prevStepDone?.(step, role);
    if (contest.active) {
      const r = contest.results[contest.results.length - 1];
      const p = r && stepPoints(r);
      if (p) o.say(lang() === 'he' ? `${step.title.he}: ${p.accuracy} על דיוק, ${p.speed} על זריזות` : `${step.title.en}: ${p.accuracy} for accuracy, ${p.speed} for speed`, 'done');
      return;
    }
    praise = guideKohen.praise();
    if (stats && !stats.played.includes(step.id)) stats.played.push(step.id);
    saveStats();
  };

  const endScreen = addEndScreen({
    again: () => {
      o.ended?.(false);
      if (current) play(current.id);
    },
    menu: () => {
      o.ended?.(false);
      runner.stop();
      tamid.reset();
      voice.stop();
      o.onMenu();
    },
    stay: () => {
      o.ended?.(false);
      o.onPlay();
    },
  });
  let endTimer = 0;
  const contestUi = addContestUi(contest, stepTitle, {
    again: () => {
      o.ended?.(false);
      if (current) play(current.id);
    },
    menu: () => {
      o.ended?.(false);
      runner.stop();
      tamid.reset();
      o.onMenu();
    },
  });
  /** A run is being started: the runner clears the one before it first, and that isn't the end of this one. */
  let starting = false;
  const showEnd = () => {
    const sc = current ? scenario(current.id) : null;
    if (!sc || !current || !stats) return;
    const played = new Set(stats.played);
    endScreen.show({
      icon: sc.icon,
      title: sc.title,
      done: sc.done,
      doneSub: sc.doneSub,
      seconds: stats.seconds,
      steps: current.steps
        .map((id) => runner.steps[runner.indexOf(id)])
        .filter((st) => !!st)
        .map((st) => ({ title: st.title, source: st.source, played: played.has(st.id) })),
    });
    o.ended?.(true);
  };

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
    clearTimeout(endTimer);
    if (endScreen.shown()) {
      endScreen.hide();
      o.ended?.(false);
    }
    if (contestUi.endShown()) {
      contestUi.hideEnd();
      o.ended?.(false);
    }
    current = { id, steps };
    // a run picked up where it was left goes on counting; a new one starts from nothing
    // (a contest is not saved, and leaves what was saved of a scenario)
    stats = sc.contest ? null : (k > 0 && loadStats(id)) || { id, played: [], seconds: 0 };
    if (stats) saveStats();
    if (sc.day && life.music) life.music.day = sc.day();
    // the Levi'im sing the day's song at the haktarah: download it now, long before it is needed
    if (steps.slice(k).some((s) => s === 'haktarah' || s === 'ba-haktarah')) window.setTimeout(() => void life.music?.preload(), 1500);
    // where it starts: its own place at the beginning (before the first step looks round), or where the step played is done
    const at = k === 0 && sc.startAt ? world.points[sc.startAt] : null;
    if (at) player.setPose(at.x, at.z, at.yaw);
    guideKohen.newRun(k === 0);
    contest.end();
    if (sc.contest) contest.begin();
    starting = true;
    void runner.start(sc.role, 0, {
      contest: sc.contest,
      only,
      prior,
      before: k,
      info: { quest: id, icon: sc.icon, title: sc.title, done: sc.done, doneSub: sc.doneSub },
    });
    starting = false;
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
    // what was in hand when a step was skipped doesn't go on into the next
    const held = life.tools.held;
    if (s && held && !s.step.tools?.includes(held.id)) life.tools.putBack();
    followSun();
    if (!s || !current) {
      if (!starting) contest.end();
      lastStep = '';
      menu.render();
      return;
    }
    if (s.contest) {
      if (s.finished && contest.active) {
        contest.end();
        const run = current.id;
        clearTimeout(endTimer);
        // a moment to see the last of it
        endTimer = window.setTimeout(() => {
          if (current?.id !== run || !runner.state?.finished) return;
          contestUi.showEnd();
          o.ended?.(true);
        }, 1800);
      }
      return;
    }
    if (s.finished) {
      save(null);
      voice.stop();
      if (lastStep) {
        // a moment to see the last of it, then the end screen
        const run = current.id;
        clearTimeout(endTimer);
        const over = () => {
          if (current?.id === run && runner.state?.finished) showEnd();
        };
        const bye = guideKohen.farewell();
        endTimer = window.setTimeout(() => (bye ? void bye.then(over) : over()), 2000);
      }
      lastStep = '';
    } else if ((s.part ?? s.step).id !== lastStep) {
      lastStep = (s.part ?? s.step).id;
      save({ id: current.id, steps: current.steps, step: s.step.id });
      const id = lastStep;
      const after = praise;
      praise = null;
      if (after)
        void after.then(() => {
          // (unless someone else has begun to talk meanwhile)
          if (lastStep === id && !runner.talk.open) readAloud(id);
        });
      else readAloud(id);
    }
    menu.render();
  };

  // A tool (the oil jug, the machta, the kaf, the trumpet) is taken only when the step asks for it.
  life.tools.canTake = (tool: Tool) => {
    const s = runner.state;
    if (!s) return true;
    if (s.contest) {
      contest.reached(tool.id);
      return false;
    }
    const t = (l: Label) => l[lang()];
    if (s && !s.finished && s.step.tools?.includes(tool.id)) {
      if (s.role.serves && runner.asksFor(tool.model)) return true;
      if (s.role.serves) o.say(lang() === 'he' ? `עוד לא הגיע הזמן לקחת את ${t(tool.name)}.` : `It is not yet time to take ${t(tool.name)}.`, 'note');
      else o.say(lang() === 'he' ? 'רק כהנים עושים את העבודה הזאת' : 'Only Kohanim do this avodah', 'note');
      return false;
    }
    o.say(lang() === 'he' ? `בשלב הזה לא צריך את ${t(tool.name)}.` : `You don't need ${t(tool.name)} in this step.`, 'note');
    return false;
  };

  // The Levi'im sing when the step comes to their song, not when someone presses E at the Duchan.
  life.mayHearSong = () => !runner.state;

  // Only the Kohen Gadol goes in to the Kodesh HaKodashim, in the steps of Yom Kippur that open it.
  const kodesh = { x: (world.layout.kkWest + world.layout.kkEast) / 2, z: world.layout.C };
  life.mayEnterKodesh = () => !runner.state || !tamid.zones.forbidden(runner.state.role.id, kodesh.x, kodesh.z);
  life.tellKodeshShut = () => !!runner.state && !runner.state.sub?.target;

  life.mayUseDoor = (door) => {
    const s = runner.state;
    if (!s) return true;
    // The great gate of the Heichal is opened once, in its step and from inside, and stays open
    // all day: while it is shut nothing may be slaughtered (Tamid 3:7).
    if (door.pair === 'heichal') return s.step.id === 'gates' && !s.finished && !door.isOpen && life.eye.x < world.layout.hallEast;
    // its small door has a key
    if (door.pair === 'pishpash') return false;
    // The gates that stand open all day are not the player's to shut. When Nikanor is shut the
    // Azara was locked (the groups of the Pesach, Pesachim 5:5), and nobody opens a door until it is opened again.
    if (door.standsOpen && door.isOpen) return false;
    return !life.doors.some((d) => d.pair === 'gate-nikanor' && !d.isOpen);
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

  let statsAge = 0;
  return {
    runner,
    voice,
    /** The id of the scenario being played. */
    get playing() {
      return current?.id;
    },
    /** Leave the scenario for the start screen; it stays saved, so the start screen offers to continue it. */
    leave: () => {
      clearTimeout(endTimer);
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
      if (stats && runner.state && !runner.state.finished) {
        stats.seconds += dt;
        statsAge += dt;
        if (statsAge > 5) {
          statsAge = 0;
          saveStats();
        }
      }
      contest.update(dt);
      contestUi.update();
      guideKohen.update(dt);
      ui.update(camera);
    },
  };
}
