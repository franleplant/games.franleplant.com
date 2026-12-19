/**
 * Build a local, standalone motion lab in the temp directory. With no flags
 * the only input is the current checkout. To compare with a previous build:
 *
 *   git worktree add --detach /tmp/cot-before 2334c11
 *   node tools/cot-lab.ts /tmp/cot-before
 *
 * Open the printed file URL. A baseline must be trusted game source.
 */
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const here = import.meta.dirname;
const root = resolve(here, "..");
const branches = process.argv[2] ? [resolve(process.argv[2]), root] : [root];
// Build both versions against the same Three.js module and controls. This
// lets an old worktree run without its own installation of node_modules.
const imports = branches.map((directory, i) => {
  const file = (name: string) =>
    join(directory, "games/chain-of-thought", name);
  const from = (name: string) => "from " + JSON.stringify(file(name)) + ";";
  return [
    `import { View as V${i} } ${from("view.ts")}`,
    `import { Fight as F${i}, start as S${i} } ${from("combat.ts")}`,
  ].join("\n");
});
const engines = branches.map(
  (_, i) => `{ View: V${i}, Fight: F${i}, start: S${i} }`,
);
const bundle = await build({
  stdin: {
    resolveDir: here,
    loader: "ts",
    contents: [
      'import { lab } from "./cot-lab-client.ts";',
      ...imports,
      `lab([${engines.join(",")}]);`,
    ].join("\n"),
  },
  bundle: true,
  write: false,
  minify: true,
  target: "es2022",
  nodePaths: [join(root, "node_modules")],
  alias: { three: join(root, "node_modules/three") },
  define: { "import.meta.url": "undefined" },
  loader: {
    ".jpg": "dataurl",
    ".png": "dataurl",
    ".webp": "dataurl",
    ".wasm": "binary",
  },
});
const page = join(mkdtempSync(join(tmpdir(), "cot-lab-")), "index.html");
writeFileSync(
  page,
  readFileSync(join(here, "cot-lab.html"), "utf8").replace(
    "<!--bundle-->",
    () => "<script>" + bundle.outputFiles[0].text + "</script>",
  ),
);
console.log(pathToFileURL(page).href);
