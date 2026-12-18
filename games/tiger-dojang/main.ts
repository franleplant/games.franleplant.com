import { course, grade, type Track } from "./curriculum.ts";
import {
  begin,
  dictionary,
  exam,
  matches,
  matchRounds,
  missed,
  random,
  saveResult,
  score,
  stars,
  type Mode,
  type RecordBook,
  type Run,
} from "./game.ts";
import type { Card, Pair } from "./vocabulary.ts";
import { badge, icon, ribbon } from "./art.ts";
import { illustration, numeral, canGuessBySight } from "./illustrations.ts";
import { say, silence, stop, ring } from "./sound.ts";

const main = document.querySelector("main")!;
const tools = document.querySelector<HTMLElement>("#tools")!;
const dialog = document.querySelector("dialog")!;
const toast = document.querySelector<HTMLElement>("#message")!;
const params = new URLSearchParams(location.search);
const key = "tiger-dojang-v1";
type Language = "es" | "en";
type Profile = {
  lang: Language;
  track: Track;
  levels: Record<Track, number>;
  muted: boolean;
  book: RecordBook;
  run?: Run;
};

function load(): Profile {
  const start: Profile = {
    lang: navigator.language.startsWith("es") ? "es" : "en",
    track: "itf",
    levels: { itf: 0, kukki: 0 },
    muted: false,
    book: {},
  };
  try {
    const data: Profile = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      data &&
      (data.lang === "en" || data.lang === "es") &&
      (data.track === "itf" || data.track === "kukki") &&
      [data.levels.itf, data.levels.kukki].every((i) => Number.isInteger(i) && i >= 0 && i <= 10) &&
      data.book &&
      typeof data.book === "object"
    ) {
      for (const track of ["itf", "kukki"] as const) {
        const entries = data.book[track];
        if (entries && typeof entries !== "object") delete data.book[track];
        else if (entries)
          for (const [index, entry] of Object.entries(entries)) {
            if (
              !entry ||
              typeof entry !== "object" ||
              (entry.best !== undefined &&
                (!Number.isInteger(entry.best) || entry.best < 0 || entry.best > 10))
            )
              delete entries[Number(index)];
          }
      }
      const r = data.run;
      if (
        r &&
        (!["learn", "match", "exam"].includes(r.mode) ||
          !Number.isInteger(r.seed) ||
          !Number.isInteger(r.page) ||
          r.page < 0 ||
          ![r.answers, r.found, r.retry].every(
            (a) => Array.isArray(a) && a.every(Number.isInteger),
          ))
      )
        delete data.run;
      return data;
    }
  } catch {}
  return start;
}
const profile = load();
const language = params.get("lang");
if (language === "es" || language === "en") profile.lang = language;
let track = profile.track;
let levels = course(track);
let level = profile.levels[track];
let run = profile.run;
let selected: number | undefined;
let wrong: number | undefined;
let messageTimer = 0;
let saving = true;
const t = (es: string, en: string) => (profile.lang === "es" ? es : en);
const local = ([es, en]: Pair) => t(es, en);
const names = {
  learn: ["Aprender", "Learn"],
  match: ["Parejas", "Match"],
  exam: ["Simulacro", "Practice test"],
} satisfies Record<Mode, Pair>;
const modes: Mode[] = ["learn", "match", "exam"];
const program = () => (track === "itf" ? "ITF · Tul" : "Kukkiwon · Taegeuk");
const deck = () => levels[level];
const test = () => exam(levels, level, random(run!.seed));
const pairs = () => matchRounds(deck().cards, random(run!.seed))[run!.page];
const record = (i = level) => profile.book[track]?.[i];
const points = () => levels.reduce((sum, _, i) => sum + stars(record(i)).filter(Boolean).length, 0);
const star = (earned: boolean) => icon("star", earned ? "gold" : "empty");
const sound = (effect: Parameters<typeof ring>[0]) => {
  if (!profile.muted) ring(effect);
};
function notify(text: string) {
  toast.textContent = text;
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => (toast.textContent = ""), 3500);
}
function save() {
  profile.levels[track] = level;
  profile.track = track;
  profile.run = run;
  try {
    localStorage.setItem(key, JSON.stringify(profile));
  } catch {
    if (saving)
      notify(t("El progreso solo dura esta sesión.", "Progress lasts for this session only."));
    saving = false;
  }
}
function speak(key: string) {
  if (profile.muted) {
    profile.muted = false;
    toolbar();
    save();
  }
  void say(key, () => notify(t("No se pudo reproducir el audio.", "Audio could not play.")));
}
function toolbar() {
  document.documentElement.lang = profile.lang;
  tools.innerHTML = `<button class="pill" data-act="words">${icon("book")}<span>${t("Diccionario", "Dictionary")}</span></button>
 <div class="pill languages">${["es", "en"].map((l) => `<button lang="${l}" aria-label="${l === "es" ? "Español" : "English"}" aria-pressed="${profile.lang === l}" data-act="${l}">${l.toUpperCase()}</button>`).join("")}</div>
 <button class="pill" aria-label="${profile.muted ? t("Activar sonido", "Turn sound on") : t("Silenciar", "Mute")}" data-act="sound">${icon(profile.muted ? "mute" : "audio")}</button>`;
}
function menu() {
  const d = deck();
  const marks = stars(record());
  const info = [
    `${d.cards.length} ${t("fichas", "cards")}`,
    t("Uní dibujos", "Match pictures"),
    record()?.best !== undefined
      ? `${t("Récord", "Best")} ${record()?.best}/10`
      : t("10 preguntas", "10 questions"),
  ];
  return `<section class="lobby">
 <div class="row preset">
 <button data-act="style">${program()} ${icon("down")}</button>
 <button data-act="belts" aria-label="${t("Estrellas y cinturones", "Stars and belts")} ${points()} / 33">${star(true)} ${points()} / 33</button>
 </div>
 <h2>${t("Elegí tu cinturón", "Choose your belt")}</h2>
 <div class="carousel">
 <button class="circle" aria-label="${t("Cinturón anterior", "Previous belt")}" data-act="left">${icon("prev")}</button>
 <button class="belt" data-act="belts" aria-label="${t("Ver todos los cinturones", "See all belts")}">${ribbon(level)}
 <strong>${local(d.name)} ${icon("down")}</strong></button>
 <button class="circle" aria-label="${t("Cinturón siguiente", "Next belt")}" data-act="right">${icon("next")}</button>
 </div>
 <p class="subtitle">${grade(level, track)} · ${d.form || local(d.theme)}</p>
 <div class="activities">${modes
   .map(
     (m, i) => `<button class="activity ${m}" data-act="${m}">
 ${badge(m)}<span><strong>${local(names[m])}</strong><small>${info[i]}</small></span>${star(marks[i])}</button>`,
   )
   .join("")}</div>
 </section>`;
}
function bar(r: Run, total: number) {
  return `<div class="row gamebar"><button class="exit" data-act="home" aria-label="${t("Volver al menú", "Back to menu")}">${icon("prev")}</button>
 <div><small>${local(deck().name)} · ${grade(level, track)}</small><h2>${r.review ? t("Repaso", "Review") : local(names[r.mode])}</h2></div>
 <strong>${r.page + 1} / ${total}</strong></div>
 <div class="progress"><i style="width:${(100 * (r.page + 1)) / total}%"></i></div>`;
}
function voiceButton(key: string, label: string) {
  return `<button data-say="${key}" aria-label="${t("Escuchar", "Listen")} · ${label}" class="voice">${icon("audio")}</button>`;
}
function translations(c: Card) {
  return (profile.lang === "es" ? [0, 1] : [1, 0])
    .map((i) => {
      const code = i ? "en" : "es";
      return `<div class="translation" lang="${code}"><small>${code.toUpperCase()}</small><b>${c.answer[i]}</b>${voiceButton(code + "-" + c.answer[i], c.answer[i])}</div>`;
    })
    .join("");
}
function term(c: Card) {
  return `<div class="term"><div><strong>${c.prompt[0]}</strong> <span lang="ko">${c.ko}</span></div>${voiceButton("ko-" + c.ko, c.prompt[0])}</div>`;
}
function next(text: string, action = "next") {
  return `<button class="cta" data-act="${action}">${text} ${icon("next")}</button>`;
}
function lesson(r: Run) {
  const cards = deck().cards,
    c = cards[r.page];
  const drawing = illustration(c, true);
  const isNumber = numeral(c) > 0;
  const title = isNumber
    ? t("Tocá las huellas en orden", "Tap the paw prints in order")
    : c.ko
      ? t("¿Qué significa?", "What does it mean?")
      : t("Pensá la respuesta", "Think of the answer");
  const reveal = t("Ver respuesta", "Show answer");
  const answer = c.ko ? translations(c) : `<b class="fact">${local(c.answer)}</b>`;
  const front = isNumber
    ? drawing
    : `<button class="cover" data-act="reveal" aria-label="${reveal}">${drawing || `<strong>?</strong> ${t("Tocá para descubrir", "Tap to reveal")}`}</button>`;
  return `${bar(r, cards.length)}
 <div class="flash ${drawing ? "illustrated" : ""}">
 <small class="kicker">${title}</small>
 ${c.ko ? term(c) : `<h3>${local(c.prompt)}</h3>`}
 <div class="reveal" aria-live="polite">
 ${r.shown ? `<div class="answer ${isNumber ? "counting" : ""}">${drawing}<div>${answer}</div></div><p>${local(c.why)}</p>` : front}
 </div></div>
 <div class="row actions">
 <button class="circle" data-act="back" aria-label="${t("Ficha anterior", "Previous card")}" ${r.page ? "" : "disabled"}>${icon("prev")}</button>
 ${r.shown ? next(r.page === cards.length - 1 ? t("Terminar", "Finish") : t("Siguiente", "Next")) : next(reveal, "reveal")}
 </div>`;
}
function match(r: Run) {
  const { cards, order } = pairs();
  // Line up each pair as it is solved so the board becomes a vocabulary list.
  for (const index of r.found) {
    const pos = order.indexOf(index);
    [order[pos], order[index]] = [order[index], order[pos]];
  }
  const complete = r.found.length === cards.length;
  // Show labels for unfamiliar or ambiguous scenes. In round two concrete
  // words can be matched by sight alone. Children can change either aid.
  const pictures = r.pictures ?? (r.page === 1 && cards.every((c) => canGuessBySight(c)));
  function tile(i: number, left: boolean) {
    const c = cards[i],
      found = r.found.includes(i);
    const label = left
      ? r.listen && !found
        ? `${t("Oír", "Listen")} ${i + 1}`
        : c.prompt[0]
      : local(c.answer);
    const showLabel = left || found || !pictures;
    return `<button data-${left ? "word" : "meaning"}="${i}" ${found ? "disabled" : ""} aria-label="${label}"
 class="tile ${left ? "source" : "meaning"} ${left && selected === i ? "picked" : ""} ${!left && wrong === i ? "oops" : ""}">${left ? icon(found ? "check" : "audio") : illustration(c)}${showLabel ? `<span>${label}</span>` : ""}</button>`;
  }
  return `${bar(r, 2)}
 <div class="row match-intro">
 <button aria-pressed="${r.listen}" data-act="listen">${icon("audio")} ${t("Solo oído", "Listen only")}</button>
 <button aria-pressed="${pictures}" data-act="pictures">${icon("grid")} ${t("Solo dibujos", "Pictures only")}</button></div>
 <div class="pairs"><div>${cards.map((_, i) => tile(i, true)).join("")}</div><div>${order.map((i) => tile(i, false)).join("")}</div></div>
 <div class="hint" aria-live="polite">${complete ? next(r.page ? t("Terminar", "Finish") : t("Otra ronda", "Next round")) : wrong !== undefined ? t("Probá otra vez. ", "Try again. ") + local(cards[selected!].why) : selected === undefined ? t("Tocá a la izquierda y buscá el dibujo.", "Tap on the left, then find the picture.") : t("Buscá su pareja a la derecha.", "Find its match on the right.")}</div>`;
}
function quiz(r: Run) {
  const all = test(),
    questions = r.review ? missed(r, all) : all;
  const q = questions[r.page],
    c = q.card;
  const picked = (r.review ? r.retry : r.answers)[r.page],
    answered = picked !== undefined;
  const right = picked === q.correct;
  const earned = (r.review ? r.retry : r.answers).filter(
    (pick, i) => pick === questions[i].correct,
  ).length;
  const header = c.ko
    ? q.reverse
      ? t("¿Cómo se dice en coreano?", "How do you say this in Korean?")
      : t("¿Qué significa?", "What does it mean?")
    : t("Teoría", "Theory");
  return `${bar(r, questions.length)}
 <div class="question"><span class="correct-count">${icon("check")} ${earned}</span><small class="kicker">${header}</small>
 ${c.ko && !q.reverse ? term(c) : `<h3>${local(q.reverse ? c.answer : c.prompt)}</h3>`}</div>
 <div class="choices">${q.options.map((p, i) => `<button data-option="${i}" ${answered ? "disabled" : ""} class="${answered && i === q.correct ? "yes" : picked === i ? "no" : ""}"><span>${i + 1}</span>${local(p)}${answered && i === q.correct ? icon("check") : picked === i ? icon("close") : ""}</button>`).join("")}</div>
 <div aria-live="polite">${
   answered
     ? `<div class="explain ${right ? "positive" : ""}">${illustration(c)}<div><b>${right ? t("¡Muy bien!", "Great job!") : t("Recordá", "Remember") + " · " + local(q.options[q.correct])}</b> ${local(c.why)} ${q.reverse ? voiceButton("ko-" + c.ko, c.prompt[0]) : ""}</div></div>
 ${next(r.page === questions.length - 1 ? t("Ver resultado", "See result") : t("Siguiente", "Next"))}`
     : `<p class="hint">${r.review ? t("Practicá sin cambiar tu puntaje.", "Practice without changing your score.") : t("Con 8 aciertos ganás una estrella.", "Get 8 right to earn a star.")}</p>`
 }</div>`;
}

