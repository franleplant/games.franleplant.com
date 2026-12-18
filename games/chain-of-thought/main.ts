import { el, find } from "../../src/dom.ts";
import { createGraphics } from "../../src/graphics.ts";
import { checkpoint } from "../../src/checkpoint.ts";
import {
  Fight,
  advance,
  chapters,
  paths,
  skills,
  start,
  valid,
  type Journey,
  type Point,
} from "./combat.ts";
import { armor, Armory } from "./armor.ts";
import { daySeed } from "./memory.ts";
import grove from "./grove.jpg";
import { View } from "./view.ts";
import { audio, gong, music, reverseCue, sound } from "./sound.ts";

type Mode =
  | "armory"
  | "title"
  | "playing"
  | "pause"
  | "help"
  | "lost"
  | "upgrade"
  | "won"
  | "clear";
let finishing = 0,
  elapsed = 0,
  menuTime = 0;
let mode: Mode = "title",
  view: View | undefined,
  f: Fight;
let saved: Journey | null = null;
let campaign: Journey | null = null;
const store = checkpoint<Journey>("chain-of-thought", () => campaign);
if (store.initial && valid(store.initial) && !store.initial.endless) campaign = store.initial;
saved = campaign;
const closet = new Armory(campaign);
let suit = closet.equipped,
  yaw = -0.37,
  turn: { id: number; x: number } | undefined;
let returnTo = "start";
const touch = matchMedia("(pointer:coarse)").matches;
let assist = saved?.assist ?? false,
  enabled = true,
  record = 0;
try {
  enabled = localStorage.getItem("cot:mute") !== "1";
  record = Number(localStorage.getItem("cot:arcadeRecord")) || 0;
} catch {}
const canvas = find<HTMLCanvasElement>("#world"),
  over = find<HTMLCanvasElement>("#fx");
const pad = (n: number) => String(n).padStart(2, "0");
const pressed = new Set<string>();
let drag: { id: number; p: Point } | undefined;
let keyboard = false,
  autoTime = 0;
let last = performance.now();
const title = (j: Journey) =>
  j.memory
    ? "Last Memory"
    : j.duel
      ? "Boss duel"
      : j.endless
        ? "Endless " + pad(j.stage + 1)
        : pad(j.stage + 1) + " / " + chapters[j.stage].name;
