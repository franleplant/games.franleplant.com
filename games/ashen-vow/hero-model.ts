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
  materials,
  type Material,
  secondaryJoint,
  finishRig,
  flow,
  orb,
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
  cloth = 0x34456d,
  ivory = 0xfff5e3,
  fur = 0xf4edff,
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

function saya(hips: Bone) {
  // The throat sits directly beneath the obi, with the edge turned up.
  const shell: Section[] = flow([
    [0.117, 0.052, 0.138, 0.024, 0.017],
    [0.011, 0.022, 0.147, 0.024, 0.018],
    [-0.133, -0.014, 0.161, 0.023, 0.017],
    [-0.253, -0.039, 0.17, 0.021, 0.015],
    [-0.365, -0.047, 0.178, 0.019, 0.014],
    [-0.388, -0.045, 0.179, 0.013, 0.011],
  ]);
  sweep(hips, 0x221934, shell, 10, 0.66, true, { creaseCaps: true });
  sweep(
    hips,
    0x9f3440,
    shell.map(([x, y, z, w, d]) => [
      x,
      y + w * 0.39,
      z + (d ?? w) * 0.91,
      0.003,
    ]),
    5,
    0.56,
    false,
  );
  for (const i of [0, 2, 3, 8, 9]) {
    const [x, y, z, w, d] = shell[i];
    const dx = i === 0 ? 0.015 : i === 9 ? 0.024 : 0.008;
    sweep(
      hips,
      i === 3 ? wine : gold,
      [
        [x, y, z, w + 0.002, (d ?? w) + 0.002],
        [x - dx, y - (i < 4 ? dx * 0.27 : 0), z, w + 0.002, (d ?? w) + 0.002],
      ],
      9,
      0.87,
      false,
      { creaseCaps: true },
    );
  }
  for (const s of [-1, 1])
    sweep(
      hips,
      red,
      flow([
        [-0.014 + s * 0.027, 0.063, 0.092, 0.008],
        [-0.012 + s * 0.024, 0.046, 0.143, 0.009],
        [-0.006 + s * 0.012, 0.018, 0.168, 0.008],
        [0.001 + s * 0.008, -0.007, 0.15, 0.007],
        [0.006, -0.013, 0.116, 0.006],
      ]),
      6,
      0.18,
      false,
    );
}

