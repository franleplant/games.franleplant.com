import { Drapery } from "./hero-model.ts";
import type { Bone } from "three";
import {
  secondaryJoint,
  flow,
  makeRig,
  orb,
  plate,
  sweep,
  type Point,
  type Rig,
  type Section,
} from "./model-kit.ts";

const { sin, cos, PI } = Math;
const ink = 0x161324,
  fur = 0x29233a,
  iron = 0x40405c,
  gold = 0xeeb45d,
  silver = 0xced7e6,
  bone = 0xffebca,
  red = 0xea3028,
  wine = 0x95112d,
  spark = 0xffbf22,
  jade = 0x47ffda,
  sea = 0x218089,
  plum = 0x712c70;
const sides = [1, -1];
const limbs = (r: Rig) => [
  {
    upper: r.arm,
    lower: r.elbow,
    palm: r.hand,
    leg: r.thigh,
    shin: r.knee,
    paw: r.foot,
    s: 1,
  },
  {
    upper: r.offArm,
    lower: r.offElbow,
    palm: r.offHand,
    leg: r.offThigh,
    shin: r.offKnee,
    paw: r.offFoot,
    s: -1,
  },
];

// Fine markings and binding cord share the same surface as the armor.
// Keep the small reliefs unoutlined to preserve them at phone resolution.
function cord(
  b: Bone,
  hue: number,
  width: number,
  path: Point[],
  finish = 0.23,
) {
  sweep(
    b,
    hue,
    path.map(([x, y, z]) => [x, y, z, width]),
    5,
    finish,
    false,
  );
}
function band(
  b: Bone,
  hue: number,
  y: number,
  radius: number,
  width: number,
  finish = 0.74,
) {
  sweep(
    b,
    hue,
    [
      [0, y, 0, radius],
      [0, y - width, 0, radius * 0.98],
    ],
    9,
    finish,
    false,
  );
}
function gem(b: Bone, hue: number, [x, y, z]: Point, d: number, finish = 0.7) {
  sweep(
    b,
    hue,
    [
      [x, y - d, z, d * 0.28],
      [x, y, z, d],
      [x, y + d, z, d * 0.28],
    ],
    6,
    finish,
    false,
  );
}
function sash(b: Bone, hue: number, span: number) {
  for (const s of sides) {
    const h = 0.061 * s;
    sweep(
      b,
      hue,
      flow([
        [0.016, 0, 0, 0.037],
        [-span * 0.29, 0.025, h, 0.033, 0.021],
        [-span * 0.55, 0.018 + h, h, 0.032, 0.015],
        [-span * 0.82, h * 0.82, h * 1.38, 0.027, 0.013],
        [-span, h + 0.043, h, 0],
      ]),
      6,
      0.14,
    );
    sweep(
      b,
      hue,
      [
        [-span * 0.61, 0.012 + h, h * 1.21, 0.019],
        [-span * 0.88, h * 0.86 - 0.018, h * 1.39, 0.016],
        [-span * 1.12, h - 0.009, h * 1.47, 0],
      ],
      5,
      0.16,
      false,
    );
  }
}
function crest(b: Bone, hue: number, shadow: number, len: number) {
  // High central crest, swept sideburns and a split at the nape.
  sweep(
    b,
    shadow,
    [
      [0.052, 0, 0, 0.056, 0.094],
      [-0.054, 0.014, 0, 0.107, 0.112],
      [-len * 0.6, 0.063, 0, 0.073, 0.092],
      [-len, 0.173, 0, 0],
    ],
    8,
    0.11,
  );
  for (const s of sides) {
    sweep(
      b,
      hue,
      flow([
        [0.018, 0.028, 0.058 * s, 0.048],
        [-0.087, 0.065, 0.081 * s, 0.063, 0.044],
        [-len * 0.61, 0.127, 0.061 * s, 0.038],
        [-len * 0.83, 0.222, 0.049 * s, 0],
      ]),
      7,
      0.16,
    );
    sweep(
      b,
      hue,
      [
        [0.018, -0.017, 0.073 * s, 0.038],
        [-0.079, -0.014, 0.105 * s, 0.053, 0.031],
        [-len * 0.66, 0.024, 0.131 * s, 0.044, 0.021],
        [-len * 1.08, 0.087, 0.129 * s, 0],
      ],
      7,
      0.13,
      false,
    );
    sweep(
      b,
      shadow,
      [
        [-0.056, -0.034, 0.08 * s, 0.046],
        [-len * 0.55, -0.077, 0.084 * s, 0.036],
        [-len * 0.87, -0.063, 0.073 * s, 0],
      ],
      6,
      0.12,
      false,
    );
  }
}
function talons(b: Bone, color: number, feral = false) {
  for (let j = -1; j <= 1; j++) {
    const z = j * 0.031,
      x = 0.082 - 0.013 * Math.abs(j),
      reach = feral ? 0.104 : 0.063;
    sweep(
      b,
      feral ? 0x614264 : bone,
      [
        [0.003, 0.008, z * 0.68, 0.016],
        [x * 0.61, 0.026, z, 0.018],
        [x, 0.013, z * 1.26, 0.014],
        [x + 0.014, -0.012, z * 1.31, 0.01],
      ],
      6,
      0.2,
      false,
    );
    sweep(
      b,
      color,
      [
        [x, 0.015, z * 1.26, 0.012],
        [x + 0.022, -0.014, z * 1.32, 0.012],
        [x + 0.021, -reach * 0.68, z * 1.38, 0.008],
        [x - 0.011, -reach, z * 1.41, 0],
      ],
      6,
      0.29,
      false,
      { material: "bone" },
    );
  }
  sweep(
    b,
    color,
    [
      [0.006, 0.014, -0.023, 0.017],
      [0.015, 0.051, -0.038, 0.014],
      [0.055, 0.069, -0.031, 0.009],
      [0.072, 0.059, -0.018, 0],
    ],
    6,
    0.24,
    false,
  );
}
// A broken ridge runs from the brow to the lower canines. The visible
// opening is deep enough to read from either side as the torso turns.
function snarlingHead(b: Bone, skin: number, horn: number) {
  sweep(
    b,
    skin,
    [
      [0.012, -0.014, 0, 0.039, 0.072],
      [-0.001, 0.051, 0, 0.088, 0.099],
      [-0.008, 0.118, 0, 0.117, 0.108],
      [0, 0.173, 0, 0.098, 0.104],
      [0.012, 0.21, 0, 0.063, 0.061],
      [0.024, 0.223, 0, 0.023, 0.032],
    ],
    9,
    0.14,
  );
  for (const s of sides) {
    sweep(
      b,
      skin,
      [
        [-0.029, 0.121, s * 0.073, 0.041, 0.036],
        [0.013, 0.096, s * 0.106, 0.026, 0.016],
        [0.067, 0.071, s * 0.095, 0.016],
        [0.099, 0.039, s * 0.082, 0.012],
      ],
      6,
      0.21,
      false,
    );
    if (skin === bone) {
      plate(
        b,
        wine,
        [
          [0.005, 0.199, s * 0.082],
          [0.094, 0.173, s * 0.085],
          [0.129, 0.139, s * 0.072],
          [0.081, 0.162, s * 0.099],
        ],
        0.006,
      );
      sweep(
        b,
        ink,
        [
          [0.021, 0.077, s * 0.111, 0.011],
          [0.039, 0.049, s * 0.102, 0.017],
          [0.006, 0.018, s * 0.092, 0],
        ],
        6,
        0.12,
        false,
      );
    }
  }
  sweep(
    b,
    skin,
    [
      [0.056, 0.15, 0, 0.071, 0.083],
      [0.095, 0.109, 0, 0.067, 0.11],
      [0.119, 0.054, 0, 0.036, 0.083],
      [0.152, 0.041, 0, 0.02, 0.061],
    ],
    9,
    0.16,
  );
  sweep(
    b,
    ink,
    [
      [0.061, 0.068, 0, 0.03, 0.092],
      [0.107, 0.019, 0, 0.05, 0.087],
      [0.141, 0.008, 0, 0.039, 0.064],
    ],
    7,
    0.1,
    false,
  );
  sweep(
    b,
    skin,
    [
      [0.03, 0.069, 0, 0.037, 0.087],
      [0.072, 0.006, 0, 0.026, 0.084],
      [0.137, -0.037, 0, 0.02, 0.061],
      [0.152, -0.024, 0, 0.012, 0.046],
    ],
    8,
    0.2,
  );
  for (const s of sides) {
    const z = (d: number) => s * d;
    sweep(
      b,
      horn,
      [
        [0.024, 0.173, z(0.076), 0.036],
        [0.032, 0.231, z(0.094), 0.027],
        [skin === bone ? 0.009 : -0.007, 0.279, z(0.116), 0.018],
        [
          skin === bone ? -0.026 : -0.023,
          skin === bone && s < 0 ? 0.296 : 0.324,
          z(0.121),
          skin === bone && s < 0 ? 0.013 : 0.009,
        ],
        [
          skin === bone ? -0.051 : 0.006,
          skin === bone && s < 0 ? 0.301 : 0.364,
          z(0.104),
          0,
        ],
      ],
      7,
      0.38,
      true,
      { material: "horn" },
    );
    sweep(
      b,
      ink,
      [
        [0.036, 0.144, z(0.104), 0],
        [0.091, 0.105, z(0.109), 0.029],
        [0.15, 0.086, z(0.041), 0.012],
      ],
      6,
      0.11,
      false,
    );
    sweep(
      b,
      spark,
      [
        [0.049, 0.135, z(0.119), 0],
        [0.099, 0.102, z(0.128), 0.015],
        [0.147, 0.087, z(0.066), 0.002],
      ],
      6,
      2,
      false,
    );
    gem(b, 0xfff379, [0.107, 0.1, z(0.14)], 0.008, 2);
    sweep(
      b,
      skin,
      [
        [0.014, 0.149, z(0.084), 0.021],
        [0.081, 0.153, z(0.101), 0.024],
        [0.139, 0.114, z(0.067), 0.018],
        [0.157, 0.103, z(0.018), 0.012],
      ],
      6,
      0.2,
    );
    for (let i = 0; i < 4; i++) {
      const x = 0.074 + i * 0.023,
        depth = z(0.097 - i * 0.006);
      sweep(
        b,
        bone,
        [
          [x, 0.068 - i * 0.008, depth, 0.012],
          [x + 0.013, 0.041 - i * 0.009 - (i === 3 ? 0.024 : 0), depth, 0],
        ],
        5,
        0.23,
        false,
      );
      sweep(
        b,
        bone,
        [
          [x, -0.001 - i * 0.011, depth, 0.011],
          [x + 0.013, 0.017 - i * 0.011 + (i === 3 ? 0.022 : 0), depth, 0],
        ],
        5,
        0.23,
        false,
      );
    }
    if (skin === bone) {
      // Split brow and carved cheek vent on the imp's bone mask.
      sweep(
        b,
        ink,
        [
          [0.003, 0.163, z(0.089), 0],
          [0.036, 0.151, z(0.119), 0.012],
          [0.074, 0.134, z(0.122), 0.008],
          [0.112, 0.131, z(0.099), 0],
        ],
        6,
        0.14,
        false,
      );
      sweep(
        b,
        bone,
        [
          [0.035, 0.084, z(0.11), 0.012],
          [0.053, 0.051, z(0.118), 0.02],
          [0.028, 0.012, z(0.12), 0.013],
          [-0.006, -0.019, z(0.116), 0],
        ],
        6,
        0.28,
        false,
      );
      sweep(
        b,
        ink,
        [
          [0.124, 0.123, z(0.083), 0],
          [0.145, 0.118, z(0.072), 0.008],
          [0.16, 0.085, z(0.048), 0.006],
          [0.172, 0.08, z(0.021), 0],
        ],
        5,
        0.16,
        false,
      );
    } else {
      // Masseter, lower lip and outward-hooked lower tusks.
      sweep(
        b,
        0xc51b27,
        [
          [0.003, 0.089, z(0.085), 0.038],
          [0.035, 0.026, z(0.097), 0.039],
          [0.081, -0.026, z(0.087), 0.03],
          [0.139, -0.047, z(0.054), 0.018],
        ],
        7,
        0.19,
        false,
        { material: "skin" },
      );
      sweep(
        b,
        bone,
        flow([
          [0.092, -0.028, z(0.09), 0.018],
          [0.112, -0.003, z(0.103), 0.022],
          [0.116, 0.036, z(0.116), 0.014],
          [0.097, 0.069, z(0.13), 0],
        ]),
        7,
        0.26,
        false,
        { material: "bone" },
      );
      sweep(
        b,
        wine,
        [
          [0.005, 0.176, z(0.09), 0.009],
          [0.072, 0.176, z(0.11), 0.016],
          [0.113, 0.151, z(0.101), 0.013],
          [0.147, 0.127, z(0.069), 0],
        ],
        6,
        0.18,
        false,
        { material: "skin" },
      );
      sweep(
        b,
        0xff5431,
        [
          [0.008, 0.152, z(0.11), 0],
          [0.075, 0.148, z(0.124), 0.014],
          [0.127, 0.12, z(0.099), 0.016],
          [0.161, 0.106, z(0.046), 0.011],
        ],
        6,
        0.18,
        false,
        { material: "skin" },
      );
      sweep(
        b,
        ink,
        [
          [0.119, 0.08, z(0.067), 0.002],
          [0.147, 0.062, z(0.079), 0.011],
          [0.162, 0.058, z(0.052), 0],
        ],
        6,
        0.12,
        false,
      );
    }
    cord(b, skin === bone ? red : ink, 0.007, [
      [0.014, 0.097, z(0.115)],
      [0.044, 0.072, z(0.116)],
      [0.019, 0.06, z(0.112)],
      [-0.002, 0.081, z(0.11)],
    ]);
  }
  sweep(
    b,
    skin,
    [
      [0.127, 0.137, 0, 0.026],
      [0.168, 0.082, 0, 0.022, 0.032],
      [0.177, 0.069, 0, 0.015],
    ],
    7,
  );
  gem(b, ink, [0.182, 0.065, 0.014], 0.01);
}
function lamellar(b: Bone, hue: number, y: number, d: number) {
  sweep(
    b,
    hue,
    [
      [0, y + 0.028, 0, d * 0.72],
      [0, y - 0.016, 0, d],
      [0, y - 0.068, 0, d * 1.09],
    ],
    9,
    0.68,
  );
  band(b, gold, y - 0.056, d * 1.115, 0.012);
  for (let i = -1; i <= 1; i++) {
    const x = i * d * 0.58,
      z = d * (i ? 0.87 : 1.06);
    cord(
      b,
      gold,
      0.005,
      [
        [x - 0.007, y - 0.021, z],
        [x, y - 0.042, z + 0.005],
        [x + 0.007, y - 0.021, z],
      ],
      0.7,
    );
  }
}
type Fighter = "ogre" | "imp" | "archer" | "knight";

