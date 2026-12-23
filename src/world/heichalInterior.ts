import {
  CanvasTexture, DataTexture, Material, Mesh, MeshStandardMaterial, Object3D, RepeatWrapping, RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { Builder } from './builder';
import { HEICHAL as H } from './measurements';
import { photo } from './photoTextures';
import { dressedStone } from './mouldings';
import type { Layout } from './temple';

/**
 * The inside of the Heichal and the Kodesh HaKodashim: walls lined with gold plates over cedar
 * ("the whole house was overlaid with gold, except behind the doors", Middot 4:1), a cedar
 * ceiling, and lighting kept dim so that the Menorah is what lights the room.
 *
 * Sky and bounce light reach every material in the scene, roof or no roof. Inside, we turn that
 * indirect light down with a black ambient-occlusion map, which three.js applies to indirect
 * light only. Direct light, such as the Menorah's flames, still lights the room in full.
 */
const INDOOR = 0.62; // how much of the sky/bounce light is taken away indoors

let blackAo: DataTexture | null = null;
function aoTexture(): DataTexture {
  if (!blackAo) {
    blackAo = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat);
    blackAo.needsUpdate = true;
  }
  return blackAo;
}

const indoorCache = new Map<string, Material>();
/**
 * An indoor copy of a material: same look, but only a little sky light. Polished metal keeps
 * more of its reflections, or gold would look like dull brass in the dark.
 */
export function indoor(m: Material): Material {
  const key = m.uuid;
  let c = indoorCache.get(key);
  if (!c) {
    c = m.clone();
    if (m.userData.stone) {
      // (cloning leaves a material's own shader behind)
      c.onBeforeCompile = m.onBeforeCompile;
      c.customProgramCacheKey = m.customProgramCacheKey;
    }
    const s = c as MeshStandardMaterial;
    if ('aoMap' in s) {
      s.aoMap = aoTexture();
      s.aoMapIntensity = (s.metalness ?? 0) > 0.8 ? INDOOR * 0.6 : INDOOR;
    }
    indoorCache.set(key, c);
  }
  return c;
}

/** Switch everything under `root` to indoor lighting. */
export function makeIndoor(root: Object3D): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.material = Array.isArray(m.material) ? m.material.map(indoor) : indoor(m.material);
  });
}

/** Gold plates in frames, hammered over the cedar panels beneath. */
function goldPanelTextures(): { map: CanvasTexture; bump: CanvasTexture } {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = b.height = S;
  const h = b.getContext('2d')!;
  // base: warm gold with hammered unevenness
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#f4d27a');
  grad.addColorStop(0.5, '#e6b955');
  grad.addColorStop(1, '#f7da8a');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, S, S);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2500; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 2 + rnd() * 6;
    const v = rnd();
    g.fillStyle = `rgba(${v > 0.5 ? '255,236,170' : '150,100,30'},${0.05 + rnd() * 0.06})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    h.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},0.06)`;
    h.beginPath();
    h.arc(x, y, r, 0, Math.PI * 2);
    h.fill();
  }
  // a raised frame around the plate, and a seam where plates meet
  const frame = (ctx: CanvasRenderingContext2D, light: string, dark: string) => {
    ctx.lineWidth = 8;
    ctx.strokeStyle = dark;
    ctx.strokeRect(7, 7, S - 14, S - 14);
    ctx.lineWidth = 8;
    ctx.strokeStyle = light;
    ctx.strokeRect(30, 30, S - 60, S - 60);
  };
  frame(g, 'rgba(255,244,200,0.75)', 'rgba(150,100,35,0.5)');
  frame(h, '#ffffff', '#000000');
  // a rosette in the middle of each plate
  const rosette = (ctx: CanvasRenderingContext2D, fill: string) => {
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.fillStyle = fill;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.ellipse(0, 52, 22, 52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  rosette(g, 'rgba(255,232,160,0.35)');
  rosette(h, 'rgba(255,255,255,0.55)');
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  const bump = new CanvasTexture(b);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, bump };
}

