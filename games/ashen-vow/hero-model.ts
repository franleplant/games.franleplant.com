import { defaultMotion } from "./rig-motion.ts";
import {
  bone,
  type Profile,
  type RigEngine,
  type Section as Station,
  type Vec3,
} from "./wasm-rig.ts";
import {
  type Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Uint8BufferAttribute,
  SkinnedMesh,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  makeRig,
  appendWasmMesh,
  materials,
  type Material,
  secondaryJoint,
  finishRig,
  flow,
  sweep,
  plate,
  type Rig,
  type Section,
  type Point,
} from "./model-kit.ts";

// Open, folded surfaces need shared normals across their width and a
// separate reverse face. Keep both in the rig's one indexed draw call.
export class Drapery {
  private sheets: ((bones: Bone[]) => BufferGeometry)[] = [];

  grid(
    bone: Bone,
    material: Material,
    rows: number,
    cols: number,
    sample: (
      u: number,
      v: number,
    ) => { at: Point; color: number; gloss?: number; weight?: number },
    flex: Bone = bone,
  ) {
    const create = (bones: Bone[]) => {
      const p: number[] = [],
        colors: number[] = [],
        skin: number[] = [],
        weights: number[] = [],
        tri: number[] = [];
      const a = bones.indexOf(bone),
        b = bones.indexOf(flex);
      if (a < 0 || b < 0)
        throw new Error("Surface must belong to the current rig");
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++) {
          const {
            at,
            color,
            gloss = 0.16,
            weight = 0,
          } = sample(i / rows, j / cols);
          const index = p.length / 3;
          new Vector3(...at)
            .applyMatrix4(bone.matrixWorld)
            .toArray(p, p.length);
          colors.push(
            (color >> 16) / 255,
            ((color >> 8) & 255) / 255,
            (color & 255) / 255,
            gloss,
          );
          const w = Math.round(255 * weight);
          skin.push(a, b, 0, 0);
          weights.push(255 - w, w, 0, 0);
          if (i && j) {
            const prev = index - cols - 1;
            tri.push(prev - 1, prev, index, prev - 1, index, index - 1);
          }
        }
      // Reverse the winding on a second set of vertices so the two
      // normals never cancel each other, even on thin silk.
      const count = p.length / 3;
      for (let i = tri.length - 1; i >= 0; i--) tri.push(count + tri[i]);
      for (const channel of [p, colors, skin, weights]) {
        const length = channel.length;
        for (let i = 0; i < length; i++) channel.push(channel[i]);
      }
      const sheet = new BufferGeometry(),
        n = p.length / 3;
      sheet.setIndex(tri);
      sheet.setAttribute("position", new Float32BufferAttribute(p, 3));
      sheet.setAttribute("dye", new Float32BufferAttribute(colors, 4));
      sheet.setAttribute("skinIndex", new Uint8BufferAttribute(skin, 4));
      sheet.setAttribute(
        "skinWeight",
        new Uint8BufferAttribute(weights, 4, true),
      );
      sheet.setAttribute(
        "surfaceId",
        new Uint8BufferAttribute(
          new Uint8Array(n).fill(materials[material]),
          1,
        ),
      );
      sheet.setAttribute(
        "cover",
        new Float32BufferAttribute(new Float32Array(n), 1),
      );
      const axes = new Float32BufferAttribute(new Float32Array(p.length), 3);
      const step = cols + 1;
      const tangent = new Vector3(),
        before = new Vector3();
      for (let i = 0; i < count; i++) {
        const row = Math.floor(i / step) % (rows + 1);
        tangent
          .fromArray(p, 3 * (row === rows ? i : i + step))
          .sub(before.fromArray(p, 3 * (row ? i - step : i)))
          .normalize();
        axes.setXYZ(i, tangent.x, tangent.y, tangent.z);
        axes.setXYZ(i + count, tangent.x, tangent.y, tangent.z);
      }
      sheet.setAttribute("fiber", axes);
      sheet.computeVertexNormals();
      return sheet;
    };
    this.sheets.push(create);
  }

  finish(r: Rig) {
    finishRig(r);
    if (this.sheets.length) {
      const mesh = r.root.children.find((c) => c instanceof SkinnedMesh)!;
      mesh.geometry = mergeGeometries([
        mesh.geometry,
        ...this.sheets.map((make) => make(mesh.skeleton.bones)),
      ]);
    }
    return r;
  }
}

const ink = 0x17162c,
  ivory = 0xfff5e3,
  gold = 0xffb64b,
  red = 0xe82826,
  scarlet = 0xff4433;

export function katana(b: Bone, trim: number, fire = false, length = 0.56) {
  const w = fire ? 0.029 : 0.019;
  sweep(
    b,
    ink,
    [
      [-0.144, 0, 0, 0.015, 0.012],
      [-0.124, 0, 0, 0.019, 0.014],
      [0.061, 0, 0, 0.017, 0.013],
    ],
    8,
    0.15,
    false,
  );
  // Crossed silk leaves diamonds of pale ray skin down both faces.
  for (let i = 0; i < 9; i++) {
    const x = -0.123 + 0.021 * i;
    for (const s of [-1, 1]) {
      // Silk crosses at the edges of the oval grip.
      sweep(
        b,
        0x413450,
        [
          [x - 0.011, -0.016, 0, 0.004],
          [x - 0.004, -0.009, s * 0.013, 0.004],
          [x + 0.006, 0.006, s * 0.015, 0.004],
          [x + 0.011, 0.016, 0, 0.004],
        ],
        5,
        0.17,
        false,
      );
      plate(
        b,
        fire ? scarlet : ivory,
        [
          [x - 0.009, 0, s * 0.015],
          [x, 0.009, s * 0.013],
          [x + 0.009, 0, s * 0.015],
          [x, -0.009, s * 0.013],
        ],
        0.002,
        0.26,
      );
    }
  }
  for (const x of [-0.145, 0.044])
    sweep(
      b,
      trim,
      [
        [x, 0, 0, 0.018],
        [x + 0.006, 0, 0, 0.022],
        [x + 0.014, 0, 0, 0.02],
      ],
      8,
      0.89,
      false,
    );
  sweep(
    b,
    ink,
    [
      [0.057, 0, 0, 0.026],
      [0.063, 0, 0, 0.043],
      [0.075, 0, 0, 0.043],
      [0.081, 0, 0, 0.022],
    ],
    12,
    0.68,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const petal: Section[] = [];
    for (const [delta, r] of [
      [-0.49, 0.031],
      [-0.23, 0.058],
      [0, 0.065],
      [0.23, 0.058],
      [0.49, 0.031],
    ])
      petal.push([
        0.07,
        Math.cos(a + delta) * r,
        Math.sin(a + delta) * r,
        0.007,
        0.009,
      ]);
    sweep(b, trim, petal, 6, 1, false);
  }
  sweep(
    b,
    trim,
    [
      [0.076, 0, 0, w + 0.009, 0.018],
      [0.087, 0, 0, w + 0.006, 0.015],
      [0.112, 0.001, 0, w + 0.002, 0.01],
    ],
    8,
    0.95,
    false,
  );

  // The shinogi is a hard crease. Each facet runs from one station
  // to the next, converging at the very same point as the trail socket.
  const stations = Array.from({ length: 17 }, (_, i) => {
    const u = i / 16;
    return [
      0.093 + (length - 0.093) * u,
      0.047 * u * u * (1.38 * u - 0.38),
      (1 - 0.21 * u) * Math.sqrt(1 - Math.pow(u, 16)),
    ];
  });
  const facets = [
    [1, 0.004],
    [0.23, 0.009],
    [-0.55, 0.004],
    [-1, 0.0006],
  ];
  const colors = fire
    ? [0x9e2425, 0xff5912, 0xfff197]
    : [0x48587a, 0xafcef1, 0xffffff];
  for (const s of [-1, 1]) {
    const point = (i: number, j: number): Point => {
      const [x, y, k] = stations[i],
        [h, z] = facets[j];
      return [x, y + k * w * h, s * (k * z + 0.0003)];
    };
    // Irregular hamon just above the bright cutting bevel.
    if (!fire)
      sweep(
        b,
        0xe4faff,
        stations.map(([x, y, k], i) => [
          x,
          y - w * k * (0.42 + 0.16 * Math.sin(i * 2.27)),
          s * (0.0058 * k + 0.0003),
          0.00145 * k,
          0.0008 * k,
        ]),
        5,
        1,
        false,
      );
    for (let i = 1; i < stations.length; i++) {
      for (let j = 0; j < 3; j++) {
        const panel = [point(i - 1, j), point(i - 1, j + 1), point(i, j + 1)];
        if (i < stations.length - 1) panel.push(point(i, j));
        plate(
          b,
          colors[j],
          panel,
          0.0006,
          j === 2 ? 2 : 1,
          false,
          0,
          j === 2 ? "emissive" : "steel",
        );
      }
    }
  }
  sweep(
    b,
    fire ? 0x981926 : ink,
    stations.map(([x, y, k]) => [x, y + w * k, 0, 0.0017 * k, 0.005 * k]),
    6,
    0.64,
    false,
  );
  if (fire) {
    for (let i = 0; i < 10; i++) {
      const x = 0.1 + (i * (length - 0.2)) / 10,
        y = 0.014 + x * x * 0.05;
      const h = 0.048 + 0.082 * Math.sin(1 + i * 1.7) ** 2;
      sweep(
        b,
        i % 2 ? 0xff3610 : 0xb91b08,
        [
          [x, y, 0, 0.024, 0.017],
          [x + 0.026, y + 0.014, 0.001, 0.031, 0.016],
          [x + 0.034, y + h * 0.68, 0.001, 0.013, 0.009],
          [x + 0.089, y + h, 0, 0.001],
        ],
        6,
        4.3,
        false,
      );
      sweep(
        b,
        0xff9b0d,
        [
          [x, y - 0.009, 0.016, 0.018],
          [x + 0.029, y + 0.014, 0.016, 0.019],
          [x + 0.034, y + h * 0.51, 0.016, 0.008],
          [x + 0.076, y + h * 0.83, 0.016, 0],
        ],
        6,
        6,
        false,
      );
      sweep(
        b,
        0xfff890,
        [
          [x, y - 0.015, 0.028, 0.009],
          [x + 0.031, y + 0.013, 0.026, 0.008],
          [x + 0.046, y + h * 0.54, 0.025, 0],
        ],
        5,
        6,
        false,
      );
    }
  }
}
export function mane(r: Rig, color: number, shade: number, volume = 1) {
  // Shared crown, then a swept forelock and two tiers of folded locks.
  const lock = (hue: number, profile: Section[], outline = true) => {
    const path = flow(profile);
    for (const p of path) p[0] *= volume;
    sweep(r.hair, hue, path, 8, 0.11, outline);
  };
  lock(shade, [
    [0.072, 0, 0, 0.052, 0.079],
    [-0.016, 0.002, 0, 0.104, 0.109],
    [-0.11, 0.019, 0, 0.095, 0.091],
    [-0.184, 0.06, 0, 0.052, 0.06],
    [-0.25, 0.041, 0, 0],
  ]);
  lock(color, [
    [0.051, 0.052, 0, 0.036, 0.08],
    [-0.068, 0.081, 0, 0.056, 0.087],
    [-0.151, 0.097, 0, 0.036, 0.062],
    [-0.215, 0.153, 0, 0],
  ]);
  for (const s of [-1, 1]) {
    lock(color, [
      [0.033, 0.023, s * 0.054, 0.051, 0.042],
      [-0.055, 0.049, s * 0.078, 0.053, 0.04],
      [-0.169, 0.044, s * 0.091, 0.043, 0.036],
      [-0.246, 0.072, s * 0.076, 0.027, 0.025],
      [-0.301, 0.119, s * 0.061, 0],
    ]);
    lock(color, [
      [0.026, -0.007, s * 0.069, 0.034, 0.029],
      [-0.056, -0.019, s * 0.094, 0.042, 0.039],
      [-0.135, -0.006, s * 0.103, 0.04, 0.029],
      [-0.213, 0.015, s * 0.111, 0.02, 0.017],
      [-0.282, -0.011, s * 0.135, 0],
    ]);
    lock(
      shade,
      [
        [0.018, -0.048, s * 0.059, 0.03, 0.033],
        [-0.063, -0.053, s * 0.083, 0.043, 0.036],
        [-0.14, -0.074, s * 0.074, 0.034, 0.028],
        [-0.221, -0.048, s * 0.095, 0],
      ],
      false,
    );
    lock(
      color,
      [
        [0.016, -0.019, s * 0.083, 0.016],
        [-0.032, -0.068, s * 0.109, 0.021, 0.015],
        [-0.102, -0.083, s * 0.118, 0],
      ],
      false,
    );
  }
}

