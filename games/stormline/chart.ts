import { bosses, chapters, endings, sectors, tasks } from "./story.ts";
import {
  chapterIndex,
  grade,
  kits,
  medalNames,
  preference,
  record,
  remember,
  stormStart,
  trails,
  unlocked,
} from "./missions.ts";
import { preview } from "./scene.ts";
import { silence, speak } from "./radio.ts";

const get = (id: string) => document.getElementById(id)!;
const number = (n: number) => String(n).padStart(2, "0");
export const outfit = get("outfit") as HTMLDialogElement;
export const epilogue = get("epilogue") as HTMLDialogElement;
export const loadout = [
  preference("fighter", 0, 5),
  preference("partner", 0, 5),
];
let selected = 0;
const seats = Array.from(get("pilots").querySelectorAll("button"));
const trail = get("trail") as HTMLSelectElement;
let draft = loadout.slice();
let notify: (kit: number) => void;
export function updateKits(locked = false) {
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".kit")) {
    btn.disabled = locked;
    const span = btn.querySelector("span");
    if (span) span.textContent = "Hangar · " + kits[loadout[0]].name;
  }
}
function select(index: number) {
  draft[selected] = index;
  seats.forEach((node, i) =>
    node.setAttribute("aria-pressed", String(selected === i)),
  );
  Array.from(get("fighters").children).forEach((node, i) =>
    node.setAttribute("aria-pressed", String(index === i)),
  );
  const kit = kits[index];
  get("stats").textContent = kit.type + "  /  " + kit.detail;
}
export function hangar(online: boolean, change: (kit: number) => void) {
  notify = change;
  draft = loadout.slice();
  const count = unlocked().length;
  trail.replaceChildren();
  trails.forEach((t, i) => {
    const option = new Option(
      t.name + (i < count ? "" : "   ·   " + t.medals + " medals"),
      String(i),
    );
    option.disabled = i >= count;
    trail.add(option);
  });
  trail.selectedIndex = preference("trail", 0, count - 1);
  selected = 0;
  get("pilots").hidden = online;
  select(draft[0]);
  outfit.showModal();
}
get("equip").onclick = () => {
  remember("trail", trail.selectedIndex);
  for (const i of [0, 1]) {
    loadout[i] = draft[i];
    remember(i ? "partner" : "fighter", draft[i]);
  }
  updateKits();
  notify(loadout[0]);
  outfit.close();
};
seats.forEach(
  (button, i) =>
    (button.onclick = () => {
      selected = i;
      select(draft[i]);
    }),
);
kits.forEach((kit, i) => {
  const button = document.createElement("button"),
    icon = document.createElement("canvas");
  preview(icon, 12 + i);
  button.append(icon, kit.name);
  button.onclick = () => select(i);
  get("fighters").append(button);
});
export function medals(id: string, flags: number) {
  const node = get(id);
  node.replaceChildren();
  medalNames.forEach((name, i) => {
    const span = document.createElement("span");
    const earned = Boolean(flags & (1 << i));
    span.textContent = (earned ? "◆ " : "◇ ") + name;
    if (earned) span.className = "earned";
    node.append(span);
  });
}
const nav = get("acts");
for (const label of ["I", "II", "III", "IV"]) {
  const button = document.createElement("button");
  button.textContent = "Act " + label;
  nav.append(button);
}
const log = get("chapters");
for (let i = 0; i < 3; i++) {
  const button = document.createElement("button");
  button.innerHTML = "<small></small><strong></strong><span></span>";
  log.append(button);
}
export function chart(mission: number, move: (index: number) => void) {
  const index = chapterIndex(mission),
    act = Math.floor(index / 3);
  const current = chapters[index];
  const storm = mission >= stormStart,
    base = storm ? stormStart : 3;
  const mode = get("difficulty");
  mode.textContent = storm ? "Storm" : "Normal";
  mode.setAttribute("aria-pressed", String(storm));
  mode.onclick = () => move(index + (storm ? 3 : stormStart));
  get("chart").classList.toggle("storm", storm);
  const records = chapters.map((_, i) => record(i + base));
  const total = records.reduce(
    (sum, r) => sum + medalNames.filter((_, i) => r.flags & (1 << i)).length,
    0,
  );
  get("total").textContent = total + " / 36";
  get("panorama").style.setProperty("--x", act % 2 ? "100%" : "0%");
  get("panorama").style.setProperty("--y", act >= 2 ? "100%" : "0%");
  get("sector").textContent = sectors[act];
  nav.querySelectorAll("button").forEach((button, i) => {
    button.setAttribute("aria-pressed", String(act === i));
    button.onclick = () => move(base + i * 3);
  });
  log.querySelectorAll("button").forEach((button, i) => {
    const ch = act * 3 + i;
    const { best, clear, flags } = records[ch];
    button.onclick = () => move(ch + base);
    button.setAttribute("aria-pressed", String(index === ch));
    button.querySelector("small")!.textContent = number(ch + 1);
    button.querySelector("strong")!.textContent = chapters[ch].name;
    button.querySelector("span")!.textContent = clear
      ? grade(ch + base, clear) +
        "   " +
        [1, 2, 4].map((f) => (flags & f ? "◆" : "◇")).join("")
      : best
        ? best.toLocaleString("en-US")
        : "";
  });
  preview(get("target") as HTMLCanvasElement, 6 + current.boss);
  get("enemy").textContent = "Guardian   /   " + bosses[current.boss];
  const guardians: Record<number, string[]> = {
    3: ["Bastion"],
    5: ["Vesper"],
    6: ["Razor"],
    8: ["Leviathan", "Cathedral"],
    9: ["Bastion"],
    10: ["Razor"],
    11: ["Bastion", "Vesper", "Leviathan"],
  };
  const order = guardians[index]?.slice();
  get("orders").textContent = current.tasks
    .map((t) => (t === "hunt" ? "Hunt " + order?.shift() : tasks[t][0]))
    .join("   ›   ");
  medals("badges", records[index].flags);
  const comm = get("dialogue");
  speak(comm, current.intro);
  comm.onclick = () =>
    speak(
      comm,
      current.intro,
      Number(comm.dataset.line) % current.intro.length,
    );
}
export function finale(choice: number) {
  const path = endings[choice],
    dialogue = get("closing");
  get("resolution").textContent = path.title;
  epilogue.showModal();
  speak(dialogue, path.lines);
  dialogue.onclick = () =>
    speak(
      dialogue,
      path.lines,
      Number(dialogue.dataset.line) % path.lines.length,
    );
  remember("endings", preference("endings", 0, 3) | (1 << choice));
  endingLabels();
}
export function endingLabels() {
  const seen = preference("endings", 0, 3);
  ["family", "answer"].forEach(
    (id, i) =>
      (get(id).textContent =
        endings[i].choice + (seen & (1 << i) ? "  ✓" : "")),
  );
}
epilogue.addEventListener("close", silence);
get("credits").onclick = () => epilogue.close();
get("family").onclick = () => finale(0);
get("answer").onclick = () => finale(1);
