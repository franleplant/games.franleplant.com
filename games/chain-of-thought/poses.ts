import * as T from "three";
import type { Model } from "./models.ts";

type Motion = {
  step: number;
  time: number;
  run: number;
  wind: number;
  attack?: number;
  recovery?: number;
  direction?: number;
  dodge?: number;
  victory?: number;
  blocking?: number;
  stunned?: number;
  hit?: number;
  broken?: boolean;
  charged?: boolean;
  draw?: number;
  finisher?: boolean;
};

const { PI, sin, cos, min, max } = Math;
const turn = 2 * PI;
const saturate = (t: number) => max(0, min(t, 1));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(t: number) {
  const n = saturate(t);
  return n * n * (3 - 2 * n);
}

// Resolve both segments against a target measured in the fighter's own frame.
// The knee and elbow bend in opposite directions around their local X axes.
// Project the pole onto the bend plane to keep the armor facing outwards.
const joint = new T.Vector3(),
  aim = new T.Vector3(),
  axis = new T.Vector3();
const side = new T.Vector3(),
  up = new T.Vector3(),
  front = new T.Vector3();
const basis = new T.Matrix4(),
  absolute = new T.Quaternion();
const pivot = new T.Quaternion(),
  facing = new T.Quaternion(),
  angles = new T.Euler();
const target = new T.Vector3(),
  pole = new T.Vector3();
function limb(parent: T.Quaternion, upper: T.Group, hinge: T.Group, end: T.Group, bend: number) {
  const a = -hinge.position.y,
    b = -end.position.y;
  joint.copy(upper.position).applyQuaternion(parent);
  aim.subVectors(target, joint);
  const reach = min(a + b - 0.0001, max(Math.abs(a - b) + 0.0001, aim.length()));
  aim.normalize();
  side.crossVectors(pole, aim).normalize().multiplyScalar(bend);
  axis.crossVectors(aim, side).multiplyScalar(bend);
  const c = (a * a + reach * reach - b * b) / (2 * a * reach);
  up.copy(aim)
    .multiplyScalar(-c)
    .addScaledVector(axis, -Math.sqrt(max(0, 1 - c * c)));
  front.crossVectors(side, up);
  basis.makeBasis(side, up, front);
  absolute.setFromRotationMatrix(basis);
  upper.quaternion.copy(parent).invert().multiply(absolute);
  hinge.rotation.x = bend * Math.acos((reach * reach - a * a - b * b) / (2 * a * b));
  end.quaternion.copy(absolute).multiply(hinge.quaternion).invert().multiply(facing);
}

const feet = [-1, 1].map(() => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0 }));
const palm = new T.Vector3(),
  sword = new T.Quaternion(),
  point = new T.Vector3();
// A flurry commits the next wind-up before the old hand has fully recovered.
// Keep its trail on the striking hand through that overlap.
const leftHanded = new WeakSet<Model>();
export function bladeHand(m: Model) {
  return m.arms[leftHanded.has(m) ? 1 : 0].hand;
}

