import { names, goal, type Score } from "./match.ts";
import { standardPad } from "./gamepad.ts";

export const el = (id: string) => document.getElementById(id)!;
export const icon = (id: string) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
export const dialog = el("dialog") as HTMLDialogElement;
const query = new URLSearchParams(location.search);
const defaults = {
  wins: 0,
  matches: 0,
  streak: 0,
  best: 0,
  kos: 0,
  stars: 0,
  hero: 0,
  level: 1,
  muted: false,
};
export const record = { ...defaults };
try {
  const raw = JSON.parse(localStorage.getItem("fusefall-v1") ?? "{}");
  for (const [key, value] of Object.entries(defaults)) {
    const item = raw?.[key];
    if (
      typeof value === "number"
        ? Number.isSafeInteger(item) && item >= 0
        : typeof item === typeof value
    )
      Object.assign(record, { [key]: item });
  }
  record.hero %= 4;
  record.level %= 3;
} catch {}
export function save() {
  try {
    localStorage.setItem("fusefall-v1", JSON.stringify(record));
  } catch {}
}
export function award(score: Score, seat: number, solo: boolean) {
  record.matches++;
  record.kos += score.kos[seat];
  if (score.wins[seat] === goal) {
    record.wins++;
    record.best = Math.max(record.best, ++record.streak);
    if (solo) record.stars |= 1 << (seat * 3 + record.level);
  } else record.streak = 0;
  save();
}
let es = query.get("lang") === "es";
export const t = (en: string, spa: string) => (es ? spa : en);
export function language() {
  es = !es;
  const url = new URL(location.href);
  if (es) url.searchParams.set("lang", "es");
  else url.searchParams.delete("lang");
  history.replaceState(null, "", url);
  labels();
}
const label = (id: string, text: string) => el(id).setAttribute("aria-label", text);
export const levelNames = () => [
  t("Breezy", "Fácil"),
  t("Classic", "Normal"),
  t("Wild", "Difícil"),
];
export const perks = () => [
  t("Blast range", "Alcance"),
  t("Extra bomb", "Bomba extra"),
  t("Speed", "Velocidad"),
  t("Shield", "Escudo"),
];
const items = ["fireIcon", "bombIcon", "bolt", "shield"];
const colors = ["#ff9460", "#d5b3ff", "#87f6ca", "#8bd6ff"];
export const prize = (i: number) =>
  '<span style="color:' + colors[i] + '">' + icon(items[i]) + "</span>";
const objective = () =>
  t(
    "Last spirit standing wins the round. Win two rounds to take the crown.",
    "El último espíritu en pie gana la ronda. Ganá dos rondas para llevarte la corona.",
  );
const button = (id: string, text: string, style = "primary") =>
  '<button class="' + style + '" data-id="' + id + '">' + text + "</button>";
const face = '<i class="face"></i>';
const eyebrow = (s: string) => '<p class="overline">' + s + "</p>";
export function labels() {
  document.documentElement.lang = t("en", "es");
  el("language").textContent = t("ES", "EN");
  el("subtitle").textContent = t("Sky garden arena", "Arena celestial");
  el("solo").innerHTML = icon("play") + t("Play solo", "Jugar solo");
  el("online").innerHTML = icon("group") + t("Play online", "Jugar en línea");
  el("rush").innerHTML = icon("star") + t("Star Rush", "Carrera estelar");
  el("help").innerHTML = icon("book") + t("How to play", "Cómo jugar");
  el("records").innerHTML = icon("cup") + t("Records", "Récords");
  el("marker").textContent = t("You", "Vos");
  el("skip").innerHTML = icon("dashIcon") + t("Skip to result", "Ver resultado");
  label("fullscreen", t("Fullscreen", "Pantalla completa"));
  label("language", t("Español", "English"));
  label("pause", t("Match menu", "Menú de partida"));
  label("field", t("Fusefall arena. Drag to move.", "Arena de Fusefall. Arrastrá para moverte."));
  label("bomb", t("Plant bomb", "Poner bomba"));
  label("dash", t("Dash", "Impulso"));
  soundLabel();
}
export function soundLabel() {
  for (const button of document.querySelectorAll(".sound")) {
    button.innerHTML = icon(record.muted ? "off" : "sound");
    button.setAttribute(
      "aria-label",
      record.muted ? t("Unmute", "Activar sonido") : t("Mute", "Silenciar"),
    );
  }
  if (el("soundText"))
    el("soundText").innerHTML =
      icon(record.muted ? "off" : "sound") +
      t("Sound", "Sonido") +
      " " +
      (record.muted ? "OFF" : "ON");
}
export function show(title: string, content: string, close = true) {
  dialog.innerHTML =
    (close
      ? '<button id="closeModal" class="chip" data-id="close" aria-label="' +
        t("Close", "Cerrar") +
        '">' +
        icon("close") +
        "</button>"
      : "") +
    '<h2 id="headline">' +
    title +
    "</h2>" +
    content;
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector(".primary") as HTMLElement | null)?.focus({ preventScroll: true });
}
const crowns = (i: number) =>
  levelNames()
    .map(
      (name, k) =>
        '<b title="' +
        name +
        '" style="color:' +
        (record.stars & (1 << (i * 3 + k)) ? "#ffdc63" : "#547682") +
        '">' +
        icon("crown") +
        "</b>",
    )
    .join("");