export function buildHeichalInterior(L: Layout): Builder {
  const b = new Builder('heichal-interior', true);
  const fl = L.heichalFloor;
  const ceil = fl + H.hallHeight;
  const zN = L.C - L.innerHalf;
  const zS = L.C + L.innerHalf;
  const x0 = L.kkWest; // west end of the Kodesh HaKodashim
  const x1 = L.hallEast; // east end of the Heichal hall
  const d = 0.07; // lining stands off the stone (which is drawn up to 0.048 larger) so the two never fight

  const tex = goldPanelTextures();
  const goldPlates = new MeshStandardMaterial({
    map: tex.map, bumpMap: tex.bump, bumpScale: 1.5, color: 0xffffff, metalness: 0.4, roughness: 0.42,
  });
  const cedarP = photo('japanese_cedar_planks');
  const cedar = new MeshStandardMaterial({
    color: cedarP ? 0xb08660 : 0x7a4b2a, map: cedarP?.map, normalMap: cedarP?.normalMap, roughnessMap: cedarP?.roughnessMap,
    roughness: 0.7,
  });
  const gold = indoor(goldPlates);
  const ceilMat = indoor(cedar);
  const PLATE = 5; // one gold plate every 5 amot

  // north and south walls, the west wall of the Kodesh HaKodashim, and the east wall with its door
  const D = H.cell.doorway; // into the cell on the north, by which the great gate was reached each morning
  b.wall(x0, x1, fl, ceil, zN + d, zN + d + 0.05, gold, PLATE, [{ at: L.cell.doorX, width: D.width, bottom: fl, top: fl + D.height }]);
  b.box(x0, x1, fl, ceil, zS - d - 0.05, zS - d, gold, PLATE, false);
  b.box(x0 + d, x0 + d + 0.05, fl, ceil, zN, zS, gold, PLATE, false);
  b.wall(x1 - d - 0.05, x1 - d, fl, ceil, zN, zS, gold, PLATE, [
    { at: L.C, width: H.heichalGate.width, bottom: fl, top: fl + H.heichalGate.height },
  ]);
  // cedar ceiling with beams
  b.box(x0, x1, ceil - d - 0.05, ceil - d, zN, zS, ceilMat, 2.5, false);
  for (let x = x0 + 2.5; x < x1; x += 5) b.box(x - 0.35, x + 0.35, ceil - 0.9, ceil - d, zN, zS, ceilMat, 2.5, false);
  // stone floor
  const marbleP = photo('marble_01');
  const floor = new MeshStandardMaterial({ map: marbleP?.map, normalMap: marbleP?.normalMap, roughnessMap: marbleP?.roughnessMap, color: 0xe8e2d6 });
  const FLOOR = marbleP?.size ?? 6;
  b.box(x0, x1, fl, fl + d, zN, zS, indoor(floor), FLOOR, false).userData.surface = 'marble';

  // The cell in the north-east corner (Middot 4:3), between the pishpash and the Heichal: plain
  // stone, dark but for the light brought into it. ASSUMPTION: its finish.
  {
    const c = L.cell;
    const top = fl + H.cell.height;
    const courses = photo('sandstone_courses');
    const stone = indoor(courses ? new MeshStandardMaterial({ map: courses.map, normalMap: courses.normalMap, roughnessMap: courses.roughnessMap }) : dressedStone());
    const T = courses?.size ?? 8;
    const s = 0.05; // thickness of the lining
    const dx0 = c.doorX - D.width / 2;
    const dx1 = c.doorX + D.width / 2;
    const P = H.pishpash;
    b.box(c.x0, c.x1, fl, top, c.z0 + d, c.z0 + d + s, stone, T, false);
    b.box(c.x0 + d, c.x0 + d + s, fl, top, c.z0, c.z1, stone, T, false);
    b.wall(c.x0, c.x1, fl, top, c.z1 - d - s, c.z1 - d, stone, T, [{ at: c.doorX, width: D.width, bottom: fl, top: fl + D.height }]);
    // (this one is longer up than along: laid out by hand, as `wall` does)
    const pz0 = c.pishpashZ - P.width / 2;
    const pz1 = c.pishpashZ + P.width / 2;
    b.box(c.x1 - d - s, c.x1 - d, fl, top, c.z0, pz0, stone, T, false);
    b.box(c.x1 - d - s, c.x1 - d, fl, top, pz1, c.z1, stone, T, false);
    b.box(c.x1 - d - s, c.x1 - d, fl + P.height, top, pz0, pz1, stone, T, false);
    b.box(c.x0, c.x1, fl, fl + d, c.z0, c.z1, indoor(floor), FLOOR, false).userData.surface = 'marble';
    b.box(c.x0, c.x1, top - d - s, top - d, c.z0, c.z1, ceilMat, 2.5, false);
    for (let x = c.x0 + 1.5; x < c.x1; x += 3) b.box(x - 0.25, x + 0.25, top - 0.6, top - d, c.z0, c.z1, ceilMat, 2.5, false);
    // the way through the wall of the Heichal
    b.box(dx0 + d, dx0 + d + s, fl, fl + D.height, c.z1 - d, zN + d, stone, T, false);
    b.box(dx1 - d - s, dx1 - d, fl, fl + D.height, c.z1 - d, zN + d, stone, T, false);
    b.box(dx0, dx1, fl + D.height - d - s, fl + D.height - d, c.z1 - d, zN + d, stone, T, false);
    b.box(dx0, dx1, fl, fl + d, c.z1, zN, indoor(floor), FLOOR, false).userData.surface = 'marble';
    // its other three openings (Middot 4:3), closed: to the next cell, to the mesibah, and up to
    // the cell above it. ASSUMPTION: where each was, and that they had wooden doors.
    const wood = indoor(new MeshStandardMaterial({ color: 0x8a6240, map: cedarP?.map, normalMap: cedarP?.normalMap, roughness: 0.75 }));
    const iron = indoor(new MeshStandardMaterial({ color: 0x3d3c3a, metalness: 0.8, roughness: 0.5 }));
    const zm = (c.z0 + c.z1) / 2;
    const xm = c.x0 + 5.4;
    b.box(c.x0 + d, c.x0 + 0.3, fl, fl + 6, zm - 1.4, zm + 1.4, wood, 2.5, false);
    b.box(xm - 1.4, xm + 1.4, fl, fl + 6, c.z0 + d, c.z0 + 0.3, wood, 2.5, false);
    for (const y of [1.2, 4.6]) {
      b.box(c.x0 + 0.3, c.x0 + 0.36, fl + y, fl + y + 0.25, zm - 1.35, zm + 1.1, iron, 2, false);
      b.box(xm - 1.35, xm + 1.1, fl + y, fl + y + 0.25, c.z0 + 0.3, c.z0 + 0.36, iron, 2, false);
    }
    b.box(c.x0 + 1.9, c.x0 + 4.1, top - 0.7, top - 0.55, zm - 1.1, zm + 1.1, wood, 2.5, false);
  }
  return b;
}
