import { test } from "node:test";
import assert from "node:assert/strict";
import { Bone, Group, Vector3 } from "three";
import { Parts } from "./models.ts";
import { tailorCoat, Train, LoomLeg } from "./haori.ts";

function fixture() {
  const hips = new Group();
  hips.position.y = 1.1;
  const p = new Parts(),
    bones: Bone[] = [];
  const pattern = tailorCoat(
    p,
    {
      hero: true,
      fox: false,
      guard: false,
      god: false,
      mirror: false,
      shell: 0,
      silk: 0xec251a,
      trim: 0,
    },
    1,
    ([x, y, z]) => {
      const b = new Bone();
      b.position.set(x, y, z);
      hips.add(b);
      return bones.push(b) - 1;
    },
  );
  function leg(s: number) {
    const femur = new Group(),
      knee = new Group(),
      foot = new Group();
    femur.position.x = 0.144 * s;
    knee.position.y = -0.585;
    foot.position.y = -0.555;
    hips.add(femur);
    femur.add(knee);
    knee.add(foot);
    return new LoomLeg(femur, knee, foot);
  }
  const train = new Train(bones, 1, leg(1), leg(-1));
  return { p, pattern, bones, hips, train };
}
test("lining, embroidery and folded silk share normalized, in-bounds patch weights", () => {
  const { p, pattern, bones } = fixture();
  const ids: [number, number, number, number] = [0, 0, 0, 0];
  for (const g of p.pieces)
    for (let i = 0; i < g.attributes.position.count; i++) {
      const w = pattern.weights(0, 0, 0, ids);
      assert.ok(ids.every((id) => !!bones[id]));
      assert.ok(w.every((v) => v >= 0 && v <= 1));
      assert.ok(Math.abs(w.reduce((total, v) => total + v, 0) - 1) < 1e-6);
    }
});
test("the split coat follows a fixed clock and keeps its pins during a landing and pause", () => {
  function take(rate: number) {
    const { train, hips, bones } = fixture();
    const pin = bones[0].position.clone();
    train.update(0, 0, true, false, 0.31, 0);
    const p = new Vector3();
    for (let i = 1; i <= rate; i++) {
      const t = i / rate;
      hips.position.y = 1.12 - 0.55 * Math.sin(Math.PI * t);
      hips.rotation.y = t * 0.76;
      train.update(1 / rate, t, false, false, 0.31, 0);
      assert.ok(bones[0].position.equals(pin));
      for (const b of bones) {
        assert.ok(b.getWorldPosition(p).y > 0.09);
        assert.ok(Math.abs(b.quaternion.length() - 1) < 1e-5);
      }
    }
    const at = bones.at(-1)!.position.clone();
    train.update(0, 1, false, false, 0.9, 0.6);
    assert.ok(bones.at(-1)!.position.equals(at));
    return at;
  }
  const fast = take(120);
  for (const hz of [30, 60]) assert.ok(take(hz).distanceTo(fast) < 0.04);
});
