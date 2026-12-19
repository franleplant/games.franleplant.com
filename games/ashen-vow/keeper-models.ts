import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Uint32BufferAttribute,
  Vector3,
} from "three";
import {
  bone,
  sdfOp,
  type SdfBrush,
  type RigEngine,
  type Profile,
} from "./wasm-rig.ts";
import { defaultMotion } from "./rig-motion.ts";
import {
  appendWasmMesh,
  flow,
  makeRig,
  materials,
  secondaryJoint,
  finishRig,
  orb,
  sweep,
  plate,
  type Rig,
  type Point,
  type Section,
} from "./model-kit.ts";

const gold = 0xebb24e,
  bronze = 0xa66a32,
  midnight = 0x171526,
  steel = 0x38445b,
  ivory = 0xfff2d2,
  ash = 0x423243,
  scarlet = 0xe12e30,
  crimson = 0xa3132b,
  fire = 0xff680e,
  lilac = 0xbf9fe8,
  violet = 0x703b91,
  frost = 0x73eeff,
  white = 0xfffff4,
  teal = 0x116a72,
  emerald = 0x2affa5;
const { sin, cos, PI } = Math;
const both = (r: Rig) => [
  { a: r.arm, e: r.elbow, h: r.hand, t: r.thigh, k: r.knee, f: r.foot, s: 1 },
  {
    a: r.offArm,
    e: r.offElbow,
    h: r.offHand,
    t: r.offThigh,
    k: r.offKnee,
    f: r.offFoot,
    s: -1,
  },
];
function trim(
  b: Bone,
  y: number,
  radius: number,
  hue: number,
  width = 0.009,
  gloss = 0.85,
) {
  sweep(
    b,
    hue,
    [
      [0, y + width / 2, 0, radius],
      [0, y - width / 2, 0, radius],
    ],
    10,
    gloss,
    false,
  );
}
function line(
  b: Bone,
  hue: number,
  width: number,
  points: Point[],
  gloss = 0,
  sides = 6,
) {
  sweep(
    b,
    hue,
    points.map(([x, y, z]) => [x, y, z, width]),
    sides,
    gloss,
    false,
  );
}
function rosette(
  b: Bone,
  x: number,
  y: number,
  z: number,
  size: number,
  hue: number,
) {
  for (let i = 0; i < 7; i++) {
    const a = (i * PI * 2) / 7,
      dx = cos(a) * size,
      dy = sin(a) * size;
    sweep(
      b,
      hue,
      [
        [x, y, z, 0.004],
        [x + dx * 0.6, y + dy * 0.6, z + 0.005, size * 0.21, 0.006],
        [x + dx, y + dy, z, 0.003],
      ],
      5,
      0.78,
      false,
    );
  }
  orb(b, ivory, [x, y, z + 0.006], [size * 0.2, size * 0.2, 0.008], 0.9, false);
}
// The stage animates named Three bones and shares the geometry across pooled
// actors. Resolve the palette after all the secondary joints have been added.
type Surface = Omit<Profile, "bone" | "joints"> & {
  shape?: "addLoft" | "addRibbon" | "addShell" | "addBlade";
  bone?: Bone;
  joints?: [number, number, Bone][];
  // Additional joints for surfaces with varying weights across their width.
  crossJoints?: Bone[];
  sculpt?: (mesh: BufferGeometry) => void;
};
const parts = new WeakMap<Bone, Surface[]>();
function surface(origin: Bone, profile: Surface) {
  const list = parts.get(origin) ?? [];
  list.push(profile);
  parts.set(origin, list);
}

function assemble(r: Rig, engine: RigEngine) {
  r.root.updateMatrixWorld(true);
  r.root.traverse((origin) => {
    if (!(origin instanceof Bone)) return;
    for (const {
      shape = "addLoft",
      bone = origin,
      joints,
      crossJoints,
      sculpt,
      ...profile
    } of parts.get(origin) ?? []) {
      // Each local profile has its own palette. Slot zero is its anchor.
      const bindings: Record<number, Bone> = { 0: bone };
      const raw = engine
        .beginMesh()
        [shape]({
          ...profile,
          bone: 0,
          joints: joints?.map(([start, end, next], i) => {
            bindings[i + 1] = next;
            return [start, end, i + 1];
          }),
        })
        .finishMesh();
      crossJoints?.forEach((next, i) => {
        bindings[1 + (joints?.length ?? 0) + i] = next;
      });
      sculpt?.(raw);
      appendWasmMesh(r, raw.applyMatrix4(origin.matrixWorld), bindings);
    }
    parts.delete(origin);
  });
  return finishRig(r);
}

// A single skin follows the whole chain, even across a tight tail curl.
function stream(
  parent: Bone,
  name: string,
  path: Section[],
  hue: number,
  hem: number,
  gain: number,
  thorns = false,
) {
  let joint = parent;
  const joints: Surface["joints"] = [];
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = path[2 * i + 2];
    const [ox, oy, oz] = i ? path[2 * i] : [0, 0, 0];
    if (thorns) {
      const [a, b, c, w] = path[2 * i + 1],
        d = i % 2 ? 1 : -1;
      sweep(
        joint,
        crimson,
        [
          [a - ox, b - oy, c - oz, w * 0.89],
          [a - ox - 0.016, b - oy + d * 0.046, c - oz, 0.015],
          [a - ox + 0.012, b - oy + d * 0.088, c - oz, 0],
        ],
        5,
        0.47,
        false,
      );
    }
    joint = secondaryJoint(joint, name + i, [x - ox, y - oy, z - oz]);
    joint.userData.flex = [i + 1, gain, Math.sign(z) || 1];
    joints.push([(i + 0.32) / 3, (i + 1) / 3, joint]);
  }
  surface(parent, {
    color: hue,
    joints,
    sides: 16,
    steps: 6,
    gloss: thorns ? 0.24 : 0.12,
    sections: path.map(([x, y, z, w, d]) => [x, y, z, w, d ?? w]),
  });
  surface(parent, {
    color: hem,
    joints,
    sides: 6,
    steps: 6,
    gloss: 0.59,
    sections: path.map(([x, y, z, w, d]) => [
      x,
      y - w * 0.63,
      z + (d ?? w) * 0.8,
      Math.min(0.004, w),
      0.004,
    ]),
  });
  return joint;
}

// The cloth pattern is a grid of folds. Split normals only at the pressed
// seams, retaining the same cut, thickness and skin weights on either side.
function crimsonMantle(r: Rig, hue: number, lining: number, span: number) {
  const pins = [r.scarf];
  for (const side of [1, -1]) {
    let parent = r.scarf;
    for (let i = 1; i <= 3; i++) {
      parent = secondaryJoint(parent, (side > 0 ? "mantle" : "farMantle") + i, [
        -span * 0.22,
        -0.11,
        side * (i === 1 ? 0.145 : 0.037),
      ]);
      parent.userData.flex = [i, (side > 0 ? 0.34 : 0.47) + 0.073 * i, side];
      pins.push(parent);
    }
  }
  // Keep the standard palette intact. The sheets use real face normals
  // for lighting, with no painted shadow bands or extruded ink hull.
  const base = bone.tip + 1;
  const bindings = Object.fromEntries(pins.map((b, i) => [base + i, b]));
  const positions: number[] = [],
    colors: number[] = [],
    surfaces: number[] = [],
    indices: number[] = [],
    joints: number[] = [],
    weights: number[] = [];
  r.scarf.updateWorldMatrix(true, false);

  const halfThickness = 0.004;
  type Sample = { point: Vector3; u: number; v: number; chest?: number };
  function sheet(grid: Sample[][], pleat: number, dye: number, hem: boolean) {
    const last = grid.length - 1,
      width = grid[0].length - 1;
    const rows = grid.map((row, j) =>
      row.map(({ point, u, v, chest = 0 }, i) => {
        const along = grid[Math.min(last, j + 1)][i].point
          .clone()
          .sub(grid[Math.max(0, j - 1)][i].point);
        const across = row[Math.min(width, i + 1)].point
          .clone()
          .sub(row[Math.max(0, i - 1)].point);
        const normal = along.cross(across).normalize();
        const bias = (u + 1) * 0.5,
          near = bias * bias * (3 - 2 * bias);
        const link = Math.min(2, Math.floor(v * 3)),
          t = v * 3 - link;
        return (depth: number, color: number, metal = false) => {
          const index = positions.length / 3;
          positions.push(
            point.x + normal.x * depth,
            point.y + normal.y * depth,
            point.z + normal.z * depth,
          );
          colors.push(
            (color >> 16) / 255,
            ((color >> 8) & 255) / 255,
            (color & 255) / 255,
          );
          surfaces.push(
            1,
            metal ? 0.64 : 0,
            metal ? materials.brass : materials.cloth,
          );
          // Shoulder tabs transition from the rigid cuirass to the
          // scarf joint before the moving edge chains take over.
          if (chest > 0) {
            joints.push(bone.chest, base, 0, 0);
            weights.push(chest, 1 - chest, 0, 0);
            return index;
          }
          joints.push(
            base + link,
            base + link + 1,
            base + (link ? link + 3 : 0),
            base + link + 4,
          );
          weights.push(
            near * (1 - t),
            near * t,
            (1 - near) * (1 - t),
            (1 - near) * t,
          );
          return index;
        };
      }),
    );
    function quad(a: number, b: number, c: number, d: number) {
      indices.push(a, b, c, c, b, d);
    }
    for (let start = 0; start < width; start += pleat) {
      for (const face of [1, -1]) {
        const panel = rows.map((row) =>
          row
            .slice(start, start + pleat + 1)
            .map((vertex) =>
              vertex(face * halfThickness, face > 0 ? dye : lining),
            ),
        );
        for (let j = 0; j < last; j++)
          for (let i = 0; i < pleat; i++) {
            const a = panel[j],
              b = panel[j + 1];
            if (face > 0) quad(a[i], b[i], a[i + 1], b[i + 1]);
            else quad(a[i + 1], b[i + 1], a[i], b[i]);
          }
      }
    }
    // Walk the boundary in face order and close the two plies. The
    // turned bottom edge carries a proud gilt welt and inset running stitch.
    const border = [
      ...rows.slice(0, last).map((row) => row[0]),
      ...rows[last].slice(0, width),
      ...rows
        .slice(1)
        .reverse()
        .map((row) => row[width]),
      ...rows[0].slice(1).reverse(),
    ];
    border.forEach((a, i) => {
      const b = border[(i + 1) % border.length],
        gilt = hem && i >= last && i < last + width;
      const tone = gilt ? gold : 0x62142a;
      quad(
        b(halfThickness, tone, gilt),
        a(halfThickness, tone, gilt),
        b(-halfThickness, tone, gilt),
        a(-halfThickness, tone, gilt),
      );
    });
    if (hem)
      for (let i = 0; i < width; i++) {
        for (const j of [last - 1, last - 3]) {
          if (j === last - 3 && i % 2) continue;
          const a = rows[j],
            b = rows[j + 1],
            color = j === last - 1 ? gold : 0xffd482;
          for (const face of [1, -1]) {
            const depth = face * (halfThickness + 0.0007);
            const from = face > 0 ? i : i + 1,
              to = face > 0 ? i + 1 : i;
            quad(
              a[from](depth, color, true),
              b[from](depth, color, true),
              a[to](depth, color, true),
              b[to](depth, color, true),
            );
          }
        }
      }
  }

  const collar = r.scarf.matrixWorld
    .clone()
    .invert()
    .multiply(r.torso.matrixWorld);
  const yoke = (u: number) =>
    new Vector3(-0.083 + 0.051 * u * u, 0.035 - 0.009 * u * u, 0.174 * u);
  for (const s of [-1, 1]) {
    // Two bias-cut shoulder pieces narrow to the gold fasteners and
    // flare across the pauldrons into the gathered back edge.
    sheet(
      Array.from({ length: 9 }, (_, j) =>
        Array.from({ length: 9 }, (_, i) => {
          const t = j / 8,
            u = s * 0.72 + (i - 4) * 0.07;
          const point = new Vector3(0.079, 0.174, s * 0.093 + (i - 4) * 0.004)
            .applyMatrix4(collar)
            .lerp(yoke(u), t);
          point.y += sin(PI * t) * (0.043 + 0.007 * wedge((i - 4) / 2));
          point.z += s * 0.02 * sin(PI * t);
          return { point, u, v: 0, chest: 1 - t * t * (3 - 2 * t) };
        }),
      ),
      4,
      hue,
      false,
    );
    for (const [x, radius, color] of [
      [0.071, 0.031, bronze],
      [0.078, 0.027, gold],
      [0.084, 0.019, crimson],
      [0.09, 0.011, 0xffdc81],
    ]) {
      sweep(
        r.torso,
        color,
        [
          [x, 0.174, s * 0.093, radius],
          [x + 0.006, 0.174, s * 0.093, radius * 0.87],
        ],
        8,
        0.81,
        false,
        { material: "brass", creaseCaps: true },
      );
    }
  }
  // Each column runs from a gather on the yoke to a point on the bias
  // hem. Paired mountain and valley folds diverge from the two pins.
  // [suspension, hem position, fold depth, change in hem length]
  const folds = [
    [-1, -1, 0.009, -0.014],
    [-0.84, -0.88, -0.023, 0.002],
    [-0.74, -0.67, 0.041, 0.016],
    [-0.61, -0.49, -0.032, 0.01],
    [-0.38, -0.18, 0.023, 0.028],
    [0.13, 0.07, -0.02, 0.008],
    [0.51, 0.33, 0.038, 0.015],
    [0.68, 0.52, -0.038, 0.01],
    [0.79, 0.74, 0.028, 0.005],
    [0.91, 0.89, -0.026, -0.012],
    [1, 1, 0.008, -0.052],
  ];
  const divisions = 6;
  for (const short of [false, true]) {
    const steps = short ? 10 : 25,
      seam = short ? 0.021 : 0.009;
    const lengths = Array.from(
      { length: steps },
      (_, i) => (i / steps) * (1 - 4 * seam),
    );
    lengths.push(1 - 4 * seam, 1 - 3.4 * seam, 1 - seam, 1);
    sheet(
      lengths.map((length) =>
        Array.from({ length: (folds.length - 1) * divisions + 1 }, (_, i) => {
          const k = Math.min(folds.length - 2, Math.floor(i / divisions)),
            t = i / divisions - k;
          const [pin, edge, depth, drop] = folds[k].map(
            (a, n) => a + (folds[k + 1][n] - a) * t,
          );
          const v =
            length *
            (short ? 0.347 + 0.066 * (1 - pin * pin) + 0.016 * pin : 1);
          const u = pin + (edge - pin) * v;
          const fall = v * v,
            slack = sin(PI * v);
          const fold =
            (depth + 0.006 * sin(PI * t)) *
            (1 - Math.exp(-6 * v)) *
            (1 - 0.38 * fall);
          const point = yoke(pin).lerp(
            new Vector3(
              -span * (1.02 - 0.57 * edge),
              -0.47 - 0.112 * edge + 0.064 * edge * edge - drop,
              0.208 * edge - 0.032 * edge * edge,
            ),
            v,
          );
          point.x -=
            0.099 * slack +
            0.044 * fall * (1 - u * u) +
            0.029 * sin(2 * PI * v) * slack * (0.48 - u);
          point.y -=
            0.074 * slack +
            0.038 * fall * (1 - u * u) +
            0.026 * sin(2 * PI * v + u) * slack;
          point.z += 0.067 * slack * (1 - u * u) + 0.021 * sin(2 * PI * v) * u;
          const lift = fold + (short ? 0.012 + 0.027 * length : 0);
          point.x -= 0.45 * lift;
          point.y += 0.56 * lift;
          point.z += 0.82 * lift;
          // Turn the loose selvage across the train, exposing the lining.
          const turn = Math.max(0, (u - 0.79) / 0.21) * fall;
          point.z += 0.057 * turn;
          point.x -= 0.096 * turn;
          point.y += 0.048 * turn;
          return { point, u, v };
        }),
      ),
      divisions,
      short ? 0xcc2736 : hue,
      true,
    );
  }
  const mesh = new BufferGeometry();
  mesh.setIndex(indices);
  mesh.setAttribute("position", new Float32BufferAttribute(positions, 3));
  mesh.setAttribute("color", new Float32BufferAttribute(colors, 3));
  mesh.setAttribute("ao_gloss_mat", new Float32BufferAttribute(surfaces, 3));
  mesh.setAttribute("skinIndex", new Float32BufferAttribute(joints, 4));
  mesh.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  mesh.setAttribute(
    "contourIndex",
    new Uint32BufferAttribute(
      new Uint32Array(positions.length / 3).fill(0xffffffff),
      1,
    ),
  );
  mesh.computeVertexNormals();
  appendWasmMesh(r, mesh.applyMatrix4(r.scarf.matrixWorld), bindings);
}

function cloak(r: Rig, hue: number, lining: number, span: number) {
  if (r.root.userData.keeper === 2) return crimsonMantle(r, hue, lining, span);
  const chain = [r.scarf];
  for (let i = 1; i <= 3; i++) {
    const b = secondaryJoint(chain[i - 1], "mantle" + i, [
      -span * 0.225,
      -0.103,
      0,
    ]);
    b.userData.flex = [i, 0.36 + 0.061 * i, 1];
    chain.push(b);
  }
  const fall = span * 0.76;
  surface(r.scarf, {
    shape: "addRibbon",
    color: hue,
    gloss: 0.08,
    material: materials.cloth,
    pleats: 4.35,
    amplitude: 0.016,
    thickness: 0.004,
    sides: 72,
    steps: 6,
    creaseDegrees: 85,
    joints: [
      [0.03, 0.35, chain[1]],
      [0.35, 0.67, chain[2]],
      [0.67, 1, chain[3]],
    ],
    sections: [
      [0.031, 0.012, 0, 0.115, 0.049, 0.2],
      [-0.025, -0.037, 0, 0.145, 0.046, -0.5],
      [-span * 0.22, -fall * 0.29, -0.01, 0.174, 0.043, 0.32],
      [-span * 0.47, -fall * 0.56, -0.035, 0.209, 0.065, 1.8],
      [-span * 0.73, -fall * 0.76, -0.046, 0.242, 0.079, 2.3],
      [-span, -fall, -0.028, 0.278, 0.066, 1.6],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        normal = g.getAttribute("normal"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const v = Math.max(
          0,
          Math.min(1, (-x * span - y * fall) / (span * span + fall * fall)),
        );
        const u = (z + 0.035 * v) / (0.115 + 0.163 * v);
        const cut =
          Math.max(0, cos(21 * u + sin(8 * u))) ** 12 *
          (0.091 + 0.082 * sin(15 * u) ** 2);
        const hem = v ** 7,
          turn = Math.max(0, u - 0.76) ** 2;
        const wave = 0.036 * sin(6 * u + 4 * v) + 0.029 * cos(12 * u - v * 3);
        p.setXYZ(
          i,
          x + v * (0.174 * u + wave) + hem * cut,
          y +
            v * (-0.194 * u + wave + 0.71 * turn) +
            hem * (cut * 0.54 + 0.014 * sin(48 * u)),
          z + v * (wave * 0.35 + 0.36 * turn),
        );
        const inside = normal.getX(i) * fall - normal.getY(i) * span > 0;
        const dye = Math.abs(u) > 0.97 ? 0x762539 : inside ? lining : hue;
        const shade = 0.91 + 0.12 * sin(u * 13 + v * 3) - 0.23 * hem;
        c.setXYZ(
          i,
          ((dye >> 16) * shade) / 255,
          (((dye >> 8) & 255) * shade) / 255,
          ((dye & 255) * shade) / 255,
        );
      }
      g.computeVertexNormals();
    },
  });
}
const oniThigh = 1.14,
  oniShin = 1.21;
const oniRise = 22;
const armLengths: Partial<Record<number, [number, number]>> = {
  0: [0.185, 0.183],
  2: [0.196, 0.186],
  4: [0.17, 0.154],
  5: [0.185, 0.17],
};
function proportions(r: Rig, id: number) {
  const giant = id === 0 || id === 5;
  r.head.scale.setScalar(
    [0.505, 0.52, 0.45, 0.61, 0.54, 0.51, 0.73, 0.59, 0.54][id],
  );
  if (!r.lumbar || !r.neck) {
    r.head.position.set(0.098, 0.299, 0);
    return;
  }
  r.lumbar.position.y = 0.037;
  r.torso.position.y = 0.036 + (id === 0 ? oniRise / 1000 : 0);
  r.neck.position.set(0.009, id === 0 ? 0.253 : 0.226, 0);
  r.scarf.position.set(-0.04, -0.032, 0);
  r.head.position.set(
    id === 0 ? 0.039 : 0.013,
    id === 1 || id === 0 ? 0.078 : 0.044,
    0,
  );
  // The planted foot solver reads these two lengths directly. Keep the
  // sole offset and the hip-to-ankle span consistent in the bind as well.
  if (id === 0)
    r.hips.position.y +=
      (1 - oniThigh) * r.knee.position.y + (1 - oniShin) * r.foot.position.y;
  // Raise the hips on longer tibiae. Keep both soles on the bind plane.
  if (id === 2) r.hips.position.y += 0.032;
  const [upper, lower] = armLengths[id] ?? [0.155, 0.15];
  for (const { a, t, s, e, h, k, f } of both(r)) {
    if (id === 0) {
      k.position.y *= oniThigh;
      f.position.y *= oniShin;
    } else if (id === 2) f.position.y -= 0.032;
    e.position.y = -upper;
    h.position.y = -lower;
    a.position.set(
      -s * 0.013,
      id === 0 ? (s < 0 ? 0.225 : 0.21) : 0.178,
      s * (id === 0 ? 0.213 : id === 2 ? 0.17 : giant ? 0.154 : 0.117),
    );
    t.position.set(
      -s * 0.018,
      0,
      s * (giant ? 0.078 : id === 2 ? 0.073 : 0.061),
    );
  }
  if (id !== 0 && id !== 8) {
    if (id !== 2)
      surface(r.torso, {
        color: id === 5 ? bronze : midnight,
        material: materials.lacquer,
        gloss: 0.46,
        joints: [
          [0.1, 0.62, r.neck],
          [0.62, 1, r.head],
        ],
        sections: [
          [0, 0.155, 0, 0.08, 0.052],
          [0.003, 0.201, 0, 0.054, 0.049],
          [0.015, 0.235, 0, 0.04, 0.041],
          [0.023, 0.277, 0, 0.043, 0.042],
        ],
      });
    if (id === 2 || id === 4 || id === 7)
      for (let i = 0; i < 3; i++) {
        const y = 0.248 - 0.016 * i,
          w = 0.044 + 0.006 * i;
        surface(r.torso, {
          shape: "addShell",
          axis: [0, 0, -1],
          arc: 4.36,
          color: i === 2 ? bronze : steel,
          gloss: 0.74,
          material: materials.steel,
          sides: 18,
          steps: 2,
          bone: r.neck,
          joints: [[0, 1, r.head]],
          sections: [
            [0.012, y, 0, w, w],
            [0.011, y - 0.017, 0, w + 0.007, w + 0.006],
          ],
        });
      }
  }
}

function obi(r: Rig, hue: number) {
  surface(r.hips, {
    color: hue,
    gloss: 0.17,
    sides: 32,
    pleats: 9,
    amplitude: 0.024,
    sections: [
      [0, 0.01, 0, 0.09, 0.067],
      [0, 0.024, 0, 0.086, 0.064],
      [0, 0.043, 0, 0.082, 0.063],
      [0, 0.057, 0, 0.076, 0.059],
    ],
  });
  for (let i = 0; i < 2; i++) {
    const y = 0.023 + i * 0.018;
    surface(r.hips, {
      color: midnight,
      gloss: 0.26,
      sides: 24,
      steps: 1,
      sections: [
        [0, y, 0, 0.088 - i * 0.004, 0.068],
        [0, y + 0.005, 0, 0.087 - i * 0.004, 0.068],
      ],
    });
  }
  orb(r.hips, bronze, [0.067, 0.034, 0], [0.009, 0.019, 0.026], 0.8, false);
  for (const s of [-1, 1])
    surface(r.hips, {
      shape: "addRibbon",
      color: hue,
      pleats: 1.5,
      amplitude: 0.003,
      sides: 9,
      joints: [[0.13, 0.91, s > 0 ? r.thigh : r.offThigh]],
      sections: [
        [0.069, 0.029, 0, 0.011, 0.004],
        [0.082, 0.008, 0.016 * s, 0.014, 0.006],
        [0.091, -0.052, 0.034 * s, 0.013, 0.004],
        [0.104, -0.112, 0.04 * s, 0.018, 0.004],
      ],
    });
}

