import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, Object3D, SphereGeometry,
  SkinnedMesh, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import type { Experience } from '../engine/experience';
import { MODELS, model } from '../world/models';
import { addPerson, Person } from '../world/people';
import { tzitzFor } from './tzitz';

/** The Kohen Gadol's garments: the eight golden, the four white (Yom Kippur), or his own clothes. */
export type KgGarb = 'gold' | 'white' | 'chol';

const goldMat = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3 });
const shohamMat = new MeshStandardMaterial({ color: 0x173f33, roughness: 0.12, metalness: 0.1 });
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
 * The Kohen Gadol, always the same man (the elder, one face) in whichever garments. The white
 * garments are the four of every Kohen (the model's own); the golden add the me'il of tekhelet
 * with pomegranates and bells on its hem, the ephod, the choshen with its twelve stones, the
 * shoham stones on the shoulders and the tzitz on the forehead (Shemot 28; Rambam Klei
 * HaMikdash 9). His own clothes: the same robe dyed brown.
 */
export function kohenGadolFigure(life: Experience, garb: KgGarb, x: number, y: number, z: number, yawDeg: number, ground?: (x: number, z: number) => number): Person {
  const p = addPerson(new Person('kohen', 778, false, 'kohen-elder')); // the same man in every garment: the elder (778: standing, arms down)
  // upright and unhurried, his arms almost still
  p.gait = { phase: 0.56, stride: 0.97, ease: 0, arms: 0.55, lean: 0, quick: 4 };
  p.ground = ground ?? (() => y);
  p.place(x, y, z, yawDeg);
  life.scene.add(p.root);
  dressKohenGadol(p, garb, life.scene);
  return p;
}

/** How high above his feet (at `y`) each point of him is as he stands now, kept with the body itself (attribute standY). */
function standingHeights(p: Person, y: number): void {
  const v = new Vector3();
  p.root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || mesh.userData.hand) return;
    const geo = mesh.geometry;
    if (geo.attributes.standY) return; // (the same man, made the same way)
    const n = geo.attributes.position.count;
    const h = new Float32Array(n);
    for (let i = 0; i < n; i++) h[i] = mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).y - y;
    geo.setAttribute('standY', new BufferAttribute(h, 1));
  });
}

/**
 * Puts his garments on a man made as above, while he still stands as he was made. `stage`: what his root is in
 * (not moved or turned itself). `own`: the player himself: his head isn't seen, and his hands go above his
 * shoulders, so what is dyed is dyed to the top.
 */
