// Make the vessels from Blender (menorah.py, tools.py, bigdei_kehuna.py) and the loaf (lechem.py) small enough to download: node scripts/pack-metal.mjs in.glb out.glb [largest colour texture]
// (needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.argv[2]);
await doc.transform(
  weld(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: process.argv[4] ? [Number(process.argv[4]), Number(process.argv[4])] : undefined, slots: /^(?!normal)/ }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 84, slots: /^normal/ }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeGeneric: 8 }),
);
await io.write(process.argv[3], doc);
