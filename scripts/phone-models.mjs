// Copies of the models for phones: the same file with its pictures no bigger than 1024 (a phone's
// screen shows no more, and the 2048 ones are slow to download and fill its graphics memory).
// Run it after changing a model:  node scripts/phone-models.mjs     (needs: npm i --no-save sharp)
// Writes public/models/phone/<name>.glb, only for the models it makes smaller.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const MAX = 1024;
const dir = 'public/models/';
const out = dir + 'phone/';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of readdirSync(dir).filter((n) => n.endsWith('.glb'))) {
  const glb = readFileSync(dir + f);
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength));
  const bin = glb.subarray(28 + jsonLength);
  const small = new Map(); // bufferView -> its new bytes
  for (const img of json.images ?? []) {
    const v = json.bufferViews[img.bufferView];
    const bytes = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const { width, height } = await sharp(bytes).metadata();
    if (Math.max(width, height) <= MAX) continue;
    small.set(img.bufferView, await sharp(bytes).resize(MAX, MAX, { fit: 'inside' }).webp({ quality: 85 }).toBuffer());
    img.mimeType = 'image/webp';
  }
  const saved = [...small].reduce((a, [i, b]) => a + json.bufferViews[i].byteLength - b.length, 0);
  if (saved < 0.1 * glb.length) continue;
  // the shape and motions stay byte for byte; only the places in the file move
  const parts = [];
  let at = 0;
  json.bufferViews.forEach((v, i) => {
    const place = v.extensions?.EXT_meshopt_compression ?? v; // (packed data: the view itself is only a stand-in)
    if (place.buffer !== 0) return;
    const bytes = small.get(i) ?? bin.subarray(place.byteOffset ?? 0, (place.byteOffset ?? 0) + place.byteLength);
    place.byteOffset = at;
    place.byteLength = bytes.length;
    const pad = (4 - (bytes.length % 4)) % 4;
    parts.push(bytes, Buffer.alloc(pad));
    at += bytes.length + pad;
  });
  json.buffers[0].byteLength = at;
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + at, 8);
  head.writeUInt32LE(text.length, 12);
  head.write('JSON', 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(at, 0);
  binHead.write('BIN\0', 4);
  const made = Buffer.concat([head, text, binHead, ...parts]);
  writeFileSync(out + f, made);
  console.log(f, `${glb.length >> 10}k -> ${made.length >> 10}k`);
}
