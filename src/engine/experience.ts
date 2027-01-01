import { Box3, BoxGeometry, BufferGeometry, Mesh, MeshBasicMaterial, Object3D, Raycaster, Vector3, type Camera, type Scene } from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import { AudioEngine, type PositionalSound, type Space } from './audio/engine';
import { Ambience } from './audio/ambience';
import { LeviimMusic } from './audio/music';
import type { PlayerController } from './controls';
import { Cloth, type ClothOptions } from './fx/cloth';
import { HingedDoor, type DoorOptions } from './fx/door';
import { FireEffect, SmokeColumn, type FireOptions } from './fx/fire';
import { FlameField, type FlameHandle } from './fx/flames';
import { cinema } from './cinema';
import { castNear } from './rays';
import { Interactions, type Label } from './interact';
import { Tools } from './tools';
import type { PhysicsWorld } from './physics/world';
import { haptics } from './haptics';

/**
 * Everything that makes the world feel alive, in one place: physics, effects,
 * sound and interaction. The world builders only place and tag objects; this
 * class finds the tags and brings them to life.
 *
 * How the modeling code hooks in (either way works):
 *
 * 1. Named anchors (empty Object3Ds) that are found automatically:
 *      anchor:mizbeach-fire      fire, embers, smoke column and crackling
 *      anchor:menorah-flame-N    one lamp flame each (one shared light per Menorah)
 *      anchor:ketoret-smoke      a thin column of incense smoke
 *      anchor:duchan             where the Levi'im's music comes from
 *    and groups: item:parochet (its plane meshes sway), item:menorah (look + E lights it).
 *
 * 2. userData tags on any object:
 *      fx: { type: 'fire', width, depth, height, smoke }
 *      fx: { type: 'smoke', width, depth, height }
 *      fx: { type: 'flame', size }
 *      fx: { type: 'cloth', amplitude, folds }
 *      fx: { type: 'door', hinge: 'left'|'right', angle, duration, gate: true }
 *      fx: { type: 'music' }
 *      collision / surface — see physics/tags.ts
 */

// Use BVH-accelerated raycasting everywhere.
BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
Mesh.prototype.raycast = acceleratedRaycast;

/** How often at most (s), and after how long a way (amot), it is looked again how closed in the place is, for the echo. */
const SPACE_EVERY = 1;
const SPACE_STEP = 2;

const L = {
  openGate: { he: 'פתיחת השער', en: 'Open the gate' },
  closeGate: { he: 'סגירת השער', en: 'Close the gate' },
  openDoor: { he: 'פתיחת הדלת', en: 'Open the door' },
  closeDoor: { he: 'סגירת הדלת', en: 'Close the door' },
  musicOn: { he: 'שירת הלויים', en: "Hear the Levi'im" },
  musicOff: { he: 'הפסקת השירה', en: 'Stop the music' },
  lightMenorah: { he: 'הדלקת המנורה', en: 'Light the Menorah' },
  cleanMenorah: { he: 'כיבוי הנרות (לפני הטבת הנרות)', en: 'Put out the lamps (before cleaning them)' },
} satisfies Record<string, Label>;

export type Updatable = { update(dt: number): void };

export class Experience {
  readonly physics: PhysicsWorld;
  readonly audio = new AudioEngine();
  readonly ambience: Ambience;
  readonly interactions = new Interactions();
  readonly flames = new FlameField();
  readonly fires: FireEffect[] = [];
  readonly doors: HingedDoor[] = [];
  readonly cloths: Cloth[] = [];
  readonly smoke: SmokeColumn[] = [];
  readonly tools: Tools;
  music: LeviimMusic | null = null;
  /** A line is being read aloud: the people in the background hush. */
  reading = false;
  /** Stop reading aloud (the scenario sets it): other voices are about to be heard. */
  stopReading?: () => void;
  /**
   * Everything has its time (the scenario sets these, src/scenario/index.ts): may the player start and stop
   * the Levi'im's song himself, open or shut this door, and go in between the Parochot?
   */
  mayHearSong: () => boolean = () => true;
  mayUseDoor: (door: HingedDoor) => boolean = () => true;
  mayEnterKodesh: () => boolean = () => true;
  /** Nothing else is to be done just now: pressing at the closed Parochet then tells why it is closed. */
  tellKodeshShut: () => boolean = () => false;
  /** Walk out of the Kodesh HaKodashim backwards, from wherever you stand in it (passage.ts). */
  leaveKodesh: () => void = () => {};
  private updatables: Updatable[] = [];
  private fireSounds = new Map<FireEffect, PositionalSound | null>();
  private spaceRay = Object.assign(new Raycaster(), { firstHitOnly: true });
  private spaceTimer = 0;
  /** Where the last look round for walls and a roof was made. */
  private readonly spaceAt = new Vector3(Infinity, 0, 0);
  private worlds: Object3D[] = [];
  private started = false;

