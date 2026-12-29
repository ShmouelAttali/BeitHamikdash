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
  /** 3 gates on the north and 3 on the south, toward the west, and one on the east (Rambam 5:4). */
};

/**
 * The two chambers that stood half in the Azara and half outside it, built through its wall.
 * Both are on the north (Rambam, Beit HaBechirah 5:9, 5:17).
 * Lishkat HaGazit was "like a great basilica" (Yoma 25a): half kodesh and half chol, with a door
 * to each, and the Sanhedrin sat only in the chol half (Rambam 5:17, 7:6). It held the 71, with
 * three rows of 23 students before them (Sanhedrin 4:3–4).
 * Beit HaMoked was a large domed hall between the Azara and the Cheil, with a door to each
 * (Rambam 5:9).
 * ASSUMPTION: the sizes. `inside` is the part inside the Azara, `outside` the part beyond the
 * wall's outer face (the wall itself counts as kodesh, Rambam 6:9). The Gazit's chol half
 * reaches past the Soreg so the whole Sanhedrin fits in it.
 */
export const BIG_LISHKOT = {
  gazit: { width: 32, inside: 12, outside: 21, height: 16 },
  moked: { width: 50, inside: 14, height: 14 },
  outside: 9.5,
};

/**
 * The other chambers along the Azara walls, as x ranges measured west from the line between
 * Ezrat Yisrael and Ezrat Kohanim, and their depth into the court.
 * North: Gazit, HaGolah and HaEitz, which was "behind both" (to the west).
 * South: HaMelach, HaParvah and HaMedichin. (Rambam 5:17; Middot 5:3–4 has the sides the other way.)
 * ASSUMPTION: their sizes and exact places along the walls.
 */
export const LISHKOT = {
  gazit: [69, 37] as const,
  golah: [85, 71] as const,
  eitz: [101, 87] as const,
  medichin: [64, 48] as const,
  parvah: [84, 68] as const,
  melach: [104, 88] as const,
  avtinas: [140, 121] as const, // between Sha'ar HaBechorot and Sha'ar HaDelek
  depth: 12,
  avtinasDepth: 16,
};

/**
 * "And it had two pishpashim, one on its right and one on its left" (Middot 2:6, of Sha'ar Nikanor):
 * small doors through the wall beside the gate, for passing when the great doors are shut.
 * ASSUMPTION: their size, their distance from the gate (`at`, from its middle), and that the top
 * of the 15 steps is wide enough (`landing`) to stand before them.
 */
export const NIKANOR_WICKETS = { width: 2.6, height: 6.5, at: 8.35, landing: 11.5 };

/**
 * The Duchan (Rambam 6:3): from Ezrat Yisrael one step an amah high, and on it the Duchan of
 * three steps of half an amah, so Ezrat Kohanim is 2.5 amot higher.
 */
export const DUCHAN = { firstStep: 1, steps: 3, rise: 0.5, depth: 0.5 };

/**
 * "They make boundaries in the Azara: up to here for Yisrael, up to here for the Kohanim" (Rambam 1:7);
 * "the heads of pispasin divide Ezrat Yisrael from Ezrat Kohanim" (Middot 2:6).
 * ASSUMPTION: their form, low stone heads along a band of dark red stone; the space between them, and
 * the way left open in front of the gate.
 */
