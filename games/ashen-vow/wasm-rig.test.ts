import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { Quaternion, Vector3 } from "three";
import { createHero } from "./hero-model.ts";
import { appendWasmMesh, finishRig, makeRig, materials } from "./model-kit.ts";
import { applyStance, createCutPitch, heroStance } from "./rig-motion.ts";
import {
  bone,
  motion,
  sdfOp,
  createRigEngine,
  type Clip,
  type Vec3,
} from "./wasm-rig.ts";

const bytes = readFileSync(new URL("rig.wasm", import.meta.url));
const engine = () => createRigEngine(bytes);
const point = (a: ArrayLike<number>, i: number) =>
  new Vector3().fromArray(a, i * 3);
function close(value: number, target: number, eps = 1e-5) {
  assert.ok(
    Math.abs(value - target) < eps,
    `${value} differs from ${target} by at least ${eps}`,
  );
}

test("The shipped rig needs no host imports and batches 64 isolated, reusable handles", () => {
  assert.deepEqual(
    WebAssembly.Module.imports(new WebAssembly.Module(bytes)),
    [],
  );
  const e = engine(),
    rigs = Array.from({ length: 64 }, () => e.alloc());
  assert.equal(new Set(rigs.map((r) => r.handle)).size, 64);
  assert.throws(() => e.alloc(), RangeError);
  const last = rigs[63];
  last.pose(motion.spin, 0.42);
  e.update(1 / 60);
  assert.ok(last.positions[0] > rigs[0].positions[0] + 0.14);
  last.free();
  assert.throws(() => last.reset());
  const next = e.alloc();
  assert.equal(next.handle, last.handle);
  assert.deepEqual(next.positions, rigs[0].positions);
  close(point(e.bind, bone.hips).y, 0.53);
  close(1 - point(e.bind, bone.head).y, 1 / 6.8);
  assert.ok(point(e.bind, bone.neck).y > point(e.bind, bone.arm).y);
});

