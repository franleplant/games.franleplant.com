import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3, Quaternion } from "three";
import { Antagonists, tension, limbGeometry, anatomy } from "./anatomy.ts";
import { Parts } from "./models.ts";

test("the paired limb sculpts are closed, outward oriented and share their pivots", () => {
  for (const part of ["arm", "forearm", "thigh", "calf"] as const) {
    const right = limbGeometry(part, 1),
      left = limbGeometry(part, -1);
    const p = right.attributes.position;
    const edges = new Map<number, number>();
    for (let i = 0; i < p.count; i++) {
      assert.ok(p.getX(i) === -left.attributes.position.getX(i));
      assert.equal(p.getY(i), left.attributes.position.getY(i));
      assert.equal(p.getZ(i), left.attributes.position.getZ(i));
    }
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3();
    let volume = 0;
    const ix = right.index!.array;
    for (let i = 0; i < ix.length; i += 3) {
      a.fromBufferAttribute(p, ix[i]);
      b.fromBufferAttribute(p, ix[i + 1]);
      c.fromBufferAttribute(p, ix[i + 2]);
      volume += a.dot(b.cross(c)) / 6;
      for (let e = 0; e < 3; e++) {
        const x = ix[i + e],
          y = ix[i + ((e + 1) % 3)];
        const edge = Math.min(x, y) * p.count + Math.max(x, y);
        edges.set(edge, (edges.get(edge) ?? 0) + 1);
      }
    }
    assert.ok(volume > 0.004 && volume < 0.08);
    for (const n of edges.values()) assert.equal(n, 2);
  }
});

test("sculpt-fitted bindings share the same garment batch on both sides", () => {
  for (const s of [-1, 1])
    for (const fox of [false, true]) {
      const p = new Parts();
      for (const part of ["arm", "forearm", "thigh", "calf"] as const) {
        anatomy(
          p,
          s,
          {
            fox,
            hero: !fox,
            god: false,
            guard: false,
            mirror: false,
            shell: 0,
            silk: 0x681433,
            trim: 0,
          },
          part,
        );
      }
      assert.ok(p.pieces.every((g) => g.userData.tissue));
      const g = p.mesh().geometry;
      for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
    }
});

test("Blender shape keys stay relative after batching and follow the corresponding limb", () => {
  const suit = {
    hero: true,
    fox: false,
    god: false,
    guard: false,
    mirror: false,
    shell: 0,
    silk: 0xcc2828,
    trim: 0,
  };
  for (const [upper, lower] of [
    ["arm", "forearm"],
    ["thigh", "calf"],
  ] as const) {
    for (const s of [-1, 1]) {
      const p = new Parts();
      anatomy(p, s, suit, upper);
      const boundary = p.pieces.reduce((sum, g) => sum + g.attributes.position.count, 0);
      anatomy(p, s, suit, lower);
      const g = p.mesh().geometry;
      assert.equal(g.morphTargetsRelative, true);
      for (const name of ["position", "normal"] as const) {
        const keys = g.morphAttributes[name]!;
        assert.equal(keys.length, 2);
        for (let j = 0; j < 2; j++) {
          const key = keys[j];
          assert.equal(key.count, g.attributes.position.count);
          let peak = 0;
          for (let i = 0; i < key.count; i++) {
            const delta = Math.hypot(key.getX(i), key.getY(i), key.getZ(i));
            if (i < boundary !== (j === 0)) assert.equal(delta, 0);
            peak = Math.max(peak, delta);
          }
          assert.ok(peak > 0.008);
          assert.ok(peak < (name === "position" ? 0.061 : 2.00001));
        }
      }
    }
  }
});

test("lifting the heel contracts the calf independently of the quadriceps", () => {
  const pair = new Antagonists(),
    q = new Quaternion();
  pair.update(true, 0.35, 0.68, 0, q, 0, true);
  const thigh = pair.front,
    calf = pair.distal;
  q.setFromAxisAngle(new Vector3(1, 0, 0), 0.67);
  pair.update(true, 0.35, 0.68, 0, q, 0, true);
  assert.equal(pair.front, thigh);
  assert.ok(pair.distal > calf + 0.45);
});

test("a folded elbow transfers tension to the triceps on extension, and the wrist resists singular swings", () => {
  const pair = new Antagonists(),
    q = new Quaternion(0, 0.5, 0, Math.sqrt(0.75)),
    scale = new Vector3();
  pair.update(false, 0.98, 0.9, 0.27, q, 0, true);
  assert.ok(pair.front > pair.rear);
  assert.ok(pair.twist > 0.3);
  for (let i = 1; i <= 12; i++) {
    pair.update(false, 0.98 * (1 - i / 12), 0.9, 0.27 * (1 - i / 12), q, 1 / 60, false);
    for (const amount of [pair.front, pair.rear]) {
      tension(scale, amount, 0.76);
      assert.ok(scale.x > 1 && scale.z > 1 && Math.abs(scale.x * scale.y * scale.z - 1) < 1e-12);
    }
  }
  assert.ok(pair.rear > pair.front);
  const angle = pair.twist;
  q.set(1, 0, 0, 0);
  pair.update(false, 0, 0, 0, q, 0, false);
  assert.equal(pair.twist, angle);
  pair.update(false, 0, 0, 0, q, 0, true);
  assert.equal(pair.twist, 0);
});

test("a load-bearing thigh responds to weight and settles independently of frame cadence", () => {
  const q = new Quaternion();
  const samples = [30, 60, 120].map((fps) => {
    const pair = new Antagonists();
    pair.update(true, 0.5, 0, 0, q, 0, true);
    const relaxed = pair.front;
    for (let i = 0; i < fps / 5; i++) pair.update(true, 0.5, 1, 0, q, 1 / fps, false);
    assert.ok(pair.front > relaxed + 0.1);
    return pair.front;
  });
  assert.ok(Math.max(...samples) - Math.min(...samples) < 1e-10);
});
