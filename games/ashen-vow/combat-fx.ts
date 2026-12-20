import { CatmullRomCurve3, Quaternion, Vector3 } from "three";
import type { BladeSample } from "./model-stage.ts";
import type { Rig } from "./model-kit.ts";
import type { OverlayFrame } from "./overlays.ts";
import { dustBank, pitch, rise, roadDebris, terracePrint } from "./stage.ts";
import type { keeperSprites } from "./keeper-cels.ts";
import { fps, fx, move, outcome, type Enemy, type Effect } from "./sim.ts";

const { sin, cos, max, min, PI } = Math;
const tau = PI * 2;
// Hold the contact pose for 2–3 display frames at 60 Hz. Remap the
// remaining lifetime so debris still clears at the original cutoff.
export const debrisDelay = 2.5 / 60;
export const steamDuration = 0.265;
function aftermath(age: number, duration: number) {
  return (age - debrisDelay) / (duration - debrisDelay);
}
export const clamp = (n: number) => min(1, max(0, n));
export const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// Measure to the leading tongue of flame so a close-range cast still has
// a visible approach. Remaining runs from one at release to zero at impact.
export function fireWaveEdge(caster: number, remaining: number) {
  return mix(0.078, max(1.81, caster - 0.84), remaining ** 0.76);
}

// Both the brass clock and the arrows on the ground follow simulation
// time. A feint changes to an actual lunge at the final half second.
export function warningPhase(
  e: Pick<Enemy, "move" | "windup" | "tell">,
  fraction: number,
) {
  const left = max(0, e.tell - fraction);
  const progress = clamp(1 - left / max(1, e.windup));
  return {
    progress,
    urgent: left <= min(15, e.windup * 0.4),
    feint: e.move === move.feint && left > 15,
    closing: clamp(1 - left / 15),
  };
}

// Frames from release to contact. Start raising a queued ranged warning
// before its handoff to the projectile, even on a long flight.
const flightTicks: Record<number, number> = {
  [move.crossfire]: 24,
  [move.snipe]: 13,
  [move.orb]: 22,
  [move.barrage]: 22,
  [move.rain]: 21,
  [move.wave]: 21,
  [move.volley]: 16,
};
export function warningGain(e: Enemy, fraction: number, primary: boolean) {
  if (primary) return 1;
  const left = max(0, e.tell - fraction);
  const release = flightTicks[e.move] ?? 0;
  const ramp = release ? 7 : min(15, e.windup * 0.4);
  return 0.18 + 0.62 * ease(1 - (left - release) / max(1, ramp));
}

export const jade = "#46ffac",
  orange = "#ff7b21",
  aqua = "#25dbff",
  violet = "#ae61ff",
  gold = "#ffbd37",
  red = "#ff3720";
export const colors = [
  "",
  gold,
  gold,
  orange,
  aqua,
  violet,
  jade,
  red,
  aqua,
  orange,
  "#fff3bc",
  gold,
  aqua,
  jade,
  gold,
  gold,
  gold,
  "#fa183e",
  "#44dcff",
  "#e7a0ff",
  "#44dcff",
  "#e7a0ff",
];

// Combat art uses a stage coordinate system with the hero's feet at the
// origin. One unit is the height of the standing swordsman on this device.
export type Pose = {
  keeperCel?: number;
  depth?: number;
  sprite: number;
  frame: number;
  anchor: number;
  x: number;
  y: number;
  size: number;
  angle: number;
};
type AshTail = { start: number; end: number; draw: (t: number) => void };
export type Mark = Effect & {
  keeper?: number;
  start: number;
  y: number;
  scroll: number;
  pose?: Pose;
  ashTail?: AshTail;
  attack?: number;
  slam?: { x: number; y: number };
  contact?: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    angle?: number;
    crossing?: number;
  };
  before?: Pose;
  held?: Enemy;
  flight?: number;
  cause?: number;
  breaksSeal?: boolean;
  parried?: boolean;
  steam?: Point & { along: number; origin: Point };
  tick: number;
  order: number;
};
export type Sprite = HTMLCanvasElement;
type Gfx = CanvasRenderingContext2D;
type Source = HTMLCanvasElement | HTMLImageElement;

// Stroke first so the light plate cuts the inside half of the ink line.
function printCel(
  c: Gfx,
  path: Path2D,
  dye: string,
  ink: string,
  width: number,
) {
  c.lineJoin = "round";
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke(path);
  c.fillStyle = dye;
  c.fill(path);
}

export function decisiveContact(m: Mark) {
  return m.kind === fx.break || (m.kind === fx.riposte && m.target !== 0);
}

// Two presentation frames at 60 Hz, ending before the debris releases.
export function impactFrame(m: Mark, age: number) {
  // Subtracting two tick times can round the third frame just below 2/60.
  return decisiveContact(m) && age >= 0 && age < 2 / 60 - 1e-8;
}

// The keeper index is shared by every foe in the stage. Only a keeper's
// own melee contact should throw a boss-sized fan of stone.
export function impactWeight(m: Mark) {
  const incoming = m.kind === fx.hit || m.kind === fx.evade;
  const boss = incoming && m.target === 6;
  const sweep =
    boss &&
    m.keeper === 2 &&
    (m.attack === move.rush || m.attack === move.feint);
  const slam = incoming && (m.attack === move.slam || m.attack === move.wall);
  const overload = m.kind === fx.bolt && !!m.held?.soaked;
  const moon = moonStrike(m);
  let weight = 0;
  if (slam) weight = boss && m.keeper === 0 ? 1 : 0.66;
  else if (sweep) weight = 0.85;
  else if (m.target === -6 || m.kind === fx.break) weight = 1;
  else if (m.kind === fx.star || overload) weight = 0.78;
  else if (moon || m.kind === fx.shatter) weight = 0.7;
  else if (m.damage < 0 || m.kind === fx.riposte || m.kind === fx.reflect)
    weight = 0.66;
  else if (m.kind === fx.finish) weight = 0.48;
  return { weight, slam, sweep, overload, moon };
}

export function bladeStrike(k: number) {
  return k === fx.cut || k === fx.finish || k === fx.riposte || k === fx.dash;
}

function moonStrike(m: Mark) {
  return m.cause === fx.fury && !!m.damage && bladeStrike(m.kind);
}

type Point = { x: number; y: number };
export type ImpactBlade = {
  hand: Point;
  tip: Point;
  bladeSamples?: readonly BladeSample[];
};

// Solve in screen space so foreshortening and opposing stances agree with
// the visible edges. Reject parallel lines and intersections past a tip.
function crossing(a: ImpactBlade, b: ImpactBlade) {
  const sample = a.bladeSamples?.at(-1);
  const base = sample ? project(sample.base) : a.hand;
  const ax = a.tip.x - base.x,
    ay = a.tip.y - base.y;
  const bx = b.tip.x - b.hand.x,
    by = b.tip.y - b.hand.y;
  const dx = b.hand.x - base.x,
    dy = b.hand.y - base.y;
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-6) return;
  const u = (dx * by - dy * bx) / det;
  const v = (dx * ay - dy * ax) / det;
  if (u < 0 || u > 1 || v < 0 || v > 1) return;
  return {
    x: base.x + u * ax,
    y: base.y + u * ay,
    dx: 0,
    dy: 0,
    angle: Math.atan2(ay, ax),
    crossing: Math.atan2(by, bx),
  };
}

// Latch the nearest point on the cutting edge in chest-relative space.
// A delayed hit can arrive after the sword has passed through the body.
// In that case keep the wound on the near edge of the torso.
export function anchorImpact(
  m: Mark,
  x: number,
  y: number,
  radius: number,
  blade?: ImpactBlade,
  opposing?: ImpactBlade,
) {
  if (blade && opposing) {
    const point = crossing(blade, opposing);
    if (point) m.contact = point;
  }
  // Release debris from the last crossing when the blades separate.
  if (m.contact?.crossing !== undefined) return m.contact;
  if (!m.contact) {
    let dx = 0,
      dy = 0;
    let angle: number | undefined;
    if (blade && (bladeStrike(m.kind) || (m.kind === fx.hit && m.damage))) {
      let { hand, tip } = blade;
      let sample: BladeSample | undefined;
      let nearest = 1 / 30;
      for (const p of blade.bladeSamples ?? []) {
        const dt = Math.abs(p.t - m.start);
        if (dt < nearest) {
          nearest = dt;
          sample = p;
        }
      }
      if (sample) {
        hand = project(sample.base);
        tip = project(sample.tip);
      }
      const vx = tip.x - hand.x,
        vy = tip.y - hand.y;
      if (Math.hypot(vx, vy) > 0.001) angle = Math.atan2(vy, vx);
      const u = clamp(
        ((x - hand.x) * vx + (y - hand.y) * vy) / max(1e-6, vx * vx + vy * vy),
      );
      dx = hand.x + u * vx - x;
      dy = hand.y + u * vy - y;
      // A low cut can pass through the waist well below the chest socket.
      // Preserve that point on the edge. A distant travelling riposte
      // lands at its aim point when the physical sword cannot reach it.
      const distance = Math.hypot(dx, dy > 0 ? dy * 0.46 : dy);
      const scale =
        m.kind === fx.riposte && distance > radius
          ? 0
          : min(1, radius / max(1e-6, distance));
      if (!scale) angle = undefined;
      dx *= scale;
      dy *= scale;
    }
    m.contact = { x, y, dx, dy, angle };
  }
  const hit = m.contact;
  hit.x = x + hit.dx;
  hit.y = y + hit.dy;
  return hit;
}

export function project(p: Vector3) {
  return { x: p.x, y: p.z * pitch - p.y * rise };
}

// Projected heights in standing rig units. Spend most of the sweep on
// the fallen body, with extra reach at either end for weapons and wings.
export function ashHeight(
  kind: number,
  keeper: number | undefined,
  burn: number,
) {
  const crown =
    kind === 6 ? (keeper === 2 ? 0.89 : 0.81) : kind === 3 ? 0.94 : 0.64;
  const floor = kind === 1 ? -0.19 : -0.09;
  return (
    mix(floor, crown, burn) -
    0.26 * clamp(1 - burn * 8) ** 2 +
    0.22 * clamp((burn - 0.88) / 0.12) ** 2
  );
}

// Use the same material response for the graphic and its reflected light.
// A negative target is a killing blow, still on the same surface.
export function contactType(m: Mark) {
  const k = m.kind;
  if (k === fx.break || m.breaksSeal) return "armor";
  if (m.contact?.crossing !== undefined) return "steel";
  if (k === fx.riposte || k === fx.parry) return "steel";
  if (k === fx.hit && !m.damage) return "guard";
  const cause = m.cause ?? k;
  if (
    cause === fx.tide ||
    cause === fx.bolt ||
    cause === fx.shatter ||
    cause === fx.star ||
    cause === fx.frost ||
    cause === fx.storm ||
    (k === fx.hit &&
      (m.attack === move.orb ||
        m.attack === move.rain ||
        m.attack === move.blizzard ||
        m.attack === move.hex ||
        m.attack === move.ritual ||
        m.attack === move.volley))
  )
    return "magic";
  if (k === fx.hit) return "ink";
  if (bladeStrike(k) && m.target) {
    const target = Math.abs(m.target);
    if (target === 4 || target === 8 || (target === 6 && m.keeper !== 0))
      return "armor";
    return "ink";
  }
  return "other";
}

// Canvas Y increases downwards. Send sparks along the contact tangent.
function strikeAngle(kind: number, sweep: boolean) {
  if (sweep) return PI - 0.19;
  if (kind === fx.dash) return -0.09;
  if (kind === fx.finish) return 0.48;
  return -0.55;
}

const inkPalette = {
  steel: "#ff321c",
  seal: "#ffb51b",
  surge: "#ae76ff",
  moon: "#ff1b20",
  winter: "#46dcff",
  sun: "#ffb51b",
  boss: "#ffb51b",
};
type Impact = {
  mark: Mark;
  start: number;
  tier: 1 | 2 | 3;
  style: keyof typeof inkPalette;
};
export type InkFrame = Impact & { paper: boolean; accent: string };

// One exposure per simulation batch. A signature's cast has no target, but
// its opening sword cut, shatter or meteor carries the actual wound socket.
function planImpact(batch: Mark[], outcomes: number): Impact | undefined {
  const signature = batch.find((m) => m.kind >= fx.fury && m.kind <= fx.storm);
  const boss = batch.find((m) => m.target === -6 && m.kind !== fx.banish);
  if (signature) {
    const style =
      signature.kind === fx.fury
        ? "moon"
        : signature.kind === fx.frost
          ? "winter"
          : "sun";
    const hit = batch.find((m) => {
      if (style === "moon") return bladeStrike(m.kind) && m.target;
      return m.kind === (style === "winter" ? fx.shatter : fx.star);
    });
    const mark = boss ?? hit ?? signature;
    return { mark, start: mark.start, tier: 3, style };
  }
  if (boss) return { mark: boss, start: boss.start, tier: 3, style: "boss" };
  const seal = batch.find((m) => m.kind === fx.break);
  if (seal) return { mark: seal, start: seal.start, tier: 2, style: "seal" };
  const surge = outcomes & outcome.resonance;
  const detonation = batch.find(
    (m) =>
      (surge && m.kind === fx.shatter) ||
      (outcomes & outcome.overload && m.kind === fx.bolt && m.target < 0),
  );
  if (detonation)
    return {
      mark: detonation,
      start: detonation.start,
      tier: 2,
      style: "surge",
    };
  // A refund still pulses at 100 ms if the casting spell killed the pack.
  if (surge && batch.length) {
    const mark = batch.find((m) => m.target && m.damage) ?? batch[0];
    return {
      mark,
      start: max(mark.start, mark.tick + 0.1),
      tier: 2,
      style: "surge",
    };
  }
  let first: Mark | undefined;
  for (const m of batch) {
    if (!m.target || (first && first.start <= m.start)) continue;
    if (
      m.kind === fx.parry ||
      m.kind === fx.riposte ||
      m.kind === fx.finish ||
      (m.damage < 0 && bladeStrike(m.kind))
    )
      first = m;
  }
  if (first)
    return { mark: first, start: first.start, tier: 1, style: "steel" };
}

// Order by arrival, since a returning blade can land after the next cast.
// Consume suppressed contacts once, even across skipped paints or a pause.
export function impactTrack(reduced: boolean) {
  const pending: Impact[] = [];
  let active: Impact | undefined;
  const duration = { 1: 0.038, 2: 0.062, 3: 0.083 };
  // Subtraction of tick times can put an exact boundary just inside a beat.
  const epsilon = 1e-8;
  return {
    reset() {
      pending.length = 0;
      active = undefined;
    },
    queue(batch: Mark[], outcomes: number) {
      if (reduced) return;
      const hit = planImpact(batch, outcomes);
      if (!hit) return;
      pending.push(hit);
      pending.sort((a, b) => a.start - b.start);
    },
    sample(t: number): InkFrame | undefined {
      while (pending.length && pending[0].start <= t + epsilon) {
        const next = pending.shift()!;
        if (
          active &&
          next.tier <= active.tier &&
          next.start - active.start + epsilon <
            (next.tier === 1 ? 0.18 : duration[active.tier])
        )
          continue;
        active = next;
      }
      if (!active || t + epsilon < active.start) return;
      const age = t - active.start + epsilon;
      if (age >= duration[active.tier]) return;
      const { style } = active;
      return {
        ...active,
        paper: style === "winter" || (active.tier === 2 && age < 0.028),
        accent: inkPalette[style],
      };
    },
  };
}

function grounded(p: Pose | undefined): p is Pose {
  return (
    !!p && p.sprite !== 2 && p.sprite !== 4 && p.y >= (p.depth ?? 0) - 0.12
  );
}

// Spin freely in flight, then rock onto the nearest face. Measure
// the rotated support point so even the last hop meets its own shadow.
function rubble(c: Gfx, corners: number[][]) {
  const stone = new Path2D();
  for (const [x, y] of corners) stone.lineTo(x, y);
  stone.closePath();
  return (
    height: number,
    w: number,
    h: number,
    angle: number,
    settle: number,
    color: string,
  ) => {
    let flat = angle,
      error = PI;
    if (settle > 0) {
      for (let i = 0; i < corners.length; i++) {
        const [x, y] = corners[i],
          [u, v] = corners[(i + 1) % corners.length];
        const normal = Math.atan2((v - y) * h, (x - u) * w);
        const delta = Math.atan2(sin(normal - angle), cos(normal - angle));
        if (Math.abs(delta) < error) {
          error = Math.abs(delta);
          flat = angle + delta;
        }
      }
    }
    angle = mix(angle, flat, settle);
    const s = sin(angle),
      co = cos(angle);
    let bottom = 0,
      contact = 0;
    for (const [x, y] of corners) {
      const offset = x * w * s + y * h * co;
      if (offset > bottom) {
        bottom = offset;
        contact = x * w * co - y * h * s;
      }
    }
    const load = w / (w + height * 2);
    c.save();
    c.globalAlpha *= 0.12 + 0.8 * load;
    c.translate(contact * load * 0.32, 0);
    c.scale(w * (1.26 - 0.31 * load), w * (0.5 - 0.19 * load));
    c.fillStyle = "#100918";
    c.fill(stone);
    c.restore();
    c.translate(0, -height - mix(h, bottom, load));
    c.rotate(angle);
    c.scale(w, h);
    printCel(c, stone, color, "#24142ace", 0.13);
    return angle;
  };
}

function stoneChips(c: Gfx) {
  const chip = rubble(c, [
    [-1, -0.36],
    [-0.28, -1],
    [0.82, -0.58],
    [1, 0.24],
    [0.21, 0.86],
    [-0.78, 0.55],
  ]);
  const chipFace = new Path2D("M-1 -.36L-.28 -1L.82 -.58L.32 .12Z");
  return (f: number, count: number, side: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const j = i + seed;
      const u = f / (0.49 + 0.12 * cos(j * 5.17));
      const dir = side ? (i % 5 ? side : -side) : i % 2 ? -1 : 1;
      const skip = i % 3 === 1;
      const speed = side && side !== dir ? 0.42 : skip ? 1.15 : 0.84;
      const flight = min(1, u),
        rebound = min(0.35, max(0, u - 1));
      const travel = flight + 0.43 * rebound;
      const dx = dir * (0.045 + speed * travel * (1 + 0.44 * sin(j * 13.8)));
      const arc = flight * (1 - flight) + rebound * (0.35 - rebound);
      const height = arc * (skip ? 0.46 : 1.25) * (1 + 0.55 * cos(j * 8.74));
      const r = 0.029 + 0.014 * sin(j * 8);
      const spin = j + dir * travel * (4.7 + 2 * sin(3 * j));
      c.save();
      c.globalAlpha *= clamp((1 - f) * 6);
      c.translate(dx, 0.046 * sin(j * 9));
      chip(
        height,
        r,
        r * (0.71 + 0.22 * cos(j)),
        spin,
        ease((u - 1.35) / 0.12),
        i % 3 ? "#483749" : "#806869",
      );
      c.fillStyle = i % 2 ? "#ffdda6" : "#ceaea0";
      c.fill(chipFace);
      c.restore();
    }
  };
}

// The center stays clear. Draw the wide glow and narrow leading edge
// behind the actors, including when a drain lands at point-blank range.
export function bloodShock(
  c: Gfx,
  x: number,
  y: number,
  radius: number,
  strength: number,
) {
  if (strength <= 0 || radius <= 0) return;
  c.save();
  c.globalAlpha *= strength;
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  c.lineWidth = 0.067;
  c.strokeStyle = "#f309393b";
  c.stroke();
  c.lineWidth = 0.024;
  c.strokeStyle = "#ff203dee";
  c.stroke();
  c.lineWidth = 0.008;
  c.strokeStyle = "#fff2c4";
  c.stroke();
  c.restore();
}

type Stroke =
  | "kesa"
  | "rising"
  | "spin"
  | "dash"
  | "counter"
  | "odachi"
  | "slam";
