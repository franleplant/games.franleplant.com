import {
  cast,
  chapters,
  mods,
  survivors,
  type Voice,
  type Line,
} from "./story.ts";
import type { Flight, Save } from "./sim.ts";
export const mark = `<svg viewBox="0 0 92 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="46" cy="32" r="24" stroke-width="1"/><path d="M2 24h26L46 4l18 20h26M9 31h23L46 16l14 15h23M18 38h18l10-10 10 10h18"/><path fill="currentColor" stroke="none" d="M46 33 53 42 46 63 39 42Z"/></svg>`;
export function portrait(v: Voice) {
  const ai = v === "fin",
    holo = v === "choir",
    woman = v === "mara" || holo,
    young = v === "niko";
  const color = ai
    ? "#5cfde4"
    : holo
      ? "#fb616c"
      : young
        ? "#ffc47a"
        : woman
          ? "#8beaff"
          : "#cebeff";
  return `<svg viewBox="0 0 100 100" class="avatar" fill="none" style="color:${color}">
 <path fill="currentColor" opacity=".14" d="M0 0H100V100H0Z"/>
 <circle cx="52" cy="48" r="40" stroke="currentColor" opacity=".42"/>
 ${
   ai
     ? `<g stroke="currentColor" stroke-width="2"><path d="M31 33 50 20 69 33 78 53 69 71 50 80 31 71 22 53Z"/><circle cx="50" cy="50" r="18"/><path d="M6 50H31M69 50H94M50 6V32M50 70V94"/></g><circle fill="currentColor" cx="50" cy="50" r="8"/>`
     : `
 <path fill="currentColor" d="M4 100 11 84 35 73 40 63 27 46 25 34 32 20 50 12 66 17 75 27 73 42 80 53 74 55 73 64 68 71 58 70 61 78 84 87 95 100"/>
 <path fill="#142136" d="M12 100 26 79 42 70 56 71 58 81 46 82 60 100M73 39 60 40 65 44 72 43M74 60 68 59 73 58M57 68 48 60 61 69"/>
 <path fill="#071323" d="${woman ? "M17 80 23 56 18 39 22 23 36 11 49 6 70 12 78 27 78 38 65 31 47 26 53 33 46 43 41 64 31 71Z" : young ? "M25 52 16 30 27 31 20 17 34 19 37 3 48 10 69 7 83 22 72 32 52 28 40 51 34 46Z" : "M23 53 24 26 34 14 54 7 72 16 77 28 53 25 43 32 40 55Z"}"/>
 ${!young && !woman ? '<path fill="#15233a" d="M44 48 57 59 72 63 74 60 72 74 62 78 50 68Z"/>' : ""}
 <path d="M30 49Q20 11 54 13M36 55 45 64H68" stroke="currentColor" stroke-width="3"/>
 <circle cx="33" cy="48" r="10" fill="#0c1c2c" stroke="currentColor" stroke-width="2"/><circle cx="33" cy="48" r="4" fill="currentColor"/>
 `
 }
 ${Array.from({ length: 23 }, (_, i) => `<path d="M0 ${i * 4 + 3}h100" stroke="#020814" opacity=".32"/>`).join("")}
 <path d="M0 17V0H17M83 100H100V83" stroke="currentColor" stroke-width="3"/>
 </svg>`;
}
export function button(id: string, label: string, primary = false, key = "") {
  return `<button data-act="${id}" class="${primary ? "primary" : ""}">${label}${key ? `<kbd>${key}</kbd>` : ""}</button>`;
}
export const count = (x: number) => String(x + 1).padStart(2, "0");
export const chapter = (f: Save) =>
  "Chapter " +
  count(f.chapter) +
  " &nbsp; / &nbsp; " +
  chapters[f.chapter].name;
