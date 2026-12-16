import * as T from "three";
import { V, clamp, lerp, damp } from "./mesh.js";
import { makePlane } from "./plane.js";
import { makeOcean } from "./ocean.js";
import { makeWorld } from "./islands.js";
import { createRace, raceArt, advance, courses } from "./race.js";

import * as audio from "./sound.js";
import { controls } from "./controls.js";
import { makeWake } from "./wake.js";
import { getBest, format, setScreen, results, notify, hud, button } from "./ui.js";

const el = (id) => document.getElementById(id);
const canvas = el("world");
const gl = canvas.getContext("webgl2", {
  antialias: true,
  alpha: false,
  powerPreference: "high-performance",
});
if (!gl) {
  el("error").hidden = false;
  throw Error("WebGL unavailable");
}
const renderer = new T.WebGLRenderer({ canvas, context: gl });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(50, 1, 0.22, 1000);
const light = new T.DirectionalLight(0xfff1ce, 2.31),
  ambient = new T.HemisphereLight(0xfffcfe, 0x97c6ec, 1.84);
light.castShadow = true;
light.shadow.mapSize.set(2048, 2048);
Object.assign(light.shadow.camera, { left: -76, right: 76, top: 76, bottom: -76, near: 2, far: 400 });
light.shadow.camera.updateProjectionMatrix();
light.shadow.normalBias = 0.075;
light.shadow.bias = -0.00018;
const { plane, prop } = makePlane();
scene.add(ambient, light, light.target, plane, cam);
let world,
  ocean,
  art,
  race,
  level = 0,
  screen = "menu",
  clock = 0;
let quality = 1;
function resize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(quality * Math.min(2, devicePixelRatio, Math.sqrt(2850000 / (w * h))));
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
function changeCourse(i) {
  level = (i + courses.length) % courses.length;
  race = createRace(level);
  el("number").textContent = "Course 0" + (level + 1) + " / 03";
  el("track").textContent = courses[level].name;
  updateBest();
  for (const item of [world, ocean, art]) if (item) dispose(item.root);
  world = makeWorld(level, race.length);
  ocean = makeOcean(level);
  art = raceArt(race);
  scene.fog = new T.FogExp2(ocean.fog, [0.0056, 0.005, 0.0047][level]);
  light.color.set([0xfff4db, 0xffb978, 0xb7d8ff][level]);
  light.intensity = [2.3, 2.36, 1.58][level];
  ambient.color.set([0xfffbff, 0xffc8ef, 0xb4b4ee][level]);
  ambient.groundColor.set([0x92beec, 0xbf93f0, 0x837dd5][level]);
  scene.add(world.root, ocean.root, art.root);
}
function menuView(t) {
  const aspect = cam.aspect,
    portrait = aspect <= 1;
  cam.fov = portrait ? 64 : 49;
  cam.position.set(portrait ? -5 : -19.2, 18, 16 + Math.sin(t * 0.23) * 0.66);
  cam.rotation.set(portrait ? -0.135 : -0.132, 0, 0);
  const depth = portrait ? 10 : 11.45;
  const scale = 2 * depth * Math.tan((cam.fov * Math.PI) / 360);
  plane.position.set(
    (portrait ? 0.08 : 0.175) * scale * aspect,
    (portrait ? -0.15 : -0.075) * scale + Math.cos(t * 1.47) * 0.092,
    -depth,
  );
  plane.position.applyQuaternion(cam.quaternion).add(cam.position);
  plane.scale.setScalar(
    portrait ? Math.min(1.19, scale * aspect * 0.1) : Math.min(1.005, aspect * 0.565),
  );
  plane.rotation.set(
    0.099 + 0.037 * Math.sin(t),
    -0.842 - 0.048 * Math.sin(t * 0.73),
    -0.36 + 0.073 * Math.cos(t * 1.12),
    "YXZ",
  );
}
function dispose(root) {
  scene.remove(root);
  const materials = new Set();
  root.traverse((o) => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.material) materials.add(o.material);
    if (o.isInstancedMesh) o.dispose();
  });
  for (const mat of materials) mat.dispose();
}
function updateBest() {
  const best = getBest(level);
  el("best-row").hidden = !best;
  if (best) el("best").textContent = format(best);
}
const wake = makeWake(scene, cam);
let intro = 0,
  roll = 0,
  power = 0,
  resetTrail = true;
