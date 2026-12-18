import { bosses, chapters, tasks } from "./story.ts";
import type { State } from "./sim.ts";

export const kits = [
  {
    name: "Manta",
    type: "Multirole",
    detail:
      "Balanced flight and rapid cannon fire. A steady choice for learning the tether.",
  },
  {
    name: "Kestrel",
    type: "Interceptor",
    detail:
      "15% faster in open air. Dash every 1.1 seconds to cut back through incoming volleys.",
  },
  {
    name: "Trident",
    type: "Scattergun",
    detail:
      "Three guns fire in a fan. Close in to hit one target with all three shots.",
  },
  {
    name: "Lance",
    type: "Railgun",
    detail:
      "Heavy rounds punch through multiple targets. Line up a row of enemies before firing.",
  },
  {
    name: "Lifeline",
    type: "Rescue",
    detail:
      "Revive your partner in half a second. Each overload repairs one hull point on both active ships.",
  },
  {
    name: "Tempest",
    type: "Arc cannon",
    detail:
      "Lightning jumps to two nearby enemies. Pull the swarm together to start a chain reaction.",
  },
];
export const tactics = [
  "Sweep the line through Leviathan, pull away and come back for another pass.",
  "Open Bastion’s armor with the line or fire while the claws wind up.",
  "Slip through gaps in Vesper’s spirals. Dash across the second ring.",
  "Break sideways when Razor lines up a charge.",
  "Cut through the escorts before lining up a pass on Cathedral.",
  "Hold your dash for the charge. Cut through the sun as its wings close.",
];
const thresholds = [
  [160, 170, 175],
  [225, 240, 250],
  [230, 255, 275],
  [180, 195, 210],
  [375, 415, 460],
  [385, 415, 465],
  [405, 460, 510],
  [715, 775, 855],
  [350, 385, 430],
  [605, 650, 710],
  [700, 880, 985],
  [340, 370, 410],
];
const stormThresholds = [
  [265, 280, 300],
  [365, 385, 410],
  [385, 420, 460],
  [320, 350, 375],
  [610, 675, 780],
  [660, 705, 765],
  [735, 805, 875],
  [1170, 1295, 1370],
  [595, 660, 730],
  [1000, 1135, 1235],
  [1210, 1470, 1585],
  [655, 715, 815],
];
export const stormStart = 3 + chapters.length;
export const chapterIndex = (mission: number) =>
  (mission - 3) % chapters.length;
export const lastChapter = (mission: number) =>
  chapterIndex(mission) === chapters.length - 1;
export const missions = [
  {
    name: "Breakwater",
    rule: "Normal · Auto-revive",
    ranks: [245000, 280000, 305000],
  },
  {
    name: "Tempest",
    rule: "Hard · 1.5× score",
    ranks: [430000, 495000, 535000],
  },
  {
    name: "Abyss",
    rule: "Rescue only · 2× score",
    ranks: [675000, 780000, 850000],
  },
  ...chapters.map((c, i) => ({
    name: c.name,
    rule: "Chapter " + (i + 1) + " · " + bosses[c.boss],
    ranks: thresholds[i].map((n) => n * 1000),
  })),
  ...chapters.map((c, i) => ({
    name: c.name + " · Storm",
    rule: "Chapter " + (i + 1) + " · " + bosses[c.boss],
    ranks: stormThresholds[i].map((n) => n * 1000),
  })),
];
export const lastMission = missions.length - 1;
export function grade(mission: number, score: number) {
  return "CBAS"[
    missions[mission].ranks.filter((level) => score >= level).length
  ];
}
export const medalNames = ["Victory", "Both hulls at 3+", "Rank A or S"];
export const trails = [
  { name: "Ion", medals: 0, colors: ["#47efff", "#ffb131"] },
  { name: "Aurora", medals: 3, colors: ["#52ffa4", "#9774ff"] },
  { name: "Solar flare", medals: 9, colors: ["#ff462a", "#ffbf29"] },
  { name: "Frost", medals: 18, colors: ["#84aaff", "#d0fdff"] },
  { name: "Siren", medals: 36, colors: ["#ff4395", "#9234ef"] },
  { name: "Eclipse", medals: 54, colors: ["#ffe594", "#fff"] },
  { name: "Prism", medals: 72, colors: ["#ff3571", "#6fffe4"] },
];
export function medalCount() {
  return missions.slice(3).reduce((sum, _, i) => {
    const flags = record(i + 3).flags;
    return sum + medalNames.filter((_, bit) => flags & (1 << bit)).length;
  }, 0);
}
export function unlocked() {
  const count = medalCount();
  return trails.filter((t) => t.medals <= count);
}
export function earned(
  mission: number,
  s: Pick<State, "status" | "pilots" | "score">,
) {
  if (s.status !== "won") return 0;
  return (
    1 |
    (s.pilots.every((p) => p.hp >= 3) ? 2 : 0) |
    (s.score >= missions[mission].ranks[1] ? 4 : 0)
  );
}
export function record(mission: number) {
  try {
    const [best, clear, flags = 0] = JSON.parse(
      localStorage.getItem("stormline-" + mission) ?? "[]",
    );
    if (
      Number.isSafeInteger(best) &&
      Number.isSafeInteger(clear) &&
      best >= clear &&
      clear >= 0
    )
      return {
        best: Number(best),
        clear: Number(clear),
        flags: (Number(flags) & 7) | (clear > 0 ? 1 : 0),
      };
  } catch {}
  return { best: 0, clear: 0, flags: 0 };
}
export function save(
  mission: number,
  s: Pick<State, "status" | "pilots" | "score">,
) {
  const { best, clear, flags } = record(mission);
  const medals = earned(mission, s);
  try {
    localStorage.setItem(
      "stormline-" + mission,
      JSON.stringify([
        Math.max(s.score, best),
        medals ? Math.max(s.score, clear) : clear,
        flags | medals,
      ]),
    );
  } catch {}
  return s.score > best;
}
export function preference(key: string, min: number, max: number) {
  try {
    const n = Number(localStorage.getItem("stormline-" + key));
    if (Number.isInteger(n) && n >= min && n <= max) return n;
  } catch {}
  return min;
}
export function remember(key: string, value: number) {
  try {
    localStorage.setItem("stormline-" + key, String(value));
  } catch {}
}
export function objective(s: State) {
  const time = Math.ceil(s.remaining) + "s";
  const count = Math.floor(s.progress) + " / " + s.goal;
  const health = Math.ceil(s.integrity) + "%";
  switch (s.objective) {
    case "light":
      return "Buoys  " + count + "   ·   " + time;
    case "reflect":
      return "Returns  " + count + "   ·   " + time;
    case "survive":
      return "Survive  " + time;
    case "escort":
      return "Beacon  " + health + "   ·   " + time;
    case "intercept":
      return "Stopped  " + count + "   ·   " + health;
    default:
      return "";
  }
}
export function instruction(s: State) {
  const guardian = s.enemies.find((e) => e.kind === 4);
  if (guardian) return tactics[guardian.boss];
  if (s.objective === "escort" && s.integrity < 70)
    return "Pass the line through the beacon to repair it";
  return tasks[s.objective][1];
}