export function title(save: Save | undefined) {
  return `<div class="splash"><div class="mast">${mark}<span>MERIDIAN SALVAGE &nbsp; / &nbsp; TUG 209</span></div>
 <h1>FAR<br>CHOIR</h1>
 <p class="tag">Eight hours until the sun goes out. Port has grounded every ship. You’re about to steal one.</p>
 <div class="actions">
 ${save ? button("continue", save.done ? "Epilogue" : "Continue", true, "↵") + `<small>${chapter(save)} &nbsp; / &nbsp; ${save.done ? "Complete" : save.intermission ? "Debrief" : count(save.leg)}</small>` : ""}
 ${button("new", "New campaign", !save, save ? "" : "↵")}${button("guide", "Flight manual")}
 </div></div><div class="stamp">01–06 &nbsp; / &nbsp; STORY CAMPAIGN</div>`;
}
export function scene(
  f: Flight,
  line: Line,
  j: number,
  length: number,
  finish: boolean,
) {
  const [who, txt] = line,
    [name, station] = cast[who];
  return `<div class="letterbox"><div class="location"><small>${finish ? "Afterword" : chapter(f.save)}</small><strong>${finish ? (f.save.done === "sun" ? "First morning · Saffron Docks" : "Outbound · The long tow") : chapters[f.c].place}</strong></div>
 <div class="transcript">${portrait(who)}<div><small>${name} &nbsp; / &nbsp; ${station}</small><p>${txt}</p></div></div>
 <div class="foot"><small>TRANSMISSION &nbsp; ${count(j)} / ${count(length - 1)}</small>${button("skip", "Skip", false, "Esc")}${button("next", j === length - 1 ? "Proceed" : "Next", true, "↵")}</div></div>`;
}
export function panel(
  kicker: string,
  heading: string,
  content: string,
  wide = false,
) {
  return `<div class="shade"><div class="panel ${wide ? "wide" : ""}"><small>${kicker}</small><h2>${heading}</h2>${content}</div></div>`;
}
const keys = [
  [
    "WASD",
    "Steer across the flight path. The tug travels forward automatically.",
  ],
  [
    "Shift",
    "Boost through ice and mines. Blue gates fill boost and repair shields.",
  ],
  [
    "Space",
    "Roll in the direction of A or D. Reflect nearby bolts and evade beams.",
  ],
  ["LMB", "Aim with the mouse and hold to fire. Ease off to cool the guns."],
  ["RMB", "Hold and sweep across ships to mark targets. Release for a salvo."],
  [
    "E",
    "Fly close and hold to winch in a green pod or cargo, or peel gold armor.",
  ],
  ["Q", "Ping to expose cloaked ships. Target the diamond marked 208."],
  [
    "X",
    "Gates, kills, rescues and reflections charge Echo. At 100%, call two wingmates for eight seconds and refill shields.",
  ],
  [
    "F / R",
    "Hold F for assisted fire (reduced damage on Pilot). Tap R for an assisted salvo or to sling a blue fuel cell.",
  ],
  ["P / M", "Pause or mute. You can also pause with Escape."],
];
export function manual(touch: boolean) {
  const touchGuide = touch
    ? "<p>Drag on the left to fly. Hold on the right to aim and shoot. Fire and Salvo aim automatically. Hold Tow near a green pod to rescue its passenger.</p>"
    : "";
  return (
    touchGuide +
    `<div class="keys">${keys.map(([key, txt]) => `<kbd>${key}</kbd><div>${txt}</div>`).join("")}</div>
 <p>The tug locks to the closest target under your cursor. A roll restores 5 shield per reflected shot. Shields regenerate after four seconds without a hit.</p>`
  );
}
export function loadout(save: Save) {
  return `<div class="load">${save.mods.map((m, i) => `<div><b>${mods[i][m * 2]}</b> &nbsp; ${mods[i][m * 2 + 1]}</div>`).join("")}
 ${save.crew.map((n) => `<div><b>${cast[survivors[n][0]][0]}</b> &nbsp; ${survivors[n][2]}</div>`).join("") || "<p>No passengers aboard</p>"}</div>`;
}
export function kit(f: Flight) {
  const a = mods[f.c],
    r = survivors[f.c];
  return panel(
    chapter(f.save) + " &nbsp; / &nbsp; Complete",
    "Refit the Needle",
    `
 <p>${f.has(f.c) ? cast[r[0]][0] + " joined the crew. " + r[2] + "." : "Capsule lost. " + cast[r[0]][0] + " didn’t make it aboard."}</p>
 <p>Choose one permanent upgrade before departure.</p>
 <div class="choices">${[0, 1].map((i) => button("mod" + i, `<b>${a[i * 2]}</b><span>${a[i * 2 + 1]}</span>`, false, String(i + 1))).join("")}</div>`,
  );
}
