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
| `anchor:mizbeach-fire` | fire, embers, the smoke pillar that rose straight up (Avot 5:5), flickering light, crackling sound. No one can walk into a fire: every one made with `addFire` blocks walking |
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
edge (`pin` moves the hinge off the edge, for a leaf that folds back 180° onto
the wall); leaves with the same `pair` open together; the player opens and closes
it by looking at it and pressing E. Big gates get the heavy gate sound (the
Great Gate was heard as far as Yericho, Tamid 3:8).

Everything is also callable directly: `life.addFire(obj, opts)`,
`life.addDoor(leaf, opts)`, `life.addCloth(mesh)`, `life.addFlame(anchor)`,
`life.addSmoke(...)`, `life.addMusic(anchor)`.

## Sound

All sounds are generated in code for now (no downloads), and each can be
replaced by a recording with `life.audio.loadSample(name, url)` (`fire`,
`gate`, `door`, `chime`).

- Ambience: songbirds (no wind), a purring turtle-dove where one is really there and you are near it (`src/world/dove-voice.ts`; `public/sounds/dove/`, a real one, freesound.org/s/543501, CC0), and the people (`src/world/murmur.ts`): every voice comes from the mouth of
  one certain person, stronger the nearer you are. Pairs in Ezrat Nashim talk, line and answer; men on their
  own and the Ma'amad say Tehillim. Only the nearest few are heard, never the same words or the same voice from two places at once
  (`public/sounds/murmur/`, made by `scripts/build_murmurs.py`, fetched when needed). They hush
  while a line is read aloud or the Levi'im sing.
- Touch: the VR controllers (or the phone) rumble shortly at what the player's own hands do: a vessel
  taken, parts thrown on the fire, a trumpet blown (`src/engine/haptics.ts`). In a step, `c.chime(v, sound)`
  is also felt; pass `false` last when someone else did it, and use `c.feel(name)` for a touch without a sound
- Birkat Kohanim: fifteen Kohanim say it almost together (`public/sounds/birkat-*.m4a`, made by
  `scripts/build_birkat.py`), heard from three parts of their row; their mouths move with it
  (`src/scenario/birkat.ts`).
- Footsteps: barefoot (no shoes on Har HaBayit, Berachot 9:5), per surface, faster when running.
- Acoustics follow the space: open mount, walled courtyard, or a roofed hall (Ulam, Heichal).
- Levi'im: the Shir shel Yom (see below).
- Sound button in the toolbar.

## Shir shel Yom

`life.music` (`src/engine/audio/music.ts`) sings the day's psalm (Tamid 7:4:
24, 48, 82, 94, 81, 93, 92) from the Duchan, with the instruments of Arachin
2:3–6: the Levi'im's voices, Levite boys an octave up on the second half of
each verse, kinnorot, nevalim, Ben Arza's cymbal, the two Kohanim's trumpets,
and the chalil only on its 12 days (Hebrew calendar via `Intl`).

- Order (Tamid 7:3): tekiah–teruah–tekiah, cymbal, then the song in three
  parts; after each part the trumpets blow and the people bow.
- `src/engine/audio/shir/psalms-data.ts` is generated by
  `scripts/build_psalms.py` from Sefaria's export (public domain: Hebrew with
  te'amim from tanach.us, English JPS 1917). The niqqud gives the sung vowels,
  the te'amim give the stress and the verse halves.
- `shir/compose.ts` makes a fixed tune per weekday (own mode, speed, rhythm);
  `shir/voices.ts` is the formant choir and the chalil.
- `music.day = 0..6` picks a day (restarts if playing), `music.chalil = true|false|null`,
  `music.on(cue => ...)` and `await music.until('bow')` follow the song.
- Real recordings: `src/engine/audio/shir/recordings.json` (easy to edit, times as "m:ss") lists one per day
  (file in `public/shir/`, start time of each verse, and the times between the
  three parts). A day with a recording plays it instead of the composed tune,
  after Ben Arza's cymbal and with no extra trumpets over it; the panel lights whole verses and can switch
  back to the composed tune. `?shirsync=N` plays day N's song at full volume
  anywhere and records a Space press (or tap) at each verse start.
- `?shir=N` starts on day N, `?chalil=1` adds the chalil. `src/ui/shir-ui.ts`
  shows the words with the sung word lit, and the day buttons.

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
