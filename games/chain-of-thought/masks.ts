import { form, line, loop, stud, surface, tau, sides, type P3 } from "./forge.ts";
import type { Parts } from "./models.ts";
import type { Suit } from "./lacquer.ts";

const { sin, cos, PI } = Math;
const ink = 0x0c0a13,
  hair = 0x1b1821,
  gold = 0xdea54c,
  bronze = 0x87532a,
  ivory = 0xf4ecdc,
  red = 0xb52436;

export function face(p: Parts, l: Parts, c: Suit, locks: Parts) {
  const { fox, trim, god, mirror, shell } = c;
  const foxfire = c.hero && fox;
  const base = foxfire ? 0x280f21 : fox ? ivory : god ? gold : 0x282737;
  const edge = foxfire ? gold : fox ? red : gold;
  const width = fox ? 0.204 : 0.173;
  form(
    locks,
    hair,
    [
      [-0.162, 0.084, 0.092, -0.015],
      [-0.071, width * 0.86, 0.149, -0.011],
      [0.012, width, 0.174],
      [0.094, width * 0.904, 0.164],
      [0.167, width * 0.639, 0.119],
      [0.201, 0.04, 0.043],
    ],
    16,
  );
  // Nose bridge and the undercut cheek planes are one continuous mask.
  const rows = [
    [-0.207, 0.056, 0.156, 0.094],
    [-0.181, 0.091, 0.205, 0.106],
    [-0.122, 0.132, 0.213, 0.092],
    [-0.069, 0.155, 0.231, 0.125],
    [-0.024, 0.181, 0.196, 0.104],
    [0.027, 0.184, 0.173, 0.088],
    [0.09, 0.177, 0.186, 0.066],
    [0.146, 0.148, 0.154, 0.052],
    [0.198, 0.049, 0.089, 0.013],
  ];
  surface(p, base, 24, rows.length - 1, (u, _v, _i, j) => {
    const [y, r, d, side] = rows[j],
      a = (u - 0.5) * 2.95;
    const ridge =
      (fox ? 0.069 : 0.039) *
      Math.max(0, 1 - 4 * Math.abs(a)) *
      Math.max(0, 1 - Math.abs(j - 3) / 2);
    return [
      r * sin(a),
      y + (j === 3 ? 0.039 : 0.014) * Math.abs(a),
      side + (d - side) * cos(a) + ridge,
    ];
  });
  for (const s of sides) {
    // The eye is set deeply under a raised, swept brow.
    line(
      p,
      ink,
      [
        [0.014, 0.015, 0.194, 0.009],
        [0.071, 0.03, 0.193, 0.038],
        [0.142, 0.066, 0.16, 0.026],
        [0.181, 0.082, 0.112, 0],
      ],
      s,
      7,
    );
    line(
      l,
      fox && !foxfire ? 0xff8643 : trim,
      [
        [0.025, 0.008, 0.211, 0.004],
        [0.077, 0.026, 0.213, 0.014],
        [0.126, 0.048, 0.193, 0.009],
        [0.163, 0.068, 0.152, 0],
      ],
      s,
      5,
    );
    stud(l, 0xfff3c5, s * 0.083, 0.028, foxfire ? 0.218 : 0.232, 0.006, 0.012, 0.004);
    line(
      p,
      base,
      [
        [0.016, 0.032, 0.214, 0.009],
        [0.067, 0.06, 0.204, 0.018],
        [0.156, 0.093, 0.15, 0.021],
        [0.191, 0.121, 0.055, 0],
      ],
      s,
    );
    line(
      p,
      edge,
      [
        [0.035, -0.05, 0.247, 0.004],
        [0.103, -0.011, 0.203, 0.008],
        [0.164, 0.006, 0.162, 0.007],
        [0.194, 0.039, 0.097, 0],
      ],
      s,
      5,
    );
    line(
      p,
      base,
      [
        [0.063, -0.153, 0.188, 0.029],
        [0.102, -0.092, 0.188, 0.052],
        [0.155, -0.047, 0.131, 0.05],
        [0.201, 0.026, 0.041, 0],
      ],
      s,
    );
    line(
      p,
      edge,
      [
        [0.008, -0.119, 0.217, 0.006],
        [0.057, -0.113, 0.216, 0.009],
        [0.108, -0.088, 0.201, 0.006],
        [0.134, -0.034, 0.172, 0.002],
      ],
      s,
      5,
    );
    if (fox) {
      // Sweep the ear cups back from the temples.
      line(
        p,
        base,
        [
          [0.136, 0.071, 0.015, 0.086, 0.081],
          [0.194, 0.175, 0.012, 0.079, 0.071],
          [0.237, 0.282, -0.033, 0.049, 0.037],
          [0.302, 0.437, -0.079, 0],
        ],
        s,
        8,
      );
      line(
        p,
        foxfire ? 0xd22048 : red,
        [
          [0.154, 0.11, 0.094, 0],
          [0.201, 0.174, 0.088, 0.047, 0.021],
          [0.239, 0.283, 0.008, 0.025, 0.014],
          [0.283, 0.38, -0.04, 0],
        ],
        s,
        6,
      );
      line(
        p,
        foxfire ? gold : ink,
        [
          [0.26, 0.337, -0.046, 0.033],
          [0.292, 0.414, -0.074, 0.009],
          [0.302, 0.437, -0.079, 0],
        ],
        s,
        5,
      );
      line(
        p,
        base,
        [
          [0.081, -0.129, 0.187, 0.026],
          [0.17, -0.051, 0.173, 0.043],
          [0.279, -0.004, 0.051, 0],
        ],
        s,
      );
      line(
        p,
        edge,
        [
          [0.095, -0.092, 0.236, 0.003],
          [0.138, -0.06, 0.208, 0.012],
          [0.228, -0.027, 0.138, 0],
        ],
        s,
      );
      line(
        p,
        edge,
        [
          [0.018, 0.077, 0.203, 0.003],
          [0.057, 0.108, 0.184, 0.013],
          [0.11, 0.148, 0.143, 0],
        ],
        s,
      );
      loop(p, gold, 0.205 * s, -0.091, 0.074, 0.026, 0.006);
      p.drum(red, 0.205 * s, -0.176, 0.074, 0.011, 0.022, 0.119, 7);
    } else {
      // Chased-gold spiral at each temple and two swept ivory tusks.
      if (god) {
        line(
          p,
          bronze,
          [
            [0.013, -0.167, 0.183, 0.005],
            [0.068, -0.159, 0.192, 0.004],
            [0.119, -0.101, 0.214, 0.006],
            [0.143, -0.062, 0.191, 0.004],
          ],
          s,
          5,
        );
        line(
          p,
          gold,
          [
            [0.037, -0.062, 0.239, 0.004],
            [0.075, -0.038, 0.22, 0.005],
            [0.092, -0.051, 0.23, 0.007],
            [0.078, -0.074, 0.238, 0.005],
            [0.063, -0.06, 0.239, 0],
          ],
          s,
          5,
        );
        line(
          p,
          gold,
          [
            [0.005, -0.084, 0.268, 0.005],
            [0.035, -0.061, 0.252, 0.008],
            [0.039, -0.028, 0.235, 0.003],
          ],
          s,
        );
        // Fine kintsugi channels, curling under the cheekbone.
        line(
          p,
          gold,
          [
            [0.015, -0.173, 0.213, 0],
            [0.042, -0.156, 0.221, 0.004],
            [0.076, -0.15, 0.219, 0.004],
            [0.104, -0.117, 0.238, 0.003],
            [0.137, -0.101, 0.23, 0],
          ],
          s,
          5,
        );
        line(
          p,
          bronze,
          [
            [0.118, -0.043, 0.212, 0.003],
            [0.144, -0.043, 0.193, 0.005],
            [0.161, -0.016, 0.163, 0.005],
            [0.173, 0.01, 0.144, 0],
          ],
          s,
          4,
        );
        line(
          p,
          ink,
          [
            [0.019, -0.091, 0.251, 0.008],
            [0.046, -0.083, 0.237, 0.009],
            [0.051, -0.069, 0.232, 0],
          ],
          s,
          5,
        );
      }
      line(
        p,
        ivory,
        [
          [0.078, -0.121, 0.212, 0.015],
          [0.106, -0.086, 0.23, 0.009],
          [0.126, -0.054, 0.221, 0],
        ],
        s,
        6,
      );
      line(
        p,
        ink,
        [
          [0.021, -0.146, 0.201, 0.007],
          [0.051, -0.146, 0.198, 0.013],
          [0.084, -0.126, 0.193, 0],
        ],
        s,
      );
    }
    if (fox) {
      for (let j = 0; j < 5; j++) {
        const q = j / 4;
        line(
          locks,
          j % 3 ? hair : 0x33292c,
          [
            [0.123, 0.103, 0.028, 0.053],
            [0.178, 0.041, 0.032 - 0.128 * q, 0.043],
            [0.166 + 0.049 * q, -0.059, -0.057 - 0.19 * q, 0.036],
            [0.198, -0.101 - 0.046 * q, -0.203 - 0.084 * q, 0.023],
            [0.206 + 0.06 * sin(j * 2), -0.146 + 0.093 * cos(j * 1.8), -0.281 - 0.171 * q, 0],
          ],
          s,
          5,
        );
      }
    }
  }
  if (fox) {
    if (foxfire) diadem(p, l);
    form(
      p,
      ink,
      [
        [-0.097, 0.006, 0.006, 0.282],
        [-0.065, 0.04, 0.021, 0.29],
        [-0.046, 0.044, 0.022, 0.287],
        [-0.035, 0.02, 0.009, 0.279],
      ],
      9,
    );
    line(
      p,
      edge,
      [
        [-0.072, -0.124, 0.22, 0],
        [-0.036, -0.135, 0.22, 0.004],
        [0, -0.121, 0.226, 0.005],
        [0.036, -0.135, 0.22, 0.004],
        [0.072, -0.124, 0.22, 0],
      ],
      1,
      4,
    );
    stud(p, red, 0, 0.108, 0.185, 0.014, 0.051, 0.012);
    stud(l, trim, 0, 0.116, 0.194, 0.008, 0.018, 0.009);
  } else {
    line(p, edge, [
      [0, 0.024, 0.207, 0.006],
      [0, -0.023, 0.245, 0.009],
      [0, -0.069, 0.266, 0.006],
      [0, -0.081, 0.258, 0],
    ]);
    {
      // Flared kabuto neck guard and sweeping forged horns.
      form(
        p,
        shell,
        [
          [-0.014, 0.203, 0.193, -0.025],
          [0.052, 0.199, 0.186, -0.021],
          [0.124, 0.182, 0.173, -0.013],
          [0.183, 0.125, 0.129],
          [0.213, 0.043, 0.041],
          [0.216, 0, 0],
        ],
        16,
      );
      stud(p, bronze, 0, 0.21, 0, 0.048, 0.033, 0.048);
      for (let i = 0; i < 3; i++)
        surface(p, i === 2 ? bronze : shell, 16, 2, (u, v) => {
          const a = 0.97 + u * (tau - 1.94),
            r = 0.195 + 0.025 * i + 0.026 * v;
          return [r * sin(a), 0.079 - 0.06 * i - 0.083 * v + 0.016 * cos(a), r * cos(a) - 0.025];
        });
      for (const s of sides) {
        const reach = c.guard ? 0.56 : god ? 0.46 : 0.358;
        line(
          p,
          god || c.guard ? gold : mirror ? 0xe19ca5 : 0x6c8594,
          [
            [0.037, 0.079, 0.177, 0.033],
            [0.177, 0.137, 0.103, 0.055],
            [reach * 0.79, 0.24, 0.05, 0.034],
            [reach, 0.417, -0.043, 0],
          ],
          s,
        );
        line(
          l,
          trim,
          [
            [0.063, 0.052, 0.188, 0.009],
            [0.155, 0.091, 0.151, 0.014],
            [reach * 0.78, 0.231, 0.091, 0],
          ],
          s,
        );
      }
      stud(p, gold, 0, 0.132, 0.16, 0.041, 0.088, 0.042);
      stud(l, trim, 0, 0.142, 0.196, 0.018, 0.036, 0.01);
    }
  }
}

