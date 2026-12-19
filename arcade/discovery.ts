import { cover, daily, sky, escape, type Game } from "./catalog.ts";

export const origin = "https://games.franleplant.com";
export { sky };

export function gameUrl(slug = "") {
  return slug ? `${origin}/${slug}/` : origin + "/";
}

export function sitemap(games: Game[]) {
  const urls = [gameUrl(), ...games.map((game) => gameUrl(game.slug)), gameUrl("guides")];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>\n`;
}

function videoGame(game: Game) {
  const url = gameUrl(game.slug);
  return {
    "@type": "VideoGame",
    "@id": url + "#game",
    name: game.name,
    url,
    image: gameUrl() + cover(game),
    description: game.description,
    genre: game.genre,
    gamePlatform: "Web browser",
    applicationCategory: "GameApplication",
    inLanguage: game.lang ?? "en",
    isAccessibleForFree: true,
    playMode: game.onlineDuel || game.onlineCoop || game.onlineArena
      ? ["https://schema.org/SinglePlayer", "https://schema.org/MultiPlayer"]
      : "https://schema.org/SinglePlayer",
    numberOfPlayers: {
      "@type": "QuantitativeValue",
      minValue: 1,
      maxValue: game.onlineArena ? 4 : game.onlineDuel || game.onlineCoop ? 2 : 1,
    },
    gameTip: { "@type": "CreativeWork", url: gameUrl("guides") + "#" + game.slug },
    potentialAction: { "@type": "PlayAction", target: url },
  };
}

export function metadata(games: Game[], page?: Game | "guides") {
  const guides = page === "guides";
  const game = guides ? undefined : page;
  const url = gameUrl(guides ? "guides" : game?.slug);
  const image = gameUrl() + cover(game ?? games[0] ?? sky);
  const name = game?.name ?? (guides ? "Game guides" : "Franleplant Arcade");
  const spanish = game?.lang === "es";
  const imageAlt = spanish
    ? `Partida de ${name}`
    : `${game?.name ?? games[0]?.name ?? sky.name} gameplay`;
  const title =
    game?.slug === daily.slug
      ? "Lotus Leap Daily | Free daily logic puzzle"
      : game
        ? `${name} | ${game.genre}${spanish ? "" : " browser game"}`
        : guides
          ? "Game guides and controls | Franleplant Arcade"
          : "Franleplant Arcade | Free browser games for mobile and desktop";
  const description = game
    ? `${game.description} ${spanish ? "Jugá gratis en celular o computadora." : "Play free on mobile or desktop."}`
    : guides
      ? "Learn how to start each Franleplant Arcade game, use keyboard and touch controls, and play Bump Bay with a friend."
      : "Play free browser games on mobile or desktop without an account. Solve Lotus Leap Daily, challenge a friend in Bump Bay or fly through Sky Rush.";
  const schema = {
    "@context": "https://schema.org",
    isPartOf: {
      "@type": "WebSite",
      "@id": gameUrl() + "#website",
      name: "Franleplant Arcade",
      url: gameUrl(),
    },
    ...(game
      ? { ...videoGame(game), description }
      : {
          "@type": "CollectionPage",
          "@id": url + "#page",
          name,
          url,
          image,
          description,
          inLanguage: "en",
          isAccessibleForFree: true,
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: games.length,
            itemListElement: games.map((item, i) => ({
              "@type": "ListItem",
              position: i + 1,
              item: guides
                ? {
                    "@type": "CreativeWork",
                    name: item.name,
                    url: url + "#" + item.slug,
                    inLanguage: item.lang ?? "en",
                    about: { "@id": gameUrl(item.slug) + "#game" },
                  }
                : videoGame(item),
            })),
          },
        }),
  };
  const feed =
    !page || game?.slug === daily.slug
      ? `\n    <link rel="alternate" type="application/rss+xml" title="Lotus Leap Daily" href="${origin}/daily/feed.xml">`
      : "";
  return `<title>${escape(title)}</title>${feed}
    <meta name="description" content="${escape(description)}">
    <link rel="canonical" href="${url}">
    <link rel="${page ? "related" : "alternate"}" type="application/json" href="${origin}/catalog.json" title="Game catalog">
    <link rel="describedby" type="text/plain" href="${origin}/llms.txt" title="Arcade index">
    ${
      game
        ? `<link rel="alternate" type="text/markdown" href="${url}index.md" title="${escape(name)}">
    <link rel="help" href="${gameUrl("guides")}#${game.slug}">`
        : ""
    }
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
