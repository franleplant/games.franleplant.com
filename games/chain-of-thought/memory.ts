import type { Bounds, Point, Kind } from "./combat.ts";

export const origin: Point = { x: 0, z: 0 };
export const radius = 1.18;
export const duration = 60;
export function daySeed(now = new Date()) {
  return Number(now.toISOString().slice(0, 10).replaceAll("-", ""));
}

export class Memory {
  integrity: number;
  max: number;
  time = 0;
  next = 0;
  damaged = 0;
  pack = 0;
  flank?: { angle: number; at: number };
  breaches = 0;
  constructor(story: boolean) {
    this.integrity = this.max = story ? 6 : 4;
  }
  get remaining() {
    return Math.max(0, duration - this.time);
  }
  position(bounds: Bounds, a: number) {
    const x = Math.sin(a),
      z = Math.cos(a),
      k = 0.9 / Math.max(Math.abs(x), Math.abs(z));
    return { x: x * k * bounds.x, z: z * k * bounds.z };
  }
  // All four sides approach in comparable time on tall and wide arenas.
  incursion(bounds: Bounds, rotate: number) {
    const n = this.pack++;
    const now = this.time,
      base = rotate * Math.PI * 2;
    const angles = [base];
    if (n > 0) angles.push(base + (n % 3 === 1 ? 0.72 : Math.PI - 0.12));
    if (now >= 19) angles.push(base + Math.PI * 0.5);
    if (now >= 40) {
      // Split the late waves. Players can wait to catch the flanker or make a second cut.
      if (n % 2 === 1) this.flank = { angle: base - Math.PI * 0.5, at: now + 1.14 };
      else angles.push(base - Math.PI * 0.5);
    }
    this.next = now + (now < 15 ? 4.35 : now < 36 ? 3.6 : now < 49 ? 3.15 : 2.68);
    return angles.map((a, i) => {
      const point = this.position(bounds, a);
      const kind: Kind =
        i === 2 && n % 2 === 0 ? "eye" : i === 1 && n % 3 === 0 ? "guard" : "blade";
      return { point, kind, seconds: 4.85 - now * 0.027 + (i % 2 ? 0.7 : 0) };
    });
  }
}
