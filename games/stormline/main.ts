import wasm from "./engine.wasm";
import { createSim, type Simulation, type State } from "./sim.ts";
import {
  connect,
  createCode,
  difficultyOf,
  invite,
  roomPattern,
  type RoomInfo,
  type Session,
} from "./network.ts";
import { scene, weather } from "./scene.ts";
import { controls } from "./controls.ts";
import { grade, missions, record, save } from "./missions.ts";
import * as audio from "./sound.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
const write = (id: string, value: string) => {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
};
const digits = (n: number) => String(n).padStart(6, "0");
const overlay = el<HTMLDialogElement>("overlay");
const rain = weather(el("weather"));
const arena = scene(el("sea"));
const field = el("flight");
const input = controls(
  field,
  () => screen === "flight" && !overlay.open && !ending,
  pause,
);
const roomCode = el<HTMLInputElement>("code");
const seats = document.querySelectorAll<HTMLElement>("#seats span");
const hulls = document.querySelectorAll<HTMLElement>(".pilot");
const dash = btn("dash"),
  overload = btn("overload");
let screen = "home",
  mission = 0,
  side = 0,
  code = "",
  portrait = false,
  ending = 0;
let sim: Simulation | undefined,
  room: Session | undefined,
  info: RoomInfo | undefined,
  state: State | undefined;
let last = 0,
  accumulator = 0,
  peak = 1,
  overloads = 0,
  muted = false,
  menuFrame = 0;
try {
  muted = localStorage.getItem("stormline-muted") === "yes";
} catch {}

