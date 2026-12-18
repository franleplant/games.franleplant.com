import { el, find } from "../../src/dom.ts";
import { checkpoint } from "../../src/checkpoint.ts";
import { createGraphics } from "../../src/graphics.ts";
import { View } from "./view.ts";
import { F, javascript, reset, rust, loads, health, clamp, type Engine } from "./sim.ts";
import { comparison, summary, type stats } from "./bench.ts";
import { Sound } from "./sound.ts";
import bytes from "./engine.wasm";

const button = (id: string) => find<HTMLButtonElement>("#" + id);
const canvas = find<HTMLCanvasElement>("#scene");
const panel = find<HTMLDialogElement>("#panel");
const view = createGraphics(() => new View(canvas));
const sound = new Sound();
const js = javascript();
let wasm: Engine | undefined;
let engine = js;
const mobile = matchMedia("(pointer:coarse)").matches;
const motion = matchMedia("(prefers-reduced-motion:reduce)");
const names = ["Kestrel", "Viper", "Leviathan"];
const keys = new Set<string>();
let count = mobile ? loads[0] : loads[1],
  scale = mobile ? 0.75 : 1,
  best = 0;
let mode: "home" | "play" | "pause" | "test" | "end" = "home";
let stick: { id: number; x: number; y: number; dx: number; dy: number } | undefined;
let trigger = false;
let run: ReturnType<typeof comparison> | undefined;
let result: ReturnType<typeof stats>[] | undefined;
let previous = 0,
  lag = 0,
  meterStart = 0,
  frames = 0;
let dimensions = "";
const progress = find<HTMLProgressElement>("progress");
const hull = el("hull");
hull.innerHTML = "<i></i>".repeat(6);
const recordKey = "riftwing-best-1";
try {
  best = Number(localStorage.getItem(recordKey)) || 0;
} catch {}

function resetInputs() {
  keys.clear();
  stick = undefined;
  trigger = false;
  el("stick").hidden = true;
}
function change(next: typeof mode) {
  mode = next;
  panel.close();
  document.body.dataset.mode = mode;
  el("test").hidden = mode !== "test";
  el("hud").hidden = mode !== "play";
  resetInputs();
  if (mode === "play") sound.start();
  else sound.stop();
  lag = previous = meterStart = frames = 0;
}
function settings() {
  el("runtime").textContent = engine.name;
  el("load").textContent = count.toLocaleString("en-US") + " drones";
  el("best").textContent = best ? "Best   " + best.toLocaleString("en-US") : "";
  button("mute").setAttribute("aria-pressed", String(!sound.muted));
  view.resize(scale);
}
function home() {
  change("home");
  settings();
  bookmark.save();
}
function launch() {
  reset(engine.data, count);
  change("play");
  bookmark.save();
}
const bookmark = checkpoint("riftwing", () =>
  mode === "play" || mode === "pause"
    ? { header: Array.from(engine.data.subarray(0, F.swarm)), count, scale, engine: engine.name }
    : null,
);

function modal(message: string, close: () => void) {
  panel.innerHTML = '<button class="icon close" aria-label="Close">×</button>' + message;
  find("h2", panel).id = "heading";
  panel.setAttribute("aria-labelledby", "heading");
  find(".close", panel).onclick = close;
  panel.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  if (!panel.open) panel.showModal();
}
function guide() {
  modal(
    `<h2>Flight manual</h2>
  <p><strong>Track the orange diamond.</strong> Drag to steer or use WASD or the arrows. Keep your white sight on the carrier’s core. Cyan means your guns are firing.</p>
  <p><strong>Dodge the red volleys and diving swarms.</strong> Tap Pulse, right-click or press Space for a shield that clears enemy fire. Pulse during a lock to strike the core.</p>
  <p>Destroy all three carriers. Each kill repairs two hull segments. Press P to pause or M for sound.</p>
  <div class="actions"><button class="primary" id="okay">Got it</button></div>`,
    () => panel.close(),
  );
  button("okay").onclick = () => panel.close();
}

