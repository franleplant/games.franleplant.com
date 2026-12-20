import { fps, fx, move, type Enemy, type State } from "./sim.ts";
import { clamp, mix, type Mark, type Sprite } from "./combat-fx.ts";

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

// Ankle displacement about the same contact point used by the sole shadow.
export function sandalRoll(angle: number) {
  const c = Math.cos(angle),
    s = sin(angle);
  return { x: 0.091 * (1 - c) + 0.04 * s, y: 0.091 * s + 0.04 * (c - 1) };
}

// Touch the ball down already moving at road speed. Lower the heel, then
// peel it up about that same point before folding the shin under the hip.
export function sprintFoot(cycle: number, stride: number, yaw = 0) {
  const t = cycle - Math.floor(cycle);
  const support = 0.32;
  const catchToe = 1 - smooth(t / 0.081) + smooth((t - 0.88) / 0.12);
  const peel = smooth((t - 0.21) / (support - 0.21));
  const fold = smooth((t - support) / 0.213) * (1 - smooth((t - 0.533) / 0.33));
  const roll = 0.16 * catchToe + 0.59 * peel * (1 - smooth((t - 0.5) / 0.34));
  const pitch = roll + 0.57 * fold;
  // The heel leads the knee. Keep it behind the belt at maximum flexion,
  // then open the shin and sweep back into the next contact.
  const swing = clamp((t - support) / (1 - support));
  const travel = stride * (0.15 - t + smooth(swing));
  const lift =
    0.174 * fold +
    0.052 * sin(PI * swing) ** 2 +
    0.027 * sin(PI * clamp((t - 0.73) / 0.27)) ** 2;
  return {
    x: travel * Math.cos(yaw) + sandalRoll(roll).x - 0.073 * fold,
    z: travel * sin(yaw),
    y: sandalRoll(pitch).y + lift,
    pitch: -pitch,
  };
}

export const guardBeat = 2.62;
// Step the rear foot out first. The shoulders turn against the belt,
// then the lead heel rises around the ball as the point comes up.
export function guardCoil(progress: number) {
  const step = smooth(progress / 0.43);
  const load = smooth((progress - 0.12) / 0.73);
  const catchBlade = smooth((progress - 0.54) / 0.46);
  return { step, load, catchBlade, roll: 0.23 * catchBlade };
}

// Keep both soles planted. Transfer weight over two breaths, with the
// sword shoulder rising a little after the belt. Keep the portrait stiller.
export function readyGuard(time: number, menu: boolean) {
  const beat = time * guardBeat;
  const sway = (menu ? 0.32 : 1) * sin(0.5 * beat - 0.38);
  const breath = sin(beat) + 0.14 * sin(2 * beat);
  const follow = sin(beat - 0.52);
  // Let the point finish rising after the ribs. A slower transfer
  // through the knees keeps successive breaths from tracing one loop.
  const settle = menu ? 0 : sin(0.31 * beat - 0.21);
  const wrist = menu ? 0 : sin(beat - 0.87);
  return {
    right: -0.166,
    left: 0.19,
    shift: 0.018 + 0.014 * sway + 0.006 * settle,
    crouch:
      (menu ? 0.052 : 0.066) - 0.006 * breath + 0.004 * sway + 0.003 * settle,
    yaw: menu ? -0.49 : -0.36,
    pelvis: -0.14 - 0.035 * sway,
    twist: 0.21 + 0.041 * sway + 0.019 * follow,
    bank: 0.042 + 0.015 * breath - 0.01 * settle,
    lean: (menu ? 0.105 : 0.165) - 0.014 * breath + 0.018 * sway,
    look: 0.041 - 0.005 * breath + 0.006 * sway,
    headTurn: 0.02 * sway - 0.005 * follow,
    wind: 0.14 + 0.057 * follow,
    arm: (menu ? 0.95 : 0.78) + 0.026 * follow,
    elbow: 0.85 - 0.018 * breath,
    blade: (menu ? 0.47 : 0.39) + 0.018 * follow + 0.023 * wrist,
    sweep: menu ? 0.12 : 0.07 - 0.034 * settle,
    spread: 0.13,
    off: 0.18 + 0.016 * follow,
    bend: 1.25 - 0.022 * breath,
  };
}

