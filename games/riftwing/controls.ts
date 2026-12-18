import { F, clamp } from "./sim.ts";

export const settings = {
  speed: ["Precision", "Balanced", "Quick"],
  mouse: ["Follow", "Stick"],
  pitch: ["Normal", "Inverted"],
  deadzone: ["8%", "16%", "24%"],
  camera: ["Dynamic", "Steady"],
} as const;
export type Options = { -readonly [K in keyof typeof settings]: number };
export function preferences(raw?: Partial<Options> | null): Options {
  const opts = { speed: 1, mouse: 0, pitch: 0, deadzone: 1, camera: 0 };
  for (const id of Object.keys(opts) as (keyof Options)[]) {
    const i = raw?.[id];
    if (i !== undefined && Number.isInteger(i) && i >= 0 && i < settings[id].length) opts[id] = i;
  }
  return opts;
}

// Preserve the angle when leaving the dead zone. At full throw a diagonal
// deflection has the same normalized speed as a horizontal one.
export function analog(x: number, y: number, dead: number) {
  const r = Math.hypot(x, y);
  if (r <= dead) return { x: 0, y: 0 };
  const gain = Math.min(1, (r - dead) / (1 - dead)) / r;
  return { x: x * gain, y: y * gain };
}

export function floatingStick(x: number, y: number, cx: number, cy: number, radius: number) {
  // Follow a thumb pulled beyond the edge, so reversing needs one radius
  // even if the finger has dragged the full width of the display.
  const d = Math.max(radius, Math.hypot(x - cx, y - cy));
  const dx = (x - cx) / d,
    dy = (cy - y) / d;
  return { cx: x - radius * dx, cy: y + radius * dy, ...analog(dx, dy, 0.065) };
}

export function steering(
  f: Int32Array,
  x: number,
  y: number,
  follow: boolean,
  opts: Options,
  fine: boolean,
) {
  const rate = fine ? 0.42 : [0.73, 0.93, 1][opts.speed];
  // Both engines apply a 3:1 velocity filter. Counter-steer on release to
  // settle a quick tap, and brake before reaching the mouse's aim point.
  function axis(value: number, at: number, v: number, extent: number, thrust: number) {
    const demand = follow
      ? clamp(((value * extent - at) * 0.95 - 1.25 * v) / thrust, rate)
      : value === 0
        ? clamp((-3 * v) / thrust, 1)
        : value * rate;
    return Math.round(100 * clamp(demand, 1));
  }
  return {
    dx: axis(x, f[F.x], f[F.vx], 1160, 38),
    dy: axis(opts.pitch ? -y : y, f[F.y], f[F.vy], 600, 28),
  };
}

export class Actions {
  pulse = 0;
  roll = 0;
  queue(action: "roll" | "pulse") {
    this[action] = 8;
  }
  take(action: "roll" | "pulse", wait: number) {
    if (this[action] === 0) return false;
    this[action]--;
    if (wait > 0) return false;
    this[action] = 0;
    return true;
  }
}

export const padKey = {
  confirm: 1,
  back: 2,
  menu: 4,
  rightTrigger: 8,
  leftTrigger: 16,
  right: 32,
  left: 64,
  down: 128,
  up: 256,
};
type Pad = { buttons: readonly { pressed: boolean }[]; axes: readonly number[] };
export function readPad(pad: Pad, dead: number) {
  const held = (n: number) => !!pad.buttons[n]?.pressed;
  const x = +held(15) - +held(14),
    y = +held(12) - +held(13);
  const stick = x || y ? analog(x, y, 0) : analog(pad.axes[0] || 0, -(pad.axes[1] || 0), dead);
  let flags = 0;
  if (held(0)) flags |= padKey.confirm;
  if (held(1)) flags |= padKey.back;
  if (held(9)) flags |= padKey.menu;
  if (held(7)) flags |= padKey.rightTrigger;
  if (held(6)) flags |= padKey.leftTrigger;
  if (stick.x > 0.55) flags |= padKey.right;
  if (stick.x < -0.55) flags |= padKey.left;
  if (stick.y < -0.55) flags |= padKey.down;
  if (stick.y > 0.55) flags |= padKey.up;
  return { ...stick, flags, fine: held(5) };
}
