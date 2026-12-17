import { checkpoint, indexIn } from "./checkpoint.ts";
import { graphicsUnavailable } from "./graphics.ts";
import * as T from "three";
import { V, clamp, lerp, damp } from "./mesh.ts";
import { makePlane } from "./plane.ts";
import { skies } from "./skies.ts";
import { makeOcean } from "./ocean.ts";
import { makeWorld } from "./islands.ts";
import { placeGate } from "./courses.ts";
import { createRace, raceArt, advance, courses } from "./race.ts";

import * as audio from "./sound.ts";
import { controls } from "./controls.ts";
import { makeWake } from "./wake.ts";
import { getBest, setScreen, results, notify, hud, button } from "./ui.ts";

import { el, find } from "./dom.ts";
import { measure } from "../arcade/metrics.ts";
import { format } from "./time.ts";
import type { Screen } from "./ui.ts";
import type { Race, Crossing } from "./race.ts";
const count = measure("sky-rush");
const canvas = find<HTMLCanvasElement>("#world");
const gl = canvas.getContext("webgl2", {
  antialias: true,
  alpha: false,
  powerPreference: "high-performance",
});
if (!gl) {
  graphicsUnavailable();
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
Object.assign(light.shadow.camera, {
  left: -76,
  right: 76,
  top: 76,
  bottom: -76,
  near: 2,
  far: 400,
});
light.shadow.camera.updateProjectionMatrix();
light.shadow.normalBias = 0.075;
light.shadow.bias = -0.00018;
const { plane, prop } = makePlane();
scene.add(ambient, light, light.target, plane, cam);
let world: ReturnType<typeof makeWorld>,
  ocean: ReturnType<typeof makeOcean>,
  art: ReturnType<typeof raceArt>,
  race: Race,
  level = 0,
  screen: Screen = "menu",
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
function changeCourse(i: number) {
  level = (i + courses.length) % courses.length;
  race = createRace(level);
  const two = (n: number) => String(n).padStart(2, "0");
  el("number").textContent = "Course " + two(level + 1) + " / " + two(courses.length);
  el("difficulty").textContent = race.course.difficulty + " · " + race.course.count + " rings";
  if (location.protocol !== "file:") history.replaceState(null, "", "?course=" + (level + 1));
  el("track").textContent = courses[level].name;
  updateBest();
  for (const item of [world, ocean, art]) if (item) dispose(item.root);
  world = makeWorld(level, race.length);
  ocean = makeOcean(level);
  art = raceArt(race);
  const theme = skies[level];
  scene.fog = new T.FogExp2(ocean.fog, theme.fog);
  light.color.set(theme.sun);
  light.intensity = theme.intensity;
  ambient.color.set(theme.sky);
  ambient.groundColor.set(theme.ground);
  scene.add(world.root, ocean.root, art.root);
}
function menuView(t: number) {
  const aspect = cam.aspect,
    portrait = aspect <= 1;
  cam.fov = portrait ? 64 : 49;
  cam.position.set(portrait ? -5 : -19.2, 18, 16 + Math.sin(t * 0.23) * 0.66);
  cam.rotation.set(portrait ? -0.135 : -0.132, 0, 0);
  const depth = portrait ? 10 : 11.45;
  const scale = 2 * depth * Math.tan((cam.fov * Math.PI) / 360);
  plane.position.set(
    (portrait ? 0.018 : 0.175) * scale * aspect,
    (portrait ? -0.15 : -0.04) * scale + Math.cos(t * 1.47) * 0.092,
    -depth,
  );
  plane.position.applyQuaternion(cam.quaternion).add(cam.position);
  plane.scale.setScalar(
    portrait ? Math.min(0.93, scale * aspect * 0.08) : Math.min(0.97, aspect * 0.565),
  );
  plane.rotation.set(
    0.099 + 0.037 * Math.sin(t),
    -0.842 - 0.048 * Math.sin(t * 0.73),
    -0.36 + 0.073 * Math.cos(t * 1.12),
    "YXZ",
  );
}
function dispose(root: T.Group) {
  scene.remove(root);
  const materials = new Set<T.Material>();
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) o.geometry.dispose();
      for (const material of Array.isArray(o.material) ? o.material : [o.material])
        materials.add(material);
    }
    if (o instanceof T.InstancedMesh) o.dispose();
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
function show(name: Screen) {
  screen = name;
  input.reset();
  setScreen(screen, race);
  flight.save();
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
  count("start");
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
  audio.unlock();
  show("race");
  audio.play("tick");
}
function change(by: number) {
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
const input = controls(() => screen, { start, menu, pause, resume, change, mute, full });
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
find(".next").onclick = () => change(1);
find(".previous").onclick = () => change(-1);
updateSound();
const flight = checkpoint("sky-rush", () => {
  if (screen === "menu" || screen === "help") return { level, run: null };
  if (screen === "finish") return null;
  const {
    elapsed,
    penalty,
    boost,
    exhausted,
    vx,
    vy,
    speed,
    stage,
    hits,
    perfect,
    streak,
    longest,
  } = race;
  const { x, y, z } = race.pos;
  return {
    level,
    run: {
      elapsed,
      penalty,
      boost,
      exhausted,
      vx,
      vy,
      speed,
      stage,
      hits,
      perfect,
      streak,
      longest,
      x,
      y,
      z,
      intro,
    },
  };
});
const prior = flight.initial;
const initial = Number(new URLSearchParams(location.search).get("course")) - 1;
el("arcade").hidden = location.protocol === "file:";
changeCourse(
  indexIn(initial, courses) ? initial : indexIn(prior?.level, courses) ? prior.level : 0,
);
restoreFlight();
function restoreFlight() {
  if (prior?.level === level && prior.run) {
    const { x, y, z, intro: remaining, ...data } = prior.run;
    if (
      indexIn(data.stage, race.gates) &&
      [
        x,
        y,
        z,
        remaining,
        data.elapsed,
        data.penalty,
        data.boost,
        data.vx,
        data.vy,
        data.speed,
        data.hits,
        data.perfect,
        data.streak,
        data.longest,
      ].every(Number.isFinite) &&
      typeof data.exhausted === "boolean" &&
      z >= race.gates[data.stage].z &&
      z <= 0
    ) {
      for (const key of [
        "elapsed",
        "penalty",
        "boost",
        "vx",
        "vy",
        "speed",
        "stage",
        "hits",
        "perfect",
        "streak",
        "longest",
      ] as const)
        race[key] = data[key];
      race.pos.set(x, y, z);
      race.exhausted = data.exhausted;
      intro = remaining;
      if (race.course.motion)
        race.gates.forEach((g, i) => placeGate(g, race.course, i, race.elapsed));
      pause();
    }
  }
}
function crossing(event: Crossing) {
  art.flash(event);
  if (event.finished) {
    show("finish");
    count("finish");
    results(race, () => count("share"));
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
function tick(dt: number) {
  if (intro > 0) {
    intro = Math.max(0, intro - dt);
    if (!intro) {
      audio.play("go");
      notify("Go!");
    }
    return;
  }
  const axes = input.read(dt);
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
function chase(t: number) {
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
function adjustQuality(dt: number) {
  if (document.hidden || quality < 0.65) return;
  slow = dt > 0.036 ? slow + 1 : Math.max(0, slow - 1);
  if (slow < 24) return;
  slow = 0;
  quality *= 0.8;
  if (quality < 0.65) renderer.shadowMap.enabled = false;
  resize();
}
function frame(now: number) {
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
