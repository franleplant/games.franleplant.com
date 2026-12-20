import { test } from "node:test";
import assert from "node:assert/strict";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { pack } from "../../tools/cot-sculpt.ts";
import { fox, ronin } from "./masks-sculpt.ts";
import { lid, porcelain } from "./porcelain.ts";
import { sculpture } from "./sculpt.ts";
import { Parts } from "./models.ts";
import { firebird } from "./ronin.ts";
import { kitsune } from "./kitsune.ts";

test("sculpt packing preserves winding, trims unused points and round-trips signed deltas", () => {
  const g = sculpture(
    pack(
      [
        0.12345, 0.16, -0.01, 0.427, 0.3888, -0.227, -0.1, -0.275, 0.177, 0.42, 0.33, 0.53, 1, 2,
        3,
      ],
      [2, 1, 0, 2, 0, 3],
    ),
  );
  assert.equal(g.attributes.position.count, 4);
  assert.deepEqual([...g.index!.array], [0, 1, 2, 0, 2, 3]);
  const p = g.attributes.position;
  assert.ok(Math.abs(p.getX(0) + 0.1) <= 1 / 32768);
  assert.ok(Math.abs(p.getZ(1) + 0.227) <= 1 / 32768);
  assert.ok(Math.abs(p.getY(2) - 0.16) <= 1 / 32768);
  assert.throws(() => pack([0, 0, 0], [0, 1, 2]), /index/);
  assert.throws(() => sculpture("gQ=="), /sculpt/);
});

test("both mask exports have real orbital apertures, a raised ridge and fitted temples", () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide });
  for (const data of [fox, ronin]) {
    const g = sculpture(data);
    const mask = new Mesh(g, mat);
    const depth = (x: number, y: number) => {
      const ray = new Raycaster(new Vector3(x, y, 1), new Vector3(0, 0, -1));
      return ray.intersectObject(mask, false)[0]?.point.z;
    };
    for (const side of [-1, 1]) {
      assert.equal(depth(0.081 * side, data === fox ? 0.038 : 0.023), undefined);
      assert.ok(depth(0.086 * side, 0.123) > 0.16);
      assert.ok(depth(0.173 * side, 0.012) > 0.09);
    }
    assert.ok(depth(0, -0.078) > 0.321 && depth(0, -0.078) < 0.395);
    assert.ok(g.attributes.normal.array.every(Number.isFinite));
  }
});

test("the bill curls below the upper jaw and both cheeks return into the fox muzzle", () => {
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const bird = new Mesh(sculpture(ronin), material);
  const canine = new Mesh(sculpture(fox), material);
  const front = (mask: Mesh, x: number, y: number) => {
    const ray = new Raycaster(new Vector3(x, y, 1), new Vector3(0, 0, -1));
    return ray.intersectObject(mask, false)[0]?.point.z;
  };
  const hook = front(bird, 0, -0.165);
  assert.ok(hook > 0.33 && hook - front(bird, 0, -0.18) > 0.1);
  for (const side of [-1, 1]) {
    const ridge = front(canine, 0.128 * side, -0.012);
    const returnPlane = front(canine, 0.112 * side, -0.054);
    assert.ok(ridge - returnPlane > 0.025 && ridge - returnPlane < 0.055);
  }
});

test("the Fox's nose stays smooth across its UV split through the snarl", () => {
  const parts = new Parts();
  kitsune(parts, new Parts());
  const face = parts.mesh().geometry;
  const pos = face.attributes.position;
  for (const normals of [face.attributes.normal, face.morphAttributes.normal![1]]) {
    const seam = new Map<number, Vector3>();
    let paired = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) > 1e-6 || pos.getZ(i) < 0.364) continue;
      const y = pos.getY(i);
      const n = new Vector3().fromBufferAttribute(normals, i);
      const other = seam.get(y);
      if (other) {
        assert.ok(other.dot(n) > 0.99999);
        paired++;
      }
      seam.set(y, n);
    }
    assert.ok(paired >= 3);
  }
});

