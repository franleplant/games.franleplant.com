import { checkpoint, indexIn } from "../../src/checkpoint.ts";
import {
  award,
  mergeProgress,
  journey,
  surpriseFlight,
  type Language,
  routes,
  spanish,
  readProgress,
  type Word,
} from "./route.ts";
import { plane } from "./friends.ts";
import { toy } from "./toys.ts";
import { landscape, cottage, paperTexture } from "./world.ts";
import { breeze, icon, steps, stamp, bookIcon, cloudPad } from "./paper.ts";
import { at, heart, glint, svg } from "./ink.ts";
import { guide, speak, stopSpeech as stopVoice, hasVoice } from "./speech.ts";
import { chime, releaseGameAudio } from "./sounds.ts";

const el = (id: string) => document.getElementById(id)!;
const scene = el("scene"),
  pilot = el("pilot"),
  home = el("home"),
  order = el("order"),
  hint = el("hint"),
  task = el("instruction"),
  cards = el("choices"),
  gift = el("gift"),
  effects = el("effects"),
  sound = el("sound"),
  album = el("album") as HTMLDialogElement;
const key = "correo-de-nube-v1";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
let progress = readProgress(null);
try {
  progress = readProgress(localStorage.getItem(key));
} catch {
  /* private browsing */
}
function save(soundOnly = false) {
  try {
    const previous = localStorage.getItem(key);
    const record = previous
      ? mergeProgress(progress, readProgress(previous), soundOnly)
      : progress;
    progress.stamps = record.stamps;
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    /* Continue playing in memory when storage is blocked. */
  }
}
let route = routes[progress.index],
  rounds = journey(progress.index, progress.stamps),
  step = 0;
let bonus = false,
  busy = false,
  help = false,
  reveal = false,
  started = false;
const round = () => rounds[step];
const buttons = () => Array.from(cards.querySelectorAll("button"));
const play = (key: Parameters<typeof chime>[0]) => {
  if (!progress.muted && !document.hidden) chime(key);
};
let reminder = 0;
function stopSpeech() {
  clearTimeout(reminder);
  stopVoice();
}
function say(word: Word, lang: Language = "en", intro?: "first" | "flight") {
  clearTimeout(reminder);
  if (progress.muted || document.hidden) return;
  started = true;
  speak(
    word,
    lang,
    () => {
      if (!busy && !album.open && word === round().target && lang === "en") {
        reveal = true;
        drawOrder();
      }
    },
    intro,
  );
}

