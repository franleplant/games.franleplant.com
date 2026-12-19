import test from "node:test";
import assert from "node:assert/strict";
import { SkinnedMesh } from "three";
import { createEnemy } from "./enemy-models.ts";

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
