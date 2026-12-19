import { clamp, dist, pos, type Fight, type Point, type Unit } from "./combat.ts";

export const sweepRadius = 2.65;
export const contactRange = 3.72;

// One timeline drives the shoulders, root motion, warning and hit test.
// A second-phase exchange opens with a sweep then commits to a thrust.
export class Judgement {
  from: Point;
  to: Point;
  direction: number;
  red: boolean;
  progress = 0;
  private travel = 0;
  constructor(f: Fight, boss: Unit, red: boolean) {
    this.from = pos(boss);
    this.to = pos(f.hero);
    this.red = red;
    this.direction = red ? -1 : 1;
    boss.wind = boss.swing = boss.stun = 0;
    f.bolts = [];
    f.rifts = [];
    f.riftTimer = 1.55;
    f.echoes = f.echoes.filter((e) => e.fired || e.counter);
    f.effect(red ? "leap" : "draw", boss, 1.5);
  }
  covers(f: Fight) {
    return this.red ? dist(f.hero, this.to) < sweepRadius : f.onLine(this.from, this.to, 1.32);
  }
  parryable(f: Fight) {
    const time = (0.8 - this.progress) * 0.96;
    return !this.red && time > 0 && time <= f.parryWindow && this.covers(f);
  }
  tick(f: Fight, u: Unit, dt: number) {
    const p = this.progress;
    const t = (this.progress = Math.min(1, p + dt / 0.96));
    const a = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
    const v = clamp((t - 0.65) / 0.15, 0, 1);
    // A player who steps towards a thrust intercepts it. Keep the body
    // behind the crossing all the way through the parry window.
    let length = dist(this.from, this.to);
    if (!this.red && p < 0.8 && this.covers(f)) {
      const advance =
        (f.hero.x - this.from.x) * Math.sin(a) + (f.hero.z - this.from.z) * Math.cos(a);
      length = Math.min(length, Math.max(0, advance));
    }
    if (p < 0.8) this.travel = (length - contactRange) * v * v * (3 - 2 * v);
    const travel = this.travel;
    u.face = a;
    u.x = this.from.x + Math.sin(a) * travel;
    u.z = this.from.z + Math.cos(a) * travel;
    f.limit(u);
    if (p < 0.8 && t >= 0.8) {
      f.effect(
        this.red ? "slam" : "impact",
        this.red || !this.covers(f) ? this.to : f.hero,
        1.76,
        a,
      );
      if (this.covers(f)) f.hurt(true);
      f.hitstop = this.red ? 0.062 : 0.043;
    }
    if (t < 1) return;
    f.judgement = this.red ? new Judgement(f, u, false) : undefined;
    u.delay = 0.39;
  }
}
