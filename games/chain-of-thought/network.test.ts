import { strict as assert } from "node:assert";
import test from "node:test";
import {
  chain,
  check,
  edit,
  emptyRun,
  evaluate,
  levels,
  nextHint,
  restore,
  train,
} from "./network.ts";
import { bot, ink, sprites } from "./sprites.ts";

test("every training board has exactly one complete chain, found by following hints", () => {
  assert.equal(levels.length, 27);
  for (const [index, level] of levels.entries()) {
    const { input, output, layers, route } = level;
    assert.equal(layers.length, 3 + Math.floor(index / 9));
    const words = [input, ...layers.flat(), output];
    assert.equal(new Set(words).size, words.length);
    const run = emptyRun(level);
    let paths = [[input]];
    for (const [i, options] of layers.entries()) {
      assert.equal(options.length, 3);
      for (const word of options) assert.ok(sprites[word], word);
      assert.equal(nextHint(level, run), i);
      run.picks[i] = route[i + 1];
      paths = paths.flatMap((path) => options.map((word) => [...path, word]));
    }
    assert.ok(sprites[input] && sprites[output]);
    assert.deepEqual(
      paths.map((path) => [...path, output]).filter((path) => check(path).every(Boolean)),
      [route],
    );
    assert.deepEqual(chain(level, run), route);
    assert.equal(nextHint(level, run), -1);
    assert.equal(evaluate(level, run)?.stars, 3);
  }
});

test("all token sprites fit the tile canvas and the palette", () => {
  for (const sprite of Object.values(sprites)) {
    const lines = sprite.trim().split(/\s+/);
    assert.ok(lines.length <= 16 && lines.every((line) => line.length <= 16));
  }
  for (const char of new Set([bot, ...Object.values(sprites)].join("").replace(/[.\s]/g, "")))
    assert.ok(ink[char], char);
});

test("a bad link marks its own edge. An incomplete or unchanged chain costs no attempt", () => {
  const level = levels[0];
  const run = emptyRun(level);
  assert.equal(evaluate(level, run), undefined);
  run.picks = ["ship", "tank", "top"];
  const miss = evaluate(level, run)!;
  assert.deepEqual(miss.links, [true, false, true, true]);
  assert.equal(miss.stars, 0);
  assert.equal(miss.run.errors, 1);
  assert.equal(evaluate(level, miss.run), undefined);
  assert.equal(nextHint(level, miss.run), 0);
  const fixed = { ...miss.run, checked: false, picks: ["fish", "tank", "top"] };
  assert.equal(evaluate(level, fixed)?.stars, 2);
  assert.equal(evaluate(level, { ...fixed, hints: 2 })?.stars, 1);
  assert.equal(evaluate(level, { ...fixed, errors: 0, hints: 1 })?.stars, 2);
});

test("Byte predicts only learned successors and can favor an earlier dead end", () => {
  const options = levels[1].layers[0];
  const best = levels.map(() => 0);
  assert.deepEqual(train(best, 1)("fish", options), []);
  best[0] = 3;
  assert.deepEqual(train(best, 1)("fish", options), ["tank"]);
  best[1] = 2;
  assert.deepEqual(train(best, 1)("fish", options), ["tank"]);
  assert.deepEqual(train(best, 0)("fish", options), ["bowl"]);
  assert.deepEqual(train(best, 4)("fish", options).sort(), ["bowl", "tank"]);
  best[11] = 1;
  assert.deepEqual(train(best, 4)("fish", options), ["bowl"]);
  assert.deepEqual(train(best, 4)("fish", ["star", "hat"]), []);
});

test("save data retains pending choices, checked chains and settings. Invalid entries reset independently", () => {
  const progress = restore();
  progress.current = 3;
  progress.sound = false;
  progress.best[0] = 2;
  progress.runs[0] = { picks: ["fish", "tank", "top"], errors: 1, hints: 0, checked: true };
  progress.runs[3].picks[0] = "coat";
  assert.deepEqual(restore(JSON.stringify(progress)), progress);
  progress.runs[1].picks[0] = "fish";
  progress.best[1] = 4;
  const loaded = restore(JSON.stringify(progress));
  assert.deepEqual(loaded.runs[1], emptyRun(levels[1]));
  assert.equal(loaded.best[1], 0);
  assert.equal(loaded.best[0], 2);
  assert.deepEqual(restore("{"), restore());
});

test("edits invalidate only the affected links, even through a save", () => {
  const first = levels[0];
  const miss = evaluate(first, { ...emptyRun(first), picks: ["ship", "bowl", "sun"] })!;
  const changed = edit(first, miss.run, ["fish", "bowl", "sun"]);
  assert.deepEqual(changed.testedPairs, ["", "", "bowl sun", "sun hat"]);
  assert.deepEqual(edit(first, changed, ["fish", "tank", "sun"]).testedPairs, [
    "",
    "",
    "",
    "sun hat",
  ]);
  const progress = restore();
  progress.runs[0] = changed;
  assert.deepEqual(restore(JSON.stringify(progress)).runs[0], changed);
});

test("preserve earned stars and the correct board for all original 24 lessons", () => {
  const original = levels.filter((_, i) => ![1, 9, 18].includes(i));
  const old = {
    current: 23,
    best: original.map(() => 3),
    runs: original.map((l) => ({ ...emptyRun(l), picks: l.route.slice(1, -1), checked: true })),
  };
  const next = restore(JSON.stringify(old));
  assert.equal(next.current, 26);
  assert.equal(
    next.best.reduce((sum, n) => sum + n),
    72,
  );
  for (const [i, level] of levels.entries()) {
    if ([1, 9, 18].includes(i)) assert.deepEqual(next.runs[i], emptyRun(level));
    else assert.deepEqual(chain(level, next.runs[i]), level.route);
  }
  assert.deepEqual(restore(JSON.stringify(next)), next);
});