// Author in thousandths of the standing height, in the Rust bind frame.
// The width axis is lateral (+Z) unless a fold or plate specifies otherwise.
type Sculpt = ReturnType<RigEngine["beginMesh"]>;
type Finish = Omit<Profile, "sections" | "color" | "bone" | "material">;
function form(
  joint: number,
  color: number,
  surface: Material,
  sections: readonly Station[],
  options: Finish = {},
): Profile {
  return {
    bone: joint,
    color,
    material: materials[surface],
    sides: 12,
    steps: 3,
    gloss: surface === "brass" ? 0.86 : surface === "lacquer" ? 0.52 : 0.18,
    ...options,
    sections: sections.map(([x, y, z, w, d, skew]) => [
      x / 1000,
      y / 1000,
      z / 1000,
      w / 1000,
      d / 1000,
      skew,
    ]),
  };
}

const indigo = 0x263457,
  midnight = 0x11162f,
  blue = 0x405785,
  wine = 0x86132b,
  cinnabar = 0xc9191b,
  silk = 0xf5232a,
  silver = 0xeeeafa,
  ash = 0xb6abc9,
  brass = 0xe8a24b;
const sides = [-1, 1] as const;

// A row follows one anatomical cross-section. Share normals along each
// fold, but split them across the ridge. All edges at a given station
// receive identical weights, including the return on a folded hem.
type Row = [joint: number, points: Point[], next?: number, weight?: number];

class Panels {
  private positions: number[] = [];
  private triangles: number[] = [];
  private colors: number[] = [];
  private surface: number[] = [];
  private joints: number[] = [];
  private weights: number[] = [];

  strip(material: Material, dye: number | number[], rows: Row[], facing = 1) {
    const gloss =
      material === "brass"
        ? 0.87
        : material === "steel"
          ? 0.98
          : material === "lacquer"
            ? 0.54
            : material === "mask"
              ? 0.32
              : 0.14;
    for (let j = 0; j < rows[0][1].length - 1; j++) {
      const rgb = typeof dye === "number" ? dye : dye[j];
      for (const [i, [bone, points, next = bone, w = 0]] of rows.entries()) {
        const a = this.positions.length / 3;
        const apex =
          i === rows.length - 1 &&
          points[j].every((v, k) => v === points[j + 1][k]);
        for (const k of apex ? [j] : [j, j + 1]) {
          const [x, y, z] = points[k];
          this.positions.push(x / 1000, y / 1000, z / 1000);
          this.colors.push(
            (rgb >> 16) / 255,
            ((rgb >> 8) & 255) / 255,
            (rgb & 255) / 255,
          );
          this.surface.push(1, gloss, materials[material]);
          this.joints.push(bone, next, 0, 0);
          this.weights.push(1 - w, w, 0, 0);
        }
        // Reverse the winding without moving the diagonal on the silk's
        // back face. Keep the longitudinal edge first for steel tangents.
        if (i) {
          if (apex)
            this.triangles.push(
              a - 2,
              facing > 0 ? a - 1 : a,
              facing > 0 ? a : a - 1,
            );
          else if (facing > 0)
            this.triangles.push(a - 1, a + 1, a - 2, a - 2, a + 1, a);
          else this.triangles.push(a - 2, a, a - 1, a - 1, a, a + 1);
        }
      }
    }
  }

  // Share normals across woven folds and around the seam of a fitted
  // limb. Open sheets use separate vertices for the reverse face.
  cloth(rows: Row[], s: number, tones: number[], closed = true) {
    const count = tones.length;
    for (const [i, [joint, points, next = joint, w = 0]] of rows.entries()) {
      const start = this.positions.length / 3;
      for (let j = 0; j < count; j++) {
        const [x, y, z] = points[j],
          rgb = tones[j];
        this.positions.push(x / 1000, y / 1000, z / 1000);
        this.colors.push(
          (rgb >> 16) / 255,
          ((rgb >> 8) & 255) / 255,
          (rgb & 255) / 255,
        );
        this.surface.push(1, 0.18, materials.cloth);
        this.joints.push(joint, next, 0, 0);
        this.weights.push(1 - w, w, 0, 0);
        if (!i || (!closed && j === count - 1)) continue;
        const a = start + j,
          b = start + ((j + 1) % count);
        if (s > 0)
          this.triangles.push(a - count, b - count, a, b - count, b, a);
        else this.triangles.push(a - count, a, b - count, b - count, a, b);
      }
    }
  }

