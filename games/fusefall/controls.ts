import { UP, RIGHT, DOWN, LEFT, BOMB, DASH } from "./types.ts";
import { axis, GamepadInput, gameplayButtons, standardPad, START } from "./gamepad.ts";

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

// DOM events and controller samples arrive between ticks. Preserve a quick tap
// through release, and keep a follow-up turn separate from the dash heading.
export class InputBuffer {
  private down = new Map<string, number>();
  private tap = 0;
  private presses = 0;
  private dash = 0;

  reset() {
    this.down.clear();
    this.presses = this.tap = this.dash = 0;
  }

  move(source: string, direction: number) {
    if ((this.down.get(source) ?? 0) === direction) return;
    this.down.delete(source);
    if (direction) {
      this.down.set(source, direction);
      this.tap = direction;
    }
  }

  private heading(dashing = false) {
    // Keep held directions live. A released tap sent during the dash would
    // be ignored by the engine and deduplicated on the first unlocked tick.
    return (!dashing && this.tap) || Array.from(this.down.values()).at(-1) || 0;
  }

  press(buttons: number) {
    if (buttons & DASH && !(this.presses & DASH)) {
      this.dash = this.heading();
      this.tap = 0;
    }
    this.presses |= buttons;
  }

  read(dashing = false) {
    const keys = this.presses | (this.dash || this.heading(dashing));
    if (!this.dash && !dashing) this.tap = 0;
    this.presses = this.dash = 0;
    return keys;
  }
}

function enabled(button: HTMLElement) {
  return (
    !button.matches(":disabled,[aria-disabled=true]") &&
    !button.closest("[hidden],[inert]") &&
    button.getClientRects().length > 0 &&
    getComputedStyle(button).visibility === "visible"
  );
}

function removeHighlight(this: HTMLElement) {
  this.classList.remove("pad-focus");
}

// Navigate the rendered rows, including the spirit and difficulty grids.
function navigate(panel: HTMLElement, direction: number, select: boolean) {
  const choices = Array.from(panel.querySelectorAll<HTMLElement>("button, a[href], input")).filter(
    enabled,
  );
  const current = choices.find((b) => b === document.activeElement);
  let target = current ?? choices.find((b) => b.matches(".primary"));
  if (select) {
    target?.click();
    target = document.activeElement as HTMLElement;
  } else if (current) {
    const horizontal = direction === LEFT || direction === RIGHT;
    const sign = direction === LEFT || direction === UP ? -1 : 1;
    const from = current.getBoundingClientRect();
    let best = Infinity;
    for (const option of choices) {
      const rect = option.getBoundingClientRect();
      const dx = rect.x + rect.width / 2 - (from.x + from.width / 2);
      const dy = rect.y + rect.height / 2 - (from.y + from.height / 2);
      const distance = (horizontal ? dx : dy) * sign;
      if (distance < 4) continue;
      const score = distance + 2 * Math.abs(horizontal ? dy : dx);
      if (score < best) {
        best = score;
        target = option;
      }
    }
  } else {
    target ??= choices[0];
  }
  if (!target?.matches("button, a[href], input") || !enabled(target)) return;
  target.focus();
  target.classList.add("pad-focus");
  target.addEventListener("blur", removeHighlight, { once: true });
}

export function controls(playing: () => boolean, action: (id: string) => void) {
  const input = new InputBuffer();
  const pad = new GamepadInput();
  const el = (id: string) => document.getElementById(id)!;
  const stick = el("stick");
  const dialog = el("dialog") as HTMLDialogElement;
  const home = el("home");
  const bomb = el("bomb"),
    dash = el("dash");
  let heading = 0,
    pointer = -1,
    x = 0,
    y = 0;
  function release() {
    input.move("stick", 0);
    heading = 0;
    pointer = -1;
    stick.classList.remove("active");
    stick.style.removeProperty("transform");
    el("nub").style.removeProperty("transform");
  }
  function reset() {
    input.reset();
    pad.reset();
    release();
    bomb.classList.remove("held");
    dash.classList.remove("held");
  }
  function press(buttons: number) {
    if (buttons & BOMB && enabled(bomb)) input.press(BOMB);
    if (buttons & DASH && enabled(dash)) input.press(DASH);
  }
  addEventListener("keydown", (e) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLVideoElement ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return;
    const key = bindings[e.code];
    if (key && playing()) {
      e.preventDefault();
      if (!e.repeat) {
        if (key >= BOMB) press(key);
        else input.move(e.code, key);
      }
    } else if (!e.repeat) {
      if (e.code === "Escape" || e.code === "KeyP") {
        e.preventDefault();
        action("pause");
      }
      if (e.code === "KeyM") action("mute");
      if (e.code === "KeyR") action("retry-rush");
      if (e.code === "KeyF") action("full");
      if (
        e.code === "Enter" &&
        !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
      )
        action("enter");
    }
  });
  addEventListener("keyup", (e) => input.move(e.code, 0));
  for (const [button, key] of [
    [bomb, BOMB],
    [dash, DASH],
  ] as const) {
    button.addEventListener("pointerdown", (e) => {
      if (!playing() || !enabled(button) || e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      button.classList.add("held");
      input.press(key);
    });
    button.addEventListener("lostpointercapture", () => button.classList.remove("held"));
    button.addEventListener("click", (e) => {
      if (e.detail === 0 && playing()) press(key);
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
    heading = r < (heading ? 6 : 9) ? 0 : axis(a, b, heading);
    input.move("stick", heading);
  }
  field.addEventListener("contextmenu", (e) => e.preventDefault());
  field.addEventListener("pointerdown", (e) => {
    if (!playing()) return;
    e.preventDefault();
    if (e.button === 2) {
      press(BOMB);
      return;
    }
    if (pointer !== -1 || e.button !== 0) return;
    field.setPointerCapture((pointer = e.pointerId));
    const rect = stick.getBoundingClientRect();
    const dx = rect.left + rect.width / 2;
    const dy = rect.top + rect.height / 2;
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

  let inDialog = false;
  function poll(now: number) {
    const controller = standardPad();
    if (!controller) {
      pad.reset();
      input.move("pad", 0);
      return;
    }
    if (inDialog !== dialog.open) {
      inDialog = dialog.open;
      pad.reset();
    }
    const { direction, move, pressed } = pad.sample(controller, now);
    if (dialog.open || !home.hidden) {
      const panel = dialog.open ? dialog : home;
      if (dialog.open && (pressed & DASH || (pressed & START && el("soundText")))) {
        const back = panel.querySelector<HTMLElement>('[data-id="close"],[data-id="home"]');
        if (back && enabled(back)) back.click();
      } else if (move || pressed & BOMB) navigate(panel, move, !!(pressed & BOMB));
      return;
    }
    if (pressed & START) {
      action("pause");
    } else if (playing()) {
      input.move("pad", direction);
      if (pressed) press(gameplayButtons(pressed));
    } else if (pressed & BOMB && enabled(el("skip"))) action("skip");
  }

  return {
    reset,
    poll,
    read(dashing = false) {
      return playing() ? input.read(dashing) : 0;
    },
  };
}