function legs(r: Rig, cloth: number, kind: Fighter) {
  const heavy = kind === "knight" || kind === "ogre",
    bare = kind === "imp" || kind === "ogre";
  for (const { leg, shin, paw, s } of limbs(r)) {
    leg.position.z = s * (kind === "ogre" ? 0.109 : heavy ? 0.086 : 0.061);
    const d =
      kind === "ogre"
        ? 0.111
        : kind === "knight"
          ? 0.092
          : kind === "imp"
            ? 0.062
            : 0.06;
    sweep(
      leg,
      cloth,
      [
        [0, 0.042, 0, d * 0.67],
        [0, -0.038, 0, d],
        [0.015, -0.103, 0, d * 1.11, d * 0.98],
        [0.015, -0.164, 0, d * 0.93],
        [0, -0.209, 0, d * 0.67],
        [0, -0.241, 0, d * 0.54],
      ],
      8,
      0.15,
      true,
      { blend: { bone: shin, weights: [0, 0, 0, 0.02, 0.27, 0.62] } },
    );
    const skin = kind === "ogre" ? wine : kind === "imp" ? fur : ink;
    const calf = heavy ? 0.074 : kind === "imp" ? 0.049 : 0.042;
    sweep(
      shin,
      skin,
      [
        [0, 0.027, 0, calf * 0.75],
        [0.008, -0.009, 0, calf * 0.83],
        [-0.012, -0.055, 0, calf],
        [-0.015, -0.105, 0, calf * 0.69],
        [0, -0.166, 0, calf * 0.62],
        [0, -0.201, 0, calf * 0.58],
      ],
      8,
      0.18,
      true,
      { blend: { bone: paw, weights: [0, 0, 0, 0, 0.15, 0.63] } },
    );
    if (kind === "knight") {
      lamellar(leg, iron, -0.024, 0.113);
      lamellar(shin, iron, 0.026, 0.078);
      sweep(
        shin,
        iron,
        [
          [0.022, -0.026, 0, 0.052, 0.071],
          [0.018, -0.092, 0, 0.048, 0.06],
          [0.01, -0.157, 0, 0.039, 0.053],
        ],
        7,
        0.75,
        false,
      );
      band(shin, gold, -0.134, 0.055, 0.012);
    } else {
      const wrap = kind === "ogre" ? iron : bone;
      for (let j = 0; j < 3; j++) {
        const y = -0.06 - j * 0.033;
        sweep(
          shin,
          wrap,
          [
            [-0.013, y, 0, calf * (1.025 - 0.134 * j)],
            [-0.009, y - 0.027, 0, calf * (0.98 - 0.135 * j)],
          ],
          8,
          0.21,
          false,
        );
      }
      if (kind === "archer") {
        sweep(
          leg,
          0x695172,
          [
            [0, 0.001, 0.038, 0.016],
            [0.023, -0.078, 0.054, 0.023, 0.016],
            [0.014, -0.178, 0.048, 0],
          ],
          6,
          0.13,
          false,
        );
        band(shin, wine, 0.01, 0.047, 0.042);
      }
    }
    const width = kind === "ogre" ? 0.083 : heavy ? 0.063 : 0.04;
    if (kind === "ogre") {
      sweep(
        paw,
        wine,
        [
          [-0.066, -0.032, 0, 0.021, 0.054],
          [-0.024, -0.03, 0, 0.038, 0.075],
          [0.061, -0.041, 0, 0.027, 0.091],
          [0.119, -0.046, 0, 0.021, 0.079],
        ],
        8,
        0.2,
        false,
        { material: "skin" },
      );
      for (let i = -1; i <= 1; i++)
        sweep(
          paw,
          red,
          [
            [0.061, -0.033, 0.052 * i, 0.027],
            [0.107, -0.036, 0.055 * i, 0.031],
            [0.137 - 0.007 * Math.abs(i), -0.046, 0.055 * i, 0.019],
          ],
          6,
          0.18,
          false,
          { material: "skin" },
        );
    }
    sweep(
      paw,
      skin,
      [
        [0, 0.026, 0, width * 0.69],
        [-0.007, -0.016, 0, Math.min(0.049, width * 0.94), width * 0.94],
        [0.026, -0.036, 0, 0.031, width * 1.08],
        [0.081, -0.041, 0, 0.023, width * 1.16],
        [0.105, -0.037, 0, 0.014, width * 0.87],
      ],
      8,
      0.16,
    );
    if (bare) {
      for (const j of [-1, 0, 1]) {
        const z = j * width * 0.73;
        sweep(
          paw,
          bone,
          [
            [0.069, -0.032, z, 0.016],
            [0.108, -0.034, z * 1.08, 0.015],
            [
              (heavy ? 0.166 : 0.137) - 0.011 * Math.abs(j),
              -0.061,
              z * 1.16,
              0,
            ],
          ],
          5,
          0.31,
          false,
        );
      }
    } else {
      sweep(
        paw,
        heavy ? gold : 0xa96d42,
        [
          [-0.039, -0.057, 0, 0.008, width * 0.82],
          [0.06, -0.059, 0, 0.009, width * 1.17],
          [0.114, -0.043, 0, 0.008, width],
        ],
        6,
        0.59,
        false,
      );
      cord(paw, heavy ? iron : bone, 0.008, [
        [0.006, 0.009, width * 0.68],
        [0.024, -0.015, width],
        [0.072, -0.047, width * 1.16],
      ]);
    }
  }
}

