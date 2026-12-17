import { fits } from "../../src/checkpoint.ts";
import { Flight, bossNames, fresh, restore, type Save } from "./sim.ts";
import { cast, chapters, type Line } from "./story.ts";

const types = new Set<string>([
  "gun",
  "hub",
  "box",
  "mirror",
  "wing",
  "fang",
  "torpedo",
  "mines",
  "rock",
  "bomber",
  "shade",
  ...Object.keys(bossNames),
]);
for (const c of chapters)
  for (const l of c.legs)
    for (const ev of l.events) if (typeof ev[2] !== "string") types.add(ev[1]);

export function flightState(f: Flight) {
  const { missiles, locks, painting, fx, ...state } = f;
  return {
    ...state,
    missiles: missiles.map((m) => ({ ...m, target: m.target.id })),
  };
}
export function recoverFlight(d: ReturnType<typeof flightState>, base: Save) {
  const save = restore(JSON.stringify(d?.save));
  if (
    !save ||
    save.leg !== base.leg ||
    save.chapter !== base.chapter ||
    save.story !== base.story ||
    save.done ||
    save.intermission
  )
    return;
  const f = new Flight(save);
  const sample = flightState(f);
  const ship = new Flight(fresh()).add("wing", 0, 0, 0, 1);
  const line = (l: Line) =>
    Array.isArray(l) &&
    Object.hasOwn(cast, l[0]) &&
    typeof l[1] === "string" &&
    !/[<>]/.test(l[1]);
  if (
    !fits(d, sample) ||
    d.status !== "live" ||
    !Number.isInteger(d.event) ||
    d.event < 0 ||
    d.event > f.leg.events.length ||
    (d.boss !== undefined && !Object.hasOwn(bossNames, d.boss)) ||
    (d.line !== undefined && !line(d.line)) ||
    !d.history.every(line) ||
    !d.actors.every((s) => fits(s, ship) && types.has(s.type)) ||
    !d.shots.every((s) =>
      fits(s, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, damage: 0 }),
    ) ||
    !d.missiles.every((m) =>
      fits(m, { x: 0, y: 0, z: 0, age: 0, damage: 0, target: 0 }),
    )
  )
    return;
  for (const k of Object.keys(sample))
    if (k !== "missiles" && k !== "save")
      Object.assign(f, { [k]: d[k as keyof typeof d] });
  f.missiles = d.missiles.flatMap((m) => {
    const target = f.actors.find((a) => a.id === m.target);
    return target ? [{ ...m, target }] : [];
  });
  return f;
}
