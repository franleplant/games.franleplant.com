import { clamp, ease, mix, type Pose, type Mark } from "./combat-fx.ts";
import { fx, move, type Enemy } from "./sim.ts";

const { sin, PI, max, floor } = Math;
const beat = (n: number) => n - floor(n);
const pulse = (n: number) => sin(PI * clamp(n));
const smooth = (n: number) => n * n * (3 - 2 * n);

// A projectile's impact and the next windup can share a simulation tick.
// Keep contact recovery associated with the attack that actually landed.
export function impactAge(e: Enemy, marks: Mark[], t: number) {
  const landed = marks.findLast(
    (m) =>
      m.id === e.id &&
      m.start <= t &&
      (m.kind === fx.hit || m.kind === fx.evade),
  );
  return landed?.attack === e.move ? t - landed.start : 1;
}

// A chained wave starts on the melee contact tick. Its short windup includes
// the step back to casting distance. Preserve the thrust through contact.
export function waveStep(e: Enemy, fraction: number) {
  if (!e.tell || e.move !== move.wave || e.windup > 32 || e.x > 270) return 1;
  return clamp((e.windup - e.tell + fraction - 1.5) / 8);
}

// The engine resolves damage immediately. Until the sword or spell arrives
// keep the previous HP and seal count without delaying a new attack warning.
export function visibleBoss(boss: Enemy | undefined, marks: Mark[], t: number) {
  const delayed = marks.find(
    (m) => m.held?.kind === 6 && m.damage && m.start > t,
  );
  const broken = marks.some(
    (m) => m.kind === fx.break && t >= m.start && t - m.start < 1,
  );
  const before = delayed?.held;
  if (!before) return { boss, broken };
  if (!boss || boss.retreat)
    return {
      boss: { ...before, tell: 0, shot: -1, chain: 0 },
      pending: delayed.kind,
      broken,
    };
  return { boss: { ...boss, hp: before.hp }, broken };
}

// At contact the engine can be several ticks into retreat. Catch up over a
// single recovery step instead of popping straight to that position.
export function recoverPose(p: Pose, before: Pose, age: number) {
  const f = smooth(clamp((age - 0.042) / 0.23));
  if (f >= 1) return p;
  if (f === 0) return before;
  const air = p.sprite === 4;
  return {
    ...p,
    x: mix(before.x, p.x, f),
    y: mix(before.y + (air ? (p.size - before.size) / 2 : 0), p.y, f),
  };
}

// Height and horizontal pivot of each cel. Frame 2 doubles as a stagger
// for grounded enemies. Register to the hips, independent of weapon length.
const registration: [number, number][][] = [
  [
    [0.68, 0.45],
    [0.85, 0.42],
    [0.7, 0.5],
    [0.7, 0.49],
    [0.64, 0.47],
    [0.54, 0.59],
  ],
  [
    [0.56, 0.5],
    [0.48, 0.53],
    [0.72, 0.45],
    [0.61, 0.5],
    [0.58, 0.51],
    [0.65, 0.53],
  ],
  [
    [0.54, 0.51],
    [0.54, 0.51],
    [0.5, 0.5],
  ],
  [
    [1.16, 0.5],
    [0.94, 0.56],
    [0.88, 0.55],
    [1.19, 0.56],
    [1.08, 0.53],
    [1.19, 0.48],
    [0.94, 0.58],
    [0.98, 0.596],
    [1.1, 0.453],
    [1.16, 0.56],
    [1.14, 0.57],
    [0.96, 0.6],
  ],
  [
    [0.9, 0.55],
    [0.73, 0.61],
    [0.83, 0.47],
    [0.89, 0.53],
    [1.06, 0.5],
    [0.68, 0.62],
  ],
  [
    [1.46, 0.58],
    [1.81, 0.5],
    [1.13, 0.47],
    [1.13, 0.37],
    [1.27, 0.38],
    [1.42, 0.38],
    [1.08, 0.595],
    [1.1, 0.58],
    [1.37, 0.48],
  ],
];

