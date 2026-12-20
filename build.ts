import { build } from "esbuild";
import { copyFileSync, globSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { daily, shelves, library, readGame, type Game } from "./arcade/catalog.ts";
import { metadata, origin, sitemap, sky } from "./arcade/discovery.ts";
import {
  catalogData,
  gameHelp,
  guideArticle,
  guideIndex,
  llms,
  markdown,
} from "./arcade/guides.ts";

const read = (path: string) => readFileSync(path, "utf8");
const games = globSync("games/*/game.json")
  .sort()
  .map((path) => {
    const slug = basename(dirname(path));
    return readGame(slug, JSON.parse(read(path)));
  });
const { latest, more } = shelves(games);
const catalog = [daily, ...latest, ...more];
const entries: Record<string, string> = {
  game: "src/main.ts",
  arcade: "arcade/main.ts",
  privacy: "arcade/privacy.ts",
  ui: "src/ui.css",
  styles: "arcade/styles.css",
  guides: "arcade/guides.css",
  films: "games/chain-of-thought/films/player.ts",
  "film-styles": "games/chain-of-thought/films/styles.css",
  help: "arcade/help.css",
};
for (const { slug } of games) {
  entries[`${slug}/main`] = `games/${slug}/main.ts`;
  entries[`${slug}/styles`] = `games/${slug}/styles.css`;
}

const bundle = await build({
  entryPoints: entries,
  bundle: true,
  metafile: true,
  write: false,
  minify: true,
  target: "es2020",
  outdir: "dist",
  loader: {
    ".woff2": "dataurl",
    ".svg": "dataurl",
    ".png": "dataurl",
    ".webp": "dataurl",
    ".jpg": "dataurl",
    ".mp3": "base64",
    ".wasm": "binary",
  },
});
function asset(name: string) {
  const file = bundle.outputFiles.find((item) => item.path === resolve("dist", name));
  if (!file) throw new Error("Missing bundle " + name);
  return file.text;
}

function inlineScript(name: string) {
  return "<script>" + asset(name).replaceAll("</script", "<\\/script") + "</script>";
}
const privacy = inlineScript("privacy.js") + "\n";
const fonts = ["@fontsource/barlow", "@fontsource/changa-one"];
function credits(packages: string[]) {
  return packages.map((name) => read("node_modules/" + name + "/LICENSE")).join("\n");
}

function page(path: string, markup: string, css: string, script: string, game?: Game) {
  if (!markup.includes("<!--style-->") || !markup.includes("<!--script-->")) {
    throw new Error(`Missing style or script placeholder for ${path}`);
  }
  let styles = asset(css);
  if (game) {
    styles += asset("help.css");
    markup = markup.replace(/<body\b[^>]*>/, (body) => body + "\n" + gameHelp(game));
    writeFileSync(`${dirname(path)}/index.md`, markdown(game));
  }
  const html = markup
    .replace("<!--style-->", () => privacy + metadata(catalog, game) + "\n<style>" + styles + "</style>")
    .replace("<!--script-->", () => inlineScript(script));
  const inputs = Object.keys(bundle.metafile.outputs[`dist/${script}`].inputs);
  if (!inputs.includes("arcade/metrics.ts")) throw new Error(`Missing play counters for ${path}`);
  const usesThree = inputs.some((path) => path.includes("node_modules/three/"));
  const licenses = usesThree ? ["three", ...fonts] : fonts;
  writeFileSync(path, html + "\n<!--\n" + credits(licenses).replaceAll("--", "- -") + "\n-->");
}

const videoHeaders: string[] = [];
for (const game of games) {
  const { slug } = game;
  const source = `games/${slug}`;
  const destination = `site/${slug}`;
  mkdirSync(destination, { recursive: true });
  copyFileSync(`${source}/cover.jpg`, `${destination}/cover.jpg`);
  for (const path of globSync(`${source}/how-to-play.{mp4,vtt}`)) {
    copyFileSync(path, `${destination}/${basename(path)}`);
    // The Worker needs the byte count even when ASSETS omits Content-Length.
    if (path.endsWith(".mp4")) {
      videoHeaders.push(`/${slug}/${basename(path)}\n  X-Media-Length: ${statSync(path).size}\n`);
    }
  }
  for (const path of globSync(`${source}/models/*.glb`)) {
    mkdirSync(`${destination}/models`, { recursive: true });
    copyFileSync(path, `${destination}/models/${basename(path)}`);
  }
  page(
    `${destination}/index.html`,
    read(`${source}/index.html`),
    `${slug}/styles.css`,
    `${slug}/main.js`,
    game,
  );
}
// The film library is independent of the game bundle. Only the chosen movie streams.
const films = "chain-of-thought/films";
mkdirSync(`site/${films}`, { recursive: true });
writeFileSync(
  `site/${films}/index.html`,
  read(`games/${films}/index.html`)
    .replace("<!--style-->", () => "<style>" + asset("film-styles.css") + "</style>")
    .replace("<!--script-->", () => "<script>" + asset("films.js") + "</script>") +
    "\n<!--\n" + credits(["@fontsource/barlow"]).replaceAll("--", "- -") + "\n-->",
);
for (const file of globSync(`games/${films}/*.{jpg,mp4}`).sort()) {
  const path = `/${films}/${basename(file)}`;
  copyFileSync(file, "site" + path);
  if (file.endsWith(".mp4")) videoHeaders.push(`${path}\n  X-Media-Length: ${statSync(file).size}\n`);
}
mkdirSync("site/daily", { recursive: true });
page(
  "site/daily/index.html",
  read("games/lotus-leap/index.html")
    .replace("<body>", "<body data-daily>")
    .replace("<h1>", '<h1 aria-label="Lotus Leap Daily">')
    .replace(
      '<p id="progress"></p>',
      '<p id="progress">A new logic puzzle every day at midnight UTC. Sink every lily pad and reach the lotus last.</p><a href="feed.xml">Follow daily puzzles via RSS</a>',
    )
    .replaceAll(
      'href="../daily/">Play the daily puzzle',
      'href="../lotus-leap/">Play the 24 levels',
    ),
  "lotus-leap/styles.css",
  "lotus-leap/main.js",
  daily,
);
// The campaign also runs as a standalone itch.io upload in an iframe.
// Keep the upload outside the published site, and open the arcade in a new tab.
mkdirSync("launch", { recursive: true });
writeFileSync(
  "launch/lotus-leap.html",
  read("site/lotus-leap/index.html").replaceAll(
    /href="\.\.\/(daily\/|guides\/)?(#[a-z-]+)?"/g,
    (_, path = "", hash = "") =>
      `href="${origin}/${path}?utm_source=itch${hash}" target="_blank" rel="noopener"`,
  ),
);
mkdirSync("site/sky-rush", { recursive: true });
copyFileSync("arcade/favicon.ico", "site/favicon.ico");
copyFileSync("arcade/apple-touch-icon.png", "site/apple-touch-icon.png");
copyFileSync("arcade/apple-touch-icon.png", "site/apple-touch-icon-precomposed.png");
page(
  "site/index.html",
  read("arcade/index.html").replace("<!--library-->", () => library(games)),
  "styles.css",
  "arcade.js",
);
page("site/sky-rush/index.html", read("src/index.html"), "ui.css", "game.js", sky);
mkdirSync("site/guides", { recursive: true });
// Keep font data out of the HTML so a text client can read all the guides in one small request.
writeFileSync("site/guides/styles.css", asset("guides.css") + "\n/*\n" + credits(fonts) + "\n*/\n");
writeFileSync(
  "site/guides/index.html",
  read("arcade/guides.html")
    .replace("<!--metadata-->", () => privacy + metadata(catalog, "guides"))
    .replace("<!--index-->", () => guideIndex(catalog))
    .replace("<!--articles-->", () => catalog.map(guideArticle).join("\n")),
);
writeFileSync("site/catalog.json", JSON.stringify(catalogData(catalog), null, 2) + "\n");
writeFileSync("site/llms.txt", llms(catalog));
// Keep the playable URL canonical even for clients that start with Markdown.
writeFileSync(
  "site/_headers",
  `/:slug/index.md
  Content-Type: text/markdown; charset=utf-8
  Link: <${origin}/:slug/>; rel="canonical", </llms.txt>; rel="describedby"
/catalog.json
  Link: <${origin}/>; rel="canonical", </llms.txt>; rel="describedby"
${videoHeaders.join("")}`,
);
writeFileSync("site/sitemap.xml", sitemap(catalog));
writeFileSync(
  "site/robots.txt",
  `User-agent: *\nAllow: /\nDisallow: /bump-bay/room/\nDisallow: /stormline/room/\nDisallow: /fusefall/room/\nDisallow: /count/\nSitemap: ${origin}/sitemap.xml\n`,
);
