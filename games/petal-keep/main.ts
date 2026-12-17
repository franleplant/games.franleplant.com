import { checkpoint as createCheckpoint } from "../../src/checkpoint.ts";
import {
  Garden,
  validPlan,
  stages,
  bugs,
  types,
  stats,
  refund,
  type Plant,
  type Plan,
  type Effect,
} from "./garden.ts";
import { View } from "./view.ts";
import { book, persist, Sound, lastGarden } from "./progress.ts";

function byId<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}
const world = byId<HTMLCanvasElement>("world"),
  dialog = byId<HTMLDialogElement>("dialog"),
  home = byId("maps"),
  dock = byId("dock"),
  note = byId("note");
const icon = (name: string) => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
const symbols = ["sun", "frost", "poppy"];
const sound = new Sound();
function initialize() {
  try {
    return new View(world, byId("overlay"), byId("arena"));
  } catch (error) {
    dialog.innerHTML =
      '<h2 id="modal-title">3D unavailable</h2><p>Petal Keep needs WebGL 2. Try a browser with hardware acceleration enabled.</p><a href="../">Back to arcade</a>';
    dialog.showModal();
    throw error;
  }
}
const view = initialize();
let game: Garden;
let stage = lastGarden();
let atHome = true;
let speed = 1;
let cursor = -1;
let shopping = false;
let choice = 0;
let sellCheck = false;
let history: Plan[] = [];
let noticeTimer = 0;
let demoTime = 0;
let preview: Plant | null = null;
let previousStamp = 0,
  accumulator = 0;
let contextLost = false;
type Modal = "help" | "pause" | "lost" | "won" | "restart" | "replace" | "retry" | "";
let modal: Modal = "";
let helpReturn: Modal = "";
const unlocked = () => stage === 0 || book[stage - 1].stars > 0;
const stars = (count: number) =>
  '<div class="stars" aria-label="' +
  count +
  ' of 3 stars">' +
  [1, 2, 3]
    .map((n) => '<span class="' + (n <= count ? "" : "unearned") + '">' + icon("star") + "</span>")
    .join("") +
  "</div>";
const action = (id: string, label: string, css = "", attrs = "") =>
  '<button data-action="' + id + '" class="' + css + '" ' + attrs + ">" + label + "</button>";

