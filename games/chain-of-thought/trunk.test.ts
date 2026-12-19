import assert from "node:assert/strict";
import { test } from "node:test";
import { Group, Bone } from "three";
import { Parts } from "./models.ts";
import { cuirass, Trunk, thoraxWeights } from "./trunk.ts";

const ribs = {
  pelvis: 0,
  lumbar: 1,
  leftHip: 2,
  rightHip: 3,
  rest: 4,
  breath: 5,
  left: 6,
  right: 7,
  rearLeft: 8,
  rearRight: 9,
};

test("the two Blender thoraces have independently contracting sides with continuous belt weights", () => {
  for (const fox of [false, true]) {
    const p = new Parts();
    cuirass(p, {
      hero: !fox,
      fox,
      guard: false,
      god: false,
      mirror: false,
      shell: 0xaaaaaa,
      trim: 0xdd3300,
      silk: 0xaa1000,
    });
    const g = p.mesh().geometry;
    const base = g.attributes.position;
    assert.ok(g.morphTargetsRelative);
    assert.equal(g.morphAttributes.position?.length, 2);
    assert.equal(g.morphAttributes.normal?.length, 2);
    for (const a of [...Object.values(g.attributes), ...g.morphAttributes.normal!])
      assert.ok(a.array.every(Number.isFinite));
    const keys = g.morphAttributes.position!;
    const peaks = [0, 0];
    for (let i = 0; i < base.count; i++) {
      const x = base.getX(i),
        y = base.getY(i),
        z = base.getZ(i);
      const ids: [number, number, number, number] = [0, 0, 0, 0];
      const weights = thoraxWeights(ribs, x, y, z, ids);
      const total = weights.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(total - 1) < 1e-6 && weights.every((w) => w >= -1e-6 && w <= 1.000001));
      if (y < 0.055) {
        assert.equal(ids[0], ribs.pelvis);
        assert.equal(weights[0], 1);
      }
      for (let k = 0; k < 2; k++) {
        const a = keys[k];
        const distance = Math.hypot(a.getX(i), a.getY(i), a.getZ(i));
        assert.ok(distance < 0.1);
        if ((k === 0 ? x : -x) > 0.1) assert.equal(distance, 0);
        peaks[k] = Math.max(peaks[k], distance);
      }
    }
    for (const peak of peaks) assert.ok(peak > 0.01);
  }
});

test("lumbar counter-rotation, shoulder drive and pauldron hold under a paused reach", () => {
  const spine = new Group();
  spine.userData.ribs = ribs;
  spine.rotation.y = 0.8;
  const bones = Object.keys(ribs).map(() => new Bone());
  const load = [0, 0];
  const trunk = new Trunk(spine, bones, load);
  const arm = new Group();
  const shield = new Bone();
  trunk.update(1, 0.7, 0, 0, true, false);
  arm.position.set(-0.294, 0.57, 0.08);
  arm.rotation.x = -1.1;
  trunk.shoulder(-1, arm, shield, 0.7, 0, true);
  arm.position.set(0.341, 0.5, -0.06);
  arm.rotation.x = 0.8;
  trunk.shoulder(1, arm, new Bone(), 0.7, 0, true);
  assert.ok(load[0] - load[1] > 0.45);
  assert.ok(Math.abs(bones[ribs.lumbar].rotation.y + 0.4) < 1e-6);
  const key = load[0],
    roll = shield.rotation.z;
  assert.ok(roll < 0);
  trunk.shoulder(-1, arm, shield, 0, 0, false);
  assert.equal(load[0], key);
  assert.equal(shield.rotation.z, roll);
  trunk.shoulder(-1, arm, shield, 0, 0.04, false);
  assert.ok(load[0] < key);
});