// The plate, rolled edge and stitches share one elliptical section. Keep
// the section horizontal even when the lower edge flares away from the leg.
type Lamella = [y: number, width: number, depth: number, offset: number];
type PlatePoint = (u: number, v: number, raise?: number) => Point;
// Thread the paired holes across a joint, keeping the braid clear of
// the flared bottom rim of the upper plate.
function lacePlates(b: Bone, upper: PlatePoint, lower: PlatePoint) {
  for (const u of [-0.55, 0.55]) {
    for (const side of [-1, 1]) {
      const from = u + 0.115 * side,
        to = u - 0.115 * side;
      const points = [
        upper(from, 0.59, 0.003),
        upper(u + side * 0.036, 0.96, 0.006),
        lower(u - side * 0.032, 0.35, 0.009),
        lower(to, 0.62, 0.002),
      ];
      line(b, side > 0 ? 0xff4833 : 0xc61e30, 0.0043, points, 0.18);
      for (const hole of [points[0], points[3]])
        orb(b, gold, hole, [0.0056, 0.0056, 0.0056], 0.78, false);
    }
  }
}
function lamella(
  b: Bone,
  angle: number,
  arc: number,
  top: Lamella,
  bottom: Lamella,
  color: number,
  rim: number,
  stitches: number,
  cord = gold,
  point = 0.008,
  thickness = 0.005,
) {
  const at = (u: number, v: number, raise = 0): Point => {
    const a = (u * arc) / 2,
      width = top[1] + (bottom[1] - top[1]) * v,
      depth = top[2] + (bottom[2] - top[2]) * v,
      x = top[3] + (bottom[3] - top[3]) * v + (depth + raise) * cos(a),
      z = (width + raise) * sin(a),
      y = top[0] + (bottom[0] - top[0]) * v - point * (1 - Math.abs(u)) * v;
    return [
      x * cos(angle) - z * sin(angle),
      y,
      z * cos(angle) + x * sin(angle),
    ];
  };
  const sides = arc < 2 ? 6 : arc < 3 ? 8 : 12;
  // Use the shell's inner and outer skins as a template for each row.
  surface(b, {
    shape: "addShell",
    axis: [0, 0, -1],
    arc,
    thickness,
    color,
    material: materials.lacquer,
    gloss: 0.59,
    steps: 1,
    sides,
    sections: [
      [0, top[0], 0, top[1], top[2]],
      [0, bottom[0], 0, bottom[1], bottom[2]],
    ],
    sculpt(g) {
      const p = g.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const v = (p.getY(i) - top[0]) / (bottom[0] - top[0]);
        const depth = top[2] + (bottom[2] - top[2]) * v,
          width = top[1] + (bottom[1] - top[1]) * v,
          x = p.getX(i),
          z = p.getZ(i);
        const inset = Math.hypot(x / depth, z / width) < 0.98 ? thickness : 0;
        const u =
          (2 * Math.atan2(z / (width - inset), x / (depth - inset))) / arc;
        p.setXYZ(i, ...at(u, v, -inset));
      }
      g.computeVertexNormals();
    },
  });
  for (const [v, hue, width] of [
    [0.92, midnight, 0.0038],
    [1, rim, 0.0027],
  ])
    line(
      b,
      hue,
      width,
      Array.from({ length: sides + 1 }, (_, i) =>
        at((2 * i) / sides - 1, v, 0.001),
      ),
      0.82,
      4,
    );
  for (let i = 0; i < stitches; i++) {
    const u = (2 * i + 1) / stitches - 1,
      du = 0.54 / stitches;
    if (b.name === "oniSode")
      for (const edge of [-1, 1]) {
        const hole = u + edge * du;
        orb(
          b,
          bronze,
          at(hole, 0.29, 0.001),
          [0.006, 0.006, 0.006],
          0.86,
          false,
        );
        orb(
          b,
          gold,
          at(hole, 0.29, 0.004),
          [0.0035, 0.0035, 0.0035],
          0.89,
          false,
        );
      }
    line(
      b,
      cord,
      0.0025,
      [
        at(u - du, 0.29),
        at(u - du * 0.5, 0.49, 0.003),
        at(u, 0.71, 0.002),
        at(u + du * 0.5, 0.49, 0.003),
        at(u + du, 0.29),
      ],
      0.33,
      4,
    );
  }
  return at;
}
function warFoot(f: Bone, s: number, oni: boolean) {
  const size = oni ? 1.09 : 1;
  // Flat tread, cut-back arch and rounded projecting forefoot.
  const sole = [
    [-0.049, 0.022],
    [-0.036, 0.038],
    [0.002, 0.04],
    [0.04, 0.034],
    [0.083, 0.048],
    [0.112, 0.048],
    [0.132, 0.033],
    [0.138, 0.012],
  ];
  for (const [y, hue, d] of [
    [-0.032, 0x180f21, 0.008],
    [-0.022, oni ? 0xbc8145 : bronze, 0.004],
  ]) {
    surface(f, {
      color: hue,
      axis: [0, 0, 1],
      bevel: 0.85,
      sides: 12,
      steps: 2,
      sections: sole.map(([x, w]) => [x * size, y, 0, w * size, d]),
    });
  }
  if (oni) {
    // The heel cup rises behind the Achilles and ties into both straps.
    surface(f, {
      color: 0x492032,
      material: materials.cloth,
      axis: [0, 0, 1],
      bevel: 0.52,
      sides: 12,
      sections: [
        [-0.05, -0.009, 0, 0.027, 0.013],
        [-0.04, 0.006, 0, 0.038, 0.026],
        [-0.021, 0.017, 0, 0.039, 0.025],
        [-0.011, 0.022, 0, 0.034, 0.016],
      ],
    });
  }
  const toes = oni ? [0.014, 0.0097, 0.0085, 0.0076, 0.0067] : [0.016, 0.028];
  let edge = -0.046;
  for (const [i, w] of toes.entries()) {
    const z = (edge + w) * size * s,
      x = (0.128 - 0.002 * i - 0.001 * i * i) * size;
    edge += 2 * w;
    surface(f, {
      color: oni ? 0xb6392c : steel,
      material: oni ? materials.skin : materials.steel,
      bevel: 0.36,
      sides: 8,
      steps: 2,
      gloss: oni ? 0.14 : 0.71,
      sections: [
        [0.071 * size, -0.005, z, w * size, 0.012],
        [x - 0.022, -0.001 - i * 0.001, z, w * size, 0.015 - i * 0.001],
        [x - 0.007, -0.006, z, w * size, 0.011],
        [x, -0.009, z, w * 0.65, 0.006],
      ],
    });
    if (oni)
      sweep(
        f,
        0x522437,
        [
          [x - 0.015, 0.006 - i * 0.0009, z, 0.002, w * 0.74],
          [x - 0.006, 0.005 - i * 0.0009, z, 0.003, w * 0.77],
          [x + 0.002, -0.001, z, 0, w * 0.24],
        ],
        5,
        0.48,
        false,
      );
  }
  for (const dir of [-1, 1]) {
    const strap: Section[] = [
      [-0.019, 0.023, dir * 0.034 * size, 0.009],
      [0.024, 0.036, dir * 0.022 * size, 0.009],
      [0.052 * size, 0.029, 0, 0.01],
      [0.071 * size, 0.017, -dir * 0.032 * size, 0.009],
      [0.081 * size, -0.021, -dir * 0.044 * size, 0.01],
    ];
    sweep(f, oni ? 0x482438 : midnight, strap, 7, 0.24, false);
    line(
      f,
      oni ? 0xeab86f : bronze,
      0.0027,
      strap.map(([x, y, z]) => [x + 0.006, y + 0.005, z]),
      0.48,
    );
  }
  // Anchor the crossing straps to the counter below the ankle hinge.
  for (const d of [-1, 1]) {
    line(f, oni ? 0x492032 : midnight, 0.007, [
      [-0.044, 0.004, d * 0.023],
      [-0.028, 0.016, d * 0.035],
      [-0.019, 0.022, d * 0.035],
      [0.003, 0.017, d * 0.034],
    ]);
    orb(
      f,
      bronze,
      [-0.019, 0.019, d * 0.04],
      [0.006, 0.006, 0.003],
      0.76,
      false,
    );
  }
}
function lordLeg(t: Bone, k: Bone, f: Bone, s: number) {
  // Separate thigh guards follow the femur beneath front and side tassets.
  for (let i = 0; i < 2; i++) {
    const y = -0.108 - i * 0.039,
      w = 0.07 - i * 0.006;
    lamella(
      t,
      s * 0.57,
      2.48,
      [y, w, w, 0],
      [y - 0.04, w + 0.002, w + 0.001, 0.005],
      i === 1 ? 0x302c44 : 0x253049,
      i ? bronze : midnight,
      0,
    );
  }
  for (const angle of [-0.03, 1.53, 3.08]) {
    let previous: PlatePoint | undefined;
    for (let i = 0; i < 2; i++) {
      const y = 0.017 - i * 0.054,
        w = 0.073 + i * 0.006;
      const plate = lamella(
        t,
        s * angle,
        1.44,
        [y, w, w, 0.002],
        [y - 0.064, w + 0.013, w + 0.013, 0.009],
        i === 1 ? 0x282339 : steel,
        i ? gold : bronze,
        0,
        crimson,
        0.006,
        0.008,
      );
      if (previous) lacePlates(t, previous, plate);
      previous = plate;
    }
  }

  // The pivot is carried between femur and tibia. The two crimson
  // webbing tails take up the bend independently above and below it.
  const hinge = 0.44;
  for (const d of [-1, 1]) {
    for (const upper of [false, true]) {
      const y = upper ? 0.059 : -0.058;
      const strap: Section[] = [
        [-0.047, y, d * 0.017, 0.008, 0.004],
        [-0.024, y, d * 0.047, 0.009, 0.004],
        [-0.004, y * 0.64, d * 0.051, 0.008, 0.004],
        [0.014, 0, d * 0.051, 0.007, 0.004],
      ];
      sweep(k, upper ? 0xd11d32 : crimson, strap, 8, 0.17, false, {
        material: "cloth",
        blend: {
          bone: t,
          weights: upper ? [1, 1, 0.86, hinge] : [0, 0, 0.12, hinge],
        },
      });
    }
    for (const [z, radius, hue] of [
      [0.04, 0.019, midnight],
      [0.051, 0.016, gold],
      [0.057, 0.01, steel],
      [0.061, 0.004, ivory],
    ]) {
      sweep(
        k,
        hue,
        [
          [0.014, 0, d * z, radius],
          [0.014, 0, d * (z + 0.005), radius * 0.88],
        ],
        8,
        0.72,
        false,
        { material: "steel", blend: { bone: t, weights: [hinge, hinge] } },
      );
    }
  }
  // A fluted shield floats outside two narrower sliding lames. Each
  // lame has a constant weight across its full width so its rim stays
  // straight. The open back leaves the quilted knee hollow free to fold.
  function poleyn(weight: number, rows: Lamella[], tone: number) {
    surface(k, {
      shape: "addShell",
      axis: [0, 0, -1],
      arc: 2.96,
      thickness: 0.005,
      color: tone,
      material: materials.steel,
      gloss: 0.76,
      crossJoints: [t],
      sides: 12,
      steps: 1,
      creaseDegrees: 22,
      sections: rows.map(([y, w, depth]) => [0, y, 0, w, depth]),
      sculpt(g) {
        const p = g.getAttribute("position"),
          color = g.getAttribute("color"),
          ids = g.getAttribute("skinIndex"),
          weights = g.getAttribute("skinWeight");
        for (let i = 0; i < p.count; i++) {
          ids.setXYZW(i, 0, 1, 0, 0);
          weights.setXYZW(i, 1 - weight, weight, 0, 0);
          const x = p.getX(i),
            y = p.getY(i),
            z = Math.abs(p.getZ(i));
          const ridge = wedge(z / 0.038);
          const row = rows.find(([height]) => Math.abs(height - y) < 0.001)!;
          p.setX(i, x + row[3] + 0.009 * ridge);
          p.setY(i, y - 0.009 * ridge);
          if (Math.abs(y - rows[0][0]) < 0.001)
            color.setXYZ(i, 0.93, 0.64, 0.28);
          else if (x < 0.015) color.setXYZ(i, 0.13, 0.15, 0.23);
          else if (z < 0.002) color.setXYZ(i, 0.51, 0.59, 0.71);
        }
        g.computeVertexNormals();
      },
    });
  }
  poleyn(
    0.68,
    [
      [0.044, 0.038, 0.032, 0.009],
      [0.039, 0.043, 0.036, 0.009],
      [0.015, 0.042, 0.034, 0.008],
    ],
    0x30374e,
  );
  poleyn(
    0.22,
    [
      [-0.016, 0.045, 0.04, 0.008],
      [-0.022, 0.046, 0.042, 0.008],
      [-0.043, 0.041, 0.038, 0.008],
    ],
    0x333d54,
  );
  poleyn(
    hinge,
    [
      [0.035, 0.04, 0.045, 0.018],
      [0.028, 0.046, 0.048, 0.017],
      [0.009, 0.05, 0.049, 0.014],
      [-0.009, 0.048, 0.047, 0.014],
      [-0.028, 0.032, 0.038, 0.021],
      [-0.033, 0.022, 0.033, 0.025],
    ],
    0x56617b,
  );
  // Suneate with a peaked center stave, turned lip and a cutaway
  // behind the knee. Taper the side plates into the ankle mortise.
  const ankle = f.position.y;
  surface(k, {
    shape: "addShell",
    axis: [0, 0, -1],
    arc: 3.58,
    thickness: 0.006,
    color: 0x424d68,
    material: materials.steel,
    gloss: 0.69,
    sides: 16,
    steps: 3,
    creaseDegrees: 24,
    sections: [
      [0, -0.039, 0, 0.043, 0.041],
      [0, -0.047, 0, 0.048, 0.046],
      [-0.009, -0.078, 0, 0.054, 0.054],
      [-0.009, -0.108, 0, 0.051, 0.052],
      [-0.006, -0.144, 0, 0.04, 0.044],
      [-0.001, -0.185, 0, 0.032, 0.036],
      [0, ankle + 0.066, 0, 0.032, 0.033],
      [0, ankle + 0.047, 0, 0.033, 0.034],
      [0, ankle + 0.041, 0, 0.03, 0.031],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = Math.abs(p.getZ(i));
        if (x > 0 && z < 0.002) p.setX(i, x + 0.009);
        if (y > -0.065) p.setY(i, y - 0.013 * wedge((x + 0.03) / 0.055));
        if (y < ankle + 0.051 || y > -0.046) c.setXYZ(i, 0.52, 0.33, 0.2);
        else if (x < 0.017) c.setXYZ(i, 0.15, 0.16, 0.25);
      }
      g.computeVertexNormals();
    },
  });
  for (const d of [-1, 1]) {
    line(
      k,
      0x788299,
      0.0025,
      [
        [0.024, -0.05, d * 0.04],
        [0.021, -0.083, d * 0.044],
        [0.019, -0.12, d * 0.04],
        [0.017, ankle + 0.049, d * 0.028],
      ],
      0.84,
    );
  }
  surface(f, {
    color: 0x39344d,
    material: materials.cloth,
    gloss: 0.1,
    bevel: 0.63,
    sides: 10,
    sections: [
      [0, 0.04, 0, 0.026, 0.028],
      [-0.005, 0.027, 0, 0.035, 0.036],
      [-0.008, 0.001, 0, 0.039, 0.04],
      [-0.008, -0.019, 0, 0.037, 0.039],
    ],
  });
  // The two ties close behind the calf. The lower tie sits just above
  // the ankle, where the laced tabi emerges from the open greave.
  for (const [y, x, w, depth] of [
    [-0.064, -0.008, 0.054, 0.056],
    [-0.18, -0.004, 0.034, 0.039],
  ]) {
    const band = Array.from({ length: 21 }, (_, j): Point => {
      const a = (j * PI) / 10;
      const front = Math.max(0, cos(a));
      return [
        x + depth * cos(a) + 0.006 * front ** 12,
        y + 0.007 * sin(a) - 0.009 * cos(a),
        w * sin(a),
      ];
    });
    line(k, 0x66182a, 0.006, band, 0.2);
    line(
      k,
      scarlet,
      0.003,
      band.map(([x, y, z]) => [x, y + 0.004, z]),
      0.26,
    );
    orb(k, gold, [x, y + s * 0.007, s * w], [0.009, 0.008, 0.005], 0.81, false);
  }
  // Bind the split toe to a high cloth ankle. A pair of cords crosses
  // the instep and returns to the heel beneath the shin plate.
  surface(f, {
    color: 0x393449,
    material: materials.cloth,
    gloss: 0,
    axis: [0, 0, 1],
    sides: 12,
    steps: 3,
    sections: [
      [-0.026, 0.009, 0, 0.029, 0.028],
      [0.001, 0.013, 0, 0.036, 0.033],
      [0.025, 0.009, 0, 0.035, 0.028],
      [0.057, 0.002, 0, 0.036, 0.022],
      [0.089, -0.003, 0, 0.042, 0.018],
    ],
  });
  warFoot(f, s, false);
  for (const d of [-1, 1]) {
    const lace: Point[] = [
      [-0.031, 0.026, d * 0.021],
      [-0.008, 0.036, d * 0.033],
      [0.015, 0.022, d * 0.035],
      [0.032, 0.007, d * 0.034],
      [0.053, -0.013, d * 0.036],
    ];
    line(f, 0xc5302b, 0.0046, lace, 0.2);
    line(
      f,
      0xf6bd6b,
      0.0032,
      [
        [-0.032, 0.004, d * 0.035],
        [-0.01, 0.011, d * 0.04],
        [0.012, 0.025, d * 0.036],
        [0.026, 0.033, d * 0.024],
        [0.036, 0.035, 0],
      ],
      0.17,
    );
  }
  for (const d of [-1, 1]) {
    line(
      f,
      0xf3b86b,
      0.0036,
      [
        [-0.025, 0.038, d * 0.024],
        [0.001, 0.026, d * 0.037],
        [0.028, 0.039, 0],
        [0.042, 0.024, -d * 0.032],
        [0.067, 0.03, 0],
        [0.084, 0.01, d * 0.036],
      ],
      0.25,
    );
  }
}

// The rectangular section of the greave opens at the knee. Separate thigh
// lames progressively pick up the femur as they descend from the belt.
function legArmor(r: Rig, main: number, edging: number, muscle: boolean) {
  const skin = main === steel ? 0xc63132 : 0x476c69;
  for (const { t, k, f, s } of both(r)) {
    const size = muscle ? 1.23 : 1;
    surface(t, {
      color: muscle ? skin : ash,
      sculpt: muscle ? limbRelief(s, false) : undefined,
      material: muscle ? materials.skin : materials.cloth,
      bone: r.hips,
      joints: [
        [0, 0.21, t],
        [0.36, 0.62, k],
        [0.86, 1, f],
      ],
      bevel: 0.24,
      gloss: 0.14,
      steps: 4,
      sides: 24,
      sections: [
        [-0.006, 0.03, -s * 0.012, 0.05 * size, 0.052 * size],
        [-0.007, -0.025, 0, 0.057 * size, 0.061 * size],
        [0.003, -0.091, 0.004 * s, 0.059 * size, 0.066 * size, 0.09 * s],
        [0.014, -0.153, 0.002 * s, 0.05 * size, 0.056 * size, 0.15 * s],
        [0.012, -0.209, 0, 0.039 * size, 0.042 * size, -0.12 * s],
        [0.009, -0.246, 0, 0.034 * size, 0.038 * size],
        [0, -0.278, 0, 0.032 * size, 0.033 * size],
        [-0.012, -0.325, s * 0.004, 0.042 * size, 0.047 * size, 0.14 * s],
        [-0.012, -0.368, 0, 0.038 * size, 0.044 * size, -0.12 * s],
        [-0.006, -0.427, 0, 0.026 * size, 0.031 * size],
        [0, -0.484, 0, 0.023 * size, 0.025 * size],
        [0.004, -0.501, 0, 0.028 * size, 0.027 * size],
      ],
    });
    if (!muscle) {
      for (let i = 0; i < 3; i++) {
        const y = 0.012 - i * 0.046,
          w = 0.062 - i * 0.002;
        surface(t, {
          color: i === 1 ? steel : main,
          material: materials.lacquer,
          gloss: 0.59,
          shape: "addShell",
          axis: [0, 0, -1],
          arc: 3.92,
          thickness: 0.006,
          steps: 3,
          bone: i === 0 ? r.hips : t,
          joints: i === 0 ? [[0, 0.86, t]] : [],
          sections: [
            [0, y, 0, w, 0.062],
            [0.004, y - 0.029, 0, w + 0.004, 0.072],
            [0.007, y - 0.056, 0, w + 0.011, 0.078],
          ],
        });
        line(
          t,
          i === 2 ? edging : midnight,
          0.003,
          [
            [0.017, y - 0.056, 0.07 * s],
            [0.063, y - 0.056, 0.048 * s],
            [0.086, y - 0.056, 0],
          ],
          0.74,
        );
      }
      surface(k, {
        color: main,
        material: materials.steel,
        gloss: 0.76,
        shape: "addShell",
        arc: 3.94,
        axis: [0, 0, -1],
        sections: [
          [0.006, -0.025, 0, 0.039, 0.038],
          [0, -0.083, 0, 0.049, 0.046],
          [0, -0.165, 0, 0.035, 0.034],
          [0.005, -0.214, 0, 0.029, 0.027],
        ],
      });
      line(
        k,
        edging,
        0.003,
        [
          [0.043, -0.033, 0],
          [0.047, -0.082, 0],
          [0.031, -0.213, 0],
        ],
        0.85,
      );
    } else {
      for (let i = 0; i < 3; i++)
        trim(
          k,
          -0.159 - i * 0.023,
          0.045 - 0.005 * i,
          i === 1 ? bronze : midnight,
          0.017,
          0.38,
        );
    }
    surface(k, {
      color: muscle ? steel : main,
      material: materials.steel,
      gloss: 0.74,
      bevel: 0.56,
      sides: 10,
      steps: 3,
      sections: [
        [0.031, 0.034, 0, 0.029, 0.012],
        [0.038, 0.012, 0, 0.04, 0.021],
        [0.039, -0.009, 0, 0.033, 0.017],
        [0.032, -0.046, 0, 0.008, 0.006],
      ],
    });
    if (!muscle) {
      line(
        k,
        bronze,
        0.003,
        [
          [0.044, 0.021, 0.036 * s],
          [0.062, 0.009, 0],
          [0.045, 0.021, -0.036 * s],
        ],
        0.86,
      );
      trim(k, -0.198, 0.035, midnight, 0.014, 0.49);
      trim(k, -0.18, 0.036, main, 0.009, 0.73);
    }
    // Low heel, grounded sole, raised instep and split toes.
    surface(f, {
      color: midnight,
      bevel: 0.72,
      steps: 3,
      sides: 12,
      sections: [
        [-0.042, -0.027, 0, 0.03 * size, 0.011],
        [0.004, -0.027, 0, 0.033 * size, 0.012],
        [0.071, -0.027, 0, 0.041 * size, 0.013],
        [0.116, -0.023, 0, 0.033 * size, 0.01],
      ],
    });
    surface(f, {
      color: muscle ? skin : main,
      material: muscle ? materials.skin : materials.lacquer,
      bevel: 0.3,
      sections: [
        [-0.033, 0.004, 0, 0.027 * size, 0.021],
        [0.001, 0.011, 0, 0.033 * size, 0.034],
        [0.046, -0.001, 0, 0.035 * size, 0.023],
        [0.083, -0.007, 0, 0.038 * size, 0.014],
      ],
    });
    const count = muscle ? 4 : 2;
    for (let j = 0; j < count; j++) {
      const width = (0.04 * size) / count,
        z = s * (2 * j + 1 - count) * width,
        x = 0.122 - 0.006 * j;
      surface(f, {
        color: muscle ? skin : main,
        sides: 8,
        steps: 2,
        bevel: 0.5,
        material: muscle ? materials.skin : materials.lacquer,
        sections: [
          [0.061, -0.007, z, width, 0.014],
          [x - 0.013, -0.005, z, width, 0.014],
          [x, -0.009, z, width * 0.76, 0.009],
        ],
      });
    }
  }
}

// The unloaded hand closes toward the palm (+Z on the far arm).
// The middle metacarpal projects furthest and the little finger rolls in.
function fingers(palm: Bone, hue: number, s: number, heavy: boolean) {
  const mat = heavy ? materials.skin : materials.lacquer;
  const knuckles = secondaryJoint(palm, "knuckles" + s, [0, 0, 0]);
  knuckles.scale.setScalar(heavy ? 1 : 0.8);
  surface(knuckles, {
    color: hue,
    material: mat,
    bevel: 0.42,
    steps: 3,
    sides: 12,
    sections: [
      [-0.044, 0.014, 0.014 * s, 0.013, 0.016],
      [-0.019, 0.023, 0.019 * s, 0.021, 0.02],
      [0.023, 0.024, 0.019 * s, 0.023, 0.021],
      [0.044, 0.018, 0.019 * s, 0.013, 0.013],
    ],
  });
  // Finger chains live in grip space so the arc around the shaft survives
  // both forearm roll and the weapon's independent yaw.
  for (let i = 0; i < 4; i++) {
    const x = 0.031 - 0.021 * i,
      w = 0.0115 - 0.0008 * i;
    const mcp = secondaryJoint(knuckles, "knuckle" + s + "_" + i, [
      x,
      0.018,
      0.029 * s,
    ]);
    const pip = secondaryJoint(mcp, "middle" + s + "_" + i, [
      0,
      -0.033,
      0.002 * s,
    ]);
    const dip = secondaryJoint(pip, "distal" + s + "_" + i, [
      0,
      -0.016,
      -0.025 * s,
    ]);
    surface(mcp, {
      color: hue,
      material: mat,
      sides: 9,
      steps: 3,
      bevel: 0.32,
      joints: [
        [0.09, 0.47, pip],
        [0.5, 0.93, dip],
      ],
      sections: [
        [0, 0.011, -0.011 * s, w, w],
        [0, 0, 0.004 * s, w * 1.12, w],
        [0, -0.021, 0.007 * s, w, w],
        [0, -0.036, 0.001 * s, w, w],
        [0.001, -0.047, -0.017 * s, w, w * 0.93],
        [0.002, -0.046, -0.034 * s, w * 0.86, w * 0.76],
        [0.002, -0.038, -0.049 * s, w * 0.52, w * 0.58],
      ],
    });
  }
  const thumb = secondaryJoint(knuckles, "thumb" + s, [
    0.024,
    0.016,
    -0.014 * s,
  ]);
  const tip = secondaryJoint(thumb, "thumbTip" + s, [
    0.006,
    -0.022,
    -0.017 * s,
  ]);
  surface(thumb, {
    color: hue,
    material: mat,
    bevel: 0.3,
    joints: [[0.18, 0.9, tip]],
    sections: [
      [-0.027, 0.011, 0.018 * s, 0.019, 0.017],
      [0.002, 0.011, 0, 0.016, 0.018],
      [0.019, -0.004, -0.011 * s, 0.014, 0.015],
      [0.02, -0.021, -0.014 * s, 0.012, 0.013],
      [0.008, -0.035, -0.012 * s, 0.011, 0.01],
      [-0.002, -0.038, -0.01 * s, 0.007, 0.008],
    ],
  });
}

function kote(torso: Bone, a: Bone, e: Bone, s: number) {
  // Rolled leather straps pin the sode to the clavicle. Their lower
  // ends follow the shoulder, keeping the hinge seated as the arm lifts.
  for (const d of [-1, 1]) {
    sweep(
      a,
      0x802132,
      [
        [0.046 * d, 0.016, -0.061 * s, 0.009],
        [0.043 * d, 0.044, -0.031 * s, 0.011],
        [0.036 * d, 0.052, 0.006 * s, 0.01],
        [0.039 * d, 0.041, 0.043 * s, 0.008],
      ],
      8,
      0.24,
      false,
      {
        material: "cloth",
        blend: { bone: torso, weights: [1, 0.82, 0.31, 0] },
      },
    );
    orb(
      a,
      bronze,
      [0.039 * d, 0.041, 0.043 * s],
      [0.009, 0.008, 0.009],
      0.73,
      false,
    );
  }
  let previous: PlatePoint | undefined;
  for (let i = 0; i < 2; i++) {
    const y = 0.043 - i * 0.044,
      w = 0.058 + i * 0.009;
    const plate = lamella(
      a,
      1.43 * s,
      3.13,
      [y, w, 0.044 + 0.014 * i, 0.011 + 0.009 * i],
      [y - 0.055, w + 0.016, 0.063 + 0.014 * i, 0.02 + 0.009 * i],
      i ? 0x31374d : 0x25263c,
      i ? gold : bronze,
      0,
      scarlet,
      0.007,
      0.009,
    );
    if (previous) lacePlates(a, previous, plate);
    previous = plate;
  }
  // Telescoping upper lames. Each lower edge stands proud of the
  // next plate. Leave the inside of the crook free for the vambrace.
  for (const [i, [y, width, offset]] of [
    [-0.041, 0.061, 0.011],
    [-0.076, 0.053, 0.007],
    [-0.11, 0.046, 0.003],
  ].entries()) {
    lamella(
      a,
      s * (1.43 + i * 0.24),
      2.85 - i * 0.16,
      [y, width, width * 0.82, offset],
      [y - 0.043, width + 0.005, width * 0.94, offset + 0.003],
      i === 1 ? 0x3c445f : 0x29283f,
      i === 2 ? bronze : 0x596681,
      i === 0 ? 2 : 0,
      crimson,
      0.012,
      0.006,
    );
  }
  lamella(
    e,
    2 * s,
    3.85,
    [0.033, 0.04, 0.038, 0],
    [-0.026, 0.047, 0.048, 0],
    steel,
    bronze,
    0,
    gold,
    0.016,
  );

  for (const j of [-1, 1]) {
    const angle = s * (1.16 + j * 0.47);
    sweep(
      e,
      0x596277,
      [
        [0.018, 0.039],
        [0.044, 0.052],
        [0.094, 0.045],
        [0.125, 0.031],
      ].map(([v, d], i) => [
        d * cos(angle),
        -v,
        d * sin(angle),
        i === 0 || i === 3 ? 0.002 : 0.004,
      ]),
      5,
      0.86,
      false,
    );
  }
}

