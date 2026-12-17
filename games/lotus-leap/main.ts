import { artwork, pad, svg } from "./art.ts";
import { sound, toggleSound } from "./audio.ts";
import { levels } from "./levels.ts";
import { challengeDay, dailyMap, readStreak, recordWin, utcDay } from "./daily.ts";
import { arrows, hint, hop, moves, pond, remaining } from "./puzzle.ts";
import type { State } from "./puzzle.ts";
import { paint, scenery } from "./scenery.ts";
import { shareButton } from "../../src/share.ts";
import { measure } from "../../arcade/metrics.ts";

const node = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => node<HTMLButtonElement>(id);
const board = node("board");
const stage = document.querySelector("main")!;
const picker = node<HTMLDialogElement>("picker");
const guide = node<HTMLDialogElement>("guide");
const won = node<HTMLDialogElement>("won");
const tip = node("tip");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const number = (n: number) => String(n + 1).padStart(2, "0");

const day = document.body.hasAttribute("data-daily")
  ? challengeDay(new URLSearchParams(location.search).get("day"))
  : undefined;
const daily = day ? dailyMap(day) : undefined;
const countPlay = measure(day ? "daily" : "lotus-leap");
const dateLabel =
  day &&
  new Date(day).toLocaleDateString("en", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
let streak = readStreak();
let hints = 0;
let retries = 0;
let current = 0;
let level = pond(daily ?? levels[0]);
let state = level.start;
let history: State[] = [];
let solved = new Set<number>();
let finishedSet = false;
let audible = true;
let step = 0;
let flight: Animation | undefined;
let queued: number | undefined;
let messageTimer: number | undefined;
let winTimer: number | undefined;
const storageKey = day ? "lotus-daily-v1" : "lotus-leap-v1";
let portrait = false;
const pitch = 0.88;

function save() {
  if (day && day !== utcDay()) return;
  try {
    const route = [...history, state].slice(1).map((s) => s.at);
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        current,
        solved: [...solved],
        audible,
        route,
        ...(day && { day, hints, retries }),
      }),
    );
  } catch {
    /* Saving is optional when browser storage is restricted. */
  }
}

function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!data || !Number.isInteger(data.current) || !levels[data.current]) return;
    if (day && (day !== utcDay() || day !== data.day || data.current !== 0)) return;
    if (day) {
      if (Number.isSafeInteger(data.hints) && data.hints > 0) hints = data.hints;
      if (Number.isSafeInteger(data.retries) && data.retries > 0) retries = data.retries;
    }
    if (Array.isArray(data.solved)) {
      solved = new Set(data.solved.filter((i: number) => Number.isInteger(i) && levels[i]));
    }
    audible = data.audible !== false;
    current = data.current;
    level = pond(daily ?? levels[current]);
    state = level.start;
    if (Array.isArray(data.route)) {
      for (const i of data.route) {
        if (!Number.isInteger(i) || !moves(level, state).includes(i)) break;
        history.push(state);
        state = hop(state, i);
      }
    }
  } catch {
    /* Start at the first pond if the stored value is unreadable. */
  }
}

document.body.insertAdjacentHTML("afterbegin", artwork);
node("surface").innerHTML = scenery();
node("rules").innerHTML = [
  [svg("frog"), "Tap a glowing pad or swipe across the pond. Hop straight, even across gaps."],
  [svg("lotus"), "Pads sink when you leave. Clear them all before landing on the lotus."],
  [pad("2", 0, 2), "Gold pads need two visits. They turn green after the first."],
  [pad("→", 0, 1), "Leave a violet pad in the direction of its arrow."],
]
  .map(([pic, rule]) => `<div class="rule"><div>${pic}</div><span>${rule}</span></div>`)
  .join("");
node("wreath").innerHTML = svg("lotus");
node("total").textContent = day ? "" : "/ " + levels.length;
if (day) {
  node("kind").textContent = "Daily";
  node("which").textContent = "Lotus Leap Daily";
  node("levels").hidden = true;
  button("browse").hidden = true;
  button("share").textContent = "Challenge a friend";
  button("next").textContent = "Play today";
  button("next").onclick = () => location.assign("../daily/");
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && won.open) dailyResult();
  });
}

