import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { test } from "node:test";
import { daily, escape, readGame, shelves } from "./catalog.ts";
import { gameUrl, metadata, sitemap } from "./discovery.ts";
import { catalogData, gameHelp, guideArticle, guideIndex, llms, markdown } from "./guides.ts";
import { courses } from "../src/courses.ts";
import { launch } from "../games/lotus-leap/daily.ts";

const { latest, more } = shelves(
  globSync("games/*/game.json")
    .sort()
    .map((path) => readGame(basename(dirname(path)), JSON.parse(readFileSync(path, "utf8")))),
);
const games = [daily, ...latest, ...more];
const catalog = catalogData(games);

function schema(html: string) {
  return JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
}

test("every game has matching links, controls and identity across human and machine guides", () => {
  const index = guideIndex(games);
  const text = llms(games);
  const list = schema(metadata(games)).mainEntity;
  const guides = schema(metadata(games, "guides")).mainEntity;
  assert.equal(list.numberOfItems, games.length);
  assert.equal(guides.numberOfItems, games.length);
  assert.equal(new Set(catalog.games.map((g) => g.url)).size, games.length);
  for (const [i, game] of games.entries()) {
    const entry = catalog.games[i];
    const meta = metadata(games, game);
    const data = schema(meta);
    const guide = guideArticle(game);
    const md = markdown(game);
    assert.equal(data.url, entry.url);
    assert.equal(data.potentialAction.target, entry.url);
    assert.equal(data.gameTip.url, entry.guide);
    assert.equal(data["@id"], list.itemListElement[i].item["@id"]);
    assert.equal(guides.itemListElement[i].item.url, entry.guide);
    assert.equal(data.inLanguage, entry.language);
    assert.equal(data.numberOfPlayers.maxValue, entry.players.at(-1));
    assert.ok(meta.includes(`type="text/markdown" href="${entry.markdown}"`));
    assert.ok(meta.includes(`rel="help" href="${entry.guide}"`));
    assert.ok(text.includes(`(${entry.markdown})`));
    assert.ok(md.includes(`(${entry.url})`));
    assert.ok(index.includes(`href="#${game.slug}"`));
    assert.ok(guide.includes(`<article id="${game.slug}"`));
    assert.ok(guide.includes(`href="../${game.slug}/"`));
    assert.ok(gameHelp(game).includes(`href="../guides/#${game.slug}"`));
    for (const fact of [
      entry.start,
      entry.controls.keyboard,
      entry.controls.pointerAndTouch,
      entry.tip,
    ]) {
      assert.ok(guide.includes(escape(fact)));
      assert.ok(md.includes(fact));
    }
  }
});

test("course and replay links stay out of the sitemap and room codes stay out of public indexes", () => {
  const dailyInfo = catalog.games.find((g) => g.slug === "daily")!;
  assert.equal(dailyInfo.daily?.firstDay, launch);
  assert.equal(dailyInfo.daily?.replay, gameUrl("daily") + "?day=YYYY-MM-DD");
  assert.equal(catalog.games.find((g) => g.slug === "lotus-leap")?.daily, undefined);
  const sky = catalog.games.find((g) => g.slug === "sky-rush")!;
  assert.equal(sky.requiresWebGL2, true);
  assert.equal(sky.courses?.length, courses.length);
  courses.forEach((course, i) => {
    assert.equal(sky.courses![i].url, sky.url + "?course=" + (i + 1));
    assert.equal(sky.courses![i].rings, course.count);
  });
  const bay = catalog.games.find((g) => g.slug === "bump-bay")!;
  assert.deepEqual(bay.players, [1, 2]);
  assert.ok(bay.modes.includes("solo-practice"));
  assert.equal(bay.requiresWebGL2, false);
  const stormline = catalog.games.find((g) => g.slug === "stormline")!;
  assert.deepEqual(stormline.players, [1, 2]);
  assert.deepEqual(stormline.modes, ["solo-with-cpu", "online-coop"]);
  const fusefall = catalog.games.find((game) => game.slug === "fusefall")!;
  assert.deepEqual(fusefall.players, [1, 2, 3, 4]);
  assert.deepEqual(fusefall.modes, ["solo-with-cpu", "online-arena"]);
  assert.doesNotMatch(sitemap(games), /<loc>[^<]*[?#]/);
  assert.doesNotMatch(llms(games) + JSON.stringify(catalog), /\?room=|\/room\/|\/count\//);
});

test("Spanish stays localized and game text cannot inject HTML, structured data or markdown links", () => {
  const spanish = games.find((game) => game.lang === "es")!;
  assert.match(guideArticle(spanish), /lang="es"/);
  assert.match(markdown(spanish), /## Teclado/);
  assert.match(gameHelp(spanish), /Cómo jugar a El correo de Nube/);
  const hostile = { ...daily, name: 'A & "B" </script>', start: "<img> [fake](url)\n## Link" };
  assert.doesNotMatch(guideArticle(hostile) + gameHelp(hostile), /<img>|<\/script>/);
  assert.doesNotMatch(markdown(hostile), /\[fake\]\(url\)|\n## Link/);
  assert.equal(schema(metadata([hostile], hostile)).name, hostile.name);
});