// Layered hat with a low, slightly uneven brim. Each radial spoke passes beneath
// the rim so the silhouette breaks into frayed reeds at the edge.
export function kasa(p: Parts, l: Parts, style: number, c: Suit) {
  if (style === 0) return sunrise(p, l, c);
  const { trim, shell } = c;
  const cone = (u: number, v: number, off = 0): P3 => {
    const a = u * tau,
      r = 0.056 + 0.608 * v;
    return [
      r * sin(a),
      0.387 -
        0.305 * v +
        0.047 * v * v -
        0.018 * v * cos(a) +
        0.008 * cos(9 * a) * v +
        0.028 * v ** 5 +
        0.018 * v ** 4 * cos(2 * a) +
        off,
      r * cos(a),
    ];
  };
  surface(p, 0x58423a, 80, 10, (u, v) => cone(u, v), "straw");
  surface(p, ink, 64, 3, (u, v) => cone(u, v, -0.015));
  for (const v of [0.34, 0.594, 0.86])
    surface(l, 0x342621, 48, 1, (u, t) => cone(u, v + 0.009 * t, -0.024));
  for (let k = 0; k < 9; k++) {
    const v = 0.081 + k * 0.113;
    surface(p, k % 3 ? 0x15131b : 0x684435, 48, 1, (u, t) => cone(u, v + 0.012 * t, 0.004));
  }
  surface(p, bronze, 64, 2, (u, v) => cone(u, 0.985 + 0.017 * v, 0.007));
  surface(l, trim, 64, 1, (u, v) => cone(u, 1.003, -0.012 + 0.012 * v));
  for (let i = 0; i < 48; i++) {
    const u = i / 48;
    surface(p, i % 4 === 0 ? 0x674832 : 0x372f2b, 1, 4, (f, v) => cone(u + f * 0.004, v, 0.006));
    if (i % 2 === 0) surface(l, 0x432e23, 1, 4, (f, v) => cone(u + f * 0.004, v, -0.028));
    const [x, y, z] = cone(u, 1);
    if (i % 2 === 0) {
      const tip = 1.033 + 0.028 * sin(i * 11);
      line(
        p,
        0x4f3721,
        [
          [x * 0.928, y + 0.029, z * 0.928, 0.008],
          [x, y + 0.008, z, 0.007],
          [x * tip, y - 0.023, z * tip, 0],
        ],
        1,
        4,
        1,
      );
    }
    if (i % 4 === 0) stud(p, gold, x * 0.97, y + 0.017, z * 0.97, 0.008, 0.006, 0.009);
  }
  p.orb(hair, 0, 0.409, -0.012, 0.104, 0.064, 0.091);
  for (let i = 0; i < 3; i++)
    loop(p, i === 1 ? gold : bronze, 0, 0.369 + i * 0.013, 0, 0.094 - 0.01 * i, 0.009, PI / 2);
  if (style === 1)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      line(p, shell, [
        [0.22 * sin(a), 0.311, 0.22 * cos(a), 0.032],
        [0.38 * sin(a), 0.28, 0.38 * cos(a), 0.041],
        [0.524 * sin(a), 0.337, 0.524 * cos(a), 0],
      ]);
      stud(l, trim, 0.44 * sin(a), 0.235, 0.44 * cos(a), 0.02);
    }
  if (style === 2) {
    for (const s of sides)
      line(
        p,
        gold,
        [
          [0, 0.246, 0.372, 0.043],
          [0.183, 0.302, 0.361, 0.038],
          [0.297, 0.458, 0.319, 0.022],
          [0.301, 0.647, 0.23, 0],
        ],
        s,
      );
    stud(l, trim, 0, 0.314, 0.382, 0.046, 0.079, 0.03);
  }
  if (style === 3 || style === 5)
    for (const s of sides) {
      line(
        p,
        gold,
        [
          [0.127, 0.274, 0.219, 0.077],
          [0.294, 0.377, 0.245, 0.065],
          [0.454, 0.504, 0.213, 0.047],
          [0.539, 0.763, 0.064, 0],
        ],
        s,
        8,
      );
      if (style === 5) {
        line(
          p,
          shell,
          [
            [0.319, 0.372, 0.243, 0.051],
            [0.566, 0.42, 0.242, 0.037],
            [0.743, 0.537, 0.178, 0],
          ],
          s,
        );
        line(
          l,
          trim,
          [
            [0.46, 0.501, 0.217, 0.019],
            [0.539, 0.763, 0.064, 0],
          ],
          s,
        );
      }
    }
  if (style === 4)
    for (const s of sides) {
      for (let i = 0; i < 6; i++) {
        const q = i / 5;
        line(
          p,
          i % 2 ? gold : ivory,
          [
            [0.042, 0.238, 0.373, 0.018],
            [0.292, 0.303 + 0.159 * q, 0.37, 0.057, 0.025],
            [0.641 - 0.22 * q, 0.429 + 0.282 * q, 0.217, 0],
          ],
          s,
        );
      }
      stud(l, trim, 0, 0.322, 0.38, 0.073, 0.113, 0.051);
    }
}

