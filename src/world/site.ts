import {
  Box3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { ashlarTexture, pavingTexture, terrainTexture } from './textures';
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
  const terr = terrainTexture();
  for (const t of [terr.map, terr.roughnessMap, terr.normalMap]) t.repeat.set(120, 120);
  const terrainGeo = new PlaneGeometry(8000, 8000, 256, 256);
  terrainGeo.rotateX(-Math.PI / 2);
  const p = terrainGeo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i), p.getZ(i)));
  terrainGeo.computeVertexNormals();
  const terrain = new Mesh(
    terrainGeo,
    new MeshStandardMaterial({ map: terr.map, roughnessMap: terr.roughnessMap, normalMap: terr.normalMap, roughness: 1 }),
  );
  terrain.receiveShadow = true;
  group.add(terrain);

  // --- Paved surface of the mount ---
  const pave = pavingTexture();
  const tile = 14; // one texture tile = 14 amot
  for (const t of [pave.map, pave.roughnessMap, pave.normalMap]) t.repeat.set(MOUNT_SIZE / tile, MOUNT_SIZE / tile);
  const floor = new Mesh(
    new PlaneGeometry(MOUNT_SIZE, MOUNT_SIZE).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map: pave.map, roughnessMap: pave.roughnessMap, normalMap: pave.normalMap }),
  );
  floor.receiveShadow = true;
  group.add(floor);

  // --- Retaining walls (Herodian ashlar) with a low parapet ---
  const ash = ashlarTexture();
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
    const m = new Mesh(worldBox(w, h, d, 24), wallMat);
    m.position.set(x, PARAPET - h / 2, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    colliders.push(new Box3(new Vector3(x - w / 2, -h, z - d / 2), new Vector3(x + w / 2, PARAPET, z + d / 2)));
  }

  // --- Temporary material samples near the start point (replaced in step 2–3) ---
  const samples = new Group();
  samples.name = 'material-samples';
  const marble = new MeshPhysicalMaterial({ color: 0xf4efe6, roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const gold = new MeshStandardMaterial({ color: 0xffc35c, metalness: 1, roughness: 0.22 });
  const cedar = new MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.7 });
  const col = new Mesh(new CylinderGeometry(1.2, 1.4, 14, 48), marble);
  col.position.set(200, 7, -12);
  const ball = new Mesh(new SphereGeometry(2, 64, 32), gold);
  ball.position.set(200, 2, 0);
  const beam = new Mesh(worldBox(4, 4, 4, 4), cedar);
  beam.position.set(200, 2, 12);
  for (const m of [col, ball, beam]) {
    m.castShadow = m.receiveShadow = true;
    samples.add(m);
    colliders.push(new Box3().setFromObject(m));
  }
  group.add(samples);

  const ground: GroundFn = (x, z) => (Math.abs(x) <= HALF && Math.abs(z) <= HALF ? 0 : terrainHeight(x, z));

  // Start inside the Eastern (Shushan) Gate, facing west toward where the Temple will stand.
  return { group, colliders, ground, spawn: { x: 235, z: 0, yaw: 90 } };
}
