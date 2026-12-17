import { checkpoint, indexIn } from "../../src/checkpoint.ts";
import { createGraphics } from "../../src/graphics.ts";
import {
  routes,
  regions,
  materials,
  daily,
  workshop,
  kit,
  type Site,
  type Bar,
  type Mat,
  bar,
  price,
  validPoint,
  X,
  Y,
  id,
  problem,
  same,
} from "./routes.ts";
import { Crossing, step } from "./engine.ts";
import { View } from "./view.ts";
import { Sound } from "./sound.ts";
import { icon } from "./icons.ts";
import {
  load,
  save,
  awards,
  Design,
  validDesign,
  type Change,
  type RecordBook,
} from "./logbook.ts";
import { paints } from "./models.ts";

const element = (id: string) => document.getElementById(id)!;
const ui = element("ui"),
  back = element("back"),
  toast = element("toast");
const overlay = element("draft") as HTMLCanvasElement;
const ctx = overlay.getContext("2d")!;
const view = createGraphics(() => new View(element("bay") as HTMLCanvasElement));
const sound = new Sound(),
  book = load();
sound.muted = book.mute;
const utcDay = () => new Date().toISOString().slice(0, 10);
const entry = (key: string): RecordBook => (book.sites[key] ??= { bars: [] });
const score = () =>
  routes.reduce(
    (sum, s, i) => sum + awards(s, entry(String(i))).filter(Boolean).length,
    0,
  );
const cleared = (i: number) => entry(String(i)).best != null;
const limits = [0, 4, 12, 24, 40],
  paintNames = ["Poppy", "Lagoon", "Honey", "Iris", "Peony"];
if ((!limits[book.paint] && book.paint !== 0) || limits[book.paint] > score())
  book.paint = 0;
if (!routes[book.last]) book.last = 0;
let workshopConfig = [6, 0, 2, 0];
let site: Site = routes[0],
  key = "",
  design = new Design(site),
  train: Crossing;
let mode: "cover" | "build" | "run" = "cover";
let dialog = "",
  tool: Mat = "pine",
  heavy = false,
  hints = false,
  stress = true,
  rate = 1;
let cursor = id(0, 0),
  selected = -1,
  hover = -1,
  keyboard = false;
let toastUntil = 0,
  resultDelay = 0,
  acc = 0,
  timer = 0,
  priorScore = 0,
  record = false;
let photo = false,
  saveWarning = false;
let inspected: Crossing | null = null,
  priorDialog = "",
  seekTime = 0;
const isLab = () => key.startsWith("lab");
const isDay = () => key.startsWith("day");
const campaign = () => !isLab() && !isDay();
function tell(msg: string, seconds = 2) {
  toast.textContent = msg;
  toastUntil = performance.now() + seconds * 1000;
  toast.className = "show";
}
function store(change: Change) {
  if (!save(book, change, key) && !saveWarning) {
    saveWarning = true;
    tell(
      "Local storage unavailable. Progress lasts until you close this tab.",
      5,
    );
  }
}
function reset() {
  inspected = null;
  photo = false;
  ui.hidden = false;
  train = new Crossing(site, design.bars, heavy);
  view.build(train, book.paint);
  acc = 0;
  resultDelay = 0;
}
function title() {
  site = { ...routes[5], biome: 0, channel: 0 };
  design = new Design(
    site,
    site.plan.map((b) =>
      bar(b.a > 60 ? b.a - 32 : b.a, b.b > 60 ? b.b - 32 : b.b, b.mat),
    ),
  );
  key = "";
  mode = "cover";
  dialog = "";
  heavy = false;
  view.terrain(site);
  reset();
  while (train.time < 2.48) train.tick();
  renderUI();
}
function start(k: string) {
  key = k;
  toast.className = "";
  if (isDay()) site = daily(Date.parse(k.slice(3)) / 86400000);
  else if (isLab()) {
    const [n, wind, cars, support] = workshopConfig;
    site = workshop(n, wind, cars, support);
  } else {
    book.last = Number(k);
    site = routes[book.last];
    store("last");
  }
  mode = "build";
  dialog = "";
  tool = "pine";
  heavy = false;
  design = new Design(site, entry(k).bars);
  hints = key === "0" && !cleared(0);
  selected = hover = -1;
  keyboard = false;
  cursor = id(0, 0);
  view.terrain(site);
  reset();
  renderUI();
}
function edit() {
  mode = "build";
  dialog = "";
  selected = hover = -1;
  reset();
  renderUI();
}
function change() {
  selected = -1;
  entry(key).bars = design.bars;
  store("design");
  reset();
  renderUI();
}
function motion() {
  if (mode !== "build") return;
  view.zoom = 1;
  view.panX = view.panY = 0;
  mode = "run";
  dialog = "";
  selected = hover = -1;
  rate = 1;
  toast.className = "";
  sound.cue("test");
  reset();
  renderUI();
}
function complete() {
  priorScore = score();
  record = false;
  if (train.won) {
    const r = entry(key);
    record =
      design.spent < (heavy ? (r.freight ?? Infinity) : (r.best ?? Infinity));
    if (r.best == null || design.spent <= r.best) r.winner = design.bars;
    r.best = Math.min(r.best ?? Infinity, design.spent);
    if (heavy) r.freight = Math.min(r.freight ?? Infinity, design.spent);
    store("crossing");
    sound.cue("win");
    for (let i = 0; i < 3; i++) view.burst(train.cars[0].x - i, 1, 4);
  } else sound.cue("lose");
  resultDelay = 0.79;
}
const n2 = (n: number) => String(n).padStart(2, "0");
function button(
  action: string,
  label: string,
  symbol = "",
  cl = "",
  tip = "",
  disabled = false,
) {
  return `<button data-act="${action}" class="${cl}" ${tip ? 'title="' + tip + '" aria-label="' + tip + '"' : ""} ${disabled ? "disabled" : ""}>${symbol ? icon(symbol) : ""}${label}</button>`;
}
const only = (
  action: string,
  symbol: string,
  tip: string,
  on = false,
  disabled = false,
) => button(action, "", symbol, "only " + (on ? "lit" : ""), tip, disabled);
const music = () =>
  only(
    "music",
    sound.muted ? "mute" : "music",
    sound.muted ? "Enable audio (M)" : "Mute audio (M)",
  );
