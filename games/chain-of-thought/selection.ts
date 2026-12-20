import type { Point } from "./combat.ts";

// An attack can still be held or repeated when the game hands focus to
// a menu. Accept a fresh Enter or pointer choice, never a combat Space.
export function menuKey(code: string, repeat: boolean) {
  if (code === "Space" || (repeat && (code === "Enter" || code === "NumpadEnter"))) return 0;
  if (code === "ArrowLeft" || code === "ArrowUp") return -1;
  if (code === "ArrowRight" || code === "ArrowDown") return 1;
}

export class PointerGuard {
  private last = -Infinity;
  attack(now: number) {
    this.last = now;
  }
  accept(now: number) {
    if (now - this.last >= 280) return true;
    // A rapid series of taps on Cut may now land on a choice card.
    this.last = now;
    return false;
  }
}
// Movement is a held state, independent of the cut or dash that might
// consume a press. One thumb can keep walking while the other lifts.
export class Movement {
  private keys = new Set<string>();
  private thumb?: { id: number; aim: Point; speed: number; tap?: { aim: Point; at: number } };
  private lastTap?: { aim: Point; at: number };
  down(code: string) {
    if (!/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(code)) return false;
    this.keys.add(code);
    return true;
  }
  up(code: string) {
    this.keys.delete(code);
  }
  steer(id: number, x: number, z: number, radius = 38, pressedAt?: number) {
    if (this.thumb && this.thumb.id !== id) return;
    const length = Math.hypot(x, z);
    const speed = Math.min(1, Math.max(0, (length - 7) / (radius * 0.7 - 7)));
    const aim = speed ? { x: x / length, z: z / length } : { x: 0, z: 0 };
    const tap = this.thumb?.tap;
    this.thumb = { id, aim, speed };
    if (length >= radius * 0.54) {
      if (pressedAt !== undefined) this.thumb.tap = { aim, at: pressedAt };
      else if (tap && tap.aim.x * aim.x + tap.aim.z * aim.z >= 0.9) this.thumb.tap = tap;
    }
    return aim;
  }
  // Two short taps on the same edge. Dragging out from the centre,
  // reversing direction and regripping after a walk never arm a dash.
  takeDash() {
    const first = this.lastTap;
    this.lastTap = undefined;
    if (!this.thumb?.tap || !first) return false;
    const next = this.thumb.tap;
    if (next.at - first.at > 275) return false;
    if (first.aim.x * next.aim.x + first.aim.z * next.aim.z < 0.86) return false;
    this.thumb.tap = undefined;
    return true;
  }
  release(id: number, liftedAt?: number) {
    if (id !== this.thumb?.id) return false;
    const tap = this.thumb.tap;
    this.lastTap = tap && liftedAt !== undefined && liftedAt - tap.at <= 165 ? tap : undefined;
    this.thumb = undefined;
    return true;
  }
  clear() {
    this.keys.clear();
    this.thumb = undefined;
    this.lastTap = undefined;
  }
  get walk() {
    if (!this.thumb) return this.direction;
    const { aim, speed } = this.thumb;
    return { x: aim.x * speed, z: aim.z * speed };
  }
  get direction() {
    if (this.thumb) return { ...this.thumb.aim };
    const key = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
    return {
      x: key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
      z: key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp"),
    };
  }
}

export const actions = {
  cut: "Cut",
  parry: "Parry",
  evade: "Dash",
  burst: "Burst",
};
export type Action = keyof typeof actions;
const defaults = { cut: "Space", parry: "F", evade: "Shift", burst: "E" };
const byLabel = new Map(Object.entries(defaults).map(([id, key]) => [key, id as Action]));
// Reserve movement and menu shortcuts. A binding can never strand a
// player without a way to pause, return to the title or undo the change.
export const available = ["Space", "Shift", ..."QERTYUIOFGHJKLZXCBN1234567890"];
export class Controls {
  keys = { ...defaults };
  constructor(saved?: unknown) {
    if (!saved || typeof saved !== "object") return;
    const map = saved as typeof defaults;
    const ids = Object.keys(defaults) as Action[];
    if (new Set(ids.map((id) => map[id])).size !== ids.length) return;
    if (ids.every((id) => available.includes(map[id])))
      for (const id of ids) this.keys[id] = map[id];
  }
  bind(id: Action, key: string) {
    if (!available.includes(key)) return;
    const other = this.action(key);
    if (other) this.keys[other] = this.keys[id];
    this.keys[id] = key;
  }
  action(code: string) {
    const key = code.replace(/^(Key|Digit)/, "").replace(/^Shift(Left|Right)$/, "Shift");
    for (const id of byLabel.values()) if (this.keys[id] === key) return id;
  }
  instructions(text: string, style = false) {
    return text.replace(/\b(Space|Shift|E|F)\b/g, (key) => {
      const id = byLabel.get(key)!;
      const value = this.keys[id];
      return style ? '<b data-key="' + id + '">' + value + "</b>" : value;
    });
  }
}
