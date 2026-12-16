import { strict as assert } from "node:assert";
import test from "node:test";
import { levels } from "./levels.ts";
import { pond, moves, hop, hint, remaining } from "./puzzle.ts";

test("Lotus Leap clears every pond by following legal hints", () => {
  for (const map of levels) {
    const level = pond(map);
    assert.equal(level.tiles.length, level.width * level.height, map);
    assert.equal(map.split("F").length, 2, map);
    assert.equal(map.split("L").length, 2, map);
    let state = level.start;
    while (state.at !== level.goal) {
      const next = hint(level, state);
      assert.ok(next !== undefined, map);
      assert.ok(moves(level, state).includes(next), map);
      const count = remaining(state);
      state = hop(state, next);
      assert.equal(remaining(state), count - 1, map);
    }
    assert.equal(remaining(state), 0, map);
  }
});

test("Lotus Leap can cross gaps but cannot skip a pad or land on the lotus early", () => {
  const level = pond("F..ooL");
  assert.deepEqual(moves(level, level.start), [undefined, 3, undefined, undefined]);
  const blocked = pond("FLo");
  assert.equal(moves(blocked, blocked.start)[1], undefined);
  assert.equal(hint(blocked, blocked.start), undefined);
});

test("Lotus Leap preserves the first visit to gold and enforces violet exits", () => {
  const level = pond("F2↓/Loo");
  const onGold = hop(level.start, 1);
  const onViolet = hop(onGold, 2);
  assert.equal(onGold.pads[1], 2);
  assert.equal(onViolet.pads[1], 1);
  assert.deepEqual(moves(level, onViolet), [undefined, undefined, 5, undefined]);
});
