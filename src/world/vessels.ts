import {
  Box3, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, DoubleSide, Group, IcosahedronGeometry,
  LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight,
  SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { Builder } from './builder';
import { KIYOR, MIZBEACH as M, SLAUGHTER, VESSELS as V } from './measurements';
import type { Layout } from './temple';
import { clonePbr, marbleTexture, pavingTexture } from './textures';
import { photo } from './photoTextures';

/**
 * The Mizbeach, Kiyor, slaughter area and the vessels inside the Heichal.
 * Each item is a named Group ("item:<id>") so info cards and animations can find it;
 * empty Object3Ds named "anchor:<id>" mark where fire, smoke or light effects belong.
 */
export interface Vessels {
  group: Group;
  builder: Builder;
  items: Record<string, Object3D>;
}

const gold = () => new MeshPhysicalMaterial({ color: 0xf2c15a, metalness: 1, roughness: 0.16, clearcoat: 0.3, envMapIntensity: 3 });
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
  const add = (g: Group) => {
    items[g.name.slice(5)] = g;
    b.group.add(g);
  };

  // whole stones, whitewashed (Middot 3:4)
  const plasterPhoto = photo('castle_wall_varriation');
  const plasterSet = plasterPhoto ?? clonePbr(pavingTexture(512));
  const plaster = new MeshStandardMaterial({
    color: plasterPhoto ? 0xeee6d8 : 0xf1ebe0, map: plasterSet.map, normalMap: plasterSet.normalMap,
    roughnessMap: plasterPhoto?.roughnessMap, roughness: 0.95,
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
  const red = new MeshStandardMaterial({ color: 0xa3121a, roughness: 0.6 });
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
    const s = M.base - 2 + 0.04;
    b.box(cx - s / 2, cx + s / 2, y0 + M.redLineHeight - 0.15, y0 + M.redLineHeight + 0.15, cz - s / 2, cz + s / 2, red, 4, false);
    // karnot
    const k = (M.base - 4) / 2 - M.keren / 2;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.box(cx + dx * k - 0.5, cx + dx * k + 0.5, topY, topY + M.keren, cz + dz * k - 0.5, cz + dz * k + 0.5, plaster, 2, false);
    }
    // kevesh (ramp) on the south, rising northward
    const kLen = M.keveshAndMizbeach - M.base;
    const ramp = shadowed(new Mesh(buildRamp(M.kevesh.width, kLen, topY - y0), plaster));
    ramp.position.set(cx, y0, zSouth + kLen / 2);
    b.group.add(ramp);
    b.zone(cx - M.kevesh.width / 2, cx + M.kevesh.width / 2, zSouth, zSouth + kLen, (_x, z) => y0 + ((zSouth + kLen - z) / kLen) * (topY - y0));
    // the kevesh is 32 long (Middot 3:3) but only 30 stand outside the Mizbeach:
    // its last 2 amot pass over the yesod and the sovev, up to the top
    b.box(cx - M.kevesh.width / 2, cx + M.kevesh.width / 2, y0, topY, zSouth - 2, zSouth, plaster, 6, false);
    b.zone(cx - M.kevesh.width / 2, cx + M.kevesh.width / 2, zSouth - 2, zSouth, topY);
    // the top (walkable), surrounded by the karnot
    b.zone(cx - (M.base - 4) / 2, cx + (M.base - 4) / 2, cz - (M.base - 4) / 2, cz + (M.base - 4) / 2, topY);

    // the two small kevashim, on the west side of the main kevesh
    {
      const w = M.smallKevesh.width;
      const kw = M.kevesh.width / 2;
      const sovevY = y0 + M.yesodHeight + M.sovevHeight;
      // where the main kevesh reaches each height (it rises northward from zSouth + kLen)
      const zAt = (h: number) => zSouth + kLen - ((h - y0) / (topY - y0)) * kLen;
      const path = (x0: number, x1: number, z0: number, z1: number, h: number) => {
        b.box(x0, x1, y0, h, z0, z1, plaster, 6, false).userData.surface = 'stone';
        b.zone(x0, x1, z0, z1, h);
      };
      // to the sovev: a level walkway beside the kevesh, from where the kevesh is 6 amot up, to the sovev ledge
      const zs = zAt(sovevY);
      path(cx - kw - w, cx - kw, zSouth - 1, zs + 1, sovevY);
      // to the yesod: from where the kevesh is 1 amah up, west, then north to the yesod at the south-west corner
      const zy = zAt(yesodY);
      path(cx - M.base / 2, cx - kw, zy - w, zy, yesodY);
      path(cx - M.base / 2, cx - M.base / 2 + w, zSouth - 1, zy - w, yesodY);
    }
    // no wall colliders: the stepped ground zones (1, then 5, then 3 amot up) already stop
    // a player from climbing anywhere except the yesod ledge and the kevesh
    // the wood of the ma'arachah
    const logs = new Group();
    const logGeo = new CylinderGeometry(0.25, 0.28, 5, 10);
    logGeo.rotateZ(Math.PI / 2);
    for (let layer = 0; layer < 4; layer++) {
      for (let i = 0; i < 6; i++) {
        const log = shadowed(new Mesh(logGeo, firewood));
        log.position.set(0, 0.25 + layer * 0.5, (i - 2.5) * 0.6);
        if (layer % 2) {
          log.rotation.y = Math.PI / 2;
          log.position.set((i - 2.5) * 0.6, 0.25 + layer * 0.5, 0);
        }
        logs.add(log);
      }
    }
    logs.position.set(cx - 3, topY, cz);
    g.add(logs, anchor('mizbeach-fire', cx - 3, topY + 2, cz));
    add(g);
  }

  // ================= Kiyor =================
  {
    const g = item('kiyor');
    const x = L.xUlamFront + 11;
    const z = L.C + KIYOR.southOffset;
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
    b.colliders.push(boxCollider(x - 2, x + 2, y0, y0 + 3, z - 2, z + 2));
    add(g);
  }

  // ================= Slaughter area (north) =================
  {
    const g = item('beit-hamitbachayim');
    const mzNorth = L.ZS - M.fromSouthWall - M.keveshAndMizbeach;
    const cx = L.xYisrael - 11 - M.base / 2;
    const ringsZ0 = mzNorth - SLAUGHTER.toRings;
    // rings: 4 rows of 6 in the floor
    const ringGeo = new TorusGeometry(0.35, 0.06, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        const ring = new Mesh(ringGeo, bronze);
        ring.position.set(cx - 12 + c * 4.8, y0 + 0.06, ringsZ0 - 3 - r * 6);
        g.add(ring);
      }
    }
    const tablesZ = ringsZ0 - SLAUGHTER.rings - SLAUGHTER.toTables - 1;
    for (let i = 0; i < SLAUGHTER.tables; i++) {
      const tx = cx - 14 + i * 4;
      b.box(tx - 1, tx + 1, y0, y0 + 1.4, tablesZ - 1, tablesZ + 1, marble, 4);
    }
    const pillarsZ = tablesZ - 5;
    for (let i = 0; i < SLAUGHTER.pillars; i++) {
      const px = cx - 14 + i * 4;
      b.box(px - 0.35, px + 0.35, y0, y0 + 4, pillarsZ - 0.35, pillarsZ + 0.35, marble, 4);
      b.box(px - 1.2, px + 1.2, y0 + 4, y0 + 4.4, pillarsZ - 0.2, pillarsZ + 0.2, cedar, 2, false);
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
    // the golden vine above the entrance (Middot 3:8): a winding stem with leaves and grape clusters
    const pts: Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      pts.push(new Vector3(wallFace + 0.4, fl0 + 22.5 + Math.sin(t * Math.PI * 8) * 0.6, L.C - 9 + t * 18));
    }
    g.add(shadowed(new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 200, 0.09, 8), GOLD)));
    const leafGeo = new SphereGeometry(0.35, 10, 6);
    leafGeo.scale(0.25, 1, 1.2);
    const grape = new SphereGeometry(0.09, 8, 6);
    for (let i = 0; i < 24; i++) {
      const p = pts[Math.floor((i / 24) * 60)];
      const leaf = new Mesh(leafGeo, GOLD);
      leaf.position.set(p.x + 0.1, p.y + (i % 2 ? 0.45 : -0.45), p.z);
      leaf.rotation.x = (i % 3) * 0.5;
      g.add(leaf);
      if (i % 3 === 0) {
        for (let k = 0; k < 7; k++) {
          const gr = new Mesh(grape, GOLD);
          gr.position.set(p.x + 0.2, p.y - 0.7 - Math.floor(k / 3) * 0.15, p.z + ((k % 3) - 1) * 0.14);
          g.add(gr);
        }
      }
    }
    // gold frame around the great Ulam opening
    const front = L.xUlamFront + 0.15;
    g.add(boxMesh(front - 0.1, front + 0.2, fl0, fl0 + 41, L.C - 11, L.C - 10, GOLD));
    g.add(boxMesh(front - 0.1, front + 0.2, fl0, fl0 + 41, L.C + 10, L.C + 11, GOLD));
    g.add(boxMesh(front - 0.1, front + 0.2, fl0 + 40, fl0 + 41, L.C - 11, L.C + 11, GOLD));
    add(g);
  }

  // ================= Inside the Heichal =================
  const fl = L.heichalFloor;
  const hallMidX = (L.hallEast + L.hallWest) / 2;

  // Menorah — south side
  {
    const g = item('menorah');
    const x = hallMidX;
    const z = L.C + L.innerHalf - 2.5;
    const H = V.menorahHeight;
    const baseProfile = [[0, 0], [0.45, 0], [0.5, 0.08], [0.3, 0.2], [0.12, 0.45], [0.07, 0.6]].map(([r, h]) => new Vector2(r, h));
    g.add(shadowed(new Mesh(new LatheGeometry(baseProfile, 48), GOLD)));
    const shaft = shadowed(new Mesh(new CylinderGeometry(0.05, 0.06, H - 0.6, 16), GOLD));
    shaft.position.y = 0.6 + (H - 0.6) / 2;
    g.add(shaft);
    const knob = new SphereGeometry(0.085, 16, 12);
    for (let i = 0; i < 3; i++) {
      const r = 0.35 * (i + 1);
      const pts: Vector3[] = [];
      for (let s = 0; s <= 24; s++) {
        const a = Math.PI + (s / 24) * Math.PI;
        pts.push(new Vector3(0, H + r * Math.sin(a), r * Math.cos(a)));
      }
      g.add(shadowed(new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 48, 0.04, 10), GOLD)));
      // knob where each branch leaves the shaft, and decorations along it
      const k = new Mesh(knob, GOLD);
      k.position.set(0, H - r, 0);
      g.add(k);
      for (const side of [-1, 1]) {
        const d = new Mesh(knob, GOLD);
        d.scale.setScalar(0.7);
        d.position.set(0, H - r * Math.sin(Math.PI / 4), side * r * Math.cos(Math.PI / 4));
        g.add(d);
      }
    }
    // seven lamps, all on one line
    const lampProfile = [[0, 0], [0.09, 0.02], [0.12, 0.08], [0.1, 0.12], [0.02, 0.1]].map(([r, h]) => new Vector2(r, h));
    const lampGeo = new LatheGeometry(lampProfile, 24);
    for (let i = -3; i <= 3; i++) {
      const lamp = shadowed(new Mesh(lampGeo, GOLD));
      lamp.position.set(0, H, i * 0.35);
      g.add(lamp);
      g.add(anchor(`menorah-flame-${i + 3}`, 0, H + 0.2, i * 0.35));
    }
    g.position.set(x, fl, z);
    // light comes from the flame effects attached to anchor:menorah-flame-*
    b.colliders.push(boxCollider(x - 0.6, x + 0.6, fl, fl + H, z - 1.2, z + 1.2));
    add(g);
  }

  // Shulchan with the Lechem HaPanim — north side
  {
    const g = item('shulchan');
    const { length, width, height } = V.shulchan;
    const x = hallMidX;
    const z = L.C - L.innerHalf + 2.5;
    const parts: [number, number, number, number, number, number][] = [
      [-length / 2, length / 2, height - 0.1, height, -width / 2, width / 2], // top
      [-length / 2, length / 2, height, height + 0.12, -width / 2, -width / 2 + 0.05], // zer (rim)
      [-length / 2, length / 2, height, height + 0.12, width / 2 - 0.05, width / 2],
    ];
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        parts.push([s * (length / 2 - 0.1) - 0.05, s * (length / 2 - 0.1) + 0.05, 0, height - 0.1, t * (width / 2 - 0.1) - 0.05, t * (width / 2 - 0.1) + 0.05]);
      }
    }
    for (const [a, c, d, e, f, h] of parts) g.add(boxMesh(a, c, d, e, f, h, GOLD));
    // two stacks of six loaves; the long side runs across the table's width
    const bread = new MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.85 });
    const { length: ll, width: lw, height: lh } = V.loaf;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const yb = height + i * (lh + 0.08);
        g.add(boxMesh(s * 0.5 - lw / 2, s * 0.5 + lw / 2, yb, yb + lh, -ll / 2, ll / 2, bread));
      }
      // bowl of levonah
      const bowl = shadowed(new Mesh(new SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), GOLD));
      bowl.position.set(s * 0.5, height + 6 * (lh + 0.08) + 0.15, 0);
      g.add(bowl);
    }
    g.position.set(x, fl, z);
    b.colliders.push(boxCollider(x - length / 2, x + length / 2, fl, fl + height + 2, z - ll / 2, z + ll / 2));
    add(g);
  }

  // Mizbeach HaZahav — in the middle, a little east
  {
    const g = item('mizbeach-hazahav');
    const { size, height } = V.mizbeachHaZahav;
    const x = hallMidX + 6;
    const z = L.C;
    g.add(boxMesh(-size / 2, size / 2, 0, height, -size / 2, size / 2, GOLD));
    g.add(boxMesh(-size / 2 - 0.04, size / 2 + 0.04, height - 0.15, height - 0.05, -size / 2 - 0.04, size / 2 + 0.04, GOLD));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      g.add(boxMesh(dx * 0.4 - 0.08, dx * 0.4 + 0.08, height, height + 0.18, dz * 0.4 - 0.08, dz * 0.4 + 0.08, GOLD));
    }
    g.add(anchor('ketoret-smoke', 0, height + 0.1, 0));
    g.position.set(x, fl, z);
    b.colliders.push(boxCollider(x - size / 2, x + size / 2, fl, fl + height, z - size / 2, z + size / 2));
    add(g);
  }

  // The two Parochot at the amah traksin
  {
    const g = item('parochet');
    const tex = parochetTexture();
    const w = L.innerHalf * 2;
    const h = 40;
    const mat = new MeshStandardMaterial({ map: tex, roughness: 0.9, side: DoubleSide });
    for (const [x, open] of [[L.hallWest - 0.05, 'south'], [L.kkEast + 0.05, 'north']] as const) {
      const curtain = new Mesh(new PlaneGeometry(w, h, 40, 1), mat);
      // gentle folds
      const p = curtain.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.4) * 0.12);
      curtain.geometry.computeVertexNormals();
      curtain.rotation.y = Math.PI / 2;
      curtain.position.set(x, fl + h / 2, L.C);
      curtain.receiveShadow = true;
      curtain.userData.openSide = open; // the outer one was folded back at the south, the inner at the north (Yoma 5:1)
      g.add(curtain);
    }
    b.colliders.push(boxCollider(L.kkEast, L.hallWest, fl, fl + h, L.C - L.innerHalf, L.C + L.innerHalf));
    add(g);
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

  return { group: b.group, builder: b, items };
}

