/**
 * Runs the game in a hidden browser, photographs it from fixed places and measures it.
 * Needs Chrome or Edge, and once: npm install --no-save puppeteer-core
 *
 *   node scripts/look/shoot.mjs <name>                 all the views of VIEWS, into scripts/.look/<name>/
 *   node scripts/look/shoot.mjs <name> kevesh floor    only these
 *   node scripts/look/shoot.mjs <name> --tour pesach   the start of every step of a scenario
 *   ... --tier low                                     low | medium | high (the default)
 *   node scripts/look/shoot.mjs --sheet a b            a picture of a and b beside each other, view by view
 *
 * report.json holds the mean colour and the spread (sd) of the marked areas, the triangles, the draw calls and the
 * time to draw a picture (ms; only to compare runs on the same computer, with nothing else running).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'scripts/.look');
const MORNING = 'scenario=weekday&step=evarim';
/** pose: x, z, yaw, pitch. sun: height, direction. Views with the same `q` share one load of the game. */
const VIEWS = {
  kevesh: { q: MORNING, pose: [-47, -22, -14, 0.14], sun: [3, 105] }, // the one of docs/look/target.jpg
  'kevesh-night': { q: MORNING, pose: [-47, -22, -14, 0.14], sun: [-10, 105] },
  'kevesh-barkai': { q: MORNING, pose: [-47, -22, -14, 0.14], sun: [-4, 105] },
  'kevesh-noon': { q: MORNING, pose: [-47, -22, -14, 0.14], sun: [45, 160] },
  'kevesh-afternoon': { q: MORNING, pose: [-47, -22, -14, 0.14], sun: [22, 232] },
  mizbeach: { q: MORNING, pose: [-62, -66, -65, 0.05], sun: [20, 115] },
  north: { q: MORNING, pose: [-47, -126, -160, 0.05], sun: [20, 115] },
  floor: { q: MORNING, pose: [-52, -24, 20, -0.5], sun: [20, 115] },
  people: { q: MORNING, pose: [-52, -24, 0, -0.06], sun: [9, 105], people: true },
  'people-noon': { q: MORNING, pose: [-52, -24, 0, -0.06], sun: [45, 160], people: true },
  heichal: { q: 'scenario=weekday&step=haktarah', pose: [-112, -87.5, 90, 0.02], sun: [11, 105] },
};
/** Areas of the kevesh view (1600 x 900): x, y, width, height. */
const AREAS = { skyHigh: [900, 20, 200, 60], skyLow: [660, 290, 80, 40], kevesh: [750, 560, 150, 90], floor: [700, 790, 300, 90], eastWall: [1200, 250, 200, 100], ulam: [20, 250, 100, 100] };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function browserPath() {
  const env = process.env;
  const found = [
    env.CHROME_PATH,
    ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [`${d}/Google/Chrome/Application/chrome.exe`, `${d}/Microsoft/Edge/Application/msedge.exe`]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].find((p) => p && existsSync(p));
  if (!found) throw new Error('No Chrome or Edge found. Set CHROME_PATH to the browser.');
  return found;
}

const launch = () => puppeteer.launch({
  executablePath: browserPath(), headless: true, protocolTimeout: 180000,
  args: ['--ignore-gpu-blocklist', '--mute-audio', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
  defaultViewport: { width: 1600, height: 900 },
});

/** A page whose mouse lock is only pretended: the real one traps the mouse of whoever uses the computer. */
async function newPage(browser, tier) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((t) => {
    let el = null;
    const tell = () => document.dispatchEvent(new Event('pointerlockchange'));
    Element.prototype.requestPointerLock = function () { el = this; tell(); return Promise.resolve(); };
    Document.prototype.exitPointerLock = function () { el = null; tell(); };
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => el });
    localStorage.setItem('quality', t);
    localStorage.setItem('sound', 'off');
  }, tier);
  return page;
}

