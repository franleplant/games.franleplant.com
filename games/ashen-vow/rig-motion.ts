// Angles below are measured in the actor's sagittal plane. A positive angle
// swings a hanging arm forward. Blade angles are measured from the horizon.
import {
  bladeStrike,
  clamp,
  ease,
  mix,
  type Mark,
  type Pose,
} from "./combat-fx.ts";
import { fps, fx, move, type Enemy } from "./sim.ts";
import {
  readyGuard,
  sandalRoll,
  sprintFoot,
  guardCoil,
  guardBeat,
  checkedTime,
  releaseCurve,
  bladeSnap,
  followThrough,
  clipArc,
  swordPhase,
  recoveryPhase,
  signatureImpact,
  riposteTime,
  cutLink,
  cutFlightTime,
  castTime,
  dashClipPhase,
  dashFootTravel,
  dashPhase,
  parryPhase,
  hitPhase,
  stopPhase,
  spellDuration,
} from "./hero-motion.ts";
import { waveStep } from "./foes.ts";
import type { Rig } from "./model-kit.ts";
import {
  Line3,
  Matrix4,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from "three";
import {
  bone,
  createRigEngine,
  motion,
  type Clip,
  type RigEngine,
  type Strand,
  type Vec3,
} from "./wasm-rig.ts";

const { atan2, cos, sin, PI, max, min, floor } = Math;
const tau = 2 * PI;
const smooth = (x: number) => {
  const f = clamp(x);
  return f * f * (3 - 2 * f);
};
const arc = (x: number) => sin(PI * clamp(x));
const frac = (x: number) => x - floor(x);
const pulse = (
  t: number,
  start: number,
  peak: number,
  release: number,
  end: number,
) =>
  smooth((t - start) / (peak - start)) *
  (1 - smooth((t - release) / (end - release)));

export type HeroFrame = {
  x: number;
  y: number;
  stride: number;
  pace: number;
  cut: number;
  combo: number;
  reach: number;
  attackY: number;
  windup: number;
  threat?: number;
  road?: boolean;
  run: boolean;
  stopAge?: number;
  settle: boolean;
  victory?: number;
  stagger: number;
  hitMove?: number;
  riposte?: boolean;
  riposteTarget?: { x: number; y: number; impact: number; hold?: number };
  contact?: {
    x: number;
    y: number;
    weight: number;
    size: number;
    overhead?: boolean;
  };
  block: boolean;
  blockAge?: number;
  dash: number;
  dashCut?: number;
  counterAge?: number;
  lowPass?: boolean;
  evadeAt?: number;
  spell: number;
  cast: number;
  fury: boolean;
};
export type MonsterFrame = {
  e: Enemy;
  p: Pose;
  prev?: Enemy;
  bossId: number;
  time: number;
  fraction: number;
  incoming: number;
  wound: number;
  approach?: number; // Fraction of the hero's approach remaining.
  hit?: Mark;
  landed?: number;
  clashAge?: number; // Unchecked time since the odachi met the hero.
  risingCut?: boolean;
  combo?: number;
  slamChain?: boolean;
  reduced: boolean;
  locked: boolean;
};

export function roadStride(kind: number) {
  return kind === 1 ? 0.81 : kind === 4 ? 1.04 : 0.92;
}
// During support, the foot travels backwards at road speed.
export function footPath(phase: number, distance: number, plant = 0.352) {
  const f = frac(phase);
  const front = distance * plant * 0.5;
  if (f < plant) return { x: front - distance * f, y: 0, pitch: 0 };
  const swing = (f - plant) / (1 - plant);
  const lift = sin(PI * swing);
  return {
    x: mix(-front, front, smooth(swing)) - 0.106 * sin(tau * swing) * lift,
    y: lift * (0.156 + 0.04 * cos(PI * swing)),
    pitch: -0.8 * arc(swing / 0.69) + 0.15 * arc((swing - 0.69) / 0.31),
  };
}

// Planar projection of the creature rig's .22/.18 analytic solve.
export function legAngles(
  x: number,
  drop: number,
  pitch: number,
  engine = defaultMotion().engine,
) {
  const { mid, end } = engine.solveIK(
    [0, 0, 0],
    [x, -drop, 0],
    [1, 0, 0],
    0.22,
    0.18,
  );
  const thigh = atan2(mid[0], -mid[1]);
  const knee = atan2(end[0] - mid[0], mid[1] - end[1]) - thigh;
  return { thigh, knee, foot: pitch - thigh - knee };
}
function ready() {
  return {
    crouch: 0.062,
    lean: 0.113,
    yaw: -0.4,
    twist: 0.19,
    bank: 0,
    look: 0.02,
    headTurn: 0,
    right: -0.151,
    left: 0.164,
    heel: 0,
    toe: 0,
    rightPitch: 0,
    leftPitch: 0,
    rightZ: 0,
    leftZ: 0,
    arm: 0.32,
    elbow: 1.04,
    blade: 0.99,
    sweep: 0.04,
    off: 0.55,
    bend: 1.26,
    roll: 0,
    lift: 0,
    knockback: 0,
    wind: 0.14,
    spread: 0.17,
    shift: 0,
    sway: 0,
    shoulder: 0,
    open: 0,
    tilt: 0,
    counter: 0,
    guard: 0,
    guardLift: 0,
    link: 0,
    impact: 0,
    pelvis: 0,
    stream: 0,
    brake: 0,
    whip: 0,
  };
}
type Stance = ReturnType<typeof ready>;

// Keep the hips over the rear heel. Bring the sword shoulder forward
// and carry the guard hand low, with the pommel above the near vambrace.
export function lordStance(time: number) {
  const beat = time * 1.68;
  const breath = sin(beat) + 0.18 * sin(2 * beat);
  const settle = sin(beat - 0.79);
  return {
    ...ready(),
    yaw: -0.54,
    pelvis: 0.19,
    twist: 0.07,
    bank: 0.146 + 0.024 * settle,
    lean: 0.027 - 0.029 * breath,
    shift: -0.052 - 0.012 * settle,
    crouch: 0.137 - 0.018 * breath,
    right: -0.233,
    left: 0.252,
    rightZ: 0.049,
    leftZ: -0.052,
    look: -0.075 - 0.012 * breath,
    arm: 0.72 + 0.026 * settle,
    elbow: 0.97,
    spread: -0.39,
    blade: -0.51 + 0.019 * sin(beat - 1.19),
    wind: 0.21 + 0.092 * sin(beat - 0.96) + 0.034 * sin(beat * 2.3),
    sweep: 0.14,
    off: -0.39,
    bend: 0.85,
  };
}
// Stage damping interpolates every enumerable joint channel. The foot
// correction must follow the unsmoothed world displacement exactly.
const groundTravel = new WeakMap<Stance, number>();
function blend(p: Stance, part: Partial<Stance>, amount = 1) {
  if (amount <= 0) return;
  for (const key in part) {
    const k = key as keyof Stance;
    p[k] = mix(p[k], part[k]!, amount);
  }
}
function walk(p: Stance, phase: number, stride: number, speed: number) {
  const near = footPath(phase, stride),
    far = footPath(phase + 0.5, stride);
  const swing = cos(tau * (phase - 0.155));
  const spring = sin(tau * (phase - 0.16)) ** 2;
  blend(
    p,
    {
      right: near.x,
      left: far.x,
      heel: near.y,
      toe: far.y,
      rightPitch: near.pitch,
      leftPitch: far.pitch,
      crouch: 0.082 - spring * 0.066,
      lean: 0.49 - 0.065 * spring,
      pelvis: -0.13 * swing,
      twist: 0.44 * swing,
      yaw: -0.34,
      arm: -0.35 - 0.76 * swing,
      elbow: 1.06 - 0.49 * swing,
      off: -0.21 + 0.89 * swing,
      bend: 1.35 + 0.29 * swing,
      blade: 3.48 + 0.26 * swing,
      sweep: -0.13,
      wind: 0.73,
      spread: 0.23,
    },
    speed,
  );
}

// The displayed scale is only known at the leg solve.
const sprintOrigin = new WeakMap<Stance, number>();

// Load the knee under the belt, spring off the ball and crest in flight.
function sprint(p: Stance, phase: number, stride: number) {
  p.yaw = -0.19;
  const near = sprintFoot(phase, stride, p.yaw);
  const far = sprintFoot(phase + 0.5, stride, p.yaw);
  p.right = near.x;
  p.left = far.x;
  p.rightZ = near.z;
  p.leftZ = far.z;
  p.heel = near.y;
  p.toe = far.y;
  p.rightPitch = near.pitch;
  p.leftPitch = far.pitch;
  const step = frac(2 * phase);
  const load = pulse(step, 0, 0.22, 0.24, 0.78);
  const drive = sin(tau * (step - 0.14));
  const support = cos(tau * (phase - 0.1));
  p.shift = 0.048 + 0.016 * drive;
  p.sway = 0.017 * support;
  p.crouch = 0.045 + 0.032 * load + 0.053 * cos(tau * (step - 0.23));
  p.lean = 0.433 + 0.014 * drive;
  p.pelvis = 0.21 * cos(tau * (phase + 0.069));
  const ribs = cos(tau * (phase + 0.014));
  p.twist = -p.pelvis - 0.19 * ribs;
  p.bank = 0.061 * support;
  p.look = -0.068 - 0.023 * load;
  p.headTurn = -p.pelvis - 0.28 * p.twist;
  // Lead the short forward punch with the shoulder. Keep the elbow
  // closed past reversal, then open it through the longer pull back.
  const pump = frac(phase - 0.616);
  const reach = pulse(pump, 0, 0.385, 0.39, 1);
  const bend = pulse(frac(phase - 0.665), 0, 0.42, 0.46, 1);
  const wrist = cos(tau * (phase - 0.088));
  p.shoulder = 0.115 - 0.31 * reach;
  p.off = -1.17 + 1.78 * pulse(frac(pump - 0.042), 0, 0.39, 0.401, 1);
  p.bend = 0.89 + 0.96 * bend + 0.08 * load;
  p.arm = -0.51 - 0.26 * ribs;
  p.elbow = 0.97 - 0.18 * wrist;
  p.blade = -0.405 + 0.049 * wrist;
  p.sweep = -0.12;
  p.spread = 0.14;
  p.wind = 1.12;
  p.stream = 1;
}

function stop(p: Stance, age: number) {
  const { catchStep, rock, settle } = stopPhase(age);
  p.shift += 0.096 * catchStep - 0.052 * rock;
  p.crouch += 0.147 * catchStep + 0.033 * settle;
  p.lean += 0.27 * catchStep - 0.31 * rock + 0.064 * settle;
  p.pelvis -= 0.29 * catchStep - 0.13 * rock;
  p.twist += 0.52 * catchStep - 0.33 * rock;
  p.left += 0.092 * pulse(age, 0, 0.055, 0.176, 0.296);
  p.toe += 0.044 * arc((age - 0.176) / 0.12) ** 2;
  p.heel += 0.061 * catchStep;
  p.rightPitch -= 0.71 * catchStep;
  p.arm += 0.36 * rock;
  p.blade += 0.4 * rock - 0.15 * settle;
  p.brake = catchStep - 0.62 * rock + 0.26 * settle;
  p.whip = 0.68 * catchStep - 0.42 * rock + 0.18 * settle;
}

type Handle = ReturnType<RigEngine["alloc"]>;
type Action = {
  clip: Clip;
  phase: number;
  weight: number;
  high: number;
  shift: number;
  sink: number;
  coil?: number;
  seat?: { depth: number; weight: number };
  center?: number;
  lunge?: number;
  landing?: number;
  vault?: boolean;
  clearance?: number;
  pelvis: number;
  lean: number;
  pitch: number;
  edgeYaw: number;
  tremor?: number;
  extend: number;
  palm?: { reach: number; elevation: number };
  intercept?: HeroFrame["riposteTarget"] | HeroFrame["contact"];
  counterCut?: { draw: number; tide: boolean; weight: number };
  twist: number;
  bank: number;
  lag: number;
  headLag?: number;
  pivot?: number;
  draw?: number;
  deflect?: number;
  sweep?: number;
  // Facing-plane spine pitches in radians, independent of axial twist.
  spine?: { belt: number; lumbar: number; chest: number; weight: number };
};
const actions = new WeakMap<Stance, Action>();
// A launch can interrupt a clip, including the Lord's guard break.
// Carry its spine targets through retargeting until the leg solve.
const airborneSpines = new WeakMap<Stance, NonNullable<Action["spine"]>>();
function airRecoil(p: Stance, weight: number, fold: number, hero = false) {
  if (weight <= 0) return;
  // The pelvis rolls away from the blow. Close the ribs over the
  // leading thigh as the head catches up, then reach for the road.
  airborneSpines.set(p, {
    belt: hero ? -0.38 + 0.49 * fold : -0.92 + 0.46 * fold,
    lumbar: hero ? -0.19 + 0.47 * fold : -0.52 + 0.78 * fold,
    chest: 0.09 + (hero ? 0.56 : 1.01) * fold,
    weight,
  });
  blend(
    p,
    {
      right: hero ? -0.21 - 0.045 * fold : -0.29 - 0.084 * fold,
      left: 0.08 + (hero ? 0.087 : 0.17) * fold,
      heel: 0.11 + (hero ? 0.035 : 0.075) * fold,
      toe: (hero ? 0.214 : 0.247) - 0.129 * fold,
      rightPitch: hero ? -0.84 : -1.18,
      leftPitch: -0.64 + 0.87 * fold,
      arm: hero ? -0.53 + 0.39 * fold : -1.19 - 0.47 * fold,
      elbow: 0.56 + 0.35 * fold,
      off: hero ? 0.67 - 0.34 * fold : 1.76 - 0.62 * fold,
      bend: (hero ? 0.78 : 0.39) + 0.62 * fold,
      spread: hero ? 0.22 : 0.49,
      open: 1,
    },
    weight,
  );
  p.whip += (1.04 - 2.12 * fold) * weight;
}
function swordAction(a?: Action) {
  if (
    a &&
    (a.clip === motion.kesa ||
      a.clip === motion.rising ||
      a.clip === motion.spin ||
      a.clip === motion.dash)
  )
    return a;
}
function startAction(
  p: Stance,
  clip: Clip,
  phase: number,
  weight: number,
  high: number,
) {
  // Add breakdown poses in clip space. The pelvis changes direction first,
  // the ribs unwind later and the wrist catches up at contact.
  const a: Action = {
    clip,
    phase: clamp(phase),
    weight: clamp(weight),
    high,
    shift: 0,
    sink: 0,
    pelvis: 0,
    lean: 0,
    pitch: 0,
    edgeYaw: 0,
    extend: 0,
    twist: 0,
    bank: 0,
    lag: 0,
  };
  actions.set(p, a);
  return a;
}

function play(p: Stance, clip: Clip, phase: number, weight = 1) {
  const a = startAction(p, clip, phase, weight, 0);
  if (clip === motion.slam) {
    const drag = pulse(phase, 0, 0.135, 0.18, 0.31);
    const overhead = pulse(phase, 0.19, 0.35, 0.435, 0.51);
    const strike = pulse(phase, 0.46, 0.56, 0.66, 0.81);
    const crush = pulse(phase, 0.56, 0.635, 0.68, 0.8);
    // Keep both grips in reach until the road lock releases at .79.
    const rebound = pulse(phase, 0.76, 0.84, 0.86, 0.97);
    a.shift = -0.058 * drag - 0.04 * overhead + 0.026 * crush - 0.051 * rebound;
    a.sink = 0.059 * drag - 0.035 * overhead + 0.056 * crush - 0.047 * rebound;
    a.pelvis = 0.46 * drag + 0.25 * overhead - 0.43 * strike;
    a.twist = -0.24 * drag - 0.26 * overhead + 0.49 * strike;
    a.lean = 0.16 * drag - 0.19 * overhead + 0.1 * crush - 0.27 * rebound;
    a.bank = -0.21 * overhead + 0.13 * crush;
    a.lag = 0.24 * pulse(phase, 0.39, 0.46, 0.48, 0.54) + 0.31 * rebound;
  } else if (clip === motion.odachi) {
    // Open the belt first. Hold the weapon shoulder behind it, then
    // let the ribs pass the hips as the two gauntlets drive through.
    const chamber = pulse(phase, 0, 0.21, 0.31, 0.39);
    const drive = pulse(phase, 0.285, 0.354, 0.37, 0.46);
    const sweep = pulse(phase, 0.353, 0.444, 0.48, 0.65);
    const arrest = pulse(phase, 0.43, 0.52, 0.63, 0.81);
    a.pelvis = 0.43 * chamber + 0.43 * drive - 0.27 * arrest;
    a.twist = -0.16 * chamber - 0.24 * drive + 0.69 * sweep + 0.17 * arrest;
    a.pitch = -0.14 * chamber - 0.14 * sweep - 0.04 * arrest;
    a.edgeYaw = -0.24 * drive + 0.39 * arrest;
    a.bank = 0.25 * chamber + 0.16 * arrest;
    a.lag =
      0.24 * pulse(phase, 0.325, 0.369, 0.38, 0.42) +
      0.275 * pulse(phase, 0.39, 0.42, 0.43, 0.49);
    a.extend = 0.76 * sweep;
  } else if (clip === motion.dash) {
    const launch = pulse(phase, 0.02, 0.13, 0.16, 0.25);
    const fly = pulse(phase, 0.22, 0.29, 0.46, 0.58);
    const brake = pulse(phase, 0.49, 0.6, 0.64, 0.735);
    a.shift = -0.053 * launch + 0.066 * brake;
    a.sink = 0.07 * launch + 0.058 * brake;
    // Push from the back leg while the sword is still behind the belt.
    const push = pulse(phase, 0.095, 0.181, 0.194, 0.29);
    const ribs = pulse(phase, 0.162, 0.234, 0.246, 0.31);
    a.shift += 0.065 * push;
    a.pelvis = 0.5 * launch + 0.6 * push - 0.57 * fly - 0.16 * brake;
    a.twist = -0.24 * launch + 0.53 * ribs + 0.48 * fly + 0.27 * brake;
    a.headLag = -0.19 * ribs + 0.17 * brake;
    a.bank = -0.17 * fly + 0.19 * brake;
    a.edgeYaw = 1.79 * launch;
    a.extend = fly;
  } else if (
    clip === motion.kesa ||
    clip === motion.rising ||
    clip === motion.spin
  ) {
    const spin = clip === motion.spin,
      up = clip === motion.rising;
    const direction = up ? -1 : 1;
    const coil = pulse(
      phase,
      0.03,
      spin ? 0.14 : 0.19,
      spin ? 0.15 : 0.22,
      spin ? 0.21 : 0.31,
    );
    const drive = pulse(phase, spin ? 0.34 : 0.28, 0.408, 0.433, 0.54);
    const carry = pulse(phase, 0.43, 0.54, 0.62, 0.83);
    const catchStep = pulse(phase, 0.465, 0.58, 0.68, 0.84);
    const settle = pulse(phase, 0.69, 0.8, 0.83, 0.98);
    a.shift =
      -0.048 * coil +
      (spin ? 0.022 : up ? 0.04 : 0.064) * drive +
      (spin ? 0.014 : 0.043) * carry -
      0.027 * settle;
    a.sink =
      (up ? 0.043 : 0.066) * coil +
      (spin ? -0.023 : up ? 0.022 : 0.008) * drive +
      (up ? 0.032 : spin ? -0.015 : 0.022) * catchStep +
      0.046 * settle;
    a.pelvis =
      direction * ((up ? 0.72 : 0.45) * coil - 0.64 * drive - 0.29 * carry);
    a.twist =
      direction *
      (-0.25 * coil +
        0.68 * drive +
        (spin ? 0.08 : 0.23) * carry -
        0.14 * settle);
    a.lean = (up ? 0.13 : -0.12) * coil + (up ? -0.12 : 0.09) * drive;
    a.bank = direction * (-0.16 * coil + 0.13 * carry);
    a.lag = direction * 0.19 * pulse(phase, 0.25, 0.34, 0.365, 0.42);
    // Keep the loaded blade in profile even when the ribs face upstage.
    a.edgeYaw =
      (spin ? 2.19 : up ? 2.36 : 1.37) * coil + (up ? 0.42 : 0) * drive;
    a.extend = 0.58 * drive - 0.22 * coil - (up ? 0 : 0.24) * catchStep;
  }
  return a;
}

function cutClip(combo: number) {
  return combo === 3 ? motion.spin : combo === 2 ? motion.rising : motion.kesa;
}

// Signed pitch before yaw, including the back half of a spinning cut.
function bladePitch(q: Float32Array) {
  const i = bone.weapon * 4,
    x = q[i],
    y = q[i + 1],
    z = q[i + 2],
    w = q[i + 3];
  return atan2(2 * (w * z + x * y), 1 - 2 * (x * x + z * z));
}

// A scratch handle gives immediate socket transforms for the renderer.
// Reset evaluates just this handle without stepping the other actors.
export function createCutPitch(bytes: Uint8Array<ArrayBuffer>) {
  const engine = createRigEngine(bytes);
  const rig = engine.alloc();
  let lastClip: Clip | undefined,
    lastPhase = 0;
  function sample(clip: Clip, phase: number) {
    if (clip === lastClip && phase === lastPhase) return rig;
    lastClip = clip;
    lastPhase = phase;
    rig.pose(clip, phase);
    rig.reset();
    return rig;
  }
  function pitch(combo: number, t: number) {
    return bladePitch(
      sample(cutClip(combo), swordPhase(t, false, combo === 3)).rotations,
    );
  }
  return Object.assign(pitch, { engine, sample });
}
type CutPitch = ReturnType<typeof createCutPitch>;
const samplers = new WeakMap<Stance, CutPitch>();
let nodeSampler: CutPitch | undefined;
export function defaultMotion() {
  return (nodeSampler ??= createCutPitch(
    process
      .getBuiltinModule("node:fs")
      .readFileSync(new URL("rig.wasm", import.meta.url)),
  ));
}

// Corrections to the sampled katana clips. The hip turn starts while
// the ribs are still loading. Unfold the elbow before releasing the edge.
function heroCut(
  p: Stance,
  clip: Clip,
  phase: number,
  weight: number,
  high: number,
  riposte: boolean,
) {
  const a = startAction(p, clip, phase, weight, high);
  const spin = clip === motion.spin;
  const up = clip === motion.rising;
  const sign = up ? -1 : 1;
  const load = spin
    ? pulse(phase, 0, 0.135, 0.16, 0.245)
    : pulse(phase, 0.025, 0.185, 0.225, 0.325);
  // The full turn begins on the pivot. Kesa opens over the front
  // knee, gyaku-kesa drives up from underneath the opposite shoulder.
  const push = spin
    ? pulse(phase, 0.157, 0.231, 0.268, 0.402)
    : pulse(phase, 0.21, up ? 0.267 : 0.256, 0.31, 0.452);
  const ribs = spin
    ? pulse(phase, 0.21, 0.297, 0.332, 0.404)
    : pulse(phase, up ? 0.27 : 0.255, 0.32, 0.357, 0.416);
  const whip = pulse(phase, 0.334, 0.411, 0.44, 0.535);
  const carry = pulse(phase, 0.39, 0.5, 0.54, 0.74);
  const brake = pulse(phase, 0.47, up ? 0.61 : 0.635, 0.68, 0.87);
  const check = pulse(phase, 0.44, 0.535, 0.56, 0.695);
  const catchStep = pulse(phase, 0.46, 0.545, 0.695, 0.85);
  const unwind = pulse(phase, 0.67, 0.785, 0.81, 0.96);
  a.shift =
    (up || spin ? -0.056 : 0.097) * load +
    0.042 * push +
    (spin ? 0.039 : up ? 0.109 : 0.074) * whip +
    (up ? 0.055 : spin ? 0.008 : 0.017) * carry +
    (up ? 0.033 : 0.055) * brake -
    0.039 * unwind;
  // Compress over the supporting sole before the rear heel starts to roll.
  const plant = pulse(
    phase,
    0.043,
    spin ? 0.12 : 0.17,
    spin ? 0.16 : 0.21,
    0.28,
  );
  a.sink =
    (spin ? 0.048 : 0.065) * plant +
    (up ? 0.054 : spin ? 0.049 : -0.12) * load -
    0.025 * push +
    (up ? 0.089 : spin ? 0.018 : 0.049) * brake -
    0.045 * unwind;
  // Reverse the hips under the travelling blade. The rising cut opens
  // the opposite shoulder, the turn carries farther before checking.
  a.pelvis =
    sign *
    (0.26 * load +
      (up ? 1.19 : spin ? 0.96 : 0.93) * push -
      (spin ? 0.47 : 0.32) * carry +
      0.17 * unwind);
  a.twist =
    sign *
    (-0.43 * load -
      (up || spin ? 0.34 : 0.065) * push +
      (spin ? 0.57 : 0.69) * ribs +
      (up ? 0.39 : 0.65) * whip +
      0.17 * carry -
      0.46 * catchStep -
      0.29 * unwind);
  a.bank =
    sign *
    (-0.28 * load +
      0.14 * carry -
      (spin ? 0.36 : up ? 0.17 : 0.29) * catchStep -
      0.15 * unwind);
  // Carry the sword shoulder past the checked hands. The mask follows
  // the shoulder only after the arms have begun folding back to guard.
  const { compression, overshoot, recovery } = followThrough(phase, 0.42, 0.88);
  const overrun = compression + 0.48 * overshoot;
  // Brake the pelvis under the checked edge. The rising cut recoils up
  // off the thigh, while the full turn winds back against the landing.
  a.sink += (spin ? 0.094 : 0.065) * compression - 0.036 * overshoot;
  a.shift += 0.052 * push - 0.046 * compression + 0.043 * overshoot;
  a.pelvis += sign * (0.23 * load - 0.32 * compression + 0.26 * recovery);
  a.twist += sign * ((spin ? 0.46 : 0.27) * overrun - 0.23 * recovery);
  a.bank += sign * (0.19 * compression - 0.16 * overshoot);
  // The belt brakes before contact. Let the lumbar joint and then the
  // shoulders pass it, reversing in the same order on the catch.
  function line(link: 0 | 1 | 2, coil: number, hit: number, end: number) {
    const start = (spin ? 0.232 : 0.184) + 0.05 * link;
    const stop = 0.344 + 0.038 * link;
    const strike = smooth((phase - start) / (stop - start));
    const finish = smooth(
      (phase - 0.42) / ((spin ? 0.136 : 0.075) + 0.02 * link),
    );
    return mix(mix(coil, hit, strike), end, finish);
  }
  if (spin) {
    // Load the rear leg before crossing the free knee. Brake at the
    // belt on contact, then let the shoulder sweep past the hands.
    const bite = pulse(phase, 0.359, 0.42, 0.438, 0.535);
    a.coil = max(plant, bite, overrun);
    a.shift -= 0.046 * load + 0.032 * overrun;
    a.sink += 0.061 * plant + 0.073 * bite + 0.032 * compression;
    a.spine = {
      belt: line(0, 0.39, 0.87, 0.33) + 0.17 * compression,
      lumbar:
        line(1, 0.62 - 0.99 * smooth((phase - 0.15) / 0.09), 0.78, 0.91) +
        0.12 * bite,
      chest:
        line(2, 0.85 - 1.53 * smooth((phase - 0.15) / 0.124), 0.61, 1.26) +
        0.11 * bite +
        0.32 * overrun,
      weight: pulse(phase, 0.043, 0.132, 0.65, 0.82),
    };
    a.twist += 0.32 * whip - 0.26 * load + 0.19 * bite + 0.12 * overrun;
    a.bank += 0.39 * whip - 0.26 * overrun;
  } else {
    a.spine = {
      belt: up ? line(0, 0.81, 0.33, 0.09) : line(0, 0.09, 0.32, 0.44),
      lumbar: up ? line(1, 1.01, 0.16, -0.34) : line(1, 0, 0.65, 0.95),
      chest: up ? line(2, 1.25, -0.19, -0.9) : line(2, -0.47, 1.1, 1.44),
      weight: pulse(phase, 0.06, 0.19, 0.65, 0.82),
    };
    if (!up && !riposte) {
      a.twist += 0.4 * whip + 0.34 * catchStep;
      a.pelvis -= 0.28 * whip;
    }
  }
  a.spine.belt += 0.14 * compression - 0.13 * recovery;
  a.spine.lumbar += 0.18 * compression - sign * 0.14 * recovery;
  a.spine.chest += sign * (0.12 * overshoot - 0.23 * recovery);
  a.headLag = sign * (-0.2 * ribs - 0.28 * overrun + 0.19 * brake);
  p.brake = weight * ((spin ? 1 : 0.73) * check - 0.46 * unwind);
  p.whip =
    weight *
    (pulse(phase, 0.39, 0.49, 0.645, spin ? 0.795 : 0.758) -
      0.32 * pulse(phase, 0.742, 0.818, 0.846, 0.959));
  a.pitch =
    (up ? 0.06 : spin ? 0.38 : -0.46) * load +
    (up ? 0.45 : spin ? 0.14 : 0.31) * whip +
    (up ? -0.34 : spin ? 0 : 0.11) * carry +
    (up ? 0.11 : spin ? 0.07 : 0.18) * brake +
    (up ? -0.16 : 0.08) * check -
    0.12 * unwind;
  a.extend = -0.32 * load - 0.27 * push + 0.87 * whip - 0.31 * brake;
  a.lag = sign * (0.31 * pulse(phase, 0.24, 0.344, 0.365, 0.42) - 0.12 * carry);
  return a;
}

// Roll around the ball. The IK pass adds the clip's lateral pivot.
function rollHeel(p: Stance, roll: number) {
  const ankle = sandalRoll(roll);
  p.rightPitch -= roll;
  p.heel += ankle.y;
  p.right += ankle.x;
}
function catchLanding(p: Stance, roll: number) {
  if (!roll) return;
  rollHeel(p, roll);
  const ankle = sandalRoll(roll);
  p.leftPitch -= roll;
  p.toe += ankle.y;
  p.left += ankle.x;
}

function strike(p: Stance, f: HeroFrame, sampler: CutPitch, release = 0) {
  const heavy = f.combo === 3;
  const cut = f.riposteTarget
    ? riposteTime(f.cut, f.riposteTarget.impact, f.riposteTarget.hold)
    : f.cut;
  // A linked draw already starts at the right height. Spread the
  // turn across the remaining tell and meet the same release key.
  const phase =
    p.link && f.cut < 0
      ? swordPhase(0, f.fury, heavy) * smooth(1 + f.cut / 0.125)
      : mix(swordPhase(cut, f.fury, heavy, !!f.riposte), 1, release);
  const high = clamp((-f.attackY - 0.6) * 1.48);
  const leap = heavy || f.attackY < -0.93;
  if (phase === 1 && f.windup) return;
  const clip = cutClip(f.combo);
  const { positions, rotations } = sampler.sample(clip, phase);
  const weight =
    smooth(phase / 0.085) *
    (1 - smooth((phase - (p.link ? 0.71 : 0.86)) / (p.link ? 0.24 : 0.14)));
  const a = heroCut(p, clip, phase, weight, high, !!f.riposte);
  if (heavy && cut < 0 && !p.link) {
    // The rear knee starts bending during the first held drawing,
    // before the free knee crosses the belt and the blade lifts.
    const brace = pulse(cut, -0.125, -0.109, -0.104, -0.083);
    p.shift -= 0.075 * brace;
    p.crouch += 0.087 * brace;
    p.pelvis += 0.28 * brace;
    p.twist -= 0.47 * brace;
  }
  const { gather, spring, land, fold, wide, settle, roll, load } =
    recoveryPhase(f.cut, phase);
  const split = pulse(phase, 0.36, 0.42, 0.435, 0.52);
  const side = f.combo === 2 ? -1 : 1;
  // In a passing thrust or full turn the shoulder has already overtaken
  // the hips. On the two shorter cuts keep the hip in front until carry.
  const passing = heavy || f.riposte;
  a.pelvis += side * (passing ? -0.52 : 0.23) * split;
  a.twist += side * (passing ? 0.32 : -0.12) * split;
  a.bank += side * (heavy ? 0.16 : 0.09) * split;
  if (f.road && !f.riposte && a.spine) {
    // Turn the belt under the loaded shoulder, then brake it as the
    // ribs pass through. The three cuts finish low, high and folded.
    const drive = pulse(phase, heavy ? 0.14 : 0.2, 0.28, 0.31, 0.41);
    const follow = pulse(phase, 0.33, 0.45, 0.54, 0.72);
    const turn = side * (0.21 * drive - 0.16 * follow);
    a.pelvis += turn;
    a.twist -= 0.84 * turn;
    a.bank += side * (0.13 * drive - 0.12 * follow);
    a.spine.chest += side * ((heavy ? 0.24 : 0.15) * follow - 0.12 * drive);
    a.spine.lumbar += side * (0.09 * follow - 0.14 * drive);
    // Send the check through the existing staggered scarf and hair
    // samples. Let the ends reverse after the hands have stopped.
    const trail = pulse(phase, 0.49, 0.62, 0.68, 0.81);
    p.brake += weight * side * (0.34 * trail - 0.18 * drive);
    p.whip -=
      weight * (heavy ? 0.49 : 0.39) * pulse(phase, 0.64, 0.75, 0.8, 0.94);
  }
  if (heavy) {
    // Against a close keeper shorten the airborne pass from the hips.
    // This leaves enough room to unfold both elbows behind the edge.
    const close =
      f.contact && f.y < 0
        ? clamp((1.225 - f.contact.x / f.contact.size) / 0.27)
        : 0;
    a.shift +=
      0.046 * split - 0.18 * close * pulse(phase, 0.3, 0.416, 0.474, 0.63);
  }
  // Blend from the ready arm. Projecting the 3D elbow back to a planar
  // angle here would wrap at the top of the turn during recovery.
  blend(
    p,
    {
      blade: p.link ? p.blade : bladePitch(rotations),
      shift: positions[0],
      crouch: 0.53 - positions[1],
      look: high * 0.18,
      wind: 0.33 + 0.72 * arc((phase - 0.18) / 0.57),
    },
    weight,
  );
  if (f.block || f.dash >= 0 || f.spell || f.stagger < 0.135) return;
  // The returning sandal takes the load before the shoulder levels out.
  const catchWeight = leap ? 0 : settle * (1 - release);
  p.bank -= side * 0.21 * catchWeight;
  p.crouch += (heavy ? 0.096 : 0.057) * catchWeight;
  p.shift -= 0.047 * catchWeight;
  a.bank -= side * 0.21 * catchWeight;
  a.sink += 0.063 * catchWeight;
  // Seat the forward sole before the edge turns through the release.
  const step = pulse(phase, 0.18, 0.33, 0.715, 0.95);
  if (f.contact && !f.riposte && !leap) {
    // Carry a long cut with a passing step. Both soles settle before
    // the grip solve, leaving the arm lengths and blade scale untouched.
    const pass = clamp((f.contact.x / f.contact.size - 1.15) / 0.34);
    const advance = pass * pulse(phase, 0.245, 0.385, 0.55, 0.745);
    a.shift += (f.combo === 2 ? 0.3 : 0.25) * advance;
    p.right += (f.combo === 2 ? 0.305 : 0.255) * advance;
    p.left += 0.14 * advance;
    p.heel +=
      0.057 *
      pass *
      (arc((phase - 0.245) / 0.14) ** 2 + arc((phase - 0.55) / 0.195) ** 2);
  }
  if (f.riposte && !leap) {
    // Stay under the enemy's guard. The heel peels up while the hip
    // travels forward, then the extended rear knee folds on recovery.
    const reach = pulse(phase, 0.255, 0.42, 0.512, 0.726);
    const brake = pulse(phase, 0.41, 0.535, 0.59, 0.78);
    if (a.spine) {
      a.spine.belt = mix(
        a.spine.belt,
        0.91,
        pulse(phase, 0.21, 0.35, 0.512, 0.726),
      );
      a.spine.lumbar = mix(a.spine.lumbar, 1.23, reach);
      a.spine.chest = mix(a.spine.chest, 1.37, reach);
    }
    // Keep the wrist behind the belt until the last two release frames.
    const draw = pulse(phase, 0.08, 0.21, 0.305, 0.41);
    a.shift += 0.123 * reach - 0.068 * draw;
    a.bank -= side * 0.23 * draw;
    a.headLag = -side * 0.27 * (reach - brake);
    a.sink += 0.106 * reach;
    a.pitch += 0.19 * reach;
    a.twist += side * (0.42 * reach - 0.31 * brake - 0.28 * draw);
    a.pelvis -= (f.combo === 2 ? -1 : 1) * 0.23 * reach;
    p.whip += 0.42 * brake - 0.29 * pulse(phase, 0.65, 0.78, 0.8, 0.91);
    p.left += 0.082 * step;
    if (f.riposteTarget) {
      // Keep the mask behind the guard and let the steel span the gap.
      const close = clamp((1.43 - f.riposteTarget.x) / 0.55);
      a.intercept = f.riposteTarget;
      const press = clamp((f.riposteTarget.x - 1.08) / 0.29);
      a.shift += (0.22 * press - 0.17 * close) * reach;
      // A distant intercept needs a short passing step. Lift the rear
      // sandal during travel and set its toe before the blade arrives.
      // Draw it back under the hips while the lead sole is still locked.
      p.right += 0.285 * press * pulse(phase, 0.28, 0.406, 0.53, 0.71);
      p.heel +=
        0.063 *
        press *
        (arc((phase - 0.28) / 0.126) ** 2 + arc((phase - 0.53) / 0.18) ** 2);
      a.pitch -= 0.16 * close * reach;
      p.left += (0.08 * press - 0.156 * close) * step;
    }
  }
  if (leap && f.y < 0 && f.cut > 0) {
    // Drive the lead knee over a folded shin. Keep both ankles relative
    // to the moving pelvis, including the held contact drawing.
    const flight = cutFlightTime(f.cut, heavy || f.riposte);
    const tuck = arc(flight / 0.255);
    const fly = pulse(flight, 0, 0.034, 0.184, 0.255);
    const curl = pulse(flight, 0.036, 0.134, 0.159, 0.244) * fly;
    if (a.spine) {
      // Round the back over the knee after contact. Limit the gap
      // between the belt and shoulders while the hips turn underneath.
      a.spine.belt = mix(a.spine.belt, 0.37, curl);
      a.spine.lumbar = mix(a.spine.lumbar, 0.62, curl);
      a.spine.chest = mix(a.spine.chest, 0.91, curl);
    }
    const belt = positions[0] + a.shift;
    p.heel += 0.096 * tuck + 0.04 * curl;
    p.toe += 0.175 * tuck + 0.048 * curl;
    p.right = mix(p.right, belt - 0.27 + 0.066 * curl, fly);
    p.left = mix(p.left, belt + 0.105 - 0.047 * curl, fly);
    p.rightPitch -= 0.83 * tuck;
    p.leftPitch -= 0.57 * tuck;
    p.stream = fly;
    p.wind += 0.56 * tuck;
    p.whip -= 0.91 * pulse(f.cut, 0.097, 0.16, 0.191, 0.254);
  } else if (!leap || (f.cut > 0 && f.cut < 0.193)) {
    // A full rear-leg reach would override the drop in the foot solver.
    // Leave some flex at the driving knee while the front leg absorbs it.
    const planted = leap ? 1 - smooth((f.cut - 0.16) / 0.033) : 1;
    a.lunge = (heavy ? 0.23 : 0.42) * pulse(phase, 0.34, 0.415, 0.43, 0.54);
    a.shift += (f.combo === 2 ? 0.017 : 0.042) * split;
    a.sink += (f.combo === 2 ? 0.17 : 0.14) * split;
    const push =
      planted * pulse(phase, leap ? 0.316 : 0.211, 0.354, 0.482, 0.714);
    rollHeel(p, (heavy ? 0.66 : f.combo === 2 ? 0.8 : 1.04) * push);
    a.sink += 0.036 * planted * pulse(phase, 0.412, 0.537, 0.57, 0.72);
    if (!leap) {
      p.left += (f.combo === 2 ? 0.236 : f.riposte ? 0.193 : 0.205) * step;
      p.toe +=
        0.048 *
        (arc((phase - 0.18) / 0.15) ** 2 + arc((phase - 0.715) / 0.235) ** 2);
      // Spring off the front toe and brake on the back leg. Keep the
      // outgoing high/low guard available for the next linked draw.
      const catchStep =
        gather * (1 - smooth((f.cut - 0.293) / 0.055)) * (1 - release);
      p.toe += 0.034 * spring;
      p.leftPitch -= 0.42 * spring;
      a.shift -= 0.069 * spring;
      a.sink -= 0.045 * spring;
      p.shift -= 0.094 * catchStep;
      p.crouch += 0.035 * catchStep;
      p.lean -= 0.17 * catchStep;
      p.brake -= 0.44 * spring;
    }
  }
  if (heavy) {
    // Pivot on the ball of the rear foot and carry the other knee
    // around the turn before folding into the jump.
    const pivot = pulse(phase, 0.128, 0.216, 0.271, 0.318);
    rollHeel(p, 0.81 * pivot);
    p.toe += 0.134 * pivot;
    p.left -= 0.15 * pivot;
    p.leftZ -= 0.098 * pivot;
    p.leftPitch -= 0.69 * pivot;
  }
  if (leap) {
    // A grounded finisher plants during release. Keep that same mark
    // through the landing pose instead of restarting the step at .193.
    const grounded = f.y >= 0 && f.cut < 0.255;
    const plant = clamp(
      (phase - (heavy ? 0.264 : 0.18)) / (heavy ? 0.066 : 0.15),
    );
    // Keep the last grounded target until the knee starts to rise.
    const support = grounded ? 1 : 1 - smooth(f.cut / 0.034);
    p.left += (heavy ? 0.234 : 0.164) * mix(wide, smooth(plant), support);
    p.toe += 0.048 * arc(plant) ** 2 * support;
    p.toe += 0.048 * arc((f.cut - 0.29) / 0.054) ** 2;
    catchLanding(p, roll);
    // A hurried clip can already be in guard at contact. Give the clip
    // and the underlying stance one seat height throughout the descent.
    const seat = pulse(f.cut, 0.155, 0.224, 0.315, 0.35);
    const depth = mix(0.139, 0.256, load);
    a.seat = { depth, weight: seat };
    p.crouch = mix(p.crouch, depth, seat);
    // Move over the split stance before the leg reaches full extension.
    // Otherwise the IK reach limit seats the hips on the contact frame.
    const center = pulse(f.cut, 0.207, 0.247, 0.263, 0.3);
    const transfer = heavy ? 0.133 : 0.094;
    a.shift = mix(a.shift, transfer - positions[0], center);
    p.shift = mix(p.shift, transfer, center);
    const bend = heavy ? 0.58 : f.combo === 2 ? 0.54 : 0.24;
    p.lean += bend * fold;
    p.look -= 0.072 * fold;
    a.pitch += bend * fold;
    p.impact += land;
    if (heavy) {
      a.landing = pulse(f.cut, 0.144, 0.19, 0.316, 0.35);
      a.shift += 0.148 * land;
      a.bank += 0.19 * land;
      p.bank += 0.19 * land;
      p.brake += 1.08 * land;
      p.shift += 0.148 * land;
      p.twist += 0.51 * land;
      p.blade -= 0.74 * land;
    }
  }
}
// Keep the ward hand open through a grounded turn. The back foot pivots
// while the free knee crosses, then the lead sole catches the spin.
function bloomSpin(p: Stance, t: number, hit: number, duration: number) {
  const draw = smooth(t / 0.058);
  const turn = clamp((t - 0.058) / (hit - 0.058));
  const out = clamp((t - hit) / (duration - hit));
  const phase = 0.15 * draw + 0.27 * turn + 0.58 * out;
  const weight = draw * (1 - smooth((out - 0.61) / 0.39));
  const a = heroCut(p, motion.spin, phase, weight, 0.37, false);
  const pivot = pulse(t, 0.029, 0.074, hit, hit + 0.084);
  const lift = 0.049;
  const knee = arc((t - lift) / (hit - 1 / 60 - lift)) ** 2;
  const ward = pulse(t, 0.095, hit, hit + 0.039, duration);
  rollHeel(p, 0.86 * pivot);
  p.toe += 0.16 * knee;
  p.left -= 0.22 * knee;
  p.leftZ -= 0.12 * knee;
  p.leftPitch -= 0.73 * knee;
  p.wind += 0.97 * pivot;
  p.open = ward;
  a.palm = { reach: ward, elevation: 0.46 + 0.25 * arc(out) };
  // Bloom opens against the spin. Drop onto the standing leg, then
  // unwind the belt while the palm and sword continue in opposite arcs.
  const { compression, overshoot, recovery } = followThrough(out, 0, 1);
  a.sink += 0.095 * pulse(t, hit - 0.045, hit, hit + 0.021, duration);
  a.shift -= 0.067 * pivot - 0.092 * overshoot;
  a.pelvis -= 0.42 * ward - 0.33 * overshoot;
  a.twist += 0.28 * ward - 0.36 * recovery;
  a.bank += 0.26 * compression - 0.27 * overshoot;
  p.whip += 0.55 * overshoot - 0.47 * recovery;
  a.bank -= 0.31 * ward;
  a.headLag = 0.37 * pivot - 0.58 * ward;
}

function spellPose(p: Stance, k: number, t: number) {
  const ultimate = k === fx.fury || k === fx.frost || k === fx.storm;
  const duration = spellDuration(k);
  if (!duration || t < 0 || t >= duration) return;
  const hit =
    k === fx.tide ? 0.075 : k === fx.bolt ? 0.13 : ultimate ? 0.193 : 0.164;
  const tide = k === fx.tide;
  const bolt = k === fx.bolt;
  t = castTime(t, hit, duration);
  if (k === fx.bloom) return bloomSpin(p, t, hit, duration);
  const drive = smooth((t - hit + 0.061) / 0.048);
  const release = releaseCurve((t - hit + 2 / 60) * 30);
  const flick = smooth((t - hit + 0.024) / 0.031);
  const settle = pulse(t, hit, hit + 0.054, hit + 0.071, duration);
  const active = pulse(t, 0, min(0.057, hit * 0.53), duration * 0.62, duration);
  const lift = k === fx.storm || k === fx.bolt;
  const frost = k === fx.frost;
  const moon = k === fx.fury;
  const sun = lift || moon;
  const launch = k === fx.tide || frost;
  const reach = launch ? 1.53 : 0.97;
  // Key each spell's palm extension to its own release, including the
  // short tide cast. The off arm leads, reversing the sword-side twist.
  const gather = smooth(t / (hit - 2 / 60));
  const phase =
    0.28 * gather + 0.21 * release + 0.51 * clamp((t - hit) / (duration - hit));
  const a = play(p, motion.spell, phase, 0.76 * active);
  const coil = gather * (1 - release);
  const cast = release * (1 - smooth((phase - 0.56) / 0.32));
  a.pelvis = 0.62 * coil - 0.48 * cast;
  a.twist = -0.49 * coil + 0.59 * cast;
  a.shift = -0.051 * coil + 0.072 * cast;
  a.sink = 0.105 * coil - 0.04 * cast + 0.098 * settle;
  a.lean = -0.13 * coil + (launch ? 0.28 : -0.12) * cast;
  a.bank = -0.14 * coil + 0.18 * settle;
  a.palm = {
    reach: cast * active,
    elevation: lift ? 1.12 : moon ? 0.68 : frost ? -0.28 : 0.05,
  };
  blend(
    p,
    {
      shift: -0.039 + 0.092 * drive,
      lean: lift
        ? -0.175 + 0.38 * release
        : launch
          ? 0.09 + 0.35 * release
          : 0.05,
      crouch: frost ? 0.19 * release + 0.04 : launch ? 0.142 : 0.054,
      yaw: -0.4,
      pelvis: -0.19 + 0.39 * drive,
      twist: -0.86 + (moon ? 1.97 : 1.82) * release,
      open: release,
      roll: 0,
      toe: 0,
      // Drop the sword to the outside hip as the casting palm opens.
      arm: mix(sun ? 1.32 : 0.87, -0.45, release),
      elbow: 0.95 - 0.42 * release,
      blade: mix(sun ? 1.85 : 1.29, -0.46, flick),
      sweep: 0.28 - 0.45 * release,
      off: lift ? 1.32 + 0.28 * release : mix(-0.23, reach, release),
      bend: lift || launch ? mix(1.42, lift ? 0.46 : 0.29, flick) : 1.54,
      look: sun ? 0.33 * (1 - release) : 0,
      wind: 0.93,
      spread: 0.31,
    },
    active,
  );
  p.crouch += settle * (frost ? 0.024 : ultimate ? 0.095 : 0.059);
  p.lean += settle * (launch ? 0.105 : 0.064);
  p.off -= settle * (lift ? 0.47 : 0.18);
  if (tide || bolt) {
    // Open Tide over the planted front knee. Bolt gathers under the
    // raised hand, then snaps across the lead thigh.
    const push = smooth((t - hit + 0.074) / 0.036);
    // Cast from the hip, then the far shoulder. The palm and the
    // counterbalancing sword stay wound until the final two drawings.
    const belt = pulse(t, hit - 0.068, hit - 0.039, hit - 0.03, hit);
    const ribs = pulse(t, hit - 0.047, hit - 0.021, hit - 0.014, hit);
    const shoulder = pulse(t, hit - 0.026, hit - 0.006, hit, hit + 0.039);
    const carry = pulse(t, hit, hit + 0.036, hit + 0.046, hit + 0.112);
    const { compression, overshoot, recovery } = followThrough(
      t,
      hit,
      duration,
    );
    a.pelvis += (tide ? 0.85 : 1.01) * belt - 0.21 * shoulder + 0.23 * carry;
    a.twist += (tide ? 1.03 : 0.92) * ribs + 0.36 * shoulder - 0.31 * settle;
    // Hold the hips back against the stepping foot. The palm stops
    // first, the shoulder carries through and the knees take the load.
    a.coil = coil;
    a.sink += 0.062 * belt + (tide ? 0.061 : 0.095) * coil + 0.058 * shoulder;
    a.shift += 0.066 * belt - (tide ? 0.123 : 0.087) * coil - 0.043 * settle;
    a.twist += -0.31 * coil + 0.19 * shoulder + 0.14 * carry;
    a.bank += (tide ? 0.29 : -0.38) * ribs + (tide ? 0.32 : -0.25) * carry;
    a.headLag = -0.21 * ribs + 0.17 * settle;
    const step = push * (1 - smooth((t - duration * 0.66) / (duration * 0.34)));
    const turn = push * (1 - smooth((t - hit) / (duration - hit)));
    // Return over the shoulder before blending back to middle guard.
    // This keeps both ends of the blend on the same side of the body.
    const draw = release * (1 - smooth((phase - 0.63) / 0.27));
    a.counterCut = { draw, tide, weight: pulse(phase, 0, 0.21, 0.86, 1) };
    a.spine = {
      belt: tide ? -0.24 * coil + 0.23 * cast : 0.44 * coil + 0.51 * cast,
      lumbar: tide ? -0.41 * coil - 0.26 * cast : 0.64 * coil + 0.8 * cast,
      chest: tide
        ? -0.65 * coil - 0.74 * cast - 0.31 * carry
        : 0.86 * coil + 1.22 * cast + 0.27 * carry,
      weight: coil + cast,
    };
    a.shift += (tide ? 0.137 : 0.093) * turn;
    a.sink += (tide ? 0.163 : 0.105) * cast + 0.034 * coil;
    a.pitch = (tide ? -0.47 : 0.68) * coil + (tide ? -0.27 : 0.53) * cast;
    a.pelvis -= 0.33 * turn;
    a.twist += 0.24 * cast;
    // Tide arches away from the palm. Bolt folds under the raised arm.
    // Both brace against the cast before pulling the sword back to guard.
    const side = tide ? -1 : 1;
    a.shift += 0.042 * belt - 0.072 * compression + 0.054 * recovery;
    a.sink += (bolt ? 0.104 : 0.072) * compression - 0.048 * overshoot;
    a.pelvis += side * (0.28 * coil - 0.36 * compression + 0.21 * recovery);
    a.twist += side * (0.36 * compression + 0.29 * overshoot - 0.31 * recovery);
    a.spine.belt += 0.32 * belt + 0.23 * compression;
    a.spine.lumbar += side * (0.24 * ribs - 0.23 * recovery);
    a.spine.chest += side * (0.33 * overshoot - 0.25 * recovery);
    a.spine.weight = max(a.spine.weight, 0.84 * overshoot);
    p.left += (tide ? 0.212 : 0.162) * step;
    p.toe +=
      0.048 * (arc(push) + arc((t - duration * 0.66) / (duration * 0.34)));
    rollHeel(p, (tide ? 0.59 : 0.47) * turn);
    p.brake = 1.05 * settle - 0.39 * coil;
    p.whip =
      0.82 * settle - 0.29 * arc((t - hit - 0.074) / (duration - hit - 0.074));
  }
}
// The scene retires the dash at 500 ms, only 35 ms after contact. Keep
// the remaining weight transfer on this stage's hero sampler.
const vaultStarts = new WeakMap<CutPitch, number>();
function landVault(p: Stance, step: ReturnType<typeof dashPhase>) {
  catchLanding(p, step.roll);
  if (step.settle && sprintOrigin.has(p)) {
    // Shorten the first recovery swing under the descending belt.
    // Preserve the toe pivot and full horizontal road travel.
    const gather = 0.64 * step.settle;
    p.heel = mix(p.heel, sandalRoll(-p.rightPitch).y, gather);
    p.toe = mix(p.toe, sandalRoll(-p.leftPitch).y, gather);
  }
  p.crouch = mix(p.crouch, 0.276, step.settle);
  p.lean = mix(p.lean, 0.68, step.fold);
  p.look -= 0.061 * step.fold;
  p.shift += 0.072 * step.settle;
  p.impact += step.settle;
  p.brake += 1.16 * step.settle;
}
function dash(p: Stance, t: number, travel: number) {
  const pose = dashPhase(t);
  const { drive, brake, hop, recoil, plant, flight, whip } = pose;
  const fly = drive * (1 - brake);
  // Aerial checks freeze the tucked limbs and the rotation together.
  // Ground crossings still use the travel clock for both planted soles.
  const step = t === travel ? pose : dashPhase(travel);
  const catchStep = step.brake * (1 - hop);
  const brace = brake * (1 - hop);
  const stab = smooth((t - 0.031) / 0.035);
  const tuck = smooth((t - 0.246) / 0.092);
  blend(
    p,
    {
      lean: 0.31 + fly * 0.46 - 0.42 * brace + 0.31 * recoil,
      crouch:
        0.13 - 0.095 * fly + 0.034 * brace + 0.071 * plant - 0.088 * recoil,
      arm: mix(-0.52, 1.19, stab) - 2.37 * tuck + 1.41 * hop,
      elbow: 0.93 - 0.81 * fly + recoil * 0.61,
      blade: mix(2.73, -0.05, stab) - 0.61 * brake + 1.68 * hop,
      sweep: -0.81 + 1.23 * stab + 0.25 * brace,
      off: -0.42 - 0.81 * fly + brace * 1.43 + 1.05 * hop,
      bend: 0.83 + recoil * 0.68,
      left: 0.19 - 0.095 * step.flight + 0.166 * catchStep - 0.15 * recoil,
      right: -0.166 - 0.119 * step.flight - 0.071 * catchStep + 0.026 * recoil,
      heel: step.flight * 0.107 + recoil * 0.163,
      toe: step.flight * 0.193 + recoil * 0.232,
      leftPitch: -0.65 * step.flight - 0.66 * recoil,
      rightPitch: -0.84 * step.flight - 0.81 * recoil,
      shift: -0.06 + 0.102 * drive - 0.042 * brake,
      pelvis: -0.21 + 0.45 * drive - 0.39 * tuck,
      twist: 0.68 - 1.34 * drive + 1.06 * tuck - 0.32 * plant,
      wind: 0.64 + 0.36 * fly - 0.91 * recoil,
      roll: 0.04 * fly - 0.26 * recoil,
      look: 0.18 * fly,
    },
    pulse(t, 0, 0.029, 0.432, 0.465),
  );
  p.roll += hop * tau;
  p.brake = 1.14 * plant - 0.68 * recoil;
  p.impact = step.plant;
  catchLanding(p, step.skidRoll);
  landVault(p, step);
  p.stream = flight;
  p.whip = whip - 0.72 * recoil;
  return pose;
}
export function heroStance(
  f: HeroFrame,
  time: number,
  menu = false,
  cutPitch?: CutPitch,
) {
  const p = ready();
  if (cutPitch) samplers.set(p, cutPitch);
  p.guard =
    menu ||
    (!f.run &&
      !f.settle &&
      !f.spell &&
      f.stagger >= 0.27 &&
      f.victory === undefined)
      ? 1
      : 0;
  // Keep the idle weight transfer out of the held contact drawing.
  const idleTime =
    !menu && time && f.cut >= 0 && f.cut < 0.185
      ? time + cutFlightTime(f.cut, f.combo === 3 || f.riposte) - f.cut
      : time;
  blend(p, readyGuard(idleTime, menu));
  if (menu) return p;
  if (
    p.guard &&
    f.threat &&
    !f.block &&
    f.blockAge === undefined &&
    f.dash < 0
  ) {
    const { step, load, catchBlade, roll } = guardCoil(f.threat);
    const weight = smooth((f.cut - 0.31) / 0.16) * (1 - smooth(f.windup));
    p.right -= weight * 0.075 * step;
    p.heel += weight * 0.031 * arc(step);
    p.leftPitch -= weight * roll;
    p.toe += weight * (0.091 * sin(roll) + 0.04 * (cos(roll) - 1));
    p.left += weight * (0.091 * (1 - cos(roll)) + 0.04 * sin(roll));
    p.shift += weight * (0.067 * load - 0.019 * step + 0.022 * catchBlade);
    p.crouch += weight * (0.016 * step + 0.029 * load + 0.01 * catchBlade);
    p.pelvis -= weight * 0.12 * load;
    p.twist += weight * (0.22 * load - 0.12 * catchBlade);
    p.bank -= weight * (0.106 * load - 0.074 * catchBlade);
    p.lean += weight * (0.135 * load - 0.09 * catchBlade);
    p.look += weight * 0.04 * load;
    p.blade += weight * (-0.23 * step + 0.32 * load + 0.48 * catchBlade);
    p.guardLift = weight * (0.035 * load + 0.145 * catchBlade);
    p.sweep -= weight * 0.28 * load;
  }
  if (f.run) {
    sprint(p, f.stride, f.pace * 0.94);
    sprintOrigin.set(p, f.x);
  } else if (f.dash < 0 && Math.abs(f.y) < 1e-8) {
    // The jump ends at sin(PI), just shy of zero. Lock the soles
    // while the last horizontal follow-through finishes.
    groundTravel.set(p, f.x);
  }
  if (f.settle)
    blend(p, {
      arm: -0.05,
      elbow: 0.28,
      off: 0.05,
      bend: 0.31,
      blade:
        f.stopAge === undefined
          ? -0.61
          : mix(1.12, -0.61, smooth(f.stopAge / 0.38)),
      lean: 0,
      look: -0.14,
      right: -0.083,
      left: 0.096,
      crouch: 0.023,
    });
  if (f.stopAge !== undefined) stop(p, f.stopAge);
  // Use the outgoing blade line as the base of the next windup.
  // Only an uninterrupted chain gets this carry through the waist.
  const chain =
    (f.combo === 1 || f.combo === 2) &&
    f.cut >= 0 &&
    f.cut < 0.485 &&
    p.guard &&
    !f.block &&
    f.dash < 0;
  const link = cutLink(
    f.riposte ? cutFlightTime(f.cut, true) : f.cut,
    f.windup,
  );
  if (chain) {
    const low = f.combo === 1;
    const carry = link.hold;
    p.link = (low ? -1 : 1) * carry;
    blend(
      p,
      low
        ? {
            crouch: 0.214,
            lean: 0.61,
            shift: 0.083,
            pelvis: 0.08,
            twist: 0.66,
            bank: 0.18,
            blade: -0.68,
            sweep: 0.31,
          }
        : {
            crouch: 0.119,
            lean: -0.09,
            shift: -0.043,
            pelvis: -0.24,
            twist: -0.43,
            bank: -0.17,
            blade: 1.93,
            sweep: -0.23,
          },
      carry,
    );
  }
  if (f.stagger >= 0.135 && f.cut >= -0.125 && f.cut < 0.35)
    strike(p, f, cutPitch ?? defaultMotion(), chain ? link.release : 0);
  if (f.combo === 3 && p.guard && !f.windup && !f.block && f.dash < 0) {
    // Once the lead foot is down, check the backward sway with the
    // rear heel. The knee stays soft under the low sword shoulder.
    const catchStep = pulse(f.cut, 0.313, 0.35, 0.378, 0.456);
    // Wait for the lead sole to return at .344 before unloading the
    // back foot. Lift again on the return so it never slides flat.
    const correction = clamp((f.cut - 0.344) / 0.051);
    const reset = clamp((f.cut - 0.405) / 0.075);
    const step = arc(correction) ** 2 + arc(reset) ** 2;
    p.right += 0.074 * smooth(correction) * (1 - smooth(reset));
    p.heel += 0.036 * step;
    rollHeel(p, 0.47 * step);
    p.headTurn -= 0.16 * pulse(f.cut, 0.329, 0.38, 0.395, 0.472);
    p.shift -= 0.097 * catchStep;
    p.bank += 0.23 * catchStep;
    p.lean += 0.19 * catchStep;
    p.twist -= 0.26 * catchStep;
    p.crouch += 0.117 * pulse(f.cut, 0.315, 0.35, 0.39, 0.48);
    p.whip -= 0.43 * pulse(f.cut, 0.316, 0.376, 0.403, 0.48);
  }
  if (f.stagger >= 0.135 && f.windup && !actions.has(p)) {
    // Play the same loaded pose on both sides of the tick that changes
    // the combo. Fading the joints for the entire windup can take the
    // opposite quaternion path halfway through the spinning cut.
    strike(
      p,
      {
        ...f,
        combo: (f.combo % 3) + 1,
        cut: -0.125 * (1 - (chain ? link.load : f.windup)),
        attackY: -0.6,
      },
      cutPitch ?? defaultMotion(),
    );
  }
  if (f.spell && f.dash < 0) {
    spellPose(p, f.spell, f.cast);
    const counterCut = actions.get(p)?.counterCut;
    if (counterCut && !f.run) p.guard = 1 - counterCut.weight;
  }
  if (f.block || (f.blockAge !== undefined && p.guard && !actions.has(p))) {
    const age = f.blockAge ?? 0.046;
    const { phase, shock, load, answer } = parryPhase(age);
    p.brake = shock - 0.66 * answer;
    p.wind += 0.79 * load;
    const a = play(p, motion.guard, phase, pulse(phase, 0, 0.055, 0.79, 1));
    a.bank = 0.21 * shock - 0.26 * load + 0.25 * answer;
    a.twist = 0.26 * shock + 0.19 * load - 0.65 * answer;
    a.pitch = -0.22 * load + 0.43 * answer;
    a.lag = 0.16 * load - 0.18 * answer;
    // Take the impact over the rear leg, behind the crossing of the blades.
    const yieldStep = f.contact?.overhead ? 0 : 0.073;
    a.shift =
      -0.029 * load + 0.084 * answer - yieldStep * (f.contact?.weight ?? 0);
    a.sink = 0.19 * (f.contact?.weight ?? 0) + 0.043 * load;
    p.left += 0.106 * answer;
    rollHeel(p, 0.43 * answer);
    p.whip = 0.64 * answer - 0.24 * shock;
    a.lunge = pulse(phase, 0.54, 0.65, 0.66, 0.75);
  }
  if (f.dash >= 0) {
    if (cutPitch && f.dash >= 0.318) vaultStarts.set(cutPitch, time - f.dash);
    const cut = f.dashCut ?? f.dash;
    const { hop, coil, recoil } = dash(p, cut, f.dash);
    const vault = hop > 0 && hop < 1;
    const a = play(
      p,
      motion.dash,
      dashClipPhase(cut),
      pulse(cut, 0, 0.014, 0.283, 0.477),
    );
    const launch = pulse(f.dash, 0.009, 0.05, 0.056, 0.091);
    a.vault = vault;
    const extension = arc((a.phase - 0.29) / 0.17);
    a.spine = {
      belt: 0.74 + 0.085 * extension,
      lumbar: 0.91 + 0.09 * extension,
      chest: 1.04 + 0.07 * extension,
      weight: pulse(a.phase, 0.17, 0.29, 0.635, 0.68),
    };
    const push = pulse(cut, 0.012, 0.028, 0.033, 0.052);
    const ribs = pulse(cut, 0.024, 0.041, 0.044, 0.056);
    const release = pulse(cut, 0.039, 0.053, 0.056, 0.097);
    const carry = pulse(cut, 0.056, 0.097, 0.112, 0.181);
    a.spine.chest += 0.082 * carry;
    a.spine.belt -= 0.12 * carry;
    a.coil = coil;
    a.sink += 0.132 * coil;
    a.shift -= 0.061 * coil;
    a.lean += 0.24 * coil;
    a.twist -= 0.29 * coil;
    a.pelvis += 0.28 * push - 0.23 * release;
    a.twist += 0.32 * a.spine.weight + 0.34 * ribs + 0.28 * carry;
    a.bank -= 0.19 * release + 0.23 * carry;
    a.headLag = -0.26 * ribs + 0.19 * carry;
    a.extend -= 0.35 * push;
    p.whip += 0.62 * carry;
    // Keep the mask and sword low through the skid. The lead foot
    // arrests the hips while the shoulder continues past the knee.
    const skid = pulse(a.phase, 0.46, 0.58, 0.635, 0.68);
    // The blade may be checked mid-pass. Seat the hips on the actual
    // road clock, then push off into the return vault.
    const loadKnee = pulse(f.dash, 0.246, 0.298, 0.3, 0.336);
    a.center = pulse(f.dash, 0.204, 0.241, 0.291, 0.327);
    a.seat = {
      depth: 0.166 + 0.134 * loadKnee,
      weight: pulse(f.dash, 0.201, 0.242, 0.318, 0.351),
    };
    const { compression, overshoot, recovery } = followThrough(
      a.phase,
      0.58,
      0.68,
    );
    a.spine.chest += 0.16 * overshoot - 0.09 * skid + 0.14 * loadKnee;
    a.spine.lumbar -= 0.22 * recovery;
    a.spine.belt -= 0.36 * compression + 0.29 * overshoot;
    a.shift += 0.092 * skid - 0.078 * compression + 0.036 * overshoot;
    a.sink += 0.079 * skid + 0.083 * compression - 0.055 * recovery;
    a.pelvis += 0.27 * push - 0.36 * compression + 0.24 * recovery;
    a.twist += 0.31 * overshoot - 0.29 * recovery;
    a.pelvis -= 0.23 * skid;
    a.twist += 0.34 * skid;
    if (vault) a.clearance = max(0, -f.y);
    rollHeel(p, 0.78 * launch);
    a.lunge = 0.26 * pulse(a.phase, 0.47, 0.56, 0.575, 0.614);
    a.pitch = 0.23 * pulse(a.phase, 0.02, 0.14, 0.46, 0.61);
    a.lag = 0.24 * p.stream;
    if (f.counterAge !== undefined) {
      // A second lash can start mid-pass. Wind under the travelling
      // shoulder, lead with the hip and re-extend into the return hit.
      const age = f.counterAge;
      const load = pulse(age, -0.089, -0.056, -0.049, -0.009);
      const drive = pulse(age, -0.061, -0.031, -0.02, 0.026);
      const ribs = pulse(age, -0.038, -0.012, 0.018, 0.083);
      const follow = pulse(age, 0.06, 0.092, 0.104, 0.156);
      a.pelvis += -0.45 * load + 0.7 * drive - 0.18 * follow;
      a.twist += -0.42 * load + 0.27 * ribs + 0.35 * follow;
      a.headLag = -0.23 * ribs + 0.15 * follow;
      a.draw = pulse(age, -0.067, -0.031, -0.024, 0);
      a.bank += 0.19 * follow;
      a.pitch += 0.14 * drive;
      p.whip += 0.61 * follow;
    }
    if (f.lowPass) {
      // Pass below the visor. Unfold the trailing leg close to the
      // paving and leave the airborne return on its own arc.
      const skim = pulse(f.dash, 0.062, 0.11, 0.19, 0.232);
      p.heel -= 0.055 * skim;
      p.toe -= 0.115 * skim;
      p.lift -= min(0.155, max(0, -f.y) * 0.86) * skim;
      a.pitch += 0.12 * skim;
      a.lag -= 0.14 * skim;
    }
    if (f.evadeAt !== undefined) {
      // Slip under the incoming edge, then gather the rear ankle
      // beneath the belt as the lead knee crosses the chest.
      const evade = smooth((f.dash - f.evadeAt) / 0.033);
      const slip = evade * pulse(f.dash, 0.056, 0.102, 0.187, 0.239);
      const fold = evade * recoil;
      a.spine.chest += 0.14 * slip;
      a.bank -= 0.36 * slip;
      p.right += 0.049 * slip + 0.026 * fold;
      p.left -= 0.041 * slip;
      p.rightPitch -= 0.19 * fold;
      p.leftZ -= 0.036 * fold;
      p.lean += 0.14 * fold;
      p.look -= 0.17 * fold;
      p.whip -= 0.38 * fold;
    }
    a.bank -= 0.14 * pulse(a.phase, 0.47, 0.58, 0.61, 0.72);
    // A new cast can arrive before the return hop finishes. Release
    // the support hand on its own clock without replacing the dash's
    // sword, travel or leg targets with the grounded casting stance.
    if (f.spell && f.cast < f.dash) {
      const cast = ready();
      spellPose(cast, f.spell, f.cast);
      const palm = actions.get(cast)?.palm;
      if (palm?.reach) {
        a.palm = palm;
        a.twist += 0.32 * palm.reach;
        a.bank += (f.spell === fx.bolt ? -0.21 : 0.24) * palm.reach;
        p.open = cast.open;
        p.whip += cast.whip * palm.reach;
      }
    }
    groundTravel.set(p, dashFootTravel(f.dash, f.x));
  } else if (cutPitch) {
    const start = vaultStarts.get(cutPitch);
    if (start !== undefined) {
      const age = time - start;
      if (
        age < 0.5 - 1e-7 ||
        age >= 0.63 ||
        actions.has(p) ||
        f.stagger < 0.27 ||
        f.spell
      )
        vaultStarts.delete(cutPitch);
      else landVault(p, dashPhase(age));
    }
  }
  if (f.victory !== undefined && f.dash < 0) {
    // Recover into a high guard, clear the edge and turn the blade down
    // as the last of the keeper's light returns to the mask.
    const age = f.victory;
    const lift = smooth((age - 0.227) / 0.28);
    const sweep = smooth((age - 0.535) / 0.152);
    const step = smooth((age - 0.38) / 0.29);
    blend(
      p,
      {
        yaw: -0.31 - 0.52 * lift + 0.25 * sweep,
        lean: 0.32 - 0.33 * lift + 0.17 * sweep,
        blade: -0.69 + 2.73 * lift - 2.93 * sweep,
        arm: 0.48 + 1.28 * lift - 1.63 * sweep,
        elbow: 0.33 + 0.44 * lift - 0.47 * sweep,
        twist: 0.54 * lift - 0.81 * sweep,
        right: -0.2 + 0.11 * step,
        heel: 0.14 * arc((age - 0.37) / 0.31),
        left: 0.17,
        wind: 0.36 + 0.51 * arc((age - 0.47) / 0.36),
        off: 0.58 - 0.71 * lift + 0.44 * sweep,
        look: 0.19 - 0.12 * lift - 0.18 * sweep,
      },
      pulse(age, 0.174, 0.311, 0.85, 0.979),
    );
  }
  if (f.stagger < 0.27 && !f.block) {
    const { recoil, lag, catchStep, reset, settle, flight, fold } = hitPhase(
      f.stagger,
    );
    const overhead = f.hitMove === move.slam || f.hitMove === move.wall;
    const low = f.hitMove === move.pounce || f.hitMove === move.howl;
    const side = low ? -1 : 1;
    // A descending blow folds the chest. A body check drives the near
    // shoulder back, leaving the sword behind as the lead knee buckles.
    p.lean +=
      (overhead ? 0.74 : low ? -0.53 : -0.97) * recoil + 0.31 * catchStep;
    p.look += (overhead ? -0.31 : 0.32) * lag - 0.16 * reset;
    p.twist += side * (-0.84 * recoil + 0.32 * reset);
    p.bank += side * (0.21 * recoil + 0.31 * lag - 0.23 * reset);
    p.pelvis += side * (0.32 * recoil - 0.17 * catchStep);
    p.crouch +=
      0.046 * recoil + (overhead ? 0.23 : 0.156) * catchStep + 0.072 * settle;
    p.shift += 0.089 * catchStep - 0.11 * recoil - 0.054 * settle;
    p.spread += 0.32 * recoil;
    p.right -= 0.065 * arc((f.stagger - 0.006) / 0.145) ** 2;
    p.heel += (low ? 0.107 : 0.04) * lag;
    p.rightPitch -= (low ? 0.65 : 0.32) * lag;
    p.brake = recoil - 0.62 * reset;
    p.whip = side * (-0.58 * lag + 0.79 * reset - 0.33 * settle);
    p.arm -= 0.94 * lag;
    p.blade += 0.42 * recoil - 1.02 * lag + 0.54 * reset;
    p.off -= 0.79 * recoil;
    const launched =
      f.y < 0 ||
      f.hitMove === move.rush ||
      f.hitMove === move.feint ||
      f.hitMove === move.pounce;
    if (launched && flight) {
      if (f.y >= 0) p.lift += 0.146 * flight;
      airRecoil(p, flight, fold, true);
    }
    p.guard = max(p.guard, smooth((f.stagger - 0.115) / 0.094));
  }
  if (f.stagger < 0.135 || (f.victory ?? 0) > 0.174) actions.delete(p);
  const action = actions.get(p);
  if (
    action &&
    f.contact &&
    (swordAction(action) || action.clip === motion.guard)
  )
    action.intercept = f.contact;
  return p;
}
const castFrames: Record<number, number> = {
  [move.wave]: 21,
  [move.volley]: 16,
  [move.rain]: 21,
  [move.orb]: 22,
  [move.snipe]: 13,
  [move.hex]: 23,
  [move.roots]: 27,
  [move.toll]: 23,
  [move.blizzard]: 21,
  [move.mirror]: 20,
  [move.eclipse]: 21,
  [move.barrage]: 22,
  [move.crossfire]: 17,
  [move.ritual]: 24,
};
// The undamped contact weight survives the stage's frame-rate smoothing.
// During the jump the engine supplies root height. Only tuck the legs here.
const groundStrike = new WeakMap<
  Stance,
  {
    plant: number;
    drop: number;
    altitude: number;
    retreat: number;
    defeat?: boolean;
  }
>();

// Carry the last approach pose into the tell without resetting the feet.
const oniBrace = {
  yaw: -0.65,
  lean: 0.43,
  shift: -0.052,
  pelvis: 0.26,
  twist: -0.51,
  elbow: 1.02,
  off: 0.18,
  bend: 1.03,
  spread: 0.42,
  right: -0.242,
  left: 0.352,
  rightZ: 0.06,
  leftZ: -0.06,
  heel: 0,
  toe: 0,
  rightPitch: 0,
  leftPitch: 0,
};
const heavyRelease = 3 / 60;
const oniSeat = 4 / 60,
  oniRelease = oniSeat + 3 / 60;
function oniCompression(t: number) {
  const f = clamp(t / oniSeat);
  // Peak a third of the way into the catch, then brake into the hold.
  return 1 - (1 - f) ** 3 * (1 + 3 * f);
}
function slamRecovery(t: number, oni: boolean) {
  if (oni) {
    // Seat in four presentation frames, hold the crushed silhouette
    // for three more. The free hand and beads can still carry through.
    if (t < oniSeat) return mix(0.56, 0.64, oniCompression(t));
    if (t < oniRelease) return 0.64;
    // First pull stalls. Move the hips back while the iron is still down.
    if (t < 0.24) return clipArc(t, oniRelease, 0.24, 0.64, 0.79, 0, 0.44);
    // Keep tension in the arms until the legs have straightened. Once
    // the head clears the stone, carry its momentum past the shoulder.
    if (t < 0.32) return clipArc(t, 0.24, 0.32, 0.79, 0.86, 0.44, 1.14);
    return clipArc(t, 0.32, 0.45, 0.86, 1, 1.14);
  }
  if (t < 0.067) return clipArc(t, 2 / 60, 0.067, 0.56, 0.64, 0, 2.1);
  if (t < 0.15) return clipArc(t, 0.067, 0.15, 0.64, 0.79, 2.1, 0.93);
  return clipArc(t, 0.15, 0.45, 0.79, 1, 0.93);
}

// Each planted ankle cancels the root's retreat until its own swing.
// On wide stages overlap the two lifts into a short back hop so the
// boots never have to cross or stretch a leg to reach the next mark.
function stepBack(p: Stance, distance: number, size: number, phase: number) {
  const travel = smooth(phase);
  const stride = distance / size;
  const span = 0.5 + 0.4 * smooth((Math.abs(stride) - 0.19) / 0.56);
  const front = clamp(phase / span);
  const rear = clamp(1 + (phase - 1) / span);
  const right = stride * (travel - smooth(rear));
  const left = stride * (travel - smooth(front));
  p.right += right * cos(p.yaw);
  p.rightZ += right * sin(p.yaw);
  p.left += left * cos(p.yaw);
  p.leftZ += left * sin(p.yaw);
  p.toe += 0.076 * arc(front);
  p.heel += 0.061 * arc(rear);
  p.leftPitch -= 0.24 * arc(front);
  p.rightPitch -= 0.37 * arc(rear);
  return distance * (1 - travel);
}

// The Lord's sprite sways over the road during the tell. Release that
// offset over the first two ticks of the leap or the running approach.
function plantLord(p: Stance, m: MonsterFrame, t: number, launch: number) {
  if (t >= launch + 2 / fps) return;
  const sway = 0.1 * sin(1.5 * PI * (1 + (t * fps) / max(1, m.e.windup)));
  groundTravel.set(
    p,
    (-sway * (1 - smooth(((t - launch) * fps) / 2))) / m.p.size,
  );
}

function groundSlam(p: Stance, m: MonsterFrame) {
  const { e, incoming, bossId, fraction } = m;
  const ogre = e.kind === 4;
  const floating = !ogre && bossId === 3;
  const left = e.tell - fraction;
  const elapsed = e.windup - left;
  const t = e.tell ? -left / fps : incoming;
  const oni = !ogre && bossId === 0;
  const lord = !ogre && bossId === 2;
  const hold = e.tell
    ? smooth(elapsed / (oni ? 4 : 10))
    : m.slamChain
      ? 1 - smooth((t - oniRelease) / (0.181 - oniRelease))
      : oni
        ? 1 - smooth((t - 0.355) / 0.095)
        : 1 - smooth((t - 0.17) / 0.28);
  if (!hold) return;
  // The leap starts with 17 ticks remaining. Keep contact at .56 even
  // when a chained spell cuts the retrieval short.
  const gather = clamp(elapsed / max(1, e.windup - 17));
  const release = clamp(1 + t / heavyRelease);
  // At 60 Hz show the shaft passing over the fist on the penultimate
  // drawing. Save the fastest part of the arc for the strike itself.
  const swing = oni ? smooth(release) : releaseCurve(release);
  const hang = oni ? 0.338 : 0.265;
  const phase =
    t < -17 / fps
      ? 0.16 * smooth(gather)
      : t < -hang
        ? clipArc(t, -17 / fps, -hang, 0.16, 0.38, 0, 0.32)
        : t < -heavyRelease
          ? clipArc(t, -hang, -heavyRelease, 0.38, 0.44, 0.32)
          : t < 0
            ? 0.44 + 0.12 * swing
            : slamRecovery(t, oni);
  const a = play(p, motion.slam, phase, hold);
  if (oni) {
    // Hang the club off the right shoulder. Throw the belt forward
    // under it at takeoff and keep the trailing leg long in flight.
    const belt = pulse(phase, 0.009, 0.097, 0.159, 0.237);
    // Bring the hips between the planted feet before folding. Staying
    // on the back leg would bottom out the far knee throughout the tell.
    const center = pulse(phase, 0, 0.057, 0.08, 0.158);
    const drag = pulse(phase, 0.056, 0.16, 0.233, 0.334);
    const arch = pulse(phase, 0.225, 0.37, 0.445, 0.518);
    const land = pulse(phase, 0.49, 0.56, 0.68, 0.78);
    // The rim stops first. The belt yields, then the iron draws the
    // loaded shoulder down and across the planted feet.
    const shock =
      pulse(t, -0.026, 0, 0.046, 0.088) -
      0.43 * pulse(t, 0.074, 0.103, 0.116, 0.155);
    // The belt rebounds while the iron stays pinned.
    const crush = oniCompression(t) * (1 - smooth((t - oniRelease) / 0.13));
    const yieldKnee = pulse(t, oniSeat, 0.101, 0.109, 0.158);
    const torque = pulse(t, 0.014, oniSeat, 0.08, 0.158);
    const recoil = pulse(t, oniRelease, 0.165, 0.177, 0.232);
    const stall = pulse(t, 0.15, 0.232, 0.253, 0.352);
    const heave = pulse(t, 0.262, 0.346, 0.361, 0.439);
    const drive = pulse(t, -0.085, -0.033, -0.021, 0);
    // Keep the falling belt between the ankles through the last turn.
    // Reaching with either leg here makes the hips bob before impact.
    a.center = pulse(t, -0.125, -0.072, -0.021, 0.012);
    a.pelvis -= 0.42 * drive;
    const shoulder = pulse(t, -0.046, -0.019, 0.009, 0.042);
    // Pull against the planted rim, yield back over it, then drive
    // through the opposite hip. Keep strain upstream of the wrist IK.
    const strain = m.reduced ? 0 : 0.038 * stall * sin(tau * 13 * t);
    // Fail the first pull on the weapon side. Throw the free shoulder
    // back over the rear knee before the head of the club can leave.
    a.pelvis += 0.38 * recoil - 0.43 * stall + 0.36 * heave;
    a.bank += -0.23 * recoil + 0.39 * stall - 0.29 * heave + strain;
    a.headLag = -0.18 * crush + 0.21 * stall;
    a.twist += 0.63 * torque - 1.4 * strain + 0.32 * stall;
    a.pelvis -= 0.16 * crush;
    a.shift +=
      0.161 * center +
      0.038 * drag -
      0.139 * land -
      0.12 * crush -
      0.074 * recoil +
      0.023 * stall -
      0.053 * heave;
    const squat = pulse(phase, 0.049, 0.128, 0.161, 0.249);
    a.sink += 0.106 * belt + 0.085 * squat - 0.12 * center;
    a.lean += 0.15 * belt + 0.19 * squat - 0.12 * center + 0.12 * arch;
    // Let the knees compress after contact. Keep the rim planted
    // as the shoulder recoils and the legs start to extend.
    const seat = pulse(t, -0.052, 0, 0.285, 0.39);
    if (seat)
      a.seat = {
        depth:
          0.19 +
          0.18 * crush -
          0.021 * yieldKnee -
          0.069 * recoil +
          0.122 * stall -
          0.035 * heave,
        weight: seat,
      };
    // The bead collar rides on the ribs. Keep it moving past the
    // arrested belt and let the mane take the same impulse later.
    const overrun = pulse(t, 0.025, oniSeat, 0.091, 0.176);
    a.lean += 0.17 * overrun - 0.23 * recoil + 0.26 * stall;
    // The collar keeps falling after the belt bottoms out. Delay its
    // return until the first pull against the pinned rim.
    const fall = pulse(t, 0.032, 0.081, oniRelease, 0.19);
    // Unfold from the knees up. At the apex the belt has already
    // started down while the ribs and iron are still arcing overhead.
    const spring = pulse(phase, 0.157, 0.25, 0.32, 0.404);
    const apex = pulse(phase, 0.23, 0.376, 0.41, 0.48);
    const drop = smooth((t + 0.112) / 0.091);
    const fold = smooth((t + 0.061) / 0.061);
    const hammer = smooth((t + 0.043) / 0.048);
    a.spine = {
      belt: 0.43 * squat - 0.29 * spring + 0.66 * drop + 0.38 * crush,
      lumbar: 0.68 * squat - 0.52 * apex + 0.94 * fold + 0.49 * overrun,
      chest: 0.94 * squat - 0.89 * apex + 1.29 * hammer + 0.65 * fall,
      weight: pulse(phase, 0.043, 0.126, 0.64, 0.739),
    };
    a.sink -= 0.083 * spring;
    a.pelvis += 0.33 * spring - 0.24 * drive;
    a.twist += -0.35 * spring + 0.28 * shoulder;
    p.whip = hold * (0.86 * apex - 1.08 * shock + 0.59 * fall);
    a.shift += 0.021 * fall;
    a.twist += 0.17 * fall;
    a.bank += 0.14 * overrun;
    a.twist +=
      -0.54 * drag +
      0.49 * arch -
      0.32 * drive +
      0.46 * shoulder +
      0.07 * overrun -
      0.69 * recoil -
      0.61 * heave;
    a.pitch =
      0.29 * shoulder +
      0.26 * drag -
      0.13 * center +
      0.18 * belt -
      0.71 * arch +
      0.05 * shock -
      0.14 * crush +
      0.043 * torque +
      0.23 * fall -
      0.06 * recoil +
      0.17 * stall -
      0.38 * heave;
    a.bank +=
      0.46 * drag - 0.13 * arch + 0.36 * shock - 0.23 * recoil - 0.26 * heave;
    // Follow the loading shoulder to keep the spine below a half turn.
    a.pelvis += -0.31 * belt - 0.79 * drag + 0.21 * arch - 0.27 * land;
    p.brake =
      1.31 * shock +
      0.56 * overrun -
      0.37 * yieldKnee -
      0.86 * recoil +
      0.43 * heave;
  }
  if (ogre) {
    // Let the cleaver hang through the first pull. The wrist snaps
    // through only after the shoulder has committed to the drop.
    const raise = pulse(phase, 0.09, 0.32, 0.44, 0.54);
    a.twist += 0.63 * raise;
    a.bank -= 0.19 * raise;
    a.pitch = -0.16 * raise + 0.24 * pulse(t, -0.056, 0.04, 0.082, 0.19);
    const drag = pulse(phase, 0.012, 0.115, 0.225, 0.364);
    const chop = pulse(t, -0.071, -0.018, 0, 0.063);
    // Brace the cleaver on one shoulder. Tip into a diagonal chop and
    // let the belly catch up after the steel has already struck.
    const brace = pulse(phase, 0.18, 0.35, 0.43, 0.506);
    const belly = pulse(t, 0, 0.064, 0.092, 0.18);
    a.pelvis += 0.26 * brace - 0.38 * chop;
    a.twist += 0.42 * chop;
    a.bank += -0.27 * brace + 0.19 * belly;
    a.pitch -= 0.39 * belly;
    a.shift -= 0.049 * brace + 0.057 * belly;
    a.lag += 0.82 * drag - 0.44 * raise + 0.37 * chop;
    a.lean += 0.23 * drag + 0.09 * chop;
    a.bank += 0.36 * drag;
    a.extend = 0.58 * chop;
    a.sink -= 0.042 * drag;
    p.brake = pulse(t, -0.028, 0.038, 0.081, 0.174);
  }
  if (lord) {
    if (e.tell && m.p.sprite === 5) plantLord(p, m, t, -17 / fps);
    // Leave the long odachi room to pivot around its planted point. The
    // Lord absorbs the impact farther back than the shorter club users.
    const brace = pulse(phase, 0.54, 0.62, 0.67, 0.76);
    const hoist = pulse(phase, 0.038, 0.125, 0.168, 0.275);
    const plunge = pulse(phase, 0.46, 0.56, 0.58, 0.68);
    const pull = pulse(phase, 0.63, 0.72, 0.77, 0.89);
    const hang = pulse(phase, 0.16, 0.338, 0.438, 0.536);
    const drive = pulse(phase, 0.402, 0.505, 0.56, 0.68);
    // Stay low under the pinned sword while the clip begins its pull.
    // The belt bottoms out before the shoulder reaches the leading knee.
    const seat = pulse(t, 0, 0.064, 0.092, 0.19);
    const fold = pulse(t, 0.012, 0.072, 0.086, 0.163);
    a.seat = {
      depth: 0.306 + 0.054 * seat,
      weight: pulse(t, 0, 0.05, 0.131, 0.193),
    };
    a.spine = {
      belt: 0.49 * hoist - 0.34 * hang + 0.65 * drive + 0.31 * brace,
      lumbar: 0.73 * hoist - 0.62 * hang + mix(0.85 * plunge, 1.43, seat),
      chest: 1.02 * hoist - 0.92 * hang + mix(1.19 * plunge, 1.82, fold),
      weight: pulse(phase, 0.035, 0.116, 0.68, 0.79),
    };
    a.pelvis += 0.34 * hang - 0.39 * drive + 0.28 * pull;
    a.bank += 0.23 * hoist - 0.27 * hang + 0.24 * brace;
    a.coil = hoist + seat;
    a.shift -= 0.034 * hoist + 0.129 * brace + 0.067 * plunge + 0.043 * pull;
    a.sink += 0.063 * hoist + 0.076 * plunge + 0.042 * brace;
    a.shift -= 0.035 * seat;
    a.pitch += 0.19 * hoist + 0.14 * plunge - 0.22 * pull;
    a.twist += -0.29 * hoist + 0.24 * plunge + 0.17 * brace;
    const catchStep = pulse(t, 0.278, 0.335, 0.354, 0.444);
    p.whip = hold * (1.18 * plunge - 0.81 * pull) + 0.31 * catchStep;
    p.brake = hold * (brace - 0.52 * pull) - 0.4 * catchStep;
  }
  // Set both feet wide before the downstroke so the rim can stay pinned.
  const airborne = pulse(t, -17 / fps, -0.38, -0.17, -0.028);
  // Gather into the leap before opening the weapon shoulder. Unfold
  // the lead leg first, with both ankle targets back by the plant.
  const tuck =
    oni || lord ? hold * pulse(t, -17 / fps, -0.346, -0.302, -0.099) : 0;
  if (tuck && a.spine) {
    a.spine.belt = mix(a.spine.belt, -0.87, tuck);
    a.spine.lumbar = mix(a.spine.lumbar, -0.26, tuck);
    a.spine.chest = mix(a.spine.chest, 0.53, tuck);
    a.bank -= 0.24 * tuck;
    p.whip -= 0.78 * tuck;
  }
  const split = pulse(t, -0.24, -0.102, -0.078, -0.028);
  const step = smooth((t - 0.15) / 0.186);
  // The Oni has already braced on approach. Other keepers spread in flight.
  const widen = oni ? 1 : smooth((t + 17 / fps) / 0.17);
  const rearWidth = (oni ? oniBrace.right : -0.213) - p.right;
  const frontWidth = (oni ? oniBrace.left : 0.263) - p.left;
  blend(
    p,
    {
      yaw: oni ? -0.65 : -0.54,
      right: p.right + rearWidth * widen - (oni ? 0.113 : 0.171) * airborne,
      left:
        p.left +
        frontWidth * widen -
        (oni ? 0.11 : 0.194) * airborne +
        (oni ? 0 : 0.099) * split,
      heel: (oni ? 0.115 : 0.116) * airborne,
      toe: (oni ? 0.267 : !ogre && bossId === 2 ? 0.304 : 0.345) * airborne,
      leftPitch: -0.95 * airborne + 0.45 * split,
      rightPitch: -1.02 * airborne,
      lift: floating || oni || lord ? 0 : 0.067 * sin(PI * step),
      wind: 0.31 + 0.79 * pulse(t, -0.159, -0.023, 0.122, 0.344),
      impact:
        pulse(t, 0.016, 0.093, 0.105, 0.216) -
        0.42 * pulse(t, 0.162, 0.235, 0.246, 0.352),
    },
    hold,
  );
  const exit = (t - 0.238) / 0.212;
  const lead = 1 - smooth(2 * exit);
  if (oni) {
    // Straighten the trailing leg as the leading knee opens. Fold
    // back into the split only once the club starts to fall.
    const stretch = pulse(t, -0.47, -0.335, -0.231, -0.103) * hold;
    p.right += 0.077 * stretch;
    p.heel -= 0.052 * stretch;
    p.toe -= 0.126 * stretch;
    p.leftPitch += 0.54 * stretch;
    // Open in flight, keeping each landing mark until its foot lifts.
    const spread = smooth((t + 0.108) / 0.08) * hold;
    const rear = spread * (1 - smooth((t - 0.154) / 0.084));
    const front = spread * lead;
    p.right -= 0.018 * rear;
    p.left += 0.023 * front;
    p.rightZ = mix(p.rightZ, oniBrace.rightZ, hold) + 0.044 * rear;
    p.leftZ = mix(p.leftZ, oniBrace.leftZ, hold) - 0.044 * front;
  }
  p.toe = mix(p.toe, 0.274, tuck);
  p.left = mix(p.left, 0.073, tuck);
  p.right = mix(p.right, -0.364, tuck);
  p.heel = mix(p.heel, 0.128, tuck);
  p.rightPitch -= 0.34 * tuck;
  // The interpolated root can still be one leap sample above the road
  // on the first damage frame. Settle that residual at the hips before IK.
  const plant = m.slamChain
    ? 1 - smooth((t - oniRelease) / 0.061)
    : oni
      ? pulse(t, -0.026, 0, 0.294, 0.364)
      : pulse(t, -0.043, 0, 0.15, 0.3);
  const altitude = -m.p.y / (cos((14 * PI) / 180) * m.p.size);
  // The Matron remains airborne. Her hook reaches down through the
  // remaining gap while the robe clears the paving.
  const drop = floating ? min(0.04, altitude) : altitude;
  // Cancel the road retreat through the Oni's failed pull. Allow the
  // planted rim to scrape back only when the leading foot unweights.
  const mark = ogre ? (e.leader ? 0.84 : 0.71) : 1.07;
  const distance = t >= 0 ? m.p.x - mark : 0;
  const retreat = m.slamChain
    ? distance * plant
    : oni || lord
      ? stepBack(p, distance, m.p.size, exit)
      : distance * (1 - smooth((t - 0.15) / 0.16));
  if ((oni || lord) && !m.slamChain && t >= 0.154) {
    // Free the trailing boot from the wide impact stance while the
    // leading foot still carries the load of the pinned weapon.
    const rear = clamp((t - 0.154) / 0.084);
    const trail = 1 - smooth(rear);
    p.right += rearWidth * (trail - hold);
    p.left += frontWidth * (lead - hold);
    p.heel += 0.078 * arc(rear);
    p.rightPitch -= 0.46 * arc(rear);
    p.rightZ += 0.043 * arc(rear);
  }
  if (plant || retreat)
    groundStrike.set(p, { plant, drop: drop * plant, altitude, retreat });
}
// At the gate the road is still. Use distance to the hero for the whole
// keeper, so the belt, shoulders and sole share the same support phase.
function oniStep(p: Stance, distance: number) {
  const stride = 1.04;
  const phase = distance / stride;
  function foot(t: number, support: number, height: number) {
    const cycle = frac(t);
    const swing = clamp((cycle - support) / (1 - support));
    const lift = arc(swing ** 1.5) ** 2;
    return {
      x: stride * (support / 2 - cycle + smooth(swing)),
      lift: height * lift,
    };
  }
  const near = foot(phase, 0.59, 0.207);
  const far = foot(phase + 0.5, 0.54, 0.096);
  const stamp = pulse(frac(phase + 0.046), 0, 0.132, 0.16, 0.365);
  const step = pulse(frac(phase + 0.546), 0, 0.124, 0.14, 0.31);
  const weight = sin(tau * (phase + 0.034));
  const shoulders = sin(tau * (phase - 0.067));
  p.yaw = -0.49;
  p.right = near.x * cos(p.yaw);
  p.rightZ = 0.064 + near.x * sin(p.yaw);
  p.left = far.x * cos(p.yaw);
  p.leftZ = -0.064 + far.x * sin(p.yaw);
  p.heel = near.lift;
  p.toe = far.lift;
  p.rightPitch = -3.5 * near.lift;
  p.leftPitch = -3.1 * far.lift;
  p.crouch = 0.119 + 0.133 * stamp + 0.057 * step;
  p.shift = 0.05 * stamp - 0.026 * step;
  p.pelvis = 0.28 * weight;
  p.twist = -p.pelvis - 0.33 * shoulders;
  p.bank = 0.25 * weight + 0.18 * stamp;
  p.lean = 0.39 + 0.22 * stamp + 0.075 * step;
  p.look = 0.09 - 0.12 * stamp;
  p.arm = -1.37 - 0.23 * shoulders;
  p.elbow = 0.96 + 0.16 * stamp;
  const drag = pulse(frac(phase + 0.99), 0, 0.138, 0.17, 0.43);
  p.blade = 2.39 - 0.29 * sin(tau * (phase - 0.14)) + 0.32 * drag;
  p.brake = stamp - 0.54 * drag;
  p.spread = 0.34;
  p.off = 0.31 + 0.68 * shoulders;
  p.bend = 0.66 + 0.23 * weight;
  p.impact = stamp + 0.43 * step;
}

// A sliding step has no flight phase. Half a cycle of support on each
// side gives an exact handoff and keeps the soles low on the return.
export const lordStride = 0.76;
function lordStep(p: Stance, phase: number, weight = 1, land = 0) {
  function foot(cycle: number) {
    const t = frac(cycle);
    const lift = t > 0.5 ? arc(2 * t - 1) ** 2 : 0;
    // During support, d(x)/d(phase) = -stride. Blend the passing foot
    // forward over the other half, matching that velocity at both ends.
    const x = lordStride * (0.25 - t + smooth(2 * t - 1));
    return { x, lift };
  }
  const near = foot(phase + 0.5),
    far = foot(phase);
  const rear = (near.x + lordStride * 0.25) * weight;
  // Finish the last passing step in road space. After touchdown the
  // forward boot cancels all remaining root travel, including in depth.
  const front = mix(
    (far.x - lordStride * 0.25) * weight,
    -phase * lordStride,
    land,
  );
  p.right += rear * cos(p.yaw);
  p.rightZ += rear * sin(p.yaw);
  p.left += front * cos(p.yaw);
  p.leftZ += front * sin(p.yaw);
  // Entering or leaving the gait changes the stride length. Clear
  // the road during that adjustment, including on a reversed feint.
  const pickup = 0.034 * arc(weight);
  p.heel = 0.048 * near.lift * weight + pickup;
  p.toe = (0.048 * far.lift * weight + pickup) * (1 - land);
  p.rightPitch = -0.28 * near.lift * weight;
  p.leftPitch = -0.28 * far.lift * weight * (1 - land);
}

// Wave launches when its projectile starts travelling, well before damage.
export function lordCutAge(m: MonsterFrame) {
  const { e, fraction } = m;
  if (e.kind !== 6 || m.bossId !== 2) return;
  if (e.move === move.wave && e.tell) {
    if (waveStep(e, fraction) === 0 && m.prev?.move !== move.slam)
      return (e.windup - e.tell + fraction) / fps;
    return (castFrames[move.wave] - e.tell + fraction) / fps;
  }
  if (e.move === move.rush || e.move === move.feint)
    return e.tell
      ? (fraction - e.tell) / fps
      : m.incoming < 0.52
        ? m.incoming
        : undefined;
}

// Keep the blade high until the last three display frames. The .42 socket is the
// damage instant for both entries, including a chained wave's first frame.
function execution(p: Stance, m: MonsterFrame, t: number) {
  const { e } = m;
  const rush = (m.landed ?? e.move) === move.rush;
  const horizontal = (m.landed ?? e.move) === move.feint;
  // The stage checks the planted stance on a hit. Retain the shorter
  // check for an evade or a projectile cast.
  const check = m.landed ? 0 : 1 / fps;
  const wave = e.move === move.wave && waveStep(e, m.fraction) > 0;
  const prep = (e.windup - (wave ? castFrames[move.wave] : 0)) / fps;
  // Give the back leg the first beat of the tell. The hands stay in
  // low guard until the belt has moved back over the supporting boot.
  const load = clamp((t + prep) / max(0.01, prep - heavyRelease));
  const braceHip = horizontal
    ? pulse(load, 0, 0.124, 0.164, 0.35)
    : pulse(load, 0, 0.19, 0.19, 0.46);
  const drawTime = max(0, load - 0.094 * (1 - smooth((load - 0.14) / 0.42)));
  // The feint still sells a premature high guard. Spend the entire
  // straight draw on the ascent, including the first running step.
  const draw = horizontal
    ? 0.32 * smooth(drawTime / 0.56) + 0.68 * drawTime
    : load;
  // Round off the final rise while the hips are already unwinding.
  const chamber = draw < 0.88 ? draw : clipArc(draw, 0.88, 1, 0.88, 1, 1);
  const feint = e.move === move.feint ? pulse(t, -1.1, -0.86, -0.81, -0.51) : 0;
  const phase =
    t < -heavyRelease
      ? max(0, 0.31 * chamber - 0.034 * feint)
      : t < 0
        ? 0.31 + 0.11 * releaseCurve(1 + t / heavyRelease)
        : t < 0.105
          ? clipArc(t, check, 0.105, 0.42, 0.53, 0, 0.85)
          : t < 0.25
            ? clipArc(t, 0.105, 0.25, 0.53, 0.613, 0.85, 0.38)
            : clipArc(t, 0.25, 0.52, 0.613, 1, 0.38);
  const action = play(
    p,
    motion.odachi,
    phase,
    pulse(phase, 0, rush ? 0.071 : 0.145, 0.65, 0.96),
  );
  // Let the armour pitch into the run while the blade stays chambered.
  // Finish the extension before the shared rush/feint contact socket.
  const launch = -11 / fps;
  const approach = rush ? pulse(t, launch, -0.098, -0.071, 0) : 0;
  const drive = pulse(t, -0.092, -0.042, -0.032, 0);
  const coil = load * (1 - smooth((t + 0.078) / 0.078));
  const tension = coil * coil;
  // Load the rear hip before the guard rises. The belt reverses under
  // the high hands, leaving the shoulder behind until the last draw.
  const wind = pulse(phase, 0, 0.082, horizontal ? 0.23 : 0.094, 0.307);
  const yoke = horizontal
    ? pulse(phase, 0.053, 0.15, 0.258, 0.315)
    : pulse(phase, 0.067, 0.24, 0.244, 0.34);
  const reverse = pulse(t, -0.207, -0.115, -0.095, -0.039);
  // Crossfade the counter-turn from the ready pose into the clip.
  p.pelvis -= 0.39 * braceHip;
  p.twist += 0.64 * braceHip;
  action.pelvis += -0.39 * braceHip - 0.59 * wind + 0.35 * reverse;
  action.twist += 0.25 * braceHip - 0.91 * yoke;
  action.bank += 0.21 * wind - 0.19 * reverse;
  action.pitch -= 0.09 * yoke;
  action.pitch += 0.52 * approach + 0.32 * drive;
  action.pelvis += 0.31 * drive;
  action.tremor = m.reduced ? 0 : 0.013 * tension * sin(tau * 11 * t);
  // Let the rear toe push first. The ribs and hilt follow on separate
  // clocks, with the point still climbing as the hips change direction.
  const belt = checkedTime(t, 0, 0.104, check);
  const push = pulse(belt, -0.128, 0.022, 0.117, 0.39);
  const shoulder = pulse(t, -0.052, -0.016, -0.012, 0);
  action.extend += 0.28 * shoulder;
  const cleave = pulse(belt, -0.038, 0, 0.012, 0.085);
  action.pelvis -= 0.78 * cleave;
  action.twist += 0.65 * cleave;
  action.bank += 0.33 * cleave;
  action.pitch += 0.21 * cleave + 0.12 * push;
  // The belt passes centre first. The shoulders keep turning over the
  // stuck point while the rear boot scrapes forward on a raised heel.
  const overshoot = pulse(belt, 0, 0.062, 0.092, 0.228);
  const follow = pulse(belt, 0.014, 0.116, 0.149, 0.298);
  const recoil = pulse(belt, 0.137, 0.232, 0.252, 0.338);
  // The feint shows the high guard first. Drop the hilt outside the
  // ribs, then unwind across the road into the common contact socket.
  if (horizontal) {
    const draw = pulse(phase, 0.105, 0.207, 0.266, 0.316);
    action.sweep = pulse(phase, 0.105, 0.207, 0.42, 0.51);
    action.pelvis += 0.32 * draw - 0.24 * overshoot;
    action.twist += -0.49 * draw + 0.37 * overshoot;
    action.bank -= 0.32 * draw;
    action.pitch += 0.23 * draw;
  }
  action.pelvis += 0.55 * overshoot - 0.21 * follow + 0.29 * recoil;
  action.twist += 0.21 * overshoot + 0.56 * follow - 0.37 * recoil;
  // The gauntlets recoil above the bind while the feet are still
  // checked. Turn the breastplate back into the descending point lock.
  if (!m.reduced && !m.locked && (m.clashAge !== undefined || m.landed)) {
    const age = m.clashAge ?? t;
    const rebound = pulse(age, 0, 0.022, 0.046, 0.101);
    action.deflect = rebound;
    // Spring clear of the bind even when hit-stop holds the attack at
    // contact. The hips stay low while the breastplate rocks back.
    action.pitch -= (1.08 + 0.21 * cleave + 0.12 * push) * rebound;
    action.twist += 0.57 * rebound;
    action.bank -= 0.17 * rebound;
  }
  // Fold the visor into the draw, then wind the chest back under the
  // rising guard. Free the pelvis first, before the downstroke.
  const drawIn = pulse(phase, 0, 0.065, 0.085, 0.153);
  const windBack = pulse(phase, 0.078, 0.205, 0.248, 0.312);
  action.headLag =
    -0.32 * drawIn +
    0.26 * windBack -
    0.21 * overshoot +
    0.15 * follow -
    0.24 * (action.deflect ?? 0);
  action.pitch += 0.36 * drawIn - 0.34 * windBack;
  action.pelvis -= 0.26 * drawIn;
  action.twist -= 0.22 * windBack;
  action.bank -= 0.18 * follow;
  const catchStep = pulse(t, check, 0.125, 0.211, 0.432);
  const recover = pulse(t, 0.265, 0.378, 0.404, 0.52);
  // The rear boot takes the armour first. Straighten from the belt
  // while the point still drags, then seat the front sole under guard.
  const plantBoot = wave ? 0 : pulse(t, 0.263, 0.307, 0.32, 0.382);
  // The armour keeps descending after the forward boot has braked.
  // Let the rear knee catch it again as the sword comes back to guard.
  const settle = pulse(t, 0.343, 0.426, 0.443, 0.52);
  action.pitch +=
    0.19 * catchStep - 0.27 * plantBoot - 0.18 * recover + 0.14 * settle;
  // Draw the sword shoulder back around a rising spine as the rear
  // boot lands. Keep the head and the two-handed guard on target.
  action.twist -= 0.34 * plantBoot;
  action.pelvis += 0.15 * plantBoot;
  // Let the loaded shoulder dip after the boot lands. Continue the
  // counter-roll in the stance as the odachi clip fades out.
  const dip = 0.26 * plantBoot - 0.24 * recover + 0.13 * settle;
  action.bank += dip * action.weight;
  p.bank += dip;
  p.shift =
    -0.052 -
    0.108 * braceHip -
    0.061 * coil +
    0.27 * push +
    0.052 * overshoot -
    0.084 * recoil +
    0.057 * feint -
    0.069 * recover +
    0.043 * settle +
    0.045 * approach +
    0.027 * drive -
    0.053 * (action.deflect ?? 0);
  p.crouch =
    0.137 +
    0.098 * braceHip +
    0.106 * coil +
    0.022 * push +
    0.146 * cleave -
    0.043 * drive +
    0.026 * feint +
    0.18 * catchStep -
    0.095 * recoil -
    0.043 * recover +
    0.029 * plantBoot +
    0.136 * settle;
  // Sit into the back knee as the hands clear the helmet. Release the
  // hip before the point comes forward, including on the feint.
  const loadKnee = horizontal
    ? pulse(phase, 0.089, 0.19, 0.246, 0.303)
    : pulse(phase, 0.151, 0.231, 0.231, 0.307);
  // Pitch in the facing plane. Local roll alone disappears as the
  // armour turns broadside. Bow to lift, hang back under the weight,
  // then lead the shoulder out of the chamber with the belt.
  const bow = horizontal
    ? pulse(phase, 0, 0.083, 0.106, 0.179)
    : pulse(phase, 0, 0.074, 0.074, 0.164);
  const hoist = horizontal
    ? pulse(phase, 0.103, 0.197, 0.276, 0.353)
    : pulse(phase, 0.087, 0.174, 0.174, 0.334);
  const hips = smooth((t + 0.163) / 0.128);
  const ribs = smooth((t + 0.105) / 0.092);
  const edge = smooth((t + 0.063) / 0.063);
  const crush = pulse(belt, 0, 0.067, 0.143, 0.291);
  const absorb = pulse(belt, -0.032, 0.013, 0.089, 0.182);
  const bind = action.deflect ?? 0;
  action.spine = {
    belt:
      0.42 * bow +
      mix(-0.38 * hoist, 0.68, hips) -
      0.31 * crush -
      0.44 * recoil,
    lumbar:
      0.67 * bow +
      mix(-0.61 * hoist, 0.92, ribs) +
      0.24 * crush +
      0.08 * absorb -
      0.49 * bind -
      0.57 * recoil,
    chest:
      0.92 * bow +
      (horizontal
        ? mix(-0.71, 1.2, edge) * (hoist + (1 - hoist) * hips)
        : mix(-0.91 * hoist, 1.2, edge)) +
      0.14 * absorb +
      0.37 * overshoot +
      0.19 * follow -
      0.43 * recoil -
      1.19 * bind,
    weight: pulse(phase, 0.019, 0.078, 0.613, 0.729),
  };
  action.coil = max(loadKnee, cleave, crush);
  action.pelvis += 0.32 * hoist - 0.29 * crush;
  action.twist -= 0.26 * hoist + 0.23 * reverse;
  action.bank += (horizontal ? -0.29 : 0.25) * hoist - 0.24 * crush;
  p.shift += 0.018 * bow - 0.024 * crush + 0.026 * absorb;
  p.crouch += 0.094 * crush + 0.046 * absorb;
  if (horizontal) {
    p.crouch += 0.17 * loadKnee + 0.068 * drawIn;
    p.shift -= 0.118 * loadKnee + 0.055 * windBack;
  } else {
    // Unweight the belt as the hands pass the shoulder. Leave enough
    // knee travel for a second, deeper compression under the high hilt.
    const rise = pulse(phase, 0.073, 0.149, 0.149, 0.224);
    const lead = pulse(phase, 0.217, 0.302, 0.31, 0.39);
    p.crouch +=
      0.017 * drawIn - 0.084 * rise + 0.132 * loadKnee - 0.083 * drive;
    p.shift += -0.058 * drawIn - 0.157 * loadKnee + 0.077 * lead;
    action.pelvis += 0.45 * loadKnee + 0.2 * drive;
    action.twist -= 0.31 * loadKnee;
    action.bank += 0.21 * rise - 0.37 * loadKnee;
    action.spine.belt += 0.34 * lead;
    action.spine.lumbar += 0.25 * lead;
    action.spine.chest -= 0.21 * rise;
  }
  p.brake =
    1.14 * catchStep + 0.84 * plantBoot - 0.68 * recover + 0.44 * settle;
  p.wind = 0.14 + 0.91 * tension + 1.24 * pulse(t, -0.082, 0.016, 0.055, 0.255);
  p.impact = catchStep + 0.83 * plantBoot + 0.48 * settle;
  // Launch a short travelling fold at the sword check. The hem receives
  // the impulse fourteen frames later, even during the retreat.
  p.whip =
    1.21 * pulse(t, -0.045, 0, 0.018, 0.105) -
    0.86 * pulse(t, 0.081, 0.15, 0.17, 0.319) -
    0.64 * (action.deflect ?? 0);
  if (horizontal) p.whip += 0.57 * overshoot - 0.69 * follow;
  if (rush) plantLord(p, m, t, launch);
  let heel = 0;
  if (wave) {
    // Step back into the cast. The long blade finishes in low guard at
    // casting distance, without the melee point lock at the hero's feet.
    const step = waveStep(e, m.fraction);
    if (step < 1)
      lordStep(
        p,
        (1.28 - m.p.x) / (m.p.size * lordStride),
        1 - smooth((step - 0.72) / 0.28),
      );
  } else if (t < 0 && (e.move === move.feint || t >= -11 / fps)) {
    // Count back from the melee mark. Both soles arrive on phase zero
    // on every aspect ratio, even when a feint reverses direction.
    const weight =
      e.move === move.feint
        ? smooth((e.windup + t * fps) / 3)
        : smooth((11 + t * fps) / 2);
    const land = smooth((t + 0.078) / 0.044);
    lordStep(p, (1.28 - m.p.x) / (m.p.size * lordStride), weight, land);
    // Skim the passing boot along the road. Stacking a full walking
    // lift on top of toe-off forces the leg solver to raise the belt.
    const rear = 1 - 0.62 * coil;
    const front = 1 - 0.48 * coil;
    p.heel *= rear;
    p.rightPitch *= rear;
    p.toe *= front;
    p.leftPitch *= front;
    heel = 0.51 * tension + (rush ? 0.41 : 0.25) * drive;
  } else if (t < 0) {
    const pushOff = rush ? smooth(1 + (t - launch) / 0.062) : 1;
    heel = 0.51 * tension * pushOff;
  } else {
    // Lock the point and soles as the stage starts pulling the root back.
    // Release the back foot first. Hold the lead mark until toe-off.
    const plant = pulse(t, check, 0.077, 0.185, 0.286);
    const retreat = stepBack(p, m.p.x - 1.28, m.p.size, (t - 0.307) / 0.213);
    groundStrike.set(p, { plant, retreat, altitude: 0, drop: 0 });
    const drag = pulse(t, check, 0.151, 0.192, 0.307);
    const boot = arc((t - 0.192) / 0.115);
    p.right += 0.094 * drag;
    p.rightZ -= 0.035 * drag;
    action.pivot = 0.59 * drag;
    p.heel += 0.084 * boot + 0.036 * arc((t - check) / (0.192 - check));
    heel = 0.39 * drag;
    p.rightPitch -= 0.42 * boot;
    if (rush) {
      // Land on the point, then fold the back shin onto the road.
      // Release the knee before the correcting step takes the weight.
      const knee = pulse(t, check, 0.11, 0.162, 0.24);
      if (knee) {
        kneels.set(p, { weight: knee, both: false });
        action.pivot *= 1 - knee;
        heel += 0.56 * knee;
        action.pitch -= 0.16 * knee;
        action.headLag += 0.24 * knee;
      }
    }
  }
  if (!wave) {
    // Land the front boot beyond the breastplate before contact.
    // Maintain the split until the rear leg has taken the weight.
    const stride = pulse(t, -0.173, -0.034, 0.307, 0.4135);
    const step = arc((t + 0.173) / 0.139) ** 2;
    p.left += 0.185 * stride;
    p.leftZ -= 0.097 * stride;
    p.toe += 0.042 * step;
    p.leftPitch -= 0.26 * step;
    rollHeel(p, heel + 0.52 * pulse(belt, -0.067, -0.018, 0.035, 0.15));
  }
}
function monsterAttack(p: Stance, m: MonsterFrame) {
  const { e, fraction, incoming } = m;
  const left = e.tell - fraction,
    attack = e.move;
  const length = castFrames[attack];
  const progress = e.tell ? clamp(1 - left / e.windup) : 0;
  const backstep = waveStep(e, fraction);
  const heavy = e.kind === 6 && [0, 2, 5, 8].includes(m.bossId);
  const duelist = e.kind === 6 && m.bossId === 4;
  const afterHit = 1 - smooth((incoming - 0.078) / (heavy ? 0.23 : 0.176));
  const wind = e.tell ? smooth((e.windup - left) / 5) : 0;
  if (backstep < 1) {
    const recoil = sin(backstep * PI);
    blend(
      p,
      {
        lean: 0.48 - 0.84 * recoil,
        arm: 1.48 - 0.69 * recoil,
        elbow: 0.12 + 0.61 * recoil,
        off: -0.97 + recoil,
        left: 0.231,
        right: -0.208,
        crouch: 0.137 - 0.089 * recoil,
        heel: 0.157 * recoil,
        blade: -0.06 + 1.33 * recoil,
        wind: 1,
      },
      1 - smooth((backstep - 0.72) / 0.28),
    );
  } else if (length && e.tell) {
    const sky =
      attack === move.rain ||
      attack === move.blizzard ||
      attack === move.eclipse;
    const bow = e.kind === 7;
    const wave =
      attack === move.wave || attack === move.toll || attack === move.roots;
    const ticks = length - left;
    const drive = smooth((ticks + 4.7) / 3.9);
    const release = smooth((ticks + 3.1) / 3);
    const snap = smooth((ticks + 1.96) / 1.96);
    const follow = pulse(ticks, 0.55, 3.4, 4.6, 9);
    const cast = wind * (1 - smooth((ticks - 4) / (heavy ? 12 : 8)));
    if (e.kind === 6 && m.bossId === 6) {
      // Preload the throat, then open the jaw as the storm breaks.
      p.open = pulse(ticks, -13, -1, 4, 11);
      p.tilt = 0.23 * pulse(ticks, -14, -6, -4, 0) - 0.19 * follow;
    }
    const lift = sin(progress * PI);
    if (attack === move.mirror) {
      const feint = arc(progress * 1.6);
      p.lean += 0.53 * feint;
      p.twist -= 0.7 * feint;
    }
    if (bow) {
      blend(
        p,
        {
          lean: -0.03 + 0.06 * follow,
          twist: 0.48 - 0.32 * drive,
          arm: 1.41,
          elbow: 0.157,
          off: 0.085 - 0.75 * snap,
          bend: 2.39 - 1.45 * release,
          blade: 0,
          spread: 0.09,
          wind: 0.51,
        },
        cast,
      );
    } else {
      blend(
        p,
        {
          pelvis: -0.23 + 0.43 * drive - 0.09 * follow,
          shift: -0.061 + 0.138 * drive - 0.023 * follow,
          lean: wave ? -0.18 + drive * 0.64 : -0.14 + 0.41 * drive,
          arm: wave
            ? 2.47 - release * 1.61
            : (sky ? 2.54 : 1.89) - 0.57 * release,
          elbow: 0.79 - 0.58 * snap + 0.18 * follow,
          blade:
            (wave ? 2.14 - snap * 2.68 : 1.91 - snap * 1.92) - 0.25 * follow,
          off: wave ? 1.67 - release * 1.96 : sky ? 2.21 : 1.4 - 1.63 * release,
          bend: wave ? 0.93 : 0.62,
          spread: 0.18 + (wave ? 0 : 0.45 * lift),
          crouch:
            0.088 +
            0.049 * lift * (1 - drive) +
            (wave ? 0.068 : -0.042) * drive +
            0.059 * follow,
          twist:
            0.71 -
            1.27 * drive -
            0.29 * follow -
            (attack === move.mirror ? 0.56 * arc(progress * 1.6) : 0),
          look: sky ? 0.31 * lift : 0,
          wind: 0.76 + 0.16 * follow,
        },
        cast,
      );
    }
  } else if (!length && !(e.leader && e.slot)) {
    const slam = attack === move.slam || attack === move.wall;
    const rush =
      attack === move.rush || attack === move.blink || attack === move.feint;
    const leap = attack === move.howl || attack === move.pounce;
    // Advance each link on its own clock, all converging at tell == 0.
    const lead = duelist ? 0.81 : heavy ? 1.3 : 1.06;
    const link = (start: number, end: number) =>
      e.tell ? smooth((start - left / lead) / (start - end)) : afterHit;
    const drive = link(slam ? 6.2 : 5.4, 1.65);
    const twist = link(4.5, 0.93);
    const shoulder = link(3.8, 0.62);
    const extend = link(2.96, 0.34);
    const flick = link(2.28, 0);
    const follow = e.tell
      ? 0
      : pulse(incoming, 0.022, 0.104, 0.126, heavy ? 0.31 : 0.23);
    const land = e.tell
      ? 0
      : heavy
        ? pulse(incoming, 0, 0.063, 0.079, 0.289)
        : pulse(incoming, 0, 0.044, 0.061, 0.194);
    const falseStep = attack === move.feint ? arc((left - 19) / 14) : 0;
    const tension = wind;
    if (leap)
      blend(p, { lean: 0.49, crouch: 0.178, wind: 0.78, look: 0.146 }, tension);
    else if (attack === move.brace)
      blend(
        p,
        {
          lean: 0.49,
          crouch: 0.125,
          arm: 0.93,
          elbow: 1.07,
          off: 1.58,
          bend: 0.18,
          blade: 0.13,
        },
        tension,
      );
    else if (attack === move.wall && left > 14)
      blend(
        p,
        {
          lean: 0.17,
          crouch: 0.135,
          arm: 1.13,
          elbow: 0.73,
          off: 1.45,
          bend: 0.46,
          blade: 1.44,
        },
        tension,
      );
    else
      blend(
        p,
        {
          arm: duelist ? -0.45 : slam ? 2.23 : rush ? 0.23 : 1.98,
          elbow: 1.06,
          off: rush ? 1.43 : 1.28,
          bend: 1.26,
          blade: duelist ? -0.47 : slam ? 2.41 : rush ? 0.04 : 2.29,
          sweep: -0.54,
          twist: heavy ? -0.94 : -0.71,
          pelvis: heavy ? 0.34 : 0.24,
          lean: slam ? -0.17 : 0.43 - 0.58 * falseStep,
          crouch: (heavy ? 0.206 : 0.166) - 0.112 * falseStep,
          shift: -0.055,
          wind: 0.78,
        },
        tension,
      );
    if (falseStep > 0)
      blend(p, { arm: 2.15, elbow: 0.63, blade: 2.31 }, falseStep);
    blend(
      p,
      {
        shift: 0.085,
        lean: slam ? 0.68 : 0.57,
        crouch: 0.116,
        pelvis: -0.213,
        wind: 1,
      },
      drive,
    );
    const twin = e.kind === 6 && m.bossId === 7;
    // The curved twin blades and the floating keepers have different reach.
    const floating = e.kind === 6 && [1, 3, 8].includes(m.bossId);
    const contactTwist = twin
      ? 0.54
      : floating
        ? 0.24
        : duelist
          ? -0.05
          : slam
            ? -0.15
            : 0.04;
    blend(p, { twist: contactTwist, off: slam ? 1.27 : -0.93 }, twist);
    blend(p, { arm: slam ? 0.82 : 1.48, spread: 0.12 }, shoulder);
    blend(p, { elbow: slam ? 0.21 : 0.12, bend: 0.54 }, extend);
    blend(
      p,
      {
        blade: twin ? -0.84 : slam ? -0.31 : -0.089,
        sweep: duelist ? 0.28 : 0.04,
      },
      flick,
    );
    if (heavy && !e.tell)
      p.impact =
        pulse(incoming, 0.015, 0.081, 0.094, 0.201) -
        0.31 * pulse(incoming, 0.147, 0.22, 0.234, 0.31);
    p.crouch += (heavy ? 0.094 : 0.031) * land;
    p.lean += (heavy ? 0.139 : 0.081) * land;
    p.twist += 0.39 * follow;
    p.pelvis += 0.124 * follow;
    p.blade += (slam ? 0.23 : -0.34) * follow;
    p.sweep += (duelist ? 0.84 : 0.43) * follow;
    p.arm -= 0.19 * follow;
    p.counter = shoulder - 0.61 * follow;
  }
}
// The hook leads with its inside edge. Fold the free arm under the
// chin on the way in and fling it back as the sickle crosses the body.
function sickle(p: Stance, m: MonsterFrame) {
  const { e, fraction } = m;
  const t = e.tell ? (fraction - e.tell) / fps : m.incoming;
  const coil = pulse(t, -max(e.windup / fps, 0.32), -0.26, -0.145, -0.042);
  const launch = pulse(t, -0.125, -0.012, 0.04, 0.226);
  const hook = pulse(t, -3 / 60, 0, 2 / 60, 0.205);
  const carry = pulse(t, 2 / 60, 0.084, 0.093, 0.261);
  // Show a false rise, then disappear below the hook before springing.
  const feint = pulse(t, -0.43, -0.34, -0.31, -0.206);
  p.shift += -0.106 * coil + 0.142 * launch;
  p.crouch += 0.135 * coil - 0.058 * feint - 0.085 * launch + 0.094 * carry;
  p.lean += 0.32 * coil - 0.29 * feint + 0.28 * launch - 0.28 * carry;
  p.look += 0.15 * coil;
  p.pelvis += -0.32 * coil + 0.46 * launch - 0.32 * carry;
  p.twist += -1.09 * coil - 0.37 * launch + 0.66 * carry;
  p.arm += -1.84 * coil + 0.63 * launch - 0.72 * carry;
  p.elbow += 0.47 * coil - 0.54 * hook;
  p.blade += 1.73 * coil - 0.69 * hook - 0.64 * carry;
  p.sweep += -0.84 * coil + 0.84 * carry;
  // Hide the hook behind the cocked elbow, then snap the wrist
  // across the ankles while the free hand flies out for balance.
  p.bank += 0.43 * coil - 0.39 * hook + 0.18 * carry;
  p.off += 2.78 * coil - 0.62 * launch;
  p.bend += 0.94 * coil - 0.44 * launch;
  p.spread += 0.67 * launch;
  p.sweep -= 0.43 * hook;
  p.open = launch;
  p.left += 0.201 * launch;
  p.heel += 0.14 * launch;
  p.rightPitch -= 0.86 * launch;
  p.wind += 0.81 * launch;
  p.brake = carry;
}

// Keep the dive and pounce clocks independent of stage damping.
const dives = new WeakMap<Stance, number>();
const pounces = new WeakMap<
  Stance,
  { gather: number; land: number; pitch: number; leap: number; style: number }
>();
// Keep limb beats on the hit clock. Walking and flapping are evaluated
// after the stance, so apply the paw and wing accents in those solves.
const scrambles = new WeakMap<
  Stance,
  { hop: number; twist: number; step: number }
>();
const collapses = new WeakMap<Stance, { age: number; strength: number }>();
const staggerSteps = new WeakMap<Stance, number>();

// Private keeper clip in rig.rs, after the two distance-driven gaits.
// Layer it over the live attack so a seal can break mid-draw or mid-slam.
const brokenGuard = 11 as Clip;
export const recoilDuration = 0.432;
export const lordSettleDuration = 0.298;
const recoils = new WeakMap<
  Stance,
  {
    phase: number;
    weight: number;
    snap: number;
    arch: number;
    drag: number;
  }
>();
function breaksGuard(mark?: Mark) {
  return (
    mark &&
    (mark.kind === fx.tide ||
      mark.kind === fx.parry ||
      mark.kind === fx.riposte ||
      signatureImpact(mark))
  );
}

// Lean into the approaching cut, then yield onto the back boot. The
// odachi clip drives its own spine, but shares the stance's hip travel.
function braceLord(p: Stance, m: MonsterFrame) {
  const { approach, hit, wound } = m;
  const contact = hit && bladeStrike(hit.kind) && wound < 0.196;
  if (approach === undefined && !contact) return;
  const strength = m.reduced ? 0.52 : 1;
  const meet =
    strength *
    (approach !== undefined
      ? smooth((1 - approach) / 0.83)
      : 1 - smooth(wound / 0.067));
  const catchWeight = contact
    ? strength *
      (hit.kind === fx.cut && hit.damage >= 0 ? 0.36 : 1) *
      pulse(wound, 0, 0.056, 0.088, 0.196)
    : 0;
  const action = actions.get(p);
  const shift = 0.069 * meet - 0.127 * catchWeight;
  const sink = 0.105 * meet + 0.087 * catchWeight;
  const pitch = 0.46 * meet - 0.69 * catchWeight;
  const turn = 0.44 * meet - 0.51 * catchWeight;
  p.shift += shift;
  p.crouch += sink;
  p.lean += pitch;
  p.pelvis += turn;
  if (action) {
    action.pitch += pitch;
    action.pelvis += turn;
    action.twist -= 0.27 * meet;
    action.shift += shift;
    action.sink += sink;
  }
}

// Continue past the odachi clip or the guard recoil. Reverse the
// shoulder once, then pass a smaller return through the cape and mane.
function settleLord(p: Stance, t: number) {
  const shoulder =
    pulse(t, -0.105, -0.015, 0.012, 0.126) -
    0.42 * pulse(t, 0.063, 0.146, 0.162, 0.263);
  const cloth =
    pulse(t, -0.064, 0.032, 0.061, 0.171) -
    0.38 * pulse(t, 0.125, 0.192, 0.207, lordSettleDuration);
  p.bank += 0.15 * shoulder;
  p.twist -= 0.21 * shoulder;
  p.lean -= 0.084 * shoulder;
  p.arm += 0.095 * shoulder;
  p.brake += 0.54 * shoulder;
  p.whip += 0.47 * cloth;
  p.wind += 0.29 * cloth;
}

function lordCounter(p: Stance, t: number, strength: number) {
  // reactionTime holds the first 60 Hz drawing. Get the chest and
  // guard apart on that drawing, then rejoin the authored boot skid.
  const weight = strength * pulse(t, 0, 1 / 60, 0.363, recoilDuration);
  if (!weight) return;
  const shock = pulse(t, 0, 1 / 60, 0.022, 0.102);
  // The mask leads the breastplate. Arrest the blade at the bottom
  // of its return while the shoulders start to right themselves.
  const snap = pulse(t, 0, 1 / 60, 0.036, 0.113);
  const arch = pulse(t, 0.028, 0.094, 0.119, 0.19);
  const dragBlade = pulse(t, 0.157, 0.246, 0.328, 0.411);
  recoils.set(p, {
    phase: (t + 0.014 * shock) / recoilDuration,
    weight,
    snap,
    arch,
    drag: dragBlade,
  });
  const contact = groundStrike.get(p);
  // Free the point before the breastplate takes the full impulse.
  if (contact) contact.plant *= (1 - weight) ** 3;
  const kneel = kneels.get(p);
  if (kneel) kneel.weight *= 1 - weight;
  // The back heel digs in. Keep the front sole flat for the skid,
  // then pick it up to make the correcting step under the guard.
  const skid = pulse(t, 0.036, 0.147, 0.23, 0.335);
  const step = arc((t - 0.23) / 0.105) ** 2;
  const drag = pulse(t, 0.017, 0.112, 0.166, 0.245);
  const lash = pulse(t, 0.073, 0.147, 0.172, 0.253);
  const haul = pulse(t, 0.316, 0.377, 0.386, recoilDuration);
  const settle = pulse(t, 0.288, 0.327, 0.341, 0.398);
  blend(
    p,
    {
      right: -0.233 - 0.048 * drag,
      rightZ: 0.049 + 0.024 * drag,
      left: 0.252 - 0.301 * skid,
      leftZ: -0.052 + 0.055 * skid,
      heel: 0,
      toe: 0.119 * step,
      rightPitch: 0,
      leftPitch: 0.31 * step,
      impact: 0.92 * settle,
      brake: 0.81 * shock + 1.34 * arch - 0.94 * haul + 1.12 * settle,
      counter: pulse(t, 0.053, 0.11, 0.14, 0.237),
      wind: 0.14 + 0.72 * arch + 0.84 * haul,
      whip: -1.71 * lash + 1.18 * pulse(t, 0.213, 0.292, 0.318, 0.416),
    },
    weight,
  );
  rollHeel(p, 0.32 * weight * drag);
}

// Work in the defender's frame (+X faces the hero). The weapon reaches
// the ribs first, then the head trails and the feet catch the weight.
// Use the same first beats for a killing blow and a surviving target.
function directionalHit(hit: number) {
  return (
    hit === fx.cut ||
    hit === fx.finish ||
    hit === fx.tide ||
    hit === fx.bolt ||
    hit === fx.dash ||
    hit === fx.riposte
  );
}

function roadImpact(
  p: Stance,
  kind: number,
  hit: number,
  rising: boolean,
  t: number,
  strength: number,
  critical = false,
) {
  const oni = kind === 6;
  const force = strength * (oni ? 0.61 : kind === 4 ? 0.75 : 1);
  const beat = (a: number, b: number, c: number, d: number) =>
    force * pulse(t, a, b, c, d);
  const ribs = beat(-0.011, 0.025, 0.044, 0.132);
  const head = beat(0, 0.046, 0.058, 0.153);
  const catchStep = beat(0.082, 0.163, 0.181, 0.284);
  // Bolt arrests the stride. Two diminishing contractions at the
  // shoulders precede a late buckle, with the belt still over the feet.
  if (hit === fx.bolt) {
    const lock = beat(0, 0.024, 0.129, 0.224);
    const jerk =
      beat(0, 0.024, 0.039, 0.077) -
      0.79 * beat(0.056, 0.089, 0.101, 0.135) +
      0.46 * beat(0.117, 0.146, 0.157, 0.203);
    const buckle = beat(0.151, 0.213, 0.224, 0.289);
    blend(p, { lean: -0.09, crouch: 0.035, roll: 0, heel: 0, toe: 0 }, lock);
    p.twist += 0.87 * jerk;
    p.bank -= 0.49 * jerk;
    p.lean += 0.39 * buckle - 0.21 * jerk;
    p.look += 0.36 * jerk - 0.23 * buckle;
    p.crouch += 0.14 * buckle;
    p.arm += 0.55 * jerk;
    p.off += 1.06 * lock - 0.56 * jerk;
    p.bend -= 0.81 * lock;
    p.spread += 0.78 * lock;
    p.brake += jerk;
    if (oni) {
      // Draw the forward boot in to leave room for the heavy belt
      // to rise. A full split would cap the lift in the leg solve.
      p.left -= 0.17 * lock;
      p.toe += 0.056 * beat(0, 0.021, 0.028, 0.061);
    }
    if (kind === 1 || kind === 4) staggerSteps.set(p, lock);
    return;
  }
  // Carry the impact direction into the extremities after the ribs
  // have stopped. The wolf's shoulder rotation is solved in wolfGait.
  const up = hit === fx.tide || hit === fx.riposte || rising;
  const direction = hit === fx.finish ? -1 : up ? 1 : 0;
  const follow = beat(0.014, 0.059, 0.081, 0.203);
  if (kind === 1) {
    p.off += (direction || -0.65) * 1.13 * follow;
    p.blade += 0.81 * direction * follow;
    p.rightPitch -= 0.48 * follow;
  } else if (kind === 2) {
    p.look += 0.39 * direction * follow;
    p.shift -= 0.09 * ribs;
    p.bank += 0.37 * (direction || -1) * follow;
  } else if (kind === 3) {
    p.yaw += 0.51 * (direction || 1) * ribs;
    p.roll += 0.37 * direction * follow;
  } else if (kind === 4) {
    p.pelvis -= 0.35 * ribs;
    p.arm -= 0.68 * direction * follow;
    p.sweep += 0.61 * follow;
    p.crouch += 0.074 * catchStep;
  }
  if (hit === fx.finish) {
    const crush = beat(0, 0.068, 0.094, 0.197);
    p.lean += 0.81 * crush - 0.32 * catchStep;
    p.roll -= 0.21 * ribs;
    p.look -= 0.43 * head;
    p.bank -= 0.38 * crush;
    p.crouch += 0.19 * crush;
    p.blade -= 0.83 * crush;
    if (kind === 3) p.lift -= 0.27 * crush;
  } else if (up) {
    const wave = hit === fx.tide;
    const launch = wave
      ? beat(0, 0.089, 0.098, 0.204)
      : beat(0, 0.084, 0.097, 0.184);
    p.roll += (wave ? 0.51 : 0.27) * launch;
    p.lean += -0.54 * ribs + 0.38 * catchStep;
    p.look += 0.49 * head - 0.21 * catchStep;
    p.twist += 0.45 * ribs;
    p.crouch += 0.117 * catchStep - 0.066 * launch;
    p.lift += (wave ? 0.49 : 0.117) * launch;
    if (oni) airRecoil(p, launch, smooth((t - 0.03) / 0.11));
    if (wave) {
      p.knockback = 0.31 * beat(0, 0.135, 0.17, 0.289);
      p.toe += 0.119 * launch;
      p.rightPitch -= 0.62 * launch;
      p.off += 0.83 * launch;
      p.brake += launch - catchStep;
    }
  } else {
    p.twist -= 0.78 * ribs - 0.29 * catchStep;
    p.headTurn -= 0.52 * head - 0.16 * catchStep;
    p.bank += 0.34 * ribs;
    p.shift -= 0.059 * ribs;
    p.roll += 0.13 * ribs;
  }
  // Snap along the crossing, then let the head and weapon overshoot
  // the stopped breastplate. Keep the vertical component of crits.
  if (hit === fx.dash || critical) {
    const snap = beat(0, 0.021, 0.044, 0.119);
    const side = up ? 1 : -1;
    p.lean -= (hit === fx.dash ? 0.67 : 0.32) * snap - 0.24 * catchStep;
    p.twist += side * (0.54 * snap - 0.42 * catchStep);
    p.headTurn += side * 0.37 * head;
    p.shift -= 0.054 * snap;
    p.off -= 0.75 * follow;
    p.brake += snap - 0.46 * catchStep;
    if (kind === 1 || kind === 4) {
      p.arm += 0.85 * snap;
      p.elbow += 0.34 * follow;
    }
  }
}

// Local +X faces the player. Let the rear foot clear the ground before
// taking the weight, then recover it under the belt as the ribs unfold.
function staggerWeight(p: Stance, kind: number, t: number, strength: number) {
  const fold = strength * pulse(t, 0.027, 0.092, 0.12, 0.244);
  const step = strength * pulse(t, 0.038, 0.129, 0.201, 0.289);
  const heel =
    strength *
    (arc((t - 0.038) / 0.091) ** 2 + 0.6 * arc((t - 0.201) / 0.088) ** 2);
  p.lean += 0.56 * fold;
  p.look -= 0.26 * fold;
  p.crouch += 0.081 * fold;
  p.shift -= 0.094 * step;
  p.right -= 0.16 * step;
  p.heel += 0.088 * heel;
  p.rightPitch -= 0.46 * heel;
  p.brake += fold - 0.53 * step;
  if (kind === 1 || kind === 4)
    staggerSteps.set(p, max(staggerSteps.get(p) ?? 0, step, heel));
}

function stagger(p: Stance, m: MonsterFrame, strength: number) {
  const { wound: t, e } = m;
  const beat = (start: number, peak: number, hold: number, end: number) =>
    strength * pulse(t, start, peak, hold, end);
  switch (e.kind) {
    case 1: {
      const snap = beat(-0.012, 0.019, 0.043, 0.116);
      const flail = beat(0, 0.054, 0.076, 0.169);
      const catchStep = beat(0.07, 0.14, 0.164, 0.283);
      staggerSteps.set(p, beat(-0.002, 0.038, 0.141, 0.282));
      p.lean += -1.39 * snap + 0.46 * catchStep;
      p.twist += -0.97 * snap + 0.51 * catchStep;
      p.bank += 0.62 * flail - 0.29 * catchStep;
      p.look += 0.41 * flail;
      p.arm += 1.29 * flail - 0.68 * catchStep;
      p.off += 2.62 * snap + 1.12 * flail;
      p.spread += 0.87 * flail;
      p.blade += 1.37 * flail;
      p.shift -= 0.082 * snap;
      p.toe += 0.135 * flail;
      p.leftPitch -= 0.71 * flail;
      p.heel += 0.058 * catchStep;
      p.crouch += 0.088 * catchStep;
      return true;
    }
    case 2: {
      const hop = beat(-0.005, 0.054, 0.068, 0.143);
      const twist =
        beat(-0.014, 0.027, 0.054, 0.13) -
        0.46 * beat(0.082, 0.149, 0.171, 0.267);
      const step = beat(0.078, 0.132, 0.172, 0.287);
      p.look += 0.36 * twist;
      p.twist += 0.86 * twist;
      p.crouch += 0.12 * step;
      scrambles.set(p, { hop, twist, step });
      return true;
    }
    case 3: {
      const fold = beat(-0.012, 0.024, 0.068, 0.112);
      const dip = beat(0.013, 0.106, 0.123, 0.269);
      p.lift -= 0.31 * dip;
      p.roll -= 0.67 * fold - 0.22 * dip;
      p.bank += 0.48 * fold;
      p.look += 0.34 * fold;
      collapses.set(p, { age: t, strength });
      return true;
    }
    case 4: {
      const body = beat(-0.003, 0.084, 0.112, 0.236);
      const drag = beat(0.045, 0.138, 0.169, 0.29);
      staggerSteps.set(p, body);
      p.lean += -0.69 * body + 0.43 * drag;
      p.twist += -0.93 * body + 0.34 * drag;
      p.bank += 0.32 * body;
      p.shift -= 0.082 * body;
      p.crouch += 0.104 * drag;
      p.arm -= 0.85 * drag;
      p.sweep += 0.53 * body;
      p.blade -= 1.19 * drag;
      p.off += 0.72 * body;
      return true;
    }
    case 6: {
      // The shoulder reacts on the first held drawing. A rising cut
      // opens the guard upwards, a cleave drives the ribs into the hip.
      // Leave the boulder catch and committed odachi arcs on their clips.
      const slash = m.hit?.kind === fx.cut || m.hit?.kind === fx.finish;
      const checkEdge =
        slash && !e.tell && m.incoming >= 0.52
          ? beat(-0.012, 1 / 60, 0.054, 0.156)
          : 0;
      const direction = m.risingCut ? -1 : 1;
      // Cancel the generic stage recoil at the boots while the keeper
      // is braced. Give ground with a step only after the initial catch.
      if (
        (m.bossId === 0 || m.bossId === 2) &&
        !e.tell &&
        !e.retreat &&
        m.incoming >= 0.52
      ) {
        const recoil = ease(t / 0.059) * (1 - ease((t - 0.063) / 0.21));
        // A held target stays at its pre-hit mark until the blade
        // arrives. Cancel only the recoil actually shown on the road.
        const held = m.bossId === 2 && m.hit?.held && m.hit.before;
        const travel = held
          ? min(0.078 * recoil, max(0, m.p.x - held.x))
          : m.hit && !m.hit.damage
            ? 0
            : 0.078 * recoil;
        groundTravel.set(p, -travel / m.p.size);
      }
      if (m.bossId === 0) {
        const shoulder = beat(-0.012, 0.046, 0.073, 0.197);
        const sink = beat(0.022, 0.109, 0.141, 0.289);
        p.bank -= 0.43 * shoulder;
        p.twist += 0.62 * shoulder - 0.26 * sink;
        p.lean -= 0.65 * shoulder - 0.19 * sink;
        p.shift -= 0.099 * shoulder;
        p.crouch += 0.096 * sink;
        p.arm += 0.31 * sink;
        p.brake += shoulder - 0.54 * sink;
        p.lean -= 0.18 * checkEdge;
        p.bank += direction * 0.21 * checkEdge;
        p.crouch += direction * 0.042 * checkEdge;
        p.off += 0.48 * checkEdge;
        p.spread += 0.23 * checkEdge;
        return true;
      }
      if (m.bossId === 2) {
        if (breaksGuard(m.hit)) {
          lordCounter(p, t, m.reduced ? 0.52 : 1);
          return true;
        }
        // Turn the near pauldron in first. Catch on the rear boot,
        // brake the lead sole a beat later and press back behind the steel.
        const check = beat(-0.014, 0.021, 0.049, 0.144);
        const brace = beat(-0.008, 0.032, 0.116, 0.208);
        const skid = beat(0.014, 0.086, 0.13, 0.247);
        const reset = beat(0.118, 0.177, 0.194, 0.278);
        const lateral = m.hit?.kind === fx.dash;
        const turn = lateral ? -1 : direction;
        p.twist += turn * (0.86 * check - 0.19 * reset);
        p.headTurn -= turn * 0.38 * skid;
        p.lean -= (lateral ? 0.82 : m.risingCut ? 0.48 : 0) * check;
        p.lean += m.hit?.kind === fx.finish ? 0.65 * skid : 0;
        p.pelvis -= 0.34 * brace;
        p.bank += 0.36 * check - 0.19 * reset;
        p.lean += 0.29 * check - 0.17 * skid + 0.14 * reset - 0.47 * checkEdge;
        p.bank += direction * 0.23 * checkEdge;
        p.crouch += (direction * 0.048 - 0.034) * checkEdge;
        p.shift += -0.103 * brace + 0.057 * reset;
        p.crouch += 0.075 * check + 0.117 * skid + 0.039 * reset;
        if (!slash && m.hit?.kind !== fx.dash) {
          p.right -= 0.057 * brace;
          p.left -= 0.041 * skid;
        }
        p.toe += 0.026 * reset;
        p.blade += 1.54 * brace + 0.27 * reset;
        p.sweep -= 0.33 * brace;
        p.arm += 0.42 * brace;
        p.arm += 0.75 * checkEdge;
        p.blade += 1.08 * checkEdge;
        p.elbow -= 0.25 * brace;
        p.brake += check - 0.64 * reset;
        p.whip += turn * (0.85 * skid - 0.47 * reset);
        return true;
      }
    }
  }
  return false;
}

export function monsterStance(m: MonsterFrame) {
  const { e, time, prev, wound, fraction } = m;
  const lord = e.kind === 6 && m.bossId === 2;
  const oni = e.kind === 6 && m.bossId === 0;
  const p = ready();
  // Use phase in cycles so instance separation is independent of gait rate.
  const offset = frac(e.id * 0.38196601125);
  const phase = time + (offset * tau) / 5;
  const swing = sin(phase * 5);
  const walkSpeed = e.kind === 6 ? 1.37 : 1.62;
  const age = lordCutAge(m);
  const executing = age !== undefined;
  // The road can already be retreating on a checked strike. A walk
  // cycle here would move the ankles underneath the planted weapon.
  const walking =
    !e.tell &&
    !e.retreat &&
    !e.open &&
    !e.stun &&
    !executing &&
    !((oni || lord) && e.move === move.slam && m.incoming < 0.45) &&
    (!prev || prev.x > e.x);
  p.yaw = -0.51;
  p.twist += 0.043 * swing;
  p.lean += 0.021 * sin(phase * 5 - 0.76);
  p.crouch += 0.018 * swing;
  p.arm = e.kind === 6 ? 0.15 : 0.53;
  p.elbow = 0.73 + 0.08 * swing;
  p.blade = 0.74 + 0.11 * swing;
  if (e.kind === 2) {
    // A single distance clock drives all four paws once the stage has
    // both the wolf's position and this frame's road displacement.
    p.yaw = -0.37;
    p.twist = p.pelvis = 0;
    p.lean = 0;
    const t = e.tell ? (fraction - e.tell) / fps : m.incoming;
    // Alternate low stalkers and high vaulters. The slot survives the
    // formation breaking, so a wolf keeps its landing rhythm.
    const howl = e.move === move.howl;
    const style = howl ? [-0.48, 1, -1, 0.45][e.slot] : sin(e.id * 2.4);
    const spring = (howl ? 15 : 10) / fps;
    const load = t + spring + 0.079 * style;
    const gather =
      (0.87 - 0.24 * style) * pulse(load, -0.32, -0.083, -0.014, 0.143);
    const land =
      (0.92 + 0.21 * style) *
      pulse(
        t,
        0,
        0.095 + 0.039 * style,
        0.135 + 0.039 * style,
        0.31 + 0.084 * style,
      );
    const flight = clamp((t + spring) / spring);
    const leap = arc(flight) ** 2;
    const pitch =
      (0.22 + 0.116 * style) *
        sin(tau * flight) *
        (1 - smooth((flight - 0.26) / 0.32)) -
      0.11 * pulse(t, -0.078, 0, 0.021, 0.126);
    pounces.set(p, { gather, land, pitch, leap, style });
    p.look = (0.28 + 0.21 * style) * gather - 0.21 * land;
    p.open = pulse(t, -spring, -0.09, -0.036, 0.028);
    p.headTurn = -0.24 * gather + 0.21 * land;
  } else if (walking && oni) {
    oniStep(p, -m.p.x / m.p.size);
  } else if (walking && !lord && e.kind > 4) {
    walk(p, time * walkSpeed + offset, 0.92, 0.82);
    const step = (time * walkSpeed + offset) * tau;
    p.blade = 1.08 + sin(step) * 0.46;
  }
  if (
    e.kind === 5 ||
    e.kind === 9 ||
    (e.kind === 6 && [1, 3, 6, 8].includes(m.bossId))
  ) {
    blend(p, {
      yaw: -0.65,
      arm: 0.29 + 0.16 * swing,
      off: 0.57,
      bend: 0.83,
      elbow: 0.72,
      spread: 0.86,
      lean: 0.08,
      blade: 0.35,
      twist: 0.31,
      right: -0.19,
      left: -0.026,
      toe: 0.125 + 0.04 * swing,
      rightPitch: -0.63,
      leftPitch: -0.91,
    });
  }
  if (e.kind === 5 || e.kind === 9) {
    // Narrow the hanging legs inside the pleated robe.
    blend(p, {
      right: -0.094,
      left: -0.083,
      heel: 0.036,
      toe: 0.051,
      crouch: 0.018,
    });
  }
  if (e.kind === 3) {
    blend(p, {
      right: -0.17,
      left: -0.14,
      heel: 0.058,
      toe: 0.081,
      crouch: 0.093,
      lean: 0.4,
    });
  }
  if (e.kind === 7)
    blend(p, {
      blade: 0.08,
      arm: 1.22,
      elbow: 0.47,
      sweep: 0.18,
      off: -0.3,
      bend: 2.19,
      twist: 0.48,
      spread: 0.08,
      lean: 0.13,
      crouch: 0.079,
      shift: -0.024,
    });
  if (e.kind === 8)
    blend(p, {
      off: 1.16,
      bend: 0.68,
      spread: 0.18,
      arm: -0.86,
      elbow: 1.05,
      blade: 1.99,
      sweep: -0.18,
      twist: -0.13,
      pelvis: 0.14,
      crouch: 0.101,
      lean: 0.23,
      right: -0.228,
      left: 0.218,
    });
  if (e.kind === 4)
    blend(p, {
      lean: 0.42,
      bank: 0.105,
      look: 0.12,
      shift: 0.034,
      arm: 0.44,
      elbow: 1.25,
      blade: 0.59 + 0.064 * swing,
      off: 0.13,
      bend: 0.84,
      spread: 0.39,
      right: -0.25,
      left: 0.257,
      crouch: 0.127 + 0.012 * swing,
    });
  if (e.kind === 5)
    blend(p, {
      lean: -0.085,
      blade: 1.12,
      sweep: 0.36,
      arm: 0.84,
      elbow: 0.89,
    });
  if (e.kind === 1)
    blend(p, {
      lean: 0.76,
      crouch: 0.17 + 0.014 * swing,
      bank: 0.045,
      twist: 0.42,
      look: 0.18,
      right: -0.236,
      left: 0.19,
      arm: 0.84,
      elbow: 0.65,
      blade: 0.04,
      sweep: 0.12,
      off: -1.67,
      bend: 0.71,
    });
  if (lord) {
    const load = lordStance(m.reduced ? 0 : time);
    if (walking) {
      const cycle = (1.28 - m.p.x) / (m.p.size * lordStride);
      const weight = sin(tau * cycle);
      const plant = cos(tau * (cycle - 0.069)) ** 6;
      lordStep(load, cycle);
      load.shift += 0.043 * weight;
      load.crouch += 0.052 * plant;
      load.lean += 0.147 + 0.114 * plant;
      load.pelvis -= 0.143 * weight;
      load.twist += 0.24 * sin(tau * (cycle - 0.074));
      load.bank -= 0.085 * weight;
      load.blade -= 0.057 * plant;
    }
    blend(p, load);
  }
  if (oni) {
    // The simulation selects the move at x=478. Gather on the last
    // approach step, before the tell clock and warning ring start.
    const distance = mix(prev?.x ?? e.x, e.x, fraction) - 478;
    // Two quick shoulder checks, then let the iron pull the wrist back.
    const beat = frac(phase * 0.79);
    const bounce = (f: number) =>
      pulse(f, 0, 0.095, 0.12, 0.31) + 0.58 * pulse(f, 0.31, 0.39, 0.41, 0.61);
    const shrug = m.reduced ? 0 : bounce(beat);
    const drag = m.reduced ? 0 : bounce(frac(beat - 0.074));
    blend(
      p,
      {
        ...oniBrace,
        arm: -1.28 + 0.095 * shrug - 0.051 * drag,
        blade: 2.62 + 0.12 * drag - 0.046 * shrug,
        crouch: 0.158 - 0.026 * shrug + 0.013 * drag,
        bank: -0.098 * shrug + 0.06 * drag,
        shift: -0.052 + 0.035 * shrug - 0.018 * drag,
        lean: 0.43 + 0.087 * drag,
        look: 0.018 - 0.042 * shrug,
      },
      walking ? smooth(1 - distance / 76) : 1,
    );
  }
  if (e.kind === 6 && !walking) {
    if (m.bossId === 4)
      blend(p, {
        lean: 0.32,
        crouch: 0.124,
        arm: -0.25,
        blade: -0.14,
        off: 0.09,
        bend: 1.03,
        look: 0.105,
        twist: -0.21,
        pelvis: 0.12,
      });
    if (m.bossId === 5)
      blend(p, {
        arm: 0.56 + 0.036 * swing,
        elbow: 1.03,
        blade: -0.29 + 0.035 * swing,
        lean: 0.12,
        twist: 0.16,
        off: -0.19,
      });
    if (m.bossId === 7)
      blend(p, {
        off: -0.94,
        bend: 0.48,
        arm: 0.55,
        elbow: 0.72,
        blade: 0.35,
        spread: 0.39,
        twist: 0.04,
        look: 0.056,
      });
    if (m.bossId === 1 || m.bossId === 3)
      blend(p, {
        off: 1.32,
        bend: 0.59,
        spread: 0.41,
        arm: 0.21,
        elbow: 0.79,
        twist: -0.12,
        pelvis: 0.13,
        look: 0.039,
        blade: m.bossId === 1 ? 0.18 : 0.37,
      });
    if (m.bossId === 6)
      blend(p, { lean: 0.21, look: 0.088 * swing, twist: 0.13 * swing });
    if (m.bossId === 8)
      blend(p, {
        arm: 0.039,
        elbow: 1.14,
        blade: 0.14,
        spread: 0.51,
        lean: 0.16,
      });
  }
  const slam = (e.kind === 6 || e.kind === 4) && e.move === move.slam;
  if (executing) {
    execution(p, m, age);
  } else if (e.kind === 1 && e.move === move.slash && !(e.leader && e.slot)) {
    sickle(p, m);
  } else if (!slam && e.kind !== 2 && e.kind !== 3) {
    monsterAttack(p, m);
    const ticks = e.tell - fraction;
    const attack = e.move;
    const release = castFrames[attack];
    if (e.tell && release) {
      const phase =
        ticks > release
          ? 0.49 * clamp((e.windup - ticks) / max(1, e.windup - release))
          : 0.49 + 0.51 * (1 - ticks / release);
      const cast = m.slamChain
        ? smooth(((e.windup - ticks) / fps - 0.181) / 0.094)
        : 1;
      play(p, motion.spell, phase, (e.kind === 7 ? 0.12 : 0.56) * cast);
    } else if (e.tell && attack === move.brace) {
      play(p, motion.guard, 0.26, smooth((e.windup - ticks) / 6));
    } else if (
      !release &&
      !(e.leader && e.slot) &&
      (e.tell || m.incoming < 0.31)
    ) {
      const rush = attack === move.blink || attack === move.rush;
      const combo = m.combo ?? 1;
      const clip = rush ? motion.dash : cutClip(combo);
      const contact = rush ? 0.29 : 0.42;
      const loaded = rush ? 0.14 : combo === 3 ? 0.15 : 0.21;
      const lead = rush ? 0.17 : 0.3;
      const phase = e.tell
        ? ticks > 6
          ? loaded * smooth((e.windup - ticks) / max(1, e.windup - 6))
          : ticks > 1.5
            ? mix(loaded, lead, smooth(1 - (ticks - 1.5) / 4.5))
            : mix(lead, contact, releaseCurve(1 - ticks / 1.5))
        : mix(contact, 1, smooth((m.incoming - 2 / 60) / (0.31 - 2 / 60)));
      const a = play(
        p,
        clip,
        phase,
        smooth(phase / (oni && rush ? 0.075 : 0.14)) *
          (1 - smooth((phase - 0.68) / 0.32)),
      );
      if (oni) {
        // Let the club span the gap. Open the weapon arm outside the
        // horns and arrest the chest before it crowds the defender.
        const wind = pulse(phase, 0, loaded, lead, contact);
        const strike = pulse(phase, lead, contact, contact + 0.09, 0.71);
        const pull = pulse(phase, contact + 0.08, 0.64, 0.71, 0.94);
        a.shift -= 0.046 * wind + 0.096 * strike + 0.074 * pull;
        a.sink += 0.057 * wind + 0.064 * strike;
        a.pitch -= 0.18 * wind + 0.16 * strike + 0.29 * pull;
        a.edgeYaw += 0.39 * wind - 0.24 * pull;
        a.bank += 0.24 * strike - 0.21 * pull;
        p.brake += a.weight * (strike - 0.63 * pull);
      }
    }
  }
  if (e.kind === 3 || e.kind === 9) {
    const beat =
      e.kind === 3
        ? batBeat(time, m.reduced ? 0 : e.id)
        : tau * offset + time * 18;
    const heading = (e.kind === 3 ? -1.045 : -0.91) + 0.1 * sin(phase * 2);
    p.yaw = heading;
    if (!m.reduced && (e.kind === 3 || !e.tell)) {
      if (e.kind === 3) {
        // Positive flap drives the wings down. The breast rises through
        // mid-stroke and coasts past the wrists before the slower return.
        const turn = sin(3.7 * time + tau * offset);
        const bank = turn * (0.27 + 0.13 * turn);
        p.lift = 0.174 * sin(beat - 0.54) - 0.036 * turn;
        p.roll = 0.13 * cos(beat) + 0.19 * bank;
        p.bank = bank;
        p.yaw += 0.37 * bank;
        p.lean += 0.26 * cos(beat - 0.34);
        p.look += 0.12 * cos(beat - 0.34);
      } else {
        p.roll = 0.079 * cos(beat);
        p.lift = 0.033 * sin(beat - 0.6);
      }
    }
    p.twist = 0;
    if (e.kind === 3) {
      const t = e.tell ? (fraction - e.tell) / fps : m.incoming;
      if (t > -0.39 && t < 0.27) {
        dives.set(p, t);
        const dive = pulse(t, -0.26, -0.07, 0, 0.144);
        // The wing stroke drives the dive. Keep the muzzle on target.
        const flare = pulse(t, -0.39, -0.307, -0.261, -0.132);
        const recover = pulse(t, 0, 0.115, 0.15, 0.27);
        const bank =
          pulse(t, -0.376, -0.222, -0.164, -0.034) -
          0.81 * pulse(t, -0.08, 0.068, 0.091, 0.26);
        // Transfer suspension and roll on the same envelope as the wings.
        blend(
          p,
          {
            lean: 0.26 - 0.45 * flare + 0.81 * dive - 0.43 * recover,
            look: 0.24 * dive - 0.21 * flare,
            open: dive,
            bank: -0.26 * dive + 0.54 * bank,
            yaw: heading + 0.33 * bank,
            roll: -0.28 * dive + 0.23 * bank,
            lift: 0.071 * bank + 0.126 * flare,
            pelvis: 0,
          },
          diveWeight(t),
        );
      }
    }
  }
  if (e.retreat && !executing) {
    const lift = arc((e.retreat - fraction) / (e.kind === 6 ? 14 : 11));
    blend(
      p,
      {
        lean: -0.33,
        twist: -0.42,
        arm: 0.63,
        elbow: 0.86,
        blade: 0.61,
        left: 0.071,
        right: -0.17,
        heel: 0.073,
        toe: 0.17,
        off: -0.58,
        wind: -0.35,
      },
      lift,
    );
  }
  // Carry the exposed posture through the start of the Lord's retreat.
  // The open timer clears in one tick, before the shoulders have risen.
  const rising =
    lord && e.retreat && !m.reduced
      ? 1 - smooth((14 - e.retreat + fraction) / 4)
      : 0;
  if (e.open || e.stun || rising) {
    const club = oni ? smooth((m.incoming - 0.45) / 0.105) : 0;
    const fold =
      rising ||
      (executing && !e.stun
        ? smooth((m.incoming - 0.32) / 0.2)
        : smooth((m.incoming - 0.053) / 0.154));
    blend(
      p,
      {
        lean: 0.47,
        crouch: 0.178,
        look: -0.23,
        arm: mix(0.12, -1.06, club),
        elbow: 0.32,
        // The open Oni lets the club hang behind the hip. Folding the
        // katana guard here would swing the head through the road.
        blade: mix(-0.34, 2.55, club),
        off: 0.42,
        bend: 0.29,
        spread: 0.38,
      },
      fold,
    );
  }
  if (slam) groundSlam(p, m);
  // A chained spell can replace the melee move on its contact tick.
  // Keep the last downward strike until the visible backstep begins.
  if (
    e.kind === 6 &&
    e.move === move.wave &&
    (m.slamChain || (waveStep(e, fraction) === 0 && prev?.move === move.slam))
  ) {
    const incoming = (e.windup - e.tell + fraction) / fps;
    groundSlam(p, { ...m, e: { ...e, tell: 0 }, incoming });
  }
  const counter = lord && breaksGuard(m.hit);
  if (lord && !m.locked) braceLord(p, m);
  if (wound < (counter ? recoilDuration : 0.29)) {
    // Signed damage is the simulation's critical flag. A light hit snaps
    // the shoulders, a heavy hit buckles the knees, a crit rebounds across
    // the body. Protect committed swings from interruptions.
    const critical = (m.hit?.damage ?? 0) < 0;
    const cause = m.hit?.kind === fx.rout ? m.hit.cause : m.hit?.kind;
    const launch = cause === fx.tide || (m.hit && signatureImpact(m.hit));
    const heavy =
      critical ||
      launch ||
      cause === fx.finish ||
      cause === fx.dash ||
      cause === fx.riposte ||
      cause === fx.parry ||
      cause === fx.reflect ||
      cause === fx.bolt;
    const weight = e.stun
      ? 1
      : e.kind === 6
        ? e.tell || m.incoming < 0.18
          ? 0.09
          : 0.52
        : 0.87;
    const strength =
      (critical ? 1 : heavy ? 0.88 : 0.46) * (m.reduced ? 0.52 : 1);
    const committed = !counter && !e.stun && (e.tell || m.incoming < 0.18);
    const scale = committed ? (e.kind === 6 ? 0.19 : 0.57) : 1;
    const action = actions.get(p);
    if (action && !counter && !e.stun && (oni || lord || e.kind === 4)) {
      // During a committed attack the retargeted clip owns the ribs.
      // Absorb the shock there without releasing the planted weapon.
      const check =
        strength *
        scale *
        pulse(wound, -0.012, lord ? 0.022 : 0.058, 0.071, lord ? 0.122 : 0.203);
      action.bank -= (lord ? 0.28 : 0.44) * check;
      action.twist += (lord ? -0.36 : 0.42) * check;
    }
    const directional =
      !launch &&
      (e.kind !== 6 || oni) &&
      cause !== undefined &&
      (directionalHit(cause) || critical);
    // Keep each species' flinch (wings, paws, free arm) underneath the
    // hit direction. A full backward flinch would cancel a downward cut.
    const flinch =
      launch || !heavy
        ? 0.24
        : directional
          ? cause === fx.bolt
            ? 0
            : 0.46
          : 1;
    if (!stagger(p, m, strength * scale * flinch)) {
      const f =
        weight *
        flinch *
        (critical
          ? pulse(wound, -0.009, 0.032, 0.07, 0.224)
          : heavy
            ? pulse(wound, -0.012, 0.051, 0.091, 0.285)
            : 0.52 * pulse(wound, -0.01, 0.029, 0.043, 0.151));
      const buckle = weight * pulse(wound, 0.018, 0.093, 0.114, 0.281);
      p.crouch += (critical ? 0.099 : heavy ? 0.072 : 0.018) * buckle;
      p.shift -= (heavy ? 0.061 : 0.023) * f;
      blend(
        p,
        {
          lean: critical ? -0.72 : -0.48,
          twist: critical ? -0.84 : -0.31,
          look: critical ? 0.35 : 0.101,
          arm: -0.47,
          elbow: 0.57,
          wind: -0.1,
          blade: 0.21,
        },
        f,
      );
      if (critical) {
        p.twist += 0.37 * weight * pulse(wound, 0.117, 0.196, 0.207, 0.289);
        p.off -= 0.82 * f;
        p.wind -= 0.57 * f;
      }
    }
    if (launch) {
      // Lift the whole pose, including the paws and both soles. The Lord
      // keeps his two-handed guard recoil, with a shorter flight in armour.
      const force =
        (m.reduced ? 0.32 : 1) *
        scale *
        (lord ? 0.45 : oni ? 0.62 : e.kind === 4 ? 0.77 : 1);
      const flight = force * arc((wound - 0.014) / 0.196);
      const arch = force * pulse(wound, 0, 0.056, 0.102, 0.21);
      const land = force * pulse(wound, 0.153, 0.211, 0.228, 0.29);
      p.lift += 0.59 * flight;
      p.knockback +=
        0.34 *
        force *
        pulse(wound, 0, 0.134, 0.169, lord || oni ? 0.21 : 0.289);
      p.lean += -0.81 * arch + 0.47 * land;
      p.roll += 0.42 * flight;
      p.look += 0.49 * arch - 0.23 * land;
      p.off += 1.13 * arch;
      p.rightPitch -= 0.71 * flight;
      p.toe += 0.107 * flight;
      p.crouch += 0.147 * land;
      p.brake += arch - land;
      if (oni || lord) {
        // Armour shortens the arc, but the limbs still fold fully.
        const tuck =
          (m.reduced ? 0.32 : 1) *
          scale *
          pulse(wound, 0.014, 0.088, 0.125, 0.21);
        airRecoil(p, tuck, smooth((wound - 0.049) / 0.119));
      }
    } else if (!heavy) {
      const side = m.risingCut ? 1 : -1;
      const snap = strength * scale * pulse(wound, -0.008, 0.017, 0.035, 0.118);
      const lag = strength * scale * pulse(wound, 0.006, 0.038, 0.05, 0.142);
      p.twist += side * 0.91 * snap;
      p.bank -= side * 0.62 * snap;
      p.headTurn += side * 0.86 * lag;
      p.look += side * 0.48 * lag;
      p.arm += 0.49 * snap;
    } else if (cause !== fx.bolt && !counter) {
      staggerWeight(p, e.kind, wound, strength * scale);
    }
    if (directional && heavy) {
      const force = strength * (committed && oni ? 0.52 : scale);
      roadImpact(p, e.kind, cause, !!m.risingCut, wound, force, critical);
      // A committed clip overrides stance rotations. Carry the impulse
      // into the sampled ribs too, leaving a planted club on its mark.
      if (action && !e.stun) {
        const snap = force * pulse(wound, 0, 0.023, 0.047, 0.149);
        const sign = cause === fx.finish ? 1 : -1;
        action.pitch += sign * 0.48 * snap;
        action.twist += (m.risingCut ? 0.52 : -0.52) * snap;
      }
    }
  }
  if (lord && !e.tell && !m.locked && !m.reduced) {
    const melee = e.move === move.rush || e.move === move.feint;
    const reset =
      melee && m.incoming < wound
        ? m.incoming - 0.52
        : wound - (counter ? recoilDuration : 0.29);
    settleLord(p, reset);
  }
  const action = actions.get(p);
  if (
    action &&
    !counter &&
    (e.stun || (!e.tell && wound < 0.22 && !slam && !executing))
  )
    action.weight *= smooth(wound / 0.22);
  return p;
}

// A rotary gallop has two suspension phases. The forefeet land after
// extension, the hind feet after gathering underneath the chest. Each
// contact travels one stride backwards per cycle in road coordinates.
export const wolfStride = 1.68;
export function wolfStrideFor(id: number) {
  return wolfStride * (1 + 0.102 * sin(id * 2.4));
}
const pawGoals = Array.from({ length: 4 }, () => new Vector3());
const pawPitch = new Float32Array(4);
const legs = [
  ["thigh", "knee", "foot"],
  ["offThigh", "offKnee", "offFoot"],
  ["arm", "elbow", "hand"],
  ["offArm", "offElbow", "offHand"],
] as const;
export function wolfGait(
  r: Rig,
  p: Stance,
  phase: number,
  run: number,
  launch: number,
  fall: number,
  engine = defaultMotion().engine,
  id = 0,
  tremor = 0,
) {
  const beat = tau * phase;
  const stride = wolfStrideFor(id);
  const spring = 1 + 0.29 * sin(id * 1.73);
  const lead = sin(id * 2.4) < 0;
  const { hop = 0, twist = 0, step = 0 } = scrambles.get(p) ?? {};
  const {
    gather = 0,
    land = 0,
    pitch: flight = 0,
    leap = 0,
    style = 0,
  } = pounces.get(p) ?? {};
  // Time-warp the paw throw within the leap. Both endpoints still
  // coincide with the damage clock and grounded paw constraints.
  launch += style * 0.79 * launch * (1 - launch);
  // Open the back from the haunches before throwing the front paws.
  const bound = smooth(launch / 0.69);
  // Keep the paws folded under the shoulders through takeoff, then
  // throw the leading paw first and close the jaws on the damage tick.
  const reachOut = smooth((launch - 0.24) / 0.47);
  // Round the back in the collected flight, flatten it as the legs open.
  const stretch = run * Math.tanh(1.8 * cos(beat + 0.68));
  const extend = stretch + bound - 1.27 * gather;
  const flex = max(0, -stretch);
  const bob = run * spring * cos(2 * beat + 1.19);
  // The chest gives way before the haunches. Ease the stage's linear
  // fall clock separately for the two pairs of legs.
  const foreFold = smooth(fall / 0.8);
  const hindFold = smooth((fall - 0.16) / 0.84);
  const crouch = max(0, p.crouch - 0.08);
  let hips =
    0.36 +
    0.065 * bob -
    (0.018 - 0.036 * style) * run -
    crouch * 0.55 -
    0.14 * (0.55 * foreFold + 0.45 * hindFold) -
    0.173 * gather -
    0.113 * land;
  const rock = -0.15 * run * sin(beat + 0.63);
  const pitch =
    rock - 0.14 * extend + 0.24 * flex + 0.148 * bound + 0.13 * land + flight;
  const chest =
    rock +
    0.14 * extend -
    0.24 * flex -
    0.24 * bound -
    0.27 * land -
    0.21 * p.lean -
    0.205 * foreFold +
    0.14 * style * (run + gather + leap) +
    flight;
  // Translate the ribcage so its stretch cannot scale the planted toes.
  const slide =
    0.135 * stretch + (0.168 - 0.052 * style * leap) * bound - 0.161 * gather;
  r.hips.rotation.set(0, 0, pitch + p.roll);
  r.torso.rotation.set(0, 0, chest - pitch);
  r.torso.position.x = slide;
  r.head.rotation.set(
    0,
    -0.08 - 0.34 * p.twist + p.headTurn,
    -0.54 * chest + run * 0.098 * sin(beat - 0.7) + 0.31 * launch + p.look,
  );

  // Solve height first. Both the pitched shoulder and the haunch must
  // be able to reach their road targets throughout double support.
  let lowest = 0,
    highest = Infinity;
  for (let i = 0; i < 4; i++) {
    const fore = i >= 2;
    const [upper, lower, end] = legs[i];
    const limb = r[upper],
      knee = r[lower],
      paw = r[end];
    // Opposite leads keep each hind paw clear of the gathering forepaw.
    const lag = (i === 0 || i === 3) !== lead ? 0.089 : 0;
    const f = frac(phase - (fore ? 0 : 0.5) - lag);
    const contact = 0.184;
    const swing = clamp((f - contact) / (1 - contact));
    // Throw the hind legs back earlier and the forelegs forward later.
    // Extra reach vanishes before support so the toes track the road.
    const sign = fore ? 1 : -1;
    const throwLeg = fore
      ? pulse(swing, 0.48, 0.77, 0.88, 1)
      : pulse(swing, 0, 0.16, 0.31, 0.54);
    const reach =
      f < contact
        ? stride * (contact / 2 - f)
        : stride * contact * (smooth(swing) - 0.5) -
          0.196 * sin(tau * swing) +
          sign * (fore ? 0.105 : 0.048) * throwLeg;
    const diagonal = lag ? 1 : -1;
    const track = run * reach + diagonal * (0.085 * hop - 0.057 * step);
    const x =
      limb.position.x -
      (fore ? slide * cos(pitch) : 0) +
      track * cos(p.yaw) +
      sign *
        ((fore ? (0.49 + 0.036 * diagonal) * reachOut : 0.379 * bound) -
          (fore ? 0.044 : 0.14) * gather +
          (fore
            ? (0.146 + 0.029 * diagonal) * foreFold
            : (0.117 - 0.026 * diagonal) * hindFold));
    const clearance =
      run *
      (sin(PI * swing) * ((fore ? 0.152 : 0.156) + 0.026 * cos(PI * swing)) +
        (fore ? 0.115 : 0.111) * spring * throwLeg);
    let y =
      0.067 +
      clearance +
      0.057 * hop +
      0.065 * max(0, diagonal * twist) +
      (fore ? 0.245 * reachOut : 0.23 * bound) +
      0.004 * (fore ? foreFold : hindFold) -
      (fore ? slide * sin(pitch) : 0);
    // Solve in the rotated socket frame. The front elbow folds forward
    // relative to the upper arm, opposite the hind hock.
    const a = fore ? chest : pitch;
    const z = track * sin(p.yaw);
    const dx = x - limb.position.x * cos(a) + limb.position.y * sin(a);
    const length = knee.position.length() + paw.position.length() - 0.0001;
    const socket = limb.position.x * sin(a) + limb.position.y * cos(a);
    const lateral = dx * dx + z * z;
    // Pass a returning paw lower as it crosses under its socket. Lifting
    // the hips here would add a second bounce during the opposite plant.
    if (clearance > 0) {
      const room = 0.29 * length;
      const fold = max(0, room - lateral / (2 * room));
      y -= min(clearance, max(0, y - hips - socket + fold));
    }
    const base = y - socket;
    highest = min(highest, base + Math.sqrt(max(0, length ** 2 - lateral)));
    // Reserve flexion at the shoulder and hock during compression.
    if (gather || land)
      lowest = max(
        lowest,
        base + Math.sqrt(max(0, (0.35 * length) ** 2 - lateral)),
      );
    pawGoals[i].set(x, y, limb.position.z + z);
    pawPitch[i] =
      -a - (fore ? 0.87 : 0.66) * run * arc(swing / 0.65) + 0.29 * bound * sign;
  }
  hips = min(highest, max(lowest, hips));
  r.hips.position.set(
    -0.102 * hop + p.shift + tremor,
    hips + 0.112 * hop + p.lift + (0.105 + 0.201 * style) * leap,
    0.115 * hop,
  );
  for (let i = 0; i < 4; i++) {
    const fore = i >= 2;
    const [upper, lower, end] = legs[i];
    const limb = r[upper],
      knee = r[lower],
      paw = r[end];
    const origin = limb.position;
    const target = pawGoals[i];
    const fold = fore ? foreFold : hindFold;
    target.y -= hips;
    target.applyAxisAngle(zAxis, fore ? -chest : -pitch);
    limbIK(
      engine,
      limb,
      knee,
      paw,
      identity,
      origin,
      target,
      [
        origin.x + (fore ? -1 : 1) * (1 - fold),
        0,
        origin.z + Math.sign(origin.z) * fold,
      ],
      tipQ.setFromAxisAngle(zAxis, pawPitch[i]),
    );
  }
  // The haunch and chest turn against each other during suspension.
  r.hips.rotateY(-0.28 * twist);
  r.torso.rotateY(0.68 * twist);
  r.torso.rotateX(-0.34 * twist + p.bank);
}

const kneels = new WeakMap<Stance, { weight: number; both: boolean }>();

// The point socket is inside the striking surface of clubs and bells.
function defeatRim(keeper?: number) {
  return keeper === 0 ? 0.04 : keeper === 5 ? 0.088 : 0.009;
}

// Belt-to-hem distances in bind units for robes and the wyrm's tail.
const keeperHem: Record<number, number> = {
  1: 0.558,
  3: 0.558,
  6: 0.298,
  8: 0.319,
};
const enemyHem: Record<number, number> = { 5: 0.559, 9: 0.594 };

export function defeatStance(
  m: Mark,
  base: Stance,
  t: number,
  rising = false,
  reduced = false,
) {
  if (t < m.start) return;
  const pose = m.pose!;
  // Keep the live sockets and constraints throughout the contact hold.
  if (t === m.start)
    return { p: base, x: pose.x, y: pose.y, flash: 1, dissolve: 0 };

  const seconds = t - m.start;
  const boss = m.target === -6;
  const lord = boss && m.keeper === 2;
  const oni = boss && (m.keeper ?? 0) === 0;
  const ogre = m.target === -4;
  const imp = m.target === -1;
  const wolf = m.target === -2;
  const bat = m.target === -3;
  const duration = boss ? 0.948 : 0.81 + 0.052 * (m.id % 3);
  const age = clamp(seconds / duration);
  const cause = m.cause ?? m.kind;
  const side = rising || cause === fx.tide || cause === fx.riposte ? 1 : -1;
  const strength = reduced ? 0.52 : 1;
  const force =
    cause === fx.bolt
      ? 0.45
      : cause === fx.dash || signatureImpact(m)
        ? 1.32
        : 1;
  const shock = strength * (1 - smooth((seconds - 0.048) / 0.115));
  const lag = strength * pulse(seconds, 0.018, 0.063, 0.076, 0.175);
  const floor = pose.depth ?? 0;
  const p = { ...base };
  // Each body has one destination pose. Release the interrupted action
  // on the same clock as the stance, without replaying a live hit reaction.
  const enter = smooth(seconds / (boss || ogre ? 0.069 : 0.042));
  const interrupted = actions.get(base);
  if (interrupted && enter < 1)
    actions.set(p, {
      ...interrupted,
      weight: interrupted.weight * (1 - enter),
    });
  let target: Partial<Stance>;
  let travel: number;
  let land: number;
  let settledAt: number;
  if (wolf) {
    // The paws skid together. wolfGait folds the front elbows first,
    // then the hocks, keeping the muzzle just above the paving.
    const pounce = pounces.get(base);
    if (pounce && enter < 1) {
      const { gather, land, pitch, leap, style } = pounce;
      const fade = 1 - enter;
      pounces.set(p, {
        gather: gather * fade,
        land: land * fade,
        pitch: pitch * fade,
        leap: leap * fade,
        style: style * fade,
      });
    }
    const skid = smooth(seconds / 0.292);
    const chest = smooth((seconds - 0.066) / 0.151);
    settledAt = 0.306;
    const rest = smooth((seconds - 0.146) / (settledAt - 0.146));
    travel = 0.42 * (0.56 * (1 - (1 - skid) ** 3) + 0.44 * skid);
    land = smooth(seconds / 0.157);
    target = {
      yaw: -0.35 + 0.09 * side * shock,
      lean: -0.14 * shock + 0.28 * chest - 0.1 * rest,
      headTurn: 0.2 * side * lag,
      twist: -0.11 * side * shock,
      look: 0.13 * side * lag - 0.39 * rest,
      shift: -0.038 * shock,
      crouch: 0.089 + 0.051 * chest + 0.019 * rest,
      lift: 0.003 * (1 - rest),
    };
  } else if (bat) {
    // The stage folds the wings over the first 200 ms. Stall high,
    // pitch into the descent, then flatten out before the breast lands.
    const dive = smooth((seconds - 0.039) / 0.144);
    const catchAir = smooth((seconds - 0.194) / 0.123);
    settledAt = 0.357;
    const settle = smooth((seconds - 0.27) / (settledAt - 0.27));
    travel = 0.3 * smooth((seconds - 0.017) / 0.311);
    land = smooth((seconds - 0.049) / 0.272) ** 1.65;
    target = {
      yaw: base.yaw + 0.1 * side * lag,
      bank: 0.14 * side * lag,
      lean: 0.36 + 1.32 * dive - 0.24 * catchAir,
      look: -0.26 * dive - 0.14 * settle,
      twist: 0,
      crouch: 0.12 + 0.062 * catchAir + 0.027 * settle,
      right: -0.18 + 0.285 * catchAir,
      left: -0.135 + 0.21 * catchAir,
      heel: 0.075 * (1 - catchAir),
      toe: 0.093 * (1 - catchAir),
      rightPitch: -0.65 * (1 - catchAir),
      leftPitch: -0.71 * (1 - catchAir),
    };
  } else {
    // A short retreat, then weight on the rear knee. The shoulders
    // continue after the knee stops and the head is the last to settle.
    const down = lord ? 0.381 : boss ? 0.334 : ogre ? 0.266 : 0.219;
    const step = smooth((seconds - 0.016) / (down * 0.5));
    const drop = smooth((seconds - down * 0.47) / (down * 0.53));
    const sag = smooth((seconds - down * 0.84) / (lord ? 0.192 : 0.132));
    settledAt = down + (lord ? 0.18 : 0.127);
    const bow = smooth((seconds - down) / (settledAt - down));
    const plant = smooth((seconds - 0.06) / (down * 0.62));
    // The stage releases the Oni's club separately. Follow it down,
    // then let the empty hand sink beside the knee.
    const release = oni ? smooth((seconds - 0.228) / 0.109) : 0;
    const both = imp || ogre;
    const stride = imp ? 0.29 : boss ? 0.117 : 0.166;
    const lift = arc(step) ** 2;
    // Roll around the toes. Ogre sandals and armoured boots project
    // farther from the ankle than the imp's narrow foot.
    const boot = ogre
      ? 0.176
      : oni
        ? 0.154
        : lord || m.target === -8
          ? 0.141
          : 0.119;
    const tuck = boot * sin(0.94 * drop) + 0.04 * (cos(0.94 * drop) - 1);
    travel = stride * (0.34 * smooth(seconds / 0.09) + 0.66 * step);
    land = smooth(seconds / (down * 0.78));
    target = {
      yaw: lord ? -0.38 : oni ? -0.53 : -0.35,
      twist: side * 0.17 * shock - 0.08 * sag,
      bank: side * 0.089 * lag + (imp ? 0.03 : 0.086) * sag,
      lean:
        -0.38 * shock + 0.17 * drop + (imp ? 1.56 : lord ? 0.31 : 0.49) * sag,
      look: 0.12 * lag - (imp ? 0.42 : 0.62) * bow,
      shift: -0.041 * shock + (imp ? 0.075 : 0.02) * drop,
      crouch: 0.055 + 0.047 * step,
      right: -0.128 - 0.076 * step,
      left: 0.139 + (both ? -0.217 * drop : 0.112 * step),
      rightZ: 0.037,
      leftZ: -0.036,
      heel: 0.062 * lift + tuck,
      toe: both ? tuck : 0,
      rightPitch: -0.32 * lift - 0.94 * drop,
      leftPitch: both ? -0.94 * drop : 0,
      arm: imp
        ? -0.22 * lag + 0.42 * sag
        : 0.42 + 0.32 * plant - 0.55 * release,
      elbow: imp ? 0.36 + 0.57 * sag : 0.65,
      blade: imp ? -0.52 + 0.31 * drop : 0.22 - 0.94 * plant,
      sweep: 0,
      off: 0.12 + 0.17 * lag + (imp ? 0.34 : 0.04) * sag,
      bend:
        0.41 +
        (imp ? 0.48 : 0.17) * sag +
        (boss && m.keeper === 7 ? 0.82 * drop : 0),
      spread: imp ? 0.22 : 0.25,
      wind: 0.39 * shock + 0.16 * drop * (1 - bow),
    };
    kneels.set(p, { weight: drop, both });
    if (boss || ogre)
      groundStrike.set(p, {
        plant: plant * (1 - release),
        drop: 0,
        altitude: 0,
        retreat: 0,
        defeat: true,
      });
  }
  blend(p, { ...ready(), ...target }, enter);
  const x = pose.x + pose.size * travel * strength * force;
  const y = mix(min(floor, pose.y), floor, land);
  // Collapse keys use seconds, while the ash effect uses a seeded
  // lifetime. Reserve a grounded hold even on the shortest lifetime.
  const ashStart = lord ? 0.66 : boss ? 0.59 : ogre ? 0.52 : 0.46;
  const fadeStart = max(
    ashStart,
    (settledAt + (boss ? 0.11 : 0.05)) / duration,
  );
  const dissolve = smooth(
    (age - fadeStart) / ((boss ? 0.92 : 0.78) - fadeStart),
  );
  return { p, x, y, flash: clamp(1 - age * 12), dissolve };
}

const identity = new Quaternion();
const down = new Vector3(0, -1, 0),
  zAxis = new Vector3(0, 0, 1);
const upperQ = new Quaternion(),
  lowerQ = new Quaternion(),
  delta = new Vector3(),
  midpoint = new Vector3();
const hingeAxis = new Vector3(),
  lowerDir = new Vector3();
const localQ = new Quaternion(),
  tipQ = new Quaternion();

// The solver writes scratch views. Consume both links before the next call.
// All three desired orientations are absolute in the same parent frame.
function limbIK(
  engine: RigEngine,
  top: Rig["arm"],
  mid: Rig["elbow"],
  end: Rig["hand"],
  parent: Quaternion,
  origin: Vector3,
  target: Vector3,
  pole: Vec3,
  final: Quaternion,
  weight = 1,
) {
  const solve = engine.solveIK(
    origin.toArray(),
    target.toArray(),
    pole,
    mid.position.length(),
    end.position.length(),
  );
  const upper = delta.fromArray(solve.mid).sub(origin).normalize();
  lowerDir.fromArray(solve.end).sub(midpoint.fromArray(solve.mid)).normalize();
  // Match Rig::limb. Carry the elbow/knee axis in the upper bone frame,
  // so blending two poses interpolates flexion without rolling the joint.
  const sign = mid.name === "knee" || mid.name === "offKnee" ? -1 : 1;
  upperQ.setFromUnitVectors(down, upper);
  hingeAxis.crossVectors(upper, lowerDir).multiplyScalar(sign);
  const bend = sign * atan2(hingeAxis.length(), upper.dot(lowerDir));
  hingeAxis.applyQuaternion(localQ.copy(upperQ).invert());
  upperQ.multiply(
    localQ.setFromAxisAngle(yAxis, atan2(hingeAxis.x, hingeAxis.z)),
  );
  localQ.setFromAxisAngle(zAxis, bend);
  lowerQ.copy(upperQ).multiply(localQ);
  mid.quaternion.slerp(localQ, weight);
  top.quaternion.slerp(localQ.copy(parent).invert().multiply(upperQ), weight);
  end.quaternion.slerp(localQ.copy(lowerQ).invert().multiply(final), weight);
}
// The stage knows road travel only after the runner has been sampled.
// Re-solve the feet on the distance clock without delaying attack sockets.
export function roadGait(r: Rig, p: Stance, phase: number, engine: RigEngine) {
  const kind = r.root.userData.enemy;
  // Hero ankles already follow the scroll distance in sprint(). Only
  // enemies need their stride resampled after the stage spaces the pack.
  if (kind === undefined) return;
  const imp = kind === 1,
    ogre = kind === 4;
  const stride = roadStride(kind);
  const stagger = staggerSteps.get(p) ?? 0;
  const drive = 1 - stagger;
  const f = frac(phase);
  // One long bound and one short catch step. Both feet leave the road
  // between the push at .23 and the far heel landing at .59.
  const flight = imp ? drive * arc((f - 0.23) / 0.36) : 0;
  function step(cycle: number, far: boolean) {
    const support = imp ? (far ? 0.3 : 0.23) : ogre ? 0.57 : 0.352;
    const foot = footPath(cycle, stride, support);
    const swing = clamp((frac(cycle) - support) / (1 - support));
    if (imp) {
      foot.x += (far ? 0.145 : -0.097) * flight;
      foot.y *= far ? 0.53 : 0.74;
      foot.pitch += far ? 0.19 * flight : -0.46 * flight;
    } else if (ogre) {
      foot.y *= 0.5 * smooth((1 - swing) / 0.12);
      foot.pitch *= 0.51;
    }
    return foot;
  }
  const near = step(phase, false),
    far = step(phase - (imp ? 0.59 : 0.5), true);
  const q = {
    ...p,
    right: near.x * cos(p.yaw),
    left: far.x * cos(p.yaw),
    rightZ: near.x * sin(p.yaw),
    leftZ: far.x * sin(p.yaw),
    heel: near.y,
    toe: far.y,
    rightPitch: near.pitch,
    leftPitch: far.pitch,
  };
  if (stagger) blend(q, p, stagger);
  let sink = p.crouch;
  if (imp) {
    const coil = drive * pulse(f, 0, 0.103, 0.143, 0.248);
    const catchStep = drive * pulse(f, 0.55, 0.665, 0.7, 0.91);
    const spring = drive * pulse(f, 0.135, 0.264, 0.35, 0.58);
    const trail = drive * pulse(frac(f + 0.14), 0, 0.243, 0.482, 0.634);
    const tuck = drive * pulse(frac(f + 0.14), 0, 0.092, 0.143, 0.235);
    const lash = drive * pulse(f, 0.365, 0.523, 0.595, 0.956);
    // The far hand reaches first. Open the near shoulder late, keeping
    // the sickle cocked until the elbow comes past the breast.
    q.toe *= 1 - 0.84 * coil;
    q.leftPitch *= 1 - coil;
    q.heel *= 1 - 0.58 * catchStep;
    sink += 0.104 * coil - 0.112 * spring + 0.058 * catchStep;
    q.lift += 0.125 * flight;
    r.hips.position.x += 0.073 * spring - 0.055 * coil - 0.044 * catchStep;
    r.hips.rotateY(0.41 * flight - 0.29 * catchStep);
    r.torso.rotateY(-0.87 * flight + 0.49 * lash);
    r.torso.rotateX(0.26 * trail - 0.28 * lash);
    r.torso.rotateZ(-0.36 * coil + 0.38 * spring - 0.32 * catchStep);
    r.head.rotateZ(0.23 * coil - 0.31 * spring + 0.2 * catchStep);
    r.offArm.rotateZ(2.97 * spring + 0.63 * flight + 0.51 * coil);
    r.arm.rotateZ(-0.42 * drive - 1.91 * trail + 0.97 * lash - 0.48 * coil);
    r.elbow.rotateZ(1.17 * tuck - 0.32 * coil - 0.41 * lash);
    r.hand.rotateZ(
      1.26 * drive + 2.1 * trail - 0.93 * lash + 0.62 * coil - 1.17 * tuck,
    );
  } else if (ogre) {
    // The belt shifts over the planted foot before the chest falls.
    // Let the heavy blade keep swinging as the belt starts back.
    const half = frac(phase * 2);
    const stamp = drive * pulse(half, 0, 0.16, 0.21, 0.77);
    const slump = drive * pulse(half, 0.15, 0.4, 0.46, 0.89);
    const nod = drive * pulse(half, 0.29, 0.56, 0.61, 0.98);
    const side = drive * cos(tau * (phase - 0.088));
    const ribs = drive * cos(tau * (phase - 0.224));
    const iron = drive * cos(tau * (phase - 0.356));
    sink += 0.102 * stamp + 0.04 * slump;
    r.hips.position.x += 0.081 * stamp - 0.055 * slump;
    r.hips.rotateY(0.29 * side);
    r.torso.rotateY(-0.26 * side - 0.43 * ribs);
    r.torso.rotateZ(0.32 * stamp - 0.43 * slump);
    r.torso.rotateX(0.23 * ribs);
    r.head.rotateZ(0.22 * slump - 0.29 * nod);
    r.head.rotateY(0.23 * iron);
    r.offArm.rotateZ(0.6 * ribs);
    r.arm.rotateZ(-0.64 * iron + 0.24 * slump - 0.27 * stamp);
    r.elbow.rotateZ(-0.23 * nod);
    r.hand.rotateZ(0.32 * drive + 0.45 * iron - 0.22 * nod);
  }
  feet(r, q, engine, r.hips.position.x, sink);
}
export function soleHeight(r: Rig) {
  return r.lumbar ? 0.04 : 0.067;
}

const sockets = [new Vector3(), new Vector3()],
  goals = [new Vector3(), new Vector3()];
function feet(
  r: Rig,
  p: Stance,
  engine: RigEngine,
  advance: number,
  drop: number,
  pivot = 0,
) {
  const reach = r.knee.position.length() + r.foot.position.length() - 0.0001;
  // At contact the planted back toe and full leg length determine belt
  // height. Release the lock before the front knee takes the overshoot.
  const action = actions.get(p);
  const cut = p.guard ? swordAction(action) : undefined;
  const lunge = action?.lunge ?? 0;
  const brace = cut ? cut.weight * pulse(cut.phase, 0.08, 0.2, 0.66, 0.87) : 0;
  // Retain a soft knee even on wide displays where a stride spans more
  // than a body length. The heel still tracks the full road distance.
  const running =
    !action &&
    r.root.userData.enemy === undefined &&
    r.root.userData.keeper === undefined
      ? p.stream
      : 0;
  const span = reach * cos(0.24 * brace * (1 - lunge) + 0.205 * running);
  const kneel = kneels.get(p);
  const thigh = r.knee.position.length();
  const { enemy, keeper } = r.root.userData;
  const armour =
    kneel && !action
      ? enemy === 4 || enemy === 8
        ? 0.032
        : enemy === 7
          ? 0.016
          : keeper !== undefined
            ? 0.011
            : 0
      : 0;
  const seat = (action?.clip === motion.odachi ? 0.69 : 0.91) * thigh + armour;
  const load =
    action?.clip === motion.slam
      ? action.weight * pulse(action.phase, 0.04, 0.135, 0.2, 0.32)
      : 0;
  const squat =
    r.root.userData.keeper === 0
      ? max(load, (action?.seat?.weight ?? 0) * (action?.weight ?? 0))
      : 0;
  // Allow about six more degrees of knee flex during a loaded draw.
  // Lower the reach floor before projecting the hips, never the feet.
  const fold = (action?.coil ?? 0) * (action?.weight ?? 0);
  // A raised rear heel would otherwise lift the belt during the cleave.
  // Allow the trailing knee to fold while the lead sole stays locked.
  const yieldHeel =
    action?.clip === motion.odachi
      ? pulse(action.phase, 0.42, 0.49, 0.55, 0.61) * action.weight
      : 0;
  // A folded recovery leg must not prop up the hips while the opposite
  // knee takes weight. Keep the lower bound on the supporting leg.
  const origin = sprintOrigin.get(p);
  const minimum = 0.344 - 0.052 * fold - 0.109 * squat;
  // Project hip travel into the overlap of the two reach intervals
  // before solving height. A high tuck must not invert the other shin.
  let floor = 0;
  for (let i = 0; i < 2; i++) {
    const offset = (i ? r.offThigh : r.thigh).position;
    const hip = sockets[i].copy(offset).applyQuaternion(r.hips.quaternion);
    const foot = goals[i].copy(offset);
    foot.x += i ? p.left : p.right;
    foot.y = i ? p.toe : p.heel;
    foot.z += (i ? p.leftZ : p.rightZ) - p.sway;
    if (origin !== undefined && (origin || r.root.scale.y !== 1)) {
      // The paving scrolls in stage units even as the duel camera scales
      // the actor. Undo scale and root travel at the toe, before leg IK.
      const pitch = i ? p.leftPitch : p.rightPitch;
      const toe = foot.x + 0.091 * cos(pitch) + soleHeight(r) * sin(pitch);
      const scale = 1 / r.root.scale.y;
      foot.x += toe * (scale - 1) - origin * scale * cos(p.yaw);
      foot.z += (foot.z + p.sway) * (scale - 1) - origin * scale * sin(p.yaw);
    }
    if (!i && pivot) {
      // Invert yaw about the already pitched toe. Keep its horizontal
      // contact point fixed as the ankle arcs around it in depth.
      const forward =
        0.091 * cos(p.rightPitch) + soleHeight(r) * sin(p.rightPitch);
      foot.x += forward * (1 - cos(pivot));
      foot.z += forward * sin(pivot);
    }
    if (kneel && (!i || kneel.both)) {
      // Place the knee pad just above the paving. Work backwards from
      // it to a tucked ankle using the actual lengths of this skeleton.
      const pad = 0.016 + armour;
      const dx = Math.sqrt(max(0, thigh ** 2 - (seat + hip.y - pad) ** 2));
      const shin = Math.sqrt(
        max(0, r.foot.position.lengthSq() - (foot.y - pad) ** 2),
      );
      // On the finishing lunge leave the knee behind the hip. On
      // defeat fold forward over it with the shin under the armour.
      const knee = action?.clip === motion.odachi ? -0.52 * dx : dx;
      foot.x = mix(foot.x, advance + hip.x + knee - shin, kneel.weight);
      foot.z = mix(foot.z, hip.z, kneel.weight);
    }
    // Leave room for the leading thigh in flight, then release that
    // clearance as the dash seats the hips over the planted foot.
    const bend =
      cut && !cut.vault && i
        ? 0.105 *
          (1 - (cut.seat?.weight ?? 0)) *
          cut.weight *
          pulse(cut.phase, 0.17, 0.32, 0.7, 0.92)
        : 0;
    const flex =
      origin === undefined
        ? i
          ? 0
          : 0.116 * yieldHeel
        : 0.151 * smooth(foot.y / 0.19);
    floor = max(floor, foot.y - hip.y + (minimum + bend - flex) * reach);
  }
  let shift = advance;
  for (let i = 0; i < 2; i++) {
    const hip = sockets[i],
      foot = goals[i];
    const range = Math.sqrt(
      max(0, span ** 2 - (hip.z - foot.z) ** 2 - (floor + hip.y - foot.y) ** 2),
    );
    const center = foot.x - hip.x;
    shift = max(center - range, min(center + range, shift));
  }
  r.hips.position.x += shift - advance;
  let height = max(floor, reach - drop);
  if (kneel) height = mix(height, seat, kneel.weight);
  for (let i = 0; i < 2; i++) {
    const hip = sockets[i],
      foot = goals[i];
    foot.x -= shift;
    const lateral = (hip.x - foot.x) ** 2 + (hip.z - foot.z) ** 2;
    const ceiling =
      foot.y - hip.y + Math.sqrt(max(0.001, span * span - lateral));
    if (!i && lunge) height = mix(height, ceiling, lunge);
    height = min(height, ceiling);
  }
  r.hips.position.y =
    soleHeight(r) + height + p.lift - (groundStrike.get(p)?.drop ?? 0);
  for (let i = 0; i < 2; i++) {
    const hip = sockets[i],
      foot = goals[i];
    foot.y -= height;
    // Track the Oni's knees out over separate toes, even at the bottom
    // of the squat. Taper the turn-out when the legs are in flight.
    const turnout =
      r.root.userData.keeper === 0
        ? (i ? -0.48 : 0.81 - 0.49 * load) *
          (1 - (kneel?.weight ?? 0)) *
          (1 - smooth((i ? p.toe : p.heel) / 0.2))
        : 0;
    limbIK(
      engine,
      i ? r.offThigh : r.thigh,
      i ? r.offKnee : r.knee,
      i ? r.offFoot : r.foot,
      r.hips.quaternion,
      hip,
      foot,
      [hip.x + 1, hip.y, hip.z + turnout - (i ? 0 : 0.58 * sin(pivot))],
      tipQ
        .setFromAxisAngle(yAxis, i ? 0 : pivot)
        .multiply(
          localQ.setFromAxisAngle(zAxis, i ? p.leftPitch : p.rightPitch),
        ),
    );
  }
}

// The Rust palette is absolute. Remove each animated parent once, including
// the optional lumbar and neck, before blending into the WebGL skeleton.
function retarget(
  r: Rig,
  q: Float32Array,
  {
    weight,
    high = 0,
    palm,
    clip,
  }: Pick<Action, "weight" | "clip" | "palm"> & { high?: number },
) {
  function joint(node: Rig["arm"], id: number, parent: number) {
    localQ
      .fromArray(q, parent * 4)
      .invert()
      .multiply(upperQ.fromArray(q, id * 4));
    node.quaternion.slerp(localQ.normalize(), weight);
  }
  if (r.lumbar) joint(r.lumbar, bone.lumbar, bone.hips);
  joint(r.torso, bone.chest, r.lumbar ? bone.lumbar : bone.hips);
  if (r.neck) joint(r.neck, bone.neck, bone.chest);
  joint(r.head, bone.head, r.neck ? bone.neck : bone.chest);
  // The casting arms follow continuous angles through the overhead pass.
  // Blending the clip's folded elbows here can flip the wrist by half a turn.
  if (
    clip === brokenGuard ||
    palm ||
    (r.root.userData.keeper === 0 && clip === motion.spell)
  )
    return;
  joint(r.arm, bone.arm, bone.chest);
  joint(r.elbow, bone.elbow, bone.arm);
  joint(r.hand, bone.hand, bone.elbow);
  joint(r.offArm, bone.offArm, bone.chest);
  joint(r.offElbow, bone.offElbow, bone.offArm);
  joint(r.offHand, bone.offHand, bone.offElbow);
  if (high) {
    r.arm.rotateZ(high * 0.32 * weight);
    r.hand.rotateZ(high * 0.14 * weight);
    r.head.rotateZ(high * 0.24 * weight);
  }
}

// Carry the fist around the spine on a shortening radius. An unwrapped
// angle keeps the point on the outside of the turn even across ±PI.
function spinningEdge(r: Rig, engine: RigEngine, a: Action, yaw: number) {
  const t = a.phase;
  const load = smooth(t / 0.15);
  const turn = smooth((t - 0.15) / 0.27);
  const open = smooth((t - 0.296) / 0.116);
  const snap = bladeSnap(t, 0.342);
  const cross = smooth((t - 0.42) / 0.19);
  const weight = a.weight * pulse(t, 0, 0.09, 0.79, 0.95);
  if (!weight) return;
  const returnGuard = smooth((t - 0.665) / 0.26);
  const angle =
    -2.49 * load + (tau + 2.49) * turn + 0.83 * (cross - returnGuard);
  // The hand clears the crown before the point drops. Delaying the
  // blade a fraction beyond the elbow gives the cleave a visible crest.
  const crown = pulse(t, 0.223, 0.314, 0.351, 0.42);
  const highDraw = pulse(t, 0, 0.098, 0.198, 0.3);
  const chop = smooth((t - 0.245) / 0.079) * (1 - snap);
  const cut = pulse(t, 0.364, 0.42, 0.44, 0.54);
  const radius =
    0.225 +
    0.092 * open -
    0.097 * cross -
    0.194 * crown +
    0.155 * arc(open) +
    0.027 * cut;
  const lift = a.high * open;
  const basis = toChestSpace(r).multiply(
    localQ.setFromAxisAngle(yAxis, angle - yaw),
  );
  const wrist = new Vector3(
    radius,
    -0.103 +
      0.059 * open +
      0.072 * cut +
      0.134 * lift -
      0.06 * cross +
      0.443 * crown +
      0.277 * highDraw,
    0.139 - 0.112 * open - 0.052 * cut,
  )
    .applyQuaternion(basis)
    .add(r.arm.position);
  const pole = new Vector3(-0.18, -0.42, 0.38)
    .applyQuaternion(basis)
    .add(r.arm.position);
  const frame = basis
    .multiply(
      localQ.setFromAxisAngle(
        yAxis,
        -0.79 * arc(turn) - 0.49 * (open - snap) - 0.34 * (cross - returnGuard),
      ),
    )
    .multiply(
      localQ.setFromAxisAngle(
        zAxis,
        0.51 -
          0.43 * load -
          0.56 * snap -
          0.085 * cut +
          1.9 * chop +
          1.04 * highDraw +
          0.44 * lift +
          0.077 * cross -
          0.27 * pulse(t, 0.42, 0.532, 0.59, 0.69) +
          0.13 * pulse(t, 0.595, 0.681, 0.704, 0.79) +
          0.72 * returnGuard -
          atan2(r.tip.position.y, r.tip.position.x),
      ),
    );
  aimWeapon(r, engine, wrist, pole, frame, weight);
}

function katanaLine(r: Rig, engine: RigEngine, a: Action, p: Stance) {
  const { yaw } = p;
  const t = a.phase;
  if (a.clip === motion.spin) return spinningEdge(r, engine, a, yaw);
  if (a.clip === motion.dash) {
    // One long rising line from trailing sandal to tip. Keep the point
    // in the facing plane as the ribs roll into the crouched skid.
    const fly = pulse(t, 0.23, 0.29, 0.46, 0.59);
    const skid = pulse(t, 0.46, 0.58, 0.66, 0.76);
    const inverted = pulse(t, 0.76, 0.805, 0.814, 0.879);
    const w = a.weight * (fly + skid) + inverted;
    if (!w) return;
    const view = toChestSpace(r).multiply(localQ.setFromAxisAngle(yAxis, -yaw));
    // Carry the line through the return rotation instead of flipping
    // between opposite wrist targets as the mask passes under the hips.
    if (inverted) view.multiply(localQ.setFromAxisAngle(zAxis, p.roll + 0.26));
    const draw = a.draw ?? 0;
    const wrist = new Vector3(
      0.352 - 0.009 * skid - 0.16 * draw,
      0.068 - 0.074 * skid + 0.12 * draw,
      -0.052,
    )
      .applyQuaternion(view)
      .add(r.arm.position);
    const pole = new Vector3(-0.23, -0.47, 0.31)
      .applyQuaternion(view)
      .add(r.arm.position);
    const pitch =
      0.19 -
      0.19 * skid +
      0.83 * draw -
      0.46 * pulse(t, 0.2, 0.24, 0.255, 0.29) -
      atan2(r.tip.position.y, r.tip.position.x);
    aimWeapon(
      r,
      engine,
      wrist,
      pole,
      view.multiply(localQ.setFromAxisAngle(zAxis, pitch)),
      w,
    );
    return;
  }
  const up = a.clip === motion.rising;
  const weight = a.weight * pulse(t, 0, 0.044, 0.434, 0.54);
  const load = smooth(t / 0.18);
  if (!weight) return;
  const reach = smooth((t - (up ? 0.286 : 0.274)) / (up ? 0.114 : 0.126));
  // The elbow opens first. Keep the edge behind it until the last two frames.
  const snap = bladeSnap(t, 0.332);
  const lift = a.high * reach;
  const basis = toChestSpace(r).multiply(localQ.setFromAxisAngle(yAxis, -yaw));
  const low =
    a.intercept && "impact" in a.intercept
      ? clamp((1.32 - a.intercept.x) / 0.45)
      : 0;
  const angle = (up ? 0.13 : 0.31) + 0.36 * lift - (up ? 0.61 : 0.48) * low;
  const length = r.elbow.position.length() + r.hand.position.length() - 0.004;
  const wrist = new Vector3(
    mix(
      mix(0.2, up ? -0.258 : -0.155, load),
      length * cos(angle) - (up ? 0.063 : 0.123) * low,
      reach,
    ),
    mix(mix(-0.16, up ? -0.114 : 0.279, load), length * sin(angle), reach) +
      (up ? -0.126 : 0.15) * arc(reach),
    0.125 * load * (1 - reach) + 0.035 + (up ? 0.203 : -0.105) * arc(reach),
  )
    .applyQuaternion(basis)
    .add(r.arm.position);
  const pole = new Vector3(
    -0.25 - 0.51 * load * (1 - reach),
    -0.47,
    0.08 + 0.14 * load,
  )
    .applyQuaternion(basis)
    .add(r.arm.position);
  // Bow the edge around the wrist's path. The arc vanishes at both
  // endpoints so the same contact socket serves a cut and a riposte.
  const carry = smooth((t - 0.42) / 0.081);
  const pitch = up
    ? -0.14 - 0.6 * arc(snap) + 0.61 * snap + 0.31 * carry
    : mix(0.5, -0.15, snap) + 0.52 * arc(snap) - 0.28 * carry;
  const target = basis
    .multiply(
      localQ.setFromAxisAngle(yAxis, (up ? -PI : PI) * load * (1 - snap)),
    )
    .multiply(
      localQ.setFromAxisAngle(
        zAxis,
        mix(up ? -0.29 : 1.06, pitch, load) +
          0.32 * lift -
          atan2(r.tip.position.y, r.tip.position.x),
      ),
    );
  aimWeapon(r, engine, wrist, pole, target, weight);
}

// Interpolate the whole weapon in chest space. Independent shoulder
// and wrist blends can take opposite arcs and flip the weapon.
function aimWeapon(
  r: Rig,
  engine: RigEngine,
  wrist: Vector3,
  pole: Vector3,
  target: Quaternion,
  weight: number,
) {
  tipQ
    .copy(r.arm.quaternion)
    .multiply(r.elbow.quaternion)
    .multiply(r.hand.quaternion)
    .slerp(target, weight);
  limbIK(
    engine,
    r.arm,
    r.elbow,
    r.hand,
    identity,
    r.arm.position,
    wrist,
    pole.toArray(),
    tipQ,
    weight,
  );
  r.hand.quaternion
    .copy(r.arm.quaternion)
    .multiply(r.elbow.quaternion)
    .invert()
    .multiply(tipQ);
}

// The Oni swings a longer club than the source clip. Sweep the grip
// from behind the loaded shoulder to the flight diagonal, then let the
// iron head overtake the fist on the way down to the road constraint.
function swingKanabo(r: Rig, engine: RigEngine, a: Action, p: Stance) {
  const t = a.phase;
  const load = smooth(t / 0.165);
  const lift = smooth((t - 0.219) / 0.133);
  const cast = smooth((t - 0.438) / 0.103);
  const haul = smooth((t - 0.854) / 0.118);
  const strain = pulse(t, 0.786, 0.828, 0.839, 0.905);
  // The fist pulls back outside the knee before takeoff. The iron head
  // stays out of plane until the shoulder has started the downstroke.
  const drag = pulse(t, 0.045, 0.2, 0.32, 0.505);
  const angle =
    3.94 -
    0.69 * load -
    1.54 * lift -
    2.08 * cast -
    0.23 * strain -
    2.19 * haul;
  // Let the shaft sag as the shoulders rise. The head trails the fist
  // until the last two frames, then swings under it into the rim lock.
  const sag = pulse(t, 0.178, 0.246, 0.259, 0.342);
  const lag = pulse(t, 0.32, 0.399, 0.444, 0.519);
  const edge =
    2.13 +
    1.19 * load +
    0.39 * sag +
    0.28 * lag -
    0.91 * lift -
    0.34 * smooth((t - 0.418) / 0.065) -
    2.17 * smooth((t - 0.476) / 0.084) -
    0.41 * smooth((t - 0.56) / 0.08) +
    2.64 * smooth((t - 0.85) / 0.15);
  const basis = toChestSpace(r).multiply(
    localQ.setFromAxisAngle(yAxis, -p.yaw),
  );
  const near = r.arm.position;
  const reach =
    0.249 + 0.056 * load - 0.033 * drag - 0.065 * haul + 0.047 * lag;
  const wrist = new Vector3(
    reach * cos(angle),
    reach * sin(angle),
    0.044 + 0.132 * drag + 0.107 * lag + 0.159 * arc(haul),
  )
    .applyQuaternion(basis)
    .add(near);
  const pole = new Vector3(-0.23, -0.38, 0.61).applyQuaternion(basis).add(near);
  const frame = basis
    .multiply(
      localQ.setFromAxisAngle(
        yAxis,
        0.92 * drag + 0.37 * lag - 0.34 * haul - 0.54 * arc(haul),
      ),
    )
    .multiply(
      localQ.setFromAxisAngle(
        zAxis,
        edge - atan2(r.tip.position.y, r.tip.position.x),
      ),
    );
  readyArm(r, p);
  aimWeapon(r, engine, wrist, pole, frame, a.weight);
}

// Retarget the slam to the actual rim (each Keeper has a different length).
// Intersect the shoulder reach sphere with the pinned weapon sphere, then
// solve the elbow to that grip. The sword remains rigid in the palm.
function pinRim(
  r: Rig,
  engine: RigEngine,
  contact: NonNullable<ReturnType<typeof groundStrike.get>>,
) {
  const scale = r.root.scale.y;
  const point = new Vector3(
    r.root.position.x -
      contact.retreat +
      Math.sign(r.root.scale.x) *
        (r.root.userData.enemy === 4
          ? 0.62
          : r.root.userData.keeper === 0
            ? 1.07
            : 0.93),
    r.root.position.y - contact.altitude * scale,
    r.root.position.z,
  );
  r.root.worldToLocal(point);
  const shoulder = r.root.worldToLocal(r.arm.getWorldPosition(new Vector3()));
  const wrist = r.root.worldToLocal(r.hand.getWorldPosition(new Vector3()));
  const parent = r.hips.quaternion.clone();
  if (r.lumbar) parent.multiply(r.lumbar.quaternion);
  parent.multiply(r.torso.quaternion);
  const length = r.tip.position.length();
  if (contact.defeat) {
    // Use rig units so a giant and a smaller keeper can both reach
    // the same relative mark, regardless of the stage scale.
    point.set(length * 0.87, defeatRim(r.root.userData.keeper), 0.2);
    wrist.copy(shoulder).add(new Vector3(0.23, 0.04, 0.1));
  }
  const reach = r.elbow.position.length() + r.hand.position.length() - 0.0001;
  const distance = point.distanceTo(shoulder);
  if (!contact.defeat && r.root.userData.keeper === 0) {
    // Raise the pommel over the pinned head. The elbow clears the knee
    // while the shaft stays on a steep, readable diagonal.
    wrist
      .set(0.142, 0.24, 0.104)
      .applyAxisAngle(yAxis, r.root.rotation.y)
      .add(shoulder);
  }
  const radius = min(
    reach,
    max(0.14, wrist.distanceTo(shoulder), Math.abs(distance - length) + 0.001),
  );
  const grip = engine.solveIK(
    shoulder.toArray(),
    point.toArray(),
    wrist.toArray(),
    radius,
    length,
  );
  wrist.fromArray(grip.mid);
  tipQ.setFromUnitVectors(
    r.tip.position.clone().normalize(),
    point.sub(wrist).normalize(),
  );
  limbIK(
    engine,
    r.arm,
    r.elbow,
    r.hand,
    parent,
    shoulder,
    wrist,
    [shoulder.x - 0.24, shoulder.y - 0.59, shoulder.z + 0.56],
    tipQ,
    contact.plant,
  );
}

// The sculpt already bends the fingertips around the grip. Animate the
// proximal joints most, easing off at the distal pads to avoid doubling
// that curvature. Resolve the named bones only once per hero.
function handBones(r: Rig) {
  // A live model swap keeps the original controls and appends a new skin.
  // Bind the fingers on that skin even when the old bones are still present.
  const skin = r.root.children.at(-1);
  const source = skin?.getObjectByName("free0-0") ? skin : r.hips;
  const chain = (prefix: string) =>
    [0, 1, 2].map((i) => source.getObjectByName(prefix + i));
  return {
    skin,
    sculpt: source !== r.hips,
    fingers: [0, 1, 2, 3].map((i) => chain("free" + i + "-")),
    grip: [0, 1, 2, 3].map((i) => chain("grip" + i + "-")),
    thumb: chain("freeThumb"),
  };
}
const hands = new WeakMap<Rig, ReturnType<typeof handBones>>();
// Pose the free arm for the transition between a stride and a closed grip.
function freeGuard(r: Rig, p: Stance, action?: Action) {
  const sword = swordAction(action);
  const dash = sword?.clip === motion.dash;
  const weight = sword?.weight ?? 0;
  // Set the guard before the parry IK blends toward the hilt.
  const guard = mix(p.guard, 1, weight);
  if (!guard || action?.palm) return;
  const t = action?.phase ?? 0;
  const chamber = weight * pulse(t, 0.03, 0.16, 0.23, 0.37);
  const sweep =
    weight *
    (dash ? pulse(t, 0.18, 0.29, 0.47, 0.62) : pulse(t, 0.31, 0.42, 0.5, 0.63));
  const check = weight * pulse(t, 0.5, 0.61, 0.7, 0.91);
  // Work in the rib cage frame. The shoulder follows the turn, while
  // the forearm folds forward and slightly in across the belt.
  const upper =
    mix(p.off + p.lean, 0.18, weight) +
    0.21 * chamber +
    0.48 * sweep +
    0.27 * check;
  const bend =
    mix(p.bend, 1.25, weight) + 0.31 * chamber - 0.24 * sweep + 0.19 * check;
  // Stage damping can leave a fractional guard during the first
  // strides. Fade the shoulder roll along with the rest of the pose.
  localQ
    .setFromAxisAngle(zAxis, upper)
    .multiply(lowerQ.setFromAxisAngle(xAxis, 0.12 + 0.14 * chamber))
    .multiply(lowerQ.setFromAxisAngle(yAxis, -0.61 + 0.28 * weight));
  r.offArm.quaternion.slerp(localQ, guard);
  r.offElbow.quaternion.slerp(localQ.setFromAxisAngle(zAxis, bend), guard);
  r.offHand.quaternion.slerp(
    localQ.setFromAxisAngle(zAxis, 0.16 - 0.09 * sweep),
    guard,
  );
}

// Hold the katana just below the sternum. Work in rib space so breathing
// carries both palms together. Release into the clip before the blade turns.
function middleGuard(r: Rig, engine: RigEngine, p: Stance) {
  // Let the elbow hang below the hilt. Lift from the same two-handed
  // grip when the previous cross-cut has already opened the chest.
  const near = r.arm.position;
  const high = max(0, p.link),
    low = max(0, -p.link);
  const wrist = new Vector3(
    0.266 - 0.036 * high - 0.041 * low - 0.26 * p.guardLift,
    -0.105 + 0.266 * high - 0.018 * low + p.guardLift,
    -0.163 + 0.041 * high,
  ).add(near);
  tipQ
    .setFromAxisAngle(yAxis, p.sweep)
    .multiply(localQ.setFromAxisAngle(zAxis, p.blade + p.lean))
    .multiply(localQ.setFromAxisAngle(xAxis, 0.27));
  limbIK(
    engine,
    r.arm,
    r.elbow,
    r.hand,
    identity,
    near,
    wrist,
    [near.x - 0.25, near.y - 0.23, near.z + 0.51],
    tipQ,
    p.guard,
  );
}

function seatPommel(
  r: Rig,
  engine: RigEngine,
  weight: number,
  sculpt: boolean,
  cut?: Action,
) {
  const frame = r.arm.quaternion.clone().multiply(r.elbow.quaternion);
  const wrist = r.elbow.position
    .clone()
    .applyQuaternion(r.arm.quaternion)
    .add(r.arm.position)
    .add(delta.copy(r.hand.position).applyQuaternion(frame));
  frame.multiply(r.hand.quaternion);
  // The Blender hilt runs through the fist below the wrist joint. The
  // procedural sword has a curved tip and its handle sits on the joint.
  const socket = r.weapon.getObjectByName("supportGrip");
  if (sculpt && socket) delta.copy(socket.position);
  else if (sculpt) delta.set(-0.094, -0.024, 0.036);
  else delta.set(-0.078, 0, 0);
  const spacing = delta.clone().applyQuaternion(frame);
  const blade = frame.clone();
  frame.multiply(localQ.setFromAxisAngle(xAxis, -0.32 - 0.27 * weight));
  const palm = sculpt
    ? delta.set(0, -0.037, -0.023)
    : delta.set(0, -0.036, 0.015);
  spacing.sub(palm.applyQuaternion(frame));
  const far = r.offArm.position;
  if (cut) {
    // Fit the rigid handle between both arms. Pull the front wrist in
    // when the far palm would have to leave the pommel to reach it.
    const near = r.arm.position;
    const center = far.clone().sub(spacing);
    const front = r.elbow.position.length() + r.hand.position.length() - 0.003;
    const back =
      r.offElbow.position.length() + r.offHand.position.length() - 0.003;
    // The rising pommel passes close to the far socket. Guide it in
    // front of the ribs so the support elbow never flips across its pole.
    if (cut.clip === motion.rising) {
      const clear = pulse(cut.phase, 0.42, 0.469, 0.525, 0.62);
      wrist.x = mix(
        wrist.x,
        max(wrist.x, center.x + 0.143),
        clear * cut.weight,
      );
    }
    // Aim through the projected breastplate. The support hand can
    // pull the wrist back, so refit the rigid pair after each correction.
    const hit = cut.intercept;
    const guard = cut.clip === motion.guard;
    const aim = !hit
      ? 0
      : "weight" in hit
        ? hit.weight
        : pulse(cut.phase, 0.386, 0.42, 0.427, 0.498);
    const view = aim && r.torso.getWorldQuaternion(new Quaternion()).invert();
    const angle = (14 * PI) / 180;
    // Carry the bracer above the loaded knee while the sword comes
    // back. Use the solved knee so haste and a late plant agree.
    if (cut.landing) {
      const knee = r.offKnee.getWorldPosition(new Vector3());
      const grip = delta.copy(wrist).applyMatrix4(r.torso.matrixWorld);
      const lift =
        (knee.y - grip.y) * cos(angle) - (knee.z - grip.z) * sin(angle);
      const up = midpoint
        .set(0, cos(angle), -sin(angle))
        .applyQuaternion(r.torso.getWorldQuaternion(localQ).invert());
      wrist.addScaledVector(
        up,
        cut.landing * max(0, 0.16 + lift / r.root.scale.y),
      );
    }
    // Three refits should spend one blend weight in total.
    const correction = aim ? 1 - Math.cbrt(1 - aim) : 0;
    if (view && hit) {
      // Leave a blade's width beyond the tsuba at close range. Drop the
      // guarding fist under the incoming line to cross steel at a steep angle.
      const grip = delta.copy(wrist).applyMatrix4(r.torso.matrixWorld);
      const size = r.root.scale.y;
      const dx = hit.x - grip.x;
      const spread = "overhead" in hit && hit.overhead ? 0.134 : 0.031;
      const pull = guard ? dx + spread * size : min(0, dx - 0.14 * size);
      const lower = guard
        ? (grip.z * sin(angle) - hit.y) / cos(angle) - grip.y - 0.23 * size
        : 0;
      wrist.addScaledVector(
        midpoint.set(pull, lower, 0).applyQuaternion(view),
        aim / size,
      );
    }
    for (let i = 0; i < 4; i++) {
      if (i && view && hit) {
        const grip = delta.copy(wrist).applyMatrix4(r.torso.matrixWorld);
        const dx = guard ? hit.x - grip.x : max(0.055, hit.x - grip.x);
        const dy = (grip.z * sin(angle) - hit.y) / cos(angle) - grip.y;
        const target = midpoint
          .set(dx, guard ? max(0.105 * r.root.scale.y, dy) : dy, 0)
          .normalize()
          .applyQuaternion(view);
        const ray = delta
          .copy(r.tip.position)
          .normalize()
          .applyQuaternion(blade);
        localQ.setFromUnitVectors(ray, target);
        tipQ.identity().slerp(localQ, correction);
        blade.premultiply(tipQ);
        frame.premultiply(tipQ);
        spacing.applyQuaternion(tipQ);
        center.copy(far).sub(spacing);
      }
      wrist.sub(near).clampLength(0.121, front).add(near);
      wrist.sub(center).clampLength(0.121, back).add(center);
    }
    const pole = r.elbow.position
      .clone()
      .applyQuaternion(r.arm.quaternion)
      .add(near);
    if (cut.landing)
      pole.addScaledVector(
        delta
          .set(-0.09, 0.04, 0.24)
          .applyQuaternion(r.torso.getWorldQuaternion(localQ).invert()),
        cut.landing,
      );
    limbIK(
      engine,
      r.arm,
      r.elbow,
      r.hand,
      identity,
      near,
      wrist,
      pole.toArray(),
      blade,
    );
    shareTwist(r.elbow, r.hand);
  }
  wrist.add(spacing);
  limbIK(
    engine,
    r.offArm,
    r.offElbow,
    r.offHand,
    identity,
    far,
    wrist,
    [far.x - 0.51, far.y - 0.45, far.z - 0.18 - 0.34 * (cut?.weight ?? 0)],
    frame,
    weight,
  );
  shareTwist(r.offElbow, r.offHand);
}

function articulateHands(r: Rig, p: Stance, grip: number, action?: Action) {
  let bones = hands.get(r);
  if (!bones || bones.skin !== r.root.children.at(-1)) {
    bones = handBones(r);
    hands.set(r, bones);
  }
  const open = clamp(p.open);
  const tension =
    action?.clip === motion.guard
      ? 1
      : action
        ? action.weight * pulse(action.phase, 0.1, 0.32, 0.52, 0.81)
        : 0;
  const curl = (1 - open) * (0.91 + 0.27 * p.guard + 0.21 * tension);
  // Resting wrist deviates toward the little finger. Rust already
  // supplies that deviation for the fully retargeted combat poses.
  const rest = 1 - (action?.weight ?? 0);
  r.offHand.rotateX(-0.12 * rest);
  r.offHand.rotateZ(-0.21 * rest * (1 - p.guard));
  r.offHand.rotateY(-0.48 + 0.31 * open + 0.58 * p.guard);
  for (const [i, [root, middle, tip]] of bones.fingers.entries()) {
    if (!root || !middle || !tip) continue;
    // The two ulnar fingers are already curled in the bind mesh.
    const hook = mix(
      curl * (0.39 + i * 0.098),
      [0.46, 0.48, 0.31, 0.04][i],
      grip,
    );
    root.rotation.set(
      -hook,
      (i - 1.5) * 0.043,
      (i - 1.5) * 0.109 * curl * (1 - grip),
    );
    middle.rotation.x = mix(-0.71 * hook + 0.18 * open, -0.86 + 0.09 * i, grip);
    tip.rotation.x = mix(0.29 * hook + 0.21 * open, -0.48, grip);
    const [base, pad] = bones.grip[i];
    if (base && pad) {
      base.rotation.x = -0.028 * tension;
      pad.rotation.x = -(0.02 + i * 0.014) * tension;
    }
  }
  const [root, middle, tip] = bones.thumb;
  if (root && middle && tip) {
    root.rotation.set(
      0.21 * curl,
      mix(-0.35 * curl, 0.29, grip),
      mix(-0.59 * curl, -0.22, grip),
    );
    middle.rotation.set(-0.52 * grip, -0.14 * curl, -0.39 * curl);
    tip.rotation.z = -0.21 * curl;
  }
  return bones.sculpt;
}

// Roll around the forearm's long axis without changing either the wrist
// position or the shaft frame. The product y*w stays continuous over a
// quaternion sign change and vanishes at the swing singularity.
const xAxis = new Vector3(1, 0, 0),
  yAxis = new Vector3(0, 1, 0);
function shareTwist(elbow: Rig["elbow"], hand: Rig["hand"]) {
  const q = hand.quaternion;
  const twist = localQ.setFromAxisAngle(yAxis, 1.26 * q.y * q.w);
  elbow.quaternion.multiply(twist);
  q.premultiply(twist.invert());
}

// Solve in chest space, after all edge pitch and ground corrections.
// Translate the second reach sphere by the distance between the hands.
// Both arms can then reach any primary wrist in their intersection.
function supportOdachi(
  r: Rig,
  engine: RigEngine,
  yaw: number,
  guard: number,
  recoil: ReturnType<typeof recoils.get>,
  sample: Handle,
  contact?: ReturnType<typeof groundStrike.get>,
  action?: Action,
) {
  const t = action?.phase ?? 0;
  const weight = (action?.weight ?? 0) * (1 - (recoil?.weight ?? 0));
  const chamber = weight * pulse(t, 0, 0.067, 0.37, 0.42);
  const cock = pulse(t, 0.096, 0.246, 0.246, 0.362);
  const strike = weight * pulse(t, 0.35, 0.42, 0.455, 0.54);
  const drag = weight * pulse(t, 0.435, 0.54, 0.62, 0.84);
  const near = r.arm.position,
    far = r.offArm.position;
  const frame = r.arm.quaternion.clone().multiply(r.elbow.quaternion);
  const wrist = r.elbow.position
    .clone()
    .applyQuaternion(r.arm.quaternion)
    .add(near)
    .add(delta.copy(r.hand.position).applyQuaternion(frame));
  frame.multiply(r.hand.quaternion);
  if (chamber) {
    // Aim from the midpoint of the shoulder line in camera space.
    // Carry the tsuba beyond the visor before lifting. Both hands
    // stay on the same side of the crest as the belt turns underneath.
    // Pull low across the belt, circle up outside the mask, then lead
    // with the pommel while the point is still falling behind the crown.
    const low = pulse(t, 0, 0.066, 0.066, 0.157);
    const raise = smooth((t - 0.056) / 0.148);
    const draw = smooth((t - 0.15) / 0.137);
    const throwArm = smooth((t - 0.246) / 0.104);
    const lag = pulse(t, 0.195, 0.298, 0.298, 0.36);
    const view = toChestSpace(r).multiply(localQ.setFromAxisAngle(yAxis, -yaw));
    const goal = new Vector3(
      0.32 - 0.185 * low - 0.204 * cock + 0.089 * throwArm,
      -0.146 + 0.308 * raise + 0.206 * draw - 0.157 * throwArm,
      0.051 + 0.145 * low + 0.074 * cock + 0.052 * lag,
    )
      .applyQuaternion(view)
      .add(midpoint.lerpVectors(near, far, 0.5));
    wrist.lerp(goal, chamber);
    const pitch =
      -0.26 + 1.68 * raise + 0.8 * draw + 0.39 * lag + (action?.tremor ?? 0);
    // Cant the returning edge outboard of the kabuto as it passes vertical.
    view.multiply(localQ.setFromAxisAngle(yAxis, 0.42 * (cock - low)));
    frame.slerp(view.multiply(localQ.setFromAxisAngle(zAxis, pitch)), chamber);
  }
  // Drive both fists past the visor, then let the point trail the
  // rising breastplate. Solve both arms around the same edge line.
  const intercept = weight * pulse(t, 0.302, 0.356, 0.49, 0.55);
  const haul =
    weight * pulse(t, 0.48, 0.55, 0.805, 0.95) * (1 - (contact?.plant ?? 0));
  if (intercept || haul) {
    const view = toChestSpace(r).multiply(localQ.setFromAxisAngle(yAxis, -yaw));
    const lift = smooth((t - 0.722) / 0.176);
    // Carry the hilt past the brow while the point hangs behind. Keep
    // one continuous arc through the check and into the road pin.
    const hands = smooth((t - 0.314) / 0.092);
    const edge = bladeSnap(t, 0.336);
    const pass = smooth((t - 0.42) / 0.114);
    const goal = new Vector3(
      0.346 - 0.047 * (1 - hands) + 0.039 * arc(hands) - 0.128 * lift,
      0.068 + 0.143 * (1 - hands) - 0.124 * pass - 0.082 * haul,
      0.016 + 0.152 * (1 - hands),
    )
      .applyQuaternion(view)
      .add(midpoint.lerpVectors(near, far, 0.5));
    const guide = max(intercept, haul);
    wrist.lerp(goal, guide);
    const pitch =
      mix(2.24, -0.085, edge) -
      0.48 * pass +
      0.35 * lift +
      0.62 * (action?.deflect ?? 0);
    view.multiply(
      localQ.setFromAxisAngle(
        zAxis,
        pitch - atan2(r.tip.position.y, r.tip.position.x),
      ),
    );
    frame.slerp(view, guide);
  }
  if (action?.sweep) {
    const amount = weight * action.sweep;
    const turn = smooth((t - 0.279) / 0.119);
    const view = toChestSpace(r).multiply(localQ.setFromAxisAngle(yAxis, -yaw));
    const goal = new Vector3(
      mix(-0.138, 0.346, turn),
      0.065 - 0.084 * arc(turn),
      0.016 + 0.309 * (1 - turn),
    )
      .applyQuaternion(view)
      .add(midpoint.lerpVectors(near, far, 0.5));
    wrist.lerp(goal, amount);
    // Lag the point behind the wrists until the blade passes broadside.
    const edge = bladeSnap(t, 0.33);
    const pass = smooth((t - 0.42) / 0.09);
    view.multiply(
      localQ.setFromAxisAngle(yAxis, -2.81 * (1 - edge) + 0.48 * pass),
    );
    view.multiply(
      localQ.setFromAxisAngle(
        zAxis,
        0.36 * (1 - edge) +
          0.62 * (action.deflect ?? 0) -
          atan2(r.tip.position.y, r.tip.position.x),
      ),
    );
    frame.slerp(view, amount);
  }
  // Turn the flaming edge out of the crest's silhouette on launch.
  // Roll both gauntlets together as the pommel hand pulls through.
  frame.multiply(
    localQ.setFromAxisAngle(
      xAxis,
      -(0.67 + 0.67 * smooth((t - 0.305) / 0.052)) * chamber +
        0.54 * strike -
        0.36 * drag,
    ),
  );
  // Blow the elbows apart around the rigid hilt. Transfer the sampled
  // wrist from the midpoint of the two shoulders, outside the visor.
  const flare = recoil
    ? recoil.weight * pulse(recoil.phase, 0.025, 0.14, 0.36, 0.65)
    : 0;
  if (recoil) {
    const view = toChestSpace(r).multiply(localQ.setFromAxisAngle(yAxis, -yaw));
    const goal = new Vector3().fromArray(sample.positions, bone.hand * 3);
    for (const id of [bone.arm, bone.offArm])
      goal.addScaledVector(delta.fromArray(sample.positions, id * 3), -0.5);
    // Collapse the shared grip toward the plate before the ribs yield.
    goal.x -= 0.087 * recoil.snap;
    goal.y -= 0.056 * recoil.snap + 0.105 * recoil.drag;
    goal.applyQuaternion(view).add(midpoint.lerpVectors(near, far, 0.5));
    wrist.lerp(goal, recoil.weight);
    const lead = 1 - smooth(recoil.phase / 0.1);
    const deflect = recoil.weight * (1 + lead * (1 - recoil.weight));
    frame.slerp(
      view
        .multiply(
          localQ.setFromAxisAngle(
            zAxis,
            0.34 * recoil.snap - 0.71 * recoil.drag,
          ),
        )
        .multiply(localQ.fromArray(sample.rotations, bone.weapon * 4)),
      deflect,
    );
  }
  const primary = r.weapon.getObjectByName("primaryGrip");
  const support = r.weapon.getObjectByName("supportGrip");
  const span = Math.abs(
    (primary?.position.x ?? 0) - (support?.position.x ?? -0.148),
  );
  const spacing = new Vector3(span, 0, 0).applyQuaternion(frame);
  const center = new Vector3();
  const reach = r.elbow.position.length() + r.hand.position.length() - 0.004;
  const rearReach =
    r.offElbow.position.length() + r.offHand.position.length() - 0.006;
  // The off-hand gauntlet needs clearance over the breastplate on the
  // low guard. Move the pair as a unit before constraining their reach.
  const chest =
    1 - smooth((Math.abs(wrist.y - spacing.y - near.y) - 0.13) / 0.12);
  // Above the visor the wrist can pass behind the local shoulder as
  // the chest turns. Keep the low-guard stop out of that overhead arc.
  wrist.x = mix(
    max(wrist.x, spacing.x + chest * 0.138 * (1 - flare)),
    wrist.x,
    chamber,
  );
  function fit() {
    spacing.set(span, 0, 0).applyQuaternion(frame);
    center.copy(far).add(spacing);
    // Leave space for the bracer when the sword passes the far shoulder.
    wrist.sub(center).clampLength(0.11, rearReach).add(center);
    const radius = wrist.distanceTo(near);
    if (radius > reach || radius < 0.11) {
      const front = radius < 0.11 ? 0.11 : reach;
      wrist.sub(near).setLength(front).add(near);
      const d = wrist.distanceTo(center);
      if (d > rearReach || d < 0.11) {
        const solve = engine.solveIK(
          near.toArray(),
          center.toArray(),
          wrist.toArray(),
          front,
          d < 0.11 ? 0.11 : rearReach,
        );
        wrist.fromArray(solve.mid);
      }
    }
  }
  fit();
  // The odachi extends well past the impact lane. Pin its point beyond
  // the target, rotating the whole grip around it to satisfy both arms.
  const plant = contact?.plant ?? 0;
  const scale = r.root.scale.y;
  const floor = -(contact?.altitude ?? 0) * scale + (1 - plant) * 0.025 * scale;
  if (contact && plant) {
    // The road projection and free swing use different wrist paths.
    // Blend the solved grip back to its free arc before the pin expires.
    const freeFrame = lowerQ.copy(frame);
    const freeWrist = lowerDir.copy(wrist);
    const pin = r.torso.localToWorld(
      r.tip.position.clone().applyQuaternion(frame).add(wrist),
    );
    pin.y = max(pin.y, r.root.position.y + floor);
    pin.lerp(
      new Vector3(
        r.root.position.x -
          contact.retreat +
          (contact.defeat ? 0.94 : 1.23) * r.root.scale.x,
        r.root.position.y - contact.altitude * scale,
        r.root.position.z,
      ),
      plant,
    );
    r.torso.worldToLocal(pin);
    // On the club clip the shorter hilt path can pass through the
    // Lord's shoulder. Guide the longer odachi in front of the breastplate
    // before fitting the two reaches around the pinned tip.
    if (!action) wrist.lerp(delta.set(0.29, 0.155, -0.035), plant);
    const aim = pin.clone().sub(wrist);
    const blade = r.tip.position.clone().applyQuaternion(frame);
    frame.premultiply(
      localQ.setFromUnitVectors(blade.normalize(), aim.normalize()),
    );
    const support = r.tip.position.clone().add(new Vector3(span, 0, 0));
    // Each constraint is a spherical cap on the rotation of the
    // weapon. Project the more restrictive support wrist first.
    for (let pass = 0; pass < 4; pass++) {
      const rear = pass % 2 === 0;
      const origin = rear ? far : near;
      const length = rear ? rearReach : reach;
      const ray = delta
        .copy(rear ? support : r.tip.position)
        .applyQuaternion(frame);
      const goal = midpoint.copy(pin).sub(ray);
      if (goal.distanceTo(origin) <= length) continue;
      const joint = engine.solveIK(
        origin.toArray(),
        pin.toArray(),
        goal.toArray(),
        length,
        ray.length(),
      );
      goal.fromArray(joint.mid).sub(pin).negate().normalize();
      frame.premultiply(localQ.setFromUnitVectors(ray.normalize(), goal));
    }
    wrist.copy(pin).sub(delta.copy(r.tip.position).applyQuaternion(frame));
    const release = 1 - smooth(plant / 0.5);
    frame.slerp(freeFrame, release);
    wrist.lerp(freeWrist, release);
    fit();
  }
  // Swing around the wrists on low casts. Preserve the blade length
  // and roll, even when the point is almost vertically below the grip.
  const parent = upperQ.copy(r.hips.quaternion);
  if (r.lumbar) parent.multiply(r.lumbar.quaternion);
  const up = yAxis
    .clone()
    .applyQuaternion(parent.multiply(r.torso.quaternion).invert());
  const blade = new Vector3();
  for (let i = 0; i < 4; i++) {
    blade.copy(r.tip.position).applyQuaternion(frame);
    const y = blade.dot(up);
    const height = r.torso.localToWorld(delta.copy(wrist)).y;
    const limit = (r.root.position.y + floor - height) / scale;
    if (y >= limit - 0.00001) break;
    const aim = delta
      .copy(blade)
      .addScaledVector(up, -y)
      .setLength(Math.sqrt(max(0, blade.lengthSq() - limit * limit)))
      .addScaledVector(up, limit);
    frame.premultiply(
      localQ.setFromUnitVectors(blade.normalize(), aim.normalize()),
    );
    fit();
  }
  limbIK(
    engine,
    r.arm,
    r.elbow,
    r.hand,
    identity,
    near,
    wrist,
    [
      near.x - 0.29 + 0.52 * chamber,
      near.y -
        0.46 +
        (0.15 + 0.54 * cock) * chamber -
        0.22 * drag +
        0.61 * flare,
      near.z +
        0.67 -
        0.42 * guard +
        (0.24 + 0.4 * cock) * chamber +
        0.26 * strike +
        0.57 * flare,
    ],
    frame,
  );
  limbIK(
    engine,
    r.offArm,
    r.offElbow,
    r.offHand,
    identity,
    far,
    wrist.sub(spacing),
    [
      // Lift the support elbow clear of the near bracer in low guard.
      // Arc forward between guards to avoid crossing the wrist axis.
      far.x - 0.37 + 0.215 * guard + 2.4 * guard * (1 - guard) - 0.18 * strike,
      far.y - 0.68 + 0.47 * guard + 0.19 * chamber + 0.19 * drag + 0.55 * flare,
      far.z -
        0.24 -
        0.19 * guard -
        0.1 * drag -
        0.65 * flare -
        0.55 * cock * chamber,
    ],
    frame,
  );
  shareTwist(r.offElbow, r.offHand);
}

function toChestSpace(r: Rig) {
  upperQ.copy(r.hips.quaternion);
  if (r.lumbar) upperQ.multiply(r.lumbar.quaternion);
  return upperQ.multiply(r.torso.quaternion).invert();
}

function forwardPitch(rotation: Quaternion, yaw: number) {
  const up = delta.copy(yAxis).applyQuaternion(rotation);
  return atan2(up.x * cos(yaw) + up.z * sin(yaw), up.y);
}

// Split the turn about the actor's vertical, before the spine pitches.
// The shoulders carry the wrists forward, but the sword keeps its attack
// line as the chest passes through it. Spot the target with the head.
function accent(r: Rig, a: Action, yaw: number) {
  const w = a.weight;
  r.hips.rotateY(a.pelvis * w);
  (r.lumbar ?? r.torso).quaternion.premultiply(
    localQ.setFromAxisAngle(yAxis, (a.twist - a.pelvis) * w),
  );
  const vertical = delta.copy(yAxis).applyQuaternion(toChestSpace(r));
  (r.neck ?? r.head).quaternion.premultiply(
    localQ.setFromAxisAngle(vertical, ((a.headLag ?? 0) - 0.8 * a.twist) * w),
  );
  r.arm.quaternion.premultiply(localQ.setFromAxisAngle(vertical, -a.twist * w));
  if (a.extend) {
    // Split the change evenly between shoulder and wrist. Both rotate
    // around the elbow axis, preserving the orientation of the steel.
    const flexion = r.elbow.quaternion.angleTo(identity);
    const next = max(0.075, min(2.52, flexion * (1 - 0.92 * a.extend * w)));
    localQ.setFromAxisAngle(zAxis, (flexion - next) / 2);
    r.arm.quaternion.multiply(localQ);
    r.hand.quaternion.premultiply(localQ);
    r.elbow.quaternion.setFromAxisAngle(zAxis, next);
  }
  if (a.edgeYaw) {
    lowerQ.copy(r.arm.quaternion).multiply(r.elbow.quaternion).invert();
    r.hand.quaternion.premultiply(
      localQ.setFromAxisAngle(vertical.applyQuaternion(lowerQ), a.edgeYaw * w),
    );
  }
  r.torso.rotateZ(-a.lean * w);
  r.torso.rotateX(a.bank * w);
  // Pitch along the line of travel even when the chest is turned into
  // depth. Let the shoulder travel with the spine and keep the gaze level.
  if (a.pitch) {
    const axis = delta
      .set(-sin(yaw), 0, cos(yaw))
      .applyQuaternion(toChestSpace(r));
    r.torso.rotateOnAxis(axis, -a.pitch * w);
    (r.neck ?? r.head).quaternion.premultiply(
      localQ.setFromAxisAngle(axis, 0.72 * a.pitch * w),
    );
    r.arm.quaternion.premultiply(
      localQ.setFromAxisAngle(axis, 0.78 * a.pitch * w),
    );
  }
  if (r.root.userData.keeper === 0 && a.clip === motion.slam) {
    // Under this much twist a local bank can raise the loaded shoulder.
    // Tip the shoulder line against gravity, keeping the head on target.
    const drag = pulse(a.phase, 0.035, 0.15, 0.24, 0.337);
    const arch = pulse(a.phase, 0.246, 0.36, 0.441, 0.506);
    const up = delta.copy(yAxis).applyQuaternion(toChestSpace(r));
    const slope = Math.asin(max(-1, min(1, up.z)));
    const crush = pulse(a.phase, 0.515, 0.593, 0.68, 0.75);
    const pull = pulse(a.phase, 0.737, 0.79, 0.831, 0.904);
    // The shaft trails the downswing. Let the near shoulder keep
    // dropping after the rim stops, then dip again on the failed pull.
    const yieldShoulder = pulse(a.phase, 0.56, 0.64, 0.65, 0.731);
    const tilt =
      (-0.96 - slope) * drag +
      (0.67 - slope) * arch +
      (-0.49 - 0.42 * yieldShoulder - slope) * crush +
      (-0.82 - slope) * pull;
    if (tilt && Math.abs(up.z) < 0.999) {
      const axis = midpoint.crossVectors(zAxis, up).normalize();
      r.torso.rotateOnAxis(axis, tilt * w);
      (r.neck ?? r.head).quaternion.premultiply(
        localQ.setFromAxisAngle(axis, -0.72 * tilt * w),
      );
    }
  }
  r.hand.rotateZ(a.lag * w);
  if (a.palm) {
    const { elevation, reach } = a.palm;
    // Turn the palm out of depth and point it down the spell's line.
    const horizontal = cos(elevation);
    delta
      .set(horizontal * cos(yaw), sin(elevation), horizontal * sin(yaw))
      .applyQuaternion(toChestSpace(r));
    midpoint.copy(down).applyQuaternion(r.offArm.quaternion);
    localQ.setFromUnitVectors(midpoint, delta);
    r.offArm.quaternion.premultiply(lowerQ.identity().slerp(localQ, reach));
    r.offElbow.quaternion.slerp(localQ.setFromAxisAngle(zAxis, 0.15), reach);
  } else if (
    r.root.userData.keeper !== undefined ||
    r.root.userData.enemy !== undefined
  ) {
    if (!swordAction(a)) return;
    // Sweep the free arm around the ribs. The clip's wrist crosses the
    // shoulder during this pass, where the IK elbow can switch sides.
    const dash = a.clip === motion.dash;
    const sweep =
      w *
      (dash
        ? pulse(a.phase, 0.14, 0.22, 0.46, 0.6)
        : a.clip === motion.spin
          ? pulse(a.phase, 0.31, 0.36, 0.49, 0.67)
          : pulse(a.phase, 0.21, 0.32, 0.49, 0.67));
    if (sweep) {
      const drive = smooth(
        dash ? (a.phase - 0.19) / 0.1 : (a.phase - 0.3) / 0.12,
      );
      localQ
        .setFromAxisAngle(xAxis, 0.34 + 0.49 * sin(PI * drive))
        .multiply(
          lowerQ.setFromAxisAngle(
            zAxis,
            mix(1.12, dash ? -0.53 : -0.38, drive),
          ),
        );
      r.offArm.quaternion.slerp(localQ, sweep);
      r.offElbow.quaternion.slerp(
        localQ.setFromAxisAngle(zAxis, 1.18 - 0.34 * drive),
        sweep,
      );
      r.offHand.quaternion.slerp(identity, sweep);
    }
  }
}

function readyArm(r: Rig, p: Stance) {
  r.arm.rotation.set(-p.spread, 0, p.arm + p.lean, "ZXY");
  r.elbow.rotation.set(0, 0, p.elbow);
  r.hand.rotation.set(0, p.sweep, p.blade - p.arm - p.elbow, "ZYX");
}

// The shoulder sockets share the chest bone on both hero skeletons.
// Advance the leading socket around the spine and preserve the gaze
// and arm directions before fitting the two hands to the katana.
function turnShoulders(r: Rig, angle: number) {
  if (!angle) return;
  const vertical = delta.copy(yAxis).applyQuaternion(toChestSpace(r));
  localQ.setFromAxisAngle(vertical, angle);
  r.torso.quaternion.multiply(localQ);
  localQ.invert();
  (r.neck ?? r.head).quaternion.premultiply(localQ);
  r.arm.quaternion.premultiply(localQ);
  r.offArm.quaternion.premultiply(localQ);
}

export function applyStance(
  r: Rig,
  p: Stance,
  time: number,
  sampler = samplers.get(p) ?? defaultMotion(),
  tremor = 0,
) {
  const action = actions.get(p);
  let sample = sampler.sample(action?.clip ?? motion.ready, action?.phase ?? 0);
  const weight = action?.weight ?? 0;
  // Hero travel arrives in stage units. Keeper steps are normalized
  // by the displayed height in monsterStance.
  const { keeper, enemy } = r.root.userData;
  const hero = keeper === undefined && enemy === undefined;
  // Read the absolute boot yaw before the recoil reuses the scratch palette.
  const boot = bone.foot * 4;
  const pivot =
    hero || keeper === 2
      ? 2 *
        atan2(sample.rotations[boot + 1], sample.rotations[boot + 3]) *
        weight
      : 0;
  const travel =
    (groundTravel.get(p) ?? 0) / (hero ? r.root.scale.y * r.height : 1);
  const contact = groundStrike.get(p);
  const back = (contact?.retreat ?? 0) / r.root.scale.y;
  const advance = travel * cos(p.yaw);
  // The odachi has a single grounded weight transfer under the raised arms.
  const executioner = action?.clip === motion.odachi;
  let transfer = executioner
    ? p.shift
    : mix(
        max(-0.113, min(0.113, p.shift + advance)),
        sample.positions[0] + (action?.shift ?? 0),
        weight,
      );
  const sink = 0.53 - sample.positions[1] + (action?.sink ?? 0);
  if (action?.center)
    transfer = mix(transfer, (p.left + p.right) / 2, action.center * weight);
  const seat = action?.seat;
  let drop = executioner
    ? p.crouch
    : mix(p.crouch, seat ? mix(sink, seat.depth, seat.weight) : sink, weight);
  r.hips.position.set(
    transfer - advance + back * cos(p.yaw),
    0,
    (back - travel) * sin(p.yaw) + p.sway,
  );
  // Only the return somersault rotates the whole leg frame. At launch
  // even a subpixel toe lift must leave the rear pivot in road space.
  const roll = action?.vault ? 0 : p.roll;
  r.hips.rotation.set(0, p.pelvis, roll, "ZYX");
  if (weight) {
    localQ
      .setFromAxisAngle(zAxis, roll)
      .multiply(upperQ.fromArray(sample.rotations, 0));
    r.hips.quaternion.slerp(localQ, weight);
  }
  r.lumbar?.quaternion.identity();
  r.neck?.quaternion.identity();
  r.torso.rotation.set(p.bank, p.twist, -p.lean, "ZYX");
  if (r.lumbar && p.stream && !action) {
    // Carry the forward pitch through the belt and lumbar joints.
    // The knees are solved below against the tilted hip sockets.
    const pitch = 0.93 * p.lean * p.stream;
    const axis = delta.set(-sin(p.yaw), 0, cos(p.yaw));
    r.hips.quaternion.premultiply(localQ.setFromAxisAngle(axis, -pitch));
    r.torso.rotation.z += pitch;
  }
  r.head.rotation.set(
    -p.bank * 0.72,
    -p.twist * 0.72 - 0.11 + p.headTurn,
    p.lean * 0.69 + p.look + p.tilt,
  );
  readyArm(r, p);
  r.offArm.rotation.set(
    p.spread + 0.102 * p.impact,
    0,
    p.off + p.lean - 0.21 * p.impact,
    "ZXY",
  );
  r.offElbow.rotation.set(0, 0, p.bend);
  r.offHand.rotation.set(-0.41 * p.open, 0, 0.34 * p.open);
  r.weapon.quaternion.identity();
  // Set odachi pitch in chest space so drawing the elbow inward does
  // not roll the pommel through the breastplate.
  if (keeper === 2)
    r.hand.quaternion
      .copy(r.arm.quaternion)
      .multiply(r.elbow.quaternion)
      .invert()
      .multiply(localQ.setFromAxisAngle(yAxis, p.sweep))
      .multiply(localQ.setFromAxisAngle(zAxis, p.blade + p.lean));
  if (hero && p.guard) middleGuard(r, sampler.engine, p);
  if (action && weight) {
    retarget(r, sample.rotations, action);
    accent(r, action, p.yaw);
  }
  // The scratch handle is reused. Consume the attack palette completely
  // before sampling the interruption, including on a frozen contact.
  const recoil = recoils.get(p);
  if (recoil) {
    sample = sampler.sample(brokenGuard, recoil.phase);
    const shock = pulse(recoil.phase, 0, 0.105, 0.154, 0.32);
    const catchStep = pulse(recoil.phase, 0.65, 0.78, 0.82, 1);
    // Hold the belt under the first guard check. Let the breastplate
    // retreat before the legs absorb the horizontal skid.
    const yieldHip = smooth((recoil.phase - 0.087) / 0.26);
    const seat = pulse(recoil.phase, 0.166, 0.349, 0.428, 0.61);
    const drift = sample.positions[0] - 0.062 * seat + 0.03 * catchStep;
    const dx = (mix(-0.042, drift, yieldHip) - transfer) * recoil.weight;
    transfer += dx;
    r.hips.position.x += dx;
    const absorb =
      0.53 - sample.positions[1] + 0.094 * seat - 0.017 * catchStep;
    drop = mix(drop, mix(0.135, absorb, yieldHip), recoil.weight);
    r.hips.quaternion.slerp(localQ.fromArray(sample.rotations), recoil.weight);
    retarget(r, sample.rotations, { clip: brokenGuard, weight: recoil.weight });
    // Buckle under the leading plate, then catch on the other shoulder.
    // The shared hilt is fitted after this interruption.
    r.torso.rotateX((0.31 * shock - 0.24 * catchStep) * recoil.weight);
    const skid = pulse(recoil.phase, 0.094, 0.27, 0.39, 0.65);
    const swing = pulse(recoil.phase, 0.21, 0.414, 0.49, 0.77);
    r.hips.rotateY(-0.37 * skid * recoil.weight);
    r.torso.rotateY(
      (0.31 * skid - 0.26 * shock - 0.39 * swing) * recoil.weight,
    );
    r.head.rotateY(0.28 * swing * recoil.weight);
    r.head.rotateZ((0.53 * recoil.snap - 0.19 * recoil.arch) * recoil.weight);
    const axis = delta
      .set(-sin(p.yaw), 0, cos(p.yaw))
      .applyQuaternion(toChestSpace(r));
    const retreat = pulse(recoil.phase, 0.068, 0.161, 0.192, 0.305);
    r.torso.rotateOnAxis(
      axis,
      (0.25 * recoil.arch +
        0.21 * retreat +
        0.24 * recoil.snap * (1 - recoil.arch) -
        0.22 * recoil.drag) *
        recoil.weight,
    );
  }
  const cut = hero ? swordAction(action) : undefined;
  const air = airborneSpines.get(p);
  const line = action?.vault ? undefined : action?.spine;
  const flight = air?.weight ?? 0;
  const shape =
    flight +
    (line?.weight ?? 0) * weight * (1 - (recoil?.weight ?? 0)) * (1 - flight);
  // Crossfade even when a launch interrupts an unfinished attack.
  const spine =
    air && line && shape
      ? {
          belt: mix(line.belt, air.belt, flight / shape),
          lumbar: mix(line.lumbar, air.lumbar, flight / shape),
          chest: mix(line.chest, air.chest, flight / shape),
        }
      : (air ?? line);
  if (spine && (cut || shape)) {
    // Keep the transition out of the thighs. During the action let
    // each line override that safety limit, preserving bank and yaw.
    const incline = forwardPitch(toChestSpace(r).invert(), p.yaw);
    const limit = cut?.clip === motion.kesa ? 0.87 : 0.74;
    const open = mix(
      cut
        ? max(0, incline - limit) *
            weight *
            pulse(cut.phase, 0.09, 0.28, 0.71, 0.9)
        : 0,
      incline - spine.chest,
      shape,
    );
    if (open) {
      const axis = delta
        .set(-sin(p.yaw), 0, cos(p.yaw))
        .applyQuaternion(toChestSpace(r));
      r.torso.rotateOnAxis(axis, open);
      (r.neck ?? r.head).quaternion.premultiply(
        localQ.setFromAxisAngle(axis, -0.83 * open * (1 - flight)),
      );
      r.arm.quaternion.premultiply(
        localQ.setFromAxisAngle(axis, -(shape - flight) * open),
      );
      if (action?.palm)
        r.offArm.quaternion.premultiply(
          localQ.setFromAxisAngle(axis, -action.palm.reach * open),
        );
    }
  }
  const slump = enemy === 1 ? (kneels.get(p)?.weight ?? 0) : 0;
  if (r.lumbar && (hero || keeper === 0 || keeper === 2 || slump)) {
    // Follow deep leans and turns with the belt. Share the remaining
    // rotation across lumbar and ribs without changing the chest aim.
    localQ.copy(r.lumbar.quaternion).multiply(r.torso.quaternion).normalize();
    // The odachi winds just beyond a half turn. Preserve the clip's
    // signed arc here: shortest-path slerp would flip the pelvis when
    // the chest crosses 180 degrees, twice on the horizontal feint.
    const angle =
      executioner && !recoil
        ? 2 * Math.acos(min(1, max(-1, localQ.w)))
        : localQ.angleTo(identity);
    if (angle > 1.15) {
      const follow = 0.76 * (angle - 1.15);
      if (angle > PI) {
        const axis = delta.set(localQ.x, localQ.y, localQ.z).normalize();
        lowerQ.setFromAxisAngle(axis, follow);
      } else lowerQ.identity().slerp(localQ, follow / angle);
      r.hips.quaternion.multiply(lowerQ);
      localQ.premultiply(lowerQ.invert());
    }
    // The low spine otherwise stays vertical through most of a cut.
    // Carry part of the screen-plane incline into the belt, removing
    // exactly that rotation from the spine to preserve the weapon aim.
    const cutting =
      action &&
      (executioner ||
        action.clip === motion.slam ||
        (hero && (swordAction(action) || action.counterCut)));
    // Lead with the mask in middle guard as well. Carry the pitch
    // through the belt while the sword shoulder hangs loose.
    const amount =
      mix(
        cutting ? weight * (hero ? 0.45 : executioner ? 0.39 : 0.29) : 0,
        0.38,
        recoil?.weight ?? 0,
      ) + (hero ? 0.62 * p.guard * (1 - weight) : 0.49 * slump);
    if (amount || shape) {
      const up = delta
        .copy(yAxis)
        .applyQuaternion(localQ)
        .applyQuaternion(r.hips.quaternion);
      const incline = atan2(
        up.x * cos(p.yaw) + up.z * sin(p.yaw),
        max(0.25, up.y),
      );
      const axis = midpoint
        .set(-sin(p.yaw), 0, cos(p.yaw))
        .applyQuaternion(upperQ.copy(r.hips.quaternion).invert());
      const belt =
        spine && shape
          ? mix(
              -amount * incline,
              forwardPitch(r.hips.quaternion, p.yaw) - spine.belt,
              shape,
            )
          : -amount * incline +
            0.19 * (action?.deflect ?? 0) * (1 - (recoil?.weight ?? 0));
      lowerQ.setFromAxisAngle(axis, belt);
      r.hips.quaternion.multiply(lowerQ);
      localQ.premultiply(lowerQ.invert());
    }
    if (shape && cut?.clip === motion.dash) {
      // Once horizontal, roll the belt about the long axis of the
      // lunge. Counter-rotate above it so the point stays on target.
      lowerQ.setFromAxisAngle(yAxis, -0.28 * shape);
      r.hips.quaternion.multiply(lowerQ);
      localQ.premultiply(lowerQ.invert());
    }
    r.lumbar.quaternion.identity().slerp(localQ, 0.46);
    if (spine && shape) {
      // Bend through the waist without disturbing the solved shoulder
      // frame. The remaining rotation belongs to the upper back.
      upperQ.copy(r.hips.quaternion).multiply(r.lumbar.quaternion);
      const bend = forwardPitch(upperQ, p.yaw) - spine.lumbar;
      const axis = midpoint
        .set(-sin(p.yaw), 0, cos(p.yaw))
        .applyQuaternion(upperQ.invert());
      r.lumbar.rotateOnAxis(axis, bend * shape);
    }
    r.torso.quaternion.copy(r.lumbar.quaternion).invert().multiply(localQ);
  }
  if (hero) {
    const reach = cut ? cut.extend * weight : 0;
    turnShoulders(r, p.shoulder * (1 - weight) + 0.18 * reach);
  }
  r.hips.position.x += tremor;
  feet(
    r,
    p,
    sampler.engine,
    transfer + tremor,
    drop,
    mix(
      pivot + (action?.pivot ?? 0),
      recoil ? -0.46 * pulse(recoil.phase, 0.1, 0.32, 0.44, 0.71) : 0,
      recoil?.weight ?? 0,
    ),
  );
  if (action?.vault)
    r.hips.quaternion.premultiply(localQ.setFromAxisAngle(zAxis, p.roll));
  if (kneels.has(p)) {
    // Hovering robes are skinned to the belt, with no ankle joint at
    // the hem. Rest the hem on the paving before solving the weapon.
    const hem = keeperHem[keeper] ?? enemyHem[enemy] ?? 0;
    // Keep the wyrm's claws above the paving while the toes uncurl.
    const claws =
      keeper === 6 ? 0.006 + max(0, -0.08 * sin(p.rightPitch) - p.heel) : 0;
    r.hips.position.y = max(hem, r.hips.position.y + claws);
  }
  if (hero) freeGuard(r, p, action);
  if (cut) katanaLine(r, sampler.engine, cut, p);
  if (hero && action?.clip === motion.rising) {
    // Keep the fist ahead of the mask through the high guard. Preserve the
    // sword rotation while the projecting elbow traces the shorter arc.
    const lift = pulse(action.phase, 0.414, 0.475, 0.815, 0.955) * weight;
    if (lift) {
      const angle =
        0.15 +
        0.36 * pulse(action.phase, 0.46, 0.63, 0.69, 0.815) -
        0.56 * smooth((action.phase - 0.78) / 0.14);
      const basis = toChestSpace(r).multiply(
        localQ.setFromAxisAngle(yAxis, -p.yaw),
      );
      const goal = new Vector3(0.315 * cos(angle), 0.315 * sin(angle), 0.018)
        .applyQuaternion(basis)
        .add(r.arm.position);
      const pole = new Vector3(0.13, -0.39, 0.28)
        .applyQuaternion(basis)
        .add(r.arm.position);
      const frame = r.arm.quaternion
        .clone()
        .multiply(r.elbow.quaternion)
        .multiply(r.hand.quaternion);
      limbIK(
        sampler.engine,
        r.arm,
        r.elbow,
        r.hand,
        identity,
        r.arm.position,
        goal,
        pole.toArray(),
        frame,
        lift,
      );
      r.hand.quaternion
        .copy(r.arm.quaternion)
        .multiply(r.elbow.quaternion)
        .invert()
        .multiply(frame);
    }
  }
  if (action?.counterCut) {
    // Tide clears the casting palm with a backward draw. Bolt drives
    // the point ahead of the raised palm, then folds to high guard.
    const { draw, tide } = action.counterCut;
    const basis = toChestSpace(r).multiply(
      localQ.setFromAxisAngle(yAxis, -p.yaw),
    );
    const wrist = new Vector3(
      0.12 + (tide ? -0.39 : 0.234) * draw,
      0.19 - (tide ? 0.25 : 0.162) * draw + 0.114 * arc(draw),
      0.096,
    )
      .applyQuaternion(basis)
      .add(r.arm.position);
    const pole = new Vector3(-0.19, -0.37, 0.41)
      .applyQuaternion(basis)
      .add(r.arm.position);
    const frame = basis.multiply(
      localQ.setFromAxisAngle(
        zAxis,
        mix(1.26, tide ? 2.91 : 0.14, draw) -
          atan2(r.tip.position.y, r.tip.position.x),
      ),
    );
    aimWeapon(r, sampler.engine, wrist, pole, frame, action.counterCut.weight);
  }
  if (r.root.userData.keeper === 0 && action?.clip === motion.slam)
    swingKanabo(r, sampler.engine, action, p);
  if (keeper === 2) {
    supportOdachi(
      r,
      sampler.engine,
      p.yaw,
      1 - weight,
      recoil,
      sample,
      contact,
      executioner ? action : undefined,
    );
  } else if (
    contact?.plant ||
    hero ||
    enemy === 1 ||
    enemy === 4 ||
    kneels.has(p) ||
    (keeper === 0 && action?.clip === motion.slam)
  ) {
    if (contact?.plant) pinRim(r, sampler.engine, contact);
    // A slam may touch the road, even if the root is still airborne.
    const floor = contact
      ? (contact.defeat ? defeatRim(keeper) : 0) - contact.altitude
      : (enemy === 8 && kneels.has(p) ? 0.027 : 0.018) -
        (action?.clearance ?? 0) / r.root.scale.y;
    const height = r.root.worldToLocal(r.tip.getWorldPosition(delta)).y;
    if (height < floor - 0.0001) {
      const grip = r.root.worldToLocal(r.hand.getWorldPosition(midpoint));
      const offset = delta.sub(grip);
      const limit = max(-offset.length(), floor - grip.y);
      offset.y = 0;
      offset.setLength(
        Math.sqrt(max(0, r.tip.position.lengthSq() - limit ** 2)),
      );
      offset.y = limit;
      const forearm = upperQ.copy(r.hips.quaternion);
      if (r.lumbar) forearm.multiply(r.lumbar.quaternion);
      forearm
        .multiply(r.torso.quaternion)
        .multiply(r.arm.quaternion)
        .multiply(r.elbow.quaternion);
      // Apply only the pitch correction so the palm keeps its authored roll.
      tipQ.setFromUnitVectors(
        midpoint
          .copy(r.tip.position)
          .normalize()
          .applyQuaternion(r.hand.quaternion),
        offset.normalize().applyQuaternion(forearm.invert()),
      );
      r.hand.quaternion.premultiply(tipQ);
    }
  }
  if (r.root.userData.keeper === 0 || r.root.userData.keeper === 2)
    shareTwist(r.elbow, r.hand);
  if (hero) {
    const grip =
      action?.clip === motion.guard || cut
        ? mix(p.guard, 1, weight) * (1 - (action?.palm?.reach ?? 0))
        : p.guard * (1 - weight);
    const sculpt = articulateHands(r, p, grip, action);
    if (grip) {
      seatPommel(
        r,
        sampler.engine,
        grip,
        sculpt,
        action?.intercept ? action : cut,
      );
      // Pronate after fitting both wrists. This preserves the guard
      // roll while the shoulder solve fades out at the end of a cut.
      const roll = localQ.setFromAxisAngle(
        yAxis,
        -1.28 * p.guard * (1 - weight),
      );
      r.elbow.quaternion.multiply(roll);
      r.hand.quaternion.premultiply(roll.invert());
    }
  }
  diveWings(r, p);
  const jaw = r.head.getObjectByName("mandible");
  if (jaw) jaw.rotation.z = 0.14 - 0.34 * p.open + 0.028 * sin(4 * time);
}

// Keep the body suspension in phase with the flight feathers. Spend
// longer recovering the extended wing than driving the downstroke.
export function batBeat(time: number, id: number) {
  const t = (time + (id % 13) * 0.087) * 23;
  return t + 0.33 * sin(t);
}

function diveWeight(age: number) {
  return pulse(age, -0.39, -0.27, 0.143, 0.27);
}

// Arrest the upstroke, scythe back at the shoulder and snap the wrist
// through last. Mirror about the sternum. The far wing leads the bank.
export function diveWings(r: Rig, p: Stance) {
  const age = dives.get(p);
  const collapse = collapses.get(p);
  if (age === undefined && !collapse) return;
  for (const s of [1, -1]) {
    if (age !== undefined) {
      const t = age - 0.012 * s;
      const load = pulse(t, -0.39, -0.28, -0.19, -0.088);
      const fold = pulse(t, -0.308, -0.186, -0.139, -0.049);
      const sweep = pulse(t, -0.173, -0.063, -0.016, 0.097);
      const catchAir = pulse(t, -0.054, 0.049, 0.071, 0.208);
      const flick = pulse(t, -0.142, -0.023, 0.008, 0.132);
      const weight = diveWeight(age);
      const set = (part: Rig["arm"], flap: number, yaw: number) => {
        localQ
          .setFromAxisAngle(yAxis, s * yaw)
          .multiply(tipQ.setFromAxisAngle(xAxis, s * flap));
        part.quaternion.slerp(localQ, weight);
      };
      set(
        s > 0 ? r.arm : r.offArm,
        -0.91 * load + 0.73 * sweep - 0.58 * catchAir,
        0.29 * load - 0.94 * fold - 1.14 * sweep + 0.36 * catchAir,
      );
      set(
        s > 0 ? r.elbow : r.offElbow,
        0.32 * load - 0.45 * sweep + 0.36 * catchAir,
        -1.14 * fold - 0.49 * sweep + 0.13 * catchAir,
      );
      set(
        s > 0 ? r.hand : r.offHand,
        0.65 * flick - 0.47 * catchAir,
        -0.62 * fold - 0.38 * flick,
      );
    }
    if (collapse) {
      const { age, strength } = collapse;
      const fold = strength * pulse(age, -0.013, 0.023, 0.07, 0.119);
      const flutter = strength * pulse(age, 0.071, 0.115, 0.205, 0.288);
      const beat = (age - 0.097) * 72 + 0.26 * s;
      const wing = s > 0 ? r.arm : r.offArm;
      const elbow = s > 0 ? r.elbow : r.offElbow;
      const tip = s > 0 ? r.hand : r.offHand;
      wing.quaternion.slerp(localQ.setFromAxisAngle(yAxis, -1.17 * s), fold);
      wing.rotateX(s * (0.67 * fold + 0.88 * flutter * sin(beat)));
      elbow.rotateY(-0.97 * s * fold);
      elbow.rotateX(s * (0.63 * fold + 0.49 * flutter * sin(beat - 0.95)));
      tip.rotateX(s * (-0.66 * fold + 0.63 * flutter * sin(beat - 1.67)));
    }
  }
}

// Physics runs once per stage, after the last actor has supplied its root.
// Probe the raised folds as well as the two low corners of the bias cut.
// The imported train has a central chain. The procedural mantle has two
// edge chains. Both can be steered at the yoke without stretching a link.
function capeClearance(r: Rig) {
  const hem = r.scarf.getObjectByName("train3");
  const probes: { node: Rig["scarf"]; offset: Vector3 }[] = [];
  r.scarf.traverse((node) => {
    if (!node.userData.flex) return;
    const add = (x: number, y: number, z: number) =>
      probes.push({ node: node as Rig["scarf"], offset: new Vector3(x, y, z) });
    if (node.name.startsWith("train")) {
      const level = node.userData.flex[0];
      for (const z of [-0.17, -0.09, 0, 0.09, 0.18]) {
        add(Math.abs(z) > 0.15 ? 0 : -0.07, -0.045, z);
        add(-0.14, -0.09, z);
      }
      if (level === 1) {
        add(-0.05, 0.012, 0.16);
        add(-0.12, 0.012, 0.14);
        add(-0.122, 0.018, 0.06);
        add(-0.21, -0.021, 0.1);
        add(0.028, -0.011, 0.17);
      } else if (level === 2) {
        add(-0.27, -0.135, 0.15);
      } else if (level === 3) {
        add(0.016, -0.122, 0.191);
        add(-0.06, -0.159, 0.249);
        add(-0.164, -0.194, 0.2);
        add(-0.178, -0.174, -0.032);
        add(-0.223, -0.164, -0.138);
        add(-0.12, -0.09, -0.2);
        add(-0.22, -0.166, -0.092);
        add(-0.31, -0.145, -0.055);
        add(-0.24, 0.01, 0.17);
        add(-0.25, -0.125, 0.218);
        add(-0.09, -0.134, 0.2);
        add(0.095, -0.045, 0.214);
      }
    } else {
      add(0, 0, 0);
      add(-0.075, -0.084, -0.12 * node.userData.flex[2]);
    }
  });
  const guards = [
    { a: r.thigh, b: r.knee, radius: 0.106, line: new Line3() },
    { a: r.knee, b: r.foot, radius: 0.084, line: new Line3() },
    { a: r.weapon, b: r.tip, radius: 0.073, line: new Line3() },
  ];
  const inverse = new Matrix4(),
    up = new Vector3(),
    axis = new Vector3();
  const point = new Vector3(),
    normal = new Vector3();
  return () => {
    r.foot.updateWorldMatrix(true, false);
    r.tip.updateWorldMatrix(true, false);
    // The embroidered centre hangs behind the last pivot in bind pose.
    // Recover part of its drop under gravity before testing the ground.
    if (hem) {
      hem.updateWorldMatrix(true, false);
      up.copy(yAxis).transformDirection(inverse.copy(hem.matrixWorld).invert());
      const fall = 0.18 * up.x + 0.16 * up.y;
      hem.rotateZ(min(0.48, max(0, (0.146 - fall) * 2.6)));
    }
    // Solve in collar space, including the root reflection. Recheck the
    // road after each deflection so lifting a fold cannot bury its neighbour.
    for (let pass = 0; pass < 7; pass++) {
      r.scarf.updateWorldMatrix(true, true);
      inverse.copy(r.scarf.matrixWorld).invert();
      up.copy(yAxis).transformDirection(inverse);
      const floor =
        (r.root.position.y - r.scarf.matrixWorld.elements[13]) /
          r.root.scale.y +
        0.018;
      for (const { a, b, line } of guards) {
        line.start.setFromMatrixPosition(a.matrixWorld).applyMatrix4(inverse);
        line.end.setFromMatrixPosition(b.matrixWorld).applyMatrix4(inverse);
      }
      let depth = 0.0001;
      let hinge: typeof hem = r.scarf;
      for (const { node, offset } of probes) {
        point.copy(offset).applyMatrix4(node.matrixWorld).applyMatrix4(inverse);
        const lift = floor - point.dot(up);
        if (lift > depth) {
          // A grounded hem folds at the back of the knees. Only lift
          // the collar if the fold itself has run out of room.
          hinge = pass < 4 && node === hem ? node.parent! : r.scarf;
          normal.setFromMatrixPosition(hinge.matrixWorld).applyMatrix4(inverse);
          axis.subVectors(point, normal).cross(up);
          depth = lift;
        }
        for (const { line, radius } of guards) {
          line.closestPointToPoint(point, true, normal);
          const gap = normal.subVectors(point, normal).length();
          if (radius - gap <= depth) continue;
          hinge = r.scarf;
          axis.crossVectors(point, normal.normalize());
          depth = radius - gap;
        }
      }
      if (depth <= 0.0001 || axis.lengthSq() < 1e-10) break;
      const turn = min(0.28, depth / max(0.08, axis.length()));
      if (hinge !== r.scarf)
        axis.transformDirection(inverse.multiply(hinge.matrixWorld).invert());
      hinge.rotateOnAxis(axis.normalize(), turn);
    }
  };
}

// All contour passes share the actor's modified skin. Make a private
// geometry only once, even if the hair and cape share a single mesh.
function bindFollowers(
  mesh: SkinnedMesh,
  skin: Skeleton,
  indices: SkinnedMesh["geometry"]["attributes"][string],
  weights?: SkinnedMesh["geometry"]["attributes"][string],
) {
  const owned = mesh.skeleton.bones.some(
    (b) => b.userData.hairLink || b.name === "farTrain1",
  );
  const geometry = owned ? mesh.geometry : mesh.geometry.clone();
  geometry.setAttribute("skinIndex", indices);
  if (weights) geometry.setAttribute("skinWeight", weights);
  mesh.traverse((pass) => {
    if (pass instanceof SkinnedMesh) {
      pass.geometry = geometry;
      pass.skeleton = skin;
    }
  });
}

// The imported streamers are separate islands on opposite sides of bind
// Z, weighted to one train. Fork its three links below the shared knot.
// Only the actor's skin palette and indices change. Keep the ink pass
// attached to the same skin and leave the cached template untouched.
function splitStreamers(r: Rig) {
  if (r.root.getObjectByName("farTrain1")) return;
  r.root.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || mesh.parent instanceof SkinnedMesh)
      return;
    const { bones, boneInverses } = mesh.skeleton;
    const train = [1, 2, 3].map((i) =>
      bones.findIndex((b) => b.name === "train" + i),
    );
    if (train.some((i) => i < 0)) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    let indices;
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) >= 0) continue;
      for (let j = 0; j < 4; j++) {
        const link = train.indexOf(skinIndex.getComponent(i, j));
        if (link < 0 || !skinWeight.getComponent(i, j)) continue;
        indices ??= skinIndex.clone();
        indices.setComponent(i, j, bones.length + link);
      }
    }
    if (!indices) return;
    let parent = bones[train[0]].parent!;
    const branch = train.map((index, i) => {
      const node = bones[index].clone(false);
      node.name = "farTrain" + (i + 1);
      node.userData.flex = [i + 1, 0.93, -1];
      parent.add(node);
      parent = node;
      return node;
    });
    const skin = new Skeleton(
      [...bones, ...branch],
      [...boneInverses, ...train.map((i) => boneInverses[i])],
    );
    bindFollowers(mesh, skin, indices);
  });
}

