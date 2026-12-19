// Angles below are measured in the actor's sagittal plane. A positive angle
// swings a hanging arm forward. Blade angles are measured from the horizon.
import { clamp, ease, mix, type Mark, type Pose } from "./combat-fx.ts";
import { fx, move, type Enemy } from "./sim.ts";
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
    open: 0,
    tilt: 0,
  };
}
type Stance = ReturnType<typeof ready>;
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
      twist: 0.29 * swing,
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

// Weight transfer precedes the blade. The cutting edge passes through
// horizontal on the contact tick, then follows down through the recovery.
function strike(
  p: Stance,
  age: number,
  combo: number,
  high: number,
  reach: number,
) {
  const amount = pulse(age, -0.125, -0.026, 0.158, 0.337);
  const down = combo !== 2;
  const rotation = smooth((age + 0.042) / 0.17);
  const thrust = pulse(age, -0.03, 0.044, 0.108, 0.23);
  const follow = smooth((age - 0.065) / 0.135);
  const pitch = down ? mix(2.21, -0.88, rotation) : mix(-1.18, 1.52, rotation);
  const air = clamp((high - 0.6) * 1.48);
  const heavy = combo === 3;
  blend(
    p,
    {
      yaw: -0.39 + 0.25 * thrust,
      twist: mix(0.42, -0.42, rotation),
      lean: 0.15 + (0.35 + 0.12 * reach) * thrust,
      crouch: 0.084 + 0.06 * follow,
      arm: 1.55 + 0.42 * air - (down ? 0.98 : -0.82) * follow,
      elbow: 1.16 - 1.07 * thrust,
      blade: pitch + air * 0.35,
      sweep: mix(-0.66, 0.57, rotation),
      off: heavy ? 1.22 : -1.09,
      bend: heavy ? 0.57 : 0.52,
      left: 0.235 + 0.02 * thrust,
      right: -0.233,
      heel: 0.04 * thrust + 0.071 * air,
      toe: 0.18 * air,
      rightPitch: -0.39 * thrust,
      wind: 0.69,
      look: 0.17 * air,
    },
    amount,
  );
}
function spellPose(p: Stance, k: number, t: number) {
  const ultimate = k === fx.fury || k === fx.frost || k === fx.storm;
  const release = smooth((t - 0.045) / (ultimate ? 0.166 : 0.083));
  const active = pulse(
    t,
    -0.03,
    0.042,
    ultimate ? 0.34 : 0.195,
    ultimate ? 0.54 : 0.328,
  );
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
      yaw: moon ? -0.82 : -0.49,
      twist: 0.32 - 0.65 * release,
      right: -0.19,
      left: launch ? 0.23 : 0.128,
      toe: bloom ? 0.23 : 0,
      arm: sun ? 2.34 - 0.73 * release : launch ? -0.92 : 0.75,
      elbow: sun ? 0.49 : launch ? 0.42 : 1.45,
      blade: moon ? 2.8 - 2.96 * release : lift ? 1.52 : 3.49,
      sweep: moon ? -1.24 + 2.39 * release : 0.24,
      off: lift ? 2.47 - 0.87 * release : mix(-0.63, reach, release),
      bend: lift ? 0.46 : launch ? 0.29 : 1.54,
      look: sun ? 0.33 * (1 - release) : 0,
      wind: 0.93,
      spread: moon ? 0.75 : 0.37,
    },
    active,
  );
}
function dash(p: Stance, t: number) {
  const fly = pulse(t, 0.035, 0.104, 0.194, 0.271);
  const brace = pulse(t, 0.184, 0.26, 0.303, 0.367);
  const returnArc = arc((t - 0.318) / 0.147);
  const hop = smooth((t - 0.318) / 0.147);
  const stab = smooth((t - 0.069) / 0.08);
  blend(
    p,
    {
      lean: 0.57 + fly * 0.36 - 0.88 * brace - 0.67 * returnArc,
      crouch: 0.18 - 0.135 * fly - 0.064 * returnArc,
      arm: mix(-0.64, 1.78, stab) - 2.48 * brace,
      elbow: 0.56 - 0.41 * fly,
      blade: mix(2.84, -0.16, stab) + 3.51 * brace + 1.88 * returnArc,
      sweep: -0.77 + 0.94 * stab,
      off: -0.42 - 0.81 * fly + brace * 1.43,
      bend: 0.83 + returnArc * 0.68,
      left: 0.19 - 0.31 * fly + 0.103 * brace,
      right: -0.211 - 0.09 * fly,
      heel: fly * 0.135 + returnArc * 0.09,
      toe: fly * 0.193 + returnArc * 0.238,
      leftPitch: -0.97 * fly,
      rightPitch: -0.59 * fly,
      yaw: -0.22 + 0.35 * returnArc,
      twist: -0.46 + 0.72 * brace,
      wind: 1,
      roll: 0.39 * fly - 0.47 * returnArc,
      look: 0.19 * fly,
    },
    pulse(t, -0.018, 0.03, 0.475, 0.536),
  );
  // Complete the rebound as a backflip around the pelvis, never the toes.
  p.roll += hop * tau;
}
export function heroStance(f: HeroFrame, time: number, menu = false) {
  const p = ready();
  const breath = sin(time * 3.8);
  p.lean += 0.027 * breath;
  p.crouch += 0.008 * breath;
  p.blade += 0.076 * breath;
  if (menu) {
    blend(p, {
      lean: 0.15,
      yaw: -0.48,
      twist: 0.085,
      arm: -0.55 + 0.08 * breath,
      elbow: 0.61,
      blade: 3.41 + 0.05 * breath,
      off: 0.48,
      bend: 0.96,
      right: -0.155,
      left: 0.162,
      look: 0.14,
      crouch: 0.043,
      spread: 0.37,
    });
    return p;
  }
  if (f.run) walk(p, f.stride, f.pace, 1);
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
        arm: 1.83,
        elbow: 1.21,
        blade: 2.64,
        off: 1.18,
        bend: 1.3,
        lean: -0.085,
        twist: 0.46,
        wind: 0.45,
        crouch: 0.094,
      },
      f.windup,
    );
  }
  if (f.cut >= -0.125 && f.cut < 0.35)
    strike(
      p,
      f.cut * (f.fury ? 1.43 : 1),
      f.combo,
      -f.attackY,
      clamp(f.reach * 0.63),
    );
  if (f.spell) spellPose(p, f.spell, f.cast);
  if (f.block)
    blend(p, {
      arm: 1.18,
      elbow: 1.12,
      blade: 1.21,
      off: 1.43,
      bend: 0.6,
      lean: 0.27,
      crouch: 0.128,
      twist: -0.41,
    });
  if (f.dash >= 0) dash(p, f.dash);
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
function monsterAttack(p: Stance, m: MonsterFrame) {
  const { e, fraction, incoming } = m;
  const left = e.tell - fraction,
    attack = e.move;
  const length = castFrames[attack];
  const progress = e.tell ? clamp(1 - left / e.windup) : 0;
  const backstep = waveStep(e, fraction);
  const afterHit = incoming < 0.31 ? 1 - ease((incoming - 0.065) / 0.26) : 0;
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
    const release = smooth((length + 4 - left) / 6);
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
          lean: -0.03,
          twist: 0.48 - 0.32 * release,
          arm: 1.41,
          elbow: 0.157,
          off: 0.085 - 0.75 * release,
          bend: 2.39 - 1.45 * release,
          blade: 0,
          spread: 0.09,
          wind: 0.51,
        },
        wind,
      );
    } else if (wave) {
      blend(
        p,
        {
          lean: -0.18 + release * 0.64,
          arm: 2.47 - release * 1.61,
          elbow: 0.79 - 0.58 * release,
          blade: 2.14 - release * 2.68,
          off: 1.67 - release * 1.96,
          bend: 0.93,
          crouch: 0.068 + 0.093 * release,
          twist: 0.42 - release * 0.76,
          right: -0.218,
          left: 0.194,
          wind: 0.91,
        },
        wind,
      );
    } else {
      blend(
        p,
        {
          arm: (sky ? 2.54 : 1.89) - 0.57 * release,
          elbow: 0.71 - 0.44 * release,
          off: sky ? 2.21 : 1.4 - 1.63 * release,
          bend: 0.62,
          spread: 0.18 + 0.45 * lift,
          lean: -0.14 + 0.41 * release,
          blade: 1.91 - release * 1.92,
          twist: -0.28 * lift,
          look: sky ? 0.31 * lift : 0,
          wind: 0.76,
          yaw: -0.35 - 0.49 * lift,
        },
        wind,
      );
    }
  } else if (!length && !(e.leader && e.slot)) {
    const slam = attack === move.slam || attack === move.wall;
    const rush =
      attack === move.rush || attack === move.blink || attack === move.feint;
    const leap = attack === move.howl || attack === move.pounce;
    const commit = e.tell
      ? smooth(1 - left / (slam ? 6 : rush ? 7 : 4))
      : afterHit;
    const falseStep = attack === move.feint ? arc((left - 19) / 14) : 0;
    const tension = wind * (1 - commit);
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
          arm: slam ? 2.23 : rush ? 0.23 : 1.98,
          elbow: 1.06,
          off: rush ? 1.43 : 1.28,
          bend: 1.26,
          blade: slam ? 2.41 : rush ? 0.04 : 2.29,
          sweep: -0.54,
          twist: 0.54,
          lean: slam ? -0.17 : 0.43 - 0.58 * falseStep,
          crouch: 0.166 - 0.112 * falseStep,
          right: -0.21,
          left: 0.21,
          wind: 0.78,
        },
        tension,
      );
    if (falseStep > 0)
      blend(p, { arm: 2.15, elbow: 0.63, blade: 2.31 }, falseStep);
    if (commit > 0)
      blend(
        p,
        {
          lean: slam ? 0.71 : 0.52,
          arm: slam ? 0.82 : 1.48,
          elbow: slam ? 0.21 : 0.12,
          blade: slam ? -0.39 : -0.057,
          twist: -0.28,
          sweep: 0.04,
          wind: 1,
          off: slam ? 1.27 : -0.93,
          bend: 0.54,
          crouch: 0.138,
          left: 0.252,
          right: -0.256,
          heel: 0.065,
          rightPitch: -0.63,
          yaw: -0.145,
        },
        commit,
      );
  }
}
export function monsterStance(m: MonsterFrame) {
  const { e, time, prev, wound, fraction } = m;
  const p = ready();
  const phase = time + e.id * 0.1341;
  const swing = sin(phase * 5);
  const walkSpeed =
    e.kind === 2 ? 2.77 : e.kind === 1 ? 2.11 : e.kind === 6 ? 1.37 : 1.62;
  const walking =
    !e.tell && !e.retreat && !e.open && !e.stun && (!prev || prev.x > e.x);
  p.yaw = -0.51 + 0.04 * swing;
  p.crouch += 0.018 * swing;
  p.arm = e.kind === 6 ? 0.15 : 0.53;
  p.elbow = 0.73 + 0.08 * swing;
  p.blade = 0.74 + 0.11 * swing;
  if (walking) {
    walk(p, phase * walkSpeed, 0.92, 0.82);
    p.blade = 1.08 + sin(phase * walkSpeed * tau) * 0.46;
  }
  if (
    e.kind === 5 ||
    e.kind === 9 ||
    (e.kind === 6 && (m.bossId === 1 || m.bossId === 8))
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
  monsterAttack(p, m);
  if (e.kind === 3 || e.kind === 9) {
    p.yaw = -0.71 + 0.14 * sin(time * 2);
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
  if (wound < 0.29) {
    const f = pulse(wound, -0.019, 0.059, 0.089, 0.285);
    blend(
      p,
      {
        lean: -0.48,
        twist: -0.25,
        look: 0.101,
        arm: -0.47,
        elbow: 0.57,
        wind: -0.1,
        blade: 0.21,
      },
      f,
    );
  }
  return p;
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

// All limb rotations are relative to a bind pose, so updating a reused rig
// cannot accumulate drift. Each foot is solved again after weight transfer.
export function applyStance(r: Rig, p: Stance, time: number) {
  const limit = (x: number, h: number) =>
    min(0.399, Math.sqrt(max(0.001, 0.399 ** 2 - x * x))) + h;
  const drop = min(
    0.403 - p.crouch,
    limit(p.right, p.heel),
    limit(p.left, p.toe),
  );
  r.hips.position.y = 0.067 + drop + p.lift;
  r.hips.rotation.z = p.roll;
  r.torso.rotation.set(0, p.twist, -p.lean, "ZYX");
  r.head.rotation.set(0, -p.twist * 0.72 - 0.11, p.lean * 0.69 + p.look);
  r.scarf.rotation.set(
    0,
    0.17 * sin(8 * time),
    p.lean - 0.12 * p.wind + 0.124 * sin(10 * time),
  );
  r.hair.rotation.z = 0.081 * sin(10 * time - 1.09) + p.wind * 0.078;
  r.tail.rotation.set(0, 0.21 * cos(7 * time), 0.17 * sin(time * 6));
  const right = legAngles(p.right, drop - p.heel, p.rightPitch);
  const left = legAngles(p.left, drop - p.toe, p.leftPitch);
  r.thigh.rotation.z = right.thigh;
  r.knee.rotation.z = right.knee;
  r.foot.rotation.z = right.foot;
  r.offThigh.rotation.z = left.thigh;
  r.offKnee.rotation.z = left.knee;
  r.offFoot.rotation.z = left.foot;
  r.arm.rotation.set(-p.spread, 0, p.arm + p.lean, "ZXY");
  r.elbow.rotation.z = p.elbow;
  r.offArm.rotation.set(p.spread, 0, p.off + p.lean, "ZXY");
  r.offElbow.rotation.z = p.bend;
  r.hand.rotation.z = (p.blade - p.arm - p.elbow) * 0.52;
  r.weapon.rotation.set(0, p.sweep, (p.blade - p.arm - p.elbow) * 0.48, "ZYX");
}
