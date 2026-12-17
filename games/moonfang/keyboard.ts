import type { Point } from "./game.ts";

const directions: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

export class DashKeys {
  private held = new Set<string>();
  aim?: Point;

  accepts(code: string) {
    return code === "Space" || Object.hasOwn(directions, code);
  }

  press(code: string) {
    this.held.add(code);
    let x = 0,
      y = 0;
    for (const key of this.held) {
      if (key === "Space") continue;
      const [dx, dy] = directions[key];
      x += dx;
      y += dy;
    }
    this.aim = { x: Math.sign(x), y: Math.sign(y) };
    return this.aim;
  }

  release(code: string) {
    if (!this.held.delete(code) || !this.aim) return;
    // A diagonal is one gesture, even if the keys come up a few frames apart.
    if (code !== "Space" && this.held.size > 0) return;
    const shot = this.aim;
    this.aim = undefined;
    return shot;
  }

  clear() {
    this.held.clear();
    this.aim = undefined;
  }
}