function mask(r: Rig) {
  const h = r.head;
  mane(r, fur, 0xb6a7c6, 0.87);
  // The lighter guard hairs curl away from a denser lilac undercoat.
  for (const s of [-1, 1]) {
    for (const [x, y, z, width, lift] of [
      [-0.23, 0.073, 0.084, 0.026, 0.07],
      [-0.164, 0.014, 0.13, 0.024, 0.035],
      [-0.201, -0.036, 0.113, 0.017, -0.039],
    ]) {
      sweep(
        r.hair,
        y < 0 ? 0xe2d2df : ivory,
        flow([
          [0.013, y + 0.006, s * z * 0.7, 0.012],
          [x * 0.32, y + 0.004, s * z, width, 0.019],
          [x * 0.62, y - 0.012, s * (z + 0.009), width * 0.78, 0.014],
          [x * 0.85, y + lift * 0.41, s * (z + 0.016), width * 0.4, 0.01],
          [x, y + lift, s * z, 0],
        ]),
        6,
        0.12,
        false,
      );
    }
  }
  // Narrow temples, high cheek planes and a projecting nose bridge.
  sweep(
    h,
    ivory,
    [
      [0.077, 0.007, 0, 0.027, 0.037],
      [0.063, 0.035, 0, 0.069, 0.073],
      [0.047, 0.077, 0, 0.092, 0.101],
      [0.036, 0.113, 0, 0.104, 0.098],
      [0.024, 0.16, 0, 0.102, 0.091],
      [0.008, 0.201, 0, 0.067, 0.06],
      [0, 0.219, 0, 0.032, 0.032],
    ],
    12,
    0.23,
  );
  sweep(
    h,
    ivory,
    [
      [0.106, 0.137, 0, 0.036, 0.047],
      [0.131, 0.102, 0, 0.037, 0.055],
      [0.152, 0.072, 0, 0.036, 0.052],
      [0.168, 0.045, 0, 0.028, 0.04],
      [0.165, 0.026, 0, 0.016, 0.026],
      [0.153, 0.018, 0, 0.009, 0.014],
    ],
    12,
    0.26,
    false,
  );
  // Rounded chin and dark return at the underside of the porcelain.
  sweep(
    h,
    ink,
    flow([
      [0.069, 0.004, 0, 0.012, 0.051],
      [0.115, 0.004, 0, 0.012, 0.042],
      [0.152, 0.012, 0, 0.009, 0.026],
      [0.171, 0.026, 0, 0.004, 0.016],
    ]),
    8,
    0.16,
    false,
  );
  sweep(
    h,
    ivory,
    flow([
      [0.054, 0.029, 0, 0.025, 0.071],
      [0.112, 0.026, 0, 0.024, 0.06],
      [0.15, 0.03, 0, 0.018, 0.042],
      [0.177, 0.045, 0, 0.013, 0.022],
    ]),
    10,
    0.24,
    false,
  );
  for (const s of [-1, 1]) {
    const z = (v: number) => s * v;
    const side = (hue: number, path: Point[]) =>
      plate(h, hue, path, 0.004, 0.15, false, 0.001, "mask");
    // A recessed ear bowl framed by two ridges of porcelain.
    sweep(
      h,
      ivory,
      [
        [0.014, 0.156, z(0.061), 0.063, 0.041],
        [0.002, 0.211, z(0.082), 0.055, 0.033],
        [-0.031, 0.272, z(0.101), 0.032, 0.019],
        [-0.072, 0.347, z(0.116), 0],
      ],
      8,
      0.24,
    );
    side(0x38132c, [
      [-0.058, 0.321, z(0.118)],
      [-0.03, 0.199, z(0.122)],
      [0.039, 0.193, z(0.117)],
      [0.011, 0.247, z(0.124)],
    ]);
    side(0xb11222, [
      [-0.046, 0.296, z(0.123)],
      [-0.016, 0.217, z(0.126)],
      [0.025, 0.205, z(0.124)],
      [0.007, 0.239, z(0.129)],
    ]);
    sweep(
      h,
      ivory,
      [
        [0.046, 0.189, z(0.093), 0.015],
        [0.018, 0.244, z(0.119), 0.011],
        [-0.067, 0.339, z(0.116), 0],
      ],
      6,
      0.22,
      false,
    );
    sweep(
      h,
      ivory,
      [
        [-0.027, 0.175, z(0.096), 0.018],
        [-0.04, 0.235, z(0.12), 0.012],
        [-0.067, 0.338, z(0.116), 0],
      ],
      6,
      0.17,
      false,
    );
    sweep(
      h,
      ivory,
      [
        [0.005, 0.134, z(0.084), 0.021, 0.023],
        [0.057, 0.139, z(0.097), 0.024, 0.023],
        [0.105, 0.12, z(0.085), 0.02, 0.022],
        [0.143, 0.09, z(0.042), 0.012],
      ],
      8,
      0.22,
      false,
    );
    sweep(
      h,
      ivory,
      [
        [-0.007, 0.097, z(0.088), 0.014],
        [0.038, 0.074, z(0.099), 0.025, 0.022],
        [0.088, 0.063, z(0.087), 0.024, 0.02],
        [0.134, 0.039, z(0.045), 0.018],
        [0.175, 0.042, z(0.017), 0.005],
      ],
      8,
      0.19,
      false,
    );
    // Carve the orbit between the brow roll and the angled cheek.
    // A dark margin remains on both sides of the hot slit at game scale.
    const relief = (hue: number, points: Section[], gloss = 0.23) =>
      sweep(
        h,
        hue,
        flow(points.map(([x, y, d, w, t]) => [x, y, z(d), w, t])),
        8,
        gloss,
        false,
        { material: gloss === 2 ? "emissive" : "mask" },
      );
    relief(ivory, [
      [0.002, 0.136, 0.098, 0.009],
      [0.042, 0.15, 0.108, 0.018, 0.022],
      [0.1, 0.129, 0.092, 0.019, 0.023],
      [0.135, 0.094, 0.064, 0.014, 0.016],
      [0.155, 0.07, 0.042, 0.005],
    ]);
    relief(
      0x110d20,
      [
        [0.004, 0.158, 0.115, 0],
        [0.038, 0.122, 0.119, 0.016, 0.005],
        [0.078, 0.101, 0.114, 0.022, 0.008],
        [0.114, 0.087, 0.097, 0.019, 0.008],
        [0.139, 0.068, 0.071, 0.011, 0.006],
        [0.153, 0.048, 0.052, 0],
      ],
      0.04,
    );
    relief(
      0xff231a,
      [
        [0.026, 0.135, 0.125, 0],
        [0.068, 0.105, 0.124, 0.009, 0.004],
        [0.099, 0.091, 0.114, 0.012, 0.005],
        [0.126, 0.078, 0.092, 0.007, 0.004],
        [0.141, 0.063, 0.073, 0],
      ],
      2,
    );
    relief(
      0xffd454,
      [
        [0.067, 0.106, 0.13, 0],
        [0.095, 0.092, 0.122, 0.006, 0.004],
        [0.123, 0.08, 0.1, 0],
      ],
      2,
    );
    relief(red, [
      [0.003, 0.12, 0.111, 0],
      [0.021, 0.09, 0.124, 0.01, 0.005],
      [0.061, 0.065, 0.118, 0.009, 0.006],
      [0.098, 0.04, 0.099, 0],
    ]);
    relief(red, [
      [0.005, 0.083, 0.115, 0],
      [0.029, 0.058, 0.122, 0.007, 0.005],
      [0.063, 0.044, 0.114, 0.006, 0.004],
      [0.085, 0.027, 0.091, 0],
    ]);
    relief(red, [
      [0.028, 0.205, 0.068, 0],
      [0.066, 0.18, 0.088, 0.011, 0.006],
      [0.104, 0.153, 0.083, 0.008, 0.005],
      [0.129, 0.117, 0.073, 0],
    ]);
    relief(red, [
      [0.038, 0.215, 0.025, 0],
      [0.081, 0.195, 0.032, 0.01, 0.012],
      [0.116, 0.165, 0.029, 0.009, 0.011],
      [0.137, 0.143, 0.023, 0.006],
      [0.151, 0.108, 0.012, 0],
    ]);
  }
}

