# Scenarios

Code: `src/scenario` (its own module; it only reads from `src/world` and `src/engine`).

- `roles.ts`: Kohen, Kohen Gadol, Levi, Yisrael, and the Shir shel Yom for each weekday (Tamid 7:4).
- `runner.ts`: runs a list of steps. Each step is a small async script (`go` somewhere, `press` E on something, `carry` a thing). A Kohen or Kohen Gadol runs `serve`; a Levi or Yisrael runs `levi` / `yisrael` if the step has one, and otherwise watches while `result` makes the change happen in front of them. It also keeps each role where it may stand: a Levi or Yisrael can't go into Ezrat Kohanim, and nobody goes into the Kodesh HaKodashim (that is Yom Kippur only).
- `tamid.ts`: the 16 steps, from Mishnah Tamid and the Rambam, with sources on every step.
- `ui.ts`: the step card with the source line, an arrow, "Take me there" (T) and "Skip" / "Next" (N).

Anchors it uses from the world model (placeholders if missing): `anchor:payis-circle`, `anchor:lamb-room`, `anchor:deshen-spot`, `anchor:taba'ot`, `anchor:ulam-steps-top`, `anchor:duchan`, `item:tapuach`, `item:magrefah`, and door leaves with `fx.pair = 'heichal'`.


- `shechita.ts`: the shechita as it is seen in every scenario: the view goes down beside the animal (it lies on its side), the knife goes forward and back once in your right hand (which lays it on the floor and only then opens, and comes to the bowl) while the left holds the mizrak; the blood fills it, and you carry it in both hands. On erev Pesach a real Kohen kneels by you and receives it (`receiver`): the shechita may be done by a Yisrael, but from the receiving on it is for Kohanim (Zevachim 2:1; Pesachim 5:6). No wound is modelled. The animal stays lying until its blood is thrown, for it is not flayed before that (Rambam, Ma'aseh HaKorbanot 5:18); then `cutUp` (tamid.ts) has two other Kohanim (`Flayers`, flayers.ts) take it, hang it by its hocks on one of the iron hooks (Tamid 4:2; Middot 3:5), flay it and lay its parts on the marble tables. It goes on in the world, with no scene of it: at the Tamid you go on to the lamps meanwhile. ASSUMPTION: that two do it, and how long it takes. A korban that is eaten has its eimurim on one table and its meat on the next. On Yom Kippur the par and the goat lie where they were slaughtered until `yk-eimurim`.
- `throw.ts`: the parts of a korban fly from the end of the kevesh (`spots.keveshHead`), over the gap, onto the great ma'arachah (Rambam, Beit HaBechirah 2:13; Ma'aseh HaKorbanot 6:4). Flour and a kometz are put on from beside the fire (`onFire(…, 'put')`).
- `melikah.ts`: a bird korban is held in the player's hands (`BirdInHands`, with `PosableDove` of world/dove.ts) from the start of its step. Its melikah, haza'ah and mitzui are seen from close by, and the blood stays on the wall (`WallBlood`). A chatat: on the west wall by the south-west corner, over the yesod. An olah: from the sovev at the south-east corner, and from there its head and body, with the feathers, are thrown on the fire (Zevachim 6:4–5).

## Scenarios (they replaced the quest log)

The start screen says "בחרו תרחיש" (choose a scenario). A scenario is one whole stretch of time,
played straight through from its first step to its last; there is no free roam for now.

- `scenarios.ts`: the list (`SCENARIOS`). Each has a role, its steps (step ids from `tamid.ts` or `more-steps.ts`), where it starts (`startAt`), the weekday whose Shir shel Yom is sung (`day`), and the time of day per step (`sun`).
  - `weekday`: a Kohen wakes you in Beit HaMoked (`lm-wake`), Seder HaShachar, the day's korbanot (`lm-korbanot`), Seder Bein HaArbayim, and sleep (`lm-sleep`).
  - `shabbat`: the outgoing mishmar's Shabbat: Seder HaShachar, Musaf, Haazinu, Lechem HaPanim and bazichin, eating, and home (`sh-home`).
  - `yom-kippur` and `pesach`: coming soon (no steps yet, so the menu shows them locked).
