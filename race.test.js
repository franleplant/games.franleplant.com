import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, courses, createRace } from "./src/race.js";

const idle = { x: 0, y: 0, boost: false };
const timestep = 1 / 120;
function steer(delta, velocity) {
  const remaining = delta - velocity / 11;
  return Math.abs(remaining) > 0.32 ? Math.sign(remaining) : 0;
}
for (const [index, course] of courses.entries()) {
  test(course.name + " can be flown through every center using the normal controls", () => {
    const race = createRace(index);
    for (let frame = 0; frame < 60 / timestep && race.stage < course.count; frame++) {
      const gate = race.gates[race.stage];
      advance(
        race,
        {
          x: steer(gate.x - race.pos.x, race.vx),
          y: steer(gate.y - race.pos.y, race.vy),
          boost: true,
        },
        timestep,
      );
    }
    assert.equal(race.stage, course.count);
    assert.equal(race.longest, course.count);
    assert.equal(race.perfect, course.count);
    assert.equal(race.penalty, 0);
    assert.ok(race.elapsed <= race.targets[0]);
  });
}
test("A miss costs three seconds and ends the streak", () => {
  const race = createRace(0);
  for (let n = 0; n < 7 / timestep && race.stage < 2; n++) advance(race, idle, timestep);
  assert.equal(race.stage, 2);
  assert.equal(race.hits, 1);
  assert.equal(race.perfect, 1);
  assert.equal(race.streak, 0);
  assert.equal(race.longest, 1);
  assert.equal(race.penalty, 3);
});
test("Empty boost recharges while cruising and a new flight starts with a full charge", () => {
  const race = createRace(0);
  for (let n = 0; n < 7 / timestep; n++) advance(race, { ...idle, boost: true }, timestep);
  assert.equal(race.boosting, false);
  const low = race.boost;
  for (let n = 0; n < 1 / timestep; n++) advance(race, idle, timestep);
  assert.ok(race.boost > low && race.boost < 1);
  assert.equal(createRace(0).boost, 1);
});

test("The course list becomes faster and more precise without changing the original three tracks", () => {
  assert.equal(courses.length, 9);
  assert.deepEqual(
    courses.slice(0, 3).map((c) => c.seed),
    [98, 474, 85],
  );
  for (let n = 1; n < courses.length; n++) {
    assert.ok(courses[n].radius < courses[n - 1].radius);
    assert.ok(courses[n].space / courses[n].base < courses[n - 1].space / courses[n - 1].base);
    assert.ok(courses[n].count > courses[n - 1].count);
  }
});

test("Blue gates move on race time and reset on a retry", () => {
  const r = createRace(8);
  const initial = r.gates.map((g) => g.clone());
  for (let i = 0; i < 60; i++) advance(r, idle, timestep);
  assert.deepEqual(r.gates[0], initial[0]);
  assert.notDeepEqual(r.gates[1], initial[1]);
  assert.deepEqual(createRace(8).gates, initial);
});

test("All moving rings stay inside the flight corridor", () => {
  for (const [i, c] of courses.entries()) {
    if (!c.motion) continue;
    const race = createRace(i);
    const [dx, dy] = c.motion;
    for (const g of race.course.route.slice(1)) {
      assert.ok(Math.abs(g[0]) + dx <= 35);
      assert.ok(g[1] - dy >= 12.2 && g[1] + dy <= 48);
    }
  }
});