function arms(r: Rig, skin: number, cuff: number, kind: Fighter) {
  const heavy = kind === "ogre" || kind === "knight",
    gaunt = kind === "imp";
  for (const { upper, lower, palm, s } of limbs(r)) {
    const d =
      kind === "ogre"
        ? 0.112
        : kind === "knight"
          ? 0.089
          : gaunt
            ? 0.054
            : 0.053;
    // Carry the cleaver on the far shoulder so the jaw stays in silhouette.
    upper.position.z = s * (kind === "ogre" ? -0.179 : heavy ? 0.163 : 0.103);
    if (gaunt) {
      upper.position.set(0.038, 0.159, s * 0.108);
      lower.position.y = s === 1 ? -0.191 : -0.17;
      palm.position.y = s === 1 ? -0.212 : -0.183;
    }
    const elbow = lower.position.y,
      wrist = palm.position.y;
    // Deltoid and triceps turn into a narrow flexor under the cuff.
    sweep(
      upper,
      skin,
      [
        [0, 0.057, 0, d * 0.41],
        [0, 0.009, 0, d, d * 0.95],
        [0.011, elbow * 0.33, 0, d * 0.98],
        [0.017, elbow * 0.61, 0, d * 0.85],
        [0, elbow * 0.93, 0, d * 0.64],
        [0, elbow - 0.024, 0, d * 0.55],
      ],
      8,
      0.18,
      true,
      { blend: { bone: lower, weights: [0, 0, 0, 0.02, 0.3, 0.64] } },
    );
    const fore = kind === "ogre" ? 0.101 : kind === "imp" ? 0.061 : d * 0.91;
    sweep(
      lower,
      skin,
      [
        [0, 0.033, 0, d * 0.5],
        [0, 0, 0, d * 0.7],
        [-0.007, wrist * 0.31, 0, fore],
        [0, wrist * 0.62, 0, fore * 0.85],
        [0, wrist, 0, fore * 0.57],
        [0, wrist - 0.015, 0, fore * 0.47],
      ],
      8,
      0.2,
      true,
      { blend: { bone: palm, weights: [0, 0, 0, 0, 0.28, 0.67] } },
    );
    for (let i = 0; i < 3; i++) {
      const y = wrist * (0.42 + i * 0.16);
      const w = fore * (1.025 - 0.102 * i);
      sweep(
        lower,
        i === 1 && gaunt ? wine : cuff,
        [
          [i === 1 ? 0.007 : -0.006, y, 0, w],
          [i === 1 ? -0.005 : 0.004, y + 0.15 * wrist, 0, w * 0.94],
        ],
        8,
        0.17,
        false,
        { material: "cloth" },
      );
    }
    if (gaunt) {
      sweep(
        upper,
        0x4a3956,
        [
          [0.002, 0.027, s * 0.029, 0.017],
          [-0.023, -0.045, s * 0.038, 0.026],
          [-0.016, -0.106, s * 0.028, 0.02],
          [0.004, elbow, s * 0.021, 0],
        ],
        6,
        0.14,
        false,
      );
      sweep(
        lower,
        0x5b3a55,
        [
          [0, 0.01, s * 0.025, 0.006],
          [-0.025, wrist * 0.26, s * 0.041, 0.016],
          [-0.015, wrist * 0.55, s * 0.036, 0.011],
          [0.008, wrist * 0.94, s * 0.03, 0],
        ],
        6,
        0.12,
        false,
      );
      sweep(
        lower,
        red,
        [
          [0.025, wrist * 0.54, 0.024, 0.009],
          [0.002, wrist * 0.63, 0.049, 0.018],
          [-0.069, wrist * 0.7, 0.061, 0.013],
          [-0.118, wrist * 0.66, 0.048, 0],
        ],
        5,
        0.16,
        false,
        { material: "cloth" },
      );
    }
    const w = heavy ? 0.065 : 0.043;
    sweep(
      palm,
      skin,
      [
        [0, w * 0.71, 0, w * 0.58],
        [0.005, w * 0.15, 0, w, w * 0.82],
        [0.008, -w * 0.47, 0, w * 0.89, w * 0.83],
        [0.004, -w * 0.77, 0, w * 0.66, w * 0.46],
      ],
      7,
      0.18,
    );
    for (let i = -1; i <= 1; i++) {
      const x = 0.006 + i * w * 0.53;
      cord(palm, skin, w * 0.29, [
        [x, w * 0.37, w * 0.61],
        [x, -w * 0.24, w * 0.88],
        [x, -w * 0.65, w * 0.39],
      ]);
    }
    sweep(
      palm,
      skin,
      [
        [w * 0.53, w * 0.45, -w * 0.12, w * 0.31],
        [w * 0.92, w * 0.22, w * 0.32, w * 0.29],
        [w * 0.74, -w * 0.06, w * 0.8, w * 0.27],
        [w * 0.32, -w * 0.21, w * 0.91, w * 0.23],
      ],
      6,
      0.18,
      false,
    );
    if (kind === "ogre") {
      lamellar(upper, iron, 0.047, 0.125);
      if (s < 0) {
        lamellar(upper, 0x565474, 0.103, 0.109);
        for (const x of [-0.072, 0, 0.072])
          sweep(
            upper,
            silver,
            [
              [x, 0.063, 0.065, 0.028],
              [x - 0.027, 0.138, 0.109, 0],
            ],
            5,
            0.75,
            false,
          );
      }
    }
  }
}
function wrappedGrip(b: Bone, end: number) {
  sweep(
    b,
    0x6d3625,
    [
      [-0.104, 0, 0, 0.021],
      [end, 0, 0, 0.022],
    ],
    7,
    0.14,
  );
  for (let i = 0; i < 6; i++) {
    const x = i * 0.044 - 0.104;
    sweep(
      b,
      i % 5 === 0 ? gold : wine,
      [
        [x, 0, 0, 0.024],
        [x + 0.021, 0, 0, 0.024],
      ],
      7,
      0.46,
      false,
    );
  }
}
function waistWrap(hips: Bone, span: number, color: number) {
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const a = 0.39 + i * 0.91,
        x = span * cos(a),
        z = span * sin(a) * s;
      const hem = -0.11 - 0.075 * sin(a * 3 + s * 0.45);
      sweep(
        hips,
        i === 1 ? color : wine,
        [
          [x * 0.71, 0.057, z * 0.77, 0.045],
          [x, 0.006, z, 0.055, 0.033],
          [x * 1.12, -0.051, z * 1.17, 0.042, 0.031],
          [x * 1.21 - 0.035, hem, z * 1.28, 0.02, 0.021],
          [x * 1.31 - 0.078, hem - 0.055, z * 1.41, 0],
        ],
        6,
        0.11,
        false,
      );
    }
  }
  band(hips, color, 0.073, span * 1.09, 0.052, 0.17);
  band(hips, 0xe5994b, 0.047, span * 1.105, 0.011);
}
function imp(r: Rig) {
  const b = r.torso;
  sweep(
    b,
    fur,
    [
      [-0.01, -0.092, 0, 0.082, 0.094],
      [-0.04, 0.008, 0, 0.049, 0.062],
      [-0.056, 0.101, 0, 0.096, 0.114],
      [-0.014, 0.189, 0, 0.119, 0.132],
      [0.054, 0.223, 0, 0.091, 0.103],
      [0.144, 0.158, 0, 0.067, 0.079],
    ],
    9,
    0.13,
  );
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const y = 0.151 - 0.037 * i;
      sweep(
        b,
        0x51415c,
        [
          [0.066 - i * 0.017, y, 0, 0.018],
          [-0.015, y - 0.02, s * (0.11 - 0.012 * i), 0.014],
          [-0.101, y + 0.016, s * 0.056, 0],
        ],
        6,
        0.11,
        false,
      );
    }
  }
  waistWrap(r.hips, 0.096, red);
  sash(r.tail, red, 0.302);
  for (const s of sides) {
    sweep(
      r.hips,
      wine,
      flow([
        [0.043, 0.03, 0.083 * s, 0.019],
        [-0.033, -0.046, 0.118 * s, 0.035, 0.014],
        [-0.083, -0.071, 0.132 * s, 0.019, 0.009],
        [-0.152, -0.145, 0.129 * s, 0],
      ]),
      6,
      0.12,
      false,
      { material: "cloth" },
    );
    sweep(
      r.head,
      fur,
      [
        [0.016, 0.053, s * 0.084, 0.032],
        [-0.051, 0.079, s * 0.134, 0.042, 0.017],
        [-0.138, 0.118, s * 0.176, 0.02, 0.012],
        [-0.189, 0.153, s * 0.183, 0],
      ],
      6,
      0.16,
      false,
    );
  }
  r.head.position.set(0.151, 0.126, 0);
  crest(r.hair, ink, iron, 0.222);
  r.head.scale.setScalar(0.893);
  snarlingHead(r.head, bone, red);
  arms(r, ink, bone, "imp");
  legs(r, fur, "imp");
  talons(r.offHand, bone, true);
  const k = r.weapon;
  wrappedGrip(k, 0.31);
  gem(k, gold, [0.31, 0, 0], 0.036);
  sweep(
    k,
    silver,
    [
      [0.264, 0.089, 0, 0.002, 0.005],
      [0.329, 0.011, 0, 0.052, 0.015],
      [0.354, -0.094, 0, 0.038, 0.013],
      [0.325, -0.175, 0, 0.024, 0.009],
      [0.239, -0.248, 0, 0],
    ],
    8,
    0.82,
  );
  cord(
    k,
    bone,
    0.007,
    [
      [0.267, 0.09, 0],
      [0.375, 0.018, 0],
      [0.395, -0.093, 0],
      [0.35, -0.176, 0],
      [0.242, -0.246, 0],
    ],
    2,
  );
  sweep(
    k,
    ink,
    [
      [0.296, 0.044, 0.011, 0.013, 0.005],
      [0.316, -0.02, 0.012, 0.013, 0.006],
      [0.335, -0.093, 0.012, 0.012, 0.005],
      [0.308, -0.17, 0.009, 0.008, 0.005],
      [0.239, -0.248, 0, 0],
    ],
    5,
    0.63,
    false,
  );
  r.tip.position.set(0.239, -0.248, 0);
}
function ogre(r: Rig, silk: Drapery) {
  const b = r.torso;
  sweep(
    b,
    wine,
    [
      [0, -0.122, 0, 0.126, 0.159],
      [0.015, -0.036, 0, 0.141, 0.152],
      [0.013, 0.055, 0, 0.146, 0.164],
      [0, 0.144, 0, 0.172, 0.208],
      [-0.035, 0.217, 0, 0.162, 0.213],
      [-0.037, 0.282, 0, 0.128, 0.158],
      [0.007, 0.326, 0, 0.091, 0.095],
    ],
    11,
    0.19,
  );
  for (const s of sides) {
    sweep(
      b,
      red,
      [
        [0.102, 0.102, s * 0.048, 0.049, 0.059],
        [0.114, 0.137, s * 0.076, 0.068, 0.104],
        [0.09, 0.196, s * 0.101, 0.072, 0.096],
        [0.021, 0.237, s * 0.15, 0.046, 0.074],
      ],
      8,
      0.18,
      false,
    );
    sweep(
      b,
      red,
      [
        [0.067, 0.267, 0, 0.044],
        [0.014, 0.232, s * 0.141, 0.073],
        [-0.049, 0.184, s * 0.195, 0.042],
      ],
      7,
      0.16,
      false,
    );
    cord(b, ink, 0.019, [
      [0.148, 0.053, s * 0.061],
      [0.187, 0.129, s * 0.043],
      [0.111, 0.211, s * 0.131],
      [0.047, 0.249, s * 0.154],
    ]);
    for (let i = 0; i < 3; i++)
      gem(
        b,
        iron,
        [0.183 - 0.024 * i, 0.13 + i * 0.036, s * (0.045 + i * 0.045)],
        0.032,
      );
  }
  // A ragged ochre kilt. The panels follow the outside of each thigh
  // while the front and back seams stay together at the belt.
  band(r.hips, ink, 0.064, 0.176, 0.06, 0.19);
  band(r.hips, 0xbd703c, 0.052, 0.18, 0.015);
  for (const s of sides) {
    const hem = [
      0.19, 0.24, 0.16, 0.17, 0.06, 0.2, 0.175, 0.27, 0.15, 0.083, 0.21, 0.18,
      0.254, 0.11, 0.16,
    ];
    silk.grid(
      r.hips,
      "cloth",
      4,
      hem.length - 1,
      (u, v) => {
        const a = v * PI;
        const rip = hem[Math.round(v * (hem.length - 1))];
        const fold = 0.016 * sin(11 * a + 2 * u + s) * u;
        const flare = 1 - (1 - u) ** 4;
        return {
          at: [
            (0.167 + 0.051 * flare + fold) * cos(a) - 0.083 * u * u * v,
            0.042 - 0.144 * u - (rip - 0.118) * u ** 3,
            s * (0.17 + 0.078 * flare + fold) * sin(a) ** 0.77,
          ],
          color: u === 0.75 ? 0x672638 : fold < 0 ? 0x903828 : 0xc56d2c,
          weight: 0.88 * u * sin(a),
        };
      },
      s > 0 ? r.thigh : r.offThigh,
    );
  }
  legs(r, fur, "ogre");
  arms(r, red, bone, "ogre");
  r.head.position.set(0.117, 0.224, 0);
  snarlingHead(r.head, red, bone);
  r.hair.position.y = 0.156;
  sweep(
    r.hair,
    0x352337,
    [
      [0.042, 0, 0, 0.069, 0.104],
      [-0.056, 0.022, 0, 0.1, 0.125],
      [-0.15, -0.018, 0, 0.084, 0.11],
      [-0.246, -0.078, 0, 0.034, 0.071],
    ],
    8,
    0.12,
    false,
  );
  for (const s of sides) {
    sweep(
      r.head,
      0x3b1b2e,
      [
        [-0.031, 0.189, s * 0.103, 0],
        [0.043, 0.172, s * 0.115, 0.021],
        [0.092, 0.148, s * 0.123, 0.024, 0.018],
        [0.143, 0.115, s * 0.08, 0.012],
        [0.158, 0.101, s * 0.042, 0],
      ],
      6,
      0.12,
      false,
      { material: "hair" },
    );
    for (const [i, [y, d, len, curl, w]] of [
      [0.068, 0.026, 0.148, 0.116, 0.046],
      [0.049, 0.069, 0.225, 0.067, 0.049],
      [0.018, 0.101, 0.246, 0.016, 0.042],
      [-0.026, 0.105, 0.301, -0.062, 0.043],
      [-0.065, 0.087, 0.194, -0.122, 0.036],
    ].entries()) {
      sweep(
        r.hair,
        [0xaa4730, 0x743034, 0x56243a, 0x462033, 0x2b1c2e][i],
        flow([
          [0.052, y - 0.027, s * d * 0.7, 0.022],
          [-0.021, y + 0.022, s * d, w, 0.038],
          [-len * 0.43, y + 0.033, s * (d + 0.018), w * 0.91, 0.031],
          [-len * 0.71, y + curl * 0.54, s * (d + 0.012), w * 0.77, 0.023],
          [-len, y + curl, s * (d - 0.018), 0],
        ]),
        6,
        0.13,
        false,
        { material: "hair" },
      );
    }
  }
  const k = r.weapon;
  wrappedGrip(k, 0.244);
  // A forward-heavy iron cleaver with a dropped heel and chipped bevel.
  plate(
    k,
    0x343246,
    [
      [0.171, 0.036, 0.04],
      [0.336, 0.073, 0.04],
      [0.502, 0.091, 0.04],
      [0.58, 0, 0.04],
      [0.564, -0.108, 0.04],
      [0.47, -0.133, 0.04],
      [0.312, -0.111, 0.04],
      [0.234, -0.058, 0.04],
      [0.171, -0.033, 0.04],
    ],
    0.08,
    0.89,
    true,
    0.013,
    "steel",
  );
  const edge = [
    [0.238, -0.048, -0.088],
    [0.311, -0.086, -0.134],
    [0.367, -0.096, -0.146],
    [0.385, -0.098, -0.119],
    [0.411, -0.101, -0.153],
    [0.477, -0.103, -0.156],
    [0.564, -0.076, -0.132],
  ];
  for (let i = 1; i < edge.length; i++) {
    const [x, y, cut] = edge[i - 1],
      [a, b, nick] = edge[i];
    plate(
      k,
      i === 3 ? iron : 0xb6a9a1,
      [
        [x, y, 0.044],
        [a, b, 0.044],
        [a, nick, 0.017],
        [x, cut, 0.017],
      ],
      0.055,
      0.93,
      false,
      0,
      "steel",
    );
  }
  for (const x of [0.168, 0.217])
    sweep(
      k,
      0xad6639,
      [
        [x, 0, 0, 0.054],
        [x + 0.021, 0, 0, 0.055],
      ],
      8,
      0.79,
      false,
      { creaseCaps: true },
    );
  for (const x of [0.29, 0.463, 0.517])
    gem(k, 0xa89378, [x, 0.017, 0.04], 0.022);
  r.tip.position.set(0.58, 0, 0);
}

