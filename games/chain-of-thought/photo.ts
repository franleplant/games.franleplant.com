import { Vector3 } from "three";
import { el } from "../../src/dom.ts";
import { clamp, type Fight } from "./combat.ts";
import type { View } from "./view.ts";

// Re-render the last pose with a separate lens. No simulation or secondary
// motion updates, so the user can inspect the exact contact frame in 3D.
export function photoMode(view: View, fight: Fight, resume: () => void) {
  const camera = view.camera.clone();
  const center = new Vector3();
  const stage = el("photo");
  let yaw = 0,
    pitch = 0,
    range = 0;
  let touch: { id: number; x: number; y: number } | undefined;
  const enemy = fight.storm?.head ?? fight.boss ?? fight.rival;
  const subjects = ["Scene", "Ronin"];
  if (enemy?.hp)
    subjects.push(
      fight.throne?.title ?? (fight.storm ? "Stormcoil" : fight.boss ? "Architect" : "Fox"),
    );
  let subject = 0;
  const render = () => {
    const flat = Math.cos(pitch) * range;
    camera.aspect = view.camera.aspect;
    camera.updateProjectionMatrix();
    camera.position
      .set(Math.sin(yaw) * flat, Math.sin(pitch) * range, Math.cos(yaw) * flat)
      .add(center);
    camera.position.y = Math.max(0.48, camera.position.y);
    camera.lookAt(center);
    view.roof.render(view.renderer, camera, center, fight.time);
  };
  function focus() {
    el("subject").textContent = subjects[subject];
    if (!subject) {
      center.copy(view.aim);
      const d = camera.position.copy(view.camera.position).sub(center);
      range = d.length();
      pitch = Math.asin(d.y / range);
      yaw = Math.atan2(d.x, d.z);
    } else {
      const foe = subject === 2 && enemy;
      const rig = foe ? view.actors.get(foe.id)?.rig : view.hero.rig;
      if (rig) {
        rig.head.getWorldPosition(center);
        center.y -= foe && fight.boss ? 1.04 : 0.55;
      } else if (foe) center.set(foe.x, 2.28, foe.z);
      yaw = (foe ? foe.face : fight.hero.face) + 0.38;
      pitch = foe && fight.storm ? 0.33 : 0.073;
      const distance = fight.storm ? 10.24 : fight.boss ? 9.6 : fight.throne ? 6.79 : 5.35;
      range = (foe ? distance : 4.65) * Math.max(1, 0.68 / camera.aspect);
    }
    render();
  }
  function zoom(scale: number) {
    range = clamp(range * scale, 1.85, 32);
    render();
  }
  stage.onpointerdown = (e) => {
    if (e.target !== stage) return;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    yaw -= (e.clientX - touch.x) * 0.009;
    pitch = clamp(pitch + (e.clientY - touch.y) * 0.008, -0.31, 1.46);
    touch.x = e.clientX;
    touch.y = e.clientY;
    render();
  };
  stage.onlostpointercapture = () => {
    touch = undefined;
  };
  stage.onwheel = (e) => {
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.0018));
  };
  el("near").onclick = () => zoom(0.8);
  el("far").onclick = () => zoom(1.25);
  el("subject").onclick = () => {
    subject = (subject + 1) % subjects.length;
    focus();
  };
  el("savePhoto").onclick = () => {
    render();
    const link = document.createElement("a");
    link.download = "Chain of Thought — " + subjects[subject] + ".png";
    link.href = view.renderer.domElement.toDataURL("image/png");
    link.click();
  };
  function leave() {
    window.removeEventListener("resize", render);
    window.removeEventListener("keydown", key);
    resume();
    view.draw(fight, 0);
  }
  function key(e: KeyboardEvent) {
    if (!e.repeat && ["Escape", "KeyP", "KeyV"].includes(e.code)) leave();
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      yaw += e.code === "ArrowLeft" ? 0.1 : -0.1;
      render();
    }
    if (e.code === "Equal" || e.code === "Minus") zoom(e.code === "Equal" ? 0.92 : 1 / 0.92);
  }
  window.addEventListener("resize", render);
  window.addEventListener("keydown", key);
  el("leavePhoto").onclick = leave;
  el("subject").focus({ preventScroll: true });
  focus();
}
