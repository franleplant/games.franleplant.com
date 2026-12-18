import assert from "node:assert/strict";
import test from "node:test";
import { Actions, analog, floatingStick, preferences, readPad, steering } from "./controls.ts";
import { javascript, reset, F } from "./sim.ts";

test("A long drag moves the stick base and a short reversal changes direction", () => {
  const right = floatingStick(330, 90, 40, 90, 44);
  assert.equal(right.x, 1);
  assert.equal(right.cx, 286);
  assert.ok(floatingStick(271, 90, right.cx, right.cy, 44).x < 0);
  assert.deepEqual(analog(0.08, -0.04, 0.16), { x: 0, y: 0 });
  const d = analog(1, 1, 0);
  assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-8);
});

test("Mouse steering settles near the target without drift, and pitch can be inverted", () => {
  const engine = javascript(),
    f = engine.data;
  reset(f, 2048);
  const opts = preferences();
  for (const invert of [0, 1]) {
    opts.pitch = invert;
    for (let i = 0; i < 60; i++) {
      const { dx, dy } = steering(f, 0.75, 0.8, true, opts, false);
      engine.step(2048, dx, dy, 0, -1);
    }
    assert.ok(Math.abs(f[F.x] - 870) < 8);
    assert.ok(Math.abs(f[F.y] - (invert ? -480 : 480)) < 8);
    assert.equal(f[F.vx], 0);
    assert.equal(f[F.vy], 0);
  }
});

test("Keyboard braking and precision keep a tap controllable", () => {
  const engine = javascript(),
    f = engine.data;
  reset(f, 2048);
  for (let i = 0; i < 22; i++) {
    const { dx, dy } = steering(f, i < 12 ? 1 : 0, 0, false, preferences(), false);
    engine.step(2048, dx, dy, 0, -1);
    if (i === 11) assert.ok(f[F.vx] > 30);
  }
  assert.ok(f[F.x] < 375);
  assert.equal(f[F.vx], 0);
  assert.equal(steering(f, 1, 0, false, preferences(), true).dx, 42);
});

test("Flight actions accept an early tap, fire once and expire independently", () => {
  const a = new Actions();
  a.queue("pulse");
  a.queue("roll");
  assert.equal(a.take("pulse", 1), false);
  assert.equal(a.take("pulse", 0), true);
  assert.equal(a.take("pulse", 0), false);
  for (let i = 0; i < 8; i++) assert.equal(a.take("roll", 10 - i), false);
  assert.equal(a.take("roll", 0), false);
});

test("Gamepad dead zone, D-pad override and action edges", () => {
  const pad = {
    axes: [0.03, 0.06],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
  };
  assert.equal(readPad(pad, 0.08).flags, 0);
  pad.axes[0] = 1;
  pad.buttons[0].pressed = true;
  pad.buttons[14].pressed = true;
  const input = readPad(pad, 0.08);
  assert.equal(input.x, -1);
  assert.equal(input.flags, 65);
  assert.deepEqual(preferences({ speed: 3, camera: 1, deadzone: -1 }), {
    ...preferences(),
    camera: 1,
  });
});
