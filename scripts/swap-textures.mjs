// Put a Meshy retexture's maps (same UVs) on an already rigged model.
// node scripts/swap-textures.mjs in.glb out.glb <prefix>  (reads <prefix>-base_color.png, -normal, -roughness, -metallic)
import { readFileSync, existsSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [inp, out, prefix] = process.argv.slice(2);
const doc = await io.read(inp);
const mats = doc.getRoot().listMaterials();
console.log('materials', mats.length);
const img = (k) => (existsSync(`${prefix}-${k}.png`) ? readFileSync(`${prefix}-${k}.png`) : null);
for (const m of mats) {
  const set = (tex, k) => {
    const b = img(k);
    if (tex && b) {
      tex.setImage(b).setMimeType('image/png');
      console.log('swapped', k);
    }
  };
  set(m.getBaseColorTexture(), 'base_color');
  set(m.getNormalTexture(), 'normal');
  // metallic-roughness share one texture in glTF: use roughness in G, metallic in B
  const mr = m.getMetallicRoughnessTexture();
  if (mr && img('roughness')) console.log('metal/rough kept (packed)');
}
await io.write(out, doc);