  finish(r: Rig, bindings: Record<number, Bone>) {
    const g = new BufferGeometry();
    g.setIndex(this.triangles);
    g.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    g.setAttribute("ao_gloss_mat", new Float32BufferAttribute(this.surface, 3));
    g.setAttribute("skinIndex", new Uint8BufferAttribute(this.joints, 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(this.weights, 4));
    g.computeVertexNormals();
    appendWasmMesh(r, g, bindings);
  }
}

function between(a: Point, b: Point, t: number): Point {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

// Catmull-Rom through authored sections. Interpolate geometry before
// assigning bone pairs so a fold stays continuous across chain boundaries.
function sections(keys: number[][], steps = 4) {
  const rows: number[][] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const prev = keys[Math.max(0, i - 1)],
      next = keys[i + 1],
      last = keys[Math.min(i + 2, keys.length - 1)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      rows.push(
        keys[i].map((a, j) => {
          const b = next[j],
            m = (b - prev[j]) / 2,
            n = (last[j] - a) / 2;
          return (
            a +
            t * (m + t * (3 * (b - a) - 2 * m - n + t * (2 * (a - b) + m + n)))
          );
        }),
      );
    }
  }
  rows.push(keys[keys.length - 1]);
  return rows;
}

function porcelain(p: Panels) {
  // Sculpt the lids into the shell. The dark bed sits behind both lips
  // and the raised cheek turns back into the temple at the outer canthus.
  const brow: Point[] = [
    [88, 918, 0],
    [84, 909, 10],
    [81, 917, 22],
    [71, 927, 39],
    [51, 936, 53],
    [32, 943, 57],
    [7, 946, 56],
  ];
  const cheek: Point[] = [
    [91, 899, 0],
    [84, 906, 10],
    [79, 901, 22],
    [69, 905, 39],
    [49, 918, 54],
    [32, 941, 57],
    [7, 923, 58],
  ];
  const crown: Point[] = [
    [43, 990, 0],
    [42, 990, 6],
    [40, 989, 12],
    [35, 987, 19],
    [27, 985, 25],
    [16, 982, 31],
    [6, 979, 33],
  ];
  const chin: Point[] = [
    [61, 857, 0],
    [59, 859, 7],
    [55, 864, 15],
    [48, 870, 24],
    [37, 877, 34],
    [26, 882, 39],
    [15, 888, 43],
  ];
  const forehead: Point[][] = [
    crown,
    [
      [68, 971, 0],
      [67, 971, 10],
      [64, 970, 20],
      [56, 969, 32],
      [41, 965, 44],
      [26, 964, 47],
      [7, 961, 48],
    ],
    [
      [82, 941, 0],
      [80, 939, 11],
      [76, 945, 23],
      [66, 952, 37],
      [49, 958, 50],
      [30, 959, 53],
      [7, 957, 52],
    ],
    brow,
  ];
  const muzzle: Point[][] = [
    cheek,
    [
      [98, 885, 0],
      [89, 887, 11],
      [76, 892, 23],
      [68, 895, 39],
      [50, 905, 55],
      [30, 915, 58],
      [7, 917, 56],
    ],
    [
      [88, 877, 0],
      [83, 878, 10],
      [71, 881, 21],
      [60, 886, 34],
      [45, 890, 46],
      [29, 898, 50],
      [10, 906, 51],
    ],
    chin,
  ];
  for (const s of sides) {
    const panel = (
      color: number,
      grid: Point[][],
      material: Material = "mask",
    ) =>
      p.strip(
        material,
        color,
        grid.map((row) => [bone.head, row.map(([x, y, z]) => [x, y, s * z])]),
        s,
      );
    panel(ivory, forehead);
    for (let i = 1; i < muzzle.length; i++)
      panel(ivory, muzzle.slice(i - 1, i + 1));
    const bed = (f: number): Point[] =>
      brow.map((v, j) => {
        const [x, y, z] = between(v, cheek[j], f);
        const d = [0, 0, 10, 14, 9, 0, 0][j];
        return [x - d, y, z - d * 0.43];
      });
    const top = bed(0.18),
      low = bed(0.85);
    for (const j of [0, 5])
      panel(ivory, [brow.slice(j, j + 2), cheek.slice(j, j + 2)]);
    const lids = [brow, top, low, cheek].map((row) => row.slice(1, 6));
    panel(0x563044, lids.slice(0, 2));
    panel(0x0e091c, lids.slice(1, 3));
    panel(0x372038, lids.slice(2));
    // Narrow reflected slit across the recessed facets.
    const gleam = (dir: number): Point[] =>
      top.slice(1, 6).map((v, j) => {
        const [x, y, z] = between(
          v,
          low[j + 1],
          0.56 + dir * [0.01, 0.075, 0.104, 0.067, 0.01][j],
        );
        return [x + 0.9, y, z + 0.4];
      });
    panel(0xff1828, [gleam(-1), gleam(1)], "emissive");

    // Sample the actual triangles under the brush, including the
    // diagonal across each cheek facet.
    function mark(grid: Point[][], stroke: Point[], vertical = false) {
      const at = (u: number, v: number): Point => {
        const i = Math.floor(v),
          j = Math.floor(u);
        const a = u - j,
          b = v - i,
          row = grid[i],
          next = grid[i + 1];
        const pt =
          a >= b
            ? between(
                between(row[j], row[j + 1], (a - b) / (1 - b)),
                next[j + 1],
                b,
              )
            : between(between(next[j], next[j + 1], a / b), row[j], 1 - b);
        return [pt[0] + 0.61, pt[1], pt[2] + 0.47];
      };
      const line: Point[][] = [];
      for (let i = 1; i < stroke.length; i++) {
        for (let k = i === 1 ? 0 : 1; k <= 8; k++) {
          const [u, v, w] = between(stroke[i - 1], stroke[i], k / 8);
          line.push(
            Array.from({ length: 7 }, (_, n) => {
              const offset = w * (n / 3 - 1);
              return vertical ? at(u, v + offset) : at(u + offset, v);
            }),
          );
        }
      }
      panel(cinnabar, line);
    }
    mark(forehead, [
      [2.84, 0.21, 0.01],
      [2.49, 0.89, 0.31],
      [1.88, 1.42, 0.44],
      [1.04, 1.88, 0.24],
      [0.49, 2.59, 0.01],
    ]);
    mark(
      muzzle,
      [
        [5.64, 0.62, 0.01],
        [4.16, 0.8, 0.21],
        [3.21, 1.06, 0.32],
        [2.52, 1.27, 0.26],
        [1.51, 1.55, 0.01],
      ],
      true,
    );
    mark(
      muzzle,
      [
        [4.93, 1.54, 0.01],
        [3.56, 1.86, 0.2],
        [2.69, 2.04, 0.17],
        [2.08, 2.27, 0.01],
      ],
      true,
    );
    const rim = [...forehead, ...muzzle].map((row) => row[6]);
    const back = (row: Point[]): Point[] =>
      row.map(([x, y, z]) => [x - 3, y + 1, z * 0.93]);
    panel(0xcab9bb, [chin, back(chin)]);
    panel(0xcab9bb, [back(crown), crown]);
    panel(
      0xddccca,
      rim.map((pt) => [pt, back([pt])[0]]),
    );
  }
}

function crown(m: Sculpt, hair: number) {
  // A dark hood stops short of the cheek; the silver crown sits behind it.
  m.addLoft(
    form(
      bone.head,
      midnight,
      "cloth",
      [
        [-3, 856, 0, 31, 34],
        [-6, 889, 0, 47, 53],
        [-9, 930, 0, 56, 59],
        [-12, 973, 0, 41, 44],
        [-13, 986, 0, 16, 17],
      ],
      { sides: 20 },
    ),
  );
  // Keep the roots tucked behind the porcelain while reducing the
  // swept silhouette around the temples and the ears above the jaw.
  function compact(path: Station[], pivot: number): Station[] {
    return path.map(([x, y, z, w, d]) => [
      x * 0.92,
      pivot + (y - pivot) * 0.92,
      z * 0.92,
      w * 0.92,
      d * 0.92,
    ]);
  }
  // Flatten the locks across the direction of travel. Vary the cant of
  // their ridges so the crown, swept fringe and nape catch separate lights.
  function lock(color: number, path: Station[], axis: Vec3 = [0, 0, 1]) {
    m.addLoft(
      form(bone.head, color, "hair", compact(path, 922), {
        axis,
        joints: [[0.28, 0.95, hair]],
        sides: 10,
        steps: 4,
        creaseDegrees: 64,
        gloss: 0.1,
      }),
    );
  }
  lock(ash, [
    [13, 944, 0, 42, 25],
    [-24, 932, 0, 60, 53],
    [-72, 933, -4, 46, 39],
    [-102, 942, -13, 29, 24],
    [-126, 953, -17, 1, 1],
  ]);
  lock(silver, [
    [30, 969, 0, 22, 10],
    [-7, 978, -5, 46, 22],
    [-41, 976, -8, 48, 23],
    [-78, 986, 2, 35, 16],
    [-99, 999, 13, 21, 8],
    [-119, 1004, 19, 9, 3],
    [-137, 1002, 24, 0.6, 0.3],
  ]);
  lock(
    0xfffaf1,
    [
      [26, 974, 4, 15, 6],
      [-6, 984, 12, 25, 14],
      [-38, 995, 18, 17, 9],
      [-60, 1005, 26, 10, 5],
      [-79, 1010, 25, 4, 2],
      [-93, 1020, 22, 0.3, 0.3],
    ],
    [0, -0.38, 1],
  );
  lock(0xdcd2ed, [
    [-9, 971, -28, 18, 13],
    [-51, 971, -34, 28, 19],
    [-93, 974, -40, 23, 14],
    [-121, 969, -48, 15, 8],
    [-152, 975, -51, 7, 4],
    [-173, 991, -48, 0.5, 0.3],
  ]);
  lock(ash, [
    [-8, 913, 0, 40, 29],
    [-46, 900, 1, 51, 27],
    [-80, 885, -8, 30, 18],
    [-108, 890, -19, 0.4, 0.4],
  ]);
  for (const s of sides) {
    // Hollow ear with an ivory rolled rim, black lining and vermilion inset.
    const ear = compact(
      [
        [20, 953, 38 * s, 24, 14],
        [17, 975, 47 * s, 23, 13],
        [9, 1002, 57 * s, 16, 10],
        [-1, 1024, 64 * s, 8, 6],
        [-10, 1044, 69 * s, 0.6, 0.55],
      ],
      853,
    );
    m.addShell(
      form(bone.head, ivory, "mask", ear, {
        arc: 4.68,
        thickness: 0.002,
        sides: 24,
        axis: [s * 0.5, 0, -1],
      }),
    );
    m.addLoft(
      form(
        bone.head,
        ink,
        "lacquer",
        ear.map(([x, y, z, w, d]) => [
          x + d * 0.19,
          y,
          z + s * d * 0.095,
          w * 0.92,
          d * 0.45,
        ]),
        { axis: [-s * 0.5, 0, 1], sides: 16 },
      ),
    );
    m.addShell(
      form(
        bone.head,
        cinnabar,
        "mask",
        compact(
          [
            [19, 974, 49 * s, 12, 7],
            [15, 989, 54 * s, 10, 6.6],
            [8, 1009, 61 * s, 6, 5],
            [-2, 1031, 67 * s, 0.7, 2],
          ],
          853,
        ),
        { arc: 1.9, thickness: 0.001, axis: [-s * 0.5, 0, 1] },
      ),
    );
    const near = s > 0;
    lock(
      near ? 0xfff6ef : silver,
      [
        [15, 957, 39 * s, 22, 12],
        [-17, 958, 52 * s, 26, 17],
        [-51, 963, 60 * s, 21, 15],
        [-86, near ? 957 : 968, 63 * s, 16, 10],
        [-114, near ? 957 : 984, 59 * s, 10, 6],
        [near ? -142 : -132, near ? 968 : 995, 53 * s, 4, 2],
        [near ? -157 : -149, near ? 982 : 997, 44 * s, 0.4, 0.3],
      ],
      [0, 1, -s * 0.26],
    );
    lock(
      near ? 0xd3c9e4 : ash,
      [
        [12, 937, 44 * s, 19, 10],
        [-31, 926, 54 * s, 27, 16],
        [-68, 924, 55 * s, 21, 14],
        [-98, 935, 52 * s, 14, 10],
        [-124, near ? 939 : 932, 56 * s, 7, 4],
        [near ? -147 : -165, near ? 931 : 945, 63 * s, 0.4, 0.4],
      ],
      [0, 1, s * 0.28],
    );
    lock(
      silver,
      [
        [14, 947, 50 * s, 8, 6],
        [-17, 940, 65 * s, 14, 8],
        [-52, 938, 70 * s, 14, 8],
        [-81, 950, 72 * s, 8, 5],
        [-102, 953, 77 * s, 4, 2],
        [near ? -127 : -146, near ? 947 : 960, 82 * s, 0.35, 0.3],
      ],
      [0, 1, s * 0.33],
    );
    lock(
      0xe7ddee,
      [
        [6, 922, 44 * s, 11, 9],
        [-19, 903, 50 * s, 16, 11],
        [-45, 895, 54 * s, 13, 7],
        [near ? -81 : -62, near ? 902 : 876, 62 * s, 0.4, 0.4],
      ],
      [0, 1, -s * 0.4],
    );
    lock(
      0xfff4e9,
      [
        [12, 947, 49 * s, 9, 8],
        [9, 924, 57 * s, 12, 7],
        [8, 901, 56 * s, 9, 5],
        [near ? 26 : 9, near ? 873 : 887, 47 * s, 0.4, 0.4],
      ],
      [1, 0, 0],
    );
    // Fine flyaways split from the turning face of each broad lock.
    lock(
      0xfff9ef,
      [
        [-22, 963, 65 * s, 3, 2],
        [-54, 975, 70 * s, 4, 2],
        [-86, 973, 69 * s, 3, 1.6],
        [-113, 968, 66 * s, 2, 1],
        [-142, 977, 60 * s, 1, 0.7],
        [-157, 994, 53 * s, 0.25, 0.2],
      ],
      [0, 1, 0],
    );
    lock(
      0xf3e9f4,
      [
        [-14, 920, 61 * s, 3, 2],
        [-45, 911, 72 * s, 5, 3],
        [-76, 915, 72 * s, 3, 2],
        [-101, 923, 66 * s, 1.8, 1],
        [-126, 920, 63 * s, 0.3, 0.2],
      ],
      [0, 1, 0],
    );
    lock(
      ash,
      [
        [-25, 905, 46 * s, 5, 3],
        [-54, 890, 50 * s, 6, 3],
        [-87, 888, 44 * s, 3, 2],
        [-105, 898, 41 * s, 0.4, 0.3],
      ],
      [0, 1, 0],
    );
    // Tucked roots under the mask rim join the loose nape to the hood.
    lock(
      0xada0be,
      [
        [-6, 912, 30 * s, 11, 9],
        [-33, 886, 37 * s, 16, 10],
        [-48, 866, 30 * s, 12, 7],
        [near ? -76 : -61, near ? 854 : 843, 26 * s, 0.4, 0.4],
      ],
      [0, 1, 0],
    );
  }
}

function haori(m: Sculpt, p: Panels) {
  // Leave a hollow under the shoulder. The jacket widens at the ribs,
  // compresses just above the obi and opens over the iliac crest.
  m.addLoft(
    form(
      bone.hips,
      midnight,
      "cloth",
      [
        [-6, 499, 0, 80, 47],
        [-6, 537, 0, 96, 63],
        [-3, 571, 0, 79, 56],
        [-3, 602, 0, 67, 48],
        [-6, 641, 0, 70, 51, 0.12],
        [-5, 684, 0, 82, 56, 0.08],
        [-2, 734, 0, 86, 62],
        [-2, 768, 0, 92, 53],
        [-6, 791, 0, 83, 46],
        [-6, 809, 0, 42, 34],
      ],
      {
        sides: 16,
        bevel: 0.2,
        joints: [
          [0.16, 0.36, bone.lumbar],
          [0.39, 0.65, bone.chest],
          [0.9, 1, bone.neck],
        ],
      },
    ),
  );
  m.addLoft(
    form(
      bone.chest,
      midnight,
      "cloth",
      [
        [-9, 775, 0, 94, 46],
        [-11, 790, 0, 89, 43],
        [-13, 801, 0, 67, 41],
        [-12, 815, 0, 49, 41],
        [-8, 835, 0, 34, 33],
        [-2, 856, 0, 32, 35],
        [5, 875, 0, 36, 40],
        [4, 887, 0, 39, 41],
      ],
      {
        joints: [
          [0, 0.42, bone.neck],
          [0.53, 1, bone.head],
        ],
      },
    ),
  );
  for (const s of sides) {
    // The sternomastoid runs obliquely from behind the ear into the
    // collar. Continue the slope of the trapezius out to the sleeve.
    m.addLoft(
      form(
        bone.chest,
        0x303251,
        "cloth",
        [
          [24, 787, 18 * s, 9, 6],
          [21, 807, 21 * s, 11, 8],
          [11, 829, 26 * s, 8, 6],
          [-3, 852, 29 * s, 7, 5],
          [-15, 880, 30 * s, 5, 4],
        ],
        {
          axis: [1, 0, 0],
          joints: [
            [0, 0.52, bone.neck],
            [0.55, 1, bone.head],
          ],
        },
      ),
    );
    m.addLoft(
      form(
        bone.chest,
        indigo,
        "cloth",
        [
          [-15, 814, 23 * s, 21, 18],
          [-17, 797, 58 * s, 25, 19],
          [-12, 784, 88 * s, 32, 21],
          [-8, 771, 116 * s, 31, 20],
        ],
        {
          axis: [1, 0, 0],
          joints: [[0.52, 1, s > 0 ? bone.arm : bone.offArm]],
        },
      ),
    );
    // Shoulder seam to back vent. The box fold in the back opens at the
    // scapula then travels diagonally into the compressed side of the sash.
    const coat = (
      y: number,
      w: number,
      d: number,
      pull: number,
      blend: number,
    ): Row => [
      bone.chest,
      [
        [0.68, 0.65],
        [0.32, 0.91],
        [-0.4, 0.91],
        [-0.82, 0.69],
        [-0.67, 0.59],
        [-0.94, 0.49],
        [-1, 0],
      ].map(([x, u], i) => [
        d * x - 5,
        y + pull * [0.1, 0.74, 1, 0.86, 0.7, 0.55, 0][i],
        s * w * u,
      ]),
      bone.lumbar,
      blend,
    ];
    p.strip(
      "cloth",
      [indigo, 0x202b4c, 0x364970, midnight, indigo, 0x2a395f],
      [
        coat(799, 72, 49, -5, 0),
        coat(775, 100, 64, -8, 0),
        coat(738, 91, 70, -15, 0),
        coat(681, 88, 66, 7 * s, 0.18),
        coat(652, 81, 61, 13 * s, 0.65),
        coat(628, 76, 57, 12 * s, 0.92),
        coat(595, 71, 53, 0, 1),
      ],
      s,
    );
    // One cloth surface from the clavicle to the obi. The two chest
    // lobes part at the sternum, flatten under the arm and flow into
    // the oblique costal margin. The waist folds compress on one side.
    const chest: Row[] = sections(
      [
        // Height, breadth, sternum, pectoral peak, side depth, lateral rise, lumbar weight
        [808, 54, 28, 32, 19, -8, 0],
        [789, 93, 44, 51, 33, 6, 0],
        [781, 101, 52, 60, 40, 7, 0],
        [770, 105, 57, 62, 43, 3, 0],
        [744, 104, 65, 75, 54, -5, 0],
        [721, 100, 66, 76, 55, -6, 0],
        [704, 94, 63, 66, 48, 1, 0.04],
        [695, 91, 62, 62, 45, 5, 0.08],
        [678, 87, 60, 62, 44, -2, 0.22],
        [657, 80, 55, 56, 39, -10, 0.57],
        [633, 73, 51, 49, 34, 6 * s, 0.86],
        [613, 72, 49, 46, 33, -5 * s, 0.98],
        [592, 77, 50, 47, 32, 0, 1],
      ],
      2,
    ).map(([y, w, d, peak, side, rise, weight]) => [
      bone.chest,
      [
        [d, y, 0],
        [peak - 2, y - 1, s * w * 0.28],
        [peak, y + rise * 0.38, s * w * 0.49],
        [side, y + rise * 0.8, s * w * 0.79],
        [side * 0.49, y + rise, s * w * 0.94],
        [-8, y + rise, s * w],
        [-39, y + rise * 0.7, s * w * 0.81],
      ],
      bone.lumbar,
      Math.max(0, Math.min(1, weight)),
    ]);
    p.strip(
      "cloth",
      [0x273858, 0x3c5074, 0x314469, 0x263758, 0x1f2d4d, midnight],
      chest,
      s,
    );
    // Cross the left lapel over the right. Place piping and lining on
    // the same rows as the cloth so they cannot drift apart in a twist.
    const lapel: Row[] = sections(
      [
        [19, 805, 49, 16, 0],
        [52, 786, 55, 17, 0],
        [63, 771, 50, 17, 0],
        [75, 747, 41, 18, 0],
        [77, 725, 27, 18, 0],
        [68, 704, 8, 17, 0.05],
        [64, 693, -2, 17, 0.1],
        [62, 681, -12, 17, 0.21],
        [58, 654, -32, 16, 0.58],
        [46, 626, -48, 15, 0.87],
        [34, 598, -55, 12, 1],
      ],
      3,
    ).map(([x, y, z, w, b]) => [
      bone.chest,
      [
        [-1, -1],
        [-0.8, 1],
        [-0.62, 2],
        [0.68, 3],
        [1, 0],
        [1, -7],
      ].map(([u, v]) => [
        x + (s > 0 ? 8 : 3) + v - u * z * 0.15,
        y,
        s * (z + w * u),
      ]),
      bone.lumbar,
      Math.max(0, Math.min(1, b)),
    ]);
    const band = (i: number, j: number) =>
      lapel.map(([a, pts, b, f]): Row => [a, pts.slice(i, j + 1), b, f]);
    p.strip("cloth", 0xd1c4b2, band(0, 1), s);
    p.strip("brass", gold, band(1, 2), s);
    p.strip(
      "cloth",
      [s > 0 ? blue : indigo, 0x243358, midnight],
      band(2, 5),
      s,
    );
  }
  m.addLoft(
    form(
      bone.hips,
      wine,
      "cloth",
      [
        [-4, 542, 0, 109, 80],
        [-4, 559, 0, 103, 76],
        [-3, 590, 0, 86, 63],
        [-4, 606, 0, 81, 59],
      ],
      { sides: 24, bevel: 0.26, joints: [[0.16, 1, bone.lumbar]] },
    ),
  );
  for (const s of sides) {
    m.addLoft(
      form(
        bone.hips,
        s > 0 ? silk : cinnabar,
        "cloth",
        [
          [-81, 573, 0, 12, 7],
          [-55, 579, 80 * s, 13, 7],
          [1, 584, 93 * s, 12, 6],
          [50, 579, 56 * s, 12, 7],
          [68, 570, 7 * s, 10, 5],
        ],
        {
          axis: [0, 1, 0],
          joints: [
            [0, 0.49, bone.lumbar],
            [0.5, 1, bone.hips],
          ],
        },
      ),
    );
  }
  m.addLoft(
    form(
      bone.hips,
      red,
      "cloth",
      [
        [-79, 558, 17, 10, 12],
        [-86, 573, 14, 23, 14],
        [-86, 590, 9, 19, 15],
        [-78, 596, 7, 10, 9],
      ],
      { bevel: 0.38 },
    ),
  );
  m.addLoft(
    form(
      bone.hips,
      brass,
      "brass",
      [
        [66, 552, 4, 1, 3],
        [69, 571, 4, 15, 5],
        [62, 590, 4, 1, 3],
      ],
      { steps: 1, bevel: 0.32 },
    ),
  );
}

function streamers(
  m: Sculpt,
  p: Panels,
  scarf: number,
  tails: number[],
  belt: number,
) {
  // A bias-cut cowl, pulled up behind the jaw and tucked at the front.
  for (const s of sides) {
    const loop = (
      y: number,
      w: number,
      d: number,
      slant: number,
      twist: number,
      blend: number,
    ): Row => [
      bone.chest,
      [
        [1, 0],
        [0.94, 0.33],
        [0.83, 0.63],
        [0.62, 0.82],
        [0.36, 0.96],
        [0, 1],
        [-0.28, 1],
        [-0.61, 0.86],
        [-0.81, 0.74],
        [-0.94, 0.41],
        [-1, 0],
      ].map(([x, u]) => [d * x - 2, y - slant * x + s * u * twist, s * w * u]),
      bone.neck,
      blend,
    ];
    p.strip(
      "cloth",
      wine,
      [
        loop(785, 48, 54, 10, 0, 0),
        loop(805, 59, 61, 14, -3, 0.5),
        loop(820, 37, 40, 9, 0, 0.93),
      ],
      -s,
    );
    p.strip(
      "cloth",
      red,
      [
        loop(789, 49, 55, 14, 0, 0),
        loop(792, 58, 66, 18, -3, 0.16),
        loop(798, 62, 68, 19, -5, 0.31),
        loop(806, 60, 64, 17, -7, 0.53),
        loop(811, 54, 55, 15, -8, 0.66),
      ],
      -s,
    );
    p.strip(
      "cloth",
      silk,
      [
        loop(801, 55, 61, 12, 5, 0.39),
        loop(804, 61, 67, 12, 6, 0.52),
        loop(810, 62, 67, 13, 6, 0.66),
        loop(820, 52, 55, 11, 3, 0.84),
        loop(830, 46, 49, 10, 1, 0.92),
        loop(830, 36, 39, 10, 0, 0.92),
        loop(820, 28, 30, 7, 0, 0.89),
      ],
      -s,
    );
  }
  // Each cross-section carries its own edge direction and fold depth.
  // Roll the silk through edge-on between the two broad windward faces.
  function tail(i: number, stations: number[][]) {
    const chain = [bone.neck, scarf, tails[2 * i], tails[2 * i + 1]];
    const rows: Row[] = sections(stations, 6).map(
      ([x, y, z, dy, dz, skew, fold, phase]) => {
        const t = Math.min(3, Math.max(0, phase));
        const span = Math.hypot(dy, dz);
        const a = Math.min(2, Math.floor(t));
        return [
          chain[a],
          [-1, -0.94, -0.72, -0.47, -0.23, 0, 0.28, 0.54, 0.78, 0.93, 1].map(
            (u) => {
              const wave = u * Math.PI + x * 0.009 + i;
              const ridge =
                fold *
                (Math.sin(wave) +
                  0.32 * Math.sin(2 * wave + 0.6) +
                  0.24 * u * u);
              return [
                x + u * skew,
                y + dy * u - (ridge * dz) / span,
                z + dz * u + (ridge * dy) / span,
              ];
            },
          ),
          chain[a + 1],
          blendAt(t - a, 0, 1),
        ];
      },
    );
    p.cloth(
      rows,
      1,
      i
        ? [
            wine,
            0xab152b,
            0xbb162b,
            0xc3192a,
            0xcf1e28,
            0xc3192a,
            0xb31729,
            0xc3192a,
            red,
            scarlet,
            0xff5041,
          ]
        : [
            0xc61526,
            0xd51824,
            red,
            0xee2229,
            silk,
            0xf9272a,
            silk,
            0xee2229,
            0xff3426,
            scarlet,
            0xff6840,
          ],
      false,
    );
    p.cloth(
      rows,
      -1,
      i
        ? [
            wine,
            0xad1427,
            0xb1192b,
            0xb61828,
            0xc11a2a,
            0xc3192a,
            0xc11a2a,
            0xb61828,
            0xb1192b,
            red,
            silk,
          ]
        : [
            wine,
            0xbf1523,
            0xd31622,
            0xdd1a24,
            red,
            0xde1726,
            0xd31622,
            0xdd1a24,
            red,
            silk,
            scarlet,
          ],
      false,
    );
  }
  tail(0, [
    [-43, 811, 0, 12, 6, 0, 3, 0],
    [-85, 818, 9, 20, 14, 1, 8, 1],
    [-122, 797, 26, 31, 4, -8, 6, 1.24],
    [-170, 776, 43, 35, -6, -9, 5, 1.53],
    [-214, 774, 53, 27, -14, 3, 4, 1.83],
    [-247, 784, 51, 13, -25, 5, 4, 2],
    [-284, 803, 40, -9, -25, 4, 3, 2.19],
    [-327, 823, 24, -23, -10, 1, 4, 2.43],
    [-376, 832, 5, -23, 3, -6, 4, 2.69],
    [-422, 826, -3, -17, 7, -10, 3, 2.92],
    [-467, 808, -7, -8, 5, -14, 1, 3],
    [-505, 803, -14, -0.5, 0.2, 0, 0, 3],
  ]);
  tail(1, [
    [-47, 811, -11, 14, -8, 0, 4, 0],
    [-95, 788, -29, 19, -12, -5, 5, 1],
    [-152, 731, -47, 22, 1, -12, 5, 1.37],
    [-200, 703, -58, 19, 10, -2, 3, 1.68],
    [-242, 692, -69, 14, 16, 7, 5, 2],
    [-284, 698, -76, 3, 18, 7, 3, 2.23],
    [-326, 709, -79, -13, 11, 2, 3, 2.5],
    [-377, 714, -71, -13, 2, -6, 2, 2.84],
    [-406, 708, -60, -8, -2, -12, 1, 3],
    [-447, 689, -47, -0.4, -0.2, 0, 0, 3],
  ]);
  for (const s of sides) {
    m.addRibbon(
      form(
        bone.hips,
        s > 0 ? red : wine,
        "cloth",
        [
          [-78, 578, 14, 12, 4],
          [-109, 555, s * 21, 21, 7, 1],
          [-128, 505, s * 55, 20, 6, 2.2],
          [-159, 456 + 22 * s, s * 61, 14, 5, 3.7],
          [-216 - 30 * s, 431 + 24 * s, s * 58, 1, 1, 4.5],
        ],
        {
          joints: [[0, 0.73, belt]],
          axis: [0, 0.68, s * 0.73],
          sides: 8,
          amplitude: 0.002,
          pleats: 1.5,
        },
      ),
    );
  }
}

// Joint influences follow bind height, independent of how many control
// rings describe the muscle or how densely we sample the bend.
function blendAt(y: number, top: number, bottom: number) {
  const t = Math.max(0, Math.min(1, (top - y) / (top - bottom)));
  return t * t * (3 - 2 * t);
}

const limbTones = [
  0x394a6d,
  0x354766,
  0x2c395a,
  0x263457,
  0x242e50,
  0x212a48,
  0x1c2340,
  0x171c36,
  midnight,
  0x171a33,
  0x1c203b,
  0x1d223e,
  0x202443,
  0x272f4c,
  0x303b5b,
  0x344061,
];

// Each section sets independent front and back contours. A rotating
// ridge follows the tibia or radius while the belly can move laterally.
function contour(
  s: number,
  z: number,
  [y, front, back, width, drift, ridge, turn]: number[],
): Point[] {
  return limbTones.map((_, j) => {
    const a = (2 * Math.PI * j) / limbTones.length,
      x = Math.cos(a),
      u = Math.sin(a);
    const crest = ridge * Math.max(0, Math.cos(a - turn)) ** 14;
    return [
      (front + back) / 2 + x * ((front - back) / 2 + crest),
      y,
      z + s * (drift + u * (width + crest)),
    ];
  });
}

function hakama(m: Sculpt, p: Panels, s: number) {
  const thigh = s > 0 ? bone.thigh : bone.offThigh,
    knee = thigh + 1,
    foot = thigh + 2,
    z = 56 * s;
  // The two folded returns fan out from the belt, then converge forward
  // at the patella. Pull the back seam up into the hollow of the knee.
  function pleat(
    y: number,
    x: number,
    d: number,
    w: number,
    pull: number,
    fold: number,
    cut: number,
    joint: number,
    next: number = joint,
    blend = 0,
  ): Row {
    const edge = [
      [1, 0],
      [0.89, 0.56],
      [0.49 + pull, 0.88],
      [0.34 + pull, 0.88 - fold],
      [0.28 + pull, 1.04],
      [-0.3 + pull, 1.02],
      [-0.39 + pull, 0.98 - fold],
      [-0.53 + pull, 0.92],
      [-0.95, 0.63],
      [-1.06, 0.07],
      [-0.89, -0.51],
      [-0.44, -0.85],
      [0.19, -0.87],
      [0.77, -0.7],
      [1, 0],
    ];
    return [
      joint,
      edge.map(([a, b]) => [x + d * a, y + cut * a, s * (56 + w * b)]),
      next,
      blend,
    ];
  }
  const hem = pleat(
    310,
    4,
    43,
    41,
    0.1,
    0.03,
    -6,
    thigh,
    knee,
    blendAt(310, 346, 214),
  );
  p.strip(
    "cloth",
    [
      0x202643,
      0x222949,
      midnight,
      ink,
      0x1b2442,
      midnight,
      0x222848,
      0x1b203b,
      midnight,
      0x191e38,
      midnight,
      midnight,
      midnight,
      0x1b2039,
    ],
    [
      pleat(555, -6, 57, 39, -0.15, 0.04, 0, bone.hips),
      pleat(526, -9, 69, 51, -0.12, 0.19, -2, bone.hips, thigh, 0.48),
      pleat(485, -8, 71, 60, -0.06, 0.28, -6, thigh),
      pleat(446, -5, 73, 62, -0.02, 0.3, -7, thigh),
      pleat(413, -2, 70, 61, 0.03, 0.32, -9, thigh),
      pleat(378, 0, 64, 57, 0.09, 0.28, -11, thigh),
      pleat(350, 2, 56, 51, 0.14, 0.22, -11, thigh),
      pleat(
        331,
        4,
        49,
        46,
        0.16,
        0.14,
        -9,
        thigh,
        knee,
        blendAt(331, 346, 214),
      ),
      pleat(
        320,
        4,
        47,
        44,
        0.13,
        0.08,
        -8,
        thigh,
        knee,
        blendAt(320, 346, 214),
      ),
      hem,
    ],
    s,
  );
  p.strip(
    "cloth",
    ink,
    [hem, pleat(312, 4, 36, 33, 0, 0, -6, thigh, knee, blendAt(310, 346, 214))],
    s,
  );
  // Carry the vastus medialis into the inside condyle. Narrow the back
  // of the knee under the patella, then rise into the two calf heads.
  // The tibial crest turns inward on its way to the instep.
  const leg = sections(
    [
      [390, 35, -32, 29, 0, 1, 0.8],
      [361, 39, -34, 33, -1, 2, 0.6],
      [335, 40, -32, 34, -1, 2, 0.45],
      [316, 40, -33, 36, -1, 2, 0.2],
      [302, 41, -33, 37, 0, 3, 0.08],
      [291, 43, -32, 37, 1, 5, 0],
      [280, 44, -31, 38, 1, 6, 0],
      [268, 42, -30, 36, 1, 5, 0],
      [255, 37, -32, 33, 0, 4, 0.1],
      [242, 33, -38, 33, 1, 4, 0.17],
      [224, 30, -48, 35, 2, 5, 0.26],
      [202, 27, -54, 36, 1, 5, 0.27],
      [186, 25, -55, 35, -1, 5, 0.21],
      [165, 23, -52, 32, -2, 4, 0.16],
      [143, 21, -46, 29, -2, 4, 0.08],
      [115, 19, -36, 24, -1, 3, 0],
      [87, 18, -28, 20, 0, 2, -0.09],
      [68, 18, -24, 19, 0, 1, -0.12],
      [53, 20, -23, 22, 1, 1, -0.1],
      [42, 23, -24, 23, 1, 1, 0],
      [31, 21, -21, 19, 0, 0, 0],
    ],
    3,
  );
  const rows: Row[] = leg.map((key) => {
    const y = key[0],
      pts = contour(s, z, key);
    // Medial calf descends below the lateral head. Moving the back
    // seam off centre leaves a hollow between tendon and tibial crest.
    for (const [j, pt] of pts.entries()) {
      const a = (2 * Math.PI * j) / pts.length;
      const u = Math.sin(a),
        x = Math.cos(a);
      const calf = Math.exp(-(((y - 194 - 16 * u) / 42) ** 2));
      const patella = Math.exp(-(((y - 281) / 21) ** 2));
      pt[0] += Math.min(x, 0) * calf * (6 * Math.abs(u) - 2);
      pt[1] += patella * (7 * Math.abs(u) - 3 * x);
      pt[2] += s * (calf * (4 * u - 1) + patella * u * 2);
    }
    if (y > 150) return [thigh, pts, knee, blendAt(y, 346, 214)];
    return [knee, pts, foot, blendAt(y, 84, 34)];
  });
  p.cloth(rows, s, limbTones);
  sandals(m, p, foot, s);
}

function sandals(m: Sculpt, p: Panels, foot: number, s: number) {
  const z = 56 * s;
  // Cut the sole flat under the heel and the ball. The arch is raised
  // inside, with a small rocker beyond the toes.
  // Use a horizontal tread even where the arch rises sharply. A swept
  // frame here would tilt the heel and push its corners below the road.
  const last = sections(
    [
      // x, contact height, welt height, outside and inside half-widths
      [-41, 5, 17, 10, 10],
      [-37, 1, 17, 21, 20],
      [-30, 0, 17, 26, 24],
      [-14, 0, 17, 28, 26],
      [-4, 1, 18, 27, 24],
      [9, 7, 20, 25, 18],
      [21, 10, 21, 25, 16],
      [34, 7, 19, 28, 21],
      [48, 1, 16, 32, 28],
      [61, 0, 15, 34, 33],
      [76, 0, 15, 33, 34],
      [90, 2, 16, 29, 32],
      [101, 6, 19, 19, 26],
      [107, 10, 21, 6, 15],
    ],
    3,
  );
  const sole: Row[] = last.map(([x, ground, top, outside, inside]) => {
    const level = Math.max(0, ground);
    return [
      foot,
      [
        [x, top, z - s * inside * 0.88],
        [x, top - 2, z - s * inside],
        [x, top - 5, z - s * inside],
        [x, level + 2, z - s * inside * 0.96],
        [x, level, z - s * inside * 0.84],
        [x, level, z + s * outside * 0.84],
        [x, level + 2, z + s * outside * 0.96],
        [x, top - 5, z + s * outside],
        [x, top - 2, z + s * outside],
        [x, top, z + s * outside * 0.88],
        [x, top, z - s * inside * 0.88],
      ],
    ];
  });
  p.strip(
    "cloth",
    [
      0xd49551,
      0xa36843,
      ink,
      midnight,
      0x161321,
      midnight,
      ink,
      0xa36843,
      0xd49551,
      0x70402e,
    ],
    sole,
    -s,
  );
  for (const [i, sign] of [
    [0, -1],
    [sole.length - 1, 1],
  ]) {
    const [, pts] = sole[i];
    const [x, , top] = last[i];
    p.strip(
      "cloth",
      ink,
      [sole[i], [foot, pts.map(() => [x, top - 6, z])]],
      -sign * s,
    );
  }
  // A rounded heel counter, raised instep and a broad ball under the
  // split tabi. Keep the Achilles narrow above the heel.
  m.addLoft(
    form(
      foot,
      0x272a47,
      "cloth",
      [
        [-38, 27, z, 12, 9],
        [-31, 31, z, 21, 15],
        [-21, 34, z, 25, 19],
        [-6, 37, z, 25, 22],
        [9, 38, z, 24, 21],
        [22, 35, z + s * 2, 23, 17],
        [37, 30, z + s * 2, 26, 14],
        [53, 27, z, 30, 13],
        [66, 25, z, 31, 11],
        [74, 24, z, 27, 9],
      ],
      { bevel: 0.34, sides: 16 },
    ),
  );
  for (const side of sides) {
    const h = side === s ? 46 : 53;
    m.addLoft(
      form(
        foot,
        0x353956,
        "cloth",
        [
          [-5, h + 17, z + side * 14, 5, 5],
          [-4, h + 6, z + side * 20, 7, 9],
          [-3, h, z + side * 21, 7, 10],
          [0, h - 7, z + side * 19, 6, 9],
          [6, h - 13, z + side * 14, 3, 6],
        ],
        { sides: 10 },
      ),
    );
    m.addLoft(
      form(
        foot,
        0x73394a,
        "cloth",
        [
          [-34, 20, z + side * 18, 5, 3],
          [-27, 27, z + side * 24, 6, 3],
          [-13, 32, z + side * 26, 6, 3],
          [5, 42, z + side * 26, 6, 3],
          [17, 51, z + side * 18, 6, 3],
          [22, 55, z, 5, 3],
        ],
        { axis: [-0.6, 1, 0], sides: 8 },
      ),
    );
  }
  for (const toe of sides) {
    const big = toe < 0,
      v = z + s * (big ? -20 : 11),
      w = big ? 12 : 20;
    m.addLoft(
      form(
        foot,
        0x394263,
        "cloth",
        [
          [53, 26, v, w * 0.73, 11],
          [69, 26, v, w, 12],
          [84, 25, v, w, 10],
          [big ? 96 : 92, 25, v, w * 0.81, 9],
          [big ? 102 : 98, 25, v, w * 0.44, 6],
        ],
        { bevel: 0.54, sides: 10, steps: 2 },
      ),
    );
    m.addLoft(
      form(
        foot,
        0x995039,
        "cloth",
        [
          [5, 18, z + toe * 22, 5, 3],
          [21, 33, z + toe * 26, 6, 4],
          [37, 42, z + toe * 20, 6, 4],
          [52, 42, z + toe * 9 - s * 4, 5, 4],
          [66, 38, z - s * 8, 5, 4],
          [74, 18, z - s * 8, 3, 2],
        ],
        { axis: [-1, 1, 0], sides: 8, bevel: 0.36 },
      ),
    );
  }
}

function sleeve(p: Panels, s: number) {
  const arm = s > 0 ? bone.arm : bone.offArm,
    elbow = arm + 1,
    hand = arm + 2,
    z = s * 117;
  // The lateral deltoid yields to the forward biceps. Behind it the
  // triceps tapers into the olecranon. The extensor mass sweeps across
  // the outside of the elbow before narrowing to the wrist.
  const profile = sections(
    [
      [803, 10, -13, 10, -8, 0, 1],
      [792, 24, -29, 24, -11, 1, 1.4],
      [774, 33, -36, 32, -3, 2, 1.4],
      [744, 34, -39, 35, 0, 3, 1.5],
      [715, 31, -42, 34, 2, 4, 1.6],
      [694, 34, -41, 31, 1, 3, 1.5],
      [672, 39, -38, 30, 0, 3, 0.73],
      [652, 36, -33, 28, -1, 3, 0.52],
      [629, 27, -28, 23, -2, 2, 0.38],
      [615, 24, -29, 23, -1, 1, 0.6],
      [602, 22, -31, 25, 0, 2, 1.2],
      [591, 24, -29, 24, 1, 3, 1.1],
      [578, 28, -26, 26, 2, 3, 0.94],
      [558, 32, -25, 28, 2, 3, 0.75],
      [538, 31, -23, 27, 1, 4, 0.6],
      [512, 25, -20, 23, 0, 3, 0.43],
      [486, 20, -17, 18, 0, 2, 0.28],
      [469, 17, -16, 16, 0, 1, 0.2],
      [461, 13, -12, 12, 0, 0, 0],
      [456, 8, -8, 8, 0, 0, 0],
    ],
    3,
  );
  const armRows: Row[] = profile.map((key) => {
    const y = key[0],
      points = contour(s, z, key);
    if (y > 510) return [arm, points, elbow, blendAt(y, 652, 548)];
    return [elbow, points, hand, blendAt(y, 478, 444)];
  });
  p.cloth(armRows, s, limbTones);

  // The sleeve hangs lower behind the arm. Turn the hem back inside
  // to keep a dark opening around the fitted undersleeve.
  const cuff = (y: number, w: number, d: number, drop: number): Row => {
    const points = [
      [1, 0],
      [0.84, 0.64],
      [0.31, 1],
      [0.12, 0.87],
      [-0.49, 1.03],
      [-1, 0.69],
      [-1.06, 0],
      [-0.84, -0.81],
      [0.14, -0.97],
      [0.86, -0.62],
      [1, 0],
    ];
    return [
      arm,
      points.map(([x, u]) => [
        x * d,
        y + drop * x,
        s * (117 + u * w - Math.max(0, y - 775) * 0.31),
      ]),
    ];
  };
  p.strip(
    "cloth",
    [
      indigo,
      0x33456a,
      midnight,
      indigo,
      0x1d2a4c,
      midnight,
      indigo,
      midnight,
      midnight,
      indigo,
    ],
    [
      cuff(814, 0.25, 0.25, 0),
      cuff(811, 17, 20, 0),
      cuff(802, 31, 35, 0),
      cuff(787, 44, 47, 0),
      cuff(768, 49, 51, 0),
      cuff(749, 49, 51, 3),
      cuff(730, 49, 52, 7),
      cuff(708, 49, 55, 13),
    ],
    s,
  );
  p.strip(
    "cloth",
    midnight,
    [
      cuff(708, 49, 55, 13),
      cuff(700, 50, 56, 14),
      cuff(701, 42, 48, 13),
      cuff(722, 30, 35, 4),
    ],
    s,
  );
  p.strip(
    "cloth",
    0x7887a0,
    [cuff(709, 49.5, 55.5, 13), cuff(706, 50, 56, 13)],
    s,
  );

  // A fitted wrap follows the same radius and ulna as the sleeve.
  // Keep the elbow clear and let the leading edge turn with the wrist.
  const wrap = (key: number[], lift: number): Row => {
    const [y, front, back, width, drift, ridge, turn] = key;
    const pts = contour(s, z, [
      y,
      front + lift,
      back - lift,
      width + lift,
      drift,
      ridge,
      turn,
    ]);
    pts.push(pts[0]);
    return y > 510
      ? [arm, pts, elbow, blendAt(y, 652, 548)]
      : [elbow, pts, hand, blendAt(y, 478, 444)];
  };
  const wrapRows = profile.filter(([y]) => y <= 558 && y >= 469);
  p.strip(
    "lacquer",
    [
      0x344569,
      0x3c5074,
      0x2e4265,
      indigo,
      0x212c4c,
      0x1f2643,
      ink,
      ink,
      ink,
      ink,
      ink,
      midnight,
      midnight,
      indigo,
      indigo,
      0x2f3b5a,
    ],
    wrapRows.map((key, i) => wrap(key, i ? 1.2 : 0.2)),
    s,
  );
  const end = wrapRows[wrapRows.length - 1];
  p.strip(
    "brass",
    brass,
    [wrap([end[0] + 3, ...end.slice(1)], 2), wrap(end, 2)],
    s,
  );
}

function hands(
  m: Sculpt,
  p: Panels,
  r: Rig,
  palm: Bone,
  bind: (node: Bone) => number,
) {
  // Each phalanx pivots at its own knuckle. The sword-side finger arcs
  // surround the same oval section as the tsuka, even under wrist roll.
  const glove = 0x43263a,
    leather = 0x945040;
  function digit(parent: Bone, base: number, name: string, path: Station[]) {
    let joint = parent;
    const joints: Vec3[] = [];
    for (const [i, index] of [1, 3, 5].entries()) {
      const [x, y, z] = path[index];
      const origin =
        i === 0 ? [0, 440, parent === palm ? 117 : -117] : path[index - 2];
      joint = secondaryJoint(joint, name + i, [
        (x - origin[0]) / 1000,
        (y - origin[1]) / 1000,
        (z - origin[2]) / 1000,
      ]);
      const id = bind(joint);
      joints.push([index / 7 - 0.13, index / 7 + 0.13, id]);
    }
    m.addLoft(
      form(base, leather, "cloth", path, {
        axis: [1, 0, 0],
        bevel: 0.22,
        creaseDegrees: 55,
        steps: 3,
        sides: 10,
        joints,
      }),
    );
  }
  // A cupped fan of metacarpals. The heel of the palm is deep at the
  // wrist, then flattens and rolls away towards the little finger.
  const xs = [21, 6.5, -7.5, -20],
    widths = [7.35, 7.4, 6.85, 6.1];
  const gripLine = [442, 437, 434, 436],
    freeLine = [411, 405, 409, 418];
  function metacarpals(holding: boolean) {
    const joint = holding ? bone.hand : bone.offHand;
    const elbow = holding ? bone.elbow : bone.offElbow;
    const line = holding ? gripLine : freeLine;
    const base = holding ? 117 : -117;
    const rows: Row[] = [];
    for (const [y, center, width, depth, fan, w] of holding
      ? [
          [476, base, 14, 14, 0, 0],
          [465, 116, 19, 17, 0, 0.23],
          [458, 111, 25, 15, 0.1, 0.86],
          [451, 105, 29, 11, 0.27, 1],
          [445, 101, 30, 9, 0.61, 1],
          [439, 100, 28, 7, 1, 1],
        ]
      : [
          [476, base, 14, 14, 0, 0],
          [459, -117, 18, 16, 0, 0.43],
          [443, -117, 23, 16, 0.04, 0.97],
          [429, -119, 28, 14, 0.17, 1],
          [417, -120, 30, 11, 0.63, 1],
          [410, -121, 27, 8, 1, 1],
        ]) {
      const points: Point[] = [];
      for (const face of sides) {
        const order = face < 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
        for (const i of order) {
          for (const edge of [-1, 0, 1]) {
            const x = ((xs[i] + edge * face * widths[i] * 0.88) * width) / 30;
            const h =
              y + fan * (line[i] - (holding ? 439 : 410) + Math.abs(edge) * 2);
            const cup = (x / width) ** 2;
            const z =
              center +
              cup * (holding ? 3 : 6) * fan +
              face * (depth * (1 - 0.44 * cup) + (edge === 0 ? 2 : 0) * fan);
            points.push([x, h, z]);
          }
        }
      }
      rows.push([elbow, points, joint, w]);
    }
    const dyes = widths.flatMap(() => [glove, 0x663446, 0x51293d]);
    p.cloth(rows, -1, [...dyes, ...Array(12).fill(0x603044)]);
  }
  metacarpals(true);
  metacarpals(false);
  // Thenar pad bridges the thumb web and the cupped palm.
  for (const [joint, y, z] of [
    [bone.hand, 458, 121],
    [bone.offHand, 436, -108],
  ]) {
    m.addLoft(
      form(
        joint,
        0x773b41,
        "cloth",
        [
          [-5, y + 3, z, 9, 7],
          [6, y, z + 2, 13, 10],
          [16, y - 3, z + 4, 11, 9],
          [23, y - 9, z + 7, 6, 6],
        ],
        { axis: [0, 0, 1], bevel: 0.16 },
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    const x = xs[i],
      w = widths[i],
      h = gripLine[i];
    // Each proximal knuckle bears against the far side. The pads turn
    // up the near face with the index tucked beneath the thumb.
    const squeeze = [0, 0.55, 1, 1.7][i],
      lean = [1.3, 0.8, 0.3, -0.1][i];
    digit(palm, bone.hand, "grip" + i + "-", [
      [x * 0.92, h + 10, 101, w + 0.8, w + 0.5],
      [x, h, 100 + i * 0.6, w + 0.7, w + 1],
      [x + lean, 430, 104, w - 0.4, w],
      [x + lean, 422 + squeeze, 109, w + 0.1, w + 0.6],
      [x + lean - 1, 422 + squeeze, 119, w - 0.35, w - 0.3],
      [x - 1, 426 + squeeze, 127, w, w + 0.15],
      [x - 2, 435 + squeeze, 132, w - 0.45, w - 0.65],
      [x - 4, [442, 445, 446, 444][i], 130, w - 2, 3.3],
    ]);
    // A suspended index, a lower middle finger and two progressively
    // flexed ulnar fingers. The tips converge towards the thenar pad.
    const k = freeLine[i],
      spread = [13, 3, -4, -8][i];
    const [py, pz, dy, dz, tx, ty, tz] = [
      [387, -125, 370, -117, 37, 358, -106],
      [380, -116, 366, -102, 9, 369, -87],
      [387, -111, 381, -93, -9, 392, -83],
      [401, -105, 403, -91, -21, 414, -87],
    ][i];
    digit(r.offHand, bone.offHand, "free" + i + "-", [
      [x * 0.86, k + 13, -119, w + 1.2, w + 0.8],
      [x, k, -121 + (i === 3 ? 3 : 0), w + 0.7, w + 1.35],
      [x + spread * 0.45, (k + py) / 2, (pz - 122) / 2, w - 0.4, w - 0.5],
      [x + spread * 0.85, py, pz, w + 0.3, w + 0.35],
      [x + spread, (py + dy) / 2, (pz + dz) / 2, w - 0.65, w - 0.75],
      [x + spread, dy, dz, w - 0.3, w - 0.15],
      [(tx + x + spread) / 2, (ty + dy) / 2, (tz + dz) / 2, w - 1, w - 1],
      [tx, ty, tz, 3.5, 3],
    ]);
  }
  digit(palm, bone.hand, "thumb", [
    [-5, 460, 122, 10, 10],
    [8, 458, 128, 12, 11],
    [20, 453, 132, 11, 10],
    [24, 445, 136, 9.5, 9],
    [19, 438, 140, 8.8, 8],
    [11, 434, 141, 8, 7.5],
    [3, 432, 140, 7, 6],
    [-3, 432, 137, 4, 3],
  ]);
  digit(r.offHand, bone.offHand, "freeThumb", [
    [5, 448, -113, 10, 11],
    [17, 438, -107, 12, 12],
    [28, 431, -102, 10, 9],
    [37, 427, -96, 9, 9],
    [42, 422, -90, 7.5, 7],
    [44, 415, -85, 7, 7],
    [42, 407, -82, 6.5, 6],
    [39, 403, -82, 3.5, 3],
  ]);
}

function fittings(m: Sculpt, p: Panels, belt: number) {
  const grip = (
    color: number,
    material: Material,
    path: Station[],
    opts: Finish = {},
  ) =>
    m.addLoft(
      form(bone.weapon, color, material, path, { axis: [0, 1, 0], ...opts }),
    );
  // The ray skin is continuous underneath two counter-wound silk bands.
  // Alternate which ribbon rides high at each crossing of the oval.
  grip(
    0xffdeb0,
    "cloth",
    [
      [-110, 440, 117, 10.5, 8.4],
      [40, 440, 117, 10.5, 8.4],
    ],
    { sides: 16, steps: 1 },
  );
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      for (const dir of sides) {
        const high = (i % 2 ? 1 : -1) * dir;
        const rows: Row[] = [];
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8 - 0.5) * Math.PI,
            y = Math.sin(a),
            z = Math.cos(a);

          const x = -100 + 16 * i + dir * y * 8;
          const radius = 1.1 + high * 0.48 * Math.abs(y),
            w = 3.45 + Math.abs(y) * 1.45;
          rows.push([
            bone.weapon,
            [-w, -w + 0.9, 0, w].map((u, j) => {
              const h = radius + [0, 0.35, 0.54, 0][j];
              return [x + u, 440 + (10 + h) * y, 117 + s * (8 + h) * z];
            }),
          ]);
        }
        p.strip(
          "cloth",
          high > 0
            ? [0x916177, 0x4b344e, 0x292039]
            : [0x684460, 0x32213e, 0x1e182f],
          rows,
          s,
        );
      }
    }
  }
  for (const x of [-116, 34]) {
    grip(
      brass,
      "brass",
      [
        [x, 440, 117, 12, 10],
        [x + 2, 440, 117, 14, 12],
        [x + 9, 440, 117, 13, 11],
      ],
      { steps: 1, sides: 12 },
    );
  }
  // Pierced plum blossom guard. The iron core leaves negative space
  // inside the gilt perimeter, with a washer on either side.
  grip(
    ink,
    "lacquer",
    [
      [43, 440, 117, 18, 16],
      [45, 440, 117, 20, 18],
      [50, 440, 117, 18, 16],
    ],
    { sides: 30, steps: 1, pleats: 5, amplitude: 0.13 },
  );
  for (const x of [41, 50])
    grip(
      gold,
      "brass",
      [
        [x, 440, 117, 18, 14],
        [x + 2, 440, 117, 18, 14],
      ],
      { steps: 1 },
    );
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const petal = (t: number, r: number, w: number): Station => [
      46 + 0.085 * r * Math.sin(a + t),
      440 + r * Math.cos(a + t),
      117 + r * Math.sin(a + t),
      w,
      w * 0.83,
    ];
    grip(
      brass,
      "brass",
      [
        petal(-0.5, 16, 3.3),
        petal(-0.56, 27, 2.6),
        petal(-0.49, 37, 3.2),
        petal(-0.24, 43, 3.6),
        petal(0, 40, 3),
        petal(0.24, 43, 3.6),
        petal(0.49, 37, 3.2),
        petal(0.56, 27, 2.6),
        petal(0.5, 16, 3.3),
      ],
      { axis: [1, 0, 0], steps: 3, sides: 7 },
    );
    grip(
      gold,
      "brass",
      [
        petal(0, 16, 3),
        petal(0, 24, 1.7),
        petal(0, 28, 3.6),
        petal(0, 31, 0.7),
      ],
      {
        axis: [1, 0, 0],
        sides: 7,
        steps: 2,
      },
    );
  }
  grip(
    brass,
    "brass",
    [
      [52, 440, 117, 15, 8],
      [56, 440, 117, 16, 7],
      [73, 440, 117, 13, 5],
    ],
    { bevel: 0.65, steps: 1, sides: 8, creaseDegrees: 32 },
  );
  // Hang behind the near hip on a folded sageo. The free hand crosses
  // the far side of the obi during the descending cut.
  m.addLoft(
    form(
      bone.hips,
      wine,
      "cloth",
      [
        [-34, 572, 74, 21, 12],
        [-56, 573, 91, 23, 12],
        [-80, 579, 101, 22, 13],
        [-102, 581, 114, 19, 10],
        [-129, 579, 130, 15, 7],
      ],
      { axis: [0, 1, 0], bevel: 0.28, pleats: 4, amplitude: 0.09 },
    ),
  );
  m.addLoft(
    form(
      bone.hips,
      red,
      "cloth",
      [
        [-79, 596, 94, 9, 8],
        [-89, 595, 110, 11, 9],
        [-94, 581, 119, 12, 12],
        [-91, 563, 115, 11, 10],
        [-83, 558, 98, 9, 7],
      ],
      { axis: [1, 0, 0], bevel: 0.37 },
    ),
  );
  m.addRibbon(
    form(
      bone.hips,
      cinnabar,
      "cloth",
      [
        [-93, 577, 108, 13, 5],
        [-86, 541, 111, 17, 6, 1.1],
        [-93, 512, 121, 13, 5, 2],
        [-137, 469, 130, 8, 4, 3.5],
        [-148, 454, 129, 0.6, 1, 4],
      ],
      {
        axis: [-1, 0, 0],
        joints: [[0.19, 1, belt]],
        sides: 7,
        pleats: 1.5,
        amplitude: 0.0015,
      },
    ),
  );
  const saya: Station[] = [
    [-108, 598, 134, 16, 9],
    [-154, 570, 137, 16, 9],
    [-274, 513, 146, 16, 9],
    [-417, 454, 153, 14, 8],
    [-567, 410, 157, 12, 8],
  ];
  const axis: Vec3 = [0, 1, 0];
  m.addLoft(
    form(bone.hips, 0x100f20, "lacquer", saya, {
      axis,
      bevel: 0.32,
      gloss: 0.68,
    }),
  );
  for (const [a, b] of [
    [0, 1],
    [4, 3],
  ]) {
    const [x, y, z, w, d] = saya[a],
      [u, v, t] = saya[b];
    const f = 12 / Math.hypot(u - x, v - y, t - z);
    m.addLoft(
      form(
        bone.hips,
        brass,
        "brass",
        [
          [x, y, z, w + 1, d + 1],
          [x + (u - x) * f, y + (v - y) * f, z + (t - z) * f, w + 1, d + 1],
        ],
        { axis, steps: 1 },
      ),
    );
  }
  m.addLoft(
    form(
      bone.hips,
      cinnabar,
      "cloth",
      [
        [-36, 578, 83, 13, 8],
        [-72, 585, 94, 12, 8],
        [-102, 589, 113, 11, 7],
        [-123, 599, 130, 8, 6],
        [-133, 587, 146, 8, 6],
        [-133, 565, 140, 9, 6],
        [-118, 562, 114, 9, 6],
        [-76, 565, 77, 13, 6],
        [-50, 574, 57, 12, 6],
      ],
      { axis: [1, 0, 0] },
    ),
  );
}

