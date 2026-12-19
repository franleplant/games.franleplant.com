import { Engine } from "./engine.ts";
import { HZ, type Frame } from "./types.ts";
import { el, icon, show, t } from "./menu.ts";

const courses = ["Lotus Loop", "Twin Gates", "Comet Cross"];
const storageKey = (course: number) => "fusefall-rush-v1-" + course;
const seconds = (ticks: number) => (ticks / HZ).toFixed(2) + "s";
const hints = () => [
  t(
    "Cut through the middle. Dash down long lanes.",
    "Cortá por el centro. Usá impulso en las rectas.",
  ),
  t(
    "Bomb both crate gates. Grab a star while the fuse burns.",
    "Rompé las dos barreras con bombas. Buscá una estrella mientras arde la mecha.",
  ),
  t(
    "Dodge red bombs. Cross after the flames fade.",
    "Esquivá las bombas rojas. Cruzá cuando se apaguen las llamas.",
  ),
];
const target = () =>
  t(
    "Collect all five stars before time runs out.",
    "Juntá las cinco estrellas antes de que se acabe el tiempo.",
  );
const medals = () => ["", t("Bronze", "Bronce"), t("Silver", "Plata"), t("Gold", "Oro")];
const starRow = (n: number) =>
  Array.from(
    { length: 5 },
    (_, i) => '<b class="' + (i < n ? "lit" : "") + '">' + icon("star") + "</b>",
  ).join("");

// Wasm replays a saved input stream before its time can appear on the course
// list. Keep this session's best in memory even if storage is unavailable.
export class Trials {
  private runs = new Map<number, Uint8Array>();
  private initialized = false;
  private ghostEnabled = true;
  private best = 0;
  private improved = false;

  private load(engine: Engine) {
    if (this.initialized) return;
    this.initialized = true;
    for (const course of courses.keys()) {
      try {
        const text = localStorage.getItem(storageKey(course));
        if (!text || text.length > 1600) continue;
        const inputs = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
        if (engine.rush(course, inputs)) this.runs.set(course, inputs);
      } catch {}
    }
  }

  choose(engine: Engine) {
    this.load(engine);
    const cards = courses
      .map((name, course) => {
        const best = this.runs.get(course)?.length;
        const gold = engine.rushGold(course);
        const earned = best && best <= gold;
        return (
          '<button data-id="course' +
          course +
          '" class="course course' +
          course +
          (course === 0 ? " primary" : "") +
          '">' +
          '<span class="course-meta">0' +
          (course + 1) +
          "  ·  " +
          engine.rushLimit(course) / HZ +
          "s</span>" +
          "<strong>" +
          name +
          "</strong>" +
          '<span class="course-time">' +
          icon(earned ? "crown" : "star") +
          (best ? t("Best ", "Récord ") + seconds(best) : t("Gold ", "Oro ") + gold / HZ + "s") +
          "</span></button>"
        );
      })
      .join("");
    show(
      t("Star Rush", "Carrera estelar"),
      '<p class="rush-intro">' +
        target() +
        '</p><div class="courses">' +
        cards +
        "</div>" +
        (this.runs.size
          ? '<button class="ghost-switch plain" data-id="ghost" aria-pressed="' +
            this.ghostEnabled +
            '">' +
            t("Race your best ghost", "Corré contra tu fantasma") +
            "<i></i></button>"
          : '<p class="fine">' +
            t(
              "Finish a course to race your best ghost.",
              "Terminá un circuito para correr contra tu fantasma.",
            ) +
            "</p>"),
    );
  }

  toggle(engine: Engine) {
    this.ghostEnabled = !this.ghostEnabled;
    this.choose(engine);
    document.querySelector<HTMLElement>('[data-id="ghost"]')?.focus();
  }

  start(engine: Engine, course: number) {
    this.load(engine);
    this.best = engine.rush(course, this.runs.get(course));
    this.improved = false;
  }

  ghost(engine: Engine) {
    return this.best && this.ghostEnabled ? engine.ghost() : undefined;
  }