async function open(page, base, q, errors) {
  page.removeAllListeners('pageerror');
  page.on('pageerror', (e) => errors.push(`${q}: ${e.message}`));
  await page.goto(`${base}?${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.player && window.tamid?.runner?.state, { timeout: 180000 });
  await wait(6000);
}

/** Only the world: no cards, map or buttons. */
async function bare(page) {
  await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important} canvas{visibility:visible!important}' });
  await page.evaluate(() => {
    for (const c of document.querySelectorAll('canvas')) if (c !== window.stage.renderer.domElement) c.style.setProperty('display', 'none', 'important');
  });
}

const measure = (page, png, areas) => page.evaluate(async (d, areas) => {
  const i = new Image();
  i.src = `data:image/png;base64,${d}`;
  await i.decode();
  const c = document.createElement('canvas');
  [c.width, c.height] = [1600, 900];
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(i, 0, 0, 1600, 900);
  return Object.fromEntries(Object.entries(areas).map(([name, r]) => {
    const p = x.getImageData(...r).data;
    const n = p.length / 4;
    const m = [0, 0, 0];
    let [s, s2] = [0, 0];
    for (let k = 0; k < p.length; k += 4) {
      for (let j = 0; j < 3; j++) m[j] += p[k + j] / n;
      const l = 0.3 * p[k] + 0.59 * p[k + 1] + 0.11 * p[k + 2];
      s += l / n;
      s2 += (l * l) / n;
    }
    return [name, { rgb: m.map(Math.round), sd: +Math.sqrt(Math.max(0, s2 - s * s)).toFixed(1) }];
  }));
}, png, areas);

/** The time of one picture: drawn again and again, each time waiting until it is really done. */
const cost = (page) => page.evaluate(() => {
  const { renderer } = window.stage;
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const times = [];
  renderer.info.autoReset = false;
  renderer.info.reset();
  for (let i = 0; i < 25; i++) {
    const t = performance.now();
    window.stage.render();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    times.push(performance.now() - t);
    if (i === 0) window.drawn = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  }
  renderer.info.autoReset = true;
  times.sort((a, b) => a - b);
  return { ms: +times[12].toFixed(1), ...window.drawn };
});

async function views(name, names, tier) {
  const dir = join(OUT, name);
  mkdirSync(dir, { recursive: true });
  const unknown = names.filter((n) => !VIEWS[n]);
  if (unknown.length) throw new Error(`No such view: ${unknown.join(', ')}. There are: ${Object.keys(VIEWS).join(', ')}`);
  const list = Object.entries(VIEWS).filter(([n]) => !names.length || names.includes(n));
  const loads = new Map();
  for (const [n, v] of list) loads.set(v.q, [...(loads.get(v.q) ?? []), [n, v]]);
  const errors = [];
  const report = {};
  await withGame(async (browser, base) => {
    // one after another: together they would spoil each other's times
    for (const [q, group] of loads) {
      const page = await newPage(browser, tier);
      await open(page, base, q, errors);
      await bare(page);
      for (const [n, v] of group) {
        await page.evaluate(({ pose: [x, z, yaw, pitch], sun, people }) => {
          const { player, daylight, stage, peopleKit } = window;
          player.setPose(x, z, yaw);
          player.pitch = pitch;
          daylight.set(sun[0], sun[1], 0);
          for (const m of window.lookMen ?? []) m.root.removeFromParent();
          window.lookMen = !people ? [] : ['kohen-elder', 'kohen-mid', 'kohen-young'].map((look, i) => {
            const m = new peopleKit.Person('kohen', 41 + i, false, look);
            m.place(x - 2.4 + i * 2.4, player.position.y, z - 4.6, i === 1 ? 90 : -90); // the middle one from the back
            m.looksAtYou = false;
            m.update(0.016);
            stage.scene.add(m.root);
            return m;
          });
        }, v);
        await wait(1500);
        const png = await page.screenshot({ encoding: 'base64' });
        writeFileSync(join(dir, `${n}.png`), Buffer.from(png, 'base64'));
        report[n] = { ...(await cost(page)), ...(n === 'kevesh' ? { areas: await measure(page, png, AREAS) } : {}) };
        console.log(n, JSON.stringify(report[n]));
      }
      await page.close();
    }
  });
  if (report.kevesh) {
    const b = await launch();
    try {
      report.target = { areas: await measure(await b.newPage(), readFileSync(join(ROOT, 'docs/look/target.jpg')).toString('base64'), AREAS) };
      console.log('target', JSON.stringify(report.target));
    } finally {
      await b.close();
    }
  }
  writeFileSync(join(dir, 'report.json'), JSON.stringify({ tier, errors, views: report }, null, 1));
  if (errors.length) console.log('ERRORS', errors);
  console.log('wrote', dir);
}

async function tour(name, id, tier) {
  const dir = join(OUT, name);
  mkdirSync(dir, { recursive: true });
  const errors = [];
  await withGame(async (browser, base) => {
    const first = await newPage(browser, tier);
    await open(first, base, MORNING, errors);
    const steps = await first.evaluate(async (i) => (await import('/src/scenario/scenarios.ts')).scenario(i)?.steps() ?? null, id);
    await first.close();
    if (!steps) throw new Error(`No such scenario: ${id}`);
    for (const [i, step] of steps.entries()) {
      const file = join(dir, `${id}-${String(i + 1).padStart(2, '0')}-${step}.png`);
      if (existsSync(file)) continue; // go on from where it stopped
      const page = await newPage(browser, tier);
      try {
        await open(page, base, `scenario=${id}&step=${step}`, errors);
        writeFileSync(file, await page.screenshot());
        console.log(step);
      } catch (e) {
        errors.push(`${step}: ${e.message}`);
      } finally {
        await page.close();
      }
    }
  });
  writeFileSync(join(dir, `${id}-errors.json`), JSON.stringify(errors, null, 1));
  console.log(errors.length ? errors : 'no errors');
}

async function sheet(a, b) {
  const has = (n) => readdirSync(join(OUT, n)).filter((f) => f.endsWith('.png'));
  const both = has(a).filter((f) => has(b).includes(f));
  const url = (f) => `data:image/${f.endsWith('jpg') ? 'jpeg' : 'png'};base64,${readFileSync(f).toString('base64')}`;
  const rows = both.map((f) => [[`${f} ${a}`, url(join(OUT, a, f))], [b, url(join(OUT, b, f))], ...(f === 'kevesh.png' ? [['target', url(join(ROOT, 'docs/look/target.jpg'))]] : [])]);
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const d = await page.evaluate(async (rows) => {
      const [w, h] = [640, 360];
      const c = document.createElement('canvas');
      [c.width, c.height] = [w * Math.max(...rows.map((r) => r.length)), h * rows.length];
      const x = c.getContext('2d');
      x.font = '20px sans-serif';
      for (const [j, row] of rows.entries()) for (const [i, [label, src]] of row.entries()) {
        const m = new Image();
        m.src = src;
        await m.decode();
        x.drawImage(m, i * w, j * h, w, h);
        x.fillStyle = '#f0f';
        x.fillText(label, i * w + 8, j * h + 24);
      }
      return c.toDataURL('image/jpeg', 0.88);
    }, rows);
    const out = join(OUT, `${a}-${b}.jpg`);
    writeFileSync(out, Buffer.from(d.split(',')[1], 'base64'));
    console.log('wrote', out);
  } finally {
    await browser.close();
  }
}

async function withGame(run) {
  const server = await createServer({ root: ROOT, configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', server: { port: 5300, hmr: false, watch: null } });
  await server.listen();
  const browser = await launch();
  try {
    await run(browser, server.resolvedUrls.local[0]);
  } finally {
    await browser.close();
    await server.close();
  }
}

const args = process.argv.slice(2);
const option = (flag) => {
  const i = args.indexOf(flag);
  return i < 0 ? null : args.splice(i, 2)[1];
};
const tier = option('--tier') ?? 'high';
const toured = option('--tour');
if (args[0] === '--sheet') await sheet(args[1], args[2]);
else if (!args[0] || args[0].startsWith('--')) throw new Error('Give this run a name');
else if (toured) await tour(args[0], toured, tier);
else await views(args[0], args.slice(1), tier);
process.exit(0);