// The exported ponytail and mane each have one hair joint. Split its
// influence along the bind-space length, keeping the head weights intact.
// Translate each inverse bind back by its pivot so rest vertices stay put.
function hairChain(r: Rig, lord: boolean) {
  r.root.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || mesh.parent instanceof SkinnedMesh)
      return;
    const { bones, boneInverses } = mesh.skeleton;
    const root = bones.findIndex((b) => b === r.hair || b.name === "hair");
    if (root < 0 || bones.some((b) => b.userData.hairLink)) return;
    // The sculpted keeper already has individually weighted locks.
    if (lord && !mesh.geometry.hasAttribute("region")) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const bind = new Matrix4().multiplyMatrices(
      boneInverses[root],
      mesh.bindMatrix,
    );
    const point = new Vector3();
    const distance = (i: number) =>
      -point.fromBufferAttribute(position, i).applyMatrix4(bind).x;
    let length = 0;
    for (let i = 0; i < position.count; i++)
      if (skinIndex.getX(i) === root && skinWeight.getX(i))
        length = max(length, distance(i));
    if (!(length > 0.01)) return;
    const indices = skinIndex.clone();
    const weights = skinWeight.clone();
    const chain = [...bones];
    const inverses = [...boneInverses];
    const pivots = lord ? [0.23, 0.47, 0.72] : [0.35, 0.55, 0.76];
    let parent = bones[root];
    for (const [i, pivot] of pivots.entries()) {
      const link = bones[root].clone(false);
      link.name = (lord ? "mane" : "ponytail") + (i + 1);
      link.userData.hairLink = true;
      link.userData.flex = [i + 1, 0.56, 1];
      link.position.set(-length * (pivot - (pivots[i - 1] ?? 0)), 0, 0);
      link.quaternion.identity();
      parent.add(link);
      parent = link;
      chain.push(link);
      inverses.push(
        new Matrix4()
          .makeTranslation(length * pivot, 0, 0)
          .multiply(boneInverses[root]),
      );
    }
    // Fork the mane below its first bend. Both branches have identical
    // inverse binds so feathering their weights preserves the rest pose.
    if (lord) {
      const middle = chain[chain.length - 2];
      const far = middle.clone(false);
      far.name = "maneFarBend";
      far.userData.flex = [2, 0.51, -1];
      middle.parent!.add(far);
      const farTip = parent.clone(false);
      farTip.name = "maneFarTip";
      farTip.userData.flex = [3, 0.48, -1];
      far.add(farTip);
      chain.push(far, farTip);
      inverses.push(...inverses.slice(-2));
    }
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== root || skinWeight.getZ(i)) continue;
      const along = distance(i) / length;
      if (along <= pivots[0]) continue;
      const link = along < pivots[1] ? 0 : along < pivots[2] ? 1 : 2;
      const f = smooth(
        (along - pivots[link]) / ((pivots[link + 1] ?? 0.95) - pivots[link]),
      );
      const w = skinWeight.getX(i);
      indices.setX(i, link ? bones.length + link - 1 : root);
      indices.setZ(i, bones.length + link);
      weights.setX(i, w * (1 - f));
      weights.setZ(i, w * f);
      if (lord && link >= 1 && !skinWeight.getW(i)) {
        const near = smooth((point.z + 0.048) / 0.132);
        indices.setW(i, bones.length + link + 2);
        weights.setZ(i, w * f * near);
        weights.setW(i, w * f * (1 - near));
        if (link === 2 && !skinWeight.getY(i)) {
          indices.setY(i, bones.length + 3);
          weights.setX(i, w * (1 - f) * near);
          weights.setY(i, w * (1 - f) * (1 - near));
        }
      }
    }
    bindFollowers(mesh, new Skeleton(chain, inverses), indices, weights);
  });
}

