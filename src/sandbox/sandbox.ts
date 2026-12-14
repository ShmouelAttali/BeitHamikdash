import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  Vector3,
} from 'three';

/**
 * A small test yard for the engine systems, opened with ?sandbox. It sits in
 * the empty south-east of Har HaBayit and is built only with the public tags,
 * the same way the real Temple model hooks in:
 *
 *   - 15 curved steps (half an amah each) up to a platform
 *   - a ramp up to a 10-amah altar block with fire and a smoke column
 *   - a gate with two leaves that swing open (press E)
 *   - a roofed hall with seven lamp flames, a swaying curtain, and the Levi'im
 *   - patches of wood, earth and marble to hear different footsteps
 */
export function buildSandbox(): { group: Group; spawn: { x: number; z: number; yaw: number } } {
  const g = new Group();
  g.name = 'sandbox';
  const O = new Vector3(190, 0, 140); // origin of the yard
  g.position.copy(O);

  const stone = new MeshStandardMaterial({ color: 0xd9cdb4, roughness: 0.85 });
  const marble = new MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.25 });
  const wood = new MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.75 });
  const earth = new MeshStandardMaterial({ color: 0x9c7c58, roughness: 1 });
  const bronze = new MeshStandardMaterial({ color: 0xb07a3a, metalness: 0.9, roughness: 0.35 });
  const gold = new MeshStandardMaterial({ color: 0xffc35c, metalness: 1, roughness: 0.22 });

  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat = stone, tag: Record<string, unknown> = { collision: 'solid' }) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    Object.assign(m.userData, tag);
    g.add(m);
    return m;
  };

  // --- 1. Fifteen semicircular steps, rising west, each half an amah (Middot 2:5) ---
  {
    const steps = new Group();
    steps.position.set(-10, 0, -30);
    steps.userData = { collision: 'walkable', surface: 'marble' };
    for (let i = 0; i < 15; i++) {
      const outer = 15 - i * 0.5;
      const h = (i + 1) * 0.5;
      // a half-disc of this step's height; each sits on top of the larger one below
      const geo = new CylinderGeometry(outer, outer, 0.5, 48, 1, false, 0, Math.PI);
      const s = new Mesh(geo, marble);
      s.position.y = h - 0.25;
      s.receiveShadow = s.castShadow = true;
      steps.add(s);
    }
    g.add(steps);
    // platform at the top, behind (west of) the steps
    box(12, 7.5, 30, -16, 0, -30, marble, { collision: 'walkable', surface: 'marble' });
  }

  // --- 2. Ramp up to an altar block with a fire ---
  {
    const height = 10;
    const len = 32;
    const ramp = new Mesh(new BoxGeometry(8, 1, Math.hypot(len, height)), stone);
    ramp.rotation.x = Math.atan2(height, len);
    ramp.position.set(25, height / 2 - 0.45, 10 + len / 2);
    ramp.castShadow = ramp.receiveShadow = true;
    ramp.userData = { collision: 'walkable', surface: 'stone' };
    g.add(ramp);
    box(16, height, 16, 25, 0, 2, stone, { collision: 'walkable', surface: 'stone' });
    // logs and fire
    const logs = new Group();
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 5; i++) {
        const log = new Mesh(new CylinderGeometry(0.22, 0.25, 4, 8), wood);
        log.rotation.z = Math.PI / 2;
        if (layer % 2) log.rotation.y = Math.PI / 2;
        const o = (i - 2) * 0.6;
        log.position.set(layer % 2 ? o : 0, 0.25 + layer * 0.45, layer % 2 ? 0 : o);
        log.castShadow = true;
        logs.add(log);
      }
    }
    logs.position.set(25, height, 0);
    logs.userData.collision = 'solid';
    g.add(logs);
    const fire = new Object3D();
    fire.position.set(25, height + 1.4, 0);
    fire.userData.fx = { type: 'fire', width: 3, depth: 3, height: 3.5, smoke: 70 };
    g.add(fire);
  }

  // --- 3. A gate with two bronze leaves ---
  {
    const z = 30;
    box(14, 20, 3, -22, 0, z);
    box(14, 20, 3, 2, 0, z);
    box(10, 4, 3, -10, 16, z); // lintel
    for (const side of [-1, 1] as const) {
      const leaf = box(5, 15.8, 0.5, -10 + side * 2.5, 0.1, z, bronze, {
        collision: 'solid',
        surface: 'metal',
        fx: { type: 'door', hinge: side < 0 ? 'left' : 'right', angle: -100, pair: 'sandbox-gate', gate: true },
      });
      leaf.name = `sandbox-gate-${side < 0 ? 'w' : 'e'}`;
    }
  }

  // --- 4. A roofed hall: lamps, curtain, Levi'im ---
  {
    const hx = -30;
    const hz = 0;
    box(1, 14, 24, hx - 12, 0, hz); // west wall
    box(24, 14, 1, hx, 0, hz - 12); // north wall
    box(24, 14, 1, hx, 0, hz + 12); // south wall
    box(26, 1, 26, hx, 14, hz, stone, { collision: 'none' }); // roof
    // east side open, with a curtain hung across half of it
    const curtain = new Mesh(new PlaneGeometry(10, 12, 40, 48), new MeshStandardMaterial({ color: 0x3a4fa0, roughness: 0.9, side: DoubleSide }));
    curtain.rotation.y = Math.PI / 2;
    curtain.position.set(hx + 11.5, 7, hz + 5);
    curtain.userData.fx = { type: 'cloth', amplitude: 0.15 };
    g.add(curtain);
    // a lamp stand with seven flames
    const stand = new Group();
    stand.position.set(hx - 6, 0, hz);
    const shaft = new Mesh(new CylinderGeometry(0.15, 0.4, 5, 16), gold);
    shaft.position.y = 2.5;
    const bar = new Mesh(new BoxGeometry(0.2, 0.15, 2.6), gold);
    bar.position.y = 5;
    stand.add(shaft, bar);
    for (let i = -3; i <= 3; i++) {
      const lamp = new Object3D();
      lamp.position.set(0, 5.18, i * 0.4);
      lamp.userData.fx = { type: 'flame' };
      stand.add(lamp);
    }
    stand.name = 'item:menorah';
    stand.userData.collision = 'solid';
    g.add(stand);
    // where the Levi'im stand
    const duchan = box(8, 1.5, 4, hx + 4, 0, hz - 8, wood, { collision: 'walkable', surface: 'wood' });
    const spot = new Object3D();
    spot.position.set(0, 1.6, 0);
    spot.userData.fx = { type: 'music' };
    duchan.add(spot);
  }

  // --- 5. Footstep patches ---
  box(10, 0.4, 10, 10, 0, 5, wood, { collision: 'walkable', surface: 'wood' });
  box(10, 0.1, 10, 22, 0, -24, earth, { collision: 'walkable', surface: 'dirt' });
  const ring = new Mesh(new RingGeometry(0, 4, 32).rotateX(-Math.PI / 2), marble);
  ring.position.set(0, 0.02, 15);
  ring.userData = { collision: 'walkable', surface: 'marble' };
  g.add(ring);

  return { group: g, spawn: { x: O.x + 25, z: O.z + 55, yaw: 0 } };
}
