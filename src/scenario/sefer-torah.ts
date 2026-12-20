import { CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { ACHAREI_MOT } from './torah-text';

/**
 * A Sefer Torah, rolled to Acharei Mot: two atzei chaim (wooden rollers with round boards and
 * handles), the parchment wound on each, and between them, when opened, the columns of Vayikra 16
 * written in black. About 60 cm of parchment; sizes in amot.
 *
 * In its own space the rollers stand along Y, side by side along X, and the writing faces +Z.
 * `open(k)`: 0 rolled together (to carry and to hand on), 1 open on three columns (to read).
 */
export interface SeferTorah {
  root: Group;
  open(k: number): void;
}

const H = 1.12; // the parchment's height
const ROLL = 0.12; // the radius of the parchment wound on each roller
const SPAN = 0.95; // the open width between the rolls (three columns)

/** The columns: right to left, each line spread to the full column width, as a sofer writes. */
function columns(): CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1536;
  cv.height = 1120;
  const map = new CanvasTexture(cv);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const size = 30;
  const font = `${size}px "Frank Ruhl Libre", serif`;
  const draw = () => {
    const g = cv.getContext('2d')!;
    g.fillStyle = '#efe3c4';
    g.fillRect(0, 0, cv.width, cv.height);
    // the seams between sheets and a little age
    g.fillStyle = 'rgba(120, 90, 40, 0.08)';
    for (let i = 0; i < 40; i++) g.fillRect((i * 389) % cv.width, (i * 211) % cv.height, 60 + (i % 5) * 20, 30 + (i % 3) * 15);
    g.fillStyle = '#0a0703';
    g.font = font;
    g.direction = 'rtl';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const words = ACHAREI_MOT.split(' ');
    const colW = 440;
    const gap = (cv.width - 3 * colW) / 4;
    const top = 70;
    const lineH = size * 1.36;
    const lines = Math.floor((cv.height - 2 * top) / lineH);
    let w = 0;
    for (let col = 0; col < 3 && w < words.length; col++) {
      const right = cv.width - gap - col * (colW + gap); // the first column is the rightmost
      for (let ln = 0; ln < lines && w < words.length; ln++) {
        // as many words as fit the column
        const line: string[] = [];
        let width = 0;
        const space = g.measureText(' ').width;
        while (w < words.length) {
          const ww = g.measureText(words[w]).width;
          if (line.length && width + space + ww > colW) break;
          width += (line.length ? space : 0) + ww;
          line.push(words[w++]);
        }
        const y = top + (ln + 1) * lineH;
        const last = w >= words.length;
        const extra = line.length > 1 && !last ? (colW - (width - space * (line.length - 1))) / (line.length - 1) : space;
        let x = right;
        for (const word of line) {
          const ww = g.measureText(word).width;
          g.fillText(word, x - ww, y);
          x -= ww + extra;
        }
      }
    }
    map.needsUpdate = true;
  };
  draw();
  // the page's Hebrew font may still be loading: write again once it is there
  document.fonts?.load(font, 'אחרי מות').then(draw, () => undefined);
  return map;
}

export function seferTorah(): SeferTorah {
  const root = new Group();
  root.name = 'sefer-torah';
  const wood = new MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.6 });
  const parchment = new MeshStandardMaterial({ color: 0xcdbb92, roughness: 0.92 });
  const rollers: Group[] = [];
  for (const s of [-1, 1]) {
    const r = new Group();
    const shaft = new Mesh(new CylinderGeometry(0.028, 0.028, H + 0.5, 10), wood);
    const handle = new Mesh(new CylinderGeometry(0.04, 0.034, 0.26, 12), wood);
    handle.position.y = -(H / 2 + 0.2);
    const knob = new Mesh(new CylinderGeometry(0.03, 0.045, 0.12, 12), wood);
    knob.position.y = H / 2 + 0.18;
    r.add(shaft, handle, knob);
    // the round boards that keep the parchment from slipping off the ends
    for (const y of [-1, 1]) {
      const board = new Mesh(new CylinderGeometry(0.2, 0.2, 0.03, 24), wood);
      board.position.y = y * (H / 2 + 0.03);
      r.add(board);
    }
    const roll = new Mesh(new CylinderGeometry(ROLL, ROLL, H, 24), parchment);
    r.add(roll);
    r.userData.side = s;
    rollers.push(r);
    root.add(r);
  }
  const map = columns();
  const sheet = new Mesh(new PlaneGeometry(1, H), new MeshStandardMaterial({ map, color: 0xd8d0bc, roughness: 0.9, side: DoubleSide }));
  sheet.position.z = ROLL * 0.9;
  root.add(sheet);
  root.traverse((o) => (o.userData.collision = 'none'));

  const open = (k: number) => {
    k = Math.max(0, Math.min(1, k));
    const w = SPAN * k;
    for (const r of rollers) r.position.x = r.userData.side * (ROLL + w / 2);
    sheet.visible = k > 0.02;
    sheet.scale.x = Math.max(w, 1e-3);
    // show the middle of the writing, as much of it as is open (not stretched)
    map.repeat.x = Math.max(k, 1e-3);
    map.offset.x = (1 - k) / 2;
  };
  open(0);
  return { root, open };
}
