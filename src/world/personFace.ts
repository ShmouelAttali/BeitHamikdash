import { BufferAttribute, type BufferGeometry, Color, DataTexture, FloatType, Matrix3, Matrix4, type MeshStandardMaterial, RGBAFormat, type SkinnedMesh, Vector3 } from 'three';
import type { ModelName } from './models';
import { LIPS } from './personMouth';

/**
 * Everyone a face of his own, though many are made from one model: the colour of the hair and beard, the nose,
 * the eyes and brows, how broad the face is and how full the beard. All of it small: a man of the same family,
 * never a mask. The Kohen Gadol keeps the model's own face (KEEPS), so he is always known.
 *
 * One who moves has it in his own material (giveFace); a crowd, drawn all at once, reads each one's face from a
 * table (giveFaces). The same seed is the same face in both.
 */

/** The seed whose face is left as the model has it: the Kohen Gadol's (scenario/kohen-gadol.ts). */
export const KEEPS = 778;

/** Where things are on each model's face, in amot from the middle of the lips (up, or to each side). */
interface Marks {
  eyes: number;
  apart: number;
  noseTip: number;
  /** Above this at the front only the mitznefet (or a head cloth) is: it is never tinted. */
  hairTo: number;
  /** How the hair is told from the rest: grey or white (little colour in it), dark, or marked in the picture (no alpha). */
  hair: 'pale' | 'dark' | 'marked';
  /** The colours it can have. */
  tints: number[][];
  /** A head cloth as white as the beard hangs beside the face: the hair is only this far to each side, and up to `beardTo`. */
  within?: number;
  beardTo?: number;
  /** How much shorter (-) to longer his beard can be, as a part of it; none: no beard to make fuller or longer. */
  beard?: [number, number];
  /** How far below the lips the beard ends (its lower part goes with the neck, not with the head). */
  end?: number;
  /** The middle of each iris (across: his one side, the other; up) and how big it is. */
  iris: [number, number, number, number];
  /** How far his skin can be from the model's own: darker (-) to lighter. */
  skin: [number, number];
}
/** GLSL: how much this place (across, up, out) is the beard before the chest, and not the shirt behind it. */
const beardAt = (at: Marks) =>
  at.end
    ? `float beardAt(vec3 p) {
        float behind = -0.13 + 0.55 * max(0.0, -p.y - 0.2);
        return smoothstep(${(-at.end - 0.015).toFixed(4)}, ${(-at.end + 0.005).toFixed(4)}, p.y) * (1.0 - smoothstep(-0.02, 0.03, p.y)) * smoothstep(behind, behind + 0.05, p.z) * (1.0 - smoothstep(0.17, 0.21, abs(p.x)));
      }`
    : 'float beardAt(vec3 p) { return 0.0; }';

/** White hair is multiplied by one of these (one after another by the seed, so people made in a row differ). */
const WHITE_HAIR = [[0.9, 0.9, 0.92], [0.42, 0.39, 0.37], [0.6, 0.6, 0.62], [0.27, 0.23, 0.2], [0.98, 0.9, 0.76], [0.4, 0.29, 0.21], [0.7, 0.62, 0.52], [0.46, 0.25, 0.14]];
/** The same for the young, who have no grey in it. */
const YOUNG_HAIR = [[0, 0, 0], [0.035, 0.017, 0.007], [0.012, 0.006, 0.003], [0.024, 0.013, 0.007], [0.05, 0.02, 0.006], [0.007, 0.006, 0.006], [0.08, 0.037, 0.015], [0.075, 0.024, 0.008]];
/** An old man's stays light. */
const OLD_HAIR = [[1, 1, 1], [0.72, 0.72, 0.74], [0.95, 0.88, 0.76], [0.52, 0.5, 0.49], [0.85, 0.85, 0.87], [0.64, 0.58, 0.52], [0.9, 0.82, 0.68], [0.6, 0.6, 0.62]];
/** The same for grey hair: darker, lighter, or browner than the model's. */
const GREY_HAIR = [[1, 1, 1], [0.4, 0.33, 0.28], [1.7, 1.68, 1.62], [0.62, 0.45, 0.33], [0.3, 0.29, 0.29], [1.25, 1.1, 0.95], [0.7, 0.36, 0.2], [1, 0.76, 0.52]];
/** To dark hair one of these is added. */
const DARK_HAIR = [[0, 0, 0], [0.035, 0.017, 0.007], [0.012, 0.006, 0.003], [0.055, 0.05, 0.046], [0.05, 0.02, 0.006], [0.025, 0.022, 0.02], [0.08, 0.037, 0.015], [0.075, 0.024, 0.008]];
/** The eyes: mostly brown, darker and lighter, and a few hazel, green or grey. */
const IRIS = [[0.03, 0.014, 0.008], [0.06, 0.026, 0.01], [0.09, 0.04, 0.015], [0.045, 0.02, 0.009], [0.06, 0.026, 0.01], [0.13, 0.06, 0.018], [0.03, 0.014, 0.008], [0.09, 0.055, 0.02], [0.09, 0.04, 0.015], [0.055, 0.062, 0.03], [0.11, 0.065, 0.024], [0.055, 0.064, 0.066]];

