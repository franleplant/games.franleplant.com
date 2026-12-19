import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Object3D,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Uint8BufferAttribute,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bone, type RigEngine } from "./wasm-rig.ts";

export type Point = [number, number, number];
export type Section = [number, number, number, number, number?];

function joint(parent: Object3D, x: number, y: number, z: number) {
  const node = new Bone();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Rest pose is right-facing. The near arm and leg occupy positive Z.
// A rig stands one unit tall, with feet either side of its local origin.
// Pass { heroic: engine.bind } for the 6.8-head human. Keep the original
// sockets and limb lengths for creatures and the legacy stance solver.
export function makeRig(proportions?: { heroic: RigEngine["bind"] }) {
  const root = new Group();
  const hips = joint(root, 0, 0.47, 0);
  const lumbar = proportions ? joint(hips, 0, 0, 0) : undefined;
  const torso = joint(lumbar ?? hips, 0, 0.08, 0);
  const neck = proportions ? joint(torso, 0, 0, 0) : undefined;
  const head = joint(neck ?? torso, 0.015, 0.224, 0);
  const hair = joint(head, -0.045, proportions ? 0.103 : 0.123, 0);
  const scarf = joint(neck ?? torso, -0.036, proportions ? -0.008 : 0.201, 0);
  const tail = joint(hips, -0.058, 0.035, 0);
  const arm = joint(torso, -0.026, 0.188, 0.092);
  const elbow = joint(arm, 0, -0.155, 0);
  const hand = joint(elbow, 0, -0.15, 0);
  const weapon = joint(hand, 0, 0, 0);
  const tip = proportions ? new Bone() : new Object3D();
  tip.position.set(0.57, 0.025, 0);
  weapon.add(tip);
  const offArm = joint(torso, 0.026, 0.188, -0.092);
  const offElbow = joint(offArm, 0, -0.155, 0);
  const offHand = joint(offElbow, 0, -0.15, 0);
  const thigh = joint(hips, -0.02, 0, 0.064);
  const knee = joint(thigh, 0, -0.22, 0);
  const foot = joint(knee, 0, -0.18, 0);
  const offThigh = joint(hips, 0.02, 0, -0.064);
  const offKnee = joint(offThigh, 0, -0.22, 0);
  const offFoot = joint(offKnee, 0, -0.18, 0);
  const rig = {
    root,
    hips,
    torso,
    head,
    hair,
    scarf,
    tail,
    arm,
    elbow,
    hand,
    weapon,
    tip,
    offArm,
    offElbow,
    offHand,
    thigh,
    knee,
    foot,
    offThigh,
    offKnee,
    offFoot,
    ...(lumbar && neck ? { lumbar, neck } : {}),
    height: 1,
  };
  if (proportions) {
    // Rust exports absolute positions. Convert once to local offsets so
    // Three's inverse binds and the sculpt share exactly the same pivots.
    const bind = proportions.heroic;
    const palette = wasmBones(rig);
    if (bind.length !== palette.length * 3 || !bind.every(Number.isFinite))
      throw new RangeError("Invalid heroic bind pose");
    palette.forEach((node, i) => {
      const parent =
        node.parent instanceof Bone ? palette.indexOf(node.parent) : -1;
      node.position.fromArray(bind, i * 3);
      if (parent >= 0)
        node.position.sub(new Vector3().fromArray(bind, parent * 3));
    });
  }
  const builder: Assembly = {
    bones: [],
    meshes: [],
    pos: [],
    tone: [],
    surface: [],
    bone: [],
    weight: [],
    axis: [],
    tri: [],
  };
  for (const [name, b] of Object.entries(rig)) {
    if (!(b instanceof Bone)) continue;
    b.name = name;
    builder.bones.push(b);
    skins.set(b, builder);
  }
  return rig;
}
export type Rig = ReturnType<typeof makeRig>;

type Assembly = {
  bones: Bone[];
  meshes: BufferGeometry[];
  pos: number[];
  tone: number[];
  surface: number[];
  bone: number[];
  weight: number[];
  axis: number[];
  tri: number[];
};
const skins = new WeakMap<Bone, Assembly>();

// Rust's chest is the existing torso control. Older skeletons have no
// lumbar or neck, so their parent takes the influence on those segments.
function wasmBones(r: Rig) {
  const nodes = {
    ...r,
    chest: r.torso,
    lumbar: r.lumbar ?? r.hips,
    neck: r.neck ?? r.torso,
    tip: r.tip instanceof Bone ? r.tip : r.weapon,
  };
  const palette: Bone[] = [];
  for (const name of Object.keys(bone) as (keyof typeof bone)[])
    palette[bone[name]] = nodes[name];
  return palette;
}

/** Append engine.beginMesh()…finishMesh() in actor bind space before finishRig.
 * Supply overrides for strand IDs or custom joints. Copy the transient Wasm
 * views immediately, since the next beginMesh reuses the same storage. */
export function appendWasmMesh(
  r: Rig,
  geometry: BufferGeometry,
  bindings: Readonly<Record<number, Bone>> = {},
) {
  const model = skins.get(r.hips);
  if (!model) throw new Error("Expected an unfinished rig");
  const palette = wasmBones(r);
  for (const [id, node] of Object.entries(bindings)) palette[Number(id)] = node;
  const indices = palette.map((b) => model.bones.indexOf(b));
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const color = geometry.getAttribute("color");
  const surface = geometry.getAttribute("ao_gloss_mat");
  const joints = geometry.getAttribute("skinIndex");
  const weights = geometry.getAttribute("skinWeight");
  if (
    !geometry.index ||
    !position ||
    !normal ||
    !color ||
    !surface ||
    !joints ||
    !weights
  )
    throw new Error("Expected indexed Wasm bind geometry");
  const n = position.count;
  const dye = new Float32BufferAttribute(n * 4, 4);
  const cover = new Float32BufferAttribute(n, 1);
  const surfaceId = new Uint8BufferAttribute(n, 1);
  const fiber = new Float32BufferAttribute(n * 3, 3);
  const skinIndex = new Uint8BufferAttribute(n * 4, 4);
  const skinWeight = new Uint8BufferAttribute(n * 4, 4, true);
  for (let i = 0; i < n; i++) {
    const material = surface.getZ(i);
    dye.setXYZW(
      i,
      color.getX(i),
      color.getY(i),
      color.getZ(i),
      surface.getY(i),
    );
    cover.setX(i, 1 - surface.getX(i));
    surfaceId.setX(i, material);
    // Round cumulative weights so every quartet sums to exactly 255 and
    // can share a vertex format with the existing drapery and armor.
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const w = weights.getComponent(i, k);
      if (!w) continue;
      const id = joints.getComponent(i, k);
      const index = indices[id];
      if (index === undefined || index < 0)
        throw new RangeError(`Unmapped Wasm bone ${id}`);
      skinIndex.setComponent(i, k, index);
      const before = Math.round(sum * 255);
      sum += w;
      skinWeight.array[4 * i + k] = Math.round(sum * 255) - before;
    }
  }
  // Rust emits each swept quad as (a,b,c), (c,b,d). The first edge
  // follows the path between rings, including on curved blades and locks.
  const triangles = geometry.index.array;
  const tangent = new Vector3();
  const start = new Vector3();
  function along(a: number, b: number) {
    tangent
      .fromBufferAttribute(position, b)
      .sub(start.fromBufferAttribute(position, a))
      .normalize();
    fiber.setXYZ(a, tangent.x, tangent.y, tangent.z);
    fiber.setXYZ(b, tangent.x, tangent.y, tangent.z);
  }
  for (let j = 0; j + 5 < triangles.length; j += 3) {
    const a = triangles[j],
      b = triangles[j + 1],
      c = triangles[j + 2];
    if (triangles[j + 3] !== c || triangles[j + 4] !== b) continue;
    const d = triangles[j + 5];
    j += 3;
    const material = surfaceId.getX(a);
    if (
      material !== materials.steel &&
      material !== materials.brass &&
      material !== materials.hair &&
      material !== materials.fur
    )
      continue;
    along(a, b);
    along(c, d);
  }
  const part = new BufferGeometry();
  part.setIndex(geometry.index.clone());
  part.setAttribute("position", position.clone());
  part.setAttribute("normal", normal.clone());
  part.setAttribute("dye", dye);
  part.setAttribute("cover", cover);
  part.setAttribute("surfaceId", surfaceId);
  part.setAttribute("fiber", fiber);
  part.setAttribute("skinIndex", skinIndex);
  part.setAttribute("skinWeight", skinWeight);
  model.meshes.push(part);
  // Road mobs use the shader's grazing line alone to stay under 10k tris.
  if (r.root.userData.enemy === undefined) {
    const contour =
      geometry.getAttribute("contourIndex") ?? panelContours(part);
    const remap = new Int32Array(n).fill(-1);
    const vertices: number[] = [],
      faces: number[] = [];
    for (let j = triangles.length - 1; j >= 0; j--) {
      const i = contour.getX(triangles[j]);
      if (i === 0xffffffff) continue; // entire sweep omitted by the kernel
      if (remap[i] < 0) remap[i] = vertices.push(i) - 1;
      faces.push(remap[i]);
    }
    if (faces.length) {
      // Weld normal splits before extrusion, including sculpted mask rims.
      // Reversed faces give inward normals, as on the legacy ink pieces.
      const hull = new BufferGeometry();
      const count = vertices.length;
      for (const name of ["position", "skinIndex", "skinWeight", "surfaceId"]) {
        const src = part.getAttribute(name);
        const ArrayType =
          src.array instanceof Float32Array ? Float32Array : Uint8Array;
        const dst = new ArrayType(count * src.itemSize);
        const attr = new BufferAttribute(dst, src.itemSize, src.normalized);
        vertices.forEach((v, i) => {
          for (let k = 0; k < src.itemSize; k++)
            dst[i * src.itemSize + k] = src.array[v * src.itemSize + k];
        });
        hull.setAttribute(name, attr);
      }
      const dye = new Float32BufferAttribute(4 * count, 4);
      for (let i = 0; i < count; i++) dye.setW(i, 3);
      hull.setAttribute("dye", dye);
      hull.setAttribute("cover", new Float32BufferAttribute(count, 1));
      hull.setAttribute("fiber", new Float32BufferAttribute(count * 3, 3));
      hull.setIndex(faces);
      hull.computeVertexNormals();
      model.meshes.push(hull);
    }
  }
  return r;
}

