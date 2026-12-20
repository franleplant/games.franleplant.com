import { readFileSync, writeFileSync } from "node:fs";
import { pack } from "./cot-sculpt.ts";

// The shoulders and forearms use the same seven closed material layers.
const [file, target = "pauldrons"] = process.argv.slice(2);
if (!file || (target !== "pauldrons" && target !== "kote"))
  throw Error("Pass the combined OBJ and optional armor set (pauldrons or kote)");
const vertices: number[] = [];
const surfaces = new Map<string, number[]>();
let part: number[] | undefined;
for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
  const [type, ...args] = line.trim().split(/\s+/);
  if (type === "o") {
    if (surfaces.has(args[0])) throw Error("Duplicate armor layer " + args[0]);
    part = [];
    surfaces.set(args[0], part);
  } else if (type === "v") {
    if (args.length !== 3) throw Error("Export vertices without colors");
    vertices.push(...args.map(Number));
  } else if (type === "f") {
    if (!part || args.length !== 4) throw Error("Keep the named quad surfaces");
    const [a, b, c, d] = args.map((v) => Number.parseInt(v, 10) - 1);
    part.push(a, b, c, a, c, d);
  }
}
const outlines = [
  "// Blender export packed by tools/cot-pauldrons.ts.",
  "export const " + target + " = {",
];
for (const role of ["Ronin", "Fox"]) {
  outlines.push("  " + role + ": {");
  for (const name of ["Batting", "Welt", "Obsidian", "Enamel", "Pearl", "Gilt", "Lace"]) {
    const label = role + "." + name;
    const indices = surfaces.get(label);
    if (!indices) throw Error("Missing " + label);
    surfaces.delete(label);
    outlines.push("    " + name + ': "' + pack(vertices, indices) + '",');
  }
  outlines.push("  },");
}
if (surfaces.size) throw Error("Unknown armor layer " + [...surfaces.keys()]);
outlines.push("};", "");
writeFileSync("games/chain-of-thought/" + target + ".ts", outlines.join("\n"));
