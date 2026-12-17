import { el, find } from "../src/dom.ts";
import { format } from "../src/time.ts";
import { shareButton } from "../src/share.ts";
import { measure } from "./metrics.ts";
import { readStreak, utcDay } from "../games/lotus-leap/daily.ts";

const count = measure("arcade");
shareButton(
  el("share"),
  () => "Play free 3D games, puzzles and more on your phone or computer.",
  "?utm_source=share",
  () => count("share"),
);

for (const block of document.querySelectorAll(".tracks")) {
  const rail = find(".rail", block);
  const left = find<HTMLButtonElement>(".left", block);
  const right = find<HTMLButtonElement>(".right", block);
  const sync = () => {
    left.disabled = rail.scrollLeft < 2;
    right.disabled = rail.scrollWidth - rail.clientWidth - rail.scrollLeft < 2;
  };
  function slide(direction: number) {
    const [first, second] = rail.querySelectorAll<HTMLElement>(".tile");
    if (!second) return;
    const step = second.offsetLeft - first.offsetLeft;
    rail.scrollBy({
      left: direction * step * Math.max(1, Math.round(rail.clientWidth / step)),
      behavior: "smooth",
    });
  }
  left.onclick = () => slide(-1);
  right.onclick = () => slide(1);
  rail.addEventListener("scroll", sync);
  new ResizeObserver(sync).observe(rail);
  sync();
}

window.addEventListener("pageshow", () => {
  const streak = readStreak();
  const challenge = document.querySelector(".daily");
  if (challenge) {
    const solved = streak?.day === utcDay();
    challenge.setAttribute(
      "aria-label",
      solved ? "View your Lotus Leap Daily result" : "Play Lotus Leap Daily",
    );
    find("small", challenge).textContent = solved ? `${streak.count}-day streak` : "Daily puzzle";
    find("b span", challenge).textContent = solved ? "Your result" : "Play today";
  }
  const rows = el("rows");
  rows.replaceChildren();
  let saved = false;
  for (const card of document.querySelectorAll<HTMLAnchorElement>(".tile")) {
    let time = 0;
    try {
      if (card.dataset.key) time = Number(localStorage.getItem(card.dataset.key));
    } catch {}
    const link = document.createElement("a"),
      mark = document.createElement("b");
    link.href = card.href;
    link.textContent = card.dataset.name ?? "";
    mark.textContent = "--:--.--";
    if (time > 0 && Number.isFinite(time)) {
      saved = true;
      mark.textContent = format(time);
      mark.className = "saved";
    }
    link.append(mark);
    rows.append(link);
  }
  find("#scores p").hidden = saved;
});
const scores = find<HTMLDialogElement>("#scores");
el("records").onclick = () => scores.showModal();
scores.onclick = (e) => {
  if (e.target === scores) scores.close();
};