test("Continuous weighted lofts, porcelain, pleats and honed steel share finite indexed Wasm views", () => {
  const e = engine(),
    r = e.alloc();
  const mesh = e
    .beginMesh()
    .addLoft({
      color: 0x20182d,
      bone: bone.hips,
      bevel: 0.22,
      steps: 8,
      joints: [
        [0.08, 0.41, bone.lumbar],
        [0.44, 0.73, bone.chest],
        [0.84, 1, bone.neck],
      ],
      sections: [
        [0, 0.5, 0, 0.088, 0.062],
        [0, 0.6, 0, 0.068, 0.045],
        [0, 0.695, 0, 0.105, 0.069, 0.08],
        [0, 0.765, 0, 0.13, 0.065],
        [0, 0.825, 0, 0.035, 0.037],
      ],
    })
    .addShell({
      color: 0xfff8ea,
      bone: bone.head,
      material: 2,
      thickness: 0.004,
      arc: 3.3,
      sections: [
        [0, 1 - 1 / 6.8, 0, 0.017, 0.052],
        [0, 0.91, 0, 0.06, 0.074],
        [0, 0.96, 0, 0.057, 0.063],
        [0, 1, 0, 0.012, 0.021],
      ],
    })
    .addRibbon({
      color: 0x9e1518,
      bone: bone.chest,
      pleats: 5,
      amplitude: 0.008,
      sides: 48,
      sections: [
        [-0.06, 0.78, 0, 0.11, 0.015],
        [-0.09, 0.58, 0, 0.15, 0.022, 0.35],
        [-0.23, 0.21, 0.04, 0.21, 0.033, 0.83],
      ],
    })
    .addBlade({
      color: 0xc5dfec,
      bone: bone.weapon,
      sections: [
        [0, 0.44, 0.117, 0.016, 0.005],
        [0.3, 0.447, 0.117, 0.013, 0.004],
        [0.54, 0.464, 0.117, 0.009, 0.003],
        [0.57, 0.47, 0.117, 0.001, 0.001],
      ],
    })
    .finishMesh();
  const count = mesh.getAttribute("position").count;
  assert.ok(count > 1500);
  for (const name of [
    "position",
    "normal",
    "color",
    "ao_gloss_mat",
    "skinIndex",
    "skinWeight",
  ]) {
    const attr = mesh.getAttribute(name);
    assert.equal(attr.count, count);
    assert.equal(attr.array.buffer, r.positions.buffer);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const index = mesh.index!.array;
  assert.ok(
    index instanceof Uint32Array &&
      index.length % 3 === 0 &&
      index.every((i) => i < count),
  );
  assert.equal(new Set(index).size, count);
  const normals = mesh.getAttribute("normal").array;
  const weights = mesh.getAttribute("skinWeight").array;
  const surface = mesh.getAttribute("ao_gloss_mat");
  let blended = 0,
    cavities = 0,
    steel = 0;
  for (let i = 0; i < count; i++) {
    close(point(normals, i).length(), 1);
    const w = weights.slice(i * 4, i * 4 + 4);
    close(w[0] + w[1] + w[2] + w[3], 1);
    assert.ok(w.every((v) => v >= 0 && v <= 1));
    if (w[1] > 0 && w[1] < 1) blended++;
    if (surface.getX(i) < 0.97) cavities++;
    if (surface.getZ(i) === 6) steel++;
  }
  assert.ok(blended > 300 && cavities > 10 && steel > 7 * 13);
  // At the steel edge there must be separate normals on coincident vertices.
  const pos = mesh.getAttribute("position").array;
  const edge = new Map<string, Vector3>();
  let sharp = false;
  for (let i = 0; i < count; i++)
    if (surface.getZ(i) === 6) {
      const key = point(pos, i).toArray().join();
      const normal = point(normals, i);
      if (edge.has(key) && edge.get(key)!.dot(normal) < 0.7) sharp = true;
      edge.set(key, normal);
    }
  assert.ok(sharp);
  const posed = r.skin(mesh);
  const before = pos.slice();
  r.pose(motion.spin, 0.42);
  e.update(0);
  posed.update();
  assert.deepEqual(pos, before);
  assert.notDeepEqual(pos, posed.geometry.getAttribute("position").array);
  assert.ok(
    posed.geometry.getAttribute("position").array.every(Number.isFinite),
  );
  const retained = mesh.clone();
  e.beginMesh();
  assert.throws(() => posed.update());
  assert.notEqual(retained.getAttribute("position").array.buffer, pos.buffer);
});

test("Dual-quaternion skinning preserves a circular knee section through compression", () => {
  const e = engine(),
    r = e.alloc();
  const g = e
    .beginMesh()
    .addLoft({
      color: 0x1d2545,
      bone: bone.thigh,
      steps: 8,
      sides: 16,
      sections: [
        [0, 0.53, 0.056, 0.05, 0.05],
        [0, 0.28, 0.056, 0.04, 0.04],
        [0, 0.04, 0.056, 0.027, 0.027],
      ],
      joints: [[0.3, 0.7, bone.knee]],
    })
    .finishMesh();
  const bent = r.skin(g);
  for (const t of [0.16, 0.42, 0.64]) {
    r.pose(motion.slam, t);
    e.update(0);
    bent.update();
    const p = bent.geometry.getAttribute("position").array;
    for (let i = 128; i < 136; i++)
      close(point(p, i).distanceTo(point(p, i + 8)), 0.08);
  }
});

test("Kesa descends, gyaku-kesa rises, and the full turn drives a deeper, longer cleave", () => {
  const e = engine(),
    r = e.alloc();
  function frame(clip: Clip, t: number) {
    r.pose(clip, t);
    e.update(0);
    const tip = point(r.positions, bone.tip),
      hand = point(r.positions, bone.hand);
    close(tip.distanceTo(hand), 0.57);
    return tip;
  }
  const a = frame(motion.kesa, 0.42),
    b = frame(motion.rising, 0.42),
    c = frame(motion.spin, 0.42);
  assert.ok(a.y > c.y + 0.13 && b.y > a.y + 0.25 && c.x > a.x + 0.04);
  assert.ok(
    frame(motion.kesa, 0.21).x < 0 &&
      frame(motion.kesa, 0.34).y > 1.4 &&
      frame(motion.kesa, 0.63).y < 0.2,
  );
  assert.ok(
    frame(motion.rising, 0.22).y < 0.1 && frame(motion.rising, 0.64).y > 1.4,
  );
  assert.ok(
    frame(motion.spin, 0.36).y > 1.4 && frame(motion.spin, 0.65).y < 0.12,
  );
  frame(motion.spin, 0.28);
  assert.ok(point(r.positions, bone.arm).z < point(r.positions, bone.offArm).z);
  frame(motion.spin, 0.42);
  assert.ok(r.positions[1] < 0.36);
  const pitch = createCutPitch(bytes);
  close(pitch(1, 0.036), -0.21);
  close(pitch(2, 0.036), 0.29);
  close(pitch(3, 0.036), -0.49);
});

test("The WebGL hero retains three distinct sword lines at the 36 ms contact frame", () => {
  const hero = createHero(),
    sample = createCutPitch(bytes);
  function height(combo: number, cut: number) {
    const stance = heroStance(
      {
        x: 0,
        y: 0,
        stride: 0,
        pace: 0,
        cut,
        combo,
        reach: 1,
        attackY: -0.6,
        windup: 0,
        run: false,
        settle: false,
        stagger: 1,
        block: false,
        dash: -1,
        spell: 0,
        cast: 0,
        fury: false,
      },
      0,
      false,
      sample,
    );
    applyStance(hero, stance, 0);
    return hero.tip.getWorldPosition(new Vector3()).y;
  }
  const down = height(1, 0.036),
    up = height(2, 0.036),
    heavy = height(3, 0.036);
  assert.ok(up > down + 0.15 && down > heavy + 0.1);
  assert.ok(height(1, 0) > down && down > height(1, 0.16));
  assert.ok(height(2, 0) < up && up < height(2, 0.16));
  assert.ok(height(3, 0) > heavy && heavy > height(3, 0.16));
});

test("The slam pins the rim while the knees absorb the impact", () => {
  const e = engine(),
    r = e.alloc();
  let high = 0,
    low = 1;
  for (let i = 56; i <= 79; i++) {
    r.pose(motion.slam, i / 100);
    e.update(0);
    close(point(r.positions, bone.tip).distanceTo(new Vector3(0.68, 0, 0)), 0);
    high = Math.max(high, r.positions[1]);
    low = Math.min(low, r.positions[1]);
  }
  assert.ok(high - low > 0.07);
});

test("Forward kinematics recover both locked soles and fixed arm lengths through all clips", () => {
  const e = engine(),
    r = e.alloc();
  let drift = 0;
  for (const clip of Object.values(motion))
    for (let i = 0; i <= 120; i++) {
      r.pose(clip, i / 120);
      r.root.set([
        0.049 * Math.sin(i / 11),
        0.04 * Math.cos(i / 9),
        0.04 * Math.sin(i / 7),
      ]);
      e.update(1 / 120);
      for (const start of [bone.thigh, bone.offThigh, bone.arm, bone.offArm]) {
        let p = point(r.positions, start);
        for (let j = start; j < start + 2; j++) {
          const q = new Quaternion().fromArray(r.rotations, j * 4);
          close(q.length(), 1, 0.0001);
          p.add(
            point(e.bind, j + 1)
              .sub(point(e.bind, j))
              .applyQuaternion(q),
          );
          close(p.distanceTo(point(r.positions, j + 1)), 0, 0.0001);
        }
        if (start === bone.thigh || start === bone.offThigh) {
          const sole = p.sub(new Vector3(0, 0.04, 0));
          drift = Math.max(
            drift,
            sole.distanceTo(point(r.feet[start === bone.thigh ? 0 : 1], 0)),
          );
        }
      }
    }
  assert.ok(drift < 0.005, `Maximum drift ${drift}`);
  for (const target of [
    [0, 0, 0],
    [0, 4, 0],
    [0, 0.22, 0],
  ] as const) {
    const { mid, end } = e.solveIK(
      [0, 0, 0],
      target,
      [0, 1, 0],
      0.18,
      0.16,
      [0, 0, 1],
    );
    close(point(mid, 0).length(), 0.18);
    close(point(mid, 0).distanceTo(point(end, 0)), 0.16);
  }
});

test("Four-link Verlet strands respond to wind and moving roots at 30, 60 and 120 Hz", () => {
  function run(hz: number, wind: Vec3, travel: number) {
    const e = engine(),
      r = e.alloc();
    for (let i = 0; i < 12; i++)
      r.strand(i, {
        parent: i < 9 ? bone.hips : bone.chest,
        offset: [-0.04, 0.03, 0.01 * i],
        direction: [-1, -0.35, (i - 4) * 0.12],
        length: 0.44,
        limit: 0.61,
      });
    r.wind.set(wind);
    r.reset();
    const samples: Vector3[] = [];
    for (let frame = 1; frame <= hz * 2; frame++) {
      const time = frame / hz;
      r.root[0] = travel * (1 - Math.abs(time - 1));
      e.update(1 / hz);
      for (const chain of r.chains) {
        assert.ok(chain.every(Number.isFinite));
        let last: Vector3 | undefined;
        for (let i = 1; i <= 4; i++) {
          const v = point(chain, i).sub(point(chain, i - 1));
          close(v.length(), 0.11);
          if (last) assert.ok(last.angleTo(v) < 0.6101);
          last = v;
        }
      }
      if (frame % (hz / 30) === 0) samples.push(point(r.chains[11], 4));
    }
    return samples;
  }
  const wind: Vec3 = [-4, 1, 7];
  const reference = run(120, wind, 0.15);
  for (const hz of [30, 60]) {
    const samples = run(hz, wind, 0.15);
    const error = Math.max(
      ...samples.map((v, i) => v.distanceTo(reference[i])),
    );
    assert.ok(error < 0.001, `Maximum strand drift ${error} at ${hz} Hz`);
  }
  const calm = run(60, [0, 0, 0], 0.15),
    still = run(60, wind, 0);
  assert.ok(calm[59].distanceTo(reference[59]) > 0.015);
  assert.ok(still[59].distanceTo(reference[59]) > 0.001);
});

test("A chest-pinned scarf follows the spinning cleave at the physics cadence", () => {
  function simulate(hz: number) {
    const e = engine(),
      r = e.alloc();
    r.strand(0, {
      parent: bone.chest,
      offset: [-0.09, 0.06, 0],
      direction: [-1, -0.4, 0.2],
      length: 0.5,
    });
    r.pose(motion.spin, 0);
    r.reset();
    const samples: number[] = [];
    for (let frame = 1; frame <= hz; frame++) {
      r.pose(motion.spin, frame / hz);
      e.update(1 / hz);
      if (frame % (hz / 30) === 0) samples.push(...r.chains[0]);
    }
    return samples;
  }
  const ref = simulate(120);
  for (const hz of [30, 60])
    simulate(hz).forEach((x, i) => close(x, ref[i], 0.0001));
});

test("Surface Nets weld a carved shoulder to its tapered arm in under 50 ms", (t) => {
  const e = engine(),
    rig = e.alloc();
  const sculpt = () =>
    e.sdf
      .begin([-1, -1.5, -0.75], [1, 1.5, 0.75], [64, 96, 48])
      .ellipsoid([0, 0.4, 0], [0.56, 0.72, 0.45], {
        color: 0x882215,
        boneA: bone.lumbar,
        boneB: bone.chest,
      })
      .capsule([0.46, 0.62, 0], [0.65, -0.24, 0.02], 0.23, 0.155, {
        k: 0.19,
        boneA: bone.arm,
        boneB: bone.elbow,
      })
      .capsule([0.65, -0.24, 0.02], [0.47, -0.91, 0.22], 0.16, 0.095, {
        k: 0.12,
        boneA: bone.elbow,
        boneB: bone.hand,
      })
      .ellipsoid([0.53, 0.51, 0], [0.238, 0.305, 0.21], {
        rotation: [0.02, 0, 0.31],
        k: 0.095,
        boneA: bone.arm,
      })
      .box([0.46, -1, 0.24], [0.115, 0.14, 0.1], 0.06, {
        rotation: [-0.18, 0.25, -0.24],
        k: 0.09,
        boneA: bone.hand,
      })
      .ellipsoid([0, 0.52, 0.45], [0.19, 0.12, 0.16], {
        op: sdfOp.subtract,
        k: 0.04,
        rotation: [0, 0, 0.23],
      });
  function measure() {
    const brush = sculpt();
    const start = performance.now();
    const mesh = brush.extract();
    return { mesh, ms: performance.now() - start };
  }
  const runs = Array.from({ length: 5 }, measure);
  const mesh = runs.at(-1)!.mesh;
  const median = runs.map((r) => r.ms).sort((a, b) => a - b)[2];
  const position = mesh.getAttribute("position"),
    normals = mesh.getAttribute("normal"),
    weights = mesh.getAttribute("skinWeight"),
    joints = mesh.getAttribute("skinIndex"),
    surface = mesh.getAttribute("ao_gloss_mat"),
    contour = mesh.getAttribute("contourIndex");
  const count = position.count;
  t.diagnostic(`${count} vertices, median extraction ${median.toFixed(2)} ms`);
  assert.ok(median < 50);
  assert.ok(count > 5000);
  for (const a of Object.values(mesh.attributes)) {
    assert.equal(a.count, count);
    assert.equal(a.array.buffer, rig.positions.buffer);
    assert.ok(a.array.every(Number.isFinite));
  }
  let four = 0,
    socket = 0,
    ink = 0;
  for (let i = 0; i < count; i++) {
    close(point(normals.array, i).length(), 1);
    assert.equal(contour.getX(i), i);
    const w = weights.array.subarray(i * 4, i * 4 + 4);
    close(w[0] + w[1] + w[2] + w[3], 1);
    assert.ok(w.every((v) => v >= 0 && v <= 1));
    if (w[3] > 0) {
      assert.equal(new Set(joints.array.subarray(i * 4, i * 4 + 4)).size, 4);
      four++;
    }
    const p = point(position.array, i);
    if (Math.hypot(p.x, p.y - 0.52) < 0.045 && p.z > 0) {
      // The original chest reaches z=.44 here. The cut exposes its floor.
      assert.ok(p.z > 0.28 && p.z < 0.32 && normals.getZ(i) > 0.83);
      socket++;
    }
    if (surface.getX(i) < 0.5) ink++;
  }
  assert.ok(
    four > 0 && socket > 0 && ink > 0,
    `four=${four} socket=${socket} ink=${ink}`,
  );
  const index = mesh.index!.array;
  const edges = new Set<number>();
  const parents = Array.from({ length: count }, (_, i) => i);
  function root(i: number) {
    while (parents[i] !== i) i = parents[i] = parents[parents[i]];
    return i;
  }
  let volume = 0;
  for (let j = 0; j < index.length; j += 3) {
    const a = point(position.array, index[j]),
      b = point(position.array, index[j + 1]),
      c = point(position.array, index[j + 2]);
    const area = b.sub(a).cross(c.sub(a));
    assert.ok(area.lengthSq() > 1e-16);
    volume += a.dot(area);
    for (let k = 0; k < 3; k++) {
      const u = index[j + k],
        v = index[j + ((k + 1) % 3)];
      assert.ok(u < count && v < count && u !== v);
      assert.ok(!edges.has(u * count + v), "Repeated directed edge");
      edges.add(u * count + v);
      parents[root(u)] = root(v);
    }
  }
  for (const key of edges)
    assert.ok(
      edges.has((key % count) * count + Math.floor(key / count)),
      "Open boundary",
    );
  assert.equal(new Set(parents.map((_, i) => root(i))).size, 1);
  assert.equal(count - edges.size / 2 + index.length / 3, 2);
  assert.ok(volume > 0);
  const posed = rig.skin(mesh);
  rig.pose(motion.slam, 0.4);
  e.update(0);
  posed.update();
  assert.ok(
    posed.geometry.getAttribute("position").array.every(Number.isFinite),
  );
  const actor = makeRig({ heroic: e.bind });
  finishRig(appendWasmMesh(actor, mesh));
  e.beginMesh();
  assert.throws(() => posed.update(), /Expired/);
});

test("SDF paint leaves the projected sphere, normals and skin untouched", () => {
  const e = engine();
  const sphere = () =>
    e.sdf
      .begin([-1, -1, -1], [1, 1, 1], [41, 41, 41])
      .ellipsoid([0, 0, 0], [0.7, 0.7, 0.7], {
        color: 0xff0000,
        boneA: bone.head,
        op: sdfOp.hardUnion,
      });
  const plain = sphere().extract().clone();
  const g = sphere()
    .box([0, 0, 0.67], [0.24, 0.06, 0.12], 0.03, {
      rotation: [0, 0, 0.6],
      op: sdfOp.paint,
      k: 0.075,
      color: 0x0000ff,
      material: materials.mask,
    })
    .extract();
  for (const name of ["position", "normal", "skinIndex", "skinWeight"])
    assert.deepEqual(
      g.getAttribute(name).array,
      plain.getAttribute(name).array,
    );
  assert.deepEqual(g.index!.array, plain.index!.array);
  const pos = g.getAttribute("position"),
    surface = g.getAttribute("ao_gloss_mat");
  let painted = 0,
    feather = 0;
  for (let i = 0; i < pos.count; i++) {
    const p = point(pos.array, i);
    close(p.length(), 0.7, 0.00001);
    close(
      p.normalize().dot(point(g.getAttribute("normal").array, i)),
      1,
      0.00001,
    );
    close(surface.getX(i), 1);
    const blue = g.getAttribute("color").getZ(i);
    if (surface.getZ(i) === materials.mask) {
      assert.ok(blue >= 0.5 && p.z > 0.85);
      painted++;
    }
    if (blue > 0 && blue < 1) feather++;
  }
  assert.ok(painted > 0 && feather > 0);
});

test("SDF intersections trim remote surfaces and invalid sculpts cannot leak stale meshes", () => {
  const e = engine();
  const begin = () => e.sdf.begin([-1, -1, -1], [1, 1, 1], [36, 36, 36]);
  const g = begin()
    .capsule([-0.64, 0, 0], [0.64, 0, 0], 0.23, 0.23)
    .box([-0.45, 0, 0], [0.32, 0.33, 0.35], 0.04, {
      op: sdfOp.intersect,
      k: 0.05,
    })
    .extract();
  g.computeBoundingBox();
  close(g.boundingBox!.max.x, -0.13, 0.001);
  close(g.boundingBox!.min.x, -0.77, 0.001);
  assert.throws(() => e.sdf.extract());
  assert.throws(() => begin().extract(), /Empty/);
  assert.throws(
    () => begin().ellipsoid([0, 0, 0], [1.3, 0.5, 0.5]).extract(),
    /bounds/,
  );
  assert.throws(
    () => begin().capsule([0, 0, 0], [1, 1, 1], -1, 0.1),
    RangeError,
  );
  assert.throws(() => begin().box([0, 0, 0], [0.1, 0.2, 0.3], 0.4), RangeError);
  assert.throws(
    () => e.sdf.begin([-1, -1, -1], [1, 1, 1], [256, 256, 256]),
    RangeError,
  );
});
