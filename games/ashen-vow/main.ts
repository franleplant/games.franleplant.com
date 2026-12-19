import bytes from "./engine.wasm";
import { checkpoint } from "../../src/checkpoint.ts";
import {
  battle,
  canCast,
  canTarget,
  fps,
  fx,
  gate,
  bossNames,
  signatureNames,
  ruleNames,
  ruleDescriptions,
  type Run,
  type Enemy,
} from "./sim.ts";
import {
  encounter,
  moves,
  promptFor,
  chainStopped,
  type Cue,
} from "./prompts.ts";
import { talents } from "./talents.ts";
import { scene } from "./scene.ts";
import * as sound from "./audio.ts";

const spells = [
  [
    "Dash",
    "Dodge in the last 0.5s to heal 8% and halve the cooldown. After Tide, break a dark ritual.",
    "0 0",
    "#ff511559",
  ],
  [
    "Tide",
    "Break shield walls and soak foes. Parry a boss, then cast Bolt within 0.6s.",
    "100% 0",
    "#20c4ff59",
  ],
  [
    "Bolt",
    "Hit soaked foes and the strongest. Scatter Crossfire in the last 0.8s.",
    "0 100%",
    "#961bef59",
  ],
  [
    "Bloom",
    "Heal and reflect shots, lantern barrages and Skyfall.",
    "100% 100%",
    "#26eb9159",
  ],
  [
    signatureNames[0],
    "Slash twice as fast across the road. Each swing heals up to 1% of max HP.",
    "0 0",
    "#ff2c2659",
  ],
  [
    signatureNames[1],
    "Freeze enemies and interrupt a winding-up boss. Shatter soaked foes, then use Tide to shatter again.",
    "50% 0",
    "#46cfff59",
  ],
  [
    signatureNames[2],
    "Rain stars every 0.5s. Soak two targets each second for Bolt.",
    "100% 0",
    "#ffb02759",
  ],
];
const signatureTicks = [150, 90, 120];
// Each cell in upgrades.webp follows the run-upgrade order in engine.rs.
const upgrades = [
  ["Honed steel", "+28% blade damage", 100],
  ["Quickdraw", "", 5],
  ["Fox eyes", "+10% critical chance", 6],
  ["Wind cut", "Longer, stronger third strike", 4],
  ["Soul drink", "Heal 1 HP per kill", 3],
  ["Iron heart", "+74 max HP and heal 74", 3],
  ["Spirit arts", "+40% skill damage", 100],
  ["Flow", "−8% base cooldowns", 3],
  ["Foxfire", "A spirit attacks every 1.3s", 100],
] as const;
function perkDetail(id: number, rank: number) {
  if (id === 1) return "Swing every " + ((14 - rank) / fps).toFixed(2) + "s";
  if (id === 8 && rank === 3) return "Spirit hits a second foe";
  if (id === 8 && rank > 1) return "Stronger spirit attacks";
  return upgrades[id][1];
}
const areas = ["Maple Pass", "Lantern Ford", "Snow Keep"];
const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
function write(id: string, value: string) {
  if (el(id).textContent !== value) el(id).textContent = value;
}
const sim = battle(bytes),
  tree = talents();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let hitStop = 0,
  seed = 0;
let s = sim.read();
const base = s.duration;
let view: Awaited<ReturnType<typeof scene>>;
const auto = el<HTMLInputElement>("auto"),
  panel = el<HTMLDialogElement>("panel");
type Screen =
  | "loading"
  | "title"
  | "playing"
  | "pause"
  | "learn"
  | "guide"
  | "upgrade"
  | "dead"
  | "quit";
let screen: Screen = "loading",
  last = 0,
  fraction = 0,
  until = 0,
  best = 0,
  muted = false;