// Hand-built panels have no Rust smoothing groups. Weld their shared
// edges for the silhouette only, keeping back-to-back silk faces apart.
function panelContours(part: BufferGeometry) {
  const p = part.getAttribute("position"),
    normal = part.getAttribute("normal");
  const joint = part.getAttribute("skinIndex"),
    weights = part.getAttribute("skinWeight");
  const map = new Map<string, number[]>();
  const ids = new Uint32Array(p.count);
  const n = new Vector3(),
    other = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const key = [
      p.getX(i),
      p.getY(i),
      p.getZ(i),
      joint.getX(i),
      joint.getY(i),
      weights.getY(i),
    ].join();
    const group = map.get(key) ?? [];
    n.fromBufferAttribute(normal, i);
    const v = group.find(
      (j) => other.fromBufferAttribute(normal, j).dot(n) > -0.8,
    );
    ids[i] = v ?? i;
    if (v === undefined) {
      group.push(i);
      map.set(key, group);
    }
  }
  return new BufferAttribute(ids, 1);
}

// Add joints before finishRig. Their local transforms are part of the bind pose.
export function secondaryJoint(parent: Bone, name: string, at: Point) {
  const model = skins.get(parent);
  if (!model || model.bones.length >= 256)
    throw new Error("Invalid rig or bone count");
  const bone = joint(parent, ...at);
  bone.name = name;
  model.bones.push(bone);
  skins.set(bone, model);
  return bone;
}

