import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { library } from "./arcade/catalog.ts";

const read = (path: string) => readFileSync(path, "utf8");

const bundle = await build({
  entryPoints: {
    game: "src/main.ts",
    arcade: "arcade/main.ts",
    ui: "src/ui.css",
    styles: "arcade/styles.css",
  },
  bundle: true,
  write: false,
  minify: true,
  target: "es2020",
  outdir: "dist",
  loader: { ".woff2": "dataurl" },
});
function asset(name: string) {
  const file = bundle.outputFiles.find((item) => item.path.endsWith("/" + name));
  if (!file) throw new Error("Missing bundle " + name);
  return file.text;
}

function page(path: string, markup: string, css: string, script: string, licenses: string[]) {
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
mkdirSync("site/sky-rush", { recursive: true });
page(
  "site/index.html",
  read("arcade/index.html").replace("<!--library-->", library),
  "styles.css",
  "arcade.js",
  fonts,
);
page("site/sky-rush/index.html", read("src/index.html"), "ui.css", "game.js", ["three", ...fonts]);
