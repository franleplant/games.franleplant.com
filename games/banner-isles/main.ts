import { checkpoint, fits, indexIn } from "../../src/checkpoint.ts";
import { gameAudio, gameOutput, releaseGameAudio } from "../../src/audio-session.ts";
import { shareButton } from "../../src/share.ts";
import {
  actions,
  bonus,
  canSail,
  charts,
  choices,
  next,
  ready,
  rounds,
  sail,
  score,
  start,
  winner,
  type Move,
  type Position,
} from "./game.ts";
import { ordersFor } from "./captain.ts";
import {
  celebrate,
  delay,
  draw,
  grow,
  journey,
  layout,
  nodes,
  ocean,
  points,
  preview,
} from "./chart.ts";

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const sound = get<HTMLButtonElement>("sound");
const guide = get<HTMLDialogElement>("guide");
const setup = get<HTMLDialogElement>("setup");
const result = get<HTMLDialogElement>("result");
const chart = get<HTMLSelectElement>("chart");
const level = get<HTMLSelectElement>("level");
const undo = get<HTMLButtonElement>("undo");
const end = get<HTMLButtonElement>("end");
const reset = get<HTMLButtonElement>("new");
const help = get<HTMLButtonElement>("help");
const dots = document.querySelectorAll(".moves i");
let map = charts[0],
  difficulty = 0;
let game = start(map);
let previous: Position[] = [];
let selected = -1,
  busy = false,
  message = "";
let muted = false;
try {
  muted = localStorage.getItem("banner-isles-mute") === "yes";
} catch {}

function soundLabel() {
  const label = muted ? "Unmute" : "Mute";
  sound.setAttribute("aria-label", label);
  sound.title = label + " (M)";
  sound.querySelector("use")!.setAttribute("href", muted ? "#muteIcon" : "#soundIcon");
}
function chime(...notes: number[]) {
  if (muted) return;
  const ctx = gameAudio();
  if (!ctx) return;
  notes.forEach((note, i) => {
    const osc = ctx.createOscillator(),
      volume = ctx.createGain();
    const t = ctx.currentTime + i * 0.085;
    osc.type = "triangle";
    osc.frequency.value = note;
    volume.gain.setValueAtTime(0.001, t);
    volume.gain.exponentialRampToValueAtTime(0.17, t + 0.014);
    volume.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
    osc.connect(volume).connect(gameOutput(ctx));
    osc.start(t);
    osc.stop(t + 0.34);
  });
}
sound.onclick = () => {
  muted = !muted;
  if (muted) releaseGameAudio();
  try {
    localStorage.setItem("banner-isles-mute", muted ? "yes" : "no");
  } catch {}
  soundLabel();
  chime(440, 660);
};

