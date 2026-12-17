import { test } from "node:test";
import assert from "node:assert/strict";
import { holes } from "./courses.ts";
import { spawn, launch, step, course, surface, preview } from "./physics.ts";
import type { Ball, Course, Shot, Hit } from "./physics.ts";
import { load, finish, merge, total, stars } from "./progress.ts";

function play(c: Course, b: Ball, s: Shot) {
  const hits: Hit[] = [];
  launch(b, s);
  while (b.status === "rolling") {
    step(c, b, (e) => hits.push(e));
    assert.ok(b.time < 9.1 && Number.isFinite(b.x + b.y + b.z));
  }
  return hits;
}
// World angle in radians, normalized power, and whether to chip.
const routes = [
  [[0.244979, 0.727656, 0]],
  [
    [1.047198, 1, 0],
    [0.451769, 0.260159, 0],
  ],
  [
    [-0.785398, 0.9, 0],
    [-0.693892, 0.300239, 0],
  ],
  [
    [0.1309, 0.9, 1],
    [1.830687, 0.42467, 0],
  ],
  [
    [0.261799, 1, 1],
    [-1.95623, 0.336467, 0],
  ],
  [
    [0.1309, 1, 1],
    [1.262401, 0.43539, 0],
  ],
  [
    [-0.785398, 0.95, 0],
    [2.225386, 0.327314, 0],
  ],
  [
    [0.785398, 1, 1],
    [-1.047198, 0.85, 1],
  ],
  [[-3.141593, 1, 0]],
  [
    [0.523599, 1, 1],
    [-2.617994, 0.85, 0],
  ],
  [
    [-0.523599, 1, 1],
    [1.439897, 0.7, 1],
  ],
  [
    [-0.654498, 0.95, 1],
    [0.392699, 0.9, 1],
    [-1.832596, 0.95, 0],
  ],
];
for (const [i, hole] of holes.entries()) {
  test(
    "Orbit Putt · " + hole.name + " is solvable with its star within par",
    () => {
      const c = course(hole);
      const b = spawn(hole);
      for (const [angle, power, chip] of routes[i]) {
        assert.equal(b.status, "ready");
        assert.equal(b.y, surface(hole, b.x, b.z));
        play(c, b, { angle, power, chip: !!chip });
      }
      assert.equal(b.status, "sunk");
      assert.equal(b.token, true);
      assert.ok(routes[i].length <= hole.par);
    },
  );
}
test("The shot guide follows the same bank as the ball without mutating the start", () => {
  const c = course(holes[0]),
    b = spawn(c.hole);
  const shot = { angle: Math.PI / 2, power: 0.53, chip: false };
  const { end } = preview(c, b, shot);
  assert.deepEqual(b, spawn(c.hole));
  assert.ok(play(c, b, shot).includes("rail"));
  assert.deepEqual(end, b);
});
test("A short chip falls in space and a long chip reaches an elevated green", () => {
  const c = course(holes[5]);
  const b = spawn(c.hole);
  play(c, b, { angle: 0, power: 0.65, chip: true });
  assert.equal(b.status, "lost");
  const next = spawn(c.hole);
  const shot = { angle: 0.13, power: 1, chip: true };
  const prediction = preview(c, next, shot);
  assert.equal(prediction.landing?.y, c.goal);
  assert.ok(play(c, next, shot).includes("bounce"));
  assert.equal(next.y, c.goal);
});
test("A portal transfers momentum once per entry and the cup rejects fast passes", () => {
  const c = course(holes[8]);
  const b = spawn(c.hole);
  assert.equal(
    play(c, b, { angle: 0, power: 0.62, chip: false }).filter(
      (h) => h === "warp",
    ).length,
    1,
  );
  assert.equal(b.y, c.goal);
  const tee = course(holes[0]);
  assert.ok(
    play(tee, spawn(tee.hole), {
      angle: Math.atan2(2.5, 10),
      power: 1,
      chip: false,
    }).includes("fast"),
  );
});
test("An older tab can change sound without erasing scores, tokens or the ball", () => {
  const tab = load(null);
  finish(tab, 0, 2, true);
  tab.muted = true;
  const latest = load(null);
  finish(latest, 0, 1, false);
  finish(latest, 1, 3, true);
  latest.style = 1;
  const saved = merge(tab, latest, "muted");
  assert.equal(saved.muted, true);
  assert.equal(saved.style, 1);
  assert.deepEqual(saved.bests.slice(0, 2), [1, 3]);
  assert.deepEqual(saved.tokens.slice(0, 2), [true, true]);
  assert.deepEqual(load("broken"), load(null));
});

test("Personal bests and the star persist independently across replays", () => {
  const scores = load(null);
  finish(scores, 0, 4, true);
  assert.equal(stars(scores, 0), 2);
  assert.equal(finish(scores, 0, 1, false), true);
  finish(scores, 0, 5, false);
  assert.equal(scores.bests[0], 1);
  assert.equal(total(scores), 3);
  assert.deepEqual(load(JSON.stringify(scores)), scores);
});