function drawAudio() {
  const el = byId("audio");
  el.title = sound.muted ? "Unmute (M)" : "Mute (M)";
  el.setAttribute("aria-label", sound.muted ? "Unmute" : "Mute");
  el.innerHTML = icon(sound.muted ? "mute" : "sound");
}
function toast(text: string, ms = 2800) {
  clearTimeout(noticeTimer);
  note.textContent = text;
  if (text && ms > 0) noticeTimer = window.setTimeout(() => (note.textContent = ""), ms);
}
function demo() {
  accumulator = 0;
  game = new Garden(stage);
  game.state.wave = stages[stage].waves;
  game.state.beds[1] = { kind: 1, tier: 0 };
  game.state.beds[3] = { kind: 0, tier: 1 };
  game.state.beds[5] = { kind: 2, tier: 0 };
  game.state.beds[6] = { kind: 0, tier: 0 };
  game.start();
  for (let i = 0; i < 467; i++) game.step(1 / 60);
  game.emit = (e) => view.effect(e);
  demoTime = 0;
  view.clearFX();
}
function menu(index: number) {
  hideDialog();
  stage = (index + stages.length) % stages.length;
  const record = book[stage],
    map = stages[stage];
  atHome = true;
  cursor = -1;
  shopping = false;
  preview = null;
  toast("");
  document.body.className = record.save ? "menu saved" : "menu";
  const picker =
    '<div class="panel picker">' +
    action("prev", icon("next"), "round previous", 'aria-label="Previous garden"') +
    "<div><small>Garden " +
    (stage + 1) +
    " · " +
    map.waves +
    " waves</small><h2>" +
    map.name +
    "</h2>" +
    (record.cleared > map.waves
      ? "<small>Best · " + record.cleared + " waves</small>"
      : stars(record.stars)) +
    "</div>" +
    action("next", icon("next"), "round", 'aria-label="Next garden"') +
    "</div>";
  home.innerHTML =
    picker +
    (unlocked()
      ? record.save
        ? action("resumeSave", icon("play") + " Resume wave " + record.save.wave, "primary") +
          action("replace", icon("reset") + " Start over", "subtle")
        : action("play", icon("play") + " Play garden", "primary")
      : action("locked", icon("lock") + " Clear " + stages[stage - 1].name, "primary", "disabled"));
  demo();
  view.load(game, true);
  currentGarden.save();
}
function checkpoint() {
  book[stage].save = structuredClone(game.state);
  persist(stage);
  currentGarden.save();
}
function launch(save?: Plan) {
  hideDialog();
  atHome = false;
  document.body.className = "";
  speed = 1;
  accumulator = 0;
  game = new Garden(stage, save);
  game.emit = effect;
  history = [];
  cancelShop();
  view.load(game, false);
  checkpoint();
  toast(
    save ? "Wave " + save.wave + " · Plan your defense" : "Protect the windmill from beetles",
    2400,
  );
  sound.chord([392, 523, 659]);
}
function effect(e: Effect) {
  view.effect(e);
  if (e.type === "shot") {
    sound.attack(e);
  } else if (e.type === "bloom") {
    sound.chord(e.links.length ? [523, 659, 784, 1046] : [520, 650, 780]);
  } else if (e.type === "pop") {
    sound.tone(810, 0.088, 0.019, 0, 1220);
    updateStats();
  } else if (e.type === "leak") {
    sound.tone(175, 0.36, 0.07, 0, 49);
    updateStats();
    const el = byId("stats");
    el.classList.remove("hit");
    void el.offsetWidth;
    el.classList.add("hit");
  } else sound.tone(138, 0.61, 0.066, 0, 678);
}
function updateStats() {
  byId("health").textContent = String(game.state.health);
  byId("cash").textContent = String(game.state.cash);
  byId("round").textContent = game.state.wave + "/" + (game.endless ? "∞" : game.map.waves);
}
function shortTip() {
  const { wave, beds, cash } = game.state;
  if (!beds.some(Boolean)) return ["Select a + plot", "Start with two different flowers."];
  if (wave === 1 && cash >= 50 && beds.filter(Boolean).length === 1)
    return ["Plant a neighbor", "Mix types on a bouncing +."];
  if (wave === 1) return ["Garden ready", "Flowers fire automatically."];
  const boss = wave >= game.map.waves;
  const count = game.lineup.replaceAll(" ", "").length;
  return [
    boss ? "Queen + " + (count - 1) + " bugs" : count + " incoming",
    boss
      ? "Queen costs 6 hearts"
      : wave === 2
        ? "Break ice with sun or fire."
        : wave === 3
          ? "Upgrade for armored guards."
          : wave === 4
            ? "Poppies blast groups."
            : "Mix neighbors for +25% damage.",
  ];
}
function controls() {
  if (atHome) return;
  updateStats();
  if (shopping) {
    showShop();
    return;
  }
  const plan = game.phase === "plan";
  const [title, desc] = shortTip();
  const roster = bugs
    .map((b, i) =>
      game.lineup.includes(String(i))
        ? '<span title="' +
          b.name +
          '" style="color:' +
          ["#ff5161", "#e785ff", "#8ab3ff", "#ffcf4e"][i] +
          '">' +
          icon("bug") +
          "</span>"
        : "",
    )
    .join("");
  const pack = '<span class="pack">' + roster + "</span>";
  const hint = plan
    ? (!game.state.beds.some(Boolean) ? icon("leaf") : pack) +
      "<div><b>" +
      title +
      "</b><small>" +
      desc +
      "</small></div>"
    : pack +
      '<div><b id="left">' +
      remaining() +
      "</b><small>Select a plot to pause &amp; plant.</small></div>";
  const disabled = plan ? !game.state.beds.some(Boolean) : !game.ready;
  const label = plan
    ? "<span>Send wave " + icon("play") + "</span><small>Wave " + game.state.wave + "</small>"
    : "<span>" +
      icon("wind") +
      (game.ready ? " Gust" : " Used") +
      "</span><small>" +
      (game.ready ? "Push bugs back" : "Once per wave") +
      "</small>";
  dock.innerHTML =
    (plan && history.length
      ? action("undo", icon("reset"), "round", 'title="Undo (U)" aria-label="Undo"')
      : "") +
    '<div class="hint">' +
    hint +
    "</div>" +
    action(
      plan ? "wave" : "gust",
      label,
      plan ? "primary" : "primary gust",
      (disabled ? "disabled " : "") + (plan ? 'title="Send wave (Space)"' : 'title="Gust (G)"'),
    ) +
    action(
      "speed",
      speed + "×",
      "round",
      'title="Change speed (F)" aria-label="Speed ' + speed + ' times"',
    );
}
function remaining() {
  return game.total - game.sent + game.enemies.length + " left";
}
function options() {
  const old = game.state.beds[cursor];
  if (!old) return types.map((kind) => ({ kind, tier: 0 }) as Plant | null);
  if (old.tier) return [null];
  return [{ kind: old.kind, tier: 1 }, { kind: old.kind, tier: 2 }, null] as (Plant | null)[];
}
function hitText(plant: Plant) {
  const hit = Math.round(stats(plant).power * (game.linked(cursor, plant.kind) ? 1.25 : 1));
  return (plant.kind === 0 && plant.tier === 1 ? "2×" : "") + hit + " dmg";
}
function showShop() {
  const old = game.state.beds[cursor];
  const list = options();
  const cards = list.map((p, i) => {
    const data = p ? stats(p) : null;
    const blocked = !p && !game.canSell(cursor);
    const label = data ? data.name : blocked ? "Keep" : sellCheck ? "Confirm" : "Sell";
    const detail = data
      ? p?.kind === 2 && p.tier === 2 && game.linked(cursor, 2)
        ? Math.round(data.power * 1.5 * 1.25) + " at center"
        : data.text
      : blocked
        ? "Last flower"
        : sellCheck
          ? "Sell flower?"
          : "80% refund";
    const pay = data ? data.price : "+" + refund(old!);
    const css = data
      ? data.price > game.state.cash
        ? " short"
        : ""
      : " sell" + (sellCheck ? " callout" : "");
    return action(
      "buy" + i,
      "<kbd>" +
        (i + 1) +
        "</kbd>" +
        (p ? icon(symbols[p.kind]) : "") +
        '<span class="info"><b>' +
        label +
        "</b><small>" +
        detail +
        '</small></span><span class="price">' +
        (p ? '<span class="damage">' + hitText(p) + "</span>" : "") +
        icon("coin") +
        pay +
        "</span>",
      "option" + css,
      blocked ? "disabled" : "",
    );
  });
  const max = old?.tier
    ? '<div class="maxed">' +
      icon(symbols[old.kind]) +
      "<small>Fully grown<br/>" +
      stats(old).text +
      "</small></div>"
    : "";
  dock.innerHTML =
    '<section class="panel shop"><div class="shopHead"><b>' +
    (old ? stats(old).name : "Plant a flower") +
    '</b><span id="info"></span>' +
    action("close", icon("close"), "round", 'aria-label="Close plot"') +
    '</div><div class="options">' +
    max +
    cards.join("") +
    "</div></section>";
  updateChoice(choice);
}
function updateChoice(n: number) {
  const opts = options();
  choice = (n + opts.length) % opts.length;
  const old = game.state.beds[cursor];
  preview = opts[choice] ?? old;
  const info = byId("info");
  const linked = preview && game.linked(cursor, preview.kind);
  const price = preview ? stats(preview).price : 0;
  const paused = game.phase === "battle" ? "Paused · " : "";
  let detail = "80% refund";
  if (preview) {
    const { range } = stats(preview);
    detail =
      (linked ? "+25% · " : "") + hitText(preview) + " · " + Number(range.toFixed(2)) + " range";
  }
  if (opts[choice] && price > game.state.cash)
    detail = "Need " + (price - game.state.cash) + " more";
  info.textContent = paused + detail;
  dock
    .querySelectorAll(".option")
    .forEach((btn, i) => btn.classList.toggle("focused", choice === i));
}
function select(i: number) {
  if (i < 0) {
    cancelShop();
    return;
  }
  cursor = i;
  shopping = true;
  sellCheck = false;
  choice = 0;
  document.body.classList.add("shopping");
  toast("");
  controls();
  sound.tone(512);
}
function cancelShop() {
  shopping = false;
  sellCheck = false;
  preview = null;
  cursor = -1;
  document.body.classList.remove("shopping");
  toast("");
  controls();
}
function buy(index: number) {
  const opts = options();
  if (index >= opts.length) return;
  updateChoice(index);
  const p = opts[index];
  if (!p && !game.canSell(cursor)) {
    sound.tone(128);
    return;
  }
  if (!p && !sellCheck) {
    sellCheck = true;
    controls();
    sound.tone(304);
    return;
  }
  if (sellCheck && p) {
    sellCheck = false;
    controls();
  }
  const snapshot = structuredClone(game.state);
  if (p ? !game.buy(cursor, p) : !game.sell(cursor)) {
    sound.tone(128, 0.15);
    return;
  }
  if (game.phase === "plan") {
    history.push(snapshot);
    if (history.length > 32) history.shift();
    checkpoint();
  }
  const linked = p && game.linked(cursor, p.kind);
  cancelShop();
  if (linked) toast("Pollinated! Nearby mixed flowers hit 25% harder.", 2400);
  if (!p) sound.chord([420, 320]);
}
function startWave() {
  if (game.phase !== "plan") return;
  accumulator = 0;
  if (!game.start()) {
    toast("Plant a flower on a + plot first.");
    return;
  }
  history = [];
  cancelShop();
  sound.chord([328, 438, 657]);
  if (game.state.wave === 1) toast("Use Gust once per wave to push bugs back.", 3400);
}
function finishWave() {
  const record = book[stage];
  const won = game.phase === "won",
    lost = game.phase === "lost";
  if (!lost) {
    record.cleared = Math.max(record.cleared, game.state.wave - (won ? 0 : 1));
    if (won) {
      record.stars = Math.max(record.stars, game.stars);
      record.save = { ...structuredClone(game.state), wave: game.state.wave + 1 };
      persist(stage);
    } else checkpoint();
  }
  history = [];
  cancelShop();
  sound.chord(
    lost ? [330, 277, 220, 147] : won ? [392, 523, 659, 784, 1046, 1318] : [659, 784, 988],
  );
  currentGarden.save();
  if (won || lost) popup(won ? "won" : "lost");
  else toast("Wave clear! +25 coins", 2100);
}
function hideDialog() {
  modal = "";
  if (dialog.open) {
    dialog.close();
    dialog.replaceChildren();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  previousStamp = 0;
}
function popup(name: Modal) {
  if (name === "help" && modal !== "help") helpReturn = modal;
  modal = name;
  toast("");
  const go = (id: string, label: string) => action(id, label, "primary");
  const back = action("menu", "Gardens");
  const resume = go("resume", icon("play") + " Resume");
  const title = (heading: string) =>
    '<div class="eyebrow">' +
    stages[stage].name +
    " · Wave " +
    (name === "replace" ? book[stage].save?.wave : game.state.wave) +
    '</div><h2 id="modal-title">' +
    heading +
    "</h2>";
  const retry = go("retryNow", icon("reset") + " Retry wave");
  const desc = (text: string) => "<p>" + text + "</p>";
  const row = (id: string, text: string) => "<div>" + icon(id) + desc(text) + "</div>";
  let content = "",
    buttons = "";
  switch (name) {
    case "help":
      content =
        '<h2 id="modal-title">How to play</h2><section class="guide">' +
        row(
          "heart",
          "Keep beetles from the windmill. Start with <strong>10 hearts</strong>. Guards cost 2, queens cost 6, others cost 1.",
        ) +
        row(
          "sun",
          "Plant on a <strong>+ plot</strong>. Flowers fire automatically. Every third Sunbud shot hits twice as hard. Select a plant to pause and upgrade.",
        ) +
        row(
          "frost",
          "Link different neighbors for <strong>+25% damage</strong>. Frostbells slow groups. Hit an icy bug with sun or fire to <strong>shatter</strong> the ice for bonus damage.",
        ) +
        row(
          "poppy",
          "Poppies blast packs. Use <strong>Gust</strong> once per wave to push bugs back. Finish with 10 hearts for 3 stars, 5+ for 2.",
        ) +
        row("view", "Drag to orbit or tilt the garden. Tap the view button to center it.") +
        '<p class="keys"><strong>Arrows / WASD</strong> move · <strong>Enter</strong> select · <strong>1–3</strong> buy · <strong>Esc</strong> back · <strong>Space</strong> send wave · <strong>G</strong> gust · <strong>U</strong> undo before wave · <strong>F</strong> speed · <strong>Q/E</strong> orbit · <strong>R</strong> center · <strong>P</strong> pause · <strong>M</strong> sound</p></section>';
      buttons = go("closeHelp", "Got it");
      break;
    case "pause":
      content = title("Garden paused");
      buttons =
        resume +
        (game.phase === "battle" ? action("retry", "Retry wave") : "") +
        action("help", "How to play") +
        action("restart", "Restart garden") +
        back;
      break;
    case "won":
      content =
        title("Mill defended!") +
        stars(game.stars) +
        desc(
          game.state.health +
            " hearts left. " +
            (stage + 1 < stages.length
              ? stages[stage + 1].name + " is open!"
              : "All gardens unlocked!"),
        );
      buttons =
        (stage + 1 < stages.length
          ? go("advance", "Next garden " + icon("next"))
          : go("endless", "Continue endless")) +
        (stage + 1 < stages.length ? action("endless", "Continue endless") : "") +
        action("new", "Play again") +
        back;
      break;
    case "lost":
      content =
        title("Mill overrun") +
        desc(
          game.endless
            ? "Endless · " + (game.state.wave - 1) + " waves cleared."
            : "Try a Frostbell next to a Poppy. Slow the swarm before it reaches a bend.",
        );
      buttons = retry + action("new", "Restart garden") + back;
      break;
    case "restart":
    case "replace":
    case "retry":
      content =
        title(name === "retry" ? "Retry this wave?" : "Start over?") +
        desc(
          name === "retry"
            ? "Your flowers and coins return to the start of this wave."
            : "Your current run will be replaced. Stars and records stay safe.",
        );
      buttons =
        go("cancel", "Go back") +
        (name === "retry" ? action("retryNow", "Retry wave") : action("new", "Start over"));
      break;
  }
  dialog.innerHTML = content + '<div class="actions">' + buttons + "</div>";
  if (!dialog.open) dialog.showModal();
  dialog.querySelector("button")?.focus({ preventScroll: true });
  dialog.scrollTop = 0;
}
function back() {
  if (modal === "help") {
    if (helpReturn === "pause") popup("pause");
    else hideDialog();
  } else if (modal === "pause" || modal === "replace") hideDialog();
  else if (modal === "restart" || modal === "retry") popup("pause");
  else if (!modal && !atHome) {
    if (shopping || cursor >= 0) cancelShop();
    else popup("pause");
  }
}
function trigger(id: string) {
  if (contextLost) return;
  sound.unlock();
  if (id === "audio") {
    sound.toggle();
    drawAudio();
    return;
  }
  if (id === "help") {
    popup("help");
    return;
  }
  if (id === "menu") {
    menu(stage);
    return;
  }
  if (id === "new") {
    launch();
    return;
  }
  if (modal) {
    if (["resume", "closeHelp", "cancel"].includes(id)) back();
    if (id === "retryNow") launch(book[stage].save ?? undefined);
    if (id === "advance") menu(stage + 1);
    if (id === "retry" || id === "restart") popup(id);
    if (id === "endless") {
      hideDialog();
      game.continue();
      checkpoint();
      controls();
      toast("Endless · Hold out as long as you can!");
    }
    return;
  }
  if (atHome) {
    if (id === "prev" || id === "next") {
      menu(stage + (id === "prev" ? -1 : 1));
      sound.tone(416);
    }
    if (unlocked()) {
      if (id === "play") launch();
      if (id === "resumeSave") launch(book[stage].save ?? undefined);
      if (id === "replace") popup("replace");
    }
    return;
  }
  if (id === "stop") {
    popup("pause");
    return;
  }
  if (id === "orbit") {
    view.reset();
    return;
  }
  if (shopping) {
    if (id === "close") cancelShop();
    if (id.startsWith("buy")) buy(Number(id.slice(-1)));
    return;
  }
  if (id === "speed") {
    speed = 3 - speed;
    controls();
    sound.tone(317 * speed);
  }
  if (id === "gust" && game.phase === "battle" && game.ready) {
    if (game.gust()) controls();
    else toast("Wait for the first beetle.", 1300);
  }
  if (id === "wave") startWave();
  if (id === "undo" && game.phase === "plan" && history.length) {
    game.state = history.pop()!;
    checkpoint();
    cancelShop();
    sound.tone(366);
  }
}

// A tap must finish on the same plot. Crossing the drag threshold cancels it.
let drag: {
  id: number;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  plot: number;
  moved: boolean;
} | null = null;
world.addEventListener("pointerdown", (e) => {
  if (contextLost || modal || !e.isPrimary || e.button !== 0) return;
  sound.unlock();
  (document.activeElement as HTMLElement)?.blur();
  world.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    plot: view.hit(e.clientX, e.clientY),
    moved: false,
  };
});
world.addEventListener("pointermove", (e) => {
  if (modal || contextLost) return;
  if (!drag) {
    if (e.pointerType === "mouse") {
      const hit = atHome ? -1 : view.hit(e.clientX, e.clientY);
      world.style.cursor = hit >= 0 ? "pointer" : "grab";
    }
    return;
  }
  if (e.pointerId !== drag.id) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
  if (drag.moved) {
    world.style.cursor = "grabbing";
    view.rotate((drag.lastX - e.clientX) * 0.008, (e.clientY - drag.lastY) * 0.006);
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  }
});
world.addEventListener("pointerup", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (
    !contextLost &&
    !atHome &&
    !modal &&
    !drag.moved &&
    drag.plot === view.hit(e.clientX, e.clientY)
  )
    select(drag.plot);
  drag = null;
  world.style.cursor = "grab";
});
function cancelDrag(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return;
  drag = null;
  world.style.cursor = "grab";
}
world.addEventListener("lostpointercapture", cancelDrag);
world.addEventListener("pointercancel", cancelDrag);
world.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("pointerdown", () => sound.unlock());
document.addEventListener("click", (e) => {
  const btn = (e.target as Element).closest("button");
  if (!btn || btn.disabled) return;
  if (e.detail) btn.blur();
  trigger(btn.dataset.action ?? btn.id);
});
dock.addEventListener("pointerover", (e) => {
  if (shopping && e.pointerType === "mouse" && matchMedia("(any-hover: hover)").matches) {
    const btn = (e.target as Element).closest<HTMLButtonElement>(".option");
    if (btn) updateChoice(Number(btn.dataset.action!.slice(-1)));
  }
});
dialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  if (!contextLost) back();
});