const stars = (value: boolean[]) =>
  value
    .map((b) => `<i class="star ${b ? "gold" : ""}">${icon("star")}</i>`)
    .join("");
function cover() {
  const go =
    cleared(book.last) && book.last < 15 && !cleared(book.last + 1)
      ? book.last + 1
      : book.last;
  return `<div class="cover">
 <div class="side">${only("help", "book", "Field guide")}${music()}</div>
 <div class="brand"><div class="stamp"><b></b> ${icon("train")} <b></b></div>
 <h1>Trestle <em>&amp;</em> Tide</h1>
 <div class="subtitle">Coastal Railway Company</div></div>
 <div class="start">
 <div class="row">${button("route-" + go, score() || designExists() ? "Continue" : "Start building", "arrow", "primary reverse big")}
 ${button("routes", "Routes", "map", "big")}</div>
 <div class="row sub">${button("daily", "Daily", "daily")}${button("lab", "Workshop", "box")}${button("paint", score() + "/48", "star")}</div>
 </div></div>`;
}
function designExists() {
  return !!entry(String(book.last)).bars.length;
}
function guidance() {
  const hint = design.hint;
  if (hints && hint) {
    const k = kit[hint.mat];
    if (warning(hint)) return "Refund a beam to afford the suggested brace.";
    if (tool !== hint.mat) return `Choose ${k.label} for the next beam`;
    return selected === -1
      ? key === "0"
        ? "Join the pulsing dots. Tap each end or drag."
        : "Join the pulsing dots with " + k.label.toLowerCase() + "."
      : "Select the other end to fasten the beam.";
  }
  if (hints && !hint) return "Braces in place. Send the train!";
  if (selected !== -1) return "Select a lit joint • tap the first to cancel";
  if (key === "0" && !design.spent) return site.tip;
  if (isLab()) return "Free build • tap a beam to remove it";
  if (!design.spent) return site.tip;
  return "Tap a beam to remove it • light bulb for a hint";
}
function materialsBar() {
  return materials
    .slice(0, site.tier)
    .map((m, i) => {
      const k = kit[m];
      return button(
        "tool-" + m,
        `<span>${k.label}<small>${k.price} / unit</small></span>`,
        m,
        "material " + m + (tool === m ? " active" : ""),
        k.label + " (" + (i + 1) + ") • up to " + k.span + " units",
      );
    })
    .join("");
}
function game() {
  const build = mode === "build",
    r = entry(key);
  const supply = isLab()
    ? design.spent + " spent"
    : design.spent + " / " + site.budget;
  const cars = site.cargo + (heavy ? 1 : 0);
  const info = `<div class="info">
 ${button("routes", campaign() ? n2(+key + 1) : isDay() ? "D" : "W", "", "badge", "Select crossing")}
 <div><h3>${site.name}</h3><small>${cars === 0 ? "Engine" : cars + (cars === 1 ? " car" : " cars")} ${site.wind ? " • " + (site.wind === 1 ? "Wind" : "Gale") : site.floats.length ? " • Tide" : " • Calm"}</small></div></div>`;
  const cost = `<div class="budget"><div><small>Cost</small><strong>${supply}</strong></div>
 <div class="meter"><i style="width:${isLab() ? 0 : (100 * design.spent) / site.budget}%"></i></div>
 ${isLab() ? "" : `<span>${icon("star")} Target ${site.par} ${r.best != null ? "· Best " + r.best : ""}</span>`}</div>`;
  const status = `<div class="sailing"><small id="status">Crossing</small><div class="meter"><i id="distance"></i></div></div>`;
  const top = `<div class="top">${info}${build ? cost : status}<div class="row">${!build && !inspected ? only("photo", "camera", "Photo mode (C) • tap to resume") : ""}${music()}${only("pause", "pause", "Pause (P)")}</div></div>`;
  const send = button(
    "send",
    heavy ? "Freight" : "Send train",
    "train",
    "primary send",
    "Send train (Space)",
  );
  const buildTools = `<div class="dock">
 <div class="note" id="guidance">${guidance()}</div>
 <div class="tray">
 <div class="row tools">
 ${only("undo", "undo", "Undo (Z)", false, !design.undo.length)}${only("redo", "redo", "Redo (Y)", false, !design.redo.length)}${only("clear", "clear", "Clear bridge", false, !design.bars.length)}
 ${only("zoom", view.zoom > 1 ? "minus" : "zoom", "Zoom • drag background to pan (+)", view.zoom > 1)}
 ${isLab() ? only("lab", "map", "Workshop setup") : only("hint", "hint", "Show a blueprint (H)", hints)}
 ${only("heavy", "box", "Heavy freight (G)", heavy)}${only("help", "book", "Field guide (?)")}
 </div>
 <div class="row choice">${materialsBar()}${send}</div></div>
 </div>`;
  if (inspected) return top + inspection();
  return (
    top +
    (build
      ? buildTools
      : `<div class="dock running">
 <div class="note" id="load">Preparing the engine</div>
 <div class="row tray">${button("edit", "Edit", "pencil")}${only("stress", "pulse", "Highlight stress", stress)}
 ${only("inspect", "zoom", "Inspect forces (I)")}${button("rate", rate + "×", "step", "speed", "Change speed")}${button("replay", "Retry", "undo")}</div></div>`)
  );
}
const dispatches = [
  [
    "Bring the saw crew back to Old Mill.",
    "The saws are turning again. The first timber shipment leaves at dawn.",
  ],
  [
    "Deliver steel rails to the bluff before the gale.",
    "The bluff has its rails. A cable train is waiting for you at Skyhooks.",
  ],
  [
    "Carry cable drums north before the bay freezes.",
    "The coast is connected as far as Whaleback. One lighthouse is still dark.",
  ],
  [
    "Get the last fuel train to the lighthouse.",
    "The keeper lights the lamp. Fishing boats follow its beam into port.",
  ],
];
const actions = (...buttons: string[]) =>
  '<div class="actions">' + buttons.join("") + "</div>";
