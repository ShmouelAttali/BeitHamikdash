import { COURSE } from './course';

/** Who played "Kohanim Zerizim" on this device, and the best of each. It stays on the device; only what the player himself sends goes to the shared board (board.ts). */
export interface Player {
  name: string;
  /** Asked already whether he wants to learn first. */
  asked?: boolean;
  /** Tells him from others of the same name on the shared board; made when it is first needed. */
  id?: string;
  best?: { course: string; total: number; max: number; date: string };
}

const KEY = 'zrizim-players';
export const NAME_MAX = 20;
const MOST = 30;

/** The last who played comes first. */
export function players(): Player[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Player[];
    return Array.isArray(v) ? v.filter((p) => typeof p?.name === 'string' && p.name) : [];
  } catch {
    return [];
  }
}

const keep = (all: Player[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(all.slice(0, MOST)));
  } catch {
    /* private mode */
  }
};

export const cleanName = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

let now: Player | null = null;
/** Who plays now (the last one, until a name is given). */
export const player = (): Player | null => now ?? players()[0] ?? null;

/** This one plays now: the same as before if the name was used already. */
export function choose(name: string): Player {
  const all = players();
  const same = (p: Player) => p.name.toLowerCase() === name.toLowerCase();
  now = all.find(same) ?? { name };
  keep([now, ...all.filter((p) => !same(p))]);
  return now;
}

/** Something new about the one who plays now. */
export function note(change: Partial<Player>): void {
  const p = player();
  if (!p) return;
  now = { ...p, ...change };
  keep([now, ...players().filter((x) => x.name !== p.name)]);
}

/** The id of the one who plays now. */
export function playerId(): string {
  const p = player();
  if (p?.id) return p.id;
  const id = crypto.getRandomValues(new Uint32Array(3)).join('-');
  note({ id });
  return id;
}

/** A best result of this course. (Points of another course can't be compared with it.) */
export const bestOf = (p: Player | null) => (p?.best?.course === COURSE.join() ? p.best : null);

/** The best of everyone here, the highest first. */
export const table = (): { name: string; total: number }[] =>
  players()
    .flatMap((p) => {
      const b = bestOf(p);
      return b ? [{ name: p.name, total: b.total }] : [];
    })
    .sort((a, b) => b.total - a.total);
