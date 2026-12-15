import type { Camera } from 'three';
import type { Experience } from '../engine/experience';
import type { PlayerController } from '../engine/controls';
import type { Label } from '../engine/interact';
import { lang } from '../ui/i18n';
import { ROLES, type Role } from './roles';
import { ScenarioRunner } from './runner';
import { buildTamid, type TamidWorld } from './tamid';
import { addScenarioUi } from './ui';

/**
 * The morning Tamid scenario: a toolbar button opens the role picker, then a
 * step card leads the player through the service. `?tamid=kohen` (or
 * kohenGadol, levi, yisrael; add `&step=N` to start at step N) starts it at once.
 */
export function setupTamidScenario(
  life: Experience,
  player: PlayerController,
  camera: Camera,
  world: TamidWorld,
  say: (text: string, kind?: 'done' | 'note') => void,
  onPlay: () => void,
): { update: (dt: number) => void; runner: ScenarioRunner } {
  const tamid = buildTamid(life, world);
  const runner = new ScenarioRunner(life, player, camera, tamid.steps, tamid.zones);
  runner.onSay = (text: Label, kind) => say(text[lang()], kind);
  const ui = addScenarioUi(runner, { reset: tamid.reset, onPlay });
  const q = new URLSearchParams(location.search);
  const r = q.get('tamid') as Role | null;
  if (r && ROLES.some((x) => x.id === r)) {
    tamid.reset();
    void runner.start(r, Math.max(0, Number(q.get('step') ?? 1) - 1));
  }
  return {
    runner,
    update: (dt) => {
      tamid.update(dt);
      runner.update(dt);
      ui.update(camera);
    },
  };
}
