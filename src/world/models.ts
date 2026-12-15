import { Box3, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Generated or scanned models (public/models/<name>.glb, made by scripts/meshy.py).
 * Each entry says how to fit the file into the world, so a new download drops in
 * without code changes: scaled so its height is `height` amot, standing on y=0,
 * centred, and turned so it faces +X.
 */
export const MODELS = {
  lamb: { height: 1.5, yaw: Math.PI }, // a yearling lamb: ~1 amah at the back, ~1.5 to the top of the head (~72 cm)
} as const satisfies Record<string, { height: number; yaw: number }>;

export type ModelName = keyof typeof MODELS;

const loaded = new Map<ModelName, Object3D>();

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
        loaded.set(name, fit(gltf.scene, MODELS[name]));
      } catch (e) {
        console.warn(`model ${name} not loaded`, e);
      }
    }),
  );
}

function fit(scene: Object3D, spec: { height: number; yaw: number }): Object3D {
  const inner = new Group();
  inner.add(scene);
  inner.rotation.y = spec.yaw;
  inner.updateMatrixWorld(true);
  const box = new Box3().setFromObject(inner);
  const size = box.getSize(new Vector3());
  const s = spec.height / size.y;
  inner.scale.setScalar(s);
  const c = box.getCenter(new Vector3());
  inner.position.set(-c.x * s, -box.min.y * s, -c.z * s);
  scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const mat = m.material as MeshStandardMaterial;
    // AI textures often bake in a little light; keep reflections modest so it sits with the stone
    if (mat?.isMeshStandardMaterial) mat.envMapIntensity = 0.8;
  });
  const outer = new Group();
  outer.add(inner);
  return outer;
}

/** A new copy of a loaded model (geometry and materials shared), or null if it isn't available. */
export function model(name: ModelName): Group | null {
  const m = loaded.get(name);
  return m ? (m.clone(true) as Group) : null;
}
