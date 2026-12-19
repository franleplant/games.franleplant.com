import assert from "node:assert/strict";
import { test } from "node:test";
import { InputBuffer } from "./controls.ts";
import { axis, GamepadInput, gameplayButtons, START } from "./gamepad.ts";
import { UP, RIGHT, DOWN, LEFT, BOMB, DASH } from "./types.ts";

test("a fast turn survives keyup for one tick, then the held key takes over", () => {
  const input = new InputBuffer();
  input.move("KeyW", UP);
  assert.equal(input.read(), UP);
  input.move("ArrowLeft", LEFT);
  input.move("ArrowLeft", 0);
  assert.equal(input.read(), LEFT);
  assert.equal(input.read(), UP);
  input.move("stick", RIGHT);
  input.move("KeyS", DOWN);
  input.move("stick", RIGHT);
  assert.equal(input.read(), DOWN);
  input.move("KeyS", 0);
  assert.equal(input.read(), RIGHT);
  input.reset();
  assert.equal(input.read(), 0);
});

test("dash keeps its heading through a turn and the next tap survives locked movement", () => {
  const input = new InputBuffer();
  input.move("stick", RIGHT);
  input.press(DASH);
  input.move("stick", DOWN);
  input.move("stick", 0);
  input.press(BOMB);
  assert.equal(input.read(), BOMB | DASH | RIGHT);
  for (let i = 0; i < 5; i++) assert.equal(input.read(true), 0);
  assert.equal(input.read(), DOWN);
  assert.equal(input.read(), 0);
  input.press(DASH);
  input.move("KeyW", UP);
  input.move("KeyW", 0);
  assert.equal(input.read(), UP | DASH);
  assert.equal(input.read(), 0);
});

function pad(held: number[] = [], x = 0, y = 0, index = 0) {
  return {
    index,
    axes: [x, y],
    buttons: Array.from({ length: 16 }, (_, i) => {
      const pressed = held.includes(i);
      return { pressed, touched: pressed, value: Number(pressed) };
    }),
  };
}

test("a controller must return to neutral after connection, focus loss, or replacement", () => {
  const input = new GamepadInput();
  const held = pad([0, 9, 12]);
  const idle = { direction: 0, move: 0, pressed: 0 };
  assert.deepEqual(input.sample(held, 0), idle);
  assert.deepEqual(input.sample(held, 20), idle);
  input.sample(pad(), 40);
  assert.deepEqual(input.sample(held, 60), { direction: UP, move: UP, pressed: BOMB | START });
  assert.deepEqual(input.sample(held, 80), { direction: UP, move: 0, pressed: 0 });
  input.reset();
  assert.deepEqual(input.sample(held, 100), idle);
  input.sample(pad(), 120);
  assert.deepEqual(input.sample(pad([1], 1, 0, 1), 140), idle);
});

test("B and X dash independently while A plants once per press", () => {
  const input = new GamepadInput();
  const read = (...buttons: number[]) => gameplayButtons(input.sample(pad(buttons), 0).pressed);
  assert.equal(read(), 0);
  assert.equal(read(0, 1), BOMB | DASH);
  assert.equal(read(0, 1), 0);
  assert.equal(read(0, 1, 2), DASH);
  assert.equal(read(9), 0);
});

test("D-pad rolls prefer the new direction, with delayed menu repeat", () => {
  const input = new GamepadInput();
  input.sample(pad(), 0);
  assert.equal(input.sample(pad([15]), 10).move, RIGHT);
  assert.equal(input.sample(pad([15, 13]), 20).move, DOWN);
  assert.equal(input.sample(pad([15, 13]), 80).direction, DOWN);
  assert.equal(input.sample(pad([15, 13]), 220).move, 0);
  assert.equal(input.sample(pad([15, 13]), 370).move, DOWN);
  assert.equal(input.sample(pad([15, 13]), 390).move, 0);
  assert.equal(input.sample(pad([15]), 400).move, RIGHT);
  assert.equal(input.sample(pad(), 420).direction, 0);
});

test("stick ignores center drift and diagonal jitter but turns and reverses promptly", () => {
  const input = new GamepadInput();
  const read = (x: number, y: number) => input.sample(pad([], x, y), 0).direction;
  assert.equal(read(0.12, 0.03), 0);
  assert.equal(read(0.4, 0), 0);
  assert.equal(read(0.7, 0.3), RIGHT);
  assert.equal(read(0.68, 0.7), RIGHT);
  assert.equal(read(0.4, 0.8), DOWN);
  assert.equal(read(0, 0.4), DOWN);
  assert.equal(read(0, 0.25), 0);
  assert.equal(axis(-10, -11, RIGHT), UP);
});
