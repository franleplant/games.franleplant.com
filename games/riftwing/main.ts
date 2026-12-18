import { el, find } from "../../src/dom.ts";
import { checkpoint } from "../../src/checkpoint.ts";
import { createGraphics } from "../../src/graphics.ts";
import { View } from "./view.ts";
import { F, javascript, reset, rust, loads, type Engine } from "./sim.ts";
import { comparison, summary, type stats } from "./bench.ts";
import { Sound } from "./sound.ts";
import {
  badgeCount,
  fly,
  maxHull,
  modules,
  refit,
  sectors,
  sortie,
  unlocked,
  validMarks,
  validSortie,
} from "./campaign.ts";
import { frames as fighters, honours, logbook, workshop } from "./briefing.ts";
import { Input } from "./input.ts";
import { hud } from "./hud.ts";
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
let mission = sortie();
let medals = [0, 0, 0];
const progressKey = "riftwing-medals-1";
try {
  const saved = JSON.parse(localStorage.getItem(progressKey) || "null");
  if (validMarks(saved)) medals = saved;
} catch {}
function bank() {
  medals = medals.map((m, i) => m | mission.marks[i]);
  try {
    localStorage.setItem(progressKey, JSON.stringify(medals));
  } catch {}
}
let elite = false;
let announcedElite = !!(medals[2] & 1);
let count = mobile ? loads[0] : loads[1],
  scale = mobile ? 0.75 : 1,
  best = 0;
let mode: "home" | "play" | "pause" | "test" | "end" | "refit" = "home";
const input = new Input(canvas, () => mode === "play");
let run: ReturnType<typeof comparison> | undefined;
let result: ReturnType<typeof stats>[] | undefined;
let previous = 0,
  lag = 0,
  meterStart = 0,
  frames = 0;
let dimensions = "";
const progress = find<HTMLProgressElement>("progress");
const recordKey = () => (elite ? "riftwing-elite-best-1" : "riftwing-best-1");
function loadBest() {
  best = 0;
  try {
    best = Number(localStorage.getItem(recordKey())) || 0;
  } catch {}
}
loadBest();