export function pose(
  m: Model,
  {
    step,
    time,
    run,
    wind,
    attack = 0,
    recovery = 0,
    direction = 1,
    dodge = 0,
    victory = 0,
    blocking = 0,
    stunned = 0,
    hit = 0,
    broken = false,
    charged = false,
    draw = 1,
    finisher = false,
  }: Motion,
) {
  const hero = m.kind === "hero",
    fox = m.kind === "duelist",
    god = m.kind === "god";
  const twin = fox || m.kind === "mirror";
  const overlap = fox && wind > 0 && recovery > 0 && !attack;
  if (overlap) direction = -direction;
  if (fox) {
    if (direction < 0) leftHanded.add(m);
    else leftHanded.delete(m);
  }
  const breath = sin(time * 2.9 + step * 0.06);
  if (m.kind === "eye") {
    m.lens.position.y = 1.38 + 0.18 * sin(time * 3 + step * 0.14) - 0.09 * wind;
    m.halo.rotation.z = time * 1.35 + wind * 3;
    m.halo.rotation.y = sin(time) * 0.37;
    m.halo.scale.setScalar(1 + wind * 0.2);
    m.lens.rotation.x = 0.24 - wind * 0.38;
    return;
  }
  if (m.halo) {
    m.halo.rotation.z = time * (charged ? 1.86 : 0.6) + wind * 0.7;
    m.orbit.rotation.z = -time * 0.41 - wind * 1.31;
    m.orbit.rotation.y = sin(time * 2) * 0.24;
    m.orbit.scale.setScalar(1 + wind * 0.17 + Number(charged) * 0.11);
  }
  if (m.shield) m.shield.visible = !broken;

  const victoryPose = ease((victory - 0.12) / 0.84);
  const salute = ease(draw / 0.45) * (1 - ease((draw - 0.48) / 0.52));
  const rest = 1 - ease(draw / 0.4);
  const guardWeight = hero && attack ? 1 - ease(attack / 0.39) : 1;
  const block = ease(blocking) * guardWeight * (1 - victoryPose);
  const stagger = ease(stunned);
  const hurt = saturate(hit);
  const recoil = sin(hurt * PI * 0.81);
  const strike = attack ? 1 : ease(recovery * 1.42);
  const follow = attack ? 0 : sin(saturate(recovery) * PI);
  const slide = sin(dodge * PI);
  const action = 1 - max(stagger, block, victoryPose, slide);
  const cut = strike * action;
  const prepare = wind * (1 - strike) * action;
  const finish = Number(finisher);
  const stride = saturate(run) * (1 - max(cut, prepare, slide, stagger, victoryPose));
  const gait = sin(step) * stride;
  // Rotation starts at the planted foot. The sword comes through a beat later.
  const u = attack || 1;
  const timing = hero ? 0.85 : 0.69;
  const hip = ease((u - 0.02) / timing);
  const chest = ease((u - 0.1) / timing);
  // The simulation holds the final attack frame at contact. Finish the
  // arc in the first 96 ms of recovery, then pull the blade back to guard.
  const edge = hero
    ? attack
      ? 0.54 * ease((u - 0.16) / 0.84)
      : 0.54 + 0.46 * ease((1 - recovery) / 0.4)
    : ease((u - 0.075) / 0.73);
  const twist = direction * (1 - 0.65 * finish);
  const low = prepare + cut * (1 - hip);
  const reverse = (hero && recovery > 0) || overlap ? -1 : 1;
  const load = reverse * prepare + cut * (1 - hip);
  const press = cut * hip;
  const idle = 1 - max(cut, prepare, stride, slide, stagger, block);
  const weight = sin(time * 1.42) * idle;
  const lead = fox ? 1 : -1;
  const rise = sin(PI * u) * cut;
  const sway = cos(step) * stride;
  const hipYaw =
    (hero ? 0.29 : fox ? -0.31 : 0.14) * idle +
    0.12 * gait +
    twist * (press * 0.48 - load * 0.39) +
    0.34 * block -
    0.24 * slide +
    0.08 * stagger;
  const spineYaw =
    twist * ((chest * 2 - 1) * 0.63 * cut - reverse * prepare * 0.64) -
    (hero ? 0.04 : 0.08) * idle -
    0.27 * gait -
    0.51 * block +
    0.35 * slide +
    0.2 * stagger +
    victoryPose * 0.37 -
    recoil * 0.22 +
    weight * 0.045;
  const lean =
    0.095 +
    0.21 * stride +
    0.19 * low +
    0.23 * press +
    0.12 * follow +
    0.48 * slide +
    0.09 * block +
    0.57 * stagger -
    0.44 * recoil -
    0.075 * victoryPose -
    0.08 * salute -
    0.15 * rise * finish +
    0.015 * breath;
  const roll =
    0.12 * twist * (press - load) +
    0.035 * sway -
    0.22 * slide +
    0.13 * block +
    0.14 * stagger -
    0.16 * recoil;
  m.hips.rotation.set(0, hipYaw, 0);
  m.body.rotation.set(lean, spineYaw, roll, "YXZ");
  // Keep eyes on the opponent while the shoulders and hips counter-rotate.
  m.head.rotation.set(
    -0.78 * lean + 0.09 * low + 0.23 * stagger + 0.06 * recoil + 0.05 * salute - 0.08 * victoryPose,
    -0.83 * (hipYaw + spineYaw) + 0.52 * victoryPose + 0.03 * weight,
    -0.71 * roll + 0.03 * breath,
    "YXZ",
  );
  for (const [i, lock] of m.tails.entries()) {
    const phase = time * 5.1 - i * 0.64;
    lock.rotation.set(
      0.09 * sin(phase) +
        0.22 * stride +
        0.33 * press -
        0.17 * follow -
        0.36 * stagger +
        0.3 * recoil,
      0.15 * cos(phase * 0.73) - 0.31 * twist * (press - low) + 0.08 * (i - 1) * rise,
      0.055 * sin(phase * 1.19),
    );
  }

  // The grounded interval is linear in distance traveled. It cancels root
  // translation until toe-off. During the return the heel leads the knee.
  const x = -0.045 * sway - 0.064 * twist * (press - load) + 0.017 * weight + 0.056 * stagger;
  const z =
    0.03 * idle - 0.115 * low + 0.125 * press - 0.071 * block - 0.092 * recoil + 0.1 * slide;
  let pelvis =
    1.185 +
    0.013 * breath -
    0.19 * low -
    0.109 * press -
    0.112 * follow -
    0.224 * slide -
    0.15 * block -
    0.345 * stagger -
    0.08 * recoil +
    0.025 * victoryPose -
    stride * (0.071 + 0.061 * cos(2 * step)) +
    0.053 * rise;
  for (const [i, { s, thigh, knee, foot }] of m.legs.entries()) {
    const p = feet[i];
    const phase = (step / turn + (s > 0 ? 0.5 : 0)) % 1;
    const contact = hero ? 0.37 : 0.45;
    const span = contact * turn * (hero ? 7 / 18 : 1 / 3.4);
    const swing = saturate((phase - contact) / (1 - contact));
    const lift = sin(PI * swing);
    const heel = sin(PI * ease(swing));
    const walk = span * (phase < contact ? 0.5 - phase / contact : ease(swing) - 0.5);
    const forward = lead * s;
    const airborne = 0.28 * rise * Number(forward < 0) + slide * (forward > 0 ? 0.19 : 0.36);
    const width =
      (hero ? 0.328 : fox ? 0.369 : 0.278) +
      0.104 * block +
      0.075 * low +
      0.13 * press +
      0.066 * stagger;
    const split =
      forward * ((hero || fox ? 0.244 : 0.18) + 0.121 * low + 0.15 * press + 0.208 * slide);
    p.x = s * mix(width, 0.191, stride);
    p.z = mix(split, walk, stride);
    p.pitch = stride * lift * (1.05 - 1.36 * swing) + airborne * 1.67;
    const sole = 0.118 * cos(p.pitch) + max(0.25 * sin(p.pitch), -0.122 * sin(p.pitch));
    p.y = max(sole, 0.118 + stride * (0.16 * lift + 0.18 * heel) + airborne);
    p.yaw = s * mix(forward > 0 ? 0.09 : 0.43, 0.041, stride);
    if (!god) {
      joint.copy(thigh.position).applyQuaternion(m.hips.quaternion);
      const length = -knee.position.y - foot.position.y - 0.008;
      const vertical = Math.sqrt(
        max(0.0001, length ** 2 - (p.x - x - joint.x) ** 2 - (p.z - z - joint.z) ** 2),
      );
      pelvis = min(pelvis, p.y + vertical);
    }
  }
  m.hips.position.set(x, god ? 1.51 + 0.091 * breath + 0.12 * prepare : pelvis, z);
  for (const [i, { s, thigh, knee, foot }] of m.legs.entries()) {
    if (god) {
      thigh.rotation.set(-0.32 + 0.17 * s - 0.2 * wind, s * 0.19, s * 0.18);
      knee.rotation.x = 0.68 + s * 0.13 + 0.09 * breath;
      foot.rotation.x = 0.17;
      continue;
    }
    const p = feet[i];
    target.set(p.x - x, p.y - pelvis, p.z - z);
    pole.set(s * (0.23 + 0.3 * (1 - stride)), 0, 1);
    facing.setFromEuler(angles.set(p.pitch, p.yaw, 0, "YXZ"));
    limb(m.hips.quaternion, thigh, knee, foot, 1);
  }

  pivot.multiplyQuaternions(m.hips.quaternion, m.body.quaternion);
  for (const { s, k, arm, elbow, hand } of m.arms) {
    if (god) {
      // Three opposed pairs of blades fan open from the crown down.
      const tier = 1 - k;
      const ripple = sin(time * 1.63 + k * 0.81);
      const cast = ease(wind * 1.46 - k * 0.16);
      const release = strike * ease(chest + 0.32 - k * 0.14);
      target.set(
        s * (0.96 - 0.21 * Math.abs(tier) - 0.203 * cast + 0.116 * release),
        0.49 + 0.407 * tier + 0.055 * ripple + 0.144 * tier * cast,
        0.29 + 0.24 * cast + 0.171 * release - 0.151 * recoil,
      );
      pole.set(s * 0.71, -0.76, -0.74);
      const pitch = tier * (0.749 + 0.28 * cast - 0.273 * release) + 0.085 * ripple;
      const spread = s * (1.18 - 0.51 * cast - 0.74 * release);
      facing.setFromEuler(angles.set(-pitch, spread, -s * 0.53, "YXZ"));
      limb(pivot, arm, elbow, hand, -1);
      continue;
    }
    const blade = s < 0 || twin;
    const right = s < 0;
    let yaw = s * (hero ? 0.97 : 1.03),
      pitch = 0.18 + 0.044 * breath,
      bank = s * 0.12;
    // Hilt position and edge orientation are independent. A rising return
    // starts at the low finish of the preceding forehand.
    target.set(s * (hero ? 0.48 : 0.52), 0.054 + 0.023 * breath, 0.45);
    if (blade) {
      if (twin) {
        target.set(s * 0.68, 0.25 + s * 0.095, 0.42);
        yaw = s * 1.41;
        pitch = 0.13 - s * 0.34;
      }
      target.x += s * 0.17 * stride;
      target.y += stride * (-0.092 + 0.07 * sway);
      target.z -= stride * (0.46 + 0.11 * s * gait);
      yaw += s * stride * 0.91;
      pitch += stride * (-0.29 + 0.073 * sway);
      const sign = !fox && !right ? -1 : 1;
      const windSide = -direction * sign * reverse;
      if (!fox || windSide === s) {
        const start = finish ? 1 : 0.5 + 0.5 * direction * reverse;
        target.lerp(
          point.set(windSide * (finish ? 0.19 : 0.69), 0.25 + 0.46 * start, finish ? 0.61 : 0.29),
          prepare,
        );
        yaw = mix(yaw, windSide * (finish ? 0.28 : 1.87), prepare);
        pitch = mix(pitch, finish ? 1.34 : -0.13 + start * 0.89, prepare);
        bank = mix(bank, -direction * reverse * (finish ? 0.2 : 1.13), prepare);
      } else {
        target.lerp(point.set(s * 0.87, 0.12, -0.13), prepare);
        pitch = mix(pitch, -0.23, prepare);
        yaw = mix(yaw, s * 2.08, prepare);
      }
      if (!fox || s === -direction) {
        const side = direction * (edge * 2 - 1);
        const arc = side * sign;
        const reach = sin(edge * PI);
        const high = finish ? 1 - edge : 0.5 - 0.5 * side;
        target.lerp(
          point.set(
            arc * (finish ? 0.15 : 0.63) * (1 - 0.43 * reach),
            0.115 + 0.58 * high + 0.102 * reach - 0.064 * follow,
            (finish ? 0.64 : 0.35) + reach * (finish ? 0.19 : 0.57) + 0.077 * press,
          ),
          cut,
        );
        yaw = mix(yaw, arc * (finish ? 0.34 : 1.61 + 0.176 * follow), cut);
        pitch = mix(
          pitch,
          finish ? 1.31 - 1.6 * edge - 0.405 * reach : -0.16 + 0.91 * high - 0.2 * reach,
          cut,
        );
        bank = mix(bank, -direction * (finish ? 0.2 : 1.13), cut);
      } else {
        // Second blade guards the flank, then fans out behind the Fox.
        target.lerp(point.set(s * 0.87, 0.12, -0.13), cut);
        pitch = mix(pitch, -0.23, cut);
        yaw = mix(yaw, s * 2.08, cut);
      }
      target.lerp(point.set(s * 0.55, 0.09, -0.15), slide);
      yaw = mix(yaw, s * 2.43, slide);
      pitch = mix(pitch, -0.09, slide);
      if (hero) {
        target.lerp(point.set(-0.64, -0.04, 0.19), rest);
        yaw = mix(yaw, -1.68, rest);
        pitch = mix(pitch, -0.34, rest);
        target.lerp(point.set(-0.244, 0.34, 0.725), salute);
        yaw = mix(yaw, -0.44, salute);
        pitch = mix(pitch, 1.26, salute);
        const flourish = sin(PI * victoryPose);
        target.lerp(point.set(-0.539, 0.035 + 0.016 * breath, 0.439), victoryPose);
        target.y += flourish * 0.38;
        yaw = mix(yaw, 1.409, victoryPose);
        pitch = mix(pitch, -0.262 + 0.023 * breath, victoryPose) + flourish * 0.75;
      }
      if (twin) {
        target.lerp(point.set(0.51 * s, 0.19 - s * 0.073, 0.54), block);
        yaw = mix(yaw, -s * 1.1, block);
        pitch = mix(pitch, 0.41, block);
      } else {
        target.lerp(point.set(0.064, 0.374, 0.665), block);
        yaw = mix(yaw, -1.22, block);
        pitch = mix(pitch, 0.418, block);
        bank = mix(bank, -0.98, block);
      }
      target.lerp(point.set(s * 0.71, 0.053, 0.34), stagger);
      yaw = mix(yaw, s * 1.59, stagger);
      pitch = mix(pitch, -0.273, stagger);
      target.lerp(point.set(s * 0.78, 0.39, 0.096), recoil);
      pitch = mix(pitch, 0.29, recoil);
      yaw = mix(yaw, s * 1.72, recoil);
      facing.setFromEuler(angles.set(-pitch, yaw, bank, "YXZ"));
      if (hero && right) {
        sword.copy(facing);
        palm.copy(target);
      }
    } else {
      target.set(0.456 + 0.09 * stride, 0.012 + 0.232 * stride, 0.229 - 0.33 * gait);
      target.lerp(point.set(0.46, 0.26, 0.54), prepare);
      target.lerp(point.set(0.69, 0.156, -0.37), cut);
      target.lerp(point.set(0.74, 0.15, 0.28), slide);
      target.lerp(point.set(0.35, 0.182, 0.2), victoryPose);
      target.lerp(point.set(0.73, 0.39, 0.17), recoil);
      if (hero) {
        const grip = max(block, finish * max(cut, prepare));
        point.set(0, 0, -0.205).applyQuaternion(sword).add(palm);
        target.lerp(point, grip);
      }
      facing.setFromEuler(angles.set(-0.64, -0.15, -0.12));
      if (m.shield && !broken) target.set(0.302, 0.32, 0.684);
    }
    pole.set(s * 0.79, -0.84, -0.81);
    limb(pivot, arm, elbow, hand, -1);
    if (m.shield && s > 0 && !broken) {
      m.shield.quaternion.copy(absolute).multiply(elbow.quaternion).invert();
      m.shield.position.set(0, 0, 0.22).applyQuaternion(m.shield.quaternion).add(hand.position);
    }
  }
}