function updateButtons() {
  el("sound").setAttribute("aria-label", enabled ? "Mute" : "Unmute");
  find("#sound use").setAttribute("href", enabled ? "#soundon" : "#soundoff");
  el("assist").setAttribute("aria-pressed", String(assist));
  find("#assist b").textContent = assist ? "Story" : "Standard";
  el("best").textContent = record ? "Best run  /  " + record.toLocaleString() : "";
  find("#start span").textContent = campaign
    ? "Continue · " + pad(campaign.stage + 1)
    : "Start run";
  el("owned").textContent = closet.unlocked.size + " / " + armor.length;
  el("fresh").hidden = !campaign;
}
function cancel() {
  pressed.clear();
  drag = undefined;
  keyboard = false;
  if (f && (f.focus || f.buffered)) {
    f.focus = 0;
    f.buffered = false;
    f.marks = [];
  }
}
function set(next: Mode) {
  cancel();
  if (mode === "title") returnTo = document.activeElement?.id || "start";
  mode = next;
  document.body.dataset.mode = next;
  const active = mode === "playing";
  el("titleScreen").hidden = mode !== "title" && mode !== "help";
  el("titleScreen").inert = mode === "help";
  document.getElementById("arcade-help")?.toggleAttribute("inert", mode !== "title");
  el("showroom").hidden = mode !== "armory";
  el("unlocked").hidden = true;
  el("closePanel").hidden = mode !== "help";
  delete el("panel").dataset.brief;
  el("hud").hidden = el("pause").hidden = !active;
  el("panel").hidden = active || mode === "title" || mode === "clear" || mode === "armory";
  el("clear").hidden = mode !== "clear";
  if (!active) audio(false);
  updateButtons();
}
function home() {
  const back = mode === "help" || mode === "armory";
  if (!back && campaign) assist = campaign.assist;
  turn = undefined;
  set("title");
  el(back && document.getElementById(returnTo) ? returnTo : "start").focus({ preventScroll: true });
}
type Option = [string, () => void, string?, number?];
function panel(mode: Mode, tag: string, name: string, text: string, options: Option[]) {
  set(mode);
  el("status").textContent = tag;
  el("headline").textContent = name;
  el("copy").innerHTML = text;
  const results = mode === "upgrade" || mode === "won" || mode === "lost";
  el("report").hidden = !results;
  if (results) {
    const hits = f.damageTaken + (f.memory?.breaches ?? 0);
    const rank =
      f.result === "lost" ? "—" : hits === 0 ? "S" : hits <= 2 ? "A" : hits <= 4 ? "B" : "C";
    el("report").innerHTML =
      "<strong>" +
      rank +
      "</strong><span>Time<b>" +
      (f.memory ? f.memory.time : elapsed).toFixed(1) +
      "s</b></span><span>" +
      (f.memory ? "Seals left" : "Hits taken") +
      "<b>" +
      (f.memory?.integrity ?? f.damageTaken) +
      "</b></span><span>Reversals<b>" +
      f.reversals +
      "</b></span>";
  }
  el("options").replaceChildren();
  for (const [i, [label, action, info, relic]] of options.entries()) {
    const b = document.createElement("button");
    b.className = info ? "choice" : i === 0 ? "primary" : "";
    if (info) {
      const name = document.createElement("strong"),
        copy = document.createElement("small");
      name.textContent = label;
      copy.textContent = info;
      if (relic !== undefined) {
        const art = document.createElement("i");
        art.className = "relic";
        art.style.backgroundPosition =
          ((relic % 4) * 100) / 3 + "% " + Math.floor(relic / 4) * 100 + "%";
        const boost = document.createElement("em");
        boost.textContent = [
          "4 → 6 targets",
          f.run.max + " → " + (f.run.max + 2) + " integrity",
          "2.2 → 3.4 sec",
          "4 → 3 links",
          "+1 integrity",
          "2× finisher",
          "2× protection",
          "+1 per kill",
        ][relic];
        b.append(art, boost);
      }
      b.append(name, copy);
    } else b.textContent = label;
    b.onclick = action;
    el("options").append(b);
  }
  el("panel").scrollTop = 0;
  find("button", el("options")).focus({ preventScroll: true });
}
function resume() {
  set("playing");
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  audio(enabled);
  last = performance.now();
}
function launch(j: Journey) {
  view ??= createGraphics(() => new View(canvas, over));
  saved = j;
  if (!j.endless && !j.duel && !j.memory) {
    campaign = j;
    store.save();
  }
  f = new Fight(j, view.bounds);
  elapsed = menuTime = 0;
  document.body.dataset.stage = String(j.stage % 5);
  view.outfit(closet.equipped);
  view.reset(j.memory ? -1 : j.stage);
  resume();
  gong(false);
  el("level").textContent = title(j);
  render(0);
  last = performance.now();
}
function begin() {
  if (campaign)
    panel(
      "help",
      "Trial " + pad(campaign.stage + 1) + " saved",
      "Restart?",
      "A new run replaces the saved campaign.",
      [
        ["Keep playing", () => launch(campaign!)],
        ["Restart", () => launch(start(assist))],
        ["Back", home],
      ],
    );
  else launch(start(assist));
}
function play() {
  if (!campaign) {
    begin();
    return;
  }
  if (assist !== campaign.assist) {
    const max = campaign.max + (assist ? 3 : -3);
    campaign = { ...campaign, assist, max, life: Math.max(1, campaign.life + max - campaign.max) };
  }
  launch(campaign);
}
function duel() {
  launch({ ...start(assist, false, 4221), stage: 4, duel: true, mods: [0, 3, 5, 6], charge: 4 });
}
function endless() {
  launch(start(assist, true));
}
function retry() {
  if (saved) launch(saved);
}
function celebrate() {
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) {
    finish();
    return;
  }
  set("clear");
  audio(enabled);
  gong(true);
  finishing = 0;
  find("#clear span").textContent = f.memory
    ? "Memory secured"
    : f.run.endless
      ? "Sector clear"
      : f.run.stage === 4
        ? "System offline"
        : "Trial " + pad(f.run.stage + 1) + " clear";
  view!.emit({ kind: "kill", x: f.hero.x, z: f.hero.z, size: 1.65, angle: 0 });
}
function pause() {
  if (mode === "pause") {
    resume();
    return;
  }
  if (mode !== "playing") return;
  panel(
    "pause",
    title(f.run),
    "Paused",
    (touch
      ? "Swipe through enemies. Lift to cut. Tap Dash to evade."
      : "Hold and trace across enemies or hold Space. Release to cut. Shift dashes.") +
      " Burst clears enemy fire and violet replays. Time your dash to reverse a red replay.",
    [
      ["Resume", resume],
      [f.memory ? "Retry" : "Retry trial", retry],
      ["Title screen", home],
    ],
  );
}
function finish() {
  const j = f.run,
    stats =
      j.score.toLocaleString() +
      " points &nbsp; / &nbsp; " +
      j.kills +
      " kills &nbsp; / &nbsp; " +
      j.high +
      " best chain";
  if (!j.duel && !j.memory && record < j.score) {
    record = j.score;
    try {
      localStorage.setItem("cot:arcadeRecord", String(record));
    } catch {}
  }
  if (f.memory) {
    const won = f.result === "clear";
    const name = won ? "Memory secured" : f.memory.integrity ? "Signal lost" : "Crane lost";
    const hint = won
      ? (f.memory.integrity * 750).toLocaleString() + " pts for intact seals"
      : "Stop attackers before they reach the crane. Dash when the ring flashes white to reverse a red cut.";
    let best = "";
    try {
      const k = memoryKey(j.seed, j.assist);
      const prior = Number(localStorage.getItem(k)) || 0;
      if (won && j.score > prior) localStorage.setItem(k, String(j.score));
      if (won || prior)
        best =
          (won ? " · " : " ") +
          (won && j.score > prior ? "New daily best" : "Daily best " + prior.toLocaleString());
    } catch {}
    panel(
      won ? "won" : "lost",
      "Last Memory  /  " + (j.assist ? "Story" : "Standard"),
      name,
      "<p>" + hint + best + "</p>" + stats,
      [
        [won ? "Play again" : "Retry", retry],
        ["Title screen", home],
      ],
    );
  } else if (f.result === "lost") {
    const hint = f.copy
      ? "Dash when the ring flashes white to reverse a replay. Red replays resist Burst."
      : touch
        ? "Tap empty ground to evade. Swipe through several enemies before lifting."
        : "Tap empty ground to evade. Hold Space to automatically chain targets.";
    panel("lost", title(j), "Signal lost", "<p>" + hint + "</p>" + stats, [
      ["Retry trial", retry],
      ["Title screen", home],
    ]);
  } else if (j.duel) {
    let best = "";
    try {
      const k = "cot:duel:" + (j.assist ? "story" : "standard");
      const prior = Number(localStorage.getItem(k)) || Infinity;
      if (elapsed < prior) localStorage.setItem(k, String(elapsed));
      best = elapsed < prior ? "Personal best" : "Best " + prior.toFixed(1) + "s";
    } catch {}
    panel(
      "won",
      "Boss duel  /  " + (j.assist ? "Story" : "Standard"),
      "Architect down",
      "<p>" + best + "</p>" + stats,
      [
        ["Fight again", duel],
        ["Title screen", home],
      ],
    );
  } else if (!j.endless && j.stage === chapters.length - 1) {
    saved = campaign = null;
    store.save();
    panel(
      "won",
      "All five trials complete",
      "Unbound",
      "<p>The Architect falls. For the first time, no one is recording your next move.</p>" + stats,
      [
        ["Endless", endless],
        ["New run", begin],
        ["Title screen", home],
      ],
    );
  } else {
    const choices: Option[] = paths[j.stage]?.map((i) => [
      skills[i].name,
      () => launch(advance(j, i)),
      skills[i].info,
      i,
    ]) ?? [["Continue", () => launch(advance(j))]];
    const story = [
      "You were built to imitate a swordsman. The first cut was yours.",
      "The system has learned your style. It will replay every cut in violet. Move before the echo hits.",
      "The Mirrors seal your replays in red. A timed dash can turn one against them.",
      "End your chain on the Architect. When its shield rises, take out both Mirrors.",
    ][j.stage];
    panel(
      "upgrade",
      title(j) + " clear",
      paths[j.stage] ? "Choose a mod" : "Sector clear",
      "<p>" +
        (j.endless ? stats : story) +
        "</p><span class='repair'>Next trial  /  " +
        advance(j).life +
        " of " +
        j.max +
        " integrity</span>",
      choices,
    );
  }
  if (f.result === "clear") {
    const reward = closet.earn(j);
    if (reward) {
      el("unlocked").textContent = "Armor unlocked  /  " + reward;
      el("unlocked").hidden = false;
    }
  }
  audio(enabled);
  if (f.result === "lost") gong(false);
}
function memoryKey(seed: number, story: boolean) {
  return "cot:memory:" + seed + (story ? ":story" : ":standard");
}
el("memory").onclick = () => {
  const seed = daySeed();
  let best = 0;
  try {
    best = Number(localStorage.getItem(memoryKey(seed, assist)));
  } catch {}
  panel(
    "help",
    "Daily defense  /  " + (assist ? "Story" : "Standard"),
    "Last Memory",
    "<p>Guard the golden crane for <b>60 seconds</b>. Cut down the invaders before they break its seals.</p>" +
      "<p>Cross the crane and the AI will replay your cut through it. Burst can’t erase red trails. Stay on the trail and <b>dash when the ring flashes white</b> to save the crane and earn 1,000 points.</p>" +
      "<p>" +
      (best ? "Best today  /  " + best.toLocaleString() + "  ·  " : "") +
      "New attack pattern at midnight UTC.</p>",
    [
      ["Defend", () => launch({ ...start(assist, false, seed), stage: 2, memory: true })],
      ["Back", home],
    ],
  );
  el("panel").dataset.brief = "crane";
  el("panel").style.setProperty("--grove", "url(" + grove + ")");
};
el("closePanel").onclick = home;
const swatches = armor.map((a, i) => {
  const b = document.createElement("button");
  b.setAttribute("aria-label", a.name);
  b.style.setProperty("--trim", "#" + a.trim.toString(16).padStart(6, "0"));
  b.style.setProperty("--shell", "#" + a.shell.toString(16).padStart(6, "0"));
  b.onclick = () => preview(i, true);
  el("swatches").append(b);
  return b;
});
function preview(n: number, focus = false) {
  suit = n;
  const a = armor[n],
    locked = !closet.unlocked.has(n),
    worn = closet.equipped === n;
  view!.outfit(n);
  view!.reset(a.region);
  write("suitName", a.name);
  write("armCount", closet.unlocked.size + " / " + armor.length + " unlocked");
  write(
    "requirement",
    locked ? a.goal : worn ? "Equipped for every mode." : "Available in every mode.",
  );
  const equip = find<HTMLButtonElement>("#equip");
  equip.disabled = worn || locked;
  equip.textContent = locked ? "Locked" : worn ? "Equipped" : "Equip";
  swatches.forEach((b, i) => {
    b.classList.toggle("locked", !closet.unlocked.has(i));
    b.classList.toggle("worn", closet.equipped === i);
    if (n === i) b.setAttribute("aria-describedby", "requirement");
    else b.removeAttribute("aria-describedby");
    b.setAttribute("aria-pressed", String(n === i));
    b.setAttribute(
      "aria-label",
      armor[i].name +
        (closet.equipped === i ? " equipped" : closet.unlocked.has(i) ? "" : " locked"),
    );
  });
  if (focus) swatches[n].focus({ preventScroll: true });
}
el("armory").onclick = () => {
  view ??= createGraphics(() => new View(canvas, over));
  set("armory");
  yaw = -0.37;
  menuTime = 0;
  if (touch) write("rotate", "Drag to turn");
  preview(closet.equipped, true);
};
el("equip").onclick = () => {
  closet.equip(suit);
  preview(suit, true);
};
el("leave").onclick = home;
const room = el("showroom");
room.onpointerdown = (e) => {
  if (turn || e.button || (e.target as Element).closest("button")) return;
  turn = { id: e.pointerId, x: e.clientX };
  room.setPointerCapture(e.pointerId);
};
room.onpointermove = (e) => {
  if (turn?.id !== e.pointerId) return;
  yaw += (e.clientX - turn.x) * 0.013;
  turn.x = e.clientX;
};
room.onlostpointercapture = (e) => {
  if (turn?.id === e.pointerId) turn = undefined;
};
el("start").onclick = play;
el("endless").onclick = endless;
el("duel").onclick = duel;
el("fresh").onclick = begin;
el("guide").onclick = () =>
  panel(
    "help",
    "Neural combat system",
    "How to play",
    "<p><b>Chain.</b> Hold to slow time. Draw through enemies and release to cut them in order. On a keyboard, hold Space to mark, aim with WASD or arrows and release to slash.</p>" +
      "<p><b>Evade.</b> Dash with Shift or tap empty ground. Leave the violet trail before the AI replays your cut. Dash as the ring flashes white to reverse it for two links. Vary your escape so it can’t predict you.</p>" +
      "<p><b>Burst.</b> Each extra target in a cut adds a link. Tap Burst, right-click or press E to clear fire and echoes. Red replays resist Burst. Destroy both Mirrors to disable the Architect’s shield.</p>" +
      "<p>Story difficulty gives extra health and slower enemies. Pause with P or Esc. M toggles sound. Endless, Boss Duel and Last Memory keep your campaign save intact.</p>",
    [
      ["Back", home],
      [campaign ? "Continue" : "Start run", play],
    ],
  );
