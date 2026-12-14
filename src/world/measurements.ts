/**
 * All Temple measurements, in amot, with their sources.
 * Change a number here and the model follows.
 *
 * Axes: +X east, -Z north, +Y up. Har HaBayit is centred on the origin, surface at y = 0.
 * Where the sources leave a value open, the choice made is marked "ASSUMPTION".
 */

/** Har HaBayit was 500 × 500 amot. (Middot 2:1) */
export const MOUNT = { size: 500 };

/**
 * Placement of the courts on the mount. The largest open space was in the south,
 * then the east, then the north, and the least in the west. (Middot 2:1)
 * ASSUMPTION: the exact gaps; chosen to keep that order.
 */
export const PLACEMENT = {
  /** x of the western inner face of the Azara */
  azaraWestX: -190,
  /** z of the northern inner face of the Azara and Ezrat Nashim */
  northZ: -155,
};

/** The Azara: 187 long (east–west) × 135 wide (north–south). (Middot 5:1) */
export const AZARA = {
  length: 187,
  width: 135,
  /** East-to-west breakdown of the 187 amot. (Middot 5:1) */
  ezratYisrael: 11,
  ezratKohanim: 11,
  mizbeach: 32,
  betweenUlamAndMizbeach: 22,
  heichal: 100,
  behindKapporet: 11,
  /** ASSUMPTION: wall thickness and height above the Azara floor (Josephus gives ~40). */
  wallThickness: 5,
  wallHeight: 40,
  /** Gates were 10 wide and 20 high. (Middot 2:3) */
  gate: { width: 10, height: 20 },
  /** ASSUMPTION: 3 gates on the south and 3 on the north, as commonly counted (Middot 1:4–5). */
};

/** Ezrat Nashim: 135 × 135, with an unroofed 40 × 40 chamber in each corner. (Middot 2:5) */
export const EZRAT_NASHIM = {
  size: 135,
  cornerChamber: 40,
  /** ASSUMPTION: wall height above its floor, and chamber wall height. */
  wallHeight: 30,
  chamberWallHeight: 14,
  /**
   * Corner chambers (Middot 2:5): south-east Nazirites, north-east wood,
   * north-west metzora'im, south-west oils/wine.
   */
};

/** Floor levels above Har HaBayit. Each step is half an amah high. (Middot 2:3) */
export const LEVELS = {
  harHaBayit: 0,
  /** 12 steps up from the Cheil. (Middot 2:3) */
  ezratNashim: 12 * 0.5,
  /** 15 steps from Ezrat Nashim up to Ezrat Yisrael. (Middot 2:5) */
  ezratYisrael: 12 * 0.5 + 15 * 0.5,
  /** The Duchan: Ezrat Kohanim is 2.5 amot above Ezrat Yisrael. (Middot 2:6) */
  ezratKohanim: 12 * 0.5 + 15 * 0.5 + 2.5,
  /** 12 steps between the Mizbeach area and the Ulam. (Middot 3:6) */
  heichalFloor: 12 * 0.5 + 15 * 0.5 + 2.5 + 12 * 0.5,
  stepRise: 0.5,
  stepDepth: 0.5,
};

/** The Cheil: 10 amot inside the Soreg; the Soreg was 10 tefachim high. (Middot 2:3) */
export const CHEIL = { width: 10, soregHeight: 10 / 6 };

/**
 * The Heichal building: 100 × 100 × 100, narrow behind and wide in front "like a lion". (Middot 4:6–7)
 */
export const HEICHAL = {
  length: 100,
  height: 100,
  /** Front (Ulam) width 100, body width 70. (Middot 4:7) */
  frontWidth: 100,
  bodyWidth: 70,
  /** East-to-west breakdown. (Middot 4:7) */
  ulamWall: 5,
  ulam: 11,
  heichalWall: 6,
  heichalHall: 40,
  amahTraksin: 1,
  kodeshHaKodashim: 20,
  westWall: 6,
  westChamber: 6,
  westOuterWall: 5,
  /** Inner width of the Heichal and Kodesh HaKodashim. (Middot 4:7) */
  innerWidth: 20,
  /** Heichal hall height. (Middot 4:6 – "its height 40") */
  hallHeight: 40,
  /** Foundation height. (Middot 4:6) */
  foundation: 6,
  /** Ulam entrance: 20 wide, 40 high. (Middot 3:7) */
  ulamGate: { width: 20, height: 40 },
  /** Heichal entrance: 10 wide, 20 high. (Middot 4:1) */
  heichalGate: { width: 10, height: 20 },
  /** ASSUMPTION: depth of the Ulam's wide front section (its walls plus the Ulam itself). */
  ulamSectionDepth: 5 + 11 + 6,
  /** ASSUMPTION: Ulam interior height. */
  ulamInnerHeight: 90,
  /** ASSUMPTION: width of the 12 steps in front of the Ulam. */
  stepsWidth: 80,
};
