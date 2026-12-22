import { Box3, Material, Mesh, MeshStandardMaterial, Object3D, Vector3, Vector4 } from 'three';
import { HEICHAL as H } from './measurements';
import type { Layout } from './temple';

/**
 * The inside of the Ulam: a hall 11 amot deep and 84 high behind an opening of 20 × 40 (Middot
 * 3:7, 4:7). From the Azara it should read as a deep, dim opening, not as one more white wall.
 *
 * The sun's shadows only cover a box around the player, so seen from afar the inside of the Ulam
 * was lit as if it stood in the open. Instead, the materials in there work out for themselves,
 * point by point, whether the sun can reach them through the opening (a ray toward the sun has
 * to pass through the opening at both faces of the 5-amah front wall). So the patch of sunlight
 * on the floor and the back wall moves with the time of day, at any distance, and in the
 * afternoon, with the sun in the west, no sun comes in at all.
 *
 * The sky and bounce light are turned down too, more so up toward the ceiling, far above the
 * top of the opening.
 */
const SKY_LOW = 0.35; // share of the sky/bounce light left inside, up to the top of the opening
const SKY_HIGH = 0.14; // ... and up under the ceiling

export function shadeUlam(roots: Object3D[], L: Layout, sunDir: Vector3): void {
  const C = L.C;
  const fl = L.heichalFloor;
  const back = L.hallEast; // the Heichal's side of the wall between them
  const inE = L.xUlamFront - H.ulamWall; // inner face of the front wall
  const fw = H.frontWidth / 2;
  const top = fl + H.ulamInnerHeight;
  const gw = H.ulamGate.width / 2;
  const gh = H.ulamGate.height;
  const region = new Box3(new Vector3(back + 0.05, fl - 0.05, C - fw), new Vector3(inE + 0.05, top + 0.05, C + fw));
  const uniforms = {
    uUlamBox: { value: new Vector4(region.min.x, region.max.x, region.min.z, region.max.z) },
    uUlamY: { value: new Vector4(fl, top + 0.05, fl + gh, 0) },
    uUlamGate: { value: new Vector4(inE, L.xUlamFront, C, gw) },
    uUlamSun: { value: sunDir },
  };

  const cache = new Map<string, Material>();
  const shaded = (m: Material): Material => {
    // only lit materials, and none that already rewrite their own shader (but weathered stone gets both)
    const stone = m.userData.stone as string | undefined;
    if (!(m as MeshStandardMaterial).isMeshStandardMaterial || (!stone && m.onBeforeCompile !== Material.prototype.onBeforeCompile)) return m;
    let c = cache.get(m.uuid);
    if (!c) {
      c = m.clone();
      c.onBeforeCompile = (sh, renderer) => {
        if (stone) m.onBeforeCompile(sh, renderer);
        Object.assign(sh.uniforms, uniforms);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vUlamPos;')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
            {
              vec4 uwp = vec4(transformed, 1.0);
              #ifdef USE_BATCHING
                uwp = batchingMatrix * uwp;
              #endif
              #ifdef USE_INSTANCING
                uwp = instanceMatrix * uwp;
              #endif
              vUlamPos = (modelMatrix * uwp).xyz;
            }`,
          );
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vUlamPos;
            uniform vec4 uUlamBox; // x0 x1 z0 z1
            uniform vec4 uUlamY; // floor, ceiling, top of the opening
            uniform vec4 uUlamGate; // inner face x, outer face x, centre z, half width
            uniform vec3 uUlamSun;
            // how far (soft) a point on the plane x = px, reached from p toward the sun, is inside the opening
            float ulamThrough(vec3 p, float px) {
              vec3 a = p + uUlamSun * ((px - p.x) / uUlamSun.x);
              float d = min(uUlamGate.w - abs(a.z - uUlamGate.z), min(a.y - uUlamY.x, uUlamY.z - a.y));
              return smoothstep(-0.25, 0.25, d);
            }`,
          )
          .replace(
            '#include <aomap_fragment>',
            `#include <aomap_fragment>
            {
              vec3 p = vUlamPos;
              if (p.x > uUlamBox.x && p.x < uUlamBox.y && p.z > uUlamBox.z && p.z < uUlamBox.w && p.y < uUlamY.y) {
                float sun = 0.0;
                if (uUlamSun.x > 0.01) sun = ulamThrough(p, uUlamGate.x) * ulamThrough(p, uUlamGate.y);
                reflectedLight.directDiffuse *= sun;
                reflectedLight.directSpecular *= sun;
                float sky = mix(${SKY_LOW.toFixed(3)}, ${SKY_HIGH.toFixed(3)}, smoothstep(uUlamY.z, uUlamY.y, p.y));
                // what light there is in there has bounced off the stone: warmer than the blue sky
                reflectedLight.indirectDiffuse *= sky * vec3(1.0, 0.9, 0.76);
                reflectedLight.indirectSpecular *= sky;
                #ifdef USE_CLEARCOAT
                  clearcoatSpecularDirect *= sun;
                  clearcoatSpecularIndirect *= sky;
                #endif
                #ifdef USE_SHEEN
                  sheenSpecularDirect *= sun;
                  sheenSpecularIndirect *= sky;
                #endif
              }
            }`,
          );
      };
      c.customProgramCacheKey = () => `ulam-shade-${stone ?? ''}`;
      cache.set(m.uuid, c);
    }
    return c;
  };

  const box = new Box3();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || (mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
      if (!box.intersectsBox(region)) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(shaded) : shaded(mesh.material);
    });
  }
}
