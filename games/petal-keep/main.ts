import { checkpoint as createCheckpoint } from "../../src/checkpoint.ts";
import { createGraphics } from "../../src/graphics.ts";
import {
  Garden,
  bloomPrice,
  boss,
  validPlan,
  stages,
  bugs,
  sunThief,
  types,
  stats,
  rank,
  upgrade,
  nextPrice,
  firstPrice,
  priceStep,
  refund,
  type Plant,
  type Plan,
  type Effect,
} from "./garden.ts";
import { View } from "./view.ts";
import { atlas } from "./atlas.ts";
import { nightWaves, blessings, trials } from "./waves.ts";
import {
  campaign,
  nights,
  lastNight,
  moonOpen,
  persist,
  Sound,
  lastGarden,
  sails,
  starfall,
} from "./progress.ts";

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
const bugColors = [
  "#ff5161",
  "#e785ff",
  "#8ab3ff",
  "#ffcf4e",
  "#63ffac",
  "#ff943f",
  "#caa4ff",
  "#ffe169",
];
const thief = bugs[sunThief];
const sound = new Sound();
const view = createGraphics(() => new View(world, byId("overlay"), byId("arena")));
let game: Garden;
let book = lastNight() ? nights : campaign;
let stage = lastGarden(book);
let previewNight = false;
const moon = () => book === nights;
const trial = () => trials[stage];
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
type Modal =
  | "atlas"
  | "gift"
  | "hunt"
  | "brief"
  | "help"
  | "pause"
  | "lost"
  | "won"
  | "restart"
  | "replace"
  | "retry"
  | "";
let modal: Modal = "";
let helpReturn: Modal = "";
const unlocked = () => (moon() ? moonOpen() : stage === 0 || book[stage - 1].stars > 0);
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

