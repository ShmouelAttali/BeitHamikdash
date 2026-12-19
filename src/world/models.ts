import { AnimationMixer, Box3, Group, LoopRepeat, Mesh, MeshStandardMaterial, Vector3, type AnimationClip, type AnimationAction, type Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Generated or scanned models (public/models/<name>.glb, made by scripts/meshy.py).
 * `yaw` turns the file so it faces +X (its long axis along X for logs and tools);
 * `height` is the size `model()` gives it, in amot. `modelBox()` stretches it to an
 * exact box instead (for things whose measurements are fixed, like the loaves).
 */
export const MODELS = {
  lamb: { height: 1.5, yaw: Math.PI }, // a yearling lamb: ~1 amah at the back, ~1.5 to the top of the head (~72 cm)
  firewood: { height: 0.5, yaw: 0 }, // one split log; the ma'arachah sizes each with modelBox
  lechem: { height: 7 / 24, yaw: Math.PI / 2, tint: 0xd8a070 }, // its texture came out pale: warm it toward baked crust // one loaf of the Lechem HaPanim (sized with modelBox)
  machta: { height: 0.2, yaw: Math.PI }, // the silver fire pan (sized by length in tool-models)
  olive: { height: 9, yaw: 0 }, // an old olive tree, ~4.5 m
  jar: { height: 1.8, yaw: 0 }, // a clay storage jar for oil or wine
  kohen: { height: 3.05, yaw: Math.PI / 2 }, // the player's body: a young Kohen, eyes at EYE_HEIGHT (rigged, faces +Z in the file)
  par: { height: 2.9, yaw: Math.PI / 2 }, // a young bull, ~1.3 m at the shoulder (rigged, faces +Z in the file): the Kohen Gadol's par on Yom Kippur
  seir: { height: 2, yaw: Math.PI / 2 }, // a he-goat, ~0.8 m at the shoulder (rigged, faces +Z): the goats of Yom Kippur
  'kohen-lod': { height: 3.05, yaw: Math.PI / 2 }, // the same Kohen at 1,800 triangles, for crowds (scripts/lod.mjs)
} as const satisfies Record<string, { height: number; yaw: number; tint?: number }>;

export type ModelName = keyof typeof MODELS;

/** Each loaded model: turned to face +X, centred, standing on y=0, at its file's own scale. */
const loaded = new Map<ModelName, { obj: Object3D; size: Vector3; clips: AnimationClip[]; skinned: boolean }>();

/** Load every model that exists. Missing or broken files are skipped (callers fall back to code-built ones). */
export async function loadModels(onProgress?: (fraction: number) => void): Promise<void> {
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
  await Promise.all(
    names.map(async (name) => {
      try {
        const res = await fetch(base + name + '.glb', { method: 'HEAD' });
        if (!res.ok || !(res.headers.get('content-type') ?? '').match(/gltf|octet|binary/)) return;
        bytes.get(name)!.size = Number(res.headers.get('content-length')) || 1;
        report();
        const gltf = await loader.loadAsync(base + name + '.glb', (e) => {
          const b = bytes.get(name)!;
          if (e.total && b.size <= 1) b.size = e.total;
          b.got = Math.min(e.loaded, b.size);
          report();
        });
        const spec: { yaw: number; tint?: number } = MODELS[name];
        loaded.set(name, { ...normalise(gltf.scene, spec.yaw, spec.tint, gltf.animations.length > 0), clips: gltf.animations, skinned: hasSkin(gltf.scene) });
      } catch (e) {
        console.warn(`model ${name} not loaded`, e);
      } finally {
        finish(name);
      }
    }),
  );
}

function hasSkin(o: Object3D): boolean {
  let s = false;
  o.traverse((c) => (s ||= (c as { isSkinnedMesh?: boolean }).isSkinnedMesh === true));
  return s;
}

function normalise(scene: Object3D, yaw: number, tint?: number, animated = false): { obj: Object3D; size: Vector3 } {
  const turned = new Group();
  turned.add(scene);
  turned.rotation.y = yaw;
  turned.updateMatrixWorld(true);
  const box = new Box3().setFromObject(turned);
  const c = box.getCenter(new Vector3());
  turned.position.set(-c.x, -box.min.y, -c.z);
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

/** A new copy (geometry and materials shared) at its catalogue height, or null if it isn't available. */
export function model(name: ModelName): Group | null {
  const m = loaded.get(name);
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

const mixers = new Set<AnimationMixer>();

/**
 * The walking clip of a rigged model (Meshy's "Walking"), ready to blend in and out.
 * `set(speed)` with speed in amot/s: 0 stands still in the rest pose.
 */
export function walkCycle(name: ModelName, obj: Object3D, stride = 2.4, o: { alwaysOn?: boolean; restWhenStill?: boolean } = {}): { set(speed: number): void; stop(): void } | null {
  const clip = loaded.get(name)?.clips.find((c) => /walk/i.test(c.name)) ?? loaded.get(name)?.clips[0];
  if (!clip) return null;
  const mixer = new AnimationMixer(obj);
  const action: AnimationAction = mixer.clipAction(clip).setLoop(LoopRepeat, Infinity);
  action.play();
  action.weight = o.alwaysOn ? 1 : 0;
  mixers.add(mixer);
  let weight = 0;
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
      const target = speed > 0.05 ? 1 : 0;
      weight += (target - weight) * 0.15;
      action.weight = weight;
      // the clip covers about one stride at normal pace
      action.timeScale = Math.max(0.3, speed / stride);
    },
  };
}

/** Advance every walk cycle (call once a frame). */
export function updateModelAnimations(dt: number): void {
  for (const m of mixers) m.update(dt);
}

/** The animation clips that came with a model (empty if none or not loaded). */
export function modelClips(name: ModelName): AnimationClip[] {
  return loaded.get(name)?.clips ?? [];
}
