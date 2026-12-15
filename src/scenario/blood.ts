import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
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

let splashTex: CanvasTexture | null = null;
/** A splash with drips running down, drawn once on a canvas (alpha = blood). */
function splashTexture(): CanvasTexture {
  if (splashTex) return splashTex;
  const n = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  let seed = 7;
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
  splashTex = new CanvasTexture(cv);
  return splashTex;
}

const markMat = () =>
  new MeshPhysicalMaterial({
    color: 0x7a0b0d,
    envMapIntensity: 0.25,
    alphaMap: splashTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

/**
 * A blood mark on a wall, `size` amot wide. It is created invisible
 * (opacity 0); `show()` fades it in. Face it with `normal`.
 */
export function bloodMark(at: Vector3, normal: Vector3, size: number): Mesh & { show: (ms?: number) => void; hide: () => void } {
  const m = new Mesh(new PlaneGeometry(size, size), markMat()) as unknown as Mesh & { show: (ms?: number) => void; hide: () => void };
  m.position.copy(at).addScaledVector(normal, 0.03);
  m.lookAt(m.position.clone().add(normal));
  m.renderOrder = 2;
  m.userData.collision = 'none';
  const mat = m.material as MeshPhysicalMaterial;
  m.visible = false;
  m.show = (ms = 400) => {
    m.visible = true;
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      mat.opacity = 0.95 * k;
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

/** A flat pool of blood on a floor (the rest of the blood, poured on the yesod). */
export function bloodPool(radius: number): Mesh & { show: (ms?: number) => void; hide: () => void } {
  const m = bloodMark(new Vector3(), new Vector3(0, 1, 0), radius * 2);
  return m;
}

const dropGeo = new SphereGeometry(1, 8, 6);

/**
 * Drops flying from `from` to `to` in an arc (thrown blood or poured wine).
 * Resolves when they land. `spread` scatters the landing points.
 */
export function flyDrops(
  life: Experience,
  from: Vector3,
  to: Vector3,
  o: { color: number; count?: number; size?: number; ms?: number; arc?: number; spread?: number; stream?: boolean },
): Promise<void> {
  const count = o.count ?? 34;
  const ms = o.ms ?? 450;
  const arc = o.arc ?? 0.8;
  const spread = o.spread ?? 0.35;
  const size = o.size ?? 0.035;
  const mat = new MeshPhysicalMaterial({ color: new Color(o.color), roughness: 0.35, envMapIntensity: 0.25 });
  const mesh = new InstancedMesh(dropGeo, mat, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.userData.collision = 'none';
  life.scene.add(mesh);
  const drops = Array.from({ length: count }, (_, i) => ({
    delay: o.stream ? (i / count) * ms * 0.8 : Math.random() * ms * 0.25,
    end: to.clone().add(new Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)),
    s: size * (0.5 + Math.random()),
  }));
  const m4 = new Matrix4();
  const p = new Vector3();
  const sc = new Vector3();
  const dummy = new Object3D();
  return new Promise((done) => {
    let t = 0;
    const stop = life.addUpdatable({
      update: (dt: number) => {
        t += dt * 1000;
        let landed = 0;
        drops.forEach((d, i) => {
          const k = Math.max(0, Math.min(1, (t - d.delay) / (ms * (o.stream ? 0.35 : 0.75))));
          if (k >= 1) landed++;
          p.lerpVectors(from, d.end, k);
          p.y += Math.sin(k * Math.PI) * arc;
          const visible = k > 0 && k < 1;
          sc.setScalar(visible ? d.s : 0);
          dummy.position.copy(p);
          dummy.scale.copy(sc);
          dummy.updateMatrix();
          m4.copy(dummy.matrix);
          mesh.setMatrixAt(i, m4);
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (landed === count || t > ms * 3) {
          stop();
          mesh.removeFromParent();
          mesh.dispose();
          mat.dispose();
          done();
        }
      },
    });
  });
}
