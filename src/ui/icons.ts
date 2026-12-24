/**
 * The game's icons: thin gold line drawings (currentColor), drawn here so they look alike
 * everywhere and need no third-party set. `icon('map')` gives the <svg> markup to put
 * before a button's words; theme.css sizes and colours them.
 */
const P: Record<string, string> = {
  map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path d="M9 4v14M15 6v14"/>',
  home: '<path d="M4 20V10a8 8 0 0 1 16 0v10"/><path d="M9 20v-6a3 3 0 0 1 6 0v6M2 20h20"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6"/>',
  gem: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/>',
  lang: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  keys: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h1M10 10h1M14 10h1M17.5 10h.5M7 14h10"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="1.5"/><path d="M4.5 8v8M1.5 10v4M19.5 8v8M22.5 10v4"/>',
  voice: '<path d="M5 4h11a3 3 0 0 1 0 6H8v10"/><path d="M5 4a3 3 0 0 0 0 6h3"/><path d="M12 14h6M12 17h4"/>',
  info: '<path d="M6 3h12v18l-6-4-6 4z"/><path d="M12 8v.01M12 11v4"/>',
  door: '<path d="M5 21V5a2 2 0 0 1 2-2h8v18"/><path d="M15 3l4 2v16h-4M12 12v1M3 21h18"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  again: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  scroll: '<path d="M7 4h11a2 2 0 0 1 0 4H7"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h11a2 2 0 0 0 0-4H7a2 2 0 0 1 0-4"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 3v6M8 12l3-4 4 2 3 3M12 15l-1-5"/>',
  pin: '<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  skip: '<path d="M5 5l8 7-8 7zM13 5l8 7-8 7z"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  vr: '<path d="M3 8h18v8h-6l-3-3-3 3H3z"/><circle cx="7.5" cy="12" r="1.5"/><circle cx="16.5" cy="12" r="1.5"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
};

export type IconName = keyof typeof P;

export function icon(name: IconName): string {
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[name]}</svg>`;
}

/** A hotkey, drawn the same way everywhere: a small gold key cap. */
export const keycap = (k: string): string => `<kbd>${k}</kbd>`;
