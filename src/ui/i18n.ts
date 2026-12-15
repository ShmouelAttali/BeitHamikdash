export type Lang = 'he' | 'en';

const strings = {
  title: { he: 'בית המקדש', en: 'The Holy Temple' },
  subtitle: { he: 'סיור חופשי · בית שני', en: 'Free roam · Second Temple' },
  start: { he: 'לחצו כדי להתחיל', en: 'Click to start' },
  startTouch: { he: 'געו כדי להתחיל', en: 'Tap to start' },
  helpDesktop: {
    he: 'הליכה: W A S D או החצים · הסתכלות: הזזת העכבר · ריצה: Shift · יציאה: Esc · כל המקשים: K',
    en: 'Walk: W A S D or arrows · Look: move the mouse · Run: Shift · Exit: Esc · All keys: K',
  },
  helpTouch: {
    he: 'הליכה: גררו בצד שמאל · הסתכלות: גררו בצד ימין',
    en: 'Walk: drag on the left · Look: drag on the right',
  },
  langToggle: { he: 'English', en: 'עברית' },
  quality: { he: 'איכות', en: 'Quality' },
  qualityLow: { he: 'נמוכה', en: 'Low' },
  qualityMedium: { he: 'בינונית', en: 'Medium' },
  qualityHigh: { he: 'גבוהה', en: 'High' },
  qualityUltra: { he: 'מרבית', en: 'Ultra' },
} as const;

export type StringKey = keyof typeof strings;

let current: Lang = (localStorage.getItem('lang') as Lang) || 'he';
const listeners = new Set<() => void>();

export function lang(): Lang {
  return current;
}

export function t(key: StringKey): string {
  return strings[key][current];
}

export function setLang(next: Lang): void {
  current = next;
  localStorage.setItem('lang', next);
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'he' ? 'rtl' : 'ltr';
  listeners.forEach((fn) => fn());
}

export function onLangChange(fn: () => void): void {
  listeners.add(fn);
}

setLang(current);
