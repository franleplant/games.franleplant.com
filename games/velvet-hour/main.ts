import { checkpoint } from "../../src/checkpoint.ts";
import {
  apply,
  begin,
  exposure,
  kits,
  names,
  post,
  routes,
  scene,
  type Action,
  type Board,
  type Scene,
} from "./engine.ts";
import { jobs } from "./jobs.ts";
import { fresh, restore, rewind, type Save } from "./progress.ts";
import { Music } from "./music.ts";
import { View } from "./view.ts";
import {
  ability,
  brief,
  button,
  finale,
  help,
  home,
  icon,
  journal,
  outlook,
  panel,
  planLabel,
  primary,
  result,
  tools,
} from "./ui.ts";

function get<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}
const canvas = get<HTMLCanvasElement>("stage"),
  view = new View(canvas),
  music = new Music();
const page = get("scene"),
  shade = get("shade"),
  game = get("game"),
  notice = get("toast"),
  hint = get("status");
let slot: Save | undefined;
const mark = checkpoint<Save>("velvet-hour", () => slot);
const loaded = restore(mark.initial);
slot = loaded?.save;
let save = slot ?? fresh(),
  history: Board[] = loaded?.history ?? [];
let s: Scene, b: Board, plan: Board | undefined;
let inTitle = true,
  playing = false,
  targeting = false,
  preview = false,
  hover = -1,
  confirm = -1;
let modal = "",
  timer = 0;
