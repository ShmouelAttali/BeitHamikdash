import type { Label } from '../engine/interact';
import { icon } from './icons';
import { lang, onLangChange } from './i18n';

/**
 * "About / credits": who made the simulator, the copyright line, and the material that is
 * not ours, each under its own license (the same list as CREDITS.md at the repo root).
 * Opened from the pause menu; Esc closes it before the menu (src/ui/free-cursor.ts PANELS).
 */
export const AUTHOR = 'שמואל אטלי';
export const COPYRIGHT: Label = { he: `© 2026 ${AUTHOR} · כל הזכויות שמורות`, en: `© 2026 ${AUTHOR} · All rights reserved` };
export const MADE_BY: Label = { he: `נוצר על ידי ${AUTHOR}`, en: `Created by ${AUTHOR}` };

const U = {
  button: { he: 'אודות / קרדיטים', en: 'About / credits' },
  title: { he: 'אודות', en: 'About' },
  close: { he: 'סגירה', en: 'Close' },
  credits: { he: 'תודות ורישיונות', en: 'Credits and licenses' },
  note: {
    he: 'אין להעתיק, להפיץ או להשתמש בחלק כלשהו מהסימולטור בלי רשות בכתב. החומרים שלמטה אינם שלנו ונשארים תחת הרישיון שלהם.',
    en: 'No part of the simulator may be copied, shared or reused without written permission. The material below is not ours and keeps its own license.',
  },
} as const;

interface Credit {
  what: Label;
  who: Label;
  license: Label;
}

const CREDITS: Credit[] = [
  {
    what: { he: 'משנה, רמב״ם וברטנורא (השורות המוקראות)', en: 'Mishnah, Rambam and Bartenura (the lines read aloud)' },
    who: { he: 'ספריא (Sefaria)', en: 'Sefaria' },
    license: { he: 'נחלת הכלל', en: 'Public domain' },
  },
  {
    what: { he: 'תהלים של שיר של יום, בטעמים', en: 'Tehillim of the Shir shel Yom, with ta\u2019amim' },
    who: { he: 'תנ״ך עם טעמי המקרא (כתב יד לנינגרד), דרך ספריא', en: 'Tanach with Ta\u2019amei Hamikra (Leningrad Codex), via Sefaria' },
    license: { he: 'נחלת הכלל', en: 'Public domain' },
  },
  {
    what: { he: 'תהלים באנגלית', en: 'Tehillim in English' },
    who: { he: 'JPS 1917, דרך ספריא', en: 'JPS 1917, via Sefaria' },
    license: { he: 'נחלת הכלל', en: 'Public domain' },
  },
  {
    what: { he: 'תנועות האנשים', en: 'People\u2019s motions' },
    who: { he: 'Quaternius, Universal Animation Library', en: 'Quaternius, Universal Animation Library' },
    license: { he: 'CC0', en: 'CC0' },
  },
  {
    what: { he: 'קול התור', en: 'The turtle-dove\u2019s voice' },
    who: { he: 'naturenotesuk, Freesound', en: 'naturenotesuk, Freesound' },
    license: { he: 'CC0', en: 'CC0' },
  },
  {
    what: { he: 'מרקמי אבן, קרקע ועץ', en: 'Stone, ground and wood textures' },
    who: { he: 'Poly Haven: Rob Tuytel, Charlotte Baglioni, Rico Cilliers', en: 'Poly Haven: Rob Tuytel, Charlotte Baglioni, Rico Cilliers' },
    license: { he: 'CC0', en: 'CC0' },
  },
  {
    what: { he: 'הגופן פרנק רוהל ליבר', en: 'The Frank Ruhl Libre font' },
    who: { he: 'יאנק יונטף', en: 'Yanek Iontef' },
    license: { he: 'SIL OFL 1.1', en: 'SIL OFL 1.1' },
  },
  {
    what: { he: 'ההקראה בעברית וקולות האנשים ברקע', en: 'Hebrew narration and the voices in the background' },
    who: { he: 'BlueTTS (Maxim Melichov), Supertonic-3 (Supertone); הקולות מתוך LibriTTS-R', en: 'BlueTTS (Maxim Melichov), Supertonic-3 (Supertone); voices from LibriTTS-R' },
    license: { he: 'MIT, OpenRAIL-M, CC BY 4.0', en: 'MIT, OpenRAIL-M, CC BY 4.0' },
  },
  {
    what: { he: 'ההקראה באנגלית', en: 'English narration' },
    who: { he: 'Microsoft (en-US-Andrew)', en: 'Microsoft (en-US-Andrew)' },
    license: { he: 'לפי תנאי Microsoft', en: 'Microsoft\u2019s terms' },
  },
  {
    what: { he: 'מודלים של אנשים, בהמות וכלים', en: 'Models of people, animals and vessels' },
    who: { he: 'נוצרו לסימולטור בעזרת Meshy', en: 'Made for the simulator with Meshy' },
    license: { he: 'לפי תנאי Meshy', en: 'Meshy\u2019s terms' },
  },
  {
    what: { he: 'ספריות קוד', en: 'Code libraries' },
    who: { he: 'three.js, three-mesh-bvh', en: 'three.js, three-mesh-bvh' },
    license: { he: 'MIT', en: 'MIT' },
  },
];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The about window, and the button that opens it (for the pause menu). */
export function addAbout(): { button: HTMLButtonElement; close: () => void } {
  const t = (l: Label) => l[lang()];
  const button = document.createElement('button');
  button.className = 'pm-about';
  const panel = document.createElement('div');
  panel.className = 'about-panel';
  panel.hidden = true;
  for (const ev of ['click', 'mousedown', 'touchend'] as const) panel.addEventListener(ev, (e) => e.stopPropagation());
  panel.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  document.body.append(panel);

  const render = () => {
    button.innerHTML = `${icon('info')}<span>${t(U.button)}</span>`;
    panel.innerHTML = `
      <h2>${esc(t(U.title))}</h2>
      <p class="ab-name">${esc(t(MADE_BY))}</p>
      <p class="ab-copy">${esc(t(COPYRIGHT))}</p>
      <p class="ab-note">${esc(t(U.note))}</p>
      <h3>${esc(t(U.credits))}</h3>
      <ul>${CREDITS.map((c) => `<li><b>${esc(t(c.what))}</b><span>${esc(t(c.who))}</span><em>${esc(t(c.license))}</em></li>`).join('')}</ul>
      <div class="row"><button class="go close">${esc(t(U.close))}</button></div>`;
    panel.querySelector('.close')!.addEventListener('click', () => (panel.hidden = true));
  };
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = false;
    panel.scrollTop = 0;
  });
  onLangChange(render);
  render();
  return { button, close: () => (panel.hidden = true) };
}