const lacquer = 0x22243e,
  wine = 0x991333,
  bronze = 0xb77342;
function tunic(r: Rig) {
  const t = r.torso;
  sweep(
    t,
    ink,
    [
      [0, 0.148, 0, 0.069],
      [0.01, 0.219, 0, 0.066],
      [0.016, 0.286, 0, 0.052],
    ],
    9,
  );
  sweep(
    t,
    cloth,
    [
      [0, -0.078, 0, 0.084, 0.103],
      [-0.005, 0.012, 0, 0.068, 0.083],
      [0, 0.084, 0, 0.089, 0.117],
      [0.005, 0.151, 0, 0.097, 0.143],
      [0, 0.187, 0, 0.084, 0.137],
      [0, 0.207, 0, 0.057, 0.089],
    ],
    12,
    0.08,
  );
  // Opposing diagonal lapels wrap over the ribs, left crossing on top.
  for (const s of [-1, 1]) {
    const fold: Section[] = [
      [0.025, 0.208, s * 0.089, 0.029, 0.025],
      [0.077, 0.173, s * 0.079, 0.024, 0.033],
      [0.102, 0.137, s * 0.037, 0.018, 0.032],
      [0.102 + 0.005 * s, 0.105, -s * 0.013, 0.017, 0.031],
      [0.075, 0.064, -s * 0.067, 0.021, 0.031],
      [0.031, 0.004, -s * 0.085, 0.026, 0.025],
    ];
    sweep(t, ink, flow(fold), 7, 0.1, false);
    sweep(
      t,
      gold,
      flow(fold).map(([x, y, z, w]) => [x + w * 0.86, y, z - s * 0.011, 0.005]),
      5,
      0.82,
      false,
    );
    sweep(
      t,
      0x51618a,
      [
        [0.011, 0.149, s * 0.118, 0.016, 0.019],
        [0.046, 0.078, s * 0.102, 0.013, 0.012],
        [0.024, 0.014, s * 0.082, 0],
      ],
      6,
      0.12,
      false,
    );
  }
  const hips = r.hips;
  sweep(
    hips,
    ink,
    [
      [0, 0.061, 0, 0.068, 0.082],
      [0, -0.003, 0, 0.103, 0.127],
      [-0.018, -0.062, 0, 0.11, 0.142],
    ],
    10,
    0.12,
  );
  for (const s of [-1, 1]) {
    sweep(
      r.tail,
      cloth,
      [
        [0.061, -0.013, s * 0.074, 0.042, 0.032],
        [-0.026, -0.047, s * 0.11, 0.054, 0.026],
        [-0.107, -0.103, s * 0.13, 0.054, 0.021],
        [-0.193, -0.128, s * 0.123, 0.036, 0.017],
        [-0.245, -0.118, s * 0.141, 0],
      ],
      7,
      0.14,
    );
    sweep(
      r.tail,
      bronze,
      [
        [0.014, -0.052, s * 0.128, 0.005],
        [-0.094, -0.128, s * 0.152, 0.007],
        [-0.183, -0.157, s * 0.133, 0.005],
        [-0.239, -0.124, s * 0.142, 0],
      ],
      5,
      0.62,
      false,
    );
  }
  sweep(
    hips,
    wine,
    [
      [0, 0.084, 0, 0.083, 0.096],
      [0, 0.051, 0, 0.096, 0.111],
      [0, 0.014, 0, 0.109, 0.13],
      [0, -0.002, 0, 0.107, 0.129],
    ],
    12,
    0.18,
  );
  for (let i = 0; i < 2; i++) {
    const y = i * 0.03;
    sweep(
      hips,
      i ? red : scarlet,
      [
        [0.094, y + 0.031, 0, 0.017],
        [0.067, y + 0.03, 0.084, 0.019],
        [-0.009, y + 0.017, 0.121 - y * 0.42, 0.016],
        [-0.085, y + 0.032, 0.071, 0.014],
        [-0.091, y + 0.043, 0, 0.011],
      ],
      7,
      0.2,
      false,
    );
  }
  for (const s of [-1, 1]) {
    sweep(
      hips,
      s > 0 ? scarlet : red,
      [
        [0.059, 0.025, 0.102, 0.016],
        [0.053 + s * 0.033, -0.022, 0.13, 0.027, 0.014],
        [0.035 + s * 0.065, -0.086, 0.151, 0.022, 0.011],
        [0.008 + s * 0.083, -0.147 + s * 0.038, 0.156, 0.014, 0.006],
        [s * 0.095, -0.174 + s * 0.035, 0.144, 0],
      ],
      6,
      0.12,
    );
  }
  sweep(
    hips,
    red,
    [
      [0.036, 0.051, 0.09, 0.019],
      [0.062, 0.032, 0.103, 0.032],
      [0.08, 0.011, 0.111, 0.022],
    ],
    8,
    0.16,
  );
  for (const s of [-1, 1])
    sweep(
      hips,
      s === 1 ? red : scarlet,
      flow([
        [0.058, 0.029, 0.106, 0.012],
        [0.066 + 0.031 * s, 0.043, 0.123, 0.016, 0.01],
        [0.063 + 0.048 * s, 0.026, 0.132, 0.012, 0.008],
        [0.061 + 0.029 * s, 0.011, 0.131, 0.013, 0.009],
        [0.058, 0.023, 0.126, 0.009],
      ]),
      6,
      0.12,
      false,
      { material: "cloth" },
    );
  orb(hips, gold, [0.069, 0.031, 0.132], [0.014, 0.016, 0.008], 0.94, false);
}