const MARKS: Partial<Record<ModelName, Marks>> = {
  'kohen-elder': { eyes: 0.17, apart: 0.077, noseTip: 0.062, hairTo: 0.21, hair: 'pale', tints: WHITE_HAIR, beard: [-0.35, 0.04], end: 0.37, iris: [-0.0665, 0.07, 0.162, 0.0115], skin: [-0.38, 0.38] },
  'kohen-mid': { eyes: 0.173, apart: 0.07, noseTip: 0.066, hairTo: 0.21, hair: 'pale', tints: GREY_HAIR, beard: [-0.36, 0.1], end: 0.2, iris: [-0.0673, 0.066, 0.156, 0.011], skin: [-0.38, 0.38] },
  'kohen-young': { eyes: 0.154, apart: 0.07, noseTip: 0.064, hairTo: 0.18, hair: 'dark', tints: DARK_HAIR, beard: [-0.2, 0.22], end: 0.16, iris: [-0.069, 0.0673, 0.151, 0.0125], skin: [-0.38, 0.38] },
  'yisrael-man': { eyes: 0.163, apart: 0.075, noseTip: 0.062, hairTo: 0.25, hair: 'pale', tints: WHITE_HAIR, within: 0.165, beardTo: 0.07, beard: [-0.2, 0.2], end: 0.18, iris: [-0.073, 0.0723, 0.157, 0.011], skin: [-0.6, 0.05] },
  // (these two go bareheaded, and the woman's veil is white, which is not dark)
  'yisrael-young': { eyes: 0.13, apart: 0.063, noseTip: 0.06, hairTo: 0.6, hair: 'dark', tints: YOUNG_HAIR, beard: [-0.12, 0.2], end: 0.14, iris: [-0.0603, 0.062, 0.1315, 0.012], skin: [-0.38, 0.38] },
  'yisrael-boy': { eyes: 0.134, apart: 0.06, noseTip: 0.058, hairTo: 0.6, hair: 'dark', tints: YOUNG_HAIR, iris: [-0.059, 0.059, 0.1335, 0.011], skin: [-0.38, 0.38] },
  'yisrael-woman': { eyes: 0.134, apart: 0.064, noseTip: 0.055, hairTo: 0.6, hair: 'dark', tints: YOUNG_HAIR, iris: [-0.064, 0.064, 0.134, 0.0105], skin: [-0.55, 0.05] },
  'yisrael-old': { eyes: 0.152, apart: 0.073, noseTip: 0.066, hairTo: 0.26, hair: 'marked', tints: OLD_HAIR, beard: [-0.35, 0.06], end: 0.33, iris: [-0.071, 0.072, 0.1525, 0.013], skin: [-0.15, 0.5] },
};

const fullOf = (name: ModelName) => name.replace(/-lod$/, '') as ModelName;

/** From a body's geometry to the figure as it stands (facing +X, feet on y = 0), for what goes with the head as it is turned now. */
export function headToFigure(body: SkinnedMesh, root: { matrixWorld: Matrix4 }): Matrix4 | null {
  const sk = body.skeleton;
  const head = sk.bones.findIndex((b) => b.name === 'Head');
  if (head < 0) return null;
  return new Matrix4().copy(root.matrixWorld).invert().multiply(sk.bones[head].matrixWorld).multiply(sk.boneInverses[head]).multiply(body.bindMatrix);
}

