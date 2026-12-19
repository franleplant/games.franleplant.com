import { courses } from "../src/courses.ts";

export type Game = {
  lang?: "en" | "es";
  slug: string;
  name: string;
  genre: string;
  description: string;
  start: string;
  keyboard: string;
  pointer: string;
  tip: string;
  webgl?: boolean;
  onlineDuel?: boolean;
  onlineCoop?: boolean;
  onlineArena?: boolean;
};
export function readGame(slug: string, data: unknown): Game {
  if (
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
    ["sky-rush", "covers", "daily", "guides", "count"].includes(slug)
  ) {
    throw new Error(`Invalid or reserved game directory: ${slug}`);
  }
  const fields = data as Record<string, unknown> | null;
  function field(key: string) {
    const value = fields?.[key];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`games/${slug}/game.json needs a nonempty ${key}`);
    }
    return value.trim();
  }
  function flag(key: string) {
    const value = fields?.[key];
    if (value === undefined) return false;
    if (typeof value !== "boolean")
      throw new Error(`games/${slug}/game.json needs a boolean ${key}`);
    return value;
  }
  const lang = fields?.lang ?? "en";
  if (lang !== "en" && lang !== "es") throw new Error(`Unsupported game language: ${slug}`);
  return {
    slug,
    lang,
    name: field("name"),
    genre: field("genre"),
    description: field("description"),
    start: field("start"),
    keyboard: field("keyboard"),
    pointer: field("pointer"),
    tip: field("tip"),
    webgl: flag("webgl"),
    onlineDuel: flag("onlineDuel"),
    onlineCoop: flag("onlineCoop"),
    onlineArena: flag("onlineArena"),
  };
}

function tracks() {
  return `<section id="courses" class="tracks" aria-label="Sky Rush course selection">
    <div class="rail-head">
      <h2><svg><use href="#flag"/></svg>Sky Rush courses</h2>
      <div class="nav">
        <button class="left" aria-label="Previous courses"><svg><use href="#chevron"/></svg></button>
        <button class="right" aria-label="Next courses"><svg><use href="#chevron"/></svg></button>
      </div>
    </div>
    <div class="rail">${courses
      .map(
        (c, i) => `
      <a class="tile" href="sky-rush/?course=${i + 1}" data-key="skyrush-best-${i}" data-name="${c.name}" aria-label="Sky Rush course ${i + 1}, ${c.name}, ${c.difficulty}, ${c.count} rings">
        <img src="covers/course-${i + 1}.jpg" alt="" width="600" height="360" loading="lazy">
        <span class="num">${String(i + 1).padStart(2, "0")}</span>
        <div class="tile-body">
          <h3>${c.name}</h3>
          <span class="details"><span class="rank" data-grade="${c.difficulty}">${c.difficulty}</span> · ${c.count} rings</span>
        </div>
        <span class="jump"><svg><use href="#chevron"/></svg></span>
      </a>`,
      )
      .join("")}
    </div>
  </section>`;
}

export function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const sky: Game = {
  slug: "sky-rush",
  name: "Sky Rush",
  genre: "3D air racing",
  description:
    "Fly a stunt plane through nine island courses. Chain boosts, chase gold medals and beat your best times.",
  webgl: true,
  start:
    "Select a course with the arrows and choose Play. Palm Bay has 16 stationary rings for your first flight.",
  keyboard:
    "Steer with A and D. S climbs and W dives. Hold Space to boost. P pauses and R restarts.",
  pointer:
    "Drag sideways to turn, down to climb or up to dive. Double-tap for a boost or hold the lightning button.",
  tip: "Aim for the center of each ring to refill more boost. Blue rings move. Each miss adds three seconds.",
};

export const daily: Game = {
  slug: "daily",
  name: "Lotus Leap Daily",
  genre: "Daily logic puzzle",
  description:
    "Hop across the lily pads and reach the lotus last. Everyone gets the same new puzzle at midnight UTC. Share your result without giving away the route.",
  start:
    "Hop to the nearest pad in a straight line, even across water. Each pad sinks when you leave it. Clear every pad before the lotus.",
  keyboard: "Use arrows or WASD to hop. Z undoes a hop, H gives a hint and R restarts the pond.",
  pointer:
    "Tap a glowing pad or swipe in the direction you want to hop. Tap Hint for the next move.",
  tip: "Each daily pond has one solution. Solve consecutive days to grow your streak in this browser. Replaying a past puzzle leaves it unchanged.",
};