function change(next: typeof mode) {
  mode = next;
  panel.close();
  document.body.dataset.mode = mode;
  el("test").hidden = mode !== "test";
  el("hud").hidden = mode !== "play";
  input.clear();
  if (mode === "play") sound.start();
  else sound.stop();
  lag = previous = meterStart = frames = 0;
}
function settings() {
  find("#log span").textContent =
    fighters[Number(view.wraith)] + " · " + badgeCount(medals) + "/9" + (elite ? " · Elite" : "");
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
function launch(route: number) {
  mission = sortie(view.wraith, route, elite);
  reset(engine.data, count);
  engine.data[F.hull] = maxHull(mission);
  change("play");
  bookmark.save();
}
function differentRoute() {
  launch((mission.route + 1 + Math.floor(Math.random() * 5)) % 6);
}
const bookmark = checkpoint("riftwing", () =>
  mode === "play" || mode === "pause" || mode === "refit"
    ? {
        header: Array.from(engine.data.subarray(0, F.swarm)),
        count,
        scale,
        engine: engine.name,
        mission,
      }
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
function hangar() {
  modal(logbook(medals, view.wraith, elite), () => panel.close());
  button("modeSwitch").onclick = () => {
    if (!(medals[2] & 1)) return;
    elite = !elite;
    loadBest();
    settings();
    hangar();
    button("modeSwitch").focus();
  };
  for (const i of [0, 1])
    button("frame" + i).onclick = () => {
      view.wraith = !!i && unlocked(medals);
      settings();
      hangar();
      button("frame" + i).focus();
    };
}
function choose() {
  change("refit");
  bank();
  bookmark.save();
  modal(workshop(mission, engine.data[F.stage]), () => {});
  find("[data-kit]", panel).focus();
  // A refit is part of the mission. Don't discard the flight on Escape.
  find(".close", panel).hidden = true;
  panel.oncancel = (e) => e.preventDefault();
  panel.querySelectorAll<HTMLButtonElement>("[data-kit]").forEach((b, i) => {
    b.onclick = () => {
      refit(mission, engine.data, i);
      change("play");
      bookmark.save();
    };
  });
}
function tune() {
  const done = () => (mode === "pause" ? pause() : panel.close());
  modal(input.options(), done);
  input.configure(done);
}
function guide() {
  modal(
    `<h2>Flight manual</h2>
  <p>Steer with WASD, arrows, mouse, touch or a gamepad. Link relay gates, save the convoy and fly through the gold gaps. Four successes earn a medal and a repair. Choose a refit before each carrier.</p>
  <p><strong>Track the orange diamond</strong> to fire automatically. Purple shields block cannon fire. Destroy Viper’s wing guns first.</p>
  <p><strong>Roll</strong> with Shift, left-click or the Roll button for a short dodge. A closing red ring marks a swarm dive.</p>
  <p><strong>Pulse</strong> with Space, right-click or the Pulse button. Clear flak and hit a locked target. Wait for the gold Counter cue to reflect damage through shields.</p>
  <p><strong>Overdrive</strong> · Hit the small gold circles, skim danger or counter to charge three cells. Your next lock starts four seconds of boosted fire.</p>
  <p class="note">Defeat Leviathan to unlock Elite in the Flight log.</p>
  <div class="actions"><button id="tune">Controls</button><button class="primary" id="okay">Got it</button></div>`,
    () => panel.close(),
  );
  button("tune").onclick = tune;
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
  const sector = sectors[engine.data[F.stage] - 1];
  change("pause");
  bookmark.save();
  modal(
    `<h2>Flight paused</h2><small class="tag">${mission.elite ? "Elite · " : ""}${sector.zone} / ${mission.phase === "approach" ? sector.approach : sector.boss}</small>
  <p>${mission.phase === "approach" ? sector.task + " for a repair and a medal." : sector.brief}</p>
  <p><strong>${fighters[Number(mission.wraith)]}</strong> · ${mission.kit.map((id) => modules[id][0]).join(" · ") || "Stock weapons"}</p>
  <p class="note">Time a Pulse at the gold cue to counter. Thread gold circles or skim danger to charge Overdrive.</p>
  <p class="note">${engine.name} · ${count.toLocaleString("en-US")} drones${framesPerSecond ? " · " + framesPerSecond + " FPS" : ""}</p>
  <div class="actions"><button class="primary" id="resume">Resume</button><button id="tune">Controls</button><button id="restart">Restart</button><button id="quit">Main menu</button></div>`,
    () => change("play"),
  );
  button("resume").onclick = () => change("play");
  button("tune").onclick = tune;
  button("restart").onclick = () => launch(mission.route);
  button("quit").onclick = home;
}
function finish() {
  const f = engine.data;
  const newlyElite = !announcedElite && mission.marks[2] & 1;
  if (newlyElite) announcedElite = true;
  bank();
  change("end");
  bookmark.save();
  best = Math.max(f[F.score], best);
  try {
    localStorage.setItem(recordKey(), String(best));
  } catch {}
  modal(
    `<h2>${f[F.won] ? "Strait secured" : "Fighter down"}</h2>
  <p>${f[F.won] ? "Blockade broken. " + mission.rescued + " of 6 transports saved." : sectors[f[F.stage] - 1].zone + " fell. Try rolling as a red ring closes."}</p>
  ${honours(mission.marks)}
  ${newlyElite ? "<p><strong>Elite unlocked</strong> · Choose it in Flight log.</p>" : ""}
  <p class="note">${mission.grazes} near misses · ${mission.perfect} counters · ${badgeCount(medals)}/9 career medals${unlocked(medals) ? " · Wraith available in Flight log" : ""}</p>
  <p>${elite ? "Elite score" : "Score"} <strong>${f[F.score].toLocaleString("en-US")}</strong> &nbsp; · &nbsp; Best <strong>${best.toLocaleString("en-US")}</strong></p>
  <div class="actions"><button class="primary" id="again">Retry route</button><button id="new-route">New route</button><button id="quit">Main menu</button></div>`,
    home,
  );
  button("again").onclick = () => launch(mission.route);
  button("new-route").onclick = differentRoute;
  button("quit").onclick = home;
}

button("log").onclick = hangar;
button("start").onclick = () => launch(Math.floor(Math.random() * 6));
button("pause").onclick = pause;
button("guide").onclick = guide;
button("controls").onclick = tune;
button("bench").onclick = button("config").onclick = () => lab();
button("stop").onclick = () => cancelTest("Comparison cancelled.");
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
  if (mode === "refit" && /^Digit[123]$/.test(e.code)) {
    find<HTMLButtonElement>('[data-kit="' + (Number(e.code.slice(-1)) - 1) + '"]', panel).click();
    return;
  }
  if (panel.open) return;
  if (e.code === "Escape" || e.code === "KeyP") {
    if (mode === "play") {
      e.preventDefault();
      pause();
    } else if (mode === "test") cancelTest("Comparison cancelled.");
  } else if (mode === "play") {
    input.key(e);
  } else if (mode === "home" && e.code === "Enter" && document.activeElement === document.body)
    button("start").click();
});
window.addEventListener("resize", () => {
  if (mode === "test") cancelTest("Window resized. Run again at a fixed size.");
  previous = 0;
  input.mouse = undefined;
  input.releaseStick();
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

let framesPerSecond = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  input.poll(mode === "play", () => {
    if (mode === "play") pause();
    else if (mode === "home") button("start").click();
    else if (mode === "test") cancelTest("Comparison cancelled.");
  });
  view.steady = !!input.opts.camera || motion.matches;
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
    lag += previous ? Math.min(100, now - previous) : 0;
    previous = now;
    const f = engine.data;
    while (lag >= 1000 / 60 && f[F.hull] > 0 && !f[F.won] && mission.phase !== "refit") {
      const { dx, dy } = input.command(f);
      fly(
        mission,
        engine,
        count,
        dx,
        dy,
        input.actions.take("pulse", f[F.cooldown]),
        input.actions.take("roll", mission.rollWait),
      );
      if (f[F.transition] === 112) bank();
      sound.update(f, mission);
      lag -= 1000 / 60;
    }
    frames++;
    if (!meterStart || now - meterStart > 600) {
      framesPerSecond = meterStart ? Math.round((frames * 1000) / (now - meterStart)) : 0;
      meterStart = now;
      frames = 0;
    }
    if (mission.phase === "refit") {
      choose();
      return;
    }
    view.render(f, count, false, 0, mission);
    hud(f, mission, view, input.source === "touch");
    if (f[F.hull] <= 0 || f[F.won]) finish();
  } else if (mode === "home") {
    if (now - previous >= 32 || !previous) {
      previous = now;
      view.render(engine.data, count, true, motion.matches ? 0 : now / 1000);
    }
  } else if (!previous) {
    view.render(engine.data, count, false, 0, mission);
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
    saved.header[F.hull] <= 8 &&
    saved.header[F.stage] >= 1 &&
    saved.header[F.stage] <= 3 &&
    loads.includes(saved.count) &&
    (saved.mission === undefined || validSortie(saved.mission, saved.header[F.stage]))
  ) {
    count = saved.count;
    if (saved.engine === js.name) engine = js;
    if ([0.5, 0.75, 1, 1.25, 1.5].includes(saved.scale)) scale = saved.scale;
    reset(engine.data, count);
    engine.data.set(saved.header);
    if (saved.mission) mission = saved.mission;
    else {
      // A checkpoint from the original three-carrier run resumes at its current carrier.
      const f = engine.data;
      mission.phase = f[F.transition] ? "clear" : "boss";
      mission.core = f[F.hp];
      mission.kit = (["optics", "focus", "blast"] as const).slice(0, f[F.stage]);
      mission.hits = 1;
    }
    view.wraith = mission.wraith;
    elite = mission.elite;
    loadBest();
    if (mission.phase === "refit") choose();
    else pause();
  }
  settings();
  for (const id of ["start", "bench", "config", "log"]) button(id).disabled = false;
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
