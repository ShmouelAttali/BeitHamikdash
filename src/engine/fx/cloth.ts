import { Material, Mesh, PlaneGeometry, type Vector3, type IUniform } from 'three';

export interface ClothOptions {
  /** Largest sway at the bottom edge, amot. */
  amplitude?: number;
  /** Depth of the hanging vertical folds, amot. */
  folds?: number;
  /** Number of folds across the width. */
  foldCount?: number;
  speed?: number;
}

/**
 * Makes a hanging curtain (the Parochet, the Ulam curtain) sway gently.
 * Works on a vertical plane in the mesh's local XY, hung from its top edge
 * (max Y), facing ±Z. The motion is done on the GPU by patching the mesh's own
 * material, so it keeps its texture and lighting.
 */
export class Cloth {
  private uniforms: Record<string, IUniform>;

  constructor(readonly mesh: Mesh, o: ClothOptions = {}) {
    let geo = mesh.geometry;
    // A curtain needs enough vertices to bend.
    if (geo.type === 'PlaneGeometry') {
      const p = (geo as PlaneGeometry).parameters;
      if (p.widthSegments * p.heightSegments < 400) {
        const segW = Math.max(24, Math.round(p.width * 2));
        const segH = Math.max(32, Math.round(p.height * 2));
        geo = new PlaneGeometry(p.width, p.height, Math.min(segW, 160), Math.min(segH, 200));
        mesh.geometry = geo;
      }
    }
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const width = bb.max.x - bb.min.x;
    this.uniforms = {
      uClothTime: { value: Math.random() * 50 },
      uClothTop: { value: bb.max.y },
      uClothHeight: { value: Math.max(0.01, bb.max.y - bb.min.y) },
      uClothAmp: { value: o.amplitude ?? 0.12 },
      uClothFold: { value: o.folds ?? 0.08 },
      uClothFoldK: { value: ((o.foldCount ?? Math.max(6, width / 1.5)) * Math.PI * 2) / Math.max(0.01, width) },
      uClothSpeed: { value: o.speed ?? 0.6 },
    };
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const patched = mats.map((m) => this.patch(m.clone()));
    mesh.material = Array.isArray(mesh.material) ? patched : patched[0];
    mesh.userData.collision ??= 'none';
    mesh.userData.cloth = this;
  }

  /**
   * Put `mark` (a flat stain, `size` wide) on the cloth itself at `at` (in the cloth's own space), on the side `face`
   * looks to: it moves with the cloth, which would else sway over it.
   */
  stain(mark: Mesh, at: Vector3, face: 1 | -1, size: number): void {
    const geo = new PlaneGeometry(size, size, 8, 8);
    if (face < 0) geo.rotateY(Math.PI);
    geo.translate(at.x, at.y, 0.02 * face);
    mark.geometry.dispose();
    mark.geometry = geo;
    mark.material = this.patch(mark.material as Material);
    mark.frustumCulled = false; // (the vertices are moved on the GPU)
    mark.position.set(0, 0, 0);
    mark.quaternion.identity();
    this.mesh.add(mark);
  }

  private patch(m: Material): Material {
    const u = this.uniforms;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform float uClothTime, uClothTop, uClothHeight, uClothAmp, uClothFold, uClothFoldK, uClothSpeed;
          // Displacement along local Z, and its slopes along X and Y.
          vec3 clothOffset(vec2 p) {
            float h = clamp((uClothTop - p.y) / uClothHeight, 0.0, 1.0);
            float w = pow(h, 1.4);
            float t = uClothTime * uClothSpeed;
            float s1 = sin(p.x * 0.55 + t * 1.3 + p.y * 0.12);
            float s2 = sin(p.x * 1.3 - t * 0.9 + 1.7);
            float s3 = sin(p.y * 0.4 - t * 0.7);
            float fold = sin(p.x * uClothFoldK) * uClothFold * (0.6 + 0.4 * h);
            float z = fold + uClothAmp * w * (0.55 * s1 + 0.3 * s2 + 0.15 * s3);
            float dzdx = cos(p.x * uClothFoldK) * uClothFoldK * uClothFold * (0.6 + 0.4 * h)
                       + uClothAmp * w * (0.55 * 0.55 * cos(p.x * 0.55 + t * 1.3 + p.y * 0.12) + 0.3 * 1.3 * cos(p.x * 1.3 - t * 0.9 + 1.7));
            float dzdy = -uClothAmp * 1.4 * pow(h, 0.4) / uClothHeight * (0.55 * s1 + 0.3 * s2 + 0.15 * s3)
                       + uClothAmp * w * (0.55 * 0.12 * cos(p.x * 0.55 + t * 1.3 + p.y * 0.12) + 0.15 * 0.4 * cos(p.y * 0.4 - t * 0.7));
            return vec3(z, dzdx, dzdy);
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `vec3 clothO = clothOffset(position.xy);
          vec3 objectNormal = normalize(vec3(-clothO.y, -clothO.z, 1.0)) * sign(normal.z + 1e-4);
          #ifdef USE_TANGENT
            vec3 objectTangent = vec3( tangent.xyz );
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `vec3 transformed = vec3(position);
          transformed.z += clothO.x;`,
        );
    };
    m.customProgramCacheKey = () => 'cloth';
    return m;
  }

  update(dt: number): void {
    this.uniforms.uClothTime.value += dt;
  }
}
