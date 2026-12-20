# בית המקדש · Beit HaMikdash Simulator

An interactive 3D walk-through of the Second Temple for kids, running in the browser (Three.js, WebXR-ready).
Hebrew by default, with an English toggle.

## Run locally

```bash
npm install
npm run dev
```

Open the printed URL. Add `?fps` to show the frame-rate meter.

## Controls

- **Computer:** click to start, W A S D / arrows to walk, mouse to look, Shift to run, E (or click) to use what you look at, M for the map, R or the 🏠 button to go back to the start, Esc to pause.
- **Tablet / phone:** left stick (or drag on the left half) to walk, right stick to turn or swipe on the right half to look, tap the button at the bottom to use things.

Handing the project over? Start with [HANDOFF.md](HANDOFF.md).

Add `?sandbox` to open a small test yard for walking, effects and sound. Engine hooks for the world model are in [docs/engine.md](docs/engine.md).

## Conventions

- 1 world unit = 1 **amah** (~48 cm). +X is east, −Z is north, +Y is up.
- Measurements will live in a single data file with the source (Mishnah Middot, Rambam) for each value.

## Roadmap

- **Phase 1 – Free roam:** base app ✅, Temple structure from Middot, major vessels and textures, info cards and mini-map.
- **Phase 2 – Scenarios:** daily service and Chagim, playing as Kohen, Kohen Gadol, Levi or Yisrael.
- **Phase 3 – Polish:** higher-detail models, sound, people.

Deployed to GitHub Pages from `main` by `.github/workflows/deploy.yml`.

## Copyright

© 2026 שמואל אטלי (Shmouel Attali). All rights reserved; see [LICENSE](LICENSE).
Third-party material (texts, motions, textures, font, libraries) keeps its own license; see [CREDITS.md](CREDITS.md).