function arms(
  r: Rig,
  skin: number,
  main: number,
  edging: number,
  heavy: boolean,
) {
  for (const { a, e, h, s } of both(r)) {
    const palm = s === 1 ? r.weapon : h;
    const d = heavy ? 1 : 0.71;
    const l = -e.position.y,
      f = -h.position.y;
    surface(a, {
      color: skin,
      material: heavy ? materials.skin : materials.cloth,
      sculpt: heavy ? limbRelief(s, true) : undefined,
      gloss: 0.16,
      bone: r.torso,
      joints: [
        [0, 0.245, a],
        [0.37, 0.62, e],
        [0.79, 0.94, h],
        [0.94, 1, palm],
      ],
      bevel: 0.16,
      sides: 24,
      steps: 4,
      sections: [
        [0, 0.033, -0.066 * s, 0.026 * d, 0.036 * d],
        [-0.006, 0.027, -0.029 * s, 0.047 * d, 0.063 * d],
        [-0.008, 0.006, 0, 0.062 * d, 0.068 * d, 0.1 * s],
        [-0.002, -0.038, 0.006 * s, 0.059 * d, 0.068 * d, 0.12 * s],
        [0.004, -l * 0.45, 0.003 * s, 0.051 * d, 0.061 * d, 0.07 * s],
        [0.009, -l * 0.63, 0, 0.05 * d, 0.068 * d, -0.13 * s],
        [0.001, -l * 0.85, 0, 0.041 * d, 0.048 * d],
        [-0.004, -l, 0, 0.039 * d, 0.038 * d],
        [0.003, -l - f * 0.17, 0.005 * s, 0.046 * d, 0.05 * d, 0.13 * s],
        [0.01, -l - f * 0.34, 0.006 * s, 0.047 * d, 0.053 * d, 0.12 * s],
        [0.009, -l - f * 0.54, 0, 0.044 * d, 0.048 * d, 0.08 * s],
        [0.002, -l - f * 0.8, 0, 0.031 * d, 0.034 * d],
        [0, -l - f, 0, 0.028 * d, 0.029 * d],
        [0, -l - f - 0.012, 0, 0.025 * d, 0.023 * d],
      ],
    });
    if (!heavy || s === 1) {
      // Sode hang from the chest at the top and travel with the upper arm below.
      for (let i = 0; i < 3; i++) {
        const y = (heavy ? 0.078 : 0.063) - 0.036 * i,
          z = (0.022 + 0.009 * i) * s;
        const w = (heavy ? 0.095 : 0.077) - i * 0.003;
        const panel: Surface = {
          shape: "addShell",
          axis: [s, 0, 0],
          arc: 3.5,
          bone: i === 0 ? r.torso : a,
          joints: i === 0 ? [[0, 0.92, a]] : [],
          color: main,
          material: materials.lacquer,
          gloss: 0.63,
          sides: 15,
          steps: 3,
          thickness: 0.006,
          sections: [
            [0, y, z, w * 0.76, w * 0.45],
            [0, y - 0.024, z, w, w * 0.81],
            [0, y - 0.057, z, w * 1.1, w * 0.96],
          ],
        };
        surface(a, panel);
        if (i === 0) {
          surface(a, {
            color: main,
            material: materials.lacquer,
            gloss: 0.56,
            bevel: 0.34,
            sides: 16,
            steps: 3,
            bone: r.torso,
            joints: [[0.1, 0.91, a]],
            sections: [
              [0, y + 0.012, 0, w * 0.27, w * 0.38],
              [0, y - 0.004, 0, w * 0.55, w * 0.75],
              [0, y - 0.028, 0, w * 0.65, w * 0.9],
              [0, y - 0.049, 0, w * 0.57, w * 0.84],
            ],
          });
        }
        if (s === 1 && i > 0) {
          // Thread the lower pair of plates, keeping the cords on the same pivot.
          for (const u of [-0.62, -0.31, 0, 0.31, 0.62]) {
            const at = (dx: number, drop: number): Point => [
              w * u + dx,
              y - drop,
              z +
                w *
                  (0.76 + drop * 4.1) *
                  Math.sqrt(1 - (u + dx / w) ** 2 * 0.84),
            ];
            line(
              a,
              i === 1 ? crimson : bronze,
              0.0027,
              [at(-0.006, 0.025), at(0, 0.045), at(0.006, 0.025)],
              0.32,
            );
          }
        }
        surface(a, {
          ...panel,
          color: i === 2 ? edging : bronze,
          gloss: 0.87,
          material: materials.brass,
          steps: 1,
          bone: a,
          joints: [],
          sections: [
            [0, y - 0.052, z, w * 1.1, w * 0.97],
            [0, y - 0.058, z, w * 1.1, w * 0.99],
          ],
        });
      }
    }
    if (!heavy) {
      surface(e, {
        color: main,
        gloss: 0.74,
        material: materials.steel,
        bevel: 0.38,
        sides: 12,
        sections: [
          [0, -0.018, 0, 0.039, 0.045],
          [0.005, -0.049, 0, 0.044, 0.048],
          [0, -0.119, 0, 0.032, 0.035],
          [0, -0.134, 0, 0.029, 0.032],
        ],
      });
    }
    trim(e, -f + 0.027, heavy ? 0.038 : 0.031, edging, 0.01);
    trim(e, -f + 0.043, heavy ? 0.042 : 0.035, midnight, 0.014, 0.47);
    fingers(palm, skin, s, heavy);
  }
}
function pauldron(b: Bone, s: number, hue: number, rim: number, span: number) {
  // Angular ridges sit proud of the underarm so the shoulder can roll.
  for (let i = 0; i < 3; i++) {
    const y = 0.046 - i * 0.042,
      w = span * (1 - i * 0.084),
      z = s * (0.093 + i * 0.012);
    const ridge: Point[] = [
      [-w * 1.13, y + 0.051, z * 0.7],
      [-w * 0.18, y + 0.037, z],
      [w * 0.86, y + 0.008, z * 0.71],
      [w, y - 0.054, z * 0.73],
      [-w * 0.29, y - 0.043, z * 1.18],
      [-w, y - 0.009, z],
    ];
    plate(b, hue, ridge, 0.036, 0.6, true, 0.009, "lacquer");
    for (const u of [-0.58, -0.25, 0.08, 0.41]) {
      const v = z * (1.12 - Math.abs(u + 0.22) * 0.36) + 0.009;
      const h = y - 0.012 - 0.02 * u;
      line(
        b,
        i === 1 ? rim : crimson,
        0.004,
        [
          [w * u - 0.008, h + 0.016, v - 0.007],
          [w * u, h, v],
          [w * u + 0.009, h + 0.017, v - 0.009],
        ],
        0.27,
      );
      orb(b, bronze, [w * u, h - 0.006, v], [0.005, 0.006, 0.006], 0.86, false);
    }
    if (i === 0) rosette(b, -w * 0.2, y + 0.008, z * 1.12 + 0.006, 0.029, rim);
    line(
      b,
      rim,
      i === 2 ? 0.006 : 0.003,
      ridge.slice(3).map(([x, y, z]) => [x, y, z + 0.005 * s]),
      0.94,
    );
  }
}
// Crown, temple, cheek and nape locks have distinct partings and breaks.
// Each crest and its torn tip follow the very same moving joint as the mass.
function ashMane(r: Rig, oni = false) {
  const b = r.hair;
  const locks = [
    // root height, spread, arch, reach, tip height, tip spread, width, hook
    [71, 19, 149, 232, 179, 54, 38, 38],
    [64, 48, 123, 319, 107, 112, 53, -23],
    [53, 79, 91, 255, 49, 185, 46, 39],
    [24, 96, 47, 359, 13, 132, 57, -53],
    [1, 101, 17, 297, -92, 208, 51, 32],
    [-28, 83, -44, 318, -144, 122, 48, -49],
    [-38, 74, -87, 206, -223, 171, 40, 25],
    [0, 33, 14, 265, -174, 27, 71, -26],
  ];
  for (const s of [-1, 1])
    for (const [
      i,
      [root, spread, arch, reach, tip, flare, w, hook],
    ] of locks.entries()) {
      const curl = secondaryJoint(b, "lock" + s + "_" + i, [0, 0, 0]);
      curl.userData.flex = [1 + (i % 3), 0.55 + 0.19 * sin(i), s];
      const scale = (oni ? 1.29 : 1.02) * (1 + 0.14 * sin(i * 4.3 + s)),
        length = reach * scale,
        end = tip + 32 * cos(i * 3 + s) + (oni ? (i < 3 ? 38 : -21) : 0),
        width = w * (oni ? 1.27 : 1),
        rise = arch + (oni ? 26 : 0),
        turn = hook * (s > 0 ? 1 : -0.61);
      const path = flow(
        [
          [12, root, spread * 0.83, width * 0.64],
          [-58, root * 0.52 + rise * 0.48, spread * 1.16, width],
          [-length * 0.46, rise, flare * 0.83, width * 0.94],
          [
            -length * 0.68,
            0.55 * rise + 0.45 * end + turn,
            flare * 1.08,
            width * 0.64,
          ],
          [
            -length * 0.86,
            0.21 * rise + end * 0.79 + turn * 0.72,
            flare,
            width * 0.29,
          ],
          [-length, end, flare * 0.88, 0.2],
        ].map(([x, y, z, radius]) => [
          x / 1000,
          y / 1000,
          (s * z) / 1000,
          radius / 1000,
          radius * 0.00071,
        ]),
      );
      const blend = {
        bone: curl,
        weights: path.map((_, j) => j / (path.length - 1)),
      };
      sweep(
        b,
        [
          0xfff2df, 0xd8ccdb, 0xfff4df, 0xcabcce, 0xeee2dc, 0xb19eb6, 0xddd0db,
          0xa18ca9,
        ][i],
        path,
        6,
        0.13,
        false,
        { material: "hair", blend },
      );
      sweep(
        b,
        ivory,
        path.map(([x, y, z, radius], j) => {
          const t = j / (path.length - 1);
          return [
            x + 0.018 * t * t,
            y + radius * 0.33 + turn * 0.0013 * t ** 4,
            z + s * (radius * 0.52 + 0.014 * t ** 3),
            radius * 0.24,
            radius * 0.18,
          ];
        }),
        5,
        0.11,
        false,
        { material: "hair", blend },
      );
    }
}

