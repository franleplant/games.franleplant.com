import assert from "node:assert/strict";
import { test } from "node:test";
import { gameUrl, metadata, sitemap, sky } from "./discovery.ts";
import { daily, library, readGame } from "./catalog.ts";
import { dailyFeed } from "./feed.ts";

test("the daily feed rolls over at UTC midnight and only links to playable dates", () => {
  const first = dailyFeed(Date.parse("2026-12-17T23:59:59Z"));
  assert.equal(first.match(/<item>/g)?.length, 1);
  assert.ok(!first.includes("2026-12-18"));
  const week = dailyFeed(Date.parse("2027-01-01T00:00:00Z"));
  assert.equal(week.match(/<item>/g)?.length, 7);
  assert.ok(week.includes("2027-01-01&amp;utm_source=rss"));
  assert.ok(week.includes("2026-12-26"));
  assert.ok(metadata([daily], daily).includes("daily/feed.xml"));
});

const game = {
  ...daily,
  slug: "puzzle",
  name: "A & B",
  description: 'Solve <one> "puzzle".',
  genre: "Puzzle",
};
const games = [sky, game];

test("the daily challenge is discoverable separately from the 24 campaign levels", () => {
  const lotus = readGame("lotus-leap", game);
  const meta = metadata([daily, lotus], daily);
  assert.ok(meta.includes(`rel="canonical" href="${gameUrl("daily")}"`));
  assert.ok(meta.includes(gameUrl("lotus-leap") + "cover.jpg"));
  const html = library([lotus]);
  assert.ok(html.includes('href="daily/"'));
  assert.ok(html.includes('href="lotus-leap/"'));
  assert.throws(() => readGame("daily", game), /reserved/);
});

test("Only canonical arcade, game and guide URLs go in the sitemap", () => {
  const urls = Array.from(sitemap(games).matchAll(/<loc>(.*?)<\/loc>/g), ([, url]) => url);
  assert.deepEqual(urls, [gameUrl(), gameUrl("sky-rush"), gameUrl("puzzle"), gameUrl("guides")]);
});
test("Each game has its own share preview and safe structured data", () => {
  const meta = metadata(games, game);
  assert.ok(meta.includes("A &amp; B"));
  assert.ok(meta.includes("&lt;one&gt; &quot;puzzle&quot;"));
  assert.ok(meta.includes(gameUrl("puzzle") + "cover.jpg"));
  const data = JSON.parse(meta.match(/json">(.*)<\/script>/)![1]);
  assert.equal(data["@type"], "VideoGame");
  assert.equal(data.description.startsWith(game.description), true);
  assert.equal(data.url, gameUrl("puzzle"));
});

test("The language of the game applies to its preview and structured data", () => {
  const spanish = { ...game, lang: "es", genre: "Inglés para peques" } as const;
  const meta = metadata([spanish], spanish);
  assert.ok(meta.includes("Inglés para peques</title>"));
  assert.ok(meta.includes("Jugá gratis en celular o computadora."));
  assert.ok(meta.includes("Partida de A &amp; B"));
  assert.ok(meta.includes('"inLanguage":"es"'));
  assert.ok(metadata(games, game).includes('"inLanguage":"en"'));
});