  constructor(readonly scene: Scene, readonly camera: Camera, private player: PlayerController) {
    this.physics = player.physics;
    this.tools = new Tools(this.interactions, camera);
    scene.add(this.tools.hands);
    this.updatables.push(this.tools);
    this.ambience = new Ambience(this.audio);
    scene.add(this.flames);
    this.updatables.push(this.flames);
    player.onStep = (surface, running) => this.audio.footstep(surface, running);

    // Capture phase, so that when E does something here the info card doesn't also open.
    addEventListener(
      'keydown',
      (e) => {
        if (e.code !== 'KeyE' || !(this.player.enabled || cinema.active)) return;
        const past = !e.repeat && this.goOn();
        if ((this.player.enabled && this.interactions.use()) || past) e.stopImmediatePropagation();
      },
      true,
    );
    document.addEventListener(
      'mousedown',
      (e) => {
        if (e.button !== 0 || !document.pointerLockElement || !(this.player.enabled || cinema.active)) return;
        const past = this.goOn();
        if ((this.player.enabled && this.interactions.use()) || past) e.stopPropagation();
      },
      true,
    );
    // each action has its own sound (a door its creak, a tool the rustle of being taken), no generic ding
    this.tools.onTaken = () => {
      this.audio.play('take', 0.35);
      haptics.play('take');
    };
    this.tools.onReturned = () => {
      this.audio.play('place', 0.3);
      haptics.play('place');
    };
  }

  /** Someone speaks and the player wants to go on (scenario/talk.ts): true if that ended a line. */
  goOn: () => boolean = () => false;

  /** Call from the Start click: browsers only allow sound after a user gesture. */
  start(): void {
    this.audio.unlock();
    if (this.started) return;
    this.started = true;
    this.ambience.start();
    for (const f of this.fires) this.startFireSound(f);
  }

  /**
   * Bring a built world to life: find anchors and tags, create the effects,
   * then register colliders. Call once per world group after adding it to the scene.
   */
  attachWorld(root: Object3D): void {
    root.updateMatrixWorld(true);
    // Fast ray tests (interaction, acoustics) on every mesh.
    root.traverse((m) => {
      const g = (m as Mesh).isMesh ? (m as Mesh).geometry : null;
      if (g && g.getAttribute('position') && !g.boundsTree && !(g as { isInstancedBufferGeometry?: boolean }).isInstancedBufferGeometry) g.computeBoundsTree();
    });
    this.worlds.push(root);
    this.spaceAt.set(Infinity, 0, 0); // (new walls: look again)
    this.interactions.occluders = this.worlds;
    const found: Object3D[] = [];
    root.traverse((o) => found.push(o));
    for (const o of found) {
      const name = o.name;
      const fx = (typeof o.userData.fx === 'string' ? { type: o.userData.fx } : o.userData.fx) as
        | ({ type: string } & Record<string, unknown>)
        | undefined;
      if (name === 'anchor:mizbeach-fire') this.addFire(o, { width: 3.6, depth: 3.6, height: 4, smoke: 90 });
      else if (name.startsWith('anchor:menorah-flame')) this.addFlame(o);
      else if (name === 'anchor:ketoret-smoke') this.addSmoke(o, 0.2, 0.2, 18, true);
      else if (name === 'anchor:duchan') this.addMusic(o);
      else if (name === 'item:parochet') {
        o.traverse((m) => {
          if ((m as Mesh).isMesh && (m as Mesh).geometry.type === 'PlaneGeometry') this.addCloth(m as Mesh, { amplitude: 0.1, folds: 0.02 });
        });
      }
      if (!fx) continue;
      if (fx.type === 'fire') this.addFire(o, fx as FireOptions);
      else if (fx.type === 'smoke') this.addSmoke(o, (fx.width as number) ?? 1, (fx.depth as number) ?? 1, (fx.height as number) ?? 40, !!fx.thin);
      else if (fx.type === 'flame') this.addFlame(o, fx.size as number | undefined);
      else if (fx.type === 'cloth' && (o as Mesh).isMesh) this.addCloth(o as Mesh, fx as ClothOptions);
      else if (fx.type === 'door') this.addDoor(o, fx as DoorOptions & { gate?: boolean; pair?: string });
      else if (fx.type === 'music') this.addMusic(o);
    }
    this.physics.scan(root);
  }

