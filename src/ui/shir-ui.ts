import { END_CYMBAL, type LeviimMusic, type ShirEvent } from '../engine/audio/music';
import { lang, onLangChange } from './i18n';
import { icon, keycap } from './icons';
import { isTouchDevice } from '../engine/quality';
import './shir.css';
import { addShirSync } from './shir-sync';

type L = { he: string; en: string };

const DAYS: L[] = [
  { he: 'יום ראשון', en: 'Sunday' },
  { he: 'יום שני', en: 'Monday' },
  { he: 'יום שלישי', en: 'Tuesday' },
  { he: 'יום רביעי', en: 'Wednesday' },
  { he: 'יום חמישי', en: 'Thursday' },
  { he: 'יום שישי', en: 'Friday' },
  { he: 'שבת', en: 'Shabbat' },
];
const PSALM_HE: Record<number, string> = { 24: 'כ״ד', 48: 'מ״ח', 82: 'פ״ב', 94: 'צ״ד', 81: 'פ״א', 93: 'צ״ג', 92: 'צ״ב' };

const T = {
  title: (d: number, p: number): L => ({
    he: `השיר של ${DAYS[d].he} · תהילים ${PSALM_HE[p] ?? p}`,
    en: `The song for ${DAYS[d].en} · Tehillim ${p}`,
  }),
  trumpetsOpen: { he: '🎺 שני כהנים תוקעים: תקיעה, תרועה, תקיעה', en: '🎺 Two Kohanim blow: tekiah, teruah, tekiah' },
  cymbal: { he: '🥁 בן ארזא מקיש בצלצל, והלויים פותחים בשיר', en: '🥁 Ben Arza strikes the cymbal, and the Levi\'im begin to sing' },
  cymbalEnd: { he: '🥁 בן ארזא מקיש בצלצל: השיר הסתיים', en: '🥁 Ben Arza strikes the cymbal: the song is over' },
  pause: { he: '🎺 הגיעו לפרק: תוקעים בחצוצרות', en: '🎺 A pause in the song: the trumpets blow' },
  bow: { he: '🙇 וכל העם משתחווים', en: '🙇 And all the people bow down' },
  part: (s: number, n: number, v: number): L => ({ he: `חלק ${s + 1} מתוך ${n} · פסוק ${v + 1}`, en: `Part ${s + 1} of ${n} · verse ${v + 1}` }),
  stop: { he: 'סיום השיר', en: 'End the song' },
  instruments: (chalil: boolean): L => ({
    he: `לויים שרים · ילדי הלויים · כינורות · נבלים · צלצל · חצוצרות${chalil ? ' · חלילים' : ''}`,
    en: `Levi'im singing · Levite boys · kinnorot · nevalim · cymbal · trumpets${chalil ? ' · chalilim' : ''}`,
  }),
  hallel: { he: 'הלויים קוראים את ההלל · תהילים קיג–קיח', en: 'The Levi\'im read the Hallel · Tehillim 113–118' } as L,
  hallelMood: { he: 'שמחת החג', en: 'the joy of the festival' } as L,
  tune: (name: L, mood: L): L => ({ he: `מנגינה: ${name.he}, ${mood.he}`, en: `Tune: ${name.en}, ${mood.en}` }),
  loading: { he: '⏳ טוענים את ההקלטה…', en: '⏳ Loading the recording…' },
  recording: { he: 'שירת הלויים: הקלטה', en: "The Levi'im's song: recording" },
  composed: { he: 'שירת הלויים: מנגינה שחוברה', en: "The Levi'im's song: composed tune" },
  approx: { he: 'הפסוקים מסומנים בערך', en: 'verse timing is approximate' },
  note: {
    he: 'איש אינו יודע איך נשמעה שירת הלויים. המנגינה הזאת חוברה מתוך מילות הפרק וטעמיו.',
    en: 'No one knows how the Levi\'im sounded. This tune was made from the psalm\'s own words and te\'amim.',
  },
};

/**
 * The words of the Shir shel Yom while the Levi'im sing, on a strip of parchment at the
 * bottom: the verse being sung (its word lit up), the one before and the one after. Nothing
 * on it is clicked: the song is watched, not managed. X ends it; the pause menu has
 * "End the song" (for phones) and the choice of recording or composed tune. The day is the
 * scenario's (the weekday card picks it).
 */
