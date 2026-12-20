import {
  CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshPhysicalMaterial, PlaneGeometry, RepeatWrapping,
  SRGBColorSpace, TorusGeometry, Vector2, type Material,
} from 'three';

/**
 * The two Parochot between the Heichal and the Kodesh HaKodashim, as heavy woven cloth.
 *
 * Each was woven of 72 strands, every thread twisted of 24: six each of tekhelet, argaman,
 * tola'at shani and shesh (Yoma 72b; Shekalim 8:5; Rambam, Klei HaMikdash 7:16). So from a few
 * steps away the cloth reads as one deep blended colour, with the woven figures standing out.
 * Keruvim were woven into the Parochet (Shemot 26:31, "ma'aseh choshev").
 * ASSUMPTION: the layout of the design (border bands, a lattice of medallions with keruvim and
 * pomegranates), the gold rod and rings it hangs from, and the depth of the folds.
 */
export function buildParochot(o: { w: number; h: number; positions: { x: number; open: 'north' | 'south'; gap: 'east' | 'west' }[]; floorY: number; z: number }): Group {
  const g = new Group();
  const { w, h } = o;
  const tex = designTexture(w, h);
  const weave = weaveNormal();
  weave.repeat.set(w * 9, h * 9); // about 9 thread ridges to the amah, drawn large enough to show
  const mat = new MeshPhysicalMaterial({
    map: tex,
    normalMap: weave,
    normalScale: new Vector2(0.7, 0.7),
    roughness: 0.82,
    sheen: 1,
    sheenRoughness: 0.5,
    sheenColor: 0x9a8fb8, // the soft glow along the folds that makes wool and linen read as cloth
    side: DoubleSide,
  });
  const goldRod = new MeshPhysicalMaterial({ color: 0xf2c15a, metalness: 1, roughness: 0.2, clearcoat: 0.3 });

  for (const { x, open, gap } of o.positions) {
    g.add(curtain(w, h, open, gap, mat, x, o.floorY, o.z));
    // the rod it hangs from, with a ring every 1.25 amot
    const rod = new Mesh(new CylinderGeometry(0.12, 0.12, w + 0.6, 16), goldRod);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(x, o.floorY + h + 0.35, o.z);
    g.add(rod);
    const ring = new TorusGeometry(0.2, 0.035, 8, 20);
    for (let s = -w / 2 + 0.3; s <= w / 2 - 0.3 + 1e-6; s += RING) {
      const r = new Mesh(ring, goldRod);
      r.rotation.y = Math.PI / 2;
      r.position.set(x, o.floorY + h + 0.2, o.z + s);
      g.add(r);
    }
  }
  return g;
}

const RING = 1.25; // amot between the rings along the top

/** How far the cloth stands out from its flat plane at (x, y), y measured from the bottom. */
function pleat(x: number, y: number, h: number): number {
  const u = y / h; // 0 at the floor, 1 at the rod
  // each ring gathers a fold; the folds open a little and wander as they fall
  const k = (Math.PI * 2) / RING;
  const wander = 0.5 * Math.sin(y * 0.11 + x * 0.37) + 0.3 * Math.sin(y * 0.23 - x * 0.71);
  const ringFold = Math.sin(k * x + wander * (1 - u));
  // a few broad, slow folds over the width
  const broad = Math.sin(x * 0.41 + 1.3) * 0.6 + Math.sin(x * 0.93 + 0.4) * 0.4;
  const amp = 0.14 + 0.2 * Math.pow(1 - u, 0.8);
  return ringFold * amp + broad * (0.1 + 0.16 * (1 - u));
}

