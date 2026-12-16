import type { Camera } from 'three';
import type { Experience } from '../engine/experience';
import type { PlayerController } from '../engine/controls';
import type { TreasureHunt } from '../engine/hunt';
import type { Label } from '../engine/interact';
import { lang } from '../ui/i18n';
import { ROLES, type Role } from './roles';
import { ScenarioRunner } from './runner';
import { buildTamid, type TamidWorld } from './tamid';
import { addScenarioUi } from './ui';
import { addQuestLog, type QuestLog } from './quest-ui';
import type { SunAt } from './quests';

/**
 * The quests: the 📜 quest log lists every avodah (Seder HaShachar, Bein
 * HaArbayim, Shabbat, the korbanot, the treasure hunt); each
 * is a tree of steps, and every step can be played alone. A step card leads
 * the player through.
 *
 * `?tamid=kohen` (or kohenGadol, levi, yisrael; add `&step=N` to start at step N)
 * starts Seder HaShachar at once; `?quest=tamid` (or bein-haarbayim, shabbat, korbanot, hunt) opens a quest's page.
 */
export function setupTamidScenario(
  life: Experience,
  player: PlayerController,
  camera: Camera,
  world: TamidWorld,
  hunt: TreasureHunt,
  say: (text: string, kind?: 'done' | 'note') => void,
  onPlay: () => void,
  /** Move the sun (the sky follows the quest's time of day). */
  sun?: (at: SunAt) => void,
): { update: (dt: number) => void; runner: ScenarioRunner; quests: QuestLog } {
  const tamid = buildTamid(life, world);
  const runner = new ScenarioRunner(life, player, camera, tamid.steps, tamid.zones);
  runner.onSay = (text: Label, kind) => say(text[lang()], kind);
  let quests: QuestLog | null = null;
  const ui = addScenarioUi(runner, { reset: tamid.reset, openLog: (id) => quests?.open(id) });
  quests = addQuestLog(runner, hunt, { reset: tamid.reset, onPlay, say, sun });
  const q = new URLSearchParams(location.search);
  const r = q.get('tamid') as Role | null;
  if (r && ROLES.some((x) => x.id === r)) {
    tamid.reset();
    quests.play('tamid', { role: r, fromStep: tamid.steps[Math.max(0, Number(q.get('step') ?? 1) - 1)]?.id, teleport: false, enter: false });
  }
  const page = q.get('quest');
  if (page) quests.open(page);
  return {
    runner,
    quests,
    update: (dt) => {
      tamid.update(dt);
      runner.update(dt);
      ui.update(camera);
    },
  };
}
