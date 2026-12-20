import { core, Path, packet, travel } from "./engine.ts";
import { clamp, dist, pos, type Fight, type Point, type Unit } from "./combat.ts";

export const slamRadius = 2.58;
const landing = 0.89;
type Beat = "cut" | "leap";
type Flight = { from: Point; to: Point; progress: number };

// The duel has its own rhythm. During an exchange each deflection stops one
// blade. Only the last one gives the player an opening for a full combo.
export class Fox {
  round = 0;
  remaining: Beat[] = [];
  leap?: Flight;
  retreat?: Flight & { struck: boolean };
  blocked = 0;
  private avoided = false;
  private learned = false;
  private charged = 0;
  private retreats = 0;
  private returnShadow = false;
  shadow = false;
  // A read is shown with crossed swords before the first tap. The response
  // is a real attack, so you can deliberately draw it and parry it.
  reading = false;
  riposte = false;
  get danger() {
    return this.leap && this.leap.progress < landing ? this.leap : undefined;
  }
  get height() {
    if (this.leap) return 2.26 * Math.sin(Math.PI * Math.min(1, this.leap.progress / landing));
    if (this.retreat) {
      // A cleave sends her stumbling across the roof. Only a deliberate
      // spring away from the player gets the full aerial silhouette.
      const height = this.retreat.struck ? 0.082 : 0.51;
      return height * Math.sin(Math.PI * this.retreat.progress);
    }
    return 0;
  }
  resize(x: number, z: number) {
    for (const flight of [this.leap, this.retreat]) {
      if (!flight) continue;
      for (const p of [flight.from, flight.to]) {
        p.x *= x;
        p.z *= z;
      }
    }
  }
  start(f: Fight, u: Unit) {
    // Teach each tell separately before using both in the same exchange.
    // An opponent who keeps hitting the guard invites an immediate leap.
    this.round++;
    let pattern = core.fox_pattern(this.round, this.blocked, f.secondPhase, f.run.assist);
    this.remaining = [];
    for (; pattern; pattern >>= 2) this.remaining.push((pattern & 3) === 2 ? "leap" : "cut");
    // After two heavy exits the Fox closes by air and catches an early
    // dash with the trailing blade. Spend the read on this exchange.
    if (this.charged >= 2 && !f.run.assist) {
      this.remaining = f.secondPhase ? ["leap", "cut", "cut"] : ["leap", "cut"];
      this.charged = 0;
    }
    // In Broken Oath the Fox can vault between paired slashes. Earlier
    // encounters have already taught the red landing and gold parry cues.
    if (f.run.stage === 8 && !f.run.assist) {
      if (this.round === 3) this.remaining = ["cut", "leap", "cut"];
      else if (f.secondPhase)
        this.remaining =
          this.round % 2 ? ["leap", "cut", "cut", "cut"] : ["cut", "leap", "cut", "leap"];
    }
    this.blocked = 0;
    this.next(f, u, true);
  }
  next(f: Fight, u: Unit, first = false) {
    const beat = this.remaining.shift();
    if (!beat) return false;
    u.face = Math.atan2(f.hero.x - u.x, f.hero.z - u.z);
    u.flurry = this.remaining.length + 1;
    u.aim = pos(f.hero);
    u.stun = u.swing = u.wind = 0;
    u.pursuit = undefined;
    if (beat === "leap") {
      this.leap = { from: pos(u), to: pos(f.hero), progress: 0 };
      f.say("Dash out of red!");
      f.effect("leap", u.aim, slamRadius, u.face);
    } else {
      u.wind = first ? (f.secondPhase ? 0.57 : 0.74) : f.secondPhase ? 0.49 : 0.57;
      if (this.round > 1 && !f.run.assist && !f.run.practice) {
        // The leading cut of a pair tracks a longer reach. Evading it
        // laterally can open a backcut before the second blade comes in.
        if (this.remaining[0] === "cut") {
          u.pursuit = 1;
          u.wind = Math.max(u.wind, f.secondPhase ? 0.76 : 0.91);
        } else if (!first) u.pursuit = 2;
      }
    }
    return true;
  }
  // Initiating into guard draws a fast, committed blade. A blocked hit
  // cannot cancel an attack already in progress or steal a landing.
  provoke(f: Fight, u: Unit) {
    this.blocked++;
    if (f.run.assist || u.wind || u.swing || this.leap || this.retreat || this.shadow) return;
    this.start(f, u);
    if (u.wind) u.wind = 0.48;
  }
  open(f: Fight, u: Unit, flanked = false) {
    u.pursuit = undefined;
    this.remaining = [];
    this.reading = this.learned && !flanked && !f.run.assist;
    this.riposte = false;
    this.learned = false;
    // After a heavy exit she learns to recover faster. A precise second
    // setup cut still fits, but greedily waiting for it risks an overdraw.
    u.stun = f.run.assist ? 2.35 : !f.secondPhase ? 1.6 : this.charged ? 1.08 : 1.32;
    u.delay = 0.18;
    u.flurry = u.swing = 0;
    f.combo = f.comboTime = 0;
  }
  answered(f: Fight, u: Unit, predicted = false) {
    if (this.reading && f.combo === 2 && !f.crosscut) {
      this.reading = false;
      this.riposte = true;
      u.stun = u.hit = 0;
      u.face = Math.atan2(f.hero.x - u.x, f.hero.z - u.z);
      u.aim = pos(f.hero);
      u.flurry = 1;
      u.wind = 0.48;
      f.combo = f.comboTime = 0;
      f.effect("draw", u, 1.32, u.face);
      f.say("Counter!  ·  Parry on gold");
    } else if (f.combo === 3 || f.crosscut) {
      this.learned = !f.crosscut && !f.dash?.sky?.perfect && !f.run.assist;
      this.returnShadow = predicted;
      this.charged = f.crosscut ? this.charged + 1 : 0;
      this.disengage(f, u);
    }
  }
  // Clearing the last line earns a short chase window. A glancing hit or
  // an invincible dash through contact does not count as a clean miss.
  recover(f: Fight, u: Unit) {
    if (u.landed) return this.disengage(f, u);
    this.open(f, u, true);
    if (!f.run.assist) u.stun = 0.94;
    f.say("Miss  ·  Strike now");
  }
  // Recoil in a shallow arc into the next stance. Travel towards open roof
  // when there is no room to retreat straight back.
  disengage(f: Fight, u: Unit) {
    this.reading = this.riposte = false;
    u.stun = u.wind = u.flurry = u.swing = 0;
    const h = f.hero;
    const a = Math.atan2(u.x - h.x, u.z - h.z);
    const side = this.round % 2 ? 1 : -1;
    const b = f.bounds;
    const turns = this.learned
      ? [1.32, -1.32, 2.42, -2.42, 0.41, -0.41, Math.PI]
      : [0.41, -0.41, 1.32, -1.32, 2.42, -2.42, Math.PI];
    const choices = turns.map((turn) => {
      const yaw = a + side * turn;
      return {
        x: clamp(h.x + Math.sin(yaw) * 4.56, -b.x * 0.88, b.x * 0.88),
        z: clamp(h.z + Math.cos(yaw) * 3.87, -b.z * 0.84, b.z * 0.84),
      };
    });
    const to =
      choices.find((p) => dist(h, p) > 3.45 && dist(u, p) > 1.9) ??
      choices.sort((a, b) => dist(b, h) - dist(a, h))[0];
    this.retreat = { from: pos(u), to, progress: 0, struck: f.combo === 3 && u.hit > 0 };
    u.delay = f.secondPhase ? 0.09 : 0.22;
  }
  reveal(f: Fight, u: Unit) {
    this.shadow = false;
    this.open(f, u, true);
    f.say("Shadow cut  ·  Strike now");
    f.effect("shatter", u, 1.25, u.face);
    f.hit(u, 2, true);
  }
  // Advance the actual body along the same route and clock used by the
  // landing indicator. Only a missed red strike exposes the swordsman.
  move(f: Fight, u: Unit, dt: number) {
    if (this.shadow) {
      if (f.echoes.some((e) => e.shadow && !e.fired)) return true;
      this.shadow = false;
      this.start(f, u);
      return true;
    }
    const motion = this.leap ?? this.retreat;
    if (!motion) return false;
    const event = travel(
      this.leap ? Path.Leap : Path.Retreat,
      dt,
      u,
      motion.from,
      motion.to,
      f.hero,
      motion.progress,
    );
    motion.progress = packet[6];
    if (event & 2) {
      f.effect("slam", motion.to, slamRadius, u.face);
      this.avoided = dist(f.hero, motion.to) >= slamRadius || f.dash?.id === 0 || f.hero.inv > 0;
      if (!this.avoided) {
        f.hurt(true);
      }
      f.hitstop = Math.max(f.hitstop, 0.056);
    }
    if (!(event & 1)) return true;
    if (this.retreat && ((f.run.stage === 8 && ++this.retreats % 2) || this.returnShadow)) {
      this.returnShadow = false;
      this.shadow = true;
      const h = pos(f.hero),
        theta = Math.atan2(h.x - u.x, h.z - u.z);
      const end = f.limit({ x: h.x + 5 * Math.sin(theta), z: h.z + 5 * Math.cos(theta) });
      f.echoes.push({
        path: [pos(u), h, end],
        time: 0,
        delay: f.run.assist ? 1.65 : 1.02,
        sealed: true,
        fired: false,
        shadow: true,
      });
      u.face = theta;
      f.effect("draw", u, 1.35, theta);
      f.say("Fox shadow  ·  Reverse on white");
    }
    this.retreat = undefined;
    if (this.leap) {
      this.leap = undefined;
      if (!this.next(f, u)) {
        if (this.avoided) this.open(f, u);
        else this.disengage(f, u);
      }
    }
    return true;
  }
}