function show(name) {
  screen = name;
  input.reset();
  setScreen(screen, race);
  audio.audioUpdate(false, race);
}
function fresh() {
  race = createRace(level);
  roll = power = 0;
  resetTrail = true;
}
function menu() {
  fresh();
  updateBest();
  show("menu");
}
function start() {
  audio.unlock();
  fresh();
  intro = 1;
  show("race");
  audio.play("tick");
  notify("Ready?", "#fff", 850);
}
function pause() {
  show("pause");
}
function resume() {
  show("race");
  audio.play("tick");
}
function change(by) {
  audio.unlock();
  audio.play("tick");
  changeCourse(level + by);
  resetTrail = true;
}
function updateSound() {
  button("sound", audio.muted ? "muted" : "audio", audio.muted ? "Unmute" : "Mute");
}
function mute() {
  audio.toggle();
  updateSound();
}
async function full() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    el("fullscreen").hidden = true;
  }
}
el("fullscreen").hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", () =>
  button(
    "fullscreen",
    document.fullscreenElement ? "shrink" : "expand",
    document.fullscreenElement ? "Exit full screen" : "Full screen",
  ),
);
const input = controls(el, () => screen, { start, menu, pause, resume, change, mute, full });
el("start").onclick = el("again").onclick = start;
el("help").onclick = () => {
  audio.unlock();
  audio.play("tick");
  show("help");
};
el("go").onclick = () => {
  if (screen === "pause") return resume();
  if (screen === "finish") change(1);
  start();
};
el("dismiss").onclick = () => (screen === "pause" ? resume() : menu());
el("stop").onclick = pause;
el("sound").onclick = mute;
el("fullscreen").onclick = full;
el("home").onclick = menu;
document.querySelector(".next").onclick = () => change(1);
document.querySelector(".previous").onclick = () => change(-1);
updateSound();
changeCourse(0);
function crossing(event) {
  art.flash(event);
  if (event.finished) {
    show("finish");
    results(race);
    audio.play("finished");
  } else if (event.hit) {
    const streak = race.streak > 1 ? " ×" + race.streak : "";
    notify((event.perfect ? "Perfect!" : "Nice!") + streak, event.perfect ? "#ffe342" : "#ffffff");
    audio.play(event.perfect ? "perfect" : "ring");
  } else {
    notify("Miss +3s", "#ff987d");
    audio.play("miss");
  }
}
function tick(dt) {
  if (intro > 0) {
    intro = Math.max(0, intro - dt);
    if (!intro) {
      audio.play("go");
      notify("Go!");
    }
    return;
  }
  const axes = input.read();
  const before = race.boosting;
  const steps = Math.ceil(dt * 120);
  for (let i = 0; i < steps && screen === "race"; i++) {
    const event = advance(race, axes, dt / steps);
    if (event) crossing(event);
  }
  if (!before && race.boosting) audio.play("boost");
  power = damp(power, race.boosting ? 1 : 0, 5, dt);
  roll = damp(roll, -race.vx * 0.034, 7, dt);
}
function chase(t) {
  const { pos, vx, vy } = race;
  const narrow = cam.aspect < 1;
  const distance = narrow ? 16.5 : 12.8;
  const flightFov = (narrow ? 66 : 56) + power * 7;
  const pitch = -0.129 + vy * 0.0027;
  const location = V(pos.x - vx * 0.064, pos.y + 4.1 - vy * 0.06, pos.z + distance);
  const attitude = new T.Quaternion().setFromEuler(new T.Euler(pitch, -vx * 0.0024, -roll * 0.064));
  const angle = new T.Quaternion().setFromEuler(
    new T.Euler(0.024 + vy * 0.019, -vx * 0.021, roll, "YXZ"),
  );
  const planeScale = narrow ? Math.min(1, cam.aspect * 1.63) : 1;
  if (intro > 0) {
    menuView(t);
    const blend = 1 - intro * intro * (3 - 2 * intro);
    plane.position.lerp(pos, blend);
    plane.quaternion.slerp(angle, blend);
    plane.scale.setScalar(lerp(plane.scale.x, planeScale, blend));
    cam.quaternion.slerp(attitude, blend);
    cam.position.lerp(location, blend);
    cam.fov = lerp(cam.fov, flightFov, blend);
  } else {
    plane.position.copy(pos);
    plane.position.y += Math.sin(3 * t) * 0.046;
    plane.quaternion.copy(angle);
    plane.scale.setScalar(planeScale);
    cam.quaternion.copy(attitude);
    cam.position.copy(location);
    cam.fov = flightFov;
  }
}
let last = performance.now(),
  slow = 0;
function adjustQuality(dt) {
  if (document.hidden || quality < 0.65) return;
  slow = dt > 0.036 ? slow + 1 : Math.max(0, slow - 1);
  if (slow < 24) return;
  slow = 0;
  quality *= 0.8;
  if (quality < 0.65) renderer.shadowMap.enabled = false;
  resize();
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.12);
  last = now;
  adjustQuality(dt);
  const menuScene = screen === "menu" || screen === "help";
  const frozen = screen === "pause" || screen === "finish";
  if (!frozen) {
    clock += dt;
    if (screen === "race") tick(dt);
    prop.rotation.z -= dt * (43 + power * 22);
    audio.audioUpdate(screen === "race" && !intro, race);
  }
  if (menuScene) menuView(clock);
  else chase(clock);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  if (screen === "race") hud(race, cam);
  light.target.position.set(0, 0, cam.position.z - 54);
  light.position.copy(light.target.position).add(V(-61, 105, 43));
  art.update(race, clock, frozen ? 0 : dt, menuScene);
  world.update(cam, clock);
  ocean.update(cam, clock);
  if (!frozen) wake(plane, resetTrail || menuScene || intro > 0, menuScene ? 0 : power, clock);
  resetTrail = false;
  renderer.render(scene, cam);
}
requestAnimationFrame(frame);
