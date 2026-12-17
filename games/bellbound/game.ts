import { gardens, type Island } from "./gardens.ts";

export type Point = { x: number; z: number };
export interface Step extends Island {
  id: number;
  lit: boolean;
  disabled: number;
  sinking: number;
  hidden: number;
  lift: number;
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const ease = (n: number) => n * n * (3 - 2 * n);
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seconds = (t: number) =>
  Math.floor(t / 60) +
  ":" +
  String(Math.floor(t % 60)).padStart(2, "0") +
  "." +
  (Math.floor(t * 10) % 10);
export const cooldown = 1.35;
export function connected(a: Island, b: Island) {
  return a !== b && Math.abs(a.y - b.y) <= 2.21 && distance(a, b) <= a.r + b.r + 4.95;
}
export function wispPosition(step: Step, time: number) {
  const angle = time * 1.95 + step.id * 2.4;
  const radius = step.r * 0.57;
  return { x: step.x + Math.sin(angle) * radius, z: step.z + Math.cos(angle) * radius };
}

export type Cue =
  | "jump"
  | "land"
  | "chime"
  | "bell"
  | "open"
  | "lost"
  | "finish"
  | "wing"
  | "scatter"
  | "crack";
export interface Input extends Point {
  target?: number;
}
interface Flight extends Point {
  to: Step;
  y: number;
  duration: number;
  elapsed: number;
}
export class Run {
  level: number;
  steps: Step[];
  player = { x: 0, z: 0, y: 1 };
  ground: Step;
  checkpoint: Step;
  flight?: Flight;
  facing = 0;
  move = 0;
  time = 0;
  bells = 0;
  wings = 0;
  falls = 0;
  stun = 0;
  shield = 0;
  charge = 0;
  landed = 0;
  won = false;
  queued = false;
  cues: Cue[] = [];
  started = false;
  constructor(level: number) {
    this.level = level;
    this.steps = gardens[level].islands.map((island, id) => ({
      ...island,
      id,
      lit: false,
      disabled: 0,
      sinking: 0,
      hidden: 0,
      lift: island.kind === "bridge" ? 0 : 1,
    }));
    this.ground = this.checkpoint = this.steps[0];
    this.updateIslands(0);
  }
  available(step: Step) {
    return !step.hidden && step.lift >= 1 && (step.kind !== "gate" || this.bells === 3);
  }
  canReach(step: Step) {
    return this.available(step) && connected(this.ground, step);
  }
  // Bias toward the nearest island on a ray. A slight input angle can choose a fork.
  aim(input: Input) {
    if (input.target !== undefined) {
      const step = this.steps[input.target];
      return step && this.canReach(step) ? step : undefined;
    }
    const length = Math.hypot(input.x, input.z);
    if (length < 0.2) return;
    let best: Step | undefined,
      score = 0.635;
    for (const s of this.steps) {
      if (!this.canReach(s)) continue;
      const d = distance(this.ground, s);
      const dot =
        ((s.x - this.ground.x) * input.x + (s.z - this.ground.z) * input.z) / (length * d);
      const value = dot - d * 0.008;
      if (value > score) {
        score = value;
        best = s;
      }
    }
    return best;
  }
  // All moving platforms follow the same clock, including while the player rides them.
  updateIslands(dt: number) {
    for (const s of this.steps) {
      const base = gardens[this.level].islands[s.id];
      const wave = Math.sin(this.time * 1.32 + s.id * 1.6);
      s.x = base.x + s.dx * wave;
      s.z = base.z + s.dz * wave;
      s.disabled = Math.max(0, s.disabled - dt);
      if (s.sinking > 0) {
        s.sinking = Math.max(0, s.sinking - dt);
        if (!s.sinking) s.hidden = 2.5;
      }
      if (s.hidden) s.hidden = Math.max(0, s.hidden - dt);
      if (s.kind === "bridge" && this.bells === 3) s.lift = Math.min(1, s.lift + dt * 1.6);
    }
  }
  chime() {
    if (this.stun || this.won || this.charge > 0) return;
    if (this.flight) {
      this.queued = true;
      return;
    }
    this.started = true;
    this.charge = cooldown;
    this.shield = 0.78;
    const s = this.ground;
    if (s.kind === "bell" && !s.lit) {
      s.lit = true;
      this.bells++;
      this.cues.push(this.bells === 3 ? "open" : "bell");
    } else this.cues.push("chime");
    this.repel();
  }
  repel() {
    for (const s of this.steps) {
      if (!s.wisp || s.disabled || s.hidden) continue;
      if (s === this.ground || distance(wispPosition(s, this.time), this.player) < 4.3) {
        s.disabled = 4.4;
        this.cues.push("scatter");
      }
    }
  }
  recover() {
    this.falls++;
    this.stun = 0.65;
    this.flight = undefined;
    this.queued = false;
    this.move = 0;
    this.cues.push("lost");
  }
  private land(s: Step) {
    this.flight = undefined;
    this.ground = s;
    this.landed = 0.16;
    this.shield = Math.max(this.shield, 0.38);
    this.cues.push("land");
    if (s.kind === "crack") {
      if (!s.sinking) {
        s.sinking = 2.25;
        this.cues.push("crack");
      }
    } else if (s.kind !== "lily") this.checkpoint = s;
    if (s.kind === "wing" && !s.lit) {
      s.lit = true;
      this.wings++;
      this.cues.push("wing");
    }
    if (s.kind === "gate" && this.bells === 3) {
      this.won = true;
      this.cues.push("finish");
    }
    if (this.queued) {
      this.queued = false;
      this.chime();
    }
  }
  tick(dt: number, input: Input) {
    if (this.won) return;
    const p = this.player,
      s = this.ground;
    const strength = clamp(Math.hypot(input.x, input.z));
    if (!this.started && (strength > 0.1 || input.target !== undefined)) this.started = true;
    if (this.started) this.time += dt;
    const { x, z } = s;
    this.updateIslands(dt);
    this.charge = Math.max(0, this.charge - dt);
    this.shield = Math.max(0, this.shield - dt);
    this.landed = Math.max(0, this.landed - dt);
    if (this.stun) {
      this.stun = Math.max(0, this.stun - dt);
      p.y -= dt * 8;
      if (!this.stun) {
        this.ground = this.checkpoint;
        const { x, y, z } = this.ground;
        this.player = { x, y, z };
        this.shield = 2;
        this.charge = 0;
      }
      return;
    }
    const flight = this.flight;
    if (flight) {
      flight.elapsed += dt;
      const t = clamp(flight.elapsed / flight.duration);
      const to = flight.to;
      const d = distance(to, flight);
      const offset = Math.max(0, 1 - (to.r * 0.45) / d);
      p.x = flight.x + (to.x - flight.x) * t * offset;
      p.z = flight.z + (to.z - flight.z) * t * offset;
      p.y = flight.y + (to.y - flight.y) * t + Math.sin(Math.PI * t) * 1.95;
      if (t >= 1) {
        if (this.available(to)) this.land(to);
        else this.recover();
      }
      return;
    }
    if (s.hidden) {
      this.recover();
      return;
    }
    p.x += s.x - x;
    p.z += s.z - z;
    if (this.shield > 0 && this.charge > 0.56) this.repel();
    if (s.wisp && !s.disabled && !this.shield && distance(wispPosition(s, this.time), p) < 0.94) {
      this.recover();
      return;
    }
    const target = this.aim(input);
    const speed = input.target !== undefined ? Number(Boolean(target)) : strength;
    this.move = speed;
    if (speed < 0.1) return;
    const dx = target ? target.x - p.x : input.x;
    const dz = target ? target.z - p.z : input.z;
    this.facing = Math.atan2(dx, dz);
    const travel = dt * 6.5 * speed;
    p.x += Math.sin(this.facing) * travel;
    p.z += Math.cos(this.facing) * travel;
    const d = distance(p, s);
    const edge = s.r - 0.35;
    if (d >= edge) {
      p.x = s.x + ((p.x - s.x) * edge) / d;
      p.z = s.z + ((p.z - s.z) * edge) / d;
      if (target && (p.x - s.x) * dx + (p.z - s.z) * dz > 0.01) {
        this.flight = {
          ...p,
          to: target,
          elapsed: 0,
          duration: 0.38 + distance(p, target) * 0.044,
        };
        this.cues.push("jump");
      } else this.move = 0;
    }
  }
}
