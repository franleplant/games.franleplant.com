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
import { clock, duel, GhostRun, opponents, readGhost } from "./ghost.ts";
import { menuKey, Movement, PointerGuard } from "./selection.ts";
import { addEditor, guide, labelControls, loadControls } from "./guide.ts";
import { accessMenu, initAccess, reduced as still } from "./accessibility.ts";
import { Practice, PracticeRecord, drills, tempos, type Result, type Tempo } from "./practice.ts";

import { daySeed } from "./memory.ts";
import { firstTrial, sweepBonus } from "./merit.ts";
import { backcutBonus } from "./backcut.ts";
import { chimeBonus } from "./formation.ts";
import { riposteBonus } from "./feint.ts";
import { chimeAnchor } from "./warnings.ts";
import grove from "./grove.jpg";
import { photoMode } from "./photo.ts";
import { View } from "./view.ts";
import { duelHint, finishingCut, primaryCue, recovering } from "./rhythm.ts";
import { audio, bladeCue, gong, music, reverseCue, sound, swordSwing } from "./sound.ts";

type Mode =
  | "armory"
  | "title"
  | "playing"
  | "photo"
  | "pause"
  | "help"
  | "trained"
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
let ghost: GhostRun | undefined;
let practice: Practice | undefined;
let tempo: Tempo = "Guided";
const learned = new PracticeRecord();
let campaign: Journey | null = null;
const store = checkpoint<Journey>("chain-of-thought", () => campaign);
if (store.initial && valid(store.initial) && !store.initial.endless) campaign = store.initial;
saved = campaign;
const closet = new Armory(campaign);
let pendingArmor: string | undefined;
let suit = closet.equipped,
  yaw = -0.37,
  turn: { id: number; x: number } | undefined;
