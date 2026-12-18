import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { course } from "./curriculum.ts";
import {
  begin,
  dictionary,
  exam,
  matches,
  matchRounds,
  missed,
  question,
  random,
  saveResult,
  score,
  stars,
  type RecordBook,
} from "./game.ts";
import { clips } from "./clips.ts";

for (const track of ["itf", "kukki"] as const) {
  const levels = course(track);
  test(track + " offers all 10 colored ranks and first black belt study, in both languages", () => {
    assert.equal(levels.length, 11);
    assert.equal(levels[0].name[0], "Blanco");
    assert.equal(levels[9].name[0], "Rojo punta negra");
    assert.equal(levels[10].name[1], "Black");
    assert.equal(levels[1].form, track === "itf" ? "Chon-Ji" : "");
    assert.equal(levels[9].form, track === "itf" ? "Choong-Moo" : "Taegeuk Pal Jang");
    assert.equal(levels[10].form, track === "itf" ? "Kwang-Gae" : "Koryo");
    for (const { cards } of levels) {
      assert.equal(new Set(cards.map((c) => c.prompt[0])).size, cards.length);
      for (const card of cards) {
        for (const item of [card.prompt, card.answer, card.why]) {
          assert.ok(item[0].trim() && item[1].trim());
        }
        for (const reverse of card.ko ? [true, false] : [false]) {
          const q = question(card, cards, random(7), reverse);
          assert.equal(q.options[q.correct], reverse ? card.prompt : card.answer);
          for (const lang of [0, 1]) assert.equal(new Set(q.options.map((o) => o[lang])).size, 3);
        }
      }
    }
  });
  test(track + " covers every word once per game, with 2 to 4 distinct pairs per round", () => {
    for (const { cards } of levels) {
      const rounds = matchRounds(cards, random(38));
      assert.deepEqual(new Set(rounds.flatMap((r) => r.cards)), new Set(cards.filter((c) => c.ko)));
      for (const round of rounds) {
        assert.ok(round.cards.length >= 2 && round.cards.length <= 4);
        assert.deepEqual(
          [...round.order].sort(),
          round.cards.map((_, i) => i),
        );
        assert.ok(round.order.some((id, i) => id !== i));
        for (const lang of [0, 1])
          assert.equal(new Set(round.cards.map((c) => c.answer[lang])).size, round.cards.length);
      }
    }
  });
  test(
    track + " tests mix in previous belts, reproduce on reload and isolate missed answers",
    () => {
      levels.forEach(({ cards }, level) => {
        for (let seed = 0; seed < 25; seed++) {
          const qs = exam(levels, level, random(seed));
          assert.deepEqual(exam(levels, level, random(seed)), qs);
          assert.equal(qs.length, 10);
          assert.equal(new Set(qs.map((q) => q.card.prompt[0])).size, 10);
          assert.equal(qs.filter((q) => cards.includes(q.card)).length, level ? 8 : 10);
          const allowed = levels.slice(0, level + 1).flatMap((d) => d.cards);
          assert.ok(qs.every((q) => allowed.includes(q.card)));
          const run = begin("exam");
          run.answers = qs.map((q, i) => (q.correct + Number(i < 3)) % 3);
          assert.equal(score(run, qs), 7);
          assert.deepEqual(missed(run, qs), qs.slice(0, 3));
          run.retry = qs.slice(0, 3).map((q) => q.correct);
          assert.equal(score(run, qs), 7);
        }
      });
    },
  );
}
test("English, Spanish and Korean search supports accents, spaces and Hangul", () => {
  const words = dictionary(course("itf"));
  for (const query of ["do jang", "sala de practica", "training hall", "도장"]) {
    assert.ok(words.filter((c) => matches(c, query)).some((c) => c.prompt[0] === "Dojang"));
  }
  assert.equal(words.length, new Set(words.map((c) => c.ko)).size);
});
test("Each term and translation maps to an independent, complete MP3 clip", () => {
  const audio = readFileSync(new URL("voice.mp3", import.meta.url));
  const used = new Set<string>();
  for (const track of ["itf", "kukki"] as const) {
    for (const word of dictionary(course(track))) {
      for (const key of ["ko-" + word.ko, "es-" + word.answer[0], "en-" + word.answer[1]]) {
        used.add(key);
        assert.ok(clips[key], key);
        const [start, size] = clips[key];
        assert.ok(size > 3000 && start + size <= audio.length);
        assert.equal(audio.readUInt16BE(start) & 0xffe0, 0xffe0);
      }
    }
  }
  assert.deepEqual(used, new Set(Object.keys(clips)));
  let offset = 0;
  for (const [start, size] of Object.values(clips)) {
    assert.equal(start, offset);
    offset += size;
  }
  assert.equal(offset, audio.length);
});
test("Only a score of 8 or better earns the test star. Stars persist across replays and stay on their own belt and program", () => {
  const book: RecordBook = {};
  saveResult(book, "itf", 1, "learn", 0);
  saveResult(book, "itf", 1, "exam", 7);
  assert.deepEqual(stars(book.itf![1]), [true, false, false]);
  saveResult(book, "itf", 1, "exam", 8);
  saveResult(book, "itf", 1, "exam", 2);
  assert.deepEqual(stars(book.itf![1]), [true, false, true]);
  assert.deepEqual(stars(book.kukki?.[1]), [false, false, false]);
  assert.deepEqual(stars(book.itf?.[0]), [false, false, false]);
});
