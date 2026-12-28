import { MeshStandardMaterial, type Color, type IUniform } from 'three';

/** Seconds, for all the water at once (main.ts moves it on). */
export const waterTime: IUniform<number> = { value: 0 };

interface WaterOptions {
  /** How deep the water looks, in amot. For water that is only a thin sheet on something solid. */
  depth?: number;
  /** The stone or metal under it. */
  bottom?: number | Color;
  /** You see through it to a real bottom (how much of that is hidden, looking straight down). */
  clear?: number;
  /** How strongly it is stirred: 1 in the open air, less in a closed room. */
  stir?: number;
}

/**
 * Water that moves a little and mirrors the sky more the lower you look across it. Under it the
 * bottom shows, greener and darker the deeper, with the light the ripples gather playing on it.
 * It is all worked out in the material, so it costs nothing where there is no water in view.
 */
export function waterMaterial({ depth = 1, bottom = 0xc9bfa8, clear, stir = 1 }: WaterOptions = {}): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: bottom, roughness: 0.04, metalness: 0, envMapIntensity: 1.8, transparent: clear !== undefined, opacity: clear ?? 1 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWater = waterTime;
    sh.uniforms.uDepth = { value: depth };
    sh.uniforms.uStir = { value: stir };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWater;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWater = (modelMatrix * vec4(position, 1.0)).xyz;\nvUp = normalize(mat3(modelMatrix) * normal).y;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWater;
        varying float vUp;
        uniform float uWater;
        uniform float uDepth;
        uniform float uStir;
        float wHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        /** smooth noise: its slope (xy) and its height (z) */
        vec3 wNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
          float a = wHash(i), b = wHash(i + vec2(1, 0)), c = wHash(i + vec2(0, 1)), d = wHash(i + vec2(1, 1));
          float k = a - b - c + d;
          return vec3(du * (vec2(b - a, c - a) + k * u.yx), a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y);
        }
        /** the slope of the water: three trains of ripples crossing one another */
        vec2 wSlope(vec2 p) {
          float t = uWater;
          return wNoise(p * 1.7 + vec2(0.31, 0.17) * t).xy * 0.5
            + (wNoise(vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 3.1 - vec2(0.42, 0.1) * t).xy * mat2(0.8, -0.6, 0.6, 0.8)) * 0.32
            + wNoise(p * 6.3 + vec2(-0.3, 0.55) * t).xy * 0.14;
        }
        /** the bright web on the bottom, where the ripples bring the light together */
        float wWeb(vec2 p) {
          float t = uWater * 0.35;
          vec2 q = p + 0.35 * wNoise(p * 1.3 + t).xy;
          float a = abs(wNoise(q * 1.9 + vec2(t, -t * 0.6)).z - 0.5);
          float b = abs(wNoise(q * 2.7 - vec2(t * 0.7, t)).z - 0.5);
          return pow(1.0 - min(1.0, 2.2 * min(a, b)), 3.0);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 slope = vec2(0.0);
        if (vUp > 0.5) {
          vec3 eye = normalize(vWater - (inverse(viewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
          // ripples finer than a pixel would only flicker
          float seen = 1.0 - smoothstep(0.08, 0.45, length(fwidth(vWater.xz)));
          slope = wSlope(vWater.xz) * 0.11 * uStir * seen;
          // the line of sight, bent down into the water, and where it meets the bottom
          vec3 into = refract(eye, normalize(vec3(-slope.x, 1.0, -slope.y)), 0.75);
          float way = uDepth / max(0.35, -into.y);
          vec2 floorAt = vWater.xz + into.xz * way;
          float web = wWeb(floorAt) * seen * uStir;
          vec3 kept = exp(-vec3(0.40, 0.17, 0.19) * (way + uDepth));
          diffuseColor.rgb = diffuseColor.rgb * kept * (0.8 + 0.4 * web) + vec3(0.012, 0.030, 0.032) * (1.0 - kept);
          // looking across it, water hides what is under it
          float across = pow(1.0 - abs(eye.y), 4.0);
          diffuseColor.a = mix(diffuseColor.a, 1.0, across);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (vUp > 0.5) normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz / length(viewMatrix[0].xyz)); // (in VR the view is scaled)`,
      );
  };
  mat.customProgramCacheKey = () => 'water';
  return mat;
}
