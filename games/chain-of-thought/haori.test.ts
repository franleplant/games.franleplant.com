import { test } from "node:test";
import assert from "node:assert/strict";
import { Bone, Group, Vector3 } from "three";
import { Parts } from "./models.ts";
import { tailorCoat, Train, LoomLeg } from "./haori.ts";

function fixture(fox = false) {
  const hips = new Group();
  hips.position.y = 1.1;
  const p = new Parts(),
    bones: Bone[] = [];
  const pattern = tailorCoat(
    p,
    {
      hero: !fox,
      fox,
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
  const train = new Train(bones, 1, leg(1), leg(-1), fox);
  return { p, pattern, bones, hips, train };
}
test("the Fox keeps her embroidered center hanging when a heel lifts", () => {
  function drape(fox: boolean) {
    const { train, bones, hips } = fixture(fox);
    const rear = hips.children.find((o) => o instanceof Group && o.position.x > 0)!;
    rear.rotation.x = 1.04;
    for (let i = 0; i < 50; i++) train.update(1 / 60, i / 60, i === 0, false, 0.41, 0.11);
    return Math.min(...bones.slice(-6).map((b) => b.position.y));
  }
  assert.ok(drape(true) < drape(false) - 0.05);
});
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

test("a deep lunge keeps the first free row of silk tucked below the obi", () => {
  const { train, hips, bones } = fixture();
  const pins = bones.slice(0, 6).map((b) => b.position.clone());
  for (const femur of hips.children.filter((o) => o instanceof Group)) {
    femur.rotation.x = femur.position.x > 0 ? 1.34 : -1.17;
    femur.children[0].rotation.x = 0.73;
  }
  for (let i = 0; i < 24; i++) {
    train.update(1 / 60, i / 60, i === 0, false, 1.28, 0.43);
    pins.forEach((pin, j) => {
      assert.ok(bones[j].position.equals(pin));
      assert.ok(bones[j + 6].position.y <= pin.y - 0.06);
    });
  }
});

test("a raised heel carries the embroidered hem up and releases it on landing", () => {
  const { train, hips, bones } = fixture();
  const rear = hips.children.find((child) => child instanceof Group && child.position.x > 0)!;
  const hem = () => Math.min(...bones.slice(-6).map((b) => b.position.y));
  train.update(0, 0, true, false, 0, 0);
  const rest = hem();
  for (let i = 1; i <= 24; i++) {
    rear.rotation.x = (1.02 * i) / 24;
    train.update(1 / 60, i / 60, false, false, 0, 0);
  }
  const raised = hem();
  assert.ok(raised > rest + 0.17);
  assert.ok(raised > -0.25);
  for (let i = 1; i <= 62; i++) {
    rear.rotation.x = 1.02 * Math.max(0, 1 - i / 24);
    train.update(1 / 60, (24 + i) / 60, false, false, 0, 0);
  }
  assert.ok(hem() < raised - 0.16);
});
