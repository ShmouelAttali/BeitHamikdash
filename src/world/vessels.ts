import { sootOn } from './soot';
import { waterMaterial } from './water';
import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry,
  LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight,
  BackSide, ShapeUtils, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { Builder } from './builder';
import { worldBox } from './geometry';
import { KIYOR, LEVELS, MIZBEACH as M, PISPASIN, SHOFAROT, SLAUGHTER, VESSELS as V } from './measurements';
import type { Layout } from './temple';
import { clonePbr, fieldstoneTexture, marbleTexture } from './textures';
import { photo } from './photoTextures';
import { model, modelBox } from './models';
import { buildParochot } from './parochet';
import { buildGoldVine } from './vine';
import { at, beads, block, hammered, hook, joined, leg, rosette, side, sweepRect, table, turned, warmMetal } from './furniture';

/**
 * The Mizbeach, Kiyor, slaughter area and the vessels inside the Heichal.
 * Each item is a named Group ("item:<id>") so info cards and animations can find it;
 * empty Object3Ds named "anchor:<id>" mark where fire, smoke or light effects belong.
 */
export interface Vessels {
  group: Group;
  builder: Builder;
  items: Record<string, Object3D>;
  /** places to jump to from the big map */
  points: Record<string, { x: number; z: number; yaw: number }>;
}

const gold = () => warmMetal(new MeshPhysicalMaterial({
  color: 0xf2c15a, metalness: 1, roughness: 0.2, clearcoat: 0.3, envMapIntensity: 2.4, normalMap: hammered(), normalScale: new Vector2(0.35, 0.35),
}));
const shadowed = <T extends Mesh>(m: T): T => {
  m.castShadow = m.receiveShadow = true;
  return m;
};

function anchor(name: string, x: number, y: number, z: number): Object3D {
  const o = new Object3D();
  o.name = `anchor:${name}`;
  o.position.set(x, y, z);
  return o;
}

function item(id: string): Group {
  const g = new Group();
  g.name = `item:${id}`;
  return g;
}

