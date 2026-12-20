import assert from "node:assert/strict";
import test from "node:test";
import { impactTrack, warningPhase, type Mark } from "./combat-fx.ts";
import { fx, move, outcome } from "./sim.ts";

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

function mark(kind: number, target: number, start: number): Mark {
  return { kind, target, start, tick: 1, order: 0, x: 0, y: 0, id: 1, damage: 2, scroll: 0 };
}

test("Winter ink follows the keeper wound without full-screen paper inversion", () => {
  const track = impactTrack(false);
  const boss = mark(fx.shatter, -6, 1.15);
  track.queue([mark(fx.frost, 0, 1), mark(fx.shatter, -1, 1.1), boss], outcome.resonance);
  assert.equal(track.sample(1.1), undefined);
  boss.contact = { x: 1.2, y: -0.4, dx: 0, dy: 0 };
  const ink = track.sample(1.15)!;
  assert.equal(ink.mark, boss);
  assert.equal(ink.mark.contact, boss.contact);
  assert.equal(ink.tier, 3);
  assert.equal(ink.accent, "#46dcff");
  assert.equal(ink.paper, undefined);
  assert.ok(track.sample(1.38) !== undefined);
  assert.equal(track.sample(1.4)?.contactAlpha, 0);
  assert.ok((track.sample(1.4)?.tintAlpha ?? 1) <= 0.032);
  assert.equal(track.sample(1.78), undefined);
});

test("Photosafe impact cooldown prevents rapid strobing and honors reduced motion", () => {
  const track = impactTrack(false);
  track.queue([mark(fx.riposte, 1, 1.24)], 0);
  track.queue([mark(fx.bloom, 0, 1)], outcome.resonance);
  track.queue([mark(fx.parry, 1, 1.09)], 0);
  assert.equal(track.sample(1.095)?.style, "steel");
  // Rapid follow-ups inside the 700 ms photosafe cooldown do not strobe or invert.
  assert.equal(track.sample(1.1)?.style, "steel");
  assert.equal(track.sample(1.1)?.paper, undefined);
  assert.equal(track.sample(1.4), undefined);
  track.queue([mark(fx.finish, 1, 1.85)], 0);
  assert.equal(track.sample(1.85)?.tier, 1);
  const reduced = impactTrack(true);
  reduced.queue([mark(fx.break, -6, 1)], 0);
  assert.equal(reduced.sample(1), undefined);
});
