import assert from "node:assert/strict";
import { test } from "node:test";
import { library, readGame, shelves } from "./catalog.ts";

const details = {
  name: 'Sun & "Moon"',
  genre: "Puzzle",
  description: "Find <three> stars.",
  start: "Choose Play.",
  pointer: "Tap a star.",
  keyboard: "Press Enter.",
  tip: "Look up.",
};

test("The gallery links each game and keeps all Sky Rush course links and records", () => {
  const slugs = ["puzzle", "a-new-game", "game-3"];
  const html = library(slugs.map((slug) => readGame(slug, details)));
  for (const slug of slugs) {
    assert.ok(html.includes(`href="${slug}/"`));
    assert.ok(html.includes(`src="${slug}/cover.jpg"`));
  }
  assert.ok(html.includes("Play Sun &amp; &quot;Moon&quot;"));
  assert.ok(html.includes("Find &lt;three&gt; stars."));
  for (let index = 0; index < 9; index++) {
    assert.ok(
      html.includes(`href="sky-rush/?course=${index + 1}" data-key="skyrush-best-${index}"`),
    );
  }
});

test("New games appear first and each game has one card", () => {
  const games = ["puzzle", "cinderwake", "wake-riot", "game-3", "trestle-tide"].map((slug) =>
    readGame(slug, details),
  );
  const { latest, more } = shelves(games);
  assert.equal(latest.length, 3);
  assert.equal(latest[0].slug, "wake-riot");
  assert.equal(more[0].slug, "sky-rush");
  const links = Array.from(
    library(games).matchAll(/class="(?:card|cover)" id="([^"]+)"/g),
    ([, id]) => id,
  );
  assert.deepEqual(
    links,
    [...latest, ...more].map(({ slug }) => slug),
  );
  assert.equal(new Set(links).size, games.length + 1);
});

test("the story campaigns lead the gallery in sitemap order, prioritizing the first row", () => {
  const games = [
    "far-choir",
    "stormline",
    "petal-keep",
    "velvet-hour",
    "wake-riot",
    "whales-of-vesper",
    "trestle-tide",
    "redline-meridian",
    "ashen-vow",
    "cinderwake",
  ].map((slug) => readGame(slug, details));
  const { latest, more } = shelves(games);
  const html = library(games);
  const links = Array.from(html.matchAll(/class="(?:card|cover)" id="([^"]+)"/g), ([, id]) => id);
  const stories = [
    "ashen-vow",
    "stormline",
    "redline-meridian",
    "velvet-hour",
    "whales-of-vesper",
    "far-choir",
  ];
  assert.deepEqual(links.slice(0, stories.length), stories);
  for (const slug of stories) {
    assert.ok(html.includes(`class="cover" id="${slug}" href="${slug}/"`));
  }
  assert.deepEqual(
    links,
    [...latest, ...more].map(({ slug }) => slug),
  );
  assert.equal(new Set(links).size, games.length + 1);
  assert.equal(html.match(/Best with keyboard &amp; mouse/g)?.length, 2);
  assert.equal(html.match(/class="cover"/g)?.length, stories.length);
  assert.deepEqual(
    Array.from(html.matchAll(/src="([^"]+)\/cover\.jpg" fetchpriority="high"/g), ([, slug]) => slug),
    stories.slice(0, 2),
  );
});

test("Only publishable game names and complete metadata are accepted", () => {
  for (const slug of ["sky-rush", "covers", "guides", "count", "../", "bad name"]) {
    assert.throws(() => readGame(slug, details), /directory/);
  }
  for (const key of Object.keys(details)) {
    assert.throws(() => readGame("test", { ...details, [key]: " " }), new RegExp(key));
  }
  assert.throws(() => readGame("test", { ...details, webgl: "false" }), /boolean webgl/);
});

test("The Spanish game leads the four featured cards with a Spanish accessible name", () => {
  const game = readGame("correo-de-nube", {
    ...details,
    name: "El correo de Nube",
    lang: "es",
  });
  const games = ["wake-riot", "cinderwake", "trestle-tide"].map((slug) => readGame(slug, details));
  games.push(game);
  assert.equal(shelves(games).latest[0], game);
  const html = library(games);
  assert.ok(
    html.includes('href="correo-de-nube/" lang="es" aria-label="Jugar a El correo de Nube"'),
  );
  assert.throws(() => readGame("test", { ...details, lang: "other" }), /language/);
});

test("Without extra games the index still lets you play Sky Rush", () => {
  const html = library([]);
  assert.ok(html.includes('href="sky-rush/"'));
  assert.ok(!html.includes('class="shelf"'));
});
