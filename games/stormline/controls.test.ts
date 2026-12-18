import assert from "node:assert/strict";
import test from "node:test";
import { stick } from "./controls.ts";

test("portrait movement rotates with the ocean and diagonals have no speed advantage", () => {
  assert.deepEqual(stick(0, 0, true), { x: 0, y: 0 });
  assert.deepEqual(stick(1, 0, true), { x: 0, y: -1 });
  assert.deepEqual(stick(0, -1, false), { x: 0, y: -1 });
  const { x, y } = stick(1, 1, false);
  assert.ok(Math.abs(1 - Math.hypot(x, y)) < 1e-9);
  assert.deepEqual(stick(0.06, 0.05, false, 0.1), { x: 0, y: 0 });
  assert.equal(stick(0.6, 0, false, 0.2).x.toFixed(2), "0.50");
});
