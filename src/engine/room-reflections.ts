import {
  CubeCamera, HalfFloatType, ShaderChunk, ShaderLib, Vector3, WebGLCubeRenderTarget,
  type IUniform, type Light, type Object3D, type Texture, type WebGLRenderTarget,
} from 'three';
import type { Layout } from '../world/temple';
import { HEICHAL as H } from '../world/measurements';
import type { Stage } from './stage';

/**
 * What shines in the Heichal mirrors the Heichal: the gold of the walls across from it, the light in
 * the gate and the light of the Menorah, and not the open sky, as everything outside does.
 *
 * The hall is drawn once from its middle, all the way round. A shiny surface looks up in that picture
 * what it mirrors, worked out for where it stands in the room (the walls are flat, so it is known
 * where a look from any point meets them). It holds for everything while it is in there: vessels,
 * clothes, and what the player has in hand.
 *
 * The picture is made anew only when the light changes (the sun, the doors, the lamps) and someone is
 * near enough to see, one side in a frame. The rest of the time it costs hardly anything, so it runs on
 * every quality level and in VR. People and vessels are not in it. ?noroom to compare.
 */

interface RoomValues {
  map: Texture | null;
  lo: Vector3;
  hi: Vector3;
  /** where the picture was taken from */
  at: Vector3;
  /** 0 = everything mirrors the sky */
  on: number;
  gain: number;
}

/**
 * The picture is of light that came straight from the sun, the sky and the lamps. Between walls of gold it
 * goes on from one to the other many times more. ASSUMPTION: how much that adds.
 */
const BOUNCES = 1.6;

/** One object for every material, copied by reference (as the haze is). */
const room: IUniform<RoomValues> = { value: { map: null, lo: new Vector3(), hi: new Vector3(), at: new Vector3(), on: 0, gain: BOUNCES } };

const swap = (text: string, from: string, to: string): string => {
  if (!text.includes(from)) console.warn('room reflections: the three.js shader has changed:', from);
  return text.replace(from, to);
};

/** (once, before any material is compiled) */
function install(): void {
  for (const lib of [ShaderLib.standard, ShaderLib.physical] as { uniforms: Record<string, IUniform> }[]) lib.uniforms.room = room;
  let c = ShaderChunk.envmap_physical_pars_fragment;
  c = swap(
    c,
    '#ifdef USE_ENVMAP',
    /* glsl */ `#ifdef USE_ENVMAP
    #if defined( STANDARD ) && defined( ENVMAP_TYPE_PMREM )
      #define ROOM_REFLECTIONS
      struct Room { samplerCube map; vec3 lo; vec3 hi; vec3 at; float on; float gain; };
      uniform Room room;
      /** how much of what this point mirrors is the room (0 outside it) */
      float roomShare = 0.0;
    #endif`,
  );
  c = swap(
    c,
    'return envMapColor.rgb * envMapIntensity;',
    /* glsl */ `
    vec3 mirrored = envMapColor.rgb * envMapIntensity;
    #ifdef ROOM_REFLECTIONS
      if ( room.on > 0.0 ) {
        // (in VR the view is scaled: see haze.ts)
        vec3 p = cameraPosition - ( transpose( mat3( viewMatrix ) ) * vViewPosition ) / dot( viewMatrix[ 0 ].xyz, viewMatrix[ 0 ].xyz );
        vec3 inside = min( p - room.lo, room.hi - p );
        roomShare = room.on * smoothstep( -0.3, 0.0, min( inside.x, min( inside.y, inside.z ) ) );
        if ( roomShare > 0.0 ) {
          p = clamp( p, room.lo, room.hi );
          vec3 way = mix( vec3( 1e-5 ), reflectVec, step( 1e-5, abs( reflectVec ) ) );
          vec3 far = max( ( room.hi - p ) / way, ( room.lo - p ) / way );
          vec3 seen = p + way * min( far.x, min( far.y, far.z ) ) - room.at;
          mirrored = mix( mirrored, textureLod( room.map, seen, roughnessToMip( roughness ) ).rgb * room.gain, roomShare );
        }
      }
    #endif
    return mirrored;`,
  );
  ShaderChunk.envmap_physical_pars_fragment = c;
  // Indoor materials (heichalInterior.ts) take away most of the sky's light. What the room itself
  // sends has already been dimmed so.
  ShaderChunk.aomap_fragment = swap(
    ShaderChunk.aomap_fragment,
    'reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );',
    /* glsl */ `float specularShade = computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
    #ifdef ROOM_REFLECTIONS
      specularShade = mix( specularShade, 1.0, roomShare );
    #endif
    reflectedLight.indirectSpecular *= specularShade;`,
  );
}
install();