export function dressKohenGadol(p: Person, garb: KgGarb, stage: Object3D, own = false): void {
  const { x, y, z } = p.root.position;
  if (own) withoutHead(p);
  p.root.updateMatrixWorld(true);
  // the dyes are cut at a height on his body as he stands now: when he bends, his face doesn't come into them
  if (garb === 'white' || garb === 'chol') standingHeights(p, y);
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
    const uTop = { value: own ? 99 : shoulderY - y };
    p.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || mesh.userData.hand) return; // (the made hands: all skin)
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTop = uTop;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vStandY;\nattribute float standY;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStandY = standY;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStandY;\nuniform float uTop;').replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec3 c = diffuseColor.rgb;
            float mx = max(c.r, max(c.g, c.b));
            float mn = min(c.r, min(c.g, c.b));
            float sat = (mx - mn) / max(mx, 1e-3);
            // blue, purple and deep red threads (skin is never bluer than green, nor that red)
            float dyed = (1.0 - step(uTop, vStandY)) * max(smoothstep(0.5, 0.65, sat) * (1.0 - smoothstep(0.3, 0.4, c.g / max(c.r, 1e-3))), step(c.g, c.b) * smoothstep(0.1, 0.2, sat));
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
    const uTop = { value: own ? 99 : topY - y };
    p.root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || mesh.userData.hand) return; // (the made hands: all skin)
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uTop = uTop;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vStandY;\nattribute float standY;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStandY = standY;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vStandY;\nuniform float uTop;')
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            {
              vec3 c = diffuseColor.rgb;
              float mn = min(c.r, min(c.g, c.b));
              float mx = max(c.r, max(c.g, c.b));
              float sat = (mx - mn) / max(mx, 1e-3);
              float white = smoothstep(0.1, 0.22, mn) * (1.0 - smoothstep(0.28, 0.4, sat)) * (1.0 - smoothstep(uTop - 0.05, uTop + 0.05, vStandY));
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
    return;
  }
  if (garb !== 'gold') return;
  if (wearGarments(p)) return;
  // the garments' file didn't load: simple ones, painted on him and hung from him
  const fwd = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), p.root.rotation.y);
  const side = new Vector3(0, 1, 0).cross(fwd).normalize(); // to his left
  const put = (on: Object3D, mesh: Object3D, at: Vector3) => {
    mesh.position.copy(at);
    mesh.rotation.y = p.root.rotation.y;
    mesh.traverse((o) => (o.userData.collision = 'none'));
    stage.add(mesh);
    on.attach(mesh);
  };
  /** A point on him: `f` forward, `h` above his feet, `l` to his left (amot). */
  const at = (f: number, h: number, l: number) => new Vector3(x, y + h, z).addScaledVector(fwd, f).addScaledVector(side, l);
  const skinned = p.root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
  // the garments are laid out on a body whose hips stand 1.785 amot high; scale to his
  const K = (w(hips).y - y) / 1.785;
  const atK = (f: number, h: number, l: number) => at(f, h * K, l);
  if (skinned) paintGoldGarments(p, skinned, x, y, z, K);
  /** The bone that moves the body nearest a point (so what hangs there moves with his legs). */
  const boneNear = (pt: Vector3): Object3D => {
    if (!skinned) return hips;
    const pos = skinned.geometry.attributes.position;
    const si = skinned.geometry.attributes.skinIndex;
    const sw = skinned.geometry.attributes.skinWeight;
    const v = new Vector3();
    let best = 0, bd = Infinity;
    for (let i = 0; i < pos.count; i += 3) {
      skinned.getVertexPosition(i, v).applyMatrix4(skinned.matrixWorld);
      const d = v.distanceToSquared(pt);
      if (d < bd) (bd = d), (best = i);
    }
    let bi = 0, bw = -1;
    for (let k = 0; k < 4; k++) if (sw.getComponent(best, k) > bw) (bw = sw.getComponent(best, k)), (bi = si.getComponent(best, k));
    return skinned.skeleton.bones[bi] ?? hips;
  };
  // the hem of the me'il: 72 (Zevachim 88b), pomegranates of tekhelet, argaman and tola'at shani with
  // golden bells between them, hanging round its lower edge (Shemot 28:33-34)
  const colors = [0x2c5aa8, 0x6a2a6e, 0xa3192b];
  const pomGeo = new SphereGeometry(0.03, 8, 6);
  pomGeo.scale(1, 1.25, 1);
  const bellGeo = new CylinderGeometry(0.012, 0.028, 0.045, 10, 1, true);
  const pomMats = colors.map((c) => new MeshStandardMaterial({ color: c, roughness: 0.75 }));
  const bellMat = goldMat.clone();
  bellMat.side = DoubleSide;
  const hemRows: [number, number, number, number][] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    hemRows.push([-0.015 + Math.cos(a) * 0.28, 0.2, Math.sin(a) * 0.41, i]); // just below the robe's edge
  }
  for (const [f, h, l, i] of hemRows) {
    const bell = i % 2 === 1;
    const m = new Mesh(bell ? bellGeo : pomGeo, bell ? bellMat : pomMats[(i / 2) % 3 | 0]);
    const pt = at(f, h, l);
    put(boneNear(at(f, h + 0.05, l)), m, pt);
  }
  // the shoham stones on his shoulders, in settings of gold, the names of the tribes on them
  // (Shemot 28:9-12), where the shoulder straps of the ephod pass over
  for (const sd of [-1, 1]) {
    const shoham = new Group();
    const setting = new Mesh(new CylinderGeometry(0.05, 0.054, 0.024, 20), goldMat);
    const stone = new Mesh(new SphereGeometry(0.04, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), shohamMat);
    stone.scale.y = 0.45;
    stone.position.y = 0.01;
    shoham.add(setting, stone);
    shoham.children.forEach((o) => (o.rotation.x = -sd * 0.3)); // lying on the slope of the shoulder
    const sh = bone(sd > 0 ? 'LeftShoulder' : 'RightShoulder') ?? chest;
    put(sh, shoham, atK(-0.04, SHOULDER_TOP + 0.01, sd * 0.16));
  }
  // the choshen: a span square of gold settings, twelve stones in four rows of three, on his heart
  const chF = 0.25, chTop = 2.36, chBot = 2.02;
  const choshen = new Group();
  const frame = new Mesh(new BoxGeometry(0.025, (chTop - chBot) * K, 0.3), goldMat);
  choshen.add(frame);
  const stones = [0xb3122e, 0x8fbf3a, 0x2e8b57, 0xd2552c, 0x1a3fa8, 0xe8e8f0, 0xd99a2b, 0x6b8e9e, 0x7a3a8c, 0x2fa3a0, 0x101010, 0x4a7a3a];
  stones.forEach((c, i) => {
    const st = new Mesh(new BoxGeometry(0.02, 0.065, 0.07), new MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.1 }));
    st.position.set(0.014, 0.12 - (i / 3 | 0) * 0.08, -0.088 + (i % 3) * 0.088);
    choshen.add(st);
  });
  choshen.rotation.z = 0.2; // lying on the slope of his chest
  put(chest, choshen, atK(chF, (chTop + chBot) / 2, 0));
  // two chains of gold from its upper rings to the shoulder straps, and two cords of tekhelet from its
  // lower rings to the rings of the ephod above the cheshev (Shemot 28:22-28)
  const link = (from: Vector3, to: Vector3, r: number, mat: MeshStandardMaterial, on: Object3D) => {
    const len = from.distanceTo(to);
    const c = new Mesh(new CylinderGeometry(r, r, len, 6), mat);
    c.position.copy(from).add(to).multiplyScalar(0.5);
    c.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
    c.userData.collision = 'none';
    stage.add(c);
    on.attach(c);
  };
  const tekhelet = new MeshStandardMaterial({ color: 0x2c5aa8, roughness: 0.8 });
  for (const sd of [-1, 1]) {
    link(atK(chF, chTop - 0.01, sd * 0.13), atK(0.04, SHOULDER_TOP, sd * 0.15), 0.008, goldMat, chest);
    link(atK(chF, chBot + 0.01, sd * 0.13), atK(0.28, 1.97, sd * 0.13), 0.008, tekhelet, chest);
  }
  // the tzitz: a golden plate on the forehead, "Kodesh LaShem"
  const hy = w(headB).y;
  // two fingers wide, from ear to ear (Shabbat 63b; Rambam Klei HaMikdash 9:1): a thin band curved round
  // the forehead, below the mitznefet
  const arc = 2.3;
  const tzitz = new Mesh(new CylinderGeometry(0.17, 0.17, 0.055, 24, 1, true, Math.PI / 2 - arc / 2, arc), tzitzMat());
  tzitz.material.side = DoubleSide;
  put(headB, tzitz, new Vector3(x, hy + 0.3, z));
  // its cords of tekhelet (Shemot 28:37; Rashi there): from its ends round the back of the head, tied
  // at the nape, and one from its middle up over the mitznefet to the back
  const ptil = new MeshStandardMaterial({ color: 0x2c5aa8, roughness: 0.8, side: DoubleSide });
  const back = new Mesh(new CylinderGeometry(0.172, 0.172, 0.02, 24, 1, true, Math.PI / 2 + arc / 2, Math.PI * 2 - arc), ptil);
  put(headB, back, new Vector3(x, hy + 0.3, z));
  const over = new Mesh(new TorusGeometry(0.19, 0.01, 4, 24, Math.PI), ptil);
  over.scale.z = 1.6;
  put(headB, over, at(-0.03, hy - y + 0.3, 0));
  const tail = new Mesh(new BoxGeometry(0.012, 0.16, 0.03), ptil);
  put(headB, tail, at(-0.2, hy - y + 0.22, 0));
}

