import { readFileSync, writeFileSync } from "node:fs";
import { pack } from "./cot-sculpt.ts";

// Run from the arcade root, passing the Y-up OBJ exported from Blender.
// The four islands are modelled four times life size for brush control.
// Undo their display spacing and restore the shoulder, elbow, hip and knee
// pivots before quantizing. The mirrored limbs share the original indices.
function readIslands(file: string) {
  const blocks = ["arm", "forearm", "thigh", "calf"].map((name) => ({
    name,
    vertices: [] as number[],
    indices: [] as number[],
  }));
  const points: { block: number; index: number }[] = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const [type, ...fields] = line.trim().split(/\s+/);
    if (type === "v") {
      const [x, y, z] = fields.map(Number);
      const block = Math.round(x / 2.04 + 1.5);
      const vertices = blocks[block].vertices;
      points.push({ block, index: vertices.length / 3 });
      vertices.push(x * 0.25 - (block - 1.5) * 0.51, y * 0.25 - 0.237, z * 0.25);
    } else if (type === "f") {
      const f = fields.map((v) => points[Number.parseInt(v, 10) - 1]);
      const { block, index } = f[0];
      if (f.some((p) => p.block !== block)) throw Error("Disconnected limb islands expected");
      for (let i = 2; i < f.length; i++)
        blocks[block].indices.push(index, f[i - 1].index, f[i].index);
    }
  }
  return blocks;
}
const [base, contracted] = process.argv.slice(2);
if (!base || !contracted) throw Error("Pass neutral.obj and flex.obj in that order");
const blocks = readIslands(base),
  targets = readIslands(contracted);
const lines = blocks.map(({ name, vertices, indices }, i) => {
  const { vertices: flex, indices: faces } = targets[i];
  if (
    vertices.length !== flex.length ||
    faces.length !== indices.length ||
    faces.some((v, n) => v !== indices[n])
  )
    throw Error("Mismatched Blender shape topology in " + name);
  // The packer renumbers vertices on first use. Store only their shape
  // displacement in the same order, signed bytes at 1/3072 of a world unit.
  const delta = Buffer.alloc(vertices.length);
  let cursor = 0;
  for (const id of new Set(indices))
    for (let j = 0; j < 3; j++) {
      const value = flex[id * 3 + j] - vertices[id * 3 + j];
      if (!Number.isFinite(value)) throw Error("Bad flex coordinates");
      delta.writeInt8(Math.round(value * 3072), cursor++);
    }
  if (cursor !== vertices.length) throw Error("Loose points in " + name);
  console.log(name, vertices.length / 3, indices.length / 3);
  return [
    "  " + name + ": {",
    '    neutral:\n      "' + pack(vertices, indices) + '",',
    '    contraction:\n      "' + delta.toString("base64") + '",',
    "  },",
  ].join("\n");
});
writeFileSync(
  "games/chain-of-thought/limbs.ts",
  [
    "// Blender export packed by tools/cot-limbs.ts.",
    "export const limbs = {",
    ...lines,
    "};",
    "",
  ].join("\n"),
);