function advice(title: string, detail: string) {
  get("hint").textContent = title;
  get("sub").textContent = detail;
}
function guideMove(hover = -1) {
  const done = winner(game);
  if (done !== null) return advice(outcome(done), reason(done));
  if (game.side === 2)
    return advice(message || "The rival is plotting a course…", "Watch the red fleet.");
  if (busy) return advice(message, "One ship stays to guard the island.");
  if (game.moves === actions || !choices(map, game).length)
    return advice(
      "End your turn to let Red sail.",
      previous.length ? "You can still undo your moves." : "There are no open routes.",
    );
  if (selected < 0) {
    if (hover >= 0) {
      const i = game.islands[hover];
      if (i.owner === 1 && ready(game, hover)) {
        return advice(
          `Send ${ships(i.ships - 1)} from here.`,
          "One ship stays to guard the island.",
        );
      }
    }
    return advice("Select a blue island to sail.", "Hold the most islands or take the red castle.");
  }
  const moving = game.islands[selected].ships - 1;
  if (hover >= 0 && map.links[selected].includes(hover)) {
    const i = game.islands[hover];
    if (!canSail(map, game, selected, hover))
      return advice(
        `Need ${ships(i.ships + 1)} to capture.`,
        `You can send ${ships(moving)}. One stays behind.`,
      );
    const friendly = i.owner === 1;
    return advice(
      friendly ? "Reinforce this island." : "Capture this island.",
      `${moving} ${friendly ? "+" : "−"} ${i.ships} = ${ships(moving + (friendly ? i.ships : -i.ships))} after landing.`,
    );
  }
  return advice(
    `Choose where to send ${ships(moving)}.`,
    "Take a marked island or reinforce an ally.",
  );
}
function ships(n: number) {
  return n === 1 ? "1 ship" : n + " ships";
}
const match = checkpoint("banner-isles", () =>
  busy
    ? undefined
    : winner(game) !== null
      ? null
      : { map: charts.indexOf(map), difficulty, game, previous, selected },
);
function restoreMatch() {
  const data = match.initial;
  if (!data || !indexIn(data.map, charts) || ![0, 1, 2].includes(data.difficulty)) return;
  const chart = charts[data.map];
  const valid = (p: Position) =>
    fits(p, start(chart)) &&
    p.side === 1 &&
    p.islands.length === chart.initial.length &&
    p.islands.every(
      (i, j) =>
        i?.kind === chart.initial[j].kind &&
        [0, 1, 2].includes(i.owner) &&
        Number.isSafeInteger(i.ships) &&
        i.ships >= 0,
    ) &&
    p.used.every((i) => indexIn(i, p.islands)) &&
    p.moves >= 0 &&
    p.moves <= actions &&
    p.round >= 1 &&
    p.round <= rounds;
  if (
    !valid(data.game) ||
    !Array.isArray(data.previous) ||
    data.previous.length > actions ||
    !data.previous.every(valid)
  )
    return;
  map = chart;
  difficulty = data.difficulty;
  game = data.game;
  previous = data.previous;
  selected = indexIn(data.selected, game.islands) ? data.selected : -1;
}
function render() {
  match.save();
  draw(map, game, selected, busy);
  const done = winner(game) !== null;
  get("blue").textContent = String(score(game, 1).count);
  get("red").textContent = String(score(game, 2).count);
  get("round").textContent = String(Math.min(rounds, game.round));
  get("turn").textContent = done ? "Game over" : game.side === 1 ? "Your turn" : "Rival’s turn";
  const left = done ? 0 : actions - game.moves;
  dots.forEach((d, i) => d.classList.toggle("on", left > i));
  get("moves").textContent = done ? "Final score" : left === 1 ? "1 move" : left + " moves";
  end.disabled = busy;
  if (done) end.textContent = "Results";
  else if (!end.querySelector("svg")) end.innerHTML = 'End turn <svg><use href="#endIcon"/></svg>';
  undo.disabled = busy || done || !previous.length;
  reset.disabled = help.disabled = busy;
  guideMove();
}
function outcome(side: number) {
  return side === 0 ? "A draw" : side === 1 ? "Victory!" : "Defeat";
}
function reason(side: number) {
  if (game.round <= rounds)
    return side === 1 ? "You captured the red castle." : "Red captured your castle.";
  if (!side) return "Both fleets hold equal islands and ships.";
  if (score(game, 1).count === score(game, 2).count)
    return side === 1
      ? "Islands tied. Your larger fleet wins."
      : "Islands tied. Red’s larger fleet wins.";
  return side === 1
    ? "You hold more islands after 10 rounds."
    : "Red holds more islands after 10 rounds.";
}
function totals(side: 1 | 2) {
  const s = score(game, side);
  return `<p><b>${side === 1 ? "You" : "Rival"}</b> ${s.count} ${s.count === 1 ? "island" : "islands"} · ${ships(s.ships)}</p>`;
}
function showResult() {
  const won = winner(game)!;
  get("outcome").textContent = outcome(won);
  get("reason").textContent = reason(won);
  get("totals").innerHTML = totals(1) + totals(2);
  shareButton(
    get("share"),
    () => `I held ${score(game, 1).count} islands on ${map.name} in Banner Isles. Your turn!`,
  );
  result.returnValue = "";
  result.showModal();
}
async function finish() {
  render();
  const won = winner(game);
  if (won === 1) chime(392, 523, 659, 784, 1047);
  else chime(392, 330, 294, 196);
  await delay(520);
  busy = false;
  render();
  showResult();
}
async function travel(move: Move) {
  const target = game.islands[move.to];
  const capture = target.owner !== game.side;
  message =
    game.side === 1
      ? "Your fleet is sailing…"
      : capture
        ? "Red is claiming an island…"
        : "Red is moving ships…";
  chime(game.side === 1 ? 440 : 247, game.side === 1 ? 523 : 294);
  render();
  await journey(move, game);
  game = sail(map, game, move);
  if (capture) {
    celebrate(move.to, game.side === 1 ? "#267dff" : "#ff5e51");
    if (game.side === 1) chime(523, 659, 784);
    else chime(330, 262);
  } else chime(349, 440);
}
async function moveFleet(move: Move) {
  busy = true;
  selected = -1;
  previous.push(game);
  await travel(move);
  if (winner(game) !== null) return finish();
  busy = false;
  render();
}
function choose(id: number) {
  if (busy || winner(game) !== null) return;
  const island = game.islands[id];
  if (id === selected || id < 0) {
    selected = -1;
    render();
  } else if (selected >= 0 && map.links[selected].includes(id)) {
    if (canSail(map, game, selected, id)) void moveFleet({ from: selected, to: id });
    else {
      chime(180);
      guideMove(id);
    }
  } else if (game.moves === actions) {
    guideMove();
  } else if (island.owner !== 1) {
    chime(196);
    if (selected >= 0) advice("No direct route.", "Follow a dotted line to a marked island.");
    else
      advice(
        island.kind === "mill" ? "Windmills grow by 2 per turn." : "Select a blue island first.",
        `Send at least ${ships(island.ships + 1)} to capture this island.`,
      );
  } else if (!ready(game, id)) {
    chime(196);
    advice(
      game.used.includes(id) ? "This island must wait a turn." : "One ship must stay behind.",
      "Choose another island or end your turn.",
    );
  } else if (!choices(map, game).some((m) => m.from === id)) {
    chime(196);
    advice("No open routes from here.", "Reinforce this island or wait for more ships.");
  } else {
    selected = id;
    chime(392, 523);
    render();
    if (bonus(island)) get("sub").textContent = "This island grows by two ships per turn.";
  }
}

