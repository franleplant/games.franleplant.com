import { readFileSync, writeFileSync } from "node:fs";
import { pack } from "./cot-sculpt.ts";

// The soft batting and its welt are skinned together. Everything beyond
// those two surfaces rides the articulated outer shell in the same draw.
const file = process.argv[2];
if (!file) throw Error("Pass the combined Pauldrons OBJ");
const vertices: number[] = [];
const surfaces = new Map<string, number[]>();
let part: number[] | undefined;
for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
  const [type, ...args] = line.trim().split(/\s+/);
  if (type === "o") {
    if (surfaces.has(args[0])) throw Error("Duplicate pauldron " + args[0]);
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
  "export const pauldrons = {",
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
if (surfaces.size) throw Error("Unknown pauldron " + [...surfaces.keys()]);
outlines.push("};", "");
writeFileSync("games/chain-of-thought/pauldrons.ts", outlines.join("\n"));