// The forward sole catches the body first. The shoulders continue past
// the belt, rock back, then lower as the rear foot takes weight again.
export function stopPhase(age: number) {
  const catchStep = smooth(age / 0.071) * (1 - smooth((age - 0.084) / 0.116));
  const rock =
    smooth((age - 0.061) / 0.087) * (1 - smooth((age - 0.15) / 0.17));
  const settle = sin(PI * clamp((age - 0.17) / 0.21)) ** 2;
  return { catchStep, rock, settle };
}

// The block cue starts the intercept. The blade checks for two frames,
// then the rear hip takes the load and the lead knee catches the riposte.
export function parryPhase(age: number) {
  const shock =
    smooth((age + 0.008) * 60) * (1 - smooth((age - 0.048) / 0.041));
  const load = smooth(age / 0.082) * (1 - smooth((age - 0.09) / 0.055));
  const answer =
    smooth((age - 0.108) / 0.038) * (1 - smooth((age - 0.16) / 0.061));
  // Meet the blow on the first displayed frame. Let the gauntlets
  // stay vertical for two frames before yielding to the impact.
  const phase =
    age < 1 / 60
      ? mix(0.075, 0.14, smooth(age * 60))
      : age < 3 / 60
        ? mix(0.14, 0.29, (age * 60 - 1) / 2)
        : mix(0.29, 1, clamp((age - 0.05) / 0.171));
  return { phase, shock, load, answer };
}
// The head and weapon trail the ribs. The knee takes the load after
// the upper body checks, then carries the weight back into guard.
export function hitPhase(age: number) {
  const beat = (on: number, peak: number, hold: number, end: number) =>
    smooth((age - on) / (peak - on)) *
    (1 - smooth((age - hold) / (end - hold)));
  return {
    recoil: beat(-0.017, 0.013, 0.046, 0.139),
    lag: beat(-0.005, 0.028, 0.068, 0.17),
    // Leave the first checked drawing grounded. Return the leading
    // sandal before the rear step and the transition back to guard.
    flight: beat(1 / 60, 0.059, 0.064, 0.128),
    fold: smooth((age - 0.024) / 0.076),
    catchStep: beat(0.016, 0.091, 0.115, 0.234),
    reset: beat(0.104, 0.173, 0.19, 0.27),
    settle: beat(0.161, 0.214, 0.225, 0.27),
  };
}
// Keep the crossing locked to cutTime. Match its velocity with short
// acceleration and braking ramps whose travel is capped on wide arenas.
const landing = launch + traverse;
const brakeTime = 0.06,
  brakeDistance = 0.125;
const returnStart = 0.318,
  returnEnd = 0.465;
const snap = 2 / 60;
// First catch the road on the ball, then yield through the ankle and
// knee. Give the ribs another half frame to follow the belt down.
function contactRoll(age: number) {
  return 0.31 * smooth((age + 0.033) / 0.033) * (1 - smooth(age / 0.035));
}
function touchdown(age: number, peak: number, release: number) {
  const load = smooth(age / peak);
  const chest = peak + 0.008;
  return {
    roll: contactRoll(age),
    load,
    land: load * (1 - smooth((age - peak) / (release - peak))),
    fold:
      smooth((age - 0.008) / peak) *
      (1 - smooth((age - chest) / (release - chest))),
  };
}
export function dashPhase(t: number) {
  const hop = clamp((t - returnStart) / (returnEnd - returnStart));
  // Guard damping resumes at 500 ms. Allow for the extra frame of lag.
  const { roll, land, fold } = touchdown(t - returnEnd, 0.052, 0.165);
  // Leave the road steeply. Stretch the legs into the descent, carrying
  // a little downward speed through contact into the knee bend.
  const vault =
    hop < 0.5
      ? 1 - (1 - 2 * hop) ** 2.85
      : clipArc(hop, 0.5, 1, 1, 0, 0, -0.36);
  return {
    vault,
    // Sit back for two drawings. Free the hip before the point extends.
    coil: smooth(t / 0.016) * (1 - smooth((t - 0.03) / (launch - 0.03))),
    drive: smooth((t - launch + snap) / snap),
    flight:
      smooth((t - launch) / 0.036) *
      (1 - smooth((t - landing + 0.058) / 0.058)),
    brake: smooth((t - landing + 0.047) / 0.047),
    skidRoll: contactRoll(t - landing),
    // Seat the leading foot on the crossing's final tick. The hips catch
    // the remaining skid before the reverse spring begins.
    plant:
      smooth((t - landing + 0.033) / 0.033) *
      (1 - smooth((t - landing - 0.044) / 0.028)),
    // The trailing silk overtakes the body after the sole has stopped.
    whip:
      smooth((t - landing) / 0.032) * (1 - smooth((t - returnStart) / 0.055)) +
      0.46 * sin(PI * clamp((t - returnEnd + 0.034) / 0.069)) ** 2,
    hop: smooth(hop),
    recoil: sin(PI * hop) ** 2,
    roll,
    settle: land,
    fold,
  };
}

