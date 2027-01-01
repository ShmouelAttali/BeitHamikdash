import {
  AnimationMixer,
  Bone,
  type AnimationAction,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Euler,
  Frustum,
  FloatType,
  MeshDepthMaterial,
  RGBADepthPacking,
  RGBAFormat,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SkinnedMesh,
  Sphere,
  Vector2,
  Vector3,
  type AnimationClip,
  type Camera,
  type Material,
} from 'three';
import { changeFace, FACES, giveFace, giveFaces, headToFigure, measureFace, skinTint } from './personFace';
import { PersonHands } from './personHands';
import { skinned, skinSource, type SkinSource } from './skinning';
import { giveMouth, lipsOnHead, type Mouth } from './personMouth';
import type { HandPose } from '../scenario/hands';
import { BOW_SECONDS, BOW_TURN, prostrationPose } from './prostration';
import { INSTRUMENTS, PLAYING_BONES, PLUCK_SECONDS, playingPose, STRIKE_SECONDS, type Instrument, type Steady } from './playing';
import { gaitClip, gaitOf, GROUND_SPEED, LONG, SHORT, stepFor, type Gait } from './gait';
import { hasModel, model, MODELS, modelClips, peopleClip, walkCycle, type ModelName } from './models';

/**
 * People in the Mikdash, all made from the one generated Kohen (public/models/kohen.glb).
 *
 * - Crowds are baked: the rig is posed once (standing, bowed down, sitting, asleep), the skin is
 *   frozen into a plain mesh, and each crowd is one InstancedMesh per pose (one draw call for a
 *   whole courtyard). Each person gets his own clothes colour, height and turn.
 * - The few who move (a Kohen beside the player at the payis, at the gate) are `Person`s:
 *   a full rigged copy with the walking clip, that can walk to a spot and lift an arm.
 *
 * Clothes: Kohanim wear the white linen garments as the model has them. Everyone else gets the
 * white of the robe recoloured to wool and linen colours of the time, and the coloured avnet
 * (which only Kohanim wear) turned into a plain sash. Skin and hair keep the texture's colours.
 */

export type Dress = 'kohen' | 'levi' | 'yisrael';
/** 'play': each with his own instrument (Place.plays). */
export type Pose = 'stand' | 'walk' | 'bow' | 'sit' | 'sleep' | 'hand' | 'play' | Instrument;

/** Muted dyes: undyed wool, linen, madder, walnut, indigo, olive, grey. */
const CLOTH: Record<Exclude<Dress, 'kohen'>, number[]> = {
  // ASSUMPTION: the Levi'im in plain light garments, all alike, so they read as one choir
  levi: [0xd9cfb8, 0xd4c9ae, 0xdcd2bd],
  yisrael: [0xb9a283, 0x8c6a4c, 0x6d6255, 0x5b6476, 0x7d7656, 0x9b8f7a, 0xc8b99a, 0x7a4f3f, 0x4f5a66, 0xa59a86, 0x8f7f63, 0x6a5040],
};
const SASH = [0x5a4632, 0x3f352b, 0x6b5a45, 0x4a4038, 0x70553a];

// ---------------- who: the generated people ----------------

/**
 * The generated people (models.ts): Kohanim old, middle-aged and young, and a man and a woman
 * of Yisrael. Crowds use each one's light copy (`-lod`). If none loaded, the one old Kohen.
 */
export type Look = 'kohen-elder' | 'kohen-mid' | 'kohen-young' | 'yisrael-man' | 'yisrael-young' | 'yisrael-old' | 'yisrael-boy' | 'yisrael-woman' | 'kohen';
const LOOKS: Record<Dress, Look[]> = {
  kohen: ['kohen-elder', 'kohen-mid', 'kohen-young'],
  // ASSUMPTION: the Levi'im on the Duchan in light garments like the Kohanim's (recoloured, no avnet)
  levi: ['kohen-mid', 'kohen-young', 'kohen-elder'],
  // men of all ages, the boys fewer (listed twice = twice as likely)
  yisrael: ['yisrael-man', 'yisrael-young', 'yisrael-old', 'yisrael-man', 'yisrael-young', 'yisrael-old', 'yisrael-boy'],
};
/** The looks a dress can have, among the models that loaded. */
export function looksFor(dress: Dress | 'woman'): Look[] {
  const want: Look[] = dress === 'woman' ? ['yisrael-woman'] : LOOKS[dress];
  const ok = want.filter((l) => hasModel(`${l}-lod` as ModelName) || hasModel(l as ModelName));
  return ok.length ? ok : ['kohen'];
}
const lodOf = (l: Look): ModelName => (hasModel(`${l}-lod` as ModelName) ? (`${l}-lod` as ModelName) : l === 'kohen' && hasModel('kohen-lod') ? 'kohen-lod' : (l as ModelName));

// ---------------- clothes ----------------

/**
 * The model's own material with the robe recoloured. `instanced`: the colours come from
 * per-instance attributes (aCloth, aSash); otherwise from the given colours.
 */
function dressMaterial(base: MeshStandardMaterial, dress: Dress, instanced: boolean, cloth = 0xffffff, sash = 0xffffff, motion: Motion | null = null, look?: Look): MeshStandardMaterial {
  const m = base.clone();
  // a Kohen's garments stay as they are, but for the lesser ones he takes the ash out in (scenario/ash-kohanim.ts)
  const own = dress === 'kohen' && (!!motion || cloth === 0xffffff);
  if (own && !motion) return m;
  const patchy = look === 'yisrael-man'; // (his beard is darker than any of his linen, and stays as it is)
  const uCloth = { value: new Color(cloth) };
  const whole = !instanced && !!look?.startsWith('kohen'); // a Kohen's body in a plain sash, seen from near
  const uSash = { value: new Color(sash) };
  m.userData.dye = { uCloth, uSash };
  m.onBeforeCompile = (s) => {
    if (own) {
      if (motion) vatShader(s, motion, true);
      return;
    }
    s.uniforms.uCloth = uCloth;
    s.uniforms.uSash = uSash;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCloth; varying vec3 vSash;${whole ? ' varying vec2 vRest;' : ''}
        ${instanced ? 'attribute vec3 aCloth; attribute vec3 aSash;' : 'uniform vec3 uCloth; uniform vec3 uSash;'}`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${instanced ? 'vCloth = aCloth; vSash = aSash;' : `vCloth = uCloth; vSash = uSash;${whole ? ' vRest = vec2(abs(position.x), position.y);' : ''}`}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCloth; varying vec3 vSash;${whole ? ' varying vec2 vRest;' : ''}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float mx = max(c.r, max(c.g, c.b));
          float mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          float lum = dot(c, vec3(0.3, 0.55, 0.15));
          // the white linen: bright and grey
          float white = smoothstep(0.18, 0.32, mn) * (1.0 - ${patchy ? 'mix(smoothstep(0.06, 0.14, sat), smoothstep(0.3, 0.42, sat), smoothstep(0.55, 0.61, lum))' : 'smoothstep(0.1, 0.22, sat)'});
          // the avnet's colours: strongly saturated, or bluer than skin ever is
          float dyed = max(smoothstep(0.62, 0.75, sat) * step(c.g, c.r * 0.2), step(c.r * 1.05, c.b) * smoothstep(0.25, 0.4, sat));
          // a texel with no alpha is never recoloured (an old man's white beard and hair)
          white *= step(0.5, diffuseColor.a);
          diffuseColor.a = 1.0;
          ${patchy ? '// (his linen is painted in patches of warmer and greyer white, which showed as stains on a dyed cloth)\n          lum = mix(lum, 0.68, 0.85 * smoothstep(0.4, 0.55, lum));' : ''}
          vec3 robe = vCloth * clamp(lum * 1.35, 0.0, 1.2);
          diffuseColor.rgb = mix(c, robe, white);
          diffuseColor.rgb = mix(diffuseColor.rgb, vSash * (0.6 + lum), dyed * (1.0 - white));
          ${!whole ? '' : `// the end of the avnet over the Kohen's shoulder: who wears a plain sash has his robe there
          // (beside the neck there is no skin at that height)
          float over = smoothstep(0.42, 0.46, vRest.y) * (1.0 - smoothstep(0.72, 0.76, vRest.y)) * max(dyed, smoothstep(0.1, 0.13, vRest.x) * (1.0 - white));
          diffuseColor.rgb = mix(diffuseColor.rgb, vCloth * 0.93, over);`}
        }`,
      );
    if (motion) vatShader(s, motion, true);
  };
  m.customProgramCacheKey = () => `dress-${own ? 'own' : dress}-${patchy}-${whole}-${instanced}-${motion ? motion.id : 0}${motion?.turns ? '-turns' : ''}`;
  return m;
}

/**
 * Between the shirt and the avnet of `kohen-mid` his model has bare skin, which showed when he moved
 * his arms: it is painted as the linen of his ketonet. (Heights in the model's own units, -1..1.)
 */
function linenWaist(m: MeshStandardMaterial): void {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWaist;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaist = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWaist;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 c = pow(diffuseColor.rgb, vec3(1.0 / 2.2));
        // brown: greener than it is blue, as the red of the avnet never is
        float skin = smoothstep(0.03, 0.12, (c.g - c.b) / max(c.r, 1e-3)) * smoothstep(0.15, 0.3, (c.r - c.b) / max(c.r, 1e-3));
        float waist = smoothstep(0.17, 0.2, vWaist) * (1.0 - smoothstep(0.36, 0.4, vWaist));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.6, 0.55), skin * waist);
      }`,
    );
  };
  m.customProgramCacheKey = () => 'linen-waist';
}

// ---------------- motion (crowds that breathe, talk and fold their arms) ----------------

/**
 * Poses that move, and the people's motions they loop (Quaternius's CC0 Universal Animation
 * Library, see models.ts peopleClip). Each is baked to a vertex animation texture: every frame's
 * skinned positions and normals, one texel per vertex, so a whole crowd still draws as one
 * InstancedMesh and each person picks his own motion and moment in it.
 */
const MOTIONS: Partial<Record<Pose, string[]>> = {
  stand: ['Idle_Loop', 'Idle_Talking_Loop', 'Idle_FoldArms_Loop'],
  sit: ['Sitting_Idle_Loop', 'Sitting_Talking_Loop'],
  walk: ['Walk_Loop', 'Walk_Formal_Loop'],
};
export const VAT_FPS = 12;
const VAT_W = 2048;
interface Motion {
  id: number;
  pos: DataTexture;
  nor: DataTexture;
  /** First frame row and frame count of each clip. */
  clips: { row: number; frames: number; talk: boolean; name?: string }[];
  verts: number;
  /** How far the first frame was lowered to stand on y = 0. */
  drop?: number;
  /** What they did before it, that they come out of and go back to (bowing down). */
  from?: Motion;
  /** Played once (bowing down), from `bowAt`, not looped. */
  once?: boolean;
  /** Playing an instrument: over its first clip (resting) another, at the time x and as much as y (0..1). */
  act?: { row: number; frames: number; at: { value: Vector2 } };
  /** Those who talk together take turns at it (Place.turn), over their quiet standing. */
  turns?: boolean;
}
const vatTime = { value: 0 };
/** How long one takes to begin or end his turn to talk (s). */
const TURN_FADE = 0.6;
/** When the crowds started to bow down (x, game seconds) or to stand up again (y); -1 = not. */
const bowAt = { value: new Vector3(-1, -1, 0) };
/** Crowds getting up from bowing, and when they are up. */
const risers = new Map<{ stoodUp(): void }, number>();

/** The strings: their time, and how much they are played now (0 = the hands rest on them). */
const pluckAt = { value: new Vector2(0, 1) };
/** Ben Arza's cymbals: how far into a stroke he is (0 = ready). */
const strikeAt = { value: new Vector2(0, 0) };
let plucking = true;
/** The Levi'im play their strings, or rest their hands on them in a pause. */
export function pluckStrings(on: boolean): void {
  plucking = on;
}
/** Ben Arza strikes the cymbals: they meet CYMBAL_LEAD (audio/music.ts) seconds from now. */
export function strikeCymbals(): void {
  // (while they still ring: from where they are apart anyway, not from the start)
  strikeAt.value.set(1e-4, 1);
}
/** How much they play now: 0 = resting, 1 = playing (as vatShader mixes the two). */
export const playingNow = (): number => MathUtils.smoothstep(pluckAt.value.y, 0, 1);
/** How far into the stroke he is now. */
export const strikeTime = (): number => strikeAt.value.x;
function tickPlaying(dt: number): void {
  const p = pluckAt.value;
  p.x = (p.x + dt) % (PLUCK_SECONDS * 2);
  p.y = Math.min(1, Math.max(0, p.y + (plucking ? dt : -dt) / 0.5));
  const s = strikeAt.value;
  if (s.x > 0) s.x += dt;
  if (s.x >= STRIKE_SECONDS) s.set(0, 0);
}
/** Advance the crowds' motions (once a frame). */
/** For looking at a moment of the motions in the console: freeze the clock and set it. */
export const motionClock = { time: vatTime, bowAt, pluckAt, strikeAt, frozen: false };
function tickMotion(dt: number): void {
  if (!motionClock.frozen) {
    vatTime.value += dt;
    tickPlaying(dt);
  }
  for (const [c, at] of risers) {
    if (vatTime.value < at) continue;
    risers.delete(c);
    c.stoodUp();
  }
  if (!risers.size && bowAt.value.y >= 0 && vatTime.value > bowAt.value.y + BOW_SECONDS) bowAt.value.set(-1, -1, 0);
}

function vatShader(s: { uniforms: Record<string, { value: unknown }>; vertexShader: string }, m: Motion, normals: boolean): void {
  s.uniforms.uVatPos = { value: m.pos };
  s.uniforms.uVatNor = { value: m.nor };
  s.uniforms.uVatTime = vatTime;
  s.uniforms.uBowAt = bowAt;
  if (m.act) s.uniforms.uAct = m.act.at;
  const from = m.from;
  const head = (as: (texel: number, was: string) => string) => `headOut = ${as(m.verts, 'headOut')}; headUp = ${as(m.verts + 1, 'headUp')};`;
  if (from) {
    s.uniforms.uFromPos = { value: from.pos };
    s.uniforms.uFromNor = { value: from.nor };
  }
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform sampler2D uVatPos; uniform sampler2D uVatNor; uniform float uVatTime; uniform vec3 uBowAt; uniform vec2 uAct;
      attribute float aVid; attribute vec3 aAnim; // first row, frames, phase (s)
      ${m.turns ? 'attribute vec4 aTurn; // talking: first row, frames, how many take turns + where in the round he is, seconds of a round (0: he never talks)' : ''}
      ${from ? 'uniform sampler2D uFromPos; uniform sampler2D uFromNor; attribute vec4 aFrom; // the same of what he did before, and how far he turns (radians)' : ''}
      // whole-number maths: a float mod() can come out as the divisor itself on some phones, which
      // read one frame past the clip (empty) and shrank people into their feet for a moment
      vec3 vatOf(sampler2D t, int frame, int v) {
        int i = frame * ${m.verts + HEAD} + v;
        return texelFetch(t, ivec2(i % ${VAT_W}, i / ${VAT_W}), 0).xyz;
      }
      vec3 vatAt(sampler2D t, int frame) { return vatOf(t, frame, int(aVid + 0.5)); }
      ${normals ? 'vec3 headOut; vec3 headUp; // which way his face looks now, and his crown points (personFace.ts)' : ''}`,
    )
    .replace(
      normals ? '#include <beginnormal_vertex>' : '#include <begin_vertex>',
      `int vatN = max(1, int(aAnim.y + 0.5));
      ${
        m.once
          ? `// once through, each a moment after his neighbour (aAnim.z), and back up the same way
      float vatF = max(0.0, uVatTime - uBowAt.x - aAnim.z) * ${VAT_FPS}.0;
      if (uBowAt.y >= 0.0) vatF = min(vatF, float(vatN - 1) - max(0.0, uVatTime - uBowAt.y - aAnim.z) * ${(VAT_FPS * 1.2).toFixed(1)});
      vatF = clamp(vatF, 0.0, float(vatN - 1));
      float vatK = fract(vatF);
      int vatI = int(floor(vatF));
      int vat0 = int(aAnim.x + 0.5) + vatI;
      int vat1 = int(aAnim.x + 0.5) + min(vatI + 1, vatN - 1);`
          : `float vatF = (uVatTime + aAnim.z) * ${VAT_FPS}.0;
      float vatK = fract(vatF);
      int vatI = int(floor(vatF)) % vatN;
      int vat0 = int(aAnim.x + 0.5) + vatI;
      int vat1 = int(aAnim.x + 0.5) + (vatI + 1) % vatN;`
      }
      vec3 vatP = mix(vatAt(uVatPos, vat0), vatAt(uVatPos, vat1), vatK);
      ${normals ? 'vec3 vatNo = mix(vatAt(uVatNor, vat0), vatAt(uVatNor, vat1), vatK);' : ''}
      ${normals ? head((v) => `mix(vatOf(uVatPos, vat0, ${v}), vatOf(uVatPos, vat1, ${v}), vatK)`) : ''}
      ${
        m.act
          ? `// playing, over the resting pose, each a moment after his neighbour
      float acF = max(0.0, uAct.x + fract(aAnim.z) * ${m.act.at === pluckAt ? '0.22' : '0.0'}) * ${VAT_FPS}.0;
      int acI = int(floor(acF)) % ${m.act.frames};
      int ac0 = ${m.act.row} + acI;
      int ac1 = ${m.act.row} + (acI + 1) % ${m.act.frames};
      float acW = smoothstep(0.0, 1.0, uAct.y);
      vatP = mix(vatP, mix(vatAt(uVatPos, ac0), vatAt(uVatPos, ac1), fract(acF)), acW);
      ${normals ? 'vatNo = mix(vatNo, mix(vatAt(uVatNor, ac0), vatAt(uVatNor, ac1), fract(acF)), acW);' : ''}
      ${normals ? head((v, was) => `mix(${was}, mix(vatOf(uVatPos, ac0, ${v}), vatOf(uVatPos, ac1, ${v}), fract(acF)), acW)`) : ''}`
          : ''
      }
      ${
        m.turns
          ? `// his turn to talk
      if (aTurn.w > 0.0) {
        float tuN = floor(aTurn.z);
        float tuX = fract(uVatTime / aTurn.w + fract(aTurn.z)) * aTurn.w; // seconds since his turn began
        float tuL = aTurn.w / tuN;
        float tuW = smoothstep(0.0, ${TURN_FADE.toFixed(1)}, tuX) * (1.0 - smoothstep(tuL - ${TURN_FADE.toFixed(1)}, tuL, tuX));
        if (tuW > 0.0) {
          int tuC = max(1, int(aTurn.y + 0.5));
          float tuF = (uVatTime + aAnim.z) * ${VAT_FPS}.0;
          int tuI = int(floor(tuF)) % tuC;
          int tu0 = int(aTurn.x + 0.5) + tuI;
          int tu1 = int(aTurn.x + 0.5) + (tuI + 1) % tuC;
          vatP = mix(vatP, mix(vatAt(uVatPos, tu0), vatAt(uVatPos, tu1), fract(tuF)), tuW);
          ${normals ? 'vatNo = mix(vatNo, mix(vatAt(uVatNor, tu0), vatAt(uVatNor, tu1), fract(tuF)), tuW);' : ''}
          ${normals ? head((v, was) => `mix(${was}, mix(vatOf(uVatPos, tu0, ${v}), vatOf(uVatPos, tu1, ${v}), fract(tuF)), tuW)`) : ''}
        }
      }`
          : ''
      }
      ${
        from
          ? `// out of (and back into) what he was doing, turning toward the Heichal as he starts
      float fromW = 1.0 - smoothstep(0.0, ${(0.4 * VAT_FPS).toFixed(1)}, vatF);
      if (fromW > 0.0) {
        int frN = max(1, int(aFrom.y + 0.5));
        float frF = (uVatTime + aFrom.z) * ${VAT_FPS}.0;
        int frI = int(floor(frF)) % frN;
        int fr0 = int(aFrom.x + 0.5) + frI;
        int fr1 = int(aFrom.x + 0.5) + (frI + 1) % frN;
        vatP = mix(vatP, mix(vatAt(uFromPos, fr0), vatAt(uFromPos, fr1), fract(frF)), fromW);
        ${normals ? 'vatNo = mix(vatNo, mix(vatAt(uFromNor, fr0), vatAt(uFromNor, fr1), fract(frF)), fromW);' : ''}
        ${normals ? head((v, was) => `mix(${was}, mix(vatOf(uFromPos, fr0, ${v}), vatOf(uFromPos, fr1, ${v}), fract(frF)), fromW)`) : ''}
      }
      float frA = aFrom.w * (1.0 - smoothstep(0.0, ${(BOW_TURN * VAT_FPS).toFixed(1)}, vatF));
      mat3 frR = mat3(cos(frA), 0.0, -sin(frA), 0.0, 1.0, 0.0, sin(frA), 0.0, cos(frA));
      vatP = frR * vatP;
      ${normals ? `vatNo = frR * vatNo; ${head((_, was) => `frR * ${was}`)}` : ''}`
          : ''
      }
      ${normals ? 'vec3 objectNormal = normalize(vatNo);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif' : 'vec3 transformed = vatP;'}`,
    );
  if (normals) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vatP;');
  // (the recolouring above added its lines after begin_vertex; they stay)
}

