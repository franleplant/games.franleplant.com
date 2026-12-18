import { el, find } from "../../src/dom.ts";
import { F, clamp } from "./sim.ts";
import {
  beamLane,
  dive,
  maxHull,
  passage,
  pulseTime,
  rollTime,
  sectors,
  targets,
  vulnerable,
  type Sortie,
} from "./campaign.ts";
import type { View } from "./view.ts";

const hull = el("hull");
hull.innerHTML = "<i></i>".repeat(8);
function text(id: string, value: string) {
  const item = el(id);
  if (item.textContent !== value) item.textContent = value;
}
function ability(id: string, left: number, total: number, label: string, disabled: boolean) {
  const control = find<HTMLButtonElement>("#" + id);
  control.disabled = left > 0 || disabled;
  control.style.setProperty("--fill", (1 - left / total) * 100 + "%");
  const value = left > 0 ? Math.ceil(left / 6) / 10 + "s" : label;
  const span = find("span", control);
  if (span.textContent !== value) span.textContent = value;
}
export function hud(f: Int32Array, s: Sortie, view: View, mobile: boolean) {
  for (let i = 0; i < 8; i++) {
    const node = hull.children[i] as HTMLElement;
    node.hidden = i >= maxHull(s);
    node.classList.toggle("empty", i >= f[F.hull]);
  }
  const level = f[F.stage],
    sector = sectors[level - 1],
    boss = s.phase === "boss",
    clear = s.phase === "clear";
  const attack = dive(f),
    lane = beamLane(s, f);
  const route = !boss && !clear && (level !== 2 || s.cache);
  const units = targets(s, f);
  const pair = units.every((u) => u.hp > 0) && units.length === 2;
  const target = units[s.selected];
  const alive = !!target?.hp;
  const open = vulnerable(s, f);
  text("sector", `0${level} / ${boss || clear ? sector.boss : sector.approach}`);
  text("score", String(f[F.score]).padStart(6, "0"));
  text("chain", s.chain > 1 ? `×${s.chain} chain` : "");
  const gauge = el("health");
  gauge.style.width =
    (clear
      ? 0
      : boss
        ? s.core / sector.hp
        : level === 2
          ? 1 - (f[F.age] % 340) / 340
          : 1 - passage(f, s).left / (level === 1 ? 140 : 166)) *
      100 +
    "%";
  gauge.style.background = boss ? "" : level === 3 ? "#ffcc54" : "var(--blue)";
  let goal = sector.task as string;
  if (boss) {
    if (level === 2 && s.wing.some(Boolean))
      goal = "Break wing guns · " + s.wing.filter(Boolean).length + " left";
    else if (open) goal = "Core exposed";
    else goal = level === 3 ? "Dodge the beam" : "Shielded · Evade flak";
  } else if (!clear) {
    goal =
      level === 2
        ? `Wave ${s.wave + 1}/3 · ${s.successes}/4 down`
        : level === 1
          ? "Link relays · " + s.successes + "/4"
          : "Gold gaps · " + s.successes + "/4";
    if (s.successes >= 4) goal = "◆ Bonus secured · " + s.successes + "/6";
  }
  text("task", clear ? "Sector clear" : goal);
  const locked = !!f[F.locked];
  el("hud").classList.toggle("locked", locked);
  el("hud").classList.toggle("route", route);
  el("shade").classList.toggle("hit", f[F.shield] > 74);
  const counter = s.counter && !f[F.cooldown];
  el("pulse").classList.toggle("counter", counter);
  ability("pulse", f[F.cooldown], pulseTime(s), counter ? "Counter" : "Pulse", clear);
  ability("roll", s.rollWait, rollTime(s), "Roll", clear);

  for (const [id, pos] of [
    ["aim", view.aim],
    ["target", view.target],
    ["second", view.second],
  ] as const) {
    const node = el(id);
    node.style.left = 50 + clamp(pos.x, 0.88) * 50 + "%";
    node.style.top = 50 - clamp(pos.y, 0.82) * 50 + "%";
    node.hidden =
      clear || (id === "second" ? !pair : id === "target" ? route || (!open && !alive) : false);
    if (id === "target" || id === "second") {
      const unit = id === "target" ? target : units[1 - s.selected];
      node.classList.toggle("unit", !!unit?.hp);
      if (unit) node.style.setProperty("--hp", (unit.hp / unit.max) * 100 + "%");
    }
  }
  let prompt = "";
  if (clear) prompt = sector.boss + " destroyed";
  else if (lane) prompt = lane.ticks > 0 ? "Leave the striped lane" : "Beam live";
  else if (counter) prompt = "Pulse now to counter";
  else if (attack && attack.ticks < 36) prompt = "Dive · Clear the red ring";
  else if (s.display) prompt = s.events;
  else if (s.roll) prompt = "Evading";
  else if (f[F.pulse]) prompt = "Pulse active";
  else if (s.cache) prompt = "Collect supplies · Repair and recharge";
  else if (route && f[F.age] < 310)
    prompt =
      level === 1
        ? (mobile ? "Drag" : "WASD or drag") + " to fly through the rings"
        : "Fly through gold · Roll through mines";
  else if (!boss && level === 2)
    prompt = pair ? "Track either bomber" : alive ? "Intercept the bomber" : "Airspace clear";
  else if (boss && (open || alive) && f[F.age] < 234 && !locked)
    prompt = "Aim at the diamond to fire";
  else if (locked)
    prompt = s.kit.includes("focus") && s.focus >= 60 ? "Railgun ×2" : "Target locked";
  text("notice", prompt);
  el("notice").classList.toggle("warning", !!lane || counter || (!!attack && attack.ticks < 36));
  text("meter", mobile ? sector.zone : "Shift  /  Roll     ·     Space  /  Pulse");
}