/**
 * The player's own body has its head folded into the neck; his long beard, which moves partly with the chest,
 * was drawn out into spikes before the eyes. Leaves out what moves with the head.
 */
function withoutHead(p: Person): void {
  const body = p.root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
  const index = body?.geometry.index;
  if (!body || !index) return;
  const head = new Set(body.skeleton.bones.flatMap((b, i) => (/^(Head|neck)/i.test(b.name) ? [i] : [])));
  const { skinIndex, skinWeight } = body.geometry.attributes;
  const ofHead = (i: number): boolean => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (head.has(skinIndex.getComponent(i, k))) w += skinWeight.getComponent(i, k);
    return w > 0.3;
  };
  const left: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!t.some(ofHead)) left.push(...t);
  }
  const cut = new BufferGeometry(); // the other people keep the whole one
  for (const [name, at] of Object.entries(body.geometry.attributes)) cut.setAttribute(name, at);
  cut.setIndex(left);
  body.geometry = cut;
}

/** The garments were cut to a man of 3 amot (scripts/kohen-body.js): how much bigger he stands now. */
const grown = () => MODELS['kohen-elder'].height / 3;

/** The plate of the tzitz, made once on his own head (tzitz.ts); null on a body without its head (the player's own). */
let tzitzPlate: Mesh | null = null;
function tzitzOn(body: SkinnedMesh, bones: number[][]): Mesh | null {
  const index = body.geometry.index;
  const headAt = body.skeleton.bones.findIndex((b) => b.name === 'Head');
  if (!index || headAt < 0) return null;
  const { position, skinIndex, skinWeight } = body.geometry.attributes;
  const his = new Map<number, Vector3 | null>();
  const point = (i: number): Vector3 | null => {
    const known = his.get(i);
    if (known !== undefined) return known;
    const e = new Matrix4().elements.fill(0);
    let mine = 0;
    for (let k = 0; k < 4; k++) {
      const b = skinIndex.getComponent(i, k);
      const w = skinWeight.getComponent(i, k);
      if (b === headAt) mine += w;
      if (w > 0) for (let q = 0; q < 16; q++) e[q] += bones[b][q] * w;
    }
    const p = mine > 0.5 ? new Vector3().fromBufferAttribute(position, i).applyMatrix4(new Matrix4().fromArray(e)) : null;
    his.set(i, p);
    return p;
  };
  const head: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const t = [point(index.getX(i)), point(index.getX(i + 1)), point(index.getX(i + 2))];
    if (t.every((p) => p)) for (const p of t) head.push(p!.x, p!.y, p!.z);
  }
  if (!head.length) return null;
  if (!tzitzPlate) {
    tzitzPlate = tzitzFor(new Float32Array(head), grown());
    const n = tzitzPlate?.geometry.attributes.position.count ?? 0;
    // it moves with his head alone (the bones as the garments' file writes them)
    const on = (first: number) => new BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : first)), 4);
    tzitzPlate?.geometry.setAttribute('_joints', on(headAt / 255));
    tzitzPlate?.geometry.setAttribute('_weights', on(1));
  }
  return tzitzPlate;
}