function steel(p: Panels) {
  // One section per change in curvature. Hold the back almost straight
  // past the yokote while the edge climbs steeply to the trail socket.
  // x, spine, shinogi, bevel shoulder, ha, half thickness
  const blade = [
    [65, 452, 446, 432, 428, 4.3],
    [164, 453, 447, 433, 429, 4.1],
    [270, 456, 450, 436, 432, 3.9],
    [374, 462, 456, 443, 439, 3.7],
    [455, 469, 463, 451, 447, 3.5],
    [512, 477, 471, 460, 456, 3.3],
    [534, 481, 475, 466, 462, 3.1],
    [548, 483, 478, 471, 467, 2.5],
    [560, 485, 482, 478, 475, 1.65],
    [570, 487, 487, 487, 487, 0],
  ];
  const steps = 8;
  const samples = sections(blade, steps);
  const spine: Row[] = samples.map(([x, y, , , , w]) => [
    bone.weapon,
    [
      [x, y, 117 + w * 0.52],
      [x, y, 117 - w * 0.52],
    ],
  ]);
  p.strip("steel", 0x637198, spine, -1);
  for (const s of sides) {
    // The temper boundary undulates within the plane of the ji. Its
    // highlight and the ha share vertices along the entire cutting line.
    const face: Row[] = samples.map(([x, back, ridge, bevel, edge, w]) => {
      const point = (y: number, d: number): Point => [x, y, 117 + s * w * d];
      const t = 0.74 + 0.055 * Math.sin(x * 0.103) + 0.04 * Math.sin(x * 0.201);
      return [
        bone.weapon,
        [
          point(back, 0.52),
          point(ridge + (back - ridge) * 0.14, 0.95),
          point(ridge, 1),
          point(ridge + (bevel - ridge) * t, 1 - 0.56 * t),
          point(bevel, 0.44),
          point(edge, 0),
        ],
      ];
    });
    const band = (start: number, end: number): Row[] =>
      face.map(([b, pts]) => [b, pts.slice(start, end + 1)]);
    const ji = band(0, 4);
    const yokote = 6 * steps;
    p.strip(
      "steel",
      [0x202e4c, 0xc9f4ff, 0x86b1da, 0xcbeaff],
      ji.slice(0, yokote + 1),
      s,
    );
    p.strip(
      "steel",
      [0x455878, 0xe9ffff, 0xb4d9f4, 0xe2f8ff],
      ji.slice(yokote),
      s,
    );
    p.strip("emissive", 0xf7fdff, band(4, 5), s);
  }
}

