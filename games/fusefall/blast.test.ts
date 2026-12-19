import assert from "node:assert/strict";
import { test } from "node:test";
import { blastForecast } from "./blast.ts";
import { CRATE, H, ROCK, VOID, W } from "./types.ts";

function arena(...pairs: [number, number][]) {
  return {
    bombs: pairs.map(([cell, fuse]) => ({ cell, fuse, owner: 0, range: 2 })),
    tiles: new Uint8Array(W * H),
    warning: new Uint8Array(W * H),
  };
}

test("multi-hop chains turn corners immediately, without mutating the rendered frame", () => {
  const board = arena([2 * W + 2, 65], [2, 50], [0, 8]);
  const { eta, direction } = blastForecast(board);
  assert.equal(eta[2 * W + 4], 8);
  assert.equal(direction[2 * W + 4], 1);
  assert.equal(eta[2], 8);
  assert.equal(direction[2], 0);
  assert.equal(eta[W - 1], 0);
  assert.equal(board.bombs[0].fuse, 65);
});

test("a crate blocks all simultaneous blasts but lets later ones through", () => {
  const board = arena([W + 1, 9], [0, 9]);
  board.tiles[1] = CRATE;
  assert.equal(blastForecast(board).eta[2], 0);
  board.bombs[1].fuse++;
  assert.equal(blastForecast(board).eta[2], 10);
});

test("rocks, gaps and tiles falling on the detonation tick stop chains", () => {
  const board = arena([W + 1, 10], [W + 2, 60]);
  board.tiles[W] = ROCK;
  board.tiles[1] = VOID;
  board.warning[W + 2] = 10;
  const { eta } = blastForecast(board);
  assert.equal(eta[W], 0);
  assert.equal(eta[1], 0);
  assert.equal(eta[W + 2], 0);
  assert.equal(eta[W + 3], 0);
  assert.equal(eta[3 * W + 1], 10);
});
