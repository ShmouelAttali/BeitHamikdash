# Scenarios: the morning Tamid

Code: `src/scenario` (its own module; it only reads from `src/world` and `src/engine`).

- `roles.ts`: Kohen, Kohen Gadol, Levi, Yisrael, and the Shir shel Yom for each weekday (Tamid 7:4).
- `runner.ts`: runs a list of steps. Each step is a small async script (`go` somewhere, `press` E on something, `carry` a thing). A Kohen or Kohen Gadol runs `serve`; a Levi or Yisrael runs `levi` / `yisrael` if the step has one, and otherwise watches while `result` makes the change happen in front of them. It also keeps each role where it may stand: a Levi or Yisrael can't go into Ezrat Kohanim, and nobody goes into the Kodesh HaKodashim (that is Yom Kippur only).
- `tamid.ts`: the 16 steps, from Mishnah Tamid and the Rambam, with sources on every step.
- `ui.ts`: the toolbar button, the "who are you today?" picker, and the step card with an arrow, "Take me there" (T) and "Skip" / "Next" (N).

Anchors it uses from the world model (placeholders if missing): `anchor:payis-circle`, `anchor:lamb-room`, `anchor:deshen-spot`, `anchor:taba'ot`, `anchor:ulam-steps-top`, `anchor:duchan`, `item:tapuach`, `item:magrefah`, and door leaves with `fx.pair = 'heichal'`.

Testing: open `?tamid=kohen` (or `kohenGadol`, `levi`, `yisrael`), and add `&step=N` to start at step N. In the console, `tamid.runner.goThere()` and `life.interactions.use()` walk through a step.

## Quests

- `quests.ts`: the quest list (`QUESTS`): the morning Tamid (16 steps in 4 groups), the Menorah (`neirot5`, `neirot2`), the Ketoret (`shema`, `ketoret`), the treasure hunt, and planned quests shown as "coming soon" (Bein HaArbayim, korbanot by type, Shabbat with Musaf). A playable leaf's `id` is a step id from `tamid.ts`, so a step is the same step in every quest, and finishing it checks it everywhere (`localStorage['quest-steps']`).
- `quest-ui.ts`: the 📜 button (J) opens the log; P opens the Tamid page, H the treasure hunt. Every step has ▶ to play it alone: the world is reset, earlier steps' `result`s run, and "Take me there" puts the player at the step's start.
- One set of rules: a step lists the tools it uses (`tools: ['kuz']`). In free play, taking the oil jug starts the Menorah quest and taking the machta or kaf starts the Ketoret step (`ctx.joined` tells the script to skip what led up to it). During a quest, a tool that belongs to another step stays on its stand.
- The Menorah is tended with the oil jug in the Tamid too (the activity's counter is `tools.get('kuz').state.tended` / `.limit`).
- `?quest=menorah` opens a quest's page; `?tamid=<role>&step=N` still starts the Tamid.
