import {
  BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Object3D, SphereGeometry,
  SRGBColorSpace, Vector3,
} from 'three';
import type { Experience } from '../engine/experience';
import { addPerson, Person } from '../world/people';

/** The Kohen Gadol's garments: the eight golden, the four white (Yom Kippur), or his own clothes. */
export type KgGarb = 'gold' | 'white' | 'chol';

const goldMat = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3 });
const shohamMat = new MeshStandardMaterial({ color: 0x173f33, roughness: 0.12, metalness: 0.1 });
/** The ephod's weave: fine threads of five kinds. */
const wovenTexture = (): CanvasTexture => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const threads = ['#d6ad4a', '#1f3f8a', '#d6ad4a', '#6a2a6e', '#d6ad4a', '#a3192b', '#d6ad4a', '#ece6d6'];
  for (let i = 0; i < 64; i += 2) {
    g.fillStyle = threads[(i / 2) % threads.length];
    g.fillRect(0, i, 64, 2);
  }
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return t;
};
/** The tzitz: gold, with "Kodesh LaShem" engraved (the Name as ה׳, as everywhere in the simulator). */
const tzitzMat = (): MeshStandardMaterial => {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 64;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#d8b04a';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#5a3d0c';
  g.font = 'bold 44px serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  g.fillText('קודש לה׳', 256, 34);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map: t, metalness: 1, roughness: 0.3 });
};

/**
 * The Kohen Gadol, always the same man (one face, seed 777) in whichever garments. The white
 * garments are the four of every Kohen (the model's own); the golden add the me'il of tekhelet
 * with pomegranates and bells on its hem, the ephod, the choshen with its twelve stones, the
 * shoham stones on the shoulders and the tzitz on the forehead (Shemot 28; Rambam Klei
 * HaMikdash 9). His own clothes: the same robe dyed brown.
 */