const primary = (act: string, text: string, symbol = "arrow") =>
  button(act, text, symbol, "primary");
function panel() {
  const resume = primary("close", mode === "cover" ? "Back" : "Resume", "ok");
  if (dialog === "routes") {
    const list = regions
      .map(
        (label, j) =>
          `<section><h4>${label}</h4><p>${dispatches[j][0]}</p><div class="tiles">${routes
            .slice(j * 4, j * 4 + 4)
            .map((s, k) => {
              const i = j * 4 + k;
              return button(
                "route-" + i,
                `<b>${n2(i + 1)}</b><span>${s.name}</span><span>${stars(awards(s, entry(String(i))))}</span>`,
                "",
                "tile " + (String(i) === key ? "current" : ""),
                "",
                i > 0 && !cleared(i - 1) && !cleared(i),
              );
            })
            .join("")}</div></section>`,
      )
      .join("");
    return `<h2>Coast line</h2><p>${score()} of 48 stars • Deliver a train to open the next route.</p>${list}${actions(button("daily", "Daily", "daily"), button("lab", "Workshop", "box"), button("paint", "Paint", "train"))}`;
  }
  if (dialog === "help")
    return `<h2>Field guide</h2>
 <p>Keep the railway upright until the last car reaches the far shore.</p>
 <h4>Build triangles</h4><p>Tap two dots or drag between them. Gold joints are fixed. White rail joints carry the train. Beams connect at their ends only. The train fits between trusses above the track.</p>
 <p>Tap a beam to refund it, or redraw it in another material to replace it. Zoom in and drag the background to reach small joints.</p>
 <h4>Materials</h4><p>Timber reaches one diagonal. Steel unlocks at 05 and reaches two across and one up. Cables unlock at 09, reach 4.25 units and only pull. Pontoons move with the tide.</p>
 <h4>Three stars</h4><p>Deliver the train, meet the cost target and carry heavy freight. Use the crate button to add a car and increase axle loads. Stars accumulate across designs.</p>
 <h4>Controls</h4><p>Arrows or WASD move. Enter selects a joint. 1–3 switch tools. Z / Y undo and redo. H shows a suggested brace. Space sends the train or changes speed. G switches freight. I inspects a crossing. Drag to orbit during a test. C freezes the scene for a photo. Tap to resume. R edits. P pauses. M mutes.</p>
 ${actions(resume)}`;
  if (dialog === "paint")
    return `<h2>Engine shed</h2><p>Earn route stars to unlock new liveries.</p><div class="paints">${limits.map((limit, i) => button("paint-" + i, `<i style="background:#${paints[i].toString(16).padStart(6, "0")}"></i>${paintNames[i]} ${score() < limit ? limit + " ★" : ""}`, book.paint === i ? "ok" : "", "", "", score() < limit)).join("")}</div>${actions(resume)}`;
  if (dialog === "lab") {
    return `<h2>Workshop</h2><p>Unlimited budget. Each setup keeps its own design.</p>${["Span", "Wind", "Cars", "Supports"].map((label, i) => `<div class="config">${button("less-" + i, "−")}<b>${label} · ${i === 1 ? ["Calm", "Breeze", "Gale"][workshopConfig[i]] : i === 3 ? ["Shores", "Towers", "Pontoons", "Pier"][workshopConfig[i]] : workshopConfig[i]}</b>${button("more-" + i, "+")}</div>`).join("")}${actions(primary("free", "Build", "pencil"))}`;
  }
  if (dialog === "clear")
    return `<h2>Clear the span?</h2><p>All materials will be refunded. You can undo this.</p>${actions(button("close", "Cancel"), primary("wipe", "Clear bridge", "clear"))}`;
  if (dialog === "pause")
    return `<h2>On hold</h2><p>${site.tip}</p>
 ${actions(resume, button("help", "Guide", "book"), button("routes", "Routes", "map"), button("paint", "Engine", "train"), entry(key).winner ? button("recall", "Recall best", "undo") : "", isLab() ? button("lab", "Settings", "box") : "", button("home", "Title", "home"))}`;
  if (dialog === "fail") {
    const snapped = train.links.filter((l) => l.broken).length;
    return `<h2>${snapped ? "Bridge failure" : "Off the rails"}</h2><p>${train.reason}</p><p>${snapped} ${snapped === 1 ? "break" : "breaks"} • Peak load ${Math.round(train.peak * 100)}%</p>
  ${actions(primary("edit", "Edit bridge", "pencil"), button("inspect", "Inspect", "pulse"), button("replay", "Replay", "undo"), isLab() ? "" : button("suggest", "Hint", "hint"))}`;
  }
  if (dialog === "win") {
    const r = entry(key);
    const goals = ["Train delivered", "Cost ≤ " + site.par, "Heavy freight"];
    const newPaint = limits.findIndex((a) => priorScore < a && score() >= a);
    const last = campaign() && +key === routes.length - 1;
    return `<h2>${last ? "Line complete!" : isDay() ? "Dispatch complete" : "All aboard!"}</h2>
  <p>${record ? "New best • " : ""}${design.spent} spent • ${Math.round(train.peak * 100)}% peak load</p>
  ${
    isLab()
      ? ""
      : awards(site, r)
          .map(
            (ok, i) =>
              `<div class="goal">${stars([ok])}${goals[i]}${ok ? icon("ok") : ""}</div>`,
          )
          .join("")
  }
  ${newPaint > 0 ? `<p>Engine paint unlocked • ${paintNames[newPaint]}</p>` : ""}
  ${campaign() && +key % 4 === 3 ? `<p>${dispatches[Math.floor(+key / 4)][1]}</p>` : ""}
  ${last ? `<p>You reopened all sixteen crossings with ${score()} stars. The daily train departs on a new route at midnight UTC.</p>` : ""}
  ${actions(campaign() && !last ? primary("route-" + (+key + 1), "Next route") : primary("routes", "Routes", "map"), button("edit", "Edit", "pencil"), button("inspect", "Inspect", "pulse"), !heavy ? button("freight", "Try freight", "box") : button("replay", "Replay", "undo"))}`;
  }
  return "";
}
function renderUI() {
  const focused = ui.querySelector<HTMLButtonElement>(".panel button:focus")
    ?.dataset.act;
  const scroll = ui.querySelector(".panel")?.scrollTop ?? 0;
  back.hidden = mode !== "cover" || !!dialog;
  ui.innerHTML =
    (mode === "cover" ? cover() : game()) +
    (dialog
      ? `<div class="shade"><div class="panel ${dialog}" role="dialog" aria-modal="true" aria-label="${dialog}">${only("close", "close", "Close")}${panel()}</div></div>`
      : "");
  ui.firstElementChild?.toggleAttribute("inert", !!dialog);
  if (dialog) {
    for (const child of ui.children)
      if (!child.classList.contains("shade")) child.setAttribute("inert", "");
    if (focused) {
      const next = ui.querySelector<HTMLButtonElement>(
        `.panel button[data-act="${focused}"]:enabled`,
      );
      if (next) {
        ui.querySelector<HTMLElement>(".panel")!.scrollTop = scroll;
        next.focus({ preventScroll: true });
      }
    }
  }
  updateMeters();
}
function updateMeters() {
  if (mode !== "run" || inspected) return;
  element("distance").style.width = train.progress * 100 + "%";
  element("status").textContent = train.won
    ? "Delivered"
    : train.reason
      ? "Derailment"
      : "Crossing " + Math.round(train.progress * 100) + "%";
  element("load").textContent =
    "Peak load " +
    Math.round(train.peak * 100) +
    "% • " +
    (train.reason
      ? "Return to edit"
      : stress
        ? "Red beams are at risk"
        : "Drag to orbit");
}
function closePanel() {
  if (
    dialog === "win" ||
    dialog === "fail" ||
    (!inspected && train.finished && mode === "run" && resultDelay <= 0)
  ) {
    edit();
    return;
  }
  dialog = "";
  renderUI();
}
function act(a: string) {
  if (touch || a === "pause") cancelInput();
  sound.open();
  if (a !== "send") sound.cue("click");
  const [action, b] = a.split("-");
  switch (action) {
    case "close":
      closePanel();
      return;
    case "photo":
      photo = !photo;
      ui.hidden = photo;
      toast.className = "";
      break;
    case "home":
      title();
      return;
    case "route":
      start(b);
      return;
    case "daily":
      start("day" + utcDay());
      tell("Daily dispatch • " + key.slice(3) + " UTC");
      return;
    case "free":
      start("lab" + workshopConfig.join("_"));
      return;
    case "more":
    case "less": {
      const i = Number(b),
        lo = [3, 0, 0, 0][i],
        hi = [12, 2, 6, 3][i];
      workshopConfig[i] =
        lo +
        ((workshopConfig[i] -
          lo +
          (action === "more" ? 1 : -1) +
          (hi - lo + 1)) %
          (hi - lo + 1));
      break;
    }
    case "paint":
      if (b !== undefined) {
        book.paint = +b;
        store("paint");
        view.build(train, book.paint);
      }
      dialog = "paint";
      break;
    case "help":
    case "pause":
    case "routes":
    case "clear":
    case "lab":
      dialog = action;
      break;
    case "music":
      sound.toggle();
      book.mute = sound.muted;
      store("mute");
      break;
    case "send":
      motion();
      return;
    case "undo":
      design.back();
      change();
      return;
    case "redo":
      design.forward();
      change();
      return;
    case "wipe":
      dialog = "";
      design.change([]);
      change();
      return;
    case "tool":
      tool = b as Mat;
      tell(
        tool === "pine"
          ? "Timber • 1 diagonal"
          : tool === "steel"
            ? "Steel • 2 across, 1 up"
            : "Cable • pulls only • 4.25 units",
      );
      break;
    case "hint":
      if (!isLab()) hints = !hints;
      selected = -1;
      break;
    case "zoom":
      view.zoom = view.zoom > 1 ? 1 : 1.72;
      view.panX = view.panY = 0;
      break;
    case "heavy":
      heavy = !heavy;
      reset();
      tell(
        heavy
          ? "Heavy freight • extra car and 37% more weight"
          : "Standard service",
      );
      break;
    case "suggest":
      hints = true;
      edit();
      return;
    case "freight":
      heavy = true;
      edit();
      tell("Heavy freight • extra car and 37% more weight");
      return;
    case "edit":
      edit();
      return;
    case "inspect":
      if (!inspected) {
        priorDialog = dialog;
        dialog = "";
        seekTime = Math.max(0, train.peakAt - 0.0034);
        inspected = new Crossing(site, design.bars, heavy);
      } else {
        inspected = null;
        dialog = priorDialog;
      }
      break;
    case "recall": {
      const winner = entry(key).winner;
      if (winner) {
        const checked = validDesign(site, winner);
        if (checked.length !== winner.length) {
          tell("Could not restore this layout. Your current bridge is safe.");
          return;
        }
        design.change(checked);
        change();
        edit();
      }
      return;
    }
    case "replay":
      mode = "build";
      motion();
      return;
    case "rate":
      rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1;
      break;
    case "stress":
      stress = !stress;
      break;
  }
  renderUI();
}
ui.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>(
    "button[data-act]",
  );
  if (button && !button.disabled && (!dialog || button.closest(".panel")))
    act(button.dataset.act!);
});