// Reflect the view across the diagonal on tall screens. Saved routes and the
// solver always use the original pond coordinates.
function coords(i: number) {
  const x = i % level.width,
    y = Math.floor(i / level.width);
  return portrait ? { x: y, y: x } : { x, y };
}

function direction(d: number) {
  return portrait && d >= 0 ? 3 - d : d;
}

let startTouch: Touch | undefined;
stage.addEventListener(
  "touchstart",
  (event) => {
    startTouch = event.touches.length === 1 ? event.touches[0] : undefined;
  },
  { passive: true },
);
stage.addEventListener("touchcancel", () => {
  startTouch = undefined;
});
stage.addEventListener(
  "touchend",
  (event) => {
    const start = startTouch;
    startTouch = undefined;
    const end = event.changedTouches[0];
    if (!start || start.identifier !== end.identifier || event.touches.length) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    event.preventDefault();
    const horizontal = Math.abs(dx) > Math.abs(dy);
    jump(direction(horizontal ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0));
  },
  { passive: false },
);

function position(el: HTMLElement, i: number) {
  const { x, y } = coords(i);
  el.style.left = ((x + 0.5) / (portrait ? level.height : level.width)) * 100 + "%";
  el.style.top = ((y + 0.5) / (portrait ? level.width : level.height)) * 100 + "%";
}

function resize() {
  const columns = portrait ? level.height : level.width;
  const rows = portrait ? level.width : level.height;
  step = Math.min(stage.clientWidth / columns, stage.clientHeight / (rows * pitch + 0.36), 218);
  board.style.width = step * columns + "px";
  board.style.height = step * pitch * rows + "px";
  board.style.setProperty("--step", step + "px");
  board.style.top = step * 0.148 + "px";
}

function tall() {
  return level.width > level.height && stage.clientHeight > stage.clientWidth * 1.04;
}
new ResizeObserver(() => {
  if (portrait !== tall() && !flight && state.at !== level.goal) draw();
  else resize();
  paint(node<HTMLCanvasElement>("water"));
}).observe(document.body);

function message(text: string, warn = false, delay = 0) {
  clearTimeout(messageTimer);
  tip.textContent = text;
  tip.classList.toggle("warn", warn);
  if (delay) messageTimer = window.setTimeout(instructions, delay);
}

function instructions() {
  if (state.at === level.goal) return message("Pond cleared!");
  if (!moves(level, state).some((n) => n !== undefined))
    return message("No way across. Undo a hop or restart.", true);
  if (remaining(state) === 1) return message("One last hop to the lotus!");
  if (arrows.includes(level.tiles[state.at])) return message("Follow the arrow to leave this pad.");
  if (state.pads[state.at] === 2) return message("Come back after this pad turns green.");
  if (current >= 6 && current < 12 && !history.length) return message("Visit each gold pad twice.");
  if (current >= 12 && current < 18 && !history.length)
    return message("Leave violet pads in the arrow’s direction.");
  if (current === 0 && !history.length) return message("Hop on every pad. Reach the lotus last.");
  if (current === 0 && history.length < 4) return message("Hop straight, even across gaps.");
  return message(
    `${remaining(state) - 1} more ${remaining(state) === 2 ? "hop" : "hops"} before the lotus`,
  );
}

const labels = ["up", "right", "down", "left"];