el("back").innerHTML = icon("back");
el("paper").style.backgroundImage = paperTexture();
pilot.innerHTML = plane();
el("trail").innerHTML = breeze();
function header() {
  for (const button of [sound, el("album-sound")]) {
    if (!button) continue;
    button.innerHTML = icon(progress.muted ? "muted" : "sound");
    button.title = progress.muted ? "Activar sonido (M)" : "Silenciar (M)";
    button.setAttribute("aria-pressed", String(!progress.muted));
  }
  el("book").innerHTML = bookIcon + `<span>${progress.stamps.length}/6</span>`;
  el("book").title = "Mi álbum de estampillas";
}
function drawOrder() {
  const { target, flying } = round();
  const show = reveal || help || !flying || progress.muted || !hasVoice("en");
  const voice = hasVoice("en") && !progress.muted;
  const label = spanish[target];
  order.classList.toggle("listening", !show);
  order.innerHTML =
    (show ? `<span class="clue">${toy(target)}</span>` : "") +
    `<span class="word" lang="en">${target}</span><span class="listen">${icon(voice ? "sound" : progress.muted ? "muted" : "hint")}</span>`;
  order.title = voice ? "Escuchar otra vez (R)" : "Ver pista";
  order.setAttribute(
    "aria-label",
    voice ? "Escuchar en inglés, " + target : "Ver pista de " + target,
  );
  hint.innerHTML = icon("hint") + (help ? label : "Pista");
  hint.title = "Ver y escuchar en español (H)";
  hint.setAttribute(
    "aria-label",
    help ? "Español, " + label : "Pista en español",
  );
}
function spanishHint() {
  if (busy || album.open) return;
  help = true;
  drawOrder();
  const target = round().target;
  el("read").textContent = target + ", " + spanish[target];
  say(target, "es");
}
function repeatWord() {
  if (busy || album.open) return;
  if (progress.muted || !hasVoice("en")) {
    spanishHint();
    return;
  }
  say(
    round().target,
    "en",
    !started && !progress.stamps.length ? "first" : undefined,
  );
  const note = order.querySelector(".listen");
  if (!reduced.matches)
    note?.animate(
      [
        { transform: "scale(.9)" },
        { transform: "scale(1.1)" },
        { transform: "scale(1)" },
      ],
      { duration: 380 },
    );
}
function toggleSound() {
  progress.muted = !progress.muted;
  save(true);
  header();
  if (progress.muted) {
    stopSpeech();
    releaseGameAudio();
  }
  drawOrder();
  if (!progress.muted && !busy && !album.open) {
    play("paper");
    say(round().target);
  }
}
function showRound(restoring = false) {
  const { target, choices, flying } = round();
  busy = false;
  reveal = restoring;
  help = false;
  scene.classList.remove("sending", "delivered");
  document.body.classList.toggle("flying", flying);
  pilot.removeAttribute("style");
  task.textContent = flying
    ? "Volá hasta la imagen"
    : "¿Qué pide " + route.friend + "?";
  el("steps").innerHTML = steps(step);
  drawOrder();
  const keepFocus =
    cards.contains(document.activeElement) &&
    !!document.activeElement?.matches(":focus-visible");
  cards.replaceChildren();
  for (const [i, word] of choices.entries()) {
    const card = document.createElement("button");
    card.className = "choice";
    card.dataset.word = word;
    card.innerHTML =
      (flying ? cloudPad() : "") +
      `<span class="object">${toy(word)}</span><b>${i + 1}</b><span class="name" lang="en">${word}</span>`;
    card.setAttribute("aria-label", i + 1 + ". " + spanish[word]);
    card.onclick = () => choose(i);
    cards.append(card);
  }
  if (keepFocus) order.focus({ preventScroll: true });
  el("read").textContent =
    task.textContent + " " + target + ". " + (step + 1) + " de 6.";
  home.toggleAttribute("disabled", flying);
  if (!restoring) mail.save();
  if (!restoring && (started || step > 0))
    say(
      target,
      "en",
      step === 3 && !progress.stamps.length ? "flight" : undefined,
    );
}
function visit(index: number, surprise = false) {
  stopSpeech();
  progress.index = index;
  save();
  route = routes[index];
  bonus = surprise;
  rounds = bonus ? surpriseFlight() : journey(index, progress.stamps);
  step = 0;
  started = started || album.open;
  if (album.open) album.close();
  el("world").innerHTML = landscape(index);
  home.innerHTML = cottage(route, index);
  header();
  showRound();
}
function stampShelf() {
  const stamps = routes
    .map((r, i) => {
      const earned = progress.stamps.includes(i);
      return `<button aria-label="${r.title}, ${r.friend}${earned ? ", completado" : ""}">
  ${stamp(r, i, earned)}<span>${r.friend}</span></button>`;
    })
    .join("");
  return `<p>Elegí a quién visitar</p><div id="stamps">${stamps}</div>
 ${progress.stamps.length === routes.length ? `<button id="next">${icon("play")} Vuelo sorpresa</button>` : ""}`;
}

function prizeCard(completed: number) {
  const old = routes[completed];
  const full = progress.stamps.length === routes.length;
  const words = old.words
    .map(
      (w) =>
        `<button aria-label="${w}, ${spanish[w]}">${toy(w)}<strong lang="en">${w}</strong><small>${spanish[w]}</small></button>`,
    )
    .join("");
  return `<div id="prize">${stamp(old, completed, true)}</div>
 <p>${full ? "¡Álbum completo!" : "¡Una estampilla de " + old.friend + "!"}</p>
 <div id="review">${words}</div>
 <button id="next">${full ? "Vuelo sorpresa" : routes[progress.index].title} ${icon("next")}</button>`;
}

