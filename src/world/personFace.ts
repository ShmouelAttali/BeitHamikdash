import { BufferAttribute, Matrix3, Matrix4, type MeshStandardMaterial, type SkinnedMesh, Vector3 } from 'three';
import type { ModelName } from './models';
import { LIPS } from './personMouth';

/**
 * Each Kohen near you a face of his own, though many are made from one model: the colour of the hair and
 * beard, the nose, the eyes and brows, how broad the face is and how full the beard. All of it small: a man
 * of the same family, never a mask. The Kohen Gadol keeps the model's own face (KEEPS), so he is always known.
 */

/** The seed whose face is left as the model has it: the Kohen Gadol's (scenario/kohen-gadol.ts). */
export const KEEPS = 778;

/** Where things are on each model's face, in amot from the middle of the lips (up, or to each side). */
interface Marks {
  eyes: number;
  apart: number;
  noseTip: number;
  /** Above this at the front only the mitznefet is: it is never tinted. */
  hairTo: number;
}
const MARKS: Partial<Record<ModelName, Marks>> = {
  'kohen-elder': { eyes: 0.17, apart: 0.077, noseTip: 0.062, hairTo: 0.21 },
  'kohen-mid': { eyes: 0.173, apart: 0.07, noseTip: 0.066, hairTo: 0.21 },
  'kohen-young': { eyes: 0.154, apart: 0.07, noseTip: 0.064, hairTo: 0.18 },
};

/** White hair is multiplied by one of these (one after another by the seed, so people made in a row differ). */
const WHITE_HAIR = [[0.9, 0.9, 0.92], [0.42, 0.39, 0.37], [0.6, 0.6, 0.62], [0.27, 0.23, 0.2], [0.98, 0.9, 0.76], [0.4, 0.29, 0.21]];
/** The same for grey hair: darker, lighter, or browner than the model's. */
const GREY_HAIR = [[1, 1, 1], [0.4, 0.33, 0.28], [1.7, 1.68, 1.62], [0.62, 0.45, 0.33], [0.3, 0.29, 0.29], [1.25, 1.1, 0.95]];
/** To dark hair one of these is added. */
const DARK_HAIR = [[0, 0, 0], [0.035, 0.017, 0.007], [0.012, 0.006, 0.003], [0.055, 0.05, 0.046], [0.05, 0.02, 0.006], [0.025, 0.022, 0.02]];

/** Its place on the face for each vertex (across, up, and out from the lips) and how much it goes with the head. */
function measure(body: SkinnedMesh, root: { matrixWorld: Matrix4 }, y: number, z: number): Matrix3 | null {
  const sk = body.skeleton;
  const head = sk.bones.findIndex((b) => b.name === 'Head');
  if (head < 0) return null;
  const toFigure = new Matrix4().copy(root.matrixWorld).invert().multiply(sk.bones[head].matrixWorld).multiply(sk.boneInverses[head]).multiply(body.bindMatrix);
  const g = body.geometry;
  if (!g.attributes.aFace) {
    const { position, skinIndex, skinWeight } = g.attributes;
    const a = new Float32Array(position.count * 4);
    const p = new Vector3();
    let front = -Infinity;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(toFigure);
      let w = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === head) w += skinWeight.getComponent(i, k);
      a.set([p.z - z, p.y - y, p.x, w], i * 4);
      if (Math.abs(p.y - y) < 0.03 && Math.abs(p.z - z) < 0.03) front = Math.max(front, p.x);
    }
    for (let i = 0; i < position.count; i++) a[i * 4 + 2] -= front;
    g.setAttribute('aFace', new BufferAttribute(a, 4));
  }
  // from (across, up, out) in amot to the geometry's own space
  const e = toFigure.invert().elements;
  return new Matrix3().set(e[8], e[4], e[0], e[9], e[5], e[1], e[10], e[6], e[2]);
}

