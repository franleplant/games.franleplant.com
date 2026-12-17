import { test } from "node:test";
import assert from "node:assert/strict";
import { TouchBoost } from "./boost.ts";

test("A double tap gives a single burst even if released before the next frame", () => {
  const turbo = new TouchBoost();
  turbo.down(0, 90, 120);
  turbo.up(65, 90, 120);
  assert.equal(turbo.read(0.1), false);
  turbo.down(260, 101, 124);
  turbo.up(340, 101, 124);
  assert.equal(turbo.read(0.7), true);
  assert.equal(turbo.read(0.4), true);
  assert.equal(turbo.read(0.1), false);
  turbo.down(415, 90, 120);
  assert.equal(turbo.read(0.1), false);
});

test("Tapping the lightning button between steering touches prevents a false double tap", () => {
  const turbo = new TouchBoost();
  turbo.down(0, 100, 200);
  turbo.up(85, 100, 200);
  turbo.burst();
  turbo.down(255, 98, 204);
  assert.ok(turbo.read(1.1));
  assert.equal(turbo.read(0), false);
});

test("Hold and steer on the second tap for extended boost, cancel clears all state", () => {
  const turbo = new TouchBoost();
  turbo.down(20, 310, 62);
  turbo.up(180, 309, 61);
  turbo.down(450, 303, 65);
  turbo.move(160, 212);
  assert.ok(turbo.read(1.3));
  assert.ok(turbo.read(0.1));
  turbo.up(1920, 160, 212);
  assert.equal(turbo.read(0), false);
  turbo.burst();
  turbo.reset();
  assert.equal(turbo.read(0.1), false);
});

test("Ordinary steering, a long hold, distant taps and canceled touches never arm boost", () => {
  for (const kind of ["drag", "hold", "far", "late", "cancel"]) {
    const turbo = new TouchBoost();
    turbo.down(0, 50, 50);
    if (kind === "drag") turbo.move(50, 115);
    turbo.up(kind === "hold" ? 340 : 100, 50, 50);
    if (kind === "cancel") turbo.reset();
    turbo.down(kind === "late" ? 630 : 395, kind === "far" ? 125 : 52, 51);
    assert.equal(turbo.read(0.03), false, kind);
  }
});
