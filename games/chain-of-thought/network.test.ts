import { strict as assert } from "node:assert";
import test from "node:test";
import { chain, check, emptyRun, evaluate, levels, nextHint, restore, train } from "./network.ts";
import { bot, ink, sprites } from "./sprites.ts";

test("every training board has exactly one complete chain, found by following hints", () => {
  assert.equal(levels.length, 24);
  for (const [index, level] of levels.entries()) {
    const { input, output, layers, route } = level;
    assert.equal(layers.length, 3 + Math.floor(index / 8));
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
  const options = ["bowl", "tank", "star"];
  const best = levels.map(() => 0);
  assert.deepEqual(train(best)("fish", options), []);
  best[0] = 3;
  assert.deepEqual(train(best)("fish", options), ["tank"]);
  best[9] = 2;
  assert.deepEqual(train(best)("fish", options), ["bowl", "tank"]);
  best[22] = 1;
  assert.deepEqual(train(best)("fish", options), ["bowl"]);
  assert.deepEqual(train(best)("fish", ["star"]), []);
});

test("save data retains pending choices, checked chains and settings. Invalid entries reset independently", () => {
  const progress = restore();
  progress.current = 2;
  progress.sound = false;
  progress.best[0] = 2;
  progress.runs[0] = { picks: ["fish", "tank", "top"], errors: 1, hints: 0, checked: true };
  progress.runs[2].picks[0] = "coat";
  assert.deepEqual(restore(JSON.stringify(progress)), progress);
  progress.runs[1].picks[0] = "fish";
  progress.best[1] = 4;
  const loaded = restore(JSON.stringify(progress));
  assert.deepEqual(loaded.runs[1], emptyRun(levels[1]));
  assert.equal(loaded.best[1], 0);
  assert.equal(loaded.best[0], 2);
  assert.deepEqual(restore("{"), restore());
});
