import type { MeshStandardMaterial } from 'three';

/** A fire whose soot lies round it: its middle, half the size of its wood, and how far the soot reaches (amot). */
export interface SootFrom {
  x: number;
  z: number;
  half: number;
  reach: number;
}

const f = (n: number) => n.toFixed(3);

/**
 * Soot and a little ash on the place of the fires, darkest by the wood and fading out unevenly
 * into the white plaster. It is only colour lying on the stone: the stones themselves are whole,
 * for a lack of even a fingernail's catch would make the Mizbeach unfit (Chullin 18a). `area` is the square it stays in: at its border the plaster is clean.
 */
export function sootOn(mat: MeshStandardMaterial, area: { x: number; z: number; half: number }, fires: SootFrom[]): void {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSoot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoot = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vSoot;
        float sootHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float sootNoise(vec2 p) {
          vec2 i = floor(p); vec2 u = fract(p); u = u * u * (3.0 - 2.0 * u);
          return mix(mix(sootHash(i), sootHash(i + vec2(1, 0)), u.x), mix(sootHash(i + vec2(0, 1)), sootHash(i + vec2(1, 1)), u.x), u.y);
        }
        float sootBy(vec2 mid, float wood, float reach, float uneven) {
          float d = length(max(abs(vSoot - mid) - wood, 0.0));
          return exp(-pow(d / (reach * uneven), 1.5));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float n = sootNoise(vSoot * 0.55) * 0.5 + sootNoise(vSoot * 1.7 + 9.0) * 0.3 + sootNoise(vSoot * 5.3 + 4.0) * 0.2;
          float uneven = 0.6 + 0.8 * n;
          float black = 0.0;
          ${fires.map((a) => `black = max(black, sootBy(vec2(${f(a.x)}, ${f(a.z)}), ${f(a.half)}, ${f(a.reach)}, uneven));`).join('\n          ')}
          vec2 in2 = ${f(area.half)} - abs(vSoot - vec2(${f(area.x)}, ${f(area.z)}));
          float inside = smoothstep(0.1, 1.5, min(in2.x, in2.y) + (n - 0.5) * 1.2);
          // a thin grey of ash over the whole place of the fires, and the soot by each of them
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.48, 0.45) * (0.8 + 0.4 * n), inside * 0.9);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.13, 0.115, 0.105), black * min(1.0, inside + 0.15) * 0.92);
        }`,
      );
  };
  const key = `soot-${[area.x, area.z, area.half, ...fires.flatMap((a) => [a.x, a.z, a.half, a.reach])].map(f).join('_')}`;
  mat.customProgramCacheKey = () => key;
}
