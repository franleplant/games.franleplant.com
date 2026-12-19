import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { talons } from "./talons.ts";
import { sinew } from "./sinew.ts";

test("all three front talons share the roof, including when the fourth digit opposes them", () => {
  for (const s of [-1, 1]) {
    const wrist = new T.Group();
    const grip = talons(wrist, s);
    const mesh = wrist.children[0];
    assert.ok(mesh instanceof T.SkinnedMesh);
    assert.equal(mesh.skeleton.bones.length, 13);
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
    const p = new T.Vector3();
    for (const weight of [0, 0.3, 0.65, 1]) {
      wrist.rotation.y = s * 0.195;
      const heel = grip(3, 0, 0, weight, 0, 0);
      wrist.updateMatrixWorld(true);
      const distances = [Infinity, Infinity, Infinity, Infinity];
      for (let i = 0; i < position.count; i++) {
        mesh.getVertexPosition(i, p);
        const h = p.y - heel;
        assert.ok(h > -0.003);
        const id = skinIndex.getY(i);
        const total = skinWeight.getX(i) + skinWeight.getY(i);
        assert.ok(Math.abs(total - 1) < 1e-6 && id < 13);
        if (id > 0 && id % 3 === 0) distances[id / 3 - 1] = Math.min(distances[id / 3 - 1], h);
      }
      assert.ok(distances.every((d, i) => Math.abs(d) < (i === 3 ? 0.025 : 0.003)));
    }
  }
});

test("Stormcoil's Clench target changes the finger pads while each horn remains rigid", () => {
  const wrist = new T.Group();
  const grip = talons(wrist, 1);
  const mesh = wrist.children[0] as T.SkinnedMesh;
  grip(0.3, 0, 0, 0, 0, 0);
  const calm = mesh.morphTargetInfluences![0];
  const a = mesh.geometry.morphAttributes.position![0];
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const vec = new T.Vector3();
  let pad = 0;
  const tips: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const delta = vec.fromBufferAttribute(a, i).length();
    if (delta > 0.01) pad++;
    if (skinIndex.getY(i) === 6 && skinWeight.getY(i) === 1 && position.getY(i) < -0.19) {
      assert.equal(delta, 0);
      tips.push(i);
    }
  }
  assert.ok(pad > 100 && tips.length > 2);
  const hook = () => {
    wrist.updateMatrixWorld(true);
    return mesh
      .getVertexPosition(tips[0], new T.Vector3())
      .distanceTo(mesh.getVertexPosition(tips.at(-1)!, vec));
  };
  const before = hook();
  grip(0.3, 1, 0, 0.1, 0, 0);
  assert.ok(mesh.morphTargetInfluences![0] > calm + 0.5);
  assert.ok(Math.abs(hook() - before) < 1e-6);
  const binds = mesh.skeleton.bones;
  assert.ok(binds[5].rotation.x > 0.2 && binds[6].rotation.x > 0.25);
  assert.ok(binds[10].rotation.y > -1.13);
});

test("arm scutes and moving tendons remain attached through a vertical wrist and a flexed elbow", () => {
  for (const side of [-1, 1]) {
    const root = new T.Group(),
      skin = sinew(root, side);
    const mesh = root.children[0] as T.Mesh;
    const { position, normal } = mesh.geometry.attributes;
    const a = new T.Vector3(),
      b = new T.Vector3(0, -1.8, 0),
      c = new T.Vector3(side, -2.3, 1);
    skin(a, b, c, 0, 0);
    const point = new T.Vector3().fromBufferAttribute(position, 20 * 28);
    skin(a, b, c, 1, 1, 0.4);
    assert.ok(point.distanceTo(new T.Vector3().fromBufferAttribute(position, 20 * 28)) > 0.025);
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    assert.ok(mesh.geometry.index!.array.every((i) => i < position.count));
  }
});
