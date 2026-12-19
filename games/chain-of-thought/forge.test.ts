import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { surface, tau, stud } from "./forge.ts";
import { kitsune } from "./kitsune.ts";
import { Parts } from "./models.ts";

test("a wrapped garment shades continuously while retaining its UV seam and hard ornaments", () => {
  const parts = new Parts();
  surface(parts, 0xcc3355, 12, 3, (u, v) => [Math.sin(u * tau), v, Math.cos(u * tau)]);
  stud(parts, 0xffcc11, 0, 0, 1, 0.1);
  const g = parts.mesh().geometry;
  const { normal, uv } = g.attributes;
  assert.equal(g.index?.count, 12 * 3 * 6 + 60);
  assert.equal(normal.count, 13 * 4 + 60);
  for (let i = 0; i < 52; i += 13) {
    assert.equal(uv.getX(i), 0);
    assert.equal(uv.getX(i + 12), 1);
    const left = new Vector3().fromBufferAttribute(normal, i);
    const right = new Vector3().fromBufferAttribute(normal, i + 12);
    assert.ok(left.dot(right) > 0.9999);
  }
});

test("Fox mask and eyes keep every facial target attached when indexed pieces are batched", () => {
  const mask = new Parts(),
    eyes = new Parts();
  kitsune(mask, eyes);
  for (const p of [mask, eyes]) {
    const pieces = p.pieces.slice();
    const g = p.mesh().geometry;
    const vertices = g.attributes.position.count;
    assert.ok(g.index && g.index.count > vertices);
    assert.equal(g.morphAttributes.position?.length, 3);
    let at = 0,
      vertex = 0;
    for (const part of pieces) {
      assert.ok(part.index);
      const n = part.attributes.position.count;
      for (const i of part.index.array) assert.equal(g.index.array[at++], vertex + i);
      for (const [i, target] of g.morphAttributes.position.entries()) {
        assert.equal(target.count, vertices);
        assert.deepEqual(
          target.array.subarray(vertex * 3, (vertex + n) * 3),
          part.morphAttributes.position![i].array,
        );
      }
      vertex += n;
    }
    assert.equal(at, g.index.count);
    assert.equal(vertex, vertices);
  }
});
