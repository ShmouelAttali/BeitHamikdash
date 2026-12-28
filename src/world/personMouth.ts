import { BufferAttribute, Matrix4, Ray, type SkinnedMesh, Vector3, type MeshStandardMaterial } from 'three';
import type { ModelName } from './models';

/**
 * Mouths that open when a person near you speaks.
 *
 * The generated people are one closed skin: no jaw bone, no lips and nothing inside the mouth. So
 * the mouth is made in the material of the full models (the ones you see up close): the jaw's
 * vertices, the beard with them, go down a little, and from the line between the lips down a narrow
 * opening is dark (the skin there stretches as the jaw drops, so it opens wider than it is drawn). `open` is 0 when he is silent,
 * and then the face is exactly the model's own.
 */

/** Where the lips meet, in amot on the model as it stands at rest (facing +X, feet on y = 0). */
interface Lips {
  y: number;
  /** The middle of the mouth, to his left (+) or right (it faces +X, so +Z is his right: measured as -z). */
  z: number;
  /** Half its width. */
  half: number;
  /** How much lower the corners are than the middle. */
  sag: number;
  /** From the lips down to the end of the chin (what is below it, a long beard, follows less and less). */
  chin: number;
}
// measured from the faces seen straight on
export const LIPS: Partial<Record<ModelName, Lips>> = {
  kohen: { y: 3.14, z: 0, half: 0.07, sag: 0.016, chin: 0.2 },
  'kohen-elder': { y: 3.142, z: 0, half: 0.07, sag: 0.016, chin: 0.2 },
  'kohen-mid': { y: 3.273, z: 0, half: 0.068, sag: 0.016, chin: 0.18 },
  'kohen-young': { y: 3.212, z: 0, half: 0.05, sag: 0, chin: 0.12 },
  'yisrael-man': { y: 3.179, z: 0, half: 0.062, sag: 0.002, chin: 0.16 },
  'yisrael-young': { y: 3.194, z: 0, half: 0.05, sag: 0.002, chin: 0.12 },
  'yisrael-old': { y: 3.092, z: -0.032, half: 0.042, sag: 0.002, chin: 0.2 },
  'yisrael-boy': { y: 2.68, z: 0, half: 0.045, sag: 0, chin: 0.09 },
  'yisrael-woman': { y: 3.006, z: 0.019, half: 0.044, sag: 0, chin: 0.09 },
};

/** How far the jaw drops and how high the opening is at its widest (amot; 0.02 is about 1 cm). */
const DROP = 0.024;
const GAP = 0.013;

const step = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * Each vertex's place by the mouth (across from its middle, up from the line of the lips) and how
 * much it goes with the jaw. Measured once per model; the geometry is shared by all who wear it.
 * Returns "down" (one amah) in the geometry's own space.
 */
function measure(body: SkinnedMesh, root: { matrixWorld: Matrix4 }, lips: Lips): Vector3 | null {
  const sk = body.skeleton;
  const head = sk.bones.findIndex((b) => b.name === 'Head');
  if (head < 0) return null;
  // from the geometry to the standing figure, for what follows the head
  const toFigure = new Matrix4().copy(root.matrixWorld).invert().multiply(sk.bones[head].matrixWorld).multiply(sk.boneInverses[head]).multiply(body.bindMatrix);
  const g = body.geometry;
  if (!g.attributes.aMouth) {
    const pos = g.attributes.position;
    const at: Vector3[] = [];
    let front = -Infinity; // the lips' own depth
    for (let i = 0; i < pos.count; i++) {
      const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(toFigure);
      p.z -= lips.z;
      p.y -= lips.y - lips.sag * Math.min(4, (p.z / lips.half) ** 2);
      at.push(p);
      if (Math.abs(p.y) < 0.03 && Math.abs(p.z) < 0.03) front = Math.max(front, p.x);
    }
    const a = new Float32Array(pos.count * 4);
    at.forEach((p, i) => {
      const jaw = step(0, -0.02, p.y) * (1 - step(-lips.chin, -lips.chin - 0.16, p.y)) * (1 - step(0.09, 0.2, Math.abs(p.z))) * step(front - 0.24, front - 0.08, p.x);
      // (only the front of the face is a mouth, not the back of the head at the same height)
      a.set([p.z, p.y, jaw, p.x > front - 0.12 ? 1 : 0], i * 4);
    });
    g.setAttribute('aMouth', new BufferAttribute(a, 4));
  }
  const inv = toFigure.invert();
  return new Vector3(0, -1, 0).applyMatrix4(inv).sub(new Vector3().applyMatrix4(inv));
}