// Give the imported fire and hem two local followers apiece.
function lordTips(r: Rig) {
  const followers: Rig["hair"][] = [];
  r.root.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || mesh.parent instanceof SkinnedMesh)
      return;
    const { bones, boneInverses } = mesh.skeleton;
    const { position, skinIndex, skinWeight, region } =
      mesh.geometry.attributes;
    if (!region) return;
    const fire = !!mesh.material.defines?.FLAME;
    const driver = bones.findIndex(
      (b) => b.name === (fire ? "weapon" : "train3"),
    );
    if (driver < 0) return;
    const name = fire ? "flameTip" : "hemCorner";
    const existing = bones.filter((b) => b.name.startsWith(name));
    if (existing.length) {
      followers.push(...existing);
      return;
    }
    const indices = skinIndex.clone();
    const weights = skinWeight.clone();
    for (let i = 0; i < position.count; i++) {
      // The embroidery spans one continuous skin. Transfer only the
      // train3 portion to each corner, feathering into the centre seam.
      if (skinWeight.getZ(i) || skinWeight.getW(i)) continue;
      if (!fire) {
        const slot = skinIndex.getX(i) === driver ? 0 : 1;
        if (skinIndex.getComponent(i, slot) === driver) {
          const z = position.getZ(i);
          const w = skinWeight.getComponent(i, slot);
          const share = w * smooth((Math.abs(z) - 0.045) / 0.176);
          indices.setZ(i, bones.length + (z < 0 ? 0 : 1));
          weights.setComponent(i, slot, w - share);
          weights.setZ(i, share);
        }
        continue;
      }
      if (skinIndex.getX(i) !== driver) continue;
      const x = position.getX(i),
        y = position.getY(i);
      // The flame roots follow the curved spine in bind coordinates.
      const end = smooth((y - 0.466 - 0.12 * x * x) / 0.19);
      if (!end) continue;
      const bias = 0.5 + 0.5 * sin(43 * x);
      const w = skinWeight.getX(i) * end;
      indices.setZ(i, bones.length);
      indices.setW(i, bones.length + 1);
      weights.setX(i, skinWeight.getX(i) - w);
      weights.setZ(i, w * bias);
      weights.setW(i, w * (1 - bias));
    }
    const parents = [driver, driver];
    const drivers = parents.map((parent, i) => {
      const tip = bones[parent].clone(false);
      tip.name = name + i;
      tip.position.set(0, 0, 0);
      tip.quaternion.identity();
      bones[parent].add(tip);
      return tip;
    });
    followers.push(...drivers);
    const skin = new Skeleton(
      [...bones, ...drivers],
      [...boneInverses, ...parents.map((index) => boneInverses[index])],
    );
    bindFollowers(mesh, skin, indices, weights);
  });
  return followers;
}

