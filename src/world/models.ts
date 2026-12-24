import { AnimationClip as Clip, AnimationMixer, Box3, Group, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack, type AnimationClip, type AnimationAction, type Bone, type KeyframeTrack, type Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { retry } from '../engine/retry';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Generated or scanned models (public/models/<name>.glb, made by scripts/meshy.py).
 * `yaw` turns the file so it faces +X (its long axis along X for logs and tools);
 * `height` is the size `model()` gives it, in amot. `modelBox()` stretches it to an
 * exact box instead (for things whose measurements are fixed, like the loaves).
 */
export const MODELS = {
  lamb: { height: 1.5, yaw: Math.PI }, // a yearling lamb: ~1 amah at the back, ~1.5 to the top of the head (~72 cm)
  ayil: { height: 2.1, yaw: (Math.PI * 3) / 4 }, // a grown ram in its second year or older, fat-tailed with curled horns, ~80 cm at the back (rigged; stands at 45 degrees in the file, its neck set straight by scripts/straighten.mjs)
  firewood: { height: 0.5, yaw: 0 }, // one split log; the ma'arachah sizes each with modelBox
  lechem: { height: 7 / 24, yaw: Math.PI / 2 }, // one loaf of the Lechem HaPanim, its folded-up ends at -z and +z (scripts/lechem.py; sized with modelBox)
  machta: { height: 0.2, yaw: Math.PI }, // the silver fire pan (sized by length in tool-models)
  olive: { height: 9, yaw: 0 }, // an old olive tree, ~4.5 m
  jar: { height: 1.8, yaw: 0 },
  // the parts of the korban after the shechitah (Tamid 4:3), sized by modelBox in scenario/models.ts
  'meat-head': { height: 0.3, yaw: Math.PI / 2 },
  'meat-leg': { height: 0.22, yaw: 0 },
  'meat-ribs': { height: 0.22, yaw: 0 },
  'meat-tail': { height: 0.26, yaw: Math.PI / 2 },
  kiyor: { height: 3, yaw: 0, tint: 0xdcae88 }, // the bronze Kiyor with its 12 spouts; its texture came out gold, warm it toward copper // a clay storage jar for oil or wine
  // people (Meshy, rigged): three Kohanim of different ages, a man and a woman of Yisrael, each
  // with a light copy for crowds (scripts/lod.mjs); they move with peopleClip's motions
  // A man stands about 3.6 amot (1.73 m) with his mitznefet; the boy 3.1
  'kohen-elder': { height: 3.6, yaw: Math.PI / 2 },
  'kohen-mid': { height: 3.72, yaw: Math.PI / 2 },
  'kohen-young': { height: 3.66, yaw: Math.PI / 2 },
  'yisrael-man': { height: 3.6, yaw: Math.PI / 2 },
  'yisrael-woman': { height: 3.4, yaw: Math.PI / 2 },
  // more men of Yisrael for the crowds (2026-12-21): a young man, an old man and a boy, barefoot
  // as on Har HaBayit (Berachot 9:5)
  'yisrael-young': { height: 3.6, yaw: Math.PI / 2 },
  'yisrael-old': { height: 3.5, yaw: Math.PI / 2 },
  'yisrael-boy': { height: 3.1, yaw: Math.PI / 2 },
  'kohen-elder-lod': { height: 3.6, yaw: Math.PI / 2 },
  'kohen-mid-lod': { height: 3.72, yaw: Math.PI / 2 },
  'kohen-young-lod': { height: 3.66, yaw: Math.PI / 2 },
  'yisrael-man-lod': { height: 3.6, yaw: Math.PI / 2 },
  'yisrael-woman-lod': { height: 3.4, yaw: Math.PI / 2 },
  'yisrael-young-lod': { height: 3.6, yaw: Math.PI / 2 },
  'yisrael-old-lod': { height: 3.5, yaw: Math.PI / 2 },
  'yisrael-boy-lod': { height: 3.1, yaw: Math.PI / 2 },
  menorah: { height: 3, yaw: 0, asBuilt: true }, // made in Blender in amot, already in its place (scripts/menorah.py)
  // the vessels the player holds, the same way (scripts/tools.py)
  kuz: { height: 0.47, yaw: 0, asBuilt: true },
  kaf: { height: 0.13, yaw: 0, asBuilt: true },
  mizrak: { height: 0.21, yaw: 0, asBuilt: true },
  chatzotzrah: { height: 0.26, yaw: 0, asBuilt: true },
  // a man's right hand in each pose, for the people near you and the player's own (scripts/hands.py); used through scenario/hands.ts
  hands: { height: 0.2, yaw: 0, asBuilt: true },
  // the golden garments of the Kohen Gadol, cut to the kohen-elder (scripts/bigdei_kehuna.py); worn in scenario/kohen-gadol.ts
  'bigdei-zahav': { height: 3, yaw: 0, asBuilt: true },
  kohen: { height: 3.66, yaw: Math.PI / 2 }, // the player's body: a young Kohen, eyes at EYE_HEIGHT (rigged, faces +Z in the file)
  par: { height: 2.9, yaw: Math.PI / 2 }, // a young bull, ~1.3 m at the shoulder (rigged, faces +Z in the file): the Kohen Gadol's par on Yom Kippur
  seir: { height: 2, yaw: Math.PI / 2 }, // a he-goat, ~0.8 m at the shoulder (rigged, faces +Z): the goats of Yom Kippur
  'kohen-lod': { height: 3.66, yaw: Math.PI / 2 }, // the same Kohen at 1,800 triangles, for crowds (scripts/lod.mjs)
} as const satisfies Record<string, { height: number; yaw: number; tint?: number; asBuilt?: boolean }>;

export type ModelName = keyof typeof MODELS;

/** Each loaded model: turned to face +X, centred, standing on y=0, at its file's own scale. */
const loaded = new Map<ModelName, { obj: Object3D; size: Vector3; clips: AnimationClip[]; skinned: boolean }>();

/**
 * Load every model that exists. Missing or broken files are skipped (callers fall back to code-built ones).
 * Resolves with how many files are there but didn't arrive.
 */
export async function loadModels(onProgress?: (fraction: number) => void): Promise<number> {
  let failed = 0;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const base = `${import.meta.env.BASE_URL}models/`;
  const names = Object.keys(MODELS) as ModelName[];
  // each file's share of the download, by its size (from the HEAD request) once known
  const bytes = new Map<ModelName, { got: number; size: number }>(names.map((n) => [n, { got: 0, size: 0 }]));
  const report = () => {
    if (!onProgress) return;
    let got = 0;
    let size = 0;
    for (const b of bytes.values()) {
      got += b.got;
      size += b.size;
    }
    const sized = [...bytes.values()].every((b) => b.size > 0);
    onProgress(sized && size > 0 ? got / size : 0);
  };
  const finish = (name: ModelName) => {
    const b = bytes.get(name)!;
    b.size ||= 1;
    b.got = b.size;
    report();
  };
  await Promise.all([
    ...names.map(async (name) => {
      try {
        const res = await retry(async () => {
          const r = await fetch(base + name + '.glb', { method: 'HEAD' });
          if (r.status >= 500) throw new Error(`${name}: ${r.status}`);
          return r;
        });
        if (!res.ok || !(res.headers.get('content-type') ?? '').match(/gltf|octet|binary/)) return;
        bytes.get(name)!.size = Number(res.headers.get('content-length')) || 1;
        report();
        const gltf = await retry(() => loader.loadAsync(base + name + '.glb', (e) => {
          const b = bytes.get(name)!;
          if (e.total && b.size <= 1) b.size = e.total;
          b.got = Math.min(e.loaded, b.size);
          report();
        }));
        const spec: { yaw: number; tint?: number; asBuilt?: boolean } = MODELS[name];
        loaded.set(name, { ...normalise(gltf.scene, spec.yaw, spec.tint, gltf.animations.length > 0, spec.asBuilt), clips: gltf.animations, skinned: hasSkin(gltf.scene) });
      } catch (e) {
        failed++;
        console.warn(`model ${name} not loaded`, e);
      } finally {
        finish(name);
      }
    }),
    loadPeopleClips(base),
  ]);
  return failed;
}

/**
 * People's motions: Quaternius's CC0 Universal Animation Library (quaternius.com), measured by
 * scripts/retarget.mjs as each bone's turn away from the library's rest pose, frame by frame.
 * peopleClip() makes a clip of it for one of our rigged people: their rest pose (arms down)
 * differs from the library's (a T-pose), so each bone is first turned onto the library's rest
 * direction, then turned as the library's bone turns.
 */
interface Motions {
  restDirs: Record<string, Record<string, [number, number, number]>>;
  clips: { name: string; duration: number; times: number[]; bones: Record<string, number[]>; hips: number[]; src: number }[];
}
let motions: Motions | null = null;
async function loadPeopleClips(base: string): Promise<void> {
  try {
    const res = await retry(() => fetch(base + 'people-motions.json'));
    if (res.ok) motions = (await res.json()) as Motions;
  } catch (e) {
    console.warn('people motions not loaded', e);
  }
}

const CHILD: Record<string, string> = {
  Hips: 'Spine02', Spine02: 'Spine01', Spine01: 'Spine', Spine: 'neck', neck: 'Head',
  LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand',
  RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase',
  RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase',
};
// The head keeps its own rest (no correction): both rests hold it upright and looking ahead, and
// taking the neck's correction tipped every head down (the user saw everyone looking at the floor).
const FOLLOWS: Record<string, string> = { LeftHand: 'LeftForeArm', RightHand: 'RightForeArm', LeftToeBase: 'LeftFoot', RightToeBase: 'RightFoot' };
const peopleClips = new Map<string, AnimationClip | null>();

/** One of the people's motions (e.g. 'Idle_Loop') for a rigged person model, or null. */
export function peopleClip(name: string, who: ModelName = 'kohen'): AnimationClip | null {
  const key = `${who}:${name}`;
  if (peopleClips.has(key)) return peopleClips.get(key)!;
  const c = motions?.clips.find((m) => m.name === name);
  const m = loaded.get(who);
  // the file's own scene, inside the turned group normalise() put it in
  const scene = m?.obj.children[0]?.children[0];
  let clip: AnimationClip | null = null;
  if (c && motions && scene) {
    scene.updateMatrixWorld(true);
    const inv = new Quaternion().copy(scene.getWorldQuaternion(new Quaternion())).invert();
    const toScene = new Matrix4().copy(scene.matrixWorld).invert();
    const bones: Record<string, Bone> = {};
    scene.traverse((o) => {
      if ((o as Bone).isBone) bones[o.name] = o as Bone;
    });
    const rest: Record<string, Quaternion> = {};
    for (const n in bones) rest[n] = inv.clone().multiply(bones[n].getWorldQuaternion(new Quaternion()));
    const at = (n: string) => bones[n].getWorldPosition(new Vector3()).applyMatrix4(toScene);
    const dirs = motions.restDirs[String(c.src)] ?? {};
    const align: Record<string, Quaternion> = {};
    for (const n of Object.keys(c.bones)) {
      const ch = CHILD[n];
      const d = dirs[n];
      align[n] = ch && d && bones[n] && bones[ch] ? new Quaternion().setFromUnitVectors(at(ch).sub(at(n)).normalize(), new Vector3(...d)) : new Quaternion();
    }
    for (const [b, p] of Object.entries(FOLLOWS)) if (align[p]) align[b] = align[p].clone();
    const names = Object.keys(c.bones).filter((n) => bones[n]);
    const tracks: KeyframeTrack[] = [];
    const out: Record<string, number[]> = Object.fromEntries(names.map((n) => [n, []]));
    const world: Record<string, Quaternion> = {};
    const d = new Quaternion();
    for (let f = 0; f < c.times.length; f++) {
      for (const n of names) {
        const q = c.bones[n];
        d.set(q[f * 4], q[f * 4 + 1], q[f * 4 + 2], q[f * 4 + 3]);
        world[n] = d.clone().multiply(align[n]).multiply(rest[n]);
      }
      for (const n of names) {
        const par = bones[n].parent!;
        const pw = world[par.name] ?? inv.clone().multiply(par.getWorldQuaternion(new Quaternion()));
        out[n].push(...pw.clone().invert().multiply(world[n]).toArray());
      }
    }
    for (const n of names) tracks.push(new QuaternionKeyframeTrack(`${n}.quaternion`, c.times, out[n]));
    // the hips go down to sit or kneel, as far below standing as the library's do
    const hips = bones.Hips;
    if (hips && hips.parent) {
      const h0 = hips.position.clone();
      const standY = at('Hips').y;
      const scale = h0.y / (standY || 1); // the hips' own units per scene unit, along their parent's up
      tracks.push(new VectorKeyframeTrack('Hips.position', c.times, c.hips.flatMap((k) => [h0.x, h0.y + (k - 1) * standY * scale, h0.z])));
    }
    clip = new Clip(name, c.duration, tracks);
  }
  peopleClips.set(key, clip);
  return clip;
}

function hasSkin(o: Object3D): boolean {
  let s = false;
  o.traverse((c) => (s ||= (c as { isSkinnedMesh?: boolean }).isSkinnedMesh === true));
  return s;
}

function normalise(scene: Object3D, yaw: number, tint?: number, animated = false, asBuilt = false): { obj: Object3D; size: Vector3 } {
  const turned = new Group();
  turned.add(scene);
  turned.rotation.y = yaw;
  turned.updateMatrixWorld(true);
  const box = new Box3().setFromObject(turned);
  const c = box.getCenter(new Vector3());
  if (!asBuilt) turned.position.set(-c.x, -box.min.y, -c.z);
  scene.traverse((o) => {
    // the file's node names mean nothing here, and unnamed meshes can be merged with
    // their neighbours (see engine/merge-static); animated models keep them (bone names)
    if (!animated) o.name = '';
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const mat = m.material as MeshStandardMaterial;
    // AI textures often bake in a little light; keep reflections modest so it sits with the stone
    if (mat?.isMeshStandardMaterial && mat.metalness < 0.5) mat.envMapIntensity = 0.8;
    if (mat?.isMeshStandardMaterial && tint !== undefined) mat.color.setHex(tint); // multiplies the texture
  });
  const obj = new Group();
  obj.add(turned);
  return { obj, size: box.getSize(new Vector3()) };
}

function copy(name: ModelName, sx: number, sy: number, sz: number): Group | null {
  const m = loaded.get(name);
  if (!m) return null;
  const inner = m.skinned ? cloneSkinned(m.obj) : m.obj.clone(true);
  inner.scale.set(sx, sy, sz);
  const g = new Group();
  g.add(inner);
  return g;
}

/** Whether a model loaded. */
export function hasModel(name: ModelName): boolean {
  return loaded.has(name);
}

/** A new copy (geometry and materials shared) at its catalogue height, or null if it isn't available. */
export function model(name: ModelName): Group | null {
  const m = loaded.get(name);
  if (m && 'asBuilt' in MODELS[name]) return copy(name, 1, 1, 1);
  return m ? copy(name, ...(Array(3).fill(MODELS[name].height / m.size.y) as [number, number, number])) : null;
}

/** A copy scaled uniformly so its length along X is `length` amot. */
export function modelByLength(name: ModelName, length: number): Group | null {
  const m = loaded.get(name);
  return m ? copy(name, length / m.size.x, length / m.size.x, length / m.size.x) : null;
}

/** A copy stretched to exactly x × y × z amot (standing on y=0, centred). */
export function modelBox(name: ModelName, x: number, y: number, z: number): Group | null {
  const m = loaded.get(name);
  return m ? copy(name, x / m.size.x, y / m.size.y, z / m.size.z) : null;
}

const mixers = new Map<AnimationMixer, (dt: number) => void>();

/**
 * A model's walking clip, driven by how fast it moves. Call set(speed) whenever the speed
 * changes (calling it every frame is fine too); at 0 the animal or person settles into
 * standing on its own, even if set() is not called again.
 */
export function walkCycle(name: ModelName, obj: Object3D, stride = 2.4, o: { alwaysOn?: boolean; restWhenStill?: boolean } = {}): { set(speed: number): void; stop(): void } | null {
  const clip = loaded.get(name)?.clips.find((c) => /walk/i.test(c.name)) ?? loaded.get(name)?.clips[0];
  if (!clip) return null;
  const mixer = new AnimationMixer(obj);
  const action: AnimationAction = mixer.clipAction(clip).setLoop(LoopRepeat, Infinity);
  action.play();
  action.weight = o.alwaysOn ? 1 : 0;
  action.timeScale = 0;
  let weight = 0;
  let target = 0;
  let pace = 0;
  const tick = (dt: number) => {
    if (o.alwaysOn) return;
    // ease in and out of the stride over about a fifth of a second
    weight += (target - weight) * Math.min(1, dt * 10);
    if (target === 0 && weight < 0.02) {
      // standing: back to the rest pose, clock stopped
      weight = 0;
      action.time = 0;
      action.timeScale = 0;
    } else action.timeScale = target ? pace : pace * weight;
    action.weight = weight;
  };
  mixers.set(mixer, tick);
  return {
    stop() {
      mixers.delete(mixer);
    },
    set(speed: number) {
      if (o.alwaysOn) {
        // stay in the clip's pose (arms down) and just stop the clock when standing
        action.weight = 1;
        action.timeScale = speed > 0.05 ? Math.max(0.3, speed / stride) : 0;
        if (o.restWhenStill && speed <= 0.05) action.time = 0; // back to the arms-down frame
        return;
      }
      target = speed > 0.05 ? 1 : 0;
      // the clip covers about one stride at normal pace
      if (target) pace = Math.max(0.3, speed / stride);
    },
  };
}

/** Advance every walk cycle (call once a frame). */
export function updateModelAnimations(dt: number): void {
  for (const [m, tick] of mixers) {
    tick(dt);
    m.update(dt);
  }
}

/** The animation clips that came with a model (empty if none or not loaded). */
export function modelClips(name: ModelName): AnimationClip[] {
  return loaded.get(name)?.clips ?? [];
}