function draw() {
  portrait = tall();
  resize();
  clearTimeout(winTimer);
  document.body.dataset.chapter = String(Math.floor(current / 6));
  node("number").textContent = dateLabel || number(current);
  button("choose").setAttribute(
    "aria-label",
    day
      ? `Daily puzzle for ${dateLabel}. View details`
      : `Choose level. Level ${current + 1} of ${levels.length}`,
  );
  button("undo").disabled = !history.length;
  button("reset").disabled = !history.length;
  button("hint").disabled = state.at === level.goal;
  board.replaceChildren();
  const targets = moves(level, state);
  const complete = state.at === level.goal;
  state.pads.forEach((count, i) => {
    if (!count) return;
    const tile = arrows[direction(arrows.indexOf(level.tiles[i]))] ?? level.tiles[i];
    const cell = document.createElement("button");
    const dir = targets.indexOf(i);
    const goal = i === level.goal;
    const occupied = i === state.at;
    const forced = arrows.indexOf(tile);
    const special = count === 2 || forced !== -1;
    cell.className = "cell";
    cell.dataset.index = String(i);
    position(cell, i);
    cell.style.setProperty("--delay", -((i * 1.38) % 6) + "s");
    cell.tabIndex = dir >= 0 ? 0 : -1;
    cell.setAttribute("aria-disabled", String(dir < 0));
    const type = goal
      ? "Lotus"
      : count === 2
        ? "Gold pad"
        : forced >= 0
          ? `Violet pad, exit ${labels[forced]}`
          : "Lily pad";
    const action = dir >= 0 ? `Hop ${labels[direction(dir)]}. ` : occupied ? "Frog. " : "";
    const { x, y } = coords(i);
    cell.setAttribute("aria-label", `${action}${type}, row ${1 + y}, column ${1 + x}`);
    let art = pad(tile, i, count);
    if (goal && !complete) {
      art += `<span class="glow"></span><span class="bloom">${svg("lotus", "lotus")}</span>${svg("star", "spark")}${svg("star", "spark plus")}`;
    }
    if (dir >= 0 && !goal && !special)
      art += `<span class="arrow" style="rotate:${direction(dir) * 90}deg">${svg("hop", "pad")}</span>`;
    if (occupied && special) cell.classList.add("standing");
    cell.innerHTML = `<div class="floating">${art}</div>`;
    cell.onclick = () => {
      if (flight) return;
      if (dir >= 0) jump(dir);
      else if (goal) blocked("Save the lotus for the last hop.");
      else blocked(occupied ? "Choose a glowing pad." : "Hop straight to the nearest glowing pad.");
    };
    board.append(cell);
  });
  board.insertAdjacentHTML(
    "beforeend",
    `<div class="shadow"></div><div id="hero">${svg("frog")}</div>`,
  );
  position(node("hero"), state.at);
  position(board.querySelector(".shadow")!, state.at);
  board.setAttribute("aria-busy", "false");
  instructions();
  if (complete) {
    if (day && day === utcDay()) {
      streak = recordWin(day, readStreak() ?? streak);
      try {
        localStorage.setItem("lotus-streak", JSON.stringify(streak));
      } catch {}
    }
    finishedSet = !solved.has(current) && solved.size === levels.length - 1;
    solved.add(current);
    winTimer = window.setTimeout(celebrate, reduced.matches ? 0 : 460);
  }
  save();
}

function blocked(text: string) {
  if (flight || state.at === level.goal) return;
  if (!moves(level, state).some((n) => n !== undefined)) instructions();
  else message(text, true, 2000);
  if (!reduced.matches)
    node("hero").animate(
      [
        { translate: "-50% -50%" },
        { translate: "-56% -50%" },
        { translate: "-44% -50%" },
        { translate: "-50% -50%" },
      ],
      180,
    );
  sound("blocked");
}

function splash(i: number) {
  if (reduced.matches) return;
  const ring = document.createElement("div");
  const drops = document.createElement("div");
  ring.className = "splash";
  drops.className = "trail";
  position(ring, i);
  position(drops, i);
  board.append(ring, drops);
  ring.animate(
    [
      { scale: 0.45, opacity: 1 },
      { scale: 1.45, opacity: 0 },
    ],
    { duration: 530, easing: "ease-out" },
  ).onfinish = () => {
    ring.remove();
    drops.remove();
  };
  for (let j = 0; j < 10; j++) {
    const dot = document.createElement("div");
    dot.className = "drop";
    drops.append(dot);
    const angle = (j * Math.PI) / 5;
    const x = (0.52 + 0.24 * Math.random()) * Math.cos(angle) * step;
    const y = 0.4 * Math.sin(angle) * step;
    dot.animate(
      [
        { transform: "scale(.1)" },
        { transform: `translate(${x * 0.7}px,${y - step * 0.22}px)`, offset: 0.45 },
        { transform: `translate(${x}px,${y + step * 0.1}px) scale(.15)`, opacity: 0 },
      ],
      { duration: 430 + Math.random() * 100, fill: "forwards" },
    );
  }
}