function wolf(r: Rig, silk: Drapery) {
  const b = r.torso;
  b.position.y = 0;
  sweep(
    b,
    fur,
    [
      [-0.41, 0.039, 0, 0.052],
      [-0.308, 0.071, 0, 0.138, 0.14],
      [-0.205, 0.102, 0, 0.108, 0.104],
      [-0.118, 0.118, 0, 0.076, 0.08],
      [0.049, 0.075, 0, 0.14, 0.128],
      [0.188, 0.046, 0, 0.201, 0.162],
      [0.291, 0.079, 0, 0.22, 0.167],
      [0.419, 0.109, 0, 0.156, 0.14],
      [0.507, 0.083, 0, 0.078, 0.11],
    ],
    11,
    0.16,
  );
  for (const s of sides) {
    sweep(
      b,
      0x423349,
      [
        [0.419, 0.121, s * 0.086, 0.066, 0.048],
        [0.31, 0.182, s * 0.119, 0.089, 0.065],
        [0.191, 0.166, s * 0.146, 0.069, 0.051],
        [0.071, 0.087, s * 0.14, 0.042, 0.023],
        [-0.075, 0.078, s * 0.091, 0],
      ],
      8,
      0.15,
      false,
    );
    sweep(
      b,
      fur,
      [
        [0.428, 0.009, s * 0.06, 0.057],
        [0.346, -0.077, s * 0.091, 0.075],
        [0.266, -0.163, s * 0.097, 0.038],
        [0.171, -0.181, s * 0.098, 0],
      ],
      7,
      0.15,
      false,
    );
  }
  for (const { upper, lower, palm, leg, shin, paw, s } of limbs(r)) {
    upper.position.set(0.25, 0, s * 0.112);
    // The scapular ridge slides over the ribs with the upper foreleg.
    sweep(
      upper,
      0x44314b,
      flow([
        [-0.116, 0.174, s * 0.035, 0.025],
        [-0.055, 0.121, s * 0.063, 0.058, 0.031],
        [0.012, 0.062, s * 0.084, 0.068, 0.036],
        [0.038, -0.025, s * 0.087, 0.042, 0.026],
        [0.006, -0.112, s * 0.055, 0],
      ]),
      7,
      0.12,
      false,
      {
        material: "fur",
        blend: {
          bone: b,
          weights: [0.88, 0.8, 0.6, 0.37, 0.16, 0.07, 0, 0, 0],
        },
      },
    );
    sweep(
      leg,
      0x443248,
      flow([
        [-0.079, 0.111, s * 0.044, 0.026],
        [-0.06, 0.063, s * 0.073, 0.06, 0.034],
        [0.01, 0.001, s * 0.09, 0.057, 0.031],
        [0.058, -0.079, s * 0.063, 0.04, 0.02],
        [0.034, -0.156, s * 0.046, 0],
      ]),
      7,
      0.12,
      false,
      { material: "fur" },
    );
    lower.position.y = -0.22;
    palm.position.y = -0.18;
    leg.position.set(-0.27, 0, s * 0.095);
    for (const [top, mid, toe] of [
      [leg, shin, paw],
      [upper, lower, palm],
    ]) {
      const hind = top === leg;
      sweep(
        top,
        fur,
        [
          [hind ? -0.043 : -0.083, 0.142, 0, 0.049],
          [hind ? -0.023 : -0.037, 0.074, 0, hind ? 0.118 : 0.114, 0.083],
          [0, 0.008, 0, hind ? 0.143 : 0.121, 0.106],
          [hind ? 0.038 : -0.011, -0.091, 0, hind ? 0.098 : 0.081, 0.074],
          [0.002, -0.178, 0, 0.056, 0.05],
          [0, -0.226, 0, 0.046],
          [0, -0.247, 0, 0.034],
        ],
        8,
        0.17,
        true,
        { blend: { bone: mid, weights: [0, 0, 0, 0, 0.09, 0.49, 0.83] } },
      );
      sweep(
        top,
        0xe7c9b6,
        flow([
          [0.053, 0.067, s * 0.111, 0],
          [0.012, 0.045, s * 0.123, 0.015, 0.007],
          [-0.012, 0.009, s * 0.13, 0.015, 0.007],
          [0.003, -0.017, s * 0.12, 0.011, 0.005],
          [0.034, -0.021, s * 0.109, 0],
        ]),
        5,
        0.14,
        false,
        { material: "fur" },
      );
      sweep(
        mid,
        ink,
        [
          [0, 0.024, 0, 0.04],
          [-0.005, -0.012, 0, 0.052],
          [hind ? -0.047 : 0.004, -0.069, 0, 0.045],
          [hind ? -0.07 : 0.008, -0.098, 0, hind ? 0.039 : 0.034],
          [hind ? -0.016 : 0.005, -0.146, 0, 0.028],
          [0, -0.186, 0, 0.039],
          [0.006, -0.209, 0, 0.036],
        ],
        8,
        0.14,
        true,
        { blend: { bone: toe, weights: [0, 0, 0, 0, 0.03, 0.42, 0.74] } },
      );
      if (hind)
        sweep(
          mid,
          fur,
          [
            [-0.022, -0.035, 0, 0.029],
            [-0.058, -0.077, 0, 0.037],
            [-0.096, -0.108, 0, 0.015],
          ],
          6,
          0.14,
          false,
        );
      sweep(
        toe,
        fur,
        [
          [-0.02, 0.025, 0, 0.036],
          [0.002, -0.014, 0, 0.051, 0.053],
          [0.052, -0.031, 0, 0.036, 0.072],
          [0.079, -0.036, 0, 0.026, 0.069],
        ],
        8,
        0.11,
        true,
        { material: "fur" },
      );
      for (let i = -1; i <= 1; i++) {
        const x = i ? 0.105 : 0.123,
          d = i * 0.044;
        sweep(
          toe,
          0x4e394d,
          [
            [0.03, -0.023, d * 0.81, 0.022],
            [x - 0.035, -0.027, d, 0.034, 0.025],
            [x - 0.009, -0.038, d, 0.027, 0.024],
            [x, -0.046, d, 0.016],
          ],
          7,
          0.13,
          false,
          { material: "fur" },
        );
        sweep(
          toe,
          bone,
          [
            [x - 0.009, -0.036, d, 0.013],
            [x + 0.016, -0.04, d, 0.011],
            [x + 0.034, -0.061, d * 1.12, 0],
          ],
          5,
          0.32,
          false,
          { material: "bone" },
        );
      }
    }
  }
  r.head.position.set(0.425, 0.068, 0);
  const h = r.head;
  sweep(
    h,
    fur,
    [
      [-0.079, 0.076, 0, 0.071, 0.082],
      [0.004, 0.064, 0, 0.124, 0.134],
      [0.079, 0.051, 0, 0.121, 0.143],
      [0.138, 0.03, 0, 0.078, 0.105],
      [0.204, 0.017, 0, 0.042, 0.074],
    ],
    10,
    0.15,
  );
  // Upper snout, black palate and lower mandible leave open air between the fangs.
  sweep(
    h,
    bone,
    [
      [0.088, 0.029, 0, 0.069, 0.091],
      [0.153, 0.032, 0, 0.062, 0.087],
      [0.236, 0.014, 0, 0.037, 0.068],
      [0.301, 0.029, 0, 0.016, 0.043],
    ],
    8,
    0.14,
  );
  sweep(
    h,
    ink,
    [
      [0.259, 0.029, 0, 0.022, 0.054],
      [0.291, 0.043, 0, 0.026, 0.043],
      [0.317, 0.032, 0, 0.009, 0.034],
    ],
    7,
    0.24,
  );
  sweep(
    h,
    ink,
    [
      [0.07, 0.012, 0, 0.078, 0.106],
      [0.141, -0.047, 0, 0.068, 0.087],
      [0.2, -0.11, 0, 0.026, 0.054],
    ],
    8,
    0.13,
  );
  sweep(
    h,
    bone,
    [
      [0.09, -0.053, 0, 0.031, 0.067],
      [0.136, -0.108, 0, 0.018, 0.056],
      [0.217, -0.158, 0, 0.02, 0.051],
      [0.235, -0.133, 0, 0.008],
    ],
    6,
    0.11,
  );
  sweep(
    h,
    red,
    [
      [0.123, -0.046, 0, 0.022, 0.078],
      [0.157, -0.081, 0, 0.02, 0.063],
      [0.214, -0.116, 0, 0.008, 0.043],
    ],
    6,
    0.13,
    false,
  );
  for (const s of sides) {
    sweep(
      h,
      fur,
      [
        [-0.044, 0.084, s * 0.074, 0.066],
        [0.012, 0.157, s * 0.113, 0.064, 0.041],
        [0.029, 0.293, s * 0.16, 0],
      ],
      7,
    );
    plate(
      h,
      bone,
      [
        [0.027, 0.265, s * 0.156],
        [0.048, 0.139, s * 0.143],
        [-0.012, 0.158, s * 0.161],
      ],
      0.009,
      0.12,
    );
    sweep(
      h,
      ink,
      [
        [0.024, 0.146, s * 0.102, 0.012],
        [0.102, 0.085, s * 0.126, 0.044, 0.015],
        [0.194, 0.063, s * 0.069, 0.018],
      ],
      7,
      0.12,
      false,
    );
    sweep(
      h,
      0xff4422,
      [
        [0.052, 0.117, s * 0.124, 0.003],
        [0.113, 0.084, s * 0.142, 0.021, 0.011],
        [0.171, 0.064, s * 0.089, 0],
      ],
      6,
      2,
      false,
    );
    gem(h, spark, [0.119, 0.086, 0.151 * s], 0.013, 2);
    sweep(
      h,
      bone,
      [
        [0.003, 0.044, s * 0.143, 0],
        [0.058, 0.031, s * 0.144, 0.018],
        [0.101, 0.041, s * 0.13, 0.012],
        [0.173, 0.025, s * 0.09, 0.018],
      ],
      6,
      0.1,
      false,
    );
    for (let i = 0; i < 5; i++) {
      const x = 0.143 + i * 0.027,
        d = 0.081 - i * 0.007;
      sweep(
        h,
        bone,
        [
          [x, -0.009, s * d, 0.013],
          [x + 0.008, -0.047 - (i === 4 ? 0.038 : 0), s * d, 0],
        ],
        5,
        0.17,
        false,
      );
      sweep(
        h,
        bone,
        [
          [0.122 + 0.021 * i, -0.069 - 0.017 * i, s * d, 0.011],
          [
            0.141 + 0.021 * i,
            -0.045 - 0.016 * i - (i === 4 ? -0.025 : 0),
            s * d,
            0,
          ],
        ],
        5,
        0.11,
        false,
      );
    }
    for (let j = 0; j < 3; j++)
      sweep(
        h,
        fur,
        [
          [-0.011, 0.069 - j * 0.046, s * 0.105, 0.053],
          [-0.123, 0.062 - j * 0.059, s * 0.128, 0.044],
          [-0.244, 0.11 - j * 0.074, s * 0.166, 0],
        ],
        6,
        0.12,
      );
  }
  r.tail.position.set(-0.342, 0.074, 0);
  const brush = secondaryJoint(r.tail, "brush", [0, 0, 0]);
  sweep(
    brush,
    fur,
    flow([
      [0.017, 0, 0, 0.054],
      [-0.089, 0.042, 0, 0.066],
      [-0.201, 0.083, 0.014, 0.096, 0.076],
      [-0.309, 0.065, 0.026, 0.089, 0.078],
      [-0.433, 0.099, 0.04, 0.052],
      [-0.578, 0.211, 0.055, 0],
    ]),
    8,
    0.12,
  );
  // Offset the hot core toward one edge and notch the other. Each
  // flame has its own flicker rate, anchored below the first bend.
  let flame = 0;
  function wisp(bone: Bone, path: Section[], side: number) {
    const rings = flow(flow(path));
    const end = rings.length - 1;
    const [x, y, z] = rings[Math.round(end * 0.26)];
    const phase = ++flame * 2.4;
    const tip = secondaryJoint(bone, "ember" + flame, [x, y, z]);
    tip.userData.ember = flame;
    silk.grid(
      bone,
      "emissive",
      bone === brush || path[1][3] > 0.05 ? end : end / 2,
      4,
      (u, v) => {
        const i = Math.round(u * end);
        const [x, y, z, w] = rings[i];
        const a = rings[Math.max(0, i - 1)],
          b = rings[Math.min(end, i + 1)];
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          k = 2 * v - 1;
        const ripple = sin(u * 15 + phase);
        const notch = Math.max(0, k * side * sin(24 * u - phase)) ** 3;
        const width = w * (0.8 + 0.16 * ripple - 0.53 * notch);
        const offset = (width * k + 0.19 * w * ripple) / Math.hypot(dx, dy);
        const heat = sin(u * PI) ** 0.8 * (1 - k * k) * (0.89 + 0.11 * ripple);
        const color =
          (Math.round(139 + 116 * Math.min(1, heat * 2.8 + u)) << 16) |
          (Math.round(15 + 209 * heat ** 1.42 + 32 * u) << 8) |
          Math.round(30 - 14 * heat);
        return {
          at: [
            x + dy * offset,
            y - dx * offset,
            z + side * w * (0.29 - 0.44 * k * k),
          ],
          color,
          gloss: 2,
          weight: u * (2 - u),
        };
      },
      tip,
    );
  }
  for (const s of sides) {
    wisp(
      brush,
      [
        [-0.022, 0.055, s * 0.018, 0.002],
        [-0.167, 0.093, s * 0.102, 0.043],
        [-0.33, 0.112 + s * 0.019, s * 0.128, 0.026],
        [-0.457, 0.183 - s * 0.018, s * 0.107, 0.032],
        [-0.56, 0.224 + s * 0.024, s * 0.043, 0.013],
        [-0.693 + s * 0.04, 0.246 + s * 0.013, s * 0.05, 0.001],
      ],
      s,
    );
    wisp(
      brush,
      [
        [-0.192, 0.067, s * 0.091, 0.012],
        [-0.325, 0.026, s * 0.125, 0.019],
        [-0.441, 0.039, s * 0.12, 0.016],
        [-0.539, 0.112 + 0.018 * s, s * 0.066, 0.013],
        [-0.615, 0.106 - s * 0.029, s * 0.078, 0.001],
      ],
      s,
    );
    wisp(
      brush,
      [
        [-0.31, 0.115, s * 0.106, 0.009],
        [-0.38, 0.179, s * 0.111, 0.017],
        [-0.413, 0.232 - 0.021 * s, s * 0.095, 0.008],
        [-0.492, 0.259 - 0.038 * s, s * 0.082, 0.001],
      ],
      s,
    );
  }
  r.scarf.position.set(0.314, 0.189, 0);
  for (const [x, h, d, span, w] of [
    [0.097, 0.21, -0.064, 0.314, 0.045],
    [0.047, 0.342, 0.019, 0.486, 0.058],
    [0.026, 0.189, 0.159, 0.332, 0.034],
    [-0.06, 0.228, 0.082, 0.449, 0.051],
    [-0.13, 0.138, -0.103, 0.385, 0.043],
    [-0.193, 0.122, 0.08, 0.394, 0.045],
    [-0.325, 0.104, 0.002, 0.339, 0.034],
  ]) {
    const bend = 0.14 * sin(x * 39);
    wisp(
      r.scarf,
      [
        [x, -0.052, d * 0.58, 0.035],
        [x - span * 0.14, h * 0.3, d, w],
        [x - span * 0.37, h * (0.55 + bend), d * 1.14, w * 0.64],
        [x - span * 0.6, h * (0.68 + bend), d * 0.97, w * 0.53],
        [x - span * 0.81, h * (0.91 - bend * 0.23), d * 0.85, w * 0.22],
        [x - span, h * (1.02 + bend * 0.31), d, 0.001],
      ],
      Math.sign(d),
    );
  }
  for (const [x, y, z] of [
    [-0.441, 0.303, 0.07],
    [-0.276, 0.203, 0.127],
    [-0.575, 0.187, -0.04],
  ]) {
    const spark = secondaryJoint(r.scarf, "spark" + flame, [
      x + 0.19,
      y - 0.08,
      z,
    ]);
    spark.userData.ember = ++flame;
    sweep(
      spark,
      0xff9831,
      [
        [-0.19, 0.08, 0, 0.002],
        [-0.204, 0.095, 0, 0.009],
        [-0.234, 0.099, 0, 0],
      ],
      5,
      2,
      false,
    );
  }
  r.tip.position.set(0.09, -0.035, 0);
}

