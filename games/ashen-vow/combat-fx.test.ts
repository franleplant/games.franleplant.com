import assert from "node:assert/strict";
import test from "node:test";
import { warningPhase } from "./combat-fx.ts";
import { move } from "./sim.ts";

test("The telegraph clock and ground markers converge on the impact tick", () => {
  const cast = { move: move.eclipse, tell: 60, windup: 60 };
  assert.equal(warningPhase(cast, 0).progress, 0);
  assert.equal(warningPhase({ ...cast, tell: 16 }, 0.99).urgent, false);
  assert.equal(warningPhase({ ...cast, tell: 15 }, 0).urgent, true);
  const last = { ...cast, tell: 1 };
  assert.ok(warningPhase(last, 0.9).closing < 1);
  assert.equal(warningPhase(last, 1).closing, 1);
  assert.equal(warningPhase(last, 1).progress, 1);
});
test("A frozen feint stays purple until the real lunge begins", () => {
  const windup = { move: move.feint, windup: 47, tell: 16 };
  assert.equal(warningPhase(windup, 0).feint, true);
  assert.equal(warningPhase(windup, 0.99).feint, true);
  assert.equal(warningPhase({ ...windup, tell: 15 }, 0).feint, false);
  assert.equal(warningPhase({ ...windup, tell: 8 }, 0.5).closing, 0.5);
});
