import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { battle, fps, fx, gate, type State } from "./sim.ts";

const bytes = readFileSync(new URL("engine.wasm", import.meta.url));
function create(seed = 1) {
  const game = battle(bytes);
  game.reset(seed);
  return game;
}
function until(
  game: ReturnType<typeof battle>,
  done: (s: State) => boolean,
  limit = 1800,
) {
  for (let i = 0; i < limit; i++) {
    const s = game.read();
    if (done(s)) return s;
    assert.ok(s.hp > 0, "the runner died before the expected encounter");
    game.advance();
  }
  assert.fail("expected encounter did not arrive");
}

test("the road advances, auto-attacks crit, and the third cut sweeps the pack", () => {
  const game = create();
  const first = until(game, (s) => s.combo === 1);
  assert.ok(first.distance > 0);
  assert.ok(first.effects.some((e) => e.kind === fx.cut));
  const third = until(game, (s) => s.combo === 3);
  assert.ok(third.effects.some((e) => e.kind === fx.finish));
  assert.ok(third.kills > 0);
  until(game, (s) => s.effects.some((e) => e.damage < 0));
  const up = until(game, (s) => s.bank === 1);
  assert.ok(up.tick < fps * 15);
  assert.equal(new Set(up.choices).size, 3);
  const later = until(game, (s) => s.bank === 2);
  assert.ok(later.distance > up.distance);
  assert.deepEqual(later.choices, up.choices);
  game.choose(2);
  game.choose(0);
  assert.equal(game.read().bank, 0);
  assert.ok(game.read().ranks[up.choices[2]] >= 1);
  assert.equal(
    game.read().ranks.reduce((a, b) => a + b),
    2,
  );
});
test("Dash carries the runner forward after a pack dies and observes its cooldown", () => {
  const game = create();
  game.advance(1);
  game.advance(2);
  assert.equal(game.read().enemies.length, 0);
  game.advance(0);
  const dash = game.read();
  assert.equal(dash.dash, 10);
  assert.equal(dash.cooldown[0], 5 * fps);
  game.advance(0);
  assert.equal(game.read().distance - dash.distance, 20);
  assert.equal(game.read().cooldown[0], 5 * fps - 1);
});
test("Tide cancels an incoming strike and shortens the lightning cooldown", () => {
  const game = create();
  game.advance(2);
  const before = until(game, (s) => s.enemies.some((e) => e.tell > 0));
  assert.ok(before.cooldown[2] > 60);
  game.advance(1);
  const after = game.read();
  assert.ok(after.effects.some((e) => e.kind === fx.parry));
  assert.equal(after.hp, before.hp);
  assert.ok(after.cooldown[2] <= before.cooldown[2] - 61);
  assert.ok(after.enemies.every((e) => !e.tell));
});
test("lightning hits a soaked gatekeeper twice as hard and forks to wet enemies", () => {
  const game = create();
  const boss = until(game, (s) =>
    s.enemies.some((e) => e.kind === 6 && e.tell > 0),
  );
  assert.equal(boss.travel, gate);
  game.advance(1);
  const wet = game.read();
  assert.ok(wet.enemies.find((e) => e.kind === 6)?.soaked);
  game.advance(2);
  const bolt = game
    .read()
    .effects.find((e) => Math.abs(e.target) === 6 && e.kind === fx.bolt)!;
  assert.ok(Math.abs(bolt.damage) > 300);
  const pack = create(5);
  until(
    pack,
    (s) => s.enemies.filter((e) => e.x <= 665 && e.hp > 33).length >= 2,
  );
  pack.advance(1);
  const soaked = pack.read().enemies.filter((e) => e.soaked);
  assert.ok(soaked.length > 1);
  pack.advance(2);
  for (const e of soaked)
    assert.ok(
      pack
        .read()
        .effects.some((hit) => hit.kind === fx.bolt && hit.id === e.id),
    );
});
test("Bloom heals and guards against an incoming hit", () => {
  const game = create();
  const before = until(
    game,
    (s) => s.hp < s.maxHp && s.swing > 1 && s.enemies.some((e) => e.tell === 1),
  );
  game.advance(3);
  const after = game.read();
  assert.equal(after.shield, fps * 2);
  assert.equal(
    after.hp,
    Math.min(before.maxHp, before.hp + Math.floor(before.maxHp * 0.4)),
  );
  assert.ok(after.effects.some((e) => e.kind === fx.hit && e.damage === 0));
});
test("all three gates cycle into a harder run, with deterministic recovery and a clean end", () => {
  const game = create(4);
  let gates = 0;
  for (let i = 0; i < 6000; i++) {
    const s = game.read();
    if (s.bank) game.choose(0);
    if (s.effects.some((e) => e.kind === fx.gate)) gates++;
    if (gates === 3) break;
    game.advance();
  }
  assert.equal(gates, 3);
  assert.equal(game.read().stage, 4);
  game.advance(0);
  game.advance(3);
  const other = create();
  const saved = game.save();
  assert.ok(other.restore(saved));
  assert.deepEqual(other.read(), game.read());
  assert.equal(
    other.restore({ ...saved, version: 1 } as unknown as typeof saved),
    false,
  );
  assert.equal(other.restore({ ...saved, actions: [-1] }), false);
  assert.equal(other.restore({ ...saved, ticks: Infinity }), false);
  const end = until(game, (s) => s.hp === 0, 10000);
  game.advance(3);
  assert.deepEqual(game.read(), end);
  assert.equal(other.restore(game.save()), false);
});
