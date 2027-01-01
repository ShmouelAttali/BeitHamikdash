import type { MeshStandardMaterial } from 'three';

/**
 * Shader help for the big stone surfaces, so a wall doesn't look like one picture stuck on
 * again and again. All of it works on the texture coordinates and the place in the world; it
 * needs no more textures and no more geometry.
 *
 * - `courses: 'photo'`: the wall photo (sandstone_courses, four courses of stones). Every course
 *   on the wall is slid sideways by its own random amount. The joints between the stones in the
 *   photo are known, so each stone also gets its own shade, and the stones of the two tall
 *   courses, which are laid out alike, change places at random.
 * - `courses: <n>`: a drawn texture of n equal courses. Every course is slid sideways.
 * - left out: the texture stays as it is (paving).
 * - `slabs`: the paving photo (marble_01, four rows of slabs). Its joints are known too, and each slab gets
 *   its own shade, a little lighter or darker and warmer or greyer than its neighbours.
 *
 * All of them get weathering: broad, soft patches of lighter and darker, warmer and greyer
 * stone, and faint streaks where rain ran down (`streaks`).
 */
export interface StoneOptions {
  courses?: 'photo' | number;
  /** how strong the broad patches are, 0..1 */
  patches?: number;
  /** how strong the rain streaks are, 0..1 (walls only) */
  streaks?: number;
  /** how different the slabs of the paving photo are from each other, 0..1 */
  slabs?: number;
}

/** Where the photo's courses end, in pixels down from its top, and where the stones in each begin. */
const PHOTO = {
  width: 2048,
  height: 1255,
  ends: [391, 626, 1018],
  joints: [
    [16, 149, 382, 731, 864, 1397, 1533],
    [313, 475, 1028, 1145, 1699, 1810, 9999],
    [16, 155, 382, 725, 861, 1397, 1532],
    [343, 473, 1041, 1158, 1726, 1841, 9999],
  ],
};

/** The paving photo: where its rows of slabs end, from its top (the last row goes on into the next tile), and where the slabs in each begin. */
const PAVING = {
  ends: [0.2075, 0.4453, 0.6821, 0.9966],
  joints: [
    [0.0195, 0.3413, 0.6475, 9],
    [0.0605, 0.4644, 0.6934, 9],
    [0.3066, 0.5908, 0.9146, 9],
    [0.0654, 0.3135, 0.5659, 0.8169],
  ],
};

/** The photo's height is less than its width: how many times it fits in a square tile. */
export const PHOTO_REPEAT_Y = PHOTO.width / PHOTO.height;

const COMMON = /* glsl */ `
  varying vec3 vStonePos;
  float stoneHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float stoneNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(stoneHash(i), stoneHash(i + vec2(1, 0)), f.x), mix(stoneHash(i + vec2(0, 1)), stoneHash(i + vec2(1, 1)), f.x), f.y);
  }
`;

const PHOTO_UV = /* glsl */ `
  const int stoneJoints[28] = int[28](${PHOTO.joints.flat().join(', ')});
  // where to read the wall photo for a point on the wall, and a random number for the stone there
  vec2 stoneUv(vec2 p, out float id) {
    float group = floor(p.y);
    float py = (1.0 - fract(p.y)) * ${PHOTO.height.toFixed(1)};
    int c = py < ${PHOTO.ends[0].toFixed(1)} ? 0 : py < ${PHOTO.ends[1].toFixed(1)} ? 1 : py < ${PHOTO.ends[2].toFixed(1)} ? 2 : 3;
    float course = group * 4.0 - float(c) + 500.0;
    float x = p.x + stoneHash(vec2(course, 7.0));
    float cell = floor(x);
    float px = fract(x) * ${PHOTO.width.toFixed(1)};
    float k = -1.0;
    for (int i = 0; i < 7; i++) k += step(float(stoneJoints[c * 7 + i]), px);
    // left of the first joint: still the last stone of the tile before
    if (k < 0.0) { cell -= 1.0; k = (c == 0 || c == 2) ? 6.0 : 5.0; }
    id = stoneHash(vec2(cell * 7.0 + k + 900.0, course));
    // (one stone of the first course has a slanting stain that catches the eye: never shown)
    bool stained = k > 1.5 && k < 2.5;
    if (c == 0 && (id > 0.5 || stained)) py += ${PHOTO.ends[1].toFixed(1)};
    else if (c == 2 && id > 0.5 && !stained) py -= ${PHOTO.ends[1].toFixed(1)};
    return vec2(px / ${PHOTO.width.toFixed(1)}, 1.0 - py / ${PHOTO.height.toFixed(1)});
  }
`;

