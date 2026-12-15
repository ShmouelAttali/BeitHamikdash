# Scenarios: the morning Tamid

Code: `src/scenario` (its own module; it only reads from `src/world` and `src/engine`).

- `roles.ts`: Kohen, Kohen Gadol, Levi, Yisrael, and the Shir shel Yom for each weekday (Tamid 7:4).
- `runner.ts`: runs a list of steps. Each step is a small async script (`go` somewhere, `press` E on something, `carry` a thing). A Kohen or Kohen Gadol runs `serve`; a Levi or Yisrael runs `levi` / `yisrael` if the step has one, and otherwise watches while `result` makes the change happen in front of them. It also keeps each role where it may stand: a Levi or Yisrael can't go into Ezrat Kohanim, and nobody goes into the Kodesh HaKodashim (that is Yom Kippur only).
- `tamid.ts`: the 16 steps, from Mishnah Tamid and the Rambam, with sources on every step.
- `ui.ts`: the toolbar button, the "who are you today?" picker, and the step card with an arrow, "Take me there" (T) and "Skip" / "Next" (N).

Anchors it uses from the world model (placeholders if missing): `anchor:payis-circle`, `anchor:lamb-room`, `anchor:deshen-spot`, `anchor:taba'ot`, `anchor:ulam-steps-top`, `anchor:duchan`, `item:tapuach`, `item:magrefah`, and door leaves with `fx.pair = 'heichal'`.

Testing: open `?tamid=kohen` (or `kohenGadol`, `levi`, `yisrael`), and add `&step=N` to start at step N. In the console, `tamid.runner.goThere()` and `life.interactions.use()` walk through a step.
