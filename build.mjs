import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { library } from "./arcade/catalog.js";
mkdirSync("site/sky-rush", { recursive: true });
const read = (path) => readFileSync(path, "utf8");
const bundle = await build({
  entryPoints: ["src/main.js", "src/ui.css", "arcade/styles.css"],
  bundle: true,
  write: false,
  minify: true,
  target: "es2020",
  outdir: "dist",
  loader: { ".woff2": "dataurl" },
});
let html = read("src/index.html");
const fonts = ["@fontsource/barlow", "@fontsource/changa-one"]
  .map((name) => read("node_modules/" + name + "/LICENSE"))
  .join("\n");
function writePage(path, markup, credits) {
  writeFileSync(path, markup + "\n<!--\n" + credits.replaceAll("--", "- -") + "\n-->");
}
for (const file of bundle.outputFiles) {
  if (file.path.endsWith("styles.css")) {
    const page = read("arcade/index.html")
      .replace("<!--style-->", () => "<style>" + file.text + "</style>")
      .replace("<!--library-->", library);
    writePage("site/index.html", page, fonts);
    continue;
  }
  const css = file.path.endsWith(".css");
  html = html.replace(css ? "<!--style-->" : "<!--game-->", () =>
    css
      ? "<style>" + file.text + "</style>"
      : "<script>" + file.text.replaceAll("</script", "<\\/script") + "</script>",
  );
}
writePage("site/sky-rush/index.html", html, read("node_modules/three/LICENSE") + "\n" + fonts);