function buildRamp(w: number, len: number, h: number): BufferGeometry {
  const x = w / 2;
  const l = len / 2;
  // Ramp rises toward -Z: low end at +l, high end at -l.
  const tri = [
    // slope
    [-x, 0, l], [x, 0, l], [x, h, -l], [-x, 0, l], [x, h, -l], [-x, h, -l],
    // west side
    [-x, 0, l], [-x, h, -l], [-x, 0, -l],
    // east side
    [x, 0, l], [x, 0, -l], [x, h, -l],
  ].flat();
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(tri, 3));
  // planar UVs in world units (6 amot per texture tile)
  const uv: number[] = [];
  for (let i = 0; i < tri.length; i += 3) {
    const side = i >= 18 * 1; // after the 6 slope vertices
    uv.push(side ? tri[i + 2] / 6 : tri[i] / 6, side ? tri[i + 1] / 6 : tri[i + 2] / 6);
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}


function boxCollider(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box3 {
  return new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
}

function boxMesh(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Material): Mesh {
  const m = shadowed(new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return m;
}

/** Woven parochet: tekhelet, argaman, tola'at shani and shesh, with keruvim-like figures woven in (Yoma 72b). */
function parochetTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  const colours = ['#1f3f8f', '#6a1f5c', '#a3121a', '#efe8d8'];
  for (let y = 0; y < c.height; y += 4) {
    ctx.fillStyle = colours[(y / 4) % 4];
    ctx.fillRect(0, y, c.width, 4);
  }
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#e9c46a';
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = 85 + col * 170;
      const cy = 90 + row * 170;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 18, 26, 0, 0, Math.PI * 2);
      ctx.moveTo(cx - 10, cy - 10);
      ctx.quadraticCurveTo(cx - 70, cy - 60, cx - 60, cy + 20);
      ctx.quadraticCurveTo(cx - 30, cy, cx - 10, cy + 5);
      ctx.moveTo(cx + 10, cy - 10);
      ctx.quadraticCurveTo(cx + 70, cy - 60, cx + 60, cy + 20);
      ctx.quadraticCurveTo(cx + 30, cy, cx + 10, cy + 5);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#e9c46a';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