const queue: number[] = [];
const saved = checkpoint<Run>("ashen-vow-road", () =>
  screen === "loading"
    ? undefined
    : screen === "title" || screen === "learn" || screen === "dead"
      ? null
      : sim.save(),
);
try {
  muted = localStorage.getItem("ash:mute") === "1";
  best = Number(localStorage.getItem("road:best")) || 0;
  auto.checked = localStorage.getItem("road:auto") === "1";
} catch {}
function store() {
  try {
    localStorage.setItem(
      "road:best",
      String(Math.max(best, Number(localStorage.getItem("road:best")) || 0)),
    );
    localStorage.setItem("ash:mute", muted ? "1" : "0");
    localStorage.setItem("road:auto", auto.checked ? "1" : "0");
  } catch {}
}
auto.onchange = store;
function label() {
  btn("audio").setAttribute("aria-label", muted ? "Enable sound" : "Mute");
  btn("audio")
    .querySelector("use")!
    .setAttribute("href", muted ? "#quiet" : "#volume");
}
function mute() {
  muted = !muted;
  label();
  sound.enable(!muted);
  if (!muted) sound.chime();
  store();
}
label();
function icon(i: number) {
  const [, , pos, light] = spells[i];
  return (
    '<span class="icon' +
    (i >= 4 ? " signature" : "") +
    '" style="--pos:' +
    pos +
    ";--light:" +
    light +
    '"><b></b></span>'
  );
}
// Buffer the last few ticks of a cooldown. Never carry a cast across an
// empty stretch of road, even if another spell cleared its target this frame.
function cast(i: number) {
  if (screen !== "playing" || queue.includes(i)) return;
  if (i >= 4) {
    if (canCast(s, i) && !queue.some((slot) => slot >= 4)) queue.push(i);
    return;
  }
  if (s.cooldown[i] > 5) return;
  const needsTarget = i === 1 || i === 2;
  // Parrying on a shield's last point can make a queued Bolt legal.
  const afterTide = i === 2 && queue.includes(1);
  if (needsTarget && !afterTide && !s.enemies.some((e) => canTarget(e, i)))
    return;
  queue.push(i);
}
function nextCast() {
  for (let j = 0; j < queue.length; ) {
    const id = queue[j];
    // If both presses were buffered, keep Bolt behind Tide.
    if (
      s.cooldown[id] > 1 ||
      (id === 2 && queue.indexOf(1) >= 0 && queue.indexOf(1) < j)
    ) {
      j++;
      continue;
    }
    queue.splice(j, 1);
    // Rust decrements cooldowns before casting, so one tick left is valid.
    if (
      canCast(s, id) ||
      (s.cooldown[id] === 1 &&
        (id === 0 || id === 3 || s.enemies.some((e) => canTarget(e, id))))
    )
      return id;
  }
}
const buttons = spells.map(([name, description], i) => {
  const b = document.createElement("button");
  b.className = "spell";
  b.setAttribute("aria-label", name);
  b.title = description;
  b.innerHTML =
    icon(i) +
    '<span class="spellLabel">' +
    name +
    "</span><kbd>" +
    (i + 1) +
    "</kbd><em></em>";
  b.style.setProperty(
    "--accent",
    [
      "#ff8a40",
      "#61e2ff",
      "#d38bff",
      "#9bff95",
      "#ff5944",
      "#85e8ff",
      "#ffcc6a",
    ][i],
  );
  b.onpointerdown = (e) => {
    if (e.button === 0) cast(i);
  };
  b.onclick = (e) => {
    if (!e.detail || !window.PointerEvent) cast(i);
  };
  el(i < 4 ? "core" : "signatures").append(b);
  return { b, timer: b.querySelector("b")!, hint: b.querySelector("em")! };
});
function notice(msg: string, length = 1.65) {
  write("cue", msg);
  until = s.tick + fps * length;
}
const meters = () => Math.floor(s.distance / 20);
const region = () => (s.stage - 1) % 3;
let opening = 0,
  cancelUntil = 0,
  cancelAt = 0;
