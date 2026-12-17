import { checkpoint, fits, indexIn } from "../../src/checkpoint.ts";
import { graphicsUnavailable } from "../../src/graphics.ts";
import { View } from "./view.ts";
import { holes, sectors } from "./courses.ts";
import { course, dt, launch, spawn, step } from "./physics.ts";
import type { Shot, Hit } from "./physics.ts";
import { balls } from "./models.ts";
import { finish, load, merge, stars, total } from "./progress.ts";
import { tone, sound, unlock, chime } from "./audio.ts";

const $ = <E extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<E>(s)!;
const icon = (name: string) =>
  `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const num = (n: number) => String(n).padStart(2, "0");
const key = "orbit-putt-v1";
const dialog = $<HTMLDialogElement>("dialog");
const space = $<HTMLCanvasElement>("#space");
const feedback = $("#feedback");
const power = $("#power i");
const drag = $("#drag");
let book = load(null),
  saved = true;
try {
  book = load(localStorage.getItem(key));
} catch {
  saved = false;
}
function save(preference?: "muted" | "style") {
  try {
    const latest = localStorage.getItem(key);
    const next = latest ? merge(book, load(latest), preference) : book;
    localStorage.setItem(key, JSON.stringify(next));
    saved = true;
  } catch {
    saved = false;
  }
}
if ((balls[book.style]?.need ?? Infinity) > total(book)) book.style = 0;
const resumeIndex = () => book.bests.findIndex((n) => !n);
const unlocked = (i: number) => i === 0 || !!book.bests[i - 1];
const pressed = new Set<string>();
let view: View;
let index = 0,
  c = course(holes[index]),
  b = spawn(c.hole),
  origin = { ...b };
let shots = 0,
  shot: Shot = { angle: 0, power: 0.63, chip: false };
let mode: "home" | "play" | "win" = "home";
let panel = "";

let wait = 0,
  timer = 0,
  acc = 0,
  keyTime = 0,
  last = 0,
  fast = false;
let pointer: { id: number; x: number; y: number; previous: Shot } | undefined;
let active = false;
let usingKeys = false;
let lastPower = -1;

const round = checkpoint("orbit-putt", () =>
  mode === "play" ? { index, b, origin, shots, shot, wait, fast } : null,
);
function restoreHole() {
  const d = round.initial;
  if (
    !d ||
    !indexIn(d.index, holes) ||
    !unlocked(d.index) ||
    !fits(d.b, b) ||
    !fits(d.origin, b) ||
    !["ready", "rolling", "sunk", "lost"].includes(d.b.status) ||
    d.origin.status !== "ready" ||
    !Number.isSafeInteger(d.shots) ||
    d.shots < 0 ||
    !fits(d.shot, shot) ||
    !Number.isFinite(d.wait)
  )
    return false;
  start(d.index, false, true);
  b = d.b;
  origin = d.origin;
  shots = d.shots;
  shot = d.shot;
  wait = d.wait;
  fast = d.fast === true;
  score();
  tips();
  guide();
  pause();
  return true;
}
function mute() {
  sound(!book.muted);
  const btn = $("#sound");
  btn.innerHTML = icon(book.muted ? "mute" : "sound");
  btn.title = book.muted ? "Enable sound (M)" : "Mute (M)";
  btn.setAttribute("aria-label", btn.title);
}
function toggleMute() {
  book.muted = !book.muted;
  mute();
  save("muted");
  if (!book.muted) {
    unlock();
    chime([525, 786]);
  }
}
function notify(text: string, seconds = 1.8) {
  feedback.textContent = text;
  timer = seconds;
}
function tips() {
  const text = usingKeys
    ? "← → Aim &nbsp; ↑ ↓ Power &nbsp; Space to hit &nbsp; C to switch"
    : "Drag anywhere toward your target. Release to hit.";
  const detail =
    !usingKeys &&
    matchMedia("(pointer: fine)").matches &&
    index === 0 &&
    shots === 0
      ? "Or use arrows to aim and set power, then press Space."
      : c.hole.hint;
  $("#tip").innerHTML = `<strong>${text}</strong><span>${detail}</span>`;
}
function guide() {
  if (view.course !== c) return;
  const p = Math.round(100 * shot.power);
  if (lastPower !== p) {
    power.style.width = p + "%";
    $("#value").textContent = p + "%";
    lastPower = p;
  }
  view.guide(b, shot, b.status === "ready" && (!pointer || active));
}
function score() {
  $("#strokes").textContent = String(shots);
  $("#gold").classList.toggle("won", b.token);
}
function kind(chip: boolean) {
  shot.chip = chip;
  $("#putt").setAttribute("aria-pressed", String(!chip));
  $("#chip").setAttribute("aria-pressed", String(chip));
  guide();
}
function aim() {
  const [x, z] = c.hole.cup;
  const distance = Math.hypot(x - b.x, z - b.z);
  shot = {
    chip: !!c.hole.chip && shots === 0,
    angle: Math.atan2(x - b.x, b.z - z),
    power: Math.max(
      0.13,
      Math.min(0.71, (Math.sqrt(distance * 10.8) / 14.5) * 0.94),
    ),
  };
  if (!shots) shot.angle += index === 0 ? -0.24 : -0.14;
  if (!shots && c.hole.chip) shot.power = 0.79;
  if ((index === 7 && b.y < 1.1) || (index === 11 && b.y > 0.4 && b.y < 1.3)) {
    shot.chip = true;
    shot.power = 0.82;
  }
  kind(shot.chip);
  tips();
  score();
}
function resetInput() {
  pressed.clear();
  keyTime = 0;
  if (pointer) {
    shot = pointer.previous;
    pointer = undefined;
    active = false;
    drag.style.display = "none";
    guide();
  }
}
function resize() {
  resetInput();
  power.style.setProperty("--meter", $("#power div").clientWidth + "px");
  view.fit();
  guide();
  view.draw(b, 0);
}
function closePanel() {
  resetInput();
  panel = "";
  dialog.close();
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}
function start(i: number, home = false, restoring = false) {
  closePanel();
  mode = home ? "home" : "play";
  document.body.dataset.mode = mode;
  index = i;
  c = course(holes[i]);
  shots = wait = acc = timer = 0;
  b = spawn(c.hole);
  origin = { ...b };
  notify("", 0);
  $("#index").textContent = "Hole " + num(i + 1) + " / 12";
  $("#name").textContent = c.hole.name;
  $("#par").textContent = String(c.hole.par);
  if (home) {
    $("#play span").textContent =
      book.bests[0] && resumeIndex() !== -1 ? "Continue" : "Play";
    $("#total").innerHTML = total(book)
      ? icon("star") + total(book) + " / 36"
      : "";
  }
  aim();
  view.setHole(c, index, home);
  power.style.setProperty("--meter", $("#power div").clientWidth + "px");
  guide();
  if (!restoring) {
    round.save();
    if (!home) chime([523, 784]);
  }
}
function drawStars(n: number) {
  return `<div class="stars" aria-label="${n} stars">${[1, 2, 3].map((i) => `<span class="${i <= n ? "won" : ""}">${icon("star")}</span>`).join("")}</div>`;
}
function button(action: string, content: string, cls = "") {
  return `<button class="${cls}" data-action="${action}">${content}</button>`;
}
function modal(
  name: string,
  title: string,
  body: string,
  brow = "",
  back = true,
) {
  resetInput();
  panel = name;
  dialog.innerHTML = `${back ? '<button data-action="back" class="tool" aria-label="Back">' + icon("back") + "</button>" : ""}
 ${brow ? '<div class="eyebrow">' + brow + "</div>" : ""}<h2 id="title">${title}</h2>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const focus =
    dialog.querySelector<HTMLElement>(".primary, .current:not(:disabled)") ??
    dialog.querySelector<HTMLElement>("button");
  focus?.focus({ preventScroll: true });
}
function map() {
  let html = "";
  sectors.forEach((sector, s) => {
    html += `<div class="sector"><span>${sector}</span><span>${book.bests.slice(s * 4, s * 4 + 4).filter(Boolean).length} / 4</span></div><div class="grid">`;
    for (let i = s * 4; i < s * 4 + 4; i++) {
      const best = book.bests[i];
      const title = `${num(i + 1)} · ${holes[i].name} · Par ${holes[i].par}${best ? " · Best " + best : ""}`;
      html += `<button title="${title}" aria-label="${title}" data-action="hole${i}" ${unlocked(i) ? "" : "disabled"} class="${i === resumeIndex() || (i === 0 && resumeIndex() < 0) ? "current" : ""}"><b>${num(i + 1)}</b>${unlocked(i) ? drawStars(stars(book, i)) : icon("lock")}${best ? "<small>Best " + best + "</small>" : ""}</button>`;
    }
    html += "</div>";
  });
  const complete = resumeIndex() < 0;
  const shots = book.bests.reduce((sum, n) => sum + n, 0);
  modal(
    "map",
    "Holes",
    html,
    "★ " + total(book) + " / 36" + (complete ? " · Best total " + shots : ""),
  );
}
function closet() {
  const n = total(book);
  const choices = balls
    .map(({ name, base, band, need }, i) => {
      const style = `background:linear-gradient(#${base.toString(16)} 41%,#${band.toString(16)} 41% 59%,#${base.toString(16)} 59%)`;
      return `<button data-action="ball${i}" class="${i === book.style ? "current" : ""}" ${n < need ? "disabled" : ""}><i class="ball" style="${style}"></i>${n < need ? "★ " + need : name}</button>`;
    })
    .join("");
  modal(
    "closet",
    "Balls",
    '<p>Collect stars to unlock new colors.</p><div class="grid balls">' +
      choices +
      "</div>",
    "★ " + n + " / 36",
  );
}
function help() {
  modal(
    "help",
    "How to play",
    `<div class="instructions">
 <p><strong>Sink the ball at the flag.</strong> Drag in any open space in the direction you want to hit. Drag farther for more power. Release to shoot or return to the starting point to cancel.</p>
 <p><strong>Putt</strong> to roll and bank off rails. <strong>Chip</strong> to jump. The yellow ring marks the first bounce. A fall costs one shot. Slow down near the cup.</p>
 <p><strong>Earn three stars</strong> by finishing, matching par or better and collecting the gold star. Goals carry over across replays.</p>
 <p><strong>Keyboard</strong> · ← → aim, ↑ ↓ power, Shift for precision, Space to hit, C switches shots. P pauses, R retries, M toggles sound.</p></div>${button("back", "Got it", "primary")}`,
  );
}
function pause() {
  if (mode !== "play") return;
  modal(
    "pause",
    "Paused",
    `<p>${c.hole.name} · Par ${c.hole.par}${book.bests[index] ? " · Best " + book.bests[index] : ""}</p>
 ${button("resume", icon("play") + "Resume", "primary")}
 <div class="row">${button("retry", icon("retry") + "Restart")}${button("help", "How to play")}</div>
 <div class="row">${button("home", "Title")}${button("map", "Holes")}${button("sound", book.muted ? "Unmute" : "Mute")}</div>`,
    "Hole " + num(index + 1),
    false,
  );
}
function win() {
  mode = "win";
  round.save();
  const previous = total(book);
  const record = finish(book, index, shots, b.token);
  const n = total(book);
  save();
  const newBall = balls.find((o) => previous < o.need && n >= o.need);
  const final = index === holes.length - 1;
  const title =
    shots === 1
      ? "Hole in one!"
      : shots < c.hole.par
        ? "Under par!"
        : shots === c.hole.par
          ? "Par!"
          : "In the cup!";
  const details = [
    shots + " " + (shots === 1 ? "shot" : "shots"),
    "Par " + c.hole.par,
    (record ? "New best " : "Best ") + book.bests[index],
  ];
  const msg = newBall
    ? newBall.name + " ball unlocked!"
    : n === 36
      ? "All 36 stars collected!"
      : final
        ? "All 12 holes complete!"
        : !book.tokens[index]
          ? "Hit the gold star on your next run."
          : shots > c.hole.par && book.bests[index] > c.hole.par
            ? "Match par to earn your third star."
            : sectors[Math.floor(index / 4)] + " · " + n + " / 36 stars";
  modal(
    "win",
    title,
    `<div class="win">${drawStars(stars(book, index))}</div><b>${details.join(" · ")}</b>
 <p>${msg}</p>${!saved ? "<p>Storage unavailable. Progress lasts for this session.</p>" : ""}
 ${button(final ? "map" : "next", final ? "All holes" : "Next hole " + icon("next"), "primary")}
 <div class="row">${button("retry", icon("retry") + "Retry")}${button("home", "Title")}${!final ? button("map", "Holes") : ""}</div>`,
    "Hole " + num(index + 1) + " · " + c.hole.name,
    false,
  );
}
function back() {
  if (panel === "pause" || mode === "home") closePanel();
  else if (panel === "win") start(0, true);
  else if (mode === "win") start(0, true);
  else pause();
}
function restart() {
  start(index);
}
function full() {
  const r = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.();
  r?.catch(() => notify("Full screen unavailable"));
}
function hit(h: Hit) {
  view.effect(h, b);
  if (h === "rail") tone(360, 165, 0.11);
  if (h === "bounce") tone(173, 75, 0.16);
  if (h === "star") {
    chime([880, 1320, 1760]);
    score();
    notify("★  Star collected!", 1.2);
  }
  if (h === "cup")
    chime(
      shots === 1 ? [523, 659, 784, 1046, 1318, 1568] : [523, 659, 784, 1046],
    );
  if (h === "warp") tone(185, 1244, 0.41, 0.12);
  if (h === "fast") fast = true;
  if (h === "bumper") tone(327, 830, 0.27, 0.11, 0);
}
function fire() {
  if (mode !== "play" || panel || b.status !== "ready" || shot.power < 0.045)
    return;
  pressed.clear();
  notify("", 0);
  fast = false;
  origin = { ...b };
  shots++;
  score();
  launch(b, shot);
  guide();
  tone(600, 178, 0.12, 0.16, 0);
  if (shot.chip) tone(844, 319, 0.48, 0.034);
}
function nextTick() {
  if (b.status === "rolling") {
    const state = step(c, b, hit);
    if (state === "ready") {
      aim();
      if (fast) notify("Too fast! Try less power.");
    } else if (state === "lost") {
      wait = 0.76;
      notify("Off course · Try again", 1.35);
      tone(420, 64, 0.62);
    } else if (state === "sunk") {
      wait = 0.85;
      notify("", 0);
    }
  } else if (wait > 0) {
    wait -= dt;
    if (wait <= 0) {
      if (b.status === "lost") {
        b = { ...origin };
        score();
        tips();
        guide();
      } else if (b.status === "sunk") win();
    }
  }
}
function setShot(chip: boolean) {
  if (b.status !== "ready" || mode !== "play" || panel) return;
  if (pointer) resetInput();
  kind(chip);
  tone(chip ? 600 : 402, 490);
}
function bind() {
  $("#sound").onclick = toggleMute;
  $("#play").onclick = () => start(Math.max(0, resumeIndex()));
  $("#select").onclick = map;
  $("#closet").onclick = closet;
  $("#help").onclick = help;
  $("#pause").onclick = pause;
  $("#retry").onclick = restart;
  $("#full").hidden = !document.fullscreenEnabled;
  $("#full").onclick = full;
  $("#chip").onclick = () => setShot(true);
  $("#putt").onclick = () => setShot(false);
  dialog.oncancel = (e) => {
    e.preventDefault();
    back();
  };
  dialog.onclick = (e) => {
    const action = (e.target as Element).closest("button")?.dataset.action;
    if (!action) return;
    if (action === "resume") closePanel();
    if (action === "home") start(0, true);
    if (action === "map") map();
    if (action === "help") help();
    if (action === "back") back();
    if (action === "retry") restart();
    if (action === "next") start(index + 1);
    if (action === "sound") {
      toggleMute();
      pause();
    }
    if (action.startsWith("hole")) start(Number(action.slice(4)));
    if (action.startsWith("ball")) {
      book.style = Number(action.slice(4));
      save("style");
      view.ballStyle(book.style);
      closePanel();
      chime([659, 784]);
    }
  };
  window.addEventListener("pointerdown", unlock, { capture: true });
  document.addEventListener("click", (e) => {
    if (e.detail && e.target instanceof Element)
      e.target.closest("button")?.blur();
  });
  space.onpointerdown = (e) => {
    if (
      mode !== "play" ||
      panel ||
      pointer ||
      b.status !== "ready" ||
      e.button !== 0 ||
      !e.isPrimary
    )
      return;
    pressed.clear();
    usingKeys = false;
    tips();
    space.setPointerCapture(e.pointerId);
    pointer = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      previous: { ...shot },
    };
    drag.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`;
    move(e);
  };
  space.onpointermove = move;
  space.onpointerup = (e) => {
    if (pointer?.id !== e.pointerId) return;
    move(e);
    if (!active) {
      resetInput();
      return;
    }
    pointer = undefined;
    active = false;
    drag.style.display = "none";
    fire();
  };
  space.oncontextmenu = (e) => e.preventDefault();
  space.onpointercancel = space.onlostpointercapture = (e) => {
    if (pointer?.id === e.pointerId) resetInput();
  };
  window.addEventListener("keydown", keydown);
  window.addEventListener("keyup", (e) => {
    pressed.delete(e.code);
    fine = e.shiftKey;
  });
  window.addEventListener("resize", resize);
  const idle = () => {
    resetInput();
    if (mode === "play" && !panel) pause();
  };
  window.addEventListener("blur", idle);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) idle();
    last = performance.now();
  });
  space.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    idle();
  });
  space.addEventListener("webglcontextrestored", resize);
}
function move(e: PointerEvent) {
  if (!pointer || e.pointerId !== pointer.id) return;
  const x = e.clientX - pointer.x,
    y = e.clientY - pointer.y,
    d = Math.hypot(x, y);
  const length = Math.min(202, innerWidth * 0.343, innerHeight * 0.34);
  const dead = 10;
  active = d > dead;
  const line = $("#drag div");
  line.style.width = Math.min(d, length) + "px";
  line.style.transform = "rotate(" + Math.atan2(y, x) + "rad)";
  shot.power = active
    ? Math.min(1, 0.06 + (0.94 * (d - dead)) / (length - dead))
    : 0;
  shot.angle = view.direction(x, y);
  guide();
}
const dirs = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowDown",
  "ArrowUp",
  "KeyA",
  "KeyD",
  "KeyS",
  "KeyW",
];
let fine = false;
function steer(time: number) {
  const held = (i: number) =>
    Number(pressed.has(dirs[i]) || pressed.has(dirs[i + 4]));
  const dx = held(1) - held(0),
    dy = held(3) - held(2);
  if (!dx && !dy) return;
  const mult = fine ? 0.22 : 1;
  shot.angle +=
    dx *
    (time
      ? (keyTime < 0.14 ? 0.45 : keyTime < 0.53 ? 1.58 : 2.67) * time
      : 0.019) *
    mult;
  shot.power = Math.max(
    0.05,
    Math.min(
      1,
      shot.power +
        dy * (time ? (keyTime < 0.16 ? 0.21 : 0.63) * time : 0.01) * mult,
    ),
  );
  keyTime += time;
  guide();
}
function keydown(e: KeyboardEvent) {
  fine = e.shiftKey;
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (
    e.repeat &&
    (e.code === "Enter" || e.code === "Space" || e.code === "Escape")
  ) {
    e.preventDefault();
    return;
  }
  unlock();
  const k = e.code;
  if (panel) {
    if (k === "KeyP" && panel === "pause" && !e.repeat) closePanel();
    if (k === "KeyR" && (panel === "pause" || panel === "win") && !e.repeat)
      restart();
    if (k === "KeyM" && !e.repeat) {
      toggleMute();
      if (panel === "pause") pause();
    }
    if (dirs.includes(k)) {
      const buttons = Array.from(
        dialog.querySelectorAll<HTMLElement>("button:not(:disabled)"),
      );
      const idx = buttons.indexOf(document.activeElement as HTMLElement);
      const forward = ["ArrowRight", "ArrowDown", "KeyD", "KeyS"].includes(k);
      buttons[
        (idx + (forward ? 1 : -1) + buttons.length) % buttons.length
      ]?.focus();
      e.preventDefault();
    }
    return;
  }
  if (k === "KeyM" || k === "KeyF" || k === "KeyH") {
    if (!e.repeat) (k === "KeyM" ? toggleMute : k === "KeyF" ? full : help)();
    return;
  }
  if (
    (k === "Enter" || k === "Space") &&
    e.target instanceof HTMLElement &&
    e.target.matches("a,button") &&
    e.target.matches(":focus-visible")
  )
    return;
  if (mode === "home") {
    if ((k === "Enter" || k === "Space") && !e.repeat) {
      e.preventDefault();
      $("#play").click();
    }
    return;
  }
  if (k === "Escape" || k === "KeyP") {
    e.preventDefault();
    if (!e.repeat) {
      if (pointer) resetInput();
      else pause();
    }
    return;
  }
  if (k === "KeyR") {
    if (!e.repeat) restart();
    return;
  }
  if (pointer || b.status !== "ready") return;
  if (!dirs.includes(k) && !["KeyC", "Enter", "Space"].includes(k)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  if (!usingKeys) {
    usingKeys = true;
    tips();
  }
  if (k === "KeyC") setShot(!shot.chip);
  else if (k === "Enter" || k === "Space") fire();
  else {
    pressed.add(k);
    keyTime = 0;
    steer(0);
  }
}

function animate(now: number) {
  const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (!panel) {
    if (mode === "play") {
      if (b.status === "ready") steer(delta);
      acc += delta;
      while (acc >= dt && !panel) {
        nextTick();
        acc -= dt;
      }
    }
    if (timer > 0 && (timer -= delta) <= 0) notify("", 0);
    view.draw(b, delta);
  }
  requestAnimationFrame(animate);
}
try {
  view = new View(space, $<HTMLCanvasElement>("#sky"));
  if (book.style) view.ballStyle(book.style);
  mute();
  bind();
  if (!restoreHole()) start(0, true);
  document.fonts.ready.then(resize);
  requestAnimationFrame(animate);
} catch (e) {
  graphicsUnavailable();
  console.error(e);
}