// The blade crosses at full speed. Track the planted sole separately from
// the moving body through the short braking interval.
export function dashFootTravel(t: number, x: number) {
  if (t < launch) return x;
  if (t < landing) return 0;
  // Release the sole into the tuck without jumping a full skid length.
  if (t > returnStart)
    return brakeDistance * (1 - smooth((t - returnStart) / 0.041));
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
// A close-range dodge needs enough room beyond the Lord to turn over
// without clipping his mane on takeoff. Carry the end of the pass after
// the blade crosses. Hold the extra travel through the planted skid.
export function duelDashOffset(t: number, x: number, ratio: number) {
  // Rush and feint recover to x=260. Allow for the recoil and backward
  // tuck on wide stages, keeping the lead boot inside the phone frame.
  const span = max(2.65, 260 * ratio + 1.38);
  if (t <= launch) return 0;
  if (t < landing) {
    const f = (t - launch) / traverse;
    return max(0, span - x / f) * smooth((f - 0.68) / 0.32);
  }
  if (t < returnStart) return max(0, span - x + dashFootTravel(t, x));
  return max(0, (span + brakeDistance) * (1 - dashPhase(t).hop) - x);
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
  const { hop, recoil, settle, vault } = dashPhase(age);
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
    y: reduced ? -0.27 * recoil : -1.31 * vault,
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

// The palm stops for two display frames. Compress only the recovery so
// projectile launch and the return to guard stay on the simulation clock.
export function castTime(age: number, hit: number, duration: number) {
  if (age <= hit) return age;
  return mix(
    hit,
    duration,
    clamp((age - hit - snap) / (duration - hit - snap)),
  );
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

const contact = 0.036;
// Seconds on the presentation clock. Keep the release speed independent
// of the time spent on the contact drawing.
const lightStop = 0.04;
const finisherStop = 0.08;
const counterStop = 0.1;
const signatureStop = 0.135;
const releaseHold = contact + lightStop;
const heavyHold = contact + finisherStop;

// The clip already checks at contact. Add only the tick rounding and
// the difference in weight for a critical or signature hit.
export function finisherTime(
  age: number,
  impact: number,
  heavy = true,
  hold = heavy ? finisherStop : lightStop,
) {
  const extra =
    min(1 / fps, max(0, impact - contact)) +
    max(0, hold - (heavy ? finisherStop : lightStop));
  return checkedTime(age, heavy ? heavyHold : releaseHold, 0.24, extra);
}

// The return hit can arrive on the pass, in the skid, or upside down.
// Keep the two road contacts on their original clock.
export function dashCounterTime(age: number, at: number, hold: number) {
  if (at > 0.381 || !hold) return age;
  const vault = at >= returnStart + 0.014;
  const skid = !vault && at >= landing;
  const key = vault
    ? (returnStart + returnEnd) / 2
    : skid
      ? landing + 0.02
      : 0.16;
  const enter = vault ? max(returnStart, at - 0.052) : min(key, at - 0.046);
  const resume = skid || vault ? returnEnd : max(landing, at + hold + 0.068);
  if (age <= enter || age >= resume) return age;
  if (age < at) return mix(enter, key, smooth((age - enter) / (at - enter)));
  const stop = min(hold, resume - at - 0.034);
  return mix(key, resume, smooth((age - at - stop) / (resume - at - stop)));
}

// The light cut gathers the lead sandal under the hip. The finisher
// accepts weight after touchdown, even if haste has finished the arm clip.
export function recoveryPhase(age: number, phase: number) {
  const gather = smooth((phase - 0.715) / 0.235);
  return {
    gather,
    spring: sin(PI * gather),
    ...touchdown(age - 0.255, 0.06, 0.095),
    wide: smooth((age - 0.193) / 0.062) * (1 - smooth((age - 0.29) / 0.054)),
    // Keep a bend after the returning foot touches down, even with haste.
    settle: smooth((age - 0.27) / 0.044) * (1 - smooth((age - 0.319) / 0.031)),
  };
}

export function signatureImpact(mark: Mark) {
  const cause = mark.cause ?? mark.kind;
  return (
    mark.breaksSeal ||
    mark.kind === fx.break ||
    cause === fx.fury ||
    cause === fx.frost ||
    cause === fx.storm ||
    cause === fx.shatter ||
    cause === fx.star
  );
}

// The engine emits Riposte for both a travelling dash return and a
// standing counter. A missed dash or cast has no recipient.
export function impactDuration(mark?: Mark, dashReturn = false) {
  if (!mark?.target) return 0;
  const { kind, damage, attack } = mark;
  if (signatureImpact(mark)) return signatureStop;
  if (
    mark.parried ||
    kind === fx.parry ||
    kind === fx.reflect ||
    (kind === fx.hit && !damage)
  )
    return counterStop;
  if (kind === fx.riposte) return dashReturn ? finisherStop : counterStop;
  if (kind === fx.hit)
    return attack === move.slam ||
      attack === move.wall ||
      attack === move.rush ||
      attack === move.feint ||
      attack === move.blink
      ? finisherStop
      : lightStop;
  if (
    damage < 0 ||
    kind === fx.finish ||
    kind === fx.dash ||
    kind === fx.tide ||
    kind === fx.bolt
  )
    return finisherStop;
  return damage || kind === fx.cut ? lightStop : 0;
}

// Show the first recoil drawing immediately. Recover the borrowed time
// inside this reaction, leaving the next action on its original tick.
export function reactionTime(age: number, hold: number, end: number) {
  if (!hold || age < 0 || age >= end) return age;
  const check = 1 / 60;
  return checkedTime(max(check, age), check, end, hold - check);
}

// A damped 23 Hz impulse at the struck belt. Keep the soles in IK.
export function impactTremor(age: number, hold: number) {
  if (age < 0 || age >= hold) return 0;
  const amplitude = 0.001 + 0.003 * clamp(hold / signatureStop);
  return -amplitude * Math.cos(46 * PI * age) * (1 - smooth(age / hold));
}

// Leave room to recover from a late intercept before the next tell.
export function riposteTime(age: number, impact: number, hold = counterStop) {
  const delay = min(0.24 - heavyHold, max(0, impact + hold - heavyHold));
  return checkedTime(age, heavyHold, 0.29, delay);
}
// Cubic Hermite interpolation. Share velocities (clip units per second)
// across adjacent keys so the blade can pass a key without stopping.
export function clipArc(
  time: number,
  start: number,
  end: number,
  from: number,
  to: number,
  entry = 0,
  exit = 0,
) {
  const span = end - start;
  const f = clamp((time - start) / span);
  return (
    mix(from, to, smooth(f)) + span * f * (1 - f) * (entry * (1 - f) - exit * f)
  );
}

// Bias peak speed toward the last drawing, then brake into hit stop.
// The optional incoming slope carries the hip turn through the release.
export function releaseCurve(fraction: number, slope = 0) {
  const f = clamp(fraction);
  return f ** 3 * (4 - 3 * f) + slope * f * (1 - f) ** 2;
}

// The grip is already travelling when the edge starts to turn. Keep
// some angular velocity at contact for the carry after the checked pose.
export function bladeSnap(phase: number, start: number) {
  const f = clamp((phase - start) / (0.42 - start));
  return f * f * (1.8 - 0.8 * f);
}

// Sample on the checked clip clock, so the body holds the contact drawing
// with the weapon. The knees bottom out before the shoulders overtake them.
export function followThrough(phase: number, hit: number, end: number) {
  const u = clamp((phase - hit) / (end - hit));
  const compress = smooth(u / 0.19);
  const pass = smooth((u - 0.14) / 0.32);
  const catchUp = smooth((u - 0.45) / 0.32);
  return {
    compression: compress * (1 - pass),
    overshoot: pass * (1 - catchUp),
    recovery: catchUp * (1 - smooth((u - 0.77) / 0.23)),
  };
}

export function checkedTime(
  age: number,
  hit: number,
  resume: number,
  duration = snap,
) {
  if (age <= hit || age >= resume) return age;
  const hold = hit + duration;
  if (age <= hold) return hit;
  return age - duration * (1 - smooth((age - hold) / (resume - hold)));
}
// Keep the root and tucked legs on the same drawing. Allow the heavy
// ascent more time to catch up, preserving the landing at 255 ms.
export function cutFlightTime(age: number, heavy = false) {
  return heavy
    ? checkedTime(age, contact, 0.185, finisherStop)
    : checkedTime(age, contact, 0.1275, lightStop);
}

// The damage socket is fixed at 36 ms. Start the hip turn before the
// two-frame wrist release, leaving time for a planted hold and a slow catch.
export function swordPhase(
  age: number,
  fury = false,
  spin = false,
  counter = false,
) {
  const hold = spin || counter ? heavyHold : releaseHold;
  // Fury shortens the full recovery on the same clock for all three cuts.
  // Spend the remaining time after each weapon's own contact hold.
  const end = 0.319;
  const furyEnd = releaseHold + (end - releaseHold) / 1.43;
  const t =
    fury && age > hold
      ? hold + ((age - hold) * (end - hold)) / (furyEnd - hold)
      : age;
  const release = contact - snap;
  const coil = spin ? 0.15 : 0.21;
  const load = spin ? -0.091 : -0.066;
  // Spend the last part of the tell on the belt and ribs. Keep the
  // two-frame steel release independent of this earlier weight transfer.
  const unwind = spin ? -0.071 : -0.058;
  const lead = spin ? 0.316 : 0.292;
  if (t < load) {
    const start = spin ? -0.115 : -0.125;
    return coil * smooth((t - start) / (load - start));
  }
  if (t < release) {
    // A small pause at maximum compression makes the reversal legible.
    const f = clamp((t - unwind) / (release - unwind));
    return mix(coil, lead, f * f * (2 - f));
  }
  if (t < contact) {
    const f = (t - release) / snap;
    const speed = (lead - coil) / (release - unwind);
    return mix(lead, 0.42, releaseCurve(f, (speed * snap) / (0.42 - lead)));
  }
  // The edge runs ahead of the weight. Brake first at the elbow, then
  // let the hips settle over the front foot before rising into guard.
  // All three lines share the initial check.
  if (t < hold) return 0.42;
  // Fit the carry directly to the remaining time. A second speed ramp
  // over the short finisher recovery would bunch the shoulder turn.
  const carry = hold + 0.031;
  const speed = spin || counter ? 4.9 : 4.1;
  if (t < carry) return clipArc(t, hold, carry, 0.42, 0.532, 0, speed);
  if (t < 0.19) return clipArc(t, carry, 0.19, 0.532, 0.67, speed, 0.48);
  return clipArc(t, 0.19, end, 0.67, 1, 0.48);
}

// The next tell spans four ticks. Spend its first tick braking the old
// cut, even when haste shortens the time between contacts. Hold the low
// or high finish until then, and let an unanswered cut unwind on its own.
export function cutLink(age: number, windup: number) {
  const finish = smooth((age - releaseHold) / 0.065);
  return {
    hold: finish * (windup ? 1 : 1 - smooth((age - 0.34) / 0.145)),
    release: finish * smooth(windup / 0.25),
    load: clamp((windup - 0.25) / 0.75),
  };
}

// The dash clip extends its arm at launch, brakes at the far edge and
// recovers during the return hop. Travel and hit times stay in dashPose.
export function dashClipPhase(t: number) {
  if (t < launch - snap) return 0.14 * smooth(t / (launch - snap));
  if (t < launch) {
    const f = 1 - (launch - t) / snap;
    return 0.14 + 0.15 * releaseCurve(f);
  }
  if (t < landing) {
    // Stay long through the crossing. Fold the sword in the last 47 ms.
    const brake = smooth((t - landing + 0.047) / 0.047);
    return (
      0.29 +
      0.17 * clamp((t - launch - snap) / (traverse - snap)) +
      0.12 * brake
    );
  }
  // Keep the blade checked but let the pelvis bottom out under it.
  if (t < landing + snap) return mix(0.58, 0.64, (t - landing) / snap);
  if (t < returnStart)
    return mix(
      0.64,
      0.68,
      smooth((t - landing - snap) / (returnStart - landing - snap)),
    );
  return mix(0.68, 1, clamp((t - returnStart) / (0.5 - returnStart)));
}