export function createHero(engine: RigEngine = defaultMotion().engine) {
  const r = makeRig({ heroic: engine.bind });
  r.hair.position.set(-0.032, 0.087, 0);
  r.scarf.position.set(-0.053, -0.008, 0);
  r.tail.position.set(-0.081, 0.044, 0.014);
  r.tip.position.set(0.57, 0.047, 0);

  // The remaining palette slots are local to this mesh. Keep them in
  // creation order so secondary controls never alias a Rust body joint.
  const bindings: Record<number, Bone> = {};
  let next = engine.bind.length / 3;
  function bind(node: Bone) {
    bindings[next] = node;
    return next++;
  }
  const hair = bind(r.hair),
    scarf = bind(r.scarf),
    belt = bind(r.tail);
  const tails: number[] = [];
  for (let i = 0; i < 2; i++) {
    const root = secondaryJoint(r.scarf, "silk" + i, [
      -0.105,
      i ? -0.07 : -0.038,
      i ? -0.049 : 0.037,
    ]);
    const end = secondaryJoint(root, "silkEnd" + i, [
      -0.132,
      i ? 0.004 : 0.033,
      i ? -0.033 : 0.006,
    ]);
    root.userData.flex = [1, 0.54 + i * 0.21, i ? -1 : 1];
    end.userData.flex = [3, 0.87 - i * 0.24, i ? -1 : 1];
    tails.push(bind(root), bind(end));
  }
  const panels = new Panels();
  porcelain(panels);
  const m = engine.beginMesh();
  crown(m, hair);
  haori(m, panels);
  streamers(m, panels, scarf, tails, belt);
  for (const s of sides) {
    sleeve(panels, s);
    hakama(m, panels, s);
  }
  const palm = secondaryJoint(r.weapon, "swordPalm", [0, 0, 0]);
  bindings[bone.hand] = bindings[bone.weapon] = palm;
  hands(m, panels, r, palm, bind);
  fittings(m, panels, belt);
  steel(panels);
  appendWasmMesh(r, m.finishMesh(), bindings);
  panels.finish(r, bindings);

  finishRig(r);
  // Seat the haft inside the wrist. Rotate the palm, its finger chain and
  // the entire sword about the tip so the trail stays on the kissaki.
  palm.rotation.y = -0.025;
  palm.position
    .copy(r.tip.position)
    .applyQuaternion(palm.quaternion)
    .negate()
    .add(r.tip.position);
  return r;
}
