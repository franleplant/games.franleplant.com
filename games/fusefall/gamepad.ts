import { UP, RIGHT, DOWN, LEFT, BOMB, DASH } from "./types.ts";

export const START = 64;
const X = 128;

// Keep the chosen lane near a diagonal, but allow a quick reversal across it.
export function axis(x: number, y: number, previous: number) {
  const horizontal = x < 0 ? LEFT : RIGHT;
  const vertical = y < 0 ? UP : DOWN;
  if (
    (previous === horizontal || previous === vertical) &&
    Math.abs(Math.abs(x) - Math.abs(y)) <= Math.hypot(x, y) * 0.12
  )
    return previous;
  return Math.abs(x) > Math.abs(y) ? horizontal : vertical;
}

export function standardPad() {
  if (!navigator.getGamepads || document.hidden || !document.hasFocus()) return;
  try {
    return navigator
      .getGamepads()
      .find((pad): pad is Gamepad => !!pad?.connected && pad.mapping === "standard");
  } catch {
    // Embedded arcades may be denied access by Permissions Policy.
    return;
  }
}

export class GamepadInput {
  private index = -1;
  private previous = 0;
  private direction = 0;
  private centered = false;
  private repeat = 0;

  reset() {
    this.index = -1;
    this.direction = 0;
    this.centered = false;
  }

  // Edge-trigger each button independently. A held select cannot become a bomb
  // on entering play, or activate a newly opened dialog.
  sample(pad: Pick<Gamepad, "index" | "axes" | "buttons">, now: number) {
    if (pad.index !== this.index) this.reset();
    const held = (i: number, bit: number) => (pad.buttons[i]?.pressed ? bit : 0);
    const arrows = held(12, UP) | held(13, DOWN) | held(14, LEFT) | held(15, RIGHT);
    const buttons = arrows | held(0, BOMB) | held(1, DASH) | held(2, X) | held(9, START);
    const pressed = this.index === -1 ? 0 : buttons & ~this.previous;
    this.previous = buttons;
    this.index = pad.index;
    const [x = 0, y = 0] = pad.axes;
    const radius = Math.hypot(x, y);
    let direction = 0;
    if (!arrows && radius < 0.32) this.centered = true;
    if (this.centered) {
      if (arrows) {
        // When rolling a thumb across two directions the newest one wins.
        const choice = arrows & pressed || arrows & this.direction || arrows;
        direction = choice & -choice;
      } else if (radius >= (this.direction ? 0.32 : 0.48)) {
        direction = axis(x, y, this.direction);
      }
    }
    const changed = direction !== this.direction;
    const move = direction && (changed || now >= this.repeat) ? direction : 0;
    if (move) this.repeat = now + (changed ? 350 : 125);
    this.direction = direction;
    return { direction, move, pressed: pressed & ~15 };
  }
}

export function gameplayButtons(pressed: number) {
  return (pressed & BOMB) | (pressed & (DASH | X) ? DASH : 0);
}