undo.onclick = () => {
  if (!previous.length || busy) return;
  game = previous.pop()!;
  selected = -1;
  chime(440, 330);
  render();
};
end.onclick = async () => {
  if (busy) return;
  if (winner(game) !== null) return showResult();
  busy = true;
  previous = [];
  selected = -1;
  const before = game;
  game = next(game);
  message = "";
  chime(330, 247);
  render();
  grow(before, game);
  await delay(game.round === 1 ? 390 : 640);
  const orders = ordersFor(map, game, difficulty);
  if (!orders.length) {
    message = "Red holds position.";
    render();
    await delay(650);
  }
  for (const move of orders) {
    await travel(move);
    if (winner(game) !== null) return finish();
    message = "";
    render();
    await delay(320);
  }
  const redTurn = game;
  game = next(game);
  if (winner(game) !== null) return finish();
  busy = false;
  chime(392, 523, 659);
  render();
  grow(redTurn, game);
};

function resize() {
  const focus = nodes.indexOf(document.activeElement as SVGGElement);
  layout(map);
  draw(map, game, selected, busy);
  nodes[focus]?.focus({ preventScroll: true });
}
function restart() {
  game = start(map);
  selected = -1;
  previous = [];
  chime(392, 523, 659);
  resize();
  render();
}
chart.innerHTML = charts.map((c, i) => `<option value="${i}">${c.name}</option>`).join("");
chart.onchange = () => preview(charts[+chart.value]);
reset.onclick = () => {
  chart.value = String(charts.indexOf(map));
  level.value = String(difficulty);
  preview(map);
  setup.returnValue = "";
  setup.showModal();
};
help.onclick = () => guide.showModal();
setup.onclose = () => {
  if (setup.returnValue !== "play") return;
  map = charts[+chart.value];
  difficulty = +level.value;
  restart();
};
result.onclose = () => {
  if (result.returnValue === "again") restart();
  if (result.returnValue === "setup") reset.click();
};

function targetId(event: Event) {
  const group = (event.target as Element).closest<SVGGElement>(".island");
  return group ? Number(group.dataset.id) : -1;
}
const playfield = get("map");
playfield.onclick = (e) => choose(targetId(e));
playfield.onpointerover = (e) => {
  if (e.pointerType === "mouse" && !busy) guideMove(targetId(e));
};
playfield.onpointerleave = () => guideMove();
playfield.addEventListener("focusin", (e) => {
  if (nodes[targetId(e)]?.matches(":focus-visible")) guideMove(targetId(e));
});

function stepFocus(id: number, key: string) {
  if (id < 0) return nodes[0].focus();
  const from = points[id];
  const dx = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
  const dy = key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0;
  let best = Infinity,
    dst = id;
  points.forEach((p, i) => {
    const x = p.x - from.x,
      y = p.y - from.y;
    const along = x * dx + y * dy;
    const off = Math.abs(x * dy - y * dx);
    const distance = along + off * 2;
    if (along > 0 && along > off * 0.38 && distance < best) {
      best = distance;
      dst = i;
    }
  });
  nodes[dst].focus({ preventScroll: true });
}
document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector("dialog[open]")) return;
  const key = e.key.toLowerCase();
  if (e.repeat && !key.startsWith("arrow")) {
    if (key === " " || key === "enter") e.preventDefault();
    return;
  }
  const id = targetId(e);
  if (key === "m") sound.click();
  else if (key === "r") reset.click();
  else if (key === "?" || key === "h") help.click();
  else if (key === "u") undo.click();
  else if (key === "e") end.click();
  else if (key === "escape") choose(-1);
  else if ((key === "enter" || key === " ") && id >= 0) choose(id);
  else if (key.startsWith("arrow")) stepFocus(id, e.key);
  else return;
  e.preventDefault();
});
restoreMatch();
soundLabel();
ocean();
resize();
render();
new ResizeObserver(() => requestAnimationFrame(resize)).observe(playfield);