/** The shadow of a moving crowd moves with it. */
const depthMats = new Map<number, MeshDepthMaterial>();
function vatDepth(m: Motion): MeshDepthMaterial {
  let d = depthMats.get(m.id);
  if (!d) {
    d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    d.onBeforeCompile = (s) => vatShader(s, m, false);
    d.customProgramCacheKey = () => `vat-depth-${m.id}`;
    depthMats.set(m.id, d);
  }
  return d;
}

// ---------------- poses ----------------

interface Rig {
  root: Object3D;
  mesh: SkinnedMesh;
  bones: Record<string, Bone>;
  rest: Map<Bone, Quaternion>;
  hips0: Vector3;
  mixer: AnimationMixer | null;
  source?: SkinSource;
  /** The model it was made from. */
  name: ModelName;
  /** Back from how its head stands at rest (personFace.ts headToFigure). */
  headBack: Matrix4 | null;
}

const rigs = new Map<Look, Rig | null>();
function rig(look: Look = 'kohen'): Rig | null {
  if (rigs.has(look)) return rigs.get(look)!;
  const name = lodOf(look);
  const root = model(name) ?? model('kohen-lod') ?? model('kohen');
  let r: Rig | null = null;
  if (root) {
    let mesh: SkinnedMesh | null = null;
    const bones: Record<string, Bone> = {};
    root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh;
      if ((o as Bone).isBone) bones[o.name] = o as Bone;
    });
    if (mesh) {
      const rest = new Map<Bone, Quaternion>();
      for (const b of Object.values(bones)) rest.set(b, b.quaternion.clone());
      root.updateMatrixWorld(true);
      const atRest = headToFigure(mesh, root);
      if (atRest) measureFace(mesh, atRest, name);
      r = { root, mesh, bones, rest, hips0: bones.Hips?.position.clone() ?? new Vector3(), mixer: null, name, headBack: atRest?.invert() ?? null };
    }
  }
  rigs.set(look, r);
  return r;
}

/** Rotate a bone by small Euler angles (radians) on top of where it is. */
function turn(b: Bone | undefined, x: number, y = 0, z = 0): void {
  if (!b) return;
  b.quaternion.multiply(new Quaternion().setFromEuler(new Euler(x, y, z)));
}

/** The arms-down pose from the walking clip, with the legs back together. */
function standPose(r: Rig): void {
  for (const [b, q] of r.rest) b.quaternion.copy(q);
  r.bones.Hips?.position.copy(r.hips0);
  // standing quietly: the idle motion's first frame
  const idle = peopleClip('Idle_Loop', r.name);
  if (idle) {
    r.mixer ??= new AnimationMixer(r.root);
    r.mixer.stopAllAction();
    r.mixer.clipAction(idle).reset().play();
    r.mixer.setTime(0);
    r.mixer.stopAllAction();
    return;
  }
  // the walking clip's first frame has the arms down at the sides
  const clip = modelClips('kohen')[0];
  if (clip) {
    r.mixer ??= new AnimationMixer(r.root);
    r.mixer.stopAllAction();
    const a = r.mixer.clipAction(clip);
    a.reset().play();
    r.mixer.setTime(0);
    // keep only the upper body from the clip; the legs go back to standing
    for (const n of ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']) {
      const b = r.bones[n];
      if (b) b.quaternion.copy(r.rest.get(b)!);
    }
    r.bones.Hips?.position.copy(r.hips0);
    for (const n of ['Spine', 'Spine01', 'Spine02', 'neck', 'Head']) {
      const b = r.bones[n];
      if (b) b.quaternion.copy(r.rest.get(b)!);
    }
  }
}

/**
 * Bone turns per pose, in radians, tuned by eye on the Meshy rig: on every leg and arm bone
 * +X swings a thigh or shin backward and an arm forward, and bends the spine forward.
 */
export const POSE_TUNING: Record<Pose, Record<string, [number, number, number]>> = {
  stand: {},
  walk: {},
  // hishtachava'ah: a motion (prostration.ts); this only for a model without the bones for it,
  // baked standing with the arms up over the head, then laid face down
  bow: { LeftArm: [2.9, 0, 0], RightArm: [2.9, 0, 0] },
  // sitting on a bench: thighs forward, shins down, hands on the knees
  sit: { LeftUpLeg: [-1.5, 0, 0], RightUpLeg: [-1.5, 0, 0], LeftLeg: [1.5, 0, 0], RightLeg: [1.5, 0, 0], LeftArm: [0.5, 0, 0], RightArm: [0.5, 0, 0], LeftForeArm: [0.6, 0, 0], RightForeArm: [0.6, 0, 0] },
  // asleep on his back, knees a little bent (laid down after baking)
  sleep: { LeftUpLeg: [-0.2, 0, 0], RightUpLeg: [-0.2, 0, 0], LeftLeg: [0.35, 0, 0], RightLeg: [0.35, 0, 0] },
  // one hand held out (the payis finger)
  hand: { RightArm: [1.3, 0, 0], RightForeArm: [0.5, 0, 0] },
  // a Levi playing is a motion (playing.ts); these only for a model without the bones for it
  play: { LeftArm: [0.55, 0, 0], LeftForeArm: [1.35, 0, 0], RightArm: [0.45, 0, 0], RightForeArm: [1.45, 0, 0] },
  kinor: {},
  nevel: {},
  tziltzal: {},
  chalil: {},
};
for (const k of INSTRUMENTS) POSE_TUNING[k] = POSE_TUNING.play;

/** Where the hands are in a standing pose, in the baked figure's own space (it faces +X). */
const handsAt = new Map<string, { left: Vector3; right: Vector3 }>();
export function hands(pose: Pose, look: Look = looksFor('levi')[0]): { left: Vector3; right: Vector3 } | null {
  if (!posed(pose, look)) return null;
  return handsAt.get(`${look}:${pose}`) ?? null;
}

function applyPose(r: Rig, pose: Pose): void {
  standPose(r);
  for (const [n, [x, y, z]] of Object.entries(POSE_TUNING[pose])) turn(r.bones[n], x, y, z);
}

/** A body as posed at one moment; `head`: where its face looks, and its crown points (x, y, z of each). */
interface Frame {
  pos: Float32Array;
  nor: Float32Array;
  head: Float32Array;
}
/** Texels a frame takes besides its vertices: the two of `head`. */
const HEAD = 2;

/** The skinned mesh's positions and normals as posed now, in the model's own (catalogue-sized) space. */
function skin(r: Rig): Frame {
  r.root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(r.root.matrixWorld).invert().multiply(r.mesh.matrixWorld);
  r.source ??= skinSource(r.mesh);
  const now = r.headBack && headToFigure(r.mesh, r.root)!.multiply(r.headBack);
  const head = new Float32Array([1, 0, 0, 0, 1, 0]);
  if (now) for (const o of [0, 3]) _v.fromArray(head, o).transformDirection(now).toArray(head, o);
  return { ...skinned(r.mesh, r.source, toRoot), head };
}

/** Where the hands are now, in the model's own space. */
function handsNow(r: Rig): { left: Vector3; right: Vector3 } {
  const rootInv = new Matrix4().copy(r.root.matrixWorld).invert();
  const at = (side: 'Left' | 'Right') => {
    const b = r.bones[`${side}Hand`] ?? r.bones[`${side}ForeArm`];
    return b ? b.getWorldPosition(new Vector3()).applyMatrix4(rootInv) : new Vector3();
  };
  return { left: at('Left'), right: at('Right') };
}

function geometryOf(r: Rig, pos: Float32Array, nor: Float32Array): BufferGeometry {
  const src = r.mesh.geometry;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  if (src.attributes.uv) g.setAttribute('uv', src.attributes.uv);
  if (src.attributes.aFace) g.setAttribute('aFace', src.attributes.aFace);
  g.setIndex(src.index);
  return g;
}

