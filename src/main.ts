import './style.css';
import { Box3, Frustum, Matrix4, Object3D, Timer, Vector3 } from 'three';
import { Stage } from './engine/stage';
import { skipWhatStandsStill } from './engine/still';
import { PlayerBody } from './engine/player-body';
import { BeforeWalls } from './engine/before-walls';
import { cinema } from './engine/cinema';
import { loadModels, updateModelAnimations } from './world/models';
import { afterPeopleAnimation, people, setPeopleGaze, updatePeople } from './world/people';
import * as peopleKit from './world/people';
import { sampleHand } from './world/personHands';
import { songNear } from './scenario/scenarios';
import { buildCrowds } from './world/crowds';
import { Murmurs } from './world/murmur';
import { DoveVoices } from './world/dove-voice';
import { isSilent, momentOf, PassingWords } from './world/passing';
import { mergeStatic } from './engine/merge-static';
import { PlayerController } from './engine/controls';
import { XRMode, headsetBrowser } from './engine/xr';
import { addVrButtons } from './ui/vr-button';
import { AdaptiveResolution, LOWEST, TOO_SLOW, detectTier, isTouchDevice } from './engine/quality';
import { LEVELS } from './world/measurements';
import { SteadyPace } from './engine/pace';
import { Experience } from './engine/experience';
import { blockHearthLight } from './engine/fx/fire';
import { Daylight } from './engine/daylight';
import { LightShafts } from './engine/fx/shafts';
import { RoomReflections } from './engine/room-reflections';
import { Hud } from './ui/hud';
import { addInteractPrompt, addRescueUi, addSoundButton } from './ui/sound-ui';
import { addShirPanel } from './ui/shir-ui';
import { addShortcuts } from './ui/shortcuts';
import { setTrumpetSample } from './engine/audio/music';
import { setupFreeCursor } from './ui/free-cursor';
import { addTouchSticks } from './ui/touch-sticks';
import { addGuideUi, addHeldBadge } from './ui/activity-ui';
import { setupActivities } from './engine/activities';
import { setupParochetPassage } from './engine/passage';
import { setupScenarios } from './scenario';
import { Eyes } from './engine/eyes';
import { Explorer } from './ui/explore';
import { buildSite } from './world/site';
import { buildTemple } from './world/temple';
import { buildVessels } from './world/vessels';
import { setTrumpeters, Trumpeters, trumpetersBlow } from './world/trumpeters';
import { buildWorkers } from './world/workers';
import { buildAzaraWork } from './world/azaraWork';
import { buildLishkot } from './world/lishkot';
import { buildHeichalInterior, makeIndoor } from './world/heichalInterior';
import { shadeUlam } from './world/ulamShade';
import { loadPhotos } from './world/photoTextures';
import { prepareTextures } from './world/textures';
import { waterTime } from './world/water';
import { loadBroke, loadDone, loadFailed, loadGate, loadProgress, loadStep } from './ui/loading';
import { Intro } from './ui/intro';
import { buildIntroCrowd, buildIntroNashim } from './ui/intro-crowd';
import { buildIntroAvodah, type IntroAvodah } from './ui/intro-avodah';
import { addPauseMenu, setFrozen } from './ui/pause-menu';
import { lang } from './ui/i18n';
import { haptics } from './engine/haptics';
import './ui/theme.css'; // the game's look, over all the other styles
import './ui/phone.css'; // small touch screens, over that

const container = document.getElementById('app')!;
const probe = document.createElement('canvas').getContext('webgl2');
if (!probe) {
  container.textContent = 'This device does not support WebGL2 · המכשיר אינו תומך ב-WebGL2';
  loadFailed(container.textContent);
  throw new Error('WebGL2 unavailable');
}

skipWhatStandsStill();
const stage = new Stage(container, 'high');
const tier = detectTier(stage.renderer);
stage.applyQuality(tier);
const daylight = new Daylight(stage);

let resScale = 1;
const adaptive = new AdaptiveResolution((s) => {
  resScale = s;
  stage.setResolutionScale(s);
});

const player = new PlayerController(stage.camera, stage.renderer.domElement);
player.noPointerLock = headsetBrowser;
const touch = isTouchDevice();
/** A phone or tablet (not a headset, where the people stand close): lighter models and fewer people. */
const phone = touch && !headsetBrowser && (tier === 'low' || tier === 'medium');
const life = new Experience(stage.scene, stage.camera, player);
setPeopleGaze(() => life.eye);

