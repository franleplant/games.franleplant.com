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
];
export function grade(mission: number, score: number) {
  return "CBAS"[
    missions[mission].ranks.filter((level) => score >= level).length
  ];
}
export function record(mission: number) {
  try {
    const [best, clear] = JSON.parse(
      localStorage.getItem("stormline-" + mission) ?? "[0,0]",
    );
    if (
      Number.isSafeInteger(best) &&
      Number.isSafeInteger(clear) &&
      best >= clear &&
      clear >= 0
    )
      return { best: Number(best), clear: Number(clear) };
  } catch {}
  return { best: 0, clear: 0 };
}
export function save(mission: number, score: number, won: boolean) {
  const { best, clear } = record(mission);
  try {
    localStorage.setItem(
      "stormline-" + mission,
      JSON.stringify([
        Math.max(score, best),
        won ? Math.max(score, clear) : clear,
      ]),
    );
  } catch {}
  return score > best;
}
