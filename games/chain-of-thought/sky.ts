import type { Fight, Unit } from "./combat.ts";

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

// Two opening cuts earn the right to stake one link. The third attack
// lifts the blade from the hip, then the player chooses the rest of the
// line while airborne. The same clock drives the pose, hits, chime and UI.
export class Sky {
  static readonly lift = 0.21;
  static readonly apex = 0.54;
  readonly end: number;
  readonly side: number;
  private readonly bearing: number;
  readonly lifted: boolean;
  readonly towering: boolean;
  time = 0;
  held = false;
  slice = 0;
  sliced = false;
  private raised = false;
  private drop = 0;
  private request = false;
  private blocked = false;
  private escape = false;
  perfect = false;
  constructor(f: Fight, u: Unit) {
    this.end = f.run.assist ? 0.95 : 0.8;
    this.bearing = Math.atan2(f.hero.x - u.x, f.hero.z - u.z);
    // Take the outside shoulder which leaves room for the sweep.
    const room = (turn: number) => {
      const a = this.bearing + turn;
      const x = u.x + Math.sin(a) * 2.13,
        z = u.z + Math.cos(a) * 2.13;
      return Math.min(f.bounds.x - Math.abs(x), f.bounds.z - Math.abs(z));
    };
    this.side = room(0.94) > room(-0.94) ? 1 : -1;
    this.lifted = u.kind === "duelist" && u.sovereign !== "warden";
    this.towering = u.kind === "god";
  }
  get ready() {
    return !this.drop && this.time >= Sky.apex && this.time <= this.end;
  }
  get cue() {
    return this.ready
      ? clamp((this.end - this.time) / (this.end - Sky.apex))
      : clamp(this.time / Sky.apex);
  }
  get diving() {
    return this.drop > 0;
  }
  get dive() {
    return this.drop ? clamp((this.time - this.drop) / 0.225) : 0;
  }
  get falling() {
    return this.blocked || this.escape;
  }
  get lift() {
    return clamp(this.time / Sky.lift);
  }
  get sweep() {
    if (!this.slice) return 0;
    return clamp(1 + (this.time - this.slice) / 0.16);
  }
  get height() {
    // Accelerate off the toes, decelerate up to the crest, rotate the
    // hilt over the head there and send the hips down before the edge.
    const up = clamp(((this.drop || this.time) - 0.14) / 0.46);
    return (2 * up - up * up) * (1 - this.dive * this.dive);
  }
  get enemyHeight() {
    if (!this.lifted) return 0;
    const up = clamp(((this.drop || this.time) - Sky.lift) / 0.34);
    return 0.89 * (2 * up - up * up) * (1 - smooth(this.dive));
  }
  // A tap on the way up cuts across the enemy. A second tap commits
  // early. Keeping the first cut held until the bell also works.
  press() {
    if (this.held || this.dropping || this.falling) return false;
    this.held = true;
    if (!this.slice && this.time < Sky.apex - 0.12)
      this.slice = Math.max(0.39, this.time + 0.115);
    else this.request = true;
    return true;
  }
  release() {
    if (!this.held) return;
    this.held = false;
    if (this.ready || this.request || this.time >= Sky.apex - 0.12) {
      this.request = true;
      this.perfect = this.ready && this.sliced;
    }
  }
  private get dropping() {
    return this.diving || this.request;
  }
  cancel() {
    if (this.held) this.request = false;
    this.held = false;
  }
  interrupt() {
    this.held = false;
    this.blocked = true;
  }
  flee() {
    if (this.falling || (this.dropping && !this.held)) return false;
    this.held = false;
    this.request = false;
    this.escape = true;
    return true;
  }
  private contact(f: Fight, u: Unit, dive: boolean) {
    f.impactHeading = f.hero.face;
    f.lastCut++;
    // Use the same damage, phase gates and score accounting as a
    // grounded hit. Two-handed impact closes the three-beat sequence.
    if (dive) f.combo = 2;
    f.strikes = 0;
    f.hit(u, dive ? (this.perfect ? 3 : 1) + Number(!!f.mod(17)) : 1);
    f.hero.cut = 0.24;
    f.hitstop = dive ? (this.perfect ? 0.125 : 0.084) : 0.052;
    if (u.hp <= 0) {
      f.units = f.units.filter((a) => a.hp > 0 && u.kind !== "god");
    }
  }
  advance(f: Fight, dt: number) {
    const d = f.dash!;
    const target = f.units.find((u) => u.id === d.id);
    this.time += dt;
    d.time = this.time;
    if (!target || !target.stun || f.shielded || f.judgement) this.blocked = true;
    if (!this.diving) {
      if (this.time > this.end) this.blocked = true;
      if (
        this.falling ||
        (this.request && !this.held && this.time >= Math.max(0.36, this.slice + 0.055))
      ) {
        this.drop = this.time;
        this.held = false;
        if (this.escape) {
          f.effect("dodge", f.hero);
          f.hero.inv = Math.max(f.hero.inv, 0.18);
          d.from = { x: f.hero.x, z: f.hero.z };
          const yaw = f.hero.face;
          d.to = f.limit({
            x: f.hero.x - Math.sin(yaw) * 3.15,
            z: f.hero.z - Math.cos(yaw) * 3.15,
          });
        }
      }
    }
    const h = f.hero;
    if (this.escape) {
      h.x = d.from.x + (d.to.x - d.from.x) * smooth(this.dive);
      h.z = d.from.z + (d.to.z - d.from.z) * smooth(this.dive);
    }
    if (target && !this.falling) {
      const shift = 0.74 * smooth((this.time - 0.105) / 0.43) + 0.19 * smooth(this.dive);
      const yaw = this.bearing + this.side * shift;
      const radius = Math.hypot(d.from.x - target.x, d.from.z - target.z);
      const reach = target.kind === "god" ? 2.48 : 1.98;
      const range = radius + (reach - radius) * smooth(this.time / 0.22) - 0.1 * this.height;
      h.x = target.x + Math.sin(yaw) * range;
      h.z = target.z + Math.cos(yaw) * range;
      f.limit(h);
      h.face = Math.atan2(target.x - h.x, target.z - h.z);
      // The defender is pinned only while the committed cut can connect.
      // A premature drop, a broken shield phase or an escape ends the pin.
      target.stun = Math.max(target.stun, 0.12);
      if (!this.raised && this.time >= Sky.lift) {
        this.raised = true;
        this.contact(f, target, false);
      } else if (this.slice && !this.sliced && this.time >= this.slice) {
        this.sliced = true;
        this.contact(f, target, false);
      }
    }
    if (this.dive < 1) return;
    if (target && !this.falling) {
      this.contact(f, target, true);
      if (this.perfect) {
        f.meteors++;
        f.run.score += 500;
        f.effect("shatter", target, 1.44, h.face);
      }
      f.say(this.perfect ? "Meteor  +750" : "Plunge  +250");
      f.trail.push({ x: target.x, z: target.z });
    } else {
      f.combo = f.comboTime = 0;
      f.say(this.escape ? "Air step" : "Missed the dive!");
    }
    if (target && target.hp > 0 && !f.fox?.retreat) {
      target.stun = 0;
      target.delay = this.falling ? 0.08 : 0.33;
    }
    f.finish();
    if (this.falling) f.lock = this.escape ? 0.11 : 0.36;
  }
}