function resize() {
  if (screen !== "flight") return;
  const style = getComputedStyle(field);
  const width =
    field.clientWidth -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight);
  const height =
    field.clientHeight -
    parseFloat(style.paddingTop) -
    parseFloat(style.paddingBottom) -
    el("hud").offsetHeight -
    el("commands").offsetHeight;
  portrait = height > width;
  const x = portrait ? 720 : 1280,
    y = portrait ? 1280 : 720;
  const zoom = Math.min(width / x, height / y);
  const w = Math.max(1, Math.round(x * zoom)),
    h = Math.max(1, Math.round(y * zoom));
  el("arena").style.width = w + "px";
  el("arena").style.height = h + "px";
  arena.resize(w, h, portrait);
  if (state) arena.paint(state, state, side, mission, 0);
}
window.addEventListener("resize", resize);
function choose(index: number) {
  mission = (index + missions.length) % missions.length;
  const { name, rule } = missions[mission],
    { best, clear } = record(mission);
  write("mapName", "0" + (mission + 1) + " / " + name);
  write("rule", rule);
  write("record", digits(best) + (clear ? " · " + grade(mission, clear) : ""));
  write(
    "onlineInfo",
    "Invite a friend to " + name + ". Both pilots choose Ready to launch.",
  );
}
function show(page: string) {
  screen = page;
  document.body.classList.toggle("sub", page !== "home");
  for (const section of document.querySelectorAll("main section")) {
    (section as HTMLElement).hidden = section.id !== page;
    if (section.id === page) section.scrollTop = 0;
  }
  el("hangar").hidden = page === "flight";
  field.hidden = page !== "flight";
  if (overlay.open) overlay.close();
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  input.clear();
  resize();
}
function menu() {
  room?.close();
  room = info = sim = state = undefined;
  ending = 0;
  choose(mission);
  show("home");
}
function match(message = "") {
  room?.close();
  room = info = sim = state = undefined;
  ending = 0;
  write("error", message);
  show("match");
}
function soundLabel() {
  btn("sound")
    .querySelector("use")!
    .setAttribute("href", muted ? "#silent" : "#speaker");
  btn("sound").setAttribute(
    "aria-label",
    muted ? "Enable audio" : "Mute audio",
  );
  write("mute", muted ? "Enable audio" : "Mute audio");
}
function toggleSound() {
  muted = !muted;
  audio.enable(!muted);
  soundLabel();
  try {
    localStorage.setItem("stormline-muted", muted ? "yes" : "no");
  } catch {}
}
function pause() {
  if (screen !== "flight" || ending || overlay.open) return;
  input.clear();
  write("pauseTitle", room ? "Leave room?" : "Paused");
  write(
    "pauseNote",
    room
      ? "Combat continues while this menu is open. Leaving ends the flight for both pilots."
      : "Sweep the line through enemies. Dash to return red bullets. Fly close to revive your wingmate.",
  );
  write("exit", room ? "Leave room" : "End flight");
  overlay.showModal();
}
function launch() {
  side = info?.side ?? 0;
  state = undefined;
  peak = 1;
  overloads = accumulator = ending = 0;
  last = performance.now();
  arena.reset();
  audio.start();
  write("cyan", side === 0 ? "Cyan · You" : "Cyan");
  write("gold", side === 1 ? "Gold · You" : room ? "Gold" : "Gold · CPU");
  btn("pause").innerHTML = room
    ? '<svg><use href="#arrow"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="4"/></svg>';
  show("flight");
}
function solo() {
  try {
    sim = createSim(wasm, undefined, mission);
  } catch {
    match(
      "This browser could not start WebAssembly. Try an updated browser or join an online room.",
    );
    return;
  }
  launch();
}
function result(s: State) {
  const won = s.status === "won",
    best = save(mission, s.score, won);
  const rank = won ? grade(mission, s.score) : "";
  write(
    "outcome",
    missions[mission].name +
      "  /  " +
      (won ? "Rank " + rank : "Wave " + s.wave + " of 4"),
  );
  write("resultTitle", won ? "Leviathan down" : "Link lost");
  write("resultScore", digits(s.score) + (best ? " ★" : ""));
  write(
    "report",
    s.kills +
      " kills   ·   ×" +
      peak +
      " peak   ·   " +
      overloads +
      " overloads   ·   " +
      Math.floor(s.time) +
      "s",
  );
  const target = missions[mission].ranks.find((level) => level > s.score);
  const tip =
    overloads === 0
      ? "Spend your charge at 100% for four seconds of shields and amplified fire."
      : s.wave === 4
        ? "Cut through Leviathan, pull away, then sweep back for another burst."
        : "Keep moving together for faster charge. Dash across volleys to cut the bullets.";
  write(
    "advice",
    won
      ? target
        ? "Clear with " +
          target.toLocaleString("en-US") +
          " points for rank " +
          grade(mission, target) +
          ". Tether kills score double."
        : "Top rank earned. Choose another sea from the main menu."
      : tip,
  );
  ending = 0;
  show("results");
  rematchLabel();
}
function rematchLabel() {
  const voted = info?.ready[side] ?? false;
  btn("again").disabled = voted;
  write(
    "again",
    voted
      ? "Waiting for wingmate…"
      : room
        ? info?.ready[1 - side]
          ? "Accept rematch"
          : "Rematch"
        : "Fly again",
  );
}
function receive(update: RoomInfo) {
  info = update;
  if (info.status === "error") {
    if (screen === "results" || ending) {
      if (ending && state) result(state);
      write("advice", info.message);
      btn("again").disabled = false;
      write("again", "New room");
      room = undefined;
      return;
    }
    match(info.message);
    return;
  }
  if (info.status === "playing") {
    if (screen !== "flight") launch();
    return;
  }
  if (info.status === "ended") {
    if (screen === "results") rematchLabel();
    return;
  }
  const { ready, connected, side: seat } = info;
  write("roomCode", code);
  btn("copy").hidden = false;
  btn("ready").disabled = ready[seat];
  write("ready", ready[seat] ? "Ready ✓" : "Ready");
  seats.forEach((node, i) => {
    node.textContent =
      (i === seat ? "You · " : "") +
      (ready[i] ? "Ready" : connected[i] ? "Connected" : "Open seat");
  });
  write(
    "status",
    !connected[1]
      ? "Share this code or link with a friend."
      : ready[seat]
        ? "Waiting for your wingmate…"
        : "Choose Ready when you’re set to fly.",
  );
}
function enter(id: string, host = false) {
  if (!roomPattern.test(id)) {
    match("Enter the six characters on your friend’s screen.");
    return;
  }
  code = id;
  choose(difficultyOf(id));
  write("roomCode", "······");
  write("location", missions[mission].name + " / " + missions[mission].rule);
  write("status", "Connecting…");
  btn("copy").hidden = true;
  btn("copy").querySelector("span")!.textContent = "Copy invite link";
  btn("ready").disabled = true;
  write("ready", "Ready");
  seats.forEach((node) => (node.textContent = "—"));
  show("room");
  room = connect(id, host, receive);
}
function hint(s: State) {
  if (!s.pilots[side].hp) return "Drift toward your wingmate for rescue";
  if (!s.pilots[1 - side].hp)
    return "Revive your wingmate inside the green ring";
  if (s.overload > 0) return "Shields up · Sweep your line through enemies";
  if (s.charge >= 100) return "Overload ready · Clear all red bullets";
  if (s.time < 5)
    return portrait || matchMedia("(pointer: coarse)").matches
      ? "Drag to steer · Cut enemies with the line"
      : "WASD / arrows / drag to steer · Slice with the line";
  if (s.wave === 4) return "Cross Leviathan repeatedly for extra damage";
  if (s.time < 11 || s.waveTime % 12 < 4)
    return "Dash to sling red bullets back at enemies";
  if (s.waveTime % 12 < 8) return "Keep both ships moving for faster charge";
  return "Tether kills score double";
}
function hud(s: State) {
  for (const [i, p] of s.pilots.entries()) {
    hulls[i].style.setProperty("--hp", p.hp * 20 + "%");
    hulls[i].setAttribute("aria-label", p.hp + " hull points");
  }
  write("score", digits(s.score));
  write("wave", "Wave 0" + s.wave + " / 04");
  write("combo", s.combo > 1 ? "×" + s.combo : "");
  write("hint", hint(s));
  const local = s.pilots[side];
  dash.classList.toggle("ready", local.cooldown === 0 && local.hp > 0);
  dash.style.setProperty("--fill", 100 - local.cooldown * 50 + "%");
  dash.querySelector("span")!.textContent = local.cooldown
    ? local.cooldown.toFixed(1) + "s"
    : "Dash";
  overload.classList.toggle("ready", s.charge >= 100 || s.overload > 0);
  overload.style.setProperty(
    "--fill",
    (s.overload ? s.overload * 25 : s.charge) + "%",
  );
  overload.querySelector("span")!.textContent =
    "Overload " +
    (s.overload ? s.overload.toFixed(1) + "s" : Math.floor(s.charge) + "%");
  const boss = s.enemies.find((e) => e.kind === 4);
  el("boss").hidden = !boss;
  if (boss)
    el("boss").style.setProperty("--life", (boss.hp / boss.maxHp) * 100 + "%");
  const announcement = el("announcement");
  announcement.hidden = s.waveTime > 1.75 || s.status !== "playing";
  if (!announcement.hidden) {
    announcement.dataset.id = s.wave === 4 ? "Final wave" : "Wave 0" + s.wave;
    write(
      "announcement",
      [missions[mission].name, "Crossfire", "Iron tide", "Leviathan"][
        s.wave - 1
      ],
    );
  }
}
function play(elapsed: number) {
  if (overlay.open && !room) return;
  let next = state;
  if (!ending) {
    if (room) {
      room.input(input.read(portrait));
      next = room.sample() ?? undefined;
    } else if (sim) {
      accumulator += Math.min(0.12, elapsed);
      while (accumulator >= 1 / 60) {
        sim.advance(input.read(portrait));
        accumulator -= 1 / 60;
      }
      next = sim.read();
    }
  }
  if (!next) return;
  if (next.status !== "playing" && !ending) {
    ending = next.status === "won" ? 1.25 : 0.72;
    if (overlay.open) overlay.close();
  }
  peak = Math.max(peak, next.combo);
  if (next.overload && !state?.overload) overloads++;
  audio.score(next, state, side);
  arena.paint(next, state, side, mission, elapsed);
  if (!state || next.time !== state.time) hud(next);
  state = next;
  if (ending > 0) {
    ending -= elapsed;
    if (ending <= 0) result(next);
  }
}
function frame(now: number) {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (screen === "flight") play(elapsed);
  else if (now - menuFrame > 32) {
    rain(now);
    menuFrame = now;
  }
  requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    last = performance.now();
    return;
  }
  input.clear();
  if (!room) pause();
});
window.addEventListener("pagehide", () => room?.close());
document.addEventListener(
  "click",
  (event) => {
    if (
      (event.target as Element).closest("button") &&
      screen !== "flight" &&
      !muted
    ) {
      audio.enable(true);
      audio.click();
    }
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (screen === "flight" && overlay.open && e.code === "KeyP" && !e.repeat) {
    overlay.close();
    return;
  }
  if (screen !== "flight" && e.key === "Escape") menu();
});
for (const back of document.querySelectorAll<HTMLButtonElement>(".back"))
  back.onclick = menu;