function result(r: Run) {
  const all = test();
  const total = r.review ? missed(r, all).length : 10;
  const correct = r.review
    ? missed(r, all).filter((q, i) => q.correct === r.retry[i]).length
    : score(r, all);
  const pass = r.mode !== "exam" || correct >= (r.review ? total : 8);
  const heading = r.review
    ? t("¡Repaso completo!", "Review complete!")
    : pass
      ? t("¡Estrella ganada!", "Star earned!")
      : t("¡Seguí practicando!", "Keep practicing!");
  const review = r.mode === "exam" && correct < total && !r.review;
  const retryTest = r.review && score(r, all) < 8;
  const forward =
    r.mode === "learn" ? "match" : r.mode === "match" ? "exam" : level === 10 ? "belts" : "advance";
  const action = review ? "review" : !pass || retryTest ? "exam" : forward;
  const label = review
    ? t("Repasar errores", "Review mistakes")
    : !pass || retryTest
      ? t("Intentar otra vez", "Try again")
      : forward === "belts"
        ? t("Ver cinturones", "See belts")
        : forward === "advance"
          ? t("Siguiente cinturón", "Next belt")
          : local(names[forward]);
  return `<div class="result">
 <div class="prize ${pass ? "won" : ""}">${pass ? '<div class="reward"></div>' : badge(r.mode)}</div>
 <h2>${heading}</h2>
 <p>${local(deck().name)} · ${local(names[r.mode])}</p>
 <strong>${r.mode === "exam" ? correct + " / " + total : r.mode === "match" ? t("Todas las parejas", "All pairs matched") : local(deck().theme)}</strong>
 <p>${r.review ? t("El repaso no cambia tu puntaje.", "Reviews keep your original score.") : r.mode === "exam" ? t("Tu mejor puntaje", "Your best score") + " · " + record()?.best + "/10" : t("¡Vamos por el próximo desafío!", "Ready for your next challenge!")}</p>
 ${next(label, action)}
 <div class="row replay"><button data-act="home">${t("Menú", "Menu")}</button><button data-act="${r.mode}">${icon("redo")} ${t("Repetir", "Play again")}</button></div>
 </div>`;
}
function render(focus = true) {
  toolbar();
  document.body.classList.toggle("playing", !!run);
  main.innerHTML = !run
    ? menu()
    : run.done
      ? result(run)
      : run.mode === "learn"
        ? lesson(run)
        : run.mode === "match"
          ? match(run)
          : quiz(run);
  if (focus) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  save();
}
function overlay(title: string, html: string) {
  dialog.innerHTML = `<div class="row dialog-head"><h2 id="dialog-title">${title}</h2><button data-act="close" aria-label="${t("Cerrar", "Close")}">${icon("close")}</button></div>${html}`;
  if (!dialog.open) dialog.showModal();
}
function belts() {
  overlay(
    t("Mi cinturón actual", "My current belt"),
    `<p>${program()} · ${t("Elegí el que usás hoy.", "Pick the belt you wear today.")}</p><div class="scroll">${levels.map((d, i) => `<button class="rank" data-level="${i}" aria-pressed="${i === level}">${ribbon(i)} <span>${local(d.name)}<small>${grade(i, track)} · ${d.form ? d.form + " · " : ""}${local(d.theme)}</small></span><span class="stars">${stars(record(i)).map(star).join("")}</span></button>`).join("")}</div>`,
  );
  dialog.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
}
function styles() {
  overlay(
    t("¿Qué formas practicás?", "Which forms do you practice?"),
    `
 <p>${t("Elegí el programa que usa tu escuela.", "Pick the program used by your school.")}</p>
 ${(["itf", "kukki"] as const).map((k) => `<button class="track" data-track="${k}" aria-pressed="${track === k}"><span>${k === "itf" ? "ITF · Tul" : "Kukkiwon · Taegeuk"}<small>${k === "itf" ? "Chon-Ji, Dan-Gun, Do-San…" : "Il Jang, I Jang, Sam Jang…"}</small></span>${k === track ? icon("check") : icon("next")}</button>`).join("")}
 <p>${t("Estos recorridos son para practicar. Los colores, las palabras y el temario pueden variar. Confirmalos con tu profe. Cada programa guarda sus estrellas por separado.", "These are practice guides. Belt colors, spellings and exam topics vary. Check with your instructor. Each program saves its own stars.")}</p>`,
  );
}
function words() {
  overlay(
    t("Diccionario", "Dictionary"),
    `<input type="search" aria-label="${t("Buscar", "Search")}" placeholder="${t("Buscá en español, inglés o coreano", "Search English, Spanish or Korean")}"><div class="scroll"></div>`,
  );
  const list = dialog.querySelector(".scroll")!;
  const input = dialog.querySelector("input")!;
  const vocab = dictionary(levels);
  function show() {
    const filtered = vocab.filter((c) => matches(c, input.value));
    list.innerHTML =
      filtered
        .map(
          (c) =>
            `<section class="entry"><div class="dictionary-word">${illustration(c)}${term(c)}</div>${translations(c)}</section>`,
        )
        .join("") || `<p>${t("Probá con otra palabra.", "Try another word.")}</p>`;
    list.scrollTop = 0;
  }
  input.oninput = show;
  show();
}
function finish() {
  const r = run!;
  r.done = true;
  const points = r.mode === "exam" ? score(r, test()) : 0;
  if (!r.review) saveResult(profile.book, track, level, r.mode, points);
  sound("win");
}
function forward() {
  const r = run!;
  if (r.mode === "learn") {
    if (!r.shown) r.shown = true;
    else if (r.page === deck().cards.length - 1) finish();
    else {
      r.page++;
      r.shown = false;
    }
  } else if (r.mode === "match") {
    if (r.found.length !== pairs().cards.length) return;
    if (r.page === 1) finish();
    else {
      r.page++;
      r.found = [];
    }
  } else {
    const answers = r.review ? r.retry : r.answers;
    if (answers[r.page] === undefined) return;
    if (r.page + 1 === (r.review ? missed(r, test()).length : 10)) finish();
    else r.page++;
  }
}
function choose(i: number) {
  const r = run!;
  const answers = r.review ? r.retry : r.answers;
  if (answers.length !== r.page) return;
  const all = test();
  const q = (r.review ? missed(r, all) : all)[r.page];
  answers.push(i);
  sound(i === q.correct ? "good" : "again");
  render();
  const cta = main.querySelector(".cta");
  if (cta && cta.getBoundingClientRect().bottom > innerHeight)
    cta.scrollIntoView({ block: "nearest" });
}
function act(action: string) {
  stop();
  switch (action) {
    case "words":
      words();
      return;
    case "belts":
      belts();
      return;
    case "style":
      styles();
      return;
    case "close":
      dialog.close();
      return;
    case "sound":
      profile.muted = !profile.muted;
      if (profile.muted) {
        silence();
        if (run) run.listen = false;
      } else sound("select");
      break;
    case "es":
    case "en":
      profile.lang = action;
      if (params.has("lang")) {
        params.set("lang", action);
        history.replaceState(null, "", "?" + params + location.hash);
      }
      break;
    case "left":
    case "right":
    case "advance":
      level = (level + (action === "left" ? 10 : 1)) % 11;
      run = undefined;
      sound("select");
      break;
    case "home":
      run = undefined;
      break;
    case "learn":
    case "match":
    case "exam":
      run = begin(action);
      selected = wrong = undefined;
      sound("select");
      break;
    case "review":
      run!.done = false;
      run!.review = true;
      run!.page = 0;
      break;
    case "reveal":
      run!.shown = true;
      sound("select");
      break;
    case "back":
      if (run!.page > 0) {
        run!.page--;
        run!.shown = true;
      }
      break;
    case "pictures":
      run!.pictures =
        main.querySelector('[data-act="pictures"]')?.getAttribute("aria-pressed") !== "true";
      break;
    case "listen":
      run!.listen = !run!.listen;
      if (run!.listen) profile.muted = false;
      break;
    case "next":
      forward();
      break;
  }
  render();
}
document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest("button");
  if (!button || button.disabled) return;
  const {
    say: clip,
    act: action,
    level: rank,
    track: preset,
    option,
    word,
    meaning,
  } = button.dataset;
  if (clip) {
    if (button.closest(".paws")) {
      main
        .querySelectorAll(".paws button")
        .forEach((p) => p.classList.toggle("counted", p === button));
    }
    return speak(clip);
  }
  if (action) return act(action);
  if (rank !== undefined || preset) {
    dialog.close();
    if (preset) {
      track = preset as Track;
      levels = course(track);
      level = profile.levels[track];
    } else level = Number(rank);
    return act("home");
  }
  if (option !== undefined) return choose(Number(option));
  if (word !== undefined) {
    selected = Number(word);
    wrong = undefined;
    if (!profile.muted) speak("ko-" + pairs().cards[selected].ko!);
  } else if (meaning !== undefined) {
    if (selected === undefined) {
      notify(t("Primero tocá la palabra coreana.", "Choose the Korean word first."));
      return;
    }
    stop();
    if (Number(meaning) === selected) {
      run!.found.push(selected);
      wrong = selected = undefined;
      sound("good");
    } else {
      wrong = Number(meaning);
      sound("again");
    }
  }
  render(false);
  if (run?.mode === "match") {
    const target =
      selected === undefined
        ? ".pairs button[data-word]:enabled, .cta"
        : ".pairs button[data-meaning]:enabled";
    main.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }
});
dialog.onclose = () => stop();
dialog.onclick = (event) => {
  if (event.target === dialog) {
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close();
  }
};
document.addEventListener("keydown", (e) => {
  if (dialog.open || e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
  if (e.key === "Escape") {
    act("home");
    return;
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const left = e.key === "ArrowLeft";
    if (!run) act(left ? "left" : "right");
    else if (run.mode === "learn" && !run.done) act(left ? "back" : "next");
    return;
  }
  if (run?.mode === "exam" && !run.done && /^[123]$/.test(e.key)) {
    stop();
    choose(Number(e.key) - 1);
  }
  if (e.key === "Enter" && (e.target === main || e.target === document.body)) {
    e.preventDefault();
    main.querySelector<HTMLButtonElement>(".cta, .activity.learn")?.click();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) silence();
});
try {
  render(false);
} catch {
  run = undefined;
  render(false);
}