/**
 * Its place on the face for each vertex (across, up, and out from the lips) and how much it goes with the head, as the
 * geometry's `aFace` (shared by all who wear it). `toFigure`: headToFigure of the body at rest.
 */
export function measureFace(body: SkinnedMesh, toFigure: Matrix4, name: ModelName): boolean {
  const lips = LIPS[fullOf(name)];
  if (!lips || !MARKS[fullOf(name)]) return false;
  const g = body.geometry;
  if (g.attributes.aFace) return true;
  const head = body.skeleton.bones.findIndex((b) => b.name === 'Head');
  const { position, skinIndex, skinWeight } = g.attributes;
  const a = new Float32Array(position.count * 4);
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(toFigure);
    let w = 0;
    for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === head) w += skinWeight.getComponent(i, k);
    a.set([p.z - lips.z, p.y - lips.y, p.x, w], i * 4);
  }
  // how far out the lips are (a light copy may have no vertex right at them)
  let front = -Infinity;
  for (let near = 0.03; front === -Infinity && near < 0.3; near *= 1.5) {
    for (let i = 0; i < position.count; i++) if (Math.abs(a[i * 4]) < near && Math.abs(a[i * 4 + 1]) < near) front = Math.max(front, a[i * 4 + 2]);
  }
  for (let i = 0; i < position.count; i++) a[i * 4 + 2] -= front;
  g.setAttribute('aFace', new BufferAttribute(a, 4));
  return true;
}

/** -1..1 for the man with this seed, another for each feature `n`. */
const own = (seed: number, n: number): number => {
  const h = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
  return (h - Math.floor(h)) * 2 - 1;
};

/** His skin, as a part of the model's own colour: darker is redder and browner, and some are more olive. */
function skinPart(at: Marks, seed: number): number[] {
  const [dark, light] = at.skin;
  const k = dark + ((light - dark) * (own(seed, 10) + 1)) / 2;
  const olive = own(seed, 11);
  return [Math.exp(k - olive * 0.03), Math.exp(k * 1.18 + olive * 0.03), Math.exp(k * 1.32 - olive * 0.08)];
}
/** The same for what is not of the model: the made hands. */
export function skinTint(name: ModelName, seed: number): Color {
  const at = MARKS[fullOf(name)];
  return seed === KEEPS || !at ? new Color(1, 1, 1) : new Color().fromArray(skinPart(at, seed));
}

/** What makes the face of the man with this seed: threes, as the shader takes them (the last, his eyes' colour, only near). */
function features(at: Marks, seed: number): number[][] {
  const [short, long] = at.beard ?? [0, 0];
  return [
    // how far the nose comes out, how wide it is, its bridge
    [own(seed, 1) * 0.018, own(seed, 2) * 0.26, own(seed, 3) * 0.012],
    // the eyes larger or smaller, their outer corners up or down; the brows higher or lower
    [own(seed, 4) * 0.11, own(seed, 5) * 0.008, own(seed, 6) * 0.011],
    // the face broader or narrower, the beard fuller, and longer or shorter
    [own(seed, 7) * 0.08, own(seed, 8) * (at.beard ? 0.13 : 0.04), short + ((long - short) * (own(seed, 9) + 1)) / 2],
    at.tints[Math.abs(seed) % at.tints.length].map((c) => c * (1 + own(seed, 12) * 0.1)),
    skinPart(at, seed),
    IRIS[Math.floor(((own(seed, 13) + 1) / 2) * IRIS.length)],
  ];
}

/** Gives a body's own material (dressMaterial) the face of the man with this seed. `root` as in giveMouth. */
export function giveFace(mat: MeshStandardMaterial, body: SkinnedMesh, root: { matrixWorld: Matrix4 }, name: ModelName, seed: number): void {
  const at = MARKS[fullOf(name)];
  if (seed === KEEPS || !at || !mat.map) return;
  const toFigure = headToFigure(body, root);
  if (!toFigure || !measureFace(body, toFigure, name)) return;
  // from (across, up, out) in amot to the geometry's own space
  const e = toFigure.invert().elements;
  const axes = new Matrix3().set(e[8], e[4], e[0], e[9], e[5], e[1], e[10], e[6], e[2]);
  const his = features(at, seed).map((v) => ({ value: new Vector3().fromArray(v) }));
  const [nose, eyes, shape, hair, skin, iris] = his;
  mat.userData.face = his;
  faceShader(mat, name, at, { uFaceAxes: { value: axes }, uNose: nose, uEyes: eyes, uShape: shape, uHair: hair, uSkin: skin, uIris: iris }, false);
}