// The player's mask has a black enamel ground, a split flame crown, and a
// strand of bells on each cheek. Keep its silhouette clear of the long ears.
function diadem(p: Parts, l: Parts) {
  stud(p, bronze, 0, 0.161, 0.151, 0.049, 0.087, 0.03);
  stud(p, gold, 0, 0.164, 0.166, 0.034, 0.071, 0.027);
  stud(l, 0xff2757, 0, 0.156, 0.189, 0.018, 0.05, 0.012);
  for (const s of sides) {
    line(
      p,
      gold,
      [
        [0.006, 0.094, 0.199, 0.007],
        [0.06, 0.165, 0.156, 0.025],
        [0.089, 0.241, 0.089, 0.023],
        [0.054, 0.294, 0.018, 0.015],
        [0.076, 0.377, -0.026, 0],
      ],
      s,
      7,
    );
    line(
      l,
      0xffaf4c,
      [
        [0.012, 0.11, 0.202, 0.004],
        [0.062, 0.171, 0.178, 0.007],
        [0.081, 0.238, 0.113, 0.005],
        [0.054, 0.307, 0.025, 0],
      ],
      s,
      5,
    );
    line(
      p,
      gold,
      [
        [0.044, 0.081, 0.197, 0.004],
        [0.152, 0.104, 0.151, 0.014],
        [0.209, 0.217, 0.083, 0.012],
        [0.248, 0.306, 0.005, 0.006],
        [0.29, 0.385, -0.048, 0],
      ],
      s,
      5,
    );
    line(
      l,
      0xff3469,
      [
        [0.082, 0.079, 0.195, 0.005],
        [0.152, 0.118, 0.15, 0.008],
        [0.202, 0.19, 0.103, 0.009],
        [0.252, 0.313, 0.009, 0],
      ],
      s,
      5,
    );
    line(
      p,
      gold,
      [
        [0.044, -0.145, 0.211, 0.007],
        [0.145, -0.088, 0.189, 0.014],
        [0.227, -0.027, 0.144, 0.016],
        [0.307, 0.038, 0.024, 0.014],
        [0.369, 0.142, -0.101, 0],
      ],
      s,
      6,
    );
    line(
      l,
      0xff4474,
      [
        [0.027, -0.066, 0.237, 0.003],
        [0.112, -0.029, 0.211, 0.005],
        [0.187, -0.018, 0.164, 0.007],
        [0.274, 0.049, 0.075, 0],
      ],
      s,
      5,
    );
    line(
      p,
      gold,
      [
        [0.003, 0.065, 0.194, 0.009],
        [0.002, -0.002, 0.219, 0.004],
        [0.001, -0.055, 0.31, 0.007],
      ],
      s,
      5,
    );
    for (let i = 0; i < 3; i++) {
      stud(
        p,
        i === 1 ? 0xc81747 : gold,
        s * (0.228 + 0.012 * i),
        -0.093 - 0.032 * i,
        0.12 - 0.015 * i,
        0.019,
        0.025,
        0.017,
      );
    }
    stud(p, gold, 0.246 * s, -0.206, 0.087, 0.033, 0.038, 0.033);
    loop(p, gold, 0.246 * s, -0.207, 0.087, 0.033, 0.004, Math.PI / 2);
    line(
      p,
      0xc41d4a,
      [
        [0.248, -0.231, 0.083, 0.013],
        [0.266, -0.27, 0.081, 0.019],
        [0.287, -0.334, 0.063, 0],
      ],
      s,
      5,
    );
  }
}

