import type { Fight, Unit } from "./combat.ts";

const linkedPoints = (strike: number) => (strike >= 2 ? 100 * strike : 0);
export const sweepBonus = linkedPoints(2) + linkedPoints(3) + linkedPoints(4);
export function firstTrial(f: Fight) {
  const j = f.run;
  return !j.stage && !j.duel && !j.assist && !j.endless && !j.memory && !j.practice;
}

// A defence earns a counter opportunity. Only contact with an objective
// converts it into score. Extra blocks still protect the ronin and fill Burst.
export class Merit {
  private bank = 0;
  private expires = 0;
  private wounds = 0;
  private waveHits = 0;
  private deadline = 0;
  private pace = 0;
  private elapsed = 0;
  private countered = new WeakMap<Unit, number>();
  waveBonus = 0;
  swept = false;
  earned = false;

  begin(f: Fight) {
    this.waveHits = f.damageTaken;
    this.bank = this.elapsed = 0;
    const boss = f.storm?.head ?? f.boss ?? f.rival;
    const major = boss && boss.max >= 20;
    this.pace = major ? 3600 : 700;
    this.deadline = major
      ? 6 + boss.max * 0.6
      : 3 + (f.units.length + f.arrivals.length) * 0.7 + (boss ? 3 : 0);
  }
  tick(dt: number) {
    this.elapsed += dt;
  }
  defend(f: Fight, value = 350) {
    this.bank = Math.max(value, this.live(f));
    this.expires = f.time + 2.2;
    this.wounds = f.damageTaken;
  }
  private live(f: Fight) {
    return this.expires >= f.time && this.wounds === f.damageTaken ? this.bank : 0;
  }
  contact(f: Fight, u: Unit, before: number, burst: boolean, finish: boolean) {
    const damage = before - Math.max(0, u.hp);
    if (u.summoned || damage <= 0) return;
    if (!burst) {
      this.earned = true;
      // Pay for connecting a route and for actual finishing damage.
      // Overkill and the Architect's protected second phase never count.
      f.run.score += linkedPoints(f.strikes);
      // Strike count is per route, unlike the chain meter. Count the
      // fourth real hit only, never a preview or four separate taps.
      if (f.strikes === 4 && f.wave === 2 && firstTrial(f)) this.swept = true;
      if (finish || f.dash?.thrust) f.run.score += damage * 100;
    }
    // One scored opening per four health, even against a slow single-tap
    // strategy. A missed payoff does not consume a future opportunity.
    const section = Math.ceil(before / 4);
    if (this.live(f) && section !== this.countered.get(u)) {
      f.run.score += u.max >= 4 ? this.bank : Math.min(150, this.bank);
      this.countered.set(u, section);
    }
    this.bank = 0;
  }
  clear(f: Fight) {
    // Player time includes focus and hitstop. Pausing never consumes it.
    const swift = Math.round(this.pace * Math.max(0, 2 - this.elapsed / this.deadline));
    const clean = this.waveHits === f.damageTaken;
    const award = swift + (clean ? this.pace : 0);
    if (!award) return;
    f.run.score += award;
    // Present this in the results report. The next wave owns the combat
    // cue from its first frame, even when it starts on the clear tick.
    this.waveBonus += award;
  }
}