- `menu.ts`: the cards on the start screen: Start, Continue where you left off, From the start, and Back to the scenario (Esc) while one runs.
- Saving: where a scenario is, and its steps for this play, go in `localStorage['scenario-save']` after every step. ✖ on the step card leaves the scenario, keeps the save and goes back to the start screen.
- Read-aloud: `quotes.ts` (made by `scripts/build_quotes.py` from Sefaria's export) has a short line from the Torah, Mishnah or Rambam for each step. The step card shows it with its source; `voice.ts` plays its recording from `public/voice`. The Hebrew ones come from `scripts/build_voice_he.py`: another voice for each speaker (old ones for the old people, and a recording of its own for a line that both Elazar and Yehudah say) and a separate one for the source quotes; `scripts/voice-he.json` has the pointing and stress of every line, and [voice-review.md](voice-review.md) lists what was approved by ear. 🔊 reads it again, 🔈/🔇 turns reading on or off (`localStorage['voice']`). A line with no recording is only shown. The music goes quieter while a line is read.
- The Menorah and the Ketoret tools (oil jug, machta, kaf) can be taken only in the step that uses them (`StepDef.tools`).
- Time of day: `src/engine/daylight.ts` moves the sun smoothly. Seder HaShachar starts in the night and the sun rises during it; Bein HaArbayim is late afternoon.
- Testing: `?scenario=weekday` (or `shabbat`) starts one at once; add `&step=N` (1-based) or `&step=<step id>`. In the console, `tamid.runner.goThere()` and `life.interactions.use()` walk through a step, and `tamid.runner.next()` skips it.

## Erev Pesach (scenario 4)

A Yisrael with his chaburah, in `pesach.ts`, by Mishnah Pesachim 5 and the Rambam (Korban Pesach 1); `PESACH` in scenarios.ts lists the 6 steps, `PESACH_SUN` the afternoon sky. It is a weekday: sitting on Har HaBayit until dark is only when the fourteenth is Shabbat (Rambam 1:17).

- `p-bechirah`: on Har HaBayit by the Chulda gates (`pesach-start` point), choose the male yearling among three (a ewe, a big ram); you then carry it in your arms (`LambInArms`, lamb-hold.ts).
- The way in is shown one stretch at a time (the opening in the soreg, Ezrat Nashim, the fifteen steps, between the Levi'im), and others walk ahead of you; the same on the way out.
- `p-tamid`: watch from Ezrat Nashim, and see it in four short shots (`watchTamid`, pesach-tamid.ts); the afternoon Tamid steps' results run (`ba-*`), early on erev Pesach (Pesachim 5:1), and the Pesach only after its ketoret and lamps (Rambam 1:4).
- `p-kat`: in with the first group; `allowAzara(true)` lets a Yisrael into the Azara east of the Mizbeach's west side; Sha'ar Nikanor is shut; tekiah teruah tekiah. Two rows of Kohanim hold mizrakim without bases, one row silver and one gold.
- `p-shechita`: you slaughter; the blood passes hand to hand along the row (`BloodRow`, blood-row.ts), the camera going with the bowl, and is poured once opposite the yesod (Rambam: shefichah); the Levi'im play Hallel. Others slaughter theirs about you, each with a Kohen (`Station`). ASSUMPTION: ten to a row, six others, and where they stand.
- `p-hafshatah`: the hooks on the pillars are taken (other lambs hang there), so you hang it by the hocks (as Tamid 4:2; the cord is an ASSUMPTION) on a pole on your shoulder and a friend's (Pesachim 5:9), flay it (`flayTo` in flayed.ts, a line that goes down the lamb; the hide is a sheepskin draped over the arm), and the eimurim go into a magis; a Kohen salts them and takes them to the Mizbeach.
- `p-yetziah`: the doors open; out with the Pesach in its hide over the shoulder, to the Chulda gate.
- The walking guide (`guide-kohen.ts`) is the head of the chaburah for a Yisrael (not in the first and last steps, where the chaburah stands with you).
- ASSUMPTIONS: where this chaburah slaughters and where the rows stand, which pillars' hooks are taken, the meeting place by the Chulda gates.
- The Tamid's lamb is pulled on a rope (`LambOnRope`, lamb-hold.ts; Tamid 3:5, the rope is an ASSUMPTION); the Pesach is carried.
- The nazir brings three animals (`more` in korbanot-day.ts): one goes with him to each shechita, the others wait with a friend.
- `engine/way.ts` (`findWay`): the way people walk in the day of korbanot, found over the same physics the player has: round the Mizbeach and its yesod, through the gates, into the Lishkat HaNezirim by its own door. It works a few ms each frame.
- `salt.ts`: nothing goes on the fire without salt (Vayikra 2:13), but the wine, the blood and the wood. Three places (Rambam, Issurei Mizbeach 5:11-13): the hides in Lishkat HaMelach, the limbs on the kevesh (`evarim`, and `onFire` in more-steps.ts), and on top of the Mizbeach the kometz, the levonah, the menachot that are burnt and olat ha'of.
- `Beast` (yom-kippur.ts) is shared and walks a lamb too.
- ASSUMPTIONS: where this chaburah slaughters and where the rows stand, which pillars' hooks are taken, the meeting place by the Chulda gates.

## Beit Avtinas makes the ketoret (scenario 5)

One of the Avtinas family makes the ketoret of the whole year, in `avtinas.ts`, by Keritot 6a-b and the Rambam (Klei HaMikdash 2:1-9); the room is `src/world/avtinas.ts` and the spices, each as whole pieces, `src/world/spices.ts`. Along the south wall the spices stand on two levels: above, the bins of the store with plenty of each; below, on the ledge, a bowl for the weighed amount of each. The resins are broken lumps (`shard`) with light in their thin edges and dust on them (`resin`: a shader, not glass); in a bowl no piece sticks out over the rim (`Heap.inBowl`); ground, each lies as a poured cone (`poured`); in the great basin the powders lie in heaps on each other (`unmixed`: a picture and its height), which sink away as they are mixed (`Bed.blend`). `AVTINAS` in scenarios.ts lists the 6 steps:

- `av-megillah`: the elder shows the megillah of the spices (Yoma 38a), on a stand to the right of him who comes in, between the door and the bench of the stones. It is never moved: he turns to it as he comes in, and he who weighs sees it too.
- `av-tziporen`: the tziporen is rubbed with borit karshina and soaked in wine of Kafrisin (Rambam 2:5), then carried to its bin in the store.
- `av-mishkal`: the weighing. He stands south of the balance, facing north. Stones go on the left (west) pan and off it (E), and the pan goes down by what is on it (`leaning`). Then the whole crate of the spice is taken down from the store with two hands and set on the floor beside the balance (`R.scale.floor`), and from there the spice goes scoop by scoop onto the right (east) pan, without walking: looking at the crate and E adds a scoop, looking at the pan and E ends it, once the beam stands level (the elder says when it doesn't yet). Between the scoops his feet are free (`Scooping.walkFree`). Then the crate goes back, its own bowl is set on the stand beside the pan, the pan is tipped, and all that was weighed runs into it. A spice is brought only when the stones are its weight; the elder says when they are too light or too heavy. The first spice is all your work; from the second on the family helps (`crateIn`, `crateOut`, `bowlIn`, `bowlOut`, `heTips`): the youngest brings each crate and takes it back, the brother brings the bowl, tips the pan and carries the bowl off, while you already choose the next stones. The eleven add up to 368 maneh.
- `av-shechikah`: you take the tzori and then the kinamon from their weighed bowls and grind each by itself, and move each to the great basin when it is ground; "hadek heitev, heitev hadek" (Keritot 6b). The right hand grinds and the left steadies the mortar by its rim, the pestle leaning to the right, so nothing hides what is ground.
- `av-iruv`: all is mixed, with salt of Sedom, kippat haYarden and maaleh ashan; honey is refused (Vayikra 2:11; Keritot 6a).
- `av-siyum`: 365 maneh for the days of the year and three for Yom Kippur; the smoke in the Heichal goes straight up.

`show(stage)` puts the room as it is after so many steps (each step's `result`), and `null` as it is when nobody plays, with the two workers of the chamber (`workersAway` in workers.ts hides them meanwhile). A step has `plain: true`: he wears plain white clothes. Nothing jumps to the hands: `walk` leads you to the thing (around what stands in the room), and `take` puts the hands out to it where it stands before it is lifted. While the hands work the feet stand still (`still`). What he holds is moved in the same moment as his eyes (`carrying`), so it doesn't tremble as he walks. To a thing that stands low he bends (`bend`, `life.stoop`), for an arm reaches only so far, and over a thing that stands farther he leans, his feet staying where they are (`life.over`; `pourOut` reckons both by itself). A bowl is held at its two sides under the rim, and when it is tipped the left hand bears it from below and the right one tips it (`underneath`, `Held.round`). The elder, the brother and the youngest turn to face you (`turnToYou`). What is poured always runs over the lip of its vessel (`run` with a `Spout`; `pourOut`, `takeScoop`), never through its side: the vessel is held to the right of the place and turned round its left lip. The cards of the room don't open during these steps (`explorer.blocked`, main.ts).

ASSUMPTIONS: how the work was shared out (you weigh all of it and grind two spices, the family grinds the others), that the weighing comes after the soaking, how long the tziporen soaked, the plain clothes, the shape of the balance and its stones and which stones there were, the names along the ledge, the bins of the store and the bowls below them. The tziporen is modelled as cloves (the user's choice); others say it is the nail-like cover of a sea snail, or a root. The kilograms by the weights (`today`, world/spices.ts) are a sense of the size only: a maneh of a hundred dinar, about 425 grams by the Rambam's dinar; other opinions differ. The mor follows the Rambam (1:3); others say it is a plant. The plant of the smoke isn't named: it was the family's secret.

## People to talk to

- `talk.ts`: the speech bubble. `ctx.talk(line)` says a line (read aloud, goes on by itself or at a click / Enter), `ctx.ask(line, answers)` asks and waits for a button (or 1, 2, 3; Esc picks the last). While it asks, the mouse is let go (`.talk.ask` in free-cursor.ts). `line.by` is the `Person` (or several) before you who says it: his mouth moves with the loudness of the recording (`Voice.level`), or with about as many syllables when it isn't read aloud. Give it on every line said by someone who stands there; leave it out for what the player says and for narration.
- `onKarnot` (more-steps.ts): a chatat's blood on the four outer karnot, from the sovev (Zevachim 5:3): up the small kevesh, then SE, NE, NW, SW. `kerenSide` (blood.ts) puts the mark on the side facing whoever gives it.
- `korbanot-day.ts`: eleven people wait in Ezrat Yisrael, one for each kind of korban of one person (olah, chatat, asham, shelamim, todah, bechor, ma'aser, olat ha'of, oleh veyored, minchah, and a nazir with his three). Talk to one and his korban steps (`k-*` in more-steps.ts) are played inside `lm-korbanot` (`ctx.part(step)`; the card shows the korban, Skip skips only it). He walks his animal to where it is slaughtered, leans his hands on its head and says the vidui or words of praise (Rambam, Ma'aseh HaKorbanot 3:14–15); no semichah for birds, a minchah, a bechor or ma'aser (Menachot 9:7). How one stands at semichah is in `semichah.ts`, for the Kohen Gadol on Yom Kippur too: the animal's face to the west, he to the east of its head facing west, both palms on its crown and his eyes on it, not on the player (Yoma 36a; Rambam 3:14); the par stands across with its head turned west (`Beast.turnHead`). Then he thanks you and goes home. Who is done is kept in `localStorage['day-korbanot']` until the next `lm-wake`. The memuneh sends you on to Bein HaArbayim. The ram of the asham, and of the nazir's shelamim, is its own model (`ramModel` in `world/animals.ts`), not a larger lamb: a male past its first year (Parah 1:3; Rambam, Ma'aseh HaKorbanot 1:14).
- `tenufah.ts`: the waving, seen: of shelamim and a todah (with four of its loaves) east of the Mizbeach, and of the nazir's ram there too. The owner comes and faces you, the load lies on his palms (fats, on them the chest and thigh, then the kidneys and yoteret, then bread) with your hands under his, and it goes away and back, up and down (Rambam, Ma'aseh HaKorbanot 9:6-8). `life.standStill` keeps the player in place meanwhile. ASSUMPTIONS: how far and how fast. The nazir's shelamim are waved once, after the cooking (Rambam 9:9): `k-shelamim` ends for him with the blood, he shaves, you take the cooked shoulder, a loaf and a wafer from his chamber, and all of it (with the fats, chest and thigh, which never leave the Azara) is waved in the Azara; then the eimurim are burnt.
- `guide-kohen.ts`: Elazar, an older Kohen, goes with you and helps (on erev Pesach, Yehudah the head of the chaburah).
  - He walks ahead to the next place, waits (and beckons) when you fall behind, and stands beside it. He moves with the player's own physics, so he goes round corners and up steps. Where there is no straight way he stays with you and points. He never stands where someone else does.
  - Ask him: look at him and press E, or H, or the button on the step card. "Where" (he points and leads), "what now" (the hint), "why" (the step's `about`, with its source).
  - By himself: he says each new "go there" hint, calls you back if you go away from an open way, comes to help after 25 seconds by the thing, and has a good word after every other step. He says who he is at the start and takes his leave at the end, before the end screen.
  - He doesn't say "press E": the bubble shows it, and the recording is of the hint without it (`withoutPress`, and `without_press` in build_voice.py; keep the two the same).
  - Not with you: in the Heichal, at the korbanot people bring, at Birkat Kohanim.
- A step's script can't run on into the next step: every wait of a step that was skipped throws `Skip` (`runCtx` per step).

## The ash of the Mizbeach

`ash-kohanim.ts`, in the step `maarachah`: three Kohanim come running with magrefot and rake with you (Tamid 2:1-2). You rake in a short scene from your own eyes (`rakeScene`): three pushes that gather the loose ash (`looseAsh`) and bring it up onto the heap. Nobody walks through the tapuach, as nobody walks into a fire: `heapBlock` stops them, and grows and shrinks with it. The tapuach is bigger from morning to morning (`HEAPS` in tamid.ts; the day is kept in `localStorage['tapuach-day']`), and on the morning it is big two more, in lesser garments, bring the ash down in the psachter with its two chains and take it away (Tamid 5:5; Vayikra 6:4, Rashi), while you go for the wood. ASSUMPTIONS: every fourth morning, not on Shabbat, how many Kohanim, how the psachter is filled, how much is left, and that they go out by the nearest gate on the south. Testing: `&tapuach=big`.

## Where things come from

`sources.ts`: nothing appears ready. The kaf of ketoret waits in Beit Avtinas; the kuz is filled in Lishkat Beit HaShemaniyah and then left on the step before the Menorah (Tamid 3:9); the wood comes from a woodpile east of the kevesh (ASSUMPTION: its place; checked in Lishkat HaEtzim, Middot 2:5); the machta of terumat hadeshen stands in the corner between the kevesh and the Mizbeach, west of the kevesh (Tamid 1:4), just past the small kevashim.

## Your own hands, and short scenes from your own eyes

- `engine/player-body.ts`: the player's body is a `Person` in the garments of the role. A scene that needs a hand puts an `ownHand` (hands.ts) where it belongs, with `palmAt` / `fistAt`, and the body bends its own arm to it; there is never a loose hand beside it. A hand must be within reach of the shoulders. What a hand `carries` is moved each frame to where the hand really came; with `round` the fist turns about the handle, so the wrist stays straight; `real` tells where the hand is.
- `ownScene` (own-scene.ts): for a few seconds the game moves you: you bend down, do it with your own hands, and get up where you stood. The lamb's drink, its head put in the ring, the shechita and the pole are done so (`cinema.play(..., true)` keeps the body seen).
- `wine.ts`: the jug of the nesech is always in somebody's hands. `carryJug` puts it in yours (a fist on the handle, the other hand under it), `pourYourself` bends you to the silver cup and pours from your hand, `JugOf` lets another person hold, give and pour, and `sudar` is the cloth the segan waves (Tamid 7:3). The cups have a hole in the bottom, the wine's wider than the water's (Sukkah 4:9).
- `melikah.ts` still has hand models of its own.

## The Shir and the trumpets

Two Kohanim (`src/world/trumpeters.ts`) are seen blowing whenever the trumpets sound and the player is not the one blowing: they lift
the trumpets `TRUMPET_LEAD` seconds before the sound. They stand on the Duchan at the two sides of Ben Arza (Tamid 7:3); `trumpetersAt`
moves them (when you look away) to the Ulam for the opening of the gate, and before the player on Erev Pesach. Lowered, the bell hangs down before them. The pair on the stand by the Duchan
is the same pair: in a scenario it lies there only in `haktarah`, when the player blows.

Three blasts when the gates open, and nine at each Tamid: the Shir is sung in three parts, and at the end of each the Kohanim blow tekiah, teruah, tekiah and the people bow (Sukkah 5:5 with Bartenura; Tamid 7:3). `song()` in tamid.ts waits for the music's three `bow` cues.

The Levi'im on the Duchan hold their instruments while they play (`src/world/instruments.ts`: kinor, nevel and one pair of tziltzal, Arachin 2:3-5), in the `play` pose; `crowds.play(on)` follows the music's start and stop. How their hands move is in `src/world/playing.ts`: the kinor hangs from a strap round the neck, held by its arm in the left hand and swept across with the right; the nevel, on a strap too, is plucked with both by turns, and Ben Arza's cymbals meet at the moment they are heard (the music's `strike` event, `CYMBAL_LEAD` before the sound). While the trumpets blow the strings rest. Two more Levi'im take up reed pipes when the chalil is heard (Arachin 2:3): the Hallel at the Pesach, and a composed song on its 12 days.

## Shabbat (scenario 2)

The outgoing mishmar's last Shabbat, following Rambam Temidin uMusafin 4:9-12, 5:3-10, 6:4, 6:9 and Menachot 11:7:

- `sh-bracha` right after Shema: the incoming Kohanim stand in Lishkat HaGazit and the outgoing say "מי ששכן את שמו בבית הזה…" (Tamid 5:1). From then on `mishmarot(true)` keeps 8 incoming Kohanim on the north of the Azara and 8 outgoing on the south (Sukkah 5:8), east of the Ulam steps.
- `sh-musaf`: the lamb comes from Lishkat HaTla'im (`bringLamb` in tamid.ts, no torch by day), then shechita, blood, parts; the minchah (2 esronim, mixed with oil) and the wine (half a hin) are handed out at Beit HaShemaniyah by the one in charge of the nesachim (Shekalim 5:1; ASSUMPTION: that he sat there); the minchah goes on the fire whole and the wine into the sefel (`nesech`).
- `sh-shir`: Haazinu, one of its six parts (HaZiV LaKh), chosen by the week; the Levi'im play (`leviimPlay`), then trumpets and bowing.
- `sh-lechem`: the new bread from the bakers' chamber in Beit HaMoked (SE, Middot 1:6; baked on Friday, Rambam 5:10) to the marble table in the Ulam (vessels.ts `ulam-tables`: marble north, gold south), into the Heichal with 4 incoming Kohanim on the north and you with 3 outgoing on the south, the old bread out to the gold table.
- `sh-bazichin`: the old levonah from the gold table, burnt on the second ma'arachah (Rambam 2:8).
- `lm-eat`: six loaves each (Rambam 4:12, not R. Yehudah's 7/5); you take your share on the south.

## Yom Kippur (scenario 3)

The Kohen Gadol, in `yom-kippur.ts`, in the Rambam's order (Avodat Yom HaKippurim 2:1-2, 4:1-2); `YOM_KIPPUR` in scenarios.ts lists the 30 steps, `YK_SUN` the sky from sunset on the eve to nightfall.

- Each step names what he wears (`StepDef.garments`, shown on the card): ordinary clothes, the 8 golden or the 4 white garments, his own.
- Five immersions (`tevilah()`): the first in the mikveh of Beit HaMoked (it may be outside the holy place, Rambam 2:3), the rest on the roof of Lishkat HaParvah, up the stair in Lishkat HaMedichin. A linen sheet is spread each time, and a Kohen pours from a golden kiton for each washing (2:5).
- The everyday steps he does are wrapped with `as()`: the morning Tamid, five lamps (with the golden Mizbeach), ketoret, the last two lamps (the daily order, Yoma 33a), parts; in the afternoon `ba-shechita`, `ba-haktarah`, `ba-ketoret`, `ba-neirot`.
- The par and the goats are Meshy models (`public/models/par.glb`, `seir.glb`, rigged with a walk); `Beast` walks them. The goat to be sent away is always `seirB`.
- Into the Kodesh HaKodashim through the engine's Parochet passage; `allowKodesh(true)` lifts the zone rule for the Kohen Gadol only from `goIn()` until he is out again (`goOut()`); at any other time pressing at the Parochet only tells why it is closed. The machta and the kaf stay on the Even HaShetiya, with the smoke (sprites), until `yk-hotzaah`.
- Every sprinkling is counted "one, one and one…" (Yoma 5:3); the Kohen Gadol counts aloud, the first flick upward and seven downward. Marks stay before the Even HaShetiya, on the Parochet (`Cloth.stain`: they move with it) and on the golden Mizbeach until the day begins again.
- The viduyim are parted at the Name: when it is first said everyone falls on his face and cries "Baruch Shem" once, sung under his words and ending as he comes to "titharu" (`baruch-shem.ts`, `scripts/build_baruch_shem.py`, six men, all of them a recording of the user singing it, each in another tone; at the lots the same with shorter vowels); he goes on without a break, and they join as he ends the Name (`during` of a `Line`), and they get up only when he has ended "titharu" (`getUp()`).
- The Sefer Torah goes from hand to hand (`hand-on.ts`); `Crowds.listen()` turns the people to the reader, stops the walkers and clears the middle, `hushed` silences the murmurs.
- He changes out of the golden garments on the roof of Beit HaParvah, after the tenth washing (Yoma 3:3, 7:4).
- ASSUMPTIONS: the kalpi east of the rings, the two golden stands by the Parochet, the fourth step counted from the bottom of the Ulam steps, the reading at the west of Ezrat Nashim, he facing the people, and the scroll wrapped in a cloth, the oath on the ground floor of Beit Avtinas (its upper room isn't built).
- `cast.ts` (`Attendants`): the segan at the Kohen Gadol's right and the head of the beit av at his left are with you from the morning on. They walk where you walked, stand beside you when you stop, go round you and never through you, and wait outside the Heichal and below the roof of Beit HaParvah. A step gives one a place (`post`) or lets a scene move him (`lend`).
- The machta is put down on the fourth rovad in the Azara (Yoma 4:3), the fourth row of paving stones from the foot of the Ulam's steps, and the Kohen who stirs the par's blood stands on the same row; the rows of Ezrat Kohanim run north to south for this (Rashi 43b; temple.ts). Rambam 4:1 writes only "the rovad in the Azara". ASSUMPTION: counted from the Ulam, as the row of the blood; Tosafot Yom Tov also suggests counting from the kevesh.
- `hafinah.ts`: a Kohen brings the vessel of ketoret and the kaf, and your two hands take the handfuls and put them in the kaf (Yoma 5:1; Rambam 4:1).
- `hafinah2.ts`: the second hafinah, in the Kodesh HaKodashim: the kaf by its rim in your fingertips, its handle back between your arms, the ketoret into your hands again and onto the inner side of the machta (Yoma 49b; Rambam 4:1).
- `tzitz.ts`: the tzitz is shaped on the head it is worn on, with raised letters.
- After the flaying (`flayers.ts`, `Onward`) four Kohanim carry the parts from the marble table to the lower half of the kevesh, lay them there and salt them (Tamid 4:3), and one brings the wine. Until then the step asks you to wait by the kevesh.

## Kohanim Zerizim (the contest)

`src/contest`, with the plan in [plan-kohanim-zrizim.md](plan-kohanim-zrizim.md). The same avodah with nobody to show the way, for points: accuracy first, then speed. Ten steps, from the Kiyor to the wine.

- `score.ts`: the sums only, with no game in them. `course.ts`: the steps, their ways to go wrong and the target times. `contest.ts`: the clock (it waits for talk and motions that play by themselves), the misses, and the log of what was done. `contest-ui.ts`: the bar at the top and the end screen. `entry.ts`: before it, who plays, and once for each name whether to play the scenario with the explanations first. `players.ts`: the names and the best of each, kept on the device (`zrizim-players`). `board.ts`: the board everyone shares, a Google Sheet; seen only once its address is set, and a result is sent only when the player asks ([board.md](board.md)).
- To try one step: `?scenario=zrizim&step=z-lamb`.
- `ctx.choose` (runner.ts) offers several things at once, right and wrong, and gives back the one picked. A wrong one is not done in the world.
- `RunOptions.contest` turns off the step card, beacon, Skip, Take me there and Elazar; `player.onFoot` turns off the map and Back to start. The learning scenarios are as they were, and `scenario-save` is not touched.
- The motions are shared with the learning steps through `Tamid.kit`.

## People

The player does every avodah; other people fill the Mikdash around them. They are five
generated people (Meshy, rigged): `kohen-elder`, `kohen-mid`, `kohen-young`, `yisrael-man`,
`yisrael-young`, `yisrael-old`, `yisrael-boy` (barefoot, Berachot 9:5) and `yisrael-woman` in
`public/models/`, each with a ~4,000-triangle `-lod` copy for crowds (`scripts/lod.mjs`, then
textures resized to 512). The crowd recolour finds the robe by its being bright and grey, so a
new person's linen must be near-neutral in its texture (warm off-white is left uncoloured).
Near people get hands with fingers (`personHands.ts`) and a mouth that opens when they speak (`personMouth.ts`: made in the material, from where the lips are on each model; a new or changed face needs its `LIPS` measured). Everyone has a face of his own (`personFace.ts`): hair and beard colour, the length of the beard, nose, eyes and their colour (near only), breadth and skin (the hands and feet too: `skinTint`) come from his seed, in the material for one who moves (`giveFace`) and from a table for a crowd (`giveFaces`, seeds in `Crowd.faces`; the baked motions keep which way the head is turned for it). A new or changed model needs its `MARKS` measured there too. Only the Kohen Gadol keeps the model's own face. The Kohanim's avnet colours come from a Meshy retexture on the same UVs,
put on the rigged file by `scripts/swap-textures.mjs`. The old single Kohen (`kohen.glb`) is the
player's body and the fallback.

They move with Quaternius's CC0 Universal Animation Library 1 and 2 (opengameart.org, public
domain): `scripts/retarget.mjs` writes `public/models/people-motions.json` (each bone's turn
from the library's T-pose, per frame), and `models.ts peopleClip(name, model)` turns it into a
clip for each person's own rest pose. Crowds bake their motions (idle, talking, arms folded;
sitting, sitting and talking) into vertex animation textures, so a crowd stays one InstancedMesh
per person and pose and each person loops his own motion from his own moment.

- `src/world/people.ts`, `Person.fromHips`: a forward bend asked of the spine bones (semichah, the work in the lishkot) is made mostly at the hips, the back nearly straight and the feet in place. Ask for the whole bend on `Spine`/`Spine01`/`Spine02`; do not turn `Hips` yourself.
- `src/world/people.ts`: `Crowd` bakes the rig into fixed poses (stand, bow, sit, sleep, hand)
  and draws each crowd as one InstancedMesh per pose. Non-Kohanim get the white robe recoloured
  per person and the avnet turned into a plain sash (shader on the model's own texture).
  `Person` is one rigged person who can walk to a spot, turn, raise a hand, and hold a torch.
- `src/world/prostration.ts`: the motion of bowing down (hishtachava'ah), as keys for the hips, feet
  and hands; the limbs are bent to reach them. Baked for the crowds, and followed by `Person.prostrate`.
- Up close the light copies look broken, so `keepNear` (people.ts) takes the nearest few of the standing and sitting
  people (6, on phones 3, within 8 amot) out of the crowd and puts a `Person` in the full model in each one's place, going on
  with the same motion. Sleepers and the Levi'im playing on the Duchan stay light.
- `src/world/leviim-day.ts`: the Levi'im between the songs. They are on the Duchan only at the song (`crowds.gather`, called by the magrefah, Tamid 5:6, and by the steps in `songNear`); after it they walk down. Meanwhile, in Ezrat Nashim, an elder teaches the young ones (five years of learning: Rambam, Klei HaMikdash 3:7), some tune their instruments by the chambers under Ezrat Yisrael (Middot 2:6), others talk; the gatekeepers stay at the gates and do not sing (3:10). On erev Pesach and at festivals they stay on the Duchan. ASSUMPTION: where each group stands, and that they learn there.
- `src/world/workers.ts`, `callKohanim`: at the magrefah the Kohanim at their chores in the open Azara lay down what they hold, run to the floor before the Ulam, bow there together, and go back (Tamid 5:6). The magrefah is thrown in the morning and in the afternoon (Rambam, Temidin uMusafin 6:11). ASSUMPTION: where they bow, and their way.
- `src/world/crowds.ts`: where they stand. Levi'im on the Duchan at the song; the Ma'amad and the people in
  Ezrat Yisrael (rows deep enough to lie down); people in Ezrat Nashim; Kohanim along the walls
  of Ezrat Kohanim; the Beit HaMoked with elders on the ledges and young Kohanim asleep on the
  floor. Nobody stands where the player works. At each `bow` cue of the Shir shel Yom the people
  lie down full length (Rambam, Tefillah 5:13) for a few seconds. `?nopeople` turns them off;
  low quality halves the crowds and drops their shadows.
- `src/scenario/helpers.ts`: Kohanim beside the player: the payis circle with the memuneh, who
  turns round as he counts; a Kohen holding a torch when the lamb is checked (Tamid 3:4); the
  second Kohen at the great gate. In the gate step you walk in through the northern pishpash (a real door,
  `pair: 'pishpash'`) to the cell and from it into the Heichal, and open the gate from inside (Tamid
  3:7, Middot 4:2-4); he goes in first with a lamp, for it is dark in there until the gate opens (`inTheDark`, eyes.ts). ASSUMPTIONS: the cell's length, height and finish, the
  size of the small doors, and where its closed doors stand (`HEICHAL.cell` in measurements.ts).
