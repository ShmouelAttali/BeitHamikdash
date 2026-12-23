// The Kohen Gadol's body as the game stands it, for scripts/bigdei_kehuna.py to cut the golden garments to.
// Open the game with `npm run dev`, paste this into the browser's console, and keep the file it saves (body.json).
{
  const { kohenGadolFigure } = await import('/src/scenario/kohen-gadol.ts');
  const p = kohenGadolFigure(life, 'chol', 0, 0, 0, 0);
  p.root.updateMatrixWorld(true);
  const body = p.root.getObjectByProperty('isSkinnedMesh', true);
  const { position, skinIndex, skinWeight } = body.geometry.attributes;
  const v = p.root.position.clone();
  // the garments are cut to a man of 3 amot; the game makes them as big as he is (kohen-gadol.ts, grown)
  const { MODELS } = await import('/src/world/models.ts');
  const grown = MODELS['kohen-elder'].height / 3;
  const toHim = p.root.matrixWorld.clone().invert().multiply(body.matrixWorld);
  const out = { bones: body.skeleton.bones.map((b) => b.name), P: [], J: [], W: [], I: Array.from(body.geometry.index.array) };
  for (let i = 0; i < position.count; i++) {
    body.getVertexPosition(i, v).applyMatrix4(toHim).divideScalar(grown);
    out.P.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5)); // forward, up, to his right
    for (let k = 0; k < 4; k++) out.J.push(skinIndex.getComponent(i, k)), out.W.push(+skinWeight.getComponent(i, k).toFixed(4));
  }
  p.remove();
  window.kohenBody = out;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)]));
  a.download = 'body.json';
  a.click();
}