btn("sound").onclick = btn("mute").onclick = toggleSound;
btn("fullscreen").hidden = !document.fullscreenEnabled;
btn("fullscreen").onclick = () =>
  void (
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  ).catch(() => {});
btn("pause").onclick = pause;
btn("resume").onclick = () => overlay.close();
overlay.onclose = () => {
  btn("pause").blur();
  input.clear();
};
btn("prev").onclick = () => choose(mission - 1);
btn("nextMap").onclick = () => choose(mission + 1);
btn("solo").onclick = solo;
btn("help").onclick = () => show("guide");
btn("online").onclick = () => match();
btn("host").onclick = () => enter(createCode(mission), true);
el<HTMLFormElement>("join").onsubmit = (event) => {
  event.preventDefault();
  enter(roomCode.value.trim().toUpperCase());
};
btn("ready").onclick = () => room?.ready();
btn("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(invite(code));
    btn("copy").querySelector("span")!.textContent = "Invite copied";
  } catch {
    write(
      "status",
      "Send code " +
        code +
        " to your friend. They can enter it under Play online.",
    );
  }
};
btn("again").onclick = () => {
  if (room) room.ready();
  else if (info?.status === "error") {
    info = undefined;
    match();
  } else solo();
};
choose(0);
soundLabel();
const url = new URL(location.href);
if (url.searchParams.has("room")) {
  const id = url.searchParams.get("room")!.toUpperCase();
  url.searchParams.delete("room");
  history.replaceState(null, "", url);
  enter(id);
}
requestAnimationFrame(frame);
