import { UP, RIGHT, DOWN, LEFT, BOMB, DASH } from "./types.ts";

const bindings: Record<string, number> = {
  ArrowUp: UP,
  KeyW: UP,
  ArrowRight: RIGHT,
  KeyD: RIGHT,
  ArrowDown: DOWN,
  KeyS: DOWN,
  ArrowLeft: LEFT,
  KeyA: LEFT,
  Space: BOMB,
  KeyE: BOMB,
  ShiftLeft: DASH,
  ShiftRight: DASH,
  KeyQ: DASH,
};
const axis = (x: number, y: number) =>
  Math.abs(x) > Math.abs(y) ? (x < 0 ? LEFT : RIGHT) : y < 0 ? UP : DOWN;
export function controls(playing: () => boolean, action: (id: string) => void) {
  const down = new Map<string, number>();
  const el = (id: string) => document.getElementById(id)!;
  const stick = el("stick");
  let presses = 0,
    heading = 0,
    tap = 0,
    pointer = -1,
    x = 0,
    y = 0,
    dx = 0,
    dy = 0;
  const release = () => {
    heading = 0;
    pointer = -1;
    stick.classList.remove("active");
    stick.style.removeProperty("transform");
    el("nub").style.removeProperty("transform");
  };
  function reset() {
    down.clear();
    presses = tap = 0;
    release();
  }
  addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const key = bindings[e.code];
    if (key && playing()) {
      e.preventDefault();
      if (!e.repeat) {
        if (key >= BOMB) presses |= key;
        else down.set(e.code, (tap = key));
      }
    } else if (!e.repeat) {
      if (e.code === "Escape" || e.code === "KeyP") {
        e.preventDefault();
        action("pause");
      }
      if (e.code === "KeyM") action("mute");
      if (e.code === "KeyF") action("full");
      if (
        e.code === "Enter" &&
        !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
      )
        action("enter");
    }
  });
  addEventListener("keyup", (e) => down.delete(e.code));
  for (const [id, key] of [
    ["bomb", BOMB],
    ["dash", DASH],
  ] as const) {
    const button = el(id);
    button.addEventListener("pointerdown", (e) => {
      if (!playing()) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      button.classList.add("held");
      presses |= key;
    });
    button.addEventListener("lostpointercapture", () => button.classList.remove("held"));
    button.addEventListener("click", (e) => {
      if (e.detail === 0 && playing()) presses |= key;
    });
  }
  const field = el("field");
  function drag(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const a = e.clientX - x,
      b = e.clientY - y,
      r = Math.hypot(a, b);
    const scale = Math.min(1, 34 / (r || 1));
    el("nub").style.transform = "translate(" + a * scale + "px," + b * scale + "px)";
    if (r < 9) heading = 0;
    else if (Math.abs(Math.abs(a) - Math.abs(b)) > r * 0.12 || !heading) tap = heading = axis(a, b);
  }
  field.addEventListener("contextmenu", (e) => e.preventDefault());
  field.addEventListener("pointerdown", (e) => {
    if (!playing()) return;
    e.preventDefault();
    if (e.button === 2) {
      presses |= BOMB;
      return;
    }
    if (pointer !== -1) return;
    field.setPointerCapture((pointer = e.pointerId));
    const rect = stick.getBoundingClientRect();
    dx = rect.left + rect.width / 2;
    dy = rect.top + rect.height / 2;
    const fixed = Math.hypot(e.clientX - dx, e.clientY - dy) < rect.width * 0.65;
    x = fixed ? dx : e.clientX;
    y = fixed ? dy : e.clientY;
    stick.style.transform = "translate(" + (x - dx) + "px," + (y - dy) + "px)";
    stick.classList.add("active");
    drag(e);
  });
  field.addEventListener("pointermove", drag);
  field.addEventListener("lostpointercapture", (e) => {
    if (e.pointerId === pointer) release();
  });
  addEventListener("blur", reset);
  return {
    reset,
    read() {
      const keys = presses | (tap || heading || Array.from(down.values()).at(-1) || 0);
      presses = tap = 0;
      return keys;
    },
  };
}
