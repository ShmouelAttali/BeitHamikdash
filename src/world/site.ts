import { Box3, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { ashlarTexture, pavingTexture, terrainTexture } from './textures';
import { photo, photoRepeated } from './photoTextures';
import { worldBox } from './geometry';
import type { GroundFn } from '../engine/controls';

/** Har HaBayit is 500 × 500 amot (Mishnah Middot 2:1). */
export const MOUNT_SIZE = 500;
const HALF = MOUNT_SIZE / 2;
const WALL_DEPTH = 55; // retaining walls rise this far above the surrounding valleys
const PARAPET = 3;

export interface Site {
  group: Group;
  colliders: Box3[];
  ground: GroundFn;
  spawn: { x: number; z: number; yaw: number };
}

function terrainHeight(x: number, z: number): number {
  // The mount sits on a ridge; Kidron valley drops away to the east,
  // the Tyropoeon valley to the west, hills rise beyond.
  const d = Math.max(Math.abs(x), Math.abs(z));
  const ridge = -WALL_DEPTH + Math.max(0, d - HALF - 40) * 0.04;
  const kidron = -35 * Math.exp(-(((x - 420) / 90) ** 2));
  const hills = Math.sin(x * 0.004) * 18 + Math.cos(z * 0.005 + 1) * 14 + Math.sin((x + z) * 0.011) * 5;
  const far = Math.max(0, d - 700) * 0.08;
  return ridge + kidron + hills * Math.min(1, Math.max(0, (d - HALF - 30) / 300)) + far;
}

export function buildSite(): Site {
  const group = new Group();
  group.name = 'site';

  // --- Surrounding landscape ---
  let terr = photoRepeated('dry_ground_rocks', 8000);
  if (!terr) {
    const t0 = terrainTexture();
    for (const t of [t0.map, t0.roughnessMap, t0.normalMap]) t.repeat.set(120, 120);
    terr = { ...t0, size: 8000 / 120 };
  }
  const terrainGeo = new PlaneGeometry(8000, 8000, 256, 256);
  terrainGeo.rotateX(-Math.PI / 2);
  const p = terrainGeo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i), p.getZ(i)));
  terrainGeo.computeVertexNormals();
  const terrainMat = new MeshStandardMaterial({ map: terr.map, roughnessMap: terr.roughnessMap, normalMap: terr.normalMap, roughness: 1 });
  breakTiling(terrainMat);
  const terrain = new Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // --- Paved surface of the mount ---
  let pave = photoRepeated('rock_tile_floor', MOUNT_SIZE);
  if (!pave) {
    const p0 = pavingTexture();
    const tile = 14; // one texture tile = 14 amot
    for (const t of [p0.map, p0.roughnessMap, p0.normalMap]) t.repeat.set(MOUNT_SIZE / tile, MOUNT_SIZE / tile);
    pave = { ...p0, size: tile };
  }
  const floor = new Mesh(
    new PlaneGeometry(MOUNT_SIZE, MOUNT_SIZE).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map: pave.map, roughnessMap: pave.roughnessMap, normalMap: pave.normalMap }),
  );
  floor.receiveShadow = true;
  group.add(floor);

  // --- Retaining walls (Herodian ashlar) with a low parapet ---
  const ash = photo('large_sandstone_blocks') ?? { ...ashlarTexture(), size: 24 };
  const wallMat = new MeshStandardMaterial({ map: ash.map, roughnessMap: ash.roughnessMap, normalMap: ash.normalMap });
  const colliders: Box3[] = [];
  const thick = 6;
  const h = WALL_DEPTH + 30 + PARAPET;
  const walls: [number, number, number, number][] = [
    [0, -HALF - thick / 2, MOUNT_SIZE + thick * 2, thick], // north
    [0, HALF + thick / 2, MOUNT_SIZE + thick * 2, thick], // south
    [HALF + thick / 2, 0, thick, MOUNT_SIZE], // east
    [-HALF - thick / 2, 0, thick, MOUNT_SIZE], // west
  ];
  for (const [x, z, w, d] of walls) {
    const m = new Mesh(worldBox(w, h, d, ash.size), wallMat);
    m.position.set(x, PARAPET - h / 2, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    colliders.push(new Box3(new Vector3(x - w / 2, -h, z - d / 2), new Vector3(x + w / 2, PARAPET, z + d / 2)));
  }

  const ground: GroundFn = (x, z) => (Math.abs(x) <= HALF && Math.abs(z) <= HALF ? 0 : terrainHeight(x, z));

  // Start inside the Eastern (Shushan) Gate, facing west toward where the Temple will stand.
  return { group, colliders, ground, spawn: { x: 235, z: -87.5, yaw: 90 } };
}

/**
 * Hide the repeating pattern of a tiled ground texture when seen from far away: the texture is
 * blended with a second, larger and rotated copy of itself, and both are tinted by slow,
 * irregular patches of lighter and darker earth, so no two tiles look alike.
 */
function breakTiling(mat: MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        float tileHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tileNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tileHash(i), tileHash(i + vec2(1, 0)), f.x), mix(tileHash(i + vec2(0, 1)), tileHash(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 uvA = vMapUv;
          vec2 uvB = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.31 + vec2(0.37, 0.71);
          float n = tileNoise(vMapUv * 0.35) * 0.65 + tileNoise(vMapUv * 1.3) * 0.35;
          vec4 tA = texture2D(map, uvA);
          vec4 tB = texture2D(map, uvB);
          vec4 sampledDiffuseColor = mix(tA, tB, smoothstep(0.3, 0.7, n));
          // broad patches of lighter and darker, redder and paler earth
          float m = tileNoise(vMapUv * 0.06);
          sampledDiffuseColor.rgb *= mix(vec3(0.82, 0.78, 0.74), vec3(1.1, 1.05, 0.98), m);
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
  };
}