const katana = { dye: "#1361c9", hot: "#57eaff", width: 0.3, frames: 2 };
const strokes = {
  kesa: katana,
  rising: katana,
  spin: { dye: "#bf2436", hot: "#ff7721", width: 0.52, frames: 3 },
  counter: { dye: "#bc062e", hot: "#ffc126", width: 0.39, frames: 2 },
  dash: { dye: "#ed1425", hot: "#ffb82e", width: 0.34, frames: 3 },
  odachi: { dye: "#d1220b", hot: "#ff9b16", width: 0.49, frames: 4 },
  slam: { dye: "#820c29", hot: "#ff4152", width: 0.43, frames: 3 },
};

type BladePose = {
  base: Vector3;
  axis: Vector3;
  length: number;
  t: number;
  speed: number;
};

// Store the rigid blade in road space. Rotation between observed poses
// keeps the tip on its arc even if a whole release spans one display tick.
export function releaseSmear(c: Gfx) {
  const poses: BladePose[] = [];
  const rotation = new Quaternion(),
    turn = new Quaternion();
  const guards = new CatmullRomCurve3(),
    directions = new CatmullRomCurve3();
  const base = new Vector3(),
    blade = new Vector3();
  const steps = 80;
  const strip = Array.from({ length: steps + 1 }, () => ({
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    distance: 0,
    pressure: 0,
  }));
  let owner: Rig | undefined;
  let peakFrame: number | undefined;
  let lastApex = -Infinity,
    lastTime = -Infinity,
    lastScroll = 0;
  function record(origin: Vector3, tip: Vector3, t: number, scroll: number) {
    if (t <= (poses.at(-1)?.t ?? -Infinity) + 1e-7) return;
    const axis = new Vector3().subVectors(tip, origin);
    const length = axis.length();
    if (length < 0.04) return;
    const base = origin.clone();
    base.x += scroll;
    // Measure the edge in 3D before projection. A turn into the camera
    // still carries energy, and the road offset removes camera tracking.
    const prev = poses.at(-1);
    let speed = 0;
    if (prev) {
      blade
        .copy(base)
        .add(axis)
        .sub(prev.base)
        .addScaledVector(prev.axis, -prev.length);
      speed = blade.length() / (t - prev.t);
      // Center the two adjacent interval speeds on their shared sample.
      prev.speed = poses.length === 1 ? speed : (prev.speed + speed) * 0.5;
    }
    poses.push({ base, axis: axis.normalize(), length, t, speed });
  }
  function reset() {
    poses.length = 0;
    owner = undefined;
    peakFrame = undefined;
  }
  function draw(
    rig: Rig | undefined,
    kind: Stroke,
    time: number,
    // Signed seconds from the posed cutting apex, independent of damage delay.
    age: number,
    scroll: number,
    samples: readonly BladeSample[] = [],
  ) {
    const keeper = kind === "odachi" || kind === "slam";
    // Collect a full arc before exposing any ink. Count both the approach
    // and the held apex in the 60 Hz budget, independent of render rate.
    const { dye, hot, width, frames } = strokes[kind];
    const duration = frames / 60;
    const end = (kind === "odachi" ? 2 : 1) / 60;
    if (age < -duration - 0.042 || age >= end - 1e-7) return reset();
    const apex = time - age;
    if (
      owner !== rig ||
      time < lastTime ||
      time - lastTime > 0.08 ||
      Math.abs(apex - lastApex) > 0.002
    )
      reset();
    const continuous = poses.length > 0 && time > lastTime;
    owner = rig;
    lastApex = apex;
    // The hero supplies post-IK subframes, including an exact apex sample
    // when a display interval straddles contact. Never mutate shared poses.
    for (const { base, tip, t } of samples) {
      if (t > apex + 1e-7 || t > time + 1e-7) continue;
      const f = continuous ? clamp((t - lastTime) / (time - lastTime)) : 1;
      record(base, tip, min(t, apex), mix(lastScroll, scroll, f));
    }
    // Keepers expose the live rig. Freeze the first held pose and exclude
    // all further motion once the blade has reached the cutting apex.
    const at = min(time, apex);
    if (rig && at > (poses.at(-1)?.t ?? -Infinity) + 1e-7)
      record(
        rig.weapon.getWorldPosition(base),
        rig.tip.getWorldPosition(blade),
        at,
        scroll,
      );
    lastTime = time;
    lastScroll = scroll;
    const start = apex - duration;
    while (poses.length > 1 && poses[1].t <= start) poses.shift();
    if (poses.length < 2 || age < end - duration - 1e-7) return;
    const from = max(start, poses[0].t),
      to = poses.at(-1)!.t;
    if (to <= from) return;
    // Centripetal splines follow the measured lead and wrist through
    // abrupt speed changes. Normalize the axis to preserve blade length.
    if (poses.length > 2) {
      guards.points = poses.map((p) => p.base);
      directions.points = poses.map((p) => p.axis);
    } else {
      rotation.setFromUnitVectors(poses[0].axis, poses[1].axis);
    }
    // Hero heights per second. The dash travels along the blade, with
    // much less angular acceleration than a two-handed cut.
    const fullSpeed = kind === "dash" ? 16 : keeper ? 38 : 46;
    let j = 0,
      travel = 0;
    for (let i = 0; i <= steps; i++) {
      const t = mix(from, to, i / steps);
      while (j < poses.length - 2 && poses[j + 1].t < t) j++;
      const a = poses[j],
        b = poses[j + 1];
      const u = clamp((t - a.t) / (b.t - a.t));
      if (poses.length > 2) {
        const f = (j + u) / (poses.length - 1);
        guards.getPoint(f, base);
        directions.getPoint(f, blade).normalize();
      } else {
        base.lerpVectors(a.base, b.base, u);
        blade.copy(a.axis).applyQuaternion(turn.identity().slerp(rotation, u));
      }
      blade.multiplyScalar(mix(a.length, b.length, u));
      const p = strip[i];
      const speed = clamp(mix(a.speed, b.speed, u) / fullSpeed);
      p.pressure = 0.055 + 1.08 * speed * speed * (3 - 2 * speed);
      p.dx = -blade.x;
      p.dy = blade.y * rise - blade.z * pitch;
      p.x = base.x - scroll - p.dx;
      p.y = base.z * pitch - base.y * rise - p.dy;
      if (i) {
        const prev = strip[i - 1];
        travel += Math.hypot(p.x - prev.x, p.y - prev.y);
      }
      p.distance = travel;
    }
    if (travel < 0.025) return;
    if (kind === "dash") {
      for (let i = 0; i <= steps; i++) {
        const a = strip[max(0, i - 1)],
          b = strip[min(steps, i + 1)];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const scale = 0.52 / max(0.0001, Math.hypot(dx, dy));
        strip[i].dx = -dy * scale;
        strip[i].dy = dx * scale;
      }
    }
    // A 30 Hz display can straddle the entire release. Show the sampled
    // contact at full heat on that first frame, never extend the cutoff.
    if (age >= -1e-7) peakFrame ??= time;
    const peak =
      time === peakFrame
        ? 1
        : 1 - clamp(Math.abs(age) / (age < 0 ? duration : end));
    const decay = age > 0 ? peak : 1;
    // Retract the tail by arc length while the width collapses at contact.
    const span =
      min(travel, poses.at(-1)!.length * (width > 0.4 ? 2.1 : 1.7)) *
      (0.42 + 0.58 * decay);
    const strength = clamp(span / 0.32);
    // Sweep both edges back toward the moving guard. The outer rail stays
    // exactly on the tip. Cut separated bristles from the receding edge.
    function band(
      start: number,
      end: number,
      outer: number,
      inner: number,
      color: string,
      flame = 0,
    ) {
      const low = travel - span * (1 - start),
        high = travel - span * (1 - end);
      let first = 0,
        last = steps;
      while (first < steps && strip[first + 1].distance <= low) first++;
      while (last > first && strip[last - 1].distance >= high) last--;
      if (first === last) return;
      c.beginPath();
      for (let k = first; k <= 2 * last - first; k++) {
        const i = k <= last ? k : 2 * last - k;
        const p = strip[i],
          u = clamp(1 - (travel - p.distance) / span);
        const taper = u * u * (3 - 2 * u);
        const cut = clamp(
          min((u - start) * 10, end === 1 ? 1 : (end - u) * 11),
        );
        // Asymmetric teeth lean back down the arc. Keep them registered
        // to distance so a held hit never boils or changes its silhouette.
        let edge = inner,
          wake = 0;
        if (flame && k > last) {
          const phase = (5 * u + 0.19 * sin(9 * u) + 0.12) % 1;
          const tooth = min(phase * 4, (1 - phase) / 0.75);
          const tongue = tooth * tooth * (1 - u ** 5);
          edge += flame * tongue;
          // Pull the hot tips back along the local tangent, leaving a
          // hooked notch between each pair of tongues.
          wake = 0.15 * flame * tongue * tooth * span;
        }
        const d =
          width *
          strength *
          p.pressure *
          decay *
          taper *
          (outer + (edge - outer) * (k <= last ? 0 : cut));
        let x = p.x + p.dx * d,
          y = p.y + p.dy * d;
        if (wake > 0) {
          const prev = strip[max(0, i - 1)];
          const pull =
            (wake * taper * cut * decay * p.pressure) /
            max(0.001, p.distance - prev.distance);
          x -= pull * (p.x - prev.x);
          y -= pull * (p.y - prev.y);
        }
        if (k === first) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    c.save();
    // Hand off to the contact core as the edge reaches its apex.
    const handoff = 1 - 0.38 * ease((age + 0.009) / 0.026);
    c.globalAlpha *=
      handoff * strength * (age > 0 ? peak * peak : 0.48 + 0.52 * peak);
    const ink = strokes[kind] === katana ? "#0b102b" : "#29071e";
    if (kind === "dash") {
      // A split brush rides both sides of the sampled tip. Leave a slit
      // of scenery between the outer bristle and the scarlet belly.
      band(0, 1, -0.23, 0.98, ink);
      band(0.12, 0.88, 1.14, 1.51, ink);
      band(0.24, 0.81, 1.22, 1.39, hot);
      band(0.045, 1, -0.09, 0.83, dye);
      band(0.18, 1, 0, 0.47, hot);
      band(0.39, 1, 0.04, 0.24, "#fffde0");
      c.restore();
      return;
    }
    if (kind === "odachi") {
      band(0, 1, 0, 1.03, ink, 0.56);
      band(0.025, 1, 0.04, 0.96, "#bb1033", 0.54);
      band(0.1, 1, 0.08, 0.69, "#ff5715", 0.6);
      band(0.19, 1, 0.12, 0.48, "#ffb219", 0.32);
      band(0.31, 1, 0.15, 0.33, "#fff59c");
      band(0.52, 1, 0.17, 0.24, "#fffef0");
      c.restore();
      return;
    }
    band(0, 1, 0, 1, ink);
    band(0.08, 0.77, 1.09, 1.29, ink);
    band(0.18, 0.68, 1.12, 1.21, dye);
    if (width > 0.4) band(0.33, 0.84, 1.38, 1.51, ink);
    band(0.09, 1, 0.072, 0.92, dye);
    band(0.25, 1, 0.11, 0.44 + 0.19 * peak, hot);
    c.globalAlpha *= peak * peak;
    band(0.41, 1, 0.14, 0.37, "#fffdea");
    c.restore();
  }
  return { draw, reset };
}

// Broken, tapered strokes leave windows onto the character inside the ring.
const ink = "#180e2d";
function corona(
  c: Gfx,
  radius: number,
  dye: string,
  edge: string,
  width: number,
) {
  if (radius <= 0 || width <= 0) return;
  c.save();
  c.lineJoin = "round";
  const w = min(radius * 0.38, width);
  for (let i = 0; i < 3; i++) {
    // Hook the inner edge, split the dry tip and let the pressure drop
    // toward the tail. Vary the gap between successive brush passes.
    const start = -1 + 0.084 * i;
    const r = radius - w * (0.87 + i * 0.11);
    c.beginPath();
    c.arc(0, 0, radius, start, 1.03);
    c.quadraticCurveTo(radius * 0.71, radius * 0.67, r * 0.75, r * 0.66);
    c.lineTo(r * 0.59, r * 0.84);
    c.quadraticCurveTo(r, r * 0.49, r, 0);
    c.arc(0, 0, r, 0, -0.36, true);
    c.quadraticCurveTo(
      radius * 0.89,
      -radius * 0.48,
      radius * cos(start),
      radius * sin(start),
    );
    c.closePath();
    c.lineWidth = min(0.013, w * 0.33);
    c.strokeStyle = "#180e2d98";
    c.stroke();
    c.fillStyle = dye;
    c.fill();
    c.beginPath();
    c.arc(0, 0, radius - 0.19 * w, -0.61, 0.88);
    c.moveTo((radius + w * 0.42) * cos(0.26), (radius + w * 0.42) * sin(0.26));
    c.arc(0, 0, radius + w * 0.42, 0.26, 0.92);
    c.lineWidth = min(0.022, w * 0.29);
    c.strokeStyle = edge;
    c.stroke();
    c.rotate(tau / 3);
  }
  c.restore();
}

// Register the opaque plates to the translucent petals in overlays.back.
// The same split tip and curved vein open outwards on a reflected strike.
function blossom(c: Gfx, reduced: boolean) {
  const petal = new Path2D(
    "M0 0 Q-.69 -.444 .022 -.954 L.05 -.84 .13 -1 Q.68 -.53 0 0Z",
  );
  const fold = new Path2D(
    "M.01 -.056 Q-.42 -.451 -.017 -.86 Q-.13 -.59 .01 -.484 " +
      "Q.074 -.683 .132 -.906 Q.49 -.5 .01 -.056Z",
  );
  const vein = new Path2D(
    "M0 -.046 Q-.104 -.433 .099 -.769 Q.006 -.478 .07 -.364 L.176 -.496Z",
  );
  const sakura = new Path2D(
    "M0 0 C-.33 -.2 -.62 -.83 -.14 -1 L-.02 -.8 .14 -.99 C.61 -.85 .47 -.17 0 0Z",
  );
  function leaf(size: number, pale: boolean, gilded = false) {
    c.scale(size * 0.61, size);
    printCel(c, petal, gilded ? "#ffb620" : "#00685e", "#0b2034be", 0.071);
    c.fillStyle = pale ? "#ffed8c" : "#39ffb1";
    c.fill(fold);
    c.fillStyle = "#fffeda";
    c.fill(vein);
  }
  return {
    ward(hero: Point, t: number, strength: number) {
      c.save();
      c.translate(hero.x, hero.y - 0.48);
      c.globalAlpha *= strength;
      const spin = reduced ? 0 : t * 2.7;
      c.rotate(spin * 0.48);
      corona(c, 0.66, "#00cb89", "#fff186", 0.061);
      c.rotate(spin * 0.52);
      for (let i = 0; i < 10; i++) {
        c.save();
        c.rotate((i * tau) / 10);
        const drift = sin(spin * 2 + i * 5);
        c.translate(0, -0.65 - (i % 2 ? 0.15 + drift * 0.12 : 0));
        c.rotate(1.08 + 0.56 * drift);
        if (i % 2) {
          c.scale(0.122 + 0.047 * drift, 0.17);
          printCel(c, sakura, "#ffacb8", "#471340", 0.123);
          c.fillStyle = "#fffce3";
          c.fill(vein);
        } else {
          c.save();
          c.rotate(-0.73);
          leaf(0.14, true);
          c.restore();
          leaf(0.23, false, true);
        }
        c.restore();
      }
      c.restore();
    },
    heal(age: number, palm: Point, hero: Point) {
      const u = age / 0.72;
      if (u <= 0 || u >= 1) return;
      const r = ease(u * 3);
      // A low spiral draws petals into the ward before the crown opens.
      if (!reduced && u < 0.81) {
        c.save();
        c.translate(hero.x, hero.y);
        for (let i = 0; i < 12; i++) {
          const t = (u - (i % 6) * 0.047) / 0.57;
          if (t <= 0 || t >= 1) continue;
          const a = i * PI + 6.7 * t + i * 0.32;
          const radius = 0.82 - 0.61 * t * t;
          c.save();
          c.translate(radius * cos(a), -0.06 - t + radius * 0.19 * sin(a));
          c.rotate(Math.atan2(-5.2 * radius * sin(a), 1 - radius * cos(a)));
          leaf((0.17 + 0.055 * sin(a)) * sin(PI * t), i % 3 === 0, i % 3 === 0);
          c.restore();
        }
        c.restore();
      }
      c.save();
      c.translate(
        mix(palm.x, hero.x, ease(u * 2)),
        mix(palm.y, hero.y - 1.13, ease(u * 1.63)),
      );
      c.globalAlpha *= clamp((1 - u) * 1.67);
      for (let i = 0; i < 8; i++) {
        c.save();
        c.rotate(i * PI * 0.25 + (reduced ? 0 : 0.67 * u));
        c.translate(0, -0.29 * u * u);
        leaf(r * (i % 2 ? 0.24 : 0.41), i % 2 === 1);
        c.restore();
      }
      c.restore();
    },
    reflect(age: number, x: number, y: number) {
      const u = age / 0.295;
      if (u < 0 || u >= 1) return;
      c.save();
      c.translate(x, y);
      c.globalAlpha *= 0.74 * clamp((1 - u) * 2);
      const fan = reduced ? 0.55 : ease(u * 1.42);
      c.rotate(0.21 + fan * 0.29);
      corona(c, 0.26 + 0.53 * fan, "#00e99c", "#fff5a1", 0.052 * (1 - u));
      for (let i = 0; i < 5; i++) {
        c.save();
        c.rotate((i * tau) / 5);
        c.translate(0, -0.024 - 0.32 * fan * fan);
        c.scale(1.04, 1);
        const height = (0.19 + 0.27 * fan) * (1 - u * u);
        c.save();
        leaf(height, false, true);
        c.restore();
        c.scale(0.48, 1);
        leaf(height * 0.74, true);
        c.restore();
      }
      c.fillStyle = "#fff8ac";
      c.beginPath();
      c.arc(0, 0, 0.045 * (1 - u), 0, tau);
      c.fill();
      c.restore();
    },
  };
}

function lightning(c: Gfx, leader: Path2D, weight = 1, hue = "#9045fc") {
  c.lineJoin = "bevel";
  c.strokeStyle = "#21113e9c";
  c.lineWidth = 0.069 * weight;
  c.stroke(leader);
  c.strokeStyle = hue;
  c.lineWidth = 0.053 * weight;
  c.stroke(leader);
  c.strokeStyle = "#fcffff";
  c.lineWidth = 0.017 * weight;
  c.stroke(leader);
}

// Keep Canvas construction lazy for the shared simulation and camera modules.
function plate(path: string) {
  let cached: Path2D | undefined;
  return () => (cached ??= new Path2D(path));
}

// Branch only from points on the conductor. Pre-cut the hooked forks so
// the silhouettes hold still through a pause or a slow display frame.
const forked = plate(
  "M0 0 L.16 .14 .13 .19 .42 .26 .34 .28 .71 .54 " +
    "M.42 .26 L.52 .21 .64 .29 M.16 .14 L.24 .12 .34 .18",
);
// Cross-links share the endpoints of the radial cracks. Keep the bends
// fixed through hit-stop, even as the outer tips spread apart.
const fractureWeb = plate(
  "M0 0 L.24 -.08 .35 -.03 .55 -.15 .51 -.09 .91 -.19 " +
    "M.35 -.03 L.44 .09 .61 .12 .77 .24 M.24 -.08 L.28 -.27 .41 -.42 " +
    "M.55 -.15 L.48 -.26 .51 -.34 .36 -.47 .145 -.551",
);
function spiderweb(c: Gfx, seed: number, age: number, wet: boolean) {
  c.save();
  const reach = (wet ? 0.83 : 0.62) * (0.37 + 0.63 * ease(age / 0.1));
  c.globalAlpha *= 0.74 * clamp((0.15 - age) / 0.11);
  c.rotate(seed * 2.37);
  c.scale(reach, reach);
  for (let i = 0; i < 4; i++) {
    lightning(
      c,
      fractureWeb(),
      0.42 - 0.19 * clamp(age / 0.2),
      i % 2 ? violet : aqua,
    );
    c.rotate(PI / 2);
  }
  c.restore();
}
function forkAt(c: Gfx, x: number, y: number, side: number, angle: number) {
  c.save();
  c.translate(x, y);
  c.scale(side, Math.abs(side));
  c.rotate(angle);
  lightning(c, forked(), 0.5, "#ac59ff");
  c.restore();
}

export function castPrints(c: Gfx, reduced: boolean) {
  const bloom = blossom(c, reduced);
  return (kind: number, age: number, hero: Point, source?: Point) => {
    if (kind === fx.bloom) bloom.heal(age, source ?? { x: 0, y: -0.58 }, hero);
    if (kind !== fx.bolt || age <= 0 || age >= 0.135) return;
    const p = source ?? { x: 0.16, y: -1.04 };
    c.save();
    c.translate(p.x, p.y);
    // Match the nine charging segments in overlays.back, including the
    // vertical jitter. Keep the pen width independent of the growing span.
    const leader = new Path2D();
    leader.moveTo(0, 0);
    for (let i = 1; i < 9; i++) {
      const x = 0.02 * i + 0.084 * sin(7 + i * 13.8);
      const y = (-age * 24 * i) / 9 + 0.118 * sin(7 + i * 22.7);
      leader.lineTo(x, y);
      if (!reduced && (i === 2 || i === 4 || i === 7))
        forkAt(c, x, y, (i === 4 ? 1 : -0.84) * ease(age * 16), -1.39);
    }
    leader.lineTo(0.18, -age * 24);
    lightning(c, leader);
    c.restore();
  };
}

// Jump between consecutive contacts from the same cast. Sorting on the
// scheduled arrival tick avoids swapping branches as actors recoil.
function chain(c: Gfx, f: OverlayFrame, m: Mark, reduced: boolean) {
  const prev = f.marks.reduce<Mark | undefined>((last, p) => {
    if (
      p.kind !== fx.bolt ||
      p.tick !== m.tick ||
      !p.target ||
      p.start > m.start ||
      (p.start === m.start && p.id >= m.id)
    )
      return last;
    return !last ||
      p.start > last.start ||
      (p.start === last.start && p.id > last.id)
      ? p
      : last;
  }, undefined);
  // Close the first circuit from the charged blade. Later arcs bridge
  // only consecutive targets so a crowd never forms a mesh of leaders.
  const from =
    prev?.contact ??
    (prev ? { x: prev.x * f.ratio, y: prev.y } : f.sockets?.tip);
  if (!from) return;
  const dx = (m.contact?.x ?? m.x * f.ratio) - from.x,
    dy = (m.contact?.y ?? m.y) - from.y;
  const span = Math.hypot(dx, dy);
  if (span < 0.16) return;
  c.save();
  c.translate(from.x, from.y);
  c.rotate(Math.atan2(dy, dx));
  const path = new Path2D();
  path.moveTo(0, 0);
  const steps = min(24, 4 + Math.ceil(span * 6));
  for (let i = 1; i < steps; i++) {
    const k = m.id * 13 + i;
    const x = ((i + 0.59 * sin(k * 19.9)) * span) / steps;
    const y = min(span * 0.25, 0.16) * sin(k * 4.1);
    path.lineTo(x, y);
    if (!reduced && i % 6 === 2)
      forkAt(c, x, y, min(0.57, span * 0.39), i % 4 ? 0.6 : -1.77);
  }
  path.lineTo(span, 0);
  lightning(c, path, prev ? 0.89 : 0.64, "#703cff");
  c.restore();
}

// Keep the afterimages on the traversed road, including airborne dashes.
// The split topknot, scarf and low leading knee form one cutout per echo.
export function blinkPrint(c: Gfx) {
  const phantom = new Path2D(
    "M.19 -.58 L.27 -.57 .25 -.51 .28 -.49 .24 -.42 .15 -.45 " +
      "L.12 -.39 .29 -.36 .51 -.4 .53 -.34 .26 -.28 .04 -.29 " +
      "L.19 -.22 .16 -.05 .26 -.01 .1 -.01 .07 -.15 -.12 -.18 " +
      "L-.37 -.08 -.65 -.04 -.71 .02 -.74 -.09 -.46 -.16 -.32 -.28 " +
      "L-.57 -.26 -.27 -.39 .04 -.51 Q.02 -.6 .1 -.63 " +
      "Q-.08 -.59 -.16 -.75 Q-.08 -.69 -.06 -.73 L.08 -.71Z " +
      "M.37 -.35 L1.13 -.48 .62 -.34Z",
  );
  const silk = new Path2D(
    "M.14 -.46 Q-.12 -.35 -.35 -.5 L-.73 -.46 -.38 -.56 " +
      "Q-.12 -.49 .04 -.53Z M-.03 -.38 L-.39 -.28 -.18 -.36Z",
  );
  const rush = new Path2D(
    "M-.05 -.44 L-1.96 -.35 -.53 -.43 -1.44 -.46Z " +
      "M.24 -.14 L-1.65 -.19 -.38 -.19Z M-.24 -.63 L-1.43 -.72 -.78 -.64Z " +
      "M-.35 -.28 L-2.17 -.25 -.64 -.31Z",
  );
  const tear = new Path2D(
    "M-2.06 -.32 L-.83 -.435 -.98 -.46 .62 -.49 .28 -.432 " +
      "L1.18 -.486 -.13 -.32 .01 -.358 -.68 -.316 -.56 -.35Z",
  );
  const seam = new Path2D(
    "M-2.04 -.32 L-.59 -.428 .19 -.416 1.2 -.487 -.08 -.364 -.3 -.395Z " +
      "M-.77 -.3 L.67 -.411 .03 -.323Z",
  );
  return (p: Point, tail: Point, opacity: number, leading: boolean) => {
    c.save();
    c.translate(p.x, p.y);
    c.globalAlpha *= opacity;
    c.save();
    c.rotate(Math.atan2(p.y - tail.y, p.x - tail.x));
    // Grow the ink trail with the crossing so it clears the push-off foot.
    c.scale(min(1, 0.22 + p.x * 0.48), 1);
    if (leading) {
      printCel(c, tear, "#10091f", "#ff103e", 0.041);
      printCel(c, seam, "#fff6eb", "#ff2042", 0.019);
    }
    c.fillStyle = ink;
    c.fill(rush);
    c.translate(0, -0.022);
    c.fillStyle = leading ? "#ff183a" : "#ffbda7";
    c.fill(rush);
    c.restore();
    printCel(c, phantom, "#340f30", "#ff4930", 0.032);
    c.fillStyle = "#fe162c";
    c.fill(silk);
    c.fillStyle = "#fff7c0";
    c.fillRect(0.16, -0.545, 0.17, 0.022);
    c.restore();
  };
}

// A curved belly and a pair of dry tips leave a crisp white cutting edge.
const dashSlash = plate(
  "M-1.62 -.28 Q-.77 .06 -.12 -.061 L-.29 -.008 " +
    "Q.57 -.09 1.16 -.56 Q.77 -.09 .39 .026 L.68 -.034 " +
    "Q-.19 .33 -1.29 -.105 L-.89 -.037Z",
);
const dashEdge = plate(
  "M-1.34 -.16 Q.03 .24 1.08 -.48 Q.39 .2 -.29 .082Z " +
    "M-.73 .071 Q-.04 .26 .42 .106 Q.09 .29 -.73 .071Z",
);
// Use the same origin and tangent behind and in front of the victim.
const moonBlade = plate(
  "M-1 -.21 Q-.45 -.08 0 -.11 Q.42 -.12 1 -.34 " +
    "Q.49 .09 0 .11 Q-.44 .12 -1 -.21Z",
);
function eclipseCuts(c: Gfx, age: number, reduced: boolean, front: boolean) {
  const duration = front ? 0.105 : 0.235;
  if (age < 0 || age >= duration) return;
  c.save();
  const open = reduced ? 0.65 : ease(age / 0.105);
  c.globalAlpha *=
    (front && reduced ? 0.58 : 1) * (1 - ease(aftermath(age, duration)));
  for (let i = 0; i < 2; i++) {
    c.save();
    if (i) c.rotate(PI + 1.03);
    const reach = (0.48 + 0.36 * open) * (i ? 0.76 : 1);
    c.scale(reach, (front ? 0.24 : 0.91) * (1 - 0.55 * open));
    const ink = c.createLinearGradient(-1, 0, 1, 0);
    ink.addColorStop(0, "#76002400");
    ink.addColorStop(0.24, front ? "#ff394533" : "#ad002c82");
    ink.addColorStop(0.5, front ? "#fffef2" : "#ff1438");
    ink.addColorStop(0.76, front ? "#ff394533" : "#ad002c82");
    ink.addColorStop(1, "#76002400");
    c.fillStyle = ink;
    c.fill(moonBlade());
    c.restore();
  }
  c.restore();
}

// The wide plates go behind the actors after their contact sockets resolve.
// Keep the smaller cutting edge, sparks and petals in the foreground.
export function skillPlates(c: Gfx, reduced: boolean) {
  const bloom = blossom(c, reduced);
  // The scene retires marks at one second. Keep only the last airborne
  // flecks on the same simulation clock behind the rigs.
  const tails = new Set<AshTail>();
  let lastTime = 0;
  const crystal = new Path2D("M0 0 L-.17 -.31 .04 -1 .16 -.41Z");
  const facet = new Path2D("M0 0 L.04 -1 .16 -.41Z");
  const glint = new Path2D("M-.17 -.31 L.04 -1 -.04 -.34 0 0Z");
  const meteor = new Path2D(
    "M0 .06 Q-.22 .01 -.17 -.32 L-.13 -.24 -.08 -1.41 -.04 -1.13 " +
      "0 -3.42 .08 -1.21 .17 -1.72 .11 -.49 .2 -.61 Q.17 .01 0 .06Z",
  );
  const sunfire = new Path2D(
    "M0 0 Q-.146 -.05 -.092 -.64 L-.051 -.47 0 -2.58 .061 -.67 .12 -.87 Q.12 -.17 0 0Z",
  );
  const backwash = new Path2D(
    "M-.42 0 Q-.19 -.008 -.25 -.11 L-.11 -.041 Q-.08 -.12 -.11 -.19 " +
      "Q-.004 -.14 .04 -.047 Q.14 -.16 .28 -.14 Q.13 -.04 .49 0 " +
      "Q.14 .059 -.09 .019 L-.2 .034Z",
  );
  function collapse(u: number, side: number, floor: number) {
    if (u >= 1) return;
    c.save();
    c.translate(side, floor);
    c.scale(side, 1);
    c.globalAlpha *= 1 - u * u;
    // The sheet buckles into a short crown, then spreads along the stone.
    const spread = ease(u);
    c.save();
    c.scale(
      0.42 + spread,
      Math.abs(side) * (0.24 + sin(PI * Math.sqrt(u)) - 0.19 * u),
    );
    printCel(c, backwash, "#139abd", "#122854", 0.018);
    c.scale(0.88, 0.67);
    c.fillStyle = "#d8ffff";
    c.fill(backwash);
    c.restore();
    c.beginPath();
    c.ellipse(0.12 * spread, 0, 0.44 * spread, 0.082 * spread, 0, 0.12, 2.84);
    c.lineWidth = 0.018 * (1 - u);
    c.strokeStyle = "#aaffff";
    c.stroke();
    for (let j = 0; j < 5; j++) {
      const dx = 0.51 * cos(4 * j) + 0.19;
      const lift = 0.6 + 0.39 * sin(j * 7);
      c.beginPath();
      c.ellipse(
        dx * u,
        -lift * u * (1 - u),
        0.034 * (1 - u),
        0.012,
        Math.atan2(lift * (2 * u - 1), dx),
        0,
        tau,
      );
      c.fillStyle = j % 2 ? "#f5fff9" : "#79faff";
      c.fill();
    }
    c.restore();
  }
  function splash(age: number, floor: number, parried: boolean) {
    // Thin sheets torn from the barrel. Trace the leading bead and
    // trailing edge along the same parabola as gravity takes over.
    const flight = min(0.33, 0.26 + 0.06 * floor);
    for (let i = 0; i < 4; i++) {
      const elapsed = age - 0.012 - i * 0.012;
      const u = elapsed / flight;
      const width = i === 1 ? -0.67 : 0.94 - 0.14 * i;
      if (u >= 1) {
        if (i < 2) collapse((elapsed - flight) / 0.18, width, floor);
        continue;
      }
      if (u <= 0 || parried) continue;
      const arc = 1.54 + 0.68 * sin(i * 7.4);
      const y = (t: number) => t * (arc * (t - 1) + floor * t);
      const tail = u * u;
      const mid = (tail + u) * 0.5;
      const bend = 2 * y(mid) - 0.5 * (y(tail) + y(u));
      const sheet = new Path2D();
      sheet.moveTo(width * tail, y(tail));
      sheet.quadraticCurveTo(
        width * mid,
        bend - 0.095 * sin(PI * u),
        width * u,
        y(u),
      );
      sheet.quadraticCurveTo(width * mid, bend, width * tail, y(tail));
      c.save();
      c.globalAlpha *= clamp((1 - u) * 9);
      printCel(c, sheet, "#e9ffff", "#008abe", 0.019);
      c.beginPath();
      c.arc(width * u, y(u), 0.031 * sin(PI * u), 0, tau);
      c.fill();
      // The sheet tears into beads as it folds back toward the lane.
      for (let j = 1; j <= 3; j++) {
        const t = u * (1 - j * 0.075);
        const lift = j * 0.18 * t * (1 - t);
        c.beginPath();
        c.ellipse(
          width * t,
          y(t) - lift,
          0.027 - 0.004 * j,
          0.011,
          Math.atan2(2 * (arc + floor) * t - arc, width),
          0,
          tau,
        );
        c.fill();
      }
      c.restore();
    }
  }
  function shatter(u: number, seed: number) {
    const front = reduced ? 0.46 : ease(u * 1.16);
    const size = (1 - u * u) * (0.56 + 0.36 * front);
    for (let i = 0; i < 12; i++) {
      c.save();
      c.rotate((i * PI) / 6 + seed * 0.42);
      c.translate(0, -0.09 - front * (0.39 + 0.13 * sin(i * 7)));
      const h = size * (i % 2 ? 0.42 : 0.82);
      c.scale(h, h);
      printCel(c, crystal, "#14baff", "#101447", 0.044);
      c.fillStyle = "#3264c6";
      c.fill(facet);
      c.fillStyle = "#eaffff";
      c.fill(glint);
      if (!reduced && !(i % 2)) {
        c.translate(0, -0.52);
        c.rotate(0.73);
        c.scale(0.52, 0.46);
        printCel(c, crystal, "#bdffff", "#275399", 0.046);
        c.fillStyle = "#fff";
        c.fill(glint);
      }
      c.restore();
    }
  }
  function starfall(m: Mark, age: number) {
    // Match the diagonal and quadratic approach of the existing comet.
    const fall = clamp(-age / max(0.001, m.start - m.tick)) ** 2;
    const dir = m.id % 2 ? -1 : 1;
    if (!reduced && age < 0.22) {
      c.save();
      c.translate(dir * 1.31 * fall, -2.4 * fall);
      c.rotate(dir * 0.5);
      const core = 1 - clamp(age / 0.22);
      c.scale(core, core);
      printCel(c, meteor, "#ff7b0a", "#3c1235", 0.047);
      printCel(c, sunfire, "#fffeda", "#ffda36", 0.044);
      c.restore();
    }
    if (age < 0) return;
    const r = reduced ? 0.48 : 0.26 + 0.89 * ease(age / 0.31);
    if (!reduced && age < 0.27) {
      c.save();
      c.translate(0, (m.before?.depth ?? 0) - m.y);
      c.scale(1, pitch);
      corona(c, 1.38 * r, "#ff6512", "#fff694", 0.16 * (1 - age / 0.27));
      c.restore();
    }
    c.rotate(-0.15);
    c.scale(1, 0.48);
    corona(c, r, "#ff9517", "#fffcbb", 0.102);
    c.rotate(0.52);
    corona(c, r * 0.69, "#ffe134", "#fff", 0.042);
  }
  return (f: OverlayFrame, detail = 1) => {
    if (f.t < lastTime) tails.clear();
    lastTime = f.t;
    for (const tail of tails) {
      if (f.t >= tail.end) tails.delete(tail);
      else if (f.t >= tail.start) tail.draw(f.t);
    }
    if (f.s.shield) bloom.ward(f.hero, f.t, clamp(f.s.shield / 5));
    for (const cast of f.casts) {
      if (cast.kind !== fx.frost && cast.kind !== fx.fury) continue;
      const u = (f.t - cast.start) / 0.55;
      if (u <= 0 || u >= 1) continue;
      c.save();
      c.globalAlpha *= (reduced ? 0.5 : 1) * clamp((1 - u) * 2.6);
      if (cast.kind === fx.frost) {
        c.translate(f.hero.x, f.hero.y - 0.55);
        shatter(u, 0);
      } else {
        c.translate(f.hero.x - 0.36, f.hero.y - 1.24);
        const age = f.t - cast.start - 0.067;
        const r = reduced
          ? 0.64
          : age < 0
            ? 0.18 - age * 5
            : 0.18 + 0.66 * ease(age / 0.19);
        c.rotate(-0.52);
        c.globalAlpha *= detail;
        corona(c, r, "#b50634", "#ff6555", 0.078 * (1 - u));
      }
      c.restore();
    }
    for (const m of f.marks) {
      if (m.ashTail && !reduced) tails.add(m.ashTail);
      const age = f.t - m.start;
      if (f.t < m.tick || (age < 0 && m.kind !== fx.star)) continue;
      if (m.kind === fx.tide) {
        if (!m.target || reduced || age >= 0.54) continue;
        const y = m.contact?.y ?? m.y;
        c.save();
        c.translate(m.contact?.x ?? m.x * f.ratio, y);
        c.globalAlpha *= detail;
        splash(age, (m.before?.depth ?? 0) - y, !!m.parried || !!m.breaksSeal);
        c.restore();
        continue;
      }
      if (age >= 0.38 || m.breaksSeal) continue;
      const { moon, overload } = impactWeight(m);
      if (
        !moon &&
        m.kind !== fx.bolt &&
        m.kind !== fx.shatter &&
        m.kind !== fx.star
      )
        continue;
      c.save();
      c.globalAlpha *=
        (reduced ? 0.56 : 1) *
        clamp((0.38 - age) * 5) *
        mix(1, detail, ease(age / 0.15));
      if (m.kind === fx.bolt) {
        c.globalAlpha *= clamp((0.15 - age) / 0.11);
        if (age < 0.15 && m.target) {
          chain(c, f, m, reduced);
          if (!reduced) {
            c.translate(m.x * f.ratio, m.y);
            if (overload) {
              // Wet targets carry a single cyan front behind the body.
              corona(
                c,
                0.21 + 0.51 * ease(age / 0.15),
                "#22edff",
                "#c6ffff",
                0.046,
              );
            }
            spiderweb(c, m.id, age, overload);
          }
        }
      } else {
        c.translate(m.contact?.x ?? m.x * f.ratio, m.contact?.y ?? m.y);
        if (moon) {
          c.rotate(m.contact?.angle ?? strikeAngle(m.kind, false));
          eclipseCuts(c, age, reduced, false);
        } else if (m.kind === fx.shatter) shatter(age / 0.38, m.id);
        else starfall(m, age);
      }
      c.restore();
    }
  };
}

// Block-print layers over the translucent breaker in overlays.back.
// All paths share its lip at x = 0 and leave the barrel open to the stage.
export function tideCrest(c: Gfx, reduced: boolean) {
  const drawIn = new Path2D(
    "M-1.08 -.04 Q-.62 -.038 -.12 -.18 L-.24 -.12 .08 -.155 " +
      "Q-.18 -.015 -.72 -.018 L-.56 -.052Z " +
      "M-.82 -.094 Q-.39 -.19 -.23 -.177 Q-.49 -.109 -.82 -.094Z",
  );
  const spray = new Path2D(
    "M0 0 L-.18 -.037 -.126 -.009 -.32 .017 -.106 .025Z",
  );
  const shadow = new Path2D(
    "M-1.5 0 Q-.84 -.055 -.57 -.68 Q-.42 -1.08 -.14 -.97 " +
      "C-.43 -.96 -.38 -.56 -.04 -.53 Q-.39 -.32 -.035 0 " +
      "L-.41 -.035 -.3 -.074 Q-.6 -.006 -.84 -.034 L-.7 -.069Z",
  );
  const current = new Path2D(
    "M-1.37 -.017 Q-.83 -.08 -.56 -.69 Q-.43 -1.01 -.19 -.965 " +
      "C-.47 -.86 -.41 -.55 -.13 -.533 Q-.49 -.48 -.48 -.676 " +
      "Q-.6 -.22 -1.04 -.094 Q-.64 -.16 -.43 -.5 Q-.58 -.11 -1.37 -.017Z " +
      "M-.77 -.058 Q-.41 -.18 -.35 -.47 Q-.29 -.26 -.14 -.063 " +
      "Q-.35 -.17 -.34 -.287 Q-.42 -.098 -.77 -.058Z",
  );
  const light = new Path2D(
    "M-1.16 -.055 Q-.71 -.24 -.51 -.74 Q-.62 -.2 -1.16 -.055Z " +
      "M-.85 -.071 Q-.5 -.22 -.45 -.43 Q-.44 -.21 -.85 -.071Z " +
      "M-.51 -.55 Q-.46 -.9 -.27 -.91 Q-.41 -.82 -.41 -.665 L-.444 -.735Z " +
      "M-.34 -.427 Q-.255 -.2 -.12 -.05 Q-.33 -.17 -.34 -.427Z",
  );
  // Taper the bristles along the swell. Broken ends let the darker
  // underpainting show through between the long ribbons of current.
  const bristles = [new Path2D(), new Path2D(), new Path2D()];
  for (let i = 0; i < 24; i++) {
    const u = i / 23;
    const path = bristles[i % 3];
    const x = -1.34 + 0.99 * u + 0.073 * sin(i * 7);
    const y = -0.015 - 0.078 * sin(i * 4) ** 2;
    const tip = -0.57 + u * 0.34;
    const h = -0.71 + 0.42 * u + 0.13 * cos(i * 8);
    const w = 0.009 + 0.024 * sin(i * 9) ** 2;
    path.moveTo(x, y);
    path.quadraticCurveTo(tip - 0.046, y - 0.12, tip, h);
    path.quadraticCurveTo(tip - 0.046 + w, y - 0.12 + w, x, y);
  }
  // Break the crest into hooked fingers with negative space between tips.
  const cap = new Path2D(
    "M-1.22 -.048 Q-.78 -.21 -.627 -.654 Q-.61 -.74 -.68 -.71 " +
      "Q-.63 -.81 -.546 -.783 Q-.54 -.86 -.612 -.846 Q-.56 -.935 -.459 -.908 " +
      "Q-.47 -.968 -.52 -.968 Q-.436 -1.04 -.352 -1.004 " +
      "C-.22 -1.12 -.014 -1.045 0 -.804 Q-.06 -.903 -.117 -.879 " +
      "Q-.049 -.843 -.087 -.767 Q-.135 -.853 -.195 -.805 " +
      "C-.118 -.793 -.157 -.672 -.21 -.709 Q-.167 -.756 -.239 -.773 " +
      "Q-.288 -.746 -.265 -.662 Q-.34 -.693 -.318 -.794 " +
      "Q-.407 -.757 -.399 -.627 Q-.44 -.662 -.442 -.705 " +
      "Q-.544 -.554 -.584 -.413 L-.575 -.52 Q-.78 -.13 -1.22 -.048Z",
  );
  const hook = new Path2D(
    "M-.508 -.74 C-.42 -.997 -.192 -1.067 -.1 -.946 " +
      "Q-.24 -1.002 -.34 -.888 L-.279 -.906 Q-.399 -.872 -.508 -.74Z",
  );
  const sunlit = new Path2D(
    "M-.606 -.766Q-.55 -.82 -.516 -.763L-.56 -.778Z " +
      "M-.567 -.868Q-.518 -.93 -.448 -.888Q-.51 -.9 -.567 -.868Z " +
      "M-.48 -.969Q-.427 -1.027 -.35 -.99Q-.414 -.993 -.48 -.969Z " +
      "M-.344 -1.002C-.227 -1.103 -.057 -1.044 -.031 -.92" +
      "Q-.112 -1.029 -.202 -1.014L-.154 -1.04Q-.236 -1.047 -.344 -1.002Z " +
      "M-.418 -.817Q-.317 -.965 -.132 -.938Q-.272 -.924 -.418 -.817Z",
  );
  // The web of foam thins into little blue pockets, stretched along the
  // curl. Keep the lip at x=0 so the white edge arrives on the damage tick.
  const lace = new Path2D(
    "M-.624 -.709 Q-.583 -.77 -.546 -.73 Q-.601 -.747 -.624 -.709Z " +
      "M-.557 -.844 Q-.482 -.891 -.48 -.847 Q-.497 -.819 -.557 -.844Z " +
      "M-.44 -.945 Q-.381 -1.014 -.302 -.984 Q-.396 -.976 -.44 -.945Z " +
      "M-.238 -1.016 Q-.163 -1.049 -.12 -.981 Q-.193 -1.022 -.238 -1.016Z " +
      "M-.321 -.819 C-.333 -.858 -.254 -.883 -.219 -.852 Q-.274 -.857 -.321 -.819Z " +
      "M-.523 -.623 Q-.522 -.689 -.481 -.697 Q-.493 -.652 -.523 -.623Z",
  );
  const front = new Path2D(
    "M0 -.54 Q-.31 -.302 0 0 L-.178 -.028 -.118 -.046 " +
      "Q-.254 -.131 -.24 -.277 L-.206 -.232 Q-.234 -.417 0 -.54Z",
  );
  const lip = new Path2D(
    "M0 -.54 Q-.292 -.308 0 0 Q-.132 -.055 -.159 -.207 L-.17 -.159 " +
      "Q-.222 -.319 -.141 -.401 L-.166 -.332 Q-.13 -.456 0 -.54Z",
  );
  const drop = new Path2D("M-.044 0 Q.018 -.039 .018 0 Q.016 .026 -.044 0Z");
  const finger = new Path2D(
    "M0 -.034 Q.14 -.055 .145 .082 Q.12 .052 .094 .058 " +
      "Q.112 .086 .08 .115 Q.087 .037 0 .034Z",
  );
  function phase(age: number, from: number, to: number) {
    const t = clamp((age - from) / (to - from));
    return t * t * (3 - 2 * t);
  }
  function print(path: Path2D, color: string | CanvasGradient, width = 0) {
    if (width) {
      c.strokeStyle = "#102048";
      c.lineWidth = width;
      c.stroke(path);
    }
    c.fillStyle = color;
    c.fill(path);
  }
  return (
    age: number,
    x: number,
    lift: number,
    speed = 0,
    target?: Pick<Pose, "x" | "y" | "size">,
  ) => {
    if (age <= 0 || age >= 0.446) return;
    // Gather along the road, then lift the current into the barrel.
    const form = phase(age, 0.048, 0.106);
    const curl = phase(age, 0.066, 0.139);
    const crash = phase(age, 0.233, 0.319);
    const scatter = phase(age, 0.3, 0.354);
    const height = (1.1 + min(0.6, lift)) * ease(age / 0.129);
    c.save();
    c.translate(max(0.05, x), 0.012);
    if (form < 1) {
      const pull = phase(age, 0, 0.086);
      c.save();
      c.globalAlpha *= phase(age, 0, 0.022) * (1 - form);
      c.scale(1.15 - 0.39 * pull, 0.58 + 0.88 * pull);
      print(drawIn, "#0b81a6", 0.019);
      c.scale(0.91, 0.75);
      print(drawIn, "#befeff");
      c.restore();
    }
    c.scale(height, height);
    c.lineJoin = "round";
    c.save();
    c.globalAlpha *= form * (1 - scatter);
    // Widen the undertow as the crown collapses. Pin the lip to x=0
    // and compensate the target window for the horizontal stretch.
    const spread = 1 + 0.13 * curl + 0.24 * crash;
    c.scale(spread, 1);
    // The model is composited over two water layers. Open the block print
    // around the shoulders so the translucent sea below shows through.
    // Keep the ink contour solid and cool the white underprint at the lip.
    const dx = target
      ? (target.x + 0.12 * target.size - max(0.05, x)) / (height * spread)
      : 0;
    const dy = target ? (target.y - 0.6 * target.size - 0.012) / height : 0;
    const radius = target ? (0.53 * target.size) / height : 0;
    const overlap =
      radius > 0 &&
      dx < radius &&
      dx > -1.5 - radius &&
      form > 0 &&
      scatter < 1;
    function glass(color: string, center: string) {
      if (!overlap) return color;
      const tint = c.createRadialGradient(
        dx,
        dy,
        0.38 * radius,
        dx,
        dy,
        radius,
      );
      tint.addColorStop(0, center);
      tint.addColorStop(1, color);
      return tint;
    }
    print(shadow, glass("#171a55f5", "#16366840"), 0.017);
    print(current, glass("#057e99", "#068ca83d"));
    // Light penetrates the thin curl, then falls off through the deep base.
    // Leave the existing transparent window over a target's shoulders.
    c.save();
    c.clip(shadow);
    const body = c.createLinearGradient(-0.33, -0.98, -0.48, 0);
    body.addColorStop(0, "#bffff2ca");
    body.addColorStop(0.28, "#23d8bda8");
    body.addColorStop(0.51, "#046e9187");
    body.addColorStop(0.79, "#2319569c");
    body.addColorStop(1, "#080e36bd");
    if (overlap) c.globalAlpha *= 0.36;
    c.fillStyle = body;
    c.fillRect(-1.5, -1.1, 1.6, 1.2);
    const barrel = c.createRadialGradient(
      -0.11,
      -0.55,
      0.11,
      -0.11,
      -0.55,
      0.66,
    );
    barrel.addColorStop(0, "#070e44ec");
    barrel.addColorStop(0.32, "#142064b3");
    barrel.addColorStop(0.56, "#00bfa971");
    barrel.addColorStop(1, "#006aba00");
    print(shadow, barrel);
    print(bristles[0], "#110d4591");
    print(bristles[1], "#44e5c895");
    c.translate(0.056 * curl, 0.12 * crash - 0.08 * curl);
    print(bristles[2], "#abfff499");
    print(light, "#92fff778");
    c.restore();
    print(light, glass("#54e9e2", "#54e9e23d"));
    print(front, glass("#21dedf", "#21dedf53"), 0.016);
    print(lip, glass("#f1fffb", "#bfffff73"));
    c.save();
    c.globalAlpha *= phase(age, 0.055, 0.108);
    c.translate(-0.46, -0.83);
    c.rotate(-0.14 * sin(PI * curl) + 0.29 * crash);
    c.scale(0.81 + 0.24 * curl, 1 + 0.095 * curl - 0.27 * crash);
    c.translate(0.46, 0.83);
    print(cap, glass("#d8f7f9", "#27779599"), 0.014);
    c.save();
    c.clip(cap);
    const foam = c.createLinearGradient(-0.38, -1.06, -0.29, -0.65);
    foam.addColorStop(0, "#ffda8e");
    foam.addColorStop(0.29, "#fffde6");
    foam.addColorStop(0.6, "#f2fffeb0");
    foam.addColorStop(1, "#408ebbbd");
    if (overlap) c.globalAlpha *= 0.51;
    print(cap, foam);
    c.restore();
    print(hook, glass("#53dadd", "#53dadd80"));
    print(lace, glass("#169db8", "#169db891"));
    print(sunlit, glass("#fffde1", "#fffde18a"));
    // Expose pockets of blue through the foam as the crown starts to tear.
    if (crash > 0) {
      c.save();
      c.clip(cap);
      c.globalAlpha *= crash;
      c.translate(-0.025, 0.039 * crash);
      c.scale(1.08, 0.97);
      print(lace, "#0e598b");
      c.restore();
    }
    if (overlap) {
      // Retain a narrow white rim on the fingers inside the window.
      c.save();
      c.clip(cap);
      c.lineWidth = 0.023;
      c.strokeStyle = glass("#fffef300", "#fffef3");
      c.stroke(cap);
      c.restore();
    }
    // Shed paired beads throughout the rise. The small bead lags its
    // parent, and both follow the cap's rotation as the lip turns over.
    if (!reduced) {
      for (let i = 0; i < 9; i++) {
        const u = (age - 0.074 - 0.017 * i) / (0.097 + 0.021 * sin(i * 7));
        if (u <= 0 || u >= 1) continue;
        const dx = 0.13 + 0.14 * cos(i * 5);
        const h = 0.66 + 0.23 * sin(i * 9);
        const size = (0.54 + 0.21 * cos(i * 11)) * sin(PI * u);
        c.save();
        c.translate(
          -0.14 - 0.14 * (i % 3) + dx * u,
          -1.016 - h * u * (1 - u) + 0.19 * u * u,
        );
        c.rotate(Math.atan2(h * (2 * u - 1) + 0.38 * u, dx));
        c.scale(size, size);
        print(drop, "#fffef4", 0.017);
        c.translate(-0.083, 0.026 * sin(i));
        c.scale(0.47, 0.58);
        print(drop, "#acffff", 0.019);
        c.restore();
      }
    }
    c.restore();
    // Fast beads clear the lip before impact. Each breaks away with a
    // smaller satellite, then curls down as the advancing front catches up.
    if (!reduced && curl > 0 && crash < 1) {
      for (let i = 0; i < 15; i++) {
        const u = (age - 0.082 - i * 0.011) / (0.081 + 0.02 * sin(i * 5));
        if (u <= 0 || u >= 1) continue;
        const reach = 0.28 + 0.13 * cos(i * 7);
        const lift = 0.45 + 0.27 * sin(i * 9);
        const size = (0.89 + 0.34 * cos(i * 4)) * sin(PI * u);
        c.save();
        c.globalAlpha *= curl * (1 - crash);
        c.translate(
          -0.03 + reach * u * (2 - 1.24 * u),
          -0.83 + 0.095 * (i % 4) - lift * u * (1 - u) + 0.35 * u * u,
        );
        c.rotate(
          Math.atan2(lift * (2 * u - 1) + 0.7 * u, reach * (2 - 2.48 * u)),
        );
        c.scale(size, size);
        print(drop, i % 3 ? "#ffffed" : "#89ffff", 0.011);
        c.translate(-0.077, 0.031 * cos(i));
        c.scale(0.46, 0.55);
        print(drop, "#edfffe");
        c.restore();
      }
    }
    // Stagger the white fingers so the crest folds over itself. The
    // falling prongs separate into spray instead of recycling at the lip.
    if (crash > 0 && scatter < 1) {
      for (let i = 0; i < 4; i++) {
        const fall = phase(age, 0.233 + i * 0.009, 0.302 + i * 0.009);
        if (!fall) continue;
        c.save();
        c.translate(
          -0.085 - i * 0.108 + (0.16 + 0.053 * sin(i * 5)) * fall,
          -0.86 + i * 0.039 + (0.53 + 0.09 * cos(i * 4)) * fall * fall,
        );
        c.rotate(0.44 + 0.81 * fall - 0.29 * i);
        c.scale((1.5 + 0.32 * cos(i * 3)) * fall, fall * (1.62 - 0.61 * fall));
        print(finger, i === 1 ? "#b9fafa" : "#fffef3", 0.014);
        c.restore();
      }
    }
    // A smaller crest peels away from the foot of the first.
    c.globalAlpha *= curl * (1 - crash);
    c.translate(-0.52 - 0.18 * crash, 0.015);
    c.scale(0.53, 0.19 + 0.19 * curl - 0.15 * crash);
    print(cap, "#d9ffff", 0.023);
    print(hook, "#168cac");
    c.restore();
    // The breaking fan loses speed at release. Keep it on screen as
    // the simulated wave front passes the last possible target.
    if (!reduced && crash > 0 && age < 0.348) {
      c.save();
      c.globalAlpha *=
        phase(age, 0.233, 0.262) * (1 - phase(age, 0.291, 0.348));
      c.translate(
        -0.18 - (0.65 * speed * (age - 0.233)) / height,
        -0.79 + 0.41 * crash,
      );
      for (let i = 0; i < 7; i++) {
        c.save();
        c.rotate(-0.72 + i * 0.286 + crash * 0.49);
        const reach = crash * (0.58 + 0.17 * cos(i * 9));
        c.translate(reach, 0);
        c.scale(0.48 + reach, 1 - 0.37 * crash);
        print(spray, i % 2 ? "#86f9ff" : "#fffef2", 0.011);
        c.restore();
      }
      c.restore();
    }
    if (age > 0.3) {
      const fade = phase(age, 0.3, 0.446);
      c.save();
      c.globalAlpha *= 0.27 * sin(PI * fade);
      c.translate(-0.45 - (speed * (age - 0.27)) / height, -0.09 - 0.12 * fade);
      c.scale(1.15 + fade, 0.45 + 0.37 * fade);
      print(drawIn, "#cbffff");
      c.restore();
    }
    if (!reduced && crash > 0) {
      for (let i = 0; i < 12; i++) {
        // Dissipation stays in the wake. Shed most of the front's
        // horizontal speed at launch, then fall under gravity.
        const launch = 0.234 + 0.005 * i;
        const dt = age - launch;
        const f = dt / (0.153 + 0.009 * cos(i * 7));
        if (f <= 0 || f >= 1) continue;
        const dx = 0.18 + 0.48 * cos(i * 7);
        const h = 0.74 + 0.59 * sin(i * 13);
        const size = phase(f, 0, 0.14) * (1 - f * f) * (i % 3 ? 1.12 : 1.81);
        c.save();
        c.globalAlpha *= 1 - phase(f, 0.52, 1);
        c.translate(
          -0.12 - 0.075 * (i % 3) + dx * f - (0.89 * speed * dt) / height,
          -0.88 + 0.14 * (i % 3) - h * f * (1 - f) + 0.67 * f * f,
        );
        c.rotate(Math.atan2((2 * f - 1) * h + 1.34 * f, dx));
        c.scale(size, size);
        print(drop, i % 3 ? "#fffeeb" : "#95ffff", 0.01);
        c.restore();
      }
    }
    c.restore();
    return {
      x: max(0.05, x) - 0.14 * height,
      y: -(0.49 - 0.26 * crash) * height,
      power: (reduced ? 0.54 : 1) * phase(age, 0.025, 0.091) * (1 - scatter),
    };
  };
}

// The scene retires casts at .8s and tracks live wounds on moving actors.
// Stamp once in road coordinates so neither can move or erase a print.
export function battlefield(
  c: Gfx,
  reduced: boolean,
  dashPass: (f: OverlayFrame, cast: OverlayFrame["casts"][number]) => number,
  bounce: (kind: number, x: number, power: number, radius: number) => void,
) {
  type Print = ReturnType<typeof terracePrint>;
  const prints = new Map<number, Print>();
  const slots = Array.from({ length: 16 }, () => ({
    kind: 0,
    start: 0,
    end: 0,
    x: 0,
    y: 0,
    radius: 0,
    seed: 0,
    strength: 1,
    print: undefined as Print | undefined,
  }));
  const dust = dustBank();
  const rock = new Path2D();
  const corners = [
    [-1, 0.24],
    [-0.73, -0.62],
    [0.38, -0.83],
    [1, -0.14],
    [0.58, 0.53],
    [-0.36, 0.68],
  ];
  const block = rubble(c, corners);
  for (const [x, y] of corners) rock.lineTo(x, y);
  rock.closePath();
  const facet = new Path2D("M-1 .24L-.73 -.62L.38 -.83L.18 -.15Z");
  const cleft = new Path2D("M.18 -.15L.38 -.83 1 -.14 .58 .53Z");
  const rim = new Path2D(
    "M-.73 -.62L.38 -.83 .12 -.69 -.44 -.56 -.62 -.51 -1 .24Z",
  );
  const spark = new Path2D("M-1 0L-.12 -.13 0 0 -.18 .12Z");
  const prism = new Path2D("M-.027 0L-.021 -.061L0 -.11L.024 -.035L.017 0Z");
  const glint = new Path2D(
    "M-.04 0L-.006 -.007L0 -.047L.007 -.007L.04 0L.006 .006L0 .047L-.006 .006Z",
  );
  let seen = new WeakSet<object>();
  let stage = 0,
    time = 0,
    scroll = 0,
    sealEnd = 0;

  function stamp(
    kind: number,
    start: number,
    life: number,
    x: number,
    y: number,
    radius: number,
    seed = 0,
  ) {
    if (start + life <= time) return;
    let slot = slots[0];
    for (const s of slots) {
      if (s.end <= time) {
        slot = s;
        break;
      }
      if (s.end < slot.end) slot = s;
    }
    slot.print = undefined;
    slot.kind = kind;
    slot.x = scroll + x;
    slot.y = y;
    slot.start = start;
    slot.end = start + life;
    slot.radius = radius;
    slot.seed = seed;
    slot.strength = 1;
  }

  function collect(f: OverlayFrame) {
    for (const a of f.casts) {
      if (seen.has(a)) continue;
      const age = time - a.start;
      if (age < (a.kind === fx.dash ? 0.246 : 0.15)) continue;
      seen.add(a);
      if (a.kind === fx.dash) {
        // Only the braking sole gouges the road. Leave the vault clear.
        const heel = a.end + dashPass(f, a);
        stamp(
          fx.dash,
          a.start + 0.246,
          1.8,
          heel + 0.24,
          0.012,
          0.63,
          a.start * fps,
        );
      } else if (a.kind === fx.bloom) {
        stamp(fx.bloom, a.start + 0.15, 1.15, 0, 0.045, 1.08);
      } else if (a.kind === fx.frost) {
        stamp(a.kind, a.start + 0.15, 1.1, 0.57, 0.04, 1.42);
      } else if (
        a.kind === fx.storm &&
        !f.marks.some((m) => m.tick === a.start && m.kind === fx.star)
      ) {
        stamp(fx.star, a.start + 0.15, 1.1, 0.76, 0, 0.85);
      }
    }
    // Only a wound leaves a Blood Moon cross. The other fields also
    // imprint the stone when their area of effect collapses.
    const remaining = f.s.frost || f.s.storm;
    if (remaining && remaining <= 7 && sealEnd !== f.s.tick + remaining) {
      sealEnd = f.s.tick + remaining;
      const kind = f.s.frost ? fx.frost : fx.star;
      stamp(
        kind,
        (sealEnd - 7) / fps,
        1.04,
        0.54,
        0.04,
        kind === fx.star ? 0.75 : 1.24,
      );
    }
    for (const m of f.marks) {
      if (!m.target || time < m.start || seen.has(m)) continue;
      const { slam, moon } = impactWeight(m);
      // Give the club its compression frames to find the lowest socket.
      if (slam && time - m.start < 0.085) continue;
      if (moon && time - m.start < 0.054) continue;
      seen.add(m);
      const x = m.x * f.ratio;
      const y = m.before?.depth ?? 0;
      // A keeper can take several strikes while the previous scar is live.
      const seed = Math.round(m.tick * fps) * 997 + m.id * 31 + m.order;
      if (slam) {
        stamp(
          fx.hit,
          m.start,
          2.2,
          m.slam?.x ?? 0.19,
          max(-0.06, min(0.04, m.slam?.y ?? 0)),
          m.target === 6 ? 1.38 : 0.95,
          seed,
        );
      } else if (m.kind === fx.tide) {
        stamp(fx.tide, m.start, 2.15, x, y, 1.18, m.id);
      } else if (m.kind === fx.bolt) {
        stamp(fx.bolt, m.start, 2, x, y, m.held?.soaked ? 1.2 : 0.97, seed);
      } else if (m.kind === fx.shatter || m.kind === fx.star) {
        stamp(
          m.kind === fx.star ? fx.star : fx.frost,
          m.start,
          1.08,
          x,
          y,
          0.84,
          m.id,
        );
      } else if (moon) {
        stamp(fx.fury, m.start + 0.054, 1.31, m.contact?.x ?? x, y, 0.69, seed);
      }
    }
  }

  function ejecta(age: number, seed: number, slam: boolean) {
    const front = ease(age / 0.71);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + seed;
      // The long throws follow the downswing. Short chips kick back.
      const dx = slam ? (i % 4 ? -1 : 0.54) * (0.79 + 0.28 * cos(a)) : cos(a),
        dy = pitch * sin(a) * (slam ? 0.69 : 1);
      if (age < 0.78 && i % 2 === 0) {
        c.save();
        c.globalAlpha *= (slam ? 0.52 : 0.48) * (1 - age / 0.78);
        c.translate(dx * front * 0.77, dy * front * 0.77);
        c.scale(
          (dx > 0 ? 1 : -1) * (0.14 + (slam ? 0.49 : 0.28) * front),
          (slam ? 0.24 + 0.051 * cos(a) : 0.19) * sin((PI * age) / 0.78),
        );
        c.fillStyle = i % 4 ? "#ffe0ae" : "#c38b6f";
        c.fill(dust);
        c.restore();
      }
      c.save();
      const u = slam
        ? max(0, age - 0.085 - 0.008 * i) / (0.35 + 0.09 * cos(7 * a))
        : age / (0.37 + 0.09 * cos(7 * a));
      if (slam) {
        c.globalAlpha *= ease(u * 6);
        // Three parabolic hops. Halving flight time quarters the apex.
        const hop = u < 1 ? u : u < 1.5 ? u - 1 : u - 1.5;
        const span = u < 1 ? 1 : u < 1.5 ? 0.5 : 0.25;
        const h = max(0, hop * (span - hop)) * (0.92 + 0.46 * sin(3 * a));
        const travel =
          min(1, u) +
          0.48 * min(0.5, max(0, u - 1)) +
          0.21 * min(0.25, max(0, u - 1.5));
        const r = (0.14 + 0.69 * travel) * (1 + 0.26 * sin(a * 7));
        const size = 0.03 + 0.064 * (0.5 + 0.5 * sin(a * 5)) ** 2;
        const depth = size * (0.51 + 0.48 * cos(a * 11) ** 2);
        const spin = (i % 2 ? -1 : 1) * (3.8 + 2.5 * sin(9 * a));
        const angle = a + spin * travel;
        c.translate(dx * r, dy * r);
        const rotation = block(
          h,
          size,
          depth,
          angle,
          ease((u - 1.75) / 0.19),
          i % 3 ? "#665263" : "#45384a",
        );
        // The split face catches firelight when it rolls upward.
        c.fillStyle = "#20112491";
        c.fill(cleft);
        c.globalAlpha *= 0.72 + 0.28 * cos(rotation - 0.48);
        c.fillStyle = i % 2 ? "#d4a07f" : "#b7938c";
        c.fill(facet);
        c.fillStyle = u < 1 ? "#ffe1af" : "#e4b696";
        c.fill(rim);
      } else {
        const rise = u * 0.5;
        c.globalAlpha *= clamp(3 * (1 - rise));
        c.translate(dx * (0.27 + 0.32 * front), dy * 0.45 - rise * 0.79);
        c.rotate(0.33 * dx);
        c.fillStyle = i % 3 ? "#ffad19" : "#fff3a2";
        c.fillRect(-0.008, 0, 0.016, 0.034);
      }
      c.restore();
    }
  }

  function skidGrit(age: number, seed: number) {
    if (age >= 0.64) return;
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4 + seed;
      const track = 1 - (i / 18) ** 2;
      const u = (age - 0.065 * track) / (0.24 + 0.086 * cos(a * 7));
      if (u < 0 || u >= 1.75) continue;
      const speed = 0.48 + 0.31 * cos(a * 9);
      const arc = (0.53 + 0.32 * sin(a * 5)) * (1 - 0.37 * track);
      const x = -0.92 + 1.57 * track;
      const y = -x * 0.065 + 0.05 * sin(a);
      const hop = clamp((u - 1) / 0.41);
      const size = (0.65 + 0.35 * track) * clamp((1.75 - u) / 0.84);
      const h = arc * (max(0, u * (1 - u)) + 0.17 * hop * (1 - hop));
      c.save();
      c.translate(x + speed * (min(u, 1) + 0.16 * hop), y - h);
      c.globalAlpha *= size;
      if (i % 3 === 1) {
        c.rotate(u < 1 ? Math.atan2(arc * (2 * u - 1), speed) : 0);
        c.scale((u < 1 ? 0.27 : 0.12) * size, 0.088 * size);
        c.fillStyle = i % 2 ? "#ffc765" : "#ff5926";
        c.fill(spark);
      } else {
        c.rotate(a + 7 * min(1.41, u));
        c.scale(0.039 * size, 0.016 * size);
        c.fillStyle = "#312435";
        c.fill(rock);
        c.fillStyle = "#d09c82";
        c.fill(facet);
      }
      c.restore();
    }
  }

  function shimmer(age: number, seed: number) {
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4 + seed;
      c.save();
      const r = 0.62 + 0.18 * cos(7 * a);
      c.translate(r * cos(a), pitch * r * sin(a));
      c.rotate(cos(a) * 0.69);
      c.scale(1, 0.76 + 0.42 * sin(a));
      printCel(c, prism, "#79dbff", "#dfffff", 0.012);
      c.fillStyle = "#3085cf";
      c.beginPath();
      c.moveTo(0, -0.11);
      c.lineTo(0.024, -0.035);
      c.lineTo(0.004, 0);
      c.fill();
      c.translate(0, -0.09);
      c.fillStyle = "#fff";
      c.globalAlpha *= reduced ? 0.54 : (0.5 + 0.5 * sin(a + age * 13)) ** 3;
      c.fill(glint);
      c.restore();
    }
  }

  // Ripples shear the reflected light only. Let the thin outer film
  // evaporate first, leaving dark damp stone after the last glint.
  function wetStone(image: Sprite, age: number, seed: number, dry: number) {
    if (dry >= 1) return;
    for (let row = 0; row < 12; row++) {
      const depth = (row - 5.5) / 5.5;
      const water = clamp((1 - dry * (1 + 0.48 * Math.abs(depth))) * 3);
      if (!water) continue;
      const ripple = reduced
        ? 0
        : sin(row * 2.31 + seed - age * 18) * 0.036 * (1 - ease(age / 1.36));
      const width = 512 * (1 - dry * (0.29 + 0.12 * cos(row + seed)));
      const left = (512 - width) * 0.5;
      c.save();
      c.globalAlpha *= water;
      c.drawImage(
        image,
        left,
        row * 12,
        width,
        12,
        ripple - width / 448,
        (row * 12 - 72) / 224,
        width / 224,
        12 / 224,
      );
      c.restore();
    }
  }

  // Two short re-strikes run down the actual paving joint after the arc
  // clears. Keep the dash phase tied to scene time through hit-stop.
  function ionize(path: Path2D, age: number, seed: number) {
    const t = age - 0.14;
    if (t < 0 || t > 0.28) return;
    const pulse = max(
      0,
      1 - Math.abs(t - 0.042) / 0.042,
      0.62 * (1 - Math.abs(t - 0.21) / 0.053),
    );
    if (!pulse) return;
    c.save();
    c.globalAlpha *= pulse;
    c.setLineDash([0.095, 0.17, 0.038, 0.09]);
    c.lineDashOffset = seed * 0.37 - t * 2.8;
    c.lineJoin = "bevel";
    c.lineWidth = 0.037;
    c.strokeStyle = "#903bffb8";
    c.stroke(path);
    c.lineWidth = 0.012;
    c.strokeStyle = "#ccfaff";
    c.stroke(path);
    c.restore();
  }

  return (
    f: OverlayFrame | undefined,
    road: number,
    detail = 1,
    sky?: string,
    lantern?: string,
  ) => {
    if (!f && !stage) return;
    if (!f || f.s.stage !== stage || f.t < time) {
      for (const slot of slots) {
        slot.end = 0;
        slot.print = undefined;
      }
      // Across gates the previous road's events can still be in the scene.
      if (!f || f.t < time) seen = new WeakSet();
      sealEnd = 0;
      stage = f?.s.stage ?? 0;
      if (!f) return;
    }
    time = f.t;
    scroll = road;
    collect(f);
    // Recover scene's hero origin in the landscape's body units.
    const origin = (f.ratio * 685) / 0.782 - f.edge;
    for (const slot of slots) {
      const { kind, start, end, x, y, radius, seed } = slot;
      if (time >= end || time < start) {
        slot.print = undefined;
        continue;
      }
      const age = time - start;
      const dry =
        kind === fx.tide ? clamp((age - 0.52) / (end - start - 0.52)) : 0;
      // Warnings suppress light and sparks more than physical damage.
      // Keep a running minimum so they cannot flare back up on release.
      const local = kind === fx.hit || kind === fx.bolt || kind === fx.tide;
      const physical = local || kind === fx.dash;
      slot.strength = min(slot.strength, detail);
      const alpha =
        ease(age / 0.086) *
        ease((end - time) / 0.52) *
        (1 - 0.31 * dry) *
        (physical ? mix(0.73, 1, slot.strength) : slot.strength);
      const center = x - scroll;
      if (center - radius > f.edge || center + radius < -2) continue;
      const unique = local || kind === fx.fury;
      let print = unique ? slot.print : prints.get(kind);
      if (!print) {
        print = terracePrint(kind, origin + x, y, radius, seed, sky, lantern);
        if (unique) slot.print = print;
        else prints.set(kind, print);
      }
      if (kind === fx.tide || kind === fx.bloom || kind === fx.fury)
        bounce(
          kind,
          center,
          alpha * (kind === fx.fury ? 0.36 : 0.27) * (1 - ease(age / 1.15)),
          radius,
        );
      c.save();
      c.translate(center, y);
      c.globalAlpha *= alpha * (reduced ? 0.69 : 1);
      const spread =
        !reduced && kind === fx.frost ? 0.21 + 0.79 * ease(age / 0.49) : 1;
      c.scale(radius * spread, kind === fx.dash ? 1 : radius * spread);
      if (kind === fx.dash && !reduced && age < 0.066) {
        c.beginPath();
        c.rect(-1.15, -0.4, 2.3 * ease(age / 0.066), 0.8);
        c.clip();
      }
      c.drawImage(print.tile, -256 / 224, -72 / 224, 512 / 224, 144 / 224);
      if (print.reflection) wetStone(print.reflection, age, seed, dry);
      if (kind === fx.hit && !reduced) ejecta(age, seed, true);
      if (physical) c.globalAlpha *= slot.strength;
      const cooling =
        kind === fx.dash ? 0.49 : kind === fx.fury ? 1.18 : local ? 1.06 : 0.73;
      if (print.heat && age < cooling) {
        c.save();
        c.globalAlpha *= (1 - age / cooling) ** 1.55;
        c.globalCompositeOperation = "screen";
        c.drawImage(print.heat, -256 / 224, -72 / 224, 512 / 224, 144 / 224);
        c.restore();
      }
      if (print.fissure && !reduced) ionize(print.fissure, age, seed);
      if (kind === fx.frost) shimmer(age, seed);
      if (!reduced) {
        if (kind === fx.star) ejecta(age, seed, false);
        if (kind === fx.dash) skidGrit(age, seed);
      }
      c.restore();
    }
  };
}