function navigate(dx: number, dy: number) {
  if (shopping) {
    updateChoice(choice + (dx || dy));
    return;
  }
  if (cursor < 0) {
    cursor = 3;
    toast("Arrows to move · Enter to select", 1800);
    return;
  }
  const [x, y] = view.center(cursor);
  let index = cursor,
    cost = Infinity;
  game.map.plots.forEach((_, i) => {
    if (i === cursor) return;
    const [X, Y] = view.center(i),
      forward = (X - x) * dx + (Y - y) * dy,
      lateral = Math.abs((X - x) * dy - (Y - y) * dx);
    const score = forward + lateral * 1.85;
    if (forward > lateral * 0.25 && score < cost) {
      cost = score;
      index = i;
    }
  });
  if (index === cursor) {
    // Wrap at the edge so even a plot behind a taller neighbour stays reachable.
    game.map.plots.forEach((_, i) => {
      const [X, Y] = view.center(i);
      const score = (X - x) * dx + (Y - y) * dy + Math.abs((X - x) * dy - (Y - y) * dx) * 0.65;
      if (score < cost) {
        cost = score;
        index = i;
      }
    });
  }
  cursor = index;
}
const directions: Record<string, Point2> = {
  arrowleft: [-1, 0],
  a: [-1, 0],
  arrowright: [1, 0],
  d: [1, 0],
  arrowup: [0, -1],
  w: [0, -1],
  arrowdown: [0, 1],
  s: [0, 1],
};
type Point2 = [number, number];
window.addEventListener("keydown", (e) => {
  if (contextLost || e.ctrlKey || e.altKey || e.metaKey || e.key === "Tab") return;
  sound.unlock();
  const key = e.key.toLowerCase();
  const dir = directions[key];
  const active = document.activeElement;
  const focus = active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement;
  if ((key === "enter" || key === " ") && focus && !e.repeat) return;
  if (
    !dir &&
    ![" ", "enter", "escape", "p", "g", "f", "u", "m", "q", "e", "r", "?", "1", "2", "3"].includes(
      key,
    )
  )
    return;
  e.preventDefault();
  if (e.repeat && !dir && key !== "q" && key !== "e") return;
  if (key === "m") {
    trigger("audio");
    return;
  }
  if (key === "escape") {
    back();
    return;
  }
  if (modal) {
    if (modal === "help" && dir?.[1]) {
      dialog.scrollBy(0, dir[1] * 60);
      return;
    }
    if ((key === "p" && modal === "pause") || (key === "?" && modal === "help")) back();
    else if (dir) {
      const buttons = [...dialog.querySelectorAll("button")];
      const n = buttons.indexOf(active as HTMLButtonElement);
      buttons[(n + (dir[0] || dir[1]) + buttons.length) % buttons.length].focus();
    }
    return;
  }
  if (key === "?") {
    popup("help");
    return;
  }
  if (focus) active.blur();
  if (atHome) {
    if (dir) trigger((dir[0] || dir[1]) > 0 ? "next" : "prev");
    if (key === "enter" || key === " ") trigger(book[stage].save ? "resumeSave" : "play");
    return;
  }
  if (key === "p") {
    popup("pause");
    return;
  }
  if (key === "q" || key === "e") {
    view.rotate(key === "q" ? -0.17 : 0.17, 0);
    return;
  }
  if (key === "r") {
    view.reset();
    return;
  }
  if (dir) {
    navigate(...dir);
    return;
  }
  if (key === "enter") {
    if (shopping) buy(choice);
    else select(cursor < 0 ? 3 : cursor);
    return;
  }
  if (shopping) {
    if (["1", "2", "3"].includes(key)) buy(Number(key) - 1);
    return;
  }
  if (key === " ") trigger("wave");
  if (key === "g") trigger("gust");
  if (key === "f") trigger("speed");
  if (key === "u") trigger("undo");
});
function pauseOnLeave() {
  drag = null;
  if (!contextLost && !atHome && !modal) popup("pause");
}
window.addEventListener("blur", pauseOnLeave);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseOnLeave();
  previousStamp = 0;
});
window.addEventListener("resize", () => {
  drag = null;
  view.resize();
});
world.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  pauseOnLeave();
  contextLost = true;
  dialog.innerHTML =
    '<h2 id="modal-title">3D paused</h2><p>Waiting for graphics to return. You can reload to resume from the last wave.</p><button id="reload">Reload</button>';
  byId("reload").onclick = () => location.reload();
  if (!dialog.open) dialog.showModal();
});
world.addEventListener("webglcontextrestored", () => {
  contextLost = false;
  view.renderer.shadowMap.needsUpdate = true;
  if (modal) popup(modal);
  else hideDialog();
  view.resize();
});
let frames = 0,
  slow = 0;
