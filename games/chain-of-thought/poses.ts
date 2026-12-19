import * as T from "three";
import type { Model } from "./models.ts";

import { collapse, ease, saturate, motionFlow, type Motion, type Arm } from "./flow.ts";

const { PI, sin, cos, min, max } = Math;
const turn = 2 * PI;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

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
function limb(
  parent: T.Quaternion,
  upper: T.Group,
  hinge: T.Group,
  end: T.Group,
  bend: number,
  arm?: Arm,
  dt = 0,
) {
  const a = -hinge.position.y,
    b = -end.position.y;
  joint.copy(upper.position).applyQuaternion(parent);
  aim.subVectors(target, joint);
  const reach = min(a + b - 0.0001, max(Math.abs(a - b) + 0.0001, aim.length()));
  aim.normalize();
  side.crossVectors(pole, aim).normalize().multiplyScalar(bend);
  arm?.bend(side, aim, dt);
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

export function pose(m: Model, frame: Motion) {
  const flow = motionFlow(m, frame);
  if (m.kind === "god") return judgement(m, frame, flow);
  let {
    step,
    time,
    run,
    wind,
    attack = 0,
    recovery = 0,
    direction = 1,
    dodge = 0,
    victory = 0,
    vault = false,
    flyingCut = 0,
    clash = 0,
    leap = 0,
    retreat = 0,
    defeat = 0,
    queued = false,
    combo = 0,
    hit = 0,
    broken = false,
    charged = false,
    draw = 1,
    finisher = false,
  } = frame;
  const hero = m.kind === "hero",
    fox = m.kind === "duelist";
  const twin = fox || m.kind === "mirror";
  const overlap = fox && wind > 0 && recovery > 0 && !attack;
  if (overlap) direction = -direction;
  if (fox) {
    if (direction < 0 && !leap) leftHanded.add(m);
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
  const bind = ease(clash);
  const airborne = ease(leap / 0.27) * (1 - ease((leap - 0.72) / 0.17));
  const spring = sin(PI * ease(retreat));
  const chop = ease((leap - 0.53) / 0.4);
  // A rising strike leads with the forward knee. Keep the rear boot
  // extended through contact, then fold it in to clear the jaw on recoil.
  const leapCut = ease(flyingCut / 0.46);
  const tuck = vault ? sin(PI * dodge) ** 2 : 0;
  const fall = ease(defeat / 0.78);
  const impact = sin(PI * ease(defeat / 0.58));
  const land = sin(PI * flow.landing);
  const block = max(bind, ease(flow.guard) * guardWeight) * (1 - victoryPose) * (1 - airborne);
  const stagger = ease(flow.stagger) * (1 - bind) * (1 - airborne);
  const hurt = saturate(hit);
  const recoil = ease((1 - hurt) / 0.2) * ease(hurt / 0.73) * (1 - bind);
  const strike = attack
    ? hero
      ? mix(flow.load, 1, ease(attack / 0.39))
      : 1
    : ease((recovery - 0.055) * 1.69);
  const follow = attack ? 0 : sin(saturate(recovery) * PI);
  const slide = sin(dodge * PI);
  const action = 1 - max(stagger, block, victoryPose, slide, airborne, fall, spring);
  const cut = strike * action;
  const prepare = wind * (1 - strike) * action;
  const finish = Number(finisher);
  const chamber = hero
    ? ease(flow.hold) * (1 - strike) * (1 - max(slide, block, victoryPose, wind))
    : 0;
  const stride = saturate(run) * (1 - max(cut, prepare, slide, stagger, victoryPose));
  const gait = sin(step) * stride;
  // Rotation starts at the planted foot. The sword comes through a beat later.
  const u = attack || 1;
  const timing = hero ? 0.8 : 0.69;
  const hip = ease((u - 0.02) / timing);
  const chest = ease((u - 0.1) / timing);
  // The simulation holds the final attack frame at contact. Finish the
  // arc in the first 109 ms of recovery, then pull the blade back to guard.
  const edge = hero
    ? attack
      ? 0.53 * ease((u - 0.16) / 0.84) ** 1.38
      : 0.53 + 0.47 * sin(PI * 0.5 * saturate((1 - recovery) / 0.455))
    : ease((u - 0.075) / 0.73);
  const twist = direction * (1 - 0.59 * finish);
  const low = prepare + cut * (1 - hip);
  const reverse = (hero && recovery > 0) || overlap ? -1 : 1;
  const load = reverse * prepare + cut * (1 - hip);
  const press = cut * hip;
  const idle = 1 - max(cut, prepare, stride, slide, stagger, block);
  const weight = sin(time * 1.42) * idle;
  const lead = fox ? 1 : -1;
  const rise = sin(PI * u) * cut;
  const sway = cos(step) * stride;
  const hipYaw = mix(
    (hero ? 0.29 : fox ? -0.31 : 0.14) * idle +
      0.12 * gait +
      twist * (press * 0.48 - load * 0.39) +
      0.34 * block -
      0.24 * slide +
      0.57 * spring +
      0.08 * stagger +
      0.34 * flow.side * chamber +
      airborne * (0.48 - 0.92 * chop) -
      0.38 * fall,
    0.426,
    bind,
  );
  const spineYaw = mix(
    twist * ((chest * 2 - 1) * 0.63 * cut - reverse * prepare * 0.64) -
      (hero ? 0.04 : 0.08) * idle -
      0.27 * gait -
      0.51 * block +
      0.35 * slide -
      0.44 * spring +
      0.2 * stagger +
      victoryPose * 0.37 -
      recoil * 0.22 +
      weight * 0.045 +
      0.39 * flow.side * chamber +
      airborne * (0.53 - 1.16 * chop) +
      fall * 1.01,
    0.213,
    bind,
  );
  const lean = mix(
    0.095 +
      0.21 * stride +
      0.19 * low +
      0.23 * press +
      0.12 * follow +
      0.48 * slide +
      0.09 * block +
      0.486 * stagger -
      0.31 * spring -
      0.44 * recoil -
      0.075 * victoryPose -
      0.08 * salute -
      0.15 * rise * finish +
      0.015 * breath +
      0.37 * land +
      0.63 * tuck +
      0.43 * airborne * (chop - 0.25) -
      0.59 * impact -
      0.45 * fall,
    0.231,
    bind,
  );
  const roll = mix(
    0.12 * twist * (press - load) +
      0.035 * sway -
      0.22 * slide +
      0.13 * block +
      0.14 * stagger -
      0.16 * recoil +
      0.25 * airborne -
      0.34 * fall +
      0.22 * impact,
    -0.08,
    bind,
  );
  m.hips.rotation.set(0, hipYaw, 0);
  m.body.rotation.set(lean, spineYaw, roll, "YXZ");
  // Keep eyes on the opponent while the shoulders and hips counter-rotate.
  m.head.rotation.set(
    -0.78 * lean +
      0.09 * low +
      0.23 * stagger -
      0.13 * recoil +
      0.05 * salute -
      0.08 * victoryPose -
      0.31 * impact +
      0.22 * fall,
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
  const x =
    -0.045 * sway -
    0.093 * twist * (press - load) +
    0.017 * weight +
    0.056 * stagger -
    0.162 * fall;
  const z =
    0.03 * idle -
    0.118 * low +
    0.125 * press -
    0.071 * block -
    0.155 * recoil +
    0.118 * slide -
    0.139 * impact -
    0.245 * fall -
    0.092 * stagger;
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
    0.053 * rise -
    0.176 * land -
    0.237 * tuck -
    0.185 * airborne -
    0.39 * fall -
    0.114 * chamber -
    0.071 * press * finish -
    0.105 * bind * Number(fox);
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
    const lifted =
      leapCut * (forward > 0 ? 0.39 : 0.078) +
      0.22 * rise * Number(forward < 0) +
      slide * (forward > 0 ? 0.117 : 0.255) +
      tuck * (forward > 0 ? 0.36 : 0.235) +
      airborne * (forward > 0 ? 0.494 : 0.26) +
      impact * (forward > 0 ? 0.12 : 0.033) +
      spring * (forward > 0 ? 0.364 : 0.043);
    const width =
      (hero ? 0.328 : fox ? 0.369 : 0.278) +
      0.104 * block +
      0.075 * low +
      0.13 * press +
      0.066 * stagger;
    const split =
      forward * ((hero || fox ? 0.244 : 0.18) + 0.121 * low + 0.15 * press + 0.208 * slide);
    p.x = s * mix(width + 0.129 * land - 0.144 * airborne + 0.031 * chamber, 0.191, stride);
    p.z = mix(
      split + 0.132 * forward * land + 0.226 * fall - 0.182 * tuck + 0.118 * spring,
      walk,
      stride,
    );
    p.z -= leapCut * (forward > 0 ? 0.18 : 0.23);
    p.pitch = 0.32 * leapCut + stride * lift * (1.05 - 1.36 * swing) + lifted * 1.33;
    const sole = 0.118 * cos(p.pitch) + max(0.25 * sin(p.pitch), -0.122 * sin(p.pitch));
    p.y = max(sole, 0.118 + stride * (0.16 * lift + 0.18 * heel) + lifted);
    p.yaw = s * mix(forward > 0 ? 0.09 : 0.43, 0.041, stride);
    joint.copy(thigh.position).applyQuaternion(m.hips.quaternion);
    const length = -knee.position.y - foot.position.y - 0.008;
    const vertical = Math.sqrt(
      max(0.0001, length ** 2 - (p.x - x - joint.x) ** 2 - (p.z - z - joint.z) ** 2),
    );
    pelvis = min(pelvis, p.y + vertical);
  }
  m.hips.position.set(x, pelvis, z);
  for (const [i, { s, thigh, knee, foot }] of m.legs.entries()) {
    const p = feet[i];
    target.set(p.x - x, p.y - pelvis, p.z - z);
    pole.set(s * (0.23 + 0.3 * (1 - stride)), 0, 1);
    facing.setFromEuler(angles.set(p.pitch, p.yaw, 0, "YXZ"));
    limb(m.hips.quaternion, thigh, knee, foot, 1);
  }

  pivot.multiplyQuaternions(m.hips.quaternion, m.body.quaternion);
  for (const [i, { s, arm, elbow, hand }] of m.arms.entries()) {
    const wrist = flow.arms[i];
    const blade = s < 0 || twin;
    const right = s < 0;
    let support = 0;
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
      if (hero) {
        // After a cross-body cut stay low on the far hip. After the rising
        // return, bring the other hand up for a two-handed descending cut.
        const high = flow.side < 0;
        const ready = high && (queued || combo === 2);
        target.lerp(
          point.set(high ? -0.28 : 0.356, high ? 0.476 : 0.041, high ? 0.762 : 0.49),
          chamber,
        );
        yaw = mix(yaw, high ? (ready ? -0.48 : -1.11) : 1.24, chamber);
        pitch = mix(pitch, high ? (ready ? 0.963 : 0.72) : -0.236, chamber);
        bank = mix(bank, high ? 0.51 : -1.107, chamber);
      }
      const sign = !fox && !right ? -1 : 1;
      const windSide = -direction * sign * reverse;
      if (!fox || windSide === s) {
        const start = finish ? 1 : 0.5 + 0.5 * direction * reverse;
        target.lerp(
          point.set(
            windSide * (finish ? 0.19 : 0.789),
            0.25 + 0.4 * start,
            finish ? 0.797 : 0.34,
          ),
          prepare,
        );
        yaw = mix(yaw, windSide * (finish ? 0.28 : 1.87), prepare);
        pitch = mix(pitch, finish ? 1.169 : -0.13 + start * 0.89, prepare);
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
            arc * (finish ? 0.23 : 0.63 + 0.221 * high) * (1 - 0.43 * reach),
            0.095 + 0.58 * high + 0.092 * reach - 0.064 * follow - 0.138 * high * (1 - reach),
            (finish ? 0.798 - 0.15 * reach : 0.35 + 0.327 * reach) + 0.047 * press,
          ),
          cut,
        );
        yaw = mix(yaw, arc * (finish ? 0.74 : 1.49 + 0.137 * follow), cut);
        pitch = mix(
          pitch,
          finish ? 1.195 - 1.91 * edge - 0.312 * reach : -0.21 + 1.03 * high - 0.31 * reach,
          cut,
        );
        bank = mix(bank, -direction * (finish ? 0.2 : 1.13), cut);
      } else {
        // Second blade guards the flank, then fans out behind the Fox.
        target.lerp(point.set(s * 0.87, 0.12, -0.13), cut);
        pitch = mix(pitch, -0.23, cut);
        yaw = mix(yaw, s * 2.08, cut);
      }
      target.lerp(point.set(s * 0.69, 0.18, -0.21), slide);
      yaw = mix(yaw, s * 2.31, slide);
      pitch = mix(pitch, -0.09, slide);
      target.lerp(point.set(s * 0.49, 0.105, 0.49), tuck);
      yaw = mix(yaw, s * 1.637, tuck);
      target.lerp(point.set(s * 0.588, 0.013, 0.41), land);
      yaw = mix(yaw, s * 1.19, land);
      pitch = mix(pitch, -0.22, land);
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
      if (fox && leap) {
        // Split the blades above the crest, then cross them through the
        // target. The rear hand trails by 32 ms, keeping both tips readable.
        const swing = ease((leap - 0.56 - (right ? 0 : 0.06)) / 0.362);
        const force = ease(leap / 0.34);
        target.lerp(
          point.set(
            s * (0.634 - 0.687 * swing),
            0.79 - 0.69 * swing,
            0.24 + 0.46 * swing + 0.153 * sin(swing * PI),
          ),
          force,
        );
        yaw = mix(yaw, s * (1.74 - 2.57 * swing), force);
        pitch = mix(pitch, 1.12 - 1.51 * swing, force);
        bank = mix(bank, s * 0.63, force);
      }
      if (spring) {
        target.lerp(point.set(s * 0.824, 0.324 + s * 0.146, 0.199), spring);
        yaw = mix(yaw, s * 1.765, spring);
        pitch = mix(pitch, -0.428 * s, spring);
      }
      if (defeat) {
        target.lerp(point.set(s * 0.828, 0.36 - 0.463 * fall, -0.032), min(1, fall + impact));
        yaw = mix(yaw, s * 1.894, min(1, fall + impact));
        pitch = mix(pitch, 0.18 * impact - 0.279 * fall, min(1, fall + impact));
      }
      if (bind && right) {
        // Opposing fighters are 2.05 m apart, with the Fox scaled up.
        // Aim both edges at the same point in front of their masks.
        const scale = fox ? 1.17 : 1;
        const gx = (fox ? 0.409 : 0.337) / scale,
          gy = (fox ? 1.311 : 1.271) / scale,
          gz = (fox ? 0.734 : 0.625) / scale;
        target.lerp(point.set(gx - x, gy - pelvis - m.body.position.y, gz - z), bind);
        yaw = mix(yaw, Math.atan2(-gx, 1.025 / scale - gz), bind);
        pitch = mix(pitch, fox ? 0.348 : 0.389, bind);
        bank = mix(bank, -0.94, bind);
      } else if (bind && fox) {
        target.lerp(point.set(0.67, 0.177, -0.025), bind);
        yaw = mix(yaw, 1.995, bind);
        pitch = mix(pitch, -0.26, bind);
      }
      facing.setFromEuler(angles.set(-pitch, yaw, bank, "YXZ"));
    } else {
      target.set(0.456 + 0.09 * stride, 0.012 + 0.232 * stride, 0.229 - 0.33 * gait);
      // The free hand rides the turning shoulder so it cannot snap from
      // a bent elbow to full extension in the middle of a return cut.
      target.lerp(point.set(0.707, 0.117, -0.265).applyQuaternion(pivot), cut + prepare);
      target.lerp(point.set(0.74, 0.15, 0.28), slide);
      target.lerp(point.set(0.35, 0.182, 0.2), victoryPose);
      target.lerp(point.set(0.73, 0.39, 0.17), recoil);
      if (hero) {
        support = max(block, finish * max(cut, prepare), flow.side < 0 ? chamber : 0);
        point.set(0, 0, -0.205).applyQuaternion(sword).add(palm);
        target.lerp(point, support);
        facing.setFromEuler(angles.set(-0.64, -0.15, -0.12)).slerp(sword, support);
      } else {
        facing.setFromEuler(angles.set(-0.64, -0.15, -0.12));
      }
      if (m.shield && !broken) target.set(0.302, 0.32, 0.684);
    }
    const commit = max(
      bind,
      support ** 4,
      attack ? ease((attack - 0.57) / 0.4) : ease((recovery - 0.89) / 0.11),
      leap ? ease((leap - 0.59) / 0.28) : 0,
    );
    wrist.guide(target, facing, flow.dt, attack ? 29 : dodge ? 20 : leap ? 22 : 16, commit);
    pole.set(s * 0.79, -0.84, -0.81);
    limb(pivot, arm, elbow, hand, -1, wrist, flow.dt);
    if (hero && right) {
      // Capture the solved grip, because reach limits can shorten a lunge.
      sword.copy(facing);
      palm.copy(elbow.position).applyQuaternion(absolute).add(joint);
      palm.add(
        point.copy(hand.position).applyQuaternion(elbow.quaternion).applyQuaternion(absolute),
      );
    }
    if (m.shield && s > 0 && !broken) {
      m.shield.quaternion.copy(absolute).multiply(elbow.quaternion).invert();
      m.shield.position.set(0, 0, 0.22).applyQuaternion(m.shield.quaternion).add(hand.position);
    }
  }
  if (defeat) collapse(m, defeat);
}