function eclipseFace(r: Rig, skin: number, eye: number) {
  const b = r.head;
  const cheek = skin;
  surface(b, {
    color: skin,
    gloss: 0.18,
    material: materials.lacquer,
    bevel: 0.36,
    sides: 20,
    sections: [
      [-0.019, 0.003, 0, 0.061, 0.053],
      [0.001, 0.048, 0, 0.087, 0.082],
      [0.016, 0.092, 0, 0.104, 0.098],
      [0.004, 0.127, 0, 0.098, 0.107],
      [-0.006, 0.164, 0, 0.093, 0.1],
      [-0.015, 0.201, 0, 0.073, 0.066],
      [-0.019, 0.218, 0, 0.038, 0.039],
    ],
  });
  const chin = b;
  surface(chin, {
    color: cheek,
    material: materials.lacquer,
    gloss: 0.19,
    bevel: 0.49,
    sides: 14,
    sections: [
      [0.022, 0.055, 0, 0.082, 0.024],
      [0.058, 0.006, 0, 0.085, 0.032],
      [0.103, -0.021, 0, 0.077, 0.025],
      [0.146, -0.035, 0, 0.061, 0.02],
      [0.177, -0.026, 0, 0.042, 0.014],
    ],
  });
  surface(b, {
    color: 0x180b18,
    gloss: 0.03,

    bevel: 0.32,
    sections: [
      [0.13, 0.066, 0, 0.077, 0.036],
      [0.141, 0.04, 0, 0.085, 0.038],
      [0.138, 0.011, 0, 0.076, 0.033],
      [0.128, -0.024, 0, 0.062, 0.03],
    ],
  });
  surface(b, {
    color: skin,
    bevel: 0.53,
    sides: 10,
    material: materials.lacquer,
    sections: [
      [0.073, 0.163, 0, 0.043, 0.021],
      [0.116, 0.12, 0, 0.029, 0.021],
      [0.158, 0.089, 0, 0.032, 0.02],
      [0.184, 0.073, 0, 0.023, 0.013],
    ],
  });
  for (const s of [-1, 1]) {
    sweep(
      b,
      cheek,
      [
        [0.014, 0.085, s * 0.08, 0.037],
        [-0.05, 0.121, s * 0.139, 0.023],
        [-0.108, 0.189, s * 0.177, 0.001],
      ],
      6,
      0.26,
    );
    sweep(
      b,
      midnight,
      [
        [0.048, 0.147, s * 0.096, 0.013],
        [0.103, 0.113, s * 0.099, 0.028],
        [0.157, 0.095, s * 0.037, 0.017],
      ],
      7,
      0.09,
      false,
    );
    sweep(
      b,
      eye,
      flow([
        [0.06, 0.136, s * 0.116, 0.001],
        [0.108, 0.111, s * 0.119, 0.013],
        [0.145, 0.102, s * 0.084, 0.011],
        [0.162, 0.099, s * 0.042, 0.002],
      ]),
      7,
      2,
      false,
    );
    sweep(
      b,
      0xffffad,
      [
        [0.089, 0.118, s * 0.127, 0],
        [0.12, 0.109, s * 0.122, 0.006],
        [0.153, 0.102, s * 0.075, 0.001],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      cheek,
      flow([
        [0.014, 0.142, s * 0.101, 0.014],
        [0.066, 0.155, s * 0.106, 0.027],
        [0.11, 0.137, s * 0.093, 0.022],
        [0.149, 0.117, s * 0.04, 0.014],
      ]),
      8,
      0.19,
      false,
    );
    sweep(
      b,
      skin,
      [
        [0.038, 0.084, s * 0.085, 0.039],
        [0.091, 0.075, s * 0.106, 0.022],
        [0.149, 0.079, s * 0.073, 0.011],
      ],
      7,
      0.19,
      false,
    );
    line(b, 0x35142a, 0.005, [
      [0.082, 0.068, s * 0.117],
      [0.119, 0.049, s * 0.096],
      [0.153, 0.038, s * 0.088],
    ]);
    for (let j = 0; j < 2; j++)
      sweep(
        b,
        cheek,
        [
          [0.053, 0.197, s * (0.072 - j * 0.03), 0.011],
          [0.104, 0.16, s * (0.048 - j * 0.022), 0.015],
          [0.136, 0.126, s * (0.024 - j * 0.019), 0.008],
        ],
        6,
        0.22,
        false,
      );
    sweep(
      b,
      skin,
      [
        [0.113, 0.083, s * 0.044, 0.023],
        [0.157, 0.067, s * 0.051, 0.019],
        [0.183, 0.065, s * 0.029, 0.012],
      ],
      7,
      0.19,
      false,
    );
    orb(
      b,
      midnight,
      [0.172, 0.067, s * 0.044],
      [0.013, 0.005, 0.009],
      0.15,
      false,
    );
    for (let i = 0; i < 5; i++) {
      const x = 0.107 + i * 0.018,
        z = s * (0.094 - i * i * 0.0038),
        y = 0.06 - i * 0.002;
      sweep(
        b,
        ivory,
        [
          [x, y, z, 0.011],
          [x + 0.008, y - 0.014, z, 0.009],
          [x + 0.014, y - (i === 2 ? 0.049 : 0.022), z, 0.001],
        ],
        6,
        0.32,
        false,
        { material: "bone" },
      );
    }
  }
}
function oniDetails(r: Rig) {
  const b = r.head,
    jaw = b.getObjectByName("mandible") as Bone;
  const chin = secondaryJoint(jaw, "chin", [-0.031, -0.049, 0]);
  for (const s of [-1, 1]) {
    // Two long temple flicks break the outline between ear and horn.
    for (let i = 0; i < 2; i++) {
      const lock = flow([
        [0.028, 0.173 - i * 0.03, s * 0.079, 0.015],
        [-0.018, 0.179 - i * 0.039, s * 0.121, 0.024],
        [-0.088, 0.202 - i * 0.046, s * 0.146, 0.016],
        [-0.138 - i * 0.05, 0.254 - i * 0.097, s * 0.164, 0],
      ]);
      sweep(b, i ? 0xdac8d1 : ivory, lock, 7, 0.18, true, { material: "hair" });
    }
    const glare: Section[] = flow([
      [0.053, 0.137, s * 0.122, 0.001],
      [0.088, 0.122, s * 0.113, 0.013],
      [0.121, 0.107, s * 0.086, 0.015],
      [0.148, 0.099, s * 0.035, 0.001],
    ]);
    sweep(b, 0xff750e, glare, 7, 2, false);
    sweep(
      b,
      0xfff8a3,
      glare.map(([x, y, z, w]) => [
        x + w * 0.47,
        y,
        z + s * w * 0.57,
        w * 0.56,
      ]),
      6,
      2,
      false,
    );
    orb(b, ink, [0.177, 0.064, s * 0.041], [0.013, 0.007, 0.009], 0.17, false);
    for (let i = 0; i < 4; i++) {
      const z = s * (0.012 + 0.022 * i),
        x = 0.174 - i * i * 0.005;
      sweep(
        b,
        ivory,
        [
          [x - 0.007, 0.058, z, 0.011],
          [x, 0.043, z, 0.01],
          [x + 0.007, 0.023 - (i === 2 ? 0.032 : 0), z, 0.001],
        ],
        6,
        0.32,
        false,
        { material: "bone" },
      );
      sweep(
        chin,
        ivory,
        [
          [x, -0.032, z, 0.012],
          [x + 0.004, -0.014, z, 0.009],
          [x + 0.006, 0.002, z, 0.001],
        ],
        6,
        0.31,
        false,
        { material: "bone" },
      );
    }
    sweep(
      chin,
      0xffe1ad,
      flow([
        [0.115, -0.047, s * 0.071, 0.021],
        [0.158, -0.019, s * 0.091, 0.02],
        [0.196, 0.019, s * 0.105, 0.014],
        [0.211, 0.074, s * 0.087, 0],
      ]),
      9,
      0.36,
      true,
      { material: "bone" },
    );
    sweep(
      b,
      oxblood,
      [
        [0.012, 0.095, s * 0.104, 0.018],
        [-0.042, 0.12, s * 0.143, 0.011],
        [-0.086, 0.173, s * 0.176, 0],
      ],
      6,
      0.19,
      false,
    );
    const horn = flow([
      [0.042, 0.156, s * 0.071, 0.046],
      [0.069, 0.213, s * 0.095, 0.037],
      [0.081, 0.272, s * 0.132, 0.028],
      [0.069, 0.324, s * 0.157, 0.017],
      [0.03, 0.384, s * 0.163, 0],
    ]);
    sweep(b, 0xbb7838, horn, 9, 0.63, true, { material: "horn" });
    sweep(
      b,
      0xf6cf84,
      horn.map(([x, y, z, w]) => [x + w * 0.55, y, z + s * w * 0.57, w * 0.24]),
      5,
      0.58,
      false,
      { material: "horn" },
    );
    for (const j of [1, 2, 3])
      sweep(
        b,
        0x74402a,
        horn
          .slice(j, j + 2)
          .map(([x, y, z, w], i) => [x, y, z, w * (i ? 1 : 1.1)]),
        9,
        0.51,
        false,
        { material: "horn" },
      );
  }
}
const falloff = (t: number) => Math.exp(-t * t);
const wedge = (x: number) => Math.max(0, 1 - Math.abs(x));
const vermilion = 0xc0392d,
  oxblood = 0x832031,
  ink = 0x361329;

// Work in thousandths of a model unit. The origin of each stamp is a
// bind-pose landmark. Reflect its local Z axis for the far side.
function stamps(engine: RigEngine, origin: Point = [0, 0, 0], side = 1) {
  const field = engine.sdf;
  const point = ([x, y, z]: Point): Point => [
    origin[0] + x,
    origin[1] + y,
    origin[2] + side * z,
  ];
  const turn = ([x, y, z]: Point): Point => [side * x, side * y, z];
  return {
    oval(
      at: Point,
      radii: Point,
      brush: SdfBrush,
      rotation: Point = [0, 0, 0],
    ) {
      field.ellipsoid(point(at), radii, { ...brush, rotation: turn(rotation) });
    },
    block(
      at: Point,
      half: Point,
      bevel: number,
      brush: SdfBrush,
      rotation: Point = [0, 0, 0],
    ) {
      field.box(point(at), half, bevel, { ...brush, rotation: turn(rotation) });
    },
    stroke(a: Point, b: Point, ra: number, rb: number, brush: SdfBrush) {
      field.capsule(point(a), point(b), ra, rb, brush);
    },
  };
}
const tissue = (
  boneA: number,
  k: number,
  color = vermilion,
  boneB = boneA,
  material: number = materials.skin,
): SdfBrush => ({ boneA, boneB, k, color, material });
const cut = (k: number): SdfBrush => ({ op: sdfOp.subtract, k });
const paint = (
  color: number,
  k: number,
  material: number = materials.skin,
): SdfBrush => ({ op: sdfOp.paint, color, k, material });

function oniTrunk(engine: RigEngine) {
  const { hips, lumbar, chest, neck } = bone;
  const { oval, stroke } = stamps(engine);
  const rise = oniRise;
  // The waist shares a long overlap with the tapered costal arch.
  // Positive brush k is the kernel's polynomial smooth minimum.
  oval([-9, 5, 0], [76, 76, 112], tissue(hips, 19, 0xaf302a));
  oval([1, 108, 0], [65, 133, 88], tissue(hips, 26, 0xba362b, lumbar));
  oval(
    [-9, 223 + rise, 0],
    [87, 114, 142],
    tissue(lumbar, 26, vermilion, chest),
  );
  stroke(
    [-8, 278 + rise, 0],
    [18, 395 + rise, 0],
    69,
    49,
    tissue(chest, 23, 0x9c2929, neck),
  );
  for (const s of [-1, 1]) {
    const { oval, stroke, block } = stamps(engine, [0, rise, 0], s);
    stroke(
      [-24, 356, 21],
      [-17, 285, 162],
      42,
      36,
      tissue(neck, 20, 0xb43129, chest),
    );
    stroke(
      [33, 392, 41],
      [54, 297, 17],
      17,
      12,
      tissue(neck, 12, 0xde5036, chest),
    );
    const arm = s > 0 ? bone.arm : bone.offArm;
    const insertion = s > 0 ? 0 : 15;
    // The lower fibres of the fan climb to the bicipital groove.
    // Bring the clavicle over the same insertion from above.
    oval(
      [-51, 202, 92],
      [42, 123, 46],
      tissue(chest, 25, 0xb4322a),
      [0.44, 0, 0],
    );
    oval(
      [53, 247, 67],
      [40, 48, 78],
      tissue(chest, 19, 0xcf402d),
      [-0.12, 0.17, -0.09],
    );
    stroke(
      [66, 226, 28],
      [52, 239 + insertion, 134],
      29,
      25,
      tissue(chest, 16, 0xd2422e),
    );
    stroke(
      [58, 243, 101],
      [46 - s * 12, 235 + insertion, 199],
      31,
      16,
      tissue(chest, 15, 0xcf402d, arm),
    );
    // The medial head emerges above the sternum. The shaft bows
    // forward before flattening into the shelf over the deltoid.
    const clavicle = tissue(chest, 7, 0xe85937);
    block([62, 291, 18], [11, 10, 10], 5, clavicle, [0.16, 0, -0.22]);
    stroke([64, 292, 19], [71, 298, 73], 10, 9, clavicle);
    stroke([71, 298, 73], [47, 305 + insertion, 139], 9, 11, clavicle);
    stroke(
      [47, 305 + insertion, 139],
      [15 - s * 12, 312 + insertion, 198],
      11,
      10,
      tissue(chest, 9, 0xd64932, arm),
    );
    // The upper pectoral fills the hollow below the outer clavicle.
    oval(
      [44, 273 + insertion, 124],
      [22, 29, 53],
      tissue(chest, 13, 0xc73a2c, arm),
      [-0.17, -0.26, 0.04],
    );

    // Sweep the costal margin down from the xiphoid. The three slips
    // of serratus wrap back, interleaving with the diagonal flank.
    const rib = tissue(chest, 10, 0xcc402a);
    stroke([70, 183, 18], [59, 154, 67], 13, 12, rib);
    stroke([59, 154, 67], [26, 135, 101], 12, 10, rib);
    const pinch = 5 * s;
    oval(
      [24, 109 + pinch, 69],
      [34, 83 - pinch, 29],
      tissue(lumbar, 15, 0xba362b, chest),
      [0.36, 0, -0.16],
    );
    for (let j = 0; j < 3; j++) {
      const h = 166 - j * 22;
      stroke(
        [57 - j * 2, h, 72 - j * 4],
        [26, h + 35, 128 - j * 12],
        13,
        11,
        rib,
      );
      stroke([30, h + 30, 125 - j * 12], [3, h + 48, 136 - j * 10], 11, 7, rib);
    }
    // Oblique aponeurosis descends toward the linea alba. The iliac
    // crest turns out from beneath its lower edge just above the rope.
    stroke(
      [32, 133, 92],
      [52, 69 + pinch, 49],
      17,
      14,
      tissue(lumbar, 11, 0xd1422c),
    );
    oval(
      [18, 70 + pinch, 75],
      [31, 38, 23],
      tissue(lumbar, 14, 0xc93c28),
      [0.1, 0.24, -0.28],
    );
    stroke(
      [50, 46, 54],
      [5, 66 + pinch, 93],
      8,
      7,
      tissue(hips, 14, 0xd7492e, lumbar),
    );
    // One continuous rectus per side. Sculpt the tendinous intersections
    // as shallow transverse depressions after extraction.
    oval(
      [56, 116, 25],
      [26, 105, 30],
      tissue(lumbar, 13, 0xce3e2d, chest),
      [0.034, 0.12, -0.085],
    );
  }
  // The manubrium lies below the two clavicular heads. Cut the
  // jugular notch through the base of the neck after both halves meet.
  stroke(
    [66, 283 + rise, 0],
    [76, 209 + rise, 0],
    9,
    6,
    tissue(chest, 7, 0xb12c26),
  );
  oval([78, 304 + rise, 0], [15, 15, 17], cut(9), [0, 0, -0.4]);
  stroke([-95, 285 + rise, 0], [-75, 108, 0], 7, 3, cut(8));
}

const mandible = bone.tip + 1;
function oniSkull(engine: RigEngine, at: Point) {
  const { oval, stroke, block } = stamps(engine, at);
  const skull = tissue(bone.head, 14, 0xb22d28);
  const jaw = tissue(mandible, 10, 0x972328);
  oval([-3, 53, 0], [63, 72, 62], skull);
  oval([40, 35, 0], [38, 48, 53], skull);
  block([57, -13, 0], [37, 24, 47], 13, jaw, [0, 0, -0.19]);
  stroke([36, 82, 0], [90, 38, 0], 16, 15, tissue(bone.head, 8, 0xe45133));
  for (const s of [-1, 1]) {
    const { stroke, oval, block } = stamps(engine, at, s);
    stroke([4, 54, 41], [-46, 96, 95], 20, 3, skull);
    stroke([14, 32, 42], [65, -17, 36], 22, 17, jaw);
    block(
      [41, 40, 45],
      [28, 13, 16],
      9,
      tissue(bone.head, 7, 0xd7472c),
      [0.08, 0.35, -0.24],
    );
    block([28, 86, 38], [23, 22, 20], 12, skull, [0.39, 0, -0.25]);
    stroke([20, 90, 53], [74, 66, 11], 17, 11, tissue(bone.head, 7, 0x9b2124));
    oval([67, 56, 44], [38, 13, 24], cut(4), [-0.21, -0.58, -0.12]);
    oval([67, 56, 44], [41, 15, 27], paint(0x260e20, 5), [-0.21, -0.58, -0.12]);
    oval([79, 36, 16], [19, 11, 13], tissue(bone.head, 4, 0xb33428));
    stroke([24, 46, 68], [53, 16, 52], 7, 2, paint(ink, 4));
  }
  // The cavity opens through the lips. Leave the hinge intact behind the teeth.
  oval([89, 8, 0], [51, 19, 63], cut(4), [0, 0, -0.09]);
  oval([89, 8, 0], [54, 21, 66], paint(0x240d1e, 4), [0, 0, -0.09]);
  stroke([93, -33, 0], [101, -7, 0], 10, 5, paint(ink, 6));
}

function lordTrunk(engine: RigEngine) {
  const { oval, stroke } = stamps(engine);
  const cloth = materials.cloth;
  oval(
    [0, -2, 0],
    [63, 63, 87],
    tissue(bone.hips, 15, midnight, bone.hips, cloth),
  );
  oval(
    [0, 94, 0],
    [53, 115, 71],
    tissue(bone.hips, 15, midnight, bone.lumbar, cloth),
  );
  oval(
    [-4, 211, 0],
    [66, 91, 116],
    tissue(bone.lumbar, 19, 0x272137, bone.chest, cloth),
  );
  stroke(
    [0, 245, 0],
    [17, 368, 0],
    52,
    38,
    tissue(bone.chest, 18, midnight, bone.neck, cloth),
  );
  for (const s of [-1, 1])
    stroke(
      [-6, 276, 34 * s],
      [0, 251, 134 * s],
      36,
      39,
      tissue(bone.chest, 18, 0x272137, bone.chest, cloth),
    );
}

function sculptLeg(
  engine: RigEngine,
  origin: Point,
  s: number,
  oni: boolean,
  knee: number,
  ankle: number,
) {
  const { stroke, oval, block } = stamps(engine, origin, s);
  const thigh = s > 0 ? bone.thigh : bone.offThigh,
    shin = thigh + 1,
    foot = shin + 1;
  const fabric = oni ? materials.skin : materials.cloth;
  const upper = tissue(
    thigh,
    oni ? 13 : 18,
    oni ? 0xbb3029 : 0x271f37,
    thigh,
    fabric,
  );
  const lower = tissue(
    shin,
    oni ? 10 : 15,
    oni ? 0xbe362a : 0x262238,
    shin,
    fabric,
  );
  stroke([0, -16, -8], [0, knee + 12, 0], oni ? 61 : 54, oni ? 32 : 36, upper);
  stroke(
    [0, knee + 24, 0],
    [-5, knee - 27, 0],
    oni ? 34 : 35,
    oni ? 30 : 32,
    tissue(thigh, 14, oni ? 0xc53b2b : midnight, shin, fabric),
  );
  stroke([-7, knee - 38, 0], [0, ankle + 14, 0], 34, oni ? 18 : 23, lower);
  stroke(
    [-1, ankle + 52, 0],
    [1, ankle + 3, 0],
    oni ? 17 : 26,
    oni ? 23 : 27,
    tissue(shin, 10, oni ? 0xb3332b : midnight, foot, fabric),
  );
  if (oni) {
    // A long rectus between the lateral sweep and the lower, medial
    // teardrop. The adductors turn back under the fold of the groin.
    oval([-29, -100, 6], [39, 112, 48], upper, [0.06, 0, -0.12]);
    oval([-7, -91, -30], [46, 114, 35], upper, [-0.14, 0, 0.12]);
    oval(
      [36, -119, 2],
      [39, 109, 34],
      tissue(thigh, 12, 0xd8492e),
      [0.1, -0.14, -0.08],
    );
    oval(
      [11, -123, 35],
      [47, 102, 35],
      tissue(thigh, 12, 0xc83928),
      [0.16, 0, 0.13],
    );
    // The medial belly hangs below the outer one, tapering back up
    // the femur. Leave space for the narrow quadriceps tendon.
    const vastus = tissue(thigh, 9, 0xda462f);
    stroke([39, knee + 57, -27], [38, knee + 159, -11], 23, 11, vastus);
    stroke([39, knee + 56, -27], [34, knee + 26, -18], 22, 9, vastus);
    oval(
      [18, knee + 118, 37],
      [39, 73, 30],
      tissue(thigh, 11, 0xd4402d),
      [0.15, 0, 0.11],
    );
    stroke([51, knee + 119, 6], [38, knee + 19, 0], 17, 11, upper);
    // Paired condyles flank a flat superior facet. The narrow lower
    // pole of the patella feeds into the tibial tuberosity.
    for (const d of [-1, 1])
      oval(
        [2, knee + 7, 25 * d],
        [29, 29, 19],
        tissue(thigh, 9, 0xc0372a, shin),
      );
    const cap = tissue(thigh, 5, 0xe65334, shin);
    block([40, knee + 10, 0], [15, 15, 21], 9, cap, [0, 0, -0.16]);
    stroke([44, knee + 6, 0], [39, knee - 15, 0], 14, 8, cap);
    stroke([33, knee - 13, 0], [26, knee - 53, 0], 12, 10, lower);
    // Two planes meet at the tibial crest. Keep the extensor belly
    // lateral to it, tapering away before the malleoli.
    const tibia = tissue(shin, 6, 0xd84b31);
    oval([26, knee - 49, 0], [13, 21, 15], tibia, [0, 0, -0.1]);
    stroke([30, knee - 46, 0], [16, ankle + 26, -3], 9, 5, tibia);
    oval([10, knee - 107, 22], [21, 83, 18], lower, [0.12, 0, -0.12]);
    oval([-32, knee - 78, 17], [35, 60, 32], lower, [0.14, 0, 0.16]);
    oval([-31, knee - 102, -14], [40, 75, 32], lower, [-0.12, 0, 0.19]);
    // The soleus narrows into the Achilles behind the ankle.
    stroke([-28, knee - 120, 1], [-11, ankle + 66, 0], 25, 9, lower);
    stroke(
      [-43, knee - 135, 0],
      [-30, ankle + 20, 0],
      14,
      6,
      tissue(shin, 8, 0xce432e),
    );
    stroke([-25, ankle + 85, 0], [-21, ankle + 17, 0], 12, 10, lower);
    for (const d of [-1, 1])
      oval([-3, ankle + 25 - 5 * d, 19 * d], [11, 16, 9], lower);
    // Plant the heel and metatarsal pads independently. A sloping
    // instep spans them above the arch, under the crossed straps.
    const pad = tissue(foot, 11, 0xb23428);
    oval([-19, ankle + 5, 0], [29, 27, 34], pad);
    oval([27, ankle + 12, 0], [53, 19, 32], pad, [0, 0, -0.27]);
    oval([73, ankle - 3, 1], [33, 16, 43], pad);
  } else {
    oval(
      [24, ankle + 5, 0],
      [64, 22, 33],
      tissue(foot, 9, midnight, foot, fabric),
      [0, 0, -0.1],
    );
    // Cloth and calf sit inside the rigid greave, with the Achilles
    // exposed between the rear edges of the two side plates.
    oval([-6, -119, 0], [65, 93, 61], upper);
    oval([-24, knee - 87, 3], [39, 64, 42], lower, [0, 0, 0.14]);
    stroke([-32, knee - 101, 0], [-19, ankle + 15, 0], 24, 9, lower);
    stroke([0, knee - 26, 0], [0, ankle + 27, 0], 36, 23, lower);
    oval(
      [-18, ankle + 3, 0],
      [26, 24, 32],
      tissue(foot, 10, midnight, foot, fabric),
    );
  }
  // Recess the popliteal fold without cutting through the lateral tendons.
  oval([-58, knee + 1, 0], [29, 19, 32], cut(10), [0, 0, 0.09]);
}

function sculptArm(
  engine: RigEngine,
  origin: Point,
  s: number,
  oni: boolean,
  elbow: number,
  wrist: number,
) {
  const { stroke, oval, block } = stamps(engine, origin, s);
  const arm = s > 0 ? bone.arm : bone.offArm,
    forearm = arm + 1,
    hand = arm + 2;
  const mat = oni ? materials.skin : materials.lacquer;
  const upper = tissue(arm, oni ? 12 : 18, oni ? 0xc43b2d : 0x332b40, arm, mat);
  const lower = tissue(
    forearm,
    oni ? 8 : 12,
    oni ? 0xba352b : 0x343851,
    forearm,
    mat,
  );
  stroke(
    [0, 4, -53],
    [0, -20, 0],
    oni ? 48 : 38,
    oni ? 46 : 42,
    tissue(bone.chest, 23, oni ? 0xbc372b : midnight, arm, mat),
  );
  if (!oni) oval([0, -5, 0], [57, 58, 51], upper, [0, 0, -0.15]);
  stroke([0, -53, 0], [-3, elbow + 7, 0], oni ? 38 : 37, oni ? 26 : 28, upper);
  stroke(
    [-6, elbow + 22, 0],
    [0, elbow - 20, 0],
    oni ? 25 : 29,
    oni ? 26 : 28,
    tissue(arm, oni ? 9 : 14, oni ? 0xbc3429 : midnight, forearm, mat),
  );
  stroke(
    [3, elbow - 29, 0],
    [0, wrist + 35, 0],
    oni ? 30 : 32,
    oni ? 19 : 20,
    lower,
  );
  if (oni) {
    // Acromion to deltoid tuberosity. The heads curve around the
    // humerus at different heights before meeting the brachialis.
    oval([0, -4, -9], [54, 47, 56], upper, [-0.21, 0, 0.07]);
    block(
      [-3, 40, -8],
      [32, 12, 32],
      10,
      tissue(arm, 9, 0xea603d),
      [-0.16, 0.17, -0.09],
    );
    oval(
      [33, -13, 4],
      [30, 58, 38],
      tissue(arm, 12, 0xde482d),
      [0.12, 0.21, -0.32],
    );
    oval([-33, -25, 9], [31, 65, 39], upper, [0.08, -0.27, 0.27]);
    oval(
      [-2, -17, 37],
      [40, 56, 31],
      tissue(arm, 10, 0xcf3a2a),
      [0.26, 0.12, -0.12],
    );
    // Anterior and posterior heads converge to a point on the
    // humerus between the biceps and the lateral head of triceps.
    const deltoid = tissue(arm, 8, 0xd9462d);
    stroke([19, -28, 43], [5, -104, 37], 21, 8, deltoid);
    stroke([-17, -19, 46], [5, -104, 37], 20, 8, deltoid);
    oval(
      [25, -96, -5],
      [35, 58, 34],
      tissue(arm, 11, 0xd4442f),
      [0.08, 0, -0.2],
    );
    stroke([29, -117, -7], [12, elbow - 7, -7], 22, 9, upper);
    oval(
      [-25, -88, 4],
      [32, 66, 37],
      tissue(arm, 12, 0xb9352c),
      [0.16, 0, -0.1],
    );
    stroke([-33, -108, 5], [-28, elbow + 4, 0], 19, 8, upper);
    oval([6, -123, 24], [24, 46, 17], upper, [0.16, 0, -0.08]);

    // The olecranon continues the ulna. The epicondyles stay on
    // the humerus and project to either side of the narrower hinge.
    const ulna = tissue(forearm, 5, 0xd94a30);
    block([-30, elbow - 4, 1], [15, 15, 17], 6, ulna, [0.12, 0.19, -0.42]);
    for (const d of [-1, 1]) {
      block(
        [-9, elbow + 8, 26 * d],
        [14, 16, 10],
        7,
        tissue(arm, 9, 0xd94a30),
        [d * 0.34, 0, 0.15],
      );
    }
    stroke([-30, elbow - 8, 5], [-15, wrist + 34, 7], 12, 6, ulna);
    // Brachioradialis crosses from above the lateral condyle to the
    // thumb side. Leave two flatter planes either side of its peak.
    const radial = tissue(forearm, 8, 0xd4432b);
    stroke([12, elbow + 37, 25], [23, elbow - 41, 28], 10, 17, radial);
    stroke([23, elbow - 41, 28], [10, wrist + 30, 8], 17, 4, radial);
    oval([-10, elbow - 56, 17], [23, 51, 22], lower, [0.12, 0.25, 0.13]);
    stroke([-16, elbow - 48, 20], [-9, wrist + 29, 12], 17, 7, lower);
    oval([8, elbow - 46, -15], [31, 48, 27], lower, [-0.19, 0.13, -0.16]);
    stroke(
      [22, elbow - 45, -12],
      [10, wrist + 25, -8],
      22,
      7,
      tissue(forearm, 9, 0xca3d2c),
    );
    // A broad, shallow cubital crease opposite the point of the elbow.
    stroke([31, elbow + 6, -16], [31, elbow - 5, 14], 7, 8, cut(6));
    block([0, wrist + 32, 0], [17, 15, 20], 7, lower, [0.06, 0.19, -0.08]);
    oval([-8, wrist + 33, 18], [10, 11, 8], ulna);
    oval([9, wrist + 28, -16], [10, 12, 8], radial);
  } else {
    const iron = tissue(forearm, 7, steel, forearm, materials.steel);
    block([-18, elbow, 4], [24, 26, 32], 12, iron, [0, 0, -0.26]);
    block([3, elbow - 58, 3], [37, 45, 36], 17, iron, [0.12, 0.22, -0.08]);
    stroke([4, elbow - 34, 28], [1, wrist + 39, 17], 16, 9, iron);
  }
  // End inside the palm heel. The clenched hand has a finer local grid.
  stroke(
    [0, wrist + 57, 0],
    [0, wrist + (oni && s > 0 ? 12 : 18), 0],
    oni ? 20 : 21,
    oni ? 19 : 18,
    tissue(forearm, 8, oni ? 0xa92929 : midnight, hand, mat),
  );
}

// Seat the cuff on the forearm, independent of the roll of the palm.
function wristGuard(elbow: Bone, hand: Bone, oni: boolean) {
  const y = hand.position.y + (oni ? 0.063 : 0.057),
    width = oni ? 0.031 : 0.029;
  surface(elbow, {
    color: midnight,
    material: materials.lacquer,
    gloss: 0.43,
    sides: 12,
    steps: 1,
    bevel: 0.18,
    sections: [
      [0, y + 0.018, 0, width, width],
      [0, y + 0.014, 0, width + 0.004, width + 0.004],
      [0, y - 0.013, 0, width, width],
      [0, y - 0.017, 0, width - 0.003, width - 0.003],
    ],
  });
  for (const [dy, radius, color] of [
    [0.013, width + 0.006, bronze],
    [-0.012, width + 0.002, oni ? gold : bronze],
  ]) {
    surface(elbow, {
      color,
      material: materials.brass,
      gloss: 0.78,
      sides: 12,
      steps: 1,
      bevel: 0.18,
      sections: [
        [0, y + dy + 0.003, 0, radius, radius],
        [0, y + dy - 0.003, 0, radius, radius],
      ],
    });
  }
}

// The hand and its socket share the weapon frame. Work in units of
// one kanabo grip and scale the whole fist to the narrower sword hilt.
function sculptFist(
  r: Rig,
  engine: RigEngine,
  hand: Bone,
  s: number,
  oni: boolean,
) {
  const gripping = !oni || s > 0;
  const scale = oni ? 0.00104 : 0.00082;
  const radius = oni ? 23.5 : 20;
  const id = s < 0 ? bone.offHand : oni ? bone.weapon : bone.hand;
  const palm = tissue(id, 5, oni ? 0x341923 : 0x19162b, id, materials.lacquer);
  const finger = tissue(
    id,
    3,
    oni ? 0xe35938 : 0x667390,
    id,
    oni ? materials.skin : materials.steel,
  );
  const brass = tissue(id, 1.5, 0xea9b45, id, materials.brass);
  const linen = tissue(id, 1.5, 0xf7dbab, id, materials.cloth);
  const ridge = tissue(
    id,
    1.8,
    oni ? 0xff8956 : 0xb2c3d3,
    id,
    oni ? materials.skin : materials.steel,
  );
  engine.sdf.begin([-62, -70, -66], [70, 86, 72], [56, 64, 56]);
  const { oval, block, stroke } = stamps(engine, [0, 0, 0], s);
  // Cup the shaft between the heel of the hand and the thenar pad.
  // The closed free fist has a filled palm and fingers curled further in.
  if (oni && gripping) stroke([0, 27, -6], [0, 55, -26], 29, 24, palm);
  oval([-3, 23, -4], [43, 26, 37], palm, [0.18, 0, 0.09]);
  oval([-19, 1, -21], [23, 33, 19], palm, [-0.38, 0, -0.24]);
  oval([19, 7, -22], [23, 34, 22], palm, [-0.34, 0, 0.22]);
  if (!gripping) {
    stroke([0, 19, 0], [0, 48, 0], 29, 22, palm);
    oval([-2, -10, 0], [35, 25, 28], palm);
  }
  if (oni) {
    // Wind linen over the heel of the leather palm and around the wrist.
    // The club hand reaches back further to the offset wrist socket.
    const cuff = gripping ? -20 : -1;
    block([0, 42, cuff], [28, 8, 27], 7, linen, [0.21, 0, -0.19]);
    block([1, 53, cuff - 3], [25, 5, 25], 4, linen, [-0.12, 0, 0.17]);
    stroke([-33, 8, -36], [26, 31, -35], 7, 7, linen);
    stroke([-32, 24, -33], [33, 4, -40], 6, 7, linen);
    stroke([-36, 30, -18], [-40, 4, 21], 7, 7, linen);
    stroke([-42, 8, -13], [-33, -15, -26], 6, 6, linen);
    stroke([-33, -15, -26], [-9, -23, -26], 6, 6, linen);
    stroke([-9, -23, -26], [23, -16, -36], 6, 6, linen);
    stroke([23, -16, -36], [33, 4, -40], 6, 6, linen);
    stroke(
      [-32, 21, -33],
      [27, 4, -39],
      9,
      9,
      paint(0xffe2b3, 2, materials.cloth),
    );
  }
  // Fan the metacarpals from the wrist. Vary the knuckle arc, reach,
  // and closing angle independently for the four digits.
  for (const [x, y, z, w, lean] of [
    [35, 21, 31, 11.8, 4],
    [10, 24, 34, 12.1, 1],
    [-13, 20, 32, 11.3, -2],
    [-35, 13, 29, 9.8, -4],
  ]) {
    const knuckle: Point = [x, y, z],
      bend: Point = [x - lean, y - 32, z + (gripping ? 4 : 0)],
      pad: Point = [x - lean * 1.6, -34 + Math.abs(lean), gripping ? 16 : 8];
    stroke([x * 0.5, 34, 1], knuckle, w + 2, w + 1, palm);
    block(knuckle, [w, w + 2, w + 1], w * 0.73, finger, [
      -0.47,
      0,
      -lean * 0.035,
    ]);
    stroke(knuckle, bend, w * 0.96, w * 0.91, finger);
    oval(bend, [w, w + 1, w], finger);
    stroke(bend, pad, w * 0.92, w * 0.81, finger);
    stroke(pad, [x * 0.83, -31, -13], w * 0.84, w * 0.72, finger);
    const tilt: Point = [-0.24, lean * 0.038, -lean * 0.054];
    if (oni) {
      block(knuckle, [w, 12, 13], 5, palm, tilt);
      block([x, y + 2, z + 12], [6.5, 6.5, 5], 3, brass, tilt);
      block([x, y - 10, z + 2], [w, 4, 12], 3, linen, tilt);
      // Carry the bindings around each proximal joint, with the leather
      // stud seat on the outward bend, clear of the shaft.
      block([bend[0], bend[1], bend[2] + 1], [w - 1, 12, 12], 5, palm, tilt);
      block([bend[0], bend[1] + 7, bend[2] + 2], [w, 4, 13], 3, linen, tilt);
      block(
        [bend[0], bend[1] - 5, bend[2] + 11],
        [6, 6, 6],
        2,
        brass,
        [-0.4, 0, 0],
      );
      stroke(
        [pad[0], pad[1] - 5, pad[2] + 5],
        [bend[0], bend[1] - 10, bend[2] + 2],
        6,
        6,
        ridge,
      );
    } else {
      // Each overlapping knuckle guard pitches towards its own digit.
      block([x, y, z + 4], [w - 1, 14, 12], 4, finger, tilt);
      block([x, y + 4, z + 14], [w - 2, 6, 3], 2, ridge, tilt);
      block([x, y - 9, z + 16], [w - 2, 2, 3], 1, brass, tilt);
      block([bend[0], bend[1] + 4, bend[2] + 6], [w - 2, 10, 6], 3, finger, [
        0.28,
        0,
        -lean * 0.045,
      ]);
    }
  }
  // Incise and darken the three interdigital clefts down to the pads.
  for (const [x, z] of [
    [23, 35],
    [-1, 36],
    [-24, 33],
  ]) {
    for (const brush of [cut(1.4), paint(0x2b1021, 1.7, materials.cloth)]) {
      const width = brush.op === sdfOp.subtract ? 2 : 3.8;
      stroke([x, 30, z + 8], [x * 0.92, -14, z + 4], width, width, brush);
      stroke([x * 0.92, -14, z + 4], [x * 0.82, -39, 4], width, width, brush);
    }
  }
  // Opposing thumb turns around the index web and bears down
  // diagonally across both curled fingers, clear of the shaft bore.
  stroke([26, 14, -23], [43, -12, -26], 17, 14, palm);
  const hinge: Point = [28, -38, 30],
    tip: Point = [4, -21, 44];
  stroke([43, -12, -26], [41, -35, 4], 15, 14, palm);
  stroke([41, -35, 4], hinge, 15, 14, palm);
  stroke(hinge, tip, 14, 12, palm);
  if (oni) {
    block([43, -34, 4], [15, 16, 9], 5, linen, [0.22, -0.15, 0.14]);
    block([42, -35, 13], [14, 16, 4], 3, linen, [0.22, -0.15, 0.14]);
    block(
      [43, -34, 5],
      [17, 18, 11],
      6,
      paint(0xffe2b3, 2, materials.cloth),
      [0.22, -0.15, 0.14],
    );
    stroke([34, -40, 21], hinge, 13, 14, finger);
    stroke([27, -40, 32], tip, 13, 12, finger);
    stroke([23, -46, 38], [6, -29, 50], 6, 7, ridge);
    stroke([25, -42, 36], tip, 15, 13, paint(0xf7794a, 3));
  } else {
    block([42, -31, -4], [13, 13, 19], 6, finger, [0.58, 0, 0.08]);
    block([34, -40, 22], [13, 13, 15], 5, ridge, [0.11, -0.44, 0]);
    stroke([35, -50, 23], [25, -46, 34], 4, 4, brass);
    block([13, -30, 45], [17, 11, 11], 6, ridge, [0, 0.36, -0.61]);
    stroke([12, -43, 45], [22, -30, 54], 3, 3, brass);
  }
  if (!oni) {
    const plate = tissue(id, 3, 0x515c78, id, materials.steel);
    block([-4, 10, -36], [30, 21, 7], 5, plate, [0.13, 0, 0.08]);
    block(
      [-4, 24, -39],
      [29, 3, 6],
      2,
      tissue(id, 2, bronze, id, materials.brass),
      [0.13, 0, 0.08],
    );
  }
  if (gripping) stroke([-68, 0, 0], [68, 0, 0], radius, radius, cut(2));
  const fist = engine.sdf.extract().scale(scale, scale, scale);
  if (!gripping) fist.translate(0, -0.018, 0);
  else if (oni) fist.rotateX(-1.04);
  appendWasmMesh(r, fist.applyMatrix4(hand.matrixWorld));
}

// Diffuse shoulder weights along the surface, so the inside of the
// biceps can slide past the ribs even when the two are only a cell apart.
function shoulderWeights(mesh: BufferGeometry) {
  const ids = mesh.getAttribute("skinIndex"),
    triangles = mesh.index!.array;
  const w = new Float32Array(ids.count),
    sum = new Float32Array(ids.count),
    count = new Uint8Array(ids.count);
  for (let i = 0; i < w.length; i++)
    w[i] = Number(ids.getX(i) >= bone.arm && ids.getX(i) <= bone.offHand);
  for (let j = 0; j < triangles.length; j++) count[triangles[j]]++;
  for (let pass = 0; pass < 9; pass++) {
    sum.fill(0);
    for (let j = 0; j < triangles.length; j += 3) {
      const a = triangles[j],
        b = triangles[j + 1],
        c = triangles[j + 2];
      sum[a] += w[b];
      sum[b] += w[c];
      sum[c] += w[a];
    }
    for (let i = 0; i < w.length; i++)
      w[i] = 0.25 * w[i] + (0.75 * sum[i]) / count[i];
  }
  return w;
}

// Refine the single continuous skin in bind space. These shallow changes
// in section are smaller than a voxel and should not carry their own ink.
function oniPlanes(mesh: BufferGeometry, knees: Point[], elbows: Point[]) {
  const p = mesh.getAttribute("position"),
    n = mesh.getAttribute("normal"),
    color = mesh.getAttribute("color"),
    surface = mesh.getAttribute("ao_gloss_mat");

  const field = n.clone();
  mesh.computeVertexNormals();
  const before = n.clone();
  for (let i = 0; i < p.count; i++) {
    if (surface.getZ(i) !== materials.skin) continue;
    const x = p.getX(i),
      y = p.getY(i),
      z = Math.abs(p.getZ(i)),
      side = p.getZ(i) > 0 ? 0 : 1;
    if (y > oniRise + 333) continue;
    const [hip, knee, legZ] = knees[side],
      [shoulder, elbow, armZ] = elbows[side];
    // The field's cavity bake is useful around the face. Across the
    // body let the broader changes in plane carry the muscle shadows.
    surface.setX(i, 0.55 + 0.45 * surface.getX(i));
    let offset = 0,
      light = 0;
    if (y > 40 && x > 24 && z < 150) {
      const height = y - oniRise;
      // Sternum, linea alba and the sweep below the costal margin.
      const center = falloff(z / 10);
      offset -=
        center *
        (6 * falloff((height - 247) / 53) + 3 * falloff((height - 118) / 79));
      const rectus = falloff((z - 24) / 25) * falloff((height - 122) / 78);
      const bias = (side ? 1 : -1) * 3;
      offset += 5 * rectus;
      offset -=
        rectus *
        (6 * falloff((height - 146 - bias + 0.18 * z) / 11) +
          5 * falloff((height - 101 + bias - 0.12 * z) / 10));
      offset -=
        3 *
        falloff((z - 54 - 0.12 * (height - 144)) / 10) *
        falloff((height - 129) / 61);
      offset -=
        3 *
        falloff((height - 191 - 0.0017 * z * z) / 11) *
        falloff((z - 58) / 57);
      // Carry a narrow occlusion plane under the clavicle onto the
      // deltopectoral groove, then down along the costal margin.
      const collar = height - 288 - z * (side ? 0.17 : 0.089);
      const chest = falloff((z - 73) / 73);
      const under = falloff((height - 191 - 0.0017 * z * z) / 10) * chest;
      light +=
        chest *
          (0.15 * falloff((collar - 9) / 8) -
            0.28 * falloff((collar + 5) / 7)) -
        0.28 * under -
        0.19 * center * falloff((height - 216) / 72);
      light +=
        0.23 * rectus -
        0.2 *
          falloff((z - 54 - 0.12 * (height - 144)) / 9) *
          falloff((height - 129) / 64);
      const facing = Math.min(1, (x - 24) / 27);
      offset = (offset - 3 * under) * facing;
      light *= facing;
    }
    // Cut the intercostal grooves across the flank rather than
    // stopping at the forward-facing abdominal plane.
    if (y > oniRise + 66 && y < oniRise + 233 && z > 48 && z < 150) {
      const height = y - oniRise;
      const flank = falloff((z - 100) / 32) * falloff((x - 40) / 32);
      for (let j = 0; j < 3; j++) {
        const rib = height - (166 - 22 * j) - 0.63 * (z - 72 + 4 * j);
        offset +=
          flank * (2.4 * falloff(rib / 10) - 3 * falloff((rib + 10) / 8));
        light +=
          flank * (0.11 * wedge(rib / 13) - 0.19 * falloff((rib + 10) / 7));
      }
      const oblique = falloff((x - 41) / 27) * falloff((z - 79) / 30);
      offset -= oblique * 4 * falloff((height - 80 - 0.7 * (z - 73)) / 9);
    }
    if (y < 0 && z < 160) {
      const h = y - knee,
        lateral = z - Math.abs(legZ),
        front = x - hip;
      // Preserve the taper of the vasti in side light as well as
      // frontal light. Their two insertions sit at different heights.
      const medial = lateral < 0;
      const sidePlane = falloff((Math.abs(lateral) - 47) / 21);
      const sweep = front - (medial ? 17 : 3) + 0.16 * (h - 72);
      const split = sidePlane * falloff(sweep / 10) * falloff((h - 119) / 69);
      const tear =
        sidePlane *
        falloff((sweep - 20) / 21) *
        falloff((h - (medial ? 72 : 96)) / 58);
      const tendon =
        falloff((Math.abs(lateral) - 25) / 9) *
        falloff((front - 39) / 17) *
        falloff((h - 6) / 32);
      const joint = falloff((h + 21 - 0.24 * front) / 9) * sidePlane;
      // The pointed lower margin of the kneecap turns under into the
      // tendon. Keep this edge visible even when looking down the shin.
      const apex = h + 23 - 0.55 * Math.abs(lateral);
      const kneeFace = falloff((front - 46) / 24) * falloff(lateral / 32);
      const rim = kneeFace * falloff(apex / 8);
      light += kneeFace * 0.23 * falloff((h - 10) / 19) - 0.54 * rim;
      offset -= 3 * rim;
      const shin = falloff((front - 32) / 17) * falloff((h + 132) / 104);
      const tibia = shin * wedge((lateral - 0.012 * (h + 43)) / 13);
      const heel = falloff((front + 29) / 15) * falloff((h + 217) / 47);
      offset +=
        heel *
        (3 * wedge(lateral / 10) - 3 * falloff((Math.abs(lateral) - 13) / 8));
      const calf =
        falloff((Math.abs(lateral) - 40) / 20) * falloff((h + 102) / 76);
      const edge = front + 6 - 0.14 * (h + 95);
      const hollow = falloff((front + 27) / 21) * falloff((h + 6) / 28);
      // Keep the popliteal hollow and the two planes of the calf legible
      // when the leg folds back across the thigh during a deep lunge.
      offset += calf * (3 * falloff((edge + 21) / 21) - 3 * falloff(edge / 9));
      light +=
        calf * (0.15 * falloff((edge + 21) / 21) - 0.33 * falloff(edge / 10)) -
        0.32 * hollow;
      offset += 4 * tear - 4 * split - 3 * tendon - 3 * joint + 2 * tibia;
      light +=
        0.24 * tear -
        0.31 * split -
        0.43 * tendon -
        0.34 * joint +
        0.27 * tibia -
        0.31 * shin * falloff((Math.abs(lateral) - 14) / 9) -
        0.24 * heel * falloff((Math.abs(lateral) - 14) / 7);
      // The lateral vastus turns toward the knee. Keep the plane of
      // the patellar tendon intact below it and taper along the shin.
      offset +=
        falloff((front - 49) / 26) *
        falloff((h - 130) / 80) *
        (4 * falloff((lateral - 8) / 20) -
          5 * falloff((lateral - 24 - 0.09 * h) / 11));
      const patella = falloff((front - 40) / 22) * falloff((h - 4) / 33);
      offset +=
        patella *
        (4 * falloff(lateral / 20) -
          3 * falloff((Math.abs(lateral) - 26) / 11));
      // Narrow behind the joint line and flare into the two condyles.
      const flank = falloff((Math.abs(lateral) - 43) / 18);
      offset +=
        flank *
        (3 * falloff((h - 9) / 19) -
          5 * falloff((h + 22) / 16) -
          3 * falloff((h - 48) / 19));
      offset -=
        4 *
        falloff((front - 34) / 20) *
        falloff((h + 27 - 0.18 * Math.abs(lateral)) / 12);
      offset +=
        falloff((front - 33) / 18) *
        falloff((h + 124) / 100) *
        (3 * falloff(lateral / 10) - 2 * falloff((lateral - 15) / 10));
    }
    if (z > 140) {
      const h = y - elbow,
        lateral = z - Math.abs(armZ),
        front = x - shoulder;
      const outside = falloff((Math.abs(lateral) - 34) / 18);
      const crook =
        falloff((h + 0.29 * lateral - 0.32 * (front - 20)) / 8) *
        falloff((front - 24) / 23);
      const ulna = falloff((front + 35) / 14) * falloff((h - 1) / 17);
      const insertion = h - 80 - 1.46 * Math.abs(front - 5);
      const deltoid = falloff(insertion / 12) * falloff((lateral - 44) / 18);
      const biceps = outside * falloff((h - 79) / 54);
      // Sharpen the lateral insertion and the long diagonal of
      // brachioradialis against the flatter extensor compartment.
      const armSide = falloff((lateral - 39) / 19);
      const radial = front - 17 - 0.12 * (h + 58);
      const forearm = armSide * falloff((h + 65) / 58);
      const crest = forearm * wedge(radial / 17);
      offset += 3 * crest - 2 * forearm * falloff((radial + 15) / 9);
      light += 0.18 * crest - 0.16 * forearm * falloff((radial + 15) / 10);
      offset += armSide * falloff((h - 117) / 41) * 4 * wedge((front - 4) / 24);
      offset += 2 * ulna - 3 * crook - 4 * deltoid;
      light +=
        0.26 * ulna -
        0.48 * crook -
        0.33 * deltoid +
        biceps *
          (0.21 * falloff((front - 32) / 19) -
            0.28 * falloff((front - 14) / 10));
      // Tuck the brachialis between biceps and triceps and set off
      // the long extensor plane against the straighter ulnar edge.
      offset -=
        4 *
        falloff((front - 42) / 22) *
        falloff((h - 154 - 0.66 * lateral) / 15);
      offset -=
        4 *
        falloff((front - 16 - 0.15 * (h - 86)) / 12) *
        falloff((h - 80) / 55) *
        falloff((lateral - 39) / 22);
      offset -=
        3 *
        falloff((front + 4 + 0.16 * (h + 66)) / 10) *
        falloff((h + 69) / 45) *
        falloff((lateral - 37) / 19);
    }
    // Preserve small changes of plane inside the cel shader's broad shadows.
    light = Math.max(-0.65, light);
    const warmth = Math.max(0, light);
    color.setXYZ(
      i,
      Math.min(1, color.getX(i) * (1 + light)),
      color.getY(i) * (1 + light) + 0.46 * warmth,
      color.getZ(i) + 0.19 * warmth,
    );
    p.setXYZ(
      i,
      x + offset * field.getX(i),
      y + offset * field.getY(i),
      p.getZ(i) + offset * field.getZ(i),
    );
  }
  // Transfer just the change in slope, preserving the field gradients
  // on the irregular triangles from dual contouring.
  mesh.computeVertexNormals();
  for (let i = 0; i < p.count; i++) {
    const x = field.getX(i) + n.getX(i) - before.getX(i),
      y = field.getY(i) + n.getY(i) - before.getY(i),
      z = field.getZ(i) + n.getZ(i) - before.getZ(i);
    const length = Math.hypot(x, y, z) || 1;
    n.setXYZ(i, x / length, y / length, z / length);
  }
}

function sculptBody(r: Rig, engine: RigEngine, oni: boolean) {
  r.root.updateMatrixWorld(true);
  const at = (b: Bone): Point => {
    const m = b.matrixWorld.elements;
    return [m[12] * 1000, (m[13] - r.hips.position.y) * 1000, m[14] * 1000];
  };
  const bindings: Record<number, Bone> = {};
  if (oni) {
    engine.sdf.begin([-117, -620, -307], [174, 573, 307], [49, 199, 103]);
    oniTrunk(engine);
    oniSkull(engine, at(r.head));
    bindings[mandible] = secondaryJoint(r.head, "mandible", [0.031, 0.049, 0]);
  } else {
    engine.sdf.begin([-110, -568, -244], [132, 440, 244], [36, 150, 72]);
    lordTrunk(engine);
  }
  for (const { a, e, h, t, k, f, s } of both(r)) {
    const knee = k.position.y * 1000,
      elbow = e.position.y * 1000;
    sculptLeg(engine, at(t), s, oni, knee, knee + f.position.y * 1000);
    sculptArm(engine, at(a), s, oni, elbow, elbow + h.position.y * 1000);
  }

  const mesh = engine.sdf.extract();
  // A cut can cross several brush boundaries. Keep weight gradients
  // independent of those boundaries at the large flexion joints.
  const p = mesh.getAttribute("position"),
    ids = mesh.getAttribute("skinIndex"),
    weights = mesh.getAttribute("skinWeight");
  const shoulder = shoulderWeights(mesh),
    elbows = [at(r.elbow), at(r.offElbow)],
    wrists = [at(r.hand), at(r.offHand)],
    knees = [at(r.knee), at(r.offKnee)],
    ankle = at(r.foot)[1];
  if (oni) oniPlanes(mesh, knees, elbows);
  else {
    // Quilt the continuous undersuit before skinning, so the compressed
    // diamonds remain registered across both sides of each bend.
    const color = mesh.getAttribute("color"),
      n = mesh.getAttribute("normal"),
      material = mesh.getAttribute("ao_gloss_mat");
    for (let i = 0; i < p.count; i++) {
      if (material.getZ(i) !== materials.cloth) continue;
      const y = p.getY(i),
        x = p.getX(i),
        z = p.getZ(i);
      if (y < ankle + 34) continue;
      const bias = 0.079 * (x + 0.72 * Math.abs(z));
      const loft = Math.abs(sin(0.091 * y + bias) * sin(0.091 * y - bias));
      const knee = knees[z > 0 ? 0 : 1][1];
      const padding = falloff((y - knee) / 57);
      const light = 0.52 + loft * 0.88 - 0.26 * padding * (1 - loft);
      const relief = 2 * loft + padding * (3 * loft - 2);
      color.setXYZ(i, 0.18 * light, 0.16 * light, 0.26 * light);
      p.setXYZ(
        i,
        x + relief * n.getX(i),
        y + relief * n.getY(i),
        z + relief * n.getZ(i),
      );
    }
  }
  function blend(i: number, a: number, b: number, fraction: number) {
    const t = Math.min(1, Math.max(0, fraction)),
      w = t * t * (3 - 2 * t);
    ids.setXYZW(i, a, b, 0, 0);
    weights.setXYZW(i, 1 - w, w, 0, 0);
  }
  for (let i = 0; i < p.count; i++) {
    const id = ids.getX(i),
      y = p.getY(i),
      near = p.getZ(i) > 0;
    const arm = near ? bone.arm : bone.offArm,
      thigh = near ? bone.thigh : bone.offThigh;
    const onArm = id >= arm && id <= arm + 2;
    const side = near ? 0 : 1;
    const [armX, elbow] = elbows[side],
      wrist = wrists[side][1],
      [legX, knee] = knees[side];
    if (onArm && y < elbow + 46) {
      if (y < elbow - 68)
        // Keep the forearm straight to the palm. A long blend here
        // bows the gauntlet around the shaft when the wrist rolls over.
        blend(i, arm + 2, arm + 1, (y - wrist) / (oni ? 36 : 28));
      else {
        // Carry the olecranon with the ulna while the flexor side creases.
        const back = Math.min(1, Math.max(0, (armX - p.getX(i)) / 40));
        const condyle = oni
          ? falloff((Math.abs(p.getZ(i) - elbows[side][2]) - 33) / 12) *
            falloff((y - elbow - 6) / 21)
          : 0;
        blend(
          i,
          arm + 1,
          arm,
          (y - elbow + 24 - 18 * back + 12 * condyle) / (48 - 10 * back),
        );
      }
    } else if (
      onArm ||
      shoulder[i] > 0.001 ||
      id === bone.chest ||
      id === bone.lumbar
    ) {
      const torso = 1 - shoulder[i],
        lumbar = torso * Math.min(1, Math.max(0, (260 - y) / 154));
      ids.setXYZW(i, arm, bone.chest, bone.lumbar, 0);
      weights.setXYZW(i, shoulder[i], torso - lumbar, lumbar, 0);
    } else if ((id >= thigh && id <= thigh + 2) || id === bone.hips) {
      if (y < ankle + 80) blend(i, thigh + 2, thigh + 1, (y - ankle - 5) / 54);
      else if (y < knee + 85) {
        const front = Math.min(1, Math.max(0, (p.getX(i) - legX) / 48));
        const width = oni ? 52 + 86 * front : 40 + 35 * front;
        blend(
          i,
          thigh + 1,
          thigh,
          0.5 + (y - knee - (oni ? 2 : 11) * front) / width,
        );
      } else if (y < 29 || id !== bone.hips) {
        const rise = Math.min(1, Math.max(0, (-y + 29) / 120));
        const w = rise * rise * (3 - 2 * rise),
          side = Math.max(
            0,
            Math.min(
              1,
              0.5 + p.getZ(i) / Math.max(10, 74 + Math.min(0, y + 88) * 0.9),
            ),
          );
        ids.setXYZW(i, bone.hips, bone.thigh, bone.offThigh, 0);
        weights.setXYZW(i, 1 - w, w * side, w * (1 - side), 0);
      }
    }
  }
  mesh.scale(0.001, 0.001, 0.001);
  appendWasmMesh(r, mesh.translate(0, r.hips.position.y, 0), bindings);
  for (const { e, h, s } of both(r)) {
    wristGuard(e, h, oni);
    if (!oni || s < 0) sculptFist(r, engine, h, s, oni);
  }
}

function oniShoulder(arm: Bone) {
  const a = secondaryJoint(arm, "oniSode", [0, 0, -0.004]);
  a.scale.setScalar(1.02);
  surface(a, {
    color: 0x312b41,
    material: materials.steel,
    sides: 10,
    steps: 2,
    bevel: 0.4,
    gloss: 0.73,
    sections: [
      [0, 0.068, 0.011, 0.026, 0.035],
      [0, 0.055, 0.013, 0.057, 0.068],
      [0, 0.026, 0.011, 0.079, 0.084],
      [0, 0.006, 0.009, 0.079, 0.089],
    ],
  });
  for (let i = 0; i < 2; i++) {
    const y = 0.047 - i * 0.041;
    lamella(
      a,
      1.52,
      3.14,
      [y, 0.08 + i * 0.01, 0.064 + i * 0.02, 0.019],
      [y - 0.05, 0.096 + i * 0.005, 0.087 + i * 0.01, 0.022],
      i ? 0x3a3a4c : 0x202237,
      i ? bronze : steel,
      3,
      i ? 0xc33c30 : bronze,
      0.013,
    );
  }
  for (const x of [-0.056, -0.014, 0.031]) {
    const y = 0.047 - 0.27 * Math.abs(x);
    sweep(
      a,
      bronze,
      [
        [x, y, 0.04, 0.02],
        [x, y + 0.011, 0.058, 0.017],
      ],
      7,
      0.89,
      false,
    );
    sweep(
      a,
      0x8b8993,
      [
        [x, y + 0.006, 0.047, 0.018],
        [x, y + 0.021, 0.063, 0.014],
        [x - 0.014, y + 0.048, 0.087 - 0.4 * x, 0.002],
      ],
      5,
      0.86,
      false,
      { material: "steel", creaseCaps: true },
    );
  }
}
// Roll the outer deltoid into the triceps, and split the front of each
// thigh along the oblique seam between the two heads of the quadriceps.
// Work in limb-local coordinates so the same cuts follow both sides.
function limbRelief(side: number, arm: boolean) {
  return (g: BufferGeometry) => {
    const p = g.getAttribute("position"),
      c = g.getAttribute("color");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        d = -p.getY(i),
        z = p.getZ(i) * side;
      const ridge = (
        center: number,
        width: number,
        along: number,
        length: number,
      ) =>
        Math.exp(-(((center - x) / width) ** 2 + ((d - along) / length) ** 2));
      const outer = Math.min(1, Math.max(0, z / 0.032));
      const front = Math.min(1, Math.max(0, x / 0.032));
      const seam = arm
        ? ridge(0.03 - 0.29 * d, 0.011, 0.106, 0.052) +
          ridge(0.042 - 0.26 * (d - 0.21), 0.009, 0.246, 0.056)
        : ridge(0.036 + 0.15 * (d - 0.132), 0.012, 0.163, 0.069) +
          ridge(0.002, 0.008, 0.342, 0.053);
      const muscle = arm
        ? ridge(-0.017, 0.029, 0.041, 0.047) +
          ridge(0.029, 0.031, 0.121, 0.045) +
          ridge(0.016, 0.024, 0.248, 0.05)
        : ridge(0.007, 0.044, 0.131, 0.079) +
          ridge(-0.022, 0.029, 0.325, 0.056);
      const tendon = arm
        ? ridge(0.048, 0.04, 0.121, 0.041) *
          Math.exp(-((z + 0.012) ** 2) / 0.00069)
        : ridge(0.052, 0.05, 0.192, 0.046) *
          Math.exp(-((z + 0.021) ** 2) / 0.00081);
      p.setZ(i, side * (z + outer * (0.007 * muscle - 0.006 * seam)));
      p.setX(i, x + 0.008 * front * tendon);
      const shade =
        1 + outer * (0.06 * muscle - 0.16 * seam) + front * 0.09 * tendon;
      c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade, c.getZ(i) * shade);
    }
    g.computeVertexNormals();
  };
}