export function buildVessels(L: Layout): Vessels {
  const b = new Builder('vessels');
  const items: Record<string, Object3D> = {};
  const points: Vessels['points'] = {};
  const add = (g: Group) => {
    items[g.name.slice(5)] = g;
    b.group.add(g);
  };

  // whole field stones, never cut or touched by iron, whitewashed (Middot 3:4); not dressed blocks
  const stones = fieldstoneTexture();
  const plaster = new MeshStandardMaterial({
    map: stones.map, normalMap: stones.normalMap, roughnessMap: stones.roughnessMap, roughness: 1, color: 0xfff3e0,
  });
  const ms = clonePbr(marbleTexture(512));
  const marble = new MeshPhysicalMaterial({ map: ms.map, roughnessMap: ms.roughnessMap, normalMap: ms.normalMap, clearcoat: 0.3 });
  const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.3, envMapIntensity: 2.5 });
  const cedarPhoto = photo('japanese_cedar_planks');
  const cedar = new MeshStandardMaterial({
    color: cedarPhoto ? 0xc9a27e : 0x7a4b2a, map: cedarPhoto?.map, normalMap: cedarPhoto?.normalMap,
    roughnessMap: cedarPhoto?.roughnessMap, roughness: 0.75,
  });
  const woodPhoto = photo('rough_wood');
  const firewood = woodPhoto
    ? new MeshStandardMaterial({ map: woodPhoto.map, normalMap: woodPhoto.normalMap, roughnessMap: woodPhoto.roughnessMap })
    : cedar;
  const red = new MeshStandardMaterial({ color: 0xb3121c, roughness: 0.55 });
  const GOLD = gold();
  const y0 = L.azaraFloor;

  // ================= Mizbeach =================
  {
    const g = item('mizbeach');
    const zSouth = L.ZS - M.fromSouthWall - (M.keveshAndMizbeach - M.base); // south face of the Mizbeach
    const cz = zSouth - M.base / 2;
    const cx = L.xYisrael - 11 - M.base / 2;
    const topY = y0 + M.yesodHeight + M.sovevHeight + M.topHeight;
    const sovevSize = M.base - 2;
    const topSize = M.base - 4;
    // the body up to the sovev (30 x 30) and the top tier (28 x 28)
    b.box(cx - sovevSize / 2, cx + sovevSize / 2, y0, y0 + M.yesodHeight + M.sovevHeight, cz - sovevSize / 2, cz + sovevSize / 2, plaster, 6, false);
    b.box(cx - topSize / 2, cx + topSize / 2, y0 + M.yesodHeight + M.sovevHeight, topY, cz - topSize / 2, cz + topSize / 2, plaster, 6, false);
    // the yesod (Middot 3:1): along the whole north and west sides, and only one amah
    // into the south side and one amah into the east side
    const yesodY = y0 + M.yesodHeight;
    const o = M.base / 2; // 16
    const i = sovevSize / 2; // 15
    const yesodParts: [number, number, number, number][] = [
      [cx - o, cx + o, cz - o, cz - i], // north
      [cx - o, cx - i, cz - i, cz + o], // west
      [cx + i, cx + o, cz - i, cz - i + 1], // one amah on the east, at the north end
      [cx - i, cx - i + 1, cz + i, cz + o], // one amah on the south, at the west end
    ];
    for (const [x0, x1, z0, z1] of yesodParts) {
      b.box(x0, x1, y0, yesodY, z0, z1, plaster, 6, false);
      b.zone(x0, x1, z0, z1, yesodY);
    }
    // the sovev: a one-amah walkway around the top tier
    b.zone(cx - sovevSize / 2, cx + sovevSize / 2, cz - sovevSize / 2, cz + sovevSize / 2, y0 + M.yesodHeight + M.sovevHeight);
    // chut hasikra – red line around the middle
    // It stands a little proud of the stone (more than the builder's anti-flicker growth),
    // or the body's faces would hide it.
    const s = M.base - 2 + 0.16;
    b.box(cx - s / 2, cx + s / 2, y0 + M.redLineHeight - 0.15, y0 + M.redLineHeight + 0.15, cz - s / 2, cz + s / 2, red, 4, false);
    // karnot: an amah by an amah and 5 tefachim high, at the four corners of the top. They were
    // hollow (Rambam 2:8), so each is four sides round an open middle.
    const kh = M.keren.size / 2;
    const k = topSize / 2 - kh;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const [x0, x1, z0, z1] = [cx + dx * k - kh, cx + dx * k + kh, cz + dz * k - kh, cz + dz * k + kh];
      const kt = topY + M.keren.height;
      const w = M.keren.side;
      const grow = Builder.grow(); // one for all four sides, so they meet without a step
      b.box(x0, x1, topY, kt, z0, z0 + w, plaster, 2, false, grow);
      b.box(x0, x1, topY, kt, z1 - w, z1, plaster, 2, false, grow);
      b.box(x0, x0 + w, topY, kt, z0 + w, z1 - w, plaster, 2, false, grow);
      b.box(x1 - w, x1, topY, kt, z0 + w, z1 - w, plaster, 2, false, grow);
    }
    // The top: an amah for the karnot, an amah where the kohanim walked, and the place of the
    // fires inside (Middot 3:1). Soot and ash lie there, most of all round the two ma'arachot, so the
    // walkway stands out white. ASSUMPTION: how much; it was whitewashed twice a year (Middot 3:4).
    {
      const fa = topSize / 2 - 2;
      const soot = new MeshStandardMaterial({
        map: stones.map, normalMap: stones.normalMap, roughnessMap: stones.roughnessMap, roughness: 1, color: 0xfff3e0,
      });
      sootOn(soot, { x: cx, z: cz, half: fa }, [
        { x: cx + 6, z: cz, half: 2.4, reach: 5 }, // the great ma'arachah
        { x: cx - topSize / 2 + 4, z: cz + topSize / 2 - 4, half: 1, reach: 2.2 }, // the second one
      ]);
      b.box(cx - fa, cx + fa, topY - 0.5, topY + 0.02, cz - fa, cz + fa, soot, 6, false, 0.05); // (above the plaster, whichever growth that got)
    }
    // Two silver cups (sefalim) at the south-west corner, for the libations: the western one
    // for water, the eastern one for wine (Sukkah 4:9)
    {
      const silverCup = new MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.25, envMapIntensity: 2 });
      const cupGeo = new LatheGeometry(
        [new Vector2(0, 0), new Vector2(0.12, 0), new Vector2(0.14, 0.05), new Vector2(0.2, 0.3), new Vector2(0.22, 0.32), new Vector2(0.2, 0.32), new Vector2(0.17, 0.07), new Vector2(0, 0.06)],
        24,
      );
      cupGeo.computeVertexNormals();
      const sz = cz + topSize / 2 - 0.45;
      for (const [i, x] of [cx - topSize / 2 + 1.35, cx - topSize / 2 + 1.9].entries()) {
        const cup = shadowed(new Mesh(cupGeo, silverCup));
        cup.position.set(x, topY + 0.07, sz);
        cup.name = i === 0 ? 'sefel-mayim' : 'sefel-yayin';
        // a hole in the bottom of each, like a thin nostril, the wine's wider than the water's (Sukkah 4:9)
        const hole = new Mesh(new CircleGeometry(i === 0 ? 0.022 : 0.036, 16), new MeshStandardMaterial({ color: 0x0c0908, roughness: 1 }));
        hole.rotation.x = -Math.PI / 2;
        hole.position.y = 0.0635;
        cup.add(hole);
        g.add(cup);
      }
    }
    // The two holes like thin nostrils at the south-west corner of the yesod, where the blood
    // poured on the west and south sides went down to the channel (Middot 3:2)
    const holeMat = new MeshStandardMaterial({ color: 0x1a1512, roughness: 1 });
    {
      const holeGeo = new CircleGeometry(0.09, 16);
      holeGeo.rotateX(-Math.PI / 2);
      for (const dz of [0.25, 0.7]) {
        const h = new Mesh(holeGeo, holeMat);
        h.position.set(cx - M.base / 2 + 0.5, yesodY + 0.06, cz + sovevSize / 2 + dz);
        g.add(h);
      }
    }
    // On the floor below that corner, an amah-square marble slab with a ring fixed in it,
    // through which they went down to the shitin to clean them (Middot 3:3)
    {
      const sx = cx - M.base / 2 - 0.7;
      const sz = cz + sovevSize / 2 - 0.2;
      b.box(sx - 0.5, sx + 0.5, y0, y0 + 0.09, sz - 0.5, sz + 0.5, marble, 2, false);
      const ringGeo = new TorusGeometry(0.16, 0.03, 8, 20);
      ringGeo.rotateX(Math.PI / 2);
      const ring = shadowed(new Mesh(ringGeo, bronze));
      ring.position.set(sx, y0 + 0.12, sz);
      g.add(ring);
    }
    // kevesh (ramp) on the south, rising northward
    const kLen = M.keveshAndMizbeach - M.base;
    // the rovuvah: an amah-square window in the west side of the kevesh, where a bird sin-offering
    // that became unfit was put until it spoiled (Middot 3:3). ASSUMPTION: near the foot, its sill
    // a little above the floor, one amah deep. It is cut through the kevesh's west face as a real
    // opening, with stone walls inside, so it reads as a hollow and not as a black plate.
    const ROV = { z: kLen / 2 - 6.5, y0: 0.15, y1: 1.15, half: 0.5, depth: 1 };
    const ramp = shadowed(new Mesh(buildRamp(M.kevesh.width, kLen, topY - y0, ROV), plaster));
    ramp.position.set(cx, y0, zSouth + kLen / 2);
    b.group.add(ramp);
    b.zone(cx - M.kevesh.width / 2, cx + M.kevesh.width / 2, zSouth, zSouth + kLen, (_x, z) => y0 + ((zSouth + kLen - z) / kLen) * (topY - y0));
    // the kevesh is 32 long but only 30 stand on the ground: its last 2 amot fly out over the
    // yesod and the sovev, with a little air between it and the Mizbeach, so the limbs were
    // thrown across onto the fire (Rambam, Beit HaBechirah 2:13)
    const AIR = 0.12;
    b.box(cx - M.kevesh.width / 2, cx + M.kevesh.width / 2, topY - 0.9, topY, zSouth - 2 + AIR, zSouth, plaster, 6, false);
    b.zone(cx - M.kevesh.width / 2, cx + M.kevesh.width / 2, zSouth - 2, zSouth, topY);
    {
      // the inside of the rovuvah: the walls of a one-amah box, seen from within (BackSide), so its
      // open west face is the hole cut in the kevesh. The stone is a little darker, as in a hollow.
      const inside = plaster.clone();
      inside.side = BackSide;
      inside.color.setHex(0x8f857c);
      const niche = new Mesh(worldBox(ROV.depth, ROV.y1 - ROV.y0, 2 * ROV.half, 6), inside);
      niche.position.set(cx - M.kevesh.width / 2 + ROV.depth / 2, y0 + (ROV.y0 + ROV.y1) / 2, zSouth + kLen / 2 + ROV.z);
      niche.receiveShadow = true;
      const rovuvah = item('rovuvah');
      rovuvah.add(niche);
      add(rovuvah);
    }
    // the top (walkable), surrounded by the karnot
    b.zone(cx - (M.base - 4) / 2, cx + (M.base - 4) / 2, cz - (M.base - 4) / 2, cz + (M.base - 4) / 2, topY);

    // The two small kevashim (Rambam, Beit HaBechirah 2:14), as in the drawing the user sent:
    // on the east of the kevesh, one rises from the floor to the sovev; on the west, a passage
    // runs down from the sovev, and from its foot a second small ramp turns back and goes down
    // to the yesod at the south-west corner.
    {
      const w = M.smallKevesh.width;
      const kw = M.kevesh.width / 2;
      const sovevY = y0 + M.yesodHeight + M.sovevHeight;
      // They stood apart from the Mizbeach by a hairbreadth: the stone stops just short of it,
      // and only the walkable floor bridges the hair-thin gap.
      const HAIR = 0.06;
      // a warmer stone than the kevesh, so the small kevashim read as their own ramps
      const smallStone = plaster.clone();
      smallStone.color.setHex(0xe8c9a0);
      // a solid slope from the floor, top at hS on its south end and hN on its north end
      const slope = (g: Group, x0: number, x1: number, z0: number, z1: number, hN: number, hS: number, gapNorth = false) => {
        const zn = gapNorth ? z0 + HAIR : z0;
        const geo = worldBox(x1 - x0, 1, z1 - zn, 6);
        const pos = geo.getAttribute('position') as BufferAttribute;
        for (let k = 0; k < pos.count; k++) {
          const top = pos.getY(k) > 0;
          const south = pos.getZ(k) > 0;
          pos.setY(k, top ? (south ? hS : hN) - y0 : 0);
        }
        geo.computeVertexNormals();
        // planar UVs in world units, so the stone is not stretched on the sloped sides
        const nor = geo.getAttribute('normal') as BufferAttribute;
        const uv = geo.getAttribute('uv') as BufferAttribute;
        for (let k = 0; k < pos.count; k++) {
          const [nx, ny] = [Math.abs(nor.getX(k)), Math.abs(nor.getY(k))];
          const [px, py, pz] = [pos.getX(k), pos.getY(k), pos.getZ(k)];
          if (ny > 0.7) uv.setXY(k, px / 6, pz / 6);
          else if (nx > 0.7) uv.setXY(k, pz / 6, py / 6);
          else uv.setXY(k, px / 6, py / 6);
        }
        const m = shadowed(new Mesh(geo, smallStone));
        m.position.set((x0 + x1) / 2, y0, (zn + z1) / 2);
        m.userData.surface = 'stone';
        g.add(m);
        b.zone(x0, x1, z0, z1, hN === hS ? hN : (_x, z) => hN + ((z - z0) / (z1 - z0)) * (hS - hN));
      };
      // east: up from the floor at the foot of the kevesh to the sovev
      const toSovev = item('kevesh-katan-sovev');
      slope(toSovev, cx + kw, cx + kw + w, zSouth, zSouth + kLen, sovevY, y0);
      slope(toSovev, cx + kw, cx + kw + w, zSouth - 1, zSouth, sovevY, sovevY, true);
      add(toSovev);
      points['kevesh-katan'] = { x: cx + kw + w / 2, z: zSouth + 12, yaw: 0 };
      // west: down from the sovev beside the kevesh, then back north and down to the yesod
      const toYesod = item('kevesh-katan-yesod');
      const run = 14;
      const midY = (sovevY + yesodY) / 2;
      slope(toYesod, cx - kw - w, cx - kw, zSouth - 1, zSouth, sovevY, sovevY, true);
      slope(toYesod, cx - kw - w, cx - kw, zSouth, zSouth + run, sovevY, midY);
      slope(toYesod, cx - kw - 2 * w, cx - kw - w, zSouth + run - w, zSouth + run, midY, midY);
      slope(toYesod, cx - kw - 2 * w, cx - kw - w, zSouth, zSouth + run - w, yesodY, midY);
      // and west along the south face to the yesod's corner
      slope(toYesod, cx - M.base / 2 + 2, cx - kw - w, zSouth - 1, zSouth, yesodY, yesodY, true);
      add(toYesod);
    }
    // the silver machta waits on a stone block east of the kevesh foot (ASSUMPTION: its place)
    {
      const mx = cx + M.kevesh.width / 2 + M.smallKevesh.width + 2; // past the small kevesh
      const mz = zSouth + kLen - 3;
      const block = b.box(mx - 0.6, mx + 0.6, y0, y0 + 1.1, mz - 0.6, mz + 0.6, plaster, 2);
      block.userData.surface = 'stone';
      // on the top as it is drawn: a box is drawn a hair larger than its size (Builder.box), and
      // that hair would hide the thin floor of the pan
      g.add(anchor('tool-machta', mx, new Box3().setFromObject(block).max.y, mz));
    }
    // west of the kevesh: a marble table for the limbs and a silver one for the vessels (Shekalim 6:4).
    {
      const tx = cx - M.kevesh.width / 2 - 2 * M.smallKevesh.width - 2; // past the small kevashim
      const silver = new MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.25, envMapIntensity: 2 });
      for (const [z, mat] of [[zSouth + 12, marble], [zSouth + 17, silver]] as const) {
        const m = joined(table(2, 1.5, 1.35, 0.1), mat);
        m.position.set(tx, y0, z);
        b.group.add(m);
        b.colliders.push(boxCollider(tx - 1, tx + 1, y0, y0 + 1.35, z - 0.75, z + 0.75));
      }
    }
    // The two silver trumpets have a stand of their own just north of the row of the Levi'im, away from
    // the Mizbeach and beside the Levi'im, whose song they joined (Tamid 7:3).
    // ASSUMPTION: where they were kept between uses is not given.
    {
      const silver = new MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.25, envMapIntensity: 2 });
      const sx = L.xYisrael - 3.5;
      const sz = L.C - 22;
      const stand = joined([
        sweepRect(0.84, 0.54, [[-0.08, 1.2], [0, 1.22], [0.04, 1.26], [0.06, 1.3], [0.05, 1.35]]),
        sweepRect(0.5, 0.35, [[0.1, 0], [0.1, 0.05], [0.04, 0.08], [0, 0.12]]),
        turned([[0.24, 0.1], [0.2, 0.16], [0.1, 0.24], [0.08, 0.5], [0.12, 0.6], [0.14, 0.64], [0.12, 0.68], [0.08, 0.78], [0.1, 1.05], [0.22, 1.2]], 20),
      ], silver);
      stand.position.set(sx, y0, sz);
      b.group.add(stand);
      b.colliders.push(boxCollider(sx - 0.9, sx + 0.9, y0, y0 + 1.35, sz - 0.6, sz + 0.6));
      g.add(anchor('tool-chatzotzrah', sx, y0 + 1.35, sz));
    }
    // no wall colliders: the stepped ground zones (1, then 5, then 3 amot up) already stop
    // a player from climbing anywhere except the yesod ledge and the kevesh
    // the wood of the ma'arachah
    const logs = new Group();
    const logGeo = new CylinderGeometry(0.25, 0.28, 5, 10);
    logGeo.rotateZ(Math.PI / 2);
    for (let layer = 0; layer < 4; layer++) {
      for (let i = 0; i < 6; i++) {
        const log = woodLog(logGeo, firewood, 5, 0.27, layer * 6 + i);
        log.position.set(0, 0.25 + layer * 0.5, (i - 2.5) * 0.6);
        if (layer % 2) {
          log.rotation.y = Math.PI / 2;
          log.position.set((i - 2.5) * 0.6, 0.25 + layer * 0.5, 0);
        }
        logs.add(log);
      }
    }
    // the great ma'arachah stood on the east side of the top (Tamid 2:4)
    const fireX = cx + 6;
    logs.position.set(fireX, topY, cz);
    g.add(logs, anchor('mizbeach-fire', fireX, topY + 2, cz));
    // the second ma'arachah, for the coals of the ketoret, at the south-west corner, about
    // 4 amot in from the corner (Tamid 2:5)
    const small = new Group();
    const smallGeo = new CylinderGeometry(0.15, 0.17, 2.2, 8);
    smallGeo.rotateZ(Math.PI / 2);
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 4; i++) {
        const log = woodLog(smallGeo, firewood, 2.2, 0.16, layer * 4 + i);
        log.position.set(layer % 2 ? (i - 1.5) * 0.45 : 0, 0.15 + layer * 0.3, layer % 2 ? 0 : (i - 1.5) * 0.45);
        if (layer % 2) log.rotation.y = Math.PI / 2;
        small.add(log);
      }
    }
    small.position.set(cx - topSize / 2 + 4, topY, cz + topSize / 2 - 4);
    small.name = 'item:maarachah-sheniya'; // the Tamid scenario lights it and adds wood to it
    g.add(small);
    add(g);

    // the tapuach: the heap of ashes in the middle of the Mizbeach (Tamid 2:2)
    {
      const t = item('tapuach');
      const geo = new SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const pos = geo.getAttribute('position');
      const v = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const n = 1 + 0.08 * Math.sin(v.x * 9) * Math.cos(v.z * 7);
        pos.setXYZ(i, v.x * n, v.y * n, v.z * n);
      }
      geo.computeVertexNormals();
      const ash = shadowed(new Mesh(geo, new MeshStandardMaterial({ color: 0x8d8a85, roughness: 1 })));
      ash.scale.set(2.6, 1.4, 2.6);
      ash.position.set(cx - 2, topY, cz);
      t.add(ash);
      add(t);
    }
    // where the terumat hadeshen is put down: on the floor east of the kevesh,
    // three tefachim from it (Tamid 1:4; Rambam, Temidin uMusafin 2:12)
    g.add(anchor('deshen-spot', cx + M.kevesh.width / 2 + M.smallKevesh.width + 0.8, y0, zSouth + 10));
    // the magrefah lay between the Ulam and the Mizbeach (Tamid 5:6). All of gold, the handle too: a
    // vessel of wood is not valid, and when the people can, even the magrefot are of gold (Rambam 1:18-19)
    {
      const mg = item('magrefah');
      const mx = (L.xUlamFront + (cx - M.base / 2)) / 2;
      const mz = cz + 8;
      const handle = shadowed(new Mesh(new CylinderGeometry(0.05, 0.05, 3.2, 16), GOLD));
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0.3, 0.06, 0);
      const blade = shadowed(new Mesh(new BoxGeometry(0.06, 0.12, 1.1), GOLD));
      blade.position.set(-1.35, 0.08, 0);
      for (let i = 0; i < 8; i++) {
        const tooth = shadowed(new Mesh(new BoxGeometry(0.25, 0.04, 0.05), GOLD));
        tooth.position.set(-1.5, 0.03, -0.5 + i * (1 / 7));
        mg.add(tooth);
      }
      mg.add(handle, blade);
      mg.add(anchor('tool-magrefah', 0, 0, 0));
      mg.position.set(mx, y0, mz);
      mg.rotation.y = 0.4;
      add(mg);
    }
  }

  // ================= the boundary between Ezrat Yisrael and Ezrat Kohanim =================
  {
    const g = item('pispasin');
    const p = PISPASIN;
    const redStone = new MeshStandardMaterial({ color: 0x7e3b30, map: ms.map, roughness: 0.55 });
    // the band lies in the floor at the edge of Ezrat Kohanim, where a Yisrael stops
    const x = L.xYisrael - p.band / 2 - 0.05;
    const band = boxMesh(x - p.band / 2, x + p.band / 2, y0 - 0.1, y0 + 0.06, L.ZN, L.ZS, redStone);
    g.add(band);
    const s = p.size / 2;
    const heads: BufferGeometry[] = [];
    for (let d = p.open / 2; d < (L.ZS - L.ZN) / 2 - 1; d += p.every) {
      for (const side of [-1, 1]) {
        heads.push(at(sweepRect(s, s, [[0.04, 0], [0.04, 0.1], [0, 0.14], [0, p.height - 0.14], [0.05, p.height - 0.1], [0.05, p.height - 0.03], [0.02, p.height]]), x, y0, L.C + side * d));
      }
    }
    g.add(joined(heads, marble));
    g.traverse((o) => (o.userData.collision = 'none'));
    add(g);
  }

  // ================= Kiyor =================
  {
    const g = item('kiyor');
    const x = L.xUlamFront + 11;
    const z = L.C + KIYOR.southOffset;
    // the generated model (scripts/meshy.py kiyor): a bronze basin on its stand with the 12 spouts
    const made = model('kiyor');
    if (made) {
      made.position.set(x, y0, z);
      g.add(made);
    } else {
      const pts = [
        [0, 0], [1.1, 0], [1.1, 0.15], [0.45, 0.35], [0.35, 1.2], [0.5, 1.4], [1.6, 1.6], [1.9, 2.4], [1.95, 2.9], [1.85, 2.9], [1.75, 2.45], [1.45, 1.8], [0, 1.75],
      ].map(([r, h]) => new Vector2(r, h));
      const basin = shadowed(new Mesh(new LatheGeometry(pts, 64), bronze));
      basin.position.set(x, y0, z);
      g.add(basin);
      for (let i = 0; i < KIYOR.spouts; i++) {
        const a = (i / KIYOR.spouts) * Math.PI * 2;
        const sp = shadowed(new Mesh(new CylinderGeometry(0.05, 0.07, 0.5, 8), bronze));
        sp.position.set(x + Math.cos(a) * 1.75, y0 + 1.95, z + Math.sin(a) * 1.75);
        sp.rotation.set(0, -a, Math.PI / 2 - 0.4);
        g.add(sp);
      }
    }
    b.colliders.push(boxCollider(x - 2, x + 2, y0, y0 + 3, z - 2, z + 2));
    // the mukheni: a wheel that sank the Kiyor into water each night, so its water would not
    // become unfit by staying overnight (Rambam, Beit HaBechirah 3:18; Yoma 3:10).
    // ASSUMPTION: its form, a frame with a wheel and chains over a pool beside the Kiyor.
    {
      const m = new Group();
      m.name = 'mukheni';
      const beam = new MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.8 });
      const water = waterMaterial({ depth: 0.9 });
      for (const s of [-1, 1]) m.add(boxMesh(x - 0.2, x + 0.2, y0, y0 + 6.5, z + s * 2.6 - 0.2, z + s * 2.6 + 0.2, beam));
      m.add(boxMesh(x - 0.2, x + 0.2, y0 + 6.3, y0 + 6.7, z - 2.8, z + 2.8, beam));
      // an axle between the posts with the wheel on it; two ropes are wound round the axle and hold the Kiyor by its rim
      const axleY = y0 + 5.5;
      const axleR = 0.13;
      const axle = shadowed(new Mesh(new CylinderGeometry(axleR, axleR, 5.2, 14).rotateX(Math.PI / 2), beam));
      axle.position.set(x, axleY, z);
      m.add(axle);
      const wheel = joined([
        new TorusGeometry(0.66, 0.07, 8, 32),
        new CylinderGeometry(0.2, 0.2, 0.3, 16).rotateX(Math.PI / 2),
        ...[0, 1, 2, 3].map((i) => new CylinderGeometry(0.035, 0.035, 1.3, 8).rotateZ((i * Math.PI) / 4)),
      ], bronze);
      wheel.position.set(x, axleY, z);
      m.add(wheel);
      const rimY = y0 + 2.92;
      for (const s of [-1, 1]) {
        const rope = 0.035;
        const down = axleR + rope; // it comes off the side of the axle
        const parts = [0, 1, 2, 3, 4].map((i) => new TorusGeometry(down, rope, 6, 18).translate(0, axleY - rimY, (i - 2) * rope * 1.9) as BufferGeometry);
        parts.push(new CylinderGeometry(rope, rope, axleY - rimY, 8).translate(down, (axleY - rimY) / 2, 0));
        parts.push(new TorusGeometry(0.1, 0.035, 8, 18).translate(down, 0, 0)); // the ring in the rim
        const chain = joined(parts, bronze);
        chain.position.set(x, rimY, z + s * 1.7);
        m.add(chain);
      }
      // the pool it was let down into, just east of it
      m.add(boxMesh(x + 2.4, x + 6.8, y0, y0 + 0.5, z - 2.2, z + 2.2, marble));
      m.add(boxMesh(x + 2.8, x + 6.4, y0 + 0.5, y0 + 0.52, z - 1.8, z + 1.8, water));
      b.colliders.push(boxCollider(x + 2.4, x + 6.8, y0, y0 + 0.5, z - 2.2, z + 2.2));
      g.add(m);
    }
    add(g);
  }

  // ================= Slaughter area (north) =================
  {
    const g = item('beit-hamitbachayim');
    const mzNorth = L.ZS - M.fromSouthWall - M.keveshAndMizbeach;
    const cx = L.xYisrael - 11 - M.base / 2;
    const ringsZ0 = mzNorth - SLAUGHTER.toRings;
    // the middle of the rings, where the Tamid lamb was slaughtered (Middot 3:5; Tamid 4:1)
    g.add(anchor("taba'ot", cx, y0, ringsZ0 - 12));
    // rings: 4 rows of 6 in the floor
    const ringGeo = new TorusGeometry(SLAUGHTER.ringR, 0.05, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        const ring = new Mesh(ringGeo, bronze);
        ring.position.set(cx - 12 + c * 4.8, y0 + 0.06, ringsZ0 - 3 - r * 6);
        // the plate and staple that hold it in the floor
        const hold = joined([
          sweepRect(0.16, 0.12, [[0, 0], [0, 0.03], [-0.02, 0.04]]),
          new TorusGeometry(0.09, 0.03, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 0.03, 0),
        ], bronze);
        hold.position.set(ring.position.x, y0 + 0.03, ring.position.z - SLAUGHTER.ringR); // at its northern edge: the ring swings up on it, facing south
        g.add(hold);
        // the two Tamid rings are named (so they stay their own mesh): the scenario closes them over the neck
        if (r === 0 && (c === 1 || c === 4)) ring.name = `tabaat-tamid-${c === 1 ? 'west' : 'east'}`;
        g.add(ring);
      }
    }
    const tablesZ = ringsZ0 - SLAUGHTER.rings - SLAUGHTER.tablesDepth / 2;
    for (let i = 0; i < SLAUGHTER.tables; i++) {
      const tx = cx - 14 + i * 4;
      // ASSUMPTION: a slab with a moulded edge on one carved foot, like the stone tables found in Jerusalem
      const t = joined([
        sweepRect(0.94, 0.94, [[-0.06, 1.12], [0, 1.15], [0.02, 1.2], [0.06, 1.24], [0.06, 1.36], [0.03, 1.4]], true, 4),
        sweepRect(0.62, 0.62, [[0.1, 0], [0.1, 0.14], [0.02, 0.2], [-0.02, 0.28], [-0.1, 0.45], [-0.14, 0.65], [-0.1, 0.85], [0.02, 0.98], [0.12, 1.04], [0.12, 1.12]], true, 4),
      ], marble);
      t.position.set(tx, y0, tablesZ);
      b.group.add(t);
      b.colliders.push(boxCollider(tx - 1, tx + 1, y0, y0 + 1.4, tablesZ - 1, tablesZ + 1));
    }
    // Beit HaMitbachayim: short pillars with squared cedar on them, and iron hooks fixed in the
    // cedar, three rows to each (Middot 3:5), between the tables and the north wall.
    // ASSUMPTION: the rows one above another, on both faces.
    const iron = new MeshStandardMaterial({ color: 0x3a342f, metalness: 0.7, roughness: 0.5 });
    const pillarsZ = ringsZ0 - SLAUGHTER.rings - SLAUGHTER.tablesDepth - SLAUGHTER.mitbachayim / 2;
    for (let i = 0; i < SLAUGHTER.pillars; i++) {
      const px = cx - 14 + i * 4;
      const p = joined([
        sweepRect(0.35, 0.35, [[0.14, 0], [0.14, 0.3], [0.05, 0.4], [0.05, 0.48], [0, 0.54], [-0.03, 3.6], [0.04, 3.66], [0.04, 3.74], [0.12, 3.86], [0.12, 4]], true, 4),
      ], marble);
      p.position.set(px, y0, pillarsZ);
      const wood = joined([sweepRect(1.16, 0.26, [[0, 4], [0.04, 4.04], [0.04, 5.06], [0, 5.1]])], cedar);
      wood.position.copy(p.position);
      const hooks: BufferGeometry[] = [];
      for (const [row, hy] of [4.9, 4.6, 4.3].entries()) {
        for (let k = 0; k < 4; k++) {
          const hx = -0.9 + k * 0.6 + (row % 2) * 0.1 - 0.05;
          hooks.push(at(hook(0.26), hx, hy, 0.29), at(side(hook(0.26), 2), hx, hy, -0.29));
        }
      }
      const irons = joined(hooks, iron);
      irons.position.copy(p.position);
      b.group.add(p, wood, irons);
      b.colliders.push(boxCollider(px - 0.45, px + 0.45, y0, y0 + 4, pillarsZ - 0.45, pillarsZ + 0.45));
    }
    add(g);
  }

  // ================= Gold vine and gate frames at the Heichal entrance =================
  {
    const g = item('gefen-zahav');
    const fl0 = L.heichalFloor;
    // the wall between Ulam and Heichal faces east at x = hallEast + 6 (its 6-amah thickness)
    const wallFace = L.hallEast + 6 + 0.15;
    // gold frame around the 10 x 20 Heichal door
    g.add(boxMesh(wallFace - 0.1, wallFace + 0.2, fl0, fl0 + 21, L.C - 6, L.C - 5, GOLD));
    g.add(boxMesh(wallFace - 0.1, wallFace + 0.2, fl0, fl0 + 21, L.C + 5, L.C + 6, GOLD));
    g.add(boxMesh(wallFace - 0.1, wallFace + 0.2, fl0 + 20, fl0 + 21, L.C - 6, L.C + 6, GOLD));
    // the golden vine above the entrance, trained on gold poles (Middot 3:8; see vine.ts)
    g.add(buildGoldVine({ wallX: wallFace + 0.2, floor: fl0, c: L.C, gold: GOLD }));
    // the doors of the Heichal: four leaves, two outside and two inside. The outer ones open into
    // the doorway to cover the thickness of the wall. The inner ones open into the house to cover
    // what is behind the doors (Rambam, Beit HaBechirah 4:7; Middot 4:1): they fold back flat on the
    // wall either side of the doorway, which was the one part of the house not overlaid with gold.
    // They start open; the engine swings all four together (pair 'heichal').
    // The field behind the raised panels is a deeper, duller gold, so the panels stand out from it
    // whatever the light. ASSUMPTION: the panels and the two finishes.
    const doorField = gold();
    doorField.color.set(0xb8923f);
    doorField.roughness = 0.45;
    doorField.normalScale.set(0.15, 0.15);
    doorField.clearcoat = 0;
    doorField.envMapIntensity = 1.3;
    for (const [x, where] of [[L.hallEast + 6 - 0.2, 'outer'], [L.hallEast + 0.25, 'inner']] as const) {
      const H2 = 20;
      const W2 = 5;
      for (const s of [-1, 1]) {
        const leaf = new Group();
        leaf.name = `heichal-door-${where}-${s < 0 ? 'north' : 'south'}`;
        leaf.add(joined([block(-W2 / 2, W2 / 2, -H2 / 2, H2 / 2, -0.15, 0.15)], doorField));
        // raised panels on both faces: shut, one is seen from the Ulam and the other from inside;
        // open, it is the back of each leaf that shows
        const panels: BufferGeometry[] = [];
        for (const face of [-1, 1]) {
          for (let k = 0; k < 4; k++) {
            const panel = sweepRect(W2 / 2 - 0.6, H2 / 8 - 0.6, [[0, 0], [0, 0.05], [-0.14, 0.12]]);
            panels.push(at(panel.rotateX((face * Math.PI) / 2), 0, -H2 / 2 + H2 / 8 + (k * H2) / 4, face * 0.15));
          }
        }
        leaf.add(joined(panels, GOLD));
        // the leaf sits unturned inside a frame that is turned so local +X runs south and +Z
        // faces west, into the Heichal (the door effect swings the leaf in its parent's space)
        const frame = new Group();
        frame.rotation.y = -Math.PI / 2;
        frame.position.set(x, fl0 + H2 / 2, L.C);
        leaf.position.set(s * (W2 / 2), 0, 0);
        leaf.userData.fx = { type: 'door', hinge: s < 0 ? 'left' : 'right', angle: -90, pair: 'heichal', gate: true, open: true };
        // (the pin at the face of the wall, so the leaf comes to rest just clear of its gold lining)
        if (where === 'inner') Object.assign(leaf.userData.fx, { angle: -180, pin: { in: 0.08, out: 0.34 } });
        leaf.userData.surface = 'metal';
        frame.add(leaf);
        g.add(frame);
      }
    }
    // gold frame around the great Ulam opening
    const front = L.xUlamFront + 0.15;
    g.add(boxMesh(front - 0.1, front + 0.2, fl0, fl0 + 40, L.C - 11, L.C - 10, GOLD));
    g.add(boxMesh(front - 0.1, front + 0.2, fl0, fl0 + 40, L.C + 10, L.C + 11, GOLD));
    add(g);
  }

  // ================= Inside the Heichal =================
  // the top of the Heichal's marble floor (heichalInterior lays it 0.07 thick, drawn up to 0.05
  // larger): the vessels stand on it, not sunk into it
  const fl = L.heichalFloor + 0.12;
  const hallMidX = (L.hallEast + L.hallWest) / 2;

  // Menorah — south side. Built to the Rambam's measures (Beit HaBechirah 3:1–10), 18 tefachim
  // high: 3 legs and a perach (3 tefachim), 2 plain, a tefach with gavia, kaftor and perach,
  // 2 plain, then three kaftorim a tefach each with two branches out of each and a plain tefach
  // after each (the last two), and the top 3 tefachim with 3 gevi'im, kaftor and perach.
  // Each branch has 3 gevi'im, a kaftor and a perach: 22 gevi'im, 11 kaftorim, 9 perachim in all.
  // The branches are straight, as in the Rambam's own drawing, and spread north–south (3:12).
  // The six outer lamps face the middle one, and the middle one faces west, toward the
  // Kodesh HaKodashim (3:8). ASSUMPTION: the gevi'im are drawn mouth-down, as in his drawing.
  {
    const g = item('menorah');
    const x = hallMidX;
    const z = L.C + L.innerHalf - V.fromWall - V.menorahSpan / 2;
    const H = V.menorahHeight;
    const t = H / 18; // one tefach
    const spread = 0.36; // between the lamps
    // made in Blender to the same measures (scripts/menorah.py), or the simple one below if it didn't load
    const made = model('menorah');
    if (made) g.add(made);
    else {
      const R = 0.055; // shaft and branch radius
      // three legs, and the perach above them
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        const leg = shadowed(new Mesh(new CylinderGeometry(0.035, 0.06, 2.4 * t, 10), GOLD));
        leg.position.set(Math.cos(a) * 0.22, 1.2 * t, Math.sin(a) * 0.22);
        leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        g.add(leg);
        const foot = shadowed(new Mesh(new SphereGeometry(0.07, 12, 8), GOLD));
        foot.scale.y = 0.5;
        foot.position.set(Math.cos(a) * 0.4, 0.035, Math.sin(a) * 0.4);
        g.add(foot);
      }
      // the decorations, as shapes along an axis (y up, 0 at the bottom of the piece)
      const gaviaGeo = new LatheGeometry([[0.015, 0], [0.03, 0.02], [0.075, 0.12], [0.085, 0.14], [0.05, 0.14]].map(([r, h]) => new Vector2(r, h)), 20);
      gaviaGeo.rotateX(Math.PI); // mouth down
      gaviaGeo.translate(0, 0.14, 0);
      const kaftorGeo = new SphereGeometry(0.085, 18, 12);
      kaftorGeo.scale(1, 1.3, 1);
      const perachGeo = new LatheGeometry([[0.03, 0], [0.05, 0.03], [0.1, 0.09], [0.12, 0.1], [0.11, 0.085]].map(([r, h]) => new Vector2(r, h)), 20);
      const put = (geo: BufferGeometry, p: Vector3, dir: Vector3) => {
        const m = shadowed(new Mesh(geo, GOLD));
        m.position.copy(p);
        m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
        g.add(m);
      };
      const up = new Vector3(0, 1, 0);
      // the shaft
      const shaft = shadowed(new Mesh(new CylinderGeometry(R, R * 1.15, H - 2 * t, 16), GOLD));
      shaft.position.y = 2 * t + (H - 2 * t) / 2;
      g.add(shaft);
      put(perachGeo, new Vector3(0, 2.3 * t, 0), up); // the perach above the legs
      put(gaviaGeo, new Vector3(0, 5 * t, 0), up); // tefach 6: gavia, kaftor, perach
      put(kaftorGeo, new Vector3(0, 5.5 * t, 0), up);
      put(perachGeo, new Vector3(0, 5.8 * t, 0), up);
      // the top 3 tefachim: three gevi'im, a kaftor and a perach
      for (let k = 0; k < 3; k++) put(gaviaGeo, new Vector3(0, (15 + k * 0.7) * t, 0), up);
      put(kaftorGeo, new Vector3(0, 17.2 * t, 0), up);
      put(perachGeo, new Vector3(0, 17.55 * t, 0), up);
      // three kaftorim with a pair of branches from each: the lowest feeds the outermost pair
      const branchFrom = [12.5, 10.5, 8.5]; // tefachim, for the 1st, 2nd and 3rd pair out
      branchFrom.forEach((h, k) => {
        const y0 = h * t;
        put(kaftorGeo, new Vector3(0, y0, 0), up);
        for (const side of [-1, 1]) {
          const from = new Vector3(0, y0, 0);
          const to = new Vector3(0, H, side * spread * (k + 1));
          const dir = to.clone().sub(from);
          const len = dir.length();
          const br = shadowed(new Mesh(new CylinderGeometry(R * 0.8, R * 0.8, len, 12), GOLD));
          br.position.copy(from).addScaledVector(dir, 0.5);
          br.quaternion.setFromUnitVectors(up, dir.clone().normalize());
          g.add(br);
          // along the top of each branch: three gevi'im, a kaftor and a perach
          const at = (f: number) => from.clone().addScaledVector(dir, f);
          for (let j = 0; j < 3; j++) put(gaviaGeo, at(0.6 + j * 0.08), dir);
          put(kaftorGeo, at(0.86), dir);
          put(perachGeo, at(0.93), dir);
        }
      });
      // seven lamps on one line, fixed to the branches. The six outer ones face the middle lamp,
      // the middle one faces west (the spout shows which way a lamp faces).
      const lampGeo = new LatheGeometry([[0, 0], [0.09, 0.02], [0.12, 0.08], [0.1, 0.12], [0.02, 0.1]].map(([r, h]) => new Vector2(r, h)), 24);
      const spoutGeo = new CylinderGeometry(0.025, 0.04, 0.16, 10);
      spoutGeo.rotateZ(Math.PI / 2);
      for (let i = -3; i <= 3; i++) {
        const lamp = new Group();
        lamp.add(shadowed(new Mesh(lampGeo, GOLD)));
        const spout = shadowed(new Mesh(spoutGeo, GOLD));
        spout.position.set(-0.15, 0.09, 0);
        lamp.add(spout);
        // local -x is the spout: turn it toward the middle lamp, or west for the middle one
        lamp.rotation.y = i === 0 ? 0 : i < 0 ? Math.PI / 2 : -Math.PI / 2;
        lamp.position.set(0, H, i * spread);
        g.add(lamp);
      }
    }
    // a flame at the tip of each wick
    for (let i = -3; i <= 3; i++) {
      const out = made ? 0.214 : 0.22;
      g.add(anchor(`menorah-flame-${i + 3}`, i === 0 ? -out : 0, H + (made ? 0.08 : 0.2), i * spread - Math.sign(i) * out));
    }
    g.position.set(x, fl, z);
    // light comes from the flame effects attached to anchor:menorah-flame-*
    b.colliders.push(boxCollider(x - 0.6, x + 0.6, fl, fl + H, z - 1.2, z + 1.2));
    // "A stone stood before the Menorah with three steps, on which the kohen stood to clean the
    // lamps; he put the oil jug on the second step" (Tamid 3:9). It faces the entrance (east).
    for (let i = 0; i < 3; i++) {
      const sx0 = 0.9 + (2 - i) * 0.6;
      const top = 0.4 * (i + 1);
      g.add(boxMesh(sx0, sx0 + 0.6, 0, top, -0.8, 0.8, marble));
      b.zone(x + sx0, x + sx0 + 0.6, z - 0.8, z + 0.8, fl + top);
    }
    g.add(anchor('tool-kuz', 1.8, 0.8, 0.55));
    add(g);
  }

  // Shulchan with the Lechem HaPanim — north side
  {
    const g = item('shulchan');
    const { length, width, height } = V.shulchan;
    const x = hallMidX;
    const z = L.C - L.innerHalf + V.fromWall + width / 2;
    // "A border a tefach round about, and a gold crown for its border", a gold crown round the
    // table itself, and four gold rings by the border, at the legs, for the poles (Shemot 25:23-28).
    // ASSUMPTION: the border runs between the legs, under the top (Menachot 96b has both views);
    // the crowns' shape, as an edge of beads; and no poles, for here the Shulchan stayed in place.
    {
      const [hx, hz] = [length / 2, width / 2];
      const [lx, lz] = [hx - 0.13, hz - 0.13];
      const railTop = height - 0.3;
      const tefach = 1 / 6;
      const parts: BufferGeometry[] = [
        // the top, its edge hollowed under the crown
        sweepRect(hx - 0.07, hz - 0.07, [[-0.05, height - 0.13], [0, height - 0.12], [0.015, height - 0.09], [0.055, height - 0.075], [0.07, height - 0.055], [0.07, height - 0.02], [0.055, height]]),
        ...beads(hx - 0.004, hz - 0.004, height - 0.037, 0.02, 0.05),
        // the border, with its own crown
        sweepRect(lx, lz, [[0.02, railTop - tefach], [0.02, railTop - 0.02], [0.05, railTop], [0.03, railTop + 0.02], [-0.03, railTop + 0.02], [-0.03, railTop - tefach], [0.02, railTop - tefach]], false),
        ...beads(lx + 0.045, lz + 0.045, railTop, 0.016, 0.05),
      ];
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          for (const g of leg(height - 0.12, 0.062)) parts.push(at(g, s * lx, 0, t * lz));
          // a ring on each leg, standing out from the long side
          parts.push(new TorusGeometry(0.065, 0.016, 8, 24).rotateY(Math.PI / 2).translate(s * lx, railTop - tefach / 2, t * (lz + 0.13)));
          parts.push(new SphereGeometry(0.03, 10, 8).translate(s * lx, railTop - tefach / 2, t * (lz + 0.075)));
        }
        // small rosettes along the border
        for (let k = -3; k <= 3; k++) for (const r of rosette(0.055, 0.25)) parts.push(at(side(r, s > 0 ? 0 : 2), k * 0.22, railTop - tefach / 2, s * (lz + 0.022)));
      }
      g.add(joined(parts, GOLD));
    }
    // two stacks of six loaves; the length runs across the table's width, its two ends folded up
    // (Rambam, Temidin uMusafin 5:9). The first loaf lies on the table; three gold half-tubes (kanim) under each loaf above it, two under the top
    // one, 14 to a stack; their ends rest in two forked gold posts (senifin) for each stack
    // (Rambam, Beit HaBechirah 3:13–15).
    const bread = new MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.85 });
    const { length: ll, width: lw, height: lh } = V.loaf;
    const gap = 0.1;
    const kaneGeo = new CylinderGeometry(0.035, 0.035, ll + 0.72, 10, 1, false, Math.PI / 2, Math.PI);
    kaneGeo.rotateX(Math.PI / 2);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const yb = height + i * (lh + gap);
        const loaf = modelBox('lechem', lw, lh, ll);
        if (loaf) {
          loaf.position.set(s * 0.5, yb, 0);
          // no two neighbours alike: every other loaf turned round
          if ((i + (s > 0 ? 1 : 0)) % 2) loaf.rotation.y = Math.PI;
          g.add(loaf);
        } else g.add(boxMesh(s * 0.5 - lw / 2, s * 0.5 + lw / 2, yb, yb + lh, -ll / 2, ll / 2, bread));
        if (i === 0) continue;
        const n = i === 5 ? 2 : 3;
        for (let k = 0; k < n; k++) {
          const kx = s * 0.5 + (n === 3 ? (k - 1) * 0.28 : (k - 0.5) * 0.4);
          const kane = shadowed(new Mesh(kaneGeo, GOLD));
          kane.position.set(kx, yb - gap / 2, 0);
          g.add(kane);
        }
      }
      // the two senifin of this stack, standing on the floor at the ends of the loaves
      const postTop = height + 6 * (lh + gap) + 0.1;
      for (const e of [-1, 1]) {
        const pz = e * (ll / 2 + 0.3);
        const post: BufferGeometry[] = [turned([
          [0, 0], [0.13, 0], [0.14, 0.03], [0.12, 0.07], [0.06, 0.1], [0.045, 0.16], [0.06, 0.2], [0.04, 0.25], [0.036, height - 0.2], [0.055, height - 0.15], [0.036, height - 0.1],
          [0.032, postTop - 0.1], [0.05, postTop - 0.06], [0.05, postTop - 0.03], [0.03, postTop], [0.04, postTop + 0.05], [0, postTop + 0.11],
        ], 14)];
        for (let i = 1; i < 6; i++) {
          // a fork at each level, reaching under the kanim
          const yb = height + i * (lh + gap) - gap / 2;
          post.push(block(-0.33, 0.33, yb - 0.065, yb - 0.04, -0.022, 0.022));
          // little cradles that hold the ends of the kanim
          const n = i === 5 ? 2 : 3;
          for (let k = 0; k < n; k++) {
            const kx = n === 3 ? (k - 1) * 0.28 : (k - 0.5) * 0.4;
            post.push(new TorusGeometry(0.045, 0.012, 6, 12, Math.PI).rotateZ(Math.PI).translate(kx, yb, 0));
          }
        }
        const p = joined(post, GOLD);
        p.position.set(s * 0.5, 0, pz);
        g.add(p);
      }
      // a bazich (dish) of levonah beside each stack (3:14)
      const bowl = joined([
        turned([[0, 0], [0.07, 0], [0.075, 0.015], [0.04, 0.03], [0.05, 0.045], [0.11, 0.08], [0.14, 0.13], [0.15, 0.135], [0.145, 0.142], [0.13, 0.13], [0.1, 0.085], [0, 0.07]], 24).scale(0.45, 1, 1.2),
      ], GOLD);
      bowl.position.set(s * 0.985, height, 0);
      const levonah = shadowed(new Mesh(new SphereGeometry(0.115, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.45, 0.35, 1.2), new MeshStandardMaterial({ color: 0xefe6cf, roughness: 0.9 })));
      levonah.position.set(s * 0.985, height + 0.11, 0);
      g.add(bowl, levonah);
    }
    g.position.set(x, fl, z);
    b.colliders.push(boxCollider(x - length / 2, x + length / 2, fl, fl + height + 2, z - ll / 2, z + ll / 2));
    add(g);
  }

  // Gifts of Queen Heleni (Yoma 3:10): a gold nivreshet over the entrance of the Heichal, which
  // threw sparks when the sun rose so all knew it was time for Kriat Shema (Yoma 37b), and a gold
  // tablet with the parashah of Sotah written on it.
  {
    const fl0 = L.heichalFloor;
    const wallFace = L.hallEast + 6 + 0.15;
    // the nivreshet: a gold lamp hung from a bracket above the vine. ASSUMPTION: its shape (Rashi:
    // a kind of lamp) and height.
    {
      const g = item('nivreshet');
      const hx = wallFace + 1.6;
      const hy = fl0 + 25;
      g.add(boxMesh(wallFace, hx + 0.15, fl0 + 27.3, fl0 + 27.6, L.C - 0.15, L.C + 0.15, GOLD));
      const chain = shadowed(new Mesh(new CylinderGeometry(0.04, 0.04, 2.1, 6), GOLD));
      chain.position.set(hx, hy + 1.25, L.C);
      g.add(chain);
      const bowl = shadowed(new Mesh(new LatheGeometry(
        [new Vector2(0, -0.6), new Vector2(0.3, -0.55), new Vector2(0.75, -0.2), new Vector2(0.95, 0.15), new Vector2(0.9, 0.2), new Vector2(0.7, -0.1), new Vector2(0, -0.2)], 32), GOLD));
      bowl.position.set(hx, hy, L.C);
      g.add(bowl);
      const ring = shadowed(new Mesh(new TorusGeometry(1.5, 0.05, 8, 48), GOLD));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(hx, hy + 0.1, L.C);
      g.add(ring);
      const cup = new LatheGeometry([new Vector2(0, 0), new Vector2(0.14, 0.02), new Vector2(0.18, 0.16), new Vector2(0.15, 0.17), new Vector2(0, 0.08)], 16);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const arm = shadowed(new Mesh(new CylinderGeometry(0.035, 0.035, 0.7, 6), GOLD));
        arm.rotation.z = Math.PI / 2;
        arm.rotation.y = -a;
        arm.position.set(hx + Math.cos(a) * 1.1, hy + 0.1, L.C + Math.sin(a) * 1.1);
        g.add(arm);
        const c = shadowed(new Mesh(cup, GOLD));
        c.position.set(hx + Math.cos(a) * 1.5, hy + 0.15, L.C + Math.sin(a) * 1.5);
        g.add(c);
      }
      add(g);
    }
    // the tablet of Sotah: ASSUMPTION: hung on the Ulam's inner wall, south of the door.
    {
      const g = item('tavla-sotah');
      const z = L.C + 10;
      const y = fl0 + 4.2;
      const W = 2, Hh = 2.6;
      g.add(boxMesh(wallFace, wallFace + 0.08, y - Hh / 2, y + Hh / 2, z - W / 2, z + W / 2, GOLD));
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 666;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#d9a640';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#7a5410';
      ctx.lineWidth = 10;
      ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
      ctx.fillStyle = '#6b4708';
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px serif';
      ctx.fillText('פרשת סוטה', c.width / 2, 80);
      // Bamidbar 5:19-22, the oath the kohen read to her
      const lines = [
        'אם לא שכב איש אתך', 'ואם לא שטית טמאה', 'תחת אישך הנקי', 'ממי המרים המאררים האלה',
        'ואת כי שטית תחת אישך', 'וכי נטמאת ויתן איש בך', 'את שכבתו מבלעדי אישך', 'ובאו המים המאררים',
        'האלה במעיך', 'ואמרה האשה אמן אמן',
      ];
      ctx.font = '30px serif';
      lines.forEach((t, k) => ctx.fillText(t, c.width / 2, 140 + k * 50));
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = 4;
      const face = new Mesh(new PlaneGeometry(W - 0.08, Hh - 0.08), new MeshStandardMaterial({ map: tex, metalness: 0.7, roughness: 0.35 }));
      face.rotation.y = Math.PI / 2;
      face.position.set(wallFace + 0.09, y, z);
      g.add(face);
      add(g);
    }
  }

  // Two tables inside the Ulam, at the door of the Heichal: one of marble, on which the new
  // Lechem HaPanim was put going in, and one of gold for the old bread coming out, "for one
  // goes up in holiness and does not go down" (Rambam, Beit HaBechirah 3:16)
  {
    const g = item('ulam-tables');
    const x = L.hallEast + 6 + 2.5;
    for (const [dz, mat] of [[-8, marble], [8, GOLD]] as const) {
      const z = L.C + dz;
      const { length, width, height } = V.shulchan;
      const t = joined(table(width, length, height), mat);
      t.position.set(x, fl, z);
      g.add(t);
      b.colliders.push(boxCollider(x - width / 2, x + width / 2, fl, fl + height, z - length / 2, z + length / 2));
    }
    add(g);
  }

  // Mizbeach HaZahav — in the middle, a little east
  {
    const g = item('mizbeach-hazahav');
    const { size, height, keren } = V.mizbeachHaZahav;
    const x = hallMidX + 6;
    const z = L.C;
    // Its top and walls overlaid with gold, a gold crown round about, horns at the four corners,
    // and under the crown two gold rings on each of two sides, for the poles (Shemot 30:1-5).
    // ASSUMPTION: the base, the panels and their rosettes, and the shape of the horns and the crown.
    {
      const k = size / 2;
      const parts: BufferGeometry[] = [
        sweepRect(k, k, [
          [0, 0], [0, 0.12], [-0.015, 0.15], [-0.04, 0.17], [-0.045, 0.21], [-0.06, 0.24], // the base
          [-0.06, height - 0.34], [-0.045, height - 0.3], [-0.045, height - 0.26], [-0.02, height - 0.23], [-0.01, height - 0.19], // the body
          [0.02, height - 0.16], [0.04, height - 0.12], [0.04, height - 0.05], [0.02, height - 0.02], [0, height], // the crown
        ]),
        ...beads(k + 0.042, k + 0.042, height - 0.085, 0.022, 0.056),
        ...beads(k - 0.044, k - 0.044, 0.225, 0.013, 0.036),
      ];
      const face = k - 0.06;
      for (let i = 0; i < 4; i++) {
        const [p0, p1, w] = [0.34, height - 0.44, face - 0.09];
        // a raised frame, a rosette in it and leaves above and below
        for (const [x0, x1, ya, yb] of [[-w, w, p0, p0 + 0.035], [-w, w, p1 - 0.035, p1], [-w, -w + 0.035, p0, p1], [w - 0.035, w, p0, p1]]) {
          parts.push(side(block(x0, x1, ya, yb, face - 0.01, face + 0.022), i));
        }
        const mid = (p0 + p1) / 2;
        for (const r of rosette(0.22, 0.13)) parts.push(side(at(r, 0, mid, face), i));
        for (const s of [-1, 1]) {
          for (let q = -2; q <= 2; q++) {
            const leaf = new SphereGeometry(1, 10, 8).scale(0.032, 0.12, 0.018).translate(0, 0.12, 0).rotateZ(q * 0.42);
            if (s < 0) leaf.rotateZ(Math.PI);
            parts.push(side(at(leaf, 0, mid + s * 0.29, face), i));
          }
        }
      }
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        // the horns: square below, drawn in and flaring again to the top
        parts.push(at(sweepRect(keren.half, keren.half, [[0, 0], [0.004, 0.02], [-0.018, 0.05], [-0.022, 0.09], [-0.008, 0.14], [0.004, 0.165], [-0.004, keren.height]]), dx * keren.at, height, dz * keren.at));
        // the rings, on the north and south sides under the crown
        const [rx, rz] = [dx * (face - 0.05), dz * (face + 0.07)];
        parts.push(new TorusGeometry(0.055, 0.014, 8, 24).rotateY(Math.PI / 2).translate(rx, height - 0.4, rz));
        parts.push(new SphereGeometry(0.026, 10, 8).translate(rx, height - 0.4, dz * (face + 0.012)));
      }
      g.add(joined(parts, GOLD));
      // the ash and coals of the ketoret on its top
      const ash = shadowed(new Mesh(new SphereGeometry(0.24, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.16, 1), new MeshStandardMaterial({ color: 0x7d7468, roughness: 1 })));
      ash.position.y = height;
      g.add(ash);
    }
    g.add(anchor('ketoret-smoke', 0, height + 0.1, 0));
    g.position.set(x, fl, z);
    b.colliders.push(boxCollider(x - size / 2, x + size / 2, fl, fl + height, z - size / 2, z + size / 2));
    add(g);
    // a small gold table to the south, where the kaf of ketoret waits (ASSUMPTION: its place)
    const t = new Group();
    t.name = 'kaf-table';
    const tz = 2;
    const top = joined(table(0.9, 0.7, 1.25, 0.045), GOLD);
    top.position.z = tz;
    t.add(top);
    t.add(anchor('tool-kaf', 0, 1.25, tz));
    t.position.set(x, fl, z);
    b.colliders.push(boxCollider(x - 0.45, x + 0.45, fl, fl + 1.25, z + tz - 0.35, z + tz + 0.35));
    b.group.add(t);
  }

  // The two Parochot at the amah traksin, as heavy woven cloth (see parochet.ts)
  {
    const g = item('parochet');
    const w = L.innerHalf * 2;
    const h = 40;
    g.add(buildParochot({ w, h, floorY: fl, z: L.C, positions: [{ x: L.hallWest, open: 'south', gap: 'west' }, { x: L.kkEast, open: 'north', gap: 'east' }] }));
    b.colliders.push(boxCollider(L.kkEast, L.hallWest, fl, fl + h, L.C - L.innerHalf, L.C + L.innerHalf));
    add(g);
  }

  // The 13 shofarot: collection chests shaped like a shofar, narrow above and wide below, so no
  // hand could reach in (Shekalim 6:5; Rambam, Shekalim 2:2). Each had its name written on it.
  // Built as a banded wooden chest with a copper horn rising from its lid: wide where it meets
  // the chest, narrowing as it climbs and curling forward to a small slot for the coins.
  // ASSUMPTION: their place, along the north wall of Ezrat Nashim on both sides of its gate.
  {
    const floor = LEVELS.ezratNashim;
    const row = new Group();
    row.name = 'shofarot'; // the treasure hunt finds the row as one
    const copper = new MeshPhysicalMaterial({ color: 0xb87446, metalness: 1, roughness: 0.28, clearcoat: 0.4, envMapIntensity: 2.2 });
    const brass = new MeshStandardMaterial({ color: 0xc9a04a, metalness: 1, roughness: 0.3, envMapIntensity: 2 });
    const iron = new MeshStandardMaterial({ color: 0x2e2a26, metalness: 0.6, roughness: 0.6 });
    const oak = new MeshStandardMaterial({
      color: cedarPhoto ? 0x9a6a44 : 0x6e4526, map: cedarPhoto?.map, normalMap: cedarPhoto?.normalMap, roughness: 0.8,
    });
    const CW = 1.3; // chest width and depth
    const CH = 0.85; // chest height
    // the horn: a flared bell that narrows upward (lathe), then a curl forward (tapering tube)
    const bellPts: Vector2[] = [];
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      bellPts.push(new Vector2(0.09 + 0.46 * Math.pow(1 - t, 2.6), t * 1.15));
    }
    const bellGeo = new LatheGeometry(bellPts, 32);
    const curl = new CatmullRomCurve3([
      new Vector3(0, 1.1, 0), new Vector3(0, 1.4, 0.02), new Vector3(0, 1.62, 0.16), new Vector3(0, 1.7, 0.4), new Vector3(0, 1.64, 0.6),
    ]);
    const curlGeo = new TubeGeometry(curl, 32, 0.09, 14);
    {
      // taper the curl a little toward its mouth
      const pos = curlGeo.getAttribute('position') as BufferAttribute;
      const pt = new Vector3();
      for (let k = 0; k < pos.count; k++) {
        const ring = Math.floor(k / 15) / 32;
        curl.getPointAt(Math.min(1, ring), pt);
        const s = 1 - 0.25 * ring;
        pos.setXYZ(k, pt.x + (pos.getX(k) - pt.x) * s, pt.y + (pos.getY(k) - pt.y) * s, pt.z + (pos.getZ(k) - pt.z) * s);
      }
      curlGeo.computeVertexNormals();
    }
    const lipGeo = new TorusGeometry(0.075, 0.022, 8, 20);
    const ringGeo = new TorusGeometry(1, 0.025, 8, 32);
    ringGeo.rotateX(Math.PI / 2);
    const enX = (L.ENW + L.ENE) / 2;
    // seven west of the north gate, six east of it, close to the gate and clear of the corner chambers
    const step = 2.6;
    const xs = [...Array.from({ length: 7 }, (_, k) => enX - 7.5 - k * step), ...Array.from({ length: 6 }, (_, k) => enX + 7.5 + k * step)];
    xs.forEach((x, k) => {
      const g = item(`shofar-${k}`);
      const z = L.ZN + 1.4;
      // the chest: oak boards on four short feet, iron bands at the corners and around it
      g.add(boxMesh(x - CW / 2, x + CW / 2, floor + 0.12, floor + CH, z - CW / 2, z + CW / 2, oak));
      for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.add(boxMesh(x + fx * 0.5 - 0.09, x + fx * 0.5 + 0.09, floor, floor + 0.12, z + fz * 0.5 - 0.09, z + fz * 0.5 + 0.09, oak));
        g.add(boxMesh(x + fx * (CW / 2) - 0.05, x + fx * (CW / 2) + 0.05, floor + 0.12, floor + CH, z + fz * (CW / 2) - 0.05, z + fz * (CW / 2) + 0.05, iron));
      }
      for (const by of [floor + 0.25, floor + CH - 0.13]) {
        g.add(boxMesh(x - CW / 2 - 0.02, x + CW / 2 + 0.02, by, by + 0.07, z - CW / 2 - 0.02, z + CW / 2 + 0.02, iron));
      }
      // the lid, a little proud of the chest
      g.add(boxMesh(x - CW / 2 - 0.05, x + CW / 2 + 0.05, floor + CH, floor + CH + 0.08, z - CW / 2 - 0.05, z + CW / 2 + 0.05, oak));
      // a hasp and lock on the front: only the treasurers opened it
      g.add(boxMesh(x - 0.07, x + 0.07, floor + CH - 0.16, floor + CH + 0.02, z + CW / 2 + 0.03, z + CW / 2 + 0.08, iron));
      g.add(boxMesh(x - 0.1, x + 0.1, floor + CH - 0.22, floor + CH - 0.07, z + CW / 2 + 0.05, z + CW / 2 + 0.12, brass));
      // the copper horn on the lid
      const top = floor + CH + 0.08;
      const bell = shadowed(new Mesh(bellGeo, copper));
      bell.position.set(x, top, z - 0.05);
      g.add(bell);
      for (const [ry, rr] of [[0.05, 0.52], [0.55, 0.15]] as const) {
        const ring = shadowed(new Mesh(ringGeo, brass));
        ring.scale.setScalar(rr);
        ring.position.set(x, top + ry, z - 0.05);
        g.add(ring);
      }
      const c2 = shadowed(new Mesh(curlGeo, copper));
      c2.position.set(x, top, z - 0.05);
      g.add(c2);
      const lip = shadowed(new Mesh(lipGeo, brass));
      lip.position.set(x, top + 1.64, z - 0.05 + 0.6);
      lip.rotation.x = 0.35;
      g.add(lip);
      const hole = new Mesh(new CircleGeometry(0.06, 14), iron);
      hole.position.set(x, top + 1.64, z - 0.05 + 0.605);
      hole.rotation.x = 0.35;
      g.add(hole);
      // its name, engraved on a brass plate on the front of the chest
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 160;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#c9a04a';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#6b4a14';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
      ctx.fillStyle = '#4a320c';
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.font = 'bold 70px serif';
      ctx.fillText(SHOFAROT[k], c.width / 2, 106);
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = 4;
      const plate = new Mesh(new PlaneGeometry(1.0, 0.28), new MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.35 }));
      plate.position.set(x, floor + 0.49, z + CW / 2 + 0.012);
      g.add(plate);
      b.colliders.push(boxCollider(x - CW / 2, x + CW / 2, floor, floor + CH + 1.6, z - CW / 2, z + CW / 2));
      items[g.name.slice(5)] = g;
      row.add(g);
    });
    b.group.add(row);
  }

  // Even HaShetiya in the Kodesh HaKodashim
  {
    const g = item('even-hashetiya');
    const geo = new IcosahedronGeometry(1, 4);
    const p = geo.getAttribute('position');
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + Math.sin(v.x * 7) * 0.06 + Math.cos(v.z * 9 + v.y * 5) * 0.05;
      p.setXYZ(i, v.x * 4 * n, v.y * n, v.z * 3 * n);
    }
    geo.computeVertexNormals();
    const rock = shadowed(new Mesh(geo, new MeshStandardMaterial({ color: 0xb8a27e, roughness: 1 })));
    rock.position.set((L.kkEast + L.kkWest) / 2, fl - 1 + V.evenHaShetiyaHeight, L.C);
    g.add(rock);
    add(g);
    // the Kodesh HaKodashim was dark; a faint light so it can still be seen
    const dim = new PointLight(0xffe2b0, 8, 30, 2);
    dim.position.set((L.kkEast + L.kkWest) / 2, fl + 10, L.C);
    b.group.add(dim);
  }

  return { group: b.group, builder: b, items, points };
}

