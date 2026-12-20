import { Path, packet, travel } from "./engine.ts";
import { dist, slashTime, type Fight, type Point, type Unit } from "./combat.ts";
import { interval } from "./clock.ts";

export const biteRadius = 2.41;

// Two live conductors feed the crown. The wyrm remembers only completed attacks.
export type Thunder = {
  from: Point;
  to: Point;
  radius: number;
  time: number;
  delay: number;
  fired: boolean;
  bolt: boolean;
};
const point = ({ x, z }: Point) => ({ x, z });
export class Storm {
  head: Unit;
  nodes: Unit[];
  guarded = 0;
  age = 0;
  collapse = 0;
  wait = 0.58;
  attacks = 0;
  rage = false;
  shielded = false;
  surge = 0;
  exposed = 0;
  shots: Thunder[] = [];
  bite?: { from: Point; to: Point; progress: number };
  private bitePending = false;
  private biteMissed = false;
  private readonly run: Fight["run"];
  private lastLead = 0;
  circuits = 0;
  lastNode = 0;
  linkTime = 0;
  constructor(f: Fight) {
    const b = f.bounds;
    this.run = f.run;
    for (const side of [-1, 1]) f.add("node", { x: b.x * side * 0.69, z: b.z * 0.18 });
    this.nodes = f.units.slice();
    f.add("coil", { x: 0, z: -b.z * 0.48 });
    this.head = f.units.at(-1)!;
    this.head.hp = this.head.max = f.run.duel ? 36 : 20;
    f.effect("roar", this.head);
  }
  get beam() {
    return this.shots.find((s) => !s.bolt);
  }
  get charge() {
    const beam = this.beam;
    return beam && !beam.fired ? Math.min(1, beam.time / beam.delay) : 0;
  }
  get groundable() {
    return this.shielded && this.charge > 0;
  }
  get open() {
    return this.nodes.filter((n) => n.id !== this.guarded);
  }
  get directed() {
    return !!this.run.duel && !this.run.assist;
  }
  // The first circuit may start on either side. Later crowns remember
  // the entry point of the last successful circuit and reverse its order.
  get lead() {
    if (!this.directed || this.exposed) return;
    if (this.shielded) {
      if (this.lastLead) return this.nodes.find((n) => n.id !== this.lastLead);
    } else if (this.guarded) return this.open[0];
  }
  get side() {
    const lead = this.lead;
    return lead ? (lead.x < 0 ? "left" : "right") : undefined;
  }
  interceptTime(f: Fight) {
    const beam = this.beam;
    if (!beam || beam.fired) return 0;
    // The intercept lands at contact with orb two, not on key release.
    // Round each leg up to a tick, exactly as for combat movement.
    const first = this.nodes.find((n) => n.id === f.marks[0]) ?? this.lead ?? this.nodes[0];
    const second = this.nodes[first === this.nodes[0] ? 1 : 0];
    const ticks =
      Math.ceil(slashTime(f.hero, first) / interval) +
      Math.ceil(slashTime(first, second) / interval);
    return Math.max(0, beam.delay - beam.time - ticks * interval - f.lock);
  }
  get anticipatingBite() {
    return this.bitePending || !!this.bite;
  }
  canCounter(f: Fight) {
    const beam = this.beam;
    return (
      !!beam &&
      !beam.fired &&
      beam.delay - beam.time <= f.parryWindow * (f.run.assist ? 0.72 : 1) &&
      f.onLine(beam.from, beam.to, beam.radius)
    );
  }
  burst(f: Fight) {
    if (this.charge > 0) this.interrupt(f);
    else if (!this.exposed) f.say("Burst while the beam charges");
  }
  valid(id: number | undefined) {
    const source = id ?? (this.linkTime > 0 ? this.lastNode : 0);
    return this.exposed > 0 || this.open.some((n) => n.id === source);
  }
  get preview() {
    return this.exposed > 0
      ? "Exposed  ·  Hit the head"
      : this.linkTime && this.valid(this.lastNode)
        ? "Linked  ·  Hit the head"
        : this.guarded
          ? "Switch sides  ·  Gold to head"
          : "Cut a gold orb, then the head";
  }
  // In the duel a neutral cut goes to the nearer orb, just like a tap.
  // Steering can still connect the second orb before committing the head.
  // The campaign keeps assisted routing for the first encounter.
  auto(f: Fight, dir: Point) {
    if (f.marks.includes(this.head.id)) return;
    const side = Math.sign(dir.x);
    const nearest = this.nodes[(side || f.hero.x) > 0 ? 1 : 0];
    if (this.shielded) {
      if (!this.groundable && !this.directed) return;
      if (!f.marks.length) {
        // Choose the entry side while the beam winds up. An unsteered
        // hold keeps focus and leaves the gold parry available.
        if (this.directed && (!side || this.bite || this.bitePending)) return;
        f.mark(nearest.id);
      } else if (this.groundable) {
        const next = this.nodes.find((n) => !f.marks.includes(n.id));
        f.mark(next?.id ?? this.head.id);
      }
      return;
    }
    if (!f.marks.length && this.linkTime > 0 && this.valid(this.lastNode)) {
      f.mark(this.head.id);
      return;
    }
    if (!f.marks.length && this.exposed <= 0) {
      f.mark(this.directed || side ? nearest.id : this.open[0].id);
      return;
    }
    if (f.marks.length === 1 && !this.valid(f.marks[0])) {
      if (!this.directed || (side && nearest === this.open[0])) f.mark(this.open[0].id);
      return;
    }
    f.mark(this.head.id);
  }
  interrupt(f: Fight) {
    this.shielded = false;
    this.shots = [];
    this.exposed = 1.55;
    this.wait = this.rage && f.run.duel ? 1.34 : 1.8;
    this.head.hit = 0.35;
    f.say("Stunned  ·  Strike the head");
  }
  strike(f: Fight, u: Unit) {
    if (u.kind === "node") {
      // Ground the beam at physical contact with the second orb. This must
      // be one sweep, not two unrelated taps or a late hit after the bolt.
      if (this.groundable && f.strikes === 1 && f.marks[0] === this.head.id) {
        if (this.lead && this.lastNode !== this.lead.id) {
          f.effect("armor", u);
          f.say("Start on the " + this.side + " orb");
        } else {
          this.lastLead = this.lastNode;
          this.circuits++;
          this.interrupt(f);
          f.effect("shatter", this.head, 1.7);
        }
      }
      this.lastNode = u.id;
      this.linkTime = 1;
      u.hit = 0.26;
      f.effect("spark", u);
      return;
    }
    const source = f.strikes || this.linkTime > 0 ? this.lastNode : 0;
    this.linkTime = 0;
    if (this.shielded) {
      f.effect("armor", u);
      if (this.directed && !this.groundable) f.say("Too late  ·  Catch the next beam");
      return;
    }
    if (!this.valid(source)) {
      f.say(source ? "Guarded  ·  Change sides" : "Link gold to the head");
      f.effect("armor", u);
      return;
    }
    // A hint to hit an exposed head expires as soon as the cut lands.
    f.messageTime = 0;
    const over = f.strikes >= 2;
    // A full overload or timed counter can finish the ten remaining
    // points of the campaign dragon in one opening.
    const heavy = f.run.duel || f.run.assist ? 9 : 10;
    const switched = this.directed && this.guarded && f.strikes === 1 && !this.exposed;
    const amount =
      this.exposed > 0 ? (f.crosscut || over ? heavy : 6) : over || switched ? 5 : 3;
    if (switched) {
      f.effect("shatter", u, 1.23);
      f.say("Switch cut  ·  Heavy hit");
    }
    if (this.biteMissed && this.exposed) f.rewardCounter();
    if (source) this.guarded = source;
    this.exposed = 0;
    const before = u.hp;
    u.hp = Math.max(0, u.hp - amount);
    if (!this.rage && u.hp <= u.max / 2) {
      this.rage = true;
      this.surge = 1;
      u.hp = u.max / 2;
      this.shots = [];
      this.wait = 0.62;
      f.effect("shatter", u, 1.5);
      // The first shield comes with enough charge to try a Burst. A
      // mistimed Burst still leaves a parry on every subsequent cast.
      this.shielded = !f.run.assist;
      // Close the crown before the vault ends. A buffered auto-attack
      // cannot fly to the next orb and dodge the bite on its own.
      this.bitePending = this.shielded && !f.run.duel;
      if (this.shielded) f.run.charge = Math.max(f.run.charge, f.cost);
      else f.say("Storm surge  ·  Leave the circles");
    } else if (this.rage && !f.run.assist && u.hp > 0) {
      // A light answer leaves a second crown. A full overload or charged
      // Crosscut can still end the campaign fight at the first opening.
      this.shielded = true;
      this.bitePending = !!f.run.duel && before > 12 && u.hp <= 12;
      this.wait = this.bitePending ? 0.53 : Math.min(this.wait, f.run.duel ? 0.68 : 0.9);
      if (!f.run.duel) f.say("Crown restored  ·  Parry the beam on gold");
    } else if (over) {
      f.say("Overload  +500");
      f.run.score += 500;
    }
    f.chain += 1 + f.strikes;
    f.chainTime = 2.5;
    f.run.high = Math.max(f.run.high, f.chain);
    f.run.charge = Math.min(8, f.run.charge + f.strikes);
    f.run.score += (before - u.hp) * 125;
    u.hit = 0.34;
    const impact = {
      x: f.hero.x + Math.sin(f.hero.face) * 1.35,
      z: f.hero.z + Math.cos(f.hero.face) * 1.35,
    };
    f.effect(u.hp ? "impact" : "shatter", impact, u.hp ? 1.6 : 2.8, f.hero.face);
    if (!u.hp) {
      f.run.kills++;
      f.run.score += 2500;
      f.units = [];
      f.bolts = [];
      this.shots = [];
      f.effect("roar", u);
    }
  }
  cast(f: Fight) {
    const h = this.head;
    if (this.bitePending) {
      this.bitePending = false;
      this.shots = [];
      this.bite = { from: point(h), to: point(f.hero), progress: 0 };
      f.effect("roar", h);
      return;
    }
    // Extend precisely through the hero's sampled position. The warning and hit test
    // both consume the same endpoints, even after changing screen orientation.
    const a = Math.atan2(f.hero.x - h.x, f.hero.z - h.z);
    const x = Math.sin(a),
      z = Math.cos(a);
    // Keep the far edge on the roof. Points behind the perspective camera
    // would project to the opposite side of the screen.
    const length = Math.min(
      (f.bounds.x + 1 - Math.sign(x) * h.x) / Math.abs(x),
      (f.bounds.z + 1 - Math.sign(z) * h.z) / Math.abs(z),
    );
    const to = { x: h.x + x * length, z: h.z + z * length };
    const delay = this.rage ? (this.directed ? 1.06 : 0.78) : 1.02;
    this.shots.push({
      from: point(h),
      to,
      radius: 0.98,
      time: 0,
      delay,
      fired: false,
      bolt: false,
    });
    if (this.rage) {
      const storm = [point(f.hero), point(this.open[0])];
      if (f.run.duel)
        storm.push(point(this.nodes.find((n) => n.id === this.guarded) ?? this.nodes[1]));
      for (const [i, p] of storm.entries()) {
        this.shots.push({
          from: point(p),
          to: p,
          radius: 1.63,
          time: 0,
          delay: delay + 0.29 + i * 0.21,
          fired: false,
          bolt: true,
        });
      }
    }
    this.attacks++;
    this.wait = this.rage ? 2.04 : 2.42;
    f.effect("charge", h);
  }
  tick(f: Fight, dt: number) {
    this.age += dt;
    if (!this.head.hp) {
      this.collapse += dt;
      return;
    }
    this.surge = Math.max(0, this.surge - dt);
    this.linkTime = Math.max(0, this.linkTime - dt);
    this.exposed = Math.max(0, this.exposed - dt);
    if (!this.exposed) this.biteMissed = false;
    for (const u of f.units) {
      u.hit = Math.max(0, u.hit - dt);
      u.age += dt;
    }
    if (!this.bite && (this.wait -= dt) <= 0) this.cast(f);
    if (this.bite) {
      const bite = this.bite;
      const { from, to } = bite;
      const event = travel(Path.Bite, dt, this.head, from, to, f.hero, bite.progress);
      bite.progress = packet[6];
      const a = packet[10];
      if (event & 2) {
        f.effect("slam", to, 2.3, a);
        if (dist(f.hero, to) < biteRadius && f.dash?.id !== 0) f.hurt(true);
        else {
          this.biteMissed = true;
          this.interrupt(f);
        }
        f.hitstop = 0.067;
      }
      if (event & 1) {
        this.bite = undefined;
        if (this.shielded) this.wait = 0.26;
      }
      return;
    }
    const gaze = this.beam?.to ?? f.hero;
    const angle = Math.atan2(gaze.x - this.head.x, gaze.z - this.head.z);
    this.head.face +=
      Math.atan2(Math.sin(angle - this.head.face), Math.cos(angle - this.head.face)) *
      Math.min(1, dt * 6);
    for (const shot of this.shots) {
      shot.time += dt;
      if (shot.fired || shot.time < shot.delay) continue;
      shot.fired = true;
      if (f.onLine(shot.from, shot.to, shot.radius)) f.hurt(true);
      f.effect("thunder", shot.bolt ? shot.to : shot.from, shot.bolt ? 1 : 2);
    }
    this.shots = this.shots.filter((s) => s.time < s.delay + 0.32);
  }
}
