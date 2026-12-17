import test from "node:test";
import assert from "node:assert/strict";
import { Flight, fresh, neutral } from "./sim.ts";
import { flightState, recoverFlight } from "./flight-save.ts";

test("a restored missile tracks the live ship and a held targeting button is released", () => {
  const base = fresh();
  const first = new Flight(base);
  const target = first.add("wing", 1, 1, 80, 2);
  first.add("mirror", 6, 0, 120, 4);
  first.add("box", 1, 1, 70, 1);
  first.missiles.push({ x: 0, y: 0, z: 1, age: 0, target, damage: 20 });
  first.painting = true;
  first.locks.push(target);
  const saved = JSON.parse(JSON.stringify(flightState(first)));
  const second = recoverFlight(saved, base);
  assert.ok(second);
  assert.equal(second.missiles[0].target, second.actors[0]);
  assert.equal(second.painting, false);
  assert.equal(second.locks.length, 0);
  first.locks = [];
  first.painting = false;
  for (let i = 0; i < 70; i++) {
    first.step(1 / 90, neutral());
    second.step(1 / 90, neutral());
  }
  assert.deepEqual(flightState(first), flightState(second));
});
test("a bad ship or a later chapter cannot replace the campaign checkpoint", () => {
  const base = fresh(),
    f = new Flight(base);
  f.add("wing", 1, 1, 80, 2);
  const d = JSON.parse(JSON.stringify(flightState(f)));
  assert.equal(recoverFlight(d, { ...base, chapter: 1 }), undefined);
  d.actors[0].type = "corrupt";
  assert.equal(recoverFlight(d, base), undefined);
});