// Keep the ritual wheel's angular position continuous as combat speeds up.
const vertical = new T.Vector3(0, 1, 0);
const apparitions = new WeakMap<
  Model,
  {
    phase: number;
    spin: number;
    age: number;
    lock: number;
    clash: number;
    rebound: number;
    releasing: boolean;
  }
>();
function judgement(m: Model, frame: Motion, flow: ReturnType<typeof motionFlow>) {
  const {
    time,
    run,
    wind,
    judgement: progress = 0,
    age = 0,
    charged = false,
    attack = 0,
    recovery = 0,
    direction = 1,
    defeat = 0,
    hit = 0,
    clash = 0,
    reduced = false,
  } = frame;
  const { dt } = flow;
  let halo = apparitions.get(m);
  if (!halo || (age < halo.age && !defeat)) {
    halo = {
      phase: Number(charged),
      spin: 0,
      age,
      lock: progress,
      clash: 0,
      rebound: 1,
      releasing: false,
    };
    apparitions.set(m, halo);
  }
  if (!defeat) {
    halo.age = age;
    halo.phase = charged ? min(1, halo.phase + dt * 1.51) : 0;
  }
  const phase = ease(halo.phase);
  const motion = reduced ? 0.33 : 1;
  const bloom = sin(PI * halo.phase) * motion;
  // An early parry intercepts the wind-up. Carry the wrists from that
  // exact point to the crossing, hold the bind, then throw them apart.
  if (clash < halo.clash && !halo.releasing) {
    halo.releasing = true;
    halo.rebound = 0;
    halo.lock = 0.8;
  }
  if (!clash) {
    halo.lock = progress;
    halo.releasing = false;
  }
  halo.rebound = min(1, halo.rebound + dt / 0.376);
  halo.clash = clash;
  const kick = sin(PI * halo.rebound ** 0.61) ** 2 * motion;
  const t = clash ? mix(halo.lock, 0.8, ease(clash)) : progress;
  const grip = halo.releasing ? ease(clash) : 1;
  const sweep = direction < 0 && t > 0;
  const flinch =
    0.897 * kick + (1 - ease((1 - hit) / 0.49)) * ease((1 - hit) / 0.117) * (1 - clash);
  const fall = ease(defeat),
    stagger = ease(flow.stagger) * (1 - clash);
  const special = t || clash;
  const cut = special ? 0 : attack ? 1 : ease(recovery * 1.45);
  const cast = special ? grip * ease(t / 0.42) * (1 - ease((t - 0.864) / 0.136)) : 0;
  const force = max(cut, cast);
  const load = special ? cast : max(cut, ease((wind - 0.28) / 0.72));
  const beat = special ? ease((t - 0.607) / 0.173) : ease(((attack || 1) - 0.032) / 0.697);
  const advance = force * beat;
  const coil = load - advance;
  // The third eye opens a beat before release and dims when the guard breaks.
  const pupil = (0.27 + 0.131 * phase + 0.41 * coil + 0.089 * bloom) * (1 - 0.77 * stagger);
  m.thirdEye?.scale.set(pupil * (1 + 0.491 * coil), pupil, 1);
  const calm = (1 - max(load, stagger, fall)) * motion;
  const breath = sin(time * 2.45) * motion;
  const sway = sin(time * 1.83) * calm;
  const yaw = direction * (0.64 * coil - 0.41 * advance) + 0.12 * sway;
  const drop = stagger * 0.432 + fall * 0.905;
  // The pelvis commits first. The high hovering silhouette compresses
  // down and over the swords just as their points meet.
  m.hips.position.set(
    0.088 * sway + 0.092 * yaw,
    1.54 +
      0.082 * breath +
      phase * 0.105 +
      0.213 * bloom +
      0.313 * coil -
      0.347 * advance +
      0.134 * kick -
      drop,
    0.119 * cos(time * 1.82) * calm -
      0.233 * coil +
      0.247 * advance -
      0.126 * flinch -
      0.167 * kick -
      0.412 * fall,
  );
  m.hips.rotation.set(
    0.045 + 0.093 * advance - 0.055 * coil - 0.174 * fall,
    0.469 * yaw,
    -0.072 * sway + 0.083 * yaw + 0.137 * flinch + 0.31 * fall,
    "YXZ",
  );
  m.body.rotation.set(
    0.05 +
      0.052 * run +
      0.044 * breath -
      0.284 * coil +
      0.457 * advance -
      0.295 * flinch +
      0.545 * stagger -
      0.634 * kick -
      0.348 * fall -
      0.201 * bloom,
    0.531 * yaw,
    -0.137 * yaw + 0.08 * sway - 0.15 * flinch - 0.339 * fall,
    "YXZ",
  );
  m.head.rotation.set(
    0.099 -
      0.071 * breath +
      0.337 * coil -
      0.366 * advance +
      0.243 * stagger -
      0.372 * kick -
      0.221 * flinch -
      0.429 * bloom -
      0.542 * fall,
    -0.845 * yaw + 0.058 * cos(1.6 * time) * calm + 0.211 * flinch,
    0.086 * sin(2.79 * time) * calm + 0.203 * yaw,
    "YXZ",
  );

  halo.spin += dt * motion * (0.354 + 0.635 * phase + coil * 1.95 + advance * 5.9 + 3.8 * fall);
  m.halo.position.y = 0.903;
  m.halo.rotation.z = halo.spin;
  m.halo.scale.setScalar(1 + phase * 0.133 - 0.668 * fall);
  m.orbit.rotation.z = -halo.spin * 0.616;
  m.orbit.rotation.y = 0.116 * sin(time * 1.7) * motion;
  m.orbit.scale.setScalar(
    1 +
      0.044 * breath +
      0.159 * phase +
      0.084 * bloom +
      0.199 * coil +
      0.16 * kick -
      0.183 * advance +
      fall * 0.49,
  );
  for (const { s, mask, cloth, folds } of m.regalia) {
    const wave = sin(3.42 * time + s) * motion;
    const ripple = motion * (0.62 + 0.29 * run + 0.52 * advance + 0.68 * kick + 0.41 * phase);
    folds[0] = ripple * cos(time * 5.84 + 0.951 * s);
    folds[1] = -ripple * sin(time * 5.84 + 0.951 * s);
    const unfold = ease((halo.phase - 0.12) / 0.81);
    mask.visible = unfold > 0.035;
    mask.scale.setScalar(unfold * 0.744);
    mask.position.set(
      s * (0.393 * unfold + 0.026 * wave + 0.161 * coil + 0.116 * kick + 0.75 * fall),
      0.038 + 0.049 * wave + 0.091 * coil + 0.321 * fall,
      -0.144 + 0.083 * unfold,
    );
    mask.rotation.set(
      -0.088 + 0.081 * wave,
      0.773 * s - 0.409 * s * advance + 0.194 * wave,
      -s * (0.161 + 0.077 * wave),
    );
    cloth.rotation.set(
      0.088 + 0.102 * wave + 0.181 * coil + 0.311 * advance + 0.09 * run,
      -s * (0.121 + 0.184 * wave + 0.104 * phase) - 0.294 * yaw,
      s * (0.094 + 0.089 * wave + 0.099 * phase + 0.143 * coil + 0.358 * advance),
    );
  }
  for (const { s, thigh, knee, foot } of m.legs) {
    const lift = s < 0 ? 1 : 0,
      cycle = 0.121 * sin(time * 2.45 + 0.88 * s) * motion;
    thigh.rotation.set(
      -0.131 - lift * 0.638 + cycle - 0.284 * coil + 0.447 * advance - 0.54 * stagger,
      -s * 0.115,
      s * (0.171 + 0.109 * lift + 0.126 * coil),
    );
    knee.rotation.x =
      0.676 + lift * 0.38 - cycle + 0.239 * advance + 0.521 * stagger + 0.352 * fall;
    foot.rotation.x = 0.521 - 0.381 * lift + cycle;
  }

  pivot.multiplyQuaternions(m.hips.quaternion, m.body.quaternion);
  for (const [i, { s, k, arm, elbow, hand }] of m.arms.entries()) {
    const wrist = flow.arms[i];
    const tier = 1 - k;
    const wave = sin(time * 2.43 + 0.88 * k + 0.84 * s) * motion;
    const side = s * direction;
    const lead = side > 0;
    const ready = special
      ? grip * ease((t - 0.041 * k) / 0.511) * (1 - ease((t - 0.864) / 0.136))
      : max(cut, ease((wind - 0.23 - 0.075 * k) / (0.77 - 0.075 * k)));
    const release = special
      ? ease((t - 0.641 - 0.011 * k) / (0.159 - 0.011 * k))
      : ease(((attack || 1) - 0.054 - k * 0.071 - (lead ? 0 : 0.126)) / 0.684);
    const strike = release * force;

    // Idle alternates a high guard, a wide pair and a reversed pair.
    const high = k === 0,
      mid = k === 1;
    let x = (mid ? 1.003 : high ? 0.716 : 0.627) + 0.061 * wave + 0.091 * phase;
    let y = 0.488 + 0.446 * tier + 0.077 * wave;
    let z = (mid ? 0.139 : high ? 0.274 : 0.331) + 0.103 * sin(time * 2.12 - k) * motion;
    let yaw = s * ((high ? 1.68 : mid ? 1.209 : 0.844) + 0.207 * wave + 0.112 * phase);
    let pitch = (high ? 0.929 : mid ? 0.033 : -0.861) + 0.137 * wave - 0.095 * s;
    let bank = -s * (0.342 + 0.186 * wave);
    if (sweep && !reduced) {
      // At full extension the arm stacks are staggered in depth. The
      // second pair skims the waist and the third catches a low dodge.
      const arc = ease((t - 0.526 - 0.033 * k) / 0.206) * cast;
      x = mix(x, 0.528, ready) + 0.449 * arc;
      y = mix(y, 0.326 + 0.452 * tier, ready) - 0.047 * arc;
      z = mix(z, 0.233 + 0.173 * tier, ready) - 0.162 * arc;
      yaw =
        mix(yaw, s * (1.113 - 0.352 * tier), ready) +
        arc * (s * (0.439 + 0.352 * tier) - 0.265 * tier);
      pitch =
        mix(pitch, s * 0.847 - 0.14 * tier, ready) - arc * (s * 0.847 + 0.42 - 0.264 * tier);
      bank = mix(bank, 0.79 * s, ready);
    } else if (special) {
      // Draw back in a twisting fan, then converge on the hero's guard.
      const dx = high ? 0.382 : mid ? 0.627 : 0.346,
        dy = 0.161 + 0.322 * tier,
        dz = mid ? 0.594 : 0.491;
      const drawnX = high ? 0.447 : mid ? 0.922 : 0.732;
      x = mix(x, drawnX, ready) + strike * (dx - drawnX);
      y = mix(y, 0.58 + 0.589 * tier, ready) + strike * (dy - 0.58 - 0.589 * tier);
      z = mix(z, -0.174 + 0.12 * tier, ready) + strike * (dz + 0.174 - 0.12 * tier);
      const horizontal = -s * dx - m.hips.position.x;
      const depth = 1.55 - dz - m.hips.position.z;
      const height = 0.9 - m.hips.position.y - 0.066 - dy;
      const a = s * (1.92 + 0.296 * side),
        b = 0.81 * tier - 0.139 * side;
      yaw = mix(yaw, a, ready) + strike * (Math.atan2(horizontal, depth) - a);
      pitch =
        mix(pitch, b, ready) +
        strike * (Math.atan2(height, Math.hypot(horizontal, depth)) - 0.076 - b);
      bank = mix(bank, -s * 0.851, ready) + strike * s * 0.778;
    } else {
      // One side reaches over its shoulder while the other rises from
      // below. The return passes the opposite shoulder before unwinding.
      const a = s * (lead ? 1.669 : 0.63),
        b = lead ? 0.97 + 0.251 * tier : -0.29 + 0.662 * tier;
      yaw = mix(yaw, a, ready) + strike * (-s * (0.757 - 0.253 * tier) - a);
      pitch = mix(pitch, b, ready) + strike * (-0.435 + 0.343 * tier - b);
      bank = mix(bank, -s * (lead ? 0.513 : 1.314), ready) + strike * s * 1.622;
      x = mix(x, 0.67 + 0.093 * k, ready) + strike * (-0.439 - 0.027 * k);
      y = mix(y, (lead ? 0.853 : 0.148) + 0.313 * tier, ready) + strike * (lead ? -0.792 : 0.315);
      z = mix(z, lead ? -0.143 : 0.37, ready) + strike * ((lead ? 0.846 : 0.333) - 0.061 * k);
    }
    const broken = max(stagger, fall);
    target.set(
      s * (mix(x, 0.617 + 0.191 * fall, broken) + 0.183 * flinch),
      mix(y, -0.172 + 0.29 * tier + 0.831 * fall + 0.616 * kick, broken),
      z - 0.372 * flinch - 0.279 * broken,
    );
    pole.set(s * 0.914, high ? 0.1 : -0.641, -0.918);
    facing.setFromEuler(
      angles.set(
        -mix(pitch, -0.781 + 0.373 * tier + 1.607 * fall + 1.068 * kick, broken),
        yaw + flinch * s * 0.427 + fall * s * 1.347,
        bank,
        "YXZ",
      ),
    );
    wrist.guide(target, facing, dt, force ? 23 : 8.1 + 7.9 * kick, strike);
    // A low guard drags the curved tip close to the platform. Correct
    // its pitch after damping, so a falling wrist cannot bury the blade.
    const height = m.hips.position.y + target.y;
    if (height < 1.7) {
      angles.setFromQuaternion(facing, "YXZ");
      const rise = 0.17 * cos(angles.z);
      const floor = Math.asin(saturate(height / Math.hypot(1.62, rise))) + Math.atan2(rise, 1.62);
      if (angles.x > floor) {
        angles.x = floor;
        facing.setFromEuler(angles);
        wrist.orientation.copy(facing);
      }
    }
    limb(pivot, arm, elbow, hand, -1, wrist, dt);
  }
  // Solve in the spinning character frame. A three-quarter turn at
  // impact puts the right-hand blades through the centre of the ring.
  if (sweep && !reduced) m.hips.rotateOnWorldAxis(vertical, turn * ease((t - 0.478) / 0.478));
  if (defeat) collapse(m, defeat);
}
