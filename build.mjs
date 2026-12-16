import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync(path, "utf8");
const bundle = await build({
  entryPoints: ["src/main.js", "src/ui.css"],
  bundle: true,
  write: false,
  minify: true,
  target: "es2020",
  outdir: "dist",
  loader: { ".woff2": "dataurl" },
});
let html = read("src/index.html");
for (const file of bundle.outputFiles) {
  const css = file.path.endsWith(".css");
  html = html.replace(css ? "<!--style-->" : "<!--game-->", () =>
    css
      ? "<style>" + file.text + "</style>"
      : "<script>" + file.text.replaceAll("</script", "<\\/script") + "</script>",
  );
}
let credits = ["three", "@fontsource/barlow", "@fontsource/changa-one"]
  .map((name) => read("node_modules/" + name + "/LICENSE"))
  .join("\n");
writeFileSync("index.html", html + "\n<!--\n" + credits.replaceAll("--", "- -") + "\n-->");
