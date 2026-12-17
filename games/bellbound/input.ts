import type { Run, Input } from "./game.ts";
import type { View } from "./view.ts";

const dirs = new Map<string, [number, number]>([
  ["KeyW", [0, -1]],
  ["ArrowUp", [0, -1]],
  ["KeyS", [0, 1]],
  ["ArrowDown", [0, 1]],
  ["KeyA", [-1, 0]],
  ["ArrowLeft", [-1, 0]],
  ["KeyD", [1, 0]],
  ["ArrowRight", [1, 0]],
]);
export class Controls {
  keys = new Set<string>();
  hopped = false;
  chord?: Input;
  pointer?: { id: number; x: number; y: number; drag: boolean; map: boolean };
  stick = { x: 0, z: 0 };
  goal?: number;
  hover?: number;
  held?: Input;
  touch = matchMedia("(pointer: coarse)").matches;
  pad = document.querySelector<HTMLElement>("#stick")!;
  clear() {
    this.keys.clear();
    this.chord = undefined;
    this.pointer = undefined;
    this.goal = undefined;
    this.hover = undefined;
    this.held = undefined;
    this.pad.style.display = "none";
    this.stick = { x: 0, z: 0 };
  }
  keydown(code: string) {
    if (!dirs.has(code)) return false;
    if (this.keys.has(code)) return true;
    if (!this.keys.size) this.hopped = false;
    this.chord = undefined;
    this.keys.add(code);
    this.goal = undefined;
    this.hover = undefined;
    this.touch = false;
    return true;
  }
  keyup(code: string, run: Run) {
    if (!this.keys.has(code)) return;
    const dir = this.chord ?? this.get();
    this.chord = dir;
    this.keys.delete(code);
    if (!this.keys.size) {
      this.finishHop(run, dir);
      this.held = undefined;
      this.chord = undefined;
    }
  }
  // Releasing a key or a swipe before reaching the edge still commits to a single hop.
  finishHop(run: Run, dir: Input) {
    if (!this.hopped && !run.flight && !run.stun) this.goal = run.aim(dir)?.id;
  }
  get(): Input {
    let { x, z } = this.stick;
    if (this.keys.size) {
      x = z = 0;
      for (const key of this.keys) {
        const [dx, dz] = dirs.get(key)!;
        x += dx;
        z += dz;
      }
    }
    if (this.held) {
      if (
        x * this.held.x + z * this.held.z >
        0.8 * Math.hypot(x, z) * Math.hypot(this.held.x, this.held.z)
      )
        return { x: 0, z: 0 };
      this.held = undefined;
    }
    return { x, z, target: this.goal };
  }
  stopAtBell(run: Run) {
    if (run.ground.kind === "bell" && !run.ground.lit) this.held = this.get();
    this.hopped = true;
  }
  bind(
    canvas: HTMLCanvasElement,
    view: View,
    current: () => Run | undefined,
    chime: () => void,
    hint: (text: string) => void,
    pause: () => void,
  ) {
    const map = document.querySelector<HTMLCanvasElement>("#map")!;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    // Let the left thumb start steering over the map. Only a tap opens it.
    canvas.onpointerdown = map.onpointerdown = (e) => {
      if (!current()) return;
      if (e.button === 2) {
        chime();
        return;
      }
      if (e.button !== 0 || this.pointer) return;
      this.touch = e.pointerType !== "mouse";
      if (!this.keys.size) this.hopped = false;
      canvas.setPointerCapture(e.pointerId);
      this.pointer = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        drag: false,
        map: e.target === map,
      };
      this.goal = undefined;
    };
    canvas.onpointermove = (e) => {
      const run = current();
      if (!run) return;
      const p = this.pointer;
      if (!p && e.pointerType === "mouse") {
        const s = view.pick(run, e.clientX, e.clientY);
        this.hover = s && run.canReach(s) ? s.id : undefined;
        canvas.style.cursor = this.hover !== undefined || s === run.ground ? "pointer" : "grab";
      }
      if (!p || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x,
        dz = e.clientY - p.y;
      const len = Math.hypot(dx, dz);
      if (len < 8 && !p.drag) return;
      p.drag = true;
      this.hover = undefined;
      this.pad.style.display = "block";
      this.pad.style.left = p.x + "px";
      this.pad.style.top = p.y + "px";
      const norm = Math.max(38, len);
      this.stick = len < 8 ? { x: 0, z: 0 } : { x: dx / norm, z: dz / norm };
      this.pad.firstElementChild!.setAttribute(
        "style",
        `transform:translate(${31 * this.stick.x}px,${31 * this.stick.z}px)`,
      );
    };
    const release = (e: PointerEvent) => {
      const p = this.pointer;
      if (!p || e.pointerId !== p.id) return;
      this.pointer = undefined;
      this.held = undefined;
      this.pad.style.display = "none";
      const direction = this.stick;
      this.stick = { x: 0, z: 0 };
      const run = current();
      if (!run || e.type !== "pointerup" || run.stun) return;
      if (p.drag) {
        if (!this.keys.size) this.finishHop(run, direction);
        return;
      }
      if (p.map) return pause();
      const step = view.pick(run, e.clientX, e.clientY);
      if (step === (run.flight?.to ?? run.ground)) {
        chime();
        return;
      }
      if (run.flight) return;
      if (step && run.canReach(step)) this.goal = step.id;
      else if (step?.kind === "lily" || run.ground.kind === "lily")
        hint("Wait for the lily to get closer.");
      else hint("Tap a white-rimmed island or drag to steer.");
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release;
  }
}
