import './style.css';
import { Timer } from 'three';
import { Stage } from './engine/stage';
import { PlayerController } from './engine/controls';
import { AdaptiveResolution, detectTier, isTouchDevice } from './engine/quality';
import { Hud } from './ui/hud';
import { Explorer } from './ui/explore';
import { buildSite } from './world/site';
import { buildTemple } from './world/temple';
import { buildVessels } from './world/vessels';

const container = document.getElementById('app')!;
const probe = document.createElement('canvas').getContext('webgl2');
if (!probe) {
  container.textContent = 'This device does not support WebGL2 · המכשיר אינו תומך ב-WebGL2';
  throw new Error('WebGL2 unavailable');
}

const stage = new Stage(container, 'high');
const tier = detectTier(stage.renderer);
stage.applyQuality(tier);

let resScale = 1;
const adaptive = new AdaptiveResolution((s) => {
  resScale = s;
  stage.setResolutionScale(s);
});

const player = new PlayerController(stage.camera, stage.renderer.domElement);
const touch = isTouchDevice();

const hud = new Hud(
  {
    onStart: () => {
      hud.showOverlay(false);
      player.enabled = true;
      if (!touch) player.lockPointer();
    },
    onQuality: (q) => {
      stage.applyQuality(q);
      adaptive.reset();
      stage.setResolutionScale(1);
    },
  },
  tier,
);
player.onJoystick = (a, ox, oy, dx, dy) => hud.joystick(a, ox, oy, dx, dy);

document.addEventListener('pointerlockchange', () => {
  if (!touch && document.pointerLockElement !== stage.renderer.domElement) {
    player.enabled = false;
    hud.showOverlay(true);
  }
});

// Build the world on the next frame so the title screen paints first.
requestAnimationFrame(() => {
  const site = buildSite();
  const temple = buildTemple();
  Object.assign(window, { temple });
  const vessels = buildVessels(temple.layout);
  Object.assign(window, { vessels });
  stage.scene.add(site.group, temple.group, vessels.group);
  player.colliders = [...site.colliders, ...temple.colliders, ...vessels.builder.colliders];
  player.ground = (x, z) => {
    const v = vessels.builder.ground(x, z);
    if (!Number.isNaN(v)) return v;
    const h = temple.ground(x, z);
    return Number.isNaN(h) ? site.ground(x, z) : h;
  };
  const explorer = new Explorer(stage.camera, player, temple.layout, vessels.items, temple.points, stage.renderer.domElement, touch);
  Object.assign(window, { explorer });
  const start = temple.points[new URLSearchParams(location.search).get('at') ?? ''] ?? site.spawn;
  player.setPose(start.x, start.z, start.yaw);
  stage.applyQuality(stage.tier); // apply anisotropy to new textures
  hud.setReady();

  const timer = new Timer();
  let frames = 0;
  let acc = 0;
  stage.renderer.setAnimationLoop(() => {
    timer.update();
    const dt = timer.getDelta();
    player.update(dt);
    explorer.update();
    stage.followSun(player.position);
    stage.render();
    adaptive.update(dt);
    frames++;
    acc += dt;
    if (acc > 0.5) {
      hud.fps(frames / acc, resScale);
      frames = 0;
      acc = 0;
    }
  });
});

// Handy for debugging in the browser console.
Object.assign(window, { stage, player });
export {};