function scarf(r: Rig, silk: Drapery) {
  const t = r.torso;
  sweep(
    t,
    wine,
    [
      [0.012, 0.172, 0, 0.084, 0.099],
      [0.004, 0.198, 0, 0.111, 0.117],
      [-0.012, 0.235, 0, 0.096, 0.1],
      [-0.014, 0.255, 0, 0.077, 0.089],
    ],
    12,
    0.13,
  );
  for (const s of [-1, 1]) {
    sweep(
      t,
      red,
      [
        [0.083, 0.221, 0, 0.028],
        [0.052, 0.191, s * 0.079, 0.032],
        [0.001, 0.192, s * 0.106, 0.023],
        [-0.074, 0.213, s * 0.079, 0.024],
        [-0.092, 0.224, 0, 0.031],
      ],
      8,
      0.17,
      false,
    );
    sweep(
      t,
      scarlet,
      [
        [0.099, 0.198, 0, 0.012],
        [0.067, 0.211, s * 0.078, 0.016],
        [0.005, 0.233, s * 0.093, 0.018],
        [-0.087, 0.234, s * 0.044, 0.016],
      ],
      7,
      0.21,
      false,
    );
  }
  // Fold, piping and tip share the scarf anchor and the same wave phase.
  const ribbons: Section[][] = [
    [
      [-0.025, 0.014, 0, 0.031, 0.047],
      [-0.119, 0.042, 0.041, 0.035, 0.019],
      [-0.214, 0.071, 0.046, 0.042, 0.015],
      [-0.343, 0.045, 0.051, 0.04, 0.014],
      [-0.466, 0.088, 0.074, 0.035, 0.013],
      [-0.57, 0.091, 0.055, 0.021, 0.009],
      [-0.641, 0.063, 0.041, 0],
    ],
    [
      [-0.021, 0.016, 0, 0.027, 0.034],
      [-0.11, -0.006, -0.048, 0.027, 0.014],
      [-0.194, -0.042, -0.069, 0.034, 0.015],
      [-0.303, -0.029, -0.051, 0.028, 0.013],
      [-0.417, -0.049, -0.021, 0.026, 0.009],
      [-0.474, -0.035, -0.024, 0.018, 0.006],
      [-0.527, -0.012, -0.036, 0],
    ],
  ];
  for (const [i, path] of ribbons.entries()) {
    // Propagate the three spring rotations to the end anchor. A single
    // continuous loft avoids cap seams in both the cloth and its piping.
    const rings = flow(flow(path));
    let joint = r.scarf;
    let origin: Point = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
      const [x, y, z] = rings[j * 6 + 4];
      joint = secondaryJoint(joint, "ribbon" + i + j, [
        x - origin[0],
        y - origin[1],
        z - origin[2],
      ]);
      joint.userData.flex = [j + 1, i ? 0.84 : 0.67, i ? -1 : 1];
      origin = [x, y, z];
    }
    const steps = rings.length - 1;
    silk.grid(
      r.scarf,
      "cloth",
      steps,
      8,
      (u, v) => {
        const [x, y, z, w] = rings[Math.round(u * steps)];
        const roll = u * 6.4 + i * 2.1 + 0.39 * Math.sin(9 * u - i);
        const flutter = u * Math.sin(17 * u + 2.6 * i);
        const angle =
          (i ? -0.33 : 0.22) + 0.93 * Math.sin(roll) + 0.36 * flutter;
        const side = 2 * v - 1;
        const across = side * (w + 0.014 * u ** 4);
        const crease =
          (0.008 + 0.004 * i) *
          Math.sin(v * 2 * Math.PI + u * 3.3 + flutter) *
          (1 - u ** 6);
        const split = u ** 6 * (0.038 * side + 0.018 * (1 - Math.abs(side)));
        return {
          at: [
            x + split,
            y +
              0.011 * flutter +
              across * Math.cos(angle) -
              crease * Math.sin(angle),
            z + across * Math.sin(angle) + crease * Math.cos(angle),
          ],
          color:
            v === 1
              ? 0xff7050
              : v === 0
                ? wine
                : i
                  ? v < 0.5
                    ? wine
                    : red
                  : v < 0.375
                    ? 0xdc1525
                    : scarlet,
          weight: u ** 1.82,
        };
      },
      joint,
    );
  }
}