// New pieces can set a surface independently of pigment or polish. Preserve
// dye.w for legacy animated flames and the spirit's separate shader.
export const materials = {
  cloth: 0,
  skin: 1,
  mask: 2,
  fur: 3,
  hair: 4,
  lacquer: 5,
  steel: 6,
  brass: 7,
  horn: 8,
  bone: 9,
  emissive: 10,
  membrane: 11,
} as const;
export type Material = keyof typeof materials;
function legacySurface(b: Bone, rgb: number, g: number): Material {
  const r = rgb >> 16,
    green = (rgb >> 8) & 255,
    blue = rgb & 255;
  if (g > 1.5) return "emissive";
  if (b.name === "hair") return "hair";
  if (b.name === "scarf" && g < 0.47) return "cloth";
  if (
    (b.name === "elbow" || b.name === "offElbow") &&
    blue > green * 1.38 &&
    r > green &&
    g < 0.3
  )
    return "membrane";
  if (g >= 0.47 && green > blue * 1.35 && r > green * 1.1)
    return b.name === "head" && g < 0.78 ? "horn" : "brass";
  if (g >= 0.8) return "steel";
  if (b.name === "head" && r > 210 && green > 190 && g < 0.45)
    return rgb === 0xfff5e3 || rgb === 0xffebca ? "mask" : "bone";
  if (r > 120 && r > green * 1.55 && r > blue * 1.6 && g < 0.31 && g > 0.07)
    return "skin";
  if (g >= 0.32) return "lacquer";
  if (
    g >= 0.075 &&
    g <= 0.165 &&
    (r > 200 || rgb === 0x29233a || b.name === "tail")
  )
    return "fur";
  return "cloth";
}
export type SweepOptions = {
  material?: Material;
  // Secondary influence per section, in [0,1]. Both bones share bind space.
  blend?: { bone: Bone; weights: readonly number[] };
  creaseCaps?: boolean;
};
type Fragment = Pick<Assembly, "pos" | "tone" | "surface" | "tri" | "axis"> & {
  blends: Map<number, [number, number]>;
};
const fragments = new WeakMap<Bone, Fragment>();
function piece(
  b: Bone,
  points: Vector3[],
  tri: number[],
  rgb: number,
  gloss: number,
  ink: boolean,
  axes?: Vector3[],
  blend?: SweepOptions["blend"],
  sides = 1,
  material = legacySurface(b, rgb, gloss),
) {
  let part = fragments.get(b);
  if (!part) {
    part = {
      pos: [],
      tone: [],
      surface: [],
      tri: [],
      axis: [],
      blends: new Map(),
    };
    fragments.set(b, part);
  }
  const offset = part.pos.length / 3;
  const r = ((rgb >> 16) & 255) / 255,
    g = ((rgb >> 8) & 255) / 255,
    blue = (rgb & 255) / 255;
  const secondary = blend ? (skins.get(b)?.bones.indexOf(blend.bone) ?? -1) : 0;
  if (secondary < 0) throw new Error("Blend bones must belong to the same rig");
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const axis = axes?.[Math.floor(i / sides)];
    part.axis.push(axis?.x ?? 1, axis?.y ?? 0, axis?.z ?? 0);
    if (blend) {
      const weight = Math.round(
        255 *
          Math.min(1, Math.max(0, blend.weights[Math.floor(i / sides)] ?? 0)),
      );
      if (weight) {
        part.blends.set(offset + i, [secondary, weight]);
        if (ink)
          part.blends.set(offset + points.length + i, [secondary, weight]);
      }
    }
    part.pos.push(p.x, p.y, p.z);
    part.tone.push(r, g, blue, gloss);
    part.surface.push(materials[material]);
  }
  for (const i of tri) part.tri.push(i + offset);
  if (!ink) return;
  // Back-facing expanded hull gives the ink edge even on a twisting limb.
  // Share the original bone and draw all contours in the same draw call.
  const normal = points.map(() => new Vector3());
  const n = new Vector3(),
    edge = new Vector3();
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2];
    n.subVectors(points[b], points[a]).cross(
      edge.subVectors(points[c], points[a]),
    );
    normal[a].add(n);
    normal[b].add(n);
    normal[c].add(n);
  }
  for (let i = 0; i < points.length; i++) {
    // A fine physical edge also serves rigs with their own vertex shader.
    const p = edge
      .copy(points[i])
      .addScaledVector(normal[i].normalize(), 0.0024);
    part.axis.push(0, 0, 0);
    part.pos.push(p.x, p.y, p.z);
    part.tone.push(0.064, 0.04, 0.105, 3);
    part.surface.push(materials[material]);
  }
  for (let i = tri.length - 1; i >= 0; i--)
    part.tri.push(offset + points.length + tri[i]);
}