// Share the expanding front with the foreground dust and shock crescents.
function faultRadius(front: number) {
  return 0.26 + 0.85 * front;
}

// Lift a thin annulus of the painted paving under the travelling fault.
// Sample before the fighters are composited, without a pixel readback.
function heaveRoad(c: Gfx, age: number) {
  const f = aftermath(age, 0.29);
  if (f < 0 || f >= 0.7) return;
  const front = faultRadius(ease(f * 1.42));
  const power = 1 - f / 0.7;
  const r = front + 0.08;
  const view = c.getTransform();
  const w = r * view.a,
    h = r * 0.18 * view.d;
  c.save();
  c.scale(1, 0.18);
  c.beginPath();
  c.arc(0, 0, front, 0, tau);
  c.moveTo(front - 0.17 * power, 0);
  c.arc(0, 0, front - 0.17 * power, 0, tau, true);
  c.clip("evenodd");
  const stretch = 1 + 0.085 * power;
  c.drawImage(
    c.canvas,
    view.e - w,
    view.f - h,
    2 * w,
    2 * h,
    -r * stretch,
    -r * stretch - 0.074 * power,
    2 * r * stretch,
    2 * r * stretch,
  );
  c.strokeStyle = "#40243b";
  c.lineWidth = 0.052 * power;
  c.stroke();
  c.restore();
}