function bat(r: Rig, web: Drapery) {
  const velvet = 0x39264e,
    mauve = 0x735082;
  const b = r.torso,
    h = r.head;
  sweep(
    b,
    velvet,
    flow([
      [-0.123, -0.161, 0, 0.028],
      [-0.083, -0.101, 0, 0.067, 0.085],
      [-0.024, -0.023, 0, 0.092, 0.114],
      [0.026, 0.076, 0, 0.125, 0.146],
      [0.065, 0.132, 0, 0.074],
    ]),
    9,
    0.13,
    true,
    { material: "fur" },
  );
  r.head.position.set(0.14, 0.095, 0);
  sweep(
    h,
    velvet,
    [
      [0.022, -0.065, 0, 0.063, 0.075],
      [0, 0.01, 0, 0.114, 0.133],
      [-0.013, 0.109, 0, 0.13, 0.146],
      [-0.025, 0.171, 0, 0.092, 0.12],
      [-0.044, 0.198, 0, 0.038, 0.065],
    ],
    10,
    0.12,
    true,
    { material: "fur" },
  );
  // Open jaw, leaf nose and a pair of hooked front canines.
  sweep(
    h,
    ink,
    [
      [0.057, 0.022, 0, 0.056, 0.119],
      [0.117, -0.01, 0, 0.065, 0.09],
      [0.145, -0.035, 0, 0.031, 0.057],
    ],
    9,
    0.07,
    false,
  );
  sweep(
    h,
    mauve,
    [
      [0.022, -0.009, 0, 0.052, 0.097],
      [0.065, -0.059, 0, 0.026, 0.09],
      [0.113, -0.088, 0, 0.021, 0.062],
      [0.145, -0.077, 0, 0.011, 0.042],
    ],
    8,
    0.12,
    false,
  );
  sweep(
    h,
    0x9f4466,
    [
      [0.116, 0.059, 0, 0.025, 0.023],
      [0.177, 0.014, 0, 0.024, 0.048],
      [0.189, 0.056, 0, 0.017, 0.03],
      [0.173, 0.097, 0, 0],
    ],
    7,
    0.22,
    false,
  );
  for (const { upper, lower, s } of limbs(r)) {
    const z = (d: number) => s * d;
    sweep(
      b,
      mauve,
      [
        [0.117, 0.088, z(0.062), 0.036],
        [0.08, 0.02, z(0.073), 0.06, 0.044],
        [0.028, -0.058, z(0.055), 0.035, 0.031],
        [-0.034, -0.13, z(0.044), 0],
      ],
      7,
      0.11,
      false,
      { material: "fur" },
    );
    sweep(
      h,
      plum,
      flow([
        [-0.023, 0.089, z(0.082), 0.062],
        [-0.08, 0.169, z(0.164), 0.09, 0.046],
        [-0.155, 0.264, z(0.201), 0.064, 0.029],
        [-0.192, 0.349, z(0.185), 0.028, 0.016],
        [-0.176, 0.413, z(0.151), 0],
      ]),
      8,
      0.19,
    );
    sweep(
      h,
      0xbb3759,
      flow([
        [-0.047, 0.139, z(0.172), 0.019],
        [-0.087, 0.195, z(0.211), 0.055, 0.013],
        [-0.155, 0.275, z(0.231), 0.038, 0.011],
        [-0.193, 0.348, z(0.207), 0],
      ]),
      7,
      0.17,
      false,
      { material: "membrane" },
    );
    sweep(
      h,
      mauve,
      flow([
        [0.004, 0.114, z(0.119), 0.021],
        [-0.029, 0.209, z(0.193), 0.025],
        [-0.122, 0.292, z(0.22), 0.016],
        [-0.178, 0.378, z(0.187), 0],
      ]),
      6,
      0.15,
      false,
    );
    sweep(
      h,
      velvet,
      [
        [0.003, 0.105, z(0.121), 0.032],
        [-0.044, 0.173, z(0.189), 0.026],
        [-0.048, 0.223, z(0.224), 0],
      ],
      6,
      0.16,
      false,
    );
    sweep(
      h,
      bone,
      [
        [0.012, 0.149, z(0.082), 0.035],
        [0.031, 0.217, z(0.099), 0.024],
        [0.025, 0.264, z(0.103), 0.014],
        [0.002, 0.31, z(0.097), 0],
      ],
      7,
      0.31,
      false,
      { material: "horn" },
    );
    sweep(
      h,
      ink,
      [
        [0.002, 0.132, z(0.139), 0],
        [0.073, 0.087, z(0.132), 0.047, 0.018],
        [0.139, 0.048, z(0.067), 0.026],
        [0.16, 0.042, z(0.039), 0],
      ],
      8,
      0.1,
      false,
    );
    sweep(
      h,
      0xff2131,
      [
        [0.015, 0.123, z(0.149), 0],
        [0.074, 0.086, z(0.149), 0.023, 0.012],
        [0.122, 0.061, z(0.108), 0.016, 0.008],
        [0.148, 0.048, z(0.071), 0],
      ],
      7,
      2,
      false,
    );
    gem(h, 0xffdb68, [0.085, 0.084, z(0.16)], 0.013, 2);
    sweep(
      h,
      mauve,
      [
        [0.002, 0.15, z(0.117), 0.014],
        [0.082, 0.126, z(0.119), 0.023],
        [0.145, 0.077, z(0.06), 0.019],
        [0.154, 0.059, z(0.025), 0.012],
      ],
      7,
      0.14,
      false,
    );
    sweep(
      h,
      mauve,
      [
        [0.065, 0.033, z(0.099), 0.024],
        [0.125, 0.02, z(0.063), 0.035, 0.043],
        [0.177, 0.012, z(0.029), 0.017],
      ],
      7,
      0.14,
      false,
    );
    gem(h, ink, [0.194, 0.023, z(0.029)], 0.011, 0.14);
    for (let j = 0; j < 3; j++) {
      const x = 0.157 - 0.032 * j,
        d = 0.071 + 0.015 * j;
      sweep(
        h,
        bone,
        [
          [x, 0.009, z(d), j ? 0.011 : 0.019],
          [x + 0.005, -0.023, z(d), j ? 0.007 : 0.015],
          [x - 0.017, j ? -0.039 : -0.092, z(d * 0.93), 0],
        ],
        6,
        0.24,
        false,
        { material: "bone" },
      );
    }
    // Keep the folded haunches in the flight frame, clear of walking IK.
    const leg = secondaryJoint(b, "haunch" + s, [-0.073, -0.096, z(0.048)]);
    const shin = secondaryJoint(leg, "tarsus" + s, [-0.088, -0.083, z(0.047)]);
    shin.userData.flex = [1, 0.57, s];
    sweep(
      leg,
      velvet,
      [
        [0, 0.053, 0, 0.044],
        [-0.042, -0.017, z(0.025), 0.041],
        [-0.088, -0.083, z(0.047), 0.026],
      ],
      7,
      0.14,
    );
    sweep(
      shin,
      fur,
      [
        [0, 0.013, 0, 0.026],
        [0.021, -0.039, 0, 0.017],
        [0.087, -0.069, z(0.015), 0.023],
      ],
      7,
      0.16,
      false,
    );
    for (let j = -1; j <= 1; j++)
      sweep(
        shin,
        bone,
        [
          [0.074, -0.062, z(0.013 + j * 0.013), 0.01],
          [0.114, -0.081, z(0.019 + j * 0.023), 0.01],
          [0.111, -0.114, z(0.02 + j * 0.028), 0.006],
          [0.092, -0.13, z(0.022 + j * 0.029), 0],
        ],
        5,
        0.21,
        false,
        { material: "bone" },
      );

    upper.position.set(-0.035, 0.068, z(0.081));
    const elbow: Point = [-0.143, 0.117, z(0.238)],
      wrist: Point = [0.061, 0.343, z(0.474)];
    lower.position.set(...elbow);
    lower.userData.flex = [1, 0.15, s];
    lower.userData.wing = 0.32 * s;
    const fan = secondaryJoint(lower, "wing" + s, [
      wrist[0] - elbow[0],
      wrist[1] - elbow[1],
      wrist[2] - elbow[2],
    ]);
    fan.userData.flex = [2, 0.24, s];
    fan.userData.wing = 0.78 * s;
    sweep(
      upper,
      velvet,
      [
        [0.026, -0.011, 0, 0.053],
        [-0.038, 0.003, z(0.094), 0.058],
        [-0.13, 0.065, z(0.198), 0.038],
        [...elbow, 0.033],
      ],
      8,
      0.14,
      true,
    );
    // From here on, measure all wing stations in the elbow frame.
    const local = (p: Point): Point => [
      p[0] - elbow[0],
      p[1] - elbow[1],
      p[2] - elbow[2],
    ];
    sweep(
      lower,
      velvet,
      [
        [0, 0, 0, 0.037],
        [...local([-0.103, 0.195, z(0.305)]), 0.032],
        [...local([0.015, 0.317, z(0.428)]), 0.022],
        [...local(wrist), 0.031],
      ],
      8,
      0.17,
      false,
    );
    sweep(
      lower,
      bone,
      [
        [...local(wrist), 0.021],
        [...local([0.092, 0.391, z(0.503)]), 0.016],
        [...local([0.137, 0.409, z(0.52)]), 0.01],
        [...local([0.172, 0.389, z(0.535)]), 0],
      ],
      6,
      0.27,
      false,
      { material: "bone" },
    );
    // Each digit describes a common edge for two tensioned patches.
    // Both patches and the finger use the same skin weights along that edge.
    const tips: Point[] = [
      [-0.235, 0.482, z(1.085)],
      [-0.314, 0.037, z(0.988)],
      [-0.33, -0.21, z(0.733)],
      [-0.236, -0.257, z(0.389)],
      [-0.113, -0.213, z(0.072)],
    ];
    const digit = (i: number, u: number): Point => {
      const [x, y, d] = tips[i],
        arc = 4 * u * (1 - u);
      return [
        wrist[0] + (x - wrist[0]) * u + arc * (i === 0 ? 0.104 : 0.052),
        wrist[1] + (y - wrist[1]) * u + arc * (i === 0 ? 0.113 : 0.047),
        wrist[2] + (d - wrist[2]) * u + z(arc * (0.041 - 0.007 * i)),
      ];
    };
    const flex = (i: number, u: number) => u * (1 - i * 0.237);
    for (let i = 0; i < tips.length; i++) {
      const path: Section[] = Array.from({ length: 9 }, (_, k) => {
        const u = k / 8;
        return [
          ...local(digit(i, u)),
          0.002 +
            (i === 0 ? 0.019 : 0.011) * (1 - u) ** 0.82 +
            (k === 4 ? 0.002 : 0),
        ];
      });
      sweep(lower, i ? 0x692854 : velvet, path, 6, 0.18, false, {
        material: "skin",
        blend: { bone: fan, weights: path.map((_, k) => flex(i, k / 8)) },
      });
      if (!i) continue;
      web.grid(
        lower,
        "membrane",
        8,
        8,
        (u, v) => {
          const from = digit(i - 1, u),
            to = digit(i, u);
          const tension = 4 * v * (1 - v);
          const notch = (i === 1 ? 0.18 : 0.135) * tension * u ** 4;
          const at = from.map((p, j) => {
            const a = p + (to[j] - p) * v;
            return a + notch * (wrist[j] - a);
          }) as Point;
          at[0] -= tension * (0.057 * Math.sin(u * PI) + 0.016 * u);
          return {
            at: local(at),
            color: wingTint(u, tension),
            weight: flex(i - 1 + v, u),
          };
        },
        fan,
      );
    }
    // Inner web sweeps back to the flank, closing the elbow triangle.
    web.grid(
      lower,
      "membrane",
      8,
      6,
      (u, v) => {
        const edge = digit(4, u);
        const inner =
          u < 0.44
            ? elbow.map((p, j) => wrist[j] + ((p - wrist[j]) * u) / 0.44)
            : elbow.map(
                (p, j) =>
                  p + (([-0.062, -0.156, 0][j] - p) * (u - 0.44)) / 0.56,
              );
        return {
          at: local(edge.map((p, j) => p + (inner[j] - p) * v) as Point),
          color: wingTint(u, 0),
          weight: flex(4, u) * (1 - v),
        };
      },
      fan,
    );
  }
  gem(b, red, [0.133, 0.018, 0], 0.035, 2);
  r.tip.position.set(0, 0, 0);
}
function wingTint(u: number, tension: number) {
  const heat = u * u * (0.7 + 0.3 * tension);
  return (
    (Math.round(65 + 135 * heat) << 16) |
    (Math.round(23 + 24 * u) << 8) |
    Math.round(97 + 46 * sin(PI * u) - 26 * heat)
  );
}

