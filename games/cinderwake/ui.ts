import {
  center,
  regions,
  relics,
  schools,
  seals,
  vows,
  weapons,
  type Island,
  type World,
} from "./world.ts";
import {
  cost,
  damageScale,
  has,
  priceAt,
  shopCosts,
  xpGoal,
  type Mode,
  type Run,
} from "./engine.ts";

const paths: Record<string, string> = {
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  flame:
    '<path d="M13 2c2 7-5 7-2 12 2-1 4-3 5-7 10 12-4 19-10 12-4-5 1-10 7-17Z"/>',
  wind: '<path d="M2 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 0-2-5M2 16h11a3 3 0 1 1-3 3"/>',
  grove: '<path d="M12 22V11M7 5l5-4 5 4-2 1 4 5-3 1 5 6H3l5-6-3-1 4-5Z"/>',
  stone: '<path d="M2 18 6 7l8-4 7 8-2 9H7ZM6 7l5 6 3-10m-3 10-4 7m4-7 10-2"/>',
  blade: '<path d="m5 19 3-5L18 3l4-1-1 5L10 17l-5 2ZM4 13l7 7M2 22l4-4"/>',
  step: '<path d="M2 6h8M1 11h5M2 16h6m0-2L20 3l-4 8h6L9 22l5-9Z"/>',
  map: '<path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  sound:
    '<path d="M2 9h4l6-6v18l-6-6H2Zm14-2c3 2 3 8 0 10m3-13c4 5 4 11 0 16"/>',
  mute: '<path d="M2 9h4l6-6v18l-6-6H2Zm14 0 6 6m0-6-6 6"/>',
  seal: '<path d="M2 4h20M5 8h14m-11-4L6 21M16 4l2 17M8 14h8M12 4v4"/>',
  trial: '<path d="m3 3 17 17M4 20 21 3m-8 16 6-6m-14 0 6 6"/>',
  spring: '<path d="M12 2Q-2 18 12 22 26 18 12 2ZM8 15l3 3"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="m8 12 4-4 4 4-4 4Z"/>',
  check: '<path d="m4 13 5 5L20 5"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  crown: '<path d="m2 6 6 4 4-7 5 7 5-4-3 13H5Z"/>',
  arrow: '<path d="M3 12h17M14 6l6 6-6 6"/>',
};
export const icon = (id: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[id]}</svg>`;
export const symbol = (id: number) =>
  icon(["flame", "wind", "grove", "stone"][id]);
export const stamp = `<svg class="stamp" viewBox="-32 -32 64 64" fill="none" stroke="currentColor" stroke-width="1.8">${Array.from({ length: 8 }, (_, j) => `<path transform="rotate(${j * 45})" d="M0-4Q-16-15 0-30Q16-15 0-4Z"/>`).join("")}<circle r="6" fill="currentColor"/></svg>`;
export const time = (n: number) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
export const roman = ["I", "II", "III"];
export const modeNames: Record<Mode, string> = {
  normal: "Pilgrimage",
  story: "Gentle",
  daily: "Daily",
  ascent: "Ascent",
};
export const buttons = (
  action: string,
  text: string,
  group = "plain",
  extra = "",
) => `<button data-do="${action}" class="${group}" ${extra}>${text}</button>`;
export const primary = (id: string, text: string) =>
  buttons(id, text + " " + icon("arrow"), "primary");
export const row = (...content: string[]) =>
  `<div class="row">${content.join("")}</div>`;
export const meta = (text: string) => `<div class="meta">${text}</div>`;
export const panel = (
  small: string,
  h: string,
  content: string,
  classes = "",
) =>
  `<div class="veil"><section class="${classes}">${meta(small)}<h2>${h}</h2>${content}</section></div>`;
export const intro = (s: Run, hasSave: boolean, wins: number) =>
  `<div class="hero"><div class="logo">${stamp}<span></span> A cloud sea odyssey <span></span></div>
 <h1>Cinderwake</h1><p>${hasSave ? `${regions[s.act].name} &nbsp; · &nbsp; Level ${s.level} &nbsp; · &nbsp; ${time(s.clock)}` : "Break the seals. Defy three gods. Bring back the sun."}</p>
 ${primary(hasSave ? "resume" : "setup", hasSave ? "Continue" : "Begin pilgrimage")}
 ${row(...(hasSave ? [buttons("setup", "New journey")] : []), buttons("guide", "How to play"), buttons("records", "Chronicle" + (wins ? " · " + wins : "")))}</div>`;
export const modes: Mode[] = ["normal", "story", "daily", "ascent"];
export function setup(
  weapon: number,
  mode: Mode,
  unlocked: number,
  tier: number,
  hasSave: boolean,
) {
  const desc = {
    normal: "One revival per region. Enemies grow stronger as you climb.",
    story: "Reduced damage, slower warnings and unlimited revivals.",
    daily:
      "A fixed Sunblade route and rewards for today’s UTC date. Race your best time.",
    ascent:
      "Cycle " +
      tier +
      " · Enemies gain " +
      tier * 20 +
      "% more life and hit harder.",
  };
  return panel(
    "Select a path",
    "The pilgrimage",
    `<div class="tabs">${modes.map((id) => buttons("mode-" + id, modeNames[id], mode === id ? "chosen" : "", id === "ascent" && !tier ? "disabled" : "")).join("")}</div>
 <p>${desc[mode]}</p><div class="cards">${weapons
   .map((w, id) =>
     buttons(
       "arm-" + id,
       icon(id === 0 ? "blade" : id === 1 ? "wind" : "stone") +
         "<b>" +
         w.name +
         "</b><span>" +
         (id <= unlocked
           ? w.info
           : "Defeat " + regions[id - 1].boss.split(",")[0] + " to unlock.") +
         "</span>",
       weapon === id ? "card chosen" : "card",
       id > unlocked || (mode === "daily" && id !== 0) ? "disabled" : "",
     ),
   )
   .join("")}</div>
 ${hasSave ? "<p>Your saved journey will be replaced when you set out.</p>" : ""}
 ${row(buttons("home", "Back"), primary("start", hasSave ? "Replace & begin" : "Set out"))}`,
  );
}
export function guide() {
  return panel(
    "Field guide",
    "Way of the blade",
    `<div class="instructions"><p>${icon("blade")}<span><b>Move in close</b> &nbsp;WASD, arrows or drag anywhere. Hold the mouse to follow the pointer. You face and strike nearby enemies automatically. The third cut launches them.</span></p>
 <p>${icon("step")}<span><b>Step · Space</b> &nbsp;Quick tap or click to dash. Time it just as a red zone fills or a shot lands for a perfect counter.</span></p>
 <p>${icon("trial")}<span><b>Draw · Shift</b> &nbsp;Hold until the ring turns white, then release to sweep around you. Slam enemies into rocks or off cliffs. Empty their gold bar to stun them. A charged Draw or a perfect melee counter pierces a guardian’s ward.</span></p>
 <p>${icon("sun")}<span><b>Nova · Q</b> &nbsp;Hits and counters build fire. At full fire, tap Nova or right-click to blast a circle clear.</span></p>
 <p>${icon("map")}<span><b>Map · Tab</b> &nbsp;Select a destination to travel. Clear both seals to unlock the throne. Visit the smithy to spend coins. Pause with P or Esc to see your relics. M toggles sound. V opens photo mode.</span></p></div>
 ${primary("back", "Understood")}`,
  );
}
export function bag(s: Run) {
  return `<div class="stats"><b>Lv. ${s.level}</b> ${weapons[s.weapon].name} · ${Math.round(damageScale(s) * 100)}% power · ${s.xp}/${xpGoal(s)} XP</div>
 <div class="stats">${s.foxes} foxes rescued · ${s.mode === "story" ? "Unlimited" : s.hearts} revivals</div>  <div class="relics">${schools
   .map(([name, bonus], school) => {
     const items = s.bag.map((n, j) => (Math.floor(j / 4) === school ? n : 0));
     return `<div class="school ${has(s, school) ? "active" : ""}"><b>${symbol(school)} ${name} · ${items.reduce((a, b) => a + b)}/3</b><span>${bonus}</span></div>`;
   })
   .join("")}</div>
 <div class="list">${s.vows.map((v, j) => "<div><b>" + vows[j][v].name + "</b> " + vows[j][v].info + "</div>").join("")}${s.bag.map((n, j) => (n ? `<div>${symbol(relics[j].school)} <b>${relics[j].name} ${n > 1 ? "II" : ""}</b> ${relics[j].info}</div>` : "")).join("")}</div>`;
}
export function pickup(s: Run) {
  const loc = s.world.isles[s.visited];
  return panel(
    s.panel === "seal"
      ? seals(s.world) + " of 2 seals broken"
      : loc.id === 7
        ? "Trial complete · +12% power · +45 coins"
        : loc.name,
    "Choose a relic",
    `<p>${s.world.foxes.some((f) => f.home === loc.id) ? "A fox waits near the edge. Approach it for a combat ally." : "Three relics from one school awaken its bonus."}</p>
 <div class="cards">${s.choices
   .map((id) => {
     const r = relics[id],
       count = s.bag
         .slice(r.school * 4, r.school * 4 + 4)
         .reduce((a, b) => a + b);
     return buttons(
       "pick-" + id,
       `${symbol(r.school)}<small>${schools[r.school][0]} · ${count}/3</small><b>${r.name}${s.bag[id] ? " II" : ""}</b><span>${r.info}</span>${count === 2 ? "<em>Awaken · " + schools[r.school][1] + "</em>" : ""}`,
       "card",
     );
   })
   .join("")}</div>
 ${buttons("pass", "Take 15 coins & heal 36 instead")}`,
  );
}
export function shop(s: Run) {
  return panel(
    "Smithy · " + s.coins + " coins · " + s.p.hp + "/" + s.p.max + " life",
    "Tempering fire",
    `<div class="wares">${shopCosts
      .map((_, j) => {
        const price = priceAt(s, j);
        const id = s.store[j - 2],
          r = relics[id];
        const sold = j > 1 && (!r || s.bag[id] >= 2),
          disabled = sold || price > s.coins || (j === 0 && s.p.hp === s.p.max);
        return buttons(
          "buy-" + j,
          `${j === 0 ? icon("spring") : j === 1 ? icon("blade") : r ? symbol(r.school) : icon("check")}
 <span><b>${j === 0 ? "Tea" : j === 1 ? "Hone weapon" : r?.name || "Sold"}</b> ${j === 0 ? "Heal 60 life" : j === 1 ? "+12% base power" : r?.info || ""}</span><b>${sold ? "" : price}</b>`,
          "ware",
          disabled ? "disabled" : "",
        );
      })
      .join("")}</div>${primary("leave", "Return to the pass")}`,
  );
}
export function islandIcon(i: Island) {
  return icon(
    {
      landing: "sun",
      camp: "blade",
      trial: "trial",
      forge: "stone",
      cache: "coin",
      throne: "crown",
      seal: "seal",
      spring: "spring",
    }[i.kind],
  );
}
export function objective(s: Run) {
  const i = s.world.isles[s.encounter];
  if (i) return i.name + (i.total > 1 ? " · " + i.wave + "/" + i.total : "");
  return seals(s.world) < 2
    ? "Break the seals · " + seals(s.world) + "/2"
    : "Enter the throne";
}
const stampOf = (i: Island, w: World) =>
  i.id === 6 && seals(w) < 2
    ? "Sealed"
    : i.id === 6
      ? "Throne"
      : i.kind === "trial"
        ? "Trial"
        : i.kind === "spring"
          ? "Spring"
          : i.kind === "cache"
            ? "Cache"
            : i.id === 0
              ? "Landing"
              : i.name;
export function mapPanel(s: Run) {
  const w = s.world,
    p = s.p,
    from = center(w, p),
    fight = s.encounter >= 0;
  const pos = (p: { x: number; z: number }) => ({
    x: 50 + p.x * 0.946,
    y: 90 + p.z * (80 / Math.abs(w.isles[6].z)),
  });
  const lines = w.bridges
    .map((b) => {
      const a = pos(w.isles[b.a]),
        d = pos(w.isles[b.b]);
      return `<line x1="${a.x}" y1="${a.y}" x2="${d.x}" y2="${d.y}"/>`;
    })
    .join("");
  const nodes = w.isles
    .map((i) => {
      const { x, y } = pos(i);
      return `<button class="node ${i.clear ? "clear" : ""} ${i === from ? "here" : ""}" data-do="go-${i.id}" style="left:${x}%;top:${y}%" ${fight || (i.id === 6 && seals(w) < 2) ? "disabled" : ""}>
  ${i.clear && i.id !== 5 ? icon("check") : islandIcon(i)}<small>${stampOf(i, w)}</small></button>`;
    })
    .join("");
  return panel(
    roman[s.act] + " · " + regions[s.act].name,
    objective(s),
    `<div class="chart"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}<i style="left:${pos(p).x}%;top:${pos(p).y}%"></i></div>
 <p>Foxes ${w.foxes.filter((f) => f.found).length}/3 · ${fight ? "Travel unlocks when the fight ends." : "Select a place to walk there. Move to steer yourself."}</p>${buttons("resume", "Close map", "secondary")}`,
    "atlas",
  );
}
export function results(s: Run) {
  const winner = s.panel === "won";
  return panel(
    winner ? "The fire returns" : "The light fades",
    winner ? "Dawn breaks" : "Ash to ash",
    `<p>${winner ? regions[2].end : "Your blade rests in " + regions[s.act].name + ". Take a new path on your next journey."}</p>
 <div class="stats">Level ${s.level} · ${time(s.clock)} · ${s.kills} fallen · ${s.perfect} counters · ${s.trial}/3 trials · ${s.foxes}/9 foxes</div>
 <p>${winner && s.mode !== "story" ? "A harder Ascent awaits in the path selector." : ""}</p>
 ${row(buttons("home", "Title"), primary("setup", "New journey"))}`,
  );
}
export function hud() {
  const skill = (id: string, key: string, name: string) =>
    `<button id="${id}" aria-label="${name}" class="ability"><span>${icon(id)}<small>${name}</small></span><kbd>${key}</kbd></button>`;
  return `<div id="life"><div id="badge">${stamp}<b></b></div><div id="vitals"><div id="hp"><i></i><b></b></div><div id="fire"><i></i></div><div id="xp"><i></i></div></div></div>
 <div id="wallet">${icon("coin")}<span></span></div>
 <div id="goal"></div><div id="boss"><i></i><span></span><b></b></div>
 <div id="tools">${buttons("sound", icon("sound"), "tool", 'aria-label="Sound"')}${buttons("map", icon("map"), "tool", 'aria-label="Map"')}${buttons("pause", icon("pause"), "tool", 'aria-label="Pause"')}</div>
 <div id="tips"></div><div id="toast"></div>
 <div id="skills">${skill("blade", "Shift", "Draw")}${skill("sun", "Q", "Nova")}${skill("step", "Space", "Step")}</div>
 <div id="stick"><i></i></div><div id="pain"></div>`;
}
export function vitals(s: Run) {
  const $ = (id: string) => document.querySelector<HTMLElement>("#" + id)!;
  const text = (id: string, t: string) => {
    const node = $(id);
    if (node.textContent !== t) node.textContent = t;
  };
  text("hp b", s.p.hp + " / " + s.p.max);
  text("wallet span", String(s.coins));
  text("badge b", String(s.level));
  $("hp i").style.width = (s.p.hp / s.p.max) * 100 + "%";
  $("fire i").style.width = (s.p.fire / cost(s)) * 100 + "%";
  $("xp i").style.width = (s.xp / xpGoal(s)) * 100 + "%";
  const boss = s.enemies.find((e) => e.kind >= 5);
  $("boss").hidden = !boss;
  if (boss) {
    $("boss i").style.width = (boss.hp / boss.max) * 100 + "%";
    $("boss span").style.width =
      (boss.stun > 0 ? 0 : boss.poise / boss.armor) * 100 + "%";
    text(
      "boss b",
      boss.stun > 0
        ? "BREAK"
        : boss.phase > 1
          ? "WARD · " + roman[boss.phase - 1]
          : "",
    );
  }
  text("goal", objective(s));
}