function options(choices: (string | number)[], selected: number | string) {
  return choices
    .map((value) => `<option ${selected === value ? "selected" : ""}>${value}</option>`)
    .join("");
}
function lab(note = "") {
  const values = loads.map((x) => x.toLocaleString("en-US"));
  const scales = ["50%", "75%", "100%", "125%", "150%"];
  const engines = wasm ? [wasm, js] : [js];
  const table = result
    ? `<table>
  <tr><th>Engine</th><th>ms / tick</th><th>FPS</th><th>p95 frame</th></tr>
  ${result.map((s, i) => `<tr><td>${engines[i].name}</td><td>${s.ms.toFixed(3)}</td><td>${s.fps.toFixed(1)}</td><td>${s.p95.toFixed(1)} ms</td></tr>`).join("")}
  </table><p class="note">${values[loads.indexOf(count)]} drones · ${dimensions} px · Matching final states</p>`
    : "";
  modal(
    `<h2>Benchmark</h2>
  ${table}
  <label>Mission engine<select id="engine">${options(
    engines.map((e) => e.name),
    engine.name,
  )}</select></label>
  <label>Swarm size<select id="count">${options(values, values[loads.indexOf(count)])}</select></label>
  <label>Render scale<select id="scale">${options(scales, scale * 100 + "%")}</select></label>
  <p class="note">${!wasm ? "WebAssembly is unavailable here. You can still fly with JavaScript." : result ? summary(result[0].ms, result[1].ms) : note || "Fly the same route twice per engine. Keep this tab visible and the window size fixed."}</p>
  <details><summary>How it works</summary><p>Four passes in Rust, JS, JS, Rust order. Each starts from the same state. Milliseconds per tick measures simulation time. FPS includes the shared WebGL scene and display limits. The p95 figure is the time within which 95% of frames finished. Lower times are better.</p></details>
  <div class="actions"><button id="done">Back</button><button class="primary" id="compare" ${wasm ? "" : "disabled"}>${result ? "Run again" : "Run comparison"}</button></div>`,
    () => panel.close(),
  );
  button("done").onclick = () => panel.close();
  const select = (id: string) => find<HTMLSelectElement>("#" + id);
  select("engine").onchange = () => {
    engine = engines[select("engine").selectedIndex];
    settings();
  };
  for (const id of ["count", "scale"])
    select(id).onchange = () => {
      count = loads[select("count").selectedIndex];
      scale = 0.5 + select("scale").selectedIndex * 0.25;
      result = undefined;
      settings();
      lab();
      select(id).focus();
    };
  button("compare").onclick = beginComparison;
}
function beginComparison() {
  if (!wasm) return;
  result = undefined;
  dimensions = canvas.width + " × " + canvas.height;
  run = comparison(wasm, js, count);
  change("test");
}
function cancelTest(reason: string) {
  run = undefined;
  home();
  lab(reason);
}
function pause() {
  change("pause");
  bookmark.save();
  modal(
    `<h2>Flight paused</h2><p>Carrier ${engine.data[F.stage]} of 3 · ${names[engine.data[F.stage] - 1]}</p>
  <p>Track the orange diamond to fire. Use Pulse to clear incoming fire.</p>
  <div class="actions"><button class="primary" id="resume">Resume</button><button id="restart">Restart</button><button id="quit">Main menu</button></div>`,
    () => change("play"),
  );
  button("resume").onclick = () => change("play");
  button("restart").onclick = launch;
  button("quit").onclick = home;
}
function finish() {
  const f = engine.data;
  change("end");
  bookmark.save();
  best = Math.max(f[F.score], best);
  try {
    localStorage.setItem(recordKey, String(best));
  } catch {}
  modal(
    `<h2>${f[F.won] ? "Strait secured" : "Fighter down"}</h2>
  <p>${f[F.won] ? "All three carriers destroyed." : names[f[F.stage] - 1] + " survived. Move clear when a swarm dives."}</p>
  <p>Score <strong>${f[F.score].toLocaleString("en-US")}</strong> &nbsp; · &nbsp; Best <strong>${best.toLocaleString("en-US")}</strong></p>
  <div class="actions"><button class="primary" id="again">Fly again</button><button id="quit">Main menu</button></div>`,
    home,
  );
  button("again").onclick = launch;
  button("quit").onclick = home;
}

