import type { Input, Vec } from "./sim.ts";

export function stick(
  dx: number,
  dy: number,
  portrait: boolean,
  deadZone = 0,
): Vec {
  const radius = Math.hypot(dx, dy);
  if (radius <= deadZone) return { x: 0, y: 0 };
  const strength = Math.min(1, (radius - deadZone) / (1 - deadZone)) / radius;
  return portrait
    ? { x: dy * strength, y: -dx * strength }
    : { x: dx * strength, y: dy * strength };
}

export function controls(
  field: HTMLElement,
  active: () => boolean,
  pause: () => void,
) {
  const keys = new Set<string>();
  const pad = document.querySelector<HTMLElement>("#stick")!;
  const knob = pad.firstElementChild as HTMLElement;
  let drag: { id: number; x: number; y: number } | undefined;
  let dx = 0,
    dy = 0,
    dash = false,
    overload = false;
  let buttonA = false,
    buttonB = false;

  function clear() {
    keys.clear();
    pad.hidden = true;
    drag = undefined;
    dash = overload = false;
    dx = dy = 0;
  }
  const actions = ["Space", "ShiftLeft", "ShiftRight", "KeyE", "KeyX"];
  const movement = [
    "KeyA",
    "KeyW",
    "KeyD",
    "KeyS",
    "ArrowLeft",
    "ArrowUp",
    "ArrowRight",
    "ArrowDown",
  ];
  window.addEventListener("keydown", (e) => {
    if (!active() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!e.repeat && (e.code === "Escape" || e.code === "KeyP")) {
      e.preventDefault();
      pause();
      return;
    }
    if (!movement.includes(e.code) && !actions.includes(e.code)) return;
    if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === "KeyE" || e.code === "KeyX") overload = true;
    else if (actions.includes(e.code)) dash = true;
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", clear);
  field.addEventListener("contextmenu", (e) => e.preventDefault());
  field.addEventListener("pointerdown", (e) => {
    if (!active() || (e.target as Element).closest("button")) return;
    e.preventDefault();
    if (drag || e.button === 2) {
      dash = true;
      return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    field.setPointerCapture(e.pointerId);
    pad.hidden = false;
    move(e);
  });
  function move(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    const distance = Math.max(36, Math.hypot(x, y));
    dx = x / distance;
    dy = y / distance;
    drag.x = e.clientX - dx * 36;
    drag.y = e.clientY - dy * 36;
    pad.style.transform = "translate(" + drag.x + "px," + drag.y + "px)";
    knob.style.transform = "translate(" + dx * 36 + "px," + dy * 36 + "px)";
  }
  field.addEventListener("pointermove", move);
  field.addEventListener("lostpointercapture", (e) => {
    if (drag?.id !== e.pointerId) return;
    drag = undefined;
    dx = dy = 0;
    pad.hidden = true;
  });
  for (const id of ["dash", "overload"]) {
    const button = document.getElementById(id)!;
    function fire() {
      if (!active()) return;
      if (id === "dash") dash = true;
      else overload = true;
    }
    button.onpointerdown = (e) => {
      e.preventDefault();
      fire();
    };
    button.onclick = (e) => {
      if (!e.detail) fire();
      button.blur();
    };
  }
  const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  return {
    clear,
    read(portrait: boolean): Input {
      let direction = stick(
        held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft"),
        held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp"),
        portrait,
      );
      if (drag) direction = stick(dx, dy, portrait, 0.08);
      const gamepad = navigator.getGamepads?.()[0];
      if (gamepad?.mapping === "standard") {
        const analog = stick(gamepad.axes[0], gamepad.axes[1], portrait, 0.15);
        if (analog.x || analog.y) direction = analog;
        const a = gamepad.buttons[0].pressed,
          b = gamepad.buttons[1].pressed;
        dash ||= a && !buttonA;
        overload ||= b && !buttonB;
        buttonA = a;
        buttonB = b;
      }
      const input = { ...direction, dash, overload };
      dash = overload = false;
      return input;
    },
  };
}