const soundKey = "velvet-hour:mute";
try {
  music.muted = localStorage.getItem(soundKey) === "1";
} catch {}
function sound() {
  get("audio").innerHTML = icon(music.muted ? "silent" : "sound");
  get("audio").setAttribute(
    "aria-label",
    music.muted ? "Sound off" : "Sound on",
  );
}
function store() {
  slot = save;
  mark.save();
}
function current() {
  s = scene(save);
  if (!history.length) history = [begin(s)];
  b = history[history.length - 1];
}
function show() {
  clear();
  const index = save.jobs.length,
    done = index === jobs.length;
  if (!done) current();
  music.chapter = index;
  music.heat = !done && !save.brief ? Math.min(1, b.alarm / s.limit + 0.12) : 0;
  playing = !inTitle && !done && !save.brief && !b.won && b.alarm < s.limit;
  const captured = !inTitle && !done && !save.brief && b.alarm >= s.limit;
  const visible = playing || captured;
  game.hidden = !visible;
  page.hidden = visible;
  get("cover").hidden = !inTitle;
  get("backdrop").hidden = inTitle || visible;
  get("menu").hidden = inTitle;
  get("journal").hidden = inTitle;
  document.body.className = inTitle ? "title" : visible ? "board" : "story";
  if (visible) {
    controls();
    if (captured) open("caught");
    return;
  }
  const pic = Math.min(7, index);
  get("backdrop").firstElementChild!.setAttribute(
    "style",
    "background-position:" +
      (pic % 2) * 100 +
      "% " +
      (Math.floor(pic / 2) * 100) / 3 +
      "%",
  );
  page.innerHTML = inTitle
    ? home(slot)
    : done
      ? finale(save)
      : save.brief
        ? brief(save)
        : result(s, b);
  page.scrollTop = 0;
}
function toast(text: string, warn = false) {
  notice.className = warn ? "show alert" : "show";
  notice.textContent = text;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    notice.className = "";
  }, 2320);
}
function clear() {
  hover = confirm = -1;
  plan = undefined;
  preview = targeting = false;
  clearTimeout(timer);
  notice.className = "";
  closeModal();
}
function controls() {
  get("panel").innerHTML = panel(s, b, save.who, targeting, history.length > 1);
  get("tools").innerHTML = tools(preview, view.zoom > 1);
  status();
}
function status() {
  if (!playing) return;
  const who = save.who;
  plan =
    !preview && hover >= 0
      ? apply(s, b, { kind: targeting ? "skill" : "move", who, dest: hover })
      : undefined;
  get("panel").querySelector(".forecast")!.innerHTML = outlook(
    s,
    plan ?? b,
    !!plan,
  );
  const at = b.guards.findIndex((_, i) => post(s, b, i).at === hover);
  const standing = b.crew.indexOf(hover);
  const code = s.tile[hover];
  let label = "";
  if (preview)
    label =
      "Next patrol · Red shows where the watch will look. Choose Now to return.";
  else if (confirm === hover && confirm >= 0)
    label = "Danger · Confirm again to take one alarm.";
  else if (plan) label = planLabel(b, plan, who, targeting);
  else if (targeting)
    label =
      ability(s, who) +
      (who === 1 ? " Select a guard or gate." : " Pick a tile.");
  else if (at >= 0)
    label =
      (s.level.guards[at].captain ? "Captain" : "Watchman") +
      " · Red shows this guard’s sight. Snare shuts it down.";
  else if (code === "*" && !b.taken.includes(hover))
    label =
      s.index === 6 && hover === s.targets[0]
        ? "The clockwork heart · Step onto this tile to steal it."
        : "Gold star · Walk onto it to take the prize.";
  else if (code === ">")
    label = "Getaway · Leave a thief here once you have all the stars.";
  else if (code === "$" && !b.letter)
    label = "Hidden letter · Collect it to unlock new tools.";
  else if (code === "+" && !b.door)
    label = "Key · Walk here to open all gates.";
  else if (code === "|" && !b.door)
    label = "Locked gate · Find the key or use Teo’s Snare.";
  else if (code === "-") label = "Velvet · Stand here to hide from the watch.";
  else if (code === "!")
    label = "Copper plate · Flares on alternate beats. Avoid it while orange.";
  else if (standing >= 0 && standing !== who)
    label =
      "Select " +
      names[standing] +
      " · " +
      b.energy[standing] +
      " actions left.";
  else if (b.energy.every((e) => e === 0))
    label = "No actions left · End beat to refresh the crew.";
  else if (s.index === 0 && save.actions.length === 0)
    label =
      "Select Teo, choose Snare, then tap the watchman to disable his gaze.";
  else if (
    s.index === 0 &&
    b.guards[0].stunned &&
    b.taken.length === 0 &&
    b.energy[0] === 2
  )
    label = "Pick Nico. Veil lets her leap four tiles toward the star.";
  else if (b.taken.length === s.targets.length)
    label = "Get any thief to the blue boat.";
  else if (!b.energy[who]) label = "Pick another thief or end the beat.";
  else
    label =
      "Hold or hover to preview a move. Orange dots mark the next patrol.";
  hint.textContent = label;
}
function open(name: string) {
  modal = name;
  const actions = button("resume", "Back");
  let body = "";
  if (name === "help") body = help() + actions;
  if (name === "journal") body = journal(save) + actions;
  if (name === "menu")
    body =
      '<h2>The Velvet Hour</h2><p>Progress saves after every action in this browser when storage is available.</p><div class="stack">' +
      primary("resume", "Resume") +
      button("journal", "Casebook") +
      button("help", "How to play") +
      (playing ? button("retry", "Retry heist") : "") +
      (save.gentle ? "" : button("mode", "Story mode")) +
      button("home", "Title screen") +
      "</div>";
  if (name === "retry")
    body =
      "<h2>Retry this heist?</h2><p>Reset this board and its moves. Keep every previous heist.</p>" +
      primary("reset", "Retry") +
      actions;
  if (name === "new")
    body =
      "<h2>Begin again?</h2><p>This replaces the campaign saved in this browser.</p>" +
      primary("standard", "Standard") +
      button("story", "Story mode") +
      actions;
  if (name.startsWith("revisit")) {
    const index = Number(name.slice(7));
    body =
      "<h2>Replay " +
      jobs[index].title +
      "?</h2><p>This replaces the saved campaign from this heist onward. Keep earlier choices, trust and letters.</p>" +
      primary("rewind", "Replay heist") +
      button("journal", "Cancel");
  }
  if (name === "mode")
    body =
      "<h2>Story mode</h2><p>Choose nine alarm marks instead of four. All seven heists and every ending remain available. This lasts until the end of the campaign.</p>" +
      primary("story", "Use story mode") +
      actions;
  if (name === "caught")
    body =
      "<h2>Caught by the watch</h2><p>Red tiles raise the alarm. Use Next to check the coming patrol, then move your crew out of danger.</p>" +
      primary("undo", "Undo last action") +
      button("reset", "Retry heist") +
      (!save.gentle ? button("story", "Story mode") : "") +
      button("home", "Title screen");
  if (name === "end")
    body =
      "<h2>In plain sight</h2><p>" +
      exposure(s, b)
        .map((i) => names[i])
        .join(", ") +
      " will raise the alarm next beat. You can undo this patrol.</p>" +
      primary("advance", "End beat") +
      actions;
  shade.hidden = false;
  shade.innerHTML =
    '<div class="dialog" role="dialog" aria-modal="true">' +
    (name === "caught" ? "" : button("resume", "×", "close", false, "Close")) +
    body +
    "</div>";
  shade.querySelector("button")?.focus({ preventScroll: true });
  if (name !== "caught") shade.querySelector("div")!.scrollTop = 0;
}
function closeModal() {
  modal = "";
  shade.hidden = true;
  shade.innerHTML = "";
}
function pick(i: number) {
  if (i < 0 || i >= b.crew.length) return;
  clear();
  save.who = i;
  controls();
  store();
}
function perform(a: Action) {
  const old = b,
    next = apply(s, b, a);
  if (!next) return;
  const path =
    "dest" in a
      ? routes(s, b, a.who, a.kind === "skill").get(a.dest)!.path
      : [];
  view.animate(b, a, path);
  b = next;
  save.actions.push(a);
  history.push(b);
  if (a.kind === "end") save.who = 0;
  if (!b.energy[save.who] && b.energy.some((v) => v > 0))
    save.who = b.energy.findIndex((v) => v > 0);
  store();
  show();
  if (b.won) music.play("escape");
  else if (b.alarm > old.alarm) {
    music.play("alarm");
    toast("Spotted   +" + (b.alarm - old.alarm) + " alarm", true);
  } else if (b.taken.length !== old.taken.length) {
    music.play("star");
    toast("Prize secured   " + b.taken.length + " / " + s.targets.length);
  } else if (b.letter && !old.letter) {
    music.play("star");
    toast("Letter recovered");
  } else if (b.door && !old.door) {
    music.play("star");
    toast("All gates open");
  } else if (a.kind === "skill" || a.kind === "kit") {
    music.play("veil");
    toast(
      a.kind === "kit"
        ? kits[s.kit].name
        : ["Veiled", "Watch disabled", "Aria"][a.who],
    );
  } else if (a.kind === "end") {
    music.play("bell");
    toast("Beat " + b.beat);
  } else music.play("step");
}
function dest(i: number) {
  if (!playing || modal || i < 0) return;
  if (preview) {
    preview = false;
    hover = -1;
    controls();
    return;
  }
  const who = save.who;
  if (!targeting && b.crew.includes(i)) {
    pick(b.crew.indexOf(i));
    return;
  }
  const route = routes(s, b, who, targeting).get(i);
  hover = i;
  if (!route) {
    confirm = -1;
    status();
    if (!b.guards.some((_, j) => post(s, b, j).at === i))
      toast(
        targeting
          ? "Choose a highlighted target"
          : b.energy[who]
            ? "Out of reach. Move closer."
            : "No actions left. End beat.",
      );
    return;
  }
  if (route.risk && confirm !== i) {
    confirm = i;
    status();
    toast("Risk +1 alarm · Confirm again", true);
    return;
  }
  perform({ kind: targeting ? "skill" : "move", who, dest: i });
}
function action(id: string) {
  if (!id) return;
  if (id === "audio") {
    music.muted = !music.muted;
    try {
      localStorage.setItem(soundKey, music.muted ? "1" : "0");
    } catch {}
    sound();
    if (music.muted) music.stop();
    else music.play("star");
    return;
  }
  music.play("tap");
  if (
    ["menu", "journal", "help", "new", "retry", "mode"].includes(id) ||
    id.startsWith("revisit")
  ) {
    open(id);
    return;
  }
  if (id === "resume") {
    closeModal();
    return;
  }
  if (id === "home") {
    inTitle = true;
    show();
    return;
  }
  if (id === "rewind" && modal.startsWith("revisit")) {
    const next = rewind(save, Number(modal.slice(7)));
    if (!next) return;
    save = next;
    history = [];
    view.stop();
    store();
    show();
    return;
  }
  if (id === "standard" || id === "story" || id === "go") {
    if (modal === "new") {
      save = fresh(id === "story");
      history = [];
    } else if (id === "story") save.gentle = true;
    inTitle = false;
    view.centre();
    store();
    show();
    return;
  }
  if (id.startsWith("kit") && id.length === 4) {
    if (save.actions.some((a) => a.kind === "kit")) return;
    save.kit = Number(id.at(-1));
    store();
    if (save.jobs.length < jobs.length) current();
    if (playing) controls();
    else show();
    open("journal");
    return;
  }
  if (id === "start" || id === "reset") {
    save.brief = false;
    history = [];
    save.actions = [];
    save.who = save.jobs.length === 0 ? 1 : 0;
    view.stop();
    view.centre();
    store();
    show();
    music.play("bell");
    return;
  }
  if (id === "undo") {
    if (history.length < 2) return;
    const a = save.actions.pop()!;
    history.pop();
    if ("who" in a) save.who = a.who;
    view.stop();
    store();
    show();
    music.play("undo");
    return;
  }
  if (id.startsWith("side")) {
    save.jobs.push({
      alarm: b.alarm,
      letter: b.letter,
      beat: b.beat,
      side: Number(id.at(-1)),
    });
    save.actions = [];
    history = [];
    save.brief = true;
    save.who = 0;
    view.stop();
    store();
    show();
    return;
  }
  if (id === "again" || id.startsWith("verdict")) {
    save.ending = id === "again" ? -1 : Number(id.at(-1));
    store();
    show();
    music.play("escape");
    return;
  }
  if (!playing) return;
  if (id.startsWith("crew")) pick(Number(id.at(-1)));
  if (id === "skill") {
    const who = save.who;
    if (b.cooldown[who] || !b.energy[who]) return;
    if (!targeting && routes(s, b, who, true).size === 0) {
      toast("No target in range");
      return;
    }
    preview = false;
    hover = confirm = -1;
    targeting = !targeting;
    controls();
  }
  if (id === "look") {
    hover = confirm = -1;
    targeting = false;
    preview = !preview;
    controls();
  }
  if (id === "zoom") {
    view.toggleZoom(s, b.crew[save.who]);
    controls();
  }
  if (id === "kit") perform({ kind: "kit", who: save.who });
  if (id === "end" && exposure(s, b).length) open("end");
  else if (id === "end" || id === "advance") perform({ kind: "end" });
}
document.addEventListener("click", (ev) => {
  const target = ev.target as HTMLElement;
  if (target === shade && modal !== "caught") {
    closeModal();
    return;
  }
  const btn = target.closest<HTMLButtonElement>("button[data-act]");
  if (btn && (!modal || shade.contains(btn))) action(btn.dataset.act!);
});
let drag: { x: number; y: number; moving: boolean; start: number } | undefined;
canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
canvas.addEventListener("pointerdown", (ev) => {
  if (!ev.isPrimary || ev.button !== 0 || !playing || modal) return;
  music.unlock();
  canvas.setPointerCapture(ev.pointerId);
  drag = { x: ev.clientX, y: ev.clientY, moving: false, start: ev.timeStamp };
  hover = view.hit(s, b, ev.clientX, ev.clientY, targeting);
  status();
});
canvas.addEventListener("pointermove", (ev) => {
  if (!ev.isPrimary || !playing || modal) return;
  if (drag && view.zoom > 1) {
    const dx = ev.clientX - drag.x,
      dy = ev.clientY - drag.y;
    if (drag.moving || Math.abs(dx) + Math.abs(dy) > 5) {
      if (!drag.moving) {
        hover = confirm = -1;
        status();
      }
      view.pan(dx, dy);
      drag = { ...drag, x: ev.clientX, y: ev.clientY, moving: true };
    }
    return;
  }
  const tile = view.hit(s, b, ev.clientX, ev.clientY, targeting);
  if (tile !== hover) {
    hover = tile;
    status();
  }
});
canvas.addEventListener("pointerup", (ev) => {
  if (!ev.isPrimary) return;
  const click =
    drag &&
    !drag.moving &&
    (ev.pointerType === "mouse" || ev.timeStamp - drag.start < 350);
  drag = undefined;
  if (playing && click) dest(view.hit(s, b, ev.clientX, ev.clientY, targeting));
});
canvas.addEventListener("pointercancel", (ev) => {
  if (ev.isPrimary) drag = undefined;
});
canvas.addEventListener("pointerleave", (ev) => {
  if (ev.pointerType === "mouse" && playing && confirm < 0) {
    hover = -1;
    status();
  }
});
window.addEventListener("keydown", (ev) => {
  if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const key = ev.key.toLowerCase();
  if (
    ev.repeat &&
    ![
      "arrowup",
      "arrowleft",
      "arrowright",
      "arrowdown",
      "w",
      "a",
      "s",
      "d",
    ].includes(key)
  )
    return;
  if (key === "escape" || key === "p") {
    ev.preventDefault();
    if (modal) {
      if (modal !== "caught") closeModal();
    } else if (playing && (preview || targeting)) pick(save.who);
    else if (!inTitle) open("menu");
    return;
  }
  if (key === "m") {
    action("audio");
    return;
  }
  if (modal) {
    if (key === "z" && modal === "caught") action("undo");
    if (key === "e" && modal === "end") action("advance");
    if (key === "j" && modal === "journal") closeModal();
    if (key === "tab") {
      const nodes = Array.from(
        shade.querySelectorAll<HTMLElement>("button:not(:disabled), summary"),
      );
      if (ev.shiftKey && document.activeElement === nodes[0]) {
        ev.preventDefault();
        nodes.at(-1)?.focus();
      }
      if (!ev.shiftKey && document.activeElement === nodes.at(-1)) {
        ev.preventDefault();
        nodes[0].focus();
      }
    }
    return;
  }
  if (key === "j" && !inTitle) {
    open("journal");
    return;
  }
  if (
    (key === "enter" || key === " ") &&
    (ev.target as HTMLElement).closest("button,a,summary")
  )
    return;
  if (!playing) {
    if (key === "enter" || key === " ") {
      ev.preventDefault();
      page.querySelector<HTMLButtonElement>(".primary")?.click();
    }
    return;
  }
  const dirs: Record<string, [number, number]> = {
    arrowup: [0, -1],
    w: [0, -1],
    arrowdown: [0, 1],
    s: [0, 1],
    arrowleft: [-1, 0],
    a: [-1, 0],
    arrowright: [1, 0],
    d: [1, 0],
  };
  if (dirs[key]) {
    ev.preventDefault();
    (document.activeElement as HTMLElement)?.blur();
    const [x, y] = dirs[key],
      i = hover < 0 ? b.crew[save.who] : hover;
    const clamp = (v: number) => Math.min(s.size - 1, Math.max(0, v));
    hover =
      clamp((i % s.size) + x) + s.size * clamp(Math.floor(i / s.size) + y);
    confirm = -1;
    status();
    return;
  }
  if (key === "enter" || key === " ") {
    ev.preventDefault();
    dest(hover);
    return;
  }
  const shortcuts: Record<string, string> = {
    "1": "crew0",
    "2": "crew1",
    "3": "crew2",
    q: "skill",
    r: "kit",
    f: "look",
    e: "end",
    z: "undo",
  };
  if (shortcuts[key]) {
    ev.preventDefault();
    action(shortcuts[key]);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) music.stop();
  else music.unlock();
});
let last = 0;
function frame(now: number) {
  music.tick();
  if (!game.hidden && now - last > 1000 / 60 - 1) {
    view.draw(s, b, save.who, targeting, hover, preview, now, plan);
    last = now;
  }
  requestAnimationFrame(frame);
}
sound();
show();
requestAnimationFrame(frame);
