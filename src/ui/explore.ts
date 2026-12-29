import { Box3, Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import { castNear } from '../engine/rays';
import { icon, keycap } from './icons';
import type { PlayerController } from '../engine/controls';
import { areaAt, type AreaId } from '../world/areas';
import type { Layout } from '../world/temple';
import { HEICHAL as H, MIZBEACH as M } from '../world/measurements';
import { lang, onLangChange, type Lang } from './i18n';
import { AREAS, ITEMS, PLACES } from './info-content';

const _p = new Vector3();
const _q = new Vector3();

const UI: Record<string, Record<Lang, string>> = {
  hintClick: { he: 'לחצו לפרטים', en: 'Click for info' },
  hintTap: { he: 'געו לפרטים', en: 'Tap for info' },
  map: { he: 'מפה', en: 'Map' },
  goTo: { he: 'לאן ללכת?', en: 'Where to?' },
  close: { he: 'סגירה', en: 'Close' },
  source: { he: 'מקור', en: 'Source' },
};
const tr = (k: string) => UI[k][lang()];

const MAX_DIST = 30;

/**
 * Info cards for the vessels, the current-area label, a mini-map
 * and a big map with places to jump to.
 */
export class Explorer {
  private ray = new Raycaster();
  private targets: Object3D[];
  private hovered: string | null = null;
  private openId: string | null = null;
  /** True while something here can be used (take, open...): that wins over the info card and its hint. */
  blocked: () => boolean = () => false;
  private openBox = new Box3();
  private openBoxId: string | null = null;
  private area: AreaId | null = null;
  private frame = 0;

  private card = div('info-card hidden');
  /** The dark behind an open card; a tap on it closes the card. */
  private veil = div('scroll-veil hidden');
  /** The player could walk when the card opened (and walks again when it closes). */
  private held = false;
  private hint = div('info-hint hidden');
  private areaEl = div('area-label');
  private mini = document.createElement('canvas');
  private bigMap = div('map-modal hidden');
  private plan = document.createElement('canvas');

  constructor(
    private camera: Camera,
    private player: PlayerController,
    private layout: Layout,
    items: Record<string, Object3D>,
    private points: Record<string, { x: number; z: number; yaw: number }>,
    dom: HTMLElement,
    private touch: boolean,
  ) {
    this.targets = Object.values(items);
    this.findParts(items);
    this.ray.far = MAX_DIST;
    this.mini.className = 'minimap';
    document.body.append(this.veil, this.card, this.hint, this.areaEl, this.mini, this.bigMap);
    for (const ev of ['click', 'mousedown', 'touchstart', 'touchend'] as const) this.card.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    this.veil.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    this.veil.addEventListener('touchend', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.close();
    });
    this.drawPlan();

    // map button in the toolbar
    const btn = document.createElement('button');
    btn.className = 'map-btn';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMap(true);
    });
    document.querySelector('.toolbar')?.prepend(btn);
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && this.player.enabled) this.openFromCentre();
      if (e.code === 'KeyM') {
        if (document.pointerLockElement) document.exitPointerLock();
        this.toggleMap(this.bigMap.classList.contains('hidden'));
      }
    });
    dom.addEventListener('mousedown', () => {
      if (document.pointerLockElement === dom && this.player.enabled) this.openFromCentre();
    });
    // short tap (not a drag) opens the item under the finger
    let tapStart: { x: number; y: number; t: number } | null = null;
    dom.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      tapStart = { x: t.clientX, y: t.clientY, t: performance.now() };
    }, { passive: true });
    dom.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      if (!tapStart || !this.player.enabled) return;
      const moved = Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y);
      if (moved < 12 && performance.now() - tapStart.t < 350) {
        const id = this.pick((t.clientX / innerWidth) * 2 - 1, -(t.clientY / innerHeight) * 2 + 1);
        if (id) this.open(id);
      }
      tapStart = null;
    });
    this.mini.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMap(true);
    });

    const render = () => {
      btn.innerHTML = `${icon('map')}<span class="txt">${tr('map')}</span>`;
      if (this.openId) this.open(this.openId);
      if (this.area) this.areaEl.textContent = AREAS[this.area][lang()];
      this.renderMap();
      this.hint.textContent = tr(this.touch ? 'hintTap' : 'hintClick');
    };
    onLangChange(render);
    render();
  }

  /**
   * What is under this point of the screen: only what is really seen there, not something behind
   * a wall. Things hung high up (Heleni's nivreshet) can be picked from further away, by as much
   * as they are above the eyes. A small part with its own card (the silver cups on the Mizbeach)
   * wins when the look lands right by it, and an area with a card (Beit HaMitbachayim) answers
   * for anything in it, its floor included.
   */
  private pick(nx: number, ny: number): string | null {
    this.ray.setFromCamera(new Vector2(nx, ny), this.camera);
    this.ray.far = MAX_DIST + 60;
    const hit = castNear(this.ray, this.targets)[0];
    // (what is behind the thing itself, or too far to answer for its area, changes nothing)
    this.ray.far = hit ? hit.distance + 0.01 : MAX_DIST * 2;
    const wall = this.occluders.length ? castNear(this.ray, this.occluders).find((b) => isShown(b.object)) : undefined;
    const eyeY = this.ray.ray.origin.y;
    if (hit) {
      let o: Object3D | null = hit.object;
      while (o && !o.name.startsWith('item:')) o = o.parent;
      const reach = MAX_DIST + Math.max(0, hit.point.y - eyeY);
      const hidden = !!wall && wall.distance < hit.distance - 0.05 && !(o && isInside(wall.object, o));
      if (o && hit.distance <= reach && !hidden) {
        const id = o.name.slice(5);
        for (const p of this.parts) if (p.item === id && p.at.distanceTo(hit.point) < p.r) return p.id;
        return id;
      }
    }
    const at = (wall && (!hit || wall.distance <= hit.distance) ? wall : hit) ?? null;
    if (at && at.distance <= MAX_DIST * 2) {
      for (const a of this.areas) if (a.box.containsPoint(at.point)) return a.id;
    }
    return null;
  }

  /** Walls and floors that hide what is behind them (the whole world). */
  occluders: Object3D[] = [];
  /** Small parts with a card of their own, found inside an item (the silver cups). */
  private parts: { id: string; item: string; at: Vector3; r: number }[] = [];
  /** Areas whose card opens from anywhere inside them. */
  private areas: { id: string; box: Box3 }[] = [];

  private findParts(items: Record<string, Object3D>): void {
    for (const [name, id, r] of [['sefel-mayim', 'sefalim', 0.8], ['sefel-yayin', 'sefalim', 0.8]] as const) {
      for (const [item, root] of Object.entries(items)) {
        const o = root.getObjectByName(name);
        if (o) this.parts.push({ id, item, at: o.getWorldPosition(new Vector3()), r });
      }
    }
    // Beit HaMitbachayim: from the rings to the north wall, the marble tables and the pillars with hooks
    const slaughter = items['beit-hamitbachayim'];
    if (slaughter) {
      const b = new Box3().setFromObject(slaughter);
      this.areas.push({ id: 'beit-hamitbachayim', box: new Box3(new Vector3(b.min.x - 3.5, b.min.y - 1, this.layout.ZN), new Vector3(b.max.x + 3.5, b.min.y + 6, b.max.z + 1)) });
    }
  }

  private openFromCentre(): void {
    if (this.blocked()) return;
    const id = this.pick(0, 0);
    if (id) this.open(id);
    else this.close();
  }

  /**
   * The item's card: a scroll that unrolls in the middle of the screen. While it is open the
   * player stands still; Esc (or a tap outside it, or its "close") rolls it away.
   */
  open(id: string): void {
    const info = ITEMS[id];
    if (!info) return;
    const again = this.openId !== null; // already open (the language changed): no new unrolling
    this.openId = id;
    const l = lang();
    this.card.innerHTML = `
      <div class="parch">
        <h2>${info.name[l]}</h2>
        <div class="orn"></div>
        <p>${info.text[l]}</p>
        <div class="src">${tr('source')}: ${info.source}</div>
        <button class="close">${this.touch ? '' : keycap('Esc')} ${tr('close')}</button>
      </div>
      <div class="rod t"></div><div class="rod b"></div>`;
    this.card.querySelector('.close')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    this.card.classList.toggle('again', again);
    this.card.classList.remove('hidden');
    this.veil.classList.remove('hidden');
    document.body.classList.add('scroll-open');
    if (!again) {
      this.held = this.player.enabled;
      this.player.enabled = false;
    }
  }

  close(): void {
    if (this.openId === null) return;
    this.openId = null;
    this.card.classList.add('hidden');
    this.veil.classList.add('hidden');
    document.body.classList.remove('scroll-open');
    if (this.held) this.player.enabled = true;
    this.held = false;
  }

  private toggleMap(show: boolean): void {
    if (show && this.player.onFoot) return;
    this.bigMap.classList.toggle('hidden', !show);
    if (show) this.renderMap();
  }

  teleport(id: string): void {
    const p = this.points[id];
    if (!p) return;
    this.player.setPose(p.x, p.z, p.yaw);
    this.toggleMap(false);
  }

  /** Call every frame. */
  update(): void {
    if (++this.frame % 6) return;
    const pos = this.player.position;
    // area label
    const a = areaAt(this.layout, pos.x, pos.z);
    if (a !== this.area) {
      this.area = a;
      this.areaEl.textContent = AREAS[a][lang()];
      this.areaEl.classList.remove('pulse');
      void this.areaEl.offsetWidth;
      this.areaEl.classList.add('pulse');
    }
    // hover hint (desktop: what's under the crosshair)
    if (!this.touch && this.player.enabled) {
      const id = this.blocked() ? null : this.pick(0, 0);
      if (id !== this.hovered) {
        this.hovered = id;
        this.hint.classList.toggle('hidden', !id);
        if (id) this.hint.textContent = `${ITEMS[id]?.name[lang()] ?? ''} · ${tr('hintClick')}`;
      }
    }
    // close the card when walking away from it
    if (this.openId) {
      const g = this.targets.find((t) => t.name === `item:${this.openId}`);
      if (g) {
        // Measure to the item itself (its bounding box), not its origin: many
        // items are built in world coordinates with the origin at (0, 0).
        if (this.openBoxId !== this.openId) {
          this.openBox.setFromObject(g);
          this.openBoxId = this.openId;
        }
        const near = this.openBox.clampPoint(_p.set(pos.x, this.openBox.min.y, pos.z), _q);
        if (Math.hypot(near.x - pos.x, near.z - pos.z) > MAX_DIST * 1.5) this.close();
      }
    }
    this.drawMini();
  }

  // ---------- maps ----------
  private toMap(x: number, z: number, size: number): [number, number] {
    const s = size / 500;
    return [(x + 250) * s, (z + 250) * s];
  }

  /** Static top-down plan drawn once at high resolution. */
  private drawPlan(): void {
    const size = 1000;
    this.plan.width = this.plan.height = size;
    const c = this.plan.getContext('2d')!;
    const L = this.layout;
    const r = (x0: number, z0: number, x1: number, z1: number, fill: string, stroke?: string) => {
      const [a, b] = this.toMap(x0, z0, size);
      const [cc, d] = this.toMap(x1, z1, size);
      c.fillStyle = fill;
      c.fillRect(a, b, cc - a, d - b);
      if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = 3;
        c.strokeRect(a, b, cc - a, d - b);
      }
    };
    r(-250, -250, 250, 250, '#e8dcc4', '#8b7355');
    const s = L.soreg;
    c.setLineDash([8, 6]);
    r(s.x0, s.z0, s.x1, s.z1, '#e2d5ba', '#8a6a48');
    c.setLineDash([]);
    // the raised Cheil round the Azara, and its steps
    const w = L.walk;
    r(w.x0, w.zMoked - w.steps, w.jog, L.C, '#dccfb4');
    r(w.jog, w.z0 - w.steps, w.x1, L.C, '#dccfb4');
    r(w.x0, L.C, w.x1, w.z1 + w.steps, '#dccfb4');
    r(w.x0, w.zMoked, w.jog, L.C, '#d3c5a7');
    r(w.jog, w.z0, w.x1, L.C, '#d3c5a7');
    r(w.x0, L.C, w.x1, w.z1, '#d3c5a7');
    r(L.AE + 5, L.ZN, L.ENE, L.ZS, '#d9cbb0', '#7a6a50'); // Ezrat Nashim
    r(L.AW, L.ZN, L.AE, L.ZS, '#d2c3a5', '#6a5a40'); // Azara
    r(L.xYisrael, L.ZN, L.AE, L.ZS, '#cdbd9c'); // Ezrat Yisrael
    // Heichal building
    r(L.xUlamFront - H.ulamSectionDepth, L.C - H.frontWidth / 2, L.xUlamFront, L.C + H.frontWidth / 2, '#f4f1ea', '#9aa0a8');
    r(L.xUlamFront - H.length, L.C - H.bodyWidth / 2, L.xUlamFront - H.ulamSectionDepth + 1, L.C + H.bodyWidth / 2, '#f4f1ea', '#9aa0a8');
    r(L.kkWest, L.C - L.innerHalf, L.hallEast, L.C + L.innerHalf, '#e9dfc9');
    r(L.kkWest, L.C - L.innerHalf, L.kkEast, L.C + L.innerHalf, '#d9c79a');
    // Mizbeach and kevesh
    const mzS = L.ZS - M.fromSouthWall - (M.keveshAndMizbeach - M.base);
    const mzX = L.xYisrael - 11;
    r(mzX - M.base, mzS - M.base, mzX, mzS, '#b9aa90', '#6b5b45');
    r(mzX - M.base / 2 - 8, mzS, mzX - M.base / 2 + 8, mzS + 30, '#c9bba3', '#6b5b45');
  }

  private drawMini(): void {
    const css = 170;
    const px = Math.round(css * Math.min(2, devicePixelRatio));
    if (this.mini.width !== px) this.mini.width = this.mini.height = px;
    const c = this.mini.getContext('2d')!;
    // zoomed view of ~260 amot around the Temple, following the player
    const span = 260;
    const pos = this.player.position;
    const cx = Math.max(-250 + span / 2, Math.min(250 - span / 2, pos.x));
    const cz = Math.max(-250 + span / 2, Math.min(250 - span / 2, pos.z));
    const k = this.plan.width / 500;
    c.clearRect(0, 0, px, px);
    c.drawImage(this.plan, (cx - span / 2 + 250) * k, (cz - span / 2 + 250) * k, span * k, span * k, 0, 0, px, px);
    const sx = ((pos.x - cx) / span + 0.5) * px;
    const sz = ((pos.z - cz) / span + 0.5) * px;
    const f = this.player.forward();
    c.save();
    c.translate(sx, sz);
    c.rotate(Math.atan2(f.z, f.x));
    c.fillStyle = '#c0392b';
    c.strokeStyle = '#fff';
    c.lineWidth = px / 120;
    c.beginPath();
    const u = px / 28;
    c.moveTo(u * 1.4, 0);
    c.lineTo(-u, u * 0.8);
    c.lineTo(-u * 0.5, 0);
    c.lineTo(-u, -u * 0.8);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  private renderMap(): void {
    const l = lang();
    this.bigMap.innerHTML = `
      <div class="map-box">
        <button class="close" aria-label="${tr('close')}">✕</button>
        <h2>${tr('goTo')}</h2>
        <div class="map-wrap"></div>
      </div>`;
    const wrap = this.bigMap.querySelector('.map-wrap') as HTMLDivElement;
    // crop to the Temple and the eastern approach
    const V = { x0: -215, x1: 250, z0: -190, z1: 15 };
    wrap.style.aspectRatio = `${V.x1 - V.x0} / ${V.z1 - V.z0}`;
    const img = document.createElement('canvas');
    const k = this.plan.width / 500;
    img.width = (V.x1 - V.x0) * k;
    img.height = (V.z1 - V.z0) * k;
    img.getContext('2d')!.drawImage(this.plan, (V.x0 + 250) * k, (V.z0 + 250) * k, img.width, img.height, 0, 0, img.width, img.height);
    wrap.appendChild(img);
    Object.entries(this.points).forEach(([id, p], i) => {
      if (!PLACES[id]) return; // a scenario's own starting place, not one of the map's
      const b = document.createElement('button');
      b.className = `map-pin ${i % 2 ? 'below' : 'above'}`;
      b.innerHTML = `<span>${PLACES[id][l]}</span>`;
      b.style.left = `${((p.x - V.x0) / (V.x1 - V.x0)) * 100}%`;
      b.style.top = `${((p.z - V.z0) / (V.z1 - V.z0)) * 100}%`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.teleport(id);
      });
      wrap.appendChild(b);
    });
    requestAnimationFrame(() => placeLabels(wrap));
    this.bigMap.querySelector('.close')!.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMap(false);
    });
    this.bigMap.onclick = (e) => {
      if (e.target === this.bigMap) this.toggleMap(false);
      e.stopPropagation();
    };
  }
}

