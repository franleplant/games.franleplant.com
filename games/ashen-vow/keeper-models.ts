import {
  BufferGeometry,
  Float32BufferAttribute,
  Uint8BufferAttribute,
  SkinnedMesh,
  type Bone,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { katana } from "./hero-model.ts";
import {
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
function line(b: Bone, hue: number, width: number, points: Point[], gloss = 0) {
  sweep(
    b,
    hue,
    points.map(([x, y, z]) => [x, y, z, width]),
    6,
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
// Three overlapping spans share the same bind profile. The seam rings are
// fully attached to the next joint, including their contrasting selvedge.
function stream(
  parent: Bone,
  name: string,
  path: Section[],
  hue: number,
  hem: number,
  gain: number,
  thorns = false,
) {
  let bone = parent;
  let ox = 0,
    oy = 0,
    oz = 0;
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = path[2 * i + 2];
    const next = secondaryJoint(bone, name + i, [x - ox, y - oy, z - oz]);
    next.userData.flex = [i + 1, gain, Math.sign(z) || 1];
    const rings = path
      .slice(i * 2, i * 2 + 3)
      .map(([a, b, c, w, d]): Section => [a - ox, b - oy, c - oz, w, d ?? w]);
    // Carry a short overlap into the next span to close the bend even
    // when the two cross sections have different tangents.
    if (i < 2) {
      const [a, b, c] = path[i * 2 + 3],
        [, , , w, d] = rings[2];
      rings.push([
        x - ox + (a - x) * 0.13,
        y - oy + (b - y) * 0.13,
        z - oz + (c - z) * 0.13,
        w * 0.95,
        d! * 0.95,
      ]);
    }
    const options = { blend: { bone: next, weights: [0, 0.3, 1, 1] } };
    sweep(bone, hue, rings, 8, thorns ? 0.24 : 0.12, false, options);
    sweep(
      bone,
      hem,
      rings.map(([a, b, c, w, d]) => [
        a,
        b - w * 0.63,
        c + d! * 0.8,
        Math.min(0.004, w),
        0.004,
      ]),
      5,
      0.59,
      false,
      options,
    );
    if (thorns) {
      const [a, b, c, w] = rings[1];
      const dir = i % 2 ? 1 : -1;
      sweep(
        bone,
        crimson,
        [
          [a, b, c, w * 0.89],
          [a - 0.016, b + dir * 0.046, c, 0.015],
          [a + 0.012, b + dir * 0.088, c, 0],
        ],
        5,
        0.47,
        false,
      );
    }
    bone = next;
    ox = x;
    oy = y;
    oz = z;
  }
  return bone;
}
// A single indexed sheet, woven across the shoulders and flared in the wind.
// Both faces share the same weights, including the notches in the trailing edge.
function cloak(r: Rig, hue: number, lining: number, span: number) {
  const chain = [r.scarf];
  for (let i = 1; i <= 3; i++) {
    const b = secondaryJoint(chain[i - 1], "mantle" + i, [
      -span * 0.24,
      -0.095,
      0,
    ]);
    b.userData.flex = [i, 0.39 + i * 0.065, 1];
    b.userData.mantle = i;
    chain.push(b);
  }
  // The swept solids use closed cross sections. Batch this open surface
  // into their skinned draw after the skeleton has assigned bone indices.
  return () => {
    const actor = r.root.children.find((c) => c instanceof SkinnedMesh)!;
    const bones = chain.map((b) => actor.skeleton.bones.indexOf(b));
    const pos: number[] = [],
      dye: number[] = [],
      fiber: number[] = [],
      cover: number[] = [],
      indices: number[] = [],
      weights: number[] = [],
      triangles: number[] = [];
    const cols = 56,
      rows = 24;
    const anchor = r.scarf.matrixWorld.elements;
    for (const inside of [false, true]) {
      for (let j = 0; j <= rows; j++) {
        const v = j / rows,
          k = Math.min(2, Math.floor(v * 3)),
          w = Math.round(255 * (v * 3 - k));
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const phase = 29 * u + 1.7 * sin(v * 4 + u * 4) + v * 2;
          const fold = sin(phase) + 0.28 * sin(phase * 2 + 0.8);
          const rip = Math.max(0, cos(43 * u + sin(u * 18) * 0.9)) ** 10;
          const tear =
            (0.054 + 0.125 * sin(19 * u) ** 2) * rip + 0.019 * sin(i * 13.61);
          const fall =
            ((0.19 + 0.492 * u + 0.032 * sin(16 * u)) * span) / 0.625;
          const reach = span * (1.42 - 0.49 * u + 0.085 * sin(10 * u));
          const hem = v ** 7;
          const pleat = fold * (0.013 + 0.024 * v);
          // Turn the near selvage back to reveal the oxblood lining.
          const turn = Math.max(0, (u - 0.82) / 0.18);
          const x =
            -0.018 -
            v * reach -
            0.043 * sin(v * PI) +
            tear * hem +
            0.052 * u * u +
            0.113 * turn * v;
          const y =
            0.035 -
            v * fall +
            0.064 * sin(v * PI * 2 + u * 3) * v +
            0.015 * hem +
            pleat * 0.55 +
            0.099 * turn ** 2 * v;
          const z =
            (u - 0.5) * (0.275 + 0.26 * v) +
            pleat +
            0.048 * sin(v * 6) * v -
            0.05 * v * v +
            0.081 * turn * v;
          const n = pos.length / 3;
          pos.push(anchor[12] + x, anchor[13] + y, anchor[14] + z);
          fiber.push(-0.8, -0.6, 0);
          const trim = i === cols || i === 0 || j === rows;
          const color = trim ? 0xb65834 : inside ? lining : hue;
          const shade =
            (0.83 + 0.14 * fold + 0.07 * sin(66 * u)) * (1 - 0.32 * hem);
          dye.push(
            ((color >> 16) * shade) / 255,
            (((color >> 8) & 255) * shade) / 255,
            ((color & 255) * shade) / 255,
            0.04,
          );
          cover.push(0.14 * (1 - v) + 0.044 * (1 - fold));
          indices.push(bones[k], bones[k + 1], 0, 0);
          weights.push(255 - w, w, 0, 0);
          if (i && j) {
            const a = n - cols - 2,
              b = n - cols - 1,
              c = n - 1;
            if (inside) triangles.push(a, b, n, a, n, c);
            else triangles.push(a, n, b, a, c, n);
          }
        }
      }
    }
    const sheet = new BufferGeometry();
    sheet.setAttribute("position", new Float32BufferAttribute(pos, 3));
    sheet.setAttribute("dye", new Float32BufferAttribute(dye, 4));
    sheet.setAttribute(
      "surfaceId",
      new Uint8BufferAttribute(
        new Uint8Array(cover.length).fill(materials.cloth),
        1,
      ),
    );
    sheet.setAttribute("fiber", new Float32BufferAttribute(fiber, 3));
    sheet.setAttribute("cover", new Float32BufferAttribute(cover, 1));
    sheet.setAttribute("skinIndex", new Uint8BufferAttribute(indices, 4));
    sheet.setAttribute(
      "skinWeight",
      new Uint8BufferAttribute(weights, 4, true),
    );
    sheet.setIndex(triangles);
    sheet.computeVertexNormals();
    actor.geometry = mergeGeometries([actor.geometry, sheet]);
  };
}
function obi(r: Rig, hue: number) {
  const b = r.hips;
  for (let i = 0; i < 3; i++) {
    const y = 0.018 + i * 0.019;
    sweep(
      b,
      hue,
      [
        [0, y - 0.011, 0, 0.118, 0.128],
        [0, y, 0, 0.124, 0.134],
        [0, y + 0.01, 0, 0.117, 0.13],
      ],
      12,
      0.36,
      false,
    );
  }
  for (let i = 0; i < 9; i++) {
    const a = (PI * i) / 8;
    line(b, hue === gold ? bronze : midnight, 0.003, [
      [0.121 * cos(a), 0.06, 0.134 * sin(a)],
      [0.127 * cos(a + 0.13), 0.022, 0.139 * sin(a + 0.13)],
    ]);
  }
  orb(b, gold, [0.112, 0.033, 0.032], [0.027, 0.037, 0.028], 0.8);
  for (let i = 0; i < 2; i++) {
    const d = i ? 1 : -1;
    sweep(
      b,
      hue,
      [
        [0.125, 0.021, 0, 0.017],
        [0.144, -0.026, d * 0.024, 0.019],
        [0.143, -0.109, d * 0.051, 0.014],
        [0.172, -0.215, d * 0.097, 0.036, 0.014],
        [0.173, -0.24, d * 0.11, 0.012],
      ],
      6,
      0.28,
    );
    line(
      b,
      gold,
      0.007,
      [
        [0.129, -0.1, d * 0.054],
        [0.157, -0.113, d * 0.069],
      ],
      0.7,
    );
  }
}
// A flared lapped plate, with a chamfered lip and recessed lacing.
function lamella(
  b: Bone,
  y: number,
  x: number,
  d: number,
  main: number,
  edging: number,
) {
  sweep(
    b,
    main,
    [
      [x, y + 0.054, 0, d * 0.69, d * 0.77],
      [x, y + 0.024, 0, d * 0.93, d * 0.97],
      [x, y - 0.024, 0, d * 1.11, d * 1.13],
      [x, y - 0.036, 0, d * 1.09, d * 1.14],
    ],
    8,
    0.62,
    true,
    { creaseCaps: true },
  );
  sweep(
    b,
    edging,
    [
      [x, y - 0.025, 0, d * 1.116, d * 1.145],
      [x, y - 0.031, 0, d * 1.15, d * 1.18],
      [x, y - 0.038, 0, d * 1.1, d * 1.14],
    ],
    8,
    0.96,
    false,
    { creaseCaps: true },
  );
  for (const side of [-1, 1]) {
    const u = x + side * d * 0.44;
    plate(
      b,
      midnight,
      [
        [u - 0.012, y + 0.023, d * 0.84],
        [u + 0.012, y + 0.023, d * 0.84],
        [u + 0.009, y - 0.018, d * 0.966],
        [u - 0.009, y - 0.018, d * 0.966],
      ],
      0.006,
    );
    line(
      b,
      main === steel ? scarlet : edging,
      0.0045,
      [
        [u - 0.007, y + 0.021, d * 0.87],
        [u, y - 0.012, d * 0.98],
        [u + 0.007, y + 0.021, d * 0.87],
      ],
      0.32,
    );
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
function legArmor(r: Rig, main: number, edging: number, muscle: boolean) {
  for (const { t, k, f } of both(r)) {
    sweep(
      t,
      ash,
      [
        [0, 0.047, 0, 0.071],
        [0, -0.092, 0, 0.101],
        [0, -0.137, 0, 0.115],
        [0.009, -0.194, 0, 0.083],
        [0, -0.248, 0, 0.054],
      ],
      10,
      0.08,
      true,
      { blend: { bone: k, weights: [0, 0, 0.05, 0.27, 0.78] } },
    );
    for (let i = 0; i < 3; i++) {
      const y = -0.049 * (i + 1);
      line(t, midnight, 0.005, [
        [-0.038, y + 0.039, 0.091],
        [0.012, y + 0.014, 0.104],
        [0.074, y + 0.003, 0.061],
      ]);
    }
    if (!muscle) {
      lamella(t, -0.145, 0.009, 0.102, main, bronze);
      lamella(t, -0.101, 0.006, 0.112, main, edging);
      lamella(t, -0.058, 0.003, 0.116, main, edging);
    } else {
      lamella(t, -0.054, -0.042, 0.112, main, edging);
    }
    sweep(
      k,
      muscle ? (main === steel ? scarlet : 0x476c69) : main,
      [
        [0.012, 0.033, 0, 0.055],
        [0, -0.039, 0, 0.072],
        [-0.014, -0.107, 0, 0.055],
        [0, -0.184, 0, 0.04],
      ],
      9,
      muscle ? 0.11 : 0.6,
    );
    if (muscle) {
      sweep(
        k,
        main === steel ? scarlet : 0x476c69,
        [
          [0.022, 0.046, 0, 0.042],
          [0.055, 0, 0, 0.038, 0.055],
          [0.047, -0.033, 0, 0.026, 0.041],
          [0.024, -0.064, 0, 0.011],
        ],
        8,
        0.17,
        false,
        { material: "skin" },
      );
      bindings(k, -0.073, 0.066);
      if (main === steel) {
        sweep(
          f,
          0x372039,
          [
            [-0.07, -0.042, 0, 0.022, 0.055],
            [0.014, -0.042, 0, 0.024, 0.076],
            [0.12, -0.042, 0, 0.024, 0.081],
            [0.16, -0.036, 0, 0.017, 0.052],
          ],
          10,
          0.22,
        );
        sweep(
          f,
          crimson,
          [
            [-0.012, 0.041, 0, 0.048],
            [0, -0.009, 0, 0.056, 0.063],
            [0.073, -0.014, 0, 0.039, 0.076],
          ],
          9,
          0.19,
        );
        for (let i = 0; i < 4; i++) {
          const z = (i - 1.5) * 0.035;
          sweep(
            f,
            scarlet,
            [
              [0.064, -0.012, z, 0.021],
              [0.127 - i * 0.005, -0.013, z, 0.025, 0.019],
              [0.144 - i * 0.005, -0.019, z, 0.014],
            ],
            8,
            0.16,
            false,
            { material: "skin" },
          );
          sweep(
            f,
            ivory,
            [
              [0.135 - i * 0.005, -0.006, z, 0.011],
              [0.16 - i * 0.005, -0.018, z, 0],
            ],
            5,
            0.35,
            false,
          );
        }
        line(
          f,
          bronze,
          0.012,
          [
            [0.041, -0.036, 0.071],
            [0.083, 0.022, 0.019],
            [0.057, -0.037, -0.076],
          ],
          0.35,
        );
        continue;
      }
    } else {
      lamella(k, -0.016, 0, 0.069, main, edging);
      line(
        k,
        edging,
        0.008,
        [
          [0.036, -0.046, 0.056],
          [0.019, -0.118, 0.049],
          [0.021, -0.169, 0.039],
        ],
        0.9,
      );
      trim(k, -0.149, 0.055, edging, 0.014);
    }
    sweep(
      f,
      midnight,
      [
        [-0.007, 0.036, 0, 0.043],
        [0, -0.016, 0, 0.052],
        [0.062, -0.035, 0, 0.037, 0.061],
        [0.117, -0.028, 0, 0.027, 0.04],
      ],
      9,
      0.2,
    );
    for (let i = 0; i < 3; i++)
      sweep(
        f,
        main,
        [
          [0.017 + i * 0.035, -0.007 - 0.009 * i, 0, 0.026, 0.061],
          [0.044 + i * 0.035, -0.015 - 0.009 * i, 0, 0.032, 0.062],
        ],
        7,
        0.56,
      );
    line(
      f,
      edging,
      0.007,
      [
        [0.025, 0.019, 0.019],
        [0.03, -0.008, 0.059],
        [0.046, -0.044, 0.064],
      ],
      0.85,
    );
    sweep(
      f,
      0x52332b,
      [
        [-0.061, -0.059, 0, 0.009, 0.044],
        [0.057, -0.06, 0, 0.012, 0.065],
        [0.132, -0.04, 0, 0.009, 0.041],
      ],
      6,
      0.6,
    );
  }
}
function bindings(b: Bone, y: number, d: number) {
  const path: Section[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i * PI) / 6,
      radius = d - 0.00055 * i;
    path.push([
      radius * cos(a),
      y - i * 0.00182 + 0.008 * cos(a * 0.87),
      radius * sin(a),
      0.013,
      0.009,
    ]);
  }
  sweep(b, 0xd3b7a1, path, 6, 0.04, false, { material: "cloth" });
  line(
    b,
    0x75524d,
    0.006,
    [
      [0.037, y, d * 0.8],
      [0, y - 0.044, d - 0.004],
      [-0.032, y - 0.071, 0.031],
    ],
    0.06,
  );
}

function grip(b: Bone, hue: number, s: number, heavy: boolean) {
  const skin = heavy ? "skin" : "lacquer";
  const d = heavy ? 1 : 0.82;
  // Back of the hand meets the forearm. Fingers curl under the shaft,
  // with gradually shortened outer phalanges and a crossing thumb.
  sweep(
    b,
    hue,
    [
      [-0.059 * d, 0.014, 0, 0.019],
      [-0.028 * d, 0.021, 0, 0.034, 0.046],
      [0.023 * d, 0.024, 0, 0.036, 0.047],
      [0.054 * d, 0.018, 0, 0.022],
    ],
    9,
    0.22,
    true,
    { material: skin },
  );
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.026 * d,
      w = (0.012 + i * 0.001) * d,
      z = s * (0.037 + 0.004 * sin(i));
    sweep(
      b,
      hue,
      [
        [x, 0.033, z * 0.51, w],
        [x, 0.012, z, w * 1.23],
        [x, -0.014, z * 1.12, w],
        [x + 0.003, -0.036, z * 0.72, w * 0.96],
        [x + 0.004, -0.038, -z * 0.27, w * 0.89],
        [x + 0.005, -0.023, -z * 0.65, w * 0.64],
      ],
      8,
      0.19,
      false,
      { material: skin },
    );
    if (heavy)
      orb(
        b,
        0xeb5139,
        [x, 0.009, z * 1.27],
        [w * 0.81, w * 0.73, 0.005],
        0.15,
        false,
        "skin",
      );
  }
  sweep(
    b,
    hue,
    flow([
      [0.005, 0.029, -0.022 * s, 0.019],
      [0.04 * d, 0.024, -0.035 * s, 0.024],
      [0.056 * d, -0.003, -0.036 * s, 0.019],
      [0.033 * d, -0.028, -0.023 * s, 0.014],
    ]),
    8,
    0.18,
    false,
    { material: skin },
  );
}
function kanaboGrip(wrist: Bone, grip: Bone, s: number) {
  // Stop the wraps above the wrist. The palm bridges the rotating shaft
  // and the forearm even when the club is lifted overhead.
  bindings(wrist, -0.042, 0.079);
  sweep(
    wrist,
    scarlet,
    [
      [0, 0.032, 0, 0.046],
      [0, -0.019, 0, 0.078, 0.069],
      [0, -0.049, 0, 0.084, 0.078],
      [0, -0.102, 0, 0.058, 0.052],
      [0, -0.125, 0, 0.047, 0.045],
      [0, -0.143, s * 0.006, 0.057, 0.049],
      [0.003, -0.162, s * 0.008, 0.058, 0.04],
      [0.003, -0.178, 0, 0.039, 0.024],
    ],
    10,
    0.16,
    true,
    {
      material: "skin",
      blend: { bone: grip, weights: [0, 0, 0, 0, 0.11, 0.42, 0.84, 1] },
    },
  );
  for (const [j, color] of [0xc32432, 0xf34032, 0xff6039, 0xe7352c].entries()) {
    const x = (j - 1.5) * 0.033;
    const w = j === 0 ? 0.015 : 0.018;
    const z = s * (0.052 - 0.005 * Math.abs(2 - j));
    const rise = 0.005 * Math.abs(2 - j);
    sweep(
      grip,
      color,
      [
        [x * 0.81, 0.031, z * 0.34, w * 0.9],
        [x, 0.021, z * 0.86, w * 1.12],
        [x, -0.006 + rise, z, w],
        [x + 0.002, -0.032 + rise, z * 0.77, w * 0.93],
        [x + 0.004, -0.043 + rise, z * 0.22, w],
        [x + 0.006, -0.036 + rise, -z * 0.39, w * 0.89],
        [x + 0.005, -0.01, -z * 0.66, w * 0.61],
      ],
      8,
      0.18,
      false,
      { material: "skin" },
    );
  }
  sweep(
    grip,
    0xff5736,
    flow([
      [0.008, 0.026, -s * 0.017, 0.023],
      [0.045, 0.023, -s * 0.035, 0.026],
      [0.069, -0.005, -s * 0.031, 0.021],
      [0.063, -0.033, -s * 0.019, 0.02],
      [0.039, -0.049, s * 0.004, 0.015],
      [0.025, -0.047, s * 0.016, 0.006],
    ]),
    8,
    0.19,
    false,
    { material: "skin" },
  );
}

function arms(
  r: Rig,
  skin: number,
  main: number,
  edging: number,
  heavy: boolean,
) {
  for (const { a, e, h, s } of both(r)) {
    const oni = skin === scarlet;
    a.position.z = s * (heavy ? 0.158 : 0.129);
    if (oni) {
      // Roll the deltoid into the collar and leave clearance beneath the
      // near pauldron. The bare shoulder has a fuller outer contour.
      sweep(
        a,
        skin,
        [
          [-0.032, 0.079, -s * 0.088, 0.042, 0.048],
          [-0.014, 0.067, -s * 0.05, 0.078, 0.067],
          [-0.006, 0.037, -s * 0.024, 0.105, s > 0 ? 0.082 : 0.115],
          [0, -0.009, -s * 0.009, 0.108, s > 0 ? 0.08 : 0.121],
          [0.006, -0.055, 0, 0.094, s > 0 ? 0.082 : 0.103],
          [0.011, -0.095, 0, 0.083, 0.08],
          [0, -0.14, 0, 0.065],
          [0, -0.172, 0, 0.045],
        ],
        12,
        0.16,
        true,
        {
          material: "skin",
          blend: {
            bone: r.torso,
            weights: [1, 0.76, 0.43, 0.14, 0.04, 0, 0, 0],
          },
        },
      );
    } else
      sweep(
        a,
        skin,
        [
          [-0.012, 0.066, 0, 0.043, 0.063],
          [-0.011, 0.022, 0, heavy ? 0.112 : 0.078, heavy ? 0.102 : 0.072],
          [0.003, -0.049, 0, heavy ? 0.096 : 0.064, heavy ? 0.1 : 0.067],
          [
            0.015,
            -0.098,
            s * 0.006,
            heavy ? 0.086 : 0.059,
            heavy ? 0.082 : 0.051,
          ],
          [0, -0.145, 0, heavy ? 0.06 : 0.052],
          [0, -0.182, 0, 0.046],
        ],
        9,
        0.14,
        true,
        { blend: { bone: e, weights: [0, 0, 0, 0.06, 0.34, 0.87] } },
      );
    if (heavy) {
      sweep(
        a,
        skin,
        [
          [0.032, -0.013, 0, 0.03],
          [0.065, -0.067, s * 0.023, 0.048, 0.066],
          [0.051, -0.105, s * 0.026, 0.041, 0.052],
          [0.026, -0.149, 0, 0.019],
        ],
        7,
        0.18,
        false,
      );
      line(a, ivory, 0.012, [
        [0.034, -0.116, s * 0.079],
        [0.05, -0.091, s * 0.09],
        [0.035, -0.069, s * 0.094],
        [0.011, -0.073, s * 0.095],
        [0.004, -0.1, s * 0.094],
        [-0.039, -0.099, s * 0.076],
        [-0.048, -0.061, s * 0.063],
      ]);
      trim(a, -0.147, 0.068, gold, 0.02);
      if (!oni)
        sweep(
          a,
          skin,
          flow([
            [-0.043, 0.073, 0, 0.03],
            [-0.013, 0.042, s * 0.047, 0.079, 0.065],
            [0.008, -0.004, s * 0.062, 0.077, 0.058],
            [0.012, -0.071, s * 0.075, 0.019],
          ]),
          9,
          0.19,
          false,
          { material: "skin" },
        );
      if (!oni || s === 1)
        pauldron(a, s, main, edging, s === 1 ? 0.128 : 0.106);
    } else {
      lamella(a, -0.074, 0, 0.087, main, edging);
      lamella(a, -0.017, -0.009, 0.099, main, edging);
      if (main === steel) pauldron(a, s, midnight, edging, 0.14);
    }
    if (oni) {
      kanaboGrip(e, s === 1 ? r.weapon : h, s);
      continue;
    }
    sweep(
      e,
      skin,
      [
        [0, 0.038, 0, 0.046],
        [0, -0.045, 0, heavy ? 0.086 : 0.061],
        [0, -0.109, 0, 0.055],
        [0, -0.164, 0, 0.039],
      ],
      10,
      0.15,
    );
    if (!heavy) {
      lamella(e, -0.053, 0, 0.071, main, edging);
      lamella(e, -0.008, 0, 0.076, main, edging);
      trim(e, -0.128, 0.058, edging, 0.014);
    } else {
      sweep(
        e,
        skin,
        flow([
          [0.029, 0.015, 0, 0.029],
          [0.047, -0.034, s * 0.016, 0.052, 0.062],
          [0.046, -0.074, s * 0.022, 0.038, 0.042],
          [0.021, -0.14, 0, 0.014],
        ]),
        9,
        0.18,
        false,
        { material: "skin" },
      );
      bindings(e, -0.068, 0.079);
    }
    grip(s === 1 ? r.weapon : h, skin, s, heavy);
  }
}

// Layered locks with a moving undercoat. Keep the root buried in the
// occiput while the last third rolls over the shoulder on impact.
function ashMane(r: Rig, scale: number, split = false) {
  const b = r.hair;
  orb(
    b,
    0x998397,
    [-0.052, 0.007, 0],
    [0.103, 0.101, 0.105],
    0.11,
    false,
    "hair",
  );
  for (const s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const u = i / 7,
        y = 0.066 - u * 0.112,
        z = s * (0.033 + 0.078 * sin(u * 2.5));
      const length =
        scale * (0.21 + 0.112 * sin(3 * u) + 0.037 * sin(5 * i + s));
      const end = 0.126 - 0.297 * u + 0.034 * cos(i * 5 + s);
      const w = 0.034 + 0.022 * sin(PI * u);
      const path = flow([
        [0.012, y, z, w * 0.55],
        [-0.071, y + 0.032, z * 1.14, w],
        [-length * 0.49, y + 0.027 + end * 0.37, z * 1.23, w * 0.93],
        [-length * 0.77, y + end * 0.73 + 0.019 * cos(i), z * 1.42, w * 0.56],
        [-length, y + end + 0.028 * sin(i * 2.9), z * 1.08, 0.001],
      ]);
      if (split) {
        // Flatten the broad locks into overlapping tufts, with a hooked
        // silhouette and fine flyaways parting from the outer ridge.
        for (const [j, ring] of path.entries()) {
          const u = j / (path.length - 1);
          ring[1] += u * u * 0.024 * sin(6.4 * u + i * 2.3 + s);
          ring[3] *= 1 - 0.4 * u * u;
          ring[4] = ring[3] * 0.77;
        }
      }
      const curl = secondaryJoint(b, "lock" + s + "_" + i, [0, 0, 0]);
      curl.userData.flex = [1 + (i % 3), 0.55 + 0.19 * sin(i), s];
      const blend = {
        bone: curl,
        weights: [0, 0.04, 0.1, 0.24, 0.38, 0.57, 0.76, 0.9, 1],
      };
      sweep(
        b,
        [0xfff2dc, 0xd3bfd0, 0xf2ded1, 0xaf9fb8][i % 4],
        path,
        8,
        0.13,
        i % 3 === 0,
        { material: "hair", blend },
      );
      sweep(
        b,
        ivory,
        path.map(([x, h, d, r], j) => {
          if (!split)
            return [x, h + r * 0.24, d + s * r * 0.88, r * 0.16, r * 0.14];
          const u = j / (path.length - 1);
          const peel = u ** 2 * sin(i * 2.7 + s);
          return [
            x - 0.024 * peel,
            h + r * 0.35 + 0.042 * peel + 0.012 * u * sin(8 * u + i),
            d + s * (r * 0.65 + 0.026 * u ** 2),
            r * (0.18 + 0.13 * sin(PI * u)),
            r * 0.23,
          ];
        }),
        5,
        0.11,
        false,
        { material: "hair", blend },
      );
    }
}

function oniFace(r: Rig, skin: number, eye: number, outward = false) {
  const b = r.head;
  const red = skin === scarlet;
  const cheek = red ? 0xb6222c : skin;
  b.position.set(0.058, 0.261, 0);
  sweep(
    b,
    skin,
    flow([
      [-0.008, -0.022, 0, 0.061, 0.079],
      [0.018, 0.054, 0, 0.099, 0.115],
      [0.014, 0.118, 0, 0.112, 0.113],
      [0.001, 0.182, 0, 0.095, 0.102],
      [-0.016, 0.207, 0, 0.06, 0.069],
    ]),
    12,
    0.19,
    true,
    { material: red ? "skin" : "lacquer" },
  );
  // Separate mandible, deep oral cavity and hooked nasal bridge.
  sweep(
    b,
    cheek,
    [
      [0.055, 0.04, 0, 0.041, 0.094],
      [0.103, -0.015, 0, 0.044, 0.083],
      [0.154, -0.025, 0, 0.029, 0.063],
      [0.183, -0.017, 0, 0.016, 0.047],
    ],
    9,
    0.22,
  );
  sweep(
    b,
    0x210f22,
    [
      [0.096, 0.053, 0, 0.033, 0.103],
      [0.147, 0.026, 0, 0.044, 0.086],
      [0.181, 0.024, 0, 0.03, 0.049],
    ],
    10,
    0.06,
    false,
  );
  sweep(
    b,
    skin,
    [
      [0.079, 0.159, 0, 0.03, 0.052],
      [0.132, 0.124, 0, 0.027, 0.033],
      [0.164, 0.088, 0, 0.021, 0.035],
      [0.19, 0.075, 0, 0.014, 0.026],
    ],
    8,
    0.21,
    false,
  );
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
      const x = 0.107 + i * 0.02,
        z = s * (0.094 - i * i * 0.0038),
        y = 0.06 - i * 0.002;
      sweep(
        b,
        ivory,
        [
          [x, y, z, 0.011],
          [x + 0.008, y - 0.014, z, 0.009],
          [x + 0.014, y - (i === 2 ? 0.047 : 0.028), z, 0.001],
        ],
        6,
        0.32,
        false,
        { material: "bone" },
      );
    }
    sweep(
      b,
      ivory,
      flow([
        [0.124, -0.011, s * 0.068, 0.018],
        [0.157, 0.001, s * 0.085, 0.017],
        [0.186, 0.029, s * 0.095, 0.012],
        [0.195, 0.067, s * 0.083, 0],
      ]),
      8,
      0.38,
      true,
      { material: "bone" },
    );
    if (outward) {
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
        horn.map(([x, y, z, w]) => [
          x + w * 0.55,
          y,
          z + s * w * 0.57,
          w * 0.24,
        ]),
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
}
function oni(r: Rig) {
  r.hips.position.y = 0.47;
  const b = r.torso;
  sweep(
    b,
    crimson,
    [
      [0, -0.049, 0, 0.084, 0.12],
      [0, 0.078, 0, 0.126, 0.153],
      [0, 0.167, 0, 0.14, 0.194],
      [0, 0.225, 0, 0.097, 0.175],
    ],
    11,
    0.24,
  );
  for (const s of [-1, 1]) {
    // Trapezius to clavicle, broad lower pectoral edge and external oblique.
    sweep(
      b,
      crimson,
      [
        [0.013, 0.311, 0, 0.078],
        [-0.018, 0.257, s * 0.076, 0.087],
        [-0.037, 0.217, s * 0.169, 0.062],
      ],
      9,
      0.19,
      false,
      { material: "skin" },
    );
    sweep(
      b,
      scarlet,
      flow([
        [0.119, 0.106, s * 0.053, 0.021, 0.05],
        [0.133, 0.123, s * 0.079, 0.048, 0.076],
        [0.125, 0.168, s * 0.094, 0.06, 0.085],
        [0.093, 0.197, s * 0.132, 0.046, 0.068],
        [0.052, 0.196, s * 0.175, 0.038, 0.047],
      ]),
      10,
      0.18,
      false,
      {
        material: "skin",
        blend: {
          bone: s > 0 ? r.arm : r.offArm,
          weights: [0, 0, 0.02, 0.05, 0.12, 0.24, 0.43, 0.68, 0.89],
        },
      },
    );
    sweep(
      b,
      0xcc2631,
      [
        [0.094, -0.028, s * 0.05, 0.023, 0.05],
        [0.111, 0.011, s * 0.047, 0.031, 0.052],
        [0.122, 0.074, s * 0.039, 0.032, 0.044],
        [0.133, 0.129, s * 0.034, 0.027, 0.033],
      ],
      9,
      0.19,
      false,
      { material: "skin" },
    );
    sweep(
      b,
      0xb31c2a,
      [
        [0.055, -0.024, s * 0.074, 0.038],
        [0.09, 0.04, s * 0.097, 0.037],
        [0.059, 0.106, s * 0.135, 0.037],
      ],
      8,
      0.19,
      false,
      { material: "skin" },
    );
    for (let i = 0; i < 2; i++)
      line(b, 0x91152a, 0.003, [
        [0.152 - i * 0.007, 0.072 - i * 0.037, s * 0.013],
        [0.15 - i * 0.007, 0.065 - i * 0.037, s * 0.045],
        [0.124 - i * 0.007, 0.07 - i * 0.037, s * 0.075],
      ]);
    line(
      b,
      midnight,
      0.016,
      [
        [-0.109, 0.211, s * 0.106],
        [0.029, 0.233, s * 0.146],
        [0.159, 0.166, s * 0.084],
        [0.164, 0.114, 0],
      ],
      0.45,
    );
  }
  sweep(
    b,
    gold,
    [
      [0.164, 0.143, 0, 0.015],
      [0.17, 0.109, 0, 0.023, 0.043],
      [0.154, 0.047, 0, 0.002],
    ],
    5,
    0.93,
  );
  legArmor(r, steel, gold, true);
  arms(r, scarlet, steel, gold, true);
  obi(r, crimson);
  oniFace(r, scarlet, 0xffbd35, true);
  ashMane(r, 1.17, true);
  const k = r.weapon;
  sweep(
    k,
    0x382031,
    [
      [-0.186, 0, 0, 0.022],
      [0.185, 0, 0, 0.024],
      [0.233, 0, 0, 0.049],
    ],
    10,
    0.29,
  );
  sweep(
    k,
    0x242437,
    [
      [0.204, 0, 0, 0.045],
      [0.263, 0, 0, 0.057],
      [0.565, 0, 0, 0.084],
      [0.671, 0, 0, 0.091],
      [0.702, 0, 0, 0.073],
    ],
    10,
    0.91,
    true,
    { creaseCaps: true, material: "steel" },
  );
  for (const [x, w] of [
    [-0.172, 0.036],
    [0.18, 0.039],
    [0.228, 0.059],
    [0.453, 0.08],
    [0.653, 0.098],
    [0.69, 0.087],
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
      0.95,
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
      0.94,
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
        [0.251, 0.057 * y, 0.057 * z],
        [0.584, 0.086 * y, 0.086 * z],
        [0.668, 0.091 * y, 0.091 * z],
      ],
      0.9,
    );
  }
  for (const [i, x] of [0.281, 0.365, 0.504, 0.592].entries()) {
    const d = 0.055 + 0.079 * (x - 0.25);
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + ((i % 2) * PI) / 6;
      const h = 0.035 + 0.006 * sin(3 * i + j * 5);
      const stud = (r: number, w: number): Section => [
        x,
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
        i === 3 ? 0xa59581 : 0x7e8291,
        [
          stud(d, 0.023),
          stud(d + 0.011, 0.024),
          stud(d + h, 0.011),
          stud(d + h + 0.004, 0.007),
        ],
        5,
        0.93,
        false,
        { creaseCaps: true, material: "steel" },
      );
    }
  }
  r.tip.position.set(0.658, -0.098, 0);
}
function kabuto(r: Rig, main: number, edging: number) {
  const b = r.head;
  sweep(
    b,
    main,
    [
      [0, 0.128, 0, 0.133, 0.129],
      [0, 0.187, 0, 0.109, 0.113],
      [0, 0.239, 0, 0.032],
    ],
    10,
    0.66,
  );
  for (let j = 0; j < 4; j++) {
    const a = j * 1.6;
    line(
      b,
      edging,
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
      edging,
      [
        [-0.069, y - 0.042, 0, 0.11, 0.15],
        [-0.076, y - 0.053, 0, 0.111, 0.153],
      ],
      9,
      0.89,
      false,
    );
  }
  // Deep black visor with a burnished lip, lifted clear of the sockets.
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
    line(
      b,
      bronze,
      0.005,
      [
        [0.019, 0.137, 0.133 * s],
        [0.123, 0.145, 0.118 * s],
        [0.19, 0.143, 0.07 * s],
        [0.195, 0.142, 0],
      ],
      0.9,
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
      line(
        b,
        bronze,
        0.005,
        [
          [-0.166, y - 0.03, z + 0.005],
          [-0.019, y - 0.058, z + 0.005],
          [0.03, y - 0.042, z + 0.005],
        ],
        0.86,
      );
      for (const x of [-0.083, -0.031, 0.009])
        orb(
          b,
          edging,
          [x, y - 0.023, z + 0.004],
          [0.005, 0.006, 0.006],
          0.92,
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
  orb(b, fire, [0.213, 0.178, 0], [0.008, 0.014, 0.012], 2, false);
}

function menpo(b: Bone) {
  for (const s of [-1, 1]) {
    sweep(
      b,
      0x262136,
      [
        [0.008, 0.11, s * 0.096, 0.024],
        [0.058, 0.076, s * 0.113, 0.029, 0.019],
        [0.103, 0.01, s * 0.105, 0.032, 0.022],
        [0.155, -0.013, s * 0.069, 0.023],
        [0.178, -0.017, 0, 0.021],
      ],
      6,
      0.72,
      true,
    );
    line(
      b,
      bronze,
      0.005,
      [
        [0.018, 0.103, s * 0.116],
        [0.084, 0.069, s * 0.13],
        [0.125, 0.004, s * 0.11],
        [0.176, -0.003, s * 0.045],
      ],
      0.9,
    );
    sweep(
      b,
      steel,
      [
        [0.044, 0.082, s * 0.121, 0.015],
        [0.108, 0.079, s * 0.116, 0.018],
        [0.159, 0.071, s * 0.06, 0.011],
      ],
      5,
      0.9,
      false,
    );
    sweep(
      b,
      ivory,
      flow([
        [0.144, 0.068, s * 0.085, 0.011],
        [0.167, 0.05, s * 0.086, 0.011],
        [0.182, 0.019, s * 0.083, 0.001],
      ]),
      7,
      0.42,
      false,
    );
  }
  sweep(
    b,
    0x422337,
    [
      [0.158, 0.116, 0, 0.011],
      [0.184, 0.077, 0, 0.021, 0.039],
      [0.195, 0.065, 0, 0.009, 0.03],
    ],
    6,
    0.67,
    false,
  );
  for (let i = 0; i < 3; i++) {
    const y = -0.017 - i * 0.018;
    sweep(
      b,
      steel,
      [
        [0.126, y, 0.087, 0.011],
        [0.17, y - 0.01, 0.045, 0.014],
        [0.18, y - 0.013, 0, 0.012],
        [0.17, y - 0.01, -0.045, 0.014],
        [0.126, y, -0.087, 0.011],
      ],
      6,
      0.68,
      false,
    );
  }
}
function cuirass(r: Rig, main: number, edging: number, gem: number) {
  const b = r.torso;
  for (let i = 0; i < 4; i++) {
    const y = 0.014 + i * 0.047,
      w = 0.098 + i * 0.014;
    sweep(
      b,
      main,
      [
        [0, y + 0.066, 0, w * 0.85, w],
        [0.008, y, 0, w, w * 1.1],
        [0.004, y - 0.02, 0, w * 0.88, w * 1.05],
      ],
      10,
      0.42,
    );
    sweep(
      b,
      edging,
      [
        [0.008, y + 0.01, 0, w + 0.004, w * 1.13],
        [0.008, y - 0.001, 0, w + 0.005, w * 1.12],
      ],
      10,
      0.88,
      false,
    );
  }
  for (let i = -1; i <= 1; i += 2) {
    line(
      b,
      edging,
      0.009,
      [
        [0.006, 0.213, 0.131 * i],
        [0.114, 0.174, 0.122 * i],
        [0.156, 0.137, 0],
      ],
      0.9,
    );
    line(
      b,
      edging,
      0.006,
      [
        [0.114, 0.142, 0.107 * i],
        [0.119, 0.094, 0.071 * i],
        [0.092, 0.048, 0.069 * i],
      ],
      0.74,
    );
  }
  orb(b, gem, [0.158, 0.143, 0], [0.021, 0.038, 0.029], 1.9);
}
function lord(r: Rig) {
  legArmor(r, steel, gold, false);
  arms(r, midnight, steel, gold, false);
  cuirass(r, 0x211e34, bronze, fire);
  oniFace(r, 0x651928, 0xff9822);
  kabuto(r, midnight, 0xe5a54d);
  menpo(r.head);
  ashMane(r, 0.96);
  obi(r, crimson);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = 0.069 + i * 0.035;
      line(
        r.torso,
        crimson,
        0.008,
        [
          [0.138, y, s * 0.041],
          [0.125, y + 0.027, s * 0.093],
          [0.071, y + 0.054, s * 0.137],
        ],
        0.29,
      );
    }
  }
  const k = r.weapon;
  // Long wrapped tang and hooked tsuba.
  sweep(
    k,
    midnight,
    [
      [-0.205, 0, 0, 0.019],
      [-0.17, 0, 0, 0.024],
      [0.109, 0, 0, 0.022],
    ],
    10,
    0.3,
  );
  for (let i = 0; i < 11; i++) {
    const x = -0.178 + i * 0.024;
    line(
      k,
      i % 2 ? crimson : bronze,
      0.005,
      [
        [x, -0.021, 0],
        [x + 0.016, 0, 0.023],
        [x, 0.022, 0],
      ],
      0.53,
    );
  }
  for (const x of [-0.194, 0.075, 0.105]) {
    const d = x === 0.075 ? 0.077 : 0.034;
    sweep(
      k,
      bronze,
      [
        [x - 0.014, 0, 0, d * 0.76],
        [x - 0.006, 0, 0, d],
        [x + 0.007, 0, 0, d],
        [x + 0.014, 0, 0, d * 0.83],
      ],
      8,
      0.94,
      true,
      { creaseCaps: true },
    );
  }
  for (const s of [-1, 1]) {
    sweep(
      k,
      0x392637,
      flow([
        [0.08, 0, 0, 0.037],
        [0.071, 0.064 * s, 0, 0.027],
        [0.096, 0.103 * s, 0, 0.018],
        [0.162, 0.125 * s, 0, 0],
      ]),
      6,
      0.81,
    );
    line(
      k,
      gold,
      0.005,
      [
        [0.068, 0.018 * s, 0.037],
        [0.064, 0.069 * s, 0.026],
        [0.095, 0.099 * s, 0.019],
        [0.161, 0.125 * s, 0],
      ],
      0.92,
    );
  }
  // Stations from the habaki to the kissaki. Each facet gets a hard
  // boundary so the hollow fuller stays dark beside a moving steel bevel.
  const stations = [
    [0.107, 0, 0.044],
    [0.159, 0.004, 0.059],
    [0.35, 0.01, 0.053],
    [0.566, 0.029, 0.046],
    [0.707, 0.055, 0.037],
    [0.758, 0.072, 0.024],
    [0.817, 0.108, 0.0005],
  ];
  const profile = [
    [1, 0.005],
    [0.84, 0.018],
    [0.45, 0.023],
    [0.29, 0.015],
    [0.07, 0.016],
    [-0.07, 0.024],
    [-0.59, 0.017],
    [-0.94, 0.004],
    [-1, 0.001],
  ];
  const colors = [
    0x915046, 0x2b2634, 0x795053, 0x100e1e, 0x454357, 0x1c192b, 0x9d8490,
    0xffedac,
  ];
  for (let i = 1; i < stations.length; i++) {
    for (let j = 0; j < colors.length; j++) {
      const at = (n: number, h: number): Point => {
        const [x, y, w] = stations[n],
          [a, d] = profile[h];
        return [x, y + w * a, d * Math.min(1, w / 0.04)];
      };
      const edge = j === colors.length - 1;
      plate(
        k,
        colors[j],
        [at(i - 1, j), at(i, j), at(i, j + 1), at(i - 1, j + 1)],
        0.022,
        edge ? 2 : 0.93,
        false,
        0,
        edge ? "emissive" : "steel",
      );
    }
  }
  line(
    k,
    0xff5516,
    0.004,
    stations.map(([x, y, w]) => [x, y + w * 0.25, Math.min(0.021, w * 0.73)]),
    2,
  );
  // Low embers trace the spine between the three taller, forked flames.
  for (const [i, [x, len, h]] of [
    [0.133, 0.167, 0.05],
    [0.258, 0.092, 0.025],
    [0.331, 0.225, 0.061],
    [0.51, 0.157, 0.035],
    [0.624, 0.163, 0.021],
  ].entries()) {
    const y = 0.057 + 0.089 * x * x;
    const wisp = secondaryJoint(k, "ember" + i, [x, y, 0]);
    wisp.userData.ember = i + 1;
    const path: Section[] = flow([
      [0, -0.014, 0.006, 0.006],
      [len * 0.24, 0.002, 0.008, 0.015, 0.01],
      [len * 0.51, h * 0.52, 0, 0.017, 0.011],
      [len * 0.76, h * 0.51, 0.003, 0.009],
      [len, h, 0, 0.0001],
    ]);
    sweep(wisp, 0xc42b13, path, 7, 0.49, false);
    sweep(
      wisp,
      0xff7916,
      path.map(([a, b, z, w]) => [a, b - w * 0.24, z + w * 0.66, w * 0.55]),
      6,
      2,
      false,
    );
    sweep(
      wisp,
      0xffda71,
      path.map(([a, b, z, w]) => [a, b - w * 0.39, z + w * 0.99, w * 0.21]),
      5,
      2,
      false,
    );
  }
  for (const [i, [x, y, length, height, curl]] of [
    [0.193, 0.061, 0.151, 0.104, 0.009],
    [0.376, 0.064, 0.191, 0.188, 0.048],
    [0.594, 0.08, 0.147, 0.128, 0.028],
  ].entries()) {
    const root = secondaryJoint(k, "flare" + i, [x, y, 0]);
    const tip = secondaryJoint(root, "flicker" + i, [
      length * 0.48,
      height * 0.4,
      0,
    ]);
    root.userData.ember = 6 + i;
    tip.userData.ember = 9 + i;
    const path = flow([
      [0, -0.009, 0.004, 0.012, 0.007],
      [length * 0.29, height * 0.16, 0.004, 0.031, 0.014],
      [length * 0.56, height * 0.38, 0, 0.026, 0.013],
      [length * 0.68 - curl, height * 0.69, -0.005, 0.014, 0.009],
      [length * 0.78 - 0.46 * curl, height * 0.83, 0.003, 0.008, 0.005],
      [length * (i === 2 ? 0.73 : 1), height, 0.014, 0],
    ]);
    const blend = {
      bone: tip,
      weights: [0, 0, 0, 0.04, 0.15, 0.33, 0.58, 0.81, 0.93, 1, 1],
    };
    sweep(root, 0xff4114, path, 7, 2, false, { blend });
    // The bright core dies away before the tip and peels off at the bend.
    sweep(
      root,
      0xffbd38,
      path
        .slice(0, 9)
        .map(([a, b, z, w], j) => [
          a + 0.2 * w,
          b - w * 0.15,
          z + 0.46 * w,
          w * (0.72 - 0.09 * j),
        ]),
      6,
      2,
      false,
      { blend },
    );
    sweep(
      root,
      0xff7615,
      flow([
        [length * 0.38, height * 0.23, 0, 0.016],
        [length * 0.71, height * 0.33, 0.009, 0.014],
        [length * 0.88, height * 0.52, 0.01, 0.007],
        [length * 1.12, height * (0.53 + 0.07 * i), 0, 0],
      ]),
      5,
      2,
      false,
    );
  }
  r.tip.position.set(0.817, 0.108, 0);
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
  sweep(
    r.torso,
    hue,
    [
      [0, -0.07, 0, 0.091, 0.089],
      [0, 0.067, 0, 0.081, 0.11],
      [0, 0.175, 0, 0.124, 0.132],
      [0, 0.209, 0, 0.073, 0.091],
    ],
    10,
    0.07,
  );
  for (const side of [-1, 1]) {
    line(
      r.torso,
      edging,
      0.008,
      [
        [0.002, 0.206, 0.107 * side],
        [0.078, 0.155, 0.1 * side],
        [0.114, 0.09, 0.018 * side],
        [0.086, 0.024, 0.037 * side],
      ],
      0.6,
    );
  }
  // A fluted robe hangs from the sash and trails into the tail joint.
  const skirt: Section[] = flow([
    [0, 0.052, 0, 0.105, 0.122],
    [0, -0.082, 0, 0.128, 0.149],
    [-0.022, -0.214, 0, 0.149, 0.181],
    [-0.096, -0.346, 0, 0.184, 0.211],
    [-0.167, -0.44, 0, 0.184, 0.218],
  ]);
  const blend = {
    bone: r.tail,
    weights: skirt.map((_, i) => (i / (skirt.length - 1)) ** 1.8),
  };
  sweep(r.hips, hue, skirt, 18, 0.04, true, { blend, material: "cloth" });
  for (let i = 0; i < 14; i++) {
    const angle = (i * PI) / 7;
    const seam = skirt.map(([x, y, , w, d], j): Section => {
      const u = j / (skirt.length - 1),
        a = angle + u * 0.59;
      return [
        x + w * cos(a),
        y - u ** 5 * (0.051 + 0.053 * sin(i * 3)),
        d! * sin(a),
        0.013 + 0.03 * u,
        0.018 + 0.031 * u,
      ];
    });
    sweep(r.hips, i % 3 ? hue : midnight, seam, 7, 0.05, false, {
      blend,
      material: "cloth",
    });
    if (i % 3 === 1)
      sweep(
        r.hips,
        edging,
        seam.map(([x, y, z, w], j) => [
          x + w * cos(angle + j * 0.074),
          y,
          z + w * sin(angle + j * 0.074),
          0.003,
        ]),
        5,
        0.52,
        false,
        { blend },
      );
  }
  for (const { a, e, h, s } of both(r)) {
    sweep(
      a,
      hue,
      [
        [0, 0.054, 0, 0.057],
        [0.013, -0.036, 0, 0.084],
        [0, -0.17, 0, 0.135],
      ],
      10,
      0.24,
    );
    trim(a, -0.165, 0.139, edging, 0.02, 0.5);
    shred(a, hue, 0, -0.102, 0.049 * s, 0.18, 0.042, s);
    sweep(
      e,
      midnight,
      [
        [0, 0.03, 0, 0.047],
        [0, -0.138, 0, 0.022],
      ],
      8,
    );
    orb(h, ivory, [0, 0, 0], [0.039, 0.038, 0.029], 0.17);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.014,
        dx = sin(i * 0.84) * 0.023;
      sweep(
        h,
        ivory,
        [
          [0.009, 0, z, 0.009],
          [0.06 + dx, 0.02, z, 0.012],
          [0.081 + dx, 0.002, z, 0.007],
          [0.085 + dx, -0.031, z, 0.001],
        ],
        6,
        0.34,
      );
    }
  }
}
function spirit(r: Rig) {
  robe(r, teal, 0x89e3bc);
  obi(r, crimson);
  const b = r.head;
  r.head.position.y = 0.34;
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
  r.head.scale.setScalar(0.99);
  r.head.position.y = 0.254;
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
  katana(k, silver, false, 0.827);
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
  sweep(
    body,
    scale,
    [
      [-0.112, -0.091, 0, 0.147],
      [0.022, -0.027, 0, 0.183],
      [0.078, 0.107, 0, 0.146],
      [0.052, 0.171, 0, 0.106],
      [0.049, 0.22, 0, 0.112],
    ],
    11,
    0.37,
  );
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
    sweep(
      a,
      hue,
      [
        [0, 0.061, 0, 0.056],
        [0, 0.012, 0, 0.089],
        [0, -0.113, 0, 0.106],
        [0, -0.178, 0, 0.087],
      ],
      9,
      0.19,
      true,
      { blend: { bone: e, weights: [0, 0, 0.16, 0.79] } },
    );
    sweep(
      e,
      hue,
      [
        [0, 0.048, 0, 0.063],
        [0, -0.027, 0, 0.091],
        [-0.041, -0.119, 0, 0.106, 0.084],
        [-0.054, -0.139, 0, 0.119, 0.094],
      ],
      9,
      0.18,
    );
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
    trim(e, -0.127, 0.063, gold, 0.014);
    sweep(
      h,
      ivory,
      [
        [-0.049, 0, 0, 0.024],
        [0, 0, 0, 0.047, 0.038],
        [0.043, 0.001, 0, 0.034],
      ],
      7,
      0.27,
    );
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
  sweep(
    r.torso,
    obsidian,
    [
      [0, -0.068, 0, 0.111],
      [0.027, 0.103, 0, 0.128, 0.18],
      [0, 0.183, 0, 0.139, 0.225],
      [0, 0.196, 0, 0.089, 0.18],
    ],
    12,
    0.71,
  );
  oniFace(r, obsidian, fire);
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
    sweep(
      a,
      obsidian,
      [
        [0, 0.064, 0, 0.069],
        [0, 0.014, 0, 0.107],
        [0, -0.151, 0, 0.058],
      ],
      10,
      0.51,
    );
    pauldron(a, s, 0xc47a22, 0xffd76b, 0.173);
    trim(a, -0.06, 0.092, bronze, 0.021);
    sweep(
      e,
      obsidian,
      [
        [0, 0.026, 0, 0.051],
        [0, -0.066, 0, 0.097],
        [0, -0.164, 0, 0.049],
      ],
      9,
      0.63,
    );
    trim(e, -0.048, 0.103, gold, 0.023);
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
export function createKeeper(id: number) {
  const r = makeRig();
  r.root.userData.keeper = id;
  (keepers[id] ?? oni)(r);
  const mantle =
    id === 2
      ? cloak(r, 0xe12638, 0x470d27, 0.625)
      : id === 7
        ? cloak(r, 0x6e4299, 0x271a39, 0.42)
        : id === 4
          ? cloak(r, 0x473c73, 0x15112b, 0.5)
          : undefined;
  finishRig(r);
  mantle?.();
  return r;
}