/** Gives a body's own material (dressMaterial) the face of the man with this seed. `root` as in giveMouth. */
export function giveFace(mat: MeshStandardMaterial, body: SkinnedMesh, root: { matrixWorld: Matrix4 }, name: ModelName, seed: number): void {
  const full = name.replace(/-lod$/, '') as ModelName;
  const at = MARKS[full];
  const lips = LIPS[full];
  if (seed === KEEPS || !at || !lips || !mat.map) return;
  const axes = measure(body, root, lips.y, lips.z);
  if (!axes) return;
  // -1..1, another for each feature
  const own = (n: number): number => {
    const h = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
    return (h - Math.floor(h)) * 2 - 1;
  };
  const kind = ((seed % 6) + 6) % 6;
  const tints = { 'kohen-elder': WHITE_HAIR, 'kohen-mid': GREY_HAIR }[full as string];
  const uniforms = {
    uFaceAxes: { value: axes },
    // how far the nose comes out, how wide it is, its bridge; how broad the face is
    uNose: { value: new Vector3(own(1) * 0.018, own(2) * 0.26, own(3) * 0.012) },
    // the eyes larger or smaller, their outer corners up or down; the brows higher or lower
    uEyes: { value: new Vector3(own(4) * 0.11, own(5) * 0.008, own(6) * 0.011) },
    // the face broader or narrower, the beard fuller, and longer or shorter
    uShape: { value: new Vector3(own(7) * 0.065, own(8) * 0.11, -0.08 + own(9) * 0.14) },
    uHair: { value: new Vector3(...(tints ?? DARK_HAIR)[kind]) },
    uSkin: { value: new Vector3(1 + own(10) * 0.08, 1 + own(10) * 0.1 + own(11) * 0.02, 1 + own(10) * 0.11 + own(11) * 0.03) },
  };
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const f = (n: number) => n.toFixed(4);
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFace; varying vec4 vFace; uniform mat3 uFaceAxes; uniform vec3 uNose; uniform vec3 uEyes; uniform vec3 uShape;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFace = aFace;
        {
          float x = aFace.x, y = aFace.y, side = sign(x);
          vec3 d = vec3(0.0); // across, up, out
          float front = smoothstep(-0.13, -0.05, aFace.z);
          // the nose
          float tip = exp(-pow((y - ${f(at.noseTip)}) / 0.035, 2.0)) * front;
          d.z += uNose.x * tip * exp(-pow(x / 0.035, 2.0));
          d.x += x * uNose.y * tip * exp(-pow(x / 0.055, 4.0));
          d.z += uNose.z * front * exp(-pow((y - ${f((at.noseTip * 0.45 + at.eyes * 0.55))}) / 0.03, 2.0)) * exp(-pow(x / 0.022, 2.0));
          // the eyes, each about its own middle, and the brows over them
          vec2 e = vec2(abs(x) - ${f(at.apart)}, y - ${f(at.eyes)});
          float near = exp(-dot(e, e) / 0.0018) * front;
          d.x += side * e.x * uEyes.x * near;
          d.y += e.y * uEyes.x * near + e.x / 0.04 * uEyes.y * near;
          d.y += uEyes.z * front * exp(-pow((e.y - 0.032) / 0.018, 2.0)) * exp(-pow(e.x / 0.06, 4.0));
          // the breadth of the face (not of the mitznefet), and the beard
          d.x += x * uShape.x * smoothstep(-0.12, 0.0, y) * (1.0 - smoothstep(${f(at.eyes)}, ${f(at.hairTo + 0.03)}, y));
          float beard = smoothstep(-0.02, -0.14, y);
          d.x += x * uShape.y * beard;
          d.y += (y + 0.05) * uShape.z * smoothstep(-0.05, -0.12, y);
          transformed += uFaceAxes * d * smoothstep(0.35, 0.9, aFace.w);
        }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFace; uniform vec3 uHair; uniform vec3 uSkin;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          // behind the ears the mitznefet comes lower
          float top = ${f(at.hairTo)} - 0.12 * smoothstep(-0.2, -0.3, vFace.z);
          float head = smoothstep(0.15, 0.4, vFace.w) * (1.0 - smoothstep(top - 0.02, top + 0.02, vFace.y));
          // not the whites and the pupils of the eyes
          vec2 e = vec2(abs(vFace.x) - ${f(at.apart)}, vFace.y - ${f(at.eyes)});
          float eye = (1.0 - smoothstep(0.8, 1.2, length(e / vec2(0.042, 0.022)))) * smoothstep(-0.13, -0.05, vFace.z);
          ${
            tints
              ? `float hair = (1.0 - smoothstep(0.3, 0.5, sat)) * head * (1.0 - eye);
          c = mix(c, c * uHair, hair);`
              : `float hair = (1.0 - smoothstep(0.05, 0.11, mx)) * head * (1.0 - eye);
          c += uHair * hair;`
          }
          diffuseColor.rgb = c * mix(vec3(1.0), uSkin, head * (1.0 - hair) * (1.0 - eye));
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${key}-face-${full}`;
}
