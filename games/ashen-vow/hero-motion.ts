import { fx, type Enemy, type State } from "./sim.ts";
import { clamp, ease, mix, type Sprite } from "./combat-fx.ts";

const { max, min, sin, PI } = Math;
export type Cel = { img: Sprite; anchor: number; size: number };

// A ready sword is not a pending swing. Enter windup only when a foe is
// exposed, in sword range, or about to cross it at its current speed.
export function imminentSwing(
  s: Pick<State, "swing" | "dash" | "enemies">,
  previous?: Enemy[],
) {
  if (s.swing > 4 || s.dash) return false;
  return s.enemies.some((e) => {
    if (e.open > s.swing || e.x <= 215) return true;
    const last = previous?.find((p) => p.id === e.id);
    const closing = last ? max(0, last.x - e.x) : 0;
    return e.x - 3 * closing <= 215;
  });
}
export type Cast = {
  kind: number;
  start: number;
  // Landing and the highest target are measured in hero heights.
  end: number;
  crest: number;
  lift: number;
};
export type Step = {
  x: number;
  y: number;
  frame: number;
  turn: number;
};

// Use one curve for the sword and the contact time of every target it crosses.
// The last third of the animation is the rebound, ending back in guard.
const launch = 0.056,
  traverse = 0.19;
export function cutTime(x: number, end: number) {
  return launch + traverse * clamp((x - 0.41) / end);
}
export function tideTime(x: number, edge: number) {
  return 0.075 + 0.252 * clamp((x - 0.2) / edge);
}
export function waveFront(t: number, edge: number) {
  return 0.2 + edge * ((t - 0.075) / 0.252);
}
function smooth(x: number) {
  const f = clamp(x);
  return f * f * (3 - 2 * f);
}
export function dashPose(cast: Cast, age: number, reduced: boolean): Step {
  const { end, crest, lift } = cast;
  if (age < launch)
    return { frame: 0, x: -0.09 * ease(age / launch), y: 0, turn: 0 };
  if (age < launch + traverse) {
    const f = clamp((age - launch) / traverse);
    const x = end * f;
    const peak = max(0.22, min(0.74, (crest - 0.42) / end));
    const arc = f < peak ? f / peak : (1 - f) / (1 - peak);
    const rise = smooth(arc);
    return {
      x,
      y: -0.17 * sin(f * PI) - lift * rise,
      frame: f < 0.17 ? 1 : f < peak + 0.14 ? 2 : 4,
      turn: reduced ? 0 : 0.11 * sin(f * PI * 2),
    };
  }
  if (age < 0.318)
    return {
      frame: 5,
      x: end + 0.125 * ease((age - launch - traverse) / 0.072),
      y: 0,
      turn: 0,
    };
  if (age < 0.465) {
    const f = (age - 0.318) / 0.147;
    return {
      frame: 3,
      x: mix(end + 0.125, 0, smooth(f)),
      y: -sin(PI * f) * (reduced ? 0.27 : 0.73),
      turn: reduced ? 0 : -sin(f * PI) * 0.73,
    };
  }
  return { frame: 0, x: 0, y: 0, turn: 0 };
}

export function spellPose(kind: number, age: number) {
  if (kind === fx.fury && age < 0.55)
    return age < 0.174 ? 4 : age < 0.354 ? 3 : 5;
  if (kind === fx.frost && age < 0.55)
    return age < 0.153 ? 0 : age < 0.376 ? 2 : 1;
  if (kind === fx.storm && age < 0.55)
    return age < 0.114 ? 4 : age < 0.384 ? 3 : 1;
  if (kind === fx.bolt && age < 0.293)
    return age < 0.115 ? 3 : age < 0.245 ? 2 : 0;
  if (kind === fx.bloom && age < 0.34) return age < 0.2 ? 4 : 5;
  if (kind === fx.tide && age < 0.31)
    return age < 0.075 ? 0 : age < 0.232 ? 1 : 5;
  return -1;
}
