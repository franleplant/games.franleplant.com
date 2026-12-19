import { Path, packet, travel } from "./engine.ts";
import { dist, pos, type Fight, type Point, type Unit } from "./combat.ts";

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
    const event = travel(
      this.red ? Path.Sweep : Path.Thrust,
      dt,
      u,
      this.from,
      this.to,
      f.hero,
      this.progress,
      this.travel,
      contactRange,
    );
    this.progress = packet[6];
    this.travel = packet[8];
    const a = u.face;
    f.limit(u);
    if (event & 2) {
      f.effect(
        this.red ? "slam" : "impact",
        this.red || !this.covers(f) ? this.to : f.hero,
        1.76,
        a,
      );
      if (this.covers(f)) f.hurt(true);
      f.hitstop = this.red ? 0.062 : 0.043;
    }
    if (!(event & 1)) return;
    f.judgement = this.red ? new Judgement(f, u, false) : undefined;
    u.delay = 0.39;
  }
}
