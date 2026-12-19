import { courses } from "../src/courses.ts";
import { launch } from "../games/lotus-leap/daily.ts";
import { cover, daily, escape, sky, type Game } from "./catalog.ts";
import { gameUrl, origin } from "./discovery.ts";

const flights = courses.map(({ name, difficulty, count }, i) => ({
  name,
  difficulty,
  rings: count,
  url: gameUrl(sky.slug) + "?course=" + (i + 1),
}));

function gameInfo(game: Game) {
  const url = gameUrl(game.slug);
  return {
    slug: game.slug,
    name: game.name,
    genre: game.genre,
    description: game.description,
    language: game.lang ?? "en",
    url,
    guide: gameUrl("guides") + "#" + game.slug,
    markdown: url + "index.md",
    image: gameUrl() + cover(game),
    players: game.onlineArena ? [1, 2, 3, 4] : game.onlineDuel || game.onlineCoop ? [1, 2] : [1],
    modes: game.onlineArena
      ? ["solo-with-cpu", "online-arena"]
      : game.onlineCoop
        ? ["solo-with-cpu", "online-coop"]
        : game.onlineDuel
          ? ["solo-practice", "online-duel"]
          : ["single-player"],
    requiresWebGL2: !!game.webgl,
    start: game.start,
    controls: { keyboard: game.keyboard, pointerAndTouch: game.pointer },
    tip: game.tip,
    ...(game.slug === sky.slug && { courses: flights }),
    ...(game.slug === daily.slug && {
      daily: { reset: "00:00 UTC", firstDay: launch, replay: url + "?day=YYYY-MM-DD" },
    }),
  };
}

export function catalogData(games: Game[]) {
  return {
    name: "Franleplant Arcade",
    url: gameUrl(),
    guides: gameUrl("guides"),
    free: true,
    accountRequired: false,
    requiresJavaScript: true,
    games: games.map(gameInfo),
  };
}

function markdownText(value: string) {
  return value.replace(/[\\[\]*_`<>]/g, "\\$&").replace(/\s+/g, " ");
}

export function llms(games: Game[]) {
  return `# Franleplant Arcade

> Free browser games for desktop and mobile. No account or installation required.

Playing requires JavaScript. Each guide lists the first action, controls and graphics requirements. Progress is stored in the current browser. Open the play link to start a game. Press Tab on a fresh game page to reveal its guide link.

## Arcade

- [All games](${gameUrl()})
- [Game guides](${gameUrl("guides")})
- [JSON catalog with controls, player counts and deep links](${origin}/catalog.json)

## Games

${games.map((game) => `- [${markdownText(game.name)}](${gameUrl(game.slug)}index.md) — ${markdownText(game.genre)}. ${markdownText(game.description)} [${game.lang === "es" ? "Jugar" : "Play"}](${gameUrl(game.slug)})`).join("\n")}
`;
}

function players(game: Game) {
  if (game.onlineArena) return "1 player vs CPU or 2–4 online";
  if (game.onlineCoop) return "1 player with CPU or 2 online co-op";
  if (game.onlineDuel) return "1 player vs CPU or 2 online";
  return game.lang === "es" ? "1 jugador" : "1 player";
}

function instructions(game: Game) {
  const es = game.lang === "es";
  return [
    [es ? "Cómo empezar" : "Getting started", game.start],
    [es ? "Teclado" : "Keyboard", game.keyboard],
    [es ? "Mouse y pantalla táctil" : "Mouse and touch", game.pointer],
    [es ? "Consejo" : "Tip", game.tip],
  ];
}

export function markdown(game: Game) {
  const info = gameInfo(game);
  const es = game.lang === "es";
  const requirements = es
    ? "Gratis en el navegador con JavaScript. Sin registro."
    : "Free in a browser with JavaScript. No account required.";
  const levels = info.courses
    ?.map((c) => `- [${c.name}](${c.url}) — ${c.difficulty}, ${c.rings} rings`)
    .join("\n");
  const replay =
    info.daily &&
    `For a past pond, use ${info.daily.replay} with a UTC date from ${launch} through today.`;
  return `# ${markdownText(game.name)}

[${es ? "Jugar a" : "Play"} ${markdownText(game.name)}](${info.url}) · ${markdownText(game.genre)} · ${players(game)}

${markdownText(game.description)}

${requirements}${game.webgl ? " WebGL 2 required." : ""}

${instructions(game)
  .map(([heading, text]) => `## ${heading}\n\n${markdownText(text)}`)
  .join("\n\n")}
${levels ? "\n## Courses\n\n" + levels + "\n" : ""}${replay ? "\n" + replay + "\n" : ""}
[Franleplant Arcade](${gameUrl()}) · [${es ? "Guía" : "Game guide"}](${info.guide})
`;
}

export function guideIndex(games: Game[]) {
  return games
    .map(
      (game) => `<a href="#${game.slug}" lang="${game.lang ?? "en"}">
    <strong>${escape(game.name)}</strong><span>${escape(game.genre)}</span>
  </a>`,
    )
    .join("\n");
}

// The first Tab reveals a shortcut over the full-screen game. Without scripting
// this panel replaces the canvas and links to the full, static controls.
export function gameHelp(game: Game) {
  const es = game.lang === "es";
  return `<div id="arcade-help">
    <a href="../guides/#${game.slug}" rel="help" aria-describedby="arcade-start">${es ? "Cómo jugar a" : "How to play"} ${escape(game.name)}</a>
    <p id="arcade-start">${escape(game.description)} ${escape(game.start)}</p>
    <div class="no-script">
      <p>${es ? "Activá JavaScript para jugar gratis." : "Enable JavaScript to play for free."}${game.webgl ? " This game also needs WebGL 2." : ""}</p>
      <a href="../">${es ? "Volver al arcade" : "Back to the arcade"}</a>
    </div>
  </div>`;
}

export function guideArticle(game: Game) {
  const es = game.lang === "es";
  const title = escape(game.name);
  return `<article id="${game.slug}" tabindex="-1" lang="${game.lang ?? "en"}" aria-labelledby="${game.slug}-title">
    <div class="art">
      <img src="../${cover(game)}" loading="lazy" width="480" height="270" alt="">
      <a class="play" href="../${game.slug}/" aria-label="${es ? "Jugar a" : "Play"} ${title}">${es ? "Jugar" : "Play"} <span aria-hidden="true">▶</span></a>
    </div>
    <div>
      <p class="genre">${escape(game.genre)}</p>
      <h2 id="${game.slug}-title">${title}</h2>
      <p class="specs">${players(game)}${game.webgl ? " · WebGL 2" : ""}</p>
      <p>${escape(game.description)}</p>
      <dl>${instructions(game)
        .map(([label, text]) => `<dt>${label}</dt><dd>${escape(text)}</dd>`)
        .join("")}</dl>
      ${game.slug === sky.slug ? '<a href="../#courses">Choose a Sky Rush course</a> · ' : ""}
      <a href="#index">${es ? "Ver todas las guías" : "All guides"}</a>
    </div>
  </article>`;
}
