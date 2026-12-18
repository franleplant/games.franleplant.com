import {
  badgeCount,
  choices,
  modules,
  sectors,
  unlocked,
  type Module,
  type Sortie,
} from "./campaign.ts";

export const frames = ["Harrier", "Wraith"];

const emblems: Record<Module, string> = {
  optics: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M6 12h12M12 6v12M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  capacitor: "M8 5H4v14h4m8-14h4v14h-4M14 2l-6 11h5l-3 9 7-12h-6Z",
  leech: "M3 9V6l9-4 9 4v3m-1 6c-2 4-4 5-8 7-4-2-6-3-8-7m8-8v10m-5-5h10",
  arc: "M12 22 9 12l3-9 3 9-3 10ZM2 5l5 6-1 5m16-11-5 6 1 5",
  focus: "M12 2v16m-3-12-4 9 5 7m5-16 4 9-5 7M3 5l3-3m12 0 3 3",
  armour: "M12 2 3 6v5l9 5 9-5V6ZM3 15l9 6 9-6M12 6v6",
  blast: "M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14M8 8a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8M12 9v6",
  slip: "M4 18l8-6 8 6M4 10l8-6 8 6m-11 11 3-2 3 2",
  reserve: "M12 2 3 6v3c0 6 3 10 9 13 6-3 9-7 9-13V6ZM4 12h4l2-4 3 8 2-4h5",
};

function symbol(path: string) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
}
export function honours(marks: number[]) {
  return (
    '<div class="honours">' +
    sectors
      .map(
        (sec, i) =>
          `<div><b>0${i + 1}　${sec.zone}</b>${[sec.boss, sec.approach, "No hits"]
            .map(
              (text, j) =>
                `<span class="${marks[i] & (1 << j) ? "earned" : ""}">${marks[i] & (1 << j) ? "◆" : "◇"} ${text}</span>`,
            )
            .join("")}</div>`,
      )
      .join("") +
    "</div>"
  );
}

export function logbook(marks: number[], wraith: boolean, elite = false) {
  const available = unlocked(marks);
  const veteran = !!(marks[2] & 1);
  return `<small class="tag">Career · ${badgeCount(marks)} / 9 medals</small>
  <h2>Flight log</h2>
  ${honours(marks)}
  <p class="note">Earn medals by defeating carriers, scoring four successes on an approach and clearing a sector without taking a hit.</p>
  <small>Choose your fighter</small>
  <div class="cards fighters">${frames
    .map(
      (
        frame,
        i,
      ) => `<button id="frame${i}" aria-pressed="${i === Number(wraith)}" ${i && !available ? "disabled" : ""}>
  ${symbol(i ? "M12 2 2 18l6-2 4 5 4-5 6 2ZM7 13l5-3 5 3" : "M12 2 9 9l-7 6v3l7-2-2 5 5-2 5 2-2-5 7 2v-3l-7-6ZM12 9v6")}
  <b>${frame}</b><span>${!i ? "Six hull segments and twin cannons." : available ? "Four hull segments. Cannons deal 50% more base damage." : "Earn five medals or defeat Leviathan to unlock."}</span></button>`,
    )
    .join("")}</div>
  <button id="modeSwitch" aria-pressed="${elite}" ${veteran ? "" : "disabled"}>
    ${symbol("M3 6l9 5 9-5M3 12l9 5 9-5M3 18l9 4 9-4")}
    <b>Elite mode</b>
    <span>${veteran ? "Tighter routes and heavier fire." : "Defeat Leviathan to unlock."}</span>
    <i>${elite ? "On" : "Off"}</i>
  </button>`;
}

export function workshop(s: Sortie, stage: number) {
  const sector = sectors[stage - 1];
  const danger =
    s.elite && stage === 3
      ? "Leviathan fires crossing beams from the start. Leave both striped lanes or roll through the blast."
      : sector.brief;
  return `<small class="tag">${s.elite ? "Elite · " : ""}${sector.approach} · ${s.successes} / 6 ${s.successes >= 4 ? "· ◆ +1,500" : ""}</small>
  <h2>Refit for ${sector.boss}</h2>
  <p>${danger}</p>
  <div class="cards upgrades">
  ${choices[stage - 1].map((id, i) => `<button data-kit="${i}">${symbol(emblems[id])}<kbd>${i + 1}</kbd><b>${modules[id][0]}</b><span>${modules[id][1]}</span></button>`).join("")}
  </div>
  <p class="note">Choose one upgrade for this flight.${s.charge === 3 ? " Lock on to trigger Overdrive." : ""}</p>`;
}
