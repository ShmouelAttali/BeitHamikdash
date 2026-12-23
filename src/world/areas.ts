import { HEICHAL as H } from './measurements';
import type { Layout } from './temple';

export type AreaId =
  | 'harHaBayit' | 'cheil' | 'ezratNashim' | 'ezratYisrael' | 'ezratKohanim'
  | 'azara' | 'ulam' | 'cell' | 'heichal' | 'kodeshHaKodashim';

/** Which part of the Temple a point on the ground is in. */
export function areaAt(L: Layout, x: number, z: number): AreaId {
  const inZ = z >= L.ZN && z <= L.ZS;
  const bodyZ = Math.abs(z - L.C) <= L.innerHalf;
  if (x <= L.kkEast && x >= L.kkWest && bodyZ) return 'kodeshHaKodashim';
  if (x <= L.hallEast && x > L.kkEast && bodyZ) return 'heichal';
  if (x <= L.cell.x1 && x >= L.cell.x0 && z >= L.cell.z0 && z < L.C - L.innerHalf) return 'cell';
  if (x <= L.xUlamFront && x > L.xUlamFront - H.ulamSectionDepth && Math.abs(z - L.C) <= H.frontWidth / 2) return 'ulam';
  if (inZ && x >= L.xYisrael && x <= L.AE) return 'ezratYisrael';
  if (inZ && x >= L.xYisrael - 11 && x < L.xYisrael) return 'ezratKohanim';
  if (inZ && x >= L.AW && x < L.xYisrael - 11) return 'azara';
  if (inZ && x > L.AE && x <= L.ENE + 5) return 'ezratNashim';
  const s = L.soreg;
  if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return 'cheil';
  return 'harHaBayit';
}