// The two floating costumes have different hemlines. The monk wears
// stacked bell-shaped panels, the witch trails a narrow train of silk.
function raiment(r: Rig, cloth: number, lining: number, edge: number) {
  const monk = cloth === sea;
  const waist = monk ? 0.096 : 0.065;
  sweep(
    r.torso,
    cloth,
    [
      [0, -0.081, 0, waist, 0.104],
      [0, 0.021, 0, waist * 0.86, waist],
      [0, 0.118, 0, waist * 1.27, 0.119],
      [0, 0.168, 0, waist * 1.21, 0.126],
      [0, 0.228, 0, 0.052, 0.065],
      [0.013, 0.258, 0, 0.047, 0.061],
    ],
    10,
    0.12,
  );
  for (const s of sides) {
    cord(r.torso, edge, 0.009, [
      [0.021, 0.203, s * 0.077],
      [waist * 1.21, 0.158, s * 0.021],
      [waist, 0.102, -s * 0.063],
      [0.021, 0.006, -s * waist],
    ]);
  }
  if (monk) {
    for (let j = 0; j < 3; j++) {
      const y = -0.082 * j,
        w = 0.139 + 0.029 * j;
      sweep(
        r.hips,
        j % 2 ? sea : lining,
        [
          [0, y + 0.066, 0, w * 0.66, w * 0.74],
          [-0.012, y - 0.02, 0, w * 0.79, w * 0.84],
          [-0.035, y - 0.097, 0, w, w * 1.11],
          [-0.048, y - 0.126, 0, w * 1.09, w * 1.18],
        ],
        12,
        0.19,
        true,
        { creaseCaps: true },
      );
      sweep(
        r.hips,
        j === 2 ? gold : edge,
        [
          [-0.044, y - 0.113, 0, w * 1.083, w * 1.18],
          [-0.049, y - 0.126, 0, w * 1.11, w * 1.19],
        ],
        12,
        0.55,
        false,
      );
    }
  }
  for (const s of sides) {
    for (let j = 0; j < 3; j++) {
      const x = 0.072 - 0.071 * j,
        z = s * (0.076 + 0.032 * sin(j * 1.57));
      const drift = monk ? 0.116 : 0.199,
        drop = monk ? 0.334 : 0.379 - 0.049 * j;
      const panel: Section[] = [
        [x, 0.061, z * 0.65, 0.036, 0.024],
        [x, -0.014, z, 0.046, 0.031],
        [x - 0.013, -0.11, z * 1.47, 0.054, 0.028],
        [x - drift * 0.3, -0.206, z * 1.98, 0.062, 0.024],
        [x - drift, -drop + 0.04, z * 1.81, 0.038, 0.017],
        [x - 1.46 * drift, -drop + 0.028 * j, z * 1.63, 0.02, 0.013],
        [
          x - 1.97 * drift,
          -drop + 0.05 * j + (monk ? 0.044 : -0.047),
          z * 1.83,
          0,
        ],
      ];
      sweep(r.hips, j % 2 ? lining : cloth, flow(panel), 6, 0.12, false);
      if (s > 0)
        cord(
          r.hips,
          edge,
          0.006,
          panel
            .slice(0, -1)
            .map(([x, y, z, w, d]) => [x + w * 0.34, y, z + d!]),
        );
    }
  }
  band(r.hips, wine, 0.074, waist + 0.032, 0.055, 0.14);
  band(r.hips, edge, 0.043, waist + 0.037, 0.012);
  gem(r.hips, gold, [waist, 0.04, 0.071], 0.028);
}

