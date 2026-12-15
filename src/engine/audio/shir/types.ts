/** One syllable to sing: [vowel a|e|i|o|u, short (chataf / vocal sheva), stressed, index of its word]. */
export type Syllable = [string, number, number, number];

export interface VerseData {
  /** The words as shown (niqqud, no te'amim). */
  he: string[];
  /** JPS 1917. */
  en: string;
  /** The verse cut at its etnachta / ole veyored. */
  phrases: Syllable[][];
}

export interface PsalmData {
  psalm: number;
  verses: VerseData[];
}

/** A sung or blown note. `midi` is the pitch, times in seconds from the start of the song. */
export interface Note {
  t: number;
  dur: number;
  midi: number;
  vol: number;
  vowel?: string;
}

export type Cue =
  | { type: 'trumpets'; t: number; section: number }
  | { type: 'cymbal'; t: number; section: number }
  | { type: 'section'; t: number; section: number }
  | { type: 'verse'; t: number; section: number; verse: number }
  | { type: 'word'; t: number; verse: number; word: number }
  | { type: 'bow'; t: number; section: number }
  | { type: 'end'; t: number };

/** Everything the Levi'im and Kohanim play for one day's song. */
export interface Score {
  day: number;
  psalm: number;
  duration: number;
  sections: number[][];
  /** The Levi'im on the Duchan (at least 12, Arachin 2:6). */
  leviim: Note[];
  /** Levite boys below the Duchan, adding sweetness an octave higher (Arachin 2:6). */
  boys: Note[];
  /** Kinnorot, lyres (at least 9). */
  kinor: Note[];
  /** Nevalim, harps (2 to 6). */
  nevel: Note[];
  /** Chalilim, pipes, only on 12 days a year (Arachin 2:3). */
  chalil: Note[];
  /** Ben Arza's tziltzal (Tamid 7:3). */
  cymbal: number[];
  /** Start of each tekiah–teruah–tekiah of the two Kohanim's trumpets. */
  trumpets: number[];
  cues: Cue[];
  /** A real recording is playing (no per-word timing). */
  recording?: boolean;
  /** The verse times were tapped along with the recording. */
  synced?: boolean;
}