let returnTo = "start";
const touch = matchMedia("(pointer:coarse)").matches;
const cut = el("cut");
const stick = el("steer");
const movement = new Movement();
const controls = loadControls();
initAccess();
labelControls(controls);
cut.hidden = stick.hidden = !touch;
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
const pointers = new PointerGuard();
let drag: { id: number; p: Point; swiping: boolean } | undefined;
let strike: "space" | { id: number; origin: Point; aim?: Point } | undefined;
let autoTime = 0;
let last = performance.now();
const title = (j: Journey) =>
  ghost
    ? "Ghost run  /  " + (ghost.rounds.length + 1) + " of " + opponents.length
    : j.memory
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
    ? campaign.reward
      ? "Choose mod"
      : "Continue · " + pad(campaign.stage + 1)
    : "Start run";
  el("owned").textContent = closet.unlocked.size + " / " + armor.length;
  el("fresh").hidden = !campaign;
  el("secondAct").hidden = !closet.unlocked.has(2) || !!(campaign && campaign.stage >= 4);
}
function cancelStrike() {
  drag = undefined;
  strike = undefined;
  f?.cancelInput();
}
function cancel() {
  movement.clear();
  stick.classList.remove("held");
  cancelStrike();
}
function set(next: Mode) {
  cancel();
  if (mode === "title") returnTo = document.activeElement?.id || "start";
  mode = next;
  document.body.dataset.mode = next;
  const active = mode === "playing";
  if (!active) write("hint", "");
  el("titleScreen").hidden = mode !== "title" && mode !== "help";
  el("titleScreen").inert = mode === "help";
  document.getElementById("arcade-help")?.toggleAttribute("inert", mode !== "title");
  el("photo").hidden = mode !== "photo";
  el("showroom").hidden = mode !== "armory";
  el("unlocked").hidden = true;
  el("lineup").hidden = true;
  el("bank").hidden = el("route").hidden = true;
  el("closePanel").hidden = mode !== "help";
  delete el("panel").dataset.brief;
  el("hud").hidden = el("pause").hidden = !active;
  el("repeatDrill").hidden = el("drillSteps").hidden = !(active && practice);
  el("panel").hidden =
    active || mode === "photo" || mode === "title" || mode === "clear" || mode === "armory";
  el("clear").hidden = mode !== "clear";
  if (!active && next !== "clear") audio(false);
  updateButtons();
}
function home() {
  ghost = undefined;
  practice = undefined;
  const back = mode === "help" || mode === "armory";
  if (!back && campaign) assist = campaign.assist;
  turn = undefined;
  set("title");
  el(back && document.getElementById(returnTo) ? returnTo : "start").focus({
    preventScroll: true,
  });
}
type Option = [string, () => void, string?, number?, string?];
function panel(
  mode: Mode,
  tag: string,
  name: string,
  text: string,
  options: Option[],
  optionsFirst = false,
) {
  set(mode);
  // Keep the tab sequence aligned with the guide's visual reading order.
  if (optionsFirst) el("copy").before(el("options"));
  else el("report").after(el("options"));
  el("status").textContent = tag;
  el("headline").textContent = name;
  el("copy").innerHTML =
    !touch && (mode === "pause" || mode === "lost") ? controls.instructions(text, true) : text;
  if (mode === "pause") {
    accessMenu(el("copy"));
    if (!touch) addEditor(el("copy"), controls);
  }
  const results = mode === "upgrade" || mode === "won" || mode === "lost";
  el("decisionKeys").hidden = touch || !results;
  el("report").hidden = !results;
  if (results) {
    const hits = f.damageTaken + (f.memory?.breaches ?? 0);
    const rank =
      f.result === "lost" ? "—" : hits === 0 ? "S" : hits <= 2 ? "A" : hits <= 4 ? "B" : "C";
    el("report").innerHTML =
      "<strong>" +
      rank +
      (rank === "—" ? "" : "<small>Defense</small>") +
      "</strong><span>Time<b>" +
      (f.memory ? f.memory.time : elapsed).toFixed(1) +
      "s</b></span><span>" +
      (f.memory ? "Seals left" : "Hits taken") +
      "<b>" +
      (f.memory?.integrity ?? f.damageTaken) +
      "</b></span><span>" +
      (f.copy ? "Reversals" : "Parries") +
      "<b>" +
      (f.copy ? f.reversals : f.parries) +
      "</b></span>";
  }
  el("options").replaceChildren();
  for (const [i, [label, action, info, relic, caption]] of options.entries()) {
    const b = document.createElement("button");
    b.className = info ? "choice" : i === 0 ? "primary" : "";
    if (info) {
      const name = document.createElement("strong"),
        copy = document.createElement("small");
      name.textContent = label;
      copy.textContent = info;
      if (relic !== undefined) {
        const art = document.createElement("i");
        const columns = relic >= 8 ? 5 : 4;
        const tile = relic >= 8 ? relic - 8 : relic;
        art.className = relic >= 8 ? "relic talisman" : "relic";
        art.style.backgroundPosition =
          ((tile % columns) * 100) / (columns - 1) +
          "% " +
          Math.floor(tile / columns) * 100 +
          "%";
        const boost = document.createElement("em");
        boost.textContent =
          caption ??
          [
            "4 → 6 targets",
            f.run.max + " → " + (f.run.max + 2) + " integrity",
            "2.2 → 3.4 sec",
            "4 → 3 links",
            "+1 integrity",
            "2× finisher",
            "2× protection",
            "+1 per kill",
            "Full repair",
            "+70 ms",
            "Free launch",
            "2 per parry",
            "+1 sec",
            "+1 per wave",
            "+180 ms",
            "2× recovery",
            "Second chance",
            "+2 damage",
          ][relic];
        if (!caption) {
          const next = advance(f.run, relic);
          copy.textContent += "  ·  " + next.life + "/" + next.max + " HP";
        }
        b.append(art, boost);
      }
      b.append(name, copy);
    } else b.textContent = label;
    b.onclick = (event) => {
      if (!event.detail || (!results && mode !== "trained") || pointers.accept(performance.now()))
        action();
    };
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
const introductions = new Set<string>();
function skipEntrance() {
  if (mode !== "playing" || !view || view.opening === 1) return false;
  view.opening = 1;
  el("pause").hidden = false;
  el("hud").hidden = false;
  view.draw(f, 0);
  return true;
}
function launch(j: Journey, race?: GhostRun, drill?: Practice) {
  ghost = race;
  practice = drill;
  el("pace").hidden = !ghost?.best;
  view ??= createGraphics(() => new View(canvas, over));
  if (!drill) saved = j;
  pendingArmor = undefined;
  if (!drill && !j.endless && !j.duel && !j.memory) {
    campaign = j;
    store.save();
  }
  f = new Fight(j, view.bounds);
  elapsed = menuTime = 0;
  document.body.dataset.stage = String(j.stage % 5);
  view.outfit(closet.equipped);
  view.reset(j.memory ? -1 : j.stage);
  if (j.reward) {
    f.units = [];
    f.storm = undefined;
    f.echoes = [];
    f.events = [];
    f.arrivals = "";
    f.result = "clear";
    f.damageTaken = j.reward.hits;
    f.reversals = j.reward.reversals;
    f.parries = j.reward.parries ?? 0;
    elapsed = j.reward.time;
    finishing = 1.75;
    view.draw(f, 0, undefined, finishing);
    finish();
    return;
  }
  resume();
  const intro =
    j.duel || f.throne ? "boss" + j.stage : f.rival && !j.stage && !j.endless ? "fox" : "";
  if (!drill && !still && intro && !introductions.has(intro)) {
    introductions.add(intro);
    view.opening = 0;
    el("pause").hidden = true;
    el("hud").hidden = true;
  }
  gong(false);
  el("level").textContent = drill ? "Practice  /  " + pad(drill.index + 1) : title(j);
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
    campaign = {
      ...campaign,
      assist,
      max,
      life: Math.max(1, campaign.life + max - campaign.max),
    };
  }
  launch(campaign);
}
function returnToCourt() {
  const enter = () =>
    launch({
      ...start(assist),
      stage: 5,
      mods: [0, 3, 5, 6, 8],
      charge: 4,
    });
  panel(
    "help",
    "Act II  /  Trials 06–10",
    "Beyond the gate",
    "<p>Hunt Veil Moth and silence the Bell Warden. Start at Lantern Court with a fresh score, a full repair and five equipped mods.</p>" +
      (campaign ? "<p>This replaces the saved campaign.</p>" : ""),
    [
      ["Enter Act II", enter],
      ["Back", home],
    ],
  );
}
function duelKey(stage: number) {
  return (
    (stage === 0
      ? "cot:fox:"
      : stage === 1
        ? "cot:storm:"
        : stage === 6
          ? "cot:moth:"
          : stage === 9
            ? "cot:warden:"
            : "cot:duel:") + (assist ? "story" : "standard")
  );
}
function startGhost() {
  launch(duel(0, assist), new GhostRun(assist));
}
function duels() {
  ghost = undefined;
  const best = readGhost(assist)?.at(-1)?.at(-1)?.[0];
  panel(
    "help",
    "Timed challenge  /  " + (assist ? "Story" : "Standard"),
    "Boss duel",
    '<button id="ghostStart" class="primary">Ghost run <svg><use href="#arrow" /></svg></button>' +
      "<span>Five bosses. One life bar.<br>" +
      (best
        ? "Your ghost  /  <b>" + clock(best) + "</b>"
        : "Steal mods or heal between fights.") +
      "</span>",
    opponents.map(({ name }, i) => [name, () => launch(duel(i, assist))]),
  );
  el("ghostStart").onclick = startGhost;
  el("ghostStart").focus({ preventScroll: true });
  el("panel").dataset.brief = "duels";
  const cards = el("options").querySelectorAll("button");
  cards.forEach((b, i) => {
    const { name, stage, id, hint } = opponents[i];
    let best = 0;
    try {
      best = Number(localStorage.getItem(duelKey(stage)));
    } catch {}
    b.id = id;
    b.className = "opponent";
    b.innerHTML =
      "<em>" +
      (best ? "Best  /  " + best.toFixed(1) + "s" : "First attempt") +
      "</em><strong>" +
      name +
      "</strong><small>" +
      hint +
      "</small>";
  });
}

function ghostResult(race: GhostRun) {
  const won = f.result === "clear";
  const n = race.rounds.length;
  const next = opponents[n];
  const difference = race.difference;
  const running = won && !race.complete;
  const options: Option[] = [];
  let summary = clock(won ? race.total : race.time(elapsed));
  if (won && difference !== undefined) {
    summary += difference
      ? "  ·  " +
        (Math.abs(difference) / 100).toFixed(2) +
        "s " +
        (difference < 0 ? "ahead of" : "behind") +
        " your ghost"
      : "  ·  Tied with your ghost";
  } else if (race.complete) summary += "  ·  Race your ghost on the next run.";
  else if (!won) summary += "  ·  " + next.hint;
  else summary += "  ·  " + f.run.life + "/" + f.run.max + " HP left";
  if (running) {
    const relic = opponents[n - 1].relic!;
    for (const steal of [true, false]) {
      const j = race.next(f.run, steal);
      const health = j ? j.life + "/" + j.max + " HP" : "Need 2 HP";
      options.push([
        steal ? skills[relic].name : f.run.life === f.run.max ? "Keep full HP" : "Mend",
        () => {
          if (j) launch(j, race);
        },
        steal ? skills[relic].info : "Leave this mod behind. Keep your other mods and links.",
        steal ? relic : 8,
        (steal ? "Steal −1 HP" : f.run.life === f.run.max ? "Pass" : "Heal +2 HP") +
          "  ·  " +
          health,
      ]);
    }
  } else {
    options.push(["Run again", startGhost], ["Boss duel", duels], ["Title screen", home]);
  }
  panel(
    running ? "upgrade" : won ? "won" : "lost",
    "Ghost run  /  " +
      (race.assist ? "Story" : "Standard") +
      "  /  " +
      n +
      " of " +
      opponents.length,
    running
      ? "Next · " + next.name
      : won
        ? race.personalBest
          ? "New ghost"
          : "Run complete"
        : "Run ended",
    summary,
    options,
  );
  el("panel").dataset.brief = "ghost";
  el("report").hidden = true;
  if (running && f.run.life < 2) {
    const [steal, mend] = el("options").querySelectorAll("button");
    steal.disabled = true;
    mend.focus({ preventScroll: true });
  }
  const lineup = el("lineup");
  lineup.hidden = false;
  lineup.replaceChildren(
    ...opponents.map(({ name, id }, i) => {
      const tile = document.createElement("span");
      const time = i < n ? (race.segment(i) / 100).toFixed(2) + "s" : "";
      tile.className =
        "portrait " + id + (i < n ? " fallen" : i === n ? (won ? " current" : " lost") : "");
      tile.setAttribute("role", "img");
      tile.setAttribute("aria-label", name + (time ? " defeated in " + time : ""));
      tile.innerHTML = "<b>" + time + "</b>";
      return tile;
    }),
  );
  if (pendingArmor) {
    write("unlocked", "Armor unlocked  /  " + pendingArmor);
    el("unlocked").hidden = false;
    pendingArmor = undefined;
  }
}
function endless() {
  launch(start(assist, true));
}
function retry() {
  if (saved) launch(saved);
}
function celebrate() {
  const j = f.run;
  // The final cut can outlast a tab. Save the unlock before retiring the checkpoint.
  if (ghost) {
    ghost.clear(elapsed);
    if (ghost.complete) pendingArmor = closet.earn("ghost");
  } else pendingArmor = closet.earn(j);
  if (!j.endless && !j.duel && !j.memory) {
    campaign =
      j.stage === chapters.length - 1
        ? null
        : {
            ...j,
            reward: {
              time: elapsed,
              hits: f.damageTaken,
              reversals: f.reversals,
              parries: f.parries,
            },
          };
    store.save();
  }
  if (still) {
    finish();
    gong(true);
    return;
  }
  set("clear");
  audio(enabled);
  gong(true);
  finishing = 0;
  find("#clear span").textContent = f.throne
    ? f.sovereign === "warden"
      ? "The bell falls silent"
      : "The veil parts"
    : f.fox
      ? "The Fox falls"
      : f.memory
        ? "Memory secured"
        : f.storm
          ? "Stormcoil slain"
          : f.run.endless
            ? "Sector clear"
            : f.run.stage === 4
              ? "System offline"
              : "Trial " + pad(f.run.stage + 1) + " clear";
  view!.emit({ kind: "kill", x: f.hero.x, z: f.hero.z, size: 1.65, angle: 0 });
}
function inspect() {
  set("photo");
  photoMode(view!, f, resume);
}
function waveAwards() {
  const awards = [];
  if (f.merit.waveBonus) awards.push("Wave bonus +" + f.merit.waveBonus.toLocaleString());
  if (firstTrial(f) && !f.run.reward) {
    if (f.formation.chimed) awards.push("Diagonal chime +" + chimeBonus);
    else if (f.merit.swept) awards.push("Four-knot sweep +" + sweepBonus);
    else awards.push("Link all 4 in wave 2 for +" + sweepBonus);
  }
  if (f.counterBonus) awards.push("Clean counter +" + f.counterBonus.toLocaleString());
  if (f.feint.landed) awards.push("Riposte +" + f.feint.landed * riposteBonus);
  if (f.backcut.landed) awards.push("Backcut +" + f.backcut.landed * backcutBonus);
  return awards.length ? "<p><b>" + awards.join(" · ") + "</b></p>" : "";
}
function pause() {
  if (mode === "pause") {
    resume();
    return;
  }
  if (mode !== "playing") return;
  skipEntrance();
  if (practice) {
    panel(
      "pause", "Practice  /  " + practice.lesson.name, "Paused",
      "<p>" + practice.lesson.goal + "</p>",
      [["Resume", resume], ["Retry drill", repeatDrill], ["All drills", practiceMenu], ["Title screen", home]],
    );
    addTempo();
    return;
  }
  panel(
    "pause",
    title(f.run),
    "Paused",
    (ghost
      ? "<p><b>Ghost run</b>  ·  Five bosses on one life bar. " +
        (ghost.best
          ? "The violet bar tracks boss health in your fastest run."
          : "Finish all five to record your ghost.") +
        "</p>"
      : "") +
      "<p>" +
      (touch
        ? "Slide to move. Tap Cut or hold to chain. To dash, double-tap the stick edge or tap empty ground."
        : "Move with WASD. Tap Space to cut or hold to chain. F parries gold. Shift dashes. E releases Burst.") +
      "</p><p>" +
      (f.throne
        ? f.throne.advice
        : f.fox
          ? "Strike from outside her attack lane or parry to open her guard. She learns repeated combos and can counter your second hit."
          : f.storm
            ? f.storm.directed
              ? (touch ? "Hold Cut and slide" : "Hold Space and aim with A or D") +
                " toward the gold orb. Switch sides after each hit. When the shield rises, link both orbs to the head during the beam or parry on gold."
              : "Link a gold orb to the head. Dash out of a red bite. Break a charging shield with a parry or a chain through both orbs to the head."
            : f.boss && f.swordExchange
              ? "Parry the thrust on gold. Break the mirrors, then dodge the red sweep and parry the next thrust."
              : f.rival
                ? firstTrial(f) && f.wave === 3
                  ? "Parry both gold flashes or move through the teal arrows and cut. A Backcut hits for three and stops the second sword."
                  : "Flank the duelist or break her guard with a parry."
                : "Burst clears fire and violet replays. Dash on the white flash to reverse a replay.") +
      "</p>" +
      (firstTrial(f)
        ? "<p><b>Riposte +" + riposteBonus + ".</b> Parry, cut once and stop moving. " +
          (touch ? "Tap Feint" : "Press Shift to feint") +
          ", parry the return on gold and cut again.</p>"
        : f.rival || f.boss || f.storm
        ? "<p><b>Crosscut.</b> " +
          (touch
            ? "Hold Cut when their guard breaks. Slide to steer. Lift"
            : "Hold Space on an exposed boss. Steer with WASD. Release") +
          " as the blades meet. Tap first for extra damage.</p>"
        : "") +
      (f.run.mods.length
        ? "<p><b>Equipped</b> &nbsp; " +
          f.run.mods.map((i) => skills[i].name).join(" · ") +
          "</p>"
        : ""),
    [
      ["Resume", resume],
      [touch ? "Photo mode" : "Photo mode  /  V", inspect],
      ghost ? ["Restart Ghost run", startGhost] : [f.memory ? "Retry" : "Retry trial", retry],
      ["Title screen", home],
    ],
  );
}
function finish() {
  if (ghost) {
    ghostResult(ghost);
    audio(enabled);
    if (f.result === "lost") gong(false, true);
    return;
  }
  const j = f.run,
    stats =
      j.score.toLocaleString() +
      " points &nbsp; / &nbsp; " +
      j.kills +
      (j.kills === 1 ? " kill" : " kills") +
      " &nbsp; / &nbsp; " +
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
    const hint = f.formation.members.length
      ? "Blue knots share a guard. Hold " +
        (touch ? "Cut" : "Space") +
        " until at least two knots turn green, then release. A full eight-link Burst can also break them."
      : f.throne
        ? f.throne.advice
        : f.fox
          ? "Parry gold or strike from her side. If she reads your combo, " +
            (touch ? "hold Cut" : "hold Space") +
            " and release on the chime for a Crosscut."
          : f.storm
            ? (touch ? "Hold Cut and slide" : "Hold Space and aim with A or D") +
              " toward the gold orb. Finish on the head, then switch sides. Parry the beam on gold."
            : firstTrial(f) && f.wave === 3 && f.rival
              ? "The Fox catches repeated cuts. Stop attacking and " +
                (touch ? "tap Parry" : "press F") +
                " on each gold flash. Or step through the teal arrows and cut."
            : f.rival
              ? (touch ? "Tap Parry" : "Press F") +
                " on the gold flash to break her guard. Then tap " +
                (touch ? "Cut" : "Space") +
                " three times."
              : f.copy
                ? "Dash when the ring flashes white to reverse a replay. Red replays resist Burst."
                : touch
                  ? "Tap empty ground to evade. Swipe through several enemies before lifting."
                  : "Press Shift to evade. Hold Space to automatically chain targets.";
    panel("lost", title(j), "Signal lost", "<p>" + hint + "</p>" + stats, [
      ["Retry trial", retry],
      ["Title screen", home],
    ]);
  } else if (j.duel) {
    let best = "";
    try {
      const k = duelKey(j.stage);
      const prior = Number(localStorage.getItem(k)) || Infinity;
      if (elapsed < prior) localStorage.setItem(k, String(elapsed));
      best = elapsed < prior ? "Personal best" : "Best " + prior.toFixed(1) + "s";
    } catch {}
    panel(
      "won",
      "Boss duel  /  " + (j.assist ? "Story" : "Standard"),
      f.throne
        ? f.throne.title + " defeated"
        : f.fox
          ? "The Fox falls"
          : f.storm
            ? "Stormcoil slain"
            : "Architect down",
      "<p>" +
        best +
        (f.crosscuts
          ? "  ·  " + f.crosscuts + (f.crosscuts === 1 ? " Crosscut" : " Crosscuts")
          : "") +
        "</p>" +
        stats,
      [
        ["Fight again", retry],
        ["Ghost run", startGhost],
        ["Boss duel", duels],
        ["Title screen", home],
      ],
    );
  } else if (!j.endless && j.stage === chapters.length - 1) {
    saved = campaign = null;
    store.save();
    panel(
      "won",
      "Both acts complete  /  10 of 10",
      "Unbound",
      "<p>The last bell goes silent. The machine waits for a move it can predict. You sheath your blade and walk away.</p>" +
        waveAwards() +
        stats +
        "<p><b>Ghost run</b>  ·  Face all five bosses on one life bar.</p>",
      [
        ["Ghost run", startGhost],
        ["Endless", endless],
        ["New run", begin],
        ["Title screen", home],
      ],
    );
  } else {
    const choices: Option[] = (j.endless && j.stage >= 4 ? undefined : paths[j.stage])?.map(
      (i) => [skills[i].name, () => launch(advance(j, i)), skills[i].info, i],
    ) ?? [["Continue", () => launch(advance(j))]];
    const story = [
      "Stormcoil guards the next gate. Cut a gold orb, then its head. Switch sides on the next attack.",
      "The system has learned your style. It will replay every cut in violet. Move before the echo hits.",
      "The Mirrors seal your replays in red. A timed dash can turn one against them.",
      "End your chain on the Architect. When its shield rises, take out both Mirrors.",
      "The Architect is down, but the bells are still ringing. Cross Lantern Court to find the signal.",
      "Veil Moth waits above the lanterns. Dash clear of the dive and parry both sickles on gold.",
      "In the Silent Choir, bell strikes cross the roof. Leave the gold X or reverse a trail to silence it.",
      "The Fox has copied your blade. Dash on white to turn her shadow against her.",
      "One voice remains. Dash when the Warden’s trail flashes white to send the toll back.",
    ][j.stage];
    panel(
      "upgrade",
      title(j) + " clear",
      j.stage === 4 && !j.endless
        ? "Act I complete"
        : choices.length > 1
          ? "Choose a mod"
          : "Sector clear",
      waveAwards() + "<p>" + (j.endless ? stats : story) + "</p>",
      choices,
    );
    if (!j.endless) {
      el("route").hidden = el("bank").hidden = false;
      el("route").innerHTML =
        chapters
          .map(
            (_, i) =>
              '<i class="' +
              (i <= j.stage ? "done" : i === j.stage + 1 ? "current" : "") +
              '"></i>',
          )
          .join("") +
        "<b>" +
        (j.stage >= 4 ? "Act II" : "Act I") +
        "  /  " +
        pad(j.stage + 2) +
        " " +
        chapters[j.stage + 1].name +
        "</b>";
    }
  }
  if (f.result === "clear") {
    const reward = pendingArmor ?? closet.earn(j);
    pendingArmor = undefined;
    if (reward) {
      el("unlocked").textContent = "Armor unlocked  /  " + reward;
      el("unlocked").hidden = false;
    }
  }
  audio(enabled);
  if (f.result === "lost") gong(false, true);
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
el("duel").onclick = duels;
el("bank").onclick = (event) => {
  if (!event.detail || pointers.accept(performance.now())) home();
};
el("fresh").onclick = begin;
el("secondAct").onclick = returnToCourt;
function howToPlay() {
  const lesson = guide(touch);
  panel(
    "help",
    "First duel",
    "How to play",
    (touch ? lesson : controls.instructions(lesson, true)),
    [
      ["Practice", practiceMenu],
      [campaign ? "Continue" : "Start run", play],
    ],
    true,
  );
  el("panel").dataset.brief = "guide";
  find("button", el("options")).id = "practice";
  accessMenu(el("copy"));
  if (!touch) addEditor(el("copy"), controls);
}
el("guide").onclick = howToPlay;

function addTempo() {
  const label = document.createElement("label");
  const select = document.createElement("select");
  label.className = "tempo";
  label.textContent = "Practice speed";
  select.id = "tempo";
  for (const choice of tempos) select.append(new Option(choice));
  select.value = tempo;
  select.onchange = () => {
    tempo = tempos[select.selectedIndex];
    if (practice) practice.tempo = tempo;
  };
  label.append(select);
  el("copy").prepend(label);
}

function practiceMenu() {
  practice = undefined;
  panel(
    "help",
    "Training  /  " + learned.size + " of " + drills.length,
    "Practice",
    "<p>Guided slows time at each cue. " +
      (learned.sessionOnly
        ? "Storage unavailable. New bests last this session."
        : "Checks show your best pace. Campaign progress stays separate.") +
      "</p>",
    drills.map(({ name }, i) => [name, () => runDrill(i)]),
  );
  el("panel").dataset.brief = "practice";
  el("options").querySelectorAll("button").forEach((b, i) => {
    const best = learned.best(i);
    b.className = "drill";
    b.id = "drill" + i;
    b.innerHTML =
      "<i>" + (best ? "✓" : pad(i + 1)) + "</i><span>" + drills[i].name +
      (best ? " <em>" + best + "</em>" : "") +
      "<small>" + drills[i].route.join("  ›  ") + '</small></span><svg><use href="#arrow" /></svg>';
  });
  addTempo();
}

function runDrill(index: number) {
  const drill = new Practice(index, tempo);
  el("drillSteps").replaceChildren(...drill.lesson.route.map((label) => {
    const item = document.createElement("li");
    item.textContent = label;
    return item;
  }));
  launch(drill.setup(), undefined, drill);
}
function repeatDrill() {
  if (practice) runDrill(practice.index);
}
el("repeatDrill").onclick = repeatDrill;
if (!touch) el("repeatDrill").title = "Retry drill / Backspace";

function debrief(drill: Practice, result: Result) {
  learned.record(drill);
  const next = drill.index + 1;
  const options: Option[] = [["Retry", repeatDrill], ["All drills", practiceMenu], ["Title screen", home]];
  if (result.pass && drills[next]) options.unshift([drills[next].name + " →", () => runDrill(next)]);
  panel(
    "trained",
    drill.lesson.name + "  /  " + (result.pass ? "Complete · " + drill.pace : "Practice"),
    result.title,
    "<p>" + result.advice + "</p>",
    options,
  );
  el("panel").dataset.brief = result.pass ? "passed" : "again";
  if (result.pass) gong(true);
}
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
  strike = undefined;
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
function dash(keyboard = false) {
  if (mode !== "playing") return;
  if (f.dash?.sky) {
    if (f.dash.sky.flee()) {
      drag = undefined;
      strike = undefined;
    }
    return;
  }
  const dir = direction(),
    h = f.hero;
  // Only consume the new action after its label has actually been shown.
  // A held direction or a stick double-tap still performs an evade.
  if (!dir.x && !dir.z && el("evade").classList.contains("feint") && f.feint.press(f)) return;
  if (!dir.x && !dir.z && keyboard && f.bufferRise()) return;
  if (f.dash && !f.danger) return;
  if (!dir.x && !dir.z && f.rise()) return;
  const directed = !!(dir.x || dir.z);
  if (!dir.x && !dir.z) {
    dir.x = h.x > 0 ? -1 : 1;
    dir.z = f.danger ? 0 : h.z > 0 ? -1 : 1;
  }
  if (f.evade({ x: h.x + dir.x * 4, z: h.z + dir.z * 4 }, directed)) {
    drag = undefined;
    strike = undefined;
  }
}
actionButton("evade", dash);
function parry() {
  if (mode === "playing") f.parry();
}
actionButton("parry", parry);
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
    view!.emit(event, !!f.clash);
    sound(event);
  }
  f.events = [];
  bladeCue(f);
  swordSwing(f.dash);
  view!.draw(f, dt, f.drawTime && !drag?.swiping ? undefined : drag?.p);
  if (view!.opening < 0.8) {
    // Reuse the opening matte. No controls appear over the character study.
    const { ctx, width, height, opening } = view!;
    const first = firstTrial(f)
      ? touch
        ? "Parry gold    /    Cut once    /    Feint"
        : "F on gold    /    Space once    /    Shift to feint"
      : f.rival
      ? touch
        ? "SLIDE TO MOVE     /     PARRY GOLD"
        : "WASD TO MOVE     /     F TO PARRY GOLD"
      : f.storm
        ? "LINK A GOLD ORB TO THE HEAD"
        : touch
          ? "PARRY GOLD     /     DASH OUT OF RED"
          : "F TO PARRY GOLD     /     Shift TO DASH";
    ctx.save();
    ctx.globalAlpha = Math.min(1, (0.8 - opening) * 8);
    ctx.font =
      "800 " + Math.floor(Math.min(height * 0.041, width * 0.047, 18)) + "px Barlow,sans-serif";
    ctx.fillStyle = "#ffe9b7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      controls.instructions(first).toUpperCase(),
      width * 0.5,
      height * 0.958,
      width * 0.92,
    );
    ctx.restore();
  }
  if (f.decided) {
    el("pause").hidden = true;
    el("hud").hidden = true;
    return;
  }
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
    practice ? practice.lesson.name : f.memory
      ? Math.floor(Math.ceil(f.memory.remaining) / 60) +
          ":" +
          pad(Math.ceil(f.memory.remaining) % 60)
      : j.duel
        ? ghost
          ? clock(ghost.time(elapsed))
          : elapsed.toFixed(1) + " s"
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
  const parryButton = el("parry");
  const action = primaryCue(f);
  const gold = action === "PARRY";
  if (gold && !parryButton.classList.contains("primed")) reverseCue("parry");
  parryButton.classList.toggle("primed", gold);
  parryButton.classList.toggle("cooling", f.parryCooldown > 0);
  parryButton.style.setProperty(
    "--cool",
    String(Math.min(1, f.parryCooldown / f.guardRecovery)),
  );
  const primed = action === "REVERSE";
  if (primed && !el("evade").classList.contains("primed")) reverseCue();
  el("evade").classList.toggle("primed", primed);
  el("evade").classList.toggle("danger", action === "DASH");
  const heading = direction();
  const rising = action === "RISE" && !heading.x && !heading.z;
  const feint = !heading.x && !heading.z && !action && f.feint.button(f);
  const preview = !action && !f.feint.landed && f.feint.preview(f);
  el("evade").classList.toggle("cooling", f.recovery > 0 && !primed && !rising);
  el("evade").style.setProperty("--cool", String(f.recovery / (f.mod(15) ? 0.3 : 0.6)));
  el("evade").classList.toggle("rise", rising || feint);
  el("evade").classList.toggle("feint", feint);
  find("#evade span").textContent = primed ? "Reverse" : rising ? "Rise" : feint ? "Feint" : "Dash";
  const resting = recovering(f);
  const committed = finishingCut(f);
  const opening = !!f.crossTarget && !committed && !(resting && f.rival?.punished && !j.assist);
  const attack = (!action && opening) || action === "FLANK" || action === "THRUST" || action === "RIPOSTE";
  const fire = action === "RELEASE" || !!f.dash?.sky?.ready;
  el("hud").classList.toggle("timed", !!action || !!f.dash?.sky);
  if (touch) {
    cut.classList.toggle("open", attack);
    cut.classList.toggle("fire", fire);
  }
  el("enemy").classList.toggle("exposed", opening && !f.fox?.reading && !f.prediction);
  el("enemy").classList.toggle("trap", !!f.rival?.crossed || !!f.fox?.reading || !!f.fox?.riposte || !!f.prediction);
  write(
    "bossState",
    feint ? "Feint  /  1 link" :
    preview ? "Guard broken  /  Riposte +" + riposteBonus :
    f.backcut.side(f) || f.dash?.backcut ? "Fox  /  Open shoulder" :
    f.messageTime > 0.46 && f.message.startsWith("Backcut") ? f.message :
    f.rival?.pursuit === 1 ? "Fox  /  Twin blades" :
    f.rival?.pursuit === 2 ? "Fox  /  Second blade" :
    f.rival?.crossed ? "Fox  /  Crossed guard" :
    f.feint.incoming ? "Return blade" :
    f.canThrust
      ? "Thrust  /  2 links"
      : f.thrusting
        ? "Thrust  /  Parry next"
        : f.prediction
          ? f.prediction + " predicted"
          : f.throne
            ? f.throne.title +
              (f.secondPhase ? " II" : "") +
              (f.throne.tell ? "  /  " + f.throne.tell : "")
            : f.fox?.reading
              ? "The Fox  /  Combo predicted"
              : f.fox?.riposte
                ? "The Fox  /  Counter"
                : f.canFlank
                  ? "Open flank"
                  : f.storm
                    ? f.storm.shielded
                      ? "Stormcoil  /  Shielded"
                      : f.storm.exposed > 0
                        ? "Stormcoil  /  Exposed"
                        : f.storm.rage
                          ? "Stormcoil  /  II"
                          : "Stormcoil"
                    : f.rival
                      ? committed
                        ? "The Fox"
                        : resting
                          ? "Recovering"
                          : f.rival.stun
                            ? "Guard broken"
                            : f.fox && f.secondPhase
                              ? "The Fox  /  II"
                              : "The Fox"
                      : opening
                        ? "Guard broken"
                        : f.shielded
                          ? "Shielded · Mirrors × " + f.units.filter((u) => u.kind === "mirror").length
                          : f.secondPhase
                            ? "Architect  /  II"
                            : "The Architect",
  );
  write(
    "score",
    practice ? practice.tempo :
      ghost ? (ghost.target ? "PB " + clock(ghost.target) : "") : j.score.toLocaleString(),
  );
  const boss = f.storm?.head ?? f.rival ?? f.boss;
  el("enemy").hidden = !!practice || !boss || boss.hp <= 0;
  if (boss) {
    el("bossHealth").setAttribute("aria-valuemax", String(boss.max));
    el("bossHealth").setAttribute("aria-valuenow", String(Math.max(0, boss.hp)));
    find("#enemy i").style.width = (100 * boss.hp) / boss.max + "%";
    if (ghost) {
      ghost.sample(elapsed, boss);
      const remaining = ghost.remaining(elapsed);
      if (remaining !== undefined) el("pace").style.setProperty("--left", remaining + "%");
    }
  }
  el("combo").hidden = !!practice || f.chain < 2;
  if (!practice && f.chain >= 2) {
    const combo = find("#combo strong");
    if (combo.textContent !== String(f.chain)) {
      combo.textContent = String(f.chain);
      if (!still)
        combo.animate(
          [{ transform: "scale(1.4)", color: "#ffba68" }, { transform: "scale(1)" }],
          {
            duration: 190,
          },
        );
    }
    el("combo").style.setProperty("--chain", (f.chainTime / 2.5) * 100 + "%");
  }
  const hint = el("hint");
  hint.classList.toggle("attack", attack);
  hint.classList.toggle("fire", fire);
  if (practice) {
    const index = practice.progress(f);
    Array.from(el("drillSteps").children).forEach((item, i) => {
      item.classList.toggle("done", i < index);
      if (i === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  }
  const cue = practice
    ? practice.hint(f, touch, !!(heading.x || heading.z))
    : combatHint(ready, action);
  write("hint", touch ? cue : controls.instructions(cue));
}

function combatHint(ready: boolean, action: ReturnType<typeof primaryCue>) {
  const j = f.run,
    threat = f.threat;
  if (
    !f.units.length &&
    !f.memory &&
    !f.canParry &&
    !f.echoes.some((e) => !e.fired && !e.harmless)
  )
    return "";
  if (action === "RISE" && (direction().x || direction().z))
    return touch ? "Lift your thumb, then tap Rise" : "Stop moving, then Shift to launch";
  if (action || f.dash?.sky) return duelHint(f, touch) ?? "";
  if (el("evade").classList.contains("feint"))
    return touch ? "Cut twice or Feint, then Parry" : "Space twice or Shift to feint, then F";
  if (f.fox?.shadow) {
    const shadow = f.echoes.find((e) => e.shadow && !e.fired);
    if (!shadow) return "";
    if (shadow.counter) return "Shadow reversed";
    return f.canReverse(shadow)
      ? touch
        ? "Tap Reverse now!"
        : "Shift  ·  Reverse now!"
      : "Fox shadow  ·  Dash when the trail flashes white";
  }
  const group = !f.dash && f.groupHint(touch);
  if (group && f.formation.members.length === 4 && firstTrial(f) && !f.dash) {
    if (!f.focus)
      return touch ? "Hold Cut for 4 or swipe a diagonal" : "Hold Space for 4 or steer to the chime";
    const chime = f.formation.chime(f);
    if (chime && f.formation.tuned)
      return (touch ? "Lift now" : "Release now") + "  ·  Chime +" + chimeBonus;
    // Steering can still correct the second automatic lock. A drawn
    // route has committed both targets by then.
    if (chime && (strike || f.marks.length === 1)) {
      if (drag) return "Swipe to the gold chime";
      const aim = touch
        ? "Slide Cut " + (chime.z < 0 ? "up" : "down") + (chime.x < 0 ? " left" : " right")
        : "Aim " + (chime.z < 0 ? "W" : "S") + "+" + (chime.x < 0 ? "A" : "D");
      return aim + " for chime  ·  Hold for 4";
    }
    if (drag && f.marks.length > 1 && f.marks.length < 4)
      return f.marks.length + " linked  ·  Swipe through all 4 for +" + sweepBonus;
    if (f.marks.length < 4)
      return f.marks.length < 2
        ? "Link two blue knots"
        : f.marks.length + " linked  ·  Hold for 4  +" + sweepBonus;
    return "All linked  ·  " + (touch ? "Lift!" : "Release Space!") + "  +" + sweepBonus;
  }
  if (group) return group;
  if (f.lanterns && !f.focus && !f.canParry && !f.messageTime)
    return "Cut the gold eyes to stop reinforcements";
  if (f.throne && !f.thrusting && !f.drawTime && !f.crossTarget && !f.canFlank) {
    if (f.throne.move === "quake") {
      const bell = f.echoes.find((e) => e.bell && !e.fired);
      if (bell?.counter)
        return f.throne.peal
          ? "Reversed  ·  Watch the next bell"
          : "Reversed  ·  Prepare to strike";
      if (bell && f.canReverse(bell))
        return touch ? "Tap Reverse now!" : "Shift  ·  Reverse now!";
      return "Bell toll  ·  Dash when the trail flashes white";
    }
    if (f.throne.move === "feint") return "Feint  ·  Wait for gold";
    if (f.throne.move === "leap") return "Dodge the dive, then parry";
    if (f.throne.next) return "Parry each gold flash";
  }
  const decision = duelHint(f, touch);
  if (decision !== undefined) return decision;
  if (f.fox?.leap || f.storm?.bite || f.judgement?.red) return "";
  if (f.storm) {
    if (!f.storm.head.hp) return "";
    if (f.storm.shielded) {
      if (f.storm.charge && ready && !f.dash)
        return touch ? "Burst now to break the shield!" : "E  /  Break the shield now!";
      if (!ready || f.dash)
        return touch ? "Parry on gold to break the shield" : "F on gold to break the shield";
      return "Parry on gold or Burst as the beam charges";
    }
    if (f.focus && f.marks.length) {
      if (f.marks.includes(f.storm.head.id)) {
        return f.storm.valid(f.marks.at(-2))
          ? f.marks.length > 2
            ? "Overload · Release!"
            : "Release to strike"
          : "Guarded · Switch sides";
      }
      return "Finish on the head";
    }
    if (f.messageTime) return f.message;
    if (f.storm.charge > 0)
      return touch ? "Parry on gold or dash" : "F on gold or Shift to dash";
    return f.storm.preview;
  }
  if (f.rifts.some((r) => !r.fired && f.onLine(r.a, r.b, 0.74)))
    return f.dash ? "" : f.recovery ? "Move off the X!" : touch ? "Dash off the X!" : "Shift  ·  Dash off the X!";
  if (f.dash || f.buffered) return "";
  if (f.boss?.stun && !f.shielded)
    return f.run.duel
      ? touch
        ? "Guard broken  ·  Tap to combo"
        : "Guard broken  ·  Tap Space to combo"
      : "Cast broken  ·  Strike now!";
  if (f.guarding && !f.shielded && !f.focus) return "Parry up close or end a chain on the boss";
  if (f.boss && !f.shielded && f.boss.wind && f.units.length < 3)
    return "Parry the volley on gold";
  if (f.boss && !f.shielded && (f.boss.wind || (j.duel && f.time < 4.5 && !f.focus)))
    return "Mark two, then the Architect last.";
  if (threat) {
    if (f.canReverse(threat)) return touch ? "Tap Reverse now!" : "Press Shift now!";
    if (!f.inPath(threat, f.hero)) return "Step back onto your trail!";
    return "Stay on the trail · Wait for Reverse";
  }
  if (f.focus && f.units.length) {
    if (f.risking) return "Red route · Reverse after cutting";
    const count = f.marks.length,
      available = Math.min(f.units.length, f.capacity);
    if (strike && count < available)
      return count + " / " + available + " marked  ·  Keep holding to chain";
    if (!count) return "Sweep across enemies";
    if (strike && count === f.units.length)
      return touch ? "All marked  ·  Lift to cut!" : "All marked  ·  Release Space!";
    if (touch && innerWidth < 440) return count + " marked · Lift to cut";
    const marked =
      count < available
        ? count + " / " + available + " marked"
        : count === f.units.length
          ? "All marked"
          : "Chain full";
    return marked + "   ·   Release to cut";
  }
  if (f.formation.chimed && f.wave === 2 && f.units.length === 2) {
    const reward = f.messageTime && f.message.startsWith("Diagonal chime") ? f.message + "  ·  " : "";
    return reward + "Hold " + (touch ? "Cut" : "Space") + " for the last pair";
  }
  if (f.messageTime) return f.message;
  if (
    !j.endless &&
    !j.duel &&
    ((!j.stage && !f.linked && f.units.length > 1) || (j.memory && !j.kills))
  ) {
    return touch
      ? "Swipe across enemies or hold Cut to chain."
      : "Hold Space to chain. Release to cut.";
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
    return touch
      ? "Tap Burst to blast nearby enemies."
      : "Burst charged. Tap Burst or press E.";
  return f.wave === 2 ? "Each extra target charges Burst." : "";
}
function direction() {
  if (strike && strike !== "space" && strike.aim) return strike.aim;
  return movement.direction;
}
function pt(e: PointerEvent) {
  return { x: e.clientX, z: e.clientY };
}

// Capture continues outside the disk, including over the attack buttons.
// Losing just this pointer must never cancel a second thumb's charge.
function steer(e: PointerEvent) {
  const rect = stick.getBoundingClientRect();
  const x = e.clientX - rect.left - rect.width / 2;
  const z = e.clientY - rect.top - rect.height / 2;
  const aim = movement.steer(
    e.pointerId,
    x,
    z,
    rect.width / 2,
    e.type === "pointerdown" ? performance.now() : undefined,
  );
  if (!aim) return;
  const distance = Math.min(rect.width * 0.3, Math.hypot(x, z));
  stick.style.setProperty("--dx", aim.x * distance + "px");
  stick.style.setProperty("--dz", aim.z * distance + "px");
  return true;
}
stick.onpointerdown = (e) => {
  if (e.button || mode !== "playing" || !steer(e)) return;
  e.preventDefault();
  stick.setPointerCapture(e.pointerId);
  stick.classList.add("held");
  if (movement.takeDash() && !strike && !drag && !f.focus && !f.buffered && !f.dash) dash();
};
stick.onpointermove = (e) => {
  if (stick.classList.contains("held") && stick.hasPointerCapture(e.pointerId)) steer(e);
};
stick.onpointerup =
  stick.onpointercancel =
  stick.onlostpointercapture =
    (e) => {
      if (movement.release(e.pointerId, e.type === "pointerup" ? performance.now() : undefined))
        stick.classList.remove("held");
    };
// Cut and Space share the same one-hit buffer, charge timing and chain.
// A thumb on Cut steers relative to its starting point, so it never has
// to cross the fight to aim. Direct taps and drawn routes stay on canvas.
function beginStrike(source: NonNullable<typeof strike>) {
  if (mode !== "playing" || drag || strike) return;
  if (f.airInput) {
    if (f.airInput.press()) strike = source;
    return;
  }
  if (f.dash || f.buffered) {
    if (!f.holdNext()) {
      f.quick();
      return;
    }
  } else {
    f.begin();
    const exposed = f.crossTarget ?? (f.canFlank ? f.rival : undefined);
    if (exposed) f.mark(exposed.id);
    else f.auto(direction());
  }
  strike = source;
  autoTime = 0.225;
}
cut.onpointerdown = (e) => {
  if (e.button || mode !== "playing") return;
  e.preventDefault();
  cut.setPointerCapture(e.pointerId);
  beginStrike({ id: e.pointerId, origin: pt(e) });
};
function steerCut(e: PointerEvent) {
  if (!strike || strike === "space" || strike.id !== e.pointerId) return;
  const x = e.clientX - strike.origin.x,
    z = e.clientY - strike.origin.z;
  const length = Math.hypot(x, z);
  strike.aim = length < 9 ? undefined : { x: x / length, z: z / length };
}
cut.onpointermove = steerCut;
cut.onpointerup = (e) => {
  if (!strike || strike === "space" || strike.id !== e.pointerId) return;
  steerCut(e);
  f.steerChime(direction());
  const aim = strike.aim,
    target = f.drawTime ? f.crossTarget : undefined;
  strike = undefined;
  f.release(aim && target ? { x: target.x + aim.x, z: target.z + aim.z } : undefined);
};
cut.onlostpointercapture = (e) => {
  if (strike && strike !== "space" && strike.id === e.pointerId) cancelStrike();
};
cut.onclick = (e) => {
  if (!e.detail && mode === "playing" && !drag && !strike) f.quick();
};
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (mode !== "playing") return;
  e.preventDefault();
  if (skipEntrance()) return;
  if (e.button === 2) {
    burst();
    return;
  }
  if (e.button || drag || strike) return;
  const p = pt(e);
  const target = view!.target(f, p);
  if (f.dash?.sky) {
    if (!target) {
      f.dash.sky.flee();
      return;
    }
    if (!f.dash.sky.press()) return;
  } else if (f.dash || f.buffered) {
    if (!target) return;
    if (!f.holdNext(target.id)) {
      f.quick(target.id);
      return;
    }
  } else {
    f.begin();
    if (target) f.mark(target.id);
  }
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, p, swiping: false };
};
// A stationary tap always hits one opponent, even if hit areas overlap.
function continueDrag(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return;
  const next = pt(e);
  if (!drag.swiping && Math.hypot(next.x - drag.p.x, next.z - drag.p.z) < 6) return;
  drag.swiping = true;
  if (!f.holdingNext && f.drawTime < 0.14) {
    view!.sweep(f, drag.p, next);
    const chime = f.marks.length === 1 && f.formation.chime(f);
    if (chime) {
      const spot = chimeAnchor(view!, chime);
      if (Math.hypot(spot.x - next.x, spot.z - next.z) <= spot.size * 24)
        f.mark(chime.target.id);
    }
  }
  drag.p = next;
}
canvas.onpointermove = continueDrag;
canvas.onpointerup = (e) => {
  if (drag?.id !== e.pointerId) return;
  continueDrag(e);
  f.release(f.drawTime && !drag.swiping ? undefined : view!.ground(pt(e)));
  drag = undefined;
};
canvas.onlostpointercapture = (e) => {
  if (e.pointerId === drag?.id) cancelStrike();
};
window.addEventListener(
  "pointerdown",
  () => {
    if (mode === "playing" || mode === "clear") pointers.attack(performance.now());
  },
  true,
);
window.addEventListener("keydown", (e) => {
  if (mode === "photo") return;
  if (e.target instanceof HTMLSelectElement && e.code !== "Escape" && e.code !== "KeyP") return;
  if ((mode === "playing" || mode === "pause") && e.code === "KeyV" && !e.repeat) {
    skipEntrance();
    inspect();
    return;
  }
  if (e.code === "KeyM" && !e.repeat) {
    toggle();
    return;
  }
  if (e.code === "Escape" || e.code === "KeyP") {
    if (!e.repeat) {
      if (mode === "trained") practiceMenu();
      else if (mode === "help" && el("panel").dataset.brief === "practice") howToPlay();
      else if (mode === "help" || mode === "armory") home();
      else pause();
    }
    return;
  }
  if (practice && e.code === "Backspace" && (mode === "playing" || mode === "trained")) {
    e.preventDefault();
    if (!e.repeat) repeatDrill();
    return;
  }
  if (mode === "armory" && ["ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
    if (!e.repeat)
      preview((suit + (e.code === "ArrowRight" ? 1 : -1) + armor.length) % armor.length, true);
    return;
  }
  if (mode !== "playing") {
    if (e.target instanceof Element && e.target.closest("details")) return;
    const choosing = mode === "help" && el("panel").dataset.brief === "duels";
    if (
      mode === "upgrade" ||
      mode === "won" ||
      mode === "lost" ||
      mode === "trained" ||
      (mode === "help" && el("panel").dataset.brief === "practice") ||
      mode === "pause" ||
      choosing
    ) {
      const step = menuKey(e.code, e.repeat);
      if (step !== undefined && (!choosing || step || e.repeat)) {
        e.preventDefault();
        if (step) {
          const buttons = [
            ...(choosing ? [el("ghostStart")] : []),
            ...el("options").querySelectorAll<HTMLButtonElement>("button:enabled"),
          ];
          const active = buttons.findIndex((b) => b === document.activeElement);
          buttons[(Math.max(0, active) + step + buttons.length) % buttons.length].focus();
        }
        return;
      }
    }
    if (mode === "title" && e.code === "Enter" && document.activeElement === document.body)
      el("start").click();
    return;
  }
  if (["Space", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  // Start moving on the very same press that dismisses the entrance.
  // Held movement otherwise gets no new keydown until the key is lifted.
  if (movement.down(e.code)) {
    skipEntrance();
    return;
  }
  const action = controls.action(e.code);
  if (!action && e.code !== "Enter") return;
  skipEntrance();
  if (action === "burst") burst();
  if (action === "parry") parry();
  if (action === "evade") dash(true);
  if (action === "cut") beginStrike("space");
});
window.addEventListener("keyup", (e) => {
  movement.up(e.code);
  if (controls.action(e.code) === "cut" && strike === "space") {
    f.steerChime(direction());
    strike = undefined;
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
const drops = Array.from({ length: 220 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random(),
}));
function resize() {
  // Screen rotation changes both the thumb origin and canvas projection.
  if (stick.classList.contains("held") || drag || (strike && strike !== "space")) cancel();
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
  // Maple leaves turn edge-on in the wind above the first roof.
  for (let i = 0; i < 48; i++) {
    const p = drops[i];
    const angle = t * (0.84 + p.r) + i * 4;
    const x = ((p.x + 1 + t * (0.019 + p.r * 0.025) + 0.053 * Math.sin(angle)) % 1) * w;
    const y = ((p.y + t * (0.047 + 0.049 * p.r)) % 1) * h;
    const r = 2 + p.r * 4;
    ink.save();
    ink.translate(x, y);
    ink.rotate(angle + 0.64 * Math.cos(angle));
    ink.scale(r, r * (0.28 + 0.72 * Math.cos(angle * 1.57)));
    ink.fillStyle = i % 3 ? "#de2107bb" : "#fc6337c5";
    ink.beginPath();
    ink.moveTo(-1, 0);
    ink.quadraticCurveTo(-0.15, 0.82, 1, -0.21);
    ink.quadraticCurveTo(0.1, 0.03, -0.32, -0.53);
    ink.closePath();
    ink.fill();
    ink.restore();
  }
}
function frame(now: number) {
  requestAnimationFrame(frame);
  if (document.hidden || mode === "pause" || mode === "trained") return;
  let dt = Math.min(0.085, Math.max(0, (now - last) / 1000));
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
  if (view!.opening < 1) {
    const previous = view!.opening;
    view!.opening = Math.min(1, previous + dt / (f.run.duel && !f.fox ? 2.13 : 1.58));
    if (previous < 0.455 && view!.opening >= 0.455)
      sound({ kind: "guard", size: 1, angle: 0, x: 0, z: 0 });
    render(dt);
    if (view!.opening === 1) el("pause").hidden = el("hud").hidden = false;
    return;
  }
  view!.budget(dt);
  const real = dt;
  if (practice) dt *= practice.rate(f);
  if (!still) dt = view!.finalCut.step(f, dt);
  if (!f.decided) elapsed += dt;
  const dir = f.focus || f.holdingNext || strike ? direction() : movement.walk;
  if (strike && !f.airInput && !f.holdingNext && !f.drawTime) {
    // Give an explicitly steered pair time to confirm the release.
    // The neutral four-knot sweep keeps its normal lock cadence.
    if (f.steerChime(dir)) autoTime = 0.48;
    else if ((autoTime -= dt) <= 0) {
      f.auto(dir);
      autoTime += 0.225;
    }
  }
  if (drag?.swiping && !f.holdingNext && f.drawTime < 0.14) view!.sweep(f, drag.p, drag.p);
  view!.clock.advance(f, dt, dir);
  if (!f.focus && !f.holdingNext && !f.airInput?.held) {
    drag = undefined;
    strike = undefined;
  }
  music(
    !!f.focus,
    !!(f.boss || f.rival || f.storm),
    f.memory ? -1 : f.run.stage,
    f.secondPhase || !!f.storm?.rage,
  );
  const result = practice?.update(f, real);
  render(dt);
  if (practice) {
    if (result) debrief(practice, result);
    return;
  }
  if (f.result === "clear") celebrate();
  if (f.result === "lost") finish();
}
window.addEventListener("resize", resize);
resize();
updateButtons();
requestAnimationFrame(frame);