function curtain(w: number, h: number, open: 'north' | 'south', gap: 'east' | 'west', mat: Material, x: number, floorY: number, z: number): Mesh {
  const m = new Mesh(new PlaneGeometry(w, h, 240, 200), mat);
  // The curtain's local +X runs north. Its bottom corner on the open side is folded back and
  // pinned up (perufah, Yoma 5:1), leaving a way through: every point of the corner triangle is
  // mirrored across the fold line onto the east face (local +Z), the side the Kohen Gadol came
  // from, and laid over the folds there.
  const edge = open === 'north' ? w / 2 : -w / 2;
  const sgn = Math.sign(edge);
  const foldW = 3.5; // along the floor
  const foldH = 9; // up the edge
  const ax = edge, ay = -h / 2 + foldH; // fold line from (ax, ay) ...
  const bx = edge - sgn * foldW, by = -h / 2; // ... to (bx, by)
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  // The amah traksin between the two curtains is only an amah wide, so each curtain's folds
  // swell mostly away from it, keeping the passage between them open (local +Z is east).
  const toGap = gap === 'east' ? 1 : -1;
  const fold = (x: number, y: number) => {
    const d = pleat(x, y, h);
    return d * toGap > 0 ? d * 0.1 : d;
  };
  // the folded corner lies on the east face; when that face is the passage's, keep it close
  const lie = toGap > 0 ? 0.16 : 0.55;
  const slope = toGap > 0 ? 0.01 : 0.04;
  const p = m.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i);
    const u = (edge - px) * sgn; // distance in from the edge
    const inCorner = u >= 0 && py + h / 2 <= foldH * (1 - u / foldW);
    if (inCorner) {
      const t = ((px - ax) * dx + (py - ay) * dy) / len2;
      const fx = ax + t * dx, fy = ay + t * dy;
      const d = Math.hypot(px - fx, py - fy);
      const mx = 2 * fx - px, my = 2 * fy - py;
      // leaves the fold line on the cloth, then lies flatter over the folds the further it goes
      const s = Math.min(1, d / 0.8);
      const under = fold(fx, fy + h / 2);
      p.setXYZ(i, mx, my, under * (1 - s) + (lie + d * slope + fold(mx, my + h / 2) * 0.25) * s);
    } else {
      // the hem rests on the floor in a slight curve where the folds meet it
      const lift = py < -h / 2 + 0.01 ? 0.02 : 0;
      p.setXYZ(i, px, py + lift, fold(px, py + h / 2));
    }
  }
  m.geometry.computeVertexNormals();
  m.rotation.y = Math.PI / 2;
  m.position.set(x, floorY + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  m.userData.openSide = open; // the outer one was folded back at the south, the inner at the north (Yoma 5:1)
  return m;
}

