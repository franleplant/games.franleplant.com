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
  retreat?: Flight;
  blocked = 0;
  private avoided = false;
  get danger() {
    return this.leap && this.leap.progress < landing ? this.leap : undefined;
  }
  get height() {
    if (this.leap) return 2.26 * Math.sin(Math.PI * Math.min(1, this.leap.progress / landing));
    if (this.retreat) return 0.51 * Math.sin(Math.PI * this.retreat.progress);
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
    if (beat === "leap") {
      this.leap = { from: pos(u), to: pos(f.hero), progress: 0 };
      f.say("Dash out of red!");
      f.effect("leap", u.aim, slamRadius, u.face);
    } else {
      u.wind = first ? (f.secondPhase ? 0.57 : 0.74) : f.secondPhase ? 0.49 : 0.57;
    }
    return true;
  }
  open(f: Fight, u: Unit) {
    u.stun = f.run.assist ? 2.35 : f.secondPhase ? 1.32 : 1.6;
    u.delay = 0.18;
    u.flurry = u.swing = 0;
    f.combo = f.comboTime = 0;
  }
  // Recoil in a shallow arc into the next stance. Travel towards open roof
  // when there is no room to retreat straight back.
  disengage(f: Fight, u: Unit) {
    u.stun = u.wind = u.flurry = u.swing = 0;
    const h = f.hero;
    const a = Math.atan2(u.x - h.x, u.z - h.z);
    const side = this.round % 2 ? 1 : -1;
    const b = f.bounds;
    const choices = [0.41, -0.41, 1.32, -1.32, 2.42, -2.42, Math.PI].map((turn) => {
      const yaw = a + side * turn;
      return {
        x: clamp(h.x + Math.sin(yaw) * 4.56, -b.x * 0.88, b.x * 0.88),
        z: clamp(h.z + Math.cos(yaw) * 3.87, -b.z * 0.84, b.z * 0.84),
      };
    });
    const to =
      choices.find((p) => dist(h, p) > 3.45 && dist(u, p) > 1.9) ??
      choices.sort((a, b) => dist(b, h) - dist(a, h))[0];
    this.retreat = { from: pos(u), to, progress: 0 };
    u.delay = f.secondPhase ? 0.09 : 0.22;
  }
  // Advance the actual body along the same route and clock used by the
  // landing indicator. Only a missed red strike exposes the swordsman.
  move(f: Fight, u: Unit, dt: number) {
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