function jump(dir: number) {
  if (state.at === level.goal) return;
  if (flight) {
    queued = dir;
    return;
  }
  const dest = moves(level, state)[dir];
  if (dest === undefined) return blocked("Choose a glowing pad in a straight line.");
  countPlay("start", day);
  board.setAttribute("aria-busy", "true");
  const from = state.at;
  const dx = (coords(dest).x - coords(from).x) * step;
  const dy = (coords(dest).y - coords(from).y) * step * pitch;
  const length = Math.hypot(dx, dy) / step;
  const duration = reduced.matches ? 1 : 240 + length * 47;
  const lift = step * (0.31 + 0.08 * length);
  sound("hop");
  const standing = board.querySelector<HTMLElement>(`[data-index="${from}"]`)!;
  if (!reduced.matches) {
    if (state.pads[from] === 1)
      standing.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.5) translateY(20%)" }], {
        duration,
        fill: "forwards",
      });
    board
      .querySelector(".shadow")!
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: "forwards" });
    for (const el of board.querySelectorAll<HTMLElement>(".arrow")) el.hidden = true;
  }
  flight = node("hero").animate(
    reduced.matches
      ? [{}]
      : [
          { transform: "scale(1)" },
          { transform: "translateY(8%) scale(1.08,.85)", offset: 0.13 },
          {
            transform: `translate(${dx * 0.5}px,${dy * 0.5 - lift}px) rotate(${Math.sign(dx) * 10}deg) scale(1.13)`,
            offset: 0.56,
          },
          { transform: `translate(${dx}px,${dy}px)` },
        ],
    { duration, easing: "ease-in-out" },
  );
  flight.onfinish = () => {
    flight = undefined;
    history.push(state);
    state = hop(state, dest);
    draw();
    splash(from);
    if (dest === level.goal) {
      countPlay("finish");
      sound("win");
    } else sound("land");
    const next = queued;
    queued = undefined;
    if (next !== undefined && !document.querySelector("dialog[open]")) jump(next);
  };
}

function stop() {
  flight?.cancel();
  flight = undefined;
  queued = undefined;
  clearTimeout(winTimer);
}

function undo() {
  if (!flight && !history.length) return;
  retries++;
  if (!flight) state = history.pop()!;
  stop();
  sound("undo");
  draw();
}

function start(i: number) {
  if (day && history.length) retries++;
  stop();
  current = i;
  level = pond(daily ?? levels[i]);
  state = level.start;
  history = [];
  draw();
  sound("button");
}

function suggest() {
  if (flight || state.at === level.goal) return;
  hints++;
  if (day) save();
  const dest = hint(level, state);
  if (dest === undefined) {
    let n = 1;
    while (n < history.length && hint(level, history[history.length - n]) === undefined) n++;
    message(`Undo ${n} ${n === 1 ? "hop" : "hops"} to find a way through.`, true);
    button("undo").focus({ preventScroll: true });
    sound("blocked");
    return;
  }
  const cell = board.querySelector(`[data-index="${dest}"]`)!;
  cell.classList.add("recommended");
  cell.setAttribute("aria-description", "Suggested hop");
  const dir = moves(level, state).indexOf(dest);
  message(`Hop ${labels[direction(dir)]} to the gold ring.`);
  sound("button");
}

function showLevels() {
  sound("button");
  if (day) {
    node("progress").textContent =
      `One path through every pad. Everyone gets the same new pond at midnight UTC. ${day === utcDay() ? "Clear consecutive days to grow your streak in this browser." : "Past puzzles are for practice."}`;
    picker.showModal();
    return;
  }
  node("progress").textContent = `${solved.size} of ${levels.length} ponds cleared`;
  node("levels").replaceChildren();
  levels.forEach((_, i) => {
    const el = document.createElement("button");
    el.innerHTML = number(i) + (solved.has(i) ? svg("check") : "");
    el.setAttribute("aria-label", `Level ${i + 1}${solved.has(i) ? ", cleared" : ""}`);
    if (solved.has(i)) el.className = "solved";
    if (i === current) el.setAttribute("aria-current", "step");
    el.onclick = () => {
      picker.close();
      start(i);
    };
    node("levels").append(el);
  });
  picker.showModal();
  picker.querySelector<HTMLElement>("[aria-current]")!.focus();
}

