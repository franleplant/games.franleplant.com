import bytes from "./engine.wasm";
import logo from "./title.webp";
import { checkpoint } from "../../src/checkpoint.ts";
import { battle, fps, type Run } from "./sim.ts";
import { scene, embers } from "./scene.ts";
import * as audio from "./audio.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const button = (id: string) => el<HTMLButtonElement>(id);
const text = (id: string, value: string) => {
  const element = el(id);
  if (element.textContent !== value) element.textContent = value;
};
const seconds = (tick: number) => Math.floor(tick / fps);
function time(tick: number) {
  const n = seconds(tick);
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
const spells = [
  ["Meteor", "Three impacts blast groups of enemies.", "0 0", "#ff601378"],
  [
    "Frost",
    "Freeze all foes for 3s. Frozen foes take double damage.",
    "100% 0",
    "#008dff70",
  ],
  [
    "Storm",
    "Lightning strikes up to eight strong foes.",
    "0 100%",
    "#b832ff77",
  ],
  [
    "Heal",
    "Restore 40% health and block all hits for 2s.",
    "100% 100%",
    "#ef001f72",
  ],
];
const blessings = [
  [
    "Sunsteel",
    "+28% sword damage",
    "M4 20 19 5m-8 15-7-7m3 3 11-14h4v4L9 18M3 19l2 2",
  ],
  ["Quickening", "Faster sword swings.", "M14 2 3 14h7l-1 8 12-13h-8z"],
  [
    "Keen eye",
    "+10% critical hit chance",
    "M1 12q11-16 22 0-11 16-22 0M12 7l3 5-3 5-3-5z",
  ],
  [
    "Wide sweep",
    "Wider arc and one extra target.",
    "M2 19Q8 3 22 3L10 8 6 14zM6 21q6-8 14-10M12 22l8-5",
  ],
  [
    "Blood tithe",
    "Heal 1 HP with every kill.",
    "M12 2C9 8 4 11 5 16a7 7 0 0 0 14 0c1-5-4-8-7-14M8 14q-1 4 4 5",
  ],
  [
    "Iron heart",
    "+90 health and maximum health.",
    "M12 21C-7 9 6 0 12 7 18 0 31 9 12 21M9 12h6m-3-3v6",
  ],
  [
    "Wrath",
    "+40% Meteor and Storm damage.",
    "M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM4 4l3 3m10 10 3 3m-3-13 3-3M4 20l3-3",
  ],
  [
    "Ritual",
    "−7% base spell cooldowns.",
    "M4 2h16M4 22h16M6 2v4l6 6-6 6v4m12-20v4l-6 6 6 6v4M8 6h8m-8 13h8",
  ],
  [
    "Bulwark",
    "Block 10% more incoming damage.",
    "M12 2 3 5c0 8 3 14 9 17 6-3 9-9 9-17zM12 3v17M4 8h16",
  ],
];
function icon(i: number) {
  const [, , pos, light] = spells[i];
  return (
    '<span class="icon" style="--pos:' +
    pos +
    ";--light:" +
    light +
    '"><i></i><b></b></span>'
  );
}

const sim = battle(bytes);
const field = scene(el("arena"));
const fire = embers(el("embers"));
const dialog = el<HTMLDialogElement>("popup");
const auto = el<HTMLInputElement>("auto");
let state = sim.read();
const baseCooldowns = state.duration;
type Screen = "home" | "play" | "pause" | "help" | "level" | "dead" | "abandon";
let screen: Screen = "home";
let muted = false,
  best = 0;
let last = 0,
  acc = 0,
  noticeUntil = 0,
  hurt = 0;
let pending: number[] = [];
const progress = checkpoint<Run>("ashen-vow", () =>
  screen === "home" || screen === "help" || screen === "dead"
    ? null
    : sim.save(),
);
try {
  muted = localStorage.getItem("ash:mute") === "1";
  auto.checked = localStorage.getItem("ash:auto") === "1";
  best = Number(localStorage.getItem("ash:best")) || 0;
} catch {}
function store() {
  try {
    localStorage.setItem("ash:mute", muted ? "1" : "0");
    localStorage.setItem("ash:auto", auto.checked ? "1" : "0");
    localStorage.setItem("ash:best", String(best));
  } catch {}
}
auto.onchange = store;
function soundLabel() {
  button("sound").setAttribute(
    "aria-label",
    muted ? "Enable sound" : "Mute sound",
  );
  button("sound")
    .querySelector("use")!
    .setAttribute("href", muted ? "#silent" : "#speaker");
}
function toggleSound() {
  muted = !muted;
  audio.enable(!muted);
  soundLabel();
  if (!muted) audio.chime();
  store();
}
soundLabel();
el<HTMLImageElement>("logo").src = logo;
const skills = spells.map(([name, description], i) => {
  const btn = document.createElement("button");
  btn.className = "spell";
  btn.innerHTML = icon(i) + name + "<kbd>" + (i + 1) + "</kbd>";
  btn.setAttribute("aria-label", name);
  btn.title = description;
  btn.onclick = () => cast(i);
  el("spells").append(btn);
  return { btn, timer: btn.querySelector("b")! };
});

function cast(i: number) {
  if (screen !== "play" || state.cooldown[i] > 0 || pending.includes(i)) return;
  pending.push(i);
}
function notice(message: string) {
  text("notice", message);
  noticeUntil = state.tick + fps * 2;
}
function hud() {
  const s = state;
  text("level", "Lv " + s.level);
  text("hp", s.hp + " / " + s.maxHp);
  text("xp", "XP  " + s.xp + " / " + s.goal);
  text("wave", "Wave " + s.wave);
  text("clock", time(s.tick));
  text("kills", String(s.kills));
  const fill = (id: string, f: number) => {
    el(id).parentElement!.querySelector("i")!.style.transform =
      "scaleX(" + f + ")";
  };
  fill("hp", s.hp / s.maxHp);
  fill("xp", Math.min(1, s.xp / s.goal));
  const king = s.enemies.find((e) => e.kind === 5);
  el("boss").hidden = !king;
  if (king) {
    el("boss").querySelector("i")!.style.transform =
      "scaleX(" + king.hp / king.maxHp + ")";
    el("boss").querySelector("span")!.textContent =
      king.windup <= 30 && !king.ice
        ? "King strikes in " + (king.windup / fps).toFixed(1)
        : "Bone King";
  }
  skills.forEach(({ btn, timer }, i) => {
    const left = s.cooldown[i];
    const label = left ? String(Math.ceil(left / fps)) : "";
    if (timer.textContent !== label) timer.textContent = label;
    btn.classList.toggle("cool", !!left);
    btn.setAttribute("aria-disabled", String(!!left));
    if (left)
      btn.style.setProperty("--sweep", (360 * left) / s.duration[i] + "deg");
  });
  if (s.tick >= noticeUntil) text("notice", "");
  hurt = Math.max(0, hurt - 0.09);
  el("hurt").style.opacity = String(
    Math.max(hurt, s.hp / s.maxHp < 0.24 ? 0.45 : 0),
  );
}

function modal(
  page: Screen,
  caption: string,
  heading: string,
  details: string,
  confirm: string,
  secondary = "",
) {
  screen = page;
  pending = [];
  audio.enable(false);
  text("caption", caption);
  text("heading", heading);
  el("details").innerHTML = details;
  el("options").replaceChildren();
  el("automatic").hidden = !(
    page === "pause" ||
    page === "level" ||
    page === "help"
  );
  button("confirm").hidden = !confirm;
  button("confirm").querySelector("span")!.textContent = confirm;
  button("secondary").hidden = !secondary;
  text("secondary", secondary);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function stats() {
  return (
    "<b>Wave " +
    state.wave +
    " &nbsp;·&nbsp; Level " +
    state.level +
    " &nbsp;·&nbsp; " +
    time(state.tick) +
    "</b>"
  );
}
function pause() {
  if (screen !== "play") return;
  const ranks = blessings.flatMap(([name], i) =>
    state.ranks[i] ? [name + " " + state.ranks[i]] : [],
  );
  modal(
    "pause",
    "Ashen Vow",
    "Paused",
    stats() + "<p>" + state.kills + " slain</p>" + ranks.join(" · "),
    "Resume",
    "End run",
  );
  progress.save();
}
function play() {
  screen = "play";
  last = 0;
  acc = 0;
  if (dialog.open) dialog.close();
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  audio.enable(!muted);
}
function help() {
  modal(
    "help",
    "Ashen Vow",
    "How to play",
    "Stand your ground. Your knight attacks automatically. Tap spells as they recharge and pick a blessing each level. Watch for the Bone King every third wave.",
    "Enter battle",
    "Back",
  );
  el("options").innerHTML = spells
    .map(
      ([name, desc], i) =>
        '<div class="row">' +
        icon(i) +
        "<div><strong>" +
        name +
        " · " +
        baseCooldowns[i] / fps +
        "s</strong>" +
        desc +
        "</div></div>",
    )
    .join("");
}
function pick(i: number) {
  if (screen !== "level") return;
  const n = state.choices[i];
  sim.choose(i);
  state = sim.read();
  notice(blessings[n][0] + "  ·  Rank " + state.ranks[n]);
  play();
  audio.chime();
  progress.save();
}
function level(restored = false) {
  if (!restored && auto.checked) {
    sim.choose(0);
    const name = blessings[state.choices[0]][0];
    state = sim.read();
    notice("Level " + state.level + "  ·  " + name);
  } else {
    modal(
      "level",
      "Level " + state.level,
      "Choose a blessing",
      "Your sword grows stronger. Gain 15 max HP.",
      "",
    );
    state.choices.forEach((n, i) => {
      const btn = document.createElement("button");
      const [name, desc, path] = blessings[n];
      const detail =
        n === 1
          ? "Attack every " + ((11 - state.ranks[n]) / fps).toFixed(2) + "s."
          : desc;
      btn.className = "blessing";
      btn.innerHTML =
        '<span class="sigil"><svg viewBox="0 0 24 24"><path d="' +
        path +
        '"/></svg></span><span><strong>' +
        name +
        "</strong>" +
        detail +
        "</span><small>Rank " +
        (state.ranks[n] + 1) +
        "</small>";
      btn.onclick = () => pick(i);
      el("options").append(btn);
    });
    el("options").querySelector("button")!.focus({ preventScroll: true });
    progress.save();
  }
  audio.enable(!muted);
  audio.chime();
}
function died() {
  const record = state.kills > best;
  best = Math.max(best, state.kills);
  store();
  modal(
    "dead",
    record ? "New record" : "Vigil ended",
    "You have fallen",
    stats() +
      "<p>" +
      state.kills +
      " slain &nbsp;·&nbsp; Best " +
      best +
      "</p>",
    "Fight again",
    "Main menu",
  );
  audio.enable(!muted);
  audio.chime(false);
  progress.save();
}
function home() {
  screen = "home";
  if (dialog.open) dialog.close();
  audio.enable(false);
  el("home").hidden = false;
  el("fight").hidden = button("pause").hidden = true;
  el("record").hidden = !best;
  text("record", "Best  ·  " + best + " slain");
  progress.save();
}
function start(restored = false) {
  pending = [];
  if (!restored) sim.reset(Math.floor(Math.random() * 0x100000000));
  state = sim.read();
  hurt = 0;
  noticeUntil = 0;
  el("fight").hidden = button("pause").hidden = false;
  el("home").hidden = true;
  field.clear();
  field.resize();
  hud();
  field.paint(state, 0, 0);
  play();
  if (restored) {
    if (state.choices[0] >= 0) level(true);
    else pause();
  } else {
    audio.chime();
    progress.save();
  }
}
function confirm() {
  if (screen === "pause" || screen === "abandon") play();
  else if (
    screen === "dead" ||
    screen === "help" ||
    (screen === "home" && !button("enter").disabled)
  )
    start();
}
function back() {
  if (screen === "play") pause();
  else if (screen === "pause") play();
  else if (screen === "help" || screen === "dead") home();
  else if (screen === "abandon") {
    play();
    pause();
  }
}
button("enter").onclick = confirm;
button("sound").onclick = toggleSound;
button("help").disabled = true;
button("help").onclick = help;
button("pause").onclick = pause;
button("confirm").onclick = confirm;
button("secondary").onclick = () => {
  if (screen === "pause")
    modal(
      "abandon",
      "Ashen Vow",
      "End this run?",
      "Your current blessings and level will be lost.",
      "Keep fighting",
      "End run",
    );
  else home();
};
dialog.oncancel = (event) => {
  event.preventDefault();
  back();
};
window.addEventListener("keydown", (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === "p" || key === "escape") {
    e.preventDefault();
    back();
  }
  if (key === "m") toggleSound();
  if (key === "enter" && !document.activeElement?.matches("a, button, input"))
    confirm();
  if (/^[1-4]$/.test(key)) {
    const index = Number(key) - 1;
    if (screen === "level" && index < 3) pick(index);
    else cast(index);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    audio.enable(false);
  }
});
window.addEventListener("pagehide", pause);
window.addEventListener("resize", () => {
  fire.resize();
  if (!el("fight").hidden) {
    field.resize();
    field.paint(state, 0, 0);
  }
});
function tick() {
  sim.advance(pending.shift());
  const wave = state.wave;
  state = sim.read();
  field.update(state);
  audio.score(state);
  if (state.wave !== wave)
    notice(state.wave % 3 === 0 ? "The Bone King rises" : "Wave " + state.wave);
  if (state.effects.some((e) => e.target === -5)) notice("Bone King slain");
  if (state.effects.some((e) => e.kind === 9 && e.value > 0)) hurt = 1;
  hud();
  if (!state.hp) died();
  else if (state.choices[0] >= 0) level();
}
function frame(ms: number) {
  const dt = last ? Math.min((ms - last) / 1000, 0.15) : 0;
  last = ms;
  if (screen === "play") {
    acc += dt * fps;
    while (acc >= 1 && screen === "play") {
      acc--;
      tick();
    }
    field.paint(state, acc, dt);
  }
  if (!document.hidden && !dialog.open) fire.paint(ms / 1000);
  requestAnimationFrame(frame);
}
fire.resize();
field.ready
  .then(() => {
    button("help").disabled = button("enter").disabled = false;
    if (sim.restore(progress.initial)) start(true);
    else home();
    requestAnimationFrame(frame);
  })
  .catch(() => {
    el("record").hidden = false;
    text("record", "Artwork could not load. Reload to retry.");
  });