export const PISPASIN = { size: 0.45, height: 0.6, every: 4.5, open: 12, band: 0.35 };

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
export const CHEIL = {
  width: 10,
  soregHeight: 10 / 6,
  /**
   * North, south and west of the Azara the Cheil is a raised walk, level with the Azara's floor, so
   * that its gates, Beit HaMoked and Beit HaNitzotz open straight onto it ("a door to the Cheil",
   * Middot 1:5, 1:7). Broad steps go down from it to Har HaBayit, a few at a time.
   * ASSUMPTION: its height there, the flights and landings, the parapets, and that it goes round
   * Beit HaMoked. (Josephus, Wars 5:5:2, tells of steps all round, a level walk of ten amot, and
   * then the gates, and no gate on the west; his numbers are not the Mishnah's.)
   */
  flights: [10, 11, 11],
  landing: 3,
  parapet: 2,
};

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
  /**
   * The two small doors (pishpashim) beside the great gate (Middot 4:2), each in front of the row
   * of cells on its side. ASSUMPTION: their size.
   */
  pishpash: { width: 3, height: 7 },
  /**
   * The cell in the north-east corner, on the lowest storey: the pishpash opens into it, and it
   * opens into the Heichal (Middot 4:3). The lowest cells were 5 wide, the wall of the Heichal
   * being an amah thicker beside them (Middot 4:4). ASSUMPTION: its length, its height, and the
   * size and place of its doorway into the Heichal (`doorway.at`: from the cell's east end).
   */
  cell: { width: 5, length: 9, height: 9, wall: 7, doorway: { at: 4.5, width: 3, height: 7 } },
  /** ASSUMPTION: depth of the Ulam's wide front section (its walls plus the Ulam itself). */
  ulamSectionDepth: 5 + 11 + 6,
  /** ASSUMPTION: Ulam interior height. */
  ulamInnerHeight: 84,
  /**
   * Height, from the foundation's top (Rambam, Beit HaBechirah 4:3): the hall 40, then 1 kiyor
   * (decorated border), 2 beit dilfa, 1 ceiling, 1 ma'aziva; the upper storey (aliyah) 40 and
   * the same 5 again; so the roof is 90 above the floor. On it a parapet (ma'akeh) of 3 and the
   * kaleh orev, iron blades 1 amah high so birds would not perch. 6 + 90 + 3 + 1 = 100.
   */
  roofAboveFloor: 90,
  parapet: 3,
  kalehOrev: 1,
  /**
   * Five oak lintels (malteraot) above the Ulam opening, each wider than the one below by an
   * amah on each side, the top one 30 long, with a course of stones between them (Rambam 4:8).
   * ASSUMPTION: each beam and stone course 1 amah high.
   */
  malteraot: 5,
  /** Ledges (rovdin) around the Ulam's walls: 1 amah plain, then a ledge 3 amot (Rambam 4:9). */
  rovdin: { plain: 1, ledge: 3 },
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
  /** The yesod and the height of the karnot are measured in the amah of 5 tefachim (Menachot 97a; Rambam 2:6-8). */
  yesodHeight: 5 / 6,
  sovevHeight: 5,
  topHeight: 3,
  /**
   * Each keren is an amah by an amah and 5 tefachim high, and hollow inside (Rambam 2:8, 2:16).
   * ASSUMPTION: how thick its sides are; the hollow is open at the top.
   */
  keren: { size: 1, height: 5 / 6, side: 0.2 },
  /**
   * The chut hasikra (red line) ran around the middle of its height (Middot 3:1): 6 tefachim below
   * the edge of the sovev, 29 of the 58 tefachim (Rambam 2:8-9).
   */
  redLineHeight: 29 / 6,
  /** Kevesh (ramp) on the south: 32 long, 16 wide. (Middot 3:3) */
  kevesh: { length: 32, width: 16 },
  /**
   * Two small kevashim branched off the kevesh, leading to the sovev and to the yesod,
   * separated from the Mizbeach by a hairbreadth. (Zevachim 62b; Rambam, Beit HaBechira 2:14)
   * East of the kevesh one rises to the sovev; west of it a passage comes down from the sovev and
   * a second ramp turns back to the yesod, which reaches the south side only at its western end
   * (Middot 3:1). Layout per the drawing the user chose. ASSUMPTION: their width (2 amot).
   */
  smallKevesh: { width: 2 },
  /**
   * North–south position (Rambam 5:13–15): from the north wall 60.5 amot to the Mizbeach,
   * the Mizbeach 32, the kevesh 30, and 12.5 from the kevesh to the south wall (135 in all).
   * So its centre is 9 amot south of the Heichal's centre line, "drawn to the south" (Rambam 1:6).
   */
  fromSouthWall: 12.5,
  keveshAndMizbeach: 62,
};

/** The Kiyor stood between the Ulam and the Mizbeach, drawn to the south. (Middot 3:6) Ben Katin made it 12 spouts. (Yoma 3:10) */
export const KIYOR = { spouts: 12, southOffset: 12 };

/**
 * Slaughter area north of the Mizbeach (Rambam 5:13–14), going north: 8 amot, the rings (24),
 * the tables (8 deep, 8 marble tables), Beit HaMitbachayim with its pillars and hooks (12.5),
 * then 8 amot to the north wall.
 * ringR is one ring's radius. ASSUMPTION: just wide enough to close round a lamb's neck.
 */
export const SLAUGHTER = { ringR: 0.3, toRings: 8, rings: 24, tablesDepth: 8, tables: 8, mitbachayim: 12.5, pillars: 8 };

/** Vessels of the Heichal. */
export const VESSELS = {
  /** Menorah: 18 tefachim = 3 amot high. (Menachot 28b) ASSUMPTION: branches spread north–south, facing the entrance. */
  menorahHeight: 3,
  /** How wide the Menorah is across its lamps (scripts/menorah.py). */
  menorahSpan: 2.42,
  /**
   * The Shulchan was drawn 2.5 amot from the north wall and the Menorah 2.5 from the south wall
   * (Yoma 33b). Taken as the open space between the wall and the vessel's near side.
   */
  fromWall: 2.5,
  /** Shulchan: 2 long, 1 wide, 1.5 high. (Shemot 25:23) Stands on the north side. */
  shulchan: { length: 2, width: 1, height: 1.5 },
  /** Lechem HaPanim: 12 loaves in two stacks of six; each 10 × 5 tefachim, 7 fingers high (Menachot 11:4). The 2 tefachim that stick out past the table at each end are folded up (Rambam, Temidin uMusafin 5:9), so it is 6 long as it lies. */
  loaf: { length: 6 / 6, width: 5 / 6, height: 7 / 24 },
  /** Mizbeach HaZahav: 1 × 1 × 2. (Shemot 30:2) */
  /** ASSUMPTION: the size of its horns; `at` is from the middle of the top to the middle of a horn. */
  mizbeachHaZahav: { size: 1, height: 2, keren: { at: 0.4, half: 0.08, height: 0.18 } },
  /** Even HaShetiya rose three fingerbreadths above the floor. (Yoma 5:2) */
  evenHaShetiyaHeight: 3 / 24,
};

/**
 * The names written on the 13 shofarot (Shekalim 6:5): new shekels, old shekels, bird pairs,
 * young birds for olah, wood, levonah, gold for the kaporet, and six for nedavah.
 */
export const SHOFAROT = [
  'תקלין חדתין', 'תקלין עתיקין', 'קינין', 'גוזלי עולה', 'עצים', 'לבונה', 'זהב לכפורת',
  'נדבה', 'נדבה', 'נדבה', 'נדבה', 'נדבה', 'נדבה',
];