// A snow-white stole wrapping down into a knotted fire brooch. Each tapered
// tuft follows a different fold of the silk underneath.
export function pelt(p: Parts, l: Parts) {
  for (const s of sides) {
    for (let i = 0; i < 13; i++) {
      const t = i / 12,
        a = t * 2.32 + 0.14;
      const x = Math.sin(a),
        z = Math.cos(a);
      const height = 0.606 + 0.067 * t + 0.011 * Math.sin(i * 3.89);
      const tuft = 0.127 + 0.042 * Math.cos(i * 7.13);
      const bib = Math.max(0, 1 - 1.72 * t);
      line(
        p,
        [0xf2ddbf, 0xfff4df, 0xe6d5c0][i % 3],
        [
          [0.183 * x, 0.563, 0.144 * z, 0.058],
          [0.278 * x, height, 0.249 * z, 0.075, 0.052],
          [0.386 * x, height - 0.053 + 0.072 * t, 0.279 * z - 0.039 + 0.036 * bib, 0.069, 0.053],
          [
            (0.386 + tuft * 0.71 - 0.112 * bib) * x,
            height - 0.114 + 0.179 * t,
            0.284 * z - 0.097 + 0.134 * bib,
            0.039,
            0.038,
          ],
          [
            (0.431 + tuft * 1.21 - 0.341 * bib) * x,
            height - 0.204 + 0.324 * t + 0.024 * sin(i * 2.04),
            0.321 * z - 0.184 + 0.228 * bib,
            0,
          ],
        ],
        s,
        7,
        2,
      );
      if (i % 2)
        line(
          p,
          0xfff7e7,
          [
            [0.211 * x, height + 0.037, 0.225 * z, 0.016],
            [0.314 * x, height + 0.042, 0.258 * z, 0.022],
            [0.398 * x, height - 0.018 + 0.134 * t, 0.267 * z + 0.054 * bib, 0.021],
            [
              (0.528 - 0.275 * bib) * x,
              height - 0.124 + 0.259 * t,
              0.314 * z - 0.072 + 0.099 * bib,
              0,
            ],
          ],
          s,
          5,
        );
    }
    line(
      p,
      bronze,
      [
        [0.017, 0.439, 0.271, 0.019],
        [0.116, 0.412, 0.276, 0.018],
        [0.257, 0.534, 0.211, 0.019],
        [0.349, 0.567, 0.134, 0.012],
      ],
      s,
      6,
    );
    for (let i = 0; i < 6; i++) {
      const x = 0.065 + i * 0.033;
      stud(
        p,
        i === 2 ? 0xa51643 : gold,
        s * x,
        0.417 + 0.008 * i * (i - 2),
        0.283 - i * i * 0.0016,
        0.021,
      );
    }
    line(
      p,
      0xb50c48,
      [
        [0.03, 0.403, 0.293, 0.018],
        [0.071, 0.324, 0.268, 0.019],
        [0.054, 0.212, 0.269, 0.022],
        [0.096, 0.125, 0.259, 0],
      ],
      s,
      5,
    );
  }
  loop(p, gold, 0, 0.425, 0.281, 0.074, 0.014);
  stud(p, 0x7f143d, 0, 0.425, 0.284, 0.069, 0.079, 0.03);
  stud(l, 0xff3565, 0, 0.425, 0.307, 0.038, 0.063, 0.017);
  stud(l, 0xffd08a, 0, 0.435, 0.32, 0.019, 0.031, 0.009);
}

