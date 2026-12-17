import { el, find } from "./dom.ts";
import { TouchBoost } from "./boost.ts";
import type { Screen } from "./ui.ts";
import type { Axes } from "./race.ts";
type Actions = Record<"mute" | "full" | "pause" | "resume" | "menu" | "start", () => void> & {
  change: (delta: number) => void;
};
type Drag = { id: number; x: number; y: number; dx: number; dy: number };
export function controls(screen: () => Screen, actions: Actions) {
  const keys = new Set<string>();
  const touchBoost = new TouchBoost();
  const pad = el("padbase");
  const down = (...codes: string[]) => codes.some((c) => keys.has(c));
  let drag: Drag | null = null,
    boostId: number | null = null;
  const stick = find("div", pad);
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    const state = screen();
    if (e.code === "Space" && state === "race") e.preventDefault();
    if (e.repeat) return;
    if (e.code === "KeyM") return actions.mute();
    if (e.code === "KeyF") return actions.full();
    if (e.code === "Escape" || e.code === "KeyP") {
      e.preventDefault();
      if (state === "race") actions.pause();
      else if (state === "pause") actions.resume();
      else if (state !== "menu") actions.menu();
      return;
    }
    if (state === "menu" && ["ArrowLeft", "ArrowRight"].includes(e.code)) {
      actions.change(e.code === "ArrowRight" ? 1 : -1);
      return;
    }
    if ((e.code === "Enter" || e.code === "Space") && state !== "race") {
      if (document.activeElement?.matches("button, a")) return;
      e.preventDefault();
      if (state === "pause") actions.resume();
      else actions.start();
      return;
    }
    if (state === "race") {
      if (e.code === "KeyR") return actions.start();
      if (e.code.startsWith("Arrow")) e.preventDefault();
      keys.add(e.code);
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  const canvas = el("world");
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    if (screen() !== "race" || drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch" && e.isPrimary)
      touchBoost.down(e.timeStamp, e.clientX, e.clientY);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    stick.style.transform = "";
    Object.assign(pad.style, { display: "block", left: e.clientX + "px", top: e.clientY + "px" });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    touchBoost.move(e.clientX, e.clientY);
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    const scale = Math.max(48, Math.hypot(x, y));
    drag.dx = x / scale;
    drag.dy = y / scale;
    stick.style.transform = "translate(" + drag.dx * 40 + "px," + drag.dy * 40 + "px)";
  });
  const turbo = el("turbo");
  turbo.addEventListener("contextmenu", (event) => event.preventDefault());
  turbo.addEventListener("pointerdown", (e) => {
    if (screen() !== "race" || e.button !== 0 || boostId != null) return;
    if (e.pointerType === "touch" && !drag) touchBoost.burst();
    boostId = e.pointerId;
    turbo.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  function release(e: PointerEvent) {
    if (e.pointerId === drag?.id) {
      if (e.type === "pointerup") touchBoost.up(e.timeStamp, e.clientX, e.clientY);
      else touchBoost.reset();
      drag = null;
      pad.style.display = "none";
    }
    if (e.pointerId === boostId) {
      boostId = null;
      if (e.type !== "pointerup") touchBoost.reset();
    }
  }
  for (const event of ["pointercancel", "pointerup", "lostpointercapture"] as const)
    window.addEventListener(event, release);
  window.addEventListener("blur", () => {
    if (screen() === "race") actions.pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && screen() === "race") actions.pause();
  });
  function resetPointers() {
    touchBoost.reset();
    drag = null;
    boostId = null;
    pad.style.display = "none";
  }
  window.addEventListener("resize", resetPointers);
  return {
    read(dt: number): Axes {
      const x = Number(down("ArrowRight", "KeyD")) - Number(down("ArrowLeft", "KeyA"));
      const y = Number(down("ArrowDown", "KeyS")) - Number(down("ArrowUp", "KeyW"));
      const boost = touchBoost.read(dt) || down("Space") || boostId != null;
      return { x: x || drag?.dx || 0, y: y || drag?.dy || 0, boost };
    },
    reset() {
      keys.clear();
      resetPointers();
    },
  };
}
