import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DASH_TICKS, Engine, FALL_TICK, FIRE_TICKS, FUSE_TICKS, WARNING_TICKS } from "./engine.ts";
import {
  W,
  H,
  UP,
  DOWN,
  LEFT,
  RIGHT,
  DASH,
  BOMB,
  FLOOR,
  CRATE,
  ROCK,
  VOID,
  SHIELD,
  RANGE,
  STOCK,
  SPEED,
} from "./types.ts";

const module = new WebAssembly.Module(readFileSync(new URL("engine.wasm", import.meta.url)));
function arena(seed = 42, bots = 0, level = 1) {
  const engine = new Engine(module);
  engine.reset(seed, bots, level);
  return engine;
}
function advance(a: Engine, ticks: number, ...inputs: number[]) {
  for (let i = 0; i < ticks; i++) a.step(inputs);
  return a.read();
}

test("seeded mirrored boards have fixed pillars and two escape paths from each corner", () => {
  const maps = new Set<string>();
  for (let i = 0; i < 32; i++) {
    const a = arena(i),
      { tiles, players } = a.read();
    maps.add(tiles.toString());
    assert.deepEqual(
      players.map((p) => [p.x, p.z]),
      [
        [0, 0],
        [W - 1, H - 1],
        [W - 1, 0],
        [0, H - 1],
      ],
    );
    for (let c = 0; c < W * H; c++) {
      const x = c % W,
        z = Math.floor(c / W);
      assert.equal(tiles[c], tiles[z * W + W - 1 - x]);
      assert.equal(tiles[c], tiles[(H - 1 - z) * W + x]);
      assert.equal(tiles[c] === ROCK, !!(x % 2 && z % 2));
    }
    for (const c of [0, 1, 2, W, 2 * W, W + 2, 2 * W + 1]) assert.equal(tiles[c], FLOOR);
    for (const c of [3, 3 * W]) assert.equal(tiles[c], CRATE);
    a.step([BOMB | RIGHT]);
    advance(a, 9, RIGHT);
    const f = advance(a, FUSE_TICKS, DOWN);
    assert.ok(f.players[0].alive);
    assert.equal(f.players[0].x, 2);
    assert.ok(f.players[0].z >= 1);
  }
  assert.ok(maps.size > 25);
});

test("corner assist accepts an early turn, and bombs block re-entry after leaving", () => {
  const a = arena();
  a.step([RIGHT | BOMB]);
  assert.equal(a.read().bombs[0].cell, 0);
  const x = advance(a, 9, RIGHT).players[0].x;
  assert.ok(x > 1 && x < 1.5);
  let p = advance(a, 8, DOWN).players[0];
  assert.equal(p.x, 2);
  assert.ok(p.z > 0);
  p = advance(a, 10, UP).players[0];
  assert.equal(p.z, 0);
  p = advance(a, 20, LEFT).players[0];
  assert.equal(p.x, 1);
  assert.equal(p.moving, false);
  a.step([BOMB]);
  assert.equal(a.read().bombs.length, 1);
});

test("dash moves two tiles, buffers the next press and respects walls and crates", () => {
  const a = arena();
  a.step([RIGHT | DASH]);
  assert.equal(a.read().players[0].dash, DASH_TICKS);
  assert.equal(a.read().players[0].dashing, true);
  assert.equal(advance(a, 5).players[0].x, 2);
  assert.equal(advance(a, 10, RIGHT).players[0].x, 2);
  a.step([DASH]);
  assert.equal(a.read().players[0].dashing, false);
  advance(a, DASH_TICKS - 19);
  a.step([LEFT | DASH]);
  assert.equal(a.read().players[0].dashing, false);
  const p = advance(a, 7).players[0];
  assert.equal(p.x, 0);
  assert.ok(p.dash > 80);
  assert.equal(advance(a, 8, UP).players[0].z, 0);
});

test("a fuse lasts 72 ticks, flames last 14, and a queued bomb uses the returning stock", () => {
  const a = arena();
  a.step([RIGHT | BOMB | DASH]);
  assert.deepEqual(a.read().bombs, [{ cell: 0, owner: 0, fuse: FUSE_TICKS, range: 2 }]);
  advance(a, 5);
  advance(a, 8, DOWN);
  advance(a, FUSE_TICKS - 16);
  a.step([BOMB]);
  let f = advance(a, 1);
  assert.equal(f.bombs.length, 1);
  assert.equal(f.bombs[0].fuse, 1);
  f = advance(a, 1);
  assert.equal(f.fire[0], FIRE_TICKS);
  assert.equal(f.fire[W + 1], 0);
  assert.equal(f.fire[3], 0);
  assert.equal(f.bombs[0].cell, W + 2);
  assert.equal(f.bombs[0].fuse, FUSE_TICKS);
  assert.equal(advance(a, FIRE_TICKS - 1).fire[0], 1);
  assert.equal(advance(a, 1).fire[0], 0);
});

