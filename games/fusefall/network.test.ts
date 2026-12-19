import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { InputBuffer } from "./controls.ts";
import { Engine } from "./engine.ts";
import { advance, champion, Controls, goal, newScore, tally } from "./match.ts";
import { Prediction } from "./network.ts";
import { BOMB, DASH, DOWN, LEFT, RIGHT, UP } from "./types.ts";

const module = new WebAssembly.Module(readFileSync(new URL("engine.wasm", import.meta.url)));
function arena() {
  const game = new Engine(module);
  game.reset(42, 0, 1);
  return game;
}

test("a released dash keeps its original direction for one packet", () => {
  const controls = new Controls(),
    game = arena();
  controls.receive(0, new Uint8Array([RIGHT | DASH, 1]).buffer, 0);
  controls.receive(0, new Uint8Array([0, 2]).buffer, 35);
  const packet = controls.packet(66, 0, false);
  assert.deepEqual([...packet], [0, RIGHT | DASH, 0, 0, 0, 2, 0, 0, 0]);
  assert.equal(advance(game, packet), -2);
  const p = game.read().players[0];
  assert.ok(p.dashing && p.x > 0);
  assert.equal(p.z, 0);
  assert.equal(controls.packet(133, 0, false)[1], 0);
});

test("turns after a dash apply next packet, one-shot buttons do not repeat", () => {
  const controls = new Controls();
  controls.receive(3, new Uint8Array([UP | DASH, 254]).buffer, 10);
  controls.receive(3, new Uint8Array([RIGHT | BOMB, 255]).buffer, 30);
  controls.receive(3, new Uint8Array([RIGHT, 0]).buffer, 50);
  assert.deepEqual([...controls.packet(66, 0, false)], [0, 0, 0, 0, UP | DASH | BOMB, 0, 0, 0, 0]);
  assert.equal(controls.packet(133, 0, false)[4], RIGHT);
  assert.equal(controls.packet(1251, 0, false)[4], 0);
});

test("a turn tapped before the dash acknowledgment survives until movement unlocks", () => {
  for (const releaseAt of [0, 2, Infinity]) {
    const input = new InputBuffer(),
      prediction = new Prediction(module),
      controls = new Controls(),
      game = arena();
    let frame = game.read();
    input.move("pad", RIGHT);
    input.press(DASH);
    input.move("pad", DOWN);
    // Four render samples for each 15 Hz update from the room.
    for (let i = 0; i < 24; i++) {
      const now = (i * 1000) / 60;
      if (i === releaseAt) input.move("pad", 0);
      const keys = input.read(prediction.turnLocked(frame.players[0], now));
      const update = prediction.change(keys, now);
      if (update) controls.receive(0, update.buffer, now);
      if (i % 4 !== 3) continue;
      const before = frame.players[0].z;
      frame = prediction.commit(game, 0, controls.packet(now, 0, false), now);
      const player = frame.players[0];
      if (frame.tick >= 6) assert.equal(player.x, 2);
      if (frame.tick <= 6) assert.equal(player.z, 0);
      else if (frame.tick === 8 || i < releaseAt) assert.ok(player.z > before);
      else assert.equal(player.z, before);
    }
  }
});

test("bad lengths, conflicting directions and unknown buttons cannot replace or refresh an input", () => {
  const controls = new Controls();
  controls.receive(1, new Uint8Array([LEFT, 5]).buffer, 0);
  for (const bytes of [
    [],
    [DOWN],
    [DOWN, 6, 7],
    [LEFT | RIGHT, 8],
    [UP | LEFT | DASH, 9],
    [64, 10],
    [128, 11],
  ]) {
    controls.receive(1, new Uint8Array(bytes).buffer, 1000);
  }
  assert.deepEqual([...controls.packet(1100, 0, false)], [0, 0, LEFT, 0, 0, 0, 5, 0, 0]);
  assert.equal(controls.packet(1300, 0, false)[2], 0);
});

test("unchanged directions send heartbeats, button presses send immediately and sequence wraps", () => {
  const p = new Prediction(module);
  assert.deepEqual([...p.change(RIGHT, 0)!], [RIGHT, 1]);
  assert.equal(p.change(RIGHT, 649), undefined);
  assert.deepEqual([...p.change(RIGHT, 650)!], [RIGHT, 2]);
  assert.deepEqual([...p.change(RIGHT | BOMB, 651)!], [RIGHT | BOMB, 3]);
  assert.equal(p.change(RIGHT, 652), undefined);
  for (let seq = 4; seq <= 257; seq++) {
    assert.equal(p.change(seq % 2 ? RIGHT : 0, 650 + seq * 40)?.[1], seq % 256);
  }
});

test("a tap acknowledged with its release moves once and prediction stops there", () => {
  const prediction = new Prediction(module),
    game = arena(),
    controls = new Controls();
  controls.receive(0, prediction.change(RIGHT, 0)!.buffer, 0);
  controls.receive(0, prediction.change(0, 35)!.buffer, 35);
  const packet = controls.packet(66, 0, false);
  const frame = prediction.commit(game, 0, packet, 105);
  assert.ok(frame.players[0].x > 0);
  const projected = prediction.render(game, frame, 0, 115);
  assert.equal(projected.players[0].x, frame.players[0].x);
  assert.equal(projected.players[0].moving, false);
  assert.equal(controls.packet(133, 0, false)[1], 0);
});