function monk(r: Rig) {
  const moon = 0x9bf6d9;
  raiment(r, sea, 0x104259, moon);
  // Prayer beads hang low at the front and ride up over the clavicles.
  const necklace: Point[] = [];
  for (let j = -6; j <= 6; j++) {
    const a = j * 0.31;
    const center: Point = [
      0.173 * cos(a),
      0.196 - 0.126 * cos(a),
      0.159 * sin(a),
    ];
    necklace.push(center);
    const [x, y, z] = center;
    sweep(
      r.torso,
      j % 3 ? 0x62263b : gold,
      [
        [x, y - 0.028, z, 0.009],
        [x, y - 0.017, z, 0.024],
        [x, y, z, 0.029],
        [x, y + 0.017, z, 0.024],
        [x, y + 0.028, z, 0.009],
      ],
      6,
      0.51,
      false,
    );
  }
  cord(r.torso, ink, 0.008, necklace);
  for (const { upper, lower, palm, s } of limbs(r)) {
    upper.position.z = 0.129 * s;
    sweep(
      upper,
      sea,
      [
        [0, 0.056, 0, 0.047],
        [0, 0.009, 0, 0.074],
        [-0.014, -0.064, 0, 0.087],
        [-0.02, -0.143, 0, 0.111, 0.103],
        [-0.013, -0.165, 0, 0.113, 0.107],
      ],
      10,
      0.14,
      true,
      { creaseCaps: true },
    );
    sweep(
      upper,
      0x104259,
      [
        [0, 0.039, 0, 0.057],
        [0, -0.027, 0, 0.084],
        [-0.016, -0.084, 0, 0.099],
      ],
      10,
      0.16,
      false,
    );
    for (const j of [0, 1]) {
      const y = -0.067 - 0.081 * j,
        x = -0.016,
        w = 0.099 + 0.017 * j;
      sweep(
        upper,
        j ? moon : gold,
        [
          [x, y, 0, w],
          [x, y - 0.017, 0, w + 0.003],
        ],
        10,
        0.41,
        false,
      );
    }
    sweep(
      lower,
      0x104259,
      [
        [0, 0.049, 0, 0.047],
        [0, -0.023, 0, 0.074],
        [0, -0.081, 0, 0.087],
        [0, -0.09, 0, 0.075],
      ],
      9,
      0.19,
    );
    band(lower, moon, -0.069, 0.089, 0.014);
    sweep(
      lower,
      fur,
      [
        [0, -0.044, 0, 0.048],
        [0, -0.118, 0, 0.031],
        [0, -0.168, 0, 0.029],
      ],
      7,
      0.16,
    );
    band(lower, gold, -0.115, 0.043, 0.019);
    sweep(
      palm,
      bone,
      [
        [-0.021, 0.002, 0, 0.026],
        [0.021, 0, 0, 0.033, 0.045],
        [0.062, 0.009, 0, 0.021, 0.036],
      ],
      7,
      0.16,
    );
    talons(palm, bone);
    if (s < 0) continue;
    orb(palm, jade, [0.147, 0.046, 0], [0.081, 0.079, 0.081], 2, false);
    for (const y of [-0.021, 0.112]) {
      sweep(
        palm,
        gold,
        [
          [0.147, y - 0.009, 0, 0.054],
          [0.147, y, 0, 0.062],
          [0.147, y + 0.009, 0, 0.051],
        ],
        8,
        0.81,
        false,
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      cord(
        palm,
        0x784531,
        0.007,
        [
          [0.147 + 0.052 * cos(a), -0.021, 0.052 * sin(a)],
          [0.147 + 0.086 * cos(a), 0.045, 0.086 * sin(a)],
          [0.147 + 0.052 * cos(a), 0.112, 0.052 * sin(a)],
        ],
        0.7,
      );
    }
    sweep(
      palm,
      moon,
      [
        [0.147, 0.119, 0, 0.037],
        [0.174, 0.159, 0, 0.034],
        [0.146, 0.214, 0, 0.017],
        [0.165, 0.258, 0, 0],
      ],
      7,
      2,
      false,
    );
    gem(palm, 0xffffff, [0.15, 0.047, 0.079], 0.03, 2);
  }
  const h = r.head;
  h.position.y = 0.249;
  sweep(
    h,
    ink,
    [
      [0.034, -0.068, 0, 0.043],
      [0.024, -0.003, 0, 0.082, 0.076],
      [0.011, 0.073, 0, 0.097, 0.098],
      [0.013, 0.154, 0, 0.079],
    ],
    9,
    0.11,
  );
  // The cowl falls across the collar in alternating folds.
  for (const s of sides) {
    sweep(
      h,
      0x174158,
      flow([
        [0.08, 0.038, 0, 0.024],
        [0.056, -0.015, s * 0.096, 0.029],
        [-0.016, -0.03, s * 0.127, 0.038, 0.021],
        [-0.112, 0.017, s * 0.074, 0.017],
      ]),
      7,
      0.14,
      false,
      { material: "cloth" },
    );
    sweep(
      h,
      sea,
      flow([
        [0.081, 0.021, 0, 0.014],
        [0.064, -0.035, s * 0.097, 0.018],
        [-0.042, -0.047, s * 0.128, 0.025, 0.018],
        [-0.117, 0.003, s * 0.079, 0.012],
      ]),
      6,
      0.12,
      false,
      { material: "cloth" },
    );
  }
  // Eyes under the brim.
  for (const s of sides)
    sweep(
      h,
      jade,
      [
        [0.062, 0.049, s * 0.078, 0],
        [0.098, 0.034, s * 0.066, 0.011],
        [0.116, 0.023, s * 0.014, 0.005],
      ],
      6,
      2,
      false,
    );
  // Sedge hat with ribbed edge, tied crest and paper ward strips.
  sweep(
    h,
    0xcb8a46,
    [
      [0, 0.084, 0, 0.304],
      [0, 0.118, 0, 0.25],
      [0, 0.197, 0, 0.107],
      [0, 0.237, 0, 0.027],
    ],
    20,
    0.14,
  );
  sweep(
    h,
    gold,
    [
      [0, 0.094, 0, 0.301],
      [0, 0.084, 0, 0.31],
      [0, 0.078, 0, 0.301],
    ],
    20,
    0.54,
    false,
  );
  for (let i = 0; i < 16; i++) {
    const angle = (i * PI) / 8,
      x = cos(angle),
      z = sin(angle);
    cord(h, 0x774128, 0.004, [
      [0, 0.239, 0],
      [x * 0.113, 0.197, z * 0.113],
      [x * 0.254, 0.119, z * 0.254],
      [x * 0.305, 0.085, z * 0.305],
    ]);
    if (i % 3 === 1) {
      const dx = x * 0.247,
        dz = z * 0.24;
      plate(
        h,
        bone,
        [
          [dx - 0.027, 0.09, dz],
          [dx + 0.029, 0.09, dz],
          [dx - 0.003, -0.084, dz + 0.039],
          [dx - 0.059, -0.079, dz + 0.039],
        ],
        0.005,
        0.09,
        true,
      );
      cord(h, wine, 0.006, [
        [dx - 0.013, 0.069, dz + 0.01],
        [dx + 0.011, 0.041, dz + 0.015],
        [dx - 0.014, 0.023, dz + 0.022],
        [dx - 0.004, -0.023, dz + 0.036],
        [dx - 0.039, -0.044, dz + 0.04],
      ]);
    }
  }
  // Woven lip of the sedge hat and a small knot above the crown.
  for (const s of sides) {
    const lip: Section[] = Array.from({ length: 19 }, (_, i) => [
      0.302 * cos((i * PI) / 18),
      0.087,
      0.302 * s * sin((i * PI) / 18),
      0.007,
    ]);
    sweep(h, 0xd59957, lip, 5, 0.21, false, { material: "cloth" });
    sweep(
      h,
      wine,
      flow([
        [0, 0.226, 0, 0.012],
        [-0.031, 0.266, s * 0.041, 0.012],
        [-0.067, 0.24, s * 0.039, 0.011],
        [-0.027, 0.226, s * 0.012, 0.008],
      ]),
      5,
      0.16,
      false,
      { material: "cloth" },
    );
  }
  band(h, wine, 0.224, 0.055, 0.016, 0.26);
  r.hand.add(r.tip);
  r.tip.position.set(0.147, 0.046, 0);
}

function archer(r: Rig) {
  const indigo = 0x493259,
    saffron = 0xff9229;
  legs(r, indigo, "archer");
  arms(r, fur, 0xbb7c4d, "archer");
  sweep(
    r.torso,
    indigo,
    [
      [0, -0.086, 0, 0.092, 0.105],
      [0, 0.031, 0, 0.064, 0.084],
      [0, 0.168, 0, 0.096, 0.119],
      [0, 0.22, 0, 0.072],
    ],
    9,
    0.11,
  );
  for (let j = 0; j < 3; j++)
    band(r.torso, j === 1 ? gold : wine, 0.062 - j * 0.026, 0.1, 0.021);
  lamellar(r.offArm, indigo, 0.014, 0.083);
  band(r.arm, saffron, -0.043, 0.062, 0.021);
  sweep(
    r.torso,
    0x824025,
    [
      [-0.133, 0.183, 0.058, 0.022],
      [0.012, 0.186, 0.127, 0.026],
      [0.087, 0.104, 0.082, 0.021],
      [0.099, 0.053, 0.009, 0.018],
      [0.068, -0.032, -0.041, 0.021],
    ],
    7,
    0.28,
    false,
  );
  const h = r.head;
  sweep(
    h,
    bone,
    [
      [0.014, -0.033, 0, 0.129, 0.138],
      [-0.009, 0.056, 0, 0.136, 0.133],
      [-0.017, 0.137, 0, 0.131, 0.119],
      [-0.028, 0.197, 0, 0.088, 0.092],
      [-0.046, 0.23, 0, 0.052, 0.057],
      [-0.074, 0.251, 0, 0.013, 0.019],
    ],
    10,
    0.08,
  );
  h.scale.setScalar(0.892);
  // Fold the hood back from the temple, leaving the ember slit exposed.
  for (const s of sides) {
    sweep(
      h,
      0xeed2ae,
      flow([
        [-0.072, 0.24, 0, 0.016],
        [0.016, 0.195, s * 0.072, 0.033],
        [0.061, 0.153, s * 0.104, 0.025],
        [0.063, 0.075, s * 0.119, 0.019],
        [0.033, 0.011, s * 0.139, 0.025],
        [-0.021, -0.056, s * 0.122, 0.009],
      ]),
      7,
      0.13,
      false,
      { material: "cloth" },
    );
    sweep(
      h,
      bone,
      flow([
        [0.031, 0.148, s * 0.089, 0.023],
        [-0.018, 0.117, s * 0.123, 0.023],
        [-0.109, 0.108, s * 0.12, 0.031],
        [-0.153, 0.061, s * 0.069, 0.014],
      ]),
      6,
      0.16,
      false,
      { material: "cloth" },
    );
    sweep(
      h,
      wine,
      [
        [0.104, 0.108, s * 0.096, 0.012],
        [0.157, 0.098, s * 0.067, 0.013],
        [0.18, 0.073, s * 0.012, 0.007],
      ],
      6,
      0.2,
      false,
    );
    for (let i = 0; i < 2; i++)
      sweep(
        h,
        i ? red : 0x751633,
        flow([
          [0.18, 0.031 - i * 0.024, 0, 0.009],
          [0.148, 0.038 - i * 0.023, s * 0.069, 0.011],
          [0.093, 0.024 - i * 0.028, s * 0.109, 0.012],
          [0.041, 0.012 - i * 0.032, s * 0.116, 0],
        ]),
        6,
        0.15,
        false,
        { material: "cloth" },
      );
  }
  sweep(
    h,
    ink,
    [
      [0.091, -0.032, 0, 0.033, 0.061],
      [0.099, 0.034, 0, 0.068, 0.091],
      [0.091, 0.111, 0, 0.061, 0.096],
      [0.044, 0.168, 0, 0.06, 0.069],
    ],
    9,
    0.16,
  );
  sweep(
    h,
    wine,
    [
      [0.129, -0.045, 0, 0.029, 0.036],
      [0.115, -0.014, 0, 0.044, 0.077],
      [0.113, 0.032, 0, 0.066, 0.089],
      [0.131, 0.058, 0, 0.049, 0.068],
    ],
    8,
    0.39,
  );
  for (let j = 0; j < 3; j++)
    cord(h, saffron, 0.004, [
      [0.085 + j * 0.023, 0.031, 0.091 - 0.009 * j],
      [0.109 + j * 0.022, -0.013, 0.08 - 0.012 * j],
    ]);
  for (const s of sides) {
    const z = s * 0.092;
    sweep(
      h,
      gold,
      [
        [0.041, 0.193, z * 0.43, 0.011],
        [0.109, 0.157, z * 0.79, 0.014],
        [0.109, 0.108, z, 0.012],
        [0.087, 0.048, z * 1.24, 0.009],
        [0.126, -0.031, z, 0.021],
      ],
      6,
      0.77,
      false,
    );
    sweep(
      h,
      saffron,
      [
        [0.092, 0.108, z, 0.001],
        [0.138, 0.084, z * 0.88, 0.012],
        [0.165, 0.078, z * 0.25, 0.003],
      ],
      6,
      2,
      false,
    );
    sweep(
      h,
      wine,
      [
        [0.011, 0.056, z, 0.044],
        [0.128, 0.037, z * 0.81, 0.034],
        [0.17, 0.038, z * 0.27, 0.018],
      ],
      7,
      0.14,
    );
    sweep(
      h,
      bone,
      [
        [0.033, -0.016, z, 0.043],
        [-0.024, -0.102, z * 1.48, 0.049],
        [-0.151, -0.141, z * 1.54, 0.026],
        [-0.254, -0.111, z * 1.39, 0.001],
      ],
      6,
      0.11,
    );
  }
  sash(r.scarf, wine, 0.334);
  const b = r.torso;
  sweep(
    b,
    0x692f27,
    [
      [-0.088, -0.09, 0, 0.048],
      [-0.215, 0.212, 0, 0.068],
    ],
    8,
    0.28,
  );
  sweep(
    b,
    gold,
    [
      [-0.217, 0.19, 0, 0.071],
      [-0.226, 0.22, 0, 0.071],
    ],
    8,
    0.8,
    false,
  );
  for (let i = -1; i <= 1; i++) {
    const z = i * 0.042,
      x = -0.35 + 0.078 * i,
      y = 0.409 + 0.026 * i;
    cord(b, 0xd4a156, 0.008, [
      [-0.204, 0.17, z],
      [x, y, z],
    ]);
    for (const s of sides)
      plate(
        b,
        s > 0 ? bone : saffron,
        [
          [x, y, z],
          [x + 0.034, y - 0.082, z],
          [x + 0.031 + s * 0.026, y - 0.047, z + 0.017],
          [x + 0.023 * s, y + 0.006, z + 0.017],
        ],
        0.009,
        0.13,
      );
  }
  const k = r.weapon;
  sweep(
    k,
    0x86422e,
    [
      [0, -0.087, 0, 0.022],
      [0, 0.087, 0, 0.023],
    ],
    8,
    0.26,
  );
  for (const s of sides) {
    const length = s > 0 ? 0.508 : 0.385;
    const bow: Section[] = [
      [0, s * 0.038, 0, 0.024],
      [0.033, s * 0.128, 0, 0.027],
      [0.029, s * 0.209, 0, 0.022],
      [-0.061, s * length * 0.732, 0, 0.019],
      [-0.129, s * length * 0.892, 0, 0.014],
      [-0.118, s * length * 0.97, 0, 0.011],
      [-0.095, s * length, 0, 0.004],
    ];
    sweep(k, indigo, flow(bow), 8, 0.39);
    cord(
      k,
      gold,
      0.009,
      bow.map(([x, y, z, d]) => [x + d * 0.8, y, z + d * 0.72]),
      0.92,
    );
    cord(
      k,
      bone,
      0.004,
      [
        [-0.118, s * length * 0.97, 0],
        [-0.287, 0, 0.028],
      ],
      2,
    );
    sweep(
      k,
      gold,
      [
        [0.058, s * 0.171, 0, 0.021],
        [0.115, s * 0.206, 0, 0.018],
        [0.143, s * 0.266, 0, 0.001],
      ],
      7,
      0.91,
    );
  }
  cord(
    k,
    0xffdda1,
    0.008,
    [
      [-0.291, 0, 0.028],
      [0.234, 0, 0.013],
    ],
    2,
  );
  sweep(
    k,
    saffron,
    [
      [0.193, 0, 0.013, 0.013],
      [0.217, 0, 0.013, 0.035],
      [0.306, 0, 0, 0],
    ],
    6,
    2,
  );
  r.tip.position.set(0.306, 0, 0);
}

function knight(r: Rig) {
  const shell = 0x24636c,
    scale = 0x29435a;
  legs(r, scale, "knight");
  arms(r, scale, 0xac5831, "knight");
  for (let i = 0; i < 3; i++)
    lamellar(r.torso, shell, i * 0.069 + 0.045, 0.123 + i * 0.017);
  for (const { upper, lower } of limbs(r)) {
    lamellar(upper, shell, 0.086, 0.117);
    lamellar(upper, scale, 0.021, 0.134);
    sweep(
      upper,
      gold,
      [
        [0, 0.076, 0.076, 0.033],
        [0.004, 0.132, 0.129, 0.026],
        [0.025, 0.164, 0.179, 0],
      ],
      6,
      0.87,
      false,
    );
    lamellar(lower, scale, -0.013, 0.084);
  }
  // Domed carapace with overlapping ridges and bronze dorsal spikes.
  sweep(
    r.torso,
    shell,
    [
      [-0.086, -0.114, 0, 0.073, 0.093],
      [-0.126, -0.019, 0, 0.151, 0.164],
      [-0.14, 0.101, 0, 0.186, 0.205],
      [-0.133, 0.191, 0, 0.17, 0.201],
      [-0.099, 0.272, 0, 0.137, 0.168],
      [-0.057, 0.331, 0, 0.054, 0.072],
    ],
    10,
    0.67,
  );
  sweep(
    r.hips,
    scale,
    [
      [0, 0.072, 0, 0.131],
      [0, 0.001, 0, 0.154, 0.178],
      [0, -0.061, 0, 0.164, 0.194],
    ],
    10,
    0.57,
  );
  band(r.hips, gold, 0.009, 0.171, 0.016);
  for (let i = 0; i < 4; i++) {
    const y = -0.048 + i * 0.089;
    const x = -0.261 - 0.051 * sin((i * PI) / 3);
    sweep(
      r.torso,
      scale,
      [
        [x + 0.074, y, -0.118, 0.019],
        [x, y, 0, 0.024],
        [x + 0.064, y, 0.13, 0.018],
        [-0.143, y + 0.029, 0.188, 0.01],
      ],
      6,
      0.74,
    );
    sweep(
      r.torso,
      gold,
      [
        [x + 0.012, y, 0, 0.046],
        [x - 0.064, y + 0.061, 0, 0.001],
      ],
      6,
      0.78,
    );
  }
  const h = r.head;
  h.position.x = 0.089;
  // Flared side guards cup the helmet. The front ridge follows the visor.
  for (const s of sides) {
    sweep(
      h,
      shell,
      flow([
        [-0.061, 0.184, s * 0.064, 0.022],
        [-0.081, 0.13, s * 0.116, 0.044, 0.026],
        [-0.097, 0.065, s * 0.126, 0.045, 0.021],
        [-0.14, 0.007, s * 0.148, 0.024, 0.014],
        [-0.187, -0.015, s * 0.132, 0],
      ]),
      7,
      0.62,
      false,
    );
    sweep(
      h,
      gold,
      [
        [0.004, 0.181, s * 0.079, 0.006],
        [-0.04, 0.13, s * 0.135, 0.008],
        [-0.057, 0.066, s * 0.137, 0.007],
        [-0.117, 0.001, s * 0.153, 0.005],
        [-0.181, -0.015, s * 0.135, 0],
      ],
      6,
      0.86,
      false,
    );
    sweep(
      h,
      shell,
      [
        [0.004, 0.139, s * 0.128, 0.017],
        [0.06, 0.169, s * 0.124, 0.033, 0.018],
        [0.113, 0.146, s * 0.088, 0.029, 0.016],
        [0.165, 0.104, s * 0.046, 0.013],
      ],
      7,
      0.68,
      false,
    );
    for (let j = 0; j < 3; j++)
      gem(
        h,
        gold,
        [-0.075 - j * 0.012, 0.132 - j * 0.04, s * (0.142 + j * 0.004)],
        0.009,
      );
    sweep(
      r.torso,
      0x3d8690,
      flow([
        [-0.143, 0.26, s * 0.132, 0.024],
        [-0.189, 0.177, s * 0.191, 0.026],
        [-0.218, 0.082, s * 0.188, 0.019],
        [-0.19, 0.004, s * 0.158, 0.014],
        [-0.116, -0.082, s * 0.118, 0],
      ]),
      6,
      0.6,
      false,
    );
  }
  sweep(
    h,
    scale,
    [
      [0.037, -0.043, 0, 0.069, 0.091],
      [0.048, 0.042, 0, 0.116, 0.11],
      [0.008, 0.121, 0, 0.14],
      [0.007, 0.198, 0, 0.093],
      [0, 0.224, 0, 0.039],
    ],
    11,
    0.76,
  );
  for (const s of sides) {
    sweep(
      h,
      ink,
      [
        [0.01, 0.126, s * 0.135, 0.017],
        [0.102, 0.083, s * 0.104, 0.033],
        [0.173, 0.069, 0, 0.029],
      ],
      6,
      0.11,
      false,
    );
    sweep(
      h,
      jade,
      [
        [0.04, 0.115, s * 0.155, 0],
        [0.111, 0.076, s * 0.137, 0.016],
        [0.178, 0.065, s * 0.036, 0.011],
      ],
      6,
      2,
      false,
    );
    sweep(
      h,
      gold,
      [
        [0.014, 0.136, s * 0.13, 0.017],
        [0.127, 0.112, s * 0.099, 0.016],
        [0.188, 0.081, s * 0.018, 0.012],
      ],
      7,
      0.93,
      false,
    );
    for (let j = 0; j < 3; j++)
      cord(
        h,
        gold,
        0.006,
        [
          [0.082 + j * 0.023, 0.058 - j * 0.007, s * (0.116 - j * 0.013)],
          [0.091 + j * 0.021, -0.006, s * (0.084 - j * 0.011)],
        ],
        0.73,
      );
  }
  sweep(
    h,
    gold,
    [
      [0.072, 0.144, 0, 0.044, 0.026],
      [0.116, 0.215, 0, 0.043, 0.033],
      [0.198, 0.265, 0, 0.028, 0.022],
      [0.244, 0.35, 0, 0.001],
    ],
    7,
    0.72,
  );
  for (const s of sides) {
    sweep(
      h,
      gold,
      [
        [0.071, 0.146, s * 0.054, 0.036],
        [0.094, 0.202, s * 0.133, 0.044, 0.025],
        [0.087, 0.289, s * 0.198, 0.029, 0.017],
        [0.048, 0.39, s * 0.231, 0],
      ],
      7,
      0.88,
    );
    for (let j = 0; j < 2; j++) {
      const y = 0.103 - 0.059 * j;
      sweep(
        h,
        scale,
        [
          [-0.051, y, s * 0.083, 0.049, 0.044],
          [-0.073, y - 0.038, s * 0.115, 0.052, 0.038],
          [-0.15, y - 0.062, s * 0.142, 0.024, 0.015],
          [-0.204, y - 0.063, s * 0.134, 0],
        ],
        6,
        0.62,
        false,
      );
    }
  }
  const shield = r.offHand;
  // Long beveled pavise, its center ridge sloped toward the boss.
  sweep(
    shield,
    ink,
    [
      [0.006, 0, 0, 0.043],
      [0.09, 0, 0, 0.052],
    ],
    8,
    0.34,
  );
  for (const [offset, color] of [
    [0, gold],
    [0.014, shell],
  ]) {
    const w = 1 - offset * 4;
    sweep(
      shield,
      color,
      [
        [0.087 + offset, -0.329 * w, 0, 0.021, 0.087 * w],
        [0.106 + offset, -0.292 * w, 0, 0.037, 0.166 * w],
        [0.126 + offset, -0.198 * w, 0, 0.044, 0.205 * w],
        [0.137 + offset, 0.17 * w, 0, 0.046, 0.206 * w],
        [0.117 + offset, 0.267 * w, 0, 0.039, 0.172 * w],
        [0.098 + offset, 0.321 * w, 0, 0.023, 0.076 * w],
      ],
      8,
      0.71,
      !offset,
      { creaseCaps: true },
    );
  }
  for (const s of sides) {
    cord(
      shield,
      gold,
      0.014,
      [
        [0.113, -0.293, s * 0.094],
        [0.164, -0.205, s * 0.173],
        [0.177, 0.183, s * 0.179],
        [0.131, 0.274, s * 0.126],
      ],
      0.89,
    );
    for (const j of [-1, 1])
      cord(
        shield,
        gold,
        0.011,
        [
          [0.207, 0, 0],
          [0.19, j * 0.083, s * 0.103],
          [0.164, j * 0.173, s * 0.18],
        ],
        0.85,
      );
  }
  sweep(
    shield,
    scale,
    [
      [0.125, -0.286, 0, 0.017],
      [0.186, -0.125, 0, 0.041],
      [0.199, 0, 0, 0.062],
      [0.187, 0.153, 0, 0.032],
      [0.122, 0.31, 0, 0.006],
    ],
    8,
    0.73,
    false,
  );
  gem(shield, jade, [0.248, 0, 0], 0.043, 2);
  const k = r.weapon;
  sweep(
    k,
    ink,
    [
      [-0.334, 0, 0, 0.013],
      [-0.304, 0, 0, 0.023],
      [0.283, 0, 0, 0.02],
    ],
    7,
    0.39,
  );
  gem(k, gold, [-0.311, 0, 0], 0.031);
  wrappedGrip(k, 0.337);
  sweep(
    k,
    silver,
    [
      [0.216, 0, 0, 0.032],
      [0.301, 0, 0, 0.072, 0.029],
      [0.473, 0, 0, 0.026, 0.015],
      [0.576, 0, 0, 0],
    ],
    6,
    0.95,
  );
  for (const s of sides)
    sweep(
      k,
      gold,
      [
        [0.171, 0, 0, 0.021],
        [0.24, s * 0.081, 0, 0.023],
        [0.302, s * 0.098, 0, 0.018],
        [0.421, s * 0.073, 0, 0.001],
      ],
      6,
      0.88,
    );
  r.tip.position.set(0.576, 0, 0);
}

function witch(r: Rig, web: Drapery) {
  const lilac = 0xe9bcff,
    amethyst = 0x9d4cc5,
    rose = 0xff699e;
  raiment(r, plum, 0x35255b, gold);
  // Four eyespots are concentric patches on the curved wing. The wings
  // occupy the arm bones, leaving the long folded claws on the thorax.
  for (const { upper, s } of limbs(r)) {
    upper.position.set(-0.041, 0.151, 0.076 * s);
    sweep(
      upper,
      plum,
      [
        [0.043, -0.023, 0, 0.049],
        [-0.051, 0.019, s * 0.08, 0.06],
        [-0.117, 0.093, s * 0.257, 0.018],
      ],
      7,
      0.23,
      false,
    );
    for (const top of [true, false]) {
      const at = (u: number, v: number, t = 0): Point => [
        -0.049 - 0.264 * u + 0.051 * v + t,
        v,
        u * s,
      ];
      const center = at(top ? 0.464 : 0.323, top ? 0.159 : -0.144);
      const edge = top
        ? [
            [0.01, 0.001],
            [0.18, 0.228],
            [0.485, 0.432],
            [0.785, 0.591],
            [0.716, 0.318],
            [0.813, 0.295],
            [0.65, 0.184],
            [0.715, 0.123],
            [0.592, 0.045],
            [0.316, -0.054],
            [0.096, -0.046],
          ]
        : [
            [0.008, 0.02],
            [0.296, 0.037],
            [0.544, -0.055],
            [0.573, -0.199],
            [0.473, -0.296],
            [0.397, -0.252],
            [0.389, -0.425],
            [0.281, -0.573],
            [0.274, -0.293],
            [0.133, -0.19],
          ];
      const rim: Point[] = edge.map(([u, v]) => at(u, v));
      rim.push(rim[0]);
      // A single bowed surface per moth wing. Pearl pigment fades into
      // the dark border between the gold veins.
      web.grid(upper, "membrane", 5, (rim.length - 1) * 2, (u, v) => {
        const t = v * (rim.length - 1),
          i = Math.min(rim.length - 2, Math.floor(t));
        const at = center.map(
          (c, j) =>
            c + (rim[i][j] + (rim[i + 1][j] - rim[i][j]) * (t - i) - c) * u,
        ) as Point;
        at[0] += 0.031 * sin(u * PI);
        return {
          at,
          color:
            u === 1 ? 0x54235b : u < 0.4 ? 0xbc6cd6 : top ? amethyst : plum,
        };
      });
      cord(upper, ink, 0.009, rim);
      cord(
        upper,
        gold,
        0.008,
        rim.map(([x, y, z]) => [x + 0.023, y, z]),
        0.67,
      );
      for (let j = 1; j < rim.length; j += 2) {
        const [x, y, z] = rim[j];
        const middle: Point = [
          (center[0] + x) / 2 + 0.018,
          (center[1] + y) / 2,
          (center[2] + z) / 2,
        ];
        middle[0] += 0.016;
        cord(upper, plum, 0.005, [center, middle, [x + 0.008, y, z]]);
        gem(upper, lilac, [x + 0.017, y, z], 0.017, 1.7);
      }
      for (const [j, color] of [gold, ink, rose, lilac].entries()) {
        const w = (top ? 0.126 : 0.089) * [1, 0.89, 0.57, 0.25][j];
        const [x, y, z] = center;
        const rim = x + 0.012 * j;
        sweep(
          upper,
          color,
          [
            [rim - 0.018, y, z, w * 0.88, w],
            [rim + 0.014, y, z, w, w * 1.12],
            [rim + 0.026, y, z, w * 0.72, w * 0.82],
          ],
          10,
          j > 1 ? 2 : 0.31,
          false,
        );
      }
    }
    sweep(
      r.torso,
      ink,
      [
        [0.018, 0.168, s * 0.084, 0.047],
        [0.13, 0.064, s * 0.153, 0.027],
        [0.207, 0.089, s * 0.155, 0.019],
        [0.274, 0.138, s * 0.142, 0.022],
      ],
      7,
    );
    for (let i = 0; i < 3; i++)
      sweep(
        r.torso,
        bone,
        [
          [0.253, 0.117, s * (0.126 + i * 0.014), 0.012],
          [0.311, 0.163 + i * 0.008, s * (0.112 + i * 0.026), 0.009],
          [0.373, 0.138 + i * 0.008, s * (0.097 + i * 0.039), 0.008],
          [0.401 - i * 0.008, 0.076 + i * 0.008, s * (0.085 + i * 0.049), 0],
        ],
        5,
        0.14,
        false,
      );
    sweep(
      r.scarf,
      s > 0 ? plum : amethyst,
      flow([
        [0.022, 0.019, 0.034 * s, 0.037],
        [-0.137, 0.037, 0.073 * s, 0.054, 0.036],
        [-0.214, -0.077, 0.118 * s, 0.038, 0.016],
        [-0.328, -0.144, 0.104 * s, 0.048, 0.019],
        [-0.517, -0.126, 0.196 * s, 0.024, 0.013],
        [-0.641, -0.211, 0.144 * s, 0],
      ]),
      6,
      0.14,
      false,
    );
    sweep(
      r.scarf,
      amethyst,
      [
        [-0.234, -0.087, s * 0.106, 0.026],
        [-0.324, -0.196, s * 0.146, 0.023],
        [-0.48, -0.241, s * 0.143, 0],
      ],
      6,
      0.1,
      false,
    );
  }
  const h = r.head;
  crest(r.hair, lilac, amethyst, 0.218);
  // The fixed casting hand clasps a blackthorn staff with a split crook.
  const thorn: Section[] = [
    [0.293, -0.449, -0.124, 0],
    [0.336, -0.366, -0.137, 0.024],
    [0.279, -0.221, -0.153, 0.019],
    [0.319, -0.093, -0.141, 0.021],
    [0.288, 0.131, -0.141, 0.021],
    [0.381, 0.264, -0.159, 0.024],
    [0.37, 0.362, -0.164, 0.042],
    [0.439, 0.459, -0.172, 0.027],
    [0.534, 0.488, -0.17, 0.018],
    [0.591, 0.437, -0.164, 0],
  ];
  sweep(r.torso, 0x43203c, flow(thorn), 7, 0.23);
  sweep(
    r.torso,
    gold,
    flow(thorn).map(([x, y, z, w]) => [x, y, z + w, w * 0.24]),
    5,
    0.77,
    false,
  );
  sweep(
    r.torso,
    plum,
    [
      [0.374, 0.279, -0.163, 0.025],
      [0.46, 0.319, -0.164, 0.03],
      [0.54, 0.353, -0.163, 0.019],
      [0.599, 0.426, -0.171, 0],
    ],
    7,
    0.39,
  );
  const focus: Point = [0.483, 0.399, -0.166];
  gem(r.torso, rose, focus, 0.057, 2);
  r.torso.add(r.tip);
  r.tip.position.set(...focus);
  sweep(
    h,
    bone,
    [
      [0.093, -0.019, 0, 0.011, 0.021],
      [0.083, 0.038, 0, 0.053, 0.067],
      [0.05, 0.116, 0, 0.095, 0.099],
      [0.023, 0.182, 0, 0.085, 0.081],
      [0.019, 0.211, 0, 0.039],
    ],
    10,
    0.18,
  );
  for (const s of sides) {
    sweep(
      h,
      ink,
      [
        [0.024, 0.142, s * 0.103, 0.014],
        [0.098, 0.104, s * 0.092, 0.024],
        [0.152, 0.081, s * 0.022, 0.006],
      ],
      6,
      0.19,
      false,
    );
    sweep(
      h,
      rose,
      [
        [0.063, 0.119, s * 0.111, 0],
        [0.11, 0.1, s * 0.097, 0.011],
        [0.151, 0.083, s * 0.034, 0],
      ],
      6,
      2,
      false,
    );
    sweep(
      h,
      ink,
      [
        [0.021, 0.142, s * 0.091, 0.026],
        [0.037, 0.214, s * 0.094, 0.036],
        [0.108, 0.292, s * 0.144, 0.029],
        [0.099, 0.365, s * 0.173, 0.016],
        [0.041, 0.431, s * 0.201, 0],
      ],
      7,
      0.58,
    );
    sweep(
      h,
      gold,
      [
        [0.029, 0.157, s * 0.107, 0.015],
        [0.063, 0.206, s * 0.112, 0.013],
        [0.127, 0.289, s * 0.148, 0.011],
        [0.101, 0.366, s * 0.191, 0.006],
        [0.043, 0.429, s * 0.198, 0],
      ],
      6,
      0.92,
      false,
    );
    sweep(
      h,
      gold,
      [
        [0.094, 0.143, 0, 0.018],
        [0.063, 0.183, s * 0.078, 0.016],
        [0.032, 0.23, s * 0.119, 0.022],
        [-0.03, 0.293, s * 0.145, 0],
      ],
      6,
      0.84,
      false,
    );
  }
  for (const s of sides) {
    sweep(
      h,
      lilac,
      flow([
        [0.057, 0.169, s * 0.048, 0.024],
        [0.026, 0.123, s * 0.098, 0.02],
        [-0.012, 0.049, s * 0.119, 0.029, 0.017],
        [0.045, -0.038, s * 0.134, 0.009],
        [0.009, -0.117, s * 0.142, 0],
      ]),
      7,
      0.13,
      false,
      { material: "hair" },
    );
    sweep(
      h,
      plum,
      [
        [0.039, 0.157, s * 0.091, 0.013],
        [0.082, 0.147, s * 0.094, 0.016],
        [0.126, 0.109, s * 0.061, 0.009],
        [0.154, 0.085, s * 0.032, 0],
      ],
      6,
      0.21,
      false,
      { material: "mask" },
    );
  }
  gem(h, rose, [0.134, 0.144, 0], 0.022, 2);
}

const models: Record<number, (r: Rig, drape: Drapery) => void> = {
  1: imp,
  2: wolf,
  3: bat,
  4: ogre,
  5: monk,
  7: archer,
  8: knight,
  9: witch,
};
export function createEnemy(kind: number) {
  const r = makeRig();
  const drape = new Drapery();
  models[kind](r, drape);
  return drape.finish(r);
}
