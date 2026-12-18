import wasm from "./engine.wasm";
import { createSim, type Simulation, type State } from "./sim.ts";
import {
  connect,
  createCode,
  difficultyOf,
  invite,
  roomPattern,
  findMatch,
  dailyMission,
  type RoomInfo,
  type Session,
} from "./network.ts";
import { scene, weather, preview } from "./scene.ts";
import { patrol, finishPatrol } from "./patrol.ts";
import { controls } from "./controls.ts";
import {
  grade,
  missions,
  record,
  save,
  objective,
  instruction,
  kits,
  earned,
  preference,
  remember,
  lastMission,
  chapterIndex,
  lastChapter,
  stormStart,
  unlocked,
} from "./missions.ts";
import { alerts, bosses, chapters, tasks } from "./story.ts";
import { comms, silence, speak, voices } from "./radio.ts";
import {
  chart,
  medals,
  updateKits,
  hangar,
  loadout,
  outfit,
  epilogue,
  endingLabels,
} from "./chart.ts";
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
  patrolStart = 0,
  expires = 0,
  searching = false,
  arcade = 0,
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
  mission = index;
  if (index < 3) arcade = index;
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
  silence();
  if (outfit.open) outfit.close();
  if (epilogue.open) epilogue.close();
  screen = page;
  el("panorama").hidden = page !== "chart";
  document.body.classList.toggle("mapping", page === "chart");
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
function reset() {
  searching = false;
  expires = 0;
  room?.close();
  room = info = sim = state = undefined;
  ending = 0;
  updateKits();
}
function briefing(index: number) {
  reset();
  choose(index);
  show("chart");
  chart(index, briefing);
}
function menu() {
  if (screen === "queue" || (screen === "room" && searching)) {
    choose(arcade);
    return match();
  }
  if (mission >= 3 && screen !== "chart") return briefing(mission);
  reset();
  choose(arcade);
  show("home");
}
function match(message = "") {
  reset();
  el("patrol").hidden = mission >= 3;
  btn("host").classList.toggle("primary", mission >= 3);
  if (mission < 3) patrolCard();
  write("error", message);
  show("match");
  if (message) el("error").scrollIntoView({ block: "nearest" });
}
function patrolCard() {
  const { mission: id, streak, best } = patrol();
  write("today", missions[id].name);
  preview(el("dailyTarget"), 6 + chapters[id - 3].boss);
  write(
    "streak",
    streak + " day streak" + (best ? "   ·   " + digits(best) + "  ✓" : ""),
  );
}
function dailySolo() {
  reset();
  choose(dailyMission());
  solo();
}
function queue() {
  reset();
  searching = true;
  choose(dailyMission());
  show("queue");
  preview(el("queueIcon"), 12 + loadout[0]);
  write("dispatchName", missions[mission].name);
  write("progress", "Contacting dispatch…");
  write("tip", tasks[chapters[mission - 3].tasks[0]][1] + ".");
  btn("tryAgain").hidden = true;
  el("radar").classList.remove("stopped");
  room = findMatch(
    loadout[0],
    (q) => {
      choose(q.mission);
      write("dispatchName", missions[mission].name);
      write("tip", tasks[chapters[mission - 3].tasks[0]][1] + ".");
      expires = q.status === "waiting" ? q.expires : 0;
      if (!expires) write("progress", "Pilot found. Joining flight…");
    },
    receive,
  );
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
  voices(!muted);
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
      : (mission >= 3 && state
          ? instruction(state) + ". "
          : "Sweep the line through enemies. ") +
          "Dash to return red bullets. Fly close to revive your wingmate.",
  );
  write("exit", room ? "Leave room" : "End flight");
  overlay.showModal();
}
function launch() {
  patrolStart = Date.now();
  side = info?.side ?? 0;
  state = undefined;
  peak = 1;
  overloads = accumulator = ending = 0;
  last = performance.now();
  arena.reset(preference("trail", 0, unlocked().length - 1));
  audio.start();
  if (mission >= 3) remember("chapter", mission);
  write("cyan", side === 0 ? "Cyan · You" : "Cyan");
  write("gold", side === 1 ? "Gold · You" : room ? "Gold" : "Gold · CPU");
  btn("pause").innerHTML = room
    ? '<svg><use href="#arrow"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="4"/></svg>';
  show("flight");
}
function solo() {
  try {
    sim = createSim(wasm, undefined, mission, loadout[0], loadout[1]);
  } catch {
    match(
      "This browser could not start WebAssembly. Try an updated browser or join an online room.",
    );
    return;
  }
  launch();
}
function result(s: State) {
  const before = unlocked().length;
  const won = s.status === "won",
    best = save(mission, s);
  const rewards = unlocked();
  el("reward").hidden = before === rewards.length;
  if (rewards.length > before)
    write("reward", "Contrail unlocked  /  " + rewards.at(-1)!.name);
  const chapter = chapters[chapterIndex(mission)];
  const advance = won && chapter && !lastChapter(mission);
  const finale = won && lastChapter(mission);
  if (advance) remember("chapter", mission + 1);
  const rank = won ? grade(mission, s.score) : "";
  write(
    "outcome",
    missions[mission].name +
      "  /  " +
      (won ? "Rank " + rank : "Wave " + s.wave + " of 4"),
  );
  write(
    "resultTitle",
    won
      ? bosses[chapter?.boss ?? 0] + " down"
      : s.integrity <= 0
        ? "Breach"
        : s.remaining === 0 &&
            (s.objective === "light" || s.objective === "reflect")
          ? "Time’s up"
          : "Link lost",
  );
  write("resultScore", digits(s.score) + (best ? " ★" : ""));
  const daily = won && mission === dailyMission(patrolStart);
  el("dailyResult").hidden = !daily;
  if (daily) {
    const { streak } = finishPatrol(patrolStart, s.score);
    write("dailyResult", "Daily patrol complete  /  " + streak + " day streak");
  }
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
        : "Top rank earned."
      : chapter
        ? instruction(s) +
          ". " +
          (s.objective === "light"
            ? "Partial charge stays when the wire slips off."
            : s.objective === "intercept"
              ? "Four escapes end the flight."
              : s.objective === "reflect"
                ? "Hold off on Overload until after you dash."
                : s.wave === 4
                  ? "Revive each other inside the green ring."
                  : tip)
        : tip,
  );
  btn("advance").hidden = !advance;
  el("choices").hidden = !finale;
  btn("again").classList.toggle("primary", !advance && !finale);
  el("transmission").hidden = !chapter;
  el("medals").hidden = !chapter || !won;
  write("returnLabel", chapter ? "Chapter select" : "Main menu");
  ending = 0;
  show("results");
  if (chapter) {
    if (won) medals("medals", earned(mission, s));
    speak(el("transmission"), [won ? chapter.victory : alerts.loss]);
    if (finale) endingLabels();
  }
  rematchLabel();
}
function rematchLabel() {
  const voted = Boolean(room && info?.ready[side]);
  const other = Boolean(room && info?.ready[1 - side]);
  const onward = info?.next[side];
  const partner = info?.next[1 - side];
  btn("again").disabled = voted && !onward;
  btn("advance").disabled = voted && !!onward;
  write(
    "again",
    room
      ? voted && !onward
        ? "Rematch ✓"
        : other && !partner
          ? "Accept rematch"
          : "Rematch"
      : "Fly again",
  );
  write("advance", voted && onward ? "Next chapter ✓" : "Next chapter");
  write(
    "vote",
    other
      ? "Wingmate chose " + (partner ? "next chapter" : "rematch")
      : voted
        ? "Waiting for wingmate…"
        : "",
  );
  updateKits(voted);
}
function receive(update: RoomInfo) {
  info = update;
  if (info.status === "error") {
    if (screen === "results" || ending) {
      if (ending && state) result(state);
      write("advice", info.message);
      room = undefined;
      rematchLabel();
      write("again", "New room");
      return;
    }
    if (searching) {
      const reason = info.message;
      reset();
      show("queue");
      write("progress", reason);
      el("radar").classList.add("stopped");
      btn("tryAgain").hidden = false;
    } else match(info.message);
    return;
  }
  if (info.mission !== mission) choose(info.mission);
  if (info.status === "playing") {
    if (screen !== "flight") launch();
    return;
  }
  if (info.status === "ended") {
    if (screen === "results") rematchLabel();
    return;
  }
  const { ready, connected, side: seat } = info;
  if (searching && screen === "queue") {
    expires = 0;
    show("room");
    write("location", "Daily patrol / " + missions[mission].name);
    if (!muted) audio.click();
  }
  updateKits(ready[seat]);
  write("roomCode", searching ? "Pilot found" : code);
  btn("copy").hidden = searching;
  btn("ready").disabled = ready[seat];
  write("ready", ready[seat] ? "Ready ✓" : "Ready");
  seats.forEach((node, i) => {
    node.textContent =
      (connected[i] ? kits[info!.kits[i]].name + " · " : "") +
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
  updateKits(true);
  room = connect(id, host, receive, loadout[0]);
}
function hint(s: State) {
  if (!s.pilots[side].hp) return "Drift toward your wingmate for rescue";
  if (!s.pilots[1 - side].hp)
    return "Revive your wingmate inside the green ring";
  if (s.overload > 0) return "Shields up · Sweep your line through enemies";
  if (s.charge >= 100) return "Overload ready · Clear all red bullets";
  if (mission >= 3) return instruction(s);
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
  write(
    "wave",
    (mission >= stormStart ? "Storm " : "Wave 0") + s.wave + " / 04",
  );
  write("combo", s.combo > 1 ? "×" + s.combo : "");
  const caption = comms(s, state);
  const prompt = objective(s);
  write(
    "hint",
    caption ||
      (s.paired
        ? "Twin surge · Tether amplified"
        : mission >= stormStart &&
            s.waveTime > 6 &&
            s.waveTime < 12 &&
            s.pilots.every((p) => p.hp)
          ? "Dash together within 0.6s for a stronger tether"
          : hint(s)),
  );
  el("hint").classList.toggle("talking", !!caption);
  el("objective").hidden = !prompt;
  if (prompt) {
    write("objective", prompt);
    el("objective").classList.toggle(
      "danger",
      s.integrity < 35 || (s.remaining > 0 && s.remaining <= 10),
    );
  }
  const local = s.pilots[side];
  dash.classList.toggle("ready", local.cooldown === 0 && local.hp > 0);
  dash.style.setProperty(
    "--fill",
    100 - (local.cooldown * 100) / (local.kit === 1 ? 1.1 : 2) + "%",
  );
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
  if (boss) {
    write(
      "bossName",
      bosses[boss.boss] +
        (boss.mini
          ? "  ·  Vanguard"
          : boss.boss
            ? "  /  " +
              (3 - Math.min(2, Math.floor((3 * boss.hp) / boss.maxHp)))
            : ""),
    );
    el("boss").style.setProperty("--life", (boss.hp / boss.maxHp) * 100 + "%");
  }
  const announcement = el("announcement");
  announcement.hidden = s.waveTime > 1.75 || s.status !== "playing";
  if (!announcement.hidden) {
    announcement.dataset.id = s.wave === 4 ? "Final wave" : "Wave 0" + s.wave;
    write(
      "announcement",
      mission >= 3
        ? boss
          ? bosses[boss.boss]
          : tasks[s.objective][0]
        : [missions[mission].name, "Crossfire", "Iron tide", "Leviathan"][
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
    if (screen === "queue" && expires) {
      const left = Math.max(0, Math.ceil((expires - Date.now()) / 1000));
      write("progress", "Looking for a wingmate… " + left + "s");
    }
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
  if (e.defaultPrevented || outfit.open || epilogue.open) return;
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
btn("prev").onclick = () => choose((mission + 2) % 3);
btn("nextMap").onclick = () => choose((mission + 1) % 3);
btn("campaign").onclick = () => briefing(preference("chapter", 3, lastMission));
btn("fly").onclick = solo;
btn("coop").onclick = () => match();
for (const button of document.querySelectorAll<HTMLButtonElement>(".kit"))
  button.onclick = () => hangar(Boolean(room), (kit) => room?.kit(kit));
btn("solo").onclick = solo;
btn("help").onclick = () => show("guide");
btn("online").onclick = () => match();
btn("find").onclick = btn("tryAgain").onclick = queue;
btn("practice").onclick = btn("substitute").onclick = dailySolo;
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
btn("advance").onclick = () => {
  if (room) room.ready(true);
  else briefing(mission + 1);
};
choose(0);
updateKits();
voices(!muted);
soundLabel();
const url = new URL(location.href);
if (url.searchParams.has("room")) {
  const id = url.searchParams.get("room")!.toUpperCase();
  url.searchParams.delete("room");
  history.replaceState(null, "", url);
  enter(id);
}
requestAnimationFrame(frame);
