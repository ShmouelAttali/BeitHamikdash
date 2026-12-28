import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Experience } from '../engine/experience';

/**
 * Blood and wine for the morning Tamid: drops that fly from the mizrak to the
 * wall of the Mizbeach, the splash they leave there, and a pour of wine.
 */

const splashTex = new Map<number, CanvasTexture>();
/** A splash with drips running down, drawn once per seed on a canvas (alpha = blood). */
function splashTexture(variant: number): CanvasTexture {
  const cached = splashTex.get(variant);
  if (cached) return cached;
  const n = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  let seed = 7 + variant * 7919;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const blob = (x: number, y: number, r: number, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.75, `rgba(255,255,255,${a * 0.9})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const cx = n / 2;
  const cy = n * 0.38;
  // the main splash
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.pow(rnd(), 1.6) * n * 0.2;
    blob(cx + Math.cos(a) * d * 1.3, cy + Math.sin(a) * d, 10 + rnd() * 26, 0.95);
  }
  // spatters thrown outward
  for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2;
    const d = n * (0.18 + rnd() * 0.28);
    blob(cx + Math.cos(a) * d * 1.2, cy + Math.sin(a) * d * 0.8, 1.5 + rnd() * 5, 0.9);
  }
  // drips running down the wall
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = cx + (rnd() - 0.5) * n * 0.42;
    const len = n * (0.12 + rnd() * 0.45);
    g.lineWidth = 2.5 + rnd() * 5;
    g.beginPath();
    g.moveTo(x, cy);
    g.quadraticCurveTo(x + (rnd() - 0.5) * 6, cy + len * 0.6, x + (rnd() - 0.5) * 4, cy + len);
    g.stroke();
    blob(x, cy + len, g.lineWidth * 0.9, 0.95);
  }
  const tex = new CanvasTexture(cv);
  splashTex.set(variant, tex);
  return tex;
}

const markMat = (variant: number) =>
  new MeshPhysicalMaterial({
    color: 0x7a0b0d,
    envMapIntensity: 0.12,
    specularIntensity: 0.5,
    alphaMap: splashTexture(variant),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

/**
 * A blood mark on a wall, `size` amot wide. It is created invisible
 * (opacity 0); `show()` fades it in, and it stays: only a new day (reset) takes it away. Face it with `normal`.
 * It stands `off` amot from `at`: boxes are drawn up to 0.048 larger than their true size (world/builder.ts),
 * so nearer than that it is inside the wall and cut off.
 */
export function bloodMark(at: Vector3, normal: Vector3, size: number, variant = 0, off = 0.06): Mesh & { show: (ms?: number) => void; hide: () => void } {
  const m = new Mesh(new PlaneGeometry(size, size), markMat(variant)) as unknown as Mesh & { show: (ms?: number) => void; hide: () => void };
  m.position.copy(at).addScaledVector(normal, off);
  m.lookAt(m.position.clone().add(normal));
  m.renderOrder = 2;
  m.userData.collision = 'none';
  const mat = m.material as MeshPhysicalMaterial;
  m.visible = false;
  m.show = (ms = 400) => {
    m.visible = true;
    const t0 = performance.now();
    const was = mat.opacity; // blood given on blood that is there already
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      mat.opacity = Math.max(was, 0.95 * k);
      if (k < 1 && m.visible) requestAnimationFrame(tick);
    };
    tick();
  };
  m.hide = () => {
    m.visible = false;
    mat.opacity = 0;
  };
  return m;
}

/** A place on a wall: a point on its face, and which way the face looks. */
export type Side = { at: Vector3; normal: Vector3 };

/**
 * The side of a keren that is given the blood by someone standing at `from`: the face turned to him,
 * where a straight line from him to the middle of the keren meets it. The keren is a square post,
 * `half` amot from its middle to each face; the point keeps a mark `size` wide inside the face.
 */
export function kerenSide(middle: Vector3, half: number, from: Vector3, size: number): Side {
  const dx = from.x - middle.x;
  const dz = from.z - middle.z;
  const onX = Math.abs(dx) >= Math.abs(dz);
  const [out, along] = onX ? [dx, dz] : [dz, dx];
  const s = out < 0 ? -1 : 1;
  const room = Math.max(0, half - size / 2);
  const slide = out === 0 ? 0 : Math.max(-room, Math.min(room, (along / Math.abs(out)) * half));
  const normal = onX ? new Vector3(s, 0, 0) : new Vector3(0, 0, s);
  const at = middle.clone().add(onX ? new Vector3(s * half, 0, slide) : new Vector3(slide, 0, s * half));
  return { at, normal };
}

/** Move a blood mark to another wall, `off` amot out from it (see bloodMark). */
export function placeMark(m: Mesh, side: Side, off = 0.06): void {
  m.position.copy(side.at).addScaledVector(side.normal, off);
  m.lookAt(m.position.clone().add(side.normal));
}

/** A flat pool of blood on a floor (the rest of the blood, poured on the yesod). */
export function bloodPool(radius: number): Mesh & { show: (ms?: number) => void; hide: () => void } {
  const m = bloodMark(new Vector3(), new Vector3(0, 1, 0), radius * 2);
  return m;
}

const dropGeo = new SphereGeometry(1, 8, 6);
const G = 19.6; // gravity, amot per second squared

type LiquidOpts = {
  color: number;
  /** Flight time of the front of the stream, ms. */
  ms?: number;
  /** How high the stream bows above the straight line, amot. */
  arc?: number;
  /** Thickness of the stream, amot. */
  width?: number;
  /** How long the stream keeps running once it reaches the target, ms (a pour). 0 = a single throw. */
  hold?: number;
  /** Loose drops along the way, and splash drops at the end. */
  drops?: number;
  splash?: number;
  /** Which way the splash bounces (away from the wall or up from the floor). */
  normal?: Vector3;
  opacity?: number;
  /** Called the moment the stream reaches the target. */
  onLand?: () => void;
};

/**
 * A stream of liquid from `from` to `to`: a wobbling, tapering tube along an arc, with drops
 * that break off and fall, and a splash where it lands. Used for the zerikah of the blood,
 * the rest of the blood poured on the yesod and the wine poured into the sefel.
 * Resolves when the stream has landed and gone.
 */
export function liquid(life: Experience, from: Vector3, to: Vector3, o: LiquidOpts): Promise<void> {
  const ms = o.ms ?? 450;
  const arc = o.arc ?? 0.6;
  const width = o.width ?? 0.05;
  const hold = o.hold ?? 0;
  const N = 40; // rings along the stream
  const R = 8; // vertices around
  const mat = new MeshPhysicalMaterial({
    color: new Color(o.color),
    roughness: 0.3,
    specularIntensity: 0.5,
    envMapIntensity: 0.12, // keep sky reflections from turning the red purple
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
  });
  // the tube: positions rewritten every frame
  const pos = new Float32Array((N + 1) * R * 3);
  const idx: number[] = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R; j++) {
      const a = i * R + j;
      const b = i * R + ((j + 1) % R);
      const c = a + R;
      const d = b + R;
      idx.push(a, c, b, b, c, d);
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
  geo.setIndex(idx);
  const tube = new Mesh(geo, mat);
  tube.frustumCulled = false;
  tube.userData.collision = 'none';
  life.scene.add(tube);

  // loose drops and the splash share one instanced mesh
  const nDrops = (o.drops ?? 14) + (o.splash ?? 16);
  const dm = new InstancedMesh(dropGeo, mat, nDrops);
  dm.instanceMatrix.setUsage(DynamicDrawUsage);
  dm.frustumCulled = false;
  dm.userData.collision = 'none';
  life.scene.add(dm);
  type Drop = { p: Vector3; v: Vector3; s: number; life: number; born: number };
  const drops: Drop[] = [];
  const normal = (o.normal ?? from.clone().sub(to).setY(0)).clone().normalize();

  const path = (t: number, out: Vector3) => out.lerpVectors(from, to, t).setY(from.y + (to.y - from.y) * t + arc * 4 * t * (1 - t));
  const travel = ms;
  const total = hold ? travel + hold + travel * 0.6 : travel * 1.45;
  const c = new Vector3();
  const n = new Vector3();
  const tan = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const UP = new Vector3(0, 1, 0);
  const dummy = new Object3D();
  let t = 0;
  let spawned = 0;
  let splashed = false;
  return new Promise((done) => {
    const stop = life.addUpdatable({
      update: (dt: number) => {
        t += dt * 1000;
        const head = Math.min(1, t / travel);
        const tail = hold ? Math.max(0, (t - travel - hold) / (travel * 0.6)) : Math.max(0, (t - travel * 0.45) / travel);
        const len = Math.max(0.0001, head - tail);
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const s = tail + len * u;
          path(s, c);
          path(Math.min(1, s + 0.01), n);
          tan.subVectors(n, c);
          if (tan.lengthSq() < 1e-10) tan.set(0, -1, 0);
          tan.normalize();
          side.crossVectors(tan, Math.abs(tan.y) > 0.95 ? normal : UP).normalize();
          up.crossVectors(side, tan).normalize();
          // a throw is a blob in front and thins behind; a pour is even, narrowing as it falls
          const taper = hold ? 0.55 + 0.45 * (1 - s) : Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.1)), 0.7) * (0.4 + 0.6 * u);
          const wob = 1 + 0.22 * Math.sin(t * 0.03 + i * 1.7) * Math.sin(i * 0.9 + t * 0.011);
          const r = width * taper * wob * (len < 0.02 ? len / 0.02 : 1);
          for (let j = 0; j < R; j++) {
            const a = (j / R) * Math.PI * 2;
            const k = (i * R + j) * 3;
            const sx = Math.cos(a) * r * 1.25; // a little flattened, like a sheet
            const sy = Math.sin(a) * r * 0.8;
            pos[k] = c.x + side.x * sx + up.x * sy;
            pos[k + 1] = c.y + side.y * sx + up.y * sy;
            pos[k + 2] = c.z + side.z * sx + up.z * sy;
          }
        }
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
        tube.visible = head > tail + 0.001;

        // drops that break off the stream
        const want = Math.floor((o.drops ?? 14) * Math.min(1, t / (hold ? travel + hold : travel)));
        while (spawned < want && drops.length < nDrops) {
          const s = tail + Math.random() * len;
          path(s, c);
          path(Math.min(1, s + 0.01), n);
          const vel = n.clone().sub(c).multiplyScalar((1000 / travel) * 100).add(new Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.8, (Math.random() - 0.5) * 1.2));
          drops.push({ p: c.clone(), v: vel, s: width * (0.25 + Math.random() * 0.45), life: 0.5 + Math.random() * 0.4, born: t });
          spawned++;
        }
        // the splash where it lands
        if (!splashed && t >= travel) {
          splashed = true;
          o.onLand?.();
          for (let i = 0; i < (o.splash ?? 16) && drops.length < nDrops; i++) {
            const out = normal.clone().multiplyScalar(0.6 + Math.random() * 1.6);
            out.add(new Vector3((Math.random() - 0.5) * 2.2, Math.random() * 1.6, (Math.random() - 0.5) * 2.2));
            drops.push({ p: to.clone(), v: out, s: width * (0.15 + Math.random() * 0.35), life: 0.3 + Math.random() * 0.35, born: t });
          }
        }
        drops.forEach((d, i) => {
          const age = (t - d.born) / 1000;
          if (age < d.life) {
            d.v.y -= G * dt;
            d.p.addScaledVector(d.v, dt);
          }
          const alive = age < d.life;
          dummy.position.copy(d.p);
          dummy.lookAt(d.p.clone().add(d.v));
          const stretch = 1 + Math.min(3, d.v.length() * 0.12);
          dummy.scale.set(d.s, d.s, d.s * stretch).multiplyScalar(alive ? 1 : 0);
          dummy.updateMatrix();
          dm.setMatrixAt(i, dummy.matrix);
        });
        for (let i = drops.length; i < nDrops; i++) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          dm.setMatrixAt(i, dummy.matrix);
        }
        dm.instanceMatrix.needsUpdate = true;
        if (t > total + 700) {
          stop();
          tube.removeFromParent();
          dm.removeFromParent();
          geo.dispose();
          dm.dispose();
          mat.dispose();
          done();
        }
      },
    });
  });
}