export function kohenGadolFigure(life: Experience, garb: KgGarb, x: number, y: number, z: number, yawDeg: number, ground?: (x: number, z: number) => number): Person {
  const p = addPerson(new Person('kohen', 777, false)); // the same man in every garment
  p.ground = ground ?? (() => y);
  p.place(x, y, z, yawDeg);
  life.scene.add(p.root);
  // the dyes are cut at a height above his feet, wherever he walks (up the kevesh too)
  const uBase = { value: y };
  p.root.traverse((o) => {
    if ((o as Mesh).isMesh) o.onBeforeRender = () => (uBase.value = p.root.position.y);
  });
  p.root.updateMatrixWorld(true);
  const bone = (n: string) => p.root.getObjectByName(n);
  const w = (o: Object3D) => o.getWorldPosition(new Vector3());
  // the rig's spine runs Hips -> Spine02 -> Spine01 -> Spine (Spine is the upper chest)
  const hips = bone('Hips') ?? p.root;
  const chest = bone('Spine') ?? hips;
  const headB = bone('Head') ?? chest;
  const shoulderY = w(bone('LeftArm') ?? chest).y;
  if (garb === 'white') {
    // on Yom Kippur all four are of white linen, the avnet too (Yoma 3:6; Rambam Klei HaMikdash 8:2):
    // the model's coloured avnet turns white (only below the shoulders: not the lips and eyes)
    const uTop = { value: shoulderY - y };
    p.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTop = uTop;
        sh.uniforms.uBase = uBase;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vWorldY;\nuniform float uBase;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y - uBase;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWorldY;\nuniform float uTop;').replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 c = diffuseColor.rgb;
            float mx = max(c.r, max(c.g, c.b));
            float mn = min(c.r, min(c.g, c.b));
            float sat = (mx - mn) / max(mx, 1e-3);
            // blue, purple and deep red threads (skin is never bluer than green, nor that red)
            float dyed = (1.0 - step(uTop, vWorldY)) * max(smoothstep(0.5, 0.65, sat) * (1.0 - smoothstep(0.3, 0.4, c.g / max(c.r, 1e-3))), step(c.g, c.b) * smoothstep(0.1, 0.2, sat));
            float lum = dot(c, vec3(0.3, 0.55, 0.15));
            diffuseColor.rgb = mix(c, vec3(0.86, 0.85, 0.8) * clamp(0.55 + lum, 0.6, 1.0), dyed);
          }`,
        );
      };
      mat.customProgramCacheKey = () => 'linen-avnet';
      mesh.material = mat;
    });
  }
  /** Dye the white linen below `topY` (world) another colour: the face, beard and mitznefet stay. */
  const dye = (topY: number, rgb: [number, number, number], key: string) => {
    const uTop = { value: topY - y };
    p.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTop = uTop;
        sh.uniforms.uBase = uBase;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vWorldY;\nuniform float uBase;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y - uBase;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vWorldY;\nuniform float uTop;')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            {
              vec3 c = diffuseColor.rgb;
              float mn = min(c.r, min(c.g, c.b));
              float mx = max(c.r, max(c.g, c.b));
              float sat = (mx - mn) / max(mx, 1e-3);
              float white = smoothstep(0.1, 0.22, mn) * (1.0 - smoothstep(0.28, 0.4, sat)) * (1.0 - smoothstep(uTop - 0.05, uTop + 0.05, vWorldY));
              float lum = dot(c, vec3(0.3, 0.55, 0.15));
              diffuseColor.rgb = mix(c, vec3(${rgb.map((v) => v.toFixed(3)).join(', ')}) * clamp(lum * 1.2, 0.45, 1.0), white);
            }`,
          );
      };
      mat.customProgramCacheKey = () => key;
      mesh.material = mat;
    });
  };
  if (garb === 'chol') {
    // his own clothes: an ordinary robe (ASSUMPTION: plain dark brown wool); the same face
    dye(shoulderY + 0.05, [0.2, 0.13, 0.08], 'chol-robe');
    return p;
  }
  if (garb !== 'gold') return p;
  const fwd = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), p.root.rotation.y);
  const side = new Vector3(0, 1, 0).cross(fwd).normalize(); // to his left
  const put = (on: Object3D, mesh: Object3D, at: Vector3) => {
    mesh.position.copy(at);
    mesh.rotation.y = p.root.rotation.y;
    mesh.traverse((o) => (o.userData.collision = 'none'));
    life.scene.add(mesh);
    on.attach(mesh);
  };
  const cy = w(chest).y; // the upper chest
  const top = shoulderY + 0.08; // the tops of the shoulders
  const waist = w(hips).y + 0.12;
  const hem = y + 0.18;
  // the me'il: all of tekhelet, to the feet; worn over the white ketonet, so the linen below the
  // shoulders turns blue (the mitznefet on the head stays white)
  dye(shoulderY + 0.03, [0.06, 0.13, 0.38], 'meil');
  // its hem: pomegranates of tekhelet, argaman and tola'at shani, with golden bells between
  const hemRing = new Group();
  const colors = [0x1f3f8a, 0x6a2a6e, 0xa3192b];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const bell = i % 2 === 1;
    const m = new Mesh(new SphereGeometry(bell ? 0.035 : 0.04, 8, 6), bell ? goldMat : new MeshStandardMaterial({ color: colors[(i / 2) % 3 | 0], roughness: 0.7 }));
    m.position.set(Math.cos(a) * 0.5, -0.04, Math.sin(a) * 0.5);
    hemRing.add(m);
  }
  put(p.root, hemRing, new Vector3(x, hem, z));
  // the ephod: woven of gold, tekhelet, argaman, shani and linen; its belt and shoulder straps
  // woven of gold, tekhelet, argaman, tola'at shani and shesh, a gold thread with each (Shemot 28:6, 8;
  // Yoma 72a); its belt (cheshev) is of the same weave, so it is not plain gold
  const ephodMat = new MeshStandardMaterial({ map: wovenTexture(), metalness: 0.35, roughness: 0.6 });
  const belt = new Mesh(new CylinderGeometry(0.3, 0.31, 0.16, 28, 1, true), ephodMat);
  belt.material.side = DoubleSide;
  put(hips, belt, new Vector3(x, waist, z));
  const apron = new Mesh(new BoxGeometry(0.05, 0.75, 0.62), ephodMat);
  put(p.root, apron, new Vector3(x, waist - 0.36, z).addScaledVector(fwd, -0.36));
  for (const sd of [-1, 1]) {
    const strap = new Mesh(new BoxGeometry(0.5, 0.018, 0.075), ephodMat);
    put(chest, strap, new Vector3(x, top, z).addScaledVector(side, sd * 0.19));
    // the two shoham stones on the shoulders, with the names of the tribes
    // each in a setting of gold (mishbetzot zahav, Shemot 28:11), tilted a little forward
    const shoham = new Group();
    const setting = new Mesh(new CylinderGeometry(0.052, 0.056, 0.022, 20), goldMat);
    const stone = new Mesh(new CylinderGeometry(0.042, 0.044, 0.03, 20), shohamMat);
    stone.position.y = 0.006;
    shoham.add(setting, stone);
    shoham.children.forEach((o) => (o.rotation.z = -0.5));
    put(chest, shoham, new Vector3(x, top + 0.03, z).addScaledVector(side, sd * 0.19).addScaledVector(fwd, 0.04));
  }
  // the choshen: a span square of gold settings, twelve stones in four rows of three
  const choshen = new Group();
  const frame = new Mesh(new BoxGeometry(0.03, 0.3, 0.27), goldMat);
  choshen.add(frame);
  const stones = [0xb3122e, 0x8fbf3a, 0x2e8b57, 0xd2552c, 0x1a3fa8, 0xe8e8f0, 0xd99a2b, 0x6b8e9e, 0x7a3a8c, 0x2fa3a0, 0x101010, 0x4a7a3a];
  stones.forEach((c, i) => {
    const st = new Mesh(new BoxGeometry(0.025, 0.055, 0.06), new MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.1 }));
    st.position.set(0.02, 0.105 - (i / 3 | 0) * 0.07, -0.075 + (i % 3) * 0.075);
    choshen.add(st);
  });
  put(chest, choshen, new Vector3(x, cy - 0.2, z).addScaledVector(fwd, 0.25)); // on his heart
  // the tzitz: a golden plate on the forehead, "Kodesh LaShem"
  const hy = w(headB).y;
  // two fingers wide, from ear to ear (Shabbat 63b; Rambam Klei HaMikdash 9:1): a thin band curved round
  // the forehead, below the mitznefet
  const arc = 2.3;
  const tzitz = new Mesh(new CylinderGeometry(0.17, 0.17, 0.055, 24, 1, true, Math.PI / 2 - arc / 2, arc), tzitzMat());
  tzitz.material.side = DoubleSide;
  put(headB, tzitz, new Vector3(x, hy + 0.3, z));
  return p;
}