// Three articulated locks turn from deep carmine to lit embers at the ends.
export function torch(p: Parts, l: Parts, s: number) {
  const side = s || 1;
  for (let i = -1; i <= 1; i++) {
    const dx = i * 0.046;
    const h = (s ? 0.102 : 0.205) + 0.061 * Math.sin(i * 2.09 + s);
    const reach = (s ? 0.97 : 1.34) + dx * 2;
    const x = s * 0.27 + dx;
    line(
      p,
      i === 0 ? 0x76133e : 0x450d34,
      [
        [0, 0, 0, 0.081],
        [s * 0.106 + dx, 0.124, -0.177, 0.106, 0.089],
        [s * 0.205 + dx, h + 0.025, -0.347, 0.101, 0.088],
        [x, h - 0.058, -0.539, 0.093, 0.071],
        [x + side * 0.03, h - 0.12, -0.683, 0.061, 0.046],
        [x + side * 0.082, h - 0.038, -0.851, 0],
      ],
      1,
      8,
      3,
    );
    line(
      p,
      i === 1 ? 0xf63743 : 0xc91345,
      [
        [s * 0.196 + dx, h + 0.131, -0.347, 0.002],
        [x, h + 0.026, -0.541, 0.039, 0.036],
        [x + side * 0.03, h - 0.081, -0.701, 0.07, 0.043],
        [x + side * 0.084, h - 0.028, -reach * 0.861, 0.055, 0.035],
        [x + side * 0.045, h + 0.087, -reach, 0],
      ],
      1,
      6,
    );
    line(
      l,
      i === 0 ? 0xff9e50 : 0xff3862,
      [
        [x, h + 0.04, -0.54, 0],
        [x + side * 0.03, h - 0.042, -0.701, 0.016],
        [x + side * 0.088, h + 0.007, -reach * 0.861, 0.028, 0.017],
        [x + side * 0.059, h + 0.106, -reach, 0.014],
        [x + side * 0.015, h + 0.184, -reach - 0.077, 0],
      ],
      1,
      5,
    );
  }
  loop(p, gold, s * 0.095, 0.129, -0.169, 0.13, 0.015, 0.43, s * -0.26);
}