export function addShirPanel(music: LeviimMusic, pause?: { addItem: (el: HTMLElement) => void; onOpen: (f: () => void) => void }): HTMLElement {
  const el = document.createElement('div');
  el.className = 'shir';
  el.hidden = true;
  el.innerHTML = `
    <div class="status"></div>
    <div class="ribbon"></div>
    <div class="prev" dir="rtl" lang="he"></div>
    <div class="verse he" dir="rtl" lang="he"></div>
    <div class="next" dir="rtl" lang="he"></div>
    <div class="verse en" dir="ltr" lang="en"></div>
    <div class="foot"><span class="pos"></span><span class="bar"><i></i></span><span class="key"></span></div>
    <div class="tune"></div>`;
  document.body.appendChild(el);
  // on a phone on its side, messages come under it (phone.css)
  new ResizeObserver(() => document.body.style.setProperty('--shir-b', `${Math.round(el.getBoundingClientRect().bottom)}px`)).observe(el);
  const $ = <E extends HTMLElement>(s: string) => el.querySelector(s) as E;
  const title = $('.ribbon');
  const status = $('.status');
  const prev = $('.prev');
  const he = $('.verse.he');
  const next = $('.next');
  const en = $('.verse.en');
  const pos = $('.pos');
  const bar = $<HTMLElement>('.bar i');
  const keyHint = $('.key');
  const tune = $('.tune');

  // in the pause menu: end the song, and recording or tune
  const stopBtn = document.createElement('button');
  stopBtn.className = 'pm-song-stop';
  stopBtn.addEventListener('click', () => music.stop());
  const recBtn = document.createElement('button');
  recBtn.className = 'pm-song-rec';
  recBtn.addEventListener('click', () => {
    music.useRecording = !music.useRecording;
    if (music.isPlaying || music.isLoading) music.day = music.day; // restart the other way
    render();
  });
  pause?.addItem(stopBtn);
  pause?.addItem(recBtn);
  pause?.onOpen(() => render());

  // X ends the song
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyX' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (music.isPlaying || music.isLoading) music.stop();
  });

  let verse = -1;
  let word = -1;
  let section = -1;
  let statusMsg: L | null = null;
  let statusUntil = 0;

  const syncing = new URLSearchParams(location.search).has('shirsync'); // see shir-sync.ts
  if (syncing) addShirSync(music);

  const renderVerse = () => {
    const ps = music.psalm();
    const v = ps.verses[verse];
    const line = (i: number) => ps.verses[i]?.he.join(' ') ?? '';
    prev.textContent = verse > 0 ? line(verse - 1) : '';
    next.textContent = verse >= 0 ? line(verse + 1) : line(0);
    if (!v) {
      he.innerHTML = en.textContent = '';
      return;
    }
    const whole = !!music.current?.recording; // a recording lights the whole verse
    he.innerHTML = v.he.map((w, i) => `<span class="${whole || i === word ? 'on' : i < word ? 'sung' : ''}">${w}</span>`).join(' ');
    en.textContent = v.en;
  };

  const renderStatus = () => {
    const l = lang();
    const sc = music.current;
    status.textContent = statusMsg && performance.now() < statusUntil ? statusMsg[l] : '';
    pos.textContent = sc && section >= 0 && verse >= 0 ? T.part(section, sc.sections.length, verse)[l] : '';
  };

  function render() {
    const l = lang();
    const d = music.day;
    const ps = music.psalm(d);
    title.textContent = music.hallel ? T.hallel[l] : T.title(d, ps.psalm)[l];
    keyHint.innerHTML = isTouchDevice() ? '' : `${keycap('X')} ${T.stop[l]}`;
    const playing = music.isPlaying || music.isLoading;
    stopBtn.hidden = !playing;
    stopBtn.innerHTML = `${icon('stop')}<span>${T.stop[l]}</span>`;
    const rec = music.hallel ? undefined : music.recording(d);
    recBtn.hidden = !rec;
    recBtn.innerHTML = `${icon('music')}<span>${(music.useRecording ? T.recording : T.composed)[l]}</span>`;
    const usingRec = !!rec && music.useRecording;
    const st = music.style(d);
    tune.textContent = music.hallel
      ? `${T.tune(st.name, T.hallelMood)[l]}. ${T.note[l]}`
      : usingRec && rec
      ? `${rec.credit[l]}${rec.synced ? '' : ` · ${T.approx[l]}`}`
      : `${T.instruments(music.withChalil)[l]} · ${T.tune(st.name, st.mood)[l]}. ${T.note[l]}`;
    en.hidden = l === 'he';
    renderVerse();
    renderStatus();
  }

  const flash = (m: L, ms: number) => {
    statusMsg = m;
    statusUntil = performance.now() + ms;
    renderStatus();
  };

  const show = (on: boolean) => {
    el.hidden = !on;
    document.body.classList.toggle('shir-on', on);
    render();
  };
  music.on((c: ShirEvent) => {
    switch (c.type) {
      case 'loading':
        verse = word = section = -1;
        show(true);
        flash(T.loading, 60000);
        break;
      case 'start':
        verse = word = section = -1;
        statusMsg = null;
        show(true);
        break;
      case 'stop':
        show(false);
        break;
      case 'trumpets':
        flash(c.section < 0 ? T.trumpetsOpen : T.pause, 7000);
        break;
      case 'bow':
        flash(T.bow, 5000);
        break;
      case 'cymbal':
        if (c.section === END_CYMBAL) {
          flash(T.cymbalEnd, 4000);
          break;
        }
        section = c.section;
        flash(T.cymbal, 4000);
        break;
      case 'verse':
        verse = c.verse;
        section = c.section;
        word = -1;
        renderVerse();
        renderStatus();
        break;
      case 'word':
        if (c.verse !== verse) verse = c.verse;
        word = c.word;
        renderVerse();
        break;
    }
  });
  const tick = () => {
    const sc = music.current;
    if (music.isPlaying && sc) {
      bar.style.width = `${Math.min(100, (music.elapsed / sc.duration) * 100).toFixed(1)}%`;
      if (statusMsg && performance.now() > statusUntil) {
        statusMsg = null;
        renderStatus();
      }
    }
    requestAnimationFrame(tick);
  };
  tick();
  onLangChange(render);
  render();
  return el;
}