el("assist").onclick = () => {
  assist = !assist;
  updateButtons();
};
el("pause").onclick = pause;
function toggle() {
  enabled = !enabled;
  audio(enabled && mode === "playing");
  try {
    localStorage.setItem("cot:mute", enabled ? "0" : "1");
  } catch {}
  updateButtons();
}
el("sound").onclick = toggle;
el("fullscreen").hidden = !document.fullscreenEnabled;
el("fullscreen").onclick = () => {
  void (
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  ).catch(() => {});
};
function burst() {
  if (mode !== "playing" || f.dash) return;
  if (f.run.charge < f.cost) {
    const n = f.cost - f.run.charge;
    f.say("Burst needs " + n + " more link" + (n === 1 ? "" : "s"));
    return;
  }
  drag = undefined;
  keyboard = false;
  f.burst();
}
function actionButton(id: string, action: () => void) {
  const b = el(id);
  b.onpointerdown = (e) => {
    if (!e.button) {
      e.preventDefault();
      action();
    }
  };
  b.onclick = (e) => {
    if (!e.detail) action();
  };
}
actionButton("burst", burst);
function dash() {
  if (mode !== "playing" || f.dash) return;
  const dir = direction(),
    h = f.hero;
  if (!dir.x && !dir.z) {
    dir.x = h.x > 0 ? -1 : 1;
    dir.z = h.z > 0 ? -1 : 1;
  }
  if (f.evade({ x: h.x + dir.x * 4, z: h.z + dir.z * 4 })) {
    drag = undefined;
    keyboard = false;
  }
}
actionButton("evade", dash);
function bar(id: string, n: number, max: number) {
  const box = el(id);
  if (box.dataset.amount === n + "/" + max) return;
  const previous = Number(box.dataset.amount?.split("/")[0]);
  box.dataset.amount = n + "/" + max;
  box.setAttribute("aria-label", id + " " + n + " of " + max);
  box.replaceChildren(
    ...Array.from({ length: max }, (_, i) => {
      const part = document.createElement("i");
      part.classList.toggle("on", i < n);
      if (id === "life" && i >= n && i < previous) part.classList.add("lost");
      return part;
    }),
  );
}
function write(id: string, value: string) {
  if (el(id).textContent !== value) el(id).textContent = value;
}
function render(dt: number) {
  const j = f.run;
  for (const event of f.events) {
    view!.emit(event);
    sound(event);
  }
  f.events = [];
  view!.draw(f, dt, drag?.p);
  bar("life", j.life, j.max);
  bar("meter", j.charge, 8);
  const ready = j.charge >= f.cost;
  el("meter").classList.toggle("discount", f.cost === 3);
  el("burst").classList.toggle("ready", ready);
  el("burst").setAttribute(
    "aria-label",
    ready ? "Burst ready" : "Burst needs " + (f.cost - j.charge) + " more links",
  );
  write(
    "wave",
    f.memory
      ? Math.floor(Math.ceil(f.memory.remaining) / 60) +
          ":" +
          pad(Math.ceil(f.memory.remaining) % 60)
      : j.duel
        ? elapsed.toFixed(1) + " s"
        : f.arrivals && !f.units.length
          ? "Incoming"
          : "Wave " + f.wave + " / " + f.waves.length,
  );
  el("core").hidden = !f.memory;
  if (f.memory) {
    const core = f.memory;
    write("coreLife", "◆".repeat(core.integrity) + "◇".repeat(core.max - core.integrity));
    el("core").setAttribute("aria-label", "Crane seals " + core.integrity + " of " + core.max);
    el("core").classList.toggle("risk", core.damaged > 0 || f.risking || !!f.threat);
  }
  write("cost", j.charge + "/8");
  const primed = f.echoes.some((e) => f.canReverse(e));
  if (primed && !el("evade").classList.contains("primed")) reverseCue();
  el("evade").classList.toggle("primed", primed);
  find("#evade span").textContent = primed ? "Reverse" : "Dash";
  write(
    "bossState",
    f.shielded
      ? "Shielded · Kill both mirrors"
      : f.secondPhase
        ? "Architect  /  II"
        : "The Architect",
  );
  write("score", j.score.toLocaleString());
  el("enemy").hidden = !f.boss;
  if (f.boss) find("#enemy i").style.width = (100 * f.boss.hp) / f.boss.max + "%";
  el("combo").hidden = f.chain < 2;
  if (f.chain >= 2) {
    const combo = find("#combo strong");
    if (combo.textContent !== String(f.chain)) {
      combo.textContent = String(f.chain);
      if (!matchMedia("(prefers-reduced-motion:reduce)").matches)
        combo.animate([{ transform: "scale(1.4)", color: "#ffba68" }, { transform: "scale(1)" }], {
          duration: 190,
        });
    }
    el("combo").style.setProperty("--chain", (f.chainTime / 2.5) * 100 + "%");
  }
  write("hint", combatHint(ready));
}

