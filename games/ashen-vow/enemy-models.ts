import type { Bone } from "three";
import {
  finishRig,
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
    const h = 0.071 * s;
    sweep(
      b,
      hue,
      [
        [0.024, 0, 0, 0.039],
        [-0.1, 0.025, h, 0.037, 0.022],
        [-0.209, 0.025 + h, h, 0.043, 0.018],
        [-span * 0.81, h * 0.5, h * 1.44, 0.034, 0.014],
        [-span, h * 0.7 + 0.06, h, 0.001],
      ],
      6,
      0.19,
    );
    sweep(
      b,
      hue,
      [
        [-span * 0.68, h * 0.86, h * 1.28, 0.026],
        [-span * 0.91, h - 0.012, h, 0.018],
        [-span * 1.05, h - 0.065, h, 0.001],
      ],
      5,
      0.16,
      false,
    );
  }
}
function crest(b: Bone, hue: number, shadow: number, len: number) {
  for (let i = 0; i < 9; i++) {
    const z = 0.086 * sin(i * 2.4),
      y = 0.085 * cos(i * 2.4);
    const tip = -len * (0.79 + 0.21 * sin(i * 3.8));
    sweep(
      b,
      i % 3 ? hue : shadow,
      [
        [0, y * 0.73, z, 0.067],
        [-0.092, y + 0.009, z, 0.065],
        [tip * 0.63, 0.035 + y * 1.15, z * 1.31, 0.046],
        [tip * 0.82, y + 0.078, z * 0.88, 0.026],
        [tip, y * 1.28 + 0.084 + 0.05 * sin(i * 7.11), z * 1.2, 0.001],
      ],
      6,
      0.11,
      i % 2 === 0,
    );
  }
}
function talons(b: Bone, color: number) {
  for (let j = -1; j <= 1; j++) {
    const z = j * 0.029;
    sweep(
      b,
      color,
      [
        [0.003, 0.015, z * 0.7, 0.016],
        [0.074, 0.023, z, 0.014],
        [0.092, -0.012, z * 1.21, 0.011],
        [0.089, -0.052, z * 1.35, 0],
      ],
      5,
      0.24,
      false,
    );
  }
}
// A broken ridge runs from the brow to the lower canines. The visible
// opening is deep enough to read from either side as the torso turns.
function snarlingHead(b: Bone, skin: number, horn: number, bat = false) {
  orb(b, skin, [0.002, 0.096, 0], [0.116, 0.118, 0.111], 0.12);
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
        [0.01, 0.286, z(0.102), 0.015],
        [-0.014, 0.322, z(0.096), 0.001],
      ],
      7,
      0.38,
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
      bat ? 0xff4214 : spark,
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
    if (!bat)
      cord(b, skin === bone ? red : ink, 0.007, [
        [0.014, 0.097, z(0.115)],
        [0.044, 0.072, z(0.116)],
        [0.019, 0.06, z(0.112)],
        [-0.002, 0.081, z(0.11)],
      ]);
    else
      sweep(
        b,
        skin,
        [
          [-0.038, 0.117, z(0.079), 0.046],
          [-0.064, 0.185, z(0.139), 0.036],
          [-0.133, 0.231, z(0.174), 0.001],
        ],
        6,
      );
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
function legs(r: Rig, cloth: number, heavy = false) {
  for (const { leg, shin, paw } of limbs(r)) {
    const d = heavy ? 0.09 : 0.067;
    sweep(
      leg,
      cloth,
      [
        [0, 0.04, 0, d],
        [0.014, -0.087, 0, d * 1.28],
        [0, -0.17, 0, d * 1.27],
        [0, -0.23, 0, d * 0.68],
      ],
      8,
      0.13,
    );
    sweep(
      shin,
      fur,
      [
        [0, 0.025, 0, d * 0.7],
        [-0.006, -0.048, 0, d * 0.8],
        [0, -0.187, 0, 0.032],
      ],
      7,
      0.29,
    );
    for (let i = 0; i < 5; i++)
      band(
        shin,
        heavy ? iron : bone,
        -0.045 - i * 0.026,
        d * (0.86 - i * 0.079),
        0.021,
        heavy ? 0.63 : 0.08,
      );
    if (heavy) {
      lamellar(leg, iron, -0.029, 0.119);
      lamellar(shin, iron, 0.025, 0.076);
      band(shin, gold, -0.134, 0.053, 0.013);
    }
    sweep(
      paw,
      ink,
      [
        [-0.021, 0.028, 0, 0.042],
        [0, -0.018, 0, 0.051],
        [0.065, -0.034, 0, 0.034, 0.055],
        [0.114, -0.026, 0, 0.022, 0.041],
      ],
      7,
      0.23,
    );
    cord(paw, heavy ? gold : bone, 0.008, [
      [0.014, 0.014, 0.018],
      [0.025, -0.007, 0.053],
      [0.051, -0.047, 0.049],
    ]);
    if (heavy)
      sweep(
        paw,
        gold,
        [
          [-0.04, -0.058, 0, 0.009, 0.046],
          [0.056, -0.059, 0, 0.01, 0.064],
          [0.123, -0.04, 0, 0.009, 0.046],
        ],
        6,
        0.62,
        false,
      );
  }
}
function arms(r: Rig, skin: number, cuff: number, heavy = false) {
  for (const { upper, lower, palm, s } of limbs(r)) {
    const d = heavy ? 0.094 : 0.057;
    upper.position.z = s * (heavy ? 0.158 : 0.106);
    sweep(
      upper,
      skin,
      [
        [0, 0.057, 0, d * 0.46],
        [0, 0.005, 0, d],
        [0.018, -0.084, 0, d * 0.94],
        [0, -0.165, 0, d * 0.65],
      ],
      8,
      0.18,
    );
    sweep(
      lower,
      skin,
      [
        [0, 0.026, 0, d * 0.61],
        [0, -0.041, 0, d * 0.9],
        [0, -0.155, 0, d * 0.52],
      ],
      8,
      0.23,
    );
    for (let i = 0; i < 4; i++)
      band(lower, cuff, -0.055 - i * 0.023, d * (0.9 - i * 0.086), 0.018, 0.23);
    const w = heavy ? 0.064 : 0.046;
    orb(palm, skin, [0.008, 0, 0], [w, w, w], 0.15);
    for (let i = -1; i <= 1; i++) {
      const x = 0.009 + i * w * 0.52;
      cord(palm, skin, w * 0.27, [
        [x, w * 0.39, w * 0.74],
        [x, -w * 0.4, w],
        [x, -w * 0.83, w * 0.41],
      ]);
    }
    if (heavy) lamellar(upper, iron, 0.041, 0.116);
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
function imp(r: Rig) {
  const b = r.torso;
  sweep(
    b,
    fur,
    [
      [0, -0.094, 0, 0.148, 0.116],
      [0, 0.016, 0, 0.085],
      [0, 0.151, 0, 0.097, 0.129],
      [0, 0.235, 0, 0.091],
    ],
    9,
    0.1,
  );
  band(b, red, 0.019, 0.113, 0.047, 0.22);
  band(b, wine, 0.211, 0.124, 0.057, 0.12);
  sash(r.tail, red, 0.4);
  crest(r.hair, ink, iron, 0.31);
  r.head.scale.setScalar(1.14);
  snarlingHead(r.head, bone, red);
  arms(r, ink, bone);
  legs(r, fur);
  talons(r.offHand, iron);
  const k = r.weapon;
  wrappedGrip(k, 0.31);
  gem(k, gold, [0.31, 0, 0], 0.036);
  sweep(
    k,
    silver,
    [
      [0.284, 0.069, 0, 0.027, 0.01],
      [0.329, 0.011, 0, 0.049, 0.013],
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
      [0.323, 0.073, 0],
      [0.373, 0.007, 0],
      [0.395, -0.093, 0],
      [0.35, -0.176, 0],
      [0.242, -0.246, 0],
    ],
    2,
  );
  r.tip.position.set(0.239, -0.248, 0);
}
function ogre(r: Rig) {
  const b = r.torso;
  sweep(
    b,
    wine,
    [
      [0, -0.066, 0, 0.113],
      [0, 0.075, 0, 0.136, 0.154],
      [0, 0.166, 0, 0.145, 0.179],
      [0, 0.208, 0, 0.105, 0.137],
    ],
    10,
    0.21,
  );
  for (const s of sides) {
    orb(b, red, [0.094, 0.144, s * 0.071], [0.079, 0.068, 0.091], 0.18, false);
    for (let i = 0; i < 2; i++)
      gem(b, red, [0.101, 0.082 - i * 0.052, s * 0.034], 0.048, 0.17);
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i * PI) / 8;
    gem(
      b,
      i % 2 ? ink : iron,
      [0.17 * sin(a), 0.196 - 0.061 * sin(a), 0.174 * cos(a)],
      0.041,
    );
  }
  band(r.hips, plum, 0.072, 0.14, 0.071, 0.14);
  sash(r.tail, wine, 0.37);
  legs(r, fur, true);
  arms(r, red, bone, true);
  cord(r.arm, bone, 0.011, [
    [0.062, -0.077, 0.085],
    [0.039, -0.048, 0.089],
    [0.008, -0.06, 0.098],
    [0.029, -0.09, 0.094],
    [0.014, -0.119, 0.088],
    [-0.015, -0.104, 0.077],
  ]);
  r.head.position.x = 0.057;
  snarlingHead(r.head, red, bone);
  crest(r.hair, 0xfff3dd, 0xbab0d0, 0.381);
  const k = r.weapon;
  wrappedGrip(k, 0.224);
  sweep(
    k,
    iron,
    [
      [0.157, 0, 0, 0.046],
      [0.193, 0, 0, 0.065],
      [0.523, 0, 0, 0.096],
      [0.56, 0, 0, 0.062],
    ],
    8,
    0.65,
  );
  for (let i = 0; i < 4; i++) {
    const x = 0.215 + i * 0.094,
      d = 0.06 + i * 0.009;
    for (let j = 0; j < 5; j++) {
      const a = j * 0.4 * PI + i * 0.57;
      sweep(
        k,
        i % 2 ? gold : silver,
        [
          [x, d * sin(a), d * cos(a), 0.032],
          [x + 0.009, (d + 0.068) * sin(a), (d + 0.068) * cos(a), 0],
        ],
        5,
        0.67,
      );
    }
  }
  gem(k, gold, [0.551, 0, 0], 0.042);
  r.tip.position.set(0.58, 0, 0);
}

function wolf(r: Rig) {
  const b = r.torso;
  b.position.y = 0;
  sweep(
    b,
    fur,
    [
      [-0.403, 0.021, 0, 0.053],
      [-0.28, 0.065, 0, 0.158, 0.141],
      [-0.06, 0.074, 0, 0.13, 0.112],
      [0.138, 0.064, 0, 0.175, 0.153],
      [0.31, 0.076, 0, 0.195, 0.173],
      [0.464, 0.112, 0, 0.107, 0.126],
    ],
    10,
    0.18,
  );
  for (const { upper, lower, palm, leg, shin, paw, s } of limbs(r)) {
    upper.position.set(0.28, 0, s * 0.102);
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
          [0, 0.147, 0, 0.052],
          [0, 0.041, 0, hind ? 0.137 : 0.105, 0.098],
          [0.026, -0.081, 0, hind ? 0.112 : 0.087, 0.081],
          [0, -0.209, 0, 0.048],
          [0, -0.231, 0, 0.042],
        ],
        8,
        0.19,
      );
      sweep(
        top,
        bone,
        [
          [0.065, 0.066, s * 0.071, 0],
          [0.008, 0.044, s * 0.103, 0.025, 0.01],
          [-0.011, -0.019, s * 0.103, 0.019, 0.009],
          [0.024, -0.029, s * 0.101, 0.013, 0.008],
          [0.059, 0.011, s * 0.092, 0.001],
        ],
        6,
        0.18,
        false,
      );
      sweep(
        top,
        bone,
        [
          [0.03, -0.02, s * 0.104, 0.016, 0.008],
          [0.013, -0.093, s * 0.088, 0.013, 0.008],
          [-0.015, -0.166, s * 0.068, 0],
        ],
        5,
        0.18,
        false,
      );
      sweep(
        mid,
        ink,
        [
          [0, 0.039, 0, 0.05],
          [-0.019, -0.034, 0, 0.051],
          [0, -0.145, 0, 0.03],
          [0, -0.188, 0, 0.044],
        ],
        7,
        0.1,
      );
      sweep(
        toe,
        fur,
        [
          [-0.015, 0.018, 0, 0.043],
          [0.017, -0.02, 0, 0.049, 0.054],
          [0.073, -0.029, 0, 0.034, 0.069],
        ],
        8,
        0.11,
      );
      for (let i = -1; i <= 1; i++)
        sweep(
          toe,
          bone,
          [
            [0.058, -0.032, i * 0.038, 0.017],
            [0.094, -0.039, i * 0.04, 0.013],
            [0.112, -0.06, i * 0.045, 0],
          ],
          5,
          0.33,
          false,
        );
    }
  }
  r.head.position.set(0.425, 0.068, 0);
  const h = r.head;
  orb(h, fur, [0.072, 0.044, 0], [0.153, 0.135, 0.134]);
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
  r.tail.position.set(-0.354, 0.07, 0);
  sweep(
    r.tail,
    ink,
    [
      [0, 0, 0, 0.081],
      [-0.123, 0.045, 0, 0.089],
      [-0.241, 0.031, 0.01, 0.063],
      [-0.337, 0.11, 0.039, 0.04],
      [-0.414, 0.105, 0.07, 0.001],
    ],
    8,
    0.1,
  );
  sweep(
    b,
    red,
    [
      [-0.163, 0.068, 0, 0.144, 0.13],
      [-0.102, 0.071, 0, 0.151, 0.129],
    ],
    10,
    0.19,
  );
  sash(r.tail, red, 0.343);
  // Overlapping flame tongues travel with the shoulder and the raised hackles.
  r.scarf.position.set(0.314, 0.189, 0);
  for (let j = 0; j < 7; j++) {
    const x = 0.09 - j * 0.087,
      z = 0.064 * sin(j * 2.39);
    const rise = 0.309 + 0.08 * cos(j * 4.46) - j * 0.018;
    const curl = 0.064 * cos(j * 1.91);
    for (const layer of [0, 1, 2]) {
      const h = rise * (1 - 0.2 * layer),
        w = 0.079 - 0.021 * layer;
      const d = z + layer * 0.027;
      // Anchor the rear flames to the spine so they never swing beneath
      // the ribcage with the independently animated neck.
      const path: Section[] = [
        [x, -0.005, d * 0.42, w * 0.55],
        [x - 0.039, h * 0.36, d, w, 0.056],
        [x - 0.085, h * 0.58, d, w * 0.83, 0.049],
        [x - 0.152, h * 0.65, d, w * 0.61, 0.038],
        [x - 0.219 + curl, h * 0.76, d, w * 0.51, 0.03],
        [x - 0.252 + curl, h * 0.96, d, w * 0.31, 0.021],
        [x - 0.3 + curl, h * 1.04, d, w * 0.13, 0.01],
        [x - 0.367 + curl, h + 0.008, d, 0],
      ];
      if (j < 3)
        sweep(
          r.scarf,
          [0xb01823, 0xff4913, 0xffbc24][layer],
          path,
          6,
          layer ? 2 : 0.13,
          false,
        );
      else {
        for (const section of path) {
          section[0] += r.scarf.position.x;
          section[1] += r.scarf.position.y;
        }
        sweep(
          b,
          [0xb01823, 0xff4913, 0xffbc24][layer],
          path,
          6,
          layer ? 2 : 0.13,
          false,
        );
      }
    }
  }
  r.tip.position.set(0.09, -0.035, 0);
}