function shimenawa(r: Rig) {
  surface(r.hips, {
    color: midnight,
    gloss: 0.21,
    sides: 48,
    pleats: 12,
    amplitude: 0.065,
    sections: [
      [0, 0.052, 0, 0.08, 0.069],
      [0, 0.006, 0, 0.099, 0.079],
      [0, -0.04, 0, 0.108, 0.085],
    ],
  });
  for (const { t, s } of both(r)) {
    surface(t, {
      color: 0x452337,
      material: materials.cloth,
      pleats: 8,
      amplitude: 0.048,
      sides: 40,
      bone: r.hips,
      joints: [[0.01, 0.57, t]],
      sections: [
        [0, 0.028, -s * 0.027, 0.055, 0.068],
        [0, -0.008, -s * 0.012, 0.075, 0.086],
        [0, -0.036, 0, 0.083, 0.092],
        [0, -0.059, s * 0.003, 0.082, 0.092],
      ],
    });
    for (const [y, hue, d] of [
      [-0.057, midnight, 0.005],
      [-0.049, bronze, 0.0025],
    ]) {
      sweep(
        t,
        hue,
        [
          [0, y + d, 0.003 * s, 0.097, 0.086],
          [0, y - d, 0.003 * s, 0.097, 0.086],
        ],
        20,
        0.49,
        false,
        { creaseCaps: true },
      );
    }
  }
  // Three twisted strands wind continuously round the sash. Use equal
  // pitch at the four quadrant joins so the braid closes at the back.
  for (let j = 0; j < 3; j++)
    for (let q = 0; q < 4; q++) {
      surface(r.hips, {
        color: [0xd39144, 0xffd584, 0xaa622f][j],
        gloss: 0.14,
        steps: 2,
        sides: 7,
        sections: Array.from({ length: 31 }, (_, i) => {
          const a = PI * (q + i / 30) * 0.5,
            phase = 16 * a + (j * 2 * PI) / 3;
          return [
            (0.076 + 0.008 * cos(phase)) * cos(a),
            0.034 + 0.009 * sin(phase) - 0.009 * cos(a),
            (0.098 + 0.008 * cos(phase)) * sin(a),
            0.007,
            0.007,
          ];
        }),
      });
    }
  for (const s of [-1, 1]) {
    surface(r.hips, {
      color: bronze,
      pleats: 5,
      amplitude: 0.095,
      sides: 16,
      joints: [[0.2, 0.94, s === 1 ? r.thigh : r.offThigh]],
      sections: [
        [0.084, 0.027, 0, 0.012, 0.013],
        [0.094, 0.011, 0.015 * s, 0.015, 0.013],
        [0.106, -0.037, 0.028 * s, 0.008, 0.009],
        [0.104, -0.079, 0.046 * s, 0.016, 0.013],
      ],
    });
  }
}

function oni(r: Rig, engine: RigEngine) {
  sculptBody(r, engine, true);
  oniShoulder(r.arm);
  for (const { f, s } of both(r)) warFoot(f, s, true);
  shimenawa(r);
  oniDetails(r);
  ashMane(r, true);
  // The hand pivot is at the wrist. Seat the handle a palm's depth
  // away, rotating the club about its striking rim so pinRim still
  // solves against exactly the same point throughout the windup.
  const reach = 0.747,
    cant = 0.099;
  const k = secondaryJoint(r.weapon, "kanaboGrip", [
    reach * (1 - cos(cant)),
    0,
    reach * sin(cant),
  ]);
  k.rotation.y = cant;
  k.updateWorldMatrix(true, false);
  sculptFist(r, engine, k, 1, true);
  surface(k, {
    color: 0x572b25,
    gloss: 0.29,
    sides: 12,
    sections: [
      [-0.138, 0, 0, 0.025, 0.025],
      [0.02, 0, 0, 0.025, 0.025],
      [0.214, 0, 0, 0.027, 0.027],
      [0.276, 0, 0, 0.041, 0.041],
    ],
  });
  // Frayed grip wraps stop short of the iron socket.
  for (let i = 0; i < 13; i++) {
    const x = -0.101 + i * 0.022;
    if (Math.abs(x) < 0.05) continue;
    sweep(
      k,
      i % 3 ? 0x9b5032 : bronze,
      [
        [x - 0.008, 0, 0, 0.027],
        [x + 0.006, 0, 0, 0.028],
      ],
      9,
      0.44,
      false,
      { creaseCaps: true },
    );
  }
  surface(k, {
    color: 0x242437,
    material: materials.steel,
    gloss: 0.54,
    creaseDegrees: 28,
    sides: 10,
    steps: 3,
    sections: [
      [0.237, 0, 0, 0.034, 0.034],
      [0.284, 0, 0, 0.048, 0.048],
      [0.473, 0, 0, 0.059, 0.059],
      [0.72, 0, 0, 0.076, 0.076],
      [0.773, 0, 0, 0.077, 0.077],
      [0.801, 0, 0, 0.063, 0.063],
    ],
  });
  for (const [x, w] of [
    [-0.128, 0.036],
    [0.205, 0.032],
    [0.267, 0.05],
    [0.511, 0.066],
    [0.747, 0.084],
    [0.783, 0.078],
  ]) {
    sweep(
      k,
      x > 0.3 ? steel : bronze,
      [
        [x - 0.017, 0, 0, w * 0.86],
        [x - 0.011, 0, 0, w],
        [x + 0.011, 0, 0, w],
        [x + 0.017, 0, 0, w * 0.88],
      ],
      10,
      0.61,
      false,
      { creaseCaps: true },
    );
    sweep(
      k,
      x > 0.3 ? 0xa49b94 : gold,
      [
        [x - 0.011, 0, 0, w + 0.001],
        [x - 0.006, 0, 0, w + 0.001],
      ],
      10,
      0.68,
      false,
    );
  }
  for (let j = 0; j < 10; j++) {
    const a = (j * PI) / 5,
      y = cos(a),
      z = sin(a);
    line(
      k,
      j % 2 ? 0x494856 : steel,
      0.003,
      [
        [0.285, 0.048 * y, 0.048 * z],
        [0.51, 0.062 * y, 0.062 * z],
        [0.752, 0.077 * y, 0.077 * z],
      ],
      0.9,
    );
  }

  for (const [i, x] of [0.312, 0.39, 0.465, 0.574, 0.65, 0.712].entries()) {
    const d = 0.048 + 0.063 * (x - 0.285);
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + [0, 0.41, 0.14, 0.59, 0.23, 0.58][i];
      const h =
        [0.022, 0.032, 0.026, 0.036, 0.029, 0.025][i] +
        0.006 * sin(i * 3 + j * 5);
      const stud = (r: number, w: number): Section => [
        x + (r - d) * 0.18 + 0.005 * cos(4 * j + i),
        r * cos(a),
        r * sin(a),
        w,
      ];
      sweep(
        k,
        0x0e1220,
        [stud(d - 0.009, 0.029), stud(d + 0.008, 0.026)],
        6,
        0.56,
        false,
      );
      sweep(
        k,
        i === 3 ? 0x82746a : 0x58566a,
        [
          stud(d, 0.023),
          stud(d + 0.011, 0.024),
          stud(d + h, i % 2 ? 0.007 : 0.015),
          stud(d + h + 0.005, i % 2 ? 0.002 : 0.01),
        ],
        5,
        0.52,
        false,
        { creaseCaps: true, material: "steel" },
      );
    }
  }
  for (const [x, radius, hue] of [
    [0.799, 0.058, 0x131322],
    [0.803, 0.043, bronze],
    [0.808, 0.036, steel],
  ]) {
    sweep(
      k,
      hue,
      [
        [x - 0.006, 0, 0, radius],
        [x + 0.003, 0, 0, radius * 0.87],
      ],
      8,
      0.87,
      false,
      { creaseCaps: true },
    );
  }
  r.tip.position.set(reach, -0.084, 0);
}
function kabuto(r: Rig, main: number, edging: number) {
  const b = r.head;
  surface(b, {
    color: main,
    gloss: 0.68,
    material: materials.lacquer,
    sides: 32,
    steps: 4,
    pleats: 12,
    amplitude: 0.021,
    sections: [
      [0, 0.128, 0, 0.129, 0.133],
      [0, 0.164, 0, 0.127, 0.126],
      [-0.006, 0.2, 0, 0.102, 0.101],
      [-0.008, 0.229, 0, 0.066, 0.068],
      [-0.007, 0.239, 0, 0.032, 0.034],
    ],
  });
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2;
    line(
      b,
      steel,
      0.007,
      [
        [0.129 * cos(a), 0.132, 0.131 * sin(a)],
        [0.109 * cos(a), 0.187, 0.112 * sin(a)],
        [0, 0.24, 0],
      ],
      0.79,
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.141 - i * 0.043;
    sweep(
      b,
      main,
      [
        [-0.051, y, 0, 0.092, 0.128],
        [-0.078, y - 0.054, 0, 0.107, 0.149],
      ],
      9,
      0.51,
    );
    sweep(
      b,
      i === 2 ? bronze : steel,
      [
        [-0.069, y - 0.042, 0, 0.11, 0.15],
        [-0.076, y - 0.053, 0, 0.111, 0.153],
      ],
      9,
      0.89,
      false,
    );
  }
  // A single arched brow under the crest, with a raised gold edge.
  const visor: Section[] = [
    [0.018, 0.134, -0.139, 0.006],
    [0.108, 0.14, -0.132, 0.011],
    [0.182, 0.13, -0.079, 0.01],
    [0.207, 0.125, 0, 0.009],
    [0.182, 0.13, 0.079, 0.01],
    [0.108, 0.14, 0.132, 0.011],
    [0.018, 0.134, 0.139, 0.006],
  ];
  sweep(b, main, flow(visor), 7, 0.68, false);
  line(
    b,
    edging,
    0.0048,
    flow(visor).map(([x, y, z]) => [x + 0.004, y - 0.005, z * 1.042]),
    0.91,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      main,
      [
        [0.005, 0.151, 0.123 * s, 0.024],
        [0.109, 0.158, 0.108 * s, 0.024],
        [0.187, 0.151, 0.047 * s, 0.015, 0.052],
      ],
      8,
      0.54,
      true,
    );
    // Raised centre ridge, antiqued inside edge and bright outside bevel.
    const arc: Section[] = flow([
      [0.17, 0.175, 0, 0.033, 0.025],
      [0.17, 0.184, s * 0.096, 0.043, 0.026],
      [0.145, 0.214, s * 0.184, 0.042, 0.021],
      [0.096, 0.273, s * 0.254, 0.034, 0.014],
      [0.058, 0.353, s * 0.297, 0.018, 0.008],
      [0.049, 0.417, s * 0.32, 0.001],
    ]);
    sweep(b, 0xbf7834, arc, 6, 0.85, true, { material: "brass" });
    sweep(
      b,
      edging,
      arc.map(([x, y, z, w]) => [
        x + w * 0.52,
        y + w * 0.28,
        z,
        w * 0.54,
        w * 0.49,
      ]),
      5,
      0.94,
      false,
      { material: "brass" },
    );
    sweep(
      b,
      0xffdda0,
      arc.map(([x, y, z, w]) => [x + w * 0.85, y + w * 0.4, z, w * 0.091]),
      5,
      0.91,
      false,
    );
    for (let j = 0; j < 3; j++) {
      const y = 0.117 - 0.041 * j,
        z = s * (0.13 + 0.008 * j);
      plate(
        b,
        j % 2 ? 0x302738 : main,
        [
          [0.036, y, z],
          [-0.112, y + 0.025, z * 0.92],
          [-0.184, y - 0.03, z * 0.88],
          [-0.022, y - 0.063, z],
          [0.034, y - 0.044, z],
        ],
        0.018,
        0.57,
        false,
        0.007,
      );
      orb(
        b,
        bronze,
        [-0.031, y - 0.023, z + s * 0.004],
        [0.006, 0.006, 0.006],
        0.71,
        false,
      );
    }
  }
  sweep(
    b,
    bronze,
    [
      [0.193, 0.139, 0, 0.006],
      [0.192, 0.177, 0, 0.026, 0.044],
      [0.173, 0.218, 0, 0.009],
    ],
    5,
    0.85,
    false,
  );
  orb(b, bronze, [0.21, 0.178, 0], [0.008, 0.014, 0.012], 0.8, false);
}