test("prediction replays pending taps after an acknowledgment without changing authoritative state", () => {
  const prediction = new Prediction(module),
    game = arena(),
    controls = new Controls();
  const seat = 2;
  controls.receive(seat, prediction.change(0, 0)!.buffer, 10);
  controls.receive(1, new Uint8Array([LEFT, 1]).buffer, 20);
  const packet = controls.packet(66, 0, false);
  prediction.change(LEFT | DASH | BOMB, 85);
  prediction.change(0, 90);
  const frame = prediction.commit(game, seat, packet, 100);
  const before = game.snapshot();
  const projected = prediction.render(game, frame, seat, 110);
  const player = projected.players[seat];
  assert.ok(player.dashing && player.x < frame.players[seat].x);
  assert.equal(player.z, 0);
  assert.equal(player.dash, 0);
  assert.equal(projected.bombs.length, 0);
  assert.deepEqual(projected.players[1], frame.players[1]);
  assert.deepEqual(game.snapshot(), before);
  assert.deepEqual(game.read(), frame);
  assert.deepEqual(prediction.render(game, frame, seat, 110), projected);
  assert.equal(prediction.render(game, frame, seat, 601), frame);
});

test("eight-tick prediction replays each seat's turns without repeating action buttons", () => {
  const held = [RIGHT, LEFT, LEFT, RIGHT];
  for (let seat = 0; seat < 4; seat++) {
    const copy = arena(),
      reference = arena();
    const { wasm } = copy;
    const replay = new Uint8Array(wasm.memory.buffer, wasm.replay_inputs(), 12);
    const turn = seat === 0 || seat === 2 ? DOWN : UP;
    const taps = [held[seat] | DASH | BOMB, 0, 0, turn, turn, turn, turn, turn];
    replay.set(held);
    replay.set(taps, 4);
    wasm.replay(seat, taps.length);
    for (const local of taps) {
      const keys = held.slice();
      keys[seat] = local;
      reference.step(keys);
    }
    assert.deepEqual(copy.snapshot(), reference.snapshot());
  }
});

test("bot handoff and accelerated packets reproduce a tick-by-tick match through the last knockout", () => {
  const game = arena(),
    reference = arena(),
    controls = new Controls();
  const prediction = new Prediction(module);
  controls.receive(0, new Uint8Array([BOMB, 1]).buffer, 0);
  controls.receive(1, new Uint8Array([LEFT, 1]).buffer, 0);
  for (let i = 0; i < 400; i++) {
    const now = Math.round((i * 1000) / 15);
    const bots = i < 3 ? 12 : 14;
    const fast = !reference.read().players[0].alive;
    if (i === 3) controls.receive(1, new Uint8Array([DASH | LEFT, 2]).buffer, now);
    const packet = controls.packet(now, bots, fast);
    if (i >= 3) assert.equal(packet[2], 0);
    reference.setBots(bots);
    for (let step = 0; step < (fast ? 10 : 2); step++) {
      reference.step([i === 0 && step === 0 ? BOMB : 0, i < 3 ? LEFT : 0, 0, 0]);
    }
    const frame = prediction.commit(game, 0, packet, now);
    assert.deepEqual(game.snapshot(), reference.snapshot());
    const alive = frame.players.reduce((mask, p, i) => mask | (Number(p.alive) << i), 0);
    assert.equal(game.wasm.alive(), alive);
    if (frame.winner !== -2) {
      assert.ok(fast);
      return;
    }
  }
  assert.fail("Round did not finish");
});

test("the worker sees the same winner as the simulation and counts only complete rounds", () => {
  const game = arena(),
    score = newScore();
  assert.throws(() => tally(game, score), /still running/);
  for (let round = 1; round <= goal; round++) {
    game.reset(42, 0, 1);
    const packet = new Uint8Array([0, BOMB, 0, BOMB, BOMB, 1, 1, 1, 1]);
    let winner = advance(game, packet);
    packet.fill(0, 1, 5);
    for (let i = 0; i < 40 && winner === -2; i++) winner = advance(game, packet);
    assert.equal(winner, 1);
    assert.equal(winner, game.read().winner);
    const result = tally(game, score);
    assert.equal(result.wins[1], round);
    assert.equal(result.seconds, round * 2);
    assert.equal(champion(game, result), round === goal ? 1 : -1);
    Object.assign(score, result);
  }
});

test("Wasm scoring carries KOs and rounded time across draws without mutating earlier scores", () => {
  const game = arena(),
    score = newScore(),
    snapshot = game.snapshot();
  // Supply final Arena snapshots with a known KO count and tick boundaries.
  snapshot[6] = 1;
  snapshot[4] = 74;
  snapshot[12 + 20 + 14] = 2;
  game.restore(snapshot);
  const won = tally(game, score);
  snapshot[6] = 255;
  snapshot[4] = 75;
  snapshot[12 + 20 + 14] = 0;
  game.restore(snapshot);
  const draw = tally(game, won);
  assert.deepEqual(draw, { round: 1, wins: [0, 1, 0, 0], kos: [0, 2, 0, 0], seconds: 5 });
  assert.deepEqual(score, newScore());
  assert.equal(won.seconds, 2);
  assert.equal(champion(game, draw), -1);
  assert.deepEqual(game.snapshot(), snapshot);
});