// Each scallop has its own spars and a bowed membrane. A duplicate back
// triangle is needed as the animated wing folds toward the camera.
function membrane(b: Bone, hue: number, center: Point, rim: Point[]) {
  for (let i = 1; i < rim.length; i++)
    plate(b, hue, [center, rim[i - 1], rim[i]], 0.007, 0.19);
}
function bat(r: Rig) {
  const b = r.torso;
  sweep(
    b,
    fur,
    [
      [-0.087, -0.173, 0, 0.041],
      [-0.009, -0.095, 0, 0.093],
      [0.016, 0.056, 0, 0.138],
      [0.039, 0.147, 0, 0.088],
    ],
    9,
    0.16,
  );
  r.head.position.set(0.115, 0.109, 0);
  r.head.scale.setScalar(1.34);
  snarlingHead(r.head, 0x4d3962, bone, true);
  r.scarf.position.y = 0.074;
  sash(r.scarf, red, 0.437);
  band(b, wine, 0.098, 0.146, 0.066, 0.19);
  gem(b, gold, [0.154, -0.026, 0], 0.059);
  cord(b, ink, 0.007, [
    [0.194, 0.005, 0.026],
    [0.212, -0.018, 0.014],
    [0.189, -0.055, 0.02],
  ]);
  for (const { upper, leg, shin, s } of limbs(r)) {
    sweep(
      leg,
      fur,
      [
        [0, 0.049, 0, 0.055],
        [-0.046, -0.107, 0, 0.036],
        [0, -0.224, 0, 0.022],
      ],
      7,
    );
    sweep(
      shin,
      ink,
      [
        [0, 0.021, 0, 0.026],
        [0.015, -0.084, 0, 0.022],
      ],
      6,
    );
    for (let i = -1; i <= 1; i++)
      sweep(
        shin,
        0x705384,
        [
          [0.015, -0.071, 0.018 * i, 0.014],
          [0.051, -0.104, 0.029 * i, 0.011],
          [0.063, -0.143, 0.041 * i, 0.001],
        ],
        5,
        0.27,
        false,
      );
    upper.position.set(-0.02, 0.062, s * 0.075);
    const wrist: Point = [0.028, 0.356, s * 0.442];
    cord(upper, ink, 0.033, [[0, 0, 0], [-0.096, 0.087, s * 0.2], wrist]);
    sweep(
      upper,
      silver,
      [
        [...wrist, 0.024],
        [0.06, 0.428, s * 0.445, 0.016],
        [0.096, 0.456, s * 0.452, 0.001],
      ],
      5,
      0.4,
    );
    const fingers: Point[] = [
      [0.046, 0.447, s * 0.929],
      [-0.065, 0.026, s * 0.872],
      [-0.122, -0.126, s * 0.657],
      [-0.161, -0.18, s * 0.354],
      [-0.06, -0.144, 0],
    ];
    for (let i = 0; i < fingers.length; i++) {
      const tip = fingers[i];
      if (i > 0) {
        const prev = fingers[i - 1];
        const notch: Point = [
          (prev[0] + tip[0]) * 0.44,
          (prev[1] + tip[1]) * 0.46 + 0.074,
          (prev[2] + tip[2]) * 0.48,
        ];
        membrane(upper, i % 2 ? 0x9859ac : 0x714697, wrist, [prev, notch, tip]);
        cord(upper, ink, 0.008, [prev, notch, tip]);
      }
      const bend: Point = [
        (tip[0] + wrist[0]) * 0.5,
        (tip[1] + wrist[1]) * 0.5 + 0.044,
        (tip[2] + wrist[2]) * 0.5,
      ];
      sweep(
        upper,
        ink,
        [
          [...wrist, 0.024],
          [...bend, 0.013],
          [...tip, 0.004],
        ],
        6,
        0.2,
        false,
      );
      membrane(upper, 0x944da6, wrist, [tip, bend]);
      cord(upper, 0xbd86c7, 0.005, [wrist, bend, tip]);
    }
    membrane(upper, 0x703887, wrist, [
      fingers[4],
      [0, 0, 0],
      [-0.096, 0.087, s * 0.2],
    ]);
  }
  r.tip.position.set(0, 0, 0);
}

