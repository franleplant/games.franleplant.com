import {
  clamp,
  decisiveContact,
  ease,
  impactWeight,
  mix,
  type Mark,
} from "./combat-fx.ts";
import { dashPhase, dashPose, type Cast } from "./hero-motion.ts";
import { fx, gate } from "./sim.ts";

const { max, min } = Math;
function smooth(x: number) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

function push(age: number, rise: number, hold: number, end: number) {
  return smooth(age / rise) * (1 - smooth((age - hold) / (end - hold)));
}

// Critical damping from peak displacement, sampled on the contact clock.
// A held frame or a skipped frame can't add velocity to the next impulse.
function recover(age: number, rate: number) {
  const u = age * rate;
  return (1 + u) * Math.exp(-u);
}

// Compose around the two fighters rather than the screen center. A keeper
// knockdown gets one long camera move. Rapid basic attacks leave it alone.
export function cameraMove(
  t: number,
  travel: number,
  marks: Mark[],
  casts: Cast[],
  portrait: boolean,
  reduced: boolean,
) {
  let finishing = 0,
    invoking = 0,
    recoil = 0,
    focus = 0,
    dash = 0,
    headroom = 0,
    vault = 0,
    forward = 0,
    thud = 0,
    jolt = 0,
    clash = 0,
    strike = 0;
  for (const cast of casts) {
    const age = t - cast.start;
    if (cast.kind >= fx.fury) {
      invoking = max(invoking, push(age, 0.172, 0.258, 0.78));
    } else if (cast.kind === fx.dash) {
      dash = max(dash, push(age, 0.178, 0.224, 0.5));
      if (!reduced && age >= 0 && age < 0.6) {
        // The Lord adds up to .54 heights to the vault. Reserve space for
        // the inverted boots and blade before the feet leave the ground.
        const phase = dashPhase(age);
        vault = max(vault, phase.vault, push(age - 0.202, 0.148, 0.23, 0.398));
        headroom = max(
          headroom,
          min(3.25, 1.48 - dashPose(cast, age, false).y + 0.54 * phase.vault),
        );
      }
    }
  }
  for (const m of marks) {
    const age = t - m.start;
    if (!reduced && m.target && age >= 0 && age < 0.24) {
      const { slam, weight, overload, moon } = impactWeight(m);
      // Use the strongest contact on each axis across a chain or seal break.
      if (slam || m.kind === fx.star) {
        thud = max(thud, weight * recover(age, 34));
      } else if (overload || m.kind === fx.parry || m.kind === fx.reflect) {
        jolt = max(jolt, recover(age, 63));
      } else if (m.kind === fx.dash || moon || m.damage < 0) {
        forward = max(forward, recover(age, 39));
      } else if (m.kind === fx.tide || m.kind === fx.shatter) {
        forward = max(forward, 0.44 * recover(age, 42));
      }
    }
    if (m.target === -6) {
      finishing = push(age + 0.038, 0.25, 0.42, 0.82);
      focus = push(age + 0.079, 0.132, 0.52, 0.92);
      if (age >= 0) recoil = max(recoil, 1 - ease(age / 0.34));
    } else if (decisiveContact(m)) {
      // Anchor to arrival, even if the return cut launched several ticks
      // earlier. A simultaneous seal break shares the same lens move.
      clash = max(clash, push(age, 0.095, 0.135, 0.46));
    } else if (m.kind === fx.rout) {
      strike = max(strike, push(age, 0.103, 0.139, 0.48));
      if (age >= 0) recoil = max(recoil, 0.49 * (1 - ease(age / 0.31)));
    } else if (m.kind === fx.fox) {
      invoking = max(
        invoking,
        (m.x === 9 ? 1 : 0.58) * push(age, 0.154, 0.233, 0.65),
      );
    } else if (
      age >= 0 &&
      m.target < 0 &&
      m.kind === fx.finish &&
      m.damage >= 0
    ) {
      recoil = max(recoil, 0.27 * (1 - ease(age / 0.21)));
    }
  }
  const duel = smooth(1 - (gate - travel) / 280);
  const press = max(finishing, invoking);
  const zoom =
    1 +
    max(0.028 * forward, 0.025 * thud, 0.015 * jolt) +
    (portrait ? 0.039 : 0.086) * duel +
    max(
      finishing * (portrait ? 0.243 : 0.349),
      invoking * (portrait ? 0.131 : 0.178),
      0.074 * clash,
      0.085 * strike,
      0.047 * dash,
    );
  return {
    zoom: reduced ? 1 : zoom,
    headroom,
    vault,
    pan: 0.011 * forward - 0.007 * jolt,
    drop: 0.051 * thud - 0.018 * jolt,
    // Follow the blade through but keep some space for the hero's rear foot.
    center: 0.38 + 0.165 * finishing + 0.219 * dash - 0.079 * invoking,
    clash: reduced ? 0 : clash,
    shade:
      (reduced ? 0.42 : 1) * max(0.54 * focus, 0.24 * invoking, 0.14 * strike),
    shake: reduced ? 0 : recoil * (0.047 + 0.017 * press),
    finishing,
  };
}

// Scale and translate the whole scene, including the road and spell paths.
// Clip the lens travel to the distance between the hero and the furthest
// active warning, then ease the landing shot back to the road's horizon.
export function framing(
  shot: ReturnType<typeof cameraMove>,
  hero: number,
  right: number,
  floor: number,
  body: number,
) {
  const left = 0.155 - 0.027 * shot.finishing;
  const span = max(right - hero, 0.41);
  const tilt = body * (0.41 + shot.finishing * 0.1);
  // In screen space the highest point is floor - tilt - zoom *
  // (height - tilt). Include the worst upward impulse and camera shake.
  const shake = 0.008 + max(0.029, shot.shake * 0.66) + max(0, -shot.drop);
  function ceiling(height: number) {
    const span = body * (height + shake) - tilt;
    return span > 0 ? max(1, (floor - tilt) / span) : Infinity;
  }
  // Interpolate the lens limit, so a concurrent keeper finish eases out
  // over the whole launch instead of snapping back at the vault apex.
  const push = max(
    1,
    min(shot.zoom, (0.978 - left) / span, ceiling(shot.headroom)),
  );
  const zoom = mix(push, min(push, ceiling(3.25)), shot.vault);
  const center = mix(shot.center, (hero + right) / 2, shot.clash);
  const shift = max(
    1 - zoom,
    left - hero * zoom,
    min(0, (1 - zoom) * center - shot.pan, 0.978 - right * zoom),
  );
  // Keep the jolt inside the cropped panorama. The floor sits at most
  // 70.4% down the screen. At the vault ceiling no spare crop may remain.
  const lift = (floor - tilt) * (1 - zoom) + body * shot.drop;
  return {
    zoom,
    shift: zoom === 1 ? 0 : shift,
    lift: max((floor / 0.704) * (1 - zoom), min(0, lift)),
  };
}