const SLAB_ID = /* glsl */ `
  const vec4 slabJoints[4] = vec4[4](${PAVING.joints.map((j) => `vec4(${j.map((n) => n.toFixed(4)).join(', ')})`).join(', ')});
  // a number of its own for the slab at a point of the paving
  vec2 slabAt(vec2 p) {
    float y = 1.0 - p.y; // down the photo
    float tile = floor(y);
    y -= tile;
    int c = y < ${PAVING.ends[0].toFixed(4)} ? 0 : y < ${PAVING.ends[1].toFixed(4)} ? 1 : y < ${PAVING.ends[2].toFixed(4)} ? 2 : y < ${PAVING.ends[3].toFixed(4)} ? 3 : 4;
    if (c == 4) { c = 0; tile += 1.0; }
    float cell = floor(p.x);
    float k = dot(step(slabJoints[c], vec4(p.x - cell)), vec4(1.0));
    // left of the first joint: still the last slab of the tile before
    if (k < 0.5) { cell -= 1.0; k = c == 3 ? 4.0 : 3.0; }
    return vec2(cell * 5.0 + k + 900.0, tile * 4.0 + float(c) + 500.0);
  }
`;

const rowsUv = (rows: number) => /* glsl */ `
  vec2 stoneUv(vec2 p, out float id) {
    float course = floor(p.y * ${rows.toFixed(1)}) + 500.0;
    id = stoneHash(vec2(course, 3.0));
    return vec2(p.x + stoneHash(vec2(course, 7.0)), p.y);
  }
`;

const f = (n: number) => n.toFixed(4);

/** Give a stone material the shader above. Call it once, on a material of its own. */
export function weatherStone(mat: MeshStandardMaterial, o: StoneOptions): void {
  const { courses, patches = 0.5, streaks = 0, slabs = 0 } = o;
  const moved = courses !== undefined;
  // the differences between stones fade out where a stone is smaller than a pixel or so
  const tint = courses === 'photo' ? 0.16 : 0.05;
  // the sideways jumps would confuse the choice of mipmap (a line of blurry pixels at every
  // joint), so the sizes are taken from the smooth coordinates
  const read = (tex: string) => (moved ? `textureGrad(${tex}, stoneAt, stoneDx, stoneDy)` : '');
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStonePos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStonePos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let frag = sh.fragmentShader.replace(
      '#include <common>',
      `#include <common>\n${COMMON}${courses === 'photo' ? PHOTO_UV : moved ? rowsUv(courses as number) : ''}${slabs > 0 ? SLAB_ID : ''}`,
    );
    frag = frag.replace(
      '#include <map_fragment>',
      `
      ${moved ? `
        float stoneId;
        vec2 stoneDx = dFdx(vMapUv);
        vec2 stoneDy = dFdy(vMapUv);
        vec2 stoneAt = stoneUv(vMapUv, stoneId);
        diffuseColor *= ${read('map')};
        float stoneNear = 1.0 - smoothstep(0.03, 0.15, length(stoneDx) + length(stoneDy));
        diffuseColor.rgb *= 1.0 + (stoneId - 0.5) * ${f(tint * 2)} * stoneNear;
      ` : '#include <map_fragment>'}
      ${slabs > 0 ? `{
        vec2 slab = slabAt(vMapUv);
        vec2 slabPx = fwidth(vMapUv);
        // (where a slab is smaller than a pixel or so they all become alike)
        float slabNear = 1.0 - smoothstep(0.06, 0.25, max(slabPx.x, slabPx.y));
        float light = stoneHash(slab) - 0.5;
        float hue = stoneHash(slab + 57.0) - 0.5;
        diffuseColor.rgb *= 1.0 + slabNear * ${f(slabs)} * (light * vec3(0.7) + hue * vec3(0.12, 0.0, -0.16));
      }` : ''}
      {
        // a slanted cut through the world, so walls facing any way and floors all get patches
        vec2 q = vec2(vStonePos.x + vStonePos.y * 0.37, vStonePos.z + vStonePos.y * 0.93);
        float broad = stoneNoise(q * 0.035) * 0.6 + stoneNoise(q * 0.13 + 17.0) * 0.4;
        float warm = stoneNoise(q * 0.06 + 41.0);
        diffuseColor.rgb *= mix(1.0 - ${f(0.36 * patches)}, 1.0 + ${f(0.12 * patches)}, smoothstep(0.2, 0.75, broad));
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.94, 0.97, 1.0), vec3(1.05, 0.99, 0.88), warm), ${f(patches)});
        ${streaks > 0 ? `
          float along = vStonePos.x + vStonePos.z;
          float run = stoneNoise(vec2(along * 0.9, vStonePos.y * 0.05)) * stoneNoise(vec2(along * 0.17 + 9.0, vStonePos.y * 0.09));
          diffuseColor.rgb *= 1.0 - ${f(streaks)} * smoothstep(0.3, 0.75, run) * vec3(0.8, 0.9, 1.0);
        ` : ''}
      }`,
    );
    if (moved) {
      frag = frag
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            roughnessFactor *= ${read('roughnessMap')}.g;
          #endif`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#ifdef USE_NORMALMAP_TANGENTSPACE
            vec3 mapN = ${read('normalMap')}.xyz * 2.0 - 1.0;
            mapN.xy *= normalScale;
            normal = normalize(tbn * mapN);
          #endif`,
        );
    }
    sh.fragmentShader = frag;
  };
  const key = `stone-${courses ?? 'flat'}-${patches}-${streaks}-${slabs}`;
  mat.customProgramCacheKey = () => key;
  mat.userData.stone = key;
}