type XY = { x: number; y: number };
type Touch = {
  i: number;
  p: XY;
  last: XY;
  pan: boolean;
  drag: boolean;
  id: number;
};
let touch: Touch | null = null;
let pointer: XY = { x: 0, y: 0 };
const screen = (i: number) => view.project(X(i), Y(i));
const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
function eachPoint(fn: (i: number) => void) {
  for (let y = -2; y <= 3; y++)
    for (let x = 0; x <= site.n; x++) {
      const i = id(x, y);
      if (validPoint(site, i)) fn(i);
    }
}
function nearest(p: XY) {
  let best = -1,
    min = Math.min(38, view.unit * 0.5);
  eachPoint((i) => {
    const d = dist(p, screen(i));
    if (d < min) {
      best = i;
      min = d;
    }
  });
  return best;
}
function beamAt(p: XY) {
  let min = Math.min(15, view.unit * 0.31),
    best: Bar | undefined;
  for (const l of design.bars) {
    const a = screen(l.a),
      b = screen(l.b);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
    );
    const d = dist(p, { x: a.x + t * dx, y: a.y + t * dy });
    if (d < min) {
      best = l;
      min = d;
    }
  }
  return best;
}
function warning(b: Bar) {
  return problem(
    site,
    b,
    design.bars.filter((l) => !same(l, b)),
  );
}
function choose(i: number) {
  if (i === selected) {
    selected = -1;
  } else if (selected < 0) {
    selected = i;
    sound.cue("click");
  } else {
    const b = bar(i, selected, tool);
    const issue = design.toggle(b);
    if (issue) {
      tell(issue);
      sound.cue("reject");
      return;
    }
    sound.cue("place");
    view.burst(X(i), Y(i), 1, kit[tool].color);
    cursor = i;
    change();
    return;
  }
  element("guidance").textContent = guidance();
}
const xy = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
overlay.addEventListener("pointerdown", (e) => {
  if (touch || dialog || mode === "cover") return;
  sound.open();
  keyboard = false;
  const p = xy(e),
    i = nearest(p);
  overlay.setPointerCapture(e.pointerId);
  touch = {
    id: e.pointerId,
    i,
    p,
    last: p,
    pan: i < 0 && view.zoom > 1,
    drag: false,
  };
  pointer = p;
  hover = i;
});
function pan(dx: number, dy: number) {
  const maxX = site.n * 0.5,
    maxY = 2.5;
  view.panX = Math.max(-maxX, Math.min(maxX, view.panX - dx / view.unit));
  view.panY = Math.max(-maxY, Math.min(maxY, view.panY + dy / view.unit));
}
overlay.addEventListener("pointermove", (e) => {
  if (dialog || mode === "cover" || (touch && e.pointerId !== touch.id)) return;
  pointer = xy(e);
  keyboard = false;
  hover = nearest(pointer);
  if (!touch) return;
  const dx = pointer.x - touch.last.x,
    dy = pointer.y - touch.last.y;
  if (!touch.drag && dist(pointer, touch.p) > 7) {
    touch.drag = true;
    if (mode === "build" && touch.i >= 0) selected = touch.i;
  }
  touch.last = pointer;
  if (!touch.drag) return;
  if (inspected) return;
  if (mode === "run") {
    view.yaw = Math.max(-0.86, Math.min(1.4, view.yaw - dx * 0.008));
    view.tilt = Math.max(-0.16, Math.min(0.45, view.tilt + dy * 0.004));
  } else if (touch.pan) pan(dx, dy);
});
function cancelInput() {
  touch = null;
  selected = hover = -1;
  const note = document.getElementById("guidance");
  if (note) note.textContent = guidance();
}
function lostPointer(e: PointerEvent) {
  if (touch?.id === e.pointerId) cancelInput();
}
overlay.addEventListener("pointercancel", lostPointer);
overlay.addEventListener("lostpointercapture", lostPointer);
window.addEventListener("blur", cancelInput);
overlay.addEventListener("pointerup", (e) => {
  if (!touch || touch.id !== e.pointerId) return;
  const t = touch;
  touch = null;
  if (photo && !t.drag) {
    act("photo");
    return;
  }
  if (dialog || mode !== "build") return;
  const p = xy(e),
    i = nearest(p);
  hover = -1;
  if (t.drag && t.i >= 0) {
    if (i >= 0 && i !== t.i) choose(i);
    else {
      selected = -1;
      element("guidance").textContent = guidance();
    }
  } else if (!t.drag) {
    const beam = beamAt(p);
    const center = i < 0 || dist(p, screen(i)) > Math.min(view.unit * 0.32, 23);
    if (beam && selected < 0 && center) {
      design.remove(beam);
      sound.cue("click");
      change();
    } else if (i >= 0) choose(i);
    else {
      selected = -1;
      element("guidance").textContent = guidance();
    }
  }
});
overlay.addEventListener(
  "wheel",
  (e) => {
    if (mode !== "build" || dialog) return;
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) > 40) {
      view.zoom = Math.min(
        2.5,
        Math.max(
          1,
          view.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.018 : 0.003)),
        ),
      );
      if (view.zoom === 1) view.panX = view.panY = 0;
      renderUI();
    } else if (view.zoom > 1) pan(-e.deltaX, -e.deltaY);
  },
  { passive: false },
);
function keyMove(dx: number, dy: number) {
  ui.querySelector<HTMLElement>(":focus")?.blur();
  let x = X(cursor) + dx,
    y = Y(cursor) + dy;
  while (x >= 0 && x <= site.n && y >= -2 && y <= 3) {
    if (validPoint(site, id(x, y))) {
      cursor = id(x, y);
      break;
    }
    x += dx;
    y += dy;
  }
  const p = screen(cursor);
  const margin = view.H < 520 ? 73 : 130;
  pan(
    p.x < 40 ? 40 - p.x : p.x > view.W - 40 ? view.W - 40 - p.x : 0,
    p.y < margin
      ? margin - p.y
      : p.y > view.H - margin
        ? view.H - margin - p.y
        : 0,
  );
  keyboard = true;
  hover = cursor;
}
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (photo) {
    act("photo");
    return;
  }
  if (k === "c" && mode === "run" && !dialog && !inspected) {
    act("photo");
    return;
  }
  if (k === "tab") return;
  if (
    document.activeElement instanceof HTMLInputElement &&
    k.startsWith("arrow")
  )
    return;
  if (
    e.repeat &&
    ![
      "arrowleft",
      "arrowright",
      "arrowdown",
      "arrowup",
      "w",
      "a",
      "s",
      "d",
    ].includes(k)
  )
    return;
  if (
    (k === "enter" || k === " ") &&
    document.activeElement?.matches("a,button")
  )
    return;
  sound.open();
  if (k === "m") {
    act("music");
    return;
  }
  if (k === "escape" || k === "p") {
    if (dialog) closePanel();
    else if (inspected) act("inspect");
    else if (k === "escape" && selected >= 0) {
      selected = -1;
      renderUI();
    } else if (mode !== "cover") act("pause");
    return;
  }
  if (dialog || mode === "cover") {
    if (["arrowleft", "arrowright", "arrowdown", "arrowup"].includes(k)) {
      const buttons = [
        ...ui.querySelectorAll<HTMLButtonElement>(
          (dialog ? ".panel " : "") + "button:enabled",
        ),
      ];
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const direction = k === "arrowleft" || k === "arrowup" ? -1 : 1;
      const from = i < 0 && direction < 0 ? 0 : i;
      buttons[(from + direction + buttons.length) % buttons.length]?.focus();
      e.preventDefault();
    }
    if (k === "enter" || k === " ") {
      e.preventDefault();
      const target = ui.querySelector<HTMLButtonElement>(
        dialog ? ".panel .primary" : ".start .primary",
      );
      if (target) target.click();
      else if (dialog) closePanel();
    }
    return;
  }
  if (k === "i" && mode === "run") {
    act("inspect");
    return;
  }
  if (k === "r") {
    edit();
    return;
  }
  if (inspected) return;
  if (k === " ") {
    e.preventDefault();
    act(mode === "run" ? "rate" : "send");
    return;
  }
  if (mode === "run") {
    if (k === "enter") act("edit");
    return;
  }
  e.preventDefault();
  if (k === "enter" || k === "e") {
    keyboard = true;
    hover = cursor;
    choose(cursor);
  }
  if (k === "w" || k === "arrowup") keyMove(0, 1);
  if (k === "s" || k === "arrowdown") keyMove(0, -1);
  if (k === "a" || k === "arrowleft") keyMove(-1, 0);
  if (k === "d" || k === "arrowright") keyMove(1, 0);
  if (k === "z" || k === "backspace") act("undo");
  if (k === "y") act("redo");
  if (k === "h") act("hint");
  if (k === "g") act("heavy");
  if (k === "?" || k === "/") act("help");
  if (k === "+" || k === "=" || k === "-") act("zoom");
  if (materials.slice(0, site.tier)[+k - 1]) act("tool-" + materials[+k - 1]);
});
function circle(p: XY, r: number, fill: string, line: string, width: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = width;
  ctx.strokeStyle = line;
  ctx.stroke();
}
function segment(a: XY, b: XY, width: number, tint: string) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineWidth = width;
  ctx.strokeStyle = tint;
  ctx.stroke();
}
function drawing(now: number) {
  const { unit, W, H } = view;
  ctx.clearRect(0, 0, W, H);
  if (mode !== "build" || dialog) return;
  const selectedPoint = selected >= 0 ? screen(selected) : undefined;
  const r = Math.max(5, Math.min(11, unit * 0.159));
  const ink = "#13293a",
    cream = "#fff8da",
    gold = "#ffc632";
  const pulse = (1 + Math.sin(now * 0.005)) * 0.5;
  const hint = hints ? design.hint : undefined;
  if (hint) {
    const a = screen(hint.a),
      b = screen(hint.b);
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -now * 0.023;
    segment(a, b, 6, ink);
    segment(a, b, 3, kit[hint.mat].color);
    ctx.setLineDash([]);
  }
  const preview =
    selectedPoint && hover !== selected && hover >= 0
      ? bar(selected, hover, tool)
      : null;
  const err = preview ? warning(preview) : "";
  if (selectedPoint && (preview || touch?.drag)) {
    const b = preview ? screen(hover) : pointer;
    segment(selectedPoint, b, 8, ink);
    segment(selectedPoint, b, 5, err ? "#ff594d" : kit[tool].color);
    if (preview && !err) {
      const mx = (b.x + selectedPoint.x) / 2,
        my = (b.y + selectedPoint.y) / 2 - 19;
      ctx.fillStyle = ink;
      ctx.fillRect(mx - 18, my - 12, 36, 22);
      ctx.fillStyle = cream;
      ctx.font = "bold 14px Barlow,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(price(preview)), mx, my + 4);
    }
  }
  eachPoint((i) => {
    const p = screen(i),
      fixed = site.anchors.includes(i),
      float = site.floats.includes(i);
    const joint =
      fixed ||
      float ||
      Y(i) === 0 ||
      design.bars.some((b) => b.a === i || b.b === i);
    const active = selected === i || hover === i;
    const guide = hint && (hint.a === i || hint.b === i);
    const legal =
      selectedPoint && i !== selected && !warning(bar(selected, i, tool));
    if (guide) {
      circle(p, r + 6 + pulse * 5, "#ffe55e33", cream, 3);
      circle(p, r + 9 + pulse * 5, "transparent", ink, 1.5);
    }
    if (active) circle(p, r + 5, "#00ffcc77", "#74ffec", 3);
    if (joint || legal || active || guide) {
      const tint =
        selected === i
          ? "#55ffd6"
          : fixed
            ? gold
            : float
              ? "#51e7ff"
              : joint
                ? cream
                : kit[tool].color;
      const size = joint || guide ? r : r * 0.72;
      circle(p, size + 1, ink, cream, 1.4);
      circle(p, size * 0.8, tint, ink, 1);
      if (fixed || float || selected === i) circle(p, size * 0.32, ink, ink, 1);
    } else {
      circle(p, r * 0.37, "#ffffffb8", "#18304199", 1.6);
    }
    if (keyboard && cursor === i) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = ink;
      ctx.strokeRect(p.x - r - 7, p.y - r - 7, r * 2 + 14, r * 2 + 14);
      ctx.lineWidth = 3;
      ctx.strokeStyle = gold;
      ctx.strokeRect(p.x - r - 7, p.y - r - 7, r * 2 + 14, r * 2 + 14);
    }
  });
}
function resize() {
  view.resize();
  const dpr = Math.min(devicePixelRatio, 2);
  overlay.width = innerWidth * dpr;
  overlay.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelInput();
    sound.quiet();
    if (photo) {
      photo = false;
      ui.hidden = false;
    }
    if (!dialog && mode === "run") act("pause");
  } else {
    timer = performance.now();
    if (sound.ctx) sound.open();
  }
});
window.addEventListener("resize", resize);
window.addEventListener("pointerdown", () => sound.open(), { passive: true });
let frames = 0,
  slow = 0;
