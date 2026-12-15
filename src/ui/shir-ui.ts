import type { LeviimMusic, ShirEvent } from '../engine/audio/music';
import { lang, onLangChange } from './i18n';
import './shir.css';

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
const SHORT: L[] = [
  { he: 'א׳', en: 'Sun' }, { he: 'ב׳', en: 'Mon' }, { he: 'ג׳', en: 'Tue' }, { he: 'ד׳', en: 'Wed' },
  { he: 'ה׳', en: 'Thu' }, { he: 'ו׳', en: 'Fri' }, { he: 'ש׳', en: 'Shab' },
];
const PSALM_HE: Record<number, string> = { 24: 'כ״ד', 48: 'מ״ח', 82: 'פ״ב', 94: 'צ״ד', 81: 'פ״א', 93: 'צ״ג', 92: 'צ״ב' };

const T = {
  title: (d: number, p: number): L => ({
    he: `🎶 השיר של ${DAYS[d].he} · תהילים ${PSALM_HE[p] ?? p}`,
    en: `🎶 The song for ${DAYS[d].en} · Tehillim ${p}`,
  }),
  today: { he: 'היום', en: 'today' },
  trumpetsOpen: { he: '🎺 שני כהנים תוקעים: תקיעה, תרועה, תקיעה', en: '🎺 Two Kohanim blow: tekiah, teruah, tekiah' },
  cymbal: { he: '🥁 בן ארזא מקיש בצלצל, והלויים פותחים בשיר', en: '🥁 Ben Arza strikes the cymbal, and the Levi\'im begin to sing' },
  pause: { he: '🎺 הגיעו לפרק: תוקעים בחצוצרות', en: '🎺 A pause in the song: the trumpets blow' },
  bow: { he: '🙇 וכל העם משתחווים', en: '🙇 And all the people bow down' },
  part: (s: number, n: number, v: number): L => ({ he: `חלק ${s + 1} מתוך ${n} · פסוק ${v + 1}`, en: `Part ${s + 1} of ${n} · verse ${v + 1}` }),
  stop: { he: 'הפסקה', en: 'Stop' },
  chalilOn: { he: '✓ החליל מנגן', en: '✓ Chalil playing' },
  chalilOff: { he: '+ להוסיף חליל', en: '+ Add the chalil' },
  chalilTip: {
    he: 'החליל ניגן לפני המזבח רק ב-12 ימים בשנה: שחיטת הפסח, פסח שני, יום טוב ראשון של פסח, שבועות ושמונת ימי החג (ערכין ב, ג)',
    en: 'The chalil played before the Mizbeach only 12 days a year: the Pesach and Pesach Sheni offerings, the first day of Pesach, Shavuot and the 8 days of Sukkot (Arachin 2:3)',
  },
  instruments: (chalil: boolean): L => ({
    he: `לויים שרים · ילדי הלויים · כינורות · נבלים · צלצל · חצוצרות${chalil ? ' · חלילים' : ''}`,
    en: `Levi'im singing · Levite boys · kinnorot · nevalim · cymbal · trumpets${chalil ? ' · chalilim' : ''}`,
  }),
  tune: (name: L, mood: L): L => ({ he: `מנגינה: ${name.he}, ${mood.he}`, en: `Tune: ${name.en}, ${mood.en}` }),
  loading: { he: '⏳ טוענים את ההקלטה…', en: '⏳ Loading the recording…' },
  recording: { he: '🎧 הקלטה', en: '🎧 Recording' },
  composed: { he: '🎼 מנגינה', en: '🎼 Tune' },
  recTip: { he: 'לעבור בין ההקלטה לבין המנגינה שחוברה מהפרק', en: 'Switch between the recording and the tune made from the psalm' },
  approx: { he: 'הפסוקים מסומנים בערך', en: 'verse timing is approximate' },
  sync: {
    he: '🎯 מצב סנכרון: הקישו רווח (או געו כאן) בתחילת כל פסוק',
    en: '🎯 Sync mode: press Space (or tap here) at the start of each verse',
  },
  syncNext: (v: number): L => ({ he: `הבא: פסוק ${v + 1}`, en: `next: verse ${v + 1}` }),
  syncDone: { he: 'הזמנים מוכנים, העתיקו ושלחו:', en: 'Times ready, copy and send:' },
  note: {
    he: 'איש אינו יודע איך נשמעה שירת הלויים. המנגינה הזאת חוברה מתוך מילות הפרק וטעמיו.',
    en: 'No one knows how the Levi\'im sounded. This tune was made from the psalm\'s own words and te\'amim.',
  },
};

/**
 * The words of the Shir shel Yom while the Levi'im sing: the verse being sung
 * with the word lit up, the trumpets and bows as they come, and a choice of
 * the seven days' songs.
 */
