import { ShaderChunk, ShaderLib, Vector3, type IUniform } from 'three';
import './haze'; // (its way from the eye to each point is used here, so it comes first)

/**
 * The soft light inside each room.
 *
 * The light of the sky and of the pale ground reaches every point of the world alike, also under a roof and behind
 * walls: three.js doesn't ask what stands between. So a closed chamber was lit as if it stood in the open, one wall blue
 * and white, the next nearly black. Here each room gets a light of its own instead: day comes in by the door, strongest
 * near it and on what faces it, and goes from stone to stone, warmer each time, into the corners.
 *
 * The rooms never change, so they are written into the shader itself as numbers: sent to the graphics card with every
 * material, as values are, they made each picture slower, and as constant arrays three times slower (ANGLE, Direct3D).
 *
 * It costs a few sums for each point and no lamps, so it runs at every level and in VR. Sun, fires and flames are left as
 * they are. At night it gives way to the light there was before.
 * ASSUMPTION: how bright each room was, and the colour of its light.
 */
export interface Room {
  /** Its inside, from corner to corner. */
  from: Vector3;
  to: Vector3;
  /** The middle of its doorway. */
  door: Vector3;
  /** How bright it is by the door (1: as a bright room), and the share of that left far from it. */
  bright: number;
  deep: number;
  /** The distance from the door (amot) at which half of the difference is gone. */
  reach: number;
  /** The colour of the light, each about 1. */
  tint: [number, number, number];
  /** Which row of rooms it stands in: most of the world is outside all of the rows, and is done with after looking at them. */
  row: number;
  /** A court open to the sky: it keeps the light of the sky, and only takes on `tint` (here brighter too) from the sunlit stone all round. */
  open?: boolean;
}

/** A little over the edge: the walls' own faces lie exactly on it. */
const EDGE = 0.12;
/** The light of a bright room by day (before exposure). */
const LIGHT = 3.2;

/** One object for every material (three copies it by reference, see haze.ts). */
const rooms: IUniform<{ day: number }> = { value: { day: 1 } };
for (const lib of Object.values(ShaderLib) as { uniforms: Record<string, IUniform> }[]) if (lib.uniforms.fogColor) lib.uniforms.rooms = rooms;

/** By day 1, at night 0 (Stage.daytime). */
export function roomsAt(day: number): void {
  rooms.value.day = day;
}

const n = (v: number) => v.toFixed(3);
const v3 = (v: Vector3) => `vec3( ${n(v.x)}, ${n(v.y)}, ${n(v.z)} )`;
const inside = (from: Vector3, to: Vector3) => `all( greaterThan( at, ${v3(from)} ) ) && all( lessThan( at, ${v3(to)} ) )`;
/** The ground a row of rooms stands on. */
const around = (row: Room[]) =>
  `( at.x > ${n(Math.min(...row.map((r) => r.from.x)) - EDGE)} && at.x < ${n(Math.max(...row.map((r) => r.to.x)) + EDGE)} && at.z > ${n(Math.min(...row.map((r) => r.from.z)) - EDGE)} && at.z < ${n(Math.max(...row.map((r) => r.to.z)) + EDGE)} )`;
const edged = (r: Room) => [r.from.clone().subScalar(EDGE), r.to.clone().addScalar(EDGE)] as const;

/** Give the rooms their light. Once, when the world is built and before anything is drawn. */
export function lightRooms(all: Room[]): void {
  const rows = [...new Set(all.map((r) => r.row))].map((row) => all.filter((r) => r.row === row));
  ShaderChunk.fog_pars_fragment += /* glsl */ `
  #if defined( STANDARD ) && defined( USE_FOG )
    struct Rooms { float day; };
    uniform Rooms rooms;
  #endif
`;
  ShaderChunk.aomap_fragment += /* glsl */ `
  #if defined( STANDARD ) && defined( USE_FOG )
  {
    vec3 at = cameraPosition + vFogWay;
    // most of the world is in none of the rows. A loop that runs once or not at all, for the compilers of Windows
    // work out both sides of an if, and then every stone outside would pay for the light in here
    int near = at.y > ${n(Math.min(...all.map((r) => r.from.y)) - EDGE)} && at.y < ${n(Math.max(...all.map((r) => r.to.y)) + EDGE)} && ( ${rows.map(around).join(' || ')} ) ? 1 : 0;
    for ( int k = 0; k < near; k ++ ) {
      vec3 from, to, door, tint;
      float bright = 0.0, deep, reach;
${all.map((r, i) => `      ${i ? 'else ' : ''}if ( ${inside(...edged(r))} ) { from = ${v3(r.from)}; to = ${v3(r.to)}; door = ${v3(r.door)}; tint = vec3( ${r.tint.map(n).join(', ')} ); bright = ${n(r.open ? -1 : r.bright * LIGHT)}; deep = ${n(r.deep)}; reach = ${n(r.reach)}; }`).join('\n')}
      if ( bright < 0.0 ) {
        // (less and less of it higher up, and none where the box ends: the outer walls go on above it)
        float share = rooms.day * smoothstep( 1.0, 5.0, length( door.xz - at.xz ) ) * ( 1.0 - smoothstep( 0.3, 1.0, ( at.y - from.y ) / ( to.y - from.y ) ) );
        reflectedLight.indirectDiffuse *= mix( vec3( 1.0 ), tint, share );
        reflectedLight.indirectSpecular *= mix( vec3( 1.0 ), tint * 0.6, share * step( metalnessFactor, 0.5 ) * smoothstep( 0.5, 0.8, roughnessFactor ) );
      } else if ( bright > 0.0 ) {
        vec3 way = door - at;
        float far = length( way );
        float by = far / reach;
        vec3 face = inverseTransformDirection( normal, viewMatrix );
        // what faces the door sees the day; what is turned from it, or to the roof, sees only stone
        float sees = 0.72 + 0.28 * dot( face, way / max( far, 0.01 ) ) + 0.14 * face.y;
        float level = bright * mix( deep, 1.0, 1.0 / ( 1.0 + by * by ) ) * sees;
        // less of it in the corners and along the foot of the walls
        vec3 gap = min( at - from, to - at );
        float mid = max( min( gap.x, gap.y ), min( max( gap.x, gap.y ), gap.z ) ); // the second nearest side
        level *= 0.74 + 0.26 * smoothstep( 0.0, 2.6, mid );
        // in the doorway the light of outside goes over into that of the room, so no one is cut in two there
        float share = rooms.day * smoothstep( 0.4, 3.4, length( way.xz ) );
        // (the picture is exposed longer while the sun is low)
        vec3 soft = level * mix( 0.45, 1.0, rooms.day ) * tint;
        reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, soft * BRDF_Lambert( material.diffuseContribution ), share );
        // and polished things mirror the room, not the open sky; on rough stone nothing of the sky is left
        float mirror = max( metalnessFactor, 1.0 - roughnessFactor );
        float dim = clamp( level * 0.2, 0.1, 1.0 ) * mix( 0.1, 1.0, mirror * mirror );
        reflectedLight.indirectSpecular *= mix( vec3( 1.0 ), tint * dim, share );
      }
    }
  }
  #endif
`;
}