function sode(arm: Bone, silk: Drapery) {
  // Domed overlap at the shoulder, flared corners over the triceps.
  for (let i = 0; i < 3; i++) {
    const at = (u: number, v: number): Point => {
      const a = (v - 0.5) * 3.06;
      const edge = Math.sin(a);
      const dome = 1 - (1 - u) ** 2;
      const radius =
        i === 0 ? 0.03 + 0.044 * dome : 0.067 + 0.006 * i + 0.012 * u;
      return [
        radius * edge - (0.012 * (u + i)) / 3,
        0.067 - 0.037 * i - 0.051 * u - 0.023 * edge ** 2 + 0.009 * edge,
        0.009 +
          0.004 * i +
          radius * Math.cos(a) +
          0.004 * Math.sin(u * Math.PI),
      ];
    };
    silk.grid(arm, "lacquer", 5, 14, (u, v) => ({
      at: at(u, v),
      color: u === 1 ? ink : i === 1 ? 0x30365a : lacquer,
      gloss: 0.64,
    }));
    sweep(
      arm,
      i === 2 ? gold : bronze,
      Array.from({ length: 15 }, (_, j) => [
        ...at(1, j / 14),
        i === 2 ? 0.005 : 0.003,
      ]),
      6,
      0.89,
      false,
    );
    for (const v of [0.27, 0.5, 0.73]) {
      const [x, y, z] = at(0.58, v);
      sweep(
        arm,
        i === 1 ? scarlet : gold,
        [
          [x - 0.006, y + 0.007, z, 0.003],
          [x, y - 0.008, z + 0.005, 0.005],
          [x + 0.006, y + 0.007, z, 0.003],
        ],
        5,
        0.52,
        false,
      );
    }
  }
}

