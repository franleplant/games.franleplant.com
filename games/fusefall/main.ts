import wasm from "./engine.wasm";
import { Engine, DASH_TICKS, FALL_TICK, WARNING_TICKS } from "./engine.ts";
import { View } from "./view.ts";
import { AudioDirector } from "./audio.ts";
import { controls } from "./controls.ts";
import { Trials } from "./rush-menu.ts";
import { connect, Prediction } from "./network.ts";
import {
  ceremony,
  champion,
  countdown,
  goal,
  makeCode,
  names,
  newScore,
  randomSeed,
  roomPattern,
  tally,
  type RoomStatus,
  type Score,
} from "./match.ts";
import { HZ, VOID, type Frame } from "./types.ts";
import {
  award,
  dialog,
  el,
  help,
  icon,
  labels,
  language,
  lobby,
  online,
  pause,
  perks,
  prize,
  record,
  records,
  results,
  save,
  setup,
  show,
  soundLabel,
  t,
  walkthrough,
} from "./menu.ts";

const module = new WebAssembly.Module(wasm);
const engine = new Engine(module);
const trials = new Trials();
const music = new AudioDirector();
const field = el("field") as HTMLCanvasElement;
const game = el("game");
const dash = el("dash"),
  bomb = el("bomb"),
  notice = el("notice"),
  skip = el("skip");
const marker = el("marker"),
  callout = el("callout");
const fine = matchMedia("(pointer:fine) and (min-width:760px)");
const keys = controls(() => active() && !dialog.open && frame.players[seat].alive, action);

let view: View | undefined, room: ReturnType<typeof connect> | undefined;
let prediction: Prediction | undefined;
let seat = 0,
  bots = 14,
  votes = 0,
  score = newScore();
let phase: "menu" | "countdown" | "play" | "break" | "results" = "menu";
let frame: Frame;
let last = performance.now(),
  debt = 0,
  remaining = 0,
  elapsed = 0,
  toastUntil = 0;
let speeding = false,
  lastCount = -1,
  lastStats = "",
  paused = false;
let displayed: { x: number; z: number }[] = [];
const active = () => phase === "countdown" || phase === "play";
const keyframe = () => performance.now();

labels();
music.mute(record.muted);
music.scene("menu");
el("fullscreen").hidden = !document.fullscreenEnabled;
for (let i = 0; i < 40; i++) {
  const spark = document.createElement("i");
  spark.style.cssText =
    "left:" +
    Math.random() * 100 +
    "%;top:" +
    Math.random() * 120 +
    "%;animation-duration:" +
    (6 + Math.random() * 9) +
    "s;animation-delay:-" +
    Math.random() * 12 +
    "s;scale:" +
    (0.4 + Math.random() * 0.8);
  el("embers").append(spark);
}

