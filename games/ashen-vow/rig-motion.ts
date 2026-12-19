// Angles below are measured in the actor's sagittal plane. A positive angle
// swings a hanging arm forward. Blade angles are measured from the horizon.
import { clamp, ease, mix, type Mark, type Pose } from "./combat-fx.ts";
import { fps, fx, move, type Enemy } from "./sim.ts";
import { dashFootTravel, dashPhase, spellDuration } from "./hero-motion.ts";
import { waveStep } from "./foes.ts";
import type { Rig } from "./model-kit.ts";

const { acos, atan2, cos, sin, PI, hypot, max, min, floor } = Math;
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
  run: boolean;
  settle: boolean;
  victory?: number;
  stagger: number;
  block: boolean;
  dash: number;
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
  hit?: Mark;
  reduced: boolean;
  locked: boolean;
};

// The planted foot slides backwards in local space at exactly road speed.
// On recovery the heel folds under the hips, then the knee leads the toe.
export function footPath(phase: number, distance: number) {
  const f = frac(phase);
  const plant = 0.352;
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

// Two-link inverse kinematics. Keep shin bend on the rear branch and
// compensate with the ankle so the sole stays parallel to the road.
export function legAngles(x: number, drop: number, pitch: number) {
  const a = 0.22,
    b = 0.18;
  const reach = max(a - b + 1e-5, min(a + b - 1e-5, hypot(x, drop)));
  const thigh =
    atan2(x, drop) + acos((reach * reach + a * a - b * b) / (2 * a * reach));
  const knee = acos((a * a + b * b - reach * reach) / (2 * a * b)) - PI;
  return { thigh, knee, foot: pitch - thigh - knee };
}
function ready() {
  return {
    crouch: 0.062,
    lean: 0.113,
    yaw: -0.4,
    twist: 0.19,
    look: 0.02,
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
    wind: 0.14,
    spread: 0.17,
    shift: 0,
    open: 0,
    tilt: 0,
    counter: 0,
    impact: 0,
    pelvis: 0,
  };
}
type Stance = ReturnType<typeof ready>;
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

// The first painted contact is 36 ms into the swing. Keep the edge through
// the target until the rounded keeper tick. Fury shortens only the recovery.
function strike(p: Stance, f: HeroFrame) {
  const t = f.cut + max(0, f.cut - 0.067) * (f.fury ? 0.43 : 0);
  const up = f.combo === 2,
    heavy = f.combo === 3;
  const high = clamp((-f.attackY - 0.6) * 1.48);
  const reach = clamp(f.reach * 0.63);
  const load = pulse(t, -0.125, -0.023, 0.151, 0.337);
  const drive = pulse(t, -0.081, 0.003, 0.084, 0.224);
  const chest = smooth((t + 0.048) / 0.082);
  const shoulder = smooth((t + 0.03) / 0.058);
  const extend = pulse(t, -0.013, 0.032, 0.083, 0.218);
  const wrist = smooth((t + 0.009) / 0.044);
  const follow = smooth((t - 0.061) / (heavy ? 0.137 : 0.098));
  const bounce = arc((t - 0.16) / 0.145);
  const landing = heavy || high ? pulse(f.cut, 0.214, 0.266, 0.278, 0.344) : 0;
  blend(
    p,
    {
      pelvis: (up ? -1 : 1) * (0.22 - 0.43 * drive + 0.14 * follow),
      shift: (heavy ? -0.067 : -0.046) + (heavy ? 0.163 : 0.114) * drive,
      twist:
        mix(
          up ? 0.73 : heavy ? -0.93 : -0.68,
          up ? -0.17 : heavy ? 0.58 : 0.44,
          chest,
        ) +
        (up ? 0.31 : 0.29) * follow,
      lean: -0.07 + (0.39 + reach * 0.12) * drive + 0.12 * follow,
      crouch:
        (up ? 0.17 : heavy ? 0.15 : 0.112) -
        (up ? 0.108 : 0.068) * drive +
        (up ? -0.061 : heavy ? 0.048 : 0.019) * follow,
      arm:
        mix(up ? -0.09 : heavy ? 2.52 : 1.92, 1.49 + high * 0.52, shoulder) +
        (up ? 0.89 : -1.07) * follow,
      elbow: 1.04 - 0.94 * extend - 0.39 * follow,
      blade:
        mix(up ? -1.16 : heavy ? 2.77 : 2.34, high * 0.39, wrist) +
        (up ? 1.61 : heavy ? -1.21 : -0.91) * follow +
        (up ? -0.19 : 0.16) * bounce,
      sweep: up
        ? 0.61 - 0.47 * shoulder + 0.21 * follow
        : -0.67 + 0.81 * shoulder + 0.61 * follow,
      off: heavy
        ? 1.31 - follow * 1.75
        : up
          ? 0.75 - 1.25 * chest + 1.67 * follow
          : 1.03 - 2.12 * chest,
      bend: 1.11 - 0.62 * extend,
      wind: 0.38 + 0.51 * extend,
      look: 0.17 * high,
    },
    load,
  );
  if (heavy || high) {
    const tuck = arc(f.cut / 0.244);
    p.heel += 0.109 * tuck;
    p.toe += 0.044 * tuck;
    p.rightPitch -= 0.83 * tuck;
    p.leftPitch += 0.18 * tuck;
  }
  p.crouch += 0.095 * landing;
  p.pelvis -= landing * 0.125;
  p.twist += landing * 0.22;
  p.lean += 0.13 * landing;
}
function spellPose(p: Stance, k: number, t: number) {
  const ultimate = k === fx.fury || k === fx.frost || k === fx.storm;
  const duration = spellDuration(k);
  if (!duration || t < 0 || t >= duration) return;
  const hit =
    k === fx.tide ? 0.075 : k === fx.bolt ? 0.13 : ultimate ? 0.193 : 0.164;
  const drive = smooth((t - hit + 0.112) / 0.081);
  const release = smooth((t - hit + 0.076) / 0.076);
  const flick = smooth((t - hit + 0.044) / 0.052);
  const settle = pulse(t, hit, hit + 0.054, hit + 0.071, duration);
  const active = pulse(t, 0, min(0.057, hit * 0.53), duration * 0.62, duration);
  const lift = k === fx.storm || k === fx.bolt;
  const bloom = k === fx.bloom;
  const frost = k === fx.frost;
  const moon = k === fx.fury;
  const sun = lift || moon;
  const launch = k === fx.tide || frost;
  const reach = launch ? 1.53 : 0.97;
  blend(
    p,
    {
      shift: -0.039 + 0.092 * drive,
      lean: lift
        ? -0.175 + 0.38 * release
        : launch
          ? 0.09 + 0.35 * release
          : 0.05,
      crouch: bloom
        ? 0.017
        : frost
          ? 0.19 * release + 0.04
          : launch
            ? 0.142
            : 0.054,
      yaw: -0.4,
      pelvis: -0.19 + 0.39 * drive,
      twist: 0.63 - (moon ? 1.42 : 1.22) * drive,
      open: release,
      roll: bloom ? 0.135 * sin((t / duration) * PI) : 0,

      toe: bloom ? 0.23 : 0,
      arm: sun ? 2.49 - (moon ? 0.87 : 1.43) * release : launch ? -0.92 : 0.75,
      elbow: sun ? 0.49 : launch ? 0.42 : 1.45,
      blade: moon ? 2.8 - 2.96 * flick : lift ? 1.52 - 0.45 * release : 3.49,
      sweep: moon ? -1.24 + 2.39 * release : 0.24,
      off: lift ? 2.47 - 0.87 * release : mix(-0.63, reach, release),
      bend: lift || launch ? mix(1.42, lift ? 0.46 : 0.29, flick) : 1.54,
      look: sun ? 0.33 * (1 - release) : 0,
      wind: 0.93,
      spread: moon ? 0.75 : 0.37,
    },
    active,
  );
  p.crouch += settle * (frost ? 0.024 : ultimate ? 0.095 : 0.059);
  p.lean += settle * (launch ? 0.105 : 0.064);
  p.off -= settle * (lift ? 0.47 : 0.18);
}
function dash(p: Stance, t: number) {
  const { drive, brake, hop, recoil, settle, plant } = dashPhase(t);
  const fly = drive * (1 - brake);
  const brace = brake * (1 - hop);
  const stab = smooth((t - 0.031) / 0.035);
  const tuck = smooth((t - 0.246) / 0.092);
  blend(
    p,
    {
      lean: 0.31 + fly * 0.58 - 0.59 * brace - 0.56 * recoil + 0.24 * settle,
      crouch:
        0.13 -
        0.095 * fly +
        0.034 * brace +
        0.071 * plant -
        0.088 * recoil +
        0.091 * settle,
      arm: mix(-0.52, 1.19, stab) - 2.37 * tuck + 1.41 * hop,
      elbow: 0.93 - 0.81 * fly + recoil * 0.61,
      blade: mix(2.73, -0.05, stab) - 0.61 * brake + 1.68 * hop,
      sweep: -0.81 + 1.23 * stab + 0.25 * brace,
      off: -0.42 - 0.81 * fly + brace * 1.43 + 1.05 * hop,
      bend: 0.83 + recoil * 0.68,
      left: 0.164 - 0.31 * fly + 0.083 * brace,
      right: -0.151 - 0.14 * fly - 0.071 * brace,
      heel: fly * 0.135 + recoil * 0.11,
      toe: fly * (1 - plant) * 0.193 + recoil * 0.18,
      leftPitch: -0.97 * fly,
      rightPitch: -0.59 * fly,
      shift: -0.06 + 0.102 * drive - 0.042 * brake,
      pelvis: -0.21 + 0.45 * drive - 0.39 * tuck,
      twist: 0.68 - 1.34 * drive + 1.06 * tuck - 0.32 * plant,
      wind: 0.64 + 0.36 * fly - 0.91 * recoil,
      roll: 0.16 * fly - 0.26 * recoil,
      look: 0.18 * fly,
    },
    pulse(t, 0, 0.029, 0.456, 0.5),
  );
  p.roll += hop * tau;
}
export function heroStance(f: HeroFrame, time: number, menu = false) {
  const p = ready();
  const breath = sin(time * 3.8);
  p.lean += 0.027 * breath;
  p.crouch += 0.009 * sin(time * 3.8 - 0.64);
  p.arm += 0.037 * sin(time * 3.8 - 0.91);
  p.elbow -= 0.022 * breath;
  p.look -= 0.018 * breath;
  p.blade += 0.076 * breath;
  if (menu) {
    blend(p, {
      lean: 0.248 + 0.012 * breath,
      yaw: -0.57,
      pelvis: 0.18,
      twist: -0.38,
      arm: -0.76 + 0.024 * breath,
      elbow: 1.46,
      blade: 3.09 + 0.023 * breath,
      sweep: -0.18,
      off: -0.33,
      bend: 1.54 + 0.025 * breath,
      right: -0.195,
      left: 0.208,
      shift: 0.026,
      look: 0.33,
      crouch: 0.102 + 0.006 * breath,
      spread: 0.226,
    });
    return p;
  }
  if (f.run) {
    // The scene supplies stride length corrected for the old 0.94
    // foreshortening. Resolve actual road travel along both local axes.
    walk(p, f.stride, f.pace * 0.94, 1);
    p.rightZ = p.right * sin(p.yaw);
    p.leftZ = p.left * sin(p.yaw);
    p.right *= cos(p.yaw);
    p.left *= cos(p.yaw);
  } else if (f.dash < 0 && !f.y) groundTravel.set(p, f.x);
  if (f.settle)
    blend(p, {
      arm: -0.05,
      elbow: 0.28,
      off: 0.05,
      bend: 0.31,
      blade: -0.61,
      lean: 0,
      look: -0.14,
      right: -0.083,
      left: 0.096,
      crouch: 0.023,
    });
  if (f.windup) {
    blend(
      p,
      {
        shift: -0.049,
        arm: f.combo === 1 ? 0.19 : 1.96,
        elbow: 1.21,
        blade: f.combo === 1 ? -1.16 : 2.58,
        off: 1.18,
        bend: 1.3,
        lean: -0.085,
        twist: f.combo === 1 ? 0.46 : -0.51,
        wind: 0.45,
        crouch: 0.094,
      },
      smooth(f.windup),
    );
  }
  if (f.cut >= -0.125 && f.cut < 0.35) strike(p, f);
  if (f.spell) spellPose(p, f.spell, f.cast);
  if (f.block)
    blend(p, {
      shift: -0.026,
      arm: 1.18,
      elbow: 1.12,
      blade: 1.21,
      off: 1.43,
      bend: 0.6,
      lean: 0.27,
      crouch: 0.128,
      twist: -0.41,
    });
  if (f.dash >= 0) {
    dash(p, f.dash);
    groundTravel.set(p, dashFootTravel(f.dash, f.x));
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
  if (f.stagger < 0.3)
    blend(
      p,
      {
        lean: -0.49,
        look: 0.26,
        arm: -0.41,
        elbow: 0.77,
        off: -0.63,
        bend: 0.29,
        blade: -0.43,
        crouch: 0.143,
        twist: -0.38,
      },
      pulse(f.stagger, -0.015, 0.034, 0.081, 0.268),
    );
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
  { plant: number; drop: number; altitude: number; retreat: number }
>();
function keeperSlam(p: Stance, m: MonsterFrame) {
  const { e, incoming, bossId, fraction } = m;
  const left = e.tell - fraction;
  const elapsed = e.windup - left;
  const t = e.tell ? -left / fps : incoming;
  const hold = e.tell ? smooth(elapsed / 10) : 1 - smooth((t - 0.17) / 0.28);
  if (!hold) return;
  const load = e.tell ? smooth(elapsed / Math.max(10, e.windup - 17)) : 1;
  // Coil against the road until the engine starts its 17-tick leap.
  // Hips unwind first, then ribs, shoulder, and finally the club head.
  const crouch = pulse(t, -1.08, -0.69, -0.59, -0.434);
  const airborne = pulse(t, -0.56, -0.36, -0.22, -0.028);
  const hips = smooth((t + 0.273) / 0.167);
  const ribs = smooth((t + 0.21) / 0.168);
  const throwArm = smooth((t + 0.159) / 0.136);
  const snap = smooth((t + 0.115) / 0.115);
  const settle = pulse(t, 0, 0.062, 0.078, 0.287);
  const lift = smooth((t - 0.122) / 0.222);
  const club = bossId === 0;
  const step = club ? smooth((t - 0.115) / 0.186) : 0;
  blend(
    p,
    {
      yaw: club ? -0.65 : -0.54,
      right: -0.189 - 0.022 * hips + 0.146 * airborne,
      left: 0.202 + 0.028 * hips - 0.09 * airborne,
      heel: 0.182 * airborne,
      toe: 0.104 * airborne,
      leftPitch: 0.21 * airborne,
      rightPitch: -0.83 * airborne,
      pelvis: 0.28 + 0.13 * crouch - 0.51 * hips + 0.15 * lift,
      twist: -0.67 - 0.31 * load + 1.38 * ribs + 0.124 * settle - 0.24 * lift,
      shift:
        -0.047 -
        0.055 * crouch +
        0.103 * hips -
        (club ? 0.1 * settle : 0) -
        0.058 * lift,
      lift: 0.067 * sin(PI * step),
      crouch:
        0.089 +
        0.142 * crouch -
        0.061 * airborne +
        0.022 * hips +
        0.121 * settle -
        0.029 * lift,
      lean:
        0.085 -
        0.425 * load +
        0.643 * crouch +
        0.855 * ribs +
        0.194 * settle -
        0.34 * lift,
      arm:
        1.84 +
        1.04 * load -
        2.3 * throwArm -
        (club ? 0.5 : 0.17) * settle -
        0.21 * lift,
      elbow: 0.88 + 0.33 * load - 0.95 * snap + 0.17 * settle + 0.35 * lift,
      blade: 1.76 + 1.19 * load - (club ? 3.16 : 3.73) * snap + 0.24 * lift,
      sweep: -0.44 + (club ? 1.33 : 0.86) * snap - 0.59 * lift,
      spread:
        0.38 -
        0.24 * throwArm +
        (club ? 0.27 * settle + 0.071 * arc(t / 0.066) : 0),
      off: 1.07 + 0.44 * load - 1.81 * hips - 0.67 * settle + 0.39 * lift,
      bend: 0.44 + 0.32 * (1 - throwArm) + 0.39 * lift,
      look: -0.066 * load - 0.136 * settle + 0.12 * airborne,
      wind: 0.31 + 0.79 * throwArm - 0.91 * lift,
      impact:
        pulse(t, 0.016, 0.093, 0.105, 0.216) -
        0.42 * pulse(t, 0.162, 0.235, 0.246, 0.352),
    },
    hold,
  );
  // The interpolated root can still be one leap sample above the road
  // on the first damage frame. Settle that residual at the hips before IK.
  if (club || bossId === 3) {
    const plant = pulse(t, -0.044, 0, 0.119, 0.199);
    const altitude = -m.p.y / (cos((14 * PI) / 180) * m.p.size);
    // The Matron remains airborne. Her hook reaches down through the
    // remaining gap while the robe clears the paving.
    const drop = club ? altitude : min(0.04, altitude);
    // enemyPose eases back from the 1.07 melee mark while the knees
    // are still folding. Let the rebound carry that travel off the road.
    const retreat = club && t >= 0 ? (m.p.x - 1.07) * (1 - step) : 0;
    if (plant || retreat)
      groundStrike.set(p, { plant, drop: drop * plant, altitude, retreat });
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
export function monsterStance(m: MonsterFrame) {
  const { e, time, prev, wound, fraction } = m;
  const p = ready();
  owners.set(p, e.id);
  // Use phase in cycles so instance separation is independent of gait rate.
  const offset = frac(e.id * 0.38196601125);
  const phase = time + (offset * tau) / 5;
  const swing = sin(phase * 5);
  const walkSpeed = e.kind === 1 ? 2.11 : e.kind === 6 ? 1.37 : 1.62;
  const walking =
    !e.tell && !e.retreat && !e.open && !e.stun && (!prev || prev.x > e.x);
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
  } else if (walking) {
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
    if (m.bossId === 0)
      blend(p, {
        arm: 0.12 + 0.026 * swing,
        elbow: 1.14,
        blade: 0.27 + 0.042 * swing,
        lean: 0.205,
        yaw: -0.65,
        twist: -0.23,
        pelvis: 0.134,
        off: 0.18,
        bend: 1.03,
        right: -0.189,
        left: 0.202,
        spread: 0.31,
        crouch: 0.088 + 0.014 * swing,
      });
    if (m.bossId === 2)
      blend(p, {
        arm: 0.09,
        elbow: 0.91,
        blade: 0.28 + 0.043 * swing,
        twist: -0.15,
        pelvis: 0.13,
        off: -0.24,
        bend: 0.68,
        lean: 0.111,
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
  const slam = e.kind === 6 && e.move === move.slam;
  if (!slam && e.kind !== 2) monsterAttack(p, m);
  if (e.kind === 3 || e.kind === 9) {
    const beat = tau * offset + time * (e.kind === 3 ? 23 : 18);
    p.yaw = -0.71 + 0.14 * sin(phase * 2);
    if (!m.reduced && !e.tell) {
      p.roll = 0.079 * cos(beat);
      p.lift = 0.033 * sin(beat - 0.6);
    }
    p.twist = 0;
  }
  if (e.retreat) {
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
  if (e.open || e.stun) {
    const fold = m.incoming < 0.3 ? smooth((m.incoming - 0.053) / 0.154) : 1;
    blend(
      p,
      {
        lean: 0.47,
        crouch: 0.178,
        look: -0.23,
        arm: 0.12,
        elbow: 0.32,
        blade: -0.34,
        off: 0.42,
        bend: 0.29,
        spread: 0.38,
      },
      fold,
    );
  }
  if (slam) keeperSlam(p, m);
  // A chained spell can replace the melee move on its contact tick.
  // Keep the last downward strike until the visible backstep begins.
  if (
    e.kind === 6 &&
    e.move === move.wave &&
    waveStep(e, fraction) === 0 &&
    prev?.move === move.slam
  ) {
    keeperSlam(p, {
      ...m,
      e: { ...e, tell: 0 },
      incoming: (e.windup - e.tell + fraction) / fps,
    });
  }
  if (wound < 0.29) {
    // Signed damage is the simulation's critical flag. A light hit snaps
    // the shoulders, a heavy hit buckles the knees, a crit rebounds across
    // the body. Protect committed swings from interruptions.
    const critical = (m.hit?.damage ?? 0) < 0;
    const cause = m.hit?.kind;
    const heavy =
      critical ||
      e.stun ||
      cause === fx.finish ||
      cause === fx.dash ||
      cause === fx.riposte ||
      cause === fx.bolt ||
      cause === fx.shatter;
    const weight = e.stun
      ? 1
      : e.kind === 6
        ? e.tell || m.incoming < 0.18
          ? 0.09
          : 0.52
        : 0.87;
    const f =
      weight *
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
  return p;
}

// A rotary gallop has two suspension phases. The forefeet land after
// extension, the hind feet after gathering underneath the chest. Each
// contact travels one stride backwards per cycle in road coordinates.
export const wolfStride = 1.68;
export function wolfGait(
  r: Rig,
  p: Stance,
  phase: number,
  run: number,
  launch: number,
  fall: number,
) {
  const beat = tau * phase;
  const extend = run * cos(beat + 0.68);
  const bob = run * cos(2 * beat + 1.19);
  const crouch = max(0, p.crouch - 0.08);
  const hips = 0.394 + 0.039 * bob - crouch * 0.55 - 0.14 * fall;
  const pitch = -0.1 * run * sin(beat + 0.42);
  const chest = pitch + 0.095 * extend - 0.12 * launch - 0.21 * p.lean;
  const length = 1 + 0.103 * extend;
  r.hips.position.set(0, hips, 0);
  r.hips.rotation.set(0, 0, pitch + p.roll);
  r.torso.rotation.set(0, 0, chest - pitch);
  r.torso.scale.x = length;
  r.head.rotation.set(
    0,
    -0.08 - 0.34 * p.twist,
    -0.54 * chest + run * 0.098 * sin(beat - 0.7) + 0.31 * launch + p.look,
  );
  r.tail.rotation.z = 0.23 + 0.28 * run * cos(beat - 0.63) - 0.26 * launch;
  for (let i = 0; i < 4; i++) {
    const fore = i >= 2;
    const limb =
      i === 0 ? r.thigh : i === 1 ? r.offThigh : i === 2 ? r.arm : r.offArm;
    const knee =
      i === 0 ? r.knee : i === 1 ? r.offKnee : i === 2 ? r.elbow : r.offElbow;
    const paw =
      i === 0 ? r.foot : i === 1 ? r.offFoot : i === 2 ? r.hand : r.offHand;
    // Opposite leads keep each hind paw clear of the gathering forepaw.
    const lag = i === 0 || i === 3 ? 0.089 : 0;
    const f = frac(phase - (fore ? 0 : 0.5) - lag);
    const contact = 0.184;
    const swing = clamp((f - contact) / (1 - contact));
    const reach =
      f < contact
        ? wolfStride * (contact / 2 - f)
        : wolfStride * contact * (smooth(swing) - 0.5) -
          0.158 * sin(tau * swing);
    const sign = fore ? 1 : -1;
    const track = run * reach;
    const x =
      limb.position.x +
      track * cos(p.yaw) +
      sign * (0.27 * launch + 0.067 * fall);
    const clearance = run * sin(PI * swing) * (0.132 + 0.036 * cos(PI * swing));
    const y = 0.067 + clearance + 0.127 * launch + 0.088 * fall - hips;
    // Solve in the rotated socket frame. The front elbow folds forward
    // relative to the upper arm, opposite the hind hock.
    const a = fore ? chest : pitch;
    const dx =
      (cos(a) * x + sin(a) * y) / (fore ? length : 1) - limb.position.x;
    const drop = sin(a) * x - cos(a) * y;
    const side = -track * sin(p.yaw);
    const bank = atan2(side, drop);
    const leg = legAngles(-sign * dx, hypot(drop, side), 0);
    limb.rotation.set(bank, 0, -sign * leg.thigh, "YXZ");
    knee.rotation.set(0, 0, -sign * leg.knee);
    paw.rotation.set(-bank, 0, sign * (leg.thigh + leg.knee), "ZXY");
    const flat = fore ? atan2(-sin(a) * length, cos(a)) : -a;
    paw.rotateZ(flat - 0.54 * run * arc(swing / 0.61) + 0.22 * launch * sign);
  }
}

export function defeatStance(m: Mark, base: Stance, t: number) {
  if (t < m.start) return;
  const boss = m.target === -6;
  const age = clamp((t - m.start) / (boss ? 0.948 : 0.81 + 0.052 * (m.id % 3)));
  const cause = m.cause ?? m.kind;
  const wave = !boss && cause === fx.tide;
  const crumple =
    cause === fx.bolt || cause === fx.star || cause === fx.shatter;
  const skid = !boss && cause === fx.dash;
  const recoil = ease((age - 0.028) / 0.31);
  const breakApart = smooth(
    (age - (boss ? 0.45 : 0.318)) / (boss ? 0.47 : 0.392),
  );
  const p = { ...base };
  owners.set(p, m.id);
  const collapse = boss
    ? smooth((age - 0.207) / 0.26)
    : smooth((age - 0.173) / 0.254);
  blend(
    p,
    {
      lean: -0.67 + 1.22 * collapse,
      arm: -0.91 + 1.42 * collapse,
      elbow: 0.19 + collapse * 0.53,
      off: 0.81 - collapse,
      bend: 0.49,
      blade: 0.71 - 1.37 * collapse,
      yaw: -0.51 - 0.54 * recoil,
      twist: -0.24,
      look: 0.34 - 0.61 * collapse,
      crouch: 0.056 + (crumple || boss ? 0.235 : 0.163) * collapse,
      wind: -0.45,
      right: -0.16,
      left: 0.22,
      toe: 0.094 * recoil * (1 - collapse),
      heel: 0.11 * recoil * (1 - collapse),
      roll: boss
        ? -0.3 * collapse
        : crumple
          ? -0.53 * collapse
          : wave
            ? 1.52 * recoil
            : 0.92 * recoil,
    },
    recoil,
  );
  if (boss) {
    const shock = arc((age - 0.025) / 0.335);
    const rebound = arc((age - 0.448) / 0.176);
    blend(
      p,
      {
        lean: -0.81 + 0.99 * collapse + 0.37 * rebound,
        arm: -0.34 + 1.79 * shock + 0.64 * collapse,
        off: 0.37 + 1.92 * shock - 0.51 * collapse,
        bend: 1.02 - 0.89 * shock,
        spread: 0.19 + 0.83 * shock + 0.17 * collapse,
        look: 0.45 - 0.81 * collapse,
        crouch: 0.025 + 0.23 * collapse - 0.049 * rebound,
        yaw: -0.63 - 0.5 * shock - 0.28 * collapse,
        twist: 0.33 * shock - 0.42 * collapse,
        roll: 0.26 * shock - 0.39 * collapse,
        blade: 1.42 - 2.13 * collapse,
      },
      recoil,
    );
  }
  const x =
    m.pose!.x +
    recoil *
      (boss ? 0.06 : crumple ? 0.03 : skid ? 0.57 : wave ? 0.61 : 0.287) +
    min(0.3, m.order * 0.099) * recoil;
  const y =
    m.pose!.y * (1 - collapse) -
    (boss ? 0.115 : wave ? 0.84 : skid ? 0.07 : crumple ? 0 : 0.23) *
      arc(age / 0.41);
  return { p, x, y, flash: clamp(1 - age * 12), dissolve: breakApart };
}

// A pooled actor can change identity without the clock rewinding.
const owners = new WeakMap<Stance, number>();
function clothState(r: Rig, p: Stance, t: number) {
  const joints: Rig["scarf"][] = [];
  const embers: Rig["scarf"][] = [];
  r.root.traverse((node) => {
    if (node.userData.ember) embers.push(node as Rig["scarf"]);
    if (node.userData.flex) joints.push(node as Rig["scarf"]);
  });
  const lantern = r.weapon.getObjectByName("lantern");
  return {
    joints,
    embers,
    lantern,
    jaw: r.head.getObjectByName("mandible"),
    owner: owners.get(p),
    time: t,
    x: r.root.position.x,
    y: r.root.position.y,
    lean: p.lean,
    twist: p.twist,
    vx: 0,
    vy: 0,
    spin: 0,
    turn: 0,
    links: Array.from({ length: 4 }, () => ({
      angle: 0,
      speed: 0,
      side: 0,
      drift: 0,
    })),
  };
}
const cloth = new WeakMap<Rig, ReturnType<typeof clothState>>();
export function resetMotion(r: Rig) {
  cloth.delete(r);
}
function secondary(r: Rig, p: Stance, t: number) {
  let state = cloth.get(r);
  const owner = owners.get(p);
  if (
    !state ||
    t < state.time ||
    t - state.time > 0.2 ||
    (owner !== undefined && owner !== state.owner)
  ) {
    state = clothState(r, p, t);
    cloth.set(r, state);
  }
  const dt = t - state.time;
  if (dt > 0) {
    const x = r.root.position.x,
      y = r.root.position.y;
    const scale = r.root.scale.x || 1;
    const vx = (x - state.x) / (dt * scale),
      vy = (y - state.y) / (dt * Math.abs(scale));
    const spin = (p.lean - state.lean) / dt,
      turn = (p.twist - state.twist) / dt;
    const steps = Math.ceil(dt * 120 - 1e-8) || 1;
    const h = dt / steps;
    const filter = 1 - Math.exp(-27 * h);
    for (let step = 0; step < steps; step++) {
      const ax = ((vx - state.vx) * filter) / h,
        ay = ((vy - state.vy) * filter) / h;
      state.vx += ax * h;
      state.vy += ay * h;
      state.spin += (spin - state.spin) * filter;
      state.turn += (turn - state.turn) * filter;
      // Soft limits on wind pressure keep teleports and abrupt turns bounded.
      let angle =
        0.41 *
        Math.tanh(
          0.05 * state.vy -
            0.024 * state.vx +
            0.0021 * ay -
            0.0013 * ax -
            0.066 * state.spin -
            0.44 * (p.wind - 0.14),
        );
      let side = -0.32 * Math.tanh(0.088 * state.turn + p.twist * 0.38);
      for (let i = 0; i < state.links.length; i++) {
        const link = state.links[i];
        const w = 35 - i * 4;
        const drag = Math.exp(-1.28 * w * h);
        link.speed = (link.speed + (angle - link.angle) * w * w * h) * drag;
        link.drift = (link.drift + (side - link.side) * w * w * h) * drag;
        link.angle += link.speed * h;
        link.side += link.drift * h;
        angle = link.angle;
        side = link.side;
      }
    }
    state.time = t;
    state.x = x;
    state.y = y;
    state.lean = p.lean;
    state.twist = p.twist;
  }
  const [root, mid, end, tip] = state.links;
  r.scarf.rotation.set(0, mid.side, p.lean * 0.74 + root.angle);
  const keeper = r.root.userData.keeper;
  const mane = keeper === 0 || keeper === 2;
  const jolt = p.impact;
  r.hair.rotation.set(
    0,
    end.side * (mane ? 0.91 : 0.58),
    mid.angle * (mane ? 1.03 : 0.66) - (mane ? 0.23 * jolt : 0),
  );
  if (keeper === 2 || keeper === 4 || keeper === 7) {
    r.scarf.rotation.z = p.lean * 0.91 + root.angle * 0.54 - 0.185 * jolt;
    r.scarf.rotation.y = mid.side - p.twist * 0.9;
  }
  for (const ember of state.embers) {
    const i = ember.userData.ember;
    ember.rotation.z =
      0.061 * sin(t * (10 + i) + i * 2.41) + 0.025 * sin(21 * t - i);
  }
  r.tail.rotation.set(0, end.side, tip.angle * 0.68 - p.shift);
  for (const joint of state.joints) {
    const [index, gain, side] = joint.userData.flex;
    const link = state.links[index];
    const lag = link.angle - root.angle;
    // Match the stage's wingbeat. Air resistance bends the outer fan
    // against the leading claw as the wing changes direction.
    const mantle = joint.userData.mantle;
    const wing = joint.userData.wing;
    const beat = keeper === 6 ? t * 6 : 23 * (t + ((owner ?? 0) % 13) * 0.087);
    const downstroke = wing ? max(0, cos(beat - 0.24 * index)) ** 2 : 0;
    const bend = wing
      ? -wing *
        (0.23 * cos(beat) +
          0.135 * sin(beat * 0.5 + (owner ?? 0) * 2.4) +
          0.145 * downstroke)
      : 0;
    const ripple = mantle ? 0.056 * sin(t * 3.9 - mantle * 1.17) : 0;
    joint.rotation.set(
      bend + ripple,
      link.side * gain * side + ripple * 0.4 + (wing || 0) * downstroke * 0.087,
      (0.51 * link.angle + 0.71 * lag - jolt * 0.095 * index) * gain +
        ripple * 0.78,
    );
  }
  if (state.jaw) {
    state.jaw.rotation.z = 0.14 - 0.34 * p.open + 0.028 * sin(4 * t);
    r.head.rotation.z += p.tilt;
  }
  if (state.lantern) state.lantern.rotation.z = -p.blade + tip.angle;
  if (r.root.userData.keeper === 5) r.head.rotation.z += tip.angle * 0.63;
  if (r.root.userData.keeper === 7) {
    r.hair.rotation.set(
      0,
      mid.side - p.twist * 0.6,
      mid.angle - p.look * 0.63 - 0.19 * p.counter,
    );
    r.offHand.rotation.z = -2.79 + 2.68 * p.counter + end.angle;
  }
}

// All limb rotations are relative to a bind pose, so updating a reused rig
// cannot accumulate drift. Each foot is solved again after weight transfer.
export function applyStance(r: Rig, p: Stance, time: number) {
  // The stage borrows the hero's idle frame for the title antagonist.
  // Keep this local so other title actors can reuse the unmodified frame.
  if (r.root.userData.keeper === 2 && groundTravel.has(p)) {
    p = {
      ...p,
      lean: 0.055,
      twist: -0.27,
      pelvis: 0.11,
      arm: 0.28,
      elbow: 0.91,
      sweep: 0.34,
      blade: 0.227 + 0.023 * sin(time * 3),
      off: -0.4,
      bend: 0.64,
      spread: 0.26,
      look: -0.049,
      crouch: 0.053,
      left: 0.188,
      right: -0.177,
    };
  }
  // Counter the scene lunge at the pelvis to keep both ankles in reach.
  const travel = groundTravel.get(p) ?? 0;
  const advance = travel * cos(p.yaw);
  const transfer = max(-0.113, min(0.113, p.shift + advance));
  // Undo the rotated hip socket's travel at the ankle.
  const dx =
    (cos(p.pelvis) - 1) * r.thigh.position.x +
    sin(p.pelvis) * r.thigh.position.z;
  const dz =
    (cos(p.pelvis) - 1) * r.thigh.position.z -
    sin(p.pelvis) * r.thigh.position.x;
  const rightX = p.right - transfer - dx,
    leftX = p.left - transfer + dx;
  const rightSide = dz - p.rightZ,
    leftSide = -dz - p.leftZ;
  const limit = (x: number, h: number, side: number) =>
    Math.sqrt(max(0.001, 0.399 ** 2 - x * x - side * side)) + h;
  const drop = min(
    0.403 - p.crouch,
    limit(rightX, p.heel, rightSide),
    limit(leftX, p.toe, leftSide),
  );
  r.hips.position.x = transfer - advance;
  r.hips.position.z = -travel * sin(p.yaw);
  const strikeContact = groundStrike.get(p);
  if (strikeContact?.retreat) {
    const back = strikeContact.retreat / r.root.scale.y;
    r.hips.position.x += back * cos(p.yaw);
    r.hips.position.z += back * sin(p.yaw);
  }
  r.hips.position.y = 0.067 + drop + p.lift - (strikeContact?.drop ?? 0);
  r.hips.rotation.set(0, p.pelvis, p.roll, "ZYX");
  r.torso.rotation.set(0, p.twist, -p.lean, "ZYX");
  r.head.rotation.set(0, -p.twist * 0.72 - 0.11, p.lean * 0.69 + p.look);
  secondary(r, p, time);
  const solve = (near: boolean, x: number, h: number, pitch: number) => {
    const thigh = near ? r.thigh : r.offThigh,
      knee = near ? r.knee : r.offKnee,
      foot = near ? r.foot : r.offFoot;
    const side = near ? rightSide : leftSide;
    const sign = drop < h ? -1 : 1;
    const bank = atan2(side * sign, Math.abs(drop - h));
    const leg = legAngles(x, sign * hypot(drop - h, side), pitch);
    thigh.rotation.set(bank, -p.pelvis, leg.thigh, "YXZ");
    knee.rotation.z = leg.knee;
    foot.rotation.set(-bank, 0, -leg.thigh - leg.knee, "ZXY");
    foot.rotateZ(pitch);
  };
  solve(true, rightX, p.heel, p.rightPitch);
  solve(false, leftX, p.toe, p.leftPitch);
  r.arm.rotation.set(-p.spread, 0, p.arm + p.lean, "ZXY");
  r.elbow.rotation.z = p.elbow;
  // The armored off-shoulder trails the chest without moving the grip.
  r.offArm.rotation.set(
    p.spread + 0.102 * p.impact,
    0,
    p.off + p.lean - 0.21 * p.impact,
    "ZXY",
  );
  r.offElbow.rotation.z = p.bend;
  if (r.root.userData.keeper !== 7)
    r.offHand.rotation.set(-0.41 * p.open, 0, 0.34 * p.open);
  r.hand.rotation.z = (p.blade - p.arm - p.elbow) * 0.52;
  r.weapon.rotation.set(0, p.sweep, (p.blade - p.arm - p.elbow) * 0.48, "ZYX");
  if (strikeContact?.plant) {
    const { plant } = strikeContact;
    // Solve y(theta) of the outer iron rim after shoulder twist and
    // elbow damping. The sampled FX socket follows this exact point.
    r.hand.updateWorldMatrix(true, false);
    const mat = r.hand.matrixWorld.elements;
    const { x, y, z } = r.tip.position;
    // Keep the Oni's rim pinned in X as the wrist sinks. The club
    // swings away from the camera, so take the far solution for Z.
    let sweep = p.sweep;
    if (r.root.userData.keeper === 0) {
      const scale = r.root.scale.y;
      const dx =
        (r.root.position.x - strikeContact.retreat - 0.93 - mat[12]) / scale;
      const dy = (r.root.position.y - mat[13]) / scale - strikeContact.altitude;
      const dz = -Math.sqrt(max(0, x * x + y * y + z * z - dx * dx - dy * dy));
      const localZ = (mat[8] * dx + mat[9] * dy + mat[10] * dz) / scale;
      sweep = atan2(z, x) - Math.asin(max(-1, min(1, localZ / hypot(x, z))));
      r.weapon.rotation.y = mix(p.sweep, sweep, plant);
    }
    const u = x * cos(sweep) + z * sin(sweep);
    const depth = z * cos(sweep) - x * sin(sweep);
    const a = mat[1] * u + mat[5] * y,
      b = mat[5] * u - mat[1] * y;
    const h =
      mat[13] -
      r.root.position.y +
      strikeContact.altitude * r.root.scale.y +
      depth * mat[9];
    const angle =
      Math.asin(max(-1, min(1, -h / max(1e-6, hypot(a, b))))) - atan2(a, b);
    r.weapon.rotation.z = mix(r.weapon.rotation.z, angle, plant);
  }
}