/** Leave the start screen and walk (a scenario was chosen, or back to the one running). */
const play = () => {
  intro?.end();
  hud.showOverlay(false);
  pause.setMode('play');
  life.start();
  player.enabled = true;
  sticks?.show(true);
  // in a headset's browser, choosing a scenario goes straight into VR (the click allows it)
  if (headsetBrowser && xr.supported && !xr.presenting) void xr.enter().catch(() => {});
  if (!touch) player.lockPointer();
};
const hud = new Hud(
  {
    onQuality: (q) => {
      stage.applyQuality(q);
      adaptive.reset();
      stage.setResolutionScale(1);
    },
  },
  tier,
);
const sticks = touch ? addTouchSticks(player) : null;
// The opening: a flight in over the Mikdash with music, then the title, then the scenario cards.
const intro = Intro.wanted() ? new Intro(stage.camera, life.audio, daylight, { touch, showMenu: () => hud.showOverlay(true) }) : null;
if (intro) {
  // The flight is there to be looked at, and drawing fewer pixels hardly makes it faster on a computer (its time goes
  // to the many people and the shadows): it stays sharp, at least one drawn pixel to a pixel of the page.
  if (tier === 'high') adaptive.floor = Math.max(0.85, Math.min(1, 1 / devicePixelRatio));
  hud.showOverlay(false);
  // a click on the loading screen already lets the browser play the music (then no "enter" is needed)
  for (const ev of ['pointerdown', 'click'] as const) document.getElementById('loading')?.addEventListener(ev, () => life.audio.unlock());
}
addSoundButton(life.audio);
addInteractPrompt(life.interactions);
addRescueUi(player);
addShortcuts();
// The silver trumpets use a recording when it loads (synthesized until then).
life.audio
  .loadSample('chatzotzrah', `${import.meta.env.BASE_URL}sounds/chatzotzrah.wav`)
  .then(() => setTrumpetSample(life.audio.buffer('chatzotzrah')))
  .catch(() => {});

/** The start screen (choosing a scenario). Only reached at the start, or by "Exit to the main screen". */
const showMenu = () => {
  pause.setMode('main');
  player.enabled = false;
  hud.showOverlay(true);
  life.audio.setPaused(true); // the menu is quiet
};
// filled in once the scenarios are built
let leaveScenario: () => void = showMenu;
/** A scenario's end screen shows (src/scenario/end-screen.ts): no walking, no Esc, the mouse free. */
let ended = false;
let voiceCtl: { enabled: boolean; canSpeak: () => boolean; setPaused: (p: boolean) => void } | undefined;
/** The reading aloud (its own audio, not the engine's) and the speech bubbles wait behind the pause menu and in a hidden tab. */
const holdTalk = () => {
  const on = pause.mode() === 'pause' || (document.hidden && !xr.presenting);
  setFrozen(on);
  haptics.setPaused(on);
  voiceCtl?.setPaused(on);
};
/** The pause menu (Esc, or ⏸ on phones): the game stands still behind it. */
const pause = addPauseMenu({
  freeze: (on) => {
    holdTalk();
    player.enabled = !on;
    life.audio.setPaused(on || document.hidden);
    sticks?.show(!on);
  },
  onResume: () => {
    if (!touch && !cursor?.isFree()) player.lockPointer();
  },
  onExit: () => leaveScenario(),
  voice: {
    get enabled() {
      return voiceCtl?.enabled ?? false;
    },
    set enabled(v: boolean) {
      if (voiceCtl) voiceCtl.enabled = v;
    },
    canSpeak: () => !!voiceCtl?.canSpeak(),
  },
});
// VR (a Meta Quest's browser, or a PC headset): the 🥽 button shows only where the browser can.
const xr = new XRMode(stage, player, life, () => stage.tier);
addVrButtons(xr, {
  // from the pause menu, VR goes straight back to playing
  beforeEnter: () => pause.resume(),
});
const cursor = touch
  ? null
  : setupFreeCursor({
      canvas: stage.renderer.domElement,
      playing: () => pause.mode() !== 'main' && !ended,
      lock: () => player.lockPointer(),
      pause: () => pause.open(),
    });
