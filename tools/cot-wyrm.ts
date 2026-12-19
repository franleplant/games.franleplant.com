import { readFileSync, writeFileSync } from "node:fs";
import { format } from "prettier";
import { pack } from "./cot-sculpt.ts";

// In art/chain-of-thought/wyvern.blend the unnumbered Digit and Claw
// are the source for all four game fingers. To refresh the game,
// export those two objects, Scutes, Gilt and Carpus at frames 1 and 17.
// In a copy of the file select the five objects with no numbered suffix.
// Clear location, rotation and scale to put them all into local space.
// Disable Armature, keep subdivision level 1, Y up, -Z forward, no
// triangulation. Keep quads until the two shapes have identical indices.
// node tools/cot-wyrm.ts rest.obj clench.obj
type Shape = { vertices: number[]; indices: number[] };
function load(path: string) {
  const shapes = new Map<string, Shape>();
  let offset = 0;
  let block: Shape | undefined;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const [prefix, ...args] = line.trim().split(/\s+/);
    if (prefix === "o") {
      if (block) offset += block.vertices.length / 3;
      block = { vertices: [], indices: [] };
      if (shapes.has(args[0])) throw Error("Duplicate object name " + args[0]);
      shapes.set(args[0], block);
    }
    if (!block) continue;
    if (prefix === "v") block.vertices.push(...args.slice(0, 3).map(Number));
    if (prefix === "f") {
      const ids = args.map((v) => Number.parseInt(v, 10) - 1 - offset);
      for (let i = 2; i < ids.length; i++) block.indices.push(ids[0], ids[i - 1], ids[i]);
    }
  }
  return shapes;
}

const rest = load(process.argv[2]),
  clench = load(process.argv[3]);
const lines = ["// Blender export packed by tools/cot-wyrm.ts.", "export const wyvern = {"];
for (const name of ["Carpus", "Digit", "Scutes", "Gilt", "Claw"]) {
  const a = rest.get(name),
    b = clench.get(name);
  if (
    !a ||
    !b ||
    a.vertices.length !== b.vertices.length ||
    a.indices.join() !== b.indices.join()
  )
    throw new Error("Mismatch in Blender shapes for " + name);
  const moved = a.vertices.some((x, i) => Math.abs(x - b.vertices[i]) > 0.00005);
  if (moved !== (name === "Carpus" || name === "Digit")) throw Error("Only flesh should deform");
  console.log(name, a.vertices.length / 3, "vertices", a.indices.length / 3, "triangles");
  lines.push("  " + name + ":\n    " + JSON.stringify(pack(a.vertices, a.indices)) + ",");
  if (moved)
    lines.push("  " + name + "Flex:\n    " + JSON.stringify(pack(b.vertices, b.indices)) + ",");
}
const source = await format([...lines, "};", ""].join("\n"), {
  parser: "typescript",
  printWidth: 98,
});
writeFileSync("games/chain-of-thought/wyvern.ts", source);
