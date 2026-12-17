import { checkpoint, fits } from "../../src/checkpoint.ts";
import { Score } from "./audio.ts";
import { Voyage, blank, clamp, loadSave, wrap, type Save, travelTime } from "./game.ts";
import { renderer } from "./render.ts";
import { chapters, roman, notes, distance, routes, type Prop } from "./world.ts";
import { endings } from "./story.ts";

const el = (id: string) => document.getElementById(id)!;
const canvas = document.querySelector("canvas")!;
const start = el("start") as HTMLButtonElement,
  overlay = el("overlay");
const prefix = "vesper.v1.";
let persistent = true;
function read(key: string) {
  try {
    return localStorage.getItem(prefix + key);
  } catch {
    persistent = false;
    return null;
  }
}
function write(key: string, data: string) {
  try {
    localStorage.setItem(prefix + key, data);
  } catch {
    persistent = false;
  }
}
let save = loadSave(read("voyage"));
const audio = new Score(),
  game = new Voyage();
const view = (() => {
  try {
    return renderer(canvas, game);
  } catch (e) {
    el("intro").innerHTML =
      "<h2>Graphics unavailable</h2><p>Enable WebGL 2 or try a browser with hardware acceleration.</p>";
    throw e;
  }
})();
let muted = read("mute") === "1",
  lock = read("lock") === null ? matchMedia("(pointer:fine)").matches : read("lock") === "1",
  sensitivity = clamp(Number(read("look")) || 1, 0.3, 2.3),
  reduced = read("motion") === "1";
let touch = matchMedia("(pointer:coarse)").matches;
let guided = read("guided") === null ? touch : read("guided") === "1";
let screen: "menu" | "play" | "pause" | "journal" | "reset" | "choice" | "end" = "menu",
  fromMenu = false;
let wallTime = 0,
  last = 0,
  jump = false,
  lockAttempt = false,
  assist: Prop | undefined;
