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

// Keep the longer framing moves separate from contact displacement.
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
    peak = 0,
    pan = 0,
    drop = 0,
    clash = 0,
    strike = 0;
  // Angles are in screen space (+y down). Select one whole vector so a
  // simultaneous break and parry can't exceed the strongest hit's budget.
  function kick(age: number, pixels: number, angle: number, rate: number) {
    if (reduced || age < 0 || age >= 0.24) return;
    const amount = pixels * recover(age, rate);
    if (amount <= peak) return;
    peak = amount;
    pan = (amount * Math.cos(angle)) / (portrait ? 1080 : 1920);
    drop = (amount * Math.sin(angle)) / (portrait ? 1920 : 1080);
  }
  for (const cast of casts) {
    const age = t - cast.start;
    if (cast.kind >= fx.fury) {
      invoking = max(invoking, push(age, 0.172, 0.258, 0.78));
      // Starfall has its own delayed, individually timed ground contacts.
      if (
        cast.kind !== fx.storm ||
        !marks.some((m) => m.kind === fx.star && m.tick === cast.start)
      )
        kick(age - 0.15, 7.5, cast.kind === fx.fury ? -2.69 : 1.37, 34);
    } else if (cast.kind === fx.dash) {
      dash = max(dash, push(age, 0.178, 0.224, 0.5));
      if (
        age >= 0.246 &&
        !marks.some(
          (m) => m.kind === fx.dash && m.tick === cast.start && m.target,
        )
      )
        kick(age - 0.246, 3.7, 2.67, 40);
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
      const { slam, overload, moon } = impactWeight(m);
      if (slam) kick(age, m.target === 6 ? 9 : 5, 1.79, 32);
      else if (m.kind === fx.star || m.kind === fx.shatter)
        kick(age, 8, 1.41, 36);
      else if (moon) kick(age, 7, -2.68, 39);
      else if (
        overload ||
        decisiveContact(m) ||
        m.kind === fx.parry ||
        m.kind === fx.reflect
      )
        kick(age, 5.8, -0.87, 48);
      else if (m.kind === fx.dash || m.kind === fx.finish || m.damage < 0)
        kick(age, 4.3, -2.66, 40);
      else if (m.kind === fx.tide || m.kind === fx.bolt || m.kind === fx.hit)
        kick(age, 3.6, m.kind === fx.hit ? 0.48 : -2.56, 43);
      else if (m.kind === fx.cut) kick(age, 1.55, -2.75, 56);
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
  const zoom =
    1 +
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
    pan,
    drop,
    portrait,
    // Follow the blade through but keep some space for the hero's rear foot.
    center: 0.38 + 0.165 * finishing + 0.219 * dash - 0.079 * invoking,
    clash: reduced ? 0 : clash,
    shade:
      (reduced ? 0.42 : 1) * max(0.54 * focus, 0.24 * invoking, 0.14 * strike),
    shake: reduced ? 0 : recoil * 0.006,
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
  const height = floor / (shot.portrait ? 0.66 : 0.704);
  const dy = height * shot.drop;
  const tilt = body * (0.41 + shot.finishing * 0.1);
  // In screen space the highest point is floor - tilt - zoom *
  // (height - tilt). Include the worst upward impulse and camera shake.
  const shake = 0.008 + max(0.029, shot.shake * 0.66);
  function ceiling(height: number) {
    const span = body * (height + shake) - tilt;
    return span > 0 ? max(1, (floor - tilt + min(0, dy)) / span) : Infinity;
  }
  // Interpolate the lens limit, so a concurrent keeper finish eases out
  // over the whole launch instead of snapping back at the vault apex.
  const limit = min((0.978 - left) / span, ceiling(shot.headroom));
  const push = max(1, min(shot.zoom, limit));
  const base = mix(push, min(push, ceiling(3.25)), shot.vault);
  const center = mix(shot.center, (hero + right) / 2, shot.clash);
  // At 1x there is no spare panorama for a translation. Add only the
  // necessary crop about mid-road, preserving the kick at that point.
  const dx = (1 - base) * center + shot.pan;
  const up = (floor - tilt) * (1 - base) + dy;
  const crop = max(
    0,
    2 * dx,
    2 * (1 - base - dx),
    up / floor,
    (height * (1 - base) - up) / (height - floor),
  );
  const zoom = base + min(crop, max(0, limit - base)) * (1 - shot.vault);
  const shift = max(
    1 - zoom,
    left - hero * zoom,
    min(0, dx - (zoom - base) * 0.5, 0.978 - right * zoom),
  );
  // Keep the jolt inside the cropped panorama. On near-square phones
  // the unzoomed rig layer can already extend to the top of the canvas.
  const lift = up - floor * (zoom - base);
  const clearance = zoom * min(0, body * (shot.headroom + shake) - floor);
  return {
    zoom,
    shift: zoom === 1 ? 0 : shift,
    lift: max(clearance, height * (1 - zoom), min(0, lift)),
  };
}