function loop(now: number) {
  const elapsed = (now - timer) / 1000;
  const dt = Math.max(0, Math.min(0.089, elapsed));
  timer = now;
  if (now > toastUntil) toast.className = "";
  if (!dialog && !inspected && !photo && mode === "run") {
    if (resultDelay > 0) {
      resultDelay -= dt;
      if (resultDelay <= 0) {
        dialog = train.won ? "win" : "fail";
        renderUI();
      }
    } else {
      acc += dt * rate;
      while (acc >= step && !train.finished) {
        train.tick();
        acc -= step;
      }
      for (const e of train.impacts) {
        if (e.kind === "break") {
          sound.cue("break");
          view.burst(e.x, e.y, 2, "#e36c36");
        }
        if (e.kind === "creak") sound.cue("creak");
        if (e.kind === "splash") {
          sound.hiss(3400, 0.43, 0.35);
          view.burst(e.x, e.y, 3, "#acffff");
        }
      }
      train.impacts = [];
      if (train.finished) complete();
    }
    updateMeters();
  }
  if (mode === "cover" && !dialog) {
    acc += dt * 0.42;
    while (acc >= step && !train.finished) {
      train.tick();
      acc -= step;
    }
    if (train.finished) reset();
  }
  sound.update(
    mode === "run" && !photo && !inspected && !dialog && !train.finished,
    site.biome,
  );
  if (!dialog || frames % 5 === 0) {
    if (inspected) seek();
    view.render(
      dialog || photo ? 0 : dt,
      inspected ?? train,
      inspected ? "build" : mode,
      stress,
      !!dialog,
    );
    drawing(now);
    if (inspected && !dialog) forces(inspected);
  }
  frames++;
  if (frames < 180 && elapsed > 0.046 && !dialog && ++slow === 18)
    view.economize();
  requestAnimationFrame(loop);
}
const crossing = checkpoint("trestle-tide", () =>
  mode === "cover"
    ? null
    : {
        key,
        tool,
        heavy,
        stress,
        hints,
        workshopConfig,
        cursor,
        time: mode === "run" && !train.finished ? train.time : null,
        undo: design.undo.slice(-24),
        redo: design.redo.slice(-24),
      },
);
function restoreBridge() {
  const d = crossing.initial;
  if (
    !d ||
    typeof d.key !== "string" ||
    !materials.includes(d.tool) ||
    !Array.isArray(d.workshopConfig) ||
    d.workshopConfig.length !== 4 ||
    !d.workshopConfig.every(
      (v, i) =>
        Number.isInteger(v) && v >= [3, 0, 0, 0][i] && v <= [12, 2, 6, 3][i],
    )
  )
    return false;
  if (
    d.key !== "lab" + d.workshopConfig.join("_") &&
    d.key !== "day" + utcDay() &&
    !(String(+d.key) === d.key && indexIn(+d.key, routes))
  )
    return false;
  workshopConfig = d.workshopConfig;
  start(d.key);
  tool = d.tool;
  heavy = d.heavy === true;
  stress = d.stress === true;
  hints = d.hints === true;
  if (Number.isInteger(d.cursor) && validPoint(site, d.cursor))
    cursor = d.cursor;
  for (const k of ["undo", "redo"] as const) {
    if (Array.isArray(d[k]) && d[k].every(Array.isArray))
      design[k] = d[k].slice(-24).map((bars) => validDesign(site, bars));
  }
  reset();
  if (typeof d.time === "number" && d.time >= 0 && d.time <= 60) {
    for (let i = 0; i < Math.round(d.time / step) && !train.finished; i++)
      train.tick();
    train.impacts = [];
    if (!train.finished) {
      mode = "run";
      dialog = "pause";
    } else reset();
  }
  renderUI();
  return true;
}
resize();
if (!restoreBridge()) title();
requestAnimationFrame(loop);