/** Freeze the skinned mesh in a pose into a plain geometry, in the model's own (catalogue-sized) space. */
function bake(pose: Pose, look: Look): BufferGeometry | null {
  const r = rig(look);
  if (!r) return null;
  const moving = MOTIONS[pose] && bakeMotion(pose, look);
  if (moving) return moving;
  if (INSTRUMENTS.includes(pose as Instrument)) {
    const playing = bakePlaying(pose as Instrument, look);
    if (playing) return playing;
  }
  if (pose === 'bow') {
    const down = bakeProstration(look);
    if (down) return down;
  }
  applyPose(r, pose);
  const { pos, nor, head } = skin(r);
  const { left: leftHand, right: rightHand } = handsNow(r);
  const g = geometryOf(r, pos, nor);
  // lying down: face down with the head forward (+X) to bow, on the back with the head at -X to sleep
  if (pose === 'bow') g.rotateZ(-Math.PI / 2);
  if (pose === 'sleep') g.rotateZ(Math.PI / 2);
  const laid = new Matrix4().makeRotationZ(pose === 'bow' ? -Math.PI / 2 : pose === 'sleep' ? Math.PI / 2 : 0);
  for (const o of [0, 3]) _v.fromArray(head, o).transformDirection(laid).toArray(head, o);
  headOf.set(g, head);
  // stand on y = 0 (a pose can lower or raise the feet); a lying body is centred on its place
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const lying = pose === 'bow' || pose === 'sleep';
  g.translate(lying ? -(bb.min.x + bb.max.x) / 2 : 0, -bb.min.y, lying ? -(bb.min.z + bb.max.z) / 2 : 0);
  if (!lying) handsAt.set(`${look}:${pose}`, { left: leftHand.setY(leftHand.y - bb.min.y), right: rightHand.setY(rightHand.y - bb.min.y) });
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Bake a pose's motions into one vertex animation texture. Returns the first frame as the
 * geometry (with aVid, each vertex's index), and keeps the motion for the crowds' material.
 */
let motionIds = 0;
const motionOf = new Map<BufferGeometry, Motion>();
/** How the head is turned, in the poses that don't move. */
const headOf = new Map<BufferGeometry, Float32Array>();
function bakeMotion(pose: Pose, look: Look): BufferGeometry | null {
  const r = rig(look);
  if (!r) return null;
  const clips = (MOTIONS[pose] ?? []).map((n) => peopleClip(n, r.name)).filter((c): c is AnimationClip => !!c);
  if (!clips.length) return null;
  r.mixer ??= new AnimationMixer(r.root);
  const frames: Frame[] = [];
  const list: Motion['clips'] = [];
  let hands0: { left: Vector3; right: Vector3 } | null = null;
  for (const clip of clips) {
    const n = Math.max(2, Math.round(clip.duration * VAT_FPS));
    list.push({ row: frames.length, frames: n, talk: /Talk/.test(clip.name), name: clip.name });
    for (let f = 0; f < n; f++) {
      for (const [b, q] of r.rest) b.quaternion.copy(q);
      r.bones.Hips?.position.copy(r.hips0);
      r.mixer.stopAllAction();
      const a = r.mixer.clipAction(clip);
      a.reset().play();
      r.mixer.setTime((f / n) * clip.duration);
      frames.push(skin(r));
      hands0 ??= handsNow(r);
    }
  }
  r.mixer.stopAllAction();
  // stand the first frame's feet on y = 0, and move every frame by the same
  let minY = Infinity;
  const p0 = frames[0].pos;
  for (let i = 1; i < p0.length; i += 3) minY = Math.min(minY, p0[i]);
  const g = vatGeometry(r, look, pose, frames, list, hands0, minY);
  motionOf.get(g)!.drop = minY;
  return g;
}

/** Pack baked frames into a vertex animation texture; the first frame is the geometry. */
function vatGeometry(r: Rig, look: Look, pose: Pose, frames: Frame[], list: Motion['clips'], hands0: { left: Vector3; right: Vector3 } | null, minY: number, once = false): BufferGeometry {
  const verts = r.mesh.geometry.attributes.position.count;
  const each = verts + HEAD;
  const rows = Math.ceil((frames.length * each) / VAT_W);
  const pos = new Float32Array(VAT_W * rows * 4);
  const nor = new Float32Array(VAT_W * rows * 4);
  frames.forEach((fr, f) => {
    for (const k of [0, 1]) pos.set(fr.head.subarray(k * 3, k * 3 + 3), (f * each + verts + k) * 4);
    for (let v = 0; v < verts; v++) {
      const o = (f * each + v) * 4;
      pos[o] = fr.pos[v * 3];
      pos[o + 1] = fr.pos[v * 3 + 1] - minY;
      pos[o + 2] = fr.pos[v * 3 + 2];
      nor[o] = fr.nor[v * 3];
      nor[o + 1] = fr.nor[v * 3 + 1];
      nor[o + 2] = fr.nor[v * 3 + 2];
    }
  });
  const tex = (data: Float32Array) => {
    const t = new DataTexture(data, VAT_W, rows, RGBAFormat, FloatType);
    t.needsUpdate = true;
    return t;
  };
  const g = geometryOf(r, frames[0].pos.slice(), frames[0].nor.slice());
  g.translate(0, -minY, 0);
  g.setAttribute('aVid', new BufferAttribute(Float32Array.from({ length: verts }, (_, i) => i), 1));
  if (hands0) handsAt.set(`${look}:${pose}`, { left: hands0.left.setY(hands0.left.y - minY), right: hands0.right.setY(hands0.right.y - minY) });
  // the bounds cover the whole motion (arms out while talking)
  g.computeBoundingBox();
  g.boundingBox!.expandByScalar(0.3);
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.3;
  motionOf.set(g, { id: ++motionIds, pos: tex(pos), nor: tex(nor), clips: list, verts, once });
  return g;
}

/**
 * Hishtachava'ah (prostration.ts), per frame of the baked motion: how each bone is turned (and
 * where the hips are in the rig), and how the whole body tips (`ang` forward, moved by `x`, `y`, in the model's own
 * size), so a rigged Person can do the same motion (see prostrate).
 */
interface BowTrack {
  bones: string[];
  hips: Vector3;
  frames: { ang: number; x: number; y: number; bones: Quaternion[] }[];
}
const bowTracks = new Map<Look, BowTrack>();
/** The bones it needs. */
const BOW_BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', ...['Left', 'Right'].flatMap((s) => ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Arm', 'ForeArm', 'Hand'].map((b) => s + b))];

const ease = (k: number) => k * k * (3 - 2 * k);

function bakeProstration(look: Look): BufferGeometry | null {
  const r = rig(look);
  if (!r || !BOW_BONES.every((b) => r.bones[b])) return null;
  const n = Math.round(BOW_SECONDS * VAT_FPS) + 1;
  const frames: Frame[] = [];
  standPose(r);
  // (every bone, not only those that bend: a rigged Person standing idly sways and turns his hips a little)
  const track: BowTrack = { bones: Object.keys(r.bones), hips: r.bones.Hips.position.clone(), frames: [] };
  const tip = new Matrix4();
  const v = new Vector3();
  for (let f = 0; f < n; f++) {
    standPose(r);
    const { ang, x, y } = prostrationPose(r.root, r.bones, (f / (n - 1)) * BOW_SECONDS);
    track.frames.push({ ang, x, y, bones: track.bones.map((b) => r.bones[b].quaternion.clone()) });
    const fr = skin(r);
    tip.makeRotationZ(-ang).setPosition(x, y, 0);
    for (let j = 0; j < fr.pos.length; j += 3) {
      v.fromArray(fr.pos, j).applyMatrix4(tip);
      v.y = Math.max(v.y, 0.012); // cloth that hangs down to the ground lies on it
      v.toArray(fr.pos, j);
      v.fromArray(fr.nor, j).transformDirection(tip).toArray(fr.nor, j);
    }
    for (const o of [0, 3]) v.fromArray(fr.head, o).transformDirection(tip).toArray(fr.head, o);
    frames.push(fr);
  }
  standPose(r);
  bowTracks.set(look, track);
  // the frames already stand on y = 0
  return vatGeometry(r, look, 'bow', frames, [{ row: 0, frames: n, talk: false }], null, 0, true);
}

/** A Levi with his instrument (playing.ts): resting with it, and playing it, over the idle motion's breath. */
function bakePlaying(kind: Instrument, look: Look): BufferGeometry | null {
  const r = rig(look);
  if (!r || !PLAYING_BONES.every((b) => r.bones[b])) return null;
  const idle = peopleClip('Idle_Loop', r.name);
  const strings = kind !== 'tziltzal'; // (or the pipe, which rests when they do)
  // a stroke of the cymbals has a moment that must not fall between two frames
  const n = Math.round((strings ? PLUCK_SECONDS * 2 : STRIKE_SECONDS) * VAT_FPS);
  const frames: Frame[] = [];
  let steady: Steady = null;
  for (const playing of [false, true]) {
    for (let f = 0; f < n; f++) {
      standPose(r);
      if (idle && r.mixer) {
        r.mixer.clipAction(idle).reset().play();
        r.mixer.setTime((f / n) * idle.duration);
      }
      steady = playingPose(r.root, r.bones, kind, look, playing ? f / VAT_FPS : null, steady);
      frames.push(skin(r));
    }
  }
  standPose(r);
  let minY = Infinity;
  const p0 = frames[0].pos;
  for (let i = 1; i < p0.length; i += 3) minY = Math.min(minY, p0[i]);
  const g = vatGeometry(r, look, kind, frames, [{ row: 0, frames: n, talk: false }], null, minY);
  motionOf.get(g)!.act = { row: n, frames: n, at: strings ? pluckAt : strikeAt };
  return g;
}

const baked = new Map<string, BufferGeometry | null>();
function posed(pose: Pose, look: Look): BufferGeometry | null {
  const k = `${look}:${pose}`;
  if (!baked.has(k)) baked.set(k, bake(pose, look));
  return baked.get(k)!;
}

/**
 * Where a sitting person's seat is, in his own space (facing +X): `height` of the underside of
 * the thighs above his feet, and `back`, how far behind his place the seat reaches (negative X).
 */
export function seat(look: Look = looksFor('kohen')[0]): { height: number; back: number } | null {
  const g = posed('sit', look);
  if (!g) return null;
  const pos = g.attributes.position;
  let minX = Infinity;
  for (let i = 0; i < pos.count; i++) minX = Math.min(minX, pos.getX(i));
  let h = Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getX(i) < minX + 0.6 && pos.getY(i) > 0.48) h = Math.min(h, pos.getY(i));
  }
  return { height: Number.isFinite(h) ? h : 1, back: minX };
}

function baseMaterial(look: Look): MeshStandardMaterial | null {
  const r = rig(look);
  return r ? sharpen(r.mesh.material as MeshStandardMaterial, look) : null;
}

/**
 * The light (-lod) copies are the full models simplified, with the same UV layout, but their
 * pictures were shrunk to 512 (faces came out blurred up close). Give them the full model's
 * own 2048 pictures, which are loaded anyway for the people near you.
 */
const sharpened = new Map<string, MeshStandardMaterial>();
function sharpen(mat: MeshStandardMaterial, look: Look): MeshStandardMaterial {
  const full = look === 'kohen' ? 'kohen' : (look as ModelName);
  const key = `${mat.uuid}:${full}`;
  const done = sharpened.get(key);
  if (done) return done;
  let out = mat;
  const src = hasModel(full) ? (model(full)?.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined) : undefined;
  const fm = src?.material as MeshStandardMaterial | undefined;
  if (fm && fm !== mat && fm.map && mat.map && fm.map.image !== mat.map.image) {
    out = mat.clone();
    out.map = fm.map;
    if (fm.normalMap) out.normalMap = fm.normalMap;
    if (fm.roughnessMap) out.roughnessMap = fm.roughnessMap;
    if (fm.metalnessMap) out.metalnessMap = fm.metalnessMap;
  }
  sharpened.set(key, out);
  return out;
}

// ---------------- crowds ----------------

/** Crowds cast shadows (off on low-quality devices: each shadow pass draws everyone again). */
let castShadows = true;
export function setCrowdShadows(on: boolean): void {
  castShadows = on;
}

export interface Place {
  x: number;
  y: number;
  z: number;
  /** Degrees; 0 faces +X (east), 90 faces north (-Z), like the scenario spots. */
  yaw: number;
  dress: Dress;
  pose?: Pose;
  /** 1 = the catalogue height. */
  scale?: number;
  /** Which of the generated people (else one of the dress's, at random). */
  look?: Look;
  /** The instrument he has in the 'play' pose. */
  plays?: Instrument;
  /**
   * He talks with others by turns: the `k`th of `of`, in a round of `round` seconds (see talksNow); null: he is quiet.
   * If anyone in a crowd has it, nobody there talks but by his turn.
   */
  turn?: { k: number; of: number; round: number; from: number } | null;
}

/** Which of those who take turns talks at `now` (motionClock.time). */
export function talksNow(t: { of: number; round: number; from: number }, now: number): number {
  return Math.floor((now / t.round + t.from) * t.of) % t.of;
}

/** A deterministic random for repeatable crowds. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** The way the `i`th of a crowd bows down: toward the Heichal (west), not all quite alike. */
const bowYaw = (i: number) => 180 + (((i * 37) % 21) - 10);
/** How long after the first of them the last starts to bow down (s). */
const BOW_SPREAD = 0.5;

/**
 * A crowd: one InstancedMesh per dress and pose. `setPose` switches everybody between poses
 * that were baked for them (e.g. standing and bowing).
 */
export class Crowd {
  readonly group = new Group();
  /** Everyone in their own pose. */
  private own: InstancedMesh[] = [];
  /** Everyone in one pose, shown instead by setPose. */
  private shared = new Map<Pose, InstancedMesh[]>();
  readonly places: readonly Place[];
  /** How big each of them is. */
  readonly scales: number[];
  /** Which of the generated people each of them is. */
  readonly looks: Look[];
  /** The colours each of them wears. */
  readonly cloths: number[];
  readonly sashes: number[];
  /** Whose face each of them has (a seed for personFace.ts). */
  readonly faces: number[];
  /** Those near you, each in his full model instead of his place in the crowd's light one (see keepNear). */
  private readonly near = new Map<number, Person>();
  /** Where each of them is drawn: the mesh, his number in it, and the pose it shows. */
  private readonly slots: { mesh: InstancedMesh; i: number; pose: Pose; own: boolean }[][];
  /** Which way he is turned while he listens (radians), instead of his place's own way. */
  private readonly turned = new Map<number, number>();

  constructor(name: string, places: Place[], extraPoses: Pose[] = [], seed = 7) {
    this.group.name = `people:${name}`;
    this.places = places;
    this.slots = places.map(() => []);
    // (only a crowd that is in the world has people near you)
    this.group.addEventListener('added', () => crowdsAbout.add(this));
    this.group.addEventListener('removed', () => {
      crowdsAbout.delete(this);
      this.leaveAll();
    });
    const rnd = seeded(seed);
    const looks = places.map((p) => {
      const choice = looksFor(p.dress);
      return {
        look: p.look && looksFor(p.look === 'yisrael-woman' ? 'woman' : p.dress).includes(p.look) ? p.look : choice[Math.floor(rnd() * choice.length)],
        cloth: new Color(p.dress === 'kohen' ? 0xffffff : CLOTH[p.dress][Math.floor(rnd() * CLOTH[p.dress].length)]),
        sash: new Color(SASH[Math.floor(rnd() * SASH.length)]),
        scale: (p.scale ?? 1) * (0.95 + rnd() * 0.09),
      };
    });
    this.scales = looks.map((l) => l.scale);
    this.looks = looks.map((l) => l.look);
    this.cloths = looks.map((l) => l.cloth.getHex());
    this.sashes = looks.map((l) => l.sash.getHex());
    // those made from one model get faces one after another, so that men who look alike are as far apart as can be
    const alike = new Map<Look, number>();
    this.faces = this.looks.map((l) => {
      const k = alike.get(l) ?? 0;
      alike.set(l, k + 1);
      return (seed * 29 + k) % FACES;
    });
    const turns = places.some((p) => p.turn);
    const mats = new Map<string, MeshStandardMaterial>();
    const matFor = (look: Look, d: Dress, mo: Motion | null, geo: BufferGeometry, pose: Pose) => {
      const k = `${look}:${d}:${mo?.id ?? pose}`;
      const base = baseMaterial(look);
      if (!base) return null;
      let mat = mats.get(k);
      if (!mat) {
        mat = dressMaterial(base, d, true, 0xffffff, 0xffffff, mo && turns && pose === 'stand' ? { ...mo, turns } : mo, look);
        giveFaces(mat, geo, look as ModelName, mo ? null : headOf.get(geo)!);
        mats.set(k, mat);
      }
      return mat;
    };
    const build = (idx: number[], pose: Pose, look: Look, dress: Dress, tag: string, own: boolean) => {
      const geo = posed(pose, look);
      const motion = geo ? (motionOf.get(geo) ?? null) : null;
      const stood = motion?.once ? posed('stand', look) : null;
      if (motion && stood) motion.from = motionOf.get(stood);
      const mat = geo && matFor(look, dress, motion, geo, pose);
      if (!geo || !mat || !idx.length) return null;
      const mesh = new InstancedMesh(geo.clone(), mat, idx.length);
      if (motion) {
        const anim = new Float32Array(idx.length * 3);
        // each his own motion and moment in it: most stand quietly, some talk, some fold their arms
        const pick = (pi: number, m: Motion): [number, number, number] => {
          const r = ((pi * 2654435761) >>> 0) / 4294967296;
          const r2 = ((pi * 40503 + 17) % 997) / 997;
          const talkers = m.clips.filter((c) => c.talk);
          const quiet = m.clips.filter((c) => !c.talk);
          const pool = talkers.length && r < 0.35 && !turns ? talkers : quiet.length ? quiet : m.clips;
          const c = pool[Math.floor(r2 * pool.length) % pool.length];
          return [c.row, c.frames, m.once ? r2 * BOW_SPREAD : r2 * 37];
        };
        idx.forEach((pi, i) => anim.set(pick(pi, motion), i * 3));
        if (turns && pose === 'stand') {
          const turn = new Float32Array(idx.length * 4);
          const talk = motion.clips.find((c) => c.talk);
          idx.forEach((pi, i) => {
            const t = places[pi].turn;
            // (his turn begins when the round comes to k / of)
            if (t && talk) turn.set([talk.row, talk.frames, t.of + ((t.from - t.k / t.of + 2) % 1) * 0.9999, t.round], i * 4);
          });
          mesh.geometry.setAttribute('aTurn', new InstancedBufferAttribute(turn, 4));
        }
        if (motion.from) {
          const from = new Float32Array(idx.length * 4);
          idx.forEach((pi, i) => {
            const by = ((places[pi].yaw - bowYaw(pi)) * Math.PI) / 180;
            from.set([...pick(pi, motion.from!), Math.atan2(Math.sin(by), Math.cos(by))], i * 4); // the shorter way round
          });
          mesh.geometry.setAttribute('aFrom', new InstancedBufferAttribute(from, 4));
        }
        mesh.geometry.setAttribute('aAnim', new InstancedBufferAttribute(anim, 3));
        mesh.customDepthMaterial = vatDepth(motion);
        mesh.userData.once = !!motion.once;
      }
      mesh.name = `people:${name}:${tag}`;
      mesh.castShadow = castShadows;
      mesh.receiveShadow = true;
      const cloth = new Float32Array(idx.length * 3);
      const sash = new Float32Array(idx.length * 3);
      const m = new Matrix4();
      const q = new Quaternion();
      const up = new Vector3(0, 1, 0);
      idx.forEach((pi, i) => {
        const p = places[pi];
        const l = looks[pi];
        // everyone bows down toward the Heichal (west), whichever way he was standing
        const yaw = pose === 'bow' ? bowYaw(pi) : p.yaw;
        q.setFromAxisAngle(up, (yaw * Math.PI) / 180);
        m.compose(new Vector3(p.x, p.y, p.z), q, new Vector3(l.scale, l.scale, l.scale));
        mesh.setMatrixAt(i, m);
        this.slots[pi].push({ mesh, i, pose, own });
        l.cloth.toArray(cloth, i * 3);
        l.sash.toArray(sash, i * 3);
      });
      mesh.geometry.setAttribute('aCloth', new InstancedBufferAttribute(cloth, 3));
      mesh.geometry.setAttribute('aSash', new InstancedBufferAttribute(sash, 3));
      mesh.geometry.setAttribute('aWho', new InstancedBufferAttribute(Float32Array.from(idx, (pi) => this.faces[pi]), 1));
      mesh.userData.who = idx;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      return mesh;
    };
    const groups = new Map<string, number[]>();
    places.forEach((p, i) => {
      const k = `${looks[i].look}:${p.dress}:${p.pose ?? 'stand'}`;
      groups.set(k, [...(groups.get(k) ?? []), i]);
    });
    for (const [k, idx] of groups) {
      const [look, dress, pose] = k.split(':') as [Look, Dress, Pose];
      const m = build(idx, pose, look, dress, k, true);
      if (m) this.own.push(m);
    }
    for (const pose of extraPoses) {
      const list: InstancedMesh[] = [];
      const kinds = new Map<string, number[]>();
      places.forEach((p, i) => {
        const k = `${looks[i].look}:${p.dress}:${pose === 'play' ? (p.plays ?? pose) : pose}`;
        kinds.set(k, [...(kinds.get(k) ?? []), i]);
      });
      for (const [k, idx] of kinds) {
        const [look, dress, own] = k.split(':') as [Look, Dress, Pose];
        const m = build(idx, own, look, dress, `${k}:all`, false);
        if (m) {
          m.visible = false;
          list.push(m);
        }
      }
      this.shared.set(pose, list);
    }
  }

