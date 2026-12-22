import { test } from "node:test";
import assert from "node:assert/strict";
import { gate } from "./sim.ts";
import { herald, portrait } from "./herald.ts";

test("challenge leaves the screen for combat and never steals the first warning", () => {
  const s = { tick: 100, stage: 5, travel: gate - 232, bossId: 4 };
  assert.equal(herald(s, undefined, true, false), undefined);
  s.travel += 7;
  const challenge = herald(s, undefined, true, false);
  assert.equal(challenge?.keeper, 4);
  s.travel = gate;
  s.tick += 34;
  assert.equal(herald(s, challenge, true, false), challenge);
  assert.equal(herald(s, challenge, false, false), undefined);
  s.tick += 6;
  assert.equal(herald(s, challenge, true, false), undefined);
});

test("victory follows actual impact and retains the defeated portrait on the next road", () => {
  const s = { tick: 42, stage: 9, travel: gate, bossId: 8 };
  assert.equal(herald(s, undefined, true, false), undefined);
  const victory = herald(s, undefined, true, true);
  assert.equal(victory?.victory, true);
  const next = { tick: 72, stage: 10, travel: 0, bossId: 1 };
  assert.equal(herald(next, victory, true, false)?.keeper, 8);
  next.tick = 42 + 72;
  assert.equal(herald(next, victory, true, false), undefined);
  assert.equal(portrait(8), "100% 100%");
  assert.equal(portrait(4), "50% 50%");
});
