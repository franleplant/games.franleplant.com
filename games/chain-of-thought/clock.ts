import type { Fight, Point } from "./combat.ts";

// Two simulation ticks per 60 Hz display frame. Keep the fractional debt
// across refreshes, including slow motion. Never write blended positions back
// into collision or input state. New actors and impacts snap to current state.
export const interval = 1 / 120;
export class FightClock {
  debt = 0;
  private previous = new Float64Array(65 * 3);
  private count = 0;
  advance(f: Fight, dt: number, dir: Point) {
    this.debt += dt;
    while (this.debt >= interval - 1e-10) {
      this.debt = Math.max(0, this.debt - interval);
      if (this.debt < interval - 1e-10) {
        this.save(0, 0, f.hero);
        this.count = f.units.length;
        for (let i = 0; i < this.count; i++) this.save(i + 1, f.units[i].id, f.units[i]);
      }
      f.tick(interval, dir);
      if (f.result !== "fight") {
        this.count = 0;
        this.debt = 0;
        break;
      }
    }
  }
  private save(index: number, id: number, p: Point) {
    const k = 3 * index;
    this.previous[k] = id;
    this.previous[k + 1] = p.x;
    this.previous[k + 2] = p.z;
  }
  interpolate(target: Point, id: number) {
    if (!this.count) return;
    const t = 1 - this.debt / interval;
    for (let i = id ? 3 : 0; i <= this.count * 3; i += 3) {
      if (this.previous[i] !== id) continue;
      const x = this.previous[i + 1] - target.x,
        z = this.previous[i + 2] - target.z;
      if (x * x + z * z < 0.85) {
        target.x += t * x;
        target.z += t * z;
      }
      return;
    }
  }
}