/**
 * The golden garments from Blender (scripts/bigdei_kehuna.py): the me'il with its bells, the ephod, the
 * choshen and the tzitz, cut to this man as he stands, each point with the bones it moves with. They are
 * put on his own skeleton, so they walk and bow with him. Called while he still stands as he was made.
 */
function wearGarments(p: Person): boolean {
  const made = model('bigdei-zahav');
  const body = p.root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
  if (!made || !body) return false;
  p.root.updateMatrixWorld(true);
  body.skeleton.update();
  made.scale.setScalar(grown());
  made.updateMatrixWorld(true);
  // where each bone takes a point of the body's own space, as seen from his feet
  const toHim = p.root.matrixWorld.clone().invert().multiply(body.matrixWorld).multiply(body.bindMatrixInverse);
  const bones = body.skeleton.bones.map((_, i) => toHim.clone().multiply(new Matrix4().fromArray(body.skeleton.boneMatrices!, i * 16)).multiply(body.bindMatrix).elements);
  const pt = new Vector3();
  const n = new Vector3();
  const m = new Matrix4();
  const pieces: Mesh[] = [];
  made.traverse((o) => (o as Mesh).isMesh && pieces.push(o as Mesh));
  const plate = tzitzOn(body, bones);
  if (plate) pieces.splice(pieces.findIndex((o) => (o.material as MeshStandardMaterial).name === 'tzitz'), 1, plate);
  for (const piece of pieces) {
    const from = piece.geometry.attributes;
    const joints = from._joints;
    const weights = from._weights;
    if (!joints || !weights) return false;
    const count = from.position.count;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const si = new Uint16Array(count * 4);
    const sw = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const e = m.elements.fill(0);
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += weights.getComponent(i, k);
      for (let k = 0; k < 4; k++) {
        const b = Math.round(joints.getComponent(i, k) * 255);
        const w = weights.getComponent(i, k) / sum;
        si[i * 4 + k] = b;
        sw[i * 4 + k] = w;
        if (w > 0) for (let q = 0; q < 16; q++) e[q] += bones[b][q] * w;
      }
      m.invert(); // back from how he stands to the body's own space
      pt.fromBufferAttribute(from.position, i).applyMatrix4(piece.matrixWorld).applyMatrix4(m).toArray(pos, i * 3);
      n.fromBufferAttribute(from.normal, i).transformDirection(piece.matrixWorld).transformDirection(m).toArray(nor, i * 3);
    }
    const geo = new BufferGeometry();
    geo.setIndex(piece.geometry.index);
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('normal', new BufferAttribute(nor, 3));
    geo.setAttribute('uv', from.uv);
    geo.setAttribute('color', from.color);
    geo.setAttribute('skinIndex', new BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new BufferAttribute(sw, 4));
    const worn = new SkinnedMesh(geo, piece.material);
    worn.name = 'bigdei-zahav';
    worn.position.copy(body.position);
    worn.quaternion.copy(body.quaternion);
    worn.scale.copy(body.scale);
    worn.castShadow = worn.receiveShadow = true;
    worn.frustumCulled = false;
    worn.userData.collision = 'none';
    body.parent!.add(worn);
    worn.updateMatrixWorld(true);
    worn.bind(body.skeleton, body.bindMatrix);
  }
  hideUnderMeil(p, body);
  return true;
}

