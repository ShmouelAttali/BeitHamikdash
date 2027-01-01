import { MathUtils, ShaderChunk, ShaderLib, Vector3, type IUniform, type ShaderMaterial } from 'three';

/**
 * The air between the eye and what is far away.
 *
 * Far hills take on the colour the sky has just above them, brighter and warmer toward the sun,
 * and the air is thicker low in the valleys than up on the hills. The same colour is laid along
 * the foot of the sky itself, so the land runs into the sky without a line between them.
 *
 * All of it is a few steps in the fog that three.js already works out for every material (no
 * extra drawing), so it runs on every quality level and in VR.
 */

/** Colours kept round the horizon, from straight toward the sun (first) to straight away from it (last). */
const STEPS = 8;
/** The height (degrees) at which the sky's colour is taken for the haze: lower down it turns brown. */
const TAKEN_AT = 7;
/** Haze begins this far from the eye (amot), so that the Azara itself stays clear. */
const START = 200;
/** At this distance the haze is twice what its density alone gives: clear nearby, and the far hills well in it. */
const DEEPENS = 2500;
/** Share of the haze at the very end of what is drawn: the outline of the last hills still shows. */
const END = 0.75;
/** Every this many amot of height, the air is about a third as thick (e-fold). */
const FALLOFF = 150;
/** Share of light the air takes per amah at y = 0: at midday, and how much more round sunrise and sunset. */
const DENSITY = 1.3e-4;
const DENSITY_LOW_SUN = 0.6e-4;
/** The least light in the night's haze (before exposure), so the hills still show against the sky. */
const NIGHT = new Vector3(0.006, 0.009, 0.02);
/**
 * A low sun colours the haze: gold on the sun's side, rose on the side away from it (the pink band
 * opposite a sunrise), which is also the brighter for it.
 */
const GOLD = new Vector3(1.32, 0.96, 0.56);
const ROSE = new Vector3(5.0, 2.4, 2.05);
/** From this brightness on the screen the sky rises more and more slowly, up to the second: it doesn't burn out. */
const KNEE = [0.35, 1.15];
/** Share of the green tint removed, which this sky model gets between the blue and the orange of a low sun. */
const UNGREEN = 0.85;
/**
 * The sky model's blue is deep and dark, most of all at a low sun. So by day it is drawn paler and brighter: the
 * share of grey mixed in, and how many times the light, with the sun high and with the sun low.
 */
const PALE = [0.15, 0.4];
const LIFT = [1.2, 2.8];

interface HazeValues {
  sun: Vector3;
  density: number;
  /** 1 / exposure */
  white: number;
  colors: Vector3[];
}

/**
 * One object for every material: three copies a material's uniforms, but a plain object like this
 * is copied by reference, so changing it here changes it everywhere.
 */
export const haze: IUniform<HazeValues> = {
  value: { sun: new Vector3(0, 1, 0), density: 0, white: 1, colors: Array.from({ length: STEPS }, () => new Vector3()) },
};

const HAZE_GLSL = /* glsl */ `
  struct Haze { vec3 sun; float density; float white; vec3 colors[${STEPS}]; };
  uniform Haze haze;
  /** The haze's colour in a (level) direction. */
  vec3 hazeColor(vec3 dir) {
    vec2 a = dir.xz / max(length(dir.xz), 1e-4), b = haze.sun.xz / max(length(haze.sun.xz), 1e-4);
    float t = sqrt(clamp(0.5 - 0.5 * dot(a, b), 0.0, 1.0)) * ${(STEPS - 1).toFixed(1)};
    int i = min(int(t), ${STEPS - 2});
    return mix(haze.colors[i], haze.colors[i + 1], t - float(i));
  }
`;

const swap = (text: string, from: string, to: string): string => {
  if (!text.includes(from)) console.warn('haze: the three.js shader has changed:', from);
  return text.replace(from, to);
};