export function cover(game: Game) {
  if (game.slug === daily.slug) return "lotus-leap/cover.jpg";
  return game.slug === sky.slug ? "covers/sky-rush.jpg" : game.slug + "/cover.jpg";
}

function card(game: Game, featured: boolean) {
  const title = escape(game.name);
  const spanish = game.lang === "es";
  const label = spanish ? `Jugar a ${title}` : `Play ${title}`;
  return `<a class="card" id="${game.slug}" href="${game.slug}/"${spanish ? ' lang="es"' : ""} aria-label="${label}" aria-description="${escape(game.genre)}. ${escape(game.description)}">
    <img src="${cover(game)}" alt=""${featured ? "" : ' loading="lazy"'}>
    <div class="caption">
      <span class="launch"><svg><use href="#play"/></svg></span>
      <span class="genre">${escape(game.genre)}</span>
      <h2>${title}</h2>
      ${featured ? "" : "<p>" + escape(game.description) + "</p>"}
    </div>
  </a>`;
}

const stories = new Map([
  ["fusefall", "Solo or 2–4 online"],
  ["ashen-vow", "Endless run"],
  ["stormline", "Solo or 2 online"],
  ["redline-meridian", "6 chapters · 18 missions"],
  ["velvet-hour", "7 heists · 3 endings"],
  ["whales-of-vesper", "Best with keyboard & mouse"],
  ["far-choir", "Best with keyboard & mouse"],
]);
const featured = [...stories.keys(), "correo-de-nube", "wake-riot", "cinderwake", "trestle-tide"];

export function shelves(games: Game[]) {
  const latest = featured.flatMap((slug) => games.filter((game) => game.slug === slug));
  if (!latest.length) return { latest: [sky], more: games };
  return {
    latest,
    more: [sky, ...games.filter((game) => !featured.includes(game.slug))],
  };
}

function spotlight(game: Game, index: number) {
  const title = escape(game.name);
  const heading = title.replace(/ (\S+)$/, " <em>$1</em>");
  const detail = stories.get(game.slug);
  return `<a class="cover" id="${game.slug}" href="${game.slug}/" aria-label="Play ${title}" aria-description="${escape(game.description)}">
    <img src="${cover(game)}" ${index < 2 ? 'fetchpriority="high"' : 'loading="lazy"'} alt="">
    <div class="intro">
      <span class="genre"><i></i>${escape(game.genre)}</span>
      <h2>${heading}</h2>
      <p>${escape(game.description)}</p>
      <span class="start"><strong class="play"><svg><use href="#play"/></svg>Play now</strong>
      ${detail ? `<span class="devices">${escape(detail)}</span>` : ""}</span>
    </div>
  </a>`;
}

export function library(games: Game[]) {
  const { latest, more } = shelves(games);
  const covers = latest.filter((game) => stories.has(game.slug) || game === sky);
  const picks = latest.filter((game) => !covers.includes(game));
  const challenge = games.some((game) => game.slug === "lotus-leap")
    ? `<a class="daily" href="daily/" id="daily" aria-label="Play Lotus Leap Daily" aria-description="${escape(daily.description)}">
        <img src="${cover(daily)}" alt="">
        <span><strong>Lotus Leap</strong><small>Daily puzzle</small></span>
        <span class="goal">Sink every lily pad. Land on the lotus last.</span>
        <b><span>Play today</span><svg><use href="#play"/></svg></b>
      </a>`
    : "";
  return `${challenge}
    ${covers.length ? '<section class="stories" aria-label="Spotlight">' + covers.map(spotlight).join("") + "</section>" : ""}
    ${picks.length ? '<section class="featured" aria-label="Featured games">' + picks.map((game) => card(game, true)).join("") + "</section>" : ""}
    ${more.length ? '<section class="shelf" aria-label="More games">' + more.map((game) => card(game, false)).join("") + "</section>" : ""}
    ${tracks()}`;
}