  addFire(at: Object3D, o: FireOptions = {}): FireEffect {
    const fire = new FireEffect(o);
    at.add(fire);
    this.fires.push(fire);
    this.updatables.push(fire);
    this.blockFire(fire);
    if (this.started) this.startFireSound(fire);
    return fire;
  }

  /**
   * Nobody walks into a fire: an unseen box round it, a little wider than the flames (the wood and
   * the rim of the pit stand out past them), from under the wood to well above a step's height.
   */
  private blockFire(fire: FireEffect): void {
    const p = fire.getWorldPosition(new Vector3());
    const hx = fire.width / 2 + 0.7;
    const hz = fire.depth / 2 + 0.7;
    this.physics.addBox(new Box3(new Vector3(p.x - hx, p.y - 2.5, p.z - hz), new Vector3(p.x + hx, p.y + 3, p.z + hz)));
  }

  private startFireSound(fire: FireEffect): void {
    if (this.fireSounds.has(fire)) return;
    this.fireSounds.set(fire, null);
    this.audio.whenReady(() => {
      const size = Math.sqrt(fire.width * fire.depth);
      this.fireSounds.set(fire, this.audio.playAt(fire, 'fire', { loop: true, volume: 0.5 + size * 0.12, refDistance: 3 + size }));
    });
  }

  addSmoke(at: Object3D, width: number, depth: number, height: number, thin = false): SmokeColumn {
    const s = new SmokeColumn(width, depth, height, thin);
    at.add(s);
    this.smoke.push(s);
    this.updatables.push(s);
    return s;
  }

  addFlame(at: Object3D, size?: number): FlameHandle {
    return this.flames.addFlame(at, size);
  }

  addCloth(mesh: Mesh, o?: ClothOptions): Cloth {
    const c = new Cloth(mesh, o);
    this.cloths.push(c);
    this.updatables.push(c);
    return c;
  }

  /**
   * Make a door leaf swing, with sound and "press E" to open it.
   * Call before attachWorld/scan, or call physics.remove + scan again after.
   */
  addDoor(leaf: Object3D, o: DoorOptions & { gate?: boolean; interactive?: boolean; pair?: string } = {}): HingedDoor {
    const gate = o.gate ?? true;
    makeSolidLeaf(leaf);
    const door = new HingedDoor(leaf, { duration: gate ? 4 : 1.6, ...o });
    door.pair = o.pair;
    door.onMove = () => {
      // One sound for a pair of leaves.
      if (o.pair && this.doors.find((x) => x.pair === o.pair) !== door) return;
      // The great doors of the Heichal were heard as far as Yericho (Tamid 3:8):
      // loud near them, and still clearly heard anywhere on Har HaBayit.
      const great = o.pair === 'heichal';
      this.audio.playAt(leaf, gate ? 'gate' : 'door', { volume: great ? 2.6 : gate ? 1.2 : 0.7, refDistance: great ? 60 : gate ? 10 : 4 });
      if (great) this.audio.play('gate', 0.9); // the far-carrying part, everywhere
    };
    this.doors.push(door);
    this.updatables.push(door);
    if (o.interactive ?? true) {
      this.interactions.register({
        object: leaf,
        range: 10,
        enabled: () => this.mayUseDoor(door),
        label: () => (door.isOpen ? (gate ? L.closeGate : L.closeDoor) : gate ? L.openGate : L.openDoor),
        use: () => {
          // Leaves that share a `pair` name open together (the two halves of a gate).
          const pair = o.pair;
          const open = !door.isOpen;
          for (const d of pair ? this.doors.filter((x) => x.pair === pair) : [door]) d.set(open);
          haptics.play(gate ? 'gate' : 'door');
        },
      });
    }
    return door;
  }

  addMusic(at: Object3D): LeviimMusic {
    this.music = new LeviimMusic(this.audio, at);
    const m = this.music;
    // An invisible box around the spot, so there is something to look at.
    const hit = new Mesh(new BoxGeometry(10, 5, 4), new MeshBasicMaterial());
    hit.visible = false;
    hit.position.y = 1.5;
    hit.userData.collision = 'none';
    at.add(hit);
    this.interactions.register({
      object: hit,
      range: 14,
      label: () => (m.isPlaying ? L.musicOff : L.musicOn),
      enabled: () => !this.tools.held && this.mayHearSong(), // with a trumpet in hand, E blows it
      use: () => m.toggle(),
    });
    return m;
  }

  /** Where the player's eyes are, in world space. */
  get eye(): Vector3 {
    return this.camera.getWorldPosition(new Vector3());
  }