const held = new Set<string>();
const joystick = { x: 0, y: 0, id: -1 };
let drag: { x: number; y: number; id: number; length: number } | undefined;
const pressed = (k: string) => +held.has(k);
function settings() {
  document.body.classList.toggle("touch", touch);
  el("sound").textContent = muted ? "Sound off" : "Sound on";
  el("scheme").textContent = lock ? "Mouse lock" : "Drag look";
  el("scheme").title = lock ? "Switch to drag look" : "Switch to mouse lock";
  el("teaching").textContent = touch
    ? "Left thumb to walk   ·   Swipe to look   ·   Tap to use"
    : "WASD to walk   ·   " +
      (lock ? "Mouse to look" : "Drag to look") +
      "   ·   Click or E to interact";
}
settings();
function setMenu() {
  start.disabled = false;
  start.textContent = save ? (save.end >= 0 ? "Revisit ending" : "Continue") : "Begin voyage";
  el("new").hidden = !save;
  el("continue").textContent = save ? roman[save.chapter] + "   /   " + chapters[save.chapter] : "";
}
function resumeSound() {
  if (!muted && (screen === "play" || screen === "end")) {
    audio.start();
    audio.play(game);
  }
}
function mute() {
  muted = !muted;
  write("mute", muted ? "1" : "0");
  muted ? audio.stop() : resumeSound();
  settings();
  if (screen === "pause") panel("pause");
}
function switchScheme() {
  lock = !lock;
  write("lock", lock ? "1" : "0");
  settings();
  if (screen === "pause") panel("pause");
}
el("sound").onclick = mute;
el("scheme").onclick = switchScheme;
function resetInput() {
  held.clear();
  drag = undefined;
  assist = undefined;
  jump = false;
  joystick.id = -1;
  joystick.x = joystick.y = 0;
  el("base").firstElementChild!.removeAttribute("style");
}
function unlock() {
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
function fallback() {
  lock = false;
  lockAttempt = false;
  settings();
  game.notice("Drag to look  ·  click to interact");
}
function requestLock() {
  if (!lock || touch || document.pointerLockElement === canvas) return;
  if (!canvas.requestPointerLock) return fallback();
  lockAttempt = true;
  canvas.tabIndex = -1;
  canvas.focus({ preventScroll: true });
  try {
    canvas.requestPointerLock()?.catch(fallback);
  } catch {
    fallback();
  }
}
document.addEventListener("pointerlockerror", fallback);
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === canvas) {
    lockAttempt = false;
    if (screen !== "play") unlock();
  } else if (lock && !lockAttempt && screen === "play") panel("pause");
});
function resume() {
  resetInput();
  screen = "play";
  el("menu").hidden = overlay.hidden = true;
  el("hud").hidden = false;
  last = performance.now();
  resumeSound();
  requestLock();
}
function store(s: Save) {
  save = s;
  write("voyage", JSON.stringify(s));
}
function play(s?: Save, restoring = false) {
  Object.assign(game, new Voyage(s), {
    riding: undefined,
    dial: undefined,
    decision: undefined,
    save: store,
    event: audio.event,
  });
  if (!s) store(game.snapshot());
  if (s && s.end < 0) game.notice("Checkpoint loaded  ·  open Log for the transcript", 3);
  if (!restoring) resume();
}
start.onclick = () => play(save);
el("new").onclick = () => panel("reset");
el("journal").onclick = () => panel("journal");
el("pause").onclick = () => panel("pause");
function button(id: string, label: string, primary = false) {
  return (
    '<button id="' + id + '" ' + (primary ? 'class="primary"' : "") + ">" + label + "</button>"
  );
}
const back = button("back", "Resume", true);
function escapeHTML(t: string) {
  const d = document.createElement("div");
  d.textContent = t;
  return d.innerHTML;
}
function panel(which: Exclude<typeof screen, "play" | "menu">) {
  if (which === "reset") fromMenu = screen === "menu";
  screen = which;
  resetInput();
  el("hud").hidden = el("menu").hidden = true;
  overlay.hidden = false;
  overlay.className = which === "end" ? "ending" : "";
  unlock();
  if (which !== "end") audio.stop();
  const title =
    "<small>" + roman[game.chapter] + " &nbsp; / &nbsp; " + chapters[game.chapter] + "</small>";
  const controls = touch
    ? "Left thumb to walk. Push fully to sprint. Swipe to look. Tap objects or use the centre reticle. Find turns toward the next objective."
    : "WASD move · Shift sprint · Space jump · Mouse or arrows look · E / click interact or fire · Q / right click reel · F face target · Tab skip line · J log · P pause · M sound · L mouse mode";
  let body = "";
  if (which === "pause") {
    body =
      title +
      '<h2>Paused</h2><div class="cols"><div><h3>' +
      game.objective +
      "</h3><p>" +
      game.hint +
      "</p><small>Soundings &nbsp; " +
      game.records +
      " / 4</small></div><div><h3>Controls</h3><p>" +
      controls +
      '</p><label>Look speed <input id="sens" type="range" min="30" max="230" value="' +
      Math.round(sensitivity * 100) +
      '"></label><label><input type="checkbox" id="bob" ' +
      (reduced ? "checked" : "") +
      "> Reduce camera motion & flashes</label>" +
      '<label><input type="checkbox" id="guided" ' +
      (guided ? "checked" : "") +
      "> " +
      (touch ? "Find" : "F") +
      " aims at bells and mooring pins</label>" +
      button("volume", muted ? "Sound off" : "Sound on") +
      (touch ? "" : button("style", lock ? "Mouse lock" : "Drag look")) +
      '</div></div><div class="buttons">' +
      back +
      button("diary", "Log") +
      button("return", "Recover to checkpoint") +
      button("restart", "New voyage") +
      '<a href="../">Arcade ↗</a></div>';
  } else if (which === "journal") {
    body =
      title +
      '<h2>Keeper’s log</h2><div class="cols"><div><h3>' +
      game.objective +
      "</h3><p>" +
      game.hint +
      "</p><h3>Kit’s soundings &nbsp; " +
      game.records +
      " / 4</h3>" +
      ["East terrace", "Garden behind the east mirror", "North of the junction", "High west islet"]
        .map(
          (name, i) =>
            "<p>" +
            (game.has("r" + i) ? "◆" : "◇") +
            " &nbsp; " +
            roman[i] +
            " &nbsp; " +
            name +
            "</p>",
        )
        .join("") +
      '</div><div class="logbook">' +
      game.diary
        .map(([a, b]) => "<p><b>" + escapeHTML(a) + "</b><br>" + escapeHTML(b) + "</p>")
        .join("") +
      '</div></div><div class="buttons">' +
      back +
      button("settings", "Settings") +
      "</div>";
  } else if (which === "reset") {
    body =
      '<h2>Start over?</h2><p>A new voyage replaces this checkpoint and its soundings.</p><div class="buttons">' +
      button("cancel", "Go back", true) +
      button("fresh", "Start new voyage") +
      "</div>";
  } else if (which === "choice") {
    const i = game.decision!.value,
      blocked = i === 2 && game.records < 4;
    body =
      title +
      "<h2>" +
      routes[i] +
      "</h2><p>" +
      [
        "Bind the adult whales to the towers for another winter. Everyone keeps their home. August remains free.",
        "Release the whales. Land Vesper on the flats and sacrifice the lower streets.",
        blocked
          ? "You have " +
            game.records +
            " of Kit’s four soundings. A full set is needed to rig the sails. The other orders are available."
          : "Hoist the market awnings. Release the whales and sail with them. Leave this valley for good.",
      ][i] +
      '</p><div class="buttons">' +
      (blocked ? "" : button("confirm", "Send this order", true)) +
      button("cancel", "Step away") +
      "</div>";
  } else {
    const e = endings[game.end];
    body =
      "<small>" +
      e.subtitle +
      " &nbsp; / &nbsp; Ending " +
      (game.end + 1) +
      " of 3</small><h2>" +
      e.title +
      "</h2>" +
      e.lines.map((l) => "<p>" + l + "</p>").join("") +
      "<small>Whales of Vesper &nbsp; · &nbsp; " +
      game.records +
      " / 4 soundings &nbsp; · &nbsp; " +
      Math.floor(game.seconds / 60) +
      ' min</small><div class="buttons">' +
      button("again", "Return to the Crown", true) +
      button("restart", "New voyage") +
      '<a href="../">Arcade ↗</a></div>';
  }
  overlay.innerHTML = '<div class="folio">' + body + "</div>";
  overlay.scrollTop = 0;
  const log = overlay.querySelector(".logbook");
  if (log) log.scrollTop = log.scrollHeight;
  function on(id: string, f: () => void) {
    if (el(id)) el(id).onclick = f;
  }
  on("back", resume);
  on("volume", mute);
  on("style", switchScheme);
  on("settings", () => panel("pause"));
  on("diary", () => panel("journal"));
  on("fresh", () => play());
  on("restart", () => panel("reset"));
  on("return", () => {
    game.recover();
    resume();
  });
  on("confirm", () => {
    game.choose();
    resetInput();
    overlay.hidden = true;
    screen = "play";
    resumeSound();
  });
  on("again", () => {
    game.end = -1;
    game.endingTime = 0;
    game.checkpointHere();
    resume();
  });
  on("cancel", () => {
    if (which === "choice") {
      game.decision = undefined;
      resume();
    } else if (fromMenu) {
      overlay.hidden = true;
      el("menu").hidden = false;
      screen = "menu";
    } else panel(game.end >= 0 ? "end" : "pause");
  });
  if (which === "pause") {
    el("sens").oninput = (e) => {
      sensitivity = +(e.target as HTMLInputElement).value / 100;
      write("look", String(sensitivity));
    };
    el("guided").onchange = (e) => {
      guided = (e.target as HTMLInputElement).checked;
      write("guided", guided ? "1" : "0");
    };
    el("bob").onchange = () => {
      reduced = !reduced;
      write("motion", reduced ? "1" : "0");
    };
  }
}
function objective() {
  const order = game.island.props.filter(
    (q) =>
      game.active(q) &&
      !["record", "hook"].includes(q.kind) &&
      (q.kind !== "bell" || q.value === game.songNotes[game.song]) &&
      (!game.chain.left || game.chain.left < 0 || q.kind === "cut"),
  );
  const dist = (q: Prop) => distance(game.camera, q);
  const end = order.sort((a, b) => dist(a) - dist(b))[0];
  if (!end || dist(end) < game.range(end)) return end;
  const hook = game.island.props.filter(
    (q) =>
      q.kind === "hook" &&
      game.active(q) &&
      dist(q) <= game.range(q) &&
      Math.hypot(q.x - game.pos.x, q.z - game.pos.z) > 3 &&
      distance(q, end) + 2 < dist(end),
  );
  return hook.sort((a, b) => distance(a, end) - distance(b, end))[0] || end;
}
function face() {
  assist = objective();
  if (!guided && (assist?.kind === "bell" || assist?.kind === "cut")) {
    game.notice("Aim at " + assist.name + "  ·  Aim assist in Pause", 1.25);
    assist = undefined;
  }
  if (assist)
    game.notice(assist.name + "  ·  " + Math.ceil(distance(game.camera, assist)) + " m", 0.96);
}
function look(dx: number, dy: number) {
  if (game.dial) {
    game.rotate(dx * 0.25);
    return;
  }
  assist = undefined;
  const scale = sensitivity * (touch ? 0.0055 : lock ? 0.0022 : 0.0042);
  game.yaw -= dx * scale;
  game.pitch = clamp(game.pitch - dy * scale, -1.39, 1.39);
}
function reel() {
  const hook = game.target(game.yaw, game.pitch, true);
  if (hook) use(hook);
  else game.notice("Aim at a brass hoop to reel in.", 1);
}
function use(q = game.target()) {
  if (game.end >= 0 || screen !== "play") return;
  if (q) game.ttl = 0;
  game.use(q);
  if (game.decision) panel("choice");
}
window.addEventListener("keydown", (e) => {
  const k = e.code;
  if (k === "KeyM" && !e.repeat) {
    mute();
    return;
  }
  if (screen === "menu") {
    if (e.key === "Enter" && !e.repeat && document.activeElement === document.body) start.click();
    return;
  }
  if (screen !== "play") {
    if ((k === "Escape" || k === "KeyP" || k === "KeyJ") && !e.repeat) {
      if (screen === "pause" || screen === "journal") resume();
      else el("cancel")?.click();
    }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || game.end >= 0) return;
  e.preventDefault();
  if (e.repeat) return;
  held.add(k);
  switch (k) {
    case "Space":
      jump = true;
      break;
    case "KeyJ":
      panel("journal");
      break;
    case "KeyP":
      panel("pause");
      break;
    case "Escape":
      if (game.dial) game.dial = undefined;
      else panel("pause");
      break;
    case "KeyE":
    case "Enter":
      use();
      break;
    case "KeyQ":
      reel();
      break;
    case "KeyF":
      face();
      break;
    case "KeyL":
      switchScheme();
      if (lock) requestLock();
      else unlock();
      break;
    case "Tab":
      game.advanceLine();
      break;
  }
});
window.addEventListener("keyup", (e) => held.delete(e.code));
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (screen !== "play") return;
  if (e.pointerType === "touch" && !touch) {
    touch = true;
    if (read("guided") === null) guided = true;
    settings();
  }
  if (document.pointerLockElement === canvas || e.button === 2) {
    if (e.button === 2) reel();
    else if (e.button === 0) use();
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  if (
    touch &&
    e.clientX < innerWidth * 0.39 &&
    e.clientY > innerHeight * 0.52 &&
    joystick.id === -1
  ) {
    joystick.id = e.pointerId;
    el("base").style.left = e.clientX - el("base").offsetWidth / 2 + "px";
    el("base").style.bottom = innerHeight - e.clientY - el("base").offsetHeight / 2 + "px";
    return;
  }
  drag = { x: e.clientX, y: e.clientY, id: e.pointerId, length: 0 };
};
document.addEventListener("mousemove", (e) => {
  if (screen === "play" && document.pointerLockElement === canvas) look(e.movementX, e.movementY);
});
canvas.onpointermove = (e) => {
  if (screen !== "play") return;
  if (e.pointerId === joystick.id) {
    const box = el("base").getBoundingClientRect(),
      dx = e.clientX - box.x - box.width / 2,
      dy = e.clientY - box.y - box.height / 2;
    const m = Math.max(37, Math.hypot(dx, dy));
    joystick.x = dx / m;
    joystick.y = dy / m;
    (el("base").firstElementChild as HTMLElement).style.transform =
      "translate(" + (dx / m) * 35 + "px," + (dy / m) * 35 + "px)";
  } else if (drag && e.pointerId === drag.id) {
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.length += Math.hypot(dx, dy);
    look(dx, dy);
  }
};
canvas.onpointerup = (e) => {
  if (joystick.id === e.pointerId) {
    joystick.id = -1;
    joystick.x = joystick.y = 0;
    el("base").firstElementChild!.removeAttribute("style");
  }
  if (drag && drag.id === e.pointerId) {
    if (drag.length < 7 && !game.dial) {
      const hit = game.island.props
        .map((q) => ({ q, ...view.project(q) }))
        .filter((m) => m.front && game.active(m.q) && distance(m.q, game.camera) <= game.range(m.q))
        .map((m) => ({ q: m.q, d: Math.hypot(m.x - e.clientX, m.y - e.clientY) }))
        .sort((a, b) => a.d - b.d)[0];
      if (hit && hit.d < (touch ? 68 : 46)) {
        assist = hit.q;
        use(hit.q);
      } else use();
    }
    drag = undefined;
  }
};
canvas.onpointercancel = resetInput;
canvas.onwheel = (e) => {
  if (game.dial) {
    game.rotate(clamp(e.deltaY * 0.08, -5, 5));
    e.preventDefault();
  }
};
el("use").onpointerdown = () => {
  if (game.dial) game.dial = undefined;
  else use();
};
el("aim").onpointerdown = face;
el("sub").onclick = () => game.advanceLine();
el("jump").onpointerdown = () => {
  jump = true;
};
function blur() {
  resetInput();
  if (screen === "play" && game.end < 0) panel("pause");
  else audio.stop();
}
addEventListener("blur", blur);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) blur();
});
addEventListener("pagehide", () => audio.stop());