// Stone and shock rings start after the release drawing clears.
export function rearImpact(c: Gfx) {
  const stones = stoneChips(c);
  const scatter = roadDebris(c);
  const dust = dustBank();
  const roll = new Path2D(
    "M0 0Q.43 -.04 .52 -.46C.59 -.96 1.03 -1.15 1.24 -.79" +
      "C1.4 -.49 1.04 -.31 .9 -.53Q1.12 -.46 1.05 -.68" +
      "Q.9 -.83 .8 -.53Q.74 -.17 1.54 -.19Q1.18 .08 0 0Z",
  );
  const rim = new Path2D(
    "M.31 -.15Q.49 -.26 .55 -.56Q.69 -1.12 1.1 -.92" +
      "Q.78 -.98 .65 -.57L.7 -.63Q.55 -.25 .31 -.15Z " +
      "M1.16 -.87Q1.38 -.58 1.08 -.47Q1.43 -.51 1.16 -.87Z",
  );
  // Successive rolls peel off the sole, rise into the slipstream and
  // turn back over the low, cooler bank. Positive travel kicks dust left.
  function plume(age: number, speed: number) {
    for (let i = 0; i < 5; i++) {
      const u = (age - i * 0.014) / (0.31 - i * 0.021);
      if (u <= 0 || u >= 1) continue;
      const front = ease(u);
      const lift = Math.sqrt(u);
      const size = (0.31 - 0.043 * i + 0.052 * sin(4 * i)) * ease(u * 3);
      c.save();
      c.globalAlpha *= (1 - u * u) * ease(u * 6);
      c.translate(
        -speed * (0.038 + (0.52 - i * 0.108 + 0.084 * sin(i * 5)) * front),
        0.018 * cos(4 * i) - size * u * (0.38 + 0.23 * cos(i * 3)),
      );
      c.scale(-speed * size * (0.88 + u), size * (0.47 + lift * 0.56));
      c.rotate((0.23 * sin(i * 7) - 0.32) * u);
      if (i === 1 || i === 2 || i === 4) {
        c.fillStyle = i === 2 ? "#b7816999" : "#f2c89694";
        c.fill(dust);
      } else {
        c.fillStyle = "#d3a48594";
        c.fill(roll);
        c.fillStyle = "#ffe1abbd";
        c.fill(rim);
      }
      c.restore();
    }
  }
  function pushOff(age: number, x: number, y: number, speed: number) {
    if (age < 0 || age >= 0.31) return;
    const u = age / 0.31;
    const kick = ease(age / 0.105);
    c.save();
    c.translate(x, y);
    plume(age, speed);
    c.globalAlpha *= (1 - u * u) * ease(age / 0.027);
    for (let i = 0; i < 4; i++) {
      const reach = (0.15 + 0.085 * i) * speed;
      c.save();
      c.translate(-reach * kick, 0.025 * sin(i * 4) + 0.03);
      c.scale(
        -(0.09 + reach * (0.4 + u)),
        (0.11 + 0.077 * i) * sin(PI * Math.sqrt(u)),
      );
      c.fillStyle = i % 2 ? "#f8d29ca1" : "#936857ad";
      c.fill(dust);
      c.scale(1, 0.44);
      c.fillStyle = "#4d324360";
      c.fill(dust);
      c.restore();
    }
    c.scale(0.53 * speed, 0.45);
    stones(u, 5, -1, 4);
    c.restore();
  }
  function landing(age: number, x: number, side: number) {
    const u = age / 0.32;
    if (u < 0 || u >= 1) return;
    c.save();
    c.translate(x, 0);
    const scale = side > 0 ? 0.77 : 0.54;
    c.scale(scale, scale);
    c.globalAlpha *= clamp((1 - u) * 3);
    if (side < 0) scatter(u, side, side);
    else plume(age, 1);
    stones(u, 5, side, side);
    c.restore();
  }
  const shard = rubble(c, [
    [-1, 0.28],
    [-0.53, -0.49],
    [0.34, -0.38],
    [1, 0.07],
    [0.43, 0.46],
  ]);
  const facet = new Path2D("M-1 .28L-.53 -.49L.34 -.38L.06 -.04Z");
  function kanabo(f: number, seed: number) {
    // The club sweeps left toward the hero. A few short splinters recoil
    // toward the Oni while the long ones skip down the attack lane.
    for (let i = 0; i < 6; i++) {
      const j = seed + i;
      const u = f / (0.58 + 0.12 * cos(j * 4));
      const back = i % 4 === 3;
      const dx = (back ? 0.56 : -1.25) * (1 + 0.39 * sin(j * 13));
      const arc = (back ? 0.72 : 1.35) + 0.55 * cos(j * 8);
      const size = 0.052 + 0.021 * sin(j * 5);
      const flight = min(1, u);
      const skid = ease((u - 1) / 0.23);
      c.save();
      c.translate(dx * (0.055 + 0.91 * flight + 0.09 * skid), 0.047 * sin(j));
      shard(
        arc * flight * (1 - flight),
        size,
        size * (back ? 0.56 : 0.83),
        j + flight * (i % 2 ? 5 : -3),
        skid,
        i % 2 ? "#504052" : "#79606a",
      );
      c.fillStyle = i % 3 ? "#fcca88" : "#ffeece";
      c.fill(facet);
      c.restore();
    }
  }
  function hit(m: Mark, age: number, x: number, y: number) {
    if (m.breaksSeal) return;
    const { weight, slam, sweep, moon } = impactWeight(m);
    const f = aftermath(age, 0.24 + 0.18 * weight);
    if (age < 0 || f >= 1) return;
    if (f >= 0 && moon && age < 0.23) {
      const wave = aftermath(age, 0.23);
      bloodShock(c, x, y, 0.16 + 0.36 * ease(wave), 0.42 * (1 - wave) ** 2);
    }
    if (moon || m.kind === fx.bolt) return;
    if (f >= 0 && (slam || sweep || (grounded(m.before) && weight > 0))) {
      const scale = 0.38 + 0.76 * weight;
      c.save();
      c.translate(
        slam ? (m.slam?.x ?? 0.19) : x,
        slam
          ? max(-0.06, min(0.04, m.slam?.y ?? 0))
          : sweep
            ? 0
            : (m.before?.depth ?? 0),
      );
      c.globalAlpha *= clamp((1 - f) * 3);
      if (slam) {
        heaveRoad(c, age);
        if (m.target !== 6) c.scale(0.74, 0.74);
        kanabo(f, m.id);
      } else {
        c.scale(scale, scale * (sweep ? 0.58 : 1));
        const side = sweep ? -1 : bladeStrike(m.kind) ? 1 : 0;
        scatter(f, side, m.id);
        stones(f, Math.round(4 + 12 * weight), side, m.id);
      }
      c.restore();
    }
  }
  return { hit, landing, pushOff };
}