// The spirit has no legs. These individually twisted strips of brocade
// taper into smoke and follow the hip and tail bones as the caster floats.
function raiment(r: Rig, cloth: number, lining: number, edge: number) {
  sweep(
    r.torso,
    cloth,
    [
      [0, -0.07, 0, 0.123],
      [0, 0.04, 0, 0.071],
      [0, 0.179, 0, 0.137],
      [0.005, 0.227, 0, 0.072],
    ],
    10,
    0.14,
  );
  for (const s of sides) {
    cord(r.torso, edge, 0.011, [
      [0.023, 0.202, s * 0.103],
      [0.127, 0.156, s * 0.042],
      [0.083, 0.073, -s * 0.066],
      [0.064, 0.015, -s * 0.052],
    ]);
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * PI * 0.25,
        x = 0.111 * cos(a),
        z = s * 0.084 * sin(a);
      const d = 0.354 + 0.078 * sin(i * 3.45 + s),
        w = 0.033 * sin(i * 5 + s);
      const strip: Section[] = [
        [x, 0.062, z, 0.058],
        [x - 0.032, -0.058, z * 1.22, 0.091, 0.052],
        [x - 0.048 - w, -0.14, z * 1.69, 0.088, 0.046],
        [x - 0.12 + w, -0.26, z * 1.42, 0.065, 0.026],
        [x - 0.202, -d, z * 1.61, 0.038, 0.021],
        [x - 0.284 - w, -d + 0.011, z * 1.97, 0.016],
        [x - 0.323, -d + 0.109, z * 1.73, 0],
      ];
      sweep(r.hips, i % 2 ? cloth : lining, strip, 7, 0.13);
      if (s === 1 && i < 3)
        cord(
          r.hips,
          edge,
          0.006,
          strip
            .slice(1, -1)
            .map(([px, py, pz, radius, width]) => [
              px + radius * 0.33,
              py,
              pz + (width ?? 0.011),
            ]),
        );
    }
  }
  band(r.hips, wine, 0.083, 0.122, 0.058, 0.22);
  band(r.hips, edge, 0.058, 0.126, 0.008);
  gem(r.hips, gold, [0.107, 0.051, 0.081], 0.033);
  sash(r.tail, lining, 0.418);
}
function monk(r: Rig) {
  const moon = 0x9bf6d9;
  raiment(r, sea, 0x104259, moon);
  for (const { upper, lower, palm, s } of limbs(r)) {
    upper.position.z = 0.104 * s;
    sweep(
      upper,
      sea,
      [
        [0, 0.051, 0, 0.058],
        [0, -0.035, 0, 0.091],
        [0, -0.162, 0, 0.126],
      ],
      9,
      0.24,
    );
    band(upper, moon, -0.137, 0.13, 0.024, 0.19);
    cord(upper, moon, 0.007, [
      [-0.063, -0.041, 0.074],
      [-0.042, -0.084, 0.109],
      [0.023, -0.104, 0.121],
      [0.045, -0.073, 0.105],
      [0.012, -0.054, 0.109],
      [-0.006, -0.075, 0.111],
    ]);
    sweep(
      lower,
      fur,
      [
        [0, 0.018, 0, 0.044],
        [0, -0.132, 0, 0.03],
      ],
      7,
    );
    orb(palm, bone, [0.004, 0, 0], [0.044, 0.041, 0.036], 0.16);
    talons(palm, bone);
    gem(palm, jade, [0.062, 0.079, 0], 0.059, 2);
    for (let i = -1; i <= 1; i++) {
      const d = i * 0.026;
      sweep(
        palm,
        i ? jade : 0xeafff3,
        [
          [0.065, 0.083, d, 0.033],
          [0.044 + d, 0.137, d, 0.025],
          [0.077, 0.186 + d, d, 0.012],
          [0.057, 0.223 + d, d, 0],
        ],
        6,
        2,
        false,
      );
    }
  }
  const h = r.head;
  orb(h, ink, [0.016, 0.058, 0], [0.094, 0.12, 0.094]);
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
  band(h, wine, 0.224, 0.055, 0.016, 0.26);
  r.tip.position.set(0.073, 0.12, 0);
}

