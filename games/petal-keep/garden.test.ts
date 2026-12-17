import { strict as assert } from "node:assert";
import test from "node:test";
import { Garden, Trail, dist, stages, validPlan, type Kind } from "./garden.ts";

function wave(game: Garden, gustAt = Infinity) {
  assert.ok(game.start());
  let steps = 0;
  while (game.phase === "battle") {
    game.step(1 / 60);
    assert.ok(steps++ < 60 * 120, "Wave should finish");
    if (game.ready && game.enemies.some((b) => b.distance / game.trail.length > gustAt)) game.gust();
  }
}
test("Petal Keep trails stay continuous, clear of planting plots and reachable by flowers", () => {
  for (const map of stages) {
    const trail = new Trail(map.waypoints);
    assert.deepEqual(trail.point(0), map.waypoints[0]);
    assert.ok(dist(trail.point(trail.length), map.waypoints.at(-1)!) < 1e-9);
    const points = Array.from({ length: 1000 }, (_, i) => trail.point((i * trail.length) / 1000));
    assert.ok(points.every((p, i) => !i || dist(p, points[i - 1]) < 0.04));
    for (const plot of map.plots) {
      const nearest = Math.min(...points.map((p) => dist(p, plot)));
      assert.ok(nearest > 1.24 && nearest < 2.85);
    }
  }
});
test("Petal Keep validates saves and deep-copies state at the checkpoint", () => {
  const game = new Garden(1);
  game.buy(2, { kind: 0, tier: 0 });
  const state = game.state;
  assert.ok(validPlan(JSON.parse(JSON.stringify(state))));
  for (const bad of [
    null,
    "",
    {},
    { ...state, stage: -1 },
    { ...state, wave: 0 },
    { ...state, cash: NaN },
    { ...state, health: 0 },
    { ...state, beds: [] },
    { ...state, beds: state.beds.map(() => ({ kind: 0, tier: 5 })) },
  ])
    assert.ok(!validPlan(bad));
  const resumed = new Garden(1, state);
  wave(resumed);
  assert.equal(state.wave, 1);
  assert.equal(state.cash, 70);
  assert.equal(resumed.state.wave, 2);
});
test("Petal Keep rejects overspending, invalid upgrades and empty waves", () => {
  const g = new Garden();
  assert.equal(g.start(), false);
  assert.equal(g.buy(0, { kind: 1, tier: 2 }), false);
  assert.ok(g.buy(3, { kind: 0, tier: 0 }));
  assert.equal(g.buy(3, { kind: 2, tier: 1 }), false);
  assert.equal(g.buy(3, { kind: 0, tier: 2 }), false);
  assert.ok(g.buy(3, { kind: 0, tier: 1 }));
  assert.equal(g.state.cash, 0);
  assert.ok(g.sell(3));
  assert.equal(g.state.cash, 96);
  assert.equal(g.sell(3), false);
});
test("Selling the last flower cannot strand a garden without enough coins to play", () => {
  const game = new Garden();
  game.state.cash = 50;
  game.buy(0, { kind: 0, tier: 0 });
  assert.equal(game.sell(0), false);
  assert.ok(game.start());
});
test("Petal Keep pollination requires mixed neighbors and applies to each", () => {
  const g = new Garden();
  g.state.cash = 500;
  g.buy(3, { kind: 1, tier: 0 });
  g.buy(2, { kind: 1, tier: 0 });
  g.buy(6, { kind: 2, tier: 0 });
  assert.ok(!g.linked(3) && !g.linked(6));
  g.sell(2);
  g.buy(2, { kind: 0, tier: 0 });
  assert.ok(g.linked(3) && g.linked(2) && !g.linked(6));
});
test("Petal Keep gust pushes active enemies only once per wave", () => {
  const g = new Garden();
  g.buy(6, { kind: 0, tier: 0 });
  assert.ok(!g.gust());
  g.start();
  assert.ok(!g.gust());
  for (let i = 0; i < 90; i++) g.step(1 / 60);
  const b = g.enemies[0],
    from = b.distance;
  assert.ok(g.gust());
  g.step(1 / 60);
  assert.ok(b.distance < from);
  assert.ok(!g.gust());
  while (g.phase === "battle") g.step(1 / 60);
  assert.ok(g.ready);
});
test("Petal Keep defeat freezes play and permits a fresh attempt", () => {
  const g = new Garden();
  g.state.health = 1;
  g.buy(1, { kind: 0, tier: 0 });
  const retry = structuredClone(g.state);
  wave(g);
  assert.equal(g.phase, "lost");
  assert.equal(g.state.health, 0);
  assert.ok(!g.sell(1) && !g.start());
  const copy = new Garden(0, retry);
  copy.buy(3, { kind: 2, tier: 0 });
  wave(copy);
  assert.equal(copy.state.wave, 2);
});
test("All Petal Keep gardens can earn three stars from a fresh start and enter endless", () => {
  for (const [stage, map] of stages.entries()) {
    const game = new Garden(stage);
    // [plot, choice] pairs. Choices 0-2 plant and 3-4 specialize.
    const plan =
      stage < 2
        ? [
            [3, 2, 2, 0],
            [5, 1],
            [3, 4],
            [5, 4],
            [2, 3, 6, 2],
            [6, 4, 4, 0],
            [1, 0, 4, 3],
          ]
        : [
            [2, 1, 1, 0],
            [3, 0],
            [3, 4],
            [5, 2, 4, 1],
            [1, 3, 4, 3],
            [6, 1, 7, 2],
            [8, 2, 8, 3],
            [7, 3, 5, 4, 0, 0],
          ];
    let queue: number[] = [];
    for (let i = 0; i < map.waves; i++) {
      queue = queue.concat(plan[i]);
      while (queue.length) {
        const [plot, n] = queue;
        const kind = n < 3 ? (n as Kind) : game.state.beds[plot]!.kind;
        const tier = n < 3 ? 0 : ((n - 2) as Kind);
        if (!game.buy(plot, { kind, tier })) break;
        queue.splice(0, 2);
      }
      wave(game, stage === 2 ? 0.65 : 0.68);
    }
    assert.equal(game.phase, "won", map.name);
    assert.equal(game.stars, 3, map.name);
    game.continue();
    assert.equal(game.state.wave, map.waves + 1);
    assert.ok(game.endless);
    wave(game);
    assert.ok(["lost", "plan"].includes(game.phase));
  }
});
