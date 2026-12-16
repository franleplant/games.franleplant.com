import { build } from "esbuild";
import { copyFileSync, globSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { library, readGame } from "./arcade/catalog.ts";

const read = (path: string) => readFileSync(path, "utf8");
const games = globSync("games/*/game.json")
  .sort()
  .map((path) => {
    const slug = basename(dirname(path));
    return readGame(slug, JSON.parse(read(path)));
  });
const entries: Record<string, string> = {
  game: "src/main.ts",
  arcade: "arcade/main.ts",
  ui: "src/ui.css",
  styles: "arcade/styles.css",
};
for (const { slug } of games) {
  entries[`${slug}/main`] = `games/${slug}/main.ts`;
  entries[`${slug}/styles`] = `games/${slug}/styles.css`;
}

const bundle = await build({
  entryPoints: entries,
  bundle: true,
  write: false,
  minify: true,
  target: "es2020",
  outdir: "dist",
  loader: { ".woff2": "dataurl", ".svg": "dataurl", ".png": "dataurl", ".jpg": "dataurl" },
});
function asset(name: string) {
  const file = bundle.outputFiles.find((item) => item.path === resolve("dist", name));
  if (!file) throw new Error("Missing bundle " + name);
  return file.text;
}

function page(path: string, markup: string, css: string, script: string, licenses: string[]) {
  if (!markup.includes("<!--style-->") || !markup.includes("<!--script-->")) {
    throw new Error(`Missing style or script placeholder for ${path}`);
  }
  const html = markup
    .replace("<!--style-->", () => "<style>" + asset(css) + "</style>")
    .replace(
      "<!--script-->",
      () => "<script>" + asset(script).replaceAll("</script", "<\\/script") + "</script>",
    );
  const credits = licenses.map((name) => read("node_modules/" + name + "/LICENSE")).join("\n");
  writeFileSync(path, html + "\n<!--\n" + credits.replaceAll("--", "- -") + "\n-->");
}

const fonts = ["@fontsource/barlow", "@fontsource/changa-one"];
for (const { slug } of games) {
  const source = `games/${slug}`;
  const destination = `site/${slug}`;
  mkdirSync(destination, { recursive: true });
  copyFileSync(`${source}/cover.jpg`, `${destination}/cover.jpg`);
  page(
    `${destination}/index.html`,
    read(`${source}/index.html`),
    `${slug}/styles.css`,
    `${slug}/main.js`,
    fonts,
  );
}
mkdirSync("site/sky-rush", { recursive: true });
page(
  "site/index.html",
  read("arcade/index.html").replace("<!--library-->", () => library(games)),
  "styles.css",
  "arcade.js",
  fonts,
);
page("site/sky-rush/index.html", read("src/index.html"), "ui.css", "game.js", ["three", ...fonts]);
