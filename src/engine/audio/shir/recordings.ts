/**
 * Real recordings of the Shir shel Yom, one per weekday (0 Sunday .. 6 Shabbat).
 * When a day has one, it plays instead of the composed tune.
 *
 * To add a day:
 *  1. Put the whole song (MP3, M4A or OGG) in public/shir/, e.g. day0-psalm24.mp3.
 *     It should sing the whole psalm in order, from the first verse to the last.
 *  2. Add an entry below. `verses` is when each verse starts, in seconds, one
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

export const RECORDINGS: Partial<Record<number, Recording>> = {
  3: {
    file: 'day3-psalm94.mp3',
    // Estimated from the song's sections (intro, verses 1–7, break, 8–15, break, 16–23),
    // spread by the number of syllables in each verse. Replace with tapped times.
    verses: [21, 27.7, 34.8, 43.5, 51.3, 58.8, 66.3, 77, 90.3, 106, 121, 135.1, 153.2, 167.4, 183.1, 212, 220.5, 228.2, 236.3, 244.4, 251.7, 258.7, 266],
    parts: [74, 197],
    synced: false,
    credit: { he: 'שיר מוקלט (נוצר ב-Suno)', en: 'Recorded song (made with Suno)' },
  },
};
