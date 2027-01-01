import type { MeshStandardMaterial } from 'three';

/**
 * The weave of the linen on the people near you: threads going down and threads going across, each a
 * little thicker or thinner along its way, as in cloth spun by hand. Drawn on the cloth by its place on the body
 * at rest (so it goes with him as he moves), with no picture to download. It only lightens and darkens
 * about the colour the linen has, and tilts the light a little: the colour, the cut and the avnet stay as they are.
 */

/** The width of a thread, in the model's own units (a man is about two high, so this is some 5 mm). */
const THREAD = 0.006;
/** How much lighter and darker the threads are, and how deep they lie (model units). */
const SHADE = 0.09;
const DEPTH = 0.0006;

const WEAVE = /* glsl */ `
  varying vec3 vWeave; varying vec3 vWeaveN;
  float weaveHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float weaveNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(weaveHash(i), weaveHash(i + vec2(1, 0)), f.x), mix(weaveHash(i + vec2(0, 1)), weaveHash(i + vec2(1, 1)), f.x), f.y);
  }
  // threads both ways at a place on the cloth (in threads), about 0
  float weaveAt(vec2 p) {
    return weaveNoise(vec2(p.x, p.y * 0.06)) + weaveNoise(vec2(p.x * 0.06 + 71.0, p.y)) - 1.0;
  }
`;

/** Give a Kohen's own material the weave. Call it last, after all that changes his material (people.ts). */
export function weaveLinen(mat: MeshStandardMaterial): void {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWeave; varying vec3 vWeaveN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWeave = position; vWeaveN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${WEAVE}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float linen;
        {
          // undyed cloth: bright and a little creamy. Skin is much redder, and a white beard is a plain grey
          vec3 c = diffuseColor.rgb;
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          linen = smoothstep(0.18, 0.32, mn) * smoothstep(0.05, 0.12, sat) * (1.0 - smoothstep(0.32, 0.45, sat)) * step(0.5, diffuseColor.a);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 at = vWeave / ${THREAD.toFixed(4)};
          // where a thread is smaller than a pixel or so there is nothing to see
          linen *= 1.0 - smoothstep(0.35, 1.1, length(fwidth(at)) * 0.6);
          if (linen > 0.01) {
            // across him by his side to side, or front to back where the cloth faces sideways
            float side = smoothstep(0.35, 0.65, abs(vWeaveN.x) / max(abs(vWeaveN.x) + abs(vWeaveN.z), 1e-3));
            float h = mix(weaveAt(at.xy), weaveAt(at.zy + 31.0), side);
            diffuseColor.rgb *= 1.0 + ${SHADE.toFixed(4)} * h * linen;
            vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
            vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
            float det = dot(dx, r1) * faceDirection;
            float lift = ${DEPTH.toFixed(5)} * 1.8 * linen; // (to amot)
            vec3 grad = sign(det) * (dFdx(h) * lift * r1 + dFdy(h) * lift * r2);
            normal = normalize(abs(det) * normal - grad);
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => `${key}-weave`;
}