// Exact damped spring over one actor-clock step. Each loose end keeps
// its own angular velocity through reversals, never through a seek.
function tipSpring(frequency: number, decay: number) {
  let angle = 0,
    velocity = 0;
  return (target: number, dt: number) => {
    if (dt <= 0) {
      velocity = 0;
      return (angle = target);
    }
    const offset = angle - target;
    const fade = Math.exp(-decay * dt);
    const c = cos(frequency * dt);
    const s = sin(frequency * dt) / frequency;
    angle = target + fade * (offset * c + (velocity + decay * offset) * s);
    velocity =
      fade *
      (velocity * (c - decay * s) -
        offset * (frequency * frequency + decay * decay) * s);
    return angle;
  };
}

// The four profiles describe the two scarf/cape edges, hair and tail.
function drape(r: Rig, handle: Handle) {
  const lord = r.root.userData.keeper === 2;
  const oni = r.root.userData.keeper === 0;
  const hero =
    r.root.userData.keeper === undefined && r.root.userData.enemy === undefined;
  const cape =
    [2, 4, 7].includes(r.root.userData.keeper) ||
    [5, 9].includes(r.root.userData.enemy);
  const tail = r.root.userData.enemy === 2;
  if (hero) splitStreamers(r);
  if (hero || lord) hairChain(r, lord);
  const tips = lord
    ? lordTips(r).map((node) => ({
        node,
        spring: node.name.startsWith("hemCorner")
          ? node.name.endsWith("0")
            ? tipSpring(18, 6)
            : tipSpring(26, 7.5)
          : undefined,
        twist: node.name.startsWith("hemCorner")
          ? node.name.endsWith("0")
            ? tipSpring(30, 8.5)
            : tipSpring(23, 6.5)
          : undefined,
      }))
    : [];
  const joints = [r.scarf, r.hair, r.tail];
  const embers: Rig["scarf"][] = [];
  r.root.traverse((node) => {
    if (node.userData.flex) joints.push(node as Rig["scarf"]);
    if (node.userData.ember) embers.push(node as Rig["scarf"]);
  });
  const strands: readonly Strand[] = [
    {
      parent: bone.chest,
      offset: [-0.06, 0.11, 0.04],
      direction: cape ? [-0.43, -1, 0.13] : [-1, -0.24, 0.15],
      length: cape ? 0.64 : 0.46,
    },
    {
      parent: bone.chest,
      offset: [-0.06, 0.09, -0.045],
      direction: cape ? [-0.56, -1, -0.18] : [-1, -0.39, -0.24],
      length: cape ? 0.57 : 0.39,
    },
    {
      parent: bone.head,
      offset: [-0.061, 0.078, 0],
      direction: [-1, -0.46, 0],
      length: 0.29,
    },
    {
      parent: bone.hips,
      offset: [tail ? -0.35 : -0.068, 0.044, 0],
      direction: tail ? [-1, 0.16, 0.09] : [-0.74, -1, 0],
      length: tail ? 0.63 : 0.34,
    },
  ] as const;
  const profiles = lord
    ? [
        { drag: 0.153, stiffness: 0.009, limit: 0.51 },
        { drag: 0.136, stiffness: 0.013, limit: 0.56 },
        { drag: 0.098, stiffness: 0.032, limit: 0.45 },
      ]
    : hero
      ? [
          { drag: 0.026, stiffness: 0.026, limit: 0.74 },
          { drag: 0.033, stiffness: 0.031, limit: 0.68 },
          { drag: 0.047, stiffness: 0.074, limit: 0.55 },
        ]
      : [];
  const axes = strands.map((s, i) => {
    handle.strand(i, {
      ...s,
      limit: profiles[i]?.limit ?? (i === 2 ? 0.46 : cape ? 0.59 : 0.65),
      drag: profiles[i]?.drag ?? (cape ? 0.063 : 0.043),
      stiffness:
        profiles[i]?.stiffness ?? (i === 2 ? 0.053 : cape ? 0.021 : 0.016),
    });
    return new Vector3(...s.direction).normalize();
  });
  let lock = 0;
  const links = joints.map((node) => {
    const [level, gain, side] = node.userData.flex ?? [0, 1, 1];
    let root = node;
    while (root.userData.flex) root = root.parent as Rig["scarf"];
    const strand =
      root === r.hair || node.userData.hairLink
        ? 2
        : root === r.tail
          ? 3
          : side < 0
            ? 1
            : 0;
    // Imported hair has three successive bends. The sculpted fallback
    // also has sibling locks at the same level, each with its own phase.
    const hairLink = (hero || lord) && strand === 2 && level > 0;
    const phase = hairLink ? 2.4 * lock++ + 0.71 * side : 0;
    const frequency = (hero ? 52 : 43) - 7 * level + 3 * sin(phase);
    // Keep the roots responsive. At the ends, retain about a fifth
    // of a sudden bend after 180 ms, varying the decay between locks.
    let spring;
    if (hairLink) {
      const decay = (hero ? 18 : 14) - (hero ? 3 : 2) * level + cos(phase);
      spring = tipSpring(frequency, decay);
    } else if (level === 3 && strand < 2) {
      if (hero) spring = side < 0 ? tipSpring(26, 8) : tipSpring(32, 10);
      if (lord) spring = side < 0 ? tipSpring(21, 7) : tipSpring(28, 9);
    }
    return {
      node,
      strand,
      phase,
      frequency,
      level: min(3, level),
      gain: node === r.hair ? (lord ? 0.83 : 0.68) : gain,
      side,
      spring,
      previous: new Quaternion(),
    };
  });
  const lantern = r.weapon.getObjectByName("lantern");
  const clearCape = lord ? capeClearance(r) : undefined;
  const mantle = new Quaternion();
  const prev = new Vector3(),
    next = new Vector3(),
    pin = new Quaternion();
  function direction(strand: number, i: number, v: Vector3) {
    const chain = handle.chains[strand],
      n = i * 3;
    return v
      .set(
        chain[n + 3] - chain[n],
        chain[n + 4] - chain[n + 1],
        chain[n + 5] - chain[n + 2],
      )
      .normalize();
  }
  // Propagate the turn and braking impulse down the two edges in actor
  // time. Interpolate past samples so the delay is independent of refresh.
  const delays = lord
    ? [0.5, 3, 8, 14]
    : hero
      ? [0.25, 1.75, 4.5, 8.5]
      : [1, 3, 5, 8];
  const farDelays = delays.map((delay, i) => delay + i * (lord ? 0.94 : 0.57));
  // Hair samples the head independently. The ponytail trails the scarf,
  // and the mane settles in layers between the collar and the hem.
  const hairDelays = lord ? [0.5, 3.5, 7.5, 12.5] : [0.5, 2.5, 6, 10.75];
  const hair = hairDelays.map(() => ({
    pitch: 0,
    brake: 0,
    whip: 0,
    turn: 0,
    stream: 0,
  }));
  const history: {
    time: number;
    billow: number;
    tuck: number;
    lift: number;
    turn: number;
    brake: number;
    stream: number;
    whip: number;
    hairBrake: number;
    hairPitch: number;
    hairWhip: number;
    hairTurn: number;
    hairStream: number;
  }[] = [];
  const delayed = delays.map(() => ({
    billow: 0,
    tuck: 0,
    lift: 0,
    turn: 0,
    brake: 0,
    stream: 0,
    whip: 0,
  }));
  const far = delayed.map((fold) => ({ ...fold }));
  // Track the final head frame, including the spotted turn and the vault.
  // Cancel just the lag in local space so the hairline stays attached.
  const head = new Quaternion(),
    hairFrame = new Quaternion(),
    hairLag = new Quaternion();
  function follow(p: Stance, t: number, gust: Vector3, reset: boolean) {
    if (reset) history.length = 0;
    const a = actions.get(p);
    const cut = swordAction(a);
    const whip = cut
      ? cut.weight *
        (pulse(cut.phase, 0.17, 0.36, 0.43, 0.56) -
          0.88 * pulse(cut.phase, 0.45, 0.57, 0.61, 0.74))
      : 0;
    const sweep = a?.clip === motion.odachi ? a.weight : 0;
    const lift = lord
      ? (0.51 + 0.18 * sweep) * (p.wind - 0.14) - 0.26 * p.impact
      : 0.66 * whip;
    const last = history.at(-1);
    const dt = last ? t - last.time : 0;
    const drag = last
      ? Math.exp(-dt / (lord ? 0.087 : hero ? 0.011 : 0.019))
      : 0;
    if (hero || lord) {
      head.copy(toChestSpace(r)).invert();
      if (r.neck) head.multiply(r.neck.quaternion);
      head.multiply(r.head.quaternion).premultiply(r.root.quaternion);
      if (!last) hairFrame.copy(head);
      else hairFrame.slerp(head, 1 - Math.exp(-dt / (lord ? 0.081 : 0.049)));
      hairLag.copy(head).invert().multiply(hairFrame);
      const angle = hairLag.angleTo(identity);
      if (angle > 0.61) hairLag.slerp(identity, 1 - 0.61 / angle);
    }
    // Sample the full shoulder turn, including the retargeted spine.
    // Unlike a clip angle this signal also reverses on a feint.
    const shoulder = lord
      ? delta.copy(xAxis).applyQuaternion(toChestSpace(r).invert()).z
      : 0;
    const turn =
      0.005 * gust.z +
      (lord ? -0.57 * shoulder * sweep : a ? 0.39 * a.twist * a.weight : 0);
    const recoil = recoils.get(p);
    // A falling shoulder lifts the train. Braking on the road sends it
    // back down. Retain that impulse after the driving clip has ended.
    const impulse = max(-1, min(1, (gust.y - 0.64 * gust.x) / 74));
    const billow = last
      ? mix(last.billow, impulse, 1 - Math.exp(-dt / (lord ? 0.064 : 0.034)))
      : 0;
    history.push({
      time: t,
      billow,
      tuck: lord ? smooth((0.37 - r.hips.position.y) / 0.15) : 0,
      lift: mix(lift - 0.003 * gust.x + 0.002 * gust.y, last?.lift ?? 0, drag),
      turn: mix(turn, last?.turn ?? 0, drag),
      brake: mix(p.brake, last?.brake ?? 0, drag),
      stream: mix(p.stream, last?.stream ?? 0, drag),
      whip: mix(p.whip, last?.whip ?? 0, lord ? drag * drag : drag),
      hairBrake: p.brake + 0.52 * p.impact - 0.46 * billow,
      hairPitch: delta.copy(yAxis).applyQuaternion(head).x,
      hairWhip: recoil
        ? mix(
            p.whip,
            -0.88 * recoil.snap + 1.48 * recoil.arch - 1.13 * recoil.drag,
            recoil.weight,
          )
        : p.whip,
      hairTurn: turn,
      hairStream: p.stream,
    });
    while (
      history.length > 2 &&
      history[1].time < t - max(farDelays[3], hairDelays[3]) / 60
    )
      history.shift();
    function sample(delay: number, i: number, edge?: typeof delayed) {
      const at = t - delay / 60;
      let j = history.length - 1;
      while (j > 0 && history[j - 1].time > at) j--;
      const b = history[j],
        a = history[max(0, j - 1)];
      const f = b === a ? 0 : clamp((at - a.time) / (b.time - a.time));
      if (!edge) {
        hair[i].pitch = mix(a.hairPitch, b.hairPitch, f);
        hair[i].brake = mix(a.hairBrake, b.hairBrake, f);
        hair[i].turn = mix(a.hairTurn, b.hairTurn, f);
        hair[i].stream = mix(a.hairStream, b.hairStream, f);
        hair[i].whip = mix(a.hairWhip, b.hairWhip, f);
      } else {
        edge[i].billow = mix(a.billow, b.billow, f);
        edge[i].tuck = mix(a.tuck, b.tuck, f);
        edge[i].lift = mix(a.lift, b.lift, f);
        edge[i].turn = mix(a.turn, b.turn, f);
        edge[i].brake = mix(a.brake, b.brake, f);
        edge[i].stream = mix(a.stream, b.stream, f);
        edge[i].whip = mix(a.whip, b.whip, f);
      }
    }
    for (let i = 0; i < delayed.length; i++) {
      sample(delays[i], i, delayed);
      if (hero || lord) {
        sample(farDelays[i], i, far);
        sample(hairDelays[i], i);
      }
    }
  }
  return (p: Stance, t: number, gust: Vector3, reset: boolean) => {
    const dt = reset ? 0 : t - (history.at(-1)?.time ?? t);
    if (hero || lord || oni) follow(p, t, gust, reset);
    for (const {
      node,
      strand,
      level,
      gain,
      previous,
      spring,
      side,
      phase,
      frequency,
    } of links) {
      pin.fromArray(handle.rotations, strands[strand].parent * 4).invert();
      if (level) {
        // The short procedural tails skip the middle joint. Accumulate
        // its bend too, and take both branches from the common collar.
        const parentLevel = node.parent?.userData.flex?.[0] ?? 0;
        direction(
          hero && strand === 1 && !parentLevel ? 0 : strand,
          min(level - 1, parentLevel),
          prev,
        ).applyQuaternion(pin);
      } else prev.copy(axes[strand]);
      direction(strand, level, next).applyQuaternion(pin);
      localQ.setFromUnitVectors(prev, next);
      const silk = strand < 2 && (hero || lord);
      const edge = strand === 1 ? far : delayed;
      const response = silk
        ? lord
          ? 0.29
          : 0.64 - 0.36 * edge[level].stream
        : hero
          ? 0.58
          : 1;
      node.quaternion.identity().slerp(localQ, gain * response);
      if (silk) {
        const { lift, turn, brake, stream, whip, tuck, billow } = edge[level];
        // A fold still moving against its upstream neighbour carries
        // past neutral. Bound the extra curl on rapid chained reversals.
        const upstream = edge[max(0, level - 1)];
        // A downstream fold resists the change of the panel above it.
        // Only the difference is inherited, so a steady pull stays long.
        const bend = Math.tanh(
          0.83 * (brake - upstream.brake) +
            0.72 * (upstream.lift - lift) +
            0.54 * (billow - upstream.billow),
        );
        const reversal = max(
          -1,
          min(1, whip - upstream.whip + turn - upstream.turn),
        );
        if (lord) {
          // Oppose adjacent bends. The upper panel hangs against the
          // back, the middle folds over the calf and the hem turns down.
          const fold = 0.19 + 0.32 * tuck + 0.14 * Math.abs(reversal);
          const pull = turn - upstream.turn;
          if (!level) {
            node.rotateZ(-0.16 - 0.28 * tuck - 0.23 * lift - 0.17 * billow);
            node.rotateY(-0.54 * turn + 0.36 * p.counter);
          } else {
            const wave = 0.58 * whip + 0.46 * reversal + 0.24 * billow;
            // Oppose the middle and outer folds when the delayed
            // sweep crosses the shoulder, before the hem catches up.
            const curl = 0.26 * reversal + 0.13 * pull + 0.39 * bend;
            node.rotateZ(
              level === 1
                ? 0.66 * fold - 0.27 * wave + curl
                : level === 2
                  ? -fold - wave - 0.24 * lift - curl
                  : 0.94 * fold - 1.23 * wave + 0.31 * brake + curl,
            );
            node.rotateY(0.72 * pull - 0.23 * turn - 0.39 * reversal);
            node.rotateX(0.19 * pull - 0.16 * whip + side * 0.15 * billow);
            if (spring) {
              const flutter =
                sin(t * (side > 0 ? 32 : 25) + side) * Math.abs(wave);
              const flick = spring(
                0.24 * bend - 0.17 * reversal + 0.09 * flutter,
                dt,
              );
              node.rotateZ(flick);
              node.rotateX(side * flick);
            }
          }
        } else {
          // Keep the collar clear of the guarding arm. The tips snap
          // through neutral after the wrist stops, then damp to rest.
          node.rotateZ(
            (level ? 0 : -0.075) +
              (1 - p.stream) *
                (level ? 0.043 : 0.073) *
                sin(guardBeat * t - 0.78 * level + side * 0.42 - 0.64) -
              lift * (level ? 0.38 : 0.14) +
              brake * (level ? 0.42 : 0.19),
          );
          node.rotateY(-turn * 0.43 + (level ? 0.32 * lift : 0));
          // Carry the silk around the outside of the shoulder. The long
          // edge follows the collar, then the tips curl back independently.
          if (whip < 0) {
            node.rotateY(1.35 * whip);
            node.rotateZ(-0.82 * whip);
          } else if (whip) {
            if (!level) {
              pin
                .copy(r.neck?.quaternion ?? identity)
                .invert()
                .multiply(toChestSpace(r))
                .multiply(localQ.setFromAxisAngle(yAxis, 1.87 - p.yaw));
              pin.multiply(localQ.setFromAxisAngle(zAxis, 0.24));
              node.quaternion.slerp(pin, min(1, whip));
            } else {
              pin
                .setFromAxisAngle(yAxis, level === 1 ? 0.93 : 0.24)
                .multiply(localQ.setFromAxisAngle(zAxis, -side * 0.14));
              node.quaternion.slerp(pin, min(1, whip));
            }
          }
          if (level) {
            // Split the two edges while they reverse, even when the
            // collar is locked to the dash direction.
            node.rotateY(0.47 * reversal + side * 0.17 * billow);
            node.rotateZ(
              0.41 * bend + 0.19 * reversal - (side < 0 ? 0.36 : 0.23) * billow,
            );
            if (spring) {
              // Let the tips coast through the collar's stop. Opposing
              // turns cancel at rest and cannot accumulate on a combo.
              const curl = spring(0.29 * bend + 0.18 * reversal, dt);
              node.rotateZ(curl);
              node.rotateX(side * 0.67 * curl);
            }
          }
          if (!level && stream) {
            // Undo the pitched neck at speed. Both ends keep their own
            // wave, with the lower ribbon catching the slipstream later.
            pin
              .copy(r.neck?.quaternion ?? identity)
              .invert()
              .multiply(toChestSpace(r))
              .multiply(localQ.setFromAxisAngle(yAxis, -p.yaw));
            node.quaternion.slerp(pin, stream);
          } else if (level) {
            node.rotateZ(
              stream *
                (0.085 * sin(16 * t - level * 1.35 + side) -
                  (side < 0 ? 0.16 : 0.025)),
            );
          }
        }
      } else if ((hero || lord) && strand === 2) {
        // Rotate each link relative to its parent's older/newer sample.
        // The hairline follows the mask, the bend travels down the strand.
        const tuft = hair[level];
        const parent = hair[node.parent?.userData.flex?.[0] ?? 0];
        const swing = tuft.whip - parent.whip;
        const pitch =
          0.47 * (parent.pitch - tuft.pitch) +
          0.42 * (tuft.brake - parent.brake) -
          (lord ? 0.55 : 0.73) * swing;
        const turn = 0.49 * (parent.turn - tuft.turn) + 0.38 * swing;
        if (level) {
          const carry = level / 3;
          node.rotateZ(0.56 * Math.tanh(pitch) - 0.17 * carry * tuft.whip);
          node.rotateY(0.49 * Math.tanh(turn) - 0.12 * carry * tuft.turn);
          if (spring) {
            // A reversal drives adjacent segments in opposition. Let
            // the far locks fan away as the near ones snap back.
            const bias = (level === 2 ? -1 : 1) * side;
            const brake = tuft.brake - parent.brake;
            const strength = Math.tanh(
              Math.abs(swing) + Math.abs(pitch) + Math.abs(brake) + tuft.stream,
            );
            const flutter = strength * sin(frequency * t + phase);
            const flick = spring(
              Math.tanh(
                0.51 * pitch +
                  bias *
                    (0.37 * swing +
                      0.31 * brake +
                      (0.14 + 0.16 * carry) * flutter),
              ),
              dt,
            );
            node.rotateZ((0.37 + 0.45 * carry) * flick);
            node.rotateY(side * (0.46 * flick + 0.19 * carry * strength));
            node.rotateX(0.21 * bias * flick);
          }
        } else {
          node.rotateZ(
            0.37 * tuft.brake -
              (lord ? 0.46 : 0.68) * tuft.whip -
              0.16 * tuft.stream,
          );
          node.rotateY(
            -0.31 * tuft.turn +
              0.32 * tuft.whip +
              0.045 * p.guard * sin(guardBeat * t - 1.1),
          );
        }
      } else if (hero && strand === 3) {
        const { brake, stream, turn, billow, whip } = delayed[2];
        node.rotateZ(-0.69 * stream + 0.72 * brake - 0.38 * billow);
        node.rotateY(-0.58 * turn + 0.36 * (whip - delayed[3].whip));
      } else if (oni && strand === 2) {
        const { brake, stream, turn } = delayed[min(3, level + 1)];
        node.rotateZ(gain * (0.55 * brake - 0.16 * stream));
        node.rotateY(-gain * 0.29 * turn);
      }
      if ((hero || lord) && node === r.hair)
        node.quaternion.premultiply(hairLag);
      // Bound the displayed change when a clip switches pin frames. The
      // solver keeps integrating, including during the held sword drawing.
      if (hero || (lord && strand < 3)) {
        const lag = silk
          ? lord
            ? 0.055 + level * 0.009
            : 0.009 + 0.004 * level
          : lord
            ? 0.043 + level * 0.008
            : 0.016 + 0.005 * level;
        if (dt > 0) {
          const rate = silk ? (lord ? 16 : 52) : lord ? 19 : 29;
          const change = previous.angleTo(node.quaternion);
          previous.rotateTowards(
            node.quaternion,
            min(rate * dt, change * (1 - Math.exp(-dt / lag))),
          );
          node.quaternion.copy(previous);
        } else previous.copy(node.quaternion);
      }
      // Cancel most of the live neck roll after filtering, otherwise
      // the entire train swings rigidly with the mask on a reversal.
      if (lord && node === r.scarf) {
        mantle
          .copy(r.neck?.quaternion ?? identity)
          .invert()
          .multiply(toChestSpace(r));
        node.quaternion.premultiply(pin.identity().slerp(mantle, 0.79));
      }
      if (node.userData.wing)
        node.rotateX(-0.19 * node.userData.wing * cos(t * 6 - level * 0.24));
    }
    clearCape?.();
    // The final counter-wave travels past the yoke after the ribs stop.
    // Use the same actor clock for the imported and procedural flames.
    const hem = delayed[3],
      fold = delayed[2];
    const curl = hem.whip - fold.whip + 0.47 * (hem.turn - fold.turn);
    const drift = 0.48 * hem.brake + 0.72 * hem.whip;
    for (const { node: tip, spring, twist } of tips) {
      const bias = tip.name.endsWith("0") ? 1 : -1;
      if (spring && twist) {
        const edge = bias > 0 ? far : delayed;
        const corner = edge[3],
          upstream = edge[2];
        const tuck = corner.tuck;
        const pull = corner.whip - upstream.whip;
        const shear =
          corner.billow -
          upstream.billow +
          0.64 * (corner.brake - upstream.brake);
        const flutter =
          bias *
          sin((bias > 0 ? 19 : 31) * t + bias * 1.27) *
          (0.023 + 0.24 * Math.tanh(Math.abs(pull) + Math.abs(shear)));
        const fan = twist(Math.tanh(0.62 * shear - 0.43 * pull + flutter), dt);
        const kick = spring(
          Math.tanh(
            0.73 * pull +
              0.22 * corner.brake +
              0.28 * corner.billow +
              bias * 0.37 * corner.turn +
              flutter,
          ),
          dt,
        );
        tip.rotation.set(
          bias * (0.27 * kick + 0.48 * fan),
          bias * (0.14 * tuck + 0.56 * kick - 0.29 * fan) - 0.21 * curl,
          -(bias > 0 ? 0.81 : 0.62) * kick + bias * (0.09 * tuck + 0.39 * fan),
        );
        continue;
      }
      const wave = drift + bias * 0.67 * curl;
      // Keep the hot tongues alive between impulses. Their carrier is
      // independent of the damped mantle and never rotates the blade.
      const flicker =
        sin(tau * 17 * t + bias) + 0.46 * sin(tau * 23 * t - bias);
      const follow = dt > 0 ? 1 - Math.exp(-dt / 0.007) : 1;
      tip.position.lerp(
        delta.set(
          -0.079 * wave + 0.012 * flicker,
          0.023 * curl + 0.019 * flicker,
          bias * (0.037 * drift + 0.008 * flicker),
        ),
        follow,
      );
    }
    for (const node of embers) {
      const i = node.userData.ember;
      node.rotation.z =
        0.061 * sin(t * (lord ? tau * (15 + (i % 5)) : 10 + i) + i * 2.41) +
        0.025 * sin((lord ? tau * 23 : 21) * t - i) +
        (i >= 10 ? 0.38 * drift : 0.18 * fold.whip);
    }
    if (lantern) lantern.rotation.z = -p.blade + r.tail.rotation.z;
    if (r.root.userData.keeper === 7)
      r.offHand.rotation.z =
        -2.79 + 2.68 * p.counter + r.hair.rotation.z * 0.52;
  };
}

