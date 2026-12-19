import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pack } from "./cot-sculpt.ts";

// Run from the arcade root. The Blender scene splits the evaluated suit
// into objects by finish, preserving a welded torso under the plates.
function read(file: string) {
  const vertices: number[] = [];
  const panels = new Map<string, number[]>();
  let panel: number[] | undefined;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const [op, ...args] = line.trim().split(/\s+/);
    if (op === "o") {
      const key = args[0].split(".")[0];
      if (!/^(Fabric|Plate|Piping|Edge|Crest|Lining|Gem)$/.test(key))
        throw Error("Unexpected body object " + key);
      panel = panels.get(key) ?? [];
      panels.set(key, panel);
    } else if (op === "v") {
      const [x, y, z] = args.map(Number);
      vertices.push(x, y, z);
    } else if (op === "f") {
      if (!panel || args.length < 3) throw Error("Missing torso object or invalid face");
      const ids = args.map((i) => Number.parseInt(i, 10) - 1);
      for (let k = 2; k < ids.length; k++) panel.push(ids[0], ids[k - 1], ids[k]);
    }
  }
  if (!panels.has("Fabric")) throw Error("Continuous body surface not found");
  return { vertices, panels };
}

function build(root: string, role: string) {
  const rest = read(join(root, role + "-rest.obj"));
  const loaded = read(join(root, role + "-load.obj"));
  if (rest.vertices.length !== loaded.vertices.length || rest.panels.size !== loaded.panels.size)
    throw Error("Mismatched number of Blender vertices or finishes for " + role);
  const lines = [];
  for (const [name, indices] of rest.panels) {
    const target = loaded.panels.get(name);
    if (!target || indices.length !== target.length || indices.some((id, i) => id !== target[i]))
      throw Error("Mismatched indices in " + name);
    // The packer remaps each object in first-use order. Preserve exactly
    // that order for the signed, local shortening of each muscle fiber.
    const deltas: number[] = [];
    for (const id of new Set(indices))
      for (let k = 0; k < 3; k++) {
        const j = id * 3 + k;
        const q = Math.round((loaded.vertices[j] - rest.vertices[j]) * 2048);
        if (!Number.isInteger(q) || q < -128 || q > 127)
          throw Error("Unexpected shape displacement at " + name + " " + j + " " + q);
        deltas.push(q);
      }
    lines.push(
      `    ${name}: {`,
      `      rest: "${pack(rest.vertices, indices)}",`,
      `      load: "${Buffer.from(deltas).toString("base64")}",`,
      "    },",
    );
    console.log(role, name, deltas.length / 3, "vertices", indices.length / 3, "triangles");
  }
  return ["  " + role + ": {", ...lines, "  },"];
}
const dir = process.argv[2];
if (!dir) throw Error("Provide the directory containing ronin- and fox-{rest,load}.obj");
writeFileSync(
  "games/chain-of-thought/torso-sculpt.ts",
  [
    "// Blender export packed by tools/cot-body.ts.",
    "export const cuirasses = {",
    ...build(dir, "ronin"),
    ...build(dir, "fox"),
    "};",
    "",
  ].join("\n"),
);
