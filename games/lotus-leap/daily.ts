import { hop, moves, pond, type Pond, type State } from "./puzzle.ts";

const dayLength = 86_400_000;
export const launch = "2026-12-17";

export function utcDay(time = Date.now()) {
  return new Date(time).toISOString().slice(0, 10);
}

export function challengeDay(requested: string | null, today = utcDay()) {
  if (!requested || !/^\d{4}-\d\d-\d\d$/.test(requested) || requested < launch || requested > today)
    return today;
  const time = Date.parse(requested);
  return Number.isFinite(time) && utcDay(time) === requested ? requested : today;
}

// Stop as soon as a second solution is found. Plain pads only, so a first-time
// visitor can play without learning the campaign's special tiles.
function solutions(level: Pond, state: State): number {
  if (state.at === level.goal) return 1;
  let count = 0;
  for (const next of moves(level, state)) {
    if (next === undefined) continue;
    count += solutions(level, hop(state, next));
    if (count > 1) break;
  }
  return count;
}

export function dailyMap(day: string) {
  const serial = Date.parse(day) / dayLength;
  let seed = serial;
  function random(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * n);
  }
  // Cycle through 20 starts × 12 non-aligned goals × 3 pad counts.
  // Avoid starting a corner frog next to a lotus that blocks its only choice.
  const frog = (serial * 7) % 20;
  const offset = ((serial % 20) + Math.floor(serial / 20)) % 12;
  const x = ((frog % 5) + 1 + (offset % 4)) % 5;
  const y = (Math.floor(frog / 5) + 1 + Math.floor(offset / 4)) % 4;
  const size = 12 + ((serial + Math.floor(serial / 240)) % 3);
  const cells = Array.from({ length: 20 }, (_, i) => i).filter(
    (i) => i !== frog && i !== 5 * y + x,
  );
  for (let attempt = 0; attempt < 1024; attempt++) {
    const tiles = Array<string>(20).fill(".");
    tiles[frog] = "F";
    tiles[5 * y + x] = "L";
    for (let i = 0; i < size - 2; i++) {
      const j = i + random(cells.length - i);
      [cells[i], cells[j]] = [cells[j], cells[i]];
      tiles[cells[i]] = "o";
    }
    // Some endpoint pairs admit very few unique solutions. Try a different
    // flower on the same layout rather than searching indefinitely.
    if (attempt >= 128) {
      tiles[5 * y + x] = "o";
      tiles[cells[random(size - 2)]] = "L";
    }
    const map = tiles.join("").match(/.{5}/g)!.join("/");
    const level = pond(map);
    const choices = moves(level, level.start).filter((n) => n !== undefined);
    if (choices.length >= 2 && solutions(level, level.start) === 1) return map;
  }
  return "oo.oo/o.oFo/.o..L/..ooo";
}

export type Streak = { day: string; count: number };

export function recordWin(day: string, previous?: Streak): Streak {
  if (previous && previous.day >= day) return previous;
  const yesterday = utcDay(Date.parse(day) - dayLength);
  return { day, count: previous?.day === yesterday ? previous.count + 1 : 1 };
}

export function readStreak(): Streak | undefined {
  try {
    const value = JSON.parse(localStorage.getItem("lotus-streak") ?? "null");
    if (
      typeof value?.day === "string" &&
      value.day === challengeDay(value.day) &&
      Number.isSafeInteger(value.count) &&
      value.count > 0
    )
      return value;
  } catch {}
}
