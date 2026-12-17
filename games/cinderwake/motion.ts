import { bearing, clamp, dist, pi, turn, weapons, type Vec } from "./world.ts";
import type { Enemy, Run, Shot } from "./engine.ts";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const follow = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);
type Figure = Run["p"] | Enemy;

// The simulation runs at 60 Hz. Only interpolate presentation, never saved coordinates or hitboxes.
export class Frames {
  poses = new WeakMap<Figure, Vec & { roll: number; anim: number }>();
  shots = new WeakMap<Shot, Vec>();
  capture(s: Run) {
    for (const p of [s.p, ...s.enemies]) {
      this.poses.set(p, {
        x: p.x,
        z: p.z,
        anim: p.anim,
        roll: "roll" in p ? p.roll : 0,
      });
    }
    for (const q of s.shots) this.shots.set(q, { x: q.x, z: q.z });
  }
  sample(s: Run, t: number): Run {
    const blend = <P extends Figure>(p: P) => {
      const a = this.poses.get(p);
      if (!a || dist(a, p) > 1) return p;
      const next = { ...p, x: mix(a.x, p.x, t), z: mix(a.z, p.z, t) };
      if (p.anim <= a.anim) next.anim = mix(a.anim, p.anim, t);
      if ("roll" in next && next.roll <= a.roll)
        next.roll = mix(a.roll, next.roll, t);
      return next;
    };
    return {
      ...s,
      p: blend(s.p),
      enemies: s.enemies.map(blend),
      shots: s.shots.map((q) => {
        const a = this.shots.get(q);
        return a ? { ...q, x: mix(a.x, q.x, t), z: mix(a.z, q.z, t) } : q;
      }),
    };
  }
  clear() {
    this.poses = new WeakMap();
    this.shots = new WeakMap();
  }
}

// Start turning and lifting the blade as the next target approaches reach.
// This only changes the pose. Directional input and hit timing stay immediate.
export function anticipation(s: Run) {
  const p = s.p;
  if (p.roll > 0 || p.anim > 0.1 || p.swing > 0.19) return;
  let near: Enemy | undefined;
  let gap = weapons[s.weapon].reach + 1.1;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const d = dist(p, e) - e.r;
    if (d < gap) {
      near = e;
      gap = d;
    }
  }
  if (!near) return;
  const wind =
    clamp((weapons[s.weapon].reach + 1.1 - gap) / 0.92, 0, 1) *
    clamp((0.19 - p.swing) / 0.15, 0, 1);
  return {
    angle: p.angle + turn(p.angle, bearing(p, near)) * wind,
    lift: p.draw ? 0 : wind * (p.chain > 0 && p.combo === 1 ? -1 : 1),
  };
}

// Contact is the simulation event. The rest of the animation is follow-through.
export function strikePose(
  remaining: number,
  duration: number,
  direction: number,
) {
  const t = clamp(1 - remaining / duration, 0, 1);
  const extension = (1 - t * t) ** 3;
  const arc =
    direction *
    extension *
    (0.22 - 1.15 * Math.sin((Math.min(t * 4, 1) * pi) / 2));
  return { extension, arc };
}

export class Motion {
  x: number;
  z: number;
  yaw: number;
  twist = 0;
  travel = 0;
  across = 0;
  forward = 0;
  dash = 0;
  pull = 0;
  recoil = 0;
  slump = 0;
  constructor(p: Vec, angle: number) {
    this.x = p.x;
    this.z = p.z;
    this.yaw = angle;
  }
  advance(p: Figure, angle: number, size: number, dt: number) {
    if (dt <= 0) return;
    const roll = "roll" in p ? p.roll > 0 : p.rush > 0;
    const dx = (p.x - this.x) / size,
      dz = (p.z - this.z) / size;
    this.x = p.x;
    this.z = p.z;
    const distance = Math.hypot(dx, dz);
    const rotation =
      turn(this.yaw, angle) * follow(dt, roll ? 37 : p.anim > 0 ? 28 : 19);
    this.yaw += rotation;
    this.twist +=
      (clamp(rotation / dt / 17, -1, 1) - this.twist) * follow(dt, 16);
    const active = !roll && distance > 0 && distance < dt * 10;
    if (active) this.travel += distance / 2.18;
    const amount = active ? clamp(distance / dt / 4.2, 0, 1) / distance : 0;
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    this.forward +=
      ((dx * s + dz * c) * amount - this.forward) * follow(dt, 22);
    this.across += ((dx * c - dz * s) * amount - this.across) * follow(dt, 22);
    this.dash += (Number(roll) - this.dash) * follow(dt, roll ? 29 : 21);
    const charge =
      "draw" in p
        ? p.draw
        : p.attack
          ? 1 - p.attack.time / p.attack.duration
          : 0;
    if (p.anim > 0 && !charge) this.pull = 0;
    this.pull += (charge - this.pull) * follow(dt, charge ? 19 : 32);
    this.slump +=
      (Number("stun" in p && p.stun > 0) - this.slump) * follow(dt, 16);
    this.recoil += (Number(p.blink > 0) - this.recoil) * follow(dt, 25);
  }
  // Each foot travels backwards at ground speed during contact, then lifts through recovery.
  step(index: number) {
    const t = (this.travel + index * 0.5) % 1;
    const contact = 0.38;
    const lift = clamp((t - contact) / (1 - contact), 0, 1);
    const phase = Math.sin(lift * pi);
    const reach =
      t <= contact
        ? contact * 0.5 - t
        : -contact * 0.5 + contact * lift - Math.sin(2 * pi * lift) / (2 * pi);
    const swing = reach * 2.18;
    const side = index ? 1 : -1;
    return {
      x: side * Math.max(0.134, 0.215 + side * swing * this.across * 0.74),
      y:
        phase * phase * 0.27 * Math.hypot(this.forward, this.across) +
        this.dash * (index ? 0.12 : 0.25),
      z: swing * this.forward + side * (0.065 + this.dash * 0.27),
      pitch: phase * (1 - lift) * this.forward * 0.93,
    };
  }
}