function label(id: string, s: string) {
  const m = el(id);
  if (m.textContent !== s) m.textContent = s;
}
function guide() {
  const next = objective(),
    target = game.target(),
    d = game.dial;
  const aim = d || game.riding;
  const open = !aim;
  let count = 0;
  const marks = el("markers");
  function mark(x: number, y: number, kind: string, name: string) {
    let m = marks.children[count++] as HTMLElement;
    if (!m) {
      m = document.createElement("div");
      marks.append(m);
    }
    if (m.className !== kind || m.dataset.name !== name) {
      m.className = kind;
      m.dataset.name = name;
      m.innerHTML = kind === "edge" ? name : "<i></i>" + name;
    }
    m.style.left = x + "px";
    m.style.top = y + "px";
    m.hidden = false;
  }
  if (open)
    for (const q of game.island.props) {
      if (!game.active(q) || q === target) continue;
      const dist = distance(game.camera, q);
      if (
        q.kind === "hook" &&
        (dist > game.range(q) || Math.hypot(q.x - game.pos.x, q.z - game.pos.z) < 3)
      )
        continue;
      const { x, y, front } = view.project(q);
      if (!front || x < 20 || x > innerWidth - 20 || y < 32 || y > innerHeight - 40) {
        if (q === next) {
          const a = wrap(Math.atan2(game.pos.x - q.x, game.pos.z - q.z) - game.yaw);
          const vertical = Math.abs(a) < 0.66,
            up = q.y - game.camera.y > Math.tan(game.pitch) * dist;
          mark(
            vertical ? innerWidth * 0.5 : a > 0 ? 25 : innerWidth - 25,
            vertical ? innerHeight * (up ? 0.16 : 0.74) : innerHeight * 0.5,
            "edge",
            vertical ? (up ? "↑" : "↓") : a > 0 ? "‹" : "›",
          );
        }
        continue;
      }
      if (q.kind === "hook" && q !== next) continue;
      if (q.kind === "record" && dist > 22) continue;
      const text =
        q.kind === "bell"
          ? notes[q.value]
          : q.kind === "record"
            ? "Sounding"
            : q === next || dist < 6
              ? q.name
              : "";
      mark(
        x,
        y - Math.min(78, 900 / dist),
        q.kind,
        text + (q === next && dist > 4 ? " · " + Math.ceil(dist) + " m" : ""),
      );
    }
  for (let i = count; i < marks.children.length; i++)
    (marks.children[i] as HTMLElement).hidden = true;
  el("reticle").hidden = !open;
  el("reticle").className = target ? "ready" : "";
  const action = el("action");
  const s =
    target && open
      ? "<kbd>" + (touch ? "Tap" : target.kind === "hook" ? "Q" : "E") + "</kbd> " + target.name
      : "";
  if (action.dataset.last !== s) {
    action.dataset.last = s;
    action.innerHTML = s;
  }
  const dial = el("dial");
  dial.hidden = !d;
  if (d) {
    const mirror = d.prop.kind === "prism";
    dial.className = mirror ? "mirror" : "";
    label(
      "dialName",
      game.aligned ? "Hold steady" : mirror ? "Aim at the gold bearing" : "Set the regulator",
    );
    const sc = el("scale");
    const err = wrap(d.angle - d.target);
    (sc.firstElementChild as HTMLElement).style.left = mirror ? "50%" : d.target + "%";
    (sc.lastElementChild as HTMLElement).style.left =
      (mirror ? 50 + (err * 50) / Math.PI : d.angle) + "%";
    (sc.firstElementChild as HTMLElement).style.width = mirror ? "4.2%" : "10%";
    label(
      "guide",
      touch ? "Drag sideways to turn" : "Drag or use A / D  ·  Hold the needle in gold",
    );
    el("lockBar").style.width = Math.min(100, d.lock * 157) + "%";
  }
  label("use", d ? "Back" : target?.kind === "hook" ? "Reel" : "Use");
}
function hud() {
  el("hud").classList.toggle("travelling", game.transit > 0);
  label("chapter", roman[game.chapter] + "  /  " + chapters[game.chapter]);
  label("objective", game.transit > 0 ? "Bound for " + chapters[game.chapter + 1] : game.objective);
  const status = el("status");
  let s = "";
  if (game.stormOn)
    s =
      (game.sheltered ? "Sheltered" : "Exposed") +
      " &nbsp; · &nbsp; Strike in " +
      game.nextPulse.toFixed(1) +
      " s";
  if (game.songReady)
    s = game.songNotes
      .map(
        (k, i) =>
          '<i class="' +
          (i < game.song ? "hit" : i === game.song ? "current" : "") +
          '">' +
          notes[k] +
          "</i>",
      )
      .join(" ");
  if (
    game.island.props.some((q) => q.kind === "exit" && game.active(q)) &&
    !game.has("r" + game.chapter)
  )
    s = "Sounding still here  ·  Open Log for a clue";
  if (game.chain.left > 0)
    s = "Pins  " + game.chain.next + " / 3 &nbsp; · &nbsp; " + game.chain.left.toFixed(1) + " s";
  if (status.dataset.last !== s) {
    status.dataset.last = s;
    status.innerHTML = s;
  }
  status.style.color = (game.stormOn && !game.sheltered) || game.songError > 0 ? "#ff9975" : "";
  label("toast", game.ttl > 0 ? game.toast : "");
  label("save", game.saved > 0 ? (persistent ? "◆ Saved" : "Session only") : "");
  const speech = game.queue[0],
    sub = el("sub");
  sub.hidden = !speech;
  if (speech && sub.lastElementChild!.textContent !== speech[1]) {
    sub.firstElementChild!.textContent = speech[0];
    sub.lastElementChild!.textContent = speech[1];
  }
  guide();
  const help = game.dial
    ? "Esc  ·  Release"
    : game.time < 15 || !game.equipped
      ? "WASD move   ·   " +
        (lock ? "Mouse look   ·   L unlock" : "Drag look") +
        "   ·   Shift run   ·   E use   ·   F face goal   ·   P pause"
      : game.chapter === 1
        ? "Aim at hoop + Q to reel   ·   F face goal   ·   Click to fire   ·   P pause"
        : game.songReady || game.chain.left > 0
          ? "Aim + click to fire   ·   F face target   ·   Tab skip line"
          : "F face goal   ·   J log   ·   P pause   ·   Tab skip line";
  label("keys", help);
}
function controls() {
  const u = blank();
  u.forward = pressed("KeyW") - pressed("KeyS") - joystick.y;
  u.right = pressed("KeyD") - pressed("KeyA") + joystick.x;
  u.run = !!(
    pressed("ShiftLeft") ||
    pressed("ShiftRight") ||
    Math.hypot(joystick.x, joystick.y) > 0.84
  );
  u.jump = jump;
  jump = false;
  u.turn = u.right + pressed("ArrowRight") - pressed("ArrowLeft");
  return u;
}
function frame(now: number) {
  const dt = clamp((now - last) * 0.001, 0, 0.105);
  last = now;
  const menu = screen === "menu" || (screen === "reset" && fromMenu);
  if (screen === "play") {
    const u = controls();
    if (assist) {
      const { x, y, z } = game.camera,
        ax = x - assist.x,
        az = z - assist.z;
      const yaw = wrap(Math.atan2(ax, az) - game.yaw),
        pitch = Math.atan2(assist.y - y, Math.hypot(ax, az)) - game.pitch;
      const a = reduced ? 1 : 1 - Math.exp(-dt * 12);
      game.yaw += yaw * a;
      game.pitch += pitch * a;
      if (Math.abs(yaw) + Math.abs(pitch) < 0.012 || game.riding || game.dial) assist = undefined;
    }
    if (!game.dial) lookByKeys(dt);
    let left = dt;
    while (left > 0) {
      const step = Math.min(1 / 90, left);
      game.tick(step, u);
      u.jump = false;
      left -= step;
    }
    if (game.end >= 0) {
      el("hud").hidden = true;
      if (game.endingTime > 3.2) panel("end");
    }
    audio.play(game);
  }
  if (menu || screen === "play" || screen === "end") wallTime += dt;
  const sway = pressed("KeyD") - pressed("KeyA") + joystick.x;
  view.draw(dt, wallTime, menu, sway, reduced);
  if (screen === "play") {
    hud();
    const f = game.flash * (reduced ? 0.11 : 0.57);
    el("flash").style.background = game.hurt
      ? "rgba(30,12,31," + game.hurt * 0.94 + ")"
      : game.songError > 0
        ? "rgba(244,82,26,.14)"
        : "rgba(211,235,255," + f + ")";
    el("fade").style.opacity = String(
      game.transit > 0
        ? clamp(Math.max(1 - game.transit * 1.36, 1 - (travelTime - game.transit) * 2.7), 0, 1)
        : Math.max(0, 1 - game.time * 1.8),
    );
  } else {
    el("fade").style.opacity = "0";
    el("flash").style.background = "none";
  }
  if (screen === "end") audio.play(game);
  requestAnimationFrame(frame);
}
function lookByKeys(dt: number) {
  const x = pressed("ArrowLeft") - pressed("ArrowRight"),
    y = pressed("ArrowUp") - pressed("ArrowDown");
  if (x || y) assist = undefined;
  game.yaw += x * dt * 2.08 * sensitivity;
  game.pitch = clamp(game.pitch + y * dt * 1.49 * sensitivity, -1.39, 1.39);
}
const voyage = checkpoint("whales-of-vesper", () => {
  if (screen === "menu" || (screen === "reset" && fromMenu) || game.end >= 0) return null;
  const state = game.snapshot();
  if (game.grounded && !game.riding && !game.transit && (!game.stormOn || game.sheltered)) {
    state.checkpoint = { ...game.pos };
    state.yaw = game.yaw;
    if (!loadSave(JSON.stringify(state))) return undefined;
  }
  return {
    state,
    pitch: game.pitch,
    queue: game.queue,
    remaining: game.speechTime,
    song: game.song,
    deaths: game.deaths,
  };
});
function restoreVoyage() {
  const d = voyage.initial;
  if (
    !d ||
    !save ||
    save.end >= 0 ||
    !fits(d, { pitch: 0, queue: [], remaining: 0, song: 0, deaths: 0 })
  )
    return;
  const state = loadSave(JSON.stringify(d.state));
  if (
    !state ||
    save.chapter !== state.chapter ||
    state.end >= 0 ||
    !save.flags.every((flag) => state.flags.includes(flag))
  )
    return;
  play(state, true);
  game.pitch = clamp(d.pitch, -1.39, 1.39);
  game.deaths = d.deaths;
  game.song = clamp(Math.floor(d.song), 0, game.songNotes.length);
  if (
    d.queue.every(
      (l) => Array.isArray(l) && l.length === 2 && l.every((s) => typeof s === "string"),
    )
  ) {
    game.queue = d.queue;
    game.speechTime = d.remaining;
  }
  // Recover still returns to the authored safe point, even after a mid-deck refresh.
  game.checkpoint = { ...save.checkpoint };
  game.face = save.yaw;
  panel("pause");
}
setMenu();
restoreVoyage();
frame(performance.now());
