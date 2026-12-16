import type { Label } from '../engine/interact';
import type { TreasureHunt } from '../engine/hunt';
import type { Tool } from '../engine/tools';
import { lang, onLangChange } from '../ui/i18n';
import { FREE_SUN, QUESTS, QuestProgress, leaves, type Quest, type QuestNode, type SunAt } from './quests';
import { ROLES, type Role } from './roles';
import type { ScenarioRunner } from './runner';

const U = {
  button: { he: 'משימות', en: 'Quests' },
  title: { he: 'יומן המשימות', en: 'Quest log' },
  intro: {
    he: 'כל עבודה בבית המקדש היא משימה. בחרו משימה כדי לראות את השלבים שלה, ושחקו את כולה או רק שלב אחד.',
    en: 'Every avodah in the Beit HaMikdash is a quest. Pick one to see its steps, then play all of it or just one step.',
  },
  back: { he: 'כל המשימות', en: 'All quests' },
  close: { he: 'סגירה', en: 'Close' },
  playAll: { he: '▶ מההתחלה', en: '▶ Play from the start' },
  play: { he: 'שחקו את השלב הזה', en: 'Play this step' },
  as: { he: 'בתפקיד:', en: 'Play as:' },
  huntStart: { he: '▶ מתחילים לחפש!', en: "▶ Let's go!" },
  huntReset: { he: 'להתחיל מחדש', en: 'Start over' },
  huntOn: { he: 'החיפוש פעיל: התקרבו לכלי והביטו בו', en: 'The hunt is on: walk up to a vessel and look at it' },
  soon: { he: 'בקרוב', en: 'Coming soon' },
  soonNote: { he: 'המשימה הזאת עוד בבנייה. אלה השלבים שיהיו בה:', en: 'This quest is still being built. These are the steps it will have:' },
  resetSteps: { he: 'לנקות את הסימונים', en: 'Clear the checkmarks' },
  now: { he: 'אתם כאן', en: "You're here" },
  wrongStep: { he: 'בשלב הזה לא צריך את', en: "You don't need" },
  wrongStep2: { he: '.', en: ' in this step.' },
  onlyInSeder: { he: 'נעשית רק בתוך סדר העבודה. פתחו את יומן המשימות 📜 ובחרו את סדר השחר', en: 'is only done inside the service. Open the 📜 quest log and pick Seder HaShachar' },
  onlyKohen: { he: 'רק כהנים עושים את העבודה הזאת', en: 'Only Kohanim do this avodah' },
} as const;

const t = (l: Label) => l[lang()];
const ROLE_KEY = 'quest-role';

/** The vessels' tools are used only inside the service, in the step that needs them. */
const TOOL_AVODAH: Record<string, Label> = {
  kuz: { he: 'הטבת הנרות', en: 'Tending the lamps' },
  machta: { he: 'הקטרת הקטורת', en: 'The ketoret' },
  kaf: { he: 'הקטרת הקטורת', en: 'The ketoret' },
};

interface PlayOptions {
  onlyStep?: string;
  fromStep?: string;
  role?: Role;
  /** The tool taken that started it (it is in their hands already). */
  joined?: string;
  /** Put the player where the first step starts (default: when playing one step). */
  teleport?: boolean;
  /** Leave the title screen and walk (default true; false when started from the page's address). */
  enter?: boolean;
}

export interface QuestLog {
  progress: QuestProgress;
  open: (questId?: string) => void;
  /** Play a quest: all of it, or the steps from `fromStep` on, or only `onlyStep`. */
  play: (questId: string, o?: PlayOptions) => void;
}

/**
 * The quest log: a 📜 button (and J) opens a list of every avodah as a quest;
 * each quest shows its steps as a tree with checkmarks, and every step can be
 * played alone. Taking the oil jug, the machta or the kaf in free play starts
 * the quest step that uses it.
 */
