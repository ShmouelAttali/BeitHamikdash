// Make a low-poly copy of a rigged model for crowds: node scripts/lod.mjs in.glb out.glb ratio [error=0.01]
// (needs: npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder});
const doc = await io.read(process.argv[2]);
const ratio = Number(process.argv[4]);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: Number(process.argv[5] ?? 0.01), lockBorder: false }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) console.log('tris', p.getIndices().getCount()/3);
await io.write(process.argv[3], doc);
