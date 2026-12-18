import { dailyMission } from "./network.ts";
const key = "stormline-patrol";
const day = 86400000;
export function patrol(now = Date.now()) {
  const today = Math.floor(now / day);
  let streak = 0,
    best = 0;
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      data &&
      Number.isSafeInteger(data.streak) &&
      data.streak > 0 &&
      Number.isSafeInteger(data.score) &&
      data.score > 0
    ) {
      if (data.day === today || data.day === today - 1) streak = data.streak;
      if (data.day === today) best = data.score;
    }
  } catch {}
  return { today, mission: dailyMission(now), streak, best };
}
export function finishPatrol(start: number, score: number) {
  const { today, streak, best } = patrol(start);
  const result = {
    day: today,
    streak: best ? streak : streak + 1,
    score: Math.max(score, best),
  };
  try {
    // A sortie can finish after midnight with another tab on a new patrol.
    const old = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!old || !Number.isSafeInteger(old.day) || old.day <= today)
      localStorage.setItem(key, JSON.stringify(result));
  } catch {
    try {
      localStorage.setItem(key, JSON.stringify(result));
    } catch {}
  }
  return result;
}
