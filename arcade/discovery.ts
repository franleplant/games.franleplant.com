import { escape, type Game } from "./catalog.ts";

export const origin = "https://games.franleplant.com";
export const sky: Game = {
  slug: "sky-rush",
  name: "Sky Rush",
  genre: "3D air racing",
  description:
    "Fly a stunt plane through nine island courses. Chain boosts, chase gold medals and beat your best times.",
};

export function gameUrl(slug = "") {
  return slug ? `${origin}/${slug}/` : origin + "/";
}

export function sitemap(games: Game[]) {
  const urls = [gameUrl(), ...games.map((game) => gameUrl(game.slug))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>\n`;
}

export function metadata(games: Game[], game?: Game) {
  const url = gameUrl(game?.slug);
  const image =
    game && game.slug !== sky.slug ? url + "cover.jpg" : origin + "/covers/sky-rush.jpg";
  const name = game?.name ?? "Franleplant Arcade";
  const title = game
    ? `${name} | ${game.genre} browser game`
    : "Franleplant Arcade | Free browser games for mobile and desktop";
  const description = game
    ? `${game.description} Play free on mobile or desktop.`
    : "Play free browser games on mobile and desktop. Try 3D mini golf, garden tower defense, platform adventures, air racing, puzzles and two-player raft duels.";
  const schema = {
    "@context": "https://schema.org",
    name,
    url,
    image,
    description,
    isAccessibleForFree: true,
    ...(game
      ? {
          "@type": "VideoGame",
          genre: game.genre,
          gamePlatform: "Web browser",
          applicationCategory: "Game",
          inLanguage: "en",
        }
      : {
          "@type": "CollectionPage",
          mainEntity: {
            "@type": "ItemList",
            itemListElement: games.map((item, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: item.name,
              url: gameUrl(item.slug),
            })),
          },
        }),
  };
  return `<title>${escape(title)}</title>
    <meta name="description" content="${escape(description)}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Franleplant Arcade">
    <meta property="og:title" content="${escape(title)}">
    <meta property="og:description" content="${escape(description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:alt" content="${escape(game?.name ?? sky.name)} gameplay">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<", "\\u003c")}</script>`;
}