  /** Where the player himself stands, whatever the camera shows. */
  get feet(): Vector3 {
    return this.player.position;
  }
  /** Which way he faces on the level, whatever the camera shows. */
  get facing(): Vector3 {
    const a = this.player.turned;
    return new Vector3(-Math.sin(a), 0, -Math.cos(a));
  }

  /** Which way the player looks, in world space. */
  get gaze(): Vector3 {
    return this.camera.getWorldDirection(new Vector3());
  }

  /** The player stands still (but looks round), or walks again. */
  standStill(on: boolean): void {
    this.player.standing = on;
  }

  /** How far down he is bent, to reach a thing that stands low (0: upright). */
  set stoop(down: number) {
    this.player.stoop = down;
  }
  /** How far his head and shoulders are over the thing he reaches to (controls.ts). */
  get over(): Vector3 {
    return this.player.over;
  }
  get stoop(): number {
    return this.player.stoop;
  }

  /** The headset looks and its controllers hold (then no scene may turn the view). */
  get inHeadset(): boolean {
    return !!this.tools.anchor;
  }

  /** Put the player at (x, z), looking the way he does (a scene that needs him in one exact place). */
  stand(x: number, z: number): void {
    const g = this.gaze;
    this.player.setPose(x, z, (Math.atan2(-g.x, -g.z) * 180) / Math.PI, this.player.position.y);
  }
  /** The same as one step of a walk: the camera comes along in this very frame, and the body with it. */
  step(x: number, z: number): void {
    this.stand(x, z);
    this.player.seeFromHere();
  }
  /** Turn the player's eyes to a point at once (while a scene moves the camera). */
  look(at: Vector3): void {
    this.player.turnToward(at, 10);
  }

  /** Turn the player's eyes gently toward a point, a frame at a time. */
  turnToward(at: Vector3, dt: number): void {
    this.player.turnToward(at, dt);
  }

  /** Flames grouped by their parent (one Menorah). */
  get menorahFlames(): Map<Object3D, FlameHandle[]> {
    return this.flames.byParent;
  }

  /** Run something every frame (effects added by activities). Returns a function that stops it. */
  addUpdatable(u: Updatable): () => void {
    this.updatables.push(u);
    return () => {
      const i = this.updatables.indexOf(u);
      if (i >= 0) this.updatables.splice(i, 1);
    };
  }

  /** Every frame, after the player moved. */
  update(dt: number): void {
    for (const u of this.updatables) u.update(dt);
    this.interactions.update(this.camera);
    this.audio.update(this.camera);
    this.spaceTimer -= dt;
    if (this.spaceTimer <= 0) {
      this.spaceTimer = 0.3;
      // looking for the walls and the roof takes long: only once he has moved on
      if (this.camera.position.distanceToSquared(this.spaceAt) > SPACE_STEP ** 2) {
        this.spaceAt.copy(this.camera.position);
        this.spaceTimer = SPACE_EVERY;
        this.audio.setSpace(this.detectSpace());
      }
      this.ambience.setHush(this.reading ? 0.35 : this.music?.isPlaying ? 0.25 : 1);
    }
  }

  /** Indoors if there's a roof overhead; a courtyard if walled in on most sides. */
  private detectSpace(): Space {
    if (!this.worlds.length) return 'open';
    const p = this.camera.position;
    const r = this.spaceRay;
    r.far = 120;
    r.set(p, new Vector3(0, 1, 0));
    if (castNear(r, this.worlds).length) return 'hall';
    r.far = 70;
    let walls = 0;
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      r.set(p, new Vector3(x, 0.15, z).normalize());
      if (castNear(r, this.worlds).length) walls++;
    }
    return walls >= 3 ? 'courtyard' : 'open';
  }
}

/**
 * A closed door or gate can't be walked through: its biggest part (the slab of the leaf) gets a
 * box collider that swings with it. The studs and panels on it stay out of the physics, so the
 * many gates don't each add dozens of moving colliders.
 */
function makeSolidLeaf(leaf: Object3D): void {
  let big: Mesh | null = null;
  let most = 0;
  const size = new Vector3();
  leaf.updateWorldMatrix(true, true);
  leaf.traverse((m) => {
    const mesh = m as Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox!.getSize(size).multiply(mesh.getWorldScale(new Vector3()));
    const v = size.x * size.y * size.z;
    if (v > most) {
      most = v;
      big = mesh;
    }
    if (mesh.userData.collision === undefined) mesh.userData.collision = 'none';
  });
  if (big) (big as Mesh).userData.collision = 'solid';
}
