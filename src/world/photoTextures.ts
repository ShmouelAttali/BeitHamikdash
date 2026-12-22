import { RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { retry } from '../engine/retry';
import { PHOTO_REPEAT_Y } from './stoneShader';
import type { PbrSet } from './textures';

/**
 * Photo-scanned CC0 textures from Poly Haven (see public/textures/CREDITS.md).
 * `size` is how many amot one tile of the texture covers in the world.
 * Real-world sizes come from Poly Haven (mm / 480 per amah); some are scaled up
 * so the stones match the large Herodian blocks.
 */
export const PHOTOS = {
  marble_01: { size: (1500 / 480) * 2 }, // limestone slabs, Azara paving
  rock_tile_floor: { size: (1960 / 480) * 1.5 }, // Har HaBayit and Ezrat Nashim paving
  sandstone_courses: { size: (3000 / 480) * 2 }, // walls
  dry_ground_rocks: { size: (4000 / 480) * 6 }, // hills (large, so distant tiling doesn't show)
  castle_wall_varriation: { size: (2000 / 480) * 1.5 }, // whole stones, whitewashed: Mizbeach
  rough_wood: { size: 500 / 480 }, // firewood
  japanese_cedar_planks: { size: 1130 / 480 }, // cedar
} as const;

export type PhotoName = keyof typeof PHOTOS;
export type Photo = PbrSet & { size: number };

const cache = new Map<PhotoName, Photo>();

/** Load every photo texture. Resolves even if some fail (the procedural ones are used instead), with how many did. */
export async function loadPhotos(onProgress?: (done: number, total: number) => void): Promise<number> {
  const loader = new TextureLoader();
  const base = `${import.meta.env.BASE_URL}textures/`;
  const names = Object.keys(PHOTOS) as PhotoName[];
  const total = names.length * 3;
  let done = 0;
  let failed = 0;
  const load = (file: string, srgb: boolean) =>
    retry(() => loader.loadAsync(base + file)).then((t: Texture) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      if (file.startsWith('sandstone_courses')) t.repeat.y = PHOTO_REPEAT_Y; // wider than it is high
      if (srgb) t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      onProgress?.(++done, total);
      return t;
    });
  await Promise.all(
    names.map(async (n) => {
      try {
        const [map, normalMap, roughnessMap] = await Promise.all([
          load(`${n}_diff.webp`, true),
          load(`${n}_nor.webp`, false),
          load(`${n}_rough.webp`, false),
        ]);
        cache.set(n, { map, normalMap, roughnessMap, size: PHOTOS[n].size });
      } catch (e) {
        failed++;
        console.warn(`texture ${n} failed to load`, e);
      }
    }),
  );
  return failed;
}

/** A loaded photo texture, or undefined (then use the procedural fallback). */
export function photo(name: PhotoName): Photo | undefined {
  return cache.get(name);
}

/** Copy of a photo texture set with its own repeat (for plain planes rather than world-UV boxes). */
export function photoRepeated(name: PhotoName, worldWidth: number, worldDepth = worldWidth): Photo | undefined {
  const p = cache.get(name);
  if (!p) return undefined;
  const c = (t: Texture) => {
    const n = t.clone();
    n.repeat.set(worldWidth / p.size, worldDepth / p.size);
    n.needsUpdate = true;
    return n;
  };
  return { map: c(p.map), normalMap: c(p.normalMap), roughnessMap: c(p.roughnessMap), size: p.size };
}