// Switching to another window also lets the mouse go: that only stops the looking around
// ("click to look around" shows), it never opens a menu. Esc (the browser keeps it while the
// mouse is captured, and only lets the mouse go) opens the pause menu.
let lastBlur = -1e9;
addEventListener('blur', () => (lastBlur = performance.now()));
document.addEventListener('pointerlockchange', () => {
  if (xr.presenting) return; // in VR the mouse isn't used
  if (touch || cursor?.isFree() || cursor?.ownExit() || document.pointerLockElement === stage.renderer.domElement) return;
  if (pause.mode() !== 'play' || ended) return;
  if (document.hasFocus() && performance.now() - lastBlur > 400) pause.open();
});
// no sound from a hidden tab either
document.addEventListener('visibilitychange', () => {
  holdTalk();
  if (document.hidden && !xr.presenting) life.audio.setPaused(true);
  else if (pause.mode() === 'play' || intro?.active) life.audio.setPaused(false);
});

/** The game does without a few missing files (it has simple stand-ins), but not without more than this. */
const MISSING_OK = 3;
// Build the world on the next frame so the title screen paints first.
const build = async () => {
  // The loading screen shows each step; the heavy building steps wait a frame so the bar can move.
  loadProgress('textures', 0);
  const arrived = (step: 'textures' | 'models') => (missing: number) => {
    loadProgress(step, 1);
    return missing;
  };
  const [photosMissing, modelsMissing] = await Promise.all([
    loadPhotos((done, total) => loadProgress('textures', done / total)).then(arrived('textures')),
    // (not in a headset: there the people stand close, and its picture is as sharp as a computer's)
    loadModels(phone, (f) => loadProgress('models', f)).then(arrived('models')),
    intro?.load(),
    life.audio.prepare(), // while the downloads run, not on the click that enters
    prepareTextures(),
  ]);
  if (photosMissing + modelsMissing > MISSING_OK) return loadBroke(true);
  await loadStep('temple');
  const site = buildSite({ low: stage.tier === 'low' });
  const temple = buildTemple();
  Object.assign(window, { temple });
  loadProgress('temple', 1);
  await loadStep('vessels');
  const vessels = buildVessels(temple.layout);
  Object.assign(window, { vessels });
  const lishkot = buildLishkot(temple.layout);
  // inside the Heichal: gold-lined walls, and dim light so the Menorah lights the room
  const heichalIn = buildHeichalInterior(temple.layout);
  for (const id of ['menorah', 'shulchan', 'mizbeach-hazahav', 'parochet', 'even-hashetiya']) {
    if (vessels.items[id]) makeIndoor(vessels.items[id]);
  }
  const kafTable = vessels.group.getObjectByName('kaf-table');
  if (kafTable) makeIndoor(kafTable);
  // only the two biggest get a pin on the map, to keep it readable
  Object.assign(temple.points, { 'lishkat-hagazit': lishkot.points['lishkat-hagazit'], 'beit-hamoked': lishkot.points['beit-hamoked'], 'kevesh-katan': vessels.points['kevesh-katan'], 'beit-hanitzotz': lishkot.points['beit-hanitzotz'] });
  stage.scene.add(site.group, temple.group, vessels.group, lishkot.group, heichalIn.group);
  // the inside of the Ulam: sunlight only through its opening, and dim (before merging, which keeps materials)
  shadeUlam([temple.group, vessels.group], temple.layout, stage.sunDirection);
  // Join plain static architecture into a few meshes per area (fewer draw calls). ?nomerge to compare.
  if (!new URLSearchParams(location.search).has('nomerge')) {
    const groups = [site.group, temple.group, vessels.group, lishkot.group, heichalIn.group];
    const n = groups.map((g) => mergeStatic(g)).reduce((a, r) => ({ before: a.before + r.before, after: a.after + r.after }), { before: 0, after: 0 });
    console.info(`mergeStatic: ${n.before} meshes -> ${n.after}`);
  }
  for (const g of [temple.group, lishkot.group]) blockHearthLight(g);
  let sandboxSpawn: { x: number; z: number; yaw: number } | null = null;
  if (new URLSearchParams(location.search).has('sandbox')) {
    const { buildSandbox } = await import('./sandbox/sandbox');
    const sandbox = buildSandbox();
    stage.scene.add(sandbox.group);
    life.attachWorld(sandbox.group);
    sandboxSpawn = sandbox.spawn;
  }
  for (const g of [site.group, temple.group, vessels.group, lishkot.group]) life.attachWorld(g);
  if (!life.music) {
    // Until the model has a Duchan: the Levi'im stood between Ezrat Yisrael and Ezrat Kohanim (Middot 2:6).
    const L = temple.layout;
    const duchan = new Object3D();
    duchan.name = 'anchor:duchan';
    duchan.position.set(L.xYisrael, temple.ground(L.xYisrael, L.C) + 1.5, L.C);
    stage.scene.add(duchan);
    life.addMusic(duchan);
  }
  if (life.music) addShirPanel(life.music, pause);
  player.physics.setBounds([[-250, -250, 250, 250]]);
  player.colliders = [...site.colliders, ...temple.colliders, ...vessels.builder.colliders, ...lishkot.builder.colliders];
  player.ground = (x, z) => {
    const v = vessels.builder.ground(x, z);
    if (!Number.isNaN(v)) return v;
    const k = lishkot.builder.ground(x, z);
    if (!Number.isNaN(k)) return k;
    const h = temple.ground(x, z);
    return Number.isNaN(h) ? site.ground(x, z) : h;
  };
  loadProgress('vessels', 1);
  await loadStep('people');
  // People: the Levi'im on the Duchan, the crowds in the courts, Kohanim in the Beit HaMoked
  // (?nopeople to leave the Mikdash empty)
  const crowds = new URLSearchParams(location.search).has('nopeople') ? null : buildCrowds(temple.layout, (x, z) => player.ground(x, z), { low: stage.tier === 'low', few: phone, solid: [...temple.colliders, ...vessels.builder.colliders, ...lishkot.builder.colliders], onDuchan: (boxes) => player.physics.setGroup('leviim', boxes.filter((b) => !b.containsPoint(player.position.clone().setY(b.min.y + 1)))) });
  if (crowds) {
    stage.scene.add(crowds.group);
    // at every pause in the Shir shel Yom the trumpets blow and all the people bow (Tamid 7:3)
    life.music?.on((e) => {
      if (e.type === 'raise') trumpetersBlow(e.seconds);
      if (e.type === 'strike') peopleKit.strikeCymbals();
      // the strings rest while the trumpets blow, and go on with the song
      if (e.type === 'raise') peopleKit.pluckStrings(false);
      if (e.type === 'section' || e.type === 'verse') peopleKit.pluckStrings(true);
      if (e.type === 'bow') crowds.bowFor(6);
      if (e.type === 'start') crowds.play(true, life.music?.pipesHeard);
      // (those who are bowing get up in their own time: the song ends while they go down)
      if (e.type === 'stop') {
        crowds.play(false);
        trumpetersBlow(0);
      }
    });
    // the trumpet mini-game: at each blast the people bow
    window.addEventListener('mikdash:bow', () => crowds.bowFor(6));
  }
  // the two Kohanim who blow the trumpets when the player doesn't, by Ben Arza
  const trumpeters = crowds ? new Trumpeters(temple.layout, (x, z) => player.ground(x, z), crowds.benArza) : null;
  if (trumpeters) {
    stage.scene.add(trumpeters.group);
    setTrumpeters(trumpeters);
  }
  // people at work in the lishkot (see world/workers.ts)
  // and in the open Azara (world/azaraWork.ts)
  const azaraWork = crowds ? buildAzaraWork(temple.layout, (x, z) => player.ground(x, z), phone || stage.tier === 'low') : null;
  if (azaraWork) {
    stage.scene.add(azaraWork.group);
    player.colliders = [...site.colliders, ...temple.colliders, ...vessels.builder.colliders, ...lishkot.builder.colliders, ...crowds!.colliders, ...trumpeters!.colliders, ...azaraWork.colliders];
  }
  const workers = azaraWork ? buildWorkers([lishkot.group, temple.group, azaraWork.group], (x, z) => player.ground(x, z), temple.layout, phone) : null;
  if (workers) stage.scene.add(workers.group);
  const murmurs = crowds ? new Murmurs(life.audio, life.ambience.people, crowds, stage.tier === 'low') : null;
  const passing = crowds ? new PassingWords(life.audio, crowds, (who) => murmurs?.voiceOf(who)) : null;
  const doveVoices = new DoveVoices(life.audio, life.ambience.people, stage.scene);
  Object.assign(window, { crowds, trumpeters, peopleKit, passing, murmurs, doveVoices });
  // Things to do: tools, activities, the way into the Kodesh HaKodashim.
  const guide = setupActivities(life, { ground: (x, z) => player.ground(x, z) });
  setupParochetPassage(life, player, guide, temple.layout);
  const say = addGuideUi(guide, (whole) => life.audio.play(whole ? 'complete' : 'step', whole ? 0.5 : 0.35));
  addHeldBadge(life.tools);
  // Phase 2: the scenarios, chosen on the start screen and played straight through
  const tamid = setupScenarios(life, player, stage.camera, { layout: temple.layout, points: temple.points, ground: (x, z) => player.ground(x, z), guide }, {
    say,
    menuEl: hud.menu,
    onPlay: play,
    onMenu: () => {
      if (!touch && document.pointerLockElement) document.exitPointerLock();
      showMenu();
    },
    sun: (at) => daylight.set(at[0], at[1]),
    ended: (on) => {
      ended = on;
      player.enabled = !on;
      sticks?.show(!on);
      if (on && !touch && document.pointerLockElement) document.exitPointerLock();
    },
  });
  leaveScenario = tamid.leave;
  voiceCtl = { get enabled() { return tamid.voice.enabled; }, set enabled(v) { tamid.voice.enabled = v; }, canSpeak: () => tamid.voice.canSpeak(lang()), setPaused: (p) => tamid.voice.setPaused(p) };
  holdTalk();
  Object.assign(window, { guide, tamid, __Box3: Box3 });
  // The player's own body, in what he wears now: a Kohen in the white garments, the Kohen Gadol in gold, white
  // or his own clothes, or a Yisrael in his.
  const body = new PlayerBody();
  const beforeWalls = new BeforeWalls(player.physics);
  const facing = new Vector3();
  stage.scene.add(body.root);
  const bodyShown = () => {
    const r = tamid.runner.state;
    const id = r && !r.finished ? r.role.id : 'kohen';
    body.dress(id === 'yisrael' || id === 'levi' ? 'yisrael' : id === 'kohenGadol' ? r!.garb : r?.step.plain ? 'plain' : 'kohen');
    // (in VR the controllers show the hands, unless these have something to do)
    return !xr.presenting || body.busy;
  };
  const explorer = new Explorer(stage.camera, player, temple.layout, { ...vessels.items, ...lishkot.items, ...temple.gates, ...site.gates }, temple.points, stage.renderer.domElement, touch);
  explorer.blocked = () => !!life.interactions.current || !!tamid.runner.state?.contest || (tamid.runner.active && !!tamid.runner.state?.step.id.startsWith('av-')); // e.g. the trumpets on their stand by the Mizbeach; and the room of Beit Avtinas, while you work in it
  explorer.occluders = life.interactions.occluders; // no cards through walls
  Object.assign(window, { explorer });
  const start = temple.points[new URLSearchParams(location.search).get('at') ?? ''] ?? sandboxSpawn ?? site.spawn;
  player.home = start;
  player.setPose(start.x, start.z, start.yaw);
  stage.applyQuality(stage.tier); // apply anisotropy to new textures
  loadProgress('people', 1);
  await loadStep('ready');
  let many: ReturnType<typeof buildIntroCrowd> | null = null;
  let manyUp = 0;
  /** How long all the people of the opening stay down (s): till the camera has passed over them. */
  const BOW = 8;
  let nashim: ReturnType<typeof buildIntroNashim> | null = null;
  let avodah: IntroAvodah | null = null;
  // where the crowd of Ezrat Nashim stands: in the flight they are drawn only while that is in view
  const { ENW, ENE, ZN, ZS } = temple.layout;
  const nashimBox = new Box3(new Vector3(ENW, LEVELS.ezratNashim, ZN), new Vector3(ENE, LEVELS.ezratNashim + 5, ZS));
  const view = new Frustum();
  const viewMatrix = new Matrix4();
  if (intro) {
    // For the opening: the Mizbeach's smoke as a tall, thick pillar, rising straight (Avot 5:5),
    // already full when the flight begins; and at the trumpets all the people in the Azara bow (Tamid 7:3).
    const fire = stage.scene.getObjectByName('anchor:mizbeach-fire');
    const pillar = fire ? life.addSmoke(fire, 5, 5, 170) : null;
    for (let i = 0; i < 80 && pillar; i++) pillar.update(0.2);
    // and Ezrat Yisrael full of people, as on a festival (the game itself shows a weekday)
    many = crowds ? buildIntroCrowd(temple.layout) : null;
    if (many) stage.scene.add(many.group);
    if (crowds) {
      // many in Ezrat Nashim as well (a slow device keeps its weekday few), and the Levi'im at the song on the Duchan
      if (stage.tier !== 'low') {
        stage.scene.add((nashim = buildIntroNashim(temple.layout, crowds.nashim.places)).group);
        crowds.stroll(false);
      }
      crowds.gather(true, true);
      crowds.play(true, true);
      // the full rows stand in their places too
      crowds.maamad.group.visible = false;
      // and the Kohanim at the avodah, the Kohen Gadol offering at the top of the kevesh
      if (fire) avodah = buildIntroAvodah(life, temple.layout, (x, z) => player.ground(x, z), fire.getWorldPosition(new Vector3()), stage.tier === 'low');
    }
    intro.onEnd = () => {
      adaptive.floor = LOWEST;
      peopleKit.swapOnlyReady(false);
      if (pillar) pillar.visible = false;
      many?.group.removeFromParent();
      avodah?.end();
      avodah = null;
      nashim?.group.removeFromParent();
      crowds?.stroll(true);
      crowds?.play(false);
      if (crowds) crowds.maamad.group.visible = !crowds.full;
    };
    intro.onTrumpets = (seconds) => {
      trumpetersBlow(seconds);
      // the strings rest while the trumpets blow
      peopleKit.pluckStrings(false);
      window.setTimeout(() => intro.active && peopleKit.pluckStrings(true), (seconds + 1) * 1000);
    };
    intro.onBow = () => {
      crowds?.bowFor(BOW);
      many?.setPose('bow');
      if (many) manyUp = peopleKit.motionClock.time.value + BOW; // they get up with everyone else
    };
  }
  // Everything is in the scene: prepare the picture now, behind the loading screen, so nothing
  // stops after the click that enters.
  stage.dropSmallShadows();
  const hand = sampleHand();
  if (hand) stage.scene.add(hand);
  if (intro) {
    // those the flight comes near have their full model on already
    for (const p of people) if (/^(trumpeters|intro-avodah)$/.test(p.root.parent?.name ?? '')) p.readyFull();
    peopleKit.swapOnlyReady(true);
  }
  const soon = intro ? stage.scene.children.filter((o) => /^(people|trumpeters|workers|intro-avodah)/.test(o.name)) : [];
  await stage.warmUp((f) => loadProgress('ready', f), soon).catch((e) => console.warn('warm-up', e));
  hand?.removeFromParent();
  // the gold in the Heichal mirrors the hall itself: its walls, the light in the gate and the lamps
  const gateOfHeichal = life.doors.filter((d) => d.pair === 'heichal');
  const lampsOf = life.flames.byParent;
  const parochet = vessels.items.parochet;
  const roomLight = new RoomReflections(stage, temple.layout, [temple.group, heichalIn.group, life.flames, ...(parochet ? [parochet] : []), ...stage.scene.children.filter((o) => o.name === 'sky')], {
    sun: () => [daylight.elevation, daylight.azimuth],
    state: () => {
      let s = gateOfHeichal.map((d) => d.openness.toFixed(2)).join();
      for (const lamps of lampsOf.values()) s += `/${lamps.filter((f) => f.lit).length}`;
      return s;
    },
  });
  roomLight.prepare();
  hud.setReady();
  // The opening plays with music: browsers allow sound only after a tap, so unless one came
  // already, the loading screen ends with an "enter" button and the flight starts on that tap.
  if (intro && life.audio.ctx.state !== 'running') await loadGate(() => life.audio.unlock());
  loadDone();
  intro?.begin();

  const eyes = new Eyes(stage, temple.layout);
  // the morning's light in the air of the Heichal
  const shafts = new LightShafts(stage, temple.layout, () => gateOfHeichal.every((d) => d.isOpen));
  stage.scene.add(shafts);
  void stage.compile(); // so going in doesn't wait for its shader
  Object.assign(window, { shafts, roomLight });
  const trumpetStand = stage.scene.getObjectByName('anchor:tool-chatzotzrah');
  const timer = new Timer();
  let frames = 0;
  let acc = 0;
  let fpsNow = 0;
  const pace = new SteadyPace();
  stage.renderer.setAnimationLoop((now) => {
    if (intro?.active && !xr.presenting && !pace.due(now)) return; // the flight at an even pace
    timer.update(xr.presenting ? undefined : now); // the screen's own time: the steps are then as even as its pictures
    // (the screen's time of the first frame can lie before the timer's start: never backwards)
    const dt = Math.max(0, timer.getDelta());
    if (pause.mode() === 'pause') {
      // the game stands still behind the pause menu
      stage.render();
      return;
    }
    if (intro?.active) intro.update(dt); // the opening flies the camera
    else if (cinema.active) {
      cinema.update(dt, stage.camera); // a short scene shot from outside
      if (xr.presenting) xr.followShot(); // in VR: standing at the shot's place, no flying camera
    } else if (xr.presenting) xr.step(dt); // in VR the headset looks and the controllers walk
    else player.update(dt);
    life.update(dt);
    trumpeters?.update(dt, stage.camera);
    peopleKit.seePeopleFrom(xr.presenting ? null : stage.camera);
    updatePeople(dt);
    const near = songNear(tamid.playing, tamid.runner.state?.step.id);
    if (near !== null) crowds?.gather(near, tamid.playing === 'pesach');
    // (in the opening it is the camera that is among them)
    const among = intro?.active ? stage.camera.position : player.position;
    crowds?.update(dt, among);
    if (many && manyUp > 0 && peopleKit.motionClock.time.value >= manyUp) {
      manyUp = 0;
      many.setPose(null);
    }
    workers?.update(dt, among);
    if (intro?.active) {
      avodah?.update(intro.time, among);
      if (nashim) {
        const cam = stage.camera;
        cam.updateMatrixWorld();
        view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
        nashim.group.visible = view.intersectsBox(nashimBox);
        if (nashim.group.visible) nashim.update(peopleKit.motionClock.time.value);
      }
    }
    updateModelAnimations(dt);
    afterPeopleAnimation(dt);
    daylight.update(dt);
    eyes.update(dt, life.eye);
    shafts.update(dt, life.eye);
    waterTime.value += dt;
    stage.drift(waterTime.value);
    tamid.update(dt);
    // the pair on the stand is the one the two Kohanim blow: in the day's story it lies there only when it is yours to take
    if (trumpetStand) trumpetStand.visible = !tamid.runner.state || !!tamid.runner.state.step.tools?.includes('chatzotzrah');
    body.root.visible = bodyShown() && !intro?.active && (!cinema.active || cinema.own);
    if (body.root.visible) body.update(dt, player.position, stage.camera, player.stoop, player.over);
    beforeWalls.update(life.eye, stage.camera.getWorldDirection(facing), !xr.presenting && life.tools.hands.children.length > 0, [life.tools.hands, body.root]);
    passing?.update(dt, life.eye, {
      moment: momentOf(tamid.playing, tamid.runner.state?.step.id),
      hush: !!intro?.active || cinema.active || ended || life.reading || !!life.music?.isPlaying || tamid.runner.talk.open,
      sun: daylight.elevation,
    });
    murmurs?.update(dt, life.eye, {
      sun: daylight.elevation,
      weekday: !tamid.playing || tamid.playing === 'weekday',
      noTalk: isSilent(tamid.runner.state?.step.id),
      passing: passing?.now ?? null,
    });
    doveVoices.update(dt, life.eye);
    if (!intro?.active && !cinema.active && !xr.presenting) explorer.update();
    if (xr.presenting) xr.update(fpsNow);
    stage.followSun(intro?.active ? intro.focus : player.position);
    if (!intro?.active) roomLight.update(dt, life.eye);
    stage.render();
    if (!xr.presenting) {
      adaptive.tooSlow = intro?.active && pace.slowed ? 1 / 27 : TOO_SLOW; // 30 a second is then what it should be
      adaptive.update(dt); // the headset keeps its own resolution
    }
    frames++;
    acc += dt;
    if (acc > 0.5) {
      fpsNow = frames / acc;
      hud.fps(fpsNow, resScale);
      frames = 0;
      acc = 0;
    }
  });
};
requestAnimationFrame(() => {
  build().catch((e) => {
    console.error(e);
    loadBroke(false);
  });
});

// Handy for debugging in the browser console.
Object.assign(window, { stage, player, life, daylight, pause, intro, xr });
export {};
