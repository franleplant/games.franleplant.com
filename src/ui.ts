import { clamp, V } from "./mesh.ts";
import * as audio from "./sound.ts";
import type { PerspectiveCamera } from "three";
import type { Race } from "./race.ts";
import { el, find } from "./dom.ts";
import { format } from "./time.ts";
import { shareButton } from "./share.ts";
export type Screen = "menu" | "race" | "pause" | "help" | "finish";
export const getBest = (i: number) => Number(audio.readKey("best-" + i)) || 0;
export function button(id: string, icon: string, label: string) {
  const btn = el(id);
  btn.setAttribute("aria-label", label);
  btn.title = label + " (" + (id === "sound" ? "M" : "F") + ")";
  find<SVGUseElement>("use", btn).setAttribute("href", "#" + icon);
}
export function setScreen(name: Screen, race: Race) {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  document.body.dataset.screen = name;
  el("menu").hidden = name !== "menu";
  el("hud").hidden = name !== "race";
  el("overlay").hidden = name === "menu" || name === "race";
  el("overlay").scrollTop = 0;
  find(".tools").inert = !el("overlay").hidden;
  el("info").hidden = name !== "help";
  el("results").hidden = name !== "finish";
  el("again").hidden = name === "help";
  el("home").hidden = name === "help";
  el("share").hidden = name !== "finish";
  el("dismiss").hidden = name === "finish";
  el("heading").textContent =
    { menu: "", race: "", pause: "Paused", help: "How to play", finish: "Finish!" }[name] || "";
  el("subtitle").textContent = name === "help" ? "Island air racing" : race.course.name;
  el("go").textContent =
    { menu: "", race: "", pause: "Resume", help: "Play", finish: "Next course" }[name] || "";
  el("again").textContent = name === "finish" ? "Race again" : "Restart";
  if (name === "race") {
    el("total").textContent = "/ " + race.gates.length;
    el("hint").innerHTML = matchMedia("(pointer: coarse)").matches
      ? "Pull down to climb &nbsp; • &nbsp; Double-tap to boost"
      : '<span class="keys">S ↓</span> Climb <span class="keys">W ↑</span> Dive <span class="keys">Space</span> Boost';
    if (race.course.motion)
      el("hint").textContent = matchMedia("(pointer: coarse)").matches
        ? "Lead blue rings · Double-tap to boost"
        : "Blue rings move. Lead the target!";
  }
}
export function results(race: Race, shared: () => void) {
  const score = race.elapsed + race.penalty;
  shareButton(
    el("share"),
    () => `I flew ${race.course.name} in ${format(score)} in Sky Rush. Can you beat my time?`,
    `?course=${race.index + 1}&utm_source=share`,
    shared,
  );
  const best = getBest(race.index),
    pb = !best || score < best;
  if (pb) audio.writeKey("best-" + race.index, score);
  const medal = race.targets.findIndex((s) => score <= s);
  const title = ["Gold", "Silver", "Bronze"][medal] || "Course complete";
  const summary = el("results");
  summary.replaceChildren();
  el("heading").textContent = format(score);
  const label = document.createElement("strong");
  label.textContent = title + (pb ? " · New best!" : "");
  summary.append(label);
  const rows: [string, string | number][] = [
    ["Rings", race.hits + " / " + race.gates.length],
    ["Perfect centers", race.perfect],
    ["Longest streak", race.longest],
    ["Flight time", format(race.elapsed)],
    ["Miss penalty", "+" + race.penalty + "s"],
    ["Personal best", format(pb ? score : best)],
  ];
  if (medal !== 0) {
    const next = medal < 0 ? 2 : medal - 1;
    rows.push([["Gold", "Silver", "Bronze"][next] + " target", format(race.targets[next])]);
  }
  for (const [label, value] of rows) {
    const row = document.createElement("div"),
      stat = document.createElement("b");
    row.textContent = label;
    stat.textContent = String(value);
    row.append(stat);
    summary.append(row);
  }
}
let pop: Animation | undefined;
export function notify(text: string, color = "#ffe43c", duration = 850) {
  const notice = el("notice");
  notice.style.color = color;
  notice.textContent = text;
  pop?.cancel();
  pop = notice.animate(
    [
      { opacity: 0, scale: 0.6, offset: 0 },
      { opacity: 1, scale: 1.12, offset: 0.13 },
      { opacity: 1, scale: 1, offset: 0.32 },
      { opacity: 1, translate: "0 -7px", offset: 0.67 },
      { opacity: 0, translate: "0 -21px" },
    ],
    { duration },
  );
}
export function hud(race: Race, cam: PerspectiveCamera) {
  el("time").textContent = format(race.elapsed + race.penalty);
  el("speed").textContent = String(Math.round(race.speed * 3.6));
  el("hits").textContent = String(race.hits);
  find("#charge b").style.transform = "scaleX(" + race.boost + ")";
  el("progress").style.transform = "scaleX(" + -race.pos.z / race.length + ")";
  el("turbo").classList.toggle("boosting", race.boosting);
  el("hint").style.opacity = race.elapsed < 4 ? "1" : "0";
  const gate = race.gates[race.stage],
    pos = race.pos;
  const ret = el("reticle"),
    guide = el("guide");
  ret.hidden = guide.hidden = true;
  if (!gate) return;
  const target = gate.clone().project(cam);
  const projected = V(pos.x, pos.y, gate.z).project(cam);
  const x = (0.5 + 0.5 * target.x) * innerWidth,
    y = (0.5 - 0.5 * target.y) * innerHeight;
  if (x < 20 || x > innerWidth - 20 || y < 40 || y > innerHeight - 25) {
    guide.hidden = false;
    guide.style.left = clamp(x, 34, innerWidth - 34) + "px";
    guide.style.top = clamp(y, 92, innerHeight - 52) + "px";
    guide.style.transform =
      "translate(-50%,-50%) rotate(" + Math.atan2(-target.y, target.x * cam.aspect) + "rad)";
  }
  if (pos.z - gate.z < 13) return;
  ret.hidden = false;
  ret.style.left = (0.5 + 0.5 * projected.x) * innerWidth + "px";
  ret.style.top = (0.5 - 0.5 * projected.y) * innerHeight + "px";
  const offset = Math.hypot(pos.x - gate.x, pos.y - gate.y);
  ret.style.background =
    offset <= race.course.radius * 0.41
      ? "#74ffe1"
      : offset <= race.course.radius
        ? "#ffd724"
        : "transparent";
}
