import { dist, pos, type Fight, type Point, type Unit } from "./combat.ts";

export const riposteBonus = 600;

// One cut after the last parry, then offer the rival a chance to strike
// back. Only a second, deliberate parry buys the short return cut.
export class Feint {
  private invitation?: { rival: Unit; next: number };
  private used = new WeakMap<Unit, boolean>();
  private bait?: Unit;
  private answer?: Unit;
  private remaining = 0;
  private pending = false;
  landed = 0;

  reset() {
    this.cancel();
    this.invitation = this.bait = this.answer = undefined;
  }
  parried(f: Fight, u: Unit, onGold: boolean) {
    const counter = this.bait === u;
    this.reset();
    if (f.run.practice || f.run.assist || f.run.endless) return;
    if (!counter) {
      this.invitation = { rival: u, next: f.lastCut + 1 };
    } else if (onGold && !f.focus && !f.dash && !f.buffered && !f.hasQueuedCut) {
      this.answer = u;
      this.remaining = 0.56;
    }
  }
  private offered(f: Fight) {
    if (!this.invitation) return false;
    const u = this.invitation.rival;
    return !!(
      this.used.get(u) !== f.secondPhase &&
      !f.recovery &&
      !f.buffered &&
      !f.hasQueuedCut &&
      !f.parryTime &&
      f.parryCooldown <= 0.19 &&
      f.run.charge &&
      f.units.length === 1 &&
      !f.arrivals &&
      !f.bolts.length &&
      !f.rifts.length &&
      !f.warning &&
      !f.echoes.some((e) => !e.harmless && !e.fired) &&
      f.crossTarget === u &&
      u.stun > 0.12 * f.speed &&
      u.hp > 1 &&
      dist(u, f.hero) < 3.2
    );
  }
  // Preview the choice on the guard break. Spending the link still
  // requires a real connecting hit and the end of its impact freeze.
  preview(f: Fight) {
    return !!(
      this.invitation &&
      f.lastCut + 1 === this.invitation.next &&
      !f.combo &&
      !f.crosscut &&
      this.invitation.rival.hp > 2 &&
      this.invitation.rival.stun > 0.68 * f.speed &&
      this.offered(f)
    );
  }
  private connected(f: Fight) {
    return !!(
      f.lastCut === this.invitation?.next &&
      f.combo === 1 &&
      f.comboTime > 0.04 &&
      !f.dash &&
      !f.focus &&
      this.offered(f)
    );
  }
  available(f: Fight) {
    return f.hitstop <= 0 && this.connected(f);
  }
  // Preview the command as the first cut travels. A press made while its
  // button says Feint must not turn into a neutral evade during hitstop.
  button(f: Fight) {
    return (
      this.connected(f) ||
      !!(
        f.dash?.id &&
        f.dash.id === this.invitation?.rival.id &&
        f.marks.length === 1 &&
        this.preview(f)
      )
    );
  }
  press(f: Fight) {
    if (!this.button(f)) return false;
    if (!this.start(f)) this.pending = true;
    return true;
  }
  cancel() {
    this.pending = false;
  }
  resolve(f: Fight, dir: Point) {
    if (!this.pending) return;
    if (dir.x || dir.z || !this.button(f)) this.cancel();
    else if (this.available(f)) this.start(f);
  }
  start(f: Fight) {
    if (!this.available(f)) return false;
    this.cancel();
    const u = this.invitation!.rival;
    this.invitation = undefined;
    this.bait = u;
    this.used.set(u, f.secondPhase);
    f.run.charge--;
    f.combo = f.comboTime = f.lock = f.strikes = 0;
    f.clash = undefined;
    const h = f.hero;
    const yaw = Math.atan2(h.x - u.x, h.z - u.z);
    const offset = (p: Point, reach: number) =>
      f.limit({ x: p.x + reach * Math.sin(yaw), z: p.z + reach * Math.cos(yaw) });
    // Yield a step while keeping the sword pointed at the rival. Their
    // reply uses the real attack lane, timing and hurtbox.
    f.trail = [pos(h)];
    f.go(offset(h, 0.9), 0);
    f.dash!.length = 0.175;
    h.face = yaw + Math.PI;
    f.recovery = f.mod(15) ? 0.3 : 0.6;
    f.effect("dodge", h);
    if (f.fox) f.fox.reading = false;
    u.face = yaw;
    u.aim = offset(u, f.reach(u));
    u.flurry = 1;
    u.hit = u.stun = u.swing = 0;
    const wind = u.sovereign === "warden" ? 0.72 : u.sovereign === "moth" ? 0.53 : 0.61;
    u.wind = (wind - (f.secondPhase ? 0.08 : 0)) * f.speed;
    f.throne?.takeBait(u);
    f.effect("guard", u);
    return true;
  }
  get incoming() {
    return !!this.bait;
  }
  ready(f: Fight) {
    return !!this.answer && f.drawTime < 0.18;
  }
  take(f: Fight, u?: Unit) {
    const paid = this.ready(f) && this.answer === u;
    this.answer = undefined;
    return paid;
  }
  tick(real: number) {
    if (this.bait && !this.bait.wind && this.bait.swing <= 0.147) this.bait = undefined;
    if (!this.answer) return;
    this.remaining -= real;
    if (!this.answer.stun || this.remaining <= 0) this.answer = undefined;
  }
}
