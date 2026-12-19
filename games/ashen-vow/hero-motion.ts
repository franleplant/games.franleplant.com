import { fx, type Enemy, type State } from "./sim.ts";
import { clamp, mix, type Sprite } from "./combat-fx.ts";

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
// Keep the crossing locked to cutTime. Match its velocity with short
// acceleration and braking ramps whose travel is capped on wide arenas.
const landing = launch + traverse;
const brakeTime = 0.06,
  brakeDistance = 0.125;
const returnStart = 0.318,
  returnEnd = 0.465;
export function dashPhase(t: number) {
  const hop = clamp((t - returnStart) / (returnEnd - returnStart));
  return {
    drive: smooth((t - 0.026) / 0.052),
    brake: smooth((t - landing + 0.047) / 0.047),
    // Seat the leading foot on the crossing's final tick. The hips catch
    // the remaining skid before the reverse spring begins.
    plant:
      smooth((t - landing + 0.033) / 0.033) *
      (1 - smooth((t - landing - 0.016) / 0.056)),
    hop: smooth(hop),
    recoil: sin(PI * hop) ** 2,
    settle: sin(PI * clamp((t - returnEnd + 0.016) / 0.051)) ** 2,
  };
}

// The blade crosses at full speed. Track the planted sole separately from
// the moving body through the short braking interval.
export function dashFootTravel(t: number, x: number) {
  if (t < launch) return x;
  if (t < landing || t > returnStart) return 0;
  // Invert the same capped, constant-deceleration curve used by dashPose.
  const dt = t - landing;
  const f = 1 - max(0, 1 - dt / brakeTime) ** 2;
  const speed = x / (traverse + 0.5 * brakeTime * f);
  if (speed * brakeTime <= 2 * brakeDistance)
    return speed * 0.5 * brakeTime * f;
  if (dt * (x - brakeDistance) >= 2 * brakeDistance * traverse)
    return brakeDistance;
  // While braking over a fixed distance, x = span*v - (dt*v)^2/(4*d).
  const span = traverse + dt;
  const velocity =
    (2 * x) / (span + Math.sqrt(span ** 2 - (dt ** 2 * x) / brakeDistance));
  return x - velocity * traverse;
}
export function dashPose(cast: Cast, age: number, reduced: boolean): Step {
  const { end, crest, lift } = cast;
  const speed = end / traverse;
  const gather = min(0.024, 0.16 / speed);
  const skid = min(brakeTime, (2 * brakeDistance) / speed);
  if (age < launch) {
    const load = smooth(age / (launch - gather));
    const push = clamp(1 - (launch - age) / gather);
    return {
      frame: 0,
      x: 0.5 * speed * gather * (push ** 2 - load),
      y: 0,
      turn: reduced ? 0 : 0.09 * (load - push),
    };
  }
  if (age < landing) {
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
  const { hop, recoil, settle } = dashPhase(age);
  const distance = 0.5 * speed * skid;
  if (age < returnStart) {
    const decel = 1 - clamp((age - landing) / skid);
    return {
      frame: 5,
      x: end + distance * (1 - decel ** 2),
      y: 0,
      turn: reduced
        ? 0
        : -0.14 * sin((PI * (age - landing)) / (returnStart - landing)),
    };
  }
  return {
    frame: age < returnEnd ? 3 : 0,
    x: mix(end + distance, 0, hop),
    y: -(reduced ? 0.27 : 0.73) * recoil,
    turn: reduced ? 0 : -0.73 * recoil + 0.07 * settle,
  };
}

export function spellDuration(kind: number) {
  if (kind === fx.fury || kind === fx.frost || kind === fx.storm) return 0.55;
  if (kind === fx.bolt) return 0.293;
  if (kind === fx.bloom) return 0.34;
  if (kind === fx.tide) return 0.31;
  return 0;
}

export function spellPose(kind: number, age: number) {
  if (age < 0 || age >= spellDuration(kind)) return -1;
  if (kind === fx.fury) return age < 0.174 ? 4 : age < 0.354 ? 3 : 5;
  if (kind === fx.frost) return age < 0.153 ? 0 : age < 0.376 ? 2 : 1;
  if (kind === fx.storm) return age < 0.114 ? 4 : age < 0.384 ? 3 : 1;
  if (kind === fx.bolt) return age < 0.115 ? 3 : age < 0.245 ? 2 : 0;
  if (kind === fx.bloom) return age < 0.2 ? 4 : 5;
  if (kind === fx.tide) return age < 0.075 ? 0 : age < 0.232 ? 1 : 5;
  return -1;
}