/** Another man's face, on a material that giveFace has given one. */
export function changeFace(mat: MeshStandardMaterial, name: ModelName, seed: number): void {
  const at = MARKS[fullOf(name)];
  const his = mat.userData.face as { value: Vector3 }[] | undefined;
  if (at && his) features(at, seed).forEach((v, i) => his[i].value.fromArray(v));
}

/** How many faces a crowd has to choose from. */
export const FACES = 256;
const tables = new Map<ModelName, DataTexture>();
/** The faces of seeds 0..FACES-1, a row for each. */
function table(name: ModelName, at: Marks): DataTexture {
  let t = tables.get(name);
  if (!t) {
    const data = new Float32Array(FACES * 5 * 4);
    for (let i = 0; i < FACES; i++) features(at, i).slice(0, 5).forEach((v, k) => data.set(v, (i * 5 + k) * 4));
    t = new DataTexture(data, 5, FACES, RGBAFormat, FloatType);
    t.needsUpdate = true;
    tables.set(name, t);
  }
  return t;
}

/**
 * The same for a crowd's material: each one's seed is in the instanced attribute `aWho`. `geo` has the `aFace` of
 * its model. `axes`: which way the head is turned in a pose that doesn't move (its out and its up); null: the
 * motion's own shader says, as `headOut` and `headUp` (vatShader).
 */
export function giveFaces(mat: MeshStandardMaterial, geo: BufferGeometry, name: ModelName, axes: ArrayLike<number> | null): void {
  const full = fullOf(name);
  const at = MARKS[full];
  if (!at || !mat.map || !geo.attributes.aFace) return;
  const uniforms: Uniforms = { uFaces: { value: table(full, at) } };
  if (axes) {
    const out = new Vector3().fromArray(axes, 0);
    const up = new Vector3().fromArray(axes, 3);
    uniforms.uFaceAxes = { value: new Matrix3().setFromMatrix4(new Matrix4().makeBasis(new Vector3().crossVectors(out, up), up, out)) };
  }
  faceShader(mat, name, at, uniforms, true);
}

/**
 * GLSL: how much a colour is skin, for the hands, the feet and the neck: brown, greener than it is blue, as linen is
 * too little and the red and purple of an avnet are not.
 */
const BODY_SKIN = `float skinLike(vec3 c) {
        vec3 s = pow(max(c, 0.0), vec3(1.0 / 2.2));
        float m = max(s.r, 1e-3);
        return smoothstep(0.02, 0.07, (s.g - s.b) / m) * smoothstep(0.18, 0.28, (s.r - s.b) / m) * smoothstep(0.05, 0.12, (s.r - s.g) / m);
      }`;

