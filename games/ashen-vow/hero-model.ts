import { defaultMotion } from "./rig-motion.ts";
import {
  bone,
  sdfOp,
  type SdfBrush,
  type Profile,
  type RigEngine,
  type Section as Station,
  type Vec3,
} from "./wasm-rig.ts";
import {
  Bone,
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

const slate = 0x42597d,
  piping = 0xa7b4c8,
  indigo = 0x263457,
  midnight = 0x11162f,
  blue = 0x405785,
  wine = 0x86132b,
  cinnabar = 0xc9191b,
  silk = 0xf5232a,
  silver = 0xeeeafa,
  ash = 0xb6abc9,
  brass = 0xe8a24b;
const sides = [-1, 1] as const;

// Plates split normals at each ridge. Soft cloth shares them across
// the pleats and can vary joint influence along a single cross-section.
type Row = [
  joint: number,
  points: Point[],
  next?: number,
  weight?: number,
  columnWeights?: number[],
];

class Panels {
  private positions: number[] = [];
  private triangles: number[] = [];
  private colors: number[] = [];
  private surface: number[] = [];
  private joints: number[] = [];
  private weights: number[] = [];

  strip(
    surface: Material | Material[],
    dye: number | number[],
    rows: Row[],
    facing = 1,
  ) {
    for (let j = 0; j < rows[0][1].length - 1; j++) {
      const material = Array.isArray(surface) ? surface[j] : surface;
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
      const rgb = typeof dye === "number" ? dye : dye[j];
      for (const [
        i,
        [bone, points, next = bone, weight = 0, columnWeights],
      ] of rows.entries()) {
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
          const w = columnWeights?.[k] ?? weight;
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
          else if (material === "cloth")
            this.triangles.push(a - 2, a, a + 1, a + 1, a - 1, a - 2);
          else this.triangles.push(a - 2, a, a - 1, a - 1, a, a + 1);
        }
      }
    }
  }

  cloth(
    rows: Row[],
    s: number,
    tones: number[],
    shade?: (y: number, x: number, column: number) => number,
  ) {
    const count = tones.length;
    for (const [
      i,
      [joint, points, next = joint, weight = 0, weights],
    ] of rows.entries()) {
      const start = this.positions.length / 3;
      for (let j = 0; j < count; j++) {
        const [x, y, z] = points[j],
          rgb = tones[j],
          value = shade?.(y, x, j) ?? 1;
        this.positions.push(x / 1000, y / 1000, z / 1000);
        this.colors.push(
          ((rgb >> 16) / 255) * value,
          (((rgb >> 8) & 255) / 255) * value,
          ((rgb & 255) / 255) * value,
        );
        this.surface.push(1, 0.18, materials.cloth);
        const w = weights?.[j] ?? weight;
        this.joints.push(joint, next, 0, 0);
        this.weights.push(1 - w, w, 0, 0);
        if (!i || j === count - 1) continue;
        const a = start + j,
          b = a + 1;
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

// Keep brush coordinates in the same thousandths as the forged and woven parts.
// Only the kernel consumes model units. Rotation stays in radians.
function units([x, y, z]: Vec3): Point {
  return [x / 1000, y / 1000, z / 1000];
}
function body(engine: RigEngine, min: Vec3, max: Vec3, grid: Vec3) {
  const field = engine.sdf.begin(units(min), units(max), grid);
  return {
    oval(center: Vec3, radii: Vec3, brush: SdfBrush, rotation?: Vec3) {
      field.ellipsoid(units(center), units(radii), { ...brush, rotation });
    },
    stroke(a: Vec3, b: Vec3, ra: number, rb: number, brush: SdfBrush) {
      field.capsule(units(a), units(b), ra / 1000, rb / 1000, brush);
    },
    block(
      center: Vec3,
      half: Vec3,
      radius: number,
      brush: SdfBrush,
      rotation?: Vec3,
    ) {
      field.box(units(center), units(half), radius / 1000, {
        ...brush,
        rotation,
      });
    },
    extract: () => field.extract(),
  };
}
function fabric(
  boneA: number,
  color: number,
  k: number,
  boneB = boneA,
): SdfBrush {
  return { boneA, boneB, color, k: k / 1000, material: materials.cloth };
}
function cut(k: number): SdfBrush {
  return { op: sdfOp.subtract, k: k / 1000 };
}
function paint(color: number, surface: Material = "cloth"): SdfBrush {
  return { op: sdfOp.paint, color, material: materials[surface] };
}

// Scale the entire assembled head around the chin, including the skin
// at each hair root. The neck and the scarf retain their bind size.
function fitHead(g: BufferGeometry) {
  return g.scale(0.93, 0.93, 0.93).translate(0, 0.853 * 0.07, 0);
}

function porcelain(engine: RigEngine) {
  const { oval, stroke, block, extract } = body(
    engine,
    [-8, 846, -73],
    [114, 1000, 73],
    [43, 55, 51],
  );
  const glaze = { boneA: bone.head, color: ivory, material: materials.mask };
  const rouge = { ...paint(0xe21b19, "mask"), k: 0.003 };
  // Hollow the back against the hood after drawing the muzzle out from
  // the bridge. The chin turns back underneath the black nose.
  oval([29, 932, 0], [54, 57, 57], glaze);
  oval([53, 899, 0], [29, 43, 33], { ...glaze, k: 0.014 }, [0, 0, 0.28]);
  stroke([76, 925, 0], [89, 887, 0], 10, 11, { ...glaze, k: 0.009 });
  for (const s of sides) {
    oval([51, 903, 38 * s], [28, 15, 16], { ...glaze, k: 0.009 }, [
      0,
      0.48 * s,
      -0.33,
    ]);
    stroke([79, 918, 13 * s], [37, 943, 51 * s], 7, 4, { ...glaze, k: 0.006 });
  }
  block([-45, 920, 0], [52, 90, 80], 6, cut(4));
  oval([-1, 924, 0], [48, 57, 49], cut(5));
  for (const s of sides) {
    // Swept eye, rising towards the temple. Use the same local frame
    // for the chisel, dark lining and the reflected line inside the lid.
    const tilt: Vec3 = [-0.54 * s, -0.76 * s, 0.11];
    const eye: Vec3 = [71, 916, 37 * s];
    oval(eye, [17, 8, 36], cut(2.4), tilt);
    oval(eye, [20, 9, 38], { ...paint(0x150c23, "mask"), k: 0.004 }, tilt);
    oval(
      [62, 915, 29 * s],
      [13, 1.6, 15],
      { ...paint(scarlet, "emissive"), k: 0.003 },
      tilt,
    );
    // Paired cheek slashes and a forked flame above the bridge.
    oval([55, 896, 44 * s], [15, 3.7, 31], rouge, [-0.71 * s, -0.84 * s, 0.1]);
    oval([51, 886, 38 * s], [13, 2.3, 21], rouge, [-0.72 * s, -0.87 * s, 0.03]);
    oval([71, 953, 19 * s], [17, 25, 4.9], rouge, [0.48 * s, -0.21 * s, 0.51]);
    stroke([81, 933, 4 * s], [73, 954, 18 * s], 1, 5, rouge);
  }
  block([80, 950, 0], [8, 5, 5], 1, rouge, [Math.PI / 4, 0, 0]);
  oval([99, 889, 0], [5, 4, 9], paint(ink, "lacquer"));
  return extract();
}

function hinge(g: BufferGeometry, i: number, first: number, w: number) {
  g.getAttribute("skinIndex").setXYZW(i, first, first + 1, 0, 0);
  g.getAttribute("skinWeight").setXYZW(i, 1 - w, w, 0, 0);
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

function jacket(engine: RigEngine) {
  const { oval, stroke, block, extract } = body(
    engine,
    [-100, 510, -165],
    [102, 906, 165],
    [32, 64, 53],
  );
  const chest = bone.chest;
  // Box the rib cage above the sash, then slope the shoulder seam up
  // toward the collar. Keep the armholes independent of the sleeves.
  block([-4, 617, 0], [54, 66, 70], 30, fabric(bone.lumbar, midnight, 0));
  block([-5, 717, 0], [65, 72, 96], 41, fabric(chest, slate, 18));
  stroke(
    [-12, 791, 0],
    [3, 863, 0],
    41,
    33,
    fabric(chest, midnight, 16, bone.head),
  );
  for (const s of sides) {
    stroke(
      [-13, 803, 21 * s],
      [-7, 774, 113 * s],
      33,
      35,
      fabric(chest, slate, 15),
    );
    oval([39, 738, 42 * s], [31, 55, 53], fabric(chest, 0x526b8e, 10), [
      0.32 * s,
      0,
      -0.13,
    ]);
    stroke([62, 764, 10 * s], [43, 783, 85 * s], 9, 7, fabric(chest, blue, 5));
    stroke(
      [49, 701, 14 * s],
      [33, 692, 71 * s],
      18,
      21,
      fabric(chest, 0x405878, 8),
    );
    stroke(
      [-59, 752, 40 * s],
      [-48, 646, 39 * s],
      16,
      10,
      fabric(chest, 0x394e6f, 8),
    );
  }
  stroke([65, 755, 0], [70, 693, 0], 5, 6, cut(4));
  stroke([47, 621, -48], [71, 674, 34], 4, 8, cut(5));
  stroke([53, 639, 44], [55, 615, -16], 9, 3, cut(5));
  const g = extract();
  const position = g.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) * 1000;
    if (y < 755) hinge(g, i, bone.lumbar, blendAt(y, 608, 700));
    const surface = g.getAttribute("ao_gloss_mat");
    surface.setX(i, 0.32 + 0.68 * surface.getX(i));
  }
  return g;
}

// Follow half the local rotation to keep the elbow and knee round
// through flexion. Let the compressed cloth spread across the joint.
function bendControl(parent: Bone, distal: Bone) {
  const center = secondaryJoint(
    parent,
    distal.name + "Fold",
    distal.position.toArray(),
  );
  center.updateMatrix = function () {
    const q = distal.quaternion;
    this.quaternion.identity().slerp(q, 0.5);
    this.scale.set(1, 1, 1 + 0.13 * (q.x * q.x + q.z * q.z));
    Bone.prototype.updateMatrix.call(this);
  };
  return center;
}

function bendRow(
  proximal: number,
  center: number,
  points: Point[],
  pivot: number,
  reach: number,
): Row {
  return [
    center,
    points,
    points[0][1] >= pivot ? proximal : proximal + 1,
    0,
    points.map(([, y]) => blendAt(Math.abs(y - pivot), 0, reach)),
  ];
}

const contour = [
  [1, 0],
  [0.88, 0.53],
  [0.52, 0.88],
  [0, 1],
  [-0.55, 0.9],
  [-0.9, 0.51],
  [-1, 0],
  [-0.89, -0.5],
  [-0.5, -0.86],
  [0, -1],
  [0.52, -0.87],
  [0.9, -0.48],
  [1, 0],
];
function sleeve(p: Panels, s: number) {
  const arm = s > 0 ? bone.arm : bone.offArm;
  // Start under the collar, round over the deltoid, then fall away
  // from the triceps in a loose fluted hem.
  const bell = ([y, z, front, back, width, rake, fullness]: number[]): Row => {
    const points: Point[] = Array.from({ length: 33 }, (_, j) => {
      const a = (j * Math.PI) / 16,
        x = Math.cos(a),
        u = Math.sin(a);
      const gather = Math.exp(-5 * (1 + x));
      const fall = Math.exp(-(((a - 1.99 + (y - 736) * 0.003) / 0.15) ** 2));
      const pleat =
        fullness *
        (4 * Math.sin(4 * a + y * 0.017) -
          8 * fall +
          gather * (7 * Math.sin(8 * a + y * 0.012) + 4 * Math.cos(5 * a)));
      return [
        x * ((x > 0 ? front : back) + pleat) - 5,
        y + rake * x - fullness * (9 * gather + 4 * Math.sin(3 * a)),
        s * (z + u * (width + pleat)),
      ];
    });
    // Keep the inner seam on the clavicle while the outer crown rises.
    return [
      bone.chest,
      points,
      arm,
      0,
      points.map(([, h, d]) =>
        Math.max(blendAt(h, 815, 747), blendAt(Math.abs(d), 85, 168)),
      ),
    ];
  };
  const rows = sections(
    [
      [792, 68, 14, 18, 15, 0, 0],
      [820, 91, 26, 28, 29, 0, 0],
      [825, 114, 32, 34, 26, 1, 0],
      [818, 124, 43, 44, 37, 1, 0.1],
      [801, 128, 51, 53, 49, 2, 0.19],
      [778, 130, 55, 57, 55, 4, 0.36],
      [746, 130, 55, 60, 56, 7, 0.58],
      [716, 130, 53, 65, 58, 10, 0.82],
      [691, 130, 57, 70, 61, 13, 1],
    ],
    3,
  ).map(bell);
  const tones = Array.from({ length: 33 }, (_, j) => {
    const u = Math.sin((j * Math.PI) / 16);
    return u < -0.1
      ? midnight
      : j === 13
        ? 0x202d50
        : j === 12 || j === 4
          ? 0x61799c
          : u > 0.5
            ? slate
            : 0x374969;
  });
  p.cloth(rows, s, tones);
  const edge = bell([685, 130, 58, 71, 62, 13, 1]);
  p.cloth(
    [rows[rows.length - 1], edge],
    s,
    tones.map(() => piping),
  );
  p.cloth(
    [
      edge,
      bell([680, 130, 59, 72, 63, 13, 1]),
      bell([678, 130, 57, 70, 61, 13, 1]),
      bell([680, 130, 52, 65, 56, 13, 1]),
      bell([704, 128, 30, 36, 30, 8, 0.4]),
    ],
    s,
    tones.map(() => midnight),
  );
}

function kote(p: Panels, m: Sculpt, s: number, center: number) {
  const arm = s > 0 ? bone.arm : bone.offArm,
    elbow = arm + 1;
  // Biceps and triceps peak at different heights. Carry the
  // humeral flares into the ulna, pinching the inner sleeve on the bias.
  const rows = sections(
    [
      // height, forward reach, back reach, half breadth, lateral offset
      [804, 29, 33, 27, 0],
      [775, 47, 51, 48, 5],
      [739, 42, 46, 44, 6],
      [706, 35, 40, 37, 3],
      [682, 39, 41, 36, 3],
      [656, 41, 34, 34, 2],
      [638, 34, 30, 30, 1],
      [621, 24, 28, 25, 0],
      [612, 24, 30, 26, 0],
      [607, 26, 35, 28, 0],
      [602, 15, 40, 29, 0],
      [598, 17, 44, 28, 0],
      [595, 22, 42, 27, 0],
      [586, 28, 32, 26, 0],
      [572, 36, 28, 31, 0],
      [557, 35, 28, 32, 0],
      [523, 24, 23, 23, 0],
      [487, 17, 18, 17, 0],
      [462, 13, 14, 14, 0],
    ],
    2,
  ).map(([y, f, b, w, offset]) => {
    const points: Point[] = Array.from({ length: 25 }, (_, j) => {
      const a = (j * Math.PI) / 12,
        x = Math.cos(a),
        u = Math.sin(a);
      const extensor = Math.exp(-(((y - 570) / 24) ** 2)) * Math.max(0, u * x);
      const condyle = Math.exp(-(((y - 606 - 5 * u) / 9) ** 2)) * u ** 6;
      // Leave a narrow crest on the ulna. The tendon beside it
      // runs obliquely down from the lower edge of the triceps.
      const flex = s < 0 ? blendAt(y, 642, 615) * blendAt(y, 568, 590) : 0;
      const side = x * (1 - 2 * flex);
      const reach = x > 0 ? f + flex * (b - f) : b + flex * (f - b);
      const point = Math.exp(-(((y - 598) / 9) ** 2)) * Math.max(0, -side);
      const crease =
        Math.exp(-(((y - 608 + side * 8) / 3.6) ** 2)) *
        blendAt(side, -0.45, 0.4);
      return [
        x * reach + extensor * 7 + s * point * (16 * u ** 2 - 1.5 * x ** 6),
        y,
        s * (117 + offset + u * (w + extensor * 10 + condyle * 4 - crease * 8)),
      ];
    });
    return bendRow(arm, center, points, 600, 48);
  });
  p.cloth(
    rows,
    s,
    [
      indigo,
      0x35456a,
      0x3d5278,
      0x374b70,
      0x304367,
      indigo,
      0x293960,
      0x2e4061,
      indigo,
      0x1e294b,
      0x202944,
      midnight,
      midnight,
      midnight,
      ink,
      ink,
      ink,
      ink,
      midnight,
      midnight,
      midnight,
      0x1e2846,
      indigo,
      indigo,
      indigo,
    ],
    (y, x) => {
      x *= s;
      const pinch = Math.exp(-(((y - 608 + x * 0.39) / 3.6) ** 2));
      const tip = Math.exp(-(((y - 598) / 9) ** 2)) * blendAt(x, -16, -34);
      return 1 - 0.62 * pinch * blendAt(x, -15, 8) + 0.41 * tip;
    },
  );
  const shell = (y: number, f: number, b: number, w: number, slant: number) => {
    const points: Point[] = contour.map(([x, u]) => [
      x * (x > 0 ? f : -b),
      y + slant * x,
      s * (117 + w * u),
    ]);
    return bendRow(arm, center, points, 600, 48);
  };
  const lip = shell(558, 38, -31, 36, -4),
    cuff = shell(490, 21, -22, 22, -5);
  p.strip("steel", 0x657280, [shell(563, 30, -24, 27, -4), lip], s);
  p.strip(
    [
      "lacquer",
      "lacquer",
      "lacquer",
      "leather",
      "leather",
      "steel",
      "lacquer",
      "leather",
      "leather",
      "lacquer",
      "lacquer",
      "lacquer",
    ],
    [
      0x232638, 0x343947, 0x212433, 0x12141d, 0x16151e, 0x485061, 0x15151e,
      0x11121a, 0x181823, 0x191c26, 0x2c303d, 0x202332,
    ],
    [
      lip,
      shell(551, 37, -32, 36, -5),
      shell(531, 29, -27, 29, -7),
      shell(503, 21, -22, 22, -6),
      cuff,
    ],
    s,
  );
  const rim = shell(486, 21, -22, 22, -5);
  p.strip("brass", brass, [cuff, rim], s);
  p.strip(
    "lacquer",
    midnight,
    [rim, shell(486, 16, -17, 16, -5), shell(496, 15, -16, 15, -5)],
    s,
  );
  // A raised extensor splint sweeps from the thumb side to the wrist.
  p.strip(
    ["steel", "lacquer"],
    [0x99acb8, 0x3d4555],
    [
      [31, 553, 18],
      [30, 547, 19],
      [21, 526, 18],
      [10, 495, 15],
    ].map(
      ([x, y, z]): Row => [
        elbow,
        [
          [x + 3, y, s * (117 + z - 6)],
          [x + 2, y, s * (117 + z + 2)],
          [x - 6, y, s * (117 + z + 7)],
        ],
      ],
    ),
    s,
  );

  // The braid dives into eyelets on either edge of the outer splint.
  // Offset the crossing strands by one cord thickness.
  for (let i = 0; i < 3; i++) {
    const y = 544 - 18 * i,
      w = 34 - 6 * i;
    for (const dir of sides) {
      const lace: Station[] = [-1, -0.72, 0, 0.72, 1].map((t) => {
        const h = -dir * t * 8;
        const radius = w + 0.31 * h - 4 * t * t;
        const lift = Math.abs(t) === 1 ? -4 : dir > 0 ? 5 - 3 * t * t : 1;
        return [w * 0.52 * t, y + h, s * (117 + radius + lift), 3.2, 2.35];
      });
      m.addLoft(
        form(elbow, dir > 0 ? 0xff4627 : 0xce201c, "cloth", lace, {
          axis: [0, 1, 0],
          sides: 7,
          steps: 2,
        }),
      );
    }
  }
}

function lapelsAndObi(m: Sculpt, p: Panels) {
  for (const s of sides) {
    // Tension from the tucked lapel fans back into the side seam.
    const folds: Row[] = [
      [-59, 709, 60, 1],
      [-40, 683, 89, 6],
      [-6, 660, 90, 8],
      [22, 645, 77, 8],
      [40, 629, 59, 4],
      [38, 600, 43, 1],
    ].map(([x, y, z, d]) => [
      bone.chest,
      [
        [x, y + 21, s * (z - 9)],
        [x, y + 5, s * (z + d)],
        [x, y, s * (z + d - 6)],
        [x, y - 9, s * (z + d - 3)],
        [x, y - 21, s * (z - 15)],
      ],
      bone.lumbar,
      blendAt(y, 700, 608),
    ]);
    p.strip("cloth", [0x31466a, midnight, indigo, ink], folds, s);
    // Cross the left lapel over the right. Place piping and lining on
    // the same rows as the cloth so they cannot drift apart in a twist.
    const lapel: Row[] = sections(
      [
        [19, 805, 49, 16, 0],
        [52, 786, 55, 17, 0],
        [63, 771, 50, 17, 0],
        [72, 747, 41, 19, 0],
        [73, 725, 27, 19, 0],
        [68, 704, 10, 19, 0.05],
        [68, 693, -2, 18, 0.1],
        [65, 681, -12, 18, 0.21],
        [57, 654, -32, 17, 0.58],
        [44, 626, -48, 15, 0.87],
        [34, 598, -55, 12, 1],
        [26, 577, -57, 10, 1],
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
    p.strip("cloth", 0x455372, band(0, 1), s);
    p.strip("cloth", 0xd5d9df, band(1, 2), s);
    p.strip(
      "cloth",
      [s > 0 ? 0x8495ad : 0x596982, 0x374359, midnight],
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
        [-4, 539, 0, 111, 83],
        [-4, 559, 0, 104, 79],
        [-3, 590, 0, 93, 70],
        [-4, 606, 0, 88, 67],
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
          [-55, 579, 85 * s, 13, 7],
          [1, 584, 99 * s, 12, 6],
          [50, 579, 72 * s, 12, 7],
          [72, 570, 7 * s, 10, 5],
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
    // Each turn rolls outward over the previous one, leaving a
    // narrow dark return. Opposing slopes cross below the jaw.
    const lower = loop(797, 66, 70, 20, -8, 0.27);
    const lowerEdge = loop(801, 66, 70, 20, -8, 0.36);
    const middle = loop(810, 67, 70, 14, 8, 0.55);
    const middleEdge = loop(815, 66, 69, 14, 8, 0.66);
    const upper = loop(826, 61, 64, 10, -5, 0.85);
    const lip = loop(843, 56, 56, 10, 2, 0.96);
    const wrap = (dye: number, ...rows: Row[]) =>
      p.strip("cloth", dye, rows, -s);
    wrap(
      cinnabar,
      loop(782, 48, 54, 14, 0, 0),
      loop(789, 61, 67, 18, -6, 0.14),
      lower,
    );
    wrap(scarlet, lower, lowerEdge);
    wrap(wine, lowerEdge, loop(807, 57, 60, 19, -8, 0.5));
    wrap(
      0x98132a,
      loop(794, 56, 58, 14, 8, 0.34),
      loop(800, 65, 68, 14, 8, 0.42),
      middle,
    );
    wrap(red, middle, middleEdge);
    wrap(0xff5b38, middleEdge, loop(818, 64, 67, 14, 8, 0.71));
    wrap(wine, loop(818, 64, 67, 14, 8, 0.71), loop(823, 54, 58, 13, 7, 0.78));
    wrap(
      0xb31426,
      loop(810, 52, 56, 10, -5, 0.65),
      loop(817, 61, 64, 10, -6, 0.74),
      upper,
    );
    wrap(silk, upper, loop(837, 60, 60, 11, -1, 0.93), lip);
    const inside = loop(847, 51, 50, 10, 2, 0.97);
    wrap(0xff5435, lip, inside);
    wrap(wine, inside, loop(842, 32, 34, 8, 0, 0.95));
  }
  // Carry a folded cross-section along the streamer. Interpolate
  // unwrapped angles so each tail can roll past a half-turn without
  // collapsing in width or snapping back through the shorter arc.
  function tail(i: number, stations: number[][]) {
    const chain = [bone.neck, scarf, tails[2 * i], tails[2 * i + 1]];
    const path = sections(stations, 6);
    const side = (face: number): Row[] =>
      path.map(([x, y, z, span, angle, skew, fold, phase], k) => {
        const t = Math.min(3, Math.max(0, phase));
        const a = Math.min(2, Math.floor(t));
        const before = path[Math.max(0, k - 1)];
        const after = path[Math.min(path.length - 1, k + 1)];
        const tangent = new Vector3(
          after[0] - before[0],
          after[1] - before[1],
          after[2] - before[2],
        ).normalize();
        // Rotate the cross-section about the path itself. Each face
        // follows the same crease, including through the two fork tips.
        const width = new Vector3(0, 1, 0)
          .projectOnPlane(tangent)
          .normalize()
          .applyAxisAngle(tangent, -angle);
        const normal = new Vector3().crossVectors(width, tangent);
        const notch =
          blendAt(k, path.length - 14, path.length - 1) * (i ? 24 : 32);
        const points: Point[] = [
          [-1, -0.26],
          [-0.9, -0.48],
          [-0.62, -0.55],
          [0, 0.94],
          [0.52, -0.42],
          [0.91, -0.17],
          [1, 0.04],
        ].map(([u, depth]) => {
          const ridge = depth * fold + face * 0.62;
          return new Vector3(x, y, z)
            .addScaledVector(width, u * span)
            .addScaledVector(normal, ridge)
            .addScaledVector(tangent, -u * skew - (1 - Math.abs(u)) * notch)
            .toArray();
        });
        return [chain[a], points, chain[a + 1], blendAt(t - a, 0, 1)];
      });
    const rows = side(1),
      reverse = side(-1);
    for (const j of [0, 6]) {
      const hem: Row[] = rows.map(([joint, points, next, w], k) => [
        joint,
        [points[j], reverse[k][1][j]],
        next,
        w,
      ]);
      p.strip("cloth", j === 0 ? wine : scarlet, hem, j === 0 ? -1 : 1);
    }
    const end = rows.length - 1;
    p.strip("cloth", wine, [rows[end], reverse[end]]);
    // Split normals along the pressed ridge. The lining is a deeper
    // red when the helix turns the back of the silk toward the camera.
    p.strip(
      "cloth",
      i
        ? [red, 0xb91622, 0xde2123, 0xb51724, 0xe12626, scarlet]
        : [scarlet, 0xd31621, 0xff3327, 0xe61c20, silk, 0xff6840],
      rows,
    );
    p.strip(
      "cloth",
      i
        ? [cinnabar, wine, 0xa91526, 0xce1926, 0xa31323, red]
        : [red, 0xc81721, 0xd61523, 0xf62821, cinnabar, scarlet],
      reverse,
      -1,
    );
  }
  // Centre, half width, roll in radians, bias, fold depth, chain phase.
  tail(0, [
    [-43, 811, 0, 14, 0.46, 0, 3, 0],
    [-85, 823, 9, 25, 0.67, 1, 8, 1],
    [-122, 810, 26, 32, 0.16, -8, 7, 1.24],
    [-170, 793, 43, 35, -0.31, -9, 8, 1.53],
    [-214, 794, 53, 32, -0.83, 3, 5, 1.83],
    [-247, 801, 51, 28, -1.49, 5, 6, 2],
    [-284, 820, 40, 27, -2.31, 4, 6, 2.19],
    [-327, 837, 24, 26, -3.06, 1, 4, 2.43],
    [-376, 843, 5, 23, -3.97, -6, 5, 2.69],
    [-422, 832, -3, 21, -5.28, -6, 5, 2.92],
    [-467, 815, -7, 20, -6.07, -8, 4, 3],
    [-500, 811, -14, 20, -6.16, -9, 3, 3],
  ]);
  tail(1, [
    [-47, 811, -11, 16, -0.56, 0, 4, 0],
    [-95, 800, -29, 24, -0.81, -5, 5, 1],
    [-152, 747, -47, 25, -0.12, -12, 6, 1.37],
    [-200, 721, -58, 24, 0.47, -2, 4, 1.68],
    [-242, 714, -69, 23, 1.23, 7, 5, 2],
    [-284, 716, -76, 22, 2.19, 7, 4, 2.23],
    [-326, 730, -79, 20, 3.39, 2, 3, 2.5],
    [-377, 732, -71, 17, 4.82, -6, 3, 2.84],
    [-411, 721, -60, 16, 5.93, 6, 3, 3],
    [-448, 706, -47, 16, 6.04, 8, 3, 3],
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

// Each leg is cut from one folded sheet. The two innermost edges
// share the front and back rise, then close under the seat. The seam
// stays on the pelvis even when the outer pleats follow a deep lunge.
function hakama(p: Panels, s: number, center: number) {
  const thigh = s > 0 ? bone.thigh : bone.offThigh;
  // Each column tracks one ridge or valley all the way from the
  // waistband into the shin wrap. The two end columns close at the seat.
  function gather(y: number, profile: number[][]) {
    const scale = y > 560 ? 0.78 : 1;
    return profile.flatMap(([x, z, drop = 0]) => [
      x * scale,
      y - drop,
      z * scale,
    ]);
  }
  const waist = gather(577, [
    [61, 0],
    [64, 24],
    [61, 42],
    [50, 41],
    [49, 63],
    [36, 76],
    [12, 85],
    [6, 81],
    [-6, 91],
    [-36, 88],
    [-42, 81],
    [-50, 83],
    [-65, 66],
    [-72, 43],
    [-73, 22],
    [-72, 0],
  ]);

  const hip = gather(506, [
    [60, 0],
    [67, 24],
    [65, 47],
    [52, 44],
    [59, 69],
    [38, 87],
    [14, 101, 5],
    [7, 89, 2],
    [-7, 107],
    [-35, 106, -4],
    [-41, 93],
    [-54, 101],
    [-72, 83],
    [-78, 56],
    [-69, 26],
    [-66, 0],
  ]);
  const seat = gather(447, [
    [0, 0, 11],
    [31, 13],
    [55, 34],
    [46, 36],
    [57, 59],
    [43, 79],
    [29, 103, 7],
    [19, 90, 3],
    [3, 108],
    [-26, 110, -6],
    [-32, 94],
    [-43, 104],
    [-66, 87],
    [-73, 58],
    [-46, 15],
    [0, 0, 11],
  ]);
  const leg = gather(369, [
    [2, 14],
    [28, 16],
    [45, 34],
    [41, 37],
    [50, 54],
    [41, 74],
    [35, 91, 4],
    [24, 81],
    [12, 100],
    [-13, 102, 5 * s],
    [-21, 87],
    [-32, 97],
    [-49, 79],
    [-56, 57],
    [-31, 22],
    [2, 14],
  ]);
  // The pleats fan out from the rise and run out against the kneecap.
  // Keep the last two returns short on the inside of the bend.
  const knee = gather(323, [
    [4, 20],
    [30, 21],
    [41, 35],
    [39, 39],
    [45, 54],
    [41, 70],
    [34, 84],
    [27, 80],
    [18, 95, 5],
    [-9, 97, 7 * s],
    [-18, 86],
    [-28, 90],
    [-36, 77, -8],
    [-42, 56, -9],
    [-25, 28],
    [4, 20],
  ]);
  const tuck = gather(301, [
    [5, 22],
    [26, 27],
    [38, 39],
    [40, 44],
    [42, 55],
    [41, 69],
    [32, 81, 3],
    [26, 82, 4],
    [17, 91, 6],
    [-6, 92, 4],
    [-12, 86],
    [-21, 88],
    [-28, 75, -4],
    [-32, 56, -6],
    [-22, 33],
    [5, 22],
  ]);
  // A flat, slightly canted front plane with chamfered corners.
  const patella = gather(278, [
    [2, 20],
    [27, 25],
    [44, 39],
    [46, 43],
    [47, 56],
    [46, 71],
    [33, 82],
    [26, 85],
    [14, 91],
    [-6, 92],
    [-15, 89],
    [-21, 87],
    [-28, 76],
    [-31, 56],
    [-22, 33],
    [2, 20],
  ]);
  const shin = gather(249, [
    [0, 23],
    [19, 28],
    [29, 39],
    [30, 42],
    [35, 55],
    [31, 68],
    [23, 78],
    [17, 81],
    [9, 85],
    [-7, 88],
    [-17, 87],
    [-24, 84],
    [-33, 74],
    [-37, 56],
    [-27, 34],
    [0, 23],
  ]);
  // The two heads of the calf drop at different heights and converge
  // behind the ankle. Keep the tibial ridge underneath the greave.
  function calf(
    y: number,
    back: number,
    width: number,
    front: number,
    shift: number,
  ) {
    return gather(
      y,
      [
        -1.57, -0.93, -0.49, -0.33, 0, 0.34, 0.68, 0.9, 1.23, 1.73, 2.03, 2.34,
        2.66, 3.14, 3.91, -1.57,
      ].map((a) => {
        const u = Math.sin(a),
          x = Math.cos(a);
        return [
          x * (x > 0 ? front : back),
          56 + width * u + shift * Math.min(0, x) ** 2,
        ];
      }),
    );
  }

  // Stack two short folds behind the knee. The front stays taut.
  function compression(x: number, y: number) {
    const fold = (d: number) =>
      Math.exp(-((d / 5) ** 2)) - 0.85 * Math.exp(-(((d + 6) / 4) ** 2));
    return (
      blendAt(x, 14, -29) *
      (fold(y - 332 - 0.53 * x) + 0.72 * fold(y - 299 + 0.19 * x))
    );
  }

  // Carry the pressed front down to a distinct lower edge. Gather more
  // cloth on the sides where the hem turns back under the kyahan.
  const underKnee = patella.map((v, i) =>
    i % 3 === 1 ? 272 : v * 0.89 + shin[i] * 0.11,
  );
  function hem(y: number, flare: number) {
    return shin.map((v, i) => {
      const j = Math.floor(i / 3);
      const x = shin[3 * j];
      // Small gathers collapse into the binding between pressed panels.
      const pinch = [1, 3, 7, 10, 14].includes(j);
      if (i % 3 === 1) return y + 0.29 * x + (pinch ? 10 : -5) * flare;
      const origin = i % 3 === 0 ? 0 : 56;
      return (
        v +
        (v - origin) *
          flare *
          (pinch ? 0.18 : 1.12) *
          (1 - 0.6 * blendAt(Math.abs(x), 16, 35))
      );
    });
  }
  const steps = 8;
  const trousers = [waist, hip, seat, leg, knee, tuck, patella];
  const lower = [
    calf(224, 42, 32, 27, 3),
    calf(201, 54, 36, 24, 4),
    calf(181, 55, 35, 21, -1),
    calf(157, 46, 29, 19, -2),
    calf(125, 30, 22, 16, -1),
    calf(100, 23, 18, 13, 0),
    calf(84, 21, 17, 12, 0),
    calf(68, 17, 14, 9, 0),
  ];

  const rings = [
    ...sections([...trousers, underKnee], steps).slice(0, -steps),
    underKnee,
    hem(256, 0.22),
    hem(248, 0.36),
    hem(244, 0.29),
    hem(244, 0.04),
    hem(248, -0.1),
    ...sections([shin, ...lower], 2).slice(1),
  ];
  const rows: Row[] = rings.map((row, i) => {
    const points: Point[] = [];
    for (let j = 0; j < 16; j++) {
      let [x, y, z] = row.slice(j * 3, j * 3 + 3);
      // The loose edge hangs below the back of the thigh, away from
      // the raised knee. The ridge above it stays on the bias.
      const fall =
        blendAt(y, 485, 408) *
        blendAt(y, 317, 394) *
        blendAt(x, 4, -48) *
        blendAt(z, 0, 24);
      x -= (s < 0 ? 10 : 4) * fall;
      y -= 10 * fall;
      const fold = compression(x, y);
      points.push([
        x + (6 * fold * x) / 40,
        y,
        s * (z + (7 * fold * (z - 56)) / 40),
      ]);
    }
    // Pin the fork to the pelvis. Below it, pleat the inseam too,
    // since it faces the camera on the leading leg.
    if (i <= 2 * steps) points[0][2] = points[15][2] = 0;
    else points[15] = [...points[0]];
    const folded: Point[] = [];
    for (let j = 0; j < 15; j++) {
      const pt = points[j],
        next = points[j + 1];
      folded.push(pt);
      const inner = j === 0 || j === 1 || j === 14;
      for (const t of inner ? [0.42, 0.65] : [0.09, 0.91]) {
        const edge = pt.map((v, k) => v + (next[k] - v) * t) as Point;
        if (inner) {
          const tension =
            blendAt(edge[1], 475, 419) * blendAt(edge[1], 300, 346);
          edge[2] += s * tension * (t < 0.5 ? 6 : -4);
          edge[0] += (j === 0 ? 6 : 2) * tension * blendAt(edge[1], 448, 352);
        }
        folded.push(edge);
      }
    }
    folded.push(points[15]);
    // Pull from the fork across the loaded thigh, leaving a narrow
    // shadow beneath the diagonal and a wider tension plane above.
    for (const point of folded) {
      const [x, y, z] = point;
      const bias = y - 428 + 1.86 * x;
      const pull =
        blendAt(y, 487, 432) *
        blendAt(y, 319, 360) *
        blendAt(Math.abs(z), 0, 19);
      const ridge =
        pull *
        (8 * Math.exp(-((bias / 19) ** 2)) -
          6 * Math.exp(-(((bias + 19) / 11) ** 2)));
      point[2] += (ridge * (z - s * 56)) / 48;
      point[0] += (ridge * x) / 72;
    }
    if (i <= 3 * steps)
      return [
        bone.hips,
        folded,
        thigh,
        0,
        folded.map(
          ([, h, z]) =>
            blendAt(h, 553, 426) *
            Math.max(blendAt(Math.abs(z), 0, 32), blendAt(h, 435, 372)),
        ),
      ];
    return bendRow(thigh, center, folded, 280, 66);
  });
  // Release the pressed channels above the patella. Across the bend
  // the dye follows the knee plane and the folded edge of the tuck.
  const pleats = rows[0][1].map((_, j) => {
    if ([1, 4, 9, 21, 30, 43].includes(j)) return -0.48;
    if ([2, 5, 6, 18, 24, 33, 44].includes(j)) return 0.44;
    return 0;
  });
  p.cloth(
    rows,
    s,
    pleats.map(() => 0x202e50),
    (y, x, j) => {
      const channel =
        pleats[j] *
        (blendAt(y + 0.42 * x, 301, 345) +
          0.58 * Math.exp(-(((y - 0.29 * x - 253) / 10) ** 2)));
      const cap =
        blendAt(x, 4, 36) * blendAt(y, 312, 287) * blendAt(y, 266, 276);
      const lip = y - 0.29 * x;
      const tension = blendAt(y, 480, 424) * blendAt(y, 315, 355);
      const shadow =
        0.26 * tension * Math.exp(-(((y - 409 + 1.86 * x) / 10) ** 2));
      const cuff = 0.36 * Math.exp(-(((lip - 250) / 5) ** 2));
      return (
        1 +
        channel +
        0.31 * cap +
        cuff -
        shadow +
        0.32 * compression(x, y) -
        0.42 * blendAt(lip, 250, 242)
      );
    },
  );
}

function tabi(engine: RigEngine) {
  const { stroke, oval, block, extract } = body(
    engine,
    [-59, -6, -103],
    [118, 124, 103],
    [64, 48, 74],
  );
  for (const s of sides) {
    const knee = s > 0 ? bone.knee : bone.offKnee,
      foot = knee + 1,
      z = 56 * s;
    // Achilles, lateral and medial malleoli, then the pitched instep.
    stroke([-7, 89, z], [-9, 38, z], 18, 22, fabric(knee, ink, 4, foot));
    stroke([-19, 86, z], [-27, 37, z], 8, 11, fabric(knee, midnight, 6, foot));
    oval([-8, 53, 74 * s], [13, 14, 8], fabric(foot, 0x354363, 5));
    oval([-3, 61, 39 * s], [12, 13, 7], fabric(foot, 0x2e3655, 4));
    block([-16, 32, z], [23, 20, 24], 13, fabric(foot, 0x232a46, 6));
    stroke([1, 54, z], [51, 29, z], 18, 15, fabric(foot, indigo, 6));
    oval([31, 36, z], [36, 16, 24], fabric(foot, 0x2e3a5b, 6), [0, 0, -0.32]);
    // The toe box slopes down from the ball. A longer medial toe
    // flanks the thong, with the smaller toes receding on the outside.
    block(
      [65, 33, z],
      [24, 13, 31],
      8,
      fabric(foot, 0x334564, 4),
      [0, 0, -0.1],
    );
    block([84, 31, 66 * s], [16, 11, 20], 6, fabric(foot, 0x455677, 5), [
      0,
      s * 0.19,
      -0.11,
    ]);
    block([85, 32, 35 * s], [19, 12, 11], 7, fabric(foot, 0x506180, 4));
    block([98, 35, 46 * s], [22, 15, 3], 2, cut(2));
    stroke([68, 47, 48 * s], [74, 40, 88 * s], 2, 3, cut(1));
    oval([21, 1, z], [30, 20, 40], cut(2));
  }
  const g = extract(),
    position = g.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) * 1000;
    const knee = position.getZ(i) > 0 ? bone.knee : bone.offKnee;
    hinge(g, i, knee, blendAt(y, 86, 42));
  }
  return g;
}

function greave(p: Panels, s: number, center: number) {
  const knee = s > 0 ? bone.knee : bone.offKnee;
  // The side wings sweep back over the full calf and recede
  // above the ankle. Split the crest into a bevel and two flutes.
  const shin = (y: number, f: number, w: number, back: number): Row => {
    const rise = blendAt(y, 182, 247);
    const points: Point[] = [];
    for (const side of sides) {
      const wing: Point[] = [
        [-back, y - 14 * rise, s * (56 + side * w * 0.68)],
        [-back * 0.63, y - 11 * rise, s * (56 + side * w * 0.96)],
        [-back * 0.44, y - 9 * rise, s * (56 + side * w)],
        [f * 0.18, y - 4 * rise, s * (56 + side * w * 0.95)],
        [f * 0.61, y + rise, s * (56 + side * w * 0.82)],
        [f * 0.9, y + 8 * rise, s * (56 + side * w * 0.32)],
        [f, y + 12 * rise, s * (56 + side * 2)],
      ];
      points.push(...(side < 0 ? wing : wing.reverse()));
    }
    return bendRow(knee - 1, center, points, 280, 66);
  };
  const lip = shin(242, 37, 36, 29);
  p.strip(
    "steel",
    0x778699,
    [shin(248, 30, 28, 23), shin(246, 36, 35, 28), lip],
    s,
  );
  const wing: Material[] = [
    "leather",
    "steel",
    "lacquer",
    "lacquer",
    "lacquer",
    "lacquer",
  ];
  p.strip(
    [...wing, "steel", ...wing.toReversed()],
    [
      0x13131d, 0x4b5363, 0x191c28, 0x323544, 0x22252f, 0x475061, 0x8c9ba8,
      0x3d4553, 0x1c1f29, 0x303440, 0x181a24, 0x505968, 0x11121b,
    ],
    [
      lip,
      shin(232, 35, 37, 31),
      shin(211, 32, 39, 35),
      shin(190, 29, 40, 36),
      shin(172, 27, 38, 33),
      shin(151, 24, 34, 28),
      shin(121, 21, 25, 21),
      shin(98, 18, 21, 17),
      shin(81, 17, 21, 16),
      shin(78, 14, 17, 13),
    ],
    s,
  );
}

function sandal(p: Panels, s: number) {
  const foot = s > 0 ? bone.foot : bone.offFoot;
  // Roll two overlapping wraps over the ankle bones. The bottom
  // edge follows the same ankle blend as the tabi during toe-off.
  function wrap(y: number, radius: number, rake: number): Row {
    const points: Point[] = contour.map(([x, u]) => [
      -5 + radius * x,
      y + rake * x,
      s * (56 + radius * u),
    ]);
    return [
      foot - 1,
      points,
      foot,
      0,
      points.map(([, h]) => blendAt(h, 86, 42)),
    ];
  }
  const upper = wrap(90, 27, -3),
    fold = wrap(80, 27, -5),
    lower = wrap(77, 28, 2);
  p.strip("leather", 0x754453, [wrap(93, 20, -3), upper], s);
  p.strip(
    "cloth",
    0x882333,
    [upper, fold, wrap(78, 25, -5), wrap(71, 24, 1)],
    s,
  );
  p.strip("cloth", 0xd8402c, [wrap(79, 22, 2), lower], s);
  p.strip("cloth", 0x721c2c, [lower, wrap(68, 26, 3), wrap(66, 21, 3)], s);
  // A leather counter follows the Achilles and drops toward the arch.
  // Both ends disappear beneath the instep cords.
  const heel = (h: number, lift: number, reach: number): Row => [
    foot,
    Array.from({ length: 17 }, (_, j) => {
      const a = Math.PI * (0.25 + (j * 1.5) / 16);
      const x = Math.cos(a),
        z = Math.sin(a);
      return [-14 + x * reach, h + lift * (1 - x) * 0.5, s * (56 + z * 27)];
    }),
  ];
  const rim = heel(24, 22, 27);
  p.cloth([heel(23, 19, 21), rim], s, Array(17).fill(0x485070));
  p.cloth(
    [rim, heel(22, 14, 28), heel(16, 1, 27), heel(14, 0, 21)],
    s,
    Array(17).fill(0x191c34),
  );
  // Two flat geta teeth share the existing foot contact plane. A
  // recessed lamination separates the stained wood from the footbed.
  const rows: Row[] = [
    [-45, 9, 23, 13],
    [-42, 7, 24, 24],
    [-34, 0, 25, 30],
    [-10, 0, 25, 30],
    [-6, 3, 25, 29],
    [-3, 12, 26, 28],
    [20, 13, 27, 26],
    [40, 12, 26, 30],
    [45, 2, 25, 33],
    [49, 0, 25, 35],
    [80, 0, 24, 36],
    [87, 4, 24, 35],
    [102, 8, 25, 31],
    [110, 13, 27, 20],
  ].map(([x, b, t, w]) => {
    const edge = (side: number): Point[] => [
      [x, b, 56 * s + side * (w - 4)],
      [x, b + 3, 56 * s + side * (w - 1)],
      [x, t - 9, 56 * s + side * (w - 1)],
      [x, t - 7, 56 * s + side * (w - 3)],
      [x, t - 6, 56 * s + side * w],
      [x, t - 2, 56 * s + side * w],
      [x, t, 56 * s + side * (w - 2)],
    ];
    const left = edge(-1);
    return [foot, [...left, ...edge(1).reverse(), left[0]]];
  });
  const layers = [0x301e29, 0x895036, 0xc18252, 0x341c27, 0xb76c41, 0xe6a970];
  p.strip("leather", [...layers, 0x533338, ...layers.toReversed(), ink], rows);
  for (const [i, facing] of [
    [0, -1],
    [rows.length - 1, 1],
  ]) {
    const pts = rows[i][1];
    p.strip(
      "leather",
      0x653a30,
      [
        [foot, pts.slice(0, 7)],
        [foot, pts.slice(7, 14).reverse()],
      ],
      facing,
    );
  }
}

function sleeveCrest(m: Sculpt, s: number) {
  // The five lobes echo the piercings of the tsuba. The backing is
  // sunk into the bell so it follows the shoulder across a high cut.
  const arm = s > 0 ? bone.arm : bone.offArm;
  m.addLoft(
    form(
      arm,
      midnight,
      "cloth",
      [
        [-14, 737, 179 * s, 21, 21],
        [-14, 737, 188 * s, 22, 22],
        [-14, 737, 190 * s, 20, 20],
      ],
      { axis: [1, 0, 0], sides: 20, steps: 1 },
    ),
  );
  for (let i = 0; i < 5; i++) {
    const angle = (i * 2 * Math.PI) / 5,
      x = Math.sin(angle),
      y = Math.cos(angle);
    m.addLoft(
      form(
        arm,
        brass,
        "brass",
        [
          [-14 + 3 * x, 737 + 3 * y, 190 * s, 1.5, 1],
          [-14 + 11 * x, 737 + 11 * y, 190 * s, 5, 1.7],
          [-14 + 16 * x, 737 + 16 * y, 190 * s, 2, 1],
        ],
        { axis: [y, -x, 0], sides: 6, steps: 2 },
      ),
    );
  }
}

// Waraji cords dive into the cleft in the tabi. The bindings cross the
// instep, leaving the rocker and the underside of the arch clear.
function ties(m: Sculpt, s: number) {
  const foot = s > 0 ? bone.foot : bone.offFoot;
  const z = s * 56;
  for (const edge of sides) {
    m.addLoft(
      form(
        foot,
        0xb64a32,
        "cloth",
        [
          [-3, 20, z + edge * 29, 4, 3],
          [12, 34, z + edge * 24, 5, 3],
          [24, 48, z + edge * 18, 5, 3],
          [37, 50, z + edge * 10 - 4 * s, 5, 3],
          [57, 48, z - 8 * s, 4, 3],
          [72, 46, z - 9 * s, 4, 3],
          [85, 27, z - 10 * s, 3, 2],
        ],
        { axis: [-1, 1, 0], bevel: 0.4, sides: 8, steps: 2 },
      ),
    );
  }

  // Trace both halves of each loop around the greave. The front
  // climbs the tibial ridge while the return sinks under the calf.
  // Lift just the overpass at the crossing, on both sides of the leg.
  for (const turn of sides) {
    const loop = (shadow: boolean): Station[] => {
      const path: Station[] = [];
      for (const side of sides) {
        const half: Station[] = [
          [-49 - 5 * turn, -25, 0],
          [-42 - 4 * turn, -22, 21],
          [-30, -15, 33],
          [-16, -6, 40],
          [-7, 0, 40],
          [5, 8, 38],
          [17, 16, 30],
          [25 + turn * 3, 22, 15],
          [28 + turn * 4, 24, 0],
        ].map(([x, h, d]) => {
          const cross = Math.exp(-((h / 9) ** 2));
          const lift = shadow ? -0.6 : 3 + (turn > 0 ? 5 * cross : 0);
          const outward = Math.min(1, d / 34);
          return [
            x + Math.sign(x) * lift * (1 - outward),
            195 + turn * h - (shadow ? 3 : 0),
            z + s * side * (d + lift * outward),
            shadow ? 6.6 : 4.6,
            shadow ? 1.95 : 3.65,
          ];
        });
        path.push(...(side < 0 ? half : half.reverse().slice(1)));
      }
      return path;
    };
    for (const shadow of [true, false]) {
      m.addLoft(
        form(
          foot - 1,
          shadow ? 0x0c0c20 : turn > 0 ? 0xff4627 : 0xd8221b,
          "cloth",
          loop(shadow),
          { axis: [0, 1, 0], sides: 8, steps: 3, bevel: 0.22 },
        ),
      );
    }
  }
  m.addLoft(
    form(
      foot - 1,
      brass,
      "brass",
      [
        [-7, 195, z + 44 * s, 5, 5],
        [-7, 195, z + 50 * s, 6, 6],
        [-7, 195, z + 52 * s, 3, 3],
      ],
      { axis: [0, 1, 0], sides: 6, steps: 1 },
    ),
  );
}

function hands(
  panels: Panels,
  engine: RigEngine,
  r: Rig,
  palm: Bone,
  bind: (node: Bone) => number,
  bindings: Record<number, Bone>,
) {
  // Keep the palm and metacarpals in one field. Sweep the articulated
  // digits separately so squeezing the grip never fuses adjacent pads.
  for (const holding of [true, false]) {
    const parent = holding ? palm : r.offHand;
    const joint = holding ? bone.hand : bone.offHand;
    const z = holding ? 117 : -117;
    const { stroke, oval, block, extract } = body(
      engine,
      [-40, holding ? 414 : 388, z - 37],
      [48, 507, z + 37],
      [44, holding ? 46 : 57, 37],
    );
    const glove = 0x2b1924,
      linen = 0xffedc8;
    // Bridge the heel to the two unequal styloids under the cuff. Give
    // the glove enough depth behind the tsuka to support the thumb.
    stroke(
      [0, 484, z],
      [0, 454, z],
      16,
      18,
      fabric(joint - 1, glove, 4, joint),
    );
    for (const side of sides)
      oval(
        [side * 13, side > 0 ? 473 : 479, z],
        [7, 11, 11],
        fabric(joint - 1, 0x654339, 3),
      );
    if (holding) {
      block(
        [0, 450, 103],
        [26, 15, 10],
        7,
        fabric(joint, glove, 5),
        [-0.34, 0, 0.08],
      );
      oval([-14, 454, 117], [15, 12, 15], fabric(joint, 0x533335, 5));
      oval(
        [12, 455, 124],
        [18, 13, 12],
        fabric(joint, 0x704433, 4),
        [0, -0.4, -0.24],
      );
    } else {
      block(
        [0, 432, -119],
        [22, 25, 12],
        9,
        fabric(joint, glove, 5),
        [-0.12, 0, 0.08],
      );
      oval(
        [12, 434, -108],
        [14, 22, 10],
        fabric(joint, 0x413549, 5),
        [0, 0, 0.36],
      );
      oval([-14, 430, -114], [12, 19, 10], fabric(joint, 0x503039, 4));
    }

    const span = holding ? [24, 7, -10, -25] : [22, 6, -11, -25];
    const arc = holding ? [442, 437, 435, 438] : [409, 403, 407, 416];
    for (const [i, x] of span.entries()) {
      const y = arc[i];
      stroke(
        [x * 0.46, holding ? 457 : 450, holding ? 106 : -125],
        [x, y + 2, holding ? 100 : -121],
        6.5,
        i === 3 ? 7.3 : 8.5,
        fabric(joint, 0x593635, 4),
      );
    }
    // Cut the elliptical seat through both pads before laying the
    // finger flats directly against the two sides of the tsuka.
    if (holding) block([0, 440, 117], [42, 11.5, 9.5], 9, cut(1));
    const g = extract();
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) * 1000;
      if (y > 455) hinge(g, i, joint - 1, blendAt(y, 486, 455));
    }
    appendWasmMesh(r, g, bindings);

    const fingers = engine.beginMesh();
    // Opposed turns of linen disappear under the bracer lip. Blend
    // across the same wrist interval as the underlying leather.
    for (const turn of sides) {
      const y = 476 + turn * 5;
      const wrap = (h: number, radius: number): Row => {
        const points: Point[] = contour.map(([x, u]) => [
          x * (radius + 1),
          y + h + turn * 2 * x,
          z + u * radius,
        ]);
        return [
          joint - 1,
          points,
          joint,
          0,
          points.map(([, v]) => blendAt(v, 486, 455)),
        ];
      };
      panels.cloth(
        [wrap(7, 16), wrap(5, 21), wrap(-5, 22), wrap(-7, 17)],
        1,
        contour.map(() => (turn > 0 ? 0xc69d70 : linen)),
      );
    }
    function digit(
      name: string,
      path: [x: number, y: number, z: number, radius: number][],
    ) {
      let node = parent;
      const bones: number[] = [joint];
      for (const [i, index] of [1, 3, 5].entries()) {
        const [x, y, d] = path[index];
        const [a, b, c] = i ? path[index - 2] : [0, 440, z];
        node = secondaryJoint(node, name + i, units([x - a, y - b, d - c]));
        bones.push(bind(node));
      }
      const thumb = name === "thumb" || name === "freeThumb";
      const axis: Vec3 = thumb ? [0, 1, 0] : [1, 0, 0];
      // A continuous leather lining shows through between the three
      // linen sections. Each turn ends just short of the flexion crease.
      fingers.addLoft(
        form(
          joint,
          glove,
          "cloth",
          path
            .slice(0, 7)
            .map(([x, y, d, w]): Station => [x, y, d, w * 0.84, w * 0.78]),
          {
            axis,
            sides: 8,
            steps: 2,
            joints: [
              [0, 2 / 6, bones[1]],
              [2 / 6, 4 / 6, bones[2]],
              [4 / 6, 1, bones[3]],
            ],
          },
        ),
      );
      for (let i = 1; i <= 3; i++) {
        const start = i * 2 - 1;
        const ring = (t: number, scale: number): Station => {
          const j = Math.floor(t),
            a = path[j],
            b = path[j + 1];
          const [x, y, d, w] = a.map((v, k) => v + (b[k] - v) * (t - j));
          return [x, y, d, w * scale, w * scale * 0.93];
        };
        fingers.addLoft(
          form(
            bones[i],
            thumb ? ivory : i === 2 ? 0xdeb685 : linen,
            "cloth",
            [
              ring(start + 0.05, 0.82),
              ring(start + 0.25, 1.03),
              ring(start + 1, 1),
              ring(start + 1.57, i === 3 ? 1.04 : 0.99),
              ring(start + 1.93, i === 3 ? 0.48 : 0.82),
            ],
            { axis, sides: 10, steps: 2, bevel: 0.46 },
          ),
        );
      }
      if (thumb && holding) {
        // The glove seam under the opposing pad keeps the pale thumb
        // legible where it presses across the two nearest fingertips.
        fingers.addLoft(
          form(
            bones[3],
            glove,
            "cloth",
            [
              [12, 439, 142, 8, 6],
              [6, 438, 143, 9, 7],
              [-3, 438, 140, 8, 6],
              [-10, 438, 138, 4, 4],
            ],
            { axis, steps: 2, sides: 8 },
          ),
        );
      }
      if (!thumb) {
        // Cap the exposed joint of each finger. A turned-down bronze
        // edge sits above a wider leather welt, clear of the next digit.
        const [x, y, d, w] = path[holding ? 5 : 1];
        const mount = bones[holding ? 3 : 1];
        for (const metal of [false, true]) {
          const width = w * (metal ? 0.83 : 1);
          const face = d + w * (metal ? 0.98 : 0.76);
          fingers.addLoft(
            form(
              mount,
              metal ? 0xc58040 : glove,
              metal ? "brass" : "cloth",
              [
                [x, y + w, face - 2, width * 0.55, 1],
                [x, y + w * 0.55, face, width, 1.6],
                [x, y - w * 0.32, face - 0.3, width, 2.1],
                [x, y - w, face - 4, width * 0.68, 1.4],
              ],
              { axis, bevel: 0.8, gloss: 0.62, sides: 8, steps: 1 },
            ),
          );
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = span[i],
        w = [7.2, 7.1, 6.6, 5.9][i];
      if (holding) {
        const h = arc[i],
          squeeze = [1, 0, 0.5, 2][i];
        digit("grip" + i + "-", [
          [x * 0.88, h + 10, 102, w + 0.2],
          [x, h, 100, w + 0.5],
          [x + 1, 431, 102, w - 0.4],
          [x + 1, 422 + squeeze, 109, w + 0.2],
          [x, 422 + squeeze, 120, w - 0.45],
          [x - 1, 427 + squeeze, 130, w],
          [x - 2, 437 + squeeze, 132, w - 0.5],
          [x - 4, [445, 447, 448, 446][i], 129, w - 2.2],
        ]);
      } else {
        // A suspended index, a lower middle finger and two progressively
        // flexed ulnar fingers. The tips converge towards the thenar pad.
        const k = arc[i],
          spread = [22, 4, -10, -21][i];
        const [py, pz, dy, dz, tx, ty, tz] = [
          [379, -132, 361, -134, 49, 346, -130],
          [370, -137, 349, -141, 11, 334, -138],
          [377, -134, 357, -135, -21, 343, -125],
          [392, -126, 375, -120, -45, 367, -111],
        ][i];
        digit("free" + i + "-", [
          [x * 0.86, k + 13, -119, w + 1.2],
          [x, k, -121 + (i === 3 ? 3 : 0), w + 0.7],
          [x + spread * 0.45, (k + py) / 2, (pz - 122) / 2, w - 0.4],
          [x + spread * 0.85, py, pz, w + 0.3],
          [x + spread, (py + dy) / 2, (pz + dz) / 2, w - 0.65],
          [x + spread, dy, dz, w - 0.3],
          [(tx + x + spread) / 2, (ty + dy) / 2, (tz + dz) / 2, w - 1],
          [tx, ty, tz, 3.5],
        ]);
      }
    }
    if (holding)
      digit("thumb", [
        [-2, 455, 114, 7],
        [10, 458, 125, 11.5],
        [21, 455, 133, 10],
        [23, 448, 141, 9.6],
        [17, 443, 145, 8.6],
        [8, 441, 146, 8.4],
        [-2, 441, 143, 7.5],
        [-10, 439, 140, 5],
      ]);
    else
      digit("freeThumb", [
        [5, 444, -117, 7],
        [17, 438, -107, 12],
        [29, 435, -101, 10],
        [40, 433, -96, 9],
        [47, 429, -92, 7.5],
        [52, 422, -88, 7],
        [58, 416, -86, 6.5],
        [61, 410, -84, 3.5],
      ]);
    appendWasmMesh(r, fingers.finishMesh(), bindings);
  }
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
    0xfff4d6,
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
            ? [0xf15b39, 0xaa2032, 0x561329]
            : [0xd0362b, 0x82142c, 0x380f27],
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
    const petal = (t: number, radius: number, w: number): Station => {
      const r = radius * 0.82;
      return [
        46 + 0.085 * r * Math.sin(a + t),
        440 + r * Math.cos(a + t),
        117 + r * Math.sin(a + t),
        w,
        w * 0.83,
      ];
    };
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
  r.hair.position.set(-0.032, 0.087, 0).multiplyScalar(0.93);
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
  const palm = secondaryJoint(r.weapon, "swordPalm", [0, 0, 0]);
  bindings[bone.hand] = bindings[bone.weapon] = palm;
  appendWasmMesh(r, jacket(engine), bindings);
  appendWasmMesh(r, tabi(engine));
  appendWasmMesh(r, fitHead(porcelain(engine)));
  hands(panels, engine, r, palm, bind, bindings);
  const head = engine.beginMesh();
  crown(head, hair);
  appendWasmMesh(r, fitHead(head.finishMesh()), bindings);
  const m = engine.beginMesh();
  lapelsAndObi(m, panels);
  for (const s of sides) {
    sleeve(panels, s);
    const elbow = bind(
      s > 0 ? bendControl(r.arm, r.elbow) : bendControl(r.offArm, r.offElbow),
    );
    kote(panels, m, s, elbow);
    sleeveCrest(m, s);
    const knee = bind(
      s > 0 ? bendControl(r.thigh, r.knee) : bendControl(r.offThigh, r.offKnee),
    );
    hakama(panels, s, knee);
    greave(panels, s, knee);
    sandal(panels, s);
    ties(m, s);
  }
  streamers(m, panels, scarf, tails, belt);
  fittings(m, panels, belt);
  steel(panels);
  appendWasmMesh(r, m.finishMesh(), bindings);
  panels.finish(r, bindings);

  finishRig(r);
  // Carry the guard outside the wrist. Rotate the palm, its finger chain and
  // the entire sword about the tip so the trail stays on the kissaki.
  palm.rotation.y = 0.045;
  palm.position
    .copy(r.tip.position)
    .applyQuaternion(palm.quaternion)
    .negate()
    .add(r.tip.position);
  return r;
}
