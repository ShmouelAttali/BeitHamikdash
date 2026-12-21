import type { LeviimMusic } from '../engine/audio/music';
import { lang } from './i18n';

const T = {
  title: (day: string, p: number) => ({ he: `סנכרון השיר של ${day} · תהילים ${p}`, en: `Syncing the song for ${day} · Tehillim ${p}` }),
  start: { he: '▶ התחלה', en: '▶ Start' },
  loading: { he: '⏳ טוענים את השיר…', en: '⏳ Loading the song…' },
  how: {
    he: 'לחצו על "פסוק הבא" (או על רווח) בדיוק כשמתחיל כל פסוק.',
    en: 'Press "Next verse" (or Space) exactly when each verse starts.',
  },
  next: (n: number, of: number) => ({ he: `▶ פסוק ${n} מתוך ${of}`, en: `▶ Verse ${n} of ${of}` }),
  undo: { he: '↶ ביטול האחרון', en: '↶ Undo last' },
  again: { he: '⟲ מההתחלה', en: '⟲ Start over' },
  done: { he: 'זהו! העתיקו את השורה ושלחו:', en: 'Done! Copy this line and send it:' },
  copy: { he: '📋 העתקה', en: '📋 Copy' },
  copied: { he: '✓ הועתק', en: '✓ Copied' },
  noRec: { he: 'ליום הזה אין עדיין הקלטה.', en: 'This day has no recording yet.' },
};
const DAY = [
  { he: 'יום ראשון', en: 'Sunday' }, { he: 'יום שני', en: 'Monday' }, { he: 'יום שלישי', en: 'Tuesday' }, { he: 'יום רביעי', en: 'Wednesday' },
  { he: 'יום חמישי', en: 'Thursday' }, { he: 'יום שישי', en: 'Friday' }, { he: 'שבת', en: 'Shabbat' },
];

const mmss = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
};

/**
 * ?shirsync=N: a screen of its own, over everything, for tapping the start of
 * each verse of day N's recording. The song plays alone (no opening, wind or
 * crowd), and the result is a line to paste into recordings.json.
 */
export function addShirSync(music: LeviimMusic): void {
  const q = new URLSearchParams(location.search);
  const day = Math.max(0, Math.min(6, Number(q.get('shirsync')) || 0));
  music.day = day;
  music.everywhere = true;
  music.useRecording = true;
  const n = music.psalm(day).verses.length;
  const el = document.createElement('div');
  el.className = 'shir-sync';
  el.innerHTML = `
    <h2></h2><p class="how"></p>
    <div class="verse" dir="rtl" lang="he"></div>
    <div class="row"><button class="go big" type="button"></button></div>
    <div class="seek" hidden dir="ltr"><button class="back" type="button">−5</button><input type="range" min="0" max="1" step="0.1" value="0"><button class="fwd" type="button">+5</button><span class="pos"></span></div>
    <div class="row"><button class="undo" type="button"></button><button class="again" type="button"></button></div>
    <ol class="times"></ol>
    <div class="out" hidden><p></p><textarea readonly dir="ltr"></textarea><button class="copy" type="button"></button></div>`;
  document.body.appendChild(el);
  const $ = <E extends HTMLElement>(s: string) => el.querySelector(s) as E;
  const go = $<HTMLButtonElement>('.go');
  const undo = $<HTMLButtonElement>('.undo');
  const again = $<HTMLButtonElement>('.again');
  const times = $('.times');
  const verse = $('.verse');
  const out = $('.out');
  const area = $<HTMLTextAreaElement>('.out textarea');
  const copy = $<HTMLButtonElement>('.copy');
  const seekBox = $('.seek');
  const slider = $<HTMLInputElement>('.seek input');
  const pos = $('.seek .pos');
  let dragging = false;
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown']) el.addEventListener(ev, (e) => e.stopPropagation());

  let taps: number[] = [];
  let state: 'idle' | 'loading' | 'playing' = 'idle';
  const line = () => `"${day}": verses: [${taps.map((t) => `"${mmss(t)}"`).join(', ')}]`;

  const render = () => {
    const l = lang();
    $('h2').textContent = T.title(DAY[day][l], music.psalm(day).psalm)[l];
    $('.how').textContent = music.recording(day) ? T.how[l] : T.noRec[l];
    go.disabled = !music.recording(day) || state === 'loading' || (state === 'playing' && taps.length >= n);
    go.textContent = state === 'idle' ? T.start[l] : state === 'loading' ? T.loading[l] : T.next(Math.min(taps.length + 1, n), n)[l];
    undo.textContent = T.undo[l];
    again.textContent = T.again[l];
    undo.hidden = again.hidden = state !== 'playing';
    seekBox.hidden = state !== 'playing' || !music.recordingDuration;
    undo.disabled = !taps.length;
    times.innerHTML = taps.map((t) => `<li>${mmss(t)}</li>`).join('');
    const v = music.psalm(day).verses[Math.min(taps.length, n - 1)];
    verse.textContent = state === 'playing' && taps.length < n && v ? v.he.join(' ') : '';
    out.hidden = !taps.length;
    $('.out p').textContent = taps.length >= n ? T.done[l] : '';
    area.value = line();
    copy.textContent = T.copy[l];
  };

  const start = () => {
    music.unlockAudio();
    music.soloAudio();
    taps = [];
    if (music.isPlaying || music.isLoading) music.stop(true);
    state = 'loading';
    music.start();
    render();
  };
  const tap = () => {
    if (state === 'idle') return start();
    const t = music.recordingTime;
    if (state !== 'playing' || t === null || taps.length >= n) return;
    taps.push(Math.max(0, Math.round(t * 10) / 10));
    render();
  };
  music.on((c) => {
    if (c.type === 'start') state = 'playing';
    else if (c.type === 'stop' && state !== 'idle') state = taps.length ? 'playing' : 'idle';
    render();
  });
  go.addEventListener('click', tap);
  undo.addEventListener('click', () => {
    taps.pop();
    render();
  });
  again.addEventListener('click', start);
  // the slider: move back or forward in the song; taps after the new point are dropped
  const seek = (t: number) => {
    if (!music.recordingDuration) return;
    const to = Math.max(0, Math.min(music.recordingDuration, t));
    music.seekRecording(to);
    taps = taps.filter((x) => x < to);
    render();
  };
  slider.addEventListener('input', () => {
    dragging = true;
    pos.textContent = `${mmss(Number(slider.value))} / ${mmss(music.recordingDuration)}`;
  });
  slider.addEventListener('change', () => {
    dragging = false;
    seek(Number(slider.value));
  });
  $('.seek .back').addEventListener('click', () => seek((music.recordingTime ?? 0) - 5));
  $('.seek .fwd').addEventListener('click', () => seek((music.recordingTime ?? 0) + 5));
  const follow = () => {
    const d = music.recordingDuration;
    const t = music.recordingTime;
    if (d && t !== null && !dragging) {
      slider.max = String(d);
      slider.value = String(Math.max(0, t));
      pos.textContent = `${mmss(Math.max(0, t))} / ${mmss(d)}`;
    }
    if (seekBox.hidden === !!d && state === 'playing') render();
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
  copy.addEventListener('click', () => {
    area.select();
    void navigator.clipboard?.writeText(area.value).catch(() => document.execCommand('copy'));
    copy.textContent = T.copied[lang()];
  });
  addEventListener(
    'keydown',
    (e) => {
      if (e.code !== 'Space') return;
      e.preventDefault();
      e.stopPropagation();
      tap();
    },
    true,
  );
  render();
}