/** The woven design over the whole curtain, about a centimetre to the pixel. */
function designTexture(w: number, h: number): CanvasTexture {
  const W = 1024;
  const H = Math.round((W * h) / w); // 2048 for 20 x 40
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const px = W / w; // pixels per amah
  const TEKHELET = '#1c2f6e';
  const ARGAMAN = '#5a1a4f';
  const SHANI = '#9a1720';
  const SHESH = '#e9e1cc';
  const GOLDEN = '#d9b45a';

  // the ground: four colours twisted in every thread, so the cloth reads as one deep colour
  // with flecks of each. Warp (vertical) and weft (horizontal) threads, each a pixel wide.
  g.fillStyle = '#2b2258';
  g.fillRect(0, 0, W, H);
  const fleck = [TEKHELET, ARGAMAN, SHANI, SHESH];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = 0; x < W; x += 2) {
    g.globalAlpha = 0.35;
    g.fillStyle = fleck[Math.floor(rnd() * 3)];
    g.fillRect(x, 0, 1, H);
  }
  for (let y = 0; y < H; y += 2) {
    g.globalAlpha = 0.16;
    g.fillStyle = fleck[Math.floor(rnd() * 4)];
    g.fillRect(0, y, W, 1);
  }
  g.globalAlpha = 1;

  // border bands: shani, a thin shesh line, a band of argaman with a running woven pattern
  const band = (inset: number, width: number, colour: string) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.strokeRect(inset + width / 2, inset + width / 2, W - 2 * inset - width, H - 2 * inset - width);
  };
  const b1 = 0.9 * px;
  band(0, b1, SHANI);
  band(b1, 0.12 * px, SHESH);
  band(b1 + 0.12 * px, 0.7 * px, ARGAMAN);
  band(b1 + 0.82 * px, 0.08 * px, GOLDEN);
  // a running vine of shesh along the argaman band
  g.strokeStyle = SHESH;
  g.lineWidth = 3;
  const mid = b1 + 0.47 * px;
  const runAlong = (len: number, at: (t: number, off: number) => [number, number]) => {
    g.beginPath();
    for (let t = 0; t <= len; t += 2) {
      const [x, y] = at(t, Math.sin(t / (0.35 * px)) * 0.18 * px);
      if (t === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    for (let t = 0.35 * px * Math.PI * 0.5; t < len; t += 0.35 * px * Math.PI) {
      const [x, y] = at(t, Math.sin(t / (0.35 * px)) * 0.18 * px);
      g.fillStyle = SHANI;
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fill();
    }
  };
  runAlong(W - 2 * mid, (t, off) => [mid + t, mid + off]);
  runAlong(W - 2 * mid, (t, off) => [mid + t, H - mid + off]);
  runAlong(H - 2 * mid, (t, off) => [mid + off, mid + t]);
  runAlong(H - 2 * mid, (t, off) => [W - mid + off, mid + t]);

  // the field: a diamond lattice of shesh and gold threads, with a pair of keruvim in every
  // other cell and a pomegranate in the rest
  const inner = b1 + 0.95 * px;
  const cell = 3.6 * px;
  const cols = Math.floor((W - 2 * inner) / cell);
  const x0 = (W - cols * cell) / 2;
  const rows = Math.floor((H - 2 * inner) / cell);
  const y0 = (H - rows * cell) / 2;
  g.save();
  g.beginPath();
  g.rect(inner, inner, W - 2 * inner, H - 2 * inner);
  g.clip();
  g.strokeStyle = GOLDEN;
  g.lineWidth = 4;
  for (let r = -1; r <= rows + 1; r++) {
    for (let k = -1; k <= cols + 1; k++) {
      const cx = x0 + (k + 0.5) * cell;
      const cy = y0 + (r + 0.5) * cell;
      g.beginPath();
      g.moveTo(cx, cy - cell / 2);
      g.lineTo(cx + cell / 2, cy);
      g.lineTo(cx, cy + cell / 2);
      g.lineTo(cx - cell / 2, cy);
      g.closePath();
      g.stroke();
      // small rosettes where the lattice lines cross
      g.fillStyle = SHANI;
      g.beginPath();
      g.arc(cx, cy - cell / 2, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = GOLDEN;
      g.beginPath();
      g.arc(cx, cy - cell / 2, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const cx = x0 + (k + 0.5) * cell;
      const cy = y0 + (r + 0.5) * cell;
      if ((r + k) % 2 === 0) keruvim(g, cx, cy + cell * 0.04, cell * 0.4, SHESH, GOLDEN, SHANI);
      else pomegranate(g, cx, cy, cell * 0.18, SHANI, GOLDEN, SHESH);
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Two winged figures facing each other, their wings spread up and touching above (Shemot 25:20). */
function keruvim(g: CanvasRenderingContext2D, cx: number, cy: number, s: number, light: string, gold: string, red: string): void {
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    const bx = cx + side * s * 0.32; // each stands to one side, facing the middle
    const sh = cy - s * 0.15; // shoulder height
    // the upper wing: from the shoulder, out and up in a wide curve, its tip meeting the
    // other's above the middle
    const wing = (lift: number, reach: number, colour: string) => {
      g.fillStyle = colour;
      g.beginPath();
      g.moveTo(bx, sh);
      g.bezierCurveTo(bx + side * s * reach, sh - s * 0.2, bx + side * s * reach * 0.9, cy - s * lift, cx + side * s * 0.02, cy - s * lift * 0.92);
      g.bezierCurveTo(bx + side * s * reach * 0.55, cy - s * lift * 0.6, bx + side * s * 0.3, sh - s * 0.05, bx, sh + s * 0.12);
      g.fill();
      // feathers: short strokes along the wing's lower edge
      g.strokeStyle = light;
      g.lineWidth = Math.max(1.5, s * 0.025);
      for (let f = 0; f < 7; f++) {
        const t = 0.25 + f * 0.1;
        const ex = bx + (cx - bx) * t * 0.9 + side * s * reach * 0.55 * Math.sin(t * Math.PI);
        const ey = sh - (sh - (cy - s * lift)) * t;
        g.beginPath();
        g.moveTo(ex, ey);
        g.lineTo(ex + side * s * 0.1, ey + s * 0.14);
        g.stroke();
      }
    };
    wing(0.95, 0.95, gold);
    // the lower wing, folded down along the body
    g.fillStyle = gold;
    g.beginPath();
    g.moveTo(bx, sh + s * 0.05);
    g.quadraticCurveTo(bx + side * s * 0.55, sh + s * 0.25, bx + side * s * 0.32, cy + s * 0.75);
    g.quadraticCurveTo(bx + side * s * 0.18, cy + s * 0.3, bx, sh + s * 0.2);
    g.fill();
    // the robe
    g.fillStyle = light;
    g.beginPath();
    g.moveTo(bx - s * 0.09, sh);
    g.quadraticCurveTo(bx - s * 0.16, cy + s * 0.4, bx - s * 0.17, cy + s * 0.8);
    g.lineTo(bx + s * 0.17, cy + s * 0.8);
    g.quadraticCurveTo(bx + s * 0.16, cy + s * 0.4, bx + s * 0.09, sh);
    g.closePath();
    g.fill();
    g.fillStyle = red;
    g.fillRect(bx - s * 0.17, cy + s * 0.66, s * 0.34, s * 0.06); // a band of shani at the hem
    g.fillRect(bx - s * 0.11, cy + s * 0.12, s * 0.22, s * 0.05); // and a belt
    // the head, turned toward the other
    g.fillStyle = light;
    g.beginPath();
    g.ellipse(bx - side * s * 0.02, sh - s * 0.13, s * 0.09, s * 0.11, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function pomegranate(g: CanvasRenderingContext2D, cx: number, cy: number, s: number, red: string, gold: string, light: string): void {
  g.fillStyle = red;
  g.beginPath();
  g.ellipse(cx, cy + s * 0.1, s * 0.8, s * 0.75, 0, 0, Math.PI * 2);
  g.fill();
  // the crown
  g.fillStyle = gold;
  g.beginPath();
  g.moveTo(cx - s * 0.35, cy - s * 0.55);
  for (let i = 0; i <= 4; i++) {
    const x = cx - s * 0.35 + (i * s * 0.7) / 4;
    g.lineTo(x, cy - s * (i % 2 ? 0.75 : 1.0));
  }
  g.lineTo(cx + s * 0.35, cy - s * 0.55);
  g.fill();
  g.strokeStyle = light;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(cx, cy + s * 0.1, s * 0.8, s * 0.75, 0, 0, Math.PI * 2);
  g.stroke();
  // leaves either side
  g.fillStyle = gold;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + side * s * 1.15, cy - s * 0.2, s * 0.42, s * 0.16, side * 0.6, 0, Math.PI * 2);
    g.fill();
  }
}

/** A small tile of woven threads (over-under), as a normal map. */
function weaveNormal(): CanvasTexture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  // height: warp threads rise where they pass over the weft, and the other way round
  const hgt = (x: number, y: number) => {
    const n = 4; // threads across the tile
    const tx = (x / S) * n, ty = (y / S) * n;
    const ix = Math.floor(tx), iy = Math.floor(ty);
    const fx = tx - ix, fy = ty - iy;
    const warpOver = (ix + iy) % 2 === 0;
    const warp = Math.sin(fx * Math.PI) * (warpOver ? 1 : 0.4) * (0.6 + 0.4 * Math.sin(fy * Math.PI));
    const weft = Math.sin(fy * Math.PI) * (warpOver ? 0.4 : 1) * (0.6 + 0.4 * Math.sin(fx * Math.PI));
    return Math.max(warp, weft);
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = hgt((x + 1) % S, y) - hgt((x - 1 + S) % S, y);
      const dy = hgt(x, (y + 1) % S) - hgt(x, (y - 1 + S) % S);
      const nx = -dx * 2, ny = dy * 2, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * S + x) * 4;
      img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