function sleeve(
  torso: Bone,
  upper: Bone,
  lower: Bone,
  hand: Bone,
  silk: Drapery,
  grip: Bone = hand,
) {
  const near = grip !== hand;
  const side = near ? 1 : -1;
  upper.position.z = side * 0.115;
  // Take the sleeve cap back under the collar so the shoulder can roll
  // without opening a seam at the armpit.
  sweep(
    upper,
    cloth,
    [
      [0.009, 0.038, -0.052 * side, 0.034, 0.032],
      [0.004, 0.032, -0.023 * side, 0.054, 0.047],
      [0, 0.013, -0.006 * side, 0.066, 0.063],
      [-0.003, -0.016, 0, 0.069, 0.066],
      [-0.006, -0.05, 0, 0.068, 0.067],
      [-0.016, -0.109, 0, 0.078, 0.071],
      [-0.02, -0.141, 0, 0.079, 0.069],
      [0, -0.17, 0, 0.049, 0.047],
    ],
    10,
    0.14,
    true,
    {
      blend: { bone: torso, weights: [0.94, 0.68, 0.31, 0.13, 0.02, 0, 0, 0] },
    },
  );
  sweep(
    upper,
    ink,
    [
      [-0.017, -0.118, 0, 0.08, 0.073],
      [-0.02, -0.143, 0, 0.082, 0.072],
      [-0.011, -0.155, 0, 0.073, 0.063],
    ],
    10,
    0.1,
    false,
  );
  sweep(
    upper,
    gold,
    [
      [-0.018, -0.131, 0, 0.084, 0.075],
      [-0.019, -0.14, 0, 0.084, 0.074],
    ],
    10,
    0.8,
    false,
  );
  if (near) sode(upper, silk);
  sweep(
    lower,
    ink,
    [
      [0, 0.042, 0, 0.028],
      [0, 0.004, 0, 0.048],
      [0.005, -0.053, 0, 0.043],
      [0, -0.113, 0, 0.032, 0.03],
      [0, -0.132, 0, 0.034, 0.029],
      [-0.002, -0.15, 0, 0.042, 0.034],
      [0.001, -0.169, 0, 0.041, 0.029],
      [0.004, -0.183, 0, 0.026, 0.016],
    ],
    9,
    0.19,
    true,
    { blend: { bone: hand, weights: [0, 0, 0, 0.05, 0.27, 0.66, 0.93, 1] } },
  );
  sweep(
    lower,
    0xbd8460,
    [
      [0, 0.002, 0, 0.05],
      [0, -0.054, 0, 0.048],
      [0, -0.124, 0, 0.035],
    ],
    10,
    0.14,
    false,
    { material: "cloth" },
  );
  for (const sign of [-1, 1])
    sweep(
      lower,
      0xffd89f,
      [
        [-0.041, -0.022, 0.024, 0.009],
        [-0.015, -0.041, 0.046, 0.01],
        [0.021, -0.061, 0.041, 0.009],
        [0.041, -0.082, 0.01, 0.007],
      ].map(([x, y, z, w]) => [x * sign, y, z, w]),
      6,
      0.14,
      false,
      { material: "cloth" },
    );
  sweep(
    lower,
    lacquer,
    [
      [-0.019, 0.011, 0.018, 0.027, 0.025],
      [-0.025, -0.044, 0.027, 0.033, 0.031],
      [-0.016, -0.117, 0.019, 0.023, 0.025],
      [0, -0.143, 0.014, 0.012, 0.016],
    ],
    7,
    0.57,
    false,
  );
  sweep(
    lower,
    gold,
    [
      [0, -0.119, 0, 0.039],
      [0, -0.131, 0, 0.038],
    ],
    9,
    0.89,
    false,
  );
  // The heel of the palm follows the wrist while the knuckles turn with
  // the grip. Stagger the finger creases along the arch of the fist.
  sweep(
    grip,
    0x56293a,
    [
      [-0.004, 0.038, 0, 0.023, 0.022],
      [-0.003, 0.023, 0, 0.042, 0.035],
      [-0.002, 0.003, 0, 0.047, 0.036],
      [0, -0.022, 0, 0.038, 0.026],
    ],
    9,
    0.13,
    false,
    { blend: { bone: hand, weights: [0.87, 0.48, 0.12, 0] } },
  );
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.023 - 0.003,
      d = 0.041 - 0.004 * Math.abs(j - 2),
      y = 0.005 * Math.abs(j - 2),
      w = j === 0 ? 0.011 : 0.013;
    sweep(
      grip,
      [0xb45f47, 0xe89561, 0xffbb79, 0xf9ab70][j],
      [
        [x, 0.026, 0.016, w * 0.74],
        [x, 0.012 + y, d - 0.004, w],
        [x, -0.013 + y, d, w * 0.93],
        [x - 0.002, -0.034 + y, 0.023, w],
        [x - 0.003, -0.037 + y, 0, w * 0.89],
        [x - 0.002, -0.023 + y, -0.021, w * 0.82],
        [x, -0.005, -0.026, 0.006],
      ],
      7,
      0.2,
      false,
      { material: "skin" },
    );
  }
  const tuck = near ? 0 : 0.012;
  sweep(
    grip,
    0xffc88c,
    flow([
      [0.017, 0.024, -0.019, 0.018],
      [0.039, 0.026, 0.001, 0.021],
      [0.043, 0.018 - tuck, 0.03, 0.017],
      [0.029, 0.004 - tuck, 0.048, 0.016],
      [0.011, -0.002 - tuck, 0.053, 0.012],
      [0.004, -0.004 - tuck, 0.05, 0.005],
    ]),
    8,
    0.2,
    false,
    { material: "skin" },
  );
}

