import { el, find } from "../../src/dom.ts";
import {
  analog,
  Actions,
  floatingStick,
  padKey,
  preferences,
  readPad,
  steering,
  settings,
  type Options,
} from "./controls.ts";
import { clamp } from "./sim.ts";

const configKey = "riftwing-controls-1";
type Source = "gamepad" | "mouse" | "keyboard" | "touch";
const preset: Record<keyof Options, string> = {
  speed: "Steering",
  mouse: "Mouse",
  pitch: "Vertical axis",
  deadzone: "Stick dead zone",
  camera: "Camera",
};
const fields = Object.keys(settings) as (keyof Options)[];

export class Input {
  opts = preferences();
  source: Source = matchMedia("(pointer:coarse)").matches ? "touch" : "keyboard";
  keys = new Set<string>();
  actions = new Actions();
  stick?: { id: number; cx: number; cy: number; x: number; y: number };
  mouse?: { x: number; y: number };
  travel = 0;
  pad = { x: 0, y: 0, flags: 0, fine: false };
  constructor(canvas: HTMLCanvasElement, playing: () => boolean) {
    try {
      this.opts = preferences(JSON.parse(localStorage.getItem(configKey) || "null"));
    } catch {}
    this.use(this.source);
    for (const action of ["pulse", "roll"] as const) {
      const control = el(action);
      control.onpointerdown = (e) => {
        e.preventDefault();
        this.actions.queue(action);
      };
      control.onclick = (e) => {
        if (!e.detail) this.actions.queue(action);
      };
    }
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType !== "mouse") this.use("touch");
        else if (!playing()) this.use("mouse");
      },
      true,
    );
    canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.onpointerdown = (e) => {
      if (!playing()) return;
      if (e.button === 2) {
        this.actions.queue("pulse");
        return;
      }
      if (this.stick) return;
      if (e.pointerType === "mouse" && !this.opts.mouse) {
        this.actions.queue("roll");
        return;
      }
      this.use(e.pointerType === "mouse" ? "mouse" : "touch");
      canvas.setPointerCapture(e.pointerId);
      this.stick = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 };
      this.drawStick();
    };
    canvas.onpointermove = (e) => {
      if (!playing()) return;
      if (this.stick?.id === e.pointerId) {
        Object.assign(
          this.stick,
          floatingStick(
            e.clientX,
            e.clientY,
            this.stick.cx,
            this.stick.cy,
            [57, 44, 31][this.opts.speed],
          ),
        );
        this.drawStick();
      } else if (
        !this.stick &&
        e.pointerType === "mouse" &&
        !this.opts.mouse &&
        (e.movementX || e.movementY)
      ) {
        if (this.keys.size && Array.from(this.keys).some((code) => /^(Arrow|Key[WASD])/.test(code)))
          return;
        this.travel += Math.hypot(e.movementX, e.movementY);
        if (this.travel < 6) return;
        this.use("mouse");
        const extent = [0.445, 0.36, 0.28][this.opts.speed];
        this.mouse = {
          x: clamp((e.clientX / innerWidth - 0.5) / extent, 1),
          y: clamp((0.5 - e.clientY / innerHeight) / extent, 1),
        };
      }
    };
    canvas.onpointerup =
      canvas.onpointercancel =
      canvas.onlostpointercapture =
        (e: PointerEvent) => {
          if (this.stick?.id === e.pointerId) this.releaseStick();
        };
  }
  use(source: Source) {
    this.source = source;
    if (document.body.dataset.input !== source) document.body.dataset.input = source;
    const mouse = this.opts.mouse ? "stick" : "follow";
    if (document.body.dataset.mouse !== mouse) document.body.dataset.mouse = mouse;
    if (source !== "mouse") {
      this.mouse = undefined;
      this.travel = 0;
    }
  }
  drawStick() {
    const pad = el("stick"),
      s = this.stick!;
    pad.hidden = false;
    pad.style.left = s.cx + "px";
    pad.style.top = s.cy + "px";
    find("#stick div").style.transform = `translate(${31 * s.x}px,${-31 * s.y}px)`;
  }
  releaseStick() {
    this.stick = undefined;
    el("stick").hidden = true;
  }
  clear() {
    this.keys.clear();
    this.travel = 0;
    this.mouse = undefined;
    this.releaseStick();
    this.actions = new Actions();
  }
  key(e: KeyboardEvent) {
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (e.code.startsWith("Shift")) this.actions.queue("roll");
    if (e.code === "Space") this.actions.queue("pulse");
    if (/^(Arrow|Key[WASD])/.test(e.code)) this.use("keyboard");
    this.keys.add(e.code);
  }
  command(f: Int32Array) {
    const held = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
    const state =
      this.stick ??
      this.mouse ??
      (this.source === "gamepad"
        ? this.pad
        : analog(
            held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft"),
            held("KeyW", "ArrowUp") - held("KeyS", "ArrowDown"),
            0,
          ));
    return steering(
      f,
      state.x,
      state.y,
      !!this.mouse,
      this.opts,
      this.keys.has("KeyC") || this.pad.fine,
    );
  }
  // Edge-trigger buttons across dialogs. A held confirm must not select a
  // refit, then also fire a Pulse on the first frame back in the cockpit.
  poll(playing: boolean, menu: () => void) {
    if (!navigator.getGamepads || !document.hasFocus()) return;
    let pad: Gamepad | undefined;
    try {
      pad = Array.from(navigator.getGamepads()).find(
        (p): p is Gamepad => !!p && p.mapping === "standard",
      );
    } catch {
      return;
    }
    if (!pad) {
      this.pad = { x: 0, y: 0, flags: 0, fine: false };
      if (this.source === "gamepad") this.use("keyboard");
      return;
    }
    const state = readPad(pad, (this.opts.deadzone + 1) * 0.08);
    const edge = state.flags & ~this.pad.flags;
    this.pad = state;
    if (!edge && !state.x && !state.y) return;
    if (this.source !== "gamepad") this.use("gamepad");
    if (!edge) return;
    if (playing) {
      if (edge & padKey.menu) menu();
      else {
        if (edge & (padKey.confirm | padKey.rightTrigger)) this.actions.queue("pulse");
        if (edge & (padKey.back | padKey.leftTrigger)) this.actions.queue("roll");
      }
      return;
    }
    const panel = find<HTMLDialogElement>("#panel");
    if (edge & (padKey.menu | padKey.back)) {
      if (panel.open) panel.dispatchEvent(new Event("cancel", { cancelable: true }));
      else if (edge & padKey.menu) menu();
      return;
    }
    const available = Array.from(
      (panel.open ? panel : document).querySelectorAll<HTMLElement>(
        "button:enabled,select,summary",
      ),
    ).filter((e) => e.offsetWidth > 0 && !e.classList.contains("close"));
    const current = available.indexOf(document.activeElement as HTMLElement);
    const fallback = available.find((e) => e.classList.contains("primary")) ?? available[0];
    if (edge & padKey.confirm) {
      (available[current] ?? fallback)?.click();
      return;
    }
    const previous = edge & (padKey.left | padKey.up),
      next = edge & (padKey.right | padKey.down);
    if (!previous && !next) return;
    const select = available[current];
    if (select instanceof HTMLSelectElement && edge & (padKey.left | padKey.right)) {
      select.selectedIndex =
        (select.selectedIndex + (previous ? -1 : 1) + select.length) % select.length;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    const index = (current + (previous ? -1 : 1) + available.length) % available.length;
    (current === -1 ? fallback : available[index])?.focus();
  }
  options() {
    return `<h2>Flight controls</h2>
    <p class="note">WASD or arrows to fly. Hold C for precision. Shift rolls and Space fires Pulse. Drag anywhere to steer on touch.</p>
    <p class="note">Move the mouse to steer. Left-click rolls in Follow mode. In Stick mode, drag to steer. Right-click fires Pulse.</p>
    <p class="note">Gamepad · Left stick or D-pad to fly. A or RT fires Pulse. B or LT rolls. RB slows steering. Menu pauses.</p>
    ${fields.map((k) => `<label>${preset[k]}<select id="set-${k}">${settings[k].map((name, i) => `<option ${i === this.opts[k] ? "selected" : ""}>${name}</option>`).join("")}</select></label>`).join("")}
    <div class="actions"><button id="defaults">Reset</button><button class="primary" id="apply">Done</button></div>`;
  }
  configure(done: () => void) {
    for (const k of fields) {
      const select = find<HTMLSelectElement>("#set-" + k);
      select.onchange = () => {
        this.opts[k] = select.selectedIndex;
        this.save();
      };
    }
    el("defaults").onclick = () => {
      this.opts = preferences();
      for (const k of fields) find<HTMLSelectElement>("#set-" + k).selectedIndex = this.opts[k];
      this.save();
    };
    el("apply").onclick = done;
  }
  save() {
    this.use(this.source);
    try {
      localStorage.setItem(configKey, JSON.stringify(this.opts));
    } catch {}
  }
}