type Motion = {
  e: Enemy;
  escort?: boolean;
  stage: number;
  bossId?: number;
  skeletal?: boolean;
  time: number;
  fraction: number;
  ratio: number;
  incoming: number;
  recoil: number;
  reduced: boolean;
  prev?: Enemy;
};
export function enemyPose({
  e,
  escort = false,
  stage,
  bossId = (stage - 1) % 3,
  skeletal = false,
  time,
  fraction,
  ratio,
  incoming,
  recoil,
  reduced,
  prev,
}: Motion): Pose {
  const boss = e.kind === 6;
  // Both renderers use the same grounded, winged and hovering locomotion.
  // Keeper artwork is selected independently of this motion family.
  const sprite = boss
    ? ([3, 4, 5, 4, 5, 3, 4, 5, 4][bossId] ?? 5)
    : ([0, 0, 1, 2, 3, 4, 5, 0, 3, 4][e.kind] ?? 0);
  const air = sprite === 2 || sprite === 4;
  const captain = e.leader && !e.slot;
  const tell = e.tell > 0;
  const left = e.tell - fraction;
  const progress = tell ? clamp(1 - left / e.windup) : 0;
  const speed = [2.35, 2.62, 4.9, 1.31, 1, 1.52][sprite];
  const phase = beat(time * speed * (e.soaked ? 0.68 : 1) + e.id * 0.38197);
  const walking =
    !tell && !e.retreat && !e.stun && !e.open && (!prev || prev.x > e.x);
  const leap = mix(prev?.leap ?? e.leap, e.leap, fraction) / 100;
  const step = reduced || !walking || skeletal ? 0 : pulse(beat(phase * 2));
  const retreat = clamp((e.retreat - fraction) / (boss ? 18 : 11));
  const position = mix(prev?.x ?? e.x, e.x, fraction) * ratio;
  const rest = max(boss ? 1.46 : air ? 0.72 : 0.88, position);
  const rush =
    e.move === move.rush ||
    e.move === move.feint ||
    e.move === move.blink ||
    e.move === move.brace;
  const wave = e.move === move.wave;
  const windup = rush
    ? 10
    : e.move === move.slam
      ? 8
      : e.move === move.howl
        ? 12
        : 6;
  const committed =
    !(e.leader && e.slot) &&
    (rush ||
      e.move === move.slam ||
      e.move === move.slash ||
      e.move === move.wall ||
      e.move === move.pounce ||
      e.move === move.howl);
  // Close the remaining gap only on the final frames. Keep the attacking
  // silhouette through hit stop and plant again before the next windup.
  const attack = committed && tell ? clamp(1 - left / windup) ** 1.62 : 0;
  const impact = committed ? 1 - ease((incoming - 0.055) / 0.26) : 0;
  const contact = max(attack, impact);
  // Register the imp's edge, wolf's muzzle, bat's leading wing and ogre's
  // haft against the front of the guard. Captains have a longer stride.
  const cleave = captain ? 0.84 : e.kind === 4 ? 0.78 : 0.71;
  const target =
    boss && skeletal
      ? rush
        ? 1.28
        : 1.07
      : [
          0.62,
          captain ? 0.74 : 0.62,
          0.62,
          boss ? (rush ? 0.96 : 0.87) : cleave,
          1.28,
          skeletal ? 1.19 : 1.14,
        ][sprite];
  let x =
    mix(rest, target, contact) + recoil * (boss ? 0.078 : 0.15) * (1 - contact);
  let y = -leap - step * (sprite === 3 ? 0.037 : 0.072);
  let angle = 0;
  let frame = 0;
  let scale =
    boss && sprite !== 5 ? (sprite === 4 ? 1.62 : 1.25) : captain ? 1.2 : 1;
  // A second strike can begin at arm's length. Backstep before conjuring
  // the projectile to leave visible travel room even on narrow phones.
  if (wave && boss) {
    const backstep = waveStep(e, fraction);
    const retreating = tell
      ? ease((e.windup - left) / 6)
      : e.open
        ? 1 - ease(incoming / 0.37)
        : 0;
    if (backstep < 1) {
      x = mix(
        skeletal ? (sprite === 5 ? 1.28 : 1.07) : sprite === 5 ? 1.14 : 0.87,
        max(2.86, rest),
        smooth(backstep),
      );
      if (!reduced) y -= 0.22 * pulse(backstep);
    } else {
      x += max(0, 2.86 - rest) * retreating;
      if (tell && !reduced) y -= 0.16 * pulse((e.windup - left) / 6);
    }
  }
  if (air) {
    const altitude = sprite === 2 ? 1.17 : boss ? 0.29 : 0.84;
    y -= altitude + (reduced ? 0 : sin(time * 4 + e.id) * 0.084);
  }
  if (e.retreat && !air) y -= pulse(retreat) * (boss ? 0.3 : 0.16);

  switch (sprite) {
    case 0: {
      if (e.leader && e.slot && tell) {
        // Imps on the flanks brace on the road, then run as the wall advances.
        if (e.move === move.wall && left < 14) {
          frame = [0, 3, 4, 3][floor(phase * 4)];
          if (!reduced) y -= 0.044 * pulse(beat(phase * 2));
        } else if (e.move === move.wall) {
          // The rear imp sets its foot first. The other gathers its knee
          // later, shifting its weight forward as the shield lifts.
          const prep = (e.windup - left) / (e.windup - 14);
          const rear = e.slot === 3;
          const shift = prep + (rear ? 0.46 : 0);
          frame = shift < 0.41 || shift >= 1.16 ? 0 : shift < 0.79 ? 3 : 4;
          if (!reduced) angle = 0.072 * sin(2 * PI * shift);
        } else if (!reduced) angle = 0.049 * sin(time * 7 + e.slot);
      } else if (contact > 0.08) {
        frame = 5;
        y -= 0.21 * contact;
      } else if (tell) {
        frame = progress > 0.3 ? 1 : 3;
        y -= 0.14 * pulse((progress - 0.29) * 1.42);
      } else if (walking) frame = [0, 3, 4, 3][floor(phase * 4)];
      else if (e.open || e.retreat) frame = 3;
      break;
    }
    case 1: {
      if (tell) {
        const spring = e.move === move.howl ? 15 : 10;
        frame =
          left > spring
            ? 1
            : left > spring * 0.67
              ? 5
              : left > spring * 0.25
                ? 0
                : 4;
        if (
          e.move === move.howl &&
          left > spring + 4 &&
          progress > 0.13 + e.slot * 0.054
        )
          frame = 5;
        x += 0.085 * max(0, 1 - progress * 1.65);
      } else if (impact > 0.1) frame = 4;
      else if (walking) frame = [5, 0, 4, 3][floor(phase * 4)];
      else frame = e.retreat ? 3 : 1;
      y -= 0.19 * contact;
      if (walking && !skeletal) y -= 0.058 * pulse(phase * 2);
      if (tell && left > 10) angle = 0.07 * sin(progress * PI);
      break;
    }
    case 2:
      frame = contact > 0.16 ? 0 : Number(phase > 0.5);
      y = mix(y, -0.43, contact);
      angle = -0.43 * contact;
      break;
    case 3:
      if (e.retreat || (recoil > 0.42 && e.open)) frame = 8;
      else if (impact > 0.26) frame = rush ? 7 : 6;
      else if (e.open || e.shot >= 0) frame = 6;
      else if (tell) {
        if (e.move === move.wall) frame = left > 14 ? 11 : left > 3 ? 5 : 6;
        else if (rush) frame = left > 11 ? 4 : 7;
        else
          frame =
            left < 2.3
              ? 6
              : left < (wave ? 27 : 17)
                ? 5
                : progress > 0.12
                  ? 4
                  : 3;
      } else if (walking) frame = [3, 9, 10, 4][floor(phase * 4)];
      else frame = 3;
      break;
    case 4: {
      const rain = e.move === move.rain;
      if (e.open || e.stun) frame = 2;
      else if (e.retreat) frame = 3;
      else if (e.shot >= 0) frame = rain ? 4 : 5;
      else if (tell)
        frame =
          left <= (rain ? 33 : e.move === move.volley ? 20 : 26)
            ? rain
              ? 4
              : 1
            : 3;
      if (tell) {
        y -= (rain ? 0.38 : 0.18) * pulse(progress);
        angle = -0.094 * pulse(progress);
      }
      if (e.open) y += boss ? 0.21 : 0.32;
      break;
    }
    case 5: {
      const falseStep = e.move === move.feint && left > 15;
      if (impact > 0.5) frame = 6;
      else if (e.retreat) frame = retreat > 0.54 ? 8 : retreat > 0.22 ? 5 : 3;
      else if (e.open) frame = recoil > 0.33 ? 8 : incoming < 0.26 ? 7 : 2;
      else if (e.shot >= 0) frame = 7;
      else if (tell && wave) frame = left > 30 ? 3 : left > 23 ? 1 : 6;
      else if (tell && falseStep) {
        frame = left > 33 ? 4 : left > 25 ? 1 : left > 21 ? 5 : 3;
        y -= 0.21 * pulse((25 - left) / 10);
      } else if (tell) {
        frame =
          left <= 2.4
            ? 6
            : left <= 5.3
              ? 5
              : left <= 10
                ? 4
                : left <= 16
                  ? 3
                  : progress > 0.24
                    ? 1
                    : 3;
        y -= 0.15 * pulse((10 - left) / 8);
        // Transfer weight from the back leg to the leading foot.
        x += 0.1 * sin(PI * progress * 1.5) * (1 - contact);
        angle = 0.067 * sin(PI * progress * 2) * (1 - contact);
      } else if (walking) frame = [3, 4, 5, 4][floor(phase * 4)];
      break;
    }
  }
  if (boss && wave) {
    const step = waveStep(e, fraction);
    if (step < 1) {
      // Match each family's shot, recoil and next windup registration.
      if (sprite === 4) frame = step === 0 ? 5 : step < 0.64 ? 3 : 1;
      else frame = step === 0 ? 6 : step < 0.64 ? 8 : sprite === 5 ? 3 : 4;
      if (!reduced) angle += 0.077 * pulse(step);
    }
  }
  if (e.leader && e.stun) {
    const fall = clamp((14 - e.stun + fraction) / 12);
    frame = 2;
    y -= 0.34 * pulse(fall);
    angle = fall * 1.32;
  }
  if (e.leader && e.move === move.howl) {
    // Spread the pack in two ranks. Each rear wolf springs earlier and
    // lands on a higher line, keeping its muzzle above the next one's tail.
    const flight = tell ? pulse((17 - left) / 17) : 0;
    const rear = e.slot % 2;
    const spread = [0.28, 0.13, -0.005, -0.116][e.slot];
    x -= spread * (1 - contact);
    y -= rear * (0.099 + 0.41 * flight);
    if (e.slot) {
      scale *= 0.84;
      if (tell && left > 4 && left < 16 && !e.stun)
        frame = left > 11 + rear * 2 ? 5 : left > 7 - rear * 2 ? 0 : 4;
    }
  }
  if (e.leader && e.slot) {
    const depth = (e.slot % 2 ? 1 : 0) + e.slot * 0.18;
    scale *= 1 - 0.135 * depth;
    if (sprite !== 0 && (!skeletal || air)) y -= 0.136 * depth;
  }
  let depth: number | undefined;
  if (skeletal && escort && !boss) {
    // Leave the keeper's silhouette and warning clear. Support casters
    // advance on the far edge of the paving and flyers take the high lane.
    const spread =
      (1 - contact) * smooth(clamp((728 - position / ratio) / 220));
    const archer = e.kind === 7;
    const caster = e.kind === 5 || e.kind === 9;
    depth = mix(groundLane(e), -0.265, spread) * (1 - contact);
    x -= spread * (archer ? 0.97 : caster ? 0.86 : 0.17);
    y += air ? -spread * (caster ? 0.94 : 0.58) : depth;
    scale *= 1 - spread * 0.125;
  } else if (skeletal && !boss && !air) {
    // Send the front and rear ranks through different depths of the road.
    // On the last few steps, close from either flank onto the hero's lane.
    const lane = (depth = groundLane(e) * (1 - contact));
    y += lane;
    scale *= 1 + lane * 0.39;
  } else if (!boss && !e.leader && !air && !contact) {
    const depth = (e.id % 3) * 0.037;
    y -= depth;
    scale *= 1 - depth;
  }
  const frames = registration[sprite] ?? registration[0];
  const safeFrame = frame >= 0 && frame < frames.length ? frame : 0;
  const [height, anchor] = frames[safeFrame] ?? frames[0];
  // A rig never changes scale when bending or drawing a weapon.
  const rigSize = boss
    ? ([1.48, 1.31, 1.43, 1.34, 1.35, 1.52, 1.28, 1.44, 1.39][bossId] ?? 1.41)
    : ([1, 0.71, 0.74, 0.62, 1.131, 0.856, 1.42, 0.87, 1.05, 0.92][e.kind] ??
        0.8) * scale;
  angle += recoil * (boss ? 0.076 : 0.24) * (1 - contact);
  return {
    depth,
    x,
    y,
    frame,
    sprite,
    anchor,
    size: skeletal ? rigSize : height * scale,
    angle: reduced ? 0 : angle,
  };
}

export function groundLane(e: Enemy) {
  if (e.kind === 6) return 0;
  return e.leader
    ? ([0, 0.112, -0.132, 0.067][e.slot] ?? 0)
    : [-0.14, 0.12, -0.029, 0.065][e.id % 4];
}