function resize() {
  if (!view || game.hidden) return;
  const css = getComputedStyle(game);
  const top = el("hud").getBoundingClientRect().bottom + (innerHeight <= 560 ? 16 : 7);
  const bottom = Math.max(
    parseFloat(css.getPropertyValue("--tray")),
    innerHeight > 560 ? innerHeight - el("stats").getBoundingClientRect().top + 10 : 0,
  );
  view.resize(field.clientWidth, field.clientHeight, top, bottom);
  dash.querySelector("b")!.textContent = fine.matches ? "Shift" : t("Dash", "Impulso");
  bomb.querySelector("b")!.textContent = fine.matches ? t("Space", "Espacio") : t("Bomb", "Bomba");
}
function graphics() {
  if (view) return true;
  try {
    view = new View(field);
    return true;
  } catch (error) {
    console.error(error);
    show(
      t("Graphics unavailable", "Gráficos no disponibles"),
      "<p>" +
        t(
          "Fusefall needs WebGL 2. Enable hardware acceleration and reload the page.",
          "Fusefall necesita WebGL 2. Activá la aceleración gráfica y recargá la página.",
        ) +
        "</p>",
    );
    return false;
  }
}
function clearRoom() {
  room?.close();
  room = prediction = undefined;
  votes = 0;
  if (location.search.includes("room=")) {
    const url = new URL(location.href);
    url.searchParams.delete("room");
    history.replaceState(null, "", url);
  }
}
function home() {
  clearRoom();
  dialog.close();
  phase = "menu";
  game.hidden = true;
  el("home").hidden = false;
  paused = false;
  keys.reset();
  music.scene("menu");
}
function play() {
  if (!graphics()) return;
  score = newScore();
  seat = record.hero;
  start(randomSeed(), 15 ^ (1 << seat));
}
function start(seed: number, botMask: number, course?: number) {
  dialog.close();
  el("home").hidden = true;
  game.hidden = false;
  bots = botMask;
  prediction = room ? new Prediction(module) : undefined;
  if (course !== undefined) trials.start(engine, course);
  else engine.reset(seed, bots, room ? 1 : record.level);
  frame = engine.read();
  displayed = frame.players.map((p) => ({ x: p.x, z: p.z }));
  phase = "countdown";
  lastCount = -1;
  lastStats = "";
  remaining = frame.rush ? 1500 : countdown;
  debt = elapsed = toastUntil = 0;
  speeding = paused = false;
  skip.hidden = notice.hidden = true;
  keys.reset();
  marker.className = "p" + seat;
  marker.hidden = false;
  game.classList.remove("celebration");
  callout.hidden = false;
  music.scene("play");
  setBoard();
  resize();
  last = keyframe();
  count();
  render(0);
}
function count() {
  const n = Math.max(0, Math.ceil(remaining / (frame.rush ? 500 : 800)));
  if (lastCount === n) return;
  lastCount = n;
  const title = frame.rush
    ? trials.name(frame)
    : t("Round ", "Ronda ") + score.round + " · " + names[seat];
  callout.innerHTML = n ? "<small>" + title + "</small>" + n : t("GO!", "¡YA!");
  music.cue(n ? "count" : "go");
}
function setBoard() {
  if (frame.rush) {
    trials.board(engine, frame);
    hud();
    return;
  }
  const badge = (i: number) =>
    '<div id="player' +
    i +
    '" class="token p' +
    i +
    (i === seat ? " mine" : "") +
    '"><i class="face"></i><span>' +
    (i === seat ? t("You", "Vos") : names[i]) +
    '</span><div class="stars">' +
    [0, 1]
      .map((k) => '<b class="' + (score.wins[i] > k ? "lit" : "") + '">' + icon("crown") + "</b>")
      .join("") +
    "</div></div>";
  el("scoreboard").innerHTML =
    badge(0) +
    badge(1) +
    '<div class="clock"><small>' +
    t("Round ", "Ronda ") +
    score.round +
    '</small><div id="clock"></div></div>' +
    badge(2) +
    badge(3);
  hud();
}
function time(total: number) {
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
function hud() {
  const me = frame.players[seat];
  if (frame.rush) trials.hud(engine, frame);
  else {
    const seconds = Math.ceil((FALL_TICK - frame.tick) / HZ);
    const clock = el("clock"),
      label = seconds > 0 ? time(seconds) : t("FALL", "¡OJO!");
    if (clock.textContent !== label) clock.textContent = label;
    clock.parentElement!.classList.toggle("warn", seconds <= 10);
    frame.players.forEach((p, i) => el("player" + i).classList.toggle("out", !p.alive));
  }
  const free = me.stock - frame.bombs.filter((b) => b.owner === seat).length;
  const data = [me.range, free + "/" + me.stock, me.speed + 1, me.shield ? 1 : 0];
  if (lastStats !== data.join()) {
    lastStats = data.join();
    el("stats").innerHTML = data
      .map(
        (n, i) =>
          '<div class="stat" aria-label="' + perks()[i] + " " + n + '">' + prize(i) + n + "</div>",
      )
      .join("");
    bomb.classList.toggle("empty", !free);
  }
  dash.style.setProperty("--charge", 100 * (1 - me.dash / DASH_TICKS) + "%");
  const hide = !me.alive || phase === "break";
  el("skills").hidden = el("stick").hidden = hide;
  skip.hidden = !hide || !!room || !!frame.rush || phase !== "play" || speeding;
}
function toast(message: string, length = 1500) {
  notice.textContent = message;
  notice.hidden = false;
  toastUntil = elapsed + length;
}
function update(next: Frame) {
  const prev = frame;
  frame = next;
  const me = next.players[seat],
    old = prev.players[seat];
  if (
    next.bombs.some((b) => b.owner === seat && !prev.bombs.some((before) => before.cell === b.cell))
  )
    music.cue("plant");
  if (next.fire.some((n, i) => n > prev.fire[i])) music.cue("blast");
  if (next.tiles.some((v, i) => v === VOID && v !== prev.tiles[i])) music.cue("fall");
  if (me.dashing && !old.dashing) music.cue("dash");
  if (me.invulnerable > old.invulnerable) music.cue("shield");
  if (next.rush) {
    if (next.stars > prev.stars) {
      music.cue("pickup");
      toast(trials.split(engine, next), 930);
    }
    const urgent = engine.rushLimit(next.rush - 1) - HZ * 5;
    if (next.tick >= urgent && prev.tick < urgent) music.scene("danger");
  } else if (next.tick >= FALL_TICK - WARNING_TICKS && prev.tick < FALL_TICK - WARNING_TICKS) {
    music.scene("danger");
    toast(t("The edge is falling!", "¡Se cae el borde!"), 2500);
  }
  const index = [
    me.range > old.range,
    me.stock > old.stock,
    me.speed > old.speed,
    me.shield && !old.shield,
  ].indexOf(true);
  if (index >= 0) {
    music.cue("pickup");
    toast("+ " + perks()[index], 1100);
  }
  if (next.players.some((p, i) => !p.alive && prev.players[i].alive)) music.cue("ko");
  if (me.kills > old.kills && me.alive) toast(names[seat] + " · " + me.kills + " KO", 1200);
  if (!frame.rush && old.alive && !me.alive) {
    keys.reset();
    if (room) toast(t("Knocked out · Spectating", "Eliminado · Espectador"), 2800);
    else {
      notice.hidden = true;
      skip.innerHTML = icon("dashIcon") + t("Out · Skip to result", "Fuera · Ver resultado");
    }
  }
  hud();
}
function endRound(result: Score, winner: number) {
  // The server can finish a round while the online match menu is open.
  dialog.close();
  phase = "break";
  score = result;
  remaining = ceremony;
  if (frame.rush) {
    trials.finish(engine, frame);
    remaining = winner === 0 ? 2550 : 880;
  }
  elapsed = 0;
  marker.hidden = notice.hidden = skip.hidden = true;
  callout.hidden = true;
  keys.reset();
  music.scene("silent");
  music.cue(
    frame.rush
      ? winner === 0
        ? "crown"
        : "loss"
      : winner < 0
        ? "draw"
        : winner === seat
          ? "win"
          : "loss",
  );
  setBoard();
}
function banner() {
  if (frame.rush && frame.winner < 0) return;
  game.classList.toggle("celebration", frame.winner >= 0);
  callout.hidden = false;
  if (frame.rush) {
    callout.innerHTML = "<small>" + trials.name(frame) + "</small>" + t("All five!", "¡Las cinco!");
    return;
  }
  callout.innerHTML =
    "<small>" +
    t("Round ", "Ronda ") +
    score.round +
    "</small>" +
    (frame.winner < 0
      ? t("Draw", "Empate")
      : frame.winner === seat
        ? t("Round won!", "¡Ganaste!")
        : names[frame.winner] + t(" wins", " ganó"));
}
function podium(present = 1) {
  if (phase !== "results") {
    award(score, seat, !room);
    phase = "results";
    music.scene("menu");
    if (score.wins[seat] === goal) music.cue("crown");
  }
  results(score, seat, !!room, votes, present);
}
function nextRound() {
  if (frame.rush) {
    phase = "results";
    music.scene("menu");
    trials.results(engine, frame);
  } else if (champion(engine, score) >= 0) podium();
  else {
    score.round++;
    start(randomSeed(), bots);
  }
}

function hostMessage(m: RoomStatus) {
  switch (m.phase) {
    case "error":
      home();
      online(m.reason);
      break;
    case "lobby":
      seat = m.seat;
      votes = m.ready;
      lobby(room!.code, seat, m.present, m.ready);
      break;
    case "round":
      if (m.round === 1) score = newScore();
      score.round = m.round;
      start(m.seed, m.bots);
      break;
    case "break":
      endRound(m.score, m.winner);
      break;
    case "results":
      score = m.score;
      votes = m.ready;
      podium(m.present);
      break;
  }
}
function join(code: string, create = false) {
  if (!roomPattern.test(code)) {
    online("invalid");
    return;
  }
  if (!graphics()) return;
  show(t("Connecting…", "Conectando…"), "<p>" + code + "</p>");
  room = connect(code, create, hostMessage, (packet) => {
    if (!active() || !prediction) return;
    if (phase === "countdown") {
      remaining = 0;
      count();
      phase = "play";
      elapsed = 0;
    }
    const connected = packet[0] & 15;
    if (bots !== connected) toast(t("A bot took over", "Entró un bot"));
    bots = connected;
    update(prediction.commit(engine, seat, packet, keyframe()));
  });
}
async function copy() {
  const url = new URL(location.href);
  url.searchParams.set("room", room!.code);
  url.searchParams.delete("lang");
  try {
    await navigator.clipboard.writeText(url.href);
    const target = dialog.querySelector('[data-id="copy"]');
    if (target) target.textContent = t("Link copied!", "¡Enlace copiado!");
  } catch {
    const invite = el("invite");
    if (invite) {
      invite.textContent = url.href;
      invite.style.cssText = "font:700 16px Barlow;letter-spacing:0;overflow-wrap:anywhere";
      getSelection()?.selectAllChildren(invite);
    }
  }
}
function resume() {
  dialog.close();
  paused = false;
  const urgent = frame.rush ? engine.rushLimit(frame.rush - 1) - HZ * 5 : FALL_TICK - WARNING_TICKS;
  music.scene(frame.tick >= urgent ? "danger" : "play");
  last = keyframe();
}
function action(id: string) {
  if (id === "mute") {
    record.muted = !record.muted;
    music.mute(record.muted);
    soundLabel();
    save();
    return;
  }
  if (id === "full") {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
    return;
  }
  if (id === "enter") {
    if (!dialog.open && !skip.hidden && phase === "play") {
      action("skip");
      return;
    }
    if (dialog.open) (dialog.querySelector(".primary") as HTMLButtonElement | null)?.click();
    else if (phase === "menu") action("solo");
    return;
  }
  if (id === "pause" && dialog.open) id = "close";
  if (id === "close") {
    const video = dialog.querySelector("video");
    if (video) {
      video.pause();
      music.scene("menu");
      help();
      dialog.querySelector<HTMLElement>('[data-id="watch"]')?.focus();
    } else if (active()) resume();
    else home();
    return;
  }
  if (/^course[0-2]$/.test(id)) {
    if (!graphics()) return;
    score = newScore();
    seat = 0;
    start(0, 0, Number(id.at(-1)));
    return;
  }
  if (id.startsWith("hero") || id.startsWith("level")) {
    if (id.startsWith("hero")) record.hero = Number(id.at(-1));
    else record.level = Number(id.at(-1));
    save();
    setup();
    (dialog.querySelector('[data-id="' + id + '"]') as HTMLElement)?.focus({ preventScroll: true });
    return;
  }
  switch (id) {
    case "lang":
      language();
      break;
    case "help":
      help();
      break;
    case "watch":
      music.scene("silent");
      walkthrough(true);
      break;
    case "toggle-video": {
      const video = dialog.querySelector("video")!;
      if (video.paused) void video.play().catch(() => {});
      else video.pause();
      break;
    }
    case "records":
      records();
      break;
    case "solo":
      setup();
      break;
    case "rush":
      home();
      trials.choose(engine);
      break;
    case "ghost":
      trials.toggle(engine);
      break;
    case "retry-rush":
      if (!room && !game.hidden && frame.rush) action("restart");
      break;
    case "online":
      online();
      break;
    case "create":
      join(makeCode(), true);
      break;
    case "vote":
      room?.ready(!(votes & (1 << seat)));
      break;
    case "copy":
      void copy();
      break;
    case "home":
      home();
      break;
    case "start":
    case "restart":
      if (id === "restart" && frame.rush) action("course" + (frame.rush - 1));
      else play();
      break;
    case "pause":
      if (!active()) return;
      keys.reset();
      if (!room) {
        paused = true;
        music.scene("silent");
      }
      pause(!!room, frame.rush ? trials.hint(frame) : undefined);
      break;
    case "skip":
      speeding = true;
      skip.hidden = true;
      notice.hidden = true;
      break;
  }
}
function render(dt: number) {
  const rendered = prediction?.render(engine, frame, seat, keyframe()) ?? frame;
  const players = rendered.players.map((p, i) => {
    const pos = displayed[i];
    const alpha = 1 - Math.exp(-dt * (i === seat ? 55 : room ? 23 : 38));
    pos.x += (p.x - pos.x) * alpha;
    pos.z += (p.z - pos.z) * alpha;
    return { ...p, ...pos };
  });
  view!.draw(
    { ...rendered, players },
    seat,
    dt,
    score.round,
    frame.rush ? trials.ghost(engine) : undefined,
  );
  const me = players[seat];
  marker.hidden = !me.alive || !active();
  if (!marker.hidden) {
    const pt = view!.project(me.x, me.z, 1.23);
    const inset = frame.tick > 75 ? 9 : 24;
    marker.style.left = Math.min(innerWidth - inset, Math.max(inset, pt.x)) + "px";
    marker.style.top = pt.y - 6 + "px";
    marker.classList.toggle("compact", frame.tick > 75);
  }
}
function animate(now: number) {
  const dt = Math.max(0, Math.min(200, now - last));
  let playTime = dt;
  last = now;
  if (paused || phase === "menu" || phase === "results") return;
  elapsed += dt;
  if (elapsed >= toastUntil) notice.hidden = true;
  if (phase === "countdown") {
    remaining -= dt;
    count();
    if (remaining <= 0 && !room) {
      // Only the part of this frame after GO belongs to the race clock.
      playTime = -remaining;
      phase = "play";
      elapsed = playTime;
    }
  }
  if (phase === "play") {
    if (elapsed > 520) callout.hidden = true;
    if (room) {
      const locked = prediction!.turnLocked(frame.players[seat], now);
      const packet = prediction!.change(keys.read(locked), now);
      if (packet) room.send(packet);
    } else {
      debt += playTime * HZ * (speeding ? 18 : 1);
      const inputs = [0, 0, 0, 0];
      if (debt >= 1000) {
        inputs[seat] = keys.read(frame.players[seat].dashing);
        while (debt >= 1000) {
          engine.step(inputs);
          inputs[seat] &= 15;
          debt -= 1000;
        }
        update(engine.read());
        if (frame.winner !== -2) endRound(frame.rush ? score : tally(engine, score), frame.winner);
      }
    }
  } else if (phase === "break") {
    remaining -= dt;
    if (elapsed > 650 && callout.hidden) banner();
    if (!room && remaining <= 0) nextRound();
  }
  render(dt / 1000);
}
function loop(now: number) {
  keys.poll(now);
  animate(now);
  requestAnimationFrame(loop);
}
addEventListener("resize", resize);
addEventListener("pointerdown", () => music.unlock(), { passive: true });
addEventListener("keydown", () => music.unlock());
addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>("button[data-id]");
  if (!button) return;
  music.unlock();
  if (button.dataset.id !== "mute") music.cue("choose");
  action(button.dataset.id!);
});
addEventListener("submit", (e) => {
  e.preventDefault();
  join((el("code") as HTMLInputElement).value.trim().toUpperCase());
});
dialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  action("close");
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.reset();
    if (!room && active() && !paused) action("pause");
  }
});
field.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  home();
  show(
    t("Graphics interrupted", "Gráficos interrumpidos"),
    "<p>" +
      t("Reload to restore the garden.", "Recargá para restaurar el jardín.") +
      '</p><a class="primary" href="./">' +
      t("Reload", "Recargar") +
      "</a>",
    false,
  );
});
const url = new URL(location.href);
const invite = url.searchParams.get("room");
if (url.searchParams.has("rush")) {
  url.searchParams.delete("rush");
  history.replaceState(null, "", url);
  if (!invite) action("rush");
} else if (url.searchParams.has("watch")) {
  url.searchParams.delete("watch");
  history.replaceState(null, "", url);
  if (!invite) {
    music.scene("silent");
    walkthrough(false);
  }
}
if (invite) join(invite.toUpperCase());
requestAnimationFrame(loop);
