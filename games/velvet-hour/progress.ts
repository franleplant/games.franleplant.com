import {
  apply,
  begin,
  kitCost,
  scene,
  type Action,
  type Board,
  type RecordBook,
} from "./engine.ts";
import { jobs } from "./jobs.ts";
import { secret, support } from "./story.ts";

export type Save = RecordBook & {
  brief: boolean;
  actions: Action[];
  ending: number;
  who: number;
};
export function fresh(gentle = false): Save {
  return {
    jobs: [],
    kit: 0,
    gentle,
    brief: true,
    actions: [],
    ending: -1,
    who: 1,
  };
}
function bounded(v: unknown, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < max;
}
// Revisit a chapter with only the trust and tools earned before that night.
export function rewind(save: Save, index: number): Save | undefined {
  if (!bounded(index, save.jobs.length)) return;
  const next = fresh(save.gentle);
  next.jobs = save.jobs.slice(0, index);
  if (support(next).letters >= kitCost[save.kit]) next.kit = save.kit;
  return next;
}
// A run is saved as a compact transcript. Replaying legal actions validates
// a checkpoint and keeps undo available after closing the browser.
export function restore(
  value: unknown,
): { save: Save; history: Board[] } | undefined {
  if (!value || typeof value !== "object") return;
  const save = value as Save;
  if (
    typeof save.gentle !== "boolean" ||
    typeof save.brief !== "boolean" ||
    !Array.isArray(save.jobs) ||
    save.jobs.length > jobs.length ||
    !Array.isArray(save.actions) ||
    !bounded(save.kit, kitCost.length) ||
    !bounded(save.who, 3)
  )
    return;
  const complete = save.jobs.length === jobs.length;
  for (let j = 0; j < save.jobs.length; j++) {
    const r = save.jobs[j];
    if (
      !r ||
      typeof r.letter !== "boolean" ||
      !bounded(r.beat, Number.MAX_SAFE_INTEGER) ||
      !r.beat ||
      !bounded(r.alarm, 9) ||
      (j === jobs.length - 1 ? r.side !== 0 : r.side !== 1 && r.side !== 2)
    )
      return;
  }
  if (support(save).letters < kitCost[save.kit]) return;
  if (
    save.ending !== -1 &&
    (!complete || !bounded(save.ending, secret(save) ? 3 : 2))
  )
    return;
  if ((complete || save.brief) && save.actions.length) return;
  const history: Board[] = [];
  if (!complete) {
    const s = scene(save);
    let b = begin(s);
    if (save.who >= b.crew.length) return;
    history.push(b);
    for (const a of save.actions) {
      if (
        !a ||
        !["move", "skill", "kit", "end", "encore", "smoke"].includes(a.kind)
      )
        return;
      if (a.kind !== "end" && !bounded(a.who, b.crew.length)) return;
      const next = apply(s, b, a);
      if (!next) return;
      b = next;
      history.push(b);
    }
  }
  return { save, history };
}