// Matches PAUSED in rig.rs. Leave the entire solver state on the actor
// clock when the other actors in this batch continue through hit stop.
const pausedPose = 12 as Clip;

// Armour is skinned to the upper arm. Roll about its long axis and undo
// the roll at the elbow so neither wrist nor any blade socket moves.
function settlePlate(arm: Rig["arm"], elbow: Rig["elbow"], angle: number) {
  localQ.setFromAxisAngle(delta.copy(elbow.position).normalize(), angle);
  arm.quaternion.multiply(localQ);
  elbow.quaternion.premultiply(localQ.invert());
}

export function clothBatch(engine: RigEngine) {
  type Actor = {
    handle: Handle;
    apply: ReturnType<typeof drape>;
    time: number;
    paused: boolean;
    anchor: Vector3;
    velocity: Vector3;
    gust: Vector3;
    plate: number;
    resetMotion: boolean;
  };
  const anchor = new Vector3(),
    velocity = new Vector3();
  const live = new Map<Rig, Actor>();
  const pending = new Map<Rig, { p: Stance; t: number; roadY: number }>();
  let lastTime = NaN;
  function reset(r: Rig) {
    live.get(r)?.handle.free();
    live.delete(r);
    pending.delete(r);
  }
  function rebind(r: Rig) {
    const actor = live.get(r);
    if (actor) actor.apply = drape(r, actor.handle);
  }
  function queue(r: Rig, p: Stance, t: number) {
    // Capture the road origin before any camera-depth contact alignment.
    pending.set(r, { p, t, roadY: r.root.position.y });
  }
  function flush(time: number) {
    const dt = time - lastTime;
    lastTime = time;
    for (const r of live.keys()) if (!pending.has(r)) reset(r);
    for (const [r, { p, t, roadY }] of pending) {
      let state = live.get(r);
      const x = r.root.position.x / r.root.scale.x;
      const y = roadY / r.root.scale.y;
      if (!state) {
        const handle = engine.alloc();
        state = {
          handle,
          apply: drape(r, handle),
          time: NaN,
          paused: false,
          anchor: new Vector3(),
          velocity: new Vector3(),
          gust: new Vector3(),
          plate: 0,
          resetMotion: true,
        };
        live.set(r, state);
      }
      const { handle, gust } = state;
      const action = actions.get(p);
      const restart = !(t >= state.time) || t - state.time > 0.2;
      state.paused = t === state.time;
      if (state.paused) {
        handle.pose(pausedPose, 0);
        continue;
      }
      // The ready clip drives the scarf and hair pins through two breaths.
      const guard = p.guard ? frac((guardBeat * t) / (2 * tau)) : 0;
      const recoil = recoils.get(p);
      if (recoil) handle.pose(brokenGuard, recoil.phase);
      else handle.pose(action?.clip ?? motion.ready, action?.phase ?? guard);
      // Remove the clip displacement already contained in the Rust curves.
      const dx = x + (action || recoil ? 0 : r.hips.position.x);
      const dy = y + (action || recoil ? 0 : r.hips.position.y - 0.48);
      handle.root[0] = dx;
      handle.root[1] = dy;
      handle.root[2] = r.hips.position.z;
      for (let i = 0; i < 2; i++) {
        const foot = handle.feet[i];
        foot[0] = dx + (i ? p.left : p.right);
        foot[1] = dy + (i ? p.toe : p.heel);
        foot[2] = handle.root[2] + (i ? -0.056 : 0.056);
      }
      // Follow the rendered shoulder and part of the grip in actor space.
      // Include travel with the mirror undone, so each keeper's cloth
      // trails its own strike. The solver still owns all four links.
      anchor
        .copy(r.hand.position)
        .applyQuaternion(r.elbow.quaternion)
        .add(r.elbow.position)
        .applyQuaternion(r.arm.quaternion)
        .multiplyScalar(0.35)
        .add(r.arm.position)
        .applyQuaternion(r.torso.quaternion)
        .add(r.torso.position);
      if (r.lumbar)
        anchor.applyQuaternion(r.lumbar.quaternion).add(r.lumbar.position);
      anchor.applyQuaternion(r.hips.quaternion).add(r.hips.position);
      anchor.x += x;
      anchor.y += y;
      gust.set(0, 0, 0);
      if (restart) state.velocity.set(0, 0, 0);
      else {
        // A bounded velocity difference kicks the fabric forward as the
        // wrist stops. Smooth in seconds so hit stop cannot store a kick.
        const elapsed = t - state.time;
        velocity
          .subVectors(anchor, state.anchor)
          .multiplyScalar(1 / elapsed)
          .clampLength(0, 14);
        const response = 1 - Math.exp(-elapsed / 0.032);
        gust
          .subVectors(state.velocity, velocity)
          .multiplyScalar((0.31 * response) / elapsed);
        state.velocity.lerp(velocity, response);
        gust
          .addScaledVector(state.velocity, -3.8)
          .clampLength(0, 106)
          .multiplyScalar(
            max(
              action?.weight ?? 0,
              recoil?.weight ?? 0,
              Math.abs(p.brake),
              0.32 * p.stream,
            ),
          );
      }
      state.anchor.copy(anchor);
      // The short strap checks the plate within two frames. Longer
      // hair, scarf and cape responses are sampled separately in drape.
      const kick = max(-1, min(1, (gust.x + 0.48 * gust.y) / 86));
      state.plate = restart
        ? 0
        : mix(
            state.plate,
            0.125 * kick,
            1 - Math.exp(-(t - state.time) / 0.012),
          );
      handle.wind[0] = -3 - 16 * p.wind + gust.x;
      handle.wind[1] = 2 + 9 * p.wind - 22 * p.impact + gust.y;
      handle.wind[2] = 2.4 * sin(t * 4.3) - 7 * p.twist + gust.z;
      state.resetMotion = restart;
      if (restart) handle.reset();
      state.time = t;
    }
    engine.update(dt > 0 ? min(dt, 0.2) : 0);
    for (const [r, { p, t }] of pending) {
      const actor = live.get(r)!;
      if (!actor.paused) actor.apply(p, t, actor.gust, actor.resetMotion);
      const { keeper, enemy } = r.root.userData;
      if (
        actor.plate &&
        enemy === undefined &&
        (keeper === undefined || keeper === 0 || keeper === 2)
      ) {
        settlePlate(r.arm, r.elbow, actor.plate);
        settlePlate(r.offArm, r.offElbow, -0.62 * actor.plate);
        // Tassets rock on the thigh. Cancel the short jolt at the knee
        // to preserve the exact planted sole and ankle orientation.
        settlePlate(r.thigh, r.knee, -0.53 * actor.plate);
        settlePlate(r.offThigh, r.offKnee, 0.41 * actor.plate);
      }
    }
    pending.clear();
  }
  return { queue, flush, reset, rebind };
}
