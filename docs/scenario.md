# Scenarios: the morning Tamid

Code: `src/scenario` (its own module; it only reads from `src/world` and `src/engine`).

- `roles.ts`: Kohen, Kohen Gadol, Levi, Yisrael, and the Shir shel Yom for each weekday (Tamid 7:4).
- `runner.ts`: runs a list of steps. Each step is a small async script (`go` somewhere, `press` E on something, `carry` a thing). A Kohen or Kohen Gadol runs `serve`; a Levi or Yisrael runs `levi` / `yisrael` if the step has one, and otherwise watches while `result` makes the change happen in front of them. It also keeps each role where it may stand: a Levi or Yisrael can't go into Ezrat Kohanim, and nobody goes into the Kodesh HaKodashim (that is Yom Kippur only).
- `tamid.ts`: the 16 steps, from Mishnah Tamid and the Rambam, with sources on every step.
- `ui.ts`: the toolbar button, the "who are you today?" picker, and the step card with an arrow, "Take me there" (T) and "Skip" / "Next" (N).

Anchors it uses from the world model (placeholders if missing): `anchor:payis-circle`, `anchor:lamb-room`, `anchor:deshen-spot`, `anchor:taba'ot`, `anchor:ulam-steps-top`, `anchor:duchan`, `item:tapuach`, `item:magrefah`, and door leaves with `fx.pair = 'heichal'`.

Testing: open `?tamid=kohen` (or `kohenGadol`, `levi`, `yisrael`), and add `&step=N` to start at step N. In the console, `tamid.runner.goThere()` and `life.interactions.use()` walk through a step.

## Quests

- `quests.ts`: the quest list (`QUESTS`): Seder HaShachar (16 steps in 4 groups), Seder Bein HaArbayim, On Shabbat (Musaf, Lechem HaPanim, bazichin, Haazinu), Korbanot (olah, chatat, inner chatat, asham, shelamim, todah, bechor, ma'aser, bird olah and chatat, minchah), Life in the Mikdash, Pesach (coming soon) and the treasure hunt. A playable leaf's `id` is a step id from `tamid.ts` or `more-steps.ts`; finishing it checks it off (`localStorage['quest-steps']`). `prior` names the steps whose results make the world a quest starts in (the afternoon starts after the morning's ash, fire and open gates). `sun` sets the time of day per step.
- `more-steps.ts`: the steps of the other quests, built on the Tamid's places and props. Bein HaArbayim reuses the morning steps under its own ids, in the afternoon order (Yoma 33a).
- `quest-ui.ts`: the 📜 button (J) opens the log; P opens Seder HaShachar, H the treasure hunt. The breadcrumb (📜 All quests › quest) stays at the top. Every step has ▶ to play it alone.
- The Menorah and the Ketoret are done only inside the service: their tools (oil jug, machta, kaf) can't be taken in free play, and during a quest only in the step that uses them (`StepDef.tools`).
- Time of day: `src/engine/daylight.ts` moves the sun smoothly (sky, light, fog, exposure). Seder HaShachar starts in the night and the sun rises during it; Bein HaArbayim is late afternoon; free play is mid-morning.
- `?quest=bein-haarbayim` opens a quest's page; `?tamid=<role>&step=N` still starts Seder HaShachar.
- Life in the Mikdash (`life`): a Kohen of the incoming mishmar. Friday arrival (`lm-arrive`), Shabbat Lechem HaPanim (`lm-lechem`, `lm-bazichin`, `lm-eat`: seven loaves to the incoming, five to the outgoing, Sukkah 56a), the night in Beit HaMoked with a fade to black (`lm-sleep`), Sunday's call to the mikveh (`lm-wake`, which resets the world to before dawn), the 16 morning steps, three korbanot picked at random once a day (`localStorage['life-korbanot']`), and Bein HaArbayim. Its `tree` is a getter, so the day's korbanot show in the log.

## People

The player does every avodah; other people fill the Mikdash around them. All are made from the
one generated Kohen (`public/models/kohen.glb`, and `kohen-lod.glb`, a 1,800-triangle copy made
with `scripts/lod.mjs` for crowds).

- `src/world/people.ts`: `Crowd` bakes the rig into fixed poses (stand, bow, sit, sleep, hand)
  and draws each crowd as one InstancedMesh per pose. Non-Kohanim get the white robe recoloured
  per person and the avnet turned into a plain sash (shader on the model's own texture).
  `Person` is one rigged person who can walk to a spot, turn, raise a hand, and hold a torch.
- `src/world/crowds.ts`: where they stand. Levi'im on the Duchan; the Ma'amad and the people in
  Ezrat Yisrael (rows deep enough to lie down); people in Ezrat Nashim; Kohanim along the walls
  of Ezrat Kohanim; the Beit HaMoked with elders on the ledges and young Kohanim asleep on the
  floor. Nobody stands where the player works. At each `bow` cue of the Shir shel Yom the people
  lie down full length (Rambam, Tefillah 5:13) for a few seconds. `?nopeople` turns them off;
  low quality halves the crowds and drops their shadows.
- `src/scenario/helpers.ts`: Kohanim beside the player: the payis circle with the memuneh, who
  turns round as he counts; a Kohen holding a torch when the lamb is checked (Tamid 3:4); the
  second Kohen at the great gate. The gate step now goes through the northern pishpash into the
  Heichal and opens the gate from inside (Tamid 3:7, Middot 4:2), using `ctx.teleport`.