function archer(r: Rig) {
  const indigo = 0x493259,
    saffron = 0xff9229;
  legs(r, indigo);
  arms(r, fur, 0xbb7c4d);
  sweep(
    r.torso,
    indigo,
    [
      [0, -0.086, 0, 0.115],
      [0, 0.031, 0, 0.083],
      [0, 0.168, 0, 0.127],
      [0, 0.22, 0, 0.072],
    ],
    9,
    0.11,
  );
  for (let j = 0; j < 3; j++)
    band(r.torso, j === 1 ? gold : wine, 0.062 - j * 0.026, 0.1, 0.021);
  for (const b of [r.arm, r.offArm]) lamellar(b, indigo, 0.014, 0.081);
  const h = r.head;
  sweep(
    h,
    bone,
    [
      [0.014, -0.033, 0, 0.129, 0.138],
      [-0.009, 0.056, 0, 0.136, 0.133],
      [-0.017, 0.137, 0, 0.131, 0.119],
      [-0.022, 0.213, 0, 0.089],
      [-0.085, 0.237, 0, 0.021],
      [-0.125, 0.218, 0, 0.001],
    ],
    10,
    0.08,
  );
  orb(h, ink, [0.093, 0.074, 0], [0.068, 0.111, 0.089]);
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
  sash(r.scarf, wine, 0.47);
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
    const z = i * 0.038;
    cord(b, gold, 0.007, [
      [-0.202, 0.16, z],
      [-0.276 + i * 0.04, 0.346, z],
    ]);
    plate(
      b,
      red,
      [
        [-0.273 + i * 0.038, 0.3, z],
        [-0.323 + i * 0.038, 0.362, z],
        [-0.273 + i * 0.038, 0.347, z],
      ],
      0.023,
      0.17,
    );
  }
  const k = r.weapon;
  wrappedGrip(k, 0.071);
  for (const s of sides) {
    const bow: Section[] = [
      [0, 0, 0, 0.022],
      [0.051, s * 0.124, 0, 0.029],
      [0.033, s * 0.212, 0, 0.032],
      [-0.054, s * 0.32, 0, 0.021],
      [-0.12, s * 0.378, 0, 0.012],
      [-0.126, s * 0.439, 0, 0.003],
    ];
    sweep(k, indigo, bow, 8, 0.36);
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
        [-0.126, s * 0.404, 0],
        [-0.271, 0, 0],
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
      [-0.291, 0, 0.036],
      [0.234, 0, 0.036],
    ],
    2,
  );
  sweep(
    k,
    saffron,
    [
      [0.193, 0, 0.036, 0.013],
      [0.217, 0, 0.036, 0.035],
      [0.306, 0, 0.036, 0.001],
    ],
    6,
    2,
  );
  r.tip.position.set(0.306, 0, 0);
}