// The brim climbs over the sword arm and dips toward the scabbard. Both
// the wire inlay and the crane are projected onto this same shaped shell.
function sunrise(p: Parts, l: Parts, c: Suit) {
  const cap = (u: number, v: number, h = 0): P3 => {
    const a = tau * u,
      r = 0.054 + 0.582 * v;
    const edge = 0.023 * cos(2 * a) + 0.052 * sin(-a + 0.48) + 0.022 * sin(a * 3 + 0.54);
    return [
      r * sin(a),
      0.401 - 0.374 * v + 0.094 * v * v + edge * v ** 2 + 0.036 * v ** 6 + h,
      r * cos(a),
    ];
  };
  surface(p, 0x222132, 64, 9, (u, v) => cap(u, v), "straw");
  surface(p, 0x2a1720, 56, 4, (u, v) => cap(u, v, -0.019));
  surface(p, gold, 64, 1, (u, v) => cap(u, 1, v * 0.032 - 0.019));
  for (const t of [0.25, 0.59, 0.87]) {
    surface(p, bronze, 56, 1, (u, v) => cap(u, t + v * 0.012, -0.026));
  }
  for (let j = 0; j < 24; j++) {
    const t = j / 24;
    surface(p, 0x4e3540, 1, 6, (u, v) => cap(t + 0.0028 * u, v, -0.024));
    surface(p, 0x403038, 1, 8, (u, v) => cap(t + 0.002 * u, v, 0.004));
  }
  surface(p, red, 64, 2, (u, v) => cap(u, 0.866 + 0.129 * v, 0.008));
  surface(p, ink, 64, 2, (u, v) => cap(u, 0.933 + 0.056 * v, 0.011));
  surface(l, c.trim, 64, 1, (u, v) => cap(u, 1.001, 0.013 * v - 0.011));
  for (const t of [0.121, 0.823, 0.861, 0.93, 0.985])
    surface(p, gold, 64, 1, (u, v) => cap(u, t + v * 0.013, 0.014));
  for (let j = 0; j < 24; j++) {
    const at = j / 24;
    surface(p, bronze, 2, 3, (u, v) => cap(at + 0.006 * u + 0.011 * v, 0.862 + 0.142 * v, 0.017));
    const [x, y, z] = cap(at + 0.024, 0.902, 0.017);
    stud(p, ivory, x, y, z, 0.009, 0.006, 0.009);
  }
  const paint = (x: number, z: number, d: number): P3 =>
    cap(Math.atan2(x, z) / tau, (Math.hypot(x, z) - 0.054) / 0.582, d);
  // Disc and gilded border behind the raised silver wings.
  surface(p, c.silk, 28, 5, (u, v) =>
    paint(0.14 * v * sin(tau * u), -0.328 + 0.14 * v * cos(tau * u), 0.011),
  );
  surface(p, gold, 28, 1, (u, v) =>
    paint((0.14 + 0.009 * v) * sin(tau * u), -0.328 + (0.14 + 0.009 * v) * cos(tau * u), 0.014),
  );
  for (const s of sides) {
    const wing = (u: number, v: number, d = 0): P3 => {
      const x = 0.019 + 0.449 * v;
      const z =
        -0.33 + 0.224 * v + 0.055 * sin(tau * v) - u * 0.118 * sin(PI * (0.11 + 0.84 * v)) ** 0.6;
      return paint(s * x, z, 0.021 + 0.006 * sin(PI * u) + d);
    };
    for (let j = 0; j < 7; j++) {
      const feather = (u: number, v: number, d = 0): P3 => {
        const q = 0.14 + 0.046 * j,
          f = 0.185 + 0.051 * j;
        const x = q + (f - q) * v + 0.021 * sin(PI * v);
        const z = -0.224 + 0.009 * j - (0.243 - 0.019 * j) * v + 0.067 * v * v;
        const width = (u - 0.5) * 0.057 * sin(PI * v) ** 0.65;
        return paint(s * (x + width), z + width * 0.39, 0.013 + 0.006 * sin(PI * u) + d);
      };
      surface(p, j < 3 ? 0xbba27a : gold, 4, 6, (u, v) => feather(u, v));
      surface(p, 0x62402c, 1, 6, (u, v) => feather(0.52 + 0.079 * u, v, 0.002));
    }
    surface(p, ivory, 4, 13, (u, v) => wing(u, v));
    surface(p, gold, 1, 13, (u, v) => wing(0.06 * u, v, 0.003));
    surface(p, ivory, 4, 8, (u, v) =>
      paint(s * (0.013 + 0.092 * v + 0.059 * (u - 0.5) * sin(PI * v)), -0.342 - 0.155 * v, 0.024),
    );
    // Crest vanes roll over one another at the front of the visor.
    for (let j = 0; j < 3; j++) {
      const feather = (u: number, v: number, d = 0): P3 => {
        const angle = s * (0.051 + (0.781 + 0.152 * j) * v);
        const w = sin(PI * v) ** 0.65 * (u - 0.5);
        const r = 0.531 - 0.041 * j - 0.055 * v + 0.091 * w;
        const [x, y, z] = cap(angle / tau, (r - 0.054) / 0.582);
        return [x, y + 0.024 + 0.027 * w + 0.151 * v ** 3 + 0.012 * sin(PI * u) + d, z];
      };
      surface(p, j === 2 ? ivory : j === 1 ? c.silk : gold, 5, 10, (u, v) => feather(u, v));
      surface(p, j === 1 ? gold : bronze, 1, 10, (u, v) => feather(0.45 + 0.091 * u, v, 0.002));
    }
    line(
      p,
      gold,
      [
        [0, 0.214, 0.599, 0.006],
        [0.036, 0.252, 0.521, 0.014],
        [0.057, 0.248, 0.409, 0.013],
        [0.026, 0.327, 0.253, 0.009],
        [0.008, 0.404, 0.103, 0.003],
      ],
      s,
      6,
    );
  }
  surface(p, ivory, 5, 12, (u, v) =>
    paint(
      -0.045 * sin(tau * v) + (u - 0.5) * (0.024 + 0.104 * (1 - v) ** 3),
      -0.438 + 0.216 * v,
      0.032 + 0.005 * sin(PI * u),
    ),
  );
  surface(p, gold, 2, 3, (u, v) =>
    paint(0.019 + 0.094 * v, -0.222 - 0.047 * v + (u - 0.5) * 0.024 * (1 - v), 0.036),
  );
  const [x, y, z] = paint(0.011, -0.225, 0.037);
  stud(p, ivory, x, y, z, 0.031, 0.013, 0.023);
  stud(p, c.silk, x, y + 0.009, z, 0.018, 0.008, 0.011);
  stud(p, gold, 0, 0.267, 0.481, 0.065, 0.071, 0.039);
  stud(p, ink, 0, 0.269, 0.501, 0.044, 0.056, 0.034);
  stud(l, c.trim, 0, 0.271, 0.525, 0.025, 0.041, 0.019);
  // A bound topknot remains large enough to read in silhouette.
  p.orb(hair, 0, 0.433, -0.026, 0.092, 0.081, 0.091);
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6;
    line(
      p,
      j % 2 ? 0x282536 : hair,
      [
        [0, 0.407, -0.026, 0.029],
        [0.068 * cos(a), 0.462 + 0.034 * sin(a), -0.041, 0.029],
        [0.057 * cos(a), 0.494 + 0.027 * sin(a), -0.105, 0.022],
        [0.039 * cos(a), 0.436 + 0.011 * sin(a), -0.182, 0.003],
      ],
      1,
      6,
    );
  }
  for (let i = 0; i < 3; i++)
    loop(
      p,
      i === 1 ? c.silk : gold,
      0,
      0.388 + 0.014 * i,
      -0.004,
      0.09 - 0.007 * i,
      0.009,
      PI / 2,
    );
}