// Stage close combat and pickups using the packed snapshot layout.
const playersAt = 12,
  tilesAt = playersAt + 4 * 20 + 12 * 4,
  itemsAt = tilesAt + W * H;
test("chain reactions propagate within a tick, stop at crates, and credit the blast owner", () => {
  const a = arena(),
    save = a.snapshot();
  save[playersAt + 20 + 1] = 2; // P2 at (2,0)
  save[playersAt + 20 + 3] = 0;
  save[playersAt + 40 + 1] = 2; // P3 at (2,1)
  save[playersAt + 40 + 3] = 1;
  a.restore(save);
  a.step([BOMB]);
  advance(a, 30);
  a.step([0, BOMB]);
  assert.equal(a.read().bombs.length, 2);
  const f = advance(a, FUSE_TICKS - 31);
  assert.equal(f.bombs.length, 0);
  assert.equal(f.fire[W + 2], FIRE_TICKS);
  assert.equal(f.tiles[3], FLOOR);
  assert.equal(f.fire[3], FIRE_TICKS);
  assert.equal(f.fire[4], 0);
  assert.equal(f.players[0].kills, 1);
  assert.equal(f.players[1].kills, 1);
  assert.equal(f.winner, 3);
  const finished = a.snapshot();
  advance(a, 30);
  assert.deepEqual(a.snapshot(), finished);
});

test("pickups grant capped upgrades, shield absorbs one blast and prevents immediate re-hits", () => {
  const a = arena();
  for (const type of [RANGE, STOCK, SPEED, SHIELD]) {
    for (let n = 0; n < 4; n++) {
      const save = a.snapshot();
      save[itemsAt] = type;
      a.restore(save);
      a.step([]);
      assert.equal(a.read().items[0], 0);
    }
  }
  const p = a.read().players[0];
  assert.deepEqual([p.range, p.stock, p.speed, p.shield], [5, 3, 3, true]);
  a.step([BOMB]);
  const f = advance(a, FUSE_TICKS);
  assert.equal(f.players[0].shield, false);
  assert.equal(f.players[0].invulnerable, 36);
  assert.equal(f.fire[4], 0);
  assert.equal(advance(a, 36).players[0].alive, true);
  a.step([BOMB]);
  assert.equal(advance(a, FUSE_TICKS).players[0].alive, false);
});

test("collapse warns the ring, removes bombs and grants a tie for simultaneous losses", () => {
  const a = arena();
  assert.equal(advance(a, FALL_TICK - WARNING_TICKS - 1).warning[0], 0);
  let f = advance(a, 1);
  assert.equal(f.warning[0], WARNING_TICKS);
  assert.equal(f.warning[W + 2], 0);
  advance(a, WARNING_TICKS - 2);
  a.step([BOMB]);
  assert.equal(a.read().warning[0], 1);
  f = advance(a, 1);
  assert.equal(f.tiles[0], VOID);
  assert.equal(f.tiles[W + 2], FLOOR);
  assert.equal(f.bombs.length, 0);
  assert.equal(f.winner, -1);
  assert.ok(f.players.every((p) => !p.alive));
});

test("frames are detached and snapshots restore bot plans, mask changes and pending actions exactly", () => {
  const a = arena(0xcafeface, 14),
    b = arena();
  const before = a.read();
  before.tiles.fill(VOID);
  assert.equal(a.read().tiles[0], FLOOR);
  a.step([RIGHT | BOMB | DASH]);
  advance(a, 6);
  a.step([DOWN | BOMB]);
  const saved = a.snapshot();
  assert.ok(saved.length < 1024);
  assert.throws(() => b.restore(saved.subarray(1)));
  b.restore(saved);
  saved.fill(0);
  assert.deepEqual(a.read(), b.read());
  assert.equal(before.players[0].x, 0);
  for (let i = 0; i < 2600; i++) {
    if (i === 23) {
      a.setBots(15);
      b.setBots(15);
    }
    a.step([DOWN]);
    b.step([i < 23 ? DOWN : UP | DASH | BOMB]);
    if (i % 37 === 0) assert.deepEqual(a.snapshot(), b.snapshot());
    if (a.read().winner !== -2) break;
  }
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.notEqual(b.read().winner, -2);
});

test("bots break crates, survive their opening attack and generally settle rounds with a winner", () => {
  let decisions = 0;
  for (let level = 0; level <= 2; level++) {
    for (let seed = 1; seed <= 10; seed++) {
      const a = arena(seed, 15, level);
      const crates = a.read().tiles.filter((tile) => tile === CRATE).length;
      const opening = advance(a, 110);
      assert.ok(opening.tiles.filter((tile) => tile === CRATE).length < crates);
      assert.ok(opening.players.every((p) => p.alive));
      const end = advance(a, FALL_TICK + 600);
      assert.notEqual(end.winner, -2);
      if (end.winner >= 0) decisions++;
    }
  }
  assert.ok(decisions >= 20);
});
