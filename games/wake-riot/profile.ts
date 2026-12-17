import { courses, type Mode } from "./courses.ts";
import { Race, type Sample } from "./race.ts";

const key = "wake-riot.1";
export type RecordBook = { time: number; flags: number; ghost?: Sample[] };
export type Profile = {
  skin: number;
  hull: number;
  mute: boolean;
  music: boolean;
  index: number;
  starts: number;
  tour: RecordBook[];
  ghost: RecordBook[];
  daily: RecordBook;
  day: string;
  days: number;
};
export const times = () => courses.map(() => ({ time: 0, flags: 0 }));
export function fresh(): Profile {
  return {
    skin: 0,
    hull: 0,
    index: 0,
    mute: false,
    music: true,
    starts: 0,
    tour: times(),
    ghost: times(),
    daily: { time: 0, flags: 0 },
    day: "",
    days: 0,
  };
}
export const stars = (flags: number) =>
  [1, 2, 4, 8].filter((n) => (flags & n) > 0).length;
export function total(p: Profile) {
  return p.tour.reduce((sum, r) => sum + stars(r.flags), 0);
}
export const hullCost = [0, 5, 14],
  skinCost = [0, 0, 3, 8, 12, 20, 29];
export function lock(p: Profile, i: number) {
  if (i > 0 && !p.tour[i - 1].time) return "Finish " + courses[i - 1].name;
  if (i >= 3 && total(p) < 6) return "Earn 6 tour stars";
  if (i >= 6 && total(p) < 14) return "Earn 14 tour stars";
  return "";
}
export function valid(raw: Profile) {
  const score = (b: RecordBook) =>
    !!b &&
    Number.isFinite(b.time) &&
    b.time >= 0 &&
    Number.isInteger(b.flags) &&
    b.flags >= 0 &&
    b.flags <= 15 &&
    (!b.ghost ||
      (Array.isArray(b.ghost) &&
        b.ghost.every(
          (row) =>
            Array.isArray(row) &&
            row.length === 7 &&
            row.every(Number.isFinite),
        )));
  return (
    !!raw &&
    Array.isArray(raw.tour) &&
    raw.tour.length === 9 &&
    raw.tour.every(score) &&
    Array.isArray(raw.ghost) &&
    raw.ghost.length === 9 &&
    raw.ghost.every(score) &&
    score(raw.daily) &&
    typeof raw.day === "string" &&
    typeof raw.mute === "boolean" &&
    typeof raw.music === "boolean" &&
    [raw.hull, raw.skin, raw.index, raw.days, raw.starts].every(
      (n) => Number.isInteger(n) && n >= 0,
    ) &&
    raw.index < courses.length &&
    raw.hull < hullCost.length &&
    raw.skin < skinCost.length
  );
}
export function loadProfile(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as Profile;
    if (valid(raw)) return raw;
  } catch {}
  return fresh();
}
export type Change = "skin" | "hull" | "mute" | "music" | "starts" | Mode;

function faster(a: RecordBook, b: RecordBook) {
  const winner = b.time && (!a.time || b.time < a.time) ? b : a;
  return { ...winner, flags: a.flags | b.flags };
}
export function merge(p: Profile, disk: Profile, change: Change): Profile {
  const sameDay = p.day === disk.day;
  return {
    ...disk,
    skin: change === "skin" ? p.skin : disk.skin,
    hull: change === "hull" ? p.hull : disk.hull,
    mute: change === "mute" ? p.mute : disk.mute,
    music: change === "music" ? p.music : disk.music,
    starts: Math.max(p.starts, disk.starts + Number(change === "starts")),
    index: change === "tour" ? p.index : disk.index,
    tour: p.tour.map((race, i) => faster(race, disk.tour[i])),
    ghost: p.ghost.map((race, i) => faster(race, disk.ghost[i])),
    daily: sameDay
      ? faster(p.daily, disk.daily)
      : p.day > disk.day
        ? p.daily
        : disk.daily,
    day: p.day > disk.day ? p.day : disk.day,
    days: Math.max(p.days, disk.days),
  };
}
export function save(p: Profile, change: Change) {
  try {
    const next = merge(p, loadProfile(), change);
    localStorage.setItem(key, JSON.stringify(next));
    p.tour = next.tour;
    p.ghost = next.ghost;
    p.starts = next.starts;
    p.index = next.index;
    p.daily = next.daily;
    p.day = next.day;
    p.days = next.days;
    return true;
  } catch {
    return false;
  }
}
export function book(
  p: Profile,
  mode: Mode,
  index: number,
  day: string,
): RecordBook {
  return mode === "daily"
    ? p.day === day
      ? p.daily
      : { time: 0, flags: 0 }
    : p[mode][index];
}
export function complete(p: Profile, r: Race, index: number, day: string) {
  const before = total(p);
  const b = book(p, r.mode, index, day);
  const old = b.time;
  const c = r.track.config;
  const flags =
    r.mode === "tour"
      ? 1 +
        (r.rank <= 3 ? 2 : 0) +
        (r.rank === 1 ? 4 : 0) +
        ((
          c.task === "clean" ? r.challenge <= c.target : r.challenge >= c.target
        )
          ? 8
          : 0)
      : (1 << r.medals) - 1;
  const delta = stars(b.flags | flags) - stars(b.flags);
  b.flags |= flags;
  const best = !old || r.time < old;
  if (best) {
    b.time = r.time;
    if (r.mode !== "tour") b.ghost = r.record;
  }
  if (r.mode === "daily") {
    if (p.day !== day) p.days++;
    p.day = day;
    p.daily = b;
  }
  if (r.mode === "tour")
    p.index =
      !lock(p, index + 1) && index + 1 < courses.length ? index + 1 : index;
  const unlocked = (cost: number) => cost > before && cost <= total(p);
  return {
    best,
    old,
    flags,
    delta,
    hull: hullCost.findIndex(unlocked),
    paint: skinCost.some(unlocked),
  };
}
export function time(v: number) {
  if (!v) return "--:--.--";
  const n = Math.round(v * 100);
  return (
    Math.floor(n / 6000) +
    ":" +
    String(Math.floor(n / 100) % 60).padStart(2, "0") +
    "." +
    String(n % 100).padStart(2, "0")
  );
}