/** A hole cut in the ramp's west side, in the ramp's local units: centred at `z`, from `y0` to `y1`. */
interface RampHole { z: number; y0: number; y1: number; half: number }

function buildRamp(w: number, len: number, h: number, hole?: RampHole): BufferGeometry {
  const x = w / 2;
  const l = len / 2;
  // Ramp rises toward -Z: low end at +l, high end at -l.
  const tri: number[][] = [
    // slope
    [-x, 0, l], [x, 0, l], [x, h, -l], [-x, 0, l], [x, h, -l], [-x, h, -l],
    // east side
    [x, 0, l], [x, 0, -l], [x, h, -l],
  ];
  // west side: the triangle (z, y) = (l, 0), (-l, h), (-l, 0), less the hole
  const outline = [new Vector2(l, 0), new Vector2(-l, 0), new Vector2(-l, h)];
  const holes = hole
    ? [[
      new Vector2(hole.z - hole.half, hole.y0), new Vector2(hole.z - hole.half, hole.y1),
      new Vector2(hole.z + hole.half, hole.y1), new Vector2(hole.z + hole.half, hole.y0),
    ]]
    : [];
  const pts = [...outline, ...holes.flat()];
  for (const f of ShapeUtils.triangulateShape(outline, holes)) {
    const [a, b, c] = f.map((i) => [-x, pts[i].y, pts[i].x]);
    // face west (-X): the cross product's x is the sign of the turn in (z, y)
    const turn = (b[2] - a[2]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[2] - a[2]);
    tri.push(...(turn > 0 ? [a, b, c] : [a, c, b]));
  }
  const flat = tri.flat();
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(flat, 3));
  // planar UVs in world units (6 amot per texture tile)
  const uv: number[] = [];
  for (let i = 0; i < flat.length; i += 3) {
    const side = i >= 18; // after the 6 slope vertices
    uv.push(side ? flat[i + 2] / 6 : flat[i] / 6, side ? flat[i + 1] / 6 : flat[i + 2] / 6);
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}


function boxCollider(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box3 {
  return new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
}

/**
 * One log of the ma'arachah, lying along X and centred on its axis: the generated split log
 * (public/models/firewood.glb) if it loaded, else a plain cylinder. `seed` varies its turn.
 */
function woodLog(fallback: BufferGeometry, mat: Material, length: number, radius: number, seed: number): Object3D {
  const m = modelBox('firewood', length, radius * 2, radius * 2);
  if (!m) return shadowed(new Mesh(fallback, mat));
  const holder = new Object3D();
  // turn each log about its own length so the stack doesn't look copied
  m.rotation.x = (seed * 2.39996) % (Math.PI * 2);
  m.position.set(0, -radius * Math.cos(m.rotation.x), -radius * Math.sin(m.rotation.x));
  holder.add(m);
  return holder;
}

function boxMesh(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Material): Mesh {
  const m = shadowed(new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return m;
}