type Uniforms = Record<string, { value: unknown }>;
function faceShader(mat: MeshStandardMaterial, name: ModelName, at: Marks, uniforms: Uniforms, crowd: boolean): void {
  const full = fullOf(name);
  const axes = 'uFaceAxes' in uniforms;
  const near = !crowd && name === full; // (on the light copies the eyes are not quite in their place)
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const f = (n: number) => n.toFixed(4);
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aFace; varying vec4 vFace;
        ${beardAt(at)}
        ${axes ? 'uniform mat3 uFaceAxes;' : ''}
        ${crowd ? 'attribute float aWho; uniform sampler2D uFaces; varying vec3 vHair; varying vec3 vSkin;' : 'uniform vec3 uNose; uniform vec3 uEyes; uniform vec3 uShape;'}`,
      )
      .replace(
        '#include <morphtarget_vertex>', // (a crowd's begin_vertex is taken by its motion)
        `#include <morphtarget_vertex>
        vFace = aFace;
        ${
          crowd
            ? `int who = int(aWho + 0.5);
        vHair = texelFetch(uFaces, ivec2(3, who), 0).xyz;
        vSkin = texelFetch(uFaces, ivec2(4, who), 0).xyz;`
            : ''
        }
        float goes = max(smoothstep(0.35, 0.9, aFace.w), beardAt(aFace.xyz));
        if (goes > 0.0) {
          ${crowd ? 'vec3 uNose = texelFetch(uFaces, ivec2(0, who), 0).xyz, uEyes = texelFetch(uFaces, ivec2(1, who), 0).xyz, uShape = texelFetch(uFaces, ivec2(2, who), 0).xyz;' : ''}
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
          transformed += ${axes ? 'uFaceAxes' : 'mat3(cross(headOut, headUp), headUp, headOut)'} * d * goes;
        }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vFace; ${beardAt(at)} ${crowd ? 'varying vec3 vHair; varying vec3 vSkin;' : 'uniform vec3 uHair; uniform vec3 uSkin; uniform vec3 uIris;'}
${BODY_SKIN}`)
      // (as it is in the picture, before the clothes are dyed: a white beard is not a garment)
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec4 bare = diffuseColor;')
      .replace(
        '#include <color_fragment>',
        `{
          vec3 c = bare.rgb;
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          // behind the ears the mitznefet comes lower
          float top = ${f(at.hairTo)} - ${at.hairTo < 0.5 ? '0.12' : '0.0'} * smoothstep(-0.2, -0.3, vFace.z);
          float head = smoothstep(0.15, 0.4, vFace.w) * (1.0 - smoothstep(top - 0.02, top + 0.02, vFace.y));
          head = max(head, beardAt(vFace.xyz));
          // not the whites and the pupils of the eyes
          vec2 e = vec2(abs(vFace.x) - ${f(at.apart)}, vFace.y - ${f(at.eyes)});
          float eye = (1.0 - smoothstep(0.8, 1.2, length(e / vec2(0.042, 0.022)))) * smoothstep(-0.13, -0.05, vFace.z);
          float hair = head * (1.0 - eye) * ${
            { pale: '(1.0 - smoothstep(0.3, 0.5, sat))', dark: '(1.0 - smoothstep(0.05, 0.11, mx))', marked: '(1.0 - step(0.5, bare.a))' }[at.hair]
          };
          ${at.within ? `hair *= (1.0 - smoothstep(${f(at.within - 0.01)}, ${f(at.within + 0.005)}, abs(vFace.x))) * (1.0 - smoothstep(${f(at.beardTo! - 0.015)}, ${f(at.beardTo! + 0.015)}, vFace.y)) * smoothstep(-0.26, -0.22, vFace.z);` : ''}
          vec3 his = ${crowd ? 'vHair' : 'uHair'};
          diffuseColor.rgb = mix(diffuseColor.rgb, ${at.hair === 'dark' ? 'c + his' : 'c * his'}, hair);
          // the skin: on the head what is neither hair nor cloth, and elsewhere what has its colour (and was not dyed)
          float skin = head * (1.0 - hair) * (1.0 - eye) * smoothstep(0.12, 0.25, sat);
          skin = max(skin, (1.0 - smoothstep(0.15, 0.4, vFace.w)) * (1.0 - beardAt(vFace.xyz)) * min(skinLike(c), skinLike(diffuseColor.rgb)));
          diffuseColor.rgb *= mix(vec3(1.0), ${crowd ? 'vSkin' : 'uSkin'}, skin);
          ${
            near
              ? `// the iris round the pupil, lighter at its lower edge; the light in the eye stays
          float r = length(vec2(vFace.x - (vFace.x < 0.0 ? ${f(at.iris[0])} : ${f(at.iris[1])}), vFace.y - ${f(at.iris[2])})) / ${f(at.iris[3])};
          float ring = (1.0 - smoothstep(0.9, 1.08, r)) * smoothstep(0.34, 0.52, r) * (1.0 - smoothstep(0.2, 0.4, mx)) * smoothstep(-0.13, -0.05, vFace.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, uIris * (1.0 - 0.5 * smoothstep(0.75, 1.0, r)) * (1.0 - 0.5 * clamp((vFace.y - ${f(at.iris[2])}) / ${f(at.iris[3])}, -0.4, 1.0)), ring * 0.9);`
              : ''
          }
        }
        #include <color_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `${key}-face-${full}-${crowd}-${axes}-${near}`;
}
