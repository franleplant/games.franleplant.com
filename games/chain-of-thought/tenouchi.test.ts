import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { Parts } from "./models.ts";
import { boot } from "./lacquer.ts";
import { fitGlove, closeGlove, digits, followGrip } from "./tenouchi.ts";
import { tenouchi } from "./tenouchi-sculpt.ts";

function hand(s: number) {
  const root = new T.Group(),
    bones: T.Bone[] = [];
  for (const {
    parent,
    pivot: [x, y, z],
  } of digits) {
    const b = new T.Bone();
    b.position.set(s * x, y, z);
    (bones[parent] ?? root).add(b);
    bones.push(b);
  }
  const heel = new T.Bone();
  root.add(heel);
  bones.push(heel);
  const ids = bones.map((_, i) => i);
  const p = new Parts();
  const weight = fitGlove(
    p,
    s,
    {
      hero: true,
      fox: false,
      silk: 0x8e1603,
      guard: false,
      god: false,
      mirror: false,
      shell: 0,
      trim: 0,
    },
    ids,
    ids.at(-1)!,
  );
  const g = p.pieces[0];
  const pos = g.attributes.position;
  const weights: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const id: [number, number, number, number] = [0, 0, 0, 0];
    const w = weight(pos.getX(i), pos.getY(i), pos.getZ(i), id);
    assert.ok(w.every((x) => x >= 0 && x <= 1));
    assert.ok(Math.abs(w.reduce((n, x) => n + x, 0) - 1) < 1e-6);
    weights.push(...w);
    indices.push(...id);
  }
  assert.equal(new Set(indices).size, bones.length);
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
  g.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  const mesh = new T.SkinnedMesh(g);
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  const adjust = (phase: number, z: number) => {
    closeGlove(bones, ids, s, phase, z);
    root.updateMatrixWorld(true);
  };
  return { mesh, adjust, indices };
}
const [, leather] = tenouchi.layers.Deerskin;
test("the thumb web and four fingers are welded to one closed palm", () => {
  const { mesh } = hand(1);
  const ix = mesh.geometry.index!.array;
  const edges = new Map<number, number>();
  const connections = Array.from({ length: leather }, () => new Set<number>());
  for (let i = 0; i < ix.length; i += 3) {
    if (ix[i] >= leather) continue;
    for (let j = 0; j < 3; j++) {
      const a = ix[i + j],
        b = ix[i + ((j + 1) % 3)];
      const key = Math.min(a, b) * leather + Math.max(a, b);
      connections[a].add(b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  for (const count of edges.values()) assert.equal(count, 2);
  const visited = new Set([0]);
  for (const i of visited) for (const j of connections[i]) visited.add(j);
  assert.equal(visited.size, leather);
});

test("both hands clear the hilt core through release, hook, lock and wrist roll", () => {
  const left = hand(-1),
    right = hand(1);
  const a = new T.Vector3(),
    b = new T.Vector3();
  for (const z of [-1, -0.83, 0, 0.83, 1])
    for (const grip of [0, 0.333, 0.667, 1]) {
      left.adjust(grip, z);
      right.adjust(grip, z);
      const nearest = digits.map(() => Infinity);
      for (let i = 0; i < leather; i++) {
        left.mesh.getVertexPosition(i, a);
        right.mesh.getVertexPosition(i, b);
        a.x *= -1;
        assert.ok(a.distanceTo(b) < 1e-5);
        const r = Math.hypot(a.x, a.y);
        assert.ok(r > 0.029, "leather crossed the hilt core");
        const id = right.indices[i * 4];
        nearest[id] = Math.min(nearest[id], r);
      }
      // The ito wrapping has a 0.037 to 0.042 radius. Every proximal
      // phalanx should meet it and the thumb should oppose the index.
      if (grip === 1)
        for (const [i, { name }] of digits.entries()) {
          if (name.endsWith("1"))
            assert.ok(nearest[i] < 0.042, name + " failed to reach the handle");
        }
      if (grip === 0) {
        const index = digits.findIndex((d) => d.name === "Index3");
        const little = digits.findIndex((d) => d.name === "Little3");
        assert.ok(nearest[index] - nearest[little] > 0.04);
      }
    }
});

test("the thumb seats over the index and the outer fingers tighten first", () => {
  const { mesh, adjust, indices } = hand(1);
  const faces = mesh.geometry.index!.array;
  const joint = (i: number) => digits[indices[i * 4]]?.name;
  const wrapped = ["Thumb3", "Index3", "Middle3", "Ring3", "Little3"];
  const q = new T.Vector3();
  // A resting sword uses 0.837 opposition and a loaded cut uses the bind pose.
  // A finger root can touch the wrap even when the fingertip floats clear.
  for (const phase of [0.837, 0.92, 1]) {
    adjust(phase, 0);
    const points = Array.from({ length: leather }, (_, i) =>
      mesh.getVertexPosition(i, new T.Vector3()),
    );
    const pad = points.filter((_, i) => joint(i) === "Thumb3");
    const contact = wrapped.map((jointName) =>
      Math.min(
        ...points.filter((_, i) => joint(i) === jointName).map((v) => Math.hypot(v.x, v.y)),
      ),
    );
    assert.ok(
      contact.every((r) => r >= 0.034 && r <= 0.042),
      "pad missed the wrapping",
    );
    assert.ok(Math.max(contact[3], contact[4]) < contact[1], "release the index first");
    assert.ok(
      pad.some((v) => v.x > 0.01),
      "thumb did not cross the grip axis",
    );

    // Use index triangles rather than distance between joints. The undersides
    // of the thumb pad and the index nearly meet while leaving room for leather.
    let gap = Infinity;
    const triangle = new T.Triangle();
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i],
        b = faces[i + 1],
        c = faces[i + 2];
      if (a >= leather || !joint(a)?.startsWith("Index")) continue;
      triangle.set(points[a], points[b], points[c]);
      for (const v of pad) gap = Math.min(gap, triangle.closestPointToPoint(v, q).distanceTo(v));
    }
    assert.ok(gap > 0.0001 && gap < 0.002, "thumb pad lost the index saddle");
  }
});

test("the free thumb relaxes beside the palm as the fingers uncurl in sequence", () => {
  const { mesh, adjust, indices } = hand(1);
  for (const phase of [0.06, 0.16, 0.285]) {
    adjust(phase, 0);
    const tips = new Map<string, T.Box3>();
    for (let i = 0; i < leather; i++) {
      const name = digits[indices[i * 4]]?.name;
      if (!name?.endsWith("3")) continue;
      if (!tips.has(name)) tips.set(name, new T.Box3());
      tips.get(name)!.expandByPoint(mesh.getVertexPosition(i, new T.Vector3()));
    }
    const thumb = tips.get("Thumb3")!;
    const middle = tips.get("Middle3")!;
    const ring = tips.get("Ring3")!;
    const little = tips.get("Little3")!;
    // Keep the released pad within the width of the palm. The old long
    // hook reached 0.15 along the hilt and obscured the pommel in profile.
    assert.ok(thumb.max.z < 0.113);
    assert.ok(middle.min.y < ring.min.y && ring.min.y < little.min.y);
    assert.ok(little.min.x < ring.min.x && ring.min.x < middle.min.x);
  }
});

test("the support palm follows a tilted grip under the cuff and releases cleanly", () => {
  const actor = new T.Group(),
    wrist = new T.Group(),
    sword = new T.Group();
  const palm = new T.Group();
  actor.rotation.set(-0.23, 2.1, 0.8);
  actor.scale.setScalar(1.8);
  actor.add(wrist, sword);
  wrist.add(palm);
  wrist.position.set(-0.014, -0.006, -0.197);
  const check = (clasp: number) => {
    followGrip(palm, sword, clasp);
    assert.ok(palm.position.length() <= 0.030001);
    assert.equal(sword.position.length(), 0);
    return sword.worldToLocal(palm.getWorldPosition(new T.Vector3()));
  };
  const loaded = check(1);
  assert.ok(Math.hypot(loaded.x, loaded.y) < 1e-6);
  wrist.position.set(0.005, -0.007, -0.25);
  wrist.rotation.y = 0.12;
  const tilted = check(0.89);
  assert.ok(Math.hypot(tilted.x, tilted.y) < 0.003);
  wrist.position.set(0, 0, -0.37);
  assert.ok(check(0.14).z < -0.39);
  check(0);
  assert.equal(palm.position.length(), 0);
  wrist.position.set(0.35, 0.3, -0.24);
  check(1);
  assert.equal(palm.position.length(), 0);
});

test("the fox slipper rolls around the toe and heel used by footwork", () => {
  for (const s of [-1, 1]) {
    const p = new Parts();
    boot(p, s, false, false, true);
    const g = p.mesh().geometry;
    const pos = g.attributes.position;
    for (const pitch of [-0.5, -0.18, 0, 0.2, 0.49, 0.8]) {
      const tip = pitch > 0 ? 0.25 : -0.122;
      let lowest = 1;
      for (let i = 0; i < pos.count; i++) {
        const y = (pos.getY(i) + 0.118) * Math.cos(pitch) + (tip - pos.getZ(i)) * Math.sin(pitch);
        lowest = Math.min(y, lowest);
      }
      assert.ok(Math.abs(lowest) < 0.002, "heel or toe lost ground at pitch " + pitch);
    }
  }
});