function menpo(r: Rig, engine: RigEngine) {
  // Use the helmet's local frame for fine relief below the visor.
  const b = r.head;
  engine.sdf.begin([-133, -96, -168], [245, 192, 168], [52, 44, 50]);
  const { block, oval, stroke } = stamps(engine);
  const steelPlate = tissue(bone.head, 6, 0x8290a5, bone.head, materials.steel);
  const dark = tissue(bone.head, 8, 0x100e1d, bone.head, materials.lacquer);
  oval([16, 83, 0], [136, 102, 124], dark);
  block([105, 19, 0], [70, 61, 86], 38, dark);
  block([160, -28, 0], [54, 36, 71], 23, steelPlate, [0, 0, -0.09]);
  stroke(
    [115, 115, 0],
    [195, 55, 0],
    17,
    22,
    tissue(bone.head, 5, 0xb8a18b, bone.head, materials.steel),
  );
  for (const s of [-1, 1]) {
    const { block, oval, stroke } = stamps(engine, [0, 0, 0], s);
    block([90, 51, 94], [74, 24, 33], 11, steelPlate, [0.16, 0.48, -0.15]);
    block([106, 5, 87], [93, 26, 28], 12, steelPlate, [0.17, 0.42, -0.51]);
    stroke([68, 123, 103], [152, 113, 29], 25, 17, dark);
    oval([130, 100, 83], [84, 29, 58], cut(4), [-0.13, 0.6, -0.13]);
    oval(
      [130, 100, 83],
      [90, 33, 62],
      paint(0x080617, 5, materials.cloth),
      [-0.13, 0.6, -0.13],
    );
    block([104, 16, 107], [59, 5, 27], 4, cut(3), [0.17, 0.42, -0.51]);
    stroke([171, 56, 7], [185, 52, 35], 22, 14, steelPlate);
    stroke([197, 44, 22], [189, 46, 36], 7, 5, cut(3));
  }
  oval([190, 18, 0], [44, 17, 92], cut(3));
  oval([190, 18, 0], [48, 21, 98], paint(0x210e21, 5, materials.lacquer));
  for (const i of [-1, 0, 1])
    stroke([216, 0, i * 31], [209, -57, i * 19], 7, 4, cut(3));
  appendWasmMesh(
    r,
    engine.sdf.extract().scale(0.001, 0.001, 0.001).applyMatrix4(b.matrixWorld),
  );
  for (const s of [-1, 1]) {
    const eye: Section[] = [
      [0.043, 0.122, 0.13 * s, 0],
      [0.092, 0.109, 0.115 * s, 0.014],
      [0.137, 0.099, 0.082 * s, 0.015],
      [0.161, 0.088, 0.029 * s, 0.002],
    ];
    sweep(b, 0xff5909, eye, 7, 2, false);
    sweep(
      b,
      0xfff794,
      eye.map(([x, y, z, w]) => [x + w * 0.52, y, z + w * s * 0.64, w * 0.56]),
      6,
      2,
      false,
    );
    for (const i of [0, 1, 2]) {
      const x = 0.189 - i * i * 0.009,
        z = s * (0.016 + i * 0.027);
      sweep(
        b,
        0xbb9067,
        [
          [x, 0.044, z, 0.014],
          [x + 0.009, 0.022, z, 0.009],
          [x + 0.016, i === 2 ? -0.019 : 0.008, z, 0.001],
        ],
        6,
        0.66,
        false,
        { material: "brass" },
      );
    }
  }
}

function breastplate(b: Bone) {
  // Hammer the sternum and both chest planes from one lacquered shell.
  surface(b, {
    color: 0x33354c,
    material: materials.lacquer,
    axis: [0, 0, -1],
    bevel: 0.32,
    gloss: 0.65,
    sides: 40,
    steps: 3,
    sections: [
      [0, 0.207, 0, 0.063, 0.052],
      [0, 0.193, 0, 0.112, 0.07],
      [0.003, 0.17, 0, 0.131, 0.084],
      [0.006, 0.14, 0, 0.129, 0.09],
      [0.007, 0.111, 0, 0.116, 0.087],
      [0.007, 0.091, 0, 0.102, 0.081],
      [0.003, 0.084, 0, 0.096, 0.079],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = Math.abs(p.getZ(i));
        const front = Math.max(0, x / 0.09),
          crest = wedge(z / 0.023),
          pec = wedge((z - 0.053) / 0.055) * wedge((y - 0.149) / 0.052);
        p.setX(i, x + front * (crest * 0.016 + pec * 0.018));
        p.setY(
          i,
          y - front * wedge((y - 0.084) / 0.073) * 0.018 * wedge(z / 0.09),
        );
        const shade = 0.84 + pec * 0.25 + crest * 0.21 + z * 0.64;
        c.setXYZ(i, 0.186 * shade, 0.208 * shade, 0.298 * shade);
      }
      g.computeVertexNormals();
    },
  });
  // One gilt collar line frames the seal beneath the two shoulder clasps.
  for (const s of [-1, 1]) {
    line(
      b,
      bronze,
      0.004,
      [
        [0.048, 0.203, s * 0.079],
        [0.077, 0.187, s * 0.054],
        [0.097, 0.171, s * 0.022],
        [0.112, 0.157, 0],
      ],
      0.84,
    );
  }
}
function cuirass(r: Rig, main: number, edging: number, gem: number) {
  const b = r.torso,
    lord = r.root.userData.keeper === 2;
  if (!lord)
    surface(b, {
      color: midnight,
      material: materials.cloth,
      bone: r.hips,
      joints: [
        [0.01, 0.26, r.lumbar!],
        [0.26, 0.62, b],
      ],
      bevel: 0.21,
      sections: [
        [0, -0.087, 0, 0.089, 0.066],
        [0, -0.025, 0, 0.078, 0.058],
        [0, 0.035, 0, 0.071, 0.055],
        [0, 0.103, 0, 0.096, 0.064],
        [0, 0.162, 0, 0.126, 0.072],
        [0, 0.191, 0, 0.112, 0.065],
        [0, 0.211, 0, 0.046, 0.04],
      ],
    });
  for (let i = 0; i < (lord ? 3 : 4); i++) {
    const y = 0.018 + i * 0.03,
      w = 0.08 + 0.009 * i,
      d = 0.061 + i * 0.006;
    surface(b, {
      color: main,
      material: materials.lacquer,
      gloss: 0.57,
      bevel: 0.35,
      sides: 20,
      steps: 3,
      sections: [
        [0, y + 0.026, 0, w, d],
        [0.002, y, 0, w + 0.004, d + 0.004],
        [0, y - 0.024, 0, w + 0.001, d + 0.003],
      ],
    });
    if (lord) continue;
    for (const s of [-1, 1]) {
      const z = s * w * 0.57;
      line(
        b,
        i === 3 ? edging : crimson,
        0.0035,
        [
          [d * 0.94, y + 0.013, z],
          [d * 0.94, y - 0.012, z + s * 0.009],
          [d * 0.91, y + 0.011, z + s * 0.017],
        ],
        0.41,
      );
    }
  }
  if (lord) {
    breastplate(b);
    orb(b, gem, [0.113, 0.153, 0], [0.009, 0.013, 0.01], 2, false);
    return;
  }
  // Broad breastplate above the overlapping waist lames.
  surface(b, {
    color: main,
    gloss: 0.71,
    material: materials.lacquer,
    sides: 28,
    bevel: 0.38,
    sections: [
      [0.004, 0.092, 0, 0.097, 0.078],
      [0.006, 0.121, 0, 0.118, 0.088],
      [0.005, 0.158, 0, 0.132, 0.083],
      [0, 0.187, 0, 0.119, 0.069],
      [0, 0.204, 0, 0.062, 0.052],
    ],
  });
  for (const s of [-1, 1]) {
    line(
      b,
      edging,
      0.005,
      [
        [0.004, 0.204, 0.073 * s],
        [0.069, 0.179, 0.086 * s],
        [0.092, 0.151, 0.052 * s],
        [0.098, 0.131, 0],
      ],
      0.93,
    );
    line(
      b,
      crimson,
      0.006,
      [
        [0.008, 0.205, 0.079 * s],
        [0.064, 0.19, 0.078 * s],
        [0.088, 0.168, 0.066 * s],
      ],
      0.3,
    );
  }
  orb(b, gem, [0.097, 0.133, 0], [0.009, 0.016, 0.012], 2, false);
}
function lord(r: Rig, engine: RigEngine) {
  sculptBody(r, engine, false);
  for (const { a, e, t, k, f, s } of both(r)) {
    lordLeg(t, k, f, s);
    kote(r.torso, a, e, s);
  }
  cuirass(r, 0x211e34, bronze, fire);

  kabuto(r, midnight, 0xe5a54d);
  menpo(r, engine);
  ashMane(r);
  obi(r, crimson);
  const k = r.weapon;
  // Both wrists have the same orientation as the odachi in supportOdachi.
  // Expose the contact points in shaft space for pose and socket checks.
  secondaryJoint(k, "primaryGrip", [0, 0, 0]);
  const gripSpan = 0.178;
  secondaryJoint(k, "supportGrip", [-gripSpan, 0, 0]);
  surface(k, {
    color: midnight,
    gloss: 0.28,
    bevel: 0.21,
    sides: 10,
    sections: [
      [-0.245, 0, 0, 0.014, 0.014],
      [-0.178, 0, 0, 0.017, 0.017],
      [0.086, 0, 0, 0.017, 0.017],
    ],
  });
  for (let i = 0; i < 14; i++) {
    const x = -0.216 + i * 0.02;
    if (Math.abs(x) < 0.037 || Math.abs(x + gripSpan) < 0.037) continue;
    line(
      k,
      crimson,
      0.0035,
      [
        [x, -0.016, 0],
        [x + 0.012, 0, 0.017],
        [x, 0.016, 0],
      ],
      0.26,
    );
  }
  for (const [x, d] of [
    [-0.238, 0.023],
    [0.078, 0.034],
    [0.101, 0.032],
  ]) {
    surface(k, {
      color: x === 0.078 ? gold : bronze,
      gloss: 0.88,
      material: materials.brass,
      sides: 10,
      steps: 2,
      sections: [
        [x - 0.009, 0, 0, d * 0.8, d * 0.8],
        [x - 0.006, 0, 0, d, d],
        [x + 0.006, 0, 0, d, d],
        [x + 0.009, 0, 0, d * 0.8, d * 0.8],
      ],
    });
  }
  // Pierced four-lobed tsuba. Separate the bright rim from the dark
  // tsuka with daylight through the guard and a broad gilt blade collar.
  const petal = (a: number, radial: number, x: number): Point => {
    const radius = radial * (1 + 0.114 * cos(4 * a));
    return [x, 0.073 * radius * cos(a), 0.056 * radius * sin(a)];
  };
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    sweep(
      k,
      0xffbf4b,
      [
        [0.079, 0.019 * cos(a), 0.019 * sin(a), 0.012],
        [...petal(a, 0.68, 0.081), 0.008],
        [...petal(a, 0.99, 0.082), 0.013],
      ],
      8,
      0.75,
      false,
      { material: "brass" },
    );
    const rim = Array.from({ length: 13 }, (_, j) =>
      petal(a + (PI * j) / 24, 1, 0.082),
    );
    line(k, 0xf9b342, 0.009, rim, 0.81, 8);
    // The raised gold wire catches light around the entire perimeter.
    line(
      k,
      0xf3aa3d,
      0.0022,
      rim.map(([x, y, z]) => [x - 0.004, y * 1.116, z * 1.148]),
      2,
    );
  }

  // The black spacer separates the guard from the hammered gold habaki.
  for (const [x, y, hue] of [
    [0.067, 0.023, 0x171121],
    [0.095, 0.033, 0x301e23],
    [0.11, 0.034, 0xffcb67],
  ]) {
    const h = x > 0.1 ? 0.016 : 0.004;
    surface(k, {
      color: hue,
      material: x > 0.1 ? materials.brass : materials.lacquer,
      gloss: 0.91,
      axis: [0, 1, 0],
      sides: 10,
      steps: 1,
      bevel: 0.72,
      sections: [
        [x - h, 0, 0, y, 0.017],
        [x + h, 0, 0, y * 0.95, 0.012],
      ],
    });
  }
  // Use a common curve and derivative for the forged section,
  // hamon and fiery spine. Narrow only the last sixth into the kissaki.
  const bladeSlope = (t: number) =>
    (0.105 * (1.18 * t + 2.46 * t ** 5)) / 0.864;
  const bevel = Array.from({ length: 31 }, (_, i) => {
    const t = i / 30,
      tip = Math.max(0, 6 * t - 5);
    const x = 0.091 + 0.864 * t,
      y = 0.105 * (0.59 * t ** 2 + 0.41 * t ** 6);
    const slope = bladeSlope(t);
    const w = 0.031 - 0.011 * t - 0.0197 * tip ** 1.65;
    const d = 0.0086 - 0.004 * t - 0.0044 * tip ** 1.65;
    const dy = w / Math.hypot(1, slope);
    return { x, y, w, d, dx: -slope * dy, dy };
  });
  surface(k, {
    shape: "addBlade",
    color: 0x373649,
    creaseDegrees: 6,
    sections: bevel.map(({ x, y, w, d }) => [x, y, 0, w, d]),
    steps: 1,
    sculpt(g) {
      const n = g.getAttribute("normal"),
        p = g.getAttribute("position"),
        color = g.getAttribute("color");
      for (let i = 0; i < n.count; i++) {
        const x = p.getX(i),
          t = (x - 0.091) / 0.864;
        const slope = bladeSlope(t);
        const edge = (slope * n.getX(i) - n.getY(i)) / Math.hypot(1, slope);
        const glint =
          0.38 * wedge((x - 0.33) / 0.074) + 0.45 * wedge((x - 0.78) / 0.056);
        if (edge > 0.19) color.setXYZ(i, 0.88 + glint, 0.92 + glint, 1);
        else if (edge > 0)
          color.setXYZ(i, 0.32 + glint, 0.4 + glint, 0.52 + glint);
        else color.setXYZ(i, 0.095 + glint, 0.11 + glint, 0.19 + glint);
      }
    },
  });
  // The wavy temper line follows the cutting bevel on both faces.
  for (const s of [-1, 1]) {
    sweep(
      k,
      0xb3c2cd,
      bevel.map(({ x, y, dx, dy, w, d }) => {
        const offset = 0.56 + 0.04 * sin(x * 43) + 0.025 * sin(x * 24);
        return [
          x - dx * offset,
          y - dy * offset,
          s * d * (0.64 / 0.54) * (1 - offset),
          w * 0.052,
          d * 0.087,
        ];
      }),
      5,
      0.72,
      false,
      { material: "steel" },
    );
  }
  // White-hot cutting edge and three temperatures across the spine.
  for (const [hue, offset, width, depth] of [
    [0xfff9dc, -0.988, 0.046, 0.17],
    [0xb72515, 0.89, 0.28, 1.2],
    [0xff6010, 1, 0.2, 1.32],
    [0xffed86, 1.09, 0.079, 1.13],
  ]) {
    sweep(
      k,
      hue,
      bevel.map(({ x, y, dx, dy, w, d }) => [
        x + dx * offset,
        y + dy * offset,
        0,
        w * width,
        d * depth,
      ]),
      6,
      2,
      false,
    );
  }
  const spine = (x: number) => {
    const i = bevel.findIndex((p) => p.x + p.dx >= x);
    if (i <= 0) {
      const p = i < 0 ? bevel.at(-1)! : bevel[0];
      return p.y + p.dy;
    }
    const a = bevel[i - 1],
      b = bevel[i],
      t = (x - a.x - a.dx) / (b.x + b.dx - a.x - a.dx);
    return (1 - t) * (a.y + a.dy) + t * (b.y + b.dy);
  };
  for (const [i, [x, len, h, bend]] of [
    [0.132, 0.13, 0.024, 0.6],
    [0.149, 0.217, 0.042, 1.1],
    [0.269, 0.126, 0.023, 0.8],
    [0.304, 0.235, 0.086, 1.33],
    [0.371, 0.145, 0.029, 0.63],
    [0.475, 0.196, 0.042, 0.63],
    [0.584, 0.224, 0.077, 1.24],
    [0.708, 0.134, 0.027, 1],
    [0.767, 0.171, 0.037, 0.72],
  ].entries()) {
    const root = secondaryJoint(k, "ember" + i, [x, spine(x), 0]);
    root.userData.ember = i + 1;
    const path: Section[] = flow(
      flow(
        [
          [0, -0.09, 0.37],
          [0.21, 0.06, 1],
          [0.41, 0.45 * bend, 0.83],
          [0.58, 0.32 * bend, 0.45],
          [0.74, 0.57, 0.54],
          [0.84, 0.91, 0.24],
          [1, 1, 0],
        ].map(([u, v, t]) => {
          const w = t * (0.004 + 0.19 * h);
          return [
            len * u,
            spine(x + len * u) - spine(x) + v * h,
            0.014 * sin(u * 6 + i) * u,
            w,
            0.81 * w,
          ];
        }),
      ),
    );

    // Secondary tongues share the foot of the flame, then curl away
    // under a second ember joint with an independent flicker phase.
    if (h > 0.035) {
      const [a, b, z] = path[8];
      const tip = secondaryJoint(root, "tongue" + i, [a, b, z]);
      tip.userData.ember = i + 10;
      for (const [color, w] of [
        [0xff4911, 0.009],
        [0xffd650, 0.005],
      ]) {
        const trail = flow([
          [0, 0, 0, w * 0.82],
          [len * 0.09, h * 0.34, 0.003, w],
          [len * 0.28, h * 0.57, 0.002, w * 0.57],
          [len * 0.33, h * 0.89, -0.001, w * 0.29],
          [len * 0.51, h * 1.02, -0.003, 0],
        ]);
        sweep(
          tip,
          color,
          trail.map(([x, y, z, r]) => [x, y - w, z, r, r * 0.73]),
          6,
          2,
          false,
        );
      }
    }
    for (const [hue, shift, radius] of [
      [0xe9380e, 0.08, 1],
      [0xff9618, -0.24, 0.85],
      [0xffde64, -0.49, 0.42],
    ]) {
      sweep(
        root,
        hue,
        path.map(([a, b, z, w]) => [
          a,
          b + w * shift,
          z,
          w * radius,
          w * (1 - shift),
        ]),
        5,
        2,
        false,
      );
    }
  }
  r.tip.position.set(0.955, 0.105, 0);
}

