import { Box3, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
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
} as const satisfies Record<string, { height: number; yaw: number; tint?: number }>;

export type ModelName = keyof typeof MODELS;

/** Each loaded model: turned to face +X, centred, standing on y=0, at its file's own scale. */
const loaded = new Map<ModelName, { obj: Object3D; size: Vector3 }>();

/** Load every model that exists. Missing or broken files are skipped (callers fall back to code-built ones). */
export async function loadModels(): Promise<void> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const base = `${import.meta.env.BASE_URL}models/`;
  await Promise.all(
    (Object.keys(MODELS) as ModelName[]).map(async (name) => {
      try {
        const res = await fetch(base + name + '.glb', { method: 'HEAD' });
        if (!res.ok || !(res.headers.get('content-type') ?? '').match(/gltf|octet|binary/)) return;
        const gltf = await loader.loadAsync(base + name + '.glb');
        const spec: { yaw: number; tint?: number } = MODELS[name];
        loaded.set(name, normalise(gltf.scene, spec.yaw, spec.tint));
      } catch (e) {
        console.warn(`model ${name} not loaded`, e);
      }
    }),
  );
}

function normalise(scene: Object3D, yaw: number, tint?: number): { obj: Object3D; size: Vector3 } {
  const turned = new Group();
  turned.add(scene);
  turned.rotation.y = yaw;
  turned.updateMatrixWorld(true);
  const box = new Box3().setFromObject(turned);
  const c = box.getCenter(new Vector3());
  turned.position.set(-c.x, -box.min.y, -c.z);
  scene.traverse((o) => {
    // the file's node names mean nothing here, and unnamed meshes can be merged with
    // their neighbours (see engine/merge-static)
    o.name = '';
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
  const inner = m.obj.clone(true);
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