/**
 * Leaves out the skirt of the ketonet where the me'il hides it: when he takes a step the two stretch
 * differently, and the white came through. Down his sides, where the me'il is open, it stays.
 */
function hideUnderMeil(p: Person, body: SkinnedMesh): void {
  const geo = body.geometry;
  if (!geo.index) return;
  const toHim = p.root.matrixWorld.clone().invert().multiply(body.matrixWorld);
  const count = geo.attributes.position.count;
  const hidden = new Uint8Array(count);
  const arms = new Set(body.skeleton.bones.flatMap((b, i) => (/Arm|Hand/.test(b.name) ? [i] : [])));
  const { skinIndex, skinWeight } = geo.attributes;
  const v = new Vector3();
  for (let i = 0; i < count; i++) {
    body.getVertexPosition(i, v).applyMatrix4(toHim).divideScalar(grown());
    if (v.y < 0.15 || v.y > 1.68) continue;
    let arm = 0;
    for (let k = 0; k < 4; k++) if (arms.has(skinIndex.getComponent(i, k))) arm += skinWeight.getComponent(i, k);
    if (arm > 0.1) continue;
    const x = v.x + 0.03;
    const foot = v.y < 0.4 && (x / 0.2) ** 2 + ((Math.abs(v.z) - 0.17) / 0.12) ** 2 < 1;
    const fromSide = Math.abs(Math.atan2(x, Math.abs(v.z))); // 0 = straight to his side
    if (!foot && fromSide > 0.4) hidden[i] = 1;
  }
  const index = geo.index;
  const left: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!hidden[a] && !hidden[b] && !hidden[c]) left.push(a, b, c);
  }
  const cut = new BufferGeometry(); // the other people keep the whole one
  for (const [name, at] of Object.entries(geo.attributes)) cut.setAttribute(name, at);
  cut.setIndex(left);
  body.geometry = cut;
}

/** The top of his shoulders, above his feet (the kohen model). */
const SHOULDER_TOP = 2.55;
const GOLD = 'vec3(0.86, 0.64, 0.2)';
const TEKHELET = 'vec3(0.13, 0.3, 0.62)';
/**
 * The golden garments painted onto his body, so they move with him when he walks and bows: the me'il
 * of tekhelet to the feet, without sleeves (the white sleeves of the ketonet show), the ephod behind him
 * and round his sides down to the heels, its checkered weave of gold, tekhelet, argaman and shani with
 * linen (Shemot 28:6; Rambam Klei HaMikdash 9:9-10), the cheshev tied in front with its ends hanging,
 * and the two shoulder straps, up his back, over the shoulders and down to the choshen.
 * Each vertex keeps where it sits on him standing (aRest: forward, up, left; amot above his feet).
 */