function albumPage(win = false, completed = progress.index) {
  if (drag || (busy && !win)) return;
  stopSpeech();
  play(win ? "album" : "paper");
  const prize = win && !bonus;
  const title = prize
    ? routes[completed].title
    : win
      ? "¡Qué buen vuelo!"
      : "Mis estampillas";
  album.innerHTML = `<button id="close" class="round" aria-label="Cerrar">${icon("close")}</button>
 <button id="album-sound" class="round" aria-label="Sonido"></button>
 <h2 id="albumtitle">${title}</h2>
 ${prize ? prizeCard(completed) : stampShelf()}`;
  header();
  el("album-sound").onclick = toggleSound;
  if (!album.open) album.showModal();
  el("close").onclick = () => {
    if (win) return visit(progress.index);
    album.close();
    if (round().flying) say(round().target);
  };
  const next = album.querySelector<HTMLButtonElement>("#next");
  if (next) {
    next.onclick = () =>
      visit(progress.index, progress.stamps.length === routes.length);
    if (win) next.focus();
  }
  if (prize) {
    if (!progress.muted && !document.hidden) {
      if (progress.stamps.length === routes.length) guide("complete");
      else if (progress.stamps.length === 1) guide("stamp");
    }
    album
      .querySelectorAll<HTMLButtonElement>("#review button")
      .forEach((b, i) => {
        b.onclick = () => say(routes[completed].words[i]);
      });
  } else {
    album
      .querySelectorAll<HTMLButtonElement>("#stamps button")
      .forEach((b, i) => {
        b.onclick = () => visit(i);
      });
  }
}
album.oncancel = (event) => {
  event.preventDefault();
  el("close").click();
};
el("book").onclick = () => albumPage();
sound.onclick = toggleSound;
hint.onclick = spanishHint;
order.onclick = repeatWord;
pilot.onclick = () => {
  if (busy || drag || album.open) return;
  repeatWord();
  if (!reduced.matches)
    pilot.animate(
      [
        { transform: "none" },
        { transform: "translateY(-10%) rotate(-5deg)" },
        { transform: "none" },
      ],
      { duration: 590, easing: "ease-in-out" },
    );
};