function dailyResult() {
  node("success").textContent = `${dateLabel} cleared!`;
  node("score").textContent = result();
  const today = day === utcDay();
  button("next").hidden = today;
  if (today) button("next").before(button("share"));
  else node("won").querySelector(".actions")!.after(button("share"));
  button("share").classList.toggle("sun", today);
  button("share").autofocus = today;
  node("tomorrow").hidden = false;
  node("tomorrow").textContent = today
    ? `${streak?.count ?? 1}-day streak · New pond at midnight UTC`
    : "Past puzzle · Your streak is unchanged";
}

function celebrate() {
  if (picker.open || guide.open || won.open) return;
  if (day) {
    dailyResult();
    won.showModal();
    return;
  }
  const last = current === levels.length - 1;
  const all = finishedSet || (last && solved.size === levels.length);
  node("success").textContent = all ? "All ponds cleared!" : `Level ${number(current)} clear!`;
  node("score").textContent = all
    ? "You brought the frog home in every pond."
    : `${solved.size} of ${levels.length} ponds cleared`;
  const next = levels.findIndex((_, i) => !solved.has(i));
  const target = all ? 0 : last ? next : current + 1;
  button("next").textContent = all ? "Play from start" : `Level ${number(target)} →`;
  button("next").onclick = () => {
    won.close();
    start(target);
  };
  won.showModal();
}

function updateAudio() {
  toggleSound(audible);
  button("audio").innerHTML = svg(audible ? "volume" : "silent");
  button("audio").setAttribute("aria-pressed", String(audible));
}
button("audio").onclick = () => {
  audible = !audible;
  updateAudio();
  sound("button");
  save();
};
button("reset").onclick = () => start(current);
button("undo").onclick = undo;
button("hint").onclick = suggest;
button("choose").onclick = showLevels;
button("help").onclick = () => {
  sound("button");
  guide.showModal();
};
button("replay").onclick = () => {
  won.close();
  start(current);
};
button("browse").onclick = () => {
  won.close();
  showLevels();
};
for (const dialog of [guide, picker]) {
  dialog.onclose = () => {
    if (state.at === level.goal) celebrate();
  };
  dialog.onclick = (e) => {
    if (
      e.target === dialog &&
      (e.clientX < dialog.offsetLeft ||
        e.clientX > dialog.offsetLeft + dialog.offsetWidth ||
        e.clientY < dialog.offsetTop ||
        e.clientY > dialog.offsetTop + dialog.offsetHeight)
    )
      dialog.close();
  };
}
won.oncancel = (e) => {
  e.preventDefault();
  button("browse").click();
};

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector("dialog[open]")) return;
  const key = e.key.toLowerCase();
  const dir = ["arrowup", "arrowright", "arrowdown", "arrowleft", "w", "d", "s", "a"].indexOf(key);
  if (dir >= 0) {
    e.preventDefault();
    if (!e.repeat) jump(direction(dir % 4));
    return;
  }
  if (e.repeat) return;
  if (key === "z" || key === "backspace") {
    e.preventDefault();
    undo();
  }
  if (key === "r") start(current);
  if (key === "h") suggest();
  if (key === "m") button("audio").click();
  if (key === "?") button("help").click();
});
function result() {
  return `${history.length} hops · ${hints} hint${hints === 1 ? "" : "s"} · ${retries} retr${retries === 1 ? "y" : "ies"}`;
}

restore();
shareButton(
  button("share"),
  () =>
    day
      ? `🐸 Lotus Leap Daily · ${dateLabel}\n${result()}\nCan you find the only path to the lotus?\n`
      : `I cleared ${solved.size} of ${levels.length} ponds in Lotus Leap. Can you solve them all?`,
  day ? `?day=${day}&utm_source=share` : "?utm_source=share",
  () => countPlay("share"),
);
updateAudio();
draw();
