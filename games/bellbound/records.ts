import { gardens } from "./gardens.ts";
import type { Run } from "./game.ts";

interface RecordEntry {
  time: number;
  wings: number;
  clean: boolean;
}
export type Records = RecordEntry[];
const key = "bellbound-gardens-v1";
export function readRecords(): Records {
  const records: Records = [];
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "[]");
    for (const r of data) {
      if (
        !r ||
        !Number.isFinite(r.time) ||
        r.time <= 0 ||
        !Number.isInteger(r.wings) ||
        r.wings < 0 ||
        r.wings > 3 ||
        records.length === gardens.length
      )
        break;
      records.push({ time: r.time, wings: r.wings, clean: !!r.clean });
    }
  } catch {
    /* Records are optional in private browsing. */
  }
  return records;
}
function keepBest(records: Records, level: number, result: RecordEntry) {
  const previous = records[level];
  records[level] = {
    time: Math.min(previous?.time ?? Infinity, result.time),
    wings: Math.max(previous?.wings ?? 0, result.wings),
    clean: !!previous?.clean || result.clean,
  };
}
export function save(records: Records, run: Run) {
  if (!run.won) return;
  readRecords().forEach((stored, i) => keepBest(records, i, stored));
  keepBest(records, run.level, { time: run.time, wings: run.wings, clean: run.falls === 0 });
  try {
    localStorage.setItem(key, JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}
export const collected = (scores: Records) => scores.reduce((sum, r) => sum + r.wings, 0);
export const scarves = ["Poppy", "River", "Orchid", "Sunrise"];
export const costume = (scores: Records) => Math.floor(collected(scores) / 6);
