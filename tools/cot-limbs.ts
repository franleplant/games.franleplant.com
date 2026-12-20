import { readFileSync, writeFileSync } from "node:fs";
import { pack } from "./cot-sculpt.ts";

// Split the continuous Blender surfaces at the half-angle ring. The two
// local spaces need separate muscle pivots and independent contraction keys.
// Each closed half can also be inspected on its own before rig assembly.
function readIslands(file: string) {
  const blocks = ["arm", "forearm", "thigh", "calf"].map((name) => ({
    name,
    vertices: [] as number[],
    indices: [] as number[],
    ids: new Map<number, number>(),
  }));
  const vertices: number[][] = [];
  let base = -1;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const [type, ...fields] = line.trim().split(/\s+/);
    if (type === "o") {
      base = fields[0] === "Sleeve" ? 0 : fields[0] === "Hakama" ? 2 : -1;
      if (base === -1) throw Error("Unexpected garment " + fields[0]);
    } else if (type === "v") vertices.push(fields.map(Number));
    else if (type === "f") {
      const ids = fields.map((v) => Number.parseInt(v, 10) - 1);
      const pivot = base ? 0.585 : 0.419;
      const upper = ids.some((v) => vertices[v][1] > -pivot);
      if (upper && ids.some((v) => vertices[v][1] < -pivot))
        throw Error("Preserve the half-angle hinge loop at " + -pivot);
      const b = blocks[upper ? base : base + 1];
      const points = ids.map((id) => {
        if (!b.ids.has(id)) {
          const [x, y, z] = vertices[id];
          b.ids.set(id, b.vertices.length / 3);
          b.vertices.push(x, upper ? y : y + pivot, z);
        }
        return b.ids.get(id)!;
      });
      for (let i = 2; i < ids.length; i++) b.indices.push(points[0], points[i - 1], points[i]);
    }
  }
  for (const [k, b] of blocks.entries()) {
    const seam = [...b.ids].filter(([id]) => vertices[id][1] === -(k < 2 ? 0.419 : 0.585));
    if (seam.length < 3) throw Error("Missing hinge on " + b.name);
    const theta = ([id]: number[]) => Math.atan2(vertices[id][0], vertices[id][2]);
    seam.sort((a, b) => (theta(a) - theta(b)) * (k % 2 ? 1 : -1));
    for (let i = 2; i < seam.length; i++) b.indices.push(seam[0][1], seam[i - 1][1], seam[i][1]);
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
