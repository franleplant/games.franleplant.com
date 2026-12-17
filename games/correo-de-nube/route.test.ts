import test from "node:test";
import assert from "node:assert/strict";
import {
  award,
  mergeProgress,
  journey,
  readProgress,
  routes,
  spanish,
  type Word,
  prompt,
  surpriseFlight,
} from "./route.ts";
import { toys } from "./toys.ts";
import { seeded } from "./ink.ts";

test("a sound change in an older tab keeps the newest route and all stamps", () => {
  const older = { index: 0, muted: true, stamps: [2] };
  const newer = { index: 1, muted: false, stamps: [0, 2] };
  assert.deepEqual(mergeProgress(older, newer, true), {
    ...newer,
    muted: true,
  });
  assert.deepEqual(mergeProgress({ ...older, stamps: [3] }, newer, false), {
    ...newer,
    index: 0,
    stamps: [0, 2, 3],
  });
});

test("the surprise flight asks for one word from each set and shows all 18 pictures", () => {
  for (let seed = 0; seed < 100; seed++) {
    const rounds = surpriseFlight(seeded(seed));
    assert.equal(rounds.length, 6);
    assert.equal(new Set(rounds.flatMap((r) => r.choices)).size, 18);
    const targets = rounds.map((r) => r.target);
    for (const route of routes)
      assert.equal(route.words.filter((w) => targets.includes(w)).length, 1);
    let previous = -1;
    for (const { choices, flying, target } of rounds) {
      assert.equal(flying, true);
      assert.equal(choices.length, 3);
      const pos = choices.indexOf(target);
      assert.ok(pos >= 0 && pos !== previous);
      previous = pos;
    }
  }
});

test("every gift has a drawing and both spoken forms", () => {
  const items = routes.flatMap((route) => route.words);
  assert.equal(new Set(items).size, 18);
  assert.deepEqual([...items].sort(), Object.keys(spanish).sort());
  for (const word of items) {
    assert.match(toys[word], /<path/);
    assert.equal(prompt(word, "en"), word);
    assert.equal(prompt(word, "es"), spanish[word]);
  }
});
test("introduce all three gifts, then recall them without immediate repeats", () => {
  for (const [index, route] of routes.entries()) {
    const words = new Set<Word>(route.words);
    for (let seed = 0; seed < 50; seed++) {
      const rounds = journey(index, [], seeded(seed));
      assert.equal(rounds.length, 6);
      assert.equal(rounds[0].target, route.words[0]);
      assert.deepEqual(new Set(rounds.slice(0, 3).map((r) => r.target)), words);
      assert.deepEqual(new Set(rounds.slice(3).map((r) => r.target)), words);
      for (const [i, round] of rounds.entries()) {
        assert.equal(round.flying, i >= 3);
        assert.deepEqual(new Set(round.choices), words);
        assert.notEqual(round.target, rounds[i - 1]?.target);
        const previous = rounds[i - 1];
        if (previous)
          assert.notEqual(
            previous.choices.indexOf(previous.target),
            round.choices.indexOf(round.target),
          );
      }
    }
  }
});
test("a return visit brings back familiar pictures without losing the answer", () => {
  const rounds = journey(0, [0, 1], seeded(122));
  const known: readonly Word[] = routes[1].words;
  for (const round of rounds) {
    assert.equal(new Set(round.choices).size, 3);
    assert.equal(round.choices.includes(round.target), true);
    assert.equal(
      round.choices.some((w) => known.includes(w)),
      !round.flying,
    );
  }
});
test("visits out of order and repeats still lead to the remaining stamps", () => {
  let progress = award({ index: 4, muted: true, stamps: [5, 0, 1] });
  assert.deepEqual(progress, { index: 2, muted: true, stamps: [5, 0, 1, 4] });
  progress = award({ ...progress, index: 0 });
  assert.equal(progress.index, 2);
  assert.equal(progress.stamps.length, 4);
  progress = award(award(progress));
  assert.equal(progress.stamps.length, 6);
  assert.equal(progress.index, 4);
  assert.deepEqual(readProgress(JSON.stringify(progress)), progress);
});
test("invalid local data starts a playable route", () => {
  for (const raw of [
    null,
    "broken",
    '{"index":27}',
    "[]",
    '{"index":-1,"stamps":[]}',
  ]) {
    assert.deepEqual(readProgress(raw), { index: 0, stamps: [], muted: false });
  }
  assert.deepEqual(
    readProgress('{"index":2,"stamps":[null,-1,5,5,6,"2",3]}').stamps,
    [5, 3],
  );
});
