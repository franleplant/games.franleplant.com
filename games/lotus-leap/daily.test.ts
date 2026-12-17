import assert from "node:assert/strict";
import { test } from "node:test";
import { challengeDay, dailyMap, launch, recordWin, utcDay } from "./daily.ts";
import { hop, moves, pond, remaining, type State } from "./puzzle.ts";

test("shared dates are UTC calendar dates, never future puzzles or invalid dates", () => {
  const today = "2027-05-01";
  for (const bad of [null, "", "2027-02-29", "2027-13-00", "2027-05-02", "2026-12-16", "<date>"]) {
    assert.equal(challengeDay(bad, today), today);
  }
  assert.equal(challengeDay(launch, today), launch);
  assert.equal(challengeDay("2028-02-29", "2028-03-01"), "2028-02-29");
  assert.equal(utcDay(Date.parse("2027-05-01T21:00:00-03:00")), "2027-05-02");
  assert.equal(dailyMap(launch), "oo.oo/o.oFo/.o..L/..ooo");
});

test("two years of distinct daily ponds each have a choice and exactly one legal solution", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 731; i++) {
    const day = utcDay(Date.parse(launch) + i * 86_400_000);
    const map = dailyMap(day);
    assert.ok(!seen.has(map), day);
    seen.add(map);
    const level = pond(map);
    assert.ok(moves(level, level.start).filter((n) => n !== undefined).length >= 2);
    const queue: State[] = [level.start];
    let wins = 0;
    while (queue.length) {
      const state = queue.pop()!;
      if (state.at === level.goal) {
        assert.equal(remaining(state), 0);
        wins++;
        continue;
      }
      for (const n of moves(level, state)) if (n !== undefined) queue.push(hop(state, n));
    }
    assert.equal(wins, 1, day);
  }
});

test("replay and older results preserve streaks and a missed day resets them", () => {
  const first = recordWin("2026-12-31");
  const second = recordWin("2027-01-01", first);
  assert.equal(second.count, 2);
  assert.deepEqual(recordWin(second.day, second), second);
  assert.deepEqual(recordWin(first.day, second), second);
  assert.equal(recordWin("2027-01-03", second).count, 1);
});
