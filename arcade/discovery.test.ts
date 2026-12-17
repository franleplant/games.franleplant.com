import assert from "node:assert/strict";
import { test } from "node:test";
import { gameUrl, metadata, sitemap, sky } from "./discovery.ts";

const game = {
  slug: "puzzle",
  name: "A & B",
  description: 'Solve <one> "puzzle".',
  genre: "Puzzle",
};
const games = [sky, game];

test("Only canonical arcade and game URLs go in the sitemap", () => {
  const urls = Array.from(sitemap(games).matchAll(/<loc>(.*?)<\/loc>/g), ([, url]) => url);
  assert.deepEqual(urls, [gameUrl(), gameUrl("sky-rush"), gameUrl("puzzle")]);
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
