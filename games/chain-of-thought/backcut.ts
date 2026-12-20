import { dist, type Fight, type Point, type Unit } from "./combat.ts";

export const backcutBonus = 450;
// Leave enough time to lift a thumb from the stick, see the cue and
// press Cut. Includes a display frame and time for touch dispatch.
const choiceTime = 0.4;

// A step across the painted line, followed by a cut around the exposed
// shoulder. Measure displacement on the roof, not which button was down.
// A lunge to another target can still flank but never earns the heavy cut.
export class Backcut {
  landed = 0;
  private rival?: Unit;
  private origin = 0;
  private heading = 0;
  private tracking = false;
  private walked = 0;
  private sample?: number;
  private offer?: { rival: Unit; blade: number; side: number; until: number; switched: boolean };

  reset() {
    if (this.offer) this.offer.until = 0;
    this.rival = undefined;
    this.tracking = false;
    this.walked = 0;
    this.sample = undefined;
  }

  offset(u: Unit, p: Point) {
    return (p.x - u.x) * Math.cos(u.face) - (p.z - u.z) * Math.sin(u.face);
  }

  start(f: Fight, dir: Point) {
    const u = f.rival;
    if (!u?.pursuit || !u.wind || f.hero.hurt || f.dash?.id || (f.dash && !f.dash.directed)) {
      this.reset();
      return;
    }
    if (this.rival !== u || u.face !== this.heading) {
      this.reset();
      this.rival = u;
      this.heading = u.face;
      this.origin = this.offset(u, f.hero);
      this.tracking = Math.abs(this.origin) <= f.bladeRadius(u);
    }
    this.sample = undefined;
    if (f.focus || (!dir.x && !dir.z && !f.dash)) return;
    // A turn back through the lane can set up the other shoulder.
    const at = this.offset(u, f.hero);
    if (Math.abs(at) < 0.12 || (!this.tracking && Math.abs(at) <= f.bladeRadius(u))) {
      this.walked = 0;
      this.origin = at;
      this.tracking = true;
    }
    this.sample = at;
  }

  finish(f: Fight, world: number) {
    if (this.sample !== undefined && this.rival)
      this.walked += this.offset(this.rival, f.hero) - this.sample;
    const u = f.rival;
    if (!u?.pursuit || !u.wind) {
      this.offer = undefined;
      return;
    }
    if (this.offer?.rival !== u || this.offer.blade !== u.pursuit) this.offer = undefined;
    const side = this.side(f);
    if (!side) {
      if (this.offer) this.offer.until = 0;
      return;
    }
    if (this.offer?.side !== side && !f.buffered && !f.focus && !f.danger)
      this.offer = {
        rival: u, blade: u.pursuit, side, until: f.time + choiceTime, switched: !!this.offer,
      };
    const offer = this.offer;
    if (!offer || offer.side !== side) return;
    // Stretch only the remaining draw on a late sidestep. opponents()
    // consumes one world tick next. Never rewind the pose, restart the
    // clock on re-entry or give protection against unrelated attacks.
    const left = offer.until - f.time;
    if (left > u.wind) u.wind += world * (1 - u.wind / left);
  }

  side(f: Fight) {
    const u = this.rival;
    if (!this.tracking || !u?.pursuit || !u.wind || f.hero.hurt || u !== f.rival || f.dash)
      return 0;
    const offset = this.offset(u, f.hero);
    const side = Math.sign(offset);
    // One opening per shoulder per blade. A genuine second crossing
    // earns the other side. Flickering on a boundary cannot re-light it.
    const offer = this.offer;
    if (offer?.rival === u && offer.blade === u.pursuit &&
        (side === offer.side ? !offer.until : offer.switched)) return 0;
    if (
      side === f.coveredSide ||
      Math.abs(offset) < f.bladeRadius(u) + 0.13 ||
      this.walked * side < 1.1 ||
      (offset - this.origin) * side < 1.1 ||
      dist(f.hero, u) > 6.3
    )
      return 0;
    return side;
  }

  // Continue around the same shoulder. Tighten the arc when the opponent
  // has their back to a wall instead of crossing the arena boundary.
  arc(f: Fight, u: Unit, side: number) {
    const a = Math.atan2(f.hero.x - u.x, f.hero.z - u.z);
    const b = f.bounds;
    const gap = dist(f.hero, u);
    for (const span of [1.18, 0.88, 0.55, 0.32, 0]) {
      const turn = side * span;
      const point = (t: number) => {
        const r = gap + (2.07 - gap) * t;
        return { x: u.x + r * Math.sin(a + turn * t), z: u.z + r * Math.cos(a + turn * t) };
      };
      const fits = [0.3, 0.6, 1].every((t) => {
        const p = point(t);
        return Math.abs(p.x) <= b.x && Math.abs(p.z) <= b.z;
      });
      if (fits || !span) return { turn, exit: f.limit(point(1)) };
    }
    throw new Error("Missing straight cut");
  }
}
