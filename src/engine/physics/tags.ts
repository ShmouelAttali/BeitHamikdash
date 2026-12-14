import type { Object3D } from 'three';

/**
 * Tags the modeling code puts on meshes so the engine knows how to treat them.
 * They live in `object.userData` and are inherited by children, so tagging a
 * group tags everything inside it (a child can override).
 *
 *   userData.collision = 'solid'    blocks walking, uses the object's bounding box (cheap; best for walls, pillars, boxes)
 *   userData.collision = 'mesh'     blocks walking, uses the exact triangles (for curved or concave shapes)
 *   userData.collision = 'walkable' a floor, step, ramp or roof the player can stand on (its sides block like walls)
 *   userData.collision = 'none'     ignored (decoration, cloth, flames); this is also the default when untagged
 *   userData.surface   = 'stone' | 'marble' | 'wood' | 'dirt' | 'metal'  sound of footsteps on it
 *   userData.dynamic   = true       the collider moves (doors); its bounds are refreshed every frame
 */
export type CollisionKind = 'solid' | 'mesh' | 'walkable' | 'none';
export type Surface = 'stone' | 'marble' | 'wood' | 'dirt' | 'metal';

export function tagSolid<T extends Object3D>(obj: T, precise = false): T {
  obj.userData.collision = precise ? 'mesh' : 'solid';
  return obj;
}

export function tagWalkable<T extends Object3D>(obj: T, surface: Surface = 'stone'): T {
  obj.userData.collision = 'walkable';
  obj.userData.surface = surface;
  return obj;
}

export function tagNone<T extends Object3D>(obj: T): T {
  obj.userData.collision = 'none';
  return obj;
}

export function tagSurface<T extends Object3D>(obj: T, surface: Surface): T {
  obj.userData.surface = surface;
  return obj;
}

/** Look up a userData key on the object or its nearest tagged ancestor. */
export function inherited<T>(obj: Object3D | null, key: string): T | undefined {
  for (let o = obj; o; o = o.parent) {
    if (o.userData[key] !== undefined) return o.userData[key] as T;
  }
  return undefined;
}