button("start").onclick = launch;
button("pause").onclick = pause;
button("guide").onclick = guide;
button("bench").onclick = button("config").onclick = () => lab();
button("stop").onclick = () => cancelTest("Comparison cancelled.");
// A second thumb doesn't produce a click while the steering finger is down.
button("pulse").onpointerdown = (e) => {
  e.preventDefault();
  trigger = true;
};
button("pulse").onclick = (e) => {
  if (e.detail === 0) trigger = true;
};
button("mute").onclick = toggleMute;
function toggleMute() {
  sound.muted = !sound.muted;
  button("mute").setAttribute("aria-pressed", String(!sound.muted));
  if (sound.muted) sound.stop();
  else if (mode === "play") sound.start();
}
button("full").hidden = !document.fullscreenEnabled;
button("full").onclick = () =>
  void (
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  ).catch(() => {});

window.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === "KeyM") {
    toggleMute();
    return;
  }
  if (mode === "pause" && e.code === "KeyP") {
    change("play");
    return;
  }
  if (panel.open) return;
  if (e.code === "Escape" || e.code === "KeyP") {
    if (mode === "play") {
      e.preventDefault();
      pause();
    } else if (mode === "test") cancelTest("Comparison cancelled.");
  } else if (mode === "play") {
    if (e.code === "Space") {
      e.preventDefault();
      trigger = true;
    }
    keys.add(e.code);
  } else if (mode === "home" && e.code === "Enter" && document.activeElement === document.body)
    button("start").click();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (mode !== "play") return;
  if (e.button === 2) {
    trigger = true;
    return;
  }
  if (stick) return;
  canvas.setPointerCapture(e.pointerId);
  stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  const pad = el("stick");
  find("#stick div").style.transform = "";
  pad.hidden = false;
  pad.style.left = stick.x + "px";
  pad.style.top = stick.y + "px";
};
canvas.onpointermove = (e) => {
  if (stick?.id !== e.pointerId) return;
  const dx = e.clientX - stick.x,
    dy = e.clientY - stick.y;
  const radius = Math.max(44, Math.hypot(dx, dy));
  stick.dx = Math.round((dx / radius) * 100);
  stick.dy = Math.round((-dy / radius) * 100);
  find("#stick div").style.transform = `translate(${0.4 * stick.dx}px,${-0.4 * stick.dy}px)`;
};
canvas.onlostpointercapture = () => {
  stick = undefined;
  el("stick").hidden = true;
};
window.addEventListener("resize", () => {
  if (mode === "test") cancelTest("Window resized. Run again at a fixed size.");
  previous = 0;
  view.resize(scale);
});
function suspend() {
  if (mode === "play") pause();
  if (mode === "test") cancelTest("Comparison stopped while the tab was inactive.");
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
});
window.addEventListener("blur", suspend);