test("Blender frown and snarl carry the inlay along the carved brow", () => {
  for (const canine of [false, true]) {
    const p = new Parts();
    const { paint, conform } = porcelain(p, canine, 0xffffff);
    paint(1, 0xb11022, [0.072, 0.1, 0.093, 0.115, 0.11, 0.123], 0.005);
    const [mask, inlay] = p.pieces;
    const deformed = conform(mask),
      painted = conform(inlay);
    for (const [g, shape] of [
      [mask, deformed],
      [inlay, painted],
    ] as const) {
      const rest = g.attributes.position;
      let drop = 0;
      for (let j = 0; j < rest.count; j++) {
        if (
          rest.getX(j) > 0.068 &&
          rest.getX(j) < 0.12 &&
          rest.getY(j) > 0.076 &&
          rest.getY(j) < 0.14
        )
          drop = Math.max(drop, rest.getY(j) - shape.getY(j));
      }
      assert.ok(drop > 0.004 && drop < 0.021);
      assert.ok(shape.array.every(Number.isFinite));
    }
  }
});

const suit = {
  hero: true,
  fox: false,
  guard: false,
  god: false,
  mirror: false,
  shell: 0xffffff,
  trim: 0xf00,
  silk: 0xd00,
};

test("each pupil sits on the continuous lens and withdraws into the socket on a blink", () => {
  for (const canine of [true, false]) {
    const eyes = new Parts();
    if (canine) kitsune(new Parts(), eyes);
    else firebird(new Parts(), eyes, new Parts(), suit);
    const mesh = eyes.mesh(true);
    const { position } = mesh.geometry.attributes;
    const closed = mesh.geometry.morphAttributes.position![0];
    for (const side of [-1, 1]) {
      // Probe just off the vertical meridian to avoid shared triangle edges.
      const origin = new Vector3(0.08213 * side, lid(0.081, canine) + 0.00247, 1);
      const ray = new Raycaster(origin, new Vector3(0, 0, -1));
      const hits = ray.intersectObject(mesh, false);
      assert.equal(hits.length, 1, "pupil or highlight protrudes in front of lens");
      assert.ok(hits[0].point.z > 0.187 && hits[0].point.z < 0.201);
    }
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(position.getX(i));
      assert.ok(Math.abs(closed.getY(i) - lid(x, canine)) < 1e-6);
      assert.ok(closed.getZ(i) < position.getZ(i));
    }
  }
});

test("the snarl opens the lower jaw while the Ronin aperture closes on a blink", () => {
  const face = new Parts(),
    lit = new Parts();
  kitsune(face, lit);
  const mask = face.mesh().geometry;
  const base = mask.attributes.position;
  const snarl = mask.morphAttributes.position![1];
  assert.equal(mask.morphAttributes.normal![1].count, base.count);
  assert.ok(mask.morphAttributes.normal![1].array.every(Number.isFinite));
  let excursion = 0;
  for (let i = 0; i < base.count; i++)
    if (base.getZ(i) > 0.19 && base.getY(i) < -0.15)
      excursion = Math.max(excursion, base.getY(i) - snarl.getY(i));
  assert.ok(excursion > 0.022);
  const eyes = new Parts();
  firebird(new Parts(), eyes, new Parts(), suit);
  const lamp = eyes.mesh().geometry;
  const closed = lamp.morphAttributes.position![0];
  assert.equal(closed.count, lamp.attributes.position.count);
  let shift = 0;
  for (let i = 0; i < closed.count; i++)
    shift = Math.max(shift, Math.abs(lamp.attributes.position.getY(i) - closed.getY(i)));
  assert.ok(shift > 0.015);
});

test("bound hair reaches the opening in the ronin's hat", () => {
  const hair = new Parts();
  firebird(new Parts(), new Parts(), hair, suit);
  const knot = hair.mesh();
  for (const y of [0.28, 0.31, 0.35, 0.385]) {
    const ray = new Raycaster(new Vector3(0, y, 1), new Vector3(0, 0, -1));
    const hits = ray.intersectObject(knot);
    assert.ok(hits.some((h) => h.point.z > 0.035 && h.point.z < 0.1));
  }
});
