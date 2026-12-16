import { courses } from "../src/courses.ts";

type Game = {
  slug: string;
  name: string;
  genre: string;
  description: string;
  courses?: ReadonlyArray<{ name: string; difficulty: string; count: number }>;
  scoreKey?: string;
};
export const games: Game[] = [
  {
    slug: "sky-rush",
    name: "Sky Rush",
    genre: "Air racing",
    description: "Fly through the rings, chain boosts and race the clock across nine island courses.",
    courses,
    scoreKey: "skyrush-best-",
  },
];

function tracks(game: Game) {
  if (!game.courses) return "";
  return `<section class="tracks" aria-label="${game.name} course selection">
    <div class="rail-head">
      <h3><svg><use href="#flag"/></svg>Choose a course</h3>
      <div class="nav">
        <button class="left" aria-label="Previous courses"><svg><use href="#chevron"/></svg></button>
        <button class="right" aria-label="Next courses"><svg><use href="#chevron"/></svg></button>
      </div>
    </div>
    <div class="rail">${game.courses
      .map(
        (c, i) => `
      <a class="tile" href="${game.slug}/?course=${i + 1}" data-key="${game.scoreKey}${i}" data-name="${c.name}">
        <img src="covers/course-${i + 1}.jpg" alt="" width="600" height="360">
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

export function library() {
  return games
    .map((game) => {
      const words = game.name.split(" ");
      const title =
        words.length > 1 ? words.slice(0, -1).join(" ") + " <em>" + words.at(-1) + "</em>" : game.name;
      return `<article class="game" id="${game.slug}">
      <a class="cover" href="${game.slug}/" aria-label="Play ${game.name}">
        <img src="covers/${game.slug}.jpg" fetchpriority="high" width="1920" height="960" alt="">
        <div class="intro">
          <span class="genre"><i></i>${game.genre}</span>
          <h2>${title}</h2>
          <p>${game.description}</p>
          <strong class="play"><svg><use href="#play"/></svg>Play now</strong>
        </div>
      </a>
      ${tracks(game)}
    </article>`;
    })
    .join("");
}
