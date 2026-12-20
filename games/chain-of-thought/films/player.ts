import { find } from "../../../src/dom.ts";

const player = find<HTMLVideoElement>("#film");
const start = find<HTMLButtonElement>("#start");
const save = find<HTMLAnchorElement>("#save");
const direct = find<HTMLAnchorElement>("#direct");
const failure = find("#failure");
const films = [...document.querySelectorAll<HTMLAnchorElement>("nav a")];
const chapters = document.querySelectorAll<HTMLElement>("[data-chapters]");
let cue: number | undefined;

function select(clip: HTMLAnchorElement) {
  player.pause();
  cue = undefined;
  for (const group of chapters)
    group.hidden = group.dataset.chapters !== clip.dataset.film;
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
  // Cover the native poster button that WebKit can draw before playback.
  start.style.backgroundImage = `url("${player.poster}")`;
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

// Some mobile browsers ignore a seek before the movie's duration is known.
function seek() {
  if (cue === undefined || !player.readyState) return;
  player.currentTime = cue;
  cue = undefined;
}

function reveal() {
  const frame = player.getBoundingClientRect();
  if (frame.top < 0 || frame.bottom > window.innerHeight)
    player.scrollIntoView({ block: "center" });
}

for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-at]",
)) {
  button.addEventListener("click", () => {
    cue = Number(button.dataset.at);
    seek();
    reveal();
    void play();
  });
}
player.addEventListener("loadedmetadata", seek);
player.addEventListener("error", () => {
  if (!player.error) return;
  failure.hidden = false;
  start.hidden = true;
  player.controls = true;
});
start.addEventListener("click", play);
for (const item of films) {
  item.addEventListener("click", (event) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button
    )
      return;
    event.preventDefault();
    history.replaceState(null, "", "#" + item.dataset.film);
    select(item);
    reveal();
    void play();
  });
}
window.addEventListener("hashchange", fromAddress);
fromAddress();
