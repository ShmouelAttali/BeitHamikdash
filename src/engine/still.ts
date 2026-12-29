import { Object3D } from 'three';

/**
 * Three works out anew the place of every object in every frame, though most stand still (walls, vessels, the bones of
 * people at rest). Here an object that has not moved, and none of whose parents moved, keeps the place it had.
 *
 * `matrixWorldNeedsUpdate` means here: this object's place is new, and its children have not been told yet.
 */
type Kept = Object3D & { kept?: Float64Array };

let on = false;
export function skipWhatStandsStill(): void {
  if (on) return;
  on = true;
  const proto = Object3D.prototype;
  const compose = proto.updateMatrix;
  const add = proto.add;

  proto.updateMatrix = function (this: Kept) {
    const { position: p, quaternion: q, scale: s } = this;
    const k = this.kept;
    if (
      k && k[0] === p.x && k[1] === p.y && k[2] === p.z && k[3] === q.x && k[4] === q.y && k[5] === q.z && k[6] === q.w &&
      k[7] === s.x && k[8] === s.y && k[9] === s.z && !(this as { pivot?: unknown }).pivot
    ) return;
    const to = k ?? (this.kept = new Float64Array(10));
    to[0] = p.x; to[1] = p.y; to[2] = p.z;
    to[3] = q.x; to[4] = q.y; to[5] = q.z; to[6] = q.w;
    to[7] = s.x; to[8] = s.y; to[9] = s.z;
    compose.call(this);
  };

  const place = (o: Object3D) => {
    if (!o.matrixWorldAutoUpdate) return;
    if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    else o.matrixWorld.copy(o.matrix);
  };

  proto.updateMatrixWorld = function (this: Object3D, force?: boolean) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    let told = !!force;
    if (told || this.matrixWorldNeedsUpdate || this.parent?.matrixWorldNeedsUpdate) {
      place(this);
      this.matrixWorldNeedsUpdate = false;
      told = true;
    }
    const { children } = this;
    for (let i = 0; i < children.length; i++) children[i].updateMatrixWorld(told);
  };

  proto.updateWorldMatrix = function (this: Object3D, parents: boolean, down: boolean, force = false) {
    const { parent } = this;
    if (parents && parent) parent.updateWorldMatrix(true, false);
    if (this.matrixAutoUpdate) this.updateMatrix();
    let told = force;
    if (told || this.matrixWorldNeedsUpdate || parent?.matrixWorldNeedsUpdate) {
      place(this);
      this.matrixWorldNeedsUpdate = !down; // (the children are told now, or in the next full round)
      told = true;
    }
    if (down) for (const c of this.children) (c.updateWorldMatrix as (p: boolean, d: boolean, f?: boolean) => void).call(c, false, true, told);
  };

  // under another parent it is in another place, though it did not move
  proto.add = function (this: Object3D, ...objects: Object3D[]) {
    for (const o of objects) if (o) o.matrixWorldNeedsUpdate = true;
    return add.apply(this, objects);
  };
}