const faces = (render: (n: string, i: number) => string) =>
  '<div class="faces">' + names.map(render).join("") + "</div>";
const gamepadHint = () =>
  t(
    "Gamepad · Move with the left stick or D-pad. A plants a bomb, B or X dashes and Start opens the menu.",
    "Control · Movete con la palanca izquierda o la cruceta. A pone una bomba, B o X da impulso y Start abre el menú.",
  );
export function setup() {
  show(
    t("Pick your spirit", "Elegí tu espíritu"),
    faces(
      (n, i) =>
        '<button class="p' +
        i +
        '" aria-pressed="' +
        (record.hero === i) +
        '" data-id="hero' +
        i +
        '">' +
        face +
        "<strong>" +
        n +
        "</strong><small>" +
        crowns(i) +
        "</small></button>",
    ) +
      eyebrow(t("Bot difficulty", "Dificultad de los bots")) +
      '<div class="chips">' +
      levelNames()
        .map(
          (name, i) =>
            '<button aria-pressed="' +
            (record.level === i) +
            '" data-id="level' +
            i +
            '">' +
            name +
            "</button>",
        )
        .join("") +
      "</div>" +
      "<p>" +
      objective() +
      "</p>" +
      button("start", icon("play") + t("Start match", "Empezar")) +
      '<p class="fine">' +
      (standardPad()
        ? gamepadHint()
        : matchMedia("(pointer:coarse)").matches
          ? t(
              "Drag to move. Tap Bomb beside a crate, then dash around a corner.",
              "Arrastrá para moverte. Tocá Bomba junto a una caja y escapá a la vuelta de la esquina.",
            )
          : t(
              "Move with WASD or drag. Space plants a bomb. Shift dashes.",
              "Usá WASD o arrastrá. Espacio pone una bomba y Shift da impulso.",
            )) +
      "</p>",
  );
}
export function help() {
  const k = (s: string) => '<b class="key">' + s + "</b>";
  show(
    t("How to play", "Cómo jugar"),
    "<p>" +
      objective() +
      "</p>" +
      button("watch", icon("play") + t("Watch tutorial", "Ver video en inglés"), "secondary") +
      '<div class="row">' +
      k("WASD / ↑←↓→") +
      t("Move or drag", "Mover o arrastrar") +
      "</div>" +
      '<div class="row">' +
      k(t("Space", "Espacio")) +
      t("Plant bomb", "Poner bomba") +
      icon("bombIcon") +
      "</div>" +
      '<div class="row">' +
      k("Shift") +
      t("Dash two tiles", "Avanzar dos casillas") +
      icon("dashIcon") +
      "</div>" +
      "<p>" +
      t(
        "Plant beside a crate. Arrows mark the blast. Get clear before the 2.4-second fuse runs out. Stone stops fire. Bombs in the blast go off immediately.",
        "Poné una bomba junto a una caja. Las flechas marcan el alcance. Salí de esas líneas antes de que pasen 2,4 s. La piedra frena el fuego. Las bombas en su camino explotan al instante.",
      ) +
      "</p>" +
      '<div class="prizes">' +
      perks()
        .map((n, i) => "<span>" + prize(i) + n + "</span>")
        .join("") +
      "</div>" +
      '<p class="fine">' +
      t(
        "A shield absorbs one hit. Dashing cannot protect you from fire. When the edge flashes red, run for the center.",
        "El escudo resiste un golpe. El impulso no protege del fuego. Cuando el borde parpadee en rojo, corré hacia el centro.",
      ) +
      '</p><p class="fine">' +
      gamepadHint() +
      '</p><p class="fine">' +
      t(
        "Star Rush · Collect five stars in any order. Race your best ghost and press R to retry.",
        "Carrera estelar · Juntá cinco estrellas en cualquier orden. Competí con tu fantasma y apretá R para reintentar.",
      ) +
      "</p>" +
      button("close", t("Got it", "Entendido")),
  );
}
export function walkthrough(autoplay: boolean) {
  show(
    t("How to play", "Cómo jugar"),
    '<video controls playsinline preload="none" poster="./cover.jpg" src="./how-to-play.mp4" aria-labelledby="headline">' +
      '<track kind="captions" label="English" srclang="en" src="./how-to-play.vtt" default></video>' +
      '<div class="film-actions">' +
      button("close", icon("back") + t("Back", "Volver"), "secondary") +
      button("toggle-video", t("Play", "Reproducir")) +
      "</div>",
    false,
  );
  const video = dialog.querySelector("video")!;
  const toggle = dialog.querySelector<HTMLButtonElement>('[data-id="toggle-video"]')!;
  video.onplay = () => (toggle.textContent = t("Pause", "Pausar"));
  video.onpause = () => (toggle.textContent = t("Play", "Reproducir"));
  video.onerror = () => {
    toggle.replaceWith(
      Object.assign(document.createElement("a"), {
        href: "./how-to-play.mp4",
        className: "primary",
        textContent: t("Open MP4", "Abrir MP4"),
      }),
    );
  };
  if (autoplay) void video.play().catch(() => {});
}
export function records() {
  show(
    t("Records", "Récords"),
    eyebrow(t("Solo crowns", "Coronas en solitario")) +
      '<p class="fine">' +
      t(
        "Win with every spirit on all three difficulties to collect 12 crowns.",
        "Ganá con cada espíritu en las tres dificultades para reunir las 12 coronas.",
      ) +
      "</p>" +
      names
        .map(
          (n, i) =>
            '<div class="row p' +
            i +
            '">' +
            face +
            "<strong>" +
            n +
            "</strong>" +
            crowns(i) +
            "</div>",
        )
        .join("") +
      "<p>" +
      levelNames().join(" · ") +
      "</p><hr>" +
      "<p>" +
      record.wins +
      " / " +
      record.matches +
      t(" matches won", " partidas ganadas") +
      " · " +
      record.kos +
      " KO</p>" +
      '<p class="fine">' +
      t("Best win streak", "Mejor racha") +
      " × " +
      record.best +
      "</p>" +
      button("close", t("Back", "Volver")),
  );
}
export function online(reason = "") {
  const errors: Record<string, string> = {
    offline: t(
      "Connection lost. Check your network and try again.",
      "Sin conexión. Revisá tu red y volvé a intentar.",
    ),
    used: t("Code already taken. Create another room.", "Código en uso. Creá otra sala."),
    started: t("This match has started.", "La partida ya empezó."),
    missing: t("Room not found. Check the code.", "No encontramos la sala. Revisá el código."),
    full: t("All four seats are taken.", "La sala está llena."),
    expired: t("The room expired.", "La sala venció."),
    invalid: t("Check the six-character code.", "Revisá el código de seis caracteres."),
  };
  show(
    t("Play online", "Jugar en línea"),
    (reason
      ? '<p id="error" role="alert">' +
        (errors[reason] ??
          t("Disconnected. Create or join a new room.", "Se cortó la conexión. Creá otra sala.")) +
        "</p>"
      : "") +
      "<p>" +
      t(
        "Invite up to three friends. Bots fill the empty seats.",
        "Invitá hasta tres amigos. Los bots completan la sala.",
      ) +
      "</p>" +
      button("create", icon("group") + t("Create room", "Crear sala")) +
      "<hr>" +
      '<form id="joinForm"><input id="code" aria-label="' +
      t("Room code", "Código de sala") +
      '" placeholder="' +
      t("Room code", "Código") +
      '" autocomplete="off" maxlength="6" autocapitalize="characters" spellcheck="false">' +
      '<button type="submit" class="secondary">' +
      t("Join room", "Unirme") +
      "</button></form>",
  );
}
export function lobby(code: string, seat: number, present: number, ready: number) {
  const alone = !(present & (present - 1));
  show(
    t("Private room", "Sala privada"),
    '<div id="invite">' +
      code +
      "</div>" +
      button("copy", icon("link") + t("Copy invite", "Copiar invitación"), "plain") +
      faces(
        (n, i) =>
          '<div class="p' +
          i +
          (i === seat ? " mine" : "") +
          '">' +
          face +
          "<strong>" +
          n +
          "</strong><small>" +
          (i === seat ? t("You", "Vos") : present & (1 << i) ? t("Player", "Jugador") : "CPU") +
          "</small><b>" +
          (ready & (1 << i) ? "✓" : "·") +
          "</b></div>",
      ) +
      '<p class="fine">' +
      (alone
        ? t(
            "Waiting for a friend. Share the code or invite link.",
            "Compartí el código o enlace para invitar a alguien.",
          )
        : t(
            "When everyone is ready, the game starts. Bots fill open seats.",
            "Cuando todos estén listos, los bots completan la sala y empieza la partida.",
          )) +
      "</p>" +
      button("vote", ready & (1 << seat) ? t("Cancel ready", "Cancelar") : t("Ready", "Listo")) +
      button("home", t("Leave room", "Salir de la sala"), "plain"),
    false,
  );
}
export function pause(live: boolean, hint?: string) {
  show(
    live ? t("Live match", "Partida en vivo") : t("Paused", "En pausa"),
    "<p>" +
      (live
        ? t(
            "The arena keeps moving. A bot will take your place if you leave.",
            "La partida sigue. Si salís, te reemplaza un bot.",
          )
        : (hint ?? objective())) +
      "</p>" +
      button("close", icon("play") + t("Resume", "Continuar")) +
      '<button data-id="mute" id="soundText" class="secondary"></button>' +
      (!live
        ? button(
            "restart",
            hint ? t("Retry course", "Reintentar") : t("Restart match", "Reiniciar partida"),
            "plain",
          )
        : "") +
      (hint ? button("rush", t("Choose course", "Elegir circuito"), "plain") : "") +
      button(
        "home",
        hint ? t("Main menu", "Menú principal") : t("Leave match", "Salir de la partida"),
        "plain",
      ),
  );
  soundLabel();
}
export function results(score: Score, seat: number, live: boolean, ready: number, present: number) {
  const order = [0, 1, 2, 3].sort(
    (a, b) => score.wins[b] - score.wins[a] || score.kos[b] - score.kos[a],
  );
  const won = order[0] === seat,
    again = !!(ready & (1 << seat));
  show(
    won ? t("Victory!", "¡Victoria!") : names[order[0]] + t(" wins", " ganó"),
    eyebrow(
      t("Match results", "Resultados") +
        " · " +
        score.round +
        t(" rounds", " rondas") +
        " · " +
        score.seconds +
        " s",
    ) +
      order
        .map(
          (i) =>
            '<div class="row p' +
            i +
            (i === seat ? " mine" : "") +
            '">' +
            face +
            "<strong>" +
            names[i] +
            (i === seat ? t(" · You", " · Vos") : "") +
            "</strong>" +
            "<small>" +
            score.kos[i] +
            " KO</small><b>" +
            icon("crown") +
            " " +
            score.wins[i] +
            "</b></div>",
        )
        .join("") +
      '<p class="fine">' +
      (live
        ? t("Rematch votes", "Votos para la revancha") +
          " " +
          names.filter((_, i) => ready & (1 << i)).length +
          " / " +
          names.filter((_, i) => present & (1 << i)).length
        : won
          ? t("Crown earned", "Corona conseguida") +
            " · " +
            names[seat] +
            " · " +
            levelNames()[record.level]
          : t(
              "Try planting a second bomb in the path of the first blast.",
              "Probá poner otra bomba en el camino de la primera explosión.",
            )) +
      "</p>" +
      (live && !(present & (present - 1))
        ? "<p>" + t("Everyone else has left.", "Los demás se fueron.") + "</p>"
        : button(
            live ? "vote" : "start",
            icon("play") + (again ? t("Cancel vote", "Cancelar voto") : t("Rematch", "Revancha")),
          )) +
      (live ? "" : button("solo", t("Change spirit", "Cambiar espíritu"), "plain")) +
      button("home", t("Main menu", "Menú principal"), "plain"),
    false,
  );
}
