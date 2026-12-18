import { strict as assert } from "node:assert";
import test from "node:test";
import {
  challengeBoard,
  correction,
  newChallenge,
  restoreChallenge,
  scoreFix,
  shownPicks,
} from "./glitch.ts";
import { check } from "./network.ts";
import { sprites } from "./sprites.ts";

test("Glitch Run has exactly one legal repair across different seeds and all three lengths", () => {
  const routes = new Set<string>();
  for (let seed = 0; seed < 80; seed++) {
    for (const round of [0, 1, 2, 3, 4, 5, 6, 7, 8, 17, 100]) {
      const board = challengeBoard({ seed, round });
      const { input, output, draft, layers, route } = board;
      routes.add(route.join(" "));
      assert.equal(layers.length, round < 3 ? 3 : round < 6 ? 4 : 5);
      assert.equal(check([input, ...draft, output]).filter((ok) => !ok).length, 1);
      const words = [input, ...layers.flat(), output];
      assert.equal(new Set(words).size, 3 * layers.length + 2);
      for (const word of words) assert.ok(sprites[word], word);
      const good = layers
        .flat()
        .map((guess) => [input, ...correction(board, guess), output])
        .filter((words) => check(words).every(Boolean));
      assert.deepEqual(good, [route]);
    }
  }
  assert.ok(routes.size > 300);
});

test("a repair is scored once and restoring a checked challenge cannot refund a lost life", () => {
  const start = { ...newChallenge(), active: true };
  const board = challengeBoard(start);
  const correct = board.route[board.fault + 1];
  assert.equal(scoreFix(start, board), start);
  const win = scoreFix({ ...start, guess: correct }, board);
  assert.deepEqual(shownPicks(board, win), board.route.slice(1, -1));
  assert.equal(win.score, 1);
  assert.equal(win.best, 1);
  assert.equal(win.lives, 3);
  assert.equal(scoreFix(win, board), win);
  const wrong = board.layers[board.fault].find(
    (word) => word !== correct && word !== board.draft[board.fault],
  )!;
  const loss = scoreFix({ ...start, guess: wrong }, board);
  assert.equal(loss.lives, 2);
  assert.equal(loss.score, 0);
  const restored = restoreChallenge(JSON.stringify(loss));
  assert.deepEqual(restored, loss);
  assert.deepEqual(shownPicks(board, restored), board.draft);
  const other = board.layers.findIndex((_, i) => i !== board.fault);
  const guess = board.layers[other].find((w) => w !== board.draft[other])!;
  assert.deepEqual(shownPicks(board, scoreFix({ ...start, guess }, board)), board.draft);
  assert.deepEqual(challengeBoard(restored), board);
  assert.equal(restoreChallenge(JSON.stringify({ ...loss, lives: 3 })).active, false);
  assert.equal(restoreChallenge("{").active, false);
});

test("recognizable phrases found during playtesting aren't used as glitches", () => {
  for (const pair of ["night club", "cat food", "fish ball", "dog fish", "fly fish", "game book"]) {
    assert.deepEqual(check(pair.split(" ")), [true]);
  }
});