// Share the exact clock, outline and arrow positions with the water pass.
// Only the thin guides need to survive above a breaker crossing the lane.
export function warningRim(c: Gfx, e: Enemy, fraction: number) {
  if (e.kind !== 6 && !e.leader && e.move !== move.slam) return;
  const { progress, feint, closing } = warningPhase(e, fraction);
  const extent = feint ? 0.48 : 0.65;
  c.save();
  c.scale(extent, extent * 0.205);
  c.globalAlpha *= (0.61 + 0.36 * progress) * ease(progress * 5);
  c.beginPath();
  c.arc(0, 0, 0.99, 0, tau);
  c.strokeStyle = "#210920bc";
  c.lineWidth = 0.115;
  c.stroke();
  c.strokeStyle = feint ? violet : red;
  c.lineWidth = 0.077;
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 0.84, -PI * 0.5, tau * progress - PI * 0.5);
  c.strokeStyle = "#ffebae";
  c.lineWidth = 0.046;
  c.stroke();
  const x = 1.06 - 0.82 * closing;
  c.fillStyle = "#ffebaa";
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(side * (x - 0.11 - closing * 0.07), 0);
    c.lineTo(side * (x + 0.11), -0.51);
    c.lineTo(side * (x + 0.044), 0);
    c.lineTo(side * (x + 0.11), 0.51);
    c.fill();
  }
  c.restore();
}

