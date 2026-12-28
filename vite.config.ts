import { readdirSync, statSync } from 'node:fs';
import { defineConfig } from 'vite';

/** The size of every model file, so the game needn't ask the server for each one before it downloads it. */
const models = Object.fromEntries(
  readdirSync('public/models', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.glb'))
    .map((f) => [f.replaceAll('\\', '/'), statSync(`public/models/${f}`).size]),
);

// Relative base so the build works on GitHub Pages (/BeitHamikdash/) and any other host.
export default defineConfig({
  base: './',
  define: { __MODEL_FILES__: JSON.stringify(models) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
