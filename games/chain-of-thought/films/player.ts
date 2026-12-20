import { find } from "../../../src/dom.ts";

const player = find<HTMLVideoElement>("#film");
const start = find<HTMLButtonElement>("#start");
const save = find<HTMLAnchorElement>("#save");
const direct = find<HTMLAnchorElement>("#direct");
const failure = find("#failure");
const films = [...document.querySelectorAll<HTMLAnchorElement>("nav a")];

function select(clip: HTMLAnchorElement) {
  player.pause();
  for (const item of films) {
    if (item === clip) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  }

  const name = find("strong", clip).textContent;
  find("#title").textContent = name;
  find("#format").textContent = find("small", clip).textContent;
  find("#description").textContent = clip.dataset.summary ?? "";
  start.setAttribute("aria-label", "Watch " + name);
  start.hidden = false;
  failure.hidden = true;
  player.controls = false;
  player.poster = find<HTMLImageElement>("img", clip).src;
  player.src = save.href = direct.href = clip.href;
}

async function play() {
  const current = player.src;
  start.hidden = true;
  player.controls = true;
  try {
    await player.play();
    if (current === player.src) failure.hidden = true;
  } catch (error) {
    // A second clip selection cancels the previous pending play request.
    if (
      current === player.src &&
      !(error instanceof DOMException && error.name === "AbortError")
    ) {
      failure.hidden = !player.error;
      start.hidden = !!player.error;
      player.controls = !!player.error;
    }
  }
}

function fromAddress() {
  const clip = films.find((item) => "#" + item.dataset.film === location.hash);
  select(clip ?? films[0]);
}

player.addEventListener("error", () => {
  if (!player.error) return;
  failure.hidden = false;
  start.hidden = true;
  player.controls = true;
});
start.addEventListener("click", play);
for (const item of films) {
  item.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    history.replaceState(null, "", "#" + item.dataset.film);
    select(item);
    if (player.getBoundingClientRect().top < 0) player.scrollIntoView({ block: "center" });
    void play();
  });
}
window.addEventListener("hashchange", fromAddress);
fromAddress();