export function canvasArt(c: Gfx, reduced: boolean) {
  const bloom = blossom(c, reduced);
  // Bias callouts away from the crossed blades before the scene applies
  // its HUD ceiling and occupied boxes. Keep offsets fixed through hit-stop.
  function calloutAnchor(
    x: number,
    y: number,
    role: "hero" | "foe" | "warning",
  ) {
    if (role === "hero") return { x: x - 0.23, y: y - 0.14 };
    if (role === "foe") return { x: x + 0.19, y: y - 0.12 };
    // Stay within the warning reservation, including the chain wings.
    const view = c.getTransform();
    const room = (c.canvas.width - view.e) / view.a - x - 0.28;
    return { x: x + min(0.095, max(0, room)), y: y - 0.036 };
  }
  function draw(img: Source, x: number, y: number, size: number, anchor = 0.5) {
    const width = (size * img.width) / img.height;
    c.drawImage(img, x - anchor * width, y - size, width, size);
  }
  function line(p: Path2D, color: string, width: number) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(p);
  }
  // The scene sends each formation link and archer sight as a stack
  // of strokes on one path. Keep the common underdrawing quiet. The
  // captain's link and each bow's sight get their timed accents separately.
  let underdrawing: Path2D | undefined;
  function sceneLine(p: Path2D, color: string, width: number) {
    if (color === "#160f2bba" || color === "#bc131583") underdrawing = p;
    if (p !== underdrawing) return line(p, color, width);
    const alpha = c.globalAlpha;
    c.globalAlpha *= 0.2;
    line(p, color, width);
    c.globalAlpha = alpha;
  }
  function ring(
    x: number,
    y: number,
    r: number,
    color: string,
    width: number,
    start = 0,
    arc = tau,
  ) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(x, y, r, start, start + arc);
    c.stroke();
  }
  function ellipse(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    angle = 0,
  ) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, tau);
    c.fill();
  }
  const haloes = new Map<string, HTMLCanvasElement>();
  function glow(
    x: number,
    y: number,
    r: number,
    color: string,
    warning = false,
  ) {
    let img = haloes.get(color);
    if (!img) {
      img = document.createElement("canvas");
      img.width = img.height = 128;
      const g = img.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "#fffef3");
      grad.addColorStop(0.21, color + "e5");
      grad.addColorStop(0.58, color + "4d");
      grad.addColorStop(1, color + "00");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      haloes.set(color, img);
    }
    // Preserve the pinprick at a clash. Large warm blooms share the
    // foreground with the fighters and can stack with the flame cels.
    const alpha = c.globalAlpha;
    if (!warning && (color === orange || color === red || color === gold))
      c.globalAlpha *= 1 - 0.63 * ease((r - 0.19) / 0.55);
    c.drawImage(img, x - r, y - r, r * 2, r * 2);
    c.globalAlpha = alpha;
  }
  function star(x: number, y: number, r: number, color: string, rotation = 0) {
    c.save();
    // The travelling pin on each formation link should stay below the clock.
    if (color === "white" && r === 0.084) c.globalAlpha *= 0.35;
    c.translate(x, y);
    c.rotate(rotation);
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const len = i % 2 ? r * 0.15 : i % 4 ? r * 0.64 : r;
      c.lineTo(cos((i * PI) / 4) * len, sin((i * PI) / 4) * len);
    }
    c.closePath();
    c.fill();
    c.restore();
  }

  // Split bristles leave a sliver of the background between the two tips.
  const strokeBody = new Path2D(
    "M-1 .32 Q-.39 -.72 .28 -.4 L.16 -.23 Q.57 -.39 1 -.92 Q.82 -.3 .39 .09 L.69 -.06 Q.1 .76 -.59 .32 L-.28 .51 Z",
  );
  const bristles = new Path2D(
    "M-.96 .63 Q-.43 .22 .05 .55 Q-.25 .54 -.96 .63 M-.21 -.57 Q.51 -.83 .81 -1.12 Q.53 -.68 -.21 -.57",
  );
  function brush(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    color: string,
  ) {
    if (length <= 0 || width <= 0) return;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(length, width);
    c.fillStyle = "#170f26";
    c.fill(strokeBody);
    c.fillStyle = color;
    c.fill(bristles);
    c.scale(0.96, 0.65);
    c.fill(strokeBody);
    c.scale(0.88, 0.35);
    c.fillStyle = "#fff9de";
    c.fill(strokeBody);
    c.restore();
  }
  // A pair of quadratic edges share both endpoints. Width is measured
  // perpendicular to the path, even when the cut runs nearly vertically.
  function filament(
    x: number,
    y: number,
    tx: number,
    ty: number,
    bend: number,
    width: number,
    color: string,
  ) {
    const dx = tx - x,
      dy = ty - y,
      length = Math.hypot(dx, dy);
    if (length < 0.004 || width <= 0) return;
    const nx = -dy / length,
      ny = dx / length;
    const cx = (x + tx) * 0.5 + nx * bend,
      cy = (y + ty) * 0.5 + ny * bend;
    const w = min(length * 0.18, width);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(cx + nx * w, cy + ny * w, tx, ty);
    c.quadraticCurveTo(cx - nx * w, cy - ny * w, x, y);
    // Spectral ribbons already use wound-local coordinates. Give their
    // crossing bristles one shared falloff, independent of tip travel.
    if (
      x < 0 &&
      tx > 0 &&
      (color === "#960d32" ||
        color === "#ff1831" ||
        color === "#ffdb79" ||
        color === "#ed1934")
    ) {
      const ink = c.createRadialGradient(0, 0, 0, 0, 0, 0.52);
      ink.addColorStop(0, color);
      ink.addColorStop(0.52, color + "60");
      ink.addColorStop(1, color + "00");
      c.fillStyle = ink;
    } else if (
      length > 0.35 &&
      (color === "#ea396876" || color === "#fffbd5")
    ) {
      // Feather long blade-to-wound bridges from the contact end.
      const wash = c.createLinearGradient(tx, ty, x, y);
      wash.addColorStop(0, color);
      wash.addColorStop(min(1, 0.7 / length), color.slice(0, 7) + "00");
      c.fillStyle = wash;
    } else c.fillStyle = color;
    c.fill();
  }

  // Return light travels on a bowed path, with a shorter afterimage as it
  // settles. Sample the same parabola for both ends and its midpoint.
  function returnLight(
    x: number,
    y: number,
    tx: number,
    ty: number,
    f: number,
    height: number,
    color: string,
    size: number,
  ) {
    const tail = max(0, f - 0.24);
    const px = mix(x, tx, f),
      py = mix(y, ty, f) - 4 * height * f * (1 - f);
    const sx = mix(x, tx, tail),
      sy = mix(y, ty, tail) - 4 * height * tail * (1 - tail);
    const bend = 2 * height * (f - tail) ** 2;
    const ribbon = (w: number, ink: string) => {
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo((sx + px) / 2, (sy + py) / 2 - bend - w, px, py);
      c.quadraticCurveTo((sx + px) / 2, (sy + py) / 2 - bend + w, sx, sy);
      c.fillStyle = ink;
      c.fill();
    };
    ribbon(size * 0.48, color + "a8");
    ribbon(size * 0.13, "#fff9dc");
    c.save();
    c.globalAlpha *= 0.42;
    glow(px, py, size * 0.8, color);
    c.restore();
    star(px, py, size * 0.39, "#fffbe1", -0.43);
    return { x: px, y: py };
  }

  const stones = stoneChips(c);
  const dust = dustBank();
  // The broken fault stays in the paving. Only the pressure front expands.
  const fault = new Path2D();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.91 + 0.12 * sin(i * 11);
    const r = 0.38 + 0.12 * cos(i * 8);
    fault.moveTo(0.06 * cos(a), 0.012 * sin(a));
    fault.lineTo(0.54 * r * cos(a + 0.31), 0.12 * r * sin(a + 0.31));
    for (let j = 0; j < 6; j++) {
      const angle = a + 0.118 * j;
      const reach = r * (1 + 0.12 * sin(j * 16 + i));
      fault.lineTo(reach * cos(angle), 0.21 * reach * sin(angle));
    }
    fault.lineTo(1.48 * r * cos(a + 0.47), 0.31 * r * sin(a + 0.47));
  }
  function roadBreak(
    x: number,
    y: number,
    contact: number,
    kind: typeof fx.hit | typeof fx.dash,
  ) {
    if (reduced || contact < 0 || contact >= 1) return;
    const slam = kind === fx.hit;
    const size = slam ? 1 : 0.49;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.globalAlpha *= clamp((1 - contact) * 2.1);
    // The slam leaves a registered ground print behind the actors.
    // Keep the foreground clear of a second, radial fracture.
    if (!slam) {
      line(fault, "#271722b5", 0.023);
      line(fault, "#ffca83", 0.01);
    } else if (contact < 0.28) {
      // A tight annulus loads into the pavement before the fault moves.
      const load = ease((contact * 0.29) / debrisDelay);
      c.save();
      c.globalAlpha *= clamp((0.28 - contact) / 0.14);
      c.scale(1, 0.18);
      const radius = mix(0.43, faultRadius(0), load);
      ring(0, 0, radius, "#250e24dc", 0.096);
      ring(0, 0, radius, "#ffb363", 0.025 + 0.026 * load);
      c.restore();
      glow(0, 0, 0.093, orange);
      star(0, 0, 0.086 * (1 - contact / 0.28), "#fffde5");
    }
    const duration = slam ? 0.29 : 0.27;
    const f = aftermath(contact * duration, duration);
    if (f < 0) {
      c.restore();
      return;
    }
    const front = ease(f * 1.42);
    c.save();
    c.scale(1, 0.18);
    const radius = faultRadius(front);
    c.globalAlpha *= slam ? 0.63 : 1;
    crescent(0, 0, 1.53, radius, 0.14 * (1 - f), "#ffeac2dc");
    crescent(0, 0, -1.79, radius, 0.09 * (1 - f), orange);
    c.restore();
    // Roll two banks out from the club, or sweep one forward in the
    // direction of the counter. Keep the rising dust below knee level.
    for (let i = 0; i < (slam ? 4 : 2); i++) {
      const side = slam && i % 2 ? -1 : 1;
      c.save();
      c.globalAlpha *= (slam ? 0.27 : 0.39) * (1 - f);
      c.translate(
        side * (0.09 + front * (0.24 + 0.17 * sin(i * 4))),
        0.024 * cos(i * 3),
      );
      c.scale(
        side * (0.16 + 0.46 * front),
        (0.065 + 0.17 * front) * (1 + 0.37 * cos(i * 7)),
      );
      c.fillStyle = i % 3 ? "#eec59f" : "#a37355";
      c.fill(dust);
      c.restore();
    }
    // Each piece tumbles on a short ballistic arc, independent of FPS.
    stones(f, 3, slam ? -1 : 1, 0);
    if (slam && f < 0.62) {
      const flash = 1 - f / 0.62;
      star(0, 0, 0.16 * flash, "#fff0bc", -0.061);
      for (let i = 0; i < 5; i++) {
        const angle = -0.19 - 0.67 * i;
        const distance = (0.24 + front) * (0.66 + 0.35 * sin(i * 11));
        const dx = cos(angle) * distance,
          dy = sin(angle) * distance * 0.48;
        const tail = 1 - 0.76 * flash;
        filament(dx * tail, dy * tail, dx, dy, 0.015, 0.021 * flash, orange);
        filament(dx * tail, dy * tail, dx, dy, 0, 0.009 * flash, "#fff2b5");
      }
    }
    c.restore();
  }
  function footDust(x: number, y: number, f: number, heavy: boolean) {
    if (heavy) return roadBreak(x, y, f, fx.hit);
    if (reduced || f < 0 || f >= 1) return;
    c.save();
    c.translate(x, y);
    c.globalAlpha *= 0.62 * (1 - f) ** 2;
    for (let i = 0; i < 7; i++) {
      const travel = ease(f) * (0.18 + 0.31 * (0.5 + 0.5 * cos(37 * i)));
      const dx = -travel,
        dy = -sin(f * PI) * (0.034 + 0.046 * (1 + sin(i * 14)));
      ellipse(
        dx,
        dy,
        0.048 + 0.082 * f,
        0.017 + 0.034 * f,
        i % 2 ? "#dfb988" : "#a67a59",
        0.19,
      );
      if (i % 3)
        filament(
          dx,
          dy,
          dx - 0.147 * (1 - f),
          dy - 0.072 * (1 - f),
          -0.018,
          0.017,
          i % 2 ? "#fff4bf" : gold,
        );
    }
    c.restore();
  }

  // Taper both ends of an open pressure wave. Reuse the profile for water,
  // moonlight and shock fronts without changing the warning clock's arc.
  function crescent(
    x: number,
    y: number,
    angle: number,
    r: number,
    width: number,
    color: string,
  ) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = color;
    c.beginPath();
    c.arc(0, 0, r, -PI * 0.5, PI * 0.5);
    const inner = r - width;
    c.bezierCurveTo(inner * 0.552, r, inner, r * 0.552, inner, 0);
    c.bezierCurveTo(inner, -r * 0.552, inner * 0.552, -r, 0, -r);
    c.closePath();
    c.fill();
    c.restore();
  }

  // Every shard is a wedge of the actual defeated sprite. Clip paths are
  // reused across kills, with a diagonal fracture across the point of impact.
  const fragments = Array.from({ length: 9 }, (_, i) => {
    const a = (i * tau) / 9 - 0.55,
      b = a + tau / 9;
    const path = new Path2D();
    path.moveTo(0, 0);
    for (const [angle, r] of [
      [a, 0.28],
      [a - 0.19, 0.45],
      [a, 2],
      [b, 2],
      [b - 0.19, 0.45],
      [b, 0.28],
    ])
      path.lineTo(r * cos(angle), r * sin(angle));
    path.closePath();
    return { path, x: cos((a + b) * 0.5), y: sin((a + b) * 0.5) };
  });

  const ashFlake = new Path2D("M-1 -.3 L.3 -.6 L1 .2 L-.45 .5Z");
  const ashWisp = new Path2D(
    "M0 0 C-.8 -.17 .64 -.41 .12 -.64 Q-.31 -.85 .38 -1 " +
      "Q.03 -.84 .46 -.64 C1 -.36 -.24 -.23 0 0",
  );
  const ashDrift = 0.36;
  function risingAsh(
    m: Mark,
    seconds: number,
    start: number,
    fade: number,
    driftTime: number,
    x: number,
    y: number,
    size: number,
  ) {
    const kind = -m.target;
    const boss = kind === 6;
    const lord = boss && m.keeper === 2;
    const count = boss ? 100 : kind === 4 ? 75 : 40;
    const spread = kind === 2 ? 0.55 : boss || kind === 4 ? 0.21 : 0.17;
    const crown = lord ? 0.87 : boss ? 0.76 : kind === 2 ? 0.32 : 0.59;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    for (let i = 0; i < count; i++) {
      // Release the last wave early enough to clear the torso. Only one
      // dark flake and two coals per fifteen particles ride the long draft.
      const linger = i % 15 === 1 || i % 15 === 8 || i % 15 === 13;
      if (!linger && seconds >= fade + 0.095) continue;
      const seed = m.id * 3.71 + i * 2.4;
      const phase = 0.03 + (0.92 * (i + 0.35 * sin(seed))) / count;
      const birth = mix(start, fade - 0.065, phase);
      const end = linger
        ? fade + mix(0.28, driftTime, 0.5 - 0.5 * cos(seed))
        : min(fade + (i % 5 ? 0.095 : 0.035), birth + 0.2 + 0.055 * cos(seed));
      const elapsed = seconds - birth;
      const life = elapsed / (end - birth);
      if (life <= 0 || life >= 1) continue;
      const band = (i * 0.414214 + m.id * 0.13) % 1;
      let dx = spread * sin(seed);
      let height = mix(0.035, crown, band);
      // The cleaver and odachi plant to the left. The train streams
      // right and the Lord's swept mane rises above his bowed head.
      if (lord || kind === 4) {
        if (i % 4 === 0) {
          const reach = (lord ? 0.77 : 0.36) * band;
          dx = (i % 8 ? 1 : -1) * (0.17 + reach);
          height = (lord ? 0.48 : 0.35) - (dx < 0 ? 0.65 : 0.31) * reach;
        } else if (lord && band > 0.65) dx = 0.09 + dx * 0.7;
      }
      // Give the long-lived flecks the same initial gust as the wisps.
      // As the gust dies, a slower eddy carries the survivors up and right.
      const gust = ease(elapsed / (0.23 + 0.04 * cos(seed)));
      const curl = sin(seed * 1.7 + 3.2 * gust + 4 * elapsed) - sin(seed * 1.7);
      const drift =
        gust * (0.23 + 0.16 * sin(seed * 4.7)) + 0.34 * elapsed + 0.075 * curl;
      const lift = gust * (0.24 + 0.17 * cos(seed * 3)) + 0.38 * elapsed;
      const r = (0.009 + 0.003 * sin(seed * 7)) * (1 - 0.46 * life);
      c.save();
      c.translate(dx + drift, -height - lift);
      c.globalAlpha *= clamp(elapsed / 0.025) * (1 - life ** (linger ? 3 : 2));
      if (i % 5 === 0) {
        c.globalAlpha *= clamp((fade + 0.035 - seconds) / 0.11);
        c.rotate(0.48 + 0.32 * curl);
        c.scale((i % 2 ? -1 : 1) * (0.048 + 0.12 * life), 0.09 + 0.64 * lift);
        c.fillStyle = "#1a152843";
        c.fill(ashWisp);
        c.rotate(0.11 * curl);
        c.scale(0.55, 0.81);
        c.fill(ashWisp);
      } else if (i % 5 < 3) {
        c.rotate(seed + life * 5.7);
        c.scale(1.55 * r, r * (0.4 + 0.8 * Math.abs(cos(seed + life * 7))));
        c.fillStyle = i % 3 ? "#211b2b" : "#b1a29a";
        c.fill(ashFlake);
      } else {
        const hot = i % 2 === 0;
        glow(0, 0, r * (linger ? 4.5 : 3.5), hot ? gold : "#dc143c");
        ellipse(
          0,
          0,
          r * 0.65,
          r * 1.55,
          hot ? "#ffdf79" : "#ff4431",
          drift * 4,
        );
      }
      c.restore();
    }
    c.restore();
  }

  function defeat(
    m: Mark,
    t: number,
    foes: Sprite[][] | undefined,
    flashes: Sprite[][] | undefined,
    unit: number,
    soul: Sprite,
    cinders: Sprite[],
    skeletal = false,
    keeper?: ReturnType<typeof keeperSprites>,
  ) {
    const p = m.pose!;
    const boss = m.target === -6;
    if (t < m.start) {
      if (skeletal) return;
      // Carry the previous recoil forward while the sword travels through
      // the pack. A diving bat springs back up into the counterattack.
      const lead = m.before ?? p;
      const progress = clamp((t - m.tick) / (m.start - m.tick));
      c.save();
      c.translate(mix(lead.x, p.x, progress), mix(lead.y, p.y, progress));
      c.rotate(mix(lead.angle, p.angle, progress));
      if (boss) keeper!(m.keeper ?? 0, p.keeperCel ?? 0, 0, 0, p.size);
      else draw(foes![p.sprite][p.frame], 0, 0, p.size, p.anchor);
      c.restore();
      return;
    }
    const duration = boss ? 0.948 : 0.81 + 0.052 * (m.id % 3);
    const seconds = t - m.start;
    const age = seconds / duration;
    if (age >= 1 && reduced) return;
    const f = clamp(age),
      impact = clamp((f - 0.047) * 4);
    const cause = m.cause ?? m.kind;
    const color = colors[cause] || gold;
    const { sprite } = p;
    const fallen = f > 0.052;
    const frame = fallen ? 2 : p.frame;
    const size =
      fallen && (skeletal || !boss)
        ? [0.73, 0.77, 0.53, boss ? 1.18 : 0.94, boss ? 1.38 : 0.88, 1.13][
            sprite
          ]
        : p.size;
    const anchor = fallen
      ? [0.5, 0.46, 0.5, 0.55, 0.47, 0.47][sprite]
      : p.anchor;
    function piece(flash = false) {
      if (boss) keeper!(m.keeper ?? 0, p.keeperCel ?? 0, 0, 0.5, 1, flash, f);
      else draw((flash ? flashes! : foes!)[sprite][frame], 0, 0.5, 1, anchor);
    }

    // Pin the defeated body for a beat, then carry its momentum into a
    // knockback arc or collapse before the silhouette scatters into cinders.
    const swept = !boss && cause === fx.tide;
    const crumple = !boss && cause === fx.bolt;
    const skid = !boss && cause === fx.dash && p.y > -0.2;
    const shatterStart = boss ? 0.46 : swept ? 0.41 : 0.357;
    const shatterRate = boss ? 2.77 : 2.46;
    const shatter = clamp((f - shatterStart) * shatterRate);
    const recoil = ease(impact);
    const spacing = clamp(m.order * 0.3) * (crumple ? 0.12 : 0.48);
    const x =
      max(p.x, m.x * unit) +
      spacing * recoil +
      size *
        recoil *
        (boss ? 0.04 : crumple ? 0.024 : skid ? 0.78 : swept ? 0.64 : 0.35);
    const lift = skid
      ? 0.064
      : crumple
        ? 0
        : swept
          ? 0.94
          : sprite === 2
            ? 0.38
            : 0.23;
    const ground = crumple ? 1 - impact ** 2 : boss ? 1 - recoil : 1;
    const squash = crumple ? 1 - recoil * 0.42 : 1;
    const y =
      p.y * ground -
      size * lift * sin(impact * PI * (swept ? 0.73 : 1)) -
      size * squash * 0.5;
    if (skid && f < 0.37 && !reduced) {
      c.save();
      c.globalAlpha = 1 - f / 0.37;
      draw(cinders[4], x - size * 0.43, 0.14, 0.64);
      for (let i = 1; i < 6; i++)
        ellipse(
          x - i * 0.132 * recoil,
          -0.026 * i * recoil,
          0.079,
          0.017,
          gold,
        );
      c.restore();
    }
    if (!reduced) {
      // Match defeatStance's dissolve. Sprite shards lose both area and
      // opacity, leaving under 1% of the silhouette at 80% shatter.
      const lord = boss && m.keeper === 2;
      const fade =
        duration *
        (skeletal ? (boss ? 0.92 : 0.78) : shatterStart + 0.8 / shatterRate);
      const start = min(
        fade - 0.18,
        duration * (lord ? 0.66 : boss ? 0.59 : m.target === -4 ? 0.52 : 0.46),
      );
      const drift = skeletal ? ashDrift : min(ashDrift, 1 - fade);
      if (seconds > start && seconds < fade + drift) {
        // The wolf and bat slide forward before settling onto the road.
        const slide = m.target === -2 ? 0.36 : m.target === -3 ? 0.22 : 0;
        const scale = boss ? ((m.keeper ?? 0) === 0 ? 1.24 : 1.12) : 1;
        const ax = skeletal ? p.x + p.size * slide : x;
        const ay = skeletal ? (p.depth ?? 0) : y + size * squash * 0.5;
        const radius = skeletal ? p.size * scale : size;
        risingAsh(m, seconds, start, fade, drift, ax, ay, radius);
        if (fade + drift > 1)
          m.ashTail ??= {
            start: m.start + 1,
            end: m.start + fade + drift,
            draw: (time) =>
              risingAsh(m, time - m.start, start, fade, drift, ax, ay, radius),
          };
      }
    }
    if (age >= 1) return;
    if (!skeletal && shatter < 1) {
      c.save();
      c.translate(x, y);
      c.scale(size, size * squash);
      const fall = boss
        ? -0.04
        : skid
          ? -0.18
          : crumple
            ? 0.09
            : swept
              ? 1.39
              : 0.21 + (m.id % 4) * 0.097;
      if (!reduced) c.rotate(mix(p.angle, fall, swept ? impact : recoil));
      const a = 1 - shatter;
      c.globalAlpha = a;
      if (!shatter || reduced) {
        piece();
        c.globalAlpha = a * (0.045 + (boss ? 0.42 : 0.87) * clamp(1 - f * 13));
        piece(true);
      } else {
        for (const shard of fragments) {
          const drift = shatter * (0.715 + sin(m.id + shard.x * 73) * 0.32);
          c.save();
          c.translate(
            shard.x * drift + 0.32 * shatter,
            shard.y * drift - 0.86 * shatter + 0.54 * shatter ** 2,
          );
          c.rotate(shard.y * shatter * 1.93);
          c.scale(a, a);
          c.clip(shard.path);
          piece();
          // Ember edges trace the moving fracture before it burns away.
          c.strokeStyle = color;
          c.lineWidth = 0.009;
          c.stroke(shard.path);
          c.restore();
        }
        c.globalAlpha = sin(shatter * PI);
        const debris = 1 + shatter * 0.92;
        draw(cinders[4], 0.09, 0.47, debris);
      }
      if (f < 0.214 && m.kind !== fx.cut && m.kind !== fx.finish) {
        const sweep = ease(f * 5);
        c.rotate(
          m.kind === fx.bolt ? -1.34 : m.kind === fx.tide ? 0.63 : -0.82,
        );
        c.globalAlpha = clamp(1 - f * 4.76);
        brush(0, 0, 0, sweep * 1.13, 0.078, color);
      }
      c.restore();
    }
    if (f < 0.354 || reduced || m.kind === fx.banish) return;
    const pulse = clamp((f - 0.354) * 5);
    const travel = clamp((f - 0.51) / 0.49);
    // Return a single lit mote to the hero. A curved path makes its motion
    // distinct from incoming spells and gathers the visual noise quickly.
    c.save();
    c.globalAlpha = pulse * clamp((1 - f) * 14);
    const mote = returnLight(
      x,
      y - 0.12,
      -0.08,
      -0.56,
      travel * travel,
      0.41 + 0.055 * (m.id % 5),
      color,
      boss ? 0.21 : 0.11,
    );
    if (boss || !skeletal)
      draw(
        boss ? cinders[5] : soul,
        mote.x,
        mote.y + 0.048,
        boss ? 0.31 : 0.14,
      );
    c.restore();
  }

  // The scene draws travelling cuts, spell leaders and the expanding seal.
  // Keep this layer local to the wound and open its center after the hold.
  const splinter = new Path2D("M-.067 .013 L-.018 -.023 .052 -.006 .024 .017Z");
  const facet = new Path2D("M-.067 .013 L-.018 -.023 .052 -.006 -.009 -.004Z");
  const slash = new Path2D(
    "M-.28 .026 Q-.12 -.036 .012 -.033 L-.04 -.077 .082 -.035 " +
      ".044 -.028 .32 -.069 Q.126 .003 .054 .008 L.145 .036 " +
      ".009 .021 -.126 .058 -.076 .025Z",
  );
  const fork = new Path2D(
    "M-.26 .042 L-.039 -.049 -.055 -.008 .063 -.02 .027 .012 " +
      ".26 -.038 -.012 .062 .002 .019 -.108 .047 -.082 .005Z",
  );
  // Pin the brightest value to contact. Two unequal pairs of fine rays
  // follow the blades, opening clear wedges between the fighters.
  function contactSpark(age: number, second: number) {
    const power = 1 - clamp((age - debrisDelay) / 0.05);
    if (!power) return;
    c.save();
    c.globalAlpha *= power;
    const reach = reduced ? 0.1 : 0.19;
    for (const angle of [0, second]) {
      const dx = cos(angle) * reach,
        dy = sin(angle) * reach;
      for (const side of [1, -0.69]) {
        filament(0, 0, side * dx, side * dy, 0, 0.013 * power, gold);
        filament(
          0,
          0,
          side * dx * 0.55,
          side * dy * 0.55,
          0,
          0.006 * power,
          "#fff6c1",
        );
      }
    }
    glow(0, 0, 0.057, gold);
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(0, 0, 0.019 * power, 0, tau);
    c.fill();
    c.restore();
  }

  function steel(age: number, parry: boolean) {
    if (parry && age < 0.13) {
      const t = age / 0.13;
      const r = 0.067 + 0.103 * ease(t);
      const w = 0.014 * (1 - t * t);
      ring(0, 0, r, "#34132b92", w * 1.29);
      ring(0, 0, r, gold, w);
      ring(0, 0, r - w * 0.22, "#fff9ce", w * 0.36);
    }
    const f = aftermath(age, 0.18);
    if (parry || reduced || f < 0 || f >= 1) return;
    for (const angle of [-2.85, -0.4, 0.16, 2.68]) {
      const dx = cos(angle),
        dy = sin(angle);
      const tip = 0.095 + (0.24 + 0.065 * dx) * ease(f);
      const tail = tip * (0.26 + 0.74 * f);
      filament(
        dx * tail,
        dy * tail,
        dx * tip,
        dy * tip,
        0,
        0.021 * (1 - f),
        gold,
      );
      filament(
        dx * tail,
        dy * tail,
        dx * tip,
        dy * tip,
        0,
        0.009 * (1 - f),
        "#fffef0",
      );
    }
  }

  function fracture(age: number, seal: boolean) {
    // Match the outgoing seal ring's radius as it takes over the break.
    const crack = clamp(age / (seal ? 0.047 : 0.122));
    if (crack < 1) {
      const r = 0.087 + (seal ? 0.24 : 0.116) * ease(crack);
      const width = 0.017 * (1 - crack);
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5 + 0.22 * crack;
        const arc = 1.15 - 0.73 * crack;
        ring(0, 0, r, "#3b192c91", width * 1.22, a, arc);
        ring(0, 0, r, gold, width, a, arc);
        ring(0, 0, r + width * 0.29, "#fffad5", width * 0.32, a, arc);
      }
    }
    const f = aftermath(age, 0.235);
    if (reduced || f < 0 || f >= 1) return;
    for (let i = 0; i < (seal ? 6 : 4); i++) {
      const angle = i === 0 ? PI - 0.26 : 0.26 * (i - 3);
      const d = (seal ? 0.21 : 0.1) + ease(f) * (0.27 + 0.12 * sin(11 * i));
      const size = (i % 2 ? 0.61 : 1) * (1 - f * f);
      c.save();
      c.translate(d * cos(angle), d * sin(angle) + 0.21 * f * f);
      c.rotate(angle + (i % 2 ? -2 : 3) * f);
      c.scale(size, size);
      line(splinter, "#421633a3", 0.006);
      c.fillStyle = "#ffa51e";
      c.fill(splinter);
      c.fillStyle = "#fff6b0";
      c.fill(facet);
      c.restore();
    }
  }

  function inkCut(age: number) {
    const fade = 1 - clamp((age - debrisDelay) / 0.102);
    if (fade > 0) {
      c.save();
      c.scale(0.76 + 0.39 * ease(age / 0.072), fade);
      line(slash, "#240e2899", 0.008);
      c.fillStyle = "#bd052f";
      c.fill(slash);
      filament(-0.19, 0.012, 0.25, -0.048, -0.016, 0.026, "#ff3547");
      c.restore();
    }
    const f = aftermath(age, 0.192);
    if (reduced || f < 0 || f >= 1) return;
    for (let i = 0; i < 4; i++) {
      const a = 0.21 * (i - 1.6);
      const d = 0.11 + ease(f) * (0.23 + 0.1 * sin(8 * i));
      ellipse(
        d * cos(a),
        d * sin(a) + 0.13 * f * f,
        0.048 * (1 - f),
        0.014 * (1 - f),
        i % 2 ? "#ff203b" : "#82092d",
        a + f,
      );
    }
  }

  function spellFlash(age: number, water: boolean) {
    const flash = 1 - clamp(age / 0.136);
    if (flash > 0) {
      c.save();
      c.scale(0.8 + 0.4 * ease(age / 0.09), flash);
      if (water) {
        filament(-0.22, 0, 0.24, 0, 0.056, 0.112, "#067fe4");
        filament(-0.17, 0, 0.22, 0, 0.041, 0.065, "#eaffff");
        filament(-0.14, -0.014, 0.14, -0.11, 0.05, 0.032, aqua);
      } else {
        line(fork, "#0955c7b3", 0.029);
        line(fork, aqua, 0.02);
        c.fillStyle = "#f3ffff";
        c.fill(fork);
      }
      c.restore();
    }
    const f = aftermath(age, 0.206);
    if (reduced || f < 0 || f >= 1) return;
    for (let i = 0; i < 5; i++) {
      const a = water ? 0.36 * (i - 2) : (i * tau) / 5;
      const d = 0.072 + (0.21 + 0.08 * cos(i * 9)) * ease(f);
      const size = 1 - f;
      c.save();
      c.translate(d * cos(a), d * sin(a) + (water ? 0.16 * f * f : 0));
      c.rotate(a);
      c.scale(size, size);
      if (water) {
        filament(-0.09, 0, 0.021, 0, 0, 0.032, aqua);
        ellipse(0, 0, 0.024, 0.016, "#eaffff");
      } else {
        c.scale(0.32, 0.31);
        c.fillStyle = i % 2 ? "#edffff" : aqua;
        c.fill(fork);
      }
      c.restore();
    }
  }

  function discharge(m: Mark, age: number, x: number, y: number) {
    // scene.arc already inks the sky leader. Reserve the foreground for
    // a brief exposure change centered on the struck surface.
    c.save();
    c.translate(x, y);
    c.globalAlpha *= (reduced ? 0.45 : 0.78) * clamp((0.11 - age) / 0.08);
    c.save();
    const flash = 1 - ease((age - 0.02) / 0.062);
    c.globalCompositeOperation = "screen";
    c.globalAlpha *= reduced ? 0.36 : flash;
    glow(0, 0, 0.16 + 0.23 * flash, m.held?.soaked ? aqua : violet);
    c.restore();
    star(0, 0, 0.055 + 0.076 * flash, "#f7faff", -0.36);
    c.restore();
  }

  // The narrow throat stays on the blade. Roll the leading edge back
  // into the wave while the smaller lobe peels off to the right.
  const hiss = new Path2D(
    "M0 .012 Q-.038 -.074 -.19 -.104 Q-.159 -.111 -.137 -.105 " +
      "C-.302 -.162 -.219 -.294 -.132 -.243 " +
      "C-.129 -.372 .055 -.386 .05 -.262 " +
      "Q.124 -.295 .138 -.223 Q.188 -.174 .088 -.122 " +
      "Q.112 -.151 .093 -.166 Q.044 -.143 .014 -.063 L.122 -.105Z",
  );
  const billow = new Path2D(
    "M.002 -.007 Q-.043 -.112 -.161 -.142 " +
      "C-.287 -.2 -.165 -.295 -.13 -.2 Q-.123 -.238 -.082 -.239 " +
      "C-.121 -.252 -.092 -.326 -.035 -.328 " +
      "C.04 -.337 .056 -.236 -.019 -.244 Q.009 -.218 .044 -.241 " +
      "C.113 -.292 .168 -.202 .112 -.173 Q.126 -.21 .077 -.208 " +
      "Q.015 -.201 .01 -.106 Q.005 -.142 -.039 -.156 Q0 -.112 .002 -.007Z",
  );
  const bead = new Path2D("M-.077 0 L.009 -.027 Q.067 .003 .019 .023Z");
  const glint = new Path2D("M-.052 0 L.009 -.02 .028 -.004Z");
  function vapor(point: NonNullable<Mark["steam"]>, u: number) {
    const open = reduced ? 0.78 : ease(u * 2.6);
    c.save();
    c.globalAlpha *= (reduced ? 0.72 : 1) * clamp((1 - u) * 2.4);
    c.save();
    c.translate(point.x, point.y);
    c.scale(1.38 + 1.16 * open, 1.29 + 1.42 * open);
    c.rotate(-0.13);
    printCel(c, hiss, "#c1f7ff", "#102048", 0.026);
    c.fillStyle = "#ffffff";
    c.fill(billow);
    // Split the two banks at the hot seam. The center stays white as
    // the leading roll peels back over the breaker.
    filament(0, 0, -0.062, -0.238, 0.038, 0.089, "#ffffff");
    filament(-0.014, -0.034, -0.279, -0.211, 0.052, 0.018, "#eaffff");
    filament(0.024, -0.032, 0.178, -0.193, -0.05, 0.022, "#ffffff");
    star(0, 0, 0.106 * (1 - u), "#ffdb69", -0.19);
    star(0, 0, 0.075 * (1 - u), "#ffffff", -0.19);
    c.restore();
    if (!reduced) {
      // Spray separates on impact. Only the steam follows the hot
      // blade when the Lord snaps his guard back above his shoulder.
      c.translate(point.origin.x, point.origin.y);
      for (let i = 0; i < 9; i++) {
        const f = clamp((u + 0.09 - (i % 3) * 0.035) * 1.04);
        if (!f || f === 1) continue;
        const angle = -3.36 + i * 0.453 + 0.09 * sin(5 * i);
        const r = (0.59 + 0.16 * sin(8 * i) - 0.54 * sin(angle)) * ease(f);
        const size = (0.62 + 0.22 * cos(4 * i)) * (1 - f * f);
        c.save();
        c.translate(r * cos(angle), r * sin(angle) + 0.16 * f * f);
        c.rotate(angle);
        c.scale(size, size);
        printCel(c, bead, "#3be3f2", "#102048", 0.023);
        c.fillStyle = "#fff";
        c.fill(glint);
        c.restore();
      }
    }
    c.restore();
  }
  function dashBurst(age: number) {
    const u = reduced ? 0.5 : ease(age / 0.18);
    c.save();
    c.globalAlpha *= 0.69;
    c.scale(0.65 + 0.34 * u, 1.04 - 0.61 * u);
    printCel(c, dashSlash(), "#ff2616", "#23082199", 0.031);
    printCel(c, dashEdge(), "#fffdeb", "#ff9a1e", 0.024);
    c.restore();
    if (!reduced)
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.145 + 0.059 * sin(i * 13);
        const d = (0.24 + u * 0.62) * (1 + 0.27 * sin(i * 13));
        brush(
          d * cos(a),
          d * sin(a),
          a,
          0.36 - u * 0.26,
          0.052 - u * 0.033,
          i % 2 ? gold : "#ff1234",
        );
      }
    const size = 0.26 - 0.14 * u;
    star(0, 0, size, "#630c3096", 1.19);
    star(0, 0, size * 0.84, gold, 1.19);
    star(0, 0, size * 0.45, "#ffefad", 0.36);
  }
  function burst(m: Mark, t: number, x: number, y: number) {
    const age = t - m.start;
    if (m.steam && age >= 0 && age < steamDuration)
      vapor(m.steam, age / steamDuration);
    if (m.kind === fx.reflect || (m.kind === fx.hit && !m.damage))
      bloom.reflect(age, m.contact?.x ?? x, m.contact?.y ?? y);
    if (m.contact) ({ x, y } = m.contact);
    if (age < 0 || age >= 0.27 || !m.target || m.breaksSeal || m.parried)
      return;
    const k = m.kind;
    if (k === fx.bolt) {
      if (age < 0.11) discharge(m, age, x, y);
      return;
    }
    const type = contactType(m);
    const { weight, sweep, slam, moon } = impactWeight(m);
    const water =
      (m.cause ?? k) === fx.tide ||
      (k === fx.hit && (m.attack === move.orb || m.attack === move.rain));
    const axis =
      m.contact?.angle ??
      (type === "magic"
        ? water
          ? -0.91
          : -1.39
        : k === fx.hit && !sweep
          ? slam
            ? -2.78
            : -2.63
          : strikeAngle(k, sweep));
    if (k === fx.dash && grounded(m.before))
      roadBreak(x, m.before.y, age / 0.27, k);
    c.save();
    c.translate(x, y);
    c.rotate(axis);
    c.lineJoin = "round";
    c.lineCap = "butt";
    if (moon) eclipseCuts(c, age, reduced, true);
    const size = (reduced ? 0.67 : 1) * (0.84 + 0.17 * weight);
    c.scale(size, size);
    c.globalAlpha *= (reduced ? 0.62 : 1) * (1 - ease((age - 0.078) / 0.125));
    c.save();
    const signature =
      k === fx.dash ||
      m.cause === fx.fury ||
      m.cause === fx.storm ||
      m.cause === fx.frost;
    c.globalAlpha *=
      (signature ? 0.69 : 1) * (1 - (slam ? 0.47 : 0.27) * weight);
    if (k === fx.dash && !moon && age < 0.18) {
      c.save();
      // Carry sparks with the moving body even if the blade rolls back.
      c.rotate(strikeAngle(k, false) - axis);
      dashBurst(age);
      c.restore();
    }
    switch (type) {
      case "steel":
        steel(age, k === fx.parry);
        break;
      case "armor":
        fracture(age, k === fx.break);
        break;
      case "ink":
        inkCut(age);
        break;
      case "magic":
        // Leave the keeper's hands visible during the first guard beat.
        if (k === fx.tide && m.target === 6) {
          c.scale(0.62, 0.78);
          if (m.steam) c.globalAlpha *= 0.62;
        }
        spellFlash(age, water);
        break;
      default: {
        const color = type === "guard" ? jade : colors[m.cause ?? k] || gold;
        const fade = 1 - clamp(age / 0.164);
        if (fade > 0) {
          glow(0, 0, 0.14 * fade, color);
          brush(0, 0, 0, 0.21, 0.071 * fade, color);
        }
      }
    }
    c.restore();
    // A small fixed pin holds the eye at the wound while debris departs.
    if (type === "steel" || type === "armor") {
      contactSpark(
        age,
        m.contact?.crossing === undefined ? 1.22 : m.contact.crossing - axis,
      );
    } else if (
      age < 0.09 &&
      (type === "ink" ||
        type === "magic" ||
        type === "guard" ||
        k === fx.reflect)
    ) {
      const r = 0.074 * (1 - ease((age - debrisDelay) / 0.05));
      const tint = type === "ink" ? orange : type === "magic" ? aqua : jade;
      star(0, 0, r, moon ? "#fff8e1" : type === "ink" ? red : tint);
      glow(0, 0, r * 0.83, tint);
      ellipse(0, 0, r * 0.24, r * 0.19, "#fffef9");
    }
    c.restore();
  }
  function spellColor(e: Enemy) {
    if (e.move === move.orb || e.move === move.rain || e.move === move.wall)
      return aqua;
    if (e.move === move.barrage) return jade;
    return e.move === move.volley ? violet : orange;
  }
  // The red lacquer hangs over the attacker's head. Keep the brass clock
  // separate from the pendant so the counter color cannot obscure time left.
  const blade = new Path2D(
    "M0 -0.79 Q.12 -.76 .22 -.63 L.068 .18 L-.065 .24 L-.22 -.59 Z",
  );
  const doubt = new Path2D(
    "M-.4 -.42 C-.34 -.96 .52 -.92 .4 -.33 Q.37 -.14 .15 -.04 L.05 .22 L-.11 .22 Q-.16 -.05 .055 -.27 C.28 -.54 -.15 -.71 -.19 -.31 Z",
  );
  const fin = new Path2D(
    "M.7 -.26 Q1.36 -.21 1.91 -.93 L1.64 -.25 L1.84 -.38 Q1.45 .26 .85 .44 Z",
  );
  const brass = new Path2D(
    "M0 -1.38 L1.13 -.32 L1.1 .37 L0 1.47 L-1.1 .37 L-1.13 -.32 Z",
  );
  const notch = new Path2D("M-.16 1.07 L0 1.37 L.16 1.07 L0 1.16 Z");
  function lacquer(feint: boolean, urgent: boolean) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 144;
    const g = tile.getContext("2d")!;
    g.translate(72, 72);
    g.scale(46, 46);
    const metal = g.createLinearGradient(-0.8, -1, 0.34, 1.35);
    for (const [pos, tint] of [
      "#61361e",
      "#fff1ad",
      "#f2b53d",
      "#55281a",
      "#f9bd54",
      "#fff7cd",
    ].entries())
      metal.addColorStop(pos / 5, tint);
    g.lineJoin = "round";
    g.strokeStyle = "#190610";
    g.lineWidth = 0.135;
    g.stroke(brass);
    g.fillStyle = metal;
    g.fill(brass);
    g.fillStyle = "#260f19";
    g.beginPath();
    g.arc(0, 0, 1.1, 0, tau);
    g.fill();
    const gem = g.createRadialGradient(-0.25, -0.49, 0, 0, 0, 0.94);
    gem.addColorStop(0, feint ? "#e584ff" : urgent ? "#ffad29" : "#ff5337");
    gem.addColorStop(0.42, feint ? "#ab32d7" : urgent ? "#ff4424" : "#ba0517");
    gem.addColorStop(0.9, feint ? "#38123f" : urgent ? "#990519" : "#51031c");
    gem.addColorStop(1, "#1d0916");
    g.fillStyle = gem;
    g.beginPath();
    g.arc(0, 0, 0.88, 0, tau);
    g.fill();
    g.strokeStyle = "#fff7d56a";
    g.lineWidth = 0.042;
    g.beginPath();
    g.arc(0, 0, 0.738, -2.84, -1.92);
    g.stroke();
    const mark = feint ? doubt : blade;
    g.strokeStyle = "#4e0e10";
    g.lineWidth = 0.072;
    g.stroke(mark);
    g.fillStyle = "#fff9d8";
    g.fill(mark);
    g.beginPath();
    g.moveTo(0, 0.34);
    g.lineTo(0.176, 0.526);
    g.lineTo(0, 0.72);
    g.lineTo(-0.176, 0.526);
    g.closePath();
    g.stroke();
    g.fill();
    g.fillStyle = "#fffed3";
    g.fill(notch);
    return tile;
  }
  const emblems = [
    lacquer(false, false),
    lacquer(false, true),
    lacquer(true, false),
  ];

  // Project onto the causeway below the player. The two live edges converge
  // exactly at impact and hold still when a Winter Seal freezes the tell.
  let leadId: number | undefined;
  function ground(e: Enemy, fraction: number) {
    // The scene also calls this for the leader of a displaced HUD clock.
    leadId = e.id;
    if (e.kind !== 6 && !e.leader && e.move !== move.slam) return;
    const { progress: f, feint } = warningPhase(e, fraction);
    const hue = feint ? violet : red;
    const extent = feint ? 0.48 : 0.65;
    c.save();
    c.scale(extent, extent * 0.205);
    c.globalAlpha = (0.61 + 0.36 * f) * ease(f * 5);
    glow(0, 0, 1.58, hue, true);
    ellipse(0, 0, 1, 0.995, feint ? "#380b76ad" : "#70041294");
    for (let i = 0; i < 11; i++) {
      const a = (i * tau) / 11,
        b = a + 0.29 + 0.21 * sin(i * 35);
      filament(
        1.02 * cos(a),
        1.02 * sin(a),
        1.1 * cos(b),
        1.1 * sin(b),
        -0.05,
        0.03,
        hue,
      );
    }
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      const phase = reduced ? 0 : f * 0.61;
      for (let i = 0; i < 3; i++) {
        const a = (i * PI) / 3 + phase - 0.82;
        ring(0, 0, 1.08, "#ffba71", 0.018, a, 0.71);
        star(0.78 * cos(a), 0.78 * sin(a), 0.083, "#ffe5a4", a);
      }
      c.restore();
    }
    c.restore();
    warningRim(c, e, fraction);
    if (reduced) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.34 + 0.48 * f;
    for (let i = 0; i < 9; i++) {
      const phase = (f * 2.85 + i * 0.618) % 1;
      const x = sin(i * 46.45) * extent * (1 - 0.14 * phase);
      ellipse(
        x,
        -0.027 - phase * 0.21,
        0.008,
        0.018 * (1 - phase),
        i % 3 ? hue : gold,
        phase * 0.41,
      );
    }
    c.restore();
  }
  function telegraph(
    e: Enemy,
    p: Pose,
    t: number,
    fraction: number,
    primary: boolean,
  ) {
    const { progress: f, feint, urgent } = warningPhase(e, fraction);
    const color = spellColor(e);
    const boss = e.kind === 6;
    const rain = e.move === move.rain;
    const wave = e.move === move.wave;
    const shot =
      wave ||
      rain ||
      e.move === move.orb ||
      e.move === move.volley ||
      e.move === move.barrage;
    c.save();
    const gain = warningGain(e, fraction, primary || e.id === leadId);
    c.globalAlpha *= gain;
    // A displaced clock gets a second call with shot=0. Keep the sight
    // at the original hand and release it when the arrow starts moving.
    const crossfire = e.move === move.crossfire;
    if (
      (crossfire || e.move === move.snipe) &&
      e.shot < 0 &&
      e.tell - fraction >= flightTicks[e.move]
    ) {
      const x = max(0.61, p.x - p.size * 0.31);
      const y = p.y - p.size * 0.56;
      const lift = crossfire ? 0.21 + 0.19 * e.slot : 0.075;
      const sight = new Path2D();
      sight.moveTo(x, y);
      sight.quadraticCurveTo(
        (x + 0.085) / 2,
        (y - 0.51) / 2 - 2 * lift,
        0.085,
        -0.51,
      );
      line(sight, "#bc131583", 0.027);
      line(sight, "#ffddb4b7", 0.008);
    }
    if (shot && e.shot < 0) {
      const charge = clamp(f * 2);
      const radius = (e.leader ? 0.12 : 0.2) * charge + 0.034;
      const x =
        p.x - (rain ? 0 : wave ? 0.24 : p.frame === 1 ? 0.52 : 0.29) * p.size;
      const y = p.y - p.size * (rain ? 0.86 : wave ? 0.72 : 0.57);
      glow(x, y, radius * 1.85, color, true);
      star(x, y, radius, "#fffdf0", t * 4);
      if (!reduced) {
        for (let j = 0; j < 8; j++) {
          const a = (j * 0.37 + t * 1.45) % 1;
          const r = radius * (1 + 2.85 * a),
            angle = t * 3 + j * 2.4;
          ellipse(
            x + r * cos(angle),
            y + r * sin(angle),
            0.045,
            0.016,
            j % 2 ? color : "#fff5bf",
            angle,
          );
        }
      }
    }
    if (rain && e.shot < 0) {
      const charge = ease(f * 2);
      const y = -2.11;
      c.globalAlpha *= charge;
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.41;
        glow(x, y - i * i * 0.09, 0.25, aqua);
        star(x, y - i * i * 0.09, 0.12, "#fff", PI / 2);
        ellipse(x, y + 0.23, 0.012, 0.21, "#b3fdffa3");
      }
    }
    if (!primary) {
      c.restore();
      return;
    }
    const r = boss ? 0.15 : e.leader ? 0.135 : 0.113;
    const { x, y } = calloutAnchor(
      p.x,
      p.y - p.size - r * (e.chain ? 1.83 : 1.57) - (boss ? 0.25 : 0),
      "warning",
    );
    const size = r * (reduced ? 1 : 1 + 0.125 * ease((f - 0.64) * 4));
    c.globalAlpha = 1;
    c.translate(x, y);
    c.scale(size, size);
    const accent =
      e.chain === 1
        ? orange
        : e.chain === 2
          ? aqua
          : e.chain === 4
            ? jade
            : color;
    if (urgent || e.chain) {
      c.globalAlpha = urgent ? 0.73 : 0.48;
      glow(0, 0, 2.05, urgent ? red : accent, true);
      c.globalAlpha = 1;
    }
    if (e.chain || e.leader) {
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        c.fillStyle = accent;
        line(fin, "#22131be3", 0.14);
        c.fill(fin);
        line(fin, "#fff0a4", 0.047);
        star(1.39, -0.093, 0.165, "#fff6ce", -0.6);
        c.restore();
      }
    }
    const reach = 72 / 46;
    c.drawImage(
      emblems[feint ? 2 : urgent ? 1 : 0],
      -reach,
      -reach,
      reach * 2,
      reach * 2,
    );
    const arc = (1 - f) * tau;
    ring(0, 0, 0.97, urgent ? "#fff4bb" : "#ffcc5e", 0.179, -PI / 2, arc);
    const sx = 0.97 * sin(arc),
      sy = -0.97 * cos(arc);
    star(sx, sy, 0.265, "white", arc);
    c.restore();
  }
  function projectile(
    e: Enemy,
    p: Pose,
    t: number,
    fraction: number,
    cinders: Sprite[],
  ) {
    // The windup clock already includes this tick's movement. Interpolate
    // toward the next position so the leading edge arrives on the hit tick.
    const rain = e.move === move.rain,
      wave = e.move === move.wave,
      barrage = e.move === move.barrage;
    const frames = flightTicks[e.move] ?? 22;
    const a = clamp((e.tell - fraction) / frames);
    const color = spellColor(e);
    c.save();
    if (rain) {
      for (let i = -1; i <= 1; i++) {
        const x = i * (0.1 + 0.31 * a);
        const y = mix(-0.49, -2.11 - i * i * 0.09, 1 - (1 - a) ** 2);
        const size = i ? 0.32 : 0.5;
        glow(x, y, size * 0.88, aqua);
        draw(cinders[5], x, y + 0.043, size);
        star(x, y, size * 0.22, "#fff8da", PI / 2);
      }
      c.restore();
      return;
    }
    if (wave) {
      const x = fireWaveEdge(p.x, a);
      const rise = ease((1 - a) * 4);
      const size = 0.41 + 0.47 * rise + 0.044 * sin(t * 22);
      // Keep the leading edge on the hit clock. Thin the trailing plume
      // where the wave overlaps either fighter at launch and contact.
      const clear = ease(min(a, 1 - a) / 0.31);
      glow(x + 0.31, -0.21, 0.43, orange);
      c.globalAlpha *= 0.63 + 0.29 * clear;
      draw(cinders[1], x, 0, size, 0);
      c.globalAlpha *= 0.48 + 0.28 * clear;
      draw(cinders[4], x + 0.49, 0.05, size * 1.04);
      c.restore();
      return;
    }
    const x = mix(0.09, max(0.85, p.x - p.size * 0.5), a ** 0.82);
    const height = barrage ? 0.19 + 0.11 * e.slot : 0.24;
    const y = mix(-0.5, p.y - p.size * 0.55, a) - height * sin(PI * a);
    c.translate(x, y);
    if (barrage) c.scale(0.71, 0.71);
    // The forward cusp is the hit point. Keep the trailing ink behind it.
    const flick = reduced ? 0 : 0.062 * sin(13 * t);
    brush(0.34, flick, 0.08, 0.42, 0.143, color);
    brush(0.44, -flick - 0.073, -0.19, 0.29, 0.048, color);
    glow(0, 0, 0.29, color);
    crescent(0, 0, PI, 0.192, 0.073, "#26132e");
    crescent(0, 0, PI, 0.174, 0.042, "#fff8dc");
    brush(0.015, 0.011, -0.49, 0.13, 0.115, color);
    c.restore();
  }
  return {
    draw,
    brush,
    filament,
    returnLight,
    footDust,
    crescent,
    line: sceneLine,
    ring,
    ellipse,
    glow,
    star,
    defeat,
    burst,
    calloutAnchor,
    telegraph,
    ground,
    projectile,
  };
}