function shred(
  b: Bone,
  hue: number,
  x: number,
  y: number,
  z: number,
  len: number,
  width: number,
  side: number,
) {
  sweep(
    b,
    hue,
    flow([
      [x, y, z, width * 0.75],
      [x + side * 0.053, y - len * 0.24, z + 0.01, width],
      [x - side * 0.047, y - len * 0.52, z - 0.028, width * 0.96],
      [x - 0.037, y - len * 0.77, z, width * 0.71],
      [x + side * 0.039, y - len * 0.88, z + 0.04, width * 0.5],
      [x + side * 0.03 - 0.06, y - len, z, 0.001],
    ]),
    7,
    0.17,
  );
}
function robe(r: Rig, hue: number, edging: number) {
  surface(r.torso, {
    color: hue,
    material: materials.cloth,
    bone: r.hips,
    joints: [[0, 0.51, r.torso]],
    sides: 40,
    pleats: 8,
    amplitude: 0.039,
    sections: [
      [0, -0.065, 0, 0.097, 0.069],
      [0, 0.019, 0, 0.065, 0.051],
      [0, 0.081, 0, 0.074, 0.062],
      [0.005, 0.145, 0, 0.105, 0.078],
      [0, 0.179, 0, 0.114, 0.066],
      [0, 0.206, 0, 0.057, 0.044],
    ],
  });
  for (const s of [-1, 1])
    line(
      r.torso,
      edging,
      0.004,
      [
        [0, 0.201, 0.064 * s],
        [0.062, 0.158, 0.07 * s],
        [0.076, 0.122, 0.032 * s],
        [0.066, 0.075, -0.011 * s],
        [0.052, 0.024, -0.033 * s],
      ],
      0.6,
    );
  surface(r.hips, {
    color: hue,
    gloss: 0.09,
    material: materials.cloth,
    sides: 64,
    steps: 6,
    pleats: 11,
    amplitude: 0.099,
    joints: [[0.12, 1, r.tail]],
    sections: [
      [0, 0.047, 0, 0.082, 0.062],
      [0, -0.049, 0, 0.094, 0.076],
      [-0.008, -0.154, 0, 0.108, 0.094],
      [-0.058, -0.299, 0, 0.134, 0.124],
      [-0.13, -0.417, 0, 0.168, 0.151],
    ],
    sculpt(g) {
      const p = g.getAttribute("position"),
        c = g.getAttribute("color");
      for (let i = 0; i < p.count; i++) {
        const u = Math.max(0, -p.getY(i) / 0.49),
          a = Math.atan2(p.getZ(i), p.getX(i) + 0.13 * u);
        p.setY(i, p.getY(i) - u ** 5 * (0.021 + 0.034 * sin(7 * a)));
        if (u > 0.78)
          c.setXYZ(
            i,
            (edging >> 16) / 255,
            ((edging >> 8) & 255) / 255,
            (edging & 255) / 255,
          );
      }
      g.computeVertexNormals();
    },
  });
  for (const { a, e, h, s } of both(r)) {
    surface(a, {
      color: hue,
      bone: r.torso,
      joints: [
        [0, 0.45, a],
        [0.72, 1, e],
      ],
      pleats: 7,
      amplitude: 0.08,
      sides: 32,
      sections: [
        [0, 0.032, -s * 0.038, 0.031, 0.031],
        [0, 0.009, 0, 0.051, 0.054],
        [0, -0.061, 0, 0.053, 0.059],
        [-0.014, -0.118, 0, 0.066, 0.075],
        [-0.018, -0.162, 0, 0.081, 0.084],
      ],
    });
    trim(e, -0.004, 0.085, edging, 0.009, 0.5);
    shred(a, hue, 0, -0.102, 0.049 * s, 0.18, 0.042, s);
    surface(e, {
      color: midnight,
      joints: [[0.53, 1, h]],
      sections: [
        [0, 0.029, 0, 0.032, 0.033],
        [0, -0.046, 0, 0.03, 0.03],
        [0, -0.14, 0, 0.017, 0.017],
      ],
    });
    fingers(s === 1 ? r.weapon : h, ivory, s, false);
  }
}
function spirit(r: Rig) {
  robe(r, teal, 0x89e3bc);
  obi(r, crimson);
  const b = r.head;
  sweep(
    b,
    midnight,
    [
      [0, -0.161, 0, 0.05],
      [0, -0.114, 0, 0.08],
      [0.028, -0.019, 0, 0.119],
      [0, 0.082, 0, 0.115],
    ],
    10,
    0.06,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      frost,
      [
        [0.074, -0.004, s * 0.091, 0.003],
        [0.114, -0.026, s * 0.088, 0.017],
        [0.148, -0.041, s * 0.024, 0.008],
      ],
      7,
      2,
      false,
    );
    sweep(
      b,
      teal,
      [
        [0.095, -0.04, s * 0.087, 0.009],
        [0.116, -0.082, s * 0.047, 0.013],
        [0.114, -0.124, s * 0.028, 0.003],
      ],
      5,
      0.31,
      false,
    );
    for (let i = 0; i < 3; i++)
      shred(
        r.scarf,
        teal,
        -0.1 * i,
        0.003,
        s * 0.067,
        0.18 + i * 0.036,
        0.043,
        s,
      );
  }
  sweep(
    b,
    0xa27142,
    [
      [0, 0.085, 0, 0.283],
      [0, 0.122, 0, 0.233],
      [0, 0.203, 0, 0.107],
      [0, 0.235, 0, 0.023],
    ],
    22,
    0.29,
  );
  trim(b, 0.091, 0.286, bronze, 0.014);
  // Concentric reed weft beneath the radial bamboo ribs.
  for (let i = 0; i < 9; i++) {
    const d = 0.066 + i * 0.025;
    trim(
      b,
      0.254 - d * 0.59,
      d,
      i % 3 === 0 ? 0x40262c : 0xcc9259,
      0.004,
      0.11,
    );
  }
  for (const s of [-1, 1]) {
    sweep(
      b,
      0x124356,
      flow([
        [-0.104, 0.068, s * 0.072, 0.049],
        [-0.046, 0.02, s * 0.11, 0.045],
        [0.029, -0.041, s * 0.118, 0.038],
        [0.101, -0.095, s * 0.067, 0.024],
        [0.123, -0.119, 0, 0.014],
      ]),
      8,
      0.05,
      false,
      { material: "cloth" },
    );
    line(b, 0x62bdad, 0.005, [
      [-0.075, 0.04, s * 0.134],
      [0.023, -0.026, s * 0.149],
      [0.109, -0.073, s * 0.091],
      [0.135, -0.102, 0],
    ]);
    sweep(
      b,
      white,
      [
        [0.092, -0.014, s * 0.105, 0],
        [0.116, -0.025, s * 0.102, 0.006],
        [0.151, -0.04, s * 0.035, 0.001],
      ],
      6,
      2,
      false,
    );
    for (let i = 0; i < 2; i++) {
      const wisp = secondaryJoint(r.scarf, "tide" + i + s, [
        0,
        0.024,
        s * 0.099,
      ]);
      wisp.userData.flex = [i + 2, 0.64, s];
      const length = 0.29 + 0.137 * i;
      const trail = flow([
        [-0.046, 0, 0, 0.023],
        [-0.142, 0.066, s * 0.07, 0.04],
        [-length * 0.72, 0.048, s * 0.099, 0.028],
        [-length, 0.113 + i * 0.087, s * 0.11, 0.014],
        [-length + 0.028, 0.222 + i * 0.107, s * 0.117, 0],
      ]);
      sweep(wisp, teal, trail, 7, 0.2, false);
      sweep(
        wisp,
        emerald,
        trail.map(([x, y, z, w]) => [x, y + w * 0.32, z + w * 0.89, w * 0.19]),
        5,
        2,
        false,
      );
    }
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * PI) / 9;
    line(
      b,
      i % 2 ? bronze : midnight,
      0.003,
      [
        [0, 0.233, 0],
        [0.103 * cos(a), 0.206, 0.103 * sin(a)],
        [0.281 * cos(a), 0.091, 0.281 * sin(a)],
      ],
      0.07,
    );
    if (i % 3 === 1 && i !== 1) {
      const x = 0.226 * cos(a),
        z = 0.226 * sin(a);
      const paper = secondaryJoint(b, "ofuda" + i, [x, 0.097, z]);
      paper.userData.flex = [
        1 + (Math.floor(i / 3) % 3),
        0.97 + 0.23 * cos(a),
        Math.sign(z),
      ];
      const ink = secondaryJoint(paper, "seal" + i, [-x, -0.097, -z]);
      plate(
        ink,
        ivory,
        [
          [x - 0.033, 0.097, z],
          [x + 0.022, 0.097, z],
          [x - 0.004, -0.058, z + 0.028],
          [x - 0.054, -0.048, z + 0.025],
        ],
        0.009,
        0.13,
        true,
      );
      line(
        ink,
        scarlet,
        0.005,
        [
          [x - 0.008, 0.054, z + 0.012],
          [x + 0.006, 0.029, z + 0.021],
          [x - 0.03, 0.018, z + 0.022],
          [x - 0.009, -0.009, z + 0.028],
          [x - 0.026, -0.025, z + 0.029],
        ],
        0.24,
      );
    }
  }
  {
    const h = r.offHand;
    orb(h, emerald, [0.043, 0.091, 0], [0.053, 0.058, 0.053], 0.75, false);
    orb(h, white, [0.052, 0.102, 0.036], [0.024, 0.029, 0.025], 2, false);
    for (let i = 0; i < 3; i++)
      sweep(
        h,
        i ? emerald : white,
        [
          [0.052, 0.103, 0, 0.039],
          [0.016 + i * 0.022, 0.153, i * 0.012, 0.024],
          [0.041, 0.186 + i * 0.023, 0.016, 0.012],
          [0.023, 0.237 + i * 0.032, 0.012, 0.001],
        ],
        6,
        i ? 0.46 : 2,
        false,
      );
  }
  const k = r.weapon;
  sweep(
    k,
    midnight,
    [
      [-0.44, 0, 0, 0.008],
      [-0.404, 0, 0, 0.02],
      [0.38, 0, 0, 0.016],
      [0.424, 0, 0, 0.032],
    ],
    8,
    0.58,
  );
  for (const x of [-0.39, 0.121, 0.33, 0.422])
    sweep(
      k,
      gold,
      [
        [x - 0.013, 0, 0, 0.029],
        [x + 0.012, 0, 0, 0.028],
      ],
      8,
      0.94,
      false,
    );
  sweep(
    k,
    0x508998,
    [
      [0.412, 0, 0, 0.023],
      [0.515, 0.009, 0, 0.042, 0.016],
      [0.652, 0.03, 0, 0.053, 0.012],
      [0.749, 0.089, 0, 0.001],
    ],
    5,
    0.97,
  );
  line(
    k,
    frost,
    0.007,
    [
      [0.43, -0.02, 0],
      [0.531, -0.031, 0],
      [0.649, -0.018, 0],
      [0.749, 0.089, 0],
    ],
    2,
  );
  const lamp = secondaryJoint(k, "lantern", [0.329, 0, 0]);
  line(lamp, gold, 0.005, [
    [0, 0, 0],
    [0, -0.074, 0],
  ]);
  sweep(
    lamp,
    frost,
    [
      [0, -0.069, 0, 0.021],
      [0, -0.098, 0, 0.046],
      [0, -0.155, 0, 0.041],
      [0, -0.181, 0, 0.024],
    ],
    6,
    2,
  );
  for (const y of [-0.074, -0.177]) trim(lamp, y, 0.04, bronze, 0.013);
  for (const s of [-1, 1])
    line(lamp, teal, 0.004, [
      [0, -0.072, 0],
      [0.037 * s, -0.098, 0.024],
      [0.036 * s, -0.155, 0.023],
      [0, -0.183, 0],
    ]);
  r.tip.position.set(0.749, 0.089, 0);
}
// Blackwood and vermilion blossoms crown the mountain's old shrine maiden.
function thorn(r: Rig) {
  const wood = 0x57372e,
    moss = 0x326847,
    petal = 0xeb1644;
  robe(r, moss, gold);
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * PI) / 9;
    sweep(
      r.torso,
      i % 2 ? wood : 0x381f2a,
      [
        [0.141 * cos(a), -0.143, 0.136 * sin(a), 0.009],
        [0.113 * cos(a + 0.2), -0.014, 0.119 * sin(a + 0.2), 0.036],
        [0.086 * cos(a + 0.45), 0.07, 0.105 * sin(a + 0.45), 0.041],
        [0.122 * cos(a + 0.76), 0.161, 0.136 * sin(a + 0.76), 0.052],
        [
          0.116 * cos(a + 0.91),
          0.242 + 0.058 * sin(a),
          0.16 * sin(a + 0.91),
          0.003,
        ],
      ],
      5,
      0.18,
      false,
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.088 - i * 0.101,
      z = 0.107 - i * 0.09;
    stream(
      r.tail,
      "vine" + i,
      [
        [0, 0, z, 0.043],
        [-0.107, y, z, 0.041],
        [-0.236, y * 1.57, z + 0.028, 0.035],
        [-0.32, y * 1.99 - 0.052, z, 0.027],
        [-0.404, y * 2.35 - 0.07, z, 0.019],
        [-0.515, y * 2.51 - 0.051, z + 0.037, 0.011],
        [-0.61, y * 2.95 + 0.031, z, 0.001],
      ],
      wood,
      moss,
      0.82 + i * 0.29,
      true,
    );
  }
  const b = r.head;
  sweep(
    b,
    ivory,
    [
      [0.076, -0.016, 0, 0.041, 0.026],
      [0.053, 0.051, 0, 0.069, 0.059],
      [0.027, 0.128, 0, 0.096, 0.088],
      [-0.009, 0.211, 0, 0.066, 0.081],
    ],
    8,
    0.39,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      0x30122f,
      [
        [0.044, 0.132, s * 0.086, 0.002],
        [0.092, 0.1, s * 0.068, 0.018],
        [0.127, 0.085, s * 0.023, 0.008],
      ],
      6,
      0.19,
      false,
    );
    sweep(
      b,
      0xff2b6a,
      [
        [0.063, 0.117, s * 0.088, 0.001],
        [0.102, 0.099, s * 0.074, 0.009],
        [0.13, 0.088, s * 0.029, 0.003],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      0xffebca,
      [
        [0.102, 0.105, 0, 0.011],
        [0.127, 0.07, 0, 0.012],
        [0.14, 0.064, 0, 0.006],
      ],
      6,
      0.27,
      false,
      { material: "mask" },
    );
    line(b, 0x721634, 0.004, [
      [0.102, 0.04, s * 0.039],
      [0.119, 0.035, s * 0.019],
      [0.124, 0.036, 0],
    ]);
    line(b, 0x773754, 0.0025, [
      [0.086, 0.113, s * 0.078],
      [0.072, 0.149, s * 0.084],
      [0.077, 0.161, s * 0.073],
      [0.039, 0.19, s * 0.075],
    ]);
    for (let i = 0; i < 3; i++) {
      const x = -0.016 - i * 0.047;
      sweep(
        b,
        i === 0 ? 0x522744 : 0x25132e,
        flow([
          [x + 0.059, 0.209, s * 0.043, 0.032],
          [x + 0.049, 0.167, s * 0.086, 0.029],
          [x + 0.004, 0.112, s * 0.1, 0.019],
          [x - 0.028, 0.008, s * 0.101, 0.014],
          [x + 0.017, -0.112, s * 0.136, 0],
        ]),
        7,
        0.14,
        false,
        { material: "hair" },
      );
    }
    line(b, crimson, 0.005, [
      [0.099, 0.082, s * 0.061],
      [0.095, 0.048, s * 0.046],
      [0.084, 0.038, s * 0.036],
    ]);
    line(b, crimson, 0.004, [
      [0.074, 0.059, s * 0.058],
      [0.082, 0.039, s * 0.04],
    ]);
    for (let i = 0; i < 4; i++) {
      const z = (0.01 + 0.028 * i) * s,
        x = -0.155 + i * 0.04;
      shred(
        r.hair,
        i % 2 ? 0x5f254b : 0x251a32,
        x,
        0.062,
        z,
        0.419 - i * 0.035,
        0.054,
        s,
      );
    }
    for (let i = 0; i < 2; i++) {
      const x = i * 0.141 + (s < 0 ? -0.087 : 0);
      if (s < 0 && i === 1) continue;
      sweep(
        b,
        wood,
        [
          [0.004, 0.178, 0.043 * s, 0.036],
          [-0.017 + x, 0.24, 0.136 * s, 0.036],
          [-0.051 + x, 0.289, 0.166 * s, 0.026],
          [-0.103 + x, 0.321, 0.18 * s, 0.023],
          [-0.122 + x, 0.41, 0.202 * s, 0.017],
          [-0.084 + x, 0.472, 0.241 * s, 0.002],
        ],
        8,
        0.19,
      );
      sweep(
        b,
        wood,
        [
          [-0.032 + x, 0.302, 0.166 * s, 0.024],
          [-0.008 + x, 0.367, 0.204 * s, 0.018],
          [-0.03 + x, 0.422, 0.207 * s, 0],
        ],
        6,
      );
      sweep(
        b,
        wood,
        [
          [-0.09 + x, 0.318, 0.184 * s, 0.024],
          [-0.184 + x, 0.37, 0.185 * s, 0.018],
          [-0.24 + x, 0.447, 0.178 * s, 0.001],
        ],
        6,
      );
      if (s === 1) {
        rosette(b, -0.162 + x, 0.365, 0.226, 0.047, petal);
        rosette(b, -0.221 + x, 0.428, 0.209, 0.028, 0xff7399);
        rosette(b, -0.043 + x, 0.225, 0.181, 0.031, 0xf75384);
        line(
          b,
          bronze,
          0.006,
          [
            [0.036 + x, 0.237, 0.168],
            [-0.051 + x, 0.301, 0.193],
            [-0.088 + x, 0.371, 0.208],
            [-0.143 + x, 0.387, 0.191],
          ],
          0.71,
        );
        rosette(b, -0.056 + x, 0.289, 0.21, 0.032, ivory);
        rosette(b, -0.092 + x, 0.403, 0.239, 0.03, petal);
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.38;
      const x = -0.37 * cos(a),
        y = 0.12 + 0.4 * sin(a);
      sweep(
        r.scarf,
        moss,
        [
          [-0.014, 0.016, s * 0.071, 0.051],
          [x * 0.57, y * 0.43, s * 0.16, 0.042],
          [x, y, s * 0.194, 0.001],
        ],
        7,
        0.33,
      );
      line(
        r.scarf,
        gold,
        0.005,
        [
          [-0.014, 0.016, s * 0.071],
          [x * 0.57, y * 0.43, s * 0.209],
          [x, y, s * 0.195],
        ],
        0.62,
      );
    }
  }
  const k = r.weapon;
  sweep(
    k,
    wood,
    [
      [-0.184, 0, 0, 0.008],
      [0.021, 0, 0, 0.021],
      [0.24, -0.022, 0, 0.02],
      [0.467, 0.003, 0, 0.05],
      [0.521, 0.058, 0, 0.018],
    ],
    7,
    0.32,
  );
  sweep(
    k,
    moss,
    [
      [0.349, 0, 0, 0.033],
      [0.47, -0.025, 0, 0.059],
      [0.46, -0.145, 0, 0.041],
      [0.39, -0.246, 0, 0.025],
      [0.284, -0.298, 0, 0.001],
    ],
    7,
    0.6,
  );
  sweep(
    k,
    petal,
    [
      [0.33, 0.018, 0.034, 0.014],
      [0.409, -0.05, 0.054, 0.013],
      [0.404, -0.136, 0.034, 0.009],
      [0.361, -0.222, 0.022, 0.006],
      [0.284, -0.298, 0, 0.001],
    ],
    6,
    2,
    false,
  );
  for (let i = 0; i < 5; i++) {
    const x = 0.129 + i * 0.07;
    sweep(
      k,
      gold,
      [
        [x, -0.014, 0, 0.016],
        [x + 0.021, 0.044, 0, 0.01],
        [x + 0.01, 0.068, 0, 0.001],
      ],
      6,
      0.52,
    );
  }
  rosette(k, 0.456, -0.044, 0.05, 0.059, petal);
  sweep(
    k,
    wood,
    [
      [0.431, 0, 0, 0.039],
      [0.507, 0.046, 0, 0.042],
      [0.594, 0.041, 0, 0.031],
      [0.684, -0.026, 0, 0.001],
    ],
    5,
    0.54,
  );
  line(
    k,
    petal,
    0.006,
    [
      [0.507, 0.013, 0.018],
      [0.59, 0.014, 0.016],
      [0.684, -0.026, 0],
    ],
    2,
  );
  r.tip.position.set(0.684, -0.026, 0);
}
function ronin(r: Rig) {
  const blue = 0x1a2045,
    silver = 0xb5bada;
  legArmor(r, blue, silver, false);
  arms(r, midnight, blue, silver, false);
  cuirass(r, blue, silver, lilac);
  obi(r, 0x5048aa);
  const b = r.head;
  sweep(
    b,
    midnight,
    [
      [0.021, -0.032, 0, 0.049],
      [0.016, 0.09, 0, 0.096, 0.092],
      [0, 0.173, 0, 0.082],
    ],
    8,
  );
  // Steep ridged kabuto above a narrow slit and high indigo cowl.
  sweep(
    b,
    blue,
    [
      [0, 0.127, 0, 0.189, 0.172],
      [-0.027, 0.172, 0, 0.164, 0.157],
      [-0.054, 0.226, 0, 0.105, 0.107],
      [-0.096, 0.351, 0, 0.027, 0.032],
      [-0.126, 0.397, 0, 0],
    ],
    10,
    0.66,
    true,
    { creaseCaps: true },
  );
  for (const s of [-1, 1]) {
    const brow: Point[] = [
      [0.202, 0.106, 0],
      [0.073, 0.177, s * 0.161],
      [-0.096, 0.169, s * 0.175],
      [-0.204, 0.083, s * 0.135],
      [-0.094, 0.116, s * 0.16],
      [0.043, 0.134, s * 0.154],
    ];
    plate(b, blue, brow, 0.019, 0.69, false, 0.007);
    line(b, silver, 0.006, brow.slice(3).concat([brow[0]]), 0.93);
    line(
      b,
      steel,
      0.012,
      [
        [0.187, 0.115, 0],
        [0.097, 0.189, s * 0.061],
        [-0.038, 0.284, s * 0.046],
        [-0.123, 0.39, 0],
      ],
      0.84,
    );
    sweep(
      b,
      midnight,
      [
        [0.021, 0.088, s * 0.083, 0.041],
        [0.052, 0.041, s * 0.104, 0.046],
        [0.087, -0.043, s * 0.074, 0.029],
      ],
      6,
      0.76,
    );
    sweep(
      b,
      0xd599ff,
      [
        [0.069, 0.116, s * 0.126, 0],
        [0.111, 0.094, s * 0.101, 0.013],
        [0.153, 0.079, s * 0.038, 0.003],
      ],
      6,
      2,
      false,
    );
    line(
      b,
      silver,
      0.005,
      [
        [0.063, 0.081, s * 0.141],
        [0.098, 0.016, s * 0.108],
        [0.103, -0.027, s * 0.081],
      ],
      0.78,
    );
    for (let i = 0; i < 3; i++) {
      const d = 0.025 * i;
      sweep(
        b,
        i === 1 ? 0x57346e : blue,
        [
          [0.142, 0.019 - d, 0, 0.019],
          [0.068, 0.024 - d, s * 0.101, 0.023],
          [-0.022, 0.051 - d, s * 0.149, 0.029],
          [-0.175, 0.069 - d, s * 0.119, 0.031],
        ],
        9,
        0.05,
        false,
      );
    }
    if (s === 1)
      for (let i = 0; i < 2; i++)
        rosette(
          r.arm,
          -0.031 + i * 0.039,
          -0.012 - i * 0.042,
          0.109 - i * 0.009,
          0.023,
          silver,
        );
  }
  const k = r.weapon;

  surface(k, {
    color: midnight,
    sections: [
      [-0.133, 0, 0, 0.015, 0.015],
      [0.083, 0, 0, 0.016, 0.016],
    ],
  });
  surface(k, {
    color: silver,
    material: materials.steel,
    gloss: 0.9,
    steps: 1,
    sections: [
      [0.068, 0, 0, 0.043, 0.043],
      [0.078, 0, 0, 0.043, 0.043],
    ],
  });
  surface(k, {
    shape: "addBlade",
    color: silver,
    sections: [
      [0.077, 0, 0, 0.019, 0.006],
      [0.34, -0.002, 0, 0.018, 0.005],
      [0.64, 0.014, 0, 0.016, 0.005],
      [0.766, 0.028, 0, 0.013, 0.004],
      [0.835, 0.057, 0, 0.0004, 0.0003],
    ],
  });
  sweep(
    k,
    violet,
    [
      [0.084, 0.018, 0, 0.019],
      [0.34, 0.01, 0, 0.024],
      [0.64, 0.025, 0, 0.018],
      [0.766, 0.036, 0, 0.017],
      [0.83, 0.061, 0, 0.002],
    ],
    6,
    0.6,
  );
  line(
    k,
    lilac,
    0.007,
    [
      [0.096, 0.014, 0.017],
      [0.34, 0.008, 0.022],
      [0.64, 0.022, 0.018],
      [0.77, 0.031, 0.018],
      [0.835, 0.054, 0.002],
    ],
    2,
  );
  r.tip.position.set(0.835, 0.057, 0);
  sweep(
    r.hips,
    blue,
    [
      [-0.538, 0.033, -0.094, 0.012],
      [-0.39, 0, -0.134, 0.022],
      [0.084, 0.015, -0.126, 0.021],
      [0.196, 0.057, -0.126, 0.011],
    ],
    6,
    0.68,
  );
}
function bell(r: Rig) {
  const copper = 0xb2632b,
    skin = 0x476c69;
  const b = r.head;
  legArmor(r, copper, bronze, true);
  arms(r, skin, copper, gold, true);
  const core = r.torso;
  for (const s of [-1, 1])
    line(
      core,
      fire,
      0.009,
      [
        [0.119, 0.176, s * 0.129],
        [0.166, 0.125, s * 0.113],
        [0.179, 0.067, s * 0.119],
        [0.136, 0.043, s * 0.173],
        [0.154, -0.011, s * 0.168],
        [0.171, -0.06, s * 0.198],
      ],
      2,
    );
  sweep(
    core,
    0xff8c18,
    [
      [0, -0.045, 0, 0.13],
      [0, 0.034, 0, 0.18],
      [0, 0.182, 0, 0.151],
      [0, 0.229, 0, 0.098],
    ],
    12,
    2,
    false,
  );
  // Bell segments are split at the lip, revealing a recessed furnace.
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const shell: Section[] = [];
    for (const [y, radius, offset] of [
      [-0.066, 0.195, 0],
      [-0.014, 0.184, 0.042],
      [0.061, 0.174, -0.014],
      [0.104, 0.15, 0.043],
      [0.207, 0.137, 0],
    ]) {
      shell.push([
        radius * cos(a + offset),
        y,
        radius * sin(a + offset),
        radius * 0.272,
        radius * 0.274,
      ]);
    }
    sweep(core, i % 3 ? copper : 0x73503b, shell, 6, 0.79, false, {
      creaseCaps: true,
    });
  }
  for (const [y, d] of [
    [-0.059, 0.26],
    [-0.031, 0.243],
    [0.113, 0.196],
    [0.186, 0.181],
  ])
    trim(core, y, d, bronze, 0.021);
  for (const { e, s } of both(r)) {
    sweep(
      e,
      steel,
      [
        [0, 0.039, 0, 0.059],
        [0, -0.019, 0, 0.103],
        [0, -0.09, 0, 0.093],
        [0, -0.151, 0, 0.063],
      ],
      8,
      0.85,
    );
    for (let i = 0; i < 5; i++) {
      const y = -0.004 - 0.031 * i;
      const path: Point[] = [];
      for (let j = 0; j <= 10; j++) {
        const a = (j * PI) / 5;
        path.push([
          0.022 * cos(a) * (i % 2 ? 0.45 : 1),
          y + 0.031 * sin(a),
          s * (0.099 - i * 0.006 + (i % 2 ? 0.018 * cos(a) : 0)),
        ]);
      }
      line(e, i % 2 ? 0x898383 : bronze, 0.009, path, 0.94);
    }
  }
  sweep(
    b,
    copper,
    [
      [0, -0.039, 0, 0.177],
      [0, 0.029, 0, 0.131],
      [0, 0.148, 0, 0.123],
      [0, 0.211, 0, 0.1],
      [0, 0.257, 0, 0.046],
    ],
    12,
    0.6,
  );
  for (const [y, w] of [
    [-0.021, 0.178],
    [0.02, 0.145],
    [0.125, 0.136],
    [0.163, 0.129],
    [0.21, 0.111],
  ])
    trim(b, y, w, gold, 0.014);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const d = i % 2 ? 0xe34d14 : midnight;
    const px = cos(a),
      pz = sin(a);
    sweep(
      b,
      d,
      [
        [0.133 * px, 0.028, 0.133 * pz, 0.007],
        [0.13 * px, 0.073, 0.13 * pz, 0.017],
        [0.127 * px, 0.113, 0.127 * pz, 0.008],
      ],
      6,
      i % 2 ? 2 : 0.36,
      false,
    );
  }
  line(
    b,
    bronze,
    0.022,
    [
      [-0.052, 0.221, 0],
      [-0.057, 0.291, 0],
      [0, 0.327, 0],
      [0.056, 0.297, 0],
      [0.047, 0.227, 0],
    ],
    0.89,
  );
  line(
    b,
    fire,
    0.006,
    [
      [0.034, 0.21, 0.099],
      [0.059, 0.146, 0.118],
      [0.017, 0.123, 0.14],
      [0.046, 0.062, 0.126],
      [0.016, 0.021, 0.142],
      [0.026, -0.029, 0.179],
    ],
    2,
  );
  // Recessed furnace slits between cast ribs, engraved cap and prayer rope.
  for (let i = 0; i < 14; i++) {
    const a = (i * PI) / 7,
      x = cos(a),
      z = sin(a);
    sweep(
      b,
      0x643226,
      [
        [x * 0.143, 0.022, z * 0.143, 0.021],
        [x * 0.134, 0.082, z * 0.134, 0.021],
        [x * 0.136, 0.13, z * 0.136, 0.017],
      ],
      6,
      0.69,
      false,
    );
    sweep(
      b,
      0xff8a19,
      [
        [x * 0.161, 0.029, z * 0.161, 0.009],
        [x * 0.154, 0.069, z * 0.154, 0.012],
        [x * 0.152, 0.118, z * 0.152, 0.001],
      ],
      6,
      2,
      false,
    );
    orb(
      b,
      gold,
      [x * 0.13, 0.163, z * 0.13],
      [0.006, 0.007, 0.006],
      0.86,
      false,
    );
    orb(
      core,
      i % 2 ? bronze : 0x915126,
      [x * 0.184, 0.16 - 0.038 * x, z * 0.19],
      [0.034, 0.035, 0.034],
      0.73,
      false,
    );
  }
  for (const s of [-1, 1]) {
    line(
      core,
      gold,
      0.017,
      [
        [0.084, 0.219, s * 0.147],
        [0.174, 0.146, s * 0.122],
        [0.208, 0.093, s * 0.061],
        [0.209, 0.067, 0],
      ],
      0.48,
    );
    line(
      core,
      bronze,
      0.013,
      [
        [0.071, 0.21, s * 0.153],
        [0.18, 0.128, s * 0.129],
        [0.2, 0.095, s * 0.053],
        [0.221, 0.048, 0],
      ],
      0.34,
    );
  }
  const k = r.weapon;
  sweep(
    k,
    bronze,
    [
      [-0.14, 0, 0, 0.033],
      [0.28, 0, 0, 0.026],
      [0.36, 0, 0, 0.07],
    ],
    9,
    0.4,
  );
  sweep(
    k,
    copper,
    [
      [0.309, 0, 0, 0.046],
      [0.367, 0, 0, 0.119],
      [0.538, 0, 0, 0.13],
      [0.607, 0, 0, 0.169],
      [0.63, 0, 0, 0.171],
    ],
    14,
    0.8,
  );
  sweep(
    k,
    midnight,
    [
      [0.631, 0, 0, 0.16],
      [0.633, 0, 0, 0.153],
    ],
    12,
    0.44,
    false,
  );
  sweep(
    k,
    gold,
    [
      [0.634, 0, 0, 0.121],
      [0.658, 0, 0, 0.092],
      [0.667, 0, 0, 0.076],
    ],
    8,
    0.94,
    false,
    { creaseCaps: true },
  );
  for (const [x, w] of [
    [0.337, 0.095],
    [0.412, 0.132],
    [0.539, 0.145],
    [0.611, 0.175],
  ])
    sweep(
      k,
      gold,
      [
        [x - 0.012, 0, 0, w],
        [x + 0.008, 0, 0, w],
      ],
      12,
      1,
      false,
    );
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const y = 0.13 * cos(a),
      z = 0.13 * sin(a);
    sweep(
      k,
      i % 2 ? midnight : fire,
      [
        [0.429, y, z, 0.012],
        [0.472, y, z, 0.021],
        [0.517, y, z, 0.009],
      ],
      7,
      i % 2 ? 0.6 : 2,
      false,
    );
  }
  r.tip.position.set(0.667, 0, 0);
}
// Ice plates follow the entire spine. The great leading wing claw and all
// fingers are on a separate socket from the neck and the coiling tail.
function wyrm(r: Rig) {
  const scale = 0x1d586e,
    ice = 0xa8ebff,
    deep = 0x223451;
  const body = r.torso;

  surface(body, {
    color: scale,
    material: materials.lacquer,
    gloss: 0.44,
    bevel: 0.25,
    bone: r.hips,
    joints: [
      [0.02, 0.42, body],
      [0.6, 0.97, r.head],
    ],
    sides: 24,
    steps: 5,
    sections: [
      [-0.169, -0.113, 0, 0.105, 0.099],
      [-0.077, -0.074, 0, 0.138, 0.13],
      [0.022, -0.019, 0, 0.166, 0.147],
      [0.064, 0.081, 0, 0.14, 0.131],
      [0.053, 0.168, 0, 0.111, 0.113],
      [0.049, 0.222, 0, 0.096, 0.103],
      [0.07, 0.279, 0, 0.084, 0.083],
      [0.117, 0.359, 0, 0.065, 0.057],
    ],
  });
  sweep(
    body,
    ice,
    [
      [0.008, -0.082, 0, 0.053, 0.103],
      [0.146, -0.014, 0, 0.059, 0.113],
      [0.196, 0.114, 0, 0.043, 0.099],
      [0.147, 0.187, 0, 0.044, 0.087],
      [0.125, 0.253, 0, 0.041, 0.076],
    ],
    10,
    0.6,
  );
  for (let i = 0; i < 7; i++) {
    const t = i / 6,
      x = 0.192 - 0.074 * cos(PI * 2 * t);
    sweep(
      body,
      deep,
      [
        [x - 0.021, t * 0.264 - 0.018, 0.083, 0.006],
        [x + 0.015, t * 0.264 - 0.022, 0, 0.011],
        [x - 0.021, t * 0.264 - 0.018, -0.083, 0.006],
      ],
      5,
      0.53,
      false,
    );
    sweep(
      body,
      ice,
      [
        [-0.094, 0.018 + i * 0.032, 0, 0.047],
        [-0.154, 0.021 + i * 0.04, 0, 0.033],
        [-0.201, 0.058 + i * 0.045, 0, 0.001],
      ],
      5,
      0.69,
    );
  }
  sweep(
    r.hips,
    scale,
    [
      [0.05, 0.07, 0, 0.122],
      [-0.035, -0.022, 0, 0.161],
      [-0.134, -0.047, 0, 0.14],
      [-0.217, 0.009, 0, 0.074],
    ],
    10,
    0.46,
  );
  r.tail.position.set(-0.117, -0.043, 0);
  const spine: Section[] = [
    [0, 0, 0, 0.156],
    [-0.12, -0.094, 0, 0.132],
    [-0.256, -0.139, 0.017, 0.112],
    [-0.39, -0.104, 0.053, 0.094],
    [-0.5, -0.018, 0.072, 0.071],
    [-0.608, 0.125, 0.02, 0.054],
    [-0.726, 0.156, 0.01, 0.037],
  ];
  const end = stream(r.tail, "spine", spine, scale, frost, 0.69);
  let joint = r.tail;
  for (let i = 0; i < 6; i++) {
    const [x, y, z, w] = spine[i],
      [ox, oy, oz] = spine[i - (i % 2)];
    const a = x - ox,
      b = y - oy,
      c = z - oz;
    for (const s of [-1, 1]) {
      sweep(
        joint,
        ice,
        [
          [a + 0.027, b, c + s * w * 0.47, w * 0.46],
          [a - 0.031, b + 0.039, c + s * w * 0.84, w * 0.39],
          [a - 0.127, b + w * 1.32, c + s * w * 1.09, 0.001],
        ],
        5,
        0.89,
      );
      sweep(
        joint,
        deep,
        [
          [a + 0.044, b - 0.019, c + s * w * 0.81, w * 0.38],
          [a, b - 0.036, c + s * w, w * 0.35],
          [a - 0.104, b + 0.009, c + s * w, 0.001],
        ],
        5,
        0.64,
        false,
      );
    }
    if (i % 2) joint = joint.children[0] as Bone;
  }
  sweep(
    end,
    ice,
    [
      [0.021, 0, 0, 0.032],
      [-0.059, 0.026, 0, 0.079, 0.028],
      [-0.114, 0.018, 0, 0.051, 0.022],
      [-0.209, -0.014, 0, 0.001],
    ],
    5,
    0.97,
  );
  line(
    end,
    frost,
    0.006,
    [
      [0, 0, 0.032],
      [-0.081, 0.021, 0.034],
      [-0.204, -0.013, 0],
    ],
    2,
  );
  const b = r.head;
  sweep(
    b,
    deep,
    [
      [-0.063, 0.121, 0, 0.101],
      [0.033, 0.108, 0, 0.143],
      [0.146, 0.081, 0, 0.111],
      [0.266, 0.034, 0, 0.043, 0.063],
      [0.34, 0.041, 0, 0.025, 0.053],
    ],
    10,
    0.47,
  );
  const jaw = secondaryJoint(b, "mandible", [0, 0, 0]);
  sweep(
    jaw,
    0x19304c,
    [
      [0.076, 0.03, 0, 0.033, 0.084],
      [0.18, -0.042, 0, 0.038, 0.084],
      [0.294, -0.109, 0, 0.018, 0.052],
    ],
    9,
    0.32,
    false,
  );
  sweep(
    jaw,
    frost,
    [
      [0.089, 0.023, 0, 0.022],
      [0.166, -0.009, 0, 0.009, 0.056],
      [0.27, -0.089, 0, 0.003, 0.029],
    ],
    7,
    2,
    false,
  );
  sweep(
    jaw,
    scale,
    [
      [0.027, 0.013, 0, 0.08],
      [0.159, -0.036, 0, 0.046, 0.081],
      [0.247, -0.107, 0, 0.035, 0.054],
      [0.297, -0.13, 0, 0.014, 0.04],
    ],
    8,
    0.46,
  );
  sweep(
    b,
    ice,
    [
      [0.034, 0.149, 0, 0.07],
      [0.158, 0.106, 0, 0.08],
      [0.288, 0.059, 0, 0.035, 0.068],
      [0.336, 0.082, 0, 0.014, 0.036],
    ],
    7,
    0.6,
  );
  for (const { a, s, t, k, f } of both(r)) {
    // Interleaved cheek scales and a hard orbital shelf.
    for (let i = 0; i < 4; i++) {
      const x = 0.18 - 0.048 * i,
        y = 0.06 + 0.024 * i,
        z = s * (0.11 + 0.014 * i);
      const tip: Point = [
        x - 0.19 - 0.026 * i,
        y + 0.086 + 0.037 * i,
        z + s * 0.028,
      ];
      plate(
        b,
        i % 2 ? 0x447dac : ice,
        [
          [x, y, z],
          [x - 0.071, y + 0.017, z + s * 0.036],
          tip,
          [x - 0.038, y + 0.055, z + s * 0.017],
        ],
        0.022,
        0.74,
        false,
        0.007,
      );
      line(
        b,
        white,
        0.003,
        [[x, y, z], [x - 0.08, y + 0.038, z + s * 0.039], tip],
        0.9,
      );
    }
    sweep(
      b,
      deep,
      [
        [0.047, 0.153, s * 0.16, 0.012],
        [0.123, 0.102, s * 0.15, 0.029],
        [0.19, 0.064, s * 0.103, 0.009],
      ],
      7,
      0.72,
      false,
    );
    sweep(
      b,
      frost,
      [
        [0.061, 0.136, s * 0.177, 0],
        [0.124, 0.103, s * 0.175, 0.014],
        [0.181, 0.077, s * 0.126, 0.002],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      white,
      [
        [0.096, 0.117, s * 0.179, 0],
        [0.123, 0.103, s * 0.185, 0.007],
        [0.164, 0.088, s * 0.152, 0],
      ],
      5,
      2,
      false,
    );
    for (let j = 0; j < 4; j++) {
      const x = 0.177 + 0.034 * j,
        y = -0.034 - 0.024 * j,
        z = s * (0.078 - j * 0.007);
      sweep(
        jaw,
        white,
        flow([
          [x, y, z, 0.012],
          [x + 0.017, y + 0.019, z, 0.009],
          [x + 0.015, y + 0.046 + 0.009 * cos(j * 3), z, 0],
        ]),
        6,
        0.48,
        false,
        { material: "bone" },
      );
    }
    orb(b, deep, [0.314, 0.068, s * 0.054], [0.018, 0.008, 0.006], 0.42, false);

    for (let i = 0; i < 6; i++) {
      const x = i * 0.025 + 0.16,
        y = 0.033 - 0.008 * i;
      sweep(
        b,
        white,
        [
          [x, y, s * (0.08 - 0.007 * i), 0.017],
          [
            x + 0.003,
            y - (i % 2 ? 0.035 : 0.068),
            s * (0.077 - 0.007 * i),
            0.001,
          ],
        ],
        6,
        0.7,
        false,
      );
      if (i % 2)
        sweep(
          jaw,
          white,
          [
            [x, -0.048 - 0.012 * i, 0.068 * s, 0.012],
            [x + 0.02, -0.017 - 0.01 * i, 0.068 * s, 0],
          ],
          5,
          0.73,
          false,
        );
    }
    sweep(
      b,
      frost,
      [
        [0.051, 0.124, 0.146 * s, 0.005],
        [0.109, 0.096, 0.133 * s, 0.023],
        [0.172, 0.066, 0.088 * s, 0.006],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      ice,
      [
        [0.156, 0.104, 0.086 * s, 0.029],
        [0.05, 0.165, 0.129 * s, 0.047],
        [-0.088, 0.228, 0.13 * s, 0.041],
        [-0.206, 0.305, 0.191 * s, 0.024],
        [-0.244, 0.411, 0.213 * s, 0.002],
      ],
      6,
      0.9,
    );
    for (let i = 0; i < 4; i++) {
      const h = 0.012 + i * 0.038;
      sweep(
        b,
        i % 2 ? 0x5fb9d6 : ice,
        [
          [0.072, h, 0.09 * s, 0.048],
          [-0.057, h + 0.012, 0.144 * s, 0.046],
          [-0.196, h * 1.78 - 0.051, 0.143 * s, 0.001],
        ],
        5,
        0.51,
      );
    }
    line(
      b,
      frost,
      0.006,
      [
        [0.291, 0.042, 0.052 * s],
        [0.289, -0.091, 0.079 * s],
        [0.198, -0.201, 0.123 * s],
        [0.06, -0.215, 0.154 * s],
        [-0.077, -0.146, 0.137 * s],
      ],
      2,
    );
    for (let i = 0; i < 4; i++) {
      const x = 0.046 - 0.031 * i,
        y = 0.061 - 0.066 * i;
      sweep(
        body,
        deep,
        [
          [x + 0.035, y + 0.049, 0.119 * s, 0.031],
          [x, y + 0.016, 0.171 * s, 0.044],
          [x - 0.055, y - 0.009, 0.18 * s, 0.037],
          [x - 0.096, y + 0.021, 0.17 * s, 0.001],
        ],
        6,
        0.64,
      );
      line(
        body,
        ice,
        0.006,
        [
          [x + 0.016, y + 0.047, 0.153 * s],
          [x + 0.003, y + 0.014, 0.215 * s],
          [x - 0.032, y, 0.216 * s],
          [x - 0.081, y + 0.017, 0.183 * s],
        ],
        0.86,
      );
    }
    // Cut scallops between the wing fingers, then place an icy ridge on
    // each rib to catch the key light under the overhand flap.
    const thumb: Point = [-0.199, 0.203, s * 0.286];
    const hinge = secondaryJoint(a, "wrist" + s, thumb);
    hinge.userData.flex = [2, 0.54, s];
    hinge.userData.wing = s;
    const wing = secondaryJoint(hinge, "fan" + s, [
      -thumb[0],
      -thumb[1],
      -thumb[2],
    ]);
    const fan: Point[] = [
      [-0.374, 0.332, 0.443 * s],
      [-0.624, 0.247, 0.631 * s],
      [-0.721, 0.045, 0.769 * s],
      [-0.611, -0.153, 0.604 * s],
      [-0.422, -0.264, 0.382 * s],
      [-0.101, -0.179, 0.114 * s],
    ];
    const socket: Point = [0.031, -0.03, 0];
    for (let i = 0; i < fan.length; i++) {
      const end = fan[i];
      if (i) {
        const start = fan[i - 1];
        const middle: Point = [
          (start[0] + end[0]) * 0.43,
          (start[1] + end[1]) * 0.37 + 0.046,
          (start[2] + end[2]) * 0.478,
        ];
        plate(
          wing,
          i % 2 ? 0x407891 : 0x488ea5,
          [thumb, start, middle],
          0.009,
          0.29,
        );
        plate(
          wing,
          i % 2 ? 0x306179 : 0x38628b,
          [thumb, middle, end],
          0.009,
          0.31,
        );
        line(wing, frost, 0.004, [start, middle, end], 2);
      }
      sweep(
        wing,
        deep,
        [
          [...thumb, 0.033],
          [
            (thumb[0] + end[0]) * 0.5,
            (thumb[1] + end[1]) * 0.5 + 0.036,
            (thumb[2] + end[2]) * 0.5,
            0.02,
          ],
          [...end, 0.004],
        ],
        7,
        0.69,
      );
      if (i < 4)
        sweep(
          wing,
          ice,
          [
            [...end, 0.018],
            [end[0] - 0.033, end[1] + 0.089, end[2] + 0.037 * s, 0.001],
          ],
          6,
          0.7,
        );
    }
    plate(wing, 0x28657c, [socket, thumb, fan[5]], 0.012, 0.19);
    sweep(
      a,
      scale,
      [
        [...socket, 0.07],
        [-0.129, 0.031, s * 0.092, 0.05],
        [...thumb, 0.043],
        [-0.126, 0.303, s * 0.329, 0.012],
      ],
      7,
      0.52,
    );
    sweep(
      a,
      ice,
      [
        [...thumb, 0.038],
        [-0.162, 0.316, s * 0.29, 0.017],
        [-0.067, 0.353, s * 0.29, 0.001],
      ],
      6,
      0.58,
    );
    sweep(
      t,
      scale,
      [
        [0, 0.017, 0, 0.084],
        [0.069, -0.086, 0.067 * s, 0.074],
        [0, -0.229, 0.012 * s, 0.048],
      ],
      9,
      0.31,
    );
    sweep(
      k,
      deep,
      [
        [0, 0.029, 0, 0.053],
        [-0.02, -0.053, 0, 0.048],
        [0, -0.159, 0, 0.029],
        [0.023, -0.185, 0, 0.047],
      ],
      8,
      0.29,
    );
    for (let j = -1; j <= 1; j++) {
      sweep(
        f,
        ice,
        [
          [0, 0, 0, 0.039],
          [0.062, -0.009, j * 0.032, 0.022],
          [0.087, -0.069, j * 0.04, 0.001],
        ],
        6,
        0.82,
      );
    }
  }
  // The breath effect begins at the open maw rather than either wing.
  b.add(r.tip);
  r.tip.position.set(0.31, -0.046, 0);
}
function twins(r: Rig) {
  const pale = 0xc6b3a0,
    black = 0x241a35;
  legArmor(r, black, pale, false);
  cuirass(r, black, gold, scarlet);
  for (const { a, e, h, s } of both(r)) {
    a.position.z = 0.126 * s;
    const hue = s === 1 ? 0x382783 : scarlet;
    surface(a, {
      color: hue,
      gloss: 0.16,
      material: materials.cloth,
      sides: 40,
      steps: 4,
      pleats: 9,
      amplitude: 0.075,
      bone: r.torso,
      joints: [
        [0, 0.31, a],
        [0.38, 0.77, e],
      ],
      sections: [
        [0, 0.037, -0.037 * s, 0.035, 0.031],
        [0, 0.012, 0, 0.058, 0.064],
        [0.006, -0.073, 0, 0.067, 0.069],
        [0.003, -0.131, 0, 0.056, 0.064],
        [0, -0.162, 0, 0.052, 0.058],
        [-0.01, -0.194, 0, 0.066, 0.076],
        [-0.03, -0.256, 0, 0.074, 0.088],
        [-0.046, -0.295, 0, 0.083, 0.096],
      ],
    });
    for (let i = 0; i < 3; i++) {
      const x = -0.049 - i * 0.042;
      plate(
        e,
        i === 1 ? black : hue,
        [
          [x + 0.033, -0.022, 0.043],
          [x - 0.021, -0.056, 0.029],
          [x - 0.119, -0.307 + s * 0.079 + i * 0.024, 0.041],
          [x - 0.043, -0.211, 0.062],
        ],
        0.052,
        0.24,
      );
      line(
        e,
        gold,
        0.005,
        [
          [x - 0.04, -0.116, 0.053],
          [x - 0.113, -0.299 + s * 0.079 + i * 0.024, 0.046],
        ],
        0.89,
      );
    }
    trim(e, -0.127, 0.061, gold, 0.009);
    fingers(s === 1 ? r.weapon : h, ivory, s, false);
  }
  obi(r, crimson);

  const b = r.head;
  sweep(
    b,
    black,
    [
      [0, -0.01, 0, 0.084],
      [-0.042, 0.135, 0, 0.122],
      [-0.048, 0.218, 0, 0.081],
      [-0.119, 0.277, 0, 0.062],
      [-0.084, 0.353, 0, 0.021],
      [-0.157, 0.409, 0, 0.001],
    ],
    9,
    0.28,
  );
  // Pivot the rear mask at its temple independently of the front mask.
  r.hair.position.set(-0.089, 0.118, 0.058);
  const rear = secondaryJoint(r.hair, "rearMask", [0.089, -0.118, -0.058]);
  for (const s of [-1, 1]) {
    const b = s === 1 ? r.head : rear;
    const tint = s === 1 ? ivory : scarlet;
    const px = s === 1 ? 0.07 : -0.127,
      y = s === 1 ? 0 : 0.057;
    sweep(
      b,
      tint,
      [
        [px + 0.018 * s, y + 0.003, 0.061, 0.026, 0.043],
        [px, y + 0.057, 0.061, 0.071, 0.081],
        [px, y + 0.127, 0.052, 0.077, 0.091],
        [px - 0.014 * s, y + 0.185, 0.044, 0.061, 0.069],
        [px - 0.044 * s, y + 0.217, 0.04, 0.037, 0.041],
      ],
      11,
      0.32,
    );
    for (let i = 0; i < 2; i++) {
      const x = px + 0.044 * i * s - 0.039 * s;
      sweep(
        b,
        gold,
        [
          [x, y + 0.144, 0.107, 0.021],
          [x - 0.012 * s, y + 0.226, 0.119, 0.016],
          [x + 0.02 * s, y + 0.277, 0.137, 0.001],
        ],
        7,
        0.84,
      );
    }
    if (s === 1) {
      plate(
        b,
        ivory,
        [
          [px - 0.073, 0.147, 0.099],
          [px - 0.113, 0.309, 0.138],
          [px + 0.014, 0.209, 0.105],
        ],
        0.053,
        0.31,
        true,
      );
      plate(b, crimson, [
        [px - 0.059, 0.163, 0.117],
        [px - 0.097, 0.271, 0.142],
        [px - 0.014, 0.206, 0.122],
      ]);
      sweep(
        b,
        ivory,
        [
          [px + 0.023, 0.074, 0.094, 0.036],
          [px + 0.071, 0.051, 0.092, 0.033],
          [px + 0.119, 0.045, 0.097, 0.009],
        ],
        6,
        0.34,
        false,
      );
    } else {
      for (const dx of [-0.046, 0.015])
        sweep(
          b,
          ivory,
          [
            [px + dx, y + 0.031, 0.134, 0.011],
            [px + dx - 0.01, y + 0.083, 0.155, 0.001],
          ],
          5,
          0.44,
          false,
        );
    }
    // Porcelain rims, a gold brow fitting and asymmetrical lacquer cracks.
    line(
      b,
      bronze,
      0.006,
      [
        [px - 0.048 * s, y + 0.147, 0.116],
        [px - 0.011 * s, y + 0.193, 0.107],
        [px + 0.031 * s, y + 0.167, 0.099],
        [px + 0.061 * s, y + 0.103, 0.1],
      ],
      0.89,
    );
    line(b, 0x682b40, 0.0025, [
      [px + 0.031 * s, y + 0.152, 0.124],
      [px + 0.016 * s, y + 0.128, 0.145],
      [px + 0.034 * s, y + 0.114, 0.141],
      [px + 0.025 * s, y + 0.084, 0.141],
      [px + 0.042 * s, y + 0.065, 0.131],
    ]);
    sweep(
      b,
      gold,
      [
        [px - 0.046 * s, y + 0.149, 0.128, 0.006],
        [px - 0.019 * s, y + 0.191, 0.133, 0.015],
        [px + 0.003 * s, y + 0.249, 0.105, 0],
      ],
      5,
      0.91,
      false,
    );
    sweep(
      b,
      s === 1 ? crimson : midnight,
      [
        [px - 0.043 * s, y + 0.154, 0.132, 0.008],
        [px - 0.021 * s, y + 0.139, 0.149, 0.011],
        [px + 0.05 * s, y + 0.094, 0.127, 0],
      ],
      6,
      0.51,
      false,
    );
    const eye = s === 1 ? 0xff3821 : frost;
    sweep(
      b,
      black,
      [
        [px - 0.047 * s, 0.139 + y, 0.132, 0.009],
        [px + 0.009 * s, 0.106 + y, 0.149, 0.02],
        [px + 0.058 * s, 0.086 + y, 0.117, 0.008],
      ],
      7,
      0.1,
      false,
    );
    line(
      b,
      eye,
      0.006,
      [
        [px - 0.03 * s, 0.129 + y, 0.145],
        [px + 0.022 * s, 0.104 + y, 0.162],
        [px + 0.05 * s, 0.091 + y, 0.138],
      ],
      2,
    );
    line(b, black, 0.006, [
      [px - 0.021 * s, y + 0.057, 0.136],
      [px + 0.027 * s, y + 0.041, 0.139],
      [px + 0.062 * s, y + 0.051, 0.118],
    ]);
    line(b, crimson, 0.006, [
      [px - 0.045 * s, y + 0.107, 0.138],
      [px - 0.001 * s, y + 0.085, 0.15],
      [px + 0.011 * s, y + 0.066, 0.142],
    ]);
  }
  for (const s of [-1, 1]) {
    const k = s === 1 ? r.weapon : r.offHand;
    sweep(
      k,
      midnight,
      [
        [-0.121, 0, 0, 0.014],
        [0.181, 0, 0, 0.021],
      ],
      7,
      0.39,
    );
    sweep(
      k,
      gold,
      [
        [0.092, 0, 0, 0.065],
        [0.116, 0, 0, 0.056],
      ],
      8,
      0.91,
    );
    const blade: Section[] = [
      [0.036, -0.149 * s, 0, 0.001],
      [0.166, -0.091 * s, 0, 0.039, 0.013],
      [0.287, -0.027 * s, 0, 0.068, 0.018],
      [0.39, 0.094 * s, 0, 0.049, 0.014],
      [0.419, 0.273 * s, 0, 0.001],
    ];
    sweep(k, s > 0 ? steel : crimson, flow(blade), 6, 0.88);
    sweep(
      k,
      s > 0 ? frost : 0xff9633,
      flow(
        blade.map(([x, y, z, w]) => [
          x + w * 0.62,
          y - w * 0.58 * s,
          z,
          w * 0.23,
          0.014,
        ]),
      ),
      5,
      2,
      false,
    );
  }
  r.tip.position.set(0.419, 0.273, 0);
}
function claw(b: Bone, z: number, hue: number) {
  for (let i = 0; i < 4; i++) {
    const x = i * 0.032;
    sweep(
      b,
      hue,
      [
        [x - 0.046, 0.008, z, 0.015],
        [x - 0.026, -0.072, z, 0.016],
        [x + 0.019, -0.112, z, 0.002],
      ],
      6,
      0.63,
    );
  }
}
function eclipse(r: Rig) {
  const obsidian = 0x271835,
    ember = 0xef3210;
  const b = r.head;

  surface(r.torso, {
    color: obsidian,
    material: materials.lacquer,
    gloss: 0.72,
    bevel: 0.4,
    bone: r.hips,
    joints: [
      [0, 0.48, r.torso],
      [0.78, 1, r.head],
    ],
    sides: 24,
    sections: [
      [0, -0.066, 0, 0.098, 0.082],
      [0, 0.008, 0, 0.106, 0.091],
      [0.018, 0.082, 0, 0.155, 0.114],
      [0, 0.165, 0, 0.202, 0.127],
      [0, 0.199, 0, 0.182, 0.102],
      [0.008, 0.226, 0, 0.081, 0.063],
      [0.02, 0.266, 0, 0.054, 0.05],
    ],
  });
  eclipseFace(r, obsidian, fire);
  for (const s of [-1, 1]) {
    // The beak and flared cheek guards frame a single burning slit.
    plate(
      b,
      0x281d36,
      [
        [0.22, 0.051, 0.016],
        [0.163, 0.092, s * 0.087],
        [0.061, 0.079, s * 0.139],
        [0.025, 0.012, s * 0.151],
        [0.157, -0.043, s * 0.089],
        [0.192, -0.094, s * 0.043],
      ],
      0.052,
      0.75,
      false,
      0.011,
    );
    line(
      b,
      bronze,
      0.008,
      [
        [0.221, 0.051, 0.017],
        [0.154, 0.075, s * 0.103],
        [0.061, 0.067, s * 0.151],
        [-0.038, 0.102, s * 0.132],
      ],
      0.88,
    );
    sweep(
      b,
      obsidian,
      [
        [0.179, 0.124, 0.023 * s, 0.025],
        [0.078, 0.17, 0.112 * s, 0.042],
        [-0.042, 0.229, 0.158 * s, 0.046],
        [-0.141, 0.311, 0.213 * s, 0],
      ],
      6,
      0.83,
    );
    sweep(
      b,
      gold,
      [
        [0.073, 0.168, 0.138 * s, 0.025],
        [0.019, 0.264, 0.162 * s, 0.036],
        [-0.012, 0.364, 0.192 * s, 0.018],
        [0.021, 0.458, 0.224 * s, 0],
      ],
      5,
      0.88,
      false,
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = i * 0.044;
      sweep(
        r.torso,
        bronze,
        [
          [0.14, y, 0, 0.012],
          [0.109, y + 0.014, s * 0.14, 0.02],
          [0.021, y + 0.041, s * 0.167, 0.018],
          [0.006, y + 0.089, s * 0.206, 0.005],
        ],
        6,
        0.89,
      );
      line(
        r.torso,
        fire,
        0.007,
        [
          [0.147, y - 0.014, 0],
          [0.139, y, s * 0.079],
          [0.049, y + 0.034, s * 0.151],
        ],
        2,
      );
    }
    for (let i = 0; i < 3; i++) {
      const x = 0.046 - i * 0.059;
      shred(
        r.hips,
        i % 2 ? obsidian : midnight,
        x,
        0.065,
        s * 0.087,
        0.376 - 0.035 * i,
        0.114,
        s,
      );
      shred(
        r.tail,
        i % 2 ? crimson : 0x8f370b,
        x,
        0.042,
        s * 0.116,
        0.323 - 0.049 * i,
        0.053,
        s,
      );
    }
  }
  const halo = r.torso;
  // The corona stays behind the brows when the chest turns into the cut.
  for (const s of [-1, 1]) {
    sweep(
      b,
      obsidian,
      [
        [0.037, 0.157, s * 0.081, 0.049],
        [0.009, 0.231, s * 0.128, 0.039],
        [-0.039, 0.297, s * 0.147, 0.021],
        [-0.011, 0.396, s * 0.167, 0.001],
      ],
      5,
      0.84,
    );
    line(
      b,
      fire,
      0.005,
      [
        [0.046, 0.172, s * 0.124],
        [0.013, 0.235, s * 0.166],
        [-0.037, 0.297, s * 0.163],
        [-0.011, 0.394, s * 0.167],
      ],
      2,
    );
  }
  const center: Point = [-0.172, 0.354, -0.19];
  orb(halo, 0x121020, center, [0.303, 0.307, 0.051], 0.28);
  for (let i = 0; i < 22; i++) {
    const a = (2 * PI * i) / 22,
      d = PI / 11;
    const ray = (t: number, w: number, z = 0): Point => [
      center[0] + cos(t) * w,
      center[1] + sin(t) * w,
      center[2] + z,
    ];
    const h = 0.069 + 0.036 * sin(i * 7.34) + 0.019 * cos(3 * i);
    line(halo, ember, 0.027, [ray(a, 0.314), ray(a + d, 0.314)], 2);
    line(
      halo,
      0xffce63,
      0.009,
      [ray(a, 0.306, 0.027), ray(a + d, 0.306, 0.027)],
      2,
    );
    const flame: Section[] = flow([
      [...ray(a, 0.317), 0.019],
      [...ray(a + d * 0.32, 0.342), 0.026],
      [...ray(a + d * 0.94, 0.337 + h * 0.53), 0.015],
      [...ray(a + d * 1.22, 0.339 + h), 0],
    ]);
    sweep(halo, i % 3 ? 0xcd2912 : 0xf36c0c, flame, 7, 0.43, false);
    sweep(
      halo,
      0xff9217,
      flame.map(([x, y, z, w]) => [x, y, z + w * 0.79, w * 0.47]),
      6,
      2,
      false,
    );
    if (i % 2 === 0)
      line(
        halo,
        bronze,
        0.012,
        [
          ray(a, 0.246, 0.056),
          ray(a + d, 0.267, 0.057),
          ray(a + 2 * d, 0.246, 0.056),
        ],
        0.83,
      );
  }
  for (const { a, e, h, s } of both(r)) {
    a.position.z = s * 0.178;
    surface(a, {
      color: obsidian,
      material: materials.lacquer,
      bevel: 0.42,
      gloss: 0.58,
      bone: r.torso,
      joints: [
        [0, 0.29, a],
        [0.32, 0.67, e],
        [0.79, 1, h],
      ],
      sections: [
        [0, 0.038, -0.052 * s, 0.044, 0.057],
        [0, 0.014, 0, 0.077, 0.088],
        [0.006, -0.069, 0, 0.081, 0.085],
        [0, -0.131, 0, 0.051, 0.061],
        [0, -0.155, 0, 0.047, 0.055],
        [0, -0.208, 0, 0.091, 0.098],
        [0, -0.254, 0, 0.08, 0.083],
        [0, -0.315, 0, 0.042, 0.047],
      ],
    });
    pauldron(a, s, 0xc47a22, 0xffd76b, 0.152);
    trim(a, -0.06, 0.088, bronze, 0.015);
    trim(e, -0.048, 0.099, gold, 0.017);
    trim(e, -0.092, 0.092, fire, 0.016, 2);
    orb(h, obsidian, [0, 0, 0], [0.081, 0.057, 0.067], 0.54);
    claw(h, 0.009, gold);
    for (let i = 0; i < 3; i++) {
      const y = 0.047 - i * 0.065;
      sweep(
        a,
        fire,
        [
          [-0.069, y, 0, 0.026],
          [-0.155, y + 0.08, s * 0.043, 0.021],
          [-0.21, y + 0.122, s * 0.048, 0.001],
        ],
        6,
        2,
        false,
      );
    }
    sweep(
      b,
      ember,
      [
        [0.061, 0.133, 0.084 * s, 0.004],
        [0.016, 0.18, 0.101 * s, 0.031],
        [-0.017, 0.223, 0.072 * s, 0.013],
        [-0.044, 0.32, 0.091 * s, 0.001],
      ],
      7,
      2,
      false,
    );
  }
  const k = r.weapon;
  sweep(
    k,
    obsidian,
    [
      [-0.333, 0, 0, 0.001],
      [-0.214, 0, 0, 0.042],
      [0.377, 0, 0, 0.022],
      [0.531, 0, 0, 0.049],
      [0.608, 0, 0, 0.089, 0.041],
      [0.836, 0, 0, 0.001],
    ],
    7,
    0.86,
  );
  for (const s of [-1, 1]) {
    sweep(
      k,
      gold,
      [
        [0.298, 0.272 * s, 0, 0.001],
        [0.466, 0.184 * s, 0, 0.043, 0.016],
        [0.56, 0.067 * s, 0, 0.076, 0.034],
        [0.567, 0, 0, 0.061],
      ],
      6,
      0.96,
    );
    sweep(
      k,
      fire,
      [
        [0.298, 0.272 * s, 0, 0.001],
        [0.489, 0.213 * s, 0, 0.014],
        [0.606, 0.105 * s, 0, 0.026],
        [0.836, 0, 0, 0.001],
      ],
      5,
      2,
      false,
    );
  }
  for (const x of [-0.165, 0.161, 0.357, 0.408])
    sweep(
      k,
      gold,
      [
        [x - 0.016, 0, 0, 0.037],
        [x + 0.01, 0, 0, 0.04],
      ],
      8,
      0.94,
      false,
    );
  const ring: Point[] = [];
  for (let i = 0; i <= 16; i++)
    ring.push([
      0.492 + 0.095 * cos((i * PI) / 8),
      0.095 * sin((i * PI) / 8),
      0.056,
    ]);
  line(k, 0xffcf45, 0.013, ring, 2);
  r.tip.position.set(0.836, 0, 0);
}
const keepers = [oni, spirit, lord, thorn, ronin, bell, wyrm, twins, eclipse];
export function createKeeper(
  id: number,
  engine: RigEngine = defaultMotion().engine,
) {
  const keeper = keepers[id] ? id : 0;
  const r = makeRig(keeper === 6 ? undefined : { heroic: engine.bind });
  r.root.userData.keeper = keeper;
  proportions(r, keeper);
  keepers[keeper](r, engine);
  if (keeper === 2) cloak(r, 0xb91f32, 0x2c182e, 0.63);
  if (keeper === 7) cloak(r, 0x6e4299, 0x271a39, 0.42);
  if (keeper === 4) cloak(r, 0x473c73, 0x15112b, 0.5);
  return assemble(r, engine);
}