function encounterCue(boss: Enemy | undefined, cue: Cue, broken: boolean) {
  const duel = el("duel");
  const defeated = !boss && s.travel === gate;
  duel.hidden = !boss && !defeated;
  if (duel.hidden) return;
  const open = !!boss?.open,
    tell = !!boss?.tell;
  duel.classList.toggle("opening", open || defeated);
  duel.classList.toggle("warning", tell);
  duel.classList.toggle("chain", !!boss?.chain);
  duel.classList.toggle("waiting", !!cue.wait);
  duel.classList.toggle("go", cue.slot === 0 && tell);
  if (!boss) {
    write("phase", "Defeated");
    write("tip", "");
    el("clock").style.transform = "scaleX(0)";
    return;
  }
  let phase = "Guarded";
  if (tell) phase = moves[boss.move] + (boss.chain ? " ×2" : "");
  else if (s.tick >= cancelAt && s.tick < cancelUntil) phase = "Chain broken";
  else if (broken) phase = "Seal broken";
  else if (open) phase = "Exposed";
  else if (boss.retreat) phase = "Retreat";
  write("phase", phase);
  write("tip", cue.message);
  if (boss.open > opening || !open) opening = boss.open;
  const time = tell ? boss.tell / boss.windup : open ? boss.open / opening : 0;
  el("clock").style.transform = "scaleX(" + time + ")";
}
function hud() {
  write("level", String(s.level));
  write("hp", s.hp + " / " + s.maxHp);
  write("meters", meters() + " m");
  write("kills", String(s.kills));
  const live = encounter(s.enemies);
  const { boss, broken, pending } = view.bossState(
    live?.kind === 6 ? live : undefined,
    s.tick,
  );
  const lead = boss ?? live;
  const r = region();
  el("hud").classList.toggle("low", s.hp < s.maxHp * 0.27);
  const atGate = s.travel === gate;
  el("journey").classList.toggle("boss", atGate);
  if (atGate)
    el("enemyFace").style.backgroundPosition =
      (s.bossId % 3) * 50 + "% " + Math.floor(s.bossId / 3) * 50 + "%";
  write("area", atGate ? bossNames[s.bossId] : s.stage + " · " + areas[r]);
  el("rules").hidden = !s.rule;
  if (s.rule)
    write(
      "rules",
      [s.rule, s.secondRule]
        .filter(Boolean)
        .map((n) => ruleNames[n])
        .join(" · "),
    );
  for (const [key, v] of [
    ["life", s.hp / s.maxHp],
    ["xp", s.xp / s.goal],
    ["progress", boss ? boss.hp / boss.maxHp : atGate ? 0 : s.travel / gate],
  ] as const) {
    el(key).style.transform = "scaleX(" + v + ")";
  }
  const cue: Cue = pending
    ? {
        message:
          pending === fx.reflect
            ? "Reflecting"
            : pending === fx.riposte
              ? "Riposte"
              : "Striking",
      }
    : promptFor(s, lead);
  encounterCue(lead, cue, broken);
  el("cue").hidden = atGate || !!lead;
  if (s.tick >= until) write("cue", "");
  btn("upgrade").hidden = !s.bank;
  if (s.bank)
    write("upgradeLabel", "Upgrade" + (s.bank > 1 ? " ×" + s.bank : ""));

  const active = [s.fury, s.frost, s.storm];
  const signature = active.findIndex((n) => n > 0);
  const full = canCast(s, 4);
  const time = active[signature];
  const sig = el("signatures");
  sig.classList.toggle("charged", full);
  sig.classList.toggle("running", signature >= 0);
  write(
    "chargeHeading",
    signature >= 0 ? "Active" : full ? "Cast one" : "Signature",
  );
  write(
    "chargeLabel",
    signature >= 0
      ? (Math.ceil((10 * time) / fps) / 10).toFixed(1) + "s"
      : full
        ? "Ready"
        : s.charge + "%",
  );
  el("energy").style.transform =
    "scaleX(" +
    (signature >= 0 ? time / signatureTicks[signature] : s.charge / 100) +
    ")";
  buttons.forEach(({ b, timer, hint }, i) => {
    if (i >= 4) {
      const running = signature === i - 4;
      b.classList.toggle("active", running);
      b.classList.toggle("dormant", !running && !full);
      b.classList.toggle("prompt", cue.slot === i && full);
      const label = running
        ? "Active"
        : cue.slot === i && full
          ? (cue.action ?? "")
          : "";
      if (hint.textContent !== label) hint.textContent = label;
      if (b.getAttribute("aria-disabled") !== String(!full))
        b.setAttribute("aria-disabled", String(!full));
      return;
    }
    const cd = s.cooldown[i],
      display = cd
        ? cd < fps
          ? Math.max(0.1, cd / fps).toFixed(1)
          : String(Math.ceil(cd / fps))
        : "";
    const available = canCast(s, i);
    if (timer.textContent !== display) {
      b.classList.toggle("cool", !!cd);
      b.classList.toggle("ready", available);
      timer.textContent = display;
    }
    const inactive = !cd && !available;
    b.classList.toggle("dormant", inactive);
    if (b.getAttribute("aria-disabled") !== String(!available)) {
      b.setAttribute("aria-disabled", String(!available));
      b.title = inactive ? "No target in range" : spells[i][1];
    }
    const text = available && cue.slot === i ? (cue.action ?? "") : "";
    if (hint.textContent !== text) hint.textContent = text;
    b.classList.toggle("prompt", !!text);
    if (cd) b.style.setProperty("--sweep", (360 * cd) / s.duration[i] + "deg");
  });
}
function training() {
  const { points, level, goal, progress, xp } = tree.stats();
  document.querySelectorAll<HTMLElement>(".unspent").forEach((label) => {
    label.hidden = !points;
    label.textContent = String(points);
  });
  write("trainingRank", "Mastery " + level);
  write(
    "trainingProgress",
    goal ? progress + " / " + goal + " XP" : xp + " XP · Max",
  );
  el("trainingBar").style.transform =
    "scaleX(" + (goal ? progress / goal : 1) + ")";
}
function openTree() {
  tree.open(screen === "pause", training);
}
function dialog(
  page: Screen,
  heading: string,
  sub: string,
  ok: string,
  cancel: string,
) {
  screen = page;
  queue.length = 0;
  sound.enable(false);
  write("heading", heading);
  write("sub", sub);
  el("training").hidden = !(screen === "pause" || screen === "dead");
  btn("guide").hidden = screen !== "pause";
  panel.dataset.page = page;
  if (!el("training").hidden) training();
  el("actions").replaceChildren();
  el("autoLabel").hidden = !(
    screen === "pause" ||
    screen === "learn" ||
    screen === "upgrade"
  );
  btn("ok").hidden = !ok;
  write("ok", ok);
  write("cancel", cancel);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  if (ok) btn("ok").focus({ preventScroll: true });
  saved.save();
}
function showTitle() {
  screen = "title";
  sound.enable(false);
  panel.close();
  el("hud").hidden = btn("pause").hidden = true;
  el("title").hidden = false;
  training();
  el("record").hidden = !best;
  write("record", "Best distance  ·  " + best + " m");
  saved.save();
}
function help() {
  const paused = screen === "pause";
  dialog(
    paused ? "guide" : "learn",
    "How to play",
    "Your hero runs and attacks automatically. Follow the prompts to scatter packs for +4 XP. Match ×2 to cancel both hits and break one seal per opening.",
    paused ? "Resume" : "Start run",
    paused ? "Back to pause" : "Back",
  );
  const ranks = paused ? sim.save().talents : tree.stats().ranks;
  const rows = spells.map(
    ([name, desc], i) =>
      '<div class="row">' +
      icon(i) +
      "<div><strong>" +
      name +
      " · " +
      (i >= 4
        ? signatureTicks[i - 4] / fps
        : paused
          ? (s.duration[i] / fps).toFixed(1)
          : base[i] / fps - (i === 0 || i === 2 ? ranks[i] : 0)) +
      "s</strong>" +
      (i === 3
        ? "Heal " +
          (40 + 15 * ranks[10]) /
            (paused && [s.rule, s.secondRule].includes(2) ? 2 : 1) +
          "%. Reflect shots, barrages and Skyfall for " +
          (2 + ranks[3]) +
          "s."
        : desc) +
      "</div></div>",
  );
  const chapter = (title: string, copy: string) =>
    '<div class="chapter"><strong>' + title + "</strong>" + copy + "</div>";
  el("actions").innerHTML =
    rows.slice(0, 4).join("") +
    chapter(
      "Signatures",
      "Hits, kills and counters fill one shared meter. At 100%, tap one of the three to cast. Any signature breaks a dark ritual. Charge resumes when the effect ends.",
    ) +
    rows.slice(4).join("") +
    chapter(
      "Gate rules",
      "From gate 10, each road has a special rule. Two apply from gate 37. Pause to check their effects.",
    ) +
    chapter(
      "Controls",
      "Tap a skill or press 1–7. Use U to upgrade and 1–3 to choose. Press P to pause.",
    );
}
function stats() {
  return (
    meters() +
    " m · " +
    s.kills +
    " slain · Run Lv " +
    s.level +
    " · +" +
    tree.runXP(s) +
    " Mastery XP"
  );
}
function pause() {
  if (screen !== "playing" && screen !== "quit" && screen !== "guide") return;
  const build = upgrades.flatMap(([name], i) =>
    s.ranks[i] ? [name + " " + s.ranks[i]] : [],
  );
  dialog("pause", "Paused", stats(), "Resume", "End run");
  for (const n of [s.rule, s.secondRule])
    if (n) {
      const rule = document.createElement("div");
      rule.className = "rule";
      const title = document.createElement("strong");
      title.textContent = ruleNames[n] + " · ";
      rule.append(title, ruleDescriptions[n]);
      el("actions").append(rule);
    }
  if (build.length) el("actions").append(build.join(" · "));
}
function apply(i: number) {
  const name = upgrades[s.choices[i]][0];
  sim.choose(i);
  s = sim.read();
  notice("↑ " + name);
}
function resume() {
  while (auto.checked && s.bank && s.hp) apply(0);
  screen = "playing";
  panel.close();
  last = 0;
  fraction = 0;
  hitStop = 0;
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  sound.enable(!muted);
  hud();
  saved.save();
}
function start(restore = false) {
  if (!restore) {
    tree.sync();
    seed = Math.floor(Math.random() * 0x100000000);
    sim.reset(seed, tree.stats().ranks);
  } else seed = sim.save().seed;
  hitStop = 0;
  opening = cancelUntil = cancelAt = 0;
  s = sim.read();
  tree.earn(s, seed);
  queue.length = 0;
  until = 0;
  view.reset();
  el("title").hidden = true;
  el("hud").hidden = btn("pause").hidden = false;
  hud();
  view.paint(s, 0, 0);
  if (restore) {
    screen = "playing";
    pause();
  } else {
    resume();
    sound.chime();
  }
}
function pick(i: number) {
  if (screen !== "upgrade" || !s.bank || i >= s.choices.length) return;
  apply(i);
  resume();
  sound.chime();
}
function choose() {
  if (screen !== "playing" || !s.bank) return;
  dialog(
    "upgrade",
    "Run level " + s.level,
    "Choose an upgrade for this run" +
      (s.bank > 1 ? " · " + s.bank + " available" : ""),
    "",
    "Decide later",
  );
  s.choices.forEach((n, i) => {
    const [name, , cap] = upgrades[n];
    const b = document.createElement("button");
    b.className = "choice";
    b.style.setProperty(
      "--choice",
      [
        "#b13620",
        "#a85d0c",
        "#944512",
        "#086174",
        "#08634e",
        "#af2b2c",
        "#814290",
        "#245491",
        "#c44c10",
      ][n],
    );
    const rank = s.ranks[n] + 1;
    const icon = (n % 3) * 50 + "% " + Math.floor(n / 3) * 50 + "%";
    b.innerHTML = `<span class="perk" style="background-position:${icon}"></span>
     <span><strong>${name} <em>Rank ${rank}/${cap}</em></strong>${perkDetail(n, rank)}</span>`;
    b.insertAdjacentHTML("beforeend", "<kbd>" + (i + 1) + "</kbd>");
    b.onclick = () => pick(i);
    el("actions").append(b);
  });
  el("actions").querySelector("button")!.focus({ preventScroll: true });
}
function finish() {
  const record = meters() > best;
  best = Math.max(best, meters());
  store();
  dialog(
    "dead",
    record ? "New record" : "Run ended",
    stats(),
    "Run again",
    "Main menu",
  );
  el("actions").textContent = "Best distance · " + best + " m";
  sound.enable(!muted);
  sound.chime(false);
}
function back() {
  switch (screen) {
    case "playing":
    case "quit":
    case "guide":
      pause();
      break;
    case "pause":
    case "upgrade":
      resume();
      break;
    case "learn":
    case "dead":
      showTitle();
      break;
  }
}
function confirm() {
  if (screen === "pause" || screen === "quit" || screen === "guide") resume();
  else if (screen === "title" || screen === "dead" || screen === "learn")
    start();
}
btn("cancel").onclick = () => {
  if (screen === "pause")
    dialog(
      "quit",
      "End this run?",
      "You keep your mastery XP. Run upgrades will reset.",
      "Keep running",
      "End run",
    );
  else if (screen === "guide") pause();
  else if (screen === "upgrade") resume();
  else showTitle();
};
btn("panelTree").onclick = btn("openTree").onclick = openTree;
btn("audio").onclick = mute;
btn("ok").onclick = btn("begin").onclick = confirm;
btn("pause").onclick = pause;
btn("guide").onclick = btn("help").onclick = help;
btn("upgrade").onclick = choose;
panel.oncancel = (e) => {
  e.preventDefault();
  back();
};
window.addEventListener("keydown", (e) => {
  if (tree.isOpen() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "p" || key === "escape") {
    e.preventDefault();
    back();
  }
  if (key === "m") mute();
  if (key === "u") choose();
  if (key === "enter" && !document.activeElement?.matches("button,a,input"))
    confirm();
  if (/^[1-7]$/.test(key)) {
    const i = Number(key) - 1;
    if (screen === "upgrade" && i < 3) pick(i);
    else cast(i);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (screen === "playing") pause();
    sound.enable(false);
  }
});
window.addEventListener("pagehide", () => {
  if (screen === "playing") pause();
});
window.addEventListener("resize", () => {
  if (!view) return;
  view.resize();
  if (!el("hud").hidden) view.paint(s, 0, 0);
});
function tick() {
  const previous = s;
  const skill = nextCast();
  sim.advance(skill);
  s = sim.read();
  const delays = view.update(s, previous);
  if (!reduced.matches) hitStop = Math.max(hitStop, view.contactStop(s));
  sound.score(s, delays);
  if (skill !== undefined && skill < 4 && !s.cooldown[skill])
    notice(
      s.enemies.some((e) => e.kind === 6 && !e.open)
        ? "Guarded · Wait for an opening"
        : "No target in range",
      0.8,
    );
  if (s.effects.some((e) => e.kind === fx.gate))
    notice("Gate cleared  ·  +25% HP");
  const chain = previous.enemies.find((e) => e.kind === 6)?.chain;
  if (chain && chainStopped(chain, s.effects, s.dash)) {
    const counter = s.effects.findIndex((e) =>
      chainStopped(chain, [e], s.dash),
    );
    cancelAt = s.tick + Math.round(delays[counter] * fps);
    cancelUntil = cancelAt + fps;
  }
  if (s.effects.some((e) => e.kind === fx.evade))
    notice(
      [s.rule, s.secondRule].includes(4)
        ? "Perfect dodge · +8% HP · Dash ready"
        : "Perfect dodge · +8% HP · ½ cooldown",
      1.3,
    );
  if (s.effects.some((e) => e.kind === fx.reflect)) notice("Reflected", 1);
  if (s.level > previous.level) {
    if (auto.checked) apply(0);
    else notice("Level " + s.level + "!");
    sound.chime();
  }
  const levelled = tree.earn(s, seed) > 0;
  if (s.effects.some((e) => e.kind === fx.rout && e.target > 0))
    notice(
      levelled ? "Pack scattered · Mastery up" : "Pack scattered · +4 run XP",
      1.4,
    );
  else if (levelled) notice("Mastery up · +1 skill point", 2);
  hud();
  if (!s.hp) finish();
}
function frame(ms: number) {
  const dt = last ? Math.min(0.13, (ms - last) / 1000) : 0;
  last = ms;
  if (screen === "playing") {
    const stop = Math.min(hitStop, dt);
    hitStop -= stop;
    fraction += (dt - stop) * fps;
    while (fraction >= 1 && screen === "playing") {
      fraction--;
      tick();
      if (hitStop > 0) {
        fraction = Math.min(0.999, fraction);
        break;
      }
    }
    view.paint(s, fraction, dt - stop);
  } else if (screen === "title" || screen === "learn") view.title(ms / 1000);
  requestAnimationFrame(frame);
}
scene(el("world"))
  .then((renderer) => {
    view = renderer;
    btn("openTree").disabled =
      btn("begin").disabled =
      btn("help").disabled =
        false;
    if (sim.restore(saved.initial)) start(true);
    else {
      view.title(performance.now() / 1000);
      showTitle();
    }
    el("loading").remove();
    requestAnimationFrame(frame);
  })
  .catch(() => {
    el("loading")?.remove();
    el("record").hidden = false;
    write("record", "Unable to load the road. Reload to retry.");
  });