const lipsIn = new Map<ModelName, Vector3 | null>();
/**
 * Where the lips meet, in the head bone's own space, so that something at the mouth (a trumpet) goes
 * with the head. For the light copies too. `root` as in giveMouth. Null if this model has none measured.
 */
export function lipsOnHead(body: SkinnedMesh, root: { matrixWorld: Matrix4 }, name: ModelName): Vector3 | null {
  if (lipsIn.has(name)) return lipsIn.get(name)!;
  const lips = LIPS[name.replace(/-lod$/, '') as ModelName];
  const sk = body.skeleton;
  const head = sk.bones.findIndex((b) => b.name === 'Head');
  let out: Vector3 | null = null;
  if (lips && head >= 0) {
    // straight at the mouth from before him: the first skin it meets
    const toFigure = new Matrix4().copy(root.matrixWorld).invert().multiply(sk.bones[head].matrixWorld);
    const toHead = new Matrix4().multiplyMatrices(sk.boneInverses[head], body.bindMatrix);
    const pos = body.geometry.attributes.position;
    const at = Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i).applyMatrix4(toHead).applyMatrix4(toFigure));
    const ray = new Ray(new Vector3(5, lips.y, lips.z), new Vector3(-1, 0, 0));
    const index = body.geometry.index;
    const hit = new Vector3();
    const n = index ? index.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at[index ? index.getX(i + k) : i + k]);
      if (ray.intersectTriangle(a, b, c, false, hit) && (!out || hit.x > out.x)) out = hit.clone();
    }
    out?.applyMatrix4(toFigure.invert());
  }
  lipsIn.set(name, out);
  return out;
}

/** The mouth of one body: set `open` (0..1) each frame. */
export interface Mouth {
  open: { value: number };
}

/**
 * Give a body's material (his own, see dressMaterial) a mouth. `root` is the model as it stands at
 * rest, before any motion or size of his own. Null if this model has none measured.
 */
export function giveMouth(mat: MeshStandardMaterial, body: SkinnedMesh, root: { matrixWorld: Matrix4 }, name: ModelName): Mouth | null {
  const lips = LIPS[name];
  const down = lips && mat.map ? measure(body, root, lips) : null;
  if (!lips || !down) return null;
  const open = { value: 0 };
  const dress = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    dress.call(mat, s, r);
    s.uniforms.uMouthOpen = open;
    s.uniforms.uMouthHalf = { value: lips.half };
    s.uniforms.uJawDown = { value: down.clone().multiplyScalar(DROP) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMouth; varying vec3 vMouth; uniform float uMouthOpen; uniform vec3 uJawDown;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMouth = aMouth.xyw; transformed += uJawDown * (uMouthOpen * aMouth.z);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMouth; uniform float uMouthOpen; uniform float uMouthHalf;')
      .replace(
        '#include <map_fragment>',
        `// how far the lips are apart here, widest in the middle
        float mouthU = vMouth.x / uMouthHalf;
        float mouthGap = uMouthOpen * ${GAP} * max(0.0, 1.0 - mouthU * mouthU) * step(0.99, vMouth.z);
        #include <map_fragment>`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (mouthGap > 0.0) {
          float inside = smoothstep(-mouthGap - 0.002, -mouthGap + 0.002, vMouth.y) * (1.0 - smoothstep(-0.002, 0.002, vMouth.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.006, 0.005), inside * smoothstep(0.0, 0.005, mouthGap));
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${key}-mouth`;
  return { open };
}