function hakama(thigh: Bone, knee: Bone, foot: Bone, silk: Drapery) {
  sweep(
    thigh,
    0x25233f,
    [
      [0, 0.043, 0, 0.056],
      [0, -0.028, 0, 0.077, 0.07],
      [0.002, -0.131, 0, 0.083, 0.075],
      [0.003, -0.183, 0, 0.062, 0.056],
      [0.005, -0.21, 0, 0.048],
      [0, -0.234, 0, 0.041],
    ],
    10,
    0.09,
    false,
    { blend: { bone: knee, weights: [0, 0, 0, 0, 0.15, 0.57] } },
  );
  // Continuous pleats compress at the knee tie.
  silk.grid(
    thigh,
    "cloth",
    9,
    24,
    (u, v) => {
      const a = (v - 0.5) * 3.46 + 0.24 * u,
        f = Math.sin(Math.PI * u);
      const radius =
        0.072 +
        0.026 * f -
        0.016 * u ** 4 +
        0.008 * f * Math.cos(10 * Math.PI * v + u);
      return {
        at: [
          0.009 * u + radius * Math.sin(a),
          -0.206 * u - 0.009 * f * Math.cos(a * 2),
          radius * 0.91 * Math.cos(a),
        ],
        color: 0x302d50,
        weight: 0.16 * u ** 5,
      };
    },
    knee,
  );
  sweep(
    thigh,
    ink,
    [
      [0.008, -0.193, 0, 0.065, 0.061],
      [0, -0.211, 0, 0.054],
      [0, -0.235, 0, 0.05],
    ],
    9,
    0.11,
    false,
  );
  sweep(
    knee,
    cloth,
    [
      [0, 0.029, 0, 0.039],
      [-0.004, -0.022, 0, 0.046],
      [-0.007, -0.062, 0, 0.043],
      [-0.003, -0.132, 0, 0.032],
      [-0.004, -0.16, 0, 0.03, 0.029],
      [0, -0.18, 0, 0.036, 0.034],
      [0.012, -0.199, 0, 0.05, 0.038],
      [0.025, -0.218, 0, 0.064, 0.041],
      [0.026, -0.233, 0, 0.061, 0.038],
    ],
    9,
    0.15,
    true,
    { blend: { bone: foot, weights: [0, 0, 0, 0, 0.19, 0.52, 0.86, 1, 1] } },
  );
  for (const [y, w] of [
    [-0.025, 0.049],
    [-0.125, 0.039],
  ])
    sweep(
      knee,
      w > 0.04 ? ink : red,
      [
        [-0.005, y, 0, w],
        [-0.005, y - 0.017, 0, w - 0.001],
      ],
      9,
      0.22,
      false,
      { material: "cloth" },
    );
  const greave = (u: number, v: number): Point => {
    const a = (v - 0.5) * 3.65,
      d = 0.056 - 0.02 * u + 0.005 * Math.sin(Math.PI * u);
    return [
      d * Math.cos(a) + 0.008 * (1 - Math.abs(2 * v - 1)),
      0.012 - 0.177 * u - 0.028 * (1 - u) * Math.abs(2 * v - 1),
      d * Math.sin(a),
    ];
  };
  silk.grid(knee, "lacquer", 5, 10, (u, v) => ({
    at: greave(u, v),
    color: v < 0.5 ? lacquer : 0x323451,
    gloss: 0.58,
  }));
  for (const v of [0, 1])
    sweep(
      knee,
      bronze,
      Array.from({ length: 6 }, (_, j) => [...greave(j / 5, v), 0.004]),
      5,
      0.8,
      false,
    );
  sweep(
    knee,
    gold,
    Array.from({ length: 11 }, (_, j) => [...greave(0, j / 10), 0.004]),
    5,
    0.86,
    false,
  );
  for (const s of [-1, 1])
    sweep(
      foot,
      cloth,
      [
        [0.005, -0.018, s * 0.014, 0.027, 0.022],
        [0.05, -0.029, s * 0.021, 0.026, 0.024],
        [0.083, -0.035, s * 0.023, 0.02, 0.021],
        [
          s > 0 ? 0.099 : 0.109,
          -0.038,
          s * 0.025,
          0.014,
          s > 0 ? 0.022 : 0.017,
        ],
      ],
      7,
      0.12,
      false,
    );
  sweep(
    foot,
    bronze,
    [
      [-0.04, -0.056, 0, 0.008, 0.034],
      [0.023, -0.058, 0, 0.009, 0.045],
      [0.087, -0.056, 0, 0.01, 0.049],
      [0.112, -0.046, 0, 0.006, 0.038],
    ],
    7,
    0.41,
  );
  for (const s of [-1, 1])
    sweep(
      foot,
      0xe5b379,
      [
        [0.006, -0.023, 0.039 * s, 0.009],
        [0.03, -0.009, 0.034 * s, 0.009],
        [0.051, -0.004, 0.025 * s, 0.009],
        [0.079, -0.013, 0, 0.007],
        [0.084, -0.041, 0, 0.006],
      ],
      6,
      0.24,
      false,
    );
}

export function createHero() {
  const r = makeRig();
  r.head.scale.setScalar(0.759);
  r.head.position.y = 0.244;
  mask(r);
  tunic(r);
  saya(r.hips);
  const silk = new Drapery();
  scarf(r, silk);
  sleeve(r.torso, r.arm, r.elbow, r.hand, silk, r.weapon);
  sleeve(r.torso, r.offArm, r.offElbow, r.offHand, silk);
  hakama(r.thigh, r.knee, r.foot, silk);
  hakama(r.offThigh, r.offKnee, r.offFoot, silk);
  katana(r.weapon, gold);
  r.tip.position.set(0.56, 0.047, 0);
  return silk.finish(r);
}