export function addShirPanel(music: LeviimMusic): HTMLElement {
  const el = document.createElement('div');
  el.className = 'shir';
  el.hidden = true;
  el.innerHTML = `
    <div class="head"><b class="title"></b><button class="x" type="button"></button></div>
    <div class="days"></div>
    <div class="status"></div>
    <div class="verse he" dir="rtl" lang="he"></div>
    <div class="verse en" dir="ltr" lang="en"></div>
    <div class="bar"><i></i></div>
    <div class="foot"><span class="inst"></span><button class="rec" type="button"></button><button class="chalil" type="button"></button></div>
    <div class="sync" hidden><div class="msg"></div><textarea readonly hidden></textarea></div>
    <div class="foot tune"></div>`;
  document.body.appendChild(el);
  const $ = <E extends HTMLElement>(s: string) => el.querySelector(s) as E;
  const title = $('.title');
  const days = $('.days');
  const status = $('.status');
  const he = $('.verse.he');
  const en = $('.verse.en');
  const bar = $<HTMLElement>('.bar i');
  const inst = $('.inst');
  const chalilBtn = $<HTMLButtonElement>('.chalil');
  const tune = $('.tune');
  const recBtn = $<HTMLButtonElement>('.rec');
  const syncBox = $('.sync');
  const syncMsg = $('.sync .msg');
  const syncOut = $<HTMLTextAreaElement>('.sync textarea');
  const close = $<HTMLButtonElement>('.x');
  for (const e of [el]) {
    // the panel is for reading and tapping; keep clicks away from the 3D view
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click']) e.addEventListener(ev, (x) => x.stopPropagation());
  }

  let verse = -1;
  let word = -1;
  let section = -1;
  let statusMsg: L | null = null;
  let statusUntil = 0;

  const dayBtns = SHORT.map((_, d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.addEventListener('click', () => {
      music.day = d;
      render();
    });
    days.appendChild(b);
    return b;
  });
  close.addEventListener('click', () => music.stop());
  chalilBtn.addEventListener('click', () => {
    music.chalil = !music.withChalil;
    if (music.isPlaying) music.day = music.day; // restart with or without it
    render();
  });

  recBtn.addEventListener('click', () => {
    music.useRecording = !music.useRecording;
    if (music.isPlaying || music.isLoading) music.day = music.day; // restart the other way
    render();
  });

  // ?shirsync=N: tap along with a recording to get its verse times
  const q = new URLSearchParams(location.search);
  const syncing = q.has('shirsync');
  if (syncing) {
    music.day = Math.max(0, Math.min(6, Number(q.get('shirsync')) || 0));
    music.everywhere = true;
    music.start(); // begins once sound is unlocked by the start click
  }
  let taps: number[] = [];
  const tap = () => {
    if (!syncing || !music.isPlaying) return;
    const n = music.psalm().verses.length;
    if (taps.length >= n) return;
    taps.push(Math.round(music.elapsed * 10) / 10);
    renderSync();
  };
  const renderSync = () => {
    if (!syncing) return;
    const l = lang();
    const n = music.psalm().verses.length;
    syncBox.hidden = false;
    syncMsg.textContent = `${T.sync[l]} · ${taps.length < n ? T.syncNext(taps.length)[l] : T.syncDone[l]}`;
    syncOut.hidden = taps.length === 0;
    syncOut.value = `day ${music.day}, psalm ${music.psalm().psalm}, verses: [${taps.join(', ')}]`;
  };
  if (syncing) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Space' && music.isPlaying) {
        e.preventDefault();
        e.stopPropagation();
        tap();
      }
    }, true);
    he.addEventListener('click', tap);
    syncMsg.addEventListener('click', tap);
  }

  const renderVerse = () => {
    const ps = music.psalm();
    const v = ps.verses[verse];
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
    if (statusMsg && performance.now() < statusUntil) status.textContent = statusMsg[l];
    else if (sc && section >= 0 && verse >= 0) status.textContent = T.part(section, sc.sections.length, verse)[l];
    else status.textContent = '';
  };

  function render() {
    const l = lang();
    const d = music.day;
    const ps = music.psalm(d);
    title.textContent = T.title(d, ps.psalm)[l];
    const today = new Date().getDay();
    dayBtns.forEach((b, i) => {
      b.textContent = SHORT[i][l];
      b.classList.toggle('on', i === d);
      b.classList.toggle('today', i === today);
      b.title = DAYS[i][l] + (i === today ? ` (${T.today[l]})` : '');
    });
    close.textContent = `✕ ${T.stop[l]}`;
    const rec = music.recording(d);
    recBtn.hidden = !rec;
    recBtn.textContent = music.useRecording ? T.recording[l] : T.composed[l];
    recBtn.classList.toggle('on', music.useRecording);
    recBtn.title = T.recTip[l];
    const usingRec = !!rec && music.useRecording;
    chalilBtn.hidden = usingRec;
    chalilBtn.textContent = (music.withChalil ? T.chalilOn : T.chalilOff)[l];
    chalilBtn.classList.toggle('on', music.withChalil);
    chalilBtn.title = T.chalilTip[l];
    inst.textContent = T.instruments(music.withChalil)[l];
    const st = music.style(d);
    tune.textContent = usingRec && rec
      ? `${rec.credit[l]}${rec.synced ? '' : ` · ${T.approx[l]}`}`
      : `${T.tune(st.name, st.mood)[l]}. ${T.note[l]}`;
    inst.hidden = usingRec;
    en.hidden = l === 'he';
    renderVerse();
    renderStatus();
  }

  const flash = (m: L, ms: number) => {
    statusMsg = m;
    statusUntil = performance.now() + ms;
    renderStatus();
  };

  music.on((c: ShirEvent) => {
    switch (c.type) {
      case 'loading':
        verse = word = section = -1;
        el.hidden = false;
        document.body.classList.add('shir-on');
        render();
        flash(T.loading, 60000);
        break;
      case 'start':
        verse = word = section = -1;
        statusMsg = null;
        taps = [];
        el.hidden = false;
        document.body.classList.add('shir-on');
        render();
        renderSync();
        break;
      case 'stop':
        if (syncing && taps.length) break; // keep the times on screen
        el.hidden = true;
        document.body.classList.remove('shir-on');
        break;
      case 'trumpets':
        flash(c.section < 0 ? T.trumpetsOpen : T.pause, 7000);
        break;
      case 'bow':
        flash(T.bow, 5000);
        break;
      case 'cymbal':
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
