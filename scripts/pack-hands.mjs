// Make the hands from Blender (hands.py) small enough to download: node scripts/pack-hands.mjs in.glb out.glb
// (needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.argv[2]);
await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 8 }));
await io.write(process.argv[3], doc);
