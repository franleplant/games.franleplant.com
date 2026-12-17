import { strict as assert } from "node:assert";
import test from "node:test";
import { Game, idle, journey, restore } from "./engine.ts";
import { Frames, Motion } from "./motion.ts";
import { dist, pi, turn } from "./world.ts";

test("interpolated travel keeps ground contact and the same cadence at 30 to 144 Hz", () => {
  for (const rate of [30, 60, 90, 120, 144]) {
    const s = journey(15);
    const frames = new Frames();
    const a = new Motion(s.p, 0);
    let previous = s.p.z,
      elapsed = 0;
    for (let i = 0; i < rate; i++) {
      elapsed += 1 / rate;
      while (elapsed >= 1 / 60 - 1e-10) {
        frames.capture(s);
        s.p.z += 0.1;
        elapsed -= 1 / 60;
      }
      const p = frames.sample(s, elapsed * 60).p;
      if (i > 2) assert.ok(Math.abs(p.z - previous - 6 / rate) < 1e-9);
      previous = p.z;
      a.advance(p, 0, 1, 1 / rate);
      if (i > rate / 3) assert.ok(a.forward > 0.99);
    }
    assert.ok(Math.abs(a.travel * 2.18 - 5.9) < 1e-8);
    a.forward = 1;
    a.travel = 0.1;
    const start = a.step(0);
    a.travel += 0.23;
    const end = a.step(0);
    assert.equal(start.y + end.y, 0);
    assert.ok(Math.abs(start.z - end.z - 0.23 * 2.18) < 1e-8);
  }
});

test("facing takes the short way around, including a paused frame", () => {
  const p = journey(11).p;
  const a = new Motion(p, pi - 0.05);
  a.advance(p, -pi + 0.05, 1, 1 / 60);
  assert.ok(a.yaw > pi - 0.05 && a.yaw < pi + 0.05);
  const angle = a.yaw;
  a.advance(p, 0, 1, 0);
  assert.equal(turn(angle, a.yaw), 0);
});
test("manual strides accelerate on press and brake within a tenth of a unit, old saves resume still", () => {
  const s = journey(64);
  const g = new Game(s);
  const p = s.p;
  g.player({ x: 1, z: 0 }, 1 / 60);
  assert.ok(p.x > 0.03 && p.x < 0.08);
  for (let i = 0; i < 16; i++) g.player({ x: 1, z: 0 }, 1 / 60);
  const before = { ...p };
  for (let i = 0; i < 12; i++) g.player(idle, 1 / 60);
  assert.ok(dist(p, before) < 0.1);
  assert.equal(p.strideX, 0);
  const old = { ...p, strideX: undefined, strideZ: undefined };
  assert.deepEqual(restore({ ...s, p: old })?.p, p);
  const start = { ...p };
  for (let i = 0; i < 12; i++) g.player({ x: 0, z: -1, step: i === 0 }, 1 / 60);
  assert.ok(Math.abs(dist(start, p) - 3.8) < 1e-7);
});