const pauseSound = () => icon(sound.muted ? "mute" : "sound") + (sound.muted ? " Unmute" : " Mute");
function drawAudio() {
  const el = byId("audio");
  el.title = sound.muted ? "Unmute (M)" : "Mute (M)";
  el.setAttribute("aria-label", sound.muted ? "Unmute" : "Mute");
  el.innerHTML = icon(sound.muted ? "mute" : "sound");
  const button = dialog.querySelector('[data-action="audio"]');
  if (button) button.innerHTML = pauseSound();
}
function toast(text: string, ms = 2800) {
  clearTimeout(noticeTimer);
  note.textContent = text;
  if (text && ms > 0) noticeTimer = window.setTimeout(() => (note.textContent = ""), ms);
}
function demo() {
  accumulator = 0;
  game = new Garden(stage, undefined, moon());
  game.state.wave = game.goal;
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
  document.body.className = "menu" + (record.save ? " saved" : "") + (moon() ? " moon" : "");
  byId("home").querySelector("p")!.textContent = moon()
    ? trial()[0]
    : "Grow a garden. Guard the mill.";
  const picker =
    '<div class="panel picker">' +
    action("prev", icon("next"), "round previous", 'aria-label="Previous garden"') +
    "<div><small>" +
    (moon() ? "Moonrise " : "Garden ") +
    (stage + 1) +
    "/" +
    stages.length +
    " · " +
    (moon() ? nightWaves : map.waves) +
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
        ? action(
            "resumeSave",
            icon("play") +
              (record.save.wave > map.waves ? " Endless · " : " Resume wave ") +
              record.save.wave,
            "primary",
          ) + action("replace", icon("reset") + " Start over", "subtle")
        : action("play", icon("play") + (moon() ? " Play trial" : " Play garden"), "primary")
      : action(
          "locked",
          icon("lock") + (moon() ? " Clear Starfall Peak" : " Clear " + stages[stage - 1].name),
          "primary",
          "disabled",
        ));
  demo();
  view.load(game, true, sails());
  currentGarden.save();
}
function checkpoint() {
  book[stage].save = structuredClone(game.state);
  persist(stage, book);
  currentGarden.save();
}
function launch(save?: Plan) {
  hideDialog();
  atHome = false;
  document.body.className = moon() ? "moon" : "";
  speed = 1;
  accumulator = 0;
  game = new Garden(stage, save, moon());
  game.emit = effect;
  history = [];
  cancelShop();
  view.load(game, false, sails());
  checkpoint();
  toast(
    save ? "Wave " + save.wave + " · Plan your defense" : "Protect the windmill from beetles",
    2400,
  );
  sound.chord([392, 523, 659]);
  if (game.draft.length) popup("gift");
  else if (!save && moon()) popup("brief");
}
function effect(e: Effect) {
  view.effect(e);
  if (e.type === "shot") {
    sound.attack(e);
  } else if (e.type === "bloom") {
    sound.chord(e.links.length ? [523, 659, 784, 1046] : [520, 650, 780]);
  } else if (e.type === "pop") {
    if (e.kind === sunThief) {
      sound.chord([784, 988, 1175, 1568]);
      toast("Sun thief caught! +" + e.count + " coins", 2100);
    } else sound.tone(810, 0.088, 0.019, 0, 1220);
    updateStats();
  } else if (e.type === "leak") {
    sound.tone(175, 0.36, 0.07, 0, 49);
    if (e.kind === sunThief) toast("Sun thief escaped! −" + e.count + " hearts", 2100);
    updateStats();
    const el = byId("stats");
    el.classList.remove("hit");
    void el.offsetWidth;
    el.classList.add("hit");
  } else if (e.type === "heal") sound.chord([520, 692]);
  else if (e.type === "charge") sound.tone(220, 0.21, 0.047, 0, 96);
  else if (e.type === "hatch") {
    sound.chord([330, 294, 220]);
    toast("Hatchlings on the trail!", 1700);
  } else sound.tone(138, 0.61, 0.066, 0, 678);
}
function updateStats() {
  byId("health").textContent = String(game.state.health);
  byId("cash").textContent = String(game.state.cash);
  byId("round").textContent = game.state.wave + "/" + (game.endless ? "∞" : game.goal);
}
function shortTip() {
  const { wave, beds, cash } = game.state;
  if (!beds.some(Boolean)) return ["Select a + plot", "Start with two different flowers."];
  if (wave === 1 && cash >= 50 && beds.filter(Boolean).length === 1)
    return ["Plant a neighbor", "Mix types on a bouncing +."];
  if (wave === 1) return ["Garden ready", "Flowers fire automatically."];
  if (
    game.endless &&
    !beds.some((p) => p && rank(p)) &&
    beds.some((p) => p?.crown && cash >= nextPrice(p))
  )
    return ["Grow your Crowns", "Select a Crown for Power or Speed."];
  if (game.season) return [game.season.name, game.season.tip];
  const incoming = game.lineup;
  if (incoming.includes(String(sunThief)))
    return ["Sun thief", "Sprints at half health · 3 hearts"];
  if (incoming.includes("6")) return ["The Empress", "Hatches two broods · 8 hearts"];
  if (incoming.includes("3")) return ["Queen incoming", "A queen costs 6 hearts."];
  if (incoming.includes("4") && wave <= 3) return ["Menders", "Heal nearby bugs. Blast the pack."];
  if (incoming.includes("5") && wave <= 4) return ["Charging stags", "Gust cancels their charge."];
  if (game.crowns && wave === 6) return ["Crowns unlocked", "Crown an upgrade for +50% dmg."];
  if (moon()) return [trial()[0], "See the trial rule in Pause."];
  const count = game.lineup.replaceAll(" ", "").length;
  return [
    count + " incoming",
    wave === 2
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
  const incoming = game.lineup;
  const roster = bugs
    .map((b, i) =>
      incoming.includes(String(i))
        ? `<span title="${b.name}" style="color:${bugColors[i]}">${icon("bug")}</span>`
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
      '</b><small id="combatTip">Select a plot to pause &amp; plant.</small><div class="bossTrack" hidden><i></i></div></div>';
  const disabled = plan ? !game.state.beds.some(Boolean) : !game.ready && !game.canBloom;
  const label = plan
    ? "<span>Send wave " + icon("play") + "</span><small>Wave " + game.state.wave + "</small>"
    : game.canBloom
      ? "<span>Bloom</span><small>" + bloomPrice + " coins · 2× fire</small>"
      : game.bloomTime > 0
        ? '<span>Bloom</span><small id="bloomClock">4.0 s</small>'
        : "<span>" +
          icon("wind") +
          (game.ready ? " Gust" : " Used") +
          "</span><small>" +
          (game.ready
            ? game.trial === 10
              ? "Hit all for 30%"
              : "Push bugs back"
            : "Once per wave") +
          "</small>";
  dock.innerHTML =
    (plan && history.length
      ? action("undo", icon("reset"), "round", 'title="Undo (U)" aria-label="Undo"')
      : "") +
    '<div class="hint">' +
    hint +
    "</div>" +
    (plan && game.endless
      ? action(
          "hunt",
          `<span>${icon("bug")} Gold hunt</span><small>+${thief.coins}${icon("coin")} −${thief.harm}${icon("heart")}</small>`,
          "huntButton",
          (disabled ? "disabled " : "") + 'title="Gold hunt (H)"',
        )
      : "") +
    action(
      plan ? "wave" : game.canBloom ? "bloom" : "gust",
      label,
      plan || game.canBloom ? "primary" : game.bloomTime > 0 ? "primary blooming" : "primary gust",
      (disabled ? "disabled " : "") +
        (plan
          ? 'title="Send wave (Space)"'
          : game.canBloom
            ? 'title="Super Bloom (B)"'
            : 'title="Gust (G)"'),
    ) +
    action(
      "speed",
      speed + "×",
      "round",
      'title="Change speed (F)" aria-label="Speed ' + speed + ' times"',
    );
}
function battleHud() {
  const timer = document.getElementById("bloomClock");
  if (timer && game.bloomTime <= 0) controls();
  else if (timer) timer.textContent = game.bloomTime.toFixed(1) + " s";
  const left = byId("left");
  const text = remaining();
  if (text !== left.textContent) left.textContent = text;
  const leader = game.enemies.find((b) => boss(b.kind));
  const bar = dock.querySelector<HTMLElement>(".bossTrack")!;
  const tip = byId("combatTip");
  bar.hidden = !leader;
  if (leader) {
    const ratio = leader.hp / leader.max;
    const name = bugs[leader.kind].name + " · " + Math.ceil(100 * ratio) + "%";
    if (tip.textContent !== name) tip.textContent = name;
    bar.firstElementChild!.setAttribute("style", "transform:scaleX(" + ratio + ")");
    bar.classList.toggle("brood", leader.kind === 6);
    bar.classList.toggle("thief", leader.kind === sunThief);
  } else {
    const advice = game.canBloom ? "Bloom doubles fire for 4s." : "Select a plot to pause & plant.";
    if (tip.textContent !== advice) tip.textContent = advice;
  }
}
function remaining() {
  return game.total - game.sent + game.enemies.length + " left";
}
function options() {
  const old = game.state.beds[cursor];
  if (!old) return types.map((kind) => ({ kind, tier: 0 }) as Plant | null);
  if (old.crown && game.endless)
    return [upgrade(old, "powerRank"), upgrade(old, "speedRank"), null];
  if (old.tier) return game.crowns && !old.crown ? [{ ...old, crown: true }, null] : [null];
  return [{ kind: old.kind, tier: 1 }, { kind: old.kind, tier: 2 }, null] as (Plant | null)[];
}
function damage(plant: Plant, multiplier = 1) {
  return Math.round(stats(plant).power * multiplier * game.strength(cursor, plant));
}
function hitText(plant: Plant) {
  const hit = damage(plant);
  return (plant.kind === 0 && plant.tier === 1 ? "2×" : "") + hit + " dmg";
}
function rate(plant: Plant) {
  return Number((1 / game.period(plant)).toFixed(2));
}
function growthCard(old: Plant, plant: Plant) {
  if (plant.powerRank !== old.powerRank) {
    const center = plant.kind === 2 && plant.tier === 2;
    const unit = plant.kind === 0 && plant.tier === 1 ? " per bolt" : center ? " center" : " dmg";
    const hit = (p: Plant) => damage(p, center ? 1.5 : 1);
    return {
      name: "Power " + plant.powerRank,
      text: hit(old) + " → " + hit(plant) + unit,
      icon: "power",
    };
  }
  return {
    name: "Speed " + plant.speedRank,
    text: rate(old) + " → " + rate(plant) + "/s",
    icon: "haste",
  };
}
function shopItem(old: Plant | null, plant: Plant) {
  if (old?.crown && game.endless) return { ...growthCard(old, plant), price: nextPrice(old) };
  const data = stats(plant);
  const text =
    plant.kind === 2 && plant.tier === 2 && !plant.crown
      ? damage(plant, 1.5) + " at center"
      : data.text;
  return { name: data.name, price: data.price, icon: symbols[plant.kind], text };
}
function showShop() {
  const old = game.state.beds[cursor];
  const growing = old?.crown && game.endless;
  const list = options();
  const cards = list.map((p, i) => {
    const data = p ? shopItem(old, p) : null;
    const blocked = !p && !game.canSell(cursor);
    const label = data?.name ?? (blocked ? "Keep" : sellCheck ? "Confirm" : "Sell");
    const detail =
      data?.text ?? (blocked ? "Last flower" : sellCheck ? "Sell flower?" : "80% refund");
    const pay = data?.price ?? "+" + refund(old!);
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
        (data ? icon(data.icon) : "") +
        '<span class="info"><b>' +
        label +
        "</b><small>" +
        detail +
        '</small></span><span class="price">' +
        (p && !growing ? '<span class="damage">' + hitText(p) + "</span>" : "") +
        icon("coin") +
        pay +
        "</span>",
      "option" + css + (growing && data ? " " + data.icon : ""),
      blocked ? "disabled" : "",
    );
  });
  const max =
    old?.tier && list.length === 1
      ? '<div class="maxed">' +
        icon(symbols[old.kind]) +
        (old.crown ? "<small>Crowned<br/>" : "<small>Fully grown<br/>") +
        stats(old).text +
        "</small></div>"
      : "";
  dock.innerHTML =
    '<section class="panel shop"><div class="shopHead"><b>' +
    (old ? stats({ ...old, crown: false }).name : "Plant a flower") +
    (growing && rank(old) ? " +" + rank(old) : "") +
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
  const growing = old?.crown && game.endless;
  const price = growing ? nextPrice(old) : preview ? stats(preview).price : 0;
  const paused = game.phase === "battle" ? "Paused · " : "";
  let detail = "80% refund";
  if (growing) detail = "Power " + (old.powerRank ?? 0) + " · Speed " + (old.speedRank ?? 0);
  else if (preview) {
    const range = game.range(preview, cursor);
    detail =
      (linked ? "+" + Math.round(game.linkBonus * 100) + "% · " : "") +
      hitText(preview) +
      " · " +
      Number(range.toFixed(2)) +
      " range";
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
  } else currentGarden.save();
  if (p && rank(p)) {
    controls();
    return;
  }
  const linked = p && game.linked(cursor, p.kind);
  cancelShop();
  if (p?.crown)
    toast(
      game.endless ? "Crowned! Select again for Power or Speed." : "Crowned! +50% damage",
      2300,
    );
  else if (linked)
    toast(
      "Pollinated! Nearby mixed flowers hit " + Math.round(game.linkBonus * 100) + "% harder.",
      2400,
    );
  if (!p) sound.chord([420, 320]);
}
function startWave(hunt = false) {
  if (game.phase !== "plan") return;
  accumulator = 0;
  if (!game.start(hunt)) {
    toast("Plant a flower on a + plot first.");
    return;
  }
  history = [];
  cancelShop();
  sound.chord([328, 438, 657]);
  if (hunt) toast("Gold hunt! Save Gust for the Sun thief’s sprint.", 3500);
  else if (game.trial === 10) toast("Gust hits every bug for 30% of its maximum health.", 3400);
  else if (game.state.wave === 1) toast("Use Gust once per wave to push bugs back.", 3400);
}
function finishWave() {
  const record = book[stage];
  const won = game.phase === "won",
    lost = game.phase === "lost";
  if (!lost) {
    record.cleared = Math.max(record.cleared, game.state.wave - (won ? 0 : 1));
    if (won) {
      record.stars = Math.max(record.stars, game.stars);
      record.save = moon() ? null : { ...structuredClone(game.state), wave: game.state.wave + 1 };
      persist(stage, book);
    } else checkpoint();
  }
  history = [];
  cancelShop();
  sound.chord(
    lost ? [330, 277, 220, 147] : won ? [392, 523, 659, 784, 1046, 1318] : [659, 784, 988],
  );
  currentGarden.save();
  if (won || lost) popup(won ? "won" : "lost");
  else if (game.draft.length) popup("gift");
  else if (game.crowns && game.state.wave === 6)
    toast("Crown an upgraded flower for +50% damage.", 3700);
  else if (game.season) toast(game.season.name + " · " + game.season.tip, 3500);
  else toast("Wave clear! +25 coins", 2100);
}
function hideDialog() {
  modal = "";
  if (dialog.open) {
    dialog.close();
    dialog.className = "panel";
    dialog.replaceChildren();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  previousStamp = 0;
}
function popup(name: Modal) {
  if (name === "help" && modal !== "help") helpReturn = modal;
  modal = name;
  dialog.className = "panel " + name;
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
    case "atlas":
      content = atlas(stage, moon(), previewNight, stars);
      break;
    case "brief":
      content =
        title(trial()[0]) +
        desc(trial()[1]) +
        desc("Five waves. Five hearts. Build with 520 coins and stop the Empress.");
      buttons = go("begin", "Plant by moonlight") + back;
      break;
    case "hunt":
      content =
        title("Gold hunt") +
        `<div class="bounty">${icon("bug")}
          <span>${icon("coin")} +${thief.coins}</span>
          <span>${icon("heart")} −${thief.harm}</span>
        </div>` +
        desc(
          "A <strong>Sun thief</strong> joins the second pack. It doubles its speed at half health.",
        ) +
        desc(
          `Catch it for ${thief.coins} coins. Lose ${thief.harm} hearts if it reaches the mill.`,
        );
      buttons = go("sendHunt", icon("play") + " Send hunt") + action("cancel", "Go back");
      break;
    case "gift":
      content =
        title("Choose a blessing") +
        desc("Pick one for the rest of this run. Choose again in three waves.");
      buttons =
        game.draft
          .map((id, i) => {
            const b = blessings[id];
            return action(
              "gift-" + id,
              icon(b.icon) +
                "<span><b>" +
                b.name +
                "</b><small>" +
                b.tip +
                "</small></span><kbd>" +
                (i + 1) +
                "</kbd>",
              "blessing",
            );
          })
          .join("") + back;
      break;
    case "help":
      content =
        '<h2 id="modal-title">How to play</h2><section class="guide">' +
        row(
          "heart",
          "Protect the mill. Guards and stags cost 2 hearts, queens cost 6 and the Empress costs 8. Smaller bugs cost 1.",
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
        row(
          "bug",
          "Green <strong>Menders</strong> heal their pack. Use Gust as a stag glows orange to stop its charge. The Empress hatches bugs at two-thirds and one-third health.",
        ) +
        row(
          "star",
          "From garden 4, <strong>Crown</strong> an upgraded flower from wave 6 for 50% more damage. Crowns are always available in Endless and Moonrise.",
        ) +
        row(
          "leaf",
          `In <strong>Endless</strong>, select a Crown again for more <strong>Power</strong> or <strong>Speed</strong>. The first upgrade costs ${firstPrice} coins. Each purchase adds ${priceStep} to that flower’s next price. A gold arrow means you can afford an upgrade.`,
        ) +
        row(
          "wind",
          "Pick a blessing every three waves. After Gust, spend 160 coins on <strong>Bloom</strong> for 4 seconds of double fire. Press B or tap Bloom.",
        ) +
        row(
          "moon",
          "Clear Starfall Peak to unlock <strong>Moonrise</strong>. Night trials start with 5 hearts. Win with all 5 for three stars.",
        ) +
        row(
          "coin",
          "Choose <strong>Gold hunt</strong> (H) before an Endless wave to add a Sun thief. It sprints at half health. Catch it for 120 coins or lose 3 hearts.",
        ) +
        row("view", "Drag to orbit or tilt the garden. Tap the view button to center it.") +
        '<p class="keys"><strong>Arrows / WASD</strong> move · <strong>Enter</strong> select · <strong>1–3</strong> buy · <strong>Esc</strong> back · <strong>Space</strong> send wave · <strong>G</strong> gust · <strong>U</strong> undo before wave · <strong>F</strong> speed · <strong>Q/E</strong> orbit · <strong>R</strong> center · <strong>P</strong> pause · <strong>M</strong> sound</p></section>';
      buttons = go("closeHelp", "Got it");
      break;
    case "pause":
      content =
        title("Garden paused") +
        (moon() ? desc("<strong>" + trial()[0] + "</strong><br>" + trial()[1]) : "") +
        (game.season
          ? desc("<strong>" + game.season.name + "</strong><br>" + game.season.tip)
          : "") +
        (game.state.gifts?.length
          ? '<div class="activeGifts">' +
            blessings
              .map((b, i) =>
                game.bonus(i)
                  ? "<span>" +
                    icon(b.icon) +
                    b.name +
                    (game.bonus(i) > 1 ? " ×" + game.bonus(i) : "") +
                    "</span>"
                  : "",
              )
              .join("") +
            "</div>"
          : "");
      buttons =
        resume +
        (game.phase === "battle" ? action("retry", "Retry wave") : "") +
        action("audio", pauseSound()) +
        action("help", "How to play") +
        action("restart", "Restart garden") +
        back;
      break;
    case "won": {
      const final = stage === stages.length - 1;
      const nextTrial = nights.findIndex((r) => !r.stars);
      const complete = moon() && nextTrial < 0;
      const trialCount = nights.filter((r) => r.stars).length;
      const msg = moon()
        ? complete
          ? "All Moonrise trials won. Your mills now fly prism sails."
          : "Moonrise · " +
            trialCount +
            " of " +
            nights.length +
            " trials won." +
            (trialCount === starfall + 1 ? " Your mills now fly golden sails." : "")
        : final
          ? "All " + stages.length + " gardens defended. The Empress has fallen!"
          : stages[stage + 1].name +
            " is open!" +
            (stage === starfall ? " Moonrise trials are open too." : "");
      content =
        title(
          complete
            ? "Prism sails!"
            : moon()
              ? "Dawn breaks!"
              : final
                ? "Gardens saved!"
                : "Mill defended!",
        ) +
        stars(game.stars) +
        desc(msg);
      buttons =
        (moon()
          ? complete
            ? go("moonrise", "See all gardens")
            : go("trial-" + nextTrial, "Next trial " + icon("next"))
          : (final
              ? go("moonrise", icon("moon") + " Explore Moonrise")
              : go("advance", "Next garden " + icon("next"))) +
            action("endless", "Continue endless")) +
        (!moon() && stage === starfall
          ? action("moonrise", icon("moon") + " Explore Moonrise")
          : "") +
        action("new", "Play again") +
        (complete ? "" : back);
      break;
    }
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
  if (modal === "atlas" || modal === "brief" || modal === "hunt") {
    hideDialog();
    return;
  }
  if (modal === "help") {
    if (helpReturn === "pause") popup("pause");
    else hideDialog();
  } else if (modal === "pause") {
    hideDialog();
    sound.tone(523);
  } else if (modal === "replace") hideDialog();
  else if (modal === "restart" || modal === "retry") popup("pause");
  else if (!modal && !atHome) {
    if (shopping || cursor >= 0) cancelShop();
    else popup("pause");
  }
}
function trigger(id: string) {
  if (contextLost) return;
  if (id === "audio") {
    sound.toggle();
    drawAudio();
    return;
  }
  sound.unlock();
  if (id === "atlas" || id === "moonrise") {
    if (!atHome) {
      book = nights;
      menu(stage);
    }
    previewNight = moon();
    popup("atlas");
    return;
  }
  if (modal === "atlas") {
    if (id === "dismiss") hideDialog();
    if (id === "day" || id === "night") {
      previewNight = id === "night";
      popup("atlas");
      dialog
        .querySelector<HTMLButtonElement>('[data-action="' + id + '"]')
        ?.focus({ preventScroll: true });
    }
    if (id.startsWith("map-")) {
      book = previewNight ? nights : campaign;
      menu(Number(id.slice(4)));
      sound.tone(462);
    }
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
    if (modal === "hunt" && id === "sendHunt") {
      hideDialog();
      startWave(true);
      return;
    }
    if (["resume", "closeHelp", "cancel", "begin"].includes(id)) back();
    if (id.startsWith("trial-")) menu(Number(id.slice(6)));
    if (modal === "gift" && id.startsWith("gift-")) {
      const which = Number(id.slice(5));
      if (game.choose(which)) {
        history = [];
        hideDialog();
        checkpoint();
        controls();
        toast(blessings[which].name + " · " + blessings[which].tip, 3500);
        sound.chord([523, 659, 784, 1046]);
      }
    }
    if (id === "retryNow") launch(book[stage].save ?? undefined);
    if (id === "advance") menu(stage + 1);
    if (id === "retry" || id === "restart") popup(id);
    if (id === "endless") {
      hideDialog();
      game.continue();
      checkpoint();
      controls();
      popup("gift");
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
  if (id === "bloom" && game.canBloom) {
    if (game.bloom()) {
      sound.chord([523, 784, 1046, 1568]);
      controls();
      toast("Super Bloom! Double fire for 4 seconds.", 1900);
    } else
      toast(
        game.state.cash < bloomPrice
          ? "Bloom needs " + (bloomPrice - game.state.cash) + " more coins."
          : "Wait for the next beetle.",
        1600,
      );
  }
  if (id === "wave") startWave();
  if (id === "hunt" && game.phase === "plan" && game.endless && game.state.beds.some(Boolean))
    popup("hunt");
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
    ![
      " ",
      "enter",
      "escape",
      "p",
      "g",
      "h",
      "f",
      "u",
      "m",
      "t",
      "b",
      "q",
      "e",
      "r",
      "?",
      "1",
      "2",
      "3",
    ].includes(key)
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
    if (modal === "gift" && ["1", "2", "3"].includes(key)) {
      trigger("gift-" + game.draft[Number(key) - 1]);
      return;
    }
    if (modal === "help" && dir?.[1]) {
      dialog.scrollBy(0, dir[1] * 60);
      return;
    }
    if ((key === "p" && modal === "pause") || (key === "?" && modal === "help")) back();
    else if (dir) {
      const buttons = [...dialog.querySelectorAll("button")];
      const n = buttons.indexOf(active as HTMLButtonElement);
      const jump = modal === "atlas" && n >= 3 && dir[1] ? 3 * dir[1] : dir[0] || dir[1];
      buttons[(n + jump + buttons.length) % buttons.length].focus();
    }
    return;
  }
  if (key === "?") {
    popup("help");
    return;
  }
  if (focus) active.blur();
  if (atHome) {
    if (key === "t") trigger("atlas");
    else if (dir) trigger((dir[0] || dir[1]) > 0 ? "next" : "prev");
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
  if (key === "h") trigger("hunt");
  if (key === "b") trigger("bloom");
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
    if (!atHome && game.phase === "battle") battleHud();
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
    !data.history.every(
      (p) =>
        validPlan(p) && p.stage === restored.state.stage && !!p.night === !!restored.state.night,
    ) ||
    JSON.stringify(data.start) !==
      JSON.stringify((restored.state.night ? nights : campaign)[restored.state.stage].save)
  )
    return false;
  stage = restored.state.stage;
  book = restored.state.night ? nights : campaign;
  if (!unlocked()) return false;
  atHome = false;
  game = restored;
  game.emit = effect;
  document.body.className = moon() ? "moon" : "";
  speed = data.speed === 2 ? 2 : 1;
  history = data.history;
  cancelShop();
  view.load(game, false, sails());
  view.draw(game, 0, cursor, null);
  if (game.phase === "battle") popup("pause");
  else if (game.draft.length) popup("gift");
  else if (moon() && game.state.wave === 1 && !game.state.beds.some(Boolean)) popup("brief");
  return true;
}
drawAudio();
if (!resumeGarden()) menu(stage);
requestAnimationFrame(tick);