// Elliptical sections along a curved spine, suitable for anatomy, fur,
// lacquer, scarf folds, horns and blades. Radii are in the image and depth
// planes respectively. Parallel transport keeps deep curves from rolling.
export function sweep(
  b: Bone,
  rgb: number,
  sections: Section[],
  sides = 8,
  gloss = 0,
  ink = true,
  options?: SweepOptions,
) {
  // Narrow piping and small whiskers read better as the pigment itself.
  ink = ink && sections.some((s) => s[3] > 0.012);
  // The Oni's legacy muscle strokes are swept as cloth on top of the
  // sculpt. Treat that pigment as a fine skin shadow, leaving scars alone.
  const muscleInk =
    rgb === 0x33152a && options?.material === "cloth" && !!options.blend;
  const axes: Vector3[] = [];
  const pos: Vector3[] = [],
    indices: number[] = [];
  const centers = sections.map(([x, y, z]) => new Vector3(x, y, z));
  let depth = new Vector3(0, 0, 1);
  for (let i = 0; i < sections.length; i++) {
    const tangent = new Vector3()
      .subVectors(
        centers[Math.min(i + 1, centers.length - 1)],
        centers[Math.max(i - 1, 0)],
      )
      .normalize();
    axes.push(tangent);
    if (Math.abs(depth.dot(tangent)) > 0.998)
      depth.set(
        0,
        Math.abs(tangent.y) < 0.9 ? 1 : 0,
        Math.abs(tangent.y) < 0.9 ? 0 : 1,
      );
    const radial = new Vector3().crossVectors(depth, tangent).normalize();
    depth = new Vector3().crossVectors(tangent, radial);
    const a = Math.max(0.0001, sections[i][3] * (muscleInk ? 0.42 : 1)),
      h = Math.max(0.0001, sections[i][4] ?? a);
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      pos.push(
        centers[i]
          .clone()
          .addScaledVector(radial, a * Math.cos(angle))
          .addScaledVector(depth, h * Math.sin(angle)),
      );
      if (i) {
        const l = (i - 1) * sides + j,
          r = (i - 1) * sides + ((j + 1) % sides);
        indices.push(l, r, r + sides, l, r + sides, l + sides);
      }
    }
  }
  let start = 0,
    end = (sections.length - 1) * sides;
  let blend = options?.blend;
  if (options?.creaseCaps) {
    start = pos.length;
    pos.push(...pos.slice(0, sides), ...pos.slice(end));
    end = start + sides;
    axes.push(axes[0], axes[axes.length - 1]);
    if (blend) {
      const { bone, weights } = blend;
      blend = {
        bone,
        weights: [
          ...sections.map((_, i) => weights[i] ?? 0),
          weights[0] ?? 0,
          weights[sections.length - 1] ?? 0,
        ],
      };
    }
  }
  for (let j = 1; j < sides - 1; j++)
    indices.push(start, start + j + 1, start + j, end, end + j, end + j + 1);
  piece(
    b,
    pos,
    indices,
    muscleInk ? 0x9f292d : rgb,
    gloss,
    ink,
    axes,
    blend,
    sides,
    muscleInk ? "skin" : options?.material,
  );
}
// Insert a Catmull-Rom midpoint between each pair of cross sections for
// fabric folds and fur without changing the artist's original profile.
export function flow(sections: Section[]): Section[] {
  const keys = sections.map(([x, y, z, w, d]) => [x, y, z, w, d ?? w]);
  const path: Section[] = [];
  for (let i = 0; i < keys.length; i++) {
    path.push(sections[i]);
    if (i + 1 === keys.length) break;
    const before = keys[Math.max(0, i - 1)],
      after = keys[Math.min(keys.length - 1, i + 2)];
    path.push(
      keys[i].map(
        (p, j) => (9 * (p + keys[i + 1][j]) - before[j] - after[j]) / 16,
      ) as Section,
    );
  }
  return path;
}
export function orb(
  b: Bone,
  rgb: number,
  [x, y, z]: Point,
  [rx, ry, rz]: Point,
  gloss = 0,
  ink = true,
  material?: Material,
) {
  const sections: Section[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i * Math.PI) / 6;
    sections.push([
      x,
      y - Math.cos(a) * ry,
      z,
      rx * Math.sin(a),
      rz * Math.sin(a),
    ]);
  }
  sweep(b, rgb, sections, 10, gloss, ink, { material });
}

export function plate(
  b: Bone,
  rgb: number,
  points: Point[],
  thickness = 0.003,
  gloss = 0,
  ink = false,
  bevel = 0,
  material?: Material,
) {
  const path = points.map((p) => new Vector3(...p));
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = path[i],
      q = path[(i + 1) % n];
    area += p.x * q.y - p.y * q.x;
  }
  if (area < 0) path.reverse();
  // With a bevel, the lip and sidewall get independent normals.
  const vertices = bevel > 0 ? path.map((p) => p.clone()) : path;
  const tri: number[] = [];
  function walls(front: number, back: number) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri.push(front + i, back + i, back + j, front + i, back + j, front + j);
    }
  }
  if (bevel > 0) {
    const center = path
      .reduce((sum, p) => sum.add(p), new Vector3())
      .multiplyScalar(1 / n);
    const lip = Math.min(thickness / 2, bevel);
    for (const p of vertices)
      p.lerp(
        center,
        Math.min(0.45, bevel / Math.max(0.0001, p.distanceTo(center))),
      );
    const rim = path.map((p) => new Vector3(p.x, p.y, p.z - lip));
    vertices.push(...rim, ...rim);
    walls(0, n);
  }
  const back = vertices.length;
  vertices.push(...path.map((p) => new Vector3(p.x, p.y, p.z - thickness)));
  walls(back - n, back);
  for (let i = 1; i < n - 1; i++)
    tri.push(0, i, i + 1, back, back + i + 1, back + i);
  piece(b, vertices, tri, rgb, gloss, ink, undefined, undefined, 1, material);
}

// A short, two-sided horizon query in the bind pose. Shadow concentrated in
// seams, under hems, inside jaws, and around interlocking armor plates.
function ambientOcclusion(positions: number[]) {
  const size = 72,
    n = positions.length / 3,
    occ = new Float32Array(n);
  const raster = new Float32Array(size * size);
  const cells = new Int32Array(n);
  const look = (a: number, b: number, c: number, dir: number) => {
    raster.fill(-10);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(positions[3 * i + a] * 42 + 36);
      const y = Math.floor(
        (positions[3 * i + b] - (b === 1 ? 0.5 : 0)) * 42 + 36,
      );
      if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1) {
        cells[i] = -1;
        continue;
      }
      const j = x + size * y;
      const d = positions[3 * i + c] * dir;
      cells[i] = j;
      if (d > raster[j]) raster[j] = d;
    }
    for (let i = 0; i < n; i++) {
      const d = positions[3 * i + c] * dir;
      const j = cells[i];
      if (j < 0) continue;
      const gap =
        Math.max(
          raster[j],
          raster[j + 1],
          raster[j - 1],
          raster[j + size],
          raster[j - size],
        ) - d;
      if (gap > 0.016) occ[i] += Math.min(0.11, gap * 0.93);
    }
  };
  look(0, 2, 1, 1);
  look(0, 1, 2, 1);
  look(2, 1, 0, 1);
  look(2, 1, 0, -1);
  return new Float32BufferAttribute(occ, 1);
}

