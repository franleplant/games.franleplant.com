import assert from "node:assert/strict";
import test from "node:test";
import { moonRadius, spellFlight } from "./overlays.ts";
import { move } from "./sim.ts";

test("An immediate Blood Moon checkpoint can be painted on any pulse phase", () => {
  for (let clock = 0; clock <= 10; clock += 0.01) {
    assert.equal(moonRadius(0, clock), 0);
    assert.ok(moonRadius(0.001, clock) > 0);
    assert.ok(moonRadius(1, clock) > 0.4);
  }
});

test("Every new spell releases on its simulation tick and reaches the player on impact", () => {
  for (const [spell, frames] of [
    [move.snipe, 13],
    [move.brace, 13],
    [move.hex, 23],
    [move.roots, 27],
    [move.blink, 9],
    [move.toll, 23],
    [move.blizzard, 21],
    [move.mirror, 20],
    [move.eclipse, 21],
    [move.crossfire, 24],
    [move.ritual, 17],
  ]) {
    assert.equal(spellFlight(spell, frames + 1), 0);
    assert.equal(spellFlight(spell, frames), 0);
    assert.equal(spellFlight(spell, frames / 2), 0.5);
    assert.ok(spellFlight(spell, 0.05) < 1);
    assert.equal(spellFlight(spell, 0), 1);
  }
});