/** Pixels along a side of the picture (the same as the sky's: it is part of every material's shader). */
const SIZE = 256;
/** From how high over the floor the room is drawn (amot). */
const HEIGHT = 7;
/** The least time between two pictures while the light goes on changing (s). */
const EVERY = 0.25;
/** The sun moved this much (degrees): a new picture. */
const SUN_STEP = 1;
/** Seen from this far before the Ulam (amot), through the open gate. */
const SEEN_FROM = 25;

export interface RoomLight {
  /** The sun's height and direction, in degrees. */
  sun: () => [number, number];
  /** Changes with the doors and the lamps. */
  state: () => string;
}

export class RoomReflections {
  private readonly cube = new WebGLCubeRenderTarget(SIZE, { type: HalfFloatType });
  private readonly cam = new CubeCamera(0.1, 130, this.cube);
  private target: WebGLRenderTarget | null = null;
  private readonly enabled = !new URLSearchParams(location.search).has('noroom');
  /** The next side to draw; 6 = none. */
  private side = 6;
  private drawn = '';
  private drawnSun: [number, number] = [NaN, NaN];
  private since = Infinity;

  /** @param shown what the picture shows; everything else is left out, but for the lights */
  constructor(private stage: Stage, private layout: Layout, private shown: Object3D[], private light: RoomLight) {
    const r = room.value;
    const fl = layout.heichalFloor;
    r.lo.set(layout.hallWest, fl, layout.C - layout.innerHalf);
    r.hi.set(layout.hallEast, fl + H.hallHeight, layout.C + layout.innerHalf);
    r.at.set((layout.hallWest + layout.hallEast) / 2, fl + HEIGHT, layout.C);
    this.cam.position.copy(r.at);
    this.cam.coordinateSystem = stage.renderer.coordinateSystem;
    this.cam.updateCoordinateSystem();
    this.cam.updateMatrixWorld(true);
  }

  /** Draw it all at once (behind the loading screen: it also prepares the shaders). The next one near the hall draws it again. */
  prepare(): void {
    if (!this.enabled) return;
    this.draw(0, 6);
    this.drawn = '';
  }

  /** Call before the picture of the frame is drawn. @param eye where it is seen from */
  update(dt: number, eye: Vector3): void {
    if (!this.enabled) return;
    this.since += dt;
    if (this.side < 6) {
      this.draw(this.side, this.side + 1);
      return;
    }
    const L = this.layout;
    if (eye.x > L.xUlamFront + SEEN_FROM || eye.x < L.kkWest || Math.abs(eye.z - L.C) > H.frontWidth / 2) return;
    if (this.since < EVERY) return;
    const now = this.light.state();
    const [height, way] = this.light.sun();
    const [h, w] = this.drawnSun;
    if (now === this.drawn && Math.abs(height - h) < SUN_STEP && Math.abs(way - w) < SUN_STEP) return;
    this.drawn = now;
    this.drawnSun = [height, way];
    this.draw(0, 1);
  }

  private draw(from: number, to: number): void {
    const { renderer: r, scene } = this.stage;
    const was = { target: r.getRenderTarget(), xr: r.xr.enabled, shadows: r.shadowMap.autoUpdate, on: room.value.on };
    const hidden: Object3D[] = [];
    for (const o of scene.children) this.leaveOut(o, hidden);
    // drawn with the sky in the gold, or each picture would mirror the one before it
    room.value.on = 0;
    // The sun's own light is worked out apart. Its disc, looking in through the gate on some mornings,
    // would be mirrored on top of that, and burn out the whole hall.
    const disc = this.stage.showSunDisc(false);
    r.xr.enabled = false;
    r.shadowMap.autoUpdate = false;
    try {
      for (let i = from; i < to; i++) {
        r.setRenderTarget(this.cube, i);
        r.render(scene, this.cam.children[i] as never);
      }
      if (to === 6) {
        this.target = this.stage.blurred(this.cube.texture, this.target);
        room.value.map = this.target.texture;
        this.since = 0;
      }
    } finally {
      for (const o of hidden) o.visible = true;
      this.stage.showSunDisc(disc);
      room.value.on = to === 6 ? 1 : was.on;
      r.shadowMap.autoUpdate = was.shadows;
      r.xr.enabled = was.xr;
      r.setRenderTarget(was.target);
    }
    this.side = to;
  }

  /** What holds a light stays: with other lights every shader would have to be made anew. */
  private readonly holds = new WeakMap<Object3D, boolean>();
  private leaveOut(o: Object3D, hidden: Object3D[]): void {
    if (!o.visible || (o as Light).isLight || this.shown.includes(o)) return;
    let holds = this.holds.get(o);
    if (holds === undefined) {
      holds = false;
      o.traverse((c) => {
        if ((c as Light).isLight || this.shown.includes(c)) holds = true;
      });
      this.holds.set(o, holds);
    }
    if (holds) for (const c of o.children) this.leaveOut(c, hidden);
    else {
      o.visible = false;
      hidden.push(o);
    }
  }
}
