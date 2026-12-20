import test from "node:test";
import assert from "node:assert/strict";
import { SkinnedMesh } from "three";
import { bowDraw, createEnemy } from "./enemy-models.ts";
import { createKeeper } from "./keeper-models.ts";

test("Each road enemy is a single articulated mesh with finite surface data", () => {
  for (const kind of [1, 2, 3, 4, 5, 7, 8, 9]) {
    const rig = createEnemy(kind);
    const parts = rig.root.children.filter((c) => c instanceof SkinnedMesh);
    assert.equal(parts.length, 1);
    const { geometry, skeleton } = parts[0];
    assert.ok(geometry.index && geometry.index.count / 3 < 10000);
    for (const name of Object.keys(geometry.attributes))
      assert.ok(geometry.getAttribute(name).array.every(Number.isFinite));
    const skin = geometry.getAttribute("skinIndex");
    const used = new Set(
      Array.from({ length: skin.count }, (_, i) => skin.getX(i)),
    );
    for (const bone of [rig.head, rig.torso, rig.arm, rig.offArm]) {
      assert.ok(
        used.has(skeleton.bones.indexOf(bone)),
        kind + " missing " + bone.name,
      );
    }
  }
});

test("The stage receives the road shader, rim light and bow draw", () => {
  assert.equal(bowDraw, 0.25);
  for (const [kind, rim] of [
    [1, [0.27, 0.67, 0.79]],
    [4, [0.21, 0.33, 0.45]],
    [7, [0, 0, 0]],
  ] as const) {
    const { root } = createEnemy(kind);
    const actor = root.children.find((c) => c instanceof SkinnedMesh);
    assert.ok(actor);
    assert.equal(root.userData.enemy, kind);
    assert.deepEqual(actor.material.uniforms.skinRim.value.toArray(), rim);
    assert.match(actor.material.fragmentShader, /float roadLine=1\./);
  }
});

test("Keeper bindings preserve the club pivot, ember phases and wyrm wings", () => {
  const oni = createKeeper(0);
  const grip = oni.root.getObjectByName("kanaboGrip")!;
  assert.equal(oni.root.userData.keeper, 0);
  assert.equal(grip.rotation.y, 0.099);
  assert.equal(grip.parent, oni.weapon);
  const lord = createKeeper(2);
  assert.equal(lord.root.getObjectByName("tongue1")!.userData.ember, 11);
  const wyrm = createKeeper(6);
  assert.equal(wyrm.tip.parent, wyrm.head);
  assert.equal(wyrm.head.scale.x, 0.73);
  for (const side of [-1, 1]) {
    const wrist = wyrm.root.getObjectByName("wrist" + side)!;
    assert.equal(wrist.userData.wing, side);
    assert.deepEqual(wrist.userData.flex, [2, 0.54, side]);
  }
  const actor = wyrm.root.children.find((c) => c instanceof SkinnedMesh);
  assert.ok(actor);
  assert.match(actor.material.fragmentShader, /float roadLine=0\./);
});