/**
 * Put each pin's label where it overlaps no other label or pin: above, below, beside, or further
 * out. Labels that can't fit anywhere take the spot with the least overlap.
 */
function placeLabels(wrap: HTMLElement): void {
  const box = wrap.getBoundingClientRect();
  if (!box.width) return;
  const pins = [...wrap.querySelectorAll<HTMLButtonElement>('.map-pin')];
  type R = { x0: number; y0: number; x1: number; y1: number };
  const taken: R[] = [];
  const centre = (p: HTMLElement) => {
    const r = p.getBoundingClientRect();
    return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
  };
  for (const p of pins) {
    const c = centre(p);
    taken.push({ x0: c.x - 9, y0: c.y - 9, x1: c.x + 9, y1: c.y + 9 });
  }
  const overlap = (a: R, b: R) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  // place the most crowded pins first, so they get the best spots
  const order = pins.map((p) => ({ p, c: centre(p) }));
  order.sort((a, b) => crowd(b.c) - crowd(a.c));
  function crowd(c: { x: number; y: number }) {
    return order.filter((o) => Math.hypot(o.c.x - c.x, o.c.y - c.y) < 80).length;
  }
  for (const { p, c } of order) {
    const span = p.querySelector('span') as HTMLSpanElement;
    const w = span.offsetWidth;
    const h = span.offsetHeight;
    const g = 11;
    const cands: [number, number][] = [
      [-w / 2, -h - g], [-w / 2, g], [g, -h / 2], [-w - g, -h / 2],
      [g - 4, -h - g + 2], [-w - g + 4, -h - g + 2], [g - 4, g - 2], [-w - g + 4, g - 2],
      [-w / 2, -2 * h - g - 4], [-w / 2, h + g + 4],
    ];
    let best: R | null = null;
    let bestDx = 0;
    let bestDy = 0;
    let bestScore = Infinity;
    for (const [dx, dy] of cands) {
      const r = { x0: c.x + dx, y0: c.y + dy, x1: c.x + dx + w, y1: c.y + dy + h };
      let score = taken.reduce((s, t) => s + overlap(r, t), 0) * 10;
      // a label should sit nearer its own pin than any other, so it can't be read as another's
      const lx = Math.max(r.x0, Math.min(c.x, r.x1));
      const ly = Math.max(r.y0, Math.min(c.y, r.y1));
      const own = Math.hypot(lx - c.x, ly - c.y);
      for (const o of order) {
        if (o.c === c) continue;
        const ox = Math.max(r.x0, Math.min(o.c.x, r.x1));
        const oy = Math.max(r.y0, Math.min(o.c.y, r.y1));
        if (Math.hypot(ox - o.c.x, oy - o.c.y) < own) score += 60;
      }
      // keep labels inside the map
      score += 10 * (Math.max(0, -r.x0) * h + Math.max(0, r.x1 - box.width) * h + Math.max(0, -r.y0) * w + Math.max(0, r.y1 - box.height) * w);
      if (score < bestScore) {
        bestScore = score;
        best = r;
        bestDx = dx;
        bestDy = dy;
      }
      if (score === 0) break;
    }
    taken.push(best!);
    // the span is positioned from the pin's padding box; the pin centre is half its inner size in
    const inner = p.clientWidth / 2;
    Object.assign(span.style, { left: `${inner + bestDx}px`, top: `${inner + bestDy}px`, bottom: 'auto', transform: 'none' });
  }
}

function div(cls: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  return d;
}

function isInside(o: Object3D, root: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}

function isShown(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
