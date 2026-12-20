import type { Fight, Unit } from "./combat.ts";
import { firstTrial } from "./merit.ts";

export const chimeBonus = 650;

// A linked guard is shared by living members of the formation. Its threads
// are also the preview used by touch, mouse and keyboard targeting.
export class Formation {
  members: Unit[] = [];
  private bellBearer?: Unit;
  get bell() {
    return this.bellBearer && this.bellBearer.hp > 0 ? this.bellBearer : undefined;
  }
  private learns = false;
  private first = false;
  private pair?: { target: Unit; wounds: number };
  chimed = false;
  get tuned() {
    return !!this.pair;
  }

  begin(f: Fight) {
    this.members = [];
    this.bellBearer = undefined;
    this.pair = undefined;
    if (f.run.assist || f.run.endless || f.run.duel || f.memory) return;
    const stage = f.run.stage;
    this.first = firstTrial(f) && f.wave === 2;
    this.learns = stage === 2 || stage === 3 || stage === 7;
    if (this.first) {
      this.bind(f.units);
      // A quiet beat to read the prompt, even after an immediate victory.
      for (const u of this.members) u.delay += 1.45;
    } else if (stage === 1 || stage === 5) {
      this.bind(f.units.filter((u) => u.kind === "eye"));
    } else if (stage === 7) {
      this.bind(f.units.filter((u) => u.kind === "guard" || u.kind === "mirror"));
      // Wave one introduces the X. Subsequent linked squads carry a bell
      // on alternating flanks. A route may still break guard normally.
      if (f.wave > 1 && this.members.length) {
        const turn = f.wave % 2 ? -1 : 1;
        this.bellBearer = this.members.reduce((a, b) => ((a.x - b.x) * turn > 0 ? a : b));
      }
    }
  }
  // First Breath spawns its knots clockwise. Keep diagonal partners
  // stable when enemies begin moving or the screen rotates.
  chime(f: Fight) {
    if (
      !this.first ||
      this.chimed ||
      !f.focus ||
      this.members.length !== 4 ||
      f.marks.length < 1 ||
      f.marks.length > 2 ||
      (this.pair && this.pair.wounds !== f.damageTaken) ||
      !this.members.every((u) => u.kind === "blade" && u.hp > 0 && f.units.includes(u))
    )
      return;
    const i = this.members.findIndex((u) => u.id === f.marks[0]);
    if (i < 0) return;
    const from = this.members[i],
      target = this.members[(i + 2) % 4];
    const x = Math.sign(target.x - from.x);
    const z = Math.sign(target.z - from.z);
    return { target, x, z };
  }
  preview(f: Fight, u: Unit, directed: boolean) {
    // Extending to a third mark retires the precision attempt for good,
    // even if that third enemy disappears before the sword reaches it.
    this.pair =
      directed && f.marks.length === 1 && this.chime(f)?.target === u
        ? { target: u, wounds: f.damageTaken }
        : undefined;
  }
  rings(f: Fight) {
    return (
      !!this.bell &&
      f.marks.length >= 2 &&
      f.marks.at(-1) === this.bell.id &&
      (!this.protects(this.bell) || this.linked(f))
    );
  }
  // Check for actual damage on the final contact. A burst, a reversal,
  // or a mark that disappeared in flight can never claim the bell.
  finish(f: Fight, u: Unit) {
    const pair = this.pair;
    this.pair = undefined;
    if (
      pair &&
      pair.target === u &&
      f.strikes === 2 &&
      pair.wounds === f.damageTaken &&
      f.dash?.id === u.id &&
      !f.marks.length &&
      !this.chimed &&
      f.wave === 2 &&
      firstTrial(f)
    ) {
      this.chimed = true;
      f.run.score += chimeBonus;
      f.effect("spark", u);
      f.say("Diagonal chime  +" + chimeBonus);
      return;
    }
    if (u !== this.bellBearer || f.strikes < 2) return;
    this.bellBearer = undefined;
    f.rifts = [];
    f.riftTimer = Math.max(f.riftTimer, 4.7);
    f.run.score += 900;
    f.effect("shatter", u, 1.5);
    f.say("Bell silenced  +900");
  }
  private bind(units: Unit[]) {
    this.members = units.length >= 2 ? units.slice() : [];
  }
  release(u: Unit) {
    if (this.members.includes(u)) this.bind(this.members.filter((other) => other !== u));
  }
  // Imitation observes a *completed*, isolated hit. A duelist's private
  // guard and any solo enemy remain vulnerable to their ordinary counters.
  learn(f: Fight) {
    if (!this.learns || f.strikes !== 1 || this.members.length || f.crosscut) return;
    this.bind(f.units.filter((u) => u.kind !== "duelist" && !u.stun && u.hp > 0));
  }
  linked(f: Fight) {
    return this.members.filter((u) => f.marks.includes(u.id)).length >= 2;
  }
  protects(u: Unit) {
    return !u.stun && this.members.includes(u);
  }
  deflect(f: Fight) {
    // Turn a bolt back through the nearest knot. Strike the exposed eye
    // during the brief opening or hold long enough to cut the whole line.
    let nearest: Unit | undefined;
    let distance = Infinity;
    for (const u of this.members) {
      if (u.kind !== "eye" || u.stun) continue;
      const d = Math.hypot(f.hero.x - u.x, f.hero.z - u.z);
      if (d < distance) {
        distance = d;
        nearest = u;
      }
    }
    if (!nearest) return;
    nearest.stun = 1.05 * f.speed;
    nearest.wind = 0;
    nearest.hit = 0.26;
    f.effect("spark", nearest);
  }
  // A full meter breaks the entire guard. A reflected replay shatters
  // the knots too, so baiting a copying formation is a deliberate option.
  shatter(f: Fight) {
    if (!this.members.length) return;
    for (const u of this.members) f.effect("shatter", u, 1.1);
    this.members = [];
    f.say("Guard shattered!");
  }
  // Resolve on contact. A route that loses its second target to a reversal
  // before arrival gets rechecked against the survivors.
  blocks(f: Fight, u: Unit) {
    if (!this.members.includes(u)) return false;
    if (this.members.some((other) => other !== u && f.marks.includes(other.id))) {
      this.members = [];
      f.effect("shatter", u, 1.3);
      f.say("Guard severed!");
      return false;
    }
    if (u.stun) return false;
    f.effect("armor", u, 1.3, f.hero.face);
    return true;
  }
  hint(f: Fight, touch: boolean) {
    if (f.canParry || f.crossTarget || f.canFlank || f.echoes.some((e) => f.canReverse(e)))
      return;
    if (this.bell && f.focus && this.rings(f))
      return touch
        ? "Bell last  ·  Lift to silence the X!"
        : "Bell last  ·  Release to silence the X!";
    if (f.rifts.some((r) => !r.fired)) return;
    if (
      this.bell &&
      !f.dash &&
      !f.marks.includes(this.bell.id) &&
      f.marks.length < f.capacity &&
      f.units.length >= 2
    )
      return f.focus
        ? "Steer to the bell and release"
        : "End a chain on the bell to silence the X";
    if (!this.members.length) return;
    const key = touch ? "Cut" : "Space";
    if (f.focus && this.linked(f)) {
      if (
        f.lanterns &&
        f.marks.length < f.capacity &&
        this.members.some((u) => !f.marks.includes(u.id))
      )
        return "Keep holding for the last gold eye";
      return f.marks.length === Math.min(f.units.length, f.capacity)
        ? touch
          ? "All linked  ·  Lift!"
          : "All linked  ·  Release Space!"
        : f.marks.length + " linked  ·  Release or keep holding";
    }
    if (this.members.some((u) => u.stun)) return "Knot exposed  ·  Tap " + key + " now";
    if (f.focus && f.marks.length === f.capacity) return "Release, then link two blue knots";
    if (f.focus) return "Keep holding  ·  Link two blue knots";
    if (this.first) return "Hold " + key + " to link two or more, then release";
    if (f.run.charge === 8)
      return "Hold " + key + " or " + (touch ? "Burst" : "press E") + " to break guard";
    if (f.lanterns) return "Hold " + key + " to chain the gold eyes";
    if (this.learns && f.run.stage !== 7)
      return "AI reads single cuts  ·  Hold " + key + " to chain";
    return "Paired guard  ·  Hold " + key + " to link two";
  }
}
