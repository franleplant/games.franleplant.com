import { cover, daily, sky, escape, type Game } from "./catalog.ts";

export const origin = "https://games.franleplant.com";
export { sky };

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
  const image = gameUrl() + cover(game ?? games[0] ?? sky);
  const name = game?.name ?? "Franleplant Arcade";
  const spanish = game?.lang === "es";
  const imageAlt = spanish
    ? `Partida de ${name}`
    : `${game?.name ?? games[0]?.name ?? sky.name} gameplay`;
  const title =
    game?.slug === daily.slug
      ? "Lotus Leap Daily | Free daily logic puzzle"
      : game
        ? `${name} | ${game.genre}${spanish ? "" : " browser game"}`
        : "Franleplant Arcade | Free browser games for mobile and desktop";
  const description = game
    ? `${game.description} ${spanish ? "Jugá gratis en celular o computadora." : "Play free on mobile or desktop."}`
    : "Solve today's Lotus Leap puzzle, explore a city above the clouds or race powerboats. Play free browser games on desktop and mobile.";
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
          inLanguage: game.lang ?? "en",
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
  const feed =
    !game || game.slug === daily.slug
      ? `\n    <link rel="alternate" type="application/rss+xml" title="Lotus Leap Daily" href="${origin}/daily/feed.xml">`
      : "";
  return `<title>${escape(title)}</title>${feed}
    <meta name="description" content="${escape(description)}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Franleplant Arcade">
    <meta property="og:title" content="${escape(title)}">
    <meta property="og:description" content="${escape(description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:alt" content="${escape(imageAlt)}">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<", "\\u003c")}</script>`;
}