  get count(): number {
    return this.places.length;
  }

  private pose: Pose | null = null;

  /** Those who stand turn to `at` and listen quietly, nobody talking with his hands; null: again as they were. */
  listen(at: { x: number; z: number } | null): void {
    for (const mesh of this.own) {
      const idx = mesh.userData.who as number[];
      const anim = mesh.geometry.getAttribute('aAnim') as InstancedBufferAttribute | undefined;
      const quiet = anim && motionOf.get(posed('stand', this.looks[idx[0]])!)?.clips.find((c) => !c.talk);
      if (anim) mesh.userData.anim ??= anim.array.slice();
      idx.forEach((pi, i) => {
        const p = this.places[pi];
        if (p.pose && p.pose !== 'stand') return;
        if (at) this.turned.set(pi, Math.atan2(-(at.z - p.z), at.x - p.x));
        else this.turned.delete(pi);
        this.draw(pi);
        if (anim) {
          const was = mesh.userData.anim as Float32Array;
          if (at && quiet) anim.setXY(i, quiet.row, quiet.frames);
          else anim.setXY(i, was[i * 3], was[i * 3 + 1]);
        }
        const he = this.near.get(pi);
        if (he && !he.isProne) this.join(pi, he, 0.4);
      });
      if (anim) anim.needsUpdate = true;
    }
  }

