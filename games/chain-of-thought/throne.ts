import { clamp, dist, pos, type Fight, type Point, type Unit } from "./combat.ts";

export type Sovereign = "moth" | "warden";
type Beat = "swing" | "rush" | "leap" | "quake" | "feint";

const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const ease = (t: number) => t * t * (3 - 2 * t);

// An exchange is an authored phrase. The shared enemy kernel handles footwork,
// reach, parry windows and the sword itself. Only the aerial and bell beats
// move outside its planar attack solver.
export class Throne {
  readonly name: Sovereign;
  move: Beat | "guard" | "stun" = "guard";
  progress = 0;
  private turns = 0;
  private missed = false;
  private rhythm: Beat[] = [];
  private from: Point = { x: 0, z: 0 };
  private to: Point = { x: 0, z: 0 };
  private period = 1;
  private impact = false;
  private perfect = true;
  private flank = false;
  private lastFinish = 0;
  private phaseTurns = 0;
  private returned = 0;
  private reversed = false;
  private toll = 0;
  get peal() {
    return this.toll > 0 && this.toll < 3;
  }

  constructor(name: Sovereign) {
    this.name = name;
  }
  get title() {
    return this.name === "moth" ? "Veil Moth" : "Bell Warden";
  }
  get advice() {
    return this.name === "moth"
      ? "Wait through her sidestep. Dash out of the red dive. Parry each gold flash to break both sickles."
      : "Step off the red trail or dash on the white flash to reverse the bell and break his guard. Parry his blade on gold.";
  }
  get air() {
    if (this.move === "leap") return Math.sin(Math.PI * Math.min(1, this.progress / 0.83));
    if (this.move === "feint") return Math.sin(Math.PI * this.progress) * 0.38;
    return 0;
  }
  get warning() {
    if (this.move === "leap" && !this.impact)
      return {
        from: this.from,
        to: this.to,
        radius: 2.82,
        impact: 0.83,
        progress: this.progress,
      };
  }
  get next() {
    return this.rhythm.length;
  }
  get tell() {
    switch (this.move) {
      case "feint":
        return "Feint";
      case "leap":
        return "Dive";
      case "quake":
        return this.toll ? "Bell " + this.toll + " / 3" : "Bell toll";
      case "stun":
        return "Open";
      default:
        return this.next ? "Flurry" : "";
    }
  }
  resize(x: number, z: number) {
    for (const p of [this.from, this.to]) {
      p.x *= x;
      p.z *= z;
    }
  }
  // Repeated cash-outs do not invalidate a successful strike. They change the
  // rhythm of the NEXT phrase, which can be countered or bypassed by flanking.
  start(f: Fight, u: Unit) {
    const n = this.turns++;
    this.perfect = true;
    this.flank = false;
    this.missed = false;
    this.toll = this.returned = 0;
    if (this.name === "moth") {
      this.rhythm =
        n === 0
          ? ["swing", "rush"]
          : f.secondPhase && !f.run.assist
            ? this.lastFinish >= 2 || n % 2
              ? ["feint", "rush", "leap", "rush"]
              : ["leap", "swing", "rush"]
            : n % 2
              ? ["leap", "swing"]
              : ["feint", "rush"];
    } else if (f.secondPhase) {
      const round = this.phaseTurns++;
      if (round % 3 === 0) {
        // The third bell can break his entire guard. Each earlier reversal
        // cancels one of the two swords he would otherwise answer with.
        this.rhythm = ["quake", "quake", "quake"];
        this.toll = 1;
        f.effect("shatter", u, 2.65, u.face);
      } else if (f.run.assist) this.rhythm = ["swing", "quake", "swing"];
      else
        this.rhythm =
          round % 3 === 1
            ? ["rush", "swing", "rush", "swing"]
            : ["swing", "rush", "quake", "rush"];
    } else {
      this.rhythm = n % 2 || this.lastFinish >= 2 ? ["swing", "rush"] : ["quake", "swing"];
    }
    if (this.lastFinish >= 2) this.lastFinish = 0;
    this.nextBeat(f, u);
  }
  private nextBeat(f: Fight, u: Unit) {
    const beat = this.rhythm.shift();
    if (!beat) return false;
    this.move = beat;
    this.from = pos(u);
    this.to = pos(f.hero);
    this.impact = this.reversed = false;
    this.progress = 0;
    u.face = bearing(u, f.hero);
    u.aim = pos(f.hero);
    u.swing = u.stun = u.wind = u.hit = 0;
    u.flurry = this.next + 1;
    if (beat === "swing" || beat === "rush") {
      this.period = u.wind = beat === "rush" ? 0.5 : this.name === "moth" ? 0.65 : 0.88;
      u.aim = f.limit({ x: u.x + 5.8 * Math.sin(u.face), z: u.z + 5.8 * Math.cos(u.face) });
    }
    if (beat === "leap") {
      this.period = 1.02;
      f.effect("leap", this.to, 2.82, u.face);
      f.say("Veil dive  ·  Dash clear");
    }
    if (beat === "feint") {
      this.period = 0.47;
      const flank = (s: number) =>
        f.limit({
          x: f.hero.x + s * 3.64 * Math.cos(u.face),
          z: f.hero.z - s * 3.64 * Math.sin(u.face),
        });
      const left = flank(-1),
        right = flank(1);
      this.to = dist(left, f.hero) > dist(right, f.hero) ? left : right;
      f.effect("spark", u, 1, u.face);
      f.say("Feint  ·  Watch the sickles");
    }
    if (beat === "quake") {
      // The red thread is a real echo, so either stepping clear or reversing
      // on white is valid. A perfect reversal takes the next blow away.
      this.period = [1.1, 1.27, 0.92, 0.74][this.toll];
      const start = pos(u);
      if (this.toll) {
        // Cast alternately from the two hanging bells, then the blade tip.
        const offset = this.toll === 1 ? -1.05 : this.toll === 2 ? 1.05 : 0;
        start.x += offset * Math.cos(u.face);
        start.z -= offset * Math.sin(u.face);
      }
      const theta = bearing(start, f.hero);
      const end = f.limit({
        x: f.hero.x + Math.sin(theta) * 5,
        z: f.hero.z + Math.cos(theta) * 5,
      });
      f.echoes.push({
        path: [start, pos(f.hero), end],
        time: 0,
        delay: this.period / (f.run.assist ? 0.73 : 1),
        fired: false,
        sealed: true,
        bell: true,
      });
      f.effect("thunder", start, 1.2, u.face);
      f.say(
        this.toll
          ? "Bell " + this.toll + " of 3  ·  Reverse on white"
          : "Bell toll  ·  Reverse on white",
      );
    }
    return true;
  }
  // A counter is an interruption. Clear all latent beats including a queued
  // dive so none can fire while the player is juggling the defender.
  open(f: Fight, u: Unit, flank = false) {
    this.flank = flank;
    this.rhythm = [];
    this.move = "stun";
    this.progress = 0;
    u.stun = f.run.assist ? 2.6 : flank ? 1.24 : this.perfect ? 1.78 : 1.2;
    u.wind = u.swing = u.flurry = 0;
    u.delay = 0.31;
    f.combo = f.comboTime = 0;
    if (this.perfect && (flank || this.turns > 1)) f.rewardCounter();
  }
  deflect(f: Fight, u: Unit) {
    if (this.nextBeat(f, u)) return true;
    this.open(f, u);
    return false;
  }
  miss(f: Fight, u: Unit) {
    if (u.landed) {
      this.perfect = false;
      this.missed = true;
    }
    if (this.nextBeat(f, u)) return;
    if (!this.missed || !u.landed || f.run.assist) this.open(f, u);
    else this.reset(u);
  }
  answered(f: Fight, u: Unit) {
    if (f.combo !== 3 && !f.crosscut) return;
    this.lastFinish = f.crosscut ? this.lastFinish + 1 : 0;
    this.reset(u);
  }
  private reset(u: Unit) {
    this.move = "guard";
    this.progress = 0;
    u.wind = u.flurry = u.swing = u.stun = 0;
    u.delay = this.flank ? 0.43 : 0.28;
  }
  // Resolve on the following simulation tick so the warning array cannot
  // advance a freshly cast bell inside the previous bell's contact pass.
  private tollOver(f: Fight, u: Unit, reversed: boolean) {
    if (!reversed) this.perfect = false;
    if (this.peal) {
      this.toll++;
      this.nextBeat(f, u);
      return;
    }
    if (this.toll === 3) {
      this.toll = 0;
      if (this.returned === 3) {
        f.say("Three bells broken  ·  Strike now");
        f.effect("shatter", u, 2.8, u.face);
        this.open(f, u);
        f.hit(u, 5, true);
        return;
      }
      this.rhythm =
        this.returned === 2 || f.run.assist
          ? ["swing"]
          : this.returned === 1
            ? ["swing", "rush"]
            : ["swing", "rush", "swing"];
      f.say("Returning blade  ·  Parry on gold");
    } else if (reversed) {
      this.open(f, u);
      f.effect("shatter", u, 1.7, u.face);
      f.say("Resonance broken  ·  Strike now");
      f.hit(u, 3, true);
      return;
    }
    this.nextBeat(f, u);
  }
  reverse(f: Fight, u: Unit) {
    this.returned++;
    this.reversed = true;
    if (!this.toll || this.toll === 3) this.tollOver(f, u, true);
    else f.effect("shatter", u, 1.3, u.face);
  }
  tick(f: Fight, u: Unit, dt: number) {
    if (u.stun > 0) {
      u.stun = Math.max(0, u.stun - dt);
      if (!u.stun) this.reset(u);
      return true;
    }
    if (this.move === "stun") this.reset(u);
    if (this.move === "guard") return false;
    if (this.move === "swing" || this.move === "rush") {
      this.progress = clamp(1 - u.wind / this.period, 0, 1);
      return false;
    }
    if (this.move === "quake") {
      const toll = f.echoes.find((e) => e.bell && !e.fired);
      if (toll) {
        this.progress = toll.time / toll.delay;
        return true;
      }
      this.tollOver(f, u, this.reversed);
      return true;
    }
    this.progress = Math.min(1, this.progress + dt / this.period);
    const moving =
      this.move === "leap" ? clamp((this.progress - 0.1) / 0.73, 0, 1) : this.progress;
    const t = ease(moving);
    u.x = this.from.x + (this.to.x - this.from.x) * t;
    u.z = this.from.z + (this.to.z - this.from.z) * t;
    if (this.move === "feint") u.face = bearing(u, f.hero);
    if (this.move === "leap" && !this.impact && this.progress >= 0.83) {
      this.impact = true;
      u.swing = 0.3;
      f.effect("slam", this.to, 2.82, u.face);
      if (dist(f.hero, this.to) < 2.82 && f.dash?.id !== 0 && !f.hero.inv) {
        this.perfect = false;
        this.missed = true;
        f.hurt(true);
      }
      f.hitstop = Math.max(f.hitstop, 0.065);
    }
    if (this.progress >= 1) this.nextBeat(f, u);
    return true;
  }
}
