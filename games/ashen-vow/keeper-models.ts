import type { Bone } from "three";
import { katana, mane } from "./hero-model.ts";
import {
  flow,
  makeRig,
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
function cloak(r: Rig, hue: number, hem: number, span: number) {
  for (let i = 0; i < 5; i++) {
    const t = i / 4,
      z = 0.26 * (t - 0.5),
      drop = 0.16 + 0.41 * t,
      x = -span * (0.78 + 0.22 * sin(i * 3.8));
    const path: Section[] = [
      [-0.02, 0, z * 0.5, 0.062, 0.04],
      [-0.16, -drop * 0.22, z, 0.084, 0.038],
      [x * 0.54, -drop * 0.59, z + 0.036, 0.113, 0.032],
      [x * 0.81, -drop * 0.59 - 0.082, z - 0.016, 0.074, 0.026],
      [x, -drop + 0.064, z, 0.018, 0.009],
      [x - 0.06, -drop + 0.115, z + 0.027, 0.001],
    ];
    sweep(r.scarf, i % 2 ? hue : hem, flow(path), 8, 0.21);
    const border: Section[] = path.map(([px, py, pz, w, d]) => [
      px,
      py - w * 0.61,
      pz + (d ?? 0) * 0.91,
      0.005,
      0.004,
    ]);
    sweep(r.scarf, gold, flow(border), 5, 0.7, false);
  }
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
      [0, y + 0.057, 0, d * 0.8, d * 0.85],
      [x, y + 0.009, 0, d * 0.99, d],
      [x, y - 0.036, 0, d * 1.12, d * 1.12],
    ],
    10,
    0.45,
  );
  sweep(
    b,
    edging,
    [
      [x, y - 0.029, 0, d * 1.11, d * 1.11],
      [x, y - 0.04, 0, d * 1.14, d * 1.15],
    ],
    10,
    0.82,
    false,
  );
  for (let i = -1; i <= 1; i++) {
    const dx = i * d * 0.61,
      x0 = x + dx,
      z = d * (i ? 0.854 : 1.052);
    sweep(
      b,
      edging,
      [
        [x0 - 0.007, y, z, 0.005],
        [x0, y - 0.016, z + 0.006, 0.008],
        [x0 + 0.007, y, z, 0.005],
      ],
      5,
      0.7,
      false,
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
        [0, -0.23, 0, 0.054],
      ],
      10,
      0.08,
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
      lamella(t, -0.114, 0.006, 0.112, main, edging);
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
      for (let i = 0; i < 5; i++)
        trim(k, -0.088 - i * 0.019, 0.069 - i * 0.005, ivory, 0.016, 0.04);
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
      edging,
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
function arms(
  r: Rig,
  skin: number,
  main: number,
  edging: number,
  heavy: boolean,
) {
  for (const { a, e, h, s } of both(r)) {
    a.position.z = s * (heavy ? 0.158 : 0.129);
    sweep(
      a,
      skin,
      [
        [0, 0.071, 0, 0.036],
        [0, 0.014, 0, heavy ? 0.095 : 0.069],
        [0, -0.107, 0, heavy ? 0.083 : 0.065],
        [0, -0.16, 0, 0.043],
      ],
      10,
      0.1,
    );
    if (heavy) {
      orb(
        a,
        skin,
        [0.025, -0.087, s * 0.033],
        [0.06, 0.084, 0.057],
        0.17,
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
    }
    if (!heavy || s === 1) {
      lamella(
        a,
        heavy ? 0.052 : -0.071,
        0,
        heavy ? 0.112 : 0.098,
        main,
        edging,
      );
      if (!heavy) {
        lamella(a, -0.017, 0, 0.102, main, edging);
        lamella(a, 0.03, 0, 0.105, main, edging);
      }
      if (s === 1) rosette(a, 0, heavy ? 0.066 : 0.043, 0.115, 0.043, edging);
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
      for (let i = 0; i < 3; i++)
        trim(e, -0.075 - i * 0.016, 0.08 - i * 0.008, ivory, 0.013, 0.11);
    }
    orb(h, skin, [0, 0, 0], [0.054, 0.058, 0.049], 0.14);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.024;
      sweep(
        h,
        skin,
        [
          [x, 0.019, 0.027, 0.011],
          [x, -0.008, 0.042, 0.016],
          [x, -0.035, 0.027, 0.014],
          [x, -0.044, -0.009, 0.012],
        ],
        6,
        0.22,
        false,
      );
    }
    orb(h, skin, [0.022, 0.028, 0.035], [0.036, 0.021, 0.018], 0.12, false);
  }
}
function oniFace(r: Rig, skin: number, eye: number, outward = false) {
  const b = r.head;
  orb(b, skin, [0.016, 0.097, 0], [0.111, 0.115, 0.105], 0.1);
  orb(b, skin, [0.091, 0.053, 0], [0.066, 0.078, 0.083], 0.18);
  for (const s of [-1, 1]) {
    sweep(
      b,
      skin,
      [
        [0.012, 0.083, s * 0.082, 0.039],
        [-0.057, 0.119, s * 0.126, 0.026],
        [-0.09, 0.168, s * 0.153, 0.002],
      ],
      6,
    );
    sweep(
      b,
      midnight,
      [
        [0.047, 0.139, s * 0.077, 0.016],
        [0.095, 0.11, s * 0.072, 0.024],
        [0.139, 0.101, s * 0.026, 0.011],
      ],
      6,
      0.06,
      false,
    );
    sweep(
      b,
      eye,
      [
        [0.067, 0.131, s * 0.089, 0.001],
        [0.099, 0.107, s * 0.093, 0.011],
        [0.14, 0.101, s * 0.038, 0.005],
      ],
      6,
      2,
      false,
    );
    sweep(
      b,
      skin,
      [
        [0.014, 0.117, 0.088 * s, 0.021],
        [0.09, 0.142, 0.092 * s, 0.027],
        [0.133, 0.113, 0.044 * s, 0.015],
      ],
      7,
      0.1,
    );
    sweep(
      b,
      midnight,
      [
        [0.056, 0.063, s * 0.082, 0.007],
        [0.117, 0.046, s * 0.086, 0.041],
        [0.158, 0.034, s * 0.025, 0.029],
      ],
      7,
      0.1,
      false,
    );
    sweep(
      b,
      scarlet,
      [
        [0.074, 0.042, s * 0.088, 0.005],
        [0.111, 0.027, s * 0.087, 0.013],
        [0.145, 0.024, s * 0.064, 0.014],
      ],
      6,
      0.12,
      false,
    );
    for (let i = 0; i < 4; i++) {
      const x = 0.086 + i * 0.019,
        z = (0.094 - i * i * 0.003) * s;
      sweep(
        b,
        ivory,
        [
          [x, 0.075 - i * 0.005, z, 0.01],
          [x + 0.013, 0.041 - i * 0.003, z, 0],
        ],
        5,
        0.37,
        false,
      );
    }
    sweep(
      b,
      ivory,
      [
        [0.128, 0.005, s * 0.068, 0.017],
        [0.158, 0.038, s * 0.071, 0.012],
        [0.167, 0.078, s * 0.055, 0.001],
      ],
      7,
      0.16,
    );
    if (outward) {
      sweep(
        b,
        gold,
        [
          [0.035, 0.16, s * 0.072, 0.038],
          [0.054, 0.219, s * 0.101, 0.03],
          [0.061, 0.272, s * 0.118, 0.017],
          [0.025, 0.33, s * 0.119, 0.002],
        ],
        8,
        0.7,
      );
    }
  }
  sweep(
    b,
    skin,
    [
      [0.105, 0.121, 0, 0.031],
      [0.151, 0.078, 0, 0.022, 0.037],
      [0.164, 0.067, 0, 0.018],
    ],
    7,
  );
  orb(b, midnight, [0.022, -0.018, 0], [0.046, 0.036, 0.034]);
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
    orb(
      b,
      scarlet,
      [0.071, 0.156, 0.069 * s],
      [0.084, 0.082, 0.102],
      0.15,
      false,
    );
    for (let i = 0; i < 3; i++)
      orb(
        b,
        scarlet,
        [0.089, 0.089 - 0.039 * i, 0.036 * s],
        [0.054, 0.041, 0.048],
        0.18,
        false,
      );
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * PI) / 8;
    orb(
      b,
      0x28223b,
      [0.131 * sin(a), 0.195 - 0.076 * sin(a), 0.162 * cos(a)],
      [0.035, 0.035, 0.035],
      0.42,
      false,
    );
  }
  legArmor(r, steel, gold, true);
  arms(r, scarlet, steel, gold, true);
  obi(r, crimson);
  oniFace(r, scarlet, 0xffbd35, true);
  mane(r, ivory, 0xbcadcc, 1.4);
  const k = r.weapon;
  sweep(
    k,
    midnight,
    [
      [-0.195, 0, 0, 0.028],
      [0.178, 0, 0, 0.024],
      [0.222, 0, 0, 0.056],
      [0.569, 0, 0, 0.093],
      [0.609, 0, 0, 0.076],
    ],
    8,
    0.47,
  );
  for (const x of [-0.174, 0.101, 0.17, 0.268, 0.487, 0.58])
    line(
      k,
      gold,
      0.006,
      [
        [x, -0.023, 0.021],
        [x - 0.01, 0.008, 0.029],
        [x, 0.026, 0.016],
      ],
      0.7,
    );
  for (let i = 0; i < 4; i++) {
    const d = 0.048 + 0.01 * i,
      x = 0.24 + 0.099 * i;
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3 + i * 0.41;
      sweep(
        k,
        i % 2 ? bronze : 0x9b9189,
        [
          [x, d * cos(a), d * sin(a), 0.033],
          [x, (d + 0.07) * cos(a), (d + 0.07) * sin(a), 0],
        ],
        5,
        0.8,
      );
    }
  }
  r.tip.position.set(0.612, 0, 0);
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
  sweep(
    b,
    edging,
    [
      [0.016, 0.146, 0, 0.021, 0.13],
      [0.166, 0.136, 0, 0.029, 0.11],
      [0.18, 0.153, 0, 0.008, 0.078],
    ],
    7,
    0.79,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      edging,
      [
        [0.149, 0.149, 0.021 * s, 0.029],
        [0.176, 0.169, 0.093 * s, 0.038],
        [0.159, 0.216, 0.174 * s, 0.033],
        [0.085, 0.297, 0.239 * s, 0.02],
        [-0.026, 0.358, 0.303 * s, 0.001],
      ],
      8,
      0.82,
    );
  }
  rosette(b, 0.126, 0.164, 0.096, 0.024, edging);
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
  cloak(r, crimson, scarlet, 0.57);
  legArmor(r, steel, gold, false);
  arms(r, crimson, steel, gold, false);
  cuirass(r, steel, gold, fire);
  oniFace(r, crimson, 0xff9822);
  kabuto(r, steel, gold);
  mane(r, ivory, 0xbeb3d4, 1.36);
  obi(r, violet);
  katana(r.weapon, gold, true, 0.69);
  r.tip.position.set(0.69, 0.048, 0);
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
    for (let i = 0; i < 4; i++) {
      const a = 0.3 + i * 0.86;
      shred(
        r.hips,
        i % 2 ? hue : midnight,
        cos(a) * 0.128,
        0.03,
        sin(a) * side * 0.084,
        0.36 - 0.054 * cos(i * 2.8),
        0.074,
        side,
      );
    }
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
      emerald,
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
  trim(b, 0.093, 0.286, gold, 0.012);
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
      plate(
        b,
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
        b,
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
  for (const { h } of both(r)) {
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
  r.tip.position.set(0.043, 0.117, 0);
}
// Blackwood and vermilion blossoms crown the mountain's old shrine maiden.
function thorn(r: Rig) {
  const wood = 0x57372e,
    moss = 0x326847,
    petal = 0xfa4775;
  robe(r, moss, gold);
  obi(r, 0xcd4676);
  const b = r.head;
  orb(b, ivory, [0.032, 0.097, 0], [0.087, 0.124, 0.078], 0.53);
  for (const s of [-1, 1]) {
    orb(b, 0x251634, [0.084, 0.09, s * 0.05], [0.035, 0.017, 0.023]);
    orb(b, petal, [0.101, 0.091, s * 0.059], [0.019, 0.009, 0.011], 2, false);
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
      const x = i * 0.141;
      sweep(
        b,
        wood,
        [
          [0.041, 0.131, 0.044 * s, 0.049],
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
        rosette(b, -0.143 + x, 0.369, 0.213, 0.041, petal);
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
  r.tip.position.set(0.408, -0.205, 0);
}
function ronin(r: Rig) {
  const blue = 0x1a2045,
    silver = 0xb5bada;
  legArmor(r, blue, silver, false);
  arms(r, midnight, blue, silver, false);
  cuirass(r, blue, silver, lilac);
  obi(r, 0x5048aa);
  r.head.scale.setScalar(0.85);
  const b = r.head;
  orb(b, midnight, [0, 0.085, 0], [0.094, 0.108, 0.088]);
  sweep(
    b,
    midnight,
    [
      [0.013, 0.129, 0, 0.079],
      [0, 0.19, 0, 0.101],
      [-0.051, 0.225, 0, 0.076],
      [-0.107, 0.271, 0, 0.043],
      [-0.124, 0.357, 0, 0.008],
    ],
    10,
    0.44,
  );
  sweep(
    b,
    blue,
    [
      [0.021, 0.056, 0, 0.087],
      [0.032, 0.018, 0, 0.099],
      [0.022, -0.073, 0, 0.112],
    ],
    9,
    0.24,
  );
  for (const s of [-1, 1]) {
    sweep(
      b,
      lilac,
      [
        [0.063, 0.091, 0.061 * s, 0.003],
        [0.091, 0.079, 0.054 * s, 0.012],
        [0.096, 0.075, 0.026 * s, 0.008],
      ],
      6,
      2,
      false,
    );
    for (let i = 0; i < 4; i++) {
      const z = 0.043 * i * s;
      sweep(
        r.scarf,
        i % 2 ? midnight : 0x683892,
        [
          [0.012, 0.012, z * 0.55, 0.042],
          [-0.136, 0.057, z, 0.036],
          [-0.331, -0.005 + i * 0.024, z, 0.041],
          [-0.504, 0.124 - i * 0.024, z, 0.015],
          [-0.589, 0.098 - i * 0.024, z, 0],
        ],
        7,
        0.17,
      );
    }
  }
  sweep(
    b,
    silver,
    [
      [0.072, 0.138, 0.059, 0.014],
      [0.064, 0.176, 0.069, 0.027],
      [0.095, 0.227, 0.063, 0.014],
      [0.129, 0.244, 0.077, 0],
    ],
    6,
    0.9,
  );
  sweep(
    b,
    silver,
    [
      [0.072, 0.138, 0.059, 0.012],
      [0.049, 0.159, 0.108, 0.019],
      [0.069, 0.207, 0.147, 0.011],
      [0.118, 0.239, 0.183, 0],
    ],
    6,
    0.9,
  );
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
  cuirass(r, copper, bronze, 0xf09835);
  obi(r, gold);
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
  orb(b, gold, [0, 0.28, 0], [0.039, 0.043, 0.039], 0.76);
  for (let i = 0; i < 11; i++) {
    const a = i * PI * 0.091;
    orb(
      r.torso,
      i % 3 ? 0x433936 : bronze,
      [0.165 * sin(a), 0.211 - 0.158 * sin(a), 0.19 * cos(a)],
      [0.041, 0.041, 0.041],
      0.48,
      false,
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
  orb(k, gold, [0.637, 0, 0], [0.05, 0.049, 0.049], 0.92);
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
  r.tip.position.set(0.662, 0, 0);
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
  sweep(
    r.tail,
    scale,
    flow([
      [0, 0, 0, 0.148],
      [-0.205, -0.129, 0, 0.118],
      [-0.326, -0.131, 0.037, 0.097],
      [-0.492, -0.023, 0.072, 0.071],
      [-0.61, 0.125, 0.012, 0.042],
      [-0.791, 0.16, 0.01, 0.001],
    ]),
    10,
    0.39,
  );
  for (let i = 1; i <= 9; i++) {
    const t = i / 10,
      x = -t * 0.761,
      y = -0.119 * sin(t * PI * 1.42) + 0.062 * t * t,
      w = 0.084 * (1 - t) + 0.016;
    sweep(
      r.tail,
      ice,
      [
        [x, y, 0, w],
        [x - 0.046, y + w * 1.55, 0, w * 0.53],
        [x - 0.14, y + w * 2.06, 0, 0.002],
      ],
      5,
      0.65,
    );
    line(
      r.tail,
      frost,
      0.006,
      [
        [x, y + 0.02, w + 0.024],
        [x + 0.02, y - 0.028, w + 0.041],
        [x + 0.007, y - 0.062, w + 0.033],
      ],
      2,
    );
  }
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
  sweep(
    b,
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
          b,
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
          a,
          i % 2 ? 0x407891 : 0x488ea5,
          [thumb, start, middle],
          0.009,
          0.29,
        );
        plate(
          a,
          i % 2 ? 0x306179 : 0x38628b,
          [thumb, middle, end],
          0.009,
          0.31,
        );
        line(a, frost, 0.004, [start, middle, end], 2);
      }
      sweep(
        a,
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
          a,
          ice,
          [
            [...end, 0.018],
            [end[0] - 0.033, end[1] + 0.089, end[2] + 0.037 * s, 0.001],
          ],
          6,
          0.7,
        );
    }
    plate(a, 0x28657c, [socket, thumb, fan[5]], 0.012, 0.19);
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
  arms(r, ash, crimson, pale, false);
  obi(r, crimson);
  cloak(r, black, violet, 0.42);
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
  // One mask looks down the path, the other watches the back blade.
  for (const s of [-1, 1]) {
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
    const eye = s === 1 ? scarlet : frost;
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
  katana(r.weapon, gold, false, 0.58);
  const k = r.offHand;
  sweep(
    k,
    midnight,
    [
      [-0.105, 0, 0, 0.018],
      [0.059, 0, 0, 0.018],
    ],
    8,
    0.38,
  );
  sweep(
    k,
    gold,
    [
      [0.047, 0, 0, 0.06],
      [0.072, 0, 0, 0.056],
    ],
    9,
    0.9,
  );
  sweep(
    k,
    crimson,
    [
      [0.064, 0, 0, 0.019],
      [0.201, 0.017, 0, 0.036],
      [0.389, 0.139, 0, 0.021],
      [0.456, 0.258, 0, 0.001],
    ],
    7,
    0.57,
  );
  line(
    k,
    scarlet,
    0.012,
    [
      [0.074, -0.01, 0.015],
      [0.205, -0.009, 0.014],
      [0.391, 0.118, 0.012],
      [0.456, 0.258, 0.001],
    ],
    2,
  );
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
  oniFace(r, obsidian, fire, true);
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
    line(halo, fire, 0.035, [ray(a, 0.313), ray(a + d, 0.313)], 2);
    line(
      halo,
      0xffd445,
      0.013,
      [ray(a, 0.31, 0.034), ray(a + d, 0.31, 0.034)],
      2,
    );
    sweep(
      halo,
      i % 2 ? ember : 0xff9410,
      [
        [...ray(a, 0.337), 0.029],
        [...ray(a + 0.036, i % 2 ? 0.415 : 0.359), 0.02],
        [...ray(a + 0.052, i % 2 ? 0.49 : 0.394), 0],
      ],
      6,
      i % 2 ? 0.34 : 2,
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
  r.tip.position.set(0.111, -0.066, 0);
}
const keepers = [oni, spirit, lord, thorn, ronin, bell, wyrm, twins, eclipse];
export function createKeeper(id: number) {
  const r = makeRig();
  (keepers[id] ?? oni)(r);
  return finishRig(r);
}
