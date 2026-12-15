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

/**
 * The two chambers that stood half in the Azara and half outside it, built through its wall.
 * Lishkat HaGazit was "like a great basilica" (Yoma 25a) and held the 71 of the Sanhedrin,
 * with three rows of 23 students before them (Sanhedrin 4:3–4). Beit HaMoked was a large
 * domed hall, half in kodesh and half in chol (Middot 1:6).
 * ASSUMPTION: the sizes; the outer half reaches across the Cheil to just inside the Soreg.
 */
export const BIG_LISHKOT = {
  gazit: { width: 40, inside: 16, height: 16 },
  moked: { width: 50, inside: 14, height: 14 },
  outside: 9.5,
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

/**
 * The outer Mizbeach (Middot 3:1–3). Built of whole, unhewn stones and plastered white.
 * 32 × 32 at the base; up 1 (yesod) and in 1; up 5 (sovev) and in 1; up 3 and in 1 for the karnot,
 * and 1 more for the kohanim's walkway, leaving the 24 × 24 ma'arachah area.
 */
export const MIZBEACH = {
  base: 32,
  /** The yesod and the karnot are measured in the amah of 5 tefachim (Menachot 97a; Kelim 17:10). */
  yesodHeight: 5 / 6,
  sovevHeight: 5,
  topHeight: 3,
  /** Each keren is 5 x 5 tefachim, 5 high. */
  keren: 5 / 6,
  /** The chut hasikra (red line) ran around the middle of its height. (Middot 3:1) */
  redLineHeight: 5,
  /** Kevesh (ramp) on the south: 32 long, 16 wide. (Middot 3:3) */
  kevesh: { length: 32, width: 16 },
  /**
   * Two small kevashim branched off the kevesh, leading to the sovev and to the yesod,
   * separated from the Mizbeach by a hairbreadth. (Zevachim 62b; Rambam, Beit HaBechira 2:14)
   * The yesod reached the south side only at its western end (Middot 3:1), so both lead west.
   * ASSUMPTION: their width (2 amot) and exact path.
   */
  smallKevesh: { width: 2 },
  /**
   * North–south position (Middot 5:2): from the south wall, the space beside the kevesh (25),
   * then the kevesh and mizbeach together (62).
   */
  fromSouthWall: 25,
  keveshAndMizbeach: 62,
};

/** The Kiyor stood between the Ulam and the Mizbeach, drawn to the south. (Middot 3:6) Ben Katin made it 12 spouts. (Yoma 3:10) */
export const KIYOR = { spouts: 12, southOffset: 12 };

/** Slaughter area north of the Mizbeach (Middot 3:5, 5:2): rings, 8 marble tables, 8 short pillars. */
export const SLAUGHTER = { toRings: 8, rings: 24, toTables: 4, tables: 8, pillars: 8 };

/** Vessels of the Heichal. */
export const VESSELS = {
  /** Menorah: 18 tefachim = 3 amot high. (Menachot 28b) ASSUMPTION: branches spread north–south, facing the entrance. */
  menorahHeight: 3,
  /** Shulchan: 2 long, 1 wide, 1.5 high. (Shemot 25:23) Stands on the north side. */
  shulchan: { length: 2, width: 1, height: 1.5 },
  /** Lechem HaPanim: 12 loaves in two stacks of six; each 10 × 5 tefachim, 7 fingers high. (Menachot 11:4) */
  loaf: { length: 10 / 6, width: 5 / 6, height: 7 / 24 },
  /** Mizbeach HaZahav: 1 × 1 × 2. (Shemot 30:2) */
  mizbeachHaZahav: { size: 1, height: 2 },
  /** Even HaShetiya rose three fingerbreadths above the floor. (Yoma 5:2) */
  evenHaShetiyaHeight: 3 / 24,
};
