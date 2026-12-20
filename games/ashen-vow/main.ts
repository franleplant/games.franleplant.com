import bytes from "./engine.wasm";
import rigBytes from "./rig.wasm";
import { checkpoint } from "../../src/checkpoint.ts";
import {
  battle,
  canCast,
  canFox,
  foxWindow,
  canTarget,
  fps,
  fx,
  outcome,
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
  reactions,
  chainStopped,
  type Cue,
} from "./prompts.ts";
import { talents } from "./talents.ts";
import { scene } from "./scene.ts";
import * as sound from "./audio.ts";
import { herald, portrait, type Entrance } from "./herald.ts";
import {
  attempt,
  award,
  seconds,
  targets,
  trials,
  medals,
  type Trial,
} from "./trials.ts";
import { measure } from "../../arcade/metrics.ts";

const countPlay = measure("ashen-vow");

const bloomCounter =
  "Your first block or reflection triggers a shockwave, +18 Signature charge and a 35% cooldown refund on Dash, Tide and Bolt.";
const spells = [
  [
    "Dash",
    "Blink-slash through foes. Kill or dodge to refund 60% of Dash’s cooldown once per cast. Dodge in the last 0.5s to heal 8%.",
    "0 0",
  ],
  [
    "Tide",
    "A Hokusai wave soaks foes and breaks shield walls. Hit 2+ foes or interrupt an attack to refund 50% of Bolt’s cooldown.",
    "100% 0",
  ],
  [
    "Bolt",
    "Chain lightning hits the strongest foe and all soaked foes. Soaked hits trigger Overload for splash damage and a 40% cooldown refund on Dash and Tide.",
    "0 100%",
  ],
  ["Bloom", "Heal and reflect shots. " + bloomCounter, "100% 100%"],
  [
    signatureNames[0],
    "Slash twice as fast across the road. Each swing heals up to 1% of max HP.",
    "0 0",
  ],
  [
    signatureNames[1],
    "Freeze enemies and interrupt a winding-up boss. Shatter soaked foes, then use Tide to shatter again.",
    "50% 0",
  ],
  [
    signatureNames[2],
    "Rain stars every 0.5s. Soak two targets each second for Bolt.",
    "100% 0",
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
const areas = [
  "Maple Pass",
  "Lantern Ford",
  "Snow Keep",
  "Maple Pass",
  "Lantern Ford",
  "Snow Keep",
  "Rime Peak",
  "Mirror Lake",
  "Sunfall",
];
// HUD elements persist across runs. Menu content can be replaced in place.
const hudNodes = new Map(
  Array.from(
    document.querySelectorAll<HTMLElement>("#hud, #hud [id]"),
    (node) => [node.id, node] as const,
  ),
);
const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  (hudNodes.get(id) ?? document.getElementById(id)) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
function write(id: string, value: string) {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}
function hide(id: string, hidden: boolean) {
  const node = el(id);
  if (node.hidden !== hidden) node.hidden = hidden;
}
// Compare numeric values before CSS serializes (and rounds) the transform.
const fills = new Map<HTMLElement, number>();
function fill(target: string | HTMLElement, ratio: number) {
  const node = typeof target === "string" ? el(target) : target;
  if (fills.get(node) === ratio) return;
  fills.set(node, ratio);
  node.style.transform = "scaleX(" + ratio + ")";
}
function liquid(id: "life" | "energy", ratio: number) {
  const node = el(id);
  if (fills.get(node) === ratio) return;
  fills.set(node, ratio);
  node.style.setProperty(
    id === "life" ? "--hp-pct" : "--sig-pct",
    ratio * 100 + "%",
  );
}
const seals = document.querySelectorAll<HTMLElement>(".seals i");
const cueKey = el("duel").querySelector("kbd")!;
// Start with the primary pointer, then follow actual input on hybrid devices.
const coarsePointer = matchMedia("(pointer: coarse)");
let touch = coarsePointer.matches;
function setTouch(value: boolean) {
  touch = value;
  document.documentElement.classList.toggle("touch", touch);
}
setTouch(touch);
window.addEventListener(
  "pointerdown",
  (e) => setTouch(e.pointerType === "touch" || e.pointerType === "pen"),
  true,
);
const sim = battle(bytes),
  tree = talents();
let seed = 0;
let s = sim.read();
const base = s.duration;
function spellTip(i: number, ticks: number, timing: string) {
  return `${spells[i][0]} · ${Number((ticks / fps).toFixed(1))}s ${timing} — ${spells[i][1]}`;
}

// Keep the talent's purchase effect intact and show its base spell alongside it.
const skillEffect = el("skillEffect");
const baseSpell = document.createElement("p");
baseSpell.className = "baseSpell";
skillEffect.after(baseSpell);
for (let i = 0; i < base.length; i++) {
  const root = document.querySelector<HTMLButtonElement>(
    `#tree [data-node="${i}"]`,
  )!;
  root.title = spellTip(i, base[i], "base cooldown");
}
new MutationObserver(() => {
  const selected = document.querySelector<HTMLButtonElement>(
    '#tree [aria-pressed="true"]',
  );
  baseSpell.textContent = selected?.title ?? "";
}).observe(skillEffect, { childList: true });
let view: Awaited<ReturnType<typeof scene>>;
const auto = el<HTMLInputElement>("auto"),
  panel = el<HTMLDialogElement>("panel"),
  panelScroll = el("panelScroll");

// Menus refill in place on every page change and on rotation. Only add a
// scrolling tab stop and the bottom cue while there is content to reach.
function updatePanelScroll() {
  const range = panelScroll.scrollHeight - panelScroll.clientHeight;
  const more = range - panelScroll.scrollTop > 1;
  panelScroll.classList.toggle("more", more);
  panelScroll.tabIndex = range > 1 ? 0 : -1;
}
const panelSize = new ResizeObserver(updatePanelScroll);
panelSize.observe(panelScroll);
panelSize.observe(el("details"));
panelScroll.addEventListener("scroll", updatePanelScroll);
el("panelButtons").addEventListener("keydown", (event) => {
  if (
    panelScroll.tabIndex === 0 &&
    ["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(
      event.key,
    )
  ) {
    panelScroll.focus({ preventScroll: true });
  }
});
type Screen =
  | "loading"
  | "title"
  | "playing"
  | "pause"
  | "learn"
  | "guide"
  | "upgrade"
  | "dead"
  | "result"
  | "quit";
let screen: Screen = "loading",
  last = 0,
  fraction = 0,
  until = 0,
  best = 0,
  muted = false;
const queue: number[] = [];
let trial: Trial | undefined;
const hall = trials((next) => start(false, next));
const saved = checkpoint<Run>("ashen-vow-road", () =>
  screen === "loading" || trial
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
function icon(i: number, key = false) {
  const signature = i >= 4 ? " signature" : "";
  const badge = key ? `<kbd>${i + 1}</kbd>` : "";
  return `<span class="icon${signature}" style="--pos:${spells[i][2]}"><b></b>${badge}</span>`;
}
// The picker replaces its briefing on both keyboard and pointer selection.
// Decorate only that replacement, never the live combat HUD.
const briefing = el("trialDetails");
const skillWords = new RegExp(
  "\\b(" + spells.map(([name]) => name).join("|") + ")\\b",
  "g",
);
new MutationObserver(() => {
  const tip = briefing.querySelector(".trialTip");
  if (!tip) return;
  const parts = tip.textContent.split(skillWords);
  tip.replaceChildren(
    ...parts.map((word, index) => {
      if (index % 2 === 0) return word;
      const skill = document.createElement("strong");
      skill.innerHTML = icon(spells.findIndex(([name]) => name === word));
      skill.append(word);
      return skill;
    }),
  );
  const goal = briefing.querySelector(".trialGoal")?.lastChild;
  if (goal instanceof Text)
    goal.data = goal.data.replace(
      /No hits in (\d+s) or less/,
      "$1 or less · No hits",
    );
}).observe(briefing, { childList: true });
let lastDenied = -20;
let deniedButton: HTMLButtonElement | undefined;
function clearDenial() {
  deniedButton?.classList.remove("refused");
  deniedButton = undefined;
}
function refused(i: number, reason: string) {
  if (s.tick - lastDenied < 6) return;
  lastDenied = s.tick;
  clearDenial();
  const button = buttons[i].b;
  deniedButton = button;
  button.dataset.reason = reason;
  button.classList.add("refused");
  sound.denied();
}
// Buffer the last few ticks of a cooldown. Never carry a cast across an
// empty stretch of road, even if another spell cleared its target this frame.
function cast(i: number) {
  if (screen !== "playing") return;
  if (trial && (trial.victory || s.travel < gate)) return;
  buttons[i].flash();
  if (i < 4 && s.foxSlot === i && canFox(s)) {
    if (!queue.includes(7)) queue.unshift(7);
    return;
  }
  if (queue.includes(i)) return;
  if (i >= 4) {
    if (canCast(s, i) && !queue.some((slot) => slot >= 4 && slot < 7))
      queue.push(i);
    else refused(i, s.fury || s.frost || s.storm ? "Active" : s.charge + "%");
    return;
  }
  if (s.cooldown[i] > 5) return refused(i, "Wait");
  const needsTarget = i === 1 || i === 2;
  // Parrying on a shield's last point can make a queued Bolt legal.
  const afterTide = i === 2 && queue.includes(1);
  if (needsTarget && !afterTide && !s.enemies.some((e) => canTarget(e, i)))
    return refused(i, "No target");
  queue.push(i);
}
function nextCast() {
  for (let j = 0; j < queue.length; ) {
    const id = queue[j];
    if (id === 7) {
      queue.splice(j, 1);
      if (canFox(s)) return id;
      continue;
    }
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
const accents = [
  "#ff8a40",
  "#61e2ff",
  "#d38bff",
  "#9bff95",
  "#ff5944",
  "#85e8ff",
  "#ffcc6a",
];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const buttons = spells.map(([name], i) => {
  const b = document.createElement("button");
  b.className = "spell";
  b.setAttribute("aria-label", name);
  b.setAttribute("aria-keyshortcuts", String(i + 1));
  if (i >= 4) b.title = spellTip(i, signatureTicks[i - 4], "duration");
  let lastDuration = 0,
    tip = "";
  function coreTip(duration: number) {
    if (duration !== lastDuration) {
      lastDuration = duration;
      tip = spellTip(i, duration, "cooldown");
    }
    return tip;
  }
  b.innerHTML = `<em></em>${icon(i, true)}<span class="spellLabel">${name}</span>`;
  b.style.setProperty("--accent", accents[i]);
  b.onpointerdown = (e) => {
    if (e.button === 0) cast(i);
  };
  b.onclick = (e) => {
    if (!e.detail || !window.PointerEvent) cast(i);
  };
  el(i < 4 ? "core" : "signatures").append(b);
  const face = b.querySelector<HTMLElement>(".icon")!;
  // Restart on each input, including buffered or declined casts. No layout read
  // or simulation tick is needed to acknowledge a press.
  let flare: Animation | undefined;
  function flash() {
    flare?.cancel();
    flare = face.animate(
      {
        outlineColor: ["#fffbea", "transparent"],
        transform: reducedMotion.matches
          ? "none"
          : ["scale(0.92)", "scale(1.04)", "scale(1)"],
      },
      { duration: 180, easing: "ease-out" },
    );
  }
  function sweep(property: "--sweep" | "--remain", ratio: number) {
    const angle = ratio * 360 + "deg";
    if (face.style.getPropertyValue(property) !== angle)
      face.style.setProperty(property, angle);
  }
  return {
    b,
    flash,
    coreTip,
    sweep,
    caption: b.querySelector(".spellLabel")!,
    timer: face.querySelector("b")!,
    hint: b.querySelector("em")!,
  };
});
function notice(msg: string, length = 1.65) {
  write("cue", msg);
  until = s.tick + fps * length;
}
const meters = () => Math.floor(s.distance / 20);
const region = () => (s.stage - 1) % areas.length;
let banner: Entrance | undefined;
const titles = [
  "Warden of the mountain",
  "Voice of the flood",
  "Heir to the embers",
  "Queen of the briars",
  "Blade of twilight",
  "Bearer of the last bell",
  "Terror of the peaks",
  "Dancer of mirrors",
  "Devourer of light",
];
function announce(boss?: Enemy) {
  const next = herald(
    s,
    banner,
    !boss?.tell && !boss?.open,
    !boss && s.travel === gate,
  );
  if (next === banner) return;
  banner = next;
  const card = el("herald");
  card.hidden = !next;
  el("journey").classList.toggle("quiet", !!next);
  if (!next) return;
  card.classList.toggle("victory", next.victory);
  card.classList.toggle("longName", bossNames[next.keeper].length >= 11);
  card.style.setProperty("--keeper", portrait(next.keeper));
  card.style.setProperty(
    "--tone",
    [
      "#eb3e1d",
      "#29c9c4",
      "#bd64e4",
      "#dd307c",
      "#7b65ee",
      "#e68939",
      "#46c1ff",
      "#e34147",
      "#ed5417",
    ][next.keeper],
  );
  write(
    "ordinal",
    (trial ? "Trial " : "Gate ") +
      next.stage +
      (next.victory ? " cleared" : ""),
  );
  write("keeper", bossNames[next.keeper]);
  write(
    "writ",
    next.victory
      ? trial
        ? medals[trial.medal] + " · " + seconds(trial.time)
        : "+30 Mastery XP  ·  +25% HP"
      : titles[next.keeper],
  );
  if (!next.victory) sound.challenge(next.keeper);
}
let opening = 0,
  cancelUntil = 0,
  cancelAt = 0;
function encounterCue(boss: Enemy | undefined, cue: Cue, broken: boolean) {
  const duel = el("duel");
  const defeated = !boss && s.travel === gate;
  hide("duel", !boss && !defeated);
  if (duel.hidden) return;
  const open = !!boss?.open,
    tell = !!boss?.tell;
  duel.classList.toggle("opening", open || defeated);
  duel.classList.toggle("warning", tell);
  duel.classList.toggle("chain", !!boss?.chain);
  duel.classList.toggle("waiting", !!cue.wait);
  duel.classList.toggle("go", cue.slot === 0 && tell);
  const key =
    boss && cue.slot !== undefined && !touch ? String(cue.slot + 1) : "";
  if (cueKey.textContent !== key) cueKey.textContent = key;
  if (!boss) {
    write("phase", "Defeated");
    write("tip", "");
    fill("clock", 0);
    return;
  }
  let phase = "Guarded";
  if (tell) phase = moves[boss.move] + (boss.chain ? " ×2" : "");
  else if (s.tick >= cancelAt && s.tick < cancelUntil) phase = "Chain broken";
  else if (broken) phase = "Seal broken";
  else if (open) phase = "Exposed";
  else if (boss.retreat) phase = "Retreat";
  write("phase", phase);
  const tip = cue.message === "Riposte" ? "Auto riposte" : cue.message;
  write("tip", touch && cue.slot !== undefined ? "Tap " + tip : tip);
  if (boss.open > opening || !open) opening = boss.open;
  const time = tell ? boss.tell / boss.windup : open ? boss.open / opening : 0;
  fill("clock", time);
}
// Kill chains are presentation only. Simulation time holds them during menus.
const streak = el("streak").querySelector("strong")!;
const streakLabel = streak.querySelector("span")!;
let chainKills = 0,
  lastKill = 0,
  streakUntil = 0;
function updateStreak(previous: typeof s) {
  const kills = s.kills - previous.kills;
  if (kills > 0) {
    chainKills = (s.tick - lastKill <= fps * 3.5 ? chainKills : 0) + kills;
    lastKill = s.tick;
  }
  let call = "";
  if (kills > 0 && chainKills >= 4)
    call =
      (chainKills >= 10 ? "Unstoppable" : "Massacre") + " ×" + chainKills + "!";
  else if (s.effects.some((e) => e.kind === fx.fox) && s.foxCombo === 0)
    call = "Nine Tails!";
  if (call) {
    streakLabel.textContent = call;
    streak.hidden = false;
    streakUntil = s.tick + fps * 1.6;
    if (!reducedMotion.matches)
      streak.animate(
        { transform: ["scale(1.04)", "scale(0.98)", "scale(1)"] },
        { duration: 310, easing: "ease-out" },
      );
  } else if (!streak.hidden && s.tick >= streakUntil) streak.hidden = true;
}

// Share one narrow slot. A single Bolt can both overload and break a seal.
const reaction = el("streak").querySelector<HTMLElement>(".reaction")!;
const reactionLabel = reaction.querySelector("span")!;
type Reaction = keyof typeof reactions;
const pendingReactions = new Set<Reaction>();
let reactionAt = -Infinity,
  sealAt = -1;
function updateReactions(delays: number[]) {
  if (s.outcomes & outcome.resonance) pendingReactions.add("resonance");
  if (s.outcomes & outcome.dashReset) pendingReactions.add("blink");
  if (s.outcomes & outcome.overload) pendingReactions.add("overload");
  if (s.outcomes & outcome.blossom) pendingReactions.add("blossom");
  // The final seal emits a lethal keeper hit instead of a retreat.
  const seal = s.effects.findIndex(
    (e) => e.kind === fx.break || e.target === -6,
  );
  if (seal >= 0) sealAt = s.tick + Math.round(delays[seal] * fps);
  if (s.tick === sealAt) pendingReactions.add("seal");

  const age = s.tick - reactionAt;
  if (pendingReactions.size && age >= fps * 0.55) {
    const next = pendingReactions.has("resonance")
      ? "resonance"
      : pendingReactions.values().next().value!;
    pendingReactions.delete(next);
    reactionAt = s.tick;
    reaction.dataset.kind = next;
    reactionLabel.textContent = reactions[next];
    if (!reducedMotion.matches)
      reaction.animate(
        {
          transform: ["scale(1.14)", "scale(1)"],
          filter: ["brightness(2)", "brightness(1)"],
        },
        { duration: 200, easing: "ease-out" },
      );
  } else if (age >= fps * 1.35 && reactionLabel.textContent)
    reactionLabel.textContent = "";
}

function roman(n: number) {
  if (n > 99) return String(n);
  const tens = ["", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"];
  const ones = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
  return tens[Math.floor(n / 10)] + ones[n % 10];
}
const torment = el("journey").querySelector<HTMLElement>(".torment")!;
let lastTier = 0;
function updateTier() {
  const tier = trial ? 0 : Math.floor((s.stage - 1) / 3);
  if (tier === lastTier) return;
  lastTier = tier;
  torment.hidden = !tier;
  torment.textContent = tier
    ? `Act ${roman(tier + 1)} · Torment ${roman(tier)}`
    : "";
}
let portraitId = -1;
function hud() {
  write("level", String(s.level));
  write("hp", s.hp + " / " + s.maxHp);
  el("hp").classList.toggle("compact", s.maxHp >= 1000);
  write(
    "meters",
    trial
      ? trial.hits + (trial.hits === 1 ? " hit" : " hits")
      : meters() + " m",
  );
  if (trial) {
    write("kills", seconds(trial.time) + " / " + targets[trial.id] + "s");
    const grade = medals[award(trial.id, trial.time, trial.hits)];
    const medal = el("trialRank");
    if (medal.dataset.grade !== grade) {
      medal.dataset.grade = grade;
      medal.setAttribute("aria-label", grade + " pace");
    }
  } else write("kills", String(s.kills));
  const live = encounter(s.enemies);
  const { boss, broken, pending } = view.bossState(
    live?.kind === 6 ? live : undefined,
    s.tick,
  );
  const lead = boss ?? live;
  announce(lead);
  const r = region();
  el("hud").classList.toggle("low", s.hp < s.maxHp * 0.27);
  const atGate = s.travel === gate;
  if (trial) {
    const skills = el("skills");
    const inert = !atGate || !!trial.victory;
    if (skills.inert !== inert) skills.inert = inert;
  }
  el("journey").classList.toggle("boss", atGate);
  if (atGate && portraitId !== s.bossId) {
    portraitId = s.bossId;
    el("enemyFace").style.backgroundPosition = portrait(portraitId);
  }
  write("area", atGate ? bossNames[s.bossId] : s.stage + " · " + areas[r]);
  updateTier();
  hide("rules", !s.rule);
  if (s.rule)
    write(
      "rules",
      [s.rule, s.secondRule]
        .filter(Boolean)
        .map((n) => ruleNames[n])
        .join(" · "),
    );
  liquid("life", s.hp / s.maxHp);
  fill(
    "xp",
    trial
      ? Math.max(0, 1 - trial.time / (targets[trial.id] * fps))
      : s.xp / s.goal,
  );
  if (atGate) {
    const remaining = boss ? (seals.length * boss.hp) / boss.maxHp : 0;
    seals.forEach((bar, i) => {
      const fraction = Math.min(1, Math.max(0, remaining - i));
      fill(bar, fraction);
      bar.classList.toggle("broken", fraction === 0);
    });
  } else fill("progress", s.travel / gate);
  const foxReady = canFox(s);
  const foxName = s.foxCombo === 2 ? "Nine Tails" : "Fox Spirit";
  let cue: Cue = pending
    ? {
        message:
          pending === fx.reflect
            ? "Reflecting"
            : pending === fx.riposte
              ? "Riposte"
              : "Striking",
      }
    : promptFor(s, lead);
  // A follow-up replaces its core spell on the same button until it expires.
  if (foxReady && cue.slot === s.foxSlot)
    cue = { slot: s.foxSlot, message: foxName };
  else if (cue.action === "Heal") cue.message = "Bloom to heal";
  else if (cue.message === "Any signature" && cue.slot !== undefined)
    cue.message = spells[cue.slot][0];
  encounterCue(lead, cue, broken);
  hide("cue", atGate || !!lead);
  if (foxReady) {
    const prefix = ["Perfect dodge", "Parry", "Bolt", "Counter"][s.foxSlot];
    const input = touch ? "Tap " : "Press " + (s.foxSlot + 1) + " for ";
    write("cue", prefix + " · " + input + foxName);
    until = s.tick + 1;
  } else if (s.tick >= until) write("cue", "");
  hide("upgrade", !s.bank);
  if (s.bank)
    write("upgradeLabel", "Upgrade" + (s.bank > 1 ? " ×" + s.bank : ""));

  const active = [s.fury, s.frost, s.storm];
  const signature = active.findIndex((n) => n > 0);
  const full = canCast(s, 4);
  const time = active[signature];
  const sig = el("signatures");
  sig.classList.toggle("charged", full);
  el("charge").classList.toggle("charged", full);
  write(
    "chargeHeading",
    signature >= 0 ? signatureNames[signature] : full ? "Ready!" : "Signature",
  );
  write(
    "chargeLabel",
    signature >= 0
      ? (Math.ceil((10 * time) / fps) / 10).toFixed(1) + "s"
      : s.charge + "%",
  );
  liquid(
    "energy",
    signature >= 0 ? time / signatureTicks[signature] : s.charge / 100,
  );
  const pips = el("rankPips");
  if (pips.dataset.count !== String(s.foxCombo))
    pips.dataset.count = String(s.foxCombo);
  pips.classList.toggle("lit", foxReady);
  if (deniedButton && s.tick - lastDenied > 15) clearDenial();
  // A visible encounter instruction needs only an icon highlight below.
  // Keep the dock verb for road suggestions with no encounter banner.
  const dockAction = lead
    ? ""
    : cue.action === "Combo"
      ? "Overload"
      : (cue.action ?? "");
  buttons.forEach(({ b, caption, timer, hint, sweep, coreTip }, i) => {
    if (i >= 4) {
      const running = signature === i - 4;
      b.classList.toggle("active", running);
      b.classList.toggle("dormant", !running && !full);
      b.classList.toggle("prompt", cue.slot === i && full);
      const label = cue.slot === i && full ? dockAction : "";
      if (hint.textContent !== label) hint.textContent = label;
      if (b.getAttribute("aria-disabled") !== String(!full))
        b.setAttribute("aria-disabled", String(!full));
      return;
    }
    const fox = foxReady && s.foxSlot === i;
    const label = fox ? foxName : spells[i][0];
    if (caption.textContent !== label) {
      caption.textContent = label;
      b.setAttribute("aria-label", label);
    }
    b.classList.toggle(
      "combo",
      !fox &&
        i === 2 &&
        canCast(s, 2) &&
        s.enemies.some((e) => e.soaked > 1 && canTarget(e, 2)),
    );
    b.classList.toggle(
      "parry",
      !fox && cue.slot === i && !!cue.action?.startsWith("Parry"),
    );
    if (fox && !b.classList.contains("fox"))
      b.classList.remove("cool", "dormant", "ready", "prompt");
    b.classList.toggle("fox", fox);
    b.classList.toggle("nine", fox && s.foxCombo === 2);
    if (fox) {
      sweep("--remain", s.foxTicks / foxWindow);
      if (deniedButton === b) clearDenial();
      if (b.getAttribute("aria-disabled") !== "false")
        b.setAttribute("aria-disabled", "false");
      const tip = touch
        ? "Tap again for a free " + label
        : "Press " + (i + 1) + " again for a free " + label;
      if (b.title !== tip) b.title = tip;
      const again =
        lead && cue.slot === undefined
          ? touch
            ? "Tap again"
            : "Press again"
          : "";
      if (hint.textContent !== again) hint.textContent = again;
      if (timer.textContent) timer.textContent = "";
      return;
    }
    const cd = s.cooldown[i],
      display = cd ? (Math.ceil((cd * 10) / fps) / 10).toFixed(1) : "";
    const available = canCast(s, i);
    b.classList.toggle("cool", !!cd);
    b.classList.toggle("ready", available);
    if (timer.textContent !== display) timer.textContent = display;
    const inactive = !cd && !available;
    b.classList.toggle("dormant", inactive);
    if (b.getAttribute("aria-disabled") !== String(!available))
      b.setAttribute("aria-disabled", String(!available));
    const title =
      (inactive ? "No target in range. " : "") + coreTip(s.duration[i]);
    if (b.title !== title) b.title = title;
    const suggested = available && cue.slot === i;
    const text = suggested ? dockAction : "";
    if (hint.textContent !== text) hint.textContent = text;
    b.classList.toggle("prompt", suggested);
    if (cd) sweep("--sweep", cd / s.duration[i]);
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
  el("training").hidden = !!trial || !(screen === "pause" || screen === "dead");
  btn("guide").hidden = screen !== "pause";
  panel.dataset.page = page;
  el("summary").hidden = el("training").hidden;
  if (!el("training").hidden) {
    training();
    summary();
  }
  el("actions").replaceChildren();
  el("autoLabel").hidden =
    !!trial ||
    !(screen === "pause" || screen === "learn" || screen === "upgrade");
  btn("ok").hidden = !ok;
  write("ok", ok);
  write("cancel", cancel);
  if (!panel.open) panel.showModal();
  panelScroll.scrollTop = 0;
  if (ok) btn("ok").focus({ preventScroll: true });
  saved.save();
}
let landscapeLocked = false;
async function preferLandscape() {
  if (!coarsePointer.matches || landscapeLocked) return;
  try {
    const orientation = window.screen.orientation as ScreenOrientation & {
      lock?: (mode: "landscape") => Promise<void>;
    };
    if (!orientation?.lock) return;
    await orientation.lock("landscape");
    if (screen === "title") orientation.unlock();
    else landscapeLocked = true;
  } catch {
    // Some browsers require fullscreen or disallow orientation locks.
  }
}
function showTitle() {
  if (landscapeLocked) {
    landscapeLocked = false;
    try {
      window.screen.orientation.unlock();
    } catch {
      // The document may no longer be active.
    }
  }
  trial = undefined;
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
    trial
      ? "Break three seals. Follow each warning to counter, then strike during the opening. Your first signature is ready."
      : "Your hero runs and attacks automatically. Follow the prompts to scatter packs for +4 XP. Match ×2 to cancel both hits and break one seal per opening.",
    paused ? "Resume" : "Start run",
    paused ? "Back to pause" : "Back",
  );
  const ranks = trial
    ? new Array<number>(12).fill(0)
    : paused
      ? sim.save().talents
      : tree.stats().ranks;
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
          "s. " +
          bloomCounter
        : desc) +
      "</div></div>",
  );
  const chapter = (title: string, copy: string) =>
    '<div class="chapter"><strong>' + title + "</strong>" + copy + "</div>";
  el("actions").innerHTML =
    rows.slice(0, 4).join("") +
    chapter(
      "Chain your skills",
      "Pair two different core skills within 2.6s for Resonance Surge. The pulse hits nearby foes, cuts active cooldowns by 0.35s and grants 6 Signature charge. Parry with Tide, then cast Bolt within 0.6s for Overload. Tide then Dash breaks a dark ritual. Bolt scatters Crossfire in its last 0.8s.",
    ) +
    chapter(
      "Fox Spirit",
      "Dodge at the last instant, parry with Tide, trigger Overload, block or reflect with Bloom or scatter a formation. " +
        (touch ? "Tap the glowing fox" : "Press the same skill key again") +
        " before the ring runs out. Your cooldown keeps ticking. Three calls in a row unleash Nine Tails for double damage. Miss a call and the chain resets.",
    ) +
    chapter(
      "Signatures",
      "Hits, kills and counters fill one shared meter. At 100%, " +
        (touch ? "tap a signature" : "press 5, 6 or 7") +
        " to cast. Any signature breaks a dark ritual. Only Surge bonuses charge the meter during a signature.",
    ) +
    rows.slice(4).join("") +
    (!trial
      ? chapter(
          "Gate rules",
          "From gate 4, scatter a formation for Torment Surge, an extra 4 run XP and 4 Signature charge. Each three-gate act raises the tier. Special rules start at gate 10 and stack from gate 37. Pause to check their effects.",
        )
      : "") +
    chapter(
      "Gate Trials",
      "Choose a keeper from the title screen for a timed duel with fixed gear. Win for bronze. Finish on time or without taking a hit for silver. Do both for gold. Trials save medals and times separately from road progress.",
    ) +
    chapter(
      "Controls",
      (touch
        ? "Tap a skill to cast. Pause is at the top right."
        : "Press 1–7 to cast. Press P to pause.") +
        (trial
          ? " Reloading ends the trial."
          : touch
            ? " Tap Upgrade to choose a perk."
            : " Press U to upgrade and 1–3 to choose."),
    );
}
function summary() {
  const cleared = s.stage - 1;
  write(
    "gateCount",
    cleared + (cleared === 1 ? " gate cleared" : " gates cleared"),
  );
  write("upNext", "Gate " + s.stage + " · " + bossNames[s.bossId]);
  el("roster").innerHTML = bossNames
    .map((name, id) => {
      const active = id === s.bossId,
        beaten = id < cleared;
      return (
        '<div class="seal' +
        (beaten ? " beaten" : "") +
        (active ? " current" : "") +
        '" title="' +
        name +
        '" style="background-position:' +
        portrait(id) +
        '"></div>'
      );
    })
    .join("");
  el("totals").innerHTML = [
    [meters() + " m", "Distance"],
    [s.kills, "Slain"],
    [s.level, "Run level"],
    ["+" + tree.runXP(s), "Mastery XP"],
  ]
    .map(([v, k]) => "<span><strong>" + v + "</strong>" + k + "</span>")
    .join("");
}
function pause() {
  if (screen !== "playing" && screen !== "quit" && screen !== "guide") return;
  if (trial) {
    dialog("pause", "Trial paused", "", "Resume", "Choose keeper");
    el("actions").innerHTML = hall.summary(trial);
    return;
  }
  const build = upgrades.flatMap(([name], i) =>
    s.ranks[i]
      ? [
          '<span><i class="perk" style="background-position:' +
            (i % 3) * 50 +
            "% " +
            Math.floor(i / 3) * 50 +
            '%"></i>' +
            name +
            " <b>" +
            s.ranks[i] +
            "</b></span>",
        ]
      : [],
  );
  dialog("pause", "Paused", "", "Resume", "End run");
  for (const n of [s.rule, s.secondRule])
    if (n) {
      const rule = document.createElement("div");
      rule.className = "rule";
      const title = document.createElement("strong");
      title.textContent = ruleNames[n] + " · ";
      rule.append(title, ruleDescriptions[n]);
      el("actions").append(rule);
    }
  if (build.length)
    el("actions").insertAdjacentHTML(
      "beforeend",
      '<div class="build">' + build.join("") + "</div>",
    );
}
function apply(i: number) {
  const name = upgrades[s.choices[i]][0];
  sim.choose(i);
  s = sim.read();
  notice("↑ " + name);
}
function resume() {
  countPlay("start");
  while (auto.checked && s.bank && s.hp) apply(0);
  screen = "playing";
  panel.close();
  last = 0;
  fraction = 0;
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  sound.enable(!muted);
  hud();
  saved.save();
}
function start(restore = false, challenge?: Trial) {
  if (!restore) void preferLandscape();
  trial = challenge;
  el("hud").classList.toggle("trial", !!trial);
  el("skills").inert = false;
  if (trial) sim.startTrial(trial.id);
  else if (!restore) {
    tree.sync();
    seed = Math.floor(Math.random() * 0x100000000);
    sim.reset(seed, tree.stats().ranks);
  } else seed = sim.save().seed;
  chainKills = lastKill = streakUntil = 0;
  streak.hidden = true;
  pendingReactions.clear();
  reactionLabel.textContent = "";
  reactionAt = -Infinity;
  sealAt = -1;
  opening = cancelUntil = cancelAt = 0;
  banner = undefined;
  clearDenial();
  lastDenied = -20;
  el("herald").hidden = true;
  el("journey").classList.remove("quiet");
  s = sim.read();
  if (!trial) tree.earn(s, seed);
  queue.length = 0;
  until = 0;
  view.reset();
  el("title").hidden = true;
  el("hud").hidden = btn("pause").hidden = false;
  // The trial herald and its gong play on this first HUD update.
  if (trial) sound.enable(!muted);
  hud();
  view.paint(s, 0, 0);
  if (restore) {
    screen = "playing";
    pause();
  } else {
    resume();
    if (!trial) sound.chime();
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
    // Cosmetic trim identifies the three picks. Odds and perks are unchanged.
    b.style.setProperty("--choice", ["#61cfff", "#ffca63", "#ff5461"][i]);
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
function finishTrial(run: Trial) {
  countPlay("finish");
  const won = !!run.victory;
  dialog(
    "result",
    won ? medals[run.medal] + " medal" : "Trial failed",
    "",
    "Retry",
    "Choose keeper",
  );
  el("actions").innerHTML = hall.summary(run);
  sound.enable(!muted);
  sound.chime(won);
}
function finish() {
  countPlay("finish");
  const record = meters() > best;
  best = Math.max(best, meters());
  store();
  dialog(
    "dead",
    record ? "New record" : "Run ended",
    "",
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
    case "result":
      showTitle();
      break;
  }
}
function confirm() {
  if (screen === "result" && trial) return start(false, attempt(trial.id));
  if (screen === "pause" || screen === "quit" || screen === "guide") resume();
  else if (screen === "title" || screen === "dead" || screen === "learn")
    start();
}
btn("cancel").onclick = () => {
  if (trial && (screen === "pause" || screen === "result")) {
    showTitle();
    hall.open();
  } else if (screen === "pause")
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
btn("openTrials").onclick = hall.open;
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
  if (
    tree.isOpen() ||
    hall.isOpen() ||
    e.repeat ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return;
  const key = e.key.toLowerCase();
  if (/^[1-7pum]$/.test(key) || key === "enter" || key === " ") setTouch(false);
  if (key === "p" || key === "escape") {
    e.preventDefault();
    back();
  }
  if (key === "m") mute();
  if (key === "u") choose();
  if (
    key === "enter" &&
    !panel.open &&
    !document.activeElement?.matches("button,a,input")
  )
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
// Coalesce viewport events into the game frame. Mobile browser chrome can
// finish moving after the orientation event and the first layout pass.
let resizePending = false;
let rotationTimer: number;
function requestResize() {
  resizePending = true;
}
function onRotation() {
  requestResize();
  clearTimeout(rotationTimer);
  rotationTimer = window.setTimeout(requestResize, 250);
}
window.addEventListener("resize", requestResize);
window.visualViewport?.addEventListener("resize", requestResize);
window.addEventListener("orientationchange", onRotation);
window.screen.orientation?.addEventListener?.("change", onRotation);
function tick() {
  const previous = s;
  const skill = nextCast();
  sim.advance(skill);
  s = sim.read();
  const delays = view.update(s, previous);
  sound.score(s, delays);
  updateStreak(previous);
  updateReactions(delays);
  const chain = previous.enemies.find((e) => e.kind === 6)?.chain;
  if (chain && chainStopped(chain, s.effects, s.dash)) {
    const counter = s.effects.findIndex((e) =>
      chainStopped(chain, [e], s.dash),
    );
    cancelAt = s.tick + Math.round(delays[counter] * fps);
    cancelUntil = cancelAt + fps;
  }
  if (trial) {
    trial.step(s);
    if (trial.victory === s.tick) {
      queue.length = 0;
      hall.record(trial.id, { time: trial.time, medal: trial.medal });
    }
    // The victory banner starts on the visible impact. Long-range hits
    // can land a few frames after the timer freezes in the simulation.
    if (banner?.victory && s.tick >= banner.end) {
      finishTrial(trial);
      return;
    }
    hud();
    if (!s.hp) finishTrial(trial);
    return;
  }
  if (skill !== undefined && skill < 4 && !s.cooldown[skill])
    notice(
      s.enemies.some((e) => e.kind === 6 && !e.open)
        ? "Guarded · Wait for an opening"
        : "No target in range",
      0.8,
    );
  if (s.effects.some((e) => e.kind === fx.fox))
    notice(
      s.foxCombo === 0
        ? "Nine Tails · Double damage"
        : "Fox Spirit · " + s.foxCombo + " / 3",
    );
  if (s.effects.some((e) => e.kind === fx.evade))
    notice(
      [s.rule, s.secondRule].includes(4)
        ? "Perfect dodge · +8% HP · Dash ready"
        : s.outcomes & outcome.dashReset
          ? "Perfect dodge · +8% HP · 60% Dash refund"
          : "Perfect dodge · +8% HP",
      1.3,
    );
  if (s.effects.some((e) => e.kind === fx.reflect)) notice("Reflected", 1);
  if (s.level > previous.level) {
    if (auto.checked) apply(0);
    else notice("Level " + s.level + "!");
    sound.chime();
  }
  const levelled = tree.earn(s, seed) > 0;
  if (s.outcomes & outcome.torment)
    notice(
      "Torment Surge · +8 XP · +4 charge" + (levelled ? " · Mastery up" : ""),
      1.4,
    );
  else if (s.effects.some((e) => e.kind === fx.rout && e.target > 0))
    notice(
      levelled ? "Pack scattered · Mastery up" : "Pack scattered · +4 run XP",
      1.4,
    );
  else if (levelled) notice("Mastery up · +1 skill point", 2);
  hud();
  if (!s.hp) finish();
}
function frame(ms: number) {
  if (resizePending) {
    resizePending = false;
    view.resize();
    if (screen !== "playing" && !el("hud").hidden) view.paint(s, 0, 0);
  }
  const dt = last ? Math.min(0.13, (ms - last) / 1000) : 0;
  last = ms;
  if (screen === "playing") {
    fraction += dt * fps;
    while (fraction >= 1 && screen === "playing") {
      fraction--;
      tick();
    }
    view.paint(s, fraction, dt);
  } else if (screen === "title" || screen === "learn") view.title(ms / 1000);
  requestAnimationFrame(frame);
}
scene(el("world"), rigBytes)
  .then((renderer) => {
    view = renderer;
    btn("openTree").disabled =
      btn("openTrials").disabled =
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