export function addQuestLog(
  runner: ScenarioRunner,
  hunt: TreasureHunt,
  o: { reset: () => void; onPlay: () => void; say: (text: string, kind?: 'done' | 'note') => void; sun?: (at: SunAt) => void },
): QuestLog {
  const progress = new QuestProgress();
  runner.onStepDone = (s) => progress.mark(s.id);
  const tools = runner.life.tools;

  const btn = document.createElement('button');
  btn.className = 'quest-btn';
  const panel = document.createElement('div');
  panel.className = 'quest-log';
  panel.hidden = true;
  document.body.append(panel);
  for (const ev of ['click', 'touchend'] as const) panel.addEventListener(ev, (e) => e.stopPropagation());
  panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  let page: string | null = null;
  let playRole: Role = (localStorage.getItem(ROLE_KEY) as Role | null) ?? 'kohen';
  if (!ROLES.some((r) => r.id === playRole)) playRole = 'kohen';

  const quest = (id: string) => QUESTS.find((q) => q.id === id)!;
  const stepTitle = (n: QuestNode): Label => runner.steps[runner.indexOf(n.id)]?.title ?? n.title;
  const huntLeaves = (): QuestNode[] => hunt.targets.map((x) => ({ id: x.id, title: x.name }));
  const isDone = (q: Quest, id: string) => (q.kind === 'hunt' ? hunt.found.has(id) : progress.done.has(id));
  const tally = (q: Quest): [number, number] => {
    const ls = q.kind === 'hunt' ? huntLeaves() : leaves(q);
    return [ls.filter((n) => isDone(q, n.id)).length, ls.length];
  };

  const renderButton = () => {
    btn.innerHTML = `<span class="ico">📜</span><span class="txt"> ${t(U.button)}</span>`;
    btn.title = t(U.title);
    btn.classList.toggle('on', runner.active);
  };

  const listView = () => `
    <h2>📜 ${t(U.title)}</h2>
    <p>${t(U.intro)}</p>
    <ul class="quests">
      ${QUESTS.map((q) => {
        const [n, m] = tally(q);
        const soon = q.kind === 'soon';
        const full = !soon && m > 0 && n === m;
        return `<li><button data-q="${q.id}" class="${soon ? 'soon' : ''}">
          <span class="qi">${q.icon}</span>
          <span class="qt"><b>${t(q.title)}</b>${soon ? `<small>${t(U.soon)}</small>` : `<i class="bar"><i style="width:${m ? (n / m) * 100 : 0}%"></i></i>`}</span>
          <span class="qn">${soon ? '🔒' : full ? '✅' : `${n}/${m}`}</span>
        </button></li>`;
      }).join('')}
    </ul>
    <div class="row"><button data-a="close">${t(U.close)}</button></div>`;

  const nowId = () => (runner.active ? runner.state?.step.id : null);

  const leafRow = (q: Quest, n: QuestNode) => {
    const done = isDone(q, n.id);
    const here = q.kind === 'scenario' && nowId() === n.id;
    const playable = q.kind === 'scenario' && runner.indexOf(n.id) >= 0;
    const title = q.kind === 'scenario' ? stepTitle(n) : n.title;
    return `<li class="leaf${done ? ' done' : ''}${here ? ' here' : ''}">
      <span class="ck">${done ? '✅' : q.kind === 'soon' ? '▫️' : '⬜'}</span>
      <span class="lt">${t(title)}${here ? ` <em>· ${t(U.now)}</em>` : ''}</span>
      ${playable ? `<button data-step="${n.id}" title="${t(U.play)}" aria-label="${t(U.play)}">▶</button>` : ''}
    </li>`;
  };

  const tree = (q: Quest, nodes: QuestNode[]): string =>
    `<ol class="tree">${nodes
      .map((n) => {
        if (!n.children) return leafRow(q, n);
        const d = n.children.filter((c) => isDone(q, c.id)).length;
        return `<li class="group"><div class="gt"><b>${t(n.title)}</b><span>${d === n.children.length ? '✅' : `${d}/${n.children.length}`}</span></div>${tree(q, n.children)}</li>`;
      })
      .join('')}</ol>`;

  const detailView = (q: Quest) => {
    const roles = q.roles ? ROLES : [];
    const [n, m] = tally(q);
    let actions = '';
    if (q.kind === 'scenario') actions = `<button data-a="all" class="go">${t(U.playAll)}</button>`;
    else if (q.kind === 'hunt') actions = hunt.active ? `<button data-a="hunt-reset">${t(U.huntReset)}</button>` : `<button data-a="hunt" class="go">${t(U.huntStart)}</button>`;
    return `
      <nav class="crumbs">
        <button data-a="back" class="crumb">📜 ${t(U.back)}</button>
        <span class="sep" aria-hidden="true">${lang() === 'he' ? '‹' : '›'}</span>
        <span class="crumb here">${q.icon} ${t(q.title)}</span>
        <button data-a="close" class="x" aria-label="${t(U.close)}">✖</button>
      </nav>
      <h2>${q.icon} ${t(q.title)} <small>${q.kind === 'soon' ? t(U.soon) : `${n}/${m}`}</small></h2>
      <p>${t(q.blurb)}${q.source ? `<br><small>📜 ${t(q.source)}</small>` : ''}</p>
      ${q.kind === 'hunt' && hunt.active ? `<p class="note">🔍 ${t(U.huntOn)}</p>` : ''}
      ${roles.length ? `<div class="roles"><span>${t(U.as)}</span>${roles.map((r) => `<button data-role="${r.id}" class="${r.id === playRole ? 'on' : ''}" title="${t(r.blurb)}">${r.icon} ${t(r.name)}</button>`).join('')}</div>` : ''}
      ${actions ? `<div class="row">${actions}</div>` : ''}
      ${q.kind === 'soon' ? `<p class="note">${t(U.soonNote)}</p>` : ''}
      ${tree(q, q.kind === 'hunt' ? huntLeaves() : q.tree)}
      ${q.kind === 'scenario' && n > 0 ? `<div class="row"><button data-a="clear" class="link">${t(U.resetSteps)}</button></div>` : ''}`;
  };

  const render = () => {
    renderButton();
    if (panel.hidden) return;
    const q = page ? quest(page) : null;
    panel.innerHTML = q ? detailView(q) : listView();
    panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        const d = b.dataset;
        if (d.q) {
          page = d.q;
          render();
          panel.scrollTop = 0;
        } else if (d.role) {
          playRole = d.role as Role;
          localStorage.setItem(ROLE_KEY, playRole);
          render();
        } else if (d.step && q) {
          play(q.id, { onlyStep: d.step, role: q.roles ? playRole : 'kohen' });
        } else if (d.a === 'all' && q) {
          play(q.id, { role: q.roles ? playRole : 'kohen', teleport: q.id !== 'tamid' });
        } else if (d.a === 'hunt') {
          hunt.start();
          close();
          o.onPlay();
        } else if (d.a === 'hunt-reset') hunt.reset();
        else if (d.a === 'clear' && q) progress.clear(leaves(q).map((x) => x.id));
        else if (d.a === 'back') {
          page = null;
          render();
        } else if (d.a === 'close') close();
      }),
    );
  };

  const open = (questId?: string) => {
    page = questId ?? page;
    panel.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
    render();
  };
  const close = () => {
    panel.hidden = true;
  };

  function play(questId: string, p: PlayOptions = {}) {
    const q = quest(questId);
    if (q.kind !== 'scenario') return;
    let ids = leaves(q).map((n) => n.id);
    if (p.onlyStep) ids = [p.onlyStep];
    else if (p.fromStep) ids = ids.slice(Math.max(0, ids.indexOf(p.fromStep)));
    const only = ids.map((id) => runner.indexOf(id)).filter((i) => i >= 0);
    if (!only.length) return;
    // the world this quest starts in, and the quest's own steps before the first one played
    const before = leaves(q).map((n) => n.id);
    const prior = q.prior ? [...q.prior, ...before.slice(0, Math.max(0, before.indexOf(ids[0])))].map((id) => runner.indexOf(id)).filter((i) => i >= 0) : undefined;
    // the world as it was before dawn (unless they are standing in it with a tool in hand)
    if (!p.joined) {
      if (tools.held) tools.putBack();
      o.reset();
    }
    close();
    const whole = !p.onlyStep;
    const first = stepTitle({ id: ids[0], title: q.title });
    void runner.start(p.role ?? 'kohen', 0, {
      only,
      prior,
      joined: p.joined,
      info: {
        quest: q.id,
        icon: q.icon,
        title: p.onlyStep ? first : q.title,
        done: whole && q.done ? q.done : { he: `✅ השלב הושלם: ${first.he}`, en: `✅ Step done: ${first.en}` },
        doneSub: whole ? q.doneSub : undefined,
      },
    });
    // "as if the earlier steps were done": go straight to where this one starts
    if (p.teleport ?? !!p.onlyStep) runner.goThere();
    if (!p.joined && p.enter !== false) o.onPlay();
  }

  /** The sky follows the quest: before dawn for Seder HaShachar, late afternoon for Bein HaArbayim. */
  let lastSun = '';
  const followSun = () => {
    const s = runner.state;
    const q = s?.run?.quest ? quest(s.run.quest) : null;
    const at: SunAt = q?.sun && s ? q.sun(s.step.id, s.pos, s.count) : FREE_SUN;
    const key = at.join(',');
    if (key === lastSun) return;
    lastSun = key;
    o.sun?.(at);
  };

  // One set of rules: a vessel's tool works only in the step that uses it,
  // and taking it in free play starts that step.
  tools.canTake = (tool: Tool) => {
    const avodah = TOOL_AVODAH[tool.id];
    if (!avodah) return true; // e.g. the trumpets: free to play with
    const s = runner.state;
    if (s && !s.finished) {
      if (s.step.tools?.includes(tool.id)) {
        if (s.role.serves) return true;
        o.say(t(U.onlyKohen), 'note');
        return false;
      }
      o.say(`${t(U.wrongStep)} ${t(tool.name)}${t(U.wrongStep2)}`, 'note');
      return false;
    }
    o.say(`${t(avodah)} ${t(U.onlyInSeder)}`, 'note');
    return false;
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.hidden) open();
    else close();
  });
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    // J is the button's own key (src/ui/shortcuts.ts); P and H open a quest's page
    if (e.code === 'KeyP') open('tamid');
    else if (e.code === 'KeyH') open('hunt'); // Esc closes it (src/ui/free-cursor.ts)
  });

  progress.subscribe(render);
  const prevHunt = hunt.onChange;
  hunt.onChange = () => {
    prevHunt?.();
    render();
  };
  const prevChange = runner.onChange;
  runner.onChange = (s) => {
    prevChange?.(s);
    followSun();
    render();
  };
  onLangChange(render);
  render();
  const attach = () => {
    const bar = document.querySelector('.toolbar');
    if (bar) bar.prepend(btn);
    else requestAnimationFrame(attach);
  };
  attach();
  return { progress, open, play };
}
