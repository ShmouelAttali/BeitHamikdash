// Retarget Quaternius's CC0 Universal Animation Library clips onto our Kohen skeleton.
// node scripts/retarget.mjs <ual1.glb> <ual2.glb> <out.json>
// Writes, for each clip, every bone's world turn away from the source's rest pose per frame
// (in place, 15 fps), plus the source's rest bone directions. models.ts peopleClip turns these
// into a clip for each of our people's own skeletons (their rest poses differ a little).
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

globalThis.self = globalThis; // GLTFLoader looks for self
const load = (f) =>
  new Promise((ok, fail) => {
    const l = new GLTFLoader();
    l.setMeshoptDecoder(MeshoptDecoder);
    const b = readFileSync(f);
    l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, fail);
  });

const MAP1 = {
  'DEF-hips': 'Hips', 'DEF-spine.001': 'Spine02', 'DEF-spine.002': 'Spine01', 'DEF-spine.003': 'Spine', 'DEF-neck': 'neck', 'DEF-head': 'Head',
  'DEF-shoulder.L': 'LeftShoulder', 'DEF-upper_arm.L': 'LeftArm', 'DEF-forearm.L': 'LeftForeArm', 'DEF-hand.L': 'LeftHand',
  'DEF-shoulder.R': 'RightShoulder', 'DEF-upper_arm.R': 'RightArm', 'DEF-forearm.R': 'RightForeArm', 'DEF-hand.R': 'RightHand',
  'DEF-thigh.L': 'LeftUpLeg', 'DEF-shin.L': 'LeftLeg', 'DEF-foot.L': 'LeftFoot', 'DEF-toe.L': 'LeftToeBase',
  'DEF-thigh.R': 'RightUpLeg', 'DEF-shin.R': 'RightLeg', 'DEF-foot.R': 'RightFoot', 'DEF-toe.R': 'RightToeBase',
};
const MAP2 = {
  pelvis: 'Hips', spine_01: 'Spine02', spine_02: 'Spine01', spine_03: 'Spine', neck_01: 'neck', Head: 'Head',
  clavicle_l: 'LeftShoulder', upperarm_l: 'LeftArm', lowerarm_l: 'LeftForeArm', hand_l: 'LeftHand',
  clavicle_r: 'RightShoulder', upperarm_r: 'RightArm', lowerarm_r: 'RightForeArm', hand_r: 'RightHand',
  thigh_l: 'LeftUpLeg', calf_l: 'LeftLeg', foot_l: 'LeftFoot', ball_l: 'LeftToeBase',
  thigh_r: 'RightUpLeg', calf_r: 'RightLeg', foot_r: 'RightFoot', ball_r: 'RightToeBase',
};
const WANT = {
  1: ['Idle_Loop', 'Idle_Talking_Loop', 'Idle_Torch_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Walk_Formal_Loop', 'Walk_Loop', 'Fixing_Kneeling', 'Interact', 'PickUp_Table', 'Crouch_Idle_Loop', 'A_TPose'],
  2: ['Idle_FoldArms_Loop', 'Idle_Lantern_Loop', 'Walk_Carry_Loop', 'Yes', 'Consume', 'LayToIdle'],
};

const bones = (root) => {
  const m = {};
  root.traverse((o) => { if (o.isBone) m[o.name] = o; });
  return m;
};

const [ual1, ual2, outFile, target = 'public/models/kohen.glb'] = process.argv.slice(2);
const tgt = await load(target);
const tScene = tgt.scene;
tScene.updateMatrixWorld(true);
const T = bones(tScene);
// the target's rest world rotations
const tRest = {};
for (const n in T) tRest[n] = T[n].getWorldQuaternion(new THREE.Quaternion());
const tHipsY = T.Hips.getWorldPosition(new THREE.Vector3()).y;

const out = { restDirs: {}, clips: [] };
const clean = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [THREE.PropertyBinding.sanitizeNodeName(k), v]));
for (const [file, map, which] of [[ual1, clean(MAP1), 1], [ual2, clean(MAP2), 2]]) {
  const src = await load(file);
  const S = bones(src.scene);
  const mixer = new THREE.AnimationMixer(src.scene);
  // the source's rest: its T/A pose clip if any, else bind
  src.scene.updateMatrixWorld(true);
  const restClip = src.animations.find((a) => a.name === 'A_TPose');
  const sRest = {};
  const sample = (clip, t) => {
    mixer.stopAllAction();
    const a = mixer.clipAction(clip);
    a.reset().play();
    mixer.setTime(t);
    src.scene.updateMatrixWorld(true);
  };
  if (restClip) sample(restClip, 0);
  for (const n in map) sRest[n] = S[n].getWorldQuaternion(new THREE.Quaternion());
  // The rest poses differ (their T-pose, our arms-down A-pose), so per bone turn our rest
  // direction (bone to its child) onto theirs first: then their motion moves our bone the same way.
  const inv = Object.fromEntries(Object.entries(map).map(([a, b]) => [b, a]));
  const CHILD = {
    Hips: 'Spine02', Spine02: 'Spine01', Spine01: 'Spine', Spine: 'neck', neck: 'Head',
    LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand',
    RightShoulder: 'RightArm', RightArm: 'RightForeArm', RightForeArm: 'RightHand',
    LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase',
    RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase',
  };
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  const align = {};
  for (const s of Object.keys(map)) {
    const tn = map[s];
    const c = CHILD[tn];
    if (!c || !inv[c]) { align[tn] = new THREE.Quaternion(); continue; }
    const dT = wp(T[c]).sub(wp(T[tn])).normalize();
    const dS = wp(S[inv[c]]).sub(wp(S[s])).normalize();
    align[tn] = new THREE.Quaternion().setFromUnitVectors(dT, dS);
    (out.restDirs[which] ??= {})[tn] = dS.toArray().map((v) => +v.toFixed(4));
  }
  // a hand or toe follows its parent's correction
  for (const [b, p] of [['LeftHand', 'LeftForeArm'], ['RightHand', 'RightForeArm'], ['Head', 'neck'], ['LeftToeBase', 'LeftFoot'], ['RightToeBase', 'RightFoot']]) align[b] = align[p].clone();
  const sHipsY = S[Object.keys(map)[0]].getWorldPosition(new THREE.Vector3()).y;
  const order = Object.keys(map); // parents come first
  for (const name of WANT[which]) {
    const clip = src.animations.find((a) => a.name === name);
    if (!clip) { console.log('missing', name); continue; }
    const fps = 15;
    const n = Math.max(2, Math.round(clip.duration * fps) + 1);
    const times = [];
    const deltas = Object.fromEntries(order.map((s) => [map[s], []]));
    const hipsY = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * clip.duration;
      times.push(+t.toFixed(4));
      sample(clip, t);
      for (const s of order) {
        const q = S[s].getWorldQuaternion(new THREE.Quaternion()).multiply(sRest[s].clone().invert());
        deltas[map[s]].push(...q.toArray().map((v) => +v.toFixed(3)));
      }
      hipsY.push(S[order[0]].getWorldPosition(new THREE.Vector3()).y / sHipsY);
    }
    out.clips.push({ name, duration: +clip.duration.toFixed(4), times, bones: deltas, hips: hipsY.map((v) => +v.toFixed(4)) });
    console.log(name, clip.duration.toFixed(2), 's', n, 'frames');
  }
}
for (const c of out.clips) c.src = WANT[1].includes(c.name) ? 1 : 2;
writeFileSync(outFile, JSON.stringify(out));
console.log('wrote', outFile);
