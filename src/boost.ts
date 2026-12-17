type Tap = { x: number; y: number; time: number };

export class TouchBoost {
  private previous?: Tap;
  private candidate?: Tap;
  private held = false;
  private remaining = 0;

  down(time: number, x: number, y: number) {
    const tap = this.previous;
    this.previous = undefined;
    this.held = !!tap && time - tap.time <= 320 && Math.hypot(x - tap.x, y - tap.y) <= 44;
    this.candidate = this.held ? undefined : { x, y, time };
    if (this.held) this.burst();
  }

  move(x: number, y: number) {
    const from = this.candidate;
    if (from && Math.hypot(x - from.x, y - from.y) > 14) this.candidate = undefined;
  }

  up(time: number, x: number, y: number) {
    this.move(x, y);
    if (this.candidate && time - this.candidate.time <= 230) this.previous = { x, y, time };
    this.candidate = undefined;
    this.held = false;
  }

  burst() {
    this.previous = undefined;
    this.remaining = 1;
  }

  read(dt: number) {
    const active = this.held || this.remaining > 0;
    this.remaining = Math.max(0, this.remaining - dt);
    return active;
  }

  reset() {
    this.candidate = this.previous = undefined;
    this.held = false;
    this.remaining = 0;
  }
}