function paintGoldGarments(p: Person, mesh: SkinnedMesh, x: number, y: number, z: number, K: number): void {
  const geo = mesh.geometry;
  if (!geo.getAttribute('aRest')) {
    const pos = geo.attributes.position;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    const arms = new Set(['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'].map((n) => mesh.skeleton.bones.findIndex((b) => b.name === n)));
    const rest = new Float32Array(pos.count * 3);
    const arm = new Float32Array(pos.count);
    const v = new Vector3();
    const yaw = -p.root.rotation.y;
    for (let i = 0; i < pos.count; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      v.set(v.x - x, v.y - y, v.z - z).applyAxisAngle(new Vector3(0, 1, 0), yaw);
      rest[i * 3] = v.x;
      rest[i * 3 + 1] = v.y;
      rest[i * 3 + 2] = -v.z; // to his left
      let a = 0;
      for (let k = 0; k < 4; k++) if (arms.has(si.getComponent(i, k))) a += sw.getComponent(i, k);
      arm[i] = a;
    }
    geo.setAttribute('aRest', new BufferAttribute(rest, 3));
    geo.setAttribute('aArm', new BufferAttribute(arm, 1));
  }
  const mat = (mesh.material as MeshStandardMaterial).clone();
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest;\nattribute float aArm;\nvarying vec3 vRest;\nvarying float vArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest;\nvArm = aArm;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vArm;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb;
        float f = vRest.x + 0.05, h = vRest.y / ${K.toFixed(4)}, l = vRest.z;
        // the me'il: below the neck, above the feet, not the sleeves
        float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
        // the skin and the beard stay (orange-brown, or dark and not purple); the robe's trim is dyed too
        float skin = step(c.b, c.g) * step(c.g, c.r) * step(0.08, c.r - c.b) * step(0.35, (mx - mn) / max(mx, 1e-3));
        float hair = step(mx, 0.25) * step(c.b, c.g);
        float beard = step(0.0, f) * step(abs(l), 0.15) * step(2.25, h); // his white beard, down over his chest
        float linen = 1.0 - max(max(skin, hair), beard);
        // up to the neck: there only the cloth (not the beard or the skin)
        float meil = step(0.2, h) * (1.0 - step(2.66, h)) * (h < 2.38 ? 1.0 : linen) * (1.0 - smoothstep(0.55, 0.8, vArm));
        if (meil > 0.5) {
          float lum = dot(c, vec3(0.3, 0.55, 0.15));
          float shade = clamp(0.35 + lum * 0.8, 0.55, 1.08);
          vec3 col = ${TEKHELET};
          float th = atan(l, f); // 0 straight ahead
          float al = abs(l);
          // the ephod: from the cheshev down to the heels, round his back and sides, open in front
          if (h > 0.42 && h < 1.86 && abs(th) > 0.42) {
            float u = th * 0.32, cell = 0.07;
            float ci = floor(u / cell), cj = floor(h / cell);
            float k = mod(ci + cj * 2.0, 4.0);
            vec3 w = k < 1.0 ? ${GOLD} : k < 2.0 ? vec3(0.16, 0.34, 0.68) : k < 3.0 ? vec3(0.78, 0.2, 0.1) : vec3(0.48, 0.14, 0.36);
            vec2 g = abs(fract(vec2(u, h) / cell) - 0.5);
            w = mix(w, ${GOLD}, step(0.42, max(g.x, g.y)));
            // a border of gold and shani round its edges
            float edge = min(abs(abs(th) - 0.42) * 0.32, h - 0.42);
            w = edge < 0.035 ? (edge < 0.012 ? vec3(0.72, 0.16, 0.1) : ${GOLD}) : w;
            col = w;
          }
          // the cheshev, its belt, all round, tied in front, its two ends hanging
          float belt = step(1.84, h) * step(h, 1.98);
          float ends = step(0.0, f) * step(abs(th), 0.5) * step(1.2, h) * step(h, 1.86) * step(abs(l - 0.0), 0.075) * step(0.018, abs(l));
          if (belt + ends > 0.5) {
            float s = fract(h / 0.028 + (ends > 0.5 ? 0.0 : th * 0.5));
            col = s < 0.4 ? ${GOLD} : s < 0.6 ? vec3(0.16, 0.34, 0.68) : s < 0.8 ? vec3(0.78, 0.2, 0.1) : vec3(0.48, 0.14, 0.36);
            if (abs(h - 1.84) < 0.012 || abs(h - 1.98) < 0.012) col = ${GOLD};
          }
          // the shoulder straps: up the back from the cheshev, over the shoulders, down to the choshen
          float strapBack = step(f, 0.0) * step(1.96, h) * step(abs(al - 0.15), 0.045);
          float strapTop = step(2.3, h) * step(abs(al - 0.14), 0.045);
          if (strapBack + strapTop > 0.5) {
            float s = fract((h + al) / 0.03);
            col = s < 0.5 ? ${GOLD} : s < 0.7 ? vec3(0.16, 0.34, 0.68) : s < 0.85 ? vec3(0.78, 0.2, 0.1) : vec3(0.48, 0.14, 0.36);
            if (abs(al - 0.15) > 0.033) col = ${GOLD};
          }
          diffuseColor.rgb = col * shade;
        }
      }`,
    );
  };
  mat.customProgramCacheKey = () => `kg-gold-garments-${K.toFixed(4)}`;
  mesh.material = mat;
}