  /** Put him in his place in the crowd's own drawing, or take him out of it while he is near you. */
  private draw(pi: number): void {
    const p = this.places[pi];
    const s = this.near.has(pi) ? 0 : this.scales[pi];
    for (const { mesh, i, pose } of this.slots[pi]) {
      const yaw = pose === 'bow' ? (bowYaw(pi) * Math.PI) / 180 : (this.turned.get(pi) ?? (p.yaw * Math.PI) / 180);
      mesh.setMatrixAt(i, _m4.compose(_v.set(p.x, p.y, p.z), _q.setFromAxisAngle(UP, yaw), _n.set(s, s, s)));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Stand (or walk) him elsewhere, turned by `yaw` radians; only how he is drawn, for one who isn't near you. */
  move(pi: number, x: number, z: number, yaw: number): void {
    const s = this.scales[pi];
    for (const { mesh, i } of this.slots[pi]) {
      mesh.setMatrixAt(i, _m4.compose(_v.set(x, this.places[pi].y, z), _q.setFromAxisAngle(UP, yaw), _n.set(s, s, s)));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** What he does in the crowd now: the motion and the moment in it. Null: a pose only the crowd has. */
  private doing(pi: number): { clip: string; time: number; drop: number } | null {
    if (this.pose === 'play') return null;
    const slot = this.slots[pi].find((s) => s.own);
    const pose = this.places[pi].pose ?? 'stand';
    const anim = slot?.mesh.geometry.getAttribute('aAnim') as InstancedBufferAttribute | undefined;
    if (!slot || !anim || (pose !== 'stand' && pose !== 'sit')) return null;
    const motion = motionOf.get(posed(pose, this.looks[pi])!);
    const c = motion?.clips.find((q) => q.row === anim.getX(slot.i));
    if (!c?.name) return null;
    return { clip: c.name, time: ((vatTime.value + anim.getZ(slot.i)) % (c.frames / VAT_FPS)), drop: (motion!.drop ?? 0) * this.scales[pi] };
  }
  /** The one near you goes on with what he did in the crowd. */
  private join(pi: number, he: Person, fade = 0): void {
    const d = this.doing(pi);
    if (!d) return;
    const p = this.places[pi];
    if (fade === 0) he.place(p.x, p.y - d.drop, p.z, 0);
    he.root.rotation.y = this.turned.get(pi) ?? (p.yaw * Math.PI) / 180;
    he.play(d.clip, fade, d.time);
  }

  /** Those of them who may be in their full model now, with how far each is from the eye (amot). */
  nearTo(eye: Vector3, out: NearOne[]): void {
    let shown = false;
    for (let o: Object3D | null = this.group; o; o = o.parent) {
      if (!o.visible) return;
      shown = (o as Object3D & { isScene?: boolean }).isScene === true;
    }
    if (!shown) return;
    const bowing = this.pose === 'bow' || risers.has(this);
    this.places.forEach((p, i) => {
      const here = this.near.has(i);
      const d = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (d > (here ? NEAR_OUT : NEAR_IN) || Math.abs(p.y - eye.y) > NEAR_IN) return;
      if (!here && (bowing || !hasModel(this.looks[i] as ModelName) || !this.doing(i))) return;
      out.push({ crowd: this, i, d: here ? d - 2 : d, here });
    });
  }
  /** He is near: his full model takes his place. */
  come(i: number): void {
    if (this.near.has(i)) return;
    const he = fullOne(this.looks[i], this.places[i].dress, i, { cloth: this.cloths[i], sash: this.sashes[i], size: this.scales[i], face: this.faces[i] });
    this.near.set(i, he);
    this.group.add(he.root);
    this.join(i, he);
    addPerson(he);
    this.draw(i);
  }
  /** He is far again: back into the crowd. */
  leave(i: number): void {
    const he = this.near.get(i);
    if (!he) return;
    this.near.delete(i);
    he.standUp();
    he.remove();
    spare(he);
    this.draw(i);
  }
  leaveAll(): void {
    for (const i of [...this.near.keys()]) this.leave(i);
  }
  /** Those who are in their full model now. */
  get nearOnes(): ReadonlyMap<number, Person> {
    return this.near;
  }

  /**
   * Everyone in one of the extra poses at once, or back to their own (null). Bowing is a motion:
   * they go down over BOW_SECONDS and, back to null, get up again before they stand as before.
   */
  setPose(pose: Pose | null): void {
    const bowing = this.shared.get('bow')?.some((m) => m.userData.once === true);
    const now = vatTime.value;
    const b = bowAt.value;
    if (pose === 'bow') for (const [i, he] of this.near) void he.prostrate(true, bowYaw(i));
    else if (this.pose === 'bow') for (const [i, he] of this.near) void he.prostrate(false).then(() => this.near.get(i) === he && !he.isProne && this.join(i, he, 0.4));
    if (pose === 'bow' && bowing) {
      risers.delete(this);
      // going down again while getting up: carry on from where they are
      if (b.y > now) b.y = -1; // still going down
      else if (b.y >= 0) b.set(now - Math.max(0, BOW_SECONDS - (now - b.y) * 1.2), -1, 0);
      else if (this.pose !== 'bow' && (b.x < 0 || now - b.x > BOW_SECONDS + BOW_SPREAD)) b.x = now;
    } else if (pose === null && this.pose === 'bow' && bowing) {
      if (b.y < 0) b.y = Math.max(now, b.x + BOW_SECONDS + BOW_SPREAD); // (down to the ground first)
      risers.set(this, b.y + BOW_SECONDS / 1.2 + BOW_SPREAD);
      this.pose = null;
      return;
    }
    this.show(pose);
  }

  /** Called when the bowing people have got up. */
  stoodUp(): void {
    if (this.pose === null) this.show(null);
  }

  private show(pose: Pose | null): void {
    this.pose = pose;
    const extra = pose ? this.shared.get(pose) : undefined;
    for (const m of this.own) m.visible = !extra;
    for (const [p, list] of this.shared) for (const m of list) m.visible = !!extra && p === pose;
    if (pose === 'play') this.leaveAll(); // (the crowd's own motion)
  }
}

// ---------------- those of a crowd who are near you ----------------

/** How near (amot) one of a crowd gets his full model, and how far he goes back to the light one. */
const NEAR_IN = 8;
const NEAR_OUT = 10;
/** How many of them at once: the nearest ones. */
let nearMost = 6;
export function setNearMost(n: number): void {
  nearMost = n;
}
interface NearOne {
  crowd: Crowd;
  i: number;
  d: number;
  here: boolean;
}
const crowdsAbout = new Set<Crowd>();
/** Full models that nobody wears now. */
const spares = new Map<string, Person[]>();
/** What one of a crowd has of his own, on a model that many have. */
interface Wears {
  cloth: number;
  sash: number;
  size: number;
  face: number;
}
function fullOne(look: Look, dress: Dress, i: number, wears: Wears): Person {
  const old = spares.get(`${look}:${dress}`)?.pop();
  if (old) {
    old.rewear(wears);
    return old;
  }
  const he = new Person(dress, 900 + i, false, look, wears);
  he.looksAtYou = false; // he goes on with his own talk, as the rest of the crowd
  return he;
}
function spare(he: Person): void {
  const k = `${he.look}:${he.dress}`;
  spares.set(k, [...(spares.get(k) ?? []), he]);
}
/**
 * A crowd is drawn all at once from light models, which are too coarse to be seen close by: the
 * nearest ones are taken out of it, each as a Person in his full model. One new one a frame.
 */
function keepNear(): void {
  const eye = eyes?.();
  if (!eye) return;
  const all: NearOne[] = [];
  if (!onlyReady) for (const c of crowdsAbout) c.nearTo(eye, all);
  all.sort((a, b) => a.d - b.d);
  const stay = all.slice(0, nearMost);
  for (const c of crowdsAbout) for (const i of [...c.nearOnes.keys()]) if (!stay.some((n) => n.crowd === c && n.i === i)) c.leave(i);
  const next = stay.find((n) => !n.here);
  next?.crowd.come(next.i);
}

// ---------------- one person who moves ----------------

const UP = new Vector3(0, 1, 0);
const _v = new Vector3();
const _hp = new Vector3();
const _hm = new Vector3();
const _d = new Vector3();
const _f = new Vector3();
const _q = new Quaternion();
const _pq = new Quaternion();
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _t = new Vector3();
const _n = new Vector3();
const _fingers = new Vector3();
const _palm = new Vector3();
const _thingQ = new Quaternion();
const _hq = new Quaternion();
const _bq = new Quaternion();

/** While the opening flies past them: only those made ready (Person.readyFull) turn into their full model. */
let onlyReady = false;
export function swapOnlyReady(on: boolean): void {
  onlyReady = on;
}
/** The ball round a person, amot; and how often one whom nobody sees moves his body (one in so many frames). */
const BALL = 4.5;
const UNSEEN_EVERY = 6;
let turns = 0;
let frameNo = 0;
const _ball = new Sphere();
const _view = { frustum: new Frustum(), eye: new Vector3() };
const _m4 = new Matrix4();
let view: typeof _view | null = null;
let viewFrom: Camera | null = null;
/** The camera people are seen by; those outside its picture move their bodies less often. Null: all are seen (VR). */
export function seePeopleFrom(camera: Camera | null): void {
  viewFrom = camera;
  look();
}
function look(): void {
  view = viewFrom && _view;
  if (!viewFrom) return;
  viewFrom.updateMatrixWorld();
  _view.eye.setFromMatrixPosition(viewFrom.matrixWorld);
  _view.frustum.setFromProjectionMatrix(_m4.multiplyMatrices(viewFrom.projectionMatrix, viewFrom.matrixWorldInverse));
}

/** Where the player's eyes are: people standing near turn their heads to look at you. */
let eyes: (() => Vector3) | null = null;
export function setPeopleGaze(f: () => Vector3): void {
  eyes = f;
}

/** The arms of one who leans on an animal; the palms are then brought onto its head (Person.pressHands). */
const PRESSING: [string, number, number?, number?][] = [['RightArm', 1.7, 0, 0.4], ['LeftArm', 1.7, 0, -0.4], ['RightForeArm', 0.15], ['LeftForeArm', 0.15]];

/** The spine from the waist up; how far (radians) one stoops with the back alone, and how much of a deeper bend is at the hips. */
const SPINE = ['Spine02', 'Spine01', 'Spine'];
const STOOP = 0.2;
const AT_HIPS = 0.8;

/** Semichah on the parts of the Tamid: bent forward, both hands pressed down on them (Tamid 7:3). */
const SEMICHAH: [string, number, number?, number?][] = [['Spine', 0.45], ['Spine01', 0.35], ['Spine02', 0.25], ['RightArm', 1.5, 0, 0.56], ['LeftArm', 1.5, 0, -0.56], ['RightForeArm', 0.15], ['LeftForeArm', 0.15], ['RightHand', -0.6], ['LeftHand', -0.6]];

/** Semichah on an animal's head (Rambam, Ma'aseh HaKorbanot 3:13), tuned for where scenario/semichah.ts stands him: over a lamb's back, */
export const SEMICHAH_LAMB: [string, number, number?, number?][] = [['Spine', 0.45], ['Spine01', 0.45], ['Spine02', 0.45], ...PRESSING];
/** beside a goat, */
export const SEMICHAH_SEIR: [string, number, number?, number?][] = [['Spine', 0.35], ['Spine01', 0.35], ['Spine02', 0.35], ...PRESSING];
/** and at the par's head, which is as high as his shoulders. */
export const SEMICHAH_PAR: [string, number, number?, number?][] = [['Spine', 0.1], ['Spine01', 0.1], ['Spine02', 0.12], ['RightArm', 1.95, 0, 0.56], ['LeftArm', 1.8, 0, -0.56], ['RightForeArm', 0.15], ['LeftForeArm', 0.15], ['RightHand', -0.3], ['LeftHand', -0.3]];

/** The right arm holding a torch up, and carrying something level on the palm. */
const HOLD_UP: [string, number, number?, number?][] = [['RightArm', 0.45], ['RightForeArm', 1.5]];
const HOLD_LEVEL: [string, number, number?, number?][] = [['RightArm', 0.3], ['RightForeArm', 1.2]];

/** Birkat Kohanim: both arms up beside the head, the hands above it (Sotah 7:6). */
const BLESS: [string, number, number?, number?][] = [['RightArm', 2.5, 0.5, 0], ['LeftArm', 2.5, -0.5, 0], ['RightForeArm', 0.3], ['LeftForeArm', 0.3], ['RightHand', 0, 0, -0.9], ['LeftHand', 0, 0.9, 0.9]];

/** One bone's part in a repeated motion (see Person.work): `twist` turns it from side to side, `inward` holds it turned in. */
export interface Labour {
  bone: string;
  base: number;
  swing: number;
  lag?: number;
  twist?: number;
  inward?: number;
}

/** Where one palm touches a thing: the place, the way the fingers point and the way the palm faces. */
export interface Grip {
  at: [number, number, number];
  fingers: [number, number, number];
  palm: [number, number, number];
  /** The fingers close round it (a trumpet's tube). */
  closed?: boolean;
}
/**
 * How a thing is held in both hands, as `userData.cradle`. All as he sees it: +X ahead, +Y up,
 * +Z to his right; the grips are measured from the thing's origin.
 */
export interface Cradle {
  /** Where its origin is before him, from the ground between his feet (for a man of the usual size). */
  at: [number, number, number];
  /** Before him from the first frame (else it follows his hands for a moment and settles there). */
  atOnce?: boolean;
  /** How far it leans toward him, in radians. */
  tilt?: number;
  /** A trumpet: how far its origin is from `at` to his lips (0..1). At them it goes with his head, wherever that moves. */
  lips?: number;
  /** Turns of his body while he holds it, on top of how he stands (the breath he blows with). */
  body?: [string, number, number?, number?][];
  left: Grip;
  /** Left out when `rub` is set. */
  right?: Grip;
  /** The right hand rubs the side of a bowl of this shape (its origin at mid-height) with its `cloth`. */
  rub?: { top: number; bottom: number; height: number };
}

/** One hand laid on another person: which of mine (1 right, -1 left), on which side of him, and where. */
export interface HandOn {
  mine: 1 | -1;
  his: 1 | -1;
  at: 'wrist' | 'shoulder';
}

/** Where one hand is to be, in the world: its palm at `at`, and the way the fingers point and the palm faces. */
export interface HandAt {
  at: Vector3;
  fingers: Vector3;
  palm: Vector3;
  pose?: HandPose;
  /** A fist round a stick lying this way (unit): it may turn round it, so that the wrist is straight. */
  round?: Vector3;
}

/** A rigged person who can walk to a place, turn, and lift a hand. */
export class Person {
  readonly root = new Group();
  /** His body inside the root: tipped forward and laid down when he prostrates himself. */
  private frame = new Group();
  /** Hishtachava'ah: where he is in the motion (seconds), and whether he is going down. */
  private prone: { t: number; down: boolean; yaw: number; rate: number; done: (() => void) | null } | null = null;
  private walk: { set(speed: number): void; stop(): void } | null = null;
  private moving = false;
  private legs: [Bone, Quaternion][] = [];
  private target: Vector3 | null = null;
  private resolve: (() => void) | null = null;
  private yaw = 0;
  private bones: Record<string, Bone> = {};
  /** The right arm's pose on top of the clip: held out (the payis finger) or bent up to hold a torch. */
  private arm: { up: number; t: number; turns: [string, number, number?, number?][] } | null = null;
  private armBase = new Map<Bone, { pre: Quaternion; post: Quaternion }>();
  /** A repeated motion of the arms and back (see work). */
  private labour: { motion: Labour[]; period: number; t: number } | null = null;
  /** Something held upright in the right hand (a torch), kept at the hand each frame; lives in the scene. */
  held: Object3D | null = null;
  /** `held` is held in both hands (a broom): kept between them, turned by whoever gave it to him. */
  heldByBoth = false;
  /**
   * Something held in both hands in front of him (a Sefer Torah), kept between the hands each
   * frame and turned with him; lives in the scene. Its own +Z faces him.
   */
  heldBoth: Object3D | null = null;
  speed = 3.2; // amot per second, a calm walk
  ground: ((x: number, z: number) => number) | null = null;

  /** Which of the generated people he is, and the model he was made from. */
  readonly look: Look;
  private modelName: ModelName = 'kohen';
  private mixer: AnimationMixer | null = null;
  private idle: AnimationAction | null = null;
  /** His own walk, with short and with long steps, mixed by how fast he goes; made when he first walks. */
  private walking: { short: AnimationAction; long: AnimationAction } | null = null;
  private walkW = 0;
  private walkTime = 0;
  private step = 1;
  /** How he walks: no two people in step with each other. */
  gait: Gait;
  /** How fast he goes now (he sets off and stops little by little), and the way he turns to as he goes. */
  private pace = 0;
  private heading: number | null = null;
  private walked = 0;
  /** How far he turns his head to look at you (0..1), and the head's forward axis in its own space. */
  private gaze = 0;
  /** Does he turn his head to look at you when you stand near him? */
  looksAtYou = true;
  /** What he looks at instead of you (in the world): the one he hands something to. */
  lookAt: Vector3 | null = null;
  private headFwd: Vector3 | null = null;

  /**
   * `lod`: the light copy (for people a few amot away, like a circle of Kohanim). `look`: which
   * of the generated people (else one for the dress, by the seed).
   */
  constructor(dress: Dress = 'kohen', seed = 1, lod = false, look?: Look, wears?: { cloth?: number; sash?: number; size?: number; /** Whose face he has, if not the seed's. */ face?: number }) {
    this.root.name = `person:${dress}`;
    this.root.add(this.frame);
    this.gait = gaitOf(seed);
    const rnd = seeded(seed * 7919 + 13);
    const choice = looksFor(dress);
    const okLook = look && [...choice, ...looksFor('woman'), ...looksFor('kohen')].includes(look);
    this.look = okLook ? look! : choice[Math.floor(rnd() * choice.length)];
    const full = this.look === 'kohen' ? 'kohen' : (this.look as ModelName);
    const light = lodOf(this.look);
    const name: ModelName = !lod && hasModel(full) ? full : light;
    // a light copy far off, swapped for the full model when you come near (see update)
    if (name !== full && hasModel(full)) this.detail = { light, full, near: false };
    this.dress = dress;
    this.cloth = dress === 'kohen' ? 0xffffff : CLOTH[dress][Math.floor(rnd() * CLOTH[dress].length)];
    this.sash = SASH[Math.floor(rnd() * SASH.length)];
    this.size = 0.95 + rnd() * 0.08;
    this.cloth = wears?.cloth ?? this.cloth;
    this.sash = wears?.sash ?? this.sash;
    this.size = wears?.size ?? this.size;
    this.faceSeed = wears?.face ?? seed;
    this.idleName = ['Idle_Loop', 'Idle_Loop', 'Idle_FoldArms_Loop'][Math.floor(rnd() * 3)];
    this.idleStart = rnd();
    this.wear(name);
  }

  readonly dress: Dress;
  private cloth: number;
  private sash: number;
  private size: number;
  private faceSeed: number;
  private idleName: string;
  private idleStart: number;
  /** For people made light: both models, and whether the full one is on now. */
  private detail: { light: ModelName; full: ModelName; near: boolean } | null = null;
  private bodies = new Map<ModelName, Object3D>();
  /** Other colours, another size and another face, for one who takes another's place (see Crowd). */
  rewear(w: Wears): void {
    for (const [name, m] of this.bodies) {
      m.scale.multiplyScalar(w.size / this.size);
      m.traverse((o) => {
        const mat = (o as SkinnedMesh).material as MeshStandardMaterial | undefined;
        if (mat) changeFace(mat, name, w.face);
        const dye = mat?.userData.dye as { uCloth: { value: Color }; uSash: { value: Color } } | undefined;
        dye?.uCloth.value.set(w.cloth);
        dye?.uSash.value.set(w.sash);
      });
    }
    for (const [name, h] of this.handsOf) h.tint(skinTint(name, w.face));
    ({ cloth: this.cloth, sash: this.sash, size: this.size, face: this.faceSeed } = w);
    this.fresh = true;
  }
  /** Hands with fingers, on the full models, and on the light copy of one who grips something (see personHands). */
  private handsOf = new Map<ModelName, PersonHands>();
  private fingers: PersonHands | null = null;
  private handPose: HandPose = 'relaxed';
  /** Mouths that open, on the full models only (see personMouth). */
  private mouths = new Map<ModelName, Mouth>();
  /** Where the lips of each body are, on its head bone (see personMouth). */
  private lipsOf = new Map<ModelName, Vector3 | null>();
  /** How the head bone is turned at rest, as his own +X-facing figure sees it. */
  private headRest = new Quaternion();
  /** How loud he speaks now (0..1; null = he has finished), while he speaks. */
  private speech: (() => number | null) | null = null;
  /** How open his mouth is, how lively he speaks (it moves his head), and for how long. */
  private mouth = 0;
  private lively = 0;
  private speechT = 0;
  /** What he stood doing before he began to speak with his hands. */
  private before: string | null = null;

  /** Put on the body made from model `name` (built once, then kept), carrying the motion over. */
  private wear(name: ModelName): void {
    const was = this.frame.children.find((o) => this.bodies.get(this.modelName) === o);
    const idleNow = this.idle ? { clip: this.idle.getClip().name, time: this.idle.time } : null;
    let m = this.bodies.get(name);
    if (!m) {
      m = model(name) ?? undefined;
      const base = baseMaterial(this.look);
      if (!m || !base) return;
      const own = m.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
      const mat = dressMaterial(own?.material ? sharpen(own.material as MeshStandardMaterial, this.look) : base, this.dress, false, this.cloth, this.sash, null, this.look);
      if (name === 'kohen-mid' && this.dress === 'kohen') linenWaist(mat);
      m.traverse((o) => {
        const mesh = o as SkinnedMesh;
        if (!mesh.isMesh) return;
        mesh.material = mat as Material;
        mesh.castShadow = mesh.receiveShadow = true;
      });
      if (own) {
        m.updateMatrixWorld(true);
        this.lipsOf.set(name, lipsOnHead(own, m, name));
      }
      if (own) giveFace(mat, own, m, name, this.faceSeed); // (the light copy too: he is the same man far off)
      if (own && !name.endsWith('-lod')) {
        const mouth = giveMouth(mat, own, m, name);
        if (mouth) this.mouths.set(name, mouth);
      }
      m.scale.multiplyScalar(this.size);
      this.bodies.set(name, m);
      if (own && !name.endsWith('-lod')) {
        const h = new PersonHands(own, name, skinTint(name, this.faceSeed));
        if (h.ok) this.handsOf.set(name, h);
      }
    }
    this.fingers = this.handsOf.get(name) ?? null;
    this.closeHands();
    if (was) this.frame.remove(was);
    this.frame.add(m);
    this.bound(m);
    this.fresh = true;
    this.modelName = name;
    this.bones = {};
    m.traverse((o) => {
      if ((o as Bone).isBone) this.bones[o.name] = o as Bone;
    });
    this.armBase.clear();
    this.legs = [];
    this.walk?.stop();
    this.walk = null;
    // the head's own forward: the figure faces +X, so +X in the root, seen from the head at rest
    const head = this.bones.Head;
    this.headFwd = null;
    if (head) {
      const r = this.root.rotation.y;
      this.root.rotation.y = 0;
      this.frame.rotation.z = 0; // (set again by the next frame, if he is lying down)
      this.root.updateMatrixWorld(true);
      head.getWorldQuaternion(_hq);
      this.headRest.copy(this.root.getWorldQuaternion(_q)).invert().multiply(_hq);
      this.headFwd = new Vector3(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(_q)).applyQuaternion(_hq.invert()).normalize();
      this.root.rotation.y = r;
      this.root.updateMatrixWorld(true);
    }
    // the people's motions: standing quietly (some with folded arms) and a calm walk
    const idle = peopleClip(idleNow?.clip ?? this.idleName, name) ?? peopleClip(this.idleName, name);
    this.walking = null;
    if (idle && peopleClip('Walk_Formal_Loop', name)) {
      this.mixer = new AnimationMixer(m);
      this.idle = this.mixer.clipAction(idle);
      this.idle.time = idleNow ? idleNow.time : this.idleStart * idle.duration;
      this.idle.play();
      if (this.walkW > 0.01) this.makeWalk();
      this.idle.weight = this.walking ? 1 - this.walkW : 1;
      return;
    }
    this.mixer = this.idle = null;
    this.walk = walkCycle(name, m, 2.9, { alwaysOn: true, restWhenStill: true });
    this.walk?.set(0);
    // standing still, the legs go back together (the clip's first frame is mid-stride)
    for (const n of ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']) {
      const b = this.bones[n];
      if (b) this.legs.push([b, b.quaternion.clone()]);
    }
  }

  /**
   * The ball his body stays in whatever he does (his arms up, lying on his face): out of the picture he is not drawn,
   * only his shadow. (Three's own ball is taken from the pose of one moment.)
   */
  private bound(body: Object3D): void {
    this.root.updateWorldMatrix(true, true);
    const s = this.root.getWorldScale(_n).x;
    body.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.boundingSphere = new Sphere(this.frame.localToWorld(new Vector3(0, 2, 0)), BALL * s).applyMatrix4(mesh.matrixWorld.clone().invert());
    });
  }

  /** The time his body waited while nobody saw him; and a body just put on, not in any pose yet. */
  private owed = 0;
  private fresh = true;
  /** His place among the others, so that not all who are out of sight move in the same frame. */
  private turn = turns++;
  /** He may move only now and then: nobody sees him, and nothing else hangs on how he moves. */
  private get mayRest(): boolean {
    const carries = this.moving && (this.held || this.heldBoth); // what he carries may reach into the picture
    return !this.fresh && !this.prone && !this.holding && !this.pins.size && !this.crown && !carries;
  }
  private get seen(): boolean {
    if (!view) return true;
    for (let o: Object3D | null = this.root; o; o = o.parent) if (!o.visible) return false;
    this.root.getWorldPosition(_ball.center).y += 2;
    _ball.radius = BALL + 1;
    return _ball.center.distanceToSquared(view.eye) < 64 || view.frustum.intersectsSphere(_ball);
  }
  /** One frame: where he goes always, and the motion of his body as often as it shows. */
  frameUpdate(dt: number, frame: number): void {
    const rest = this.mayRest && (frame + this.turn) % UNSEEN_EVERY !== 0 && !this.seen;
    this.update(dt, rest);
  }
  frameAfter(dt: number): void {
    if (this.owed > 0) {
      if (this.mayRest && !this.seen) return;
      // the camera turned to him since, or he was just shown, or put on another body
      this.moveBody(0);
      this.caughtUp -= dt; // (this frame's own is in it)
    }
    this.afterAnimation(dt + this.caughtUp);
    this.caughtUp = 0;
    this.fresh = false;
  }
  private caughtUp = 0;
  private lastSpeed = 0;
  /** The motion of his body, with the time it waited. */
  private moveBody(dt: number): void {
    const all = dt + this.owed;
    this.caughtUp = this.owed;
    this.owed = 0;
    if (!this.mixer || !this.idle) return;
    this.stride(this.lastSpeed, all);
    this.mixer.update(all);
  }

  /** His own walk for the body he wears now. */
  private makeWalk(): void {
    const make = (step: number): AnimationAction | null => {
      const clip = gaitClip(this.gait, step, this.modelName, this.bones);
      const a = clip && this.mixer!.clipAction(clip);
      a?.play();
      return a;
    };
    const short = make(SHORT);
    const long = make(LONG);
    this.walking = short && long ? { short, long } : null;
  }

  /** The walk this frame, at `speed` amot a second: as many steps as the ground he covers needs, so the feet don't slide. */
  private stride(speed: number, dt: number): void {
    if (this.moving && !this.walking) this.makeWalk();
    const w = this.walking;
    if (!w) return;
    // each sets off on his own foot
    if (this.moving && this.walkW < 0.02) this.walkTime = this.gait.phase;
    this.walkW += ((this.moving ? 1 : 0) - this.walkW) * Math.min(1, dt * 6);
    if (!this.moving && this.walkW < 0.005) this.walkW = 0;
    const pace = speed / (GROUND_SPEED * MODELS[this.modelName].height * this.size);
    if (this.moving) this.step += (stepFor(pace) * this.gait.stride - this.step) * Math.min(1, dt * 5);
    const cycles = this.moving ? Math.max(0.35, pace / this.step) : 0.5 * this.walkW;
    this.walkTime = (this.walkTime + (cycles * dt) / w.short.getClip().duration) % 1;
    const long = Math.max(0, Math.min(1, (this.step - SHORT) / (LONG - SHORT)));
    for (const [a, part] of [[w.short, 1 - long], [w.long, long]] as const) {
      a.time = this.walkTime * a.getClip().duration;
      a.timeScale = 0;
      a.weight = this.walkW * part;
    }
    this.idle!.weight = 1 - this.walkW;
  }

  /** Put the full model on now, so that coming near him later doesn't stop the picture while it is made. */
  readyFull(): void {
    const d = this.detail;
    if (!d || d.near) return;
    d.near = true;
    this.wear(d.full);
  }

  /** Light people far off, full ones near: swap when you cross about a dozen amot. */
  private pickDetail(): void {
    const d = this.detail;
    const eye = eyes?.();
    if (!d || !eye || !this.root.visible) return;
    this.root.getWorldPosition(_hp);
    const dist = Math.hypot(_hp.x - eye.x, _hp.z - eye.z);
    const near = d.near ? dist < 16 : dist < 12;
    if (near === d.near || (near && onlyReady && !this.bodies.has(d.full))) return;
    d.near = near;
    this.wear(near ? d.full : d.light);
  }

  /** Stand doing one of the people's motions instead of the quiet idle (e.g. 'Idle_Talking_Loop', 'Sitting_Idle_Loop'); `from`: the moment in it (s). */
  play(motion: string, fade = 0.4, from?: number): boolean {
    const clip = peopleClip(motion, this.modelName);
    if (!clip || !this.mixer) return false;
    const next = this.mixer.clipAction(clip);
    if (next !== this.idle) {
      if (fade === 0) this.mixer.stopAllAction();
      next.reset().play();
      if (this.idle && fade > 0) next.crossFadeFrom(this.idle, fade, false);
      this.idle = next;
    }
    if (from !== undefined) next.time = from % clip.duration;
    return true;
  }

  /**
   * He speaks: his mouth moves with `level` (how loud his voice is now, 0..1) until it gives null,
   * his head a little with it, and if his hands are free he speaks with them too.
   */
  speak(level: () => number | null): void {
    this.speech = level;
    const now = this.idle?.getClip().name;
    const free = !this.held && !this.heldBoth && !this.labour && !this.prone && !this.arm?.t;
    if (free && (now === 'Idle_Loop' || now === 'Idle_FoldArms_Loop') && this.play('Idle_Talking_Loop')) this.before = now;
  }

  /** His mouth this frame. */
  private moveMouth(dt: number): void {
    const level = this.speech?.() ?? null;
    if (this.speech && level === null) {
      this.speech = null;
      if (this.before && this.idle?.getClip().name === 'Idle_Talking_Loop') this.play(this.before);
      this.before = null;
    }
    const to = (level ?? 0) * 0.8;
    // it opens faster than it closes
    this.mouth += (to - this.mouth) * Math.min(1, dt * (to > this.mouth ? 28 : 18));
    if (this.mouth < 0.004) this.mouth = 0;
    this.lively += (to - this.lively) * Math.min(1, dt * 5);
    this.speechT += dt;
    const m = this.mouths.get(this.modelName);
    if (m) m.open.value = this.mouth;
  }

  /** Standing near you, he turns his head to look at you (within what a neck can turn); at semichah, to the animal's head. */
  private lookAtEyes(dt: number): void {
    const head = this.bones.Head;
    const crown = this.arm?.t ? this.crown : null;
    const eye = crown ?? this.lookAt ?? eyes?.();
    if (!head || !eye || !this.headFwd || !this.root.parent) return;
    this.root.updateMatrixWorld(true);
    head.getWorldPosition(_hp);
    _d.subVectors(eye, _hp);
    const dist = _d.length();
    const yaw = this.root.rotation.y;
    // within a neck's turn of where his body faces
    const ahead = Math.atan2(-_d.z, _d.x) - yaw;
    const turn = Math.atan2(Math.sin(ahead), Math.cos(ahead));
    const atYou = this.lookAt ? Math.abs(turn) < 1.6 : this.looksAtYou && !this.leaning && !this.held && dist < 9 && dist > 0.8 && Math.abs(turn) < 1.6;
    const want = (crown || atYou) && !this.moving && !this.prone ? 1 : 0;
    this.gaze += (want - this.gaze) * Math.min(1, dt * 3);
    if (this.gaze < 0.01) return;
    // (speaking, he nods and sways a little with his voice)
    const t = Math.max(-1.1, Math.min(1.1, turn)) + this.lively * 0.07 * Math.sin(this.speechT * 1.7);
    const pitch = Math.max(crown ? -0.95 : -0.5, Math.min(0.6, Math.atan2(_d.y, Math.hypot(_d.x, _d.z)))) + this.lively * 0.09 * Math.sin(this.speechT * 4.3);
    _d.set(Math.cos(yaw + t) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw + t) * Math.cos(pitch));
    head.getWorldQuaternion(_hq);
    _f.copy(this.headFwd).applyQuaternion(_hq).normalize();
    _q.setFromUnitVectors(_f, _d);
    _q.slerp(new Quaternion(), 1 - this.gaze * 0.9);
    // the new world turn, back into the head's own parent space
    _hq.premultiply(_q);
    head.parent!.getWorldQuaternion(_pq);
    head.quaternion.copy(_pq.invert().multiply(_hq));
  }

  /** Take him out of the world. */
  remove(): void {
    this.walk?.stop();
    this.root.removeFromParent();
    this.held?.removeFromParent();
    people.delete(this);
    this.resolve?.();
    this.resolve = null;
    this.prone?.done?.();
    this.prone = null;
  }

  get available(): boolean {
    return this.frame.children.length > 0;
  }

  place(x: number, y: number, z: number, yawDeg: number): this {
    this.pace = 0;
    this.root.position.set(x, y, z);
    this.face(yawDeg);
    this.target = this.glideTo = null;
    this.resolve?.();
    this.resolve = null;
    return this;
  }

  /** Turn to face a direction (degrees, 0 = east, 90 = north). */
  face(yawDeg: number): void {
    this.yaw = (yawDeg * Math.PI) / 180;
    this.heading = null;
    this.root.rotation.y = this.yaw;
  }

  faceTowards(x: number, z: number): void {
    this.face((Math.atan2(-(z - this.root.position.z), x - this.root.position.x) * 180) / Math.PI);
  }

  /** Where he is on his way to (null: he stands). */
  get goingTo(): { x: number; z: number } | null {
    return this.target;
  }

  /** Walk in a straight line to (x, z); resolves on arrival. */
  walkTo(x: number, z: number): Promise<void> {
    this.resolve?.();
    this.target = new Vector3(x, 0, z);
    return new Promise((r) => (this.resolve = r));
  }

  private glideTo: Vector3 | null = null;
  /** Move to (x, y, z) in this frame, walking: for someone led step by step (who also turns him, with `face`). */
  glide(at: Vector3): void {
    (this.glideTo ??= new Vector3()).copy(at);
  }

  /** Hold the arms some way on top of what he does (pointing at a place, beckoning), or let go (null). */
  gesture(turns: [string, number, number?, number?][] | null): void {
    if (turns) this.arm = { up: this.arm?.up ?? 0, t: 1, turns };
    else if (this.arm) this.arm.t = 0;
  }

  /** Raise (or lower) the right hand, e.g. a finger held out at the payis. */
  raiseHand(up = true): void {
    this.arm ??= { up: 0, t: 0, turns: [['RightArm', 1.8]] };
    this.arm.t = up ? 1 : 0;
  }

  /**
   * Lean forward with both hands held out and down: semichah, the hands on the animal's head (Menachot 9:8).
   * `crown` is the top of its head, between the horns (in the world): both palms are pressed on it,
   * and his face is to it, not to you. He should stand facing west (Yoma 36a; scenario/semichah.ts).
   */
  semichah(on = true, turns: [string, number, number?, number?][] = SEMICHAH, crown: Vector3 | null = null): void {
    this.leaning = on;
    if (on) this.crown = crown?.clone() ?? null;
    this.hands(on ? 'open' : 'relaxed');
    if (on) this.play('Idle_Loop', 0.3); // from arms down at the sides, not folded
    this.arm = { up: this.arm?.up ?? 0, t: on ? 1 : 0, turns: on ? turns : (this.arm?.turns ?? turns) };
  }

  /**
   * Keep doing some work with the hands, over and over: pounding spices, kneading, stirring a pot.
   * Each bone is turned to `base` and swings `swing` more and back once every `period` seconds
   * (radians about the bone's X: arms forward, the spine bending forward). `null` stops.
   */
  work(motion: Labour[] | null, period = 1.6): void {
    this.labour = motion ? { motion, period, t: Math.random() * period } : null;
    if (!motion) this.arm = null;
    // the work's arm swings were tuned from arms down at the sides, not folded
    else this.play('Idle_Loop', 0);
  }

  /** Both hands raised above the head for Birkat Kohanim (Sotah 7:6), or down again. */
  bless(on = true, turns: [string, number, number?, number?][] = BLESS): void {
    this.hands(on ? 'bless' : 'relaxed');
    if (on) this.play('Idle_Loop', 0.3); // from arms down at the sides, not folded
    this.arm = { up: this.arm?.up ?? 0, t: on ? 1 : 0, turns };
  }

  /**
   * Hishtachava'ah: down on his knees, onto his face with hands and feet spread out (Rambam,
   * Tefillah 5:13), facing `yawDeg` (west, the Kodesh HaKodashim); or up again, back the way he
   * faced. Resolves when he lies there, or stands. `rate`: 1 = as the crowds do it.
   */
  prostrate(down = true, yawDeg = 180, rate = 1): Promise<void> {
    if (!posed('bow', this.look) || !bowTracks.has(this.look)) return Promise.resolve();
    this.heading = null;
    const was = this.prone;
    was?.done?.();
    if (!down && !was) return Promise.resolve();
    return new Promise((done) => {
      this.prone = { t: was?.t ?? 0, down, yaw: was?.yaw ?? this.root.rotation.y, rate, done };
      if (!was) {
        this.play('Idle_Loop', 0.3); // from arms down at the sides, not folded
        this.armBase.clear();
      }
      if (down) {
        this.hands('open');
        // the shorter way round
        const to = (yawDeg * Math.PI) / 180;
        const from = this.root.rotation.y;
        this.bowYaw = from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
      }
    });
  }
  private bowYaw = 0;
  /** Where in his hands he held a thing when he began to bow, from which he sets it down (and takes it up again). */
  private setDown = new Map<Object3D, { at: Vector3; turn: Quaternion }>();
  /** Prepare the motion ahead of time, so he doesn't stop the game for a moment when he first bows. */
  readyToBow(): this {
    posed('bow', this.look);
    return this;
  }
  /** Up at once, wherever he was in it (the step was skipped). */
  standUp(): void {
    const p = this.prone;
    if (!p) return;
    this.prone = null;
    this.frame.rotation.z = 0;
    this.frame.position.set(0, 0, 0);
    this.root.rotation.y = p.yaw;
    this.hands('relaxed');
    p.done?.();
  }
  /** He is bowing down, lying on his face or getting up. */
  get isProne(): boolean {
    return !!this.prone;
  }

  /** Hands put to exact places (put), and how far each has come there (0..1). */
  private pins = new Map<1 | -1, { to: HandAt; on: boolean; w: number; spin?: number }>();
  /**
   * Put a hand somewhere exact, the arm bending to it: on a rope, a pole, under a bowl. `to` may be changed
   * from frame to frame; null lets the arm go back to how it hangs. `atOnce`: there from this frame.
   */
  put(side: 1 | -1, to: HandAt | null, atOnce = false): void {
    const now = this.pins.get(side);
    if (to) this.pins.set(side, { to, on: true, w: atOnce ? 1 : (now?.w ?? 0), spin: now?.spin });
    else if (now) now.on = false;
  }
  /** Where a palm (or the middle of what a fist holds) is now, in the world; null for one whose hands have no fingers (far off). */
  palmOf(side: 1 | -1, out: Vector3, what: 'palm' | 'fist' = 'palm'): Vector3 | null {
    return this.fingers?.holds(out, what, side) ?? null;
  }
  /** Which way a hand is turned now, in the world (as palmOf). */
  turnOf(side: 1 | -1, out: Quaternion): Quaternion | null {
    return this.fingers?.turnOf(side, out) ?? null;
  }
  private keepPins(dt: number): void {
    this.root.updateMatrixWorld(true);
    const pose: Record<1 | -1, HandPose> = { 1: this.handPose, [-1]: this.handPose };
    for (const [side, p] of this.pins) {
      p.w = Math.max(0, Math.min(1, p.w + (p.on ? dt : -dt) * 4));
      if (p.w === 0) {
        if (!p.on) this.pins.delete(side);
        continue;
      }
      const name = side === 1 ? 'Right' : 'Left';
      const [arm, fore, hand] = [this.bones[`${name}Arm`], this.bones[`${name}ForeArm`], this.bones[`${name}Hand`]];
      if (!arm || !fore || !hand) continue;
      if (!this.fingers && p.to.pose === 'grip') this.giveHands();
      pose[side] = p.to.pose ?? 'relaxed';
      const w = ease(p.w);
      const at = p.to.at.clone();
      const fingers = p.to.fingers.clone();
      const palm = p.to.palm.clone();
      if (w < 1) {
        const along = hand.getWorldPosition(new Vector3()).sub(fore.getWorldPosition(new Vector3())).normalize();
        const now = this.fingers?.holds(new Vector3(), 'palm', side) ?? along.clone().multiplyScalar(0.15).add(hand.getWorldPosition(new Vector3()));
        const yaw = this.root.rotation.y;
        const inward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(-side);
        at.lerpVectors(now, at, w);
        fingers.lerpVectors(along, fingers, w).normalize();
        palm.lerpVectors(inward, palm, w);
      }
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      for (const b of [arm, fore]) this.changeBone(b, () => undefined); // (the next frame starts from the clip's own pose)
      this.root.updateMatrixWorld(true);
      this.reach(side, at, fingers, palm);
      if (p.to.round) p.spin = this.roundStick(side, p.to.round, at, fingers, palm, w, fore, hand, p.spin, dt);
    }
    this.fingers?.setPose(pose[1], pose[-1]);
  }

  /**
   * A fist can hold a stick from any side: turn it round the stick, and lean it a little along it, until the
   * hand goes straight on from the forearm. (A wrist bent sharply opens a gap between the hand and the sleeve.)
   */
  private roundStick(side: 1 | -1, stick: Vector3, at: Vector3, fingers: Vector3, palm: Vector3, w: number, fore: Object3D, hand: Object3D, was: number | undefined, dt: number): number {
    // the middle of the closed fingers, from the palm (personHands.ts: FIST - PALM)
    const held = at.clone().addScaledVector(fingers, 0.025).addScaledVector(palm, 0.021);
    const f0 = fingers.clone().addScaledVector(stick, -fingers.dot(stick)).normalize();
    const p0 = palm.clone();
    let spin = was ?? 0;
    // (as the hand turns the elbow moves too: a few times settles it)
    for (let i = 0; i < 3; i++) {
      const across = hand.getWorldPosition(new Vector3()).sub(fore.getWorldPosition(_b)).normalize();
      const lean = Math.max(-0.85, Math.min(0.85, Math.asin(Math.max(-1, Math.min(1, across.dot(stick))))));
      across.addScaledVector(stick, -across.dot(stick));
      const sure = Math.min(1, across.length() * 2); // the arm along the stick: any side is as good, so it stays as it is
      if (sure > 0.1) {
        across.normalize();
        const want = Math.atan2(_n.crossVectors(f0, across).dot(stick), f0.dot(across));
        const turn = Math.atan2(Math.sin(want - spin), Math.cos(want - spin));
        // little by little, never flipping over (the first time at once)
        const most = was === undefined ? Math.PI : dt * 1.6 * sure;
        spin += Math.max(-most, Math.min(most, turn));
      }
      palm.copy(p0).applyAxisAngle(stick, spin * w);
      fingers.copy(f0).applyAxisAngle(stick, spin * w).multiplyScalar(Math.cos(lean * w)).addScaledVector(stick, Math.sin(lean * w));
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      this.reach(side, at.copy(held).addScaledVector(fingers, -0.025).addScaledVector(palm, -0.021), fingers, palm);
    }
    return spin;
  }

  /** Whom he holds and with which hands, and how far each hand has come to its place (0..1). */
  private holding: { of: Person; on: boolean; hands: (HandOn & { w: number })[] } | null = null;
  /** Hold another person (the three who hold the Kohen Gadol, Tamid 7:1), as long as he is within reach; null lets go. */
  holdOn(of: Person | null, hands: HandOn[] = []): void {
    if (of) this.holding = { of, on: true, hands: hands.map((h) => ({ ...h, w: 0 })) };
    else if (this.holding) this.holding.on = false;
  }

  /** His hands on the one he holds, wherever that one's arms and shoulders are in this frame. */
  private keepHold(dt: number): void {
    const hold = this.holding!;
    const { of } = hold;
    of.root.updateMatrixWorld(true);
    this.root.updateMatrixWorld(true);
    let any = hold.on;
    for (const h of hold.hands) {
      const his = h.his === 1 ? 'Right' : 'Left';
      const mine = h.mine === 1 ? 'Right' : 'Left';
      const [hisArm, hisFore, hisHand, neck] = [of.bones[`${his}Arm`], of.bones[`${his}ForeArm`], of.bones[`${his}Hand`], of.bones.neck];
      const [arm, fore, hand] = [this.bones[`${mine}Arm`], this.bones[`${mine}ForeArm`], this.bones[`${mine}Hand`]];
      if (!hisArm || !hisFore || !hisHand || !neck || !arm || !fore || !hand) continue;
      const yaw = of.root.rotation.y;
      const out = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(h.his); // from his middle to that side
      const ahead = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const at = new Vector3();
      const fingers = new Vector3();
      const palm = new Vector3();
      if (h.at === 'wrist') {
        // round his sleeve from outside, just above the hand
        hisFore.getWorldPosition(_a);
        hisHand.getWorldPosition(at);
        fingers.subVectors(at, _a).normalize();
        at.lerp(_a, 0.12).addScaledVector(out, 0.1);
        palm.copy(out).negate();
      } else {
        // from behind, on the top of his shoulder, at the stone
        neck.getWorldPosition(_a);
        hisArm.getWorldPosition(at);
        _a.y = at.y;
        at.lerp(_a, 0.35).addScaledVector(ahead, -0.1);
        at.y += 0.17;
        fingers.copy(ahead).setY(-0.15).normalize();
        palm.set(0, -1, 0).addScaledVector(ahead, 0.25);
      }
      arm.getWorldPosition(_a);
      fore.getWorldPosition(_b);
      hand.getWorldPosition(_c);
      const arms = _a.distanceTo(_b) + _b.distanceTo(_c) + 0.15;
      const near = hold.on && !of.prone && _a.distanceTo(at) < arms * 1.12;
      h.w = Math.max(0, Math.min(1, h.w + (near ? dt : -dt) * 2.5));
      if (h.w === 0) continue;
      any = true;
      const w = ease(h.w);
      // from how his arm hangs of itself, to there and back
      const along = _c.clone().sub(_b).normalize();
      const now = this.fingers?.holds(new Vector3(), 'palm', h.mine) ?? along.clone().multiplyScalar(0.15).add(_c);
      const mineYaw = this.root.rotation.y;
      const inward = new Vector3(Math.sin(mineYaw), 0, Math.cos(mineYaw)).multiplyScalar(-h.mine);
      at.lerpVectors(now, at, w);
      fingers.lerpVectors(along, fingers, w).normalize();
      palm.lerpVectors(inward, palm, w);
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      for (const b of [arm, fore]) this.changeBone(b, () => undefined); // (the next frame starts from the clip's own pose)
      this.root.updateMatrixWorld(true);
      this.reach(h.mine, at, fingers, palm);
    }
    if (!any) this.holding = null;
  }

  /** One frame of the prostration, on top of the standing pose. */
  private bowDown(dt: number): void {
    const p = this.prone!;
    const { bones, hips, frames: track } = bowTracks.get(this.look)!;
    p.t = Math.max(0, Math.min(BOW_SECONDS, p.t + (p.down ? dt : -dt * 1.2) * p.rate));
    // he turns to the west as he starts to kneel
    const turned = ease(Math.min(1, p.t / BOW_TURN));
    this.root.rotation.y = p.yaw + (this.bowYaw - p.yaw) * turned;
    const f = (p.t / BOW_SECONDS) * (track.length - 1);
    const a = track[Math.floor(f)];
    const b = track[Math.min(track.length - 1, Math.floor(f) + 1)];
    const k = f - Math.floor(f);
    // out of the way he stands idly, and back into it
    const w = ease(Math.min(1, p.t / 0.4));
    bones.forEach((n, i) => this.changeBone(this.bones[n], (q) => q.slerp(_bq.slerpQuaternions(a.bones[i], b.bones[i], k), w)));
    this.bones.Hips?.position.lerp(hips, w);
    this.frame.rotation.z = -(a.ang + (b.ang - a.ang) * k);
    this.frame.position.set((a.x + (b.x - a.x) * k) * this.size, (a.y + (b.y - a.y) * k) * this.size, 0);
    if (p.t === (p.down ? BOW_SECONDS : 0)) {
      const done = p.done;
      p.done = null;
      if (!p.down) {
        this.prone = null;
        this.frame.rotation.z = 0;
        this.frame.position.set(0, 0, 0);
        this.root.rotation.y = p.yaw;
        this.hands('relaxed');
      }
      done?.();
    }
  }

  /** How his fingers are held: relaxed, open and flat, or spread for the blessing. */
  hands(pose: HandPose): void {
    this.handPose = pose;
    this.closeHands();
  }

  /**
   * The fingers close round a stick he holds (a torch, a broom: `userData.grip` is how far up it),
   * lie flat on a cloth (`userData.flat`), and carry anything else on the palm.
   */
  private closeHands(): void {
    const grip = this.held?.userData.grip !== undefined;
    const flat = this.held?.userData.flat === true;
    const palm = !!this.held && !grip && !flat && !this.heldByBoth;
    if (this.arm && (this.arm.turns === HOLD_UP || this.arm.turns === HOLD_LEVEL)) this.arm.turns = palm ? HOLD_LEVEL : HOLD_UP;
    const under = this.heldBoth?.visible === true && this.heldBoth.userData.under !== undefined;
    this.fingers?.turn(palm || under ? 'up' : flat ? 'down' : 'in', under ? 'up' : 'in');
    const cradle = this.heldBoth?.visible ? (this.heldBoth.userData.cradle as Cradle | undefined) : undefined;
    if (cradle) {
      if (!this.fingers && (cradle.right?.closed || cradle.left?.closed)) this.giveHands();
      // a hand under the thing lies flat (curled fingers would go up through it); one at its side curls round it, or grips it
      const under = (g?: Grip): HandPose => (g?.closed ? 'grip' : g && g.palm[1] > 0.9 ? 'open' : 'relaxed');
      this.fingers?.setPose(under(cradle.right), under(cradle.left));
      return;
    }
    this.fingers?.setPose(grip ? 'grip' : flat ? 'open' : this.handPose, grip && this.heldByBoth ? 'grip' : this.handPose);
  }

  /** Both arms forward and bent, the hands a little apart at the chest (to hold or hand on a Sefer Torah). */
  holdBoth(on = true, reach = 0): void {
    if (on) this.play('Idle_Loop', 0.3);
    const f = 0.55 + reach * 0.5;
    this.arm = { up: this.arm?.up ?? 0, t: on ? 1 : 0, turns: [['RightArm', f, 0, 0.57], ['LeftArm', f, 0, -0.57], ['RightForeArm', 0.9 - reach * 0.5], ['LeftForeArm', 0.9 - reach * 0.5]] };
  }

  /** Give the body he wears hands with fingers, if it has none yet. */
  private giveHands(): void {
    if (this.handsOf.has(this.modelName)) return;
    const own = this.bodies.get(this.modelName)?.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
    if (!own) return;
    const h = new PersonHands(own, this.modelName, skinTint(this.modelName, this.faceSeed));
    this.handsOf.set(this.modelName, h);
    if (h.ok) this.fingers = h;
  }

  private leaning = false;
  private crown: Vector3 | null = null;
  /** Both palms down on the animal's head, side by side, the fingers forward, as far as he has bent to it. */
  private pressHands(up: number): void {
    const yaw = this.root.rotation.y;
    this.root.updateMatrixWorld(true);
    for (const side of [-1, 1] as const) {
      const hand = this.bones[side === 1 ? 'RightHand' : 'LeftHand'];
      if (!hand) continue;
      // (+X ahead of him, +Z to his right)
      _t.set(0, 0, side * 0.09).applyAxisAngle(_n.set(0, 1, 0), yaw).add(this.crown!);
      if (!this.fingers?.holds(_n, 'palm', side)) hand.getWorldPosition(_n);
      _t.lerp(_n, 1 - up);
      _fingers.set(0.95, -0.3, -side * 0.12).applyAxisAngle(_n.set(0, 1, 0), yaw).normalize();
      _palm.set(-0.3, -0.95, -side * 0.15).applyAxisAngle(_n, yaw);
      _palm.addScaledVector(_fingers, -_palm.dot(_fingers)).normalize();
      this.reach(side, _t, _fingers, _palm);
    }
  }

  /** His head folded away: the player's own body, seen from its eyes. Call each frame after afterAnimation. */
  foldHead(): void {
    for (const n of ['Head', 'neck']) this.bones[n]?.scale.setScalar(0.001);
  }

  /** Halfway between his hands, in the world. */
  handsMid(out: Vector3): Vector3 {
    const r = this.bones.RightHand;
    const l = this.bones.LeftHand;
    if (!r || !l) return this.root.getWorldPosition(out).setY(this.root.position.y + 2.3);
    this.root.updateMatrixWorld(true);
    r.getWorldPosition(out);
    return out.add(l.getWorldPosition(_hm)).multiplyScalar(0.5);
  }

  /** Bend the right arm up in front of the chest: a torch in the fist, or a bowl level on the palm. */
  holdUp(): void {
    this.play('Idle_Loop', 0.3); // from arms down at the sides, not folded
    this.arm = { up: 0, t: 1, turns: HOLD_UP };
  }

  update(dt: number, rest = false): void {
    if (!this.available) return;
    this.pickDetail();
    let speed = 0;
    if (this.glideTo && !this.prone) {
      const p = this.root.position;
      speed = Math.hypot(this.glideTo.x - p.x, this.glideTo.z - p.z) / Math.max(dt, 1e-3);
      p.copy(this.glideTo);
      this.glideTo = null;
    } else if (this.target && !this.prone) {
      const p = this.root.position;
      _v.set(this.target.x - p.x, 0, this.target.z - p.z);
      const d = _v.length();
      if (d < 0.05) {
        this.target = null;
        const r = this.resolve;
        this.resolve = null;
        r?.();
      } else {
        _v.multiplyScalar(1 / d);
        this.heading = Math.atan2(-_v.z, _v.x);
        // he sets off and stops little by little, waits for his body to turn round, and
        // doesn't keep to one speed like a machine: a little quicker, a little slower
        const facing = Math.max(0.1, Math.cos(this.heading - this.root.rotation.y));
        this.walked += dt;
        const own = 1 + 0.04 * Math.sin(this.walked * (0.9 + this.gait.ease * 0.6) + this.gait.phase * Math.PI * 2);
        let want = this.speed * own * facing * Math.min(1, 0.45 + d);
        // holding someone, he keeps level with him: as far from his own place as the other is from his
        const led = this.holding?.on ? this.holding.of : null;
        if (led?.target) {
          const behind = d - Math.hypot(led.target.x - led.root.position.x, led.target.z - led.root.position.z);
          want *= 1 + Math.max(-0.5, Math.min(0.5, behind * 2));
        }
        this.pace += (want - this.pace) * Math.min(1, dt * this.gait.quick);
        const step = Math.min(d, Math.max(0.3, this.pace) * dt);
        p.addScaledVector(_v, step);
        speed = step / Math.max(dt, 1e-3);
      }
      if (this.ground) {
        const g = this.ground(p.x, p.z);
        if (!Number.isNaN(g)) p.y = g;
      }
    }
    if (this.heading !== null && !this.prone) {
      const turn = this.heading - this.root.rotation.y;
      const left = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.root.rotation.y += left * Math.min(1, dt * 8);
      if (!this.target && Math.abs(left) < 0.01) this.heading = null;
    }
    this.moving = speed > 0.05;
    if (!this.moving) this.pace *= Math.max(0, 1 - dt * 6);
    this.walk?.set(speed);
    this.lastSpeed = speed;
    if (rest && !this.fresh) this.owed += dt;
    else this.moveBody(dt);
  }

  /**
   * Something held in both hands (`userData.cradle`): it is kept in front of his chest, and both
   * arms are bent to reach it, so the palms really touch it whatever his build and while he walks.
   * While he stoops to take it up or set it down it follows his hands instead.
   */
  private cradle(thing: Object3D, c: Cradle, dt: number): void {
    const w = this.labour;
    const stooping = !!w && !c.rub;
    this.cradled += ((stooping ? 0 : 1) - this.cradled) * (c.rub || c.atOnce ? 1 : Math.min(1, dt * 5));
    this.root.updateMatrixWorld(true);
    this.root.localToWorld(_t.set(...c.at).multiplyScalar(this.size));
    if (this.cradled < 0.999) _t.lerp(this.handsMid(_n), 1 - this.cradled);
    _thingQ.copy(this.root.quaternion);
    const lips = c.lips ? this.lipsOf.get(this.modelName) : null;
    if (lips && this.bones.Head) {
      _t.lerp(this.bones.Head.localToWorld(_n.copy(lips)), c.lips!);
      // and it points where his face does
      this.bones.Head.getWorldQuaternion(_hq).multiply(_q.copy(this.headRest).invert());
      _thingQ.slerp(_hq, c.lips!);
    }
    thing.position.copy(_t);
    _thingQ.multiply(_q.setFromAxisAngle(_n.set(0, 0, 1), c.tilt ?? 0));
    let right = c.right;
    if (c.rub) {
      // the right palm goes round the side over the cloth, and a little up and down
      const { top, bottom, height } = c.rub;
      const phase = w ? (w.t / w.period) * Math.PI * 2 : 0;
      const round = 0.05 + Math.sin(phase) * 0.35;
      const up = Math.cos(phase) * 0.02;
      const r = bottom + (top - bottom) * (0.5 + up / height) + 0.055; // (room for the cloth and the thumb)
      const [s, k] = [Math.sin(round), Math.cos(round)];
      right = { at: [s * r, up, k * r], fingers: [k, 0, -s], palm: [-s * height, top - bottom, -k * height] }; // straight onto the slanting side
      const cloth = thing.getObjectByName('cloth');
      if (cloth) cloth.rotation.y = round + Math.PI / 2;
    }
    for (const [side, g] of [[-1, c.left], [1, right]] as const) {
      if (!g) continue;
      _palm.set(...g.palm).normalize();
      _fingers.set(...g.fingers);
      _fingers.addScaledVector(_palm, -_fingers.dot(_palm)).normalize(); // at right angles to the palm
      this.reach(side, _t.set(...g.at).applyQuaternion(_thingQ).add(thing.position), _fingers.applyQuaternion(_thingQ), _palm.applyQuaternion(_thingQ));
      if (g.closed) this.followArm(side, g, thing.position);
    }
    thing.quaternion.copy(_thingQ).multiply(_q.setFromAxisAngle(_n.set(0, 1, 0), -Math.PI / 2)); // its own +Z faces him
  }
  /**
   * A fist can close round a tube from any side: turn it round the tube, and lean it a little along
   * it, until the hand goes on from the forearm, so that the wrist isn't broken at the sleeve.
   */
  private followArm(side: 1 | -1, g: Grip, from: Vector3): void {
    const fore = this.bones[side === 1 ? 'RightForeArm' : 'LeftForeArm'];
    const hand = this.bones[side === 1 ? 'RightHand' : 'LeftHand'];
    if (!fore || !hand) return;
    const tube = new Vector3(1, 0, 0).applyQuaternion(_thingQ);
    const spin = new Quaternion();
    // (as the hand turns the elbow moves too: twice settles it)
    for (let i = 0; i < 2; i++) {
      const along = hand.getWorldPosition(new Vector3()).sub(fore.getWorldPosition(_b)).normalize();
      const lean = Math.asin(Math.max(-1, Math.min(1, along.dot(tube))));
      const across = along.addScaledVector(tube, -along.dot(tube));
      if (across.lengthSq() < 0.01) return; // the arm lies along the tube: any side is as good
      across.normalize();
      _fingers.set(...g.fingers).applyQuaternion(_thingQ);
      spin.setFromAxisAngle(tube, Math.atan2(_n.crossVectors(_fingers, across).dot(tube), _fingers.dot(across)));
      _palm.set(...g.palm).applyQuaternion(_thingQ).applyQuaternion(spin);
      const most = Math.max(-0.6, Math.min(0.6, lean));
      _fingers.copy(across).multiplyScalar(Math.cos(most)).addScaledVector(tube, Math.sin(most));
      this.reach(side, _t.set(...g.at).applyQuaternion(_thingQ).applyQuaternion(spin).add(from), _fingers, _palm);
    }
  }
  /** 1: what he cradles is before his chest; 0: it follows his hands. */
  private cradled = 0;

  /** Bend an arm so that the palm comes to `at`, the hand laid with its fingers and palm facing as given (all in the world). */
  private reach(side: 1 | -1, at: Vector3, fingers: Vector3, palm: Vector3): void {
    const name = side === 1 ? 'Right' : 'Left';
    const arm = this.bones[`${name}Arm`];
    const fore = this.bones[`${name}ForeArm`];
    const hand = this.bones[`${name}Hand`];
    if (!arm || !fore || !hand) return;
    // the palm isn't at the wrist, and moves a little as the arm turns: a few rounds settle it
    for (let i = 0; i < 3; i++) {
      this.fingers?.aim(side, fingers, palm);
      arm.getWorldPosition(_a);
      fore.getWorldPosition(_b);
      hand.getWorldPosition(_c);
      const upper = _a.distanceTo(_b);
      const lower = _b.distanceTo(_c);
      // where the wrist has to be (the light copy's hand has no palm to ask: it goes on from the arm)
      if (!this.fingers?.holds(_n, 'palm', side)) _n.subVectors(_c, _b).setLength(0.15).add(_c);
      const wrist = _c.add(at).sub(_n);
      const d = _n.subVectors(wrist, _a);
      const dist = Math.min(d.length(), (upper + lower) * 0.999);
      d.normalize();
      // the elbow hangs down, a little out from his side
      const along = (upper * upper - lower * lower + dist * dist) / (2 * dist);
      const yaw = this.root.rotation.y;
      _d.set(-0.25, -1, side * 0.45).applyAxisAngle(_f.set(0, 1, 0), yaw);
      _d.addScaledVector(d, -_d.dot(d)).normalize();
      const elbow = _d.multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along))).addScaledVector(d, along).add(_a);
      d.multiplyScalar(dist).add(_a); // the wrist, as far as the arm goes
      this.swing(arm, _f.subVectors(_b, _a), _hp.subVectors(elbow, _a));
      fore.getWorldPosition(_b);
      hand.getWorldPosition(_c);
      this.swing(fore, _f.subVectors(_c, _b), _hp.subVectors(d, _b));
    }
    this.fingers?.aim(side, fingers, palm);
    // the next frame undoes this together with the arm's own turn (see addTurns)
    for (const b of [arm, fore]) this.armBase.get(b)?.post.copy(b.quaternion);
  }

  /** Turn a bone in the world so that what pointed along `from` points along `to`. */
  private swing(b: Bone, from: Vector3, to: Vector3): void {
    _q.setFromUnitVectors(from.normalize(), to.normalize());
    b.getWorldQuaternion(_hq).premultiply(_q);
    b.quaternion.copy(b.parent!.getWorldQuaternion(_pq).invert().multiply(_hq));
    b.updateMatrixWorld(true);
  }

  /**
   * A man bends at the hips, his back nearly straight; a rig bent only along its spine gets a
   * hump. So of a forward bend past a slight stoop most is given to the hips, and the rest is
   * spread evenly along the spine. The upper body leans as far as it was asked to. The legs stay
   * under him: the feet where they are, the hips a little back, so that he keeps his balance.
   */
  private fromHips(turns: [string, number, number?, number?][], up: number): [string, number, number?, number?][] {
    const bend = turns.reduce((s, [n, x]) => s + (SPINE.includes(n) ? x : 0), 0);
    const hip = Math.max(0, bend - STOOP) * AT_HIPS;
    const { Hips: hips, LeftUpLeg: lt, RightUpLeg: rt, LeftFoot: lf, RightFoot: rf } = this.bones;
    if (!hips?.parent || !lt || !rt || !lf || !rf) return turns;
    // as the clip has them, without last frame's bend
    for (const b of [hips, lt, rt, lf, rf]) this.undo(b);
    const a = hip * up;
    if (a < 0.001) return turns;
    this.root.updateMatrixWorld(true);
    const legs = [lt, rt, lf, rf].map((b) => ({ b, q: b.getWorldQuaternion(new Quaternion()) }));
    const mid = (p: Bone, q: Bone, out: Vector3) => p.getWorldPosition(out).add(q.getWorldPosition(_hm)).multiplyScalar(0.5);
    const top = mid(lt, rt, new Vector3());
    const leg = top.clone().sub(mid(lf, rf, new Vector3()));
    // about his left-to-right line: forward for the hips, a little back for the legs, on the feet
    const across = new Vector3(0, 0, -1).applyAxisAngle(_n.set(0, 1, 0), this.root.rotation.y);
    const back = new Quaternion().setFromAxisAngle(across, -Math.sin(a) * 0.15);
    const keep = (b: Bone, q: Quaternion) => {
      const pre = b.quaternion.clone();
      b.quaternion.copy(b.parent!.getWorldQuaternion(_pq).invert().multiply(q));
      b.updateMatrixWorld(true);
      this.armBase.set(b, { pre, post: b.quaternion.clone() });
    };
    keep(hips, new Quaternion().setFromAxisAngle(across, a).multiply(hips.getWorldQuaternion(new Quaternion())));
    const pre = hips.position.clone();
    top.add(leg.clone().applyQuaternion(back).sub(leg)).sub(mid(lt, rt, new Vector3())); // how far the hips have to move
    hips.position.copy(hips.parent.worldToLocal(hips.getWorldPosition(new Vector3()).add(top)));
    this.hipsAt = { pre, post: hips.position.clone() };
    hips.updateMatrixWorld(true);
    legs.forEach(({ b, q }, i) => keep(b, i < 2 ? back.clone().multiply(q) : q));
    const each = (bend - hip) / SPINE.length;
    return [
      ...SPINE.map((n): [string, number, number?, number?] => {
        const t = turns.find((o) => o[0] === n);
        return [n, each, t?.[2], t?.[3]];
      }),
      ...turns.filter(([n]) => !SPINE.includes(n)),
    ];
  }
  /** The hips' own place by the clip, and where the bend put them. */
  private hipsAt: { pre: Vector3; post: Vector3 } | null = null;

  /** Turn bones on top of the clip's pose, by `up` (0..1) of each turn. */
  private addTurns(asked: [string, number, number?, number?][], up: number): void {
    for (const [n, x, y = 0, z = 0] of this.fromHips(asked, up)) this.changeBone(this.bones[n], (q) => q.multiply(_bq.setFromEuler(new Euler(x * up, y * up, z * up))));
  }

  /** Turn a bone from the clip's pose of this frame. */
  private changeBone(b: Bone | undefined, change: (q: Quaternion) => void): void {
    if (!b) return;
    // The clip doesn't always write the arm again each frame (a paused, unchanged pose), so
    // undo last frame's turn when the bone still holds it; otherwise turns pile up and the
    // arm spins round. Then turn from the clip's own pose.
    this.undo(b);
    const pre = b.quaternion.clone();
    change(b.quaternion);
    this.armBase.set(b, { pre, post: b.quaternion.clone() });
  }

  /** A bone back as the clip left it, if it still holds last frame's turn. */
  private undo(b: Bone): void {
    const k = this.armBase.get(b);
    if (k && b.quaternion.equals(k.post)) b.quaternion.copy(k.pre);
    this.armBase.delete(b);
  }

  /** After the walk clip has run this frame: the raised arm goes on top of it. */
  afterAnimation(dt: number): void {
    this.moveMouth(dt);
    const hips = this.bones.Hips;
    if (this.hipsAt && hips?.position.equals(this.hipsAt.post)) hips.position.copy(this.hipsAt.pre);
    this.hipsAt = null;
    if (!this.moving && !this.mixer) for (const [b, q] of this.legs) b.quaternion.copy(q);
    if (this.prone) {
      // whatever he was doing waits; what he held he sets down on the ground beside him
      const { t } = this.prone;
      this.bowDown(dt);
      if (t > 0.8) {
        // his hands are empty now
        this.fingers?.turn('in');
        this.fingers?.setPose('open');
      } else this.closeHands();
      this.fingers?.update();
      const r = this.root;
      const y = r.rotation.y;
      const down = ease(Math.min(1, t / 1.2));
      for (const [o, side] of [[this.held, -1.35], [this.heldBoth, 1.35]] as const) {
        if (!o) continue;
        let from = this.setDown.get(o);
        if (!from) this.setDown.set(o, (from = { at: r.worldToLocal(o.position.clone()), turn: o.quaternion.clone() }));
        _v.set(-Math.sin(y) * side, 0.12, -Math.cos(y) * side).add(r.position);
        o.position.copy(r.localToWorld(_hm.copy(from.at))).lerp(_v, down);
        if (o === this.held) _q.setFromEuler(new Euler(0, y, Math.PI / 2));
        else _q.setFromEuler(new Euler(0, y - Math.PI / 2, 0));
        o.quaternion.slerpQuaternions(from.turn, _q, down);
      }
      return;
    }
    if (this.setDown.size) this.setDown.clear();
    const w = this.labour;
    if (w) {
      w.t += dt;
      const k = (lag = 0) => 0.5 - 0.5 * Math.cos(((w.t / w.period - lag) % 1) * Math.PI * 2);
      this.arm = { up: 1, t: 1, turns: w.motion.map((m) => [m.bone, m.base + m.swing * k(m.lag), (m.twist ?? 0) * (k(m.lag) * 2 - 1), m.inward ?? 0] as [string, number, number, number]) };
    }
    const a = this.arm;
    if (a) {
      a.up += (a.t - a.up) * Math.min(1, dt * 6);
      this.addTurns(a.turns, a.up);
    }
    const breath = (this.heldBoth?.userData.cradle as Cradle | undefined)?.body;
    if (breath) this.addTurns(breath, 1);
    this.closeHands();
    this.fingers?.update();
    this.lookAtEyes(dt);
    if (this.holding) this.keepHold(dt);
    if (this.crown && a) {
      if (a.t || a.up > 0.02) this.pressHands(a.up);
      else this.crown = null;
    }
    const cradle = this.heldBoth?.userData.cradle as Cradle | undefined;
    if (this.heldBoth && cradle) {
      if (this.heldBoth.visible) this.cradle(this.heldBoth, cradle, dt);
      else this.cradled = 0;
    } else if (this.heldBoth) {
      this.handsMid(this.heldBoth.position);
      const under = this.heldBoth.userData.under as number | undefined; // lying on both palms: how far its underside is below its origin
      if (under !== undefined && this.fingers?.holds(this.heldBoth.position, 'palm') && this.fingers.holds(_hm, 'palm', -1)) {
        this.heldBoth.position.add(_hm).multiplyScalar(0.5);
        this.heldBoth.position.y += under;
      } else this.heldBoth.position.y -= (this.heldBoth.userData.drop as number | undefined) ?? 0.18; // the hands hold it a little above its middle
      this.heldBoth.rotation.set(0, this.root.rotation.y - Math.PI / 2, 0);
    }
    if (this.pins.size) this.keepPins(dt);
    const hand = this.held && this.bones.RightHand;
    if (this.held && this.heldByBoth) {
      this.root.updateMatrixWorld(true);
      if (!this.fingers?.holds(this.held.position, 'fist')) this.handsMid(this.held.position);
    }
    else if (hand) {
      this.root.updateMatrixWorld(true);
      const grip = this.held!.userData.grip as number | undefined; // how far up the stick he holds it
      if (this.fingers?.holds(this.held!.position, grip === undefined ? 'palm' : 'fist')) {
        this.held!.position.y -= grip ?? (this.held!.userData.flat ? 0.02 : 0);
        return;
      }
      hand.getWorldPosition(this.held!.position);
      // the fist closes a hand's width past the wrist, a little way up the stick
      const yaw = this.root.rotation.y;
      this.held!.position.x += Math.cos(yaw) * 0.24;
      this.held!.position.z -= Math.sin(yaw) * 0.24;
      this.held!.position.y -= 0.36;
    }
  }
}

/** Those among them who bow down when the people in the courts bow (the Kohanim at work in the Azara). */
export const bowers = new Set<Person>();
/** Everyone who moves; call `updatePeople` once a frame after `updateModelAnimations`. */
export const people = new Set<Person>();
export function addPerson(p: Person): Person {
  people.add(p);
  return p;
}
export function updatePeople(dt: number): void {
  tickMotion(dt);
  frameNo++;
  keepNear();
  for (const p of people) p.frameUpdate(dt, frameNo);
}
export function afterPeopleAnimation(dt: number): void {
  look();
  for (const p of people) p.frameAfter(dt);
}

/** For tuning poses in the console: re-bake a pose after editing POSE_TUNING. */
export function rebake(pose: Pose, look: Look = looksFor('kohen')[0]): BufferGeometry | null {
  baked.delete(`${look}:${pose}`);
  return posed(pose, look);
}