function hud(now: number) {
  const f = engine.data;
  const text = (id: string, value: string) => {
    const item = el(id);
    if (item.textContent !== value) item.textContent = value;
  };
  for (let i = 0; i < 6; i++) hull.children[i].classList.toggle("empty", i >= f[F.hull]);
  const level = f[F.stage],
    transition = f[F.transition];
  text("sector", `0${level} / ${names[level - 1]}`);
  text("score", String(f[F.score]).padStart(6, "0"));
  el("health").style.width = (f[F.hp] / health(level)) * 100 + "%";
  el("hud").classList.toggle("locked", !!f[F.locked]);
  el("shade").classList.toggle("hit", f[F.shield] > 74);
  const cooling = f[F.cooldown] > 0;
  button("pulse").disabled = cooling || !!transition;
  el("pulse").style.setProperty("--fill", (1 - f[F.cooldown] / 360) * 100 + "%");
  find("#pulse span").textContent = cooling ? Math.ceil(f[F.cooldown] / 60) + "s" : "Pulse";
  for (const [id, pos] of [
    ["aim", view.aim],
    ["target", view.target],
  ] as const) {
    const node = el(id);
    node.style.left = 50 + clamp(pos.x, 0.9) * 50 + "%";
    node.style.top = 50 - clamp(pos.y, 0.86) * 50 + "%";
    node.hidden = !!transition;
  }
  text(
    "notice",
    transition
      ? "Carrier destroyed"
      : f[F.age] < 82 && level > 1
        ? "Hull repaired"
        : f[F.tick] < 260
          ? (mobile ? "Drag to aim" : "Drag or use WASD") + "  /  Track the diamond"
          : f[F.pulse]
            ? "Pulse active"
            : "",
  );
  frames++;
  if (!meterStart || now - meterStart >= 750) {
    const fps = meterStart ? " · " + Math.round((frames * 1000) / (now - meterStart)) + " FPS" : "";
    text("meter", `${engine.name} · ${count.toLocaleString("en-US")}${fps}`);
    frames = 0;
    meterStart = now;
  }
}
function frame(now: number) {
  requestAnimationFrame(frame);
  if (mode === "test" && run) {
    el("pass").textContent = run.label;
    progress.value = run.progress;
    try {
      result = run.next((e) => view.render(e.data, count, false, 0));
      if (result) {
        run = undefined;
        home();
        lab();
      }
    } catch {
      cancelTest("Comparison failed. The two runs could not be verified.");
    }
    return;
  }
  if (mode === "play") {
    const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    lag += previous ? Math.min(100, now - previous) : 0;
    previous = now;
    const f = engine.data;
    while (lag >= 1000 / 60 && f[F.hull] > 0 && !f[F.won]) {
      const dx = stick?.dx ?? 100 * (down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft"));
      const dy = stick?.dy ?? 100 * (down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown"));
      engine.step(count, dx, dy, Number(trigger));
      trigger = false;
      sound.update(f);
      lag -= 1000 / 60;
    }
    view.render(f, count, false, 0);
    hud(now);
    if (f[F.hull] <= 0 || f[F.won]) finish();
  } else if (mode === "home") {
    if (now - previous >= 32 || !previous) {
      previous = now;
      view.render(engine.data, count, true, motion.matches ? 0 : now / 1000);
    }
  } else if (!previous) {
    view.render(engine.data, count, false, 0);
    previous = now;
  }
}

async function init() {
  try {
    wasm = engine = await rust(bytes);
  } catch {
    engine = js;
  }
  const saved = bookmark.initial;
  if (
    saved &&
    Array.isArray(saved.header) &&
    saved.header.length === F.swarm &&
    saved.header.every((v: number) => Number.isInteger(v) && Math.abs(v) < 1e7) &&
    saved.header[F.hull] > 0 &&
    saved.header[F.hull] <= 6 &&
    saved.header[F.stage] >= 1 &&
    saved.header[F.stage] <= 3 &&
    loads.includes(saved.count)
  ) {
    count = saved.count;
    if (saved.engine === js.name) engine = js;
    if ([0.5, 0.75, 1, 1.25, 1.5].includes(saved.scale)) scale = saved.scale;
    reset(engine.data, count);
    engine.data.set(saved.header);
    pause();
  }
  settings();
  for (const id of ["start", "bench", "config"]) button(id).disabled = false;
  const requested = Number(new URLSearchParams(location.search).get("benchmark"));
  if (mode === "home" && loads.includes(requested)) {
    count = requested;
    settings();
    if (wasm) beginComparison();
    else lab();
  }
  requestAnimationFrame(frame);
}
void init();