type Point = { x: number; y: number };
function center(node: Element): Point {
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
const diff = (a: Point, b: Point) => ({ x: a.x - b.x, y: a.y - b.y });
const position = (pt: Point) => `translate(${pt.x}px,${pt.y}px)`;
function sparkles(where: Point) {
  const r = scene.getBoundingClientRect();
  for (let i = 0; i < 7; i++) {
    const piece = document.createElement("span");
    piece.innerHTML = svg(
      "-16 -16 32 32",
      i % 2 === 0 ? at(0, 0, heart) : glint,
    );
    const t = ((i + 1) * Math.PI) / 8;
    piece.style.left = where.x - r.left + "px";
    piece.style.top = where.y - r.top + "px";
    effects.append(piece);
    const end = position({
      x: Math.cos(t) * r.width * 0.124,
      y: -Math.sin(t) * r.height * 0.185,
    });
    if (!reduced.matches)
      piece.animate(
        [
          { opacity: 0, transform: "scale(.2)" },
          { opacity: 1, offset: 0.24 },
          { transform: end + " rotate(" + i * 16 + "deg)", opacity: 0 },
        ],
        { duration: 1140, fill: "both", easing: "ease-out" },
      );
    else piece.style.display = "none";
    setTimeout(() => piece.remove(), 1200);
  }
}
function action(w: Word) {
  switch (w) {
    case "apple":
    case "banana":
    case "cookie":
    case "carrot":
      return "eat";
    case "hat":
    case "scarf":
      return "wear";
    case "ball":
    case "duck":
    case "drum":
    case "sock":
      return "bounce";
    case "fish":
    case "boat":
    case "leaf":
      return "swim";
    default:
      return "float";
  }
}

async function choose(i: number, from: Point = { x: 0, y: 0 }) {
  if (busy || album.open || drag) return;
  const { choices, target, flying } = round();
  const word = choices[i],
    card = buttons()[i];
  const first = !started && !progress.stamps.length;
  started = true;
  if (word !== target) {
    reveal = true;
    drawOrder();
    card.classList.add("named");
    say(word);
    if (!progress.muted)
      reminder = window.setTimeout(() => {
        if (busy || album.open || document.hidden) return;
        say(target, "en", first ? "first" : undefined);
        if (!reduced.matches)
          order.animate([{ scale: 1 }, { scale: 1.045 }, { scale: 1 }], {
            duration: 630,
          });
      }, 1200);
    el("read").textContent =
      word + ", " + spanish[word] + ". Buscá " + target + ".";
    if (!reduced.matches)
      card
        .querySelector(".object")!
        .animate(
          [
            { transform: "translateY(-9%) rotate(-6deg)" },
            { transform: "none" },
          ],
          { duration: 450 },
        );
    return;
  }
  busy = true;
  const still = reduced.matches;
  scene.classList.add("sending");
  card.classList.add("named", "picked");
  play("lift");
  say(target);
  const spot = center(card.querySelector(".object")!);
  const recipient = home.getBoundingClientRect();
  const destination = flying
    ? spot
    : {
        x: recipient.left + recipient.width * 0.5,
        y:
          recipient.top +
          recipient.height *
            (word === "hat" ? 0.39 : word === "scarf" ? 0.71 : 0.69),
      };
  const origin = center(pilot),
    size = pilot.offsetWidth;
  const end = diff(destination, origin);
  if (!flying) {
    end.x -= size * 0.62;
    end.y -= size * 0.13;
  }
  const tilt = Math.max(-17, Math.min(17, (end.y / size) * 30));
  const path = [
    { transform: position(from) },
    {
      transform:
        position({
          x: (from.x + end.x) * 0.5,
          y: (from.y + end.y) * 0.5 - size * (flying ? 0.16 : 0.025),
        }) + " rotate(-7deg)",
    },
    { transform: position(end) + " rotate(" + tilt + "deg)" },
  ];
  const time = still ? 220 : flying ? 730 : 990;
  const ride = still
    ? null
    : pilot.animate(path, {
        duration: time,
        fill: "forwards",
        easing: "ease-in-out",
      });
  if (!flying) {
    const box = scene.getBoundingClientRect();
    gift.innerHTML = toy(word);
    gift.style.left = destination.x - box.left + "px";
    gift.style.top = destination.y - box.top + "px";
    gift.className = "loaded";
    const start = diff(spot, destination);
    if (!still)
      gift.animate(
        [
          { transform: position(start) + " scale(1)" },
          {
            transform:
              position({ x: -end.x - size * 0.45, y: -end.y - size * 0.05 }) +
              " scale(.78)",
            offset: 0.34,
          },
          {
            transform:
              position({ x: -size * 0.23, y: -size * 0.35 }) + " scale(.78)",
            offset: 0.8,
          },
          { transform: "none" },
        ],
        { duration: time, easing: "ease-in-out" },
      );
  }
  await wait(time);
  scene.classList.add("delivered");
  gift.className = flying ? "" : action(word);
  el("steps").innerHTML = steps(step + 1);
  play("arrive");
  sparkles(destination);
  task.textContent = spanish[word];
  el("read").textContent = word + ", " + spanish[word];
  if (flying) card.classList.add("caught");
  if (ride) {
    ride.cancel();
    pilot.animate(
      [
        path[2],
        {
          transform:
            position({ x: end.x * 0.59, y: end.y * 0.55 + size * 0.14 }) +
            " rotate(9deg)",
        },
        { transform: "none" },
      ],
      { duration: 790, easing: "ease-in-out" },
    );
  }
  await wait(still ? 1050 : 1150);
  gift.className = "";
  gift.replaceChildren();
  if (step === rounds.length - 1) {
    const completed = progress.index;
    if (!bonus) {
      progress = award(progress);
      save();
      header();
    }
    mail.save();
    albumPage(true, completed);
  } else {
    step++;
    showRound();
  }
}

// A trail of little paper dots follows the child's own flight path.
function flightMark(x: number, y: number, star: boolean) {
  if (reduced.matches) return;
  const dot = document.createElement("i");
  dot.className = star ? "spark" : "";
  const area = scene.getBoundingClientRect();
  dot.style.left = x - area.left + "px";
  dot.style.top = y - area.top + "px";
  effects.append(dot);
  dot.animate(
    [
      { opacity: 0.88, scale: 1 },
      { opacity: 0.6, offset: 0.52 },
      { opacity: 0, scale: 0.3 },
    ],
    { duration: 1250, fill: "forwards" },
  );
  setTimeout(() => dot.remove(), 1270);
}
// Extra ways to repeat the word, especially for children who tap the animal.
home.onclick = () => {
  if (busy || drag || round().flying || album.open) return;
  repeatWord();
  if (!reduced.matches)
    home
      .querySelector(".face")
      ?.animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-11px) rotate(5deg)" },
          { transform: "translateY(0)" },
        ],
        { duration: 520, easing: "ease-in-out" },
      );
};
// A tap always works. The cards and the plane can also be carried by hand.
type Drag = {
  id: number;
  node: HTMLElement;
  start: Point;
  offset: Point;
  index: number;
  moving: boolean;
  last: Point;
  dots: number;
};
let drag: Drag | undefined;
scene.addEventListener("pointerdown", (event) => {
  if (busy || drag || event.button !== 0 || !event.isPrimary) return;
  const node = (event.target as Element).closest<HTMLElement>(".choice,#pilot");
  if (!node || (node === pilot && !round().flying)) return;
  const index = buttons().findIndex((b) => b === node);
  drag = {
    id: event.pointerId,
    node,
    start: { x: event.clientX, y: event.clientY },
    offset: { x: 0, y: 0 },
    index,
    moving: false,
    last: { x: 0, y: 0 },
    dots: 0,
  };
  node.setPointerCapture(event.pointerId);
});
scene.addEventListener("pointermove", (event) => {
  if (!drag || event.pointerId !== drag.id) return;
  const offset = diff({ x: event.clientX, y: event.clientY }, drag.start);
  if (!drag.moving && Math.hypot(offset.x, offset.y) < 10) return;
  drag.moving = true;
  drag.offset = offset;
  if (drag.node === pilot && !reduced.matches) {
    const dx = offset.x - drag.last.x,
      dy = offset.y - drag.last.y;
    const interval = Math.max(15, pilot.offsetWidth * 0.069);
    const count = Math.floor(Math.hypot(dx, dy) / interval);
    for (let i = 0; i < count; i++) {
      const x = drag.start.x + drag.last.x + (dx * i) / count;
      const y = drag.start.y + drag.last.y + (dy * i) / count;
      flightMark(x, y, ++drag.dots % 5 === 0);
    }
    if (count) drag.last = offset;
  }
  drag.node.classList.add("dragging");
  drag.node.style.transform = position(offset) + " rotate(-4deg)";
});
function drop(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return;
  const { node, moving, offset, index } = drag;
  drag = undefined;
  node.classList.remove("dragging");
  node.style.removeProperty("transform");
  if (!moving || event.type !== "pointerup") return;
  // Suppress only the synthetic click belonging to this release.
  const discard = (ev: MouseEvent) => {
    ev.stopImmediatePropagation();
    ev.preventDefault();
  };
  node.addEventListener("click", discard, { once: true, capture: true });
  setTimeout(() => node.removeEventListener("click", discard, true), 120);
  if (index !== -1) {
    void choose(index);
    return;
  }
  const distances = buttons().map((card) => {
    const obj = center(card.querySelector(".object")!);
    return Math.hypot(event.clientX - obj.x, event.clientY - obj.y);
  });
  const closest = Math.min(...distances);
  const which = distances.indexOf(closest);
  if (
    (closest >= buttons()[0].offsetWidth * 0.77 ||
      round().choices[which] !== round().target) &&
    !reduced.matches
  )
    pilot.animate([{ transform: position(offset) }, { transform: "none" }], {
      duration: 530,
      easing: "ease-out",
    });
  if (closest < buttons()[0].offsetWidth * 0.77) void choose(which, offset);
}
scene.addEventListener("pointerup", drop);
scene.addEventListener("pointercancel", drop);
scene.addEventListener("lostpointercapture", drop);
document.addEventListener("keydown", (event) => {
  if (drag || event.altKey || event.metaKey || event.ctrlKey || event.repeat)
    return;
  const key = event.key.toLowerCase();
  if (key === "m") {
    toggleSound();
    return;
  }
  if (album.open || busy) return;
  if (key === "h") spanishHint();
  else if (
    key === "r" ||
    (key === " " && document.activeElement === document.body)
  ) {
    event.preventDefault();
    repeatWord();
  } else if (["1", "2", "3"].includes(key)) void choose(Number(key) - 1);
  else if (key.startsWith("arrow")) {
    event.preventDefault();
    const list = buttons(),
      i = list.findIndex((b) => b === document.activeElement);
    const advance = key === "arrowright" || key === "arrowdown";
    list[i === -1 ? 0 : (i + (advance ? 1 : 2)) % 3].focus({
      preventScroll: true,
    });
  }
});
function silence() {
  stopSpeech();
  releaseGameAudio();
}
window.addEventListener("pagehide", silence);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) silence();
  else if (!album.open && !busy && round().flying) say(round().target);
});
try {
  window.speechSynthesis?.addEventListener("voiceschanged", () => {
    if (!busy && !album.open) drawOrder();
  });
} catch {
  /* no speech */
}
const mail = checkpoint("correo-de-nube", () =>
  progress.index !== routes.indexOf(route) ||
  (busy && step === rounds.length - 1 && album.open)
    ? null
    : { index: progress.index, rounds, step, bonus },
);
function restoreMail() {
  const d = mail.initial;
  if (
    !d ||
    d.index !== progress.index ||
    !Array.isArray(d.rounds) ||
    d.rounds.length !== 6 ||
    !indexIn(d.step, d.rounds) ||
    typeof d.bonus !== "boolean" ||
    (d.bonus && progress.stamps.length !== routes.length) ||
    !d.rounds.every(
      (r, i) =>
        r &&
        r.flying === (d.bonus || i >= 3) &&
        Array.isArray(r.choices) &&
        r.choices.length === 3 &&
        new Set(r.choices).size === 3 &&
        r.choices.includes(r.target) &&
        r.choices.every((w) => Object.hasOwn(spanish, w)),
    )
  )
    return false;
  rounds = d.rounds;
  step = d.step;
  bonus = d.bonus;
  el("world").innerHTML = landscape(progress.index);
  home.innerHTML = cottage(route, progress.index);
  header();
  showRound(true);
  return true;
}
if (!restoreMail()) visit(progress.index);
