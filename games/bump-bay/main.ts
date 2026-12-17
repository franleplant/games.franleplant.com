import { checkpoint, fits } from "../../src/checkpoint.ts";
import {
  angle,
  length,
  limit,
  names,
  newRound,
  polar,
  practiceMove,
  range,
  resolve,
  rings,
  sides,
  steps,
  vector,
} from "./game.ts";
import type { Match, Point } from "./game.ts";
import type { Snapshot } from "./room.ts";
import { Connection, invite, makeCode } from "./network.ts";
import { backdrop, duo, logo } from "./bay.ts";
import { aimScale, paintBoard, playbackTime, revealTime, size, stepAt } from "./board.ts";
import type { Replay } from "./board.ts";
import { mascot } from "./mascots.ts";
import { enable, toggle, tone } from "./audio.ts";
import { measure } from "../../arcade/metrics.ts";

const countPlay = measure("bump-bay");

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => el<HTMLButtonElement>(id);
const context = (id: string) => el<HTMLCanvasElement>(id).getContext("2d")!;
const board = context("board"),
  poster = context("poster"),
  ocean = context("ocean");
const code = el<HTMLInputElement>("code"),
  power = el<HTMLInputElement>("power");
const help = el<HTMLDialogElement>("guide"),
  quit = el<HTMLDialogElement>("quit");
const seats = document.querySelectorAll<HTMLElement>(".seat");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const connection = new Connection(receive, menu, (lost) => {
  offline = lost;
  render();
});
let state: Snapshot | undefined;
let replay: Replay | null = null;
let practice = false,
  offline = false,
  sending = false;
let direction = 0;
let screen = "start";
let lastDraw = 0;
let drawTip = false;
let pointer: number | undefined;

let move: Point = { x: 0, y: 0 };

