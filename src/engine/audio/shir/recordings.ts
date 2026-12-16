import raw from './recordings.json';

/**
 * Real recordings of the Shir shel Yom, one per weekday (0 Sunday .. 6 Shabbat).
 * When a day has one, it plays instead of the composed tune.
 *
 * The timings live in recordings.json, so they are easy to edit.
 *
 * To add a day:
 *  1. Put the whole song in public/shir/ as a small mono AAC file, e.g.
 *     ffmpeg -i song.mp3 -ac 1 -c:a aac -b:a 56k -movflags +faststart day0-psalm24.m4a
 *     It should sing the whole psalm in order, from the first verse to the last.
 *  2. Add an entry to recordings.json. `verses` is when each verse starts, in seconds, one
 *     number per verse. Open the app with ?shirsync=N (N = the day) and tap
 *     Space (or the words panel) at the start of each verse; it prints the list.
 *  3. `parts` is where the trumpets blow and the people bow (Tamid 7:3): the
 *     times between parts, usually the song's instrumental breaks. The song's
 *     end is the last bow.
 */
export interface Recording {
  file: string;
  /** Start of each verse, seconds. */
  verses: number[];
  /** End of each part except the last, seconds. */
  parts: number[];
  /** Whether `verses` was tapped along with the song (true) or estimated (false). */
  synced: boolean;
  credit: { he: string; en: string };
}

/** "1:05" or "65" → seconds. */
export function seconds(t: string | number): number {
  if (typeof t === 'number') return t;
  const parts = t.trim().split(':').map(Number);
  return parts.reduce((acc, x) => acc * 60 + x, 0);
}

type RawRecording = { file: string; verses: (string | number)[]; parts: (string | number)[]; synced?: boolean; credit: { he: string; en: string } };

export const RECORDINGS: Partial<Record<number, Recording>> = Object.fromEntries(
  Object.entries(raw as Record<string, unknown>)
    .filter(([k]) => /^[0-6]$/.test(k))
    .map(([k, v]) => {
      const r = v as RawRecording;
      return [Number(k), { file: r.file, verses: r.verses.map(seconds), parts: r.parts.map(seconds), synced: !!r.synced, credit: r.credit }];
    }),
);
