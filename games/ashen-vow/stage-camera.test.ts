import test from "node:test";
import assert from "node:assert/strict";
import { cameraMove, framing } from "./stage-camera.ts";
import type { Mark } from "./combat-fx.ts";
import { fx, gate } from "./sim.ts";

const kill: Mark = {
  kind: fx.riposte,
  x: 431,
  target: -6,
  damage: 1,
  id: 1,
  start: 2.2,
  y: -0.53,
  scroll: 0,
  tick: 2,
  order: 0,
};
test("Keeper finish pushes in on contact, holds the collapse and clears before the next road", () => {
  const at = (t: number) => cameraMove(t, gate, [kill], [], false, false);
  const base = at(2);
  assert.equal(base.shade, 0);
  assert.equal(base.shake, 0);
  assert.ok(at(2.2).shake > 0);
  assert.ok(at(2.45).zoom > base.zoom + 0.3);
  assert.equal(at(2.45).zoom, at(2.53).zoom);
  assert.equal(at(3).zoom, base.zoom);
});
test("The camera keeps the hero, ground and warning marker in frame across aspect ratios", () => {
  for (const portrait of [true, false]) {
    const shot = cameraMove(2.451, gate, [kill], [], portrait, false);
    const hero = portrait ? 0.212 : 0.218;
    for (const right of [0.58, 0.72, 0.88, 0.934, 0.977]) {
      const { zoom, shift, lift } = framing(shot, hero, right, 0.66, 0.207);
      assert.ok(shift <= 0 && shift + zoom >= 1);
      assert.ok(hero * zoom + shift >= 0.127);
      assert.ok(right * zoom + shift <= 0.979);
      assert.ok(0.66 * zoom + lift < 0.715);
    }
  }
});
test("Reduced motion disables camera moves and impulses even during a signature finish", () => {
  const shot = cameraMove(
    2.2,
    gate,
    [kill],
    [{ kind: fx.frost, start: 2, end: 0, crest: 0, lift: 0 }],
    true,
    true,
  );
  assert.equal(shot.shake, 0);
  assert.equal(shot.zoom, 1);
});
