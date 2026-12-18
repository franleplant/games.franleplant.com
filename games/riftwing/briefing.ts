import { badgeCount, choices, modules, sectors, unlocked, type Sortie } from "./campaign.ts";

export const frames = ["Harrier", "Wraith"];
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
export function logbook(marks: number[], wraith: boolean) {
  const available = unlocked(marks);
  return `<small class="tag">Ember Strait · ${badgeCount(marks)} / 9 medals</small>
  <h2>Flight log</h2>
  ${honours(marks)}
  <p class="note">Earn a medal for each carrier, each approach with four successes, and each sector cleared without a hit.</p>
  <small>Choose your fighter</small>
  <div class="cards">${frames
    .map(
      (
        frame,
        i,
      ) => `<button id="frame${i}" aria-pressed="${i === Number(wraith)}" ${i && !available ? "disabled" : ""}>
  <b>${frame}</b><span>${!i ? "Six hull segments and twin cannons." : available ? "Four hull segments. Cannons deal 50% more base damage." : "Earn five medals or defeat Leviathan to unlock."}</span></button>`,
    )
    .join("")}</div>
  `;
}
export function workshop(s: Sortie, stage: number) {
  const sector = sectors[stage - 1];
  return `<small class="tag">${sector.approach} · ${s.successes} / 6 ${s.successes >= 4 ? "· ◆ +1,500" : ""}</small>
  <h2>Refit for ${sector.boss}</h2>
  <p>${sector.brief}</p>
  <div class="cards">
  ${choices[stage - 1].map((id, i) => `<button data-kit="${i}"><i>${i + 1}</i><b>${modules[id][0]}</b><span>${modules[id][1]}</span></button>`).join("")}
  </div>
  <p class="note">Pick one upgrade to resume. It stays with you for this flight.</p>`;
}
