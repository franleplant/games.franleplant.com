import { courses } from "../src/courses.ts";

export type Game = {
  slug: string;
  name: string;
  genre: string;
  description: string;
};
export function readGame(slug: string, data: unknown): Game {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || ["sky-rush", "covers"].includes(slug)) {
    throw new Error(`Invalid or reserved game directory: ${slug}`);
  }
  function field(key: string) {
    const value = (data as Record<string, unknown> | null)?.[key];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`games/${slug}/game.json needs a nonempty ${key}`);
    }
    return value.trim();
  }
  return {
    slug,
    name: field("name"),
    genre: field("genre"),
    description: field("description"),
  };
}

function tracks() {
  return `<section class="tracks" aria-label="Sky Rush course selection">
    <div class="rail-head">
      <h3><svg><use href="#flag"/></svg>Sky Rush courses</h3>
      <div class="nav">
        <button class="left" aria-label="Previous courses"><svg><use href="#chevron"/></svg></button>
        <button class="right" aria-label="Next courses"><svg><use href="#chevron"/></svg></button>
      </div>
    </div>
    <div class="rail">${courses
      .map(
        (c, i) => `
      <a class="tile" href="sky-rush/?course=${i + 1}" data-key="skyrush-best-${i}" data-name="${c.name}">
        <img src="covers/course-${i + 1}.jpg" alt="" width="600" height="360" loading="lazy">
        <span class="num">${String(i + 1).padStart(2, "0")}</span>
        <div class="tile-body">
          <h4>${c.name}</h4>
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

function card(game: Game, featured: boolean) {
  const title = escape(game.name);
  return `<a class="card" id="${game.slug}" href="${game.slug}/" aria-label="Play ${title}">
    <img src="${game.slug}/cover.jpg" alt=""${featured ? "" : ' loading="lazy"'}>
    ${featured ? '<span class="new">New</span>' : ""}
    <div class="caption">
      <span class="launch"><svg><use href="#play"/></svg></span>
      <span class="genre">${escape(game.genre)}</span>
      <h2>${title}</h2>
      <p>${escape(game.description)}</p>
    </div>
  </a>`;
}

const featured = new Set(["bellbound", "orbit-putt", "petal-keep"]);

export function shelves(games: Game[]) {
  const latest = games.filter((game) => featured.has(game.slug));
  const more = games.filter((game) => !featured.has(game.slug));
  return { latest, more };
}

function shelf(games: Game[], isNew: boolean) {
  if (!games.length) return "";
  return `<section class="shelf${isNew ? " featured" : ""}" aria-label="${isNew ? "New games" : "More games"}">
    ${games.map((game) => card(game, isNew)).join("")}
  </section>`;
}

export function library(games: Game[]) {
  const { latest, more } = shelves(games);
  return `<article class="game" id="sky-rush">
      <a class="cover" href="sky-rush/" aria-label="Play Sky Rush">
        <img src="covers/sky-rush.jpg" fetchpriority="high" width="1920" height="960" alt="">
        <div class="intro">
          <span class="genre"><i></i>Air racing</span>
          <h2>Sky <em>Rush</em></h2>
          <p>Fly through the rings, chain boosts and race the clock across nine island courses.</p>
          <strong class="play"><svg><use href="#play"/></svg>Play now</strong>
        </div>
      </a>
    </article>
    ${shelf(latest, true)}
    ${shelf(more, false)}
    ${tracks()}`;
}