// Rigid vertices need one bone lookup. Blended seams use up to four. The
// palette is in sRGB so that the shade bands match the painted landscape.
function lacquer(hairIndex: number, tailIndex: number) {
  return new ShaderMaterial({
    defines: Object.fromEntries(
      Object.entries(materials).map(([name, id]) => ["MAT_" + name, id + ".0"]),
    ),
    uniforms: {
      clock: { value: 0 },
      pixel: { value: 1 / 160 },
      scarfPull: { value: new Vector2() },
      keyDir: { value: new Vector3(-0.46, 0.72, 0.52).normalize() },
      flash: { value: 0 },
      dissolve: { value: 0 },
      frost: { value: 0 },
      sky: { value: new Vector3(1, 1, 1) },
      sun: { value: new Vector3(1, 0.68, 0.36) },
      paving: { value: new Vector3(1, 0.73, 0.49) },
      bloodRim: { value: 0 },
      lampA: { value: new Vector3() },
      lampB: { value: new Vector3() },
      lightA: { value: new Vector3() },
      lightB: { value: new Vector3() },
      embers: { value: new Vector3(1, 0.46, 0.11) },
      fracture: { value: 0 },
      split: { value: 0 },
    },
    vertexShader: `
      #include <skinning_pars_vertex>
      attribute vec4 dye;
      attribute float surfaceId;
      uniform vec3 keyDir;
      flat varying float surface;
      attribute vec3 fiber;
      varying vec3 strand;
      uniform float pixel;
      uniform vec2 scarfPull;
      uniform float clock;
      attribute float cover;
      varying vec4 tone;
      varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      varying float cavity;
      mat4 actorBone(float id){
        // Cancel the stage scale and left-facing reflection before testing
        // rigidity. Both are restored by modelViewMatrix after deformation.
        return bindMatrixInverse*getBoneMatrix(id)*bindMatrix;
      }
      bool rigid(mat3 m){
        mat3 d=transpose(m)*m-mat3(1.);
        return dot(d[0],d[0])+dot(d[1],d[1])+dot(d[2],d[2])<1.e-6
            && determinant(m)>0.;
      }
      vec4 rotationOf(mat3 m){
        // Choose a large component even at half turns.
        float x=m[0].x,y=m[1].y,z=m[2].z;
        vec3 s=vec3(m[1].z-m[2].y,m[2].x-m[0].z,m[0].y-m[1].x);
        if(x+y+z>0.)return normalize(vec4(s,1.+x+y+z));
        float xy=m[0].y+m[1].x,xz=m[0].z+m[2].x,yz=m[1].z+m[2].y;
        if(x>y&&x>z)return normalize(vec4(1.+x-y-z,xy,xz,s.x));
        if(y>z)return normalize(vec4(xy,1.-x+y-z,yz,s.y));
        return normalize(vec4(xz,yz,1.-x-y+z,s.z));
      }
      vec4 dual(vec3 t,vec4 q){
        return vec4(q.w*t+cross(t,q.xyz),-dot(t,q.xyz));
      }
      mat4 deform(){
        mat4 a=actorBone(skinIndex.x);
        if(skinWeight.y+skinWeight.z+skinWeight.w==0.)return a;
        mat4 b=actorBone(skinIndex.y);
        if(skinWeight.y==1.)return b;
        // All authored joint zones have two influences. Preserve affine
        // scaling and support externally supplied four-weight meshes.
        if(skinWeight.z+skinWeight.w>0. || !rigid(mat3(a)) || !rigid(mat3(b))){
          mat4 m=a*skinWeight.x+b*skinWeight.y;
          if(skinWeight.z>0.)m+=actorBone(skinIndex.z)*skinWeight.z;
          if(skinWeight.w>0.)m+=actorBone(skinIndex.w)*skinWeight.w;
          return m;
        }
        vec4 r=rotationOf(mat3(a)),s=rotationOf(mat3(b));
        float w=dot(r,s)<0.?-skinWeight.y:skinWeight.y;
        vec4 q=r*skinWeight.x+s*w;
        vec4 d=dual(a[3].xyz,r)*skinWeight.x+dual(b[3].xyz,s)*w;
        float inv=inversesqrt(dot(q,q));
        q*=inv;
        vec3 t=(q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz))*inv;
        mat3 k=mat3(0.,q.z,-q.y,-q.z,0.,q.x,q.y,-q.x,0.);
        mat4 m=mat4(mat3(1.)+2.*k*(q.w*mat3(1.)+k));
        m[3].xyz=t;
        return m;
      }
      void main(){
        surface=surfaceId;
        mat4 skin=deform();
        vec3 posed=position;
        vec4 loose=vec4(equal(skinIndex,vec4(${hairIndex}.)))+vec4(equal(skinIndex,vec4(${tailIndex}.)));
        float wind=dot(loose,skinWeight);
        if(wind>0.){
          // Waves grow away from the anchor. Neighboring strands oscillate
          // out of phase, while their extruded contours travel with them.
          float w=max(0.,-position.x-.076)*wind;
          float phase=position.x*12.+position.z*8.+clock*12.;
          posed.y+=sin(phase)*w*.082;
          posed.z+=cos(phase*1.11)*w*.073;
        }
        if(dye.w>3.9){
          float t=clock*19.+position.x*31.;
          float heat=max(position.y-.478,0.);
          posed.y+=heat*sin(t)*.39;
          posed.x+=heat*cos(t*1.44)*.16;
        }
        vec4 eye=modelViewMatrix*skin*vec4(posed,1.);
        // The hero's two streamers trail the cut. Pin the cowl and apply
        // identical displacement to both sides of the silk and its hull.
        if(surface==MAT_cloth && position.y>.61)
          eye.xy+=scarfPull*smoothstep(.15,.52,-position.x);
        mat3 basis=mat3(skin);
        mat3 poseNormal=abs(determinant(basis))>.00001 ? transpose(inverse(basis)) : basis;
        N=normalMatrix*poseNormal*normal;
        strand=mat3(modelViewMatrix)*basis*fiber;
        // Hull triangles have reversed winding. Press harder on the shadow
        // edge and keep the line legible on distant faces and small screens.
        if(dye.w==3.){
          vec2 outward=-N.xy/max(length(N),.0001);
          float size=length(modelViewMatrix[0].xyz);
          float width=clamp(.0041*size,pixel*.92,pixel*2.35);
          float lit=smoothstep(-.5,.65,dot(outward,keyDir.xy));
          float pressure=mix(1.16,.68,lit)*(1.-.11*outward.y);
          if(surface==MAT_membrane || surface==MAT_brass || surface==MAT_hair || surface==MAT_mask)pressure*=.76;
          // Legacy hulls already include a physical offset.
          float offset=dye.r>0. ? .0024*size : 0.;
          eye.xy+=outward*(width*pressure-offset);
          // With an orthographic camera depth never changes line width.
          // Put soft contours behind the full thickness of the body so
          // overlapping muscles and folded fabric mask each other's hulls.
          bool soft=surface==MAT_skin || surface==MAT_cloth || surface==MAT_membrane;
          eye.z-=max((soft ? .58 : .009)*size,width*1.7);
        }
        gl_Position=projectionMatrix*eye;
        stage=eye.xy;
        tone=dye;
        if(tone.a>3.9)tone.a-=4.;
        point=position;
        cavity=cover;
      }
    `,
    fragmentShader: `
      flat varying float surface;
      uniform float flash,dissolve,frost,fracture,split;
      uniform vec3 sky,sun,embers,keyDir,paving;
      uniform float bloodRim;
      varying vec3 strand;
      uniform vec3 lampA,lightA,lampB,lightB;
      float salt(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      varying vec4 tone;
      varying vec3 N;
      varying vec3 point;
      varying vec2 stage;
      varying float cavity;
      // Each light's XY and the fragment are in the same camera plane.
      // Z stores the inverse squared falloff radius in hero heights.
      vec3 illuminate(vec3 lamp,vec3 color,vec3 n,float polish){
        vec2 d=lamp.xy-stage;
        float w=max(0.,1.-dot(d,d)*lamp.z);
        vec3 beam=normalize(vec3(d,.225));
        float facing=max(0.,dot(n,beam));
        float spec=dot(n,normalize(beam+vec3(0.,0.,1.)));
        // The same pool painted on the stones returns light to the lower
        // planes of a sleeve, jaw or blade, even when facing away.
        float pool=max(0.,1.-(d.x*d.x+lamp.y*lamp.y+stage.y*stage.y)*lamp.z);
        float bounce=pool*pool*(.025+.15*max(0.,-n.y));
        float direct=w*w*(.04+facing*.43+polish*.38*smoothstep(.93,.998,spec));
        return color*(direct+bounce*paving);
      }
      // Anti-aliased paint boundaries, even on a subpixel blade bevel.
      float band(float x,float edge,float feather){
        float w=max(feather,min(.085,.48*fwidth(x)));
        return smoothstep(edge-w,edge+w,x);
      }
      // Continuous bind-space pigment. Filter out details smaller than two
      // pixels to keep the nap and folded steel still on moving silhouettes.
      float detail(vec2 p){
        vec2 span=fwidth(p);
        return 1.-smoothstep(.32,.86,max(span.x,span.y));
      }
      float wash(vec2 p){
        vec2 cell=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec3 q=vec3(cell,1.);
        return (mix(mix(salt(q),salt(q+vec3(1,0,0)),f.x),
                    mix(salt(q+vec3(0,1,0)),salt(q+vec3(1,1,0)),f.x),f.y)-.5)*detail(p);
      }
      void main(){
        vec3 n=N/max(length(N),.0001);
        vec3 soot=vec3(.032,.019,.061);
        float back=smoothstep(-.41,.62,dot(n.xy,keyDir.xy));
        float scaleDetail=detail(point.xy*32.);
        if(tone.a>2.5 && dissolve<=0. && split<=0.){
          vec3 line=soot+vec3(.031,.017,.028)*back;
          gl_FragColor=vec4(pow(line,vec3(2.2)),1.);
          #include <colorspace_fragment>
          return;
        }
        vec3 T=strand/max(length(strand),.0001);
        vec3 base=tone.rgb;
        float cloth=float(surface==MAT_cloth), skin=float(surface==MAT_skin);
        float coat=float(surface==MAT_lacquer), mask=float(surface==MAT_mask);
        float hair=float(surface==MAT_hair), fur=float(surface==MAT_fur);
        float horn=float(surface==MAT_horn), bone=float(surface==MAT_bone);
        float brass=float(surface==MAT_brass), steel=float(surface==MAT_steel);
        float web=float(surface==MAT_membrane), metal=brass+steel;
        float pile=hair+fur;
        vec2 uv=vec2(point.x+.47*point.z,point.y-.63*point.z);
        float daub=wash(uv*vec2(14.,24.));
        vec2 dragged=vec2(uv.x+.26*uv.y,uv.y-.24*uv.x);
        float stroke=wash(dragged*vec2(6.,16.)+.14*daub);
        // Fine cross weave only resolves in close-ups. Keep it out of the
        // normals so the diffuse shadow line follows the actual fold.
        vec2 loom=dragged*vec2(113.,138.);
        float thread=sin(loom.x*6.283)*sin(loom.y*6.283)*detail(loom);
        vec2 fold=vec2(uv.x,uv.y+.006*sin(uv.x*56.)+.004*daub)*vec2(9.,32.);
        float layers=sin(fold.y*6.283)*detail(fold);
        float grain=.62*stroke+.38*daub;
        base=mix(base,vec3(.83,.605,.323)+daub*.06,brass*.48);
        base=mix(base,vec3(.82,.635,.429),horn*.68+bone*.18);
        float red=smoothstep(.21,.61,base.r-max(base.g,base.b));
        // Keep the Oni's lit reds in the earth palette. Modulate across
        // broad planes in bind space, never with screen-space noise.
        float flush=skin*red;
        base=mix(base,base*vec3(.83,.86,.78)+vec3(.024,.055,.039),flush);
        base*=1.+grain*(.04*coat+.04*skin+.11*cloth+.08*pile+.08*horn)+.03*thread*cloth;
        float nl=dot(n,keyDir);
        float nv=clamp(abs(n.z),0.,1.);
        float grazing=1.-nv;
        float rim=band(grazing,.68,.018);
        // Two painted boundaries. Recesses stay in the shadow group while
        // the light slides across the cheek, chest or a raised pleat.
        float soft=skin+cloth+web;
        float recess=cavity*(1.-.38*soft);
        float brow=smoothstep(.82,.94,point.y);
        float diffuse=nl+.08*pile+.19*web-.47*recess
                     +skin*(.06+.08*brow+.049*stroke)+mask*.09*brow;
        float shade=band(diffuse,-.19+.07*skin,.012+.032*soft);
        float day=band(diffuse,.25+.095*skin-.13*mask+.055*coat,.009+.021*soft);
        float peak=band(diffuse,.79,.015);
        float ao=clamp(1.-(1.03-.42*mask)*recess,.44,1.);
        vec3 cool=mix(vec3(.72,.76,.9),sky,.63);
        vec3 key=mix(vec3(1.,.968,.934),sun,.21);
        vec3 umbra=mix(vec3(.31,.32,.51),vec3(.43,.23,.38),red);
        umbra=mix(umbra,vec3(.46,.26,.28),brass+horn*.56);
        umbra=mix(umbra,vec3(.41,.26,.34),skin);
        vec3 halfTone=mix(cool*.69,vec3(.74,.48,.51),skin);
        halfTone=mix(halfTone,vec3(.57,.62,.78),cloth*(1.-red));
        vec3 ramp=mix(mix(umbra,halfTone,shade),key,day);
        vec3 ceramic=mix(vec3(.52,.49,.64),vec3(.74,.73,.85),shade);
        ramp=mix(ramp,mix(ceramic,vec3(.96,.947,.936),day),mask);
        // Silver hair keeps a violet half-tone even under the warm sun.
        float silver=hair*smoothstep(.53,.92,base.b);
        ramp=mix(ramp,ramp*vec3(.81,.79,.84)+vec3(.05,.023,.041),silver);
        // The road is at eye-space y=0. Its soft return reaches upright
        // hems near the ground and favors downward bevels higher up.
        float low=1.-smoothstep(.02,.91,stage.y);
        float road=(.037*low+(.11+.123*low)*max(0.,-n.y))*(1.-.64*day);
        float skyView=.5+.5*n.y;
        vec3 ink=base*ramp*ao;
        ink+=cool*skyView*(.019+.021*(1.-day))*ao;
        ink+=paving*road*ao*(.32+.53*metal+.11*base);
        ink+=vec3(.037,.023,.043)*(1.-ao);
        vec3 H=normalize(keyDir+vec3(0.,0.,1.));
        float nh=max(0.,dot(n,H));
        vec3 along=T-n*dot(T,n);
        float ht=dot(H,along)/max(length(along),.001);
        // Break reflections into a cool horizon, a narrow warm return
        // and a directional glint whose width follows the worked surface.
        float rough=clamp(.36-.08*metal-.053*coat-.12*tone.a,.12,.46);
        float a2=rough*rough;
        // Stretch the half-vector lobe along the blade's skinned tangent.
        // The transverse reflection stays narrow as the wrist rolls.
        float denom=max(a2,1.-nh*nh*(1.-a2)-metal*ht*ht*.92);
        float lobe=a2*a2/(denom*denom);
        float spec=.18*band(lobe,.12,.013)+.68*band(lobe,.56,.015);
        vec3 alloy=mix(vec3(.65,.81,.94),vec3(1.,.76,.45),brass);
        float horizon=2.*nv*n.y;
        float fresnel=grazing*grazing*grazing;
        float reflection=band(horizon,.22,.012);
        ink*=1.-metal*(.32-.21*reflection);
        float streak=(1.-band(abs(horizon-.135),.056,.005))*scaleDetail;
        ink+=ao*metal*alloy*(spec+.14*reflection+.34*fresnel+streak*(.46+.03*layers));
        float glaze=.074*band(nh,.959,.003)+.21*band(nh,.988,.001);
        // Bow the reflected sky across the shoulder, with a smaller warm
        // core. Blade bevels retain their directional steel highlight.
        float arc=abs(horizon-.58+.38*n.x*n.x);
        float stripe=(1.-band(arc,.185,.022))*band(nh,.72,.034);
        float pearl=band(grazing,.49,.036)*(1.-band(grazing,.91,.023));
        ink+=ao*(coat*(key*(stripe*.19+spec*.115)+cool*.14*fresnel)
               +metal*stripe*.105*alloy
               +mask*(key*glaze+cool*(.057*fresnel+.133*pearl*(.51+.49*back)))
               +(horn+bone)*cool*(.066*peak+.072*fresnel));
        float sheen=1.-band(abs(dot(H,T)-.13+.072*stroke),.118,.014);
        // One curved ribbon of light across neighboring locks. The strand
        // tangent only breaks its lower edge, so the band moves as a group.
        float lock=point.y-.974+.43*point.z*point.z-.105*point.x;
        float ribbon=1.-band(abs(lock+.006*sheen),.016,.003);
        float accent=(1.-band(abs(lock+.037),.004,.002))*scaleDetail*sheen;
        ink+=ao*(hair*mix(cool,key,.45)*(.22*ribbon+.12*accent)*(.32+.68*shade)
                +fur*key*sheen*(.058+.023*day)
                +pile*sun*back*sqrt(grazing)*.093);
        ink+=ao*cloth*cool*.028*rim;
        float terminator=shade*(1.-day);
        ink+=ao*skin*(vec3(.059,.021,.022)*terminator
                      +vec3(.033,.063,.037)*peak
                      +red*(vec3(.055,.014,.038)*(1.-shade)
                           +vec3(.026,.052,.041)*day));
        ink+=web*mix(vec3(.052,.015,.066),sun*.23,back*(1.-nv*.61));
        ink+=ao*sun*rim*back*(.18+.09*coat+.14*metal-.075*cloth);
        float polish=metal+.47*coat+.32*mask;
        vec3 spell=illuminate(lampA,lightA,n,polish)+illuminate(lampB,lightB,n,polish);
        ink+=spell*ao*(.59+rim*.37);
        // Crimson in the forged facets leaves the emissive cutting edge white.
        ink=mix(ink,vec3(.98,.065,.12),bloodRim*steel*.42);
        ink+=bloodRim*vec3(1.,.076,.115)*(.48*rim+.19*steel*peak+.14*coat*fresnel);
        // Use signed curvature so convex highlights stay clean. Baked AO
        // carries sharp folds where split normals have zero derivative.
        float valley=max(0.,-dFdx(n.x)-dFdy(n.y));
        float armor=coat+metal;
        float crease=band(cavity,.34-.064*armor,.036);
        float foldInk=crease*(.47+.31*armor)
                     +scaleDetail*smoothstep(.08,.36,valley)*smoothstep(.045,.24,cavity)*.46;
        foldInk*=1.-.94*soft-.58*mask-.36*pile;
        float contour=clamp(1.06*fwidth(nv),.055,.26);
        float edge=(1.-smoothstep(.48*contour,1.32*contour,nv))*(1.-.28*back);
        float line=edge*(.91-.34*metal-.55*mask-.67*soft);
        ink=mix(ink,soot,max(line,min(foldInk,.81)));
        if(surface==MAT_emissive)ink=tone.rgb*(1.+.065*grain)+.09*sun;
        if(tone.a>2.5){
          ink=soot+vec3(.031,.017,.028)*back;
        }else{
          ink=mix(ink,vec3(.34,.82,1.),frost*(.14+.54*rim));
          ink=mix(ink,vec3(1.,.92,.79),flash*(.38+.36*rim));
          ink+=flash*(.11+rim*.41)*mix(key,embers,.46);
        }
        if(dissolve>0. || split>0.){
          vec2 loc=point.xy-vec2(0.,.48);
          float cut=loc.y+loc.x*fracture;
          // Break the moving armor along an elemental cleave. A coarse
          // fractured mosaic lets the hot edges crumble into smaller chips.
          vec2 q=mat2(14.,-7.,3.,15.)*loc;
          float chip=salt(vec3(floor(q),step(1.,fract(q.x)+fract(q.y))));
          float jagged=chip*.049+salt(floor(point*210.))*.013;
          float heat=abs(cut)+jagged-dissolve*(.89+abs(fracture)*.62);
          if(heat<0.)discard;
          float fire=max(split,dissolve);
          ink+=embers*fire*(.93-smoothstep(.05,.27,heat))*.66;
          ink=mix(ink,embers*1.17+.09,fire*(1.-smoothstep(.037,.091,heat)));
          ink+=vec3(.86,.83,.77)*fire*(1.-smoothstep(.028,.047,heat));
        }
        gl_FragColor=vec4(pow(max(ink,vec3(0.)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }
    `,
  });
}
function assemblePieces(model: Assembly) {
  model.bones.forEach((b, i) => {
    const piece = fragments.get(b);
    fragments.delete(b);
    skins.delete(b);
    if (!piece) return;
    const offset = model.pos.length / 3;
    const p = new Vector3();
    for (let n = 0; n < piece.pos.length; n += 3) {
      p.fromArray(piece.pos, n).applyMatrix4(b.matrixWorld);
      model.pos.push(p.x, p.y, p.z);
      const blend = piece.blends.get(n / 3);
      const weight = blend?.[1] ?? 0;
      model.bone.push(i, blend?.[0] ?? 0, 0, 0);
      model.weight.push(255 - weight, weight, 0, 0);
      p.fromArray(piece.axis, n).transformDirection(b.matrixWorld);
      model.axis.push(p.x, p.y, p.z);
    }
    for (const surface of piece.surface) model.surface.push(surface);
    for (const c of piece.tone) model.tone.push(c);
    for (const j of piece.tri) model.tri.push(j + offset);
  });
  if (!model.pos.length && model.meshes.length) return;
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(model.pos, 3));
  mesh.setAttribute("surfaceId", new Uint8BufferAttribute(model.surface, 1));
  mesh.setAttribute("dye", new Float32BufferAttribute(model.tone, 4));
  mesh.setAttribute("skinIndex", new Uint8BufferAttribute(model.bone, 4));
  mesh.setAttribute(
    "skinWeight",
    new Uint8BufferAttribute(model.weight, 4, true),
  );
  mesh.setAttribute("fiber", new Float32BufferAttribute(model.axis, 3));
  mesh.setAttribute("cover", ambientOcclusion(model.pos));
  mesh.setIndex(model.tri);
  mesh.computeVertexNormals();
  model.meshes.push(mesh);
}
export function finishRig(r: Rig) {
  const model = skins.get(r.hips)!;
  r.root.updateMatrixWorld(true);
  // Only legacy pieces need generated normals and horizon occlusion.
  // Preserve the Wasm crease splits and baked cavities across the merge.
  assemblePieces(model);
  const mesh =
    model.meshes.length === 1 ? model.meshes[0] : mergeGeometries(model.meshes);
  const material = lacquer(
    model.bones.indexOf(r.hair),
    model.bones.indexOf(r.tail),
  );
  const actor = new SkinnedMesh(mesh, material);
  actor.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 2);
  r.root.add(actor);
  actor.bind(new Skeleton(model.bones));
  return r;
}
