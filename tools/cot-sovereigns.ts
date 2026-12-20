// Convert Blender's Y-up GLB export to two indexed material batches per rig.
// Only inverse binds are baked here. Animation is driven by the fight clock.
import { readFileSync, writeFileSync } from "node:fs";
import { Matrix4, Vector3 } from "three";
import { pack } from "./cot-sculpt.ts";

type Gltf = {
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  skins: { name: string; joints: number[]; inverseBindMatrices: number }[];
  nodes: { name: string; children?: number[]; mesh?: number; skin?: number }[];
  materials: {
    name: string;
    pbrMetallicRoughness?: { roughnessFactor?: number; metallicFactor?: number };
  }[];
  meshes: {
    primitives: { attributes: Record<string, number>; indices: number; material: number }[];
  }[];
};
const src = readFileSync(process.argv[2]);
if (src.readUInt32LE(0) !== 0x46546c67 || src.readUInt32LE(4) !== 2)
  throw Error("Expected binary glTF 2");
const header = src.readUInt32LE(12);
const gltf = JSON.parse(src.toString("utf8", 20, 20 + header)) as Gltf;
function values(id: number) {
  const a = gltf.accessors[id];
  const v = gltf.bufferViews[a.bufferView];
  const start = src.byteOffset + 28 + header + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const width = ({ VEC3: 3, VEC4: 4, SCALAR: 1, MAT4: 16 } as Record<string, number>)[a.type];
  const type = (
    { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as Record<
      number,
      typeof Float32Array | typeof Uint8Array | typeof Uint16Array | typeof Uint32Array
    >
  )[a.componentType];
  if (!width || !type || v.byteStride) throw Error("Export separate attributes, no compression");
  return new type(src.buffer, start, width * a.count);
}
function figure(name: string) {
  const idx = gltf.skins.findIndex((k) => k.name === name);
  if (idx < 0) throw Error(`Missing skin ${name}`);
  const skin = gltf.skins[idx];
  if (skin.joints.length > 256) throw Error(`Oversized ${name} bone palette`);
  const bind = values(skin.inverseBindMatrices);
  const parents = skin.joints.map((j) =>
    skin.joints.findIndex((p) => gltf.nodes[p].children?.includes(j)),
  );
  const centers = skin.joints.map((_, i) =>
    new Vector3().setFromMatrixPosition(new Matrix4().fromArray(bind, 16 * i).invert()),
  );
  const pelvis = skin.joints.findIndex((j) => gltf.nodes[j].name === "pelvis");
  if (pelvis < 0) throw Error(`Missing pelvis joint in ${name}`);
  const origin = centers[pelvis].clone().sub(new Vector3(0, 1.215, 0));
  const bones = skin.joints.map((j, i) => {
    const parent = parents[i],
      d = centers[i].clone().sub(centers[parent] ?? origin);
    return [
      gltf.nodes[j].name,
      parent,
      ...d.toArray().map((n) => Math.round(n * 100000) / 100000),
    ];
  });
  function batch(lit: boolean) {
    const vertices: number[] = [],
      faces: number[] = [],
      colors: number[] = [],
      cavity: number[] = [];
    const runs: number[] = [];
    let last = -1;
    for (const node of gltf.nodes) {
      if (node.skin !== idx || node.mesh === undefined) continue;
      for (const prim of gltf.meshes[node.mesh].primitives) {
        const { name, pbrMetallicRoughness: surface } = gltf.materials[prim.material];
        if (!/^(glow|enamel)_[0-9a-f]{6}$/.test(name)) throw Error("Check palette " + name);
        if (lit !== name.startsWith("glow_")) continue;
        const xyz = values(prim.attributes.POSITION),
          idx = values(prim.indices),
          joints = values(prim.attributes.JOINTS_0),
          wt = values(prim.attributes.WEIGHTS_0);
        if (prim.attributes._CAVITY === undefined)
          throw Error("Include Blender custom attributes to export _CAVITY");
        const occlusion = values(prim.attributes._CAVITY);
        const refs = new Map<number, number>();
        for (const id of idx) {
          if (!refs.has(id)) {
            refs.set(id, vertices.length / 3);
            vertices.push(
              xyz[id * 3] - origin.x,
              xyz[id * 3 + 1] - origin.y,
              xyz[id * 3 + 2] - origin.z,
            );
            // Two four-bit cavity samples per byte travel with the bind geometry.
            const nibble = Math.round(Math.max(0, Math.min(1, occlusion[id])) * 15);
            if ((vertices.length / 3) % 2 === 1) cavity.push(nibble);
            else cavity[cavity.length - 1] |= nibble << 4;
            const i = id * 4;
            if (wt[i + 2] > 0.001 || Math.abs(wt[i] + wt[i + 1] - 1) > 0.001)
              throw Error("Expected rigid or blended vertex");
            const a = joints[i],
              b = joints[i + 1],
              t = Math.round(255 * wt[i]);
            const key = t * 65536 + a * 256 + b;
            if (key === last && runs[runs.length - 4] < 255) runs[runs.length - 4]++;
            else {
              runs.push(1, a, b, t);
              last = key;
            }
          }
          faces.push(refs.get(id)!);
        }
        // Each primitive has one Blender material. Store its PBR pair once
        // alongside the palette stop, independent of the vertex count.
        colors.push(
          vertices.length / 3,
          parseInt(name.split("_")[1], 16),
          Math.round(255 * (surface?.roughnessFactor ?? 1)),
          Math.round(255 * (surface?.metallicFactor ?? 1)),
        );
      }
    }
    return {
      mesh: pack(vertices, faces),
      bones: Buffer.from(runs).toString("base64"),
      cavity: Buffer.from(cavity).toString("base64"),
      colors,
    };
  }
  return { bones, coat: batch(false), fire: batch(true) };
}
const out = { moth: figure("moth"), warden: figure("warden") };
writeFileSync(
  process.argv[3] ?? "games/chain-of-thought/throne-sculpt.ts",
  "// Generated by tools/cot-sovereigns.ts from the two Blender skin palettes.\n// prettier-ignore\nexport const sculpts = " +
    JSON.stringify(out) +
    ";\n",
);