function knight(r: Rig) {
  const shell = 0x24636c,
    scale = 0x29435a;
  legs(r, scale, true);
  arms(r, scale, 0xac5831, true);
  for (let i = 0; i < 3; i++)
    lamellar(r.torso, shell, i * 0.069 + 0.045, 0.123 + i * 0.017);
  for (const { upper, lower } of limbs(r)) {
    lamellar(upper, shell, 0.062, 0.117);
    lamellar(lower, scale, -0.013, 0.084);
  }
  // Domed carapace with overlapping ridges and bronze dorsal spikes.
  orb(r.torso, shell, [-0.126, 0.123, 0], [0.19, 0.246, 0.192], 0.61);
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
  const shield = r.offHand;
  sweep(
    shield,
    shell,
    [
      [0.01, 0, 0, 0.206],
      [0.065, 0, 0, 0.222],
      [0.12, 0, 0, 0.144],
      [0.151, 0, 0, 0.065],
    ],
    12,
    0.64,
  );
  sweep(
    shield,
    gold,
    [
      [0.035, 0, 0, 0.229],
      [0.069, 0, 0, 0.227],
    ],
    12,
    0.92,
    false,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    cord(
      shield,
      gold,
      0.011,
      [
        [0.161, 0, 0],
        [0.12, 0.151 * sin(a), 0.151 * cos(a)],
        [0.066, 0.221 * sin(a), 0.221 * cos(a)],
      ],
      0.75,
    );
  }
  gem(shield, jade, [0.149, 0, 0], 0.046, 2);
  const k = r.weapon;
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

function witch(r: Rig) {
  const lilac = 0xe9bcff,
    amethyst = 0x9d4cc5,
    rose = 0xff699e;
  raiment(r, plum, 0x35255b, gold);
  // Four eyespots are concentric patches on the curved wing. The wings
  // occupy the arm bones, leaving the long folded claws on the thorax.
  for (const { upper, s } of limbs(r)) {
    upper.position.set(-0.059, 0.16, 0.083 * s);
    for (const top of [true, false]) {
      const at = (u: number, v: number, t = 0): Point => [
        -0.048 - 0.145 * u + 0.058 * v + t,
        v,
        u * s,
      ];
      const center = at(top ? 0.464 : 0.323, top ? 0.159 : -0.144);
      const edge = top
        ? [
            [0.01, 0.001],
            [0.18, 0.228],
            [0.485, 0.432],
            [0.691, 0.491],
            [0.773, 0.467],
            [0.728, 0.347],
            [0.698, 0.158],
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
            [0.405, -0.303],
            [0.333, -0.429],
            [0.291, -0.472],
            [0.274, -0.293],
            [0.133, -0.19],
          ];
      const rim: Point[] = edge.map(([u, v]) => at(u, v));
      rim.push(rim[0]);
      membrane(upper, top ? amethyst : plum, center, rim);
      cord(upper, ink, 0.025, rim);
      cord(
        upper,
        gold,
        0.008,
        rim.map(([x, y, z]) => [x + 0.023, y, z]),
        0.67,
      );
      for (let j = 1; j < rim.length; j++) {
        const [x, y, z] = rim[j];
        const middle: Point = [
          (center[0] + x) / 2 + 0.018,
          (center[1] + y) / 2,
          (center[2] + z) / 2,
        ];
        cord(upper, ink, 0.008, [center, middle, [x + 0.008, y, z]]);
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
          [0.345, 0.13 + i * 0.014, s * (0.103 + i * 0.027), 0],
        ],
        5,
        0.14,
        false,
      );
    gem(r.torso, rose, [0.281, 0.225, s * 0.129], 0.039, 2);
  }
  const h = r.head;
  crest(r.hair, lilac, amethyst, 0.296);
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
    cord(h, gold, 0.01, [
      [0.043, 0.146, s * 0.095],
      [0.044, 0.201, s * 0.074],
      [0.089, 0.284, s * 0.129],
      [0.191, 0.326, s * 0.191],
    ]);
    for (let j = 0; j < 5; j++)
      sweep(
        h,
        plum,
        [
          [
            0.074 + j * 0.024,
            0.275 + j * 0.011,
            s * (0.119 + j * 0.018),
            0.012,
          ],
          [0.054 + j * 0.025, 0.311 + j * 0.013, s * (0.139 + j * 0.021), 0],
        ],
        5,
        0.09,
        false,
      );
  }
  gem(h, rose, [0.134, 0.144, 0], 0.022, 2);
  r.tip.position.set(0, 0, 0);
}

const models: Record<number, (r: Rig) => void> = {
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
  models[kind](r);
  return finishRig(r);
}
