import {
  ACESFilmicToneMapping,
  Color,
  CubeTexture,
  DirectionalLight,
  Fog,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  CircleGeometry,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  ShaderChunk,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { hazeSky, updateHaze } from './haze';
import './room-reflections'; // (its part of the shaders, before any is compiled)
import { PostEffects } from './post';
import { settingsFor, type QualitySettings, type QualityTier } from './quality';

// Lighting balance by day, tuned together (ACES tone mapping). A strong, warm sun and little sky
// light: that is what gives the stone its shape and keeps white walls from burning out.
// The night's own values are in daylight.ts.
const EXPOSURE = 0.4;
const SUN = 4.4;
const HEMI = 0.4;
const ENV = 0.36;
/**
 * Metals (gold doors, silver, bronze) are seen almost only by what they reflect, so they get more
 * of it than the stone gets sky light. It is done here for every material at once: three ignores
 * a material's own `envMapIntensity` when the reflections come from `scene.environment`.
 */
const METAL_REFLECTIONS = 2.2;
{
  const plain = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';
  if (!ShaderChunk.lights_fragment_maps.includes(plain)) console.warn('metal reflections: the three.js shader has changed');
  ShaderChunk.lights_fragment_maps = ShaderChunk.lights_fragment_maps.replace(
    plain,
    `vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * mix( 1.0, ${METAL_REFLECTIONS.toFixed(1)}, metalnessFactor );
    #ifdef ROOM_REFLECTIONS
      // inside a room it is what the room really sends (room-reflections.ts)
      iblRadiance /= mix( 1.0, mix( 1.0, ${METAL_REFLECTIONS.toFixed(1)}, metalnessFactor ), roomShare );
    #endif`,
  );
}
const ENV_SKY_TURBIDITY = 10;
const ENV_SKY_RAYLEIGH = 0.5;
/** Where the last stretch of the view, that goes over into the haze, begins (share of the view's distance). */
const FOG_FROM = 0.65;
/** Half-width of the shadow box around the player, in amot (tall walls at a low sun need it wide). */
const SHADOW_SPAN = 160;
/**
 * The shadows are redrawn once in this many frames. What stands still looks the same either way; the shadow of one
 * who walks moves on in small steps, ten a second at sixty frames.
 */
const SHADOW_EVERY = 6;
/** Things smaller than this (radius, in amot) cast no shadow of their own: it is hardly seen, and there are hundreds. */
const SMALL = 1.5;
/** A move of the shadow box larger than this (in amot) in one go redraws the shadows at once. */
const SHADOW_JUMP = 4;
/** The clouds' pace, against the sky model's own: about a third of a degree a second overhead. */
const CLOUD_PACE = 0.1;
/** Face size of the environment map. */
const ENV_SIZE = 256;

/** How much is seen from top to bottom, in degrees (more on an upright phone: resize()). */
const FOV = 70;

/**
 * Renderer, camera, sky, sun and image-based lighting.
 * Axes: +X = east, -Z = north, +Y = up. 1 unit = 1 amah.
 */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly sun: DirectionalLight;
  private sky: Sky;
  private pmrem: PMREMGenerator;
  private readonly sunDir = new Vector3();
  /** Unit vector toward the sun (the same object always; it changes as the sun moves). */
  get sunDirection(): Vector3 {
    return this.sunDir;
  }
  /** Shade in corners, glow and colour grade; null on the lower quality levels. */
  post: PostEffects | null = null;
  private resolutionScale = 1;
  /** The exposure for the time of day (daylight.ts). */
  exposure = EXPOSURE;
  /** 1 in full daylight, 0 at night (daylight.ts). */
  daytime = 1;
  /** How much brighter the eyes see now than in the open, used to a dim place (eyes.ts). */
  adaptation = 1;
  /** Colour of the sunlit ground as the environment map sees it (call setSun to rebuild). */
  groundBounce = new Color(0xf6e2c2);
  quality: QualitySettings;

  constructor(container: HTMLElement, public tier: QualityTier) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // asking after every shader whether it is all right makes the browser stop and wait for it
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.type = PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.quality = settingsFor(tier);
    this.camera = new PerspectiveCamera(FOV, 1, 0.1, this.quality.viewDistance);

    this.sky = new Sky();
    this.sky.name = 'sky';
    this.sky.scale.setScalar(20000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4;
    u.rayleigh.value = 1.2;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.8;
    hazeSky(this.sky.material);
    this.scene.add(this.sky);

    // only hides the end of what is drawn; the haze itself, and its colour, are in haze.ts
    this.scene.fog = new Fog(new Color(0xd8cdb8), this.quality.viewDistance * FOG_FROM, this.quality.viewDistance);

    // A little sky/ground fill; most of the soft light now comes from the environment map.
    this.scene.add(new HemisphereLight(0xe2e2e0, 0xb8a488, HEMI));

    this.sun = new DirectionalLight(0xffe6c0, SUN);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.04;
    // PCFShadowMap samples a disk of this many texels: soft edges (PCFSoftShadowMap is gone in r187)
    this.sun.shadow.radius = 3;
    this.sun.shadow.autoUpdate = false; // refreshShadows decides when
    this.scene.add(this.sun, this.sun.target);

    this.pmrem = new PMREMGenerator(this.renderer);
    this.setSun(38, 110); // morning sun, from the east-south-east
    this.scene.environmentIntensity = ENV;
    this.applyQuality(tier);

    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** elevation and azimuth in degrees (azimuth 0 = north, 90 = east). Moves the sun and rebuilds the reflections. */
  setSun(elevation: number, azimuth: number, disc = true): void {
    this.aimSun(elevation, azimuth, disc);
    this.updateEnvironment();
  }

  /** Moves the clouds slowly on, from the west (the reflections follow when the sun next moves them). */
  drift(seconds: number): void {
    this.sky.material.uniforms.time.value = -seconds * CLOUD_PACE;
  }

  /**
   * Only moves the sun: its direction (and with it every shadow), and the sun in the drawn sky.
   * Cheap enough for every frame; the reflections follow on the next updateEnvironment.
   */
  aimSun(elevation: number, azimuth: number, disc = true): void {
    this.sky.material.uniforms.showSunDisc.value = disc ? 1 : 0;
    const phi = MathUtils.degToRad(90 - elevation);
    const theta = MathUtils.degToRad(azimuth);
    // azimuth measured clockwise from north (-Z) toward east (+X)
    this.sunDir.set(Math.sin(phi) * Math.sin(theta), Math.cos(phi), -Math.sin(phi) * Math.cos(theta));
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    updateHaze(this.sky.material, this.sunDir, this.exposure, this.daytime);
  }

  /** What the environment map is made from: a hazier copy of the sky over warm ground (built once, reused). */
  private envScene: Scene | null = null;
  private envSky: Sky | null = null;
  private envGround: Mesh<CircleGeometry, MeshBasicMaterial> | null = null;
  private envTarget: WebGLRenderTarget | null = null;

  /**
   * Rebuild the reflections (and the soft light from the sky and ground) for the current sky.
   * The size stays the same always: the map's size is part of every material's shader, so a
   * new size would recompile them all (a long freeze).
   */
  updateEnvironment(): void {
    if (!this.envScene) {
      // Reflections on gold/marble come from the sky itself.
      this.envScene = new Scene();
      this.envSky = new Sky();
      this.envSky.scale.setScalar(1000);
      this.envScene.add(this.envSky);
      // Sunlit limestone all around: reflections and shade pick up warm light bounced off the
      // courtyards instead of only blue sky.
      this.envGround = new Mesh(new CircleGeometry(900, 32), new MeshBasicMaterial({ color: this.groundBounce, fog: false }));
      this.envGround.rotation.x = -Math.PI / 2;
      this.envGround.position.y = -4;
      this.envScene.add(this.envGround);
    }
    const su = this.envSky!.material.uniforms;
    for (const k of Object.keys(su)) {
      const src = this.sky.material.uniforms[k].value;
      if (src?.copy) su[k].value.copy(src);
      else su[k].value = src;
    }
    // Reflections see a hazier, paler sky than the one drawn: the saturated blue made shiny
    // tools (and the blood in them) look blue-purple when held up. Real reflections of a sunny
    // sky are mostly bright haze near the horizon and around the sun.
    su.turbidity.value = ENV_SKY_TURBIDITY;
    su.rayleigh.value = ENV_SKY_RAYLEIGH;
    this.envGround!.material.color.copy(this.groundBounce);
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 2000, { size: ENV_SIZE });
    // the whole old target (its framebuffer too), not just its texture
    this.envTarget?.dispose();
    this.envTarget = rt;
    this.scene.environment = rt.texture;
  }

  /** Whether the drawn sky has the sun in it. Returns how it was. */
  showSunDisc(on: boolean): boolean {
    const u = this.sky.material.uniforms.showSunDisc;
    const was = !!u.value;
    u.value = on ? 1 : 0;
    return was;
  }

  /** The picture of a room all round, made ready for rough and smooth surfaces to mirror. */
  blurred(cube: CubeTexture, into: WebGLRenderTarget | null): WebGLRenderTarget {
    return this.pmrem.fromCubemap(cube, into as never);
  }

  applyQuality(tier: QualityTier): void {
    this.tier = tier;
    this.quality = settingsFor(tier);
    const q = this.quality;
    this.renderer.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    this.sizeShadows();
    this.post?.dispose();
    // ?nopost to compare
    const post = q.post > 0 && PostEffects.supported(this.renderer) && !new URLSearchParams(location.search).has('nopost');
    this.post = post ? new PostEffects(this.renderer, { aoSamples: q.post }) : null;
    this.camera.far = q.viewDistance;
    (this.scene.fog as Fog).near = q.viewDistance * FOG_FROM;
    (this.scene.fog as Fog).far = q.viewDistance;
    this.resize();
    this.scene.traverse((o) => {
      const m = (o as { material?: { map?: { anisotropy: number; needsUpdate: boolean } } }).material;
      if (m?.map) {
        m.map.anisotropy = q.anisotropy;
        m.map.needsUpdate = true;
      }
    });
  }

  private sizeShadows(): void {
    const { shadow } = this.sun;
    const size = this.quality.shadowMapSize;
    if (shadow.map && shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  private resizeDue = false;

  /**
   * Takes effect at the start of the next render. Changing the canvas size wipes the canvas, so
   * doing it after a frame was drawn would show that frame as a dark flash.
   */
  setResolutionScale(scale: number): void {
    this.resolutionScale = scale;
    this.resizeDue = true;
  }

  /** Keep the shadow camera centred on the player so nearby shadows stay sharp. */
  followSun(center: Vector3): void {
    const span = SHADOW_SPAN;
    const cam = this.sun.shadow.camera;
    cam.left = -span;
    cam.right = span;
    cam.top = span;
    cam.bottom = -span;
    cam.near = 1;
    cam.far = 1200;
    cam.updateProjectionMatrix();
    // snap to texel grid to avoid shimmering while walking
    const texel = (span * 2) / this.sun.shadow.mapSize.x;
    const cx = Math.round(center.x / texel) * texel;
    const cz = Math.round(center.z / texel) * texel;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx + this.sunDir.x * 500, this.sunDir.y * 500, cz + this.sunDir.z * 500);
  }

  /** What is small casts no shadow (see SMALL). Call once the world is built; people always cast theirs. */
  dropSmallShadows(): void {
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((o) => {
      const m = o as Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
      if (!m.isMesh || !m.castShadow || m.isInstancedMesh || m.isSkinnedMesh) return;
      const scale = m.matrixWorld.getMaxScaleOnAxis();
      if (scale < 1e-3) return; // shrunk away for now: its size isn't known
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      if (m.geometry.boundingSphere!.radius * scale < SMALL) m.castShadow = false;
    });
  }

  /** One in how many frames redraws the shadows (1 = every frame). */
  shadowEvery = SHADOW_EVERY;
  private shadowAge = 0;
  private readonly shadowCentre = new Vector3(Infinity, 0, 0);

  /**
   * Redrawing the shadow map means drawing the whole Temple once more, so it isn't done every
   * frame. Between redraws three keeps the map together with the matrix it was drawn with, so
   * the shadows stay in place while the player walks. With no sunlight nothing is redrawn.
   */
  private refreshShadows(): void {
    const { shadow, target, intensity } = this.sun;
    this.shadowAge++;
    if (shadow.map) {
      if (intensity <= 0) return;
      const jumped = target.position.distanceToSquared(this.shadowCentre) > SHADOW_JUMP ** 2;
      if (this.shadowAge < this.shadowEvery && !jumped) return;
    }
    this.shadowAge = 0;
    this.shadowCentre.copy(target.position);
    shadow.needsUpdate = true;
  }

  /** In VR: the camera inside the player's rig that the headset drives (src/engine/xr.ts). */
  xrCamera: PerspectiveCamera | null = null;
  /** In VR: called around each render (true before, false after), to adjust for the rig's scale. */
  xrRender: ((before: boolean) => void) | null = null;

  resize(): void {
    if (this.renderer.xr.isPresenting) return; // the headset sets the size
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality.maxPixelRatio) * this.resolutionScale);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // a screen taller than wide (a phone held upright) sees very little to the sides: open the view
    this.camera.fov = FOV * (1 + 0.36 * Math.max(0, 1 - Math.max(0.5, w / h)));
    this.camera.updateProjectionMatrix();
  }

  /** Prepare every shader, for the way the world is really drawn (into the effects' picture, or the screen). */
  async compile(): Promise<void> {
    this.renderer.setRenderTarget(this.post?.target ?? null);
    const ready = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    await ready;
  }

  /**
   * Do behind the loading screen what the first frames would otherwise stop for (seconds, right
   * after the click that enters): send every texture to the graphics card, prepare the shaders,
   * and draw the whole world once, shadows too, also what the camera doesn't see yet.
   * `onProgress` gets 0..1. `soon`: what is hidden in these now will be shown shortly (the opening's people in
   * their other poses), so it is drawn this once too.
   */
  async warmUp(onProgress: (f: number) => void, soon: Object3D[] = []): Promise<void> {
    const breathe = () => new Promise((r) => setTimeout(r, 0));
    const textures = new Set<Texture>();
    const add = (v: unknown) => {
      const t = v as (Texture & { isCubeTexture?: boolean; isData3DTexture?: boolean; isDataArrayTexture?: boolean }) | null;
      if (t?.isTexture && t.version > 0 && !t.isRenderTargetTexture && !t.isCubeTexture && !t.isData3DTexture && !t.isDataArrayTexture) textures.add(t);
    };
    this.scene.traverse((o) => {
      const m = (o as Mesh).material;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
        Object.values(mat).forEach(add);
        const u = (mat as { uniforms?: Record<string, { value: unknown }> }).uniforms;
        if (u) for (const k of Object.keys(u)) add(u[k]?.value);
      }
    });
    let done = 0;
    let since = performance.now();
    for (const t of textures) {
      this.renderer.initTexture(t);
      done++;
      if (performance.now() - since < 40) continue;
      onProgress((0.6 * done) / textures.size);
      await breathe();
      since = performance.now();
    }
    onProgress(0.6);
    await this.compile();
    onProgress(0.8);
    await breathe();
    const culled: Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.frustumCulled) return;
      o.frustumCulled = false;
      culled.push(o);
    });
    const hidden: Object3D[] = [];
    for (const root of soon) root.traverse((o) => void (o.visible || hidden.push(o)));
    for (const o of hidden) o.visible = true;
    try {
      this.followSun(this.camera.position);
      this.render();
    } finally {
      for (const o of culled) o.frustumCulled = true;
      for (const o of hidden) o.visible = false;
    }
    // wait until the graphics card has really finished
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    onProgress(1);
  }

  render(): void {
    if (this.resizeDue && !this.renderer.xr.isPresenting) {
      this.resizeDue = false;
      this.resize();
    }
    this.renderer.toneMappingExposure = this.exposure * this.adaptation;
    this.refreshShadows();
    if (this.xrCamera && this.renderer.xr.isPresenting) {
      this.xrRender?.(true);
      this.renderer.render(this.scene, this.xrCamera);
      this.xrRender?.(false);
      return;
    }
    if (this.post) this.post.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }
}
