// Turn a rigged animal's neck to look straight along its body. Meshy sometimes makes an animal
// with its head turned to the side: the ram (ayil) stood with its head 45 degrees off.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4
//   node scripts/straighten.mjs in.glb out.glb -45 neck1,neck2,head
//
// The turn (degrees, about the vertical) is shared among the joints, in the standing pose and in
// every frame of the clips. Run it on the raw file (scripts/.meshy/<name>-rigged-raw.glb), then
// pack that as scripts/meshy.py's optimize() does.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [src, out, degrees, joints] = process.argv.slice(2);
const names = joints.split(',');
const half = ((Number(degrees) / names.length) * Math.PI) / 360;
const turn = [0, Math.sin(half), 0, Math.cos(half)];
const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];
const inverse = ([x, y, z, w]) => [-x, -y, -z, w];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
const bones = names.map((n) => root.listNodes().find((b) => b.getName() === n) ?? (() => { throw new Error(`no joint ${n}`); })());
// all measured before any is turned: the same line for all, so the turns add up along the neck
const fixes = new Map(bones.map((b) => {
  const p = b.getParentNode().getWorldRotation();
  return [b, mul(mul(inverse(p), turn), p)];
}));
for (const [b, fix] of fixes) b.setRotation(mul(fix, b.getRotation()));
const seen = new Set();
for (const a of root.listAnimations()) {
  for (const ch of a.listChannels()) {
    const fix = fixes.get(ch.getTargetNode());
    const keys = ch.getSampler()?.getOutput();
    if (!fix || ch.getTargetPath() !== 'rotation' || seen.has(keys)) continue;
    seen.add(keys);
    for (let i = 0; i < keys.getCount(); i++) keys.setElement(i, mul(fix, keys.getElement(i, [])));
  }
}
await io.write(out, doc);
console.log('turned', names.join(', '), 'in the standing pose and', seen.size, 'tracks');