function refreshSize() {
  const scale = Math.min(devicePixelRatio, 2);
  const width = ocean.canvas.clientWidth,
    height = ocean.canvas.clientHeight;
  ocean.canvas.width = width * scale;
  ocean.canvas.height = height * scale;
  ocean.scale(scale, scale);
  backdrop(ocean, width, height, screen === "play");
  board.canvas.width = board.canvas.height = Math.max(
    720,
    Math.round(board.canvas.clientWidth * scale),
  );
  lastDraw = 0;
}
function show(name: string) {
  screen = name;
  const playing = name === "play";
  for (const id of ["play", "start", "waiting", "connecting"]) el(id).hidden = id !== name;
  el("lobby").hidden = playing;
  el("arcade").hidden = playing;
  el("leave").hidden = !playing;
  refreshSize();
}
function menu(message = "") {
  connection.leave();
  state = undefined;
  replay = null;
  practice = offline = sending = drawTip = false;
  pointer = undefined;
  quit.close();
  document.body.classList.remove("results");
  show("start");
  session.save();
  el("notice").hidden = !message;
  el("notice").textContent = message;
}
function connect(id: string, host = false) {
  el("notice").hidden = true;
  show("connecting");
  connection.start(id, host ? "create" : "join");
}
function receive(next: Snapshot) {
  if (!next.started) {
    el("number").textContent = connection.code;
    el("invite").hidden = true;
    el("copy").querySelector("span")!.textContent =
      typeof navigator.share === "function" ? "Share invite" : "Copy invite link";
    show("waiting");
    return;
  }
  const returning = !state && !practice && saved?.code === connection.code;
  const changed = state?.serial !== next.serial;
  if (next.match.winner !== null && next.shot) countPlay("finish");
  state = next;
  sending = false;
  if (screen !== "play") {
    show("play");
    tone(530, 0.14);
    tone(820, 0.2, 0.12);
  }
  if (next.shot) {
    const { from, moves } = next.shot;
    replay = {
      from,
      moves,
      result: resolve(from, moves, true),
      start: performance.now() + revealTime,
      last: -1,
    };
    drawTip = replay.result.point === "tie";
    pointer = undefined;
    tone(170, 0.24, revealTime / 1000, 590);
  }
  if (changed && !replay) resetAim(next);
  if (returning && saved.serial === next.serial && canAim()) restoreAim();
  render();
}
function resetAim(snapshot: Snapshot) {
  const p = snapshot.match.positions;
  const side = snapshot.side;
  aim(angle(vector(p[side], p[1 - side])), 0.6);
}
function aim(a: number, fraction: number) {
  direction = a;
  power.value = String(Math.round(fraction * 100));
  move = polar(a, (range * Number(power.value)) / 100);
  el("percent").textContent = power.value + "%";
}
function canAim() {
  return (
    !!state &&
    !replay &&
    !offline &&
    !sending &&
    !state.ready[state.side] &&
    state.match.winner === null &&
    state.connected.every(Boolean)
  );
}
function render() {
  if (!state) return;
  const { side, ready, connected } = state;

  const match = replay?.from ?? state.match;
  const { winner, turn, round, score } = match;
  const finished = winner !== null;
  document.body.classList.toggle("results", finished);
  for (const i of sides) {
    const seat = seats[i];
    const title = seat.querySelector("b")!;
    title.textContent = names[i];
    if (i === side || practice) {
      const tag = document.createElement("small");
      tag.textContent = i === side ? "YOU" : "CPU";
      title.append(tag);
    }
    seat.querySelector(".stars")!.innerHTML = [0, 1, 2]
      .map((n) => `<svg class="${n < score[i] ? "won" : ""}"><use href="#star"/></svg>`)
      .join("");
    seat.setAttribute("aria-label", names[i] + ", " + score[i] + " points");
  }
  el("round").innerHTML = `Round ${round}<span>SHOT ${turn + 1} / ${rings.length}</span>`;
  const away = offline
    ? "Reconnecting…"
    : !connected[1 - side]
      ? "Rival disconnected · Waiting for them to return…"
      : "";
  const rivalLocked = ready[1 - side];
  const locked = ready[side] || sending;
  const hint = drawTip
    ? "Draw! Try dodging a big hit."
    : turn === rings.length - 1
      ? "Final shot · Closest to center wins"
      : rivalLocked
        ? "Rival locked in · Take your shot"
        : "Tap to aim · Stay inside the dashes";
  el("status").textContent =
    away ||
    (replay
      ? "Here we go!"
      : finished
        ? "Match over"
        : locked
          ? "Locked in · Waiting for your rival…"
          : hint);
  el("finish").hidden = !finished;
  el("controls").hidden = finished;
  power.disabled = button("lock").disabled = !canAim();
  board.canvas.style.cursor = canAim() ? "crosshair" : "default";
  el("lock").querySelector("span")!.textContent = replay ? "Go!" : locked ? "Locked" : "Lock in";
  if (finished) {
    const champion = context("champion");
    champion.clearRect(0, 0, 340, 260);
    mascot(champion, winner, 170, 164, 119, winner === 1 ? -0.09 : 0.09);
    el("result").textContent = winner === side ? "You win!" : names[winner] + " wins!";
    el("summary").textContent =
      away ||
      (rivalLocked ? "Your rival wants a rematch." : `Tango  ${score[0]}  –  ${score[1]}  Finn`);
    button("again").disabled = !!away || locked;
    button("again").textContent = practice
      ? "Play again"
      : locked
        ? "Waiting…"
        : rivalLocked
          ? "Accept rematch"
          : "Rematch";
  }
}
function lock() {
  if (!state || !canAim()) return;
  countPlay("start");
  pointer = undefined;
  if (practice) {
    const from = state.match;
    const cpu = practiceMove(from);
    const result = resolve(from, [move, cpu]);
    receive({
      ...state,
      match: result.game,
      serial: state.serial + 1,
      shot: { from, moves: [move, cpu] },
    });
  } else {
    sending = connection.send({ type: "move", serial: state.serial, move });
    tone(480, 0.14, 0, 710);
    render();
  }
}
function beginPractice(match: Match = newRound()) {
  drawTip = false;
  practice = true;
  el("notice").hidden = true;
  receive({
    type: "state",
    connected: [true, true],
    started: true,
    side: 0,
    ready: [false, false],
    serial: (state?.serial ?? 0) + 1,
    match,
  });
}
function animate(now: number) {
  requestAnimationFrame(animate);
  if (document.hidden || (now - lastDraw < (replay ? 12 : 30) && lastDraw)) return;
  lastDraw = now;
  const time = reduced.matches ? 0 : now;
  if (screen !== "play" || !state) {
    poster.setTransform(2, 0, 0, 2, 0, 0);
    poster.clearRect(0, 0, 740, 675);
    logo(poster, 370, 105, 1.09);
    duo(poster, 370, 503, 1.02, time / 1000);
    return;
  }
  if (replay) {
    const elapsed = now - replay.start;
    const { result } = replay;
    const index = stepAt(elapsed);
    for (let n = replay.last + 1; n <= index; n++) {
      if (result.frames[n].hits.length) tone(220, 0.17, 0, 62);
    }
    if (index === steps && replay.last < steps && result.point !== null) {
      const won = result.point === state.side;
      tone(won ? 530 : 330, 0.19);
      tone(won ? 780 : 210, 0.25, 0.12);
      if (state.match.winner !== null) tone(won ? 1070 : 155, 0.44, 0.24);
    }
    replay.last = index;
    if (elapsed >= playbackTime(result)) {
      replay = null;
      resetAim(state);
      render();
    }
  }
  const game = replay?.from ?? state.match;
  paintBoard(board, game, state.side, canAim() ? move : null, replay ? now : time, replay);
}
function aimAt(e: PointerEvent) {
  if (!canAim() || !state || pointer !== e.pointerId) return;
  const rect = board.canvas.getBoundingClientRect();
  const target = {
    x: ((e.clientX - rect.left) / rect.width - 0.5) * size,
    y: ((e.clientY - rect.top) / rect.height - 0.5) * size,
  };
  const v = vector(state.match.positions[state.side], target);
  const arrow = limit({ x: v.x / aimScale, y: v.y / aimScale });
  aim(angle(v), length(arrow) / range);
}
board.canvas.onpointerdown = (e) => {
  if (!canAim() || !e.isPrimary || e.button !== 0) return;
  board.canvas.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  aimAt(e);
};
board.canvas.onpointermove = aimAt;
board.canvas.onlostpointercapture = board.canvas.onpointercancel = (event) => {
  if (event.pointerId === pointer) pointer = undefined;
};
board.canvas.oncontextmenu = (event) => event.preventDefault();
power.oninput = () => aim(direction, Number(power.value) / 100);
window.onkeydown = (e) => {
  if (help.open || quit.open || !canAim() || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target === power && e.key.startsWith("Arrow")) return;
  const d = e.shiftKey ? 0.012 : 0.075;
  switch (e.key) {
    case "ArrowLeft":
      aim(direction - d, Number(power.value) / 100);
      break;
    case "ArrowRight":
      aim(direction + d, Number(power.value) / 100);
      break;
    case "ArrowUp":
    case "ArrowDown":
      aim(direction, (Number(power.value) + (e.key === "ArrowUp" ? 5 : -5)) / 100);
      break;
    case " ":
    case "Enter":
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
      if (!e.repeat) lock();
      break;
    default:
      return;
  }
  e.preventDefault();
};
el("create").onclick = () => connect(makeCode(), true);
el("join").onsubmit = (e) => {
  e.preventDefault();
  connect(code.value.trim().toUpperCase());
};
code.oninput = () => {
  code.value = code.value.toUpperCase();
  el("notice").hidden = true;
};
el("practice").onclick = () => beginPractice();
el("copy").onclick = async () => {
  const url = invite(connection.code);
  if (navigator.share) {
    try {
      await navigator.share({ title: "Bump Bay", text: "Join my raft duel in Bump Bay!", url });
      countPlay("share");
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    countPlay("share");
    el("copy").querySelector("span")!.textContent = "Link copied!";
  } catch {
    const input = el<HTMLInputElement>("invite");
    input.hidden = false;
    input.value = url;
    input.select();
  }
};
el("cancel").onclick =
  el("stop").onclick =
  el("home").onclick =
  el("confirm").onclick =
    () => menu();
el("again").onclick = () => {
  if (practice) beginPractice();
  else if (state) {
    sending = connection.send({ type: "again", serial: state.serial });
    render();
  }
};
el("lock").onclick = lock;
el("help").onclick = () => help.showModal();
el("sound").onclick = () => {
  const quiet = toggle();
  document.body.classList.toggle("silent", quiet);
  el("sound").setAttribute("aria-label", quiet ? "Enable sound" : "Mute sound");
};
el("leave").onclick = () => quit.showModal();
window.addEventListener("pointerdown", enable);
window.addEventListener("keydown", enable);
window.addEventListener("resize", refreshSize);
for (const i of sides) mascot(seats[i].querySelector("canvas")!.getContext("2d")!, i, 78, 95, 62);
show("start");
void document.fonts
  .load("32px Changa")
  .catch(() => {})
  .then(() => requestAnimationFrame(animate));
const requested = new URL(location.href).searchParams.get("room");
// A real seat belongs to the server. Only keep its public room code and local aim here.
const session = checkpoint("bump-bay", () => {
  if (screen === "connecting") return undefined;
  if (!practice && connection.code)
    return {
      code: connection.code,
      serial: state?.serial,
      direction: replay ? null : direction,
      power: Number(power.value),
    };
  if (!practice || !state || state.match.winner !== null) return null;
  return { match: state.match, direction: replay ? null : direction, power: Number(power.value) };
});
const saved = session.initial;
function restoreAim() {
  if (saved && typeof saved.direction === "number" && saved.power >= 0 && saved.power <= 100)
    aim(saved.direction, saved.power / 100);
}
if (requested) connect(requested.toUpperCase());
else if (saved?.match) {
  const m = saved.match;
  if (
    fits(m, newRound()) &&
    m.winner === null &&
    Number.isInteger(m.round) &&
    m.round >= 1 &&
    Number.isInteger(m.turn) &&
    m.turn >= 0 &&
    m.turn < rings.length &&
    m.positions.length === 2 &&
    m.positions.every((p) => fits(p, { x: 0, y: 0 })) &&
    m.score.length === 2 &&
    m.score.every((n) => Number.isInteger(n) && n >= 0 && n < 3)
  ) {
    beginPractice(m);
    restoreAim();
    render();
  }
}