function tick(stamp: number) {
  requestAnimationFrame(tick);
  if (contextLost || document.hidden || modal) return;
  const diff = (stamp - previousStamp) / 1000;
  const dt = previousStamp ? Math.min(0.1, diff) : 0;
  previousStamp = stamp;
  if (frames < 90 && dt > 0) {
    frames++;
    if (diff > 0.034) slow++;
    if (frames === 90 && slow > 32) view.reduce();
  }
  if (atHome) {
    demoTime += dt;
    if (demoTime > 17 || game.phase !== "battle") demo();
  }
  const running = game.phase === "battle" && !shopping;
  if (running) {
    accumulator += dt * (atHome ? 0.58 : speed);
    while (accumulator >= 1 / 60) {
      game.step(1 / 60);
      accumulator -= 1 / 60;
      if (game.phase !== "battle") {
        if (!atHome) finishWave();
        accumulator = 0;
        break;
      }
    }
    if (!atHome && game.phase === "battle") {
      const left = byId("left"),
        text = remaining();
      if (text !== left.textContent) left.textContent = text;
    }
  }
  view.draw(game, shopping && game.phase === "battle" ? 0 : dt, cursor, preview);
}
const currentGarden = createCheckpoint("petal-keep", () =>
  atHome || !["plan", "battle"].includes(game.phase)
    ? null
    : {
        garden: game.snapshot(),
        speed,
        history,
        start: book[stage].save,
      },
);
function resumeGarden() {
  const data = currentGarden.initial;
  if (!data) return false;
  const restored = Garden.resume(data.garden);
  if (
    !restored ||
    !Array.isArray(data.history) ||
    !data.history.every((p) => validPlan(p) && p.stage === restored.state.stage) ||
    JSON.stringify(data.start) !== JSON.stringify(book[restored.state.stage].save)
  )
    return false;
  stage = restored.state.stage;
  if (!unlocked()) return false;
  atHome = false;
  game = restored;
  game.emit = effect;
  document.body.className = "";
  speed = data.speed === 2 ? 2 : 1;
  history = data.history;
  cancelShop();
  view.load(game, false);
  view.draw(game, 0, cursor, null);
  if (game.phase === "battle") popup("pause");
  return true;
}
drawAudio();
if (!resumeGarden()) menu(stage);
requestAnimationFrame(tick);