function inspection() {
  return `<div class="dock running scan"><div class="note" id="readout">Force diagram</div>
 <div class="tray row">
 ${button("edit", "Edit", "pencil")}
 <input aria-label="Inspect time" type="range" min="0" max="${train.time}" step="any" value="${seekTime}">
 ${button("inspect", priorDialog ? "Results" : "Resume", "arrow", "primary reverse")}
 </div></div>`;
}
ui.addEventListener("input", (e) => {
  if (inspected && e.target instanceof HTMLInputElement)
    seekTime = e.target.valueAsNumber;
});
function seek() {
  if (!inspected) return;
  if (inspected.time > seekTime + step)
    inspected = new Crossing(site, design.bars, heavy);
  while (inspected.time + step <= seekTime && !inspected.finished)
    inspected.tick();
  element("status").textContent =
    "Inspect • " + inspected.time.toFixed(2) + " s";
  element("distance").style.width = (100 * inspected.time) / train.time + "%";
}
function forces(c: Crossing) {
  let best = 0,
    location: XY | undefined,
    action = "";
  ctx.fillStyle = "rgba(7,28,42,.39)";
  ctx.fillRect(0, 0, view.W, view.H);
  for (const l of c.links) {
    if (l.broken) continue;
    const a = view.project(l.a.x, l.a.y),
      b = view.project(l.b.x, l.b.y);
    const power =
      (Math.abs(l.force) / l.cap) *
      (l.force < 0 && l.kind !== "rail" ? Math.max(1, l.rest * 0.94) : 1);
    const col = power > 0.9 ? "#ff473d" : l.force < 0 ? "#ffb437" : "#7affed";
    const w = 2 + Math.min(1, power) * 9;
    segment(a, b, w + 3, "#0d2335");
    segment(a, b, w, col);
    if (power > best) {
      best = power;
      location = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      action = l.force < 0 ? "compression" : "tension";
    }
  }
  if (location) {
    circle(location, 13, "#17233466", "#fff8dc", 2.5);
    circle(location, 3, "#fff8dc", "#172334", 1.5);
  }
  element("readout").textContent =
    Math.round(best * 100) + "% " + action + " • Orange pushes, mint pulls";
}