/** Give every material that has fog the haze (once, before any material is compiled). */
function installFog(): void {
  for (const lib of Object.values(ShaderLib) as { uniforms: Record<string, IUniform> }[]) if (lib.uniforms.fogColor) lib.uniforms.haze = haze;
  ShaderChunk.fog_pars_vertex = swap(ShaderChunk.fog_pars_vertex, 'varying float vFogDepth;', 'varying float vFogDepth;\nvarying vec3 vFogWay;');
  // The way from the eye to the point, in world directions and in amot. In VR the view is scaled
  // (the headset measures metres): dividing by the scale squared undoes both the turn and the scale.
  ShaderChunk.fog_vertex = swap(
    ShaderChunk.fog_vertex,
    'vFogDepth = - mvPosition.z;',
    'vFogDepth = - mvPosition.z;\nvFogWay = ( transpose( mat3( viewMatrix ) ) * mvPosition.xyz ) / dot( viewMatrix[ 0 ].xyz, viewMatrix[ 0 ].xyz );',
  );
  ShaderChunk.fog_pars_fragment = swap(ShaderChunk.fog_pars_fragment, 'varying float vFogDepth;', `varying float vFogDepth;\nvarying vec3 vFogWay;\n${HAZE_GLSL}`);
  ShaderChunk.fog_fragment = swap(
    ShaderChunk.fog_fragment,
    'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    /* glsl */ `
    float hazeFar = length( vFogWay );
    if ( hazeFar > ${START.toFixed(1)} ) {
      // how much air there is on the way: it thins out with height
      float rise = vFogWay.y / ${FALLOFF.toFixed(1)};
      float air = exp( - max( cameraPosition.y, - 100.0 ) / ${FALLOFF.toFixed(1)} ) * ( abs( rise ) < 0.001 ? 1.0 : ( 1.0 - exp( - rise ) ) / rise );
      float clear = exp( - haze.density * air * ( hazeFar - ${START.toFixed(1)} ) * ( 1.0 + hazeFar / ${DEEPENS.toFixed(1)} ) );
      // fogFactor: the last stretch before the end of what is drawn goes over into the haze
      vec3 lit = hazeColor( vFogWay );
      // drawn straight to the screen (the lower levels, VR), the picture here already has its exposure
      // and its screen colours, so the haze needs them too; with post.ts they come at the end
      #ifdef TONE_MAPPING
        lit = toneMapping( lit );
      #endif
      lit = linearToOutputTexel( vec4( lit, 1.0 ) ).rgb;
      gl_FragColor.rgb = mix( lit, gl_FragColor.rgb, clear * ( 1.0 - ${END.toFixed(2)} * fogFactor ) );
    }`,
  );
}
installFog();

/** The drawn sky: the haze along its foot, no green band, and no burnt-out half of the sky round the sun. */
export function hazeSky(sky: ShaderMaterial): void {
  sky.uniforms.haze = haze;
  sky.uniforms.pale = { value: 0 };
  sky.uniforms.lift = { value: 1 };
  let f = sky.fragmentShader;
  f = swap(f, 'uniform float mieDirectionalG;', `uniform float mieDirectionalG;\nuniform float pale, lift;\n${HAZE_GLSL}`);
  f = swap(
    f,
    'vec3 texColor = ( Lin + L0 ) * 0.04 + sundiscColor + vec3( 0.0, 0.0003, 0.00075 );',
    /* glsl */ `vec3 texColor = ( Lin + L0 ) * 0.04 + vec3( 0.0, 0.0003, 0.00075 );
      texColor.g -= max( 0.0, texColor.g - 0.5 * ( texColor.r + texColor.b ) ) * ${UNGREEN.toFixed(2)};
      texColor = mix( texColor, vec3( dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ), pale ) * lift;
      float bright = dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) );
      float knee = ${KNEE[0].toFixed(2)} * haze.white, top = ${(KNEE[1] - KNEE[0]).toFixed(2)} * haze.white;
      if ( bright > knee ) texColor *= ( knee + top * ( 1.0 - exp( ( knee - bright ) / top ) ) ) / bright;
      // up to about 15 degrees the sky goes over into the haze that lies on the land
      texColor = mix( texColor, hazeColor( direction ), exp( - max( direction.y, 0.0 ) * 13.0 ) );
      texColor += sundiscColor;`,
  );
  sky.fragmentShader = f;
}

// --- The sky's colour, worked out here as the sky's shader does (three/examples/jsm/objects/Sky.js) ---
const RAYLEIGH = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
const MIE = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];

function skyColor(out: Vector3, cosSun: number, elevation: number, sunY: number, u: Record<string, IUniform>): void {
  const zenith = 90 - elevation;
  const inverse = 1 / (Math.cos(MathUtils.degToRad(zenith)) + 0.15 * (93.885 - zenith) ** -1.253);
  const E = 1000 * Math.max(0, 1 - Math.exp(-(1.6110731556870734 - Math.acos(MathUtils.clamp(sunY, -1, 1))) / 1.5));
  const phaseR = 0.05968310365946075 * (1 + (cosSun * 0.5 + 0.5) ** 2);
  const g = u.mieDirectionalG.value as number;
  const phaseM = (0.07957747154594767 * (1 - g * g)) / (1 - 2 * g * cosSun + g * g) ** 1.5;
  const low = MathUtils.clamp((1 - sunY) ** 5, 0, 1);
  const c = [0, 1, 2].map((i) => {
    const r = RAYLEIGH[i] * u.rayleigh.value;
    const m = 0.434 * 0.2 * u.turbidity.value * 1e-17 * MIE[i] * u.mieCoefficient.value;
    const through = Math.exp(-(r * 8400 + m * 1250) * inverse);
    const light = (E * (r * phaseR + m * phaseM)) / (r + m);
    const lin = (light * (1 - through)) ** 1.5 * MathUtils.lerp(1, Math.sqrt(light * through), low);
    return (lin + 0.1 * through) * 0.04;
  });
  out.fromArray(c);
}

const LUM = new Vector3(0.2126, 0.7152, 0.0722);
const ONE = new Vector3(1, 1, 1);
const grey = new Vector3();
const tint = new Vector3();

/**
 * Work out the haze for where the sun is now.
 * @param sunDir toward the sun of the drawn sky
 * @param day 0 at night, 1 in full daylight
 * @param risen 0 before dawn, 1 once the sun itself is up (the drawn sky has a sun that rises earlier)
 */
export function updateHaze(sky: ShaderMaterial, sunDir: Vector3, exposure: number, day: number, risen: number): void {
  const h = haze.value;
  h.sun.copy(sunDir);
  h.white = 1 / exposure;
  const low = 1 - MathUtils.smoothstep(sunDir.y, 0.08, 0.5);
  h.density = DENSITY + DENSITY_LOW_SUN * low;
  sky.uniforms.pale.value = MathUtils.lerp(PALE[0], PALE[1], low) * risen;
  sky.uniforms.lift.value = MathUtils.lerp(1, MathUtils.lerp(LIFT[0], LIFT[1], low), risen);
  const level = Math.hypot(sunDir.x, sunDir.z);
  const up = MathUtils.degToRad(TAKEN_AT);
  const [knee, top] = [KNEE[0] * h.white, (KNEE[1] - KNEE[0]) * h.white];
  h.colors.forEach((c, i) => {
    const s = i / (STEPS - 1); // sine of half the angle from the sun (as in hazeColor)
    skyColor(c, (1 - 2 * s * s) * level * Math.cos(up) + sunDir.y * Math.sin(up), TAKEN_AT, sunDir.y, sky.uniforms);
    c.y -= Math.max(0, c.y - 0.5 * (c.x + c.z)) * UNGREEN;
    tint.copy(GOLD).lerp(ROSE, MathUtils.smoothstep(s, 0.25, 0.95));
    c.multiply(tint.lerp(ONE, 1 - low));
    const l = c.dot(LUM);
    if (l > knee) c.multiplyScalar((knee + top * (1 - Math.exp((knee - l) / top))) / l);
    c.lerp(grey.setScalar(c.dot(LUM)), 0.25); // the air near the ground is dustier than the sky
    c.x += NIGHT.x * (1 - day);
    c.y += NIGHT.y * (1 - day);
    c.z += NIGHT.z * (1 - day);
  });
}
