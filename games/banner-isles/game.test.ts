import assert from "node:assert/strict";
import test from "node:test";
import { ordersFor } from "./captain.ts";
import {
  actions,
  canSail,
  charts,
  choices,
  next,
  rounds,
  sail,
  score,
  start,
  winner,
} from "./game.ts";

const bay = charts[0];
test("Banner Isles routes are bidirectional and all islands are reachable", () => {
  for (const map of charts) {
    const visited = new Set([0]);
    for (const id of visited) {
      for (const dest of map.links[id]) {
        assert.notEqual(dest, id);
        assert(map.links[dest].includes(id));
        visited.add(dest);
      }
    }
    assert.equal(visited.size, map.initial.length);
    assert.deepEqual(score(start(map), 1), score(start(map), 2));
  }
});
test("Sailing reserves a guard, requires a strict majority and locks the captured island", () => {
  const state = start(bay);
  assert(!canSail(bay, state, 0, 3));
  assert(!canSail(bay, state, 1, 4));
  const landing = sail(bay, state, { from: 0, to: 4 });
  assert.equal(landing.islands[0].ships, 1);
  assert.equal(landing.islands[4].ships, 3);
  assert.equal(landing.islands[4].owner, 1);
  assert(!canSail(bay, landing, 4, 7));
  assert.equal(state.islands[0].ships, 8);
  assert.equal(state.islands[4].owner, 0);
});
test("An ally can relay a reinforcement in the same turn", () => {
  const first = sail(bay, start(bay), { from: 0, to: 1 });
  assert.equal(first.islands[1].ships, 12);
  const last = sail(bay, first, { from: 1, to: 4 });
  assert.equal(last.islands[4].ships, 7);
  assert.equal(last.moves, actions);
  assert.deepEqual(choices(bay, last), []);
});
test("Growth starts in round two and never reduces a combined fleet", () => {
  const red = next(start(bay));
  assert.deepEqual(red.islands, bay.initial);
  const blue = next(red);
  assert.equal(blue.islands[0].ships, 10);
  assert.equal(blue.islands[1].ships, 6);
  const reinforced = sail(bay, blue, { from: 0, to: 1 });
  const later = next(next(reinforced));
  assert.equal(later.islands[1].ships, 15);
  assert.equal(later.islands[0].ships, 3);
});
test("A castle decides the match immediately, otherwise islands then ships decide after red's last turn", () => {
  const landing = { ...start(bay), islands: bay.initial.slice() };
  landing.islands[11] = { ...landing.islands[11], owner: 1, ships: 10 };
  const win = sail(bay, landing, { from: 11, to: 15 });
  assert.equal(winner(win), 1);
  const last = next({ ...start(bay), round: rounds });
  assert.equal(winner(last), null);
  assert.equal(winner({ ...start(bay), round: rounds + 1 }), 0);
  assert.equal(winner(next(last)), 2);
  assert.equal(winner({ ...landing, round: rounds + 1 }), 1);
});
test("All three rival captains issue legal orders on every chart", () => {
  for (const map of charts) {
    for (const level of [0, 1, 2]) {
      let state = next(start(map));
      const plan = ordersFor(map, state, level, () => 0.5);
      assert(plan.length > 0 && plan.length <= actions);
      for (const move of plan) state = sail(map, state, move);
      assert.equal(state.moves, plan.length);
    }
  }
});