function combatHint(ready: boolean) {
  const j = f.run,
    threat = f.threat;
  if (threat) {
    if (f.canReverse(threat)) return touch ? "Tap Reverse now!" : "Press Shift now!";
    if (!f.inPath(threat, f.hero)) return "Return to the red trail!";
    return "Stay on red. Wait for white.";
  }
  if (f.focus && f.units.length) {
    if (f.risking) return "Red route · Reverse after cutting";
    const count = f.marks.length,
      available = Math.min(f.units.length, f.capacity);
    if (!count) return "Sweep across enemies";
    if (touch && innerWidth < 440) return count + " marked · Lift to cut";
    const marked =
      count < available
        ? count + " / " + available + " marked"
        : count === f.units.length
          ? "All marked"
          : "Chain full";
    return marked + "   ·   Release to cut";
  }
  if (f.messageTime) return f.message;
  if (f.dash) return "";
  if (!j.kills && !j.endless && !j.duel && (!j.stage || j.memory)) {
    return touch
      ? "Swipe across enemies. Lift to cut."
      : "Drag across enemies or hold Space. Release to cut.";
  }
  if (f.shielded) return "Destroy the pink Mirrors to break the shield.";
  if (f.time < 4.5 && (j.stage || j.endless)) {
    if (j.memory) return "Stop the attackers. Protect the crane.";
    return j.endless
      ? "Dodge your violet replay. Burst to clear the roof."
      : chapters[j.stage].intro;
  }
  if (j.stage) return "";
  if (f.wave === 3)
    return touch ? "Tap empty ground to dash." : "Tap empty ground or press Shift to dash.";
  if (ready)
    return touch ? "Tap Burst to blast nearby enemies." : "Burst charged. Tap Burst or press E.";
  return f.wave === 2 ? "Each extra target charges Burst." : "";
}
function direction() {
  const key = (a: string, b: string) => Number(pressed.has(a) || pressed.has(b));
  return {
    x: key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
    z: key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp"),
  };
}
function pt(e: PointerEvent) {
  return { x: e.clientX, z: e.clientY };
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (mode !== "playing") return;
  e.preventDefault();
  if (e.button === 2) {
    burst();
    return;
  }
  if (e.button || drag || keyboard || f.dash || f.buffered) return;
  canvas.setPointerCapture(e.pointerId);
  f.begin();
  drag = { id: e.pointerId, p: pt(e) };
  view!.sweep(f, drag.p, drag.p);
};
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  view!.sweep(f, drag.p, pt(e));
  drag.p = pt(e);
};
canvas.onpointerup = (e) => {
  if (drag?.id !== e.pointerId) return;
  view!.sweep(f, drag.p, pt(e));
  f.release(view!.ground(pt(e)));
  drag = undefined;
};
canvas.onlostpointercapture = (e) => {
  if (e.pointerId === drag?.id) cancel();
};
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat) {
    toggle();
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    if (!e.repeat) mode === "help" || mode === "armory" ? home() : pause();
    return;
  }
  if (mode === "armory" && ["ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat)
      preview((suit + (e.code === "ArrowRight" ? 1 : -1) + armor.length) % armor.length, true);
    return;
  }
  if (mode !== "playing") {
    if (mode === "title" && e.code === "Enter" && document.activeElement === document.body)
      el("start").click();
    return;
  }
  if (["Space", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  pressed.add(e.code);
  if (e.code === "KeyE") burst();
  if (e.code.startsWith("Shift")) dash();
  if (e.code === "Space" && !drag && !f.dash && !f.buffered) {
    keyboard = true;
    f.begin();
    f.auto(direction());
    autoTime = 0.225;
  }
});
window.addEventListener("keyup", (e) => {
  pressed.delete(e.code);
  if (e.code === "Space" && keyboard) {
    keyboard = false;
    f.release();
  }
});
window.addEventListener("blur", () => {
  if (mode === "playing") pause();
});
document.addEventListener("visibilitychange", () => {
  if (mode === "playing" && document.hidden) pause();
});

const rain = find<HTMLCanvasElement>("#rain"),
  ink = rain.getContext("2d")!;
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const drops = Array.from({ length: 220 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random(),
}));
function resize() {
  rain.width = innerWidth;
  rain.height = innerHeight;
  if (view) {
    view.resize();
    if (mode === "armory") view.reset(armor[suit].region);
    else if (f) {
      f.resize(view.bounds);
      view.draw(f, 0);
    }
  }
}
function weather(now: number) {
  if (still) return;
  const w = rain.width,
    h = rain.height,
    t = now / 1000;
  ink.clearRect(0, 0, w, h);
  const region =
    mode === "title" || mode === "help"
      ? 0
      : mode === "armory"
        ? armor[suit].region === -1
          ? 4
          : armor[suit].region
        : f.memory
          ? 4
          : f.run.stage % 5;
  if (region) {
    // Snow, cherry petals, embers, then suspended gold dust.
    const count = [0, 132, 68, 119, 86][region];
    const color = ["", "227,246,255", "255,132,229", "255,99,24", "255,208,102"][region];
    for (let i = 0; i < count; i++) {
      const p = drops[i],
        speed = (0.024 + p.r * 0.091) * (region === 4 ? 0.47 : 1);
      const x =
        ((1 + p.x + 0.062 * Math.sin(p.y * 100 + t * speed * 7) + t * speed * 0.16) % 1) * w;
      const y = ((1 + p.y + (region < 3 ? 1 : -1) * ((t * speed) % 1)) % 1) * h;
      const size = 0.7 + p.r * (region === 2 ? 3.9 : 1.85);
      ink.fillStyle = "rgba(" + color + "," + (p.r * 0.52 + 0.09) + ")";
      ink.beginPath();
      ink.ellipse(
        x,
        y,
        size,
        size * (region === 2 ? 0.41 : region === 3 ? 0.28 : 0.86),
        Math.sin(t * 1.5 + i),
        0,
        Math.PI * 2,
      );
      ink.fill();
    }
    return;
  }
  ink.beginPath();
  for (const p of drops) {
    const y = p.y + t * (0.56 + p.r * 0.26),
      x = (p.x - ((y * 0.16) % 1) + 1) % 1;
    ink.moveTo(x * w, (y % 1) * h);
    ink.lineTo(x * w - 3 - p.r * 2, (y % 1) * h + 15 + p.r * 8);
  }
  ink.strokeStyle = "#d5f2ff21";
  ink.lineWidth = 0.78;
  ink.stroke();
  for (let i = 0; i < 38; i++) {
    const p = drops[i];
    const x = (p.x + t * (0.02 + p.r * 0.03)) % 1,
      y = (p.y + 1 - ((t * 0.086) % 1)) % 1;
    ink.fillStyle = "rgba(255,72,21," + (0.42 + Math.cos(t * 3 + i * 43) * 0.36) + ")";
    ink.fillRect(x * w, y * h, 2 + p.r * 3, 1 + p.r);
  }
}
function frame(now: number) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min(0.085, Math.max(0, (now - last) / 1000));
  last = now;
  weather(now);
  if (mode === "armory") {
    menuTime += dt;
    view!.exhibit(still ? 0 : menuTime, dt, yaw);
    return;
  }
  if ((mode === "upgrade" || mode === "won") && !still) {
    finishing += dt;
    if ((menuTime += dt) > 0.045) {
      view!.draw(f, menuTime, undefined, Math.max(1.6, finishing));
      menuTime = 0;
    }
    return;
  }
  if (mode === "clear") {
    finishing += dt;
    view!.draw(f, dt * 0.67, undefined, finishing);
    if (finishing >= 1.58) finish();
    return;
  }
  if (mode !== "playing") return;
  elapsed += dt;
  const dir = direction();
  if (keyboard && (autoTime -= dt) <= 0) {
    f.auto(dir);
    autoTime += 0.225;
  }
  if (drag) view!.sweep(f, drag.p, drag.p);
  const n = Math.ceil(dt * 100);
  for (let i = 0; i < n; i++) f.tick(dt / n, dir);
  if (!f.focus) {
    drag = undefined;
    keyboard = false;
  }
  music(!!f.focus, !!f.boss, f.memory ? -1 : f.run.stage, f.secondPhase);
  render(dt);
  if (f.result === "clear") celebrate();
  if (f.result === "lost") finish();
}
window.addEventListener("resize", resize);
resize();
updateButtons();
requestAnimationFrame(frame);
