# Engine hooks: movement, effects, sound, interaction

The world builders (`src/world`) only place and tag objects. `Experience`
(`src/engine/experience.ts`) finds the tags and brings them to life. Call
`life.attachWorld(group)` once per world group after adding it to the scene.

## Walking (physics)

The player is a capsule that slides along walls, climbs steps up to 1.2 amot,
walks up ramps, and (the ledge guard) won't walk off an edge higher than
1.3 amot. It's limited to the Har HaBayit square.

Three ways to give the world collision, and they can be mixed:

| How | Use for |
| --- | --- |
| `player.colliders = Box3[]` and `player.ground = (x, z) => height` | what the world code does today: plain boxes and a floor-height function |
| `userData.collision = 'solid'` on a mesh or group | walls, pillars, vessels (uses the bounding box, follows rotation) |
| `userData.collision = 'mesh'` | curved or hollow shapes (exact triangles) |
| `userData.collision = 'walkable'` | floors, steps, ramps, the top of the Mizbeach; you can stand on it and its sides block |
| `userData.surface = 'stone' \| 'marble' \| 'wood' \| 'dirt' \| 'metal'` | which footstep sound plays there |
| `userData.dynamic = true` | colliders that move (set automatically on doors) |

Helpers: `tagSolid`, `tagWalkable`, `tagNone`, `tagSurface` in `src/engine/physics/tags.ts`.
Tags are inherited from parent groups. Untagged meshes don't collide.

## Effects

Found automatically by name:

| Name | Effect |
| --- | --- |
| `anchor:mizbeach-fire` | fire, embers, the smoke pillar that rose straight up (Avot 5:5), flickering light, crackling sound |
| `anchor:menorah-flame-0..6` | a lamp flame each; flames that share a parent share one flickering light |
| `anchor:ketoret-smoke` | a thin wisp of incense smoke |
| `anchor:duchan` | where the Levi'im's music comes from |
| `item:parochet` | its `PlaneGeometry` meshes sway gently |
| `item:menorah` | look at it and press E to light or put out the lamps (its own point lights are replaced by the flames' light) |

Or by `userData.fx` on any object:

```ts
obj.userData.fx = { type: 'fire', width: 4, depth: 3, height: 4, smoke: 80 };
obj.userData.fx = { type: 'smoke', width: 1, depth: 1, height: 40, thin: false };
obj.userData.fx = { type: 'flame', size: 0.22 };
mesh.userData.fx = { type: 'cloth', amplitude: 0.12, folds: 0.08 };
leaf.userData.fx = { type: 'door', hinge: 'left', angle: 90, pair: 'nikanor', gate: true };
obj.userData.fx = { type: 'music' };
```

A door leaf must be its own mesh (or group). It swings on its left or right
edge; leaves with the same `pair` open together; the player opens and closes
it by looking at it and pressing E. Big gates get the heavy gate sound (the
Great Gate was heard as far as Yericho, Tamid 3:8).

Everything is also callable directly: `life.addFire(obj, opts)`,
`life.addDoor(leaf, opts)`, `life.addCloth(mesh)`, `life.addFlame(anchor)`,
`life.addSmoke(...)`, `life.addMusic(anchor)`.

## Sound

All sounds are generated in code for now (no downloads), and each can be
replaced by a recording with `life.audio.loadSample(name, url)` (`fire`,
`gate`, `door`, `chime`).

- Ambience: wind, songbirds, doves, a distant crowd (`life.ambience.setCrowd(0..1)` for the Regalim).
- Footsteps: barefoot (no shoes on Har HaBayit, Berachot 9:5), per surface, faster when running.
- Acoustics follow the space: open mount, walled courtyard, or a roofed hall (Ulam, Heichal).
- Levi'im: kinnor and nevel placeholder melody; at the end of each section the
  cymbal and two silver trumpets blow tekiah–teruah–tekiah (Tamid 7:3).
- Sound button in the toolbar, and M to mute.

## Interaction

```ts
life.interactions.register({
  object: mesh,
  label: { he: 'שולחן לחם הפנים', en: 'Table of the Showbread' },
  range: 8,
  use: () => showCard('shulchan'),
});
```

The label shows at the bottom of the screen ("E" on a computer, a tap button on
touch screens). Things behind walls can't be used.

## Test yard

Open the app with `?sandbox` for a small test yard in the south-east of the
mount: 15 curved steps, a ramp to a fire, a gate, a hall with lamps, a curtain
and the Levi'im, and wood, earth and marble floors.
