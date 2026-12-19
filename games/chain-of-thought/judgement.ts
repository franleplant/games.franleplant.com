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
  clean: boolean;
  progress = 0;
  private travel = 0;
  private missed = false;
  private tempo: number;
  constructor(f: Fight, boss: Unit, red: boolean, clean = false) {
    this.from = pos(boss);
    this.to = pos(f.hero);
    this.red = red;
    this.clean = clean;
    this.direction = red ? -1 : 1;
    // After the sweep the inner hands can thrust straight away against a
    // close opponent. Lock the tempo now, just like the lane on the floor.
    this.tempo =
      !red && f.secondPhase && !f.run.assist && dist(this.from, this.to) < contactRange + 1
        ? 1.24
        : 1;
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
    const time = ((0.8 - this.progress) * 0.96) / this.tempo;
    return !this.red && time > 0 && time <= f.parryWindow && this.covers(f);
  }
  tick(f: Fight, u: Unit, dt: number) {
    const event = travel(
      this.red ? Path.Sweep : Path.Thrust,
      dt * this.tempo,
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
      this.missed = !this.covers(f) || (this.red && f.dash?.id === 0);
      if (!this.missed) f.hurt(true);
      f.hitstop = this.red ? 0.062 : 0.043;
    }
    if (!(event & 1)) return;
    f.judgement = this.red ? new Judgement(f, u, false, this.missed) : undefined;
    u.delay = 0.39;
    // A close sidestep can punish the overextended six-blade thrust.
    // Check the miss at contact, not after the player has walked away.
    if (!this.red && this.missed && dist(f.hero, u) < Math.hypot(contactRange, 4.5)) {
      f.breakBlades(u, this.clean, 1.06);
      f.say("Overextended  ·  Strike now");
    }
  }
}