  name(frame: Frame) {
    return courses[frame.rush - 1];
  }

  hint(frame: Frame) {
    return target() + " " + hints()[frame.rush - 1];
  }

  board(engine: Engine, frame: Frame) {
    const goal = engine.rushGold(frame.rush - 1);
    el("scoreboard").innerHTML =
      '<div class="clock rush-stars"><small>' +
      this.name(frame) +
      '</small><div id="collected"></div></div>' +
      '<div class="clock"><small>' +
      t("Time left", "Tiempo") +
      '</small><div id="clock"></div></div>' +
      '<div class="clock rush-best"><small>' +
      (this.best ? t("Best", "Récord") : t("Gold", "Oro")) +
      "</small>" +
      seconds(this.best || goal) +
      "</div>";
  }

  hud(engine: Engine, frame: Frame) {
    const left = engine.rushLimit(frame.rush - 1) - frame.tick;
    const clock = el("clock");
    clock.textContent = (Math.ceil((left * 10) / HZ) / 10).toFixed(1);
    clock.parentElement!.classList.toggle("warn", left <= 5 * HZ);
    const stars = el("collected");
    if (stars.childElementCount === 0 || stars.dataset.stars !== String(frame.stars)) {
      stars.innerHTML = starRow(frame.stars);
      stars.dataset.stars = String(frame.stars);
      stars.setAttribute("aria-label", frame.stars + t(" of 5 stars", " de 5 estrellas"));
    }
  }

  split(engine: Engine, frame: Frame) {
    const tick = engine.wasm.ghost_split(frame.stars);
    const diff = frame.tick - tick;
    return (
      frame.stars +
      "/5 ★" +
      (tick ? "  ·  " + (diff < 0 ? "−" : diff > 0 ? "+" : "") + seconds(Math.abs(diff)) : "")
    );
  }

  finish(engine: Engine, frame: Frame) {
    const run = engine.winningRun();
    if (!run || (this.best && run.inputs.length >= this.best)) return;
    this.improved = true;
    const course = frame.rush - 1;
    this.runs.set(course, run.inputs);
    try {
      localStorage.setItem(storageKey(course), btoa(String.fromCharCode(...run.inputs)));
    } catch {}
  }

  results(engine: Engine, frame: Frame) {
    const course = frame.rush - 1;
    const medal = engine.wasm.rush_medal();
    const best = this.runs.get(course)?.length;
    const title = medal
      ? medals()[medal] + "!"
      : frame.players[0].alive
        ? t("Time's up", "Se acabó el tiempo")
        : t("Caught in the blast", "Te alcanzó el fuego");
    const status = this.improved ? t("New best", "Nuevo récord") : this.name(frame);
    const next = !!medal && course < courses.length - 1;
    const delta = this.improved && this.best ? "  ·  −" + seconds(this.best - frame.tick) : "";
    const action = (id: string, label: string, primary: boolean) =>
      '<button class="' +
      (primary ? "primary" : "secondary") +
      '" data-id="' +
      id +
      '">' +
      label +
      "</button>";
    show(
      title,
      '<p class="overline">' +
        status +
        delta +
        "</p>" +
        '<div class="rush-result">' +
        starRow(frame.stars) +
        "</div>" +
        '<strong class="run-time">' +
        seconds(frame.tick) +
        "</strong>" +
        '<p class="fine">' +
        t("Best ", "Récord ") +
        (best ? seconds(best) : "—") +
        "  ·  " +
        t("Gold ", "Oro ") +
        seconds(engine.rushGold(course)) +
        "</p>" +
        "<p>" +
        hints()[course] +
        "</p>" +
        (next
          ? action("course" + (course + 1), t("Next course", "Siguiente circuito"), true)
          : "") +
        action("restart", t("Retry course", "Reintentar"), !next) +
        '<button class="plain" data-id="rush">' +
        icon("back") +
        t("All courses", "Circuitos") +
        "</button>",
    );
  }
}
